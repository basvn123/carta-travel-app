/**
 * signOut.js, ending a session here or everywhere (K1, the account round).
 *
 * auth-js signs out every device unless a scope is named, so "Uitloggen" once
 * ended the session on the traveller's other phone and laptop too. Both ways
 * out therefore name their scope here.
 *
 * Both take the auth client (supabase.auth) and `clear`, which removes this
 * device's copy of the traveller's things. It runs only once the session is
 * really gone: cleared while still signed in, the account sync could read the
 * empty device as trips the traveller deleted.
 */

/** Is this device still signed in? An unreadable session counts as yes. */
async function stillSignedIn(auth) {
  const { data, error } = await auth.getSession();
  return Boolean(error || data?.session);
}

/**
 * N5: leaving after a clear. A reload would read the traveller's things back
 * out of the address (its search part and hash), so the page opens clean.
 */
export function leaveForCleanAddress() {
  window.location.assign(window.location.origin + window.location.pathname);
}

/** This device only. Every other device stays signed in. */
export async function signOutHere(auth, { clear = null } = {}) {
  const { error } = await auth.signOut({ scope: 'local' });
  // Offline, auth-js drops the session and still reports the failed call:
  // that is signed out. With an expired token it keeps the session: that is not.
  if (error && await stillSignedIn(auth)) throw error;
  clear?.();
}

/**
 * Every device, this one last.
 *
 * A failed global call still drops this device's session, which would look
 * like success while the lost phone stays signed in. So the others go first:
 * if that fails, nothing has changed here and the traveller can try again.
 */
export async function signOutAll(auth, { clear = null } = {}) {
  const { error: othersError } = await auth.signOut({ scope: 'others' });
  if (othersError) throw othersError;
  const { error } = await auth.signOut({ scope: 'global' });
  if (error && await stillSignedIn(auth)) throw error;
  clear?.();
}
