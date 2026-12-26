/*
 * The wishes the note "Viantra can't search for X yet" may name (ROADMAP E1,
 * E7; docs/logic/ask.md ASK-049). Which word of a line is the wish and which
 * is only told with it ("I drive lorries all year") no small reader knows: 18
 * of 100 named the wrong one. So only what is hardly ever said beside the
 * point is named; for the rest one plain sentence says that a part of the
 * question was not used.
 *
 *   isWish(word) -> true for a word on the list, folded as guidedSearch.js words() does
 *
 * By their first letters, so that "boekbinden" and "boekbindcursus" are one.
 * Six languages in every row. Pure: no React, no fetch.
 */
const ROWS = [
  // To learn or make with the hands
  'bookbind boekbind buchbind reliure encuadern legatori rilegatur',
  'pottery ceramic keramie toepfer topfer poterie ceramiq ceramica alfarer pottenbak raku',
  'glassblow glasbla souffl vidrio vetrai vetrat stainedglass vitrail vitrales glasraam glasramen',
  'blacksmith smeden smederij schmiede forgeron ferronn herrer fabbro',
  'weaving weven weberei tissage tejeduri tessitur loom weefgetouw webstuhl',
  'lacemak kantklos kloppel dentell encaje bolillos merletto tombolo',
  'knit breien breiwol strick tricot tejer maglia crochet hakel ganchill uncinetto quilt patchwork embroider borduur stickerei broderi bordad ricam',
  'woodcarv woodturn houtsnij houtbewerk holzschnitz drechsel ebenist marquet intaglio falegnam ebanist',
  'lutheri luthier liuter violinmak vioolbouw geigenbau instrumentenbau',
  'calligraph kalligra calligraf caligraf letterpress origami ikebana bonsai macrame basketweav mandenvlecht korbflecht vannerie cesteri',
  'beekeep imker apicult apicolt bijenhoud bienenzucht',
  'thatch rietdek reetdach drystone trockenmauer stapelmuur pierreseche',
  // Animals to see
  'falcon valkeri valkenier falkner fauconn cetrer',
  'puffin papegaaiduik papageitauch macareux frailecill pulcinell',
  'whalewatch whale walvis walbeob baleine ballena balene orca dolphin dolfijn delfin dauphin zeehond seehund phoque foca foche',
  'huskies husky husqui slittino sledd chiensdetraineau sleehond schlittenhund mushing',
  'birdwatch vogelkijk vogelspot vogelbeob ornitho avistamiento birding fledermaus vleermu chauve murcielag pipistrell firefl vuurvlieg gluhwurm luciole luciern lucciol',
  // To do
  'geocach letterbox orienteer orientier planespot trainspot',
  'skydiv parachut fallschirm paracaid paracadut paraglid parapent parapend gleitschirm bungee zipline tyrolienn tirolin tokkel',
  'hotairball luchtballon heissluft montgolf mongolf aerostat',
  'windsurf kitesurf kitebo wingfoil wakeboard snorkel schnorchel snorkeling plongee scuba duiken buceo bucear tauchkurs tauchschul',
  'canyoning canyoneer barranquis coasteer spelunk caving speleolog hohlenforsch rafting packraft',
  'bouldern bouldering klimhal kletterhall viaferrata klettersteig',
  'bobsle bobbaan rodelbahn rodeln langlauf crosscountry skijor schaatsen eislauf patinoire patinag pattinagg biathlon',
  'hurling shinty camogie petanque jeudeboules bocce korfbal fierljep wadlop wattwander padel pickleball paintball lasertag karting gokart velodrom motocross speedway',
  'icerink ijsbaan eisbahn bowling escaperoom minigolf trampolin',
  'horserid paardrij reiten reiterhof equitation cheval cabalgat equitaz',
  'chess schach schaak echecs ajedrez scacchi scrabble bridgeclub tabletop warhammer cosplay larp pinball flipperkast flipperautomat',
  'reenact ridderto ritterturnier jousting joute justa giostra',
  'swingdanc lindyhop tango salsa flamenco fado klezmer karaoke choir chorale chorfest koorfest bagpip doedelzak dudelsack cornemus gaita cornamus alphorn harmonium accord akkord fisarmon carillon beiaard glockenspiel',
  'oldtimer vintagecar traktor tractor steamtrain stoomtrein dampflok locomotiv vapeur',
  'treasurehunt metaldetect fossil fosil goldpan goudzoek goldwasch orpaill',
  'rolschaats rollerskat rollschuh rollerdisco discgolf eisstock quidditch cricket rugby freerun blokart landsail schwingfest judokamp yogaweek yogaretreat',
  'bloemencorso almabtrieb ostermarkt lichtjesparad seifenkist perchten infiorata boogschiet bogenschies archery trapeze maisdoolhof maislabyrinth hundeausstell sheepdog',
  'typewriter schrijfmachine schreibmaschine schallplatt platenwinkel vinylshop stripwinkel comicladen fumett philatel briefmark postzegel francobolli foodtruck',
  // To eat and drink, and what somebody must not
  'vegan veganis glutenfre glutenvrij glutenfrei sansgluten celiac coeliac zoliak celiaq kosher koscher koosjer cacher halal lactose laktose fodmap ketogen cetogen keto zoutarm salzarm fructose',
  'kimchi ramen sushi pierogi bouillabaisse flammkuchen raclette fondue cassoulet escargot haggis truffl truffel trufa tartuf caviar oyster oester auster huitre ostra ostrich lobster kreeft hummer homard bogavant mussel mosselen muscheln moules mejillon cozze',
  'microbrew craftbeer lambic geuze absinth whisky distiller stokerij brennerei destiler fromager kaasmaker kasere queseri caseific',
  // To sleep in
  'treehouse boomhut baumhaus cabaneperch houseboat woonboot hausboot peniche yurt joert jurte yourte glamping icehotel ijshotel eishotel heuhotel kapselhotel naturist naaktcamp fkk nudist houseswap huizenruil haustausch agriturism',
  // Services on the way
  'laundromat laundr wasserette wassalon waschsalon laverie lavander lavadora luggagestor bagageopslag gepackaufbewahr consigne consigna',
  'dialys dialis nierdial wheelchair rolstoel rollstuhl fauteuil hearingaid hoorapparaat horgerat audifono stroller pushchair kinderwagen poussette buggy passeggin carritos',
  'chargingpoint chargingstation laadpaal laadpunt ladesaul ladestation enchufable colonnin',
  'barber kapper friseur coiffeur peluqu parrucch barbier hondenoppas dogsit hundesitter babysit babyoppas garderie nanny',
  'parkinggarage parkhaus parkeergarage aparcamient parcheggi',
  'coworking teletrabaj bootsfuhrersch vaarbewijs',
];
const LONG = new Set();
const WHOLE = new Set();
for (const w of ROWS.join(' ').split(' ')) (w.length < 5 ? WHOLE : LONG).add(w);
const SHORTEST = 5;

export function isWish(word) {
  if (WHOLE.has(word)) return true;
  for (let n = SHORTEST; n <= word.length; n++) if (LONG.has(word.slice(0, n))) return true;
  return false;
}
