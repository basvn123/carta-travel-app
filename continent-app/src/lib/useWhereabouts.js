/**
 * useWhereabouts (K1, reel tabs v2): where the traveller is, for Plan home's
 * plate and the start picker's "here" row. At first render it answers from
 * Settings alone, so the page never waits; then, only when location is
 * already allowed, the device's point arrives and the name updates quietly.
 * No busy state, no prompt, no write to Settings (lib/whereabouts.js).
 */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useSettings } from '../components/SettingsLine.jsx';
import { fromName, fromPoint } from '../components/FromPicker.jsx';
import { useFirstRun } from './firstRunContext.js';
import { locateQuietly, locatedPoint, onLocatedPoint, resolveWhere } from './whereabouts.js';

const none = () => null;

export function useWhereabouts() {
  const app = useSettings();
  const first = useFirstRun();
  const data = app?.data || first?.data || null;
  const located = useSyncExternalStore(onLocatedPoint, locatedPoint, none);
  useEffect(() => { locateQuietly(); }, []);
  const name = fromName(app);
  const pt = fromPoint(app);
  const lat = pt?.lat;
  const lon = pt?.lon;
  return useMemo(
    () => resolveWhere({ name, point: Number.isFinite(lat) ? { lat, lon } : null }, data, located),
    [name, lat, lon, data, located],
  );
}
