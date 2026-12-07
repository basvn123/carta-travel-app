/*
 * What the generated booking documents are made of: real cities and airports, and fictional
 * companies. No real airline, hotel chain, rail company or brand name appears: every name here is
 * invented, every domain is `<slug>.example` (RFC 2606).
 */

/** city: the name in the trip context (English), local name per language when it differs, currency where a hotel bills, airport, main station, two sights. */
export const CITIES = [
  { en: 'Lisbon', country: 'Portugal', cur: 'EUR', local: { nl: 'Lissabon', de: 'Lissabon', fr: 'Lisbonne', es: 'Lisboa', it: 'Lisbona' }, apt: ['LIS', 'Lisbon'], stn: 'Lisboa Oriente', sights: ['Belem Tower guided visit', 'Alfama food walk'] },
  { en: 'Porto', country: 'Portugal', cur: 'EUR', local: { es: 'Oporto' }, apt: ['OPO', 'Porto'], stn: 'Porto Campanha', sights: ['Douro river cruise', 'Port cellar tasting'] },
  { en: 'Madrid', country: 'Spain', cur: 'EUR', apt: ['MAD', 'Madrid Barajas'], stn: 'Madrid Atocha', sights: ['Prado Museum entry', 'Retiro park bike tour'] },
  { en: 'Barcelona', country: 'Spain', cur: 'EUR', apt: ['BCN', 'Barcelona El Prat'], stn: 'Barcelona Sants', sights: ['Sagrada Familia tower tickets', 'Gothic Quarter walking tour'] },
  { en: 'Seville', country: 'Spain', cur: 'EUR', local: { es: 'Sevilla', de: 'Sevilla', it: 'Siviglia', fr: 'Séville', nl: 'Sevilla' }, apt: ['SVQ', 'Seville'], stn: 'Sevilla Santa Justa', sights: ['Flamenco evening show', 'Cathedral rooftop visit'] },
  { en: 'Valencia', country: 'Spain', cur: 'EUR', apt: ['VLC', 'Valencia'], stn: 'Valencia Joaquin Sorolla', sights: ['Albufera boat trip', 'City of Arts guided visit'] },
  { en: 'Rome', country: 'Italy', cur: 'EUR', local: { nl: 'Rome', de: 'Rom', fr: 'Rome', es: 'Roma', it: 'Roma' }, apt: ['FCO', 'Rome Fiumicino'], stn: 'Roma Termini', sights: ['Colosseum underground tour', 'Vatican Museums entry'] },
  { en: 'Milan', country: 'Italy', cur: 'EUR', local: { de: 'Mailand', fr: 'Milan', es: 'Milán', it: 'Milano' }, apt: ['MXP', 'Milan Malpensa'], stn: 'Milano Centrale', sights: ['Duomo rooftop visit', 'Last Supper guided visit'] },
  { en: 'Florence', country: 'Italy', cur: 'EUR', local: { nl: 'Florence', de: 'Florenz', fr: 'Florence', es: 'Florencia', it: 'Firenze' }, apt: ['FLR', 'Florence'], stn: 'Firenze Santa Maria Novella', sights: ['Uffizi skip-the-line entry', 'Tuscan wine afternoon'] },
  { en: 'Venice', country: 'Italy', cur: 'EUR', local: { nl: 'Venetië', de: 'Venedig', fr: 'Venise', es: 'Venecia', it: 'Venezia' }, apt: ['VCE', 'Venice Marco Polo'], stn: 'Venezia Santa Lucia', sights: ['Glass blowing demonstration', 'Lagoon islands boat tour'] },
  { en: 'Paris', country: 'France', cur: 'EUR', apt: ['CDG', 'Paris Charles de Gaulle'], stn: 'Paris Gare de Lyon', sights: ['Louvre timed entry', 'Seine evening cruise'] },
  { en: 'Lyon', country: 'France', cur: 'EUR', apt: ['LYS', 'Lyon Saint-Exupery'], stn: 'Lyon Part-Dieu', sights: ['Traboules guided walk', 'Bouchon cooking class'] },
  { en: 'Nice', country: 'France', cur: 'EUR', local: { nl: 'Nice', de: 'Nizza', it: 'Nizza' }, apt: ['NCE', 'Nice Cote d\'Azur'], stn: 'Nice Ville', sights: ['Old town food tour', 'Eze village half-day trip'] },
  { en: 'Amsterdam', country: 'Netherlands', cur: 'EUR', apt: ['AMS', 'Amsterdam Schiphol'], stn: 'Amsterdam Centraal', sights: ['Rijksmuseum timed entry', 'Canal cruise with drinks'] },
  { en: 'Brussels', country: 'Belgium', cur: 'EUR', local: { nl: 'Brussel', de: 'Brüssel', fr: 'Bruxelles', es: 'Bruselas', it: 'Bruxelles' }, apt: ['BRU', 'Brussels'], stn: 'Brussel-Zuid', sights: ['Chocolate workshop', 'Comic strip route'] },
  { en: 'Vienna', country: 'Austria', cur: 'EUR', local: { nl: 'Wenen', de: 'Wien', fr: 'Vienne', es: 'Viena', it: 'Vienna' }, apt: ['VIE', 'Vienna'], stn: 'Wien Hauptbahnhof', sights: ['Schoenbrunn palace tour', 'State Opera standing tickets'] },
  { en: 'Berlin', country: 'Germany', cur: 'EUR', apt: ['BER', 'Berlin Brandenburg'], stn: 'Berlin Hauptbahnhof', sights: ['Reichstag dome visit', 'East Side Gallery walk'] },
  { en: 'Munich', country: 'Germany', cur: 'EUR', local: { nl: 'München', de: 'München', fr: 'Munich', es: 'Múnich', it: 'Monaco di Baviera' }, apt: ['MUC', 'Munich'], stn: 'München Hauptbahnhof', sights: ['Brewery tour with tasting', 'Nymphenburg palace entry'] },
  { en: 'Zurich', country: 'Switzerland', cur: 'CHF', local: { nl: 'Zürich', de: 'Zürich', fr: 'Zurich', es: 'Zúrich', it: 'Zurigo' }, apt: ['ZRH', 'Zurich'], stn: 'Zürich HB', sights: ['Lake Zurich boat trip', 'Old town chocolate walk'] },
  { en: 'Geneva', country: 'Switzerland', cur: 'CHF', local: { nl: 'Genève', de: 'Genf', fr: 'Genève', es: 'Ginebra', it: 'Ginevra' }, apt: ['GVA', 'Geneva'], stn: 'Genève Cornavin', sights: ['Lake Geneva cruise', 'UN guided visit'] },
  { en: 'Prague', country: 'Czechia', cur: 'CZK', local: { nl: 'Praag', de: 'Prag', fr: 'Prague', es: 'Praga', it: 'Praga' }, apt: ['PRG', 'Prague'], stn: 'Praha hlavni nadrazi', sights: ['Castle district tour', 'Vltava evening cruise'] },
  { en: 'Budapest', country: 'Hungary', cur: 'HUF', apt: ['BUD', 'Budapest'], stn: 'Budapest-Keleti', sights: ['Thermal bath entry', 'Parliament guided visit'] },
  { en: 'Krakow', country: 'Poland', cur: 'PLN', local: { nl: 'Krakau', de: 'Krakau', fr: 'Cracovie', es: 'Cracovia', it: 'Cracovia' }, apt: ['KRK', 'Krakow'], stn: 'Krakow Glowny', sights: ['Salt mine guided tour', 'Old Town food walk'] },
  { en: 'Stockholm', country: 'Sweden', cur: 'SEK', local: { de: 'Stockholm', fr: 'Stockholm', es: 'Estocolmo', it: 'Stoccolma' }, apt: ['ARN', 'Stockholm Arlanda'], stn: 'Stockholm Central', sights: ['Vasa Museum entry', 'Archipelago boat tour'] },
  { en: 'Oslo', country: 'Norway', cur: 'NOK', apt: ['OSL', 'Oslo'], stn: 'Oslo S', sights: ['Fjord sightseeing cruise', 'Viking ships museum entry'] },
  { en: 'Copenhagen', country: 'Denmark', cur: 'DKK', local: { nl: 'Kopenhagen', de: 'Kopenhagen', fr: 'Copenhague', es: 'Copenhague', it: 'Copenaghen' }, apt: ['CPH', 'Copenhagen'], stn: 'Koebenhavn H', sights: ['Canal tour', 'Street food market walk'] },
  { en: 'Edinburgh', country: 'United Kingdom', cur: 'GBP', local: { nl: 'Edinburgh', de: 'Edinburgh', fr: 'Édimbourg', es: 'Edimburgo', it: 'Edimburgo' }, apt: ['EDI', 'Edinburgh'], stn: 'Edinburgh Waverley', sights: ['Castle skip-the-line entry', 'Whisky tasting evening'] },
  { en: 'London', country: 'United Kingdom', cur: 'GBP', local: { nl: 'Londen', de: 'London', fr: 'Londres', es: 'Londres', it: 'Londra' }, apt: ['LGW', 'London Gatwick'], stn: 'London St Pancras', sights: ['Tower of London entry', 'Thames evening cruise'] },
];

/** The cities each language's documents prefer (a Dutch mail about Amsterdam), 70 percent of the time. */
export const HOME = {
  nl: ['Amsterdam', 'Brussels'],
  de: ['Berlin', 'Munich', 'Vienna', 'Zurich'],
  fr: ['Paris', 'Lyon', 'Nice', 'Geneva', 'Brussels'],
  es: ['Madrid', 'Barcelona', 'Seville', 'Valencia'],
  it: ['Rome', 'Milan', 'Florence', 'Venice'],
  en: [],
};

const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '');
export const domainOf = (brand) => `${slug(brand)}.example`;

/** Fictional companies. airlines carry a two-letter flight prefix. */
export const AIRLINES = [['Skylark Air', 'SL'], ['Cumulus Jet', 'CJ'], ['Meridian Wings', 'MW'], ['Fjordair', 'FJ'], ['Solana Airways', 'SA'], ['Borealis Air', 'BX'], ['Kestrel Express', 'KE'], ['Marlin Air', 'MR'], ['Zephyr Lines', 'ZL'], ['Aurora Connect', 'AC']];
export const HOTELS = ['Lindenhof', 'Casa Aurora', 'Bellavista', 'Sunhill', 'Maison Verte', 'Grand Plaza Mira', 'Corona del Sol', 'Villa Serena', 'Atlas', 'Pension Edelweiss', 'Residenz Mondschein', 'Palais Rose', 'Hotel Cinque Torri', 'Albergo Gelsomino', 'Posada del Olivo'];
export const APARTMENTS = ['Loft Meridian', 'Casa Limone', 'Maison Bleue', 'Studio Kastanje', 'Residenz Birke', 'Appartamento Girasole', 'Piso Naranja'];
export const HOSTELS = ['Backpackers Nest', 'Wanderer Hostel', 'Bunk and Brew', 'The Sleepy Fox', 'Hostal Mochila'];
export const BNBS = ['Rose Garden B&B', 'Casa Margherita B&B', 'Chambres du Moulin', 'Pension Alpenblick', 'B&B De Lindeboom'];
export const RAILS = ['Nordlicht Bahn', 'RailAzur', 'Trenvia', 'Ferroviaria Aurea', 'Spoorlijn Express', 'Alpina Rail', 'Costa Trains', 'Stellarail'];
export const BUSES = ['GreenLine Coaches', 'Autocar Soleil', 'Ruta Verde Coaches', 'Pullman Verde', 'Stadtbus Fernlinie', 'Ruta Azul'];
export const FERRIES = ['Mare Nostrum Lines', 'Baltic Crossing', 'Isla Ferries', 'Nordsee Faehre', 'Aegean Blue Ferries', 'Strait Link'];
export const CARS = ['Roadrunner Rentals', 'Driva Autohire', 'Voiture Facile Location', 'Alquila Coche Sur', 'Noleggio Strada', 'Autovermietung Nord'];
export const SENDERS = ['Stayfinder Europe', 'Bookly Travel', 'Triply', 'Viaggio Direct', 'Reisewerk'];

