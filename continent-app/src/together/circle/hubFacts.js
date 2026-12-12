/**
 * hubFacts.js, the plain facts a group's page draws (K1, Friends round 3,
 * comp v6 board D4; `.work/2026-12-12-friends-round3/build-plan.md` lane 2).
 * No React, no network: each function takes what the store and the ledger
 * already hold, so a unit test runs it in node.
 *
 *   stepStates   the five steps of Plan een reis, each done, now or open,
 *                with its one word ("4 mee", "mei", "Gent")
 *   datesLine    who has not given dates yet (Wie kan wanneer), you first
 *   paidBars     who paid what, one bar a person, the tallest at 1
 *   tripsOf      the group's trips from its ledger: upcoming, then earlier,
 *                each with its nights and what it cost a person
 *   tripFigure   your trip all in for "Jullie reis" (round 4): the one seam
 *                lane G's group pricer replaces
 */
import { tripLines } from './groupPricer.js';

const DAY = 86400000;
const dayOf = (iso) => {
  const n = Date.parse(`${String(iso || '').slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(n) ? n : null;
};

/** Nights between two ISO days (3 to 9 January is six), or null. */
export function nightsBetween(start, end) {
  const a = dayOf(start);
  const b = dayOf(end);
  if (a == null || b == null || b < a) return null;
  return Math.round((b - a) / DAY);
}

/**
 * The five steps, in their order. `facts` carries what each step knows:
 * joined (people in), win (the best window, or null), lead (the leading
 * place's name, or ''), travel (true once ways and fares stand), decided.
 * A step with its fact is done; the first step without one is "now"; the
 * rest are open. Every step opens in any order (the owner, note 58).
 */
export function stepStates({ joined = 0, win = null, lead = '', travel = false, decided = false } = {}) {
  const facts = [
    ['circle', joined > 0],
    ['circledates', Boolean(win)],
    ['circlevote', Boolean(lead)],
    ['circleflights', Boolean(travel) || Boolean(decided)],
    ['circlepick', Boolean(decided)],
  ];
  let nowAt = facts.findIndex(([, has]) => !has);
  if (nowAt < 0) nowAt = facts.length;
  return facts.map(([view, has], i) => ({ view, state: has ? 'done' : i === nowAt ? 'now' : 'open' }));
}

/**
 * Your trip all in, as "Jullie reis" shows it (K1 round 4): your own return
 * fare plus the place's day price times the nights, the way Where prices a
 * place (whereView.allIn). A whole number only when both parts are real,
 * else null, so the page says "Not yet" instead of half a figure.
 *
 * Lane G: the lines are the group pricer's (groupPricer.tripLines). With a
 * group style, CircleHub hands the group's `day` (the group's style and
 * headcount, the same for every member) and the figure is the sum of the
 * lines Reis shows; without one `dayEur` is the viewer's own, as before.
 * The land is allIn's (the day as printed times the nights) either way.
 */
export function tripFigure({ fare = null, dayEur = null, day = null, nights = null } = {}) {
  const r = tripLines({ fare, dayEur, day, nights });
  return r.complete ? r.total : null;
}

/**
 * Wie kan wanneer: the joined members without a date range. `meMissing`
 * says you have not given yours (the line then asks you, not the others).
 */
export function datesLine(members, availability, me) {
  const given = new Set((availability || []).map((a) => a.user_id));
  const joined = (members || []).filter((m) => m.status === 'joined');
  const missing = joined.filter((m) => !given.has(m.userId));
  return {
    meMissing: missing.some((m) => m.userId === me),
    others: missing.filter((m) => m.userId !== me),
    everyone: joined.length > 0 && missing.length === 0,
  };
}

/**
 * Who paid what: one entry a person, in the order given, with the share of
 * the tallest (0..1). People who paid nothing stay, at 0, so every face of
 * the group stands under the line.
 */
export function paidBars(people, paidBy) {
  const rows = (people || []).map((p) => ({ ...p, cents: Math.max(0, Math.round(Number(paidBy?.[p.id]) || 0)) }));
  const top = Math.max(0, ...rows.map((r) => r.cents));
  return rows.map((r) => ({ ...r, share: top > 0 ? r.cents / top : 0 }));
}

/** Everyone a ledger's costs were for, or paid by: the people of that trip. */
function peopleOf(expenses) {
  const ids = new Set();
  for (const e of expenses || []) {
    if (e?.paidBy) ids.add(e.paidBy);
    for (const id of e?.splitAmong || []) ids.add(id);
    if (e?.shares && typeof e.shares === 'object') Object.keys(e.shares).forEach((id) => ids.add(id));
  }
  return ids.size;
}

/**
 * The group's trips (the ledger's, without "Zonder reis"): upcoming and
 * running first, soonest first; then earlier ones, latest first. Each has
 * nights (or null) and perPersonCents: what the trip cost a person, its
 * costs over the people in them (null with no costs, never a guess).
 */
export function tripsOf(trips, today = new Date().toISOString().slice(0, 10)) {
  const t0 = dayOf(today);
  const rows = (trips || []).filter((x) => x && !x.purse).map((x) => {
    const total = (x.expenses || []).reduce((s, e) => s + (Number(e?.amountCents) || 0), 0);
    const n = peopleOf(x.expenses);
    const end = dayOf(x.end || x.start);
    return {
      ...x,
      nights: nightsBetween(x.start, x.end),
      totalCents: total,
      perPersonCents: total > 0 && n > 0 ? Math.round(total / n) : null,
      earlier: end != null && t0 != null && end < t0,
    };
  });
  const upcoming = rows.filter((r) => !r.earlier).sort((a, b) => (dayOf(a.start) ?? Infinity) - (dayOf(b.start) ?? Infinity));
  const earlier = rows.filter((r) => r.earlier).sort((a, b) => (dayOf(b.start) ?? 0) - (dayOf(a.start) ?? 0));
  return [...upcoming, ...earlier];
}
