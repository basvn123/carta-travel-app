// K1 round 5, lane S (owner notes 66, 67n and 67o, comp v13 K): Reisstijlen.
// No price on a style card before anything is chosen, no "per dag, per
// persoon" and no Jouw smaak on the list, "Van jou" and "Van je groepen"
// under the title, the group tab listing each group's style, and the taste
// chips' Yes and No kept one tap deep under Account, Jouw reizen.
// Run: npm test (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'vite';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent', optimizeDeps: { noDiscovery: true } });
test.after(() => vite.close());

async function renderCards(props) {
  const [{ default: React }, server, i18n, cards, styles] = await Promise.all([
    import('react'), import('react-dom/server'),
    vite.ssrLoadModule('/src/i18n/index.jsx'), vite.ssrLoadModule('/src/browse/styles/StyleCards.jsx'),
    vite.ssrLoadModule('/src/lib/travelStyles.js'),
  ]);
  const list = [
    styles.normalizeStyle({ id: 's1', name: 'Met z’n tweeën', who: { kind: 'couple', adults: 2 }, stay: 'home', way: 'bus' }),
    styles.normalizeStyle({ id: 's2', name: 'Met de kinderen', who: { kind: 'family', adults: 1, kids: 2 }, stay: 'home' }),
  ];
  const el = React.createElement(cards.StyleCards, { list, activeId: 's1', onPick() {}, label: 'Reisstijlen', ...props });
  return server.renderToStaticMarkup(React.createElement(i18n.I18nProvider, null, el));
}

test('no price on a style card: no euro, no figure, even when figures are handed in', async () => {
  const html = await renderCards({ figures: new Map([['s1', 84], ['s2', 120]]) });
  assert.doesNotMatch(html, /€|stp-card-fig|stp-card-val/, 'a card on the list shows no day figure');
  assert.match(html, /Met de kinderen/);
  // The card in use says so in words, and the other does not.
  assert.equal((html.match(/class="stp-inuse"/g) || []).length, 1);
  assert.equal((html.match(/role="radio"/g) || []).length, 2);
});

test('the list: no per dag, per persoon, no Jouw smaak, + Nieuw in the bar', () => {
  const ov = read('src/browse/styles/StyleOverview.jsx');
  const studio = read('src/browse/styles/StyleStudio.jsx');
  assert.doesNotMatch(ov, /perDayPerson|stp-subrow|figures/);
  assert.doesNotMatch(ov + studio, /StudioTaste|TasteChips|useStyleFigures/);
  assert.ok(!fs.existsSync(new URL('../src/browse/styles/StudioTaste.jsx', import.meta.url)));
  // "+ Nieuw" sits in the bar, before the title.
  assert.ok(ov.indexOf("className=\"stp-new\"") < ov.indexOf('id="sst-title"'));
});

test('Van jou and Van je groepen: one segmented control under the title; the group tab lists group styles', () => {
  const ov = read('src/browse/styles/StyleOverview.jsx');
  assert.match(ov, /<Segmented[\s\S]*?options=\{\[\{ value: 'mine', label: t\('s5\.mine'\) \}, \{ value: 'groups', label: t\('s5\.groups'\) \}\]\}/);
  assert.ok(ov.indexOf('id="sst-title"') < ov.indexOf('<Segmented'));
  assert.match(ov, /!mine \? \(\s*<GroupStyleCards /);
  const g = read('src/browse/styles/GroupStyleCards.jsx');
  // Every joined group, its 086 style read per group, the same card, the group's name and who chose it.
  assert.match(g, /filter\(\(c\) => c\.myStatus === 'joined'\)/);
  assert.match(g, /loadCircle086\(id\)/);
  assert.match(g, /className="stp-card s5-gcard"/);
  assert.match(g, /t\('f4g\.chosenBy'/);
  assert.match(g, /t\('s5\.chosenByYou'\)/);
  // A card opens the group's style page, fed as the Reis step feeds it.
  assert.match(g, /<GroupStylePage c=\{c\} me=\{me\} plan=\{plan\} win=\{win\} lead=\{lead\}/);
  // No price on a group card either, and an empty state with one way on.
  assert.doesNotMatch(g, /formatMoney|groupDayEur|styleDayEur/);
  assert.match(g, /openVrienden\('newcircle'\)/);
});

test('the taste chips stay reachable under Account, as the Interesses tile, without a teal side stripe', () => {
  // K1, account round: a picture grid in the choice sheet took the place of the row.
  assert.match(read('src/auth/account/HowYouTravel.jsx'), /<ChoiceSheet/);
  assert.match(read('src/auth/account/choices/ChoiceSheet.jsx'), /InterestsChoice/);
  const css = read('src/styles/71-taste.css');
  assert.doesNotMatch(css, /border-left|lagoon/);
});

test('six languages carry the lane S keys; Jouw smaak\'s heading key is gone', () => {
  const keys = ['s5.whose', 's5.mine', 's5.groups', 's5.chosenByYou', 's5.noGroupStyle', 's5.groupsEmptyTitle', 's5.groupsEmptyLine', 's5.groupsEmptyGo'];
  for (const lang of ['nl', 'en', 'de', 'fr', 'es', 'it']) {
    const src = read(`src/i18n/${lang}.js`);
    for (const k of keys) assert.match(src, new RegExp(`"${k.replace('.', '\\.')}": "[^"]+"`), `${lang} ${k}`);
    assert.doesNotMatch(src, /"taste\.profile\.title"/, lang);
  }
});
