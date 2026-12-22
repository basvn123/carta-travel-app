// K1 (reel tabs v2, Plan home): the parts' contracts, read from source, and their words in six languages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const LANGS = ['en', 'nl', 'de', 'fr', 'es', 'it'];

test('the Style tab opens the Studio through its one door and is never white', () => {
  const src = read('src/components/StyleTab.jsx');
  assert.match(src, /import \{ openStudio \} from '\.\.\/browse\/styles\/studioDoors\.js';/);
  assert.match(src, /onClick=\{\(\) => openStudio\(ts\)\}/);
  assert.match(src, /haptic="tick"/);
  assert.doesNotMatch(src, /tick-badge|HouseIcon\.check/, 'no tick badge');
  const css = read('src/styles/05-house.css');
  // The owner's note 15 on checkpoint F: one floating capsule with icon and
  // word, not a half circle cut by the screen's edge. Cream with no style,
  // terracotta with one.
  const rule = css.slice(css.indexOf('.style-tab {'), css.indexOf('.style-tab-word'));
  assert.match(rule, /\.style-tab \{[^}]*width: calc\(var\(--style-tab-w\) - var\(--space-2\)\);\s*min-height: var\(--style-tab-h\);\s*margin-right: var\(--space-2\);/);
  assert.match(rule, /\.style-tab \{[^}]*border-radius: var\(--radius-pill\);\s*background: var\(--plan-cream\);[^}]*box-shadow: var\(--elev-soft\);/);
  assert.match(rule, /\.style-tab\.is-set \{ background: var\(--primary\); color: var\(--plan-cream\);/);
  assert.doesNotMatch(rule, /var\(--surface\)|#fff|border-radius: var\(--style-tab-w\)/i);
});

test('the plate never waits: the departure lives on the ticket, the photo carries only the face', () => {
  const src = read('src/planner/flow/PlaceTop.jsx');
  assert.match(src, /<PageFace \/>/);
  assert.doesNotMatch(src, /aria-busy|set-spin|<Skeleton/);
  assert.doesNotMatch(src, /pfx-credit|creditFor/, 'no credit on the photo');
  assert.match(src, /usePhotoTop\(Boolean\(url\), \{ tone: tone \|\| '--plan-sand', cls: 'pf-photo-top', photo: box \}\)/, 'the strip takes the photo tone, else the sand, and only while the photo is on screen (note 86)');
  const hook = read('src/lib/useWhereabouts.js');
  assert.doesNotMatch(hook, /setFrom|setStart|setChoices/, 'it never writes Settings');
});

test('quick starts: friends through Vrienden\'s own seams, saved carries the cheaper mark', () => {
  const src = read('src/planner/flow/home/QuickTiles.jsx');
  assert.match(src, /groups\.length \? setOpen\(true\) : onAllFriends\(\)/, 'no group: Friends directly');
  assert.match(src, /onGroup\(g\)/);
  assert.match(src, /t\('pf\.quick\.allFriends'\)/);
  assert.match(src, /cheaper > 0 && \(/);
  assert.match(src, /t\('pf\.quick\.cheaper', \{ n: cheaper \}\)/);
  assert.match(src, /onPast && \(/, 'Like joins only with a past trip');
  assert.match(src, /onOpenKept && \(/, 'Saved joins only with its door');
});

test('photo credits: looked up on the tap only, a link at the foot', () => {
  const src = read('src/planner/flow/PhotoCredits.jsx');
  assert.match(src, /if \(!open\) return undefined;/);
  assert.match(src, /creditFor\(p\.url\)/);
});

test('every new string stands in six languages, with its slots', () => {
  const keys = {
    'pf.loc.here': [], 'pf.loc.start': [], 'pf.loc.ask': [], 'pf.loc.set': [], 'pf.loc.aria': ['{label}', '{name}'],
    'pf.go': [], 'pf.type.line': [], 'pf.type.title': [], 'pf.type.field': [], 'pf.type.understood': [], 'pf.type.places': [],
    'pf.type.kind.place': [], 'pf.type.kind.town': [], 'pf.type.kind.region': [], 'pf.type.kind.country': [],
    'pf.type.unsure': [], 'pf.type.warm': [], 'pf.type.city': [], 'pf.type.sea': [], 'pf.type.when': [], 'pf.type.anyMonth': [],
    'pf.type.budget': [], 'pf.type.noBudget': [], 'pf.type.remove': ['{name}'], 'pf.type.go': [], 'pf.type.goTo': ['{place}'],
    'pf.quick.label': [], 'pf.quick.surprise': [], 'pf.quick.friends': [], 'pf.quick.groups': [],
    'pf.quick.saved': [], 'pf.quick.cheaper': ['{n}'], 'pf.quick.like': [], 'pf.quick.draw': [], 'pf.tk.stylePick': [], 'pf.r2.step.tripsShort': [], 'pf.custom.now': [], 'pf.quick.allFriends': [],
    'pf.custom.title': [], 'pf.custom.all': [], 'pf.custom.open': ['{name}'],
    'pf.home.q': [], 'pf.home.qWord': [], 'pf.home.count1': [], 'pf.home.countN': ['{n}'], 'pf.home.planning1': [],
    'pf.home.planningN': ['{n}'], 'pf.home.listMore': [], 'pf.home.none.upcoming': [], 'pf.home.none.planning': [],
    'pf.home.none.past': [], 'pf.credits': [], 'pf.credits.row': ['{label}', '{credit}'], 'pf.credits.page': [],
    'styles.tab': [], 'styles.tabAria': ['{name}'], 'pf.budget.cap': [], 'settings.sheet.yourStart': ['{name}'],
  };
  for (const lang of LANGS) {
    const src = read(`src/i18n/${lang}.js`);
    const val = (key) => new RegExp(`^  "${key.replace(/\./g, '\\.')}": "(.*)",$`, 'm').exec(src)?.[1];
    for (const [key, slots] of Object.entries(keys)) {
      const v = val(key);
      assert.ok(v, `${lang} ${key}`);
      for (const s of slots) assert.ok(v.includes(s), `${lang} ${key} keeps ${s}`);
      assert.doesNotMatch(v, /[–—·]/, `${lang} ${key}: no dash or middot`);
    }
    // The stroke goes under a word the question really holds.
    assert.ok(val('pf.home.q').includes(val('pf.home.qWord')), `${lang}: the question holds its stroked word`);
  }
});

test('the Budget question keeps the ceiling within reach', () => {
  const src = read('src/planner/flow/setupScreens.jsx');
  assert.match(src, /const \[cap, setCap\] = useState\(start\.mode === 'cap'\);/);
  assert.match(src, /const mode = cap \? 'cap' : 'soft';/);
  assert.match(src, /<Switch className="pf-budget-cap" label=\{t\('pf\.budget\.cap'\)\} hint=\{t\('pf\.budget\.capHint'\)\} checked=\{cap\} onChange=\{setCap\} \/>/);
  assert.equal((src.match(/per: 'group', mode, groupEur: n|per: 'person', mode, eur: n/g) || []).length, 2, 'both readings carry the mode');
});

test('the start picker offers here and home, and asks the device only once', () => {
  const src = read('src/browse/settings/StartStep.jsx');
  assert.match(src, /const away = start\.kind !== 'here' && whereDiffers\(where, startName\);/);
  assert.match(src, /if \(away && where\.point\) \{\s*setLocNote\(''\);\s*if \(start\.setHere\(where\.point\)\) onChange\(\);/);
  assert.match(src, /t\('settings\.sheet\.yourStart', \{ name: startName \}\)/);
});

test('Plan home: one layout, every way to start, haptics on the taps', () => {
  const src = read('src/planner/flow/PlanHome.jsx');
  assert.equal((src.match(/^  return \(/gm) || []).length >= 1, true);
  assert.equal((src.match(/<div className=\{`pfx pfh ptop/g) || []).length, 1, 'one page root, with or without trips');
  assert.match(src, /onGo=\{\(\) => onStart\(\{\}\)\}/, 'the stub, Plan with Viantra, starts the questions');
  assert.match(src, /onSurprise=\{\(\) => onStart\(\{ fast: true \}\)\}/, 'Surprise me is the fast path');
  assert.match(src, /<Title className="pf-title sr-only" tabIndex=\{-1\}>\{t\('pf\.home\.planTitle'\)\}<\/Title>/);
  assert.match(src, /onFrom=\{\(\) => openSettings\(\{ step: 'start' \}\)\}/, 'Van opens the start picker');
  assert.match(src, /onTo=\{\(\) => onStart\(\{ tell: true \}\)\}/, 'Naar opens the flow\'s first question');
  assert.match(src, /<TripsSection trips=\{trips\}/, 'Your trips always, with its empty states');
  assert.doesNotMatch(src, /disabled: /, 'an empty segment is not disabled');
  assert.match(src, /onOpenKind=\{\(slug\) => onOpenTrips\(slug\)\}/);
  assert.doesNotMatch(src, /PlanDoor|ReadyRail|SeasonHero/);
  const flow = read('src/planner/flow/PlanFlow.jsx');
  assert.match(flow, /if \(fastNext\.current\) \{ fastNext\.current = false; quickCreate\(s, 'trips'\); return; \}/);
  assert.match(flow, /setCartaStart\(slug \? \{ style: slug, cc: null, n: Date\.now\(\) \} : null\); go\('carta'\);/);
});

test('Plan home CSS: the tab above the question, cream not white, reduced motion still', () => {
  const css = read('src/styles/planners/90-plan-home.css');
  const page = css.slice(css.indexOf('Plan home, reel tabs v2: the page'));
  assert.match(page, /--style-tab-top: calc\(var\(--space-3\) \+ var\(--tap\) \+ var\(--space-2\)\);/);
  assert.match(page, /margin: var\(--plan-q-top\) 0 var\(--space-5\);/);
  assert.doesNotMatch(page, /#fff\b|#ffffff|var\(--surface\)[;,) ]/i, 'no plain white on Plan home');
  assert.doesNotMatch(page, /\.pf-door|\.pfx-hero|\.pfx-wash|\.bottom-nav|\.top-bar/);
  assert.match(page, /@media \(prefers-reduced-motion: no-preference\) \{\s*\.pfx\.is-arriving \.pfa \{/);
});
