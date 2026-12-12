/**
 * The one stop a circle's trip starts with (auth/circles.js makeCircleTrip;
 * K1 round 4, lane G). Its `choices` are the group's when the group has a
 * style (groupPricer.tripChoicesOf), so the trip prices at the group's
 * party, bed, table and extras; without them the stop is written as before
 * round 4. Pure, so a node test reads it (circles.js needs the browser).
 */
export function circleTripStop({ destId, city, country, start, end, choices = null }) {
  return {
    destinationId: destId, city, country, arriveDate: start, departDate: end,
    ...(choices && typeof choices === 'object' ? { choices } : {}),
  };
}
