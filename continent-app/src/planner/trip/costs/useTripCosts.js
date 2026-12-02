/**
 * The trip's costs for the trip page (K1 reel tabs v2, G15 phase 2,
 * build-plan-costs.md commit 3): the ledger (costs/useLedger.js picks the
 * phone, or the group the costs were moved to), its rows with their day,
 * and the one "Paid so far" (lib/costs/paidSoFar.js) that the Costs tab and
 * the cost card both print. The phone ledger reads and writes the trip's
 * extras under the plan key, so it works offline, as SpendPage always has.
 *
 *   planKey    the trip's plan id, or the draft's
 *   head       the party size
 *   priced     quoteTrip()'s result
 *   per        'group' | 'person', the page's one unit choice
 */
import { useCallback, useMemo, useRef } from 'react';
import { useTripDayStore } from '../useTripDayStore.js';
import { useLedger } from '../../../costs/useLedger.js';
import { kasPeople } from '../../../lib/spend/model.js';
import { toEur } from '../../../lib/currency.js';
import { expenseDay } from '../../../lib/myTrips.js';
import { paidSoFar } from '../../../lib/costs/paidSoFar.js';
import { useOptionalAuth } from '../../../auth/AuthContext.jsx';

export function useTripCosts({ planKey, head = 1, priced = null, per = 'group' }) {
  const store = useTripDayStore(planKey);
  const { extras, saveExtras } = store;
  const auth = useOptionalAuth();
  const me = auth?.user?.id || null;
  const phonePeople = useMemo(() => kasPeople(extras, { groupSize: head }), [extras, head]);
  // The latest extras, so a patch written after an earlier one keeps it.
  const extrasRef = useRef(extras);
  extrasRef.current = extras;
  const save = useCallback((patch) => saveExtras({ ...extrasRef.current, ...patch }), [saveExtras]);
  const { ledger, kind, version, loading } = useLedger({ extras, people: phonePeople, toEur, save, me });
  const people = ledger.people || phonePeople;
  const rows = useMemo(
    () => (ledger.rows || []).map((r) => ({ ...r, day: r.date || expenseDay(r) }))
      .sort((a, b) => (String(b.day || '') + b.id).localeCompare(String(a.day || '') + a.id, undefined, { numeric: true })),
    [ledger, version], // eslint-disable-line react-hooks/exhaustive-deps -- version marks a ledger write
  );
  const psf = useMemo(
    () => paidSoFar(priced, rows, { unit: per === 'person' ? 'person' : 'group', head: Math.max(1, head) }),
    [priced, rows, per, head],
  );
  return { extras, save, store, ledger, kind, loading, version, people, rows, psf, me };
}
