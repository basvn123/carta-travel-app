/**
 * kindFlowModel.js, the maths of Plan home's Custom Trips deck (K1, Plan
 * round 1, owner note 71 b, comp v2's makeDeck). Pure, so node tests hold it
 * (tests/kindFlow.test.mjs).
 *
 * The kinds stand in a ring of cards. `pos` is a real number: the card whose
 * index rounds to it (modulo the ring) is in focus, and a drag moves `pos`
 * continuously, so the cards follow the finger and a spring settles them on
 * a whole card. A swipe never meets an end.
 */

/** How many cards stand on each side of the one in focus on a phone. */
export const KF_SIDE = 2;
/** From 1024 px the deck has the room for more on each side. */
export const KF_SIDE_WIDE = 4;
/** A drag at least this long always moves one card, however slow. */
export const KF_SWIPE_PX = 40;
/** Below this a press is a tap, not a drag. */
export const KF_TAP_PX = 8;

/** The deck as the owner approved it (comp v2, makeDeck). */
export const DECK = Object.freeze({
  w: 248,              // a card, px
  h: 350,
  photo: 1.3,          // the photo is this much wider than its card, so it can pan
  first: 172,          // px from the centre to the first neighbour
  step: 70,            // px between the neighbours after it
  depth: 140,          // px back per step
  tilt: 24,            // degrees turned per step
  tiltMax: 1.6,        // steps after which the turn stops growing
  shrink: 0.12,        // scale lost per step
  shrinkMax: 2.2,      // steps after which a card stops shrinking
  pan: 11,             // percent the photo shifts per step
  shade: 0.34,         // shade per step on a side card
  shadeMax: 0.55,
  drag: 172,           // px of finger travel per card
  fling: 0.18,         // seconds of release speed carried
  flingMax: 3,         // at most this many cards per release
  stiffness: 170,      // the settle spring: a little overshoot
  damping: 20,
});

/** The photo's drawn width on a card, px: what `sizes` tells the browser. */
export const DECK_PHOTO_W = Math.round(DECK.w * DECK.photo);

/** The kinds of the journey index that carry a photo: [{ slug, n, name, hero }]. */
export function kindsFrom(index) {
  return (index?.types || []).filter((tp) => tp?.slug && tp.hero?.url)
    .map((tp) => ({ slug: tp.slug, n: tp.n, name: tp.name || '', hero: tp.hero }));
}

/** Where the deck opens: the season's kind, else the first. */
export function startIndex(kinds, slug) {
  return Math.max(0, (kinds || []).findIndex((k) => k.slug === slug));
}

/** The next focus one step along the ring (dir 1 or -1). */
export function stepFocus(focus, dir, n) {
  if (!(n > 0)) return 0;
  return (((focus + dir) % n) + n) % n;
}

/** The kind in focus at a deck position. */
export function focusAt(pos, n) {
  if (!(n > 0)) return 0;
  return ((Math.round(pos) % n) + n) % n;
}

/** Card i's signed distance from the deck position, the short way round the ring. */
export function ringOffset(i, pos, n) {
  if (!(n > 0)) return 0;
  const d = (((i - pos) % n) + n) % n;
  return d > n / 2 ? d - n : d;
}

/** The deck position that brings card i to the centre the short way. */
export function positionFor(i, pos, n) {
  return Math.round(pos + ringOffset(i, pos, n));
}

/** The indexes drawn, left to right, the focus in the middle. */
export function windowOf(n, focus, side = KF_SIDE) {
  if (!(n > 0)) return [];
  if (n <= side * 2 + 1) return Array.from({ length: n }, (_, i) => i);
  const out = [];
  for (let d = -side; d <= side; d++) out.push(stepFocus(focus, d, n));
  return out;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * How the deck spreads in a deck this wide (px): the phone's comp spacing
 * under 760 px; a tablet shows three a side further apart; from 1024 px four
 * a side, wider still, so the far cards read as cards, not slivers. The
 * outer card always stays inside the deck.
 */
export function deckLayout(width) {
  if (width >= 1024) return { side: KF_SIDE_WIDE, first: 250, step: 140 };
  if (width >= 760) return { side: 3, first: 200, step: 110 };
  return { side: KF_SIDE, first: DECK.first, step: DECK.step };
}

/**
 * Where a card stands at signed offset d from the centre. `flat` (reduced
 * motion) keeps the places and sizes but drops the turn, the depth and the
 * photo's shift. `side` is how many cards stand on each side; the next one
 * fades in as it arrives. `first` and `step` come from deckLayout.
 *
 *   x, z     px;  turn  degrees about the vertical axis;  scale
 *   shade    0 to shadeMax over the photo;  pan  percent the photo shifts
 *   label    the name's opacity;  cue  the open disc's opacity
 *   opacity  the card's;  layer  its stacking order (the centre on top)
 */
export function cardPose(d, { flat = false, side = KF_SIDE, first = DECK.first, step = DECK.step } = {}) {
  const a = Math.abs(d);
  const s = Math.sign(d);
  const x = s * (a < 1 ? a * first : first + (a - 1) * step);
  return {
    x,
    z: flat ? 0 : -a * DECK.depth,
    turn: flat ? 0 : -clamp(d, -DECK.tiltMax, DECK.tiltMax) * DECK.tilt,
    scale: 1 - Math.min(a, DECK.shrinkMax) * DECK.shrink,
    shade: Math.min(DECK.shadeMax, a * DECK.shade),
    pan: flat ? 0 : -d * DECK.pan,
    label: Math.max(0, 1 - a * 1.4),
    cue: Math.max(0, 1 - a * 2),
    opacity: clamp((side + 0.6 - a) / 0.5, 0, 1),
    layer: 100 - Math.round(a * 10),
  };
}

/**
 * One step of the settle spring (stiffness 170, damping 20: a little
 * overshoot). dt in seconds; a long frame is split into small steps so the
 * spring never blows up after a stall. Returns the new pos and vel, and done
 * once it rests on the target.
 */
export function springStep(pos, vel, target, dt = 1 / 60) {
  let p = pos;
  let v = vel;
  let left = Math.min(dt, 0.1);
  while (left > 1e-9) {
    const h = Math.min(left, 1 / 120);
    const f = -DECK.stiffness * (p - target) - DECK.damping * v;
    v += f * h;
    p += v * h;
    left -= h;
  }
  if (Math.abs(p - target) < 0.0008 && Math.abs(v) < 0.001) return { pos: target, vel: 0, done: true };
  return { pos: p, vel: v, done: false };
}

/**
 * The speed of a drag in cards per second, from its recent pointer samples
 * [{ x, t }] (px, ms), oldest first; only the last 100 ms count, so a finger
 * that stopped before it let go flings nothing. Positive moves the deck on.
 */
export function dragVelocity(samples) {
  if (!samples || samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  let first = last;
  for (let k = samples.length - 2; k >= 0; k--) {
    if (last.t - samples[k].t > 100) break;
    first = samples[k];
  }
  const dt = last.t - first.t;
  if (dt <= 0) return 0;
  return -((last.x - first.x) / DECK.drag) / (dt / 1000);
}

/**
 * Where the deck settles when the finger lets go: the nearest card after
 * the release speed carries it (at most flingMax cards), and never back on
 * the card it started from when the drag passed the swipe threshold.
 *   pos   the deck position now;  vel  cards per second
 *   from  the whole position the drag started on;  dx  px the finger moved
 */
export function releaseTarget({ pos, vel = 0, from, dx = 0 }) {
  let t = Math.round(pos + clamp(vel * DECK.fling, -DECK.flingMax, DECK.flingMax));
  if (from != null) {
    t = clamp(t, from - DECK.flingMax, from + DECK.flingMax);
    if (t === from) t = from + swipeDir(dx);
  }
  return t;
}

/** A horizontal drag as a step: left brings the next kind, right the one before. */
export function swipeDir(dx, min = KF_SWIPE_PX) {
  if (dx <= -min) return 1;
  if (dx >= min) return -1;
  return 0;
}
