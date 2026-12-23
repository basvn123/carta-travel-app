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

test('mounted in the head of Plan, Friends, Home and Reizen, and nowhere on Account', () => {
  const mounts = {
    // Explore's bar carries no face since its final round (the approved comp, owner notes 90 to 100).
    // K1 Plan round 1 (comp v5): the face alone on Plan home's photo, in PlaceTop (the plate moved onto the ticket).
    'src/planner/flow/PlaceTop.jsx': /<div className="pfx-head pfa"[^>]*>\s*<PageFace \/>\s*<\/div>/,
    // K1 (checkpoint E): Friends' home wears My trips' head through FriendsHead;
    // its "New" plate (`end`, owner 2026-12-09) stands just before the face.
    // Round 3 (comp v6 A4): the home passes your face with the share ring as
    // `face`; signed out and loading keep the page face.
    'src/together/ui/FriendsHead.jsx': /<div className="mte-tp">[\s\S]*?<span className="mte-sp" \/>\s*(\{end\}\s*)?\{face \|\| <PageFace \/>\}\s*<\/div>/,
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
  // K1 (Friends C5): signed out and loading wear the same FriendsHead, so the face stands in both.
  assert.equal(read('src/together/TogetherPage.jsx').match(/<FriendsHead headRef=\{headRef\} \/>/g).length, 2);
  assert.match(read('src/together/TogetherPage.jsx'), /import \{ FriendsHead \} from '\.\/ui\/FriendsHead\.jsx';/);
  assert.doesNotMatch(read('src/auth/AccountPanel.jsx'), /PageFace/);
  // K1 round 3 (V10), round 5 (note 67p): Reizen's head carries the account
  // as your initial's disc at the right, from the same shell context and the
  // same door to Account; a guest keeps both doors (the disc and Sign in).
  const head = read('src/auth/mytrips/MtHead.jsx');
  assert.match(head, /const shell = useContext\(ShellFaceContext\);\s*if \(!shell\) return null;/);
  assert.match(head, /<SectionLink tab="account" className="mte-me"/);
  assert.match(head, /<SectionLink tab="account" className="mte-me-door"/);
  assert.match(head, /onSignIn\('signin'\)/);
  assert.match(head, /<HeadAccount \/>/);
});
