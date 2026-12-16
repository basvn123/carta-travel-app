/**
 * fromLabel.js, the ticket's Van (K1, Plan round 1b, owner note 77 b): a
 * start that is a country names it once, in the app's language, large
 * ("België", never "Belgium" over "België"); a start that is a town keeps
 * the town large, in the app's language when Viantra knows its local name,
 * and its country under it. Pure, so node tests hold it
 * (tests/planFromLabel.test.mjs).
 */
import { countryName } from '../../../lib/countryName.js';

const norm = (s) => String(s || '').trim().toLocaleLowerCase();
const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const byName = new Map();

/** Every region code Intl knows, named in `locale`: name -> ISO2. */
function namesIn(locale) {
  if (byName.has(locale)) return byName.get(locale);
  const m = new Map();
  let dn = null;
  try { dn = new Intl.DisplayNames([locale], { type: 'region' }); } catch { dn = null; }
  if (dn) {
    for (const a of AZ) {
      for (const b of AZ) {
        const code = a + b;
        let n = '';
        try { n = dn.of(code); } catch { n = ''; }
        if (n && n !== code) m.set(norm(n), code);
      }
    }
  }
  byName.set(locale, m);
  return m;
}

/**
 * The ISO2 code of a country named `name` in English (the catalogue's and
 * Settings' language) or in `lang`, else null. A town never matches.
 */
export function countryCodeOf(name, lang = 'en') {
  const k = norm(name);
  if (!k) return null;
  for (const loc of lang && lang !== 'en' ? ['en', lang] : ['en']) {
    const code = namesIn(loc).get(k);
    if (code) return code;
  }
  return null;
}

/**
 * What the ticket's Van says.
 *   where      useWhereabouts(): { kind, name, country, iso2 }
 *   lang       the app's language
 *   townLocal  the town's own name in `lang` when Viantra has it, else ''
 *   -> { big, sub }: big '' asks for a start (the ticket shows "Kies")
 */
export function fromLabel(where, lang = 'en', townLocal = '') {
  if (!where || where.kind === 'none' || !where.name) return { big: '', sub: '' };
  const code = countryCodeOf(where.name, lang);
  if (code) return { big: countryName(code, where.name, lang), sub: '' };
  const big = townLocal || where.name;
  const sub = where.iso2 ? countryName(where.iso2, where.country, lang) : where.country || '';
  return { big, sub: norm(sub) === norm(big) ? '' : sub };
}
