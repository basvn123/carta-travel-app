/**
 * kindFlowModel.js, the maths of Plan home's cover-flow (K1, reel tabs v2,
 * checkpoint C). Pure, so node tests hold it (tests/kindFlow.test.mjs).
 *
 * The row shows the kind in focus opened wide and two slivers on each side;
 * the kinds run in a ring, so there are always five (fewer kinds: all of
 * them) and a swipe never meets an end.
 */

/** How many slivers stand on each side of the open one. */
export const KF_SIDE = 2;
/** From 1024 px the row spans the page's content width, so five stand on each side (K1 note 14). */
export const KF_SIDE_WIDE = 5;
/** A drag shorter than this is a tap, not a swipe. */
export const KF_SWIPE_PX = 40;

/** The kinds of the journey index that carry a photo: [{ slug, n, name, hero }]. */
export function kindsFrom(index) {
  return (index?.types || []).filter((tp) => tp?.slug && tp.hero?.url)
    .map((tp) => ({ slug: tp.slug, n: tp.n, name: tp.name || '', hero: tp.hero }));
}

/** Where the row opens: the season's kind, else the first. */
export function startIndex(kinds, slug) {
  return Math.max(0, (kinds || []).findIndex((k) => k.slug === slug));
}

/** The next focus one step along the ring (dir 1 or -1). */
export function stepFocus(focus, dir, n) {
  if (!(n > 0)) return 0;
  return (((focus + dir) % n) + n) % n;
}

/** The indexes drawn, left to right, the focus in the middle. */
export function windowOf(n, focus, side = KF_SIDE) {
  if (!(n > 0)) return [];
  if (n <= side * 2 + 1) return Array.from({ length: n }, (_, i) => i);
  const out = [];
  for (let d = -side; d <= side; d++) out.push(stepFocus(focus, d, n));
  return out;
}

/** 0 the open sliver, 1 its neighbours, 2 the rest (the ring's short way). */
export function sliverLevel(i, focus, n) {
  if (!(n > 0)) return 0;
  const d = Math.abs(i - focus) % n;
  return Math.min(2, Math.min(d, n - d));
}

/** A horizontal drag as a step: left brings the next kind, right the one before. */
export function swipeDir(dx, min = KF_SWIPE_PX) {
  if (dx <= -min) return 1;
  if (dx >= min) return -1;
  return 0;
}
