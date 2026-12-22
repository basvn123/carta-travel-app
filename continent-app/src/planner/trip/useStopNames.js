/**
 * A trip's towns by their name in the reader's language (owner note 86:
 * "Venetië, 3 nachten", never "Venice (Marco Polo)"). The catalogue names
 * places in English; the names come from the one lookup Vrienden and Plan
 * use (together/PlaceName.jsx), and a name still on its way holds its line's
 * height. For words on the screen only: a booking link, a map file and a
 * search keep the catalogue's own name.
 *
 *   useStopNames(stops) -> nameOf(stop)
 *     stop   { destinationId | destination_id | id, dest } or a catalogue
 *            record itself ({ id, city })
 */
import { useMemo } from 'react';
import { cityLabel } from '../../lib/placeName.js';
import { usePlaceNames } from '../../together/PlaceName.jsx';

const idOf = (s) => s?.destinationId || s?.destination_id || s?.dest?.id || s?.id || null;
const recOf = (s) => s?.dest || (s?.city ? s : null);

export function useStopNames(stops) {
  const list = (stops || []).filter((s) => idOf(s) && recOf(s));
  const key = list.map(idOf).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key names every place; its record holds still
  const byId = useMemo(() => Object.fromEntries(list.map((s) => [idOf(s), recOf(s)])), [key]);
  const name = usePlaceNames(byId, Object.keys(byId));
  return (s) => (byId[idOf(s)] ? name(idOf(s), recOf(s)?.city) : cityLabel(recOf(s)?.city || ''));
}
