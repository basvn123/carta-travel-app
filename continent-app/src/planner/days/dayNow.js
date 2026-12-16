// K1 Plan round 2, lane S (comp final-13): where "Plan vandaag" goes on the
// day page's start. Plain JS so tests/dayNow.test.mjs can read it.
import { addDays } from '../../lib/dates.js';

/**
 *   hasStart   a start for the day is chosen
 *   date       the day picked (ISO)
 *   today      today (ISO)
 *   window     { min, max } when the start is a trip's stay, its days; else null
 * -> { day: 'today' | 'tomorrow' | 'other', step: 'start' | 'when' | 'ideas' }
 *   'start'  nothing to plan from yet: the search takes the focus
 *   'when'   the days step, for a date the start cannot take or not today or tomorrow
 *   'ideas'  straight on to the day's ideas: one day, the date picked
 */
export function dayGoal({ hasStart = false, date = '', today = '', window = null } = {}) {
  const day = date && date === today ? 'today' : date && date === addDays(today, 1) ? 'tomorrow' : 'other';
  if (!hasStart) return { day, step: 'start' };
  if (window && (!date || (window.min && date < window.min) || (window.max && date > window.max))) return { day, step: 'when' };
  return { day, step: day === 'other' ? 'when' : 'ideas' };
}
