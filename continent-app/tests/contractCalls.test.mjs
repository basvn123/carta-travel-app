// C4: the frontend to database gate (scripts/ci/contract.mjs) reads each call with every name it can have.
// Run: node --test tests/contractCalls.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { extractSupabaseCalls, validateDbContract } from "../scripts/ci/contract.mjs";

const read = (code) => extractSupabaseCalls(code, "x.js");
const tables = (code) => read(code).tables.map((t) => `${t.table}:${t.writeCols}`);

test("a table name that is one of a few literals is checked for each of them", () => {
  assert.deepEqual(tables("async function f() { for (const t of ['a_one', 'a_two']) { await supabase.from(t).delete().eq('id', 1); } }"), ["a_one:", "a_two:"]);
  assert.deepEqual(tables("const TABLE = { x: ['a_one', 'c'], y: ['a_two', 'd'] };\nfunction f(k) { const [t, col] = TABLE[k] || []; return supabase.from(t).insert({ name: 1 }); }"), ["a_one:name", "a_two:name"]);
  assert.deepEqual(tables("function f(k) { const t = k ? 'a_one' : 'a_two'; return supabase.from(t).insert({ name: 1 }); }"), ["a_one:name", "a_two:name"]);
  assert.deepEqual(tables("const n = async (t) => { return db.from(t).select('id'); };\nn('a_one'); n('a_two');"), ["a_one:", "a_two:"]);
});

test("a name that cannot be read is still a problem, also when only one of the ways is unknown", () => {
  for (const code of [
    "function f(t) { return supabase.from(t).select('id'); }",
    "const n = async (t) => { return db.from(t).select('id'); };\nn('a_one'); n(other);",
    "for (const t of list) { supabase.from(t).delete(); }",
    "for (const t of ['a_one', other]) { supabase.from(t).delete(); }",
    "function f(k) { const t = k ? 'a_one' : other(); return supabase.from(t).select('id'); }",
    "const TABLE = { x: ['a_one'], y: other };\nfunction f(k) { const [t] = TABLE[k]; return supabase.from(t).select('id'); }",
    "function f(k) { const fn = k ? 'a' : other; return supabase.rpc(fn, {}); }",
  ]) assert.equal(read(code).dynamic.length, 1, code);
});

test("a function that is one of two takes the arguments of its own side", () => {
  const { rpcs } = read("function f(k, id) { const fn = k === 'g' ? 'join_g' : 'join_c'; const args = k === 'g' ? { g: id } : { c: id }; return supabase.rpc(fn, args); }");
  assert.deepEqual(rpcs.map((r) => [r.fn, r.args]), [["join_g", ["g"]], ["join_c", ["c"]]]);
});

test("a row is the one in scope, with both its shapes, and grows only between its line and the call", () => {
  const code = `
    function a(token) { const row = { title: 1 }; if (token) row.invite_token = token; return supabase.from('trips').insert(row); }
    function b(o) { const row = o.when ? { start_date: 1 } : { place: 2 }; return supabase.from('options').insert(row); }
    function c() { return supabase.from('late').insert(LATE); }
    const LATE = { name: 1 };`.replace(/^ {4}/gm, "");
  assert.deepEqual(tables(code), ["trips:invite_token,title", "options:start_date,place", "late:name"]);
});

const catalogue = { functions: {}, relations: { members: { columns: new Set(["id", "who"]), colpriv: {}, priv: { authenticated: { select: true, insert: true, update: false, delete: true }, anon: {} } } } };
const problems = (code) => validateDbContract({ calls: [{ side: "app", ...read(code) }], catalogue, edgeFunctions: new Set() });

test("an upsert that skips what is there needs no UPDATE, one that writes over it does", () => {
  const up = (opt) => problems(`supabase.from('members').upsert({ id: 1, who: 2 }, { onConflict: 'id'${opt} });`);
  assert.deepEqual(up(", ignoreDuplicates: true"), []);
  assert.equal(up("").length, 1);
  assert.equal(up(", ignoreDuplicates: false").length, 1);
});

test("a wrong table behind such a name is caught", () => {
  assert.deepEqual(problems("for (const t of ['members', 'membres']) { supabase.from(t).delete().eq('id', 1); }"), ['x.js:1 uses table "membres", which no migration creates']);
});
