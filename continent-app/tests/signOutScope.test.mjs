// K1, the account round (owner, 2026-12-22): "Uitloggen" ends this device's
// session only, "Uitloggen op alle toestellen" ends every one. Run against the
// real auth-js client with a small fake auth server behind fetch, so the scope
// is proven on the wire and not on a mock of our own.
// Run: npm test (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GoTrueClient } from '@supabase/auth-js';
import { signOutAll, signOutHere } from '../src/auth/signOut.js';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = () => Math.floor(Date.now() / 1000);

/** One account with a live session per device; `down` makes the network fail. */
function server() {
  const live = new Set();
  const calls = [];
  const state = { down: false, failScope: '' };
  const fetch = async (url, init = {}) => {
    const u = new URL(url);
    const scope = u.searchParams.get('scope') || '';
    calls.push(`${u.pathname}?${scope}`);
    if (state.down) throw new TypeError('Failed to fetch');
    const reply = (status, body) => new Response(status === 204 ? null : JSON.stringify(body ?? {}), { status, headers: { 'content-type': 'application/json' } });
    if (!u.pathname.endsWith('/logout')) return reply(400, { message: 'not here' });
    if (state.failScope === scope) return reply(500, { message: 'no' });
    const auth = new Headers(init.headers).get('authorization') || '';
    const me = JSON.parse(Buffer.from(auth.split('.')[1], 'base64url')).session_id;
    for (const s of [...live]) {
      if (scope === 'global' || (scope === 'local' && s === me) || (scope === 'others' && s !== me)) live.delete(s);
    }
    return reply(204);
  };
  return { live, calls, state, fetch };
}

function device(srv, id, { expired = false } = {}) {
  srv.live.add(id);
  const exp = now() + (expired ? -60 : 3600);
  const session = {
    access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u1', session_id: id, exp })}.c2ln`,
    refresh_token: `r-${id}`, token_type: 'bearer', expires_in: 3600, expires_at: exp,
    user: { id: 'u1', email: 'lena@example.com', app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '' },
  };
  const store = new Map([['s', JSON.stringify(session)]]);
  const auth = new GoTrueClient({
    url: 'http://auth.test', storageKey: 's', fetch: srv.fetch, autoRefreshToken: false, detectSessionInUrl: false, persistSession: true,
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v); }, removeItem: (k) => { store.delete(k); } },
  });
  return { auth, signedIn: () => store.has('s') };
}

test('"Uitloggen" ends this device\'s session and leaves the other devices alone', async () => {
  const srv = server();
  const phone = device(srv, 'phone');
  const laptop = device(srv, 'laptop');
  await signOutHere(phone.auth);
  assert.deepEqual([...srv.live], ['laptop']);
  assert.equal(phone.signedIn(), false);
  assert.equal(laptop.signedIn(), true);
  assert.deepEqual(srv.calls, ['/logout?local']);
});

test('the everywhere choice ends every session, this one too', async () => {
  const srv = server();
  const phone = device(srv, 'phone');
  device(srv, 'laptop');
  device(srv, 'tablet');
  await signOutAll(phone.auth);
  assert.equal(srv.live.size, 0);
  assert.equal(phone.signedIn(), false);
  assert.equal(srv.calls.at(-1), '/logout?global');
});

test('everywhere that cannot reach the others changes nothing here and says so', async () => {
  const srv = server();
  const phone = device(srv, 'phone');
  device(srv, 'laptop');
  srv.state.failScope = 'others';
  let cleared = 0;
  await assert.rejects(signOutAll(phone.auth, { clear: () => { cleared += 1; } }));
  assert.equal(phone.signedIn(), true);
  assert.equal(srv.live.size, 2);
  assert.equal(cleared, 0, 'the trips on this device are kept');
});

test('the device is cleared only when asked, and only after the session is gone', async () => {
  for (const leave of [signOutHere, signOutAll]) {
    const srv = server();
    const phone = device(srv, 'phone');
    await leave(phone.auth, { clear: () => assert.equal(phone.signedIn(), false) });
    assert.equal(phone.signedIn(), false);
  }
});

test('offline "Uitloggen" still signs this device out', async () => {
  const srv = server();
  const phone = device(srv, 'phone');
  srv.state.down = true;
  let cleared = 0;
  await signOutHere(phone.auth, { clear: () => { cleared += 1; } });
  assert.equal(phone.signedIn(), false);
  assert.equal(cleared, 1);
});

test('a sign-out that did not happen never clears the device', async () => {
  // What auth-js answers offline with an expired token: an error, session kept.
  const err = new Error('Failed to fetch');
  let cleared = 0;
  const auth = { signOut: async () => ({ error: err }), getSession: async () => ({ data: { session: null }, error: err }) };
  await assert.rejects(signOutHere(auth, { clear: () => { cleared += 1; } }), /Failed to fetch/);
  assert.equal(cleared, 0);
});

test('AuthContext wires each button to its own scope', () => {
  const src = readFileSync(new URL('../src/auth/AuthContext.jsx', import.meta.url), 'utf8');
  assert.match(src, /const signOut = useCallback\([\s\S]{0,160}signOutHere\(supabase\.auth/);
  assert.match(src, /const signOutEverywhere = useCallback\([\s\S]{0,160}signOutAll\(supabase\.auth/);
});
