/**
 * pickSurprise.js, Verras me's choice (K1, Plan round 1b, comp v6-2, owner
 * notes 77 d and 78): one ready-made trip from the catalogue's cards
 * (lib/journeys.js loadAllJourneyCards) that fits the traveller now. Pure
 * and deterministic for a seed, so it is tested (tests/planSurprise.test.mjs).
 *
 * The three fits, kept simple on purpose:
 *   season  the card's `months` hold next month or one of the two after it;
 *           the nearer the month, the higher the score. The chip names it.
 *   start   never a trip in the start's own town (within OWN_TOWN_KM of the
 *           start's point, or the town's name in the card's place line);
 *           reachable means the card has a gateway airport (`gw`) or lies
 *           in the start's own country (`cc`, by road or rail).
 *   style   a party with children or babies, or with slow walkers, keeps to
 *           the easy kinds (KID_KINDS) and an easy grade (diff 2 or under,
 *           or no grade); every other party fits every kind. The chip names
 *           the style's party kind (who.kind).
 * When the strict pool is thin (under MIN_POOL), the style rule goes first,
 * then the season; never the own-town rule. Each card's chips say only what
 * held for that card, so a relaxed pick shows fewer chips, never a false one.
 *
 * Never the previous pick again until the pool is used up: `seen` carries
 * the ids shown so far; when every card in the pool was seen it starts over,
 * still skipping the one on screen.
 */

export const OWN_TOWN_KM = 30;
export const MIN_POOL = 4;
export const SEASON_SPAN = 3;
export const KID_KINDS = ['city', 'cozy-towns', 'nature-escape', 'culinary', 'beach-week', 'rail', 'island-hopping'];
const EASY_DIFF = 2;

/** A small seeded generator (mulberry32): the same seed, the same picks. */
export function seeded(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function km(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const finite = (p) => Boolean(p) && Number.isFinite(p.lat) && Number.isFinite(p.lon);

/** The months ahead, nearest first: December gives [1, 2, 3]. */
export function monthsAhead(month, span = SEASON_SPAN) {
  return Array.from({ length: span }, (_, i) => ((month + i) % 12) + 1);
}

/**
 * What the pick reads, from the app's own state:
 *   style  the active travel style (lib/travelStyles.js), or null
 *   where  useWhereabouts(): { kind, name, iso2, point }
 *   month  this month, 1 to 12
 */
export function surpriseInputs({ style = null, where = null, month }) {
  const who = style?.who || null;
  const gentle = Boolean(who && ((who.kids || 0) + (who.babies || 0) > 0 || who.kind === 'family' || who.slowWalkers));
  const here = where && where.kind !== 'none' ? where : null;
  return {
    party: who?.kind || null,
    gentle,
    town: here?.name ? String(here.name).trim().toLowerCase() : '',
    iso2: here?.iso2 ? String(here.iso2).toUpperCase() : '',
    point: finite(here?.point) ? here.point : null,
    ahead: monthsAhead(month),
  };
}

/** True when the card is a trip in the start's own town. */
export function inOwnTown(card, inputs) {
  if (inputs.point && finite(card) && km(inputs.point, card) < OWN_TOWN_KM) return true;
  if (!inputs.town || inputs.town.length < 3) return false;
  const line = `${card.sub || ''}`.toLowerCase();
  return line.split(/[\s,()&/]+/).includes(inputs.town) || line === inputs.town;
}

/** How one card fits: { season, reach, style } (each the fact, or null) and a score. */
export function fitOf(card, inputs) {
  const months = Array.isArray(card.months) ? card.months : [];
  const at = inputs.ahead.findIndex((m) => months.includes(m));
  const season = at >= 0 ? inputs.ahead[at] : null;
  const reach = Boolean(card.gw) || (Boolean(inputs.iso2) && card.cc === inputs.iso2);
  const easy = !(Number(card.diff) > EASY_DIFF);
  const style = inputs.party ? (!inputs.gentle || (KID_KINDS.includes(card.type) && easy)) : null;
  const score = (season ? SEASON_SPAN - at : 0) * 2 + (reach ? 2 : 0) + (style ? 1 : 0);
  return { season, reach, style, score };
}

/**
 * The pool, best first: cards with a photo, never in the own town, passing
 * the strictest set of rules that still leaves MIN_POOL cards.
 */
export function surprisePool(cards, inputs) {
  const base = (cards || [])
    .filter((c) => c && c.id && c.hero?.url && !inOwnTown(c, inputs))
    .map((card) => ({ card, fit: fitOf(card, inputs) }));
  const tiers = [
    (f) => f.season && f.reach && f.style !== false,
    (f) => f.season && f.reach,
    (f) => f.reach,
    () => true,
  ];
  for (const keep of tiers) {
    const pool = base.filter((x) => keep(x.fit));
    if (pool.length >= MIN_POOL || keep === tiers[tiers.length - 1]) {
      return pool.sort((a, b) => b.fit.score - a.fit.score || (a.card.id < b.card.id ? -1 : 1));
    }
  }
  return [];
}

/**
 * The next surprise: { card, fit, seen } or null when nothing is there.
 *   seed   any number; the same seed and `seen` give the same pick
 *   seen   ids shown so far (the last one is on screen now)
 * The better a card fits, the likelier it comes first (weight = score + 1).
 */
export function pickSurprise(cards, inputs, { seed = 1, seen = [] } = {}) {
  const pool = surprisePool(cards, inputs);
  if (!pool.length) return null;
  const last = seen[seen.length - 1] || null;
  let shown = new Set(seen.filter((id) => pool.some((x) => x.card.id === id)));
  let open = pool.filter((x) => !shown.has(x.card.id));
  if (!open.length) {
    shown = new Set();
    open = pool.filter((x) => x.card.id !== last);
    if (!open.length) open = pool;
  }
  const rand = seeded(seed);
  const total = open.reduce((s, x) => s + x.fit.score + 1, 0);
  let r = rand() * total;
  let pick = open[open.length - 1];
  for (const x of open) {
    r -= x.fit.score + 1;
    if (r < 0) { pick = x; break; }
  }
  return { card: pick.card, fit: pick.fit, seen: [...shown, pick.card.id] };
}
