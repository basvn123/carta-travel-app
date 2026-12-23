/*
 * The held-out split and its pin (audit section 5.2 step 8).
 *
 * splitRows is deterministic: inside each stratum (the slice keys in `by`) the
 * rows are ordered by sha256 of their id and the first ones go to held-out.
 * It never moves a row already marked held-out back to dev.
 *
 * The pin (evals/golden/pins.json) holds the sha256 of heldout.json. A test
 * recomputes it, so a held-out change without a version bump fails.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { goldenDir, loadSurface, readJson, sha256Hex, sha256Lf, writeJson } from './rows.mjs';

export function splitRows(rows, { share = 0.2, by = ['country'] } = {}) {
  const strata = new Map();
  for (const r of rows) {
    const key = by.map((k) => r.slice?.[k] ?? '').join('|');
    if (!strata.has(key)) strata.set(key, []);
    strata.get(key).push(r);
  }
  const heldoutIds = new Set();
  for (const group of strata.values()) {
    const n = group.length;
    let target = Math.round(share * n);
    if (n >= 4) target = Math.max(1, target);
    const sticky = group.filter((r) => r.split === 'heldout');
    sticky.forEach((r) => heldoutIds.add(r.id));
    const need = Math.max(0, target - sticky.length);
    const order = group.filter((r) => r.split !== 'heldout').map((r) => [sha256Hex(r.id), r]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    order.slice(0, need).forEach(([, r]) => heldoutIds.add(r.id));
  }
  const out = rows.map((r) => ({ ...r, split: heldoutIds.has(r.id) ? 'heldout' : 'dev' }));
  return { dev: out.filter((r) => r.split === 'dev'), heldout: out.filter((r) => r.split === 'heldout') };
}

export const pinsPath = (dir = goldenDir()) => join(dir, 'pins.json');
export const readPins = (dir = goldenDir()) => (existsSync(pinsPath(dir)) ? readJson(pinsPath(dir)) : {});

export function heldoutSha(surface, dir = goldenDir()) {
  const p = join(dir, surface, 'heldout.json');
  return existsSync(p) ? sha256Lf(readFileSync(p)) : null;
}

/** null when the pin matches heldout.json, else the message the held-out test prints. */
export function checkPin(surface, dir = goldenDir()) {
  const pin = readPins(dir)[surface];
  const sha = heldoutSha(surface, dir);
  if (!sha) return `held-out set ${surface} has no heldout.json`;
  if (!pin) return `held-out set ${surface} is not pinned: run cli.mjs pin ${surface}`;
  if (pin.heldout_sha256 !== sha) return `held-out set ${surface} changed without a version bump: bump pins.json version and re-pin`;
  const rows = loadSurface(surface, dir).heldout?.rows?.length ?? 0;
  if (pin.rows !== rows) return `held-out set ${surface} has ${rows} rows, the pin says ${pin.rows}`;
  return null;
}

/**
 * Re-pin a surface. When heldout.json differs from the pin the version goes up
 * by one (in pins.json, set.json and heldout.json) before the sha is taken.
 */
export function pinSurface(surface, dir = goldenDir()) {
  const pins = readPins(dir);
  const s = loadSurface(surface, dir);
  if (!s.heldout) throw new Error(`${surface}: no heldout.json to pin`);
  const was = pins[surface];
  let version = was?.version ?? s.heldout.version ?? 1;
  let bumped = false;
  if (was && was.heldout_sha256 !== heldoutSha(surface, dir)) { version = was.version + 1; bumped = true; }
  if (s.heldout.version !== version || (s.set && s.set.version !== version)) {
    s.heldout.version = version;
    writeJson(s.heldoutPath, s.heldout);
    if (s.set) { s.set.version = version; writeJson(s.setPath, s.set); }
  }
  pins[surface] = { version, heldout_sha256: heldoutSha(surface, dir), rows: s.heldout.rows.length };
  writeFileSync(pinsPath(dir), `${JSON.stringify(Object.fromEntries(Object.entries(pins).sort(([a], [b]) => (a < b ? -1 : 1))), null, 2)}\n`);
  return { surface, version, bumped, ...pins[surface] };
}

/** Re-split a surface's rows (dev and held-out together), write both files, re-pin. */
export function splitSurface(surface, dir = goldenDir(), opts = {}) {
  const s = loadSurface(surface, dir);
  const set = s.set || { surface, version: 1, about: opts.about || `Golden rows for ${surface}.`, rows: [] };
  const heldout = s.heldout || { surface, version: set.version, about: set.about, rows: [] };
  const { dev, heldout: held } = splitRows([...set.rows, ...heldout.rows], opts);
  writeJson(s.setPath, { ...set, rows: dev });
  writeJson(s.heldoutPath, { ...heldout, rows: held });
  return pinSurface(surface, dir);
}
