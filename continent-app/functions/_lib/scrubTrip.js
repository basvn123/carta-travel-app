/**
 * The scrubber for text about a traveller's own trip (ROADMAP E1, C8).
 *
 * scrubPii (aiGuard.js) takes out what no model ever needs: e-mail addresses,
 * international phone numbers, IBANs, cards. It leaves booking codes, dates and
 * local numbers alone, because the booking import has to read them. A question
 * about a trip or a command for a day needs none of those, so this adds them:
 * local phone numbers, booking codes, id numbers, full dates, street addresses,
 * postcodes, links, trip ids, coordinates and, on the device, the names the
 * traveller typed (`knownNames`).
 *
 * It is the second belt. The first is that a trip note is built from an
 * allow-list (src/lib/ask/tripNotes.js) and an op from refs (dayCommands.js).
 *
 * What stays on purpose: a day and month without a year ("12 March"), prices,
 * heights, distances, clock times, road, train and flight numbers.
 */
import { scrubPii, stripInvisible } from './aiGuard.js';

const DASH = '[-\\u2010-\\u2015]';

/* ---- links and ids ---- */

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"')\]]+|(?<![\w@.-])[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.[a-z]{2,24}\/[^\s<>"')\]]+/gi;
const UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
// A long run of letters and digits is a key of something: a share link, a device, a file.
const TOKEN_RE = /\b(?=\w*\d)(?=\w*[a-z])\w{16,}\b/gi;
// Four decimals is within some ten metres: a door, not a town.
const COORD_RE = /(?<![\d.,])-?\d{1,3}\.\d{4,}(?:\s*[,;]\s*-?\d{1,3}\.\d{3,})?(?![\d.])/g;

/* ---- cards ---- */

// scrubPii reads groups of three or four; American Express prints 4, 6 and 5.
const CARD_RE = /(?<![\d.,])[3-6]\d{3}(?:[ -]?\d{2,6}){2,4}(?![\d]|[.,]\d)/g;
function luhn(m) {
  const d = m.replace(/\D/g, '');
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i += 1) {
    let x = Number(d[d.length - 1 - i]);
    if (i % 2) { x *= 2; if (x > 9) x -= 9; }
    sum += x;
  }
  return sum % 10 === 0;
}

/* ---- values behind a label ---- */

// Between a label and its value: "is", ":", "no.", "of the hotel" and the like, never another sentence.
const JOIN = String.raw`(?:\s*(?:[:#=]|n[º°]|n[ro]?\.|nr\.?|no\.?|num(?:ber|mer|ero)?\b|nummer|is|was|ist|lautet|war|est|es|era|[eè](?=\s)|luidt|van|voor|vom|f[uü]r|du|de|del|della|di|la|el|der|the|for|of|my|flight|hotel|train|vlucht|flug|vol|vuelo|volo|trein|zug|tren|treno))*\s*[:#]?\s*`;
const CODE_LABEL = String.raw`(?:pnr|record locator|localizador|locator|(?:booking|reservation|confirmation|order|ticket|voucher|check-?in)s?[ -]?(?:reference|ref|code|number|no|nr|id)?`
  + String.raw`|(?:boekings?|reserverings?|bevestigings?|bestel|ticket)[ -]?(?:code|nummer|nr|referentie)?|boeking|reservering`
  + String.raw`|(?:buchungs?|reservierungs?|best[aä]tigungs?|auftrags?|ticket)[ -]?(?:code|nummer|nr|referenz)?|buchung|reservierung`
  + String.raw`|(?:dossier|code|num[eé]ro) de r[eé]servation|r[eé]servation|dossier|r[eé]f[eé]rence|r[eé]f\.?|referentie|referenz|reference|referencia|riferimento`
  + String.raw`|(?:c[oó]digo|n[uú]mero) de (?:la )?reserva|reserva|confirmaci[oó]n`
  + String.raw`|(?:codice|numero)(?: di| della)? prenotazione|prenotazione|conferma)`;
const ID_LABEL = String.raw`(?:passport|paspoort|reisepass|passeport|pasaporte|passaporto|personalausweis|ausweis|identiteitskaart|identity card|id[ -]card|carte d['’]identit[eé]|carta d['’]identit[aà]|dni|nie|bsn|rijksregister(?:nummer)?|driving licen[cs]e|rijbewijs|f[uü]hrerschein|permis de conduire|codice fiscale)(?:s?[ -]?(?:number|nummer|nr))?`;
// The value: five characters or more with a digit in it, so "in January 2028" and "groups under 8" are none.
const VALUE = String.raw`(?=[A-Z0-9-]*\d)[A-Z0-9](?:[A-Z0-9]|${DASH}(?=[A-Z0-9])){4,15}`;
// Six capitals without a digit are a code only right behind the label's own "is" or colon.
const CAPS = '[A-Z]{6}';
const labelled = (label, value) => new RegExp(String.raw`(?<![\p{L}\p{N}])(${label}(?![\p{L}])${JOIN})(${value})(?![\p{L}\p{N}])`, 'giu');
const CODE_RE = labelled(CODE_LABEL, VALUE);
const CODE_CAPS_RE = labelled(CODE_LABEL, CAPS);
const ID_RE = labelled(ID_LABEL, VALUE);
// An airline code on its own, "K7QXPM": six characters where a digit stands before a letter. FR1234, IC1519 and GR20 are not.
const PNR_RE = /(?<![\p{L}\p{N}-])(?=[A-Z0-9]*\d[A-Z])(?=[A-Z0-9]*[A-Z])[A-Z0-9]{6}(?![\p{L}\p{N}-])/gu;

/* ---- dates ---- */

const MONTH = '(?:jan(?:uar[yi]?|vier|\\.)?|january|januar|enero|gennaio|gen\\.?|feb(?:ruar[yi]?|\\.)?|f[eé]vrier|f[eé]vr?\\.?|febrero|febbraio|mar(?:ch|s|zo|\\.)?|maart|mrt\\.?|m[aä]rz|apr(?:il|ile|\\.)?|avril|avr\\.?|abril|may|mai|mei|mayo|maggio|mag\\.?|june?|juni|juin|junio|giugno|giu\\.?|july?|juli|juillet|juil\\.?|julio|luglio|lug\\.?|aug(?:ust|ustus|\\.)?|ao[uû]t|agosto|ago\\.?|sept?(?:ember|embre|tiembre|\\.)?|septembre|settembre|sett?\\.?|okt(?:ober|\\.)?|oct(?:ober|obre|ubre|\\.)?|ottobre|ott\\.?|nov(?:ember|embre|iembre|\\.)?|de[cz](?:ember|\\.)?|d[eé]cembre|d[eé]c\\.?|diciembre|dic(?:embre|\\.)?)';
const YEAR = "(?:(?:19|20)\\d{2})";
const DATE_RES = [
  /(?<![\d.])(?:19|20)\d{2}([-/.])(?:0?[1-9]|1[0-2])\1(?:0?[1-9]|[12]\d|3[01])(?:T[\d:.]+Z?)?(?!\d|\.\d)/g,
  // 04.07.1991, 17/02/1968, 23-11-79; "06.39.98.71" is a phone number, so nothing may go on behind it.
  /(?<![\d.,/-])(?:0?[1-9]|[12]\d|3[01])([-/.])(?:0?[1-9]|1[0-2])\1(?:(?:19|20)\d{2}|\d{2})(?![\d]|[./-]\d)/g,
  new RegExp(String.raw`(?<![\d.,])\d{1,2}(?:\s?(?:st|nd|rd|th|er|e|de|ste|º|\.))?\s+(?:de |of )?${MONTH},?\s+(?:de |del |of )?${YEAR}(?!\d)`, 'giu'),
  new RegExp(String.raw`(?<![\p{L}])${MONTH}\s+\d{1,2}(?:st|nd|rd|th)?,?\s+${YEAR}(?!\d)`, 'giu'),
];

/* ---- addresses ---- */

const CAP = String.raw`\p{Lu}[\p{L}\p{M}'’.-]*`;
const LINK = String.raw`(?:de|del|della|delle|dei|degli|dell['’]|di|da|do|dos|das|du|des|la|las|los|les|le|el|van|von|der|den|the|y|e|et|d['’]|l['’])`;
const NAME = String.raw`(?:${LINK}\s*){0,3}${CAP}(?:\s+(?:${LINK}\s+){0,2}${CAP}){0,3}`;
const NUMBER = String.raw`\d{1,4}(?:\s?[a-z](?![\p{L}])|\s?/\s?\d{1,3})?`;
// "calle Betis, 10 minutos" and "Via Francigena, 1.000 km" are a walk and a length, not a door.
const NOT_A_MEASURE = String.raw`(?![\d]|[.,:]\d|\s?(?:min|km|m\b|u\b|h\b|€|%|eur|uur|uhr|hour|stund|heure|hora|ore|ora|day|dag|tag|jour|d[ií]a|giorn|nacht|night|meter|m[eè]tr|metr|step|people|person))`;
const FRONT = '(?:calle|c/|avenida|avda\\.?|avinguda|plaza|pla[cç]a|paseo|passeig|carrer|camino|rambla|ronda|traves[ií]a|via|viale|vicolo|corso|piazza|piazzale|strada|lungarno|rua|pra[cç]a|travessa|largo|rue|avenue|boulevard|bd|place|all[eé]e|chemin|impasse|quai|cours)';
const ADDRESS_RES = [
  // Wilgenstraat 83, Hauptstr. 118b, Zirkusgasse 31/8
  new RegExp(String.raw`(?<![\p{L}\p{N}])${CAP.replace('*', '+')}?(?:stra(?:at|ße|sse)|str\.|laan|gracht|singel|plein|dreef|steenweg|kade|gasse|platz|weg|allee|ufer|damm|ring)\s+${NUMBER}${NOT_A_MEASURE}`, 'gu'),
  // calle Almendros 57, via dei Gelsomini 34
  new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${FRONT}|${FRONT.replace(/(^|[(|])([a-z])/g, (_, a, b) => a + b.toUpperCase())})\s+${NAME},?\s+(?:n[º°.]?\s?)?${NUMBER}${NOT_A_MEASURE}`, 'gu'),
  // 26 rue des Glycines, 103 bis boulevard Sauvageon
  new RegExp(String.raw`(?<![\p{L}\p{N}.,])\d{1,4}(?:\s?(?:bis|ter|quater))?,?\s+(?:rue|avenue|boulevard|bd|place|all[eé]e|chemin|impasse|quai|cours)\s+${NAME}`, 'gu'),
  // 14 Harrowgate Street
  new RegExp(String.raw`(?<![\p{L}\p{N}.,])\d{1,4}[a-z]?\s+(?:${CAP}\s+){1,3}(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Close|Square|Terrace|Crescent|Gardens|Court|Way|Row|Hill|Quay)(?![\p{L}])`, 'gu'),
];
// A number before a capital is a postcode, unless the word is a German noun one counts.
const COUNTED = '(?!(?:Kilometer|Meter|Höhenmeter|Euro|EUR|Schritte|Stufen|Menschen|Personen|Einwohner|Besucher|Kalorien|Minuten|Stunden|Jahre|Tage|KM|M|CHF|USD|GBP)(?![\\p{L}]))';
const POSTCODE_RES = [
  /(?<![\p{L}\p{N}])[A-Z]{1,2}\d[A-Z\d]?\s\d[A-Z]{2}(?![\p{L}\p{N}])/gu,
  new RegExp(String.raw`(?<![\p{L}\p{N}.,-])[1-9]\d{3}\s?${COUNTED}[A-Z]{2}(?![\p{L}\p{N}])`, 'gu'),
  /(?<![\d-])\d{4}-\d{3}(?![\d-])/g,
  new RegExp(String.raw`(?<![\p{L}\p{N}.,-])\d{5}\s+${COUNTED}\p{Lu}\p{L}+`, 'gu'),
  // Four digits can be a year ("in 1945 Dresden"): those stay, unless an address was just taken out in front.
  new RegExp(String.raw`(?<![\p{L}\p{N}.,-])(?!1[4-9]\d\d|20\d\d)[1-9]\d{3}\s+${COUNTED}\p{Lu}\p{L}+`, 'gu'),
  /(?<=\[address\],?\s)\d{4,5}\s+\p{Lu}\p{L}+/gu,
];
// "ICE 1287 Köln", "IC 1519", "TGV 6175 Lyon": the number of a train or a flight, not a postcode.
const SERVICE_BEFORE = /(?:\b[A-Z]{2,4}|\b(?:[Tt]rain|[Tt]rein|Zug|[Tt]ren|[Tt]reno|[Bb]us|[Tt]ram|[Ff]light|[Vv]lucht|Flug|[Vv]ol|[Vv]uelo|[Vv]olo|[Ll]ine|[Ll]ijn|Linie|[Ll]igne|[Ll][ií]nea|[Rr]oute|Weg|Frecciarossa|Railjet|Thalys|Eurostar))\s*$/;

/* ---- local phone numbers ---- */

const PHONE_RES = [
  // 06 24 68 01 35, (020) 7946 0851, 030/23125 046, 04.65.71.00.38: a zero in front, nine to twelve digits.
  /(?<![\p{L}\p{N}]|\d[.,:/-])\(?0\d{1,5}\)?(?:[ ./-]{0,2}\d{1,8}){1,5}(?![\d]|[.,:/-]\d)/gu,
  // 600 123 987, 956 00 47 12, 347 0006 294: Spain and Italian mobiles have no zero.
  /(?<![\p{L}\p{N}]|\d[.,:/-]|[€$£]\s?|\d )[36789]\d{2}(?:[ -]\d{2,4}){2,3}(?![\d]|[.,:/ -]\d)/gu,
];
const digitCount = (s) => s.replace(/\D/g, '').length;

/* ---- names ---- */

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const bare = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '');
const SMALL_WORD = new Set(['van', 'von', 'de', 'der', 'den', 'del', 'della', 'di', 'da', 'dos', 'du', 'la', 'le', 'the', 'mr', 'mrs', 'ms', 'dr', 'frau', 'herr', 'mme', 'el', 'and', 'ten', 'ter']);

/**
 * The traveller's own names, whole and per word ("Marijke Verhulst" also hides
 * "Marijke"). An accent more or less is the same name. A name of one or two
 * letters only counts in the same case, or "Al" would eat half of Italian.
 */
function hideNames(text, knownNames, hit) {
  const words = new Set();
  for (const n of knownNames || []) {
    const name = String(n ?? '').trim();
    if (!name) continue;
    words.add(name);
    for (const w of name.split(/[\s,;/_.-]+/)) if (w.length > 1 && !SMALL_WORD.has(w.toLowerCase()) && /\p{L}/u.test(w)) words.add(w);
  }
  let out = text;
  for (const w of [...words].sort((a, b) => b.length - a.length)) {
    // Each letter with any accent behind it, on the decomposed text, so "José" and "Jose" meet.
    const body = [...bare(w)].map((c) => `${escape(c)}\\p{M}*`).join('');
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, w.length > 2 ? 'giu' : 'gu');
    const nfd = out.normalize('NFKD');
    if (!re.test(nfd)) continue;
    re.lastIndex = 0;
    hit('name');
    out = nfd.replace(re, '[name]').normalize('NFC');
  }
  return out;
}

/**
 * Trip text with the personal data taken out, each find replaced by a word in
 * brackets. A text with nothing in it comes back as the same string.
 * Returns { text, found }, found the kinds.
 */
export function scrubTrip(text, { knownNames = [] } = {}) {
  const found = new Set();
  const hit = (kind) => { found.add(kind); };
  const put = (kind, word = `[${kind}]`) => () => { hit(kind); return word; };
  const raw = String(text ?? '');
  // An invisible character in the middle of a number would hide it from every rule below.
  const seen = stripInvisible(raw);

  let s = seen
    .replace(URL_RE, (m) => { hit('link'); return `[link]${/[.,;:!?]+$/.exec(m)?.[0] || ''}`; })
    .replace(UUID_RE, put('id'))
    .replace(CARD_RE, (m) => (luhn(m) ? (hit('card'), '[card]') : m));
  const pii = scrubPii(s);
  pii.pii.forEach(hit);
  s = pii.text;
  s = s
    .replace(TOKEN_RE, put('id'))
    .replace(ID_RE, (_, label) => { hit('id_number'); return `${label}[id number]`; })
    .replace(CODE_RE, (_, label) => { hit('booking_code'); return `${label}[booking code]`; })
    // Case matters here ("booking online" is no code), and a flag cannot be half off: check it by hand.
    .replace(CODE_CAPS_RE, (m, label, v) => (v === v.toUpperCase() && /[:=]\s*$|\s(?:is|ist|lautet|luidt|est|es|è)\s+$/i.test(label) ? (hit('booking_code'), `${label}[booking code]`) : m))
    .replace(PNR_RE, put('booking_code', '[booking code]'))
    .replace(COORD_RE, put('position'));
  for (const re of DATE_RES) s = s.replace(re, put('date'));
  for (const re of ADDRESS_RES) s = s.replace(re, put('address'));
  // Phones go before postcodes: "0171 3920085" holds no postcode, but its digits could look like one.
  s = s.replace(PHONE_RES[0], (m) => { const n = digitCount(m); return n >= 9 && n <= 12 ? (hit('phone'), '[phone]') : m; });
  s = s.replace(PHONE_RES[1], (m) => { const n = digitCount(m); return n === 9 || n === 10 ? (hit('phone'), '[phone]') : m; });
  for (const re of POSTCODE_RES) {
    s = s.replace(re, (m, ...rest) => {
      const at = rest.find((x) => typeof x === 'number');
      const all = rest[rest.length - 1];
      return SERVICE_BEFORE.test(String(all).slice(Math.max(0, at - 16), at)) ? m : (hit('postcode'), '[postcode]');
    });
  }
  s = hideNames(s, knownNames, hit);
  return { text: found.size ? s : raw, found: [...found] };
}
