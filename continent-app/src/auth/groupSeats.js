/**
 * groupSeats.js: named seats for people not on Viantra yet (K1, owner
 * 2026-12-09/10, "a bit like Tricount"; migration 083).
 *
 * A group holds a name ("Sofie") before Sofie has an account, so the group
 * can go on. Sofie opens the group's link (082), signs in, sees "Who are
 * you?" with the open names and taps hers: claim_seat joins her and marks
 * the seat as hers. Only open seats are read; a claimed one is a member.
 *
 * Seats are inserted with an id made here and no read-back, the same as a
 * new group (the read rule cannot see a row inside its own insert).
 */
import { getSupabase } from '../lib/supabaseClient.js';

const TABLE = { circle: ['circle_seats', 'circle_id'], gtrip: ['group_trip_seats', 'group_id'] };

export const seatFromRow = (r) => ({ id: r.id, name: r.name, createdBy: r.created_by || null });

/** A seat's name: trimmed, one space between words, at most 40 characters. */
export function cleanSeatName(name) {
  return String(name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
}

/** Add named seats to a group. Resolves the new seats; throws on a fault. */
export async function addSeats(kind, groupId, names = []) {
  const [table, col] = TABLE[kind] || [];
  const clean = names.map(cleanSeatName).filter(Boolean);
  if (!table || !clean.length) return [];
  const supabase = await getSupabase();
  if (!supabase) throw new Error('offline');
  const rows = clean.map((name) => ({ id: crypto.randomUUID(), [col]: groupId, name }));
  const { error } = await supabase.from(table).insert(rows);
  if (error) throw error;
  return rows.map((r) => ({ id: r.id, name: r.name, createdBy: null }));
}

/** Remove an open seat (its maker or the group's owner). */
export async function removeSeat(kind, seatId) {
  const [table] = TABLE[kind] || [];
  const supabase = await getSupabase();
  if (!supabase || !table) throw new Error('offline');
  const { error } = await supabase.from(table).delete().eq('id', seatId);
  if (error) throw error;
}

/** What the link opens to: { title, owner, seats: [{ id, name }] }, or null
 *  for a wrong link. Throws on a fault (083 not applied answers an error). */
export async function linkSeats({ kind, id, key }) {
  const supabase = await getSupabase();
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.rpc('link_seats', { kind, gid: id, k: key });
  if (error) throw error;
  if (!data) return null;
  return { title: data.title || '', owner: data.owner || '', seats: Array.isArray(data.seats) ? data.seats : [] };
}

/** Take a seat over. Resolves 'claimed', 'taken' (still in) or 'invalid'. */
export async function claimSeat({ kind, id, key }, seatId) {
  const supabase = await getSupabase();
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.rpc('claim_seat', { kind, gid: id, k: key, seat: seatId });
  if (error) throw error;
  return data === 'claimed' || data === 'taken' ? data : 'invalid';
}

/* The link being answered on "Who are you?": App holds it here when the
   link's group has open seats, and the screen reads it. One at a time. */
let pendingClaim = null;
export function holdClaim(c) { pendingClaim = c; }
export function heldClaim() { return pendingClaim; }
