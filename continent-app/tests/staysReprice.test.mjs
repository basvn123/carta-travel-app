// D10 (2026-12-25): the stays file of a country arrives a few seconds after the
// catalogue and changes its beds. The trip page's bed row reads those beds, and
// every figure kept between renders follows the stays version, or it stays on
// the old price until the catalogue object is replaced.
// Run: npm test (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { stopBeds } from '../src/browse/stopBeds.js';
import { bedFromPerPerson } from '../src/lib/stayPrice.js';
import { setStayRecords } from '../src/lib/staysData.js';
import { styleDayParts, usualDayEur } from '../src/lib/price/styleDay.js';
import { choicesFromStyle, styleFromTemplate } from '../src/lib/travelStyles.js';

const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), 'utf8');

test('the bed row of a trip: the newer bed file, the dossier only for a stop outside the catalogue', () => {
  const dossier = { sleep: { beds: { hotel3: 328 } } };
  const dest = { id: 'x', iso2: 'FR', accommodation: { beds: { hotel3: 328 }, q: 'measured', captured: '2026-10-01', supply: {} } };
  setStayRecords({});
  assert.equal(bedFromPerPerson(stopBeds(dest, dossier)), 164);
  setStayRecords({ x: { beds: { hotel3: 146 }, q: 'measured', captured: '2026-10-29', src: {}, supply: {} } });
  assert.equal(bedFromPerPerson(stopBeds(dest, dossier)), 73);
  assert.equal(bedFromPerPerson(stopBeds(undefined, dossier)), 164);
  assert.equal(stopBeds({ id: 'y', iso2: 'FR' }, dossier), null, 'a known place without beds shows none, not the old copy');
  assert.equal(stopBeds(null, null), null);
  setStayRecords({});
});

const DATA = new URL('../public/app_data.json', import.meta.url);
const skip = existsSync(DATA) ? false : 'public/app_data.json is not on this machine';

test('a style figure follows the bed file on the same catalogue, and comes back with it', { skip }, async () => {
  const all = JSON.parse(readFileSync(DATA, 'utf8')).destinations;
  // Places with their own 3-star price and food, few enough to be quick.
  const some = Object.fromEntries(Object.entries(all)
    .filter(([, d]) => d.accommodation?.beds?.hotel3 > 0 && d.costs?.meal_mid_eur > 0).slice(0, 40));
  assert.ok(Object.keys(some).length > 10);
  const style = { ...styleFromTemplate('couple'), stay: 'hotel3' };
  setStayRecords({});
  const before = styleDayParts(style, some);
  setStayRecords(Object.fromEntries(Object.keys(some).map((id) => [id, {
    beds: { hotel3: 40 }, q: 'measured', captured: '2099-01-01', src: {}, supply: {},
  }])));
  const after = styleDayParts(style, some);
  assert.ok(before.bed > 0);
  assert.equal(after.bed, 20, 'half a 40 euro room');
  assert.notEqual(after.bed, before.bed);
  assert.equal(await usualDayEur(choicesFromStyle(style), some), after.total);
  setStayRecords({});
  assert.deepEqual(styleDayParts(style, some), before);
});

// Each figure kept in a memo or an effect, and what its list must hold.
const KEPT = [
  ['browse/TripPage.jsx', /view\.request, staysVersion\]/],
  ['planner/finder/DoorScreens.jsx', /input\?\.lifestyle, staysVersion\]/],
  ['browse/home/HomeG14.jsx', /destinations, staysVersion\]/],
  ['hooks/useBaseDay.js', /!!mapped, staysVersion\]/],
  ['hooks/usePlaceExits.js', /reqKey, staysVersion\]/],
  ['browse/styles/sheet/placeDay.js', /model, staysVersion\]/],
  ['browse/settings/WayPricesSteps.jsx', /s\?\.babies, staysVersion\]/],
  ['browse/styles/StaySpendFields.jsx', /fixed, staysVersion\]/],
  ['browse/styles/styleBits.jsx', /destinations, staysVersion\]/],
  ['browse/styles/StyleSteps.jsx', /destinations, staysVersion\]/],
  ['components/price/PriceSheet.jsx', /key, destinations, staysVersion\][\s\S]*tier, staysVersion\]/],
  ['together/circle/GroupStylePage.jsx', /destinations, staysVersion\]/],
  ['together/GroupTrips.jsx', /choices, staysVersion\]/],
  ['hooks/useDestinationSearch.js', /priceIn\.staysVersion\]/],
  ['planner/DayPlannerTab.jsx', /tripState, data, staysVersion\]/],
  ['components/admin/PriceProvenance.jsx', /destinations, staysVersion\]/],
  ['planner/flow/TripStyleCard.jsx', /destinations, staysVersion\]/],
  ['planner/trip/costs/useTripQuote.js', /countryInsights, staysVersion\]/],
  ['auth/SavedTripsPanel.jsx', /lifestyle, staysVersion\]/],
];
test('every kept figure that prices a bed follows the stays version', () => {
  for (const [rel, list] of KEPT) {
    const s = src(rel);
    assert.match(s, /const staysVersion = useStaysVersion\(\);/, rel);
    assert.match(s, list, rel);
  }
});

// These two get App's re-priced map, a new object once per publish. The version
// beside it would price the same places twice.
test('the group pricer and a stop in the day plan follow the map App re-prices', () => {
  assert.match(src('together/circle/useGroupPricer.js'), /\[style, head, start, end, destinations, fallback\]/);
  assert.match(src('planner/DayPlannerTab.jsx'), /\[priceRequest, costs, destinations\]/);
});
