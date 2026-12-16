/**
 * fanPlace.js, where the style fan stands (K1, Plan round 1, comp v5
 * `v5-fan-live.png`): the cards over the ticket, their feet about a card's
 * third above the Stijl row they spring from, and "Open de Studio" under
 * them over the row. Kept on screen whatever the scroll: never under the
 * status bar, never behind the dock. Pure, tested in tests/planTicket.test.mjs.
 *
 *   fanPlace({ top }, viewportH) -> { top, pill }   px from the viewport top
 */
export const FAN_CARD_H = 184;   // the tallest card, two lines of name (96-plan-r1-top.css --psf-h plus its arc)
export const FAN_PILL_GAP = 28;  // card feet to the pill
const LIFT = 72;                 // card feet above the row
const TOP_MIN = 64;              // under the clock and the island
const FOOT_MAX = 120;            // above the dock
const PILL_H = 48;

export function fanPlace(anchor, viewportH) {
  const span = FAN_CARD_H + FAN_PILL_GAP + PILL_H;
  const want = anchor ? anchor.top - LIFT - FAN_CARD_H : (viewportH - span) / 2;
  const max = Math.max(TOP_MIN, viewportH - FOOT_MAX - span);
  const top = Math.round(Math.min(Math.max(want, TOP_MIN), max));
  return { top, pill: top + FAN_CARD_H + FAN_PILL_GAP };
}
