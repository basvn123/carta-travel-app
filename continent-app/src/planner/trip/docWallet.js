/* The Notities tab's documents as a wallet of passes (K1 trip overview phase 5c, TripNotes.jsx). */

// A file named like a boarding pass or a flight ticket gets the flight pass
// (its word and the barcode band); the store keeps no other kind.
const FLIGHT = /board|flight|vlucht|instap|flug|vuelo|volo|e-?ticket/i;

const isPdf = (f) => String(f?.type || '').includes('pdf') || /\.pdf$/i.test(String(f?.name || ''));

/** 'flight', 'pdf', 'image' or 'file', from the file's name and type alone. */
export function passKind(f) {
  const name = String(f?.name || '');
  if (FLIGHT.test(name)) return 'flight';
  if (isPdf(f)) return 'pdf';
  return String(f?.type || '').startsWith('image/') ? 'image' : 'file';
}

/** The name without its extension, underscores read as spaces. */
export function passTitle(name = '') {
  const base = String(name).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
  return base || String(name);
}

/** The pass's right-hand key: the file's own extension (PDF, JPG), '' when it has none. */
export function passKey(f) {
  const m = String(f?.name || '').match(/\.([a-z0-9]{2,4})$/i);
  if (m) return m[1].toUpperCase();
  return isPdf(f) ? 'PDF' : '';
}

/**
 * The files (newest first, as listFiles gives them) as passes from the back
 * of the stack to the front: the newest stands in front. `depth` is 0 for
 * the front pass, 1 for the one behind it, and so on (it picks the umber).
 */
export function walletPasses(files = []) {
  const list = [...files].reverse();
  return list.map((file, i) => ({
    file, kind: passKind(file), title: passTitle(file.name), key: passKey(file), depth: list.length - 1 - i,
  }));
}

/* K1 Reizen round 3 (comp v9 "Boekingen", owner W12): Boekingen is a wallet
   of document kinds, one card each. Vlucht, Verblijf and Verzekering always
   stand; Paspoort of ID and Overig join once they hold a file or are added
   with the +. */
export const DOC_KINDS = ['flight', 'stay', 'insurance', 'id', 'other'];
const BASE_KINDS = ['flight', 'stay', 'insurance'];

/** A file's kind: the one it was filed under, else a flight by its name, else other. */
export function fileKind(f) {
  if (DOC_KINDS.includes(f?.kind)) return f.kind;
  return passKind(f) === 'flight' ? 'flight' : 'other';
}

/**
 * The wallet's cards in the stack's order (back to front), each with its
 * files newest first. `extra` are kinds added by hand that hold nothing yet;
 * `custom` the count of bookings typed by hand (they live on Overig).
 */
export function walletCards(files = [], { extra = [], custom = 0 } = {}) {
  const by = new Map(DOC_KINDS.map((k) => [k, []]));
  for (const f of files) by.get(fileKind(f)).push(f);
  const newest = (list) => [...list].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  return DOC_KINDS
    .filter((k) => BASE_KINDS.includes(k) || by.get(k).length > 0 || extra.includes(k) || (k === 'other' && custom > 0))
    .map((kind) => ({ kind, files: newest(by.get(kind)) }));
}

/** The kinds the + can still add (not already a card). */
export function kindsToAdd(cards = []) {
  const shown = new Set(cards.map((c) => c.kind));
  return DOC_KINDS.filter((k) => !shown.has(k));
}
