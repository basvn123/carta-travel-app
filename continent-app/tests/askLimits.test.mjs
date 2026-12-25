// a6 (ROADMAP E3, E4): nobody can use up everybody's written answers, a cached
// answer is never refused, guests stop before accounts and a Pass holder last,
// and the bot check does nothing without its flag and keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/ask/answer.js';
import { CEILINGS, VISITOR_CAP, audienceOfRequest, createTally, networkOf, visitorKey } from '../functions/_lib/askLimits.js';
import { COOKIE, TOKEN_HEADER, botCheckOn, passBotCheck } from '../functions/_lib/botCheck.js';
import { PROMPT_VERSION, packKey } from '../src/lib/ask/context.js';
import { writeAnswer } from '../src/lib/ask/generate.js';
import { withFlags } from '../src/lib/flags.js';

/** The shares, with their switch on; the last tests hold them to what it was with it off. */
const shared = (name, fn) => test(name, () => withFlags({ 'ask-share': 'new' }, fn));
const TODAY = new Date().toISOString().slice(0, 10);
const NOTES = ['Porto: est. 101 euro a person a day.', 'Lisbon: 31 mm of rain in May.'];
const wire = (question) => ({ v: PROMPT_VERSION, lang: 'en', question, notes: NOTES });
const fakeKV = () => {
  const m = new Map();
  return { m, get: async (k) => m.get(k) ?? null, put: async (k, v) => { m.set(k, String(v)); } };
};
const fakeAI = (calls) => ({
  run: async (id) => {
    calls.push(id);
    return new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('data: {"response":"Lisbon gets 31 mm of rain in May [2]."}\n\ndata: [DONE]\n\n')); c.close(); } });
  },
});
async function ask(env, question, ip, headers = {}, opts = undefined, post = onRequestPost) {
  const pending = [];
  const res = await post({
    request: new Request('https://x.test/api/ask/answer', { method: 'POST', body: JSON.stringify(wire(question)), headers: { 'cf-connecting-ip': ip, ...headers } }),
    env, waitUntil: (p) => pending.push(p),
  }, opts);
  const text = await res.text();
  await Promise.all(pending);
  return { status: res.status, reason: /"reason":"(\w+)"/.exec(text)?.[1] || null, cached: text.includes('"cached":true'), res };
}
const jwt = (claims) => `a.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.c`;
/** Supabase's ai_status, for two known accounts. */
const supabase = (calls = []) => async (url, init) => {
  calls.push(url);
  const tier = { [`Bearer ${jwt({ role: 'authenticated', sub: 'pass-1' })}`]: 'trip', [`Bearer ${jwt({ role: 'authenticated', sub: 'free-1' })}`]: 'free' }[init.headers.authorization];
  return tier ? Response.json({ tier }) : new Response('{}', { status: 401 });
};
async function withFetch(f, run) {
  const real = globalThis.fetch;
  globalThis.fetch = f;
  try { return await run(); } finally { globalThis.fetch = real; }
}

shared('a burst of 1,000 new questions from 20 addresses: at most 20 written answers each, all at once', async () => {
  const calls = [];
  const env = { AI: fakeAI(calls), ASK: fakeKV(), ASK_VISITOR_SECRET: 's' };
  const jobs = [];
  for (let a = 0; a < 20; a++) for (let i = 0; i < 50; i++) jobs.push(ask(env, `burst ${a} ${i}`, `10.7.0.${a}`).then((r) => ({ a, ...r })));
  const out = await Promise.all(jobs);
  for (let a = 0; a < 20; a++) {
    const written = out.filter((r) => r.a === a && r.status === 200).length;
    assert.ok(written > 0 && written <= VISITOR_CAP, `address ${a}: ${written}`);
  }
  // Every refusal has a reason the app knows, so the facts answer simply stays.
  for (const r of out) assert.ok(r.status === 200 || ['rate', 'visitor', 'guests'].includes(r.reason), `${r.status} ${r.reason}`);
  assert.ok(Number(env.ASK.m.get(`n:${TODAY}`)) <= CEILINGS.guest);
});

shared('one visitor stops at 20 a day, a cached answer still comes, and the next visitor is not touched', async () => {
  const calls = [];
  const secret = 's';
  const env = { AI: fakeAI(calls), ASK: fakeKV(), ASK_VISITOR_SECRET: secret };
  assert.equal((await ask(env, 'is porto cheap', '10.8.0.1')).status, 200);
  const { key, stored } = await visitorKey({ ip: '10.8.0.1', day: TODAY, secret });
  assert.equal(stored, true);
  assert.equal(env.ASK.m.get(key), '1');
  env.ASK.m.set(key, String(VISITOR_CAP));
  assert.equal((await ask(env, 'another question', '10.8.0.1')).reason, 'visitor');
  assert.equal((await ask(env, 'is porto cheap', '10.8.0.1')).cached, true);
  assert.equal((await ask(env, 'another question', '10.8.0.2')).status, 200);
  assert.ok(![...env.ASK.m.keys()].some((k) => k.includes('10.8.0')), 'no address is stored');
});

shared('a refusal hands over the bot check cookie, so an account gets through on the same one-time token', async () => {
  const env = { AI: fakeAI([]), ASK: fakeKV(), ASK_VISITOR_SECRET: 's', SUPABASE_URL: 'https://db.test', SUPABASE_ANON_KEY: 'k', TURNSTILE_SECRET: 't', ASK_COOKIE_SECRET: 'c' };
  const db = supabase();
  let used = 0;
  const net = async (url, init) => (String(url).includes('siteverify') ? Response.json({ success: used++ === 0 }) : db(url, init));
  // The flag is read before the check's first await, so it is forced for that call only.
  const on = { botCheck: (...a) => withFlags({ 'ask-bot-check': 'new' }, () => passBotCheck(...a)) };
  await withFetch(net, async () => {
    env.ASK.m.set(`n:${TODAY}`, String(CEILINGS.guest));
    assert.equal((await ask(env, 'q one', '10.9.1.1', {}, on)).reason, 'check');
    const guest = await ask(env, 'q one', '10.9.1.1', { [TOKEN_HEADER]: 'tok' }, on);
    assert.equal(guest.reason, 'guests');
    const cookie = guest.res.headers.get('set-cookie').split(';')[0];
    const account = await ask(env, 'q one', '10.9.1.1', { cookie, authorization: `Bearer ${jwt({ role: 'authenticated', sub: 'free-1' })}` }, on);
    assert.equal(account.status, 200);
    assert.equal(used, 1, 'the token was spent once');
  });
});

shared('guests stop first, then accounts, a Pass holder last', async () => {
  const calls = [];
  const env = { AI: fakeAI(calls), ASK: fakeKV(), ASK_VISITOR_SECRET: 's', SUPABASE_URL: 'https://db.test', SUPABASE_ANON_KEY: 'k' };
  const as = (sub) => ({ authorization: `Bearer ${jwt({ role: 'authenticated', sub })}` });
  await withFetch(supabase(), async () => {
    env.ASK.m.set(`n:${TODAY}`, String(CEILINGS.guest));
    assert.equal((await ask(env, 'q one', '10.9.0.1')).reason, 'guests');
    assert.equal((await ask(env, 'q two', '10.9.0.1', as('nobody'))).reason, 'guests', 'a made-up token is a guest');
    assert.equal((await ask(env, 'q three', '10.9.0.1', as('free-1'))).status, 200);
    env.ASK.m.set(`n:${TODAY}`, String(CEILINGS.free));
    assert.equal((await ask(env, 'q four', '10.9.0.1', as('free-1'))).reason, 'cap');
    assert.equal((await ask(env, 'q five', '10.9.0.1', as('pass-1'))).status, 200);
    env.ASK.m.set((await visitorKey({ userId: 'pass-1', day: TODAY, secret: 's' })).key, '500');
    assert.equal((await ask(env, 'q six', '10.9.0.1', as('pass-1'))).status, 200, 'a Pass has no visitor cap');
  });
});

shared('the app sends no token until the guests are refused, and then once', async () => {
  const seen = [];
  const pack = { v: PROMPT_VERSION, lang: 'en', question: 'q', notes: NOTES.map((text) => ({ text })) };
  await withFetch(async (url, init) => { seen.push(init.headers.authorization || null); return new Response('event: error\ndata: {"reason":"guests"}\n\n', { status: 429 }); }, async () => {
    assert.equal((await writeAnswer(pack, { token: async () => 'a.b.c' })).state, 'cap');
    assert.deepEqual(seen, [null, 'Bearer a.b.c']);
    seen.length = 0;
    assert.equal((await writeAnswer(pack, { token: async () => null })).state, 'cap');
    assert.deepEqual(seen, [null]);
  });
});

shared('the tally never passes its ceiling when many book at once, and a refused KV write does not open it', async () => {
  for (const put of [async () => {}, async () => { throw new Error('429'); }]) {
    const t = createTally();
    const kv = { get: async () => null, put };
    const got = await Promise.all(Array.from({ length: 100 }, () => t.reserve(kv, 'k', 1, 20, TODAY)));
    assert.equal(got.filter(Boolean).length, 20);
    await t.settle(kv, 'k', -1);
    assert.equal(await t.reserve(kv, 'k', 1, 20, TODAY), true);
    assert.equal(await t.reserve(kv, 'k', 1, 20, TODAY), false);
  }
});

shared('an address: an IPv6 household is one visitor, no secret means nothing to store, and the key changes every day', async () => {
  assert.equal(networkOf('2001:db8:1:2:aaaa::1'), networkOf('2001:0db8:1:2:bbbb:1:2:3'));
  assert.notEqual(networkOf('2001:db8:1:2::1'), networkOf('2001:db8:1:3::1'));
  assert.equal(networkOf('1.2.3.4'), '1.2.3.4');
  assert.equal((await visitorKey({ ip: '1.2.3.4', day: TODAY })).stored, false);
  const k = async (day) => (await visitorKey({ ip: '1.2.3.4', day, secret: 's' })).key.split(':')[1];
  assert.notEqual(await k('2026-12-24'), await k('2026-12-25'));
});

shared('a token is worth nothing when Supabase is not set, slow or says no', async () => {
  const req = new Request('https://x.test/', { headers: { authorization: `Bearer ${jwt({ role: 'authenticated', sub: 'x' })}` } });
  const guest = { audience: 'guest', userId: null };
  const env = { SUPABASE_URL: 'https://db.test', SUPABASE_ANON_KEY: 'k' };
  assert.deepEqual(await audienceOfRequest(req, {}), guest);
  assert.deepEqual(await audienceOfRequest(req, env, { fetchImpl: async () => { throw new Error('down'); } }), guest);
  assert.deepEqual(await audienceOfRequest(req, env, { fetchImpl: async () => Response.json(null) }), guest);
  const anon = new Request('https://x.test/', { headers: { authorization: `Bearer ${jwt({ role: 'anon' })}` } });
  assert.deepEqual(await audienceOfRequest(anon, env, { fetchImpl: async () => Response.json({ tier: 'free' }) }), guest);
});

shared('the bot check: off without the flag or a key; on, it fails closed and lasts half an hour on one network', async () => {
  const env = { TURNSTILE_SECRET: 't', ASK_COOKIE_SECRET: 'c' };
  const req = (headers = {}) => new Request('https://x.test/', { headers });
  const never = async () => { throw new Error('not called'); };
  assert.equal(botCheckOn(env), false);
  assert.deepEqual(await passBotCheck(req(), env, '1.1.1.1', { fetchImpl: never }), { ok: true });
  // The flag is read before the first await, so forcing it for the call is enough.
  const on = (fn) => withFlags({ 'ask-bot-check': 'new' }, fn);
  const check = (request, ip, opts) => on(() => passBotCheck(request, env, ip, opts));
  assert.equal(on(() => botCheckOn({ TURNSTILE_SECRET: 't' })), false);
  const now = 1_800_000_000;
  const say = (body, status = 200) => async () => Response.json(body, { status });
  assert.equal((await check(req(), '1.1.1.1', { fetchImpl: never, now })).ok, false);
  for (const f of [say({ success: false }), say({}, 500), never]) {
    assert.equal((await check(req({ [TOKEN_HEADER]: 'tok' }), '1.1.1.1', { fetchImpl: f, now })).ok, false);
  }
  const good = await check(req({ [TOKEN_HEADER]: 'tok' }), '1.1.1.1', { fetchImpl: say({ success: true }), now });
  assert.match(good.setCookie, /HttpOnly; Secure; SameSite=Strict/);
  const cookie = good.setCookie.split(';')[0];
  const again = (c, ip, at) => check(req({ cookie: c }), ip, { fetchImpl: never, now: at });
  assert.equal((await again(cookie, '1.1.1.1', now + 60)).ok, true);
  assert.equal((await again(cookie, '2.2.2.2', now + 60)).ok, false);
  assert.equal((await again(cookie, '1.1.1.1', now + 1801)).ok, false);
  assert.equal((await again(`${COOKIE}=${now + 9999}.${'0'.repeat(64)}`, '1.1.1.1', now)).ok, false);
});

shared('the same question typed another way is the same cached answer; other words are not', async () => {
  const key = (q) => packKey(wire(q));
  assert.equal(await key('Is Porto cheap?'), await key('  is porto   cheap ??'));
  assert.notEqual(await key('Is Porto cheap?'), await key('Is Porto warm?'));
  assert.notEqual(await key('Is Porto cheap?'), await packKey({ ...wire('Is Porto cheap?'), notes: [NOTES[0]] }));
});

// The switch as it stands: what the site did before (judgement of 2026-12-25, docs/owner/ai.md AI-14).
test('with ask-share off no account leaves the app, whatever the server answers', async () => {
  const pack = { v: PROMPT_VERSION, lang: 'en', question: 'q', notes: NOTES.map((text) => ({ text })) };
  for (const reason of ['guests', 'visitor']) {
    const seen = [];
    let asked = 0;
    await withFetch(async (url, init) => { seen.push(init.headers.authorization || null); return new Response(`event: error\ndata: {"reason":"${reason}"}\n\n`, { status: 429 }); }, async () => {
      const r = await writeAnswer(pack, { token: async () => { asked += 1; return 'a.b.c'; } });
      assert.equal(r.state, 'cap');
    });
    assert.deepEqual([seen, asked], [[null], 0], reason);
  }
});

test('with ask-share off one ceiling holds for everybody, and nobody is counted or looked up', async () => {
  const calls = [];
  const env = { ASK: fakeKV(), AI: fakeAI(calls), ASK_VISITOR_SECRET: 's', SUPABASE_URL: 'https://s.test', SUPABASE_ANON_KEY: 'k' };
  // More than the guests' share is used already, and it still answers.
  env.ASK.m.set(`n:${TODAY}`, String(CEILINGS.guest + 100));
  const urls = [];
  // A server of its own: the one above has counted the other tests' answers.
  const { onRequestPost: fresh } = await import('../functions/api/ask/answer.js?fresh');
  const post = (q, headers = {}) => ask(env, q, '10.77.0.1', headers, undefined, fresh);
  const { key } = await visitorKey({ ip: '10.77.0.1', day: TODAY, secret: 's' });
  env.ASK.m.set(key, String(VISITOR_CAP + 5));
  await withFetch(supabase(urls), async () => {
    const as = { authorization: `Bearer ${jwt({ role: 'authenticated', sub: 'pass-1' })}` };
    assert.equal((await post('past the share of a guest')).status, 200);
    assert.equal((await post('past the share of a visitor', as)).status, 200);
    env.ASK.m.set(`n:${TODAY}`, String(CEILINGS.free));
    assert.equal((await post('one too many', as)).reason, 'cap', 'a Pass goes no further than the rest');
  });
  assert.equal(env.ASK.m.get(key), String(VISITOR_CAP + 5), 'no visitor is counted');
  assert.deepEqual(urls, [], 'no account is asked for');
});
