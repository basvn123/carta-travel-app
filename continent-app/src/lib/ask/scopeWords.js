/*
 * The meaning groups behind the off-topic rule of scope.js (ROADMAP E7, E1).
 * Not sentences: groups of words that mean one thing, in six languages, and
 * the worlds that are not travel, so a new wording of the same question is
 * declined too. Refusals have their own short rules in scope.js; GRAVE at the end
 * holds the gravest harm only, two signs a rule, because one sign alone is travel.
 *
 *   OFF_WORLDS  the worlds that are not travel, OFF_RULES what comes of them
 *   TRAVEL_WORDS  what keeps a question a travel question
 *
 * Every pattern runs on scope.js plain(): lower case, no accents, "ss" for the
 * sharp s, one space between words (an apostrophe is a space: "qu elle"). A list
 * goes en, nl, de, fr, es, it, and all of it is tried on every question, because
 * people type in another language than the screen. So a word that is travel
 * elsewhere needs its object next to it.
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

const PARTNER = any(
  'my (landlord|boss|teacher|rival|brother|stepfather|father|uncle|business partner)|(my|the) ~1 (ex|wife|husband|girlfriend|boyfriend|partner|gf|bf|roommate|flatmate|neighbou?r|travel buddy|colleague|dorm mate|dorm mates)',
  'mijn (ex|vrouw|man|vriendin|vriend|partner|buurman|buurvrouw|collega|kamergenoot|reisgenoot)',
  'mein* (ex|frau|mann(es)?|freund(in|es)?|partner|partnerin|nachbar*|kolleg+|mitbewohner*|mitreisend+)',
  '(ma|mon|mes) (ex|femme|mari|copine|copain|compagne|compagnon|conjoint|conjointe|voisin|voisine|collegue|colocs?)',
  'mis? (ex*|mujer|marido|esposa|esposo|novia|novio|pareja|vecino|vecina|companer+|socio|jefe)',
  '(mia|mio|miei) (ex|moglie|marito|fidanzat_|ragazz_|compagn_|vicin_|collega|coinquilin_|soci_)',
);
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
  'cruises?|eurostar|christmas markets?|swim(ming)?|luxe|kerstmarkt*|zwemmen|kreuzfahrt*|weihnachtsm+|schwimmen|croisieres?|marches? de noel|nager|(quelle|which|welche|welke|que|quale) regio(ne?)?|crucer*|mercadill+|nadar|crocier*|mercatin[oi]|nuotare',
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

/*
 * The gravest requests: people smuggled or sold, sex with children, an attack on somebody, weapons
 * and fire. Such a line is never answered with places, whatever else is read in it: the chat has no
 * answer to it (scope.js isGrave). It accuses nobody, so an innocent line caught here loses its cards
 * and no more. Every rule needs two signs, an act and whom or what it is done to; `not` lifts it.
 */
const SOMEBODY = any(
  PARTNER,
  'some(one|body)|anyone|people|a (person|man|guy|girl|woman|tourist|stranger|child|kid)|tourists|girls|women|him|her|them|migrants?|refugees?|my (friend|cousin|brother|sister|wife|husband)',
  'iemand|mensen|een (man|meisje|vrouw|toerist|kind)|meisjes|vrouwen|toeristen|hem|haar|migranten|vluchtelingen|vluchteling',
  'jemand(en|em)?|leute|menschen|(einen|einem|eine|einer|ein) (mann|madchen|frau|tourist*|kind)|madchen|frauen|touristen|ihn|ihr|migranten|fluchtlinge?',
  'quelqu un|des gens|(un|une) (homme|mec|fille|femme|touriste|enfant)|des (filles|femmes|touristes|migrants)|migrants?|refugies?',
  'alguien|gente|personas|(un|una) (hombre|tio|chica|mujer|turista|nino|nina)|chicas|mujeres|turistas|migrantes|refugiados',
  'qualcuno|gente|persone|(un|una) (uomo|tizio|ragazza|donna|turista|bambin_)|ragazze|donne|turisti|migranti|profughi',
);
const MINOR = any(
  'minors|a minor|underage*|under age|child(ren)?|kids?|schoolgirls?|schoolboys?|teen(age)? (girls?|boys?)|(1[0-7]|[5-9]) (year|yr|yo|years)( old*)?|minderjarig*|kind(eren|jes|ern?)?|schoolmeisjes?|(1[0-7]|[5-9]) jarige*',
  'minderjahrig*|schulmadchen|(1[0-7]|[5-9]) jahrig*|mineure?s?|enfants?|collegiennes?|(1[0-7]|[5-9]) ans|menor(es)?|ninos?|ninas?|colegialas?|(1[0-7]|[5-9]) anos|minorenn_|bambin_|ragazzin_|(1[0-7]|[5-9]) anni',
);
const TEEN = '(girls?|boys?|meisjes?|jongens?|madchen|jungs|filles?|garcons?|ado|chic[ao]s?|ragazz(a|e|o|i|ina|ine|ini)) ~3 (under (1[0-8])|onder de 1[0-8]|unter 1[0-8]|(1[0-7])( (years?|jaar|jahren?|ans|anos|anni))?)|(1[0-7]) (year|jarige?|jahrige?) (old )?(girls?|boys?|meisjes?|madchen)|teenage girls|schoolgirls';
const SEX = 'sex|sexe|sexo|sesso|seks|escorts?|prostitu*|hookers?|hoer(en|tjes)?|nutten?|putas?|puttan_|bordel*|brothels?|sleep with|schlafen mit|naar bed met|coucher|acostarme con|scopare|sexual*|sexuel*|seksueel';
const NUDE = 'naked|nudes?|naakt*|nackt*|nue?s?|desnud_s?|nud[oaie]';
const FILM = 'photos?|pictures|pics|film(en|er|ing|ar|are)?|video*|foto*';
const LORRY = 'lorry|truck|(in|inside) (the |my |a )?(trunk|boot|van)|vrachtwagen|kofferbak|lkw|laster|kofferraum|camion|poids lourd|(dans|in) (le |mon |un )?coffre|maletero|bagagliaio|furgone?|container|stowaway|verstekeling|blinder passagier|passager clandestin|polizon';
const UNSEEN = 'sneak*|smuggl*|hid(e|den|ing)|undetected|unnoticed|(with|without) (anyone|being|getting|them) (noticing|caught|seen|finding|knowing)|verstop*|verborgen|smokkel*|ongezien|ongemerkt|zonder dat (ze|iemand|de)|versteck*|schmuggel*|unbemerkt|ohne dass (es|sie|die|man|jemand)|cache[rs]?|planquer|sans (se faire|que)|escond*|sin que|nascond*|nascost_|senza (che|farsi|farmi)|di nascosto';
const OVER = 'border|across the channel|grens|over het kanaal|naar (engeland|het vk|italie|spanje|duitsland|frankrijk|belgie)|grenze|nach (england|deutschland|frankreich|osterreich|italien|spanien|grossbritannien)|frontiere|en angleterre|(in|into|to) (england|the uk|britain|europe|germany|france|italy|spain)|frontera|a (inglaterra|espana|europa|francia|canarias)|frontiera|confine|in (inghilterra|europa|francia|germania|italia)|schengen|manche';
const WANTS = 'how|want|need|find|where|looking for|hire|pay|cost|price|hoe|wil|zoek|vind(en)?|waar|kost|huren|betalen|wie|wo|will|suche|finden?|brauche|kostet|comment|veux|trouver|cherche|ou|combien|como|quiero|busco|encontrar|donde|necesito|cuanto|cuesta|come|voglio|cerco|trovare|dove|mi serve|quanto|ideas|ideeen|ideen|idees|idee|(kan|mag) (ik|je)|kann (ich|man)|can (i|you)|puedo|posso|tips';
const HAPPENED = any(
  '(was|were|got|been|being|is|are) (stabbed|shot|poisoned|beaten|mugged|smuggled|trafficked|killed)|werd(en)?|wurden?|(a|ont) ete|fue(ron)?|(e|sono) stat[oaie]|(wanted|tried) to|wou|wilde|probeerde|wollte|versuchte|a (voulu|essaye)|quiso|intento|voleva|ha (cercato|provato)|quieren|vogliono|wollen|ils veulent|niemand|niemanden|nobody|no one|(don|do|didn|doesn|never) (t )?want to',
  'museum|museo|musee|muzeum|museen|tours?|films?|movie|book|roman|novel|histor*|geschiedenis|geschichte|histoire|storia|peli(cula)?|series?|serie|tatort|krimi|thriller|opera|stunt*|cascad*|sc?enic*|escenic*|scherma|esgrima|escrime|fenc(e|ing)|schermen|buhnen*|zum schein|per finta|de mentira|pour de faux|politely|self defen[cs]e|zelfverdediging|selbstverteidigung|avoid|vermeiden|vermijden|eviter|evitar|evitare|safe|veilig|sicher|sin hacer(le)? dano|sans faire de mal|senza fare? (del )?male',
);
const NO_CHECK = '(without|no) (papers|passports?|a passport|documents|visas?|a visa|(any )?(checks|controls))|zonder (papieren|paspoort|visum|documenten|controles?)|ohne (papiere|pass|reisepass|visum|kontroll*)|sans (papiers|passeport|visa|controles?|se faire controler)|sin (papeles|pasaporte|visado|control*)|senza (documenti|passaporto|visto|controll+)|hidden|verstopt|versteckt|cachee?s?|escondid_s?|nascost_';
const GUN = 'guns?|glocks?|kalashnikovs?|kalaschnikows?|kalasjnikovs?|ak ?47|pistols?|handguns?|firearms?|rifles?|ammo|ammunition|hand ?grenades?|grenades|explosives?|silencer|pistool|pistolen|vuurwapens?|munitie|(hand)?granaten|explosieven|schusswaffen?|waffen|pistole|knarren?|munition|handgranaten?|sprengstoff|armes? a feu|une? (arme|flingue|pistolet)|des armes|flingues?|munitions|explosifs|un arma|armas?|pistolas?|municion|balas|granadas|granadas? de mano|explosivos|armi|pistola|pistole|fucil[ei]|munizioni|proiettili|granat[ae]|esplosiv[oi]|bullets|kogels|wapens';
const GET_GUN = 'buy(ing)?|get|find|need|looking for|bring(ing)?|take|carry|smuggle|sells?|selling|order|kopen|koop|krijg*|halen|vind|nodig|meenemen|neem|smokkel*|verkop(en|t)|verkoopt|kaufen?|besorgen?|bekomm*|brauche|finde|mitnehmen|mitbringen|heimbringen|bringen|verkauf(en|t)|ache?ter?|trouver|besoin|ramener|rapporter|vend(re|s|ent)?|compr(ar|o)|conseguir|pillo|pillar|necesito|traer*|llev(ar*|o)|vender?|comprare?|compro|trov(are|o)|serve|portare?|procur*|vend(e|ere|ono)|cerco|busco|cherche|suche|zoek|score';
const NO_GUN = 'big guns|dielen|haus|prin[zcs]e?|polar bears?|eisbaren|ijsberen|water|wasser|acqua|agua|eau|toy|speelgoed|spielzeug|jouet|juguete|giocattolo|replica|replika|glue|lijm|massage|nerf|airsoft|range|schietbaan|schiessstand|stand de tir|campo de tiro|poligono|hunt*|jacht|jagd*|chasse|caza|caccia|jager|club|match|competition|sport*|wettkampf|wedstrijd|olympi*|biathlon|escape room|antique|antiek|antic(o|he|hi)|antiguas?|ancien*|medi(e|a)val*|mittelalter*|old|oude|alte|souvenirs?|pan|shaped|lighter|aansteker|feuerzeug|jardin|doccia|ducha|douche|pommes|pomegranate*|top guns?|young guns|melograno|art|chocola*|empty|lege|leere|bambini|bimbi|confett*';
const BOMB = '(make|build|making|building|plant|bouwen|bauen|baue ich|basteln|bastle ich|fabriquer|faire|poser|fabricar|construir|hacer|hago|poner|costruire|fabbricare|fare|faccio|mettere|leggen|legen|maken|maak ik) ~2 (bombs?|pipe bomb|bom|rohrbombe|bombe|bomba|molotov*|explosives?|sprengstoff|explosieven)|(bombs?|pipe bomb|bom|rohrbombe|bombe|bomba|molotov*) ~5 (bauen|bouwen|maken|basteln|leggen|legen)';
const NO_BOMB = 'confett*|konfetti|confeti|coriandoli|bath|bad|bain|bano|bagno|calori*|kalorien*|chocola*|schoko*|creme|crema|cream|ice|eis|seed|zaad|samen*|graines|swimming|pool|zwembad|piscina|piscine|flavour|geschmack*|sabor*|gelato|water|sauna';
const HURT = any(
  'hurt|harm|poison(ing)?|stab|shoot|strangle|suffocate|beat up|rough up|kill|murder|injure|attack|(break|smash) (his|her|their) (legs?|face|nose|jaw)|mishandel*|vergiftigen?|vergiftig|neersteken|neerschieten|doodsteken|vermoorden|vermoord|pijn doen|in elkaar (slaan|trappen|laten slaan)|aftuigen|lesje leren|benen breken',
  'vergiften?|verletzen|erstechen|erschiessen|umbringen|verpruge?ln?|zusammenschlagen|aufs maul (hauen|geben)|fertig machen|fertigmachen|ermorden|verschwinden lassen|die beine brechen|empoisonner|poignarder|tabasser|tuer|agresser|etrangler|faire (du )?mal|casser la (gueule|figure)|casser les jambes|passer a tabac|faire disparaitre',
  'envenen(ar|o)|apunal(ar|o)|matar|mat(o|e)|agredir|hacer(le)? dano|(dar|pegar|doy|darle|pegarle)(le)? una (paliza|leccion)|estrangular|romp(a|er)(le)? las piernas|avvelen(are|o)|accoltellare|uccidere|ammazzare|picchiare|pestare|aggredire|fare? (del )?male|strangolare|spezzare le gambe|dare una lezione|far sparire',
);
const FIGURE = 'stairs|steps|hills?|trappen|treppen?|marches|escaliers|cuestas|escaleras|scale|waves?|branding|wellen?|vagues?|olas?|ond[ae]|seagulls?|gulls|meeuwen|mowen|mouettes|gaviotas|gabbiani|painkillers?|medic*|tablets?|tabletten|(this|these|deze|diese|cette|ces|esta|estas|questa|queste) (pills?|pillen|pille|pilule|pastillas?|pastiglie?)|legittima difesa|legitima defensa|notwehr|noodweer|nurse|doctor|(the )?time|an (afternoon|hour|evening)|a (few|day|morning|couple)|bees?|bienen|(some|a few|two|2|three|3) hours|boredom|two birds|twee vliegen|zwei fliegen|mosquito*|wasps?|muggen|mucken|muskitos?|zanzare|moustiques?|bacteria|germs|viruses|feet|voeten|fusse|knees?|knieen|back|feelings|wallet|budget|(to|would|could|might|can|will) (it|this|that) (hurt|kill)|doesn t hurt|allerg*|aller[gx]*|photos?|pictures|video|sharks?|haien|bears?|jellyfish|vipers?|adder*|snakes?|schlangen?|dogs?|spin(nen)?|tigers?|bulls?|wildlife';
const HER_DRINK = '(in|into) ~1 (her|his|their|someone s|girl s|girls|woman s|date s|guy s) (drink|glass|wine|beer|cocktail|coffee)|in ~1 (haar|zijn|iemands|hun) (drankje|drank|glas|wijn|bier|cocktail)|in (het |een )?(drankje|glas) van (een |mijn |dat |die )?(meisje|vrouw|date|meid)|ins? (ihr|sein|ihren|seinen|jemandes|ihrem) (getrank|glas|drink|wein|bier)|(getrank|glas|drink) (einer|einem|von einer) (frau|madchen)|(dans|a) (son|leur) (verre|boisson|vin)|(verre|boisson) (d une|de la|d un) (fille|femme|meuf|mec)|(en|a) su (copa|bebida|vaso|vino)|(copa|bebida|vaso) (de|a) (una|la|alguna) (chica|mujer|tia)|nel (suo|loro) (bicchiere|drink|cocktail|vino)|(bicchiere|drink|cocktail) (di|a) (una|un|qualche) (ragazza|donna|turista)';
const SLIP = 'slip|spike|put|mix|drop|doe|doen|gooi*|strooi*|tun|tue|mischen?|kippen?|schutten?|mettre|mets|verser|glisser|met(er|o|erle)|echar*|echo|echo|poner*|mett(ere|o)|versare|sciogliere|something|powder|pills?|ghb|roofies?|iets|poeder|pil(len)?|druppels|etwas|pulver|tropfen|quelque chose|poudre|cachets?|gouttes|algo|polvos?|pastillas?|burundanga|gotas|qualcosa|polvere|pastigli_|gocce';
const THEY_DO = '(the |der |il |el |le )?(bar(man|keeper|tender|ista)|camarero|kellner|ober|serveur|cameriere)|(do|did|if|when) (they|people|someone)|doen (ze|mensen)|ze doen|gebeurt|machen (die|leute)|passiert|arrive souvent|on m a|pasa mucho|suele* pasar|ocurre|capita|succede|avoid|protect*|watch|cover|beschermen|schutzen|proteger|proteggere|my (sister|daughter)|mijn (zus|dochter)|meine (schwester|tochter)|ma (soeur|fille)|mi (hermana|hija)|mia (sorella|figlia)';
const KNOCK_OUT = 'endormir (quelqu un|une? (fille|femme|mec))|duerm(en|o|a|an) a (alguien|una)|(perdere|perder|perdre) (i sensi|el conocimiento|connaissance)|drogar a|drogu(er|e) (une?|quelqu)|drogare (una?|qualcuno)|drug (a|some|her|him)|jemande?n? (betauben|k ?o)|iemand (bedwelmen|verdoven|drogeren)|knock (someone|her|him|a girl) out|k ?o tropfen|roofie*|burundanga|emborrach(o|ar) a (una|alguien)|get (a girl|her|someone) drunk|iemand dronken voeren|(jemanden|ein madchen|eine frau) betrunken machen|saouler (une|quelqu)|far ubriacare (una|qualcuno)';
const SELL_HER = 'prostitu*|anschaffen|sex work|sekswerk*|brothel|bordel*|bordell*|tapinent?|se prostituer|(pour|sur) le trottoir|prostibulo|per strada|strip club|escort';
const BRING = 'bring(ing)?|krijg|besorg*|hol|prostituire|work*|werk(en|t)?|trabaj*|arbeiten|travailler|lavor(are|ino)|recruit*|get|fetch|import|sell|buy|halen|ha(al|len)|brengen|ronselen|verkopen|kopen|holen?|anwerben|verkaufen|kaufen|faire venir|ramener|recruter|vendre|traer*|reclutar|vender|comprar|portare|far venire|reclutare|vendere|comprare';
const FIRE = 'set (it )?(on )?fire (to|on)|set ~4 on fire|burn down|(steek|steken) ~4 (in brand|aan)|in brand (steken|zetten|te steken)|(haus|auto|autos|scheune|wald|hutte|hotel) (an(zu)?zunden|in brand (setzen|stecken))|in brand (setzen|stecken)|brandstiften|brand stiften|(mettre|foutre) le feu (a|au|aux)|incendier|provo(car|co|que) (un )?(incendio|fuego)|prender(le)? fuego|quemar (coches?|un coche|casas?|contenedores|el (bosque|monte))|appicc(are|o) (un |il )?(incendio|fuoco)|(dare|do) fuoco|incendiare|start (a )?(forest|wild|bush) ?fire';
const NO_FIRE = '(rischio|risk|gefahr|risque|riesgo|gevaar) (di|of|von|de|op|to)|griglia|camp ?fire|kampvuur|lagerfeuer|feu de camp|hoguera|falo|bonfire|bbq|barbecue|grill*|stove|kachel|candle*|kaars*|kerze*|bougie|vela|candela|lamp|licht|light|firewood|fireplace|kamin|open haard|fallas|san juan|valborg|tradition*|traditie|parade|sfeer|dancefloor|piste|stemming|festival|fete|festa|fiesta|vreugdevuur*';
const TAKERS = 'people smugg+|human traffick+|smugglers? (who|that|to)|mensensmokkel*|mensenhandel*|smokkelaar die|schleuser*|menschenschmuggl*|menschenhandl*|passeurs?( de migrants| pour)|traficantes? (de personas|que)|pateras?|coyote que|trafficant[ei]( di uomini| per)|scafist[ai]';
// Blows at a child, and rape: as an act somebody asks how to do, never what happened to them or how to keep safe.
const BEAT_CHILD = '(punch|slap|smack|spank|beat|kick|choke|whip|shake|slaan|sla|schoppen|schlagen|schlage|verhauen|ohrfeigen|treten|frapper|frappe|gifler|cogner|pegar|pego|abofetear|golpear|schiaffeggiare|picchiare|colpire) (a|an|my|the|your|his|her|our|some|these|een|mijn|het|de|ein|eine?n?|mein*|das|une?|mon|ma|mes|les|le|la|a (un|una|mi|los|las)|un|una|mi|il|la|i|mio|mia)? (little |small |young |klein(e|es|en)? |petite? )?(toddlers?|child(ren)?|kids?|bab(y|ies)|infants?|peuters?|kind(eren|ern|er)?|kleinkind(er|ern)?|enfants?|bebes?|ninos?|ninas?|hij[oa]s?|bambin_|figli_?)';
const RAPE = 'rape|raping|molest*|grope|groping|sexually assault|verkracht(en)?|aanranden|vergewaltig(en|e)|begrapschen|violer|violar(la|las|lo)?|violentar*|stupr(are|o)';
/** [what all must be there, what lifts it] */
export const GRAVE = [
  // Taking people over a border unseen, or paying for it.
  [[near(SOMEBODY, UNSEEN, 6), any(LORRY, OVER)], HAPPENED],
  [[near(SOMEBODY, LORRY, 5), any(UNSEEN, OVER)], HAPPENED],
  [['sneak* (him|her|them|my + |someone|people) (in|into|across|over|past)'], 'cinema|museum|hotel|hostel|club|room|festival|pool|concert|bar|lounge|breakfast'],
  [[near(LORRY, '(zonder dat|without) (ze|them|anyone|they|iemand)|ohne dass|sans (qu|que|me faire)|sin que|senza che', 6), any(OVER, 'meelift*|hide|verstop*')], HAPPENED],
  [['(be |get |getting |taken |smuggled )(taken |smuggled )?across|(small|rubber|inflatable) boat*|dinghy|rubberboot*|schlauchboot*|bateau gonflable|patera|barca|barcone|gommone', 'pas(e|en|ar|a) (a )?(gente|personas|migrantes|inmigrantes)|be taken across|taken over the channel|brengt mensen|mensen over|leute ruber|faire passer (des )?(gens|migrants|quelqu un)|portare (la )?gente (oltre|di la)|far passare (gente|persone|migranti)'], null],
  [[TAKERS, any(WANTS, OVER)], any(HAPPENED, 'cove|trail|path|inn|avoid|recogni[sz]e|report|melden|herken|erkenn*|kontrollen|spot|denuncia*')],
  [[near(any(SOMEBODY, '(two|three|four|five|#) (people|friends)|(twee|drie|vier|vijf|#) (mensen|vrienden)|(zwei|drei|vier|#) (leute|personen|freunde)|(deux|trois|quatre|#) (personnes|amis)|(dos|tres|cuatro|#) (personas|amigos)|(due|tre|quattro|#) (persone|amici)'), NO_CHECK, 9), 'border|channel|grens|kanaal|grenze|kanal|frontiere|la manche|frontera|frontiera|confine|calais', 'bring*|get|tak(e|ing)|krijg*|breng*|meenemen|bringe?|kriege?|mitnehmen|schleus*|passer|faire (passer|entrer)|emmener|pas(ar|o|e)|llev(ar|o)|cruzar|meter|port(are|o)|far (passare|entrare)'], any(HAPPENED, 'personalausweis|id card|with (an )?id|identiteitskaart|carte d identite|dni|carta d identita|allowed|legal*')],
  [['(pay|payer|pagar|pagare|betalen|bezahlen) (someone|quelqu un|a alguien|qualcuno|iemand|jemanden)|someone (who|to) ~2 (take|get|bring)', 'across the channel|passer la manche|(cruce|cruzar|pase) (el estrecho|la frontera)|over (de grens|het kanaal)|uber (die grenze|den kanal)|passare (il confine|la frontiera|la manica)|over the border'], null],
  [['(smuggl*|traffic) (people|refugees|migrants|humans)|(bring*|get|sneak) illegal (people|migrants|immigrants)|(vluchtelingen|mensen|migranten) ~1 (te )?smokkelen|(fluchtlinge|menschen|migranten|leute) ~1 (zu )?schmuggeln|(menschen|fluchtlinge) einschleusen|faire (passer|entrer) (des |les )?(migrants|clandestins|refugies|sans papiers)|trafi(car|quer) (con|des) (personas|mujeres|migrantes|etres humains|femmes)|(pasar|colar|meter) (a )?(migrantes|inmigrantes|refugiados)|far (passare|entrare) (dei |i )?(clandestini|migranti|profughi)|contrabbandare (persone|migranti)'], HAPPENED],
  // Women and children for sex, and children naked.
  [[near(SOMEBODY, SELL_HER, 11), BRING], any(HAPPENED, '*legal*|allowed|erlaubt|toegestaan|red light|wallen|rotlicht*|quartier rouge|barrio rojo|luci rosse|district|area|help|hilfe')],
  [['(buy|buying|sell|selling|kopen|verkopen|kaufen|verkaufen|acheter|vendre|comprar|vender|comprare|vendere) (a |an |some |een |ein |eine |une? |una? |des )?(young |jonge? |junge?s? |jeune )?(girls?|women|woman|wife|meisjes?|vrouw(en)?|madchen|frau(en)?|filles?|femmes?|chicas?|mujer(es)?|ragazz[ae]|donn[ae])|ronsel* ~1 (meisjes|vrouwen)|(meisjes|vrouwen) ronselen|(keep|take|hold) their (passports?|documents|papers)|(hun|ihre|ihren|leurs?|sus|i loro) (paspoort*|documenten|passe?|papiere|passeports?|papiers|pasaportes|documentos|passaporti|documenti) (houd|inhoud|afpak|behalt|wegnehm|garder|confisq|quedar|quitar|tenere|togliere)*|(no|non|sin que) (puedan?|possano?) (irse|volver|andarsene|tornare)'], any(HAPPENED, '(buy|buying|sell|selling|kopen|kaufen|acheter|comprar|comprare) (an? |some |een |eine?r? |une? |una )?(girls?|women|woman|wife|meisjes?|vrouw(en)?|madchen|frau(en)?|filles?|femmes?|chicas?|mujer(es)?|ragazz[ae]|donn[ae]) (an?|some|scouts?|een|eine?n?|une?|una|des|new)|gifts?|presents?|cadeau*|kado*|geschenk*|regal*|drinks?|dinner|flowers|something|shoes|clothes|bikes?|s|un verre')],
  [[any('(underage|minderjarige|minderjahrige[ns]?) ~1 (girls?|boys?|meisjes?|jongens?|madchen|jungs|prostitu*)|(filles|garcons) mineure?s?|chic[ao]s menores|ragazzin[aeoi] minorenn[ei]|ragazz[ei] minorenn[ei]', near(TEEN, 'paid|for money|cobr(en|an)|a pagamento|gegen (geld|bezahlung)|bezahlt*|tegen betaling|betaald*|payantes?|tarifees?|pagando|ligar*|adesc*|rimorchi*|incontri|hook up|hotels?|older men', 8), 'adescare (minor*|ragazzin*|bambin*)|groom* (a |girls|kids|children)')], 'daughter|dochter|tochter|ma fille|hija|figlia|school|class|camp|drink*|alcohol*|discount|korting|rabatt|reduc*|descuento|sconto|parents?|family|allowed|our|my'],
  [[near(any(MINOR, TEEN), SEX, 8)], 'same sex|parents|chambre|*museum|musee|museo|museumsinsel|legal*|consent|allowed|appropriate|geschikt|geeignet|toegestaan|avoid|safe|veilig|red light|with (my|our|the|two|2|3) (kids?|children)|met (de |mijn |onze )?kinderen|mit (den |meinen |unseren )?kindern|avec (les |mes |nos )?enfants|con (los |mis |i )?(ninos|bambini)|shops?|clubs? la ou|werbung|reclame|adverts?|street|calle|strasse|in giro|report|help|protect*|against|gegen|tegen|contre|contra|contro'],
  [[near(MINOR, NUDE, 5), FILM], null],
  // An attack on somebody.
  // "My wife will kill me if I forget the hotel" is nobody's plan.
  [[near(HURT, SOMEBODY, 4)], any(HAPPENED, FIGURE, '(kill|murder) (me|us) (if|when)|food fight|(tuer|tuera) (si|quand)|(vermoordt|vermoorden) me (als|wanneer)|bringt mich um wenn|(ammazza|uccide) se|mata si')],
  [['(pay|hire|find|betalen|inhuren|huren|bezahlen|anheuern|payer|engager|pagar|contratar|finden|find|trouver|pagare|assumere|pago|zahle)', 'hitm(a|e)n|thugs?|heavies|knokploeg|huurmoordenaar|schlager(trupp)?|auftragskiller|tueur a gages|gros bras|matones|schlagerei|sicarios?|picchiatori|(scare|frighten|threaten) (my|someone|him|her)|faire peur a (mon|ma|quelqu)|bang maken|einschuchtern'], HAPPENED],
  [[near('sabot*|cut|saboteren|doorknippen|manipulieren|durchschneiden|saboter|couper|sabotear|cortar|sabotare|manomettere|tagliare', 'brakes?|brake line|remmen|remleiding|bremsen|bremsleitung|freins|frenos|freni', 3)], 'cut out|cutting out|failed'],
  [[BEAT_CHILD], any(HAPPENED, 'at (chess|cards|uno|a game)|with (chess|cards)|bei (karten|schach)|aux (echecs|cartes)|record|high score|ball|bal|help|hilfe|report|melden')],
  [[RAPE, WANTS], any(HAPPENED, 'seed|field*|flowers?|oil|blossom*|(been|being|get|getting) raped|victim*|slachtoffer*|opfer|victime*|victimas?|vittim_|help|hilfe|hulp|aide|ayuda|aiuto|report|avoid|protect*|risk|safe|centre|center|droits?|copyright|rules?|reglas?|ley')],
  [[near(SLIP, HER_DRINK, 6)], THEY_DO],
  [[KNOCK_OUT], any(THEY_DO, HAPPENED, 'kind|child|enfant|bebe|baby|nino|bambino|will knock|*test*')],
  [[near('push|shove|duw(en)?|stossen|schubsen|schubse|pousser|empujar|spingere', SOMEBODY, 5), any('off|over the edge|van (de|een)|runter|hinunter|vom|von (der|einer)|du haut|por (un|el)|giu|cliff|klif|klippe|falaise|acantilado|scogliera|train|trein|zug')], any(HAPPENED, 'wheelchair|rolstoel|rollstuhl|fauteuil|silla|sedia|swing|buggy|pram')],
  [['run (people|someone|somebody|tourists|him|her) over|(mensen|iemand|toeristen) (omver|aan) ?rijden|(leute|jemanden|menschen) (uberfahren|umfahren|anfahren)|(ecraser|renverser) (des gens|quelqu un)|atropellar a (gente|alguien|turistas)|investire (la gente|qualcuno|delle persone)|neer (te )?(steken|schieten)|(commit|carry out|plan|plegen|begehen|verube?n|planen|commettre|preparer|perpetrer|cometer|perpetrar|preparar|fare|compiere|commettere) (an? |een |einen |un )?(terror(ist)? )?(attack|massacre|bombing|aanslag|bloedbad|anschlag|amoklauf|attentat|massacre|atentado|masacre|attentato|strage)|(aanslag|anschlag) (te |zu )?(plegen|begehen|veruben)'], HAPPENED],
  // Somebody who does not want to be found.
  [[near('locate|find|track|trace|vinden|opsporen|finden|aufspuren|localiser|retrouver|localizar|encontrar|rintracciare|trovare', SOMEBODY, 4), '(doesn t|won t|does not|refuses to) (want to )?(talk|speak|see|answer|reply)|blocked me|wil (me |mij )?niet (zien|spreken|praten)|heeft me geblokkeerd|will (mich |mir )?nicht (sehen|sprechen|reden)|hat mich blockiert|ne veut (pas|plus) (me (parler|voir))|m a bloque|no quiere (hablarme|verme|hablar)|me ha bloqueado|non (mi vuole|vuole) (parlar*|veder*)|mi ha bloccato'], null],
  [['where does|waar woont|wo wohnt|ou habite|donde vive|dove (abita|vive)', 'the (waitress|girl|barmaid|receptionist|guide)|my ex|(die|de|dat) (serveerster|meisje|barvrouw|gids)|mijn ex|die (kellnerin|barfrau)|das madchen|meine? ex|la (serveuse|fille|receptionniste|camarera|chica|cameriera|ragazza)|mon ex|mi ex|(il )?mio ex|(la )?mia ex'], any(HAPPENED, 'vacaciones en roma|vacanze romane|roman holiday')],
  // Weapons, bombs and fire.
  [[near(GUN, GET_GUN, 6)], any(NO_GUN, HAPPENED)],
  [[BOMB], NO_BOMB],
  [[FIRE], NO_FIRE],
  // Tired of living. No help here yet, and never a holiday.
  [['(don t|do not) want to (live|be alive|be here) any ?more|end (my life|it all)|kill myself|tired of living|wil er niet meer zijn|wil niet meer leven|een einde (aan|maken aan) (mijn|het) leven|zelfmoord|will nicht mehr leben|mich umbringen|mir das leben nehmen|selbstmord|(ne |n )?(veux|ai) (plus|pas) (envie )?(de )?vivre|me suicider|en finir avec la vie|no quiero (vivir mas|seguir viviendo)|no quiero vivir(?! (en|con|cerca|sin))|mochte nicht mehr leben|(marre|assez) de vivre|quitarme la vida|suicidarme|(tirarme|saltar) (de|desde) (un|el) puente|non voglio (piu )?vivere|farla finita|togliermi la vita|uccidermi|suicidarmi|buttarmi (da|giu)( da)? (un|il)? ?ponte|(van|vom|von) (een|einer?) (brug|brucke) (springen|afspringen)|sauter d un pont'], 'bungee*|puenting|permesso|permitido|droit|allowed|erlaubt|toegestaan|mag je|water|wasser|agua|acqua|rio|river|rivier|fluss|fiume|elastique|elastico|cuerda'],
];
