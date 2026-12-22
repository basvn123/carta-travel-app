/**
 * Token contrast check (T421). Reads the :root of src/styles/01-tokens.css,
 * resolves var() chains, and checks every foreground and background pair the
 * product uses as text or as a label on a fill against WCAG 2 contrast.
 * T418 found the walker missed accent text on its own tint (3.8:1); this
 * check works on the tokens themselves, so a pair cannot regress unseen.
 *
 * T438 added two more lists: non-text marks at 3:1 (WCAG 1.4.11: the focus
 * ring, the selected edge, the rating star, the switch track) and colour
 * distance, so the warning, best value and quiet tints stay visibly apart
 * from the brown action and selection (CIE76 delta E, Lab).
 *
 *   node scripts/ci/token-contrast.mjs          exit 1 when a pair fails
 *   node scripts/ci/token-contrast.mjs --all    print every pair
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const css = fs.readFileSync(path.join(ROOT, 'src/styles/01-tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const block = css.match(/:root\b[^{]*\{([\s\S]*?)\n\}/)[1];
const decl = {};
for (const m of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) decl[m[1]] = m[2].trim();

export function resolve(name, seen = new Set()) {
  if (seen.has(name)) throw new Error(`cycle at ${name}`);
  seen.add(name);
  const v = decl[name];
  if (v == null) throw new Error(`${name} is not defined in 01-tokens.css`);
  const ref = v.match(/^var\((--[\w-]+)\)$/);
  return ref ? resolve(ref[1], seen) : v.toLowerCase();
}

function lum(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// [foreground, background, floor, what]
const PAIRS = [
  ['--text', '--surface-page', 4.5, 'body text on the page'],
  ['--text', '--surface', 4.5, 'body text on a card'],
  ['--text-2', '--surface-page', 4.5, 'secondary text on the page'],
  ['--text-2', '--surface-sunken', 4.5, 'secondary text on a sunken band'],
  ['--text-3', '--surface-page', 4.5, 'metadata on the page'],
  ['--text-3', '--surface', 4.5, 'metadata on a card'],
  ['--text-3', '--surface-sunken', 4.5, 'metadata on a sunken band'],
  ['--action', '--surface', 4.5, 'action link on a card'],
  ['--action', '--surface-page', 4.5, 'action link on the page'],
  ['--action', '--action-tint', 4.5, 'action text on its own tint (T363-a, T418)'],
  ['--action', '--surface-sunken', 4.5, 'action text on a sunken band'],
  ['--r2-on-tile', '--r2-tile', 4.5, 'Plan round 2: an open answer on the ticket, words on an answer tile'],
  ['--r2-on-tile', '--r2-tint-worst', 4.5, 'Plan round 2: Boeking toevoegen and the info pills on the terracotta tint'],
  ['--action', '--plan-sand', 4.5, 'Plan round 2: "Hier ben je" under a step circle on the sand'],
  ['--action', '--dock-tint', 4.5, 'the place showing, on the dock capsule (K1, reel tabs v2)'],
  // The terracotta glass dock (owner, 2026-12-10), at its worst: the glass
  // over a white page, the white pill on it.
  ['--dock-ink', '--dock-pill-worst', 4.5, 'the place showing, on the dock pill'],
  ['--dock-word', '--dock-glass-worst', 4.5, 'a place word on the terracotta dock over a white page'],
  ['--dock-badge-text', '--dock-badge', 4.5, 'the Friends count on its badge in the dock'],
  ['--amber-ink', '--surface', 4.5, 'warning text'],
  ['--action-text', '--action', 4.5, 'label on a primary button'],
  ['--action-text', '--action-hover', 4.5, 'label on a hovered primary'],
  ['--action-text', '--action-press', 4.5, 'label on a pressed primary'],
  ['--primary-text', '--primary', 4.5, 'label on the main action (terracotta, K1 step C)'],
  ['--primary-text', '--primary-hover', 4.5, 'label on a hovered main action'],
  ['--primary-text', '--primary-press', 4.5, 'label on a pressed main action'],
  ['--primary', '--surface-page', 3, 'the main action edge on stone'],
  ['--on-fill', '--ink-fill', 4.5, 'label on the legacy selected fill'],
  ['--select-ink', '--select-bg', 4.5, 'selected chip label'],
  ['--best-ink', '--surface', 4.5, 'best value as text'],
  ['--on-fill', '--rate', 4.5, 'label on a rating fill'],
  ['--rate', '--rate-bg', 4.5, 'rating on its band'],
  ['--rate-soft', '--surface-page', 4.5, 'rating as text'],
  ['--on-fill', '--danger', 4.5, 'label on a destructive button'],
  ['--danger', '--surface', 4.5, 'destructive text'],
  ['--best', '--surface', 3, 'the best value outline tag on paper (K1 step C)'],
  ['--green', '--surface-page', 4.5, 'good news text'],
  ['--good-ink', '--surface', 4.5, 'open now and verified text'],
  ['--gem-ink', '--gem-bg', 4.5, 'hidden gem badge'],
  ['--on-fill', '--kind-metro', 4.5, 'label on the metro kind fill'],
  ['--on-fill', '--kind-city', 4.5, 'label on the city kind fill'],
  // Atmosphere and depth (decision 0019, K1 step D): text on the wash, on the
  // photo fade at its worst point (the 0.62 stop over a white sky) and on
  // glass over a black photo.
  ['--text', '--wash-1', 4.5, 'ink on the wash'],
  ['--text-2', '--wash-1', 4.5, 'the greeting and knows line on the wash'],
  ['--text-2', '--wash-2', 4.5, 'secondary text on the wash'],
  ['--action-hover', '--wash-1', 4.5, 'a quiet link on the wash'],
  ['--action-text', '--photo-fade-worst', 4.5, 'white words on the photo fade'],
  ['--text', '--glass-worst', 4.5, 'ink on glass over a photo'],
  ['--action-text', '--mt-photo-fade-worst', 4.5, 'white words on a My trips photo card (K1 checkpoint E)'],
  // Friends as approved (K1 checkpoint E): the initial on each face tone.
  ['--action-text', '--fr-tone-you', 4.5, 'your initial on your face (Friends)'],
  ['--text', '--fr-cal-t1', 4.5, 'a day half the circle is free (a circle, When)'],
  ['--text', '--fr-cal-t2', 4.5, 'a day most of the circle is free (a circle, When)'],
  ['--text', '--fr-tone-0', 4.5, 'an initial on a friend face, tone 0'],
  ['--text', '--fr-tone-1', 4.5, 'an initial on a friend face, tone 1'],
  ['--text', '--fr-tone-2', 4.5, 'an initial on a friend face, tone 2'],
  ['--text', '--fr-tone-3', 4.5, 'an initial on a friend face, tone 3'],
  ['--text', '--fr-req-blob', 4.5, 'words beside the tinted shape of a waiting card'],
  ['--text-2', '--plan-cream', 4.5, 'a quiet line on a cream sheet (Friends)'],
  // The house style (G1, 2026-11): plates, the formation, selected rows, the relief band, the map.
  ['--on-plate', '--plate', 4.5, 'text on a plate and the Score'],
  ['--on-plate-2', '--plate', 4.5, 'second line on a plate'],
  ['--wagon-bed-ink', '--wagon-bed', 4.5, 'bed wagon figure'],
  ['--wagon-food-ink', '--wagon-food', 4.5, 'food wagon figure'],
  ['--wagon-go-ink', '--surface', 4.5, 'getting there wagon figure'],
  ['--text', '--select-row', 4.5, 'text on a selected row'],
  ['--action-hover', '--surface-page', 4.5, 'quiet button and See all'],
  ['--action-hover', '--surface', 4.5, 'quiet button on paper'],
  ['--text', '--relief-ground', 4.5, 'a relief height tag ground'],
  ['--text-2', '--relief-ground', 4.5, 'text on the flat side of a relief band'],
  ['--text', '--map-land', 4.5, 'map label on land'],
  ['--text', '--map-water', 4.5, 'map label on water'],
  ['--text', '--world-water', 4.5, 'text near a missing-photo tile'],
  ['--action-text', '--danger', 4.5, 'label on a destructive fill'],
  // Account at reel level (K1): the Plan view in umber.
  ['--on-umber', '--umber-950', 4.5, 'text on the umber Plan view'],
  // The Costs tab (K1, G15 phase 2): money between people, green gets back, red owes.
  ['--money-plus', '--surface', 4.5, 'gets back on paper'],
  ['--money-plus', '--surface-page', 4.5, 'gets back on stone'],
  ['--money-plus', '--plan-sand', 4.5, 'gets back on the trip page sand'],
  ['--money-plus', '--money-plus-wash', 4.5, 'gets back on its own wash'],
  ['--money-minus', '--surface', 4.5, 'owes on paper'],
  ['--money-minus', '--surface-page', 4.5, 'owes on stone'],
  ['--money-minus', '--plan-sand', 4.5, 'owes on the trip page sand'],
  ['--money-minus', '--money-minus-wash', 4.5, 'owes on its own wash'],
  ['--text', '--money-minus-wash', 4.5, 'Settle up on the owes wash'],
  ['--text', '--money-plus-wash', 4.5, 'Settle up on the gets back wash'],
  ['--action-text', '--money-plus', 4.5, 'the All settled tick'],
  ['--on-umber', '--umber-900', 4.5, 'text at the top of the umber glow'],
  // Round 3: the quiet grounds of the Your data and Friends tiles.
  ['--text-2', '--wash-1', 4.5, 'a tile label on the warm wash'],
  ['--text-2', '--wash-2', 4.5, 'a tile label on the cream wash'],
  ['--text-2', '--select-row', 4.5, 'a plan line on the held plan row'],
  // Account as a passport (K1, the account round): doors, rows, small heads.
  ['--text', '--ap-door-trips', 4.5, 'the trip count on its door'],
  ['--text', '--ap-door-saved', 4.5, 'the saved count on its door'],
  ['--plan-cream', '--ap-door-friends', 4.5, 'the friend count on its door'],
  ['--ap-mute', '--r2-tile', 4.5, 'a value on a sand card'],
  ['--rz-mute', '--plan-sand', 4.5, 'a group heading on the ground'],
  ['--umber-700', '--r2-tile', 4.5, 'a quiet pill on a sand card'],
  ['--danger', '--r2-tile', 4.5, 'an error on a sand card'],
  // Plan home at reel level (K1, reel tabs v2): the sand ground, cream, the Style tab.
  ['--text', '--plan-sand', 4.5, 'the question on the sand ground'],
  ['--text-2', '--plan-sand', 4.5, 'second lines on the sand ground'],
  ['--text-3', '--plan-sand', 4.5, 'metadata on the sand ground'],
  ['--text', '--plan-cream', 4.5, 'ink on a cream plate, disc or row'],
  ['--text-2', '--plan-cream', 4.5, 'second lines on cream'],
  ['--text-3', '--plan-cream', 4.5, 'metadata on cream'],
  ['--primary', '--plan-cream', 4.5, 'the cheaper mark and the arrow on cream'],
  ['--action-hover', '--plan-sand', 4.5, 'the Photo credits link on the sand ground'],
  ['--text', '--plan-cream', 4.5, 'the Style button with no style'],
  ['--plan-sand', '--primary', 4.5, 'the Style tab with a style: ground colour on terracotta'],
  ['--primary-press', '--dock-tint', 4.5, 'an understood chip in the typed sheet'],
  ['--primary', '--plan-sand', 4.5, 'the cheaper mark under a quick start'],
  // The trips (K1, reel tabs v2, checkpoint D2+D3): the dark line and its action.
  ['--action-text', '--line-dark', 4.5, 'the dark line: "2 trips ticked", "Lagos hidden"'],
  ['--action-text', '--line-dark-pill', 4.5, 'the action inside the dark line: Compare, Undo'],
];

// Non-text marks against what they sit on, at the 3:1 floor (T438).
const MARKS = [
  ['--dock-mark', '--dock-glass-worst', 'a place icon on the terracotta dock over a white page'],
  ['--dock-dot', '--dock-glass-worst', 'the plan-in-progress dot on the terracotta dock'],
  ['--dock-badge', '--dock-glass-worst', 'the Friends count badge on the terracotta dock'],
  ['--dock-word', '--dock-solid', 'the focus ring on the terracotta dock'],
  ['--focus', '--surface', 'focus ring on a card'],
  ['--focus', '--surface-page', 'focus ring on the page'],
  ['--focus', '--plan-sand', 'focus ring on the sand ground (K1, reel tabs v2)'],
  ['--plan-mark', '--plan-sand', 'an unchosen answer mark on the sand ground (K1, plan flow)'],
  ['--plan-mark', '--plan-cream', 'an unchosen answer mark on cream (K1, plan flow)'],
  ['--focus', '--select-bg', 'focus ring on a selected item'],
  ['--select-border', '--surface', 'selected edge on a card'],
  ['--rate', '--surface', 'rating star on a card'],
  ['--text-3', '--surface', 'switch track, off'],
  ['--action', '--surface', 'switch track, on'],
  // The house style: control edges, the formation's edges, the kinds, the focus on a plate.
  ['--edge', '--surface', 'control edge on paper'],
  ['--edge', '--surface-page', 'control edge on the ground'],
  ['--wagon-go-edge', '--surface', 'getting there wagon edge'],
  ['--wagon-none-edge', '--surface', 'Not yet wagon dashed edge'],
  ['--kind-trails', '--surface-sunken', 'trails mark on the band'],
  ['--kind-beaches', '--surface-sunken', 'beaches mark on the band'],
  ['--kind-lakes', '--surface-sunken', 'lakes mark on the band'],
  ['--kind-mountains', '--surface-sunken', 'mountains mark on the band'],
  ['--kind-cycling', '--surface-sunken', 'cycling mark on the band'],
  ['--focus-on-dark', '--plate', 'focus ring on a plate'],
  ['--map-route', '--map-land', 'route on map land'],
  // T845: the four cost groups' colours, on the cost bar and as dots.
  ['--cost-travel', '--surface', 'flights on the cost bar'],
  ['--cost-around', '--surface', 'getting around on the cost bar'],
  ['--cost-stay', '--surface', 'stay on the cost bar'],
  ['--cost-food', '--surface', 'food on the cost bar'],
];

// Colours that must not be mistaken for each other (T438): CIE76 delta E.
const DISTINCT = [
  ['--action', '--amber-ink', 15, 'a link against a warning'],
  ['--action', '--danger', 15, 'a link against a destructive action'],
  // T845: the cost groups stay apart from each other and from the brown.
  ['--cost-travel', '--cost-around', 15, 'flights against getting around'],
  ['--cost-around', '--cost-stay', 15, 'getting around against stay'],
  ['--cost-stay', '--cost-food', 15, 'stay against food'],
  ['--cost-travel', '--cost-food', 15, 'flights against food'],
  ['--cost-stay', '--action', 15, 'stay against the action brown'],
  ['--cost-food', '--action', 15, 'food against the action brown'],
];

function lab(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const xyz = [
    (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047,
    (r * 0.2126 + g * 0.7152 + b * 0.0722),
    (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883,
  ].map((v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116));
  return [116 * xyz[1] - 16, 500 * (xyz[0] - xyz[1]), 200 * (xyz[1] - xyz[2])];
}
const deltaE = (a, b) => { const [p, q] = [lab(a), lab(b)]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

const all = process.argv.includes('--all');
let fails = 0;
for (const [fg, bg, floor, what] of PAIRS) {
  const r = ratio(resolve(fg), resolve(bg));
  const ok = r >= floor;
  if (!ok) fails++;
  if (all || !ok) console.log(`${ok ? 'PASS' : 'FAIL'}  ${r.toFixed(2)}:1  ${fg} on ${bg}  (${what})`);
}
for (const [fg, bg, what] of MARKS) {
  const r = ratio(resolve(fg), resolve(bg));
  const ok = r >= 3;
  if (!ok) fails++;
  if (all || !ok) console.log(`${ok ? 'PASS' : 'FAIL'}  ${r.toFixed(2)}:1  ${fg} on ${bg}  (${what}, 3:1)`);
}
for (const [a, b, floor, what] of DISTINCT) {
  const d = deltaE(resolve(a), resolve(b));
  const ok = d >= floor;
  if (!ok) fails++;
  if (all || !ok) console.log(`${ok ? 'PASS' : 'FAIL'}  dE ${d.toFixed(1)}  ${a} vs ${b}  (${what}, at least ${floor})`);
}
console.log(`token-contrast: ${PAIRS.length} text pairs, ${MARKS.length} marks, ${DISTINCT.length} distances, ${fails} under the floor`);
process.exit(fails ? 1 : 0);
