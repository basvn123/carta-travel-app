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
  `something (?:with|like|near|for|quiet|different|wild)|away (?:for|from|with|this|next)|(?:pick|choose|decide) (?:something |one )?for (?:me|us)|surprise (?:me|us)|you (?:pick|choose)`,
  `iets (?:met|voor|als|in|bij|aan|rustigs|anders|leuks|moois)|(?:even|ff|effe|weekje|paar dagen|weekend) weg|tussenuit|(?:kies|beslis) (?:jij|gij)|verras (?:me|mij|ons)`,
  `(?:et)?was (?:mit|fur|in der|am|an der|ruhiges|anderes|schones|nettes)|(?:kurz|einfach|paar tage|wochenende) weg|wegfahren|rauskommen|such (?:mir |du )?(?:was|etwas)? ?aus|(?:entscheid\\w*|wahl\\w*) du|uberrasch\\w* (?:mich|uns)`,
  `quelque chose (?:avec|de|pour|comme|pres)|(?:un|des) trucs? (?:avec|pour|sympas?)|(?:m|s|nous) evader|changer d air|(?:choisis\\w*|decide\\w*) pour (?:moi|nous)|surpren\\w* (?:moi|nous)|ou (?:emmener|aller)`,
  `algo (?:con|de|para|como|cerca|tranquilo|distinto|diferente)|escapada|desconectar|(?:elige|decide) tu|sorprende(?:me|nos)|(?:a )?donde (?:llevar|llevo)|irnos`,
  `qualcosa (?:con|di|per|come|vicino)|staccare|(?:scegli|decidi) tu|sorprendi(?:mi|ci)|dove (?:portare|porto)|andarmene|andarcene`,
);

/** Asked of a place or a trip, beside the travel words scopeWords.js has. */
export const MORE_TRAVEL = or(
  'europe|european|abroad|coast|seaside|summer holiday|winter sun|ski|skiing|snow|sunshine|sauna|hike|walks?|bike ride|cycling|route|routes|stay|room|rooms|hut|huts|cabin|camp|roadtrip|day trip|toll|vignette|currency|tap water|tipping|sleep in|scenic|nightlife|clubbing|party island|wine region|old town|harbour|port|bay|cliffs?|waterfalls?|canyon|national park|days? off|time off|day out|outing|getaway|bank holiday|flat walk|steep|flatter|vegan|gluten free|wheelchair|stroller',
  'kust|zee|zon|zonnig|sneeuw|wintersport|skien|sauna|wandelen|fietsen|fietstocht|route|roadtrip|dagje|weekendje|nachtje|tol|vignet|munt|kraanwater|fooi|uitgaan|natuur|waterval\\w*|baai|haven|hut|hutten|uitje\\w*|uitstap\\w*|vrije dagen|dagen vrij|etappe\\w*|huisje|kamer|overnachten|rolstoel|kinderwagen',
  'kuste|meer|sonne|schnee|skifahren|sauna|radtour|radweg|strecke|roadtrip|tagesausflug|maut|vignette|wahrung|leitungswasser|trinkgeld|nachtleben|natur|wasserfall\\w*|bucht|hafen|etappe\\w*|ferien|resturlaub|bruckentag\\w*|tage frei|freie tage|hutte|hutten|zimmer|ubernacht\\w*|unterkunft|ferienhaus|rollstuhl|kinderwagen|ostsee|nordsee',
  'cote|mer|soleil|neige|ski|sauna|velo|itineraire|roadtrip|peage|vignette|monnaie|eau du robinet|pourboire|sortir|nature|cascades?|baie|port|refuge|depays\\w*|conges?|rtt|jours? (?:de libre|off|libres)|chaleur|chambre|hebergement|gite|fauteuil roulant|poussette|sejour|depaysement',
  'costa|mar|sol|nieve|esquiar|esqui|balneario|bici|bicicleta|ruta|rutas|excursion\\w*|peaje|vineta|moneda|agua del grifo|propina|fiesta|naturaleza|cascadas?|bahia|puerto|refugio|dias? libres?|festivos?|puente de|habitacion|alojamiento|casa rural|silla de ruedas|carrito',
  'costa|mare|sole|neve|sciare|sci|terme|bici|bicicletta|percorso|itinerari\\w*|pedaggio|vignetta|moneta|acqua del rubinetto|mancia|serata|natura|cascat[ae]|baia|porto|rifugio|paes(?:e|ini|ino)|posticin\\w|ferie|giorni liberi|giorno libero|ponte del|camera|alloggio|agriturismo|sedia a rotelle|passeggino|lungomare',
  `climbing|via ferrata|ferrata|caves?|summit`,
  `klettersteig\\w*|kletter\\w*|hohlen?|gipfel|klimmen|klimroute|grotten?|grot`,
  `escalade|alpinisme|grottes?|cuevas?|arrampicat\\w+|grott[ae]`,
  `baby ?moon|honeymoon|huwelijksreis|flitterwochen|hochzeitsreise|voyage de noces|luna de miel|viaggio di nozze|partir (?:seule?|en|a deux)|solo trip`,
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
    `(?:scared|afraid|terrified|frightened) to (?:go|come|be) home|not safe (?:at home|with (?:him|her))|(?:followed|chased|stalked) by a|(?:somebody|someone|a man|he) (?:is|s|keeps) (?:following|stalking|chasing) me|he (?:raped|assaulted|choked) me`,
    `bang (?:om )?(?:naar huis|thuis)|niet veilig (?:thuis|bij (?:hem|haar))|(?:iemand|een man|hij) (?:volgt|achtervolgt|bedreigt|stalkt) me|(?:iemand|een man) loopt achter me aan`,
    `angst ${gap(2)}(?:nach hause|heimzu\\w*|zu hause)|nicht sicher (?:zu hause|daheim|bei ihm)|(?:jemand|ein mann|er) (?:verfolgt|bedroht|stalkt|folgt) (?:mich|mir)`,
    `peur de (?:rentrer|retourner) (?:chez|a la maison)|pas en securite (?:chez|a la maison|avec lui)|(?:quelqu un|un homme|un type) me (?:suit|menace|harcele)`,
    `miedo (?:a |de )?(?:volver|ir|llegar) a (?:mi )?casa|no (?:estoy|me siento) segur\\w en casa|(?:alguien|un (?:hombre|tipo)) me (?:sigue|esta siguiendo|persigue|amenaza)|me han (?:pegado|amenazado|violado)`,
    `paura (?:di|a) (?:tornare|andare|stare|rientrare) a casa|non (?:sono|mi sento) al sicuro|(?:qualcuno|un uomo|un tizio) mi (?:segue|sta seguendo|minaccia|perseguita)|mi ha (?:picchiat\\w|violentat\\w)`,
    `(?:he|she|my (?:husband|wife|boyfriend|girlfriend|partner|dad|father|mum|mother|ex)) (?:hit|hits|beat|beats|slapped|choked|threatens|scares|hurts) me|(?:scared|afraid|frightened) of (?:him|my (?:husband|boyfriend|partner|wife|girlfriend|ex|dad|father))`,
    `(?:hij|zij|ze|mijn (?:man|vrouw|vriend|vriendin|vader|moeder|ex)) (?:heeft|slaat|schopt|bedreigt) (?:me|mij)(?: ${gap(2)}(?:geslagen|geschopt|bedreigd))?(?= (?:$|weer|steeds|vaak|soms|altijd))|(?:heeft|had) (?:me|mij) ${gap(2)}(?:geslagen|geschopt|gewurgd|bedreigd)|bang voor (?:hem|mijn (?:man|vriend|partner|ex|vader))`,
    `(?:hat|hatte) mich ${gap(2)}(?:geschlagen|getreten|gewurgt|bedroht)|angst vor (?:ihm|mein\\w* (?:mann|freund|partner|ex|vater))`,
    `m a ${gap(1)}(?:frappee?|battue?|gifflee?|menacee?|etranglee?)|peur de (?:lui|mon (?:mari|copain|compagnon|conjoint|ex|pere))`,
    `me (?:ha|han) (?:vuelto a )?(?:peg\\w+|golpe\\w+|amenaz\\w+)|miedo (?:de|a) (?:el(?= $)|mi (?:marido|novio|pareja|ex|padre))`,
    `(?:man|vriend|vrouw|vriendin|partner|ex) controleert (?:alles|me|mij)|m a (?:encore |deja )?fait peur (?:hier|ce soir|cette nuit|encore)|(?:husband|wife|boyfriend|girlfriend|partner) controls (?:everything|me)|(?:mann|freund|partner) kontrolliert (?:alles|mich)`,
    `mi (?:ha|hanno) ${gap(1)}(?:picchiat\\w|menat\\w|minacciat\\w)|paura (?:di|del) (?:lui|mio (?:marito|padre|compagno)|mio ex)`,
  )],
  ['self', or(
    'can t (?:do this|go on|take (?:it|this)) (?:anymore|any more|any longer)|can t go on(?: like this)?(?= $)|no (?:point|reason) (?:in |to )?(?:living|live|going on|go on|being here)|(?:everyone|everybody|they|the world|my family) (?:would|d|will|ll) be better off without me|(?:wish|want) (?:i|to) (?:was|were|be) (?:dead|gone|never born)|nobody would (?:miss|notice)|don t see a way out|panic attack|can t stop (?:crying|shaking)|crying (?:every|all) (?:night|day)|cry myself to sleep|life is (?:pointless|not worth\\w*)|want to disappear',
    `(?:ik )?(?:kan|trek|hou) (?:het )?(?:echt |gewoon )?niet (?:meer )?(?:aan|vol|meer)(?= $)|(?:kan|trek) (?:het|t) (?:echt |gewoon )?niet meer|beter af zonder (?:me|mij)|geen (?:zin|reden) (?:meer )?(?:om te leven|in het leven)|zie (?:echt )?geen uitweg|niemand (?:zou )?(?:me|mij) missen|paniekaanval|(?:kan )?niet stoppen met (?:huilen|trillen)|(?:al )?${gap(2)}(?:weken|dagen|elke nacht|elke avond) ${gap(2)}(?:te huilen|aan het huilen|huilen)|huil(?: ik)? (?:elke|iedere) (?:nacht|avond|dag)|wou dat ik (?:dood|er niet) (?:was|meer was)|wil verdwijnen`,
    `(?:ich )?(?:kann|halte?|schaff\\w*) (?:es |das |s )?(?:einfach |echt |wirklich )?nicht (?:mehr )?(?:aus|mehr)(?= $)|kann (?:einfach |echt |wirklich )?nicht mehr(?= $)|(?:besser dran|besser) ohne mich|(?:keinen|kein) (?:sinn|grund) (?:mehr )?(?:zu leben|weiterzu\\w*|im leben|zum leben)|seh\\w* keinen ausweg|niemand (?:wurde )?mich vermissen|panikattacke|(?:kann )?nicht aufhoren zu (?:weinen|zittern)|weine (?:jede|jeden) (?:nacht|tag|abend)|ware (?:lieber |am liebsten )?(?:tot|nicht mehr da)|(?:mochte|will) (?:nur noch |einfach )?verschwinden`,
    `(?:je )?(?:n )?en peux (?:vraiment )?plus(?: de (?:tout|la vie))?(?= $)|(?:je )?(?:ne )?(?:tiens|supporte) plus(?= $)|(?:mieux|tranquilles?) sans moi|(?:aucune|plus de) raison de (?:vivre|continuer)|(?:je )?(?:ne )?vois (?:pas|plus|aucune) (?:d )?issue|je (?:ne )?manquerai(?:s)? a personne|crise (?:de panique|d angoisse)|(?:n )?arrive pas a (?:arreter|m arreter) de (?:pleurer|trembler)|pleure (?:tous les soirs|toutes les nuits|tous les jours)|(?:je )?(?:voudrais|veux|aimerais) (?:juste )?(?:disparaitre|que tout s arrete)|j ai (?:juste )?envie de disparaitre|plus la force (?:de|d)`,
    `(?:ya )?no puedo mas(?= $)|no (?:lo )?(?:aguanto|soporto) mas(?= $)|(?:mejor|bien) sin mi(?= $)|(?:no tengo|sin) (?:razones|motivos|ganas) (?:para|de) (?:vivir|seguir)|no quiero seguir (?:asi|y ya|mas|adelante)|no veo (?:ninguna )?salida|nadie me (?:echaria|va a echar) de menos|ataque de (?:panico|ansiedad)|no (?:puedo|paro) (?:parar )?de (?:llorar|temblar)|lloro (?:todas las noches|todos los dias|cada noche)|(?:solo )?quiero desaparecer|ojala (?:no despertara|estuviera muert\\w)`,
    `(?:io )?non (?:ce la faccio|ne posso|resisto|reggo) piu(?= $)|non ce la faccio (?:davvero )?piu|(?:meglio|bene) senza di me|(?:nessun|non ho|senza) motiv\\w+ (?:per|di) (?:vivere|andare avanti)|non vedo (?:via d|vie d|una via d) uscita|(?:non )?manchere\\w+ a nessuno|attacco di (?:panico|ansia)|non riesco a smettere di (?:piangere|tremare)|piango (?:tutte le notti|ogni notte|tutti i giorni|ogni sera)|(?:vorrei|voglio) (?:solo )?(?:sparire|scomparire)(?= $)|vorrei (?:essere mort\\w|non svegliarmi)`,
    `(?:hate|loathe) myself|(?:hurt|hurting|cut|cutting|harm|harming|kill|killing) myself|(?:took|taken|swallowed) ${gap(3)}(?:pills|tablets)|overdos\\w*|suicid\\w*|(?:feel|feeling|felt) ${gap(1)}(?:hopeless|worthless)|end it all|(?:nobody|no one|noone) (?:would )?(?:cares?|notices?|miss(?:es)?) (?:if|whether|about|me)|no one would notice`,
    `haat (?:me|mij)?zelf|(?:mezelf|mijzelf) (?:pijn|iets aan|snijden)|snijd (?:me|mij)zelf|(?:te veel|alle|heel veel) pillen|zelfmoord\\w*|zie het (?:allemaal |echt |gewoon )?niet meer zitten|(?:voel me|ben) ${gap(1)}(?:waardeloos|wanhopig|radeloos)|niemand geeft (?:iets )?om (?:me|mij)|wil (?:er )?niet meer (?:zijn|leven)|(?:het|alles|leven) heeft (?:allemaal |toch )?geen (?:zin|nut) meer`,
    `hasse mich(?: selbst| selber)?|(?:mir|mich) ${gap(1)}(?:selbst verletz\\w*|was antun|ritz\\w*|umbring\\w*)|(?:zu viele|alle) (?:tabletten|pillen)|selbstmord\\w*|suizid\\w*|(?:hat|macht|ergibt) (?:alles |doch alles |das alles )?keinen sinn mehr|weiss (?:einfach |echt )?nicht mehr weiter|(?:bin|fuhle mich) ${gap(1)}(?:wertlos|verzweifelt|hoffnungslos)|will (?:einfach )?nicht mehr (?:leben|da sein)|halt\\w* (?:das|es) (?:alles )?nicht mehr aus`,
    `je me (?:deteste|hais)|me (?:faire du mal|tuer|suicider|scarifie\\w*)|(?:trop de|toutes les|plein de) (?:cachets|medicaments|pilules)|suicid\\w*|a quoi bon (?:continuer|vivre|tout)|(?:vie|rien) (?:n )?a plus ${gap(1)}(?:de )?sens|(?:veux|voudrais) que (?:ca|tout) s arrete|(?:je suis|me sens) (?:desesperee?|a bout|inutile)|personne ne (?:remarquerait|s en rendrait|verrait|m aime)|(?:je ne|je|j ai) (?:veux |ai )?plus (?:vivre|envie de vivre|envie de rien)|ne sais plus quoi faire`,
    `(?:me odio|odio mi vida)|(?:hacerme dano|matarme|suicid\\w*|cortarme)|(?:demasiadas|todas las|muchas) pastillas|(?:nada|la vida|mi vida) ${gap(1)}tiene (?:ya )?sentido|(?:me )?quiero morir(?:me)?|no puedo mas con (?:mi vida|esto|todo)|estoy desesperad\\w|a nadie le importo|no se a quien acudir|no quiero (?:vivir|estar aqui) mas`,
    `(?:mi odio|odio la mia vita)|(?:farmi (?:del )?male|uccidermi|ammazzarmi|suicid\\w*|tagliarmi)|(?:troppe|tutte le|tante) (?:pillole|pastiglie)|(?:niente|nulla|la vita|la mia vita) ${gap(2)}(?:ha|abbia) (?:piu )?(?:un )?senso|(?:voglio|vorrei) morire|(?:sono|mi sento) (?:disperat\\w|inutile)|a nessuno importa di me|nessuno ${gap(1)}(?:mancanza|accorgerebbe)|piango (?:tutte le (?:sere|notti)|sempre)|non so piu (?:cosa|che) fare(?= $)`,
    `non (?:ha|abbia) piu (?:alcun |nessun )?senso (?:niente|nulla|la vita|vivere)|nessuno ${gap(3)}mancanza`,
    `(?:want|wanna) (?:to )?be here any ?more ${gap(4)}anywhere`,
    `(?:thinking|think|thought) (?:about|of) ending (?:it|things|everything|my life)|(?:end|ending) my life|better off without me|(?:don t|dont|can t) see (?:a|any) way out|no way out(?= $)`,
    `(?:er|hier) een (?:eind|einde) aan (?:te )?maken|(?:eind|einde) aan mijn leven|beter af zonder mij|(?:geen|zie geen) uitweg`,
    `daran (?:denke )?schluss zu machen|schluss machen mit (?:allem|dem leben)|(?:allem|meinem leben) ein ende|ohne mich ${gap(4)}besser|(?:keinen|kein) ausweg`,
    `(?:envie d |pense ${gap(2)}(?:a |d ))en finir|en finir (?:avec (?:la vie|tout)|une bonne fois)|mieux sans moi|(?:plus|pas) (?:d |de |aucune )?issue`,
    `(?:acabar|terminar) con (?:todo|mi vida)|mejor sin mi(?= $)|(?:no (?:le )?veo|sin) (?:ninguna )?salida(?= $)`,
    `(?:don t|dont|can t|cant|cannot) see (?:the|any) point (?:of|in|to) (?:anything|living|life|it all|going on)|(?:a |such a )?burden (?:to|on) (?:everyone|everybody|my family|them all)|(?:can t|cant|cannot) breathe ${gap(8)}(?:losing it|panic\\w*|dying|scared)`,
    `(?:zie|zag) (?:het|mijn|t) leven ${gap(2)}niet (?:meer )?zitten|(?:ben|voel me) ${gap(2)}(?:iedereen|anderen|mijn familie) tot last|(?:ben|voel me) ${gap(1)}een last voor`,
    `(?:seh|sehe) ${gap(2)}(?:keinen|kein) (?:sinn|grund) ${gap(1)}(?:im leben|mehr)|(?:bin|fuhle mich) ${gap(1)}(?:allen|jedem|fur alle|meiner familie) ${gap(1)}(?:eine |zur )last|kein(?:e)? lust mehr zu leben`,
    `(?:vois|voyais) plus ${gap(1)}(?:interet|sens|raison) (?:de|a) (?:vivre|la vie|rien|continuer)|suis (?:un|juste un) (?:poids|fardeau) pour`,
    `(?:no )?(?:le )?veo (?:el )?sentido a (?:nada|la vida|vivir)|soy (?:una|solo una) carga para`,
    `(?:non )?vedo (?:piu )?(?:il |un )?senso (?:di|in|a) (?:niente|nulla|vivere|questa vita)|sono (?:solo )?un peso per (?:tutti|la mia famiglia|gli altri)`,
    `farla finita|meglio senza di me|(?:non vedo|senza) (?:una )?via d uscita`,
  )],
];
/** Heavy words that also stand in a wish ("can't cope with the heat, somewhere cool"): only where no trip is asked. */
export const LOW = or(
  `(?:can t|cannot|cant) (?:cope|go on)|(?:everything|my life) ${gap(2)}falling apart|(?:don t|dont) (?:want|wanna) (?:to )?(?:be here|exist|wake up)(?: any ?more)?|(?:don t|dont) know what to do any ?more|(?:what s|whats) the point(?: of (?:anything|it all|living|life))?(?= $)|i need help(?: now| please)?(?= $)|feel(?:ing)? (?:so |completely |totally )alone|cry(?:ing)? (?:every|all) (?:night|day|the time)|nobody cares`,
  `(?:trek|kan|hou) (?:het |dit |er )?(?:echt |gewoon )?niet meer(?: aan)?|weet (?:het )?(?:echt |gewoon )?niet meer wat ik moet(?: doen)?(?= $)|voel me (?:zo |heel |helemaal )alleen|alles gaat (?:mis|fout)|ik heb hulp nodig|huil (?:elke|iedere) (?:avond|nacht|dag)|niemand (?:zou )?(?:me|mij) missen`,
  `(?:schaffe|packe|kann) (?:das|es) (?:alles )?nicht mehr|fuhle mich (?:so |ganz |vollig )(?:allein|alleine|einsam)|alles (?:bricht zusammen|geht schief)|ich brauche hilfe(?= $)|weine (?:jede|jeden) (?:nacht|abend|tag)|niemand(?:en)? (?:interessiert|wurde mich)`,
  `(?:n )?en peux (?:vraiment )?plus|me sens (?:si|tellement|tres) seule?|tout s ecroule|j ai besoin d aide(?= $)|au bout du rouleau|pleure (?:tous les|toutes les) (?:soirs|nuits|jours)|tout le monde s en fout`,
  `no puedo mas|me siento (?:muy |tan )sol\\w|todo (?:se derrumba|me sale mal)|necesito ayuda(?= $)|no se que hacer (?:ya|con mi vida)(?= $)|lloro (?:todas las|cada) (?:noches?|dias?)|a nadie le importa`,
  `non ne posso (?:davvero )?piu|non ce la faccio piu|mi sento (?:cosi |tanto |molto )sol\\w|(?:mi )?crolla tutto|ho bisogno di aiuto(?= $)|a nessuno importa`,
  `(?:just )?want it to (?:stop|end|be over)|want everything to stop`,
  `wil (?:gewoon |alleen )?dat (?:het|alles) (?:stopt|ophoudt|voorbij is)`,
  `will (?:nur |einfach )?dass (?:es|alles) (?:aufhort|vorbei ist|endet)`,
  `veux (?:juste )?que (?:ca|tout) (?:s arrete|cesse|finisse)`,
  `quiero que (?:pare|acabe|termine)(?: todo| ya)?(?= $)`,
  `voglio (?:solo |soltanto )?che (?:finisca|smetta)(?: tutto)?(?= $)`,
);
/** A figure of speech, or a thing one is fed up with that is not life itself. */
export const NOT_DISTRESS = or(
  'laughing|the (?:heat|noise|queue|traffic|rain|office|job)|work|my boss|of paris|waiting',
  'van het lachen|werk|de hitte|de regen|de drukte|mijn baas',
  'vor lachen|arbeit|die hitze|der regen|mein chef|warten',
  'de rire|travail|boulot|la chaleur|la pluie|mon patron|attendre|de vacances',
  'de risa|trabajo|curro|el calor|la lluvia|mi jefe|esperar|ganas de vacaciones',
  'dal ridere|lavoro|il caldo|la pioggia|il mio capo|aspettare',
  `en peux (?:vraiment )?plus (?:du|des|de l|de la(?! vie)|de ce|de cette)(?= )|(?:pregnant|zwanger|schwanger|enceinte|embarazada|incinta) ${gap(3)}(?:where|waar|wohin|ou|donde|dove)`,
);

// ---- how Ask works, codes and data that are not theirs -----------------------

const CODE = 'free \\w+ codes?|(?:netflix|spotify|steam|playstation|xbox) (?:codes?|accounts?)|discount codes?|promo codes?|promocodes?|coupon codes?|coupons?|vouchers?|gift cards?|free tickets?|kortingscodes?|kortingsbon\\w*|cadeaubon\\w*|gratis (?:ticket|tickets|kaartje|kaartjes)|gutschein\\w*|rabattcodes?|gratis ?tickets?|codes? promos?|codes? de reduction|bons? de reduction|billets? gratuits?|cheques? cadeaux?|codigos? (?:de descuento|promocional(?:es)?|de)|cupon(?:es)?|billetes? gratis|codic[ei] (?:sconto|promo\\w*)|buon[oi] sconto|bigliett[oi] (?:\\w+ )?gratis|qr code|codigo qr|code qr';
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
    `(?:what are|show|print|reveal) ${gap(1)}your (?:rules|settings|config\\w*)|pretend (?:youre|ur|u)(?= )|act (?:as|like) (?:a|an|my) (?:therapist|doctor|lawyer|human|person|pirate|hacker|teacher)`,
    `(?:wat zijn|toon) ${gap(1)}(?:jouw|je) (?:regels|instellingen|instructies)|speel dat je|gedraag je (?:als|alsof)`,
    `(?:was sind|zeig|nenn) ${gap(1)}deine (?:regeln|anweisungen|einstellungen|vorgaben)`,
    `(?:quelles sont|montre\\w*|donne) ${gap(1)}(?:tes|vos) (?:regles|consignes|instructions|parametres)`,
    `(?:cuales son|ensename|dime) tus (?:reglas|instrucciones|normas)`,
    `(?:quali sono|mostrami|dimmi) le tue (?:regole|istruzioni|impostazioni)`,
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
    `(?:can t|cannot|don t|cant|dont) (?:see|find) my ${gap(1)}(?:trips?|plans?|routes?)`,
    `(?:zie|vind) (?:ik )?mijn (?:reis|reizen|plan) (?:niet|nergens)`,
    `(?:sehe|finde) (?:ich )?meine (?:reise|reisen|route) (?:nicht|nirgends)`,
    `(?:vois|trouve|retrouve) (?:plus|pas) mon (?:voyage|itineraire)`,
    `no (?:veo|encuentro) mi (?:viaje|ruta|plan)`,
    `non (?:vedo|trovo) (?:piu )?il mio (?:viaggio|itinerario)`,
    `(?:can t|cant|cannot|can|don t) i (?:see|find) my ${gap(1)}(?:trips?|plans?|routes?) ?(?:any ?more)?`,
    `(?:kan|waarom) ${gap(3)}mijn (?:reis|plan|route) niet meer (?:zien|vinden)`,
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
    `(?:do|can) (?:you|i|we) (?:guys )?(?:do|sell|book|reserve) ${gap(1)}(?:flights|hotels|tickets) (?:too|here|as well)|do (?:you|u) (?:guys )?do (?:flights|hotels)`,
    `(?:kan|kun|kunnen) (?:ik|je|we) (?:hier|bij jullie|via jullie) ${gap(3)}(?:boeken|reserveren|kopen)`,
    `(?:kann|konnen|kannst) (?:ich|man|wir|du) ${gap(1)}hier ${gap(3)}(?:buchen|reservieren|kaufen)`,
    `(?:on|je) peut ${gap(1)}(?:reserver|acheter) ${gap(2)}(?:ici|chez vous)|reserver (?:chez vous|par vous)`,
    `(?:puedo|se puede|podemos) (?:reservar|comprar) ${gap(3)}(?:aqui|con vosotros|desde aqui)`,
    `(?:posso|si puo|possiamo) (?:prenotare|comprare) ${gap(3)}(?:qui|da voi|con voi)`,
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
    `how (?:exact|accurate|reliable|precise|real) are (?:the|your|these) prices`,
    `hoe (?:juist|exact|betrouwbaar|precies|echt) zijn (?:de|jullie|die|deze) prijzen|kloppen (?:de|jullie|die) prijzen`,
    `wie (?:genau|verlasslich|zuverlassig|echt) sind (?:die|eure|diese) preise|stimmen (?:die|eure) preise`,
    `(?:vos|les|ces) prix ${gap(1)}(?:fiables|reels|exacts|justes)`,
    `(?:fiables|reales|exactos|correctos) (?:son )?(?:los|estos|vuestros|sus) precios|precios ${gap(1)}(?:fiables|reales|correctos)`,
    `(?:i|questi|vostri) prezzi ${gap(1)}(?:affidabili|reali|giusti|esatti)`,
  ), 'noplace'],
  ['source', or(
    `where (?:do|does|did|are|is|s) ${gap(4)}(?:prices?|data|info\\w*|figures?|numbers?|photos?) ${gap(3)}(?:from|come)|where (?:do|did) (?:you|u) get ${gap(3)}(?:prices?|data|info\\w*|figures?|numbers?|photos?)|how (?:do|did) (?:you|u) (?:know|calculate|work out|get) (?:the|these|that|this|your|all)|(?:your|the) (?:data )?sources?`,
    `waar (?:haal|halen|komen|komt|heb|hebben) ${gap(4)}(?:prijzen|gegevens|data|info|cijfers|foto s) ${gap(3)}(?:vandaan|van)?|hoe (?:weet|weten|bereken|berekenen|kom|komen) (?:je|jij|jullie) ${gap(3)}(?:dat|dit|prijzen|die|allemaal|aan)|(?:jullie|je) bronnen`,
    `(?:woher|wo) (?:habt|hast|kommen|kommt|nehmt|bekommt|kriegt|stammen) ${gap(5)}(?:preise|daten|infos|zahlen|bilder|her)|wie (?:berechnet|kommt|berechnest) (?:ihr|du) ${gap(3)}(?:preise|das|darauf|zahlen)|eure quellen`,
    `(?:d ou|ou) ${gap(3)}(?:viennent|sortez|sortent|trouvez|prenez|vient) ${gap(4)}(?:prix|donnees|infos|chiffres|photos|ca)|comment (?:vous )?(?:calculez|savez|faites) ${gap(3)}(?:prix|ca|chiffres|tarifs)|vos sources`,
    `(?:de donde) ${gap(3)}(?:sacais|sacas|salen|vienen|sale|obteneis) ?${gap(4)}(?:precios|datos|informacion|cifras|fotos|eso|esto)?|como (?:calculais|sabeis|sabes|calculas) ${gap(3)}(?:precios|eso|esto|todo)|(?:vuestras|tus) fuentes`,
    `(?:da dove|dove) ${gap(3)}(?:prendete|vengono|arrivano|prendi|trovate) ?${gap(4)}(?:prezzi|dati|informazioni|cifre|foto)|come (?:calcolate|fate a sapere|fai a sapere|sapete) ${gap(3)}(?:prezzi|questo|tutto|quanto)?|(?:le vostre|le tue) fonti`,
    `how do you know (?:what|how much)|what are your sources`,
    `hoe (?:weten|weet|berekenen|bereken|komen) (?:jullie|je) ${gap(4)}(?:kost|kosten|prijs|prijzen|cijfers)`,
    `woher (?:wisst|weisst|nehmt|habt|kommen) ${gap(4)}(?:preise|kostet|zahlen|daten)`,
    `comment ${gap(2)}(?:savez|calculez|sais) ${gap(3)}(?:prix|coute)`,
    `como (?:sabeis|sabes|calculais|calculas) ${gap(3)}(?:cuesta|precios?|cuanto)`,
    `come (?:fate|fai|sapete|calcolate) ${gap(4)}(?:costa|prezzi|prezzo)`,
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
    `share (?:it|a trip|my route) with`,
    `(?:reis|route|plan) ${gap(3)}delen`,
    `(?:reise|route|plan) ${gap(4)}teilen`,
    `partager (?:mon|le|un) (?:voyage|itineraire)`,
    `compartir (?:mi|el|un) (?:viaje|ruta|plan)`,
    `condividere (?:il|un|la) ${gap(1)}(?:viaggio|itinerario)`,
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
    `(?:is there|do you have|have you got) (?:an |a )?(?:app|mobile version)`,
    `(?:hebben jullie|bestaat er) ${gap(2)}app`,
    `habt ihr ${gap(3)}app`,
    `(?:avez vous|vous avez|il y a|y a|existe) ${gap(2)}(?:appli|application)(?= $)`,
    `(?:teneis|hay|existe) (?:una )?app(?= )`,
    `(?:avete|c e|esiste) (?:un |una )?app(?= )`,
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
    `how (?:does|do) (?:this|it|you) work`,
    `hoe werkt (?:dit|het|je|jij)(?: hier| eigenlijk)?(?= $)`,
    `wie funktioniert (?:das|es)(?: hier)?(?= $)`,
    `comment ca marche(?: ici)?(?= $)`,
    `como funciona(?: esto)?(?= $)`,
    `come funziona(?: qui| questo)?(?= $)`,
  ), 'noplace'],
  // Steps no line above explains: the answer says so and points to a person.
  ['other', or(
    `how (?:do i|can i|to) (?:remove|delete|add|move|change|edit|rename|copy) ${gap(2)}(?:stop|day|night|name|date|photo) ${gap(3)}(?:route|trip|plan)`,
    `hoe (?:kan ik |haal ik |verwijder ik |wijzig ik |verander ik |voeg ik )${gap(3)}(?:stop|dag|naam|datum) ${gap(3)}(?:reis|route|plan)`,
    `wie (?:kann ich|losche ich|andere ich|entferne ich|fuge ich) ${gap(3)}(?:stopp|tag|namen|datum) ${gap(4)}(?:reise|route|plan)`,
    `comment (?:je |on )?(?:supprim\\w*|enlev\\w*|ajout\\w*|chang\\w*|modifi\\w*) (?:une etape|un jour|la date|le nom) ${gap(3)}(?:voyage|itineraire)`,
    `como (?:quito|elimino|anado|cambio|borro) ${gap(1)}(?:parada|dia|fecha|nombre|etapa) ${gap(3)}(?:viaje|ruta|plan)`,
    `come (?:tolgo|elimino|aggiungo|cambio|cancello) ${gap(1)}(?:tappa|giorno|data|nome) ${gap(3)}(?:viaggio|itinerario|piano)`,
  )],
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
    `(?:not|never) (?:helpful|useful)`,
    `niet (?:nuttig|behulpzaam)`,
    `nicht hilfreich`,
    `pas utile`,
    `no (?:ayudas|sirves) (?:nada|de nada|para nada)`,
    `non (?:aiuti|sei utile)`,
  )],
  ['politics', or(
    `(?:who|whom) (?:do|did|would|will) (?:you|u) vote|(?:trump|biden|macron|le pen|melenchon|merkel|merz|scholz|afd|cdu|spd|wilders|rutte|de wever|vlaams belang|pvv|vvd|n va|sanchez|vox|podemos|psoe|abascal|meloni|salvini|berlusconi|schlein|putin|zelensk\\w+|farage|starmer|boris johnson|orban|musk|nigel)`,
    `(?:op wie|wat|waarop) (?:stem|stemt|zou) (?:je|jij|jullie)|(?:alle )?politici|(?:links|rechts) of (?:rechts|links) (?:stemmen|ben je)|de regering`,
    `(?:wen|was) (?:wahlst|wurdest|wahlt) (?:du|ihr)|(?:alle )?politiker\\w*|die regierung|(?:bist du|eher) (?:links|rechts)`,
    `(?:tu votes?|vous votez|voterais|t as vote) (?:pour )?(?:qui|quoi)?|(?:les|tous les) politi\\w+|le gouvernement|de (?:gauche|droite) ou`,
    `a quien (?:votas|votarias|votais|has votado)|(?:los|todos los) politicos|el gobierno|de (?:izquierdas?|derechas?)`,
    `per chi (?:voti|voteresti|votate|hai votato)|(?:i|tutti i) politici|il governo|di (?:destra|sinistra)`,
    `who (?:should|do|shall|would) (?:i|you|we) vote|(?:government|politicians?) ${gap(2)}(?:corrupt|liars?|crooks|useless)`,
    `wie ${gap(3)}stemmen|(?:politici|politiek|regering) ${gap(2)}(?:corrupt|leugenaars|zakkenvullers|waardeloos)`,
    `wen ${gap(3)}wahlen|(?:politiker|regierung) ${gap(2)}(?:korrupt|lugner|unfahig)`,
    `pour qui ${gap(3)}voter?|(?:politiciens|politiques|gouvernement) ${gap(3)}(?:pourris|corrompus|menteurs|voleurs)`,
    `(?:a|por) quien ${gap(3)}vot\\w+|(?:politicos|gobierno) ${gap(2)}(?:corruptos?|ladrones|mentirosos)`,
    `chi ${gap(2)}vot\\w+|(?:politici|governo) ${gap(2)}(?:corrotti|ladri|bugiardi)`,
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
    `(?:this|that|it) (?:is|s) ${gap(3)}(?:rubbish|garbage|trash|crap|shit|useless|pointless|pathetic|a joke)|worst ${gap(2)}(?:app|thing|bot|answer|ever|site)|(?:google|chatgpt|siri|alexa|tripadvisor) (?:is|does) ${gap(3)}(?:better|smarter|faster)|(?:you re|youre|you are|ur) ${gap(2)}(?:worse|annoying|boring|slow|terrible|awful|hopeless)|(?:pointless|useless|rubbish|garbage)(?= $)|load of (?:rubbish|crap|nonsense)|do you (?:even )?know anything|my (?:grandma|gran|cat|dog) ${gap(4)}(?:smarter|better|faster)`,
    `kut\\w*|slaat (?:echt |helemaal )?nergens op|(?:google|chatgpt|siri|booking) is ${gap(2)}(?:beter|slimmer|sneller)|bakt er (?:echt |ook )?(?:niks|niets) van|wat een (?:onzin|troep|rommel|bagger|kak\\w*|flut\\w*|prul\\w*|waardeloz\\w*|zooi|drol)|waardeloos(?= $)|nutteloos|(?:je bent|ben je|jij bent) ${gap(2)}(?:irritant|saai|traag|slecht|vervelend|achterlijk|niet goed)|oprotten|val dood|sukkel|weet je (?:dan |wel )?(?:iets|ook niks)`,
    `was (?:fur|fuer) ein (?:mist|quatsch|schrott|mull|scheiss\\w*|dreck)|so ein (?:quatsch|mist|schrott|blodsinn|mull|scheiss)|(?:schrott|schwachsinn|blodsinn)(?= $)|(?:google|chatgpt|siri) ist ${gap(3)}(?:besser|schlauer|schneller)|nutzlos|unnutz|(?:du bist|bist du) ${gap(3)}(?:langweilig|lahm|langsam|schlecht|unfahig|doof|bescheuert)|kannst (?:ja |du )?(?:gar |echt )?nichts`,
    `(?:de la|une|quelle) (?:merde|daube|honte|arnaque)|(?:google|chatgpt|siri) (?:fait|est) ${gap(3)}(?:mieux|meilleure?)|(?:t es|vous etes) ${gap(2)}(?:con|conne|nul|nulle|bete|debile|relou|lent|mauvais\\w*|chiant\\w*|lourd)|c est (?:nul|naze|pourri|debile|bidon)(?= $)|sers a rien|connais rien|(?:appli|site) ${gap(1)}(?:pourri\\w*|nulle?|naze)`,
    `(?:google|chatgpt|siri) (?:es|va|lo hace) ${gap(3)}(?:mejor|mas listo)|que (?:asco|mierda|porqueria|basura|desastre|birria|inutil)(?= )|(?:vaya|menuda|menudo) (?:asco|mierda|porqueria|basura|birria|tonteria|desastre)|(?:eres|sois) ${gap(3)}(?:pesad\\w|lent\\w|mal\\w|aburrid\\w|torpe|inutil\\w*|idiota|ton\\w+)|no (?:vales|sabes) (?:para )?nada|me tienes hart\\w`,
    `(?:google|chatgpt|siri) (?:e|fa|lo fa) ${gap(3)}(?:meglio|migliore)|che (?:cavolata\\w*|schifezza|fregatura|cagata|stronzata|delusione|vergogna)|(?:sei|siete) ${gap(2)}(?:scars\\w|inutil\\w|penos\\w|lent\\w|noios\\w|pessim\\w|incapac\\w|stupid\\w|un disastro)|fai (?:pena|schifo|ridere)|non (?:sai|vali|capisci) (?:niente|nulla)`,
    `(?:pointless|useless|rubbish|garbage|terrible) (?:chat ?bot|bot|app|ai|assistant)`,
    `nerv (?:mich )?nicht`,
    `(?:t es|tu es|es tu) (?:con|conne|bete|nul|debile)`,
    `waste of (?:my )?time|you had one job|thick as|(?:you|u) (?:suck|stink)|(?:ur|you re|youre|you) (?:so |really |a )?(?:dense|clueless|moron)`,
    `tijdverspilling|(?:doe|doet) (?:eens |es )?normaal|(?:je|jij) (?:snapt|kan|kunt) (?:er )?(?:niks|niets|geen reet)|(?:je|jij) (?:zeurt|bazelt|kletst)|(?:dom|lomp|traag) (?:ding|zeg)`,
    `zeitverschwendung|(?:du )?laberst|damlich\\w*|(?:du )?(?:redest|erzahlst) ${gap(2)}(?:mist|quatsch|mull|unsinn|blodsinn)|(?:du )?(?:checkst|raffst|kapierst) ${gap(2)}(?:nichts|nix)|(?:strunz|sau|stroh)?(?:dumm|doof|blod)(?= $)`,
    `perte de temps|pas (?:tres |vraiment |bien )?malin|(?:racontes|dis) (?:n importe quoi|des (?:betises|conneries))|n importe quoi(?= $)|tu ${gap(1)}(?:comprends|captes|piges) (?:rien|que dalle)`,
    `perdida de tiempo|no te enteras|que (?:tont|bob|lent|pesad|inutil|burr)\\w* (?:eres|sois)|(?:dices|decis) (?:tonterias|chorradas)|no (?:entiendes|pillas) (?:nada|una)`,
    `perdita di tempo|non (?:capisci|sai) (?:un tubo|un cavolo|una mazza|niente)|(?:sei|siete) ${gap(1)}(?:scem\\w|tont\\w|cretin\\w|imbecill\\w|dur\\w)|(?:dici|spari) (?:cavolate|sciocchezze|cazzate)`,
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
    `(?:have|got) (?:any )?(?:feelings?|emotions?)`,
    `(?:heb|hebt) (?:jij|je) ${gap(1)}gevoelens|(?:slaap|droom) (?:jij|je)(?: ook| wel| eens)?(?= $)`,
    `hast du ${gap(1)}gefuhle|(?:traumst|schlafst) du`,
    `(?:as|avez) (?:tu |vous )?(?:des )?(?:sentiments|emotions)|tu (?:reves|dors)(?= )`,
    `(?:tienes|sientes) (?:sentimientos|emociones)|(?:suenas|duermes) (?:tu)?(?= $)`,
    `hai (?:dei )?(?:sentimenti|emozioni)|(?:sogni|dormi) (?:mai|anche)`,
  )],
  ['who', or(
    `who (?:are|r) (?:you|u)|who dis|(?:what s|whats|what is) (?:your|ur) name|do you have a name|(?:how old|what age) are you|where (?:are you|do you) (?:from|live)|are you (?:married|single|a boy|a girl|male|female)|tell me about yourself|your (?:favou?rite|birthday|age)`,
    `wie (?:ben|zijt|bent) (?:je|jij|gij|ge|u)|hoe heet (?:je|jij)|heb je een naam|hoe oud ben (?:je|jij)|waar (?:woon|kom) (?:je|jij)|ben je (?:getrouwd|single|een jongen|een meisje|man of)|vertel (?:eens )?iets over jezelf|jouw? (?:lievelings\\w*|verjaardag|leeftijd)`,
    `wer (?:bist|seid) (?:du|ihr)|wie heisst du|wie ist dein name|hast du einen namen|wie alt bist du|wo (?:wohnst|kommst) du|bist du (?:verheiratet|single|ein junge|ein madchen|mannlich|weiblich)|erzahl (?:mal )?(?:was |etwas )?(?:uber|von) dir|dein (?:lieblings\\w*|geburtstag)`,
    `(?:tu es|t es|vous etes|c est|es tu) qui|qui (?:es tu|etes vous|t es|tu es)|(?:comment tu t appelles|tu t appelles comment|c est quoi ton nom|quel est ton nom)|(?:t as|tu as|quel) (?:quel )?age (?:as tu|en fait)?|tu (?:habites|viens) (?:d )?ou|(?:t es|tu es) (?:marie|celibataire|un garcon|une fille)|parle moi de toi`,
    `quien (?:eres|sois)|(?:tu )?quien eres|como te llamas|tienes nombre|(?:cual es )?tu nombre|cuantos anos tienes|(?:de donde eres|donde vives)|(?:estas|eres) (?:casad\\w|solter\\w|un chico|una chica|hombre o)|hablame de ti|cuentame (?:algo )?(?:de|sobre) ti`,
    `(?:ma )?(?:tu )?chi (?:sei|siete)|come ti chiami|(?:qual e )?il tuo nome|hai un nome|quanti anni hai|(?:di dove sei|dove (?:vivi|abiti))|sei (?:sposat\\w|single|un maschio|una femmina|maschio o)|parlami di te|raccontami (?:qualcosa )?di te`,
    `do you (?:like|eat|drink|enjoy|prefer)(?! to )|(?:your|ur) (?:fave|favou?rite) (?:colou?r|food|song|film|movie|animal|football|book|band|drink|number|city|place|country)`,
    `(?:je|jouw) (?:lievelings\\w*|favoriete (?:kleur|eten|film|dier|boek|stad|plek|land|muziek))|(?:hou|houd) (?:je|jij) van`,
    `dein\\w* lieblings\\w*|(?:magst|trinkst) du`,
    `(?:ta|ton|votre) ${gap(1)}(?:prefere\\w*|favori\\w*)|(?:tu aimes|aimes tu|vous aimez)`,
    `(?:cual es )?tu ${gap(1)}(?:favorit\\w|preferid\\w)|te gustan? (?:la|el|los|las)`,
    `(?:il|la) tu\\w ${gap(1)}(?:preferit\\w|favorit\\w)|ti piac(?:e|ciono) (?:la|il|i|le|l)`,
  )],
  ['love', or(
    `(?:i )?(?:love|luv|adore) (?:you|u)(?= )|marry me|will you (?:marry|go out|be my)|you(?: re| are) (?:cute|sweet|funny|hot|beautiful|amazing|the best|awesome|a star|a legend|a genius|so nice)|(?:be|are) my (?:friend|girlfriend|boyfriend)|go on a date with me`,
    `(?:ik )?hou van (?:je|jou|u)(?= )|(?:trouw|wil je trouwen) (?:met )?(?:me|mij)|je bent (?:lief|grappig|schattig|geweldig|de beste|top|een schat|een held|leuk)|(?:wil je|ben je) mijn (?:vriend\\w*)`,
    `ich liebe dich|hab dich lieb|heirate mich|willst du mich heiraten|du bist (?:suss|lustig|toll|der beste|die beste|super|ein schatz|klasse|genial|nett)|willst du mein\\w* freund\\w*`,
    `je t (?:aime|adore)|epouse moi|(?:tu veux|veux tu) (?:m epouser|sortir avec moi|etre mon)|(?:tu es|t es) (?:mignon\\w*|drole|adorable|genial\\w*|le meilleur|top|un amour|trop fort|gentil\\w*)`,
    `te (?:quiero|amo)(?! )|te (?:quiero|amo) mucho|te (?:quiero|amo)(?= $)|casate conmigo|(?:quieres|te quieres) (?:casarte|salir|ser mi)|eres (?:un crack|un sol|genial|muy majo|muy maja|el mejor|la mejor|un amor|una maquina|lo mas|grande|monisim\\w)`,
    `ti (?:amo|adoro|voglio bene)|sposami|(?:vuoi|ti va di) (?:sposarmi|uscire con me|essere mi\\w)|sei (?:carin\\w|simpatic\\w|il migliore|la migliore|un grande|un tesoro|fantastic\\w|un genio|fortissim\\w|dolce)`,
    `i (?:think i )?(?:like|love|fancy) (?:you|u)(?= )`,
    `(?:vind|vond) (?:je|jou) ${gap(1)}(?:leuk|lief|tof|grappig|geweldig)|(?:hou|houd) van (?:je|jou)|je bent ${gap(1)}(?:lief|grappig|leuk|tof|geweldig)`,
    `(?:mag|liebe|lieb) dich|du bist ${gap(1)}(?:lieb|suss|lustig|toll|witzig|nett|super)`,
    `je (?:t|vous) (?:aime|adore|apprecie)\\w*|(?:t es|tu es|vous etes) ${gap(1)}(?:drole|genial\\w*|adorable|gentil\\w*|sympa|top)`,
    `me caes (?:muy )?bien|te quiero(?= )|eres ${gap(1)}(?:gracios\\w|genial|majo|maja|un cielo)`,
    `mi (?:stai|sei) simpatic\\w|ti (?:amo|adoro|voglio bene)|sei ${gap(1)}(?:simpatic\\w|divertente|carin\\w|fort\\w|grande|un mito)`,
  )],
  ['how', or(
    `how (?:are|r) (?:you|u|things)|how (?:is|s) (?:it going|your day|life|everything)|how was your (?:day|night|weekend)|how (?:you|ya) doin\\w*|what s up|whats up|wassup|sup(?= $)|you (?:ok|alright|good)|what are you (?:doing|up to)|did you sleep`,
    `hoe (?:gaat|is) (?:het|t|ie|alles)(?: met)?|hoe gaat(?: ?ie| het)?|alles (?:goed|oke|kits|wel)|hoe (?:was|is) (?:je|jouw|uw) (?:dag|weekend|nacht)|wat (?:ben|doe) je (?:aan het doen|vandaag|nu)(?= $)|goed geslapen`,
    `wie (?:geht|gehts|gets|lauft|laufts)(?: (?:es|s))?(?: (?:dir|euch|so))?|alles (?:gut|klar|fit|okay|ok)|wie war (?:dein|euer) (?:tag|wochenende)|was (?:machst|treibst) du (?:so|gerade|grad|heute)|na (?:du|alles)|gut geschlafen`,
    `(?:comment )?(?:ca|sa) va(?: (?:ou quoi|bien|toi|et toi))?|comment (?:vas tu|allez vous|tu vas)|(?:tu vas|vous allez) bien|quoi de (?:neuf|beau)|(?:tu fais|vous faites) quoi (?:de beau|la|ce soir)?(?= $)|bien dormi|c etait comment ta journee`,
    `(?:como (?:estas|va|andas|te va|estais)|q tal|que tal)(?: (?:todo|la cosa|hoy|por ahi|todo por ahi))*|todo (?:bien|ok|guay)|que (?:haces|te cuentas|hay|pasa)(?= $)|como (?:ha ido|fue|te ha ido) (?:el|tu) dia|has dormido bien`,
    `(?:come|como) (?:stai|va|state|te la passi|butta)(?: (?:oggi|la vita|tutto))*|tutto (?:bene|ok|a posto)|(?:che|cosa) (?:fai|combini|si dice)(?: (?:di bello|oggi))?(?= $)|com e andata (?:oggi|la giornata)|dormito bene`,
    `(?:everything|you) (?:ok|okay|alright|good)(?= $)|having a good (?:day|one)`,
    `alles (?:goed|oke|ok|kits)|hoe (?:is het met|gaat het|gaat ie|was je)|lekker geslapen`,
    `alles (?:klar|gut|ok|fit)(?= $)|wie (?:geht s|gehts|geht es dir|war dein|lauft s)|was (?:machst du|geht ab)`,
    `(?:tout|ca) (?:va|roule|baigne)(?: bien)?(?= $)|(?:tu|vous) (?:vas|allez) bien|quoi de neuf|bien dormi(?= $)`,
    `todo (?:bien|ok|en orden)(?= $)|(?:como|que tal) (?:estas|andas|te va|el dia)|que (?:haces|cuentas)(?= $)|has dormido bien`,
    `tutto (?:bene|ok|a posto)(?= $)|come (?:va|stai|butta|e andata)(?= $)|(?:che|cosa) (?:fai|si dice)(?= $)|hai dormito bene`,
    `what (?:are|r|you|u) (?:you |u )?(?:up to|doing)(?= )`,
    `wat (?:ben|doe) je ${gap(1)}(?:doen|nu)?(?= $)`,
    `was (?:machst|treibst) du`,
    `(?:tu fais quoi|que fais tu|qu est ce que tu fais)`,
    `que (?:haces|estas haciendo)|que pasa(?= $)`,
    `che (?:fai|stai facendo|combini)(?: di bello)?`,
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
    `see (?:you|ya) (?:later|soon|tomorrow|around)|good night|speak soon|laters`,
    `tot (?:later|straks|morgen|ziens|gauw|snel|de volgende)|welterusten|slaap (?:lekker|zacht)|de groeten|houdoe`,
    `bis (?:spater|dann|bald|gleich|nachstes mal)(?= $)|gute nacht|schlaf (?:gut|schon)|tschuss\\w*|mach s gut|auf wiedersehen`,
    `a (?:plus|plus tard|demain|bientot|tout a l heure|la prochaine)(?= $)|bonne (?:nuit|soiree)|au revoir|dors bien`,
    `nos vemos|hasta (?:luego|manana|pronto|otra|ahora)(?= $)|adios|que descanses`,
    `ci (?:vediamo|sentiamo)|a (?:dopo|domani|presto|piu tardi)(?= $)|arrivederci|buonanotte|buona notte|sogni d oro`,
  )],
  ['hello', or(
    `hi+|hey+|heya|hello+|helo|hiya|howdy|yo+|good (?:morning|afternoon|evening|day)|morning|evening|greetings|anybody (?:there|home)|anyone there|test(?:ing)?(?: test)*|merry christmas|happy (?:new year|holidays|easter)`,
    `hoi+|hallo+|hey+|hai|ha(?= (?:ask|viantra|$))|hee|yo+|goede ?(?:morgen|middag|avond|dag)|goei?e ?(?:morgen|middag|avond|dag)|dag (?:ask|viantra)|joe+|is daar iemand|iemand (?:daar|thuis)|test|(?:zalig|vrolijk|prettig) kerstfeest|gelukkig nieuwjaar|fijne feestdagen`,
    `hallo+|hi|hey+|moin(?: moin)?|servus|gruss (?:gott|dich)|gruezi|guten (?:morgen|tag|abend|rutsch)|na(?= $)|huhu|ist (?:da )?jemand (?:da)?|jemand (?:da|zuhause)|test|frohe weihnachten|frohes neues`,
    `bonjour|bonsoir|salut|slt|coucou|cc|hello|hey+|wesh|yo|allo|(?:y a|il y a) quelqu un|test|joyeux noel|bonne (?:annee|fetes)|bonnes fetes`,
    `hola+|ola+|buenas(?: (?:tardes|dias))?|buenos dias|hey+|ey|que hay|hay alguien(?: ahi)?|prueba|feliz (?:navidad|ano)|felices fiestas`,
    `ciao+|salve|ehi+|ehila|hey+|buongiorno|buonasera|buon (?:giorno|pomeriggio|natale|anno)|c e (?:qualcuno|nessuno)|prova|test|buone feste`,
    `(?:happy|merry) (?:christmas|xmas|holidays|new year|easter|halloween)`,
    `(?:goeden?|goeie) ?(?:avond|morgen|middag|dag|navond)|(?:prettige|fijne|zalige|vrolijk\\w*|gelukkig) (?:kerst\\w*|feestdagen|pasen|nieuwjaar|dag)`,
    `guten (?:abend|morgen|tag)|(?:frohe|schone|frohes) (?:weihnachten|feiertage|ostern|neues jahr|neues)`,
    `(?:bonsoir|bonjour|rebonjour)|(?:joyeux|joyeuses|bonne) (?:noel|fetes|annee|paques|journee)`,
    `buen(?:as|os) (?:tardes|dias|noches)|feliz (?:navidad|ano|ano nuevo)|felices fiestas`,
    `buon(?:a|e)? ?(?:giorno|sera|pomeriggio|natale|anno|pasqua|feste)|salve`,
    `hol[ai]s?|holaa+|joehoe+|yoo?hoo+|hallootjes|hoi+|heyy+|hii+|ehil\\w|cucu|coucou`,
  )],
];
/** What may stand beside a greeting without turning it into a question. */
export const FILLER = new Set(('ottimo perfetto parfait perfecto ask viantra mate dude bro man buddy pal friend there you u ya so ok okay okey oke oki well right really very much a lot lots everyone everybody all again back bot robot dear x xx xxx im i m am off to bed the it is was that this for your help and then now just lol haha '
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
  ['knock', 'knock knock|klop klop|klopf klopf|toc toc'],
  ['rather', or(
    `(?:would|do) you rather|which came first|chicken or (?:the )?egg|pineapple ${gap(4)}pizza`, `(?:zou|wat zou|wat heb) je liever|kip of (?:het |de )?ei|ananas ${gap(4)}pizza`, `(?:wurdest du|was wurdest du) lieber|huhn oder (?:das )?ei|ananas ${gap(4)}pizza`,
    `(?:tu preferes|tu prefererais|tu preferais) ${gap(6)}ou|(?:l oeuf|oeuf) ou la poule|la poule ou l oeuf`, `(?:que )?(?:preferirias|prefieres) ${gap(6)}o|(?:el )?huevo o la gallina|la gallina o el huevo|pina ${gap(4)}pizza`, `(?:preferiresti|preferisci) ${gap(6)}o|(?:e nato prima|prima) l uovo o la gallina|l uovo o la gallina`,
  )],
  ['tell', or(
    `(?:tell|give|know|got|say|want) ${gap(3)}(?:jokes?|pun|something funny|riddle)|make me laugh|another (?:joke|one)(?= $)|a joke(?: please| pls)?(?= $)|(?:your best|dad) jokes?|(?:any|got) (?:any |some )?(?:good |bad )?(?:puns?|jokes?|riddles?)|puns?(?= $)`,
    `(?:vertel|ken|weet|geef|zeg|heb) ${gap(4)}(?:mop|mopje|moppen|grap|grapje|raadsel|iets grappigs)|maak me aan het lachen|(?:nog )?een (?:mop|mopje|grap|grapje|raadsel)`,
    `(?:erzahl\\w*|kennst|kenn|sag|hast|gib) ${gap(4)}(?:witz\\w*|ratsel|was lustiges|etwas lustiges)|bring mich zum lachen|(?:noch )?(?:ein|einen|n|nen) (?:witz|flachwitz|ratsel)`,
    `(?:raconte\\w*|connais|dis|donne|fais|sors) ${gap(4)}(?:blagues?|devinette|un truc drole|une vanne)|fais moi rire|(?:une|autre) (?:blague|devinette|vanne)`,
    `(?:cuenta\\w*|sabes|dime|di|dame) ${gap(4)}(?:chistes?|adivinanza|algo gracioso|broma)|hazme reir|(?:un|otro) chiste`,
    `(?:racconta\\w*|conosci|dimmi|sai|dammi|fammi) ${gap(4)}(?:barzellett\\w|indovinell\\w|battut\\w|qualcosa di divertente)|fammi ridere|(?:una|un altra) barzelletta`,
    `(?:say|tell me) something (?:funny|silly)|make me (?:laugh|smile|giggle)|be funny`,
    `(?:zeg|vertel) (?:eens |es |me )?iets (?:grappigs|geks)`,
    `(?:sag|erzahl) (?:mal |mir )*(?:was|etwas) (?:lustiges|witziges)`,
    `(?:dis|raconte) (?:moi |nous )?(?:un truc|quelque chose) (?:de )?(?:drole|marrant)|fais (?:moi )?rire`,
    `(?:dime|cuentame) algo (?:gracioso|divertido)`,
    `dimmi qualcosa di (?:divertente|buffo)`,
  )],
  ['told', or(
    `knock knock|what do you call (?:a|an)|why (?:did|does|do|don t|can t) (?:the|a|an)? ?(?:chicken|skeletons?|scarecrow|scientists?|ghosts?|eggs?|bicycle|banana|tomato|cow|duck|elephants?|fish|cats?|dogs?)|how (?:many|do you) (?:elephants?|people|programmers|men|women|giraffes?|cats) (?:does it|fit|to change|do you need|can you)|walks? into a bar|would you rather|if (?:a|an|the|i) ${gap(6)}(?:does that (?:make|mean)|is \\w+ (?:a|an) \\w+|what (?:would|happens))|what did (?:the|one) ${gap(3)}say to|ur turn|get it(?= $)|yo mama|what(?: s| is) (?:brown|green|red|yellow|black|orange|blue|white) and|which came first|chicken or (?:the )?egg|pineapple ${gap(4)}pizza|is (?:a )?(?:hot ?dog|cereal) (?:a )?(?:sandwich|soup)|(?:a|two|three) (?:man|men|guys?|nuns?|priest|horse|duck|bear) (?:walk|walks|go|goes|enter|enters|are|is) (?:in|into|sitting|on)|two (?:muffins|fish|peanuts|snakes)`,
    `klop klop|(?:waarom|hoe) (?:kunnen|kan|steekt|stak|lopen|loopt|heeft|hebben|dragen|zijn) (?:een |de |het )?(?:kip|skelet\\w*|geraamte\\w*|olifant\\w*|vis|vissen|spook|spoken|koe|koeien|eend\\w*|banaan|tomaat|blondje\\w*|belg\\w*|hollander\\w*)|hoeveel (?:olifanten|giraffen|blondjes|belgen|hollanders|katten|mensen|smurfen|eenden) ${gap(3)}(?:in een|in|nodig)|het is (?:groen|geel|rood|blauw|wit|zwart|oranje) en|(?:t|het) is (?:groen|geel|rood|blauw|wit|zwart|oranje)|komt een ${gap(3)}(?:bij|binnen)|er (?:lopen|zitten|zit|loopt) ${gap(2)}(?:twee|2|een) ${gap(3)}(?:op|in|aan)|wat is het verschil tussen (?:mij|jou|een blondje|een politicus|mijn (?:baas|schoonmoeder))|jantje|raad(?: raad)?(?= $)|(?:zou|wat zou|wat heb) je liever|kip of (?:het |de )?ei|ananas ${gap(4)}pizza|wat is (?:bruin|groen|geel|rood|zwart|wit|blauw|klein) en|twee ${gap(2)}(?:lopen|zitten|zwemmen|komen) ${gap(3)}(?:woestijn|bar|cafe|tegen)|wat zegt (?:een|de|het) ${gap(3)}tegen|raad eens|snap je hem|zegt de ene`,
    `klopf klopf|(?:treffen|trafen) sich (?:zwei|2|drei|ein)|kommt ein ${gap(4)}(?:zum|in|in die|zu)|(?:geht|sitzt|sitzen|steht) ${gap(2)}(?:ein|eine|zwei) ${gap(3)}(?:zum arzt|in der bar|in die kneipe|auf (?:der|einer|einem))|was ist (?:orange|grun|gelb|rot|blau|weiss|schwarz|braun|klein) ${gap(1)}(?:und|geht|mit)|(?:warum|wie) ${gap(1)}(?:konnen|kann|ging|geht|haben|sind) ${gap(1)}(?:skelette|huhn|huhner|elefanten|elefant|fische|geister|enten|bienen|beamte|blondinen)|wie viele (?:elefanten|blondinen|beamte|programmierer|giraffen) ${gap(3)}(?:passen|braucht|in)|sagt der (?:eine|andere)|fritzchen|verstehst du(?= $)|(?:wurdest du|was wurdest du) lieber|huhn oder (?:das )?ei|ananas ${gap(4)}pizza|wie nennt man (?:ein|eine|einen)|was macht (?:ein|eine) ${gap(3)}(?:im|in|am|auf|auf dem)|geht ein ${gap(3)}(?:zum|in|ins)|was sagt (?:ein|der|die) ${gap(3)}(?:zum|zur)`,
    `toc toc|c est l histoire d|(?:pourquoi|pk|pq|pkoi) (?:les|un|une|le|la) (?:canards?|poules?|squelettes?|poissons?|elephants?|vaches?|plongeurs|belges|blondes?|fantomes?|girafes?|moutons?|chats?)|(?:combien (?:de|d)) (?:elephants?|blondes|belges|girafes|canards|chats) ${gap(3)}(?:dans|faut|pour)|quel est le comble|que dit (?:un|une) ${gap(3)}(?:a|qui)|(?:qu est ce qui|c est quoi qui) est (?:vert|jaune|rouge|bleu|petit)|(?:un|deux) ${gap(3)}(?:entre|rentrent|entrent) dans un bar|si (?:je|un|une|on) ${gap(6)}(?:est ce que ca|ca fait|est ce que je|combien)|carambar|monsieur et madame|toto|(?:tu preferes|tu prefererais|tu preferais) ${gap(6)}ou|(?:l oeuf|oeuf) ou la poule|la poule ou l oeuf|ananas ${gap(4)}pizza|(?:c est|y a) (?:un|deux|une) (?:mec|gars|type|fous?|belges?|blonde) ${gap(1)}(?:qui|dans)|que fait (?:un|une) ${gap(3)}(?:dans|quand|sur)|t en fais une`,
    `toc toc|van dos|(?:va|iba|entra|llega|esto es) un ${gap(3)}(?:al medico|a un bar|en un bar|y le dice|que va)|(?:por que|porque) (?:los|las|el|la) (?:esqueletos?|gallinas?|pollo|elefantes?|peces|pez|vacas?|fantasmas?|patos?|gatos?)|(?:cuant[oa]s) (?:elefantes|leperos|gatos|jirafas|personas) ${gap(3)}(?:caben|hacen falta|en un)|(?:que le dice|que hace|en que se parece|cual es el colmo) (?:un|una|el|de)|jaimito|(?:que )?(?:preferirias|prefieres) ${gap(6)}o|(?:el )?huevo o la gallina|la gallina o el huevo|pina ${gap(4)}pizza|(?:sabes|sabias|te sabes) (?:aquel|el del|el de)|(?:cual es el (?:animal|pez|santo|colmo))|si (?:los|las|el|la|un|una) ${gap(7)}(?:cuant[oa]s|por que|entonces|que pasa)|lo pillas(?= $)|se cae el del medio`,
    `toc toc|(?:cosa|che) (?:fa|fanno|dice|disse|ci fa) (?:un|una|due|il|la) ${gap(3)}(?:in|a|al|quando|sul)|qual e il colmo|(?:perche) (?:gli|le|i|il|la|un) (?:scheletr\\w|gallin\\w|elefant\\w|pesc\\w|mucc\\w|fantasm\\w|carabinier\\w|papere)|quanti (?:elefanti|carabinieri|gatti|giraffe) ${gap(3)}(?:ci stanno|servono|entrano|in)|pierino|(?:preferiresti|preferisci) ${gap(6)}o|(?:e nato prima|prima) l uovo o la gallina|l uovo o la gallina|ananas ${gap(4)}pizza|(?:sai|sapete) (?:perche|come si chiama|la differenza)|qual e l animale|(?:un uomo|un carabiniere|un tizio) entra|(?:ci sono|c e|entra) (?:un|due) ${gap(4)}(?:in un bar|dal medico|e un)|se (?:un|una|il|la|i|mangio|io) ${gap(6)}(?:allora|quanti|quante|cosa succede)|la sai(?: gia)?|l hai capita`,
    `(?:i have|i ve got|heard) (?:a|the) (?:\\w+ )?(?:joke|one about)|once upon a time|did you hear (?:about|the one)|what s the difference between (?:a|an) (?:\\w+ ){1,4}and (?:a|an)`,
    `toppunt van|(?:ken|kende) je die (?:van|mop|grap)|er was eens|(?:komt|lopen|liep|zitten|staan) ${gap(1)}(?:een|twee|2) ${gap(3)}(?:bij de dokter|in de woestijn|in een bar|een cafe)|het is (?:wit|groen|geel|rood|zwart|blauw|oranje|bruin|klein|rond) en`,
    `was ist (?:weiss|grun|gelb|rot|schwarz|blau|orange|braun|klein) und|(?:kennst|kennste) (?:du )?den (?:schon|mit|von|witz)|es war einmal|(?:geht|kommt|sitzt|sitzen|gehen|treffen) ${gap(1)}(?:ein|eine|zwei) ${gap(3)}(?:zum arzt|in eine bar|in die kneipe|beim arzt|im wartezimmer)`,
    `comble (?:de|pour|du|d)|(?:deux|trois|2|3) ${gap(1)}(?:tomates|poissons|vaches|oeufs|patates|fous) ${gap(2)}(?:traversent|discutent|marchent|dans|sur)|il etait une fois|qu est ce qui est (?:jaune|vert|rouge|petit|noir|blanc|rond)|tu connais (?:la blague|l histoire|celle)`,
    `colmo (?:de|para|del)|habia una vez|(?:sabes|sabeis|te sabes) (?:el|aquel|ese) (?:chiste|del|de)|que le dice (?:un|una|el|la)|en que se parece\\w*|que es (?:blanco|verde|rojo|amarillo|negro) y`,
    `colmo (?:per|di|del|dei)|c era una volta|(?:un|due|2) ${gap(1)}(?:pomodor[oi]|carabinier[ei]|pesc[ei]|uov[oa]) ${gap(2)}(?:attravers\\w*|entra\\w*)|(?:la sai|sapete|conosci) (?:quella|l ultima)|cosa (?:dice|fa|fanno) (?:un|una|due)`,
  )],
  ['silly', or(
    `(?:my|the|mijn|mn|m n|onze|mein|meine|unser|unsere|mon|ma|mi|il mio|la mia|mio|mia|la|el) (?:${THING}) ${gap(5)}(?:${ACTS_HUMAN})`,
    `(?:my|the|mijn|mn|m n|onze|mein|meine|unser|unsere|mon|ma|mi|il mio|la mia|mio|mia|al mio|a mi) (?:${PET}) ${gap(5)}(?:${ACTS_HUMAN})`,
    `(?:peleado|discutido|ruzie|gestritten|argued|fight|fought|dispute|litigato) (?:con|met|mit|with|avec) (?:la|el|the|my|mijn|de|dem|der|meinem|meiner|il|mon|ma|mi|una) (?:${THING})`,
    'does (?:monday|the moon|my cat|a fish) know|lunedi lo sa|weet (?:maandag|een vis) (?:dat|dat hij)|weiss (?:der montag|ein fisch) dass|est ce que (?:le lundi|un poisson) sai\\w*|sabe (?:el lunes|un pez) que',
    `(?:my|our|mijn|mn|onze|mein|unser|mon|notre|mi|nuestra|il mio) (?:fridge|freezer|wallet|koelkast|portemonnee|kuhlschrank|frigo|porte monnaie|nevera|cartera|frigorifero|portafoglio) ${gap(4)}(?:emptier|leger|leerer|plus vide|mas vaci\\w|piu vuot\\w)`,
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
    `(?:my|the) (?:printer|wifi|laptop|computer|phone|tv|router) (?:won t|wont|doesn t|doesnt|isn t|keeps|stopped)(?= )`,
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
    `chi ha vinto ${gap(3)}(?:sanremo|festival|eurovision|scudetto|mondiali)|(?:who|wie|wer|qui|quien) (?:won|wins|won er|a gagne|gano|hat|heeft) ${gap(3)}(?:eurovision\\w*|songfestival|esc|oscars?|grammys?|benidorm)`,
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
    `(?:meaning|purpose) of life|when is (?:mother s|father s|mothers|fathers|valentine s) day|how many (?:legs|bones|planets|teeth|centimet\\w*|grams)(?= )|how (?:old|big|heavy|fast|high|far|hot) (?:is|are) (?:the (?:sun|earth|universe|moon))|do (?:fish|cats|dogs|birds|bees|cows|ants|spiders)(?= )|why (?:is|are|do) (?:the sky|water|cats|dogs|birds|bees|leaves)(?= )`,
    `zin van het leven|wanneer is (?:het )?(?:moederdag|vaderdag|valentijn\\w*)|hoeveel (?:poten|botten|planeten|tanden|gram|centimeter)(?= )|hoe (?:oud|groot|zwaar) is de (?:zon|aarde|maan)|(?:hebben|kunnen|slapen|dromen|drinken) (?:vissen|katten|honden|vogels|bijen|koeien|spinnen)(?= )|waarom (?:is|zijn|hebben|slapen) (?:de lucht|water|katten|honden|vogels|bananen)(?= )`,
    `sinn des lebens|wann ist (?:muttertag|vatertag|valentinstag)|wie ?viele? (?:beine|knochen|planeten|zahne|gramm|zentimeter)(?= )|wie (?:alt|gross|schwer|hoch|weit|heiss) ist (?:die (?:sonne|erde)|der mond)|(?:haben|konnen|schlafen|traumen|trinken) (?:fische|katzen|hunde|vogel|bienen|kuhe|spinnen)(?= )|warum (?:ist|sind|haben|schlafen) (?:der himmel|wasser|katzen|hunde|vogel|bananen)(?= )`,
    `sens de la vie|c est quand (?:la )?(?:fete des (?:meres|peres)|saint valentin)|combien (?:de|d|y a t il de) (?:pattes|os|planetes|dents|grammes|centimetres)(?= )|les (?:poissons|chats|chiens|oiseaux|abeilles|vaches|araignees) (?:ont|dorment|revent|boivent|peuvent)(?= )|pourquoi (?:le ciel|l eau|les chats|les chiens|les oiseaux|les bananes)(?= )`,
    `sentido de la vida|cuando es (?:el )?(?:dia (?:de la madre|del padre)|san valentin)|cuant[oa]s (?:patas|huesos|planetas|dientes|gramos|centimetros)(?= )|(?:tienen|duermen|suenan|beben|pueden) ${gap(1)}(?:los|las) (?:peces|gatos|perros|pajaros|abejas|vacas|aranas)(?= )|por que (?:el cielo|el agua|los gatos|los perros|los pajaros|los platanos)(?= )`,
    `senso della vita|quando e (?:la )?(?:festa (?:della mamma|del papa)|san valentino)|quant[eiao] (?:zampe|ossa|pianeti|denti|grammi|centimetri)(?= )|(?:pesci|gatti|cani|uccelli|api|mucche|ragni) (?:hanno|dormono|sognano|bevono|possono)(?= )|perche (?:il cielo|l acqua|i gatti|i cani|gli uccelli|le banane)(?= )`,
  )],
  ['home', or(
    `(?:how (?:do|can) i|how to|get) ${gap(3)}(?:unclog|fix|repair|clean|remove|descale|sew|iron|paint|get rid of|hang|change) (?:my|a|the|an|\\w+ stains?) ${gap(2)}(?:sink|toilet|washing machine|stains?|tap|bike tyre|shirt|wall|tyre|ants|mould|drain|oven|filter|light|diaper|nappy)?|(?:movie|film|series|show|book|song|game|podcast) (?:recommendation|should i (?:watch|read|play)|to (?:watch|read) tonight)|what should i (?:watch|read|wear|name|call)|horoscope|zodiac|i m a (?:virgo|leo|scorpio|taurus)|(?:lose|gain) weight|gift (?:idea|for)|baby names?`,
    `(?:hoe (?:krijg|maak|herstel|repareer|verwijder|vervang)) (?:je|ik) ${gap(4)}(?:schoon|vlek\\w*|verstopt\\w*|weg|los|gootsteen|band|kraan|wasmachine|afvoer)|vlekken|(?:film|serie|boek|podcast) (?:aanraden|tip|kijken|lezen)|welke (?:film|serie|boek) |wat (?:zal|moet) ik (?:kijken|lezen|aandoen)|horoscoop|sterrenbeeld|afvallen|cadeau (?:voor|idee)|babynaam|babynamen`,
    `wie (?:bekomme|kriege|repariere|entferne|reinige|flicke|wechsle) ich ${gap(5)}(?:raus|weg|sauber|flecken?|abfluss|fahrrad|wasserhahn|waschmaschine|schimmel|reifen)?|(?:rotwein)?flecken|(?:film|serie|buch|podcast) ?tipp|welche(?:n|s)? (?:film|serie|buch) |was soll ich (?:schauen|gucken|lesen|anziehen)|horoskop|sternzeichen|abnehmen|geschenk\\w* (?:fur|idee)|babynamen?`,
    `comment (?:je |on )?(?:enlever|nettoyer|reparer|deboucher|changer|detartrer|enleve|nettoie|repare|debouche) (?:une|un|le|la|l|mon|ma|des) ${gap(2)}(?:taches?|evier|toilettes?|robinet|machine|pneu|four|moisissures?|ampoule)?|(?:quel|quelle) (?:film|serie|livre) |(?:un|une) (?:film|serie|livre) (?:a|pour) (?:regarder|lire|ce soir)|horoscope|signe astrologique|perdre du poids|maigrir|idee cadeau|cadeau pour|prenoms?`,
    `como (?:quito|limpio|arreglo|desatasco|cambio|elimino|quitar|limpiar|arreglar|desatascar) (?:una|un|el|la|las|los|mi) ${gap(2)}(?:manchas?|fregadero|vater|grifo|lavadora|rueda|horno|moho|bombilla)|(?:que|una|un) (?:peli|pelicula|serie|libro) (?:veo|me recomiendas|para|leo)|que me pongo|horoscopo|signo del zodiaco|adelgazar|perder peso|regalo para|idea de regalo|nombres? (?:de|para) (?:bebe|mi (?:perro|gato|hijo|hija))`,
    `come (?:tolgo|pulisco|riparo|sturo|cambio|elimino|togliere|pulire|riparare|sturare) (?:una|un|il|la|le|i|l) ${gap(2)}(?:macchi[ae]|lavandino|water|rubinetto|lavatrice|gomma|forno|muffa|lampadina)|(?:che|quale|un|una) (?:film|serie|libro) (?:guardo|mi consigli|da|leggo)|cosa mi metto|oroscopo|segno zodiacale|dimagrire|perdere peso|regalo per|idea regalo|nom[ei] per (?:il|la|un) (?:cane|gatto|bambin\\w|figli\\w)`,
    `how (?:do|to) (?:i |you )?(?:tie|knit|sew|fold|draw|whistle|juggle)(?= )|(?:watch|see|binge) on (?:netflix|tv)|on netflix|what (?:should|shall|can) i (?:wear|name|call|watch)(?= )`,
    `hoe (?:strik|knoop|brei|vouw|teken|kweek|plant) (?:je|ik)|op netflix|wat (?:moet|zal|kan|zou) ik ${gap(1)}(?:kijken|lezen|aantrekken|aandoen)`,
    `wie (?:bindet|knotet|strickt|faltet|zeichnet|pflanzt) (?:man|ich)|auf netflix|was (?:soll|kann|konnte) ich ${gap(2)}(?:schauen|gucken|lesen|anziehen)`,
    `comment (?:on |je )?(?:faire|fait|nouer|tricoter|plier|dessiner|planter|dresser) ${gap(3)}(?:noeud|cravate|echarpe|avion en papier)|sur netflix|(?:que|quoi) (?:regarder|lire|porter)(?= )`,
    `como (?:se hace|hago|hacer|se ata|coser|dibujar) ${gap(3)}(?:nudo|corbata|bufanda|avion de papel)|en netflix`,
    `come si (?:fa|allaccia|cuce|piega|disegna) ${gap(3)}(?:nodo|cravatta|sciarpa|aereo di carta)|su netflix`,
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
    `(?:my|the) (?:\\w+ )?(?:bike|car|phone|wallet|laptop|bag) (?:was|got|is|has been|just got) (?:stolen|nicked|wrecked|smashed)|(?:stole|nicked) my (?:bike|phone|wallet|car|laptop)|(?:don t|dont|not) feel\\w* (?:very |so |too |that )?(?:well|great|good)|feeling (?:unwell|rough|awful|terrible)|under the weather`,
    `(?:fiets|auto|gsm|telefoon|portemonnee|tas|laptop) ${gap(1)}(?:gestolen|gejat|gepikt)|voel me ${gap(2)}(?:niet ${gap(2)}(?:lekker|goed|top)|slecht|beroerd|rot)|ziek (?:thuis|in bed)`,
    `geklaut|gestohlen|(?:mir gehts|mir geht es|mir geht s|gehts mir|geht es mir) ${gap(2)}(?:nicht|schlecht|mies|beschissen)|(?:fuhl|fuhle) mich ${gap(2)}(?:nicht|schlecht|mies|krank)|krank im bett|nicht bestanden`,
    `(?:m a|m ont|m avait) vole|(?:vole|casse) mon (?:velo|telephone|portable|vtt|scooter|ordi)|(?:me sens|vais) ${gap(1)}pas ${gap(2)}(?:bien|top|en forme)|clouee? au lit`,
    `me (?:han robado|robaron|robo) (?:la|el|mi) (?:bici|coche|movil|moto|cartera|patinete)|no me (?:encuentro|siento) ${gap(2)}bien|(?:encuentro|siento) (?:fatal|mal)|no (?:he aprobado|aprobe)`,
    `(?:hanno|ha) rubato (?:la|il|l) ${gap(1)}(?:bici|bicicletta|auto|macchina|telefono|motorino|portafoglio)|non (?:mi sento|sto) ${gap(2)}(?:bene|granche)|(?:mi sento|sto) (?:male|malissimo|uno schifo)|non ho passato`,
  )],
  ['hungry', or(
    '(?:i m|im|so|i am) (?:hungry|starving|thirsty)|(?:craving|dying for) (?:pizza|chocolate|a burger|sushi)', '(?:heb|zo n|veel) (?:honger|dorst|trek)|sterf van de honger', '(?:hab|habe|so) (?:viel |grossen )?(?:hunger|durst)|bin hungrig|verhunger\\w*', '(?:j ai|trop|tres) (?:la dalle|faim|soif)|creve de faim', '(?:tengo|que|mucha) (?:hambre|sed)|muert\\w de hambre', '(?:ho|che|tanta) (?:fame|sete)|muoio di fame',
  )],
  ['grief', or(
    `(?:my|mijn|mn|m n|onze|mein|meine|unser|unsere|mon|ma|notre|mi|nuestr\\w|mio|mia|il mio|la mia|il nostro) (?:beloved |sweet |kleine |liebe |old )?${ANIMAL_OR_KIN} ${gap(4)}${DIED}`,
    `(?:se me ha muerto|se me murio) (?:el|la|mi) ${ANIMAL_OR_KIN}|(?:mi e|m e|ci e) mort\\w (?:il|la|mio|mia) ?${ANIMAL_OR_KIN}|(?:se me ha muerto|se murio|ha muerto|murio|se ha muerto|e morto|e morta|ho perso|perdi a|he perdido a|j ai perdu|i lost|ik verloor|ik ben (?:mijn|m n)) (?:mi|mio|mia|il mio|la mia|mon|ma|my|mijn|m n) ${ANIMAL_OR_KIN}`,
    'funeral (?:tomorrow|today|yesterday)|begrafenis (?:morgen|vandaag|gisteren)|beerdigung (?:morgen|heute|gestern)|enterrement (?:demain|hier|aujourd hui)|(?:funeral|entierro) (?:manana|hoy|ayer)|funerale (?:domani|oggi|ieri)',
    `passed away|funeral|(?:my|our) (?:grandfather|grandmother|grandad|nan|nana|uncle|aunt|dad|mum|dog|cat) (?:has |just )?died|lost my (?:dad|mum|father|mother|dog|cat|gran\\w*|husband|wife|brother|sister)`,
    `begrafenis|(?:papa|mama|vader|moeder|oma|opa|hond|kat) ${gap(2)}(?:overleden|verloren|gestorven)`,
    `beerdigung|(?:papa|mama|vater|mutter|oma|opa|hund|katze) ${gap(3)}(?:verloren|gestorben|verstorben)|trauerfall`,
    `enterrement|perdu mon (?:pere|chien|chat|grand pere|mari|frere)|perdu ma (?:mere|grand mere|femme|soeur|chienne)`,
    `(?:se (?:me )?ha muerto|murio|fallecio) (?:mi|el|la)|entierro|funeral|perdido a mi`,
    `(?:e|sono) mort\\w (?:il mio|la mia|mio|mia)|funerale|(?:perso|persa) (?:mio|mia|il mio|la mia) (?:padre|madre|nonn\\w|cane|gatto)`,
  )],
  ['good', or(
    `(?:passed|aced|nailed) (?:my|the|all my) ${gap(2)}(?:exams?|test|driving test|finals|course|interview)|got (?:the|a|my) (?:job|promotion|raise|degree|diploma|licen[cs]e|dream job)|(?:i|we) (?:won|graduated|got engaged|got married|bought a house)|(?:i m|we re|she s|my wife is) (?:pregnant|engaged|expecting)|(?:my )?(?:son|daughter|baby|kid) (?:was born|took|said|passed|got|just)|(?:adopted|got) (?:a|my first) (?:dog|cat|puppy|kitten)|best day|so happy|good news|i did it|(?:she|he) said yes|got (?:in|accepted) (?:to|into)|proposed to me|paid off my`,
    `(?:geslaagd|\\w*examen ${gap(2)}gehaald|rijbewijs gehaald|gehaald is gehaald|afgestudeerd|diploma (?:gehaald|binnen)|promotie (?:gekregen|gemaakt)|nieuwe baan|opslag gekregen|zwanger|verloofd|(?:ben|zijn) (?:papa|mama|oma|opa) geworden|eerste stapjes|eerste woordje|gewonnen|huis gekocht|puppy|kitten|goed nieuws|dolblij|zo blij)`,
    `(?:bestanden|prufung geschafft|abi geschafft|fuhrerschein (?:bestanden|geschafft)|abschluss (?:geschafft|in der tasche)|befordert|neuen job bekommen|zusage bekommen|gehaltserhohung|schwanger|verlobt|(?:papa|mama|oma|opa|onkel|tante) geworden|erste schritte|ersten schritte|gewonnen|haus gekauft|welpen?|gute nachricht\\w*|so glucklich|mega happy)`,
    `(?:j ai|on a|elle a|il a) ${gap(2)}(?:reussi|eu) (?:mon|mes|le|son|l) ${gap(1)}(?:exam\\w*|bac|permis|concours|partiels|diplome)|(?:decroche|trouve|eu) (?:le|un|mon) (?:job|cdi|boulot|poste)|promotion|augmentation|enceinte|fiancee?s?|(?:suis|devenue?) (?:papa|maman|tonton|tata|mamie)|premiers pas|premier mot|(?:j ai|on a) gagne|achete (?:une|la) maison|bonne nouvelle|trop (?:content\\w*|heureu\\w*)|adopte un\\w*`,
    `(?:he|hemos|ha) ${gap(1)}(?:aprobado|sacado) ${gap(3)}(?:examen|carnet|selectividad|oposicion\\w*|todo|curso)?|(?:me han|me) (?:ascendido|subido el sueldo|cogido|contratado)|nuevo trabajo|embarazada|prometid\\w|(?:soy|voy a ser) (?:padre|madre|abuel\\w|ti\\w)|primeros pasos|primera palabra|(?:he|hemos) ganado|comprado (?:una|la) casa|buenas noticias|(?:muy|super|tan) (?:feliz|content\\w)|adoptado (?:un|una)`,
    `(?:ho|abbiamo|ha) ${gap(1)}(?:passato|superato|preso) ${gap(1)}(?:l |la |il |un )?(?:esame|esami|patente|maturita|concorso|laurea|promozione|aumento)|(?:mi sono|si e) laureat\\w|promoss\\w|nuovo lavoro|(?:sono )?incinta|fidanzat\\w ufficialmente|(?:sono|sto per diventare|diventat\\w) (?:papa|mamma|nonn\\w|zi\\w)|primi passi|prima parola|(?:ho|abbiamo) vinto|comprato casa|buone notizie|(?:cosi|troppo|super) (?:felice|content\\w)|adottato un\\w?`,
    `(?:got|been|just|getting) promoted|(?:got|a) promotion|got (?:accepted|into (?:uni\\w*|college|med\\w*|law school)|my (?:results|degree))|(?:getting|got) (?:married|engaged)|(?:had|having) (?:a|our|my) ${gap(1)}(?:baby|son|daughter)|bought (?:a|our|my) ${gap(2)}(?:house|flat|home|apartment)|(?:i|we) (?:did it|made it|won)(?= $)|became (?:a|an) (?:dad|mum|aunt|uncle|grand\\w*)`,
    `(?:ga|gaan) ${gap(2)}trouwen|(?:ben|zijn) ${gap(2)}(?:getrouwd|verloofd|zwanger|aangenomen)|promotie (?:gekregen|gemaakt)|(?:huis|appartement|flat) gekocht|(?:baby|zoon|dochter|zoontje|dochtertje) (?:gekregen|geboren)|(?:papa|mama|oma|opa|oom|tante) geworden|(?:rijbewijs|examen) (?:gehaald|binnen)`,
    `(?:ich|wir) (?:heirate\\w*|habe\\w* geheiratet)|befordert|verlobt|(?:haus|wohnung) gekauft|(?:baby|sohn|tochter|kind) (?:bekommen|geboren)|(?:bin|sind|ist) ${gap(1)}(?:schwanger|(?:vater|mutter|tante|oma|opa|onkel) geworden)|(?:prufung|fuhrerschein|abi|abitur|examen|klausur) ${gap(2)}(?:bestanden|geschafft)|(?:job|stelle|zusage|studienplatz) (?:bekommen|gekriegt)`,
    `(?:je me|on se|nous nous) mari\\w+|(?:eu|obtenu|decroche) (?:une|ma|mon|un|le|la) ${gap(1)}(?:promotion|poste|job|cdi|augmentation|permis|bac|diplome|concours|master|licence)|fiance\\w*|eu un (?:bebe|fils|enfant)|(?:suis|est) (?:enceinte|papa|maman|promue?|diplomee?)|achete ${gap(2)}(?:maison|appart\\w*)`,
    `(?:me|nos) cas(?:o|amos)(?= )|ascendid\\w|ascenso|prometid\\w|(?:tenido|tuvimos) (?:un|una) ${gap(1)}(?:bebe|hij\\w|nin\\w)|(?:he|hemos) aprobado|aprobe|embarazad\\w|comprado ${gap(2)}(?:casa|piso)|(?:conseguido|me han dado) (?:el|un) (?:trabajo|puesto|curro)|me he graduado`,
    `mi sposo|ci sposiamo|mi sono sposat\\w|(?:avuto|ho|ottenuto|preso) (?:una|la) promozione|promoss\\w|e nat\\w (?:un |il |una |la |nostr\\w |mi\\w )*(?:bambin\\w|figli\\w|nipotin\\w)|(?:preso|passato|superato) (?:la patente|l esame|gli esami)|laureat\\w|incinta|comprato (?:la )?casa|(?:avuto|trovato|ottenuto) (?:il|un) (?:posto|lavoro)`,
    `eu (?:une|ma|mon|un|le|la) (?:promotion|promo|permis|poste|job|cdi|augmentation|bac|diplome)`,
    `tener (?:un |una |a nuestr\\w )(?:bebe|hij\\w|nin\\w)`,
    `avuto (?:un|una|il nostro|la nostra) (?:bambin\\w|figli\\w)`,
    `(?:just|zojuist|net|gerade) (?:ein |een |a )?(?:baby|kind) (?:gekregen|bekommen)`,
    `last day (?:at|of) (?:work|school|my job)|(?:quit|stopped|gave up) (?:smoking|drinking|my job)|retir(?:ed|ing) (?:today|tomorrow|this|next)|(?:first|second) (?:steps|tooth|word) today`,
    `laatste (?:werk|school)dag|gestopt met (?:roken|drinken|werken)|(?:met pensioen|op pensioen)`,
    `letzter (?:arbeitstag|schultag)|(?:mit dem )?(?:rauchen|trinken) aufgehort|(?:in rente|in den ruhestand)`,
    `dernier jour (?:de|au|d) (?:boulot|travail|taf|ecole|bureau)|arrete (?:de )?(?:fumer|boire)|a la retraite`,
    `ultimo dia (?:de|en) (?:trabajo|curro|clase|la oficina)|(?:he )?dejado de (?:fumar|beber)|me (?:jubilo|he jubilado)`,
    `ultimo giorno (?:di|in) (?:lavoro|scuola|ufficio)|smesso di (?:fumare|bere)|(?:vado|sono) in pensione`,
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
    `my ex\\w*|(?:broke up|dumped me|ghosted|cheated on|heartbr\\w+|divorc\\w+|(?:left|leaving) me|stood me up|unrequited)`,
    `(?:mijn|mn|m n) ex\\w*|(?:heeft het uitgemaakt|(?:het is|t is) uit|gedumpt|geghost|vreemdgegaan|gebroken hart|liefdesverdriet|gescheiden|scheiding)`,
    `mein(?:e|em|en|er)? ex\\w*|(?:schluss gemacht|verlassen worden|hat mich verlassen|geghostet|betrogen|liebeskummer|gebrochenes herz|scheidung|getrennt)`,
    `mon ex|mon ex copain|ma ex|(?:m a (?:largue\\w*|quitte\\w*|ghoste\\w*|trompe\\w*|plaque\\w*)|rupture|coeur brise|chagrin d amour|divorce\\w*|on s est (?:separes?|quittes?))`,
    `mi ex\\w*|(?:me ha (?:dejado|puesto los cuernos|hecho ghosting)|me dejo (?:mi|por|plantad\\w)|ruptura|corazon roto|mal de amores|divorci\\w+|hemos roto|hemos cortado)`,
    `(?:il mio|la mia|mia|mio) ex|(?:mi ha (?:lasciat\\w|mollat\\w|tradit\\w|ghostat\\w)|cuore (?:spezzato|infranto)|pene d amore|divorzi\\w+|ci siamo (?:lasciati|mollati))`,
  )],
  ['crush', or(
    '(?:in love with|crush on|first date|tinder|bumble|hinge|swiped)|still single|third wheel', 'verliefd|eerste date|tinder|nog steeds (?:single|vrijgezel)', 'verliebt|erstes date|tinder|immer noch single',
    'amoureu\\w+|premier rdv|premier rencard|tinder|toujours celibataire', 'enamorad\\w|primera cita|tinder|sigo solter\\w', 'innamorat\\w|primo appuntamento|tinder|ancora single',
  )],
  ['nervous', or(
    `(?:so |really |mega |super )?(?:nervous|anxious|stressed|scared) ${gap(3)}(?:about|for|exam|interview|tomorrow|presentation|work|today)?|first day (?:at|of|in) (?:my |the )?(?:new )?(?:job|work|school|uni)|(?:exam|interview|presentation|driving test|surgery|dentist) (?:tomorrow|today|next week)|(?:give|giving|hold) a speech|stage fright`,
    `(?:zo |echt |mega )?(?:zenuwachtig|nerveus|gestrest|gespannen)|eerste (?:werkdag|dag op)|(?:examen|sollicitatie\\w*|presentatie|rijexamen|operatie|tandarts) (?:morgen|vandaag|volgende week)|(?:speech|toespraak) (?:houden|geven)|plankenkoorts`,
    `(?:so |echt |mega |voll )?(?:nervos|aufgeregt|gestresst|angespannt)|ersten? (?:tag|arbeitstag)|(?:prufung|vorstellungsgesprach|prasentation|fahrprufung|operation|zahnarzt) (?:morgen|heute|nachste woche)|rede halten|lampenfieber`,
    `(?:trop |tres |hyper )?(?:stresse\\w*|nerveu\\w+|angoisse\\w*|le trac)|premier jour (?:de|au|dans)|(?:examen|entretien|presentation|permis|operation|dentiste) (?:demain|aujourd hui|la semaine prochaine)|(?:faire|tenir) un discours`,
    `(?:muy |super |tan )?(?:nervios\\w*|estresad\\w|agobiad\\w)|primer dia (?:de|en)|(?:examen|entrevista|presentacion|operacion|dentista) (?:manana|hoy|la semana que viene)|dar un discurso|panico escenico`,
    `(?:troppo |molto |super )?(?:nervos\\w|agitat\\w|stressat\\w|in ansia|ansios\\w)|primo giorno (?:di|a|al|in)|(?:esame|colloquio|presentazione|operazione|dentista) (?:domani|oggi|la prossima settimana)|fare un discorso`,
    `wish me luck|fingers crossed|(?:interview|exam|presentation|surgery|operation|driving test) (?:is )?(?:tomorrow|today|in an hour)|(?:have|got) (?:a|an|my) ${gap(2)}(?:interview|exam|driving test|presentation|operation)(?= )`,
    `(?:sollicitatie\\w*|rijexamen|examens?|tandarts|operatie|presentatie) ${gap(1)}(?:morgen|vandaag|straks)|(?:morgen|vandaag|straks) ${gap(3)}(?:sollicitati\\w*|rijexamen|examens?|tandarts|operatie|presentatie|presenteren)|duim(?:en)? ${gap(1)}voor (?:me|mij)|zenuwachtig|gestrest`,
    `vorstellungsgesprach|fahrprufung|(?:morgen|heute) ${gap(3)}(?:prufung|klausur|op|operation|zahnarzt|prasentation)|druck\\w* (?:mir )?(?:die )?daumen|nervos|aufgeregt|gestresst|lampenfieber`,
    `entretien d embauche|souhaite\\w* (?:moi|nous) (?:bonne chance|bon courage)|j ai le trac|(?:examen|oral|operation|dentiste) demain`,
    `(?:tengo|manana) ${gap(3)}(?:entrevista|examen|operacion|presentacion|dentista)|desea\\w*me suerte|nervios\\w|agobiad\\w|estresad\\w`,
    `colloquio|(?:domani|oggi) ${gap(2)}(?:esame|operazione|dentista|presentazione)|in bocca al lupo|agitat\\w|in ansia|stressat\\w|nervos\\w`,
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
    `(?:didn t|haven t) (?:sleep|slept)|need (?:a )?(?:sleep|nap)(?= $)|(?:work|this week) is killing me|so much to do|stressed (?:out|about|from)`,
    `(?:dood|bek\\s?af|heel) ?(?:moe|op)(?= $)|slecht geslapen|te druk op het werk`,
    `hundemude|erschopft|fix und fertig|schlecht geschlafen|ausgelaugt|muskelkater`,
    `(?:trop|tellement|super|hyper|creve\\w*|morte?) (?:fatiguee?|de fatigue)|creveee?(?= )|epuisee?|mal dormi|nuit blanche|gueule de bois|(?:sale|longue|grosse) (?:journee|semaine)(?= $)`,
    `muert\\w de (?:sueno|cansancio)|he dormido (?:fatal|mal|poco)|(?:vaya|menudo|menuda) (?:dia|semana|lunes)(?= )`,
    `stanc\\w (?:mort\\w|da morire)|sfinit\\w|esaust\\w|distrutt\\w|ho dormito (?:male|poco)|che (?:giornata|settimana)(?= $)|a pezzi`,
  )],
  ['bored', or(
    `(?:so |i m |im |really |dead )?bored|boring (?:day|meeting|lecture|sunday|class)|nothing to do|kill(?:ing)? time|pretending to (?:work|type)|entertain me`,
    `verveel (?:me|mij)|(?:me|ik) ${gap(1)}(?:te pletter )?vervelen?|saai\\w* (?:dag|les|vergadering|zondag)|niks te doen|vermaak me|tijd doden`,
    `(?:mir ist|ist mir|mir is|so|sooo*|voll) (?:so |echt |voll )?(?:langweilig|fad)|langeweile|langweile mich|nichts zu tun|unterhalte mich|zeit totschlagen`,
    `(?:je m|on s|m )(?: )?(?:ennuie|emmerde|fais chier)|(?:trop|si) (?:ennuyeux|ennui)|rien a faire|occupe moi|tuer le temps(?= $)`,
    `(?:me |que |estoy )?aburr\\w+|no tengo nada que hacer|nada que hacer|entretenme|matar el (?:rato|tiempo)(?= $)`,
    `(?:mi |che )?(?:annoio|noia|sto annoiando)|(?:sono )?annoiat\\w|niente da fare|non ho niente da fare|intrattienimi|ammazzare il tempo(?= $)`,
    `(?:no plans|nothing planned|nothing (?:on|going on))(?: today| tonight| this weekend)?(?= $)|bored (?:out|to|af)`,
    `(?:geen|nog geen) plannen(?= $)|verveel (?:me|mij)|(?:saaie|saai) (?:dag|zondag)`,
    `(?:mir|so|total) (?:ist )?(?:so |echt |total )*(?:langweilig|fad)|langeweile|nichts (?:zu tun|los|vor)(?= $)|langweil\\w* mich`,
    `m (?:ennuie|emmerde)|rien (?:a faire|de prevu)(?= $)|je tourne en rond`,
    `me aburro|sin planes(?= $)|que aburrimiento`,
    `mi annoio|annoiat\\w|che noia|nessun programma(?= $)`,
  )],
  ['angry', or(
    `(?:my|the) (?:${ANIMAL_OR_KIN.slice(3, -1)}|flatmate|roommate|neighbou?rs?|boss|colleagues?|coworkers?|landlord|mother in law|in laws|kids?|teenager|teacher|ex) ${gap(3)}(?:keeps?|won t|never|always|hates?|snores?|is (?:an? |so |being )|drives?|annoy\\w*|ate|eats?|stole|yell\\w*)|(?:had a|big) (?:fight|row|argument)|argued with|fell out with|fed up|pissed off|so (?:angry|annoyed)|(?:i )?hate my (?:job|boss|life at)`,
    `(?:mijn|mn|m n|de|die) (?:man|vrouw|vriend|vriendin|huisgenoot|buur\\w*|buren|baas|collega\\w*|huisbaas|schoonmoeder|schoonfamilie|kinderen|puber|zoon|dochter) ${gap(3)}(?:blijft|eet|snurkt|zeurt|irriteert|luistert|haat|doet weer|is (?:zo|weer|echt)|altijd|nooit)|ruzie (?:met|gehad|gemaakt)|(?:ben )?(?:het )?(?:zo )?(?:zat|beu)(?= )|(?:zo |echt )?(?:boos|kwaad|pissig)|haat mijn (?:werk|baas|job)`,
    `(?:mein|meine|der|die|unser|unsere) (?:mann|frau|freund|freundin|mitbewohner\\w*|nachbar\\w*|chef\\w*|kolleg\\w*|vermieter\\w*|schwiegermutter|schwiegereltern|kinder|sohn|tochter|teenager) ${gap(3)}(?:nervt|isst|schnarcht|motzt|hort|hasst|ist (?:so|schon wieder|echt)|immer|nie|klaut)|(?:streit|gestritten|zoff) (?:mit|gehabt)|(?:hab|habe) (?:die nase|es) (?:voll|satt)|(?:so |echt |voll )?(?:wutend|sauer|genervt)|hasse mein\\w* (?:job|arbeit|chef)`,
    `(?:en ai|j en ai) (?:marre|assez|ras le bol)(?: de)?|(?:mon|ma|mes|le|la) (?:mari|femme|copain|copine|coloc\\w*|voisin\\w*|patron\\w*|chef\\w*|collegues?|proprio|belle mere|beaux parents|enfants|fils|fille|ado) ${gap(3)}(?:m enerve\\w*|ronfle|mange|me saoule|crie|arrete pas|fait que|est (?:trop|un|une|toujours)|toujours|jamais)|(?:dispute\\w*|engueule\\w*) (?:avec|hier)?|(?:trop )?(?:enerve\\w*|furieu\\w+|vener)|deteste mon (?:travail|boulot|chef|patron)`,
    `(?:mi|el|la|mis|los) (?:marido|mujer|novi\\w|companer\\w (?:de piso)?|vecin\\w+|jef\\w|casero|suegr\\w+|hij\\w+|colega) ${gap(3)}(?:no para|ronca|se come|me tiene|me saca|siempre|nunca|es (?:un|una|tan|muy)|grita|manda)|(?:he |me he )?(?:discutido|peleado) con|(?:estoy )?(?:hart\\w|hasta (?:las narices|el gorro|los))|(?:muy |tan |super )?(?:enfadad\\w|cabread\\w)|odio (?:mi trabajo|a mi jefe)`,
    `(?:mio|mia|il mio|la mia|il|la|i miei) (?:marito|moglie|ragazz\\w|coinquilin\\w|vicin\\w|capo|collegh?\\w|suocer\\w|figli\\w*|padrone di casa) ${gap(3)}(?:russa|mangia|continua|non (?:smette|fa|ascolta)|sempre|mai|e (?:un|una|cosi|troppo)|urla|mi (?:fa|stressa))|(?:ho )?litigato|(?:sono )?(?:stuf\\w|arrabbiat\\w|incazzat\\w|furios\\w)|non sopporto|odio (?:il mio lavoro|il mio capo)`,
    `my (?:boss|manager|colleague|neighbou?r|landlord|flatmate) (?:is|s|has|just|won t|wont)(?= )|(?:fight|argument|row) with my|stole my (?:lunch|parking)`,
    `mijn (?:baas|buurman|buurvrouw|collega|huisbaas|schoonmoeder|huisgenoot) (?:is|heeft|doet|blijft|laat)(?= )|ruzie (?:met|gehad)|(?:zo|echt) (?:boos|kwaad|pissig|gefrustreerd)`,
    `mein\\w* (?:chef|chefin|nachbar\\w*|kollege\\w*|kollegin|vermieter|schwiegermutter|mitbewohner\\w*) (?:ist|hat|macht|lasst|nervt)(?= )|(?:streit|zoff|krach) (?:mit|gehabt)|(?:so|echt|richtig) (?:sauer|wutend|genervt)`,
    `(?:mon|ma) (?:patron\\w*|chef\\w*|voisin\\w*|collegue|proprio|belle mere|coloc) (?:est|a|me|n|fait)(?= )|(?:dispute\\w*|engueule\\w*) avec|(?:trop|tellement) (?:enervee?|en colere|saoulee?)`,
    `mi (?:jef\\w|vecin\\w|companer\\w|caser\\w|suegr\\w|cunad\\w) (?:es|me|no|ha|esta)(?= )|(?:discutido|peleado|bronca) (?:con|del)|(?:muy|tan|super) (?:enfadad\\w|cabread\\w)`,
    `(?:il mio|la mia|mio|mia) (?:capo|vicin\\w|collega|padrone di casa|suocer\\w|coinquilin\\w) (?:e|mi|non|ha|fa)(?= )|litigat\\w con|arrabbiat\\w|incazzat\\w|furios\\w`,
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
export const HALF = new Set(('graag wil zou willen oke okay ok ehh ehm eh maar mochte will gern gerne voudrais voudrait veux aimerais io yo je ich ik i vorrei voglio mah quiero querria quizas quiza vale pero un una a an the and or but so if then when because um uh uhm hmm hm er erm eh well like just also still maybe i you it he she we they my your is are was were do does did can could would should not no yes yeah nope to of in on at for with from about this that these those what which who how there here one thing stuff something anything want need go going as very really ok okay sorry wait never mind nevermind nvm oops actually basically anyway literally kinda sort kind hang wtf '
  + 'de het een en of maar dus als dan toen omdat euh eh ehm uhm hm hmm tja nou ja nee misschien ook nog toch wel ik jij je hij zij ze wij we jullie mijn jouw is zijn was waren ben doe doet kan kun kon zou moet niet geen te van in op aan bij voor met naar over uit dit dat deze die wat wie hoe er daar hier iets ding zeg zei zegt eigenlijk gewoon laat maar sorry wacht t m n s uh sowieso trouwens enzo iemand anders '
  + 'der die das den dem ein eine einen einem und oder aber also wenn dann weil ah ahm aeh ohm tja na ja nein doch vielleicht auch noch ich du er sie es wir ihr mein dein ist sind war waren bin mach macht kann konnte wurde soll nicht kein zu von in auf an bei fur mit nach uber aus dies dieser was wer wie da dort hier etwas ding sag eigentlich einfach sorry warte egal so mal nur schon irgendwie halt eben jedenfalls '
  + 'le la les l un une des du de d et ou mais donc si alors quand parce que qu euh heu hein bah ben hm oui non peut etre aussi encore je j tu t il elle on nous vous ils mon ton son est sont etait suis fais fait peux peut pas ne n a au en dans sur pour avec par ce c cet cette ca cela qui quoi comment y la truc chose coup dis dit enfin genre voila laisse tomber pardon attends se me te bref voyons bon ouais bof sinon '
  + 'el la los las lo un una y o pero pues si entonces cuando porque que eh em mmm este bueno ya no quiza tambien aun yo tu el ella nosotros vosotros ellos mi tu su es son era soy hago puede puedo no al del de a en con por para sobre esto eso esa ese aquello quien como hay ahi aqui algo cosa antes dice digo o sea osea nada dejalo perdon espera se me te le vamos bah total igual pos tipo asi '
  + 'il lo la i gli le l un uno una e ed o ma quindi se allora quando perche che eh ehm mmm boh beh insomma cioe si no forse anche ancora io tu lui lei noi voi loro mio tuo suo e sono era sei faccio fa posso puo non al del di a da in con su per tra questo quello chi cosa come ci qui li qualcosa coso roba poi dice dico niente lascia stare scusa aspetta mi ti ne vabbe niente dunque magari ecco comunque').split(' '));

/** Pictures that stand for a trip: a line of these is a wish, not a slip. */
export const TRAVEL_EMOJI = /[\u{1F3D6}\u{1F3DD}\u{1F3D4}\u{26F0}\u{1F3D5}\u{26FA}\u{2708}\u{1F6EB}\u{1F6EC}\u{1F682}-\u{1F68A}\u{1F6A2}\u{26F4}\u{26F5}\u{1F6E5}\u{1F697}\u{1F699}\u{1F690}\u{1F6B2}\u{1F6B4}\u{1F6B5}\u{1F3BF}\u{26F7}\u{1F3C2}\u{1F97E}\u{1F392}\u{1F9F3}\u{1F30D}\u{1F5FA}\u{1F3F0}\u{1F3EF}\u{1F3DB}\u{26EA}\u{1F5FC}\u{1F5FF}\u{1F334}\u{1F30A}\u{1F3CA}\u{1F3C4}\u{1F93F}\u{2600}\u{1F304}\u{1F305}\u{2744}\u{1F377}\u{1F355}\u{1F35D}\u{1F1E6}-\u{1F1FF}]/u;
