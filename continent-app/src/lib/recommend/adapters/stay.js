/**
 * The stay slot (T792): the beds of the trip, for the whole party.
 *
 * Until real offers exist (roadmap 2.12) the options are the price tiers of
 * config/slots.json (hostel private room, guesthouse room, hotel), each
 * priced by the engine's own stay quote at the same stops, dates and party.
 * Viantra's pick is the tier the traveller sleeps in (the Sleep answer), else
 * the tier their "what matters most" points at.
 *
 * G12: a travel style says whether a hostel private room is fine to save
 * money (tripSettings tradeoffsOf). Without that yes, no hostel tier is
 * offered or picked by priority (the traveller's own bed still shows); with
 * it, a hostel option is offered only when it costs less than the bed
 * picked, since its one reason is the saving. A trip with no style keeps
 * the options as before.
 */
import { quoteStay } from '../../price/stay.js';
import { stayIsGuess } from '../../price/display.js';
import { tierQuality } from '../../stayPrice.js';
import { rule } from '../../price/config.js';
import { leftOutOf } from '../../price/gaps.js';
import { SLEEP_GROUPS } from '../../sleepGroups.js';
import { tradeoffsOf } from '../../../planner/flow/tripSettings.js';

// The tiers the engine prices (config/pricing.json bands.ref_stay).
const TIERS = new Set(Object.keys(rule('bands.ref_stay')));

const HOSTEL = new Set(SLEEP_GROUPS.find((g) => g.key === 'hostel').tiers);

/** Whether a hostel is fine for this trip: true, false, or null (no style). */
export function hostelOk(ctx) {
  const t = tradeoffsOf(ctx?.settings);
  return t ? Boolean(t.hostel) : null;
}

/** The tier Viantra picks: the Sleep answer, else the priority's tier (never
 *  a hostel the style said no to). */
export function stayTierFor(ctx, row) {
  if (ctx.stayTier && TIERS.has(ctx.stayTier)) return ctx.stayTier;
  const byPriority = row.byPriority?.[ctx.priority] || row.byPriority?.balance || 'home';
  if (HOSTEL.has(byPriority) && hostelOk(ctx) === false) return row.byPriority?.balance || 'home';
  return byPriority;
}

/** The options worth showing, by the style's hostel answer (see the top). */
export function stayOptions(options, pickId, hostel) {
  if (hostel == null) return options;
  const pickEur = options.find((o) => o.id === pickId)?.eurGroup;
  return options.filter((o) => {
    if (o.id === pickId || !HOSTEL.has(o.id)) return true;
    return hostel === true && Number.isFinite(pickEur) && o.eurGroup < pickEur;
  });
}

/** The beds of every stop at one tier, the party, all nights, and whether a stop's price is an estimate; null when a stop has no bed price. */
function bedsAt(quote, tier, destinations) {
  const req = { ...quote.request, stay: tier };
  let sum = 0;
  let guess = false;
  for (const s of quote.stopDetails) {
    if (!s.dest || !s.nights) continue;
    const q = quoteStay(s.dest, s.nights, s.arriveDate, req, destinations);
    if (!q?.accom) return null;
    sum += q.accomTotal;
    guess = guess || stayIsGuess(q);
  }
  return { eurGroup: sum, ...(guess ? { guess } : {}) };
}

const qualityOf = (quote, tier) => {
  const qs = quote.stopDetails.filter((s) => s.dest && s.nights).map((s) => tierQuality(s.dest, tier));
  return qs.length && qs.every((q) => q === 'measured') ? 'measured' : 'modelled';
};

export const stay = {
  prepare(state, ctx, row) {
    return { ...state, stayTier: stayTierFor(ctx, row) };
  },
  price({ row, quote, state, ctx }) {
    // One town without a bed price and the sum is not the trip's beds: no figure, as in bedsAt.
    if (leftOutOf(quote.missing, 'bed').length || !quote.stayCosts.some((s) => s?.accom)) return null;
    const tier = state.stayTier;
    const nights = quote.plannedNights;
    const facts = (id) => ({ tier: id, nights, places: quote.stopDetails.length });
    const destinations = ctx.data?.destinations || null;
    const ids = [...new Set([tier, ...(row.options || []).map((o) => o.id)])].filter((id) => TIERS.has(id));
    const own = { eurGroup: quote.parts.beds, ...(quote.stayCosts.some(stayIsGuess) ? { guess: true } : {}) };
    const options = ids
      .map((id) => ({
        id,
        labelKey: `tf.opt.stay.${id}`,
        facts: facts(id),
        ...(id === tier ? own : bedsAt(quote, id, destinations)),
      }))
      .filter((o) => o.eurGroup != null);
    return {
      ...own,
      pick: { id: tier, labelKey: `tf.opt.stay.${tier}`, facts: facts(tier), eurGroup: quote.parts.beds },
      options: stayOptions(options, tier, hostelOk(ctx)),
      because: ctx.stayTier && TIERS.has(ctx.stayTier) ? `sleep:${tier}` : `priority:${ctx.priority || 'balance'}`,
      quality: qualityOf(quote, tier),
    };
  },
};
