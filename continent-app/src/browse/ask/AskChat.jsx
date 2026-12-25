import React from 'react';
import { createPortal } from 'react-dom';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { Guide } from '../../components/ui/Guide.jsx';
import { useSettings } from '../../components/SettingsLine.jsx';
import { haptic } from '../../lib/haptics.js';
import { useFocusTrap } from '../../hooks/useFocusTrap.js';
import { loadSearchIndex } from '../../lib/searchIndex.js';
import { loadAskLexicon } from '../../lib/ask/data.js';
import { usePlaceLink } from '../../hooks/usePlaceLink.js';
import { makeRetriever } from '../../lib/ask/retrieve.js';
import { askPlanSeed } from '../../lib/plan/askSeed.js';
import { scrollBehavior } from '../../lib/motion.js';
import { isOn } from '../../lib/flags.js';
import { newId, titleOf } from '../../lib/ask/sessions.js';
import { aiFunnel } from '../../lib/ai/funnel.js';
import { placeVm } from '../explore/front/viewModels.js';
import { useTaste } from '../WhyItMatches.jsx';
import { closeAskChat, hideAskChat } from './askChatStore.js';
import { useAskContext } from './askContext.js';
import { promptsFor } from './askPrompts.js';
import { AskTurn } from './AskTurn.jsx';
import { Photo } from './cards.jsx';
import { Mark } from './marks.jsx';
import { useChats } from './useChats.js';
import '../../styles/99-explore-c-chat.css';

/**
 * The chat with the guide (T570; K1, Explore's final round, comp chat.js).
 * On a phone it grows out of the guide's button over the whole screen, a
 * dialog with its own focus; from 700 px it stands beside the page as a
 * panel that takes nothing away. Empty, it greets with the guide and photo
 * questions; asked, each question and its answer (AskTurn), the newest at the
 * top of the view and the field at the foot.
 *
 * It stays mounted once opened, so a place opened from it and Back finds the
 * same thread at the same height; the thread in hand is kept for a reload.
 *
 *   open, how   whether it shows, and how it comes or goes (askChatStore.js)
 *   seed        { text } a question handed over by another door
 *   t, lang, guided, rows, countries, labels, price, trip   as before
 *   onShowList({ kind, state, map })   the answer in Explore's own list
 *   onApply(facets, keep), onOpenPlace(id), onPlanTrip(seed), filters,
 *   favorites, onToggleFav
 */
const RETRIEVE = makeRetriever();
const loadReader = () => import('./reader.jsx');
const PHONE = '(max-width: 699px)';
const EARLIER = 30;
const FEATURE = { trails: 'trail', beaches: 'beach', lakes: 'lake', mountains: 'mountain', cycling: 'cycle' };
/** Walks and rides are numbered per country, so their star names it. */
const starCc = (kind, vm) => (kind === 'trail' || kind === 'cycle' ? vm.cc : '');

function useMedia(q) {
  const [m, setM] = React.useState(() => window.matchMedia(q).matches);
  React.useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}

/** A phone's keyboard takes the foot of the screen: the chat keeps the rest. */
function useRoom(ref, on) {
  React.useEffect(() => {
    const vv = window.visualViewport;
    const el = ref.current;
    if (!on || !vv || !el) return undefined;
    const fit = () => {
      const less = window.innerHeight - vv.height > 80;
      el.style.height = less ? `${Math.round(vv.height)}px` : '';
      el.style.bottom = less ? 'auto' : '';
      el.style.top = less ? `${Math.round(vv.offsetTop)}px` : '';
    };
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    return () => {
      vv.removeEventListener('resize', fit);
      vv.removeEventListener('scroll', fit);
      el.style.height = '';
      el.style.bottom = '';
      el.style.top = '';
    };
  }, [ref, on]);
}

/** Where the chat grows from: the guide's button, seen from the panel. */
function placeSpot(panel) {
  const at = document.querySelector('.xc-gd')?.getBoundingClientRect();
  const box = panel.getBoundingClientRect();
  if (!at?.width || !box.width) return;
  panel.style.setProperty('--xc-x', `${Math.round(at.left + at.width / 2 - box.left)}px`);
  panel.style.setProperty('--xc-y', `${Math.round(at.top + at.height / 2 - box.top)}px`);
}

function Welcome({ t, lang, prompts, onAsk, headRef }) {
  return (
    <>
      <div className="xc-hi"><Guide size="xl" /></div>
      <h2 className="xc-h" tabIndex={-1} ref={headRef}>{t('askv.hello')}</h2>
      <ul className="xc-pr">
        {prompts.map((x) => (
          <li key={x.q}>
            <Pressable className="xc-b xc-ask" haptic="tick" onClick={() => onAsk(x.q)}>
              {x.place ? <Photo vm={placeVm(x.place, { lang })} sizes="150px" />
                : x.src?.startsWith('http') ? <Photo vm={{ kind: 'places', img: x.src, photo: null }} sizes="150px" />
                  : <img src={x.src} alt="" width="150" height="126" decoding="async" />}
              <b>{x.q}</b>
            </Pressable>
          </li>
        ))}
      </ul>
    </>
  );
}

function History({ t, chats, onNew, onPick, onDelete }) {
  return (
    <div className="xc-hs">
      <div className="xc-hr is-new">
        <Pressable className="xc-b" haptic="tick" onClick={onNew}><i><Mark d="plus" size={22} w={2.6} /></i><b>{t('askv.new')}</b></Pressable>
      </div>
      {chats.length > 0 ? <h3 style={{ '--j': 1 }}>{t('askv.earlier')}</h3> : <p className="xc-tx">{t('askChat.historyEmpty')}</p>}
      {chats.slice(0, EARLIER).map((c, i) => (
        <div key={c.id} className="xc-hr" style={{ '--j': Math.min(i + 2, 12) }}>
          <Pressable className="xc-b" haptic="tick" onClick={() => onPick(c)}><i><Mark d="clock" size={20} w={2.1} /></i><b>{c.title}</b></Pressable>
          <Pressable className="xc-b xc-del" haptic="warn" aria-label={t('askChat.delete', { title: c.title })} onClick={() => onDelete(c.id)}>
            <Mark d="bin" size={18} w={2} />
          </Pressable>
        </div>
      ))}
    </div>
  );
}

export default function AskChat(props) {
  const {
    t, lang, guided, rows, countries, labels, price, trip, seed, open, how, filters = null,
    onOpenPlace, onPlanTrip, onApply, onShowList, favorites, onToggleFav,
  } = props;
  const isPhone = useMedia(PHONE);
  const scene = useAskContext();
  const { subject, doors } = scene;
  const settings = useSettings();
  const model = settings?.model || null;
  const panelRef = React.useRef(null);
  const boxRef = React.useRef(null);
  const listRef = React.useRef(null);
  const fieldRef = React.useRef(null);
  const titleRef = React.useRef(null);
  const closeRef = React.useRef(null);

  // The vocabulary, built once.
  const [index, setIndex] = React.useState(null);
  const [lexicon, setLexicon] = React.useState(undefined);
  // What reads and answers comes after the first paint; when the line drops it is asked for again.
  const [reader, setReader] = React.useState(null);
  const readerRef = React.useRef(null);
  React.useEffect(() => {
    let live = true;
    let timer = 0;
    const get = () => loadReader().then((m) => { readerRef.current = m; if (live) setReader(m); }, () => { if (live) timer = setTimeout(get, 3000); });
    get();
    return () => { live = false; clearTimeout(timer); };
  }, []);
  React.useEffect(() => {
    loadSearchIndex().then((ix) => setIndex(ix || {})).catch(() => setIndex({}));
    loadAskLexicon().then((l) => setLexicon(l || null));
  }, []);
  // T1215 (T1153-d): the place linker reads unknown place words, behind its flag.
  const link = usePlaceLink({ index, lexicon, rows });
  const vocab = React.useMemo(
    () => (reader && guided && rows?.length && index && lexicon !== undefined
      ? reader.buildAskVocab({ t, lang, guided, rows, countries, index, lexicon, link }) : null),
    [reader, guided, rows, countries, index, lexicon, t, lang, link],
  );
  const byId = React.useMemo(() => new Map((rows || []).map((p) => [p.id, p])), [rows]);

  const { chats, chat, chatRef, setChat, keep, remove } = useChats();
  const [view, setView] = React.useState('chat');
  const [text, setText] = React.useState('');
  const talks = view === 'history' || !!chat;

  // The page it was opened on, until the traveller asks about more than that.
  const [off, setOff] = React.useState('');
  const here = subject && `${subject.kind}:${subject.id}` !== off ? subject : null;
  // T573: Explore's filters are offered, never assumed.
  const filterText = React.useMemo(() => {
    const list = filters?.labels || [];
    try { return list.length ? new Intl.ListFormat(lang, { type: 'conjunction' }).format(list) : ''; } catch { return list.join(', '); }
  }, [filters, lang]);
  const [within, setWithin] = React.useState(false);
  const now = React.useRef({});
  now.current = { here, within: within && !here ? filterText : '', lang };

  const ask = React.useCallback(async (q) => {
    const question = String(q || '').trim();
    if (!question) return;
    // Whether it goes on from the last one is for the reader to say; a first question waits for nothing.
    if (chatRef.current?.turns.length && !readerRef.current) readerRef.current = await loadReader().catch(() => null);
    const at = Date.now();
    const cur = chatRef.current;
    const last = cur?.turns[cur.turns.length - 1] || null;
    const n = now.current;
    const turn = {
      id: newId(at), q: question, at,
      // T572: the place the last answer was about, for a follow-up to use.
      ...(last?.subject ? { ref: last.subject } : {}),
      ...(last && readerRef.current?.goesOn(question, n.lang, last) ? { base: [...(last.base || []), last.q].slice(-4) } : {}),
      ...(n.here ? { on: { kind: n.here.kind, id: n.here.id, name: n.here.name, cc: n.here.cc || '', photo: n.here.photo || '' } } : {}),
      ...(n.within ? { within: n.within } : {}),
      // So that two jokes in a row do not get the same line (talkView.js).
      ...(cur && isOn('ask-talk') ? { before: cur.turns.slice(-3).map((x) => x.q) } : {}),
    };
    keep(cur ? { ...cur, at, turns: [...cur.turns, turn] } : { id: newId(at), title: titleOf(question), at, turns: [turn] });
    setText('');
    setView('chat');
    // S4: every question gets an answer, a declined one too.
    aiFunnel('ask_answer');
    // The tapped question leaves the screen; the focus stays in the chat.
    const at0 = document.activeElement;
    if (at0 && at0 !== fieldRef.current && boxRef.current?.contains(at0)) boxRef.current.focus({ preventScroll: true });
  }, [chatRef, keep]);
  const patch = React.useCallback((id, more) => {
    const cur = chatRef.current;
    if (!cur?.turns.some((x) => x.id === id)) return;
    keep({ ...cur, turns: cur.turns.map((x) => (x.id === id ? { ...x, ...more } : x)) });
  }, [chatRef, keep]);
  const onWritten = React.useCallback((id, written) => patch(id, { written }), [patch]);

  // A question handed over is asked once (T621: StrictMode runs this twice),
  // in a talk of its own.
  const askedSeed = React.useRef(null);
  React.useEffect(() => {
    if (!seed?.text || askedSeed.current === seed) return;
    askedSeed.current = seed;
    setChat(null);
    ask(seed.text);
  }, [seed, ask, setChat]);

  // Coming and going. It stays mounted, hidden, so the thread is as it was.
  const [phase, setPhase] = React.useState('in');
  React.useLayoutEffect(() => {
    const el = panelRef.current;
    if (!el) return undefined;
    placeSpot(el);
    if (open) {
      setPhase(how === 'back' ? 'still' : 'in');
      return undefined;
    }
    setPhase((p) => (p === 'gone' ? p : how === 'aside' ? 'aside' : 'out'));
    const id = setTimeout(() => setPhase('gone'), how === 'aside' ? 240 : 420);
    return () => clearTimeout(id);
  }, [open, how]);
  const hidden = !open && phase === 'gone';
  const scrolled = React.useRef(0);
  React.useLayoutEffect(() => { if (!hidden && boxRef.current) boxRef.current.scrollTop = scrolled.current; }, [hidden]);

  // The newest question goes to the top of the view, its answer under it.
  const turns = chat?.turns.length || 0;
  const seen = React.useRef({ id: chat?.id, n: turns });
  React.useEffect(() => {
    const was = seen.current;
    seen.current = { id: chat?.id, n: turns };
    if (!turns || view !== 'chat') return;
    const smooth = was.id === chat?.id && turns > was.n && turns > 1;
    requestAnimationFrame(() => {
      const last = listRef.current?.lastElementChild;
      if (last) boxRef.current?.scrollTo({ top: last.offsetTop - 14, behavior: smooth ? scrollBehavior() : 'auto' });
    });
  }, [turns, chat?.id, view]);

  // The lamp swings while an answer is made.
  const [landed, setLanded] = React.useState('');
  const onLand = React.useCallback((id) => setLanded(id), []);
  const last = chat?.turns[turns - 1] || null;
  const thinking = view === 'chat' && !!last && landed !== last.id;

  const shut = React.useCallback(() => closeAskChat(), []);
  useRoom(panelRef, open && isPhone);
  // A phone lands on the heading, so the keyboard does not cover the questions.
  // Read when the trap opens: the first question must not move the focus.
  const [firstRef] = React.useState(() => ({ get current() { return titleRef.current || closeRef.current; } }));
  useFocusTrap(panelRef, shut, { initialFocusRef: firstRef, enabled: isPhone && open });
  React.useEffect(() => {
    if (isPhone || !open) return undefined;
    // A finger on a tablet would call up the keyboard over the questions.
    if (window.matchMedia('(hover: hover)').matches) fieldRef.current?.focus({ preventScroll: true });
    const onEscape = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const at = document.activeElement;
      if (!panelRef.current?.contains(at) && at && at !== document.body) return;
      e.preventDefault();
      shut();
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [isPhone, open, shut]);

  // T766: the traveller's taste, so the guide ranks with Explore's own fit.
  const taste = useTaste();
  // E5: who travels moves the good months, as in Explore's month filter.
  const who = React.useMemo(
    () => ({ avoid: settings?.avoid || [], children: settings?.children || 0, babies: settings?.babies || 0 }),
    [settings?.avoid, settings?.children, settings?.babies]);
  const opens = React.useRef({});
  opens.current = { isPhone, onOpenPlace, onPlanTrip, onApply, onShowList, onToggleFav, favorites, doors };
  const act = React.useMemo(() => ({
    onOpen: (vm) => {
      const o = opens.current;
      if (o.isPhone) hideAskChat();
      if (vm.kind === 'places') o.onOpenPlace(vm.id);
      else o.doors.feature?.(FEATURE[vm.kind], { id: vm.id, cc: vm.cc });
    },
    onPlan: (route, q) => {
      const plan = askPlanSeed({ transport: 'public', ...route }, q, { lang: now.current.lang });
      aiFunnel('ask_to_plan');
      hideAskChat();
      opens.current.onPlanTrip(plan || { transport: 'public', ...route });
    },
    onList: (list, map = false) => {
      const show = () => {
        const o = opens.current;
        o.doors.leave?.();
        if (o.onShowList && list.state) o.onShowList({ kind: list.kind, state: list.state, map });
        else if (list.kind !== 'places') o.doors.section?.(list.kind, list.state?.cc?.[0]);
        else o.onApply?.(list.facets || {}, false);
      };
      if (opens.current.isPhone) closeAskChat({ restoreFocus: false, then: show });
      else show();
    },
    isFav: (kind, vm) => (kind === 'dest' ? !!opens.current.favorites?.has?.(vm.id)
      : !!opens.current.doors.isFavorite?.(vm.id, kind, starCc(kind, vm))),
    onFav: (kind, vm) => (kind === 'dest' ? opens.current.onToggleFav?.(vm.id)
      : opens.current.doors.toggleFav?.(vm.id, kind, starCc(kind, vm))),
  }), []);
  const starred = doors.favorites;
  const ctx = React.useMemo(() => ({
    t, lang, rows, byId, guided, price, labels, model, retrieve: RETRIEVE, trip, filteredRows: filters?.rows || null, taste, who,
    favorites, starred, ...act, onPlan: onPlanTrip ? act.onPlan : null, onWritten, onView: patch, onLand, onAsk: ask,
  }), [t, lang, rows, byId, guided, price, labels, model, trip, filters, taste, who, favorites, starred, act, onPlanTrip, onWritten, patch, onLand, ask]);

  const prompts = React.useMemo(() => promptsFor({ subject: here, kind: scene.kind }, { t, lang, byId }), [here, scene.kind, t, lang, byId]);
  const submit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    haptic('confirm');
    ask(text);
  };
  const chip = !!here || !!filterText;
  const cls = ['xc', open ? phase === 'in' && 'is-in' : phase === 'aside' ? 'is-aside' : 'is-out',
    talks && 'is-on', text.trim() && 'is-typing'].filter(Boolean).join(' ');

  return createPortal(
    <section ref={panelRef} className={cls} hidden={hidden} inert={open ? undefined : ''} style={{ '--xc-chip': chip ? '52px' : '0px' }}
      role={isPhone ? 'dialog' : 'complementary'} aria-modal={(isPhone && open) || undefined} aria-label={t('askChat.title')}
      onClick={(e) => e.stopPropagation()}>
      <header className="xc-top">
        <Pressable className="xc-b xc-rb" haptic="tick" aria-label={t('askv.history')} aria-pressed={view === 'history'}
          onClick={() => setView((v) => (v === 'history' ? 'chat' : 'history'))}><Mark d="clock" size={22} w={2.1} /></Pressable>
        <p className="xc-who" aria-hidden={!talks || undefined}><Guide size="sm" thinking={thinking} /><b>Viantra</b></p>
        <Pressable ref={closeRef} className="xc-b xc-rb" haptic="tick" aria-label={t('askv.close')} onClick={shut}><Mark d="close" size={21} w={2.4} /></Pressable>
      </header>
      <div className="xc-scr" ref={boxRef} tabIndex={-1} role="log" aria-live="polite" onScroll={(e) => { if (open) scrolled.current = e.currentTarget.scrollTop; }}>
        {view === 'history' ? (
          <History t={t} chats={chats} onDelete={remove}
            onNew={() => { setChat(null); setView('chat'); setText(''); scrolled.current = 0; }}
            onPick={(c) => { setChat(c); setView('chat'); }} />
        ) : chat ? (
          <ol className="xc-turns" ref={listRef}>
            {chat.turns.map((turn, i) => <AskTurn key={turn.id} reader={reader} turn={turn} vocab={vocab} ctx={ctx} latest={i === turns - 1} />)}
          </ol>
        ) : <Welcome t={t} lang={lang} prompts={prompts} onAsk={ask} headRef={titleRef} />}
      </div>
      <form className="xc-in" onSubmit={submit}>
        {here ? (
          <div className="xc-cx">
            {here.photo && <img src={here.photo} alt="" width="34" height="34" decoding="async" />}
            <span>{here.name}</span>
            <Pressable className="xc-b" haptic="tick" aria-label={t('askv.only', { place: here.name })} onClick={() => setOff(`${here.kind}:${here.id}`)}>
              <Mark d="close" size={15} w={2.8} />
            </Pressable>
          </div>
        ) : filterText && (
          <div className="xc-cx is-filters">
            <Pressable className="xc-b" haptic="tick" aria-pressed={within} aria-label={`${t('askv.filters')}: ${filterText}`} onClick={() => setWithin((v) => !v)}>
              <Mark d="filter" size={18} w={2.2} />{t('askv.filters')}
            </Pressable>
          </div>
        )}
        <label className="xc-box">
          <input ref={fieldRef} type="text" value={text} placeholder={t('askv.field')} aria-label={t('askChat.inputLabel')} maxLength={300}
            enterKeyHint="send" autoComplete="off" onChange={(e) => setText(e.target.value)} />
          <Pressable type="submit" className="xc-b xc-send" aria-label={t('askChat.send')} aria-disabled={!text.trim() || undefined}>
            <Mark d="send" size={22} w={2.6} />
          </Pressable>
        </label>
      </form>
    </section>, document.body);
}
