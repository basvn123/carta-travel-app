/**
 * costs/guest.js, the guest page's pure parts (K1 reel tabs v2, G15 phase 2,
 * build-plan-costs.md section E), so node can test them.
 */

/**
 * Which screen the guest page draws.
 *   token      the link's token, or null
 *   available  the probe: undefined (asking), true, false (079 missing), null (no answer)
 *   error      the last refusal word on open, or null
 *   loaded     the snapshot is in
 *   joined     the snapshot names you (me.person)
 * -> 'loading' | 'gone' | 'tooMany' | 'offline' | 'who' | 'costs'
 * One screen for every dead end: unknown, revoked and expired links, a deleted
 * ledger and a missing 079 all read as `gone`, so nothing can be told apart.
 */
export function guestScreen({ token, available, error = null, loaded = false, joined = false }) {
  if (!token || available === false) return 'gone';
  if (error === 'too_many') return 'tooMany';
  if (error === 'offline' || available === null) return 'offline';
  if (error) return 'gone';
  if (!loaded || available === undefined) return 'loading';
  return joined ? 'costs' : 'who';
}

/** The ledger's dates in the reader's language: { from, to } (to null for one day), or null. */
export function guestDates(startsOn, endsOn, lang = 'en') {
  const day = (iso) => {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')) ? new Date(`${iso}T12:00:00Z`) : null;
    return d && !Number.isNaN(d.getTime()) ? d : null;
  };
  const a = day(startsOn);
  const b = day(endsOn);
  if (!a) return null;
  const f = (d, o) => new Intl.DateTimeFormat(lang, { timeZone: 'UTC', ...o }).format(d);
  const full = { day: 'numeric', month: 'long' };
  if (!b || b.getTime() === a.getTime()) return { from: f(a, full), to: null };
  // Both dates in full: a day alone reads wrong in languages that put the month first.
  return { from: f(a, full), to: f(b, full) };
}

/** A typed name 079 would take: 1 to 40 characters, no control characters, no link. */
export function guestNameOk(s) {
  const v = String(s ?? '').trim();
  // eslint-disable-next-line no-control-regex -- refusing control characters is the point
  return v.length >= 1 && v.length <= 40 && !/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(v) && !/http/i.test(v);
}

/** The refusal words of a join that keep the guest on "Who are you?", each with its line. */
export const JOIN_LINES = Object.freeze({
  taken: 'gc.taken', name_taken: 'gc.taken', no_person: 'gc.taken', bad_name: 'gc.badName', full: 'gc.full', locked: 'gc.lockedJoin',
});
