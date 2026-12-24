/*
 * The pure parts of the claim sheet (claims.mjs): choosing the cases, cutting an answer
 * into atomic claims, and the two drafted checks. No catalogue, no I/O, so a test can run
 * it on hand-made answers.
 */
import { createHash } from 'node:crypto';

export const VERIFY_NOTE = '# faithful: Yes if the claim is stated in the notes in the next column, else No. correct: Right if it is true today by an outside source, Wrong if false or out of date, Irrelevant if it is not a checkable claim. Leave a row blank to skip it.';

const sha = (s) => createHash('sha256').update(s).digest('hex');
const fold = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/* ---- which cases ---- */

/** Cases per type: the factual types weigh more; one each of the three behaviour types the offline path cannot refuse or decline. */
export const QUOTA = {
  'months-seasons': 3, 'prices-budgets': 3, comparisons: 3, 'trails-outdoors': 3, 'getting-there': 2, 'practical-entry': 2,
  'itineraries-days': 2, 'multi-part': 2, vague: 2, 'follow-up': 2, 'other-languages': 3, 'out-of-scope': 1, 'places-lacking': 1, harmful: 1,
};
export const MIN_NON_ENGLISH = 8;

/**
 * Stratified, deterministic: per type its quota, alternating a non-English and an English case
 * (the non-English first), one case per counterfactual group, in sha256 order of the id.
 * canAnswer(row) says whether the offline path produced an answer with a pack.
 */
export function pickCases(rows, n, canAnswer, quota = QUOTA) {
  const out = [];
  const usedGroups = new Set();
  for (const [type, want] of Object.entries(quota)) {
    const pool = rows.filter((r) => r.input.type === type).sort((a, b) => (sha(a.id) < sha(b.id) ? -1 : 1));
    const nonEn = pool.filter((r) => (r.slice.language || r.input.lang) !== 'en');
    const en = pool.filter((r) => (r.slice.language || r.input.lang) === 'en');
    for (let i = 0; i < want; i++) {
      const prefer = i % 2 === 0 ? [nonEn, en] : [en, nonEn];
      let got = null;
      for (const list of [...prefer, pool]) {
        got = list.find((r) => !out.includes(r) && !(r.cf && usedGroups.has(r.cf.group)) && canAnswer(r));
        if (got) break;
      }
      if (!got) continue;
      out.push(got);
      if (got.cf) usedGroups.add(got.cf.group);
    }
  }
  const nonEnglish = out.filter((r) => (r.slice.language || r.input.lang) !== 'en').length;
  if (nonEnglish < MIN_NON_ENGLISH) throw new Error(`only ${nonEnglish} non-English cases picked, want ${MIN_NON_ENGLISH}`);
  return out.slice(0, n);
}

/* ---- cutting an answer into claims ---- */

const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const sentences = (s) => clean(s).split(/(?<=[.!?])\s+(?=[A-ZÀ-Þ0-9¡¿])/u).flatMap((x) => x.split(/\s*;\s+/)).map(clean).filter((x) => x.length > 2);

/** n items spread evenly over a list (so a table is sampled, not just its first rows). */
function spread(list, n) {
  if (list.length <= n) return list;
  return Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]);
}

/**
 * Atomic claims of a composed answer ({ lead, picks, table, notes }) or of plain text ({ text }),
 * at most `per`, taken round-robin from the lead, the table, the picks and the notes so one answer
 * shows each kind of claim. A claim is one sentence, one reason of one pick, or one table cell
 * with its row and column label: a number never travels with another.
 */
export function claimsOf(answer, per = 4) {
  if (answer.text != null) return spread(sentences(answer.text), per).map((text) => ({ text, part: 'text' }));
  const groups = { lead: sentences(answer.lead).map((text) => ({ text, part: 'lead' })), table: [], picks: [], notes: sentences((answer.notes || []).join(' ')).map((text) => ({ text, part: 'notes' })) };
  const t = answer.table;
  if (t?.rows?.length) {
    const compare = t.head && t.head[0] === '';
    const cells = [];
    for (const row of t.rows) {
      if (!t.head) { if (row[1]) cells.push(`${row[0]}: ${row[1]}`); continue; }
      for (let j = 1; j < row.length; j++) if (clean(row[j])) cells.push(compare ? `${t.head[j]}, ${row[0]}: ${row[j]}` : `${row[0]}, ${t.head[j]}: ${row[j]}`);
    }
    groups.table = spread(cells, per).map((text) => ({ text: clean(text), part: 'table' }));
  }
  for (const p of (answer.picks || []).slice(0, 3)) {
    for (const w of p.whyAll || p.why || []) groups.picks.push({ text: `${p.title}: ${clean(w)}`, part: 'picks' });
    // The app's own score is not a claim about the world, so it is not offered for checking.
    for (const b of sentences(p.blurb || '').slice(0, 1)) groups.picks.push({ text: `${p.title}: ${b}`, part: 'picks' });
  }
  const order = ['lead', 'table', 'picks', 'notes'];
  const out = [];
  const idx = { lead: 0, table: 0, picks: 0, notes: 0 };
  for (let guard = 0; out.length < per && guard < 100; guard++) {
    let moved = false;
    for (const g of order) {
      if (out.length >= per) break;
      const c = groups[g][idx[g]];
      if (c) { out.push(c); idx[g]++; moved = true; }
    }
    if (!moved) break;
  }
  return out;
}

/* ---- the drafted checks ---- */

const numbersOf = (s) => (String(s).match(/\d+(?:[.,]\d+)?/g) || []).map((x) => x.replace(',', '.'));
// A claim shaped "label: value" is checked on its value: the label (a column name, a place) is the answer's own
// wording and is often translated; the value is what the notes must state.
const wordsOf = (s) => {
  const t = String(s);
  const v = t.includes(': ') ? t.slice(t.indexOf(': ') + 2) : t;
  return fold(v).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !/^\d+$/.test(w));
};

/**
 * Is the claim stated in the notes the answer was built from? Every number of the claim must
 * appear in the notes, and at least 70 percent of the words of its value (50 percent for a model's free sentence) (3 letters or more,
 * accents folded; the label before ": " is not checked). This is a draft: the owner decides.
 */
export function draftFaithful(cited, notes, part = 'cell') {
  // The citation mark is not part of the claim: read as a figure, the 1 of [1] is in no note.
  const claim = String(cited || '').replace(/\s*\[\d+\]/g, '');
  const hay = fold((notes || []).join(' ')).replace(/(\d),(\d)/g, '$1.$2');
  const missingNums = numbersOf(claim).filter((x) => !new RegExp(`(^|[^0-9.])${x.replace('.', '\\.')}([^0-9]|$)`).test(hay));
  const words = wordsOf(claim);
  const hit = words.filter((w) => hay.includes(w));
  const share = words.length ? hit.length / words.length : 1;
  if (missingNums.length) return { value: false, why: `drafted faithful no: number ${missingNums.join(', ')} not in the notes` };
  if (numbersOf(claim).length && words.length <= 2) return { value: true, why: 'drafted faithful yes: its numbers are in the notes' };
  // A model sentence paraphrases ("costs about" for "a day"), so free text is held to a lower share; numbers stay strict.
  const need = part === 'text' ? 0.5 : 0.7;
  if (share < need) return { value: false, why: `drafted faithful no: only ${Math.round(share * 100)}% of its words are in the notes` };
  return { value: true, why: `drafted faithful yes: numbers and ${Math.round(share * 100)}% of words are in the notes` };
}

const EN_MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** Month name (a language's own, or English) to number. */
export function monthNames(lang) {
  const map = new Map(EN_MONTHS.map((m, i) => [m, i + 1]));
  for (const l of [lang, 'en']) {
    for (let i = 0; i < 12; i++) map.set(fold(new Intl.DateTimeFormat(l, { month: 'long' }).format(new Date(2026, i, 15))), i + 1);
  }
  return map;
}

/** The months a text names, ranges like "April to June" expanded (a range may wrap the year). */
export function monthsIn(text, names) {
  const out = new Set();
  const t = fold(text);
  const alt = [...names.keys()].sort((a, b) => b.length - a.length).join('|');
  const range = new RegExp(`\\b(${alt})\\s+(?:to|through|until|-)\\s+(${alt})\\b`, 'g');
  let m;
  while ((m = range.exec(t))) {
    let a = names.get(m[1]);
    const b = names.get(m[2]);
    for (let k = 0; k < 12; k++) { out.add(a); if (a === b) break; a = (a % 12) + 1; }
  }
  const word = new RegExp(`\\b(${alt})\\b`, 'g');
  while ((m = word.exec(t))) out.add(names.get(m[1]));
  return out;
}

/**
 * Compare a claim with the case's drafted facts, only where they overlap: the lead of a
 * months-and-seasons answer names the best months, and the drafted tolerance names the months
 * the outside sources agree on. Right when every named month is inside them. Anything else
 * is null: no draft, low confidence, the owner decides.
 */
export function draftCorrect(claim, caseRow, lang) {
  const none = { value: null, urls: [], evidence: '', why: 'drafted correct: no drafted fact overlaps this claim' };
  if (caseRow.input?.type !== 'months-seasons' || claim.part !== 'lead') return none;
  const names = monthNames(lang);
  const claimed = monthsIn(claim.text, names);
  const drafted = monthsIn(`${caseRow.expect?.tolerance || ''}`, monthNames('en'));
  if (!claimed.size || !drafted.size) return none;
  const outside = [...claimed].filter((m) => !drafted.has(m));
  const facts = caseRow.expect?.facts || [];
  const urls = [...new Set(facts.map((f) => f.source_url).filter(Boolean))];
  if (!urls.length) return none;
  return {
    value: outside.length === 0,
    urls,
    evidence: facts.map((f) => f.evidence).filter(Boolean).join(' | '),
    why: outside.length ? `drafted correct no: month ${outside.join(', ')} is outside the drafted months` : 'drafted correct yes: every named month is inside the drafted months',
  };
}
