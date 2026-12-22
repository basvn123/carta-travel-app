// K1, Plan round 1, lane R: Your trips on Plan home. The pure parts (states,
// the draft's facts, its five steps, the day bar) and the section's
// contracts, read from source, with its words in six languages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  TABS, todayISO, tripState, isPlanningMeta, tripsByState, firstTab, draftFacts, dayBar, MAX_CELLS,
} from '../src/planner/flow/trips/tripsModel.js';
import { draftTrail, TRAIL } from '../src/planner/flow/draftSteps.js';
import { normalizeSettings } from '../src/planner/flow/tripSettings.js';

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

test('a draft card walks five steps at most: ages under Wie, a fine-tune question under Reizen (note 86)', () => {
  const st = (raw, next) => draftTrail(normalizeSettings(raw), next).map((x) => `${x.id} ${x.state}`);
  const base = { answered: ['booked', 'who'], party: { kind: 'friends', adults: 5 } };
  assert.deepEqual(TRAIL, ['booked', 'who', 'when', 'from', 'trips']);
  assert.deepEqual(st(base, 'when').slice(0, 3), ['booked done', 'who done', 'when now']);
  const kids = { ...base, party: { kind: 'family', adults: 2, kids: 1, kidAges: [] } };
  assert.equal(st(kids, 'ages')[1], 'who now');
  for (const next of ['sleep', 'priority', 'way', 'airports', 'g:likes', 'trips']) assert.equal(st(base, next)[4], 'trips now', next);
  assert.equal(st({ ...base, answered: [] }, 'tell')[0], 'booked now', 'Tell stands on the first basic still open');
  for (const next of ['tell', 'ages', 'nowWhere', 'nowUntil', 'g:pick', null]) {
    const row = draftTrail(normalizeSettings({ ...base, kind: String(next).startsWith('now') ? 'now' : 'new' }), next);
    assert.equal(row.length, 5);
    assert.equal(row.filter((x) => x.state === 'now').length, 1, `${next}: one step at a time`);
  }
});

test('no drawn route picture on Plan home: a trip without a photo wears a clay scene', () => {
  assert.equal(existsSync(new URL('../src/planner/flow/trips/Postcard.jsx', import.meta.url)), false);
  const scene = read('src/planner/flow/trips/Scene.jsx');
  for (const k of ['calendar', 'map', 'table', 'tickets', 'trunk']) assert.match(scene, new RegExp(`assets/clay/${k}\\.webp`));
  assert.match(scene, /alt=""/, 'decorative');
  const draft = read('src/planner/flow/trips/DraftCard.jsx');
  assert.match(draft, /booked: 'tickets', who: 'table', when: 'calendar', from: 'map', \[TRIPS_STEP\]: 'trunk'/);
  assert.match(draft, /useFromName\(ds\?\.from, lang\)/, '"Vanuit België", in the app language');
  const css = read('src/styles/99-polish-p.css');
  assert.match(css, /\.ptr-drafts \{ display: grid; grid-template-columns: minmax\(0, 1fr\);/, 'the card can never be wider than the screen');
  assert.match(css, /\.ptr-trail \{[^}]*grid-auto-columns: minmax\(0, 1fr\);/, 'all steps in view');
  assert.doesNotMatch(css.slice(css.indexOf('.ptr-trail'), css.indexOf('.ptr-draft-go')), /overflow-x: auto/, 'no scroller');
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
  assert.doesNotMatch(src, /TripArt|Postcard/, 'the clay scene, not the teal art or the drawn route');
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
