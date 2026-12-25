// D10 (the orchestrator's go of 2026-12-25): a town with no home and no hotel price (London, Paris, Rome and
// seven more cities until their hotels are measured again) shows its private room, by name, and nothing sorts,
// filters, adds up or compares by it.
// Run: npm test (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent', optimizeDeps: { noDiscovery: true } });
test.after(() => vite.close());
const FX = JSON.parse(readFileSync(new URL('./fixtures/price/destinations.json', import.meta.url), 'utf8'));

async function load() {
  const [{ default: React }, server, ...mods] = await Promise.all([
    import('react'), import('react-dom/server'),
    ...['i18n/index.jsx', 'lib/price/index.js', 'lib/price/priceDay.js', 'lib/price/display.js', 'lib/staysData.js', 'lib/price/nights.js',
      'browse/explore/HouseParts.jsx', 'browse/styles/DayTiles.jsx', 'browse/explore/front/FrontCard.jsx'].map((p) => vite.ssrLoadModule(`/src/${p}`)),
  ]);
  return Object.assign({ React }, server, ...mods);
}
/** Lisbon under an id without a stays record of its own, with these beds only. */
function town(beds, extra = {}) {
  const d = JSON.parse(JSON.stringify(FX.destinations.LIS));
  d.id = 'ROOMTOWN';
  d.accommodation = { ...d.accommodation, beds, est: Object.keys(beds), ...extra };
  return d;
}
const TEN = { dorm: 40, private: 104 };
const priced = (m, d, over = {}) => m.priceDay(d, { ...m.DEFAULT_PRICE_REQUEST, ...over }, { ...FX.destinations, ROOMTOWN: d });
const html = (m, el) => m.renderToStaticMarkup(m.React.createElement(m.I18nProvider, null, el));

test('the row keeps no price, the private room stands beside it', async () => {
  const m = await load();
  for (const stay of ['home', 'hotel2', 'hotel3', 'hotel4', 'hotel5']) {
    const row = priced(m, town(TEN), { stay });
    assert.equal(row.stayEur, null, `${stay}: a sort, a filter and a total see no price`);
    assert.equal(row.dayEur, null);
    assert.equal(m.quoteNights(row, 3, 2), null, 'no trip total');
    const shown = m.shownCost(row);
    assert.equal(shown.standIn, 'private');
    assert.equal(m.bedTier(shown, stay), 'private', 'named by the kind that is priced');
    assert.equal(shown.dayEur, priced(m, town(TEN), { stay: 'private' }).dayEur, 'the same price as when asked for by name');
    assert.equal(m.bedIsEstimate(shown), true);
  }
});

test('never a dorm bed, never beside a home or a hotel price, never for another question', async () => {
  const m = await load();
  assert.equal(priced(m, town({ dorm: 40 })).room, undefined);
  assert.equal(priced(m, town({})).room, undefined);
  for (const beds of [{ ...TEN, bnb_home: FX.destinations.LIS.accommodation.beds.bnb_home }, { ...TEN, hotel3: 130 }]) {
    const row = priced(m, town(beds));
    assert.ok(row.stayEur > 0, 'a measured price takes over by itself');
    assert.equal(row.room, undefined);
    assert.equal(m.shownCost(row), row);
  }
  const row = priced(m, town({ private: 104 }, { guess: { hotel3: 150 } }), { stay: 'hotel3' });
  assert.ok(row.stayEur > 0, 'an estimated hotel comes first');
  assert.equal(row.room, undefined);
  assert.equal(priced(m, town(TEN), { stay: 'dorm' }).room, undefined);
  assert.equal(priced(m, town(TEN), { stay: 'private' }).room, undefined);
});

test('the whole catalogue carries it the same way', async () => {
  const m = await load();
  const all = { ...FX.destinations, ROOMTOWN: town(TEN) };
  const row = m.priceDays(all, m.DEFAULT_PRICE_REQUEST).get('ROOMTOWN');
  assert.equal(row.dayEur, null);
  assert.ok(row.room.dayEur > 0);
});

test('the figure and the tile name the room; a town with only a dorm says "Not yet"', async () => {
  const m = await load();
  const cost = priced(m, town(TEN));
  const figure = html(m, m.React.createElement(function Fig() {
    const { t } = m.useI18n();
    return m.React.createElement(m.PlaceFigure, { place: { id: 'ROOMTOWN', city: 'Rome', cost }, t });
  }));
  assert.match(figure, /, private room</);
  const vm = { id: 'ROOMTOWN', kind: 'places', name: 'Rome', cc: 'IT', country: 'Italy', place: { id: 'ROOMTOWN', city: 'Rome', cost } };
  for (const Card of [m.FrontCard, m.FrontRow]) {
    assert.match(html(m, m.React.createElement(Card, { vm, onOpen() {} })), /<small class="xf-room">private room<\/small>/, 'a card and a list row name it');
    const plain = { ...vm, place: { ...vm.place, cost: priced(m, FX.destinations.LIS) } };
    assert.doesNotMatch(html(m, m.React.createElement(Card, { vm: plain, onOpen() {} })), /xf-room/);
  }
  const tile = html(m, m.React.createElement(m.DayTiles, { id: 'ROOMTOWN', cost }));
  assert.match(tile, /<small>[^<]*private room[^<]*<\/small>/i);
  const none = html(m, m.React.createElement(m.DayTiles, { id: 'ROOMTOWN', cost: priced(m, town({ dorm: 40 })) }));
  assert.match(none, /<b>Not yet<\/b>/);
  assert.doesNotMatch(none, /not-yet/, 'the place page hides that class');
});
