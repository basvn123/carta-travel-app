// T1114 (ROADMAP D10, owner decision 2 of 2026-11-05): the thin-bed and
// not-yet-measured notes come from ONE rule (lib/price/notes.js) and ONE
// component (components/PriceNotes.jsx) on the trip page, the Plan receipt,
// the Ask card and the Explore card, as on the destination price card.
// Run: npm test (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent', optimizeDeps: { noDiscovery: true } });
test.after(() => vite.close());

const FX = JSON.parse(readFileSync(new URL('./fixtures/price/destinations.json', import.meta.url), 'utf8'));
const ALL = FX.destinations;
const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

async function load() {
  const [{ default: React }, server, i18n, notes, stays, engine] = await Promise.all([
    import('react'), import('react-dom/server'),
    vite.ssrLoadModule('/src/i18n/index.jsx'), vite.ssrLoadModule('/src/components/PriceNotes.jsx'),
    vite.ssrLoadModule('/src/lib/staysData.js'), vite.ssrLoadModule('/src/lib/price/index.js'),
  ]);
  const rule = await vite.ssrLoadModule('/src/lib/price/notes.js');
  return { React, ...server, ...i18n, ...notes, ...stays, ...engine, ...rule };
}
function rowWith(m, n) {
  const rec = JSON.parse(JSON.stringify(FX.stays.LIS));
  for (const k of Object.keys(rec.src || {})) rec.src[k].n = n;
  m.setStayRecords({ ...FX.stays, LIS: rec });
  return m.priceDay(ALL.LIS, m.DEFAULT_PRICE_REQUEST, ALL);
}
const html = (m, el) => m.renderToStaticMarkup(m.React.createElement(m.I18nProvider, null, el));

test('the one rule: thin bed and the missing transport fare, once each, never invented', async () => {
  const m = await load();
  assert.deepEqual(m.priceNotes(rowWith(m, 2)), { thinBed: true, unmeasured: ['transport'] });
  assert.deepEqual(m.priceNotes(rowWith(m, 9)), { thinBed: false, unmeasured: ['transport'] });
  assert.deepEqual(m.priceNotes(null), { thinBed: false, unmeasured: [] });
  assert.deepEqual(m.priceNotes({ stayEur: 50 }), { thinBed: false, unmeasured: [] }, 'a row with no engine lines says nothing');
  const two = m.priceNotes([rowWith(m, 2), rowWith(m, 9)]);
  assert.equal(two.thinBed, true);
  assert.deepEqual(two.unmeasured, ['transport']);
});

// The owner's yes of 2026-12-25: a star price nobody found is worked out from the town's other kinds, and says so.
function guessRow(m) {
  m.setStayRecords(FX.stays);
  const dest = JSON.parse(JSON.stringify(ALL.LIS));
  delete dest.accommodation.beds.hotel3;
  dest.accommodation.guess = { hotel3: 120 };
  return m.priceDay(dest, { ...m.DEFAULT_PRICE_REQUEST, stay: 'hotel3' }, { ...ALL, LIS: dest });
}

test('an estimated bed price says so, in one word, and never that listings were measured', async () => {
  const m = await load();
  const row = guessRow(m);
  assert.equal(m.priceNotes(row).guessBed, true);
  assert.equal(m.priceNotes(row).thinBed, false);
  const bed = row.lines.find((l) => l.key === 'bed');
  assert.deepEqual([bed.guess, bed.quality, bed.thin], [true, 'modelled', false]);
  const { quoteNights } = await vite.ssrLoadModule('/src/lib/price/nights.js');
  const stay = quoteNights(row, 3, 2).lines.find((l) => l.key === 'stay');
  assert.deepEqual([stay.guess, stay.est], [true, true]);
  assert.match(html(m, m.React.createElement(m.PriceNotes, { row })), /Bed price: an estimate/);
  assert.match(html(m, m.React.createElement(m.GuessBedNote)), /Estimate/);
  // A stop the traveller priced themselves has no estimate of ours in it.
  assert.equal(m.priceNotes(m.noteRow({ ownAccom: true, day: row })).guessBed, undefined);
  assert.equal(m.priceNotes(m.noteRow({ ownAccom: false, day: row })).guessBed, true);
});

test('a bed priced at another kind than the one asked for is named by the kind it is', async () => {
  const m = await load();
  const { bedTier } = await vite.ssrLoadModule('/src/lib/price/display.js');
  m.setStayRecords(FX.stays);
  const dest = JSON.parse(JSON.stringify(ALL.LIS));
  dest.accommodation.beds = { dorm: 30, private: 80, hotel4: 150 };
  const at = (stay) => m.priceDay(dest, { ...m.DEFAULT_PRICE_REQUEST, stay }, { ...ALL, LIS: dest });
  assert.equal(bedTier(at('hotel3'), 'hotel3'), 'hotel4', 'not an entire place, and not the three stars asked for');
  assert.equal(bedTier(at('hotel4'), 'hotel4'), 'hotel4');
  dest.accommodation.beds = { dorm: 30, private: 80 };
  const none = at('hotel3');
  assert.equal(none.stayEur, null, 'a hostel is no price for a hotel');
  assert.equal(none.dayEur, null);
  for (const f of ['browse/styles/DayTiles.jsx', 'browse/styles/sheet/StylePane.jsx', 'components/price/PriceSheet.jsx', 'browse/DestinationPage.jsx']) assert.match(src(f), /bedTier\(/, f);
});

test('the found trip says estimate at its stay, and at each bed it offers instead', async () => {
  const m = await load();
  // The fixture's own hotel prices are estimates; here the 4-star is a price we found.
  const rec = JSON.parse(JSON.stringify(FX.stays.LIS));
  rec.src.hotel4 = { q: 'measured', n: 30 };
  m.setStayRecords({ ...FX.stays, LIS: rec });
  const { stay } = await vite.ssrLoadModule('/src/lib/recommend/adapters/stay.js');
  const { quoteStay } = await vite.ssrLoadModule('/src/lib/price/stay.js');
  const { buildSlots, chooseOption } = await vite.ssrLoadModule('/src/lib/recommend/slots.js');
  const dest = JSON.parse(JSON.stringify(ALL.LIS));
  dest.accommodation.beds = { hotel4: 150, bnb_home: { 2: 90 } };
  dest.accommodation.guess = { hotel3: 120 };
  const destinations = { ...ALL, LIS: dest };
  const trip = (tier) => {
    const request = { ...m.DEFAULT_PRICE_REQUEST, stay: tier };
    const q = quoteStay(dest, 3, null, request, destinations);
    const quote = { request, stayCosts: [q], stopDetails: [{ dest, nights: 3, arriveDate: null }], plannedNights: 3, groupSize: 2, parts: { beds: q.accomTotal } };
    const rows = [{ id: 'stay', order: 1, adapter: 'stay', status: 'live', pickable: true, labelKey: 'x', options: [{ id: 'hotel3' }, { id: 'hotel4' }] }];
    return buildSlots({ quote, state: { stayTier: tier }, ctx: { data: { destinations } } }, { rows, adapters: { stay } })[0];
  };
  const est = trip('hotel3');
  assert.equal(est.guess, true);
  assert.deepEqual(est.options.map((o) => [o.id, !!o.guess]), [['hotel3', true], ['hotel4', false]]);
  assert.equal(chooseOption(est, 'hotel4').guess, undefined);
  const plain = trip('hotel4');
  assert.equal(plain.guess, undefined);
  assert.equal(chooseOption(plain, 'hotel3').guess, true);
  assert.match(src('planner/finder/FoundTripPage.jsx'), /\?\.guess \? t\('price\.bedGuessSub'/);
  assert.match(src('planner/finder/LinePicker.jsx'), /o\.guess \? t\('price\.bedGuess'\)/);
});

test('every screen that opens a bed price prints the word', () => {
  assert.match(src('browse/DestPriceCard.jsx'), /l\.guess \|\| l\.modelled \? <GuessBedNote/);
  assert.match(src('components/price/PriceSheet.jsx'), /bedIsEstimate\(s\.cost\) \? t\(`\$\{bedWord\(s\.cost\)\}Sub`/);
  assert.match(src('components/price/PriceSheet.jsx'), /o\.guess \? t\(o\.guess\)/);
  for (const f of ['planner/trip/TripPrice.jsx', 'planner/trip/ReadyToBook.jsx', 'planner/TripItinerary.jsx', 'browse/stopBeds.js',
    'lib/planPdf.js', 'lib/tripExport.js', 'lib/tripTotal.js']) assert.match(src(f), /stayIsGuess/, f);
  // The ready-made trip's beds are added up in stopBeds.js; the page prints its word.
  assert.match(src('browse/TripPage.jsx'), /stays\.guess \? t\('price\.bedGuessSub'/);
  for (const f of ['components/PriceParts.jsx', 'browse/explore/HouseParts.jsx', 'lib/destinationPdf.js', 'browse/styles/sheet/placeDay.js',
    'auth/mytrips/SavedTab.jsx', 'auth/mytrips/SharedList.jsx']) assert.match(src(f), /bedIsGuess/, f);
  for (const f of ['browse/styles/DayTiles.jsx', 'browse/styles/sheet/StylePane.jsx']) assert.match(src(f), /bedIsEstimate/, f);
});

test('a bed price resting on too few prices says estimate in the opened price, a measured one does not', async () => {
  const m = await load();
  const { bedIsEstimate, bedIsGuess } = await vite.ssrLoadModule('/src/lib/price/display.js');
  // An id of its own, so the fixture's stays record of Lisbon does not speak for it.
  const dest = { ...JSON.parse(JSON.stringify(ALL.LIS)), id: 'ZZZ', accommodation: { beds: { private: 100, hotel3: 120 }, est: ['private'], q: 'measured', captured: '2026-12-24' } };
  const at = (stay) => m.priceDay(dest, { ...m.DEFAULT_PRICE_REQUEST, stay }, { ...ALL, ZZZ: dest });
  assert.deepEqual([bedIsEstimate(at('private')), bedIsGuess(at('private'))], [true, false]);
  assert.equal(bedIsEstimate(at('hotel3')), false);
  // A card in a list says nothing: no note, with E3 off.
  assert.equal(m.priceNotes(at('private')).modelledBed, undefined);
});

test('the component draws both notes, and nothing for a clean row', async () => {
  const m = await load();
  const out = html(m, m.React.createElement(m.PriceNotes, { row: rowWith(m, 1) }));
  assert.match(out, /data-testid="price-notes"/);
  assert.match(out, /Bed price: few listings measured/);
  assert.match(out, /Local transport: not yet/);
  assert.doesNotMatch(out, /not-yet/, 'own classes, so the destination page hide rule never reaches them');
  const quiet = html(m, m.React.createElement(m.PriceNotes, { row: null }));
  assert.equal(quiet, '');
});

test('Explore: no note line on the list, the rails or a card; the notes live in what the figure opens', async () => {
  // G12, D10 (explore polish, owner 2026-11-17): the owner read the note
  // lines as sloppy repeated text. The thin bed is a dot on the bed wagon
  // (said in its name), local transport is a row in the opened price.
  for (const f of ['browse/ExploreCards.jsx', 'browse/ExploreTab.jsx']) {
    assert.doesNotMatch(src(f), /<PriceNotes\b/, f);
    assert.doesNotMatch(src(f), /<ListHead\b/, f);
  }
  // G12 (place-prices): the thin bed is a quiet mark on the receipt's bed row.
  const sheet = src('components/price/PriceSheet.jsx');
  assert.match(sheet, /bedIsThin\(s\.cost\)/);
  assert.match(sheet, /t\('price\.bedThin'\)/);
  assert.match(sheet, /className="rcp-thin"/);
  // The opened price still lists local transport with its placeholder.
  const items = src('components/PriceItems.jsx');
  assert.match(items, /const ORDER = \['bed', 'food', 'transport'/);
  assert.match(items, /data-item=\{r\.key\}/);
});

test('Ask Viantra: the trip answer carries the notes from the destination cost row', async () => {
  const m = await load();
  const out = html(m, m.React.createElement(m.PriceNotes, { row: rowWith(m, 2), className: 'ac-trip-notes' }));
  assert.match(out, /ac-trip-notes/);
  assert.match(src('browse/ask/TripMore.jsx'), /<PriceNotes row=\{cost\}/);
});

test('Plan receipt: the day receipt draws the notes of the stop row the figures come from', async () => {
  const m = await load();
  const out = html(m, m.React.createElement(m.PriceNotes, { row: rowWith(m, 2), className: 'day-receipt-notes' }));
  assert.match(out, /day-receipt-notes/);
  assert.match(src('planner/DayCost.jsx'), /<PriceNotes row=\{dayCost\.row\}/);
  assert.match(src('planner/DayPlannerTab.jsx'), /row: costRow,/);
});

test('trip page: the cost card merges the notes of every stop, once each', async () => {
  const m = await load();
  const priced = { stayCosts: [{ day: rowWith(m, 2) }, { day: rowWith(m, 9) }, null] };
  const rows = priced.stayCosts.map((s) => s?.day);
  const out = html(m, m.React.createElement(m.PriceNotes, { row: rows, className: 'ccard-notes' }));
  assert.equal((out.match(/data-note="transport"/g) || []).length, 1);
  assert.equal((out.match(/data-note="bed"/g) || []).length, 1);
  assert.match(src('planner/trip/CostCard.jsx'), /<PriceNotes row=\{\(priced\?\.stayCosts/);
});

test('destination page: the price card uses the same rule and the same components', () => {
  const s = src('browse/DestPriceCard.jsx');
  assert.match(s, /priceNotes\(costRow\)\.unmeasured/);
  assert.match(s, /<ThinBedNote \/>/);
  assert.match(s, /<NotMeasuredValue \/>/);
});

test('the note strings exist in the six catalogues', () => {
  for (const l of ['en', 'nl', 'de', 'fr', 'es', 'it']) {
    const text = src(`i18n/${l}.js`);
    assert.match(text, /"price\.noteBed": "[^"]+"/, l);
    assert.match(text, /"price\.noteMissing": "[^"]*\{part\}[^"]*"/, l);
  }
});

test('the bed notes of E3 stay off every card while the flag is old (owner note 97)', async () => {
  const m = await load();
  const { withFlags } = await vite.ssrLoadModule('/src/lib/flags.js');
  const row = { lines: [{ key: 'bed', status: 'included', eur: 50, modelled: true, basis: { tier: 'private', tierAsked: 'dorm', tierFallback: true } }] };
  const old = withFlags({ E3: 'old' }, () => m.priceNotes(row));
  assert.deepEqual(old, { thinBed: false, unmeasured: [] });
  const next = withFlags({ E3: 'new' }, () => m.priceNotes(row));
  assert.equal(next.modelledBed, true);
  assert.deepEqual(next.fallback, { asked: 'dorm', tier: 'private' });
});

// D10 (2026-12-26): the entire place leads, and the hotel found in the same town stands right under it.
test('a home shows the hotel of the town under it, in no sum; an estimate or another class never stands there', async () => {
  const m = await load();
  const { hotelBeside } = await vite.ssrLoadModule('/src/lib/price/priceDay.js');
  m.setStayRecords({});
  const ask = (beds, extra = {}, req = {}) => {
    const dest = JSON.parse(JSON.stringify(ALL.LIS));
    dest.accommodation = { ...dest.accommodation, beds, ...extra };
    const row = m.priceDay(dest, { ...m.DEFAULT_PRICE_REQUEST, ...req });
    return { row, hotel: hotelBeside(dest, row) };
  };
  const home = { bnb_home: { 2: 90 } };
  const both = ask({ ...home, hotel2: 60, hotel3: 100, hotel4: 150 });
  assert.deepEqual(both.hotel, { tier: 'hotel3', eur: 50 }, 'a person a night, the middle class first');
  assert.equal(both.row.dayEur, ask(home).row.dayEur, 'the day is the home and nothing else');
  assert.equal(ask({ ...home, hotel2: 60, hotel4: 150 }).hotel.tier, 'hotel4');
  assert.equal(ask(home).hotel, null, 'no hotel, no line');
  assert.equal(ask(home, { guess: { hotel3: 100 } }).hotel, null, 'an estimate is no found price');
  assert.equal(ask({ ...home, hotel3: 100 }, { est: ['hotel3'] }).hotel, null, 'nor is one that rests on too little');
  assert.equal(ask({ ...home, hotel3: 100 }, {}, { stay: 'hotel3' }).hotel, null, 'a hotel asked for is the row itself');
  assert.equal(ask({ ...home, hotel3: 100 }, {}, { excluded: ['bed'] }).hotel, null, 'a bed switched off has nothing under it');
  assert.equal(hotelBeside(null, both.row), null);
  assert.equal(hotelBeside({}, null), null);
  const sheet = src('components/price/PriceSheet.jsx');
  assert.match(sheet, /beside=\{hotel \? \(/);
  assert.match(sheet, /hotel\.eur \* times/);
  assert.match(src('browse/DestPriceCard.jsx'), /l\.key === 'stay' && hotel && \(/);
});
