/**
 * friendsMock.js, the ?friendsmock dev seam (T928 to T932).
 *
 * Same precedent as ?savedmock, ?coplanmock and ?guidesmock: fixtures stand
 * in for the friend RPCs and the group trip tables so every state of the
 * Together page renders without an account, before migrations 055 and 056
 * are applied, and in headless checks. Trip labels are left empty, so a trip
 * is named from its places in the reader's language (G16). Display only: never on unless typed,
 * and never in a production build (E2E_SEAMS).
 *
 * What it holds: a friend request (Lea), a co-plan invite and a group invite,
 * three friends with shown trips (Sam, Jo, Ana) and one who shares none (Mira,
 * round 5: her page shows the empty trips state), an overlap (Sam in Lisbon on
 * the days of your own Lisbon stay), a group trip with votes and a band, and
 * Sam's shares (countries, saves and a tip for friends; never a cost), Jo
 * asking to join your Lisbon and Porto trip and your own request to join
 * Jo's Ghent and Bruges trip ("Requested"; Sam's trips still offer "Ask to
 * join", T939), and Summer 2027's shared costs with Sam's payment link
 * (Settle up, T940). ?friendsmock=settled is the same with every transfer
 * marked as paid; ?friendsmock=owed adds train tickets you paid, so the
 * others owe you and "Add your payment link" shows.
 * ?friendsmock=empty is an account with nobody yet; ?friendsmock=one has
 * one friend and nothing else.
 */
import { E2E_SEAMS } from '../lib/e2eSeams.js';

export const FRIENDS_MOCK = E2E_SEAMS && typeof window !== 'undefined'
  ? new URLSearchParams(window.location.search).get('friendsmock')
  : null;
export const IS_FRIENDS_MOCK = FRIENDS_MOCK !== null;

export const MOCK_ME = 'u-me';

function addDaysIso(n) {
  const d = new Date();
  d.setUTCHours(12, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function mockState() {
  // ?friendsmock=one: one friend who shows nothing, and nothing else yet.
  const one = FRIENDS_MOCK === 'one';
  const empty = FRIENDS_MOCK === 'empty' || one;
  const d = addDaysIso;
  const links = one
    ? [{ id: 'l-sam', kind: 'friend', userId: 'u-sam', handle: 'sam_m', displayName: 'Sam Martens', avatarEmoji: '', createdAt: d(-3) }]
    : empty ? [] : [
    { id: 'l-lea', kind: 'incoming', userId: 'u-lea', handle: 'lea_d', displayName: 'Léa Dubois', avatarEmoji: '', createdAt: d(-1) },
    { id: 'l-sam', kind: 'friend', userId: 'u-sam', handle: 'sam_m', displayName: 'Sam Martens', avatarEmoji: '', createdAt: d(-90) },
    { id: 'l-jo', kind: 'friend', userId: 'u-jo', handle: 'jo_p', displayName: 'Jo Peeters', avatarEmoji: '', createdAt: d(-60) },
    { id: 'l-ana', kind: 'friend', userId: 'u-ana', handle: 'ana_r', displayName: 'Ana Rocha', avatarEmoji: '', createdAt: d(-30) },
    // K1 round 5, lane P: a friend who shares no trips (comp v13 A3), only saves you both have.
    { id: 'l-mira', kind: 'friend', userId: 'u-mira', handle: 'mira_j', displayName: 'Mira Jansen', avatarEmoji: '', createdAt: d(-14) },
  ];
  const friendTrips = empty ? [] : [
    { ownerId: 'u-sam', ownerHandle: 'sam_m', ownerName: 'Sam Martens', ownerEmoji: '', tripPlanId: 'ft-sam-lis', label: '', startDate: d(22), endDate: d(25), cities: ['Lisbon'], countries: ['Portugal'], destinationIds: ['LIS'], updatedAt: d(-2) },
    { ownerId: 'u-sam', ownerHandle: 'sam_m', ownerName: 'Sam Martens', ownerEmoji: '', tripPlanId: 'ft-sam-hr', label: '', startDate: d(180), endDate: d(187), cities: ['Split', 'Dubrovnik'], countries: ['Croatia'], destinationIds: ['SPU', 'DBV'], updatedAt: d(-5) },
    { ownerId: 'u-sam', ownerHandle: 'sam_m', ownerName: 'Sam Martens', ownerEmoji: '', tripPlanId: 'ft-sam-opo', label: '', startDate: d(-410), endDate: d(-404), cities: ['Porto'], countries: ['Portugal'], destinationIds: ['OPO'], updatedAt: d(-400) },
    { ownerId: 'u-jo', ownerHandle: 'jo_p', ownerName: 'Jo Peeters', ownerEmoji: '', tripPlanId: 'ft-jo-be', label: '', startDate: d(300), endDate: d(306), cities: ['Ghent', 'Bruges'], countries: ['Belgium'], destinationIds: ['gem:ghent', 'gem:bruges'], updatedAt: d(-9) },
    { ownerId: 'u-ana', ownerHandle: 'ana_r', ownerName: 'Ana Rocha', ownerEmoji: '', tripPlanId: 'ft-ana-at', label: '', startDate: d(250), endDate: d(256), cities: ['Innsbruck'], countries: ['Austria'], destinationIds: ['INN'], updatedAt: d(-20) },
  ];
  const shares = empty ? new Map() : new Map([
    ['u-sam', {
      showCountries: true, showSaves: true, showTips: true, showMeet: true,
      countries: ['Belgium', 'Netherlands', 'France', 'Portugal', 'Spain', 'Italy', 'Greece', 'Croatia', 'Denmark', 'Sweden'],
      saves: ['dest:OPO', 'dest:LJU', 'dest:BCN'],
      trips: new Map([
        ['ft-sam-opo', { stops: [], tip: 'Sit on the right side of the train out of Porto.' }],
        ['ft-sam-hr', { stops: [
          { destination_id: 'SPU', city: 'Split', arrive_date: d(180), depart_date: d(184) },
          { destination_id: 'DBV', city: 'Dubrovnik', arrive_date: d(184), depart_date: d(187) },
        ], tip: null }],
      ]),
    }],
    ['u-jo', {
      showCountries: true, showSaves: true, showTips: true, showMeet: true,
      countries: ['Belgium', 'Netherlands', 'Germany'], saves: ['dest:OPO'], trips: new Map(),
    }],
    ['u-ana', {
      showCountries: false, showSaves: false, showTips: true, showMeet: true,
      countries: [], saves: [], trips: new Map(),
    }],
    ['u-mira', {
      showCountries: true, showSaves: true, showTips: true, showMeet: true,
      countries: ['Austria', 'Portugal'], saves: ['dest:LJU', 'dest:OPO'], trips: new Map(),
    }],
  ]);
  // Your own trip plans: a Lisbon then Porto trip that meets Sam in Lisbon.
  const myPlans = [
    { id: 'mp1', label: null, user_id: MOCK_ME, cities: ['Lisbon', 'Porto'], countries: ['Portugal'], start_date: d(21), end_date: d(27), destination_ids: ['LIS', 'OPO'],
      stops: [
        { destination_id: 'LIS', city: 'Lisbon', country: 'Portugal', arrive_date: d(21), depart_date: d(24) },
        { destination_id: 'OPO', city: 'Porto', country: 'Portugal', arrive_date: d(24), depart_date: d(27) },
      ] },
    { id: 'mp-past', label: 'Slovenian lakes', user_id: MOCK_ME, cities: ['Ljubljana'], countries: ['Slovenia'], start_date: d(-200), end_date: d(-195), destination_ids: ['LJU'],
      stops: [{ destination_id: 'LJU', city: 'Ljubljana', country: 'Slovenia', arrive_date: d(-200), depart_date: d(-195) }] },
  ];
  const invites = empty ? [] : [{
    tripPlanId: 'ft-jo-wk', label: 'Gent', ownerHandle: 'jo_p', ownerName: 'Jo Peeters',
    cities: ['Ghent'], countries: ['Belgium'], status: 'pending', createdAt: d(-1),
  }];
  const groups = empty ? [] : [
    {
      id: 'g-summer', title: 'Zuid 2027', ownerId: MOCK_ME, bookedPlanId: null, myStatus: 'joined',
      seats: [{ id: 'seat-tom', name: 'Tom', createdBy: MOCK_ME }], // 083: a named seat
      members: [
        { userId: MOCK_ME, status: 'joined', handle: 'bas_v', name: 'Bas', emoji: '' },
        { userId: 'u-sam', status: 'joined', handle: 'sam_m', name: 'Sam Martens', emoji: '' },
        { userId: 'u-jo', status: 'joined', handle: 'jo_p', name: 'Jo Peeters', emoji: '' },
      ],
      options: [
        { id: 'o-w1', kind: 'when', start: d(210), end: d(217) },
        { id: 'o-w2', kind: 'when', start: d(224), end: d(231) },
        { id: 'o-w3', kind: 'when', start: d(245), end: d(252) },
        { id: 'o-p1', kind: 'where', destId: 'SPU' },
        { id: 'o-p2', kind: 'where', destId: 'LJU' },
        { id: 'o-p3', kind: 'where', destId: 'FAO' },
      ],
      votes: [
        { kind: 'when', userId: 'u-sam', optionId: 'o-w1' },
        { kind: 'when', userId: 'u-jo', optionId: 'o-w2' },
        { kind: 'where', userId: 'u-sam', optionId: 'o-p1' },
        { kind: 'where', userId: 'u-jo', optionId: 'o-p2' },
      ],
      myBudget: 1100,
      // What group_trip_band() would answer for trip maximums of 1100, 705
      // and 1400 a person (T938).
      band: { top: 700, set: 3, members: 3, ready: true },
    },
    {
      id: 'g-autumn', title: 'GR 5', ownerId: 'u-ana', bookedPlanId: null, myStatus: 'invited',
      members: [
        { userId: 'u-ana', status: 'joined', handle: 'ana_r', name: 'Ana Rocha', emoji: '' },
        { userId: MOCK_ME, status: 'invited', handle: 'bas_v', name: 'Bas', emoji: '' },
      ],
      options: [], votes: [], myBudget: null, band: { top: null, set: 0, members: 1, ready: false },
    },
  ];
  return {
    me: { handle: 'bas_v', displayName: 'Bas', avatarEmoji: '' },
    links: FRIENDS_MOCK === 'many' ? [...links, ...manyFriends(d).links] : links,
    friendTrips: FRIENDS_MOCK === 'many' ? [...friendTrips, ...manyFriends(d).trips] : friendTrips,
    shares,
    myPlans,
    invites,
    groups,
    groupsMissing: false,
    joinToMe: empty ? [] : [
      // No label: the trip is named from its places in the reader's language.
    { id: 'jr-jo', tripPlanId: 'mp1', requesterId: 'u-jo', handle: 'jo_p', name: 'Jo Peeters', emoji: '', label: '', createdAt: d(-1) },
    ],
    joinMine: new Set(empty ? [] : ['ft-jo-be']),
    joinMissing: false,
    ledgers: empty ? {} : { 'g-summer': mockLedger(FRIENDS_MOCK) },
    payLink: '',
    payLinkMissing: false,
    visibility: { showCountries: true, showSaves: false, showTips: true, showMeet: true },
    visibilityMissing: false,
    // Your own record and shortlist as the seam has them (the real ones are
    // this browser's visited countries and the App's favorites).
    mockVisited: ['Belgium', 'Netherlands', 'France', 'Germany', 'Austria', 'Italy', 'Spain', 'Czechia'],
    mockSaves: ['dest:OPO', 'dest:LJU'],
    // Accepted co-planners on your own trips, for My trips' "Sam joins".
    // None with nobody yet (empty and one): a co-planner is a friend (judge v3-1 fix 1).
    coplannersByPlan: empty ? {} : { mp1: [{ userId: 'u-sam', name: 'Sam Martens', emoji: '' }] },
  };
}

/** ?friendsmock=many (G16 v3): the rich state plus 22 more friends, so the
 *  page holds 25; most show a trip, some to the same place on the same
 *  days (the timeline merges them), a few nothing. */
const MANY_NAMES = ['Mia Kovač', 'Tom Jansen', 'Ruud Bakker', 'Noor Visser', 'Daan Smit', 'Eva Mulder', 'Lars Berg', 'Iris de Wit',
  'Femke Bos', 'Bram Dekker', 'Sara Lind', 'Jonas Weber', 'Lotte Hendriks', 'Milan Novak', 'Zoë Martin', 'Pieter Claes',
  'Anouk Peters', 'Hugo Lambert', 'Elif Kaya', 'Marta Silva', 'Kai Fischer', 'Nina Rossi'];
const MANY_PLACES = [['LIS', 'Lisbon'], ['NAP', 'Naples'], ['SPU', 'Split'], ['INN', 'Innsbruck'], ['OPO', 'Porto'], ['LJU', 'Ljubljana']];
function manyFriends(d) {
  const links = [];
  const trips = [];
  MANY_NAMES.forEach((name, i) => {
    const id = `u-m${i}`;
    const handle = name.split(' ')[0].toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
    links.push({ id: `l-m${i}`, kind: 'friend', userId: id, handle, displayName: name, avatarEmoji: '', createdAt: d(-10 - i) });
    if (i % 5 === 4) return; // a few friends show nothing
    const [dest, city] = MANY_PLACES[i % MANY_PLACES.length];
    const start = 30 + (i % 9) * 12;
    trips.push({ ownerId: id, ownerHandle: handle, ownerName: name, ownerEmoji: '', tripPlanId: `ft-m${i}`, label: '',
      startDate: d(start), endDate: d(start + 4), cities: [city], countries: [], destinationIds: [dest], updatedAt: d(-3) });
  });
  return { links, trips };
}

/** Summer 2027's shared costs: Sam paid the flat's deposit, you the
 *  groceries, Jo a dinner for the two of you. Settled: both transfers
 *  marked as paid. Owed: you also paid the train tickets. */
function mockLedger(variant) {
  const settled = variant === 'settled';
  const at = new Date(Date.now() - 86400000).toISOString();
  return {
    missing: false,
    expenses: [
      { id: 'e-dinner', paidBy: 'u-jo', amountCents: 4500, description: 'Dinner', splitAmong: [MOCK_ME, 'u-jo'], createdBy: 'u-jo', createdAt: at },
      { id: 'e-food', paidBy: MOCK_ME, amountCents: 9000, description: 'Groceries', splitAmong: [MOCK_ME, 'u-sam', 'u-jo'], createdBy: MOCK_ME, createdAt: at },
      { id: 'e-flat', paidBy: 'u-sam', amountCents: 24000, description: 'Flat deposit', splitAmong: [MOCK_ME, 'u-sam', 'u-jo'], createdBy: 'u-sam', createdAt: at },
      ...(variant === 'owed' ? [{ id: 'e-train', paidBy: MOCK_ME, amountCents: 36000, description: 'Train tickets', splitAmong: [MOCK_ME, 'u-sam', 'u-jo'], createdBy: MOCK_ME, createdAt: at }] : []),
    ],
    settlements: settled ? [
      { id: 'st-jo', from: 'u-jo', to: 'u-sam', amountCents: 8750, createdBy: 'u-jo', createdAt: at },
      { id: 'st-me', from: MOCK_ME, to: 'u-sam', amountCents: 4250, createdBy: MOCK_ME, createdAt: at },
    ] : [],
    payLinks: new Map([['u-sam', 'https://tikkie.me/pay/sam-summer']]),
  };
}

/** A profile the seam's Find answers with. */
export function mockFind(handle) {
  if (handle === 'mia_k') return { userId: 'u-mia', handle: 'mia_k', displayName: 'Mia Kovač', avatarEmoji: '' };
  return null;
}
