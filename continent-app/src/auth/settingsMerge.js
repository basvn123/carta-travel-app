/**
 * One settings key of the account, merged three ways (J-10, I5): `base` is what this device and the account last had in
 * common, `mine` is what stands here now, `theirs` is what the account holds now.
 *
 * `choices` is one key that holds the party, the bed, the origin and the dates, and the starred things are one list. Sent
 * whole, a tab from last week put its old party back by picking other dates. Merged by part, only what changed here
 * moves, and a part nobody touched here stays as the other device left it.
 *
 * Where both sides changed the same part, `mineWins(part)` decides, by the age of that part (settingsPush.js). The part is
 * the one directly under the key, as the account keeps its times: `taste` for a taste answer, `lists` for a saved list,
 * and none for a setting that is one value. Pure.
 */
import { readFavList, writeFavList } from '../lib/favorites.js';
import { mergePassport } from '../lib/passport.js';
import { mergeSavedLists } from '../lib/savedLists.js';
import { normalizeTaste, sameTaste } from '../lib/taste.js';
import { mergeStylesForLink, normalizeStyles } from '../lib/travelStyles.js';

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const object = (v) => (isObject(v) ? v : {});
const array = (v) => (Array.isArray(v) ? v : []);

/** A value as text with its keys sorted: Postgres hands jsonb back in its own key order, which is not a change. */
export const textOf = (v) => JSON.stringify(v, (_k, x) => (isObject(x)
  ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
export const same = (a, b) => textOf(a) === textOf(b);

/** One value that is not looked into. `undefined` is "not there", so a removal travels like any other change. */
const pick = (base, mine, theirs, mineWins) => (same(mine, base) ? theirs : (same(theirs, base) || mineWins()) ? mine : theirs);

/** An object, part by part; `inner` names the parts with a merge of their own, all answered as the part they sit in. */
function parts(base, mine, theirs, mineWins, inner = {}) {
  const [b, m, t] = [object(base), object(mine), object(theirs)];
  const out = {};
  for (const k of new Set([...Object.keys(t), ...Object.keys(m), ...Object.keys(b)])) {
    const v = (inner[k] || pick)(b[k], m[k], t[k], () => mineWins(k));
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/** A list of plain values: the account's, less what was taken out here, plus what was added here. */
function list(base, mine, theirs) {
  const [b, m, t] = [array(base), array(mine), array(theirs)];
  return [...t.filter((x) => m.includes(x) || !b.includes(x)), ...m.filter((x) => !b.includes(x) && !t.includes(x))];
}

/** A list of things with an id. The order is the account's, unless this device moved something. */
function byId(base, mine, theirs, mineWins, inner = pick) {
  const map = (l) => Object.fromEntries(array(l).map((x) => [x.id, x]));
  const [b, m, t] = [map(base), map(mine), map(theirs)];
  const each = Object.fromEntries(Object.keys({ ...b, ...m, ...t }).map((id) => [id, inner]));
  const out = Object.values(parts(b, m, t, mineWins, each));
  const [was, is] = [Object.keys(b).filter((id) => id in m), Object.keys(m).filter((id) => id in b)];
  if (same(was, is)) return out;
  const place = (x) => (x.id in m ? is.indexOf(x.id) : is.length);
  return out.sort((x, y) => place(x) - place(y));
}

function taste(base, mine, theirs, mineWins) {
  if (same(mine, base)) return theirs;
  const out = normalizeTaste(parts(normalizeTaste(base), normalizeTaste(mine), normalizeTaste(theirs), mineWins, { asked: parts }));
  return sameTaste(out, theirs) ? theirs : out;
}

function styles(base, mine, theirs, mineWins) {
  if (same(mine, base)) return theirs;
  const [b, m, t] = [normalizeStyles(base), normalizeStyles(mine), normalizeStyles(theirs)];
  // The base's own word for the active style, which may be one only this device has (baseForLink).
  const active = pick(base?.active ?? b.active, m.active, t.active, mineWins);
  const out = normalizeStyles({ list: byId(b.list, m.list, t.list, mineWins), active });
  return same(out, t) ? theirs : out;
}

const savedList = (base, mine, theirs, mineWins) => (mine && theirs
  ? parts(base, mine, theirs, mineWins, { keys: list }) : pick(base, mine, theirs, mineWins));

/** What a save cost belongs with when it was saved, so two devices' records of one save join by savedLists' own rule. */
const saveRecord = (base, mine, theirs, mineWins) => (!mine || !theirs || same(mine, base) || same(theirs, base)
  ? pick(base, mine, theirs, mineWins) : mergeSavedLists({ meta: { x: mine } }, { meta: { x: theirs } }).meta.x);

function savedLists(base, mine, theirs, mineWins) {
  const [b, m, t] = [object(base), object(mine), object(theirs)];
  const each = Object.fromEntries(Object.keys({ ...b.meta, ...m.meta, ...t.meta }).map((k) => [k, saveRecord]));
  return {
    lists: byId(b.lists, m.lists, t.lists, () => mineWins('lists'), savedList),
    meta: parts(b.meta, m.meta, t.meta, () => mineWins('meta'), each),
  };
}

// An account from before the shortlist grew past places holds bare ids, so both sides are read as keys first.
const favKeys = (v) => writeFavList(readFavList(v));

/** The keys that are looked into. Every other setting is one value: a sort order, a filter, a language. */
const BY_PART = {
  choices: (b, m, t, w) => parts(b, m, t, w, { taste, travel_styles: styles }),
  favorites: (b, m, t) => list(favKeys(b), m, favKeys(t)),
  visitedCountries: list,
  savedLists,
  passport: (_b, m, t) => mergePassport(m, t),
};
export const isByPart = (key) => key in BY_PART;

export function mergeSetting(key, base, mine, theirs, mineWins) {
  if (same(mine, base)) return theirs;
  return (BY_PART[key] || pick)(base, mine, theirs, mineWins);
}

/** No time to go by: what this device changed is what is asked for. */
export const always = () => true;

/**
 * What of an earlier change, `then`, still stands `now`: a part that is back at `base` was taken back, so it was never a
 * change for the account. Told by the merge itself, so a part means the same here as there.
 */
export function withoutTakenBack(then, now, base) {
  return Object.fromEntries(Object.entries(then).map(([key, was]) => {
    if (was === undefined || same(was, now[key])) return [key, was];
    const back = mergeSetting(key, now[key], base[key], was, always); // `was` where it was taken back, `base` elsewhere
    return [key, mergeSetting(key, back, was, base[key], always)];
  }));
}

/**
 * What a visit that a shared link drives has in common with the account. The link's party, bed and dates are not the
 * traveller's own, so they count as known and are not sent. The taste, the styles and the passport are the traveller's:
 * there the account's copy counts, so what only this device knew still goes up.
 */
export function baseForLink(opened, account, { e9 = false } = {}) {
  const choices = object(opened?.choices);
  const theirs = object(account?.choices);
  const joined = mergeStylesForLink(choices, theirs.travel_styles, { e9 });
  return {
    ...opened,
    passport: account?.passport,
    choices: {
      ...choices,
      ...joined,
      taste: theirs.taste,
      // Which style is active on this visit follows from the link, so that is not a change either.
      travel_styles: theirs.travel_styles && { ...theirs.travel_styles, active: joined.travel_styles.active },
    },
  };
}
