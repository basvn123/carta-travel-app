// K1 Friends round 5, lane C (owner note 67i, comp v13 board I): a group's
// one chat (src/together/circle/circleChat.js) against the memory client of
// chatMock.js, which keeps 087's rules. Covers paging, hearts, the album and
// its signed URLs, deleting, the fallback onto 086's notes when 087 is not
// live, the unread count, and how messages group into runs.
// Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createCircleChat, groupMessages, countUnread, readSeen, writeSeen, fitWithin, isMissingTable, originOf,
  CHAT_PAGE, SEEN_KEY,
} from '../src/together/circle/circleChat.js';
import { createMemoryClient, mockChatSeed } from '../src/together/circle/chatMock.js';

const ME = 'u-me';
const C = 'c-1';
// Noon UTC, so the grouping's local days hold in any time zone from -11 to +11.
const iso = (min) => new Date(Date.UTC(2026, 11, 13, 12, 0) + min * 60000).toISOString();
const msg = (id, author, min, extra = {}) => ({ id, circle_id: C, author, created_at: iso(min), kind: 'text', body: `m ${id}`, ...extra });

function setup(tables, files) {
  const db = createMemoryClient({ me: ME, tables, files });
  const api = createCircleChat({ getClient: async () => db });
  return { db, api };
}

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test('load: the newest page first, handed back oldest first, and paging back', async () => {
  const rows = Array.from({ length: CHAT_PAGE + 5 }, (_, i) => msg(`m${i}`, i % 2 ? 'u-ana' : ME, i));
  const { api } = setup({ circle_messages: rows, circle_reactions: [] });
  const one = await api.load(C, { me: ME });
  assert.equal(one.mode, 'chat');
  assert.equal(one.messages.length, CHAT_PAGE);
  assert.equal(one.hasMore, true);
  assert.equal(one.messages[0].id, 'm5');
  assert.equal(one.messages.at(-1).id, `m${CHAT_PAGE + 4}`);
  const two = await api.load(C, { me: ME, before: one.messages[0].createdAt });
  assert.deepEqual(two.messages.map((m) => m.id), ['m0', 'm1', 'm2', 'm3', 'm4']);
  assert.equal(two.hasMore, false);
  assert.equal(api.mode(), 'chat');
});

test('hearts: counted per message, with your own marked; give, take back, give twice', async () => {
  const { api } = setup({
    circle_messages: [msg('a', 'u-ana', 1), msg('b', ME, 2)],
    circle_reactions: [{ message_id: 'a', user_id: 'u-sam' }, { message_id: 'a', user_id: ME }, { message_id: 'b', user_id: 'u-ana' }],
  });
  let r = await api.load(C, { me: ME });
  assert.deepEqual(r.hearts, { a: { n: 2, mine: true }, b: { n: 1, mine: false } });
  await api.unheart('a', ME);
  await api.heart('b');
  await api.heart('b'); // already given: no error, the same end state
  r = await api.load(C, { me: ME });
  assert.deepEqual(r.hearts, { a: { n: 1, mine: false }, b: { n: 2, mine: true } });
});

test('send text: trimmed, at most 2000 characters, written as you', async () => {
  const { api, db } = setup({ circle_messages: [], circle_reactions: [] });
  await api.load(C, { me: ME });
  const m = await api.sendText(C, '  Genua?  ');
  assert.equal(m.body, 'Genua?');
  assert.equal(m.author, ME);
  assert.equal(m.kind, 'text');
  await assert.rejects(api.sendText(C, '   '), /bad_body/);
  await assert.rejects(api.sendText(C, 'x'.repeat(2001)), /bad_body/);
  assert.equal(db.tables.circle_messages.length, 1);
});

test('photo: uploaded into the group folder, then posted; a failed post takes the file back', async () => {
  const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
  const db = createMemoryClient({ me: ME, tables: { circle_messages: [], circle_reactions: [] } });
  const api = createCircleChat({ getClient: async () => db, newId: () => ids.shift() });
  await api.load(C, { me: ME });
  const m = await api.sendPhoto(C, new Blob([new Uint8Array(10)], { type: 'image/jpeg' }));
  assert.equal(m.kind, 'photo');
  assert.equal(m.photoPath, `${C}/11111111-1111-4111-8111-111111111111.jpg`);
  assert.ok(db.files[m.photoPath]);
  const album = await api.album(C);
  assert.equal(album.count, 1);
  assert.equal(album.photos[0].id, m.id);

  // The next insert fails: the uploaded file must go again.
  const from = db.from;
  db.from = (t) => {
    const q = from(t);
    if (t !== 'circle_messages') return q;
    const insert = q.insert;
    q.insert = (row) => { insert(row); return { select: () => ({ single: async () => ({ data: null, error: { code: '42501', message: 'rls' } }) }) }; };
    return q;
  };
  await assert.rejects(api.sendPhoto(C, new Blob([new Uint8Array(10)])));
  db.from = from;
  assert.equal(db.files[`${C}/22222222-2222-4222-8222-222222222222.jpg`], undefined);
  await assert.rejects(api.sendPhoto(C, { size: 4 * 1024 * 1024 }), /too_big/);
});

test('remove: your own goes (a photo with its file), a card never', async () => {
  const path = `${C}/33333333-3333-4333-8333-333333333333.jpg`;
  const { api, db } = setup({
    circle_messages: [
      msg('t', ME, 1), { id: 'p', circle_id: C, author: ME, created_at: iso(2), kind: 'photo', photo_path: path },
      { id: 'k', circle_id: C, author: ME, created_at: iso(3), kind: 'proposal', place_id: 'LIS' }, msg('o', 'u-ana', 4),
    ],
    circle_reactions: [{ message_id: 't', user_id: 'u-ana' }],
  }, { [path]: 'memory:p' });
  const r = await api.load(C, { me: ME });
  const by = Object.fromEntries(r.messages.map((m) => [m.id, m]));
  await api.remove(by.t);
  await api.remove(by.p);
  await assert.rejects(api.remove(by.k), /not_yours/);
  await api.remove(by.o); // RLS: someone else's matches no row
  assert.deepEqual(db.tables.circle_messages.map((m) => m.id).sort(), ['k', 'o']);
  assert.equal(db.files[path], undefined);
  assert.equal(db.tables.circle_reactions.length, 0);
});

test('signed URLs: asked once, then kept until five minutes before they end', async () => {
  let clock = 0;
  const path = `${C}/44444444-4444-4444-8444-444444444444.jpg`;
  const db = createMemoryClient({ me: ME, tables: { circle_messages: [] }, files: { [path]: 'https://signed/1' } });
  let asked = 0;
  const from = db.storage.from;
  db.storage.from = (b) => { const s = from(b); const sign = s.createSignedUrls; s.createSignedUrls = (p, ttl) => { asked += 1; return sign(p, ttl); }; return s; };
  const api = createCircleChat({ getClient: async () => db, now: () => clock });
  assert.deepEqual(await api.signedUrls([path, path, null]), { [path]: 'https://signed/1' });
  clock = 50 * 60 * 1000;
  await api.signedUrls([path]);
  assert.equal(asked, 1);
  clock = 56 * 60 * 1000;
  await api.signedUrls([path]);
  assert.equal(asked, 2);
});

test('fallback: without 087 the chat runs on the notes, detected once', async () => {
  const notes = [
    { id: 'n1', circle_id: C, step: 'where', author: 'u-ana', body: 'Te koud?', created_at: iso(1) },
    { id: 'n2', circle_id: C, step: 'who', author: ME, body: 'Ik ga mee', created_at: iso(2) },
    { id: 'n3', circle_id: 'c-2', step: 'who', author: ME, body: 'Elders', created_at: iso(3) },
  ];
  const { api, db } = setup({ circle_messages: null, circle_reactions: null, circle_notes: notes });
  const r = await api.load(C, { me: ME });
  assert.equal(r.mode, 'notes');
  assert.deepEqual(r.messages.map((m) => [m.id, m.kind, m.step]), [['n1', 'text', 'where'], ['n2', 'text', 'who']]);
  assert.deepEqual(r.hearts, {});
  assert.equal(api.mode(), 'notes');
  await api.load(C, { me: ME });
  assert.equal(db.calls.filter((x) => x.table === 'circle_messages').length, 1, 'the missing table is asked about once');
  // A new message is a note at the step the chat came from, else 'who'.
  const a = await api.sendText(C, 'Vanuit Waar', { step: 'where' });
  const b = await api.sendText(C, 'Vanuit de groep', { step: 'hub' });
  assert.deepEqual([a.step, b.step], ['where', 'who']);
  assert.equal(db.tables.circle_notes.length, 5);
  await assert.rejects(api.sendText(C, 'x'.repeat(1001)), /bad_body/);
  // No album and no hearts.
  assert.deepEqual(await api.album(C), { count: 0, photos: [] });
  await assert.rejects(api.heart('n1'), /no_hearts/);
  await assert.rejects(api.sendPhoto(C, new Blob(['x'])), /no_album/);
  // Your own note can still be deleted.
  await api.remove({ id: 'n2', kind: 'text' });
  assert.ok(!db.tables.circle_notes.some((n) => n.id === 'n2'));
  // The unread count reads the notes too.
  assert.equal(await api.unreadCount(C, ME, ''), 1);
});

test('fallback: the words of a missing relation count too, and without 086 there is no chat', async () => {
  assert.ok(isMissingTable({ code: 'PGRST205' }));
  assert.ok(isMissingTable({ code: '42P01' }));
  assert.ok(isMissingTable({ message: 'relation "public.circle_messages" does not exist' }));
  assert.ok(!isMissingTable({ code: '42501', message: 'permission denied' }));
  assert.ok(!isMissingTable(null));
  const { api } = setup({ circle_messages: null, circle_reactions: null, circle_notes: null });
  const r = await api.load(C, { me: ME });
  assert.equal(r.mode, 'none');
  assert.equal(api.mode(), 'none');
  await assert.rejects(api.sendText(C, 'hoi'), /no_chat/);
  assert.equal(await api.unreadCount(C, ME, ''), 0);
});

test('fallback: the seam without 087 (?friendsmock=nochat) shows the fixture notes', async () => {
  const db = createMemoryClient({ me: ME, ...mockChatSeed('nochat', ME) });
  const api = createCircleChat({ getClient: async () => db });
  const r = await api.load('c-family', { me: ME });
  assert.equal(r.mode, 'notes');
  assert.equal(r.messages.length, 1);
  assert.equal(r.messages[0].step, 'where');
});

test('the seam chat: Familie has cards, an album and hearts', async () => {
  const db = createMemoryClient({ me: ME, ...mockChatSeed(null, ME) });
  const api = createCircleChat({ getClient: async () => db });
  const r = await api.load('c-family', { me: ME });
  assert.equal(r.mode, 'chat');
  assert.ok(r.messages.some((m) => m.kind === 'proposal' && m.placeId === 'gem:kotor'));
  assert.deepEqual(r.hearts['m-f5'], { n: 2, mine: false });
  const album = await api.album('c-family');
  assert.equal(album.count, 5);
  const urls = await api.signedUrls(album.photos.map((p) => p.photoPath));
  assert.equal(Object.keys(urls).length, 5);
  const empty = createCircleChat({ getClient: async () => createMemoryClient({ me: ME, ...mockChatSeed('hubnew', ME) }) });
  assert.equal((await empty.load('c-unif', { me: ME })).messages.length, 0);
});

test('unread: the seen time moves forward only; others\' messages after it count', async () => {
  const store = memoryStorage();
  assert.equal(readSeen(store, C), '');
  assert.equal(writeSeen(store, C, iso(10)), true);
  assert.equal(writeSeen(store, C, iso(5)), false);
  assert.equal(readSeen(store, C), iso(10));
  assert.equal(writeSeen(store, 'c-2', iso(1)), true);
  assert.deepEqual(Object.keys(JSON.parse(store.getItem(SEEN_KEY))).sort(), [C, 'c-2']);
  const list = [msg('a', 'u-ana', 8), msg('b', 'u-ana', 11), msg('c', ME, 12), msg('d', 'u-sam', 13)].map((r) => ({ author: r.author, createdAt: r.created_at }));
  assert.equal(countUnread(list, ME, readSeen(store, C)), 2);
  assert.equal(countUnread(list, ME, ''), 3, 'never seen: every message from others');
  // A broken store reads as never seen and does not throw.
  assert.equal(readSeen({ getItem: () => '{bad' }, C), '');

  const { api } = setup({ circle_messages: [msg('a', 'u-ana', 8), msg('b', 'u-ana', 11), msg('c', ME, 12)], circle_reactions: [] });
  assert.equal(await api.unreadCount(C, ME, iso(10)), 1);
  assert.equal(await api.unreadCount(C, ME, ''), 2);
  assert.equal(await api.unreadCount(C, '', ''), 0);
});

test('grouping: one person in a row is one run; a gap, another origin, a card or a new day breaks it', () => {
  const at = (min) => iso(min);
  const list = [
    { id: '1', author: 'u-ana', createdAt: at(0), kind: 'text' },
    { id: '2', author: 'u-ana', createdAt: at(2), kind: 'text' },
    { id: '3', author: 'u-ana', createdAt: at(30), kind: 'text' }, // gap
    { id: '4', author: 'u-ana', createdAt: at(31), kind: 'text', step: 'where' }, // a moved note
    { id: '5', author: 'u-ana', createdAt: at(32), kind: 'proposal', placeId: 'LIS' }, // a card stands alone
    { id: '6', author: 'u-ana', createdAt: at(33), kind: 'text' },
    { id: '7', author: ME, createdAt: at(34), kind: 'text' },
    { id: '8', author: ME, createdAt: at(35), kind: 'photo' },
    { id: '9', author: ME, createdAt: at(60 * 24 + 1), kind: 'text' }, // the next day
  ];
  const g = groupMessages(list, ME);
  const shape = g.map((x) => (x.type === 'day' ? 'day' : `${x.author}:${x.messages.map((m) => m.id).join('')}${x.origin ? `@${x.origin}` : ''}`));
  assert.deepEqual(shape, ['day', 'u-ana:12', 'u-ana:3', 'u-ana:4@where', 'u-ana:5@where', 'u-ana:6', 'u-me:78', 'day', 'u-me:9']);
  assert.equal(g.find((x) => x.type === 'run' && x.author === ME).mine, true);
  assert.equal(originOf({ kind: 'proposal' }), 'where');
  assert.deepEqual(groupMessages([], ME), []);
});

test('photo size: the long edge goes to 1600, a small photo stays as it is', () => {
  assert.deepEqual(fitWithin(4032, 3024), { w: 1600, h: 1200 });
  assert.deepEqual(fitWithin(3024, 4032), { w: 1200, h: 1600 });
  assert.deepEqual(fitWithin(800, 600), { w: 800, h: 600 });
});
