/*
 * The style sheet's rules (K1, Explore's final round, owner notes 97 to 100),
 * plain JS so node tests hold them.
 *
 * The sheet edits a draft of the style in use. Two kinds of answers:
 *   priced     who comes, the bed, the table, the way there, the extras. They
 *              go to the app's choices at the tap, so every price moves along,
 *              and the style itself is held ("Aangepast") until Bewaar.
 *   the rest   ways, getting around, what counts most, the taste. No price
 *              shows them, so closing the sheet writes them into the style:
 *              an answer is never lost and never changed unseen.
 */
import {
  NO_STYLE_CHOICES, TRADEOFF_DEFAULTS, choicesFromStyle, choicesMatchStyle, derivePersonas, kindOfCounts, normalizeStyle, styleFromChoices,
} from '../../../lib/travelStyles.js';

/** The style the prices follow now: the one held for a trip, else the one in use, else null. */
export function baseOf(ts) {
  if (!ts) return null;
  return (ts.heldFor && ts.list.find((s) => s.id === ts.heldFor)) || ts.active || null;
}

/** What the prices are based on, as a style: the style in use with the app's
 *  choices over it. With no style it is the choices alone (id ''). */
export function draftOf(base, choices) {
  if (base) return normalizeStyle(styleFromChoices(base, choices || {}));
  return { ...normalizeStyle(styleFromChoices({ tone: 'umber' }, { ...NO_STYLE_CHOICES, ...(choices || {}) })), id: '' };
}

/** Whether the app prices something else than the style says. */
export const isAdapted = (base, choices) => Boolean(base && !choicesMatchStyle(base, choices || {}));

/** Whether the choices are the ones a first visit prices with. */
export function isDefault(choices) {
  const s = draftOf(null, {});
  return choicesMatchStyle(s, { ...NO_STYLE_CHOICES, ...(choices || {}) });
}

const answers = (s) => {
  const n = normalizeStyle({ ...s, id: 'x' });
  const { personas: _p, answered: _a, ...explore } = n.explore;
  const { kind: _k, slowWalkers: _w, ...who } = n.who;
  // A list the traveller ticks has no order, but the first way is the main one (n.way says which).
  const sorted = Object.fromEntries(Object.entries(explore).map(([k, v]) => [k, Array.isArray(v) ? [...v].sort() : v]));
  return JSON.stringify([who, n.stay, n.lifestyle, n.way, [...n.ways].sort(), n.priority, n.tradeoffs, sorted, n.days, n.extras]);
};
/** Whether two styles give the same answers (the name, the tone and the id aside). */
export const sameAnswers = (a, b) => answers(a) === answers(b);

/** Who comes along, with the picture that follows from the count. */
export function withParty(draft, patch) {
  const who = { ...draft.who, ...patch };
  if (!who.teens) delete who.teens;
  return { ...draft, who: { ...who, kind: kindOfCounts(who.adults, who.kids, who.babies, who.teens) } };
}

/** What counts most, its three trade-offs back to its own. */
export const withPriority = (draft, priority) => ({ ...draft, priority, tradeoffs: { ...TRADEOFF_DEFAULTS[priority] } });

/** A single answer of the taste half; a list the traveller touched counts as answered, even empty. */
export function withExplore(draft, patch) {
  const lists = ['likes', 'avoid'].filter((k) => k in patch);
  const answered = [...new Set([...(draft.explore.answered || []), ...lists])];
  return { ...draft, explore: { ...draft.explore, ...patch, answered } };
}

/** The priced half of a draft, as the app's choices. */
export const pricedOf = (draft) => choicesFromStyle(draft);

const REST = {
  way: (d) => ({ way: d.way, ways: d.ways }),
  priority: (d) => ({ priority: d.priority, tradeoffs: d.tradeoffs }),
  explore: (d) => ({ explore: { ...d.explore, personas: derivePersonas(d.explore, d.days) } }),
  days: (d) => ({ days: d.days, explore: { ...d.explore, personas: derivePersonas(d.explore, d.days) } }),
};

/** What closing the sheet writes into `base`: the touched answers no price
 *  shows. Null when there are none. */
export function restToStore(base, draft, touched) {
  const keys = Object.keys(REST).filter((k) => touched.has(k));
  if (!base || !keys.length) return null;
  const next = keys.reduce((s, k) => ({ ...s, ...REST[k](draft) }), { ...base });
  return sameAnswers(next, base) && keys.every((k) => k !== 'explore') ? null : next;
}

/** `name`, or `name 2`, `name 3` when a style already wears it. */
export function freeName(name, taken) {
  const low = new Set(taken.map((x) => x.toLocaleLowerCase()));
  if (!low.has(name.toLocaleLowerCase())) return name;
  for (let n = 2; ; n += 1) {
    const next = `${name.slice(0, 37)} ${n}`;
    if (!low.has(next.toLocaleLowerCase())) return next;
  }
}
