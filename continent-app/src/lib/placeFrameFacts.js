/*
 * The four facts on a page's pane (K1, Explore's final round, lane P; comp
 * v2, .x-q). Pure: the page hands in what the data holds, this picks the
 * first four that are there. A fact without data gives no tile and the row
 * closes up; nothing is filled in.
 *
 *   placeFacts(input, t, lang) -> [{ key, icon, value, label }]
 *   topFacts(cells, 4)         -> an outdoor page's first four with a value
 *
 * A place's order goes from what sets it apart to what every place has: no
 * cars, its height, a day of sights, the warmth of its best month, the best
 * months, the walk past the sights, a walk nearby, how busy it is.
 */
export const FRAME_FACTS = 4;
/** From here the height says something about a place. */
export const HIGH_PLACE_M = 1000;

const fin = (v) => typeof v === 'number' && Number.isFinite(v);

/** A walk's own name stands under its length only while it fits the tile. */
const SHORT_NAME = 11;

/** The best month to show a temperature for: the warmest of the best ones. */
export function warmestOf(normals, best) {
  if (!Array.isArray(normals) || normals.length !== 12 || !best?.length) return null;
  let top = null;
  for (const m of best) {
    const hi = Number(normals[m - 1]?.[0]);
    if (Number.isFinite(hi) && (!top || hi > top.c)) top = { month: m, c: hi };
  }
  return top;
}

/** The walk to name: the best rated one a day holds (2 to 12 km). */
export function namedWalk(hiking) {
  const fits = (hiking || []).filter((h) => h?.name && !h.stage && fin(h.km_len) && h.km_len >= 2 && h.km_len <= 12);
  return fits.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))[0] || null;
}

export function placeFacts({
  carFree = false, isVillage = false, elevM = null, visitH = null, normals = null, best = null,
  bestText = '', walkKm = null, hiking = null, crowdTier = '', noCar = false,
} = {}, t, lang = 'en') {
  const n1 = (v, d = 1) => Number(v).toLocaleString(lang, { maximumFractionDigits: d });
  const monthName = (m) => {
    try { return new Intl.DateTimeFormat(lang, { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, m - 1, 15))); } catch { return String(m); }
  };
  const warm = warmestOf(normals, best);
  const walk = namedWalk(hiking);
  const sights = fin(visitH) && visitH > 0
    && { key: 'sights', icon: 'clock', value: t('xp.f.hours', { n: n1(Math.max(0.5, Math.round(visitH * 2) / 2)) }), label: t('xp.f.toSee') };
  const bestTime = bestText && { key: 'best', icon: 'calendar', value: bestText, label: t('xp.f.best') };
  const own = [
    carFree && { key: 'carfree', icon: 'car', value: t('xp.f.carFree'), label: t(isVillage ? 'xp.f.village' : 'xp.f.centre') },
    fin(elevM) && elevM >= HIGH_PLACE_M && { key: 'high', icon: 'mountain', value: `${Math.round(elevM).toLocaleString(lang)} m`, label: t('xp.f.height') },
  ].filter(Boolean);
  // With two facts nobody else has, what every place has steps back.
  const special = own.length > 1;
  return [
    ...own,
    !special && sights,
    warm && { key: 'warm', icon: 'sun', value: `${Math.round(warm.c)}°`, label: monthName(warm.month) },
    !special && bestTime,
    fin(walkKm) && walkKm > 0 && { key: 'walk', icon: 'boot', value: `${n1(walkKm)} km`, label: t('xp.f.onFoot') },
    walk && { key: 'hike', icon: 'boot', value: `${n1(walk.km_len)} km`, label: walk.name.length <= SHORT_NAME ? walk.name : t('xp.f.hike') },
    special && bestTime,
    crowdTier && { key: 'crowds', icon: 'friends', value: crowdTier, label: t('xp.f.crowds') },
    noCar && !carFree && { key: 'nocar', icon: 'bus', value: t('xp.f.noCar'), label: t('xp.f.doable') },
    special && sights,
  ].filter(Boolean).slice(0, FRAME_FACTS);
}

/** An outdoor page's cells in its own order: the first four that hold a value. */
export function topFacts(cells, max = FRAME_FACTS) {
  return (cells || []).filter((c) => c && c.value != null && c.value !== '').slice(0, max);
}

/** Hours and minutes as the comp writes them ("4 u 55", "30 u"), to 5 min. */
export function clockText(min, t) {
  if (!fin(min) || min <= 0) return '';
  const r = Math.max(5, Math.round(min / 5) * 5);
  const h = Math.floor(r / 60);
  const m = r % 60;
  if (!h) return `${m} min`;
  return m ? t('xp.f.hm', { h, m: String(m).padStart(2, '0') }) : t('xp.f.h', { n: h });
}

/** "Sentiero Verde Azzurro: Riomaggiore - Monterosso" is a walk and the two
 *  ends of it: the page's name and its line. Anything else stays whole. */
export function splitRouteName(name) {
  const m = String(name || '').match(/^([^:]{4,}): ([^:]+?)(?: - | – | to )([^:]+)$/);
  if (!m || / - | – | to /.test(m[3])) return null;
  return { name: m[1].trim(), from: m[2].trim(), to: m[3].trim() };
}
