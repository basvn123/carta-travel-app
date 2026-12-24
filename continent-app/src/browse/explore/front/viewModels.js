/*
 * One shape for the one card (K1, the final round): a priced place and a row
 * of any outdoor layer, as the card, the row, the map and the search screen
 * draw them. Pure; a price is never worked out here (FrontCard.jsx reads it
 * through usePlaceFigure).
 *
 *   { kind, id, name, cc, country, rating, img, photo, place, figure,
 *     lat, lon, line }
 *   figure   { unit: 'km' | 'deg' | 'm', v, month?, water? }, null on a place
 */
import { displayName } from '../../../lib/cardFillings.js';
import { countryName } from '../../../lib/countryName.js';
import { monthName } from '../../../lib/dates.js';
import { routeTitle } from '../../../lib/cycleStory.js';
import { pointOfOutdoor } from '../../../lib/exploreLayers.js';
import { photoOf } from '../../../lib/openingScreen.js';
import { natureRating } from '../../../lib/rating.js';
import { localTownName } from '../../../lib/townNames.js';
import { pickTrailPhoto } from '../../../lib/trailPhoto.js';

const LAYER = { trails: 'trail', beaches: 'beach', lakes: 'lake', mountains: 'mountain', cycling: 'cycle' };
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const atMonth = (list, m) => (Array.isArray(list) && num(list[m - 1]) ? list[m - 1] : null);

/** A water temperature in the asked month, else in August, the swimmers'
 *  month. The month travels along, so the figure is never said without it. */
function water(list, month) {
  const asked = month ? atMonth(list, month) : null;
  if (asked != null) return { v: asked, month };
  const aug = atMonth(list, 8);
  return aug == null ? null : { v: aug, month: 8 };
}

/** The one figure a kind's card carries where a place has its price. */
export function figureOf(kind, row, month = null) {
  if (kind === 'trails') return num(row.distance_m) ? { unit: 'km', v: row.distance_m / 1000 } : null;
  if (kind === 'cycling') return num(row.km) ? { unit: 'km', v: row.km } : null;
  if (kind === 'mountains') return num(row.ele) ? { unit: 'm', v: row.ele } : null;
  const w = water(kind === 'beaches' ? row.sea_temp : row.swim?.temps, month);
  return w ? { unit: 'deg', v: w.v, month: w.month, water: kind === 'beaches' ? 'sea' : 'lake' } : null;
}

export function placeVm(p, { lang, rating = null }) {
  return {
    kind: 'places', id: p.id, name: localTownName(p.id, p.city, lang), cc: p.iso2 || '',
    country: countryName(p.iso2, p.country || '', lang), rating: rating || p.rating,
    img: p.image || p.photo?.url || '', photo: p.photo || null, place: p, figure: null,
    lat: p.city_lat ?? p.lat, lon: p.city_lon ?? p.lon, line: null,
  };
}

/** A walk's own photo, else a licensed one of a lake, a summit or a coast
 *  the walk itself passes (lib/trailPhoto.js, its first two rules). */
function walkPhoto(own, row, centre, pool) {
  if (own || !pool?.length) return own;
  const pick = pickTrailPhoto({ centre, highlights: row.f?.hl || [], pool });
  return pick.source === 'feature' ? pick.url : '';
}

export function outdoorVm(kind, row, { t, lang, month = null, pool = null }) {
  const cc = String(row.cc || row.country || '').toUpperCase();
  const at = pointOfOutdoor(kind, row);
  const own = photoOf(LAYER[kind], row) || '';
  return {
    kind, id: String(row.id), cc,
    name: kind === 'cycling' ? routeTitle(row, t) : displayName(row.name, { bracket: kind === 'trails' }),
    country: cc ? countryName(cc, '', lang) : '', rating: natureRating(row),
    img: kind === 'trails' ? walkPhoto(own, row, at, pool) : own, photo: null, place: null, figure: figureOf(kind, row, month),
    lat: at?.lat ?? null, lon: at?.lon ?? null,
    line: kind === 'trails' || kind === 'cycling' ? row.geometry || null : null,
  };
}

/** The card's own address, so it opens in a new tab like any link. */
export function hrefOf({ kind, id, cc }) {
  const i = encodeURIComponent(id);
  if (kind === 'places') return `#dest=${i}`;
  const [key, land] = { trails: ['trail', 'tc'], beaches: ['beach', 'bc'], lakes: ['lake', 'lc'], mountains: ['mtn', 'mc'], cycling: ['cycle', 'cc'] }[kind];
  return `#${key}=${i}${cc ? `&${land}=${cc}` : ''}`;
}

/** A figure on screen and as a screen reader hears it. */
export function figureWords(fig, { t, lang }) {
  if (!fig) return null;
  const whole = fig.unit !== 'km' || fig.v >= 100;
  const n = new Intl.NumberFormat(lang, { maximumFractionDigits: whole ? 0 : 1 }).format(fig.v);
  if (fig.unit !== 'deg') return { shown: t(`xf.${fig.unit}`, { n }), spoken: t(`xf.${fig.unit}Spoken`, { n }) };
  const key = fig.water === 'sea' ? 'xf.seaSpoken' : 'xf.lakeSpoken';
  return { shown: t('xf.deg', { n }), spoken: t(key, { n, month: monthName(fig.month, lang) }) };
}
