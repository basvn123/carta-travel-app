/**
 * The home airports a trip can fly from, for the ticket's "Another airport"
 * (T861; K1 all-tabs polish): the one it flies from first, then the priced
 * ones cheapest first, then the rest in their own order (nearest first).
 * `diff` is door to door against the airport the trip flies from (minus is
 * cheaper), null unless both have a price: a missing fare is never a saving.
 * Pure, so the node tests hold it.
 *
 *   cf   priced.cartaFlight ({ home, nearest, airports: [{ iata, total, priced }] })
 *   -> { rows: [{ iata, current, nearest, diff }], saving }   saving: the most a swap saves, 0 for none
 */
export function airportChoices(cf) {
  const opts = Array.isArray(cf?.airports) ? cf.airports : [];
  const home = opts.find((o) => o.iata === cf.home) || null;
  if (!home) return { rows: [], saving: 0 };
  const rows = opts.map((o) => ({
    iata: o.iata,
    current: o === home,
    nearest: o.iata === cf.nearest,
    diff: o !== home && o.priced && home.priced ? Math.round((o.total - home.total) * 100) / 100 : null,
  }));
  const rank = (r) => (r.current ? -Infinity : r.diff == null ? Infinity : r.diff);
  rows.sort((a, b) => { const x = rank(a); const y = rank(b); return x === y ? 0 : x - y; });
  return { rows, saving: Math.max(0, ...rows.map((r) => (r.diff < 0 ? -r.diff : 0))) };
}
