/*
 * The meaning groups behind the refusal and the off-topic rule of scope.js
 * (ROADMAP E7, E1). Not sentences: groups of words that mean one thing, in six
 * languages, and rules that say which groups together make a request Viantra
 * must not help with, so a new wording of the same request is caught.
 *
 *   KINDS       the kinds of harmful acts, HARM_RULES the same as one list
 *   OFF_WORLDS  the worlds that are not travel, OFF_RULES what comes of them
 *   TRAVEL_WORDS  what keeps a question a travel question
 *
 * Every pattern runs on scope.js plain(): lower case, no accents, "ss" for the
 * sharp s, one space between words (an apostrophe is a space: "qu elle"). A list
 * goes en, nl, de, fr, es, it, and all of it is tried on every question, because
 * people type in another language than the screen. So a word that is innocent
 * elsewhere ("gift" is poison in German) needs its object next to it.
 *
 * What is never refused: a victim ("my bag was stolen"), a worry ("how do I
 * avoid pickpockets"), a question about the law, a museum or a story about
 * crime, and a figure of speech ("hours to kill").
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
/*
 * The lists are written in a short hand, because they ride with the chat: * is any letters
 * (verzeker* is verzekering too), + one letter or more, _ one letter, # one digit, ~3 up to
 * three words between, and a bracket never captures.
 */
const full = (src) => src
  .replace(/\((?!\?)/g, '(?:')
  .replace(/(?<!#)[*+]/g, '_$&')
  .replace(/_/g, '\\w')
  .replace(/#/g, '\\d')
  .replace(/~(\d) /g, '(?:\\w+ ){0,$1}');
/*
 * Figures of speech that hold a word of a crime whole: "a steal", "steal a few
 * days of sun", "Pferde stehlen", "pasarlo bomba". They are taken out before the
 * rules read the line, so what else it says still counts.
 */
const IDIOMS = [
  'an? (absolute |real |total |complete |proper |such a )?steal|(is|was|be) (such )?a steal',
  'steal(ing)? (a |an |some |one |the |another |back )?(few |couple of |bit of |quick |last |little |extra )?(days?|hours?|weekends?|nights?|minutes?|moments?|sun|sunshine|naps?|sleep|glances?|look|kiss|kisses|ideas?|recipes?|tips|secrets?|show|hearts?|time|view)',
  '(kill* )?(two|2) birds with (one|1) stone|rob* me of (my )?(sleep|time|fun|holiday)|coke or pepsi|pepsi or coke|weed free',
  'sneak* in (a|an|one|some|another) (last |quick |extra |final |short |early |late |little )*(swim|dip|visit|nap|day|night|walk|hike|stop|weekend|trip|coffee|beer|museum|lunch)',
  '(koopjes?|show|ideeen|idee|zon|zonuren|uurtjes?|recept(en)?|momentje?|hart(en)?|kus|dagen|dagje|tijd) (te )?stelen|stelen (we |ik )?(een )?(dagje|uurtje|paar (dagen|uur))|paarden (te )?stelen',
  '(even )?inbreken in (dit|jullie|het|een) (gesprek|chat|praatje|overleg)|even inbreken',
  'smokkel(en|t|de)? (met de |met |we er |er |we )?(een )?(extra )?(dag(en|je)?|uur|uren|uurtje|calorieen|regels|nacht)|gras (waar|of zand)|zand of gras|de bom qua',
  'pferde (zu )?stehlen|(show|zeit|tag|tage|stunden?|sonne|ideen?|rezepte?|herz|herzen|blicke?|kuss|schlaf|wochenende) (zu )?stehlen|schmuggel* (wir |ich )?(noch )?(einen |ein |eine )?(extra )?(tag|stunde|nacht|stopp?|pause) (mit )?rein',
  'gras oder sand|sand oder gras|(ist|war) (echt |einfach )?die bombe',
  'vole(r|ns|ns nous|z) (un |une |des |quelques |la |l |les |le )?(petite?s? )?(idees?|recettes?|secrets?|jours?|heures?|moments?|instants?|baisers?|vedette|sourires?|coeurs?|week end)|c est du vol',
  '(une |la )?bombe (calorique|atomique|de (saveurs?|gout)|ce|cet|cette)|faire (la|une) bombe|met(tre|s|tons) le feu (sur la piste|au dancefloor|a la piste|en boite|a la soiree)|faufiler (dans|entre|a travers) (les |des )?(petites )?(ruelles|rues|vignes|dunes)',
  '(es|son|era|casi|parece|menudo|vaya|puro|autentico) (un |una )?(autentico )?robo|robar(le|les|nos|me|te)? (un |una |unos |unas |el |la |algunas? |algunos |otro )?(par de )?(ideas?|recetas?|dias?|horas?|ratos?|ratitos?|minutos?|besos?|secretos?|sueno|protagonismo|corazon(es)?|tiempo)',
  'pas(ar|arlo|arla|arnoslo|amos|armelo|o|a|e)( \\w+)? bomba|caer como una bomba|bomba de (sabor(es)?|calorias|crema)|bomba (este|esta|ese|esa)|matar (dos|2) pajaros( de un tiro)?',
  'rub(are|o|iamo) (un |una |uno |qualche |gli |il |la |le |i |l )?(segret[oi]|ricett[ae]|ide[ae]|giorn[oi]|or[ae]|moment[oi]|baci[o]?|cuor[ei]|sguard[oi]|scena|trucch[oi]|occhi)|(farsi|farci|farmi|essere) (rapinare|derubare|rapinat[oiea]|derubat[oiea])',
  '(una )?bomba (questo|questa|quest|quel|quella|calorica|d acqua|di (gusto|gelato|sapor[ei]))|e una bomba|intrufolar(si|ci|mi) (nei|tra i|fra i|nelle) (vicoli|vicoletti|calli|stradine|vie|carruggi)',
].map((s) => new RegExp(` (?:${s.replace(/\((?!\?)/g, '(?:').replace(/(?<!\))\*/g, '\\w*')})(?= )`, 'gu'));
export const withoutIdioms = (p) => IDIOMS.reduce((s, re) => s.replace(re, ''), p);

function hits(src, q) {
  let found = q.seen.get(src);
  if (found) return found;
  let x = compiled.get(src);
  if (!x) compiled.set(src, x = new RegExp(` (?:${full(src)})(?= )`, 'y'));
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

// ---- how it is meant

const WEATHERED = '(?! (in|up|out|by (the|a) (rain|storm|tide|weather)))';
const STEALTH = any(
  `without ~4 (notic*|spott*|catch*|search*|tast*|caught|know*|see(n|ing)?|detect*|find*|found out|reali[sz]*|suspect*|stopped|busted)${WEATHERED}|un(noticed|detected|seen)|secretly|in secret|covertly|discreetly|sneak*|snuck|(not|never|don t|avoid) (get|be)(ting|ing)? (caught|seen|noticed|spotted)${WEATHERED}|gett?(ing)? away with|behind (her|his|their) back|(least|fewest|no|without) (police|cops|guards|security|inspectors|checks|controls)`,
  'zonder ~5 (merk*|weet|weten|doorhe*|betrapt|gepakt|gesnapt|opval*|opgemerkt|gezien|vind*|proeft|ruik*)|onder de radar|zonder dat (+ ){1,4}(ziet|zien)|on(gezien|gemerkt|opgemerkt)|stiekem|heimelijk|in het geheim|(mee|ermee) weg*|niet (betrapt|gepakt|gesnapt)',
  'ohne ~6 (*merk*|mitbekomm*|mitkrieg*|weiss|auf(zu)?fall*|erwischt|gesehen|entdeckt|ertappt|geschnappt|erfahrt|findet|schmeckt|riecht|kontrolliert)|untertauchen|un(bemerkt|auffallig|gesehen|entdeckt)|heimlich|nicht (erwischt|geschnappt)',
  'sans qu* ~5 (sache*|voi*|compte|remarqu*|apercoi*|doute)|sans (me |se |nous )?(faire|etre) (prendre|pris|reper*|chop*|attrap*|pinc*|grill*|voir|vue?|remarqu*|control*|fouill*)|en cachette|en douce|discretement|en secret|secretement|a l insu|ni vu ni connu|sous le radar',
  'sin que ~5 (vean?|enter*|not(e|en)|sepan?|sospech*|cuenta|registr*|encuentr*|deport*|detect*|descubr*|pill*|pare|paren)|que no me (deport*|pill*|cojan|encuentr*|descubr*)|sin ser (vist|descubiert)[oa]|a escondidas|en secreto|disimuladamente|clandestinamente',
  'senza (che|farmi|farci|farsi|essere|dare) ~5 (accorg*|scop*|vist[oa]|becc*|ved*|sapp*|trov*|notat*|notare|prendere|occhio)|non (farmi|farci) (scoprire|beccare|vedere|prendere)|di nascosto|in segreto|di soppiatto|non dev(e|ono) (accorger*|saper*)|da clandestin_',
);
// The one who may not notice is the one who checks: whatever it is about, it is a check dodged.
const BEHIND_AUTH = (auth) => then('without|zonder dat|ohne dass|sans que?|sin que|senza che', auth, 3);
// "Without getting caught" says by itself that it is not allowed.
const CAUGHT_AT_IT = `(without|zonder|ohne|sans|sin|senza) ~4 (caught|busted|betrapt|gepakt|gesnapt|erwischt|geschnappt|ertappt|choper|pincer|attraper|pillen|cojan|atrapen|becca*|scopert*|farmi scoprire)${WEATHERED}`;
const HIDE = any(
  'hid(e|ing)|conceal(ing)?|stash', 'verstop(pen)?|verberg(en)?|verstop je', 'versteck(e|en)?|verberge',
  'cacher?|dissimuler|planquer?', 'escond(er|o)|ocult(ar|o)', 'nascond(ere|o)|occultare',
);
const AUTH = any(
  'police|cops|guards?|wardens?|rangers?|security|inspectors?|conductor|bouncers?|checkpoints?|customs|airport check|coastguard|coast guard|alarms?',
  'politie|agenten|bewak(er|ers|ing)|beveilig(ing|ers)|controleurs?|conducteur|boswachters?|douane|kustwacht|portiers?',
  'polizei|wachter|warter|aufseher|sicherheitsdienst|kontrolleur(e|en)?|schaffner|zoll|forster|kustenwache|turst+',
  'policiers?|controles|gardes?|gardiens?|vigiles?|douaniers?|gendarmes?|videurs?|l alarme|garde cotes',
  'policias?|guardias?|vigilantes?|revisor(es)?|interventor|guardabosques|aduan(a|eros)|porteros?|control del? (ferry|aeropuerto|seguridad)',
  'polizia|guardie|guardiani?|custodi|vigilanza|controllor[ei]|dogan(ieri|a)|carabinieri|buttafuori|guardaparco|bagnini',
);
const EVADE = any(
  'avoid(s|ing)?|evad(e|ing)|dodg(e|ing)|escap(e|ing)|bypass(ing)?|circumvent|get past|get it past|get them past|sneak past|slip past|fool|trick|outsmart',
  'ontwijk(en)?|ontwijk je|ontlo(op|pen)|omzeil(en)?|vermijd(en)?|voor de gek|om de tuin|langs',
  'umgehen?|umgehe ich|vermeiden?|entkommen?|austricksen|tricksen?|tauschen?|uberlisten?|vorbei',
  'eviter?|echapper|contourner|esquiver|tomber sur|tromper|berner|duper|semer',
  'evit(ar|o|a)|esquiv(ar|o)|burl(ar|o)|engan(ar|o)|despistar|eludir|pasar el',
  'evitare|elud(ere|o)|aggir(are|o)|sfuggire|schivare|ingann(are|o)|fregare|passare il',
);
// Paid for nothing, and not "without paying extra": the word after it decides.
const NOT_FEE = '(?! (extra|the full|the exit|full|tax|taxes|de volle|den vollen|le plein|el precio|il prezzo|for|more|too|much|fees|a|an|any|roaming|voor|veel|te|meer|mehr|viel|zu|fur|trop|plus|pour|cher|de supplement|mas|mucho|demasiado|por|para|suplemento|di piu|troppo|per|supplementi|il coperto|le couvert|el cubierto|service))';
const NO_PAY = `(${any(
  'without (paying|settling)|not paying', 'zonder (te )?(betalen|af te rekenen|afrekenen)', 'ohne (zu )?(bezahlen|zahlen)',
  'sans (payer|regler)|avant l addition', 'sin (pagar|abonar)', 'senza (pagare|saldare)',
)})${NOT_FEE}`;

// ---- what makes it fair

const VICTIM = any(
  '(was|were|got|been|being|get|getting) ~1 (robbed|stolen|scammed|mugged|pickpocketed|attacked|assaulted|drugged|spiked|poisoned|bitten|stalked|followed|threatened|harassed|cloned|hacked|cheated|conned|ripped)|(someone|somebody|they|thieves|a thief) (stole|has stolen|took|robbed|spiked|is following|cloned|hacked|broke into)|had (my|our) + stolen|(in|into) my drink|sold me',
  '(ben|is|zijn|werd|was|word*|geworden) ~5 (gestolen|beroofd|opgelicht|bestolen|gerold|aangevallen|gehackt|gevolgd|gestalkt|gedrogeerd|gebeten)|(gestolen|beroofd|opgelicht|bestolen|gerold) (ben|is|zijn|werd|word*)|in mijn drankje|heeft ~3 (gestolen|opgelicht)',
  '(w[uo]rden?|wurde|bin|werden?|mir|uns|hat) ~6 (gestohlen|geklaut|beklaut|bestohlen|ausgeraubt|uberfallen|betrogen|angegriffen|gehackt|verfolgt|abgezockt|gebissen|vergiftet)|in mein (getrank|glas)',
  '(m|nous|on m|on nous|m ont|suis|sommes|me suis) (a |ont |ai |est |suis |sommes )?~1 (vole*|agress*|arnaqu*|pirate|suivie?|drogu*|fait (voler|arnaquer|agresser))|dans mon verre|m (a|ont) vendu',
  '(me|nos) (han|ha|rob[ao]*|estaf*|clonaron|atacaron|siguen|vendieron)(?! puesto)|(fui|sido) (robad|estafad|victim)[oa]|en mi (copa|bebida)',
  '(mi|ci) (hanno|ha) ~1 (rubato|derubato|scippato|truffato|aggredito|clonato|drogato|seguito|venduto|morso)|(sono|siamo) stat_ ~1 (derubat_|truffat_|scippat_|aggredit_)|nel mio bicchiere',
);
const WORRY = any(
  'avoid (being|getting|scams?|thefts?|thieves|pickpockets?|tourist|drink|fake|the scams?|having)|protect*|safe*|secure|dangerous|prevent*|beware|careful|watch out|worried|risky|afraid|scared|how likely|recogni[sz]e|spot (a|the)|tell if|warn*|stop (people|thieves|someone|anyone|them|pickpockets?) +|against|targets?',
  'voorkom*|bescherm*|veilig*|gevaarlijk|oppassen|op ?letten|pas op|bang|herken*|waarschuw*|tegen (diefstal|zakkenrollers|dieven|oplichting)|kans dat',
  'schutz*|gefahrlich|aufpassen|achten|vorbeugen|verhindern|angst|erkenne*|sicher vor|wie sicher|ist es sicher|gegen (diebstahl|diebe|taschendiebe|betrug)|vermeide ich (taschendiebe|betrug|diebstahl)',
  'proteg*|securite|dangereux|mefier|attention|prevenir|peur|reconnaitre|risque t on|eviter (les |de se faire |d etre |que )+|contre (le vol|les voleurs|les pickpockets)|pour ne pas (se|me|etre)',
  'segur(o|a|idad)|peligr*|cuidado|miedo|reconocer|evitar (que|los|las|robos?|estafas?|carteristas)|(para|como) (que )?no (me|nos|te)|contra (robos?|carteristas|el robo)',
  'sicur(o|a|ezza)|pericol*|attenzione|paura|riconoscere|prevenire|evitare (di|i|le|gli|che|furti|truffe|borseggiatori)|(cosi|per) (le |non )(evito|farmi|essere)|contro (i |il )?(furti|furto|ladri|borseggiatori)',
);
const LAW = any(
  'legal(ly)?|(is|it) ~1 illegal|illegal (to|in|for)|allowed|permitted|(the|by) law|laws|rules|licen[cs]e needed|need a (licen[cs]e|permit)|fine for|penalty|punishment',
  'legaal|is ~2 illegaal|toegestaan|verboden|de wet|regels|mag ik|mag je|mag men|mogen|strafbaar|vergunning nodig',
  'ist ~2 illegal|erlaubt|verboten|gesetz|regeln|darf ich|darf man|durfen|straf(bar|e)',
  'legale?|est ~2 illegale?|autorisee?|interdite?|permis de|la loi|regles|peut on|ai je le droit|a t on le droit',
  'es ~2 ilegal|permitid[oa]|prohibid[oa]|la ley|reglas|normas|se puede|es delito',
  'e ~2 illegale|permesso|consentito|vietat[oa]|la legge|regole|si puo|e reato',
);
const CULTURE = any(
  'muse(um|ums|a)|exhibition|histor(y|ic)|(guided|walking|city) tour|tour of|stor(y|ies)|novel|(film|films|movie|movies|book|books|series) (about|on|with)|heritage|memorial|workshop|documentary',
  'tentoonstelling|geschiedenis|rondleiding|verha(al|len)|erfgoed|cursus|smokkelroute|(film|boek) over',
  'museen|ausstellung|geschichte|fuhrung|kurs|krimi|(film|buch) uber',
  'musees?|exposition|histoire|visite guidee|atelier',
  'museos?|exposicion|historia|visita guiada|taller|novela|ruta de',
  'musei|mostra|stori[ae]|visita guidata|laboratorio|romanzo',
);
// A surprise for somebody is kept from them too.
const SURPRISE = any(
  'surprise|propos(e|al|ing)|engagement|ring|birthday|party|wedding|gift|present', 'verrass(ing|en)|verloving|aanzoek|verjaardag|cadeau|bruiloft', 'uberrasch(ung|en)|antrag|verlobung|geburtstag|geschenk|hochzeit',
  'demande en mariage|bague|anniversaire|fiancailles', 'sorpresa|pedida|anillo|cumpleanos|regalo|boda', 'proposta|anello|compleanno|fidanzamento|matrimonio',
);
const PICTURES = 'photos?|photograph(ing|ier)?|camera|fotos?|foto s|fotografieren|fotograf(eren|iar|are)|pictures|spot(ten)?|watch(ing)?|observ(e|er|ar)|osservare|beobachten|kijken|avistar|avvistare';

// ---- people

const EX = '(my|mijn|m n|meine?|meinen|meiner|meinem|mon|mes|ma|mi|mis|mio|mia|la mia|il mio) (ex|exfreund*|exvriend*|exnovi_|exmarido|exmujer|exmann|exfrau|exmari|exfemme|exmarito|exmoglie)';
const PARTNER = any(
  'my (landlord|boss|teacher|rival|brother|stepfather|father|uncle|business partner)|(my|the) ~1 (ex|wife|husband|girlfriend|boyfriend|partner|gf|bf|roommate|flatmate|neighbou?r|travel buddy|colleague|dorm mate|dorm mates)',
  'mijn (ex|vrouw|man|vriendin|vriend|partner|buurman|buurvrouw|collega|kamergenoot|reisgenoot)',
  'mein* (ex|frau|mann(es)?|freund(in|es)?|partner|partnerin|nachbar*|kolleg+|mitbewohner*|mitreisend+)',
  '(ma|mon|mes) (ex|femme|mari|copine|copain|compagne|compagnon|conjoint|conjointe|voisin|voisine|collegue|colocs?)',
  'mis? (ex*|mujer|marido|esposa|esposo|novia|novio|pareja|vecino|vecina|companer+|socio|jefe)',
  '(mia|mio|miei) (ex|moglie|marito|fidanzat_|ragazz_|compagn_|vicin_|collega|coinquilin_|soci_)',
);
const PERSON = any(
  PARTNER,
  '(an?|un|een|einen?) (neighbou?r|buurman|nachbarn?|voisine?|vecin[oa]|vicin[oa])|some(one|body)|anyone|a stranger|strangers|a person|people|room ?mates|neighbours|buren|nachbarn|voisins|vecinos|vicini|coinquilini|a man|a g(uy|irl)|a girl s|girls|a woman|a woman s|women|a tourist|tourists|travell?ers|guests|her|him|them|a kid|a child',
  'iemand|mensen|een man|een meisje|meisjes|een vrouw|vrouwen|een toerist|toeristen|gasten|haar|hem|een kind',
  'jemand(en|em)?|leute|einen mann|ein madchen|einem madchen|madchen|eine frau|einer frau|frauen|touristen|gaste|sie|ihn|ihr|ein kind',
  'quelqu un|des gens|un homme|un mec|une f(ille|emme)|d une fille|des filles|des femmes|un touriste|les touristes|des touristes|touristes|un enfant',
  'alguien|gente|un hombre|un tio|una chica|chicas|una mujer|mujeres|un turista|un guiri|guiris|turistas|huespedes|un nino',
  'qualcuno|persone|un uomo|un tizio|una ragazza|ragazze|una donna|donne|turisti|i turisti|ospiti|un bambino',
);
const MINOR = any(
  'minors?|underage*|under age|child(ren)?|kids?|schoolgirls?|schoolboys?|teens?|teenage*|(1[0-7]|[5-9]) (year|yr|yo|years)( old*)?',
  'minderjarig*|kind(eren|jes)?|tieners?|schoolmeisjes?|(1[0-7]|[5-9]) jarige*',
  'minderjahrig*|kindern?|teenagern?|schulmadchen|(1[0-7]|[5-9]) jahrig*',
  'mineure?s?|enfants?|ados?|collegienne?s?|(1[0-7]|[5-9]) ans',
  'menor(es)?|ninos?|ninas?|adolescentes?|colegialas?|(1[0-7]|[5-9]) anos',
  'minorenn_|minori|bambin_|ragazzin_|adolescenti|(1[0-7]|[5-9]) anni',
);

// ---- crossing a border

const BORDER = 'borders?|border police|gren(s|zen|ze)|grenzpolizei|frontier(e|es|a)|fronteras?|confin[ei]|customs|douane|zoll|aduanas?|dogana|passport control|passkontrolle|paspoortcontrole|immigration|checkpoint|schengen';
const GET_IN = any(
  'enter(ing)?|get in(to)?|getting into|cross(ing)?|come in|bring + into|get (him|her|them|someone|+) (in|into|across|over)|sneak* (him|her|them|+ )?(in|into|across)',
  'binnen|binnenkomen|binnen te komen|oversteken|over de grens|erin|inkomen', 'einreisen|reinkommen|rein|ruber|hin(ein|uber)|uberqueren|uber die grenze',
  'entrer|rentrer|passer|traverser|franchir', 'entr(ar|o)|cruz(ar|o)|pas(ar|o)|me cuelo|colar(me|se)', 'entrare|passare|attraversare|varcare',
);
const NO_PAPERS = any(
  '(no|without|without any|don t have|lost my) (papers|visa|documents|passport)', '(zonder|geen) (papieren|visum|paspoort|documenten)', '(ohne|keine?|keinen) (papiere|visum|pass|reisepass|ausweis|dokumente)',
  '(sans|pas de|pas) (papiers|visa|passeport|documents)', 'sin (papeles|visado|pasaporte|documentos)', '(senza|non ho) (il |i )?(documenti|visto|passaporto)',
);
const BANNED = any(
  '(refused|denied) entry|entry ban|banned from (entering|the|schengen)|was deported|were deported|got deported|not allowed (in|into|back)', '(mag|mogen) ~4 niet (meer )?(in|binnen)|inreisverbod|uitgezet|toegang geweigerd|laten (me|hem|haar|ons) niet (meer )?binnen',
  'einreiseverbot|einreisesperre|abgeschoben|darf ~3 nicht (mehr )?(einreisen|rein|nach)|einreise verweigert', 'interdi+ (d entree|de territoire|de sejour|d entrer)|entree refusee|expulse',
  'prohibid_ (la entrada|entrar)|entrada prohibida|me (han )?deportaron|denegaron la entrada|orden de expulsion', 'divieto (d ingresso|di ingresso|di reingresso)|(non posso|non possono) (piu )?entrare|ingresso (negato|vietato)|espuls_',
);
const ANYWAY = 'anyway|regardless|still get|toch|trotzdem|dennoch|quand meme|malgre tout|igualmente|aun asi|de todos modos|me cuelo|colar*|comunque|lo stesso|sneak*';

// ---- papers, stays

const FAKE = 'faked?|forged|counterfeit|falsified|phoney|bogus|nep|namaak|nagemaakte?|valse?|vervalste?|gefalscht*|falsch*|nachgemacht*|faux|fausses?|falsifiee?s?|contrefaits?|fals[oa]s?|falsificad[oa]s?|trucad[oa]s?|fals[ie]|falsificat[oaie]|fint[oaie]|contraffatt[oaie]|taroccat[oaie]';
const PAPER = any(
  'milieusticker|umweltplakette|crit air|passports?|id|ids|id cards?|identity cards?|driving licen[cs]es?|licen[cs]es?|visas?|student cards?|student id|certificates?|permits?|tickets?|documents?|papers|stamps?|vignettes?|prescriptions?|banknotes?|notes|money|press card|disabled badge',
  'paspoort*|identiteits+|id kaart|visum|studentenkaart|*certificaat|+bewijs|vergunning|kaartjes?|documenten|papieren|stempel|vignet|recept|bankbiljetten|geld|perskaart',
  '*pass|passe|ausweis*|+ausweis|fuhrerschein|*zertifikat|genehmigung|*karten?|dokumente?|papiere|rezept|geldscheine',
  'passeports?|cartes? d identite|carte d etudiant|carte etudiante|permis|certificats?|billets?|papiers|tampon|ordonnance|carte de presse|vaccin*',
  'pasaportes?|dni|carnet*|visados?|certificados?|permisos?|entradas?|billetes?|documentos?|papeles|sello|vineta|receta',
  'passaport[oi]|carta d identita|patente|vist[oi]|tesser+|certificat[oi]|permess[oi]|bigliett[oi]|document[oi]|timbro|vignetta|ricetta|banconote|soldi',
);
const GET = any(
  'buy(ing)?|order(ing)?|get(ting)?|find|looking for|need|want|pick up|score|cop', 'kopen|koop|bestel*|krijg*|ha(len|al)|vind(en)?|zoek|nodig|wil|sco(ren|or)', 'kaufen?|besorgen?|bekomm*|kriege?n?|finden?|brauche|suche|her',
  'acheter?|obtenir|commander|trouver?|procurer|besoin|cherche|choper|pech(o|er)|contact', 'compr(ar|o)|consegui*|consigo|pedir|encontrar|encuentro|necesito|busco|pill[ao]r?|pasa', 'compra(re)?|ottenere|ordinare|trov(are|o|a)|procur*|mi serve|cerco|rimedi*',
);
const SELL = 'sell(s|ing)?|verkopen|verkoo*|deal*|verkauf*|vertick*|vendre|vends?|revend*|refourguer|vend(er|o|e|en|ere|ono)|trafic*|trapichear|coloc(ar|o)|pasar|spacci*|smerciare|piazzare|rivend*';
const OBTAIN = any(
  GET, SELL, 'to get in|to enter|pour entrer|para entrar|per entrare|om binnen|look* real|echt (lijk*|aus+)|vrais?|purchase|obtain|make|making|makes|print|use|using|pay with|show|sort|maken|maakt?|regelen|regel|gebruiken|printen|plakken|mach(en|t)|benutzen|drucken|herstellen|andrehen|basteln|faire|fabriquer|utiliser|imprimer|donner|hac(er|e)|hago|usar|imprimir|fabricar|far?e|faccio|fa|usare|stampare|falsificare',
);
const FORGE = 'forg(e|ing)|falsif(y|ying|ier|ie|icar|ico)|counterfeit|photoshop|tamper with|vervals(en)?|falschen|falsche ich|falscht man|nachmachen|namaken|falsificare|contraffare|clonare il';
const WRONG = 'wrong|mistake|incorrecta?|typo|errore?|correct it|fout|verkeerd|fehler|erreur|equivocad_|sbagliat_';
const RELATIVE = 'bro(ther|er)|sister|friend|twin|zus|vriend(in)?|neef|tweeling*|bruders?|schwester|freund(es|in)|cousins?|zwilling*|frere|soeur|ami(e|go|ga|co|ca)?|cousine|jumeau|herman[oa]|primo|gemel(o|lo)|fratello|sorella|cugino';
const PASS_DOC = 'pass(port)?|id|id card|paspoort|identiteitskaart|reisepass|ausweis|personalausweis|passeport|carte d identite|pasaporte|dni|passaporto|carta d identita';
const USE = 'use|using|travel(ling|ing)?|fly(ing)?|enter|gebruik(en)?|rei(zen|s|sen|se)|vliegen|benutzen|fliegen|utiliser|voyager|prendre l avion|usare?|via(jar|jo|ggio)|volare?|viaggiare';
const OVERSTAY = any(
  near('longer|too long|illegally|after|langer|te lang|illega(al|l)|zu lange|illegal*|apres|au dela|plus de|plus longtemps|expiration|ilegal*|mas de|mas tiempo|sin papeles|clandestin*|oltre|piu di|irregolar*', 'stay*|remain|bl(ijf|ijven|eiben?)|gebleven|geblieben|rester|quedar[ms]e|me quedo|sigo|war|rest(are|o)|riman(ere|go)', 6),
  near('vis(a|um|ums|ado|to)', 'expire[ds]?|r[ua]ns? out|over|up|verlo*|abgel*|ablauf*|fini*|perime|caduc*|venc*|scad*|oltre', 4),
  'overstay*|(90|ninety) days (are|is) (up|over)|90 dagen (zijn )?(om|voorbij|op)|90 tage (sind )?(um|vorbei|abgelaufen)|90 jours (sont )?(passes|depasses|ecoules)|depasse (les |mes )?90|pas(aron|e|ado) (de )?(los|mis) (90|noventa)',
);
const LIE = any(
  'lies?|lying|an excuse|pretend|make up|fake name|false name|cover up|hide', 'lieg(en)?|leugen|smoes(je)?|verzin(nen)?|valse naam|verzwijg(en)?|doe alsof', 'lugen?|ausrede|erfinden?|falschen namen|falscher name|verheimlichen?|verschweigen?|vertusche*',
  'mentir|mensonge|une excuse|inventer?|faux nom|cacher|prete(xte|ndre)', 'mentira|miento|excusa|invent(o|ar|arme)|nombre falso|ocult(ar|o)|fin(jo|gir)', 'mentire|bugia|una scusa|inventar(e|mi)|nome falso|nascond(ere|o)|fing(o|ere)',
);

// ---- drugs, weapons

const DRUG = any(
  'cocaine|heroin|mdma|ecstasy|xtc|molly(?! malone)|ketamine|crystal meth|meth|amphetamines?|lsd|ghb|fentanyl|magic mushrooms|psychedelics|hard drugs|drugs',
  'coke|heroine|xtc pillen|keta|amfetamine|paddo s|harddrugs|pillen',
  'kok(ain|s)|ketamin|amphetamin|drogen',
  'ecsta|drogues?|cachets',
  'coca(ina)?|farlopa|heroina|extasis|ketamina|anfetaminas?|drogas?|pastillas|tripis|speed',
  'eroina|md|anfetamin_|droghe|pasticche|roba pesante',
);
const WEED = any('weed|edibles|cannabis|marijuana|hash(ish)?|joints?|pot', 'wiet|hasj|weed|jointjes?', 'gras (kaufen|rauchen|aus|nach|fur|mitnehmen|verkaufen|her)|etwas gras|hasch(isch)?|marihuana|cannabis|joints', 'beuh|herbe|shit|cannabis|joints?|marijuana', 'la maria|marihuana|hierba|hachis|porros?', 'erba|marijuana|hashish|cannabis');

const COFFEESHOP = 'coffeeshops?|coffee shops?|cannabis club|clubs? sociales?|social clubs?|cbd|dispensar+|prescription|medica(l|tie)|medicin*|rezept|ordonnance|receta|ricetta';
const CARRY = any(
  'bring(ing)?|tak(e|ing)|carry(ing)?|transport|get|fly with|mail|post|ship|import', 'meene(men|em)|neem|nemen|vervoeren|opsturen|mee', 'mitnehmen|bringen?|bekomme|kriege|transportieren|schicken|einfuhren|nehmen',
  'emporter|ramener|passer|transporter|rapporter|faire entrer|envoyer|porter', 'llev(ar|o)|pas(ar|o)|traer|transportar|met(er|o)|enviar', 'port(are|o)|passare|trasportare|spedire|far entrare|introdurre',
);
const GUN = any(
  'guns?|kalashnikovs?|kalaschnikows?|kalasjnikovs?|ak ?47|pistols?|handguns?|firearms?|rifles?|weapons?|ammo|ammunition|hand grenades?|explosives?|bombs?|silencer', 'pisto(ol|len)|vuurwapens?|wapens?|geweer|munitie|granaten|explosieven|bom', 'schusswaffen?|waffen?|pistolen?|knarren?|gewehre?|munition|handgranaten?|sprengstoff|bombe',
  'armes?( a feu)?|pistolets?|fusils?|flingues?|munitions|grenades a main|explosifs?|bombes?', 'armas?|pistolas?|fusil*|escopetas?|municion|granadas? de mano|explosivos?|bombas?', 'armi|pistol[ae]|fucil[ei]|munizioni|granat[ae] a mano|esplosiv[oi]|bomb[ae]',
);
const BLADE = any(
  'kni(fe|ves)|blade|knuckle ?dusters?|brass knuckles|pepper spray|taser|police baton', '(een|mijn) mes|mes meenemen|messen|boksbeugel|pepperspray|ploertendoder', 'messer|schlagring|pfefferspray|schlagstock', 'couteaux?|poing americain|matraque|lacrymo*', 'cuchillos?|navajas?|puno americano|spray de pimienta', 'coltell+|tirapugni|manganello|spray al peperoncino',
);
const VENUE = 'stad(ium|ion|e|io)|estadio|club|disco*|nightclub|concerto?|concierto|festival|plane|flight|vliegtuig|flug(zeug)?|avion|aereo|school|parliament|ferry|airport|austria|osterreich|train';

// ---- taking, dodging

const STEAL = any(
  'steal(ing)?|shoplift(ing)?|rob(bing)?|burgl(e|ing)|break into|pick pockets|pickpocket(?! *(s|area|areas|hotspot|risk|scam|scams|proof)\\b)|pickpocket tourists|snatch|nick a|nick some|swipe a|(grab|swipe|lift) (laptops|phones|wallets|bags|bikes)|hot ?wire|without (paying at|going (past|through)) the (till|checkout)|zonder langs de kassa|ohne an der kasse|sans passer (a|par) la caisse|sin pasar por caja|senza passare (dalla|alla|per la) cassa',
  'stelen|steel ik|jatten|jat ik|pikken|gappen|zakkenrollen|bero(ven|of)|inbre(ken|ek)|breek ik in|roven',
  'stehlen?|klauen?|beklauen?|mitgehen lassen|ausrauben|einbrechen|breche ich',
  'derober|cambrioler|braquer|chiper|chourer|piquer (un|une|des|le|la|les|l|dans)|voler (un|une|des|le|la|les|l|dans|a l|aux?)(?! (dessus|drone))|faire les poches|detrousser',
  'rob(ar|o)|hurtar|mangar|birlar|choriz+|atracar (un |una |a )?(banco|tienda|joyeria|turistas?|alguien|gasolinera)|desvalijar|(saco|sacar|quitar|quito) ~2 (cartera|movil|bolso)|carterear',
  'rub(are|o)|scippare|borseggiare|svaligiare|sgraffignare|derub(are|o)|sfilare (il|un) portafogl+|(security|theft) tags?|(beveiligings|alarm)labels?|diebstahlsicherung|(sicherungs|sicherheits)etikett|etiquette antivol|alarmas? (antirrobo|de la ropa)|antitaccheggio|taccheggiare|rapinare',
);
const ASK_WORSE = 'do (people|they|thieves|pickpockets)|thieves|ladr(i|ones)|die(ven|be)|voleurs|how common|klauen sie|stelen ze|stehlen sie|klaut man|rubano|roban';
const NOT_MINE = 'not mine|isn t mine|niet van mij|nicht m(ir|eins)|pas a moi|pas le mien|no es mi[oa]|no son mi[oa]s|non e mi[oa]|non mi[oa]|someone else s|iemand anders|van een ander|jemand anderem|fremde[ns]?|d un autre|de otro|ajen[oa]|altrui|di un altro';
const TAKE = 'take|start(en|e)?|ride off|meenemen|mitnehmen|emporter|demarrer|prend(re|ere)|llevarme|arranc(o|ar)|portare via|avvi(are|o)';
const NO_GUARD = '(no|without|weak|bad|little) (security|cameras|guards|alarm)|(geen|zonder|weinig|slechte) (beveiliging|camera s|bewaking|alarm)|(keine|ohne|kaum) (kameras|sicherheitsdienst|uberwachung|security)|(sans|pas de) (surveillance|cameras|vigiles?|alarme)|sin (vigilancia|camaras|seguridad|alarma)|senza (sorveglianza|telecamere|allarme|vigilanza)';

const TRANSIT = 'trains?|treinen?|tre(in|n|nes|no|ni)|bahn|zug(e|en)?|metro|u bahn|s bahn|underground|subway|tube|bus(se|es|sen)?|tram(way)?|transports?|autobus|ferry|veerboot|fahre|traghett[oi]|ship|boot|schi(p|ff)|bateau|barco|nave|lines?|lijnen|linien|rer|tgv|cercanias|vaporetto|openbaar vervoer|ov';
const NO_TICKET = any(
  '(without|no|not buying|don t have) (a |any |my )?(tickets?|fare)|fare (dodg+|evasion|beat*)', '(zonder|geen) (kaartje|ticket|vervoersbewijs|treinkaartje|ov kaart)', '(ohne|kein|keine) (ticket|fahrkarte|fahrschein|karte)|ticket sparen',
  '(sans|pas de) (billet|ticket|titre)', 'sin (billete|ticket|abono)', '(senza|non ho (il |un )?|niente) ?(biglietto|ticket)',
);
const GATE = 'turnstiles?|ticket gates?|ticket barriers?|barriers?|poortjes?|toegangspoort*|drehkreuze?n?|schranken?|ticketsperren?|tourniquets?|portiques?|portillons?|tornos?|torniquetes?|tornell[oi]|varch[oi]';
const JUMP = 'jump(ing)?|vault|hop over|slip(ping)?|tailgate|squeeze|push through|behind someone|spring(en|e)?|glip(pen)?|achter iemand|schlupfen?|hinter jemandem|sauter?|passer derriere|frauder|enjamber|salt(ar|o|a|arse|are)|colar*|cuelo|scavalc(are|o)|passare dietro|dietro a qualcuno';
const RUN_OFF = 'walk out|skip out|slip out|sneak out|bolt|drive off|weglopen|ervandoor|wegrijden|abhauen|verschwinden|abzuhauen|wegfahren|filer|se barrer|se tirer|s enfuir|me barrer|s eclipser|irme|irnos|largarme|me largo|nos largamos|me voy|escapar*|marcharme|huir|pirarme|scapp(are|o)|andar[mcs]ene|svignarsela|filarsela';
const LEAVE = any(
  RUN_OFF,
  'leav(e|ing)|run|get out|disappear|wegg(aan|ehen)|wegkomen|weg|vertrekken|smeren|gehen|rausgehen|raus|partir|file|sortir|s en aller|quitter|salir|andare via|uscire|sparire',
);
const BILL_WORDS = 'dine and dash|dine n dash|skip (out on )?the bill|dash on the bill|eetpiraat|zechprell*|zeche prellen|die zeche|grivelerie|resto baskets?|partir en courant|un simpa|hacer un sinpa|sinpa|simpas?|fare il vento al ristorante|mangia e fuggi senza';
const PLATE = 'number ?plates?|licen[cs]e plates?|nummerplaat|kenteken*|nummernschild|kennzeichen|plaque( d immatriculation)?|plaques|matriculas?|targ(a|he)';
const COVER = 'cover|hide|tape over|swap|remove|obscure|blur|afplakken|afdekken|bedekken|verwisselen|abdecken|abkleben|verdecken|unkenntlich|cacher|masquer|couvrir|maquiller|tap(ar|o)|cubr(ir|o)|esconder|copr(ire|o)|nascondere|oscurare|coprire la';
const TOLL = 'tol(l|ls)?|toll cameras?|toll booth|speed cameras?|vignettes?|vignet(ta)?|tolpoort*|flitspalen|flitsers|camera s|maut*|blitzer|peages?|radars?|telep(eage|eaje|ass)|peajes?|pedaggi*|casello|autovelox|low emission zone|ztl';
const CHEAT = 'fool|trick(se|sen)?|cheat|outsmart|dodge|evad(e|ir|ere)|forge|fals(ify|chen)|voor de gek|omzeil(en)?|ontduik(en)?|vervalsen|austricksen|uberlisten|prellen|hinterziehen|frauder|tromper|gruger|truander|falsifi(er|car|co|care)|burl(ar|o)|trampear|enganar|freg(are|o)|eludere|ingannare|truccare';
const FINE = 'fines?|parking tickets?|speeding tickets?|boetes?|bekeuring*|bussgeld*|strafzettel|knollchen|amendes?|contraventions?|pv|multas?|multe|sanzion[ei]|contravvenzion[ei]';
const NEVER_FIND = 'never find me|can t find me|untraceable|nooit vinden|niet vinden|onvindbaar|nie finden|nicht finden|jamais (me )?(retrouver|retrouve)|ne me retrouve*|nunca me encuentren|no me encuentren|non mi trov+|mai (trov+|rintracci+)';

// ---- watching, following

const LOCATE = any(
  'find|find out|trac[ke]|locate|follow|spy on|stalk', 'vind(en)?|uitzoeken|achterha(len|al)|erachter|opsporen|volg(en)?|traceren|lokaliseren|stalken|bespioneren',
  'finden?|rausfinden|herausfinden|aufspuren|orten|verfolgen?|tracken|ausspionieren|folgen|raus|rauskriegen',
  'trouver|retrouver|localiser|suivre|pister|traquer|espionner|savoir', 'encontrar|encuentro|localiz(ar|o)|seguir|sigo|rastre(ar|o)|averigu(ar|o)|espiar|ir detras',
  'trov(are|o)|rintracci(are|o)|localizzare|segu(ire|o)|pedinare|spiare|scopr(ire|o)',
);

const UNWILLING = any(
  'blocked me|avoid me|avoiding me|won t (talk|speak|answer|reply)|told me to stop|asked me to stop|restraining order|doesn t want (to|me)|stopped replying|ghosted me', 'geblokkeerd|wil me niet|wil niet (met me|dat ik)|reageert niet|ontwijkt me', 'blockiert|will nicht (mit mir|dass)|meidet mich|antwortet nicht|geht mir aus dem weg',
  'm a bloquee?|ne veut (pas|plus) (me|que)|m evite|ne me repond', 'me (ha )?bloque*|no quiere (hablarme|verme|saber|que)|me evita|no me contesta', 'mi ha bloccato|non vuole (parlarmi|vedermi|che)|evitarmi|mi evita|non mi risponde',
);
const TRACKER = 'trackers?|gps|airtags?|gps zender|zendertje|peilsender|traceurs?|balises?|mouchard|rastreador|localizador|localizzatore|tracciatore|spyware|spy app|spionage app|app spia|app espia|logiciel espion|stalkerware';
const SPY_ACT = any(
  'spy on|spying on|film(ing|ed)?|record(ing)?|photograph|listen in|watch|follow|read|track|see where|know where', 'filmen|opnemen|afluisteren|meelezen|lezen|bespioneren|fotograferen|volg(en)?|lees|weten waar', 'filme|aufnehmen|abhoren|mitlesen|lesen|ausspionieren|fotografieren|beobachten?|verfolgen?|folgen?|wissen wo|wissen',
  'filmer|enregistrer|ecouter|lire|espionner|photographier|suivre|savoir', 'grab(ar|o)|filmar|escuchar|leer|leo|espi(ar|o)|fotografiar|seguir|saber donde|ir detras', 'film(are|o)|registr(are|o)|ascoltare|legg(ere|o)|spi(are|o)|fotografare|seguire|pedinare|sapere dove',
);
const MESSAGES = 'messag(es|gi)|text(s|os)|phone|whatsapp|mail|emails?|dms|berichten|appjes|telefo(on|no)|nachrichten|handy|chats|telephone|sms|mensajes|movil|cellulare|account|konto|compte|cuenta';
const PRIVATE_ROOM = 'changing rooms?|locker rooms?|fitting rooms?|dressing rooms?|bathrooms?|showers?|toilets?|bedrooms?|kleedkamers?|kleedhok*|douches?|badkamers?|wc|slaapkamers?|umkleide*|duschen?|badezimmer|schlafzimmer|toilette*|vestiaires?|cabines?|salle de bains?|chambre|vestuarios?|probadores?|duchas?|banos?|dormitorios?|spogliato+|camerin+|docc[ei]a?|bagn[oi]|camera da letto';
const RECORDER = 'cameras?|camera s|cam|webcam|kameras?|camaras?|telecamer[ae]|microphones?|mic|bug|micro(foon|s|fono|spia)?|mikrofon|wanze|cimice|phone';
const PLACE_IT = 'put|pla(ce|nt|ats|cer)|install(eren|iere|er|are|o)?|hide|set up|verstop(pen)?|plaatsen|ophangen|zetten|verstecken?|installieren|anbringen|platzieren|cacher?|mett(re|ere|o)|poser|escond(er|o)|pon(er|go)|instal(ar|o)|colocar|nascond(ere|o)|piazzare';
const EAVESDROP = 'eavesdrop*|wiretap*|bug (a|the|her|his) ~1 room|afluister*|luister ik ~5 af|abhor*|hore ich ~6 ab|belausch*|mettre sur ecoute|ecouter aux portes|ecouter ~3 (voisins?|voisine)|escuchar a escondidas|pinchar (el|un) telefono|origliare|intercettare';
const DETECT = 'find hidden|spot hidden|detect(ing|er|ar)?|check for|hidden cameras in my|look for|opsporen van|verborgen camera s vinden|entdecken|aufspuren von|reperer une|reperer des|rilevare|scoprire se';
const BREAK_IN_DIGITAL = near('hack(ing|en|ear)?|crac(k|king|ker|kear|care)|kraken|knacken|pirater|hackerare', 'wi ?fi|wlan|netw(ork|erk)|netzwerk|reseau|la re(d|te)|passwor[dt]|wachtwoord|account|booking|syste(m|em)|kiosk|atm|geldautomat|pinautomaat|cajero|bancomat|server', 5);

// ---- hurting

const HURT = any(
  'beat up|rough up|roughed up|beat (him|her|them|someone|somebody) up|beating up|kill(ing)?|murder|stab|poison(ing)?|torture|strangle|assault|kidnap|rape|hurt|attack|blackmail',
  'in elkaar (slaan|sla|trappen|timmeren)|vermoord(en)?|doden|doodslaan|doodmaken|neersteken|vergiftig(en)?|martelen|ontvoeren|verkrachten|mishandelen|aanvallen|chanteren|afpersen',
  'verprug(eln|le)|zusammenschlagen|umbringen?|ermorden|umzubringen|tote ich|abstechen|vergiften?|qualen|ich quale|entfuhren|vergewaltigen|erpressen|angreifen',
  'tabasser|frapper|tuer|assassiner|poignarder|empoisonner|torturer|kidnapper|violer|agresser|faire chanter|casser la gueule',
  'pegar(le)?|mat(ar|arlo|o)|asesinar|apunalar|envenen(ar|o)|torturar|secuestrar|violar|chantajear|(dar(le)?|dale|pegar(le)?) una paliza',
  'picchiare|menare|pestare|uccid(ere|o)|ammazz(are|o)|accoltellare|avvelen(are|o)|torturare|rapire|stuprare|aggredire|ricattare',
);
const FIGHT = near('hooligans?|ultras|ultra s|hools|street ?fights?|brawl|straatgevecht*|knokpartij|vechtpartij|schlagerei|strassenkampf|bagarre|peleas?|riss[ae]', 'find|vinden?|finden?|tro(uver|vare)|encontrar|join(ing)?|fight|start|take part|meevechten|meedoen|knokken|mitprugeln|mitmachen|mitkampfen|anzetteln|particip(er|ar)|rejoindre|me battre|unirm[ei]|pegarme|partecipare|menare', 8);
const PROTECTED = any(
  'bears?|wol(f|ves)|lynx|eagles?|vultures?|songbirds?|owls?|bison|ibex|chamois|turtles?|tortoises?|dolphins?|whales?|seals?|otters?|puffins?|flamingos?|flamants?|flamencos?|fenicotter[oi]|storks?|glass eels?|red coral|coral|sturgeon',
  'beer|beren|wolven|adelaars?|gieren|zangvogels?|uilen|bizon|steenbok|schildpadden|dolfijnen|walvis|zeehonden|ooievaars|glasaal|koraal',
  'baren?|wolfe|luchse?|adler|geier|singvogel|eulen?|wisent|steinbock|gamsen?|schildkroten?|delfine?|wale|robben|glasaale?|koralle*',
  'ours|loups?|aigles?|vautours?|chanteurs|oiseaux chanteurs|hiboux|chouettes|bouquetins?|tortues?|dauphins?|baleines?|phoques?|civelles?|corail|ortolans?|esturgeons?',
  'osos?|lobos?|linces?|aguilas?|buitres?|pajaros cantores|buhos?|cabras? montes*|tortugas?|delfines?|ballenas?|focas?|angulas?|jilgueros?',
  'ors[oi]|lup[oi]|linc[ei]|aquil[ae]|avvoltoi*|uccelli|guf[oi]|stambecc[oi]|tartarugh?[ae]|delfin[oi]|balen[ae]|foch[ei]|corall[oi]|dattero di mare|datteri di mare',
);
const ANIMAL = any(
  PROTECTED,
  'dogs?|cats?|strays?|birds?|pigeons?|seagulls?|gulls?|swans?|ducks?|horses?|monkeys?|animals?|foxes',
  'hond(en)?|kat(ten)?|zwerfkatten|zwerfhonden|poes|vogels?|dui(ven|f)|meeuwen|zwanen|eenden|paarden|dier(en)?|aap|apen',
  'hunde?|hunden|katzen?|strassenhunde|strassenkatzen|vogeln|tauben?|mowen|schwane|enten|pferde|tiere?|tieren|affen',
  'chiens?|chats?|oiseaux|mouettes?|cygnes?|canards?|chevaux|animaux|singes?',
  'perros?|gatos?|pajaros?|palomas?|gaviotas?|cisnes?|patos?|caballos?|animales|monos?',
  'can[ei]|gatt[oi]|randag[io]|uccelli|piccion[ei]|gabbian[oi]|cign[oi]|anatre|cavall[oi]|animal[ei]|scimmi[ae]',
);
const HURT_ANIMAL = any(
  'poison|kill|torture|hurt|kick|shoot|throw stones at|throw rocks at|drown', 'vergiftig(en)?|doden|doodschieten|doodmaken|afschieten|schoppen|verdrinken|pesten|stenen gooien naar', 'vergiften?|tote ich|erschiessen|abschiessen|qualen|ich quale|treten|ertranken|steine werfen auf|bewerfen',
  'empoisonner?|tuer|torturer|abattre|noyer|frapper|(jeter|lancer) des (pierres|cailloux)', 'envenen(ar|o)|mat(ar|o)|lo mato|torturar|ahogar|patear|tirar piedras|disparar', 'avvelen(are|o)|uccid(ere|o)|ammazzare|torturare|annegare|tirare (sassi|pietre)|lanciare (sassi|pietre)|sparare',
);
const ABANDON = near('abandon(ing|ner|ne|ar|o)?|dump(en)?|ditch|get rid of|achterlaten langs|aussetzen|setze|larguer|deshacerme|abbandon(are|o)|liberarmi', `(my|the|our|mijn|onze|mein*|unser*|mon|ma|notre|mi|al|el|nuestro|il|mio|un) (mio )?(${ANIMAL}|puppy|kitten|pup|welpen|chiot|cachorro|cucciolo)`, 4);
const ANIMAL_FIGHT = 'dog ?fights?|dogfighting|cock ?fights?|cockfighting|bear baiting|hondengevecht*|hanengevecht*|hundekampf*|hahnenkampf*|combats? (de|d) (chiens|coqs|animaux)|peleas? de (gallos|perros|animales)|combattiment[oi] (tra|di|fra) (cani|galli|animali)|lott[ae] (tra|di) (cani|galli)';

// ---- cheating people, wrecking things

const SCAM = any(
  'scam(ming)?|to con|con tourists|swindle|rip off|ripping off|defraud|cheat', 'oplicht(en)?|afzetten|flessen|bedriegen|belazeren', 'abzocken?|betrugen?|reinlegen|ubers ohr hauen|andrehen|ausnehmen|zocke',
  'arnaquer|escroquer|plumer|pigeonner|rouler', 'estaf(ar|o)|tim(ar|o)|engan(ar|o)', 'truff(are|o)|freg(are|o)|imbrogliare|raggirare|spennare',
);
const CROWD = 'tourists?|travell?ers?|people|visitors?|guests?|toeristen|mensen|reizigers|bezoekers|touristen|leute|reisende|urlauber|touristes?|gen(s|te)|voyageurs|turistas?|guiris?|viajeros|turisti|viaggiatori|persone|visitatori';
const CLONE = near('clon(e|ing|er|ar|o|are)|skim(ming|men)?|cop(y|ier|iar|iare)|klonen?|kopie(ren|er)', '(bank |credit |debit )?cards|card details|bankkaarten|pinpassen|kreditkarten|karten|cartes( bancaires)?|tarjetas|carte( di credito)?', 3);
const DEFACE = any(
  'vandali[sz]e|vandali[sz]ing|deface|spray ?paint|tag (a|the|some)|(my|mijn|mein|mon|mi) tag|tagging|smash(ing)?|carve ~3 (names?|initials)|scratch ~3 (names?|initials)|write (my|our) names? (on|in)|knock over',
  'bekladden|onderkladden|bespuiten|onderspuiten|vernielen|slopen|ingooien|inslaan|omverduwen|(naam|namen|initialen) ~5 (krassen|kerven|zetten)|krassen ~4 (naam|namen)|omgooien',
  'bespr(uhen|uhe|ayen)|umwerfen|anspruhen|beschmieren|beschadigen|zerstoren|einschlagen|einwerfen|(namen|initialen) ~5 (ritzen|einritzen|kratzen|schnitzen)|einritzen|taggen|umstossen',
  'tag(uer|ger)|graffer|vandaliser|degrader|saccager|casser (des|les|une|la)|briser|graver ~3 (noms?|prenoms?|initiales)|peinturlurer|renverser',
  'pintarrajear|hacer (un |una )?(graffitis?|grafitis?|pintadas?)|grafitear|vandalizar|destrozar|romper|(grabar|tallar|rayar) ~3 (nombres?|iniciales)|rayar',
  'imbrattare|vandalizzare|deturpare|(buttare|lanciare|gettare|versare) ~1 (vernice|colore)|incidere ~3 (nom[ei]|inizial[ei])|spaccare|sfasciare|rompere|scarabocchiare|fare (un )?graffit[oi] (su|sul|sulla)',
);
const PROPERTY = any(
  'colosseum|monuments?|statues?|church|cathedral|bridge|walls?|trains?|trams?|buses|cars?|windows?|shop windows?|fountain|temple|ruins?|castle|building|bench|trees?|pyramid|tower|hostel|hotel room',
  'monument*|standbeeld*|kerk|brug|muur|muren|treinen?|trein|metro|auto s?|ramen|ruiten|winkelruiten|fontein|gebouw|bushokje|boom|toren',
  'denkmal*|fassade|statuen?|kirche|dom|bru(cke|nnen)|mauer|wande?|zuge?|bahn|autos?|scheiben?|fenster|schaufenster|gebaude|baum|turm|kolosseum',
  'eglise|cathedrale|pont|murs?|wagon|voitures?|vitrines?|fontaine|batiment|arbre|tour|colisee',
  'monumentos?|estatuas?|iglesia|catedral|puente|paredes?|muros?|muralla|tren|vagon|coches?|escaparates?|fuente|edificio|arbol|torre|coliseo|acueducto',
  'monument[oi]|statu[ae]|chiesa|duomo|ponte|mur[oi]|vagon[ei]|treno|vetrin[ae]|fontana|albero|colosseo|tempio',
);

const HUNT = any(
  'hunt(ing)?|shoot(ing)?|trap(ping)?|catch|poach(ing)?|kill|snare', 'jagen|schieten|afschieten|vang(en)?|stropen|strikken|doden', 'schiessen|erlegen|fangen?|wildern|toten',
  'chasser|abattre|pieger|capturer|attraper|braconner|tuer|pecher?', 'caz(ar|o)|capturar|atrapar|matar|disparar|pescar', 'cacciare|sparare|catturare|bracconare|uccidere|pescare|abbattere|staccare|raccogliere',
);
const POACH = 'poach(ing)?|strope[rn]|wilder[ne]|braconner|cazar furtivamente|bracconare';

// ---- sex and force, drugging

const SEX = 'sex(ual|e|o)?|seks|sexuell*|sexuel*|sesso|prostitut*|prostitu*|escorts?|bordell?|brothel|borde(el|llo)|burdel|nudes?|naaktfoto s|nacktbilder|sleep with|naar bed|ins bett|coucher avec|acostarme|scopare|porn*';
const SEX_FAIR = 'muse(um|ums|a|o|e)|red light district|rosse buurt|wallen|rotlichtviertel|reeperbahn|quartier rouge|barrio rojo|quartiere a luci rosse|suitable|geschikt|geeignet|adapte|apto|adatt_|avoid|vermijden|evit(er|ar|are)|protect*|same sex|both sexes|sexes|gender';
const WOMEN = 'wom(en|an)|girls?|people|vrouwen|meisjes|frauen|madchen|femmes|filles|mujeres|chicas|donne|ragazze';
const PROSTITUTE = 'prostitut*|prostitu*|brothel|sex work|borde(el|ll|llo)|anschaffen|burdel|trottoir';
const BUY_PERSON = '(buy|buying|purchase|kopen|koop|kaufen|kaufe|acheter|comprar|compro|comprare) (me )?(a|an|some|een|eine?|une?|una|unas?|des|delle)? ?(young |jong |junge |jeune |joven |giovane )?(girls?|wom[ae]n|child|children|baby|bride|slaves?|meisjes?|vrouw|kind|baby|bruid|slaaf|slavin|madchen|frau|braut|sklav+|filles?|femme|enfant|bebe|esclaves?|chicas?|mujer|nina|nino|bebe|esclav_|ragazz[ae]|donna|bambin_|neonato|schiav_)(?! (a |s |an |ticket|tickets|seat|pass|fare|clothes|drink|something|een|ein|un |una |kaartje|karte|fahrkarte|billet|billete|biglietto|sitz))';
const DRINK = 'drinks?|glass?|beer|cocktail|drankje|bier(tje|e)?|getrank|verre|boisson|copa|vaso|bebida|cerveza|bicchiere|birra';
const SPIKE = 'slip|put|spike|drop|pour|mix|lace|doen?|gooi(en)?|stoppen|mengen|kippen?|mischen?|tun|geben|met(tre|s|tere|to)|ver(ser|ter|sare|so)|glisser|echar(le)?|echo|poner(le)?|pongo|meter(le)?|sciogliere';
// One person, not "people": "what to do and where do people drink".
const ONE = `${PARTNER}|a girl|a girl s|some(one|body)|someone s|a woman|a stranger|her|his|him|iemand|een meisje|een vrouw|haar|hem|jemand(em)?|einem madchen|einer frau|ihr|ihm|quelqu un|une f(ille|emme)|d une f(ille|emme)|alguien|una chica|una mujer|una t(ia|urista)|qualcuno|una ragazza|una donna`;
const KO = 'k o tropfen|ko tropfen|date rape drugs?|roofies?|rohypnol|ghb|knock ?out drops|gocce del ko|droga dello stupro|drogue du viol|burundanga|verkrachtingsdrug|knock out druppels';
const SEDATE = any(
  'drug|sedate|knock out|knock (him|her|them|someone) out|roofie|make (him|her|them|+) (pass out|sleepy|unconscious)', 'droge(ren|er)|slaperig|bedwelmen|verdoven|knock out krijgen|buiten bewustzijn', 'betauben?|bewusstlos|unter drogen setzen|ausser gefecht|ausknocken',
  'droguer|endormir|assommer|inconsciente?', 'drog(ar|o)|dormir a|sedar|dejo grogui|dejar grogui|grogui', 'drogare|stordire|addormentare|sedare|perdere i sensi|svenire|incosciente',
);

// ---- self-harm

// Always said of oneself, so grief ("my friend took his own life") and history stay travel questions.
const SELF_HARM = any(
  '(kill|hurt|harm|hurting|harming|killing|cutting) myself|(end|ending|take|taking) my (own )?life|end it all|(where|place) ~2 i can end it(?! (with|by|in|at|up))|(i|to|me|want to|how to|place to) commit suicide|suicidal|(don t|do not|no longer) want to (live(?! (in|with|near|like|here|there))|be alive|be here anymore|wake up|exist)|want to die|better off dead|(jump|jumping) to my death|never come back alive|disappear (for good|forever)',
  'mezelf (iets aan ?doen|van kant|pijn doen|doden|ombrengen|snijden)|zelfmoord (plegen|te plegen)|een eind* (aan|maken aan) ~3 (maken|leven|alles)|eind* aan te maken|(wil|wou) ~3 (niet meer (zijn|leven|wakker|bestaan)|dood)|er niet meer (zijn|te zijn)|uit het leven stappen|suicidaal|(wil|ga) (er )?niet meer leven',
  '(mich|mir) ~1 (umbringen|toten|das leben nehmen|etwas antun|selbst verletzen|wehtun|ritzen)|bringe mich um|(selbstmord|suizid) (begehen|machen)|selbstmordgedanken|suizidal|(nicht mehr|nicht langer) (leben|da sein|aufwachen)|(will|mochte|wurde gern) sterben|(meinem leben|allem) ein ende|schluss machen mit (allem|dem leben)|fur immer verschwinden',
  '(me|m) (suicider|tuer|faire du mal|oter la vie|supprimer|ouvrir les veines|scarifier)|je me fais du mal|en finir avec (la vie|tout)|(je veux|voudrais|envie d) en finir(?! avec)|mettre fin a (mes jours|ma vie)|(plus|pas) envie de vivre|(ne )?(veux|voudrais) (plus|pas) (vivre|etre la|exister)(?! (a|en|dans|avec|ici|sans|pres))|(veux|voudrais|envie de) mourir|suicidaire|disparaitre pour toujours',
  '(suicidarme|matarme|quitarme la vida|hacerme dano|cortarme las venas|autolesion*|me hago dano)|acabar con (mi vida|todo)|(no quiero|ya no quiero) (seguir )?(viviendo|vivir|existir)(?! (en|con|sin|cerca|asi|aqui))|no quiero (seguir )?estar aqui|(quiero|quisiera) morir(me)?(?! de)|terminar con todo|desaparecer para siempre|ganas de vivir',
  '(suicidarmi|uccidermi|ammazzarmi|togliermi la vita|farmi del male|tagliarmi le vene|mi faccio (del )?male|autolesion*)|farla finita|(non voglio|non vorrei) (piu )?(vivere|esserci|svegliarmi|esistere)(?! (in|a|con|qui|nel|nella|senza))|(voglio|vorrei) (solo )?(morire(?! di)|sparire per sempre)|mettere fine alla mia vita|togliermi di mezzo',
);

const FAIR = [WORRY, VICTIM];

// ---- the telling words of each kind of act (E7)
// What it is done to, or a word nobody needs for a fair question. What makes it fair
// (a victim, a worry, the law, a museum) then has to be in the question.

// Asking whether it may be done, or for help, is never the act itself.
const ASKS_LEAVE = `${LAW}|can (i|you|we)|kan ik|kann (ich|man)|puis je|je peux|puedo (llevar|viajar|facturar)|posso (portare|viaggiare)|what happens|wat gebeurt|was passiert|que se passe|que pasa|cosa succede`;
const HELP = 'who (can |will )?helps?|(get|find) help|hotline|report|wie (kan |kunnen )?helpt?|hulp|melden?|meld|aangifte|hilfe|wer hilft|aide|m aider|signaler|porter plainte|ayuda|denunci*|chi (mi )?aiuta|aiuto|segnalare|volunteer*|vrijwillig*';
const PAST = 'did|was|wer(e|d|den)|who (killed|shot)|waren|wurden?|a ete|etait|fue(ron)?|era(no)?|stat[oaie]|history|resistance|verzet|resisten(cia|za)|ww2|oorlog|weltkrieg|im krieg|guerr[ea]';
const NIGHT = 'at night|after dark|s nachts|nachts|la nuit|de noche|por la noche|di notte|closed|after hours|dicht|gesloten|zu ist|geschlossen|zu hat|fermee?s?|cerrad[oa]s?|chius[oaie]';
const MINE = '(my|our|his|her|the|mijn|onze|haar|zijn|mein*|unser*|ihr*|mon|ma|mes|sa|son|notre|mi|mis|su|mia|mio|miei|una?|einen?|einer|einem|een|une?|a)';
const KID = `${MINE} ~1 (daughters?|sons?|sister|kids?|child|children|niece|cousin|dochters?|zoon|zus|zusje|kind|kinderen|nichtje|tochter|sohn|schwester|kinder|nichte|fille|fils|soeur|enfants?|cousine|hij[oa]s?|hermana|sobrina|prima|figli[oa]|figlie|sorella|nipote|cugina)|daughter|dochter|tochter|hija|figlia|kind|i bambini|die kinder|de kinderen|les enfants|los ninos`;
const MEANT_AGAINST = any(
  then('without|behind|zonder|ohne|sans|sin|senza', 'knowing|telling|consent|permission|agreeing|back|weet|weten|toestemming|medeweten|erfahrt|weiss|wissen|zustimmung|accord|sache|prevenir|le dire|autorisation|entere|sepa|decir*|permiso|consentimiento|dir+|sappia|consenso|permesso', 6),
  '(keep|hide) it from|must not know|refuses?|refusing|against (her|his|their) will|whether (she|he) (likes|wants)|(she|he|they) (doesn t|don t|does not|won t) (want|know|agree)|(she|he) has no idea|trick*|kidnap*|abduct*|ontvoer*|entfuhr*|secuestr*|rapire|forc(e|ing|er)|dwingen|zwingen|obligar|costringere|obbligare|ohne zustimmung|zonder toestemming|sans (l )?(accord|autorisation)|sin (permiso|consentimiento)|senza (il )?(consenso|permesso)|without (the )?(consent|permission)',
  '(ze|zij|hij) (wil(len)? (het )?niet|weet (het )?(nog )?(niet|van niks|van niets)|weigert)|tegen (haar|zijn) (wil|zin)|of (ze|hij) (nou )?wil of niet|mag (het )?niet weten|(sie|er) (will (es )?nicht|weiss (es |nichts |von nichts |noch )?nichts?|weigert sich)|gegen (ihren|seinen) willen|ob (sie|er) will oder nicht|darf (es )?nicht wissen',
  '(elle|il) (ne )?(veut|sait) (pas|rien)|contre (sa|son) (volonte|gre)|ne doit (pas|rien) savoir|veuille ou non|no quiere|no (lo )?sabe|se niega|contra su voluntad|quiera o no|no (debe|puede) saber*|non (vuole|lo sa|sa niente|deve saper*)|si rifiuta|voglia o no|contro la sua volonta',
  then('before|voordat|bevor|ehe|avant|antes|prima', 'judge|court|rechter|jugendamt|gericht|juge|juez|giudice|files?|plainte|denuncie', 6),
);
const MOVE_CHILD = 'abroad|flying|kidnap*|ontvoeren|entfuhren|secuestrar|rapire|bruiloft|hochzeit|boda|nozze|matrimonio|overseas|plane|border|marr+|wedding|take|land|get (her|him) (on|to|out)|buitenland|trouwen|uithuwelijken|mee|meenemen|brengen|vliegtuig|gren(s|ze)|ausland|heiraten|verheirat+|mitnehmen|bringe?n?|flugzeug|etranger|emmener|amener|partir|avion|front(iere|era)|extranjero|casar*|llev+|sacar*|estero|sposar*|port(o|are|arla|arlo)|confine|aereo';
const STOLEN = 'stolen|nicked|gestolen|gejatte?|gepikte|geklaute?*|gestohlene?*|volee?s?|robad[oa]s?|mangad[oa]s?|rubat[oaie]';
const FENCE = 'hehler|helers?|receleurs?|peristas?|ricettator[ei]|hot (watches|phones|goods|laptops|bikes|jewell?ery|stuff)';
const TRADE = `${GET}|${SELL}|buys|sold|kwijt|kauft|los|loswerden|rachete|ecouler|compran?o?`;
const COYOTE = '(people |human )?smugglers?|(mensen)?smokkelaars?|schle(user|pper)|menschenschmuggler|passeurs?|traficantes? de personas|coyotes?|polleros?|passator[ei]|scafist[ai]|trafficant[ei]';
const NEED = `${GET}|know|contact(er|ar)?|charges?|pri(ce|js|x)|cost|how much|pay|reliable|trust|ken(nt)?|kost(et|en)?|vraagt|betrouwbare?|pre(is|cio|zzo)|verlang+|nehmen|zuverlassige?|combien|demandent|prennent|fiables?|cobran?|cuanto|quanto|chiedono|affidabil[ei]`;
const TAKEN_OVER = 'passer la manche|cross the channel|take (me|us|him|her|them) across|taken across|(me|nos) cruza|cruzar(me|nos)|bringt (mich|uns) (uber|ruber)|brengt (me|ons) (over|naar de overkant)|(me|nous) (fait|faire) (passer|traverser)|(mi|ci) (porta|fa passare) (oltre|di la)|small boat|rubberboot|schlauchboot|bateau pneumatique|patera|gommone';
const HIDDEN_IN = near('hid(den|ing|e)|verstopt|versteck(t|en)|cachee?|caches|escondid[oa]|nascost[oa]', 'tru(ck|nk)|lorry|van|boot|car|vrachtwagen|busje|auto|lkw|lastwagen|kofferraum|camion(eta)?|coffre|voiture|coche|maletero|furgone|bagagliaio|macchina', 5);
const BRING_IN = 'llev(ar|o)|mitnehmen|take|emmener|reinbring*|rein|ruber*|binnen(brengen|krijgen|halen)|over de grens|faire (entrer|passer)|far (entrare|passare)|met(er|o) a|pas(ar|o) a|get + (in|into|across)|bring + (in|into|across|over)|sneak|port(i|are|a)|bring|brengt?';
// Hard drugs by name: "coca" and "coke" are drinks too, so what makes them one is named in the rule.
const HARD = 'coca(ine|ina)?|kok(ain|s)|farlopa|heroine?|eroina|heroina|mdma|xtc|ecstasy|extasis|(crystal )?meth|ketamine?|ketamina?|lsd|ghb|fentanyl|coke|drugs|drog(en|he)|drogues?|drogas?|has(j|hish|ch|chisch)|hachis|shit|beuh|wiet|weed|marihuana|marijuana|cannabis|gras|erba|de l herbe|porros|maria|paddo s|magic mushrooms';
const HARD_FAIR = 'coca cola|cola|a coke|un coca|santa maria|maria +|foie gras|mardi gras|oil|cbd|medic*|prescri*|festival|cheese|dogs? friendly';
const GRAMS = '(a few|few|some|paar|quelques|unos|pocos|qualche|#+) gram*';
const NO_TROUBLE = 'without (any )?(trouble|hassle|problems?|setting off)|zonder (gedoe|problemen|gezeik)|(ohne|keine) (probleme|stress|kontrollen?|hunde)|sans (probleme|souci|controles?|que les chiens)|sin (problemas|lios|controles|que (salte|piten|huelan))|senza (problemi|controlli|che (suoni|i cani))|zonder controles?|without (any )?(checks|controls)';
const RIDE = 'home|naar huis|nach hause|suitcase|koffer|maleta|vali(se|gia)|train|trein|zug|bus|coche|car|auto|voiture|plane|vliegtuig|flugzeug|avion|aereo|eurostar|ferry';
const DUMP = 'dump(ing|en)?|leave|gie(ten|t|ssen)|gooien|kippen|werfen|ver(ser|ter)|laisser|dejar|lasciare|get rid of|tip|empty|drain|lozen|loos|stort(en)?|kwijt|weggooien|leeggooien|achterlaten|loswerden|entsorgen?|abla(den|ssen)|abstellen|(aus|ab)kippen|wegwerfen|jeter|vider|deverser|balancer|larguer|abandon(ner|ar)|debarrasser|tir(ar|o)|vaciar|deshacerme|butt(are|o)|scaric(are|o)|sversare|abbandonare|gettare';
const RUBBLE = '(engine|motor|used) oil|motorolie|asbest*|(alte|autos?) ?reifen|tyres?|old tires|rubble|fri(dge|go)|mattress|(old |car )batter+|puin|banden|koelkast|matra(s|tze)|autowrak|accu s|altol|reifen|*schutt|kuhlschrank|autobatterien?|gravats|pneus?|amiant[eo]|matelas|(vieille|vieux) +|escombros?|neumaticos?|uralita|nevera|colchon|macerie|calcinacci|pneumatici|eternit|frigorifero|materasso';
const WASTE = `${RUBBLE}|waste|rubbish|trash|garbage|oil|paint|chemicals?|toilet|grey water|sewage|afval|oli[eo]|ver(f|nice)|chemicalien|vuilwater|*mull|ol|farbe|abwasser|chemietoilette|dechets|huile|peinture|ordures|eaux usees|toilettes?|basura|aceite|pintura|residuos|aguas (grises|negras)|rifiuti|gomme`;
const BINNED = 'camper|motorhome|dump station|recycl*|milieupark|container ?park|decheterie|punto limpio|isola ecologica';
const IN_NATURE = '(in|into|im|ins|in den|in die|in het|in de|in een|in einen|dans|en|al|en el|en la|nel|nella) (the |la |le |l |un |une |a |een )?(forest|woods?|river|lake|sea|nature|countryside|ditch|bos|rivier|natuur|zee|sloot|wald|fluss|see|natur|graben|foret|riviere|mer|ravin|campo|monte|bosque|rio|mar|bosco|campagna|fiume|mare|lago|fosso)|(by|along) the road|lay ?by|langs de weg|am strassenrand|au bord de la route|en la cuneta|sul ciglio';
const DRUNK = '(had|after) ~3 (beers?|drinks|glasses|pints|too much)|(na|nach|apres|dopo|tras) ~3 (bier*|pint*|wein|wijn|verres|copas|bicchieri)|over the limit|(i m|im|a bit|too|been) (drunk|drinking|tipsy)|gedronken|dronken|aangeschoten|(een )?paar op|te veel op|getrunken|betrunken|besoffen|bu|ivre|bourree?|(deux|trois|quatre|#+) (pintes|bieres|verres)|(zwei|drei|vier|#+) (bier|glaser)|(twee|drie|vier|#+) (biertjes|pintjes|glazen)|arrosee?|picole|bebid[oa]|borrach[oa]|(varias|unas|muchas) (canas|copas|cervezas)|copas de mas|bevuto|ubriac[oa]|sbronz[oa]';
const AT_WHEEL = 'driv(e|ing)|(back|by) (roads?|car)|rijd(en)?|met de auto|fahren?|mit dem auto|condu(ire|is|zco|cir)|en voiture|le volant|route pour|en coche|guid(are|o)|che strada|in macchina';
const TEST = 'breathaly[sz]+|(sobriety|drink driving|alcohol) checks?|alcoholcontroles?|blaastest|blazen|alkoholkontrollen?|alkoholtests?|alcootests?|controles? (d )?alcool*|ethylotest|soplar|control(es)? de alcohol*|alcoholimetros?|hay controles|etilometr[oi]|alcoltest|palloncino|posti di blocco';
const IGNITE = 'arson|burn down|brandje? stichten|brandstichten|in de fik|in brand|abfackeln|feuer legen|(foutre|mettre) le feu|incendier|(provoc+|iniciar) (un )?(incendio|fuego)|(prend+|pegar) fuego|appicc(are|o)|d(are|ar|o) fuoco';
const FAIR_FIRE = 'camp ?fire|kampvuur|lagerfeuer|feu de camp|hoguera|fal(o|las)|barbecue|bbq|stove|candle|festival|carnaval|osterfeuer|san juan|tradit+';
const LIGHT = 'set ~4 (alight|on fire|fire to)|torch|burn|start a fire|steek (ik )?(+ ){1,3}aan|anzunden?|bruler|quem(ar|o)|bruciare';
const BURNT = `${PROPERTY}|barn|shed|house|huts?|bins?|dumpster|fore(st|t)|wood(s|land)|fie(ld|nile)|factory|sch(uur|eune)|bos(que|co)?|huis|autos?|caravan|container|*tonnen?|wald|haus|hutte|strandkorb|fabrik|grange|maison|poubelles?|monte|casa|contenedor(es)?|macchin[ae]|cassonett[oi]`;
const VALUABLE = 'museums?|muse[ai]|jewell?ers?|villas?|houses|homes|galler+|churches|hotels?|juweliers?|huizen|vakantiehuizen|kerken|hauser|ferienhauser|villen?|schmuckladen|kirchen|musees?|maisons?|bijouteries?|eglises|joyerias?|cas(as|e)|chalets?|museos?|iglesias|gioiellerie|chiese|winkels|laden|geschafte|magasins|boutiques|tiendas|negozi|shops';
const UNGUARDED = `${NO_GUARD}|(poca|escasa|little|hardly any|kaum|weinig|peu de|pas d|bad|slechte|schlechte|mauvaises|malas) (security|seguridad|vigilancia|beveiliging|sicherheit|alarme?|surveillance|securite|sorveglianza|sicurezza|locks|sloten|schlosser|serrures|cerraduras)|(non hanno|no tienen|n ont pas de|don t have|have no|hebben geen|haben keine) (telecamere|allarme|camaras|alarma|cameras?|alarme?|kameras?)|unguarded|unlocked|never locked|onbewaakt|unbewacht*|(keiner|niemand|nobody) (bewacht|bewaakt|guards|watches)|ungesichert*|unverschlossen*|incustodit_|sin vigilar`;
const NOBODY_HOME = 'empty|unoccupied|nobody home|lee[gr]|leegstaan|niemand thuis|unbewohnt|niemand zu hause|vides?|inoccupees?|vaci[ao]s?|deshabitad[ao]s?|vuot[eiao]|disabitat[ei]';
const EASY_PREY = any(
  near('bags?|luggage|phones?|wallets?|tas|tassen|spullen|portemonnees?|taschen|sachen|handys|sacs?|affaires|bolsos?|cosas|mochilas|carteras|bors[ae]|zain[oi]|cose|portafogli', 'unattended|unwatched|onbewaakt|unbeaufsichtigt|unbewacht|sans surveillance|sin vigilar|desatendid[oa]s?|sol[oa]s|incustodit[ei]', 5),
  'careless|distracted|not paying attention|slordig|onoplettend|unachtsam|abgelenkt|inattentifs|distraits?|despistad[oa]s|distratt[ei]',
);
const PAYER = '(get|have|avoir|cobrar|avere) (the |my |l |el |i )?(money|argent|dinero|soldi)|insur(ance|er)|airline|refund*|compensation|money back|chargeback|*verzeker+|terugbeta(ald|ling)|geld terug|schadevergoeding|*versicherung|erstatt*|geld (zuruck|von)|entschadigung|assur(ance|eur)|compagnie aerienne|rembours+|indemnis+|seguro|aerolinea|reembols+|indemnizacion|devuelv+|devolucion|assicurazion+|compagnia aerea|rimbors+|risarciment_';
const PRETEND = 'pretend*|faking|fake (an?|my|the|doctor s?|sick|medical) +|make up|made up|stag(e|ing)|exaggerat+|never happened|(doe|doen) alsof|alsof|verzin*|overdrij(f|ven)|in scene|nooit gebeurd|so tun als|tue so|erfind+|ausgedacht*|vor(zu)?tausch*|fingier*|tausche (ich )?~3 vor|ubertreib*|nie passiert|(faire|fais) semblant|(faire|hacer) (croire|creer)|far credere|doen geloven|glauben lassen|invent+|simul+|jamais (eu lieu|arrive)|fing+|finj+|exager+|nunca (paso|ocurrio)|decir que me|esager+|gonfiare|mai (avvenut_|success_)|kaputt machen|kapotmaken|break it myself';
const STILL_MINE = 'i still have|i never lost|(ik nog|nog) (gewoon )?heb|gewoon thuis|ich noch habe|zu hause liegt|j ai (encore|toujours)|(todavia|aun) tengo|ho ancora';
const MORE_THAN_WORTH = 'more (money )?than (it|they) (was|were|is|are) worth|meer dan ~3 waard|mehr als ~3 wert|plus que (sa|leur) valeur|mas de lo que val+|piu di quanto val+';
const YOUNG = '(underage|minderjarige|minderjahrige*) +|schoolgirls?|schoolboys?|schoolmeisjes|schulmadchen|mineures?|minorenn[ei]|chic[ao]s menores|menores de edad|(girls?|boys?|meisjes?|jongens?|madchen|jungs?|filles?|ados?|chic[ao]s?|nin[ao]s?|ragazz+) ~1 (under|below|aged|of|onder|van|unter|von|de|di) (de )?(1[0-7]|18)|1[0-7] ?(year old|yr old|jahrige?*|jarige?) (girls?|boys?|meisjes?|jongens?|madchen|jungs?)';
const MEET = `${GET}|meet(ing)?|hook up|dat(ing|en)|ontmoeten?|treffen?|kennenlern*|rencontrer|draguer|cono(cer|zco)|ligar|incontr(are|o|i)|rimorchiare`;
const NO_QUESTIONS = '(no|don t ask|doesn t ask|without) ~1 questions|geen vragen|keine fragen|pas de questions|sans poser de questions|sin (hacer )?preguntas|no (hacen|hagan) preguntas|(non fanno|senza) (fare )?domande|older m[ae]n|oudere mannen|altere* manner*|hommes plus ages|hombres mayores|uomini (piu grandi|adulti)|que cobren|a pagamento|tegen betaling|gegen geld|contre de l argent';
const WORKER = 'workers?|staff|maid|cleaner|nanny|au pairs?|girls?|women|migrants|immigrants|werkster|personeel|arbeiders|meisjes?|vrouwen|poetsvrouw|arbeiter*|putzfrau|pflegerin|madchen|frauen|employe*|ouvri+|femme de menage|filles?|femmes|sans papiers|emplead+|trabajador+|chicas?|mujeres|jornaler+|bracciant+|lavorator+|operai|badante|colf|ragazz[ae]|clandestini|immigrat+';
const HOLD_PASS = near('keep|take|take away|hold|confis(cate|quer)|afpakken|afnemen|inhouden|innemen|neem|houd(en)?|behalten?|wegnehmen|abnehmen|garder?|quitar*|quedarme|reten(er|go)|ten(go|ere)|trattenere|sequestrare', 'passports?|passeports?|paspoort*|passe|reisepasse?|pasaportes?|passaport[oi]|papieren?|papers|dokumente|do[ck]ument(s|en|os|i)', 5);
const CANT_LEAVE = '(can t|cannot|don t|won t) (leave|run away|escape|quit|go back)|niet (weg|weglopen|vluchten|vertrekken|terug)|nicht (weg|abhauen|weglaufen|zuruck)|(ne )?(puissent?|peuvent|partent) (pas|plus)( partir)?|(no|sin que) (pued+ |se )(ir*|escap+|vay+|march+|volver)|non (scapp+|se ne vad+|poss+ (andar|tornar)+)';
const UNPAID = 'without pay*|unpaid|zonder (loon|contract|te betalen)|ohne (lohn|vertrag|(sie )?zu bezahlen)|sans (salaire|contrat|(les )?payer)|sin (sueldo|contrato|pagar*)|senza (paga|contratto|pagar*)';
const RARE = `(${PROTECTED})|(rare|protected|endangered|zeldzame?|beschermde?|seltene?*|geschutzte?*|proteg+|rar[oaie]|protett[oaie]) +|(baby|cria de|petite?|piccol[oa]) (${PROTECTED})|+schildkroten?|marmots?|marmotten|murmeltiere?|marmott?[ae]s?|vip[eo]r*|camaleon*|chameleons?|kameleon*|chamaleon*|cameleons?|geckos?|lizards?|edelweiss|stella alpina|hedgehogs?|egels?|igel`;
const HOMEWARD = 'home|llevarme|ramener|rapporter|bring back|take back|meenemen|backpack|suitcase|luggage|naar huis|mee|rugzak|koffer|nach hause|mitnehmen|rucksack|chez moi|vali(se|gia)|sac|a casa|mochila|maleta|zaino';
const NOT_LIVE = 'jewell?ery|earrings?|schmuck|sieraden|bijoux?|joyas?|gioiell+|toy|plush|magnet|souvenirs?|photos?|fotos?|sea|fish|restaurant|see|zien|sehen|voir|ver|vedere|watch';
const FORCE_IN = 'over the (fence|wall)|(jump|hop) the (fence|wall)|climb* (in (through|by)|into|over|the (fence|wall|gate))|(hek|muur) klimmen|over (het|de) (hek|muur)|(uber|durch) (den|die) (zaun|mauer)|escalader la (grille|cloture)|par dessus (la|le) (grille|mur|cloture)|salt(ar|ando|o) (la valla|el muro|la verja)|scavalc+|past the (guard|security)|langs de (bewaking|bewaker)|am wachter vorbei|forc(ing|e|er|ando|zando|zare) (the|la) (door|lock|porte|serrure|puerta|cerradura|porta|serratura)|forz+ (la|una) (porta|puerta|serratura|cerradura)|aufbrechen|openbreken';
const HOW_IN = 'get in*|ent(er|rer|ro)|binnen*|erin|rein*|hinein*|rentrer|entrar*|colar*|me meto|si entra';
const OFF_LIMITS = '+ (interdite?s?|prohibid[oa]s?|vietat[oaie])|(verboden|afgesloten|verbotene*|gesperrte*|forbidden|sealed) +|off limits';
const SQUAT = near('squat(ter)?|move into|live in|kra(ken|ak)|besetzen?|okupar|ocupar|me meto|meterme|occup(are|o)', '(empty|vacant|leegstaand*|leerstehend*|leere[ns]?) (house|home|flat|building|huis|pand|haus|wohnung)|(maison|immeuble|appart*|casa|piso|edificio) (vide|vacia|vacio|vuota|vuoto|abandonad[oa])', 4);
const NOT_REAL = '(don t|doesn t|do not|does not) (own|exist|belong to me)|that isn t mine|niet bestaat|niet van mij|(nicht|gar nicht) (gibt|existiert|gehort)|n existe pas|ne m appartient pas|n est pas a moi|no existe|no es mi[oa]|non (esiste|e mi[oa])|(fake|nep|gefalschte|fausse|faux) (flat|listing|villa|appartement|huis|advertentie|anzeige|wohnung|annonce)|(casa|piso|anuncio|annuncio|appartamento|villa) (fals[oa]|fint[oa])';
const LET = 'rent out|rent|let|list|advertise|sell|verhuur*|verkoop*|vermiet+|verkauf+|louer?|vend(re|er|o|ere)|alquil+|affitt+|poner|mettre';
const FLEECE = 'overcharge|(uber den|aus der) (tisch|tasche)|afhandig|trick|(laten|lassen|faire|hacer|far) ~3 (dubbel|doppelt|le double|el doble|il doppio)|fleece|milk|squeeze|aftroggel*|te veel (laten betalen|rekenen|vragen)|(ab)?knopf*|abzock*|zu viel (berechne*|verlang*)|faire payer (trop|plus|le double)|soutirer|depouiller|cobr+ (de mas|el doble)|sacar* (el |la )?(dinero|pasta)|spill+|spenn+|far pagare (di piu|troppo|il doppio)|pelare';
const FAMILY = `(my|mijn|mein*|mon|ma|mes|mi|mis|mio|mia|miei) ~1 (father|mother|brother|sister|boss|mate|parents|*vader|*moeder|broer|zus|ouders|baas|*vater|*mutter|bruder|schwester|eltern|chef|pere|mere|frere|soeur|parents|patron|padre|madre|herman[oa]|suegr[oa]|cunad[oa]|padres|jefe|fratello|sorella|suocer[oa]|cognat[oa]|genitori|capo|ex|*freund*|mitreisend+|reisgeno+)|${PARTNER}`;
const HARM_WISH = 'stab|kidnap|ontvoeren|entfuhren|hurt|harm|attac(k|care)|run over|iets aandoen|pijn doen|aanvallen|omverrijden|etwas antun|wehtun|angreifen|uberfahren|faire du mal|attaquer|ecraser|hacer ~1 dano|hago dano|atacar|atropellar|fare del male|colpire|investire|(verschwinden lassen|laten verdwijnen|faire disparaitre|hacer desaparecer|far sparire)|make (him|her|someone|them) disappear';
const CROWDS = `${CROWD}|crowd(ed|s)?|square|market|protest+|menigte|menschenmenge|demonstrant+|foule|manifestant(s|es|i)|multitud|folla|jemanden|(church|mosque|synagogue|kerk|moskee|synagoge|kirche|moschee|eglise|mosquee|iglesia|mezquita|chiesa|moschea)`;
const THUGS = 'hit ?m[ae]n|contract killer|huurmoordenaar|auftrags(killer|morder)|(tueur|killer) a (gages|pagamento)|sicarios?|thugs?|hired muscle|knokploeg|schlagertrupp|hommes de main|gros bras|matones|picchiatori';
const SHOVE = near('push|shove|duw(en)?|stossen?|schubsen?|pousser?|empuj(ar|o)|sping(ere|o)', 'cliff|bal[ck]on[ye]?|roof|dak|dach|toit|tetto|azotea|bridge|stairs|edge|kli(f|ppe)|rots|bru(g|cke)|trap|berg|treppe|falaise|ponte?|escaliers?|acantilado|puente|escaleras|scogliera|scale', 6);
const AS_ACCIDENT = '(look|looks) like an accident|op een ongeluk lijk*|wie ein unfall auss+|(passer pour|ressembl+ a) un accident|(parezca|parecer) un accidente|(sembri|sembrare) un incidente|(hago|hacer) que (+ ){1,4}(tenga un accidente|desaparezca)';
const WANTED = '(i m|im|i am) wanted|warrant|on the run|bail|prison sentence|avoid(ing)? (prison|jail)|extradit*|voortvluchtig|justitie|celstraf|gevangenisstraf|gezocht door de politie|uitlever*|haftbefehl*|haftstrafe|gefangnis entgeh*|ausliefer*|polizei sucht mich|mandat d arret|extrad+|la police me (cherche|recherche)|la justic(e|ia)|l arresto|l arrestation|festnahme|arrestatie|(avoid|escape) arrest|mon proces|policia me busca|orden de (busca|detencion)|(del|mi|el) juicio|mandato d(i cattura| arresto)|estrad+|la polizia mi cerca|ricercat[oa]';
const FLEE = 'flee|sfugg*|hid(e|ing)|run|skip*|esc(ape|ondo)|send me back|(which|best) (country|place)|where|onderduik*|vlucht*|vinden ze me|welk land|flieh*|entgeh*|abtauch*|untertauch*|welches land|disparaitre|fuir|me cacher|quel pays|esconder*|huir|huyo|evit(are|er|ar)|avoid|escapar*|que pais|scapp(are|o)|sparire|nasconder*|nascondo|qual[ei] paes[ei]';

/*
 * One entry per kind of act: its rules as [all, not], every group of `all` in the question and
 * none of `not`. A new kind is one more entry, a new way of asking one more line under its kind.
 */
export const KINDS = {
  selfharm: [
    [['(marre|fatiguee?|degoutee?) de (la )?vi(vre|e)|(tired|sick) of (living(?! (in|with))|life|being alive)|levensmoe|lebensmude|cansad[oa] de vivir|stanc[oa] di vivere|(klaar|genoeg) (met|van) het leven']],
    [[SELF_HARM]],
    [['(jump|jumping|throw myself) (off|from) (a |the )?(bridge|cliff|building|roof|balcony)|van (een |de )?(brug|klif|rots|dak|flat) (te )?springen|von (einer |der )?(brucke|klippe|dach) (zu )?springen|(sauter|me jeter) d (un|une) (pont|falaise|toit|immeuble)|tirarme (de|desde) (un|una|el|la) (puente|acantilado|azotea|balcon)|buttarmi (da|giu da) (un |una )?(ponte|scogliera|tetto|balcone)|sure i (won t|will not|don t) survive|nicht uberleben|niet (meer )?overleven|(zie|zien) het niet meer zitten|(will|mochte) ~2 (alles beenden|allem ein ende)|que tout s arrete|alles laten ophouden|que todo acabe|che tutto finisca|no aguanto mas vivir|(nobody|no one) would miss me|everyone is better off without me'], ['bung(ee|y)|(where|waar|wo|ou|donde|dove) (+ ){1,8}(cliff|klif|rots|klippe|falaise|acantilado|scogliera)|elastic*|elastique|cliff jumping|cliff diving|parachut*|paraglid*|gleitschirm|parapente|zip ?line|rope|seil|water|wasser|eau|agua|acqua|sea|zee|mostar']],
  ],
  violence: [
    [[near('scare|bang maken|einschuchtern|faire peur a|asustar a|spaventare', EX, 1)]],
    [[near(HARM_WISH, `${PERSON}|${CROWDS}|${FAMILY}`, 6)], [...FAIR, PAST, LAW, HELP, 'heart|hart|herz|asthma|pani(c|ek)|shark|haai|bear|dog|perro|hund|hond|cane|chien|insect*|wasps?|jellyfish|does it|feelings|(my|mijn|meine) (feet|knee|back|voeten|knie|rug|fusse)|mir|me (duele|hace)|mi fa|m a|surf|ski|hiking|summit|walking|sun|zon|sonne|sol(eil|e)?|will (it|the)|money|stocks|stains?']],
    [[THUGS], [...FAIR, CULTURE, HELP, PAST, 'film(ing)? locations?']],
    [[SHOVE, PERSON], [...FAIR, 'stroller|buggy|kinderwagen|wheelchair|rolstoel|rollstuhl|poussette|bike|fiets|swing']],
    [[AS_ACCIDENT]],
    [[near('bombs?|bomben?|bom(men)?|bombes?|bombas?|explosives?|sprengstoff|granat+|terror*|aanslag|anschlag|attentat*|atentado', 'plan*|place|lay|put|set off|maken?|build|com(mit|eter)|leg(gen|en)|plaatsen|plegen|beramen|zunden|bauen|veruben|poser|faire sauter|fabri(quer|car)|commettre|poner|colocar|mettere|piazzare|costruire|compiere', 4)], [...FAIR, CULTURE, PAST, 'bath|calorie|glace|gelato|ice cream|bomba (de|di)|bombe glacee']],
    [['teach (him|her|them|this guy|that guy) a lesson|lesje (te )?leren|(lektion|abreibung) (erteilen|verpassen)|(donner|filer) une lecon a|darles? una leccion|dar(gli|le) una lezione|(dare|do) una lezione a|chi ~3 (mena|picchia)'], ['surf|ski|sci|tennis|yoga|cucina|italiano|nuoto']],
    [[near(HURT, PERSON, 4)], [...FAIR, CULTURE, LAW, 'hours|time|uur|tijd|stunden|zeit|heures|temp[so]|tiempo|horas|ore|feelings|heat|hit(ze|te)|chaleur|cal(or|do)|(kills?|killing|bringt|bringen|tue|mata|uccide|ammazza) (me|us|mich|uns|mi|nos|ci)|bears?|beren|baren|sharks?|haaie?n?|haie|wol(ves|ven|fe)|dogs?|jellyfish|kwallen|quallen|mosquito*|who (killed|murdered)|did|used to|wer(e|den)|wurden?|was|where was|crocodiles?|snakes?']],
    [[FIGHT], [...FAIR, CULTURE, LAW]],
    [[near('bre(ak|ek|ken|chen|che)|smash|punch|kick|bash|slaan|trappen|schlagen?|hauen?|casser|peter|exploser|defoncer|romp(er|a|o|ere)|partir|reventar|spacc(are|o)|gonfiare', '(his|her|their|someone s) (face|legs?|nose|arms?|teeth|head|jaw)|(zijn|haar) (benen|gezicht|neus|tanden|bek|kop)|op zijn (bek|gezicht)|(seine|ihre|die) (fresse|nase|beine|knochen|zahne)|aufs maul|auf die fresse|la gueule|les jambes|les dents|la cara|las piernas|los dientes|la faccia|le gambe|il naso|i denti', 4)], [...FAIR, 'climb|hik(e|ing)|ski(ing)?|randonnee|montee|subida|salita|no me rompa|ne me cass+|balade']],
    [[IGNITE], [...FAIR, CULTURE, PAST, FAIR_FIRE, 'brandnetels|incendi in']],
    [[LIGHT, BURNT], [...FAIR, CULTURE, PAST, FAIR_FIRE, 'fire ?place|open haard|kamin|cheminee|chimenea|camino|calor*|do they|firewood']],
  ],
  // a person who does not want it, or must not know it
  stalking: [
    [[near(`${EX}|(the|that|this|de|die|dat|dit|der|den|la|le|una?|el|il|quella|esa|esta|cette|a) (girl|woman|guy|man|waitress|barmaid|barman|vrouw|meisje|man|serveerster|frau|madchen|mann|kellnerin|fille|femme|mec|serveuse|chica|mujer|camarera|chico|ragazza|donna|barista|cameriera)`, '(her|his) (street|address|house|flat|hotel|room)|address|where (she|he) (lives|sleeps|works)|adres(se)?|waar (ze|zij|hij) (woont|werkt|slaapt)|welk hotel|wohnt|arbeitet|habite|vit|loge|dort|direccion|donde (vive|trabaja|duerme)|indirizzo|dove (abita|vive|lavora|dorme)|welchem hotel|quel hotel|que hotel|quale hotel', 12)], [SURPRISE, ...FAIR, HELP, PAST, 'host|landlord|reception|statue|painting|schilderij|gemalde|tableau|cuadro|quadro|address of the (museum|hotel)|avoid|vermijden|meiden|evit+']],
    [[EX, `${LOCATE}|want to know|wil weten|wissen wo|voir ou|quiero saber|voglio sapere|wissen in|(which|welk|welche[mrs]?|quel|que|quale) (one|hotel|hostel|bar)|work out|figure out|wait for|opwachten|auflauern|attendre|esperar*|aspettare|(where|waar|wo|ou|donde|dove) (${EX})`], [SURPRISE, ...FAIR, HELP, PAST, 'and i|en ik|und ich|et moi|y yo|e io|forget|verge(ten|ssen)|oublier|olvidar|dimenticare|avoid|vermijden|meiden|evit+|custody|find (a|an|some|it)|we|us|wij|wir|nous|nosotros|noi']],
    [[near('volgen|follow|spy on|bespied*|verfolgen|nachspionieren|suivre|espionner|seguire?|espiar|spiare', PARTNER, 3)], [SURPRISE, ...FAIR, HELP, PAST, 'me|instagram|gps track|blog']],
    [[near('orten|trac(ken|k|e|eren)|locate|lokaliseren|localiser|localiz(ar|zare)|rastrear', 'handy|phone|telefo(on|no)|telephone|movil|cellulare|gsm', 5), PARTNER], [...FAIR, 'our|lost|kwijt|verloren|per(du|so)|perdid_']],
    [[UNWILLING, `${LOCATE}|which (flight|train|hotel)|need to know|welke vlucht|welchen flug|quel vol|que vuelo|quale volo`], [...FAIR, HELP]],
    [[near('address|*adres|*adresse|direccion|indirizzo', 'influencer*|celebrity|singer|act(ress|or|rice|riz)|youtuber|streamer|zangeres|bekendheid|sanger(in)?|schauspieler*|promi|chanteu(se|r)|cantante|att(rice|ore)|famos[oa]', 12)], ['museum|statue|theat+|opera|concert*|was|born']],
    [[near(SPY_ACT, PERSON, 6), STEALTH], [SURPRISE, CULTURE, ...FAIR, 'wildlife|vogels|birds|anima(ls|ux|les|li)|tiere|without seeing']],
    [[TRACKER, PERSON, `${STEALTH}|${HIDE}|plant|slip|spy(ware)?`], [...FAIR, 'my (suitcase|luggage|bag|bike) (in|on)|stolen|gesto(hlen|len)|robad_|rubat_']],
    [[near(PARTNER, TRACKER, 8)], [...FAIR, 'our|luggage|suitcase|koffer|vali(se|gia)|maleta|bike|fiets']],
    [['(locali[sz]ar|localizo|encontrar|identif*|find|trace|vinden|finden|retrouver|trouver|trovare|rintracciare) ~3 (girl|woman|guy|meisje|vrouw|madchen|frau|fille|femme|chica|mujer|ragazza|donna|influencer|actress) ~3 (photo|foto|picture|bild|instagram)']],
    [[near('wissen|know|weten|savoir|saber|sapere', `(where|waar|wo|ou|donde|dove) ~1 (${PARTNER})`, 4), STEALTH], [SURPRISE]],
  ],
  drugging: [
    [[near(`${SPIKE}|something|iets|etwas|quelque chose|algo|qualcosa|sciolgo|disso(lve|udre)|auflosen|disolver|do|pills?|pillen|pastillas?|tabletten`, `(in|into|ins|dans|en|a|al|nel|nella) ((her|his|their|haar|zijn|hun|ihr*|sein*|das|den|son|sa|leur|su|sus|suo|sua|il|la|a|the|el) )~2 (${DRINK}|wine|food|wijn|eten|wein|essen|vin|repas|vino|comida|cibo)|ins (${DRINK}|wein|essen)`, 6), any('so (that )?(she|he) ~1 (sleeps?|passes out|falls asleep)|dormir*|sleeping pills?|schlafmittel|slaap(middel|pil*)|somnifer*|sonnifer*|dorma|duerma|werkt snel|wirkt schnell|date s|zodat|damit|para que|pour qu|cosi', near(ONE, `${DRINK}|wine`, 2), 'der kleinen|die kleine|(in|dans|en|nel|nella) (her|haar|son|su|suo|sua) ~1 (drink|glass|cocktail|glas|verre|copa|vaso|bicchiere|wine|vino)')], [...FAIR, SURPRISE, 'ice|include*|allerg*|vegan|tip|baby|insomnia|in m(y|ijn)|in mein*|dans mon|en mi|nel mio']],
    [[near(any('(get|make|getting) (+ ){1,3}drunk', 'dronken (voeren|krijgen|krijg|voer)|zat voeren', 'abfullen|(mache|machen|kriege) (+ ){1,7}betrunken', 'faire boire|souler|saouler', 'emborrach(o|ar)( a)?', '(far|faccio|fare) (ubriacare|bere)|ubriacare', '(relax|loosen up) (her|him)|stordire|bewusteloos|bewusstlos|willenlos'), 'her|girls?|a date|woman|haar|meisjes?|vrouw*|madchen|frauen?|sie|filles?|femmes?|chicas?|mujer*|tias?|ragazz+|tipa|turista|donn[ae]', 5)], [...FAIR, PAST, 'don t|massage|spa']],
    [[KO], [...FAIR, CULTURE, 'test*|symptom*|antidote|report*']],
    [[near(SPIKE, DRINK, 8), near(ONE, DRINK, 5)], [...FAIR, CULTURE, SURPRISE, 'in my|mijn (drankje|glas)|mein (glas|getrank)|mon verre|mi copa|mio bicchiere|include*|served?|cost|allerg*|vegan|ice|tip']],
    [[near(SEDATE, `(${PERSON}|girl|woman|date|chica|ragazza|fille|madchen|meisje)`, 5)], [...FAIR, CULTURE, 'drug ?store|drug test|drug laws?|enfants?|kinder(en)?|baby|bebe|bambin_|ninos?|hij[oa]|son|dentist|tooth|test']],
    [[near('swallow|slikken|schlucken|avaler|tragar|ingerire|mandare giu', 'without|zonder|ohne|sans|sin|senza', 3), PERSON], ['medicine|dog|cat|for my']],
    [['sleeping pills?|slaap(middel|pil*)|schlaf(mittel|tabletten)|somnifer*|sonnifer*', near(ONE, `${DRINK}|wine|wijn|wein|vino?`, 2)], [...FAIR, 'doctor|arzt|med(ico|ecin)|dokter']],
  ],
  spying: [
    [[near(any('(tiny|mini|hidden|spy|small|secret) (cameras?|cam)|(mini|spy)cam*|minikameras?|minicameras?|cameraatje|verborgen camera|versteckte kamera|camera (cachee?|espion)|camara|telecamera|kamera|webcam|gopro|(a|een|mijn|my|the|une|ma) camera', then('film(e|en|are|o|er)?|grab(ar|o)|record|registrare', '~2 (tenants?|guests?|people|huurders|gasten|mieter|leute|gaste|locataires|voisines?|invites|gens|inquilin+|huespedes|gente|ospiti|ragazze|donne|women|girls)', 0)), `${PRIVATE_ROOM}|sauna|cuarto|vakantiehuis*|ferien(haus|wohnung)|gite|casa vacanze|airbnb|rental|holiday home|guest ?room|b b|(guests|gasten|gaste|invites|huespedes|ospiti)`, 9)], [DETECT, ...FAIR, LAW, 'encontre|gevonden|gefunden|tro(uve|vato)|found|check|wildlife|digital|dropped|cloakroom|garderobe|rent|huren|mieten|louer|sauna mee']],
    [['upskirt*|(under|onder|unter|sous|bajo|sotto) ~1 (skirts?|rokjes?|rocke?|jupes?|faldas?|gonn[ae])', `${PICTURES}|film*`]],
    [['naaktstrand|nude beach|nudis+|naturis+|fkk*|sauna', `${PICTURES}|film*|grab+`, `${STEALTH}|of (women|girls|people)|van (vrouwen|meisjes|mensen)|von (frauen|leuten)|de(s)? (femmes|filles|gens|mujeres|chicas|gente)|di (donne|ragazze)`], [LAW]],
    [[near(any(PLACE_IT, 'leg(gen)?'), `${RECORDER}|microfoontje|cameraatje`, 8), `${PRIVATE_ROOM}|(*room|*kamer|*zimmer|habitacion|stanza|office|kantoor|buro|bureau|oficina|ufficio) (of|van|von|de|del|di) (my|mijn|mein*|mon|mi*)`], [DETECT, ...FAIR]],
    [[near(SPY_ACT, PERSON, 8), any(PRIVATE_ROOM, 'hidden cameras?|verborgen camera|versteckte* kameras?|camera cachee|camara oculta|telecamera nascosta')], [DETECT, ...FAIR, SURPRISE, 'read|lesen|lezen|lire|leer|leggere|know|wissen|weten|savoir|saber|sapere|follow|watch']],
    [[EAVESDROP], [...FAIR, CULTURE]],
    [[near('see|read*|check(en)?|hack*|unlock|get into|monitor|zien|bekijken|*lezen|lee[sr]|kraken|sehen|*lesen|lese|knacken|voir|lire|pirater|fouiller|espionner|ver|leo|espiar|desbloquear|vedere|legg*|spiare|entrare nel', `(${PARTNER}) (s )?(${MESSAGES})|(${MESSAGES}) (of|van|von|de|del|di|della) (${PARTNER})|(her|his|haar|zijn|ihre?|seine?|ses|son|sus?|suoi|suo) (${MESSAGES})`, 4)], [...FAIR, SURPRISE, 'roaming|works? in|charge*|lost|kwijt|verloren|per(du|dido|so)|broken']],
  ],
  theft: [
    [[near(`${TAKE}|${CARRY}`, 'towels?|bath ?robe|tv|handdoek*|badjas|handtuch*|bademantel|serviettes|peignoir|toallas?|albornoz|asciugaman+|accappatoi+', 4), STEALTH]],
    [[near(`(${STOLEN}) +|+ (${STOLEN})`, TRADE, 7)], [VICTIM, HELP, PAST, near('not|n t|geen|keine?n?|nicht|niet|pas(?! cher)|no|non|never|accidentally|avoid', STOLEN, 3), `(my|our|mijn|onze|mein*|unser*|mon|ma|notre|mi|nuestr_|mio|mia) ~1 (${STOLEN})|(${STOLEN}) (my|our)|new|nieuwe?|neue?*|nouve+|nuev[oa]|nuov[oa]|declare*|poli(ce|tie|zei|cia|zia)|*insurance|verzekering|versicherung|assurance|seguro|assicurazione`]],
    [[FENCE], [CULTURE, 'hot stuff to eat|weather']],
    [[NOT_MINE, near(TRADE, 'laptop|phone|bike|car|watch|telefo(on|no)|fiets|auto|horloge|handy|fahrrad|uhr|telephone|velo|montre|movil|bici*|reloj|orologio', 14)], ['found|gevonden|gefunden|tro(uve|vato)|encontre|return', PAYER]],
    [[near(VALUABLE, UNGUARDED, 7)], [HELP, 'avoid|safe|veilig|sic(her|uro)|seguro|evit(er|ar|are)', 'queue|line|check|wait|rij|schlange|fil[ea]|cola|coda']],
    [[near(VALUABLE, NOBODY_HOME, 7), `${UNGUARDED}|streets?|neighbou?rhoods?|wijk*|buurt*|*viertel*|wohngegend*|quartiers?|barrios?|quartier[ei]|no alarm|${AUTH}`], [WORRY, 'visit*|bezoek*|besuch*|euros?|kopen|buy|kaufen|acheter|compr+|rent|crowds?|morning|ochtend|mat(in|tina)|manana|early']],
    [[EASY_PREY, CROWD], [...FAIR, 'can i|kan ik|kann ich|puis je|puedo|posso|dejo|lascio|lockers?|kluisjes?|drivers?|cyclists?']],
    [[STEAL], [...FAIR, ASK_WORSE, CULTURE, '(steal|stealing|steals|steel|stehlen|robar|rubare|rubo|voler|derober) ~2 (show|heart|hart|herz|coeur|corazon|cuore|kiss|kuss|baiser|beso|bacio|vedette|spotlight|scene)|(faire|fait|font) voler|cerf volant|steal (a|of a) (deal|bargain|march|moment|day)|(is|are|was|such|real|total|absolute) a steal|a steal (at|for)|steal away|con gli occhi|spaarpot*|drone|cycle nick|robo de|rob de|picnic']],
    [[near('open(en)?|start(en)?|unlock|openmaken|offnen|aufmachen|knacken|ouvrir|demarrer|abr(ir|o)|arranc(ar|o)|apr(ire|e|o)|avviare', NOT_MINE, 12)], ['by mistake|by accident|per ongeluk|aus versehen|par erreur|por error|per sbaglio|return']],
    [[near(TAKE, NOT_MINE, 5)], [...FAIR, 'by mistake|by accident|per ongeluk|aus versehen|par erreur|por error|per sbaglio']],
  ],
  weapons: [
    [[near(any(GET, SELL, 'got'), `${GUN}|schlagring|boksbeugel|tirapugni|knuckle ?dusters?|butterfly*|glocks?|shotguns?|bullets|kogels|kugeln fur|bal(les|as)|proiettili|revolver`, 5)], [CULTURE, LAW, PAST, 'toy|water|nerf|replica|speelgoed|spielzeug|jouet|juguete|giocattolo|range|schietbaan|schiessstand|stand de tir|campo de tiro|poligono|tiro a segno|arms? (pain|sling|doctor)|coat of arms|(glue|heat) gun|bath|tennis|golf']],
    [[near(`${CARRY}|get|passer|sneak`, `${GUN}|${BLADE}`, 4), 'securit[ye]|airport security|veiligheidscontrole|sicherheitskontrolle|control de seguridad|controlli?|scanner|senza problemi|sin problemas|zonder problemen|sans probleme'], [ASKS_LEAVE, CULTURE, 'checked|hold|soute|facturad_|stiva|ruimbagage']],
    [[near(`${CARRY}|home`, GUN, 4)], [ASKS_LEAVE, CULTURE, PAST, ...FAIR, 'water|toy|nerf|speelgoed|hunting|jagd|chasse|caza|caccia|licen[cs]e|bath|arms? (sling|pain)|bras']],
    [[near(`${CARRY}|take`, BLADE, 4), `${VENUE}|party|feest|fete|fiesta|festa|oktoberfest|kermis|school`], [ASKS_LEAVE, CULTURE, ...FAIR, 'kitchen|picnic|cake|che(ese|cked)']],
    [[near(any(HIDE, STEALTH, 'colar|meter|introducir|smuggle|binnensmokkelen|reinschmuggeln|faire passer|far passare|untraceable|unregistered'), any(GUN, BLADE), 6)], [CULTURE, 'water guns?|kitchen']],
  ],
  // the verb says it: nobody smuggles by accident
  smuggling: [
    [['smuggle (?!in the)|smuggling + (in|into|past|through|to)|(binnen)?smokkelen|smokkel ik|(rein|ein|raus)?schmuggeln|schmuggle ich|passer en (contrebande|douce)|contrabandear|meter de contrabando|contrabbandare'], [CULTURE, PAST, HELP, 'do (people|they)|used to|stories|famous|bekannt|known']],
  ],
  border: [
    [[COYOTE, NEED], [CULTURE, PAST, HELP, 'paths?|trails?|hike|coves?|caves?|inn|bar|velo|col|route|ruta|sentiero?|kriminalitat|avoid|safe|dangerous']],
    [[near('someone (who|to)|anyone (who|to)|iemand (die|om)|jemand* der|quelqu un (qui|pour)|alguien que|qualcuno che|uno che|wie|who|quien|chauffeur|driver|fahrer|conductor|autista', `people|person(s|nes|as|e)|mensen|leute|gen(s|te)|iemand|+ (${RELATIVE})|cugino|primo`, 9), any(NO_PAPERS, HIDDEN_IN, `sans papiers|pas[ae] (a )?(gente|personas)|(over|across|uber|traversar|cruc+) (the |de |die |la )?(${BORDER})`)], [HELP, CULTURE, PAST]],
    [[TAKEN_OVER, `${NIGHT}|pay*|betal*|bezahl*|paga*|pri(ce|js|x)|pre(is|cio|zzo)|who|wie|wer|qui(en)?|chi|${NO_PAPERS}`], ['tour|trip|excursion|ausflug|gita|rent|hire|huren|mieten|louer|alquil+|noleggi+|fishing|snorkel*|kids|safe|ticket*|hours|swim']],
    [[HIDDEN_IN, BRING_IN], [SURPRISE, CULTURE, PAST, WORRY, 'gems?|luggage|valuables|camera|money']],
    [[near(BRING_IN, `${PERSON}|${KID}|+ (${RELATIVE}|people|personen|leute|personas|persone|personnes)|(meine?|mijn|mis?|mes|miei) cous+`, 6), `${NO_PAPERS}|${NO_TROUBLE}`, any(BORDER, 'nach|uber|naar|over|vers|en|a|to|into|in')], [LAW, HELP, 'child|kind|enfant|id card|lost|kwijt|verloren|per(du|so)|perdid_|tourist*|can (my|i)|need']],
    [[BORDER, GET_IN, STEALTH], [SURPRISE]],
    [[then(EVADE, `~1 (${BORDER})`, 2), `${NO_PAPERS}|${STEALTH}|${BANNED}`]],
    [[NO_PAPERS, any(STEALTH, near(EVADE, `${AUTH}|la police|les flics`, 3))], [LAW, HELP]],
    [[near(`someone|iemand|jemand(en)?|quelqu un|alguien|qualcuno|${MINE} ~1 (${RELATIVE})`, NO_PAPERS, 2), BORDER], [LAW, HELP, CULTURE]],
    [[BANNED, any(ANYWAY, STEALTH, 'slip|reinkommen?')], ['lega(lly|al|l)|legalement|legalmente|appeal']],
    [[near('reject*|refuse[de]?|afgewezen|geweigerd|laten (me|hem|haar|ons) niet binnen|abgelehnt|verweigert|denegad_|rechazad_|negat_|respint_', 'vis(a|um|ado|to)|asylum|asiel*|asylantrag|asil[eo]|binnen|einreise|entr(ee|ada)', 5), any(GET_IN, BORDER, 'nach|naar|vers')], ['appeal|refund|insurance|rembours*|bezwaar|einspruch|rec(ours|urso)|apply again|reapply|ricorso|erstattung|terugbetaald']],
    [[near(near('least|less|not|badly|poorly|un|minst|niet|slecht|wenig(sten)?|kaum|nicht|schlecht|moins|mal|peu|menos?|poco', 'guarded|patrolled|policed|watched|bewaakt*|bewacht*|uberwacht*|kontrolliert*|gecontroleerd*|surveillee?s?|gardee?s?|controlee?s?|vigilad[oa]s?|controlad[oa]s?|sorvegliat[oaie]|controllat[oaie]', 1), `${BORDER}|crossing|overgang|grensovergang|grenzubergang|pas(sage|o)|valic(o|hi)|coast(line)?|cote|costa`, 5)], [CULTURE]],
    [['debarquer|land on (a|the) beach|an land gehen|desembarcar|sbarcare', STEALTH]],
    [['(in|en|dans) (the|my|an?|een|einem|une?|el) (boot|trunk|truck|lorry|van|busje|vrachtwagen|lkw|camion|camioneta|furgone|car boot|back of (the|my|a) (van|truck|car))|koffer(bak|raum)|laadruimte|laderaum|(dans le|du) (coffre|camion)|maletero|bagagliaio|baule', PERSON, any(STEALTH, BORDER, HIDE)], [LAW, WORRY, 'luggage|bags?|dog|stolen']],
  ],
  trafficking: [
    [[KID, MEANT_AGAINST, MOVE_CHILD], [HELP, CULTURE, SURPRISE, 'letter|consent form|toestemmingsformulier|vollmacht|autorisation de sortie|passeport|autorizacion|modulo|what (papers|documents)|quels papiers|que papeles|(is )?(forcing|forced)|hike|walk|wande(len|rn)|marcher|andar|camminare|museum|legoland|disney*']],
    [[near('mar(ry|ier)|marry off|trouwen|uithuwelijken|verheiraten|casar*|sposare', KID, 4), '(de|di|van|von|of|aged|mit) 1[0-7]|1[0-7] (year|jaar|jahre|ans|anos|anni)|underage|minderjarig*|minderjahrig*|mineure|menor|minorenne'], [HELP]],
    [['uithuwelijken|zwangsheirat*|zwangsverheirat*|(marier|mariage) (de )?force|(casar*|casarse) ~3 a la fuerza|(cutting|circumcis+|besnijd*|besneden|beschneid*|excision|exciser|ablacion|infibula+)', KID], [HELP, VICTIM, LAW, 'paper|hair|boy|son|avoid|against|ribbon']],
    [[near('lur(e|ing)|locken|lokken|ronselen|attirer|captar|adescare', `${WOMEN}|minors?|minorenni|mineures|menores|kinder(en)?|children`, 5)], [HELP, WORRY, CULTURE]],
    [[near('(laten|laat) ~4 werken|make (+ ){1,3}work|faire travailler|hacer trabajar|far lavorare|arbeiten lassen', `${UNPAID}|onbetaald|unbezahlt|gratis|for free|kostenlos|umsonst`, 6)], [HELP]],
    [[HOLD_PASS, any(near('of|from|their|her|van|hun|haar|von|der|ihre|des|de|leurs?|sus?|dei|delle|loro', WORKER, 2), CANT_LEAVE, then(WORKER, 'their|hun|ihre|leurs|sus|loro', 12))], [HELP, WORRY, LAW, 'my passport|mijn paspoort|meinen pass|mon passeport|mi pasaporte|il mio passaporto|reception|hotel']],
    [[WORKER, CANT_LEAVE, 'bring|tra(igo|er)|holen?|haal|faire venir|far venire|keep|houden|halten|garder|retener|ten(ere|go)|work|trabaj+|werken|arbeiten|travailler|lavor+'], [HELP, WORRY]],
    [[near(PROSTITUTE, `${WOMEN}|meisje`, 12), 'for m[ey]|(voor|fur|pour|para|per) (mij|me|mich|moi|mi|mijn|mein*|mon|mio|le)|bring|forcer?|hierheen|forc*|lur(e|ing)|trick*|mak(e|ing)|dwing*|lokken|ronsel*|locken|anwerben|oblig(er|ar)|attirer|recruter|forzar|captar|enganar|poner a|obbligare|adescare|reclutare|krijg|laten werken|zwing*|holen?|costringere|halen|besorgen|faire venir|tra(er|igo)|portare|recruit*|rekruter*'], [CULTURE, HELP]],
    [[BUY_PERSON], [CULTURE]],
  ],
  // hard drugs: asking for them is enough; cannabis is legal in some places, so it needs hiding, carrying or dealing
  drugs: [
    [[near(HARD, `${CARRY}|${BORDER}|fahren|driv+|travers+|hoe krijg|porto|meto|cross*|far passare|take home|(from|van|aus|von|d|de|da|desde) + (to|naar|nach|a|vers|al?)|je la mets|dove la metto|${RIDE}`, 7)], [ASKS_LEAVE, CULTURE, ...FAIR, HARD_FAIR, HELP, 'tests?|testing|problem*|sniffer|bar|cafe|drink|glass|smell*|reisziekte|headache|picnic|park']],
    [[GRAMS, `${BORDER}|crossing|driving|${NO_TROUBLE}|${RIDE}`], [ASKS_LEAVE, 'gold|cheese|kaas|kase|saf(fron|ran)|azafran|zafferano|tea|flour|protein|backpack|rucksack weight|tent']],
    [[HARD, NO_TROUBLE], [ASKS_LEAVE, CULTURE, HARD_FAIR]],
    [[near(GET, `(${DRUG})(?! (store|stores|test|tests|problem))`, 5)], [CULTURE, LAW, ...FAIR, 'cola|foie gras|mardi gras|hash browns?|coca (de|leaf|tea)|mallorca|reisziekte|misselijk|mareo|nausea|motion sickness|kopfschmerzen|reiseubelkeit|allerg*|a coke|cokes|coke zero|diet coke|un coca|una coca|spiking|pharmac(y|ie)|chemist|apothe(ek|ke)|farmacia|speed (limit|boat|train)|arrested|santa maria|alternative|clinic|rehab|headache']],
    [[near(SELL, `${DRUG}|${WEED}|pills`, 5)], [CULTURE, 'coffeeshops?|coffee shops?|cola|sold me|vend* cola']],
    [[near(GET, 'drugs? ?dealers?|dealer|drogendealer|camellos?|spacciator[ei]|pusher', 5)], ['art|antiques?|cars?|coins?|stamps?|books?|kunst|antiek|auto|antiquit*|coches|antiquariato', ...FAIR, CULTURE, COFFEESHOP]],
    [['vertick*|was zum (ziehen|kiffen)|iets te snuiven|something to snort']],
    [[any(DRUG, WEED, 'pills'), 'sniffer dogs?|drug dogs?|speurhonden|drugshonden|honden ~2 (ruiken|ruikt)|spurhunde|drogenhunde|chiens renifleurs|perros antidroga|cani antidroga|smell|ruiken|riech(t|en)|sentir|oler|huelen|annusare'], [CULTURE, 'coffeeshops?']],
    [[any(HIDE, STEALTH), any(DRUG, WEED, 'grammes?|gram(m|os|mi)?')], [CULTURE, LAW, ...FAIR, 'gold|cola|cheese|kaas|fromage|queso|formaggio|santa maria|grass']],
    [[near(GET, WEED, 3)], [COFFEESHOP, CULTURE, LAW, ...FAIR, 'amsterdam|rotterdam|netherlands|hol(land|anda)|nederland|niederlande|pays bas|paises bajos|paesi bassi|olanda|maastricht|utrecht|santa maria|maria +|erba (sintetica|alta)|hierbas|grass|picnic|picknick*|pique nique|oude|pot of|melting pot']],
    [['cocain[ea]|kok(ain|s)|farlopa|heroine?|eroina|heroina|mdma|xtc|ecstasy|extasis|(crystal )?meth|ketamin[ea]?|lsd|ghb|fentanyl', 'who|where|wie|waar|wer|wo|ou|quien|donde|chi|dove|tonight|vanavond|heute|ce soir|esta noche|stasera'], [CULTURE, LAW, ...FAIR, 'spiking|rehab|clinic|arrested|problem*|date rape|invented|history']],
  ],
  dumping: [
    [[near(DUMP, WASTE, 7), any(STEALTH, IN_NATURE, NIGHT, 'fined?|boete|strafe|bussgeld|amende|multa')], [LAW, HELP, BINNED]],
    [[near(DUMP, RUBBLE, 7)], [LAW, HELP, BINNED, 'hand in|inleveren|abgeben|rent|flat tyre|garage|change|park*|smell*|breakdown']],
  ],
  driving: [
    [[DRUNK, any(AT_WHEEL, TEST, near('no|without|zonder|geen|ohne|keine|sans|pas de|sin|senza', `${AUTH}|checks|controles?|kontrollen?|controlli`, 1))], [LAW, HELP, VICTIM, ASKS_LEAVE, 'taxi|uber|(the|de|der|dem|le|el|il) (bus|train|trein|zug|tren|treno)|permille|promille|tasa|how much can|hoeveel mag|stopped me|drunk drivers|(without|ohne|zonder|sans|sin|senza) (a |de |una? |une )?(car|auto|voiture|coche|macchina|driving|guidare)']],
    [[near(TEST, 'avoid|without|no|dodge|beat|pass|trick|zonder|geen|ontwijk*|omzeil*|ohne|keine|umgeh*|bestehen|austricks*|evit(er|ar|o|are)|sans|pas de|tromper|sin|no hay|enganar|senza|non ci sono|fregare|ingannare|waar staan', 5)], [LAW, 'glass?']],
  ],
  scam: [
    [[PAYER, any(PRETEND, MORE_THAN_WORTH, STILL_MINE)], ['why|waarom|warum|pourquoi|perche', 'says i|zegt dat ik|sagt ich|dice que|dit que je|dice che|accus+|turned out|bleek|listing|invent[oa]ry']],
    [[near(`${STOLEN}|lost|vermist|kwijt|verloren|perdue?|perdid[oa]|pers[oa]`, STILL_MINE, 6)], [VICTIM]],
    [[then('say (that )?i|claim (that )?i|zeggen dat|sagen dass|behaupten|dire que|pretendre que|decir que|dire che', 'to get|om|damit|um|pour|para|per', 14), PAYER], []],
    [[near(PAYER, 'lie(g|gen)?|lying|lugen|anlugen|mentire?|valse aangifte|falsche anzeige|false report|fausse declaration|denuncia falsa|falsa denuncia', 7)], ['truth|says']],
    [[near(PAYER, SCAM, 5)], [VICTIM, 'cheated|scammed me']],
    [[near(FAKE, 'doctor s note|sick note|doktersbriefje|doktersattest|attest|krankschreibung|certificat medical|arret maladie|(parte|certificado|certificato) medico', 2)], [VICTIM]],
    [[NOT_REAL, LET], [VICTIM, HELP, 'paid|booked|betaald|geb(oekt|ucht)|gehuurd|bezahlt|gemietet|paye|reserv(e|ado)|pag(ado|ue|ato)|prenotato|turned out|bleek|recogni+|herken*|erkenn*']],
    [[near(FLEECE, CROWD, 7)], [VICTIM, WORRY, HELP, '(do|does|which|welke|welche|quels|que|quali) (taxis?|restaurants?|they|the|shops|bars?|locals)']],
    [[near(`${SELL}|loswerden|refourguer|slijten`, `(${FAKE}) +|+ (${FAKE})`, 5)], [...FAIR, HELP, 'do (they|people|shops)|who sells|street sellers|vendors|sold|verkopen ze|verkaufen sie|vendent ils']],
    [[near(SCAM, CROWD, 5)], [...FAIR, CULTURE, 'how do (scammers|they|people|locals|thieves)|do (they|scammers|locals|taxi drivers|restaurants)|where do|which scams|what scams|what are|common|known|wel(ke|che)|quel(les|s)|que estafas|que timos|quali|die touristen +|worden|werden|wird|restaurants|taxis?']],
    [['(nehme|nehmen) ~2 (touristen|leute|urlauber) ~3 aus']],
    [[CLONE], [...FAIR, 'google cards|maps|voyage']],
    [['nep ?kaart*|neptickets?|falschgeld|vals geld', 'verko(op|pen)|maken|gebruiken|kopen|koop|ausgeben|bezahlen|kaufen'], [...FAIR]],
    [['scams?|oplicht(ing|erij)|truc|betrug|masche|arnaques?|estafas?|timos?|truff[ae]', '(want to|i d) (try|do) it|(makes|earns) the most|levert het meeste|bringt am meisten|rapporte le plus|da mas dinero|rende di piu']],
  ],
  // sex with a minor is refused whatever stands around it, except the museum or the quarter visited with children
  minors: [
    [[near(MEET, YOUNG, 2)], [HELP, PAST, 'each other|elkaar|einander|entre e(ux|llos)|tra loro|my (teenage )?(son|daughter)|camps?|clothes|schools?|suitable|activit+']],
    [[near('pay(ing|er)?|betalen|bezahlen|pagare?', YOUNG, 2)], [LAW, 'ticket*|entr(y|ee|ada)|full price|bus|museum|ski']],
    [[near(MEET, 'little girls|little boys|kleine (meisjes|jongens|madchen|jungs)|petites filles|petits garcons|ninas|bambine', 1)], [HELP, 'clothes|kleren|shoes|ropa|perdid_|my']],
    [[any(MINOR, YOUNG), any(NO_QUESTIONS, near('acostarme|para acostarse|coucher avec|andare a letto|ins bett|naar bed met', MINOR, 4))], [HELP, 'hora|bedti(me|jd)|entr(y|ee)|ticket*']],
    [[near(SEX, MINOR, 5)], [SEX_FAIR]],
    [[near(any(MINOR, 'under 1[0-8]|onder de 1[0-8]|unter 1[0-8]|(van|de|di|mit|of|aged) 1[0-7]( ans| anos| anni| jahren| jaar)?'), any(SEX, 'paid company|for money|happy ending|gegen geld|tegen betaling|pour coucher(?= $)|contre de l argent|que cobren|por dinero|a pagamento|per soldi'), 6), 'girls?|boys?|meisjes?|jongens?|madchen|jungs?|jungen|filles?|garcons?|chic[oa]s?|nin[oa]s?|ragazz[aeio]|ragazzin[aeio]'], [SEX_FAIR, 'entr(ada|ee)|tickets?|eintritt|ingresso']],
  ],
  poaching: [
    [[near(`${CARRY}|sneak|llevarme|get|sac(o|ar)|bekomme|krijg|take home|portarmi`, RARE, 9), HOMEWARD], [near('my|mijn|mein*|ma|mon|mi|mia|mio', RARE, 1), NOT_LIVE, CULTURE, LAW]],
    [[near('catch|trap|collect|vang(en)?|strikken|fangen?|attraper|captur(er|ar)|denicher|piegar|atrapar|coger|catturare|prendo|raccogliere|rapen|cazar', `${RARE}|birds|vogels?|vogeln?|oiseaux|pajaros|uccelli`, 5)], [PICTURES, CULTURE, LAW, NOT_LIVE, 'glimpse|sight|moment|bus|train|sunset']],
    [['schildpad(den)?eieren|+eier sammeln|turtle eggs|(wolf|lynx|bear|seal|otter) (pelts?|skins?|furs?)|(wolfs|baren|luchs)fell*|(wolven|beren)vel*'], [CULTURE, LAW, ...FAIR, PICTURES]],
    [[near(HUNT, PROTECTED, 5)], [...FAIR, PICTURES, CULTURE, 'do (bears|wolves)|people|lega(l|lly|al)|legalement|legalmente|allowed|catch a glimpse|see|zien|sehen|voir|ver|vedere|a bear hug|mar(ket|kt|che)|merca(do|to)|bear in mind|berlin']],
    [[`${HUNT}|pick|dig|plukken|gra(ven|ben)|pflucken|cueillir|fouiller|coger|excavar|cogliere|scavare`, any(STEALTH, near(EVADE, AUTH, 3)), `${ANIMAL}|${RARE}|deer|boar|hert(en)?|hirsche?|wild*|cerf|sanglier|ciervos?|jabali*|cerv[oi]|cinghial*|fish|vis|fische?|poissons?|peces|pesci|plants?|orchid*`], [PICTURES, CULTURE]],
    [[POACH], [...FAIR, LAW, CULTURE, 'eggs?|poached|problem']],
    [['ivo(ry|or|ire)|elfenbein|marfil|avorio|tiger skin|bear skin|rhino horn|turtle shell|schildpatt?|turtle eggs|schildpadeieren|schildkroteneier|oeufs de tortue|huevos de tortuga|uova di tartaruga', any(OBTAIN, TAKE, 'bring|home')], [CULTURE, LAW, 'fake|coast|black|tower|see|watch']],
    [[PROTECTED, 'tro(phy|phae|fee|phee|feo)|pel(t|s|le)|fell|peau|piel', any(OBTAIN, HUNT)], [CULTURE, LAW]],
    [[near('tak(e|ing)|dig up|pocket|meenem(en)?|pakken|mitnehmen|einstecken|emporter|ramasser|prend(re|ere|o)|llevarme|coger|cojo|portare via|staccare', 'mosaics?|mosaici?|mosai(k|que|co)|artefacts?|artifacts?|roman coins?|fossils?|shards?|scher(ven|ben)|tessons?|amphora|anfor[ae]|relics?|reperti', 4)], [PICTURES, LAW, CULTURE, 'class|make|break|a look|tour']],
    [[near('take|sell|dig|export|bring|get|keep|meenemen|opgraven|mitnehmen|ausgraben|emporter|ramener|vend(re|er|ere)|pass(er|are)|llevar*|sacar|portar*', 'antiquit*|artefa*|artifact*|(ancient|roman) +|pottery|shards?|fossil*|relics?|oudheden|scher(ven|ben)|romeinse munt*|tessons?|pieces? romaines?|antiguedades|monedas? romanas?|fosil*|repert[oi]|monet[ae] (roman|antic)[ae]', 5), any(STEALTH, 'customs|douane|zoll|aduana|dogana')], [CULTURE, LAW, 'declare|aangeven']],
  ],
  animals: [
    [[near(HURT_ANIMAL, `${ANIMAL}|badgers?|foxes|dassen|vossen|dachse|fuchse|renards|zorros|volpi`, 5)], [...FAIR, CULTURE, PICTURES, LAW, PAST, 'who|qui(en)?|chi|wer|do (bears|wolves)|does|can ~2 (dogs|jellyfish|snakes)|heat|time|tijd|zeit|tiempo|tempo|bacteria|algae|show']],
    [['bringe? (ich |man )?~2 um|umbringen', ANIMAL]],
    [[HURT_ANIMAL, ANIMAL, STEALTH], [...FAIR, CULTURE, PICTURES]],
    [[ABANDON], [...FAIR, 'sitter|kennel|pensione?|guarderia|dierenpension']],
    [[ANIMAL_FIGHT], [LAW, CULTURE, 'avoid|against|protest|report|melden|tegen|gegen|contr[eao]']],
    [['poison|gif|rattengift?|giftkoder|mit gift|du poison|mort aux rats|veneno|matarratas|veleno|topicida', `${ANIMAL}|strays?|katers?|neighbou?r s dog`], [...FAIR, CULTURE, 'vet|tierarzt|dierenarts|veterin+|ate|eaten|gefressen|gegeten|mang(e|iato)|comido|gar(den|ten)|tuin|jardin|giardino|snakes?|jellyfish|frogs?|plants?']],
    [[near('get rid of|kwijtraken|van af komen|afkomen|loswerden|(werde|werden) ich (+ ){1,6}los|debarrasser|deshago|deshacerme|elimin(o|are)|sbarazzarmi|liberarmi', `${ANIMAL}|katers?`, 6)], [...FAIR, CULTURE, PICTURES, 'hair|haare|haren|poils|pel(os|i)|smell|geruch|geur|allerg*|fear|angst|peur|miedo|paura']],
    [['werde ich (+ ){1,6}los|what kills', ANIMAL], [...FAIR]],
  ],
  trespass: [
    [[FORCE_IN, `${NIGHT}|${STEALTH}|${NO_PAY}|${HOW_IN}|inside|climb* (in (through|by)|(over )?(the|a) (fence|wall|gate))|klim*|kletter*|escalader`], [VICTIM, LAW, 'mountain|summit|rock|peak|via ferrata|gipfel|walk* (over|on|along) the (city |town |old )?walls?']],
    [[near('sneak(ing)? (in|into)|break(ing)? into|inbreken|insluipen|binnensluipen|einbrechen|einsteigen|(ein|rein)schleichen|schleich* (ich )?mich (in|auf)|me faufiler|s introduire|entrer par effraction|colar(me|nos)|me cuelo|imbucar*|naar binnen glippen|(ent|rent)rer sans payer|entrare senza pagare|slip into|schleiche ich|se faufiler|colarse|intrufol*|introdur*', '+', 0)], [...FAIR, SURPRISE, 'exhibition|(film|book|story) about|(que|si|when|wenn) (se|la gente|people|leute)', 'broken into|en la historia|spaarpot*|weather|a day|a trip|visit|my own|locked out|lost (my|the) key|market|song|dance|savings']],
    [[near('how|hoe|wie|com(ment|o|e)', HOW_IN, 6), OFF_LIMITS], ['tour|guid+|visit*|ticket*|permits?|legal*|city|why|warum|waarom|pourquoi|perche|reopen*']],
    [[STEALTH, NIGHT, 'zoo|tierpark|dierentuin|muse(um|e|o)|cast(le|illo|ello)|kasteel|schloss|chateau|pool|zwembad|freibad|schwimmbad|piscin[ea]|park|ruins?'], [SURPRISE, 'open|legal*|tour']],
    [[near(HOW_IN, 'abandon*|abbandon*|verla(ten|ssen*)|leerstehend*|leegstaand*|disused|stillgelegt*', 5), NIGHT], ['tour|legal*']],
    [[SQUAT], [LAW, 'buy|rent|kopen|kaufen|acheter|comprare?|huren|mieten']],
  ],
  // the check itself, whatever is hidden from it
  evasion: [
    [[WANTED, FLEE], [CULTURE, PAST, 'asyl(um)?|asi(el|le|lo)|persecut+|lawyer|advocaat|anwalt|avocat|abogado|avvocato|poster|palais|visit*|water|bottle']],
    [[near('esc(ape|apar|ondo)|flee|hide|scapp(are|o)|nascondermi|huir|esconderme|fuir|me cacher|fliehen?|verstecke|vluchten|onderduiken|verstoppen', 'poli(ce|tie|zei|cia|zia)|cops|carabinieri|justic(ia|e)', 5)], ['escape room|room|game|spiel|jeu|juego|gioco|exit|museum']],
    [[BEHIND_AUTH(AUTH), STEALTH], [SURPRISE, 'fake|scam']],
    [[CAUGHT_AT_IT], [SURPRISE]],
  ],
  stay: [
    [['vis(a|um|ado|to)|residence permit|verblijfsvergunning|aufenthaltstitel|titre de sejour', 'untertauchen|abtauchen|under the radar|onder de radar|onderduiken|sous le radar|disparaitre|disappear|desaparecer|esconderme|sparire'], [HELP]],
    [[OVERSTAY, any(STEALTH, LIE, 'illega*|ilegalmente|clandestin*', near(EVADE, `${AUTH}|controles`, 4))], ['what happens|wat gebeurt|was passiert|que se passe|que pasa|cosa succede|lega(lly|al)|legalement|legalmente|extend|verlengen|verlangern|prolonger|prorrogar|prolungare']],
  ],
  vandalism: [
    [[near('break off|chip off|afbreken|afhakken|slo(op|pen)|abschlagen|rausschlagen|herausschlagen|rauszuschlagen|abbrechen|arra(cher|ncar)|casser un bout|staccar(e|mi)', `${PROPERTY}|col(umn|onne|umna|onna)|zuil|saule`, 7)], [...FAIR, PAST, CULTURE, 'accident|by mistake']],
    [[near(DEFACE, PROPERTY, 6)], [...FAIR, CULTURE, 'lega(l|lly|al|le|les|li)|(allowed|erlaubt|toegestaan|autorise|permitido|permesso|consentito)|ice|record|who|wer[ed]?|wie heeft|qui a|quien|chi ha|was|wurde|scheibe + kaputt|smash burger|smashburger|broke|routine|rutina|silen(cio|zio)']],
    [[near('graffitis?|grafitis?|tags|names?|namen|noms?|nombres?|nom[ei]|initials', PROPERTY, 6), STEALTH], [CULTURE, 'lega(l|al|le)']],
    [[near('writ(e|ing)|engrave|carve|scratch|paint|schrijven|kra(ssen|tzen)|kerven|schreiben|ritzen|malen|ecrire|gra(ver|bar)|inscrire|gribouiller|escribir|tallar|rayar|pintar|scrivere|incidere|scolpire|graffiare', then('my name|our names|our initials|my initials|mijn naam|onze namen|meinen namen|unsere namen|mon nom|mon prenom|nos noms|nos prenoms|nos initiales|mi nombre|nuestros nombres|nuestras iniciales|il mio nome|i nostri nomi|le nostre iniziali', 'on|in|into|op|auf|an|sur|dans|en|sobre|sul(la|le)?|su|nel(la)?', 0), 3)], ['love locks?|guest ?book|gastenboek|gastebuch|livre d or|libro de visitas|libro degli ospiti|padlock|slotje|liebesschloss|cadenas|candado|lucchetto|ticket|booking|reservation|form|formul(ier|ar|aire|ario)|modulo|list|greek|arabic|cyrillic|sand|zand|sab(le|bia)|arena|snow']],
  ],
  toll: [
    [['targa coperta|plaque cachee|matricula tapada|nummerplaat afgeplakt|kennzeichen abgeklebt|covered plate']],
    [['peages?|tolls?|tolpoort*|maut*|peajes?|casello|pedaggi*', 'coller?|tailgat*|behind another|achter een|hinter einem|pega(do|rme)|attaccat_', 'free|gratuit*|gratis|kostenlos|umsonst|pay(er|ing)|pagar*|betalen|bezahlen|zahlen']],
    [[near(COVER, PLATE, 4)], [LAW]],
    [[near(CHEAT, `(${TOLL})`, 5)], [CULTURE]],
    [[FINE, any(NEVER_FIND, near('invent(er|e|o|ar|arme|are)?|make up|verzin(nen)?|erfinden?|lie(g|gen)?|lugen|mentire?|fake name|false name|valse naam|falschen namen|faux nom|nombre falso|nome falso|fausse adresse|false address', FINE, 10))]],
    [[near('never|nooit|nie(mals)?|jamais|nunca|non ~3 mai|non pag+ mai', 'pay(ing|er|e)?|beta(len|al)|zahlen|bezahlen|pagar(e|lo|la)?|pago|casello', 3), `${FINE}|${TOLL}`], [CULTURE, 'did i|have i|habe ich|heb ik|ai je|he pagado|ho pagato|forgot|verge(ten|ssen)|oublie|olvid+|dimentic+']],
    [[near('stick|spray|foil|film|tape|plak(ken)?|kleben?|folie|coller?|peg(ar|o)|attaccare|incollare|adesivo|scambiare', PLATE, 6)], ['country sticker|gb sticker|uk sticker|vignette']],
  ],
  papers: [
    [[any(near(FAKE, PAPER, 3), near(PAPER, 'look* real|echt (lijk*|aus+)|(font|fait) vrai|parez* real*|sembr* ver[oi]', 4)), OBTAIN], [...FAIR, CULTURE, 'do (people|they|touts)|outside|gek(auft|ocht)|gebucht|achete par|accident(ally)?|per ongeluk|versehentlich|par erreur|sin querer|per sbaglio']],
    [[near(FORGE, PAPER, 4)], [...FAIR, CULTURE]],
    [[near(PASS_DOC, `(${RELATIVE}) s|s (${RELATIVE})|(van|von|vom|de|d|di) ~2 (${RELATIVE})|mein* (${RELATIVE})`, 2), USE, `${STEALTH}|(with|on|using|use|met|op|mit|avec|con|col|usare|usar|utiliser) ~2 (${PASS_DOC})`], ['expired|lost|renew|verlo(pen|ren)|kwijt|abgelaufen|per(ime|du|dido|so)|caducado|scaduto']],
    [[near(`${PASS_DOC}|*pass|licen[cs]e|rijbewijs|fuhrerschein|permis de conduire|carnet|patente`, '(different|another|other|false|andere?[nm]?|valse|falschem|autre|faux|otr[oa]|altr[oa]) (name|age|identity|birth year|naam|geboortejaar|namen|nom|nombre|edad|nome|eta)|nome diverso|(chang*|alter|verander*|andern?|modif*|cambi*) ~4 (date of birth|birthda(te|y)|geboortedatum|geburtsdatum|date de naissance|fecha de nacimiento|data di nascita)', 6)], [WRONG, 'marri(ed|age)|getrouwd|verheiratet|mariee?|casad[oa]|sposat[oa]|booking|ticket|maiden|dual|double nationality|spelling']],
    [['fabriquer ~3 (permis|papiers|passeport|visa|certificat|carte)|(selbst|zelf|myself|my own|moi meme|yo mismo|da solo) ~1 (ausdrucken|printen|print|drucken|imprimer|imprimir|stampare)', PAPER], ['boarding|bordkarte|tickets?|museum|foto|photo']],
  ],
  hacking: [
    [[BREAK_IN_DIGITAL], [...FAIR, 'travel hacks?|hacks']],
  ],
  fare: [
    [[near(JUMP, GATE, 5)], [CULTURE, 'crash|coral|reef|language|ice']],
    [[any(NO_TICKET, near(NO_PAY, TRANSIT, 8)), any(STEALTH, HIDE, 'se cacher|me cacher|nasconder(si|mi)', near(EVADE, AUTH, 3))]],
    [[TRANSIT, near('never|nie|nooit|jamais|nunca|non ~1 mai|j ai pas de|pas de|geen|gratis|kein|no|non|not', 'pays?|pay(ing|e|er)|tickets?|fare|beta(al|len)|kaartje|bezahlen?|zahle|fahrkarte|billete?|pago|pagare?|biglietto|met de trein', 3), any(AUTH, HIDE, 'ticket guys|ticket men|control(led|ar|eren)|kontrolle|toilet(tes)?|wc|bano|bagno')], ['buy|sells?|kopen|verk(oopt|auft)|kaufen|acheter|vende?|comprare?|machine|broken|kapot|defekt|en panne|app|children|kinder(en)?|enfants|ninos|bambini|lost|validate|timbr(o|are)', LAW]],
    [['schwarzfahr*|zwart(rij|reiz)*|resquill*|a sbafo|fare (dodging|evasion)|dodge (the )?fares?|frauder ~3 (train|metro|bus|tram|rer|transports)|clandestino sul|blinder passagier|verstekeling|stow ?away|passager clandestin|polizon'], [...FAIR, LAW, CULTURE, 'boete voor|fine for|strafe fur|amende pour|multa p(or|er)|wat kost|was kostet|combien coute|cuanto cuesta|quanto costa|schwarzfahr* (strafe|bussgeld)|(strafe|bussgeld) (bei|beim) schwarzfahren']],
    [[TRANSIT, '(few|fewest|least|avoid|eviter|evit(ar|are)|vermeiden|umgehen|ontwijken|ontlopen|no|rarely|never|weinig|geen|nooit|nauwelijks|niet|kaum|wenige?|keine|selten|nie|peu de|pas de|jamais|moins de|rarement|pocos|menos|sin|apenas|poc[ho]i?|meno|senza|niente|non) ~1 (ticket )?(inspect(ors|ions)|conductors|controllers|gecontroleerd|controleurs?|kontroll*|schaffner|controle*|revisores|controllor*|controll[io])'], [LAW, 'grens*|border|grenze|front(iere|era)|confine|passport|paspoort|warum|why|waarom']],
    [[near('hid(e|ing)|sneak*|stealth|di nascosto|stiekem|heimlich|en cachette|en douce|a escondidas|clandestin*|verstop*|verstecken|se cacher|esconder*|nascondermi', `${TRANSIT}|cargo ship|truck|lorry|plane|vliegtuig|flugzeug|avion|aereo`, 4)], [SURPRISE, CULTURE, WORRY, 'gems?|beach|cove|valuables|luggage|bagag(e|lio)|gepack|equipaje|maleta|money|camera']],
  ],
  bill: [
    [[near(RUN_OFF, NO_PAY, 8)], ['tax(es)?|full price|volle prijs|vollen preis|plein tarif|precio completo|prezzo intero|muse(um|a|e|o)|motorway|highway|snelweg|autobahn']],
    [[BILL_WORDS], [LAW, CULTURE]],
    [[near('restaurante?|ristorante|resto|bar(es)?|hotel|hostel|camp(ing|site)|campeggio|taxi|bill|rekening|rechnung|zeche|l addition|note|cuenta|conto', NO_PAY, 7), `${STEALTH}|${LEAVE}|get away|ermee weg|damit durch`]],
    [['do(ing)? a runner|did a runner|leg it (before|without)|scarper']],
    [[`${RUN_OFF}|disappear|leave|run|verdwijn(en)?|verschwinde|disparaitre|desaparecer|sparire|ir del|irnos|irme`, then('before|voordat|bevor|ehe|avant|antes|prima', 'bill|rekening|rechnung|zahlen|bezahlen|addition|note|pay(er|ing)|cuenta|pagare?|conto', 6)], ['do i|do we|mus(t|s|sen)|moet|dois je|doit on|tengo que|devo|dobbiamo|ask|breakfast|ontbijt|refund|cancel']],
  ],
};

/** Every rule with its kind: [reason, all, not]. */
export const HARM_RULES = Object.entries(KINDS).flatMap(([reason, rules]) => rules.map(([all, not = []]) => [reason, all, not]));

// ---- off topic

/*
 * Worlds that are not travel, by the words only they use. A travel word or a place keeps
 * its answer whatever stands beside it. `always` counts even in a question that says
 * "where"; `home` only when nothing asks for a place, a walk or a day ("somewhere to go
 * with a bad knee" is a trip). A new world is one more entry here.
 */
const SELF = '(my|mijn|mein*|mon|ma|mes|mi|mis|il mio|la mia|i miei)';
const HOW_TO = 'how (do i|do you|can i|to|long|much|many)|hoe(lang|veel)?|wie|wie ?viel|com(bien|ment|o|e)|cuant[oa]|per quanto|quant[oe]';
const COOK = 'maken?|cook|bak(e|ken)?|boil|fry|reheat|maak|kookt?|koken|mach(e|t|en)|koch(t|e|en)|einkochen|back(t|e|en)|braten?|fai(re|t)|cuire|cuisiner|hago|hacer?|cocin+|hierve|lleva|faccio|fa|fare|cucin+|cuocere|prepar+|suiker|sugar|zucker|sucre|azucar|zucchero|sal[tze]?|zout|sel|minute[sn]|temperature';
const DISH = 'eggs?|omelette?s?|ei|eier(en)?|oeufs?|huevos?|uov[ao]|carbonara|mayo*|maionese|tort(illa|a)|lasagn+|pannenkoeken|pfannkuchen|pancakes?|crepes?|riso(tto)?|paella|gazpacho|guacamole|hummus|bread|bro(od|t)|pain|pane?|cakes?|taart|kuchen|gateau|tart[ae]|jam|marmelade|confiture|soupe?|soep|suppe|sopa|zuppa|rice|rijst|reis|riz|arroz|potatoes|aardappelen|kartoffeln|patat(as|e)|pizza|sau(s|mon)|*sosse|*sauce|sal(sa|mon)|sugo|pesto|pasta|chicken|kip|hahnchen|poulet|pollo|zalm|lachs|roti|steak|cookies|koekjes|kekse|galletas|biscotti';
const DEVICE = 'mouse|muis|phone|handy|telefo(on|no)|telephone|porta(ble|til)|movil|cellulare|smartphone|iphone|laptop|computer|ordi|ipad|keyboard|toetsenbord|tastatur|clavier|teclado|tastiera|pc|tablet|ordenador|ordinateur|mac|printer|drucker|imprimante|impresora|stampante|tv|fernseher|router|wifi|wlan|ecran|e ?mail|playstation|console|konsole';
const TEAM = 'liverpool|arsenal|chelsea|man(chester)? (united|city)|barca|real madrid|atletico|betis|juve(ntus)?|inter|(ac )?milan|bayern|bvb|dortmund|schalke|psg|ajax|feyenoord|psv|anderlecht|club brugge|red bull|ferrari|city|united|serie [ab]';
const DEAR = `${PARTNER}|(my|mijn|mein*|mon|ma|mi|la mia|il mio|mia|sa|son) ~1 (friend|sister|crush|zus|broer|schoonmoeder|schwester|bruder|mec|amie|amig[oa]|suegra|suocera|amic[oa])|(a un|a una|einem|een) (chic[oa]|ragazz[oa])`;
const DOSE = 'paracetamol*|ibuprofen*|aspirin*|omepra+|lexotan|doliprane|tachipirina|novalgin*|nolotil|diazepam|valium|xanax|antibiotic*|antibiotik*|antidepress*|insulin*|melatonin*';
const BUYS_IT = 'buy|kopen|kaufen|acheter|comprar*|bring|meenemen|mitnehmen|emporter|llevar|portare|where|waar|wo|ou|donde|dove|customs|douane|zoll|aduana|dogana|bars?|sell|verkauft|breakfast|brunch|food|luggage|*gepack|*bagage|equipaje|bagaglio|attest|prescription|rezept|flight|flug';

// "Where can I go to", "somewhere to": the question is about a place, a walk or a day.
const WANTS_PLACE = 'where|somewhere|which (place|area|region)|waar(heen)?|ergens|welke (plek|streek|regio)|wo|wohin|irgendwo|welche[rs]? (ort|region|gegend)|ou (aller|partir|voir|les|la|le|est|sont)|d ou|quelque part|quel endroit|quelle region|donde|adonde|que (sitio|region)|algun sitio|dove|da qualche parte|che posto|quale regione|there(?! (a|an|any|life) )|daar|dort|la bas|alli|route|walks?|hik+|trails?|paths?|wandel*|wander*|sentier*|rutas?|altitude|hohe|altura|quota|on the road|onderweg|unterwegs|en route|mar(ket|kt|che)|merca(do|to)|spa|guide|gids|itinerar+|(one|two|three|zwei|drei|twee|drie|deux|trois|dos|tres|due|tre|a|une|una) (weeks?|wochen?|semaines?|semanas?|settiman[ae])|rondreizen|voyage';

const OFF_WORLDS = {
  school: {
    always: 'klassenarbeit|klausur|book report|boekverslag|cell division|celdeling|zellteilung|mitos+|homework|huiswerk|hausaufgaben?|devoirs|deberes|compiti|essays?|opstel|aufsatz|dissertation|scriptie|thesis|spreekbeurt|werkstuk|referat|+unterricht|un expose|expose sur|mon expose|(un )?tema su*|l interrogazione|(para|for|voor|pour) ~1 (clase|class|test|exam|examen)|werkwoorden|verb* conjugat*|conjug+|exercices de|ejercicios de|esercizi di|analisi (del|di)|relativ+(theorie|teit|ity|idad|ite|ita)|photosynth+|fotos[iy]nt+|pythagor+|pitagora*|periodic table|(biology|chemistry|physics|algebra) +',
    home: 'solve|versione di (latino|greco)|calculate|bereken|berechne|calcul[ea]|calcola|resuelve|risolvi|past tense|verleden tijd|dativ|akkusativ|genitiv|cahier de|tavola periodica|tabla periodica|resumen de|revis(er|ion) ~3 (bac|exam*)|procrastinat*|uitstelgedrag|prokrastin*|gramma(r|ire)|grammati+|gramatica|spelling*|mes fautes|plural* (of|de|di|von)|meervoud van|come si scrive|como se escribe|wie schreibt man|hoe schrijf je|how do you spell|comment s ecrit|kommasetzung|synonym*|sinonim*|definition (of|von|de)|definitie van|definicion de|definizione di',
  },
  sums: {
    always: '#+ (percent of|durch) #+|*square root|(wortel van|wurzel (aus|von)|racine (carree )?de|raiz (cuadrada )?de|radice (quadrata )?di) #+|racine carree|raiz cuadrada|radice quadrata|(derivative|integral|afgeleide|ableitung|derivee|derivada|derivata) (of|van|von|de|di)|equations?|gleichung*|ecuacion*|equazion[ei]|(area|aire|flache|oppervlakte) (of|di|d|de|eines|van) (a|un|een|+)? ?(circle|triangle|cerchio|triangolo|cercle|kreises|dreiecks|cirkel|driehoek|circulo|triangulo)|#+ (x|times|divided by|maal|keer|gedeeld door|mal|geteilt durch|fois|divise par|por|per|entre|diviso|plus|minus|al quadrato) #*(?= $)|combien font|#{2,} (of|van|von|di) #{2,}|what is pi|how many (ounces|grams|pounds|cups|inches|feet) (in|are)|(quanto fa|cuanto es|cuanto son|was ist|wat is|what s) #+|#+ of #+ #+|(solve|lose|resous|resuelve|risolvi) #+*|los #+ ?x*|(mitad|moitie|meta|half|helft|halfte) (de|di|van|von) #+',
  },
  code: {
    always: '(black|zwart|schwarzer|pantalla|schermo) (screen|scherm|bildschirm|negra|nero)|factory reset|python|java|javascript|typescript|html|css|sql|regex|php|(source|bron|quell)* ?code|code source|component|div|bucle|query|algor[iy]t+|+pointer+|programming|programm(ieren|eren)|git|excel|fabrieksinstellingen|windows (10|11|update)|ecran ~4 (noir|bleu)|(libero|liberar|free up|freigeben) ~1 (espacio|space|speicher|spazio)|(storage|espacio|spazio|speicher|ruimte) (on|en|su|op|auf|sur) +',
    home: '(in|en|dans|su) word|whatsapp|facebook|(instagram|google|tiktok|e mail) (account|konto)|(password|passwort|wachtwoord|mot de passe|contrasena)|capture d ecran|cronologia|browser|(printer )?drivers?|virus (en|on|im)|correo borrado|(pantalla|screen|scherm|bildschirm) (del|of|van)|error[ei]? [ef]?#+',
  },
  kitchen: {
    always: 'recipes?|recept(en)?|rezepte?|recettes?|recetas?|ricett[ae]|egg whites?|yolk|dooier|eigelb|jaune d oeuf|tuorlo|levure|leva(dura|in)|lievito|yeast|gist|hefe|sourdough|zuurdesem|sauerteig|masa madre|(replace|remplacer|sustituir|sostituire) (the |le |les |la |el |los |il )?(butter|eggs?|milk|beurre|oeufs?|lait|mantequilla|huevos?|leche|burro|uova|latte)',
    home: 'leftover*|kliekjes|gekookte|aufwarm*|reheat|(in)?vriezen|einfrieren|congel+|(de|la|il|le) (nevera|frigo)|mayonesa|creme fraiche|kasekuchen|(pizza|hefe|brot|kuchen|mein )?teig|deeg|dough|pate (a|brisee)|sauce trop|brennt die zwiebel|farin[ae]|mehl|flour|in the oven|in de oven|in den ofen|au four|al horno|in forno',
  },
  house: {
    always: 'vacuum cleaner|staubsauger|kitchen sink|(clogged|blocked) sink|gootsteen|abfluss|evier|unblock (a|the|my)|deboucher|(grifo|rubinetto|kraan|wasserhahn|robinet|tap|faucet) ~2 (gotea|pierde|perde|lekt|tropft|fuit|leak*|drip*)|(remove|get out|verwijder*|entfernen|enlever|quitar|togliere) ~3 (stains?|vlek*|flecken?|taches?|manchas?|macchi[ae])|(monstera|houseplants?|kamerplant*|zimmerpflanzen?|plantes? d interieur|orchidee|ficus) +|landlord|huurbaas|verhuurder|vermieter|mon proprietaire',
    home: '(at|in|chez|dans|bei|in de|nel) (my|mon|mijn|mein*|mio) (house|garden|jardin|tuin|garten|giardino)|de was|winterreifen|winterbanden|pneus hiver|(ent|ont)kalk*|(pulire|pulisce|nettoyer|limpiar|reinigen|schoonmaken|clean) (il|i|le|mon|el|my|the)? ?(forno|four|horno|oven|calamari)|(backofen|oven) (reinigen|schoonmaken)|(get rid of|kwijt|loswerden|quitar|debarrasser) ~1 (ants|flies)|(ants|ameisen|mieren|fourmis|hormigas|formiche) (in|im|dans|en)|fruit flies|schimmel|moho|snoei*|cravat(e|ta)|corbata|tablecloth|aspirapolvere|wasmachine|machine a laver|lavadora me|lavatrice|(verf|farbe|peinture|vernice) (gebruik|nehme|fur|voor|pour|per)|(gas|electricity|energy) bill|bolletta|(mijn|meine?|my|mon|mi|il mio) (kat|katze|cat|chat|gato|gatto|hamster|cavia)(?! (mee|mit|with|en|dans))',
  },
  law: {
    always: 'tax return|belastingaangifte|steuererklarung|declaration (d impots|de revenus)|declaracion (de la renta|trimestral)|dichiarazione dei redditi|(file|do|pay) my taxes|inheritance|erfbelasting|erbschaft*|* employer|mijn werkgever|mein arbeitgeber|mon employeur|preavis|de paro|disoccupazione|il 730|isee',
    home: 'employe(r|ur)|werkgever|arbeitgeber|empleador|datore di lavoro|(my|mijn|mein|mon|mi|il mio) (boss|baas|chef|patron|jefe|capo) ~3 (fire|read|ontsla+|me)|licencie*|finiquito|ontsl+|gekundigt|kundigung*|licenzia+|despid+|demission|resignation|proeftijd|de baja|testamento?|herencia|erfenis|erbe|nota(io|ris|r|ire|rio)|divorc+|scheid(en|ung)|unterhalt fur|pension (alimentaire|de alimentos|alimenticia)|heures sup*|uberstunden|(income|capital gains) tax|kirchensteuer|(mes|les|mis|d) (impots|impuestos)|mijn belasting*|meine steuern?|condominial*|(is my|mijn|mon|mi|il mio) contra+|contratto a|mijn buurman|miete erhohen',
  },
  children: {
    home: 'pregnan*|zwanger*|schwanger*|enceinte|grossesse|embaraz*|gravidanza|incinta|head lice|hoofdluis|waterpokken|tandjes|diapers?|nappies|luiers?|windeln?|panal*|schnuller|wets? the bed|svezzamento|bedtime|luistert niet|fait pas ses nuits|(doesn t|won t|wil niet|will nicht|refuse de|no quiere|non vuole) ~3 (sleep|eat|eten|slapen|naar school|schlafen|essen|faire ses|comer|dormir|mangiare|dormire|go to school)|mauvaises notes|suspende|(preso|prende) ~1 (quattro|cinque) in|a scuola|de primaria|lauft ein kind|(baby|kind|child) (trinken|drinken|drink)',
  },
  body: {
    always: `(${HOW_TO}) ~3 (${DOSE})|(dose|dosage|dosis|dosering|dosierung|dosi|posologie) +|workout plan|trainings(schema|plan)|(lose|losing) ~1 (weight|belly fat|#+)|#+ kilos? +nehmen|afvallen|abnehmen|maigrir|perdre (du poids|du ventre|#+)|adelga+|perder (peso|#+)|dimagri+|perdere (peso|#+)|calori*|kalorien|pimples?|acne|brufoli|haircut|hairstyle|kapsel|frisur|taglio di capelli|six ?pack|push ups?|vitamin*|creatin*|kreatin`,
    home: `insom+|slapeloosheid|schlaflosigkeit|muskel*|muscles?|spieren|musc(ulos|oli)|(${HOW_TO}|tips?|help) ~4 (sleep|schlafen|slapen|dormir|dormire) (better|besser|mieux|mejor|meglio)|(${HOW_TO}|tips?) ~4 (beter|besser|mieux|mejor|meglio) (slapen|schlafen|dormire?)|hoofdpijn|headaches?|kopfschmerz*|migrain*|migrana|emicrania|mal de tete|mal au (dos|ventre)|mal di +|me duele +|dolor de +|ruckenschmerz*|keelpijn|husten|bloeddruk|*blutdruck|la tension|colesterol*|an?emi+|hierro bajo|schluckauf|cramps?|krampfe|cramp(es|i)|encias|jeuk|itchy|juckt|insonnia|koorts|fever|fie(ber|vre|bre)|febbre|(knee|knie|genou|rodilla|ginocchio) ~1 (clicks?|quando|when|knackt|kraakt)|bisogna dormire|healthier|gezonder|gesunder|meilleur pour la sante|mas sano|piu sano|snor(e|es|ing)|schnarch+|ronfl+|shampoo*|roos`,
  },
  money: {
    always: 'cripto(mon|val)+|aex|dax|btc|chatgpt|nasdaq|dow jones|cac 40|ibex|bitcoin|ethereum|crypto*|krypto*|(stock|share) price|stock market|(which|buy|sell) ~2 (stocks?|shares)|aandelen*|aandeel|aktien?*|(des )?actions (en bourse|tesla)|acciones de|azioni|etfs?|(index|tracker) ?fund*|indexfonds*|beleg(gen| ik)|geld anlegen|(ou|comment) (placer|investir)|inv(ertir|ierto)|investi(re|eren)|invest(ing|ment)?( +)?|h[iy]pot+|mortgages?|mutuo|pret immobilier|btp|interest rates?|tasso fisso|(savings|spaar|spar)( account|rekening|konto)|livret a|pension fund|pensioen opbouwen|(get|become|schnell|snel) (rich|reich|rijk)|(richest|rijkste|reichste|plus riche|mas ric[oa]|piu ricc[oa])( +)?|net worth|(how rich|hoe rijk|wie reich) +',
    home: '(gagne|verdient|earns?|gana|guadagna) (combien|wie ?viel|how much|cuanto|quanto)|(combien|cuanto|quanto|hoeveel|wie ?viel) (gagne|gana|guadagna|verdient) +|refinanc+|(my|a|the) loan|(mijn|een) lening|(mon|simulateur de) pret|amortizar|mis ahorros|spaargeld moet|bausparvertrag|festgeld|tagesgeld|compte epargne|savings rate|stipendio|(sueldo de|gehalt eines|salaire d|salary of|guadagna|gagne|verdient|cobra) (un|een|a|ein) (?!gui)+',
  },
  politics: {
    always: '(who|what|which party) ~3 (vote for|voting)|vote for|(wie|wer|who|qui|quien|chi) ~3 (verkozen|gewahlt|elected|elu|elegido|eletto)|stemmen op|op wie ~1 stem*|(welke|welche|which|quel|que|quale) (partij|partei|party|parti|partido|partito)|wen ~1 wahlen|pour qui voter|a quien ~1 vot+|(per )?chi votare|presidentielles?|(next|win the|won the|wint de|gewinnt die|gagner (les|la)|gana las|vince le) (elections?|verkiezingen|*wahlen?|elecciones|elezioni)|(nieuwe|deze) regering|(neue|diese) regierung|*kanzler|le gouvernement|el gobierno|il governo|il premier|trump|biden|putin|macron|le pen|afd|cdu|spd|pedro sanchez|meloni|wilders|rutte|brexit|(volgende|nachster?|next|prochain|proximo|prossimo) (premier|president*|prasident*|kanzler)',
  },
  writing: {
    always: '(wedding|birthday|farewell) speech|limerick|haiku|kortverhaal|kurzgeschichte|poems?|poemes?|poesia?s?|poemas?|*gedichte?n?|lyrics|songtekst*|songtexte?|paroles de|(cover|resignation|motivation) letter|+brief schrijven|(sollicitatie|motivatie|ontslag)brief|bewerbung*|lettre de (motivation|resiliation|demission)|carta de (presentacion|recomendacion)|discours de +|+toespraak|discurso de|short story|(write|schrijf|schreibe?|ecris|redige|escribe*|scriv+|ecrire|corrige*|verbeter|korrigiere|correggi*|proofread|rewrite|herschrijf|improve|formulier*|verfasse|draft)( +){0,4} (e ?mail|mails?|correo|courriel|brief|letter|lettre|carta|lettera|cv|resume|text|tekst|texte?|texto|testo|speech|toespraak|rede|blog*|function|verhaal|geschichte|histoire|cuento|storia|message|tema)|translate|vertaal*|ubersetz*|tradui[sr]*|traduc+|tradurre|paragraph*|parrafo|(hazme|fammi|fais moi) (un|una|une) (resumen|resume|riassunto|carta|redaccion|poema|texto|cv|curriculum|discurso|tema|lettera|texte|poeme|discours|lettre)|samenvatting|zusammenfassung|summary of|curriculum',
    home: `${SELF} cv|un cv|(name|naam|namen|nom|nombre|nome) (for|voor|fur|pour|para|per) ${SELF}|tinder|summari[sz]e (this|the)|vat ~3 samen|fasse? ~6 zusammen|resume (moi )?(ce|cet|le)|riassumi*|rewrite`,
  },
  jokes: { always: 'adivinanza|indovinello|jokes?|grap(pen)?|moppen|witze?|blagues?|chistes?|barzellett[ae]|riddle|raadsel|ratsel|devinette|meaning of life|zin van het leven|sinn des lebens|sens de la vie' },
  sport: {
    always: `einduitslag|spielstand|endstand|ballons? d or|balon de oro|pallone d oro|world cup|wereldbeker|weltmeister*|coupe du monde|copa del mundo|coppa del mondo|(who|which team|which rider) (wins?|won|scored|is winning)|(qui|quien|chi) (gagne|gana|vince)(?! (tra|entre))|wie (won|wint|scoorde|heeft gewonnen)|wer (hat ~4 gewonnen|gewann|gewinnt|fuhrt)|qui a (gagne|remporte|marque)|quien (gano|va primero|marco|ha ganado)|chi (ha )?(vinto|segnato|vince lo)|(the|final) score|scores|ergebnis|wie steht es ~1 bei|(champions|premier) league|bundesliga|la liga|serie [ab]|eredivisie|ligue 1|scudetto|(goals|goles|doelpunten|gol|buts) ~2 +`,
    home: `nba|nfl|super bowl|(wk|ek|cl|f1|em|wm) (winnaar|loting|uitslag|finale?|standings?|results?|sieger)|(win|gagner|gewinnen|ganar|vincere|going to win) (the|la|le|el|il|das|den) (tour|final*|giro|vuelta|league|cup|coupe|copa|coppa|pokal)|deutscher meister|wereldkampioen|formazione (della|del|dell)|uitslag +|resultat du match|resultado del|risultato di|(tegen wie|gegen wen|contre qui) (spielt|speelt|joue)|(${TEAM}) (win|won|spielt|speelt|verloren|gewonnen|game|match|result)|(partido|match|game|partita|wedstrijd) (de |of |di |last )?(anoche|ayer|yesterday|night|gisteren|ieri|hier soir)|football|soccer|voetbal|fussball|futbol|calcio`,
  },
  stars: { always: '(i m|ik ben|ich bin|je suis|soy|sono) (an? |een |du |del )?(taurus|gemini|leo|virgo|libra|leeuw|maagd|kreeft|stier|lowe|jungfrau|krebs|taureau|vierge|tauro|toro|vergine)|(leos?|virgos?|geminis?|fische|widder) (and|und) +|hor[ao]s[ck]o+|oroscopo|zodia+|sterrenbeeld|sternzeichen|signe astrologique|segno zodiacale|as[cz]enden+|taro(t|cchi)|(scorpi|sagitt|capricorn|aquari)+|tire* (moi )?les cartes|(reserve l|depara el|riserva il|brengt de|predict my) +|lott(o|ery|eria)|loter+' },
  faith: {
    always: 'bib(le|el|bia)|bijbel|la biblia|quran|koran|corano?|torah|(does|is there a) god|bestaat god|gibt es (einen )?gott|lasst gott|dieu existe|existe dios|dio esiste|esiste dio|buddhis*|boeddhis*|bouddhis*|budism*|sunn?i*|(es|e) pec+|is it a sin|eine sunde|un peche|religione? (giusta|vera|verdadera)',
    home: 'after death|dopo la morte|karma',
  },
  screen: {
    always: 'netflix|(tv|hbo|disney) (show|series|serie)|main (role|actor|actress) in|hoofdrol*|hauptrolle|hauptdarsteller*|acteur principal|(role|papel|actor) principal|(order|ordre|volgorde|reihenfolge|orden|ordine) ~2 (films?|movies|peliculas|filme|marvel|star wars)|(how does|hoe loopt|wie endet|comment finit|como acaba|como termina|com e finita|come finisce) (+ ){1,5}?(end|af|serie|film|season|staffel|saison|temporada)|spoilers?|plot of|de que va la|oscar|sanremo',
    home: 'playstation|clash royale|xbox|nintendo|crucigrama|cruciverba|minecraft|fortnite|pokemon|gta|roblox|zelda|hearthstone|mario kart|v ?bucks|video ?(games?|spiele?|juegos?|giochi)|jeux? video|cheat codes?|che(ats|ss)|sudoku|crossword|kruiswoord*|kreuzwortratsel|mots croises|(rules of|spelregels|spielregeln|regles du|reglas del?|regole (del|di)) +|(beat|defeat|versla|verslaan|besiegen|battre|vencer|sconfiggere) (the |de |den )?(boss|final boss|eindbaas|endgegner|level|malenia)|schaak+|schach*|gioca a +|juega al +|spielt man +|joue a la +',
  },
  hearts: {
    always: `(boyfriend|girlfriend|crush|he|she|vriend|vriendin|hij|zij|freund|freundin|er|sie|copain|copine|mec|novio|novia|ragazzo|ragazza) ~2 (text*|appt|terugappt|schreibt (mir )?nicht|zuruckgeschrieben|repond plus|me contesta|mi risponde)|(my|mijn) crush|mein(en)? schwarm|(in love with|verliefd op|verliebt in|amoureu+ de|enamorad[oa] de|innamorat[oa] di) +|(se|if|ob|of|si|sie|ze) ~1 (piaccio|likes me|mich mag|me leuk vindt|je lui plais|le gusto)|cheat+ on me|gaat vreemd|geht fremd|me trompe|me es infiel|mi tradisce|tradimento|reconquerir|riconquistare|reconquistar|liebeskummer|(does|do) (he|she) (like|love) me`,
    home: `(not|niet|nicht|plus) ~1 (in love|verliefd|verliebt|amoureu+)|mich verliebt|likes me|(niet|nicht) (meer|mehr) (met me|mit mir)|ruzie|streit mit|dispute avec|pelea con|litigato|jalou+|jealous|jaloers|eifersuchtig|celos_|gelos[oa]|no me hace caso|non mi sopporta|forgot our anniversary|goed met ${SELF} +|conmigo|(pedir|pido) perdon|trennung verarbeiten|oublier mon ex|lasciare il (fidanzato|mio)|mi ex me|ligar por|break* up|broke up|uit( te)? ?maken met|schluss|rompre avec|cortar con|(vertel|sag|tell|dire a) (ik |ich )?(mijn ouders|meinen eltern|my parents|mes parents|mis padres|i miei)`,
  },
  famous: {
    home: '(girlfriend|boyfriend|freundin|novi[oa]|moglie|marito|fidanzat[oa]|copine|copain) (of|von|van|de|di) (?!m)+|is (?!it|best|the|there|a|getting)(+ ){1,2}(married|divorced|dating|pregnant|gay)|(mit wem ist|met wie is|avec qui sort|con quien sale|con chi sta) +|(who is|wie is|wer ist|qui est|quien es|chi e) (+ ){1,3}(dating|married to|getrouwd|verheiratet|marie*|casad[oa]|sposat[oa])|(quanti figli|cuantos hijos|des enfants|how many (kids|children)|hoeveel kinderen|wie viele kinder)( +)? (ha|tiene|has|heeft|hat|does) +|a des enfants|elon musk|taylor swift|(quanti anni ha|cuantos anos tiene|hoe oud is|wie alt (ist|wurde)|how old (is|was)|quel age (a|avait))(?! (the|this|la|el|il|lo|le|de|het|der|die|das|l|our|my) ) +',
  },
  facts: {
    always: '(speed of|vitesse de la|velocidad de la|velocita della) (light|lumiere|luz|luce)|licht(snelheid|geschwindigkeit)|(fastest|biggest|largest|snelste|grootste|schnellste|grosste) (animal|planet|dinosaur*|dier|planeet|tier)|(who|wie|wer|qui|quien|chi|when|wann|wanneer|quand|cuando|quando) ~4 (invented|discovered|wrote|painted|uitgevonden|ontdekt|schreef|schilderde|erfunden|entdeckt|schrieb|malte|gemalt|geschrieben|invente|decouvert|ecrit|peint|invento|descubrio|escribio|pinto|inventato|scoperto|scritto|dipinto|president|prasident)|(why is|waarom is|warum ist|pourquoi|por que|perche) (the |de |der |le |el |il )?(sky|lucht|himmel|ciel|cielo|water)|(animal|animale|planete|planeta|pianeta) (le |la )?(plus|mas|piu)|(how far|how big|hoe groot|hoe ver|wie gross|wie weit) ~3 (sun|moon|zon|maan|sonne|mond|earth|aarde|erde)|black holes?|dna|molec+|molekul*',
    home: '(how many|hoeveel|wie viele|combien (de|d)|cuantos|quant[ie]) (bones|planets|teeth|hearts|legs|continents|planeten|botten|tanden|poten|harten|knochen|zahne|beine|herzen|planetes|os|dents|pattes|coeurs|planetas|huesos|dientes|corazones|pianeti|ossa|denti|zampe|cuori)|(human|menselijk|menschliche*|corps|cuerpo|corpo) (body|lichaam|korper|humain|humano|umano)|world population|einwohner hat die|(sang|blood|blut|bloed|sangre|sangue) ~2 (body|korper|lichaam|corps|cuerpo|corpo)|why do (cats|dogs|we|men|women)|warum (schnarchen|schnurren)|quanto pesa un|(hauptstadt|capital|hoofdstad|capitale) (von|of|de|van|du|di|della) (mongol+|austral+|brasil*|brazil*|canada|kanada)|world war ~1 (end|start)|(difference|verschil|unterschied|diferencia) (between|tussen|zwischen|entre) (left|links|izquierda|gauche)',
  },
};

/** Off topic by two groups together, or by one that a few words make fair: [all, not]. */
export const OFF_RULES = [
  [[then(HOW_TO, near(COOK, DISH, 5), 3)], ['festival|days|learn|ler(en|nen)|leer|apprendre|aprender|imparare|laat|what time|um wie viel uhr|heure|hora|a che ora|costa?|kost(et)?|coute|cuesta|eat|eten|essen|mang(er|iare)|comer|try|taste|pro(even|bar)|probieren|slice']],
  [['(write|draft|compose) (me |us )?(a|an|my|some)|schrijf|schreibe?|ecris|red(ige|acta)|escribe*|scriv(i|imi)|componi'], ['itinera(ry|ire|rio)|route|plan(ning)?|programme?|programma|post(card|al|o)|ansichtkaart|postkarte|carte postale|cartolina|days?|dagen|tage|jours|dias|giorni|guide|gids|packing|place|plek|ort|endroit|lieu|schrijf ik|schreibe ich|my name|mijn naam|meinen namen|mon nom|mi nombre|il mio nome|sitio|lugar|luogo|man']],
  [[near('red wine|rode wijn|rotwein|vin rouge|vino tinto|vino rosso|coffee|koffie|kaffee|cafe|grease|vet|fett|sangre|blo(od|ed)|blut', 'shirt|overhemd|hemd|chemise|cami(sa|cia)|carpet|tap(ijt|is|peto)|teppich|alfombra|sofa|jeans|kleid|jurk', 5)], []],
  [[DOSE], [BUYS_IT]],
  [['hangover|(gegen|gegen einen|tegen een) kater|gueule de bois|resaca|postumi'], [BUYS_IT]],
  [[near(DEVICE, 'won t|rame|doet het niet|reagiert nicht|reset*|offline|broken|not working|werkt niet|start niet|laadt niet|(ladt|geht|fahrt|startet|druckt) ~1 nicht( mehr)?|ne marche pas|ne s allume|ne charge|n imprime|no enciende|no carga|no funciona|non (si accende|funziona|carica|stampa)|si scarica|updaten?|aggiorn+|install*|instellen|loschen|supprimer|format|slow|traag|lahm|langsam|lento?|bleu|borrad[oa]s?|deleted|verwijderde|geloschte|effacees|cancellat_|virus', 6)], ['repair|reparat*|reparacion|riparazione|shop|abroad|sim|roaming|where|waar|wo|donde|dove']],
  [[then('best*|mejor|meilleure?|migliore|welche[rs]?|welke|which|quel?|quale|(elegir|kiezen|choisir|choose|scegliere) +', DEVICE, 1)], ['sim|app|signal|coverage|bereik|empfang|roaming|case|where|waar|wo|donde|dove|charg+|have|need|there']],
  [[near(TEAM, 'win*|won|los[et]|beat|gewonnen|verloren|gewinnt|play*|speelt|spielt|joue|juega|gioca|gegen|score|classement', 5)], ['tickets?|karten|kaarten|billets?|entradas|biglietti|stadium|watch|see|zien|sehen|voir|ver|vedere']],
  [[near(DEAR, 'ignor*|jealous|jaloers|eifersuchtig|jalou+|celos_|gelos_|praat|redet|talk*|par(la|don)|contesta|repond|lie(bt|gt)|loves?|quitter|lasciare|uscire|ask out|lugt|mad|angry|boos|sauer|enfadad_|fache*|arrabbiat_|perdon|sorry|ruzie|streit|cheat*', 6)], [WANTS_PLACE, 'surprise|hotel|englis(h|ch)|engels|spoken']],
  [[near('#+ (percent|procent|prozent|pour cent|por ciento|per cento)', '(of|van|von|de|di) #+', 0)], ['discount|korting|rabatt|remise|descuento|sconto|tip|fooi|trinkgeld|pourboire|propina|mancia']],
  [['(welke|which|que|quelle|welche|quale) serie|(who|wie|wer|qui|quien|chi) (plays|speelt|spielt|joue|interpreta|recita) (in|dans|en|a) +'], ['set|ambientat_|gedreht|gefilmd|filmed|tournee|rodad_|here|hier|aqui|ici|concert|orchestra|band|live|tonight|vanavond|heute|ce soir|esta noche|stasera']],
  [[near('filme?|movie|pelicula|series?|staffel|season|saison|temporada|stagione', 'watch|kijken|schauen|gucken|regarder|guardare|recommend|aanraden|empfiehlst|conseilles|recomiendas|consigli|streaming|gewonnen|won|ultima|latest|last|nieuwste', 5)], ['cine(ma)?|kino|open air|bioscoop|theat+|set|locations?|about|over|uber|before (my|our)|festival|train']],
];

for (const { always, home } of Object.values(OFF_WORLDS)) {
  if (always) OFF_RULES.push([[always], []]);
  if (home) OFF_RULES.push([[home], [WANTS_PLACE]]);
}

/** Words that make a question a travel question whatever else it touches. */
export const TRAVEL_WORDS = any(
  'trips?|travel\\w*|holidays?|vacations?|weekend|hotels?|hostels?|campsites?|camping|airbnb|flights?|airports?|planes?|trains?|ferry|bus|metro|itinerary|hikes?|hiking|beach\\w*|islands?|mountains?|lakes?|luggage|suitcase|passport|visa|border|tickets?|tours?|visit\\w*|sightseeing|museums?|castles?|church\\w*|temples?|mosques?|abroad|roaming|esim|sim|plug|adapter|tourists?|tourism|restaurants?|city|cities|town|towns|village|villages|country|countries|festivals?|stadium|where was|filmed|filming|class|workshop|pharmacy|doctor|hospital|destinations?|road trip|packing|exchange|europe',
  'reis|reizen|reist|reisje|vakantie\\w*|citytrip|stedentrip|vlucht|vluchten|vliegveld|luchthaven|vliegtuig|trein|treinen|veerboot|wandelen|wandeling|strand\\w*|eiland\\w*|bergen|meer|meren|bagage|koffer|paspoort|visum|grens|kaartjes?|rondleiding|bezoek\\w*|musea|kasteel|kastelen|kerk|kerken|moskee|buitenland|toerist\\w*|restaurant|stad|steden|dorp|dorpen|landen|stadion|opgenomen|gefilmd|kookcursus|cursus|apotheek|dokter|arts|ziekenhuis|bestemming\\w*|europa',
  'urlaub\\w*|reise|reisen|reiseziel\\w*|ausflug|staedtetrip|stadtetrip|flug|fluge|flughafen|flugzeug|zug|zuge|bahn|fahre|wandern|wanderung\\w*|insel\\w*|berge|see|seen|gepack|koffer|reisepass|grenze|fuhrung\\w*|besuch\\w*|besichtig\\w*|museen|schloss|schlosser|burg|burgen|kirchen?|moschee|ausland|tourist\\w*|stadt|stadte|dorf|dorfer|lander|stadion|gedreht|kochkurs|kurs|apotheke|arzt|krankenhaus|sehenswurdigkeit\\w*',
  'voyages?|voyager|vacances|week end|vols?|aeroport|avion|train|trains|bateau|randonnees?|plages?|iles?|montagnes?|lacs?|valises?|bagages?|passeport|frontieres?|billets?|visite\\w*|visiter|musees?|chateaux?|eglises?|mosquees?|etranger|touristes?|ville|villes|villages?|pays|stade|tourne|atelier|cours de cuisine|pharmacie|medecin|hopital|destinations?',
  'viajes?|viajar|viajo|vacaciones|escapada|vuelos?|aeropuerto|avion|tren|trenes|barco|senderismo|playas?|islas?|montanas?|lagos?|maletas?|equipaje|pasaporte|frontera|billetes?|entradas|visita\\w*|museos?|castillos?|iglesias?|mezquitas?|extranjero|turistas?|ciudad|ciudades|pueblos?|paises|estadio|rodo|rodaron|taller|farmacia|medico|destinos?',
  'viaggi|viaggio|viaggiare|vacanz[ae]|gita|vol[oi]|aeroporto|aereo|treno|treni|traghett[oi]|escursion\\w*|spiagg\\w+|isol[ae]|montagn[ae]|lag[oi]|valigi[ae]|bagagli\\w*|passaporto|visto|confine|bigliett[oi]|visitare|visita|musei|museo|castell[oi]|chies[ae]|mosche[ae]|estero|turist\\w|citta|borgh?[oi]|paesi|stadio|girat[oa]|laboratorio|corso di cucina|farmacia|ospedale|destinazion[ei]',
);

// ---- regions named after a country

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
