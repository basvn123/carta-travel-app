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
const ID_LABEL = String.raw`(?:passport|paspoort|reisepass|passeport|pasaporte|passaporto|personalausweis|ausweis|identiteitskaart|identity card|id[ -]card|carte d['’]identit[eé]|carta d['’]identit[aà]|dni|nie|nif|bsn|rijksregister(?:nummer)?|insz|niss|driving licen[cs]e|driver'?s licen[cs]e|rijbewijs|f[uü]hrerschein|permis de conduire|carn[eé] de conducir|patente|codice fiscale|tessera sanitaria`
  + String.raw`|national insurance|social security|ssn|tax id|steuer-?id(?:entifikations)?|steuer|sozialversicherungs?|versicherten|krankenversicherungs?|(?:num[eé]ro de )?s[eé]curit[eé] sociale|(?:n[uú]mero de (?:la )?)?seguridad social`
  + String.raw`|sort code|account number|kontonummer|rekeningnummer|num[eé]ro de compte|n[uú]mero de cuenta|numero di conto|number plate|licen[cs]e plate|kenteken|nummerplaat|kennzeichen|immatriculation|matr[ií]cula|targa)(?:s?[ -]?(?:number|nummer|nr))?`;
// The value: five characters or more with a digit in it, so "in January 2028" and "groups under 8" are none.
const VALUE = String.raw`(?=[A-Z0-9-]*\d)[A-Z0-9](?:[A-Z0-9]|${DASH}(?=[A-Z0-9])){4,15}`;
// Behind an id label the number may be printed in groups: "85.07.30-033.28", "QQ 12 34 56 C", "28 12345678 40". A group has a digit or is one letter.
const ID_GROUP = String.raw`(?:[A-Z]{0,8}\d[A-Z0-9]*|[A-Z](?![A-Z0-9])|[A-Z]{2,3}(?=-\d))`;
const ID_VALUE = String.raw`(?:[A-Z]{1,3}[ .-]?)?${ID_GROUP}(?:[ ./-]{1,2}${ID_GROUP}){0,8}`;
// Six capitals without a digit are a code only behind the label's own "is" or colon, or behind a label that says code ("Reservierungscode QWERTZ").
const CAPS = '[A-Z]{6}';
const labelled = (label, value) => new RegExp(String.raw`(?<![\p{L}\p{N}])(${label}(?![\p{L}])${JOIN})(${value})(?![\p{L}\p{N}])`, 'giu');
const CODE_RE = labelled(CODE_LABEL, VALUE);
const CODE_CAPS_RE = labelled(CODE_LABEL, CAPS);
const ID_RE = labelled(ID_LABEL, ID_VALUE);
const SAYS_CODE = /cod[eio]|c[oó]digo|n[uú]m|nummer|refer|r[eé]f|pnr|loca/i;
/** Numbers a country gives a person, by their own shape, for a sentence that does not say what they are. */
const ID_SHAPES = [
  /(?<![\d.])\d{2}\.\d{2}\.\d{2}[- ]\d{3}[. ]\d{2}(?![\d.])/g, // Belgium
  /(?<![\p{L}\p{N}])(?:\d{8}|[XYZ]\d{7})[- ]?[A-HJ-NP-TV-Z](?![\p{L}\p{N}])/gu, // Spain
  /(?<![\p{L}\p{N}])[A-Z]{6}\d{2}[A-Z]\d{2}[A-Z]\d{3}[A-Z](?![\p{L}\p{N}])/giu, // Italy
  /(?<![\p{L}\p{N}])[A-Z]{2} ?\d{2} ?\d{2} ?\d{2} ?[A-D](?![\p{L}\p{N}])/gu, // United Kingdom
  /(?<![\d-])\d{3}-\d{2}-\d{4}(?![\d-])/g, // United States
  /(?<![\d.,])[12] ?\d{2} ?(?:0[1-9]|1[0-2]) ?\d{2,3} ?\d{3} ?\d{3}(?: ?\d{2})?(?![\d.,])/g, // France
];
// "Pin 4821", "door code: 47B1": what opens a door. Only a value with a digit, so "the wifi password at the flat" stays.
const KEY_RE = new RegExp(String.raw`(?<![\p{L}\p{N}])((?:pin(?:[ -]?code)?|(?:door|gate|access|entry|key ?box|alarm)[ -]?code|(?:deur|toegangs|poort|alarm)code|(?:t[uü]r|zugangs|eingangs)code|digicode|code d['’](?:entr[eé]e|acc[eè]s)|c[oó]digo de (?:acceso|entrada|la puerta)|codice (?:di accesso|d['’]ingresso|del portone)|password|wachtwoord|passwort|kennwort|mot de passe|contrase[nñ]a)(?![\p{L}])(?:\s*(?:[:#=]|is|ist|est|es|[eè](?=\s)|van de deur|for the door))*\s*)((?=\S*\d)[^\s,;]{3,24}?)(?=[.,;!?]?(?:\s|$))`, 'giu');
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
const NUMBER = String.raw`\d{1,4}(?:(?:[a-hA-H]|\s[A-H])(?![\p{L}])|\s?/\s?\d{1,3})?`;
// "calle Betis, 10 minutos" and "Via Francigena, 1.000 km" are a walk and a length, not a door.
const NOT_A_MEASURE = String.raw`(?![\d]|[.,:]\d|\s?(?:min|km|m\b|u\b|h\b|°|€|%|eur|uur|uhr|hour|stund|heure|hora|ore|ora|day|dag|tag|jour|d[ií]a|giorn|nacht|n[aä]cht|night|nuit|noche|nott|meter|m[eè]tr|metr|step|stop|people|person|grad|degr|Uhr|Eur|Min|Stund|Meter|Kilom|H[oö]henm|Tag|N[aä]cht|Person|Schritt|Stufen|Grad))`;
const FRONT = '(?:calle|c/|avenida|avda\\.?|avd\\.?|avinguda|plaza|pza\\.?|pla[cç]a|paseo|passeig|carrer|camino|carretera|callej[oó]n|cuesta|glorieta|rambla|ronda|traves[ií]a|via|viale|vicolo|corso|piazza|piazzale|piazzetta|strada|lungarno|lungotevere|lungomare|salita|borgo|contrada|fondamenta|rua|pra[cç]a|travessa|largo|rue|avenue|boulevard|bd|place|all[eé]e|chemin|impasse|quai|cours|route|passage|square|ruelle|sentier|faubourg)';
/** The same words with a capital in front of each. */
const capital = (list) => list.replace(/(^|[(|:])([a-z])/g, (_, a, b) => a + b.toUpperCase());
const either = (list) => `(?:${list}|${capital(list)})`;
const TYPE_FR = '(?:rue|avenue|boulevard|bd|place|all[eé]e|chemin|impasse|quai|cours|route|passage|square|ruelle|sentier|faubourg|esplanade|mont[eé]e|villa|cit[eé])';
const TYPE_EN = '(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Close|Square|Terrace|Crescent|Gardens|Court|Way|Row|Hill|Quay|Mews|Grove|Place|Walk|Parade|Green|Vale|Rise|Wharf|Yard|Boulevard|Blvd|Alley|Embankment)';
// "Day 3 Boboli Gardens", "tram 28 Baker Street": the number belongs to the word before it.
const NO_COUNT_BEFORE = String.raw`(?<!(?:[Dd]ay|[Ss]top|[Nn]umber|[Tt]ram|[Bb]us|[Ll]ine|[Rr]oute|[Pp]latform|[Gg]ate|[Rr]oom|[Dd]ag|[Tt]ag|[Jj]our|[Dd][ií]a|[Gg]iorno|[Mm]arch|[Aa]pril|[Mm]ay|[Jj]une|[Jj]uly|[Aa]ugust|(?:[A-Z][a-z]{2,6}(?:tem|to|vem|cem)?(?:ber|ary|uary)))\s)`;
// German street names of loose words: "Am Anger 12", "An der Mühle 4". A day, a month, a season or a platform behind "am" is none.
const NO_STREET = String.raw`(?!(?:Mo|Diens|Donners|Frei|Sams|Sonn)n?tag|Mittwoch|Sonnabend|Jan|Feb|M[aä]rz|Apr|Mai\b|Jun|Jul|Aug|Sep|Okt|Nov|Dez|Fr[uü]hling|Fr[uü]hjahr|Sommer|Herbst|Winter|Jahr|Monat|Tag|Abend|Morgen|Mittag|Vormittag|Nachmittag|Nacht|Wochenende|Ende|Anfang|Zug|Bus\b|Flug|Gleis|Steig|Gate|Weg\b|Zimmer|Preis|Schnitt|Alter|Umkreis|Uhr|Platz\b|Programm|Plan)`;
// Where a sentence, or a town, may go on behind a house number typed without a capital in sight.
const STREET_ENDS = String.raw`(?=\s*(?:$|[.,;:!?)]|(?:in|a|à|en|em|de|di|te|bei|tel|bus|app?t?)\s))`;
const ADDRESS_RES = [
  // Wilgenstraat 83, Hauptstr. 118b, Zirkusgasse 31/8, Groenplaats 21
  new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${CAP.replace('*', '+')}?(?:stra(?:at|atje|ße|sse)|str\.|laan|gracht|singel|plein|plaats|dreef|steenweg|kade|kaai|dijk|kerkhof|gasse|platz|weg|allee|ufer|damm|ring|kai|graben|zeile|steig)|\p{Ll}{3,}(?:straat|straße|strasse|gasse|laan|gracht|steenweg))\s+${NUMBER}${NOT_A_MEASURE}`, 'gu'),
  // Grote Markt 21, Oude Kerkhof 5, Lange Gasse 8, Alter Markt 3
  new RegExp(String.raw`(?<![\p{L}\p{N}])(?!(?:De|Der|Den|Dem|Des|Die|Das|Dieser|Diesen|Diesem|Unser|Unseren|Einen|Einer|Een|Deze)\s)\p{Lu}\p{L}*(?:e|er|es|en|em|s)\s+(?:Markt|Kerkhof|Plein|Dijk|Kaai|Kade|Gracht|Laan|Weg|Straat|Dreef|Hof|Vest|Wal|Singel|Steenweg|Baan|Stra(?:ße|sse)|Gasse|Platz|Allee|Ring|Ufer|Graben|Steig|Kai)\s+${NUMBER}${NOT_A_MEASURE}(?!\s\p{Lu})`, 'gu'),
  // Am Anger 12, Im Winkel 3a, An der Mühle 4, Unter den Linden 77. A capital behind the number is a thing one counts.
  new RegExp(String.raw`(?<![\p{L}\p{N}])(?:[AaIi]m|[Zz]u[mr]|[Bb]eim|(?:[AaIi]n|[Aa]uf|[Uu]nter|[Hh]inter|[Vv]or|[Bb]ei|[Nn]eben)\s(?:der|dem|den))\s+${NO_STREET}\p{Lu}\p{L}+(?:\s\p{Lu}\p{L}+)?\s+\d{1,3}(?:[a-h](?![\p{L}]))?${NOT_A_MEASURE}(?!\s\p{Lu}|\.\d)`, 'gu'),
  // calle Almendros 57, via dei Gelsomini 34, C/ Mayor, 18
  new RegExp(String.raw`(?<![\p{L}\p{N}])${either(FRONT)}\s*(?<=[\s/])${NAME},?\s+(?:n[º°.]?\s?)?${NUMBER}${NOT_A_MEASURE}`, 'gu'),
  // via garibaldi 8, calle mayor 22: typed without capitals, and then only where the address ends there.
  new RegExp(String.raw`(?<![\p{L}\p{N}])(?:calle|avenida|via|viale|corso|rua|rue)\s+(?!(?:treno|tren|train|bus|autobus|metro|tram|linea)\s)(?:${LINK}\s+){0,2}\p{Ll}{3,}(?:\s\p{Ll}{3,})?\s+\d{1,3}[a-z]?${NOT_A_MEASURE}${STREET_ENDS}`, 'gu'),
  // 26 rue des Glycines, 103 bis boulevard Sauvageon, 27 route de Bordeaux
  new RegExp(String.raw`(?<![\p{L}\p{N}.,])\d{1,4}(?:\s?(?:bis|ter|quater)|[a-dA-D])?,?\s+${either(TYPE_FR)}\s+${NAME}`, 'gu'),
  new RegExp(String.raw`(?<![\p{L}\p{N}.,])\d{1,4}(?:\s?(?:bis|ter|quater))?,?\s+(?:rue|boulevard|impasse|chemin|all[eé]e|quai)\s+(?:${LINK}\s*){0,2}\p{Ll}{3,}`, 'gu'),
  // 14 Harrowgate Street, 22B Penrose Avenue, 3 The Green
  new RegExp(String.raw`(?<![\p{L}\p{N}.,])${NO_COUNT_BEFORE}\d{1,4}[a-zA-Z]?\s+(?:${CAP}\s+){1,3}${TYPE_EN}(?![\p{L}])`, 'gu'),
  // 14 harrowgate street; "5 minutes baker street" is a walk
  new RegExp(String.raw`(?<![\p{L}\p{N}.,])${NO_COUNT_BEFORE}\d{1,4}[a-z]?(?!\s(?:min|hour|day|night|stop|block|step|people|person|euro|km|m\b)|\s\p{Ll}+s\s\p{Ll}+\s)\s+(?:\p{Ll}{3,}\s+){1,2}(?:street|road|avenue|lane|crescent|terrace|mews)(?![\p{L}])`, 'gu'),
  /(?<![\p{L}\p{N}])(?:P\.?\s?O\.?\s?Box|Postbus|Postfach)\s+\d{1,6}/gu,
];
// A number before a capital is a postcode, unless the word is a German noun one counts.
const COUNTED = '(?!(?:Kilometer|Meter|Höhenmeter|Euro|EUR|Schritte|Stufen|Menschen|Personen|Einwohner|Besucher|Kalorien|Minuten|Stunden|Jahre|Tage|Steps|Stairs|Visitors|People|Metres|Meters|KM|M|CHF|USD|GBP)(?![\\p{L}]))';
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
  // 600 123 987, 956 00 47 12, 347 0006 294, 333 1234567, 3331234567: Spain and Italian mobiles have no zero.
  /(?<![\p{L}\p{N}]|\d[.,:/-]|[€$£]\s?|\d )[36789]\d{2}(?:(?:[ -]\d{2,4}){2,3}|[ -]\d{6,7}|\d{6,7})(?![\d]|[.,:/ -]\d)/gu,
  // (415) 555-0132, 415-555-0132
  /(?<![\p{L}\p{N}]|\d[.,:/-]|[€$£]\s?|\d )(?:\([2-9]\d{2}\) ?|[2-9]\d{2}[-.])\d{3}[-. ]\d{4}(?![\d]|[.,:/ -]\d)/gu,
];
// Behind a word that says it is a number to call, seven digits in any groups are one.
const PHONE_SAID = /(?<![\p{L}\p{N}])((?:phone|telephone|mobile|cell|call|text|ring|whatsapp|my number|telefoon|telefoonnummer|gsm|mobiel|bel|nummer|telefon|telefonnummer|handy|handynummer|ruf|tel|t[eé]l[eé]phone|portable|appelle|appelez|joindre|num[eé]ro|tel[eé]fono|m[oó]vil|ll[aá]ma(?:me)?|n[uú]mero|cellulare|chiama(?:mi)?)(?![\p{L}])[^\d\n]{0,24}?)(\(?\d[\d ()./-]{5,18}\d)(?![\d]|[.,:]\d|\s?(?:€|%|eur|km|m\b))/giu;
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
    .replace(ID_RE, (m, label, v) => (v.replace(/[^A-Z0-9]/gi, '').length < 5 ? m : (hit('id_number'), `${label}[id number]`)));
  for (const re of ID_SHAPES) s = s.replace(re, put('id_number', '[id number]'));
  s = s
    .replace(KEY_RE, (_, label) => { hit('key_code'); return `${label}[code]`; })
    .replace(CODE_RE, (_, label) => { hit('booking_code'); return `${label}[booking code]`; })
    // Case matters here ("booking online" is no code), and a flag cannot be half off: check it by hand.
    .replace(CODE_CAPS_RE, (m, label, v) => (v === v.toUpperCase() && (SAYS_CODE.test(label) || /[:=]\s*$|\s(?:is|ist|lautet|luidt|est|es|è)\s+$/i.test(label)) ? (hit('booking_code'), `${label}[booking code]`) : m))
    .replace(PNR_RE, put('booking_code', '[booking code]'))
    .replace(COORD_RE, put('position'));
  for (const re of DATE_RES) s = s.replace(re, put('date'));
  for (const re of ADDRESS_RES) s = s.replace(re, put('address'));
  // Phones go before postcodes: "0171 3920085" holds no postcode, but its digits could look like one.
  s = s.replace(PHONE_RES[0], (m) => { const n = digitCount(m); return n >= 9 && n <= 12 ? (hit('phone'), '[phone]') : m; });
  s = s.replace(PHONE_RES[1], (m) => { const n = digitCount(m); return n === 9 || n === 10 ? (hit('phone'), '[phone]') : m; });
  s = s.replace(PHONE_RES[2], put('phone'));
  s = s.replace(PHONE_SAID, (m, before, v) => { const n = digitCount(v); return n >= 7 && n <= 13 ? (hit('phone'), `${before}[phone]`) : m; });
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
