import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Figure, IconButton, NotYet, Segmented } from '../../components/ui/index.js';
import { HeroImage } from '../../components/HeroImage.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import {
  AlertIcon, ArrowLeftIcon, ArrowRightIcon, BeachIcon, BikeIcon, BootIcon, CheckIcon, ChevronRightIcon, CityIcon, DiamondIcon, DiningIcon, HeartIcon, LakeIcon, LotusIcon, MoonIcon, MuseumIcon, MusicIcon, PalmIcon, SnowIcon, SwimIcon,
} from '../../components/Icons.jsx';
import { StrokeText } from '../flow/PlanStage.jsx';
import { destAnchor } from '../../lib/origins.js';
import { prefersReducedMotion } from '../../lib/motion.js';
import { fetchDestPoiMap } from '../../lib/appData.js';
import { creditFor, creditLine } from '../../lib/imageCredit.js';
import { formatMoney } from '../../lib/money.js';
import { monthName } from '../../lib/dates.js';
import { cityLabel } from '../../lib/placeName.js';
import { CROWD_KEYS, crowdTier, dayHighs } from '../../lib/recommend/compare.js';
import { slotTotals } from '../../lib/recommend/slots.js';
import { useBcp47, useMonths, whenText } from '../flow/flowHooks.js';
import { useExactDayFlights, useFoundMore, useKeepTrip } from './finderHooks.js';
import { alternatives } from '../../lib/recommend/alternatives.js';
import { useTotalDelta } from '../planHooks.js';
import { LinePicker } from './LinePicker.jsx';
import { TripCard } from './TripCard.jsx';
import { dateSpan } from './cardModel.js';
import { hasDay, priceCardView } from './priceCard.js';
import { whoFor } from './whoFor.js';
import {
  budgetBadge, cardFacts, countryLabel, countWord, factText, groupHead, lessMore, likeLabel, matchBars, pickLine, signedMoney, thereMinutes, topSights, totalLeavesOut, tripName, tripPhotos, withSlot,
} from './finderText.js';

// The route map rides in the map's own chunk (TripsMap.jsx), so maplibre
// arrives only with a map and no chunk is added.
const RouteMap = lazy(() => import('./TripsMap.jsx').then((m) => ({ default: m.RouteMap })));

/** The icon of each like (question 2's answers). */
const LIKE_ICON = {
  beach: BeachIcon, hiking: BootIcon, lakes: LakeIcon, culture: MuseumIcon, city: CityIcon, food: DiningIcon,
  nightlife: MusicIcon, hidden: DiamondIcon, cycling: BikeIcon, ski: SnowIcon, wellness: LotusIcon, islands: PalmIcon,
};

/** The four cost groups (DESIGN.md "Cost groups") of a finder trip's price
 *  lines, plus the style's extras as the planned trip's price names them
 *  (planner/trip/TripPrice.jsx). */
const GROUP_OF = { flight: 'travel', local: 'around', stay: 'stay', food: 'food', extras: 'extras' };
const GROUP_LABEL = { travel: 'tp.tile.flights', around: 'tp.tile.around', stay: 'tp.tile.stay', food: 'tp.tile.food', extras: 'tp.tile.extras' };

/** The POI lists of the trip's places (public/poi shards, cached by appData). */
function usePlacePois(ids) {
  const key = ids.join('|');
  const [state, setState] = useState({ key: null, map: null });
  useEffect(() => {
    let alive = true;
    fetchDestPoiMap(key.split('|')).then((map) => { if (alive) setState({ key, map }); }).catch(() => { if (alive) setState({ key, map: {} }); });
    return () => { alive = false; };
  }, [key]);
  return state.key === key ? state.map : null;
}

/**
 * A photo's credit (T871, row T811-c): the author and the licence from the
 * Commons credits file (lib/imageCredit.js), else a link to the file page
 * that names them. The catalogue's own credit field holds a page title, so
 * it is never shown as the photographer.
 */
function useCredit(url) {
  const [state, setState] = useState({ url: null, credit: null });
  useEffect(() => {
    let live = true;
    if (!url) return undefined;
    creditFor(url).then((c) => { if (live) setState({ url, credit: c }); }).catch(() => { if (live) setState({ url, credit: null }); });
    return () => { live = false; };
  }, [url]);
  return state.url === url ? state.credit : null;
}

function Credit({ url, t, caption = '' }) {
  const credit = useCredit(url);
  if (!credit?.page) return null;
  const who = creditLine(credit) || t('tf.tp.commons');
  return (
    <a className="tff-tp-credit" href={credit.page} target="_blank" rel="noopener noreferrer">
      {caption && <b>{caption}</b>}
      {t('region.photoBy', { credit: who })}
      <HouseIcon.outLink size={16} />
    </a>
  );
}

/**
 * The found trip's dots (K1, reel tabs v2, checkpoint D2+D3): a sheet with
 * Trip settings (the answers, where the list's bar was, P23), any extra row
 * the page's caller has (the lander's Compare countries, P64) and the photo
 * credits (moved off the photo).
 */
function TripMenu({ name, photos, onSettings, extra = [], t }) {
  const [open, setOpen] = useState(false);
  const [credits, setCredits] = useState(false);
  const btnRef = useRef(null);
  const pick = (fn) => { setOpen(false); fn(); };
  return (
    <>
      <IconButton ref={btnRef} tone="surface" className="tff-tp-dots" label={t('tf.card.more', { name })} aria-haspopup="dialog" aria-expanded={open} haptic="tick"
        onClick={() => setOpen(true)}>
        <HouseIcon.moreSolid size={18} />
      </IconButton>
      {open && (
        <SheetShell title={name} onClose={() => { setOpen(false); setCredits(false); }} anchorRef={btnRef} width={420} className="tff-card-sheet tff-tp-menu">
          <ul className="tff-menu-rows">
            {onSettings && (
              <li>
                <Button variant="quiet" className="tff-card-item" haptic="tick" onClick={() => pick(onSettings)}>
                  <span className="tff-menu-disc" aria-hidden="true"><HouseIcon.style size={20} /></span>
                  <span className="tff-menu-t">{t('pf.settings')}<small>{t('tf.tp.settingsSub')}</small></span>
                </Button>
              </li>
            )}
            {extra.map((x) => (
              <li key={x.label}>
                <Button variant="quiet" className="tff-card-item" haptic="tick" onClick={() => pick(x.onClick)}>
                  <span className="tff-menu-disc" aria-hidden="true"><HouseIcon.borders size={20} /></span>
                  <span className="tff-menu-t">{x.label}</span>
                </Button>
              </li>
            ))}
            {photos.length > 0 && (
              <li>
                <Button variant="quiet" className="tff-card-item" haptic="tick" aria-expanded={credits} onClick={() => setCredits((c) => !c)}>
                  <span className="tff-menu-disc" aria-hidden="true"><HouseIcon.upload size={20} /></span>
                  <span className="tff-menu-t">{t('tp.more.credits')}</span>
                </Button>
                {credits && (
                  <div className="tff-tp-credits">
                    {photos.map((p) => <Credit key={p.url} url={p.url} t={t} caption={p.caption} />)}
                  </div>
                )}
              </li>
            )}
          </ul>
        </SheetShell>
      )}
    </>
  );
}

/**
 * The gallery across the width: one photo a screen on a phone, a large one
 * and two beside it from 769 px, swiped or stepped; the place's name, the
 * position and the photo's credit on the caption line under it. On a phone
 * the page's head lies on the first photo over an ink fade (`children`,
 * T881), so the name is the first thing read.
 */
function Gallery({ photos, name, t, children = null, onFirst = null }) {
  const track = useRef(null);
  const [at, setAt] = useState(0);
  // Stage 4 review: a photo still loading is the shimmer and fades in once
  // it has loaded (as on the ranking moment), never a flat grey block. Load
  // does not bubble, so one capture listener on the track hears every img.
  const [ready, setReady] = useState(() => new Set());
  const urls = photos.map((p) => p.url).join('|');
  useEffect(() => {
    const el = track.current;
    if (!el) return undefined;
    const mark = (img) => {
      const url = img?.closest?.('[data-url]')?.dataset.url;
      if (url) setReady((r) => (r.has(url) ? r : new Set(r).add(url)));
    };
    const onLoad = (e) => { if (e.target.tagName === 'IMG') mark(e.target); };
    el.addEventListener('load', onLoad, true);
    el.querySelectorAll('img').forEach((img) => { if (img.complete && img.naturalWidth) mark(img); });
    return () => el.removeEventListener('load', onLoad, true);
  }, [urls]);
  const firstReady = photos.length > 0 && ready.has(photos[0].url);
  useEffect(() => { onFirst?.(firstReady); }, [firstReady, onFirst]);
  const step = () => {
    const el = track.current;
    const slide = el?.firstElementChild;
    return slide ? slide.getBoundingClientRect().width + parseFloat(getComputedStyle(el).columnGap || '0') : 0;
  };
  const go = (dir) => {
    const el = track.current;
    if (el) el.scrollBy({ left: dir * step(), behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };
  const onScroll = () => {
    const s = step();
    if (s) setAt(Math.min(photos.length - 1, Math.round(track.current.scrollLeft / s)));
  };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
  };
  if (!photos.length) return null;
  const cur = photos[at] || photos[0];
  return (
    <div className="tff-gal tff-tp-gal">
      {children && <div className="tff-gal-ov">{children}</div>}
      <div className="tff-gal-track" ref={track} onScroll={onScroll} onKeyDown={onKeyDown} tabIndex={0} role="region" aria-label={t('tf.pv.gallery', { name })}>
        {photos.map((p, i) => (
          <div className={`tff-gal-slide${ready.has(p.url) ? ' is-ready' : ''}`} key={p.url} data-url={p.url}>
            <HeroImage url={p.url} city={p.city} iso2={p.iso2} className="tff-gal-img" maxWidth={1280} sizes="(max-width: 768px) 100vw, 640px" ratio={[3, 2]} eager={i === 0} />
          </div>
        ))}
      </div>
      {photos.length > 1 && (
        <>
          <IconButton tone="photo" className="tff-gal-prev" label={t('tf.pv.prev')} disabled={at === 0} onClick={() => go(-1)}>
            <ArrowLeftIcon size={18} />
          </IconButton>
          <IconButton tone="photo" className="tff-gal-next" label={t('tf.pv.next')} disabled={at >= photos.length - 1} onClick={() => go(1)}>
            <ArrowRightIcon size={18} />
          </IconButton>
        </>
      )}
      <p className="tff-gal-cap">
        {/* House style: a caption that only repeats the page title steps back. */}
        <span className="tff-gal-name">{cur.caption && cur.caption !== name ? cur.caption : ''}</span>
        <span className="tff-tp-cap-end">
          {photos.length > 1 && <span className="tff-gal-pos">{t('tf.pv.pos', { n: at + 1, total: photos.length })}</span>}
        </span>
      </p>
    </div>
  );
}

/** "5 h 40 min", "45 min", "6 h". */
function durationText(t, min) {
  if (!Number.isFinite(min) || min <= 0) return '';
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (!h) return t('tf.tp.min', { m });
  return m ? t('tf.tp.hm', { h, m }) : t('tf.tp.h', { h });
}

/**
 * The fact band: four discs in one row, as the comp (K1 judge, trips 1):
 * the weather that month, door to door, the places and the match; the
 * crowds stand in when the match is missing, then the sea. Getting around
 * is a price line and the airport sits in the flight line, so neither is a
 * disc. A fact the data does not hold is left out (carta-design, detail
 * page grammar), never "Not recorded".
 */
function FactBand({ trip, destinations, t, lang }) {
  const month = monthName(trip.month, lang);
  const facts = [];
  const highs = dayHighs(trip, destinations);
  if (highs && month) facts.push({ key: 'weather', Icon: HouseIcon.weatherWarm, label: t('tf.fact.inMonth', { month }), value: t(highs.lo === highs.hi ? 'tf.fact.deg' : 'tf.fact.degs', { lo: highs.lo, hi: highs.hi }) });
  // The way there as the card has it (cardFacts): its minutes under a plane
  // with direct or the stops, or under a car; never "door to door", which
  // would claim the home leg (plan section 3, judgement trips 2).
  const way = cardFacts(trip, destinations);
  // Judgement plan A: the time as the picture writes it ("2 h 40"), the way in small letters under it.
  const wayH = Number.isFinite(way.minutes) && way.minutes >= 60;
  const wayMin = wayH ? t('tf.pick.duration', { h: Math.floor(way.minutes / 60), m: String(Math.round(way.minutes % 60)).padStart(2, '0') }) : durationText(t, way.minutes);
  if (wayMin) {
    const label = way.way === 'car' ? t('tp.tile.driving')
      : way.stops == null ? t('flight.out') : way.stops === 0 ? t('tf.fact.direct') : way.stops === 1 ? t('flight.stop1') : t('flight.stops', { n: way.stops });
    facts.push({ key: 'way', Icon: way.way === 'car' ? HouseIcon.wayCar : HouseIcon.wayFly, label, value: wayMin });
  }
  // K1 (checkpoint D2+D3): the places and the fit join the discs (they were the head's).
  const bases = trip.places.length;
  facts.push({ key: 'places', Icon: HouseIcon.pinSolid, label: trip.places.map((p) => cityLabel(destinations?.[p.id]?.city || '')).filter(Boolean).join(', '), value: t(bases === 1 ? 'tf.fact.place1' : 'tf.fact.places', { n: bases }) });
  if (Number.isFinite(trip.match?.pct)) facts.push({ key: 'match', Icon: HouseIcon.prioBalance, label: t('tf.tp.fit'), value: `${trip.match.pct}%` });
  const crowd = crowdTier(trip, destinations);
  if (crowd != null && CROWD_KEYS[crowd] && month) facts.push({ key: 'crowds', Icon: HouseIcon.whoGroup, label: t('tf.fact.crowds'), value: t(CROWD_KEYS[crowd]) });
  // The sea that month (climate.water_c, NASA MUR SST) where the wire carries
  // it; read here rather than through lib/waterFacts.js, whose import split a
  // preloaded chunk (37 preloads).
  const sea = trip.places.map((p) => destinations?.[p.id]?.climate?.water_c?.[trip.month - 1]).find(Number.isFinite);
  if (Number.isFinite(sea) && month) facts.push({ key: 'sea', Icon: SwimIcon, label: t('tf.fact.sea', { month }), value: t('tf.fact.deg', { lo: Math.round(sea) }) });
  if (!facts.length) return null;
  return (
    <dl className="tff-tp-facts" aria-label={t('tf.tp.factsLabel')}>
      {facts.slice(0, 4).map(({ key, Icon, label, value }) => (
        <div key={key} className="tff-tp-fact" data-fact={key}>
          {/* K1 step D, stage 4 (owner round 2): a round paper disc with the
              icon, the value, a plain line; the label stays the dt for a
              screen reader and reads under the value. */}
          <span className="tff-tp-fact-ic" aria-hidden="true"><Icon size={24} /></span>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The icon of each cost group's line (T882). */
const GROUP_ICON = { travel: HouseIcon.wayFly, around: HouseIcon.aroundTransit, stay: HouseIcon.bookedSleep, food: HouseIcon.goalFood, extras: HouseIcon.edit };
/** The parts' names as the approved picture says them (judgement plan A): "Getting there", "The bed", "Food". */
const PART_LABEL = { travel: 'tf.pc.getThere', stay: 'tf.pc.theBed' };

/** A price line with no figure yet: none at all, or public transport that found no fare. */
const unpriced = (s) => s.eurGroup == null || (s.id === 'local' && s.pick?.id === 'public' && s.eurGroup === 0);
/** The total's words: without the flight, so far while a line is Not yet,
 *  else all in (judgement trips 2: never "all in" over a Not yet line). */
function totalUnit(trip) {
  if (totalLeavesOut(trip)) return 'Partial';
  return trip.slots.some((s) => GROUP_OF[s.id] && unpriced(s)) ? 'SoFar' : '';
}

/** The traveller's chosen price view on a found trip, kept on the device:
 *  whole trip for the group until they pick otherwise (the figure the list
 *  shows). Display only; the trip and its sums do not change. */
const PRICE_VIEW_KEY = 'viantra.foundPrice.v1';
function usePriceView() {
  const [view, setView] = useState(() => {
    try {
      const raw = JSON.parse(window.localStorage.getItem(PRICE_VIEW_KEY) || 'null');
      return { span: raw?.span === 'day' ? 'day' : 'trip', group: raw?.group !== false };
    } catch { return { span: 'trip', group: true }; }
  });
  const change = (next) => setView((prev) => {
    const out = { ...prev, ...next };
    try { window.localStorage.setItem(PRICE_VIEW_KEY, JSON.stringify(out)); } catch { /* storage off */ }
    return out;
  });
  return [view, change];
}

/**
 * The price on a found trip (T882; K1 reel tabs v2, plan commit 8, the
 * comp's round 4 and 5): no card ground; two small controls choose a day or
 * the whole trip, a person or the group (the same engine figures two ways,
 * priceCard.js); then one figure under a label that says what it belongs
 * to, the parts it is made of on one bracket ("=" then "+"), what is paid
 * once and what is not priced yet apart. Each part with choices opens its
 * picker. The flight's line carries the airline's own mark. No Rounding
 * line, no price source line (the flight sheet keeps its live check).
 */
function PriceCard({ trip, t, lang, onLine, ui, delta = null }) {
  const airlines = ui.useAirlines();
  const airline = (code) => ui.airlineName(airlines, code);
  const [pv, setPv] = usePriceView();
  const head = groupHead(trip);
  const dayOk = hasDay(trip);
  const v = priceCardView(trip, { span: dayOk ? pv.span : 'trip', group: head > 1 ? pv.group : true });
  const day = v.span === 'day';
  const money = (eur) => formatMoney(eur, { locale: lang });
  const slotOf = (id) => trip.slots.find((s) => s.id === id);
  const flight = slotOf('flight');
  const driving = flight?.pick?.id === 'drive';
  const codes = !driving && trip.origin && trip.gateway?.iata ? t('tf.tp.codes', { from: trip.origin, to: trip.gateway.iata }) : '';
  const badge = budgetBadge(trip, { locale: lang });
  const who = head === 1 ? t('tf.pc.forYou') : v.group ? t('tf.pc.forN', { n: countWord(t, head) }) : t('tf.pc.aPerson');
  const unit = v.apart.includes('flight') ? t('tf.pc.partial') : v.apart.length ? t('tf.pc.soFar') : '';
  const label = day
    ? t('tf.pc.labelDay', { who, what: t(v.fares ? 'tf.pc.whatFares' : 'tf.pc.whatFood') })
    : [t('tf.pc.labelTrip', { who }), unit].filter(Boolean).join(', ');
  const rolls = !day && v.group;

  const row = (id, eur, part, i) => {
    const slot = slotOf(id === 'days' ? 'food' : id);
    const g = id === 'days' ? 'food' : GROUP_OF[id];
    const Icon = g === 'travel' && driving ? HouseIcon.wayCar : GROUP_ICON[g];
    const name = g === 'travel' && driving ? t('tp.tile.driving')
      : id === 'days' && v.fares ? t('tf.pc.daysFares') : t(PART_LABEL[g] || GROUP_LABEL[g]);
    const none = part === 'apart';
    // The short line as the picture draws it: there and back, the nights, the
    // days the food is priced for (one a night, the engine's own count). The
    // pick itself (the airline and times, the bed type, how you eat) is one
    // tap away in the row's sheet and stays in the row's spoken name.
    let sub = '';
    let pick = '';
    if (!none && day) {
      sub = { stay: t('tf.pc.aNight'), days: t('tf.pc.aDay'), flight: t('tf.pc.thereBack'), local: t('tf.pc.aroundOnce') }[id] || '';
    } else if (!none && slot?.eur != null) {
      pick = id === 'flight' && codes ? [codes, pickLine(slot, { t, airline })].filter(Boolean).join(', ') : pickLine(slot, { t, airline });
      sub = id === 'flight' ? (driving ? pick : t('tf.pc.thereBack'))
        : id === 'stay' ? t('tf.keep.nights', { n: trip.nights })
          : id === 'food' ? t('tf.pc.days', { n: trip.nights }) : pick;
    }
    const opens = !none && slot && (slot.options?.length || slot.id === 'flight');
    const body = (
      <>
        <span className={`tff-cost-ic is-${g}`} aria-hidden="true"><Icon size={20} /></span>
        <span className="tff-cost-name"><b>{name}</b>{sub && <small>{sub}</small>}</span>
        <span className="tff-tp-line-fig">{none ? <NotYet className="tff-tp-notyet" /> : <span className="money" data-eur={eur}>{money(eur)}</span>}</span>
      </>
    );
    return (
      <li key={id} className={`tff-tp-line is-${g}`}>
        {part === 'sum' && <span className={`tff-tp-op${i ? '' : ' is-eq'}`} aria-hidden="true">{i ? '+' : '='}</span>}
        {opens ? (
          <Button variant="quiet" className="tff-tp-line-btn" haptic="tick" iconEnd={<ChevronRightIcon size={16} />}
            aria-label={t('tf.rc.openLine', { line: [name, pick && pick !== sub ? pick : sub].filter(Boolean).join(', '), price: money(eur) })} onClick={() => onLine(slot.id)}>
            {body}
          </Button>
        ) : <div className="tff-tp-line-btn is-static">{body}</div>}
      </li>
    );
  };

  return (
    <section className="tff-tp-price" aria-labelledby="tff-tp-price-h">
      <h2 className="sr-only" id="tff-tp-price-h">{t('tf.tp.price')}</h2>
      {(dayOk || head > 1) && (
        <div className="tff-tp-pctl">
          {dayOk && (
            <Segmented size="sm" className="tff-tp-seg is-span" label={t('tf.pc.spanLabel')} value={v.span}
              onChange={(span) => setPv({ span })}
              options={[{ value: 'day', label: t('tf.pc.aDayOpt') }, { value: 'trip', label: t('tf.pc.wholeOpt') }]} />
          )}
          {head > 1 && (
            <Segmented size="sm" className="tff-tp-seg is-who" label={t('tf.pc.whoLabel')} value={v.group ? 'group' : 'person'}
              onChange={(x) => setPv({ group: x === 'group' })}
              options={[{ value: 'person', label: t('tf.pc.personOpt') }, { value: 'group', label: t('tf.pc.groupOpt', { n: countWord(t, head) }) }]} />
          )}
        </div>
      )}
      <p className="tff-tp-plbl">{label}</p>
      <p className="tff-tp-total">
        <span className="tff-tp-eur money" data-eur={v.total ?? undefined}>
          {v.total != null
            ? (rolls ? <Figure value={v.total} mine={delta != null} still={delta == null} /> : money(v.total))
            : t('money.onRequest')}
        </span>
        {/* What the last swap did to the group's total, for three seconds (useTotalDelta). */}
        {rolls && delta != null && Math.abs(delta) >= 1 && <span className="tff-delta" role="status">{signedMoney(delta, { locale: lang })}</span>}
      </p>
      <div className="tff-cost-body is-open">
        {v.sum.length > 0 && (
          <ul className="tff-tp-lines is-sum" aria-label={t('tf.cost.lines')}>
            {v.sum.map((l, i) => row(l.id, l.eur, 'sum', i))}
          </ul>
        )}
        {v.once.length > 0 && (
          <>
            <p className="tff-tp-np">{t('tf.pc.once')}</p>
            <ul className="tff-tp-lines is-once" aria-label={t('tf.pc.once')}>{v.once.map((l) => row(l.id, l.eur, 'once'))}</ul>
          </>
        )}
        {v.apart.length > 0 && (
          <>
            <p className="tff-tp-np">{t('budget.notPriced')}</p>
            <ul className="tff-tp-lines is-apart" aria-label={t('budget.notPriced')}>{v.apart.map((id) => row(id, null, 'apart'))}</ul>
          </>
        )}
      </div>
      {badge && (
        <p className={`tff-cost-fit${badge.over ? ' is-over' : ''}`}>
          {badge.over ? <AlertIcon size={14} /> : <CheckIcon size={14} />}{t(badge.key, badge.vars)}
        </p>
      )}
    </section>
  );
}

/**
 * The page's one main action (K1, reel tabs v2, checkpoint D2+D3): "Plan
 * this trip" pinned at the foot at every width, the total and for whom
 * beside it. The price block has no button of its own. Planning lands at
 * once (planOf, no wait to show), so the pill has no working state.
 */
function PlanDock({ trip, t, lang, onPlan }) {
  const head = groupHead(trip);
  const group = Number.isFinite(trip.total?.group) ? trip.total.group : trip.total?.perPerson;
  return (
    <div className="tff-tp-dock">
      <p className="tff-dock-total">
        <span className="money">{Number.isFinite(group) ? formatMoney(group, { locale: lang }) : t('money.onRequest')}</span>
        <span>{t(`tf.card.${head === 1 ? 'forYou' : 'forN'}${totalUnit(trip)}`, { n: head })}</span>
      </p>
      <Button variant="primary" go className="tff-dock-plan" data-foot="main" haptic="confirm" onClick={() => onPlan(trip)}>{t('tf.rc.plan')}</Button>
    </div>
  );
}

/**
 * Why it fits (T881): what is for the trip and what is against it as two
 * cards side by side, then a bar a like on the ink ramp. A like the trip
 * barely holds says so in words under its bar instead of a bare low figure.
 */
function FitAndCatch({ trip, t, lang }) {
  const against = (trip.match?.conflicts || []).filter((c) => ['busy', 'car', 'heat'].includes(c.key));
  const againstText = (c) => (c.key === 'heat'
    ? t('tf.why.heat', { month: monthName(c.month ?? trip.month, lang) })
    : factText({ key: `tf.catch.${c.key}`, facts: { place: c.place, month: c.month ?? trip.month } }, { t, lang }));
  const catches = [...new Set([...against.map(againstText), trip.catch ? factText(trip.catch, { t, lang }) : ''].filter(Boolean))];
  const reasons = trip.reasons.map((r) => factText(r, { t, lang })).filter(Boolean);
  const bars = matchBars(trip);
  if (!reasons.length && !catches.length && !bars.length) return null;
  return (
    <section className="tff-sec tff-why" aria-labelledby="tff-tp-fits">
      <h2 className="tff-tp-h" id="tff-tp-fits">{t('tf.pv.why')}</h2>
      {(reasons.length > 0 || catches.length > 0) && (
        <div className="tff-why-pc">
          {reasons.length > 0 && (
            <div className="tff-why-col is-pro">
              <h3 className="tff-why-h">{t('tf.why.for')}</h3>
              <ul className="tff-fit-lines">
                {reasons.map((x) => <li key={x}><CheckIcon size={14} /><span>{x}</span></li>)}
              </ul>
            </div>
          )}
          {catches.length > 0 && (
            <div className="tff-why-col is-con">
              <h3 className="tff-why-h">{t('tf.why.against')}</h3>
              <ul className="tff-fit-lines">
                {catches.map((x) => <li key={x} className="is-catch"><AlertIcon size={14} /><span>{x}</span></li>)}
              </ul>
            </div>
          )}
        </div>
      )}
      {bars.length > 0 && (
        <ul className="tff-fit-bars">
          {bars.map((b) => {
            const Icon = LIKE_ICON[b.key] || HeartIcon;
            return (
              <li key={b.key} className={`tff-fit-bar${b.pct < 20 ? ' is-miss' : ''}`}>
                <Icon size={18} />
                <span className="tff-fit-label">{likeLabel(t, b.key)}</span>
                <span className="tff-fit-track" aria-hidden="true"><span className="tff-fit-fill" style={{ transform: `scaleX(${b.pct / 100})` }} /></span>
                <span className="tff-fit-pct">{t('tf.why.pct', { pct: b.pct })}</span>
                {b.pct < 20 && <span className="tff-fit-miss">{t('tf.why.miss')}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/**
 * When to go (T881): the daytime highs of each month as bars and how busy
 * each month gets as a dot under it, over the trip's places (the hottest
 * high, the busiest tier), the trip's month marked. A screen reader hears
 * one sentence a month. Left out when the places carry no month data.
 */
function WhenStrip({ trip, destinations, t, lang }) {
  const months = Array.from({ length: 12 }, (_, i) => {
    const highs = trip.places.map((p) => destinations?.[p.id]?.taste?.tmax_by_month?.[i]).filter(Number.isFinite);
    const crowds = trip.places.map((p) => destinations?.[p.id]?.taste?.crowd_by_month?.[i]).filter(Number.isFinite);
    return { m: i + 1, high: highs.length ? Math.round(Math.max(...highs)) : null, crowd: crowds.length ? Math.max(...crowds) : null };
  });
  const known = months.filter((x) => x.high != null);
  if (known.length < 12) return null;
  const lo = Math.min(...known.map((x) => x.high));
  const hi = Math.max(...known.map((x) => x.high));
  const span = Math.max(1, hi - lo);
  return (
    <section className="tff-sec tff-when" aria-labelledby="tff-tp-when">
      <h2 className="tff-tp-h" id="tff-tp-when">{t('tf.when.title')}</h2>
      <ol className="tff-when-strip" aria-label={t('tf.when.label')}>
        {months.map((x) => {
          const name = monthName(x.m, lang);
          const level = x.crowd != null && CROWD_KEYS[x.crowd] ? t(CROWD_KEYS[x.crowd]) : '';
          const on = x.m === trip.month;
          return (
            <li key={x.m} className={`tff-when-m${on ? ' is-on' : ''}${x.crowd >= 3 ? ' is-hot' : ''}`}
              aria-label={[t('tf.when.month', { month: name, c: x.high, level }), on ? t('tf.when.yours') : ''].filter(Boolean).join(', ')}>
              <span className="tff-when-c" aria-hidden="true">{x.high}°</span>
              <span className="tff-when-bar" aria-hidden="true"><i style={{ height: `${30 + ((x.high - lo) / span) * 70}%` }} /></span>
              <span className="tff-when-dot" data-tier={x.crowd ?? ''} aria-hidden="true" />
              <span className="tff-when-l" aria-hidden="true">{monthName(x.m, lang, false)}</span>
            </li>
          );
        })}
      </ol>
      <p className="tff-when-key">{t('tf.when.key')}</p>
    </section>
  );
}

/**
 * The trip page (T870, T871; plan flow v3, owner 2026-10-29: "Full trip
 * page" Go). What a card on Trips for you opens, in place of the T811
 * preview dialog: a page with its own address (#tf=<trip id>, so Back
 * returns to the list), ordered the way people decide. The bar (back to the
 * trips), the gallery with credits, the head (name, country, when, nights,
 * bases, match), then two columns from 1024 px: who it is for (a template
 * over the facts, whoFor.js), the fact band, the route on a map with the
 * nights per base, what you would do, why it fits and the catch, and
 * alternatives; beside them the price card, sticky. On a phone the price
 * card follows the fact band, in the content.
 *
 *   trip, settings, destinations, ui, keepWith   as the card's
 *   others          the other trips in the list's order, for alternatives
 *   onBack()        back to the trips (history back)
 *   onPlan(trip)    "Plan this trip"
 *   onEdit(next)    the trip with a line swapped (a picker)
 *   onOpen(trip)    an alternative opened in its place
 *   onSearchMore()  G12 B7a: with no list behind the page (the place lander),
 *                   prices other trips for the alternatives on request
 */
export function FoundTripPage({ trip, settings, destinations, ui, others = [], keepWith = null, onBack, onPlan, onEdit, onOpen, onSettings = null, menuExtra = [], input = null, onSearchMore = null, airportNames = null }) {
  const { t, lang } = useI18n();
  const months = useMonths();
  const bcp47 = useBcp47();
  const titleRef = useRef(null);
  const rowFocus = useRef(null);
  const [line, setLine] = useState(null);
  // The fade and the white name on the photo paint only once the first
  // photo is there (stage 4 review); until then the head is ink on the shimmer.
  const [photoOn, setPhotoOn] = useState(false);
  const keeper = useKeepTrip({ destinations, lang, keepWith });
  // A swapped line moves the group total; another trip opened in place does not count as a change.
  const delta = useTotalDelta(trip.total?.group ?? null);
  const shownFor = useRef(trip.id);
  const sameTrip = shownFor.current === trip.id;
  useEffect(() => { shownFor.current = trip.id; }, [trip.id]);
  const name = tripName(trip, destinations, lang);
  const when = settings ? whenText(t, settings.when, months, bcp47) : null;
  const dates = trip.dates?.out && trip.dates?.back ? dateSpan(t, trip.dates.out, trip.dates.back, lang)
    : settings?.when?.mode === 'exact' && when?.start ? (when.end ? t('tf.chip.dates', { start: when.start, end: when.end }) : when.start) : monthName(trip.month, lang);
  const placeIds = useMemo(() => trip.places.map((p) => p.id), [trip.places]);
  const pois = usePlacePois(placeIds);
  const who = useMemo(() => whoFor(trip, { settings, destinations, t, lang }), [trip, settings, destinations, t, lang]);
  const photos = useMemo(() => {
    const out = tripPhotos(trip, destinations).map((p) => ({ ...p, caption: cityLabel(p.city) }));
    const seen = new Set(out.map((p) => p.url));
    for (const id of placeIds) {
      const d = destinations?.[id];
      for (const s of topSights(pois?.[id], 2)) {
        if (seen.has(s.img)) continue;
        seen.add(s.img);
        out.push({ url: s.img, city: s.name, iso2: d?.iso2 || null, caption: `${s.name}, ${cityLabel(d?.city || '')}` });
      }
    }
    return out.slice(0, 8);
  }, [trip, destinations, pois, placeIds]);
  // G12 L13: the levers, each this trip priced again with one thing cheaper.
  const more = useFoundMore(trip, input);
  // G12 R3: one alternative per relation (cheaper, another month, another
  // country, closer), replacing the list's next three.
  // G12 B7a: the lander's own pool, priced only on Search more (L0 leaves
  // no room for more pricing before the page shows). null = not asked.
  const [searched, setSearched] = useState(null);
  useEffect(() => { setSearched(null); }, [input]);
  const pool = useMemo(() => (others.length ? others : Array.isArray(searched) ? searched : []), [others, searched]);
  const canSearch = !others.length && Boolean(onSearchMore) && !Array.isArray(searched);
  const searchMore = () => {
    setSearched('busy');
    // One frame first, so the button can say it is searching before the pricing blocks.
    requestAnimationFrame(() => setSearched(onSearchMore() || []));
  };
  const alts = useMemo(
    () => alternatives(trip, pool, { levers: more.levers, minutes: thereMinutes, windows: more.windows }),
    [trip, pool, more.levers, more.windows],
  );
  const money = (d) => signedMoney(d, { locale: lang });
  // T855: the flight looked up live on the trip's exact days.
  const exactNote = useExactDayFlights(trip, onEdit, money);
  const leverLabel = (l) => (l.key === 'nearby'
    ? t('tf.lever.nearby', { place: cityLabel(destinations?.[l.placeId]?.city || '') })
    : l.key === 'week' ? t('tf.lever.week', { month: monthName(l.month, lang) }) : t('tf.lever.tier'));

  // Arriving on the page (or on another trip from Not quite right?) puts
  // the page at its top and focus on its heading.
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, [trip.id]);
  const pageRef = useRef(null);
  useEffect(() => { pageRef.current?.scrollIntoView?.({ block: 'start', behavior: 'auto' }); }, [trip.id]);

  // Judgement plan A: a price row opens its choices as a sheet over the page
  // (the picture's "Getting there" with its cross), not a page of its own.
  const openSlot = line ? trip.slots.find((s) => s.id === line) : null;
  const back = () => setLine(null);
  const openLine = (id) => { rowFocus.current = document.activeElement; setLine(id); };
  // The town under each airport code, only where it is known: the home
  // airports by their own row, the gateway when it is its place's own airport.
  const gatewayPlace = destinations?.[trip.gateway?.placeId];
  const cityOf = {
    ...(airportNames || {}),
    ...(trip.gateway?.iata && gatewayPlace && destAnchor(gatewayPlace) === trip.gateway.iata ? { [trip.gateway.iata]: cityLabel(gatewayPlace.city || '') } : {}),
  };
  const sheetTitle = !openSlot ? ''
    : openSlot.id === 'flight' ? t(openSlot.pick?.id === 'drive' ? 'tp.tile.driving' : 'tf.pc.getThere')
      : ['stay', 'food', 'local'].includes(openSlot.id) ? t(`tf.pick.title.${openSlot.id}`) : t('tf.pick.titleAny', { line: t(openSlot.labelKey) });

  return (
    <article className="tff-tp" aria-labelledby="tff-tp-title" ref={pageRef}>
      {/* K1 step D, stage 4: glass discs on the photo, back and the heart
          (the heart moved here from the price card: one heart, same keep). */}
      <div className="tff-tp-bar">
        <IconButton tone="surface" className="tff-tp-back" label={t('tf.tp.back')} haptic="tick" onClick={onBack}>
          <HouseIcon.back size={20} />
        </IconButton>
        <span className="tff-tp-bar-sp" />
        <IconButton
          tone="surface"
          className={`tff-pv-heart tff-tp-heart${keeper.isKept(trip.id) ? ' is-kept' : ''}`}
          pressed={keeper.isKept(trip.id)}
          label={t('tf.keep.one', { name })}
          haptic="confirm"
          onClick={() => keeper.toggle(trip)}
        >
          <HouseIcon.heartSolid size={18} />
        </IconButton>
        <TripMenu name={name} photos={photos} onSettings={onSettings} extra={menuExtra} t={t} />
      </div>

      <div className="tff-tp-grid">
        {(() => {
          // The head (T881) follows the gallery at every width (house style:
          // text never sits on a photo). Rendered once, so the page keeps one h1.
          const head = (
            <header className="tff-tp-head">
              <div className="tff-tp-titlerow">
                <h1 className="pf-title tff-tp-title" id="tff-tp-title" tabIndex={-1} ref={titleRef}><StrokeText text={name} /></h1>
              </div>
              <p className="tff-pv-meta">{[countryLabel(trip, lang), t('tf.keep.nights', { n: trip.nights }), dates].filter(Boolean).join(', ')}</p>
            </header>
          );
          return (
            <>
              {/* K1 step D, stage 4: the photo fills the top; on a phone the
                  head is the sheet rising over it, from 769 px it lies on
                  the big photo over the fade (one h1 either way); from
                  1024 px it shares the main column, the price card sticky
                  beside it from the top (stage 4 review). */}
              <div className={`tff-tp-hero${photos.length ? ' has-gal' : ''}${photoOn ? ' is-photo' : ''}`}>
                <Gallery photos={photos} name={name} t={t} onFirst={setPhotoOn}>{null}</Gallery>
                {head}
              </div>
              {/* K1 (checkpoint D2+D3): the answers are Trip settings in the
                  dots' sheet; the total's own change note stays (useTotalDelta). */}
            </>
          );
        })()}

        {/* K1 judge (trips 1), the comp's order: the head, the four discs,
            the price, then the words, the fit and the month. The live check
            of the flight's day reads in the flight sheet, never here. */}
        <div className="tff-tp-lead">
          <FactBand trip={trip} destinations={destinations} t={t} lang={lang} />
        </div>

        <aside className="tff-tp-side">
          <PriceCard trip={trip} t={t} lang={lang} ui={ui} onLine={openLine} delta={sameTrip ? delta : null} />
        </aside>

        <div className="tff-tp-main">
          <div className="tff-tp-intro">
            {who && <p className="tff-tp-prose tff-tp-lede">{who}</p>}
            <FitAndCatch trip={trip} t={t} lang={lang} />
            <WhenStrip trip={trip} destinations={destinations} t={t} lang={lang} />
          </div>
          <section className="tff-sec" aria-labelledby="tff-tp-route">
            <h2 className="tff-tp-h" id="tff-tp-route">{t('tf.tp.outline', { n: trip.nights + 1 })}</h2>
            <Suspense fallback={<div className="tff-tp-map is-loading" aria-busy="true" />}>
              <RouteMap trip={trip} destinations={destinations} label={t('tf.tp.mapLabel')} />
            </Suspense>
            <ol className="tff-route">
              {trip.places.map((p, i) => {
                const d = destinations?.[p.id];
                return (
                  <li key={p.id} className="tff-route-stop">
                    <span className="tff-tp-stop-n" aria-hidden="true">{i + 1}</span>
                    <span className="tff-route-name">{cityLabel(d?.city || '')}</span>
                    <span className="tff-route-n"><MoonIcon size={14} />{t('tf.keep.nights', { n: p.nights })}</span>
                  </li>
                );
              })}
            </ol>
          </section>

          <section className="tff-sec" aria-labelledby="tff-tp-do">
            <h2 className="tff-tp-h" id="tff-tp-do">{t('tf.tp.doTitle')}</h2>
            {trip.places.map((p) => {
              const d = destinations?.[p.id];
              const sights = pois ? topSights(pois[p.id], 6) : null;
              return (
                <div key={p.id} className="tff-see">
                  {trip.places.length > 1 && <h3 className="tff-see-place">{cityLabel(d?.city || '')}</h3>}
                  {sights == null ? (
                    <div className="tff-see-row is-loading" aria-busy="true"><span className="sr-only">{t('tf.pv.loading')}</span></div>
                  ) : sights.length ? (
                    <ul className="tff-see-row" tabIndex={0}>
                      {sights.map((s) => (
                        <li key={s.name} className="tff-sight">
                          <HeroImage url={s.img} city={s.name} iso2={d?.iso2} className="tff-sight-img" maxWidth={320} sizes="200px" ratio={[4, 3]} />
                          <span className="tff-sight-name">{s.name}</span>
                          {s.desc && <span className="tff-sight-desc">{s.desc}</span>}
                        </li>
                      ))}
                    </ul>
                  ) : <ui.NotYet line />}
                </div>
              );
            })}
          </section>

          {more.levers.length > 0 && (
            <section className="tff-sec" aria-labelledby="tff-tp-levers" data-levers="">
              <h2 className="tff-tp-h" id="tff-tp-levers">{t('tf.tp.cheaper')}</h2>
              <ul className="tff-levers">
                {more.levers.map((l) => (
                  <li key={l.key}>
                    <Button variant="quiet" className="tff-lever" haptic="tick" iconEnd={<ChevronRightIcon size={16} />} onClick={() => onOpen(l.trip)}>
                      <span className="tff-lever-disc" aria-hidden="true"><HouseIcon.coin size={22} /></span>
                      {/* G12 B5 owner rule: with the flight Not yet, the saving is on the lines that moved, never the whole trip;
                          those lines sit under the name, the figure alone on the right (judgement trips 2). */}
                      <span className="tff-lever-t">
                        {leverLabel(l)}
                        {l.partial && <small className="tff-lever-sub">{t('tf.lever.forLines', { lines: l.lines.map((id) => t(`pf.delta.l.${id}`)).join(', ') })}</small>}
                      </span>
                      <span className="tff-lever-diff money">{l.partial
                        ? t('tp.cx.less', { eur: formatMoney(Math.abs(l.diff), { locale: lang }) })
                        : lessMore(t, l.diff, { locale: lang })}</span>
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(alts.length > 0 || canSearch || Array.isArray(searched)) && (
            <section className="tff-sec" aria-labelledby="tff-tp-alts" aria-live="polite">
              <h2 className="tff-tp-h" id="tff-tp-alts">{t('tf.tp.alts')}</h2>
              <ol className="tff-list tff-tp-alts">
                {alts.map(({ key, trip: x, diff }) => (
                  <li key={x.id} data-alt={key}>
                    <p className="tff-alt-rel">
                      <span>{t(`tf.alt.${key}`)}</span>
                      {Number.isFinite(diff) && Math.round(diff) !== 0 && <span className="tff-alt-diff money">{lessMore(t, diff, { locale: lang })}</span>}
                    </p>
                    <TripCard
                      trip={x}
                      destinations={destinations}
                      settings={settings}
                      onOpen={onOpen}
                      compact
                      keep={{ kept: keeper.isKept(x.id), onKeep: keeper.toggle }}
                    />
                  </li>
                ))}
              </ol>
              {canSearch && (
                <Button variant="secondary" size="sm" haptic="tick" loading={searched === 'busy'} onClick={searchMore}>
                  {t(searched === 'busy' ? 'tf.more.busy' : 'tf.more.search')}
                </Button>
              )}
              {Array.isArray(searched) && !alts.length && <p className="tff-spendref">{t('tf.alt.none')}</p>}
            </section>
          )}
        </div>
      </div>
      <PlanDock trip={trip} t={t} lang={lang} onPlan={onPlan} />
      {openSlot && (
        <SheetShell title={sheetTitle} onClose={back} anchorRef={rowFocus} width={440} className="tff-card-sheet tff-pick-sheet" labelId="tff-pick-title">
          <LinePicker
            trip={trip}
            slot={openSlot}
            ui={ui}
            cityOf={cityOf}
            note={openSlot.id === 'flight' && exactNote ? t(exactNote.key, exactNote.vars) : ''}
            onApply={(next) => { onEdit(withSlot(trip, next, slotTotals)); back(); }}
          />
        </SheetShell>
      )}
    </article>
  );
}
