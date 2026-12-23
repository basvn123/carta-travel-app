// K1 (reel tabs v2, owner 2026-12-01): one name for the model, "Ask Viantra"
// in six languages, no "Viantra bot" in any spelling and no "AI" tag word.
import test from "node:test";
import assert from "node:assert/strict";
import { en } from "../src/i18n/en.js";
import { nl } from "../src/i18n/nl.js";
import { de } from "../src/i18n/de.js";
import { fr } from "../src/i18n/fr.js";
import { es } from "../src/i18n/es.js";
import { it } from "../src/i18n/it.js";

const ALL = { en, nl, de, fr, es, it };
const NAME = { en: "Ask Viantra", nl: "Vraag Viantra", de: "Frag Viantra", fr: "Demandez à Viantra", es: "Pregunta a Viantra", it: "Chiedi a Viantra" };

test("bot.title is the one name in each language", () => {
  for (const [code, cat] of Object.entries(ALL)) assert.equal(cat["bot.title"], NAME[code], code);
});

test("no string in any language says Viantra bot", () => {
  for (const [code, cat] of Object.entries(ALL)) {
    const bad = Object.entries(cat).filter(([, v]) => /viantra[\s-]?bot|bot\s+(de\s+|di\s+)?viantra/i.test(String(v))).map(([k]) => k);
    assert.deepEqual(bad, [], `${code}: ${bad.slice(0, 5).join(", ")}`);
  }
});
