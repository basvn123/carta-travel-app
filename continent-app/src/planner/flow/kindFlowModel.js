/**
 * kindFlowModel.js, the maths of Plan home's Custom Trips deck (K1, Plan
 * round 1b, owner note 77 f; the all-tabs polish round, owner note 86 (7),
 * comp final-03). Pure, so node tests hold it (tests/kindFlow.test.mjs).
 *
 * Round 1b puts the deck on the browser's own scrolling: the cards stand in
 * a row that scroll-snaps on the centre, so the thumb is followed natively,
 * with iOS momentum ("stroef" in round 1 was our own spring fighting the
 * finger). `pos` is the scroll position in cards (scrollLeft / snap): the
 * card whose index rounds to it is in focus, and each card's size is drawn
 * from its distance to `pos`. The row has two ends. The cards stand flat:
 * the turn, the depth and the zoom of round 1 put the photo on a layer of
 * its own on iPhones, over the kind's name (owner note 86).
 */

/** A mouse drag at least this long always moves one card, however slow. */
export const KF_SWIPE_PX = 40;
/** Below this a press is a tap, not a drag. */
export const KF_TAP_PX = 8;

/** The deck as the owner approved it (comp final-03). */
export const DECK = Object.freeze({
  w: 280,              // a card, px
  h: 372,
  snap: 268,           // px from one card's centre to the next: they tuck 12 px under
  snapColumn: 236,     // the same in a desktop column, so both neighbours stand inside it
  shrink: 0.1,         // scale lost per card from the centre, over the first two: the next ones hide behind the neighbours
  fling: 0.18,         // seconds of a mouse release's speed carried
  flingMax: 3,         // at most this many cards per mouse release
  thumb: 0.22,         // the bar's thumb, as a share of the bar
});

/** The kinds of the journey index that carry a photo: [{ slug, n, name, hero }]. */
export function kindsFrom(index) {
  return (index?.types || []).filter((tp) => tp?.slug && tp.hero?.url)
    .map((tp) => ({ slug: tp.slug, n: tp.n, name: tp.name || '', hero: tp.hero }));
}

/**
 * The months a kind is at its best in Europe, for "Nu het seizoen" on its
 * card. Only the kinds the weather decides are listed; a city break, small
 * towns, food, hostels, trains and road trips have no one season.
 */
const KIND_MONTHS = {
  'winter-sports': [12, 1, 2, 3],
  hiking: [4, 5, 6, 7, 8, 9, 10],
  cycling: [4, 5, 6, 7, 8, 9, 10],
  'trail-running': [4, 5, 6, 7, 8, 9, 10],
  pilgrim: [4, 5, 6, 9, 10],
  'nature-escape': [5, 6, 7, 8, 9],
  'island-hopping': [5, 6, 7, 8, 9],
  'water-sports': [6, 7, 8, 9],
  'beach-week': [6, 7, 8, 9],
};

/** Whether `month` (1 to 12) is that kind's season. */
export function inSeason(slug, month) {
  return Boolean(KIND_MONTHS[slug]?.includes(month));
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
 * The scroll per card in a deck this wide (px): the comp's on a phone and a
 * tablet; closer in a desktop column (Plan home's lower half beside Your
 * trips, about 730 px at 1440), where three whole cards fit.
 */
export function deckLayout(width) {
  const column = width >= 640 && width < 760;
  return { snap: column ? DECK.snapColumn : DECK.snap, column };
}

/**
 * A card at signed offset d (in cards) from the centre: its scale and its
 * stacking order, the centre whole and on top. In a column the third card
 * fades out, so no sliver of it shows at the neighbours' round corners.
 */
export function cardPose(d, { column = false } = {}) {
  const a = Math.abs(d);
  return { scale: 1 - Math.min(a, 2) * DECK.shrink, layer: 100 - Math.round(Math.min(a, 9) * 10), opacity: column ? clamp((1.9 - a) / 0.3, 0, 1) : 1 };
}

/**
 * The speed of a mouse drag in cards per second, from its recent pointer
 * samples [{ x, t }] (px, ms), oldest first; only the last 100 ms count, so
 * a hand that stopped before it let go flings nothing. Positive moves the
 * deck on. perCard: px of scroll per card (deckLayout snap).
 */
export function dragVelocity(samples, perCard = DECK.snap) {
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
