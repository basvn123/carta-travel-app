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
const ADVICE = re('can|could|should|would|zou|zouden|wurden?|wurdest|best|better|good|cheap|cheapest|recommend\\w*|advice|worth|beste|goede?|goedkoop\\w*|kan|kun|kunnen|aanrad\\w*|kann|kannst|konnen|gute[nrs]?|gunstig\\w*|empfehl\\w*|sollte\\w*|peut|peux|pouvons|meilleure?s?|bons?|bonnes?|recommand\\w*|conseil\\w*|puedo|podemos|mejor|mejores|buen[oa]?s?|barat[oa]s?|recomiend\\w*|posso|possiamo|miglior[ei]|buon[oaie]?|economic[oaie]|consigli\\w*');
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
const PEOPLE = re('people|gente|gens|leute|persons?|travell?ers|passengers|mensen|man|personen|reizigers|leute|reisende\\w*|personnes|voyageurs|personas|viajeros|pasajeros|persone|viaggiatori|passeggeri|group size|groepsgrootte');
const HOW_MANY_ARE_WE = re('how many (?:are we|of us|are (?:going|coming|travelling|traveling))|(?:met|zijn we met) hoeveel|hoeveel (?:zijn|gaan) (?:we|wij|er)|wie ?viele (?:sind|fahren|reisen) (?:wir|mit)|zu wie ?viel\\w*|on est combien|(?:on part|partons|partez|on voyage|voyageons) a combien|nous sommes combien|on sera combien|somos cuantos|(?:a )?combien (?:sommes|serons|est on|on est|partons|part on|de nous)|cuantos (?:somos|vamos|viajamos|seremos)|quanti (?:siamo|saremo|partiamo|viaggiamo|andiamo)');
const DAY_WORD = 'days?|dag|dagen|tage?n?|jours?|journees?|dias?|jornadas?|giorn[oi]|giornat[ae]';
const A_DAY = re(DAY_WORD);
const FREE = re('free|empty|nothing|unplanned|open|vrije?|leeg|lege|niets|niks|frei|freie[nr]?|leere?[nr]?|nichts|libres?|vides?|rien|nada|vaci[oa]s?|liber[oaie]|vuot[oaie]|niente|nulla|without (?:plans|a plan)|zonder plan\\w*|ohne (?:plan|programm)|sans (?:plan|programme)|sin (?:plan|planes)|senza (?:piani|programm[ai])|still to plan');
const TWICE = re('twice|two times|doubles?|duplicates?|the same place|dubbele?|twee ?keer|twee ?maal|zwei ?mal|doppelte?n?|deux fois|doublons?|dos veces|repetid[oa]s?|repito|repetimos|duplicad[oa]s?|due volte|doppi[oae]?|ripet\\w*');
const TOO_MUCH = re('too (?:full|busy|much|packed|long|late)|late|te (?:vol|druk|veel|lang|laat)|laat|zu (?:voll|viel|lang|spat)|spat|trop (?:charge|chargee|rempli|remplie|plein|pleine|long|longue|tard)|tard|demasiad[oa]|tarde|troppo \\w+|tardi');
const BUSIEST = re('busiest|fullest|most (?:packed|full|stops|places|to do)|heaviest|drukste|drukst|volste|volst|meeste|vollste[nr]?|vollsten|anstrengendste[nr]?|stressigste[nr]?|meisten|plus (?:charge|chargee|rempli|remplie|plein|pleine|intense|d arrets)|le plus de|mas (?:cargado|cargada|lleno|llena|ocupado|ocupada|ajetreado|intenso|paradas)|piu (?:pieno|piena|intenso|intensa|carico|carica|impegnativo|impegnativa|tappe)');
const QUIETEST = re('quietest|easiest|lightest|least|calmest|most relaxed|lazy|rustigste?|lichtste|kalmste|minste|ruhigste[nr]?|entspannteste[nr]?|leerste[nr]?|wenigsten|plus (?:calme|tranquille|leger|legere|repos\\w*)|moins (?:charge|chargee|rempli)|le moins de|mas (?:tranquilo|tranquila|ligero|relajado)|menos (?:cargado|lleno|paradas)|piu (?:tranquillo|tranquilla|leggero|leggera|rilassat[oa]|calm[oa])|meno (?:pieno|piena|carico|tappe)');
const BOOKED = re('book|booked|bookings?|reserv\\w*|geboekt|boek|boeken|boekingen|boeking|gereserveerd|gebucht|buchen|buchung|buchungen|prenot\\w*|arranged|geregeld|regelen|organisiert|confirmed|bevestigd|bestatigt|confirmee?s?|confirmad[oa]s?|confermat[oiae]|tickets?|kaartjes|fahrkarten?|tickets?|billets?|billetes?|bigliett[oi]|sorted|missing|ontbreekt|ontbreken|fehlt|fehlen|manque|manquent|falta|faltan|manca|mancano');
const STILL = re('still|yet|not|nog|niet|noch|nicht|encore|reste|pas|falta|faltan|queda|quedan|pendientes?|no|ancora|manca|mancano|resta|non|missing|ontbreekt|ontbreken|fehlt|fehlen|manque|manquent|open|left|todo');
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
/** The way of travel a question names, wider than what a booking is called: "the drive" is by car. */
const WAYS = {
  ...MODE_WORDS,
  car: re(`${MODE_WORDS.car.source}|drive|driving|autorit|autofahrt|(?:we|wij|ik) rijden?|rijd(?:en)? (?:we|wij|ik)`),
  plane: FLIGHT,
  // Folded, "die Fähre" and "ich fahre" are one word: the article tells them apart.
  ferry: re(`${MODE_WORDS.ferry.source}|(?:die|der|eine|einer) fahre`),
  bike: re('bikes?|bicycles?|cycle|cycling|fiets|fietsen|fahrrad|rad|radfahren|velo|bici|bicicleta|bicicletta|biking'),
  walk: re('walk|walking|on foot|lopen|wandelen|wandeling|te voet|zu fuss|laufen|spaziergang|a pied|marche|a pie|andando|caminando|caminar|a piedi|camminare|camminando'),
};
const TRAVEL = re('travel|travell?ing|get (?:from|to|there)|go from|drive|driving|ride|journey|transfer|by (?:train|bus|car)|transport|vervoer|hoe (?:kom|komen|ga|gaan|reis|reizen|geraak|geraken)|reis|reizen|rit|rijden|rijd|fahrt|fahren|fahre|reisen|reise|wie komme[n]?|womit|verkehrsmittel|trajet|aller|allons|va t on|vais|voyage|voyager|se rendre|rendre|trayecto|viaje|viajar|viajamos|como (?:voy|vamos|llego|llegamos|viajo)|ir de|tragitto|viaggio|viaggiare|viaggiamo|tratta|come (?:vado|andiamo|arrivo|arriviamo|ci|raggiungo|raggiungiamo|si)|spostiamo|sposto|waarmee|hoe geraken|in che modo|con que');
const MOVES = re('arriv\\w*|komme[nt]?|kommt|komen|kom|komt|venimos|veniamo|leave|leaving|depart\\w*|aankom\\w*|aan|vertrek\\w*|verlaten|ankomm\\w*|ankunft|abfahr\\w*|abfahrt|abreis\\w*|losfahren|verlassen|pars|part|partons|partez|partir|quitt\\w*|lleg\\w*|salgo|salimos|salida|sale|nos vamos|marcha\\w*|parto|partiamo|partenza|partire|lasci\\w*|naar|nach|get to|reach');
const WHEN = re('when|wanneer|wann|quand|cuando|quando|(?:which|what) days?|(?:op )?welke dag\\w*|welche[mnrs]? tag\\w*|quels? jours?|que dias?|(?:in )?(?:che|quale|quali) giorn[oi]');
const TOWNS = re('towns?|cities|city|places|destinations?|steden|stad|plaatsen|bestemming\\w*|stadte|stadt|orte|ziele|reiseziele|villes?|destinations|ciudad(?:es)?|destinos?|lugares|citta|destinazion[ei]|luoghi|route|routes|itinerary|reisroute|reiseroute|itineraire|itinerario|ruta|percorso|overview|overzicht|uberblick');
const WHOLE = re('trip|holiday|vacation|reis|vakantie|reise|urlaub|voyage|vacances|sejour|viaje|vacaciones|viaggio|vacanza|vacanze|months?|maand|monat|mois|mes|mese|begins?|begint|beginnen|beginnt|starts?|start|startet|commence|debut|empieza|empezamos|comienza|inizia|iniziamo|comincia|cominciamo|total|totaal|insgesamt|gesamt|totale?|all|weekday');
const HOME = re('home|naar huis|thuis|nach hause|heim|zuhause|a la maison|chez (?:nous|moi)|rentr\\w*|volvemos|vuelvo|volver|regres\\w*|a casa|torn\\w*');
const LONGEST = re('longest|langste[nr]?|plus longue?|mas larg[oa]|piu lung[oa]');
// Another trip than this one: "our last trip", "le voyage precedent". Whose word it is does not matter: the notes hold one trip.
const A_TRIP = 'trips?|holidays?|vacations?|journeys?|reis|reisje|reizen|vakantie|reisen?|urlaub|ferien|voyages?|vacances|sejour|viajes?|vacaciones|viaggio?|vacanz[ae]';
const A_TIME = `${A_TRIP}|time|year|month|summer|winter|spring|autumn|keer|jaar|maand|zomer|mal|jahr|monat|sommer|fois|annee|an|ete|hiver|vez|ano|verano|invierno|volta|anno|estate|inverno`;
const A_WEEKDAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:maan|dins|woens|donder|vrij|zater|zon)dag|(?:mon|diens|donners|frei|sams|sonn)tag|mittwoch|sonnabend|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|lunes|martes|miercoles|jueves|viernes|sabado|domingo|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica';
const OTHER_TRIP = re([
  `(?:last|past|previous|next|vorige|afgelopen|volgende|letzte[nrsm]?|vorige[nrsm]?|vergangene[nrsm]?|nachste[nrsm]?|pasado|proximo|scors[oa]|prossim[oa]) (?:${A_WEEKDAY})|(?:${A_WEEKDAY}) (?:dernier|passe|prochain|pasado|proximo|que viene|scors[oa]|passat[oa]|prossim[oa])`,
  `(?:last|first|previous|next|other|another|past|earlier|second|third|future|old|former|his|her|their) (?:${A_TIME})`,
  `(?:vorige|vorig|laatste|eerste|volgende?|andere?|afgelopen|tweede|derde|vroegere|eerdere|haar|hun) (?:${A_TIME})`,
  `(?:letzte|erste|nachste|vorige|vorherige|andere|vergangene|fruhere|zweite|dritte|seine)[nrsm]? (?:${A_TIME})`,
  `(?:dernier|premier|precedent|autre|second|ancien|prochain|deuxieme|troisieme|leur)(?:e|es|s|ne)? (?:${A_TIME})|(?:${A_TIME}) (?:dernier|precedent|prochain|passe|suivant|d avant|d apres)(?:e|es|s)?`,
  `(?:(?:ultim|primer|proxim|otr|pasad|segund|tercer)(?:[oa]s?)?|anterior) (?:${A_TIME})|(?:${A_TIME}) (?:anterior(?:es)?|pasad[oa]s?|proxim[oa]s?|siguientes?|que viene)`,
  `(?:ultim|prim|prossim|scors|altr|second|terz)[oaie] (?:${A_TIME})|(?:precedente|loro) (?:${A_TIME})|(?:${A_TIME}) (?:precedent[ei]|scors[oaie]|prossim[oaie]|passat[oaie]|successiv[oaie])`,
  `vor (?:der|dem|unserer|unserem) (?:${A_TRIP})|(?:we|wij|ik|nog) voor (?:de|onze) (?:${A_TRIP})`,
].join('|'));
// "What does a trip to Vienna cost?": any trip, not this one.
const ANY_TRIP = re(`(?:a|an|een|eine[rnm]?|ein|une?|una|un) (?:${A_TRIP})`);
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
    if (out.some((x) => x.name === t.name)) continue;
    const found = [t.name, ...t.also].map((nm) => {
      const w = wordy(nm).trim().split(' ');
      return { at: tokens.findIndex((_, i) => w.every((x, k) => near(tokens[i + k] || '', x))), size: w.length };
    }).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at || b.size - a.size);
    if (found.length) out.push({ name: t.name, ...found[0], before: tokens[found[0].at - 1] || '' });
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * The place of the trip a question names: { days, tokens }, or null. Every word
 * that belongs to a name has to belong to this one: with Ponte Vecchio and
 * Palazzo Pitti in the trip, "Palazzo Vecchio" is neither.
 *
 * Each word of the names is counted and compared once. The first version walked
 * every stop for every stop, and a hostile body cost it seconds.
 */
function placeIn(tokens, days) {
  const skip = new Set(days.flatMap((d) => [d.town, ...d.also]).flatMap((x) => wordy(x).trim().split(' ')));
  const names = new Map();
  for (const d of days) {
    for (const st of d.stops) {
      if (!names.has(st.name)) names.set(st.name, { words: new Set(wordy(st.name).trim().split(' ')), days: new Set() });
      names.get(st.name).days.add(d);
    }
  }
  const holding = new Map();
  for (const n of names.values()) for (const w of n.words) if (w.length > 3 && !skip.has(w)) holding.set(w, [...(holding.get(w) || []), n]);
  const hits = [...new Set(tokens)].filter((t) => t.length > 3)
    .map((t) => ({ t, sort: SORTS.test(` ${t} `), of: new Set([...holding].filter(([w]) => near(t, w)).flatMap(([, list]) => list)) })).filter((h) => h.of.size);
  const telling = hits.filter((h) => !h.sort && !isSmall(h.t));
  const asked = telling.length ? telling : hits.filter((h) => h.sort);
  if (!asked.length) return null;
  const all = [...names.values()].filter((n) => asked.every((h) => h.of.has(n)));
  // "Belém Tower" beside Belém Palace: the word for the sort of place tells them apart.
  const sorted = all.length > 1 ? all.filter((n) => hits.some((h) => h.sort && h.of.has(n))) : [];
  // "Palazzo Vecchio" with only Ponte Vecchio in the trip: a palace is no bridge, so it is a place the trip does not hold.
  const kinds = sortsOf(tokens.filter((t) => !isSmall(t)));
  const fit = (sorted.length ? sorted : all).filter((n) => { const own = sortsOf([...n.words]); return !kinds.length || !own.length || kinds.some((k) => own.includes(k)); });
  // One word does when no other name has it ("Giralda"), or when a word for the sort of place agrees ("the cathedral of Seville").
  const sure = fit.length === 1 ? fit : asked.length > 1 ? fit : [];
  if (!sure.length || (sure.length === 1 && asked.length === 1 && asked[0].t.length < 5)) return null;
  const on = new Set(sure.flatMap((n) => [...n.days]));
  return { days: days.filter((d) => on.has(d)), tokens: new Set(tokens.filter((t) => SORTS.test(` ${t} `) || sure.some((n) => n.words.has(t)) || hits.some((h) => h.t === t && sure.some((n) => h.of.has(n))))) };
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

/* ---- is that all the question asks? ---- */

/**
 * A note is an answer only when the question asks for what the note holds. A
 * list of what it does not hold (weather, tickets, dogs) never ends, so it is
 * the other way round: every word has to be accounted for. It is a town or a
 * place of the trip, one of the note's own subjects (HOLDS), or a small word of
 * the language (SMALL). One word left ("open", "platform", "how old") and Ask
 * answers as it always does.
 *
 * `us` are the words that make it the traveller's own plan: "what do we do in
 * Porto" is about the trip, "what to do in Porto" is about Porto.
 */
const SMALL = {
  en: {
    us: 'i|we|us|our|my|me|ours|mine',
    words: 'a an the this that of in on at to from for with by and is are was were be been am do does did doing have has had got get go goes going will ll s re ve m d it its what which when how where who planned plan plans planning schedule scheduled programme program itinerary up see sees seeing visit visiting happening happen happens stop stops place places thing things please tell show about i we us our my me ours mine exactly actually during so there agenda t haven hasn don any many much long lined currently him her them they he she everyone hello hi hey your yours one ones else put added bring bringing someone',
  },
  nl: {
    us: 'ik|we|wij|ons|onze|mijn|m n',
    words: 'de het een dit dat die deze van in op aan te naar uit voor met bij door er en is zijn was waren ben bent doe doen doet gaan ga gaat heb hebben heeft hebt wordt worden word zien zie ziet bezoek bezoeken bezoekt wat welke welk wanneer hoe waar wie staat staan stond gepland plan plannen planning programma agenda reisplan om tot stop stops plek plekken plaats ding dingen t s n graag mij me je jij jullie dan ergens ik we wij ons onze mijn m zoal allemaal precies nou zit zitten tijdens daar bekijken ondernemen zullen zou al viel gaande had hadden iets hallo hoi komt ie hun ze zij hem haar vindt plaatsvindt veel hier onderweg allen gezet zet zetten ingepland enige niets nemen neem toegevoegd',
  },
  de: {
    us: 'ich|wir|uns|unser\\w*|mein\\w*|mir|mich',
    words: 'der die das den dem des ein eine einen einem einer dies diese diesem diesen dieser von in im am an auf aus zu zum zur nach fur mit bei bis und ist sind war bin mache machen macht tun gehen geht gehe habe haben hat wird werden sehe sehen sieht besuche besuchen besucht besichtigen besichtige was welche welcher welches welchen welchem wann wie wo wer steht stehen geplant plan plane planen programm vor um es bitte stopp stopps ort orte ding dinge eigentlich denn vorgesehen dran gibt ich wir uns unser unsere unserem unseren unserer unseres mein meine meinem meinen meiner mir mich genau so da dort mal alles dann besichtigt besuchst anschauen schauen unternehmen vorhaben tut wahrend uhr viel wieviel los agenda anstehen ansteht vorgenommen sein seid sollen er sie ihr noch hallo als dafur darin statt findet eingeplant unterwegs hier vielen gesetzt eingetragen irgendein irgendeinen nehmen nichts jemand',
  },
  fr: {
    us: 'je|j|on|nous|notre|nos|mon|ma|mes|moi|\\w{3,}ons',
    words: 'le la les l un une des du de d ce cet cette ces c a au aux en dans sur pour par avec et est sont etait sommes suis ai as avons avez ont fait faire fais faisons va vais vas allons aller vont voit voir vois voyons visite visiter visites visitons visitez t il y que qu quoi quel quelle quels quelles quand comment ou qui prevu prevue prevus prevoit programme plan est arret arrets etape etapes lieu lieux chose choses se s fera ferons verra verrons s il te vous plait donc je j on nous notre nos mon ma mes moi exactement bas prevoyons decouvre decouvrons faites n ne me lui leur m sera serai serons serez seront ira irai irons aura aurons ferai feront verrai visiterons visiterai agenda planifie planifiee planifies bonjour rend rendons occupe occupes ils elle elles ici tous toute deja leurs quelqu eux partis font mis mets mettons quelque quelques ajoute rien emmene emmenons',
  },
  es: {
    us: 'yo|mi|mis|nos|nosotros|nuestr[oa]s?|me|\\w+[aei]mos|hago|voy|tengo|empiezo|veo|visito|estoy|salgo|llego|termino|acabo',
    words: 'el la los las lo un una unos unas de del a al en por para con y es son esta estan estoy estamos era ser hay ha he hemos hago hacer hace hacemos voy va vamos ir tengo tenemos tiene veo ver vemos visito visitar visitamos que cual cuales cuando como donde quien planeado planeada planificado previsto prevista programado programa plan agenda parada paradas sitio sitios lugar lugares cosa cosas se le toca favor dime yo mi mis nos nosotros nuestro nuestra nuestros nuestras me exactamente alli hare haremos veremos visitaremos tendremos haciendo viendo estare estara estaremos sere seremos ire iremos vere visitare tendre agendado apuntado haya habra sido hola les os vosotros ellos planes planeamos tenia pensado previstos planeados este ese esa esos esas estos estas mucho muchas muchos nadie todos somos puesto pongo ponemos algun alguna algunos nada sin incluido lleva llevamos',
  },
  it: {
    us: 'io|mio|mia|miei|mie|ci|noi|nostr[oaie]|mi|\\w+iamo|faccio|vado|ho|vedo|visito|sono|comincio|finisco|parto|arrivo',
    words: 'il lo la i gli le l un uno una di del della dei delle dello dell a al alla ai alle allo all da dal dalla in nel nella nei nelle nell su sul sulla per con e ed c cosa che chi quale quali qual quando come dove e sono siamo era sto sta stiamo stare ho ha abbiamo hanno fa fare faccio facciamo vado va andiamo andare vedo vedere vediamo visito visitare visitiamo previsto prevista previsti programma piano pianificato pianificata tappa tappe posto posti luogo luoghi cose si ci mi tocca io mio mia miei mie noi nostro nostra nostri nostre esattamente li faremo vedremo visiteremo avremo facendo saro saremo andro andremo vedro visitero avro agenda programmi pianificati stato ciao loro lui voi cui programmato programmata qui questo questa questi queste quel quella tutti siete messo metto mettiamo qualche niente portiamo aggiunto',
  },
};
for (const l of TRIP_LANGS) {
  SMALL[l].set = new Set(SMALL[l].words.split(' '));
  SMALL[l].is = re(SMALL[l].us);
}
const isSmall = (t) => TRIP_LANGS.some((l) => SMALL[l].set.has(t));

/** Words for a sort of place, a group for each sort: they go with a name ("the castle of São Jorge") and say little alone. */
const SORT_GROUPS = [
  'museums?|musea|museen|musees?|museos?|musei|galler(?:y|ia)|galerie|galeria|galerij', 'church|kerk|kirche|eglise|iglesia|chiesa|cathedral|kathedraal|kathedrale|dom|cathedrale|catedral|cattedrale|duomo|basilica|basiliek|basilika|basilique',
  'castle|kasteel|burg|schloss|chateau|castillo|castello|fortress|fort|vesting|festung|forteresse|fortaleza|fortezza|palace|paleis|palast|palais|palacio|palazzo', 'monastery|klooster|kloster|monastere|monasterio|monastero|convent',
  'tower|toren|turm|tour|torre|campanile', 'bridge|brug|brucke|pont|puente|ponte', 'theatre|theater|teatro|opera|oper', 'square|plein|platz|place|plaza|piazza|praca', 'park|parque|parc|parco|gardens?|tuin|tuinen|garten|jardins?|jardines|giardin[oi]',
  'zoo|dierentuin|tiergarten', 'birthplace|geboortehuis|geburtshaus', 'wijk|viertel|quartier|barrio|quartiere', 'station|bahnhof|gare|estacion|stazione',
];
const SORTS = re(SORT_GROUPS.join('|'));
const SORT_RES = SORT_GROUPS.map(re);
const sortsOf = (list) => SORT_RES.flatMap((r, i) => (list.some((w) => r.test(` ${w} `)) ? [i] : []));

const global = (r) => new RegExp(r.source, 'g');
const ENDS = re('starts?|starting|begins?|finish(?:es|ed)?|ends?|ended|done|klaar|begint|beginnen|begin|eindigt|eindigen|stopt|afgelopen|fertig|beginnt|beginne|beginnen|starten|starte|startet|ende|endet|enden|vorbei|commence|commencons|commencer|finit|finis|finissons|termine|terminons|debute|empieza|empiezo|empezamos|comienza|comenzamos|termina|terminamos|termino|acaba|acabamos|acabo|comincia|cominciamo|comincio|inizia|iniziamo|finisce|finiamo|finisco|terminiamo');
// "When is the trip over", never "do we fly over Lisbon".
const OVER = re('(?:trip|holiday|vacation|journey|it) over');
const PER_PERSON = re('(?:per|a|each|pro|par|por|al?) (?:person|persoon|kopf|nase|personne|tete|persona|testa|cabeza)|each|ieder|jeder|chacun|cada uno|ciascuno');
const ENTIRE = re('whole|entire|full|all|altogether|together|overall|estimated?|estimate|hele|heel|volledige|samen|geschat|alles|ganze[nrs]?|gesamte[nrs]?|zusammen|ungefahr|etwa|about|roughly|ongeveer|environ|toute?|tous|entiere?|ensemble|tod[oa]s?|enter[oa]|junt[oa]s|aproximadamente|mas o menos|tutt[oaie]|inter[oa]|insieme|circa|complessivamente|in all|budget');
const GOING = re('va|voyagent|viaja|viaggiano|reisen|reizen|come|comes|coming|join|joining|mee|meegaan|mit|dabei|mitkommen|mitfahren|kommen|fahren|partent|part|partons|viennent|vient|participent|vienen|viene|van|viajan|vengono|viene|partono|partecipano|there|er');
const DUE = re('have to|need to|to|must|moet|moeten|muss|mussen|il faut|faut|doit|dois|devons|hay que|tenemos que|tengo que|debo|debemos|devo|dobbiamo|everything|anything|something|alles|iets|etwas|tout|quelque chose|todo|algo|tutto|qualcosa|nog iets|there|er|gibt|il y a|nos|resta|restent|finally|now|auto a noleggio|alquiler|rental|location|leih|en regle|in orde');
const COUNT_DAY = [...ORDINAL_DAY, ...CARDINAL_DAY, ...DAY_NUMBER, LAST_DAY];
const A_PLAN = re('plan|plans|planned|planning|programme?|programma|programm|schedule[d]?|itinerary|agenda|gepland|geplant|prevu\\w*|planeado|planeada|planificado|previst[oa]|programado|happening|happens|staat|steht|toca|tocca');
const GO = re('come|comes|coming|go|goes|going|travell?(?:ing|s)?|drive|driving|ride|fly|flying|head(?:ing)?|kom(?:en|t)?|gaan|gaat|ga|reiz?s?(?:en|t)?|rijden|rijd|vertrek\\w*|komme[nt]?|kommt|fahre[nt]?|fahrt|reisen?|gehen?|brechen|viens|venons|vient|arriv\\w*|partons|pars|part|partir|voyag\\w+|allons|va|vais|venimos|vengo|lleg\\w+|vamos|voy|viaj\\w+|salimos|salgo|parti\\w*|parto|veniamo|andiamo|vado|viaggi\\w+|spostiamo');
const REMAIN = re('dort|duermo|dormo|schlafe|stay(?:s|ing)?|spend(?:ing)?|sleep(?:ing)?|remain|blijven|blijf|verblijven|verblijf|slapen|slaap|overnachten|zitten|bleiben?|ubernachten|schlafen|verbringen|restons|reste|rester|dormons|passons|passe|sejournons|quedamos|quedo|quedarnos|estamos|pasamos|dormimos|alojamos|restiamo|resto|stiamo|dormiamo|passiamo|trascorriamo|pernottiamo|fermiamo|soggiorniamo');
const RIDE_HOUR = re('leaves?|leaving|depart\\w*|vertrek\\w*|abfahr\\w*|abreis\\w*|losfahren|partons|partir|pars|part|salimos|salgo|sale|partiamo|parto|parte|arriv\\w*|aankom\\w*|ankomm\\w*|lleg\\w*');
const BEFORE_HOME = re('(?:before|voordat|voor|bevor|avant|antes|prima)(?= .*(?:home|huis|hause|maison|casa|rentrer|volver|vuelta|partir|partire))');
const HOLDS = {
  overview: [OVER, HOW_LONG, NIGHTS, QUANT, WHEN, WHICH, LAST, FIRST, TOWNS, WHOLE, ENTIRE, HOME, MOVES, SLEEP, ENDS, COUNTING, A_DAY, GO, REMAIN, re('total|long|dura|duran|order|volgorde|reihenfolge|ordre|orden|ordine')],
  day: [...COUNT_DAY, ...WEEKDAY_WORDS, WHEN, TIME, BUSIEST, QUIETEST, LAST, FIRST, WHOLE, ENDS, re(PART), A_DAY, TOWNS, GO, REMAIN, HOME, BEFORE_HOME, WHICH],
  leg: [HOW_LONG, TRAVEL, ...Object.values(MODE_WORDS), WHEN, WHICH, LONGEST, MOVES, GO, ...COUNT_DAY, ...WEEKDAY_WORDS, A_DAY, re('take|takes|taking|nemen|nehmen|prenons|prend|prends|prendre|tomamos|cogemos|prendiamo|between|tussen|zwischen|entre|tra|fra|long|ankomst|arrivee|llegada|arrivo|vertrek|depart|departure|arrival|way')],
  party: [HOW_MANY_ARE_WE, COUNTING, QUANT, ADULTS, KIDS, PEOPLE, GOING, TRAVEL, WHOLE, ENTIRE, GO, re('group|groep|gruppe|groupe|grupo|gruppo|size')],
  bookings: [BOOKED, STILL, ALREADY, FLIGHT, OUTBOUND, RETURN, ...Object.values(MODE_WORDS), STAY, WHICH, DUE, TRAVEL],
  checks: [FREE, TWICE, TOO_MUCH, QUANT, WHICH, WHEN, A_DAY, TOWNS, STILL, WHOLE, ENTIRE, GO, REMAIN, ENDS, BUSIEST, QUIETEST, re('cargad[oa]s?|llen[oa]s?|vol|volle|druk|drukke|voll|volle[nrs]?|busy|packed|charge(?:e|s|es)?|remplie?s?|pleine?s?|pien[oa]|same|zelfde|selbe[nr]?|gleiche[nr]?|meme|mism[oa]|stess[oa]|somewhere|anywhere|ergens|irgendwo|quelque part|algun|alguna|algo|qualche|any|iets|etwas|endroits?|sites?|visited')],
  total: [COST, WHOLE, ENTIRE, QUANT, PER_PERSON, PER_DAY, TOWNS, PEOPLE, HOW_MANY_ARE_WE, re('person|persoon|personne|persona|personen|estimate|schatting|schatzung|estimation|estimacion|stima')],
};
for (const k of Object.keys(HOLDS)) HOLDS[k] = HOLDS[k].map(global);
const THERE = re('(?:is|are|was) there|er is|is er|zijn er|gaat er|rijdt er|gibt es|es gibt|il y a|y a t il|hay|c e|ci sono|c era');
const IN_WHAT_WAY = re('how(?! (?:many|long|much))|hoe(?! (?:lang|veel|laat))|wie(?! (?:lange?|viele?))|comment|como|come');
const BOOK_VERB = re('book|booked|bookings?|reserv\\w*|\\w*boek\\w*|gereserveerd|\\w*buch\\w*|prenot\\w*|arranged|geregeld|regelen|organisiert|confirm\\w*|bevestigd|bestatigt|conferm\\w*');
const WHICH_RIDE = re('(?:which|what|welke?|welche[rnms]?|quelle?|que|cual|quale|che) (?:train|bus|trein|zug|tren|treno|autobus|flight|vlucht|flug|vol|vuelo|volo|ferry|car|auto)');

/** Whether the note is about all that is asked. `masked` is the question without the towns and the place it names. */
function onlyAsks(q, masked, answer, lang, { said, place, counted }) {
  const is = (r) => r.test(q);
  let rest = masked;
  for (const r of HOLDS[answer.note]) rest = rest.replace(r, ' ');
  const left = rest.split(' ').filter(Boolean);
  // The page's language first; a traveller may type another, but then the whole question has to be in that one.
  const spoken = [lang, ...TRIP_LANGS.filter((l) => l !== lang)].find((l) => left.every((t) => SMALL[l]?.set.has(t)));
  if (!spoken) return false;
  const us = SMALL[spoken].is.test(q);
  // "Sono liberi a Vienna" is "are free in Vienna": where the town could be meant, "sono" makes nothing the traveller's.
  const mine = SMALL[spoken].is.test(q.replace(NOT_MINE, ' '));
  switch (answer.note) {
    case 'day':
      if (is(TIME) && is(RIDE_HOUR) && !place) return false;
      // "When do we see the Giralda" has a day for an answer; "where is" and "how long at" the Giralda have not.
      if (place) return (is(WHEN) || ((is(TIME) || !!counted) && (us || is(A_PLAN)))) && !is(HOW_LONG);
      if (is(WHERE) && !us) return false;
      // The busiest day of a town is about its crowds; "our busiest day" is the plan's.
      if (said.length && (is(BUSIEST) || is(QUIETEST)) && !mine) return false;
      return us || counted === 'number' || (!!counted && is(A_DAY) && is(ENDS)) || is(BUSIEST) || is(QUIETEST) || (is(A_PLAN) && !(said.length && !is(A_DAY)));
    case 'leg':
      // The note has the day and the length of the ride, not its hour, its number or whether it runs.
      return !is(TIME) && !is(THERE) && !is(WHICH_RIDE) && (us || !is(WHEN)) && (us || is(HOW_LONG) || is(TRAVEL));
    case 'overview':
      // The note says when and where, not how: "how do we get home" is about the road.
      return !is(IN_WHAT_WAY) && (us || said.length === 0 || is(NIGHTS) || is(A_PLAN));
    case 'party':
      return !said.length && (us || is(THERE) || is(HOW_MANY_ARE_WE) || is(QUANT) || is(COUNTING) || is(GOING));
    case 'bookings':
      return is(BOOK_VERB) || (us && !is(THERE));
    case 'total':
      return mine || (!said.length && (is(WHOLE) || is(PER_PERSON) || is(PER_DAY)));
    default:
      // "Which days are free in Vienna?" is about museums, "are there free days in our trip" about the plan.
      return mine || !said.length;
  }
}

const unknown = (about) => ({ kind: 'unknown', about });

// "Tell me the address of the Albertina": the "me" is who gets the answer, not whose hotel it is. "Sono" and "ci sono" are "are" more often than "I am".
const NOT_MINE = global(re('(?:tell|show|give) (?:me|us)|(?:zeg|geef|vertel|toon) (?:me|mij|ons)|(?:sag|gib|zeig|nenne?) (?:mir|uns)|(?:dis|donne|montre|dites|donnez|montrez) (?:moi|nous)|dime|dame|dimmi|dammi|mi (?:dici|dai)|ci sono|c e|sono'));
// "The hotel" with nothing behind it that says which, and "who is coming": the traveller's own as well. "The hotels", "the Hotel Sacher" are not.
const THE_STAY = re('(?:the|het|de|die|das|der|dem|im|vom|zum|l|le|la|du|el|del|al|il|lo|dell|della|dello|nel|nell|nella) (?:hotel|hostel|apartment|accommodation|airbnb|room|verblijf|overnachting|kamer|appartement|unterkunft|zimmer|pension|ferienwohnung|logement|hebergement|auberge|chambre|gite|alojamiento|habitacion|hostal|apartamento|alloggio|albergo|camera|appartamento|sistemazione|ostello)(?= $| (?:in|at|on|en|a|we|i|wij|ik|wir|ich|on|nous|je|que|for|voor|fur|pour|para|per) )');
const COMPANY = re('who (?:is|are|s|else is) (?:coming|going|travell?ing|joining)|wer (?:alles )?(?:kommt|fahrt|reist|ist|geht) (?:alles )?(?:mit|dabei)|wie (?:gaat|gaan|reist|reizen|komt|komen) (?:er )?(?:allemaal )?mee|qui (?:vient|part|voyage|participe)|quien(?:es)? (?:viene|vienen|viaja|viajan)|conmigo|chi (?:viene|vengono|viaggia|parte)');
/** Whether the question is about the traveller's own things, in the page's language or the one most of its small words are of. */
function isOwn(q, lang) {
  if (THE_STAY.test(q) || COMPANY.test(q)) return true;
  const text = q.replace(NOT_MINE, ' ');
  const tokens = q.trim().split(' ');
  const score = (l) => tokens.filter((t) => SMALL[l].set.has(t)).length;
  const page = TRIP_LANGS.includes(lang) ? lang : 'en';
  const most = TRIP_LANGS.reduce((a, l) => (score(l) > score(a) ? l : a), page);
  return SMALL[most].is.test(text) || SMALL[page].is.test(text);
}

/**
 * Which of the notes answers a question. Returns
 *
 *   { kind: 'note', note, use, day?, leg?, rows? }   `use` holds the indexes of the notes, the best first
 *   { kind: 'unknown', about }   booking_code, hotel_address, hotel_name, names, notes, spent, passport, phone:
 *                                things a trip may hold and Ask never sees; part_cost, day_cost, total: no figure;
 *                                other: not a question about this trip, so the normal Ask answers it
 *
 * By rules, in two steps: the first finds the note the question could be about,
 * the second (onlyAsks) gives it only when that is all the question asks. `other`
 * costs a traveller nothing, a wrong note does.
 */
export function tripAnswer(question, lang, notes) {
  const q = wordy(question);
  const days = notes.filter((n) => n.kind === 'day');
  const said = townsIn(q, notes.find((n) => n.kind === 'overview')?.towns || []);
  const tokens = q.trim().split(' ');
  const place = placeIn(tokens, days);
  const answer = noteFor(question, q, lang, notes, { days, said, place });
  if (answer.kind !== 'note') return answer;
  const counted = COUNT_DAY.some((r) => r.test(q)) ? 'number' : WEEKDAY_WORDS.some((r) => r.test(q)) ? 'weekday' : null;
  const town = new Set(said.flatMap((t) => tokens.slice(t.at, t.at + t.size)));
  const masked = ` ${tokens.filter((t) => !town.has(t) && !(answer.note === 'day' && place?.tokens.has(t))).join(' ')} `;
  return onlyAsks(q, masked, answer, lang, { said, place: answer.note === 'day' ? place : null, counted }) ? answer : unknown('other');
}

/** The note a question could be about, by its subject alone. */
function noteFor(question, q, lang, notes, { days, said, place }) {
  const is = (r) => r.test(q);
  const of = (kind) => notes.filter((n) => n.kind === kind);
  const index = (n) => notes.indexOf(n);
  const one = (kind, extra = {}) => { const n = of(kind)[0]; return n ? { kind: 'note', note: kind, use: [index(n)], ...extra } : unknown(kind); };
  const answerDays = (list) => (list.length ? { kind: 'note', note: 'day', day: list[0].day, use: list.map(index) } : unknown('other'));
  const ways = Object.keys(WAYS).filter((m) => is(WAYS[m]));
  // "How long is the bus to Salzburg?" has no answer in a trip that goes by train. A road of two legs needs the way in each.
  const answerLegs = (list) => (list.length && (!ways.length || list.every((l) => ways.includes(l.mode))) ? { kind: 'note', note: 'leg', leg: list[0].leg, ...(list[0].day ? { day: list[0].day } : {}), use: list.map(index) } : unknown('other'));

  const legs = of('leg');
  const [overview] = of('overview');
  const towns = overview?.towns || [];
  const inTown = (nm) => days.filter((d) => d.town === nm);

  /* what Ask must not know: only when it is the traveller's own, else the normal Ask can answer */
  const own = isOwn(q, lang);
  const secret = (about) => unknown(own ? about : 'other');
  if (is(PASSPORT)) return secret('passport');
  if (is(PHONE)) return secret('phone');
  if (is(NOTES) && !is(COUNTING)) return secret('notes');
  const aboutBooking = is(BOOKED) || is(FLIGHT) || is(STAY) || Object.values(MODE_WORDS).some(is);
  if ((is(CODE) && !is(COUNTING) && aboutBooking) || is(re('pnr|localizador|record locator|\\w+(?:boekings|reserverings|buchungs|reservierungs)(?:code|nummer)|(?:boekings|reserverings|buchungs|reservierungs|bevestigings|bestatigungs)(?:code|nummer)'))) return unknown('booking_code');
  // "Which hotel in Rome is good" is about hotels, not about the one in this trip.
  const chooses = is(ADVICE);
  if (chooses && !aboutBooking) return unknown('other');
  if (chooses && !is(BOOKED)) return unknown('other');
  if (is(WIFI)) return secret('notes');
  if (is(ADDRESS)) return place && !is(STAY) ? unknown('other') : secret('hotel_address');
  if (is(STAY)) {
    if (is(WHERE)) return secret('hotel_address');
    if (is(NAMED) || (WHICH.test(q.replace(/ (?:est )?ce qu?e? /g, ' ')) && !is(STILL) && !is(COST) && !is(QUANT) && !is(WHEN))) return secret('hotel_name');
  }
  // "How many nights do we spend in Porto" counts nights, not money.
  if (is(SPENT) && !(is(NIGHTS) && is(QUANT))) return secret('spent');
  if (PEOPLE_NAMES.test(q.replace(/ qu? ?est ce qui /g, ' ')) && !is(HOW_MANY_ARE_WE) && !is(QUANT)) return secret('names');
  if (is(OTHER_TRIP) || (is(ANY_TRIP) && !own)) return unknown('other');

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

  // "Is Monday the busiest day?" is a yes or a no, and the note of that Monday says neither.
  if (picked && (is(BUSIEST) || is(QUIETEST))) return unknown('other');

  // "Where do we sleep in Vienna?" asks for the house; "on day 3" is answered by the day's town.
  if (!picked && is(WHERE) && is(SLEEP)) return unknown('hotel_address');

  /* money */
  if (is(COST)) {
    if (elsewhere) return unknown('other');
    // "What does the Albertina cost": a place has a price of its own, and the trip does not hold it.
    if (place) return unknown('part_cost');
    const whole = of('total')[0];
    if (picked || is(PER_DAY)) return whole?.perDay != null && !picked ? one('total') : unknown('day_cost');
    if ((aboutBooking || said.length) && !is(re('trip|reis|reise|voyage|viaje|viaggio|total|totaal|insgesamt|totale'))) return unknown('part_cost');
    return one('total');
  }

  /* bookings */
  const modes = Object.keys(MODE_WORDS).filter((m) => is(MODE_WORDS[m]));
  // "When did I book the train?": the note says that it is booked, not when.
  if (is(BOOKED) && is(re('when|wanneer|wann|quand|cuando|quando')) && !is(FREE)) return unknown('other');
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
    // "Is the bus to Salzburg booked?" in a trip that takes the train: no row, so no note.
    if (asks && !wanted.length) return unknown('other');
    let list = wanted;
    if (!asks) list = said.length ? rows.filter((x) => x.key.startsWith('stay') && here(x)) : rows.filter((x) => x.done === (is(ALREADY) && !is(STILL)));
    // "Which hotels are still open?": of the ones asked for, only those.
    if (asks && is(WHICH) && is(STILL)) list = wanted.filter((x) => !x.done);
    return one('bookings', { rows: Object.fromEntries(list.map((x) => [x.key, x.done])) });
  }

  /* who */
  if (is(HOW_MANY_ARE_WE) || ((is(QUANT) || is(COUNTING)) && (is(ADULTS) || is(KIDS) || is(PEOPLE)) && !is(NIGHTS))) return one('party');

  // "Are we travelling with children": who comes, not what children pay.
  if ((is(KIDS) || is(ADULTS)) && !elsewhere && !place) return one('party');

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
    if (is(LONGEST)) return answerLegs([legs.filter((l) => !ways.length || ways.includes(l.mode)).sort((a, b) => (b.minutes || 0) - (a.minutes || 0))[0]].filter(Boolean));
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
  // "The cathedral in Seville": the day of the cathedral, not the first in Seville.
  const there = said.length && place ? place.days.filter((d) => d.town === said[0].name) : [];
  if (there.length) return answerDays(there);
  if (said.length) return place ? unknown('other') : answerDays(is(WHEN) ? inTown(said[0].name).slice(0, 1) : inTown(said[0].name));
  if (place) return answerDays(place.days);
  if (is(TOWNS) || (is(WHOLE) && (is(WHEN) || is(WHICH) || is(QUANT) || is(TOWNS))) || (is(WHEN) && (is(MOVES) || is(HOME))) || is(HOME) || (is(MOVES) && is(WHOLE))) return one('overview');
  return unknown('other');
}
