/**
 * tellTicket.js, what the ticket on top of Tell shows (K1 Plan round 1,
 * comp v5, owner notes 73 b and 75 b): Van, the trip's departure (its own
 * From answer, else the app's start); Naar, the place the words named or
 * the traveller picked, filling as the words are read. Pure, so node tests
 * hold it (tests/planTell.test.mjs).
 *
 *   ticketFields(settings, { start, countryName })
 *     -> { from, fromCountry, to, toCountry }
 *   start        the app's departure { name, iso2 } (fromName, the start's country)
 *   countryName  iso2 -> the country's name in the reader's language
 */
const MAX_TO = 2;

export function ticketFields(s, { start = null, countryName = (iso) => iso } = {}) {
  const own = s?.from?.name ? s.from : null;
  const from = own ? own.name : String(start?.name || '');
  const fromIso = own ? own.countryCode || '' : start?.iso2 || '';
  const fromCountry = fromIso ? countryName(String(fromIso).toUpperCase()) : '';
  const places = (s?.places || []).filter((p) => p && p.name).slice(0, MAX_TO);
  const isoOf = (p) => String(p.iso2 || (p.kind === 'country' ? p.id : '') || '').toUpperCase();
  const isos = [...new Set(places.map(isoOf))];
  // One country for every place named, and none of them the country itself.
  const toCountry = isos.length === 1 && isos[0] && places.every((p) => p.kind !== 'country') ? countryName(isos[0]) : '';
  const to = places.map((p) => p.name).join(', ');
  return {
    from,
    // A country start reads once ("België"), not "België, België".
    fromCountry: fromCountry && fromCountry !== from ? fromCountry : '',
    to,
    toCountry: toCountry && toCountry !== to ? toCountry : '',
  };
}
