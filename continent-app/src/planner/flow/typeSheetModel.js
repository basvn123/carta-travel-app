/**
 * typeSheetModel.js, what Plan home's typed sheet knows (K1, reel tabs v2,
 * checkpoint C). Pure, so node tests hold it (tests/typeSheet.test.mjs).
 *
 * The sheet keeps two things: the words in its field, read by the same
 * parser Tell uses and shown as chips, and the picks tapped (a recommended
 * place, a month, a budget). Nothing is guessed in silence: every chip can
 * be removed, and removing a typed one cuts only its own words from the
 * field, so what reaches Tell is what the traveller still sees.
 */
import { parseTrip, FIELD_SCREEN } from '../../lib/plan/parseTrip.js';
import { tellChips, tellSettings } from './tellChips.js';
import { normalizeSettings } from './tripSettings.js';

/**
 * The seed the taps make (lib/plan/seed.js makeSeed checks it): the place
 * and the budget are pinned, as the old door's budget chip was, so Plan does
 * not ask them again; the month only prefills When, whose length is still
 * the traveller's to say.
 *
 *   place   { kind: 'place' | 'country', id, iso2, name } or null
 *   month   1 to 12, 'any', or null
 *   budget  euros for the trip, a person's, or null
 */
export function sheetSeed({ place = null, month = null, budget = null } = {}) {
  const seed = { source: 'door' };
  const pins = [];
  if (place?.id) {
    seed.places = [{ kind: place.kind === 'country' ? 'country' : 'place', id: String(place.id), iso2: place.iso2 || '', name: place.name || '' }];
    seed.label = place.name || '';
    pins.push('places');
  }
  if (month === 'any') seed.when = { mode: 'any' };
  else if (Number(month) >= 1 && Number(month) <= 12) seed.when = { mode: 'months', months: [Number(month)] };
  if (Number(budget) > 0) {
    seed.budget = { eur: Number(budget), kind: 'total', per: 'person', mode: 'soft' };
    pins.push('budget');
  }
  if (!seed.places && !seed.when && !seed.budget) return null;
  return { ...seed, pins };
}

/** The words as Tell would read them: the parse and the chips the words gave. */
export function typedChips(text, parseCtx = {}, opts = {}) {
  const parsed = parseTrip(text, parseCtx);
  const now = tellSettings(normalizeSettings({}), parsed, {});
  const chips = tellChips(now.settings, parsed, { t: (k) => k, ...opts, choices: now.choices })
    .filter((c) => !c.missing && now.words.includes(c.screen));
  return { parsed, chips };
}

const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** The traveller's own words behind one chip ("in May"; "Lisbon"), or ''. */
export function saidOf(parsed, chip) {
  const F = parsed?.fields || {};
  const key = String(chip?.key || '');
  if (key.startsWith('place:')) {
    const parts = String(F.places?.said || '').split(', ').filter(Boolean);
    const want = fold(chip.text);
    const own = parts.filter((p) => fold(p).includes(want) || want.includes(fold(p)));
    return (own.length ? own : parts).join(', ');
  }
  const names = key === 'nights' ? ['nights'] : key === 'when' ? ['when']
    : Object.keys(FIELD_SCREEN).filter((k) => FIELD_SCREEN[k] === chip?.screen);
  return names.map((k) => F[k]?.said).filter(Boolean).join(', ');
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// The parser reads a euro sign and "euro" as one token.
const wordRe = (w) => (fold(w) === 'eur' ? '(?:\\u20ac|euros?|eur)' : esc(w));
const tidy = (s) => s.replace(/\s{2,}/g, ' ').replace(/\s+([,.;])/g, '$1').replace(/^[\s,;.]+/, '').replace(/[\s,;]+$/, '').trim();

/**
 * The text without the words `said` names (parseTrip's `said`: phrases
 * joined by ", "). A phrase is cut whole where it stands; one the text does
 * not hold as typed (the parser rewrote a figure) is cut word by word.
 */
export function cutSaid(text, said) {
  let out = String(text || '');
  for (const part of String(said || '').split(', ').filter(Boolean)) {
    const words = part.split(/\s+/).filter(Boolean);
    const whole = new RegExp(`(^|[\\s,;.(])${words.map(wordRe).join('[\\s,;.\\-]*')}(?=$|[\\s,;.!?)])`, 'i');
    if (whole.test(out)) { out = out.replace(whole, '$1'); continue; }
    for (const w of words) out = out.replace(new RegExp(`(^|[\\s,;.(])${wordRe(w)}(?=$|[\\s,;.!?)])`, 'i'), '$1');
  }
  return tidy(out);
}

/** A phrase put into, or taken out of, the field ("Somewhere warm"). */
export function togglePhrase(text, phrase) {
  const src = String(text || '');
  const p = String(phrase || '').trim();
  if (!p) return src;
  const at = src.toLowerCase().indexOf(p.toLowerCase());
  if (at >= 0) return tidy(src.slice(0, at) + src.slice(at + p.length));
  return tidy(`${src.trim()} ${p.toLowerCase()}`);
}
