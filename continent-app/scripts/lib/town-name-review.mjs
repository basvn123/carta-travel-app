/**
 * The names reviewed by hand for scripts/build-town-names.mjs, by the
 * catalogue's town name. GeoNames also holds names nobody uses any more
 * (Königgrätz-era German, Latin, Greek spelled with accents): each name was
 * compared with the town's Wikidata label in that language (2026-12-22) and
 * the ones a reader would not say were left out here.
 *
 *   GAPS      names GeoNames does not give, or gives wrong, per language
 *   SKIP_ALL  towns that keep the catalogue's name in every language
 *   SKIP      the same for one language
 */
export const GAPS = {
  nl: { Gothenburg: 'Göteborg', 'Targu Mures': 'Târgu Mureş', Rhodes: 'Rhodos', 'Ródos': 'Rhodos', 'Ancient Olympia': 'Olympia', Mycenae: 'Mycene' },
  de: { Bruges: 'Brügge', Wroclaw: 'Breslau', 'Ancient Olympia': 'Olympia', Mycenae: 'Mykene' },
  fr: { Frankfurt: 'Francfort', Mycenae: 'Mycènes', 'San Marino': 'Saint-Marin', Aegina: 'Égine' },
  es: {
    Berlin: 'Berlín', Milan: 'Milán', Paris: 'París', Munich: 'Múnich', Dublin: 'Dublín', Frankfurt: 'Fráncfort', Corfu: 'Corfú', Cadiz: 'Cádiz', Zurich: 'Zúrich',
    Reykjavik: 'Reikiavik', Corinth: 'Corinto', 'Ancient Olympia': 'Olimpia', Mycenae: 'Micenas', Hydra: 'Hidra', Brixen: 'Bressanone', Vielha: 'Viella',
  },
  it: { Frankfurt: 'Francoforte', Corfu: 'Corfù', Zakynthos: 'Zante', Hydra: 'Idra', 'Ancient Olympia': 'Olimpia', Mycenae: 'Micene', Nafplio: 'Nauplia', Aegina: 'Egina' },
};

export const SKIP_ALL = [
  'Aarhus', 'Alcoy', 'Biel/Bienne', 'Cerveteri', 'Dereham', 'Elche', 'Fossbergom', 'Gorinchem', 'Hailsham', 'Hydra', 'Islay', 'Javea', 'Kópavogur',
  'Llanfairpwllgwyngyll', 'Marco de Canavezes', 'Mellieħa', 'Montesarchio', 'Montreuil-sur-Mer', 'Nauders', 'Neive', 'Oropesa del Mar', 'Portobuffolé',
  'Royal Tunbridge Wells', 'San Ildefonso', 'San Lorenzo de El Escorial', 'San Ġiljan', 'Schönau am Königssee', 'Staines-upon-Thames', 'Usseaux',
  'Warten', 'Weißenburg in Bayern',
];

export const SKIP = {
  nl: ['Bayonne', 'Bolzano', 'Castellammare di Stabia', 'Castelló de la Plana', 'Cieszyn', 'Girona', 'Kruševo', 'Limassol', 'Lleida', 'Merano', 'Milos', 'Nesebar', 'Reggio Calabria', 'Rethymno',
    'Sagunto', 'Terezín', 'Veliko Tarnovo'],
  de: ['Balassagyarmat', 'Banská Bystrica', 'Benevento', 'Beroun', 'Braganca', 'Casole d\'Elsa', 'Castelló de la Plana', 'Cēsis', 'Český Krumlov', 'Cieszyn', 'Cluj-Napoca',
    'Daugavpils', 'Děčín', 'Eger', 'Esztergom', 'Františkovy Lázně', 'Frymburk', 'Gdynia', 'Haapsalu', 'Heijen', 'Hradec Králové', 'Hukvaldy', 'Jawor', 'Jelgava', 'Jindřichův Hradec',
    'Jūrmala', 'Kalisz', 'Katowice', 'Kežmarok', 'Kolobrzeg', 'Komárno', 'Křivoklát', 'Kromeriz', 'Kruševo', 'Kudowa-Zdrój', 'Kuldīga', 'Kutná Hora', 'Lávrio',
    'Limín Khersonísou', 'Litóchoro', 'Luserna', 'Malbork', 'Międzyzdroje', 'Mikulov', 'Opole', 'Oradea', 'Otepaa', 'Pärnu', 'Pec pod Sněžkou', 'Pécs', 'Preveza', 'Pszczyna',
    'Ptuj', 'Rakvere', 'Rauna', 'Reggio Calabria', 'Rethymno', 'San Sebastián', 'Sankt Andreasberg', 'Sárospatak', 'Sélestat', 'Sibiu', 'Sighișoara', 'Sigulda', 'Silistra',
    'Sopron', 'Sparta', 'Špindlerův Mlýn', 'Sümeg', 'Szeged', 'Târgovişte', 'Targu Mures', 'Tartu', 'Telč', 'Terezín', 'Timisoara', 'Torun', 'Třebíč', 'Třeboň', 'Trencin',
    'Trutnov', 'Ústí nad Labem', 'Ustka', 'Velhartice', 'Veszprém', 'Viljandi', 'Villány', 'Wissembourg', 'Wittenberg', 'Žatec', 'Znojmo', 'Žužemberk'],
  fr: ['A Coruna', 'Castelló de la Plana', 'Den Helder', 'Erice', 'Èze', 'Jerez', 'Kruševo', 'L\'Isle-Adam', 'Plasencia', 'Reykjavik', 'Vergina', 'Zurich'],
  es: ['Ágios Nikólaos', 'Banja Luka', 'Biarritz', 'Cambo-les-Bains', 'Canet d\'En Berenguer', 'Carnac', 'Cherbourg', 'El Puerto de Santa María', 'Favignana', 'Freising', 'Gdansk',
    'Interlaken', 'Kruševo', 'Llíria', 'Lodz', 'Miranda do Douro', 'O Grove', 'Ohrid', 'Pantelleria', 'Peñíscola', 'Piacenza', 'Rethymno', 'Roses', 'Roussillon',
    'Saint-Paul-de-Vence', 'Sant Antoni de Portmany', 'Santa Eulària des Riu', 'Sare', 'Tivoli', 'Ullastret', 'Zumaia'],
  it: ['Besançon', 'Castelló de la Plana', 'Esztergom', 'Freising', 'Helsingor', 'Herceg Novi', 'Kruševo', 'Lido di Jesolo', 'Limassol', 'Meissen', 'Metsovo', 'Plovdiv',
    'Reykjavik', 'Roussillon', 'Saint-Jean-de-Maurienne', 'Sarandë', '\'s-Hertogenbosch', 'Székesfehérvár', 'Tanumshede', 'Ulm', 'Villefranche-sur-Mer', 'Vlissingen'],
};
