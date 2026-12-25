/**
 * A saved trip's quote the way the trip page makes it (K1 trip overview,
 * phase 5a point 7): the planner state the trip page loads
 * (plannerStateFromPlan), priced on the swept fares, then again once the live
 * flight answers arrive (useLiveFlights, shared by every screen for ten
 * minutes), as useTripPlanner does. My trips' card hands this to
 * useTripCosts, so the card and Kosten print one estimate.
 *
 * Why: the card priced the saved trip without the live answers (flights at
 * € 0) and the trip page with them (€ 200 for the flight home), and the
 * savedmock seam dropped the party on the trip page; the spend trip read
 * ~€ 2.281 on the card and ~€ 1.702 on Kosten.
 *
 *   plan    a My trips plan row (fetchTripPlans)
 *   ctx     { data, stayTier, lifestyle, countryInsights }
 * -> quoteTrip()'s result, or null when the catalogue cannot price it
 */
import { useMemo } from 'react';
import { tripPriced, plannerStateFromPlan } from '../../../lib/myTrips.js';
import { useLiveFlights } from '../../../lib/flights/useLiveFlights.js';
import { useStaysVersion } from '../../../lib/staysData.js';
import { usePlannerStore } from '../../plannerStore.js';
import { fromDraft, flightRanking } from '../../flow/tripSettings.js';

export function useTripQuote(plan, { data = null, stayTier = 'home', lifestyle = null, countryInsights = null } = {}) {
  const id = plan?.id || '';
  // The trip settings' "what matters most" picks the live flight, as on the
  // trip page (the engine's own default, the cheapest, read € 80 there € 100).
  const plannerDraft = usePlannerStore();
  const flightRank = useMemo(() => flightRanking(fromDraft(plannerDraft)).sort, [plannerDraft]);
  const state = useMemo(
    () => {
      const base = plan ? plannerStateFromPlan(plan, { stayTier, lifestyle }) : null;
      return base ? { ...base, flightRank } : null;
    },
    [id, stayTier, lifestyle, flightRank], // eslint-disable-line react-hooks/exhaustive-deps -- the plan row is rebuilt each render; its id names it
  );
  const staysVersion = useStaysVersion();
  const swept = useMemo(
    () => (plan && state ? tripPriced(plan, { data, stayTier, lifestyle, countryInsights }, state) : null),
    [state, data, countryInsights, staysVersion], // eslint-disable-line react-hooks/exhaustive-deps -- state carries the plan and its settings, staysVersion the beds
  );
  const live = useLiveFlights(swept?.cartaFlight?.queries);
  return useMemo(
    () => (swept && live.size ? tripPriced(plan, { data, stayTier, lifestyle, countryInsights, liveFlights: live }, state) : swept),
    [swept, live], // eslint-disable-line react-hooks/exhaustive-deps -- swept carries the rest
  );
}
