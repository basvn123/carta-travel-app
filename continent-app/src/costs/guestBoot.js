/**
 * costs/guestBoot.js, read first at startup (main.jsx imports it before the
 * analytics and the error reporter run): is this tab the guest page of costs
 * shared by link (K1 reel tabs v2, G15 phase 2, build-plan-costs.md E)?
 *
 * A link is `#costs=<token>`. The token is taken out of the address bar at
 * once (history.replaceState), kept for this tab only (sessionStorage, so a
 * reload stays here) and in memory; it is never put in a query string, never
 * logged and never sent to analytics. The page sets `no-referrer`, so not
 * even the page's address leaves with a click.
 */
import { tokenFromHash, holdGuestToken, heldGuestToken } from '../auth/costLinks.js';

function boot() {
  if (typeof window === 'undefined') return false;
  const hash = window.location.hash || '';
  if (/(^#|&)costs=/.test(hash)) {
    holdGuestToken(tokenFromHash(hash));
    try { window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search); } catch { /* keep the address */ }
    return true;
  }
  return Boolean(heldGuestToken());
}

export const GUEST_ROUTE = boot();

if (GUEST_ROUTE && typeof document !== 'undefined') {
  const m = document.createElement('meta');
  m.name = 'referrer';
  m.content = 'no-referrer';
  document.head.appendChild(m);
}
