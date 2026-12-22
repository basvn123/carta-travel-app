/**
 * accountMock.js, the ?accountmock dev seam (T933 to T936).
 *
 * Same precedent as ?friendsmock, ?savedmock and ?paymock: a fixture stands
 * in for the signed-in account so every state of the Account page renders
 * without a real account and in headless checks. Display only: never on
 * unless typed, and never in a production build (E2E_SEAMS).
 *
 *   ?accountmock        a signed-in traveller with a handle, a yearly plan
 *                       that renews, usage on both meters and the counts
 *   ?accountmock=trip   the same traveller on a Trip Pass (one-off, an end
 *                       date, no cancel)
 *   ?accountmock=free   the same traveller on Free
 *   ?accountmock=new    the first visit: no username, no trips, no friends
 *   ?accountmock=loading  the counts never come back
 *   ?accountmock=failed   the trips and the profile could not be read
 *   ?accountmock=google   signed in with Google only, no password
 *   ?accountmock=off      this build has no accounts
 *   ?accountmock=guest  signed out, with the sign-in card drawn even where
 *                       this build has no auth configured
 */
import { E2E_SEAMS } from '../../lib/e2eSeams.js';

export const ACCOUNT_MOCK = E2E_SEAMS && typeof window !== 'undefined'
  ? new URLSearchParams(window.location.search).get('accountmock')
  : null;
export const IS_ACCOUNT_MOCK = ACCOUNT_MOCK !== null;
export const ACCOUNT_MOCK_GUEST = ACCOUNT_MOCK === 'guest' || ACCOUNT_MOCK === 'off';

function inDays(n) {
  const d = new Date();
  d.setUTCHours(12, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString();
}

export const MOCK_USER = Object.freeze({
  id: 'u-me',
  email: 'lena@example.com',
  created_at: inDays(-400),
  user_metadata: { full_name: ACCOUNT_MOCK === 'new' ? 'Lena' : 'Lena Maes' },
  app_metadata: { provider: 'email', providers: ['email', 'google'] },
  identities: ACCOUNT_MOCK === 'google' ? [{ provider: 'google' }] : [{ provider: 'email' }, { provider: 'google' }],
});

/** ?accountmock=new has no username yet; =failed could not read the profile. */
export const MOCK_PROFILE = Object.freeze({ handle: ACCOUNT_MOCK === 'new' ? '' : 'lena_m', avatarEmoji: '' });

const MOCK_RECORD = Object.freeze({
  fromTrips: new Set(['Portugal', 'Spain', 'Italy', 'France']),
  tripWhen: new Map([['Portugal', '2026-09-12'], ['Spain', '2026-05-03'], ['Italy', '2025-10-20'], ['France', '2025-04-06']]),
});
const MOCK_MANUAL = ['Austria', 'Netherlands', 'Belgium', 'Croatia', 'Czechia', 'Germany', 'Hungary', 'Norway'];

/** What the Account page counts, as the fixture holds it. */
export function mockFacts(kind = ACCOUNT_MOCK) {
  const full = {
    loaded: true, failed: false, trips: 9, friends: 3, saves: 14, photos: 46, dayPlans: 23, chats: 11,
    record: MOCK_RECORD, manual: MOCK_MANUAL,
    been: ['PT', 'ES', 'IT', 'FR', 'AT', 'NL', 'BE', 'HR', 'CZ', 'DE', 'HU', 'NO'],
  };
  const none = { record: { fromTrips: new Set(), tripWhen: new Map() }, manual: [], been: [] };
  if (kind === 'new') return { ...full, ...none, trips: 0, friends: 0, saves: 0, photos: 0, dayPlans: 0, chats: 0 };
  if (kind === 'loading') return { ...full, ...none, loaded: false, trips: null, friends: null };
  if (kind === 'failed') return { ...full, ...none, failed: true, trips: null, dayPlans: null, chats: null, photos: null };
  return full;
}

/** The entitlement the fixture holds, shaped like useEntitlement's. */
export function mockEntitlement(kind = ACCOUNT_MOCK) {
  const base = {
    loading: false, known: true, refresh: () => {},
    groundUsed: 0, groundCap: 0, groundLeft: 0,
  };
  if (kind === 'free' || kind === 'new') {
    return { ...base, tier: 'free', expiresAt: null, resetsAt: null, plansUsed: 1, plansCap: 2, plansLeft: 1 };
  }
  if (kind === 'trip') {
    return {
      ...base, tier: 'trip', expiresAt: inDays(41), resetsAt: inDays(41),
      plansUsed: 12, plansCap: 60, plansLeft: 48, groundUsed: 3, groundCap: 40, groundLeft: 37,
    };
  }
  const ends = inDays(134);
  return {
    ...base, tier: 'year', expiresAt: ends, resetsAt: ends,
    plansUsed: 42, plansCap: 300, plansLeft: 258, groundUsed: 7, groundCap: 120, groundLeft: 113,
  };
}
