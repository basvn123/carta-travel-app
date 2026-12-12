/**
 * hubMock.js, the group page's part of the ?friendsmock seam (K1, Friends
 * round 3). Display only, behind E2E_SEAMS like the rest of the seam.
 *
 * Migration 085 (a group's own photo) counts as applied under every
 * ?friendsmock except ?friendsmock=nocover, which shows the page as it is
 * before 085: the first place's photo and no "Foto" button. A chosen photo or
 * place is kept in sessionStorage, so a reload in a verify script sees it.
 */
import { FRIENDS_MOCK, IS_FRIENDS_MOCK } from '../friendsMock.js';

const KEY = 'viantra.circle085.cover';

export const MOCK_COVER_APPLIED = IS_FRIENDS_MOCK && FRIENDS_MOCK !== 'nocover';

const all = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch { return {}; } };

/** -> { place, photo } as stored for this group in the mock, or nothing set. */
export function mockCover(circleId) {
  const v = all()[circleId];
  return { place: v?.place || null, photo: v?.photo || null };
}

export function setMockCover(circleId, cover) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ ...all(), [circleId]: cover })); } catch { /* private mode */ }
}
