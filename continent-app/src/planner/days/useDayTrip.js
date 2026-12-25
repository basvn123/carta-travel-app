import { useMemo, useState, useEffect } from 'react';
import { localIntelFor } from '../../lib/localIntel.js';
import { fetchDrivingRoute } from '../../lib/routing.js';
import { stayAnchorFor } from '../dayClock.js';
import { dayTripFromOf, dayTripOf, dayTripViewOf, rideMinutes } from './dayTripWay.js';

export function useDayTrip({ activities, countryInsights, data, destinations, plan, stop }) {
  // Curated "where it's actually nicest" guide for this city (localIntel.js),
  // each named place resolved against the catalogue so it's one-tap addable.
  const intel = useMemo(() => {
    const g = localIntelFor(stop?.dest?.city || '');
    if (!g) return null;
    const areas = g.areas.map((a) => {
      const q = (a.match || a.name).toLowerCase();
      const idx = activities.items.findIndex((it, i) => !activities.suppressed.has(i)
        && (it.name || '').toLowerCase().includes(q));
      return { ...a, idx: idx >= 0 ? idx : null, item: idx >= 0 ? activities.items[idx] : null };
    });
    return { ...g, areas };
  }, [stop, activities]);

  // The stay address, entered ONCE (landing screen or in-plan), anchors the
  // whole day when it's actually in/near this city: the walking route starts
  // at the traveller's door, Viantra orders stops from there, and the Google
  // Maps handoff includes it, it never has to be typed again.
  const stayAnchor = useMemo(() => {
    return stayAnchorFor(plan?.stayPoint, stop?.dest);
  }, [plan, stop]);

  // The way there itself is dayTripWay.js, shared with the PDF and the calendar file.
  const dayTripFrom = useMemo(() => dayTripFromOf(plan, stop, destinations), [plan, stop, destinations]);
  const dayTrip = useMemo(
    () => dayTripOf(dayTripFrom, stop, { data, countryInsights }),
    [dayTripFrom, stop, data, countryInsights],
  );

  // Real road km + driving minutes from OSRM for the stay -> city leg. The
  // flat straight-line*1.3 model calls a 50-minute lakeside drive "24 min";
  // the actual routed road fixes both the distance and every mode's time.
  const [dayRoad, setDayRoad] = useState(null); // { key, km, min }
  const dayRoadKey = (dayTrip && !dayTrip.local && dayTrip.modes && dayTripFrom)
    ? `${dayTripFrom.lat.toFixed(4)},${dayTripFrom.lon.toFixed(4)}>${dayTrip.toDest.lat.toFixed(4)},${dayTrip.toDest.lon.toFixed(4)}`
    : null;
  useEffect(() => {
    if (!dayRoadKey) { setDayRoad(null); return; }
    let alive = true;
    fetchDrivingRoute([dayTripFrom, dayTrip.toDest]).then((r) => {
      if (alive && r) setDayRoad({ key: dayRoadKey, km: r.km, min: r.min });
    });
    return () => { alive = false; };
  }, [dayRoadKey]); // eslint-disable-line react-hooks/exhaustive-deps -- keyed by the rounded coordinates: the end points are fresh objects every render and listing them would refetch the road each time

  const dayTripView = useMemo(
    () => dayTripViewOf(dayTrip, dayRoad && dayRoad.key === dayRoadKey ? dayRoad : null, stop),
    [dayTrip, dayRoad, dayRoadKey, stop],
  );
  return { intel, stayAnchor, dayTripFrom, rideMinutes, dayTripView };
}
