// G12 (decision.md step 10): signed out, a Sign in pill opens the dialog
// through App's one requestAuth; signed in, the avatar stays. K1 (reel tabs
// v2): Friends is a place in the header row and in the dock, with the count
// of what waits on you; the separate Together door is gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const LANGS = ['en', 'nl', 'de', 'fr', 'es', 'it'];

test('Friends: a place with its glyph, its visible word and a name that says what waits', () => {
  const src = read('src/components/AppHeader.jsx');
  assert.match(src, /key: 'together', labelKey: 'tg\.title', dockLabelKey: 'tg\.title', Icon: HouseIcon\.dockFriends, side: 'r'/);
  assert.doesNotMatch(src, /TogetherDoor|tg-door|NavCount|TogetherIcon|rings/);
  for (const f of ['src/components/AppHeader.jsx', 'src/components/BottomNav.jsx']) {
    const s = read(f);
    assert.match(s, /const n = key === 'together' \? waiting : 0;/, f);
    assert.match(s, /aria-label=\{n \? t\('tg\.doorWaiting', \{ n \}\) : undefined\}/, f);
    assert.match(s, /aria-hidden="true">\{n > 9 \? '9\+' : n\}/, f);
  }
});

test('signed out: a Sign in pill that calls requestAuth; signed in: the avatar', () => {
  const src = read('src/components/AppHeader.jsx');
  const acc = src.slice(src.indexOf('function AccountLink'), src.indexOf('// The header: the logo'));
  assert.match(acc, /if \(user \|\| !onSignIn\) return door;/);
  // Signed out the account icon stays beside Sign in: a guest's way to Account
  // (Explore rails, 2026-11-18: the two share one split pill, the face first).
  assert.match(acc, /\{door\}\s*<Button[^>]*signin-pill/);
  assert.match(acc, /t\('header\.accountTitle'\)/);
  assert.match(acc, /onClick=\{\(\) => onSignIn\('signin'\)\}/);
  assert.match(acc, /\{t\('auth\.signIn'\)\}/);
  assert.match(acc, /accountInitial\(user\)/);
  assert.match(read('src/App.jsx'), /<AppHeader[\s\S]*?onSignIn=\{requestAuth\}/);
});

// K1 (reel tabs v2, checkpoint B): the header carries the dock's places in
// the dock's order, Friends with the count of what waits, and Plan as the one
// filled action.
test('the header: Home, Explore, Friends, My trips, then Plan a trip', () => {
  const src = read('src/components/AppHeader.jsx');
  const keys = [...src.slice(src.indexOf('export const PLACE_ITEMS'), src.indexOf('export const PLAN_ITEM')).matchAll(/key: '(\w+)'/g)].map((m) => m[1]);
  assert.deepEqual(keys, ['home', 'explore', 'together', 'trips']);
  const header = src.slice(src.indexOf('export function AppHeader'));
  assert.match(header, /const waiting = useWaiting\(\);/);
  assert.match(header, /aria-label=\{n \? t\('tg\.doorWaiting', \{ n \}\) : undefined\}/);
  assert.match(header, /className="nav-badge" aria-hidden="true">\{n > 9 \? '9\+' : n\}/);
  assert.match(header, /tab="plan"\s+data-nav="plan"\s+className=\{`header-plan/);
  assert.match(header, /t\(planInProgress \? 'nav\.continue' : PLAN_ITEM\.labelKey\)/);
  assert.doesNotMatch(header, /header-search-slot|savedCount/);
  assert.match(src, /export function useWaiting\(\) \{\s*const s = useTogether\(\);\s*return s\.signedIn \? waitingCount\(s\) : 0;/);
});

test('Home is a place again; a first visit still opens on Explore', () => {
  const visit = read('src/lib/homeVisit.js');
  assert.doesNotMatch(visit, /HOME_OFF/);
  assert.match(visit, /export const FIRST_VISIT_OPENS_HOME = false;/);
  const app = read('src/App.jsx');
  assert.doesNotMatch(app, /HOME_OFF/);
  assert.match(app, /if \(!FIRST_VISIT_OPENS_HOME\) return false;/);
});

test('44 px pills; no rule is left for the old Together door', () => {
  const css = read('src/styles/90-together.css');
  assert.match(css, /\.hdr-pill \{[^}]*min-height: var\(--tap\);/);
  assert.doesNotMatch(css, /tg-door/);
});

test('the door strings in six languages', () => {
  for (const l of LANGS) {
    const src = read(`src/i18n/${l}.js`);
    assert.match(src, /['"]tg\.doorWaiting['"]: /, l);
    assert.match(src, /['"]tg\.title['"]: /, l);
    assert.doesNotMatch(src, /['"]tg\.doorAria['"]: /, l);
    assert.match(src, /['"]auth\.signIn['"]: /, l);
  }
});
