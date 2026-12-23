import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { getSupabase, authConfigured, mayHaveSession } from '../lib/supabaseClient.js';
import { clearDeviceThings } from '../lib/deviceData.js';
import { stopPersisting } from '../lib/urlState.js';
import { signOutAll, signOutHere } from './signOut.js';

/** N5: no pending persist may write the address mirror back after the clear;
 *  the caller then leaves for the clean address (auth/signOut.js). */
const clearForGood = () => { stopPersisting(); clearDeviceThings(); };

const AuthContext = createContext(null);

// Supabase's email links land back on the app with `#...&type=signup` (or
// `type=recovery`, handled separately below) in the URL hash. Read it once,
// synchronously, before supabase-js's async session hydration has a chance
// to strip the hash, that's how we tell "just clicked the confirmation
// link" apart from an ordinary reload with an existing session.
function initialUrlAuthType() {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  return new URLSearchParams(hash.replace(/^#/, '')).get('type');
}

/**
 * Does this account have a password at all?
 *
 * Somebody who only ever pressed "Continue with Google" has no password to
 * confirm and no password to change, so the account panel must not ask for
 * one. Supabase reports the linked identities three different ways depending
 * on how the session was hydrated, hence the ladder; when none of them are
 * present we assume there IS a password, because hiding the current-password
 * field on a guess would remove the check this whole flow exists to add.
 */
// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export function hasPasswordIdentity(user) {
  if (!user) return false;
  const ids = user.identities;
  if (Array.isArray(ids) && ids.length) return ids.some((i) => i.provider === 'email');
  const meta = user.app_metadata || {};
  if (Array.isArray(meta.providers) && meta.providers.length) return meta.providers.includes('email');
  if (meta.provider) return meta.provider === 'email';
  return true;
}

/**
 * Wraps the whole app. Tracks the Supabase session and exposes the handful
 * of auth actions the UI needs. When Supabase isn't configured (no env vars),
 * `configured` is false and everything else is inert, the app just runs
 * guest-only, as it always has.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  // A guest with no stored session and no auth redirect in the URL has
  // nothing to wait for, so the app paints at once and supabase-js loads
  // after it (T479). Anyone who may be signed in waits for the real session,
  // as before, so the entry gate never flashes for a returning user.
  const [loading, setLoading] = useState(mayHaveSession);
  // True while the URL carries a password-recovery link, until the user sets
  // a new password, the app shows the "set new password" screen instead of
  // the normal UI during this window.
  const [recoveryMode, setRecoveryMode] = useState(false);
  // True right after landing here from an email-confirmation link, until the
  // "you're verified" toast auto-dismisses.
  const [emailConfirmed, setEmailConfirmed] = useState(() => initialUrlAuthType() === 'signup');

  useEffect(() => {
    if (!emailConfirmed) return;
    const t = setTimeout(() => setEmailConfirmed(false), 6000);
    return () => clearTimeout(t);
  }, [emailConfirmed]);

  useEffect(() => {
    if (!authConfigured) return;
    let live = true;
    let sub = null;

    getSupabase().then((supabase) => {
      if (!live) return;
      supabase.auth.getSession().then(({ data }) => {
        if (!live) return;
        setSession(data.session);
        setLoading(false);
      }).catch(() => {
        // Network/config failure: fall back to guest mode rather than hanging
        // forever behind the full-screen loading gate.
        if (live) setLoading(false);
      });

      const { data } = supabase.auth.onAuthStateChange((event, next) => {
        if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true);
        setSession(next);
        setLoading(false);
      });
      sub = data.subscription;
    }).catch(() => {
      // The supabase-js chunk failed to load: same fallback, guest mode.
      if (live) setLoading(false);
    });

    return () => {
      live = false;
      if (sub) sub.unsubscribe();
    };
  }, []);

  // T1104 (ROADMAP I5): kept trips, bookmarked Viantra trips, trips in
  // progress and the device trip follow the signed-in account
  // (auth/accountSync.js, migration 065). Loaded only once somebody is
  // signed in, so a guest's first paint carries none of it.
  const syncUserId = session?.user?.id || null;
  useEffect(() => {
    if (!syncUserId) return undefined;
    let live = true;
    let unbind = null;
    Promise.all([import('./accountSync.js'), import('./accountThingsCloud.js')])
      .then(([sync, cloudMod]) => {
        if (live) unbind = sync.bindAccountSync(syncUserId, cloudMod.accountThingsCloud);
      })
      .catch(() => { /* the chunk failed to load: the things stay on the device */ });
    return () => {
      live = false;
      if (unbind) unbind();
    };
  }, [syncUserId]);

  const signUp = useCallback(async (email, password, fullName) => {
    const supabase = await getSupabase();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin,
        data: { full_name: fullName },
      },
    });
    if (error) throw error;
    // If email confirmation is required, Supabase returns a user but no session.
    return { needsEmailConfirmation: !data.session };
  }, []);

  const signIn = useCallback(async (email, password) => {
    const supabase = await getSupabase();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }, []);

  // Google OAuth through Supabase: redirects to Google and back to the app,
  // where onAuthStateChange picks up the new session. Requires the Google
  // provider (client id + secret) to be enabled in the Supabase dashboard.
  const signInWithGoogle = useCallback(async () => {
    const supabase = await getSupabase();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) throw error;
  }, []);

  /**
   * Link or unlink Google on the signed-in account (T946, Account's Sign-in
   * and security). Linking redirects to Google and back like a sign-in; it
   * needs "manual linking" on in the Supabase project, and without it
   * Supabase answers manual_linking_disabled, which the caller words.
   * Unlinking keeps the session; the refresh brings the new identity list.
   */
  const linkGoogle = useCallback(async () => {
    const supabase = await getSupabase();
    const { error } = await supabase.auth.linkIdentity({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/?tab=account&view=security` },
    });
    if (error) throw error;
  }, []);

  const unlinkGoogle = useCallback(async () => {
    const supabase = await getSupabase();
    const { data, error } = await supabase.auth.getUserIdentities();
    if (error) throw error;
    const ids = data?.identities || [];
    const google = ids.find((i) => i.provider === 'google');
    if (!google) return;
    if (ids.length < 2) {
      const err = new Error('single identity');
      err.code = 'single_identity_not_deletable';
      throw err;
    }
    const { error: unErr } = await supabase.auth.unlinkIdentity(google);
    if (unErr) throw unErr;
    await supabase.auth.refreshSession();
  }, []);

  // This device only (owner, 2026-12-22). With clearDevice, this device's copy
  // of the traveller's own things goes too (trips, plans, bookings, crew,
  // chats; lib/deviceData.js). Sign-out asks first, because device trips are
  // not all in the account (T1054, P-09).
  const signOut = useCallback(async ({ clearDevice = false } = {}) => {
    const supabase = await getSupabase();
    await signOutHere(supabase.auth, { clear: clearDevice ? clearForGood : null });
  }, []);

  /**
   * Sign out everywhere except here.
   *
   * Changing a password is the moment somebody remembers the laptop they lent
   * out, so the form offers this alongside it. Supabase's 'others' scope
   * revokes every other refresh token for the user and leaves the current
   * session alone, which is exactly the promise the checkbox makes: the device
   * you are typing on stays signed in.
   */
  const signOutOtherDevices = useCallback(async () => {
    const supabase = await getSupabase();
    const { error } = await supabase.auth.signOut({ scope: 'others' });
    if (error) throw error;
  }, []);

  /** Sign out on every device, this one included (T936, Account's Security
   *  and data). Asks the same question about this device's trips. */
  const signOutEverywhere = useCallback(async ({ clearDevice = false } = {}) => {
    const supabase = await getSupabase();
    await signOutAll(supabase.auth, { clear: clearDevice ? clearForGood : null });
  }, []);

  const sendPasswordReset = useCallback(async (email) => {
    const supabase = await getSupabase();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    if (error) throw error;
  }, []);

  const updatePassword = useCallback(async (newPassword) => {
    const supabase = await getSupabase();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
    setRecoveryMode(false);
  }, []);

  /**
   * Prove the person at the keyboard is the account holder, by signing in
   * again with the password they claim to have.
   *
   * An access token alone is not proof of that: a session left open on an
   * unlocked phone is enough to reach this panel. So anything that would lock
   * the real owner out (changing the password, deleting the account) goes
   * through here first. Supabase has no dedicated verify endpoint, and
   * signInWithPassword against the current email is the standard stand-in; it
   * returns a fresh session for the same user, which also satisfies the
   * "recent login" requirement when secure password change is switched on.
   */
  const reauthenticate = useCallback(async (password) => {
    const supabase = await getSupabase();
    const email = session?.user?.email;
    if (!email) throw new Error('This account has no email address to verify against.');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }, [session]);

  /**
   * Edit the name and email on the account.
   *
   * Supabase does NOT switch the address on request: it mails a confirmation
   * link to the new one and keeps the old address live until it is clicked.
   * `emailPending` reports that, so the UI can say what will happen rather
   * than claiming a change that has not landed yet.
   */
  const updateProfile = useCallback(async ({ fullName, email }) => {
    const supabase = await getSupabase();
    const attrs = {};
    if (fullName !== undefined) attrs.data = { full_name: fullName };
    if (email !== undefined) attrs.email = email;
    if (!Object.keys(attrs).length) return { emailPending: false };
    const { data, error } = await supabase.auth.updateUser(attrs, {
      emailRedirectTo: window.location.origin,
    });
    if (error) throw error;
    const emailPending = email !== undefined
      && (data?.user?.email || '').toLowerCase() !== email.toLowerCase();
    return { emailPending };
  }, []);

  // In-app account deletion (App Store guideline 5.1.1(v)): a SECURITY
  // DEFINER Postgres function `delete_user()` removes the auth user and every
  // row they own (see supabase/migrations/005_delete_user.sql). The anon
  // client can't delete auth users itself, so the RPC is the whole mechanism.
  // Unlike sign-out, nothing is asked: a deleted account leaves no copy of
  // its trips and plans on this device either (owner decision T1054-b).
  const deleteAccount = useCallback(async () => {
    const supabase = await getSupabase();
    const { error } = await supabase.rpc('delete_user');
    if (error) throw error;
    await supabase.auth.signOut();
    stopPersisting();
    clearDeviceThings();
  }, []);

  /**
   * GDPR Article 20 data portability: the same right as deletion, read
   * instead of written.
   *
   * `export_user_data()` (supabase/migrations/024_export_user_data.sql) is a
   * SECURITY DEFINER function that takes no argument and returns the calling
   * user's trip plans, stops, paywall events and content overrides as one
   * jsonb object. It deliberately has no user id parameter, so there is no
   * version of this call that can fetch somebody else's account.
   *
   * The account's own identity fields are added here rather than in SQL. They
   * live in auth.users, which the signed-in client can already read, so the
   * definer function never needs reach into the auth schema to produce a
   * complete file.
   */
  const exportUserData = useCallback(async () => {
    const supabase = await getSupabase();
    const { data, error } = await supabase.rpc('export_user_data');
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    const u = session?.user || null;
    const account = {
      email: u?.email || null,
      name: u?.user_metadata?.full_name || null,
      createdAt: u?.created_at || null,
      signInMethods: (u?.identities || []).map((i) => i.provider),
    };
    // T1118: schema 4 (069) already carries askChats, accountThings and every
    // other table with the traveller's rows, so the two reads below are only
    // for a project that has not pasted 069 yet.
    if ((Number(data?.schema) || 0) >= 4) return { ...data, account };
    // T575: Ask Viantra's chats in the account, read under their own RLS (054).
    // A project without the table has none to give; any other failure stops
    // the export rather than hand over a file that leaves something out.
    let askChats = [];
    if (u?.id) {
      const { data: rows, error: chatsError } = await supabase
        .from('ask_chats').select('chat_id, title, turns, updated_at, deleted_at').eq('user_id', u.id);
      if (chatsError && !['PGRST205', '42P01'].includes(chatsError.code)) throw chatsError;
      askChats = (rows || []).map((r) => ({
        chatId: r.chat_id, title: r.title, turns: r.turns, updatedAt: r.updated_at, deletedAt: r.deleted_at,
      }));
    }
    // T1104: the synced things (065), read the same way. Tombstones are
    // left out: they hold nothing but the id and the time.
    let accountThings = [];
    if (u?.id) {
      const { data: rows, error: thingsError } = await supabase
        .from('account_things').select('kind, item_id, body, updated_at, deleted_at').eq('user_id', u.id);
      if (thingsError && !['PGRST205', '42P01'].includes(thingsError.code)) throw thingsError;
      accountThings = (rows || []).filter((r) => !r.deleted_at).map((r) => ({
        kind: r.kind, id: r.item_id, thing: r.body, updatedAt: r.updated_at,
      }));
    }
    return {
      ...data,
      askChats,
      accountThings,
      account,
    };
  }, [session]);

  const value = {
    configured: authConfigured,
    session,
    user: session?.user || null,
    hasPassword: hasPasswordIdentity(session?.user || null),
    loading,
    recoveryMode,
    exitRecoveryMode: () => setRecoveryMode(false),
    emailConfirmed,
    dismissEmailConfirmed: () => setEmailConfirmed(false),
    signUp,
    signIn,
    signInWithGoogle,
    linkGoogle,
    unlinkGoogle,
    signOut,
    signOutOtherDevices,
    signOutEverywhere,
    sendPasswordReset,
    updatePassword,
    reauthenticate,
    updateProfile,
    deleteAccount,
    exportUserData,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
/** The auth context or null outside a provider (the trip page renders in tests without one). */
export function useOptionalAuth() {
  return useContext(AuthContext);
}

// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
