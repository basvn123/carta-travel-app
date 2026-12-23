/**
 * Where a listed route's own page lives, so a PDF (which cannot carry a
 * download button) can print the address where its GPX downloads (T632).
 * The same hash shapes TrailPage and CyclePage read at startup:
 * "#trail=ID&tc=CC" and "#cycle=ID&cc=CC".
 */
const CC_RE = /^[A-Z]{2}$/;

export function routePageUrl(activity, row, base = '') {
  if (!row || !Number.isInteger(Number(row.id)) || Number(row.id) <= 0) return '';
  const cc = String(row.cc || '').toUpperCase();
  const ccPart = CC_RE.test(cc) ? `&${activity === 'cycling' ? 'cc' : 'tc'}=${cc}` : '';
  const key = activity === 'cycling' ? 'cycle' : 'trail';
  return `${base}#${key}=${Number(row.id)}${ccPart}`;
}

/** The page address with its origin, in the browser; the bare hash elsewhere. */
export function routePageUrlHere(activity, row) {
  if (typeof window === 'undefined') return routePageUrl(activity, row);
  return routePageUrl(activity, row, `${window.location.origin}${window.location.pathname}`);
}

/**
 * The address of an open trail page (G13): "#trail=63478&tc=AL", or the
 * address with any trail hash taken off when `tr` is null. Only our own two
 * params change; whatever else the hash carries (a Supabase auth return)
 * stays. Pure, so the tab can write it and a test can hold it.
 */
export function trailHash(hash, tr) {
  const raw = String(hash || '').replace(/^#/, '');
  const params = new URLSearchParams(raw);
  params.delete('trail');
  params.delete('tc');
  if (tr && Number.isInteger(Number(tr.id)) && Number(tr.id) > 0) {
    const cc = String(tr.country || tr.cc || '').toUpperCase();
    params.set('trail', String(Number(tr.id)));
    if (CC_RE.test(cc)) params.set('tc', cc);
  }
  const out = params.toString();
  return out ? `#${out}` : '';
}

/** The hash keys of every outdoor page: its own, and its country's. */
const PAGE_KEYS = { trail: ['trail', 'tc'], beach: ['beach', 'bc'], lake: ['lake', 'lc'], mountain: ['mtn', 'mc'], cycle: ['cycle', 'cc'], tour: ['tour', null] };

/**
 * The address of an open outdoor page of any kind (K1), so a reload keeps it
 * and a copied link opens it: "#lake=si-lake-bled-Q207302&lc=SI", the shapes
 * App reads at startup. `page` is { layer, id, cc } or null, which takes
 * every page's keys off. Whatever else the hash carries stays.
 */
export function pageHash(hash, page) {
  const params = new URLSearchParams(String(hash || '').replace(/^#/, ''));
  for (const [key, land] of Object.values(PAGE_KEYS)) { params.delete(key); if (land) params.delete(land); }
  const keys = page && PAGE_KEYS[page.layer];
  if (keys && page.id != null && page.id !== '') {
    const cc = String(page.cc || '').toUpperCase();
    params.set(keys[0], String(page.id));
    if (keys[1] && CC_RE.test(cc)) params.set(keys[1], cc);
  }
  const out = params.toString();
  return out ? `#${out}` : '';
}
