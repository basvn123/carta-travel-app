/**
 * pricing.js, the client's view of the pass tiers.
 *
 * DISPLAY ONLY. The server never trusts anything here: quotas are enforced by
 * the ai_consume RPC against public.plan_tiers, and prices come from the
 * Stripe Price objects the checkout function names. This file exists so the
 * UI can render a pricing table without a round trip, and so the numbers in
 * the copy live in one place instead of being scattered through JSX.
 *
 * Keep in step with migration 007_passes.sql. If they drift, the server wins
 * and the traveller sees a price that is not what they get charged, so treat
 * a change here as a change that needs the migration updated too.
 *
 * WHY THESE NUMBERS (pricing review, 2026-07):
 *
 *  - Trip Pass at EUR 6.99, not EUR 3.99. Stripe's fixed EUR 0.25 component is
 *    6.3% of a EUR 3.99 ticket by itself (7.8% all-in) against 5.1% at EUR
 *    6.99, so the cheap price hands a chunk of every sale to the processor for
 *    nothing. It also has to clear a competitive floor: TripIt gives away a
 *    free 30-day trial and Wanderlog's month is about EUR 5.20, so pricing a
 *    30-day pass under both invites the comparison rather than winning it.
 *
 *  - Year Pass stays at EUR 14.99. The ratio is what matters: at 3.76x the
 *    Trip Pass the annual tier was dominated by simply buying two Trip Passes,
 *    which is what a traveller taking two trips a year would rationally do. At
 *    roughly 2.1x it becomes the obvious upgrade. (Two Trip Passes are
 *    EUR 13.98, so the yearly plan pays off from the third trip; since T460 it
 *    is also what renews, which is its real case.) The
 *    earlier "four trips for the price of one" framing described a segment
 *    that the trip-frequency data does not show existing.
 *
 *  - The earlier EUR 3.99 rationale rested on charm pricing sitting below a
 *    deliberation threshold. The canonical field experiments (Anderson and
 *    Simester 2003) test $9 WHOLE-DOLLAR endings, call the 99-cent evidence
 *    inconclusive, and found that adding sub-dollar precision reduced demand.
 *    So there is no evidence base for .99 specifically, which is why the price
 *    moved on cost grounds instead. PRICE_TEST_ALTERNATIVES below exists
 *    because this is a live A/B question, not a settled one.
 *
 * THE YEARLY PLAN AND THE 60-DAY TRIP PASS (owner decision 2026-10-16, T460).
 * The Year Pass is sold as a yearly plan that renews until cancelled, at the
 * same EUR 14.99: the market sells planners by the year (Wanderlog Pro about
 * $40, Roadtrippers $36 to $60) and a renewing plan is what turns a second
 * trip into a second year. The Trip Pass stays a one-off payment for the
 * traveller who plans one trip, and runs 60 days rather than 30, because a
 * trip is planned over about six weeks and the pass should still be live on
 * the trip itself. Migration 053 carries both to plan_tiers and Stripe.
 *
 * COST FLOOR (2026-07-28). The fair-use caps are sized so a pass stays
 * profitable even if the buyer exhausts every unit, because the caps are the
 * only thing standing between a scripted client and the margin. Worst case
 * per unit, taken conservatively high:
 *
 *    plan     Flash tokens only, ~6k in + ~2.5k out   ~ EUR 0.01
 *    ground   billed per search query on Gemini 3, a grounded plan can fan
 *             out to several queries                  ~ EUR 0.05
 *
 * Net receipts strip 21% VAT (prices are VAT inclusive) and Stripe's
 * EUR 0.25 + ~1.5%:
 *
 *    Trip  EUR 6.99  -> ~5.40 net vs (60 x .01 + 40 x .05)  = 2.60 max cost
 *    Year  EUR 14.99 -> ~11.90 net vs (300 x .01 + 120 x .05) = 9.00 max cost
 *
 * That is why the Year Pass carries 120 grounded searches and not the 200 it
 * briefly shipped with: at 200 the fully-exhausted cost was ~EUR 11.30
 * against ~EUR 11.90 net, a margin of pocket change on the heaviest users.
 * 120 is still 3x the Trip Pass and still more live searches than a year of
 * normal planning uses. Typical utilisation sits far below the caps, so the
 * realistic margin is much higher; this floor is about the worst case, and
 * any future cap raise should redo this arithmetic first.
 */
import { formatMoney } from './money.js';

/** Tier ids in display order. Mirrors public.plan_tiers.rank. */
/**
 * The one switch for selling passes (owner, 2026-11-27: the app is entirely
 * free for now). Off: every pass gate opens for everyone and no screen offers
 * a pass; the AI allowance stays as the server meters it (ai_consume), with
 * no sale when it runs out. On: the passes as before. Nothing else changes,
 * so turning it back on restores every pass surface.
 */
export const PASSES_ON = false;

/**
 * The one switch for the two e-mails a traveller can ask for (a saved place
 * gets cheaper, a trip comes up). Off: Account shows no E-mails row or page,
 * because nothing is ever sent: no mail provider key is set. What was switched
 * on before stays stored. The owner's step that ends this is in
 * docs/owner/supabase-migrations.md (RESEND_API_KEY and the sender names);
 * then set this to true.
 */
export const EMAILS_ON = false;

export const TIER_ORDER = ['free', 'trip', 'year'];

/**
 * Client mirror of public.plan_tiers.
 *
 * priceCents is what Stripe charges (VAT inclusive for EU consumers).
 * aiPlans / grounded are fair-use ceilings per period, matching the server.
 */
export const TIERS = {
  free: {
    id: 'free',
    priceCents: 0,
    // Two, once, for the life of the account. Not two a month: three a month
    // was thirty-six a year, more planning than most trips need, so the free
    // tier was the product rather than a look at it. Sized to the job now.
    // Enforced by migration 021, which pins the free period to a fixed epoch.
    aiPlans: 2,
    grounded: 0,
    periodDays: null, // never refills; see migration 021_free_tier_once.sql
    labelKey: 'pass.freeName',
    blurbKey: 'pass.freeBlurb',
  },
  trip: {
    id: 'trip',
    priceCents: 699,
    aiPlans: 60,
    grounded: 40,
    periodDays: 60,
    labelKey: 'pass.tripName',
    blurbKey: 'pass.tripBlurb',
  },
  year: {
    id: 'year',
    priceCents: 1499,
    aiPlans: 300,
    grounded: 120,
    periodDays: 365,
    // Paid once and never renews, like the Trip Pass (decision 0010, ROADMAP
    // I-f). The subscription it was sold as under T460 is gone (migration 075).
    labelKey: 'pass.yearName',
    blurbKey: 'pass.yearBlurb',
    featured: true,
  },
};

/**
 * Prices worth testing against the shipped ones. Travel's median conversion
 * rate is among the lowest of any app category, so price sensitivity here is
 * an empirical question rather than something the literature settles: if
 * EUR 6.99 holds conversion the extra margin is free, and if it collapses
 * EUR 4.99 is the compromise. Wire these through Stripe Price objects when
 * running a test; do not edit TIERS in place, or in-flight sessions will
 * disagree with the table the traveller was shown.
 */
export const PRICE_TEST_ALTERNATIVES = { trip: [499, 599, 799] };

/** Tier ids a traveller can buy. */
export const PAID_TIERS = ['trip', 'year'];

/** Money, in the traveller's active locale. Cents in, "EUR 6.99" style out. */
export function formatPrice(cents, locale) {
  // Pass prices are a receipt: cents, in the reader's language (T423). With no
  // locale the app language is used, which fixes the Account panel printing
  // en-GB whatever the language was.
  return formatMoney(cents / 100, { precision: 'cents', locale, missing: '' });
}

/**
 * The Year Pass pitch: the smallest whole number of Trip Passes that costs
 * MORE than one Year Pass, for the line "Costs less than {n} Trip Passes".
 * Computed rather than hardcoded so the claim in the UI cannot drift away
 * from the prices next to it, which is exactly how a pricing page ends up
 * lying by accident.
 *
 * It did lie once: this returned floor(year / trip), 2 for 1499 / 699, under
 * the copy "Costs the same as 2 Trip Passes", when two Trip Passes are
 * EUR 13.98 and the Year Pass EUR 14.99 (register row T379-e). floor + 1 is
 * strictly greater than year / trip, so "less than" holds for any prices.
 */
export function yearPassTripsEquivalent() {
  const trip = TIERS.trip.priceCents;
  const year = TIERS.year.priceCents;
  if (!trip) return 0;
  return Math.floor(year / trip) + 1;
}

/**
 * What a pass of a year comes to a month, in cents, for the small line beside
 * its price ("about EUR 1.25 a month"). Never shown instead of the paid
 * amount: the panel prints the one payment large and this one small. Only a
 * pass of 365 days or more has one; a month of a 60-day pass is not a figure
 * anybody compares.
 */
export function monthlyCents(tier) {
  const t = TIERS[tier];
  if (!t?.periodDays || t.periodDays < 365) return null;
  return Math.round(t.priceCents / 12);
}

/** True once a tier is worth showing an upgrade prompt for. */
export function canUpgrade(tier) {
  return tier !== 'year';
}

/**
 * Days left on a pass, or null when there is no expiry (free tier).
 * Rounds UP, because a pass with six hours left is still a pass you have
 * today, and telling somebody they have "0 days" while it still works reads
 * like a bug.
 */
export function daysLeft(expiresAt, now = Date.now()) {
  if (!expiresAt) return null;
  const ms = Date.parse(expiresAt) - now;
  if (!Number.isFinite(ms)) return null;
  if (ms <= 0) return 0;
  return Math.ceil(ms / 86400000);
}
