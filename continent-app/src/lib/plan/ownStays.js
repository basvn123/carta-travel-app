/**
 * Which key a trip's own bed is kept under, stop by stop (B-17): the town's id for the first visit, `id#2` for the
 * second. Keyed by town alone, one booked bed stood in for every visit, so a trip that ends where it began paid the
 * same booking twice and lost the second one's price. A trip kept before this has first visits only, so it reads as it was.
 */
export function ownStayKeys(ids) {
  const seen = new Map();
  return (ids || []).map((id) => {
    const n = (seen.get(id) || 0) + 1;
    seen.set(id, n);
    return n > 1 ? `${id}#${n}` : String(id);
  });
}
