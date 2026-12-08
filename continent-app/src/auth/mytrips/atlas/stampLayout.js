/**
 * The photo stamps on Saved's plate (K1, `mytrips-saved-map.png`): which
 * saves show as a stamp, and where each stands so no two overlap and every
 * one can be tapped. Pure, so the rules are tested without a browser.
 */

// A stamp on screen: the paper (--mt-save-stamp-w) and its photo with the name under it.
export const STAMP = Object.freeze({ w: 70, h: 71 });

/**
 * The saves that show as stamps, most wanted first.
 *   pins   [{ key, cc, img }] in the list's order
 *   all    every save with a photo (a country is picked, the plate is zoomed
 *          in, or there are only a few)
 *   first  a key that leads (the chosen pin)
 * Without `all` it is one save a country, the countries with the most saves
 * first: the opening view names where the saves are, the rest stay dots.
 */
export function pickStamps(pins, { all = false, first = '' } = {}) {
  const withPhoto = pins.filter((p) => p.img);
  let out;
  if (all) out = withPhoto;
  else {
    const per = new Map();
    pins.forEach((p) => per.set(p.cc, (per.get(p.cc) || 0) + 1));
    const lead = new Map();
    withPhoto.forEach((p) => { if (p.key === first || !lead.has(p.cc)) lead.set(p.cc, p); });
    out = [...lead.values()].sort((a, b) => per.get(b.cc) - per.get(a.cc));
  }
  return first ? [...out].sort((a, b) => (b.key === first) - (a.key === first)) : out;
}

/** How many stamps a plate of this size holds with room to fan out. */
export const stampRoom = (w, h, gap = 6) => Math.max(1, Math.floor(((w * h) / ((STAMP.w + gap) * (STAMP.h + gap))) * 0.45));

/**
 * The spots that stand clear of every earlier kept one, as indexes. Where
 * the plate's edge leaves no room to fan out, the later stamp stays a dot.
 */
export function apart(spots) {
  const kept = [];
  spots.forEach((s, i) => {
    if (!kept.some((j) => Math.abs(spots[j].x - s.x) < STAMP.w && Math.abs(spots[j].y - s.y) < STAMP.h)) kept.push(i);
  });
  return kept;
}

/**
 * The stamps that still stand near their own place after fanning out, as
 * indexes: one pushed further than `far` px would name the wrong spot on the
 * map, so it gives way (its save joins a neighbour's number). `keep` is an
 * index that always stays (the chosen one).
 */
export function nearHome(spots, homes, { far = STAMP.w * 0.8, keep = -1 } = {}) {
  return spots.map((s, i) => i).filter((i) => i === keep || Math.hypot(spots[i].x - homes[i].x, spots[i].y - homes[i].y) <= far);
}

/**
 * The saves without a stamp of their own join the stamp that stands for
 * them, so the plate has no stray dots (the owner's note 6 on checkpoint F).
 *   loose   [{ x, y, cc }] in px
 *   stamps  [{ x, y, tx, ty, cc }] where each stands (x, y) and where its
 *           place really is (tx, ty)
 *   byCountry  the opening view: a stamp stands for its whole country
 *   reach   else a save joins the nearest stamp this close, in px
 * Returns { counts } the saves each stamp stands for, itself included, and
 * { rest } the indexes of the saves no stamp took.
 */
export function gather(loose, stamps, { byCountry = false, reach = STAMP.w * 1.2 } = {}) {
  const counts = stamps.map(() => 1);
  const rest = [];
  loose.forEach((p, i) => {
    let best = -1;
    let bestD = Infinity;
    stamps.forEach((s, j) => {
      const d = Math.min(Math.hypot(s.x - p.x, s.y - p.y), Math.hypot(s.tx - p.x, s.ty - p.y));
      const mine = byCountry && p.cc && s.cc === p.cc;
      if ((mine || d <= reach) && (mine ? d - 1e6 : d) < bestD) { best = j; bestD = mine ? d - 1e6 : d; }
    });
    if (best < 0) rest.push(i); else counts[best] += 1;
  });
  return { counts, rest };
}

/**
 * Saves that stand on nearly one spot show as one pin with their number.
 *   pts  [{ x, y }] in px.  Returns [{ x, y, n, lead }] (lead: the first one's index).
 */
export function mergePins(pts, gap = 18) {
  const out = [];
  pts.forEach((p, i) => {
    const g = out.find((o) => Math.hypot(o.x - p.x, o.y - p.y) < gap);
    if (g) g.n += 1; else out.push({ x: p.x, y: p.y, n: 1, lead: i });
  });
  return out;
}

/**
 * Pushes overlapping stamps apart and keeps each inside the box.
 *   spots  [{ x, y }] the centres in px
 *   box    { w, h } the plate in px
 *   keep   { w, h } a corner at the top right left free (the zoom discs)
 * Returns the new centres, in the same order.
 */
export function fanOut(spots, box, { gap = 10, keep = null } = {}) {
  const out = spots.map((s) => ({ x: s.x, y: s.y }));
  const hw = STAMP.w / 2;
  const hh = STAMP.h / 2;
  const clamp = (s) => {
    s.y = Math.min(Math.max(s.y, hh + gap), Math.max(hh + gap, box.h - hh - gap));
    const right = keep && s.y - hh < keep.h ? box.w - keep.w : box.w;
    s.x = Math.min(Math.max(s.x, hw + gap), Math.max(hw + gap, right - hw - gap));
  };
  out.forEach(clamp);
  for (let pass = 0; pass < 200; pass += 1) {
    let moved = false;
    for (let i = 0; i < out.length; i += 1) {
      for (let j = i + 1; j < out.length; j += 1) {
        const a = out[i];
        const b = out[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const ox = STAMP.w + gap - Math.abs(dx);
        const oy = STAMP.h + gap - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        // Apart along the shorter way; two on one spot part sideways.
        if (ox <= oy) { const s = ((dx >= 0 ? 1 : -1) * ox) / 2; a.x -= s; b.x += s; } else { const s = ((dy >= 0 ? 1 : -1) * oy) / 2; a.y -= s; b.y += s; }
      }
    }
    out.forEach(clamp);
    if (!moved) break;
  }
  return out;
}
