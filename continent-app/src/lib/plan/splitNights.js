/**
 * A trip's nights shared over its stops: an even share each, what is left over to the first ones, as a real route runs.
 * One rule for the finder, past trips, basecamp trips and Viantra's journeys, which each had their own copy (H-13).
 * `min` 1 when every stop must be slept at; the sum is then above `total` for more stops than nights.
 */
export function splitNights(total, stops, { min = 0 } = {}) {
  if (!(stops > 0)) return [];
  const each = Math.floor(total / stops);
  const rest = total - each * stops;
  return Array.from({ length: stops }, (_, i) => Math.max(min, each + (i < rest ? 1 : 0)));
}
