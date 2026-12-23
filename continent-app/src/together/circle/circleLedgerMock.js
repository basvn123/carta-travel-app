/**
 * circleLedgerMock.js, a kring's ledgers under ?friendsmock (K1 Friends
 * round 3, lane 3; circleLedger.js). Display only, behind E2E_SEAMS like the
 * rest of the seam: the rows go into the same in-memory group ledgers the
 * trip page's Kosten reads (groupMemory.js seamGroupApi), once a page visit.
 *
 * Familie (Ana, you, Sam): Lissabon now, on its fourth day (Sam 612 for the
 * apartment, you 388,40 for the flights), Gent in May (you 188 for the
 * train) and Zonder reis (Ana 96,20 for a dinner for mum). Every cost is
 * shared by the three. Unif: no ledger yet, so its page shows the empty
 * state and the first cost makes its purse.
 */
import { seamGroupApi } from '../../costs/backends/groupMemory.js';
import { MOCK_ME } from '../friendsMock.js';

function dayIso(n) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const FAMILY = ['u-ana', MOCK_ME, 'u-sam'];
const cost = (id, paidBy, cents, description, category, spentOn) => ({
  id, paidBy, amountCents: cents, description, splitAmong: FAMILY, createdBy: paidBy, createdAt: `${spentOn}T10:00:00Z`,
  shares: null, currency: 'EUR', amountOrig: null, rate: null, category, clientId: `mock:${id}`, spentOn, about: null, updatedAt: null,
});

function seeded() {
  const lisStart = dayIso(-3);
  return {
    'c-family': [
      {
        groupId: 'g-fam-lis', planId: 'mp-fam-lis', title: '', purse: false, place: 'LIS', city: 'Lisbon', start: lisStart, end: dayIso(3), photo: null,
        expenses: [
          cost('e-fam-flat', 'u-sam', 61200, 'Appartement Alfama', 'other', lisStart),
          cost('e-fam-fly', MOCK_ME, 38840, 'Vluchten naar Lissabon', 'transport', lisStart),
        ],
      },
      {
        groupId: 'g-fam-gent', planId: 'mp-fam-gent', title: '', purse: false, place: 'gem:ghent', city: 'Ghent', start: '2027-05-14', end: '2027-05-16', photo: null,
        expenses: [cost('e-fam-train', MOCK_ME, 18800, 'Treinkaartjes Gent', 'transport', dayIso(-12))],
      },
      {
        groupId: 'g-fam-purse', planId: null, title: '', purse: true, place: null, city: '', start: null, end: null, photo: null,
        expenses: [cost('e-fam-mum', 'u-ana', 9620, 'Etentje voor mama', 'food', dayIso(-6))],
      },
    ],
    'c-unif': [],
  };
}

let fixture = null;

/** The kring's ledgers, their rows put in the seam's memory the first time. */
export function mockLedgersOf(c) {
  if (!fixture) {
    fixture = seeded();
    for (const list of Object.values(fixture)) {
      for (const m of list) {
        const api = seamGroupApi(m.groupId);
        if (!api.db.expenses.length) api.db.expenses.push(...m.expenses);
      }
    }
  }
  return (fixture[c?.id] || []).map(({ expenses, ...m }) => m); // eslint-disable-line no-unused-vars -- the rows live in the seam
}

/** A purse made on the first cost without a trip. */
export function mockPurseOf(c) {
  const m = { groupId: `g-${c?.id || 'k'}-purse`, planId: null, title: '', purse: true, place: null, city: '', start: null, end: null, photo: null };
  if (fixture) fixture[c?.id] = [...(fixture[c?.id] || []), { ...m, expenses: [] }];
  return m;
}
