import React from 'react';
import { answerFacts } from '../../lib/ask/rank.js';
import { composeAnswer, unknownNote } from '../../lib/ask/compose.js';
import { buildPack } from '../../lib/ask/context.js';
import { writeAnswer } from '../../lib/ask/generate.js';
import { readQuestion } from '../../lib/ask/read.js';
import { asksClimb, findNamed } from '../../lib/ask/kinds.js';
import { loadAreas, loadTownsFor } from '../../lib/search/gazetteer.js';
import { useAiStyle } from '../../hooks/useAiStyle.js';
import { answerView, helpOnTop, townPlan } from './answerView.js';
import { loadKindRows } from './kindRows.js';

/**
 * One question's answer (T571; K1, Explore's final round). Three things run
 * apart, so the picture never waits for the words:
 *
 *   read     the question, at once (lib/ask/read.js); only a name nothing in
 *            the app knows is looked up in the gazetteer first (E7). A question
 *            that is declined there asks no search and no model
 *   view     the facts in the face they get: the town rows, or the outdoor
 *            kind's own file, both as Explore's list has them
 *   written  the model's few sentences under it, when it can write
 *
 *   useAnswer(turn, vocab, ctx) -> { view, answer, facts, written, writing }
 *   view      null while it is made (answerView.js)
 *   written   { state, sentences, backend }
 */
const IDLE = { state: 'idle', sentences: [], backend: null };
/** The town search helps the words along; an answer does not wait longer for it. */
const SEARCH_MS = 2500;
const LIMIT = 7;
const SHOWN = 3;

const later = (ms) => new Promise((ok) => { setTimeout(() => ok(null), ms); });

/** What the gazetteer knows of a name, asked only when there is one: undefined
 *  while it is asked, null when it cannot say (offline, or too slow). */
function useGazetteer(name) {
  const [got, setGot] = React.useState({ name: '', gaz: null });
  React.useEffect(() => {
    if (!name) return undefined;
    let live = true;
    Promise.race([
      Promise.all([loadTownsFor(name), loadAreas()]).then(([towns, areas]) => ({ towns, areas })),
      later(SEARCH_MS),
    ]).catch(() => null).then((gaz) => { if (live) setGot({ name, gaz }); });
    return () => { live = false; };
  }, [name]);
  return got.name === name ? got.gaz : undefined;
}

/** The outdoor rows an answer reads: a country's file, or Europe's best. */
function useKindRows(read, byId) {
  const [got, setGot] = React.useState({ asked: '', rows: null, named: null });
  const near = read?.kind?.near ? byId.get(read.kind.near) : null;
  const climb = !!read && (read.kind?.kind === 'mountains' || (!read.kind && !read.scope && asksClimb(read.q)));
  const kind = read?.kind?.kind || (climb ? 'mountains' : '');
  const cc = read?.kind?.state.cc[0] || near?.iso2 || '';
  const asked = kind ? `${kind}:${cc}:${climb ? read.q : ''}` : '';
  React.useEffect(() => {
    if (!asked) return undefined;
    let live = true;
    Promise.all([
      loadKindRows(kind, cc),
      climb ? loadKindRows('mountains', '').then((rows) => findNamed(read.q, [{ kind: 'mountains', rows }])) : null,
    ]).then(([rows, named]) => { if (live) setGot({ asked, rows: rows || [], named }); })
      .catch(() => { if (live) setGot({ asked, rows: [], named: null }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `asked` holds everything that is read
  }, [asked]);
  if (!asked) return { ready: true, rows: null, named: null };
  return got.asked === asked ? { ready: true, rows: got.rows, named: got.named } : { ready: false, rows: null, named: null };
}

export function useAnswer(asked, vocab, ctx, after = null) {
  // `after`: what the turns before say about this one (need.js needBefore); nothing of it is kept.
  const state = after ? JSON.stringify(after) : '';
  const turn = React.useMemo(() => (state ? { ...asked, after: JSON.parse(state) } : asked), [asked, state]);
  const { lang, byId, guided, price, labels, retrieve, t } = ctx;
  // T573: a question asked within Explore's filters answers from their list.
  const rows = turn.within && ctx.filteredRows?.length ? ctx.filteredRows : ctx.rows;
  const aiStyle = useAiStyle();
  const today = React.useMemo(() => new Date(turn.at), [turn.at]);
  const first = React.useMemo(
    () => (vocab ? readQuestion(turn, { vocab, lang, rows: ctx.rows }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a turn's question never changes, and the vocabulary is made of the rows
    [vocab, lang, turn.id, turn.trip],
  );
  const gaz = useGazetteer(first?.lookUp || '');
  const read = React.useMemo(() => {
    if (!first?.lookUp) return first;
    return gaz === undefined ? null : readQuestion(turn, { vocab, lang, rows: ctx.rows, gaz });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, [first, gaz]);
  const kinds = useKindRows(read, byId);
  const item = kinds.named || null;
  const town = !!read && !read.scope && !read.kind && !item && read.shape !== 'style' && kinds.ready;

  // The town search: undefined while it runs, null when there is none.
  const [found, setFound] = React.useState(undefined);
  React.useEffect(() => {
    if (!town) return undefined;
    // Perhaps somebody in need: the line stays on this phone.
    if (!retrieve || read.help) { setFound(null); return undefined; }
    let live = true;
    Promise.race([retrieve(read.intent, read.q), later(SEARCH_MS)])
      .then((r) => { if (live) setFound(r || null); }).catch(() => { if (live) setFound(null); });
    return () => { live = false; };
  }, [town, retrieve, read]);

  const plan = React.useMemo(
    () => (town ? townPlan(read, { rows, guided, today, t, lang, byId }) : null),
    [town, read, rows, guided, today, t, lang, byId],
  );
  // What the rules read alone needs no search; the rest waits for it, and
  // then stays as it is: words that come later never move the cards.
  const sure = !!plan?.sure;
  const search = sure ? null : found;
  const facts = React.useMemo(() => {
    if (!plan || search === undefined) return null;
    // Words the rules could not place, but the vectors could, fill what is empty.
    const slots = search?.slots && Object.keys(search.slots).length ? search.slots : null;
    const intent = slots ? { ...plan.intent, facets: { ...slots, ...plan.intent.facets }, semantic: true, unknown: [] } : plan.intent;
    const f = answerFacts(intent, {
      rows: plan.rows, byId, guided, today, price, limit: LIMIT, taste: ctx.taste || null, who: ctx.who || null,
      retrieved: search?.retrieved || null,
    });
    return { f, intent, semantic: !!slots, dense: !!search?.dense };
  }, [plan, search, byId, guided, today, price, ctx.taste, ctx.who]);
  const answer = React.useMemo(() => {
    if (!facts) return null;
    const a = composeAnswer(facts.f, facts.intent, {
      t, lang, labels: { ...labels, month: labels.monthInline || labels.month, place: (id) => byId.get(id)?.city || id },
    });
    // A question about one place was understood by its shape: "wat kost" is no missed word.
    const cant = ['versus', 'when', 'cost', 'trip', 'about'].includes(read.shape) ? null : unknownNote(facts.intent, t);
    if (cant) a.notes.unshift(cant);
    return a;
  }, [facts, read, t, lang, labels, byId]);

  const view = React.useMemo(() => {
    if (!read || (!read.scope && !kinds.ready) || (town && !facts)) return null;
    return answerView({ read, turn, plan, facts, answer, kindRows: kinds.rows, item, today }, ctx);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the parts of ctx an answer is drawn from
  }, [read, turn.on, turn.within, plan, facts, answer, kinds.ready, kinds.rows, item, today, town,
    ctx.t, ctx.lang, ctx.model, ctx.trip, ctx.byId]);

  // The words, from the same facts, once the picture stands.
  const [written, setWritten] = React.useState(turn.written || IDLE);
  const had = !!turn.written;
  const writes = !!facts?.f.picks?.length && !!answer && !!view?.writes && found !== undefined;
  React.useEffect(() => {
    if (had || !writes) return undefined;
    const ctl = new AbortController();
    const monthsText = (d) => (d.climate?.best || []).map((m) => labels.month(m)).join(', ');
    const pack = buildPack({
      question: turn.q, lang, facts: facts.f, answer, passages: found?.passages || [],
      labels: { monthsText, estWord: t('money.est') }, style: aiStyle,
    });
    setWritten({ state: 'writing', sentences: [], backend: null });
    writeAnswer(pack, {
      knownPlaces: (ctx.rows || []).map((p) => p.city),
      cards: facts.f.picks.slice(0, SHOWN).map((p) => ({ id: p.id, city: p.dest.city })),
      type: facts.f.type,
      signal: ctl.signal,
      onSentence: () => {},
    }).then((r) => {
      if (ctl.signal.aborted) return;
      const w = { state: r.state, sentences: r.state === 'done' ? r.sentences : [], backend: r.backend };
      setWritten(w);
      if (r.state === 'done') ctx.onWritten?.(turn.id, w);
    }).catch(() => { if (!ctl.signal.aborted) setWritten({ state: 'error', sentences: [], backend: null }); });
    return () => ctl.abort();
    // The words follow the answer itself, not every label object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answer, writes, had]);

  const { t: tr, lang: tongue } = ctx;
  const top = React.useMemo(() => helpOnTop(first, { t: tr, lang: tongue }), [first, tr, tongue]);
  return {
    view, top, answer, facts: facts?.f || null, written,
    writing: writes && !had && (written.state === 'idle' || written.state === 'writing'),
  };
}
