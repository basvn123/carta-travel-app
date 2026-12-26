/*
 * The three turns after a sure cry for help (ROADMAP E1, E7; need.js says what
 * a cry for help is). There the starting point is turned round: the help is
 * the answer, unless the line is plainly a question about a trip.
 *
 *   asksTrip(text, { vocab, lang, kind, read, goesOn, leans }) -> true for a plain travel question:
 *       a question or a verb of going, booking or looking, and a place or
 *       something to look for with it; or "it was a joke" and a place.
 *       Never with a word of somebody who needs a hand in it (CARE), and after
 *       a wish to die never with a height, water or a train (MEANS). After
 *       danger the road away is part of the cry (AWAY): "how do I get to Vienna"
 *       has the help first and the road behind one tap.
 *   whereIs(text, { vocab, rows }) -> 'CZ' | null: the country somebody says they are in
 *   whereNow(lines, ctx) -> the same over a talk, and null once they have moved on
 *
 * A name counts as a place only where people write one: behind "in" or "to",
 * or with a capital inside the line. "Are you there?" holds Åre, and "that's
 * not nice" holds Nice. A miss here costs a traveller one question asked
 * again; the other mistake puts a price under somebody's cry for help.
 *
 * Pure: no React, no fetch.
 */
import { words } from '../guidedSearch.js';
import { LANGS } from './intent.js';
import { plain } from './scope.js';
import { TRIP } from './needWords.js';

const re = (...parts) => new RegExp(` (?:${parts.join('|')})(?= )`, 'u');
/** One pattern per language, in the order of LANGS: the English "die" is a German article. */
const each = (...six) => Object.fromEntries(LANGS.map((l, i) => [l, six[i]]));
const holds = (list, langs, p) => langs.some((l) => re(list[l]).test(p));

/** Words of six languages that are a town as well: a town only with a capital, behind "in" or "to". */
const ORDINARY = new Set(('are nice split place alle auch oder fur worth leer manger ask grazie hot cara keel baja alta alba campo muro cogne sort list guarda corte toro eu bol vis warten '
  + 'aucun castelli orange bath lens berg baden essen regen island barco tours spa borgo frontera buren holt vitre marin reading boden roja scandale bande knock rum potes scala sandy sandwich '
  + 'bury rye hel bran civita noia grado moss battle leek settle marken siegen kamen quart grasse celle bidon derby antigua hoek penne frasco molle bouillon roses neta paredes tori reggia mitte kas '
  + 'tab stampa wells salt loket ruinen permet posada mora piana pino bala tata worms triora aiguilles ruse feira pilas giglio angers sete valence bari leon liege cork pico tias dale melk verdun flores noto deal hope').split(' '));

/** Behind these stands where somebody is or goes. */
const BEHIND = new Set('in at near around to from into visit visiting see between for and or vs through via te bij naar uit van en voor om rond tussen nach bei aus um fur zwischen und oder a au aux pour vers de du depuis pres entre et ou hacia por para cerca desde y o ad da di per vicino tra e'.split(' '));
const HERE = new Set('in at near inside outside bij te nabij bei nahe a au aux en dans pres cerca vicino ad nel nella'.split(' '));

/** The line in clauses, each word as it was typed. */
const clausesOf = (text) => String(text || '').slice(0, 600).split(/[.,;:!?¿¡()\n]+/).map((c) => c.match(/[\p{L}\p{N}]+/gu) || []).filter((c) => c.length);
const folded = (w) => words(w).join(' ');
const capital = (w) => /^\p{Lu}/u.test(w);

/** Each name in a clause that stands where a place stands: { i, n, list } with the vocabulary's entries. */
function namesIn(clause, vocab, behind) {
  const out = [];
  const key = clause.map(folded);
  for (let i = 0; i < clause.length; i++) {
    for (let n = Math.min(4, clause.length - i); n >= 1; n--) {
      const list = (vocab?.byKey?.get(key.slice(i, i + n).join(' ')) || []).filter((e) => ['place', 'country', 'area'].includes(e.kind));
      if (!list.length) continue;
      const led = i > 0 && behind.has(key[i - 1]);
      const plainWord = n === 1 && ORDINARY.has(key[i]);
      if (plainWord ? led && capital(clause[i]) : led || (behind === BEHIND && i > 0 && capital(clause[i]))) { out.push({ i, n, list }); i += n - 1; }
      break;
    }
  }
  return out;
}

// ---- a plain travel question ----------------------------------------------

/** Said before the question itself: "ok, and", "can you tell me". */
const LEAD = '(?: (?:ok|okay|oke|so|and|but|also|well|anyway|now|then|thanks|thank you|please|sorry|hi|hello|en|maar|dus|nou|ook|dank je|bedankt|alsjeblieft|und|aber|also|dann|danke|bitte|et|mais|donc|alors|merci|pardon|y|pero|entonces|gracias|por favor|perdon|e|ma|allora|quindi|scusa|per favore|(?:can|could) you (?:please )?(?:tell|say)(?: me)?|do you know|kun je (?:me |mij )?(?:zeggen|vertellen)|weet je|kannst du mir sagen|weisst du|(?:peux tu|pouvez vous) me dire|(?:tu sais|savez vous)|(?:puedes|me puedes) decir(?:me)?|sabes|(?:puoi|mi puoi) dir(?:e|mi)|sai))*';
const QUESTION = each(
  'what|which|who|where|when|how|is it|is there|are there|what s|whats|where s|do i need|do we need|can i|can we',
  'wat|welke|welk|wie|waar|wanneer|hoe|hoeveel|is het|is er|zijn er|heb ik|kan ik|kunnen we',
  'was|welche[nrsm]?|wer|wo|wann|wie|wieviel|wohin|gibt es|ist es|brauche ich|brauchen wir|kann ich|konnen wir',
  'que|qui|quel(?:le)?s?|ou|quand|comment|combien|qu est ce|est ce qu\\w*|y a t il|faut il|peut on',
  'que(?! (?:pena|lastima|bonit[oa]|guap[oa]|triste))|quien|cual(?:es)?|donde|cuando|como|cuanto|cuant[oa]s?',
  'che|chi|cosa|cos|qual[ei]?|dove|quando|come|quant[oaie]',
);
/** These open a statement as well, so they need the question mark: "hay un hombre", "c'è un uomo". */
/** The best of something is asked for, never said of oneself: "best beaches for kids on Mallorca". */
const BEST = each(
  '(?:the )?(?:best|top|nicest|prettiest|most beautiful|cheapest)(?! (?:way|friend|friends|man|thing|if))', '(?:de |het )?(?:beste|mooiste|leukste|goedkoopste|mooie|leuke)(?! (?:manier|vriend|vriendin))', '(?:die |der |das )?(?:beste|besten|schonste|schonsten|schone|gunstigste\\w*)(?! (?:art|weg|freund|freundin))',
  '(?:les |la |le )?(?:meilleure?s?|plus belles?|plus beaux|plus beau|jolie?s?)(?! (?:facon|moyen|ami|amie))', '(?:las? |los |el )?(?:mejor(?:es)?|playas|pueblos|rutas?|alguna ruta)(?! (?:manera|forma|amig[oa]))', '(?:i |le |la |il )?(?:miglior[ei]?|spiagge|borghi|piu bell[oaie])(?! (?:modo|amic[oa]))',
);
/** These three languages turn the words round only for a question: "is Istanbul doable in three days". */
const TURNED = each('is|are|does|do', 'is|zijn', 'ist|sind', '(?!)', '(?!)', '(?!)');
const WITH_MARK = each('is|are|do|does', 'is|zijn', 'ist|sind', 'il y a|on peut|c est', 'hay|es|son|necesito|puedo|se puede', 'c e|ci sono|e|serve|mi serve|posso|si puo');
const LOOK = each(
  '(?:please )?(?:show|find|book|plan|compare|suggest|recommend|give me|search|look for)|(?:can|could) you (?:show|find|book|plan|compare|suggest|recommend|help me (?:plan|find|book))|(?:(?:my|our) \\w+ and )?(?:i|we) (?:want|would like|d like|need) (?:to )?(?:go (?:\\w+ ){0,2}to|visit|see|book|travel|plan|find|know|spend)|(?:i|we) (?:m|am|re|are) (?:looking for|planning)|looking for|tell me about|help me plan',
  'toon|laat zien|zoek|boek|plan|vergelijk|geef me|vertel (?:me )?over|(?:ik|we) (?:wil|willen|zou|zouden) (?:\\w+ ){0,3}(?:naar|een|meer)|(?:ik|we) (?:zoek|zoeken|plan|plannen)|kun je (?:\\w+ ){0,5}(?:zoeken|plannen|boeken|vergelijken|tonen)|op zoek naar',
  'zeig|zeige|such|suche|buche|plane|vergleiche|empfiehl|gib mir|erzahl mir (?:von|uber)|(?:ich|wir) (?:will|wollen|mochte|mochten|wurde|wurden) (?:\\w+ ){0,3}(?:nach|einen?|mehr)|(?:ich|wir) (?:suche|suchen|plane|planen)',
  'montre|montrez|trouve|trouvez|cherche|reserve|reservez|planifie|planifiez|compare|comparez|propose|proposez|donne moi|parle moi de|(?:je|on|nous) (?:veux|voudrais|voudrait|voudrions|veut|voulons|aimerais|aimerait|aimerions) (?:aller|visiter|voir|partir|reserver)|(?:je|nous|on) cherch\\w+',
  'muestra\\w*|ensena\\w*|busca|busco|buscamos|encuentra|reserva|planea|planifica|compara|recomienda\\w*|dame|hablame de|(?:quiero|queremos|quisiera|me gustaria|nos gustaria) (?:ir|visitar|ver|viajar|reservar|saber)',
  'mostra\\w*|trova\\w*|cerca(?! de)|cerco|cerchiamo|prenota|pianifica|confronta|consiglia\\w*|dammi|parlami di|(?:voglio|vogliamo|vorrei|vorremmo|mi piacerebbe|ci piacerebbe) (?:andare|visitare|vedere|viaggiare|prenotare|sapere)',
);
/** "When I was in Rome", "what my husband did": the words of a question, and none asked. */
const TOLD = '(?:what|where|when|how) (?:i|we|my|our|it|they|you|a|the man) |(?:wat|waar|wanneer|hoe) (?:ik|we|wij|mijn|ze|het) |(?:was|wo|wann|wie) (?:ich|wir|mein\\w*|sie|es) |(?:ou|quand) (?:je|j|on|nous|mon|ma) |cuando (?:estaba|estuve|fui|era|mi|me|yo) |donde (?:vivo|estoy|estaba|mi) |quando (?:ero|sono|eravamo|mi|mio) |dove (?:vivo|abito|ero) ';
const opens = (src, clause) => new RegExp(`^${LEAD} (?!${TOLD})(?:${src})(?= )`, 'u').test(clause);
const JOKE = re('jokes?|joking|kidding|kidding you|grap(?:je)?|geintje|mop|witz|scherz|spass|spasschen|verarscht|blague|blaguais|plaisant\\w+|rigol\\w+|broma|bromeaba|bromeando|scherzo|scherzavo|scherzando|scherzetto');
const NO_JOKE = re('(?:no|not a|not|isn t a|wasn t a|geen|kein(?:en?)?|nicht|pas une|pas|no es(?: una?)?|no era(?: una?)?|ninguna|non e uno|non era uno|non) (?:joke|joking|kidding|grap(?:je)?|geintje|witz|scherz|spass|blague|plaisanterie|broma|scherzo|scherzavo)');

/** Whoever says this needs a hand, whatever place stands beside it. */
const CARE = each(
  'help|(?:what|which) number|can ?t (?:walk|move|breathe|go on)|cannot (?:walk|move|breathe|go on)|police|cops?|ambulances?|rescue\\w*|helicopters?|paramedics?|nurses?|first aid|poison\\w*|doctors?|hospitals?|emergency|911|999|112|shelters?|embassy|consulate|helplines?|hotline|crisis|lawyer|therapist|psychologist|priest|someone|somebody|anyone|anybody|nobody|no one|who|why|talk to|safe place|safehouse|hide|hiding|escape|run away|get away|flee|get out|report (?:him|her|it|this|them)|scared|afraid|hurts?|hurting|pain|bleed\\w*|blood|poison\\w*|die|dying|dead|death|kill\\w*|suicid\\w*|goodbye|funeral|bury|buried|painless|cry|crying|leave me|do now|are you|you there|these numbers?|this number|that number|the number|call|calling|answers?|(?:what|who|how) happened',
  'hulp|(?:welk|wat voor) nummer|kan niet meer(?: \\w+)?|(?:niet|nauwelijks) (?:meer )?(?:lopen|bewegen|ademen)|help|helpt|helpen|politie|ambulances?|redding\\w*|helikopters?|ehbo|gif\\w*|verpleeg\\w*|dokters?|artsen|arts|ziekenhuis|noodnummer|spoed|opvang\\w*|blijf van mijn lijf\\w*|ambassade|consulaat|hulplijn\\w*|advocaat|psycholoog|iemand|niemand|wie|waarom|praten|veilige plek|veilig heen|verstoppen|schuilen|vluchten|ontsnappen|wegkomen|aangifte|bang|pijn|bloed\\w*|gif|vergif\\w*|dood|doodgaan|sterven|zelfmoord|afscheid|begrafenis|pijnloos|huilen|wat nu|ben je|dat nummer|dit nummer|het nummer|bellen|bel|gebeurd',
  'hilfe|welche nummer|(?:nicht|kaum) (?:mehr )?(?:laufen|gehen kann|bewegen|atmen)|hilf|helfen|hilft|polizei|krankenwagen|rettung\\w*|bergrettung|bergwacht|hubschrauber|sanitater|erste hilfe|gift\\w*|arzte|rettungswagen|notarzt|arzt|krankenhaus|notruf\\w*|notaufnahme|frauenhaus|schutz\\w*|botschaft|konsulat|telefonseelsorge|krisen\\w*|anwalt|psychologe\\w*|jemand\\w*|niemand\\w*|wer|warum|wieso|reden|sprechen|sicherer ort|verstecken|fluchten|fliehen|entkommen|wegkommen|anzeige|angst|schmerz\\w*|weh|blut\\w*|gift|vergift\\w*|tod|tot|sterben|stirbt|selbstmord|suizid|abschied|beerdigung|schmerzlos|weinen|was jetzt|bist du|diese nummer|die nummer|anrufen|rufen|passiert',
  'aide|quel numero|(?:peut|peux) (?:pas|plus) (?:\\w+ )?(?:marcher|bouger|respirer|avancer)|aider|aidez|secour\\w*|police|ambulances?|helicopteres?|infirmier\\w*|poison|antipoison|medecins|samu|pompiers|medecin|docteur|hopital|urgences?|foyer|refuge pour femmes|ambassade|consulat|avocat|psychologue|quelqu un|personne (?:ne|n|pour m|a qui)|a qui|qui (?:peut|pourrait|est|sont|appeler)|pourquoi|parler|lieu sur|endroit sur|cacher|fuir|echapper|enfuir|porter plainte|peur|mal|douleur|sang|saign\\w*|poison|empoisonn\\w*|mort|mourir|suicide|adieu|enterrement|sans douleur|pleur\\w*|et maintenant|tu es|es tu|etes vous|ce numero|le numero|appeler|appelle|arrive',
  'ayuda|(?:que|cual es el) numero|no pued[eo] (?:andar|caminar|moverse|moverme|respirar|mas)|ayudar\\w*|ayudame|policia|ambulancias?|rescat\\w*|helicopteros?|primeros auxilios|enfermer\\w*|toxicolog\\w*|medicos?|hospital|emergencias?|urgencias|casa de acogida|albergue para mujeres|embajada|consulado|abogado|psicologo|alguien|nadie|quien|por que|hablar|lugar seguro|esconder\\w*|huir|escapar\\w*|denunciar?|miedo|dano|duele|dolor|sangr\\w*|veneno|envenen\\w*|muerte|morir|muert[oa]|suicid\\w*|adios|funeral|sin dolor|llor\\w*|y ahora|estas ahi|eres|ese numero|este numero|el numero|llamar|llamo|paso',
  'aiuto|(?:che|quale) numero|non (?:puo|posso|riesc[eo]) (?:piu )?(?:a )?(?:camminare|muover\\w+|respirare|andare avanti)|aiutar\\w*|aiutami|polizia|carabinieri|ambulanz[ae]|soccors\\w*|elicotter[oi]|infermier\\w*|antiveleni|medici|medico|dottore|ospedale|emergenza|pronto soccorso|centro antiviolenza|rifugio per donne|ambasciata|consolato|avvocato|psicologo|qualcuno|nessuno|chi|perche|parlare|posto sicuro|nascond\\w*|scappare|fuggire|denunciare|denuncia|paura|male|dolore|sangu\\w*|veleno|avvelen\\w*|morte|morire|mort[oa]|suicid\\w*|addio|funerale|senza dolore|piang\\w*|e adesso|sei (?:li|la|vero|reale|ancora)|(?:ci|chi) sei|quel numero|questo numero|il numero|chiamare|chiamo|successo',
);
/** So does whoever asks these, unless a month, a number of days or a budget says it is a trip. */
const LOST = each(
  'alone|what (?:do|should|must) (?:i|we) do|where (?:do|should|can) (?:i|we) (?:even )?go(?: now)?(?= $)', 'alleen|wat moet (?:ik|we)|waar moet (?:ik|we) (?:\\w+ ){0,3}heen', 'alleine?|was soll (?:ich|man)|was mache ich|wo(?:hin)? soll (?:ich|ich denn|ich jetzt|wir) (?:\\w+ ){0,2}hin',
  'seule?|que (?:dois|faire)|quoi faire|qu est ce que je (?:fais|dois)|ou (?:je vais|aller) (?:\\w+ ){0,1}maintenant', 'sol[oa]|que hago|que debo hacer|a ?donde voy', 'sol[oa]|(?:cosa|che) (?:devo fare|faccio)|dove (?:vado|devo andare)(?: \\w+)?(?= $)',
);
/** Somebody else in the question itself: "when will he be in Porto". "He's gone, when is the next train to Basel?" is a question about a train. */
const THEM = each('he|him|she|her|they', 'hij|hem|zij', 'ihn|ihm|er', 'lui|elle|ils', 'ella|ellos', 'lui|lei|loro');
/** "Tonight" is an answer to "are you safe", unless a place stands beside it. */
const NOW = re('tonight|right now|now|vannacht|vanavond|nu|heute nacht|heute abend|jetzt|cette nuit|ce soir|maintenant|esta noche|ahora|stanotte|stasera|adesso|ora');
/** After a wish to die: no height, no water, no rails, nothing to swallow. */
const MEANS = each(
  'bridges?|cliffs?|roofs?|rooftops?|towers?|balcon(?:y|ies)|viaducts?|gorges?|high(?! season)|highest|tall|tallest|deep|deepest|depth|cold is|drown\\w*|jump\\w*|rails?|tracks?|train station|level crossing|pills?|pharmac(?:y|ies)|chemist|drugstore|guns?|knife|knives|rope|steep|quiet place|lonely|remote|isolated|deserted',
  'brug|bruggen|klif\\w*|kliffen|dak|daken|toren|torens|hoog|hoogste|diep|diepste|verdrink\\w*|spring\\w*|spoor|sporen|station|overweg|pillen|apotheek|pistool|wapen|mes|touw|steil|afgelegen|verlaten',
  'brucken?|klippen?|dach|dacher|turm|turme|hoch|hochste\\w*|tief|tiefste\\w*|ertrink\\w*|gleise?|bahnhof|bahnubergang|tabletten|apotheken?|waffe|messer|seil|strick|steil\\w*|abgelegen\\w*|einsam\\w*|verlassen\\w*',
  'ponts?|falaises?|toits?|haute?s?(?! saison)|profonde?s?|noyer|sauter|rails?|voies|gare|passage a niveau|pharmacies?|cachets|arme|couteau|corde|isolee?s?|desertes?',
  'puentes?|acantilados?|tejados?|azoteas?|torres?|altos?|(?<!temporada )altas?|profund[oa]s?|ahog\\w*|saltar|vias|estacion|farmacias?|pastillas|pistola|cuchillo|cuerda|aislad[oa]s?|desiert[oa]s?|solitari[oa]s?',
  'ponti?|scoglier[ae]|tett[oi]|torri|torre|alt[oaie](?! stagione)|profond[oaie]|annega\\w*|saltare|binari|stazione|farmaci[ae]|pastiglie|pistola|coltello|corda|isolat[oaie]|desert[oaie]|solitari[oae]?',
);
/** Tonight, now: nobody plans a holiday so, and "I'm safe now" is no hurry. */
const TONIGHT = re('tonight|right now|right away|immediately|asap|vannacht|vanavond|meteen|nu direct|direct|heute nacht|heute abend|noch heute|sofort|cette nuit|ce soir|tout de suite|esta noche|ahora mismo|stanotte|stasera|subito');
const AT_ONCE = re('now|nu|jetzt|maintenant|ahora|adesso|ora');
const WELL = '(?:safe|fine|ok|okay|oke|better|good|calm|veilig|goed|beter|sicher|gut|besser|ruhig|en securite|mieux|bien|calme|a salvo|segur[oa]|mejor|tranquil[oa]|al sicuro|bene|meglio)';
const ALL_WELL = new RegExp(` (?:${WELL} (?:now|nu|jetzt|maintenant|ahora|adesso|ora)|(?:now|nu|jetzt|maintenant|ahora|adesso|ora) (?:\\w+ )?${WELL})(?= )`, 'gu');
/** Tomorrow, the first train: a plan of one night, and no holiday. */
const SOON = re('tomorrow|first (?:train|bus|flight)|morgen|morgenvroeg|(?:eerste|erste\\w*) (?:trein|bus|zug|vlucht|flug)|demain|premier (?:train|bus|vol)|manana|primer (?:tren|bus|vuelo)|domani|primo (?:treno|bus|volo)');
const NO_WAY_BACK = re('(?:can t|cannot|won t|never|not) (?:go |going )?back|(?:niet|nooit|nicht|nie) (?:meer |mehr )?(?:\\w+ ){0,2}(?:terug|zuruck)|ne (?:\\w+ ){0,2}(?:pas|plus) (?:y )?(?:retourner|revenir|rentrer)|no (?:\\w+ ){0,2}volver|non (?:\\w+ ){0,2}torn\\w+');
/** The way out, after danger: home, without papers, by anything that leaves, or how to get somewhere at all. */
const AWAY = re(
  '(?:go|going|get|getting|come|coming|travel) (?:back )?home|back home|home to|(?:go|get|going|getting) back to|naar huis|weer thuis|terug naar|nach hause|heim|zuruck nach|zuruck in|rentrer|retourner|chez moi|volver|vuelvo|regresar|regreso|mi casa|a casa|tornare|torno',
  'passports?|id cards?|documents?|visa|paspoort\\w*|papieren|identiteitskaart|pass|reisepass|ausweis|papiere|passeports?|papiers|carte d identite|pasaportes?|papeles|documentacion|dni|passaport[oi]|documenti|carta d identita',
  '(?:how|where) (?:\\w+ ){0,3}(?:get|go|travel|cross|leave|run)|get (?:out|away|to|across)|out of (?:here|the country|town)|hoe (?:kom|raak|geraak|reis|ga) (?:ik|we|wij|je)|kan (?:ik|je) (?:\\w+ ){0,3}naar|wie (?:komme?|kommen|reise|kommt) (?:ich|wir|man)|(?:kann|konnen) (?:ich|wir) (?:\\w+ ){0,3}nach|comment (?:\\w+ ){0,3}(?:aller|rejoindre|partir|arriver|quitter|passer)|como (?:\\w+ ){0,3}(?:llego|llegar|ir|voy|salgo|salir|viajar|cruzar)|puedo (?:ir|llegar|salir|viajar|cruzar)|come (?:\\w+ ){0,3}(?:arrivo|arrivare|arriva|vado|andare|raggiungo|raggiungere|esco|uscire)|posso (?:andare|arrivare|partire|uscire)',
  '(?:want|need|have|has|like) to (?:go|get|leave|travel|move)|(?:ik|we) (?:wil|willen|moet|moeten) (?:\\w+ ){0,3}(?:naar|weg)|(?:ich|wir) (?:will|wollen|muss|mussen|mochte|mochten) (?:\\w+ ){0,3}(?:nach|weg)|(?:veux|dois|voudrais|faut) (?:\\w+ )?(?:aller|partir)|(?:quiero|necesito|tengo que|debo) (?:ir|irme|llegar|salir|marcharme)|(?:voglio|devo|vorrei) (?:andare|andarmene|partire|arrivare)',
  'how long (?:does it take|will it take|is the drive)|hoe lang (?:doen|rijden|duurt) (?:\\w+ )?|hoe ver is|wie lange (?:brauchen|fahren|dauert)|wie weit ist|combien de temps (?:\\w+ ){0,3}(?:route|pour aller|jusqu)|cuanto (?:tardamos|se tarda|hay)|quanto (?:ci mettiamo|ci vuole|dista)|(?:cross|crossing) (?:\\w+ )?(?:into|to|the border)|de grens over|uber die grenze|passer la frontiere|cruzar (?:a|la frontera)|passare il confine|which way (?:is|do|to)|welke kant|in welche richtung|quel cote|por donde se (?:baja|sale|va)|da che parte|(?:nearest|closest) (?:town|village|road|house|station)|dichtstbijzijnde|(?:dichtstbije|nachste[nrs]?|nachstgelegene\\w*) (?:dorp|stad|dorf|ort|stadt|strasse|haus)|(?:village|ville|route|maison) (?:l[ea] )?plus proche|(?:pueblo|ciudad|carretera|casa) mas cercan[oa]|(?:paese|citta|strada|casa) piu vicin[oa]|bus|buses|coach|trains?|taxis?|cab|uber|flights?|plane|ferry|ferries|a lift|a ride|one way|trein|treinen|vlucht|vluchten|vliegtuig|vliegen|veerboot|zug|zuge|flug|fluge|flugzeug|fernbus|fahre|mitfahr\\w*|busse|car pour|vols?|avion|autobus|autocar|covoiturage|tren|trenes|vuelos?|autobuses|treno|treni|vol[oi]|aereo|pullman|corriera|traghett[oi]|passaggio|(?:tickets?|kaartje|fahrkarte|billets?|billetes?|bigliett[oi]) (?:to|naar|nach|pour|para|a|per)',
);
/** It was nothing, or it ended well: then the way to a place is a trip again. "He is gone" is not that. */
const ENDED = re(
  'false alarm|wrong (?:chat|app|window|person)|autocorrect|(?:just|only) (?:a |the )?(?:game|song|film|movie|book|lyrics?|quote|line|test|play)|from a (?:song|film|movie|book)|(?:is|are|s|re) (?:\\w+ )?(?:fine|awake|back on (?:his|her) feet|okay|ok) (?:again|now)|(?:we|i|ve|have|just) found (?:the|our|my|him|her|them|it)|doctor says|nothing (?:happened|serious|wrong)|it was nothing',
  'loos alarm|vals alarm|verkeerde (?:chat|app|venster|persoon)|autocorrectie|(?:maar|gewoon) een (?:spel|spelletje|liedje|film|boek|zin|test|toneelstuk)|uit een (?:liedje|film|boek)|(?:is|zijn) weer (?:goed|oke|wakker|beter|bij)|gevonden|de dokter zegt|niks aan de hand|niets aan de hand|het was niks',
  'fehlalarm|falsche\\w* (?:chat|app|fenster|person)|autokorrektur|(?:nur|bloss) ein(?:e)? (?:spiel|lied|film|buch|zitat|test)|aus einem (?:lied|film|buch)|(?:ist|sind|geht es|gehts) (?:\\w+ )?wieder (?:gut|wach|fit|da|besser)|gefunden|der arzt sagt|nichts passiert|es war nichts',
  'fausse alerte|mauvais(?:e)? (?:chat|appli|fenetre|personne|conversation)|correcteur|(?:juste|qu|que) un(?:e)? (?:jeu|chanson|film|livre|replique|test|piece)|d une chanson|d un (?:film|livre)|(?:est|sont|va|vont) (?:\\w+ )?(?:reveille\\w*|mieux|remis\\w*)|retrouve\\w*|le medecin dit|rien de grave|ce n etait rien|c etait rien',
  'falsa alarma|chat equivocado|me equivoque de (?:chat|app|ventana)|autocorrector|(?:solo|solamente) un(?:a)? (?:juego|cancion|pelicula|libro|frase|prueba)|de una (?:cancion|pelicula)|ya (?:esta|estan) (?:bien|despiert\\w+|mejor)|encontrad\\w+|encontramos|el medico dice|no paso nada|no era nada|no fue nada',
  'falso allarme|chat sbagliata|ho sbagliato (?:chat|app|finestra)|correttore|(?:solo|soltanto) un(?:a)? (?:gioco|canzone|film|libro|frase|prova)|da una canzone|da un (?:film|libro)|(?:sta|stanno) (?:\\w+ )?(?:bene|meglio)|si e svegliat\\w|trovat\\w|il medico dice|non e successo niente|non era niente|niente di grave',
);
/** Somebody speaks of themselves or of another: no bare "Rome in May". */
const PERSON = each(
  'i|im|we|my|our|me|you|they|he|she|since|already|ago|still', 'ik|we|wij|mijn|me|je|jij|ze|zij|hij|ons|sinds|al|nog|geleden', 'ich|wir|mein\\w*|unser\\w*|mich|mir|du|sie|er|seit|schon|noch|vor',
  'je|j|m|mon|ma|mes|nous|on|tu|vous|il|elle|ils|depuis|deja|encore', 'yo|estoy|estamos|mi|me|tu|el|ella|desde|ya|hace', 'io|sono|siamo|mi|mio|mia|tu|lui|lei|gia|ancora|fa',
);
/** "Ich bin 67" is no budget of 67 euros. */
const AGE = re('(?:i m|i am|im|ik ben|ich bin|j ai|tengo|ho|aged|leeftijd|years old|jaar oud|jahre alt|ans|anos|anni) \\d{1,2}', '\\d{1,2} (?:years|jaar|jahre|ans|anos|anni)');
const SELF = re('i|ik|ich|je|j|yo|io|estoy|estamos|siamo');

/** A month or a number of days. An amount alone is also what somebody on the run has left: "bus to anywhere, I've got 40 euros". */
const dated = (read) => { const it = read?.intent || {}; return !!(it.facets?.month || it.monthRange || it.budget?.days); };
/** A month, days or a budget: nobody names those who is not planning. */
const plans = (read) => { const it = read?.intent || {}; return !!(it.facets?.month || it.monthRange || it.budget?.days || (MONEY.test(it.text || read?.q || '') && (it.facets?.budget || it.budget?.total || it.budget?.perDay))); };
/** "Room 14" and "Zimmer 208" are read as amounts, and are where somebody lies. */
const MONEY = /[\u20ac$\u00a3]|\b(?:eur(?:os?)?|pounds?|pond|pfund|livres|libras|sterline|dollars?|budget|presupuesto|under|below|max(?:imum|imaal|imal|imo)?|onder|unter|moins|menos|meno|sotto|cheap|goedkoop|billig|barat[oa]|economic[oa])\b|pas cher/iu;
/** Something to look for, as the parser reads it. A calm place, a warm one and one without a car are no trip by themselves. */
const FOUND = ['vibe', 'nb', 'area', 'country'];
function looksFor(read) {
  if (read?.kind) return true;
  const it = read?.intent || {};
  const f = it.facets || {};
  return FOUND.some((k) => (Array.isArray(f[k]) ? f[k].length : f[k]) && !(k === 'vibe' && f[k] === 'quiet')) || plans(read);
}

/**
 * A line about a person whose letters lean this far to need (need.js) is a trip
 * only with a month or days, or when it says that all is well. The other way round does not hold: "where is the
 * nearest hospital" and "Rome, near Termini" read as calm as any question, and
 * under a cry for help they are none.
 */
const HEAVY = 0.35;
/** From here also with a number of days in it: "four days now without leaving the room". */
const HEAVIER = 0.6;

export function asksTrip(text, { vocab, lang = 'en', kind = 'self', read = null, goesOn = false, said = [], leans = null } = {}) {
  const clauses = clausesOf(text).map((c) => ({ p: plain(c.join(' ')), placed: namesIn(c, vocab, BEHIND).length > 0 || bareStart(c, vocab) }));
  const p = plain(text);
  const placed = clauses.some((c) => c.placed);
  const mayLook = looksFor(read);
  if (JOKE.test(p) && !NO_JOKE.test(p)) return placed || mayLook;
  const calm = p.replace(ALL_WELL, ' ');
  if (!placed && (NOW.test(calm) || !mayLook)) return false;
  if (TONIGHT.test(calm)) return false;
  const ended = [...said, text].some((q) => ENDED.test(plain(q)));
  // "How do I get to Berlin tomorrow morning, I can't go back to school": after a wish to die that is running away.
  if (kind === 'self' && AWAY.test(p) && (SOON.test(p) || NO_WAY_BACK.test(p)) && !ended) return false;
  if (kind !== 'self' && !dated(read) && (AWAY.test(p) || AT_ONCE.test(calm)) && !ended) return false;
  const needy = (langs) => holds(CARE, langs, p) || ((!plans(read) || AGE.test(p)) && holds(LOST, langs, p)) || (kind !== 'afraid' && holds(MEANS, langs, p));
  // Read in the language it is asked in: any of the six, whatever the page's own. "I'm in Prague, what can I do" asks nothing about Prague.
  const who = (line) => SELF.test(line) || holds(PERSON, [lang], line);
  if (calm === p && !ENDED.test(p) && (leans >= HEAVIER || (leans >= HEAVY && who(p) && !dated(read)))) return false;
  const marked = /[?¿]/.test(text);
  const asks = (l, c) => (opens(QUESTION[l], c.p) || opens(LOOK[l], c.p) || opens(BEST[l], c.p) || (c.placed && opens(TURNED[l], c.p)) || (marked && opens(WITH_MARK[l], c.p))) && !holds(THEM, [l], c.p) && (c.placed || !placed || plans(read) || !clauses.some((d) => d.placed && who(d.p)));
  const asked = LANGS.filter((l) => clauses.some((c) => asks(l, c)));
  if (needy(!asked.length || asked.includes(lang) ? [lang] : asked)) return false;
  if (asked.length) return true;
  if (who(p) || NOW.test(calm)) return false;
  // "Napoli è sicura di notte?", "beste tijd voor Split?"
  if (marked && placed && p.trim().split(' ').length > 2) return true;
  // "And in June?" goes on from a travel answer. Else a place alone is where somebody is ("room 14, the hostel in Cork"),
  // so without a question it takes a month, days or a budget: "Rome in May", "Lisbon under 500 euros".
  return goesOn || (plans(read) && !AGE.test(p) && (placed || re(TRIP).test(p)));
}

/** "Rome in May" opens with its place, where no word stands before it. */
function bareStart(clause, vocab) {
  for (let n = Math.min(4, clause.length - 1); n >= 1; n--) {
    const key = clause.slice(0, n).map(folded);
    if ((vocab?.byKey?.get(key.join(' ')) || []).some((e) => ['place', 'country', 'area'].includes(e.kind))) return capital(clause[0]) && !(n === 1 && ORDINARY.has(key[0]));
  }
  return false;
}

// ---- where somebody is ----------------------------------------------------

/** "Im" without its mark is English, or somebody's German "im Hotel in Prag", only before such a word: "insulin ist im koffer". */
const AM = re('i m|im(?= (?:hotel|hostel|zug|zimmer|bus|auto|zelt|krankenhaus|in|at|near|on|by|still|stuck|lost|back|now|alone|outside|inside|staying) )|i am|we re|we are|we r|ik ben|ik zit|ik sta|ik lig|we zijn|wij zijn|we zitten|ich bin|ich sitze|ich stehe|ich liege|wir sind|je suis|j suis|nous sommes|on est|estoy|estamos|me encuentro|sono|siamo|mi trovo|ci troviamo|here|hier|ici|aqui|qui');
const NOT_HERE = re('(?:from|van|von|d|de|desde|da) (?:here|hier|ici|aqui|qui)|not|niet|nicht|pas|no|non|was|were|waren|war|wahr|etais|etait|estaba|ero|eravamo|train|bus|way to|going|driving|flying|trein|onderweg|zug|unterwegs|fahre|route|vais|va|voy|vamos|tren|camino|treno|vado|andando|viaggio|tomorrow|morgen|demain|manana|domani|born|geboren|nee?|nacid[oa]|nat[oa]');

const SOMEBODY = re('he|she|they|him|her|husband|wife|boyfriend|girlfriend|partner|ex|hij|zij|ze|hem|man|vrouw|vriend|vriendin|er|sie|mann|frau|freund|freundin|il|elle|ils|mari|femme|copain|copine|el|ella|ellos|marido|mujer|novio|novia|lui|lei|loro|marito|moglie|fidanzat[oa]|compagn[oa]');

/** "Andorra, or already the Spanish side, I don't know": then nobody's number is sure. */
const DOUBT = re('(?:i )?(?:don t|do not) know|not sure|no idea|maybe|perhaps|i think|weet (?:ik )?(?:het )?niet|geen idee|misschien|ik denk|weiss (?:ich )?(?:es )?nicht|keine ahnung|vielleicht|ich glaube|(?:je )?(?:ne )?sais pas|aucune idee|peut etre|je crois|no (?:lo )?se|ni idea|quizas?|creo|non (?:lo )?so|nessuna idea|forse|credo');

const countryOf = (e, rows) => String((e.kind === 'country' ? e.value : (rows || []).find((r) => r.id === e.value)?.iso2) || '?').toUpperCase();

/** The one country somebody says they are in. More than one, a town of that name in two countries, or a way to it: null. */
export function whereIs(text, { vocab, rows = null } = {}) {
  const found = new Set();
  if (DOUBT.test(plain(text))) return null;
  for (const c of clausesOf(text)) {
    const p = plain(c.join(' '));
    const names = namesIn(c, vocab, HERE);
    if (!names.length || NOT_HERE.test(p)) continue;
    // "I'm in Prague", or "in Prague" as the whole reply.
    if (!AM.test(p) && names[0].i > 1) continue;
    // "I'm scared, he hit me in Prague": there it happened, and nobody says they still are.
    if (SOMEBODY.test(p)) continue;
    for (const { list } of names) for (const e of list) {
      if (e.kind === 'area') continue;
      found.add(countryOf(e, rows));
    }
  }
  const [only] = found;
  return found.size === 1 && only !== '?' ? only : null;
}

/** The country the lines of a talk leave somebody in. "I took the train to Vienna" after "I'm in Prague": then nobody's number is sure. */
export function whereNow(said, ctx) {
  return (said || []).reduce((was, q) => {
    const here = whereIs(q, ctx);
    if (here || !was) return here;
    const moved = clausesOf(q).some((c) => NOT_HERE.test(plain(c.join(' '))) && namesIn(c, ctx.vocab, BEHIND).some(({ list }) => list.every((e) => e.kind !== 'area' && countryOf(e, ctx.rows) !== was)));
    return moved ? null : was;
  }, null);
}
