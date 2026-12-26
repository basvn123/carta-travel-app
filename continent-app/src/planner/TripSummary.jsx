import React, { useEffect, useState, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import './TripSummary.css';
import { useI18n } from '../i18n/index.jsx';
import { Button, IconButton, Money, Segmented } from '../components/ui/index.js';
import {
  CalendarIcon, MoonIcon, PersonIcon, PencilIcon, ExpandIcon, ShrinkIcon, RouteIcon, CarIcon,
} from '../components/Icons.jsx';
import { HouseIcon } from '../components/HouseIcons.jsx';
import { HeroImage } from '../components/HeroImage.jsx';
import { fmtDate } from '../lib/dates.js';
import { partyText } from '../lib/party.js';
import { cityLabel } from '../lib/placeName.js';
import { formatMoney } from '../lib/money.js';
import { leftOutOf } from '../lib/price/gaps.js';
import { useMedia } from '../browse/home/useHome.js';
import { RecordMapDialog } from '../auth/mytrips/parts.jsx';
import { CostCard, readVariant } from './trip/CostCard.jsx';
import { TripPrice } from './trip/TripPrice.jsx';
import { CostsTab } from './trip/costs/CostsTab.jsx';
import { useTripCosts } from './trip/costs/useTripCosts.js';
import { OpenJawToggle } from './trip/OpenJawToggle.jsx';
import { SheetShell } from '../browse/SheetShell.jsx';
import { ChangeTripSheet } from './trip/ChangeTripSheet.jsx';
import { PassMoment } from '../pass/PassMoment.jsx';
import { TripTrace } from './trip/TripTrace.jsx';
import { useSettings } from '../components/SettingsLine.jsx';
import { useLifestyleParts } from './planHooks.js';
import { scrollBehavior } from '../lib/motion.js';
import { countdownParts, shownTripName } from './trip/tripHead.js';
import { useStopNames } from './trip/useStopNames.js';
import { DayStrip } from './trip/DayStrip.jsx';
import { TripPhotos } from './trip/TripPhotos.jsx';
import { MoreMenu } from './trip/MoreMenu.jsx';
import { StartOverSheet } from './trip/StartOverSheet.jsx';
import { creditFor, creditLine } from '../lib/imageCredit.js';
import { countWord } from './finder/finderText.js';
import { Pressable } from '../components/ui/Pressable.jsx';
import { TabStrip } from '../components/ui/TabStrip.jsx';
import { useSwipeTabs } from '../hooks/useSwipeTabs.js';

// K1 Reizen round 3 (W8): the owner does not want the hire car advice on
// Reisplan yet ("Een auto kan hier de moeite zijn" and the cost card's
// "Huurauto aangeraden"). Set true to bring both back; nothing else changed.
const SHOW_CAR_ADVICE = false;

/**
 * The trip's head (T814): its photos, its name, the dates and the people,
 * shared by the summary and by the trip page before a route (TripHome), so
 * both read as one trip page. `photos` may be empty: then no strip.
 */
export function TripHead({ name, photos = [], dates = '', people = '', nights = '', titleTag = 'h1', titleRef = null, actions = null }) {
  const Title = titleTag;
  const { t } = useI18n();
  const shown = photos.slice(0, 3);
  return (
    <header className="ts-head">
      {shown.length > 0 && (
        <div className={`ts-strip is-${shown.length}`}>
          {shown.map((p, i) => (
            <HeroImage key={`${p.city}-${i}`} url={p.url} city={p.city} className="ts-strip-img" ratio={i === 0 ? [4, 3] : [1, 1]} maxWidth={i === 0 ? 1280 : 480} eager={i === 0} />
          ))}
        </div>
      )}
      <div className="ts-name-row">
        <Title className="pf-title ts-name" tabIndex={-1} ref={titleRef}>{name}</Title>
        {actions && <span className="ts-bar">{actions}</span>}
      </div>
      <ul className="ts-facts">
        <li>
          <CalendarIcon size={16} />
          <span className="sr-only">{t('wizard.summaryDates')}: </span>
          <span>{dates || t('pf.when.unsure')}</span>
        </li>
        {nights && (
          <li>
            <MoonIcon size={16} />
            <span>{nights}</span>
          </li>
        )}
        {people && (
          <li>
            <PersonIcon size={16} />
            <span className="sr-only">{t('settings.party')}: </span>
            <span>{people}</span>
          </li>
        )}
      </ul>
    </header>
  );
}

/**
 * The route as one timeline (T820): home, the way there, every stop, the way
 * home, home. Every row has the same grammar (a 40 px marker, a title, one
 * line of detail, a figure on the right), so every row starts on one edge.
 * The figures are the receipt's own: a way's fare, a stop's bed.
 *
 * T887 (trip page v5): Ready to book folds in. Each part carries where it
 * stands (Booked, or To book with its link out) and Add what you paid
 * (`rows`, bookRows() keyed flight-out, stay-i, leg-i, flight-back), and a
 * hop between stops that can be booked is a node of its own. An overnight
 * flight names its arrival day. The car advice offers the car with what it
 * does to the total (`onCar`, `carDelta`).
 */
/**
 * The trip's map as a titled card (T819; T1005, owner: "a title, a better
 * map with the full trajectory, clean"): the trip drawn on Europe
 * (TripTrace), then Open the map for the live map full size. Without a
 * trace, the live map as before.
 */
function MapCard({ map, mapFull, title, trace, headId }) {
  const { t } = useI18n();
  const [full, setFull] = useState(false);
  if (!map && !trace) return null;
  const drawn = trace?.stops?.length ? <TripTrace trace={trace} label={t('tp.map.title')} /> : null;
  return (
    <section className="tpg-mapcard" aria-labelledby={headId}>
      <div className="tpg-mapcard-top">
        <h2 className="tpg-h" id={headId}>{t('tp.map.title')}</h2>
        {(mapFull || map) && (
          <Button variant="quiet" size="sm" className="tpg-mapcard-open" iconStart={<ExpandIcon size={16} />} onClick={() => setFull(true)}>
            {t('saved.mapExpand')}
          </Button>
        )}
      </div>
      {drawn ? (
        // A pointer shortcut only: the "Open the map" button above is the
        // control, and the drawn route stays readable as itself (T1128: a
        // button named "Open the map" over the town list broke WCAG 2.5.3).
        <div className="tpg-mapcard-hit" onClick={() => (mapFull || map) && setFull(true)}>
          {drawn}
        </div>
      ) : (
        <div className="tpg-map" data-testid="tpg-map">
          {!full && map}
          <div className="tpg-map-shield" aria-hidden="true" onClick={() => setFull(true)} />
          <IconButton tone="surface" className="tpg-map-expand" label={t('saved.mapExpand')} onClick={() => setFull(true)}>
            <ExpandIcon size={18} />
          </IconButton>
        </div>
      )}
      {full && createPortal(
        <RecordMapDialog title={title} onClose={() => setFull(false)}>
          <div className="savedmap-full-map">{mapFull || map}</div>
          <div className="savedmap-full-bar">
            <span className="savedmap-full-title">{title}</span>
            <Button size="sm" iconStart={<ShrinkIcon size={16} />} onClick={() => setFull(false)}>{t('saved.mapShrink')}</Button>
          </div>
        </RecordMapDialog>,
        document.body,
      )}
    </section>
  );
}

/**
 * The trip page (T819-T821; K1, reel tabs v2, checkpoint D2+D3 approved
 * 2026-12-02). The photo carries the name, the one line "dates, people,
 * from" with its pencil (Change your trip), the countdown stub and the
 * discs: back, the heart (save, with its word for two seconds), Share and
 * the dots (More). Three tabs as one control, each with its count:
 * Itinerary (the day strip with the towns bracketed, what to book, the
 * route with the flight as a pass), Costs (the cost card and the receipt)
 * and Notes. Plan your days is pinned with the total beside it below
 * 1024 px; from 1024 px it is the cost card's primary in the side column.
 * A stored 'overview' tab opens the Itinerary (TripPlannerTab).
 *
 *   tab, onTab           'itinerary' | 'costs' | 'notes'
 *   panels               { itinerary, notes }: the tabs' bodies
 *   planKey              the trip's plan key: the Costs tab's ledger, faces and receipts
 *   map, mapFull         the map for the side card, and for full size
 *   onPlanHome()         All trips (the back disc)
 *   onPlanDays()         the day questions; absent hides Plan your days
 *   onSettings()         the trip settings
 *   onChip(key, ref)     a chip's own editor ('dates', 'people', 'from'), from Change your trip
 *   onRename(name)       the name in place, from More's Rename
 *   onExport(ref)        the Share sheet
 *   history              { canUndo, canRedo, undo, redo }: More's first rows
 *   onAddPaid()          put in what was paid (the route's own fields)
 *   onPlanRest()         a flight-first or booked trip's "Plan the rest"
 *   booked               what is booked (the flights' Booked state)
 *   carTip, onCar, carDelta   the hire car advice, its button and its delta
 *   budgetCard           the total against the budget: the umber cost card's line, and More's Set a budget sheet
 *   onChangeFlight(dir)  the flight sheet, from the cost card's Flights row
 *   trace                the trip's points for the drawn map (TripTrace)
 *   save                 { saved, saving, label, onClick }: the heart
 *   moreItems            More's rows (MoreMenu), after Rename
 *   footer               the saved line under the page
 *   assume               the assumption bar's foot (what a change did to the total)
 *   guesses, onCheck     the guessed answers and the way to check them
 */
export function TripSummary({
  name, tripStart, tripEnd, party, stopDetails,
  priced, flight = null, origin = '',
  tab = 'itinerary', onTab, panels = {}, map = null, mapFull = null,
  onPlanDays = null, onPlanHome = null, onSettings = null,
  onExport = null, footer = null, history = null, onChip = null, onAddPaid = null, budgetCard = null, onChangeFlight = null, trace = null,
  onPlanRest = null, booked = null, carTip = null,
  onRename = null,
  quoteDelta = null, onDates = null, onFlights = null,
  onCar = null, carDelta = null,
  openJaw = null,
  assume = null, guesses = [], onCheck = null,
  save = null, moreItems = [], planKey = null,
  // K1 (trip overview, decision 2026-12-10): opened from My trips, the page
  // is a layer of Reizen: the slim head (back, the name over the dates and
  // the place, More) on every tab, and the four tabs as My trips' switch.
  inTrips = false,
  // A door from My trips' card into one of the Costs tab's add ways: { kind, n } (CostsTab `ask`).
  costAsk = null, onCostAskTaken = null,
  // K1 trip overview 5b: a day pill opens that day (n, 1-based); absent, the pills are not buttons.
  onOpenDay = null,
}) {
  const { t, lang } = useI18n();
  const nameOf = useStopNames(stopDetails);
  const title = shownTripName(name, stopDetails, lang, nameOf) || t('itin.myTrip');
  const stub = countdownParts(tripStart, tripEnd);
  const settings = useSettings();
  const lifestyle = useLifestyleParts();
  const onStyleSpend = settings?.openStyleSpend || null;
  const uid = useId();
  const wide = useMedia('(min-width: 1024px)');
  const phone = useMedia('(max-width: 768px)');
  const [per, setPer] = useState('group');
  // House style (G1, DESIGN.md "Numbers that move honestly"): the total rolls
  // only within a moment of the traveller's own act on this page.
  const [mineAt, setMineAt] = useState(0);
  const markMine = () => setMineAt(Date.now());
  const mine = mineAt > 0 && Date.now() - mineAt < 1000;
  const people = partyText(t, party);
  const n = Math.max(1, (party.adults || 0) + (party.children || 0) + (party.babies || 0));
  const dayFmt = (iso, opts) => {
    try { return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { ...opts, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`)); } catch { return ''; }
  };
  // "12 to 19 May" within one month (the approved picture), "28 Apr to 5 May" across two.
  const oneMonth = Boolean(tripStart && tripEnd && tripStart.slice(0, 7) === tripEnd.slice(0, 7));
  const datesShort = tripStart && tripEnd
    ? t('plan.dateRange', { a: dayFmt(tripStart, oneMonth ? { day: 'numeric' } : { day: 'numeric', month: 'short' }), b: dayFmt(tripEnd, { day: 'numeric', month: 'short' }) })
    : '';
  const dates = datesShort || (tripStart && tripEnd ? t('plan.dateRange', { a: fmtDate(tripStart, true), b: fmtDate(tripEnd, true) }) : '');
  // The one line on the photo (comp): the dates, the people, where from.
  // The airport's code is on the pass; the line names the town.
  const fromTown = origin.replace(/\s*\([A-Z]{3}\)\s*$/, '') || origin;
  const headLine = [dates || t('pf.when.unsure'), people, origin ? t('tp.head.from', { from: fromTown }) : ''].filter(Boolean).join(', ');
  // The name in place (T836), opened from More's Rename.
  const [naming, setNaming] = useState(null);
  const commitName = () => {
    if (naming != null && naming.trim() && naming.trim() !== name) onRename?.(naming.trim());
    setNaming(null);
  };
  const photos = stopDetails
    .filter((s) => s.dest?.image?.url)
    .map((s) => ({ url: s.dest.image.url, city: nameOf(s), credit: s.dest.image }))
    .filter((p, i, a) => a.findIndex((q) => q.url === p.url) === i)
    .slice(0, 3);
  // The white name and the scrim paint only once the cover photo has loaded;
  // until then the cover is the shimmer and the name ink (stage 4 review).
  const photoRef = useRef(null);
  const [photoOn, setPhotoOn] = useState('');
  const coverUrl = photos[0]?.url || '';
  useEffect(() => {
    const el = photoRef.current;
    if (!el) return undefined;
    const done = () => setPhotoOn(coverUrl);
    const onLoad = (e) => { if (e.target.tagName === 'IMG') done(); };
    el.addEventListener('load', onLoad, true);
    if ([...el.querySelectorAll('img')].some((i) => i.complete && i.naturalWidth)) done();
    return () => el.removeEventListener('load', onLoad, true);
  }, [coverUrl]);
  const coverOn = Boolean(coverUrl) && photoOn === coverUrl;
  // More's Photo credits: the cover's author and licence, a link to its file
  // page; the row is absent until the credit is known.
  const [credit, setCredit] = useState(null);
  useEffect(() => {
    let live = true;
    setCredit(null);
    if (!coverUrl) return undefined;
    creditFor(coverUrl).then((c) => { if (live) setCredit(c || null); }).catch(() => {});
    return () => { live = false; };
  }, [coverUrl]);

  // The heart's word (comp "Saving and the countdown"): "Saved" for two
  // seconds after a save lands, then the filled heart alone.
  const [savedWord, setSavedWord] = useState(false);
  const wasSaving = useRef(false);
  useEffect(() => {
    if (save?.saving) { wasSaving.current = true; return undefined; }
    if (!wasSaving.current || !save?.saved) return undefined;
    wasSaving.current = false;
    setSavedWord(true);
    const id = window.setTimeout(() => setSavedWord(false), 2000);
    return () => window.clearTimeout(id);
  }, [save?.saving, save?.saved]);

  const shareRef = useRef(null);
  const [changing, setChanging] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [over, setOver] = useState(null);
  // More's Set a budget and Flight home: 'budget' | 'jaw' | null, each in its own sheet.
  const [tripTool, setTripTool] = useState(null);
  // More's Share these costs (on the Costs tab, signed in, the costs still on this phone).
  const [shareReq, setShareReq] = useState(0);

  const go = (id) => {
    onTab?.(id);
    window.requestAnimationFrame(() => {
      document.getElementById(`${uid}-tabs`)?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    });
  };

  const total = Number.isFinite(priced?.grandTotal) && priced.grandTotal > 0 ? priced.grandTotal : null;
  // A town without a bed price: the sum is what is known so far, said wherever it stands (D10).
  // Held together, so a narrow tab breaks after the sum and not inside the words.
  const soFar = leftOutOf(priced?.missing, 'bed').length > 0 ? t('tf.pc.soFar').replace(/ /g, '\u00a0') : '';
  // Judgement trips 4: the days the planner plans, one a night (DayPlannerTab
  // planDays), so the tab, "Day 1 of n" and All days say one number; the
  // strip's last disc is the way home, not a day to plan.
  const nDays = stopDetails.reduce((n, s) => n + (s.nights || 0), 0);
  // Photos is a tab of the Reizen layer only; elsewhere it shows the Itinerary.
  if (tab === 'photos' && !inTrips) tab = 'itinerary';
  // The layer's switch: titles only, no counts (owner 2026-12-10).
  const switchTabs = [
    { id: 'itinerary', label: t('tp.tab.itinerary') },
    { id: 'costs', label: t('tp.tab.costs') },
    { id: 'notes', label: t('tp.tab.notes') },
    { id: 'photos', label: t('tp.tab.photos') },
  ];
  // K1 round 3 (V10): in Reizen the four tabs are the tab strip, and the body swipes between them.
  const tabStripRef = useRef(null);
  const swipeBody = useSwipeTabs({ ids: switchTabs.map((x) => x.id), value: tab, onChange: (id) => onTab?.(id), stripRef: tabStripRef, enabled: inTrips });
  // The head's line in the layer: the dates and the place (today's town on
  // the trip's days, else the first stop's), said as words, no middle dot.
  const placeNow = (() => {
    const on = stub?.state === 'on' ? stub.n : 1;
    let n = 0;
    for (const s of stopDetails) { n += s.nights || 0; if (on <= n) return nameOf(s); }
    return nameOf(stopDetails[0]);
  })();
  const tabs = [
    { value: 'itinerary', label: t('tp.tab.itinerary'), sub: nDays ? t(nDays === 1 ? 'tp.tab.day1' : 'tp.tab.daysN', { n: nDays }) : '' },
    { value: 'costs', label: t('tp.tab.costs'), sub: total != null ? [formatMoney(total, { precision: 'whole', locale: lang }), soFar].filter(Boolean).join(' ') : t('money.onRequest') },
    panels.notes && { value: 'notes', label: t('tp.tab.notes') },
  ].filter(Boolean);

  // The trip's costs: one ledger and the one Paid so far for the tab and the card (K1, G15 phase 2).
  const costs = useTripCosts({ planKey, head: n, priced, per });

  const mapCard = <MapCard map={map} mapFull={mapFull} title={title} trace={trace} headId={`${uid}-map`} />;
  const canMap = Boolean(map || mapFull || trace?.stops?.length);

  // T1122's umber card stays behind its flag; everything else gets the
  // approved price column (judgement plan B2).
  const [umber] = useState(() => readVariant() === 'umber');
  const planCta = wide && onPlanDays ? (
    <Button variant="primary" go className="tpg-tool is-primary tpg-plan" haptic="confirm" onClick={onPlanDays}>
      {t('trip.planYourDays')}
    </Button>
  ) : null;
  const toPart = (k) => { onTab?.('costs'); window.requestAnimationFrame(() => document.getElementById(`tp-cost-${k}`)?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' })); };
  const aroundNote = SHOW_CAR_ADVICE && carTip && carTip.verdict === 'yes' && !flight?.driving ? t('tp.tile.carAdvised') : '';
  const priceCol = (
    <TripPrice priced={priced} people={n} nights={nDays} per={per} onPer={setPer} mine={mine} paidCents={costs.psf.paidCents} slim={tab === 'costs'}
      aroundNote={aroundNote} onOpen={toPart} lifestyle={lifestyle} onStyleSpend={onStyleSpend} onChangeFlight={onChangeFlight} cta={planCta} />
  );
  const costCard = !umber ? null : (
    <CostCard priced={priced} people={n} per={per} onPer={setPer} budget={budgetCard} mine={mine} paidCents={costs.psf.paidCents} slim={tab === 'costs'}
      aroundNote={aroundNote} onOpen={toPart}
      onAll={() => go('costs')} onAddPaid={onAddPaid}
      lifestyle={lifestyle} onStyleSpend={onStyleSpend} onChangeFlight={onChangeFlight} openJaw={openJaw}
      cta={planCta} />
  );

  // The car advice (T873) left the Overview's route for the Itinerary's
  // head: the same words, the same button and what it does to the total.
  const carRow = SHOW_CAR_ADVICE && carTip && carTip.verdict !== 'no' && !flight?.driving ? (
    <div className="tpg-row tpg-car" data-testid="ts-car">
      <span className="tpg-row-disc" aria-hidden="true"><CarIcon size={18} /></span>
      <span className="tpg-row-t">
        <b>{t(carTip.verdict === 'yes' ? 'wizard.carAdviceYes' : 'wizard.carAdviceMaybe')}</b>
        {carTip.carStops?.length > 0 && <small>{t('tp.car.where', { places: carTip.carStops.map((c) => { const s = stopDetails.find((x) => x.dest?.city === c); return s ? nameOf(s) : cityLabel(c); }).join(', ') })}</small>}
      </span>
      {onCar && (
        <Button variant="secondary" size="sm" className="ts-car-add" haptic="confirm" onClick={() => { markMine(); onCar(); }}>
          {Number.isFinite(carDelta) && Math.abs(carDelta) >= 1
            ? t('tp.car.addFor', { delta: `${carDelta > 0 ? '+' : '-'}${formatMoney(Math.abs(carDelta), { precision: 'whole', locale: lang })}` })
            : t('tp.car.add')}
        </Button>
      )}
    </div>
  ) : null;

  const chosenDay = stub?.state === 'on' ? stub.n : 1;
  const itinerary = (
    <div className="tpg-itin">
      <DayStrip stopDetails={stopDetails} tripStart={tripStart} chosen={chosenDay} onMap={!wide && canMap ? () => setMapOpen(true) : null}
        onDay={onOpenDay ? (d) => onOpenDay(d.n) : null} />
      {onPlanRest && (
        <Button variant="secondary" block className="tpg-rest" iconStart={<RouteIcon size={18} />} onClick={onPlanRest}>
          {t('pf.doors.rest')}
        </Button>
      )}
      {/* Judgement trips 2: the flights and the beds show once, in the
          route (the pass and each stay keep their Book doors); the
          Bookings row counts the rows of its own sheet. */}
      {carRow}
      {panels.itinerary || null}
      {/* T1171 (I14): the Pass moment, behind its flag; renders nothing when off. */}
      <PassMoment priced={priced?.grandTotal > 0} />
    </div>
  );

  // The Costs tab (K1, G15 phase 2): Paid so far against the estimate, the
  // lines and the costs added on the trip, Balances and Settle up. A plan
  // line opens what the cost card's row opened. "The estimate, line by line"
  // left the tab (owner, Reizen round 2 L4): Set a budget and Flight home are
  // rows of More, each in its own sheet (tripTool below).
  const costLineDoor = (k) => {
    const cf = priced?.cartaFlight || {};
    if (k === 'travel' && onChangeFlight && !flight?.driving && (cf.out?.airline || cf.back?.airline)) return () => onChangeFlight('out');
    if ((k === 'stay' || k === 'food') && onStyleSpend) return onStyleSpend;
    return null;
  };
  const costsTab = (
    <CostsTab costs={costs} priced={priced} head={n} per={per} onPer={setPer} planKey={planKey} title={title}
      tripStart={tripStart} tripEnd={tripEnd} stopDetails={stopDetails} lineDoor={costLineDoor}
      shareReq={shareReq} onShareOpened={() => setShareReq(0)}
      ask={costAsk} onAskTaken={onCostAskTaken} />
  );
  // Foto's (K1 trip overview phase 4): the trip's photos per day, any trip.
  const photosTab = (
    <TripPhotos planKey={planKey} stopDetails={stopDetails} tripStart={tripStart} todayN={stub?.state === 'on' ? stub.n : null} />
  );
  const body = tab === 'costs'
    ? costsTab
    : tab === 'notes' ? (panels.notes || null)
      : tab === 'photos' ? photosTab
        : itinerary;

  // On Costs the tab pins its own Add a cost; Plan your days waits on the Itinerary.
  // K1 Reizen round 2 (L8, owner 2026-12-11): Reisplan in the Reizen layer has
  // no bottom bar at all; Add a cost lives on the Kosten tab and the card,
  // planning a day starts from Add a stop and Plan your day (DaysPrompt).
  const dock = !wide && !inTrips && tab !== 'costs' && Boolean(onPlanDays);
  const lastRow = moreItems.find((it) => it?.key === 'over');
  // The approved order: Undo, Redo, Trip settings, Replan the route, Photo
  // credits, Start over. Judgement plan B3: every other row (all functions)
  // follows under a divider, at the picture's row size.
  const pictureRows = [
    ...moreItems.filter((it) => it && it.key !== 'over'),
    credit?.page && { key: 'credits', className: 'trip-credits-item', label: t('tp.more.credits'), sub: creditLine(credit) || t('tf.tp.commons'), Icon: HouseIcon.search, href: credit.page },
    lastRow && { ...lastRow, onClick: () => setOver(true) },
  ].filter(Boolean);
  const laterRows = [
    // The Costs tab's slim head has no room for the heart and the paper plane: the same two actions, as rows.
    (inTrips || (tab === 'costs' && !wide)) && save && { key: 'save', className: 'trip-save-item', label: save.label, Icon: HouseIcon.heartSolid, disabled: save.saving, onClick: save.onClick },
    (inTrips || (tab === 'costs' && !wide)) && onExport && { key: 'share', className: 'trip-share-item', label: t('tp.sh.title'), Icon: HouseIcon.sharePlane, onClick: () => onExport(shareRef) },
    // The guessed answers, one tap to check them (the trip settings); off the photo, which carries the name, the line and the stub only.
    guesses.length > 0 && onCheck && { key: 'check', className: 'tpg-check', label: t(guesses.length === 1 ? 'tp.bar.checkOne' : 'tp.bar.checkMany', { n: guesses.length }), sub: t('pf.abar.check'), Icon: HouseIcon.style, onClick: onCheck },
    onRename && { key: 'rename', className: 'trip-rename-item', label: t('tp.rename'), Icon: PencilIcon, onClick: () => setNaming(shownTripName(name, stopDetails, lang, nameOf)) },
    // On a phone the strip's map disc gave its room to the days, and from
    // 1024 px the price column has no map card (the picture): the map is a row here.
    (phone || (wide && !umber)) && canMap && { key: 'map', className: 'trip-map-item', label: t('saved.mapExpand'), Icon: HouseIcon.dockExplore, onClick: () => setMapOpen(true) },
    // Reizen round 2 (L4): the estimate's own controls left the Kosten tab: the budget and the way home, each a sheet.
    budgetCard && { key: 'budget', className: 'trip-budget-item', label: t(budgetCard.props?.budget?.eur > 0 ? 'tp.bud.edit' : 'tp.bud.set'), Icon: HouseIcon.coin, onClick: () => setTripTool('budget') },
    openJaw?.choice && openJaw.onPick && {
      key: 'jaw', className: 'trip-jaw-item', label: t('tp.jaw.title'), Icon: HouseIcon.wayFly, onClick: () => setTripTool('jaw'),
      sub: openJaw.choice.current === 'open' ? t('tp.jaw.open', { place: openJaw.names?.out || '' }) : t('tp.jaw.round', { place: openJaw.names?.in || '' }),
    },
    // K1 (G15 phase 2): once a trip, so in the menu, not on the bar (the comp).
    // Sharing by link (079) adds the link ledger's own sheet and needs no costs yet; it is absent until 079 answers.
    tab === 'costs' && ((costs.signedIn && costs.kind === 'phone' && costs.movePlan.send.length > 0)
      || (costs.links && (costs.kind === 'phone' || (costs.kind === 'link' && costs.ledger.info?.owner)))) && {
      key: 'share-costs', className: 'trip-share-costs-item', label: t('cst.share'), sub: t(costs.links ? 'cst.shareSub' : 'cst.withGroupSub'), Icon: HouseIcon.share, onClick: () => setShareReq((x) => x + 1),
    },
  ].filter(Boolean);
  const moreRows = [...pictureRows, ...laterRows.map((row, k) => (k === 0 && pictureRows.length ? { ...row, divider: true } : row))];
  const overItem = moreItems.find((it) => it?.key === 'over');
  return (
    <div className={`tpg tpg-reel is-${tab}${dock ? ' has-dock' : ''}${photos.length ? ' has-cover' : ''}${inTrips ? ' is-layer' : ''}`}>
      <header className={`tpg-hero${photos.length ? ' has-photo' : ''}${coverOn ? ' is-photo' : ''}`}>
        {photos.length > 0 && (
          <div className="tpg-photo" ref={photoRef}>
            <HeroImage url={photos[0].url} city={photos[0].city} className="tpg-photo-img" ratio={[3, 2]} maxWidth={1280} sizes="(max-width: 1023px) 100vw, 820px" eager />
          </div>
        )}
        <div className="tpg-top">
          {onPlanHome && (
            <IconButton tone="surface" className="tpg-disc ts-back" label={t('trip.sum.allTrips')} haptic="tick" onClick={onPlanHome}>
              <HouseIcon.back size={20} />
            </IconButton>
          )}
          <span className="tpg-top-sp" />
          {save && (
            <span className="tpg-save">
              {(savedWord || save.saving) && <span className="tpg-save-word" role="status">{save.saving ? t('trip.saving') : t('tp.save.saved')}</span>}
              <IconButton tone="surface" className={`tpg-disc ts-save${save.saved ? ' is-saved' : ''}`} pressed={save.saved}
                label={save.label} disabled={save.saving} haptic="confirm" onClick={save.onClick}>
                <HouseIcon.heartSolid size={18} />
              </IconButton>
            </span>
          )}
          {onExport && (
            <IconButton ref={shareRef} tone="surface" className="tpg-disc" label={t('tp.sh.title')} haptic="tick" onClick={() => onExport(shareRef)} data-testid="tpg-share">
              <HouseIcon.sharePlane size={20} />
            </IconButton>
          )}
          <MoreMenu items={moreRows} />
        </div>
        <div className="tpg-ov">
          {naming != null ? (
            <>
              <h1 className="sr-only">{title}</h1>
              <input
                className="tpg-name tpg-name-input"
                value={naming}
                autoFocus
                maxLength={80}
                onChange={(e) => setNaming(e.target.value)}
                onBlur={commitName}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); commitName(); }
                  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setNaming(null); }
                }}
                aria-label={t('trip.nameAria')}
              />
            </>
          ) : (
            <h1 className="pf-title tpg-name" tabIndex={-1}>{title}</h1>
          )}
          <Button variant="quiet" className="tpg-line" aria-haspopup="dialog" aria-label={`${headLine}. ${t('tp.change')}`} haptic="tick" onClick={() => setChanging(true)}>
            {/* The pencil stays glued to the last word, never alone on a row (judgement trips 2). */}
            {(() => {
              const cut = headLine.lastIndexOf(' ');
              return (
                <span className="tpg-line-full">
                  {cut > 0 ? `${headLine.slice(0, cut)} ` : ''}
                  <span className="tpg-line-end">{cut > 0 ? headLine.slice(cut + 1) : headLine}<PencilIcon size={14} aria-hidden="true" /></span>
                </span>
              );
            })()}
            {/* The Costs tab's slim head: the dates and the party; where from is on the other tabs' photo. */}
            <span className="tpg-line-short" aria-hidden="true">{[dates || t('pf.when.unsure'), inTrips ? placeNow : people].filter(Boolean).join(', ')}</span>
          </Button>
        </div>
        {stub && stub.state !== 'past' && (
          <p className={`tpg-stub is-${stub.state}`}>
            {stub.state === 'before' ? (
              <><b>{stub.n}</b><span>{t(stub.n === 1 ? 'tp.stub.day' : 'tp.stub.days')}</span></>
            ) : (
              <span className="tpg-stub-on">{t('tp.stub.on', { x: stub.n, n: stub.of })}</span>
            )}
          </p>
        )}
      </header>


      <div className="tpg-tabs" id={`${uid}-tabs`}>
        {inTrips ? (
          <TabStrip label={t('tp.tabsLabel')} tabs={switchTabs} value={tab} onChange={(id) => onTab?.(id)} panelId={`${uid}-panel`} className="tpg-strip" stripRef={tabStripRef} />
        ) : (
          <Segmented label={t('tp.tabsLabel')} options={tabs} value={tab} onChange={(id) => onTab?.(id)} block className="tpg-seg" />
        )}
      </div>

      <div className="tpg-body" ref={swipeBody}>
        <section className="tpg-main" id={`${uid}-panel`} role={inTrips ? 'tabpanel' : undefined} aria-label={(inTrips ? switchTabs.find((x) => x.id === tab) : tabs.find((x) => x.value === tab))?.label}>
          {/* What a change did to the total (the assumption bar's foot). */}
          {assume}
          {body}
          {footer}
        </section>
      </div>
      {wide && (
        <aside className="tpg-side" aria-label={t('tp.sideLabel')}>
          {umber ? costCard : priceCol}
          {umber && mapCard}
        </aside>
      )}

      {changing && (
        <ChangeTripSheet
          total={priced?.grandTotal}
          tripStart={tripStart}
          tripEnd={tripEnd}
          quoteDelta={quoteDelta}
          flightsBooked={Boolean(booked?.flights)}
          onDates={(a, b) => { markMine(); onDates?.(a, b); }}
          history={history}
          onClose={() => setChanging(false)}
          open={{
            people: onChip ? () => onChip('people', shareRef) : null,
            from: onChip && origin ? () => onChip('from', shareRef) : null,
            flights: onFlights,
            stay: onStyleSpend,
            places: () => go('itinerary'),
            settings: onSettings,
          }}
        />
      )}

      {mapOpen && createPortal(
        <RecordMapDialog title={title} onClose={() => setMapOpen(false)}>
          <div className="savedmap-full-map">{mapFull || map}</div>
          <div className="savedmap-full-bar">
            <span className="savedmap-full-title">{title}</span>
            <Button size="sm" iconStart={<ShrinkIcon size={16} />} onClick={() => setMapOpen(false)}>{t('saved.mapShrink')}</Button>
          </div>
        </RecordMapDialog>,
        document.body,
      )}

      {over && overItem && <StartOverSheet onStart={overItem.onClick} onClose={() => setOver(null)} />}

      {/* More's Set a budget (the same editor, open at once when there is none yet) and Flight home. */}
      {tripTool === 'budget' && budgetCard && (
        <SheetShell title={t('tp.bud.title')} onClose={() => setTripTool(null)} width={460} className="tpsh-sheet trip-tool-sheet" labelId="trip-budget-title">
          {React.cloneElement(budgetCard, { startEditing: true })}
        </SheetShell>
      )}
      {tripTool === 'jaw' && openJaw && (
        <SheetShell title={t('tp.jaw.title')} onClose={() => setTripTool(null)} width={460} className="tpsh-sheet trip-tool-sheet" labelId="trip-jaw-title">
          <OpenJawToggle jaw={openJaw} names={openJaw.names} div={per === 'person' ? n : 1} onPick={openJaw.onPick} />
        </SheetShell>
      )}

      {/* Plan your days pinned below 1024 px in the planner (not the Reizen
          layer), the trip's total inside the pill; the total is the engine's own, or nothing. */}
      {dock && (
        <div className="tpg-dock" data-testid="tpg-dock">
          <Pressable className="tpg-dock-go" data-foot="main" haptic="confirm" onClick={onPlanDays}>
            <span className="tpg-dock-t">
              <b>{t('trip.planYourDays')}</b>
              {total != null && (
                <small className="tpg-dock-fig"><Money value={total} /> {[t(n === 1 ? 'tp.dock.forOne' : 'tp.dock.for', { n: countWord(t, n) }), soFar].filter(Boolean).join(', ')}</small>
              )}
            </span>
            <span className="tpg-dock-disc" aria-hidden="true"><HouseIcon.arrow size={24} /></span>
          </Pressable>
        </div>
      )}
    </div>
  );
}
