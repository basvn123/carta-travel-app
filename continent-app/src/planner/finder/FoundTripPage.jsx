import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Figure, IconButton } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { CountryFlag } from '../../components/CountryFlag.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import {
  AlertIcon, ArrowLeftIcon, ArrowRightIcon, BeachIcon, BikeIcon, BootIcon, CheckIcon, ChevronRightIcon, CityIcon, DiamondIcon, DiningIcon, HeartIcon, LakeIcon, LotusIcon, MuseumIcon, MusicIcon, PalmIcon, PersonIcon, SnowIcon, SwapIcon, SwimIcon,
} from '../../components/Icons.jsx';
import { RouteArc } from '../flow/ticket/FlowTicket.jsx';
import { destAnchor } from '../../lib/origins.js';
import { prefersReducedMotion } from '../../lib/motion.js';
import { fetchDestPoiMap } from '../../lib/appData.js';
import { creditFor, creditLine } from '../../lib/imageCredit.js';
import { formatMoney } from '../../lib/money.js';
import { monthName } from '../../lib/dates.js';
import { cityLabel } from '../../lib/placeName.js';
import { localNameOf } from '../../lib/search/localNames.js';
import { townNames } from '../../lib/search/startNames.js';
import { useTownName } from '../flow/ticket/useTownName.js';
import { CROWD_KEYS, crowdTier, dayHighs } from '../../lib/recommend/compare.js';
import { slotTotals } from '../../lib/recommend/slots.js';
import { useBcp47, useMonths, whenText } from '../flow/flowHooks.js';
import { useExactDayFlights, useFoundMore, useKeepTrip } from './finderHooks.js';
import { alternatives } from '../../lib/recommend/alternatives.js';
import { useTotalDelta } from '../planHooks.js';
import { LinePicker } from './LinePicker.jsx';
import { TripCard } from './TripCard.jsx';
import { dateSpan } from './cardModel.js';
import { flightSlot } from './flightSlot.js';
import { canDay, circleSizes, tripReading, unitWords } from './tripFigure.js';
import { whoFor } from './whoFor.js';
import {
  budgetBadge, cardFacts, countryLabel, factText, groupHead, joinList, lessMore, likeLabel, matchBars, signedMoney, thereMinutes, topSights, tripPhotos, withSlot,
} from './finderText.js';
// The finder's own sheet first, then this page's round 2 look over it
// (K1 Plan round 2, lane D), so the cascade holds whichever screen imports first.
import '../../styles/87-trip-finder.css';
import '../../styles/99-plan-r2-trip.css';

// The route map rides in the map's own chunk (TripsMap.jsx), so maplibre
// arrives only with a map and no chunk is added.
const RouteMap = lazy(() => import('./TripsMap.jsx').then((m) => ({ default: m.RouteMap })));

/** The icon of each like (question 2's answers). */
const LIKE_ICON = {
  beach: BeachIcon, hiking: BootIcon, lakes: LakeIcon, culture: MuseumIcon, city: CityIcon, food: DiningIcon,
  nightlife: MusicIcon, hidden: DiamondIcon, cycling: BikeIcon, ski: SnowIcon, wellness: LotusIcon, islands: PalmIcon,
};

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
 * The trip's places in the app's language (K1 Plan round 2: "Lissabon", not
 * "Lisbon"), from a remembered pick or lane F's gazetteer lookup
 * (lib/search/startNames.js); the catalogue's English name until one arrives.
 */
function usePlaceNames(ids, destinations, lang) {
  const want = lang && lang !== 'en' ? `${lang}|${ids.join('|')}` : '';
  const [got, setGot] = useState({ want: '', names: {} });
  useEffect(() => {
    if (!want) return undefined;
    let live = true;
    Promise.all(ids.map((id) => {
      const known = localNameOf(id, lang);
      const d = destinations?.[id];
      if (known || !d?.city) return [id, known || null];
      return townNames(d.city, d.city_lat ?? d.lat, d.city_lon ?? d.lon).then((n) => [id, n?.[lang] || null], () => [id, null]);
    })).then((pairs) => { if (live) setGot({ want, names: Object.fromEntries(pairs) }); });
    return () => { live = false; };
  }, [want, destinations]); // eslint-disable-line react-hooks/exhaustive-deps -- want holds the ids and the language
  return got.want === want ? got.names : {};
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
      {/* K1 Plan round 2 (lane D): the sight's name as a small glass chip at
          the top, the position as dots on the photo (no "x of n" counter);
          a screen reader still hears the position. A caption that only
          repeats the page title steps back. */}
      {cur.caption && cur.caption !== name && <p className="ft2-gal-cap"><span>{cur.caption}</span></p>}
      {photos.length > 1 && (
        <>
          <span className="ft2-dots" aria-hidden="true">
            {photos.map((p, i) => <i key={p.url} className={i === at ? 'is-on' : ''} />)}
          </span>
          <span className="sr-only" aria-live="polite">{t('tf.pv.pos', { n: at + 1, total: photos.length })}</span>
        </>
      )}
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
 * The facts (K1 Plan round 2, owner note 81 d: "lose their background"):
 * the weather that month, the places and the crowds stand on the ground,
 * each led by its icon in a tint circle, no panel and no dividers. The fit
 * and then the sea fill in when one of the three is missing. The way there
 * moved into the flight's circle (TripFigure). A fact the data does not
 * hold is left out, never "Not recorded".
 */
function FactBand({ trip, destinations, placeName, t, lang }) {
  const month = monthName(trip.month, lang);
  const facts = [];
  const highs = dayHighs(trip, destinations);
  if (highs && month) facts.push({ key: 'weather', Icon: HouseIcon.sun, label: t('tf.fact.inMonth', { month }), value: t(highs.lo === highs.hi ? 'tf.fact.deg' : 'tf.fact.degs', { lo: highs.lo, hi: highs.hi }) });
  const bases = trip.places.length;
  facts.push({ key: 'places', Icon: HouseIcon.pin, label: trip.places.map((p) => placeName(p.id)).filter(Boolean).join(', '), value: t(bases === 1 ? 'tf.fact.place1' : 'tf.fact.places', { n: bases }) });
  const crowd = crowdTier(trip, destinations);
  if (crowd != null && CROWD_KEYS[crowd] && month) facts.push({ key: 'crowds', Icon: HouseIcon.people, label: t('tf.fact.crowds'), value: t(CROWD_KEYS[crowd]) });
  if (Number.isFinite(trip.match?.pct)) facts.push({ key: 'match', Icon: HouseIcon.prioBalance, label: t('tf.tp.fit'), value: `${trip.match.pct}%` });
  // The sea that month (climate.water_c, NASA MUR SST) where the wire carries
  // it; read here rather than through lib/waterFacts.js, whose import split a
  // preloaded chunk (37 preloads).
  const sea = trip.places.map((p) => destinations?.[p.id]?.climate?.water_c?.[trip.month - 1]).find(Number.isFinite);
  if (Number.isFinite(sea) && month) facts.push({ key: 'sea', Icon: SwimIcon, label: t('tf.fact.sea', { month }), value: t('tf.fact.deg', { lo: Math.round(sea) }) });
  if (!facts.length) return null;
  return (
    <dl className="ft2-facts" aria-label={t('tf.tp.factsLabel')}>
      {facts.slice(0, 4).map(({ key, Icon, label, value }) => (
        <div key={key} className="ft2-fact" data-fact={key}>
          <span className="ft2-fact-ic" aria-hidden="true"><Icon size={22} /></span>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The traveller's chosen reading on a found trip, kept on the device: the
 *  whole trip for the group until they flip it (the figure the list shows).
 *  Display only; the trip and its sums do not change. */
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

/** Each part's circle: its icon and its name for a screen reader. */
// Food as a fork and knife, as the comp draws it.
const PART_ICON = { stay: HouseIcon.bed, food: DiningIcon, local: HouseIcon.aroundTransit, extras: HouseIcon.souvenirs, activities: HouseIcon.pickActivities };
const PART_NAME = { stay: 'tf.pc.theBed', food: 'tp.tile.food', local: 'tp.tile.around', extras: 'tp.tile.extras' };

/** The way there as the card has it: "2 h 40, direct", or the drive's time. */
function wayText(trip, destinations, t) {
  const way = cardFacts(trip, destinations);
  if (!Number.isFinite(way.minutes) || way.minutes <= 0) return '';
  const time = way.minutes >= 60
    ? t('tf.pick.duration', { h: Math.floor(way.minutes / 60), m: String(Math.round(way.minutes % 60)).padStart(2, '0') })
    : durationText(t, way.minutes);
  if (way.way === 'car' || way.stops == null) return time;
  return [time, way.stops === 0 ? t('tf.fact.direct') : way.stops === 1 ? t('flight.stop1') : t('flight.stops', { n: way.stops })].join(', ');
}

/** One word you can flip: its icon, the word, and a small swap disc that turns. */
function Flip({ icon, word, to, flipped, onFlip, t }) {
  return (
    <Pressable className={`ft2-flip${flipped ? ' is-f' : ''}`} haptic="tick" aria-label={`${word}, ${t('ft.r2.flipTo')}: ${to}`} onClick={onFlip}>
      <span className="ft2-flip-ic" aria-hidden="true">{icon}</span>
      <span className="ft2-flip-w">{word}</span>
      <span className="ft2-flip-sw" aria-hidden="true"><SwapIcon size={15} /></span>
    </Pressable>
  );
}

/**
 * The price on a found trip (K1 Plan round 2, owner notes 82 and 83, comp
 * v4): one figure, large; under it two words to flip, "Voor 2" and "Per
 * persoon", "Hele reis" and "Per dag" (kept on the device); the words say
 * what is in it ("zonder de vlucht"). No row of other figures. Then the
 * split as circles on the ground: the bed, the food, any other priced line,
 * and the flight in its own slot in one of three states (flightSlot.js):
 * open (a dashed ring, "Zoek", opening the flight sheet), none ("Geen
 * vlucht" with "Trein of auto", opening the trip's settings) or priced (its
 * fare in the sum). Each circle's area follows its amount, the circles
 * follow the flips, their printed figures add up to the big figure
 * (tripFigure.js), and each is a button to the sheet it opened before. A
 * line with no figure yet stands apart as a quiet chip, out of the sum.
 */
function TripFigure({ trip, settings, destinations, t, lang, onLine, onGround, delta = null }) {
  const [pv, setPv] = usePriceView();
  const [moved, setMoved] = useState(false);
  const head = groupHead(trip);
  const dayOk = canDay(trip);
  const r = tripReading(trip, { group: pv.group, day: dayOk && pv.span === 'day' });
  const fs = flightSlot(trip, settings);
  const money = (eur) => formatMoney(eur, { locale: lang });
  const words = unitWords(fs, r.apart).map((k) => t(`ft.r2.u.${k}`));
  const groupWord = t('ft.r2.forN', { n: head });
  const whoWord = r.group ? groupWord : t('ft.r2.perPerson');
  const spanWord = r.day ? t('ft.r2.perDay') : t('ft.r2.wholeTrip');
  const flip = (next) => { setMoved(true); setPv(next); };
  const sizes = circleSizes(r.parts);
  const slotOf = (id) => trip.slots.find((s) => s.id === id);
  const opens = (id) => { const s = slotOf(id); return Boolean(s && (s.options?.length || s.id === 'flight')); };
  const plainSub = (id) => {
    if (r.day) return t(id === 'stay' ? 'ft.r2.aNight' : 'ft.r2.aDay');
    if (id === 'stay') return t('tf.keep.nights', { n: trip.nights });
    if (id === 'food') return t('tf.pc.days', { n: trip.nights });
    return t(PART_NAME[id] || slotOf(id)?.labelKey || id);
  };
  // A bed price worked out from the town's other kinds says so, as the flight's estimate does.
  const sub = (id) => (slotOf(id)?.guess ? t('price.bedGuessSub', { bed: plainSub(id) }) : plainSub(id));
  // The fig's own change note after a line was swapped (useTotalDelta), on the group's whole trip only.
  const showDelta = !r.day && r.group && delta != null && Math.abs(delta) >= 1;

  const part = ({ id, eur }) => {
    const Icon = PART_ICON[id] || HouseIcon.euro;
    const { k, inside } = sizes[id] || { k: 1, inside: true };
    const name = t(PART_NAME[id] || slotOf(id)?.labelKey || id);
    const body = (
      <>
        <span className="ft2-bub-c" style={{ '--k': k }} aria-hidden={inside ? undefined : 'true'}>
          <Icon size={inside ? 22 : 18} />
          {inside && <b className="money" data-eur={eur}>{money(eur)}</b>}
        </span>
        {!inside && <b className="money ft2-bub-out" data-eur={eur}>{money(eur)}</b>}
        <small>{sub(id)}</small>
      </>
    );
    const cls = `ft2-bub is-${id}${inside ? '' : ' is-small'}`;
    return opens(id) ? (
      <Pressable key={id} className={cls} haptic="tick" data-part={id}
        aria-label={t('tf.rc.openLine', { line: [name, sub(id) !== name ? sub(id) : ''].filter(Boolean).join(', '), price: money(eur) })}
        onClick={() => onLine(id)}>
        {body}
      </Pressable>
    ) : <div key={id} className={cls} data-part={id}>{body}</div>;
  };

  const flightPart = r.parts.find((p) => p.id === 'flight');
  const flightItem = () => {
    if (fs.state === 'priced' && flightPart) {
      const { k, inside } = sizes.flight || { k: 1, inside: true };
      const Icon = fs.kind === 'car' ? HouseIcon.car : HouseIcon.flight;
      const name = t(fs.kind === 'car' ? 'tp.tile.driving' : 'tf.pc.getThere');
      const under = r.day ? t('ft.r2.aDay') : fs.estimate ? t('ft.r2.estimate') : (wayText(trip, destinations, t) || t('ft.r2.thereBack'));
      return (
        <Pressable key="flight" className={`ft2-bub is-flight${inside ? '' : ' is-small'}`} haptic="tick" data-part="flight" data-state="priced"
          aria-label={t('tf.rc.openLine', { line: `${name}, ${under}`, price: money(flightPart.eur) })} onClick={() => onLine('flight')}>
          <span className="ft2-bub-c" style={{ '--k': k }}>
            <Icon size={inside ? 22 : 18} />
            {inside && <b className="money" data-eur={flightPart.eur}>{money(flightPart.eur)}</b>}
          </span>
          {!inside && <b className="money ft2-bub-out" data-eur={flightPart.eur}>{money(flightPart.eur)}</b>}
          <small>{under}</small>
        </Pressable>
      );
    }
    if (fs.state === 'none') {
      const inner = (
        <>
          <span className="ft2-bub-c" aria-hidden="true"><HouseIcon.flight size={20} /><b>{t('ft.r2.fly.none')}</b></span>
          <small className={onGround ? 'is-way' : ''}>{t('ft.r2.fly.ground')}{onGround && <ChevronRightIcon size={14} />}</small>
        </>
      );
      return onGround ? (
        <Pressable key="flight" className="ft2-bub is-fly-none" haptic="tick" data-part="flight" data-state="none" aria-label={t('ft.r2.fly.noneLabel')} onClick={onGround}>{inner}</Pressable>
      ) : <div key="flight" className="ft2-bub is-fly-none" data-part="flight" data-state="none" role="note" aria-label={t('ft.r2.fly.noneLabel')}>{inner}</div>;
    }
    // Open: the trip flies, no fare yet. The flight sheet searches the day live.
    return (
      <Pressable key="flight" className="ft2-bub is-fly-open" haptic="tick" data-part="flight" data-state="open" aria-label={t('ft.r2.fly.findLabel')} onClick={() => onLine('flight')}>
        <span className="ft2-bub-c" aria-hidden="true"><HouseIcon.flight size={20} /><b>{t('ft.r2.fly.find')}</b></span>
        <small>{t('ft.r2.fly.name')}</small>
      </Pressable>
    );
  };

  const items = [...r.parts.filter((p) => p.id !== 'flight').map(part), flightItem()];
  // The row fits the width: the largest circle shrinks so the sized circles,
  // the flight's fixed ring and the plus signs sit on one line (CSS reads
  // --sumk and --fixed against the row's own width).
  const sized = r.parts.filter((p) => p.id !== 'flight' || fs.state === 'priced');
  const splitFit = {
    '--sumk': Math.max(1, sized.reduce((a, p) => a + (sizes[p.id]?.k || 0), 0)),
    '--fixed': `${(items.length - 1) * 24 + (fs.state === 'priced' ? 0 : 78)}px`,
  };
  const apart = r.apart.filter((id) => id !== 'flight');
  const badge = budgetBadge(trip, { locale: lang });
  const readLabel = [spanWord, head > 1 ? whoWord : ''].filter(Boolean).join(', ');

  return (
    <section className="ft2-price tff-tp-price" aria-labelledby="tff-tp-price-h">
      <h2 className="sr-only" id="tff-tp-price-h">{t('tf.tp.price')}</h2>
      <p className="ft2-fig">
        <span className="ft2-fig-n money" data-eur={r.total ?? undefined}>
          {r.total != null ? <Figure value={r.total} mine={moved || delta != null} still={!moved && delta == null} label={readLabel} /> : t('money.onRequest')}
        </span>
        {showDelta && <span className="tff-delta ft2-delta" role="status">{signedMoney(delta, { locale: lang })}</span>}
      </p>
      {(head > 1 || dayOk) && (
        <div className="ft2-flips">
          {head > 1 && (
            <Flip t={t} flipped={!r.group} word={whoWord} to={r.group ? t('ft.r2.perPerson') : groupWord}
              icon={r.group ? <HouseIcon.people size={18} /> : <PersonIcon size={18} />} onFlip={() => flip({ group: !r.group })} />
          )}
          {dayOk && (
            <Flip t={t} flipped={r.day} word={spanWord} to={r.day ? t('ft.r2.wholeTrip') : t('ft.r2.perDay')}
              icon={<HouseIcon.calendar size={18} />} onFlip={() => flip({ span: r.day ? 'trip' : 'day' })} />
          )}
        </div>
      )}
      {words.length > 0 && <p className="ft2-unit">{words.join(', ')}</p>}
      <div className="ft2-split" role="group" aria-label={t('tf.cost.lines')} style={splitFit}>
        {items.map((node, i) => (
          <React.Fragment key={node.key}>
            {i > 0 && <span className="ft2-op" aria-hidden="true">+</span>}
            {node}
          </React.Fragment>
        ))}
      </div>
      {(apart.length > 0 || badge) && (
        <ul className="ft2-notes">
          {apart.map((id) => {
            const Icon = PART_ICON[id] || HouseIcon.euro;
            return <li key={id} className="ft2-note is-apart" data-part={id}><Icon size={16} />{t('ft.r2.notYet', { line: t(PART_NAME[id] || slotOf(id)?.labelKey || id) })}</li>;
          })}
          {badge && (
            <li className={`ft2-note${badge.over ? ' is-over' : ''}`}>
              {badge.over ? <AlertIcon size={16} /> : <CheckIcon size={16} />}{t(badge.key, badge.vars)}
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

/**
 * The page's one main action (comp v4): one terracotta pill, "Plan deze
 * reis" with the group's whole-trip total and its words inside, and an arrow
 * disc. No glass bar. Pinned at the foot under 1024 px (`dock`), in the
 * price column beside the page from 1024 px (`side`); CSS shows one.
 * Planning lands at once (planOf), so the pill has no working state.
 */
function PlanGo({ trip, settings, t, lang, onPlan, where }) {
  const head = groupHead(trip);
  const r = tripReading(trip, { group: true });
  // The pill says the flight's word only; "tot nu toe" stays under the figure, beside its chip (one line at 360).
  const words = unitWords(flightSlot(trip, settings), r.apart).filter((k) => k !== 'soFar').map((k) => t(`ft.r2.u.${k}`));
  const who = head === 1 ? t('ft.r2.go.forYou') : t('ft.r2.go.forN', { n: head });
  const line = r.total != null ? [`${formatMoney(r.total, { locale: lang })} ${who}`, ...words].join(', ') : t('money.onRequest');
  return (
    <div className={`ft2-go-wrap is-${where}`}>
      <Pressable className="ft2-go" data-foot="main" haptic="confirm" onClick={() => onPlan(trip)}>
        <span className="ft2-go-t"><b>{t('tf.rc.plan')}</b><small className="money">{line}</small></span>
        <span className="ft2-go-disc" aria-hidden="true"><HouseIcon.arrow size={24} /></span>
      </Pressable>
    </div>
  );
}

/**
 * The route (comp v4): the ticket's own arc (RouteArc, round ends that never
 * stretch) from the start to each place and home again; each place a round
 * photo stamp with its name and nights, the start with its dates at both
 * ends. Several places, several stamps; a long route scrolls sideways.
 */
function RouteStamps({ trip, settings, destinations, airportNames, placeName, t, lang }) {
  const start = settings?.from;
  const from = cityLabel(useTownName(start?.name || airportNames?.[trip.origin] || '', start?.lat, start?.lng, lang) || '') || '';
  const day = (iso) => (iso ? new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`)) : '');
  const arc = (k) => <li key={`arc-${k}`} className="ft2-arc" aria-hidden="true"><RouteArc /></li>;
  const end = (k, iso) => (
    <li key={k} className="ft2-end">
      <i aria-hidden="true" />
      <b>{from}</b>
      {iso && <span>{day(iso)}</span>}
    </li>
  );
  const stops = [];
  if (from) stops.push(end('from', trip.dates?.out));
  trip.places.forEach((p, i) => {
    const d = destinations?.[p.id];
    if (stops.length) stops.push(arc(i));
    stops.push(
      <li key={p.id} className="ft2-stamp">
        <span className="ft2-stamp-ph">
          {d?.image?.url ? <HeroImage url={d.image.url} city={d.city} iso2={d.iso2} className="ft2-stamp-img" maxWidth={320} sizes="80px" ratio={[1, 1]} /> : <HouseIcon.pin size={26} />}
        </span>
        <b>{placeName(p.id)}</b>
        <span>{t('tf.keep.nights', { n: p.nights })}</span>
      </li>,
    );
  });
  if (from) { stops.push(arc('home')); stops.push(end('home', trip.dates?.back)); }
  return <ol className={`ft2-route${trip.places.length > 1 ? ' is-many' : ''}`}>{stops}</ol>;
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
 *   onWay()         K1 round 2: "Trein of auto" reopens the way question, the list's own door
 *                   (else Reisinstellingen)
 *   initialLine     a line whose sheet opens on arrival ('flight' from a card's "Zoek vlucht")
 *   onSearchMore()  G12 B7a: with no list behind the page (the place lander),
 *                   prices other trips for the alternatives on request
 */
export function FoundTripPage({ trip, settings, destinations, ui, others = [], keepWith = null, onBack, onPlan, onEdit, onOpen, onSettings = null, onWay = null, initialLine = null, menuExtra = [], input = null, onSearchMore = null, airportNames = null }) {
  const { t, lang } = useI18n();
  const months = useMonths();
  const bcp47 = useBcp47();
  const titleRef = useRef(null);
  const rowFocus = useRef(null);
  // initialLine: a card's "Zoek vlucht" opens the page with that line's sheet open (lane L).
  const [line, setLine] = useState(initialLine || null);
  useEffect(() => { if (initialLine) setLine(initialLine); }, [trip.id, initialLine]);
  // The fade and the white name on the photo paint only once the first
  // photo is there (stage 4 review); until then the head is ink on the shimmer.
  const [photoOn, setPhotoOn] = useState(false);
  const keeper = useKeepTrip({ destinations, lang, keepWith });
  // A swapped line moves the group total; another trip opened in place does not count as a change.
  const delta = useTotalDelta(trip.total?.group ?? null);
  const shownFor = useRef(trip.id);
  const sameTrip = shownFor.current === trip.id;
  useEffect(() => { shownFor.current = trip.id; }, [trip.id]);
  const placeIds = useMemo(() => trip.places.map((p) => p.id), [trip.places]);
  const localNames = usePlaceNames(placeIds, destinations, lang);
  const placeName = (id) => localNames[id] || cityLabel(destinations?.[id]?.city || '');
  const name = joinList(trip.places.map((p) => placeName(p.id)), lang);
  const when = settings ? whenText(t, settings.when, months, bcp47) : null;
  const dates = trip.dates?.out && trip.dates?.back ? dateSpan(t, trip.dates.out, trip.dates.back, lang)
    : settings?.when?.mode === 'exact' && when?.start ? (when.end ? t('tf.chip.dates', { start: when.start, end: when.end }) : when.start) : monthName(trip.month, lang);
  const pois = usePlacePois(placeIds);
  const who = useMemo(() => whoFor(trip, { settings, destinations, t, lang }), [trip, settings, destinations, t, lang]);
  const photos = useMemo(() => {
    const out = tripPhotos(trip, destinations).map((p) => ({ ...p, caption: (p.id && localNames[p.id]) || cityLabel(p.city) }));
    const seen = new Set(out.map((p) => p.url));
    for (const id of placeIds) {
      const d = destinations?.[id];
      for (const s of topSights(pois?.[id], 2)) {
        if (seen.has(s.img)) continue;
        seen.add(s.img);
        out.push({ url: s.img, city: s.name, iso2: d?.iso2 || null, caption: `${s.name}, ${localNames[id] || cityLabel(d?.city || '')}` });
      }
    }
    return out.slice(0, 8);
  }, [trip, destinations, pois, placeIds, localNames]);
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
    ? t('tf.lever.nearby', { place: placeName(l.placeId) })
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

  // The head on the photo (comp v4): the name large, then the flag in a
  // whole-pixel frame with the country, the dates and the nights.
  const head = (
    <header className="ft2-head">
      <h1 className="ft2-title" id="tff-tp-title" tabIndex={-1} ref={titleRef}>{name}</h1>
      <p className="ft2-meta">
        {trip.iso2 && <span className="ft2-flag"><CountryFlag country={trip.iso2} size={16} /></span>}
        <span>{[countryLabel(trip, lang), dates, t('tf.keep.nights', { n: trip.nights })].filter(Boolean).join(', ')}</span>
      </p>
    </header>
  );

  return (
    <article className="tff-tp ft2" aria-labelledby="tff-tp-title" ref={pageRef}>
      <div className="ft2-grid">
        {/* K1 Plan round 2 (comp v4): the photo carries the screen, with the
            name large on it, the flag, the country, the dates and the nights;
            glass discs for back, the heart and More on the photo. One h1. */}
        <div className={`ft2-hero${photos.length ? ' has-gal' : ''}${photoOn ? ' is-photo' : ''}`}>
          <div className="tff-tp-bar ft2-bar">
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
          {photos.length ? <Gallery photos={photos} name={name} t={t} onFirst={setPhotoOn}>{head}</Gallery> : <div className="ft2-nophoto">{head}</div>}
        </div>

        <div className="ft2-lead">
          <FactBand trip={trip} destinations={destinations} placeName={placeName} t={t} lang={lang} />
        </div>

        <aside className="ft2-side">
          <TripFigure trip={trip} settings={settings} destinations={destinations} t={t} lang={lang} onLine={openLine}
            onGround={onWay || onSettings} delta={sameTrip ? delta : null} />
          <PlanGo trip={trip} settings={settings} t={t} lang={lang} onPlan={onPlan} where="side" />
        </aside>

        <section className="ft2-sec ft2-route-sec" aria-labelledby="tff-tp-route">
          <h2 className="ft2-h" id="tff-tp-route">{t('ft.r2.route')}</h2>
          <RouteStamps trip={trip} settings={settings} destinations={destinations} airportNames={airportNames} placeName={placeName} t={t} lang={lang} />
          <Suspense fallback={<div className="tff-tp-map is-loading" aria-busy="true" />}>
            <RouteMap trip={trip} destinations={destinations} label={t('tf.tp.mapLabel')} />
          </Suspense>
        </section>

        <div className="ft2-main">
          {(who || trip.reasons?.length || trip.match?.conflicts?.length || trip.catch) && (
            <div className="ft2-intro">
              {who && <p className="ft2-lede">{who}</p>}
              <FitAndCatch trip={trip} t={t} lang={lang} />
            </div>
          )}
          <WhenStrip trip={trip} destinations={destinations} t={t} lang={lang} />

          <section className="tff-sec ft2-sec" aria-labelledby="tff-tp-do">
            <h2 className="tff-tp-h ft2-h" id="tff-tp-do">{t('tf.tp.doTitle')}</h2>
            {trip.places.map((p) => {
              const d = destinations?.[p.id];
              const sights = pois ? topSights(pois[p.id], 6) : null;
              return (
                <div key={p.id} className="tff-see">
                  {trip.places.length > 1 && <h3 className="tff-see-place">{placeName(p.id)}</h3>}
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
            <section className="tff-sec ft2-sec" aria-labelledby="tff-tp-levers" data-levers="">
              <h2 className="tff-tp-h ft2-h" id="tff-tp-levers">{t('tf.tp.cheaper')}</h2>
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
            <section className="tff-sec ft2-sec" aria-labelledby="tff-tp-alts" aria-live="polite">
              <h2 className="tff-tp-h ft2-h" id="tff-tp-alts">{t('tf.tp.alts')}</h2>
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
      <PlanGo trip={trip} settings={settings} t={t} lang={lang} onPlan={onPlan} where="dock" />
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
