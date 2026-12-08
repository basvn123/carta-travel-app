/**
 * A door from outside the trip page straight into one of the Costs tab's
 * add ways (K1, reel tabs v2, checkpoint E: My trips' travelling screen has
 * "Add a cost", "Say it" and "Scan", the Costs tab's own three). The caller
 * asks before it opens the trip on Costs; the tab takes the ask once when it
 * shows that trip, so a later visit opens plain.
 *
 *   kind   'add' (the add sheet), 'mic' (voice entry), 'scan' (the receipt camera)
 */
let pending = null;

/** Ask the Costs tab of trip `planKey` to open on `kind` when it next shows. */
export function requestCostSheet(planKey, kind) {
  pending = planKey && ['add', 'mic', 'scan'].includes(kind) ? { planKey: String(planKey), kind, at: Date.now() } : null;
}

/** The kind asked for trip `planKey`, once; null when none (or older than a minute, a door never walked). */
export function takeCostSheet(planKey) {
  const p = pending;
  if (!p || p.planKey !== String(planKey)) return null;
  pending = null;
  return Date.now() - p.at < 60000 ? p.kind : null;
}
