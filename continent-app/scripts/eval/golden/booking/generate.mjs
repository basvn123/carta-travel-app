#!/usr/bin/env node
/*
 * Builds the booking golden set (golden-labels program, wave 5, audit row a12): about 200 synthetic
 * booking documents with exact gold fields, the 40 hand-written ones from handwritten.mjs plus 160
 * made from templates by a seeded generator.
 *
 *   node scripts/eval/golden/booking/generate.mjs
 *
 * Deterministic: the seed is fixed, every document has its own random stream, so the same code
 * gives the same file. Wording, order and noise vary per document (several label variants per
 * language, three group orders, tracking links, footers, forwarded wrappers, torn PDF columns);
 * the traps (a deposit, a tourist tax, a per-person price, a tracking link, a phone-shaped code)
 * are switched on by the "hard" level.
 *
 * Every document is checked before it is kept: a perfect answer built from its gold must pass
 * through the shipped parse-booking path (input scrub, prompt, guard) with every field kept, and
 * every gold value must be printed in the text. A draw that fails is redrawn (the log in
 * evals/golden/booking/source/generation.json says which and why). Held-out: 20 percent, stratified
 * by kind and language (split.mjs). Re-runnable: a row the owner has labelled is never overwritten.
 * No network, no model.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { goldenDir, guidelineSha, readJson, validateSet, writeJson } from '../lib/rows.mjs';
import { pinSurface, splitRows } from '../lib/split.mjs';
import { runDoc, scoreDoc } from '../../adapters/parse-booking.mjs';
import { AIRLINES, APARTMENTS, BNBS, BUSES, CARS, CITIES, FERRIES, HOME, HOSTELS, HOTELS, RAILS, SENDERS, domainOf } from './data.mjs';
import { handwritten } from './handwritten.mjs';
import { T } from './lang.mjs';
import { LANGS, MONTHS, RATES, WEEKDAYS, printsName, toEur, unreachable, urlsIn, isExampleUrl } from './lib.mjs';

export const SURFACE = 'booking';
export const SEED = 'golden-booking-2026-12';
const ABOUT = 'parse-booking: synthetic booking documents (emails and PDF text, six languages) with the exact fields a correct parse returns.';
const DRAFTED_BY = 'claude-code 2026-12-06';

/** Recipes and how many documents each makes (160 in all). `edge` recipes are the 10 percent that are odd on purpose. */
export const RECIPES = [
  ['flight_out', 19], ['flight_home', 15], ['flight_both', 6], ['flight_conn', 4],
  ['hotel', 17], ['apartment', 6], ['hostel', 4], ['bnb', 4],
  ['rail', 14], ['coach', 9], ['ferry', 9], ['car', 10], ['activity', 17], ['combo', 6], ['itinerary', 6],
  ['newsletter', 3], ['marketing', 2], ['cancelled', 3], ['cart', 2], ['pass', 2], ['seat', 2],
];
const EDGE = new Set(['newsletter', 'marketing', 'cancelled', 'cart', 'pass', 'seat']);
const ALWAYS_HARD = new Set(['combo', 'flight_conn']);
const LANG_QUOTA = { en: 68, nl: 18, de: 18, fr: 18, es: 19, it: 19 };
const HARD_TOTAL = 42;
const NON_EUR = Object.keys(RATES);

/* ---- random streams ---- */

function stream(seed) {
  const b = createHash('sha256').update(String(seed)).digest();
  let a = b.readUInt32LE(0);
  const f = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const r = {
    f,
    int: (lo, hi) => lo + Math.floor(f() * (hi - lo + 1)),
    pick: (xs) => xs[Math.floor(f() * xs.length)],
    chance: (p) => f() < p,
    shuffle: (xs) => { const x = xs.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; },
  };
  r.chars = (n, set) => Array.from({ length: n }, () => set[Math.floor(f() * set.length)]).join('');
  return r;
}

/* ---- small helpers ---- */

const pad2 = (n) => String(n).padStart(2, '0');
const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dowOf = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const ord = (n) => { const s = ['th', 'st', 'nd', 'rd']; const v = n % 100; return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`; };
const MON3 = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const slugOf = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '');
const ALNUM = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SUBJECT = { en: 'Subject', nl: 'Onderwerp', de: 'Betreff', fr: 'Objet', es: 'Asunto', it: 'Oggetto' };
const FWD = {
  en: ['---------- Forwarded message ---------', 'From', 'Date', 'Here is what we booked, forwarding both confirmations so you have everything in one place.'],
  nl: ['---------- Doorgestuurd bericht ----------', 'Van', 'Datum', 'Dit hebben we geboekt, ik stuur beide bevestigingen door zodat je alles bij elkaar hebt.'],
  de: ['---------- Weitergeleitete Nachricht ----------', 'Von', 'Datum', 'Das haben wir gebucht, ich leite dir beide Bestätigungen weiter, dann hast du alles zusammen.'],
  fr: ['---------- Message transféré ----------', 'De', 'Date', 'Voici ce que nous avons réservé, je te transfère les deux confirmations pour que tu aies tout au même endroit.'],
  es: ['---------- Mensaje reenviado ----------', 'De', 'Fecha', 'Esto es lo que hemos reservado, te reenvío las dos confirmaciones para que lo tengas todo junto.'],
  it: ['---------- Messaggio inoltrato ----------', 'Da', 'Data', 'Ecco cosa abbiamo prenotato, ti giro le due conferme così hai tutto insieme.'],
};
const ITIN = {
  en: { head: (c) => `Ideas for your days in ${c}`, note: 'Suggestions only. Nothing on this page is booked.', maybe: 'Also nice if you have time:' },
  nl: { head: (c) => `Ideeën voor uw dagen in ${c}`, note: 'Alleen suggesties. Niets op deze pagina is geboekt.', maybe: 'Ook leuk als u tijd heeft:' },
  de: { head: (c) => `Ideen für Ihre Tage in ${c}`, note: 'Nur Vorschläge. Nichts auf dieser Seite ist gebucht.', maybe: 'Auch schön, wenn Sie Zeit haben:' },
  fr: { head: (c) => `Idées pour vos jours à ${c}`, note: 'Simples suggestions. Rien sur cette page n\'est réservé.', maybe: 'Aussi agréable si vous avez le temps :' },
  es: { head: (c) => `Ideas para sus días en ${c}`, note: 'Solo sugerencias. Nada de esta página está reservado.', maybe: 'También agradable si tiene tiempo:' },
  it: { head: (c) => `Idee per i tuoi giorni a ${c}`, note: 'Solo suggerimenti. Nulla in questa pagina è prenotato.', maybe: 'Bello anche se hai tempo:' },
};

const EXTRA = {
  en: { beds: 'beds', out: 'OUTBOUND', ret: 'RETURN', product: 'Product', cls: 'Class', fee: 'Reservation fee per seat', seatOnly: 'This is a seat reservation only. It is not a ticket.', passNote: 'Seat reservations are not included and must be made separately for most international trains.', passName: 'Global Pass, {n} travel days within 1 month', cls2: '2nd class, adult' },
  nl: { beds: 'bedden', out: 'HEENREIS', ret: 'TERUGREIS', product: 'Product', cls: 'Klasse', fee: 'Reserveringskosten per plaats', seatOnly: 'Dit is alleen een zitplaatsreservering, geen vervoersbewijs.', passNote: 'Zitplaatsreserveringen zijn niet inbegrepen en moet u voor de meeste internationale treinen apart maken.', passName: 'Global Pass, {n} reisdagen binnen 1 maand', cls2: '2e klas, volwassene' },
  de: { beds: 'Betten', out: 'HINREISE', ret: 'RÜCKREISE', product: 'Produkt', cls: 'Klasse', fee: 'Reservierungsgebühr pro Platz', seatOnly: 'Dies ist nur eine Sitzplatzreservierung, kein Fahrschein.', passNote: 'Sitzplatzreservierungen sind nicht enthalten und müssen für die meisten internationalen Züge separat gebucht werden.', passName: 'Global Pass, {n} Reisetage innerhalb eines Monats', cls2: '2. Klasse, Erwachsene' },
  fr: { beds: 'lits', out: 'ALLER', ret: 'RETOUR', product: 'Produit', cls: 'Classe', fee: 'Frais de réservation par place', seatOnly: 'Ceci est uniquement une réservation de place, pas un billet.', passNote: 'Les réservations de place ne sont pas incluses et doivent être faites séparément pour la plupart des trains internationaux.', passName: 'Global Pass, {n} jours de voyage en 1 mois', cls2: '2e classe, adulte' },
  es: { beds: 'camas', out: 'IDA', ret: 'VUELTA', product: 'Producto', cls: 'Clase', fee: 'Tarifa de reserva por plaza', seatOnly: 'Esto es solo una reserva de plaza, no un billete.', passNote: 'Las reservas de plaza no están incluidas y se hacen aparte en la mayoría de los trenes internacionales.', passName: 'Global Pass, {n} días de viaje en 1 mes', cls2: '2.ª clase, adulto' },
  it: { beds: 'letti', out: 'ANDATA', ret: 'RITORNO', product: 'Prodotto', cls: 'Classe', fee: 'Costo di prenotazione per posto', seatOnly: 'Questa è solo una prenotazione del posto, non un biglietto.', passNote: 'Le prenotazioni dei posti non sono incluse e vanno fatte a parte per la maggior parte dei treni internazionali.', passName: 'Global Pass, {n} giorni di viaggio entro 1 mese', cls2: '2a classe, adulto' },
};

const TRACK = {
  en: ['View this email in your browser', 'Track your trip', 'See offers for your trip'],
  nl: ['Bekijk deze e-mail in uw browser', 'Volg uw reis', 'Bekijk aanbiedingen voor uw reis'],
  de: ['Diese E-Mail im Browser ansehen', 'Reise verfolgen', 'Angebote für Ihre Reise ansehen'],
  fr: ['Voir cet e-mail dans votre navigateur', 'Suivre votre voyage', 'Voir les offres pour votre voyage'],
  es: ['Ver este correo en el navegador', 'Siga su viaje', 'Ver ofertas para su viaje'],
  it: ['Visualizza questa e-mail nel browser', 'Segui il tuo viaggio', 'Vedi le offerte per il tuo viaggio'],
};
const EXTRA2 = {
  en: { roomLabel: 'Room', validFrom: 'Valid from', validTo: 'Valid until' },
  nl: { roomLabel: 'Kamer', validFrom: 'Geldig vanaf', validTo: 'Geldig tot' },
  de: { roomLabel: 'Zimmer', validFrom: 'Gültig ab', validTo: 'Gültig bis' },
  fr: { roomLabel: 'Chambre', validFrom: 'Valable du', validTo: 'Valable jusqu\'au' },
  es: { roomLabel: 'Habitación', validFrom: 'Válido desde', validTo: 'Válido hasta' },
  it: { roomLabel: 'Camera', validFrom: 'Valido dal', validTo: 'Valido fino al' },
};
for (const l of Object.keys(EXTRA)) Object.assign(EXTRA[l], EXTRA2[l], { track: TRACK[l] });

/** Coarse regions, so a train or a coach joins neighbouring cities. */
const REGION = { Portugal: 'iberia', Spain: 'iberia', Italy: 'italy', France: 'west', Belgium: 'west', Netherlands: 'west', Germany: 'dach', Austria: 'dach', Switzerland: 'dach', Czechia: 'central', Hungary: 'central', Poland: 'central', Sweden: 'nordic', Norway: 'nordic', Denmark: 'nordic', 'United Kingdom': 'uk' };
const FERRY_ROUTES = [['Stockholm', 'Copenhagen'], ['Copenhagen', 'Oslo'], ['Oslo', 'Copenhagen'], ['Copenhagen', 'Stockholm'], ['Barcelona', 'Valencia'], ['Valencia', 'Barcelona'], ['London', 'Amsterdam'], ['Amsterdam', 'London'], ['Edinburgh', 'Amsterdam'], ['Nice', 'Barcelona'], ['Barcelona', 'Nice'], ['Venice', 'Nice']];

/** The footer a company of that country prints, in that country's own wording. */
const LEGAL = {
  Portugal: (b) => `${b}, Lda., NIPC 000000000, Lisboa.`,
  Spain: (b) => `${b} S.L., NIF B00000000, Registro Mercantil de Madrid.`,
  Italy: (b) => `${b} S.r.l., P.IVA 00000000000, sede legale a Milano.`,
  France: (b) => `${b} SAS, capital de 100 000 euros, RCS Paris 000 000 000.`,
  Netherlands: (b) => `${b} B.V., KvK 00000000, gevestigd te Amsterdam.`,
  Belgium: (b) => `${b} BV, ondernemingsnummer 0000.000.000, Brussel.`,
  Austria: (b) => `${b} GmbH, Firmenbuchnummer FN 000000 a, Wien.`,
  Germany: (b) => `${b} GmbH, Sitz Berlin, Amtsgericht Charlottenburg HRB 000000.`,
  Switzerland: (b) => `${b} AG, CHE-000.000.000, Zürich.`,
  Czechia: (b) => `${b} s.r.o., IČO 00000000, Praha.`,
  Hungary: (b) => `${b} Kft., cégjegyzékszám 01-09-000000, Budapest.`,
  Poland: (b) => `${b} sp. z o.o., KRS 0000000000, Kraków.`,
  Sweden: (b) => `${b} AB, org.nr 556000-0000, Stockholm.`,
  Norway: (b) => `${b} AS, org.nr 000 000 000, Oslo.`,
  Denmark: (b) => `${b} ApS, CVR 00000000, København.`,
  'United Kingdom': (b) => `${b} Ltd is registered in England and Wales. Registered office: 1 Example Street.`,
};

/* ---- formatting ---- */

function localName(city, lang) { return city.local?.[lang] || city.en; }

function fmtDate(iso, c) {
  const [y, m, d] = iso.split('-').map(Number);
  const lang = c.lang;
  const mon = MONTHS[lang][m - 1];
  const wk = WEEKDAYS[lang][dowOf(iso)];
  const ds = c.ds;
  let s;
  if (ds.kind === 'compact') return `${pad2(d)}${MON3[m - 1]}${String(y).slice(2)}`;
  if (ds.kind === 'numeric') {
    const sep = lang === 'de' ? '.' : lang === 'nl' ? '-' : '/';
    s = `${pad2(d)}${sep}${pad2(m)}${sep}${y}`;
  } else if (ds.kind === 'ordinal' && lang === 'en') s = `${mon} ${ord(d)}, ${y}`;
  else if (lang === 'en') s = `${d} ${mon} ${y}`;
  else if (lang === 'de') s = `${d}. ${mon} ${y}`;
  else if (lang === 'es') s = `${d} de ${mon} de ${y}`;
  else s = `${d} ${mon} ${y}`;
  if (ds.wk) s = `${lang === 'en' ? wk.slice(0, 3) : wk}${lang === 'de' || lang === 'es' ? ',' : ''} ${s}`;
  return s;
}

function fmtTime(h, m, c) {
  return c.ds.hsep ? `${pad2(h)}h${pad2(m)}` : `${pad2(h)}:${pad2(m)}`;
}

function groupDigits(int, sep) { return String(int).replace(/\B(?=(\d{3})+(?!\d))/g, sep); }

/** A number written the way the document's style writes it: decimals when the style or the value asks, local separators. */
function fmtNum(n, c) {
  const st = c.ms;
  const whole = Math.abs(n - Math.round(n)) < 1e-9;
  const dec = !whole || st.alwaysDec ? 2 : 0;
  const fixed = n.toFixed(dec);
  const [i, f] = fixed.split('.');
  let sepT; let sepD;
  if (st.swiss) { sepT = '\''; sepD = '.'; } else if (c.lang === 'en') { sepT = ','; sepD = '.'; } else if (c.lang === 'fr') { sepT = ' '; sepD = ','; } else { sepT = '.'; sepD = ','; }
  const grouped = c.lang === 'es' && !st.swiss && i.length === 4 && st.es4 ? i : groupDigits(i, sepT);
  return f ? `${grouped}${sepD}${f}` : grouped;
}

function fmtMoney(n, c) {
  const num = fmtNum(n, c);
  const st = c.ms;
  if (c.cur === 'EUR' && st.symbol) return ['fr', 'es', 'de'].includes(c.lang) && st.symbolAfter ? `${num} €` : `€ ${num}`;
  return st.after ? `${num} ${c.cur}` : `${c.cur} ${num}`;
}

function roundMoney(x, cur) {
  if (cur === 'HUF' || cur === 'CZK') return Math.max(10, Math.round(x / 10) * 10);
  if (['SEK', 'NOK', 'DKK', 'PLN'].includes(cur)) return Math.max(1, Math.round(x));
  return Math.max(1, Math.round(x * 10) / 10);
}
const fromEur = (eur, cur) => (cur === 'EUR' ? roundMoney(eur, 'EUR') : roundMoney(eur / RATES[cur], cur));

/** The gold money block of a total printed in the document's currency. */
function goldMoney(total, cur) {
  return cur === 'EUR' ? { eur: total, amount: null, currency: '' } : { eur: toEur(total, cur), amount: total, currency: cur };
}

/* ---- the document context ---- */

function codeFor(rng, kind, phoneLike) {
  if (phoneLike) return `0${rng.int(100, 999)} ${rng.int(100, 999)} ${rng.int(100, 999)}`;
  const p = rng.int(0, 6);
  if (kind === 'flight' || p === 0) return rng.chars(6, ALNUM);
  if (p === 1) return `${rng.chars(2, 'ABCDEFGHKLMNPRSTVWXZ')}-${rng.int(10000, 99999)}`;
  if (p === 2) return String(rng.int(1000000, 99999999));
  if (p === 3) return `${rng.chars(3, 'ABCDEFGHKLMNPRSTVWXZ')}/2027/${String(rng.int(1, 999)).padStart(5, '0')}`;
  if (p === 4) return `${rng.int(1000, 9999)}-${rng.chars(2, 'ABCDEFGHKLMNPRSTVWXZ')}`;
  if (p === 5) return `${rng.chars(2, 'ABCDEFGHKLMNPRSTVWXZ')}${rng.int(100000, 999999)}`;
  return `${rng.int(10, 99)}-${rng.int(1000, 9999)}`;
}

function newCtx(spec, rng, city) {
  const lang = spec.lang;
  const cur = spec.cur;
  const ds = { kind: rng.pick(['text', 'text', 'text', 'numeric', 'numeric', lang === 'en' ? 'ordinal' : 'text']), wk: rng.chance(0.55), hsep: lang === 'fr' && rng.chance(0.4) };
  if (spec.format === 'pdf-text' && rng.chance(0.3)) ds.kind = 'compact';
  const ms = { after: lang !== 'en' ? rng.chance(0.65) : rng.chance(0.15), symbol: cur === 'EUR' && rng.chance(0.4), symbolAfter: rng.chance(0.5), alwaysDec: rng.chance(0.5) || ['EUR', 'GBP', 'CHF'].includes(cur), swiss: cur === 'CHF' && rng.chance(0.4), es4: rng.chance(0.5) };
  const c = { ...spec, rng, t: T[lang], ds, ms, city, traps: new Set(spec.traps || []), applied: new Set() };
  c.date = (iso) => fmtDate(iso, c);
  c.time = (h, m) => fmtTime(h, m, c);
  c.money = (n) => fmtMoney(n, c);
  c.lab = (key) => rng.pick(c.t[key]);
  c.cityName = (ct) => localName(ct, lang);
  return c;
}

const trackLink = (c, dom) => `https://click.${dom}/t/${c.rng.chars(8, 'abcdef0123456789')}`;
const manageLink = (c, dom, code) => `https://www.${dom}/${c.rng.pick(['manage', 'booking', 'mmb', 'trip', 'reservation', 'my-trip'])}/${slugOf(code).toUpperCase()}`;

/* ---- the builders: each returns { brand, heading, groups, sentences, bookings, activities, link, noLink } ---- */

function pickBrand(c, list) { const b = c.rng.pick(list); return { brand: b, dom: domainOf(b) }; }
const hotelName = (b) => (/^(Hotel|Pension|Residenz|Palais|Albergo|Posada|Casa|Villa|Maison|Grand)/.test(b) ? b : `Hotel ${b}`);

/** Price entries and the trap sentences: a plain total, or a breakdown and a per-person price when the level is hard. */
function priceBlock(c, total, pax, opts = {}) {
  const t = c.t;
  const rows = [];
  const sentences = [];
  if (c.traps.has('breakdown')) {
    const base = roundMoney(total * 0.84, c.cur);
    rows.push([t.base, c.money(base)], [t.taxes, c.money(Math.round((total - base) * 100) / 100)]);
    c.applied.add('breakdown');
  }
  if (c.traps.has('perPerson') && pax > 1) c.applied.add('perPerson');
  if (c.traps.has('perPerson') && pax > 1) rows.push([t.perPerson, c.money(Math.round((total / pax) * 100) / 100)]);
  rows.push([c.lab('total'), `${c.money(total)}${c.traps.has('vat') ? ` (${t.vat(c.rng.pick([7, 9, 10, 19, 21]))})` : ''}`]);
  if (opts.deposit && c.traps.has('deposit')) c.applied.add('deposit');
  if (opts.tourist && c.traps.has('tourist')) c.applied.add('tourist');
  if (opts.deposit && c.traps.has('deposit')) sentences.push(t.deposit(c.money(roundMoney(total * 3.5, c.cur))));
  if (opts.tourist && c.traps.has('tourist')) sentences.push(t.tourist(c.money(roundMoney(total / 40, c.cur))));
  return { rows, sentences };
}

function bookingBase(c, kind, o) {
  const link = o.link || '';
  return { kind, title: o.title, city: o.city ?? c.city.en, code: o.code, ...goldMoney(o.total, c.cur), link, date: o.date };
}

function flightLeg(c, airline, from, to, date, depAt = null) {
  const dep = depAt === null ? c.rng.int(5, 21) : Math.floor(depAt / 60);
  const dm = depAt === null ? c.rng.pick([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]) : depAt % 60;
  const dur = c.rng.int(80, 200);
  const arrMin = dep * 60 + dm + dur;
  return {
    no: `${airline[1]} ${c.rng.int(100, 9999)}`, from, to, date, depMin: dep * 60 + dm, arrMin,
    dep: c.time(dep, dm), arr: c.time(Math.floor(arrMin / 60) % 24, arrMin % 60),
    line: `${c.cityName(from)} (${from.apt[0]}) ${c.rng.pick(c.t.to)} ${c.cityName(to)} (${to.apt[0]})`,
  };
}

function buildFlight(c, mode) {
  const { brand, dom } = pickBrand(c, AIRLINES.map((a) => a[0]));
  const airline = AIRLINES.find((a) => a[0] === brand);
  const rng = c.rng;
  const other = rng.pick(CITIES.filter((x) => x.en !== c.city.en && x.apt[0] !== c.city.apt[0]));
  const code = codeFor(rng, 'flight');
  const link = c.traps.has('noLink') ? '' : manageLink(c, dom, code);
  const pax = c.pax;
  const first = c.firstDate;
  const t = c.t;
  const groups = [[[c.lab('ref'), code], [c.lab('pax'), t.paxN(pax)]]];
  const bookings = [];
  const leg = (from, to, date, kind) => {
    const l = flightLeg(c, airline, from, to, date);
    return { l, kind };
  };
  if (mode === 'both') {
    const out = leg(other, c.city, first, 'flight_out');
    const home = leg(c.city, other, c.homeDate, 'flight_home');
    const fareOut = fromEur(rng.int(45, 210) * pax, c.cur);
    const fareHome = fromEur(rng.int(45, 210) * pax, c.cur);
    const sum = Math.round((fareOut + fareHome) * 100) / 100;
    for (const [x, fare] of [[out, fareOut], [home, fareHome]]) {
      groups.push([[x.kind === 'flight_out' ? EXTRA[c.lang].out : EXTRA[c.lang].ret, ''], [c.lab('flight'), `${x.l.no}  ${x.l.line}`], [c.lab('when'), `${c.date(x.l.date)}, ${t.depart[0]} ${x.l.dep}, ${t.arrive[0]} ${x.l.arr}`], [c.lab('total'), c.money(fare)]]);
      const from = x.kind === 'flight_out' ? other : c.city;
      const to = x.kind === 'flight_out' ? c.city : other;
      bookings.push(bookingBase(c, x.kind, { title: `${brand} ${from.apt[0]} to ${to.apt[0]}`, code, total: fare, link, date: x.l.date }));
    }
    groups.push([[c.lab('total'), c.money(sum)]]);
    return { brand, dom, groups, sentences: [], bookings, link, hasPrice: true };
  }
  const outbound = mode !== 'home';
  const from = outbound ? other : c.city;
  const to = outbound ? c.city : other;
  const date = outbound ? first : c.homeDate;
  const total = fromEur(rng.int(45, 230) * pax, c.cur);
  const segs = [];
  if (mode === 'conn') {
    const hub = rng.pick(CITIES.filter((x) => x.en !== from.en && x.en !== to.en));
    const a = flightLeg(c, airline, from, hub, date, c.rng.int(5, 14) * 60 + c.rng.pick([0, 15, 30, 45]));
    // The second leg leaves 45 to 150 minutes after the first lands.
    const b = flightLeg(c, airline, hub, to, date, a.arrMin + c.rng.int(45, 150));
    segs.push(a, b);
  } else segs.push(flightLeg(c, airline, from, to, date));
  for (const s of segs) groups.push([[c.lab('flight'), `${s.no}  ${s.line}`], [c.lab('when'), `${c.date(s.date)}, ${t.depart[0]} ${s.dep}, ${t.arrive[0]} ${s.arr}`]]);
  const pb = priceBlock(c, total, pax);
  groups.push(pb.rows);
  const kind = mode === 'conn' ? 'flight_out' : outbound ? 'flight_out' : 'flight_home';
  const via = mode === 'conn' ? ` via ${segs[0].to.apt[0]}` : '';
  bookings.push(bookingBase(c, kind, { title: `${brand} ${from.apt[0]} to ${to.apt[0]}${via}`, code, total, link, date }));
  return { brand, dom, groups, sentences: pb.sentences, bookings, link, hasPrice: true, legs: segs.map((s) => ({ depMin: s.depMin, arrMin: s.arrMin })) };
}

function buildStay(c, type) {
  const rng = c.rng;
  const list = { hotel: HOTELS, apartment: APARTMENTS, hostel: HOSTELS, bnb: BNBS }[type];
  const raw = rng.pick(list);
  const name = type === 'hotel' ? hotelName(raw) : raw;
  const brand = name;
  const dom = domainOf(name.replace(/&/g, 'and'));
  const t = c.t;
  const nights = c.nights;
  const phoneLike = c.traps.has('phoneCode');
  const code = codeFor(rng, 'stay', phoneLike);
  const link = rng.chance(0.55) && !c.traps.has('noLink') ? manageLink(c, dom, code) : '';
  const total = fromEur(nights * rng.int(type === 'hostel' ? 18 : 55, type === 'apartment' ? 190 : 210) * (type === 'hostel' ? c.pax : 1), c.cur);
  const checkout = addDays(c.firstDate, nights);
  const groups = [
    [[c.lab('ref'), code]],
    [[c.lab('checkin'), c.date(c.firstDate)], [c.lab('checkout'), c.date(checkout)], ['', t.nights(nights)], [EXTRA[c.lang].roomLabel, type === 'hostel' ? `${c.pax} ${EXTRA[c.lang].beds}` : rng.pick(t.room)], [c.lab('guests'), String(c.pax)]],
  ];
  const pb = priceBlock(c, total, c.pax, { tourist: true });
  groups.push(pb.rows);
  const heading = `${name}, ${c.cityName(c.city)}`;
  const bookings = [bookingBase(c, 'stay', { title: name, code, total, link, date: c.firstDate })];
  return { brand, dom, heading, groups, sentences: pb.sentences, bookings, link, hasPrice: true, phoneLike };
}

function buildTransfer(c, mode) {
  const rng = c.rng;
  const pool = { rail: RAILS, coach: BUSES, ferry: FERRIES, pass: RAILS, seat: RAILS }[mode];
  const { brand, dom } = pickBrand(c, pool);
  const t = c.t;
  const phoneLike = c.traps.has('phoneCode');
  const code = codeFor(rng, 'transfer', phoneLike);
  const link = rng.chance(0.45) && !c.traps.has('noLink') ? manageLink(c, dom, code) : '';
  const pax = c.pax;
  if (mode === 'pass') {
    const days = rng.pick([3, 4, 5, 7]);
    const total = fromEur(rng.int(180, 420) * pax, c.cur);
    const groups = [
      [[c.lab('ref'), code]],
      [[EXTRA[c.lang].product, EXTRA[c.lang].passName.replace('{n}', days)], [EXTRA[c.lang].cls, EXTRA[c.lang].cls2], [EXTRA[c.lang].validFrom, c.date(c.firstDate)], [EXTRA[c.lang].validTo, c.date(addDays(c.firstDate, 30))]],
    ];
    const pb = priceBlock(c, total, pax);
    groups.push(pb.rows);
    const bookings = [bookingBase(c, 'other', { title: `${brand} Rail Pass ${days} days`, city: '', code, total, link, date: c.firstDate })];
    return { brand, dom, groups, sentences: [...pb.sentences, EXTRA[c.lang].passNote], bookings, link, hasPrice: true };
  }
  const near = CITIES.filter((x) => x.en !== c.city.en && REGION[x.country] === REGION[c.city.country]);
  const from = c.fromCity || rng.pick(near.length ? near : CITIES.filter((x) => x.en !== c.city.en));
  const dep = rng.int(6, 20);
  const dm = rng.pick([0, 10, 17, 25, 33, 40, 48, 55]);
  const dur = mode === 'ferry' ? rng.int(100, 480) : rng.int(70, 400);
  const arrMin = dep * 60 + dm + dur;
  const station = (x) => (mode === 'rail' || mode === 'seat' ? x.stn : mode === 'coach' ? `${localName(x, c.lang)} bus station` : `${localName(x, c.lang)} port`);
  const route = `${station(from)} ${c.time(dep, dm)}  ${rng.pick(t.to)}  ${station(c.city)} ${c.time(Math.floor(arrMin / 60) % 24, arrMin % 60)}`;
  const perSeat = fromEur(rng.int(30, 90), c.cur);
  const total = mode === 'seat' ? Math.round(perSeat * pax * 100) / 100 : fromEur(rng.int(mode === 'ferry' ? 25 : 14, mode === 'ferry' ? 120 : 95) * pax, c.cur);
  const groups = [[[c.lab('ref'), code], [c.lab('pax'), t.paxN(pax)]]];
  const core = [[c.lab('when'), `${c.date(c.firstDate)}`], ['', route]];
  if (mode === 'rail' || mode === 'seat') core.push([c.lab('seats'), `${rng.int(1, 12)} / ${rng.int(1, 60)}${pax > 1 ? `, ${rng.int(61, 80)}` : ''}`]);
  groups.push(core);
  const pb = priceBlock(c, total, pax);
  if (mode === 'seat') pb.rows.unshift([EXTRA[c.lang].fee, c.money(perSeat)]);
  groups.push(pb.rows);
  const word = { rail: t.items.rail, coach: t.items.coach, ferry: t.items.ferry, seat: t.items.rail, pass: '' }[mode];
  const sentences = [...pb.sentences];
  if (mode === 'seat') sentences.unshift(EXTRA[c.lang].seatOnly);
  const bookings = [bookingBase(c, 'transfer', { title: `${word} ${localName(from, c.lang)} to ${c.cityName(c.city)}`, code, total, link, date: c.firstDate })];
  return { brand, dom, groups, sentences, bookings, link, hasPrice: true, phoneLike };
}

function buildCar(c) {
  const rng = c.rng;
  const { brand, dom } = pickBrand(c, CARS);
  const t = c.t;
  const code = codeFor(rng, 'car');
  const link = rng.chance(0.4) && !c.traps.has('noLink') ? manageLink(c, dom, code) : '';
  const days = c.nights;
  const total = fromEur(days * rng.int(28, 95), c.cur);
  const ret = addDays(c.firstDate, days);
  const apt = `${c.cityName(c.city)} (${c.city.apt[0]})`;
  const groups = [
    [[c.lab('ref'), code]],
    [[c.lab('pickup'), `${apt}, ${c.date(c.firstDate)} ${c.time(rng.int(8, 16), rng.pick([0, 30]))}`], [c.lab('ret'), `${apt}, ${c.date(ret)} ${c.time(rng.int(8, 16), rng.pick([0, 30]))}`], [c.lab('vehicle'), rng.pick(['Compact, manual, 5 doors', 'Economy, automatic', 'Estate or similar, diesel', 'SUV, automatic'])]],
  ];
  const pb = priceBlock(c, total, 1, { deposit: true });
  groups.push(pb.rows);
  const bookings = [bookingBase(c, 'car', { title: `${brand} ${c.city.apt[1]}`, code, total, link, date: c.firstDate })];
  return { brand, dom, groups, sentences: pb.sentences, bookings, link, hasPrice: true };
}

function buildActivity(c, forceSight) {
  const rng = c.rng;
  const sight = forceSight || rng.pick(c.city.sights);
  const brand = `${localName(c.city, 'en')} ${rng.pick(['Experiences', 'Tours', 'Tickets', 'Guides'])}`;
  const dom = domainOf(brand);
  const t = c.t;
  const phoneLike = c.traps.has('phoneCode');
  const code = codeFor(rng, 'activity', phoneLike);
  const link = rng.chance(0.55) && !c.traps.has('noLink') ? manageLink(c, dom, code) : '';
  const total = fromEur(rng.int(12, 70) * c.pax, c.cur);
  const groups = [
    [[c.lab('ref'), code]],
    [['', sight], [c.lab('when'), `${c.date(c.firstDate)}, ${c.time(rng.int(9, 19), rng.pick([0, 15, 30, 45]))}`], [c.lab('who'), t.paxN(c.pax)], [c.lab('meet'), rng.pick(['main entrance', 'ticket office', 'the fountain', 'the harbour steps', 'tourist information'])]],
  ];
  const pb = priceBlock(c, total, c.pax);
  groups.push(pb.rows);
  const bookings = [bookingBase(c, 'activity', { title: sight, code, total, link, date: c.firstDate })];
  return { brand, dom, groups, sentences: pb.sentences, bookings, link, hasPrice: true, phoneLike };
}

function buildItinerary(c) {
  const rng = c.rng;
  const t = ITIN[c.lang];
  const names = [...c.city.sights, `${localName(c.city, 'en')} old town walk`];
  const days = rng.shuffle([1, 2, 3, 4]).slice(0, 3);
  const items = days.map((d, i) => ({ name: names[i], day: d, date: addDays(c.firstDate, d - 1) }));
  const rows = items.map((x) => [c.date(x.date), x.name]);
  const hard = c.traps.has('breakdown');
  if (hard) c.applied.add('undated');
  const extra = hard ? `${t.maybe} ${localName(c.city, 'en')} market hall` : '';
  const sentences = [t.note, ...(extra ? [extra] : [])];
  const activities = items.map((x) => ({ name: x.name, city: c.city.en, day: x.day, eur: null }));
  if (hard) activities.push({ name: `${localName(c.city, 'en')} market hall`, city: c.city.en, day: null, eur: null });
  return { brand: 'Travel Notes', dom: 'travelnotes.example', heading: t.head(c.cityName(c.city)), groups: [rows], sentences, bookings: [], activities, link: '', hasPrice: false, bare: true };
}

function buildNone(c, mode) {
  const rng = c.rng;
  const t = c.t;
  const m = c.money(roundMoney(rng.int(15, 70), c.cur === 'EUR' ? 'EUR' : c.cur));
  const { brand, dom } = pickBrand(c, SENDERS);
  const city = c.cityName(c.city);
  let lines;
  if (mode === 'newsletter') lines = t.newsletter(city, m);
  else if (mode === 'marketing') lines = t.marketing(city, m);
  else if (mode === 'cart') lines = [...t.cart(city, m), `https://www.${dom}/cart/recover`];
  else {
    const hotel = hotelName(rng.pick(HOTELS));
    const when = c.date(addDays(c.firstDate, -rng.int(20, 60)));
    lines = t.cancelled(`${hotel}, ${city}`, codeFor(rng, 'stay'), when, c.money(roundMoney(rng.int(120, 480), c.cur)));
    lines.splice(2, 0, `${c.date(c.firstDate)} - ${c.date(addDays(c.firstDate, c.nights))}`);
  }
  return { brand, dom, none: true, lines, groups: [], sentences: [], bookings: [], activities: [], link: '', hasPrice: false };
}

/* ---- rendering ---- */

function wrap(text, width) {
  const out = [];
  let line = '';
  for (const w of text.split(' ')) {
    if (line && (line + ' ' + w).length > width) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w;
  }
  if (line) out.push(line);
  return out;
}

/** A generic hint; "arrive 15 minutes before" only for a ticket or a tour. */
function hint(c) {
  const ok = ['rail', 'coach', 'ferry', 'seat', 'activity', 'combo'].includes(c.recipe);
  return c.rng.pick(c.t.hints.filter((_, i) => ok || i !== 2));
}

function noise(c, b, fmt) {
  const rng = c.rng;
  const t = c.t;
  const L = [];
  if (c.traps.has('tracking')) c.applied.add('tracking');
  if (c.traps.has('phoneCode') && b.phoneLike) c.applied.add('phoneCode');
  if (c.traps.has('tracking')) L.push(`${rng.pick(EXTRA[c.lang].track)}: ${trackLink(c, b.dom)}`);
  if (rng.chance(0.6)) L.push(rng.pick(t.noreply));
  if (c.traps.has('phoneCode') && b.phoneLike) L.push(t.helpline('0800 555 0100'));
  else if (rng.chance(0.3)) L.push(t.helpline(`0${rng.int(800, 899)} 555 ${rng.int(1000, 9999)}`));
  if (fmt === 'email' && rng.chance(0.55)) L.push(`${rng.pick(t.unsub)} ${trackLink(c, b.dom).replace('/t/', '/u/')}`);
  L.push(LEGAL[c.city.country](b.brand));
  return L;
}

function renderEntries(c, groups, fmt) {
  const rng = c.rng;
  const lines = [];
  const longest = Math.max(...groups.flat().map(([k]) => String(k || '').length));
  const width = longest + rng.int(2, 7);
  const upper = rng.chance(0.5);
  const sepStyle = rng.pick([': ', ': ', ' - ', ':  ']);
  for (const g of groups) {
    const rows = g.filter(([k]) => k !== undefined);
    for (const [k, v] of rows) {
      if (fmt === 'email') lines.push(!k ? v : v === '' ? k : `${k}${sepStyle}${v}`);
      else {
        const label = upper ? String(k).toUpperCase() : k;
        const vs = wrap(String(v), Math.max(24, 70 - width));
        lines.push(`${(label || '').padEnd(width)}${vs[0] ?? ''}`.trimEnd());
        for (const rest of vs.slice(1)) lines.push(`${''.padEnd(width)}${rest}`);
      }
    }
    lines.push('');
  }
  return lines;
}

/** Where the details sit: a form (label and value per line), a one-row table, prose, or the code and price at the bottom with no labels. */
function layoutLines(c, b, groups, fmt, layout) {
  const t = c.t;
  const labelled = (g) => g.filter(([k, v]) => k && v !== '');
  if (layout === 'row') {
    const L = [];
    for (const g of groups) {
      const rows = labelled(g);
      for (const [k, v] of g) if (!k && v !== '') L.push(v);
      for (const [k, v] of g) if (k && v === '') L.push(k);
      if (rows.length) L.push(rows.map(([k]) => (fmt === 'pdf-text' ? k.toUpperCase() : k)).join(' | '), rows.map(([, v]) => v).join(' | '));
      L.push('');
    }
    return L;
  }
  if (layout === 'prose') {
    const parts = groups.flatMap((g) => g.map(([k, v]) => (!k ? v : v === '' ? k : `${k} ${v}`)));
    return [`${c.rng.pick(t.confirmed)}. ${parts.join('. ')}.`, ''];
  }
  if (layout === 'bottom') {
    const code = b.bookings[0].code;
    const last = groups[groups.length - 1];
    const total = last[last.length - 1][1];
    const rest = groups.map((g, i) => g.filter((e, j) => e[1] !== code && !(i === groups.length - 1 && j === g.length - 1))).filter((g) => g.length);
    return [...renderEntries(c, rest, fmt === 'pdf-text' ? 'pdf' : 'email'), `${code}   ${total}`, ''];
  }
  return renderEntries(c, groups, fmt === 'pdf-text' ? 'pdf' : 'email');
}

function pickLayout(c, b, groups, fmt) {
  if (b.bare || groups.length < 2) return 'form';
  const x = c.rng.f();
  let l = fmt === 'email' ? (x < 0.4 ? 'form' : x < 0.6 ? 'prose' : x < 0.8 ? 'row' : 'bottom') : (x < 0.5 ? 'form' : x < 0.75 ? 'row' : 'bottom');
  if (l === 'bottom' && b.bookings.length !== 1) l = 'form';
  return l;
}

function renderDoc(c, b, fmt, inner = false) {
  const rng = c.rng;
  const t = c.t;
  const L = [];
  if (b.none) {
    if (fmt === 'email' && rng.chance(0.7)) L.push(`${SUBJECT[c.lang]}: ${b.lines[0]}`, '');
    if (rng.chance(0.5)) L.push(rng.pick(t.hello), '');
    L.push(...b.lines.slice(0, 1), '', ...b.lines.slice(1).map((x) => x), '');
    L.push(...noise(c, b, 'email'));
    return L.join('\n');
  }
  // The reference block sits above the details or, in a third of the documents, below them.
  let groups = b.groups;
  if (groups.length >= 3 && !b.bare && rng.chance(0.33)) groups = [groups[1], groups[0], ...groups.slice(2)];
  if (fmt === 'email') {
    if (!inner && rng.chance(0.7)) L.push(`${SUBJECT[c.lang]}: ${b.bare ? b.heading : rng.pick(t.confirmed)}${rng.chance(0.5) ? ` - ${b.brand}` : ''}`, '');
    if (!inner && rng.chance(0.55)) L.push(rng.pick(t.hello), '');
    L.push(b.heading ? `${b.heading}` : `${b.brand}: ${rng.pick(t.confirmed)}`, '');
    const layout = pickLayout(c, b, groups, 'email');
    if (!inner) c.layoutUsed = layout;
    L.push(...layoutLines(c, b, groups, 'email', layout));
    for (const s of b.sentences) L.push(s, '');
    if (rng.chance(0.5)) L.push(hint(c), '');
    if (b.link) L.push(`${rng.pick(t.manage)}: ${b.link}`, '');
    L.push(...noise(c, b, 'email'));
  } else {
    L.push(b.bare ? b.brand.toUpperCase() : `${b.brand.toUpperCase()}   ${rng.pick(t.confirmed).toUpperCase()}`);
    if (b.heading) L.push(b.heading);
    L.push(rng.pick([`Page 1 of 2`, `1/2`, `Page 1`]), '');
    const layout = pickLayout(c, b, groups, 'pdf-text');
    c.layoutUsed = layout;
    L.push(...layoutLines(c, b, groups, 'pdf-text', layout));
    for (const s of b.sentences) L.push(...wrap(s, rng.int(52, 72)), '');
    if (rng.chance(0.5)) L.push(...wrap(hint(c), 60), '');
    if (b.link) L.push(`${rng.pick(t.manage)}:`, b.link, '');
    L.push(...noise(c, b, 'pdf').flatMap((x) => (x.includes('http') ? [x] : wrap(x, 66))));
    L.push(`--- ${rng.pick(['end of page 1', 'page 1 of 2', 'continued on next page'])} ---`);
  }
  return L.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '');
}

function forward(c, inner, b) {
  const [mark, from, date, intro] = FWD[c.lang];
  return [intro, '', mark, `${from}: bookings@${b.dom}`, `${date}: ${c.date(addDays(c.firstDate, -c.rng.int(10, 90)))}`, `${SUBJECT[c.lang]}: ${c.rng.pick(c.t.confirmed)}`, '', inner].join('\n');
}

/* ---- one document ---- */

function describe(spec, applied) {
  const kind = spec.recipe;
  const bits = [];
  if (applied.includes('breakdown')) bits.push('the total follows a price breakdown');
  if (applied.includes('perPerson')) bits.push('a per-person price sits beside the total');
  if (applied.includes('deposit')) bits.push('a blocked deposit is not the price');
  if (applied.includes('tourist')) bits.push('a tourist tax paid on site is not in the total');
  if (applied.includes('undated')) bits.push('one suggestion has no date, so no trip day');
  if (applied.includes('tracking')) bits.push('a tracking link must not be taken as the manage link');
  if (applied.includes('phoneCode')) bits.push('the code is shaped like a phone number and a helpline is printed');
  if (spec.forwarded) bits.push('a forwarded message');
  if (spec.cur !== 'EUR') bits.push(`${spec.cur} in a local number format`);
  if (spec.format === 'pdf-text') bits.push('PDF text with torn columns');
  const base = {
    flight_out: 'An outbound flight confirmation', flight_home: 'A flight home confirmation', flight_both: 'Return flights in one mail', flight_conn: 'A flight with a connection, one ticket',
    hotel: 'A hotel confirmation', apartment: 'An apartment confirmation', hostel: 'A hostel booking', bnb: 'A bed and breakfast confirmation',
    rail: 'A train ticket', coach: 'A coach ticket', ferry: 'A ferry ticket', pass: 'A rail pass order (kind other, no city)', seat: 'A train seat reservation (a transfer, the fee is the price)',
    car: 'A car hire voucher', activity: 'A tour or ticket confirmation', combo: 'Two forwarded confirmations in one mail', itinerary: 'An itinerary with suggestions and no booking',
    newsletter: 'A newsletter with no booking', marketing: 'A marketing mail with no booking', cancelled: 'A cancelled booking with a refund (no booking expected)', cart: 'An abandoned basket mail with prices and no booking',
  }[kind];
  return `${base}, ${spec.lang}${bits.length ? `: ${bits.join('; ')}` : ''}.`.replace(/^(.)/, (x) => x.toUpperCase());
}

function sliceKind(bookings, recipe) {
  if (recipe === 'itinerary') return 'itinerary';
  return bookings[0]?.kind ?? 'none';
}

function makeDoc(spec, rng) {
  const city = spec.city;
  const nights = spec.nights;
  const firstDate = spec.firstDate;
  const c = newCtx({ ...spec, nights, pax: spec.pax, firstDate, homeDate: addDays(firstDate, nights), mode: spec.recipe === 'flight_both' ? 'both' : '' }, rng, city);
  const r = spec.recipe;
  let built;
  if (r.startsWith('flight_')) built = buildFlight(c, { flight_out: 'out', flight_home: 'home', flight_both: 'both', flight_conn: 'conn' }[r]);
  else if (['hotel', 'apartment', 'hostel', 'bnb'].includes(r)) built = buildStay(c, r);
  else if (['rail', 'coach', 'ferry', 'pass', 'seat'].includes(r)) built = buildTransfer(c, r);
  else if (r === 'car') built = buildCar(c);
  else if (r === 'activity') built = buildActivity(c);
  else if (r === 'itinerary') built = buildItinerary(c);
  else if (['newsletter', 'marketing', 'cancelled', 'cart'].includes(r)) built = buildNone(c, r);
  let text;
  let bookings = built?.bookings ?? [];
  let activities = built?.activities ?? [];
  if (r === 'combo') {
    const a = buildStay(c, rng.pick(['hotel', 'apartment', 'bnb']));
    const c2 = { ...c, firstDate: addDays(firstDate, 1), traps: new Set() };
    c2.date = (iso) => fmtDate(iso, c2);
    const b = buildActivity(c2);
    const inner = [renderDoc(c, a, 'email', true), '', FWD[c.lang][0], `${FWD[c.lang][1]}: bookings@${b.dom}`, `${SUBJECT[c.lang]}: ${rng.pick(c.t.confirmed)}`, '', renderDoc(c2, b, 'email', true)].join('\n');
    text = [FWD[c.lang][3], '', FWD[c.lang][0], `${FWD[c.lang][1]}: bookings@${a.dom}`, `${SUBJECT[c.lang]}: ${rng.pick(c.t.confirmed)}`, '', inner].join('\n');
    bookings = [...a.bookings, ...b.bookings];
    built = { ...a, bookings };
  } else {
    text = renderDoc(c, built, spec.format);
    if (spec.forwarded) text = forward(c, text, built);
  }
  return { text, bookings, activities, built, applied: [...c.applied], layout: c.layoutUsed ?? 'form' };
}

/* ---- the plan: which documents to make ---- */

function makeContext(spec, rng, city, firstDate, nights, pax) {
  const others = rng.shuffle(CITIES.filter((x) => x.en !== city.en)).slice(0, rng.int(0, 2));
  if (spec.recipe === 'flight_home') {
    // The flight home leaves the last stop on the last day: earlier stops first, the date on the first stop only.
    const before = others.map((x) => ({ city: x.en, country: x.country, nights: rng.int(2, 4) }));
    const spent = before.reduce((a, s) => a + s.nights, 0);
    const mine = { city: city.en, country: city.country, nights };
    if (!before.length) mine.arrive = firstDate;
    else before[0].arrive = addDays(firstDate, -spent);
    return { groupSize: pax, stops: [...before, mine] };
  }
  // Return flights name one city twice (in and out), so the trip is that city alone.
  if (spec.recipe === 'flight_both') return { groupSize: pax, stops: [{ city: city.en, country: city.country, arrive: firstDate, nights }] };
  const mine = { city: city.en, country: city.country, arrive: firstDate, nights };
  const stops = [mine, ...others.map((x) => ({ city: x.en, country: x.country, nights: rng.int(2, 4) }))];
  if (spec.recipe !== 'flight_out' && spec.recipe !== 'flight_conn' && rng.chance(0.3)) {
    // The booked city is the second stop: the trip starts elsewhere and only that stop has no date.
    const first = others[0] ? { city: others[0].en, country: others[0].country, arrive: addDays(firstDate, -3), nights: 3 } : null;
    if (first) return { groupSize: pax, stops: [first, { city: city.en, country: city.country, nights }, ...stops.slice(2)] };
  }
  return { groupSize: pax, stops };
}

export function plan(seed = SEED) {
  const rng = stream(`${seed}:plan`);
  const slots = [];
  for (const [recipe, n] of RECIPES) for (let i = 0; i < n; i++) slots.push(recipe);
  const order = rng.shuffle(slots);
  const langs = rng.shuffle(Object.entries(LANG_QUOTA).flatMap(([l, n]) => Array(n).fill(l)));
  if (order.length !== langs.length) throw new Error(`recipes ${order.length} and language quota ${langs.length} differ`);
  // Hard documents: the always-hard recipes, then random ones up to the target.
  const hard = new Set();
  order.forEach((r, i) => { if (ALWAYS_HARD.has(r)) hard.add(i); });
  const candidates = rng.shuffle(order.map((r, i) => i).filter((i) => !hard.has(i) && !EDGE.has(order[i])));
  for (const i of candidates) { if (hard.size >= HARD_TOTAL) break; hard.add(i); }
  return order.map((recipe, i) => ({ index: i + 1, recipe, lang: langs[i], level: EDGE.has(recipe) ? 'edge' : hard.has(i) ? 'hard' : 'common' }));
}

/** The traps a hard document carries (1 to 3), by recipe. */
function trapsFor(recipe, rng, level) {
  if (level !== 'hard') return [];
  const pool = {
    flight_out: ['breakdown', 'perPerson', 'tracking'], flight_home: ['breakdown', 'perPerson', 'tracking'], flight_both: ['breakdown', 'tracking'], flight_conn: ['breakdown', 'perPerson'],
    hotel: ['breakdown', 'tourist', 'tracking', 'phoneCode', 'vat'], apartment: ['breakdown', 'tourist', 'tracking', 'vat'], hostel: ['perPerson', 'tourist', 'tracking'], bnb: ['tourist', 'vat', 'phoneCode'],
    rail: ['perPerson', 'tracking', 'phoneCode', 'breakdown'], coach: ['perPerson', 'phoneCode', 'tracking'], ferry: ['breakdown', 'perPerson', 'tracking'], car: ['deposit', 'breakdown', 'vat', 'tracking'],
    activity: ['perPerson', 'tracking', 'phoneCode', 'vat'], combo: ['breakdown', 'tracking'], itinerary: ['breakdown'],
  }[recipe] || [];
  const n = Math.min(pool.length, rng.int(1, 2) + (rng.chance(0.25) ? 1 : 0));
  return rng.shuffle(pool).slice(0, n);
}

function specFor(p, attempt) {
  const rng = stream(`${SEED}:doc:${p.index}:${p.recipe}:${attempt}`);
  // A document is priced in the currency of its city; a euro city goes to GBP or CHF only (a UK or Swiss platform).
  const nonEurP = p.level === 'hard' ? 0.6 : p.level === 'edge' ? 0.25 : 0.12;
  const wantNon = rng.chance(nonEurP);
  const wantCur = wantNon ? rng.pick(NON_EUR) : 'EUR';
  const home = HOME[p.lang]?.length && rng.chance(0.7) ? CITIES.filter((x) => HOME[p.lang].includes(x.en)) : CITIES;
  const pool = home.filter((x) => x.cur === wantCur);
  let city = rng.pick(pool.length ? pool : CITIES.filter((x) => x.cur === wantCur));
  let fromCity = null;
  if (p.recipe === 'ferry') { const [a, b] = rng.pick(FERRY_ROUTES); fromCity = CITIES.find((x) => x.en === a); city = CITIES.find((x) => x.en === b); }
  const cur = city.cur !== 'EUR' ? city.cur : wantNon && p.recipe === 'ferry' ? 'GBP' : 'EUR';
  const month = rng.int(4, 10);
  const day = rng.int(1, 27);
  const firstDate = `2027-${pad2(month)}-${pad2(day)}`;
  const pax = ['flight_out', 'flight_home', 'flight_both', 'flight_conn', 'rail', 'coach', 'ferry', 'activity', 'hostel', 'seat', 'pass'].includes(p.recipe) ? rng.pick([1, 2, 2, 2, 3, 4, 5]) : rng.pick([1, 2, 2, 2, 3, 4]);
  const traps = trapsFor(p.recipe, rng, p.level);
  const cancelled = p.recipe === 'cancelled';
  const format = ['newsletter', 'marketing', 'cart', 'cancelled', 'combo'].includes(p.recipe) ? 'email' : rng.chance(p.level === 'hard' ? 0.4 : 0.22) ? 'pdf-text' : 'email';
  const forwarded = p.level === 'hard' && format === 'email' && p.recipe !== 'combo' && !EDGE.has(p.recipe) && rng.chance(0.2);
  const nights = p.recipe === 'itinerary' ? rng.int(4, 6) : rng.int(2, 6);
  const spec = { ...p, city, fromCity, cur, firstDate, pax, traps, format, forwarded, nights };
  if (p.recipe === 'flight_home' || p.recipe === 'flight_both') spec.firstDate = firstDate;
  void cancelled;
  spec.context = makeContext(spec, rng, city, firstDate, nights, pax);
  return { spec, rng };
}

/** Does a perfect answer built from the gold survive the shipped path with every field kept? */
export function shippedKeeps(doc) {
  const answer = JSON.stringify({ summary: 'x', bookings: doc.gold.bookings, activities: doc.gold.activities });
  const r = runDoc(doc, answer);
  if (r.rejected) return `the shipped path rejected the perfect answer (${r.rejected})`;
  const s = scoreDoc(doc, r.safe);
  return s.wrong.length ? s.wrong.slice(0, 3).join('; ') : null;
}

/** Problems with one document's gold in its text (reachability, links on .example, activity names printed). */
export function goldProblems(doc) {
  const bad = [];
  for (const b of doc.gold.bookings) bad.push(...unreachable(doc.text, b));
  for (const a of doc.gold.activities) if (!printsName(doc.text, a.name)) bad.push(`activity ${a.name} is not printed`);
  for (const u of urlsIn(doc.text)) if (!isExampleUrl(u)) bad.push(`url ${u} is not on a .example domain`);
  return bad;
}

export function generateDocs(seed = SEED) {
  const docs = [];
  const log = [];
  for (const p of plan(seed)) {
    let kept = null;
    for (let attempt = 0; attempt < 25 && !kept; attempt++) {
      const { spec, rng } = specFor(p, attempt);
      const made = makeDoc(spec, rng);
      const doc = {
        id: `booking-t${String(p.index).padStart(3, '0')}`,
        about: describe(spec, made.applied),
        why: describe(spec, made.applied),
        relevance: p.level,
        lang: p.lang,
        format: spec.format,
        context: spec.context,
        text: made.text,
        gold: { bookings: made.bookings, activities: made.activities },
        slice: { kind: sliceKind(made.bookings, p.recipe), language: p.lang, format: spec.format, currency: made.built?.hasPrice === false || made.built?.none ? (p.recipe === 'cancelled' ? spec.cur : 'none') : spec.cur },
        recipe: p.recipe,
        meta: { layout: made.layout, legs: made.built?.legs ?? null },
      };
      const why = [...goldProblems(doc), shippedKeeps(doc)].filter(Boolean)[0];
      if (!why) kept = doc;
      else log.push({ id: doc.id, recipe: p.recipe, attempt, why: why.slice(0, 160) });
    }
    if (!kept) throw new Error(`no valid draw for ${p.recipe} ${p.index}: ${log.filter((x) => x.id === `booking-t${String(p.index).padStart(3, '0')}`).slice(-1)[0]?.why}`);
    docs.push(kept);
  }
  return { docs, log };
}

/* ---- rows ---- */

export function toRow(doc, { guideSha, split = 'dev' }) {
  return {
    id: doc.id,
    input: { text: doc.text, lang: doc.lang, format: doc.format, context: doc.context },
    expect: doc.gold,
    source_url: [],
    evidence: '',
    label: 'draft',
    drafted_by: DRAFTED_BY,
    verified_by: null,
    verified_on: null,
    guideline_sha: guideSha,
    split,
    provenance: 'synthetic',
    slice: doc.slice,
    why: doc.why,
    relevance: doc.relevance,
    notes: doc.about,
  };
}

export function build({ dir = goldenDir() } = {}) {
  const base = join(dir, SURFACE);
  const guideSha = guidelineSha(SURFACE, dir);
  if (!guideSha) throw new Error('evals/golden/booking/GUIDE.md is missing');
  const hw = handwritten(dir).map((d) => ({ ...d, recipe: 'handwritten' }));
  const hwBad = hw.map((d) => [d.id, goldProblems(d)[0] || shippedKeeps(d)]).filter(([, w]) => w);
  if (hwBad.length) throw new Error(`hand-written documents with a problem: ${hwBad.map(([i, w]) => `${i}: ${w}`).join('; ')}`);
  const { docs, log } = generateDocs();
  const setPath = join(base, 'set.json');
  const heldPath = join(base, 'heldout.json');
  const oldSet = existsSync(setPath) ? readJson(setPath) : { rows: [] };
  const oldHeld = existsSync(heldPath) ? readJson(heldPath) : { rows: [] };
  const old = new Map([...oldSet.rows, ...oldHeld.rows].map((r) => [r.id, r]));
  const locked = new Set([...old.values()].filter((r) => r.label !== 'draft' || r.owner).map((r) => r.id));
  const side = new Map([...old.values()].map((r) => [r.id, r.split]));
  const all = [...hw.map((d) => ({ ...d, id: `booking-${d.id}` })), ...docs];
  const rows = all.map((d) => (locked.has(d.id) ? old.get(d.id) : toRow(d, { guideSha, split: side.get(d.id) ?? 'dev' })));
  const { dev, heldout } = splitRows(rows, { share: 0.2, by: ['kind', 'language'].map((k) => k) });
  const keep = (list) => ({ surface: SURFACE, version: oldSet.version ?? 1, about: ABOUT, rows: list });
  writeJson(setPath, keep(dev));
  writeJson(heldPath, { ...keep(heldout), version: oldHeld.version ?? oldSet.version ?? 1 });
  const layouts = Object.fromEntries(docs.map((d) => [d.id, d.meta.layout]));
  writeJson(join(base, 'source', 'generation.json'), { seed: SEED, recipes: Object.fromEntries(RECIPES), langs: LANG_QUOTA, redrawn: log.length, layouts, log });
  const pin = pinSurface(SURFACE, dir);
  const check = validateSet(readJson(setPath), { surface: SURFACE, heldout: readJson(heldPath), dir });
  return { rows: rows.length, pin, check, redrawn: log.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = build();
  const c = r.check.counts;
  console.log(`built ${r.rows} rows (${c.dev} dev, ${c.heldout} held-out), set version ${r.pin.version}; ${r.redrawn} draws redrawn`);
  console.log(`relevance ${JSON.stringify(c.relevance)}, provenance ${JSON.stringify(c.provenance)}`);
  for (const e of r.check.errors.slice(0, 10)) console.log(`error: ${e}`);
  for (const w of r.check.warnings) console.log(`warn: ${w}`);
  process.exitCode = r.check.errors.length ? 1 : 0;
}
