/**
 * flightSlot.js, the flight's own slot beside bed and food (K1 Plan round 2,
 * owner note 83 and "ensure correct empty state when no flight is
 * available!"). Pure, so a node test holds it; lane D's trip page and lane
 * L's list and swipe cards read the same answer.
 *
 * Exactly three states, read from the real data only:
 *   priced  the flight slot has the engine's figure (a swept or live fare,
 *           the traveller's own, or the drive estimate when they take their
 *           own car). `estimate` keeps the word "schatting" on screen.
 *   none    no flight is possible or wanted: the traveller chose the train or
 *           the car (or "no flying"), or the trip has no airport at all.
 *           The way on is the ground way ("Trein of auto").
 *   open    the trip flies but no fare is held yet: "Zoek vlucht" opens the
 *           app's existing flight door, which searches the live fares.
 *
 * Nothing is invented: `eurGroup` and `eur` are the slot's own figures, null
 * outside `priced`, and the total's word ("met de vlucht" or "zonder de
 * vlucht") follows the same state.
 */

/** Whether the traveller's answers rule a flight out (candidates.js fliesThere, guarded). */
export function choseGround(settings) {
  if (!settings) return false;
  return settings.way === 'train' || settings.way === 'car' || settings.guide?.reach === 'overland';
}

const GROUND_TRANSPORT = new Set(['train', 'owncar']);
const ESTIMATED = new Set(['modelled']);

/**
 * The flight slot of a finder trip.
 *   trip       a finder trip (lib/recommend/trips.js priceCandidate)
 *   settings   the trip's answers, optional (the way the traveller chose)
 * -> { state: 'priced' | 'none' | 'open',
 *      eurGroup, eur      the slot's figures for the party and a person (priced only)
 *      kind               'fly' | 'car' | 'yours' (priced only, else null)
 *      estimate           true when the figure is a model, not a fare
 *      why                none: 'ground' (the traveller's way) | 'noAirport'; else null
 *      booked             the flight is booked (the gateway is the booked arrival) }
 */
export function flightSlot(trip, settings = null) {
  const slot = trip?.slots?.find((s) => s.id === 'flight') || null;
  const booked = Boolean(trip?.gateway?.booked);
  const base = { eurGroup: null, eur: null, kind: null, estimate: false, why: null, booked };
  if (slot && Number.isFinite(slot.eurGroup) && slot.eurGroup > 0) {
    const id = slot.pick?.id;
    return {
      ...base,
      state: 'priced',
      eurGroup: slot.eurGroup,
      eur: Number.isFinite(slot.eur) ? slot.eur : null,
      kind: id === 'drive' ? 'car' : id === 'yours' ? 'yours' : 'fly',
      estimate: ESTIMATED.has(slot.quality),
    };
  }
  if (choseGround(settings) || GROUND_TRANSPORT.has(trip?.transport)) return { ...base, state: 'none', why: 'ground' };
  if (!trip?.gateway) return { ...base, state: 'none', why: 'noAirport' };
  return { ...base, state: 'open' };
}

/**
 * The word under a total, one rule with the slot: 'with' when the flight is
 * in the total ('withDrive' when it is the drive there), 'without' when it is
 * open (the total leaves it out), '' when there is no flight to speak of (none).
 */
export function flightWord(fs) {
  if (fs.state === 'priced') return fs.kind === 'car' ? 'withDrive' : 'with';
  if (fs.state === 'open') return 'without';
  return '';
}
