import { useMemo } from 'react';
import { groupPricer } from './groupPricer.js';

/**
 * The group's day prices for a screen (K1 round 4, lane G): the group
 * pricer at the group's style (086), the joined headcount and the best
 * window, or `fallback` (App's exploreIndices, the viewer's own settings)
 * while the group has no style or 086 is not live. The step pages and the
 * group's page read it as they read `costs`: `get(destId).dayEur`.
 */
export function useGroupPricer(c, plan, win, destinations, fallback) {
  const head = c ? c.members.filter((m) => m.status === 'joined').length : 0;
  const style = plan?.has086 ? plan.style || null : null;
  const start = win?.start || '';
  const end = win?.end || '';
  return useMemo(
    () => groupPricer({ style, headcount: head, win: start && end ? { start, end } : null, destinations, fallback }),
    [style, head, start, end, destinations, fallback],
  );
}
