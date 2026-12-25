/**
 * dayStrip.js, the trip page's day strip as data (K1, reel tabs v2,
 * checkpoint D2+D3, owner note 10: the town names tied visually to the days
 * they cover). Pure, so a node test holds it.
 *
 * A trip of N nights has N + 1 days. Each stop covers its own nights' days;
 * the day the trip moves on is the next stop's first day. The last day is
 * the way home and belongs to no town's nights.
 *
 *   stopDetails   [{ nights, dest: { city } }] in trip order
 *   startIso      the first day, 'YYYY-MM-DD', or '' (days then carry no date)
 *   -> { days: [{ n, iso, stop }], brackets: [{ from, to, city, nights, stop }],
 *        travel: [{ day, from, to }] }   from and to are day numbers, 1-based;
 *        a travel day's from and to are stop indexes (-1 is home)
 */
const DAY_MS = 86400000;

/**
 * What fits under a town's days, whole: the first of the labels, longest first,
 * that is no wider than the room. The last one (the moon) is the smallest and
 * the way out: an empty bracket reads as something missing (owner, 2026-12-25).
 */
export function labelThatFits(widths, room) {
  const i = widths.findIndex((w) => w > 0 && w <= room);
  return i < 0 ? widths.length - 1 : i;
}

function isoPlus(iso, n) {
  if (!iso) return '';
  const d = new Date(Date.parse(`${iso}T12:00:00Z`) + n * DAY_MS);
  return d.toISOString().slice(0, 10);
}

export function dayStrip(stopDetails, startIso = '') {
  const stops = (stopDetails || []).map((s) => ({ city: s?.dest?.city || '', nights: Math.max(0, Math.round(Number(s?.nights) || 0)) }));
  const total = stops.reduce((sum, s) => sum + s.nights, 0);
  const brackets = [];
  const travel = [];
  const owner = [];
  let at = 1;
  stops.forEach((s, i) => {
    if (!s.nights) return;
    brackets.push({ from: at, to: at + s.nights - 1, city: s.city, nights: s.nights, stop: i });
    travel.push({ day: at, from: brackets.length > 1 ? brackets[brackets.length - 2].stop : -1, to: i });
    for (let d = at; d < at + s.nights; d++) owner[d] = i;
    at += s.nights;
  });
  const days = [];
  for (let n = 1; n <= total + (total ? 1 : 0); n++) days.push({ n, iso: isoPlus(startIso, n - 1), stop: owner[n] ?? null });
  if (total) travel.push({ day: total + 1, from: brackets[brackets.length - 1].stop, to: -1 });
  return { days, brackets, travel };
}
