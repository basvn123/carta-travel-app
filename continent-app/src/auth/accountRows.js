/**
 * The rows of account_things on their way in and out (ROADMAP D15; pure, used
 * by accountThingsCloud.js).
 *
 * A followed price or a kept trip can carry a place in its item_id, half
 * of the row's own key. The page reads the kept page's id; `stored` remembers
 * under which ids the account holds the thing, so a later change or removal
 * reaches those rows and an old row never comes back.
 */
import { resolvePlaceText } from '../lib/placeAlias.js';
import { settlePlaces } from '../lib/placeSettle.js';

const stored = new Map(); // `kind|resolved id` -> [ids as stored]

/** The account's rows with retired places resolved: one row a thing. */
export function settleRows(rows, seen = stored) {
  const out = [];
  const at = new Map();
  seen.clear(); // each read is the whole account, and the last one may be another's
  for (const raw of rows || []) {
    const id = resolvePlaceText(raw.item_id);
    const row = { ...raw, item_id: id, body: settlePlaces(raw.body) };
    const key = `${raw.kind}|${id}`;
    const had = at.get(key);
    if (id !== raw.item_id || had) {
      seen.set(key, [...new Set([...(seen.get(key) || []), ...(had ? [had.id] : []), raw.item_id])]);
    }
    if (!had) { at.set(key, { i: out.length, id: raw.item_id }); out.push(row); continue; }
    out[had.i] = sameThing(out[had.i], row);
  }
  return out;
}

/** Kept under both pages: still kept when one of them is, the newer copy
 *  counts, and the prices followed under both stay. */
function sameThing(a, b) {
  if (Boolean(a.deleted_at) !== Boolean(b.deleted_at)) return a.deleted_at ? b : a;
  const row = Date.parse(b.updated_at) > Date.parse(a.updated_at) ? b : a;
  const pts = new Map([a, b].flatMap((x) => x.body?.pts || []).map((p) => [`${p.at}|${p.eur}`, p]));
  if (row.deleted_at || !pts.size) return row;
  return { ...row, body: { ...row.body, pts: [...pts.values()].sort((x, y) => Date.parse(x.at) - Date.parse(y.at)) } };
}

/** The rows to write, back under the ids the account holds them by. */
export const storedRows = (rows, seen = stored) => rows.flatMap((r) => (seen.get(`${r.kind}|${r.item_id}`) || [r.item_id])
  .map((id) => ({ ...r, item_id: id })));
