/**
 * budget.js (T658): how a priced trip sits against the budget the traveller
 * gave in the trip settings. The budget is for one person (the question says
 * so): a day budget is bed plus food and drink a person a day, the same basis
 * as a place's day price on Explore; a trip budget is the whole trip's figure
 * a person. Returns { over, gap } in euros, or null without a budget.
 */
import { budgetKind, dayBasisSpend, dayHeads } from '../../lib/budgetBasis.js';
import { leftOutOf, spendStanding } from '../../lib/price/gaps.js';

/** The people a day budget divides by: every head the caller counts, by the one rule (dayHeads). */
export function budgetHeads(priced, party = 1) {
  return Math.max(1, dayHeads(party, priced?.party?.babies));
}

/** The day figure a day budget compares: bed plus food and drink a person a day. */
export function daySpent(priced, party, nights) {
  return dayBasisSpend(priced?.parts, budgetHeads(priced, party), nights);
}

export function budgetCheck(priced, budget, { party = 1, nights = 0 } = {}) {
  if (!priced || !budget || !(budget.eur > 0)) return null;
  // G12 (L1): the same basis the finder's ruler uses (lib/budgetBasis.js).
  const spent = budgetKind(budget) === 'total' ? priced.perPerson : daySpent(priced, party, nights);
  const { state, delta } = spendStanding(spent, Number(budget.eur), { slack: 0 });
  // Without a stop's bed the sum is a floor: it can prove a trip too dear, never within budget.
  if (state !== 'over' && leftOutOf(priced.missing, 'bed').length) return null;
  return delta == null ? null : { over: state === 'over', gap: Math.round(Math.abs(delta)) };
}
