/**
 * hubData.js, what a group's page reads beyond the kring itself (K1, Friends
 * round 3; `.work/2026-12-12-friends-round3/build-plan.md` lane 2):
 *
 *   the group's photo    migration 085 (`supabase/migrations/085_circle_cover.sql`):
 *                        circles.cover_place or circles.cover_photo, written
 *                        by any joined member through circle_set_cover()
 *   its costs and trips  the kring's ledger (circleLedger.js, lane 3): the
 *                        group trips of the kring, one per trip, and the
 *                        "Zonder reis" ledger
 *
 * 085 is written but the owner applies it. Until then the photo part hides
 * itself, the 081 way: once a session a cheap read asks whether the column
 * is there (42703 when it is not) and no 085 column is read before that call
 * said yes. Under ?friendsmock the fixture in hubMock.js stands in.
 */
import { useCallback, useEffect, useState } from 'react';
import { getSupabase } from '../../lib/supabaseClient.js';
import { IS_FRIENDS_MOCK } from '../friendsMock.js';
import { MOCK_COVER_APPLIED, mockCover, setMockCover } from './hubMock.js';
import { useCircleLedger } from './circleLedger.js';

let probed = null;

/** -> true (085 is there), false (it is not), null (could not tell). */
export async function circleCoverReady() {
  if (IS_FRIENDS_MOCK) return MOCK_COVER_APPLIED;
  if (probed === true || probed === false) return probed;
  if (probed) return probed;
  probed = (async () => {
    const supabase = await getSupabase();
    if (!supabase) return null;
    const { error } = await supabase.from('circles').select('cover_place').limit(1);
    if (!error) return true;
    if (error.code === '42703' || error.code === 'PGRST204') return false;
    return null;
  })().then((v) => { probed = v === null ? null : v; return v; }, () => { probed = null; return null; });
  return probed;
}

/** -> { place, photo } for one group (both null: the first place's photo). */
export async function loadCircleCover(circleId) {
  if (IS_FRIENDS_MOCK) return mockCover(circleId);
  const supabase = await getSupabase();
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.from('circles').select('cover_place, cover_photo').eq('id', circleId).maybeSingle();
  if (error) throw error;
  return { place: data?.cover_place || null, photo: data?.cover_photo || null };
}

/** A joined member chooses the group's photo: a place id, or an own photo (a JPEG data URL). */
export async function saveCircleCover(circleId, { place = null, photo = null }) {
  if (IS_FRIENDS_MOCK) { setMockCover(circleId, { place, photo }); return; }
  const supabase = await getSupabase();
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.rpc('circle_set_cover', { c: circleId, p_place: place, p_photo: photo });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
}

/**
 * The group's photo: { ready, loaded, place, photo, choose }. `ready` is 085
 * being there (only then the page offers "Foto"); `choose` saves and shows
 * the new photo at once, and puts the old one back if the save fails.
 */
export function useCircleCover(circleId) {
  const [st, setSt] = useState({ ready: false, loaded: false, place: null, photo: null });
  useEffect(() => {
    let live = true;
    if (!circleId) return undefined;
    circleCoverReady().then(async (ok) => {
      if (!live) return;
      if (!ok) { setSt({ ready: false, loaded: true, place: null, photo: null }); return; }
      try {
        const v = await loadCircleCover(circleId);
        if (live) setSt({ ready: true, loaded: true, ...v });
      } catch {
        if (live) setSt({ ready: true, loaded: true, place: null, photo: null });
      }
    });
    return () => { live = false; };
  }, [circleId]);
  const choose = useCallback(async (next) => {
    const before = st;
    setSt((s) => ({ ...s, place: next.place || null, photo: next.photo || null }));
    try {
      await saveCircleCover(circleId, next);
      return true;
    } catch {
      setSt(before);
      return false;
    }
  }, [circleId, st]);
  return { ...st, choose };
}

/* An own photo, small enough for 085's check (400 000 characters): the
 * picture downscaled in the browser, first to 1000 px, then smaller if it
 * still does not fit. -> a JPEG data URL, or null when it cannot be read. */
const COVER_MAX = 400000;
export function readCover(file) {
  return new Promise((resolve) => {
    if (!file || !/^image\//.test(file.type || '')) { resolve(null); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.onload = () => {
      URL.revokeObjectURL(url);
      for (const [edge, q] of [[1000, 0.72], [800, 0.66], [640, 0.6], [480, 0.55]]) {
        const scale = Math.min(1, edge / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        const out = canvas.toDataURL('image/jpeg', q);
        if (out.length <= COVER_MAX) { resolve(out); return; }
      }
      resolve(null);
    };
    img.src = url;
  });
}

/* The kring's ledger, across its trips and "Zonder reis" (circleLedger.js). */
export const useHubLedger = useCircleLedger;
