/**
 * circleDecided.js, what migration 081 adds to a circle (K1, reel tabs v2,
 * owner's answer 11, 2026-12-04; `supabase/migrations/081_circle_decided_leave.sql`):
 *
 *   the trip the circle made     circles.trip_plan_id (the owner writes it)
 *   when it was made             circles.decided_at (the database fills it)
 *
 * so a circle whose trip was made opens on Decided after a reload, not on
 * step 5 again. 081 is written but the owner applies it. Until then this
 * hides itself, the 080 way: once a session a cheap read asks whether the
 * column is there (42703 when it is not); an unknown answer shows nothing.
 *
 * Under ?friendsmock=circle081 (080 and 081 applied) the probe answers yes
 * and the made trip is kept in sessionStorage, so a reload in the verify
 * script sees it. Every other ?friendsmock answers "not applied".
 */
import { useCallback, useEffect, useState } from 'react';
import { getSupabase } from '../../lib/supabaseClient.js';
import { FRIENDS_MOCK, IS_FRIENDS_MOCK } from '../friendsMock.js';

const MOCK_KEY = 'viantra.circle081.decided';
let probed = null;

/** -> true (081 is there), false (it is not), null (could not tell). */
export async function circleDecidedReady() {
  if (IS_FRIENDS_MOCK) return FRIENDS_MOCK === 'circle081';
  if (probed === true || probed === false) return probed;
  if (probed) return probed;
  probed = (async () => {
    const supabase = await getSupabase();
    if (!supabase) return null;
    const { error } = await supabase.from('circles').select('trip_plan_id').limit(1);
    if (!error) return true;
    if (error.code === '42703' || error.code === 'PGRST204') return false;
    return null;
  })().then((v) => { probed = v === null ? null : v; return v; }, () => { probed = null; return null; });
  return probed;
}

const mockAll = () => { try { return JSON.parse(sessionStorage.getItem(MOCK_KEY) || '{}'); } catch { return {}; } };

/** -> the made trip's id, or null. */
export async function loadCircleDecided(circleId) {
  if (IS_FRIENDS_MOCK) return mockAll()[circleId] || null;
  const supabase = await getSupabase();
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.from('circles').select('trip_plan_id').eq('id', circleId).maybeSingle();
  if (error) throw error;
  return data?.trip_plan_id || null;
}

/** The owner stores the trip the circle made (081's guard checks it is theirs). */
export async function setCircleDecided(circleId, planId) {
  if (IS_FRIENDS_MOCK) {
    try { sessionStorage.setItem(MOCK_KEY, JSON.stringify({ ...mockAll(), [circleId]: planId })); } catch { /* private mode */ }
    return;
  }
  const supabase = await getSupabase();
  if (!supabase) throw new Error('offline');
  const { error } = await supabase.from('circles').update({ trip_plan_id: planId }).eq('id', circleId);
  if (error) throw error;
}

/** One circle's made trip for a screen: { ready, planId, loaded }. */
export function useCircleDecided(circleId) {
  const [st, setSt] = useState({ ready: false, planId: null, loaded: false });
  const load = useCallback(async () => {
    const ok = await circleDecidedReady();
    if (!ok || !circleId) { setSt({ ready: false, planId: null, loaded: true }); return; }
    try { setSt({ ready: true, planId: await loadCircleDecided(circleId), loaded: true }); } catch { setSt({ ready: false, planId: null, loaded: true }); }
  }, [circleId]);
  useEffect(() => { load(); }, [load]);
  return { ...st, reload: load };
}
