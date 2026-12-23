/**
 * passes.mjs, the pass layer shared by every Edge Function that spends AI.
 *
 * The authoritative quota numbers live in Postgres (public.plan_tiers, see
 * migration 007_passes.sql) so they can be retuned with an UPDATE. This module
 * holds only what SQL cannot: the Stripe product mapping and the helpers that
 * turn an RPC result into an HTTP answer.
 *
 * BILLING POSTURE (this replaces the zero-billing note in 006). Google's
 * Gemini API Additional Terms, effective 2026-03-23:
 *
 *   "You may use only Paid Services when making API Clients available to
 *    users in the European Economic Area, Switzerland, or the United
 *    Kingdom."
 *
 * Viantra serves European travellers, so GEMINI_API_KEY must belong to a Google
 * Cloud project WITH an active billing account. Note what "Paid Services"
 * means: the terms define it by the billing account existing, not by money
 * changing hands. The same page makes the test explicit, that Gemini API
 * access counts as a Paid Service only when it is reached through a Cloud
 * Project with an active Cloud Billing account. So attaching billing IS the
 * compliance step, and it does not by itself produce a bill. Two consequences
 * follow:
 *
 *   1. Quota caps are now a COST CEILING, not a billing impossibility. An
 *      over-quota call can be charged, so the caps have to actually hold.
 *   2. Grounded search is metered separately (ai_consume kind 'ground'). On
 *      Gemini 3 Google bills per individual search query the model runs, not
 *      per prompt, so one grounded generation can cost several units. It is
 *      the only surface here that reliably costs money and it is paid-tier
 *      only.
 *
 * There is one piece of good news in the same terms: developers established in
 * the EEA get the paid data-use protections extended to unpaid quota, so
 * traveller prompts are not used to train Google's models either way.
 *
 * HOW TO PROVE IT. The posture is a claim about a Google Cloud project, not
 * about this repository, so nothing here can assert it. Check it against the
 * project that issued GEMINI_API_KEY:
 *
 *   gcloud billing projects describe PROJECT_ID
 *
 * and read `billingEnabled: true` plus a `billingAccountName`. The console
 * equivalent is Billing, then Account management, with the project listed
 * under the linked account. Re-check after any key rotation, because a new key
 * can come from a different project.
 *
 * Migration 006's header still says the project must NEVER have billing
 * attached. That sentence is superseded by this one and by the 007 header; it
 * is left in place because an applied migration is a historical record.
 */

import { breakerCaps, userDayLimit } from './aiCapacity.mjs';

/** Tier ids, lowest to highest. Mirrors public.plan_tiers. */
export const TIERS = ['free', 'trip', 'year'];

/** Tiers a customer can actually buy. */
export const PAID_TIERS = ['trip', 'year'];

/**
 * Stripe price ids per tier, injected as secrets so test and live modes do not
 * need separate code. Set STRIPE_PRICE_TRIP / STRIPE_PRICE_YEAR via
 * `supabase secrets set`.
 */
export function stripePriceFor(tier, env) {
  const map = {
    trip: env('STRIPE_PRICE_TRIP'),
    year: env('STRIPE_PRICE_YEAR'),
  };
  return map[tier] || '';
}

/**
 * Spend one unit of `kind` ('plan' | 'ground') for a user.
 *
 * Returns { ok, status, tier, cap, used, left }. `ok` is true only for a
 * genuine grant: a caller that treats a cap as success will hand out free
 * generations, so every call site must branch on it.
 */
export async function consume(service, userId, kind, globalCap, { cached = false } = {}) {
  // S3 (wave 1 of the ai fix program, migration 088): ai_consume_v2 keeps
  // cache hits off the shared count, puts the per-user daily limit first and
  // never refuses a Pass holder at the shared ceiling. The numbers come from
  // ai_models.json `capacity` (aiCapacity). Until 088 is applied the RPC is
  // missing and the 044 ai_consume answers as before.
  const caps = breakerCaps(globalCap);
  const v2 = await service.rpc('ai_consume_v2', {
    p_user: userId, p_kind: kind, p_free_cap: caps.free,
    p_user_day_cap: userDayLimit(kind), p_cached: !!cached,
  });
  let { data, error } = v2;
  if (error && isMissingFunction(error)) {
    ({ data, error } = await service.rpc('ai_consume', {
      p_user: userId, p_kind: kind, p_global_cap: globalCap,
    }));
  }
  if (error) return { ok: false, status: 'quota_check', tier: 'free' };
  const r = data || {};
  return { ...r, ok: r.status === 'ok' };
}

/** PostgREST's "no such function" (PGRST202) or Postgres's (42883): the migration is not applied yet. */
export function isMissingFunction(error) {
  return error?.code === 'PGRST202' || error?.code === '42883';
}

/**
 * The 429 body for a refused consume. A per-user daily limit (day_cap) is
 * sent as the code the app already explains as "come back tomorrow"
 * (global_cap), which is true of a daily limit, with reason day_cap.
 */
export function capRefusalBody(quota) {
  const dayCap = quota.status === 'day_cap';
  return {
    code: dayCap ? 'global_cap' : quota.status,
    ...(dayCap ? { reason: 'day_cap' } : {}),
    tier: quota.tier,
    cap: quota.cap ?? 0,
    used: quota.used ?? 0,
  };
}

/**
 * Hand a unit back. Used when the AI call itself fails after quota was
 * already spent: a traveller must never lose an allowance to our outage.
 * Best-effort by design, a failed refund must not mask the original error.
 */
export async function refund(service, userId, kind) {
  try {
    await service.rpc('ai_refund', { p_user: userId, p_kind: kind });
  } catch { /* the original failure is what matters */ }
}

/** Read-only tier lookup, for deciding what a request is allowed to ask for. */
export async function resolveTier(service, userId) {
  const { data, error } = await service.rpc('ai_status', { p_user: userId });
  if (error || !data || data.error) return null;
  return data;
}

/**
 * Record a quota refusal, so the admin panel can count them.
 *
 * A refusal writes nothing anywhere on its own: ai_consume returns the status,
 * the caller turns it into a 429 and the fact is gone. That makes the two
 * counts unrecoverable after the fact, because ai_usage sitting exactly at a
 * cap looks identical whether nobody asked again or a hundred people did. The
 * two mean opposite things. user_cap refusals are demand for a pass. global_cap
 * refusals are the shared daily ceiling set too low, and whoever hit one got an
 * error for a generation they had already paid for.
 *
 * Best-effort and never awaited by the caller's happy path: telemetry must not
 * be able to fail or slow a traveller's request. Table is public.ai_cap_events,
 * migration 030. No user id, deliberately; who is at their cap is already
 * readable from the ledger, and this table only has to answer how often and to
 * whom by tier.
 */
export function logCapRejection(service, reason, kind, tier) {
  if (reason !== 'user_cap' && reason !== 'global_cap' && reason !== 'day_cap') return;
  try {
    service.from('ai_cap_events')
      .insert({ reason, kind, tier: tier || null })
      .then(() => {}, () => {});
  } catch { /* telemetry never fails a request */ }
}

/**
 * Record which model produced a generation (public.ai_model_events, migration
 * 028), without making the traveller wait for it.
 *
 * T038 meant this to be fire-and-forget but plan-day awaited the insert, so
 * every plan paid one database round trip for telemetry (T300-r). This helper
 * starts the insert and returns at once. The insert still runs to completion:
 * `waitUntil` is the Supabase Edge runtime's EdgeRuntime.waitUntil, which keeps
 * the worker alive after the response is sent, and a failure is logged with
 * console.error so a broken table shows up in the function logs rather than
 * silently. It never throws and never rejects.
 */
export function logModelEvent(service, row, waitUntil) {
  try {
    const p = Promise.resolve(service.from('ai_model_events').insert(row)).then(
      (res) => {
        if (res && res.error) console.error('ai_model_events insert failed:', res.error.message || res.error);
      },
      (e) => console.error('ai_model_events insert threw:', e && e.message ? e.message : e),
    );
    if (typeof waitUntil === 'function') waitUntil(p);
  } catch (e) {
    console.error('ai_model_events log failed:', e && e.message ? e.message : e);
  }
}

/* ── How a pass is sold (T460, then decision 0010, ROADMAP I-f). ──
 *
 * Both passes are one payment: the Trip Pass runs 60 days, the Year Pass
 * 365, and neither renews. T460 sold the Year Pass as a Stripe subscription;
 * that was undone before anything was sold live (migration 075). Kept here
 * (pure, no Stripe or Deno import) so the node tests can check them.
 */

/** The tiers sold as a subscription. None: no pass renews (decision 0010). */
export const RECURRING_TIERS = [];

/** Checkout mode for a tier: always a one-off payment. */
export function checkoutModeFor(tier) {
  return RECURRING_TIERS.includes(tier) ? 'subscription' : 'payment';
}

/**
 * The text of the checkbox Stripe shows (custom_text). A pass is a digital
 * service that starts at once, so this is the express request to start
 * inside the withdrawal period (Directive 2011/83/EU Art 7(3) and 14(3)).
 * It never says the buyer loses the right: they keep it and pay for the
 * days used (decision 0010).
 */
export function waiverText(tier, termsUrl) {
  const terms = `Viantra's [terms of service](${termsUrl}) say what a pass buys and how refunds work.`;
  return 'I ask Viantra to start my pass as soon as this payment completes. I understand that if I '
    + 'withdraw within 14 days I pay for the days my pass has run until then, and that my right to '
    + `withdraw ends once the pass has been fully supplied. ${terms}`;
}
