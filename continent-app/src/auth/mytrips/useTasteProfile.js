import { useEffect, useMemo, useRef } from 'react';
import { decodeState } from '../../lib/urlState.js';
import { baseRates, evidenceItems, buildProfile, positionBucket, profileSnapshot } from '../../lib/taste/profile.js';
import { useTasteVerdicts, browserStorage } from '../../lib/taste/store.js';
import { tickTaste } from '../../lib/taste/counts.js';
import { syncTaste } from '../../lib/taste/sync.js';

const STATE_KEY = 'continent.state.v1';
function readFilters() {
  try {
    const raw = window.localStorage.getItem(STATE_KEY);
    const st = raw ? decodeState(raw) : {};
    return { likes: st.taste?.likes || [], tripKinds: st.tripKinds || [] };
  } catch { return { likes: [], tripKinds: [] }; }
}

/**
 * The taste profile with the traveller's verdicts, live (T1152, ROADMAP F3):
 * the interests read from their saves, trips and filters (lib/taste/profile.js),
 * the yes and no on each (lib/taste/store.js), the sync to the account and the
 * counts without ids (lib/taste/counts.js).
 *
 * `saves` are the shortlist rows ({ key, kind, id, name }), `trips` the
 * traveller's trips ({ id, name, at, destIds }), `destinations` app_data's
 * map, `userId` the signed-in account or null, `all` opens the long list.
 */
export function useTasteProfile({ saves, trips, destinations, userId, all = false }) {
  const { verdicts, set, clear } = useTasteVerdicts();
  const filters = useMemo(readFilters, []);
  const base = useMemo(() => baseRates(destinations), [destinations]);
  const items = useMemo(
    () => evidenceItems({ saves, trips, filters, destinations }),
    [saves, trips, filters, destinations],
  );
  const profile = useMemo(() => buildProfile({ items, base, verdicts, all }), [items, base, verdicts, all]);

  // One 'shown' per chip per page load, with its position bucket.
  useEffect(() => {
    profile.shown.forEach((c, i) => tickTaste('shown', { node: c.node, facet: c.facet, bucket: positionBucket(i) }));
  }, [profile.shown]);

  // Signed in: sync the verdicts and the profile snapshot, now and 1.5 s after a change.
  const snapRef = useRef(null);
  snapRef.current = profileSnapshot(profile);
  const waiting = useRef(null);
  useEffect(() => {
    if (!userId) return undefined;
    const sync = () => {
      waiting.current = null;
      import('../accountThingsCloud.js').then(({ accountThingsCloud }) => {
        syncTaste({ userId, storage: browserStorage(), cloud: accountThingsCloud, snapshot: snapRef.current });
      }, () => {});
    };
    waiting.current = sync;
    const timer = setTimeout(sync, 1500);
    return () => clearTimeout(timer);
  }, [userId, verdicts]);
  // A sheet can close within that second and a half: the last yes or no still goes.
  useEffect(() => () => waiting.current?.(), []);

  /** Say yes ('accept') or no ('reject') to a node, or take it back (null). */
  const onVerdict = (c, v) => {
    const i = profile.shown.findIndex((x) => x.node === c.node);
    if (v) tickTaste(v, { node: c.node, facet: c.facet, bucket: positionBucket(i < 0 ? 0 : i) });
    set(c.node, v);
  };
  return { profile, verdicts, onVerdict, clear };
}
