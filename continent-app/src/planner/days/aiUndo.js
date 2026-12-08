/**
 * The day's prefs with one "Add to Day n" taken back (K1, the Fable
 * judgement of the days, fix 2: the answer replaced stops added by hand with
 * no way back). The answer's card for that day and the route mode return to
 * what they were before it; everything else the traveller set since stays.
 *
 * Pure, no imports: tested in tests/addStopFilters.test.mjs.
 */
export function prefsAfterAiUndo(cur, before, aiKey) {
  const aiPlans = { ...(cur?.aiPlans || {}) };
  const was = before?.aiPlans?.[aiKey];
  if (was) aiPlans[aiKey] = was;
  else delete aiPlans[aiKey];
  const next = { ...(cur || {}), aiPlans };
  if (before && before.routeMode != null) next.routeMode = before.routeMode;
  else delete next.routeMode;
  return next;
}
