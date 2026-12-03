// K1 (reel tabs v2, checkpoint B): the page face. Where no header shows, the
// way to Account stands in the head of each root page; it is the header's
// own AccountLink, so a guest keeps Sign in and the door to Account.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('the face is the header\'s account door, fed by the shell', () => {
  const face = read('src/components/PageFace.jsx');
  assert.match(face, /import \{ AccountLink \} from '\.\/AppHeader\.jsx';/);
  assert.match(face, /const shell = useContext\(ShellFaceContext\);\s*if \(!shell\) return null;/);
  assert.match(face, /data-face=\{user \? 'in' : 'guest'\}/);
  assert.match(face, /<AccountLink user=\{user\} current=\{place === 'account'\} onNavigate=\{onNavigate\} onSignIn=\{onSignIn\} \/>/);
  const app = read('src/App.jsx');
  assert.match(app, /const shellFace = \{ user, place, onNavigate: goTo, onSignIn: requestAuth \};/);
  assert.match(app, /<ShellFaceContext\.Provider value=\{shellFace\}>/);
  assert.match(read('src/components/AppHeader.jsx'), /export function AccountLink\(/);
});

test('a guest keeps both doors: the person disc to Account and Sign in', () => {
  const src = read('src/components/AppHeader.jsx');
  const acc = src.slice(src.indexOf('export function AccountLink'), src.indexOf('// The header: the logo'));
  assert.match(acc, /tab="account"/);
  assert.match(acc, /<span className="acct-split">\s*\{door\}\s*<Button[^>]*signin-pill/);
  // The pills are styled wherever the door stands, header or page.
  const css = read('src/styles/90-together.css');
  assert.match(css, /:is\(\.app-header, \.page-face\) \.acct-split \{/);
  assert.match(css, /:is\(\.app-header, \.page-face\) \.account-door-disc\.has-initial \{/);
  assert.doesNotMatch(css, /^\.app-header \.(acct-split|hdr-pill)/m);
});

test('mounted in the head of the five root pages, and nowhere on Account', () => {
  const mounts = {
    'src/browse/band/ExploreBand.jsx': /<PageFace \/>\s*<\/div>\s*<\/div>\s*<\/div>/,
    // K1 (reel tabs v2): Plan home is one layout; its face stands beside the plate, in PlaceTop.
    'src/planner/flow/PlaceTop.jsx': /<\/Pressable>\s*<PageFace \/>\s*<\/div>/,
    // K1 (reel tabs v2, checkpoint E): My trips' head is MtHead; the face ends the plate's row.
    'src/auth/mytrips/MtHead.jsx': /<div className="mte-tp">[\s\S]*?<span className="mte-sp" \/>\s*<PageFace \/>\s*<\/div>/,
    // K1 (checkpoint E): Friends' home wears My trips' head through FriendsHead.
    'src/together/ui/FriendsHead.jsx': /<div className="mte-tp">[\s\S]*?<span className="mte-sp" \/>\s*<PageFace \/>\s*<\/div>/,
    'src/together/TogetherPage.jsx': /<div className="vr-head"><FriendsHeadline headRef=\{headRef\} \/><PageFace \/><\/div>/g,
    'src/browse/home/HomeHero.jsx': /<div className="hv-hero-stage">\s*<HomeFilm onShot=\{setShot\} \/>\s*<PageFace variant="photo" \/>/,
  };
  for (const [file, re] of Object.entries(mounts)) {
    const src = read(file);
    assert.match(src, re, file);
    assert.match(src, /import \{ PageFace \} from '[./]+\/components\/PageFace\.jsx';/, file);
  }
  // Plan home mounts PlaceTop once and no face of its own; Friends has two
  // waiting states, each with the face.
  assert.equal(read('src/planner/flow/PlanHome.jsx').match(/<PlaceTop /g).length, 1);
  assert.doesNotMatch(read('src/planner/flow/PlanHome.jsx'), /PageFace/);
  assert.equal(read('src/together/TogetherPage.jsx').match(mounts['src/together/TogetherPage.jsx']).length, 2);
  assert.doesNotMatch(read('src/auth/AccountPanel.jsx'), /PageFace/);
});
