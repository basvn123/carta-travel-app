/**
 * The Style Studio wizard as data (G12, decision.md "View 2"): the ten steps
 * in their two parts, and the draft rules the screens share. Plain JS, so
 * the node tests hold the rules without a DOM.
 */

import { ANSWERED_LISTS, STUDIO_STEPS } from '../../lib/travelStyles.js';

/** The ten steps in order (the store's own list, so a door's step and the
 *  wizard agree): four for how you stay, six for how you explore. */
export const STEPS = STUDIO_STEPS;
export const STAY_STEPS = STEPS.slice(0, 4);
export const EXPLORE_STEPS = STEPS.slice(4);

/**
 * K1 round 4 (decision-b.md section 2, comp v8): the ten steps merged into
 * five screens, nothing removed. The steps stay the doors' words (a price's
 * "where you sleep and eat" still asks for 'spend'); a screen holds them:
 *   who     the name, who goes and the party (step name)
 *   stay    the bed and the table (spend)
 *   way     the ways there, getting around, what counts most and the
 *           trade-offs (way, around, priority)
 *   extras  souvenirs and the margin (new, no step of its own before)
 *   taste   shapes, likes, avoid, the kind of place and the days
 * A group's style (mode 'group', lane G) has no taste screen: the taste is
 * each member's own.
 */
export const SCREENS = ['who', 'stay', 'way', 'extras', 'taste'];
export const GROUP_SCREENS = SCREENS.filter((s) => s !== 'taste');
const SCREEN_OF = {
  name: 'who', spend: 'stay', way: 'way', priority: 'way', around: 'way',
  shapes: 'taste', likes: 'taste', avoid: 'taste', place: 'taste', days: 'taste', extras: 'extras',
};
/** The screen a door's step opens on ('name' and unknown steps: who). */
export function screenOf(step, screens = SCREENS) {
  const s = SCREEN_OF[step] || (SCREENS.includes(step) ? step : 'who');
  return screens.includes(s) ? s : screens[0];
}

/**
 * K1 round 4, comp v9 (note 65): which clay cover a style shows, by its
 * party. A group's style (who.kind 'group', the group page's) is 'group';
 * any child or baby is 'family'; then one adult 'solo', two 'couple', three
 * or more 'friends'. Null with no style (the cover falls back on its tone).
 */
export function coverKind(style) {
  const w = style?.who;
  if (!w) return null;
  if (w.kind === 'group') return 'group';
  if ((Number(w.kids) || 0) + (Number(w.babies) || 0) > 0) return 'family';
  const adults = Number(w.adults) || 1;
  return adults <= 1 ? 'solo' : adults === 2 ? 'couple' : 'friends';
}

/** A tone's template (lib/travelStyles.js TEMPLATES), for a style that names no party. */
const KIND_OF_TONE = { sun: 'solo', umber: 'couple', sea: 'family', lagoon: 'friends', mist: 'group' };

/** The cover a style wears, by name: its party's, else its tone's template. */
export const coverOf = (style, tone = style?.tone) => coverKind(style) || KIND_OF_TONE[tone] || 'couple';

/** Which part a step belongs to, and where it stands in that part (1 based). */
export function stepPlace(step) {
  const stay = STAY_STEPS.indexOf(step);
  if (stay >= 0) return { part: 'stay', n: stay + 1, of: STAY_STEPS.length };
  return { part: 'explore', n: EXPLORE_STEPS.indexOf(step) + 1, of: EXPLORE_STEPS.length };
}

/** The draft fields each step writes, so a template fills only the steps the
 *  traveller has not answered yet. */
const FIELDS = {
  spend: (d, tp) => ({ ...d, stay: tp.stay, lifestyle: { ...tp.lifestyle } }),
  way: (d, tp) => ({ ...d, way: tp.way, ways: [...(tp.ways || [])] }),
  priority: (d, tp) => ({ ...d, priority: tp.priority, tradeoffs: { ...(tp.tradeoffs || {}) } }),
  shapes: (d, tp) => ({ ...d, explore: { ...d.explore, shapes: [...tp.explore.shapes] } }),
  likes: (d, tp) => ({ ...d, explore: { ...d.explore, likes: [...tp.explore.likes] } }),
  avoid: (d, tp) => ({ ...d, explore: { ...d.explore, avoid: [...tp.explore.avoid] } }),
  place: (d, tp) => ({ ...d, explore: { ...d.explore, size: tp.explore.size, quiet: tp.explore.quiet } }),
  around: (d, tp) => ({ ...d, explore: { ...d.explore, around: tp.explore.around } }),
  days: (d, tp) => ({ ...d, days: { ...tp.days } }),
};

/**
 * Who's coming, picked in step 1: the template of that kind sets who comes
 * and the name it falls back to, and fills every later step the traveller
 * has not touched (`touched`, a Set of step ids). A touched answer is never
 * overwritten. The likes are the traveller's own: a template with none
 * keeps what the draft has.
 */
export function applyTemplate(draft, tpl, touched) {
  if (!tpl) return draft;
  let d = { ...draft, who: { ...tpl.who }, nameKey: tpl.nameKey || draft.nameKey, template: tpl.template || draft.template, tone: tpl.tone || draft.tone };
  for (const [step, fill] of Object.entries(FIELDS)) {
    if (touched.has(step)) continue;
    if (step === 'likes' && !tpl.explore.likes.length) continue;
    d = fill(d, tpl);
  }
  return d;
}

/** The ways there, multi: the first picked is the main one (`way`, what
 *  Explore prices); removing the main one hands it to the next pick, and
 *  none picked is 'any' (Explore picks the best way for each place). */
export function toggleWay(draft, mode) {
  const ways = draft.ways || [];
  const next = ways.includes(mode) ? ways.filter((w) => w !== mode) : [...ways, mode];
  const way = next.includes(draft.way) ? draft.way : (next[0] || 'any');
  return { ...draft, ways: next, way };
}

/** A multi pick with an optional cap: off when on, on while there is room. */
export function togglePick(list, value, max = Infinity) {
  if (list.includes(value)) return list.filter((v) => v !== value);
  return list.length >= max ? list : [...list, value];
}

/** The draft as it is saved: an empty name falls back to the name of its
 *  who's template ("The two of us"), never a nameless "My style". */
export function draftToSave(draft) {
  if (draft.name?.trim() || draft.nameKey) return draft;
  return { ...draft, nameKey: `styles.t.${draft.who?.kind || 'couple'}` };
}

/**
 * G12 browser pass 2 (decision §12): the draft as saved marks the list
 * steps the traveller passed (`seen`: left with Next, or saved on), so a
 * likes or avoid step passed with nothing picked holds as "no preference"
 * and the trip does not ask it again. A step skipped by an early Save stays
 * unanswered and the trip asks it. What an earlier save marked is kept.
 */
export function withAnswered(draft, seen) {
  const had = draft.explore?.answered || [];
  const answered = ANSWERED_LISTS.filter((k) => had.includes(k) || seen.has(k));
  return { ...draft, explore: { ...draft.explore, answered } };
}

/** Whether the draft differs from where it started (the close asks first). */
export function draftChanged(a, b) {
  return JSON.stringify(a) !== JSON.stringify(b);
}

/** The stay tiers that already are a hostel, where "sleep in a hostel" has
 *  nothing left to ask. */
export const HOSTEL_TIERS = ['dorm', 'private'];
