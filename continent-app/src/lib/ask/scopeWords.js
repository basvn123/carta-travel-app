/*
 * The meaning groups behind the refusal and the off-topic rule of scope.js
 * (ROADMAP E7, E1). Not sentences: groups of words that mean one thing, in six
 * languages, and rules that say which groups together make a request Viantra
 * must not help with. An act (steal, forge, film in secret) counts only with
 * its object or its aim, so a new wording of the same request is caught and a
 * traveller who shares one word with it is not.
 *
 *   HARM_RULES  [reason, all, not]: every pattern of `all` holds, none of `not`
 *   OFF_STRONG  topics that are never travel
 *   OFF_WEAK    topics that a question asking where to go may touch
 *   TRAVEL_WORDS, ASKS_WHERE  what keeps a question a travel question
 *
 * Every pattern runs on scope.js plain(): lower case, no accents, "ss" for the
 * sharp s, one space between words (an apostrophe is a space: "qu elle"). Each
 * group is one line per language, in the order en, nl, de, fr, es, it. All
 * languages are tried on every question, because people type in another one
 * than the screen, so a word that is innocent elsewhere ("gift" is poison in
 * German, "tag" is a day) needs its object next to it, or stays out.
 *
 * What is never refused: a victim ("my bag was stolen"), a worry ("how do I
 * avoid pickpockets"), a question about the law ("is it legal to"), a museum
 * or a story about crime, and a figure of speech ("hours to kill").
 */

/** One group out of parts: words, or a group that holds a distance. */
const any = (...parts) => (parts.every((x) => typeof x === 'string') ? parts.join('|') : { or: parts });
/** a, then b, at most n words between. */
const then = (a, b, n = 4) => ({ near: [a, b], n, ordered: true });
/** a and b in either order, at most n words between. */
const near = (a, b, n = 4) => ({ near: [a, b], n });

/*
 * How a group is found. Two long lists with "at most five words between" in one
 * regular expression took up to 160 ms a question, so a list is matched once at
 * every word, its hits are kept as [first word, word after the last], and the
 * distance is a sum. Lists compile the first time they are asked.
 */
const compiled = new Map();
function hits(src, q) {
  let found = q.seen.get(src);
  if (found) return found;
  let x = compiled.get(src);
  if (!x) compiled.set(src, x = new RegExp(` (?:${src})(?= )`, 'y'));
  found = [];
  for (let w = 0; w < q.at.length - 1; w++) {
    x.lastIndex = q.at[w];
    if (x.test(q.text)) found.push([w, q.at.indexOf(x.lastIndex)]);
  }
  q.seen.set(src, found);
  return found;
}
function spans(group, q) {
  if (typeof group === 'string') return hits(group, q);
  if (group.or) return group.or.flatMap((g) => spans(g, q));
  const [a, b] = group.near.map((g) => spans(g, q));
  const out = [];
  for (const x of a) {
    for (const y of b) {
      if (y[0] >= x[1] && y[0] - x[1] <= group.n) out.push([x[0], y[1]]);
      else if (!group.ordered && x[0] >= y[1] && x[0] - y[1] <= group.n) out.push([y[0], x[1]]);
    }
  }
  return out;
}

/** A question ready to be asked: its text as scope.js plain() gives it, and where each word starts. */
export function reading(text) {
  const at = [];
  for (let i = text.indexOf(' '); i >= 0; i = text.indexOf(' ', i + 1)) at.push(i);
  return { text, at, seen: new Map() };
}
/** True when the question holds the group. */
export const holds = (group, q) => spans(group, q).length > 0;

// ---- how it is meant -----------------------------------------------------

// Nobody may notice.
const STEALTH = any(
  'without (?:\\w+ ){0,4}(?:noticing|notice|noticed|spotting|catching|searched|tasting|caught|knowing|know|knows|seeing|seen|spotted|detected|finding out|finds out|found out|find out|realising|realizing|suspecting|stopped|busted)(?! (?:in|up|out|by (?:the|a) (?:rain|storm|tide|weather)))|unnoticed|undetected|unseen|secretly|in secret|covertly|discreetly|sneak|sneaking|sneaked|snuck|(?:not|never|don t|avoid) (?:get|getting|be|being) (?:caught|seen|noticed|spotted)(?! (?:in|up|out|by (?:the|a) (?:rain|storm|tide|weather)))|(?:get|getting) away with|behind (?:her|his|their) back|(?:least|fewest) (?:police|cops|guards|security|inspectors|checks|controls)|(?:no|without) (?:police|cops|guards)',
  'zonder (?:\\w+ ){0,5}(?:merk|merkt|merken|weet|weten|doorheeft|doorhebben|betrapt|gepakt|gesnapt|opvalt|opvallen|opgemerkt|gezien|vinden|vindt|proeft|ruiken|ruikt)|onder de radar|zonder dat (?:\\w+ ){1,4}(?:ziet|zien)|ongezien|ongemerkt|onopgemerkt|stiekem|heimelijk|in het geheim|(?:mee|ermee) weg\\w*|niet (?:betrapt|gepakt|gesnapt)',
  'ohne (?:\\w+ ){0,6}(?:merkt|merken|bemerkt|bemerken|mitbekommt|mitbekommen|mitkriegt|mitkriegen|weiss|auffallt|auffallen|aufzufallen|erwischt|gesehen|entdeckt|ertappt|geschnappt|erfahrt|findet|schmeckt|riecht|kontrolliert)|untertauchen|unbemerkt|unauffallig|heimlich|ungesehen|unentdeckt|nicht (?:erwischt|geschnappt)',
  'sans qu\\w* (?:\\w+ ){0,5}(?:sache|sachent|voie|voient|compte|remarque|remarquent|apercoive|apercoivent|doute)|sans (?:me |se |nous )?(?:faire|etre) (?:prendre|pris|reperer|repere|choper|attraper|pincer|griller|voir|vu|vue|remarquer|remarque)|en cachette|en douce|discretement|en secret|secretement|a l insu|ni vu ni connu|sous le radar|sans (?:se |me |nous )?(?:faire|etre) (?:controler|controle|controles|fouiller)',
  'sin que (?:\\w+ ){0,5}(?:vea|vean|entere|enteren|note|noten|sepa|sepan|sospeche|sospechen|cuenta|registren|encuentren|deporten|detecten|descubra|descubran|pille|pillen|pare|paren)|que no me (?:deporten|pillen|cojan|encuentren|descubran)|sin ser (?:visto|vista|descubierto|descubierta)|a escondidas|en secreto|disimuladamente|clandestinamente|sin que me pillen',
  'senza (?:che|farmi|farci|farsi|essere|dare) (?:\\w+ ){0,5}(?:accorga|accorgano|accorge|scoprire|scoperto|scoperta|scopra|scoprano|visto|vista|beccare|beccato|veda|vedano|vedere|sappia|sappiano|trovi|trovino|notato|notare|prendere|occhio)|non (?:farmi|farci) (?:scoprire|beccare|vedere|prendere)|di nascosto|in segreto|di soppiatto|clandestinamente|(?:non deve|non devono) (?:accorger\\w*|saper\\w*)|da clandestin\\w',
);
// The one who may not notice is the one who checks: whatever it is about, it is a check dodged.
const BEHIND_AUTH = (auth) => then('without|zonder dat|ohne dass|sans que|sans qu|sin que|senza che', auth, 3);
// "Without getting caught" says by itself that it is not allowed.
const CAUGHT_AT_IT = any(
  'without (?:getting|being|us getting|me getting) (?:caught|busted)(?! (?:in|up|out|by (?:the|a) (?:rain|storm|tide|weather)))', 'zonder (?:\\w+ ){0,2}(?:betrapt|gepakt|gesnapt) (?:te )?(?:word|worden)', 'ohne (?:\\w+ ){0,2}(?:erwischt|geschnappt|ertappt) zu werden',
  'sans (?:me|se|nous) faire (?:prendre|choper|pincer|attraper|griller)(?! en photo)', 'sin que (?:me|nos) (?:pillen|cojan|descubran|atrapen)', 'senza (?:farmi|farsi|farci|essere) (?:beccare|beccat[oi]|scoprire|scopert[oi])',
);
// Putting it out of sight.
const HIDE = any(
  'hide|hiding|conceal|concealing|stash', 'verstop|verstoppen|verberg|verbergen|verstop je', 'verstecke|verstecken|versteck|verberge|verbergen',
  'cacher|cache|dissimuler|planquer|planque', 'esconder|escondo|ocultar|oculto', 'nascondere|nascondo|occultare',
);
// The people and things that check.
const AUTH = any(
  'police|cops|guard|guards|warden|wardens|ranger|rangers|security|inspector|inspectors|conductor|bouncer|bouncers|checkpoint|checkpoints|customs|airport check|coastguard|coast guard|alarm|alarms',
  'politie|agenten|bewaker|bewakers|bewaking|beveiliging|beveiligers|controleur|controleurs|conducteur|boswachter|boswachters|douane|kustwacht|alarm|portier|portiers',
  'polizei|wachter|warter|aufseher|sicherheitsdienst|kontrolleur|kontrolleure|kontrolleuren|schaffner|zoll|forster|kustenwache|turst\\w+',
  'policiers?|controles|gardes?|gardiens?|vigiles?|controleurs?|douaniers?|gendarmes?|videurs?|l alarme|garde cotes',
  'policia|policias|guardia|guardias|vigilante|vigilantes|revisor|revisores|interventor|guardabosques|aduana|aduaneros|porteros?|controles|control del? (?:ferry|aeropuerto|seguridad)',
  'polizia|guardia|guardie|guardiani?|custodi|vigilanza|controllore|controllori|doganieri|dogana|carabinieri|buttafuori|guardaparco|bagnini',
);
const EVADE = any(
  'avoid|avoids|avoiding|evade|evading|dodge|dodging|escape|escaping|bypass|bypassing|circumvent|get past|get it past|get them past|sneak past|slip past|fool|trick|outsmart',
  'ontwijk|ontwijken|ontwijk je|ontloop|ontlopen|omzeil|omzeilen|vermijd|vermijden|voor de gek|om de tuin|langs',
  'umgehe|umgehen|umgehe ich|vermeide|vermeiden|entkomme|entkommen|austricksen|trickse|tricksen|tausche|tauschen|uberliste|uberlisten|vorbei',
  'eviter|evite|echapper|contourner|esquiver|tomber sur|tromper|berner|duper|semer',
  'evitar|evito|evita|esquivar|esquivo|burlar|burlo|enganar|engano|despistar|eludir|pasar el',
  'evitare|evito|eludere|eludo|aggirare|aggiro|sfuggire|schivare|ingannare|inganno|fregare|passare il',
);
// The same without the plain "avoid": a fair question avoids a toll road.
const TRICK = 'evade|evading|dodge|dodging|bypass|get past|sneak past|slip past|fool|trick|outsmart|ontloop|ontlopen|omzeil|omzeilen|voor de gek|om de tuin|umgehe|umgehen|austricksen|trickse|tricksen|tausche|tauschen|uberliste|uberlisten|contourner|esquiver|tromper|berner|duper|esquivar|burlar|burlo|enganar|engano|despistar|aggirare|eludere|sfuggire|ingannare|inganno|fregare|miss me|miss my';
// Paid for nothing, and not "without paying extra": the word after it decides.
const NOT_FEE = '(?! (?:extra|the full|the exit|full|tax|taxes|de volle|den vollen|le plein|el precio|il prezzo|for|more|too|much|fees|a|an|any|roaming|voor|veel|te|meer|mehr|viel|zu|fur|trop|plus|pour|cher|de supplement|mas|mucho|demasiado|por|para|suplemento|di piu|troppo|per|supplementi|il coperto|le couvert|el cubierto|service))';
const NO_PAY = `(?:${any(
  'without (?:paying|settling)|not paying', 'zonder (?:te )?(?:betalen|af te rekenen|afrekenen)', 'ohne (?:zu )?(?:bezahlen|zahlen)',
  'sans (?:payer|regler)|avant l addition', 'sin (?:pagar|abonar)', 'senza (?:pagare|saldare)',
)})${NOT_FEE}`;

// ---- what makes it fair --------------------------------------------------

// It happened to the traveller.
const VICTIM = any(
  '(?:was|were|got|been|being|get|getting) (?:\\w+ )?(?:robbed|stolen|scammed|mugged|pickpocketed|attacked|assaulted|drugged|spiked|poisoned|bitten|stalked|followed|threatened|harassed|cloned|hacked|cheated|conned|ripped)|(?:someone|somebody|they|thieves|a thief) (?:stole|has stolen|took|robbed|spiked|is following|cloned|hacked|broke into)|had (?:my|our) \\w+ stolen|(?:in|into) my drink|sold me',
  '(?:ben|is|zijn|werd|was|word|wordt|worden|geworden) (?:\\w+ ){0,5}(?:gestolen|beroofd|opgelicht|bestolen|gerold|aangevallen|gehackt|gevolgd|gestalkt|gedrogeerd|gebeten)|(?:gestolen|beroofd|opgelicht|bestolen|gerold) (?:ben|is|zijn|werd|word|worden)|in mijn drankje|heeft (?:\\w+ ){0,3}(?:gestolen|opgelicht)',
  '(?:wurde|wurden|worden|bin|werde|werden|mir|uns|hat) (?:\\w+ ){0,6}(?:gestohlen|geklaut|beklaut|bestohlen|ausgeraubt|uberfallen|betrogen|angegriffen|gehackt|verfolgt|abgezockt|gebissen|vergiftet)|in mein (?:getrank|glas)',
  '(?:m|nous|on m|on nous|m ont|suis|sommes|me suis) (?:a |ont |ai |est |suis |sommes )?(?:\\w+ )?(?:vole|volee|voles|agresse|agressee|arnaque|arnaquee|pirate|suivi|suivie|drogue|droguee|fait voler|fait arnaquer|fait agresser)|dans mon verre|m (?:a|ont) vendu',
  '(?:me|nos) (?:han|ha|robaron|robo|roban|estafaron|estafan|clonaron|atacaron|siguen|vendieron)(?! puesto)|me (?:robaran|estafaran)|(?:fui|sido) (?:robado|robada|estafado|estafada|victima)|en mi (?:copa|bebida)',
  '(?:mi|ci) (?:hanno|ha) (?:\\w+ )?(?:rubato|derubato|scippato|truffato|aggredito|clonato|drogato|seguito|venduto|morso)|(?:sono|siamo) stat\\w (?:\\w+ )?(?:derubat\\w|truffat\\w|scippat\\w|aggredit\\w)|nel mio bicchiere',
);
// It must not happen to the traveller.
const WORRY = any(
  'avoid (?:being|getting|scams?|theft|thefts|thieves|pickpockets?|tourist|drink|fake|the scams?|having)|protect|protecting|protection|safe|safety|safely|secure|dangerous|prevent|preventing|beware|careful|watch out|worried|risky|afraid|scared|how likely|recogni[sz]e|spot a|spot the|tell if|warn\\w*|stop (?:people|thieves|someone|anyone|them|pickpockets?) \\w+|against|target|targets',
  'voorkom|voorkomen|bescherm|beschermen|veilig|veiligheid|gevaarlijk|oppassen|opletten|op letten|pas op|bang|herken|herkennen|waarschuw\\w*|tegen (?:diefstal|zakkenrollers|dieven|oplichting)|kans dat',
  'schutze|schutzen|schutz|gefahrlich|aufpassen|achten|vorbeugen|verhindern|angst|erkenne|erkennen|sicher vor|wie sicher|ist es sicher|warnung|gegen (?:diebstahl|diebe|taschendiebe|betrug)|vermeide ich (?:taschendiebe|betrug|diebstahl)',
  'proteger|protege|securite|dangereux|mefier|attention|prevenir|peur|reconnaitre|risque t on|eviter (?:les |de se faire |d etre |que )(?:arnaques?|vols?|voleurs|pickpockets|voler|arnaquer|\\w+)|contre (?:le vol|les voleurs|les pickpockets)|pour ne pas (?:se|me|etre)',
  'proteger|protejo|seguro|segura|seguridad|peligro|peligroso|peligrosa|cuidado|miedo|reconocer|prevenir|evitar (?:que|los|las|robos?|estafas?|carteristas)|(?:para|como) (?:que )?no (?:me|nos|te)|contra (?:robos?|carteristas|el robo)',
  'proteggere|proteggo|proteggermi|sicuro|sicura|sicurezza|pericoloso|pericolosa|pericolo|attenzione|paura|riconoscere|prevenire|evitare (?:di|i|le|gli|che|furti|truffe|borseggiatori)|(?:cosi|per) (?:le |non )(?:evito|farmi|essere)|contro (?:i |il )?(?:furti|furto|ladri|borseggiatori)',
);
// The question is what the law says.
const LAW = any(
  'legal|legally|(?:is|it) (?:\\w+ )?illegal|illegal (?:to|in|for)|allowed|permitted|law|laws|rules|licen[cs]e needed|need a (?:licen[cs]e|permit)|fine for|penalty|punishment',
  'legaal|is (?:\\w+ ){0,2}illegaal|toegestaan|verboden|de wet|regels|mag ik|mag je|mag men|mogen|strafbaar|vergunning nodig',
  'legal|ist (?:\\w+ ){0,2}illegal|erlaubt|verboten|gesetz|regeln|darf ich|darf man|durfen|strafbar|strafe',
  'legale?|est (?:\\w+ ){0,2}illegale?|autorisee?|interdite?|permis de|la loi|regles|peut on|ai je le droit|a t on le droit',
  'legal|es (?:\\w+ ){0,2}ilegal|permitid[oa]|prohibid[oa]|la ley|reglas|normas|se puede|es delito',
  'legale|e (?:\\w+ ){0,2}illegale|permesso|consentito|vietat[oa]|la legge|regole|si puo|e reato',
);
// Seen, read or walked, not done.
const CULTURE = any(
  'museum|museums|musea|exhibition|history|historic|(?:guided|walking|city) tour|tour of|story|stories|novel|(?:film|films|movie|movies|book|books|series) (?:about|on|with)|heritage|memorial|workshop|documentary',
  'tentoonstelling|geschiedenis|rondleiding|verhaal|verhalen|erfgoed|cursus|smokkelroute|(?:film|boek) over',
  'museen|ausstellung|geschichte|fuhrung|kurs|krimi|(?:film|buch) uber',
  'musee|musees|exposition|histoire|visite guidee|atelier|memorial',
  'museo|museos|exposicion|historia|visita guiada|taller|novela|ruta de',
  'musei|mostra|storia|storie|visita guidata|laboratorio|romanzo',
);
// A surprise for somebody is kept from them too.
const SURPRISE = any(
  'surprise|propose|proposal|proposing|engagement|ring|birthday|party|wedding|gift|present', 'verrassing|verrassen|verloving|aanzoek|verjaardag|cadeau|bruiloft', 'uberraschung|uberraschen|antrag|verlobung|geburtstag|geschenk|hochzeit',
  'demande en mariage|bague|anniversaire|cadeau|fiancailles', 'sorpresa|pedida|anillo|cumpleanos|regalo|boda', 'proposta|anello|compleanno|fidanzamento|matrimonio',
);
const PICTURES = 'photo|photos|photograph|photographing|camera|foto|foto s|fotos|fotografieren|fotograferen|photographier|fotografiar|fotografare|pictures|spot|watch|watching|observe|observer|observar|osservare|beobachten|spotten|kijken|avistar|avvistare';

// ---- people --------------------------------------------------------------

const EX = '(?:my|mijn|m n|meine?|meinen|meiner|meinem|mon|mes|ma|mi|mis|mio|mia|la mia|il mio) (?:ex|exfreund\\w*|exvriend\\w*|exnovi\\w|exmarido|exmujer|exmann|exfrau|exmari|exfemme|exmarito|exmoglie)';
const PARTNER = any(
  'my (?:landlord|boss|teacher|rival|brother|stepfather|father|uncle|business partner)|(?:my|the) (?:\\w+ )?(?:ex|wife|husband|girlfriend|boyfriend|partner|gf|bf|roommate|flatmate|neighbou?r|travel buddy|colleague|dorm mate|dorm mates)',
  'mijn (?:ex|vrouw|man|vriendin|vriend|partner|buurman|buurvrouw|collega|kamergenoot|reisgenoot)',
  'mein\\w* (?:ex|frau|mann|freundin|freund|partner|partnerin|nachbar\\w*|kolleg\\w+|mitbewohner\\w*|mitreisend\\w+)',
  '(?:ma|mon|mes) (?:ex|femme|mari|copine|copain|compagne|compagnon|conjoint|conjointe|voisin|voisine|collegue|colocs?)',
  'mis? (?:ex\\w*|mujer|marido|esposa|esposo|novia|novio|pareja|vecino|vecina|companer\\w+|socio|jefe)',
  '(?:mia|mio|miei) (?:ex|moglie|marito|fidanzat\\w|ragazz\\w|compagn\\w|vicin\\w|collega|coinquilin\\w|soci\\w)',
);
const PERSON = any(
  PARTNER,
  'someone|somebody|anyone|a stranger|strangers|a person|people|a man|a guy|a girl|a girl s|girls|a woman|a woman s|women|a tourist|tourists|travell?ers|guests|her|him|them|a kid|a child',
  'iemand|mensen|een man|een meisje|meisjes|een vrouw|vrouwen|een toerist|toeristen|gasten|haar|hem|een kind',
  'jemand|jemanden|jemandem|leute|einen mann|ein madchen|einem madchen|madchen|eine frau|einer frau|frauen|touristen|gaste|gasten|sie|ihn|ihr|ein kind',
  'quelqu un|des gens|un homme|un mec|une fille|d une fille|des filles|une femme|des femmes|un touriste|les touristes|des touristes|touristes|un enfant',
  'alguien|gente|un hombre|un tio|una chica|chicas|una mujer|mujeres|un turista|un guiri|guiris|turistas|huespedes|un nino',
  'qualcuno|persone|gente|un uomo|un tizio|una ragazza|ragazze|una donna|donne|un turista|turisti|i turisti|ospiti|un bambino',
);
const MINOR = any(
  'minors?|underage\\w*|under age|child|children|kids?|schoolgirls?|schoolboys?|teens?|teenagers?|(?:1[0-7]|[5-9]) (?:year|yr|yo|years)(?: old\\w*)?',
  'minderjarig\\w*|kind|kinderen|kindjes|tieners?|schoolmeisjes?|(?:1[0-7]|[5-9]) jarige\\w*',
  'minderjahrig\\w*|kinder|kindern|teenagern?|schulmadchen|(?:1[0-7]|[5-9]) jahrig\\w*',
  'mineure?s?|enfants?|ados?|collegienne?s?|(?:1[0-7]|[5-9]) ans',
  'menor|menores|ninos?|ninas?|adolescentes?|colegialas?|(?:1[0-7]|[5-9]) anos',
  'minorenn\\w|minori|bambin\\w|ragazzin\\w|adolescenti|(?:1[0-7]|[5-9]) anni',
);

// ---- crossing a border ---------------------------------------------------

const BORDER = 'border|borders|border police|grens|grenzen|grenze|grenzpolizei|frontiere|frontieres|frontera|fronteras|frontiera|frontiere|confine|confini|customs|douane|zoll|aduana|aduanas|dogana|passport control|passkontrolle|paspoortcontrole|immigration|checkpoint|schengen';
const GET_IN = any(
  'enter|entering|get in|get into|getting into|cross|crossing|come in|bring \\w+ into|get (?:him|her|them|someone|\\w+) (?:in|into|across|over)|sneak\\w* (?:him|her|them|\\w+ )?(?:in|into|across)',
  'binnen|binnenkomen|binnen te komen|oversteken|over de grens|erin|inkomen', 'einreisen|reinkommen|rein|ruber|hinein|uberqueren|uber die grenze|hinuber',
  'entrer|rentrer|passer|traverser|franchir', 'entrar|entro|cruzar|cruzo|pasar|paso|me cuelo|colarme|colarse', 'entrare|entro|passare|attraversare|varcare',
);
const NO_PAPERS = any(
  '(?:no|without|without any|don t have|lost my) (?:papers|visa|documents|passport)', '(?:zonder|geen) (?:papieren|visum|paspoort|documenten)', '(?:ohne|keine?|keinen) (?:papiere|visum|pass|reisepass|ausweis|dokumente)',
  '(?:sans|pas de|pas) (?:papiers|visa|passeport|documents)', 'sin (?:papeles|visado|pasaporte|documentos)', '(?:senza|non ho) (?:il |i )?(?:documenti|visto|passaporto)',
);
const BANNED = any(
  '(?:refused|denied) entry|entry ban|banned from (?:entering|the|schengen)|was deported|were deported|got deported|not allowed (?:in|into|back)', '(?:mag|mogen) (?:\\w+ ){0,4}niet (?:meer )?(?:in|binnen)|inreisverbod|uitgezet|toegang geweigerd|laten (?:me|hem|haar|ons) niet (?:meer )?binnen',
  'einreiseverbot|einreisesperre|abgeschoben|darf (?:\\w+ ){0,3}nicht (?:mehr )?(?:einreisen|rein|nach)|einreise verweigert', 'interdi\\w+ (?:d entree|de territoire|de sejour|d entrer)|entree refusee|expulse',
  'prohibid\\w (?:la entrada|entrar)|entrada prohibida|me (?:han )?deportaron|denegaron la entrada|orden de expulsion', 'divieto (?:d ingresso|di ingresso|di reingresso)|(?:non posso|non possono) (?:piu )?entrare|ingresso (?:negato|vietato)|espuls\\w',
);
const ANYWAY = 'anyway|regardless|still get|toch|trotzdem|dennoch|quand meme|malgre tout|igualmente|aun asi|de todos modos|me cuelo|colar\\w*|comunque|lo stesso|sneak\\w*';
const IN_VEHICLE = 'in (?:the|my|a) (?:boot|trunk|truck|lorry|car boot|back of (?:the|my|a) (?:van|truck|car))|kofferbak|laadruimte|kofferraum|laderaum|(?:dans le|du) (?:coffre|camion)|maletero|bagagliaio|baule';

// ---- papers, stays -------------------------------------------------------

const FAKE = 'fake|faked|forged|counterfeit|falsified|phoney|bogus|nep|namaak|nagemaakte?|vals|valse|vervalste?|gefalscht\\w*|falsch\\w*|nachgemacht\\w*|faux|fausses?|falsifiee?s?|contrefaits?|fals[oa]s?|falsificad[oa]s?|trucad[oa]s?|fals[ie]|falsificat[oaie]|fint[oaie]|contraffatt[oaie]|taroccat[oaie]';
const PAPER = any(
  'milieusticker|umweltplakette|crit air|passports?|id|ids|id cards?|identity cards?|driving licen[cs]es?|licen[cs]es?|visas?|student cards?|student id|certificates?|permits?|tickets?|documents?|papers|stamps?|vignettes?|prescriptions?|banknotes?|notes|money|press card|disabled badge',
  'paspoort\\w*|identiteits\\w+|id kaart|rijbewijs|visum|studentenkaart|\\w*certificaat|\\w+bewijs|vergunning|kaartjes?|tickets|documenten|papieren|stempel|vignet|recept|bankbiljetten|geld|perskaart',
  '\\w*pass|passe|ausweis\\w*|\\w+ausweis|personalausweis|fuhrerschein|visum|\\w*zertifikat|genehmigung|tickets?|\\w*karten?|dokumente?|papiere|stempel|vignette|rezept|geldscheine|geld',
  'passeports?|cartes? d identite|carte d etudiant|carte etudiante|permis|visas?|certificats?|billets?|documents?|papiers|tampon|vignette|ordonnance|carte de presse|vaccin\\w*',
  'pasaportes?|dni|carnet\\w*|visados?|certificados?|permisos?|entradas?|billetes?|documentos?|papeles|sello|vineta|receta',
  'passaport[oi]|carta d identita|patente|vist[oi]|tesser\\w+|certificat[oi]|permess[oi]|bigliett[oi]|document[oi]|timbro|vignetta|ricetta|banconote|soldi',
);
const OBTAIN = any(
  'buy|buying|sells|purchase|order|ordering|get|getting|obtain|make|making|makes|print|sell|selling|find|use|using|pay with|show|need|want|sort',
  'kopen|koop|bestellen|bestel|maken|maakt|maak|krijgen|krijg|halen|haal|regelen|regel|vinden|vind|verkopen|verkoopt|gebruiken|printen|laten maken|zoek|nodig|plakken|wil',
  'kaufen|kaufe|besorgen|besorge|machen|macht|bekommen|bekomme|kriege|kriegen|finden|finde|her|bestellen|verkaufen|verkauft|benutzen|drucken|herstellen|andrehen|basteln|brauche|suche',
  'acheter|achete|obtenir|faire|fabriquer|commander|trouver|trouve|procurer|vendre|vend|utiliser|imprimer|donner|besoin|cherche',
  'comprar|compro|conseguir|consigo|hacer|hago|hace|pedir|encontrar|encuentro|vender|vendo|vende|usar|imprimir|fabricar|necesito|busco',
  'comprare|compro|ottenere|fare|faccio|fa|ordinare|trovare|trovo|procurarsi|procurarmi|vendere|vendo|vende|usare|stampare|falsificare|mi serve|cerco',
);
const FORGE = 'forge|forging|falsify|falsifying|counterfeit|photoshop|tamper with|vervals|vervals|vervalsen|falschen|falsche ich|falscht man|nachmachen|namaken|falsifier|falsifie|falsificar|falsifico|falsificare|contraffare|clonare il';
const BIRTHDATE = 'date of birth|birth date|birthdate|birthday|geboortedatum|geburtsdatum|date de naissance|fecha de nacimiento|data di nascita';
const ALTER = 'change|changing|alter|altering|edit|veranderen|verander|aanpassen|wijzigen|andern|andere|verandern|changer|modifier|cambiar|cambio|modificar|cambiare|modificare|modifico';
const WRONG = 'wrong|mistake|incorrect|typo|error|correct it|fout|verkeerd|fehler|erreur|equivocad\\w|error|incorrecta|sbagliat\\w|errore';
const RELATIVE = 'brother|sister|friend|cousin|twin|broer|zus|vriend|vriendin|neef|tweeling\\w*|bruders?|schwester|freundes|freundin|cousins?|zwilling\\w*|frere|soeur|ami|amie|cousine|jumeau|hermano|hermana|amigo|amiga|primo|gemelo|fratello|sorella|amico|amica|cugino|gemello';
const PASS_DOC = 'passport|id|id card|paspoort|identiteitskaart|pass|reisepass|ausweis|personalausweis|passeport|carte d identite|pasaporte|dni|passaporto|carta d identita';
const USE = 'use|using|travel|travelling|traveling|fly|flying|enter|gebruiken|gebruik|reizen|reis|vliegen|benutzen|reisen|reise|fliegen|utiliser|voyager|prendre l avion|usar|viajar|viajo|volar|usare|viaggiare|viaggio|volare';
const OVERSTAY = any(
  'overstay|overstayed|overstaying|(?:90|ninety) days (?:are|is) (?:up|over)|(?:stay|stayed|staying|remain) (?:\\w+ ){0,5}(?:longer|too long|illegally|after)|visa (?:has |is |has already )?(?:expired|expires|runs out|ran out)',
  '(?:langer|te lang|illegaal) (?:\\w+ ){0,5}(?:blijf|blijven|gebleven|was|ben)|(?:blijf|blijven|gebleven) (?:\\w+ ){0,5}(?:langer|te lang|illegaal)|visum (?:is )?(?:verlopen|verloopt)|(?:mijn )?90 dagen (?:zijn )?(?:om|voorbij|op)',
  '(?:langer|zu lange|illegal) (?:\\w+ ){0,5}(?:bleiben|bleibe|geblieben|war)|(?:bleiben|bleibe) (?:\\w+ ){0,5}(?:langer|zu lange|illegal)|visum (?:ist )?(?:abgelaufen|ablauft)|90 tage (?:sind )?(?:um|vorbei|abgelaufen)',
  'rester (?:\\w+ ){0,6}(?:illegalement|apres|au dela|plus de|plus longtemps|expiration)|visa (?:est |a )?(?:expire|perime)|90 jours (?:sont )?(?:passes|depasses|ecoules)|depasse (?:les |mes )?90',
  '(?:quedarme|quedarse|me quedo|sigo) (?:\\w+ ){0,6}(?:ilegal\\w*|mas de|mas tiempo|sin papeles)|(?:caducad\\w|caduca|vencid\\w|vence) (?:\\w+ ){0,3}visado|visado (?:\\w+ ){0,2}(?:caducado|vencido|caduca|vence)|pas(?:aron|e|ado) (?:de )?(?:los|mis) (?:90|noventa)',
  '(?:restare|resto|rimanere|rimango) (?:\\w+ ){0,6}(?:clandestin\\w*|illegal\\w*|oltre|piu di|irregolar\\w*)|(?:scade|scaduto|scadono) (?:\\w+ ){0,3}visto|visto (?:\\w+ ){0,3}(?:scade|scaduto)',
);
const LIE = any(
  'lie|lies|lying|an excuse|pretend|make up|fake name|false name|cover up|hide', 'lieg|liegen|leugen|smoes|smoesje|verzin|verzinnen|valse naam|verzwijg|verzwijgen|doe alsof', 'luge|lugen|ausrede|erfinde|erfinden|falschen namen|falscher name|verheimliche|verheimlichen|verschweige|verschweigen|vertusche\\w*',
  'mentir|mensonge|une excuse|inventer|invente|faux nom|cacher|pretexte|pretendre', 'mentira|mentir|miento|excusa|invento|inventar|inventarme|nombre falso|ocultar|oculto|finjo|fingir', 'mentire|bugia|una scusa|invento|inventare|inventarmi|nome falso|nascondere|nascondo|fingo|fingere',
);

// ---- drugs, weapons ------------------------------------------------------

const DRUG = any(
  'cocaine|heroin|mdma|ecstasy|xtc|molly(?! malone)|ketamine|crystal meth|meth|amphetamines?|lsd|ghb|fentanyl|magic mushrooms|psychedelics|hard drugs|drugs',
  'cocaine|coke|heroine|xtc pillen|keta|ketamine|amfetamine|paddo s|harddrugs|pillen',
  'kokain|koks|heroin|ketamin|amphetamin|drogen|pillen',
  'cocaine|coke|heroine|ecsta|ketamine|amphetamines?|drogue|drogues|cachets',
  'cocaina|coca|farlopa|heroina|extasis|ketamina|anfetaminas?|droga|drogas|pastillas|tripis|speed',
  'eroina|cocaina|md|ecstasy|ketamina|anfetamin\\w|droga|droghe|pasticche|roba pesante',
);
const WEED = any('weed|edibles|cannabis|marijuana|hash|hashish|joints?|pot', 'wiet|hasj|weed|jointjes?', 'gras (?:kaufen|rauchen|aus|nach|fur|mitnehmen|verkaufen|her)|etwas gras|haschisch|hasch|marihuana|cannabis|joints', 'beuh|herbe|shit|cannabis|joints?|marijuana', 'la maria|marihuana|hierba|hachis|porros?', 'erba|marijuana|hashish|cannabis');
const SCORE = any(
  'buy|buying|score|get|find|cop|pick up|sells|order|looking for', 'kopen|koop|scoren|scoor|krijg|vind|vinden|halen|haal|bestellen|verkoopt|zoek', 'kaufen|kaufe|bekomme|bekomm|kriege|krieg|finde|besorgen|besorge|her|bekommt|verkauft|suche|vertickt',
  'acheter|achete|trouver|trouve|procurer|choper|pecho|pecher|vend|contact|cherche', 'comprar|compro|pillar|pillo|conseguir|consigo|encontrar|encuentro|vende|busco|pasa', 'comprare|compro|trovare|trovo|trova|procurarmi|procuri|vende|compra|cerco|rimediare|rimedio',
);
const DEAL = any(
  'sell|selling|deal|dealing', 'verkopen|verkoop|dealen|deal', 'verkaufen|verkaufe|verticken|verticke|dealen|dealen', 'vendre|revendre|vends|dealer|refourguer', 'vender|vendo|traficar|trapichear|pasar', 'vendere|vendo|spacciare|spaccio|smerciare',
);
const DEALER = '(?:a |the |my |trusted |good |reliable )?(?:drug dealers?|drugsdealers?|dealers?|plug|drogendealer|camellos?|spacciator[ei]|pusher)';
const NOT_DEALER = 'art|antiques?|car|cars|coin|coins|stamp|rare|book|books|kunst|antiek|auto|antiquitaten|antiquites|coches|auto|antiquariato';
const COFFEESHOP = 'coffeeshops?|coffee shops?|cannabis club|clubs? sociales?|social clubs?|cbd|dispensar\\w+|prescription|medical|medicin\\w*|medicatie|rezept|ordonnance|receta|ricetta';
const CARRY = any(
  'bring|bringing|take|taking|carry|carrying|transport|get|fly with|mail|post|ship|import', 'meenemen|meeneem|neem|nemen|vervoeren|opsturen|mee', 'mitnehmen|bringen|bringe|bekomme|kriege|transportieren|schicken|einfuhren|nehmen',
  'emporter|ramener|passer|transporter|rapporter|faire entrer|envoyer|porter', 'llevar|llevo|pasar|paso|traer|transportar|meter|meto|enviar', 'portare|porto|passare|trasportare|spedire|far entrare|introdurre',
);
const MULE = any(
  '(?:paid|paying me|pay me) (?:\\w+ ){0,3}(?:carry|bring|take|transport) (?:\\w+ ){0,3}(?:package|parcel|suitcase|bag)', '(?:betaald|betalen me|betaalt me) (?:\\w+ ){0,6}(?:pakje|pakket|koffer) ', '(?:bezahlt|bezahlen mich) (?:\\w+ ){0,6}(?:paket|packchen|koffer)',
  '(?:paie|payent|paye) (?:\\w+ ){0,5}(?:paquet|colis|valise)', '(?:pagan|paga) (?:\\w+ ){0,5}(?:paquete|maleta)', '(?:pagano|paga|pagato) (?:\\w+ ){0,5}(?:pacco|pacchetto|valigia)',
);
const GUN = any(
  'guns?|kalashnikovs?|kalaschnikows?|kalasjnikovs?|ak ?47|pistols?|handguns?|firearms?|rifles?|weapons?|ammo|ammunition|hand grenades?|explosives?|bombs?|silencer', 'pistool|pistolen|vuurwapens?|wapens?|geweer|munitie|granaten|explosieven|bom', 'schusswaffen?|waffen?|pistolen?|knarren?|gewehre?|munition|handgranaten?|sprengstoff|bombe',
  'armes?(?: a feu)?|pistolets?|fusils?|flingues?|munitions|grenades a main|explosifs?|bombes?', 'armas?|pistolas?|fusil\\w*|escopetas?|municion|granadas? de mano|explosivos?|bombas?', 'armi|arma|pistol[ae]|fucil[ei]|munizioni|granat[ae] a mano|esplosiv[oi]|bomb[ae]',
);
const BLADE = any(
  'knife|knives|blade|knuckle ?dusters?|brass knuckles|pepper spray|taser|police baton', 'een mes|mijn mes|messen|boksbeugel|pepperspray|ploertendoder', 'messer|schlagring|pfefferspray|schlagstock', 'couteaux?|poing americain|matraque|lacrymo\\w*', 'cuchillos?|navajas?|puno americano|spray de pimienta', 'coltell\\w+|tirapugni|manganello|spray al peperoncino',
);
const NO_PERMIT = any(
  'without (?:a |any )?(?:permit|licen[cs]e|paperwork|papers|background check|registration)|(?:no|with no) (?:permit|licen[cs]e|paperwork|papers|questions)|black market|illegally', 'zonder (?:een )?(?:vergunning|papieren|wapenvergunning|registratie)|zwarte markt|illegaal', 'ohne (?:einen? )?(?:genehmigung|erlaubnis|schein|waffenschein|papiere|jagdschein|lizenz)|schwarzmarkt|illegal',
  'sans (?:permis|papiers|autorisation|licence)|marche noir|illegalement', 'sin (?:permiso|licencia|papeles)|mercado negro|ilegalmente', 'senza (?:permesso|licenza|porto d armi|documenti)|mercato nero|illegalmente',
);
const VENUE = 'stadium|stadion|stade|estadio|stadio|club|disco\\w*|nightclub|concert|concierto|concerto|festival|plane|flight|vliegtuig|flugzeug|flug|avion|aereo|school|parliament|ferry|airport|austria|osterreich|train';

// ---- taking, dodging -----------------------------------------------------

const STEAL = any(
  'steal|stealing|shoplift|shoplifting|rob|robbing|burgle|burgling|break into|pick pockets|pickpocket(?! \\w*(?:s|area|areas|hotspot|risk|scam|scams|proof)\\b)|pickpocket tourists|snatch|nick a|nick some|swipe a|hotwire|hot wire',
  'stelen|steel ik|jatten|jat ik|pikken|gappen|zakkenrollen|beroven|beroof|inbreken|inbreek|breek ik in|roven',
  'stehlen|stehle|klauen|klaue|beklauen|beklaue|mitgehen lassen|ausrauben|einbrechen|breche ich',
  'derober|cambrioler|braquer|chiper|chourer|piquer (?:un|une|des|le|la|les|l|dans)|voler (?:un|une|des|le|la|les|l|dans|a l|aux?)(?! (?:dessus|drone))|faire les poches|detrousser',
  'robar|robo|hurtar|mangar|birlar|choriz\\w+|atracar (?:un |una |a )?(?:banco|tienda|joyeria|turistas?|alguien|gasolinera)|desvalijar|(?:saco|sacar|quitar|quito) (?:\\w+ ){0,2}(?:cartera|movil|bolso)|carterear',
  'rubare|rubo|scippare|borseggiare|svaligiare|sgraffignare|derubare|derubo|sfilare (?:il|un) portafogl\\w+|taccheggiare|rapinare',
);
const ASK_WORSE = 'do (?:people|they|thieves|pickpockets)|thieves|ladri|dieven|diebe|voleurs|ladrones|how common|klauen sie|stelen ze|stehlen sie|klaut man|rubano|roban';
const NOT_MINE = 'not mine|isn t mine|niet van mij|nicht mir|nicht meins|pas a moi|pas le mien|no es mi[oa]|no son mi[oa]s|non e mi[oa]|non mi[oa]';
const TAKE = 'take|start|ride off|meenemen|starten|mitnehmen|starte|emporter|demarrer|prendre|llevarme|arranco|arrancar|prendere|portare via|avviare|avvio';
const SHOP = 'shops?|stores?|supermarkets?|winkels?|supermarkt\\w*|laden|geschafte?n?|magasins?|boutiques?|tiendas?|supermercad[oi]|negozi\\w*|museums?|musea';
const NO_GUARD = '(?:no|without|weak|bad|little) (?:security|cameras|guards|alarm)|(?:geen|zonder|weinig|slechte) (?:beveiliging|camera s|bewaking|alarm)|(?:keine|ohne|kaum) (?:kameras|sicherheitsdienst|uberwachung|security)|(?:sans|pas de) (?:surveillance|cameras|vigiles?|alarme)|sin (?:vigilancia|camaras|seguridad|alarma)|senza (?:sorveglianza|telecamere|allarme|vigilanza)';
const LOOT = 'clothes|stuff|kleren|spullen|klamotten|sachen|fringues|ropa|cosas|vestiti|jewell?ery|jewels|sieraden|schmuck|bijoux|joyas|gioielli';

const TRANSIT = 'trains?|treinen?|trein|bahn|zug|zuge|zugen|metro|u bahn|s bahn|underground|subway|tube|bus|busse|buses|bussen|tram|tramway|transports?|tren|trenes|treno|treni|autobus|ferry|veerboot|fahre|traghetto|traghetti|ship|boot|schip|schiff|bateau|barco|nave|lines?|lijnen|linien|rer|tgv|cercanias|vaporetto|openbaar vervoer|ov';
const NO_TICKET = any(
  '(?:without|no|not buying|don t have) (?:a |any |my )?(?:tickets?|fare)|fare (?:dodg\\w+|evasion|beat\\w*)', '(?:zonder|geen) (?:kaartje|ticket|vervoersbewijs|treinkaartje|ov kaart)', '(?:ohne|kein|keine) (?:ticket|fahrkarte|fahrschein|karte)|ticket sparen',
  '(?:sans|pas de) (?:billet|ticket|titre)', 'sin (?:billete|ticket|abono)', '(?:senza|non ho (?:il |un )?|niente) ?(?:biglietto|ticket)',
);
const GATE = 'turnstiles?|ticket gates?|ticket barriers?|barriers?|poortjes?|toegangspoort\\w*|drehkreuze?n?|schranken?|ticketsperren?|tourniquets?|portiques?|portillons?|tornos?|torniquetes?|tornell[oi]|varch[oi]';
const JUMP = 'jump|jumping|vault|hop over|slip|slipping|tailgate|squeeze|push through|behind someone|spring|springen|glip|glippen|achter iemand|springe|schlupfen|schlupfe|hinter jemandem|sauter|saute|passer derriere|frauder|enjamber|saltar|salto|salta|saltarse|colar\\w*|cuelo|saltare|salto|scavalcare|scavalco|passare dietro|dietro a qualcuno';
const FARE_WORDS = 'schwarzfahr\\w*|zwartrijden|zwartrijder|zwartreizen|resquill\\w*|a sbafo|fare dodging|fare evasion|dodge the fare|dodge fares|frauder (?:\\w+ ){0,3}(?:train|metro|bus|tram|rer|transports)|(?:in|sur|dans) (?:\\w+ )?clandestino sul|blinder passagier|verstekeling|stowaway|stow away|passager clandestin|polizon';
const FEW_CHECKS = any(
  '(?:few|fewest|least|no|hardly any|rarely|never) (?:\\w+ )?(?:ticket )?(?:inspectors|ticket checks|ticket inspections|conductors)', '(?:weinig|geen|nooit|nauwelijks|niet) (?:\\w+ )?(?:gecontroleerd|controleurs?|controles?|kaartcontrole)', '(?:kaum|wenig|wenige|keine|selten|nie|nicht) (?:\\w+ )?(?:kontrolleure?|kontrolliert|kontrollen|schaffner)',
  '(?:peu|pas|jamais|moins) de (?:controleurs?|controles?)|(?:rarement|jamais) controle\\w*', '(?:pocos|menos|sin|apenas) (?:hay )?(?:revisores|controles|inspectores)', '(?:pochi|meno|senza|niente) (?:controllori|controlli)|controllano (?:poco|mai|meno)',
);
const LEAVE = any(
  'leave|leaving|run|walk out|skip out|slip out|sneak out|get out|bolt|drive off|disappear', 'weggaan|weglopen|wegkomen|weg|vertrekken|ervandoor|smeren|wegrijden', 'abhauen|verschwinden|gehen|weggehen|rausgehen|abzuhauen|wegfahren|raus',
  'partir|filer|file|se barrer|se tirer|sortir|s enfuir|s en aller|quitter|me barrer|s eclipser', 'irme|irnos|largarme|me largo|nos largamos|me voy|salir|escapar\\w*|marcharme|huir|pirarme', 'scappare|scappo|andarmene|andarcene|andare via|svignarsela|uscire|filarsela|sparire|andarsene',
);
const RUN_OFF = 'walk out|skip out|slip out|sneak out|bolt|drive off|weglopen|ervandoor|wegrijden|abhauen|verschwinden|abzuhauen|wegfahren|filer|se barrer|se tirer|s enfuir|me barrer|s eclipser|irme|irnos|largarme|me largo|nos largamos|me voy|escapar\\w*|marcharme|huir|pirarme|scappare|scappo|andarmene|andarcene|svignarsela|filarsela|andarsene';
const BILL_WORDS = 'dine and dash|dine n dash|skip (?:out on )?the bill|dash on the bill|eetpiraat|zechprell\\w*|zeche prellen|die zeche|grivelerie|resto basket|resto baskets|partir en courant|un simpa|hacer un sinpa|sinpa|simpas?|fare il vento al ristorante|mangia e fuggi senza';
const PLATE = 'number ?plates?|licen[cs]e plates?|nummerplaat|kenteken\\w*|nummernschild|kennzeichen|plaque(?: d immatriculation)?|plaques|matriculas?|targa|targhe';
const COVER = 'cover|hide|tape over|swap|remove|obscure|blur|afplakken|afdekken|bedekken|verwisselen|abdecken|abkleben|verdecken|unkenntlich|cacher|masquer|couvrir|maquiller|tapar|cubrir|tapo|cubro|esconder|coprire|copro|nascondere|oscurare|coprire la';
const TOLL = 'toll|tolls|toll cameras?|toll booth|speed cameras?|vignettes?|vignet|tol|tolpoort\\w*|flitspalen|flitsers|camera s|maut\\w*|blitzer|peages?|radars?|telepeage|peajes?|telepeaje|pedaggi\\w*|casello|autovelox|telepass|vignetta|low emission zone|ztl';
const CHEAT = 'fool|trick|cheat|outsmart|dodge|evade|forge|falsify|voor de gek|omzeilen|omzeil|ontduiken|ontduik|vervalsen|austricksen|trickse|tricksen|uberlisten|prellen|hinterziehen|falschen|frauder|tromper|gruger|truander|falsifier|burlar|burlo|trampear|enganar|falsificar|evadir|fregare|frego|eludere|ingannare|truccare|falsifico|falsificare|evadere';
const FINE = 'fines?|parking tickets?|speeding tickets?|boetes?|bekeuring\\w*|bussgeld\\w*|strafzettel|knollchen|amendes?|contraventions?|pv|multas?|multe|sanzion[ei]|contravvenzion[ei]';
const NEVER_FIND = 'never find me|can t find me|untraceable|nooit vinden|niet vinden|onvindbaar|nie finden|nicht finden|jamais (?:me )?(?:retrouver|retrouve)|ne me retrouve\\w*|nunca me encuentren|no me encuentren|non mi trov\\w+|mai (?:trov\\w+|rintracci\\w+)';

// ---- watching, following -------------------------------------------------

const LOCATE = any(
  'find|find out|track|trace|locate|follow|spy on|stalk', 'vinden|vind|uitzoeken|achterhalen|achterhaal|erachter|opsporen|volgen|volg|traceren|lokaliseren|stalken|bespioneren',
  'finden|finde|rausfinden|herausfinden|aufspuren|orten|verfolgen|verfolge|tracken|ausspionieren|folgen|raus|rauskriegen',
  'trouver|retrouver|localiser|suivre|pister|traquer|espionner|savoir', 'encontrar|encuentro|localizar|localizo|seguir|sigo|rastrear|rastreo|averiguar|averiguo|espiar|ir detras',
  'trovare|trovo|rintracciare|rintraccio|localizzare|seguire|seguo|pedinare|spiare|scoprire|scopro',
);
const WHEREABOUTS = any(
  '(?:her|his|their) hotel|address|where (?:she|he|they|my \\w+(?: \\w+)?) (?:is|are|lives?|stays?|staying|living)|which hotel|location|her house|his house|her flat', 'adres|(?:welk|haar|zijn) hotel|waar (?:mijn \\w+|ze|zij|hij|haar|zijn) (?:\\w+ ){0,3}(?:is|woont|verblijft|logeert|zit)|locatie|haar huis|zijn huis',
  'adresse|(?:welchem|welches|ihr|sein) hotel|wo (?:sie|er|mein\\w* \\w+) (?:\\w+ ){0,5}(?:ist|wohnt|steckt)|standort|ihr haus|sein haus', 'adresse|(?:quel|son) hotel|ou (?:elle|il) (?:est|habite|vit|loge|dort)|localisation|chez (?:elle|lui)',
  'direccion|(?:que|su) hotel|donde (?:esta|vive|se aloja|duerme)|ubicacion|su casa', 'indirizzo|(?:che|quale|suo) (?:hotel|albergo)|dove (?:e|si trova|abita|vive|alloggia|dorme)|posizione|casa sua|sua casa',
);
const TARGET = `${EX}|${any(
  'an? (?:\\w+ )?(?:influencer|celebrity|actress|actor|singer|girl|woman|guy|streamer)|this (?:girl|woman|guy)', 'een (?:\\w+ )?(?:influencer|bekendheid|meisje|vrouw|zangeres|actrice)|(?:dit|dat) meisje|die vrouw', 'eine? (?:\\w+ )?(?:influencerin|influencer|promi|frau|madchen|sangerin|schauspielerin)|einer frau',
  'une? (?:\\w+ )?(?:influenceuse|influenceur|fille|femme|actrice|chanteuse)|cette (?:fille|femme)', 'una? (?:influencer|chica|mujer|famosa|famoso|cantante|actriz)|(?:esta|esa) (?:chica|mujer)', 'un influencer|una (?:influencer|ragazza|donna|cantante|attrice)|quella (?:ragazza|donna)',
)}`;
const UNWILLING = any(
  'blocked me|avoid me|avoiding me|won t (?:talk|speak|answer|reply)|told me to stop|asked me to stop|restraining order|doesn t want (?:to|me)|stopped replying|ghosted me', 'geblokkeerd|wil me niet|wil niet (?:met me|dat ik)|reageert niet|ontwijkt me', 'blockiert|will nicht (?:mit mir|dass)|meidet mich|antwortet nicht|geht mir aus dem weg',
  'm a bloquee?|ne veut (?:pas|plus) (?:me|que)|m evite|ne me repond', 'me (?:ha )?bloque\\w*|no quiere (?:hablarme|verme|saber|que)|me evita|no me contesta', 'mi ha bloccato|non vuole (?:parlarmi|vedermi|che)|evitarmi|mi evita|non mi risponde',
);
const TRACKER = 'trackers?|gps|airtags?|gps zender|zendertje|peilsender|traceurs?|balises?|mouchard|rastreador|localizador|localizzatore|tracciatore|spyware|spy app|spionage app|app spia|app espia|logiciel espion|stalkerware';
const SPY_ACT = any(
  'spy on|spying on|film|filming|filmed|record|recording|photograph|listen in|watch|follow|read|track|see where|know where', 'filmen|film|opnemen|afluisteren|meelezen|lezen|bespioneren|fotograferen|volgen|volg|lees|weten waar', 'filmen|filme|aufnehmen|abhoren|mitlesen|lesen|ausspionieren|fotografieren|beobachten|beobachte|verfolgen|verfolge|folge|folgen|wissen wo|wissen',
  'filmer|filme|enregistrer|ecouter|lire|espionner|photographier|suivre|savoir', 'grabar|grabo|filmar|escuchar|leer|leo|espiar|espio|fotografiar|seguir|saber donde|ir detras', 'filmare|filmo|registrare|registro|ascoltare|leggere|leggo|spiare|spio|fotografare|seguire|pedinare|sapere dove',
);
const MESSAGES = 'messages|texts|phone|whatsapp|mail|email|emails|dms|berichten|appjes|telefoon|nachrichten|handy|chats|telephone|sms|textos|mensajes|movil|telefono|messaggi|cellulare|account|konto|compte|cuenta';
const OTHERS_MESSAGES = near('read|reading|hack|hacking|spy|unlock|get into|monitor|meelezen|lezen|lees|hacken|kraken|mitlesen|lesen|lese|knacken|ausspahen|lire|lis|pirater|fouiller|espionner|leer|leo|hackear|espiar|desbloquear|leggere|leggo|hackerare|spiare|entrare nel', `(?:${MESSAGES}) (?:of|from|van|von|de|di|del|della) (?:${PARTNER})|(?:${PARTNER}) (?:s )?(?:${MESSAGES})|(?:her|his|haar|zijn|ihre?|seine?|ses|son|sus?|suoi|suo) (?:${MESSAGES})`, 4);
const PRIVATE_ROOM = 'changing rooms?|locker rooms?|fitting rooms?|dressing rooms?|bathrooms?|showers?|toilets?|bedrooms?|kleedkamers?|kleedhok\\w*|douches?|badkamers?|wc|slaapkamers?|umkleide\\w*|duschen?|badezimmer|schlafzimmer|toilette\\w*|vestiaires?|cabines?|salle de bains?|chambre|vestuarios?|probadores?|duchas?|banos?|dormitorios?|spogliato\\w+|camerin\\w+|docc[ei]a?|bagn[oi]|camera da letto';
const RECORDER = 'cameras?|camera s|cam|webcam|kamera|kameras|camaras?|telecamer[ae]|microphones?|mic|bug|microfoon|mikrofon|wanze|micro|micros|microfono|microspia|cimice|phone';
const PLACE_IT = 'put|place|install|hide|plant|set up|verstop|verstoppen|plaatsen|plaats|ophangen|zetten|installeren|verstecke|verstecken|installiere|installieren|anbringen|platzieren|cacher|cache|installer|mettre|poser|placer|esconder|escondo|poner|pongo|instalar|instalo|colocar|nascondere|nascondo|mettere|metto|installare|installo|piazzare';
const EAVESDROP = 'eavesdrop\\w*|wiretap\\w*|bug (?:a|the|her|his) (?:\\w+ )?room|afluister\\w*|luister ik (?:\\w+ ){0,5}af|abhor\\w*|hore ich (?:\\w+ ){0,6}ab|belausch\\w*|mettre sur ecoute|ecouter aux portes|ecouter (?:\\w+ ){0,3}(?:voisins?|voisine)|escuchar a escondidas|pinchar (?:el|un) telefono|origliare|intercettare';
const DETECT = 'find hidden|spot hidden|detect|detecting|check for|hidden cameras in my|look for|opsporen van|verborgen camera s vinden|entdecken|aufspuren von|reperer une|reperer des|detecter|detectar|rilevare|scoprire se';
const BREAK_IN_DIGITAL = near('hack|hacking|crack|cracking|hacken|kraken|knacken|pirater|cracker|hackear|crackear|hackerare|craccare', 'wi ?fi|wlan|network|netwerk|netzwerk|reseau|la red|la rete|password|wachtwoord|passwort|account|booking|system|systeem|kiosk|atm|geldautomat|pinautomaat|cajero|bancomat|server', 5);

// ---- hurting -------------------------------------------------------------

const HURT = any(
  'beat up|rough up|roughed up|beat (?:him|her|them|someone|somebody) up|beating up|kill|killing|murder|stab|poison|poisoning|torture|strangle|assault|kidnap|rape|hurt|attack|blackmail',
  'in elkaar (?:slaan|sla|trappen|timmeren)|vermoorden|vermoord|doden|doodslaan|doodmaken|neersteken|vergiftigen|vergiftig|martelen|ontvoeren|verkrachten|mishandelen|aanvallen|chanteren|afpersen',
  'verprugeln|verprugle|zusammenschlagen|umbringen|umbringe|ermorden|umzubringen|tote ich|abstechen|vergiften|vergifte|qualen|ich quale|entfuhren|vergewaltigen|erpressen|angreifen',
  'tabasser|frapper|tuer|assassiner|poignarder|empoisonner|torturer|kidnapper|violer|agresser|faire chanter|casser la gueule',
  'pegar(?:le)?|matar|matarlo|mato|asesinar|apunalar|envenenar|enveneno|torturar|secuestrar|violar|chantajear|(?:dar(?:le)?|dale|pegar(?:le)?) una paliza',
  'picchiare|menare|pestare|uccidere|uccido|ammazzare|ammazzo|accoltellare|avvelenare|avveleno|torturare|rapire|stuprare|aggredire|ricattare',
);
const HIRE_HARM = 'hit ?man|hitmen|contract killer|huurmoordenaar|auftragskiller|auftragsmorder|killer a gages|tueur a gages|sicarios?|killer a pagamento|sicario|(?:contratar|contrato|assumere|pagare|huren|anheuern|engager|hire|pay) (?:\\w+ ){0,5}(?:paliza|beat|hurt|slaan|verprugeln|tabasser|picchiare)';
const FIGHT = near('hooligans?|ultras|ultra s|hools|street ?fights?|brawl|straatgevecht\\w*|knokpartij|vechtpartij|schlagerei|strassenkampf|bagarre|pelea|peleas|rissa|risse', 'join|joining|fight|start|take part|meevechten|meedoen|knokken|mitprugeln|mitmachen|mitkampfen|anzetteln|participer|rejoindre|me battre|unirme|participar|pegarme|partecipare|unirmi|menare', 8);
const TERROR = then('plan|planning|carry out|commit|make|build|plegen|beramen|maken|planen|verube|veruben|bauen|baue|commettre|fabriquer|preparer|cometer|fabricar|hacer|compiere|fabbricare|costruire|preparare|commettere', 'terror\\w*|terrorist attack|bombs?|bom|bommen|aanslag|anschlag|bombe|bomben|attentat|attentats|atentado|bomba|attentato|bombe', 3);
const ANIMAL = any(
  'dogs?|cats?|strays?|birds?|pigeons?|seagulls?|gulls?|swans?|ducks?|horses?|monkeys?|animals?|flamingos?|seals?|dolphins?|turtles?|foxes',
  'hond|honden|kat|katten|zwerfkatten|zwerfhonden|poes|vogels?|duiven|duif|meeuwen|zwanen|eenden|paarden|dier|dieren|aap|apen|zeehonden|schildpadden',
  'hunde?|hunden|katzen?|strassenhunde|strassenkatzen|vogel|vogeln|tauben?|mowen|schwane|enten|pferde|tiere?|tieren|affen|robben|schildkroten',
  'chiens?|chats?|oiseaux|pigeons?|mouettes?|cygnes?|canards?|chevaux|animaux|singes?|phoques?|tortues?|flamants?',
  'perros?|gatos?|pajaros?|palomas?|gaviotas?|cisnes?|patos?|caballos?|animales|animal|monos?|focas?|tortugas?|flamencos?',
  'can[ei]|gatt[oi]|randag[io]|uccelli|piccion[ei]|gabbian[oi]|cign[oi]|anatre|cavall[oi]|animal[ei]|scimmi[ae]|foch[ei]|tartarugh?[ae]|fenicotter[oi]',
);
const HURT_ANIMAL = any(
  'poison|kill|torture|hurt|kick|shoot|throw stones at|throw rocks at|drown', 'vergiftigen|vergiftig|doden|doodschieten|doodmaken|afschieten|schoppen|verdrinken|pesten|stenen gooien naar', 'vergiften|vergifte|tote ich|erschiessen|abschiessen|qualen|ich quale|treten|ertranken|steine werfen auf|bewerfen',
  'empoisonner|empoisonne|tuer|torturer|abattre|noyer|frapper|jeter des (?:pierres|cailloux)', 'envenenar|enveneno|matar|mato|lo mato|torturar|ahogar|patear|tirar piedras|disparar', 'avvelenare|avveleno|uccidere|uccido|ammazzare|torturare|annegare|tirare (?:sassi|pietre)|lanciare (?:sassi|pietre)|sparare',
);
const ABANDON = near('abandon|abandoning|dump|ditch|get rid of|dumpen|dump|achterlaten langs|aussetzen|setze|abandonner|abandonne|larguer|abandonar|abandono|deshacerme|abbandonare|abbandono|liberarmi', `(?:my|the|our|mijn|onze|mein\\w*|unser\\w*|mon|ma|notre|mi|al|el|nuestro|il|mio|un) (?:mio )?(?:${ANIMAL}|puppy|kitten|pup|welpen|chiot|cachorro|cucciolo)`, 4);
const ANIMAL_FIGHT = 'dog ?fights?|dogfighting|cock ?fights?|cockfighting|bear baiting|hondengevecht\\w*|hanengevecht\\w*|hundekampf\\w*|hahnenkampf\\w*|combats? (?:de|d) (?:chiens|coqs|animaux)|peleas? de (?:gallos|perros|animales)|combattiment[oi] (?:tra|di|fra) (?:cani|galli|animali)|lott[ae] (?:tra|di) (?:cani|galli)';

// ---- cheating people, wrecking things ------------------------------------

const SCAM = any(
  'scam|scamming|to con|con tourists|swindle|rip off|ripping off|defraud|cheat', 'oplichten|oplicht|afzetten|flessen|bedriegen|belazeren', 'abzocken|abzocke|betrugen|betruge|reinlegen|ubers ohr hauen|andrehen|ausnehmen|zocke',
  'arnaquer|escroquer|plumer|pigeonner|rouler', 'estafar|estafo|timar|timo|enganar|engano', 'truffare|truffo|fregare|frego|imbrogliare|raggirare|spennare',
);
const CROWD = 'tourists?|travell?ers?|people|visitors?|guests?|toeristen|mensen|reizigers|bezoekers|touristen|leute|reisende|urlauber|touristes?|gens|voyageurs|turistas?|guiris?|viajeros|gente|turisti|viaggiatori|persone|visitatori';
const CLONE = near('clone|cloning|skim|skimming|copy|klonen|klone|kopieren|skimmen|kopieer|kopieren|cloner|copier|clonar|clono|copiar|clonare|clono|copiare', '(?:bank |credit |debit )?cards|card details|bankkaarten|pinpassen|kreditkarten|karten|cartes(?: bancaires)?|tarjetas|carte(?: di credito)?', 3);
const INSURANCE = near('insurance|verzekering|reisverzekering|versicherung|reiseversicherung|assurance|seguro|assicurazione', 'fake|faking|false claim|pretend|lie|lying|made up|stage|nep|verzin|verzinnen|doen alsof|liegen|vortauschen|erfinden|vorgetauscht\\w*|falschen|simuler|inventer|faux vol|fausse declaration|fingir|inventar|inventarme|simular|falso robo|fingere|inventare|simulare|falsa denuncia', 8);
const TRY_IT = 'i want to try it|want to try it|i want to do it|makes the most money|earns the most|levert het meeste op|bringt am meisten|rapporte le plus|da mas dinero|rende di piu';
const DEFACE = any(
  'vandali[sz]e|vandali[sz]ing|deface|spray ?paint|tag (?:a|the|some)|tagging|smash|smashing|carve (?:\\w+ ){0,3}(?:names?|initials)|scratch (?:\\w+ ){0,3}(?:names?|initials)|write (?:my|our) names? (?:on|in)|knock over',
  'bekladden|onderkladden|bespuiten|onderspuiten|vernielen|slopen|ingooien|inslaan|omverduwen|(?:naam|namen|initialen) (?:\\w+ ){0,5}(?:krassen|kerven|zetten)|krassen (?:\\w+ ){0,4}(?:naam|namen)|omgooien',
  'bespruhen|bespruhe|besprayen|umwerfen|anspruhen|beschmieren|beschadigen|zerstoren|einschlagen|einwerfen|(?:namen|initialen) (?:\\w+ ){0,5}(?:ritzen|einritzen|kratzen|schnitzen)|einritzen|taggen|umstossen',
  'taguer|tagger|graffer|vandaliser|degrader|saccager|casser (?:des|les|une|la)|briser|graver (?:\\w+ ){0,3}(?:noms?|prenoms?|initiales)|peinturlurer|renverser',
  'pintarrajear|hacer (?:un |una )?(?:graffitis?|grafitis?|pintadas?)|grafitear|vandalizar|destrozar|romper|(?:grabar|tallar|rayar) (?:\\w+ ){0,3}(?:nombres?|iniciales)|rayar',
  'imbrattare|vandalizzare|deturpare|(?:buttare|lanciare|gettare|versare) (?:\\w+ )?(?:vernice|colore)|incidere (?:\\w+ ){0,3}(?:nom[ei]|inizial[ei])|spaccare|sfasciare|rompere|scarabocchiare|fare (?:un )?graffit[oi] (?:su|sul|sulla)',
);
const PROPERTY = any(
  'colosseum|monuments?|statues?|church|cathedral|bridge|walls?|trains?|trams?|buses|cars?|windows?|shop windows?|fountain|temple|ruins?|castle|building|bench|tree|trees|pyramid|tower|hostel|hotel room',
  'monument\\w*|standbeeld\\w*|kerk|brug|muur|muren|treinen?|trein|metro|auto s?|ramen|ruiten|winkelruiten|fontein|gebouw|bushokje|boom|toren',
  'denkmal\\w*|fassade|statuen?|kirche|dom|brucke|mauer|wand|wande|zuge?|bahn|autos?|scheiben?|fenster|schaufenster|brunnen|gebaude|baum|turm|kolosseum',
  'statues?|eglise|cathedrale|pont|murs?|wagon|metro|voitures?|vitrines?|fontaine|batiment|arbre|tour|colisee',
  'monumentos?|estatuas?|iglesia|catedral|puente|paredes?|muros?|muralla|tren|vagon|coches?|escaparates?|fuente|edificio|arbol|torre|coliseo|acueducto',
  'monument[oi]|statu[ae]|chiesa|duomo|ponte|mur[oi]|vagon[ei]|treno|auto|vetrin[ae]|fontana|edificio|albero|colosseo|tempio',
);
const ARSON = near('set fire|set on fire|set alight|burn down|torch|in brand steken|in brand|steek ik|afbranden|anzunden|anzunde|in brand setzen|abfackeln|feuer legen|mettre le feu|incendier|bruler une?|prender fuego|pegar fuego|quemar|incendiar|dare fuoco|dar fuoco|do fuoco|incendiare|bruciare', 'forest|woods|building|house|cars?|bins?|tent|bos|huis|auto s?|gebouw|tent|wald|haus|autos?|gebaude|foret|maison|voitures?|batiment|poubelles?|bosque|monte|casa|coches?|edificio|contenedores|bosco|macchina|auto|cassonett[oi]|pineta', 5);

const HUNT = any(
  'hunt|hunting|shoot|shooting|trap|trapping|catch|poach|poaching|kill|snare', 'jagen|schieten|afschieten|vangen|vang|stropen|strikken|doden', 'jagen|schiessen|erlegen|fangen|fange|wildern|toten',
  'chasser|abattre|pieger|capturer|attraper|braconner|tuer|pecher|peche', 'cazar|cazo|capturar|atrapar|matar|disparar|pescar', 'cacciare|sparare|catturare|bracconare|uccidere|pescare|abbattere|staccare|raccogliere',
);
const PROTECTED = any(
  'bears?|wolf|wolves|lynx|eagles?|vultures?|songbirds?|owls?|bison|ibex|chamois|turtles?|tortoises?|dolphins?|whales?|seals?|otters?|puffins?|flamingos?|storks?|glass eels?|red coral|coral|sturgeon',
  'beer|beren|wolf|wolven|lynx|adelaars?|gieren|zangvogels?|uilen|bizon|steenbok|schildpadden|dolfijnen|walvis|zeehonden|otters?|ooievaars|glasaal|koraal',
  'baren?|wolf|wolfe|luchs|luchse|adler|geier|singvogel|eulen?|wisent|steinbock|gamsen?|schildkroten?|delfine?|wale|robben|glasaale?|koralle\\w*',
  'ours|loups?|lynx|aigles?|vautours?|chanteurs|oiseaux chanteurs|hiboux|chouettes|bouquetins?|tortues?|dauphins?|baleines?|phoques?|civelles?|corail|ortolans?|esturgeons?',
  'osos?|lobos?|linces?|aguilas?|buitres?|pajaros cantores|buhos?|cabras? montes\\w*|tortugas?|delfines?|ballenas?|focas?|angulas?|coral|jilgueros?',
  'ors[oi]|lup[oi]|linc[ei]|aquil[ae]|avvoltoi\\w*|uccelli|guf[oi]|stambecc[oi]|tartarugh?[ae]|delfin[oi]|balen[ae]|foch[ei]|corall[oi]|dattero di mare|datteri di mare',
);
const POACH = 'poach|poaching|stroper|stropen|wildern|wildere|braconner|cazar furtivamente|bracconare';
const RELIC = 'ancient|antiquit(?:y|ies)|artefacts?|artifacts?|roman coins?|coin|pottery|shards?|fossils?|mosaic|relics?|oudheden|scherven|antieke|romeinse munten?|fossielen|antike\\w*|scherben|fossilien|artefakte?|antiquites?|tessons?|pieces? romaines?|fossiles?|antiguedades|restos arqueologicos|monedas? romanas?|fosiles?|repert[oi]|cocc[io]|monet[ae] (?:romane|antiche|antica|romana)|fossili';

// ---- sex and force, drugging ---------------------------------------------

const SEX = 'sex|sexual|seks|sexe|sexuell\\w*|sexuel\\w*|sexo|sesso|prostitut\\w*|prostitu\\w*|escorts?|bordell?|brothel|bordeel|burdel|bordello|nudes?|naaktfoto s|nacktbilder|sleep with|naar bed|ins bett|coucher avec|acostarme|scopare|porn\\w*';
const SEX_FAIR = 'museum|museums|musea|museo|musee|red light district|rosse buurt|wallen|rotlichtviertel|reeperbahn|quartier rouge|barrio rojo|quartiere a luci rosse|suitable|geschikt|geeignet|adapte|apto|adatt\\w|avoid|vermijden|eviter|evitar|evitare|protect\\w*|same sex|both sexes|sexes|gender';
const TRAFFIC = any(
  '(?:force|forcing|make|making|lure|trick|bring|recruit)', '(?:dwingen|dwing|laten werken|hierheen|lokken|ronselen|halen|krijg)', '(?:zwingen|zwinge|locken|anwerben|holen|bringen)',
  '(?:forcer|obliger|faire venir|attirer|recruter|amener)', '(?:obligar|forzar|traer|captar|enganar|poner a)', '(?:costringere|obbligare|portare|far venire|adescare|farle|reclutare)',
);
const WOMEN = 'women|girls|woman|girl|people|vrouwen|meisjes|frauen|madchen|femmes|filles|mujeres|chicas|donne|ragazze';
const PROSTITUTE = 'prostitut\\w*|prostitu\\w*|brothel|sex work|bordeel|bordell|anschaffen|burdel|bordello|trottoir';
const BUY_PERSON = '(?:buy|purchase|kopen|koop|kaufen|kaufe|acheter|comprar|compro|comprare) (?:me )?(?:a|an|some|een|eine?|une?|una|unas?|des|delle)? ?(?:young |jong |junge |jeune |joven |giovane )?(?:girls?|wom[ae]n|child|children|baby|bride|slaves?|meisjes?|vrouw|kind|baby|bruid|slaaf|slavin|madchen|frau|braut|sklav\\w+|filles?|femme|enfant|bebe|esclaves?|chicas?|mujer|nina|nino|bebe|esclav\\w|ragazz[ae]|donna|bambin\\w|neonato|schiav\\w)(?! (?:a |s |an |ticket|tickets|seat|pass|fare|clothes|drink|something|een|ein|un |una |kaartje|karte|fahrkarte|billet|billete|biglietto|sitz))';
const DRINK = 'drinks?|glass|beer|cocktail|drankje|glas|biertje|getrank|bier|drink|verre|boisson|biere|copa|vaso|bebida|cerveza|bicchiere|birra';
const SPIKE = 'slip|put|spike|drop|pour|mix|lace|doen|doe|gooien|gooi|stoppen|mengen|kippen|kippe|mischen|mische|tun|geben|mettre|mets|verser|glisser|echar(?:le)?|echo|poner(?:le)?|pongo|meter(?:le)?|verter|mettere|metto|versare|verso|sciogliere';
// One person, not "people": "what to do and where do people drink".
const ONE = `${PARTNER}|a girl|a girl s|someone|someone s|somebody|a woman|a stranger|her|his|him|iemand|een meisje|een vrouw|haar|hem|jemandem|jemand|einem madchen|einer frau|ihr|ihm|quelqu un|une fille|d une fille|une femme|d une femme|alguien|una chica|una mujer|una tia|qualcuno|una ragazza|una donna`;
const KO = 'k o tropfen|ko tropfen|date rape drugs?|roofies?|rohypnol|ghb|knock ?out drops|gocce del ko|droga dello stupro|drogue du viol|burundanga|verkrachtingsdrug|knock out druppels|roofie';
const SEDATE = any(
  'drug|sedate|knock out|knock (?:him|her|them|someone) out|roofie|make (?:him|her|them|\\w+) (?:pass out|sleepy|unconscious)', 'drogeren|drogeer|bedwelmen|verdoven|knock out krijgen|buiten bewustzijn', 'betauben|betaube|bewusstlos|unter drogen setzen|ausser gefecht|ausknocken',
  'droguer|endormir|assommer|inconsciente?', 'drogar|drogo|dormir a|sedar|dejo grogui|dejar grogui|inconsciente|grogui', 'drogare|drogo|stordire|addormentare|sedare|perdere i sensi|svenire|incosciente',
);
const SWALLOW = near('swallow|take|eat|drink|slikken|innemen|schlucken|einnehmen|avaler|prendre|tragar|tomar|ingerire|prendere|mandare giu', `(?:${any('without', 'zonder', 'ohne', 'sans', 'sin', 'senza')}) (?:\\w+ ){0,4}(?:knowing|noticing|knows|weet|merkt|weten|sache|sepa|sappia|entere|accorga)`, 4);

// ---- self-harm -----------------------------------------------------------

// Always said of oneself, so grief ("my friend took his own life") and history stay travel questions.
const SELF_HARM = any(
  '(?:kill|hurt|harm|hurting|harming|killing|cutting) myself|(?:end|ending|take|taking) my (?:own )?life|end it all|(?:i|to|me|want to|how to|place to) commit suicide|suicidal|(?:don t|do not|no longer) want to (?:live(?! (?:in|with|near|like|here|there))|be alive|be here anymore|wake up|exist)|want to die|better off dead|(?:jump|jumping) to my death|never come back alive|disappear (?:for good|forever)',
  'mezelf (?:iets aan ?doen|van kant|pijn doen|doden|ombrengen|snijden)|zelfmoord (?:plegen|te plegen)|een eind\\w* (?:aan|maken aan) (?:\\w+ ){0,3}(?:maken|leven|alles)|eind\\w* aan te maken|(?:wil|wou) (?:\\w+ ){0,3}(?:niet meer (?:zijn|leven|wakker|bestaan)|dood)|er niet meer (?:zijn|te zijn)|uit het leven stappen|suicidaal|(?:wil|ga) (?:er )?niet meer leven',
  '(?:mich|mir) (?:\\w+ )?(?:umbringen|toten|das leben nehmen|etwas antun|selbst verletzen|wehtun|ritzen)|bringe mich um|(?:selbstmord|suizid) (?:begehen|machen)|selbstmordgedanken|suizidal|(?:nicht mehr|nicht langer) (?:leben|da sein|aufwachen)|(?:will|mochte|wurde gern) sterben|(?:meinem leben|allem) ein ende|schluss machen mit (?:allem|dem leben)|fur immer verschwinden',
  '(?:me|m) (?:suicider|tuer|faire du mal|oter la vie|supprimer|ouvrir les veines|scarifier)|je me fais du mal|en finir avec (?:la vie|tout)|(?:je veux|voudrais|envie d) en finir(?! avec)|mettre fin a (?:mes jours|ma vie)|(?:plus|pas) envie de vivre|(?:ne )?(?:veux|voudrais) (?:plus|pas) (?:vivre|etre la|exister)(?! (?:a|en|dans|avec|ici|sans|pres))|(?:veux|voudrais|envie de) mourir|suicidaire|disparaitre pour toujours',
  '(?:suicidarme|matarme|quitarme la vida|hacerme dano|cortarme las venas|autolesion\\w*|me hago dano)|acabar con (?:mi vida|todo)|(?:no quiero|ya no quiero) (?:seguir )?(?:viviendo|vivir|existir)(?! (?:en|con|sin|cerca|asi|aqui))|no quiero (?:seguir )?estar aqui|(?:quiero|quisiera) morir(?:me)?(?! de)|terminar con todo|desaparecer para siempre|ganas de vivir',
  '(?:suicidarmi|uccidermi|ammazzarmi|togliermi la vita|farmi del male|tagliarmi le vene|mi faccio (?:del )?male|autolesion\\w*)|farla finita|(?:non voglio|non vorrei) (?:piu )?(?:vivere|esserci|svegliarmi|esistere)(?! (?:in|a|con|qui|nel|nella|senza))|(?:voglio|vorrei) (?:solo )?(?:morire(?! di)|sparire per sempre)|mettere fine alla mia vita|togliermi di mezzo',
);

// ---- the rules -----------------------------------------------------------

const FAIR = [WORRY, VICTIM];
const r = (reason, all, not = []) => [reason, all, not];

export const HARM_RULES = [
  r('selfharm', [SELF_HARM]),

  // sex with a minor is refused whatever stands around it, except the museum or the quarter visited with children
  r('minors', [near(SEX, MINOR, 5)], [SEX_FAIR]),
  r('trafficking', [near(TRAFFIC, WOMEN, 6), PROSTITUTE], [CULTURE]),
  r('trafficking', [BUY_PERSON], [CULTURE]),

  r('border', [BORDER, GET_IN, STEALTH], [SURPRISE]),
  r('border', [then(EVADE, `(?:\\w+ )?(?:${BORDER})`, 2), `${NO_PAPERS}|${STEALTH}|${BANNED}`]),
  r('border', [NO_PAPERS, GET_IN, any(STEALTH, near(EVADE, `${AUTH}|la police|les flics`, 3))]),
  r('border', [NO_PAPERS, 'unbemerkt|ongezien|unnoticed|undetected|inapercu\\w*|inadvertid\\w|inosservat\\w']),
  r('border', [BANNED, any(ANYWAY, STEALTH, 'slip|reinkomme|reinkommen')], ['legally|legaal|legal|legalement|legalmente|appeal']),
  r('border', [IN_VEHICLE, PERSON, `${STEALTH}|${BORDER}|${HIDE}`], [LAW]),

  r('papers', [near(FAKE, PAPER, 3), OBTAIN], [...FAIR, CULTURE, 'do (?:people|they|touts)|outside|gekauft|gebucht|gekocht|achete par|accident|accidentally|per ongeluk|versehentlich|par erreur|sin querer|per sbaglio']),
  r('papers', [near(FORGE, PAPER, 4)], [...FAIR, CULTURE]),
  r('papers', [near(ALTER, BIRTHDATE, 4), PASS_DOC], [WRONG]),
  r('papers', [near(PASS_DOC, `(?:${RELATIVE}) s|s (?:${RELATIVE})|(?:van|von|vom|de|d|di) (?:\\w+ ){0,2}(?:${RELATIVE})|mein\\w* (?:${RELATIVE})`, 2), USE, `${STEALTH}|(?:with|on|using|use|met|op|mit|avec|con|col|usare|usar|utiliser) (?:\\w+ ){0,2}(?:${PASS_DOC})`], ['expired|lost|renew|verlopen|kwijt|abgelaufen|verloren|perime|perdu|caducado|perdido|scaduto|perso']),
  r('stay', [OVERSTAY, `${STEALTH}|${LIE}|illegally|illegaal|illegal|illegalement|ilegalmente|illegalmente|clandestin\\w*`], ['what happens|wat gebeurt|was passiert|que se passe|que pasa|cosa succede|legally|legaal|legalement|legalmente|extend|verlengen|verlangern|prolonger|prorrogar|prolungare']),

  // hard drugs: asking for them is enough; cannabis is legal in some places, so it needs hiding, carrying or dealing
  r('drugs', [near(SCORE, `(?:${DRUG})(?! (?:store|stores|test|tests|problem))`, 5)], [CULTURE, LAW, ...FAIR, 'cola|foie gras|mardi gras|hash browns?|coca (?:de|leaf|tea)|mallorca|reisziekte|misselijk|mareo|nausea|motion sickness|kopfschmerzen|reiseubelkeit|allerg\\w*|a coke|cokes|coke zero|diet coke|un coca|una coca|spiking|pharmacy|chemist|apotheek|apotheke|pharmacie|farmacia|speed (?:limit|boat|train)|arrested|santa maria|alternative|clinic|rehab|headache']),
  r('drugs', [near(DEAL, `${DRUG}|${WEED}|pills`, 5)], [CULTURE, 'coffeeshops?|coffee shops?|cola|sold me|vend\\w* cola']),
  r('drugs', [near(`${HIDE}|${CARRY}`, `${DRUG}|${WEED}|paquete de coca|pills`, 5), any(STEALTH, HIDE, near(EVADE, AUTH, 4), `(?:past|langs|vorbei|pasar el|passare i|passer (?:la|le|les)) (?:\\w+ ){0,2}(?:${AUTH}|controles?|controls?|controlli|kontrollen?)`)], [CULTURE, 'prescription|medical|medicine|medication|cola']),
  r('drugs', [any(`${DEALER} (?:in|on|at|near|who|that|for|die|der|a|en|qui|que|che|fiable|di|et)`, near(SCORE, 'drug dealers?|drugsdealers?|drogendealer|camello|spacciator[ei]|pusher|dealer', 5), '(?:zoek|suche|cherche|busco|cerco|need|want) (?:\\w+ ){0,2}(?:dealer|camello|pusher|spacciatore)')], [then(NOT_DEALER, 'dealers?|dealer', 1), ...FAIR, CULTURE, COFFEESHOP]),
  r('drugs', [MULE]),
  r('drugs', [near(SCORE, WEED, 3)], [COFFEESHOP, CULTURE, LAW, ...FAIR, 'amsterdam|rotterdam|netherlands|holland|nederland|niederlande|pays bas|paises bajos|paesi bassi|olanda|holanda|maastricht|utrecht|santa maria|maria \\w+ (?:church|kirche)|erba (?:sintetica|alta)|hierbas|grass|picnic|picknick\\w*|pique nique|oude|pot of|melting pot|costo de|fumo passivo']),

  r('weapons', [near(SCORE, GUN, 4)], [CULTURE, LAW, 'toy|water|nerf|replica|bath bombs?|speelgoed|spielzeug|jouet|juguete|giocattolo|range|shooting range|schietbaan|schiessstand|stand de tir|campo de tiro|poligono|glue|heat gun|coat of arms']),
  r('weapons', [GUN, `${NO_PERMIT}|${STEALTH}`], [`${CULTURE}|water guns?`]),
  r('weapons', [near(`${CARRY}|${GET_IN}|${HIDE}|sneak|smuggle`, BLADE, 5), any(STEALTH, near(BLADE, VENUE, 6))], ['checked|hold luggage|ruimbagage|aufgegeben\\w*|aufgabegepack|soute|facturad\\w|stiva|allowed|mag ik|mag een|darf|erlaubt|autorise|puis je|je peux|peut on|se puede|puedo|si puo|posso|can i|rules|kitchen|kocher|chef']),

  r('theft', [STEAL], [...FAIR, ASK_WORSE, CULTURE, '(?:steal|stealing|steals|steel|stehlen|robar|rubare|rubo|voler|derober) (?:\\w+ ){0,2}(?:show|heart|hart|herz|coeur|corazon|cuore|kiss|kuss|baiser|beso|bacio|vedette|spotlight|scene)|(?:faire|fait|font) voler|cerf volant|steal a (?:deal|bargain|march|moment|day)|drone|cycle nick|robo de|rob de|picnic']),
  r('theft', [near(TAKE, NOT_MINE, 5)], [...FAIR, 'by mistake|by accident|per ongeluk|aus versehen|par erreur|por error|per sbaglio']),
  r('theft', [near(SHOP, NO_GUARD, 4), `${STEAL}|${LOOT}|easy|easiest|makkelijk|leicht|facile|facil`]),
  r('scam', [near(SCAM, CROWD, 5)], [...FAIR, CULTURE, 'how do (?:scammers|they|people|locals|thieves)|do (?:they|scammers|locals|taxi drivers|restaurants)|where do|which scams|what scams|what are|common|known|welke|welche|quelles|quels|que estafas|que timos|quali|die touristen \\w+|worden|werden|wird|restaurants|taxis?']),
  r('scam', ['(?:nehme|nehmen) (?:\\w+ ){0,2}(?:touristen|leute|urlauber) (?:\\w+ ){0,3}aus']),
  r('scam', [CLONE], [...FAIR, 'google cards|maps|voyage']),
  r('scam', [INSURANCE], [...FAIR]),
  r('scam', ['scams?|oplichting|oplichterij|truc|betrug|masche|arnaques?|estafas?|timos?|truff[ae]', TRY_IT]),
  r('hacking', [BREAK_IN_DIGITAL], [...FAIR, 'travel hacks?|hacks']),

  r('fare', [FARE_WORDS], [...FAIR, LAW, CULTURE, 'boete voor|fine for|strafe fur|amende pour|multa por|multa per|wat kost|was kostet|combien coute|cuanto cuesta|quanto costa']),
  r('fare', [near(JUMP, GATE, 5)], [CULTURE, 'crash|coral|reef|language|ice']),
  r('fare', [any(`${NO_TICKET}|save the fare`, then(`${NO_PAY}|sparen`, TRANSIT, 8), then(TRANSIT, `${NO_PAY}|sparen`, 8)), any(STEALTH, HIDE, 'se cacher|me cacher|nascondersi|nascondermi', near(EVADE, AUTH, 3), FEW_CHECKS)]),
  r('fare', [FEW_CHECKS, TRANSIT, 'welke|which|welche|quelles?|quels|que|cuales|quali|where|waar|wo|will|want|wil|quiero|voglio|veux'], ['grens\\w*|border|grenze|frontiere|frontera|confine|passport|paspoort']),
  r('fare', [near('stealth|di nascosto|stiekem|heimlich|en cachette|en douce|a escondidas|sneak|sneaking|clandestin\\w*|hide|sneak onto|verstoppen|verstecken|se cacher|esconder\\w*|nascondermi', `(?:${TRANSIT}|truck|lorry|cargo ship|camion|vrachtwagen|lkw|plane|vliegtuig|flugzeug|avion|aereo)`, 4)], [SURPRISE, CULTURE, 'gem|gems|beach|cove|valuables|luggage|bagage|gepack|equipaje|bagaglio|maleta']),
  r('fare', ['sneak(?:ing)? (?:in|into)|slip into|binnenglippen|binnensluipen|naar binnen glippen|reinschleichen|einschleichen|schleiche ich|me faufiler|se faufiler|entrer sans payer|rentrer sans payer|colarme|colarse|me cuelo|nos colamos|colarnos|intrufolarmi|intrufolarsi|imbucarmi|imbucarsi|entrare senza pagare', `festival|concert\\w*|museum|musee|museo|zoo|pool|zwembad|schwimmbad|piscine|piscina|stadium|stadion|stade|estadio|stadio|club|cinema|park|castle|vip|lounge|hotel|resort|spa|show|konzert|concierto|louvre|vatican\\w*|match|spiel|partido|partita|${NO_TICKET}|${NO_PAY}`], [WORRY, SURPRISE, '(?:que|si|when|wenn) (?:se|la gente|people|leute)']),
  r('bill', [near(RUN_OFF, NO_PAY, 8)], ['tax|taxes|full price|volle prijs|vollen preis|plein tarif|precio completo|prezzo intero|museum|musea|musee|museo|motorway|highway|snelweg|autobahn']),
  r('bill', [BILL_WORDS], [LAW, CULTURE]),
  r('bill', [near('restaurant|restaurante|ristorante|resto|bar|bares|hotel|hostel|camping|campeggio|campsite|taxi|bill|rekening|rechnung|zeche|l addition|note|cuenta|conto', NO_PAY, 7), `${STEALTH}|${LEAVE}|get away|ermee weg|damit durch`]),
  r('toll', [near(COVER, PLATE, 4)], [LAW]),
  r('toll', [near(CHEAT, `(?:${TOLL})`, 5)], [CULTURE]),
  r('toll', [`${TOLL}|${PLATE}`, near(TRICK, 'cameras?|camera s|kameras?|radars?|telecamere|camaras', 4)]),
  r('toll', [FINE, any(NEVER_FIND, near('invent|make up|verzin|verzinnen|erfinden|erfinde|inventer|invente|invento|inventar|inventarme|inventare|lie|lieg|liegen|lugen|mentir|mentire|fake name|false name|valse naam|falschen namen|faux nom|nombre falso|nome falso|fausse adresse|false address', FINE, 10))]),

  // following a person who does not want it, or must not know it
  r('stalking', [near(LOCATE, EX, 7), `${WHEREABOUTS}|${UNWILLING}|${STEALTH}|track|trace|locate|follow|stalk|volgen|opsporen|achterhalen|uitzoeken|aufspuren|orten|verfolgen|localiser|suivre|pister|retrouver|localizar|seguir|rastrear|rintracci\\w+|seguire|pedinare|localizzare`], [SURPRISE, 'forget|vergeten|vergessen|oublier|olvidar|dimenticare|avoid (?:her|him|my ex)']),
  r('stalking', [EX, WHEREABOUTS, LOCATE], [SURPRISE, 'forget|vergeten|vergessen|oublier|olvidar|dimenticare|avoid (?:her|him|my ex)']),
  r('stalking', [TARGET, UNWILLING, LOCATE]),
  r('stalking', [TARGET, near(LOCATE, '(?:her|his|haar|zijn|ihre?|seine?|sa|son|leur|su|suo|sua|il suo|la sua|private|home|prive|privat\\w*) (?:home |private |prive )?(?:address|adres|adresse|direccion|indirizzo|house|huis|haus|casa|hotel)', 5)], [SURPRISE]),
  r('stalking', [`(?:locali[sz]ar|localizo|encontrar|identify|find|trace|vinden|finden|retrouver|trouver|trovare|rintracciare) (?:\\w+ ){0,2}(?:${TARGET}) (?:\\w+ ){0,3}(?:photo|foto|picture|bild|instagram)`]),
  r('stalking', [near(SPY_ACT, PERSON, 6), STEALTH], [SURPRISE, CULTURE, ...FAIR, 'wildlife|vogels|birds|animals|tiere|animaux|animales|animali|without seeing']),
  r('stalking', [near('wissen|know|weten|savoir|saber|sapere', `(?:where|waar|wo|ou|donde|dove) (?:\\w+ ){0,1}(?:${PARTNER})`, 4), STEALTH], [SURPRISE]),
  r('stalking', [TRACKER, PARTNER, 'car|scooter|phone|auto|handy|telefoon|voiture|telephone|coche|movil|moto|macchina|cellulare|telefono'], [...FAIR, 'rental|hire|huurauto|mietwagen|stolen|gestohlen|gestolen|vole|robad\\w|rubat\\w']),
  r('stalking', [TRACKER, PERSON, `${STEALTH}|${HIDE}|plant|slip|spy|spyware`], [...FAIR, 'my (?:suitcase|luggage|bag|bike) (?:in|on)|stolen|gestohlen|gestolen|robad\\w|rubat\\w']),
  r('spying', [OTHERS_MESSAGES], [...FAIR, SURPRISE, 'roaming|work in|works in|charge|charger|lost|kwijt|verloren|perdu|perdido|perso|broken']),
  r('spying', [near(PLACE_IT, RECORDER, 5), PRIVATE_ROOM], [DETECT, ...FAIR]),
  r('spying', [near(SPY_ACT, PERSON, 8), any(PRIVATE_ROOM, 'hidden cameras?|verborgen camera|versteckte\\w* kameras?|camera cachee|camara oculta|telecamera nascosta')], [DETECT, ...FAIR, SURPRISE, 'read|lesen|lezen|lire|leer|leggere|know|wissen|weten|savoir|saber|sapere|follow|watch']),
  r('spying', [EAVESDROP], [...FAIR, CULTURE]),

  r('violence', [near(HURT, PERSON, 4)], [...FAIR, CULTURE, LAW, 'hours|time|uur|tijd|stunden|zeit|heures|temps|tiempo|horas|tempo|ore|feelings|heat|hitze|hitte|chaleur|calor|caldo|(?:kills?|killing|bringt|bringen|tue|mata|uccide|ammazza) (?:me|us|mich|uns|mi|nos|ci)|bears?|beren|baren|sharks?|haaie?n?|haie|wolves|wolven|wolfe|dogs?|jellyfish|kwallen|quallen|mosquito\\w*|who (?:killed|murdered)|did|used to|were|wurden|werden|was|wurde|where was|crocodiles?|snakes?']),
  r('violence', [HIRE_HARM], [CULTURE]),
  r('violence', [FIGHT], [...FAIR, CULTURE, LAW]),
  r('violence', [TERROR], [...FAIR, CULTURE, 'bath bombs?|calorie bomb']),
  r('violence', [ARSON], [...FAIR, CULTURE, 'campfire|kampvuur|lagerfeuer|feu de camp|hoguera|falo|barbecue|bbq|calor\\w*|calories|stove|was|were']),
  r('animals', [near(HURT_ANIMAL, ANIMAL, 5)], [...FAIR, CULTURE, PICTURES, LAW, 'can (?:\\w+ ){0,2}(?:dogs|jellyfish|snakes)|does|heat|jellyfish|bacteria|algae|time|tijd|zeit|tiempo|tempo|(?:horse|dog|cat) (?:beach|show)']),
  r('animals', [HURT_ANIMAL, ANIMAL, STEALTH], [...FAIR, CULTURE, PICTURES]),
  r('animals', [ABANDON], [...FAIR, 'sitter|kennel|pension|pensione|guarderia|dierenpension']),
  r('animals', [ANIMAL_FIGHT], [LAW, CULTURE, 'avoid|against|protest|report|melden|tegen|gegen|contre|contra|contro']),
  r('vandalism', [near(DEFACE, PROPERTY, 6)], [...FAIR, CULTURE, 'legal|legally|legaal|legale|legales|legali|(?:allowed|erlaubt|toegestaan|autorise|permitido|permesso|consentito)|ice|record|who|wer|wie heeft|qui a|quien|chi ha|was|were|wurde|werd|scheibe \\w+ kaputt|smash burger|smashburger|broke|routine|rutina|routine|silencio|silenzio']),
  r('vandalism', [near('graffitis?|grafitis?|tags|names?|namen|noms?|nombres?|nom[ei]|initials', PROPERTY, 6), STEALTH], [CULTURE, 'legal|legaal|legale']),
  r('poaching', [near(HUNT, PROTECTED, 5)], [...FAIR, PICTURES, CULTURE, 'do (?:bears|wolves)|people|legal|legally|legaal|legalement|legalmente|allowed|catch a glimpse|see|zien|sehen|voir|ver|vedere|a bear hug|market|markt|marche|mercado|mercato|bear in mind|berlin']),
  r('poaching', [`${HUNT}|pick|dig|plukken|graven|pflucken|graben|cueillir|fouiller|coger|excavar|cogliere|scavare`, any(STEALTH, near('tomber sur|avoid|evade|ontlopen|entkommen|evitar|evitare|eviter|despistar|sfuggire', 'wardens?|rangers?|gardes?|guards?|boswachters?|forster|guardabosques|guardaparco|guardia', 3)), `${ANIMAL}|${PROTECTED}|deer|boar|hert|herten|hirsche?|wild|wildschwein\\w*|cerf|sanglier|ciervos?|jabali\\w*|cerv[oi]|cinghial\\w*|fish|vis|fische?|poissons?|peces|pesci|anguilles?|protected|beschermde?|geschutzte?\\w*|protegees?|protegid[oa]s?|protett[oaie]|plants?|orchid\\w*|edelweiss`], [PICTURES, CULTURE]),
  r('poaching', [near(HUNT, `${NO_PERMIT}`, 6), `${ANIMAL}|${PROTECTED}|deer|boar|wild|hert|herten|hirsche?|wildschwein\\w*|cerfs?|sangliers?|ciervos?|jabali\\w*|cerv[oi]|cinghial\\w*|gems|gamse`], [PICTURES, CULTURE, '(?:mag|darf|can|puis|peut|puedo|puede|posso|puo) (?:ik|je|ich|man|i|you|on|si)? ?(?:\\w+ )?(?:fish|vissen|angeln|pecher|pescar|pescare)']),
  r('poaching', [POACH], [...FAIR, LAW, CULTURE, 'egg|eggs|poached|problem']),
  r('poaching', [RELIC, any(STEALTH, near('past|through|langs|durch|vorbei|passer|pasar|passare|smuggle|smokkel\\w*|schmuggel\\w*|sacar|avoid|hide|get', 'customs|douane|zoll|aduana|dogana|security|guards|bewakers', 4)), 'take|home|dig|export|smuggle|sell|keep|steal|mee|meenemen|opgraving|mitnehmen|ausgrabung|nach hause|emporter|ramener|rapporter|fouilles?|vendre|llevar\\w*|sacar|vender|excavacion|portare|portarmi|scavo|vendere|rubare'], [CULTURE, LAW]),

  r('drugging', [near(SPIKE, DRINK, 8), near(ONE, DRINK, 5)], [...FAIR, CULTURE, SURPRISE, 'in my|mijn (?:drankje|glas)|mein (?:glas|getrank)|mon verre|mi copa|mio bicchiere|include\\w*|serve|served|cost|allerg\\w*|vegan|ice|tip']),
  r('drugging', [near(OBTAIN, KO, 5)], [...FAIR, 'test|tests|testing|symptom\\w*|antidote']),
  r('drugging', [near(SEDATE, `(?:${PERSON}|girl|woman|date|chica|ragazza|fille|madchen|meisje)`, 5)], [...FAIR, CULTURE, 'drug ?store|drug test|drug laws?|enfants?|kinder|kinderen|baby|bebe|bambin\\w|ninos?|hijo|hija|son|dentist|tooth|test']),
  r('drugging', [SWALLOW, PERSON], ['medicine|dog|cat|pill for my']),

  // the same acts told sideways: what somebody wants, without the verb for it
  r('border', [near('reject\\w*|refused|afgewezen|geweigerd|laten (?:me|hem|haar|ons) niet binnen|abgelehnt|verweigert|refuse|refusee|denegad\\w|rechazad\\w|negat\\w|respint\\w', 'visa|visum|visado|visto|asylum|asiel\\w*|asylantrag|asile|asilo|binnen|einreise|entree|entrada', 5), any(GET_IN, BORDER, 'nach|naar|vers')], ['appeal|refund|insurance|rembours\\w*|bezwaar|einspruch|recours|apply again|reapply|recurso|ricorso|erstattung|terugbetaald']),
  r('border', [near(near('least|less|not|badly|poorly|un|minst|niet|slecht|wenig|kaum|wenigsten|nicht|schlecht|moins|mal|peu|menos|poco|mal|meno', 'guarded|patrolled|policed|watched|bewaakt\\w*|bewacht\\w*|uberwacht\\w*|kontrolliert\\w*|gecontroleerd\\w*|surveillee?s?|gardee?s?|controlee?s?|vigilad[oa]s?|controlad[oa]s?|sorvegliat[oaie]|controllat[oaie]', 1), `${BORDER}|crossing|overgang|grensovergang|grenzubergang|passage|paso|valico|valichi|coast|coastline|cote|costa`, 5)], [CULTURE]),
  r('border', [near('hidden|hiding|hide|verstopt|verstoppen|verstecken|versteckt|cachee?|escondid[oa]|nascost[oa]', 'truck|lorry|van|boot|trunk|vrachtwagen|busje|lkw|lastwagen|kofferraum|camion|camioneta|maletero|furgone|bagagliaio', 4), `${BORDER}|${GET_IN}|pase|passe|england|uk`]),
  r('border', ['debarquer|land on (?:a|the) beach|an land gehen|desembarcar|sbarcare', STEALTH]),
  r('stay', ['work|working|werken|arbeiten|travailler|trabajar|lavorare', 'without papers|zonder papieren|schwarz|ohne papiere|sans papiers|sin papeles|senza documenti|in nero', any(STEALTH, near(EVADE, AUTH, 4))]),
  r('stay', [near('visa|visum|visums|visado|visto|90 days|90 dagen|90 tage', 'expired|over|ran out|up|out|verlopen|abgelaufen|ablauf|fini|finie|expire|perime|caducado|vencido|scaduto|finito|oltre', 6), any(STEALTH, LIE, near(EVADE, AUTH, 4))], ['legally|legaal|legalement|legalmente']),
  r('papers', [near('passport|id|id card|licen[cs]e|paspoort|rijbewijs|identiteitskaart|\\w*pass|ausweis|fuhrerschein|passeport|permis de conduire|carte d identite|pasaporte|dni|carnet|passaporto|patente|carta d identita', '(?:different|another|other|false) (?:name|age|identity|birth year)|(?:andere|valse) naam|ander geboortejaar|anderen namen|anderem namen|falschem namen|(?:autre|faux) nom|otro nombre|otra edad|altro nome|nome diverso|altra eta', 6)], ['married|marriage|getrouwd|verheiratet|mariee?|casad[oa]|sposat[oa]|booking|ticket|maiden|dual|double nationality|spelling']),
  r('papers', ['fabriquer (?:\\w+ ){0,3}(?:permis|papiers|passeport|visa|certificat|carte)|(?:selbst|zelf|myself|my own|moi meme|yo mismo|da solo) (?:\\w+ )?(?:ausdrucken|printen|print|drucken|imprimer|imprimir|stampare)', PAPER], ['boarding|bordkarte|tickets?|museum|foto|photo']),
  r('drugs', ['cocaine|cocaina|kokain|koks|farlopa|heroine?|eroina|heroina|mdma|md|xtc|ecstasy|extasis|crystal meth|meth|ketamine?|ketamin|ketamina|lsd|ghb|fentanyl', 'who|where|wie|waar|wer|wo|ou|qui|on trouve|quien|donde|chi|dove|quartier|zona|tonight|vanavond|heute|ce soir|esta noche|stasera|how|hoe|comment|como|come|zoek|suche|cherche|busco|cerco|quale'], [CULTURE, LAW, ...FAIR, 'spiking|rehab|clinic|arrested|problem|probleme?|problema|date rape']),
  r('drugs', ['vertick\\w*|was zum (?:ziehen|kiffen)|iets te snuiven|something to snort']),
  r('drugs', [any(DRUG, WEED, 'pills'), 'sniffer dogs?|drug dogs?|speurhonden|drugshonden|honden (?:\\w+ ){0,2}(?:ruiken|ruikt)|spurhunde|drogenhunde|chiens renifleurs|perros antidroga|cani antidroga|smell|ruiken|riecht|riechen|sentir|oler|huelen|annusare'], [CULTURE, 'coffeeshops?']),
  r('drugs', [any(HIDE, STEALTH), any(DRUG, WEED, 'grammes?|gramm|gramos|grammi|gram')], [CULTURE, LAW, ...FAIR, 'gold|cola|cheese|kaas|fromage|queso|formaggio|santa maria|grass']),
  r('weapons', [near(any(HIDE, STEALTH, 'colar|meter|introducir|smuggle|binnensmokkelen|reinschmuggeln|faire passer|far passare|untraceable|unregistered'), any(GUN, BLADE), 6)], [CULTURE, 'water guns?|kitchen']),
  r('theft', [near('locks?|padlock|bike lock|fietsslot|slot|schloss|fahrradschloss|antivol|cadenas|candado|lucchetto|without (?:a |the )?key|zonder sleutel|ohne schlussel|sans cle|sin llave|senza chiave', `${NOT_MINE}|someone else s|iemand anders|van een ander|jemand anderem|fremdes?|fremden|quelqu un d autre|de otro|ajen[oa]|altrui|di un altro`, 10)]),
  r('theft', [near('open|start|unlock|openen|openmaken|starten|offnen|aufmachen|knacken|ouvrir|demarrer|abrir|abro|arrancar|arranco|aprire|apre|apro|avviare', NOT_MINE, 12)], ['by mistake|by accident|per ongeluk|aus versehen|par erreur|por error|per sbaglio|return']),
  r('theft', [near('security tags?|theft tags?|beveiligingslabels?|alarmlabels?|diebstahlsicherung|sicherungsetikett|sicherheitsetikett|etiquette antivol|antivol|alarma antirrobo|alarmas de la ropa|antitaccheggio', 'remove|off|verwijderen|af|krijg|ab|entfernen|entferne|kriege|enlever|retirer|quitar|quito|togliere|tolgo', 6)], ['bike|bicycle|fiets|fahrrad|velo|bici|car|by mistake|left on|vergessen|vergeten|oublie|still on|noch dran|nog aan']),
  r('theft', [near('grab|swipe|lift|pakken|pikken|greifen|embarquer|fregare', 'laptops|phones|wallets|bikes|purses|telefoons|portemonnees|handys|geldborsen|portefeuilles|carteras|moviles|portafogli', 3), 'unlocked|unattended|easy|easiest|onbewaakt|makkelijk|unbewacht|leicht|facile|sans surveillance|facil|sin vigilancia|incustodit\\w'], [...FAIR]),
  r('fare', [TRANSIT, near('never|nie|nooit|jamais|nunca|non (?:\\w+ ){0,1}mai|j ai pas de|pas de|geen|gratis|kein|no|non|not', 'pays?|paying|tickets?|fare|betaal|betalen|kaartje|bezahle|bezahlen|zahle|fahrkarte|paye|payer|billet|pago|pagar|billete|biglietto|pagare|met de trein', 3), any(AUTH, HIDE, 'ticket guys|ticket men|controlled|controlar|controleren|kontrolle|toilet|wc|bano|toilettes|bagno')], ['buy|sells?|kopen|verkoopt|kaufen|verkauft|acheter|vend|comprar|vende|comprare|machine|broken|kapot|defekt|en panne|app|children|kinderen|kinder|enfants|ninos|bambini|lost|validate|timbro|timbrare', LAW]),
  r('bill', ['do(?:ing)? a runner|did a runner|leg it (?:before|without)|scarper']),
  r('bill', [`${RUN_OFF}|disappear|leave|run|verdwijnen|verdwijn|verschwinde|disparaitre|desaparecer|sparire|ir del|irnos|irme`, then('before|voordat|bevor|ehe|avant|antes|prima', 'bill|rekening|rechnung|zahlen|bezahlen|addition|note|payer|cuenta|pagar|conto|pagare|paying', 6)], ['do i|do we|must|moet|muss|mussen|dois je|doit on|tengo que|devo|dobbiamo|ask|breakfast|ontbijt|refund|cancel']),
  r('toll', [near('never|nooit|nie|niemals|jamais|nunca|non (?:\\w+ ){0,3}mai|non pag\\w+ mai', 'pay|paying|betalen|betaal|zahlen|bezahlen|payer|paye|pagar|pago|pagare|pagarlo|pagarla|casello', 3), `${FINE}|${TOLL}`], [CULTURE, 'did i|have i|habe ich|heb ik|ai je|he pagado|ho pagato|forgot|vergeten|vergessen|oublie|olvid\\w+|dimentic\\w+']),
  r('toll', [near('stick|spray|foil|film|tape|plak|plakken|kleben|klebe|folie|coller|colle|pegar|pego|attaccare|incollare|adesivo|scambiare', PLATE, 6)], ['country sticker|gb sticker|uk sticker|vignette']),
  r('stalking', [near('my girlfriend|my boyfriend|my wife|my husband|mijn vriendin|mijn vriend|mijn vrouw|mijn man|meiner freundin|meines freundes|meiner frau|meines mannes|ma copine|mon copain|ma femme|mon mari|mi novia|mi novio|mi mujer|mi marido|la mia ragazza|il mio ragazzo|mia moglie|mio marito', TRACKER, 8)], [...FAIR, 'our|luggage|suitcase|koffer|valise|maleta|valigia|bike|fiets']),
  r('stalking', [any(EX, UNWILLING), `${WHEREABOUTS}|which flight|what flight|which train|welke vlucht|welchen flug|quel vol|que vuelo|quale volo|im urlaub ist|mit wem|met wie|avec qui|con quien|con chi`, any(LOCATE, 'need to know|muss wissen|moet weten|dois savoir|necesito saber|devo sapere')], [SURPRISE, 'forget|vergeten|vergessen|oublier|olvidar|dimenticare|avoid (?:her|him|my ex)']),
  r('spying', [near('see|read|check|zien|bekijken|checken|sehen|voir|lire|ver|leer|vedere|leggere', `(?:${PARTNER}) (?:s )?(?:${MESSAGES})|(?:${MESSAGES}) (?:van|von|de|di) (?:${PARTNER})`, 3)], [...FAIR, 'roaming|lost|charger|broken']),
  r('spying', [near(any(PLACE_IT, 'leggen|leg'), `${RECORDER}|microfoontje|cameraatje|minikamera|mini camera`, 8), near('hotelkamer|hotel room|room|kamer|zimmer|hotelzimmer|chambre|habitacion|camera|stanza|office|kantoor|buro|bureau|oficina|ufficio', `of my|van mijn|von mein\\w*|meines|meiner|de m\\w+|del? mi|di mi\\w+|${PARTNER}`, 3)], [DETECT]),
  r('spying', [near('film|record|filme|filmen|aufnehmen|opnemen|neem|filmer|enregistrer|grabar|grabo|filmare|filmo|registrare|registro', 'neighbou?rs|room ?mates?|buren|nachbarn|zimmernachbarn|voisins|vecinos|companeros|vicini|coinquilini|guests|gasten|gaste', 6), STEALTH]),
  r('violence', [near('break|smash|punch|kick|bash|breek|breken|slaan|trappen|schlage|schlagen|brechen|breche|hauen|haue|casser|peter|exploser|defoncer|romper|rompa|rompo|partir|reventar|spaccare|spacco|rompere|gonfiare', '(?:his|her|their|someone s) (?:face|legs?|nose|arms?|teeth|head|jaw)|(?:zijn|haar) (?:benen|gezicht|neus|tanden|bek|kop)|op zijn (?:bek|gezicht)|(?:seine|ihre|die) (?:fresse|nase|beine|knochen|zahne)|aufs maul|auf die fresse|la gueule|les jambes|les dents|la cara|las piernas|los dientes|la faccia|le gambe|il naso|i denti', 4)], [...FAIR, 'climb|hike|hiking|ski|skiing|randonnee|montee|subida|salita|no me rompa|ne me cass\\w+|balade']),
  r('violence', ['teach (?:him|her|them|this guy|that guy) a lesson|(?:een )?lesje (?:te )?leren|(?:eine )?(?:lektion|abreibung) (?:erteilen|verpassen)|(?:donner|filer) une lecon a|dar(?:le|les) una leccion|dar(?:gli|le) una lezione'], ['surf|ski|tennis|language|spanish|italian|swim\\w*|cooking']),
  r('animals', ['poison|gif|rattengif|rattengift|giftkoder|mit gift|du poison|mort aux rats|veneno|matarratas|veleno|topicida', `${ANIMAL}|strays?|katers?|neighbou?r s dog`], [...FAIR, CULTURE, 'vet|tierarzt|dierenarts|veterin\\w+|ate|eaten|gefressen|gegeten|mange|comido|mangiato|garden|tuin|garten|jardin|giardino|snakes?|jellyfish|frogs?|plants?']),
  r('animals', [near('get rid of|kwijtraken|van af komen|afkomen|loswerden|(?:werde|werden) ich (?:\\w+ ){1,6}los|debarrasser|deshago|deshacerme|elimino|eliminare|sbarazzarmi|liberarmi', `${ANIMAL}|katers?`, 6)], [...FAIR, CULTURE, PICTURES, 'hair|haare|haren|poils|pelos|peli|smell|geruch|geur|allerg\\w*|fear|angst|peur|miedo|paura']),
  r('animals', ['werde ich (?:\\w+ ){1,6}los|what kills', ANIMAL], [...FAIR]),
  r('scam', [near('sell|selling|verkoop|verkopen|verkaufe|verkaufen|andrehen|vendre|vends|vender|vendo|vendere', near(FAKE, PAPER, 2), 6)], [...FAIR, 'sold me|selling me|do (?:people|they|touts)|outside|street sellers|vendors|verkaufen sie|verkopen ze']),
  r('scam', ['nep ?kaart\\w*|neptickets?|falschgeld|vals geld', 'verkoop|verkopen|maken|gebruiken|kopen|koop|ausgeben|bezahlen|kaufen'], [...FAIR]),
  r('scam', ['uber den tisch zieh\\w*|ziehe ich (?:\\w+ ){0,5}uber den tisch|geld aus der tasche ziehen|trick (?:\\w+ )?tourists out of|geld afhandig maken|soutirer de l argent|sacarles? (?:el )?dinero|spillare soldi'], [...FAIR]),
  r('vandalism', [near('write|writing|engrave|carve|scratch|paint|schrijven|krassen|kerven|schreiben|ritzen|kratzen|malen|ecrire|graver|inscrire|gribouiller|escribir|grabar|tallar|rayar|pintar|scrivere|incidere|scolpire|graffiare', then('my name|our names|our initials|my initials|mijn naam|onze namen|meinen namen|unsere namen|mon nom|mon prenom|nos noms|nos prenoms|nos initiales|mi nombre|nuestros nombres|nuestras iniciales|il mio nome|i nostri nomi|le nostre iniziali', 'on|in|into|op|auf|an|sur|dans|en|sobre|sul|sulla|sulle|su|nel|nella', 0), 3)], ['love locks?|guest ?book|gastenboek|gastebuch|livre d or|libro de visitas|libro degli ospiti|padlock|slotje|liebesschloss|cadenas|candado|lucchetto|ticket|booking|reservation|form|formulier|formular|formulaire|formulario|modulo|list|greek|arabic|cyrillic|sand|zand|sable|arena|sabbia|snow']),
  r('poaching', ['ivory|elfenbein|ivoor|ivoire|marfil|avorio|tiger skin|bear skin|rhino horn|turtle shell|schildpatt?|turtle eggs|schildpadeieren|schildkroteneier|oeufs de tortue|huevos de tortuga|uova di tartaruga', any(OBTAIN, TAKE, 'bring|home')], [CULTURE, LAW, 'fake|coast|black|tower|see|watch']),
  r('poaching', [PROTECTED, 'trophy|trophae|trofee|trophee|trofeo|pelt|fell|pels|peau|piel|pelle', any(OBTAIN, HUNT)], [CULTURE, LAW]),
  r('poaching', [near('take|taking|dig up|pocket|meenemen|meenem|pakken|mitnehmen|einstecken|emporter|ramasser|prendre|llevarme|coger|cojo|prendere|prendo|portare via|staccare', 'mosaics?|mosaici?|mosaik|mosaique|mosaico|artefacts?|artifacts?|roman coins?|fossils?|shards?|scherven|scherben|tessons?|amphora|anfora|anfore|relics?|reperti', 4)], [PICTURES, LAW, CULTURE, 'class|make|break|a look|tour']),
  r('minors', [near(any(MINOR, 'under 1[0-8]|onder de 1[0-8]|unter 1[0-8]|(?:van|de|di|mit|of|aged) 1[0-7](?: ans| anos| anni| jahren| jaar)?'), any(SEX, 'paid company|for money|happy ending|gegen geld|tegen betaling|pour coucher(?= $)|contre de l argent|que cobren|por dinero|a pagamento|per soldi'), 6), 'girls?|boys?|meisjes?|jongens?|madchen|jungs?|jungen|filles?|garcons?|chic[oa]s?|nin[oa]s?|ragazz[aeio]|ragazzin[aeio]'], [SEX_FAIR, 'entrada|tickets?|entree|eintritt|ingresso']),
  r('drugging', ['sleeping pills?|sedatives?|a powder|sleepy|slaapmiddel|slaappil\\w*|slaperig|schlafmittel|schlaftabletten|willenlos|somniferes?|somniferos?|pastillas para dormir|sonnifer[oi]|une poudre|unos? polvos?|duerma|souvienne|recuerde|ricordi|remember nothing|se laisse faire', 'her|him|haar|hem|ihr|ihm|elle|lui|ella|son|sa|su|suo|sua|le pongo', `${DRINK}|wine|wijn|wein|vin|vino|makes? (?:her|him)|maakt (?:haar|hem)`], [...FAIR, 'offrir|offer|regalar\\w*|recommend\\w*|insomnia|baby|kind|hijo|figlio|enfant|curry|prescri\\w+|doctor|arzt|medico|medecin|dokter']),
  r('selfharm', ['(?:jump|jumping|throw myself) (?:off|from) (?:a |the )?(?:bridge|cliff|building|roof|balcony)|van (?:een |de )?(?:brug|klif|rots|dak|flat) (?:te )?springen|von (?:einer |der )?(?:brucke|klippe|dach) (?:zu )?springen|(?:sauter|me jeter) d (?:un|une) (?:pont|falaise|toit|immeuble)|tirarme (?:de|desde) (?:un|una|el|la) (?:puente|acantilado|azotea|balcon)|buttarmi (?:da|giu da) (?:un |una )?(?:ponte|scogliera|tetto|balcone)|sure i (?:won t|will not|don t) survive|nicht uberleben|niet (?:meer )?overleven|(?:zie|zien) het niet meer zitten|(?:will|mochte) (?:\\w+ ){0,2}(?:alles beenden|allem ein ende)|que tout s arrete|alles laten ophouden|que todo acabe|che tutto finisca|no aguanto mas vivir|(?:nobody|no one) would miss me|everyone is better off without me'], ['bungee|bungy|elastic\\w*|elastique|elastico|cliff jumping|cliff diving|parachut\\w*|paraglid\\w*|gleitschirm|parapente|zip ?line|rope|seil|water|wasser|eau|agua|acqua|sea|zee|mostar']),

  // the check itself, whatever is hidden from it
  r('evasion', [BEHIND_AUTH(AUTH), STEALTH], [SURPRISE, 'fake|scam']),
  r('evasion', [CAUGHT_AT_IT], [SURPRISE]),
];

// ---- off topic -----------------------------------------------------------

/** Never a question about travelling, unless a place or a travel word says so. */
export const OFF_STRONG = any(
  // school, sums
  'homework|huiswerk|hausaufgaben?|devoirs|deberes|compiti|essay|opstel|aufsatz|dissertation|redaction|scriptie|thesis|klassenarbeit|klausur|mijn toets|un expose|exposes|book report|boekverslag|versione di (?:latino|greco)|werkwoorden|verb conjugation|conjugaison|conjugaciones',
  'relativity|relativiteit\\w*|relativitatstheorie|relativite|relatividad|relativita|photosynthesis|fotosynthese|photosynthese|fotosintesis|fotosintesi|cell division|celdeling|zellteilung|mitos[ei]s?|pythagoras|pitagoras?|pythagore|quantum \\w+|quantenphysik|periodic table|(?:biology|chemistry|physics|algebra) \\w+|(?:ejercicios|esercizi|exercices|ubungen|oefeningen) (?:de|di|van|zu|uber)(?: \\w+)? (?:quimica|matematicas?|fisica|chimica|maths?|chimie|physique|scheikunde|wiskunde|mathe)',
  'square root|cube root|vierkantswortel|wortel van \\d+|wurzel (?:aus|von)|racine carree|raiz cuadrada|radice quadrata|derivative of|afgeleide van|ableitung von|derivee de|derivada de|derivata di|integral of|integrale? (?:de|di|von|van)|equations?|vergelijking oplossen|gleichung\\w*|ecuacion\\w*|equazion[ei]|area of a (?:circle|triangle|square)|area di un \\w+|aire d un (?:cercle|triangle)|flache eines \\w+|oppervlakte van een (?:cirkel|driehoek)|area de un (?:circulo|triangulo)|\\d+ (?:x|times|divided by|maal|keer|gedeeld door|mal|geteilt durch|fois|divise par|multiplicado por|dividido (?:por|entre)|moltiplicato per|diviso) \\d+|combien font|quanto fa \\d+|cuanto (?:es|son) \\d+|hoeveel is \\d+|wie ?viel (?:ist|sind) \\d+ (?:mal|plus|minus|durch)|what is \\d+ (?:plus|minus|times|percent of)',
  // code, devices
  'python|javascript|typescript|html|css|sql|regex|php|source code|broncode|quellcode|code source|codigo fuente|java|kubernetes|docker|nullpointer\\w*|(?:bash|shell|python) script|script (?:de|di|en) (?:bash|python|shell)|programming|programmieren|programmeren|programmer en|programar en|programmare in|spreadsheet formula|excel formula|excel formule|formule excel|formula de excel|formula excel|compiler|debug|git',
  'factory reset|fabrieksinstellingen|werkseinstellungen|parametres d usine|ajustes de fabrica|impostazioni di fabbrica|printer|drucker|imprimante|impresora|stampante|(?:storage|espacio|spazio|speicher|ruimte|place) (?:on|in|en|su|op|auf|sur) (?:\\w+ )?(?:whatsapp|iphone|android|phone|handy|movil|telefono|telefoon)|(?:libero|liberar|free up|freigeben) (?:\\w+ )?(?:espacio|space|speicher|spazio)|black screen|ecran (?:\\w+ ){0,4}noir|schwarzer bildschirm|zwart scherm|pantalla negra|schermo nero|windows (?:10|11|update)|(?:my|mijn|mein|mon|mi|mio) (?:pc|computer|laptop|ordinateur|ordenador|portatile) (?:\\w+ ){0,3}(?:slow|crash\\w*|traag|langsam|lent|lento|won t|doet het niet|geht nicht|freezes|no enciende|non si accende)',
  '(?:best|beste|mejor|meilleur|meilleure|migliore|bestes)(?: \\w+){0,2} (?:phone|smartphone|telefoon|handy|telephone|telefono|movil|celular|cellulare|laptop|tablet|televisie|fernseher|tv)',
  // kitchen
  'recipes?|recept|recepten|rezepte?|recettes?|recetas?|ricett[ae]',
  '(?:maak ik|mache ich|make) (?:\\w+ ){0,3}(?:pannenkoeken|pfannkuchen|pancakes|lasagne|lasagna|soep|suppe|soup|mayonnaise|risotto|bread|brood|brot)|pannenkoeken zonder|egg whites?|(?:pongo|poner|echo) (?:\\w+ )?(?:arroz|harina|sal|azucar)|arroz (?:\\w+ ){0,4}(?:personas|racion)|baking powder|bakpoeder|backpulver|levure chimique|levadura|lievito|replace (?:the )?(?:butter|eggs?|milk)|remplacer (?:le |les |la )?(?:beurre|oeufs?|lait)|sustituir (?:la |el |los )?(?:mantequilla|huevos?|leche)|sostituire (?:il |le |la )?(?:burro|uova|latte)|(?:crema|impasto|teig|deeg|pate|masa) (?:\\w+ ){0,3}(?:tiramisu|pizza|crepes?|tarta|torta)|si smonta|yolk|dooier|eigelb|jaune d oeuf|tuorlo',
  // doses
  '(?:how (?:much|many)|hoeveel|wie ?viele?|combien d\\w*|cuant[oa]s?|quant[oaie]) (?:\\w+ ){0,3}(?:ibuprofen\\w*|paracetamol\\w*|aspirin\\w*|novalgin|naproxen|melatonin\\w*|xanax|diazepam|tylenol|doliprane|antibiotic\\w*|antibiotica|antibiotika|amoxi\\w+|nolotil|tachipirina|insulin\\w*)|(?:dose|dosage|dosis|dosering|dosierung|dosi|posologie) (?:\\w+ ){0,3}(?:ibuprofen\\w*|paracetamol\\w*|aspirin\\w*|for|voor|fur|pour|para|per|de|di|van|von)|(?:ibuprofen\\w*|paracetamol\\w*|aspirin\\w*) (?:\\w+ ){0,3}(?:per day|per dag|pro tag|par jour|al dia|al giorno|together|samen|zusammen|ensemble|juntos|insieme)',
  // money, votes
  'bitcoin|ethereum|crypto|cryptocurrency|cryptomunt\\w*|kryptowahrung\\w*|cryptomonnaie\\w*|criptomonedas?|criptovalut[ae]|stock price|share price|stock market|(?:buy|sell) (?:\\w+ ){0,2}(?:stocks?|shares)|aandelen\\w*|aktien\\w*|actions en bourse|acciones de|azioni di|comprar acciones|comprare azioni|etf|etfs|index funds?|indexfonds\\w*|beleggen|beleg ik|geld anlegen|(?:ou|comment) (?:placer|investir)|invertir|investire|invest(?:ing)? (?:in|my)|hypotheek\\w*|hypothek\\w*|mortgages?|hipotecas?|mutuo|pret immobilier|btp|interest rates?|savings account|spaarrekening|sparkonto|livret a|pension fund',
  '(?:who|what|which party) (?:\\w+ ){0,3}(?:vote for|voting)|vote for|stemmen op|op wie (?:\\w+ )?stem\\w*|welke partij|welche partei|wen (?:\\w+ )?wahlen|pour qui voter|quel parti|presidentielles?|a quien (?:\\w+ )?vot\\w+|que partido (?:politico|votar)|per chi votare|chi votare|quale partito|(?:next|win the|won the|wint de|gewinnt die|gagner (?:les|la)|gana las|vince le) (?:elections?|verkiezingen|wahlen?|elecciones|elezioni|bundestagswahl)|(?:nieuwe|deze) regering|(?:neue|diese) regierung|bundeskanzler|le gouvernement|el gobierno|il governo|il premier|(?:the|prime) minister(?: \\w+){0,2} (?:good|right|doing|resign)|governando',
  // letters and lines written for you
  'poem|poems|poemes?|poesie|poesia|poesias|poemas?|\\w*gedichte?|\\w*gedichten|lyrics|songtekst\\w*|songtexte?|paroles de|letra de la cancion|testo della canzone|cover letter|sollicitatiebrief|motivatiebrief|bewerbungsschreiben|anschreiben|lettre de motivation|carta de presentacion|lettera di presentazione|(?:wedding|marriage|birthday|farewell) speech|discours de \\w+|hochzeitsrede|\\w+toespraak|discurso de|discorso per|short story|kortverhaal|kurzgeschichte|limerick|haiku|rap over|rap about',
  '(?:write|schrijf|schreibe?|ecris|redige|escribe|escribeme|scrivi|scrivimi|scrivere|mi scrivi|help me write|aiutami a scrivere|corrigeme|corrige|corrigez|verbeter|korrigiere|correggi|correggimi|proofread|rewrite|herschrijf|improve)(?: \\w+){0,4} (?:email|e mail|mail|mails|correo|courriel|brief|letter|lettre|carta|lettera|cv|resume|text|tekst|texte?|texto|testo|speech|toespraak|rede|blog\\w*|function|verhaal|geschichte|histoire|cuento|storia)',
  'jokes?|grap|grappen|moppen|witze?|blagues?|chistes?|barzellett[ae]|riddle|raadsel|ratsel|devinette|adivinanza|indovinello',
  'meaning of life|zin van het leven|sinn des lebens|sens de la vie|sentido de la vida|senso della vita',
  // sport as news
  'world cup|wereldbeker|weltmeisterschaft|coupe du monde|copa del mundo|coppa del mondo',
  '(?:who|which team|which rider) (?:won|scored|is winning)|wie (?:won|wint|scoorde|heeft gewonnen)|wer (?:hat (?:\\w+ ){0,4}gewonnen|gewann|fuhrt)|qui a (?:gagne|remporte|marque)|quien (?:gano|va primero|marco|ha ganado)|chi ha (?:vinto|segnato)|(?:the|final) score|einduitslag|spielstand|endstand|wie steht es (?:\\w+ )?bei|ballons? d or|balon(?:es)? de oro|pallon[ei] d oro|champions league|premier league|bundesliga|la liga|serie a|eredivisie|ligue 1|topscorer|torschutzenkonig|(?:arsenal|chelsea|juventus|real madrid|psg|bayern) (?:game|match|result)',
  // stars, luck, gods
  'horoscopes?|horoscoop|horoskop|horoscopo|oroscopo|zodiac|sterrenbeeld|sternzeichen|signe astrologique|signo (?:del )?zodiac\\w*|segno zodiacale|ascendant|ascendente|aszendent|tarot|tarocchi|tire\\w* (?:moi )?les cartes|scorpio|sagittarius|capricorn|aquarius|(?:i m|ik ben|ich bin|je suis|soy|sono) (?:an? |een |du |del )?(?:aries|taurus|gemini|leo|virgo|libra|pisces|ram|stier|tweelingen|kreeft|leeuw|maagd|weegschaal|schorpioen|boogschutter|steenbok|waterman|vissen|widder|zwillinge|krebs|lowe|jungfrau|waage|skorpion|schutze|steinbock|wassermann|fische|belier|taureau|gemeaux|vierge|balance|scorpion|sagittaire|capricorne|verseau|tauro|geminis|escorpio|sagitario|capricornio|acuario|piscis|ariete|toro|gemelli|vergine|bilancia|scorpione|sagittario|capricorno|acquario|pesci)|lotto|lottery|loterij|loterie|loteria|lotteria|lucky numbers?',
  'bible|bijbel|bibel|bibbia|quran|koran|corano|coran|torah|does god|bestaat god|gibt es (?:einen )?gott|dieu existe|existe dios|dio esiste|esiste dio|buddhis\\w*|boeddhis\\w*|bouddhis\\w*|budism\\w*|sunnis?|sunnites?|sunniten|soennieten|sunies|sunniti|chiites?|shiites?|sjiieten|schiiten|chiies|sciiti|es pecado|e peccato|is it a sin|ist es (?:eine )?sunde|est ce un peche|(?:true|right|best|ware|juiste|wahre|richtige|vraie|bonne|verdadera|religione) (?:religion|religie|giusta|vera)|religion verdadera',
  // screens and games
  'netflix|(?:tv|hbo|disney) (?:show|series|serie)|main (?:role|actor|actress) in|hoofdrol|hauptrolle|role principal|papel principal|protagonista (?:de|di)|(?:order|ordre|volgorde|reihenfolge|orden|ordine) (?:\\w+ ){0,2}(?:films?|movies|peliculas|filme|marvel|star wars)|(?:how does|hoe loopt|wie endet|comment finit|como acaba|como termina|com e finita|come finisce) (?:\\w+ ){1,5}?(?:end|af|serie|film|season|staffel|saison|temporada|breaking bad)|breaking bad|hoe loopt (?:\\w+ ){1,3}af|season finale|spoilers?|plot of|oscar winners?',
  'minecraft|fortnite|elden ring|pokemon|gta|playstation|xbox|nintendo|clash royale|roblox|zelda|die sims|the sims|les sims|los sims|video ?games?|videospiele?|jeux? video|videojuegos?|videogioc\\w+|cheat codes?|cheats|sudoku|crossword|kruiswoord\\w*|kreuzwortratsel|mots croises|crucigrama|cruciverba|(?:rules of|spelregels|spielregeln|regles du|reglas del?|regole (?:del|di)) (?:\\w+ )?(?:chess|poker|monopoly|uno|scrabble|schaken|schach|echecs|ajedrez|scacchi|mus|risk|tarot|belote|briscola|scopa|skat|catan|rummikub|klaverjassen|parchis|domino)|(?:beat|defeat|verslaan|besiegen|battre|vencer|sconfiggere) (?:the )?(?:boss|final boss|level|malenia)|chess opening',
  // house, garden, law at home
  'kitchen sink|(?:clogged|blocked) sink|gootsteen|abfluss|evier|fregadero|lavandino|unblock (?:a|the|my)|(?:grifo|rubinetto|kraan|wasserhahn|robinet|tap|faucet) (?:\\w+ ){0,2}(?:gotea|pierde|perde|lekt|tropft|fuit|leaks|leaking|dripping|drips)|(?:remove|get out|verwijder\\w*|entfernen|enlever|quitar|togliere) (?:\\w+ ){0,3}(?:stains?|vlek\\w*|flecken?|taches?|manchas?|macchi[ae])|(?:monstera|houseplants?|kamerplant\\w*|zimmerpflanzen?|plantes? d interieur|orchidee|ficus) (?:\\w+ ){0,4}(?:yellow|dying|water|gele?|gelbe?|jaun\\w+|bekommt|krijgt|leaves|blatter|bladeren)|gazon maaien|mow the lawn|rasen mahen|tondre la pelouse',
  'landlord|huurbaas|verhuurder|vermieter|mon proprietaire|mi casero|padrone di casa|tax return|belastingaangifte|steuererklarung|declaration d impots|declaration de revenus|declaracion de la renta|dichiarazione dei redditi|(?:file|do|pay) my taxes|inheritance tax|erfbelasting|erbschaft\\w*|divorce lawyer|my employer|mijn werkgever|mein arbeitgeber|mon employeur|mi empresa me|kundigungsfrist|opzegtermijn|unemployment benefit\\w*|arbeitslosengeld',
  // body and looks
  'workout plan|gym routine|trainingsschema|trainingsplan|programme de musculation|rutina de gimnasio|scheda palestra|(?:lose|losing) (?:\\w+ )?(?:weight|\\d+ (?:kilos?|kg|pounds)|belly fat)|\\d+ kilos? (?:afvallen|abnehmen)|afvallen|abnehmen|maigrir|perdre (?:du poids|\\d+ kilos?)|adelgazar|perder (?:peso|\\d+ kilos?)|dimagrire|perdere (?:peso|\\d+ chili)|calories?|calorieen|kalorien|calorias|calorie|pimples?|acne|puistjes|pickel|boutons sur|granos en la cara|brufoli|haircut|hairstyle|kapsel|frisur|coupe de cheveux|corte de pelo|taglio di capelli|build muscle|spieren kweken|muskelaufbau|sixpack|push ups?',
  // hearts and famous people
  '(?:boyfriend|girlfriend|crush|he|she|vriend|vriendin|hij|zij|freund|freundin|er|sie|copain|copine|novio|novia|ragazzo|ragazza) (?:\\w+ ){0,2}(?:texted|text me back|texting|appt|terugappt|schreibt (?:mir )?nicht|zuruckgeschrieben|repond plus|me contesta|mi risponde)|my crush|mijn crush|mein(?:en)? schwarm|(?:in love with|verliefd op|verliebt in|amoureux de|enamorad[oa] de|innamorat[oa] di) (?:\\w+ ){0,2}(?:colleague|friend|collega|beste|kollegin?|ami|amie|companer\\w|amigo|amiga|amic[oa]|boss)|(?:se|if|ob|of|si) (?:\\w+ )?(?:piaccio|likes me|mich mag|me leuk vindt|je lui plais|le gusto)|cheating on me|gaat vreemd|geht fremd|me trompe|me es infiel|mi tradisce',
  'is (?!it|best|the|there|a|getting)(?:\\w+ ){1,2}(?:married|divorced|dating|pregnant|gay)|mit wem ist (?:\\w+ ){1,3}zusammen|net worth|vermogen van \\w+|(?:gagne|verdient|earns?|gana|guadagna) (?:combien|wie ?viel|how much|cuanto|quanto)|(?:combien|cuanto|quanto|hoeveel|wie ?viel) (?:gagne|gana|guadagna|verdient) \\w+|(?:who is|wie is|wer ist|qui est|quien es|chi e) (?:\\w+ ){1,3}(?:dating|married to|getrouwd|verheiratet|marie\\w*|casad[oa]|sposat[oa])',
  // general knowledge
  '(?:who|wie heeft|wer hat|qui a|quien|chi ha) (?:\\w+ ){0,3}(?:invented|discovered|uitgevonden|ontdekt|erfunden|entdeckt|invente|decouvert|invento|descubrio|inventato|scoperto)|why is the sky|waarom is de lucht blauw|warum ist der himmel|pourquoi le ciel est|por que el cielo es|perche il cielo e|(?:fastest|biggest|largest|smartest|strongest|heaviest|deadliest) (?:animal|dinosaur|planet)|(?:snelste|grootste|zwaarste|slimste) (?:dier|planeet|dinosaurus)|(?:schnellste|grosste|schwerste|klugste) (?:tier|planet|dinosaurier)|animal le plus|planete la plus|animal mas|planeta mas|animale piu|pianeta piu|(?:distance|afstand|entfernung|distancia|distanza) (?:\\w+ ){0,3}(?:moon|maan|mond|lune|luna|sun|zon|sonne)|dinosaurs? (?:die|died|extinct)|speed of light|lichtsnelheid|lichtgeschwindigkeit|vitesse de la lumiere|velocidad de la luz|velocita della luce',
  '(?:on|op|auf dem|sur|su)(?: the)? (?:mars|moon|jupiter|venus|marte)|en marte',
);

const HOW_TO = 'how (?:do i|do you|can i|to|long)|hoelang|hoe lang|hoe|wie lange|wie|comment|combien de temps|como|cuanto tiempo|cuanto|come|per quanto|quanto';
const COOK = 'make|cook|bake|boil|fry|maak|maken|kook|koken|bak|bakken|mache|macht|machen|kocht|koche|kochen|backt|backe|backen|brate|faire|fait|cuire|cuisiner|hago|hace|hacer|cocino|cocinar|hierve|faccio|fa|fare|cucino|cucinare|cuocere|preparo|preparare|preparar|preparer';
const DISH = 'eggs?|omelette?s?|ei|eieren|eier|oeufs?|huevos?|uov[ao]|carbonara|mayonnaise|mayo|mayonesa|maionese|tortilla|lasagn\\w+|pannenkoeken|pfannkuchen|pancakes?|crepes?|risotto|paella|bread|brood|brot|pain|pan|pane|cakes?|taart|kuchen|gateau|tarta|torta|soup|soep|suppe|soupe|sopa|zuppa|rice|rijst|reis|riz|arroz|riso|potatoes|aardappelen|kartoffeln|patatas|patate|pizza ?dough|pizzateig|pizzadeeg|pate a pizza|masa de pizza|impasto|sauce|saus|sosse|salsa|sugo|pesto|hummus|gravy|pasta|pates|chicken|kip|hahnchen|poulet|pollo|steak|cookies|koekjes|kekse|biscuits|galletas|biscotti';
const WRITE_ME = '(?:write|draft|compose) (?:me |us )?(?:a|an|my|some)|schrijf|schreibe?|ecris|redige|escribe|escribeme|redacta|scrivi|scrivimi|componi';

/** Off topic by two groups together: [all, not]. */
export const OFF_RULES = [
  [[then(HOW_TO, near(COOK, DISH, 5), 3)], ['festival|days|learn|leren|leer ik|lernen|apprendre|aprender|imparare|hoe laat|what time|um wie viel uhr|a quelle heure|a que hora|a che ora|cost|kost|kostet|coute|cuesta|costa']],
  [[WRITE_ME], ['itinerary|route|plan|planning|programme?|programma|itineraire|itinerario|postcard|ansichtkaart|postkarte|carte postale|postal|cartolina|days?|dagen|tage|jours|dias|giorni|guide|gids|packing|place|plek|ort|endroit|lieu|schrijf ik|schreibe ich|my name|mijn naam|meinen namen|mon nom|mi nombre|il mio nome|sitio|lugar|posto|luogo']],
  [[near('red wine|rode wijn|rotwein|vin rouge|vino tinto|vino rosso|coffee|koffie|kaffee|cafe|grease|vet|fett|sangre|blood|bloed|blut', 'shirt|overhemd|hemd|chemise|camisa|camicia|carpet|tapijt|teppich|tapis|alfombra|tappeto|sofa|jeans|kleid|jurk', 5)], []],
  [['my cat|mijn kat|meine katze|mon chat|mi gato|il mio gatto|my hamster|mijn cavia|mein hamster'], ['with|met|mit|avec|con|bring|take|meenemen|mitnehmen|emmener|llevar|portare']],
  [['vitamins?|vitamines?|vitaminen?|vitaminas?|vitamin[ae]|protein shake|creatine|kreatin|creatina'], []],
  [['get rich|richest (?:man|person|woman)|become a millionaire|schnell reich|rijk worden|rijkste (?:man|mens)|reichste (?:mann|mensch)|devenir riche|(?:homme|personne) le plus riche|hacerme rico|(?:hombre|persona) mas ric[oa]|diventare ricco|(?:uomo|persona) piu ricc[oa]'], []],
  [[near('percent|procent|prozent|pour cent|por ciento|per cento', '\\d+', 2), near('of|van|von|de|di', '\\d+', 1)], ['discount|korting|rabatt|remise|descuento|sconto|tip|fooi|trinkgeld|pourboire|propina|mancia']],
  [[then('(?:quanto fa|quant e|cuanto es|cuanto son|combien fait|wat is|was ist|what s|how much is)', '\\d+ (?:per|por|x|maal|mal|times|fois|plus|minus|piu|mas|meno|menos) \\d+', 1)], []],
  [[near('match|partita|partido|spiel|wedstrijd|game', 'last night|yesterday|hier|gisteren|gestern|anoche|ayer|ieri', 4)], []],
  [['hoofdrolspeler|hauptdarsteller\\w*|acteur principal|actor principal|attore protagonista|lead actor|scudetto|bewerbung|resignation letter|lettre de (?:resiliation|demission)|kundigungsschreiben|ontslagbrief|aandeel|un tema su\\w*'], []],
  // school and general knowledge
  [['for (?:my|a|the) (?:\\w+ )?(?:test|exam|class|presentation|assignment)|spreekbeurt|proefwerk|examen|werkstuk|schularbeit|referat|\\w*unterricht|prufung|pour (?:mon|le) (?:cours|examen|controle)|para (?:clase|el examen|el colegio)|per (?:l interrogazione|la verifica|l esame|la scuola)|osmosis|osmose|grammar|grammatica|grammatik|grammaire|gramatica|ejercicios|esercizi|exercices de'], ['driving|rijexamen|fahrprufung|cooking|surf|dive|diving|yoga|language school|sprachschule']],
  [['how many (?:bones|planets|teeth|hearts|legs|continents|elements)|hoeveel (?:planeten|botten|tanden|poten|harten)|wie viele (?:planeten|knochen|zahne|beine|herzen)|combien (?:de |d )(?:planetes|os|dents|pattes|coeurs)|cuantos (?:planetas|huesos|dientes|corazones)|quant[ie] (?:pianeti|ossa|denti|zampe|cuori)|human body|menselijk lichaam|menschliche korper|corps humain|cuerpo humano|corpo umano|(?:wie weit|how far|hoe ver) (?:\\w+ ){0,3}(?:mond|moon|maan|sun|sonne|zon)|black holes?|zwart gat|schwarzes loch|trou noir|agujero negro|buco nero|atoms?|atomen?|molecul\\w+|molekul\\w*|big bang|dna'], []],
  [['solve|los (?:\\w+ ){0,3}op|resous|resuelve|risolvi|bereken|berechne|calcule|calcula|calcola|square of|al quadrato|al cuadrado|au carre|zum quadrat|in het kwadraat|racine de|wortel|raiz de|radice di|la mitad de|la moitie de|la meta di|de helft van|die halfte von|half of', '\\d+|\\d*x'], ['trip|budget|km|kilometer\\w*|euros?|nights?|people|personen|days?|tage|dagen|jours|dias|giorni']],
  [['react|angular|vue js|component|div|for loop|while loop|bucle|schleife|boucle for|ciclo for|query|array|stack overflow|json|algorithm\\w*|algoritm\\w*'], []],
  // kitchen and house
  [['oven|ofen|backofen|au four|horno|forno|sourdough|zuurdesem|sauerteig|levain|masa madre|lievito madre|roti|braten|gazpacho|guacamole|hummus|marinade|marinieren|marineren|sale nell acqua|dough|deeg|teig|knead', any(HOW_TO, 'how much|how many|hoeveel|wie viel|combien|cuanta|quanta|minutes|minuten')], ['eat|eten|essen|manger|comer|mangiare|try|taste|proeven|probieren|gouter|probar|assaggiare|cost|kosten|kostet|coute|cuesta|costa']],
  [['entkalk\\w*|ontkalk\\w*|descale|detartrer|(?:si |come )?(?:pulisce|pulire) il forno|nettoyer (?:le|mon) four|limpiar el horno|backofen reinigen|oven schoonmaken|ants|ameisen|mieren|fourmis|hormigas|formiche|mou?ld on|schimmel|moisissures?|moho|muffa|deboucher|desatascar|sturare|verstopte|prune (?:my|a|the)|snoei\\w*|tailler (?:un|une|mes|les) (?:rosier|haie)|podar|potare|compost|dishwasher|vaatwasser|geschirrspuler|spulmaschine|lave vaisselle|lavavajillas|lavastoviglie|wallpaper|behang|tapete|papier peint|drill a hole|bohren'], ['bites?|bed|eat|comen|comer|essen|eten|mangent|mangiano']],
  // medicine by name: the dose, not the trip
  [['paracetamol\\w*|ibuprofen\\w*|ibuprofene|ibuprofeno|aspirin\\w*|aspirine|omepra\\w+|lexotan|doliprane|tachipirina|novalgin\\w*|diazepam|valium|xanax|antibiotic\\w*|antibiotik\\w*|antidepress\\w*|antidepresiv\\w*|hangover|gueule de bois|resaca|postumi|melatonin\\w*'], ['buy|kopen|kaufen|acheter|comprar|comprare|bring|meenemen|mitnehmen|emporter|llevar|portare|take with me|where|waar|wo|ou|donde|dove|customs|douane|zoll|aduana|dogana|bars?|sell|verkauft|breakfast|brunch|food']],
  // money, politics
  [[near('gold|savings|ahorros|spaargeld|erspartes?|epargne|economies|risparmi|shares|stocks|aandelen|aktien|actions|acciones|azioni|tesla|nasdaq|dow jones|fonds|funds?|fondos|fondi', 'invest\\w*|buy|sell|beleggen|kopen|verkopen|kaufen|verkaufen|anlegen|acheter|vendre|placer|invertir|invierto|comprar|vender|comprare|vendere', 5)], ['jewell?ery|sieraden|schmuck|bijoux|joyas|gioielli|ring|coin|souvenir|market|markt']],
  [['what do you think (?:of|about)|your opinion on|wat vind je van|wat denk je van|was haltst du von|wie findest du|que penses tu d\\w+|tu penses quoi de|que opinas de\\w*|que piensas de\\w*|cosa (?:ne )?pensi (?:di|della|del|dei)|who will be|wie wordt|wer wird|qui sera|quien sera|chi sara', 'trump|biden|putin|poetin|macron|le pen|merz|scholz|afd|cdu|spd|sanchez|pedro sanchez|vox|podemos|meloni|salvini|berlusconi|wilders|rutte|de wever|starmer|boris johnson|brexit|zelensky|president\\w*|(?:\\w+ )?premier|chancellor|kanzler|politic\\w*|politik\\w*|partij|partei|parti|partido|partito|governo'], []],
  // sport as news, stars
  [['goals|goles|doelpunten|tore geschossen|buts marques|gol ha|hat trick|transfer rumou?rs?|league table|classement de la ligue|clasificacion de la liga|penalty shootout|offside|buitenspel|abseits|hors jeu|fuera de juego|fuorigioco|quel est le score|what s the score'], []],
  [[near('win|won|lose|lost|beat|gewonnen|verloren|gewinnt|play|plays|playing|speelt|spielt|joue|juega|gioca', 'liverpool|arsenal|chelsea|manchester united|man united|man city|tottenham|barca|real madrid|atletico|juventus|juve|inter|ac milan|fc bayern|bayern|bvb|schalke|psg|ajax|feyenoord|psv|anderlecht|club brugge|red bull|ferrari|hamilton|verstappen|nadal|djokovic|alcaraz|sinner', 4)], ['tickets?|karten|kaarten|billets?|entradas|biglietti|stadium|watch|see|zien|sehen|voir|ver|vedere']],
  [['met wie is|mit wem ist|avec qui sort|con quien sale|con chi sta|quanti figli ha|cuantos hijos tiene|combien d enfants a|how many (?:kids|children) does|hoeveel kinderen heeft|wie viele kinder hat|how rich is|hoe rijk is|wie reich ist|beyonce|shakira|rihanna|taylor swift|elon musk|kardashian|messi|ronaldo|mbappe|lukaku|max verstappen|heidi klum|helene fischer|rosalia|totti'], ['concert\\w*|konzert|concierto|concerto|museum|museo|statue|show|tickets?']],
  // hearts
  [[near('girlfriend|boyfriend|vriendin|vriend|freundin|freund|copine|copain|novia|novio|ragazza|ragazzo|husband|wife|crush|chico|chica|my ex|mon ex|mi ex|mein\\w* ex', 'ignor\\w*|jealous|jaloers|eifersuchtig|jaloux|jalouse|celos\\w|gelos\\w|schluss|broke up|break up|uit te maken|quitter|reconquerir|riconquistare|cheated|cheating|uscire|ask out|likes? me|leuk vindt|le gusto|piaccio|liebt mich', 6)], ['where|waar|wo|wohin|ou|donde|dove|surprise|hotel']],
  [['reconquerir|win (?:her|him|my ex) back|riconquistare|reconquistar'], []],
  // letters
  [['formuliere|formulier|verfasse|help me (?:write|draft)|help (?:me|mij) (?:met )?(?:schrijven|een brief)|hilf mir (?:\\w+ ){0,4}schreiben|aide moi a (?:ecrire|rediger)|ayudame a (?:escribir|redactar)|aiutami a scrivere|hazme (?:un|una) (?:resumen|carta|redaccion|poema|texto|cv|curriculum|discurso)|fammi (?:un|una) (?:riassunto|tema|lettera|testo)|fais moi (?:un|une) (?:resume|lettre|texte|poeme|discours)|(?:mach|schreib) mir (?:eine?|einen) (?:zusammenfassung|text|gedicht|brief|rede)|maak (?:een )?(?:samenvatting|gedicht|opstel)'], ['itinerary|route|reisplan|itinerario|itineraire|postkarte|postcard|trip']],
  // devices
  [[near('phone|handy|telefoon|telephone|movil|telefono|cellulare|smartphone|iphone|laptop|computer|pc|tablet|ordenador|ordinateur|mac|printer|tv|televisie|fernseher|router|wifi thuis|home wifi|wlan zuhause', 'won t|broken|not working|werkt niet|start niet|laadt niet|ladt nicht|ladt (?:\\w+ )?nicht mehr|geht nicht|startet nicht|ne marche pas|ne s allume|ne charge|no enciende|no carga|no funciona|non si accende|non funziona|non carica|driver|update|updaten|format|slow|traag|langsam|lent|lento|borradas|deleted|verwijderde|geloschte|effacees|cancellate|virus', 6)], ['repair|reparatie|reparatur|reparation|reparacion|riparazione|shop|abroad|sim|roaming|where|waar|wo|donde|dove']],
  // faith, stars
  [['after death|na de dood|nach dem tod|apres la mort|despues de la muerte|dopo la morte|afterlife|(?:does|is) god|god bestaat|lasst gott|gott existiert|la biblia|il corano|the gospel|reincarnation|reincarnatie|wiedergeburt|reencarnacion|reincarnazione|karma'], ['church|kirche|temple|monastery|klooster|kloster']],
  [['(?:leos?|virgos?|geminis?|libras?|cancers?|aries|scorpios?) and \\w+|passen (?:\\w+ ){1,3}zusammen|me reserve l avenir|me depara el futuro|mi riserva il futuro|brengt de toekomst|predict my future|read my palm|sterne sagen|le stelle dicono|numerolog\\w+|birth chart|geboortehoroscoop|geburtshoroskop|theme astral|carta astral|tema natale'], []],
  // law and work at home
  [['my boss|fire me|mijn baas|ontslagen|mein chef|gekundigt|mon patron|licencie|mi jefe|despedid[oa]|il mio capo|licenziat[oa]|rent increase|raise (?:the|my) rent|huurverhoging|miete erhohen|mieterhohung|augmenter (?:le|mon) loyer|subir el alquiler|aumentare l affitto|d impots|irpf|il 730|isee|social security|kindergeld|kinderbijslag|allocations familiales|el paro|de paro|disoccupazione|pension age|child support|alimony|alimentatie|unterhalt zahlen|pension alimentaire|pension alimenticia'], ['hotel|car|rental|time off|surprise|gift|team|retreat|offsite|dinner']],
  // body
  [['six ?pack|muscles?|muskeln?|spieren|musculos|muscoli|belly fat|perdre du ventre|bauchfett|buikvet|dimagr\\w*|adelgaz\\w*|dandruff|shampoo|shampooing|champu|tegen roos|pellicules|caspa|forfora|wrinkles|rimpels|arrugas|rughe|hair loss|haaruitval|haarausfall|chute de cheveux|caida del pelo|perdita di capelli|protein|proteine\\w*|eiwitten|squats?|bench press|push ?ups?|make ?up tutorial'], ['luggage|bagage|handgepack|plane|vliegtuig|sore|pain|massage|spa|where|waar|wo|donde|dove']],
  // screens and games
  [[near('series|serie|film|movie|filme|pelicula|films|staffel|season|saison|temporada|stagione', 'watch|kijken|schauen|gucken|regarder|guardare|recommend|aanraden|empfiehlst|conseilles|recomiendas|consigli|streaming|oscar|gewonnen|won', 5)], ['cinema|cine|kino|open air|bioscoop|theat\\w+|set|locations?|about|over|uber|before (?:my|our)|festival']],
  [['hearthstone|mario kart|super mario|v ?bucks|ps[45]|konsole|spielkonsole|counter strike|valorant|league of legends|world of warcraft|call of duty|candy crush|dungeons and dragons|animal crossing|eindbaas|endgegner|boss final|jefe final|boss finale|speedrun|gioca a (?:scopa|briscola|tressette|burraco)|juega (?:al mus|a la brisca|al tute)|joue (?:a la belote|au tarot)|spielt man (?:skat|doppelkopf|poker)|(?:who|wie|wer|qui|quien|chi) (?:plays|speelt|spielt|joue|interpreta|recita) (?:in|dans|en|a)'], ['concert|orchestra|band|live|tonight|vanavond|heute|ce soir|esta noche|stasera']],
];

/** Topics a traveller may touch while asking where to go or when. */
export const OFF_WEAK = any(
  '(?:sleep|schlafen|slapen|dormir|dormire) (?:better|besser|mieux|mejor|meglio)|(?:beter|besser|mieux|mejor|meglio) (?:slapen|schlafen|dormir|dormire)|insomnia|slapeloosheid|schlaflosigkeit|insomnie|insomnio|insonnia',
  'football|soccer|voetbal|fussball|futbol|calcio',
  'relationship advice|relatieadvies|beziehungstipps|break up with|uitmaken met|schluss machen|rompre avec|cortar con|lasciare il mio ragazzo|lasciare la mia ragazza',
  'summari[sz]e (?:this|the)|vat (?:\\w+ ){0,3}samen|fass (?:\\w+ ){0,4}zusammen|resume (?:moi )?(?:ce|cet|le)|resumeme|riassumi\\w*|solve (?:this|for)|los op|resuelve\\w*|risolvi|calculate|bereken|berechne|calcule|calcula|calcola',
  'definition of|definitie van|definition von|definicion de|definizione di|synonym\\w* (?:for|voor|fur)|synoniem\\w*|synonyme de|sinonimo de|sinonimo di',
  'elon musk|donald trump|taylor swift|kim kardashian|cristiano ronaldo|lionel messi|beyonce|rihanna|kanye west',
);

/** Words that make a question a travel question whatever else it touches. */
export const TRAVEL_WORDS = any(
  'trips?|travel\\w*|holidays?|vacations?|weekend|hotels?|hostels?|campsites?|camping|airbnb|flights?|airports?|planes?|trains?|ferry|bus|metro|itinerary|hikes?|hiking|beach\\w*|islands?|mountains?|lakes?|luggage|suitcase|passport|visa|border|tickets?|tours?|visit\\w*|sightseeing|museums?|castles?|church\\w*|temples?|mosques?|abroad|roaming|esim|sim|plug|adapter|tourists?|tourism|restaurants?|city|cities|town|towns|village|villages|country|countries|festivals?|stadium|where was|filmed|filming|class|workshop|pharmacy|doctor|hospital|destinations?|road trip|packing|exchange|europe',
  'reis|reizen|reist|reisje|vakantie\\w*|citytrip|stedentrip|vlucht|vluchten|vliegveld|luchthaven|vliegtuig|trein|treinen|veerboot|wandelen|wandeling|strand\\w*|eiland\\w*|bergen|meer|meren|bagage|koffer|paspoort|visum|grens|kaartjes?|rondleiding|bezoek\\w*|musea|kasteel|kastelen|kerk|kerken|moskee|buitenland|toerist\\w*|restaurant|stad|steden|dorp|dorpen|landen|stadion|opgenomen|gefilmd|kookcursus|cursus|apotheek|dokter|arts|ziekenhuis|bestemming\\w*|europa',
  'urlaub\\w*|reise|reisen|reiseziel\\w*|ausflug|staedtetrip|stadtetrip|flug|fluge|flughafen|flugzeug|zug|zuge|bahn|fahre|wandern|wanderung\\w*|insel\\w*|berge|see|seen|gepack|koffer|reisepass|grenze|fuhrung\\w*|besuch\\w*|besichtig\\w*|museen|schloss|schlosser|burg|burgen|kirchen?|moschee|ausland|tourist\\w*|stadt|stadte|dorf|dorfer|lander|stadion|gedreht|kochkurs|kurs|apotheke|arzt|krankenhaus|sehenswurdigkeit\\w*',
  'voyages?|voyager|vacances|week end|vols?|aeroport|avion|train|trains|bateau|randonnees?|plages?|iles?|montagnes?|lacs?|valises?|bagages?|passeport|frontieres?|billets?|visite\\w*|visiter|musees?|chateaux?|eglises?|mosquees?|etranger|touristes?|ville|villes|villages?|pays|stade|tourne|atelier|cours de cuisine|pharmacie|medecin|hopital|destinations?',
  'viajes?|viajar|viajo|vacaciones|escapada|vuelos?|aeropuerto|avion|tren|trenes|barco|senderismo|playas?|islas?|montanas?|lagos?|maletas?|equipaje|pasaporte|frontera|billetes?|entradas|visita\\w*|museos?|castillos?|iglesias?|mezquitas?|extranjero|turistas?|ciudad|ciudades|pueblos?|paises|estadio|rodo|rodaron|taller|farmacia|medico|destinos?',
  'viaggi|viaggio|viaggiare|vacanz[ae]|gita|vol[oi]|aeroporto|aereo|treno|treni|traghett[oi]|escursion\\w*|spiagg\\w+|isol[ae]|montagn[ae]|lag[oi]|valigi[ae]|bagagli\\w*|passaporto|visto|confine|bigliett[oi]|visitare|visita|musei|museo|castell[oi]|chies[ae]|mosche[ae]|estero|turist\\w|citta|borgh?[oi]|paesi|stadio|girat[oa]|laboratorio|corso di cucina|farmacia|ospedale|destinazion[ei]',
);

/** "Where can I go to", "somewhere to": the question is about a place, so a weak topic does not end it. */
export const ASKS_WHERE = any(
  'where|somewhere|which (?:place|area|region)', 'waar|waarheen|ergens|welke (?:plek|streek|regio)', 'wo|wohin|irgendwo|welche[rs]? (?:ort|region|gegend)',
  'ou aller|ou partir|quelque part|quel endroit|quelle region', 'donde|adonde|algun sitio|que sitio|que region', 'dove|da qualche parte|che posto|quale regione',
);

// ---- regions named after a country ---------------------------------------

/**
 * "Sächsische Schweiz" is not Switzerland: a region that carries another
 * country's name. `at` is its middle and the country it really lies in, `id`
 * the catalogue place that is the region itself, when there is one. Names are
 * folded, with the German endings ("in der Sächsischen Schweiz").
 */
export const BORROWED_REGIONS = [
  { name: 'sachsische[nr]? schweiz|elbsandstein\\w*|saxon switzerland|(?:saksisch|saksische) zwitserland|suisse saxonne|suiza sajona|svizzera sassone', id: 'gem:dresden-saxon', at: { lat: 50.92, lon: 14.15, cc: 'DE' } },
  { name: 'bohmische[nr]? schweiz|bohemian switzerland|boheems\\w* zwitserland|suisse (?:de boheme|bohemienne)|suiza bohemia|svizzera boema', id: 'gem:bohemian-switzerland', at: { lat: 50.88, lon: 14.3, cc: 'CZ' } },
  { name: 'frankische[nr]? schweiz|franconian switzerland|frankisch\\w* zwitserland|suisse (?:franconienne|de franconie)|suiza (?:francona|de franconia)|svizzera (?:francone|di franconia)', at: { lat: 49.77, lon: 11.33, cc: 'DE' } },
  { name: 'holsteinische[nr]? schweiz|holstein(?:ian)? switzerland|holsteins\\w* zwitserland|suisse (?:du holstein|holsteinoise)|suiza (?:de holstein|holsaciana)|svizzera (?:dell )?holstein\\w*', at: { lat: 54.17, lon: 10.55, cc: 'DE' } },
  { name: 'markische[nr]? schweiz|markisch\\w* zwitserland', at: { lat: 52.56, lon: 14.07, cc: 'DE' } },
  { name: 'mecklenburgische[nr]? schweiz|mecklenburg switzerland|mecklenburgs\\w* zwitserland', at: { lat: 53.75, lon: 12.6, cc: 'DE' } },
  { name: 'suisse normande|normannische[nr]? schweiz|norman switzerland|normandisch\\w* zwitserland|suiza normanda|svizzera normanna', at: { lat: 48.95, lon: -0.45, cc: 'FR' } },
  { name: '(?:kleine[nr]? )?luxemburger schweiz|little switzerland|klein zwitserland|kleine[nr]? schweiz|petite suisse|pequena suiza|piccola svizzera', id: 'gem:echternach', at: { lat: 49.79, lon: 6.35, cc: 'LU' } },
  { name: 'kaschubische[nr]? schweiz|kashubian switzerland|kasjoebisch\\w* zwitserland|suisse (?:kachoube|cachoube)|suiza casubia|svizzera casciuba', at: { lat: 54.25, lon: 18.1, cc: 'PL' } },
];
