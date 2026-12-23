// K1, reel tabs v2 (owner's answer 1, 2026-12-04): a town on the trip page
// with no stops on any of its days shows a dashed box whose button opens Add a
// stop on the town's first day. "No stops" is the same fact the day rows read
// (isDayPlanned: the day's picks on this device), so the box never says a town
// is empty while one of its days has a stop.

/** The town's first day when none of its days has a stop, else null. */
export function emptyTownFirstDay(dayPlan, stopIndex, isDayPlanned) {
  const days = (dayPlan || []).filter((d) => d.stopIndex === stopIndex);
  if (!days.length) return null;
  if (days.some((d) => Boolean(isDayPlanned && isDayPlanned(d.stopIndex, d.dayOfStay)))) return null;
  return days.reduce((a, b) => (b.dayOfStay < a.dayOfStay ? b : a));
}
