/**
 * aiDayPlan.js, the client half of the AI day planner.
 *
 * Builds the candidate deck the Edge Function is allowed to sequence (always
 * from Viantra's own catalogue, never the model's memory), invokes the
 * `plan-day` function through Supabase (so the AI key stays server-side),
 * and maps the validated response back into the day planner's own language:
 * assignment indices for catalogue stops, "discovery" extras for the rest.
 *
 * The AI is an enhancer, not a dependency: every failure path (guest, quota
 * spent, function missing, network down) resolves to a typed code the modal
 * turns into the deterministic built-in planner as a fallback.
 */
import { getSupabase } from '../lib/supabaseClient.js';
import { E2E_SEAMS } from '../lib/e2eSeams.js';
import { cityLabel } from '../lib/placeName.js';
import { reportEdgeFailure } from './edgeFailure.js';
import { trackAiCall } from '../lib/launchEvents.js';
import {
  pickerDeck, dwellMinutes, poiRating, poiCategory, isMustSee, poiKind, poiMapCat,
} from './dayDraft.js';

/**
 * The whitelist of places the AI may schedule: the same quality-ranked deck
 * the map pins come from, minus what other days already claimed. `id` is the
 * ORIGINAL index into the city's items array, stringified, which is exactly
 * what the planner's assignments speak.
 */
export function buildAiCandidates({ items, walkable, excludeIdx, interests, limit = 22, forceIdx = null, town = null }) {
  const eligible = excludeIdx && excludeIdx.size
    ? new Set([...(walkable || [])].filter((i) => !excludeIdx.has(i)))
    : walkable;
  const deck = pickerDeck(items, interests || [], limit, eligible, town);
  // Places the traveller named themselves (the ideas step) must be ON the
  // deck whatever the ranking thought of them: a day built around the
  // Alhambra cannot offer the model a list the Alhambra is missing from.
  // They are prepended, not appended, so a full deck drops its weakest
  // entries rather than the ones that were asked for by name.
  const forced = [];
  if (forceIdx && forceIdx.size) {
    const have = new Set(deck.map((d) => d.idx));
    for (const idx of forceIdx) {
      if (have.has(idx)) continue;
      const item = items?.[idx];
      // Walkability is not a veto here. The traveller asked for it; a stop
      // they named being out of easy reach is the router's problem to solve,
      // not a reason to pretend it does not exist.
      if (item && item.name) forced.push({ item, idx });
    }
  }
  // A forced place must also survive the SLICE. Prepending puts it at the
  // front, but a deck already at `limit` would then push the last entries
  // off the end, so the cap grows to hold everything that was asked for.
  const out = forced.length ? [...forced, ...deck].slice(0, Math.max(limit, forced.length)) : deck;
  return out.map(({ item, idx }) => ({
    id: String(idx),
    name: item.name,
    kind: poiKind(item) || item.kind || '',
    cat: poiCategory(item),
    lat: item.lat,
    lon: item.lon,
    rating: poiRating(item).score,
    // A place the traveller named IS a must-see for this day, whatever the
    // catalogue's own fame ranking thinks of it: they told us it is the
    // point of the trip, which is stronger evidence than a rating tier.
    mustSee: isMustSee(item) || Boolean(forceIdx && forceIdx.has(idx)),
    dwellMin: dwellMinutes(poiKind(item) || item.kind),
    desc: (item.desc || '').slice(0, 150),
  }));
}

/**
 * Call the Edge Function. The payload carries the traveller's answers, the
 * optional chat `profile` (walking budget, terrain, interests and the rest)
 * and the candidate list; the key itself never leaves the server.
 *
 * Resolves to { ok: true, plan } or
 * { ok: false, code } where code is one of: no_auth_config, auth, user_cap,
 * global_cap, no_ai, too_few, ai_busy, ai_error, ai_timeout, ai_bad_output,
 * network.
 */
/* The verify seam (T823), same precedent as ?savedmock and ?coplanmock:
 * ?aiplanmock answers plan-day from the day's own candidates, so "Let Viantra
 * plan them" can be walked headlessly without an account or a model call.
 * ?aiplanmock=busy3 fails the third call with ai_busy. Compiled out of any
 * build without VITE_E2E_SEAMS. */
export const AI_PLAN_MOCK = E2E_SEAMS && typeof window !== 'undefined'
  ? new URLSearchParams(window.location.search).get('aiplanmock')
  : null;
let mockCalls = 0;
function mockAiDayPlan(payload) {
  mockCalls += 1;
  const failAt = Number((AI_PLAN_MOCK || '').match(/busy(\d+)/)?.[1] || 0);
  return new Promise((resolve) => setTimeout(() => {
    if (failAt && mockCalls === failAt) { resolve({ ok: false, code: 'ai_busy' }); return; }
    const picks = (payload.candidates || []).slice(0, 4);
    resolve({ ok: true, plan: {
      summary: `A mock day in ${cityLabel(payload.dest?.city || '')}.`,
      stops: picks.map((c, i) => ({ id: c.id, name: c.name || `Stop ${i + 1}`, arrive: `${9 + i * 2}:00`, dwellMin: 60, why: '' })),
      totals: null, meta: { mock: true },
    } });
  }, 350));
}

export async function requestAiDayPlan(payload) {
  if (AI_PLAN_MOCK != null) return mockAiDayPlan(payload);
  // The client loads on first use; a chunk that fails to arrive is the
  // network failing, and reads as one.
  const supabase = await getSupabase().catch(() => false);
  if (supabase === false) return { ok: false, code: 'network' };
  if (!supabase) return { ok: false, code: 'no_auth_config' };
  try {
    // The denominator of the AI failures rate (048, T215-d).
    trackAiCall('plan-day');
    const { data, error } = await supabase.functions.invoke('plan-day', { body: payload });
    if (error) {
      let code = 'ai_error';
      let upstream = null;
      try {
        const body = await error.context?.json?.();
        // Only our own string codes: the gateway's {code:"NOT_FOUND"} for an
        // undeployed function must map to "not switched on", not "hiccup".
        if (typeof body?.code === 'string') code = body.code;
        if (typeof body?.status === 'number') upstream = body.status;
      } catch { /* non-JSON error body */ }
      if (code === 'NOT_FOUND' || error.context?.status === 404) code = 'no_ai';
      // Recorded before the caller sees the result, so before any message.
      reportEdgeFailure('plan-day', code, { http: error.context?.status, upstream });
      return { ok: false, code };
    }
    if (!data || !Array.isArray(data.stops) || !data.stops.length) {
      reportEdgeFailure('plan-day', 'ai_bad_output', { origin: 'client' });
      return { ok: false, code: 'ai_bad_output' };
    }
    return { ok: true, plan: data };
  } catch {
    return { ok: false, code: 'network' };
  }
}

/**
 * Put the catalogue's own photo (and category) back on each proposed stop.
 *
 * The Edge Function is sent a deliberately thin candidate deck and answers
 * with names, coordinates and reasons: sending image URLs to a language model
 * would be paying tokens for something we already hold locally. So the picture
 * is rejoined here, on the way back, through the one link the two halves share:
 * `id` is the stop's ORIGINAL index into the city's items array.
 *
 * Bot finds live outside the catalogue and have no photo by definition; they
 * keep their glyph. Returns a new plan, the argument is untouched.
 */
export function decorateAiStops(plan, items) {
  if (!plan?.stops?.length) return plan;
  return {
    ...plan,
    stops: plan.stops.map((s) => {
      if (s.external) return s;
      const idx = Number(s.id);
      const item = Number.isInteger(idx) ? items?.[idx] : null;
      if (!item) return s;
      return {
        ...s,
        img: item.img || '',
        cat: poiMapCat(item),
        kind: poiKind(item) || item.kind || '',
        mustSee: isMustSee(item),
      };
    }),
  };
}

/**
 * Split a validated AI plan into what the existing planner machinery eats:
 * `orderedIdx` (original item indices, in the AI's optimized visit order,
 * becoming the day's assignments, numbered pins and OSRM walking route) and
 * `extras` (the flagged discoveries, rendered as their own map pins). A last
 * belt-and-braces pass keeps only indices that genuinely exist and carry
 * coordinates, so a malformed id can never crash the timeline.
 */
export function splitAiPlan(plan, items) {
  const orderedIdx = [];
  const extras = [];
  for (const s of plan?.stops || []) {
    if (s.external) {
      // Unmapped discoveries (the server could not place them) are kept too:
      // the traveller's own wish must never silently vanish. No coordinates
      // means no pin, only the listed line with its "custom location" note.
      if (s.name) {
        const mapped = Number.isFinite(s.lat) && Number.isFinite(s.lon);
        extras.push({
          name: s.name,
          lat: mapped ? s.lat : null,
          lon: mapped ? s.lon : null,
          arrive: s.arrive || null,
          dwellMin: s.dwellMin || 45,
          why: s.why || '',
          isEvent: !!s.isEvent,
          unmapped: !mapped,
        });
      }
      continue;
    }
    const idx = Number(s.id);
    const item = Number.isInteger(idx) ? items?.[idx] : null;
    if (item && item.lat != null && item.lon != null && !orderedIdx.includes(idx)) {
      orderedIdx.push(idx);
    }
  }
  return { orderedIdx, extras };
}
