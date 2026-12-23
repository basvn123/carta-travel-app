/**
 * circleMock.js, the kringen fixture of the ?friendsmock seam (G16,
 * decision 0017). Display only, behind E2E_SEAMS like the rest of the seam.
 *
 * Unif: five members (you own it; Léa asked, no answer yet), four proposals,
 * availability in May 2027 and home airports BRU and EIN; Familie (comp v7,
 * K1 round 4): Ana owns it, you, Sam and mama are in (mama said maybe),
 * Lisbon, Split and Kotor proposed, only mama has voted, days in July 2027.
 * The fares are fixture fares, so a headless check prices the same every
 * run; the live app reads the swept flight files instead.
 *
 * ?friendsmock=circle opens on the same fixture; the kring screens are
 * reached with &tv=circle&tg=c-unif and &tgs=vote|dates|flights|pick.
 */
import { FRIENDS_MOCK, MOCK_ME } from '../friendsMock.js';

// ?friendsmock=circleinvite: Ana asked you into Familie and you have not answered.
const ASKED = FRIENDS_MOCK === 'circleinvite';
// Where's states (C11): circle-tie puts your For on Kotor, so Split and Kotor
// tie at 3; circle-new is a circle where nobody has voted yet.
const TIE = FRIENDS_MOCK === 'circle-tie';
const NOBODY = FRIENDS_MOCK === 'circle-new';
// ?friendsmock=circle080out (judge 2): 080 applied and a sixth member, Mia,
// asked and out (her answer is in circlePlans.js), so "out" on a face shows.
const OUT = FRIENDS_MOCK === 'circle080out';

const at = (d) => `2026-${d}T10:00:00Z`;

export function mockCircles() {
  const unif = {
    id: 'c-unif', name: 'Unif', ownerId: MOCK_ME, createdAt: at('10-01'), myStatus: 'joined',
    seats: [{ id: 'seat-sofie', name: 'Sofie', createdBy: MOCK_ME }], // 083: a named seat
    members: [
      { userId: MOCK_ME, status: 'joined', handle: 'bas_v', name: 'Bas', emoji: '', homeAirport: 'BRU' },
      { userId: 'u-sam', status: 'joined', handle: 'sam_m', name: 'Sam Martens', emoji: '', homeAirport: 'BRU' },
      { userId: 'u-jo', status: 'joined', handle: 'jo_p', name: 'Jo Peeters', emoji: '', homeAirport: 'EIN' },
      // Asked, no answer yet: no votes, days or airport of her own.
      { userId: 'u-lea', status: 'invited', handle: 'lea_d', name: 'Léa Dubois', emoji: '', homeAirport: null },
      { userId: 'u-ana', status: 'joined', handle: 'ana_r', name: 'Ana Rocha', emoji: '', homeAirport: 'BRU' },
      ...(OUT ? [{ userId: 'u-mia', status: 'invited', handle: 'mia_k', name: 'Mia Kovač', emoji: '', homeAirport: null }] : []),
    ],
    proposals: [
      { id: 'p-spu', destId: 'SPU', createdBy: 'u-sam', created_at: at('10-02') },
      { id: 'p-kot', destId: 'gem:kotor', createdBy: 'u-jo', created_at: at('10-03') },
      { id: 'p-svq', destId: 'SVQ', createdBy: 'u-lea', created_at: at('10-04') },
      { id: 'p-nap', destId: 'NAP', createdBy: 'u-ana', created_at: at('10-05') },
    ],
    votes: NOBODY ? [] : [
      ...(TIE ? [{ proposal_id: 'p-kot', user_id: MOCK_ME, value: 1 }] : []),
      { proposal_id: 'p-spu', user_id: 'u-sam', value: 1 },
      { proposal_id: 'p-spu', user_id: 'u-jo', value: 1 },
      { proposal_id: 'p-spu', user_id: 'u-ana', value: 1 },
      { proposal_id: 'p-kot', user_id: 'u-jo', value: 1 },
      { proposal_id: 'p-kot', user_id: 'u-ana', value: 1 },
      { proposal_id: 'p-svq', user_id: 'u-sam', value: 1 },
      { proposal_id: 'p-nap', user_id: 'u-ana', value: 1 },
      { proposal_id: 'p-nap', user_id: 'u-jo', value: -1 },
      { proposal_id: 'p-nap', user_id: 'u-sam', value: -1 },
    ],
    availability: [
      { id: 'a1', user_id: MOCK_ME, start_date: '2027-05-08', end_date: '2027-05-18' },
      { id: 'a2', user_id: 'u-sam', start_date: '2027-05-10', end_date: '2027-05-16' },
      { id: 'a3', user_id: 'u-jo', start_date: '2027-05-12', end_date: '2027-05-22' },
      { id: 'a5', user_id: 'u-ana', start_date: '2027-05-11', end_date: '2027-05-20' },
    ],
    // Return fares a person, by proposal and home airport; null is no swept
    // fare (the dashed "No price yet" cell).
    mockFares: {
      'p-spu': { BRU: 96, EIN: 142, CRL: 118 },
      'p-svq': { BRU: 128, EIN: 109, CRL: 99 },
      'p-kot': { BRU: null, EIN: 171, CRL: null },
      'p-nap': { BRU: 88, EIN: 120, CRL: 75 },
    },
    // The way out's length in minutes, by proposal and airport, where the
    // fixture flight has one (the live app reads it off the swept leg).
    mockMinutes: {
      'p-spu': { BRU: 130, EIN: 135 },
      'p-svq': { BRU: 160 },
      'p-nap': { BRU: 125, EIN: 140 },
    },
  };
  const family = {
    id: 'c-family', name: 'Familie', ownerId: 'u-ana', createdAt: at('09-01'), myStatus: ASKED ? 'invited' : 'joined',
    members: [
      { userId: MOCK_ME, status: ASKED ? 'invited' : 'joined', handle: 'bas_v', name: 'Bas', emoji: '', homeAirport: ASKED ? null : 'BRU' },
      { userId: 'u-sam', status: 'joined', handle: 'sam_m', name: 'Sam Martens', emoji: '', homeAirport: 'BRU' },
      { userId: 'u-ana', status: 'joined', handle: 'ana_r', name: 'Ana Rocha', emoji: '', homeAirport: 'BRU' },
      { userId: 'u-mama', status: 'joined', handle: 'mama', name: 'mama', emoji: '', homeAirport: 'BRU' },
    ],
    proposals: [
      { id: 'p-lis', destId: 'LIS', createdBy: 'u-sam', created_at: at('09-02') },
      { id: 'p-fspu', destId: 'SPU', createdBy: 'u-ana', created_at: at('09-03') },
      { id: 'p-fkot', destId: 'gem:kotor', createdBy: 'u-mama', created_at: at('09-04') },
    ],
    // Only mama has voted (comp v7 Waar's Stand); Klaar names the rest.
    votes: [
      { proposal_id: 'p-lis', user_id: 'u-mama', value: 1 },
      { proposal_id: 'p-fspu', user_id: 'u-mama', value: 1 },
      { proposal_id: 'p-fkot', user_id: 'u-mama', value: -1 },
    ],
    availability: ASKED ? [] : [
      { id: 'f1', user_id: MOCK_ME, start_date: '2027-07-02', end_date: '2027-07-09' },
      { id: 'f2', user_id: MOCK_ME, start_date: '2027-07-23', end_date: '2027-07-26' },
      { id: 'f3', user_id: 'u-sam', start_date: '2027-07-01', end_date: '2027-07-08' },
      { id: 'f4', user_id: 'u-sam', start_date: '2027-07-14', end_date: '2027-07-20' },
      { id: 'f5', user_id: 'u-ana', start_date: '2027-07-03', end_date: '2027-07-12' },
      { id: 'f6', user_id: 'u-ana', start_date: '2027-07-20', end_date: '2027-07-24' },
    ],
    mockFares: { 'p-lis': { BRU: 96 }, 'p-fspu': { BRU: 112 }, 'p-fkot': { BRU: null } },
    mockMinutes: { 'p-lis': { BRU: 165 }, 'p-fspu': { BRU: 130 } },
  };
  // K1 round 4, lane H, the group page's states (comp v7):
  // ?friendsmock=hubnew  Unif is new (you and Jo, no photo, no place, no
  //                      dates) and Zeilweek has people but no place: the
  //                      paper horizon on the page and in Groepen;
  // ?friendsmock=hubvoted every joined member voted on every Unif place:
  //                      Klaar opens and the dock says "Maak de reis".
  // A place leading is the default fixture (Familie: Lisbon).
  if (FRIENDS_MOCK === 'hubnew') {
    const fresh = {
      ...unif, seats: [], members: unif.members.filter((m) => m.userId === MOCK_ME || m.userId === 'u-jo'),
      proposals: [], votes: [], availability: [], mockFares: {}, mockMinutes: {},
    };
    const sail = {
      id: 'c-sail', name: 'Zeilweek', ownerId: MOCK_ME, createdAt: at('11-20'), myStatus: 'joined',
      members: unif.members.filter((m) => [MOCK_ME, 'u-sam', 'u-ana'].includes(m.userId)),
      proposals: [], votes: [], availability: [], mockFares: {},
    };
    return [fresh, family, sail];
  }
  if (FRIENDS_MOCK === 'hubvoted') {
    const ids = unif.members.filter((m) => m.status === 'joined').map((m) => m.userId);
    const votes = ids.flatMap((u) => unif.proposals.map((p) => ({ proposal_id: p.id, user_id: u, value: p.id === 'p-spu' ? 1 : -1 })));
    return [{ ...unif, votes }, family];
  }
  return [unif, family];
}
