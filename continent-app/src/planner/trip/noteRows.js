/* The Notities tab's rows as data (K1 trip overview phase 4, TripNotes.jsx). */

/**
 * The trip's notes as rows, grouped by trip day with the newest day on top
 * and the newest note first; the notes for the whole trip (day null, and
 * the trip's one notes text from before, `extras.notes`) close the list.
 */
export function noteGroups(rows = [], tripText = '') {
  const byDay = new Map();
  for (const r of rows) {
    if (!r || typeof r.id !== 'string') continue;
    const day = Number.isFinite(Number(r.day)) && Number(r.day) > 0 ? Number(r.day) : null;
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(r);
  }
  if (String(tripText || '').trim()) {
    if (!byDay.has(null)) byDay.set(null, []);
    byDay.get(null).push({ id: 'trip-text', day: null, title: '', text: tripText, at: null, by: null, tripText: true });
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => (a == null ? 1 : b == null ? -1 : b - a))
    .map(([day, list]) => ({ day, notes: [...list].sort((x, y) => (Number(y.at) || 0) - (Number(x.at) || 0)) }));
}

/**
 * The Notities tab as drawn (K1 trip overview phase 5c, comp v3 section 5):
 * the whole trip's notes pinned on top (not tied to a day; day null in
 * `extras.noteRows`, plus the old `extras.notes` text), then the days, newest
 * day first. Same rows as noteGroups, so old notes keep working unchanged.
 */
export function notePlan(rows = [], tripText = '') {
  const groups = noteGroups(rows, tripText);
  return {
    whole: groups.find((g) => g.day == null)?.notes || [],
    days: groups.filter((g) => g.day != null),
  };
}
