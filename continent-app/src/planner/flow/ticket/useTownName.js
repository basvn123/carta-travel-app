import { useEffect, useState } from 'react';
import { townNames } from '../../../lib/search/startNames.js';
import { usePlaceLocalName } from '../../../lib/search/localNames.js';
import { useWhereabouts } from '../../../lib/useWhereabouts.js';
import { useFirstRun } from '../../../lib/firstRunContext.js';
import { countryCodeOf, fromLabel } from '../home/fromLabel.js';
import { countryName } from '../../../lib/countryName.js';
import { useSettings } from '../../../components/SettingsLine.jsx';
import { fromPoint } from '../../../components/FromPicker.jsx';

/**
 * A town's name in the reader's language (bug 11: "Brussel" in Dutch, not
 * "Brussels"), from the gazetteer once its shard arrives; the stored name
 * until then.
 */
export function useTownName(name, lat, lon, lang) {
  const [names, setNames] = useState(null);
  const key = name && lang && lang !== 'en' ? `${name}|${lat}|${lon}` : '';
  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    townNames(name, lat, lon).then((n) => { if (live) setNames({ key, n }); });
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- key holds every input
  return (names && names.key === key && names.n?.[lang]) || name;
}

/**
 * A trip's own start in the reader's language (owner note 86: "Vanuit
 * België", never "Vanuit Belgium"): Settings keeps a country start by its
 * English name, a town by its own. from: { name, lat, lng } or null.
 */
export function useFromName(from, lang) {
  const name = from?.name || '';
  const town = useTownName(name, from?.lat, from?.lng ?? from?.lon, lang);
  const iso2 = countryCodeOf(name, lang);
  return iso2 ? countryName(iso2, name, lang) : town;
}

/**
 * The app's start as Plan home's ticket says it (home/fromLabel.js): a
 * country once, a town in the reader's language: the catalogue town's local
 * name when Viantra knows it, else the gazetteer's (round 2: "Brussel" in
 * Dutch). -> { big, sub }
 */
export function useStartParts(lang) {
  const app = useSettings();
  const where = useWhereabouts();
  const destinations = useFirstRun()?.data?.destinations || null;
  const town = where.id ? destinations?.[where.id] || null : null;
  const own = town && String(town.city || '').trim().toLowerCase() === String(where.name || '').trim().toLowerCase() ? town : null;
  const local = usePlaceLocalName(own, lang) || '';
  const pt = fromPoint(app) || {};
  const gaz = useTownName(where.name || '', pt.lat, pt.lon, lang);
  return fromLabel(where, lang, local || (gaz && gaz !== where.name ? gaz : ''));
}

/** The start's big word alone (the flow's ticket). */
export function useStartLabel(lang) {
  return useStartParts(lang).big;
}
