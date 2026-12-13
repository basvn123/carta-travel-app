/**
 * chatMock.js, the group chat's part of the ?friendsmock seam (K1, Friends
 * round 5, lane C) and the stand-in the tests use. Display only, behind
 * E2E_SEAMS like the rest of the seam (useCircleChat.js decides).
 *
 * createMemoryClient answers the few Supabase calls circleChat.js makes
 * (from().select/insert/delete with eq, neq, lt, gt, in, order, limit,
 * single, and storage.from().upload/createSignedUrls/remove) from tables in
 * memory, with 087's rules: you write as yourself, you delete only your own,
 * a card is never deleted, one heart a person. A table set to null is
 * missing (PGRST205), as before 087 is applied.
 *
 *   ?friendsmock               Familie and Unif with moved notes, cards, an album and hearts
 *   ?friendsmock=nochat        087 not applied: the chat runs on 086's notes
 *   ?friendsmock=hubnew        Unif and Zeilweek have nothing yet (the empty chat)
 */

// The catalogue's own licensed photos (Wikimedia, as the app shows them),
// standing in for photos the group took.
const PHOTO = {
  goa: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0d/Piazza_de_Ferrari%2C_Genoa.jpg/960px-Piazza_de_Ferrari%2C_Genoa.jpg',
  kot: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/26/20090719_Crkva_Gospa_od_Zdravlja_Kotor_Bay_Montenegro.jpg/960px-20090719_Crkva_Gospa_od_Zdravlja_Kotor_Bay_Montenegro.jpg',
  lis: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f2/Lisboa_-_Portugal_%2852597836992%29.jpg/960px-Lisboa_-_Portugal_%2852597836992%29.jpg',
  spu: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Split_080620-133710-IMG_0968x.jpg/960px-Split_080620-133710-IMG_0968x.jpg',
  dbv: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/67/The_walls_of_the_fortress_and_View_of_the_old_city._panorama.jpg/960px-The_walls_of_the_fortress_and_View_of_the_old_city._panorama.jpg',
  opo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e5/Puente_Don_Luis_I%2C_Oporto%2C_Portugal%2C_2012-05-09%2C_DD_13.JPG/960px-Puente_Don_Luis_I%2C_Oporto%2C_Portugal%2C_2012-05-09%2C_DD_13.JPG',
};

let seq = 0;
const nextId = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;

function query(db, table) {
  const st = { op: 'select', filters: [], order: null, limit: null, count: null, head: false, single: false, row: null };
  const b = {
    select(_cols, opts) { if (st.op === 'select') { st.count = opts?.count || null; st.head = !!opts?.head; } return b; },
    insert(row) { st.op = 'insert'; st.row = row; return b; },
    delete() { st.op = 'delete'; return b; },
    eq(k, v) { st.filters.push((r) => r[k] === v); return b; },
    neq(k, v) { st.filters.push((r) => r[k] !== v); return b; },
    lt(k, v) { st.filters.push((r) => Date.parse(r[k]) < Date.parse(v)); return b; },
    gt(k, v) { st.filters.push((r) => Date.parse(r[k]) > Date.parse(v)); return b; },
    in(k, vs) { st.filters.push((r) => vs.includes(r[k])); return b; },
    order(k, { ascending = true } = {}) { st.order = [k, ascending]; return b; },
    limit(n) { st.limit = n; return b; },
    single() { st.single = true; return b; },
    then(ok, fail) { return Promise.resolve().then(() => run(db, table, st)).then(ok, fail); },
  };
  return b;
}

function run(db, table, st) {
  db.calls.push({ table, op: st.op, row: st.row });
  const rows = db.tables[table];
  if (rows === null || rows === undefined) {
    return { data: null, error: { code: 'PGRST205', message: `Could not find the table 'public.${table}' in the schema cache` } };
  }
  const match = (r) => st.filters.every((f) => f(r));
  if (st.op === 'insert') {
    const row = { ...st.row };
    if (table === 'circle_reactions') {
      row.user_id = row.user_id || db.me;
      if (rows.some((r) => r.message_id === row.message_id && r.user_id === row.user_id)) {
        return { data: null, error: { code: '23505', message: 'duplicate key value' } };
      }
    } else {
      row.id = row.id || nextId();
      row.author = row.author || db.me;
      row.kind = table === 'circle_messages' ? (row.kind || 'text') : row.kind;
    }
    row.created_at = row.created_at || new Date(db.now()).toISOString();
    rows.push(row);
    return { data: st.single ? { ...row } : [{ ...row }], error: null };
  }
  if (st.op === 'delete') {
    // RLS as 087 and 086 write it: your own only, never a card.
    const mine = (r) => (table === 'circle_reactions' ? r.user_id === db.me : r.author === db.me && r.kind !== 'proposal');
    const gone = rows.filter((r) => match(r) && mine(r));
    db.tables[table] = rows.filter((r) => !gone.includes(r));
    if (table === 'circle_messages') {
      const ids = gone.map((r) => r.id);
      db.tables.circle_reactions = (db.tables.circle_reactions || []).filter((r) => !ids.includes(r.message_id));
    }
    return { data: null, error: null };
  }
  let out = rows.filter(match);
  const count = out.length;
  if (st.order) {
    const [k, asc] = st.order;
    out = [...out].sort((a, b) => (Date.parse(a[k]) - Date.parse(b[k])) * (asc ? 1 : -1));
  }
  if (st.limit != null) out = out.slice(0, st.limit);
  if (st.head) return { data: null, error: null, count };
  return { data: out.map((r) => ({ ...r })), error: null, count: st.count ? count : null };
}

/** A memory stand-in for the Supabase client: { from, storage, tables, files, calls }. */
export function createMemoryClient({ me, tables = {}, files = {}, now = () => Date.now() } = {}) {
  const db = {
    me, now, calls: [],
    tables: {
      circle_messages: tables.circle_messages === null ? null : [...(tables.circle_messages || [])],
      circle_reactions: tables.circle_reactions === null ? null : [...(tables.circle_reactions || [])],
      circle_notes: tables.circle_notes === null ? null : [...(tables.circle_notes || [])],
    },
    files: { ...files },
  };
  db.from = (table) => query(db, table);
  db.storage = {
    from: () => ({
      async upload(path, blob) {
        db.calls.push({ table: 'storage', op: 'upload', path });
        if (db.files[path]) return { data: null, error: { message: 'The resource already exists' } };
        const url = typeof URL !== 'undefined' && URL.createObjectURL && typeof Blob !== 'undefined' && blob instanceof Blob
          ? URL.createObjectURL(blob) : `memory:${path}`;
        db.files[path] = url;
        return { data: { path }, error: null };
      },
      async createSignedUrls(paths) {
        return { data: paths.map((p) => (db.files[p] ? { path: p, signedUrl: db.files[p], error: null } : { path: p, signedUrl: null, error: 'not found' })), error: null };
      },
      async remove(paths) {
        db.calls.push({ table: 'storage', op: 'remove', paths });
        for (const p of paths) delete db.files[p];
        return { data: [], error: null };
      },
    }),
  };
  return db;
}

const at = (iso) => `${iso}:00Z`;

/** The seam's chat for the friends fixture (circleMock.js's groups and members). */
export function mockChatSeed(variant, me) {
  const notes = [
    { id: 'n-1', circle_id: 'c-family', step: 'where', author: 'u-sam', body: 'Lissabon in juli is warm, maar de avonden aan de rivier zijn het waard.', created_at: at('2026-12-10T19:12') },
    { id: 'n-2', circle_id: 'c-unif', step: 'where', author: 'u-jo', body: 'Kotor alleen als we een auto huren.', created_at: at('2026-12-11T08:40') },
  ];
  const files = {};
  const photo = (id, circle, author, key, time) => {
    const path = `${circle}/0000${id}-0000-4000-8000-00000000${key.padStart(4, '0')}.jpg`;
    files[path] = PHOTO[key] || PHOTO.goa;
    return { id, circle_id: circle, author, created_at: at(time), kind: 'photo', photo_path: path };
  };
  const card = (id, circle, author, place, time) => ({ id, circle_id: circle, author, created_at: at(time), kind: 'proposal', place_id: place });
  const text = (id, circle, author, body, time, step = null) => ({ id, circle_id: circle, author, created_at: at(time), kind: 'text', body, step });
  const family = [
    card('m-f1', 'c-family', 'u-sam', 'LIS', '2026-09-02T10:00'),
    card('m-f2', 'c-family', 'u-ana', 'SPU', '2026-09-03T10:00'),
    photo('m-f3', 'c-family', 'u-sam', 'lis', '2026-09-20T18:30'),
    photo('m-f4', 'c-family', 'u-mama', 'opo', '2026-09-20T18:31'),
    card('m-f5', 'c-family', 'u-mama', 'gem:kotor', '2026-12-04T10:00'),
    { ...notes[0], kind: 'text' },
    photo('m-f6', 'c-family', 'u-ana', 'dbv', '2026-12-12T11:02'),
    photo('m-f7', 'c-family', 'u-ana', 'goa', '2026-12-12T11:03'),
    text('m-f8', 'c-family', 'u-ana', 'Genua in december, is het daar niet te koud?', '2026-12-12T11:05'),
    photo('m-f9', 'c-family', 'u-sam', 'kot', '2026-12-13T09:10'),
    text('m-f10', 'c-family', me, 'Tien graden, en Kotor is goedkoper dan Split.', '2026-12-13T09:20'),
  ];
  const unif = variant === 'hubnew' ? [] : [
    card('m-u1', 'c-unif', 'u-sam', 'SPU', '2026-10-02T10:00'),
    card('m-u2', 'c-unif', 'u-jo', 'gem:kotor', '2026-10-03T10:00'),
    card('m-u3', 'c-unif', 'u-lea', 'SVQ', '2026-10-04T10:00'),
    card('m-u4', 'c-unif', 'u-ana', 'NAP', '2026-10-05T10:00'),
    { ...notes[1], kind: 'text' },
    text('m-u5', 'c-unif', 'u-sam', 'Split heeft de beste vlucht vanaf Brussel.', '2026-12-12T20:15'),
  ];
  const hearts = [
    { message_id: 'm-f5', user_id: 'u-ana', kind: 'heart', created_at: at('2026-12-12T11:00') },
    { message_id: 'm-f5', user_id: 'u-sam', kind: 'heart', created_at: at('2026-12-12T11:01') },
    { message_id: 'm-f8', user_id: me, kind: 'heart', created_at: at('2026-12-13T09:19') },
  ];
  if (variant === 'nochat') {
    return { tables: { circle_messages: null, circle_reactions: null, circle_notes: notes }, files: {} };
  }
  return { tables: { circle_messages: [...family, ...unif], circle_reactions: hearts, circle_notes: notes }, files };
}
