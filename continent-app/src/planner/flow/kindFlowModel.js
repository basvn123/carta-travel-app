/**
 * kindFlowModel.js, the maths of Plan home's Custom Trips deck (K1, Plan
 * round 1, owner note 71 b, comp v2's makeDeck; round 1b, owner note 77 f,
 * comp v6-5). Pure, so node tests hold it (tests/kindFlow.test.mjs).
 *
 * Round 1b puts the deck on the browser's own scrolling: the cards stand in
 * a row that scroll-snaps on the centre, so the thumb is followed natively,
 * with iOS momentum ("stroef" in round 1 was our own spring fighting the
 * finger). `pos` is the scroll position in cards (scrollLeft / snap): the
 * card whose index rounds to it is in focus, and each card's 3D pose is
 * drawn from its distance to `pos`. The row has two ends.
 */

/** How many cards stand on each side of the one in focus on a phone. */
export const KF_SIDE = 2;
/** From 1024 px the deck has the room for more on each side. */
export const KF_SIDE_WIDE = 4;
/** A mouse drag at least this long always moves one card, however slow. */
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
  drag: 172,           // px of scroll per card on a phone (deckLayout snap)
  fling: 0.18,         // seconds of a mouse release's speed carried
  flingMax: 3,         // at most this many cards per mouse release
  thumb: 0.22,         // the bar's thumb, as a share of the bar (comp v6-5)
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

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** The deck position, in cards, at a scroll offset: card i is centred at i * snap. */
export function deckPos(scrollLeft, snap) {
  return snap > 0 ? scrollLeft / snap : 0;
}

/** The kind in focus at a deck position: the nearest card, never past an end. */
export function focusAt(pos, n) {
  if (!(n > 0)) return 0;
  return clamp(Math.round(pos), 0, n - 1);
}

/** The scroll offset that centres card i. */
export function scrollFor(i, snap) {
  return Math.max(0, i) * snap;
}

/** Where a key takes the focus: arrows one card, Home and End the ends; null for any other key. */
export function keyTarget(key, at, n) {
  if (!(n > 0)) return null;
  const to = key === 'ArrowRight' ? at + 1 : key === 'ArrowLeft' ? at - 1
    : key === 'Home' ? 0 : key === 'End' ? n - 1 : null;
  return to == null ? null : clamp(to, 0, n - 1);
}

/**
 * Where the bar's thumb stands, as a share of the bar (0 to 1 - thumb): it
 * slides with the scroll, not card by card. One kind: at the start.
 */
export function barThumb(pos, n, thumb = DECK.thumb) {
  if (!(n > 1)) return 0;
  return clamp(pos / (n - 1), 0, 1) * (1 - thumb);
}

/**
 * The sideways shift that takes a card from its place in the row (d * snap
 * from the centre) to where its pose stands (cardPose x): the row is evenly
 * spaced for the snap, the deck draws the far cards closer in.
 */
export function slideX(d, pose, snap) {
  return pose.x - d * snap;
}

/**
 * How the deck spreads in a deck this wide (px): the phone's comp spacing
 * under 640 px; a column from 640 px and a tablet from 760 px show three a
 * side, the tablet further apart; from 1024 px four
 * a side, wider still, so the far cards read as cards, not slivers. The
 * outer card always stays inside the deck. `snap` is the scroll per card:
 * the first neighbour's distance, so it stands where the row puts it.
 */
export function deckLayout(width) {
  if (width >= 1024) return { side: KF_SIDE_WIDE, first: 250, step: 140, snap: 250 };
  if (width >= 760) return { side: 3, first: 200, step: 110, snap: 200 };
  // A desktop column (Plan home's lower half beside Your trips, about 730
  // px at 1440): three a side, drawn closer, so more kinds show.
  if (width >= 640) return { side: 3, first: 190, step: 80, snap: 190 };
  return { side: KF_SIDE, first: DECK.first, step: DECK.step, snap: DECK.first };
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
 * The speed of a mouse drag in cards per second, from its recent pointer
 * samples [{ x, t }] (px, ms), oldest first; only the last 100 ms count, so
 * a hand that stopped before it let go flings nothing. Positive moves the
 * deck on. perCard: px of scroll per card (deckLayout snap).
 */
export function dragVelocity(samples, perCard = DECK.drag) {
  if (!samples || samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  let first = last;
  for (let k = samples.length - 2; k >= 0; k--) {
    if (last.t - samples[k].t > 100) break;
    first = samples[k];
  }
  const dt = last.t - first.t;
  if (dt <= 0) return 0;
  return -((last.x - first.x) / perCard) / (dt / 1000);
}

/**
 * Where the deck settles when a mouse drag lets go (touch scrolls natively):
 * the nearest card after the release speed carries it (at most flingMax
 * cards), and never back on the card it started from when the drag passed
 * the swipe threshold. The caller keeps it between the ends.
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
