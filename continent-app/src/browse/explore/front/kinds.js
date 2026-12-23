/*
 * Explore's six kinds, in the order the tiles stand (K1, the final round).
 * `key` is the address's category; `fav` the shortlist's kind; `layer` the
 * name lib/openingScreen.js knows a row's photo by.
 */
import places from '../../../assets/explore/kind-places.webp';
import trails from '../../../assets/explore/kind-trails.webp';
import beaches from '../../../assets/explore/kind-beaches.webp';
import lakes from '../../../assets/explore/kind-lakes.webp';
import mountains from '../../../assets/explore/kind-mountains.webp';
import cycling from '../../../assets/explore/kind-cycling.webp';

export const FRONT_KINDS = Object.freeze([
  { key: 'places', labelKey: 'places.catPlaces', img: places, fav: 'dest', layer: null },
  { key: 'trails', labelKey: 'places.catTrails', img: trails, fav: 'trail', layer: 'trail' },
  { key: 'beaches', labelKey: 'places.catBeaches', img: beaches, fav: 'beach', layer: 'beach' },
  { key: 'lakes', labelKey: 'places.catLakes', img: lakes, fav: 'lake', layer: 'lake' },
  { key: 'mountains', labelKey: 'places.catMountains', img: mountains, fav: 'mountain', layer: 'mountain' },
  { key: 'cycling', labelKey: 'places.catCycling', img: cycling, fav: 'cycle', layer: 'cycle' },
]);
export const frontKind = (key) => FRONT_KINDS.find((k) => k.key === key) || FRONT_KINDS[0];
