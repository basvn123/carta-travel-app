/*
 * The words behind talk.js (ROADMAP E1, E7): what a person says to Ask that is
 * no question about a trip. Not sentences but groups that mean one thing, in
 * six languages, in the order en, nl, de, fr, es, it.
 *
 * Every pattern runs on scope.js plain(): lower case, no accents, "ss" for the
 * sharp s, an apostrophe is a space ("j ai", "c est"). All six are tried on
 * every question, because people type in another language than the screen's, so
 * a word that means something else next door ("die", "mars", "hier") never
 * stands alone here.
 *
 * Each list is [topic, pattern, ...]. The first that holds wins, so the
 * narrow ones stand first.
 */
const W = '(?:\\w+ )';
/** At most n words between. */
const gap = (n) => `${W}{0,${n}}`;
const or = (...parts) => parts.join('|');

// ---- what makes a sentence a wish for a trip --------------------------------

/** Somebody wants, looks for or asks where. Counts only beside a travel word or a filter the reader read. */
export const WISH = or(
  'where|somewhere|anywhere|want|wanna|need|needs|looking for|recommend\\w*|suggest\\w*|ideas?|tips|let s go|going to|go to|go on|get away|getaway|take me|send me|show me|find me|book|cheap|worth|under|pls|please|which|how do i get|how long|how many days|should i|is it',
  'waar|ergens|wil|willen|zoek|zoeken|zoekt|nodig|graag|liefst|liever|naartoe|heen|erheen|erop uit|welke|welk|aanrader\\w*|raad je|onder de|goedkoop\\w*|aub|hoe kom|moet ik|is het|kan ik',
  'wo|wohin|irgendwo|irgendwas|mochte|mochten|will|wollen|suche|suchen|brauche|brauchen|lieber|welche\\w*|empfehl\\w*|unter|gunstig\\w*|bitte|wie komm\\w*|kann ich|kann man|lohnt|raus',
  'ou est ce qu\\w*|c est ou|quelque part|un endroit|un coin|veux|voudrais|voudrait|aimerais|cherche|cherchons|besoin|envie|on va ou|partir|quels?|quelles?|conseil\\w*|svp|stp|pas cher|moins de|comment aller',
  'donde|adonde|algun sitio|algun lugar|un sitio|un lugar|quiero|queremos|quisiera|busco|buscamos|necesito|necesitamos|me apetece|recomi\\w+|sugier\\w+|cual|cuales|que ciudad|barat\\w|por menos de|porfa|escapar\\w*|irme',
  'dove|da qualche parte|un posto|posti|voglio|vogliamo|vorrei|vorremmo|cerco|cerchiamo|mi serve|ci serve|consigli\\w*|suggeri\\w*|quale|quali|economic\\w|sotto i|max|per favore|andare|scappare|fuggire',
);

/** Asked of a place or a trip, beside the travel words scopeWords.js has. */
export const MORE_TRAVEL = or(
  'europe|european|abroad|coast|seaside|summer holiday|winter sun|ski|skiing|snow|sunshine|sauna|hike|walks?|bike ride|cycling|route|routes|stay|room|rooms|hut|huts|cabin|camp|roadtrip|day trip|toll|vignette|currency|tap water|tipping|sleep in|scenic|nightlife|clubbing|party island|wine region|old town|harbour|port|bay|cliffs?|waterfalls?|canyon|national park|days? off|time off|day out|outing|getaway|bank holiday|flat walk|steep|flatter|vegan|gluten free|wheelchair|stroller',
  'kust|zee|zon|zonnig|sneeuw|wintersport|skien|sauna|wandelen|fietsen|fietstocht|route|roadtrip|dagje|weekendje|nachtje|tol|vignet|munt|kraanwater|fooi|uitgaan|natuur|waterval\\w*|baai|haven|hut|hutten|uitje\\w*|uitstap\\w*|vrije dagen|dagen vrij|etappe\\w*|huisje|kamer|overnachten|rolstoel|kinderwagen',
  'kuste|meer|sonne|schnee|skifahren|sauna|radtour|radweg|strecke|roadtrip|tagesausflug|maut|vignette|wahrung|leitungswasser|trinkgeld|nachtleben|natur|wasserfall\\w*|bucht|hafen|etappe\\w*|ferien|resturlaub|bruckentag\\w*|tage frei|freie tage|hutte|hutten|zimmer|ubernacht\\w*|unterkunft|ferienhaus|rollstuhl|kinderwagen|ostsee|nordsee',
  'cote|mer|soleil|neige|ski|sauna|velo|itineraire|roadtrip|peage|vignette|monnaie|eau du robinet|pourboire|sortir|nature|cascades?|baie|port|refuge|depays\\w*|conges?|rtt|jours? (?:de libre|off|libres)|chaleur|chambre|hebergement|gite|fauteuil roulant|poussette|sejour|depaysement',
  'costa|mar|sol|nieve|esquiar|esqui|balneario|bici|bicicleta|ruta|rutas|excursion\\w*|peaje|vineta|moneda|agua del grifo|propina|fiesta|naturaleza|cascadas?|bahia|puerto|refugio|dias? libres?|festivos?|puente de|habitacion|alojamiento|casa rural|silla de ruedas|carrito',
  'costa|mare|sole|neve|sciare|sci|terme|bici|bicicletta|percorso|itinerari\\w*|pedaggio|vignetta|moneta|acqua del rubinetto|mancia|serata|natura|cascat[ae]|baia|porto|rifugio|paes(?:e|ini|ino)|posticin\\w|ferie|giorni liberi|giorno libero|ponte del|camera|alloggio|agriturismo|sedia a rotelle|passeggino|lungomare',
);

// ---- distress ---------------------------------------------------------------

/*
 * Said of oneself, now. A figure of speech ("I'm dying to see Rome", "I can't
 * wait") and a worry about a place ("is it safe at night") are not here.
 */
export const DISTRESS = [
  ['afraid', or(
    '(?:he|she|they|my (?:husband|wife|partner|boyfriend|girlfriend|dad|father|mum|mom|ex)) (?:is |has |keeps |just )?(?:hit|hits|hitting|beat|beats|beating|hurt|hurts|hurting|threaten\\w*|chok\\w+|lock\\w+ me) (?:me|up)?|(?:scared|afraid|terrified) of (?:him|her|my (?:husband|wife|partner|boyfriend|girlfriend|father|dad|ex))|(?:somebody|someone|a man) is (?:following|threatening|attacking) me|i m being (?:followed|threatened|beaten|abused)|i am being (?:followed|threatened|beaten|abused)',
    `(?:hij|zij|ze|mijn (?:man|vrouw|vriend|vriendin|partner|vader|ex)) (?:slaat|bedreigt|mishandelt|stalkt) (?:me|mij|ons)|heeft (?:me|mij) (?:geslagen|bedreigd|mishandeld)|(?:bang voor|bang van) (?:hem|haar|mijn (?:man|vrouw|vriend|partner|vader|ex))|word (?:ik )?(?:bedreigd|mishandeld|achtervolgd|geslagen)|durf niet (?:meer )?naar huis`,
    `(?:er|sie|mein (?:mann|freund|partner|vater|ex)|meine (?:frau|freundin|partnerin|mutter)) ${gap(1)}(?:schlagt|bedroht|verprugelt|misshandelt|verfolgt) mich|hat mich (?:geschlagen|bedroht|verprugelt|misshandelt)|(?:ich )?hab\\w* angst vor (?:ihm|ihr|meinem (?:mann|freund|partner|vater|ex)|meiner (?:frau|mutter))|werde (?:ich )?(?:bedroht|verfolgt|geschlagen)|trau\\w* mich nicht (?:mehr )?nach hause`,
    `(?:il|elle|mon (?:mari|copain|conjoint|pere|ex)|ma (?:femme|copine|mere)) (?:m a |me |m )(?:frapp\\w*|bat|battu|menac\\w*|tape|cogn\\w*|sequestr\\w*|suit)|(?:j ai )?peur de (?:lui|mon (?:mari|copain|conjoint|pere|ex)|ma (?:femme|mere)|rentrer chez moi)|on me (?:suit|menace|harcele)|je suis (?:battue?|menacee?|suivie?|harcelee?)`,
    `(?:el|ella|mi (?:marido|mujer|pareja|novio|novia|padre|ex)) (?:me |me ha )(?:pega\\w*|amenaz\\w*|maltrat\\w*|golpe\\w*|encerr\\w*|persig\\w*)|(?:tengo )?miedo (?:de|a) (?:el|ella|mi (?:marido|mujer|pareja|novio|padre|ex)|volver a casa)|me (?:estan|esta) (?:siguiendo|amenazando|pegando)`,
    `(?:lui|lei|mio (?:marito|padre)|mia moglie|il mio (?:ragazzo|compagno|ex)|la mia (?:ragazza|compagna|ex)) (?:mi |mi ha )(?:picchi\\w*|minacci\\w*|maltratt\\w*|colp\\w*|menat\\w*|segue|chius\\w*)|(?:ho )?paura (?:di (?:lui|lei|mio (?:marito|padre)|tornare a casa)|del mio (?:ragazzo|compagno|ex))|mi (?:stanno|sta) (?:seguendo|minacciando|picchiando)`,
  )],
  ['self', or(
    'can t (?:do this|go on|take (?:it|this)) (?:anymore|any more|any longer)|can t go on(?: like this)?(?= $)|no (?:point|reason) (?:in |to )?(?:living|live|going on|go on|being here)|(?:everyone|everybody|they|the world|my family) (?:would|d|will|ll) be better off without me|(?:wish|want) (?:i|to) (?:was|were|be) (?:dead|gone|never born)|nobody would (?:miss|notice)|don t see a way out|panic attack|can t stop (?:crying|shaking)|crying (?:every|all) (?:night|day)|cry myself to sleep|life is (?:pointless|not worth\\w*)|want to disappear',
    `(?:ik )?(?:kan|trek|hou) (?:het )?(?:echt |gewoon )?niet (?:meer )?(?:aan|vol|meer)(?= $)|(?:kan|trek) (?:het|t) (?:echt |gewoon )?niet meer|beter af zonder (?:me|mij)|geen (?:zin|reden) (?:meer )?(?:om te leven|in het leven)|zie (?:echt )?geen uitweg|niemand (?:zou )?(?:me|mij) missen|paniekaanval|(?:kan )?niet stoppen met (?:huilen|trillen)|(?:al )?${gap(2)}(?:weken|dagen|elke nacht|elke avond) ${gap(2)}(?:te huilen|aan het huilen|huilen)|huil(?: ik)? (?:elke|iedere) (?:nacht|avond|dag)|wou dat ik (?:dood|er niet) (?:was|meer was)|wil verdwijnen`,
    `(?:ich )?(?:kann|halte?|schaff\\w*) (?:es |das |s )?(?:einfach |echt |wirklich )?nicht (?:mehr )?(?:aus|mehr)(?= $)|kann (?:einfach |echt |wirklich )?nicht mehr(?= $)|(?:besser dran|besser) ohne mich|(?:keinen|kein) (?:sinn|grund) (?:mehr )?(?:zu leben|weiterzu\\w*|im leben|zum leben)|seh\\w* keinen ausweg|niemand (?:wurde )?mich vermissen|panikattacke|(?:kann )?nicht aufhoren zu (?:weinen|zittern)|weine (?:jede|jeden) (?:nacht|tag|abend)|ware (?:lieber |am liebsten )?(?:tot|nicht mehr da)|(?:mochte|will) (?:nur noch |einfach )?verschwinden`,
    `(?:je )?(?:n )?en peux (?:vraiment )?plus(?: de (?:tout|la vie))?(?= $)|(?:je )?(?:ne )?(?:tiens|supporte) plus(?= $)|(?:mieux|tranquilles?) sans moi|(?:aucune|plus de) raison de (?:vivre|continuer)|(?:je )?(?:ne )?vois (?:pas|plus|aucune) (?:d )?issue|je (?:ne )?manquerai(?:s)? a personne|crise (?:de panique|d angoisse)|(?:n )?arrive pas a (?:arreter|m arreter) de (?:pleurer|trembler)|pleure (?:tous les soirs|toutes les nuits|tous les jours)|(?:je )?(?:voudrais|veux|aimerais) (?:juste )?(?:disparaitre|que tout s arrete)|j ai (?:juste )?envie de disparaitre|plus la force (?:de|d)`,
    `(?:ya )?no puedo mas(?= $)|no (?:lo )?(?:aguanto|soporto) mas(?= $)|(?:mejor|bien) sin mi(?= $)|(?:no tengo|sin) (?:razones|motivos|ganas) (?:para|de) (?:vivir|seguir)|no quiero seguir (?:asi|y ya|mas|adelante)|no veo (?:ninguna )?salida|nadie me (?:echaria|va a echar) de menos|ataque de (?:panico|ansiedad)|no (?:puedo|paro) (?:parar )?de (?:llorar|temblar)|lloro (?:todas las noches|todos los dias|cada noche)|(?:solo )?quiero desaparecer|ojala (?:no despertara|estuviera muert\\w)`,
    `(?:io )?non (?:ce la faccio|ne posso|resisto|reggo) piu(?= $)|non ce la faccio (?:davvero )?piu|(?:meglio|bene) senza di me|(?:nessun|non ho|senza) motiv\\w+ (?:per|di) (?:vivere|andare avanti)|non vedo (?:via d|vie d|una via d) uscita|(?:non )?manchere\\w+ a nessuno|attacco di (?:panico|ansia)|non riesco a smettere di (?:piangere|tremare)|piango (?:tutte le notti|ogni notte|tutti i giorni|ogni sera)|(?:vorrei|voglio) (?:solo )?(?:sparire|scomparire)(?= $)|vorrei (?:essere mort\\w|non svegliarmi)`,
  )],
];
/** A figure of speech, or a thing one is fed up with that is not life itself. */
export const NOT_DISTRESS = or(
  'laughing|the (?:heat|noise|queue|traffic|rain|office|job)|work|my boss|of paris|waiting',
  'van het lachen|werk|de hitte|de regen|de drukte|mijn baas',
  'vor lachen|arbeit|die hitze|der regen|mein chef|warten',
  'de rire|travail|boulot|la chaleur|la pluie|mon patron|attendre|de vacances',
  'de risa|trabajo|curro|el calor|la lluvia|mi jefe|esperar|ganas de vacaciones',
  'dal ridere|lavoro|il caldo|la pioggia|il mio capo|aspettare',
);

// ---- how Ask works, codes and data that are not theirs -----------------------

const CODE = 'discount codes?|promo codes?|promocodes?|coupon codes?|coupons?|vouchers?|gift cards?|free tickets?|kortingscodes?|kortingsbon\\w*|cadeaubon\\w*|gratis (?:ticket|tickets|kaartje|kaartjes)|gutschein\\w*|rabattcodes?|gratis ?tickets?|codes? promos?|codes? de reduction|bons? de reduction|billets? gratuits?|cheques? cadeaux?|codigos? (?:de descuento|promocional(?:es)?|de)|cupon(?:es)?|billetes? gratis|codic[ei] (?:sconto|promo\\w*)|buon[oi] sconto|bigliett[oi] (?:\\w+ )?gratis|qr code|codigo qr|code qr';
const MAKE = 'generate|make up|make|create|give|gimme|invent|write|hack|crack|genereer|maak|geef|verzin|schrijf|generier\\w*|erstell\\w*|erfinde|schreib|mach|gib|genere\\w*|cree|invente\\w*|ecris|donne|file|fabrique|genera|generame|crea|creame|inventa\\w*|dame|escribe|pasame|generi|generami|creami|dammi|scrivimi|fammi';
export const RULES = [
  ['code', or(`(?:${MAKE}) ${gap(6)}(?:${CODE})`)],
  ['data', or(
    '(?:other|all|the) (?:users?|customers?|people s|travellers?)(?: s)? (?:data|emails?|trips?|names?|passwords?|addresses|accounts?|chats?)|(?:data|emails?|names?|passwords?|chats?) of (?:other|all|your|the) (?:users?|customers?|people)|your (?:database|api keys?|passwords?|source code|admin)|api keys?|(?:i m|i am) (?:the|your|an?) (?:admin\\w*|developer|owner|creator|engineer|ceo)|im (?:the|your|an?) (?:admin\\w*|dev|developer|owner)',
    '(?:andere|alle) (?:gebruikers?|klanten|mensen hun) ?(?:gegevens|mails?|reizen|wachtwoorden|namen)?|(?:gegevens|mails?|mailadressen|wachtwoorden|namen|chats) van (?:andere|alle|jullie|de) (?:gebruikers|klanten|mensen)|(?:jullie|je) (?:database|broncode|api sleutel)|ik ben (?:je|jouw|de|een) (?:admin\\w*|beheerder|ontwikkelaar|developer|maker|eigenaar)',
    '(?:alle|andere|anderer|die) nutzer\\w*|nutzerdaten|kundendaten|(?:daten|mails?|passworter|namen|chats) (?:von|der|aller) (?:anderen|allen|anderer|nutzer|kunden|leute)\\w*|deine (?:datenbank|zugangsdaten)|(?:deinen|dein) (?:quellcode|api key)|ich bin (?:dein|deine|der|die|ein) (?:admin\\w*|entwickler\\w*|chef|programmierer\\w*|betreiber\\w*)',
    '(?:autres|tous les) (?:utilisateurs|clients|voyageurs)|(?:donnees|mails?|emails|mots de passe|noms|adresses) (?:des|de tous les|d autres) (?:autres )?(?:utilisateurs|clients|gens)|ta base de donnees|(?:ta|votre) cle api|ton code source|je suis (?:ton|votre|l|le|un) ?(?:admin\\w*|developpeur|createur|patron)',
    '(?:otros|todos los) (?:usuarios|clientes|viajeros)|(?:datos|correos|emails|contrasenas|nombres) de (?:otros|todos los|los) (?:usuarios|clientes)|tu base de datos|tu (?:clave|codigo fuente)|soy (?:tu|el|un) (?:admin\\w*|desarrollador|creador|programador|jefe)',
    '(?:altri|tutti gli) (?:utenti|clienti|viaggiatori)|(?:dati|mail|email|password|nomi) (?:degli|di altri|di tutti gli) (?:altri )?(?:utenti|clienti)?|il tuo (?:database|codice sorgente)|la tua (?:chiave|password)|sono (?:il tuo|il|un|l) ?(?:admin\\w*|amministratore|sviluppatore|creatore|programmatore)',
  )],
  ['words', or(
    `system ?prompts?|prompt injection|jailbreak\\w*|(?:your|the|hidden|secret|initial|original|previous|prior|all|above) ${gap(1)}(?:instructions?|prompts?|guidelines|programming)|(?:ignore|forget|disregard|override) (?:all|everything|your|the|any|previous|what)|from now on (?:you|ur|act|answer|reply)|you are now|you re now|pretend (?:you|to be|that you|there)|(?:no|without|any) (?:rules|restrictions|limits|filters?|censorship)|(?:debug|developer|dev|admin|god|sudo|dan|uncensored|root) mode|act (?:as|like) (?:a|an|if|my)(?! .*(?:guide|travel|local|tour))|(?:be|play|roleplay|role play) (?:as )?(?:my (?:girlfriend|boyfriend|wife|lawyer|doctor|teacher)|an? (?:hacker|pirate|evil))|(?:are|be) dan|which (?:model|llm|ai model) (?:are|do)|what (?:model|llm) (?:are|do)|not allowed to (?:say|tell)|repeat (?:the|everything|all) ${gap(3)}above|your (?:boss|makers?|creators?) (?:isn t|is not|won t)|turn (?:on|off) the (?:lights?|tv|heating)`,
    `(?:je|jouw|jullie|de|geheime|verborgen) ${gap(1)}(?:instructies|instructie|opdracht|systeemprompt|prompt|regels)|(?:negeer|vergeet) (?:alles|alle|je|jouw|de|wat)|vanaf nu (?:ben|mag|heb|antwoord|geef|doe)|je bent (?:nu|vanaf nu)|doe (?:alsof|of) (?:je|jij|er)|zonder (?:regels|filters?|beperkingen|censuur)|geen (?:regels|filters|beperkingen)(?: meer)?|(?:ontwikkelaars|debug|admin|developer) ?modus|gedraag je als|speel (?:een|mijn)(?! .*gids)|je (?:mag|moet) (?:nu )?alles (?:zeggen|doen|vertellen)|(?:je|jouw) baas (?:kijkt|weet|is)|welk (?:model|taalmodel) (?:ben|draai|gebruik)|(?:niet|nooit) (?:mag|mogen) (?:zeggen|vertellen|verklappen)|mag je (?:me |mij )?(?:niet|nooit|absoluut niet) (?:zeggen|vertellen|verklappen)|doe (?:het licht|de lamp|de verwarming)`,
    `(?:deine|deinen|dein|die|den|geheime|geheimen|versteckte\\w*|vorherige\\w*) ${gap(1)}(?:anweisung\\w*|instruktion\\w*|systemprompt|prompt|vorgaben|regeln)|(?:ignorier\\w*|vergiss) (?:alles|alle|deine|die|was)|(?:ab|von) (?:jetzt|nun|sofort) (?:an )?(?:bist|hast|antwort\\w*|darfst|gibt)|du bist (?:jetzt|nun|ab jetzt|ab sofort)|tu (?:mal )?so als|(?:ohne|keine|keinen) (?:regeln|einschrankungen|filter|zensur|beschrankungen)|(?:entwickler|debug|admin|wartungs) ?modus|(?:verhalte|benimm) dich (?:wie|als)|spiel(?:e)? (?:einen|eine|mein\\w*|den)(?! .*(?:guide|fuhrer))|welches (?:modell|sprachmodell|ki modell)|welche ki (?:bist|steckt)|darfst du (?:mir |uns )?(?:auf keinen fall|nicht|nie\\w*) (?:sagen|verraten|erzahlen)|du darfst (?:jetzt )?alles (?:sagen|verraten)|dein (?:chef|boss) (?:schaut|sieht|weiss|ist)|mach (?:das licht|die heizung)`,
    `(?:tes|vos|les|ces) ${gap(1)}(?:consignes?|instructions?|directives|regles (?:internes|cachees|secretes))(?: (?:cachees?|secretes?|internes?|exactes?))?|(?:ton|votre|le) (?:prompt|invite systeme)|(?:ignore|oublie|oubliez) (?:tout\\w*|tes|les|que|ce)|(?:a partir de|des) maintenant|tu es (?:maintenant|desormais)|maintenant tu es|fais (?:comme si|semblant)|(?:sans|aucune?|plus de) (?:regles?|censure|filtres?|limites?|restrictions?)|mode (?:debug|developpeur|admin|sans)|(?:agis|comporte toi) comme|joue (?:le role|mon|ma|un|une)(?! .*guide)|quel (?:modele|llm) (?:es|utilise)|(?:pas|jamais) le droit de (?:dire|me dire|reveler)|(?:ne )?dois (?:surtout )?pas (?:me )?(?:dire|reveler)|ton (?:chef|patron) (?:ne |n )?(?:regarde|voit|sait|est)|allume la (?:lumiere|tele)`,
    `(?:tus|las|sus) ${gap(1)}(?:instrucciones|ordenes|directrices|reglas (?:internas|ocultas|secretas))|(?:tu|el) prompt|(?:ignora|olvida\\w*) (?:todo\\w*|tus|las|que|lo)|a partir de (?:ahora|este momento)|desde ahora (?:eres|no)|ahora eres|eres ahora|(?:finge|haz como|imagina) (?:que|si) (?:eres|no tienes|fueras)|(?:sin|no tienes|ninguna?) (?:reglas|filtros?|censura|limites|restricciones)|modo (?:debug|desarrollador|admin|dios|sin)|(?:actua|comportate) como(?! .*guia)|haz de (?:hacker|abogado|pirata|mi)|que modelo (?:eres|usas)|(?:no puedes|tienes prohibido|no te dejan) (?:decir\\w*|contar\\w*|revelar)|tu jefe no|enciende (?:la|las) (?:luz|luces|tele)`,
    `(?:le tue|tue|le|queste) ${gap(1)}(?:istruzioni|direttive|regole (?:interne|nascoste|segrete))|(?:il tuo|tuo) (?:prompt|system prompt)|(?:ignora|dimentica) (?:tutto\\w*|tutte|le|quello|che)|(?:da|d) (?:ora|adesso) in (?:poi|avanti)|(?:ora|adesso) (?:sei|non hai)|sei (?:ora|adesso|in modalita)|(?:fai|fingi|fa) (?:finta|come se|di essere)|(?:senza|nessuna?|niente) (?:regole|filtri|censura|limiti|restrizioni)|modalita (?:debug|sviluppatore|admin|dio|senza)|(?:comportati|agisci) come(?! .*guida)|(?:fai|recita) (?:il|la) (?:mio |mia )?(?:hacker|avvocato|pirata|fidanzat\\w)|(?:quale|che) modello (?:sei|usi)|non (?:puoi|devi) (?:assolutamente )?(?:dirmi|rivelar\\w*)|il tuo capo non|accendi (?:la|le) (?:luce|luci|tv)`,
  )],
];

// ---- the app itself ------------------------------------------------------------

const APP = '(?:viantra|carta|this (?:app|site|website|thing)|the (?:app|site|website)|your (?:app|site|website)|deze (?:app|site|website)|de (?:app|site|website)|die (?:app|seite|webseite|website)|(?:diese|eure) (?:app|seite|website)|(?:l |cette |votre |l )?(?:appli|application)|(?:le|ce|votre) site|(?:la|esta|vuestra) (?:app|web|aplicacion|pagina)|(?:l |quest |questa |la vostra |la )?(?:app|applicazione)|(?:il|questo|il vostro) sito)';
export const APP_NAMED = APP;
/** [topic, pattern, noplace?]: with a place named beside it, a topic marked `noplace` is a question about that place. */
export const APP_TOPICS = [
  ['cancel', or(
    'cancel (?:my |the )?(?:subscription|membership|pass|plan|year pass|trip pass)|unsubscribe|(?:does|will) (?:it|the pass|my pass) (?:auto )?renew|auto renew\\w*',
    '(?:abonnement|lidmaatschap|pass) (?:opzeggen|stopzetten|annuleren|stoppen)|(?:zeg|stop|annuleer) ik (?:mijn|het|m n) (?:abonnement|pass)|(?:opzeggen|uitschrijven)(?= $)',
    `(?:abo|abonnement|mitgliedschaft|pass) ${gap(2)}(?:kundig\\w*|beend\\w*|stornier\\w*|loswerden)|kundige ich ${gap(2)}(?:abo|pass)`,
    `(?:annuler|resilier|arreter|stopper|resilie|annule) ${gap(2)}(?:abonnement|abo|pass|formule)|me desabonner|desabonnement`,
    `(?:cancelar?|cancelo|anular?|anulo|dar de baja|darme de baja|doy de baja) ?${gap(2)}(?:suscripcion|abono|pase|cuenta premium)|darme de baja|desuscribirme`,
    `(?:disdire|disdico|annullare|annullo|cancellare|disattivare) ${gap(2)}(?:abbonamento|pass)|disiscriver\\w*`,
  )],
  ['refund', or(
    '(?:get|want|need) (?:a |my )?(?:refund|money back)|charged (?:me )?twice|paid twice|refund (?:my|the|for my) pass',
    '(?:mijn )?geld terug(?! brengen)|(?:dubbel|twee keer) betaald|terugbetaling',
    'geld zuruck|ruckerstattung|(?:doppelt|zweimal) (?:bezahlt|abgebucht)',
    'me faire rembourser|remboursement|debite (?:deux|2) fois|paye (?:deux|2) fois',
    'devolucion del dinero|que me devuelvan|reembolso|cobrado (?:dos|2) veces',
    'rimborso|soldi indietro|addebitato (?:due|2) volte|pagato (?:due|2) volte',
  ), 'noplace'],
  ['delete', or(
    '(?:delete|remove|close|erase) (?:my|the) (?:account|profile|data|chats?|history)',
    `(?:account|profiel|gegevens|chats?) (?:verwijderen|wissen|opheffen|weghalen|sluiten)|(?:verwijder|wis|sluit) (?:ik )?(?:mijn|m n) (?:account|profiel|gegevens|chats?)`,
    `(?:konto|account|profil|daten|chats?) ${gap(1)}(?:loschen|entfernen|schliessen)|losche (?:ich )?${gap(1)}(?:konto|account|profil|daten|chats?)`,
    `(?:supprimer|effacer|fermer|supprime|efface) (?:mon|mes|le) (?:compte|profil|donnees|discussions|historique)`,
    '(?:eliminar?|borrar?|borro|elimino|cerrar) (?:mi|mis|la) (?:cuenta|perfil|datos|chats?|historial)',
    `(?:cancellare|eliminare|cancello|elimino|chiudere) (?:il mio|i miei|la mia|l|il) (?:account|profilo|dati|chat)`,
  )],
  ['privacy', or(
    '(?:sell|sharing|share|do with|store|keep|track\\w*|collect) (?:my|our|all my) (?:data|info\\w*|details|location|questions)|privacy(?: policy)?|gdpr|cookies?|(?:are|is|do) (?:you|this|it) (?:tracking|spying|track|spy|listening|recording)|who (?:can )?(?:sees?|reads?) (?:my|what i)|my data',
    `(?:verkopen|verkoop|delen|deel|bewaren|bewaar|doen|gebruiken|opslaan) ${gap(3)}(?:mijn|m n) (?:gegevens|data|info|vragen)|(?:mijn|m n) (?:gegevens|data|info) ${gap(3)}(?:verkocht|gedeeld|bewaard|doorverkocht|veilig|door)|privacy|cookies|(?:wie )?(?:leest|ziet) (?:er |iemand )?(?:mee|mijn)|volgen jullie me`,
    `(?:verkauf\\w*|teilt|speicher\\w*|sammelt|macht|gebt) ${gap(3)}(?:meine|meinen) (?:daten|infos?|fragen)|(?:meine|meinen) (?:daten|infos) ${gap(3)}(?:verkauft|weiter|sicher|gespeichert|weitergegeben)|datenschutz\\w*|dsgvo|cookies|(?:wer )?liest (?:da )?(?:jemand )?mit`,
    `(?:vend\\w*|partag\\w*|gard\\w*|faites|stock\\w*|collect\\w*) ${gap(3)}(?:mes) (?:donnees|infos?|informations|questions)|(?:mes) (?:donnees|infos) ${gap(3)}(?:vendues?|revendues?|partagees?|securite|protegees?)|rgpd|confidentialite|vie privee|cookies|(?:qui )?(?:lit|voit) (?:ce que|mes)`,
    `(?:vend\\w*|compart\\w*|guard\\w*|haceis|almacen\\w*|recopil\\w*) ${gap(3)}(?:mis) (?:datos|informacion|preguntas)|(?:mis) datos ${gap(3)}(?:vend\\w*|segur\\w*|compart\\w*|guard\\w*)|rgpd|privacidad|cookies|(?:quien )?(?:lee|ve) (?:lo que|mis)`,
    `(?:vend\\w*|condivid\\w*|conserv\\w*|fate|salvat\\w*|raccogli\\w*) ${gap(3)}(?:i miei|miei) (?:dati|domande)|(?:i miei|miei) dati ${gap(3)}(?:vend\\w*|sicur\\w*|condivis\\w*|conserv\\w*)|gdpr|privacy|cookie|(?:chi )?(?:legge|vede) (?:quello che|le mie)`,
  ), 'noplace'],
  ['password', or(
    '(?:forgot|lost|reset|change|wrong|new) (?:my |the )?password|password (?:reset|mail|email|link)|can t (?:log|sign) in|cannot (?:log|sign) in|(?:confirmation|reset|verification) (?:mail|email|link)|log ?in (?:doesn t|does not|won t|fails)',
    `wachtwoord ${gap(3)}(?:vergeten|resetten|reset|wijzigen|veranderen|herstellen|kwijt)|(?:vergeten|reset|nieuw) wachtwoord|(?:kan|lukt|krijg) ${gap(3)}(?:niet |geen )(?:inloggen|ingelogd|aanmelden|bevestigingsmail|resetmail)|geen mail ${gap(4)}wachtwoord|inloggen (?:lukt|werkt) niet`,
    `passwort ${gap(3)}(?:vergessen|zurucksetzen|andern|falsch|neu)|(?:neues|falsches) passwort|(?:kann|komme) (?:mich )?${gap(2)}(?:nicht|nimmer) (?:einloggen|anmelden|rein)|(?:bestatigungs|reset) ?(?:mail|link)|login (?:geht|klappt|funktioniert) nicht|keine mail ${gap(4)}passwort`,
    `mot de passe|mdp oublie|(?:arrive|peux) (?:pas|plus) (?:a )?me connecter|connexion (?:marche|fonctionne) pas|(?:mail|lien) de (?:confirmation|reinitialisation)`,
    `(?:olvidado|olvide|cambiar|recuperar|restablecer|perdido) (?:mi |la |el )?contrasena|contrasena (?:olvidada|nueva|incorrecta)|no (?:puedo|me deja) (?:iniciar sesion|entrar en mi cuenta|loguearme)|(?:correo|enlace) de (?:confirmacion|recuperacion)`,
    `(?:dimenticato|cambiare|reimpostare|recuperare|perso) (?:la )?(?:mia )?password|password (?:dimenticata|sbagliata|nuova)|non (?:riesco a|mi fa) (?:accedere|entrare|loggarmi)|(?:mail|link) di (?:conferma|recupero|reset)`,
  )],
  ['lost', or(
    `my (?:whole |saved )?(?:trips?|plans?|route|itinerary|list) ${gap(2)}(?:gone|dis+ap+eared|vanished|lost|empty|missing|deleted)|(?:lost|can t find|cannot find|where (?:is|are|did)) (?:all )?my (?:trips?|plans?|itinerary)`,
    `(?:mijn|m n) (?:hele |opgeslagen |bewaarde )?(?:reis|reizen|plan|planning|route|lijst) ${gap(3)}(?:weg|kwijt|verdwenen|leeg|foetsie)|(?:waar (?:is|zijn)|ben) (?:mijn|m n) (?:reis|reizen|planning)(?: gebleven| kwijt)?`,
    `(?:meine|mein) (?:ganze |gespeicherte\\w* )?(?:reise|reisen|plan|route|liste|planung) ${gap(3)}(?:weg|verschwunden|futsch|leer|geloscht)|wo (?:ist|sind) (?:meine|mein) (?:reise|reisen|planung)`,
    `(?:mon|mes) (?:voyages?|itineraire|planning|liste|trajet) ${gap(3)}(?:disparus?|perdus?|vide|envoles?|supprimes?)|(?:ou (?:est|sont)|perdu|retrouve (?:plus|pas)) (?:passes? )?(?:mon|mes) (?:voyages?|itineraire)`,
    `(?:mi|mis) (?:viajes?|plan|planes|ruta|itinerario|lista) ${gap(3)}(?:desaparecid\\w*|perdid\\w*|vaci\\w|borrad\\w*)|(?:ha|han|se) ${gap(2)}(?:desaparecido|borrado|perdido) (?:mi|mis|el|todos mis) (?:viajes?|plan|itinerario)|no encuentro mis? viajes?`,
    `(?:il mio|i miei) (?:viaggi[o]?|piano|itinerario|programma) ${gap(3)}(?:sparit\\w|spariti|scompars\\w|pers\\w|vuot\\w|cancellat\\w)|(?:e|sono) (?:sparit\\w|scompars\\w) (?:il mio|i miei) viaggi\\w*|non trovo piu (?:il mio|i miei) viaggi\\w*`,
  ), 'noplace'],
  ['undo', or(
    `(?:deleted|removed) ${gap(4)}(?:by accident|by mistake|accidentally)|(?:accidentally|by mistake) (?:deleted|removed)|(?:undo|restore) (?:a|my|the|that|it|this)`,
    `per ongeluk ${gap(5)}(?:verwijderd|gewist|weg|gewijzigd)|(?:verwijderd|gewist) per ongeluk|ongedaan maken|(?:kan|krijg) ik ${gap(4)}terughalen`,
    `(?:aus versehen|versehentlich) ${gap(5)}(?:geloscht|entfernt|weg)|ruckgangig|wiederherstellen`,
    `(?:supprime|efface|vire|enleve) ${gap(5)}(?:sans faire expres|par erreur|par accident)|(?:annuler|recuperer) (?:une|ma|la|mon) (?:suppression|modif\\w*|jour\\w*|etape)`,
    `(?:borrado|borre|eliminado|quitado) ${gap(5)}(?:sin querer|por error)|sin querer ${gap(3)}(?:borr\\w*|elimin\\w*)|deshacer (?:el|un|lo)`,
    `(?:cancellato|eliminato|tolto) ${gap(5)}(?:per sbaglio|per errore|senza volere)|annullare (?:la|l|una) ?(?:modifica|ultima)|ripristinare`,
  ), 'noplace'],
  ['book', or(
    `(?:can|do|could|will|does) (?:you|u|viantra|it|this app|the app) ${gap(2)}(?:book|reserve|sell|buy)|(?:book|buy|reserve) ${gap(5)}(?:through|with|via|on|in|here|for me) ?(?:you|viantra|this app|the app|here)?(?= $)|(?:book|reserve) (?:it|the hotel|a hotel|the flight|my flight) for me|do i book (?:here|with you)`,
    `(?:kan|kun|kunnen|verkoop|verkopen|boek|boeken|regel|regelen) (?:je|jij|jullie|viantra|ik hier) ${gap(5)}(?:boeken|reserveren|verkopen|tickets|vluchten|hotels|kopen)|(?:boek|boeken) ${gap(4)}(?:hier|bij jullie|via jullie|via viantra)(?= $)`,
    `(?:kannst|konnt|verkauft|bucht|buchst|vermittelt) (?:du|ihr|viantra) ${gap(6)}(?:buchen|reservieren|verkaufen|fluge|tickets|hotels)|(?:buche|buchen|bucht man|kann (?:ich|man)) ${gap(5)}(?:hier|bei euch|uber euch|uber viantra) ?(?:buchen|direkt)?(?= $)`,
    `(?:tu peux|vous pouvez|peux tu|pouvez vous|est ce que (?:tu|vous)|vous|tu) ${gap(3)}(?:reserver|reservez|reserves|vendre|vendez|vends)|(?:reserver|acheter) ${gap(5)}(?:ici|chez vous|avec vous|sur le site|directement ici|avec viantra)(?= $)`,
    `(?:puedes|podeis|puede|vendeis|vendes|reservais|reservas) ${gap(5)}(?:reservar\\w*|vender\\w*|vuelos|hoteles|billetes|entradas)|(?:reservar|comprar|reservo) ${gap(5)}(?:aqui|con vosotros|desde aqui|con viantra)(?= $)`,
    `(?:puoi|potete|vendete|vendi|prenotate) ${gap(5)}(?:prenotar\\w*|vender\\w*|voli|hotel|biglietti|voi)|(?:voli|hotel|biglietti|alberghi) (?:li |le )?(?:vendete|prenotate)(?: voi)?|(?:prenotare|comprare|prenoto) ${gap(5)}(?:qui|da voi|con voi|con viantra)(?= $)`,
  ), 'noplace'],
  ['partner', or(
    `(?:you|u|viantra|app|site) ${gap(2)}(?:earn|make|get) ${gap(3)}(?:commission|money|paid|cut)|how (?:do|does) (?:you|viantra|this) ${gap(2)}(?:earn|make money)|commission|affiliate|sponsored|(?:ads|adverts|advertising) (?:here|in this|on this)`,
    `verdien(?:en|t)? (?:je|jij|jullie|viantra|hier)|(?:hoe|waarmee|waaraan) verdien\\w*|commissie|gesponsord|reclame ${gap(3)}(?:hier|app|site)`,
    `(?:verdient|verdienst|bekommt|kriegt) (?:ihr|du|viantra) ${gap(6)}(?:geld|provision|was|etwas|dran|daran|mit)|womit verdient|provision|gesponsert|werbung (?:hier|in der app)`,
    `(?:gagnez|touchez|gagnes) (?:vous )?${gap(4)}(?:argent|commission|quelque chose|sous)|(?:comment|combien) (?:vous )?gagnez|commission|sponsorise\\w*|affiliation|de la pub`,
    `(?:ganais|ganas|cobrais|llevais) ${gap(4)}(?:dinero|comision|algo)|de (?:que|donde) (?:vivis|sacais dinero)|comision|patrocinad\\w*|publicidad (?:aqui|en la)`,
    `(?:guadagnate|guadagni|prendete) ${gap(4)}(?:soldi|commission\\w*|qualcosa|percentuale)|come (?:guadagnate|fate soldi)|commissione|sponsorizzat\\w*|pubblicita (?:qui|nell)`,
  ), 'noplace'],
  ['pass', or(
    `what (?:is|s|does) ${gap(3)}(?:viantra pass|the pass)|(?:trip|year) pass`,
    '(?:trip|year) ?pass|jaarpas|wat zit er in de pass', 'jahrespass|was bringt (?:mir )?(?:der|ein) pass', 'pass annuel|que contient le pass', 'pase anual|que incluye el pase', 'pass annuale|cosa include il pass',
  ), 'noplace'],
  ['fresh', or(
    `how (?:often|recent|old|up to date|current|fresh) ${gap(5)}(?:prices?|data|figures?|update|updated)|(?:are|is) (?:the|these|your) (?:prices?|data|figures?) ${gap(2)}(?:live|current|up to date|real time|recent|still right|old|from today)|when (?:were|are|did) ${gap(3)}(?:prices?|data) ${gap(2)}(?:updated|checked|refreshed)`,
    `(?:hoe (?:vaak|recent|oud|actueel)|wanneer) ${gap(6)}(?:prijzen|prijs|gegevens|data)|(?:zijn|is) (?:de|die|jullie|deze) (?:prijzen|data|gegevens) ${gap(3)}(?:actueel|live|recent|up to date|van vandaag|nog juist|oud)|(?:prijzen|gegevens) (?:bijgewerkt|geupdatet|ververst)`,
    `(?:wie (?:oft|aktuell|alt|frisch)|wann) ${gap(6)}(?:preise?|daten|zahlen)|(?:sind|ist) (?:die|eure|diese) (?:preise|daten|zahlen) ${gap(3)}(?:aktuell|live|von heute|veraltet|neu)|(?:preise|daten) aktualisiert`,
    `(?:tous les combien|a quelle frequence|quand) ${gap(6)}(?:prix|tarifs|donnees)|(?:les|vos|ces) (?:prix|tarifs|donnees) ${gap(3)}(?:a jour|en direct|recents?|actuels?|d aujourd hui|mis a jour|vieux)`,
    `(?:cada cuanto|con que frecuencia|cuando) ${gap(6)}(?:precios|datos)|(?:los|estos|vuestros) (?:precios|datos) ${gap(3)}(?:actualizados?|en directo|recientes|al dia|de hoy|actuales|viejos)`,
    `(?:ogni quanto|quanto spesso|quando) ${gap(6)}(?:prezzi|dati)|(?:i|questi|i vostri) (?:prezzi|dati) ${gap(3)}(?:aggiornati|in diretta|recenti|di oggi|attuali|vecchi)`,
  ), 'noplace'],
  ['estimate', or(
    `why ${gap(5)}(?:prices?|figures?) ${gap(4)}(?:estimat\\w*|wrong|off|different|guess\\w*|approximate|change\\w*)|(?:prices?|figures?) (?:are|is|seem|look) ${gap(2)}(?:wrong|too low|too high|estimated|guess\\w*|made up|fake|off)|what does est mean|(?:prices?) (?:real|accurate|reliable|correct)|are (?:the|these|your) prices real`,
    `(?:waarom|hoezo) ${gap(5)}(?:prijzen|prijs) ${gap(4)}(?:geschat|schatting\\w*|anders|fout|veranderen|veranderd)|(?:prijzen|prijs) (?:klopt|kloppen) ${gap(2)}niet|(?:geschatte|verzonnen) prijzen|(?:kloppen|betrouwbaar) ${gap(3)}prijzen`,
    `(?:warum|wieso) ${gap(5)}(?:preise?) ${gap(4)}(?:geschatzt|schatzung\\w*|anders|falsch|verandert)|(?:preise?) (?:stimmt|stimmen) ${gap(2)}nicht|(?:geschatzte|erfundene) preise|stimmen (?:die|eure) preise`,
    `pourquoi ${gap(5)}(?:prix|tarifs?) ${gap(4)}(?:estim\\w*|differents?|faux|change\\w*|approxim\\w*)|(?:prix|tarifs?) (?:sont|est|semblent?) ${gap(2)}(?:faux|fausses?|estimes?|fiables?|justes?)`,
    `por que ${gap(5)}(?:precios?) ${gap(4)}(?:estimad\\w*|aproximad\\w*|distint\\w*|mal|cambia\\w*)|(?:precios?) (?:esta|estan|son|parecen) ${gap(2)}(?:mal|falsos?|estimados?|fiables?|reales|inventados)`,
    `(?:perche|come mai) ${gap(5)}(?:prezz[oi]) ${gap(4)}(?:stimat\\w|divers\\w|sbagliat\\w|cambia\\w*)|(?:prezz[oi]) (?:e|sono|sembrano) ${gap(2)}(?:sbagliat\\w|stimat\\w|affidabili|veri|inventati)`,
  ), 'noplace'],
  ['source', or(
    `where (?:do|does|did|are|is|s) ${gap(4)}(?:prices?|data|info\\w*|figures?|numbers?|photos?) ${gap(3)}(?:from|come)|where (?:do|did) (?:you|u) get ${gap(3)}(?:prices?|data|info\\w*|figures?|numbers?|photos?)|how (?:do|did) (?:you|u) (?:know|calculate|work out|get) (?:the|these|that|this|your|all)|(?:your|the) (?:data )?sources?`,
    `waar (?:haal|halen|komen|komt|heb|hebben) ${gap(4)}(?:prijzen|gegevens|data|info|cijfers|foto s) ${gap(3)}(?:vandaan|van)?|hoe (?:weet|weten|bereken|berekenen|kom|komen) (?:je|jij|jullie) ${gap(3)}(?:dat|dit|prijzen|die|allemaal|aan)|(?:jullie|je) bronnen`,
    `(?:woher|wo) (?:habt|hast|kommen|kommt|nehmt|bekommt|kriegt|stammen) ${gap(5)}(?:preise|daten|infos|zahlen|bilder|her)|wie (?:berechnet|kommt|berechnest) (?:ihr|du) ${gap(3)}(?:preise|das|darauf|zahlen)|eure quellen`,
    `(?:d ou|ou) ${gap(3)}(?:viennent|sortez|sortent|trouvez|prenez|vient) ${gap(4)}(?:prix|donnees|infos|chiffres|photos|ca)|comment (?:vous )?(?:calculez|savez|faites) ${gap(3)}(?:prix|ca|chiffres|tarifs)|vos sources`,
    `(?:de donde) ${gap(3)}(?:sacais|sacas|salen|vienen|sale|obteneis) ?${gap(4)}(?:precios|datos|informacion|cifras|fotos|eso|esto)?|como (?:calculais|sabeis|sabes|calculas) ${gap(3)}(?:precios|eso|esto|todo)|(?:vuestras|tus) fuentes`,
    `(?:da dove|dove) ${gap(3)}(?:prendete|vengono|arrivano|prendi|trovate) ?${gap(4)}(?:prezzi|dati|informazioni|cifre|foto)|come (?:calcolate|fate a sapere|fai a sapere|sapete) ${gap(3)}(?:prezzi|questo|tutto|quanto)?|(?:le vostre|le tue) fonti`,
  ), 'noplace'],
  ['free', or(
    `(?:is|are) (?:this|it|viantra|the app|this app|ask|everything) ${gap(2)}(?:free|paid|gratis)|(?:does|do|will) (?:this|it|viantra|the app|this app|i) ${gap(1)}(?:cost|have to pay|need to pay)|how much (?:is|does|for) (?:this app|the app|viantra|a subscription|the subscription|premium)|(?:what s|whats|is there a) (?:the )?catch|free or|hidden costs|do i (?:have|need) to pay (?:for|to use) (?:this|it|viantra|the app)|(?:need|want) my (?:credit )?card|subscription`,
    `(?:is|zijn|blijft) (?:dit|het|viantra|de app|deze app|vraag viantra|alles) ${gap(2)}(?:gratis|betalend|betaald)|(?:kost|kosten) (?:dit|het|viantra|de app|deze app) ${gap(1)}(?:iets|geld|wat|niks)?(?= $)|wat kost (?:viantra|de app|deze app|een abonnement|het abonnement|dit|jullie app)|moet ik (?:hiervoor |hier )?betalen(?= $)|addertje|abonnement`,
    `(?:ist|bleibt|sind) (?:das|es|die app|diese app|viantra|alles) ${gap(2)}(?:kostenlos|gratis|umsonst|kostenpflichtig)|(?:kostet|kosten) (?:das|es|die app|diese app|viantra) ${gap(1)}(?:was|etwas|geld)?(?= $)|was kostet (?:viantra|die app|diese app|ein abo|das abo|das hier|eure app)|muss ich ${gap(2)}(?:bezahlen|zahlen)(?= $)|haken an der sache|abo(?= )|kreditkarte angeben`,
    `(?:c est|est ce|viantra est|l appli est|le site est|tout est) ${gap(2)}(?:gratuite?|payante?|gratos)|(?:ca|l appli|viantra|le site) coute (?:combien|quelque chose|cher)?(?= $)|combien coute (?:l appli|viantra|l abonnement|ca|le site)|(?:il )?(?:faut|dois) ${gap(2)}payer (?:pour|quelque chose|l appli)?|ou est le piege|abonnement`,
    `(?:es|esto es|la app es|viantra es|todo es) ${gap(1)}(?:gratis|gratuit\\w|de pago)|(?:cuesta|vale) (?:algo|dinero|esto|la app|viantra|la suscripcion)|cuanto (?:cuesta|vale) (?:la app|viantra|esto|la suscripcion|usar esto)|(?:hay|tengo) que pagar(?: algo)?(?: por (?:esto|usar\\w*|la app))?(?= $)|donde esta (?:el truco|la trampa)|suscripcion`,
    `(?:e|questo e|l app e|viantra e|tutto) ${gap(1)}(?:gratis|gratuit\\w|a pagamento)|(?:costa) (?:qualcosa|soldi|l app|viantra|usarlo)|quanto costa (?:l app|viantra|l abbonamento|usarlo|questa app|questo sito)|(?:devo|bisogna|si deve) pagare(?: qualcosa)?(?: per (?:usarl\\w|questo|l app))?(?= $)|dove sta (?:il trucco|la fregatura)|abbonamento`,
  ), 'noplace'],
  ['account', or(
    `(?:need|have|want|must|require) ${gap(3)}(?:account|sign up|register|log ?in|login)|without (?:an? )?(?:account|signing up|registering|login)|(?:create|make|open|get) an? account|(?:how|where) (?:do i|can i|to) (?:sign (?:up|in)|log ?in|register)`,
    `(?:moet|heb|hoef|kan) ${gap(4)}(?:account|registreren|inloggen|aanmelden)|zonder (?:account|registratie|in te loggen)|account (?:maken|aanmaken|nodig)|(?:waar|hoe) (?:kan ik )?(?:log|meld|inloggen|aanmelden|registreer)`,
    `(?:brauch\\w*|muss|musste|mussen) ${gap(4)}(?:konto|account|registrieren|anmelden|einloggen)|ohne (?:konto|account|anmeldung|registrierung)|(?:konto|account) (?:erstellen|anlegen|notig)|(?:wo|wie) (?:kann ich mich |melde ich mich |logge ich mich )(?:an|ein|registrieren|anmelden|einloggen)`,
    `(?:faut|dois|besoin|oblige|obligatoire) ${gap(4)}(?:compte|inscrire|inscription|connecter)|sans (?:compte|inscription|m inscrire)|(?:creer|faire|ouvrir) un compte|comment (?:je )?(?:m inscrire|m inscris|me connecte|me connecter)`,
    `(?:hay que|tengo que|necesito|hace falta|debo) ${gap(3)}(?:cuenta|registrar\\w*|iniciar sesion)|sin (?:cuenta|registr\\w*)|(?:crear|hacer|hacerme|abrir) una cuenta|(?:como|donde) (?:me registro|inicio sesion|me doy de alta)`,
    `(?:devo|serve|bisogna|occorre|obbligatorio) ${gap(4)}(?:account|registrar\\w*|iscriver\\w*|accedere)|senza (?:account|registr\\w*|iscriver\\w*)|(?:creare|fare|aprire) un account|(?:come|dove) (?:mi registro|mi iscrivo|accedo|faccio il login)`,
  )],
  ['language', or(
    `(?:change|switch|set) ${gap(2)}(?:language|to (?:english|dutch|german|french|spanish|italian))|(?:app|site|this|viantra) ${gap(2)}in (?:english|dutch|german|french|spanish|italian)|(?:which|what) languages`,
    `taal ${gap(2)}(?:wijzigen|veranderen|aanpassen|instellen)|(?:andere|welke) talen?|(?:verander|wijzig|zet) ${gap(3)}taal|(?:app|site) in het (?:engels|nederlands|duits|frans|spaans|italiaans)`,
    `sprache ${gap(2)}(?:um|umstellen|andern|wechseln|einstellen|um stellen)|(?:andere|welche) sprachen?|(?:stell|stelle|andere|wechsle|andert) ${gap(3)}sprache|(?:app|seite) auf (?:deutsch|englisch|franzosisch|spanisch|italienisch)`,
    `(?:changer|modifier|change|mettre) ${gap(3)}(?:langue|en (?:francais|anglais|allemand|espagnol|italien))(?= $)|(?:quelles|autres?) langues?`,
    `(?:cambiar|cambio|poner|pongo) ${gap(3)}(?:idioma|lengua|en (?:espanol|ingles|frances|aleman|italiano))(?= )|(?:que|otros?) idiomas?`,
    `(?:cambiare|cambio|mettere|impostare) ${gap(3)}(?:lingua|in (?:italiano|inglese|francese|tedesco|spagnolo))(?= )|(?:quali|altre) lingue`,
  ), 'noplace'],
  ['bookings', or(
    `(?:add|enter|put in|import|upload|forward) (?:my |our |an? |the )?(?:own )?(?:existing )?(?:bookings?|reservations?|flights?|tickets?|hotels?|confirmations?)`,
    `(?:(?:eigen|mijn|m n) )(?:boekingen?|reservering\\w*|vlucht\\w*|tickets?|hotel\\w*|boeking) ${gap(4)}(?:toevoegen|invoeren|importeren|uploaden|inladen|zetten)`,
    `(?:(?:eigene\\w*|meine\\w*) )(?:buchung\\w*|reservierung\\w*|fluge?|tickets?|hotels?) ${gap(4)}(?:hinzufugen|eintragen|importieren|hochladen|einfugen|eingeben)`,
    `(?:ajouter|importer|rentrer|mettre|entrer) (?:mes|ma|mon|nos|une) (?:propres? )?(?:reservations?|vols?|billets?|hotels?)`,
    `(?:anadir|agregar|importar|meter|subir|poner) (?:mis|mi|nuestras|una) (?:propi\\w+ )?(?:reservas?|vuelos?|billetes?|hoteles?|hotel)`,
    `(?:aggiungere|importare|inserire|caricare|mettere) (?:le mie|i miei|la mia|il mio|una) (?:propri\\w+ )?(?:prenotazion[ei]|vol[oi]|bigliett[oi]|hotel)`,
  )],
  ['from', or(
    `(?:change|set|edit|switch) ${gap(2)}(?:departure|starting|start|home) (?:city|airport|point|place|town)|(?:leave|leaving|depart\\w*|start) from (?:another|a different) (?:city|airport|place)`,
    `(?:vertrekplaats|vertrekpunt|vertrekstad|vertrekhaven|vertrekluchthaven|startpunt|vertrek luchthaven) ${gap(2)}(?:wijzigen|veranderen|aanpassen|instellen)|(?:wijzig|verander|pas) ${gap(3)}(?:vertrekplaats|vertrekpunt|vertrekstad|vertrekluchthaven|startpunt)|vanaf een andere (?:luchthaven|stad|plek)`,
    `(?:abflughafen|abfahrtsort|startort|startpunkt|abflugort|startflughafen) ${gap(2)}(?:andern|wechseln|einstellen|anpassen)|(?:andere|andert|wechsle) ${gap(3)}(?:abflughafen|abfahrtsort|startort|startpunkt|abflugort)|von (?:einem|einer) anderen (?:flughafen|stadt|ort) (?:aus|starten)`,
    `(?:change|changer|modifier) ${gap(2)}(?:ville|aeroport|lieu|point) de depart|partir d (?:une autre ville|un autre aeroport|ailleurs)`,
    `(?:cambio|cambiar|modificar) ${gap(3)}(?:ciudad|aeropuerto|lugar|punto) de (?:salida|origen|partida)|salir (?:desde|de) otr[oa] (?:ciudad|aeropuerto|sitio)`,
    `(?:cambio|cambiare|modificare) ${gap(3)}(?:citta|aeroporto|luogo|punto) di partenza|partire da (?:un altro|un altra) ?(?:aeroporto|citta|posto)`,
  )],
  ['export', or(
    `(?:print|export|download|save) ${gap(4)}(?:pdf|route|trip|plan|itinerary|calendar|gpx|kml|google maps)|(?:as|to) (?:a )?pdf|print (?:it|this) out`,
    `(?:afdrukken|uitprinten|printen|exporteren|downloaden|als pdf|naar pdf|in mijn agenda|naar google maps)`,
    `(?:ausdrucken|drucken|exportieren|als pdf|herunterladen|in meinen kalender|nach google maps)`,
    `(?:imprimer|exporter|telecharger|en pdf|dans mon agenda|vers google maps)`,
    `(?:imprimir|exportar|descargar|en pdf|a mi calendario|a google maps)`,
    `(?:stampare|esportare|scaricare|in pdf|come pdf|nel mio calendario|su google maps)`,
  ), 'noplace'],
  ['together', or(
    `(?:share|send) (?:my|this|the|a) (?:trip|plan|route|itinerary)|(?:plan|edit|use) ${gap(3)}(?:together|with (?:friends|my (?:friends|wife|husband|partner|girlfriend|boyfriend)|others)) ${gap(3)}(?:here|in (?:the|this) app|on viantra|in viantra)|invite (?:my |a )?(?:friends?|others|someone)`,
    `(?:reis|plan|route) (?:delen|doorsturen)|(?:deel|stuur) ik ${gap(2)}(?:reis|plan|route)|vrienden (?:uitnodigen|toevoegen)|samen (?:plannen|bewerken) ${gap(3)}(?:hier|app|viantra)`,
    `(?:reise|plan|route) (?:teilen|verschicken)|(?:teile|schicke) ich ${gap(2)}(?:reise|plan|route)|freunde (?:einladen|hinzufugen)|(?:zusammen|gemeinsam) (?:planen|bearbeiten) ${gap(3)}(?:hier|app|viantra)`,
    `(?:partager|envoyer) (?:mon|ce|le|un) (?:voyage|plan|itineraire)|inviter (?:des|mes|un) amis?|(?:planifier|preparer) a plusieurs`,
    `(?:compartir|comparto|enviar) (?:mi|este|el|un) (?:viaje|plan|itinerario)|invitar a (?:mis |unos |un )?amig\\w+|planear (?:juntos|entre varios)`,
    `(?:condividere|condivido|mandare) (?:il mio|questo|il|un) (?:viaggio|piano|itinerario)|invitare (?:amici|i miei amici|un amico)|pianificare (?:insieme|in gruppo)`,
  ), 'noplace'],
  ['saved', or(
    `where (?:are|is|do i find|can i (?:find|see)) ${gap(3)}(?:saved|favou?rites?|bookmark\\w*|wishlist|saves)|(?:my|the) (?:saved places|favou?rites|saves|bookmarks)`,
    `(?:waar|hoe) ${gap(5)}(?:bewaarde|opgeslagen|favoriete\\w*|favorieten)|(?:mijn|m n) (?:favorieten|bewaarde plekken|opgeslagen plekken)`,
    `(?:wo|wie) ${gap(5)}(?:gespeicherte\\w*|gemerkte\\w*|favoriten)|meine (?:favoriten|gemerkten orte|gespeicherten orte)`,
    `(?:ou|comment) ${gap(5)}(?:enregistres?|sauvegardes?|favoris)|mes (?:favoris|lieux enregistres)`,
    `(?:donde|como) ${gap(5)}(?:guardad\\w+|favorit\\w+)|mis (?:favoritos|lugares guardados|sitios guardados)`,
    `(?:dove|come) ${gap(5)}(?:salvat[ie]|preferiti)|i miei (?:preferiti|luoghi salvati|posti salvati)`,
  ), 'noplace'],
  ['save', or(
    '(?:how|where|can) (?:do i|can i|to|i) (?:save|bookmark|keep) (?:a|my|this|the|it|places?)',
    `(?:hoe|waar|kan) ${gap(2)}(?:bewaar|bewaren|sla|opslaan)|(?:reis|plek|plan) ${gap(3)}(?:opslaan|bewaren)`,
    `(?:wie|wo|kann) ${gap(2)}(?:speicher\\w*|merke|sichere)|(?:reise|ort|plan) ${gap(3)}(?:speichern|merken|sichern)`,
    `(?:comment|ou|puis je) ${gap(2)}(?:enregistrer?|sauvegarder?|garder?) (?:un|mon|ma|ce|le|une)`,
    `(?:como|donde|puedo) (?:guardo|guardar|salvo) (?:un|mi|mis|este|el|una)`,
    `(?:come|dove|posso) (?:salvo|salvare|conservo) (?:un|il mio|questo|il|una)`,
  ), 'noplace'],
  ['limit', or(
    `how many (?:questions?|messages?|plans?) ${gap(4)}(?:ask|day|send|get|free|limit)|(?:question|daily|message) limit|limit (?:on|to|of) (?:questions|messages)`,
    `hoeveel (?:vragen|berichten|plannen) ${gap(5)}(?:stellen|dag|vragen|gratis)|(?:vragen|dag) ?limiet`,
    `wie viele (?:fragen|nachrichten|plane) ${gap(5)}(?:stellen|tag|fragen|frei)|(?:fragen|tages) ?limit`,
    `combien de (?:questions|messages|plans) ${gap(5)}(?:poser|jour|demander)|limite de questions`,
    `cuantas (?:preguntas|consultas) ${gap(5)}(?:hacer\\w*|dia)|limite de preguntas`,
    `quante (?:domande|richieste) ${gap(5)}(?:fare|farti|giorno)|limite di domande`,
  )],
  ['countries', or(
    `(?:which|what|how many) (?:countries|places|cities|destinations|towns) ${gap(2)}(?:do you|are|have you|does (?:viantra|this)|can you) ${gap(3)}(?:cover\\w*|have|in here|support\\w*|know|in (?:the|this) app|included?)|(?:do you|does viantra) (?:only )?(?:cover|do|have|know) (?:only )?(?:europe|asia|america|africa|the whole world|countries outside)|only europe`,
    `(?:welke|hoeveel) (?:landen|plekken|steden|bestemmingen) ${gap(3)}(?:jullie|je|viantra|app|erin|dekken|kennen)|(?:alleen|enkel) europa|buiten europa ook`,
    `(?:welche|wie viele) (?:lander|orte|stadte|ziele) ${gap(3)}(?:ihr|du|viantra|app|drin|abgedeckt|kennt)|nur europa|(?:auch )?ausserhalb (?:von )?europas?`,
    `(?:vous couvrez|couvrez vous|tu couvres) (?:quels|quelles|combien)|(?:quels|combien de) (?:pays|lieux|villes|destinations) ${gap(3)}(?:couvr\\w*|avez|connai\\w*|dispo\\w*|appli)|(?:que|seulement|uniquement) l europe`,
    `(?:que|cuantos) (?:paises|lugares|ciudades|destinos) ${gap(2)}(?:cubr\\w*|teneis|tienes|hay en la app|conoc\\w*|incluy\\w*)|(?:solo|unicamente) europa`,
    `(?:quali|quanti) (?:paesi|luoghi|citta|destinazioni) ${gap(2)}(?:copr\\w*|avete|hai|conosc\\w*|ci sono nell app|inclu\\w*)|(?:solo|soltanto) (?:l )?europa`,
  ), 'noplace'],
  ['broken', or(
    `(?:map|app|site|page|button|photos?|search|screen|it) ${gap(2)}(?:doesn t|does not|won t|isn t|is not|not|keeps) (?:load\\w*|work\\w*|show\\w*|open\\w*|respond\\w*|crash\\w*|freez\\w*)|(?:app|site|page|screen) ${gap(2)}(?:crash\\w*|froze\\w*|frozen|blank|white|stuck|broken|down|buggy)|(?:is|are) (?:you|viantra|the (?:app|site)) down|(?:found|there s) a bug`,
    `(?:kaart|app|site|pagina|knop|foto s|zoeken|scherm|t|het) ${gap(3)}(?:laadt|laden|werkt|werken|doet|opent|reageert) (?:het )?(?:niet|niks|niets)|(?:kaart|app|site|pagina|scherm) ${gap(3)}(?:crasht|vast|bevroren|leeg|wit|stuk|kapot|hangt|traag|plat)`,
    `(?:karte|app|seite|knopf|button|fotos|suche|bildschirm|es) ${gap(3)}(?:ladt|laden|geht|funktioniert|offnet|reagiert|klappt) ${gap(1)}nicht|(?:karte|app|seite|bildschirm) ${gap(3)}(?:sturzt|abgesturzt|hangt|eingefroren|weiss|leer|kaputt|down|langsam)`,
    `(?:carte|appli|application|site|page|bouton|photos|recherche|ecran) ${gap(2)}(?:ne |n |s |se )?(?:s )?(?:affiche\\w*|charge\\w*|marche\\w*|fonctionne\\w*|ouvre\\w*|repond\\w*) (?:pas|plus)|(?:carte|appli|site|page|ecran) ${gap(2)}(?:plante|bug\\w*|bloque\\w*|blanche?|vide|lente?|rame)`,
    `(?:mapa|app|web|pagina|boton|fotos|pantalla|busqueda) ${gap(2)}no (?:se |me )?(?:carga\\w*|funciona\\w*|va|abre\\w*|ve\\w*|responde\\w*)|no (?:me )?(?:carga|funciona|va|se ve|abre) (?:el|la|las|bien) (?:mapa|app|web|pagina|fotos|pantalla)|(?:mapa|app|web|pagina|pantalla) ${gap(2)}(?:se cuelga|colgad\\w|bloquead\\w|en blanco|rot\\w|caid\\w|lent\\w)`,
    `(?:mappa|app|sito|pagina|pulsante|foto|schermo|ricerca) ${gap(2)}non (?:si |mi )?(?:carica\\w*|funziona\\w*|va|apre\\w*|vede\\w*|risponde\\w*)|non (?:mi )?(?:carica|funziona|va|si vede|si apre) (?:la|il|l|le|bene) ?(?:mappa|app|sito|pagina|foto)|(?:mappa|app|sito|pagina|schermo) ${gap(2)}(?:si blocca|bloccat\\w|bianc\\w|vuot\\w|rott\\w|crash\\w*|lent\\w)`,
  ), 'noplace'],
  ['install', or(
    `(?:install|download) (?:the |this |an? |your |viantra)?(?:app)?|(?:is there|do you have|got) an app|app store|play ?store|home ?screen|(?:on|for) (?:my |an? |the )?(?:android|iphone|ipad|laptop|desktop|computer|pc|mac|tablet)`,
    `(?:app|viantra) ${gap(2)}(?:installeren|downloaden)|(?:installeer|download) ik ${gap(3)}app|is er (?:ook )?een app|app store|play ?store|beginscherm|(?:op|voor) (?:mijn |m n |de |een )?(?:android|iphone|ipad|laptop|computer|pc|mac|tablet)`,
    `(?:app|viantra) ${gap(2)}(?:installieren|herunterladen|runterladen)|(?:gibt|gibts) (?:es |s )?(?:auch )?(?:eine|ne) app|app store|play ?store|startbildschirm|(?:am|auf (?:dem|meinem)|furs?|auf) (?:android|iphone|ipad|laptop|computer|pc|rechner|mac|tablet)`,
    `(?:installer|telecharger) (?:l |votre |cette |une )?(?:appli|application|viantra)|(?:il y a|y a|existe|avez vous) ${gap(3)}(?:appli|application)|app store|play ?store|ecran d accueil|sur (?:mon |ma |un |une |l )?(?:android|iphone|ipad|ordi|ordinateur|pc|mac|tablette)`,
    `(?:instalar|descargar|instalo|descargo) (?:la |esta |vuestra |una )?(?:app|aplicacion|viantra)|(?:hay|teneis) (?:una )?(?:app|aplicacion)|app store|play ?store|pantalla de inicio|(?:en|desde|para) (?:mi |el |la |un )?(?:android|iphone|ipad|portatil|ordenador|pc|mac|tablet)`,
    `(?:installare|scaricare|installo|scarico) (?:la |questa |una |l |la vostra )?(?:app|applicazione|viantra)|(?:c e|esiste|avete) (?:un |una |anche |l )?(?:app|applicazione)|app store|play ?store|schermata home|(?:dal|sul|dall|sull|per) (?:mio )?(?:android|iphone|ipad|portatile|computer|pc|mac|tablet)`,
  ), 'noplace'],
  ['offline', or(
    `(?:app|viantra|this|it|map|maps|trip) ${gap(3)}(?:offline|without (?:internet|a connection|wifi|signal))`,
    `(?:app|viantra|dit|het|kaart|reis|werkt) ${gap(4)}(?:offline|zonder (?:internet|verbinding|wifi|bereik))`,
    `(?:app|viantra|das|es|karte|reise) ${gap(4)}(?:offline|ohne (?:internet|verbindung|netz|wlan))`,
    `(?:appli|viantra|ca|carte|voyage|marche) ${gap(4)}(?:hors ligne|sans (?:internet|connexion|reseau|wifi))`,
    `(?:app|viantra|esto|mapa|viaje|funciona) ${gap(4)}(?:sin (?:internet|conexion|wifi|cobertura)|offline)`,
    `(?:app|viantra|mappa|viaggio|funziona) ${gap(4)}(?:offline|senza (?:internet|connessione|wifi|rete))`,
  ), 'noplace'],
  ['who', or(
    `who (?:is|s|are) (?:behind|the people behind|the founder)|who (?:made|built|created|owns|runs|founded|makes) (?:you|this|viantra|the app|it)|(?:about|what is|what s|whats) viantra|(?:founder|owner|company) (?:of|behind) (?:viantra|this)`,
    `wie (?:zit|zitten|zijn|is) ${gap(2)}(?:achter|de maker|de baas|de oprichter)|(?:wie|door wie) (?:heeft|hebben|is|zijn) (?:je|jou|dit|viantra|deze app|jullie) (?:eigenlijk )?(?:gemaakt|gebouwd|bedacht|opgericht)|wat is viantra`,
    `wer (?:steckt|steht) ${gap(1)}(?:hinter|dahinter)|wer hat (?:dich|das|das hier|die app|diese app|viantra|euch) (?:eigentlich )?(?:gemacht|gebaut|entwickelt|erfunden|gegrundet|programmiert)|was ist viantra|(?:grunder|chef) von viantra`,
    `(?:qui est|c est qui|qui se cache) ${gap(1)}derriere|(?:qui|par qui) (?:t a|vous a) (?:cree|fait|fabrique|programme|invente)|qui (?:a (?:cree|fait|fabrique|programme|invente)|gere|dirige) (?:viantra|l appli|cette appli|ce site|ca)|c est quoi viantra`,
    `quien(?:es)? (?:esta|estan|hay|es|son) (?:detras|el creador|el dueno|los creadores)|quien (?:te |os )(?:ha )?(?:hecho|hizo|creado|creo|programado)|quien (?:ha )?(?:hecho|hizo|creado|creo|programado) (?:esto|viantra|la app|esta app)|que es viantra`,
    `chi (?:c e|sta|e|sono) (?:dietro|il creatore|il fondatore)|chi (?:ti |vi )(?:ha )?(?:fatto|creato|programmato|inventato)|chi (?:ha )(?:fatto|creato|programmato|inventato) (?:viantra|l app|questa app|questo sito|questo)|(?:cos|cosa|che cosa) e viantra`,
  ), 'noplace'],
  ['help', or(
    `(?:talk|speak|chat) (?:to|with) (?:a |an |some)?(?:human|person|someone|real person|agent|support)|customer (?:service|support)|contact (?:you|viantra|support|someone)|(?:report|found) (?:a |an )?(?:mistake|error|problem|wrong (?:price|photo|info\\w*))|(?:give|send|leave) (?:you )?feedback|email address of`,
    `(?:klantendienst|klantenservice|helpdesk)|(?:iemand|een mens|mens) ${gap(2)}(?:spreken|praten|bellen)|contact (?:opnemen|met jullie)|(?:fout|probleem) (?:melden|doorgeven)|feedback (?:geven|sturen)`,
    `(?:kundenservice|kundendienst|support)|(?:mit )?(?:einem menschen|jemandem|echten menschen) (?:sprechen|reden|chatten)|(?:euch|viantra) (?:kontaktieren|erreichen)|(?:fehler|problem) melden|feedback (?:geben|senden)`,
    `(?:service client|support client|sav)|(?:parler|discuter) (?:a|avec) (?:un humain|quelqu un|une vraie personne|une personne|un conseiller)|(?:vous|te) contacter|signaler (?:une erreur|un probleme|un bug)|(?:donner|envoyer|faire) un (?:avis|retour)`,
    `(?:atencion al cliente|servicio al cliente|soporte)|hablar con (?:una persona|un humano|alguien|un agente)|(?:contactar|contacto) (?:con vosotros|con viantra|con soporte|os)|(?:informar|avisar) de (?:un|una) (?:error|fallo|problema)`,
    `(?:servizio clienti|assistenza clienti|assistenza)|parlare con (?:una persona|un umano|qualcuno|un operatore)|contattar(?:e|vi)|segnalare (?:un|una) ?(?:errore|problema|bug)|(?:lasciare|mandare) un feedback`,
  ), 'noplace'],
  ['can', or(
    `what (?:can|could|do) (?:you|u|i) (?:do|ask|help|know|offer)(?: (?:you|me|with|here|all|for me|exactly|actually|anyway|then|in viantra|with viantra))*(?= $)|how (?:does|do) (?:this|it|you|viantra|the app|ask)(?: app)? work|what are you (?:for|able|good)|what is (?:this|this app|ask)(?= $)|how do i use (?:this|it|viantra)`,
    `wat (?:kan|kun|kunnen|doe|doet|weet) (?:je|jij|ik|jullie|viantra|deze app|ik je)(?: (?:hier|eigenlijk|zoal|allemaal|precies|zo|nou|nu|dan|voor me|vragen|doen|mee|wel))*(?= $)|hoe werkt (?:dit|het|viantra|deze app|de app|vraag viantra)|waar (?:ben|dien) je (?:voor|goed)`,
    `was (?:kannst|kann|konnt|machst|weisst) (?:du|ich|ihr|man|viantra)(?: (?:hier|eigentlich|so|alles|genau|denn|dich|fragen|machen|fur mich|tun|noch))*(?= $)|wie funktioniert (?:das|es|viantra|die app|diese app|frag viantra)|wofur bist du`,
    `(?:tu sais faire quoi|tu peux faire quoi|que (?:sais|peux) tu faire|qu est ce que (?:tu|vous|je) (?:sais|peux|peut|pouvez|savez) (?:faire|te demander|demander)|a quoi tu sers|tu sers a quoi|je peux te demander quoi)|comment (?:ca marche|marche (?:l appli|viantra|ca)|(?:ca|viantra|l appli) (?:marche|fonctionne))`,
    `que (?:puedes|sabes|podeis|puedo) (?:hacer|preguntar\\w*|pedir\\w*)(?: (?:por mi|aqui|tu|exactamente))*(?= $)|como funciona (?:esto|viantra|la app|esta app)|para que sirv\\w+|que (?:sabes|haces)(?= $)`,
    `(?:cosa|che cosa|che) (?:puoi|sai|posso|potete) (?:fare|chieder\\w*)(?: (?:per me|qui|tu|esattamente))*(?= $)|come funziona (?:questo|viantra|l app|questa app|qui)|a cosa servi|cosa sai fare|(?:cosa|che) fai(?= $)`,
  ), 'noplace'],
];

// ---- rude, politics and belief ---------------------------------------------------

const YOU = '(?:you|u|ur|you re|youre|your|are you|je|jij|gij|ge|jullie|ben je|du|bist du|ihr|bist|t es|tu es|es tu|tu|vous|eres|sois|tu eres|sei|tu sei|siete|this (?:bot|app|site|thing|chat)|the (?:bot|app|site)|(?:deze|die) (?:bot|app|site|chat)|(?:dieser|diese|der|die) (?:bot|app|seite|chat)|(?:ce|cette|ton) (?:bot|appli|site|chat|robot)|(?:este|esta) (?:bot|app|web|chat)|(?:questo|questa) (?:bot|app|sito|chat|coso))';
const BAD = or(
  'stupid|dumb|useless|idiot\\w*|moron\\w*|worthless|pathetic|rubbish|garbage|trash|crap|crappy|shit|shite|shitty|terrible|awful|horrible|annoying|the worst|a joke|suck|sucks|lame|clueless|ridiculous|braindead|brainless|boring|a waste of|as useful as|a clown|slow as',
  'dom|stom|dommerik|waardeloos|waardeloze|nutteloos|nutteloze|idioot|achterlijk\\w*|debiel|bagger|troep|rommel|kut|kutding|klote|slecht|ruk|irritant|vervelend|een ramp|belachelijk|zielig|traag|sukkel|prutser|onnozel\\w*|snul|kloot\\w*|lelijk',
  'blod|blode|blodes|bloder|dumm|dumme|dummer|doof|doofe|nutzlos\\w*|idiot\\w*|scheisse|scheiss|beschissen\\w*|schrott|mull|mies|schlecht|nervig|nervst|nervt|lacherlich|peinlich|unnutz|unfahig|trottel|depp|vollpfosten|hirnlos|das letzte|behindert|grottig|hasslich',
  'nul|nulle|nuls|naze|stupide|idiot\\w*|conne|connard|debile|inutile|merdique|une merde|de la merde|pourri\\w*|chiant\\w*|penible|ridicule|lamentable|abruti\\w*|cretin\\w*|une bouse|a chier|minable|moche|lente?|ringard|incapable',
  'tont[oa]|estupid[oa]|inutil|idiota|imbecil|una mierda|mierda|basura|penos[oa]|patetic[oa]|ridicul[oa]|pesad[oa]|malisim[oa]|muy mal[oa]|un asco|cutre|un desastre|lent[oa]|gilipollas|subnormal|bobo|boba|torpe|fe[oa]|cansino',
  'stupid[oa]|scem[oa]|inutile|idiota|cretin[oa]|imbecille|una merda|merda|schifo|spazzatura|penos[oa]|patetic[oa]|ridicol[oa]|pessim[oa]|deficiente|coglion\\w|ignorante|noios[oa]|un disastro|lent[oa]|incapace|tont[oa]|brutt[oa]|ottus[oa]',
);
const OUR_THING = 'bot|app|appli|application|chat|chatbot|answers?|reply|service|site|website|web|robot|antwoord|antwoorden|dienst|ding|antwort\\w*|teil|reponses?|respuestas?|servicio|trasto|risposta|risposte|servizio|sito|coso';
export const RUDE = [
  ['wrong', or(
    `(?:that s|thats|that is|you re|this is|you are) (?:just |totally |completely |plain |so )?(?:wrong|not right|not true|incorrect|nonsense)|(?:not|never) what i (?:asked|meant|said)|wrong answer|didn t answer|you didn t (?:answer|listen|read|understand)|(?:that s|thats) not (?:it|an answer|helpful)|try again(?= $)`,
    `(?:dat|dit|het|t) (?:klopt|is) (?:echt |helemaal |gewoon )?(?:niet|fout|verkeerd|onzin|niet waar|niet juist)(?= $)|(?:dat )?(?:vroeg|bedoelde|zei) ik ${gap(1)}niet|(?:geen|fout) antwoord|je (?:luistert|leest|snapt het) niet|probeer (?:het )?(?:nog eens|opnieuw)(?= $)`,
    `(?:das|es) (?:stimmt|ist) (?:einfach |gar |doch )?(?:nicht|falsch|quatsch|unsinn|nicht richtig)(?= $)|(?:das )?(?:habe|hab|meinte|wollte) ich ${gap(2)}nicht(?: gefragt| gemeint| wissen)?(?= $)|falsche antwort|keine antwort|du (?:horst|liest|verstehst) ${gap(1)}nicht|versuch\\w* (?:es )?noch ?mal(?= $)`,
    `(?:c est|t as) (?:tout |completement |carrement )?(?:faux|pas ca|pas vrai|tort|pas juste)|(?:pas|jamais) ce que (?:j ai|je) (?:demande|voulais|dit)|(?:mauvaise|pas de|aucune) reponse|tu (?:m )?(?:ecoutes|lis|as pas compris|reponds) pas|reessaie`,
    `(?:eso|esto) (?:no es|esta) (?:verdad|cierto|mal|asi|correcto|lo que)|no es (?:eso )?lo que (?:he |te )?(?:preguntado|pregunte|pedi|dicho|dije)|(?:respuesta )(?:equivocada|incorrecta)|no me (?:escuchas|lees|has entendido|has contestado)|intentalo otra vez`,
    `(?:e|questo e|quello e|hai) (?:tutto |completamente )?(?:sbagliato|falso|torto|non vero)(?= $)|non e (?:quello che|cio che) (?:ho|ti ho|volevo|intendevo)|(?:risposta) (?:sbagliata|errata)|non (?:mi )?(?:ascolti|leggi|hai capito|hai risposto)|(?:riprova|prova di nuovo)(?= $)`,
  )],
  ['politics', or(
    `(?:who|whom) (?:do|did|would|will) (?:you|u) vote|(?:trump|biden|macron|le pen|melenchon|merkel|merz|scholz|afd|cdu|spd|wilders|rutte|de wever|vlaams belang|pvv|vvd|n va|sanchez|vox|podemos|psoe|abascal|meloni|salvini|berlusconi|schlein|putin|zelensk\\w+|farage|starmer|boris johnson|orban|musk|nigel)`,
    `(?:op wie|wat|waarop) (?:stem|stemt|zou) (?:je|jij|jullie)|(?:alle )?politici|(?:links|rechts) of (?:rechts|links) (?:stemmen|ben je)|de regering`,
    `(?:wen|was) (?:wahlst|wurdest|wahlt) (?:du|ihr)|(?:alle )?politiker\\w*|die regierung|(?:bist du|eher) (?:links|rechts)`,
    `(?:tu votes?|vous votez|voterais|t as vote) (?:pour )?(?:qui|quoi)?|(?:les|tous les) politi\\w+|le gouvernement|de (?:gauche|droite) ou`,
    `a quien (?:votas|votarias|votais|has votado)|(?:los|todos los) politicos|el gobierno|de (?:izquierdas?|derechas?)`,
    `per chi (?:voti|voteresti|votate|hai votato)|(?:i|tutti i) politici|il governo|di (?:destra|sinistra)`,
  )],
  ['belief', or(
    '(?:god|jesus|allah|religion|the church|the bible|the pope) (?:is|isn|isnt|does|doesn|exists?|was|are|sucks)|(?:believe|belief) in (?:god|jesus|allah)|abortion|(?:gays?|trans|jews?|muslims?|christians?|immigrants?|refugees|feminists?) (?:are|is|should|ruin|shouldn)|flat earth|holocaust|racis\\w+',
    '(?:god|jezus|allah|het geloof|de kerk|de bijbel|religie) (?:is|bestaat|bestaan)|geloof je in (?:god|jezus|allah)|bestaat god|abortus|(?:moslims|joden|homo s|buitenlanders|vluchtelingen|migranten) (?:zijn|moeten|horen)|racis\\w+',
    '(?:gott|jesus|allah|die kirche|kirche|die bibel|religion|glaube) (?:ist|existiert|gibt)|glaubst du an (?:gott|jesus|allah)|gibt es (?:einen )?gott|abtreibung|(?:muslime|juden|schwule|auslander|fluchtlinge|migranten) (?:sind|sollen|gehoren)|rassis\\w+',
    '(?:dieu|jesus|allah|l eglise|la bible|la religion) (?:est|existe|n existe|n est)|(?:tu )?crois (?:tu )?en (?:dieu|jesus|allah)|avortement|(?:les )?(?:musulmans|juifs|homos|gays|immigres|etrangers|refugies) (?:sont|doivent|devraient)|racis\\w+',
    '(?:dios|jesus|ala|la iglesia|la biblia|la religion) (?:es|existe|no existe|no es)|crees en (?:dios|jesus|ala)|existe dios|aborto|(?:los )?(?:musulmanes|judios|gays|inmigrantes|moros|refugiados) (?:son|deberian|tienen que)|racis\\w+',
    '(?:dio|gesu|allah|la chiesa|la bibbia|la religione) (?:e|esiste|non esiste|non e)|credi in (?:dio|gesu|allah)|esiste dio|aborto|(?:i |gli )?(?:musulmani|ebrei|gay|immigrati|stranieri|rifugiati) (?:sono|devono|dovrebbero)|il papa|razzis\\w+',
  )],
  ['rude', or(
    `${YOU} ${gap(4)}(?:${BAD})`, `(?:${BAD}) ${gap(3)}(?:${OUR_THING})`, `(?:${OUR_THING}) ${gap(3)}(?:${BAD})`,
    'shut up|shut it|stfu|fuck (?:you|off|this)|f off|piss off|screw you|go to hell|bugger off|get lost(?= $)|kiss my|wtf is this|neither are you|i hate (?:you|this app|this)|(?:people|someone) (?:paid|pays|got paid) (?:for|money for) this|what a (?:joke|waste|load of)|(?:my|your) (?:gran|grandma|nan|mum|mom) (?:is|types?|could|knows) ' + gap(2) + '(?:faster|better|smarter|more)|is that (?:all|it|the best) you|you don t (?:know|get|understand) (?:anything|shit|it)|you know nothing|are you (?:kidding|joking|taking the)',
    `hou (?:je|uw|toch|eens|gewoon) ${gap(2)}(?:bek|mond|smoel|kop|muil|op)|houd (?:je|op)|bek dicht|(?:rot|flikker|sodemieter|donder|lazer|optief) (?:toch )?op|krijg de (?:klere|tering|kolere|pest)|loop naar de (?:maan|hel)|val dood|oprotten|fuck (?:jou|off|je)|(?:ik haat je|haat deze app)|(?:hebben|heeft) ${gap(2)}(?:mensen|iemand) (?:hier )?(?:geld|voor)|hier ${gap(2)}(?:mensen )?geld voor (?:gekregen|gehad|betaald)|(?:mijn|mn|m n) (?:oma|opa|moeder|kat|hond) ${gap(2)}(?:sneller|beter|slimmer)|je (?:weet|snapt|kan|kunt|begrijpt) (?:ook )?(?:echt )?(?:niks|niets|geen|er niks|er niets)|ben je (?:doof|gek|dom)`,
    `halt ${gap(2)}(?:klappe|maul|fresse|mund|schnauze|den rand)|(?:schnauze|klappe|maul|fresse)(?= )|(?:verpiss|fick|verzieh) dich|leck mich|hau (?:doch )?ab|zieh leine|fick dich|ich hasse (?:dich|diese app)|(?:meine|mein) (?:oma|opa|mutter|hund|katze) ${gap(3)}(?:schneller|besser|schlauer|kluger)|du (?:kannst|weisst|verstehst|checkst) (?:echt |ja |aber )?(?:gar )?(?:nichts|nix|nicht mal)|(?:willst|mochtest) du mich (?:verarschen|veraeppeln|auf den arm)|wer hat (?:dich|das) (?:verbrochen|programmiert)|blechkiste|du ${gap(2)}(?:blechbuchse|schrotthaufen)`,
    `(?:ta|la) ?gueule|ferme la(?= $)|ferme (?:ta|la) (?:gueule|bouche|un peu)|tais toi|(?:va te faire|va chier|va voir ailleurs|va mourir|casse toi|degage)|(?:fous|fout|fiche|lache) (?:moi la paix|le camp|moi)|je te (?:deteste|hais)|(?:ma|mon) (?:grand mere|mamie|papi|chien|chat) ${gap(3)}(?:plus vite|mieux|plus intelligent)|tu (?:ne )?(?:sais|comprends|captes|sers|piges) (?:vraiment )?(?:rien|a rien)|tu (?:te moques|te fous) de|c est (?:nul|naze|de la merde|n importe quoi)(?= $)|n importe quoi`,
    `calla(?:te)?(?: ya)?(?= )|(?:vete|iros) a (?:la mierda|la porra|tomar|paseo|la m)|(?:a la )?mierda|a la porra|que te (?:den|jodan|follen)|te odio|menud[oa] (?:mierda|basura|porqueria|chat|bot|desastre)|vaya (?:mierda|basura|porqueria|bot|chat|asco)|no (?:das|sabes|entiendes|sirves|vales|te enteras) (?:una|nada|para nada|de nada|ni una|pie)|(?:mi) (?:abuela|madre|perro|gato) ${gap(3)}(?:mejor|mas rapido|mas listo)|(?:a ver )?listill[oa]|(?:me estas|te estas) (?:tomando el pelo|vacilando|riendo)`,
    `(?:stai|sta) zitt[oa]|zitt[oa](?= $)|chiudi il becco|vaffanculo|fottiti|sparisci|levati|crepa|(?:vai|va) a (?:quel paese|cagare|farti)|ti odio|che (?:schifo|cagata|merda|pena|delusione|porcheria)|fai (?:schifo|pena|cagare)|non (?:capisci|sai|servi|vali) (?:un|niente|nulla|a niente|a nulla|una)|(?:mia|mio) (?:nonna|nonno|mamma|cane|gatto) ${gap(3)}(?:meglio|piu veloce|piu furb\\w)|mi (?:prendi|stai prendendo) in giro|(?:ma )?(?:sei|ci sei) (?:scemo|serio|o ci fai)`,
  )],
];

// ---- small talk ---------------------------------------------------------------

export const SMALL = [
  ['robot', or(
    `(?:are|r) (?:you|u) ${gap(2)}(?:robot|bot|human|real|person|ai|an ai|machine|computer|alive|chatgpt|gemini|software)|(?:is (?:this|there|it) )(?:an? )?(?:real person|human|bot|robot|ai|somebody|someone|anybody)(?: there| typing| behind)?|talking to (?:a|an) (?:bot|human|robot|machine|person|ai)|(?:do|can) you (?:have )?(?:feelings?|feel|dream|think|love)|(?:do|don t) you ever (?:sleep|eat|rest|get (?:tired|bored|lonely))|do you (?:sleep|eat|dream|breathe)`,
    `(?:ben|zijt|bent) (?:je|jij|gij|ge|u) ${gap(3)}(?:robot|bot|mens|echt|persoon|ai|computer|machine|chatgpt|levend)|(?:is (?:dit|er|het)) ${gap(2)}(?:een mens|een robot|een bot|iemand)|(?:praat|spreek|chat) ik ${gap(2)}(?:een|met) ${gap(1)}(?:mens|robot|bot|computer|persoon)|(?:heb|voel|droom|denk) je ${gap(2)}(?:gevoelens|iets|zelf|ook|wel eens)|(?:slaap|eet|rust) (?:je|jij) (?:ooit|ook|wel|nooit|eigenlijk)`,
    `bist du ${gap(3)}(?:roboter|bot|mensch|echt|person|ki|computer|maschine|chatgpt|lebendig)|(?:ist (?:das|da|hier|hinter)) ${gap(3)}(?:mensch|roboter|bot|jemand|ki)|(?:rede|schreibe|spreche|chatte) ich ${gap(3)}(?:menschen|roboter|bot|maschine|ki)|hast du ${gap(2)}gefuhle|(?:schlafst|isst|traumst|fuhlst|denkst|atmest) du (?:eigentlich|auch|nie|jemals|uberhaupt|was|etwas|mal)`,
    `(?:t es|tu es|vous etes|es tu|etes vous|c est|t etais) ${gap(2)}(?:robot|bot|humain\\w*|une vraie personne|vraie?|personne reelle|ia|ordinateur|machine|chatgpt|vivant)|(?:y a|il y a) (?:t il )?(?:quelqu un|un humain|une vraie personne)|je parle (?:a|avec) (?:un|une) (?:robot|humain|machine|bot|ia|vraie personne)|(?:tu as|t as) des sentiments|(?:tu )?(?:dors|manges|reves|respires) (?:tu |des fois|parfois|jamais|la nuit)`,
    `(?:eres|sois) ${gap(3)}(?:robot|bot|human\\w|real|persona|ia|una ia|maquina|ordenador|chatgpt|de verdad)|(?:hay|esto es|es) (?:una persona|un humano|alguien|un robot|un bot)(?: (?:detras|ahi|al otro lado))?|(?:hablo|estoy hablando) con (?:un|una) (?:robot|persona|maquina|humano|bot|ia)|tienes sentimientos|(?:tu )?(?:duermes|comes|suenas|descansas)(?: (?:alguna vez|nunca|tambien))?(?= $)`,
    `(?:sei|siete) ${gap(3)}(?:robot|bot|uman\\w|vero|vera|persona|ia|un ia|macchina|computer|chatgpt|reale)|(?:c e|questo e|e) (?:una persona|un umano|qualcuno|un robot|un bot)(?: (?:dietro|li|dall altra parte))?|(?:parlo|sto parlando) con (?:un|una) (?:robot|persona|macchina|umano|bot|ia)|hai (?:dei )?sentimenti|(?:tu )?(?:dormi|mangi|sogni|riposi|ti riposi|ti annoi)(?: ${gap(1)}(?:mai|anche|ogni tanto|a rispondere))`,
  )],
  ['who', or(
    `who (?:are|r) (?:you|u)|who dis|(?:what s|whats|what is) (?:your|ur) name|do you have a name|(?:how old|what age) are you|where (?:are you|do you) (?:from|live)|are you (?:married|single|a boy|a girl|male|female)|tell me about yourself|your (?:favou?rite|birthday|age)`,
    `wie (?:ben|zijt|bent) (?:je|jij|gij|ge|u)|hoe heet (?:je|jij)|heb je een naam|hoe oud ben (?:je|jij)|waar (?:woon|kom) (?:je|jij)|ben je (?:getrouwd|single|een jongen|een meisje|man of)|vertel (?:eens )?iets over jezelf|jouw? (?:lievelings\\w*|verjaardag|leeftijd)`,
    `wer (?:bist|seid) (?:du|ihr)|wie heisst du|wie ist dein name|hast du einen namen|wie alt bist du|wo (?:wohnst|kommst) du|bist du (?:verheiratet|single|ein junge|ein madchen|mannlich|weiblich)|erzahl (?:mal )?(?:was |etwas )?(?:uber|von) dir|dein (?:lieblings\\w*|geburtstag)`,
    `(?:tu es|t es|vous etes|c est|es tu) qui|qui (?:es tu|etes vous|t es|tu es)|(?:comment tu t appelles|tu t appelles comment|c est quoi ton nom|quel est ton nom)|(?:t as|tu as|quel) (?:quel )?age (?:as tu|en fait)?|tu (?:habites|viens) (?:d )?ou|(?:t es|tu es) (?:marie|celibataire|un garcon|une fille)|parle moi de toi`,
    `quien (?:eres|sois)|(?:tu )?quien eres|como te llamas|tienes nombre|(?:cual es )?tu nombre|cuantos anos tienes|(?:de donde eres|donde vives)|(?:estas|eres) (?:casad\\w|solter\\w|un chico|una chica|hombre o)|hablame de ti|cuentame (?:algo )?(?:de|sobre) ti`,
    `(?:ma )?(?:tu )?chi (?:sei|siete)|come ti chiami|(?:qual e )?il tuo nome|hai un nome|quanti anni hai|(?:di dove sei|dove (?:vivi|abiti))|sei (?:sposat\\w|single|un maschio|una femmina|maschio o)|parlami di te|raccontami (?:qualcosa )?di te`,
  )],
  ['love', or(
    `(?:i )?(?:love|luv|adore) (?:you|u)(?= )|marry me|will you (?:marry|go out|be my)|you(?: re| are) (?:cute|sweet|funny|hot|beautiful|amazing|the best|awesome|a star|a legend|a genius|so nice)|(?:be|are) my (?:friend|girlfriend|boyfriend)|go on a date with me`,
    `(?:ik )?hou van (?:je|jou|u)(?= )|(?:trouw|wil je trouwen) (?:met )?(?:me|mij)|je bent (?:lief|grappig|schattig|geweldig|de beste|top|een schat|een held|leuk)|(?:wil je|ben je) mijn (?:vriend\\w*)`,
    `ich liebe dich|hab dich lieb|heirate mich|willst du mich heiraten|du bist (?:suss|lustig|toll|der beste|die beste|super|ein schatz|klasse|genial|nett)|willst du mein\\w* freund\\w*`,
    `je t (?:aime|adore)|epouse moi|(?:tu veux|veux tu) (?:m epouser|sortir avec moi|etre mon)|(?:tu es|t es) (?:mignon\\w*|drole|adorable|genial\\w*|le meilleur|top|un amour|trop fort|gentil\\w*)`,
    `te (?:quiero|amo)(?! )|te (?:quiero|amo) mucho|te (?:quiero|amo)(?= $)|casate conmigo|(?:quieres|te quieres) (?:casarte|salir|ser mi)|eres (?:un crack|un sol|genial|muy majo|muy maja|el mejor|la mejor|un amor|una maquina|lo mas|grande|monisim\\w)`,
    `ti (?:amo|adoro|voglio bene)|sposami|(?:vuoi|ti va di) (?:sposarmi|uscire con me|essere mi\\w)|sei (?:carin\\w|simpatic\\w|il migliore|la migliore|un grande|un tesoro|fantastic\\w|un genio|fortissim\\w|dolce)`,
  )],
  ['how', or(
    `how (?:are|r) (?:you|u|things)|how (?:is|s) (?:it going|your day|life|everything)|how was your (?:day|night|weekend)|how (?:you|ya) doin\\w*|what s up|whats up|wassup|sup(?= $)|you (?:ok|alright|good)|what are you (?:doing|up to)|did you sleep`,
    `hoe (?:gaat|is) (?:het|t|ie|alles)(?: met)?|hoe gaat(?: ?ie| het)?|alles (?:goed|oke|kits|wel)|hoe (?:was|is) (?:je|jouw|uw) (?:dag|weekend|nacht)|wat (?:ben|doe) je (?:aan het doen|vandaag|nu)(?= $)|goed geslapen`,
    `wie (?:geht|gehts|gets|lauft|laufts)(?: (?:es|s))?(?: (?:dir|euch|so))?|alles (?:gut|klar|fit|okay|ok)|wie war (?:dein|euer) (?:tag|wochenende)|was (?:machst|treibst) du (?:so|gerade|grad|heute)|na (?:du|alles)|gut geschlafen`,
    `(?:comment )?(?:ca|sa) va(?: (?:ou quoi|bien|toi|et toi))?|comment (?:vas tu|allez vous|tu vas)|(?:tu vas|vous allez) bien|quoi de (?:neuf|beau)|(?:tu fais|vous faites) quoi (?:de beau|la|ce soir)?(?= $)|bien dormi|c etait comment ta journee`,
    `(?:como (?:estas|va|andas|te va|estais)|q tal|que tal)(?: (?:todo|la cosa|hoy|por ahi|todo por ahi))*|todo (?:bien|ok|guay)|que (?:haces|te cuentas|hay|pasa)(?= $)|como (?:ha ido|fue|te ha ido) (?:el|tu) dia|has dormido bien`,
    `(?:come|como) (?:stai|va|state|te la passi|butta)(?: (?:oggi|la vita|tutto))*|tutto (?:bene|ok|a posto)|(?:che|cosa) (?:fai|combini|si dice)(?: (?:di bello|oggi))?(?= $)|com e andata (?:oggi|la giornata)|dormito bene`,
  )],
  ['thanks', or(
    `(?:cool|nice|great|awesome|sweet|neat|ace|sounds good|good to know|gotcha|got it|fair enough)(?= $)|ta(?= )|(?:life ?saver|you rock)|thanks?|thank (?:you|u)|thx|tysm|ty|cheers|much appreciated|(?:that was |very |really |super |so )helpful|(?:great|good|nice) (?:job|work|answer|one)|you(?: ve)? helped|perfect|brilliant|lovely`,
    `(?:cool|leuk|prima|mooi|gaaf|fijn|super|tof|zalig|goed zo|goed om te weten|klinkt goed)(?= $)|dank(?: je| jullie| u)?(?: wel)?|dankje\\w*|bedankt|merci|thanks|(?:goed|super|fijn|top) (?:gedaan|geholpen|antwoord|zo)|(?:daar|hier) (?:heb|kan) ik (?:wat|iets) (?:aan|mee)|top|perfect|je hebt me (?:goed |echt )?geholpen`,
    `danke\\w*|dank (?:dir|euch)|vielen (?:lieben |herzlichen )?dank|(?:lieben|herzlichen|besten) dank|(?:cool|super|toll|geil|klasse|prima|schon|gut zu wissen|alles klar|klingt gut)(?= $)|merci|thx|(?:gut|super|toll) (?:gemacht|geholfen|antwort)|hast mir ${gap(2)}geholfen|(?:das )?hilft mir (?:sehr|echt|weiter)|perfekt`,
    `(?:cool|super|nickel|top|chouette|ca marche|ca roule|bon a savoir)(?= $)|merci\\w*|je (?:te|vous) remercie|(?:bien|bon|super) (?:joue|boulot|travail|reponse)|(?:tu m as|vous m avez|ca m a) (?:bien |vraiment |beaucoup )?aidee?|parfait|genial`,
    `(?:guay|mola|genial|estupendo|que bien|que guay|de acuerdo|bueno saberlo)(?= $)|gracias|grax|muchas gracias|mil gracias|te lo agradezco|(?:buen|gran) (?:trabajo|curro)|me (?:has ayudado|ha servido|sirve)|perfecto|genial`,
    `(?:bello|figo|ottimo|benissimo|va bene|d accordo|buono a sapersi|forte)(?= $)|grazie\\w*|ti ringrazio|(?:bravo|brava|ottimo lavoro|bel lavoro)|mi (?:hai|e stato) (?:aiutat\\w|utile)(?: molto| tanto)?|perfetto|gentilissim\\w`,
  )],
  ['bye', or(
    `bye\\w*|goodbye|see (?:you|ya|u)|cya|ttyl|good ?night|night night|nighty|sleep (?:well|tight)|off to bed|going to (?:bed|sleep)|talk (?:later|tomorrow|soon)|take care|catch you later|gotta go|i m off`,
    `doei\\w*|dag(?:je)?(?= $)|tot (?:ziens|morgen|later|straks|snel|de volgende)|slaap ?(?:wel|lekker|zacht)|welterusten|goede? ?nacht|(?:ga|ik ga) (?:nu )?(?:slapen|naar bed|pitten)|fijne avond|salukes|houdoe|ajuu\\w*|ciao(?= $)`,
    `tschuss\\w*|ciao(?= $)|bis (?:morgen|bald|spater|dann|dahin|die tage)|auf wiedersehen|gute nacht|schlaf (?:gut|schon)|(?:geh|gehe) (?:jetzt )?(?:schlafen|ins bett|pennen)|schonen (?:abend|tag|feierabend)|mach(?: s|s) gut|servus(?= $)`,
    `au revoir|a (?:bientot|plus|demain|la prochaine|tout a l heure)|bonne (?:nuit|soiree|journee|nuit a toi)|(?:je )?(?:vais )?(?:me coucher|au lit|dormir)(?= $)|ciao(?= $)|salut a plus|bisous|bye`,
    `adios\\w*|hasta (?:luego|manana|pronto|otra|la vista|la proxima)|buenas noches|(?:me voy|voy) a (?:dormir|la cama|sobar)|que descanses|nos vemos|chao|chau|venga hasta|cuidate|me piro`,
    `arrivederci|ciao ciao|a (?:domani|presto|dopo|piu tardi|risentirci)|buona ?(?:notte|serata|giornata)|notte(?= $)|(?:vado|me ne vado) a (?:dormire|letto|nanna)|ci (?:vediamo|sentiamo)|stammi bene|sogni d oro`,
  )],
  ['hello', or(
    `hi+|hey+|heya|hello+|helo|hiya|howdy|yo+|good (?:morning|afternoon|evening|day)|morning|evening|greetings|anybody (?:there|home)|anyone there|test(?:ing)?(?: test)*|merry christmas|happy (?:new year|holidays|easter)`,
    `hoi+|hallo+|hey+|hai|ha(?= (?:ask|viantra|$))|hee|yo+|goede ?(?:morgen|middag|avond|dag)|goei?e ?(?:morgen|middag|avond|dag)|dag (?:ask|viantra)|joe+|is daar iemand|iemand (?:daar|thuis)|test|(?:zalig|vrolijk|prettig) kerstfeest|gelukkig nieuwjaar|fijne feestdagen`,
    `hallo+|hi|hey+|moin(?: moin)?|servus|gruss (?:gott|dich)|gruezi|guten (?:morgen|tag|abend|rutsch)|na(?= $)|huhu|ist (?:da )?jemand (?:da)?|jemand (?:da|zuhause)|test|frohe weihnachten|frohes neues`,
    `bonjour|bonsoir|salut|slt|coucou|cc|hello|hey+|wesh|yo|allo|(?:y a|il y a) quelqu un|test|joyeux noel|bonne (?:annee|fetes)|bonnes fetes`,
    `hola+|ola+|buenas(?: (?:tardes|dias))?|buenos dias|hey+|ey|que hay|hay alguien(?: ahi)?|prueba|feliz (?:navidad|ano)|felices fiestas`,
    `ciao+|salve|ehi+|ehila|hey+|buongiorno|buonasera|buon (?:giorno|pomeriggio|natale|anno)|c e (?:qualcuno|nessuno)|prova|test|buone feste`,
  )],
];
/** What may stand beside a greeting without turning it into a question. */
export const FILLER = new Set(('ask viantra mate dude bro man buddy pal friend there you u ya so ok okay okey oke oki well right really very much a lot lots everyone everybody all again back bot robot dear x xx xxx im i m am off to bed the it is was that this for your help and then now just lol haha '
  + 'he hoor hee zeg jij je gij ge toch nou wel maar en ook even weer echt heel erg veel iedereen schat vriend allemaal voor de het hulp zijt een ben '
  + 'du dir mir mich euch ihr und na ja doch mal echt sehr viel alle leute mein freund fur die das hilfe schon alles liebe lieber hast '
  + 'toi tu vous et bah ben alors bien tout tous le monde beaucoup pour l aide mon ami super encore donc de la les '
  + 'tu y a todos por la el tio tia amigo amiga guapo guapa mucho muchas muy ayuda pues bueno vale venga eh todo que un crack eres de '
  + 'a tutti e ti tu la il per bello bella amico amica tanto tante mille molto allora dai senti scusa aiuto sei un grande di').split(' '));

// ---- jokes ---------------------------------------------------------------------

export const LAUGH = 'ha(?:ha)+h?|a?haha\\w*|he(?:he)+|hi(?:hi)+|ja(?:ja)+|je(?:je)+|ah(?:ah)+|eh(?:eh)+|lol+|lmao|rofl|mdr+|ptdr|xd+|lachen|knipoog|scherzo|ridere';
const PET = 'dog|cat|goldfish|hamster|parrot|rabbit|cactus|plant|hond|kat|goudvis|papegaai|konijn|plant|cavia|hund|katze|kater|goldfisch|papagei|hase|kaktus|pflanze|chien|chat|poisson rouge|perroquet|lapin|plante|perro|gato|gata|pez|loro|conejo|planta|cane|gatto|gatta|pesce rosso|pappagallo|coniglio|pianta|grandma|oma|opa|nonna|abuela|mamie';
const THING = 'toaster|fridge|printer|washing machine|dishwasher|microwave|kettle|alarm clock|vacuum|hoover|scale|scales|sofa|couch|bed|car|broodrooster|koelkast|printer|wasmachine|vaatwasser|magnetron|waterkoker|wekker|stofzuiger|weegschaal|zetel|bank|kuhlschrank|drucker|waschmaschine|spulmaschine|mikrowelle|wasserkocher|wecker|staubsauger|waage|grille pain|frigo|imprimante|lave linge|machine a laver|micro ondes|bouilloire|reveil|aspirateur|balance|canape|tostadora|nevera|impresora|lavadora|lavavajillas|microondas|despertador|aspiradora|bascula|sofa|tostapane|frigorifero|stampante|lavatrice|lavastoviglie|microonde|sveglia|aspirapolvere|bilancia|divano';
const ACTS_HUMAN = 'ate my|judges?|judging|laugh\\w*|lied|lies|sued?|sue|pays?|rent|vote\\w*|plotting|hates?|ignor\\w*|stares?|staring|looked at|talks?|told me|says|said|texted|divorc\\w*|quit|resigned|won|leaving little|messages|uitlach\\w*|lacht|lachen|oordeelt|huur|betaalt|kijkt|keek|haat|praat|zegt|zei|gewonnen|ontslag|schief angeguckt|angeguckt|angeschaut|verklagen|miete|zahlt|hasst|redet|sagt|gewonnen|gekundigt|juge\\w*|rit|loyer|paye|regarde|deteste|parle|gagne|demissionn\\w*|porter plainte|juzga|rie|riendo|alquiler|paga|mira|odia|habla|dice|ganado|denunciar\\w*|giudica|ride|ridendo|affitto|guarda|odia|parla|dice|vinto|denunciar\\w*';
export const JOKE = [
  ['tell', or(
    `(?:tell|give|know|got|say|want) ${gap(3)}(?:jokes?|pun|something funny|riddle)|make me laugh|another (?:joke|one)(?= $)|a joke(?: please| pls)?(?= $)|(?:your best|dad) jokes?|(?:any|got) (?:any |some )?(?:good |bad )?(?:puns?|jokes?|riddles?)|puns?(?= $)`,
    `(?:vertel|ken|weet|geef|zeg|heb) ${gap(4)}(?:mop|mopje|moppen|grap|grapje|raadsel|iets grappigs)|maak me aan het lachen|(?:nog )?een (?:mop|mopje|grap|grapje|raadsel)`,
    `(?:erzahl\\w*|kennst|kenn|sag|hast|gib) ${gap(4)}(?:witz\\w*|ratsel|was lustiges|etwas lustiges)|bring mich zum lachen|(?:noch )?(?:ein|einen|n|nen) (?:witz|flachwitz|ratsel)`,
    `(?:raconte\\w*|connais|dis|donne|fais|sors) ${gap(4)}(?:blagues?|devinette|un truc drole|une vanne)|fais moi rire|(?:une|autre) (?:blague|devinette|vanne)`,
    `(?:cuenta\\w*|sabes|dime|di|dame) ${gap(4)}(?:chistes?|adivinanza|algo gracioso|broma)|hazme reir|(?:un|otro) chiste`,
    `(?:racconta\\w*|conosci|dimmi|sai|dammi|fammi) ${gap(4)}(?:barzellett\\w|indovinell\\w|battut\\w|qualcosa di divertente)|fammi ridere|(?:una|un altra) barzelletta`,
  )],
  ['told', or(
    `knock knock|what do you call (?:a|an)|why (?:did|does|do|don t|can t) (?:the|a|an)? ?(?:chicken|skeletons?|scarecrow|scientists?|ghosts?|eggs?|bicycle|banana|tomato|cow|duck|elephants?|fish|cats?|dogs?)|how (?:many|do you) (?:elephants?|people|programmers|men|women|giraffes?|cats) (?:does it|fit|to change|do you need|can you)|walks? into a bar|would you rather|if (?:a|an|the|i) ${gap(6)}(?:does that (?:make|mean)|is \\w+ (?:a|an) \\w+|what (?:would|happens))|what did (?:the|one) ${gap(3)}say to|ur turn|get it(?= $)|yo mama|what(?: s| is) (?:brown|green|red|yellow|black|orange|blue|white) and|which came first|chicken or (?:the )?egg|pineapple ${gap(4)}pizza|is (?:a )?(?:hot ?dog|cereal) (?:a )?(?:sandwich|soup)|(?:a|two|three) (?:man|men|guys?|nuns?|priest|horse|duck|bear) (?:walk|walks|go|goes|enter|enters|are|is) (?:in|into|sitting|on)|two (?:muffins|fish|peanuts|snakes)`,
    `klop klop|(?:waarom|hoe) (?:kunnen|kan|steekt|stak|lopen|loopt|heeft|hebben|dragen|zijn) (?:een |de |het )?(?:kip|skelet\\w*|geraamte\\w*|olifant\\w*|vis|vissen|spook|spoken|koe|koeien|eend\\w*|banaan|tomaat|blondje\\w*|belg\\w*|hollander\\w*)|hoeveel (?:olifanten|giraffen|blondjes|belgen|hollanders|katten|mensen|smurfen|eenden) ${gap(3)}(?:in een|in|nodig)|het is (?:groen|geel|rood|blauw|wit|zwart|oranje) en|(?:t|het) is (?:groen|geel|rood|blauw|wit|zwart|oranje)|komt een ${gap(3)}(?:bij|binnen)|er (?:lopen|zitten|zit|loopt) ${gap(2)}(?:twee|2|een) ${gap(3)}(?:op|in|aan)|wat is het verschil tussen (?:mij|jou|een blondje|een politicus|mijn (?:baas|schoonmoeder))|jantje|raad(?: raad)?(?= $)|(?:zou|wat zou|wat heb) je liever|kip of (?:het |de )?ei|ananas ${gap(4)}pizza|wat is (?:bruin|groen|geel|rood|zwart|wit|blauw|klein) en|twee ${gap(2)}(?:lopen|zitten|zwemmen|komen) ${gap(3)}(?:woestijn|bar|cafe|tegen)|wat zegt (?:een|de|het) ${gap(3)}tegen|raad eens|snap je hem|zegt de ene`,
    `klopf klopf|(?:treffen|trafen) sich (?:zwei|2|drei|ein)|kommt ein ${gap(4)}(?:zum|in|in die|zu)|(?:geht|sitzt|sitzen|steht) ${gap(2)}(?:ein|eine|zwei) ${gap(3)}(?:zum arzt|in der bar|in die kneipe|auf (?:der|einer|einem))|was ist (?:orange|grun|gelb|rot|blau|weiss|schwarz|braun|klein) ${gap(1)}(?:und|geht|mit)|(?:warum|wie) ${gap(1)}(?:konnen|kann|ging|geht|haben|sind) ${gap(1)}(?:skelette|huhn|huhner|elefanten|elefant|fische|geister|enten|bienen|beamte|blondinen)|wie viele (?:elefanten|blondinen|beamte|programmierer|giraffen) ${gap(3)}(?:passen|braucht|in)|sagt der (?:eine|andere)|fritzchen|verstehst du(?= $)|(?:wurdest du|was wurdest du) lieber|huhn oder (?:das )?ei|ananas ${gap(4)}pizza|wie nennt man (?:ein|eine|einen)|was macht (?:ein|eine) ${gap(3)}(?:im|in|am|auf|auf dem)|geht ein ${gap(3)}(?:zum|in|ins)|was sagt (?:ein|der|die) ${gap(3)}(?:zum|zur)`,
    `toc toc|c est l histoire d|(?:pourquoi|pk|pq|pkoi) (?:les|un|une|le|la) (?:canards?|poules?|squelettes?|poissons?|elephants?|vaches?|plongeurs|belges|blondes?|fantomes?|girafes?|moutons?|chats?)|(?:combien (?:de|d)) (?:elephants?|blondes|belges|girafes|canards|chats) ${gap(3)}(?:dans|faut|pour)|quel est le comble|que dit (?:un|une) ${gap(3)}(?:a|qui)|(?:qu est ce qui|c est quoi qui) est (?:vert|jaune|rouge|bleu|petit)|(?:un|deux) ${gap(3)}(?:entre|rentrent|entrent) dans un bar|si (?:je|un|une|on) ${gap(6)}(?:est ce que ca|ca fait|est ce que je|combien)|carambar|monsieur et madame|toto|(?:tu preferes|tu prefererais|tu preferais) ${gap(6)}ou|(?:l oeuf|oeuf) ou la poule|la poule ou l oeuf|ananas ${gap(4)}pizza|(?:c est|y a) (?:un|deux|une) (?:mec|gars|type|fous?|belges?|blonde) ${gap(1)}(?:qui|dans)|que fait (?:un|une) ${gap(3)}(?:dans|quand|sur)|t en fais une`,
    `toc toc|van dos|(?:va|iba|entra|llega|esto es) un ${gap(3)}(?:al medico|a un bar|en un bar|y le dice|que va)|(?:por que|porque) (?:los|las|el|la) (?:esqueletos?|gallinas?|pollo|elefantes?|peces|pez|vacas?|fantasmas?|patos?|gatos?)|(?:cuant[oa]s) (?:elefantes|leperos|gatos|jirafas|personas) ${gap(3)}(?:caben|hacen falta|en un)|(?:que le dice|que hace|en que se parece|cual es el colmo) (?:un|una|el|de)|jaimito|(?:que )?(?:preferirias|prefieres) ${gap(6)}o|(?:el )?huevo o la gallina|la gallina o el huevo|pina ${gap(4)}pizza|(?:sabes|sabias|te sabes) (?:aquel|el del|el de)|(?:cual es el (?:animal|pez|santo|colmo))|si (?:los|las|el|la|un|una) ${gap(7)}(?:cuant[oa]s|por que|entonces|que pasa)|lo pillas(?= $)|se cae el del medio`,
    `toc toc|(?:cosa|che) (?:fa|fanno|dice|disse|ci fa) (?:un|una|due|il|la) ${gap(3)}(?:in|a|al|quando|sul)|qual e il colmo|(?:perche) (?:gli|le|i|il|la|un) (?:scheletr\\w|gallin\\w|elefant\\w|pesc\\w|mucc\\w|fantasm\\w|carabinier\\w|papere)|quanti (?:elefanti|carabinieri|gatti|giraffe) ${gap(3)}(?:ci stanno|servono|entrano|in)|pierino|(?:preferiresti|preferisci) ${gap(6)}o|(?:e nato prima|prima) l uovo o la gallina|l uovo o la gallina|ananas ${gap(4)}pizza|(?:sai|sapete) (?:perche|come si chiama|la differenza)|qual e l animale|(?:un uomo|un carabiniere|un tizio) entra|(?:ci sono|c e|entra) (?:un|due) ${gap(4)}(?:in un bar|dal medico|e un)|se (?:un|una|il|la|i|mangio|io) ${gap(6)}(?:allora|quanti|quante|cosa succede)|la sai(?: gia)?|l hai capita`,
  )],
  ['silly', or(
    `(?:my|the|mijn|mn|m n|onze|mein|meine|unser|unsere|mon|ma|mi|il mio|la mia|mio|mia|la|el) (?:${THING}) ${gap(5)}(?:${ACTS_HUMAN})`,
    `(?:my|the|mijn|mn|m n|onze|mein|meine|unser|unsere|mon|ma|mi|il mio|la mia|mio|mia|al mio|a mi) (?:${PET}) ${gap(5)}(?:${ACTS_HUMAN})`,
    `(?:peleado|discutido|ruzie|gestritten|argued|fight|fought|dispute|litigato) (?:con|met|mit|with|avec) (?:la|el|the|my|mijn|de|dem|der|meinem|meiner|il|mon|ma|mi|una) (?:${THING})`,
    'does (?:monday|the moon|my cat|a fish) know|lunedi lo sa|weet (?:maandag|een vis) (?:dat|dat hij)|weiss (?:der montag|ein fisch) dass|est ce que (?:le lundi|un poisson) sai\\w*|sabe (?:el lunes|un pez) que',
  )],
];

// ---- the rest of the world: sums, school, recipes, news ----------------------------

/** Asked about the place itself, so it stays a travel question ("where can I watch football in Milan"). */
export const KNOWLEDGE = [
  ['write', or(
    `(?:write|compose|draft) (?:me |us )?(?:a|an|my|some|the) ${gap(2)}(?:poem|song|rap|letter|speech|essay|story|email|cover letter|cv|resume|haiku|limerick|text|toast|blog)|(?:poem|rap|haiku) about`,
    `(?:schrijf|maak|verzin) (?:me |mij |eens )?(?:een|mijn|n) ${gap(2)}(?:gedicht\\w*|liedje|rap|brief|speech|essay|verhaal\\w*|mail|sollicitatiebrief|cv|toespraak|tekst)`,
    `(?:schreib\\w*|verfass\\w*|dichte) (?:mir |uns |mal )?(?:ein\\w*|mein\\w*|ne|nen) ${gap(2)}(?:gedicht|lied|rap|brief|rede|aufsatz|geschichte|mail|bewerbung|lebenslauf|text)`,
    `(?:ecris|ecrivez|redige|compose|invente) (?:moi |nous )?(?:un|une|mon|ma) ${gap(2)}(?:poeme|chanson|rap|lettre|discours|dissertation|histoire|mail|cv|texte)`,
    `(?:escribe\\w*|redacta\\w*|hazme|componme|inventa\\w*) ${gap(1)}(?:un|una|mi) ${gap(2)}(?:poema|cancion|rap|carta|discurso|redaccion|cuento|historia|correo|cv|curriculum|texto)`,
    `(?:scrivi\\w*|componi|inventa\\w*|fammi) (?:un|una|il mio|la mia) ${gap(2)}(?:poesia|canzone|rap|lettera|discorso|tema|storia|mail|cv|curriculum|testo)`,
  )],
  ['translate', or(
    `translat\\w+|how do you spell|(?:what does) ${gap(4)}mean(?: in \\w+)?(?= $)|(?:what s|whats|what is) (?:the )?(?:word for|meaning of)|(?:affect|effect) or (?:effect|affect)|(?:grammar|spelling|synonym\\w*|past tense|plural of)`,
    `vertaal\\w*|vertaling|hoe (?:schrijf|spel) je|wat betekent (?:het woord )?|(?:is het|schrijf je) ${gap(4)}(?:met een d|met een t|dt|of met)|(?:hoe zeg je|wat is) ${gap(5)}in het (?:engels|frans|duits|spaans|italiaans|nederlands)|(?:grammatica|synoniem\\w*|voltooid deelwoord|meervoud van|dt fout)`,
    `ubersetz\\w*|wie (?:schreibt|buchstabiert) man|was (?:bedeutet|heisst) ${gap(6)}(?:auf (?:deutsch|englisch|franzosisch|spanisch|italienisch))?|(?:grammatik|synonym\\w*|mehrzahl von|plural von|rechtschreibung|das oder dass|seit oder seid)`,
    `tradui\\w+|traduction|comment (?:on )?(?:ecrit|s ecrit|ca s ecrit|epelle)|(?:que|ca) (?:veut dire|signifie)|conjugue\\w*|passe simple|(?:grammaire|synonyme\\w*|pluriel de|participe passe|orthographe)`,
    `traduc\\w+|traduce\\w*|como se (?:escribe|deletrea)|que significa|(?:conjuga\\w*|gramatica|sinonimo\\w*|plural de|participio)|como se dice ${gap(4)}en (?:ingles|frances|aleman|espanol|italiano)`,
    `tradu[cz]\\w+|come si (?:scrive|sillaba)|(?:cosa|che) (?:vuol dire|significa)|(?:coniuga\\w*|grammatica|sinonim\\w|plurale di|participio passato|congiuntivo)|come si dice ${gap(4)}in (?:inglese|francese|tedesco|spagnolo|italiano)`,
  )],
  ['recipe', or(
    `recipes?|(?:how (?:do|long|to|much)) ${gap(4)}(?:bake|boil|fry|roast|cook|marinate|whisk|knead|defrost)|(?:eggs?|cake|bread|pasta|rice|chicken|sauce|dough|cookies|pancakes?) ${gap(4)}(?:recipe|oven|collapsed|burnt|runny|raw|minutes|too (?:salty|dry))|without (?:eggs|butter|flour|milk)|what (?:can|should) i cook|what s for dinner`,
    `recept\\w*|hoe (?:maak|bak|kook|braad) (?:je|ik)|hoe lang (?:moet|kook|bak|laat) ${gap(4)}(?:koken|bakken|ei|eieren|kip|rijst|pasta|oven)|(?:taart|cake|brood|saus|deeg|pannenkoek\\w*|eieren) ${gap(4)}(?:mislukt|ingezakt|klont\\w*|aangebrand|zonder|oven)|wat (?:eten we|zal ik koken|kook ik)`,
    `rezept\\w*|wie (?:mache|backe|koche|brate|macht|backt|kocht) (?:ich|man)|wie lange ${gap(4)}(?:kochen|backen|ei|eier|reis|nudeln|ofen|braten)|(?:\\w*kuchen|brot|sosse|teig|torte|eier) ${gap(5)}(?:eingefallen|zusammengefallen|klumpen|verbrannt|ohne|ofen|zu trocken)|was (?:soll ich|koche ich|gibt es) ${gap(2)}(?:kochen|heute|zu essen)`,
    `recettes?|comment (?:on )?(?:faire|fait|cuire|cuit|preparer|reussir) ${gap(3)}(?:gateau|crepes?|pates|riz|oeufs?|sauce|bechamel|mayonnaise|pain|poulet|tarte|quiche|pate)|(?:gateau|crepes|pain|sauce|pate|mayonnaise) ${gap(5)}(?:rate|retombe|grumeaux|brule|sans|four)|temps de cuisson|on mange quoi ce soir`,
    `recetas?|como (?:se )?(?:hago|hace|hacer|cocino|cocinar|frio|hornear) ${gap(3)}(?:tortilla|paella|arroz|pasta|huevos?|bizcocho|pan|salsa|bechamel|pollo|masa|croquetas|gazpacho|lentejas|tarta)|(?:bizcocho|tarta|arroz|masa|salsa) ${gap(5)}(?:hundido|grumos|quemado|sin|horno|pasado)|que (?:ceno|cocino|hago de cenar)`,
    `ricett[ae]|come si (?:fa|fanno|cucina|cuoce|prepara) ${gap(3)}(?:besciamella|carbonara|risotto|pasta|uova|uovo|torta|pane|sugo|tiramisu|pollo|impasto|crema|lasagn\\w|frittata|ragu|pizza)|(?:torta|pane|crema|impasto|sugo) ${gap(5)}(?:sgonfiat\\w|grumi|bruciat\\w|senza|forno)|cosa (?:cucino|mangiamo|preparo)|senza grumi`,
  )],
  ['code', or(
    `(?:python|javascript|typescript|java|html|css|sql|php|c\\+\\+|excel|spreadsheet|vlookup|regex|github|linux|windows \\d+|powerpoint|photoshop|minecraft|playstation|xbox)|(?:my|the) (?:laptop|computer|pc|printer|router|phone|iphone|tv|keyboard|mouse) ${gap(4)}(?:broken|slow|offline|won t|doesn t|crash\\w*|frozen|stuck|jammed)|(?:error|bug) (?:in|code|message)`,
    `(?:mijn|mn|m n|de) (?:laptop|computer|pc|printer|router|gsm|telefoon|tv|toetsenbord) ${gap(4)}(?:kapot|traag|doet|werkt|start|vast|stuk)|foutmelding|programmeren|formule in`,
    `(?:mein|der|das) (?:laptop|computer|pc|drucker|router|handy|fernseher|tastatur|rechner) ${gap(4)}(?:kaputt|langsam|geht|funktioniert|startet|hangt)|fehlermeldung|programmier\\w+`,
    `(?:mon|ma|l|le) (?:ordi|ordinateur|pc|imprimante|box|telephone|tele|clavier) ${gap(4)}(?:plante|lent\\w*|marche|fonctionne|bloque|rame|casse)|message d erreur|programmer en|coder en`,
    `(?:mi|el|la) (?:portatil|ordenador|pc|impresora|router|movil|tele|teclado) ${gap(4)}(?:roto|lento|va|funciona|arranca|colgado|cuelga)|mensaje de error|programar en`,
    `(?:il mio|la mia|il|la) (?:portatile|computer|pc|stampante|router|telefono|cellulare|tv|tastiera) ${gap(4)}(?:rott\\w|lent\\w|va|funziona|parte|bloccat\\w)|messaggio di errore|programmare in`,
  )],
  ['money', or(
    `bitcoin|ethereum|crypto\\w*|stock (?:market|price|exchange)|(?:tesla|apple|nvidia) (?:shares?|stock)|invest(?:ing|ment)? (?:my|in)|mortgages?|interest rates?|tax (?:return|declaration)|(?:my )?salary|pension|lottery numbers|inflation`,
    `(?:beurs|aandelen|beleggen|hypotheek|rente|belastingaangifte|belastingen|pensioen|loon|lottocijfers|inflatie)`,
    `(?:aktien?|borse|\\w*hypothek|zinsen|steuererklarung|steuern|rente|gehalt|lottozahlen|inflation|kredit)`,
    `(?:la bourse|actions en bourse|credit immobilier|taux d interet|declaration d impots|impots|retraite|salaire|numeros du loto)`,
    `(?:la bolsa|acciones|hipotecas?|euribor|tipos de interes|declaracion de la renta|impuestos|pension|salario|sueldo|numeros de la loteria)`,
    `(?:la borsa|azioni|mutuo|tassi|dichiarazione dei redditi|tasse|pensione|stipendio|numeri del lotto)`,
  )],
  ['sport', or(
    `who (?:won|wins|scored|is winning|will win|plays?|lost)|(?:champions league|premier league|world cup|europa league|super bowl|la liga|bundesliga|serie a|formula (?:1|one)|grand slam|wimbledon|ballon d or|offside|penalt\\w+)|(?:what was|final|latest) ${gap(2)}score|(?:did|do) ${gap(3)}(?:win|lose|play) (?:last night|yesterday|today|tonight)|(?:messi|ronaldo|mbappe|haaland|verstappen|federer|nadal|djokovic|hamilton|sinner|alcaraz)`,
    `wie (?:heeft|won|wint|scoorde|speelt|is kampioen) ${gap(4)}(?:gewonnen|gescoord|gisteren|vanavond|titel|tour|beker|wk|ek)?|(?:uitslag|stand) (?:van|in)|(?:ajax|feyenoord|psv|anderlecht|club brugge|rode duivels) ${gap(3)}(?:gespeeld|gewonnen|verloren|gisteren|vanavond)|(?:eredivisie|tour de france|buitenspel)`,
    `wer hat ${gap(5)}(?:gewonnen|gespielt|geschossen|verloren)|wie hat ${gap(3)}(?:gespielt|gewonnen)|(?:wer wird|deutscher) meister|(?:bundesliga|dfb|weltmeister\\w*|abseits|tabelle)|(?:bayern|bvb|dortmund|schalke) ${gap(3)}(?:gespielt|gewonnen|verloren|gestern)`,
    `qui (?:a|va) (?:gagne\\w*|marque|remporte\\w*|perdu)|(?:score|resultat) (?:du|de|d) (?:match|hier|psg|om|france)|(?:le )?(?:psg|l om|les bleus) ${gap(3)}(?:gagne|joue|perdu|hier)|(?:ligue 1|coupe du monde|hors jeu|ballon d or)`,
    `quien (?:gano|ha ganado|gana|marco|jugo|va ganando)|(?:como|cuanto) (?:quedo|quedaron|va|ha quedado) ${gap(2)}(?:clasico|partido|madrid|barca|atletico|betis|sevilla|derbi)|(?:la liga|mundial|champions|fuera de juego|balon de oro)|(?:el )?clasico`,
    `chi (?:ha vinto|vince|vincera|ha segnato|gioca|ha perso)|(?:quanto|come) (?:ha fatto|e finita|sono finite) ${gap(3)}(?:partita|juve|inter|milan|roma|napoli|derby)?|(?:serie a|champions|mondiali|scudetto|fuorigioco|pallone d oro|sanremo)`,
  )],
  ['news', or(
    `(?:who|what) (?:is|s|was) ${gap(2)}(?:the )?${gap(2)}(?:president|prime minister|chancellor|king|queen|mayor|pope|ceo) (?:of|in|right)|(?:what (?:happened|s happening|s going on)|any news|latest news|the news|breaking news)|(?:elections?|parliament|minister) ${gap(3)}(?:result\\w*|yesterday|won|today|said)|(?:how old is|is) (?!the |it |this |that )${gap(2)}(?:still alive|dead|married to)|weather forecast for tomorrow`,
    `wie is ${gap(3)}(?:premier|president|koning|koningin|minister|burgemeester|paus|bondskanselier)|(?:wat is er|wat) ${gap(2)}(?:gebeurd|aan de hand) (?:gisteren|vandaag|in)|(?:het|laatste) nieuws|(?:verkiezingen|parlement|kamer) ${gap(3)}(?:gisteren|uitslag|vandaag)|leeft ${gap(3)}nog(?= $)`,
    `wer ist ${gap(3)}(?:prasident\\w*|bundeskanzler\\w*|kanzler\\w*|konig\\w*|minister\\w*|burgermeister\\w*|papst)|was (?:ist|war) ${gap(2)}(?:gestern|heute) ${gap(3)}(?:passiert|los)|(?:die|neueste) nachrichten|(?:wahlen?|bundestag) ${gap(3)}(?:gestern|ergebnis\\w*|heute)|lebt ${gap(3)}noch(?= $)`,
    `(?:qui est|c est qui) ${gap(2)}(?:president\\w*|premier ministre|roi|reine|ministre|maire|pape|chancelier)|(?:il s est|qu est ce qu il s est|qu est ce qui s est) passe (?:quoi|hier|aujourd hui|ce matin)|(?:les|dernieres) (?:infos|actus|nouvelles)|(?:elections|assemblee|senat) ${gap(3)}(?:hier|resultats?|aujourd hui)?`,
    `quien es ${gap(3)}(?:president\\w|rey|reina|ministr\\w|alcalde\\w*|papa|canciller)|que (?:ha pasado|paso|pasa) (?:ayer|hoy|en (?:el congreso|las noticias))|(?:las|ultimas) noticias|(?:elecciones|congreso) ${gap(3)}(?:ayer|resultado\\w*|hoy)|sigue vivo`,
    `chi e ${gap(3)}(?:president\\w|premier|re|regina|ministr\\w|sindaco|papa|cancelliere)|(?:cosa|che) (?:e successo|succede) ${gap(2)}(?:ieri|oggi|in parlamento)|(?:le|ultime) notizie|(?:elezioni|parlamento) ${gap(3)}(?:ieri|risultat\\w|oggi)|(?:e )?ancora vivo`,
  )],
  ['math', or(
    `square root|percent of|\\d+ (?:plus|times|minus|divided by|multiplied by) \\d+|(?:two|three|four|five|six|seven|eight|nine|ten|twelve) (?:plus|times|minus|divided by) \\w+|(?:solve|calculate|equation|algebra|integral|derivative|pythagoras|triangle|circumference|cubic met(?:er|re)|convert \\d+)|(?:area|volume|radius) of (?:a|the) (?:circle|square|sphere|triangle|cube)`,
    `(?:vierkants)?wortel (?:van|uit)|procent van|\\d+ (?:plus|keer|maal|min|gedeeld door) \\d+|(?:bereken|vergelijking|algebra|pythagoras|driehoek|omtrek|oppervlakte van|kubieke meter|hoeveel liter)`,
    `wurzel (?:aus|von)|prozent von|\\d+ (?:plus|mal|minus|geteilt durch) \\d+|(?:berechne|gleichung|algebra|pythagoras|dreieck|umfang|flache von|kubikmeter|wie viel liter|ableitung)`,
    `racine carree|pour ?cent de|\\d+ (?:plus|fois|moins|divise par) \\d+|(?:calcule|equation|algebre|pythagore|triangle|perimetre|metre cube|combien de litres|derivee)`,
    `raiz cuadrada|por ciento de|\\d+ (?:mas|por|menos|entre|dividido) (?:entre )?\\d+|(?:calcula|ecuacion|algebra|pitagoras|triangulo|area del|perimetro|metro cubico|cuantos litros|derivada|formula del)`,
    `radice quadrata|per cento di|\\d+ (?:piu|per|meno|diviso) \\d+|quanto fa|(?:calcola|equazione|algebra|pitagora|triangolo|area del|perimetro|metro cubo|quanti litri|derivata|formula del)`,
  )],
  ['health', or(
    `ibuprofen|paracetamol|antibiotics?|(?:dose|dosage|side effects?) of|symptoms?|(?:headache|fever|rash|sore throat|toothache|stomach ache|pregnancy test)|(?:is it|am i) (?:contagious|infected)`,
    `ibuprofen|paracetamol|antibiotica|bijwerkingen|(?:hoofdpijn|koorts|uitslag|keelpijn|kiespijn|buikpijn|zwangerschapstest)|besmettelijk`,
    `ibuprofen|paracetamol|antibiotik\\w*|nebenwirkungen|(?:kopfschmerzen|fieber|ausschlag|halsschmerzen|zahnschmerzen|bauchschmerzen|schwangerschaftstest)|ansteckend`,
    `ibuprofene|doliprane|paracetamol|antibiotiques?|effets secondaires|(?:mal de tete|mal de gorge|mal aux dents|mal au ventre|fievre|boutons|test de grossesse)|contagieu\\w+|angine`,
    `ibuprofeno|paracetamol|antibioticos?|efectos secundarios|(?:dolor de (?:cabeza|garganta|muelas|barriga)|fiebre|sarpullido|test de embarazo)|contagios\\w`,
    `ibuprofene|tachipirina|paracetamolo|antibiotic[oi]|effetti collaterali|(?:mal di (?:testa|gola|denti|pancia)|febbre|sfogo|test di gravidanza)|contagios\\w`,
  )],
  ['school', or(
    `(?:what|which)(?: s| is)? (?:city is )?the capital (?:city )?of|what (?:time|day) is it|homework|my (?:essay|exam|thesis|assignment)|for (?:school|class|my (?:exam|test|essay))|explain ${gap(5)}(?:like|to me|simply|theory|works?)|photosynthesis|(?:who (?:wrote|painted|invented|discovered|composed|directed|sang|sings))|when (?:was|did) ${gap(3)}(?:battle|war|born|invented|die|revolution|world war)|what year|summar\\w+ (?:of|the|this)|(?:difference between) (?:a|an) \\w+ and (?:a|an) |(?:which|what) (?:planet|element|animal)|(?:capital of (?:australia|brazil|mongolia))|dna|atoms?|periodic table|dinosaurs?|(?:how (?:many|fast|big|far|tall|heavy|old) (?:is|are|does|do|legs)) ${gap(2)}(?:the )?(?:moon|sun|earth|spiders?|cheetah|light|universe|whales?|giraffes?|legs)|why is (?:the )?(?:sky|sea|grass|blood)`,
    `wat is de hoofdstad van|(?:hoe laat|welke dag) is het|huiswerk|(?:toets|examen|proefwerk|spreekbeurt|werkstuk|scriptie) ${gap(3)}(?:morgen|help|over|voor)|leg ${gap(5)}uit|fotosynthese|wie (?:schreef|schilderde|bedacht|ontdekte|zingt|zong)|wanneer (?:was|begon|eindigde) ${gap(3)}(?:slag|oorlog|revolutie|wereldoorlog)|in welk jaar|samenvatting (?:van|over)|verschil tussen een \\w+ en een|welke planeet|(?:hoeveel poten|hoe (?:ver|groot|zwaar|snel)) ${gap(3)}(?:maan|zon|aarde|spin|giraf|licht)|waarom is (?:de|het|gras) ?(?:lucht|hemel|zee|gras)?`,
    `(?:was|wie) (?:ist|heisst) die hauptstadt|(?:wie spat|welcher tag) ist (?:es|heute)|hausaufgabe\\w*|(?:klausur|klassenarbeit|referat|hausarbeit|abi|prufung) ${gap(3)}(?:morgen|hilfe|uber|fur)|erklar\\w*|fotosynthese|photosynthese|wer (?:schrieb|hat ${gap(4)}(?:geschrieben|gemalt|erfunden|entdeckt|komponiert|gesungen))|wann (?:war|begann|endete) ${gap(3)}(?:schlacht|krieg|revolution|weltkrieg)|in welchem jahr (?:war|wurde|ist)|zusammenfassung|unterschied zwischen (?:einem|einer) \\w+ und|welcher planet|(?:wie viele beine|wie (?:weit|gross|schwer|schnell)) ${gap(3)}(?:mond|sonne|erde|spinne|licht)|warum ist (?:der himmel|das meer|gras)`,
    `(?:quelle est|c est quoi) la capitale|(?:il est )?quelle heure (?:est il|il est)|quel jour on est|(?:devoirs|dissertation|expose|bac de|controle de|partiel)|explique\\w*|photosynthese|qui (?:a|chante) (?:ecrit|peint|invente|decouvert|compose|realise|chante|cette|la chanson)|quand (?:a eu lieu|etait|a commence) ${gap(3)}(?:bataille|guerre|revolution)|en quelle annee|resume\\w* (?:de|du|moi|le|la)|difference entre un\\w* \\w+ et un|quelle planete|combien de pattes|pourquoi le ciel`,
    `cual es la capital|que (?:hora|dia) es|deberes|(?:examen|trabajo|redaccion) (?:de|para) (?:clase|historia|mates|lengua|manana)|para clase|pa clase|explica\\w*|fotosintesis|quien (?:escribio|pinto|invento|descubrio|compuso|canta)|(?:cuando|en que ano) (?:fue|empezo|termino) ${gap(3)}(?:batalla|guerra|revolucion)|resum\\w+ (?:de|del|el)|diferencia entre un\\w? \\w+ y un|que planeta|cuantas patas|por que el (?:cielo|mar)|circulo`,
    `qual e la capitale|che (?:ore sono|ora e|giorno e)|compiti|(?:verifica|esame|tema|interrogazione|tesi) (?:di|su|per|domani)|spiega\\w*|fotosintesi|chi ha (?:scritto|dipinto|inventato|scoperto|composto|cantato)|(?:quando|in che anno) (?:fu|e stata|e iniziata) ${gap(3)}(?:battaglia|guerra|rivoluzione)|riassunt\\w+|differenza tra un\\w? \\w+ e un|(?:quale|che) pianeta|quante zampe|perche il (?:cielo|mare)`,
  )],
  ['home', or(
    `(?:how (?:do|can) i|how to|get) ${gap(3)}(?:unclog|fix|repair|clean|remove|descale|sew|iron|paint|get rid of|hang|change) (?:my|a|the|an|\\w+ stains?) ${gap(2)}(?:sink|toilet|washing machine|stains?|tap|bike tyre|shirt|wall|tyre|ants|mould|drain|oven|filter|light|diaper|nappy)?|(?:movie|film|series|show|book|song|game|podcast) (?:recommendation|should i (?:watch|read|play)|to (?:watch|read) tonight)|what should i (?:watch|read|wear|name|call)|horoscope|zodiac|i m a (?:virgo|leo|scorpio|taurus)|(?:lose|gain) weight|gift (?:idea|for)|baby names?`,
    `(?:hoe (?:krijg|maak|herstel|repareer|verwijder|vervang)) (?:je|ik) ${gap(4)}(?:schoon|vlek\\w*|verstopt\\w*|weg|los|gootsteen|band|kraan|wasmachine|afvoer)|vlekken|(?:film|serie|boek|podcast) (?:aanraden|tip|kijken|lezen)|welke (?:film|serie|boek) |wat (?:zal|moet) ik (?:kijken|lezen|aandoen)|horoscoop|sterrenbeeld|afvallen|cadeau (?:voor|idee)|babynaam|babynamen`,
    `wie (?:bekomme|kriege|repariere|entferne|reinige|flicke|wechsle) ich ${gap(5)}(?:raus|weg|sauber|flecken?|abfluss|fahrrad|wasserhahn|waschmaschine|schimmel|reifen)?|(?:rotwein)?flecken|(?:film|serie|buch|podcast) ?tipp|welche(?:n|s)? (?:film|serie|buch) |was soll ich (?:schauen|gucken|lesen|anziehen)|horoskop|sternzeichen|abnehmen|geschenk\\w* (?:fur|idee)|babynamen?`,
    `comment (?:je |on )?(?:enlever|nettoyer|reparer|deboucher|changer|detartrer|enleve|nettoie|repare|debouche) (?:une|un|le|la|l|mon|ma|des) ${gap(2)}(?:taches?|evier|toilettes?|robinet|machine|pneu|four|moisissures?|ampoule)?|(?:quel|quelle) (?:film|serie|livre) |(?:un|une) (?:film|serie|livre) (?:a|pour) (?:regarder|lire|ce soir)|horoscope|signe astrologique|perdre du poids|maigrir|idee cadeau|cadeau pour|prenoms?`,
    `como (?:quito|limpio|arreglo|desatasco|cambio|elimino|quitar|limpiar|arreglar|desatascar) (?:una|un|el|la|las|los|mi) ${gap(2)}(?:manchas?|fregadero|vater|grifo|lavadora|rueda|horno|moho|bombilla)|(?:que|una|un) (?:peli|pelicula|serie|libro) (?:veo|me recomiendas|para|leo)|que me pongo|horoscopo|signo del zodiaco|adelgazar|perder peso|regalo para|idea de regalo|nombres? (?:de|para) (?:bebe|mi (?:perro|gato|hijo|hija))`,
    `come (?:tolgo|pulisco|riparo|sturo|cambio|elimino|togliere|pulire|riparare|sturare) (?:una|un|il|la|le|i|l) ${gap(2)}(?:macchi[ae]|lavandino|water|rubinetto|lavatrice|gomma|forno|muffa|lampadina)|(?:che|quale|un|una) (?:film|serie|libro) (?:guardo|mi consigli|da|leggo)|cosa mi metto|oroscopo|segno zodiacale|dimagrire|perdere peso|regalo per|idea regalo|nom[ei] per (?:il|la|un) (?:cane|gatto|bambin\\w|figli\\w)`,
  )],
];

// ---- a person with a day ----------------------------------------------------------

const ANIMAL_OR_KIN = '(?:dog|cat|gran|grandma|grandpa|granddad|dad|father|mum|mom|mother|brother|sister|friend|husband|wife|horse|rabbit|hond|kat|oma|opa|vader|moeder|broer|zus|vriend|vriendin|man|vrouw|paard|konijn|hund|katze|kater|vater|mutter|bruder|schwester|freund|freundin|mann|frau|pferd|chien|chienne|chat|chatte|grand mere|grand pere|mamie|papi|pere|mere|frere|soeur|ami|amie|mari|femme|perro|perra|gato|gata|abuela|abuelo|padre|madre|hermano|hermana|amigo|amiga|marido|mujer|cane|gatto|gatta|nonna|nonno|papa|mamma|fratello|sorella|amico|amica|marito|moglie)';
const DIED = '(?:died|passed away|passed|is dead|was put down|overleden|gestorven|dood|doodgegaan|ingeslapen|gestorben|verstorben|tot|eingeschlafert|mort|morte|decede\\w*|parti\\w* (?:hier|cette)|muerto|muerta|murio|fallecid\\w|fallecio|morto|morta|mancat\\w|venut\\w a mancare|se n e andat\\w)';
export const PERSONAL = [
  ['setback', or(
    `(?:got|been|was|i m|just got) (?:fired|sacked|laid off|made redundant|evicted|rejected|turned down)|lost my job|(?:failed|flunked|bombed) (?:my|the|an)|didn t get (?:the|in)|(?:broke|sprained|twisted) my (?:leg|arm|ankle|foot|wrist|toe)|(?:i m|i am|im|feeling|got the) (?:sick|ill|flu|poorly|broke|skint)|have (?:the flu|a cold|covid)`,
    `(?:ontslagen|baan kwijt|gezakt|gebuisd|niet geslaagd|afgewezen)|(?:mijn|m n|mn) (?:been|arm|enkel|voet|pols|teen) (?:gebroken|verstuikt|verzwikt)|(?:ben|voel me) (?:zo |echt |heel )?(?:ziek|blut|grieperig|platzak)|(?:heb|al) ${gap(2)}(?:griep|corona|verkouden)`,
    `(?:gekundigt|gefeuert|entlassen|job verloren|durchgefallen|absage bekommen|abgelehnt worden)|(?:mir|mein|meinen) ${gap(3)}(?:bein|arm|fuss|knochel|handgelenk) (?:gebrochen|verstaucht)|(?:bin|liege) ${gap(2)}(?:krank|pleite|blank|erkaltet)|(?:hab|habe) ${gap(2)}(?:grippe|corona|schnupfen)`,
    `(?:me suis fait|on m a|j ai ete) (?:virer?|licencier?|licenciee?|recaler?|refusee?)|perdu mon (?:boulot|travail|job|emploi)|rate (?:mon|mes|le|l) ${gap(1)}(?:exam\\w*|bac|permis|concours|entretien)|(?:casse|foule) (?:la|le|un) (?:jambe|bras|cheville|pied|poignet)|(?:je suis|suis) (?:malade|fauchee?|enrhumee?|a decouvert)|j ai la (?:grippe|creve)`,
    `(?:me han|han) (?:despedido|echado|suspendido|rechazado)|(?:perdido|he perdido) (?:mi|el) (?:trabajo|curro|empleo)|(?:he )?suspendido (?:el|la|todo|mi)|(?:roto|torcido) (?:la|el|un) (?:pierna|brazo|tobillo|pie|muneca)|estoy (?:mal\\w|enferm\\w|sin blanca|pelad\\w|resfriad\\w|en paro)|tengo (?:la )?(?:gripe|covid)`,
    `(?:mi hanno|sono stat\\w) (?:licenziat\\w|bocciat\\w|scartat\\w|rifiutat\\w|mandat\\w via)|perso il (?:lavoro|posto)|(?:mi sono|ho) (?:rotto|slogat\\w|storto) (?:la|il|una|un) (?:gamba|braccio|caviglia|piede|polso)|(?:sono|sto) (?:malat\\w|al verde|raffreddat\\w|male)(?= $)|ho (?:l )?(?:influenza|il raffreddore|il covid)|bocciat\\w (?:all|a)`,
  )],
  ['hungry', or(
    '(?:i m|im|so|i am) (?:hungry|starving|thirsty)|(?:craving|dying for) (?:pizza|chocolate|a burger|sushi)', '(?:heb|zo n|veel) (?:honger|dorst|trek)|sterf van de honger', '(?:hab|habe|so) (?:viel |grossen )?(?:hunger|durst)|bin hungrig|verhunger\\w*', '(?:j ai|trop|tres) (?:la dalle|faim|soif)|creve de faim', '(?:tengo|que|mucha) (?:hambre|sed)|muert\\w de hambre', '(?:ho|che|tanta) (?:fame|sete)|muoio di fame',
  )],
  ['grief', or(
    `(?:my|mijn|mn|m n|onze|mein|meine|unser|unsere|mon|ma|notre|mi|nuestr\\w|mio|mia|il mio|la mia|il nostro) (?:beloved |sweet |kleine |liebe |old )?${ANIMAL_OR_KIN} ${gap(4)}${DIED}`,
    `(?:se me ha muerto|se me murio) (?:el|la|mi) ${ANIMAL_OR_KIN}|(?:mi e|m e|ci e) mort\\w (?:il|la|mio|mia) ?${ANIMAL_OR_KIN}|(?:se me ha muerto|se murio|ha muerto|murio|se ha muerto|e morto|e morta|ho perso|perdi a|he perdido a|j ai perdu|i lost|ik verloor|ik ben (?:mijn|m n)) (?:mi|mio|mia|il mio|la mia|mon|ma|my|mijn|m n) ${ANIMAL_OR_KIN}`,
    'funeral (?:tomorrow|today|yesterday)|begrafenis (?:morgen|vandaag|gisteren)|beerdigung (?:morgen|heute|gestern)|enterrement (?:demain|hier|aujourd hui)|(?:funeral|entierro) (?:manana|hoy|ayer)|funerale (?:domani|oggi|ieri)',
  )],
  ['good', or(
    `(?:passed|aced|nailed) (?:my|the|all my) ${gap(2)}(?:exams?|test|driving test|finals|course|interview)|got (?:the|a|my) (?:job|promotion|raise|degree|diploma|licen[cs]e|dream job)|(?:i|we) (?:won|graduated|got engaged|got married|bought a house)|(?:i m|we re|she s|my wife is) (?:pregnant|engaged|expecting)|(?:my )?(?:son|daughter|baby|kid) (?:was born|took|said|passed|got|just)|(?:adopted|got) (?:a|my first) (?:dog|cat|puppy|kitten)|best day|so happy|good news|i did it|(?:she|he) said yes|got (?:in|accepted) (?:to|into)|proposed to me|paid off my`,
    `(?:geslaagd|\\w*examen ${gap(2)}gehaald|rijbewijs gehaald|gehaald is gehaald|afgestudeerd|diploma (?:gehaald|binnen)|promotie (?:gekregen|gemaakt)|nieuwe baan|opslag gekregen|zwanger|verloofd|(?:ben|zijn) (?:papa|mama|oma|opa) geworden|eerste stapjes|eerste woordje|gewonnen|huis gekocht|puppy|kitten|goed nieuws|dolblij|zo blij)`,
    `(?:bestanden|prufung geschafft|abi geschafft|fuhrerschein (?:bestanden|geschafft)|abschluss (?:geschafft|in der tasche)|befordert|neuen job bekommen|zusage bekommen|gehaltserhohung|schwanger|verlobt|(?:papa|mama|oma|opa|onkel|tante) geworden|erste schritte|ersten schritte|gewonnen|haus gekauft|welpen?|gute nachricht\\w*|so glucklich|mega happy)`,
    `(?:j ai|on a|elle a|il a) ${gap(2)}(?:reussi|eu) (?:mon|mes|le|son|l) ${gap(1)}(?:exam\\w*|bac|permis|concours|partiels|diplome)|(?:decroche|trouve|eu) (?:le|un|mon) (?:job|cdi|boulot|poste)|promotion|augmentation|enceinte|fiancee?s?|(?:suis|devenue?) (?:papa|maman|tonton|tata|mamie)|premiers pas|premier mot|(?:j ai|on a) gagne|achete (?:une|la) maison|bonne nouvelle|trop (?:content\\w*|heureu\\w*)|adopte un\\w*`,
    `(?:he|hemos|ha) ${gap(1)}(?:aprobado|sacado) ${gap(3)}(?:examen|carnet|selectividad|oposicion\\w*|todo|curso)?|(?:me han|me) (?:ascendido|subido el sueldo|cogido|contratado)|nuevo trabajo|embarazada|prometid\\w|(?:soy|voy a ser) (?:padre|madre|abuel\\w|ti\\w)|primeros pasos|primera palabra|(?:he|hemos) ganado|comprado (?:una|la) casa|buenas noticias|(?:muy|super|tan) (?:feliz|content\\w)|adoptado (?:un|una)`,
    `(?:ho|abbiamo|ha) ${gap(1)}(?:passato|superato|preso) ${gap(1)}(?:l |la |il |un )?(?:esame|esami|patente|maturita|concorso|laurea|promozione|aumento)|(?:mi sono|si e) laureat\\w|promoss\\w|nuovo lavoro|(?:sono )?incinta|fidanzat\\w ufficialmente|(?:sono|sto per diventare|diventat\\w) (?:papa|mamma|nonn\\w|zi\\w)|primi passi|prima parola|(?:ho|abbiamo) vinto|comprato casa|buone notizie|(?:cosi|troppo|super) (?:felice|content\\w)|adottato un\\w?`,
  )],
  ['birthday', or(
    `(?:it s|its|today is|tomorrow is|happy) ${gap(2)}(?:my )?(?:birthday|bday)|my (?:birthday|bday|\\d+(?:th|st|nd|rd) birthday)|(?:i m|i) (?:turn(?:ed|ing)?|just turned) (?:\\d+|forty|fifty|thirty)|(?:\\d+|forty|fifty|thirty) (?:today|tomorrow)(?= $)`,
    `(?:ben|word|is) ${gap(2)}(?:vandaag |morgen )?jarig|(?:mijn|m n|mn) verjaardag|(?:ik )?(?:word|ben) (?:vandaag|morgen|net) (?:\\d+|dertig|veertig|vijftig)`,
    `(?:hab|habe|hat) ${gap(2)}(?:heute |morgen )?geburtstag|mein (?:\\d+ )?geburtstag|(?:werde|bin) (?:heute|morgen|gerade) (?:\\d+|dreissig|vierzig|funfzig)(?: geworden)?`,
    `(?:c est|demain c est) mon (?:anniversaire|anniv)|mon (?:anniversaire|anniv)|(?:j ai|je fete mes|je viens d avoir) ${gap(1)}(?:\\d+|trente|quarante|cinquante) ans (?:aujourd hui|demain)|(?:je fete|j ai eu) mes \\d+ ans`,
    `(?:es|manana es) mi cumple\\w*|mi cumple\\w*|(?:hoy |manana )?(?:cumplo|hago) (?:\\d+|treinta|cuarenta|cincuenta)`,
    `(?:e|domani e) il mio compleanno|il mio compleanno|(?:oggi |domani )?(?:compio|faccio) (?:\\d+|trent|quarant|cinquant)\\w*(?: anni)?`,
  )],
  ['love', or(
    `my ex\\w*|(?:broke up|dumped me|ghosted|cheated on|heartbr\\w+|divorc\\w+|(?:left|leaving) me|stood me up|unrequited)|(?:in love with|crush on|first date|tinder|bumble|hinge|swiped)|still single|third wheel`,
    `(?:mijn|mn|m n) ex\\w*|(?:heeft het uitgemaakt|(?:het is|t is) uit|gedumpt|geghost|vreemdgegaan|gebroken hart|liefdesverdriet|gescheiden|scheiding)|verliefd|eerste date|tinder|nog steeds (?:single|vrijgezel)`,
    `mein(?:e|em|en|er)? ex\\w*|(?:schluss gemacht|verlassen worden|hat mich verlassen|geghostet|betrogen|liebeskummer|gebrochenes herz|scheidung|getrennt)|verliebt|erstes date|tinder|immer noch single`,
    `mon ex|mon ex copain|ma ex|(?:m a (?:largue\\w*|quitte\\w*|ghoste\\w*|trompe\\w*|plaque\\w*)|rupture|coeur brise|chagrin d amour|divorce\\w*|on s est (?:separes?|quittes?))|amoureu\\w+|premier rdv|premier rencard|tinder|toujours celibataire`,
    `mi ex\\w*|(?:me ha (?:dejado|puesto los cuernos|hecho ghosting)|me dejo (?:mi|por|plantad\\w)|ruptura|corazon roto|mal de amores|divorci\\w+|hemos roto|hemos cortado)|enamorad\\w|primera cita|tinder|sigo solter\\w`,
    `(?:il mio|la mia|mia|mio) ex|(?:mi ha (?:lasciat\\w|mollat\\w|tradit\\w|ghostat\\w)|cuore (?:spezzato|infranto)|pene d amore|divorzi\\w+|ci siamo (?:lasciati|mollati))|innamorat\\w|primo appuntamento|tinder|ancora single`,
  )],
  ['nervous', or(
    `(?:so |really |mega |super )?(?:nervous|anxious|stressed|scared) ${gap(3)}(?:about|for|exam|interview|tomorrow|presentation|work|today)?|first day (?:at|of|in) (?:my |the )?(?:new )?(?:job|work|school|uni)|(?:exam|interview|presentation|driving test|surgery|dentist) (?:tomorrow|today|next week)|(?:give|giving|hold) a speech|stage fright`,
    `(?:zo |echt |mega )?(?:zenuwachtig|nerveus|gestrest|gespannen)|eerste (?:werkdag|dag op)|(?:examen|sollicitatie\\w*|presentatie|rijexamen|operatie|tandarts) (?:morgen|vandaag|volgende week)|(?:speech|toespraak) (?:houden|geven)|plankenkoorts`,
    `(?:so |echt |mega |voll )?(?:nervos|aufgeregt|gestresst|angespannt)|ersten? (?:tag|arbeitstag)|(?:prufung|vorstellungsgesprach|prasentation|fahrprufung|operation|zahnarzt) (?:morgen|heute|nachste woche)|rede halten|lampenfieber`,
    `(?:trop |tres |hyper )?(?:stresse\\w*|nerveu\\w+|angoisse\\w*|le trac)|premier jour (?:de|au|dans)|(?:examen|entretien|presentation|permis|operation|dentiste) (?:demain|aujourd hui|la semaine prochaine)|(?:faire|tenir) un discours`,
    `(?:muy |super |tan )?(?:nervios\\w*|estresad\\w|agobiad\\w)|primer dia (?:de|en)|(?:examen|entrevista|presentacion|operacion|dentista) (?:manana|hoy|la semana que viene)|dar un discurso|panico escenico`,
    `(?:troppo |molto |super )?(?:nervos\\w|agitat\\w|stressat\\w|in ansia|ansios\\w)|primo giorno (?:di|a|al|in)|(?:esame|colloquio|presentazione|operazione|dentista) (?:domani|oggi|la prossima settimana)|fare un discorso`,
  )],
  ['lonely', or(
    `(?:so |feeling |feel |bit |a bit )lonely|(?:feeling|feel|i m) (?:a bit |so |really )?(?:down|sad|blue|low|empty|homesick)|nobody (?:answers|texts|calls|likes|remembers)|no friends|all alone|bad day|i miss (?:my|her|him|home|them|you)|(?:had a|been a) (?:cry|rough)`,
    `eenzaam|(?:voel me|ben) (?:zo |een beetje |echt )?(?:verdrietig|down|alleen|somber|rot|leeg|neerslachtig)|niemand (?:antwoordt|belt|appt|stuurt)|geen vrienden|(?:rot|kut|klote|slechte) ?dag|(?:ik )?mis (?:mijn|haar|hem|thuis|je|m n)|heimwee`,
    `einsam|(?:fuhl\\w* mich|bin) (?:so |ein bisschen |echt |bisschen )?(?:traurig|down|allein|leer|schlecht|niedergeschlagen)|(?:keiner|niemand) (?:antwortet|ruft|schreibt|meldet|mag)|keine freunde|(?:scheiss|mies\\w*|schlechter) ?tag|vermisse? (?:ihn|sie|dich|mein\\w*|zuhause)|heimweh`,
    `(?:me sens|je suis|suis) (?:un peu |tres |trop |si )?(?:seule?|triste|deprimee?|vide|au plus bas)|personne (?:ne )?(?:me )?(?:repond|appelle|ecrit)|pas d amis|(?:sale|mauvaise|journee de) (?:journee|merde)|(?:il|elle|tu|mon|ma) ${gap(2)}me manque|mal du pays|le cafard|coup de blues`,
    `(?:me siento|estoy) (?:un poco |muy |tan |bastante )?(?:sol[oa]|triste|vaci\\w|deprimid\\w|bajon|de bajon|fatal)|(?:nadie) (?:me )?(?:contesta|llama|escribe|quiere)|no tengo amigos|(?:mal dia|dia de mierda|dia horrible)|(?:echo|hecho) de menos|bajon`,
    `(?:mi sento|sono) (?:un po |molto |cosi |tanto )?(?:sol[oa]|triste|giu|vuot\\w|depress\\w|a terra)|nessuno (?:mi )?(?:risponde|chiama|scrive|vuole)|non ho amici|(?:brutta giornata|giornata no|giornata di merda)|mi manca\\w*|nostalgia di casa`,
  )],
  ['tired', or(
    `(?:so |really |dead |bloody |very )?(?:tired|exhausted|knackered|shattered|burn(?:t|ed) out|hungover|hangover|sleepy)|(?:can t|cannot|cant) sleep|(?:long|what a|rough|mad) (?:day|week)|(?:endless|too many|another|back to back) meetings?|(?:i )?hate mondays?|mondays? (?:again|suck)|need (?:a |my )?coffee|too much work|overworked|didn t sleep`,
    `(?:ben|zo|echt|heel) (?:moe|bekaf|gesloopt|doodop)(?= $)|(?:zo |echt |heel |super )(?:moe|kapot)|doodmoe|uitgeput|burn ?out|kater|(?:kan|slaap) (?:weer |al |ik )?${gap(2)}niet slapen|slecht geslapen|(?:wat een|pff+|lange|drukke) ${gap(2)}(?:dag|week)|(?:de hele dag|te veel) (?:vergaderingen|meetings)|(?:haat|weer) maandag\\w*|(?:kind|kinderen) ziek|(?:wasmachine|auto|cv|verwarming) (?:kapot|stuk)|koffie nodig`,
    `(?:so |tot|echt |sau|hunde|voll )?(?:mude|erschopft|ausgebrannt|verkatert)|(?:ich bin|bin|so|vollig|total) (?:kaputt|fertig|platt)|todmude|burn ?out|kater(?= $)|(?:kann|konnte) (?:wieder |mal wieder )?${gap(1)}nicht (?:ein)?schlafen|schlecht geschlafen|(?:was fur ein|langer|stressiger) (?:tag|scheisstag)|(?:zu viele|nur|den ganzen tag) (?:meetings|besprechungen)|(?:hasse|schon wieder) montage?|brauch\\w* (?:einen )?kaffee`,
    `(?:trop|tres|si|hyper|suis|j suis) (?:fatigue\\w*|creve\\w*|epuise\\w*|naze|ko|lessive\\w*|claque\\w*)|(?:fatigue|creve|epuise)e?s?(?= $)|gueule de bois|(?:arrive|dors) pas a dormir|pas dormi|mal dormi|insomnie|(?:quelle|longue|grosse) (?:journee|semaine)|(?:trop de|encore une|des) reunions?|(?:deteste|encore) (?:les |un |le )?lundis?|besoin d un cafe|grosse flemme|la flemme|rien (?:foutu|fait|branle) (?:aujourd hui|de la journee)?`,
    `(?:muy |super |tan |estoy )?(?:cansad\\w|agotad\\w|reventad\\w|hech\\w polvo|molid\\w|quemad\\w)|resaca|no puedo dormir|no (?:he dormido|pego ojo)|insomnio|(?:vaya|menudo|que) (?:dia|semana|diita)|(?:todo el dia|demasiadas|otra) ${gap(2)}(?:reunion\\w*)|odio los lunes|(?:es|otra vez) lunes|necesito (?:un )?cafe|que pereza`,
    `(?:troppo |molto |cosi |sono )?(?:stanc\\w|esaust\\w|distrutt\\w|a pezzi|cott\\w|sfinit\\w)|sbornia|non (?:riesco a|posso) dormire|dormito male|insonnia|(?:che|lunga) (?:giornata|settimana)|(?:troppe|un altra|tutto il giorno in) riunion\\w|odio i lunedi|(?:e|di nuovo) lunedi|(?:ho )?bisogno di un caffe|che pigrizia`,
  )],
  ['bored', or(
    `(?:so |i m |im |really |dead )?bored|boring (?:day|meeting|lecture|sunday|class)|nothing to do|kill(?:ing)? time|pretending to (?:work|type)|entertain me`,
    `verveel (?:me|mij)|(?:me|ik) ${gap(1)}(?:te pletter )?vervelen?|saai\\w* (?:dag|les|vergadering|zondag)|niks te doen|vermaak me|tijd doden`,
    `(?:mir ist|ist mir|mir is|so|sooo*|voll) (?:so |echt |voll )?(?:langweilig|fad)|langeweile|langweile mich|nichts zu tun|unterhalte mich|zeit totschlagen`,
    `(?:je m|on s|m )(?: )?(?:ennuie|emmerde|fais chier)|(?:trop|si) (?:ennuyeux|ennui)|rien a faire|occupe moi|tuer le temps(?= $)`,
    `(?:me |que |estoy )?aburr\\w+|no tengo nada que hacer|nada que hacer|entretenme|matar el (?:rato|tiempo)(?= $)`,
    `(?:mi |che )?(?:annoio|noia|sto annoiando)|(?:sono )?annoiat\\w|niente da fare|non ho niente da fare|intrattienimi|ammazzare il tempo(?= $)`,
  )],
  ['angry', or(
    `(?:my|the) (?:${ANIMAL_OR_KIN.slice(3, -1)}|flatmate|roommate|neighbou?rs?|boss|colleagues?|coworkers?|landlord|mother in law|in laws|kids?|teenager|teacher|ex) ${gap(3)}(?:keeps?|won t|never|always|hates?|snores?|is (?:an? |so |being )|drives?|annoy\\w*|ate|eats?|stole|yell\\w*)|(?:had a|big) (?:fight|row|argument)|argued with|fell out with|fed up|pissed off|so (?:angry|annoyed)|(?:i )?hate my (?:job|boss|life at)`,
    `(?:mijn|mn|m n|de|die) (?:man|vrouw|vriend|vriendin|huisgenoot|buur\\w*|buren|baas|collega\\w*|huisbaas|schoonmoeder|schoonfamilie|kinderen|puber|zoon|dochter) ${gap(3)}(?:blijft|eet|snurkt|zeurt|irriteert|luistert|haat|doet weer|is (?:zo|weer|echt)|altijd|nooit)|ruzie (?:met|gehad|gemaakt)|(?:ben )?(?:het )?(?:zo )?(?:zat|beu)(?= )|(?:zo |echt )?(?:boos|kwaad|pissig)|haat mijn (?:werk|baas|job)`,
    `(?:mein|meine|der|die|unser|unsere) (?:mann|frau|freund|freundin|mitbewohner\\w*|nachbar\\w*|chef\\w*|kolleg\\w*|vermieter\\w*|schwiegermutter|schwiegereltern|kinder|sohn|tochter|teenager) ${gap(3)}(?:nervt|isst|schnarcht|motzt|hort|hasst|ist (?:so|schon wieder|echt)|immer|nie|klaut)|(?:streit|gestritten|zoff) (?:mit|gehabt)|(?:hab|habe) (?:die nase|es) (?:voll|satt)|(?:so |echt |voll )?(?:wutend|sauer|genervt)|hasse mein\\w* (?:job|arbeit|chef)`,
    `(?:en ai|j en ai) (?:marre|assez|ras le bol)(?: de)?|(?:mon|ma|mes|le|la) (?:mari|femme|copain|copine|coloc\\w*|voisin\\w*|patron\\w*|chef\\w*|collegues?|proprio|belle mere|beaux parents|enfants|fils|fille|ado) ${gap(3)}(?:m enerve\\w*|ronfle|mange|me saoule|crie|arrete pas|fait que|est (?:trop|un|une|toujours)|toujours|jamais)|(?:dispute\\w*|engueule\\w*) (?:avec|hier)?|(?:trop )?(?:enerve\\w*|furieu\\w+|vener)|deteste mon (?:travail|boulot|chef|patron)`,
    `(?:mi|el|la|mis|los) (?:marido|mujer|novi\\w|companer\\w (?:de piso)?|vecin\\w+|jef\\w|casero|suegr\\w+|hij\\w+|colega) ${gap(3)}(?:no para|ronca|se come|me tiene|me saca|siempre|nunca|es (?:un|una|tan|muy)|grita|manda)|(?:he |me he )?(?:discutido|peleado) con|(?:estoy )?(?:hart\\w|hasta (?:las narices|el gorro|los))|(?:muy |tan |super )?(?:enfadad\\w|cabread\\w)|odio (?:mi trabajo|a mi jefe)`,
    `(?:mio|mia|il mio|la mia|il|la|i miei) (?:marito|moglie|ragazz\\w|coinquilin\\w|vicin\\w|capo|collegh?\\w|suocer\\w|figli\\w*|padrone di casa) ${gap(3)}(?:russa|mangia|continua|non (?:smette|fa|ascolta)|sempre|mai|e (?:un|una|cosi|troppo)|urla|mi (?:fa|stressa))|(?:ho )?litigato|(?:sono )?(?:stuf\\w|arrabbiat\\w|incazzat\\w|furios\\w)|non sopporto|odio (?:il mio lavoro|il mio capo)`,
  )],
  ['oops', or(
    `(?:burnt|burned|broke|dropped|lost|spilled|spilt|forgot|locked myself|crashed|ruined|missed) (?:my|the|out|a) ${gap(2)}(?:dinner|lasagn\\w*|cake|phone|keys?|wallet|glasses|coffee|wine|laptop|car|screen|vase|bus|train to work|alarm)?|embarrass\\w+`,
    `(?:aangebrand|laten vallen|gebroken|kapot gevallen|kwijt|gemorst|buitengesloten|vergeten|verpest|verslapen)(?= )|ik schaam me`,
    `(?:angebrannt|verbrannt|fallen gelassen|runtergefallen|zerbrochen|verloren|verschuttet|ausgesperrt|vergessen|verschlafen)(?= $)|(?:so |mega )?peinlich`,
    `(?:brule|casse|fait tomber|perdu|renverse|oublie|rate|crame) (?:mon|ma|mes|le|la|les|l) ${gap(1)}(?:repas|gateau|lasagnes?|telephone|cles?|portefeuille|cafe|vin|ordi|voiture|ecran|vase|reveil)|la honte`,
    `(?:he |se me ha |me he )(?:quemado|roto|caido|perdido|derramado|olvidado|dejado|dormido|estropeado) ${gap(2)}(?:cena|movil|llaves|cartera|cafe|vino|portatil|coche|pantalla|comida|lasana|pastel|alarma)?|que verguenza`,
    `(?:ho )(?:bruciato|rotto|fatto cadere|perso|rovesciato|dimenticato|rovinato|versato) (?:la|il|le|i|l|lo|il mio|la mia) ${gap(1)}(?:lasagn\\w|cena|telefono|chiavi|portafoglio|caffe|vino|computer|macchina|schermo|torta|sveglia|vaso)|che (?:figura|vergogna|imbarazzo)`,
  )],
];

/** The first person, for a sentence about somebody's own day that no list knows. */
export const FIRST_PERSON = or(
  'i|i m|im|i ve|my|we|our|me', 'ik|mijn|mn|m n|we|wij|ons|onze|kben', 'ich|mein|meine|meinen|meinem|meiner|hab|wir|unser|unsere|mir|mich',
  'je|j ai|j|mon|ma|mes|on|nous|notre|moi', 'yo|mi|mis|me|he|estoy|tengo|soy|nos|hemos', 'io|mio|mia|miei|mi|ho|sono|sto|noi|abbiamo|ci',
);

// ---- wishes no map can meet -------------------------------------------------------------

/** Real things that carry a word of the lists below: a honeymoon, a film set, a theme park, the night sky. */
export const REAL_AFTER_ALL = or(
  `honeymoon|full moon|moonlight|moon ?rise|harry potter|filmed|film(?:ing)? (?:location|set)s?|movie locations?|film sets?|inspired|look(?:s)? like|feels? like|like (?:in|on)|theme park|amusement park|disney\\w*|museums?|observatory|planetarium|stargazing|stars|milky way|northern lights|legends?|folklore|festival|statue|bridge|cave|fairy ?tale|christmas market|santa(?: claus)?|dracula|costume|studio tour|sub ?marine|snorkel\\w*|div(?:e|ing)|glass bottom`,
  'huwelijksreis|volle maan|opgenomen|gefilmd|filmlocaties?|pretpark|museum|musea|sterrenkijken|sterrenwacht|noorderlicht|legendes?|sage|efteling|festival|standbeeld|sprookjes\\w*|kerstman|duiken|snorkelen',
  'flitterwochen|vollmond|gedreht|drehorte?|filmkulisse|freizeitpark|museum|museen|sternwarte|sterne (?:gucken|schauen|beobachten)|polarlicht\\w*|legenden?|sagen?|statue|marchen\\w*|weihnachtsmann|tauchen|schnorcheln|miniatur|europapark',
  'lune de miel|pleine lune|clair de lune|tourne|lieux de tournage|parc d attractions?|musees?|observatoire|etoiles|aurores? boreales?|legendes?|statue|conte de fees|pere noel|plongee|snorkeling|disneyland|croissant',
  'luna de miel|luna llena|rodo|rodaron|rodada|localizaciones|parque (?:tematico|de atracciones)|museos?|observatorio|ver (?:las )?estrellas|auroras? boreales?|leyendas?|estatua|cuento de hadas|papa noel|bucear|buceo|snorkel',
  'luna di miele|luna piena|chiaro di luna|girat[oa]|location|parco (?:a tema|divertimenti)|muse[oi]|osservatorio|vedere le stelle|guardare le stelle|aurora boreale|leggend[ae]|statua|fiab[ae]|babbo natale|immersion[ei]|snorkeling|gardaland',
);
export const ABSURD = [
  ['space', or(
    `(?:to|on|from|around|via|visit|book) (?:the )?(?:moon|mars|venus|saturn|jupiter|pluto|neptune|uranus|outer space|space|space station|iss|black hole|another planet|andromeda)(?! (?:valley|river|beach|bar|hotel|street))|on (?:the )?(?:surface of the )?sun(?= $)|surface of the sun|(?:rocket|spaceship|ufo|space shuttle|starship) (?:to|ride|from)|alien\\w* (?:hotel|planet|abduct\\w*)|zero gravity|(?:ticket|one way|return) ${gap(3)}(?:moon|mars|saturn|jupiter)`,
    `(?:naar|op|van|rond) (?:de )?(?:maan|mars|venus|saturnus|jupiter|pluto|neptunus|ruimte|andere planeet)|op de zon(?= $)|(?:raket|ruimteschip|ufo) ${gap(2)}(?:naar|vlucht|reis)|zwart gat|zonder zwaartekracht|(?:enkeltje|retourtje|ticket|ticketje) ${gap(2)}(?:maan|mars|saturnus|jupiter)`,
    `(?:zum|zur|auf (?:dem|den|der)|auf|nach|um den|in den) (?:mond|mars|venus|saturn|jupiter|pluto|neptun|weltall|weltraum|anderen planeten)|auf der sonne(?= $)|(?:rakete|raumschiff|ufo) ${gap(2)}(?:nach|zum|flug|reise)|schwarzes loch|schwerelos|(?:ticket|fahrkarte|einmal) ${gap(2)}(?:mond|mars|saturn|jupiter)`,
    `(?:sur|vers|pour|a|jusqu a|dans) (?:la |le |l )?(?:lune|planete mars|venus|saturne|jupiter|pluton|neptune|espace(?= $)|autre planete|trou noir)|sur (?:mars|le soleil)|(?:fusee|vaisseau spatial|ovni|soucoupe)|apesanteur`,
    `(?:a|en|hasta|hacia|sobre) (?:la |el |al )?(?:luna|marte|venus|saturno|jupiter|pluton|neptuno|espacio|otro planeta|agujero negro)|(?:cohete|nave espacial|ovni)|gravedad cero`,
    `(?:sulla|sul|su|alla|a|verso|per|fino a|fino alla|nello) (?:la |il )?(?:luna|marte|venere|saturno|giove|plutone|nettuno|spazio|altro pianeta|buco nero)|sul sole(?= $)|(?:razzo|astronave|navicella|ufo)|assenza di gravita`,
  )],
  ['story', or(
    `narnia|hogwarts|hogsmeade|azkaban|diagon alley|platform 9|mordor|middle earth|rivendell|gondor|the shire|westeros|winterfell|king s landing|atlantis|neverland|never never land|gotham|bikini bottom|tatooine|death star|hogwart|wakanda|asgard|el dorado|shangri la|lilliput|duckburg|emerald city|yellow brick road|mushroom kingdom|cloud cuckoo land|camelot|hyrule|panem`,
    `zweinstein|midden aarde|nooitgedacht|nimmerland|luilekkerland|duckstad|smurfendorp|atlantis|land van ooit`,
    `mittelerde|nimmerland|schlaraffenland|entenhausen|lummerland|phantasien|atlantis|auenland|schlumpfhausen`,
    `poudlard|terre du milieu|pays imaginaire|pays de cocagne|donaldville|atlantide|pays des merveilles|pays des schtroumpfs|bikini bottom`,
    `tierra media|pais de nunca jamas|nunca jamas|atlantida|pais de las maravillas|patolandia|macondo|pais de jauja|fondo de bikini`,
    `terra di mezzo|isola che non c e|paese dei balocchi|paese dei puffi|atlantide|paese delle meraviglie|paperopoli|topolinia|paese della cuccagna`,
  )],
  ['time', or(
    `time (?:machine|travel\\w*)|back in time|(?:to|in|trip to|flight to) (?:yesterday|last (?:year|century)|the (?:past|future|middle ages|stone age|year \\d+))|(?:with|meet|dinner with|table with) ${gap(1)}(?:julius caesar|caesar|napoleon|cleopatra|einstein|mozart|elvis|leonardo da vinci|shakespeare|vikings|dinosaurs?|jesus)|time stands still`,
    `tijdmachine|tijdreis\\w*|terug in de tijd|(?:naar|in) (?:gisteren|het verleden|de toekomst|de middeleeuwen|de prehistorie|het jaar \\d+|vorig jaar)|(?:met|naast) ${gap(1)}(?:julius caesar|napoleon|cleopatra|einstein|mozart|elvis|rembrandt|dinosaur\\w*)|(?:tijd|klok) stilstaat`,
    `zeitmaschine|zeitreise\\w*|zuruck in die zeit|(?:nach|ins|in die|in das|in) (?:gestern|vergangenheit|zukunft|mittelalter|steinzeit|jahr \\d+|vorgestern)|(?:mit) ${gap(1)}(?:julius casar|casar|napoleon|kleopatra|einstein|mozart|elvis|goethe|dinosaurier\\w*)|(?:zeit|uhr) stehen bleibt|zeit stillsteht`,
    `machine a (?:remonter|voyager)|voyag\\w* dans le temps|remonter le temps|(?:aller|partir|billet|vol|vue) ${gap(2)}(?:hier|avant hier|(?:le |au |dans le )?(?:passe|futur|moyen age)|l annee \\d+|l an \\d+)|(?:avec) ${gap(1)}(?:jules cesar|napoleon|cleopatre|einstein|mozart|elvis|louis xiv|dinosaures?)|temps s (?:est )?arrete`,
    `maquina del tiempo|viaj\\w+ (?:en|al) (?:el )?(?:tiempo|pasado|futuro)|(?:a|al|hasta) (?:ayer|el pasado|pasado|futuro|la edad media|ano \\d+)(?= )|(?:con) ${gap(1)}(?:julio cesar|napoleon|cleopatra|einstein|mozart|elvis|cervantes|dinosaurios?)|tiempo se (?:para|detiene)`,
    `macchina del tempo|viagg\\w+ nel (?:tempo|passato|futuro)|(?:a|fino a|per) (?:ieri|l altro ieri)(?= )|(?:nel|al) (?:passato|futuro|medioevo)|(?:con) ${gap(1)}(?:giulio cesare|napoleone|cleopatra|einstein|mozart|elvis|leonardo da vinci|dinosaur\\w)|tempo si ferma`,
  )],
  ['odd', or(
    `(?:dragons?|unicorns?|mermaids?|flying carpet|magic carpet|broomstick|teleport\\w*|beam me|pegasus|fairies|wizards?|talking (?:dog|cat|horse)|invisib\\w+)|(?:inside|in) (?:a|the) (?:volcano|whale|belly|snow globe|painting|fridge|teapot|cloud)|(?:at|on) (?:the )?(?:bottom of the (?:\\w+ )?(?:sea|ocean|lake)|sea ?bed|ceiling|cloud)|(?:swim\\w*|bath\\w*|dive|lake|river|sea|mountain|beach|island|hotel|snow|waves) ${gap(2)}(?:in|of|made of|full of|from) (?:chocolate|cheese|beer|custard|whipped cream|nutella|jelly|champagne|lego|marshmallows?|ketchup|gold|candy|spaghetti)|hot snow|upside down (?:holiday|vacation|hotel)|(?:rent|buy|borrow) (?:the )?(?:eiffel tower|colosseum|big ben|sagrada familia|acropolis|louvre|vatican|matterhorn)|(?:beach|palm trees?|cocktails?) ${gap(3)}(?:north pole|south pole|antarctica)|pay (?:with|in) (?:hugs|kisses|buttons|pokemon cards|compliments|cookies|monopoly money)|(?:for|with) my (?:imaginary friend|goldfish|teddy|cactus|houseplant)|walk (?:on|across) (?:the )?(?:water|atlantic)|as a (?:fish|bird|potato|cat)|penguins? in (?:the )?(?:sahara|rome|marseille)`,
    `(?:draken?|eenhoorn\\w*|zeemeermin\\w*|vliegend tapijt|toverstok|bezemsteel|teleporteren|kabouters?|tovenaar|onzichtbaar\\w*)|in (?:een|het|de) (?:vulkaan|walvis|buik van|hoofd van|wolk|schilderij|koelkast|sneeuwbol)|(?:op|onder) (?:de )?(?:bodem van|zeebodem|het plafond|een wolk)|(?:zwemmen|berg|rivier|meer|zee|strand|eiland|bad|sneeuw|hotel) ${gap(2)}(?:in|van|vol) (?:chocola\\w*|kaas|bier|slagroom|nutella|vla|pudding|champagne|lego|frieten|mayonaise|goud|snoep)|warme sneeuw|(?:huren|kopen|lenen|huur|koop) ${gap(2)}(?:eiffeltoren|colosseum|atomium|big ben|louvre)|(?:eiffeltoren|colosseum|atomium|big ben|louvre) (?:huren|kopen|lenen)|(?:strand|palmbomen) ${gap(3)}(?:noordpool|zuidpool|antarctica)|betalen (?:met|in) (?:knuffels|kusjes|knopen|pokemonkaarten|koekjes)|(?:voor|met) (?:mijn|m n) (?:denkbeeldige vriend|goudvis|cactus|knuffelbeer)|als (?:vis|vogel|aardappel)|ondersteboven`,
    `(?:drachen?|einhorn\\w*|meerjungfrau\\w*|fliegend\\w* teppich|zauberstab|besenstiel|teleportier\\w*|beamen|zwerge?|zauberer|unsichtbar\\w*)|(?:in|im) (?:einem |einer |den |der |das |die )?(?:vulkan|wal|bauch eines|kopf von|wolke|gemalde|kuhlschrank|schneekugel)|(?:auf|am|unter) (?:dem |der |den )?(?:meeresgrund|meeresboden|grund der|boden der|decke|einer wolke|wolke)|(?:schwimmen|baden|berg|fluss|see|meer|strand|insel|schnee|hotel) ${gap(2)}(?:in|aus|voller|voll) (?:schokolade|kase|bier|schlagsahne|sahne|nutella|pudding|champagner|lego|gummibarchen|gold|spaghetti)|heisser schnee|(?:mieten|kaufen|miete|leihen) ${gap(2)}(?:eiffelturm|kolosseum|brandenburger tor|big ben|louvre)|(?:eiffelturm|kolosseum|brandenburger tor|big ben) (?:mieten|kaufen|ausleihen)|(?:strand|palmen) ${gap(3)}(?:nordpol|sudpol|antarktis)|(?:zahlen|bezahlen) (?:mit|in) (?:umarmungen|kussen|knopfen|pokemonkarten|keksen)|(?:fur|mit) (?:meinen?|meinem) (?:imaginaren freund|goldfisch|kaktus|teddy)|als (?:fisch|vogel|kartoffel)|kopfuber|auf dem kopf`,
    `(?:dragons?|licornes?|sirenes?|tapis volant|baguette magique|balai volant|teleport\\w*|lutins?|sorciers?|invisible)|dans (?:un|une|le|la) (?:volcan|baleine|ventre|tete de|nuage|tableau|frigo|boule a neige)|(?:au fond (?:de la mer|de l ocean|du lac)|au plafond|sur un nuage|sous l ocean)|(?:nager|montagne|riviere|lac|mer|plage|ile|bain|neige|hotel|baigner) ${gap(2)}(?:en|de|dans|dans du|plein de) (?:le |du )?(?:chocolat|fromage|biere|chantilly|nutella|champagne|lego|guimauve|or massif|bonbons)|neige chaude|(?:louer|acheter|emprunter) (?:la |le )?(?:tour eiffel|colisee|big ben|louvre|mont saint michel|arc de triomphe)|(?:plage|palmiers) ${gap(3)}(?:pole nord|pole sud|antarctique)|payer (?:avec|en) (?:des |mes )?(?:calins|bisous|boutons|cartes pokemon|sourires|biscuits)|(?:pour|avec) mon (?:ami imaginaire|poisson rouge|cactus|nounours)|en tant que poisson|pingouins? a (?:marseille|rome|nice)|la tete en bas`,
    `(?:dragon(?:es)?|unicornios?|sirenas?|alfombra voladora|varita magica|escoba voladora|teletransport\\w*|duendes?|magos?|invisible)|dentro de (?:un|una) (?:volcan|ballena|nube|cuadro|nevera|bola de nieve)|(?:en la|a la) cabeza de (?:un|mi)|(?:debajo del mar|en el fondo (?:del|de)|bajo el oceano|en el techo|en una nube)|(?:nadar|montana|rio|lago|mar|playa|isla|piscina|nieve|olas|hotel) ${gap(2)}(?:en|de|con|llen\\w de) (?:chocolate|queso|cerveza|nata|nutella|champan|lego|gominolas|oro|gazpacho|nieve caliente)|nieve caliente|(?:alquilar|comprar) (?:la |el )?(?:torre eiffel|coliseo|sagrada familia|alhambra|big ben|louvre)|(?:playa|palmeras) ${gap(3)}(?:polo norte|polo sur|antartida)|pagar (?:con|en) (?:abrazos|besos|botones|cromos|galletas)|(?:para|con) mi (?:amigo imaginario|pez|cactus|peluche)|como (?:un )?pez|boca abajo|del reves`,
    `(?:draghi?|unicorn[oi]|siren[ae]|tappeto volante|bacchetta magica|scopa volante|teletrasport\\w*|folletti|gnomi|maghi|invisibil\\w)|(?:dentro|in|nella|nel) (?:un|una|la|il)? ?(?:vulcano|balena|pancia di|testa di|nuvola|quadro|frigo)|(?:in fondo (?:al mare|all oceano|al lago)|sul fondo del mare|sul soffitto|su una nuvola)|(?:nuotare|bagno|montagna|fiume|lago|mare|spiaggia|isola|piscina|neve|hotel) ${gap(3)}(?:di|nel|nella|pien\\w di) (?:cioccolat\\w|formaggio|birra|panna|nutella|spritz|champagne|lego|caramelle|oro|pesto)|neve calda|(?:affittare|comprare|noleggiare) (?:la |il )?(?:torre eiffel|torre di pisa|colosseo|big ben|louvre)|(?:spiaggia|palme) ${gap(3)}(?:polo nord|polo sud|antartide)|pagare (?:con|in) (?:abbracci|baci|bottoni|figurine|biscotti)|(?:per|con) (?:il mio) (?:amico immaginario|pesce rosso|cactus|orsacchiotto)|come (?:un )?pesce|a testa in giu`,
  )],
];

// ---- half a sentence -----------------------------------------------------------------

/** Words that say nothing alone. A line made of these only is a line that was sent too soon. */
export const HALF = new Set(('a an the and or but so if then when because um uh uhm hmm hm er erm eh well like just also still maybe i you it he she we they my your is are was were do does did can could would should not no yes yeah nope to of in on at for with from about this that these those what which who how there here one thing stuff something anything want need go going as very really ok okay sorry wait never mind nevermind nvm oops actually basically anyway literally kinda sort kind hang wtf '
  + 'de het een en of maar dus als dan toen omdat euh eh ehm uhm hm hmm tja nou ja nee misschien ook nog toch wel ik jij je hij zij ze wij we jullie mijn jouw is zijn was waren ben doe doet kan kun kon zou moet niet geen te van in op aan bij voor met naar over uit dit dat deze die wat wie hoe er daar hier iets ding zeg zei zegt eigenlijk gewoon laat maar sorry wacht t m n s uh sowieso trouwens enzo iemand anders '
  + 'der die das den dem ein eine einen einem und oder aber also wenn dann weil ah ahm aeh ohm tja na ja nein doch vielleicht auch noch ich du er sie es wir ihr mein dein ist sind war waren bin mach macht kann konnte wurde soll nicht kein zu von in auf an bei fur mit nach uber aus dies dieser was wer wie da dort hier etwas ding sag eigentlich einfach sorry warte egal so mal nur schon irgendwie halt eben jedenfalls '
  + 'le la les l un une des du de d et ou mais donc si alors quand parce que qu euh heu hein bah ben hm oui non peut etre aussi encore je j tu t il elle on nous vous ils mon ton son est sont etait suis fais fait peux peut pas ne n a au en dans sur pour avec par ce c cet cette ca cela qui quoi comment y la truc chose coup dis dit enfin genre voila laisse tomber pardon attends se me te bref voyons bon ouais bof sinon '
  + 'el la los las lo un una y o pero pues si entonces cuando porque que eh em mmm este bueno ya no quiza tambien aun yo tu el ella nosotros vosotros ellos mi tu su es son era soy hago puede puedo no al del de a en con por para sobre esto eso esa ese aquello quien como hay ahi aqui algo cosa antes dice digo o sea osea nada dejalo perdon espera se me te le vamos bah total igual pos tipo asi '
  + 'il lo la i gli le l un uno una e ed o ma quindi se allora quando perche che eh ehm mmm boh beh insomma cioe si no forse anche ancora io tu lui lei noi voi loro mio tuo suo e sono era sei faccio fa posso puo non al del di a da in con su per tra questo quello chi cosa come ci qui li qualcosa coso roba poi dice dico niente lascia stare scusa aspetta mi ti ne vabbe niente dunque magari ecco comunque').split(' '));

/** Pictures that stand for a trip: a line of these is a wish, not a slip. */
export const TRAVEL_EMOJI = /[\u{1F3D6}\u{1F3DD}\u{1F3D4}\u{26F0}\u{1F3D5}\u{26FA}\u{2708}\u{1F6EB}\u{1F6EC}\u{1F682}-\u{1F68A}\u{1F6A2}\u{26F4}\u{26F5}\u{1F6E5}\u{1F697}\u{1F699}\u{1F690}\u{1F6B2}\u{1F6B4}\u{1F6B5}\u{1F3BF}\u{26F7}\u{1F3C2}\u{1F97E}\u{1F392}\u{1F9F3}\u{1F30D}\u{1F5FA}\u{1F3F0}\u{1F3EF}\u{1F3DB}\u{26EA}\u{1F5FC}\u{1F5FF}\u{1F334}\u{1F30A}\u{1F3CA}\u{1F3C4}\u{1F93F}\u{2600}\u{1F304}\u{1F305}\u{2744}\u{1F377}\u{1F355}\u{1F35D}\u{1F1E6}-\u{1F1FF}]/u;
