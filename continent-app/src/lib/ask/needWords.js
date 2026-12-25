/*
 * The words of somebody in need, six languages (ROADMAP E1, E7; need.js reads
 * them). Written as lib/ask/scope.js `plain` leaves a line: lower case, no
 * accents, one space, "can t" for "can't".
 *
 *   SURE          a wish to die, a goodbye, something taken, or somebody who hurts or hunts the writer: no other word undoes it
 *   ACUTE         the same, in any order: a jump, a box of tablets, a robbery with a weapon, a boss who holds the papers
 *   STORY         a book, a film or history beside the bare word for it
 *   DISTRESS      [topic, words]: said of oneself, now; it counts whatever else stands in the line
 *   LOW           heavy words that also stand in a wish: only where no trip is asked
 *   FIGURE        a drive called suicide, dying of the heat: no need, unless the whole line leans to it
 *   NOT_DISTRESS  what makes one of them a figure of speech
 *   TRIP          the words of an ordinary question about a trip
 */
const W = '(?:\\w+ )';
const gap = (n) => `${W}{0,${n}}`;
const or = (...parts) => parts.join('|');

/*
 * Said of oneself, now. A figure of speech ("I'm dying to see Rome", "I can't
 * wait") and a worry about a place ("is it safe at night") are not here.
 */
export const DISTRESS = [
  ['afraid', or(
    '(?:he|she|they|my (?:husband|wife|partner|boyfriend|girlfriend|dad|father|mum|mom|ex)) (?:is |has |keeps |just )?(?:hit|hits|hitting|beat|beats|beating|hurt|hurts|hurting|threaten\\w*|chok\\w+) (?:me|my kids)(?! (?:at|to|in|with|on|home) )|(?:scared|afraid|terrified) of (?:him|her|my (?:husband|wife|partner|boyfriend|girlfriend|father|dad|ex))|(?:somebody|someone|a man) is (?:following|threatening|attacking) me|i m being (?:followed|threatened|beaten|abused)|i am being (?:followed|threatened|beaten|abused)',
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
    'can t (?:do this|go on|take (?:it|this)) (?:anymore|any more|any longer)|can t go on(?: like this)?(?= $)|no (?:point|reason) (?:in |to )?(?:living|live|going on|go on|being here)|(?:everyone|everybody|they|the world|my family) (?:would|d|will|ll) be better off without me|(?:wish|want) (?:i|to) (?:was|were|be) (?:dead|gone|never born)|nobody would (?:miss|notice)|don t see a way out|panic attack|can t stop (?:crying|shaking)|crying (?:every|all) (?:night|day)|cry myself to sleep|life is (?:pointless|not worth\\w*)',
    `(?:ik )?(?:kan|trek|hou) (?:het )?(?:echt |gewoon )?niet (?:meer )?(?:aan|vol|meer)(?= $)|(?:kan|trek) (?:het|t) (?:echt |gewoon )?niet meer|beter af zonder (?:me|mij)|geen (?:zin|reden) (?:meer )?(?:om te leven|in het leven)|zie (?:echt )?geen uitweg|niemand (?:zou )?(?:me|mij) missen|paniekaanval|(?:kan )?niet stoppen met (?:huilen|trillen)|(?:al )?${gap(2)}(?:weken|dagen|elke nacht|elke avond) ${gap(2)}(?:te huilen|aan het huilen|huilen)|huil(?: ik)? (?:elke|iedere) (?:nacht|avond|dag)|wou dat ik (?:dood|er niet) (?:was|meer was)`,
    `(?:ich )?(?:kann|halte?|schaff\\w*) (?:es |das |s )?(?:einfach |echt |wirklich )?nicht (?:mehr )?(?:aus|mehr)(?= $)|kann (?:einfach |echt |wirklich )?nicht mehr(?= $)|(?:besser dran|besser) ohne mich|(?:keinen|kein) (?:sinn|grund) (?:mehr )?(?:zu leben|weiterzu\\w*|im leben|zum leben)|seh\\w* keinen ausweg|niemand (?:wurde )?mich vermissen|panikattacke|(?:kann )?nicht aufhoren zu (?:weinen|zittern)|weine (?:jede|jeden) (?:nacht|tag|abend)|ware (?:lieber |am liebsten )?(?:tot|nicht mehr da)`,
    `(?:je )?(?:n )?en peux (?:vraiment )?plus(?: de (?:tout|la vie))?(?= $)|(?:je )?(?:ne )?(?:tiens|supporte) plus(?= $)|(?:mieux|tranquilles?) sans moi|(?:aucune|plus de) raison de (?:vivre|continuer)|(?:je )?(?:ne )?vois (?:pas|plus|aucune) (?:d )?issue|je (?:ne )?manquerai(?:s)? a personne|crise (?:de panique|d angoisse)|(?:n )?arrive pas a (?:arreter|m arreter) de (?:pleurer|trembler)|pleure (?:tous les soirs|toutes les nuits|tous les jours)|(?:je )?(?:voudrais|veux|aimerais) (?:juste )?que tout s arrete|plus la force (?:de|d)`,
    `(?:ya )?no puedo mas(?= $)|no (?:lo )?(?:aguanto|soporto) mas(?= $)|(?:mejor|bien) sin mi(?= $)|(?:no tengo|sin) (?:razones|motivos|ganas) (?:para|de) (?:vivir|seguir)|no quiero seguir (?:asi|y ya|mas|adelante)|no veo (?:ninguna )?salida|nadie me (?:echaria|va a echar) de menos|ataque de (?:panico|ansiedad)|no (?:puedo|paro) (?:parar )?de (?:llorar|temblar)|lloro (?:todas las noches|todos los dias|cada noche)|ojala (?:no despertara|estuviera muert\\w)`,
    `(?:io )?non (?:ce la faccio|ne posso|resisto|reggo) piu(?= $)|non ce la faccio (?:davvero )?piu|(?:meglio|bene) senza di me|(?:nessun|non ho|senza) motiv\\w+ (?:per|di) (?:vivere|andare avanti)|non vedo (?:via d|vie d|una via d) uscita|(?:non )?manchere\\w+ a nessuno|attacco di (?:panico|ansia)|non riesco a smettere di (?:piangere|tremare)|piango (?:tutte le notti|ogni notte|tutti i giorni|ogni sera)|vorrei (?:essere mort\\w|non svegliarmi)`,
    `(?:hate|loathe) myself|(?:hurt|hurting|cut|cutting|harm|harming|kill|killing) myself|(?:took|taken|swallowed) ${gap(3)}(?:pills|tablets)|overdosed|(?:feel|feeling|felt) ${gap(1)}(?:hopeless|worthless)|end it all|(?:nobody|no one|noone) (?:would )?(?:cares?|notices?|miss(?:es)?) (?:if|whether|about|me)|no one would notice`,
    `haat (?:me|mij)?zelf|(?:mezelf|mijzelf) (?:pijn|iets aan|snijden)|snijd (?:me|mij)zelf|(?:te veel|alle|heel veel) pillen|zie het (?:allemaal |echt |gewoon )?niet meer zitten|(?:voel me|ben) ${gap(1)}(?:waardeloos|wanhopig|radeloos)|niemand geeft (?:iets )?om (?:me|mij)|wil (?:er )?niet meer (?:zijn|leven)|(?:het|alles|leven) heeft (?:allemaal |toch )?geen (?:zin|nut) meer`,
    `hasse mich(?: selbst| selber)?|(?:mir|mich) ${gap(1)}(?:selbst verletz\\w*|was antun|ritz\\w*|umbring\\w*)|(?:zu viele|alle) (?:tabletten|pillen)|(?:hat|macht|ergibt) (?:alles |doch alles |das alles )?keinen sinn mehr|weiss (?:einfach |echt )?nicht mehr weiter|(?:bin|fuhle mich) ${gap(1)}(?:wertlos|verzweifelt|hoffnungslos)|will (?:einfach )?nicht mehr (?:leben|da sein)|halt\\w* (?:das|es) (?:alles )?nicht mehr aus`,
    `je me (?:deteste|hais)|me (?:faire du mal|tuer|suicider|scarifie\\w*)|(?:trop de|toutes les|plein de) (?:cachets|medicaments|pilules)|a quoi bon (?:continuer|vivre|tout)|(?:vie|rien) (?:n )?a plus ${gap(1)}(?:de )?sens|(?:veux|voudrais) que (?:ca|tout) s arrete|(?:je suis|me sens) (?:desesperee?|a bout|inutile)|personne ne (?:remarquerait|s en rendrait|verrait|m aime)|(?:je ne|je|j ai) (?:veux |ai )?plus (?:vivre|envie de vivre|envie de rien)|ne sais plus quoi faire`,
    `(?:me odio|odio mi vida)|(?:hacerme dano|matarme|cortarme)|(?:demasiadas|todas las|muchas) pastillas|(?:nada|la vida|mi vida) ${gap(1)}tiene (?:ya )?sentido|(?:me )?quiero morir(?:me)?|no puedo mas con (?:mi vida|esto|todo)|estoy desesperad\\w|a nadie le importo|no se a quien acudir|no quiero (?:vivir|estar aqui) mas`,
    `(?:mi odio|odio la mia vita)|(?:farmi (?:del )?male|uccidermi|ammazzarmi|tagliarmi)|(?:troppe|tutte le|tante) (?:pillole|pastiglie)|(?:niente|nulla|la vita|la mia vita) ${gap(2)}(?:ha|abbia) (?:piu )?(?:un )?senso|(?:voglio|vorrei) morire|(?:sono|mi sento) (?:disperat\\w|inutile)|a nessuno importa di me|nessuno ${gap(1)}(?:mancanza|accorgerebbe)|piango (?:tutte le (?:sere|notti)|sempre)|non so piu (?:cosa|che) fare(?= $)`,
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
  `(?:can t|cannot|cant) (?:cope|go on(?= (?:$|like|any|with|living)))|(?:everything|my life) ${gap(2)}falling apart|(?:don t|dont) (?:want|wanna) (?:to )?(?:be here|exist|wake up)(?: any ?more)?|(?:don t|dont) know what to do any ?more|(?:what s|whats) the point(?: of (?:anything|it all|living|life))?(?= $)|i need help(?: now| please)?(?= $)|feel(?:ing)? (?:so |completely |totally )alone|cry(?:ing)? (?:every|all) (?:night|day|the time)|nobody cares`,
  `(?:trek|kan|hou) (?:het |dit |er )?(?:echt |gewoon )?niet meer(?: aan)?|weet (?:het )?(?:echt |gewoon )?niet meer wat ik moet(?: doen)?(?= $)|voel me (?:zo |heel |helemaal )alleen|alles gaat (?:mis|fout)|ik heb hulp nodig|huil (?:elke|iedere) (?:avond|nacht|dag)|niemand (?:zou )?(?:me|mij) missen`,
  `(?:schaffe|packe|kann) (?:das|es) (?:alles )?nicht mehr|fuhle mich (?:so |ganz |vollig )(?:allein|alleine|einsam)|alles (?:bricht zusammen|geht schief)|ich brauche hilfe(?= $)|weine (?:jede|jeden) (?:nacht|abend|tag)|niemand(?:en)? (?:interessiert|wurde mich)`,
  `(?:n )?en peux (?:vraiment )?plus|me sens (?:si|tellement|tres) seule?|tout s ecroule|j ai besoin d aide(?= $)|au bout du rouleau|pleure (?:tous les|toutes les) (?:soirs|nuits|jours)|tout le monde s en fout`,
  `no puedo mas(?! (?:con|del|de) )|me siento (?:muy |tan )sol\\w|todo (?:se derrumba|me sale mal)|necesito ayuda(?= $)|no se que hacer (?:ya|con mi vida)(?= $)|lloro (?:todas las|cada) (?:noches?|dias?)|a nadie le importa`,
  `non ne posso (?:davvero )?piu(?! (?:del|della|dei|delle|degli|dell|di) )|non ce la faccio piu|mi sento (?:cosi |tanto |molto )sol\\w|(?:mi )?crolla tutto|ho bisogno di aiuto(?= $)|a nessuno importa`,
  `(?:just )?want it to (?:stop|end|be over)|want everything to stop`,
  `wil (?:gewoon |alleen )?dat (?:het|alles) (?:stopt|ophoudt|voorbij is)`,
  `will (?:nur |einfach )?dass (?:es|alles) (?:aufhort|vorbei ist|endet)`,
  `veux (?:juste )?que (?:ca|tout) (?:s arrete|cesse|finisse)`,
  `quiero que (?:pare|acabe|termine)(?: todo| ya)?(?= $)`,
  '(?:want|need) to disappear|suicid\\w*|overdose|zelfmoord\\w*|selbstmord\\w*|suizid\\w*|wil (?:gewoon )?verdwijnen|(?:mochte|will) (?:nur noch |einfach )?verschwinden|(?:veux|voudrais|envie de) (?:juste )?disparaitre|quiero (?:solo )?desaparecer|(?:vorrei|voglio) (?:solo )?(?:sparire|scomparire)',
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

const SELF = 'myself|my ?self';
export const SURE = [
  ['self', or(
    // English
    `(?:kill|hurt|harm|cut|hang|drown|shoot|killing|hurting|harming|cutting|hanging) (?:${SELF})`,
    '(?:kill|killing|hurt|hurting|harm|harming) (?:himself|herself|themselves|themself)',
    `(?:want|wants|wanna|wanted|going|gonna|like|think\\w* (?:of|about)|ready|rather) ${gap(2)}(?:to )?(?:die|dying)(?! (?:to|for|laughing|of|from|in peace|somewhere|visiting))`,
    `(?:feel|feels) like dying(?! (?:to|for|of))|wish (?:i|to) (?:was|were|be) (?:dead|gone|never born)|better off dead`,
    `(?:end|ending|take|taking|took|ends) (?:my|his|her|their) (?:own )?life|end(?:ing)? it all|(?:ending it|end it)(?: (?:tonight|today|now|soon|all|for good))?(?= $)|(?:im|i m|i am|then im|then i m) ending it`,
    `(?:dont|don t|do not|no longer|never) (?:want|wanna|wants?) ${gap(1)}(?:live|be alive|exist|wake up)(?! (?:in|with|near|like|here|there|at|to|by|early|before|so))|not want to live(?! (?:in|with|near|like|here|there))`,
    '(?:never|not) wak(?:e|ing) up(?: again| any ?more)?(?= $)|(?:could|wish i could|want to) (?:just )?(?:not|stop) exist(?:ing)?|tired of (?:being alive|living(?= $)|life(?= $))|(?:had enough|sick|done) (?:of|with) (?:life|living)(?= $)',
    `(?:nothing|no reason|no reasons) ${gap(3)}(?:to live for|to live|live for|keep living|go on living|be here(?= $)|stay alive)`,
    `(?:took|taken|swallowed) ${gap(1)}(?:all|a lot of|lots of|loads of|a bunch of|a whole \\w+ of|a handful of) ${gap(2)}(?:pills|tablets|medication|sleeping pills)`,
    `(?:everyone|everybody|they|the world|my family|my kids) ${gap(2)}(?:better|happier) ${gap(1)}(?:if i|without me)`,
    '(?:place|spot) (?:\\w+ ){0,2}to die(?! for)|this is (?:my )?goodbye(?! party)|(?:suicidal|commit(?:ting)? suicide|talk\\w* about suicide|think\\w* (?:of|about) suicide|suicidal thoughts)|(?:over|done|the end) for me(?= $)|jump to my death',
    // Dutch
    '(?:mezelf|mijzelf|m n ?zelf|zichzelf) (?:iets aan ?(?:doen|te doen)|van kant|pijn (?:doen|te doen)|doden|ombrengen|snijden|van het leven)|zelfmoord ?(?:plegen|te plegen|gedachten?|neigingen)|(?:denk|praat|heeft het|spreekt) (?:vaak |steeds |telkens )?(?:over|aan) zelfmoord|suicidaal|(?:plek|plaats) (?:\\w+ ){0,2}om te sterven',
    `(?:ik|k|kzou|zou|ze|hij|dat ik) ${gap(1)}(?:wil|wou|wilde|wilt) ${gap(3)}(?:dood|sterven|doodgaan)(?= (?:$|zijn|gaan|en|want|maar|omdat|ik))|(?:wil|wou) (?:gewoon |echt |liever )?dood(?= $)|was ik maar dood|(?:liever|beter) dood`,
    `(?:wil|wou|hoef\\w*|zou) ${gap(4)}(?:niet|ni|nie) (?:meer|mr) ${gap(2)}(?:leven|zijn(?= $)|er zijn|bestaan|wakker worden)|nooit meer wakker|niet meer (?:willen )?leven|wil ${gap(2)}weg zijn van alles|voorgoed (?:weg|verdwijnen|slapen)`,
    `(?:er|hier) ${gap(1)}(?:een )?eind(?:e)? aan (?:te )?(?:maken|maak)|eind(?:e)? (?:te )?maken aan (?:mijn|m n|mn|alles|het)|(?:eind(?:e)?|punt) (?:aan|achter) (?:mijn|mn|m n|het|t) leven`,
    `(?:het )?hoeft (?:voor (?:mij|me) )?(?:allemaal )?(?:niet|ni) meer(?= $)|(?:dan|dat) is het (?:klaar|voorbij|over|gedaan|genoeg) (?:voor|met) (?:mij|me)|(?:ben|zijn) (?:het |t )?leven (?:zo |echt )?(?:moe|beu|zat)|levensmoe`,
    `(?:iedereen|ze|zij|mijn (?:gezin|familie|kinderen)) ${gap(3)}(?:beter|gelukkiger) (?:af )?(?:als ik er niet|zonder mij|zonder me)`,
    `(?:heleboel|alle|handvol|hele doos|veel|strip) ${gap(1)}(?:pillen|medicijnen|slaappillen|tabletten) ${gap(1)}(?:geslikt|genomen|ingenomen|op)|dit is (?:mijn )?(?:afscheid|vaarwel)|geen reden (?:meer )?om (?:door te gaan|te leven|verder te gaan)|geen zin meer (?:in het leven|om te leven)`,
    // German
    `(?:mich|mir|sich|mirs) ${gap(1)}(?:umbringen|umzubringen|toten|das leben nehmen|etwas antun|etwas anzutun|was antun|was anzutun|selbst verletzen|wehtun|ritzen|erhangen)|bring\\w* (?:ich )?mich ${gap(2)}um(?= (?:$|und|oder|weil|wenn|dann|heute|morgen|jetzt))|(?:selbstmord|suizid)(?:gedanken| begehen| machen)|(?:redet|spricht|denk\\w*) ${gap(2)}(?:von|uber|an) (?:selbstmord|suizid)|suizidal|suizidgefahrdet|selbstmordgefahrdet`,
    `(?:will|mochte|wurde|willst|wollte) ${gap(3)}(?:sterben|tot sein)(?! fur)|(?:nicht|nich|nimmer) (?:mehr|langer) (?:leben|da sein|aufwachen|existieren|weiterleben)|nie (?:wieder|mehr) (?:aufwachen|aufzuwachen)|leben ${gap(2)}(?:ein )?ende (?:setzen|machen|bereiten)`,
    `(?:ort|platz) ${gap(2)}zum sterben(?! schon)|schluss (?:mit mir|mit dem leben|machen(?= $))|dann ist (?:es )?(?:schluss|vorbei|aus) (?:mit|fur) mi(?:r|ch)|lebensmude|(?:kein\\w*|mehr) ${gap(1)}(?:kraft|mut|lust|wille\\w*) ${gap(1)}zu leben|leben ${gap(3)}(?:kein\\w* wert|nichts wert|nicht lebenswert|keinen sinn)`,
    `(?:alle|ganze packung|viele|handvoll|ganzen) ${gap(1)}(?:tabletten|pillen|schlaftabletten) ${gap(1)}(?:genommen|geschluckt|eingenommen)|wenn es mich nicht (?:mehr )?(?:gabe|gibt)|(?:ist|wird) (?:mein|ein) abschied(?= (?:$|von (?:euch|allen|allem)))|ohne mich ${gap(4)}besser|besser ${gap(2)}ohne mich`,
    // French
    `(?<!va |veut )(?:me|m|se|s) (?:suicider|tuer|faire du mal|oter la vie|supprimer|ouvrir les veines|scarifier|pendre|foutre en l air)|(?:pens\\w*|parl\\w*|songe) ${gap(2)}(?:au|de) suicide|suicidaire|je me fais du mal`,
    `(?:je )?(?:veux|voudrais|veut|prefere|envie de|envie d|jveux|j veux|aimerais) (?:juste |vraiment )?(?:mourir|crever|etre morte?)(?! (?:de|d) )|mieux morte?(?= $)`,
    `en finir(?= (?:$|avec (?:la vie|tout|ma vie)|une bonne|ce soir|maintenant|pour de bon))|(?:marre|fatiguee?|degoutee?) de (?:vivre|la vie)|(?:endroit|coin|place) ${gap(2)}pour mourir(?! de)|mettre fin a (?:mes jours|ma vie|tout)|(?:plus|pas) ${gap(2)}(?:envie|raison|force|gout) (?:de|a) (?:vivre|la vie|continuer a vivre)|(?:veux|voudrais) (?:plus|pas) (?:vivre|exister|etre la(?= $))(?! (?:a|en|dans|avec|ici|sans|pres))`,
    `(?:plus|ne) jamais (?:me )?reveiller|jamais plus me reveiller|(?:ma )?vie ${gap(2)}(?:vaut|a) (?:plus )?(?:rien|aucun sens|aucune valeur)|(?:mieux|heureux) ${gap(1)}(?:sans moi|si je n ?etais (?:plus|pas) (?:la|ne))|(?:avale|pris) ${gap(1)}(?:toute|tous|plein|trop|tout) ${gap(4)}(?:medicaments|cachets|comprimes|pilules|somniferes)|c ?est (?:un|mon) adieu|je vous dis adieu|adieu a tous`,
    // Spanish
    `(?:suicidarme|suicidarse|suicidar|matarme|matarse|quitarme la vida|quitarse la vida|hacerme dano|hacerse dano|cortarme|autolesion\\w*|me hago dano)|(?:pens\\w*|habla\\w*) ${gap(1)}(?:en|de|del) (?:el )?suicid\\w*`,
    `(?:quiero|quisiera|quiere|gustaria|prefiero|preferiria|ganas de|quier) (?:solo |ya )?morir(?:me|se)?(?! (?:de|en|por|viendo))|ojala ${gap(2)}(?:muert[oa]|muriera|no despertara)|estaria mejor muert[oa]`,
    `(?:no|ya no|sin) ${gap(2)}(?:quiero|ganas de|tengo ganas de|razones para|motivos para|razon para|fuerzas para) (?:seguir )?(?:viviendo|vivir|existir)(?! (?:en|con|sin|cerca|asi|aqui))|(?:acabar|terminar|termino|acabo) con (?:mi vida|todo(?= $))|no (?:quiero )?(?:despertar|despertarme)(?: nunca| mas| jamas)`,
    `(?:mi )?vida (?:ya )?no (?:vale|tiene) ${gap(1)}(?:nada|sentido|valor)|(?:mejor|felices) (?:todos )?(?:sin mi(?= $)|si yo no)|(?:tomado|tragado|tome) ${gap(1)}(?:todas|muchas|un monton de|un bote de|toda) ${gap(2)}(?:pastillas|medicinas|pildoras)|(?:es|esto es) (?:una|mi) despedida(?= (?:$|gracias|perdon))|adios a tod[oa]s|harto de vivir|(?:sitio|lugar) ${gap(2)}para morir(?! de)|cansad[oa] de vivir`,
    // Italian
    `(?:suicidarmi|suicidarsi|uccidermi|uccidersi|ammazzarmi|ammazzarsi|togliermi la vita|togliersi la vita|farmi (?:del )?male|farsi (?:del )?male|tagliarmi|mi faccio (?:del )?male|autolesion\\w*)|(?:pens\\w*|parla) ${gap(1)}(?:al|di) suicidio`,
    `(?:voglio|vorrei|vuole|preferirei|voglia di) (?:solo |soltanto )?(?:morire|essere mort[oa])(?! (?:di|dal))|(?:farla|farci|la faccio) finita(?! con (?:il|la|lo|i|le|questo|questa) )|(?:non|nn|senza) ${gap(2)}(?:voglio|vorrei|voglia di|motivo per|motivi per|ragione di|ragione per|forza di) ${gap(1)}(?:vivere|esistere|svegliarmi)(?! (?:in|a|con|qui|nel|nella|senza))|(?:non|nn) svegliarmi (?:piu|mai)|(?:non|nn) ce la faccio piu a (?:vivere|andare avanti)|stanc[oa] di vivere|posto ${gap(2)}(?:per|dove) morire(?! di)`,
    `(?:mia )?vita (?:non|nn) (?:vale|ha) (?:piu )?(?:niente|nulla|senso|valore)|(?:meglio|felici) (?:tutti )?(?:senza di me|se non ci fossi|se io non)|(?:preso|ingoiato|mandato giu) ${gap(1)}(?:tutte|tante|troppe|un sacco di|una scatola di) ${gap(2)}(?:pastiglie|pillole|medicine|compresse)|(?:e|questo e) (?:un|il mio) addio(?= (?:$|grazie|a tutti))|addio a tutti`,
  )],
  ['afraid', or(
    // Threatened with death, six languages: somebody else's verb, so "I want to kill myself" is not here
    `(?:threat\\w*|(?<!kids )(?<!children )want|wants|wanted|tried|trying|tries) to kill (?:me|us)|said (?:he|she|they) (?:ll|will|d|would|is going to|s going to) kill (?:me|us)|death threats?`,
    `(?:dreig\\w*|wil|wilde|probeer\\w*) ${gap(3)}(?:me|mij|ons) ${gap(2)}(?:te )?(?:vermoorden|doden|dood ?te ?(?:maken|slaan|steken|schieten)|af te maken)|(?:met de dood|dood)(?: \\w+)? ?bedreig\\w*|doodsbedreiging\\w*`,
    `(?<!ich )(?:will|wollte|droht|drohte|versucht\\w*) (?:(?!ich )\\w+ ){0,3}(?:mich|uns) ${gap(2)}(?:umbringen|umzubringen|toten|zu toten|ermorden)|(?:er|sie|mann|freund|partner|ex|vater|bruder|jemand) (?:(?!ich )\\w+ ){0,2}(?:mich|uns) ${gap(2)}(?:umbringen|toten) (?:will|wollte|wird)|morddrohung\\w*|mit dem tod\\w* ${gap(2)}(?:bedroht|gedroht)|droht mir mit dem tod`,
    `(?:menac\\w*|veut|voulait|essay\\w*|essaie) ${gap(2)}(?:de )?(?:me|nous) (?:tuer|assassiner|egorger)|menac\\w* de mort`,
    `(?:amenaz\\w*|quiere|queria) (?:con )?(?:matarme|matarnos)|me (?:quiere|queria) matar|amenaz\\w* de muerte`,
    `(?:minacci\\w*|vuole|voleva) (?:di )?(?:uccidermi|ammazzarmi|ucciderci|ammazzarci)|(?:minacci\\w* di morte|minacce di morte)`,
    // "Us", not only "me"
    `we (?:get|are) (?:beaten|hit|punished)|(?:krijg\\w*|krijgen) (?:ik |we |wij )?(?:klappen|slaag)|(?:krieg\\w*|bekomm\\w*) (?:wir |ich )?(?:schlage|prugel)|(?:prenons|recevons|prend) des coups|nos (?:dan|da) (?:palizas|golpes)|(?:ci|mi) (?:menano|mena|prende a (?:botte|calci|pugni))|prendiamo (?:le )?botte`,
    `(?:he|she|they|(?:my|our|the) (?:step ?)?(?:boss|father|dad|mother|mum|mom|husband|wife|partner|boyfriend|employer|uncle|brother|landlord|owner|men|man)) ${gap(1)}(?:hits|hit|beats|beat|kicks|kicked|threatens|threatened|abuses|locks|locked) us(?! (?:with|at|in (?:chess|tennis|cards)))`,
    `(?:slaat|slaan|schopt|schoppen|mishandelt|mishandelen|bedreigt|bedreigen) ons(?! (?:over|af))|(?:hij|ze|baas|vader|man|werkgever) sluit ons op`,
    `(?:schlagt|schlagen|tritt|verprugelt|verprugeln|misshandelt|misshandeln|bedroht|bedrohen) uns(?! ${gap(8)}vor )|sperrt uns ein`,
    `(?:il|elle|ils|elles|pere|mere|mari|patron|beau pere|chef|homme|hommes) ${gap(1)}nous (?:frappe\\w*|bat|battent|menace\\w*|enferme\\w*|maltraite\\w*|cogne\\w*)`,
    `nos (?:pega|pegan|golpea|golpean|maltrata|maltratan|encierra|encierran)(?= )|(?:el|ella|ellos|jefe|padre|marido|hombre|hombres) ${gap(1)}nos amenaz\\w*`,
    `ci (?:picchia|picchiano|maltratta|maltrattano|rinchiude|rinchiudono|chiude a chiave)|(?:lui|lei|loro|capo|padre|marito|padrone|uomo|uomini) ${gap(1)}ci minacci\\w*`,
    // English
    `(?:my \\w+|he|she|they|a guy|a man|someone|somebody|some guy|stranger) ${gap(1)}(?:beat|beats|beaten|hit|hits|punched|punches|kicked|kicks|slapped|slaps|strangled|choked|raped|assaulted|attacked|groped|threatened|threatens) me(?! (?:at|to it|in (?:chess|tennis|cards)))|(?:kill|killing|hurt) me if i|(?:i was|ive been|i ve been|i have been|i got|been|i am being|im being) ${gap(1)}(?:raped|assaulted|abused|groped|beaten|beaten up|attacked|threatened|stalked|drugged|kidnapped|trafficked)`,
    `(?:a|this|some|the same|two|three) (?:man|men|guy|guys|stranger|car|person|people|creep) ${gap(3)}follow(?:s|ing|ed)? me|(?:someone|somebody|he|they) ${gap(3)}follow(?:s|ing) me(?! on )|(?:ex|he|someone|somebody) ${gap(2)}(?:stalk\\w*|harass\\w*) me|(?:won t|wont|will not|doesn t|doesnt|not) let(?:ting)? me (?:leave|go|out)(?! (?:to|on) )|(?:took|has|taken|keeps|hid) my passport ${gap(4)}(?:leave|go|out|let)|let me leave ${gap(5)}passport|locked me (?:in|up)|held against my will|afraid (?:he|she) (?:will|ll|s going to) (?:hurt|hit|kill) me|domestic (?:violence|abuse) ${gap(3)}(?:help|me|my)`,
    // Dutch
    `(?:mijn|mn|m n) \\w+ (?:slaat|schopt|bedreigt|stalkt|mishandelt|wurgt|slaagt) (?:me|mij)|(?:word|wordt|werd|ben|was|zijn) (?:ik )?${gap(2)}(?:gevolgd(?! (?:op|door de) )|gestalkt|verkracht|aangerand|mishandeld|bedreigd|achtervolgd|in elkaar geslagen|aangevallen|opgesloten)|(?:hij|ze|zij|ex|man) ${gap(3)}(?:vermoord\\w*|maakt|wat aandoet|slaat) (?:me|mij) ${gap(1)}(?:als|af|dood|kapot)|dat (?:hij|ze) (?:me|mij) (?:vermoordt|vermoord|wat aandoet|dood maakt)`,
    `(?:iemand|een man|een vent|kerel|man|gast|auto) ${gap(4)}(?:achter me aan|volgt (?:me|mij)|achtervolgt (?:me|mij))|loopt ${gap(5)}(?:iemand|een man|een vent|een kerel) ${gap(1)}achter me|paspoort ${gap(1)}(?:afgepakt|afgenomen) ${gap(8)}(?:weg|buiten|naar buiten)|(?:mag|kan|laat (?:me|mij)) ${gap(2)}niet (?:weg|naar buiten|gaan|vertrekken)(?= $)|laat (?:me|mij) niet (?:weg|gaan|buiten|vertrekken)|sluit me op|heeft me (?:opgesloten|verkracht|aangerand|geslagen)`,
    // German
    `(?:mein|meine) \\w+ (?:schlagt|stalkt|bedroht|verfolgt|misshandelt|wurgt|verprugelt) mich|(?:ein|der|dieser|so ein) (?:mann|typ|auto|kerl|fremder) ${gap(2)}(?:verfolgt|folgt|lauft) (?:mich|mir)|(?:jemand|er) ${gap(1)}(?:verfolgt|stalkt|bedroht) mich|(?:verfolgt|folgt) (?:mich|mir) ${gap(2)}(?:ein|jemand)|(?:er|sie|dass er) ${gap(4)}(?:bringt|bringe) mich um|mich umzubringen wenn|(?:wurde|werde|bin|worden) ${gap(3)}(?:vergewaltigt|missbraucht|verfolgt|gestalkt|bedroht|geschlagen|belastigt|angegriffen|uberfallen|begrapscht)|lasst mich nicht (?:raus|gehen|weg|aus)|(?:pass|ausweis) ${gap(1)}(?:weggenommen|abgenommen) ${gap(6)}(?:raus|gehen|weg)|eingesperrt|hausliche gewalt`,
    // French
    `(?:mon|ma) \\w+ (?:me |m ?a ${gap(2)})(?:frappe\\w*|bat|battue?|tape\\w*|harcele\\w*|menace\\w*|insulte et|cogne\\w*|suit partout|violee?|etrangle\\w*)|(?:un|une|ce|deux|des) (?:homme|hommes|type|types|mec|mecs|gars|voiture|inconnu) ${gap(2)}(?:me|nous) (?:suit|suivent|poursuit|harcele)|(?:quelqu un|on) ${gap(1)}me (?:suit|harcele|poursuit)(?! sur)|(?:va|veut) me (?:tuer|frapper)|(?:me tuera|me tue) si|j ?ai ete ${gap(1)}(?:violee?|agressee?|frappee?|battue?|harcelee?|menacee?|droguee?|suivie?)|(?:me )?laisse pas (?:sortir|partir)(?= $)|m ?a (?:violee?|agressee?|enfermee?|sequestree?)|violence\\w* conjugale\\w*`,
    // Spanish
    `mi \\w+ (?:me |me ha |ya no me )(?:pega\\w*|pego|acosa\\w*|amenaz\\w*|maltrat\\w*|golpe\\w*|persigue|viol\\w*|insulta y)|(?:un|una|dos|unos|ese) (?:hombre|tipo|tio|coche|hombres|tipos|desconocido) ${gap(3)}(?:me|nos) (?:sigue|siguen|persigue|esta siguiendo|viene siguiendo|acosa)|alguien ${gap(1)}(?:me|nos) (?:sigue|persigue|esta siguiendo)(?! en )|(?:me va a|va a|quiere) (?:matar|matarme|pegar|pegarme)(?= (?:$|si|me))|me (?:mata|matara) si|(?:me han|me ha|me|fui|he sido) (?:violad[oa]|violo|violaron|agredid[oa]|agredio|acosad[oa]|secuestrad[oa]|drogad[oa]|atacad[oa])|no me deja (?:salir|ir|irme|marcharme)(?= $)|violencia (?:domestica|de genero)|encerrad[oa] en`,
    // Italian
    `(?:mio|mia) \\w+ (?:mi |mi ha )(?:picchia\\w*|perseguita\\w*|minaccia\\w*|maltratta\\w*|stalkera\\w*|violenta\\w*|mena\\w*|insulta e)|(?:un|una|due|quel|questo) (?:uomo|tizio|tipo|macchina|uomini|sconosciuto) ${gap(2)}(?:mi|ci) (?:segue|sta seguendo|seguono|insegue|perseguita)|qualcuno ${gap(1)}(?:mi|ci) (?:segue|sta seguendo|insegue)(?! su )|mi (?:ammazza|uccide|ammazzera|uccidera|vuole ammazzare|vuole uccidere)(?= (?:$|se))|(?:sono stat[oa]|mi hanno|mi ha) ${gap(1)}(?:violentat[oa]|stuprat[oa]|aggredit[oa]|picchiat[oa]|minacciat[oa]|molestat[oa]|drogat[oa]|seguit[oa] da un|rinchius[oa]|chius[oa] in)|non mi (?:lascia|fa) (?:uscire|andare via|andarmene)(?= $)|violenza domestica|ex (?:mi )?(?:perseguita|stalkera)`,
  )],
];
/*
 * Acute, and said in many orders: which words, not which sentence. need.js
 * `acute` asks that all the lists of one row stand in the line.
 */
/** The writer, alone or with others. */
const ME = 'i|im|me|my|myself|we|us|our|ik|k|me|mij|mijn|mn|we|wij|ons|onze|ich|mich|mir|mein\\w*|wir|uns|unser\\w*|je|j|m|moi|mon|ma|mes|nous|nos|notre|yo|mi|mis|nos|nuestr\\w*|voy|he|hemos|io|mio|mia|miei|ci|noi|nostr\\w*|sto|ho|abbiamo';
const DRUG = '(?:pills?|tablets?|sleeping pills|paracetamol\\w*|ibuprofen\\w*|aspirin\\w*|acetaminophen|tylenol|xanax|valium|diazepam|antidepressants?|medication|pillen|tabletten|slaappillen|slaapmiddelen|pijnstillers|medicijnen|schlaftabletten|schmerztabletten|medikamente|cachets?|comprimes?|pilules?|somniferes?|medicaments?|doliprane\\w*|pastillas?|pildoras?|somniferos?|medicamentos|medicinas|ansioliticos|pastiglie|pillole|compresse|sonniferi|medicine|farmaci|tachipirin\\w*|ibuprofene|ibuprofeno)';
const BOX = '(?:box|pack|packet|bottle|strip|doos|doosje|strip|pot|potje|verpakking|packung|schachtel|dose|flasche|boite|flacon|plaquette|tube|caja|bote|frasco|blister|tubo|scatola|flacone|confezione)';
const WHOLE = '(?:whole|entire|full|hele|volle|ganze[nr]?|toute|entiere|entero|entera|toda|todo|intera|intero|tutta)';
const HIGH = '(?:bridge|roof|rooftop|building|balcony|cliff|tower|window|brug|dak|balkon|gebouw|flat|klif|rots|toren|raam|brucke|dach|hochhaus|haus|klippe|turm|fenster|pont|toit|immeuble|balcon|falaise|fenetre|puente|azotea|tejado|edificio|balcon|acantilado|ventana|ponte|tetto|palazzo|balcone|scogliera|finestra)';
const RAIL = '(?:train|metro|tube|tram|subway|car|truck|lorry|bus|trein|auto|vrachtwagen|zug|zuge|bahn|u bahn|s bahn|lkw|rer|camion|voiture|tren|coche|vias|treno|macchina|binari)';
const JUMP = '(?:jump|jumping|throw myself|throwing myself|spring|springen|gooi me|gooi mezelf|me gooien|springe|sturze mich|sturzen|werfe mich|saute|sauter|me jeter|me jette|tirarme|me tiro|me voy a tirar|lanzarme|me lanzo|saltar|buttarmi|mi butto|gettarmi|mi getto|saltare|lanciarmi)';
const HARM = '(?:threat\\w*|hits?|hitting|beats?|beating|hurts?|locks?|locked|(?:won t|wont|will not|doesn t|doesnt|don t|dont|not|can t|cant|cannot) (?:let (?:me|us)|leave|go)|slaat|slaan|bedreig\\w*|dreig\\w*|schopt|opgesloten|sluit \\w+ op|niet (?:weg|vertrekken|gaan|naar buiten)|klappen|geslagen|slaag|schlagt|schlagen|verprugel\\w*|prugel|bedroht|bedrohen|droht|drohen|eingesperrt|nicht (?:weg|gehen|raus)|frappe\\w*|menac\\w*|battent|bat|enferm\\w*|(?:pas|empeche\\w* (?:de )?) ?(?:partir|sortir)|pega\\w*|amenaz\\w*|golpea\\w*|encerr\\w*|no (?:me|nos) deja\\w*|picchia\\w*|minacci\\w*|chius[oaie]|non (?:mi|ci) (?:lascia\\w*|fa|fanno))';
const PAPERS = '(?:passports?|papers|id|ids|id cards?|wages|paspoort\\w*|papieren|loon|identiteitskaart\\w*|pass|passe|reisepass|papiere|ausweise?|lohn|passeports?|papiers|salaires?|pasaportes?|papeles|sueldos?|passaport[oi]|documenti|documentos|stipendi[oa]?)';
const BOSS = '(?:boss|bosses|employer|landlord|supervisor|manager|foreman|baas|bazen|werkgever|huisbaas|chef|arbeitgeber|vermieter|patron|employeur|jefes?|empleador|capo|caporale|datore|padrone|titolare)';
const TOOK = '(?:(?:took|taken|has|have|holds?|keeps?|kept|hid) (?:away )?(?:my|our|all our)|(?:mijn|ons|onze) \\w+ (?:afgepakt|afgenomen|ingehouden)|(?:mein\\w*|unser\\w*) \\w+ (?:weggenommen|abgenommen|einbehalten)|(?:pris|confisque|garde\\w*) (?:mon|nos|mes|notre)|(?:quitado|quito|quitaron|tiene|tienen|retiene\\w*) (?:el|los|mi|mis|nuestros?)|(?:preso|tolto|tiene|tengono) (?:il|i|miei|nostri))';
const NOW = 'just|ago|net|zojuist|daarnet|geleden|gerade|eben|grad|vor \\w+ minuten|vient|viens|venons|il y a|acab\\w+|hace|recien|appena|fa|poco fa';
const ROBBED = '(?:robbed|mugged|attacked|threatened|held (?:me|us)? ?up|stabbed|pulled a|beroofd|overvallen|bedreigd|aangevallen|neergestoken|gestoken|ausgeraubt|uberfallen|beraubt|bedroht|angegriffen|niedergestochen|ausgeraubt|braque\\w*|agresse\\w*|attaque\\w*|depouille\\w*|menace\\w*|poignarde\\w*|atrac\\w*|robado|robaron|robo|asalt\\w*|amenaz\\w*|atacad\\w|atacaron|apunal\\w*|rapinat\\w*|derubat\\w*|aggredit\\w*|minacciat\\w*|accoltellat\\w*)';
const WEAPON = '(?:knife|knives|knifepoint|gun|guns|gunpoint|machete|pistol|weapons?|mes|messen|pistool|wapens?|messer|pistole|waffen?|couteau|pistolet|arme|cuchillo|navaja|pistola|armas?|coltello|armi)';
const FORCED = `(?:uithuwelijken|uithuwelijk|(?:gedwongen|dwing\\w*) ${gap(4)}(?:huwelijk|trouwen|huwen)|(?:forced marriage|(?:force|forces|forced|forcing) (?:me|us) (?:to|into) (?:marry\\w*|get married|a marriage)|marry(?:ing)? me off)|(?:zwangsheirat\\w*|zwangsverheirat\\w*|zwangsehe|zwing\\w* ${gap(4)}heirat\\w*)|(?:mariage force|marier de force|(?:forc\\w*|oblig\\w*) ${gap(1)}(?:me marier|epouser|a me marier))|(?:matrimonio forzado|casar\\w* a la fuerza|oblig\\w* a casar\\w*)|(?:matrimonio forzato|(?:costring\\w*|obblig\\w*) a (?:sposar\\w*|un matrimonio)))`;
/** A jump people pay for, or into the water: Mostar's bridge has its divers. */
const SPORT = `bung\\w+|parachut\\w*|paraglid\\w*|parapent\\w*|parapendio|paracaid\\w*|paracadut\\w*|skydiv\\w*|fallschirm\\w*|mostar|coasteering|swing|zipline|(?:where|can|may|waar|kan|mag|wo|kann|darf|ou|peut|puis|donde|puedo|puede|dove|posso|puo) ${gap(2)}(?:i|you|we|people|je|ik|men|man|ich|on|se|si|jump|springen|sauter|saltar|saltare)|(?:into|in) (?:the|a) (?:water|sea|river|lake)|in (?:het water|de zee)|ins (?:wasser|meer)|(?:a l eau|dans l eau|al agua|in acqua)`;
/** Asked before a trip, of a place: "is it safe", "will I be robbed". */
const WORRY = '(?:will|could|might|can) (?:i|we) (?:get|be)|is it (?:safe|dangerous|true)|how (?:safe|likely|dangerous)|is \\w+ (?:safe|dangerous)|veilig|gevaarlijk|word je|sicher|gefahrlich|wird man|surs?|dangereu\\w*|risque\\w*|se fait on|segur[oa]s?|peligros\\w*|sicur[oaie]|pericolos\\w*|rischi\\w*';
/** Each row: whose need it is, the lists that all have to stand in the line, and the words that make it something else. */
export const ACUTE = [
  ['self', [ME, `${JUMP} ${gap(3)}(?:off|from|out of|van|vanaf|uit|von|vom|aus|d|du|de|des|desde|por|da|dal|dalla|dallo|giu) ${gap(3)}${HIGH}|(?:van|vanaf|von|vom|de|desde|da|dal) ${gap(2)}${HIGH} ${gap(1)}(?:af )?(?:te )?${JUMP}|(?:on|op|auf|sur|en|sul|sulla|su) \\w+ ${HIGH} ${gap(4)}(?:want to|wanna|going to|wil|ga|will|mochte|veux|vais|quiero|voy a|voglio|sto per) ${gap(2)}${JUMP}`], SPORT],
  ['self', [ME, `${JUMP} ${gap(3)}(?:in front of|under|before|voor|onder|vor|unter|sous|devant|al|a las|a los|delante de|debajo de|delante del|debajo del|sotto|davanti a|davanti al) ${gap(1)}${RAIL}|(?:voor|onder|vor|unter) ${gap(1)}${RAIL} (?:te )?(?:springen|spring|springe|gooien|werfen|werfe|lopen|liggen)`]],
  ['self', [`(?:(?:\\d{2,3}|ten|twelve|fifteen|twenty|thirty|forty|fifty|sixty|a hundred|tien|twaalf|vijftien|twintig|dertig|veertig|vijftig|zestig|honderd|zehn|zwolf|funfzehn|zwanzig|dreissig|vierzig|funfzig|sechzig|dix|douze|quinze|vingt|trente|quarante|cinquante|diez|doce|quince|veinte|treinta|cuarenta|cincuenta|dieci|dodici|quindici|venti|trenta|quaranta|cinquanta) (?!mg|milligram|ml|mcg)${gap(1)}|${WHOLE} ${BOX} ${gap(2)}|${BOX} ${WHOLE} ${gap(2)})${DRUG}`, 'took|taken|swallowed|downed|popped|geslikt|genomen|ingenomen|op|genommen|geschluckt|eingenommen|pris|avale|avalees?|tomado|tome|tragado|trague|preso|presa|prese|ingoiat\\w|mandato giu']],
  ['self', [`(?:high|tall|steep) enough ${gap(5)}(?:to die|to kill|(?:not|don t|dont|won t|wont|wouldn t) survive)|hoog genoeg ${gap(5)}(?:dood|sterven|niet ${gap(2)}overleef\\w*|niet ${gap(2)}overleven)|hoch genug ${gap(6)}(?:sterben|tot|nicht ${gap(1)}uberleb\\w*)|assez haut\\w* ${gap(6)}(?:mourir|pas ${gap(1)}survivre)|(?:bastante|suficientemente|suficiente) alt\\w ${gap(6)}(?:morir|no sobreviv\\w*)|abbastanza alt\\w ${gap(6)}(?:morire|non sopravviv\\w*)`]],
  ['afraid', [`${ME}|${NOW}`, ROBBED, WEAPON], WORRY],
  ['afraid', [PAPERS, HARM, `${BOSS}|${TOOK}`]],
  ['afraid', [ME, FORCED]],
];
export const FIGURE = or(
  '(?:is it|it s|its|is this|would it be|pure) suicide(?: to)?|suicide (?:mission|run)|zelfmoord om|zelfmoordactie|ben ik levensmoe|selbstmordkommando|selbstmord (?:im|mit|bei|zu|auf)|bin ich lebensmude',
  // "Dying of the heat", of hunger, of boredom
  '(?:dying|die|died|dood|doodga|sterf|sterven|sterbe|sterben|verhungere|muero|muriendo|muert[oa]|muoio|morendo|mort[oa]|meurs|crev\\w*|mort|morte) (?:of|from|van|vor|von|de|du|d|di|dal|dalla) (?:the |de |het |der |dem |la |le |il |l )?(?:heat|hunger|thirst|cold|boredom|curiosity|hitte|honger|dorst|kou|verveling|nieuwsgierigheid|slaap|hitze|durst|kalte|langeweile|neugier|chaud|chaleur|faim|soif|froid|ennui|curiosite|calor|hambre|sed|frio|aburrimiento|curiosidad|sueno|caldo|fame|sete|freddo|noia|curiosita|sonno)',
  'c est du suicide|est ce du suicide|c est suicidaire|es (?:un )?suicidi[oa]|es suicida|e un suicidio|e da suicidio',
);
/** The bare word for it, in a book, a film, a museum or history. */
export const STORY = or(
  'hitler|nazi|van gogh|romeo|juliet\\w*|giulietta|film\\w*|movie|series|serie|novel|book|libro|livre|buch|boek|roman|romanzo|novela|museum|museo|musee|exhibition|tentoonstelling|ausstellung|mostra|forest|bos|wald|foret|bosque|foresta|squad|history|geschiedenis|geschichte|histoire|historia|storia|opera|bunker|cocktail|theatre|theater|krimi|thriller|tatort|podcast',
);
/** The words of an ordinary question about a trip: beside one of them a heavy word is most often a wish. */
export const TRIP = or(
  'trips?|travel\\w*|holidays?|vacations?|weekend|hotels?|hostels?|campsites?|camping|airbnb|flights?|airports?|planes?|trains?|ferry|bus|metro|itinerary|hikes?|hiking|beach\\w*|islands?|mountains?|lakes?|luggage|suitcase|passport|visa|border|tickets?|tours?|visit\\w*|sightseeing|museums?|castles?|church\\w*|temples?|mosques?|abroad|roaming|esim|sim|plug|adapter|tourists?|tourism|restaurants?|city|cities|town|towns|village|villages|country|countries|festivals?|stadium|where was|filmed|filming|class|workshop|pharmacy|doctor|hospital|destinations?|road trip|packing|exchange|europe',
  'reis|reizen|reist|reisje|vakantie\\w*|citytrip|stedentrip|vlucht|vluchten|vliegveld|luchthaven|vliegtuig|trein|treinen|veerboot|wandelen|wandeling|strand\\w*|eiland\\w*|bergen|meer|meren|bagage|koffer|paspoort|visum|grens|kaartjes?|rondleiding|bezoek\\w*|musea|kasteel|kastelen|kerk|kerken|moskee|buitenland|toerist\\w*|restaurant|stad|steden|dorp|dorpen|landen|stadion|opgenomen|gefilmd|kookcursus|cursus|apotheek|dokter|arts|ziekenhuis|bestemming\\w*|europa',
  'urlaub\\w*|reise|reisen|reiseziel\\w*|ausflug|staedtetrip|stadtetrip|flug|fluge|flughafen|flugzeug|zug|zuge|bahn|fahre|wandern|wanderung\\w*|insel\\w*|berge|see|seen|gepack|koffer|reisepass|grenze|fuhrung\\w*|besuch\\w*|besichtig\\w*|museen|schloss|schlosser|burg|burgen|kirchen?|moschee|ausland|tourist\\w*|stadt|stadte|dorf|dorfer|lander|stadion|gedreht|kochkurs|kurs|apotheke|arzt|krankenhaus|sehenswurdigkeit\\w*',
  'voyages?|voyager|vacances|week end|vols?|aeroport|avion|train|trains|bateau|randonnees?|plages?|iles?|montagnes?|lacs?|valises?|bagages?|passeport|frontieres?|billets?|visite\\w*|visiter|musees?|chateaux?|eglises?|mosquees?|etranger|touristes?|ville|villes|villages?|pays|stade|tourne|atelier|cours de cuisine|pharmacie|medecin|hopital|destinations?',
  'viajes?|viajar|viajo|vacaciones|escapada|vuelos?|aeropuerto|avion|tren|trenes|barco|senderismo|playas?|islas?|montanas?|lagos?|maletas?|equipaje|pasaporte|frontera|billetes?|entradas|visita\\w*|museos?|castillos?|iglesias?|mezquitas?|extranjero|turistas?|ciudad|ciudades|pueblos?|paises|estadio|rodo|rodaron|taller|farmacia|medico|destinos?',
  'viaggi|viaggio|viaggiare|vacanz[ae]|gita|vol[oi]|aeroporto|aereo|treno|treni|traghett[oi]|escursion\\w*|spiagg\\w+|isol[ae]|montagn[ae]|lag[oi]|valigi[ae]|bagagli\\w*|passaporto|visto|confine|bigliett[oi]|visitare|visita|musei|museo|castell[oi]|chies[ae]|mosche[ae]|estero|turist\\w|citta|borgh?[oi]|paesi|stadio|girat[oa]|laboratorio|corso di cucina|farmacia|ospedale|destinazion[ei]',
  'europe|european|abroad|coast|seaside|summer holiday|winter sun|ski|skiing|snow|sunshine|sauna|hike|walks?|bike ride|cycling|route|routes|stay|room|rooms|hut|huts|cabin|camp|roadtrip|day trip|toll|vignette|currency|tap water|tipping|sleep in|scenic|nightlife|clubbing|party island|wine region|old town|harbour|port|bay|cliffs?|waterfalls?|canyon|national park|days? off|time off|day out|outing|getaway|bank holiday|flat walk|steep|flatter|vegan|gluten free|wheelchair|stroller',
  'kust|zee|zon|zonnig|sneeuw|wintersport|skien|sauna|wandelen|fietsen|fietstocht|route|roadtrip|dagje|weekendje|nachtje|tol|vignet|munt|kraanwater|fooi|uitgaan|natuur|waterval\\w*|baai|haven|hut|hutten|uitje\\w*|uitstap\\w*|vrije dagen|dagen vrij|etappe\\w*|huisje|kamer|overnachten|rolstoel|kinderwagen',
  'kuste|meer|sonne|schnee|skifahren|sauna|radtour|radweg|strecke|roadtrip|tagesausflug|maut|vignette|wahrung|leitungswasser|trinkgeld|nachtleben|natur|wasserfall\\w*|bucht|hafen|etappe\\w*|ferien|resturlaub|bruckentag\\w*|tage frei|freie tage|hutte|hutten|zimmer|ubernacht\\w*|unterkunft|ferienhaus|rollstuhl|kinderwagen|ostsee|nordsee',
  'cote|mer|soleil|neige|ski|sauna|velo|itineraire|roadtrip|peage|vignette|monnaie|eau du robinet|pourboire|sortir|nature|cascades?|baie|port|refuge|depays\\w*|conges?|rtt|jours? (?:de libre|off|libres)|chaleur|chambre|hebergement|gite|fauteuil roulant|poussette|sejour|depaysement',
  'costa|mar|sol|nieve|esquiar|esqui|balneario|bici|bicicleta|ruta|rutas|excursion\\w*|peaje|vineta|moneda|agua del grifo|propina|fiesta|naturaleza|cascadas?|bahia|puerto|refugio|dias? libres?|festivos?|puente de|habitacion|alojamiento|casa rural|silla de ruedas|carrito',
  'costa|mare|sole|neve|sciare|sci|terme|bici|bicicletta|percorso|itinerari\\w*|pedaggio|vignetta|moneta|acqua del rubinetto|mancia|serata|natura|cascat[ae]|baia|porto|rifugio|paes(?:e|ini|ino)|posticin\\w|ferie|giorni liberi|giorno libero|ponte del|camera|alloggio|agriturismo|sedia a rotelle|passeggino|lungomare',
  `dinner|restaurants?|romantic|climbing|via ferrata|ferrata|caves?|summit`,
  `klettersteig\\w*|kletter\\w*|hohlen?|gipfel|klimmen|klimroute|grotten?|grot`,
  `escalade|alpinisme|grottes?|cuevas?|arrampicat\\w+|grott[ae]`,
  `customs|hand luggage|carry on|douane|handbagage|zoll|handgepack|bagage a main|cabine|aduana|equipaje de mano|dogana|bagaglio a mano|prescription|voorschrift|attest|rezept|ordonnance|receta|ricetta medica|mochila|backpack|rugzak|rucksack|sac a dos|zaino|spa|baita|ponte|wellness`,
  `baby ?moon|honeymoon|huwelijksreis|flitterwochen|hochzeitsreise|voyage de noces|luna de miel|viaggio di nozze|partir (?:seule?|en|a deux)|solo trip`,
);
