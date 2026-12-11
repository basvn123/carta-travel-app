/**
 * The pure parts of the Kosten tab's redesign (K1 trip overview, phase 5a,
 * comp v4 sections 3 and 4): the figure's cents, the trail's share, the
 * list by day, what each category took and where its bubble sits. No React,
 * no i18n, so tests/costsOverview.test.mjs checks them in node.
 */

/**
 * "€ 384,10" as ["€ 384", ",10"]: the cents are drawn smaller. A figure
 * with no two-digit decimals stays whole.
 */
export function splitCents(text) {
  const s = String(text || '');
  const m = s.match(/^(.*\d)([.,]\d{2})(\D*)$/);
  return m ? [m[1], m[2] + m[3]] : [s, ''];
}

/** The paid share of the estimate on the trail, 0 to 1 (full once over it). */
export function trailShare(paidCents, estCents) {
  if (!(estCents > 0)) return 0;
  return Math.max(0, Math.min(1, (Number(paidCents) || 0) / estCents));
}

/**
 * Rows (newest day first, as useTripCosts sorts them) in their days:
 * [{ day, rows, cents }], `cents` each row's whole cost added up.
 * `isTop(row)`, when given, marks the line just saved: it becomes the first
 * line and its day the first day, so the save lands on top, lit (decision
 * phase 2 point 3), whatever time the other lines of that day carry.
 */
export function rowsByDay(rows, isTop) {
  const out = [];
  const at = new Map();
  (rows || []).forEach((r) => {
    const day = r.day || '';
    if (!at.has(day)) { at.set(day, out.length); out.push({ day, rows: [], cents: 0 }); }
    const g = out[at.get(day)];
    g.rows.push(r);
    g.cents += Math.round(Number(r.cents) || 0);
  });
  if (typeof isTop === 'function') {
    const gi = out.findIndex((g) => g.rows.some(isTop));
    if (gi >= 0) {
      const g = out[gi];
      const ri = g.rows.findIndex(isTop);
      g.rows.unshift(...g.rows.splice(ri, 1));
      out.unshift(...out.splice(gi, 1));
    }
  }
  return out;
}

/**
 * The category a paid line of paidSoFar() counts under: a row's own
 * category, a plan part's kind ('travel', 'stay', the parts a row can be
 * about) by its key.
 */
export function lineCategory(key) {
  const k = String(key || '');
  if (k.startsWith('cat:')) return k.slice(4) || 'other';
  if (k.startsWith('stay')) return 'stay';
  if (k === 'travel') return 'travel';
  if (k === 'around') return 'transport';
  if (k === 'food') return 'food';
  return 'other';
}

/** What each category took, largest first: [{ cat, cents, share }] (share 0 to 1). */
export function spendByCategory(lines) {
  const by = new Map();
  (lines || []).forEach((l) => {
    const c = Math.round(Number(l.paidCents) || 0);
    if (c <= 0) return;
    const cat = lineCategory(l.key);
    by.set(cat, (by.get(cat) || 0) + c);
  });
  const total = [...by.values()].reduce((n, c) => n + c, 0);
  return [...by.entries()].map(([cat, cents]) => ({ cat, cents, share: total ? cents / total : 0 }))
    .sort((a, b) => b.cents - a.cents);
}

const overlapsRect = (cx, cy, r, b) => {
  const nx = Math.max(b.x, Math.min(cx, b.x + b.w));
  const ny = Math.max(b.y, Math.min(cy, b.y + b.h));
  return Math.hypot(cx - nx, cy - ny) < r;
};
const rectsMeet = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Bubbles for the categories (the owner's pick A): a circle's area is its
 * amount, the largest at the left and the rest packed beside it, inside
 * `w` by `h`. A bubble smaller than `textR` carries its icon only and its
 * amount and name stand beside it (`label`: { side, x, y, w, h }).
 *   items  [{ cents, ... }] largest first (spendByCategory())
 * -> [{ ...item, x, y, r, label }] centres in px, or [] with nothing spent
 */
export function bubbleLayout(items, { w, h, gap = 4, minR = 15, textR = 34, labelW = 64, labelH = 30, step = 2 } = {}) {
  const list = (items || []).filter((x) => x.cents > 0);
  if (!list.length || !(w > 0) || !(h > 0)) return [];
  const max = list[0].cents;
  const tryPlace = (R) => {
    const placed = [];
    const labels = [];
    for (const it of list) {
      const r = Math.max(minR, R * Math.sqrt(it.cents / max));
      if (2 * r > h || 2 * r > w) return null;
      if (!placed.length) { placed.push({ ...it, r, x: r + 1, y: h / 2, label: null }); continue; }
      const small = r < textR;
      let best = null;
      for (let x = r; x <= w - r; x += step) {
        for (let y = r; y <= h - r; y += step) {
          let near = Infinity;
          let ok = true;
          for (const p of placed) {
            const d = Math.hypot(p.x - x, p.y - y) - p.r - r;
            if (d < gap) { ok = false; break; }
            if (d < near) near = d;
          }
          if (!ok || labels.some((b) => overlapsRect(x, y, r + gap, b))) continue;
          let label = null;
          if (small) {
            const ly = Math.max(0, Math.min(h - labelH, y - labelH / 2));
            const right = { side: 'right', x: x + r + 4, y: ly, w: labelW, h: labelH };
            const left = { side: 'left', x: x - r - 4 - labelW, y: ly, w: labelW, h: labelH };
            const free = (b) => b.x >= 0 && b.x + b.w <= w && !placed.some((p) => overlapsRect(p.x, p.y, p.r, b)) && !labels.some((o) => rectsMeet(o, b));
            label = free(right) ? right : free(left) ? left : null;
            if (!label) continue;
          }
          // Close to what stands already, a little to the left: one cluster.
          const score = near + 0.06 * x;
          if (!best || score < best.score) best = { x, y, score, label };
        }
      }
      if (!best) return null;
      placed.push({ ...it, r, x: best.x, y: best.y, label: best.label });
      if (best.label) labels.push(best.label);
    }
    return placed;
  };
  let R = Math.min(h / 2, w * 0.24);
  for (let i = 0; i < 14; i += 1) {
    const out = tryPlace(R);
    if (out) return out;
    R *= 0.9;
  }
  return [];
}

const dateOf = (iso) => {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
};
const upFirst = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** A day's heading words: "Today" and "Thu 10 Dec", or "Wednesday" and "9 Dec". */
export function dayHeading(iso, todayIso, lang, t) {
  const d = dateOf(iso);
  if (!d) return { label: '', sub: '' };
  try {
    if (iso === todayIso) {
      return { label: t('sp.tabToday'), sub: new Intl.DateTimeFormat(lang, { weekday: 'short', day: 'numeric', month: 'short' }).format(d).replace(/\./g, '') };
    }
    return {
      label: upFirst(new Intl.DateTimeFormat(lang, { weekday: 'long' }).format(d)),
      sub: new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(d).replace(/\./g, ''),
    };
  } catch {
    return { label: iso, sub: '' };
  }
}
