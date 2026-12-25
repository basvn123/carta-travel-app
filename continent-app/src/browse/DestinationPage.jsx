import { bestMonthsFor, shownGuard } from '../lib/heatRisk.js';
import { localTownName } from '../lib/townNames.js';
import React from 'react';
import { ReportProblem } from '../components/ReportProblem.jsx';
import { knownFor } from '../lib/knownFor.js';
import { matchProfile, PROFILE_LABEL_KEYS } from './styles/spendBits.jsx';
import { safeUrl } from '../lib/format.js';
import { useDossier, destShareUrl } from '../lib/dossier.js';
import { activityLink } from '../lib/activityAffiliates.js';
import { packingList, packMonth } from '../lib/packing.js';
import { useStaysVersion } from '../lib/staysData.js';
import { seasonCurve } from '../lib/stayPrice.js';
import { fmtMonthRanges } from './ClimateStrip.jsx';
import { bedTier, shownCost } from '../lib/price/display.js';
import { useI18n } from '../i18n/index.jsx';
import { ScoreChip, HiddenGemTag } from '../components/RatingBadge.jsx';
import { CountryFlag } from '../components/CountryFlag.jsx';
import { HeroImage } from '../components/HeroImage.jsx';
import { classRankLine, countryTag, poiLabel, ratingWhy } from '../lib/rating.js';
import { fetchDestPois } from '../lib/appData.js';
import { visitLength } from '../lib/nearby.js';
import { countryName } from '../lib/countryName.js';
import { usePaywall, useResume } from '../hooks/usePaywall.jsx';
import { useFirstRun } from '../lib/firstRunContext.js';
import { MatchLine } from './WhyItMatches.jsx';
import { WhyPlace, PricesRefreshed } from './WhyChips.jsx';
import { DestPriceCard } from './DestPriceCard.jsx';
import { flightFiles } from '../lib/settings/ways.js';
import { RatingSheet } from './RatingSheet.jsx';
import { KeyFacts } from './KeyFacts.jsx';
import { Button, Money, MoneyUnit, PlaceTag } from '../components/ui/index.js';
import { sentences } from '../lib/journeys.js';
import { BedIcon, CompassIcon, RouteIcon } from '../components/Icons.jsx';
import { PlaneIcon } from '../components/TransportIcons.jsx';
import { FriendsWentHere } from '../components/FriendsWentHere.jsx';
import { tabFromHash, aroundCategories } from '../lib/destOverview.js';
import { featureHref, linkOpener } from '../lib/featureHref.js';
import {
  baseCity, photoMatcher, thumb500, NOT_A_VIEW, isArea, useDoPhotos,
} from './destParts.js';
import { DestOverview } from './DestOverview.jsx';
import { DestSee, DestAround } from './DestNearby.jsx';
import { DestWhen } from './DestWhen.jsx';
import { DestStay, DestGetting, DestPractical } from './DestPractical.jsx';
import { useSettings } from '../components/SettingsLine.jsx';
import { resolveWhen, whenMonth, xmFromSearch } from '../lib/when.js';
import { crowdFor, CROWD_TIER_KEYS } from '../lib/crowdMonth.js';
import { mobilityStat } from '../lib/mobility.js';
import { pickAirport, airportLine } from '../lib/airportPick.js';
import { useDayView } from '../hooks/useDayView.js';
import { homePoint, partyOf } from '../lib/travelWay.js';
import { destAnchor } from '../lib/origins.js';
import { isOn } from '../lib/flags.js';
import { planeRoute } from '../lib/price/planeWay.js';
import { homeFlightSetup } from './cartaFlight.js';
import { waysThere } from './placeWays.js';
import { PSection } from './PageTemplate.jsx';
import { FrameCard, PageTools, PlaceFrame } from './frame/PlaceFrame.jsx';
import { placeFacts } from '../lib/placeFrameFacts.js';
import { climateExtras } from '../lib/waterFacts.js';
import { DayTiles } from './styles/DayTiles.jsx';
import { openStyleSheet } from './styles/styleSheetStore.js';

/**
 * The place page (K1, Explore's final round; owner notes 90 to 100, comp v2).
 *
 * Renders from the dossier contract (public/dossier/{id}.json, built by
 * pipeline/dossier/build_dossier.py). The PDF export renders from the SAME
 * file (lib/destinationPdf.js): one contract, two renderers, zero drift.
 *
 * It stands in the shared page frame (frame/PlaceFrame.jsx): the photo to the
 * top, the pane with the arch, the name, one line about this place
 * (why_i18n), four facts, the tabs, the foot with the day price and the one
 * action. The day price opens the travel style sheet at this place. What
 * stands in the tabs is the page as it was (T912 to T1208), one part a tab:
 * Overview, What to see, Around, When to go, Where to stay, Getting there
 * (the price card: dates, party, ways, receipt, follow the price, one day
 * here) and Practical. A link or an address that names a part
 * (#dest=OPO&tab=when) opens its tab.
 *
 * A section, a row, a cell or a tab without data is not drawn: no "Not
 * available yet" and no "nothing within 20 km" lines on this page (the
 * owner, 2026-10-30).
 */

/** The address the app booted on (#dest=FCO&tab=nearby). The app's boot
 *  reader strips the hash before this page first renders, so the tab it
 *  named is read here, at module load, and honoured once. */
const BOOT_HASH = typeof window !== 'undefined' ? window.location.hash || '' : '';
let bootTabSpent = false;
function initialTab(id) {
  if (!id || typeof window === 'undefined') return null;
  return tabFromHash(window.location.hash, id)
    || (!bootTabSpent && tabFromHash(BOOT_HASH, id))
    || null;
}
/** The section an old tab id (an address, a caller) now opens at. */
const TAB_SECTION = { overview: 'pt-overview', nearby: 'pt-see', when: 'pt-when', practical: 'pt-practical' };

/**
 * Remembered folds (carta-design "Remembered state", T385): the folds a
 * traveller opened on a destination come back when they return to it in the
 * same session, never across sessions.
 */
const FOLD_STORE = 'carta.destFolds.v2';
function readFolds(id) {
  if (!id) return null;
  try {
    const all = JSON.parse(sessionStorage.getItem(FOLD_STORE) || '{}');
    return Array.isArray(all[id]) ? new Set(all[id]) : null;
  } catch { return null; }
}
function writeFolds(id, set) {
  if (!id) return;
  try {
    const all = JSON.parse(sessionStorage.getItem(FOLD_STORE) || '{}');
    all[id] = [...set];
    sessionStorage.setItem(FOLD_STORE, JSON.stringify(all));
  } catch { /* storage unavailable: the defaults still hold */ }
}

/** The page's photographs. The card's own picture leads, so the photo that
 *  flew out of the card is the one the page opens on. A caption that is the
 *  record's own name ("Rome (Fiumicino)") names the town, not its airport
 *  (T385). */
function pagePhotos(gallery, city, own) {
  const capOf = (cap) => (cap && baseCity(cap) === city ? city : (cap || ''));
  const rows = gallery?.length ? [...gallery] : (own?.url ? [own] : []);
  const at = own?.url ? rows.findIndex((g) => photoFile(g.url) === photoFile(own.url)) : -1;
  if (at > 0) rows.unshift(...rows.splice(at, 1));
  else if (at < 0 && own?.url) rows.unshift(own);
  return rows.map((g) => ({ ...g, caption: capOf(g.caption) || city }));
}
/** A picture's own file name, whatever its size and host path. */
function photoFile(url) {
  const last = String(url || '').split('?')[0].split('/').pop().replace(/^\d+px-/, '');
  try { return decodeURIComponent(last).toLowerCase(); } catch { return last.toLowerCase(); }
}

/** The Where to stay data (T534): beds, the measured month shape and the
 *  neighbourhood medians, or null when there is none of it. */
function destSleep(destination, d, version) {
  const beds = destination?.accommodation?.beds || null;
  const curve = version >= 0 ? seasonCurve(destination) : null;
  const hoods = d?.sleep?.neighbourhoods || destination?.accommodation?.neighbourhoods || null;
  return beds || curve || hoods?.length
    ? { beds, curve, neighbourhoods: hoods, q: destination?.accommodation?.q || null } : null;
}

// Only the reasons that tell one card from the next (end check): every
// card is "like this", so same kind and same style say nothing on their own.
const SIMILAR_WHY = ['cheaper', 'quieter'];

/** Places like this (d.similar): a card a place, its runtime day price looked
 *  up by id; two whole cards a row on a phone (the owner's standing rule). */
function Similar({ rows, data, indices, t, view, onSelect }) {
  const cards = (rows || []).filter((r) => r?.id && r.name).slice(0, 6);
  if (!cards.length) return null;
  return (
    <PSection id="pt-similar" title={t('destx.similar')}>
      <ul className="pt-similar">
        {cards.map((r) => {
          const rec = data?.destinations?.[r.id] || null;
          const cost = indices?.get?.(r.id) || null;
          const href = featureHref('dest', { id: r.id });
          const why = (r.why || []).filter((w) => SIMILAR_WHY.includes(w)).map((w) => t(`destx.why.${w}`));
          return (
            <li key={r.id} className="pt-sim">
              <a className="pt-sim-link" href={href} onClick={linkOpener(() => onSelect?.(r.id))}>
                <span className="pt-sim-photo">
                  <HeroImage url={rec?.image?.url || null} image={rec?.image} city={r.name} iso2={r.iso2 || rec?.iso2} maxWidth={500}
                    sizes="(max-width: 700px) 45vw, 240px" ratio={[4, 3]} />
                </span>
                <span className="pt-sim-name">{localTownName(r.id, r.name, t.lang)}</span>
              </a>
              <span className="pt-sim-meta">
                {(r.iso2 || rec?.iso2) && <CountryFlag country={r.iso2 || rec?.iso2} size={13} />}
                <span>{countryName(r.iso2 || rec?.iso2, r.country || rec?.country)}</span>
                {r.score != null && <ScoreChip rating={{ score: r.score }} size="sm" />}
              </span>
              {Number.isFinite(cost?.dayEur) && (
                <span className="pt-sim-price">
                  <MoneyUnit value={view.day(cost.dayEur)} unit={view.unit} unitClassName="pt-sim-unit" />
                </span>
              )}
              {why.length > 0 && <span className="pt-sim-why">{why.join(', ')}</span>}
            </li>
          );
        })}
      </ul>
    </PSection>
  );
}

export function DestinationPage({
  destination, data, choices, onOpenStyleSpend, onClose, onSelect,
  isFavorite, onToggleFavorite, onOpenFeature, onOpenItin,
  // The two doors into the planners (App.openTripForCountry / openDayForDest).
  onPlanTrip = null, onPlanDay = null,
  // What the back control names: the tab the page closes back to (T474).
  backLabel = '',
}) {
  const { t, lang } = useI18n();
  const paywall = usePaywall();
  // W1-L1: back from a pass bought at the PDF button, "Do it now" prints the page.
  const exportRef = React.useRef(null);
  useResume('export', () => exportRef.current?.());
  const frameRef = React.useRef(null);
  const scrollRef = React.useMemo(() => ({ get current() { return frameRef.current?.scroller?.current || null; } }), []);
  const [copied, setCopied] = React.useState(false);
  const [pdfBusy, setPdfBusy] = React.useState(false);
  const [ratingOpen, setRatingOpen] = React.useState(false);
  // One-line status for a failed PDF or a blocked clipboard (T405).
  const [notice, setNotice] = React.useState(null);
  const [open, setOpen] = React.useState(() => readFolds(destination?.id) || new Set());
  // A section to open once the page has drawn it: the tab an address named,
  // or a jump asked before the dossier answered.
  const [pendingJump, setPendingJump] = React.useState(() => {
    const tab = initialTab(destination?.id);
    return tab && tab !== 'overview' ? { id: TAB_SECTION[tab] } : null;
  });
  const firstRun = useFirstRun();
  const view = useDayView();   // T694: per person or the group's total
  const defaults = firstRun?.defaultDates || null;
  const datesOwn = !!(defaults && firstRun?.departDate
    && (firstRun.departDate !== defaults.start || (firstRun.returnDate && firstRun.returnDate !== defaults.end)));

  // T649: the traveller's when (exact, month or any), read once by lib/when.js.
  const settingsCtx = useSettings();
  const xm = xmFromSearch(typeof window === 'undefined' ? '' : window.location.search);
  const tripWhen = xm ? resolveWhen({ xm })
    : (settingsCtx?.when
      ?? resolveWhen({ ownDates: datesOwn, departDate: firstRun?.departDate, returnDate: firstRun?.returnDate }));
  const statMonth = whenMonth(tripWhen);
  // F-9: the one month this page reads for the match line and packing is the stats' month, not the departure date's.
  const tripMonth = statMonth;

  const dossier = useDossier(destination?.id);
  const staysVersion = useStaysVersion();
  // D7: a member search lands here with ?dm=<name>.
  const memberFocus = React.useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).get('dm') || null;
    } catch { return null; }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-reads ?dm= from the address bar, which is not React state, each time the page changes destination
  }, [destination?.id]);

  const isOpen = (id) => open.has(id);
  const toggle = (id) => setOpen((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  React.useEffect(() => {
    if (destination) bootTabSpent = true;
  }, [destination]);

  const destId = destination?.id ?? null;
  const lastId = React.useRef(destId);
  React.useEffect(() => {
    if (lastId.current === destId) return;
    lastId.current = destId;
    setCopied(false);
    setNotice(null);
    const tab = initialTab(destId);
    setPendingJump(tab && tab !== 'overview' ? { id: TAB_SECTION[tab] } : null);
    setOpen(readFolds(destId) || new Set());
  }, [destId]);

  React.useEffect(() => {
    writeFolds(destination?.id, open);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- writes on a fold change only
  }, [open]);

  /** A jump within the page: a caller, an address or a See all opens the tab
   *  that holds the section, or `anchor`. */
  const goTab = React.useCallback((next, anchor = null) => {
    setPendingJump({ id: anchor || TAB_SECTION[next] || null, n: Date.now() });
  }, []);

  // An open dropdown keeps its own Escape.
  const skipEscape = React.useCallback(
    () => !!document.querySelector('.destp .dropdown-menu'), []);

  // Why this place, in the reader's language: the pane's one line.
  const [why, setWhy] = React.useState('');
  const ownRating = destination?.rating || null;
  React.useEffect(() => {
    setWhy('');
    if (!destId) return undefined;
    let live = true;
    ratingWhy(destId, ownRating, lang).then((w) => { if (live) setWhy(w || ''); }).catch(() => {});
    return () => { live = false; };
  }, [destId, ownRating, lang]);

  // Photographs for the things to do.
  const doPhotos = useDoPhotos(destination?.id);
  // The POI labels (Must-see, Recommended, Worth a look) by name (T763),
  // and their one-line description (T1032: the sight card's line; Wikidata's
  // short description, English only, matched like the photographs).
  const [poiLabels, setPoiLabels] = React.useState(null);
  const [poiDesc, setPoiDesc] = React.useState(null);
  React.useEffect(() => {
    const id = destination?.id;
    setPoiLabels(null);
    setPoiDesc(null);
    if (!id) return undefined;
    let live = true;
    fetchDestPois(id).then((items) => {
      if (!live) return;
      const m = new Map();
      for (const p of items || []) {
        if (!p?.name) continue;
        const label = 'label' in p ? (p.label || null) : poiLabel(p);
        if (label && !m.has(p.name.toLowerCase())) m.set(p.name.toLowerCase(), label);
      }
      setPoiLabels(m);
      // photoMatcher matches any field by name; here the field is the line.
      const cap = (v) => (v ? v.charAt(0).toUpperCase() + v.slice(1) : v);
      setPoiDesc(() => photoMatcher((items || []).map((x) => ({ name: x.name, img: cap(x.desc) }))));
    });
    return () => { live = false; };
  }, [destination?.id]);

  const loading = dossier === undefined;
  const settled = !loading;

  // A queued jump runs once its section is on the page.
  React.useEffect(() => {
    if (!pendingJump?.id || !settled) return;
    setPendingJump(null);
    frameRef.current?.goTo(pendingJump.id);
  }, [pendingJump, settled]);

  if (!destination) return null;

  const city = baseCity(destination.city);
  // The page's title in the reader's language, as the card that opened it says; `city` stays the key.
  const shownCity = baseCity(localTownName(destination.id, destination.city, lang));
  const DEST_REPORT = { layer: 'dest', id: destination.id, cc: destination.iso2, name: city };
  const d = dossier || null;
  const kf = knownFor(destination);
  const month = tripMonth || packMonth(destination);
  const packs = packingList(destination, month);

  const intro = d?.intro;
  const verdict = (d?.verdict || destination.rating)
    ? { ...(d?.verdict || {}), ...(destination.rating || {}) }
    : null;
  const verdictClassRank = classRankLine(verdict, t);
  const sleep = destSleep(destination, d, staysVersion);
  const gettingRaw = d?.practical?.getting_there || null;
  const getting = destination.airports?.length && !gettingRaw?.airports
    ? { ...(gettingRaw || {}), airport: gettingRaw?.airport || destination.airports[0].iata, airports: destination.airports }
    : gettingRaw;
  const bookAhead = d?.practical?.book_ahead || [];
  const rhythm = d?.practical?.rhythm || null;
  const pairs = d?.practical?.pairs || [];
  const members = d?.members || null;
  const water = d?.water || null;
  const stayLen = visitLength(destination);
  const hlPhoto = photoMatcher([
    ...(d?.highlights || []).filter((h) => h.image?.url && !NOT_A_VIEW.test(h.image.url))
      .map((h) => ({ name: h.name, img: thumb500(h.image.url) })),
    ...(d?.gallery || []).filter((g) => g.caption && baseCity(g.caption) !== city && !NOT_A_VIEW.test(g.url))
      .map((g) => ({ name: g.caption, img: g.thumb || thumb500(g.url) })),
  ]);
  const highlights = [...(d?.highlights || [])]
    .sort((a, b) => (b.rank_score || 0) - (a.rank_score || 0))
    .map((h) => {
      const label = h.name ? poiLabels?.get(h.name.toLowerCase()) : null;
      const photo = h.image?.url ? null : hlPhoto(h.name);
      const desc = lang === 'en' && h.name ? poiDesc?.(h.name) : null;
      return { ...h, ...(label ? { label } : {}), ...(photo ? { photo } : {}), ...(desc ? { desc } : {}) };
    });
  const doItems = [...(d?.do || [])]
    .sort((a, b) => (b.evidence?.n_sources ?? -1) - (a.evidence?.n_sources ?? -1));
  const doRows = doItems.slice(0, 16).map((item, i) => {
    const poi = doPhotos(item.name);
    return { ...item, key: `${i}:${item.name}`, photo: hlPhoto(item.name) || (poi ? thumb500(poi) : null) };
  });
  const trips = d?.trips || [];
  const nearby = d?.nearby || {};
  const around = d?.around || null;
  const tips = d?.tips || [];
  const parking = d?.parking;
  const festivals = d?.festivals || [];
  const links = d?.practical?.links || {};
  const routeRows = d?.routes || {};
  const shortIntro = intro?.short || intro?.lead || kf || '';
  const guideUrl = safeUrl(intro?.grounding?.[0]?.url || destination.guide?.url);
  const isUnesco = (destination.designations || []).some((g) => g.kind === 'unesco_whc');
  const monthList = (ms) => fmtMonthRanges(ms, t);
  const countryLabel = countryName(destination.iso2, destination.country);
  const fmtScore = (n) => {
    try { return new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n); } catch { return Number(n).toFixed(1); }
  };
  const n1 = (v) => Number(v).toLocaleString(lang, { maximumFractionDigits: 1 });

  // Getting there from the traveller's home, by the app's own travel models.
  const homeChoices = settingsCtx
    ? { drive_home: settingsCtx.fromPlace, origin: settingsCtx.origin }
    : { drive_home: firstRun?.choices?.drive_home, origin: firstRun?.choices?.origin };
  const partyChoices = settingsCtx
    ? { group_size: settingsCtx.party, children: settingsCtx.children, babies: settingsCtx.babies }
    : firstRun?.choices;
  const request = settingsCtx?.priceRequest || firstRun?.priceRequest || null;
  const fl = homeFlightSetup(firstRun);
  const ways = settled ? waysThere({
    dest: destination,
    anchor: destAnchor(destination),
    allDests: data?.destinations || null,
    chosen: request?.transport || null,
    home: homePoint(homeChoices, data),
    party: partyOf(partyChoices),
    // fixes-r1 E3: every home airport file, as the Explore card prices.
    flights: flightFiles(data).length ? flightFiles(data) : fl.file,
    request,
    bagKey: request?.baggage || fl.bagKey,
  }) : null;

  // The facts row (the owner's spec): best time, crowds, the hours of
  // sights, getting around, the airport. A missing fact is left out.
  const aroundStat = mobilityStat(destination, t, lang);
  const airportPick = pickAirport(getting, { priced: isOn('E4') ? ways?.rows.find((w) => w.mode === 'plane')?.iata || planeRoute(destination, data?.destinations)?.airport || null : null });
  const airportIata = airportPick?.iata || null;
  const airportText = airportPick?.minutes != null && (airportPick.road || airportPick.mode)
    ? airportLine(airportPick, t, '') : null;
  const crowd = crowdFor(destination.crowding, tripWhen);
  const crowdText = !crowd ? null
    : crowd.kind === 'tier' ? t(CROWD_TIER_KEYS[crowd.tier])
    : crowd.kind === 'pattern' ? t('dest.crowdPattern', { quiet: monthList(crowd.quiet), busy: monthList(crowd.busy) })
    : t('dest.crowdFlat', { label: t(CROWD_TIER_KEYS[crowd.tier]) });
  const visitH = Number(d?.place?.visit_h ?? intro?.facts?.visit_h);
  // D20: a family or a heat avoider is not sent to a heat or fire month.
  const heatGuard = shownGuard({ children: settingsCtx?.children, babies: settingsCtx?.babies, avoid: settingsCtx?.avoid });
  // F-6: the dossier's best months pass the same heat guard as the shipped ones.
  // E5: with the place itself the month score answers and the dossier's list is not read.
  const bestMonths = bestMonthsFor({ ...destination.climate, best: d?.when?.best?.length ? d.when.best : destination.climate?.best }, heatGuard, destination).best;
  const keyFacts = [
    bestMonths?.length > 0 && { key: 'best', label: t('dest.keyBest'), value: monthList(bestMonths) },
    crowdText && { key: 'crowds', label: t('dest.keyCrowds'), value: crowdText },
    Number.isFinite(visitH) && visitH > 0 && { key: 'sights', label: t('destx.fact.sights'), value: t('destx.fact.sightsValue', { n: n1(Math.round(visitH)) }) },
    aroundStat?.value ? { key: 'around', label: t('dest.keyAround'), value: aroundStat.value }
      // No mobility record: the dossier's car rule still answers (end check).
      : getting?.car_needed === false && { key: 'around', label: t('dest.keyAround'), value: t('filter.noCar') },
    airportPick && { key: 'airport', label: t('destx.fact.fly'), value: airportPick.iata },
  ].filter(Boolean);

  const share = async () => {
    const url = destShareUrl(destination.id);
    try {
      if (navigator.share) { await navigator.share({ title: city, url }); return; }
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice({ key: 'dest.shareBlocked', url });
    }
  };

  // The PDF still prints the day at the traveller's Lifestyle and its basis.
  const costRow = firstRun?.indices?.get?.(destination.id) || null;
  const profileKey = matchProfile(choices?.lifestyle || {});
  const lifestyleLine = t('cost.atLifestyle', {
    profile: profileKey ? t(PROFILE_LABEL_KEYS[profileKey]) : t('lifestyle.custom'),
    stay: t(`stay.${bedTier(costRow, costRow?.stayTier || choices?.stay_tier || 'home')}`).toLowerCase(),
  });
  const exportPdf = async () => {
    if (pdfBusy || !d) return;
    if (!paywall.require('export')) return;
    setNotice(null);
    setPdfBusy(true);
    try {
      const { downloadDestinationPdf } = await import('../lib/destinationPdf.js');
      await downloadDestinationPdf({
        dossier: { ...d, highlights, sleep: sleep || d.sleep }, destination, cost: costRow, t, lang,
        lifestyleLabel: lifestyleLine,
        stayDays: stayLen?.n || null,
        heatGuard,
      });
    } catch (e) {
      console.error('pdf export failed', e);
      setNotice({ key: 'dest.pdfFailed' });
    } finally {
      setPdfBusy(false);
    }
  };

  // Day trips: the dossier's trips, then the places it pairs with that are
  // not already among them, never the place itself.
  const tripRows = (() => {
    const seen = new Set(trips.map((tr) => tr.id));
    const paired = pairs.filter((pr) => pr.id && !seen.has(pr.id)).map((pr) => ({
      kind: 'destination', id: pr.id, name: pr.name, dist_km: pr.km,
      rating: pr.score != null ? { score: pr.score } : null,
    }));
    return [...trips, ...paired].filter((tr) => tr.id !== destination.id)
      .map((tr, i) => ({ ...tr, key: `${i}:${tr.id}` }));
  })();
  const cats = aroundCategories({ around, nearby, routes: routeRows, trips: tripRows });
  const hasRoutes = (routeRows.hiking?.length || 0) + (routeRows.cycling?.length || 0) > 0
    || !!routeRows.node_network?.km;

  // T1027: each link rides on its Practical card, tours on the sights to
  // book and flights on the airport.
  const tours = [
    links.getyourguide && { key: 'gyg', href: activityLink(links.getyourguide, 'dest-book'), label: t('pc.ticketsOn', { provider: 'GetYourGuide' }) },
    links.viator && { key: 'via', href: activityLink(links.viator, 'dest-book'), label: 'Viator' },
  ].filter(Boolean);
  const flightLinks = [
    links.flights_google && { key: 'gf', href: links.flights_google, label: t('dest.linkGflights') },
    links.skyscanner && { key: 'sky', href: links.skyscanner, label: t('dest.linkSkyscanner') },
  ].filter(Boolean);
  // The card's photograph: the first sight to book that has one, else the
  // first highlight's (the same matcher and filter as the highlights).
  const bookPhoto = bookAhead.map(hlPhoto).find(Boolean)
    || highlights.map((h) => (h.image?.url && !NOT_A_VIEW.test(h.image.url) ? thumb500(h.image.url) : h.photo)).find(Boolean)
    || null;

  const priceCard = settled ? (
    <DestPriceCard
      dest={destination}
      city={city}
      onOpenStyleSpend={onOpenStyleSpend}
      onPlanDay={onPlanDay}
      doItems={doItems}
      ways={ways}
      saved={!!isFavorite}
      onSave={onToggleFavorite || null}
    />
  ) : null;

  // The page's one reading of the dossier, handed to every section.
  // The intro as its first sentence and the rest (T1024), English only (T446).
  const [leadFirst, ...leadRest] = shortIntro && lang === 'en' ? sentences(shortIntro) : [];
  // The standing as small tags (T1024): the strongest first.
  const tags = [
    verdict?.hidden_gem && <li key="gem"><HiddenGemTag /></li>,
    verdictClassRank && <PlaceTag key="class">{verdictClassRank}</PlaceTag>,
    countryTag(verdict) === 'top'
      ? <PlaceTag key="country">{t('card.topOf', { country: countryLabel })}</PlaceTag>
      : countryTag(verdict)
        ? <PlaceTag key="country">{t('card.rankIn', { n: verdict.country_rank, country: countryLabel })}</PlaceTag>
        : null,
    isUnesco && (
      <PlaceTag key="unesco" tone="unesco"
        title={(destination.designations || []).find((g) => g.kind === 'unesco_whc')?.name || ''}>
        {t('dest.unesco')}
      </PlaceTag>
    ),
  ].filter(Boolean);

  const photos = pagePhotos(d?.gallery, city, destination.image);

  const p = {
    t, lang, city, destination, data, d, lat: destination.city_lat ?? destination.lat,
    lon: destination.city_lon ?? destination.lon, scrollRef, view,
    highlights, doRows, monthList, fmtScore,
    cats,
    area: isArea(d), hasRoutes, members, memberFocus,
    monthPick: statMonth, water, festivals, heatGuard,
    getting, rhythm, bookAhead, verdict, tips, packs, month, parking, tours, flightLinks, bookPhoto,
    isOpen, toggle, onOpenStyleSpend, onOpenFeature, onSelect, onOpenItin, goTab,
    ways, aroundStat, airportText, airportIata, guideUrl,
    carDayEur: getting?.car_needed ? getting.rental_eur_day ?? null : null,
  };

  // T1026: the trip card carries the ways there wherever a day prices; the
  // section stays only for a place without one.
  const waysInCard = costRow?.dayEur != null;

  const facts = placeFacts({
    carFree: /^car[- ]free\b/i.test(getting?.why || ''),
    isVillage: destination.place?.class === 'village',
    elevM: climateExtras(destination.climate).elevM,
    visitH,
    normals: d?.when?.normals || destination.climate?.normals || null,
    best: bestMonths,
    bestText: bestMonths?.length ? monthList(bestMonths) : '',
    walkKm: d?.walk?.km ?? null,
    hiking: routeRows.hiking || null,
    crowdTier: crowd?.kind === 'tier' ? crowdText : '',
    noCar: getting?.car_needed === false,
  }, t, lang);

  // A town with no home and no hotel price shows its private room, by name (D10).
  const shown = shownCost(costRow);
  const dayEur = shown?.dayEur;
  // "Not yet" stands alone: "Not yet a day" says nothing.
  const unitOf = (unit) => (!Number.isFinite(dayEur) ? '' : shown?.standIn ? t('price.basisRoom', { basis: unit }) : unit);
  const price = {
    value: Number.isFinite(dayEur) ? <Money value={view.day(dayEur)} /> : t('money.onRequest'),
    label: t('destx.dayCosts'),
    onClick: () => openStyleSheet({ dest: destination.id }),
  };
  const plan = onPlanTrip ? { label: t('xp.plan'), onClick: onPlanTrip } : null;
  const tile = (extra) => (costRow ? <DayTiles id={destination.id} cost={costRow} {...extra} /> : null);

  const has = {
    see: highlights.length > 0 || doRows.length > 0 || (d?.walk?.stops || []).filter((x) => x?.name).length >= 2,
    around: cats.some((c) => c.count > 0) || members?.length > 0,
    when: Boolean(destination.climate || destination.crowding || festivals.length || water || destination.season || sleep),
    getting: waysInCard || ways?.rows?.length > 0,
  };
  const tabs = !settled ? [] : [
    {
      key: 'overview',
      ids: ['pt-overview', 'pt-good', 'pt-eat', 'pt-why', 'pt-similar', 'dsk-sec-facts'],
      node: (
        <>
          {tags.length > 0 && <ul className="xp-tags">{tags}</ul>}
          {/* T765: the match, never merged into the Score. */}
          <MatchLine place={destination} month={tripMonth} />
          {tile()}
          {/* The intro is written in English; in another language the page
              shows nothing rather than an English paragraph (T446). */}
          {leadFirst && (
            <div className="pt-lead">
              <p className="pt-lead-first">{leadFirst}</p>
              {leadRest.length > 0 && <p className="pt-lead-rest">{leadRest.join(' ')}</p>}
            </div>
          )}
          <KeyFacts cells={keyFacts} className="pt-facts" />
          {/* T1208 (G9): why this place, with evidence and confidence in words. */}
          <WhyPlace destination={destination} />
          <DestOverview p={p} />
          {/* Friends here (T466, T929): where the decision is made. */}
          <FriendsWentHere destId={destination.id} destinations={data?.destinations} />
          <Similar rows={d?.similar} data={data} indices={firstRun?.indices} t={t} view={view} onSelect={onSelect} />
          <PageTools onPdf={d ? exportPdf : null} pdfBusy={pdfBusy} report={DEST_REPORT} />
        </>
      ),
    },
    { key: 'see', ids: ['pt-see'], solo: true, node: has.see && <DestSee p={p} /> },
    { key: 'around', ids: ['pt-around', 'pt-trips-rail'], node: has.around && <DestAround p={p} /> },
    { key: 'when', ids: ['pt-when'], solo: true, node: has.when && <DestWhen p={p} /> },
    { key: 'stay', ids: ['pt-stay'], solo: true, node: city && <DestStay p={p} /> },
    {
      key: 'getting',
      ids: ['pt-getting', 'pt-cost'],
      node: has.getting && (waysInCard ? (
        <section id="pt-cost" className="pt-inlinecost" aria-labelledby="pt-cost-h">
          <h2 className="sr-only" id="pt-cost-h">{t('destx.dayCosts')}</h2>
          {priceCard}
          <PricesRefreshed record={destination} />
        </section>
      ) : <DestGetting p={p} />),
    },
    { key: 'practical', ids: ['pt-practical'], solo: true, node: <DestPractical p={p} /> },
  ].map((x) => ({ ...x, label: t(`xp.tab.${x.key}`) }));

  return (
    <PlaceFrame
      frameRef={frameRef}
      className="destp destp-v5"
      subject={{ kind: 'place', id: destination.id, name: shownCity, photo: destination.image?.url || d?.gallery?.[0]?.url || '', cc: destination.iso2 }}
      photos={photos}
      photoFallback={{ city, iso2: destination.iso2 }}
      claimKey={destination.id}
      resetKey={destination.id}
      name={shownCity}
      iso2={destination.iso2}
      where={countryLabel}
      line={why}
      facts={settled ? facts : []}
      rating={verdict?.score != null ? verdict : null}
      onWhy={() => setRatingOpen(true)}
      tabs={tabs}
      loading={!settled}
      foot={{ price: { ...price, unit: unitOf(view.total ? view.unit : t('cost.perDay')) }, go: plan }}
      aside={<FrameCard price={{ ...price, unit: unitOf(view.unit) }} go={plan}>{tile({ compact: true })}</FrameCard>}
      onBack={onClose}
      backLabel={backLabel || t('detail.backToList')}
      skipEscapeWhen={skipEscape}
      fav={isFavorite}
      onFav={onToggleFavorite || null}
      onShare={share}
      shareLabel={t('dest.share')}
      copied={copied}
      copiedLabel={t('dest.linkCopied')}
    >
      {ratingOpen && (
        <RatingSheet rating={verdict} destination={destination} city={city} country={countryLabel}
          fmtScore={fmtScore} onClose={() => setRatingOpen(false)} />
      )}

      {notice && (
        <p className="destp-notice" role="status">
          {t(notice.key)}
          {notice.url && <> <span className="destp-notice-url">{notice.url}</span></>}
          <Button variant="quiet" size="sm" className="destp-notice-x" onClick={() => setNotice(null)}>{t('dest.noticeDismiss')}</Button>
        </p>
      )}
    </PlaceFrame>
  );
}
