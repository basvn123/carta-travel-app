// K1, Plan round 1, lane R: Your trips on Plan home. The pure parts (states,
// the draft's facts, the day bar, the postcard's route) and the section's
// contracts, read from source, with its words in six languages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  TABS, todayISO, tripState, isPlanningMeta, tripsByState, firstTab, draftFacts, dayBar, MAX_CELLS,
  hashSeed, postcardRoute, postmarkDay, POSTCARD_BOX, POSTCARD_SHAPES,
} from '../src/planner/flow/trips/tripsModel.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const LANGS = ['en', 'nl', 'de', 'fr', 'es', 'it'];

test('todayISO is the device date in YYYY-MM-DD', () => {
  assert.equal(todayISO(new Date(2026, 11, 6)), '2026-12-06');
});

test('a trip lands in past, upcoming or planning', () => {
  const today = '2026-12-16';
  assert.equal(tripState({ start: '2026-11-18', end: '2026-11-22' }, today), 'past');
  assert.equal(tripState({ start: '2026-12-01', end: '2026-12-25' }, today), 'upcoming', 'under way counts as upcoming');
  assert.equal(tripState({ start: '2027-01-02', end: '', stopCount: 2 }, today), 'upcoming');
  // K1 Plan round 2 (bug 6): a dated draft with no route is still in planning.
  assert.equal(tripState({ start: '2027-01-02', end: '2027-01-09', stopCount: 0 }, today), 'planning');
  assert.equal(tripState({ start: '2027-01-02', end: '2027-01-09', account: true }, today), 'upcoming');
  assert.equal(tripState({ start: '2026-12-10' }, today), 'past', 'a one-day trip gone by');
  assert.equal(tripState({ months: [5] }, today), 'planning');
  assert.equal(tripState({}, today), 'planning');
});

test('Reizen reads a device draft as Plan does (bug 21)', () => {
  const today = '2026-12-16';
  assert.equal(isPlanningMeta({ start: '', stops: [], name: '' }, today), true, 'a paused draft with answers only');
  assert.equal(isPlanningMeta({ start: '2027-01-02', end: '2027-01-09', stops: [] }, today), true, 'dated, no route');
  assert.equal(isPlanningMeta({ start: '2027-01-02', end: '2027-01-09', stops: ['x'] }, today), false, 'a route makes it coming');
  assert.equal(isPlanningMeta({ start: '2027-01-02', stops: [], planId: 'p1' }, today), false, 'an account plan is coming');
  assert.equal(isPlanningMeta(null, today), true);
});

test('the segments sort as before and the first with a trip shows', () => {
  const today = '2026-12-16';
  const by = tripsByState([
    { id: 'a', start: '2027-02-14', end: '2027-02-18', stopCount: 1 },
    { id: 'b', start: '2027-01-02', end: '2027-01-09', stopCount: 3 },
    { id: 'c', start: '2026-10-02', end: '2026-10-09' },
    { id: 'd', start: '2026-11-18', end: '2026-11-21' },
    { id: 'e', updatedAt: 5 },
    { id: 'f', updatedAt: 9 },
  ], today);
  assert.deepEqual(by.upcoming.map((x) => x.id), ['b', 'a']);
  assert.deepEqual(by.past.map((x) => x.id), ['d', 'c']);
  assert.deepEqual(by.planning.map((x) => x.id), ['f', 'e']);
  assert.equal(firstTab(by), 'upcoming');
  assert.equal(firstTab({ upcoming: [], planning: [], past: [{}] }), 'past');
  assert.equal(firstTab({ upcoming: [], planning: [], past: [] }), 'upcoming');
  assert.deepEqual(TABS, ['upcoming', 'planning', 'past']);
});

test('a draft counts its three facts and names the next open choice', () => {
  assert.deepEqual(draftFacts({ nights: 7, stopCount: 0 }), { nights: true, where: false, when: false, done: 1, next: 'where' });
  assert.equal(draftFacts({ nights: 7, stopCount: 2 }).next, 'when');
  assert.equal(draftFacts({ stopCount: 2, months: [5] }).next, 'nights');
  const all = draftFacts({ nights: 4, stopCount: 1, months: [5, 6] });
  assert.equal(all.done, 3);
  assert.equal(all.next, 'go');
  assert.equal(draftFacts({}).done, 0);
});

test('the day bar shows only while a trip is under way, today marked', () => {
  assert.equal(dayBar('2026-12-01', '2026-12-25', '2026-11-30'), null, 'before');
  assert.equal(dayBar('2026-12-01', '2026-12-25', '2026-12-26'), null, 'after');
  assert.equal(dayBar('', '', '2026-12-16'), null);
  assert.deepEqual(dayBar('2026-12-01', '2026-12-25', '2026-12-16'), { days: 25, at: 16, cells: true });
  assert.deepEqual(dayBar('2026-12-16', '', '2026-12-16'), { days: 1, at: 1, cells: true });
  // Across the change to summer time a day is still a day.
  assert.deepEqual(dayBar('2027-03-27', '2027-03-30', '2027-03-29'), { days: 4, at: 3, cells: true });
  const long = dayBar('2026-11-01', '2027-01-31', '2026-12-16');
  assert.equal(long.cells, false, `more than ${MAX_CELLS} days is one bar`);
  assert.equal(long.days, 92);
});

test('the postcard route is the trip\'s own: steady, in the box, one point per stop plus home', () => {
  assert.equal(hashSeed('trip-1'), hashSeed('trip-1'));
  assert.notEqual(hashSeed('trip-1'), hashSeed('trip-2'));
  const a = postcardRoute('trip-1', 3);
  assert.deepEqual(a, postcardRoute('trip-1', 3), 'the same trip draws the same route');
  assert.notDeepEqual(a.points, postcardRoute('trip-2', 3).points);
  assert.equal(a.points.length, 4);
  assert.equal(postcardRoute('x', 0).points.length, 4, 'no stops: the idea of a route');
  assert.equal(postcardRoute('x', 1).points.length, 2);
  assert.equal(postcardRoute('x', 12).points.length, 5, 'never more than five points');
  for (const seed of ['a', 'b', 'c', 'plan-42', 'device-x']) {
    const r = postcardRoute(seed, 4);
    for (const [x, y] of r.points) {
      assert.ok(x >= 0 && x <= POSTCARD_BOX && y >= 0 && y <= POSTCARD_BOX, `${seed}: ${x},${y} in the box`);
    }
    const xs = r.points.map((p) => p[0]);
    assert.deepEqual([...xs].sort((p, q) => p - q), xs, 'left to right');
    assert.match(r.d, /^M [\d.]+ [\d.]+( C [\d.-]+ [\d.-]+, [\d.-]+ [\d.-]+, [\d.]+ [\d.]+)+$/);
    assert.equal((r.d.match(/ C /g) || []).length, r.points.length - 1);
    assert.match(r.band, /^M -12 /);
  }
  // The wide next-trip card keeps the route in its upper part, clear of the name.
  const wide = postcardRoute('trip-1', 3, 'wide');
  assert.equal(wide.w, POSTCARD_SHAPES.wide.w);
  for (const [x, y] of wide.points) {
    assert.ok(x > 0 && x < wide.w, `wide x ${x}`);
    assert.ok(y >= wide.h * 0.24 && y <= wide.h * 0.56, `wide y ${y}`);
  }
  assert.deepEqual(postcardRoute('x', 2, 'nope'), postcardRoute('x', 2), 'an unknown shape is the square');
});

test('the postmark prints the day of the first date', () => {
  assert.equal(postmarkDay('2026-11-18'), '18');
  assert.equal(postmarkDay('2026-11-05'), '5');
  assert.equal(postmarkDay(''), '');
  assert.equal(postmarkDay(undefined), '');
});

test('the section: no counts, a sand thumb that springs, every function kept', () => {
  const src = read('src/planner/flow/trips/TripsSection.jsx');
  assert.doesNotMatch(src, /sub: /, 'no count under a segment');
  assert.match(src, /<Segmented block/);
  assert.match(src, /'--ptr-at': at/);
  assert.match(src, /<EmptyTab tab=\{on\} onGo=\{go\} \/>/);
  assert.match(src, /const go = on === 'past' \? onAddPast : onStart \? \(\) => onStart\(\{\}\) : null;/, 'past adds a past trip, the others start one');
  assert.match(src, /clearCount=\{empties\.length\} onClear=\{clear\}/, 'the drafts\' More clears the empty ones');
  assert.match(src, /const clear = onDeleteTrip && empties\.length \? \(\) => empties\.forEach\(onDeleteTrip\) : null;/);
  assert.doesNotMatch(src, /TripArt/, 'the postcard, not the teal art');
  // Round 1b (owner note 77 e, comp v6-3 and v6-4): every More is one sheet with the ask on its row.
  assert.equal((src.match(/<TripMore trip=\{trip\}/g) || []).length, 2, 'the next trip and the rail open the same sheet');
  assert.match(src, /onOpen=\{onOpen\}/, 'the sheet opens the trip');
  const more = read('src/planner/flow/trips/TripMore.jsx');
  assert.match(more, /createPortal\(/, 'a sheet over the page, not a popover in the card');
  assert.match(more, /role="dialog" aria-modal="true"/);
  assert.match(more, /useFocusTrap\(panelRef, exit\.close/, 'focus stays in the sheet; Escape closes it');
  assert.match(more, /if \(e\.target === e\.currentTarget\) exit\.close\(\)/, 'the scrim closes it');
  assert.match(more, /askRow\('delete', t\(trip\.account \? 'pf\.home\.more\.askAccount' : 'pf\.home\.more\.ask'\), onDelete\)/, 'Delete asks on its row');
  assert.match(more, /askRow\('clear', t\(clearCount === 1 \? 'pf\.home\.clearAskOne' : 'pf\.home\.clearAsk', \{ n: clearCount \}\), onClear\)/, 'so does clearing');
  assert.match(more, /className="ptm-yes" haptic="confirm" onClick=\{\(\) => leave\(onYes\)\}/, 'only the yes commits, once the sheet has left');
  assert.match(more, /className="ptm-keep" onClick=\{\(\) => setAsking\(null\)\}/, 'Keep goes back to the row');
  assert.doesNotMatch(more, /export function ClearEmpty/, 'no second card to ask');
  const sheetCss = read('src/styles/97-plan-r1b-m.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(sheetCss, /\.ptm-sheet \.ptm-two \.ptm-yes \{ background: var\(--text\); color: var\(--plan-cream\); \}/, 'Delete in ink');
  assert.doesNotMatch(sheetCss, /#[0-9a-f]{3,8}\b|var\(--surface\)|dashed|teal/i, 'tokens, no white, no dashed edge, no teal');
  assert.match(sheetCss, /@media \(prefers-reduced-motion: no-preference\) \{\s*\.ptm-scrim \{ animation/, 'the sheet rises only with motion');
  const draftSrc = read('src/planner/flow/trips/DraftCard.jsx');
  assert.match(draftSrc, /<TripMore trip=\{trip\} sub=\{edited\} onOpen=\{onOpen\} onDelete=\{onDelete\}/);
  const draft = read('src/planner/flow/trips/DraftCard.jsx');
  assert.match(draft, /t\(`pf\.home\.next\.\$\{f\.next\}`\)/);
  const empty = read('src/planner/flow/trips/EmptyTab.jsx');
  assert.match(empty, /haptic="tick" onClick=\{onGo\}/);
});

test('the section\'s CSS: tokens, no white, no teal, reduced motion still', () => {
  const css = read('src/styles/96-plan-r1-trips.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i, 'no hex');
  assert.doesNotMatch(css, /var\(--surface\)|lagoon|teal/i);
  assert.match(css, /transition: transform var\(--dur-pop\) var\(--ease-pop\);/, 'the thumb springs');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.ptr \.ptr-seg \.seg::before \{ transition: none; \}/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\s*\.ptr-e-tkt,/, 'the drawings float only with motion');
});

test('every new string stands in six languages, with its slots and no dash', () => {
  const keys = {
    'pf.home.fact.nights': [], 'pf.home.fact.where': [], 'pf.home.fact.when': [], 'pf.home.fact.pick': [],
    'pf.home.fact.placesOne': [], 'pf.home.fact.placesMany': ['{n}'], 'pf.home.fact.done': ['{n}'],
    'pf.home.next.where': [], 'pf.home.next.when': [], 'pf.home.next.nights': [], 'pf.home.next.go': [],
    'pf.home.empty.upcoming': [], 'pf.home.empty.planning': [], 'pf.home.empty.past': [],
    'pf.home.emptyGo.upcoming': [], 'pf.home.emptyGo.planning': [], 'pf.home.emptyGo.past': [],
    'pf.home.more.open': [], 'pf.home.more.ask': [], 'pf.home.more.askAccount': [], 'pf.home.more.keep': [],
    'pf.home.more.clear': [], 'pf.home.more.clearSub': ['{n}'], 'pf.home.more.clearSubOne': [],
  };
  for (const lang of LANGS) {
    const src = read(`src/i18n/${lang}.js`);
    for (const [key, slots] of Object.entries(keys)) {
      const v = new RegExp(`^  "${key.replace(/\./g, '\\.')}": "(.*)",$`, 'm').exec(src)?.[1];
      assert.ok(v, `${lang} ${key}`);
      for (const s of slots) assert.ok(v.includes(s), `${lang} ${key} keeps ${s}`);
      assert.doesNotMatch(v, /[–—·]/, `${lang} ${key}: no dash or middot`);
    }
  }
});
