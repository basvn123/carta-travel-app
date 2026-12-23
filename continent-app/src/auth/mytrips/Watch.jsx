import { useEffect, useState } from 'react';
import { useAuth } from '../AuthContext.jsx';
import { listWatched, subscribeWatch, syncWatch, browserStorage } from '../../lib/watchStore.js';

/* Volgen on Saved (G12, Phase D): the followed prices, current across tabs.
   The carousel and its sheet are FollowCarousel.jsx and FollowSheet.jsx
   (K1, reel tabs v2, checkpoint E, commit 7). */

/** The followed items, current across tabs; synced once with the account
 *  where Saved mounts (as useTasteProfile does for taste). */
export function useWatched({ sync = true } = {}) {
  const { user } = useAuth();
  const [items, setItems] = useState(() => listWatched());
  useEffect(() => subscribeWatch(() => setItems(listWatched())), []);
  const userId = user?.id || null;
  useEffect(() => {
    if (!sync || !userId) return undefined;
    let live = true;
    import('../accountThingsCloud.js').then(({ accountThingsCloud }) => {
      if (live) syncWatch({ userId, storage: browserStorage(), cloud: accountThingsCloud }).then(() => live && setItems(listWatched()));
    }).catch(() => {});
    return () => { live = false; };
  }, [sync, userId]);
  return items;
}
