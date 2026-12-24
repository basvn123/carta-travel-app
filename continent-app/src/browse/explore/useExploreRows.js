import React from 'react';
import { useSettings } from '../../components/SettingsLine.jsx';
import { resolveWhen } from '../../lib/when.js';
import { partyOf } from '../../lib/party.js';
import { homePoint } from '../../lib/travelWay.js';
import { wayRowsFor, wayKey, flightFiles, waysReady, wayRowsPending, warmWays } from '../../lib/settings/ways.js';
import { makeLabels, matchGuided, monthOk, guidedComparator } from '../../lib/guidedSearch.js';
import { monthOrder } from '../../lib/monthScore.js';
import { isOn } from '../../lib/flags.js';
import { bandAtLeast, minVerdict } from '../../lib/rating.js';
import { fit } from '../../lib/match.js';
import { sortByPrice } from '../../lib/settings/prices.js';
import { spanOf, viewFactor } from '../../lib/price/display.js';
import { EXTRA_SORTS, rankVibe, sortExtra } from '../filters/filterModel.js';
import { applyFilters } from '../filters/kindFilters.js';
import { ownVerdicts } from './useExploreChips.js';

// The sort keys the catalogue orders by price (hooks/useExploreCatalog.js).
const PRICE_SORTS = new Set(['cost', 'stay', 'food']);

/** Best match orders by a question or a pick, not by the Score alone. */
export const isMatched = (xf) => !!(xf.vibe || xf.near || rankVibe(xf.picks));

/**
 * Explore's places with their way there, narrowed and in order (K1, the final
 * round). The filter pane's own state goes through lane G's engine
 * (applyFilters); what the pane does not draw (a typed feel, an area, near a
 * place, a rating band an old link names) is held here.
 */
export function useExploreRows({
  availableCountries, catAllRows, catRows, data, dstate, dxf, guided, lang, saved, sortKey, t,
  taste = null, matchMonth = null, travelMonth, xf,
}) {
  // How the traveller gets there (T518, T582): under the settings line's
  // way, each place carries `cost.way`, { mode, perPerson, airline?, hours? }:
  // the cheapest return flight a seat in the travel month from the home
  // airport's sweep (data.flights), or a train, coach or car journey from
  // the traveller's From point (lib/travelWay.js), or with any way the
  // cheapest of them. The party splits it (children, babies on a lap, T579).
  // G12 (D10): the flight follows the Settings When (lib/price/flight.js:
  // checked pairs of the trip length, else the route's typical fare,
  // flagged), from every home airport file the app holds. No setting
  // removes a row: a way with no figure is kept as notKnown.
  const settingsLine = useSettings();
  const files = React.useMemo(() => flightFiles(data), [data]);
  // T649: the month the quiet flag judges, from the one helper: the month an
  // old link names, else the traveller's own when.
  const quietWhen = React.useMemo(
    () => (dxf.month ? resolveWhen({ xm: dxf.month }) : (settingsLine?.when || null)),
    [dxf.month, settingsLine?.when],
  );
  // T663 (V7): the flight follows the bed's date mode, from the one request.
  const request = settingsLine?.priceRequest || null;
  const wayMode = settingsLine?.transportMode || 'any';
  const party = React.useMemo(
    () => partyOf({ group_size: settingsLine?.party, children: settingsLine?.children, babies: settingsLine?.babies }),
    [settingsLine?.party, settingsLine?.children, settingsLine?.babies],
  );
  const home = React.useMemo(
    () => homePoint({ drive_home: settingsLine?.fromPlace, origin: settingsLine?.origin }, data),
    [settingsLine?.fromPlace, settingsLine?.origin, data],
  );
  // G12: memoised on the part of the request a way depends on (wayKey), so
  // a price view or span change reprices nothing here; the figure itself is
  // lib/settings priceFigure at render.
  const wKey = wayKey(request, wayMode, home, party);
  // G12, D10 (round 7): ways not yet kept for these inputs (App warms them
  // ahead of a re-price, but not for inputs Explore holds while the start
  // town is still unknown) are worked out in slices here; until then every
  // row shows its way as not known yet, never a guessed figure.
  const [waysTick, setWaysTick] = React.useState(0);
  const wayRows = React.useMemo(() => {
    if (!data?.destinations) return null;
    const args = { rows: catAllRows, destinations: data.destinations, files, request, mode: wayMode, home, party };
    if (!waysReady(args)) return { pending: true, map: wayRowsPending(args) };
    return { pending: false, map: wayRowsFor(args) };
    // `request` is read through wKey: only a change that moves a way reprices.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catAllRows, files, wKey, data, waysTick]);
  const waysPending = !!wayRows?.pending;
  React.useEffect(() => {
    if (!waysPending || !data?.destinations) return undefined;
    const ctl = new AbortController();
    warmWays({ destinations: data.destinations, files, request, mode: wayMode, home, party, signal: ctl.signal })
      .then((done) => { if (done && !ctl.signal.aborted) React.startTransition(() => setWaysTick((n) => n + 1)); });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waysPending, wKey, data, files]);
  const withWay = React.useCallback(
    (list) => (wayRows ? list.map((p) => (wayRows.map.has(p.id) ? wayRows.map.get(p.id) : p)) : list),
    [wayRows],
  );
  const allRows = React.useMemo(() => withWay(catAllRows), [catAllRows, withWay]);
  const rows = React.useMemo(() => withWay(catRows), [catRows, withWay]);

  // The guided search's context (T442): the place a "near" facet names, and
  // the one way each facet is named.
  const nearRow = React.useMemo(
    () => (xf.near ? allRows.find((p) => p.id === xf.near) || null : null),
    [xf.near, allRows],
  );
  const gctx = React.useMemo(() => ({ guided, nearRow }), [guided, nearRow]);
  const gLabels = React.useMemo(
    () => makeLabels({ t, lang, guided, countries: availableCountries }),
    [t, lang, guided, availableCountries],
  );

  // Who travels, for the month: children and "avoid heat" move the good months (E5).
  const who = React.useMemo(
    () => ({ avoid: settingsLine?.avoid || [], children: settingsLine?.children || 0, babies: settingsLine?.babies || 0 }),
    [settingsLine?.avoid, settingsLine?.children, settingsLine?.babies],
  );

  // What the pane does not draw. The same array comes back when none of it is
  // on, so the filter's index (kept on the array) is built once.
  const base = React.useMemo(() => {
    const bands = ownVerdicts(dxf.verdicts);
    const asked = !!(dxf.vibe || dxf.area || dxf.near || dxf.nb.length);
    if (!asked && !bands.length && !dxf.month) return rows;
    const inMonth = monthOk(dxf.month, who);
    return rows.filter((p) => (!bands.length || bandAtLeast(p.rating, minVerdict(bands)))
      && (!dxf.month || inMonth(p))
      && (!asked || matchGuided(p, dxf, gctx)));
  }, [rows, dxf, gctx, who]);

  // G-13: "avoid heat" counts in the match here as it does in the trip finder.
  const avoidHeat = isOn('E5') && who.avoid.includes('heat');
  const fitOf = React.useMemo(
    () => (taste ? (p) => fit(taste, p.taste, matchMonth, { avoidHeat, place: p }) : null), [taste, matchMonth, avoidHeat]);
  const countries = React.useMemo(() => {
    const n = new Map();
    for (const p of allRows) n.set(p.iso2, (n.get(p.iso2) || 0) + 1);
    return [...n].map(([cc, k]) => ({ cc, n: k }));
  }, [allRows]);
  const factor = viewFactor(request) || 1;
  const aTrip = spanOf(request) === 'trip';
  const ctx = React.useMemo(
    () => ({ guided, when: quietWhen, month: travelMonth, saved, fitOf, countries, factor, aTrip }),
    [guided, quietWhen, travelMonth, saved, fitOf, countries, factor, aTrip]);
  const kept = React.useMemo(() => applyFilters(base, 'places', dstate, ctx), [base, dstate, ctx]);

  // A guided question ranks its answer: nearest first around a place, the
  // strongest vibe first otherwise, while the reader keeps the default sort.
  const priceModel = settingsLine?.model || null;
  const list = React.useMemo(() => {
    // G12, D10: under "the whole trip" the price sort follows the figure
    // the cards show (stay plus the way there), and a trip figure that is
    // the stay alone sorts after every complete one (priceSortValue). The
    // catalogue's day order stays the tie-break (a stable sort).
    if (PRICE_SORTS.has(sortKey) && priceModel?.priceSpan === 'trip') return sortByPrice(kept, priceModel);
    // G12 map view round 2: price high to low follows the same rule.
    if (sortKey === 'costDesc' && priceModel?.priceSpan === 'trip') return sortByPrice(kept, priceModel, { desc: true });
    if (EXTRA_SORTS.includes(sortKey)) return sortExtra(kept, sortKey, { home });
    if (sortKey && sortKey !== 'beauty') return kept;
    // (T444: under a guided question "beauty" reads "Best match"; picking
    // "Rating" sets "rating", which the catalogue sorts by rating.)
    // A pick with a vibe behind it (Hiking bases, Islands) orders its list
    // the way the same typed word does, strongest first.
    const rank = !dxf.vibe && !dxf.near ? rankVibe(dxf.picks) : null;
    const cmp = guidedComparator(rank ? { ...dxf, vibe: rank } : dxf, gctx) || monthOrder(dxf.month, who);
    return cmp ? [...kept].sort(cmp) : kept;
  }, [kept, dxf, gctx, sortKey, home, priceModel, who]);

  return { settingsLine, allRows, base, list, nearRow, gLabels, home, ctx };
}
