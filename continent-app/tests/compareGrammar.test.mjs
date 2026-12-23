// K1, judgement trips 4: Compare names a trip of several places by joining
// them ("Salzburg and Hallstatt"), and such a name takes the plural verb in
// every language: "Salzburg and Hallstatt are cheaper", never "is".
import test from "node:test";
import assert from "node:assert/strict";
import { joinedName, pluralKey } from "../src/planner/finder/compareWords.js";
import { en } from "../src/i18n/en.js";

const LANGS = ["en", "nl", "de", "fr", "es", "it"];
const cats = Object.fromEntries(await Promise.all(LANGS.map(async (l) => [l, (await import(`../src/i18n/${l}.js`))[l]])));
const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
const PREFIX = /^tf\.cmp\.(sumOne|sumTwo|s\.[A-Za-z]+|w\.[A-Za-z]+)$/;
const singular = Object.keys(en).filter((k) => PREFIX.test(k) && !k.endsWith("Pl"));

test("a trip of two places is a joined name; one place is not", () => {
  assert.equal(joinedName({ places: [{ id: "a" }, { id: "b" }] }), true);
  assert.equal(joinedName({ places: [{ id: "a" }] }), false);
  assert.equal(joinedName(null), false);
  assert.equal(pluralKey("tf.cmp.s.cheaper", true), "tf.cmp.s.cheaperPl");
  assert.equal(pluralKey("tf.cmp.s.cheaper", false), "tf.cmp.s.cheaper");
});

test("every Compare sentence and summary word has its plural form in six languages", () => {
  assert.ok(singular.length >= 28, String(singular.length));
  for (const l of LANGS) {
    const missing = singular.filter((k) => !cats[l][`${k}Pl`]);
    assert.deepEqual(missing, [], `${l}: ${missing.join(", ")}`);
  }
});

test("English: joined names are cheaper, have nights, fit best", () => {
  const name = "Salzburg and Hallstatt";
  assert.equal(fill(en[pluralKey("tf.cmp.s.cheaper", true)], { name, eur: "€40" }), "Salzburg and Hallstatt are €40 cheaper for you.");
  assert.equal(fill(en[pluralKey("tf.cmp.sumOne", true)], { name, a: en["tf.cmp.w.cheaperPl"] }), "Salzburg and Hallstatt are cheaper.");
  for (const k of singular.filter((x) => !x.startsWith("tf.cmp.w."))) {
    const s = en[`${k}Pl`];
    assert.doesNotMatch(s, /\{name\} (is|has|gets|fits|costs|gives)\b/, k);
    assert.match(s, /\{name\} (are|have|get|fit|cost|give)\b/, k);
  }
});

test("the other five languages put a plural verb after a joined name", () => {
  const verbs = {
    nl: /\{name\} (zijn|zitten|passen|blijven|gaan|hebben|kosten|geven)\b/,
    de: /\{name\} (sind|liegen|passen|treffen|haben|kosten)\b/,
    fr: /\{name\} (sont|coûtent|correspondent|restent|dépassent|tombent|comptent|vous donnent)\b/,
    es: /\{name\} (son|salen|se acercan|encajan|quedan|se pasan|se ajustan|tienen|te dan)\b/,
    it: /\{name\} (sono|costano|si adattano|restano|superano|hanno|ti danno)\b/,
  };
  for (const [l, re] of Object.entries(verbs)) {
    for (const k of singular.filter((x) => !x.startsWith("tf.cmp.w."))) {
      const s = cats[l][`${k}Pl`];
      // "With Salzburg and Hallstatt you get there sooner", "Bei {name} sind es": no verb on the name.
      if (/^(Met|Mit|Avec|Con|Bei) \{name\}/.test(s)) continue;
      assert.match(s, re, `${l} ${k}: ${s}`);
    }
  }
});

test("no dash or middot in the plural forms", () => {
  for (const l of LANGS) for (const k of singular) assert.doesNotMatch(cats[l][`${k}Pl`], /[–—·]/, `${l} ${k}`);
});
