import { getSupabase } from '../lib/supabaseClient.js';

export async function fetchSavedTrips(userId) {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from('saved_trips')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function saveTrip(userId, trip) {
  const supabase = await getSupabase();
  const { error } = await supabase.from('saved_trips').insert({
    user_id: userId,
    destination_id: trip.destinationId,
    city: trip.city,
    country: trip.country,
    depart_date: trip.departDate,
    return_date: trip.returnDate,
    choices: trip.choices,
    label: trip.label || null,
  });
  if (error) throw error;
}

export async function deleteTrip(id) {
  const supabase = await getSupabase();
  const { error } = await supabase.from('saved_trips').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchUserSettings(userId) {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from('user_settings')
    .select('settings')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data?.settings || null;
}

/**
 * J-10: the account takes each changed key by its own clock (migration 089) and answers { settings, key_times, part_times,
 * now } as they then stand; an empty list only reads. PGRST202 or 42883 on a project without it. `userId` is whose settings these are:
 * the server refuses when somebody else is signed in by the time the request arrives.
 */
export async function mergeUserSettings(changes, userId) {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc('merge_user_settings', { p_changes: changes, p_user: userId });
  if (error) throw error;
  return data;
}

export async function saveUserSettings(userId, settings) {
  const supabase = await getSupabase();
  const { error } = await supabase
    .from('user_settings')
    .upsert({ user_id: userId, settings, updated_at: new Date().toISOString() });
  if (error) throw error;
}
