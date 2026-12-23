import { useOptionalAuth } from '../../../auth/AuthContext.jsx';

/** Signed in, or the mock the friends screens are tested with: only then are
 *  the groups' styles asked for. */
export function useHasGroups() {
  const user = useOptionalAuth()?.user;
  return Boolean(user) || (typeof window !== 'undefined' && window.location.search.includes('friendsmock'));
}
