import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const SCHEMA = readFileSync(new URL("../../workers/flight-sweep/schema.sql", import.meta.url), "utf8");

/** The part of D1 the sweep uses, on SQLite. */
export function d1() {
  const db = new DatabaseSync(":memory:");
  db.exec(SCHEMA);
  const prepare = (sql) => {
    let args = [];
    const run = (m) => db.prepare(sql)[m](...args);
    const s = {
      bind: (...a) => { args = a; return s; },
      first: async (col) => { const r = run("get"); return r == null ? null : col ? r[col] : r; },
      all: async () => ({ results: run("all") }),
      run: async () => run("run"),
      exec: () => run("run"),
    };
    return s;
  };
  // As on D1: all of a batch, or nothing.
  const batch = async (list) => {
    db.exec("BEGIN");
    try { list.forEach((s) => s.exec()); db.exec("COMMIT"); } catch (e) { db.exec("ROLLBACK"); throw e; }
  };
  return { db, DB: { prepare, batch } };
}
