/**
 * circleNotes.js, a group's shared notes per step (K1, Friends round 4,
 * decision.md "Notes per step"; migration 086's circle_notes).
 *
 *   step     'who' | 'when' | 'where' | 'trip' | 'done'
 *   a note   { id, step, author, body, createdAt }, at most 1000 characters
 *
 * Members read every note of their group; each author adds and deletes only
 * their own (086's policies). Documents stay on the device (the product
 * principle), so there is no file here.
 *
 * 086 is written but the owner applies it. Until then the table is missing
 * (PGRST205 or 42P01) and `loadCircleNotes` answers { missing: true }, so the
 * notes sheet shows its quiet empty state and no field. Under ?friendsmock a
 * fixture in memory stands in (one note of Sam's on Where).
 */
import { useCallback, useEffect, useState } from 'react';
import { getSupabase } from '../../lib/supabaseClient.js';
import { FRIENDS_MOCK, IS_FRIENDS_MOCK, MOCK_ME } from '../friendsMock.js';

export const NOTE_STEPS = ['who', 'when', 'where', 'trip', 'done'];
export const NOTE_MAX = 1000;

const missingTable = (err) => ['PGRST205', '42P01', '42501'].includes(err?.code);

const MOCK = FRIENDS_MOCK === 'circle' ? [] : [
  { id: 'n-1', circleId: 'c-family', step: 'where', author: 'u-sam', body: 'Lissabon in juli is warm, maar de avonden aan de rivier zijn het waard.', createdAt: '2026-12-10T19:12:00Z' },
  { id: 'n-2', circleId: 'c-unif', step: 'where', author: 'u-jo', body: 'Kotor alleen als we een auto huren.', createdAt: '2026-12-11T08:40:00Z' },
];

/** -> { missing, notes: [{ id, step, author, body, createdAt }] } for one step, oldest first. */
export async function loadCircleNotes(circleId, step) {
  if (IS_FRIENDS_MOCK) {
    return { missing: false, notes: MOCK.filter((n) => n.circleId === circleId && n.step === step).map((n) => ({ ...n })) };
  }
  const supabase = await getSupabase();
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.from('circle_notes')
    .select('id, step, author, body, created_at').eq('circle_id', circleId).eq('step', step)
    .order('created_at', { ascending: true }).limit(200);
  if (error) {
    if (missingTable(error)) return { missing: true, notes: [] };
    throw error;
  }
  return { missing: false, notes: (data || []).map((r) => ({ id: r.id, step: r.step, author: r.author, body: r.body, createdAt: r.created_at })) };
}

/** Adds your note; -> the stored note. */
export async function addCircleNote(circleId, step, body) {
  const text = String(body || '').trim();
  if (!NOTE_STEPS.includes(step)) throw new Error('bad_step');
  if (!text || text.length > NOTE_MAX) throw new Error('bad_body');
  if (IS_FRIENDS_MOCK) {
    const n = { id: `n-${Date.now()}`, circleId, step, author: MOCK_ME, body: text, createdAt: new Date().toISOString() };
    MOCK.push(n);
    return { ...n };
  }
  const supabase = await getSupabase();
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.from('circle_notes').insert({ circle_id: circleId, step, body: text })
    .select('id, step, author, body, created_at').single();
  if (error) throw error;
  return { id: data.id, step: data.step, author: data.author, body: data.body, createdAt: data.created_at };
}

/** Deletes your own note (anyone else's matches no row under 086's policy). */
export async function deleteCircleNote(noteId) {
  if (IS_FRIENDS_MOCK) {
    const i = MOCK.findIndex((n) => n.id === noteId);
    if (i >= 0) MOCK.splice(i, 1);
    return;
  }
  const supabase = await getSupabase();
  if (!supabase) throw new Error('offline');
  const { error } = await supabase.from('circle_notes').delete().eq('id', noteId);
  if (error) throw error;
}

/** One step's notes for a sheet: { state: 'loading' | 'ready' | 'missing' | 'failed', notes, reload }. */
export function useCircleNotes(circleId, step, on = true) {
  const [st, setSt] = useState({ state: 'loading', notes: [] });
  const load = useCallback(async () => {
    if (!circleId || !step) return;
    try {
      const r = await loadCircleNotes(circleId, step);
      setSt({ state: r.missing ? 'missing' : 'ready', notes: r.notes });
    } catch {
      setSt((cur) => ({ ...cur, state: 'failed' }));
    }
  }, [circleId, step]);
  useEffect(() => { if (on) load(); }, [on, load]);
  return { ...st, reload: load, setNotes: (fn) => setSt((cur) => ({ ...cur, notes: fn(cur.notes) })) };
}
