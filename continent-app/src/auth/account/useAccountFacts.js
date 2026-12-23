import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchTripPlans } from '../tripPlanStorage.js';
import { fetchDayPlanRows } from '../dayPlanCloud.js';
import { fetchAskChats } from '../askChatCloud.js';
import { loadMemory } from '../pastTripMemory.js';
import { useVisitedCountries } from '../../lib/visitedCountries.js';
import { classifyTrips, localToday, visitedRecord } from '../../lib/myTrips.js';
import { loadStandalonePlans } from '../../planner/dayPlanStore.js';
import { COUNTRY_ISO2 } from '../../components/CountryFlag.jsx';
import { useTogether } from '../../together/useTogether.js';
import { IS_ACCOUNT_MOCK, mockFacts } from './accountMock.js';

/**
 * What the Account page counts, each read from where Viantra keeps it.
 *
 *   trips      the account's trip plans (trip_plans)
 *   been       ISO2 codes of the visited record, the newest trip first: the
 *              record Reizen draws (finished trips, memories) and the
 *              countries marked by hand, so both pages say the same number
 *   record     { fromTrips, tripWhen }, what the countries sheet needs
 *   friends    accepted friends (Together's store)
 *   saves      the shortlist, as App holds it
 *   photos     photos kept in trip memories on this device
 *   dayPlans   day plans in the account (day_plans, tombstones left out)
 *   chats      Ask Viantra chats in the account (ask_chats, tombstones left out)
 *
 * `loaded` is false until the reads are back: the page holds each figure's
 * place. `failed` says the trips could not be read; a figure whose read
 * failed is null and is left out (no zero that is really "unknown").
 */
const NO_RECORD = Object.freeze({ fromTrips: new Set(), tripWhen: new Map() });
const EMPTY = Object.freeze({
  loaded: false, failed: false, trips: null, dayPlans: null, chats: null, photos: null, record: NO_RECORD,
});

/** How many countries there are to collect: one per ISO code. */
export const COUNTRY_TOTAL = new Set(Object.values(COUNTRY_ISO2)).size;

/** The codes on the record, the country visited last in front, the ones
 *  without a date after it, the ones marked by hand at the end. */
export function stampOrder({ fromTrips, tripWhen }, manual) {
  const dated = [...fromTrips].sort((a, b) => String(tripWhen.get(b) || '').localeCompare(String(tripWhen.get(a) || '')));
  return [...new Set([...dated, ...manual].map((n) => COUNTRY_ISO2[n]).filter(Boolean))];
}

export function useAccountFacts({ user, destinations, favorites }) {
  const tg = useTogether();
  const manual = useVisitedCountries();
  const [facts, setFacts] = useState(EMPTY);
  const [tick, setTick] = useState(0);
  const retry = useCallback(() => setTick((n) => n + 1), []);
  const userId = user?.id || null;

  useEffect(() => {
    if (IS_ACCOUNT_MOCK || !userId) { setFacts(EMPTY); return undefined; }
    let live = true;
    setFacts((cur) => (cur.failed ? EMPTY : cur));
    const settle = (p) => p.catch(() => null);
    Promise.all([
      settle(fetchTripPlans(userId)),
      settle(fetchDayPlanRows(userId)),
      settle(fetchAskChats(userId)),
    ]).then(([plans, days, chats]) => {
      if (!live) return;
      const list = Array.isArray(plans) ? plans : null;
      let record = NO_RECORD;
      let photos = null;
      if (list) {
        const { pastPlans, pastDayPlans } = classifyTrips({ plans: list, dayPlans: loadStandalonePlans(), todayIso: localToday() });
        const memories = {};
        [...pastPlans, ...pastDayPlans].forEach((p) => { const m = loadMemory(p.id); if (m) memories[p.id] = m; });
        record = visitedRecord({ pastPlans, pastDayPlans, memories, destinations: destinations || {} });
        photos = list.reduce((n, p) => n + (loadMemory(p.id)?.photos || []).length, 0);
      }
      const alive = (rows) => (Array.isArray(rows) ? rows.filter((r) => !r.deleted_at).length : null);
      setFacts({
        loaded: true,
        failed: !list,
        trips: list ? list.length : null,
        record,
        photos,
        dayPlans: alive(days),
        chats: alive(chats),
      });
    });
    return () => { live = false; };
  }, [userId, destinations, tick]);

  const been = useMemo(() => stampOrder(facts.record, manual), [facts.record, manual]);
  if (IS_ACCOUNT_MOCK) return { ...mockFacts(), retry };
  return {
    ...facts,
    been,
    manual,
    friends: tg.signedIn && tg.loaded ? tg.links.filter((l) => l.kind === 'friend').length : null,
    saves: favorites && typeof favorites.size === 'number' ? favorites.size : null,
    retry,
  };
}
