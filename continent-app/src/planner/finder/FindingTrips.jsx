import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { StyleTab } from '../../components/StyleTab.jsx';
import { StateScreen } from '../../components/StatePicture.jsx';
import { SheetHead, StepTitle } from '../flow/PlanStage.jsx';
import { formatMoney } from '../../lib/money.js';
import { useBcp47, useMonths, whenText } from '../flow/flowHooks.js';
import { useKeepTrip, useTripFinder } from './finderHooks.js';
import { answerChips, countWord, groupHead, stageLines, tripName, tripPhotos, widenQuestion } from './finderText.js';
import { totalUnit } from './priceCard.js';
import { durationMs, prefersReducedMotion } from '../../lib/motion.js';
import { TripsForYou } from './TripsForYou.jsx';
import { FoundTripPage } from './FoundTripPage.jsx';
import { planOf } from './planOf.js';
import '../../styles/87-trip-finder.css';

// Decide together (T808) rides in this chunk: App opens it from a link. Its
// own chunk made the bundler split SheetShell out, one more preload a page.
export { default as TogetherSheet } from './TogetherSheet.jsx';
// The kept trips' price since (T807), for the Plan home and My trips.
// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export { dropsFor } from '../../lib/recommend/kept.js';
// T864, T865: two doors' screens ride in this chunk with the engine they run.
export { FlightFirstScreen, KnowBuildScreen } from './DoorScreens.jsx';
// G12 L6: the place lander is the revived KnowBuildScreen.
export { KnowBuildScreen as PlaceLander } from './DoorScreens.jsx';

const PARTY_TITLE = { solo: 'solo', couple: 'couple', friends: 'friends', family: 'family', group: 'group' };

/** The least time the search stands, from its first frame, and the beat
 *  "8 trips found" holds before the list. A run already done when the
 *  screen opens (back from a trip) skips both.
 *  G12 early results (owner decision 2026-11-25): was 4 s (plan flow walk
 *  2026-10-30). On an emulated phone the pricing alone outlasted it, so it
 *  never bound there; with rank 1 shown as soon as it settles, a desktop
 *  can settle it within a few hundred ms. What is kept is only the part
 *  that prevents a flash: the searching screen stays long enough for its
 *  steps to land and be read (about 1 s), instead of blinking away. */
const MIN_STAND_MS = 1000;
const FOUND_BEAT_MS = 700;
// K1 step D: the three steps land one after another from STEPS_FROM_MS;
// the list waits until the last has landed (onLanded), so the moment is
// never cut short (it was: the list could leave while the brief still landed).
const STEPS_FROM_MS = 640;
const STEP_EVERY_MS = 160;
// The trips priced so far that the wait keeps: the middle card's two (the
// one sliding in over the last) and the two side cards.
const KEEP_SEEN = 4;
// K1 open points: the moment stands until it has shown something: the
// first priced trip's photo on screen for SHOWN_BEAT_MS, so a run that
// prices every trip at once still shows a place before the list. A slow
// photo never holds the list past HOLD_CAP_MS from the first frame. Named
// constants, not motion tokens: under reduced motion the content keeps the
// same timing (only the slide goes), and durationMs() is 0 there.
const SHOWN_BEAT_MS = 900;
const HOLD_CAP_MS = 2500;
// The answers a "nothing found" state names as chips: where from, when, the budget.
const SEARCHED = { from: HouseIcon.pinSolid, when: HouseIcon.whenDates, budget: HouseIcon.coin };

/**
 * The wait (T797, T867; K1, reel tabs v2, checkpoint D2+D3, approved
 * 2026-12-02): on the sand ground, the title, the count of trips priced
 * running up, three large photo cards in a rhythm, small, large, small (the
 * trips priced so far, each photo on its subject; the middle one slides in
 * over the last, never fades), then the three lines of real work, each a
 * numbered disc that ticks when its stage is done, the one in hand ringed.
 * The best trip so far settles at the foot. Every figure is the engine's own
 * (useTripFinder: priced, total, last, early, stages). Under reduced motion
 * nothing slides or spins; the ticks and the count still come.
 *
 * The two ways it can end empty are designed states (owner note 2): a
 * picture, one line, the searched answers as chips, the one button and
 * Trip settings as the quiet way.
 *
 *   onLanded()   the steps have landed: the list may rise
 */
export function FindingTrips({ settings, finder, onBack, onClose = null, onWiden, onSettings = null, guide, onLanded = null }) {
  const { t, lang } = useI18n();
  const months = useMonths();
  const bcp47 = useBcp47();
  const titleRef = useRef(null);
  const when = whenText(t, settings.when, months, bcp47);
  const lines = useMemo(
    () => stageLines(settings, { t, lang, when, data: finder.data, origin: finder.origin, stayTier: finder.stayTier }),
    [settings, finder.data, finder.origin, finder.stayTier, t, lang, when.start, when.end], // eslint-disable-line react-hooks/exhaustive-deps -- when is rebuilt each render from its parts
  );
  const failed = finder.trips && finder.trips.length === 0;
  const kind = PARTY_TITLE[settings.party.kind] || 'solo';
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const mountAt = useRef(Date.now());
  const landAt = reduced ? 0 : STEPS_FROM_MS + lines.length * STEP_EVERY_MS + durationMs('--dur-3');

  // The trips priced so far, in the order they were priced: every new
  // `last` joins the end.
  const [seen, setSeen] = useState([]);
  const last = finder.last || null;
  useEffect(() => {
    if (!last) return;
    setSeen((cur) => (cur.some((x) => x.id === last.id) ? cur : [...cur, last].slice(-KEEP_SEEN)));
  }, [last?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- one entry per trip priced

  // A photo shows (with its fade and name) only once it has loaded; until
  // then its card is the soft empty frame. Load events do not bubble, so
  // the cards listen in the capture phase.
  const cardsRef = useRef(null);
  const [loaded, setLoaded] = useState(() => new Set());
  useEffect(() => {
    const el = cardsRef.current;
    if (!el) return undefined;
    const mark = (img) => {
      const id = img?.closest?.('[data-trip]')?.getAttribute('data-trip');
      if (id) setLoaded((cur) => (cur.has(id) ? cur : new Set(cur).add(id)));
    };
    const onLoad = (e) => { if (e.target?.tagName === 'IMG') mark(e.target); };
    el.addEventListener('load', onLoad, true);
    const imgs = [...el.querySelectorAll('img')];
    const each = (img) => () => mark(img);
    const own = imgs.map((img) => {
      if (img.complete && img.naturalWidth) { mark(img); return null; }
      const f = each(img);
      img.addEventListener('load', f);
      return [img, f];
    }).filter(Boolean);
    return () => {
      el.removeEventListener('load', onLoad, true);
      own.forEach(([img, f]) => img.removeEventListener('load', f));
    };
  }, [seen, loaded]);

  const destinations = finder.data?.destinations;
  const photoOf = (trip) => tripPhotos(trip, destinations).find((p) => p?.url) || null;
  // A trip with no photo at all draws the world tile at once: it counts as shown.
  const ready = (trip) => loaded.has(trip.id) || !photoOf(trip);
  // The middle card holds the newest priced trip whose photo is in; the two
  // priced last ride under it, so the next one slides in once it has loaded.
  // A run that prices every trip in one go names no "last": then the best
  // trips stand in, so the middle card is never left empty sand.
  const cand = [...[...seen].reverse(), ...(finder.shown || []), ...(finder.trips || []), ...(finder.early || [])]
    .filter((x, i, a) => x && a.findIndex((y) => y?.id === x.id) === i);
  const top = cand.find((x) => loaded.has(x.id)) || cand.find(ready) || null;
  const latest = seen.slice(-2);
  const now = [...latest.filter((x) => x.id !== top?.id), top].filter(Boolean);

  // The list may rise once the steps have landed and a photo has stood its
  // beat, or at the cap (K1 open points).
  const [shownAt, setShownAt] = useState(0);
  useEffect(() => { if (top && !shownAt) setShownAt(Date.now()); }, [top, shownAt]);
  const [placed, setPlaced] = useState(false);
  useEffect(() => {
    if (placed) return undefined;
    const at = Math.min(HOLD_CAP_MS, Math.max(landAt, shownAt ? shownAt - mountAt.current + SHOWN_BEAT_MS : Infinity));
    const id = setTimeout(() => setPlaced(true), Math.max(0, at - (Date.now() - mountAt.current)));
    return () => clearTimeout(id);
  }, [placed, landAt, shownAt]);
  useEffect(() => { if (placed) onLanded?.(); }, [placed, onLanded]);
  useEffect(() => { titleRef.current?.focus({ preventScroll: true }); }, []);

  const head = (
    <>
      <SheetHead onBack={onBack} backLabel={t('pf.back')} onClose={onClose} closeLabel={t('pf.exit')} />
      <StyleTab styleId={settings.style || ''} />
    </>
  );

  if (failed) {
    const q = widenQuestion(settings, guide);
    const widen = t(q === 'g:budget' ? 'tf.load.widenBudget' : q === 'g:reach' ? 'tf.load.widenReach' : 'tf.load.widenAny');
    const quiet = onSettings ? { label: t('pf.settings'), onClick: onSettings } : null;
    const action = { label: widen, onClick: () => onWiden(q), haptic: 'tick' };
    if (finder.error) {
      return (
        <div className="pf-step tff-load tff-wait is-failed">
          {head}
          <StepTitle text={t('tf.fail.title')} ref={titleRef} />
          <StateScreen role="alert" picture={{ main: HouseIcon.retry, small: HouseIcon.check }}
            line={t('tf.fail.kept')} sub={t('tf.fail.keptSub')} action={action} quiet={quiet} />
        </div>
      );
    }
    const originName = settings.from?.name || finder.origin?.name || '';
    const chips = answerChips(settings, { t, lang, originName, when, locale: lang }).filter((c) => SEARCHED[c.id]);
    return (
      <div className="pf-step tff-load tff-wait is-failed">
        {head}
        <StepTitle text={t('tf.load.failedTitle')} ref={titleRef} />
        <StateScreen picture={{ main: HouseIcon.whenMonths, small: HouseIcon.wayFly }}
          line={t(q === 'g:budget' ? 'tf.fail.noneBudget' : 'tf.fail.none')} action={action} quiet={quiet}>
          {chips.length > 0 && (
            <ul className="tff-fchips" aria-label={t('tf.fail.searched')}>
              {chips.map((c) => {
                const Icon = SEARCHED[c.id];
                return <li key={c.id} className="tff-fchip"><Icon size={16} />{c.label}</li>;
              })}
            </ul>
          )}
        </StateScreen>
      </div>
    );
  }

  const found = finder.trips?.length || 0;
  const nf = new Intl.NumberFormat(lang);
  const working = lines.findIndex((l) => !finder.stages[l.key]);
  const live = found && placed
    ? t(found === 1 ? 'tf.load.foundOne' : 'tf.load.foundN', { n: found })
    : (lines[working] || lines[lines.length - 1])?.text || '';
  const nameOf = (trip) => tripName(trip, destinations, lang);
  // The side cards: the two trips priced before the one in the middle.
  // K1 judge (trips 1): once one trip has a photo no side card stays empty
  // sand; a missing one takes another landed trip that has a photo.
  // Judgement plan A: a trip is one card, told by its id (the ranked list
  // hands the same trip as another object), and no two cards show one photo
  // (Rome, and Rome with a second town, share theirs).
  const before = [];
  const used = new Set([top && photoOf(top)?.url].filter(Boolean));
  for (const x of cand) {
    const url = photoOf(x)?.url;
    if (before.length >= 2) break;
    if (!url || now.some((n) => n.id === x.id) || used.has(url)) continue;
    used.add(url);
    before.push(x);
  }
  // The lines as the approved wait says them; the engine's own sentence
  // (the bed type, the likes) stays each line's full name.
  const heads = (settings.party?.adults || 1) + (settings.party?.kids || 0);
  const said = (l) => {
    if (l.key === 'stays') return { ...l, text: heads === 1 ? t('tf.wait.bedFoodYou') : t('tf.wait.bedFoodN', { n: countWord(t, heads) }), full: l.text };
    if (l.key === 'likes') return { ...l, text: t('tf.wait.oneTotal'), full: l.text };
    return l;
  };
  const total = finder.total || 0;
  const priced = Math.min(finder.priced || 0, total || Infinity);
  const best = finder.shown?.[0] || finder.early?.[0] || null;
  const dates = when.start ? (settings.when.mode === 'exact' && when.end ? t('plan.dateRange', { a: when.start, b: when.end }) : when.start) : '';
  // Judgement plan A: the three lines stand from the first frame, one landing
  // after the other; the list still waits for landAt.
  const stepDelay = (i) => `${Math.max(0, (reduced ? 0 : i * STEP_EVERY_MS) - (Date.now() - mountAt.current))}ms`;
  const side = (trip, at) => {
    if (!trip) return <span key={`w${at}`} className="tff-wait-card is-side is-wait" />;
    const ph = photoOf(trip);
    return (
      <span key={trip.id} data-trip={trip.id} className={`tff-wait-card is-side${ready(trip) ? ' is-ready' : ' is-wait'}`}>
        {ph && <HeroImage url={ph.url} city={ph.city || trip.country} iso2={ph.iso2 || trip.iso2} className="tff-wait-img" maxWidth={320} eager />}
        {ready(trip) && <em className="tff-wait-name">{nameOf(trip)}</em>}
      </span>
    );
  };
  return (
    <div className="pf-step tff-load tff-wait">
      {head}
      <StepTitle text={t(`tf.load.title.${kind}`)} ref={titleRef} />
      {/* Judgement plan A2: until the first card has its photo the wait holds
          the picture's shape (the count's room, the cards' room) without
          drawing empty blocks, so a quick run never flashes them. */}
      {total > 0 && top ? (
        <p className="tff-wait-count" role="progressbar" aria-label={`${t('tf.load.priced')}, ${t('tf.load.ofN', { n: nf.format(total) })}`}
          aria-valuemin={0} aria-valuemax={total} aria-valuenow={priced}>
          <b>{nf.format(priced)}</b>
          <span>{t(priced === 1 ? 'tf.load.pricedOne' : 'tf.load.priced')}{dates && <><br />{t('tf.wait.for', { dates })}</>}</span>
        </p>
      ) : (
        <p className="tff-wait-count is-held" aria-hidden="true"><b>0</b><span>{t('tf.load.priced')}{dates && <><br />{t('tf.wait.for', { dates })}</>}</span></p>
      )}
      <div className={`tff-wait-cards${top ? '' : ' is-held'}`} aria-hidden="true" ref={cardsRef}>
        {side(before[0], 0)}
        <span className={`tff-wait-card is-mid${top ? '' : ' is-wait'}`}>
          {now.map((trip) => {
            const ph = photoOf(trip);
            return (
              <span key={trip.id} data-trip={trip.id} className={`tff-wait-photo${ready(trip) ? ' is-ready' : ''}${trip === top ? ' is-top' : ''}`}>
                {ph && <HeroImage url={ph.url} city={ph.city || trip.country} iso2={ph.iso2 || trip.iso2} className="tff-wait-img" maxWidth={640} eager />}
              </span>
            );
          })}
          {top && <em key={top.id} className="tff-wait-name">{nameOf(top)}</em>}
        </span>
        {side(before[1], 1)}
      </div>
      <ol className="tff-wait-lines" aria-label={t('tf.load.brief')}>
        {lines.map(said).map((l, i) => {
          const done = Boolean(finder.stages[l.key]);
          return (
            <li key={l.key} className={`tff-wait-line${done ? ' is-done' : i === working ? ' is-work' : ''}`} style={{ animationDelay: stepDelay(i) }} title={l.full || undefined}>
              <span className="tff-wait-mark" aria-hidden="true">{done ? <HouseIcon.check size={14} /> : i === working ? '' : i + 1}</span>
              {/* The short line on screen, every airport for a screen reader (K1 open points). */}
              <span className="tff-wait-text" aria-hidden={l.full ? 'true' : undefined}>{l.text}</span>
              {l.full && <span className="sr-only">{l.full}</span>}
              {done && <span className="sr-only">{t('tf.load.done')}</span>}
            </li>
          );
        })}
      </ol>
      {best && (
        <div className="tff-wait-best">
          <span className="tff-wait-best-ph">
            {photoOf(best) && <HeroImage url={photoOf(best).url} city={photoOf(best).city || best.country} iso2={photoOf(best).iso2 || best.iso2} className="tff-wait-img" maxWidth={160} ratio={[1, 1]} />}
          </span>
          <span className="tff-wait-best-t">
            <small>{t('tf.load.best')}</small>
            <b>{nameOf(best)}</b>
          </span>
          <BestFigure trip={best} />
        </div>
      )}
      <p className="sr-only" aria-live="polite">{live}</p>
    </div>
  );
}

/** The best trip's figure as its card in the list prints it (cardModel):
 *  the whole trip for the group, loud, and for whom; "Not yet" when unpriced. */
function BestFigure({ trip }) {
  const { t, lang } = useI18n();
  const group = Number.isFinite(trip.total?.group) ? trip.total.group : trip.total?.perPerson;
  if (!Number.isFinite(group)) return <span className="tff-wait-best-f is-none"><b>{t('pf.side.notYet')}</b></span>;
  const head = groupHead(trip);
  // Judgement trips 5: "so far" when a line is Not yet, as the trip's own page says.
  const unit = t(`tf.card.${head === 1 ? 'forYou' : 'forN'}${totalUnit(trip)}`, { n: head });
  return (
    <span className="tff-wait-best-f">
      <b className="money">{formatMoney(group, { locale: lang })}</b>
      <small>{unit}</small>
    </span>
  );
}

/** The trip page's address (T870): #tf=<trip id>, one history step over the list. */
const TRIP_HASH = '#tf=';
const tripFromHash = (hash) => {
  const h = String(hash || '');
  if (!h.startsWith(TRIP_HASH)) return null;
  try { return decodeURIComponent(h.slice(TRIP_HASH.length)) || null; } catch { return null; }
};
const withoutHash = () => `${window.location.pathname}${window.location.search}`;
/** The element the list scrolls in: the nearest scrolling ancestor, else the document. */
function scrollerOf(el) {
  for (let n = el?.parentElement; n; n = n.parentElement) {
    const y = getComputedStyle(n).overflowY;
    if ((y === 'auto' || y === 'scroll') && n.scrollHeight > n.clientHeight) return n;
  }
  return document.scrollingElement || document.documentElement;
}

/**
 * The finder screen behind question 7 (g:trips): searching, then Trips
 * for you, then a trip's own page. TripFlow loads it lazily, with
 * lib/recommend, so the Plan tab's first load does not carry the engine.
 *
 *   ui              { NotYet, AirlineMark, useAirlines, airlineName }: TripFlow imports these and
 *                   hands them down. They ship in the Plan tab's chunks
 *                   already; imported from this lazy chunk, rolldown split
 *                   each into a chunk of its own, two more preloads on
 *                   every page (T801 end check).
 *   onBack()        back to question 7
 *   onClose()       the cross: out to Plan home, the trip kept
 *   onSettings()    the trip settings (K1: "Trip settings" in place of the gear)
 *   settingsRef     the element the settings sheet returns focus to
 *   heldStrip       the Style held strip (a style picked for this trip), above the list
 *   onWiden(id)     reopen one question (the answers line, an empty result)
 *   edits, setEdits the trip page's swaps by trip id (kept by TripFlow)
 *   markedId        the trip planned last, marked on the way back
 *   openId          T870: a trip to open on arrival (an address with #tf=)
 *   onPlan(plan)    "Plan this trip": the trip's plan (planOf.js)
 *
 * T870: a card opens the trip's page (FoundTripPage) in place of the list, with
 * its own address (#tf=<id>) pushed as one history step, so the browser's
 * Back and the page's own back control return to the list where it was:
 * the list stays mounted under the page (its sort, view and scroll held)
 * and focus goes back to the card that opened it.
 *
 * The list shows the moment the trips are ranked: back from the planner
 * the run is memoised, so it is there at once (T867: no minimum stand).
 */
export default function TripFinderScreen({ ui, settings, guide, edits, setEdits, markedId = null, openId: arriveId = null, onBack, onClose = null, onSettings = null, settingsRef = null, heldStrip = null, onWiden, onPlan, refine = null, onHelp = null }) {
  const { lang } = useI18n();
  const finder = useTripFinder(settings);
  const [openId, setOpenId] = useState(arriveId);
  // K1 Plan round 2: a card's "Zoek vlucht" opens the trip with its flight line open.
  const [openLine, setOpenLine] = useState(null);
  const cardRefs = useRef(new Map());
  const pushed = useRef(false);
  const underRef = useRef(null);
  const listAt = useRef(null); // { el, top }: where the list stood when a trip opened
  const keepWith = { origin: finder.origin?.iata || null, file: finder.input?.flights || null };
  const keeper = useKeepTrip({ destinations: finder.data?.destinations, lang, keepWith });
  // The town of each home airport, for the codes on the flight pass.
  const airportNames = useMemo(() => {
    const out = {};
    for (const a of finder.data?.meta?.home_airports || []) if (a?.iata && a.city) out[a.iata] = a.city;
    if (finder.origin?.iata && finder.origin.name && !out[finder.origin.iata]) out[finder.origin.iata] = finder.origin.name;
    return out;
  }, [finder.data, finder.origin]);
  // G12 early results: the settled top cards while the rest is priced.
  const early = !finder.trips && finder.shown?.length ? finder.shown : null;
  const all = (finder.trips || early || finder.early || []).map((x) => edits[x.id] || x);
  // G12 L13, R3: a lever is a trip the list does not hold; it opens from here.
  const [extra, setExtra] = useState({});
  const open = openId ? (all.find((x) => x.id === openId) || extra[openId] || null) : null;
  const done = Boolean(finder.trips && finder.trips.length);
  // The search stands at least MIN_STAND_MS; a whole run then holds "8 trips
  // found" for FOUND_BEAT_MS (owner, plan flow walk), while settled cards
  // (G12 early results) go straight to the list, which says how many are
  // still being priced. A run already done on arrival (back from a trip,
  // the memoised run) or a trip's own address skips it.
  const holdFrom = useRef(done || arriveId ? null : Date.now());
  const [released, setReleased] = useState(!holdFrom.current);
  // K1 step D: the list rises only once the moment's steps have landed.
  const [landed, setLanded] = useState(!holdFrom.current);
  const onLanded = useCallback(() => setLanded(true), []);
  const can = done || Boolean(early);
  useEffect(() => {
    if (released || !can) return undefined;
    const wait = Math.max(MIN_STAND_MS - (Date.now() - holdFrom.current), done ? FOUND_BEAT_MS : 0);
    const id = setTimeout(() => setReleased(true), wait);
    return () => clearTimeout(id);
  }, [can, done, released]);
  // A reopened question leaves this screen, so a new answer set mounts it
  // again and stands again.
  const ready = can && released && landed;
  const pricing = finder.trips ? 0 : (finder.left || 0);

  // An address that names a trip the answers no longer give: back to the list.
  useEffect(() => {
    if (!openId || !finder.trips || open) return;
    setOpenId(null);
    try { window.history.replaceState(window.history.state, '', withoutHash()); } catch { /* sandboxed */ }
  }, [openId, finder.trips, open]);

  // Back and Forward: a step without #tf= is the list, a step with it the trip.
  useEffect(() => {
    const onPop = () => {
      const id = tripFromHash(window.location.hash);
      if (!id) {
        pushed.current = false;
        setOpenId((was) => {
          if (was) {
            window.requestAnimationFrame(() => {
              const at = listAt.current;
              if (at?.el) at.el.scrollTop = at.top;
              cardRefs.current.get(was)?.focus({ preventScroll: true });
            });
          }
          return null;
        });
      } else setOpenId(id);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const openTrip = (trip, _el = null, { line = null } = {}) => {
    setOpenLine(line);
    if (!openId) {
      const el = scrollerOf(underRef.current);
      listAt.current = { el, top: el.scrollTop };
    }
    const url = `${withoutHash()}${TRIP_HASH}${encodeURIComponent(trip.id)}`;
    try {
      if (pushed.current) window.history.replaceState({ ...(window.history.state || {}), cartaTrip: trip.id }, '', url);
      else window.history.pushState({ ...(window.history.state || {}), cartaTrip: trip.id }, '', url);
      pushed.current = true;
    } catch { /* the page still opens; only the address stays put */ }
    setOpenId(trip.id);
  };
  const closeTrip = () => {
    if (pushed.current) {
      try { window.history.back(); return; } catch { /* fall through */ }
    }
    // Opened from an address: no step of ours to go back through.
    try { window.history.replaceState(window.history.state, '', withoutHash()); } catch { /* sandboxed */ }
    setOpenId(null);
  };
  const planTrip = (trip) => {
    // The trip page's address does not outlive the plan.
    try { window.history.replaceState(window.history.state, '', withoutHash()); } catch { /* sandboxed */ }
    pushed.current = false;
    onPlan(planOf(trip));
  };

  return (
    <>
      <div hidden={Boolean(open)} className={`tff-under${holdFrom.current ? ' is-rising' : ''}`} ref={underRef}>
        {ready ? (
          <TripsForYou
            input={finder.input}
            settings={settings}
            trips={all}
            pricing={pricing}
            pinned={(finder.shown || []).map((x) => x.id)}
            destinations={finder.data?.destinations}
            originName={settings.from?.name || finder.origin?.name || ''}
            home={finder.origin}
            markedId={markedId}
            ui={ui}
            onBack={onBack}
            onSettings={onSettings}
            settingsRef={settingsRef}
            heldStrip={heldStrip}
            onReopen={onWiden}
            refine={refine}
            onHelp={onHelp}
            onFlight={(trip, el) => openTrip(trip, el, { line: 'flight' })}
            onOpen={openTrip}
            onPlan={planTrip}
            cardRefs={cardRefs}
            keeper={keeper}
          />
        ) : (
          <FindingTrips
            settings={settings}
            finder={finder}
            guide={guide}
            onBack={onBack}
            onClose={onClose}
            onSettings={onSettings}
            onWiden={onWiden}
            onLanded={onLanded}
          />
        )}
      </div>
      {open && (
        <FoundTripPage
          trip={open}
          initialLine={openLine}
          // K1 round 2: "Trein of auto" reopens the way question, as the list's card does.
          onWay={onWiden ? () => onWiden('way') : null}
          settings={settings}
          destinations={finder.data?.destinations}
          ui={ui}
          keepWith={keepWith}
          airportNames={airportNames}
          onSettings={onSettings}
          others={finder.trips ? all : []}
          input={finder.input}
          onBack={closeTrip}
          onOpen={(x) => { if (!all.some((y) => y.id === x.id)) setExtra((e) => ({ ...e, [x.id]: x })); openTrip(x); }}
          onPlan={planTrip}
          onEdit={(next) => setEdits((e) => ({ ...e, [open.id]: next }))}
        />
      )}
    </>
  );
}
