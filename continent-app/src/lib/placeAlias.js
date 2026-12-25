/**
 * One place, one page: the ids of retired pages (ROADMAP D15).
 *
 * Nine places had two pages. The second page is gone from the catalogue and
 * its id lives on in config/place-aliases.json with the page that stands for
 * it. Ids come in from outside at a few edges, and each edge resolves them
 * once with the functions here: the address, share links, the device's
 * storage (lib/placeBoot.js), every database answer (lib/supabaseClient.js),
 * the catalogue files (lib/bootIndex.js) and the server functions. Behind
 * those edges the app only ever sees kept ids.
 *
 * pipeline/place_alias.py reads the same file. Pure, no window: the Pages
 * Functions and the build scripts import it too.
 */
import MAP from '../../config/place-aliases.json' with { type: 'json' };

const BY_ID = new Map(MAP.aliases.map((r) => [r.from, r]));
const BY_PATH = new Map(MAP.aliases.map((r) => [r.path[0], r]));

// An id ends where its own characters end: gem:elafonisos is retired,
// gem:elafonisos-simos is the page that stands for it.
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ids = [...BY_ID.keys()].map(escapeRe).join('|');
const FIND = new RegExp(`(?:${ids})(?![a-z0-9-])`);
const FIND_ALL = new RegExp(FIND.source, 'g');
const FIND_ENCODED = new RegExp(FIND.source.replace(/gem:/g, 'gem%3A'), 'gi');

/** Is this the id of a retired page? */
export const isRetiredPlace = (id) => BY_ID.has(id);

/** The id of the page that stands for `id`; any other value comes back as it is. */
export const resolvePlaceId = (id) => BY_ID.get(id)?.to ?? id;

/** Does this text name a retired page anywhere? The cheap test before any work. */
export const namesRetiredPlace = (text) => typeof text === 'string' && FIND.test(text);

/** The text with every retired id replaced ("dest:gem:brugnato-it", a list of ids). */
export const resolvePlaceText = (text) => (namesRetiredPlace(text) ? text.replace(FIND_ALL, resolvePlaceId) : text);

/** The same for a piece of an address, where the colon may be written as %3A. */
export const resolvePlaceAddress = (text) => resolvePlaceText(String(text || '')).replace(FIND_ENCODED,
  (id) => encodeURIComponent(resolvePlaceId(id.replace(/%3a/i, ':'))));

/**
 * A saved day plan holds its sights as places in the town's sight list. Where
 * the kept page lists the same sights in another order, this is the old place
 * to the new one; null when nothing moves.
 */
export const retiredPicks = (id) => BY_ID.get(id)?.picks || null;

/** How many sights both pages of a retired id listed when it was retired; 0 for any other id. */
export const retiredSights = (id) => BY_ID.get(id)?.sights || 0;

/** The kept page for the address of a retired one, "italy/brugnato-it": { id, slug }; null for any other. */
export const resolvePlacePath = (slug) => {
  const r = BY_PATH.get(slug);
  return r ? { id: r.to, slug: r.path[1] } : null;
};

/**
 * Take the retired pages out of an { id: row } table, in place. A page whose
 * kept one is missing stays: today's files hold both, and one page is better
 * than none. Returns how many left.
 */
export function dropRetiredPlaces(table) {
  let n = 0;
  for (const [from, { to }] of BY_ID) {
    if (table && from in table && to in table) { delete table[from]; n += 1; }
  }
  return n;
}
