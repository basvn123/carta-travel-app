/**
 * What Ask may know about a traveller's own trip (ROADMAP E1): short numbered
 * notes, and the code that picks the note that answers a question. Pure, no
 * window, no network.
 *
 * The notes are an allow-list. A trip holds booking codes, names, addresses and
 * free text beside its days, so nothing is filtered out here: only known-safe
 * fields are read at all, and each is checked again when the note is built
 * (noteFrom). What can be in a note: names of towns and places from Viantra's
 * own catalogue, day numbers, weekdays and months, loose times, counts, travel
 * modes, done or open per booking, and the price engine's totals. No dates, no
 * typed text, no typed prices, no ids.
 *
 * Notes are English for every language, as in buildPack (context.js). A place
 * the traveller typed is counted ("1 place of your own"), never named.
 */
import { DAY_END_MIN, fmtClockLoose } from '../../planner/daySchedule.js';
import { foldName } from '../searchIndex.js';

export const TRIP_BODY_V = 1;
/** The same length buildPack gives a note, so a trip note fits the written-answer path. */
export const MAX_TRIP_NOTE_CHARS = 300;
export const TRIP_LANGS = Object.freeze(['en', 'nl', 'de', 'fr', 'es', 'it']);

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MODES = ['train', 'bus', 'car', 'plane', 'ferry', 'bike', 'walk'];
const ROW = /^(?:flight-out|flight-home|car|own|(?:stay|leg)-\d{1,2})$/;
const NAME = /^[^\p{C}<>{}[\]\\|`]{1,120}$/u;

/* ---- one note, from checked fields ---- */

const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);
const name = (v) => (typeof v === 'string' && NAME.test(v) ? v : null);
const oneOf = (v, list) => (list.includes(v) ? v : null);
const optional = (v, check) => (v == null ? undefined : check(v));
const names = (v) => (v === undefined ? [] : Array.isArray(v) && v.length <= 8 && v.every((x) => name(x)) ? v : null);
const listOf = (v, max, check) => {
  if (!Array.isArray(v) || v.length > max) return null;
  const out = v.map(check);
  return out.includes(null) ? null : out;
};
/** The checked fields as an object without the absent ones, or null when one is wrong. */
function fields(o) {
  if (Object.values(o).includes(null)) return null;
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
}
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const listed = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

/** Head, as many items as fit, tail; what does not fit is counted. */
function fitted(head, items, tail = '.') {
  for (let n = items.length; n >= 0; n -= 1) {
    const left = items.length - n;
    const text = `${head}${items.slice(0, n).join(', ')}${left ? `${n ? ' and ' : ''}${left} more` : ''}${tail}`;
    if (text.length <= MAX_TRIP_NOTE_CHARS || n === 0) return text.slice(0, MAX_TRIP_NOTE_CHARS);
  }
  return '';
}

const KINDS = {
  overview: {
    read: (r) => fields({
      nights: int(r.nights, 1, 400),
      month: optional(r.month, (v) => oneOf(v, MONTHS)),
      from: optional(r.from, (v) => oneOf(v, WEEKDAYS)),
      to: optional(r.to, (v) => oneOf(v, WEEKDAYS)),
      towns: listOf(r.towns, 30, (t) => fields({ name: name(t?.name), also: names(t?.also), nights: int(t?.nights, 0, 400), day: int(t?.day, 1, 400), weekday: optional(t?.weekday, (v) => oneOf(v, WEEKDAYS)) })),
    }),
    text: (n) => fitted(
      `The trip: ${many(n.towns.length, 'town')}, ${many(n.nights, 'night')}${n.month ? `, in ${n.month}` : ''}${n.from && n.to ? `, from ${n.from} to ${n.to}` : ''}. `,
      n.towns.map((t) => `${t.name} ${many(t.nights, 'night')} from day ${t.day}${t.weekday ? ` (${t.weekday})` : ''}`),
    ),
  },
  day: {
    read: (r) => fields({
      day: int(r.day, 1, 400), dayInTown: int(r.dayInTown, 1, 400), town: name(r.town), also: names(r.also),
      weekday: optional(r.weekday, (v) => oneOf(v, WEEKDAYS)),
      stops: listOf(r.stops, 30, (s) => fields({ name: name(s?.name), at: optional(s?.at, (v) => (/^\d\d:\d\d$/.test(v) ? v : null)) })),
      own: int(r.own ?? 0, 0, 50),
      start: optional(r.start, (v) => int(v, 0, 2880)), end: optional(r.end, (v) => int(v, 0, 2880)), free: optional(r.free, (v) => int(v, 0, 1440)),
    }),
    text: (n) => {
      const head = `Day ${n.day}${n.weekday ? `, ${n.weekday}` : ''}, ${n.town}: `;
      const own = n.own ? `${many(n.own, 'place')} of your own` : '';
      if (!n.stops.length) return `${head}${own || 'nothing planned yet'}.`;
      const tail = `${own ? `, and ${own}` : ''}.${n.start != null && n.end != null ? ` Starts at ${fmtClockLoose(n.start)}, ends about ${fmtClockLoose(n.end)}.` : ''}`;
      const timed = `${head}${n.stops.map((s) => (s.at ? `${s.name} ${s.at}` : s.name)).join(', ')}${tail}`;
      return timed.length <= MAX_TRIP_NOTE_CHARS ? timed : fitted(head, n.stops.map((s) => s.name), tail);
    },
  },
  leg: {
    read: (r) => fields({
      leg: int(r.leg, 0, 40), day: optional(r.day, (v) => int(v, 1, 400)), weekday: optional(r.weekday, (v) => oneOf(v, WEEKDAYS)),
      from: name(r.from), fromAlso: names(r.fromAlso), to: name(r.to), toAlso: names(r.toAlso),
      mode: optional(r.mode, (v) => oneOf(v, MODES)), minutes: optional(r.minutes, (v) => int(v, 1, 6000)),
    }),
    text: (n) => `From ${n.from} to ${n.to}${n.mode ? ` by ${n.mode}` : ', no way of travel chosen yet'}${n.minutes ? `, about ${n.minutes} min` : ''}${n.day ? `, on day ${n.day}${n.weekday ? ` (${n.weekday})` : ''}` : ''}.`,
  },
  party: {
    read: (r) => fields({ adults: int(r.adults, 0, 99), children: int(r.children, 0, 99), babies: int(r.babies, 0, 99) }),
    text: (n) => `Travelling: ${listed([many(n.adults, 'adult'), ...(n.children ? [many(n.children, 'child', 'children')] : []), ...(n.babies ? [many(n.babies, 'baby', 'babies')] : [])])}.`,
  },
  bookings: {
    read: (r) => fields({
      rows: listOf(r.rows, 80, (x) => fields({
        key: typeof x?.key === 'string' && ROW.test(x.key) ? x.key : null, done: typeof x?.done === 'boolean' ? x.done : null,
        town: optional(x?.town, name), from: optional(x?.from, name), mode: optional(x?.mode, (v) => oneOf(v, MODES)),
      })),
    }),
    text: (n) => {
      const say = (x) => {
        if (x.key === 'flight-out') return 'flight out';
        if (x.key === 'flight-home') return 'flight home';
        if (x.key === 'car') return 'rental car';
        if (x.key.startsWith('stay')) return `stay in ${x.town || 'a town'}`;
        return `${x.mode || 'transport'} ${x.from || ''} to ${x.town || ''}`.replace(/\s+/g, ' ').trim();
      };
      const part = (done) => [
        ...n.rows.filter((x) => x.done === done && x.key !== 'own').map(say),
        ...[n.rows.filter((x) => x.done === done && x.key === 'own').length].filter(Boolean).map((k) => `${many(k, 'booking')} of your own`),
      ];
      const [open, done] = [part(false), part(true)];
      // The open ones first: they are what a traveller has to act on, and what may not fall off the end.
      const head = open.length ? `Still open, not booked yet: ${open.join(', ')}. ` : 'Nothing is open. ';
      return done.length ? fitted(`${head}Already booked: `.slice(0, MAX_TRIP_NOTE_CHARS - 20), done) : head.trim().slice(0, MAX_TRIP_NOTE_CHARS);
    },
  },
  checks: {
    read: (r) => fields({
      free: listOf(r.free, 400, (d) => int(d, 1, 400)),
      twice: listOf(r.twice, 40, (x) => fields({ name: name(x?.name), days: listOf(x?.days, 40, (d) => int(d, 1, 400)) })),
      late: listOf(r.late, 400, (x) => fields({ day: int(x?.day, 1, 400), end: int(x?.end, 0, 2880) })),
    }),
    text: (n) => fitted('', [
      n.free.length ? `Nothing planned yet on day ${listed(n.free)}` : 'Every day has a plan',
      ...n.late.map((x) => `day ${x.day} ends late, about ${fmtClockLoose(x.end)}`),
      ...n.twice.map((x) => `${x.name} is planned twice, on day ${listed(x.days)}`),
      ...(n.twice.length ? [] : ['no place is planned twice']),
    ]),
  },
  total: {
    read: (r) => fields({ total: int(r.total, 0, 1e6), perPerson: optional(r.perPerson, (v) => int(v, 0, 1e6)), perDay: optional(r.perDay, (v) => int(v, 0, 1e6)) }),
    text: (n) => `The whole trip is about ${n.total} euros${n.perPerson != null ? `, ${n.perPerson} a person` : ''}${n.perDay != null ? `, ${n.perDay} a day` : ''}, an estimate.`,
  },
};

/** A note rebuilt from its known fields, with its text; null when a field is wrong. An unknown field is dropped. */
export function noteFrom(raw) {
  const kind = Object.hasOwn(KINDS, raw?.kind ?? '') ? raw.kind : null;
  const got = kind && KINDS[kind].read(raw);
  return got ? { kind, ...got, text: KINDS[kind].text(got) } : null;
}

/* ---- the notes of a trip ---- */

const day0 = (iso) => {
  const t = /^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? Date.parse(`${iso}T00:00:00Z`) : NaN;
  return Number.isNaN(t) ? null : new Date(t);
};
const count = (v) => Math.max(0, Math.round(Number(v) || 0));

/**
 * The notes of one trip. The caller passes the planner's own objects; only the
 * fields named here are read.
 *
 *   state            tripStart, stops[].destinationId and .nights, legModes, groupSize, children, babies
 *   assignments      [stopIdx][dayIdx] = [itemIdx]
 *   destinations     { id: { city } }, `townNames` { id: [names in other languages] }
 *   items            { id: the town's list }, `catalogueLength` { id: where the catalogue ends in it }
 *   clocks           { 'stopIdx:dayIdx': { startMin, arriveMin[], endMin, freeMin } }, from buildDaySchedule
 *   bookings         { rowKey: { done } }
 *   engine           { legs: [{ mode, minutes, day }], price: { totalEur, perPersonEur, perDayEur } }
 */
export function tripNotes({ state = {}, assignments = {}, destinations = {}, townNames = {}, items = {}, catalogueLength = {}, clocks = {}, bookings = {}, engine = {} }) {
  const start = day0(state.tripStart);
  const weekday = (n) => (start ? WEEKDAYS[(start.getUTCDay() + n - 1) % 7] : undefined);
  const town = (id) => ({ name: destinations[id]?.city, also: (townNames[id] || []).slice(0, 8) });
  const stops = (state.stops || []).map((s) => ({ id: s.destinationId, nights: count(s.nights), ...town(s.destinationId) }));
  const nights = stops.reduce((n, s) => n + s.nights, 0);
  // An index past the catalogue is a place the traveller typed. Without the length nothing has a name.
  const ours = (id, idx) => (idx >= 0 && idx < (catalogueLength[id] ?? 0) ? items[id]?.[idx]?.name : null) || null;

  const days = [];
  let n = 1;
  for (const [si, s] of stops.entries()) {
    s.day = n;
    for (let di = 0; di < s.nights; di += 1, n += 1) {
      const order = assignments[si]?.[di] || [];
      const clock = clocks[`${si}:${di}`];
      const times = clock?.arriveMin || [];
      const rows = order.map((idx, i) => ({ key: `${s.id}:${idx}`, name: ours(s.id, idx), at: Number.isFinite(times[i]) ? fmtClockLoose(times[i]) : undefined }));
      days.push({
        kind: 'day', day: n, dayInTown: di + 1, town: s.name, also: s.also, weekday: weekday(n),
        stops: rows.filter((r) => r.name).map(({ name: at0, at }) => ({ name: at0, at })),
        own: rows.filter((r) => !r.name).length,
        ...(order.length && clock ? { start: Math.round(clock.startMin), end: Math.round(clock.endMin), free: Math.round(clock.freeMin) } : {}),
        rows,
      });
    }
  }
  const seen = new Map();
  for (const d of days) for (const r of d.rows) if (r.name) seen.set(r.key, { name: r.name, days: [...new Set([...(seen.get(r.key)?.days || []), d.day])] });

  const legs = stops.slice(1).map((s, i) => ({
    kind: 'leg', leg: i, day: s.day, weekday: weekday(s.day), from: stops[i].name, fromAlso: stops[i].also, to: s.name, toAlso: s.also,
    mode: oneOf(state.legModes?.[i] ?? engine.legs?.[i]?.mode, MODES) ?? undefined,
    minutes: engine.legs?.[i]?.minutes ? Math.round(engine.legs[i].minutes) : undefined,
  }));

  const rows = Object.entries(bookings).map(([key, b]) => {
    const [kind, i] = /^(stay|leg)-(\d+)$/.exec(key)?.slice(1) || [];
    const row = { key: ROW.test(key) ? key : 'own', done: b?.done === true };
    if (kind === 'stay') return { ...row, town: stops[i]?.name };
    if (kind === 'leg') return { ...row, town: legs[i]?.to, from: legs[i]?.from, mode: legs[i]?.mode };
    return row;
  });

  const seats = count(state.groupSize);
  const children = Math.min(count(state.children), seats);
  const price = engine.price;
  const raw = [
    stops.length && nights ? {
      kind: 'overview', nights, month: start ? MONTHS[start.getUTCMonth()] : undefined, from: weekday(1), to: weekday(nights + 1),
      towns: stops.map((s) => ({ name: s.name, also: s.also, nights: s.nights, day: s.day, weekday: weekday(s.day) })),
    } : null,
    ...days,
    ...legs,
    seats ? { kind: 'party', adults: seats - children, children, babies: count(state.babies) } : null,
    rows.length ? { kind: 'bookings', rows } : null,
    days.length ? {
      kind: 'checks',
      free: days.filter((d) => !d.rows.length).map((d) => d.day),
      twice: [...seen.values()].filter((x) => x.days.length > 1),
      late: days.filter((d) => d.end > DAY_END_MIN + 30).map((d) => ({ day: d.day, end: d.end })),
    } : null,
    Number.isFinite(price?.totalEur) ? {
      kind: 'total', total: Math.round(price.totalEur),
      perPerson: Number.isFinite(price.perPersonEur) ? Math.round(price.perPersonEur) : undefined,
      perDay: Number.isFinite(price.perDayEur) ? Math.round(price.perDayEur) : undefined,
    } : null,
  ];
  return raw.filter(Boolean).map(noteFrom).filter(Boolean);
}

/** What POST /api/ask/trip gets: the notes' fields without their text, and the question scrubbed. `scrub` has no default on purpose. */
export function tripBody({ question, lang, notes, scrub }) {
  return {
    v: TRIP_BODY_V, lang, question: scrub(String(question)).text.slice(0, 200),
    notes: notes.map(({ text: _text, ...rest }) => rest),
  };
}

/* ---- which note answers ---- */

const wordy = (s) => ` ${foldName(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const re = (list) => new RegExp(`(?<![a-z0-9])(?:${list})(?![a-z0-9])`);

// Six languages in one list each: a question mixes them ("train", "hotel"), and no two of these words disagree.
const PASSPORT = re('passports?|paspoort\\w*|reisepass\\w*|\\w*ausweis\\w*|passeports?|pasaportes?|passaport[oi]|identiteitskaart\\w*|(?:id|identity) card|carte d identite|carta d identita|dni');
const PHONE = re('(?:tele)?phone(?: number)?|telefoon\\w*|telefon\\w*|telefono|numero di telefono|mobile number|handynummer');
const CODE = re('codes?|numbers?|references?|ref|pnr|nummer|nummern|referentie|referenz|numeros?|codigos?|codic[ei]|riferimento|localizador|locator|dossier|(?:boekings|reserverings|bevestigings|referentie|ticket|buchungs|reservierungs|bestatigungs|flug|vlucht)(?:code|nummer)\\w*');
const COUNTING = re('(?:numbers?|numero|nombre) (?:of|de|di) (?:nights|days|people|towns|cities|noches|dias|personas|ciudades|notti|giorni|persone|citta)');
const WIFI = re('wi ?fi|wlan');
const STAY = re('hotels?|hostels?|accommodations?|apartments?|airbnb|rooms?|stay|lodging|verblijf\\w*|verblijven|overnachting\\w*|kamers?|logements?|hebergements?|auberge|chambres?|appartement\\w*|unterkunft|unterkunfte|zimmer|pension|ferienwohnung|ubernachtung\\w*|alojamientos?|habitacion\\w*|hostal|apartamentos?|alloggi?o?|alberg(?:o|hi)|camer[ae]|appartament[oi]|sistemazione|ostello|gite|hoteles|bed|beds');
const SLEEP = re('stay(?:ing)?|sleep(?:ing)?|slaap|slapen|overnachten|verblijven|schlafen|schlafe|ubernachten|wohnen|dors|dort|dormons|dormir|logeons|loge|duermo|dormimos|nos alojamos|alojamos|dormiamo|dormo|alloggiamo|pernottiamo');
const WHERE = re('where|waar|wo|donde|dove|dov|ou (?:est|sont|se trouve|se situe|dort|dormons|loge|logeons|on|nous|je)|en que (?:calle|sitio)');
const ADDRESS = re('address|adres|adresse|anschrift|direccion|indirizzo|street|straat|strasse|quelle rue|que calle|che via|quale via');
const NAMED = re('names?|named|called|naam|heet|heten|heisst|heissen|noms?|appelle|appellent|nombres?|llaman?|nom[ei]|chiaman?o?');
const WHICH = re('which|what|welk|welke|welches|welchem|welcher|welchen|quel|quelle|quels|quelles|que|cual|cuales|quale|quali|che');
const PEOPLE_NAMES = re('namen|names|noms|nombres|nomi|who|wer|quien|quienes|chi|qui (?:vient|part|voyage|est|sont|m accompagne|nous accompagne|participe)|wie (?:gaat|gaan|reist|reizen|komt|komen|is|zijn|er)|my name|mijn naam|mein name|mon nom|mi nombre|mio nome');
const NOTES = re('notes?|notities|notitie|notizen|notiz|notas?|apuntes?|appunti|appunto|packing|paklijst\\w*|inpaklijst|pack ?listen?|checklists?|to do|liste (?:de|des|a) (?:\\w+ )?(?:bagages?|valises?|choses|courses|emporter)|ma liste|lista (?:de|del|della|delle|dei|degli) \\w+|mi lista|mia lista|ideas|ideeen|ideen|idees|wrote|write|written|schreef|(?:op|ge)?geschreven|notiert|(?:auf)?geschrieben|noteerde|genoteerd|ecrit|escribi|escrito|anotado|anote|scritto|annotato|segnato|documents?|documenten|dokumente|documentos|documenti|inbox');
const SPENT = re('spent|spend|spending|uitgegeven|uitgaven|ausgegeben|ausgaben|depenses?|depensee?s?|gastado|gastos|gastamos|gaste|gasto|speso|spese|spendiamo|paid|betaald|bezahlt|payee?s?|pagado|pagamos|pague|pagat[oiae]|owes?|schuldig|schulden|schuldet|devons|deben?|debiti?');
const COST = re('costs?|prices?|expensive|how much|kost|kosten|kostet|prijs|hoe duur|preis\\w*|teuer|coutent|coute|couter|couts?|prix|cher|cuestan?|costar|coste|costo|costes|precios?|caro|cara|costa|costano|costera|prezz[oi]|budget');
const PER_DAY = re('(?:per|a|each) day|per dag|pro tag|am tag|par jour|al dia|por dia|al giorno');
const QUANT = re('how many|how long|hoeveel|hoe lang|wie ?viele?|wie lange|combien|cuant[oa]s?|quant[ieoa]');
const HOW_LONG = re('how long|hoe lang|wie lange|combien de temps|combien d heures|cuanto tiempo|cuanto (?:se )?(?:tarda|tardamos|dura)|cuantas horas|quanto (?:tempo|dura|ci (?:mette|mettiamo|vuole))|quante ore|how many hours|hoeveel uur|wie viele stunden|dauert|duurt|dure|duration');
const NIGHTS = re('nights?|nacht(?:en|e)?|nuits?|noches?|nott[ei]|(?:how many|hoeveel|wie ?viele|combien de|cuantos|quanti) (?:days|dagen|tage|jours|dias|giorni)');
const ADULTS = re('adults?|grown ups?|volwassenen?|erwachsene\\w*|adultes?|adult[oi]s?');
const KIDS = re('child|children|kids?|baby|babies|babys|kind|kinderen|kinder|kleinkind\\w*|enfants?|bebes?|nin[oa]s?|hij[oa]s?|bambin[oiae]|figli[oa]?|neonat[oiae]');
const PEOPLE = re('people|persons?|travell?ers|passengers|mensen|man|personen|reizigers|leute|reisende\\w*|personnes|voyageurs|personas|viajeros|pasajeros|persone|viaggiatori|passeggeri|group size|groepsgrootte');
const HOW_MANY_ARE_WE = re('how many (?:are we|of us|are (?:going|coming|travelling|traveling))|(?:met|zijn we met) hoeveel|hoeveel (?:zijn|gaan) (?:we|wij|er)|wie ?viele (?:sind|fahren|reisen) (?:wir|mit)|zu wie ?viel\\w*|(?:a )?combien (?:sommes|serons|est on|on est|partons|part on|de nous)|cuantos (?:somos|vamos|viajamos|seremos)|quanti (?:siamo|saremo|partiamo|viaggiamo|andiamo)');
const DAY_WORD = 'days?|dag|dagen|tage?n?|jours?|journees?|dias?|jornadas?|giorn[oi]|giornat[ae]';
const A_DAY = re(DAY_WORD);
const FREE = re('free|empty|nothing|unplanned|open|vrije?|leeg|lege|niets|niks|frei|freie[nr]?|leere?[nr]?|nichts|libres?|vides?|rien|nada|vaci[oa]s?|liber[oaie]|vuot[oaie]|niente|nulla|without (?:plans|a plan)|zonder plan\\w*|ohne (?:plan|programm)|sans (?:plan|programme)|sin (?:plan|planes)|senza (?:piani|programm[ai])|still to plan');
const TWICE = re('twice|two times|doubles?|duplicates?|the same place|dubbele?|twee ?keer|twee ?maal|zwei ?mal|doppelte?n?|deux fois|doublons?|dos veces|repetid[oa]s?|repito|repetimos|duplicad[oa]s?|due volte|doppi[oae]?|ripet\\w*');
const TOO_MUCH = re('too (?:full|busy|much|packed|long|late)|late|te (?:vol|druk|veel|lang|laat)|laat|zu (?:voll|viel|lang|spat)|spat|trop (?:charge|chargee|rempli|remplie|plein|pleine|long|longue|tard)|tard|demasiad[oa]|tarde|troppo \\w+|tardi');
const BUSIEST = re('busiest|fullest|most (?:packed|full|stops|places|to do)|heaviest|drukste|drukst|volste|volst|meeste|vollste[nr]?|vollsten|anstrengendste[nr]?|stressigste[nr]?|meisten|plus (?:charge|chargee|rempli|remplie|plein|pleine|intense|d arrets)|le plus de|mas (?:cargado|cargada|lleno|llena|ocupado|ocupada|ajetreado|intenso|paradas)|piu (?:pieno|piena|intenso|intensa|carico|carica|impegnativo|impegnativa|tappe)');
const QUIETEST = re('quietest|easiest|lightest|least|calmest|most relaxed|lazy|rustigste?|lichtste|kalmste|minste|ruhigste[nr]?|entspannteste[nr]?|leerste[nr]?|wenigsten|plus (?:calme|tranquille|leger|legere|repos\\w*)|moins (?:charge|chargee|rempli)|le moins de|mas (?:tranquilo|tranquila|ligero|relajado)|menos (?:cargado|lleno|paradas)|piu (?:tranquillo|tranquilla|leggero|leggera|rilassat[oa]|calm[oa])|meno (?:pieno|piena|carico|tappe)');
const BOOKED = re('book|booked|bookings?|reserv\\w*|geboekt|boek|boeken|boekingen|boeking|gereserveerd|gebucht|buchen|buchung|buchungen|prenot\\w*|arranged|geregeld|regelen|organisiert|confirmed|bevestigd|bestatigt|confirmee?s?|confirmad[oa]s?|confermat[oiae]|tickets?|kaartjes|fahrkarten?|tickets?|billets?|billetes?|bigliett[oi]|sorted|missing|ontbreekt|fehlt|manque|falta|faltan|manca|mancano');
const STILL = re('still|yet|not|nog|niet|noch|nicht|encore|reste|pas|falta|faltan|queda|quedan|pendientes?|no|ancora|manca|mancano|resta|non|missing|ontbreekt|fehlt|manque|open|left|todo');
const ALREADY = re('already|al|reeds|schon|bereits|deja|ya|gia');
const FLIGHT = re('flights?|fly|flying|planes?|vlucht|vluchten|vliegtuig|vliegen|vliegtickets?|\\w*flug|\\w*fluge|flieger|vols?|avion|vuelos?|vol[oi]|aere[oi]|heenvlucht|terugvlucht');
const OUTBOUND = re('out|outbound|there|heen|heenvlucht|heenreis|hin|hinflug|aller|ida|andata');
const RETURN = re('return|home|back|terug|terugvlucht|terugreis|ruckflug|zuruck|heimflug|retour|vuelta|regreso|ritorno');
const MODE_WORDS = {
  train: re('trains?|trein|treinen|treinkaartjes|treintickets?|zug|zuge|zugticket\\w*|zugfahrt|bahn|tren|trenes|treno|treni'),
  bus: re('bus|buses|busse|bussen|autobus|autobuses|autocar|coach|pullman|fernbus|busticket\\w*|busfahrt|corriera'),
  car: re('car|rental|auto|huurauto|autohuur|mietwagen|mietauto|leihwagen|wagen|voiture|coche|macchina|noleggio|autonoleggio'),
  ferry: re('ferry|ferries|veerboot|veer|boot|schiff|boat|bateau|barco|traghetto|ferri'),
};
const TRAVEL = re('travel|get (?:from|to|there)|go from|drive|driving|ride|journey|transfer|by (?:train|bus|car)|transport|vervoer|hoe (?:kom|komen|ga|gaan|reis|reizen|geraak|geraken)|reis|reizen|rit|rijden|rijd|fahrt|fahren|fahre|reisen|reise|wie komme[n]?|womit|verkehrsmittel|trajet|aller|allons|va t on|vais|voyage|voyager|se rendre|rendre|trayecto|viaje|viajar|viajamos|como (?:voy|vamos|llego|llegamos|viajo)|ir de|tragitto|viaggio|viaggiare|viaggiamo|tratta|come (?:vado|andiamo|arrivo|arriviamo|ci|raggiungo|raggiungiamo|si)|spostiamo|sposto|waarmee|hoe geraken|in che modo|con que');
const MOVES = re('arriv\\w*|leave|leaving|depart\\w*|aankom\\w*|aan|vertrek\\w*|verlaten|ankomm\\w*|ankunft|abfahr\\w*|abfahrt|abreis\\w*|losfahren|verlassen|pars|part|partons|partez|partir|quitt\\w*|lleg\\w*|salgo|salimos|salida|sale|nos vamos|marcha\\w*|parto|partiamo|partenza|partire|lasci\\w*|naar|nach|get to|reach');
const WHEN = re('when|wanneer|wann|quand|cuando|quando|(?:which|what) days?|(?:op )?welke dag\\w*|welche[mnrs]? tag\\w*|quels? jours?|que dias?|(?:in )?(?:che|quale|quali) giorn[oi]');
const TOWNS = re('towns?|cities|city|places|destinations?|steden|stad|plaatsen|bestemming\\w*|stadte|stadt|orte|ziele|reiseziele|villes?|destinations|ciudad(?:es)?|destinos?|lugares|citta|destinazion[ei]|luoghi|route|routes|itinerary|reisroute|reiseroute|itineraire|itinerario|ruta|percorso|overview|overzicht|uberblick');
const WHOLE = re('trip|holiday|vacation|reis|vakantie|reise|urlaub|voyage|vacances|sejour|viaje|vacaciones|viaggio|vacanza|vacanze|months?|maand|monat|mois|mes|mese|begins?|begint|beginnen|beginnt|starts?|start|startet|commence|debut|empieza|empezamos|comienza|inizia|iniziamo|comincia|cominciamo|total|totaal|insgesamt|gesamt|totale?|all|weekday');
const HOME = re('home|naar huis|thuis|nach hause|heim|zuhause|a la maison|chez (?:nous|moi)|rentr\\w*|volvemos|vuelvo|volver|regres\\w*|a casa|torn\\w*');
const LONGEST = re('longest|langste[nr]?|plus longue?|mas larg[oa]|piu lung[oa]');
const TIME = re('what time|hoe laat|wie ?viel uhr|um wie viel|quelle heure|que hora|a que hora|che ora');
const FIRST = re('first|eerste|erste[nrsm]?|premiere?|primer[oa]?|prim[oa]');
const LAST = re('last|final|laatste|letzte[nrsm]?|derniere?|ultim[oa]');
const PART = 'mornings?|afternoons?|evenings?|nights?|ochtend|middag|avond|nacht|morgen|vormittag|nachmittag|abend|matin|matinee|apres midi|soir|soiree|manana|tarde|noche|mattina|pomeriggio|sera|serata';

const ORDINALS = [
  'first|1st|eerste|erste[nrsm]?|premiere?|1er|primer[oa]?|prim[oa]', 'second|2nd|tweede|zweite[nrsm]?|deuxieme|seconde?|segund[oa]|second[oa]', 'third|3rd|derde|dritte[nrsm]?|troisieme|tercer[oa]?|terz[oa]',
  'fourth|vierde|vierte[nrsm]?|quatrieme|cuart[oa]|quart[oa]', 'fifth|vijfde|funfte[nrsm]?|cinquieme|quint[oa]', 'sixth|zesde|sechste[nrsm]?|sixieme|sext[oa]|sest[oa]',
  'seventh|zevende|sieb(?:en)?te[nrsm]?|septieme|septim[oa]|settim[oa]', 'eighth|achtste|achte[nrsm]?|huitieme|octav[oa]|ottav[oa]', 'ninth|negende|neunte[nrsm]?|neuvieme|noven[oa]|non[oa]', 'tenth|tiende|zehnte[nrsm]?|dixieme|decim[oa]',
];
const CARDINALS = ['one|een|eins|un|uno', 'two|twee|zwei|deux|dos|due', 'three|drie|drei|trois|tres|tre', 'four|vier|quatre|cuatro|quattro', 'five|vijf|funf|cinq|cinco|cinque', 'six|zes|sechs|seis|sei',
  'seven|zeven|sieben|sept|siete|sette', 'eight|acht|huit|ocho|otto', 'nine|negen|neun|neuf|nueve|nove', 'ten|tien|zehn|dix|diez|dieci'];
const ORDINAL_DAY = ORDINALS.map((o) => re(`(?:${o}) (?:${DAY_WORD}|${PART})`));
const CARDINAL_DAY = CARDINALS.map((c) => re(`(?:day|dag|tag|jour|dia|giorno) (?:${c})`));
const DAY_NUMBER = [re('(?:day|dag|tag|jour|dia|giorno|giornata) (?:number |nummer |nr |numero )?(\\d{1,3})'), re(`(\\d{1,3}) ?(?:st|nd|rd|th|e|de|ste|er|eme|o|a)? (?:day|dag|tag|jour|dia|giorno)`)];
const LAST_DAY = re(`(?:last|final|laatste|letzte[nrsm]?|derniere?|ultim[oa]) (?:${DAY_WORD}|${PART})`);
const WEEKDAY_WORDS = ['sundays?|zondag|sonntags?|dimanche|domingo|domenica', 'mondays?|maandag|montags?|lundi|lunes|lunedi', 'tuesdays?|dinsdag|dienstags?|mardi|martes|martedi',
  'wednesdays?|woensdag|mittwochs?|mercredi|miercoles|mercoledi', 'thursdays?|donderdag|donnerstags?|jeudi|jueves|giovedi', 'fridays?|vrijdag|freitags?|vendredi|viernes|venerdi', 'saturdays?|zaterdag|samstags?|sonnabend|samedi|sabado|sabato'].map(re);
const FROM_WORDS = new Set(['from', 'leave', 'leaving', 'van', 'uit', 'verlaten', 'von', 'aus', 'de', 'depuis', 'quitte', 'quittons', 'quitter', 'desde', 'da', 'dalla', 'lascio', 'lasciamo', 'vanuit', 'vanaf']);

/** One letter off in a long word: "Salzbrug". */
function near(a, b) {
  if (a === b) return true;
  // "Uffizien" and "Uffizi": a language may put an ending on a name.
  if (Math.min(a.length, b.length) >= 6 && Math.abs(a.length - b.length) <= 2 && (a.startsWith(b) || b.startsWith(a))) return true;
  if (a.length < 6 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  let j = 0;
  while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j += 1;
  return Math.max(a.length, b.length) - i - j <= 1 || (a.length === b.length && a.length - i - j === 2 && a[i] === b[i + 1] && a[i + 1] === b[i]);
}

/** The trip's towns in the question, in the order they are said: [{ town, at }]. */
function townsIn(q, towns) {
  const tokens = q.trim().split(' ');
  const out = [];
  for (const t of towns) {
    const at = [t.name, ...t.also].map((nm) => {
      const w = wordy(nm).trim().split(' ');
      return tokens.findIndex((_, i) => w.every((x, k) => near(tokens[i + k] || '', x)));
    }).filter((i) => i >= 0);
    if (at.length && !out.some((x) => x.name === t.name)) out.push({ name: t.name, at: Math.min(...at), before: tokens[Math.min(...at) - 1] || '' });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Days that hold a place the question names, by two of its words or by one long word no other place has. */
function daysOfPlace(q, days) {
  const tokens = new Set(q.trim().split(' ').filter((t) => t.length > 3));
  const words = days.flatMap((d) => d.stops.flatMap((s) => [...new Set(wordy(s.name).trim().split(' '))]));
  const skip = new Set(days.flatMap((d) => [d.town, ...d.also]).flatMap((x) => wordy(x).trim().split(' ')));
  const often = (w) => new Set(days.flatMap((d) => d.stops.map((s) => s.name)).filter((nm) => wordy(nm).includes(` ${w} `))).size;
  const score = (nm) => {
    const hit = wordy(nm).trim().split(' ').filter((w) => w.length > 3 && !skip.has(w) && [...tokens].some((t) => near(t, w)));
    return hit.length > 1 || (hit.length === 1 && hit[0].length > 4 && often(hit[0]) === 1) ? hit.length : 0;
  };
  if (!words.length) return [];
  const best = Math.max(0, ...days.flatMap((d) => d.stops.map((s) => score(s.name))));
  return best ? days.filter((d) => d.stops.some((s) => score(s.name) === best)) : [];
}

/** A place the trip does not hold ("a week in Rome"): then the question is not about this trip. */
function namesElsewhere(question, lang, known) {
  const tokens = String(question).replace(/[^\p{L}\p{N}'’ -]+/gu, ' ').split(/[\s'’-]+/).filter(Boolean);
  const knows = (t) => [...known].some((k) => near(foldName(t), k)) || WEEKDAY_WORDS.some((w) => w.test(foldName(t)));
  return tokens.some((t, i) => {
    if (i === 0 || t.length < 3 || !/^\p{Lu}\p{Ll}/u.test(t) || knows(t)) return false;
    // German writes every noun with a capital: there only a word behind "nach" or "von" can be a place.
    return lang !== 'de' || (/^(?:nach|von|bis)$/i.test(tokens[i - 1]) && !/^(?:Hause|Zug|Bus|Tag)$/.test(t));
  });
}

const unknown = (about) => ({ kind: 'unknown', about });

/**
 * Which of the notes answers a question. Returns
 *
 *   { kind: 'note', note, use, day?, leg?, rows? }   `use` holds the indexes of the notes, the best first
 *   { kind: 'unknown', about }   booking_code, hotel_address, hotel_name, names, notes, spent, passport, phone:
 *                                things a trip may hold and Ask never sees; part_cost, day_cost, total: no figure;
 *                                other: not a question about this trip, so the normal Ask answers it
 *
 * By rules, never a guess: `other` costs a traveller nothing, a wrong note does.
 */
export function tripAnswer(question, lang, notes) {
  const q = wordy(question);
  const is = (r) => r.test(q);
  const of = (kind) => notes.filter((n) => n.kind === kind);
  const index = (n) => notes.indexOf(n);
  const one = (kind, extra = {}) => { const n = of(kind)[0]; return n ? { kind: 'note', note: kind, use: [index(n)], ...extra } : unknown(kind); };
  const answerDays = (list) => (list.length ? { kind: 'note', note: 'day', day: list[0].day, use: list.map(index) } : unknown('other'));
  const answerLegs = (list) => (list.length ? { kind: 'note', note: 'leg', leg: list[0].leg, ...(list[0].day ? { day: list[0].day } : {}), use: list.map(index) } : unknown('other'));

  const days = of('day');
  const legs = of('leg');
  const [overview] = of('overview');
  const towns = overview?.towns || [];
  const said = townsIn(q, towns);
  const inTown = (nm) => days.filter((d) => d.town === nm);

  /* what Ask must not know */
  if (is(PASSPORT)) return unknown('passport');
  if (is(PHONE)) return unknown('phone');
  if (is(NOTES) && !is(COUNTING)) return unknown('notes');
  const aboutBooking = is(BOOKED) || is(FLIGHT) || is(STAY) || Object.values(MODE_WORDS).some(is);
  if ((is(CODE) && !is(COUNTING) && aboutBooking) || is(re('pnr|localizador|record locator|\\w+(?:boekings|reserverings|buchungs|reservierungs)(?:code|nummer)|(?:boekings|reserverings|buchungs|reservierungs|bevestigings|bestatigungs)(?:code|nummer)'))) return unknown('booking_code');
  if (is(WIFI)) return unknown('notes');
  if (is(ADDRESS)) return unknown('hotel_address');
  if (is(STAY)) {
    if (is(WHERE)) return unknown('hotel_address');
    if (is(NAMED) || (is(WHICH) && !is(STILL) && !is(COST) && !is(QUANT) && !is(WHEN))) return unknown('hotel_name');
  }
  if (is(SPENT)) return unknown('spent');
  if (is(PEOPLE_NAMES) && !is(HOW_MANY_ARE_WE) && !is(QUANT)) return unknown('names');

  const known = new Set([...towns.flatMap((t) => [t.name, ...t.also]), ...days.flatMap((d) => d.stops.map((s) => s.name)), 'viantra'].flatMap((x) => wordy(x).trim().split(' ')));
  const elsewhere = namesElsewhere(question, lang, known);

  /* which day is meant, when one is */
  const number = DAY_NUMBER.map((r) => r.exec(q)?.[1]).find(Boolean) ?? null;
  const ordinal = ORDINAL_DAY.findIndex((r) => is(r));
  const cardinal = CARDINAL_DAY.findIndex((r) => is(r));
  const weekday = WEEKDAY_WORDS.findIndex((r) => is(r));
  const pool = said.length ? inTown(said[0].name) : days;
  let picked = null;
  if (number != null) picked = days.filter((d) => d.day === Number(number));
  else if (cardinal >= 0) picked = days.filter((d) => d.day === cardinal + 1);
  else if (is(LAST_DAY)) picked = pool.slice(-1);
  else if (ordinal >= 0) picked = pool.filter((_, i) => i === ordinal);
  else if (weekday >= 0) picked = days.filter((d) => d.weekday === WEEKDAYS[weekday]);

  // "Where do we sleep in Vienna?" asks for the house; "on day 3" is answered by the day's town.
  if (!picked && is(WHERE) && is(SLEEP)) return unknown('hotel_address');

  /* money */
  if (is(COST)) {
    if (elsewhere) return unknown('other');
    const whole = of('total')[0];
    if (picked || is(PER_DAY)) return whole?.perDay != null && !picked ? one('total') : unknown('day_cost');
    if ((aboutBooking || said.length) && !is(re('trip|reis|reise|voyage|viaje|viaggio|total|totaal|insgesamt|totale'))) return unknown('part_cost');
    return one('total');
  }

  /* bookings */
  const modes = Object.keys(MODE_WORDS).filter((m) => is(MODE_WORDS[m]));
  if (is(BOOKED) && of('bookings').length && !elsewhere) {
    const { rows } = of('bookings')[0];
    const here = (x) => !said.length || said.some((t) => t.name === x.town) || (x.from && said.some((t) => t.name === x.from && FROM_WORDS.has(t.before)));
    const wanted = rows.filter((x) => {
      if (x.key.startsWith('flight')) return is(FLIGHT) && (is(OUTBOUND) === is(RETURN) || (x.key === 'flight-out' ? is(OUTBOUND) : is(RETURN)));
      if (x.key.startsWith('stay')) return is(STAY) && here(x);
      if (x.key.startsWith('leg')) return modes.includes(x.mode) && here(x);
      return x.key === 'car' && modes.includes('car');
    });
    const asks = is(FLIGHT) || is(STAY) || modes.length > 0;
    let list = wanted;
    if (!asks) list = said.length ? rows.filter((x) => x.key.startsWith('stay') && here(x)) : rows.filter((x) => x.done === (is(ALREADY) && !is(STILL)));
    // "Which hotels are still open?": of the ones asked for, only those.
    if (asks && is(WHICH) && is(STILL)) list = wanted.filter((x) => !x.done);
    return one('bookings', { rows: Object.fromEntries(list.map((x) => [x.key, x.done])) });
  }

  /* who */
  if (is(HOW_MANY_ARE_WE) || ((is(QUANT) || is(COUNTING)) && (is(ADULTS) || is(KIDS) || is(PEOPLE)) && !is(NIGHTS))) return one('party');
  if ((is(KIDS) || is(ADULTS)) && !elsewhere) return one('party');

  /* checks over all days */
  if (is(TWICE) && !elsewhere) return one('checks');
  if (!picked && !elsewhere) {
    if (is(BUSIEST) || is(QUIETEST)) {
      const size = (d) => d.stops.length + d.own;
      const sizes = (pool.length ? pool : days).map(size);
      const goal = is(BUSIEST) ? Math.max(...sizes) : Math.min(...sizes);
      if (is(A_DAY)) return answerDays(pool.filter((d) => size(d) === goal));
    }
    if (is(FREE) && is(A_DAY)) { const c = of('checks')[0]; return one('checks', c?.free.length ? { day: c.free[0] } : {}); }
    if (is(A_DAY) && is(TOO_MUCH) && !is(TIME)) { const c = of('checks')[0]; return one('checks', c?.late.length ? { day: c.late[0].day } : {}); }
  }

  /* the way between two towns */
  const between = (a, b) => legs.filter((l) => {
    const i = towns.findIndex((t) => t.name === l.from);
    const [x, y] = [a, b].map((nm) => towns.findIndex((t) => t.name === nm)).sort((m, n) => m - n);
    return i >= x && i < y;
  });
  const travels = is(TRAVEL) || modes.length > 0;
  if (!elsewhere && said.length > 1 && (travels || is(MOVES) || is(HOW_LONG) || is(WHEN))) return answerLegs(between(said[0].name, said[1].name));
  if (!elsewhere && said.length === 1 && !picked && !is(NIGHTS) && (travels || is(MOVES)) && !(is(HOW_LONG) && !travels)) {
    const [t] = said;
    const [to, from] = [legs.filter((l) => l.to === t.name), legs.filter((l) => l.from === t.name)];
    const way = FROM_WORDS.has(t.before) && from.length ? from : to;
    if (way.length) return answerLegs(way);
    // The first town is reached from home, and the trip says nothing about that road but its day.
    return is(WHEN) || is(TIME) ? answerDays(inTown(t.name).slice(0, 1)) : unknown('other');
  }
  if (!elsewhere && !said.length && !picked && (modes.length || is(TRAVEL)) && legs.length) {
    if (is(LONGEST)) return answerLegs([[...legs].sort((a, b) => (b.minutes || 0) - (a.minutes || 0))[0]]);
    const ours = legs.filter((l) => modes.includes(l.mode));
    if (ours.length) return answerLegs(ours);
  }
  if (picked?.length && travels && legs.some((l) => l.day === picked[0].day) && !is(TIME)) return answerLegs(legs.filter((l) => l.day === picked[0].day));

  /* one day */
  if (picked) return elsewhere ? unknown('other') : answerDays(picked);
  if (elsewhere) return unknown('other');
  if (is(NIGHTS) && is(QUANT)) return one('overview');
  if (is(HOW_LONG) && (said.length || is(WHOLE))) return one('overview');
  const busy = pool.filter((d) => d.stops.length);
  // "the last thing I do", "the last stop": the last day with something on it. "The last town" is the overview's.
  if (is(LAST) && !is(TOWNS)) return answerDays(busy.slice(-1));
  if (is(FIRST) && !is(TOWNS)) return answerDays(busy.slice(0, 1));
  if (said.length) return answerDays(is(WHEN) ? inTown(said[0].name).slice(0, 1) : inTown(said[0].name));
  const atPlace = daysOfPlace(q, days);
  if (atPlace.length) return answerDays(atPlace);
  if (is(TOWNS) || (is(WHOLE) && (is(WHEN) || is(WHICH) || is(QUANT) || is(TOWNS))) || (is(WHEN) && (is(MOVES) || is(HOME))) || is(HOME) || (is(MOVES) && is(WHOLE))) return one('overview');
  return unknown('other');
}
