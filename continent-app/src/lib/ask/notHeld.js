/*
 * Wishes Viantra holds no data on (ROADMAP E1, E7): a football match, a flea
 * market, a vet, halal food, a treehouse. "Vegan restaurants in Seville" once
 * got Seville and no word about vegan: an answer that looks as if it was one.
 *
 *   unheld(toks) -> { i, n } the run of tokens that names such a wish, or null
 *
 * The answer stays what it was and says beside it what it could not search
 * for. So a word stands here only when no list, filter or text of ours answers
 * it: beaches, walks, rides, peaks, castles, spas, food towns and prices do.
 * Tokens are folded (no capitals, no accents). A word that is new data one day
 * leaves this list in the same commit.
 *
 * Pure: no React, no fetch.
 */
const any = (...parts) => parts.join('|');

const EVENT = any(
  '(?:christmas|xmas|advent|easter|medieval|night|beer|wine|music|jazz|rock|techno|film|food|street food|harvest|tulip|flower|summer|folk) (?:festivals?|markets?|fairs?|fests?)', 'festivals?', 'concerts?', 'gigs?', 'carnival|carnaval|karneval|fasching|fastnacht|carnevale|carnavales', 'oktoberfest', 'northern lights|aurora(?: borealis)?', '(?:tulip|flower|lavender) fields?', 'parades?', 'fireworks?',
  '\\w+festivals?', 'concert(?:en)?', '(?:bollen|bloemen|tulpen|lavendel)velden', 'noorderlicht', 'vuurwerk', 'optocht(?:en)?', 'kermis', 'jaarmarkt(?:en)?', 'rommelmarkt(?:en)?', '\\w+feesten',
  '(?!oktoberfest)\\w{3,}fest(?:e|en|ival|ivals)?', 'konzerte?n?', 'nordlichter?n?|polarlichter?n?', '(?:tulpen|lavendel|blumen)felder', 'feuerwerke?', 'umzug|umzuge', 'kirmes', 'jahrmarkt', '\\w*markte?(?= im advent)',
  'feux? d artifice', 'aurores? boreales?', 'champs? de (?:lavande|tulipes|fleurs)', 'fete (?:de la|des|du) \\w+', 'braderies?', 'foires?', 'fest noz', 'vendanges',
  'fiesta de la \\w+', 'conciertos?', 'auroras? boreal(?:es)?', 'fuegos artificiales', 'feria de \\w+', 'fallas', 'encierros?', 'campos de (?:lavanda|tulipanes|flores)', 'vendimia', 'castanyada',
  'concert[oi]', 'aurora boreale', 'fuochi d artificio', 'campi di (?:lavanda|tulipani|fiori)', 'sagr[ae]', 'festa della? \\w+', 'vendemmia', 'palio', 'luci d artista',
);
const SPORT = any(
  '(?:football|soccer|rugby|tennis|basketball|hockey|handball|cricket) (?:match(?:es)?|games?|tickets?|stadiums?|camps?|courts?|lessons?|tournaments?)', 'golf(?: courses?| resorts?)?(?! (?:von|van|de|du|di|des))', '(?:sailing|surf|ski|dive|diving|kite) (?:school|lessons?|courses?|camps?)', '(?:ice|skating) rinks?|ice skating', '(?:half )?marathons?', 'triathlons?', 'formula (?:one|1)|grand prix', 'climbing (?:gyms?|walls?)|bouldering', 'gyms?', 'crossfit', 'padel', 'paragliding', 'bungee', 'horse riding|horseback riding', 'swimming lessons?',
  '(?:voetbal|tennis|hockey|basketbal|rugby)(?:wedstrijd(?:en)?|stadions?|kamp(?:en)?|banen|baan|les|lessen)', 'voetbal', 'golf(?:baan|banen|resort)', '(?:zeil|surf|ski|duik|kite)(?:school|scholen|les|lessen|cursus|cursussen|kamp|kampen)', '\\w*(?:ijsbaan|schaatsbaan|ijsbanen|schaatsbanen)|schaatsen', '(?:halve )?marathon', 'klimhal(?:len)?', 'sportschool', 'paardrijden', 'manege',
  '(?:fussball|tennis|handball|eishockey|basketball)(?:spiele?|stadion|platze?|camp|kurse?|turnier)', 'fussball', 'golf(?:platze?|hotel|urlaub)', '(?:segel|surf|ski|tauch|kite)(?:schulen?|kurse?|camps?)|segelkurs', 'eisbahn|eislaufen|schlittschuh\\w*|eishalle', 'kletterhallen?', 'boulderhallen?', 'fitnessstudio', 'reiten|reiterhof|reiturlaub',
  '(?:matchs?|stades?|stages?|cours|terrains?|tournois?) de (?:foot(?:ball)?|rugby|tennis|basket|hand|golf|voile|surf|ski|padel|plongee|cuisine)', '(?:ecoles?|clubs?) de (?:voile|surf|ski|plongee|kite)', 'patinoires?', '(?:semi )?marathons?', 'salles? de sport', 'equitation|balade a cheval|centre equestre', 'parapente',
  '(?:partidos?|estadios?|entradas?|campos?|cursos?|clases?|pistas?|torneos?) (?:de|del) (?:futbol|tenis|rugby|baloncesto|golf|vela|surf|esqui|padel|buceo|barca|real madrid)', '(?:escuelas?|academias?) de (?:vela|surf|esqui|buceo|kite)', 'pistas? de (?:hielo|patinaje)', '(?:media )?marat(?:h)?on(?:es)?', 'gimnasios?', 'montar a caballo|rutas? a caballo', 'parapente',
  '(?:partit[ae]|stadi[oi]?|bigliett[oi]|camp[oi]|cors[oi]|lezion[ei]|torne[oi]) (?:di|della?|dell?) (?:calcio|tennis|rugby|basket|golf|vela|surf|sci|padel|sub|juve|inter|milan)', 'scuol[ae] di (?:vela|surf|sci|sub|kite)', 'pist[ae] di pattinaggio|pattinaggio(?: su ghiaccio)?', '(?:mezza )?maratona', 'palestr[ae]', 'maneggi?o?|a cavallo', 'parapendio',
);
const SHOP = any(
  '(?:flea|antiques?|vintage|farmers?|book) (?:markets?|shops?|stores?|fairs?)', 'antiques', 'outlets?(?: (?:village|centre|center|mall|stores?|shopping))?', 'shopping (?:malls?|cent(?:re|er)s?)', 'thrift (?:shops?|stores?)', '(?:second ?hand|record|vinyl|souvenir|wool|yarn|fabric) (?:shops?|stores?)', 'bookshops?|bookstores?|record shops?', 'department stores?', 'tax free shopping',
  'vlooienmarkt(?:en)?', 'antiek(?:markt(?:en)?|winkels?|zaken)?', '(?:kringloop|tweedehands|vintage|platen|boeken|wol|stoffen)(?: ?winkels?)', 'winkelcentr(?:um|a)', 'outlets?(?:center| ?dorp)?', 'warenhuis|warenhuizen',
  '\\w*(?:flohmarkte?n?|trodelmarkte?|antiquitaten\\w*)', 'outlet ?center', '(?:second ?hand|vintage|platten|woll|buch|stoff)(?: ?laden)', 'einkaufszentr(?:um|en)', 'kaufhaus|kaufhauser', 'buchhandlung(?:en)?',
  '(?:marches? aux puces|puces|vide greniers?|brocantes?|friperies?)', 'antiquaires?', 'centres? commercia(?:l|ux)', 'magasins? d usine', 'librairies?', 'disquaires?', 'grands magasins',
  '(?:rastros?|rastrillos?|mercadillos?)(?: de (?:segunda mano|antiguedades|pulgas))?', 'mercados? de pulgas', 'anticuarios?|antiguedades', 'tiendas? (?:de segunda mano|vintage|de discos|de lanas?|de ropa)', 'centros? comercial(?:es)?', 'librerias?(?: de viejo)?', 'grandes almacenes',
  'mercatin[oi] (?:delle pulci|dell? ?(?:usato|antiquariato))', 'antiquar\\w+', 'negoz[io]+ (?:vintage|dell usato|di dischi|di lana)', 'centr[oi] commercial[ei]', 'librer[iae]+', 'grandi magazzini',
);
const SERVICE = any(
  'vets?|veterinar(?:y|ian)', 'dentists?', 'laund(?:ry|romats?|erettes?)', '(?:luggage|left luggage|bag) (?:storage|lockers?|drop)|left luggage', '(?:free |fast |good )?wi ?fi|fast internet', 'co ?working(?: spaces?)?', 'baby ?sitters?|baby ?sitting|child ?care|nanny', 'hairdressers?|barbers?', 'tattoo(?: (?:artists?|shops?|studios?))?', 'wheelchair (?:hire|rental)', 'pushchair (?:hire|rental)', 'phone repair', 'currency exchange', 'post offices?',
  'dierenarts(?:en)?', 'tandarts(?:en)?', 'wasserette(?:s|n)?|wassalon(?:s)?', 'bagage(?:kluis|kluizen|opslag|depot)?(?: opbergen)?|bagagekluisjes', '(?:gratis |goede |snelle )?wifi', 'werkplek(?:ken)?', 'oppas|kinderopvang', 'kapper(?:s)?', 'rolstoel huren',
  '\\w*tierarzt\\w*', '\\w*zahnarzt\\w*', 'waschsalons?|wascherei', 'gepack(?:aufbewahrung|schliessfach\\w*|lagerung)|schliessfach\\w*', '(?:gratis |schnelles |gutes )?wlan', 'kinderbetreuung|babysitter', 'friseure?|friseur\\w*', 'rollstuhl (?:leihen|mieten)',
  'veterinaires?', 'dentistes?', 'laveries?(?: automatiques?)?', 'consignes?(?: a bagages?)?', 'garderies?|baby ?sitters?|garde d enfants', 'coiffeurs?|coiffeuses?', 'espaces? de (?:co ?)?travail',
  'veterinari[oa]s?', 'dentistas?', 'lavanderias?', 'consignas?(?: de equipaje)?|guardar (?:las )?maletas', 'canguros?|ninera|guarderias?', 'peluquerias?',
  'veterinari[oa]?', 'dentist[ai]', 'lavanderi[ae]', 'deposito bagagli', 'baby ?sitter|asilo nido', 'parrucchier[ei]',
);
const FOOD = any(
  '(?:vegan|vegetarian|veggie|kosher|halal|gluten free|lactose free|dairy free|coeliac|celiac)(?: (?:food|restaurants?|places?|options?|cafes?|bakery|bakeries))?', 'michelin(?: stars?| starred)?(?: restaurants?)?', 'food halls?', 'cook(?:ing|ery) (?:class(?:es)?|courses?|schools?|workshops?)', '(?:wine|cheese|whisky|beer|gin) (?:tastings?|courses?|classes)', 'brewer(?:y|ies)|distiller(?:y|ies)', 'rooftop bars?',
  '(?:vegan(?:istisch)?e?|vegetarisch|vegetarische|koosjere?|glutenvrije?|lactosevrije?)(?: (?:eten|restaurants?|plekken))?', 'sterrenrestaurants?|michelinsterr?(?:en)?', 'kook(?:cursus|cursussen|workshops?|les)', '(?:wijn|kaas|bier|whisky)(?:proeverij(?:en)?|cursus|cursussen)', 'brouwerij(?:en)?',
  '(?:vegane?[srn]?|vegetarische?[srn]?|koschere?[srn]?|glutenfreie?[srn]?|laktosefreie?[srn]?)(?: (?:essen|restaurants?|lokale?|backerei))?', 'sternerestaurants?|michelin ?sterne?', 'koch(?:kurse?|schulen?)', '(?:wein|kase|bier|whisky)(?:proben?|seminare?|verkostung(?:en)?|kurse?)', 'brauerei(?:en)?',
  '(?:(?:restaurants?|cuisine|repas|resto|boulangerie) )?(?:vegans?|vegane?s?|vegetarie[nr]\\w*|casher|cacher|halal|sans gluten|sans lactose)', '(?:restaurants?|tables?|chefs?) (?:etoilee?s?|gastronomiques?)', '(?:cours|ateliers?) de cuisine', '(?:cours d oenologie|degustations?(?: de (?:vins?|fromages?))?)', 'brasseries? artisanales?|distilleries?',
  '(?:(?:restaurantes?|comida|sitios?|cocina|panaderia) )?(?:vegan[oa]s?|vegetarian[oa]s?|kosher|halal|sin gluten|sin lactosa)|(?:para )?celiacos?', '(?:restaurantes? con )?estrellas? michelin', '(?:cursos?|clases?|talleres?) de cocina', '(?:curso de )?catas?(?: de (?:vinos?|quesos?|cervezas?))?', 'cervecerias? artesanal(?:es)?|destilerias?',
  '(?:(?:ristorant[ei]|cucina|cibo|locali|panetteria) )?(?:vegan[oaie]|vegetarian[oaie]|kosher|halal|senza glutine|senza lattosio)|celiac[ihoe]+', '(?:ristorant[ei] )?stellat[oi]|stell[ae] michelin', '(?:cors[oi]|lezion[ei]) di (?:cucina|vino)', '(?:corso di )?degustazion[ei](?: di (?:vin[oi]|formaggi|birr[ae]))?', 'birrific(?:io|i)|distilleri[ae]',
);
const FUN = any(
  'escape rooms?', 'zoos?|safari parks?|aquariums?', '(?:theme|amusement|water|trampoline) parks?|roller ?coasters?|water slides?', 'casinos?', 'operas?(?: (?:tickets?|houses?|nights?))?', 'ballet', 'musicals?', 'go ?kart(?:ing|s)?|karting', 'cinemas?|movie theatres?', 'bowling', 'laser ?tag', 'arcades?', 'comedy (?:clubs?|nights?)', 'karaoke', 'lgbt\\w* (?:bars?|clubs?)|gay (?:bars?|clubs?)', 'jazz (?:bars?|clubs?)',
  'escaperooms?', 'dierentuin(?:en)?|dierenpark(?:en)?', '(?:pret|attractie|water|zwem|speel)park(?:en)?|speeltuin(?:en)?|binnenspeeltuin', 'achtbaan|achtbanen', 'theatervoorstelling(?:en)?', 'kartbaan|kartbanen', 'bioscoop|bioscopen',
  'zoo|zoos|tierpark|tierparks|wildpark', '(?:freizeit|vergnugungs|erlebnis|wasser|kletter)parks?|hochseilgarten|spassbad|erlebnisbad', 'achterbahn(?:en)?', '(?:spiel)?kasinos?|spielbank', 'oper|opern\\w*', 'kartbahn(?:en)?|kartfahren', 'kinos?', 'indoorspielplatze?',
  'parcs? (?:d attractions?|aquatiques?|animaliers?|a themes?)|accrobranche', 'jeux? d evasion', 'cinemas?', 'montagnes russes', 'spectacles?',
  'parques? (?:de atracciones|tematicos?|acuaticos?|de animales)|acuarios?', 'salas? de escape', 'casinos?', 'karts?', 'cines?', 'montana rusa', 'boleras?',
  'parc[oh]i? (?:divertimenti|a tema|acquatic[oi]|giochi|avventura)|acquari[o]?', 'casino|casa da gioco', 'opera(?: lirica)?', 'kart|go kart', 'montagne russe',
);
const STAY = any(
  'tree ?houses?', 'house ?boats?|canal boats?|narrow ?boats?', '(?:sleep|stay|night) in an? (?:monastery|convent|castle|lighthouse|cave|igloo|yurt|windmill|barn)', 'igloos?|yurts?|glamping|tiny houses?|shepherd s? ?huts?', 'swim up (?:rooms?|suites?)', '(?:private|infinity|rooftop) pools?', '(?:pet|dog) (?:hotels?|friendly)(?: hotels?)?|kennels?', 'hot tubs?|jacuzzis?', 'all inclusive', 'adults only', 'nudist (?:resorts?|campsites?)', 'house ?sitting|home ?exchange|couch ?surfing',
  'boomhut(?:ten)?', 'woonbo(?:ot|ten)', '(?:slapen|overnachten) in een (?:klooster|kasteel|vuurtoren|grot|iglo|yurt|molen|boerderij)', 'iglo s?|tiny house', 'prive ?zwembad', 'dierenpension|hondenpension|hond(?:vriendelijke?| toegestaan)', 'huizenruil',
  'baumhaus|baumhauser', 'hausbo(?:ot|ote)', '(?:ubernachten|schlafen|ubernachtung) (?:im|in einem|in einer) (?:kloster|schloss|leuchtturm|hohle|iglu|jurte|muhle)|kloster auf zeit', 'iglus?|jurten?', 'privatpool|privater pool', 'hundehotels?|hundepension|tierpension', 'whirlpool',
  'cabanes?(?: (?:perchees?|dans les arbres))', 'peniches?', '(?:dormir|nuit|loger) dans une? (?:monastere|couvent|abbaye|chateau|phare|grotte|igloo|yourte|moulin)|dormir au chateau', 'yourtes?|roulottes?', 'piscines? privees?', 'pensions? (?:canines?|pour chiens?)|chiens? acceptes?', 'echange de maison',
  '(?:casas?|cabanas?) (?:del|en (?:un|el|los)) arbol(?:es)?|cabanas en arboles', '(?:casas? flotantes?|barco casa)', '(?:dormir|alojarse|noche) en un[a]? (?:monasterio|convento|castillo|faro|cueva|iglu|yurta|molino)', 'hospederia', 'piscina privada', 'residencias? caninas?|hotel para perros|(?:admiten|aceptan) perros', 'todo incluido', 'intercambio de casas',
  'cas[ae] sull? ?albero', 'cas[ae] galleggiant[ei]|houseboat', '(?:dormire|dove dormire|notte) in (?:un[a]? )?(?:monastero|convento|castello|faro|grotta|iglu|yurta|mulino|trull[oi])|castello dove dormire', 'piscina privata', 'pensione per cani|cani ammessi', 'scambio casa',
);
const INTEREST = any(
  'bird ?watching|birding', 'genealogy|family (?:tree|history|records?)|ancestors?|parish records?', '(?:film|filming|movie) locations?|where \\w+ was filmed|film sets?', 'model rail(?:ways?|roads?)|miniature rail\\w*', '(?:yoga|meditation|writing|silent|wellness) retreats?|yoga', '(?:scuba |free )?diving|snorkell?ing|dive sites?', '(?:language|pottery|painting|photography|art|dance|salsa) (?:courses?|classes|class|schools?|workshops?)', 'stargazing', 'volunteer(?:ing)?', 'metal detecting', 'whale watching', 'truffle hunt\\w*', 'ghost tours?', 'street art(?: tours?)?',
  'vogels? (?:kijken|spotten)|vogelspotten', 'stamboom\\w*|voorouders', 'film(?:locaties?|sets?)', 'modelspoor\\w*|modeltrein\\w*', '(?:yoga|meditatie|stilte)(?: ?retraites?| ?vakantie| ?weekend)?', 'duiken|snorkelen|duikplek(?:ken)?', '(?:taal|teken|schilder|foto|dans|pottenbak)(?:cursus|cursussen|les|workshops?)', 'sterren kijken', 'vrijwilligerswerk', 'walvis(?:sen)? (?:kijken|spotten)',
  'vogelbeobachtung|vogel beobachten', 'ahnenforschung|stammbaum|vorfahren', 'drehorte?n?|filmkulissen?', 'modell(?:eisen)?bahn\\w*', '(?:yoga|meditations|schweige)(?:retreats?|urlaub|kurse?|reisen?|woche)|yoga', 'tauchen|schnorcheln|tauchspots?|tauchschein', '(?:sprach|mal|topfer|foto|tanz)(?:kurse?|schulen?|reisen?|workshops?)', 'sterne (?:schauen|gucken|beobachten)', 'freiwilligenarbeit', 'wal(?:e)? beobachten|walbeobachtung',
  '(?:observation|observer) (?:des )?oiseaux|ornitholog\\w+', 'genealog\\w+|ancetres|arbre genealogique', 'lieux? de tournages?', 'trains? miniatures?|modelisme', '(?:retraites?|stages?|sejours?) (?:de |d )?(?:yoga|meditation|silence|ecriture)|yoga', '(?:bapteme de )?plongee(?: sous marine)?|snorkeling', '(?:cours|stages?|ateliers?) de (?:langue|poterie|peinture|photo|danse|francais|italien|espagnol|anglais)', 'observation des etoiles', 'benevolat', 'observation des baleines',
  '(?:avistamiento|observacion|observar|ver) (?:de )?(?:aves|pajaros|ballenas)|ornitolog\\w+', 'antepasados|genealog\\w+|arbol genealogico', '(?:lugares|localizaciones|escenarios) de (?:rodaje|pelicula|cine)|donde se rodo', 'trenes en miniatura|maquetas? de tren(?:es)?|modelismo', 'retiros? de (?:yoga|meditacion|silencio)|yoga', 'buce(?:ar|o)|snorkel|esnorquel', '(?:cursos?|clases?|talleres?) de (?:idiomas?|ceramica|pintura|foto\\w*|baile|flamenco|ingles|frances|italiano)', 'voluntariado',
  'birdwatching|osservare (?:gli )?uccelli|avvistamento (?:cetacei|balene)', 'antenati|albero genealogico|genealogi\\w+', '(?:luoghi|location) (?:delle riprese|dei film|del film)|dove (?:e stato|hanno) girat[oa]|set (?:del film|cinematografic[oi])', 'trenini|modellismo|ferrovie in miniatura', 'ritir[oi](?: (?:di )?(?:yoga|meditazione|spiritual[ei]))|yoga', 'immersion[ei]|snorkeling|fare sub', '(?:cors[oi]|laborator[io]+) di (?:lingua|ceramica|pittura|fotografia|ballo|inglese|francese|spagnolo)', 'volontariato',
);
/** In this order: of two that begin at one word the longest is said. */
const ALL = [EVENT, SPORT, SHOP, SERVICE, FOOD, FUN, STAY, INTEREST].map((x) => new RegExp(`(?<= )(?:${x})(?= )`, 'gu'));

export function unheld(toks) {
  const line = ` ${toks.join(' ')} `;
  let best = null;
  for (const re of ALL) {
    for (const m of line.matchAll(re)) if (m[0] && (!best || m.index < best.at || (m.index === best.at && m[0].length > best.said.length))) best = { at: m.index, said: m[0] };
  }
  if (!best) return null;
  return { i: line.slice(0, best.at).trim().split(' ').filter(Boolean).length, n: best.said.split(' ').length };
}
