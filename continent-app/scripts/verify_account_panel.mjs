// Headless check for Account (K1, the account round, 2026-12): the passport
// page and the pages behind it, signed in, in English at 390 px.
//
// Needs no credentials and never skips: it starts its own dev server with a
// made-up backend address, writes a session into the storage key supabase-js
// reads, and answers every call itself. Nothing here touches the project.
//
// What it checks:
//   1. The front: the name, the three doors, six choices, the quiet rows, and
//      nothing about one trip, a price or a pass.
//   2. Signing out: the question comes first, where it was asked, with the
//      focus on it; "Sign out" ends this device only; everywhere is its own
//      choice and ends every session; a failed one says so and keeps this one.
//   3. The profile: saved, normalised, "taken" without naming who took it, and
//      the way back to the page it was opened from.
//   4. The password: the current one is really checked, the others can be
//      signed out along with it, a lost connection never reads "wrong".
//   5. Download and delete ask for the password first; the file is ours.
//   6. A profile that cannot be read says so and can be tried again.
//   7. The questions and feedback; a Google-only account gets the link.
//   8. 44 px targets and no sideways scroll on every page.
//
// Run from inside continent-app/:  node scripts/verify_account_panel.mjs
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const BACKEND = 'https://account-check.test';
const RIGHT = 'correct-horse-battery';
const PORT = Number(process.env.CARTA_PORT) || 4191;

process.env.VITE_SUPABASE_URL = BACKEND;
process.env.VITE_SUPABASE_ANON_KEY = 'made-up';
const server = await createServer({
  // A cache of its own: a second server on the shared one breaks the first.
  cacheDir: path.join(os.tmpdir(), 'viantra-verify-account'),
  optimizeDeps: { entries: ['index.html'] },
  server: { port: PORT, strictPort: true, host: '127.0.0.1', watch: null },
  logLevel: 'error',
});
await server.listen();
const BASE = `http://127.0.0.1:${PORT}`;

const ok = (msg) => console.log('  ok:', msg);
const fail = (msg) => { console.error('FAIL:', msg); process.exitCode = 1; };
const check = (msg, pass, got = '') => (pass ? ok(msg) : fail(`${msg}${got === '' ? '' : ` (${got})`}`));

const USER = {
  id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated',
  email: 'traveller@example.com', created_at: '2026-01-01T00:00:00Z',
  user_metadata: { full_name: 'Sam Okonkwo' },
  app_metadata: { provider: 'email', providers: ['email'] },
  identities: [{ id: 'i1', identity_id: 'i1', user_id: 'u', provider: 'email' }],
};
const GOOGLE = { ...USER, app_metadata: { provider: 'google', providers: ['google'] }, identities: [{ ...USER.identities[0], provider: 'google' }] };
const jwt = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const sessionOf = (user) => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return {
    access_token: `${jwt({ alg: 'HS256', typ: 'JWT' })}.${jwt({ sub: user.id, exp, role: 'authenticated' })}.${jwt('x')}`,
    token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'made-up', user,
  };
};

/** Everything the page talks to, answered here and written down. */
async function backend(ctx, st, user) {
  await ctx.route(`${BACKEND}/**`, (route) => {
    const q = route.request();
    const at = new URL(q.url());
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (body, status = 200) => route.fulfill({ status, headers, json: body });
    if (q.method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
    if (at.pathname.endsWith('/logout')) {
      st.logout.push(at.searchParams.get('scope'));
      return st.logoutFails ? json({ message: 'down' }, 500) : route.fulfill({ status: 204, headers });
    }
    if (at.pathname.endsWith('/token')) {
      if (st.offline) return route.abort('internetdisconnected');
      const { password } = q.postDataJSON() || {};
      st.proof.push(password);
      return password === RIGHT ? json(sessionOf(user)) : json({ error: 'invalid_grant', error_description: 'Invalid login credentials' }, 400);
    }
    if (at.pathname.endsWith('/recover')) { st.mails += 1; return json({}); }
    if (at.pathname.endsWith('/user')) {
      if (q.method() === 'PUT') st.user.push(q.postDataJSON());
      return json(user);
    }
    if (at.pathname.endsWith('/rpc/export_user_data')) return json({ trips: [] });
    if (at.pathname.endsWith('/rpc/delete_user')) { st.deleted += 1; return json(null); }
    if (at.pathname.endsWith('/profiles')) {
      if (q.method() === 'GET') return st.profileFails ? json({ message: 'down' }, 500) : json(st.profile);
      const body = q.postDataJSON();
      st.saved.push(body);
      if (body.handle === 'lisbon') return json({ code: '23505', message: 'duplicate key value violates unique constraint "profiles_handle_key"' }, 409);
      st.profile = { ...st.profile, ...body };
      return route.fulfill({ status: 204, headers });
    }
    return json([]);
  });
}

const browser = await chromium.launch();
async function visit(name, { user = USER, view = '', width = 390, set = {} }, steps) {
  console.log(name);
  const st = { logout: [], proof: [], user: [], saved: [], mails: 0, deleted: 0, profile: { id: USER.id, handle: 'sam_okonkwo', display_name: null, avatar_emoji: null }, ...set };
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce', acceptDownloads: true });
  await backend(ctx, st, user);
  await ctx.addInitScript((s) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('continent.lang.v1', 'en');
    localStorage.setItem('sb-account-check-auth-token', JSON.stringify(s));
  }, sessionOf(user));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => fail(`${name}: ${e.message}`));
  try {
    await page.goto(`${BASE}/?tab=account&lang=en${view ? `&view=${view}` : ''}`);
    await page.waitForSelector(view ? '.ap-page' : '.ap-pass', { timeout: 90000 });
    await page.waitForTimeout(600);
    await steps(page, st);
  } catch (e) {
    fail(`${name}: ${e.message.split('\n')[0]}`);
  }
  await ctx.close();
}
const signedIn = (page) => page.evaluate(() => Boolean(localStorage.getItem('sb-account-check-auth-token')));
const askStands = (page) => page.evaluate(() => {
  const box = document.querySelector('.ap-ask')?.getBoundingClientRect();
  return Boolean(box) && document.activeElement?.id === 'ap-ask-h' && box.top >= 0 && box.bottom <= window.innerHeight;
});
const row = (page, name) => page.locator('.ap-row', { hasText: name }).first();
const title = (page) => page.locator('.ap-page h1').textContent();
const settle = (page, ms = 500) => page.waitForTimeout(ms);
const floor = (page) => page.evaluate(() => {
  const root = document.querySelector('.panel.ap');
  const out = root.scrollWidth > root.clientWidth + 1 ? ['scrolls sideways'] : [];
  root.querySelectorAll('a, button, input:not([type=checkbox]), summary').forEach((e) => {
    const r = e.getBoundingClientRect();
    const more = getComputedStyle(e, '::after');
    const grow = more.position === 'absolute' && more.content !== 'none' ? Math.max(0, -2 * parseFloat(more.top || 0)) : 0;
    if (r.width && r.height + grow < 43.5) out.push(`${Math.round(r.height)} px: ${(e.textContent.trim() || e.className).slice(0, 30)}`);
  });
  return out.join(', ');
});

await visit('The front', {}, async (page) => {
  check('the passport carries the name', (await page.locator('.ap-name').textContent()) === 'Sam Okonkwo');
  check('six choices', await page.locator('.ap-tile').count() === 6);
  const words = await page.locator('.panel.ap').innerText();
  check('no price and no pass on the page', !/€|\bpass(es)?\b/i.test(words));
  check('44 px targets, no sideways scroll', !(await floor(page)), await floor(page));
});

for (const width of [390, 1440]) {
  await visit(`Sign out at ${width}`, { width }, async (page, st) => {
    await page.locator('.ap-out').click();
    await settle(page);
    check('the question stands where it was asked, with the focus', await askStands(page));
    check('and nothing is signed out yet', st.logout.length === 0 && await signedIn(page), st.logout.join());
    await page.locator('.ap-ask button', { hasText: 'keep' }).click();
    await settle(page, 900);
    check('it ends this device only', st.logout.join() === 'local' && !(await signedIn(page)), st.logout.join());
  });
}
await visit('Sign out everywhere', { view: 'security' }, async (page, st) => {
  await row(page, 'Sign out on all devices').click();
  await settle(page);
  check('it asks first too', st.logout.length === 0 && await askStands(page));
  await page.locator('.ap-ask button', { hasText: 'keep' }).click();
  await settle(page, 900);
  check('it ends every session', st.logout.join() === 'others,global' && !(await signedIn(page)), st.logout.join());
});
await visit('Sign out everywhere, and the server is down', { view: 'security', set: { logoutFails: true } }, async (page) => {
  await row(page, 'Sign out on all devices').click();
  await page.locator('.ap-ask .is-go').click();
  await settle(page, 900);
  check('it says so and this device stays signed in', await page.locator('.ap-ask [role=alert]').count() === 1 && await signedIn(page));
});

await visit('The profile', { view: 'security' }, async (page, st) => {
  await row(page, 'traveller@example.com').click();
  await settle(page);
  await page.locator('#acct-handle').fill('Lisbon');
  check('the username is normalised as it is typed', await page.locator('#acct-handle').inputValue() === 'lisbon');
  await page.locator('.ap-form [type=submit]').click();
  await settle(page);
  const said = await page.locator('.auth-error').innerText();
  check('a taken username says taken, not who', /taken/i.test(said) && !/account|user /i.test(said), said);
  await page.locator('#acct-handle').fill('sam_o');
  await page.locator('#acct-name').fill('Sam O');
  await page.locator('.ap-form [type=submit]').click();
  await settle(page);
  check('name and username are saved', st.saved.at(-1)?.handle === 'sam_o' && st.user.at(-1)?.data?.full_name === 'Sam O');
  await page.locator('.ap-back').click();
  await settle(page);
  check('the way back goes to security', /security/i.test(await title(page)), await title(page));
});
await visit('A profile that cannot be read', { set: { profileFails: true } }, async (page, st) => {
  const again = page.locator('.ap-handle-go');
  await again.waitFor({ timeout: 15000 });
  check('it says so', await page.locator('.ap-handle[role=alert]').count() === 1);
  st.profileFails = false;
  await again.click();
  await settle(page, 900);
  check('and trying again reads it', /sam_okonkwo/.test(await page.locator('.ap-handle').innerText()));
});

await visit('The password', { view: 'security' }, async (page, st) => {
  await row(page, 'Password').click();
  const fill = async (current) => {
    await page.locator('#acct-current-pw').fill(current);
    await page.locator('#acct-new-pw').fill('Marble-tram-91-lisboa');
    await page.locator('#acct-confirm-pw').fill('Marble-tram-91-lisboa');
    await page.locator('.auth-form [type=submit]').click();
    await settle(page, 700);
  };
  await page.locator('#acct-new-pw').fill('Marble-tram-91');
  check('no "bits" in the strength', !/\bbits?\b/i.test(await page.locator('.ap-page').innerText()));
  await fill('not-the-password');
  check('a wrong one is refused under its field', st.user.length === 0 && await page.locator('.auth-field-error').count() === 1);
  st.offline = true;
  await fill(RIGHT);
  const lost = await page.locator('.auth-field-error').innerText();
  check('a lost connection never reads "wrong"', /connection|network|online/i.test(lost) && !/(not|isn.t) (your|right|correct)|wrong/i.test(lost), lost);
  st.offline = false;
  await page.locator('.auth-check').click();
  await fill(RIGHT);
  check('the right one changes it', st.user.at(-1)?.password === 'Marble-tram-91-lisboa');
  check('and signs the others out when asked', st.logout.join() === 'others' && await signedIn(page), st.logout.join());
  await page.locator('.ap-textlink').click();
  check('forgotten asks before it mails', st.mails === 0);
  await page.locator('.ap-forgot .is-go').click();
  await settle(page);
  check('then mails once', st.mails === 1);
  check('44 px targets, no sideways scroll', !(await floor(page)), await floor(page));
});

await visit('Your data', { view: 'yourdata' }, async (page, st) => {
  await row(page, 'Download my data').click();
  await page.locator('.ap-open .is-go').click();
  check('the download asks for the password', st.proof.length === 0 && await page.locator('.auth-error').count() === 1);
  await page.locator('.ap-open input').fill(RIGHT);
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('.ap-open .is-go').click()]);
  check('the file carries our name', /^viantra-data-\d{4}-\d\d-\d\d\.json$/.test(file.suggestedFilename()), file.suggestedFilename());
  await row(page, 'Delete my account').click();
  await page.locator('.ap-open input').fill('not-the-password');
  await page.locator('.ap-open .is-ink').click();
  await settle(page);
  check('a wrong password deletes nothing', st.deleted === 0 && await page.locator('.auth-error').count() === 1);
  await page.locator('.ap-open input').fill(RIGHT);
  await page.locator('.ap-open .is-ink').click();
  await settle(page, 900);
  check('the right one deletes the account', st.deleted === 1 && !(await signedIn(page)));
});

await visit('Google only', { user: GOOGLE, view: 'security' }, async (page, st) => {
  await row(page, 'Password').click();
  check('no password form', await page.locator('#acct-current-pw').count() === 0);
  await page.locator('.ap-open .ap-pill').click();
  await settle(page);
  check('but a link by mail', st.mails === 1);
});

await visit('The questions and feedback', { view: 'faq' }, async (page) => {
  const all = await page.locator('.account-faq-item').count();
  await page.locator('.acct-search input').fill('delete');
  const some = await page.locator('.account-faq-item').count();
  check('a search narrows the questions', some > 0 && some < all, `${some} of ${all}`);
  await page.locator('.acct-faq-foot button').click();
  await settle(page);
  check('nothing written, nothing to send', await page.locator('.acct-feedback .btn-primary').isDisabled());
});
for (const view of ['prefs', 'together', 'plan', 'help', 'ai', 'profile']) {
  await visit(`The page ${view}`, { view }, async (page) => {
    check('44 px targets, no sideways scroll', !(await floor(page)), await floor(page));
  });
}

await browser.close();
await server.close();
console.log(process.exitCode ? '\nFAILED' : '\nALL OK');
process.exit(process.exitCode || 0);
