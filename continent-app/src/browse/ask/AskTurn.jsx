import React from 'react';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { Guide } from '../../components/ui/Guide.jsx';
import { AiMark, AiReport } from '../../components/AiMark.jsx';
import { placeVm } from '../explore/front/viewModels.js';
import { localTownName } from '../../lib/townNames.js';
import { prefersReducedMotion } from '../../lib/motion.js';
import { helpParts } from '../../lib/ask/compose.js';
import { haptic } from '../../lib/haptics.js';
import { replyText } from '../../lib/ask/reply.js';
import { followUps } from '../../lib/ask/view.js';
import { googleFlightsLink } from '../../lib/flights/flights.js';
import { formatMoney } from '../../lib/money.js';
import { priceFigure } from '../../lib/settings/prices.js';
import { HELP_PAGES } from '../../data/emergency-numbers.js';
import { AnswerActions } from './AnswerActions.jsx';
import { CardRow, CostCard, Months, More, StylesCard, TripCard, Versus } from './cards.jsx';
import { TripMore } from './TripMore.jsx';
import { useAnswer } from './useAnswer.js';

/**
 * One question and its answer (T571; K1, Explore's final round, the comp's
 * chat). The question stands right in terracotta. The guide walks three dots
 * while the answer is made, never under a second, so an answer that was ready
 * never snaps in. Then one line, the cards that fly in, what to do with them,
 * and at most three questions to go on with. The model's own words, when it
 * writes any, stand under that: nothing above them moves when they land.
 *
 *   turn      { id, q, at, base?, on?, ref?, within?, written?, v?, subject? };
 *             `pick` and `notYet` on turns saved before this round
 *   latest    the newest turn: it carries the questions to go on with
 */
const MIN_MS = 950;

/** When an answer may show; a turn read back from history shows at once. */
function useArrival(turn, ready, onLand) {
  const [fresh] = React.useState(() => Date.now() - (turn.at || 0) < 5000);
  const [waited, setWaited] = React.useState(!fresh);
  React.useEffect(() => {
    if (waited) return undefined;
    const id = setTimeout(() => setWaited(true), MIN_MS);
    return () => clearTimeout(id);
  }, [waited]);
  const land = ready && waited;
  React.useEffect(() => { if (land) onLand?.(turn.id); }, [land, onLand, turn.id]);
  return { land, isNew: fresh && !prefersReducedMotion() };
}

function Walk({ t, small = false }) {
  return (
    <div className={`xc-w${small ? ' is-sm' : ''}`} role="status">
      <span className="sr-only">{t(small ? 'askChat.typing' : 'askv.thinking')}</span>
      {!small && <Guide size="sm" thinking />}
      <i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />
    </div>
  );
}

/** Where a number can be called with one tap. On a desktop it stays text. */
const canCall = () => window.matchMedia?.('(pointer: coarse)').matches;
/** A line of help: its site opens on the page of the country they are in, its number calls. */
function helpLine(text, cc) {
  return helpParts(text, cc).map((x, i) => {
    if (x.call) return canCall() ? <a key={i} className="xc-call" href={`tel:${x.call}`} onClick={() => haptic('confirm')}>{x.call}</a> : x.call;
    if (x.site) return <a key={i} className="xc-hl" href={`https://${x.site}${HELP_PAGES.has(cc) ? `/countries/${cc.toLowerCase()}` : ''}`} target="_blank" rel="noopener noreferrer">{x.site}</a>;
    return x;
  });
}

/** The line, its figure in the price's own terracotta. A line of help (`cc` is given, null for an unknown country) opens and calls. */
function Say({ say, price, cc }) {
  const at = price ? say.indexOf(price) : -1;
  return <h3 className="xc-an">{at < 0 ? (cc === undefined ? say : helpLine(say, cc)) : <>{say.slice(0, at)}<s>{price}</s>{say.slice(at + price.length)}</>}</h3>;
}

function GoOn({ t, items, onAsk }) {
  if (!items?.length) return null;
  return (
    <ul className="xc-f xc-late" style={{ '--j': 2 }} aria-label={t('ask.tryOne')}>
      {items.map((q) => <li key={q}><Pressable className="xc-b xc-fu" haptic="tick" onClick={() => onAsk(q)}>{q}</Pressable></li>)}
    </ul>
  );
}

/** What was said, for "Report". */
function reportOf(turn, view, written) {
  const said = replyText(written?.sentences || []);
  const names = (view.cards || []).map((c) => c.vm.name);
  return { feature: 'ask', question: turn.q, answer: said || [view.say, names.join(', ')].filter(Boolean).join(' '), model: said ? written.backend || null : null };
}

function Body({ turn, view, ctx }) {
  const { t, lang } = ctx;
  const plan = (route) => (ctx.onPlan && route?.stops?.length ? () => ctx.onPlan(route, turn.q) : null);
  switch (view.type) {
    case 'versus': return (
      <>
        <Versus t={t} lang={lang} view={view} onOpen={ctx.onOpen} />
        {view.rows.length > 0 && (
          <More label={t('askv.vsMore')}>
            {view.rows.map((r) => (
              <React.Fragment key={r.label}>
                <h5>{r.label}</h5>
                <dl>{r.cells.map((c) => <React.Fragment key={c.id}><dt>{c.name}</dt><dd>{c.said}</dd></React.Fragment>)}</dl>
              </React.Fragment>
            ))}
          </More>
        )}
      </>
    );
    case 'when': return <Months t={t} lang={lang} view={view} />;
    case 'cost': return <CostCard t={t} view={view} />;
    case 'style': return <StylesCard t={t} />;
    case 'trip': return (
      <>
        <TripCard t={t} view={view} onOpen={ctx.onOpen} onPlan={plan(view.route)} />
        <TripMore t={t} lang={lang} dest={view.dest} month={view.month} trip={ctx.trip} />
      </>
    );
    case 'outside': return view.flights ? (
      <a className="xc-link" target="_blank" rel="noopener noreferrer"
        href={googleFlightsLink(ctx.trip.origin, view.place, ctx.trip.depart || new Date().toISOString().slice(0, 10), { back: ctx.trip.back, lang })}>
        {t('askChat.outside.flights', { place: view.place })}
      </a>
    ) : null;
    default: return (
      <>
        {view.cards?.length > 0 && <CardRow cards={view.cards} onOpen={ctx.onOpen} label={t('askChat.placesLabel')} />}
        {view.type === 'plan' && plan(view.route) && (
          <Pressable className="xc-b xc-go xc-make xc-late" haptic="confirm" onClick={plan(view.route)}>{t('askv.make')}</Pressable>
        )}
        <AnswerActions view={view} ctx={ctx} />
        {view.parts?.length > 0 && (
          <More label={t('askv.parts')}>
            {view.parts.map((p) => (
              <React.Fragment key={p.id}>
                <h5>{p.name}</h5>
                <dl>
                  {p.lines.map((l) => <React.Fragment key={l.label}><dt>{l.label}</dt><dd>{l.eur}</dd></React.Fragment>)}
                </dl>
                {p.unpriced.map((u) => <p key={u}>{u}</p>)}
              </React.Fragment>
            ))}
          </More>
        )}
      </>
    );
  }
}

function Turn({ turn, ctx, latest, view, top = null, written = null, writing = false }) {
  const { t } = ctx;
  const { land, isNew } = useArrival(turn, !!view, ctx.onLand);
  const words = written?.state === 'done' ? replyText(written.sentences) : '';
  const notes = [...(view?.notes || []), ...(turn.within ? [t('askChat.within', { filters: turn.within })] : [])];
  // The tapped line is gone: the focus goes to the help, and the answer comes under it.
  const topRef = React.useRef(null);
  const tapped = React.useRef(false);
  React.useEffect(() => { if (top && tapped.current) { tapped.current = false; topRef.current?.focus({ preventScroll: true }); } }, [top]);
  return (
    <li className={`xc-t${isNew ? ' is-new' : ''}`} data-type={land ? view.type : undefined}>
      <p className="xc-me"><span className="sr-only">{t('askChat.you')}: </span>{turn.q}</p>
      {top && <div className="xc-a xc-stay" ref={topRef} tabIndex={-1}><Say say={top.say} cc={top.cc} /></div>}
      {!land && <Walk t={t} />}
      {land && (
        <div className="xc-a">
          <Say say={view.say} price={view.price && typeof view.price === 'string' ? view.price : null} cc={view.help ? undefined : view.helpCc} />
          {view.help && <p className="xc-tx xc-help">{helpLine(view.help, view.helpCc)}</p>}
          {view.back && <Pressable className="xc-b xc-back" haptic="tick" onClick={() => { tapped.current = true; ctx.onView?.(turn.id, { trip: true, v: null, subject: null }); }}>{t('askNeed.trip')}</Pressable>}
          <Body turn={turn} view={view} ctx={ctx} />
          {latest && <GoOn t={t} items={view.follow} onAsk={ctx.onAsk} />}
          {writing && <Walk t={t} small />}
          {words && <p className="xc-tx xc-late">{words}</p>}
          {notes.length > 0 && <ul className="xc-notes">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          {!writing && (
            <div className="xc-ai">
              {words ? <AiMark plain report={reportOf(turn, view, written)} /> : <AiReport {...reportOf(turn, view, null)} />}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function AnswerTurn({ turn, vocab, ctx, latest, after }) {
  const { view, top, written, writing } = useAnswer(turn, vocab, ctx, after);
  const { onView } = ctx;
  const subject = view?.subject || null;
  const type = view?.type || '';
  // What this answer was about, for the next question to point back to, and
  // which answer it was, for "Also without a car" to go on from.
  React.useEffect(() => {
    if (!type) return;
    const next = subject ? { id: subject.id, city: subject.city } : null;
    if (turn.v !== type || (turn.subject?.id || null) !== (next?.id || null)) onView?.(turn.id, { v: type, subject: next });
  }, [type, subject, turn.v, turn.subject, turn.id, onView]);
  return <Turn turn={turn} ctx={ctx} latest={latest} view={view} top={top} written={written} writing={writing} />;
}

/** Turns kept from before this round: a place picked from a list, and "Not
 *  yet". They read as a trip and as three questions. */
function KeptTurn({ turn, ctx, latest }) {
  const { t, lang, byId, labels, model } = ctx;
  const view = React.useMemo(() => {
    if (turn.notYet) {
      const month = labels.month(turn.notYet.month || ((new Date(turn.at).getMonth() + 1) % 12) + 1);
      return { type: 'none', say: t('askChat.notYetReply'), follow: [t('askChat.ask.warm', { month }), t('askChat.start.cheap', { month }), t('askChat.ask.quiet', { month })] };
    }
    const dest = byId.get(turn.pick.id);
    if (!dest) return { type: 'none', say: t('ask.lead.noPlace'), follow: [] };
    const place = localTownName(dest.id, dest.city, lang);
    const f = priceFigure({ cost: dest.cost }, { ...(model || {}), priceSpan: 'trip', nights: 3, excluded: [...(model?.excluded || []), 'flight'] });
    return {
      type: 'trip', say: t('askChat.picked', { place }), dest, vm: placeVm(dest, { lang }), days: 3,
      sub: t('askv.days', { n: 3 }), price: { eur: f.eur, basis: t(...f.basis) }, month: turn.pick.month || null,
      route: { stops: [{ dest: dest.id, nights: 3 }] },
      follow: followUps('trip', { place }, { t, money: (v) => formatMoney(v) }),
    };
  }, [turn, t, lang, byId, labels, model]);
  return <Turn turn={turn} ctx={ctx} latest={latest} view={view} />;
}

export function AskTurn(props) {
  return props.turn.pick || props.turn.notYet ? <KeptTurn {...props} /> : <AnswerTurn {...props} />;
}
