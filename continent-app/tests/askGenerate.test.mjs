// T556: the written Ask Viantra answer. The checker keeps a sentence only when
// it cites real notes, uses figures the notes carry and names no place the
// notes do not; the Workers AI Function never calls a model without its
// Neurons counter, stops at the cap, serves a repeat from the cache and
// settles the count; writeAnswer streams only checked sentences; and every
// golden question's pack stays small enough for about 400 free answers a day.
// Run: npm test (continent-app/). No network: the model and KV are fakes.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { splitSentences, verifyAnswer, cleanModelText } from "../src/lib/ask/verify.js";
import { buildPack, wirePack, readWirePack, systemPrompt, userPrompt, MAX_NOTES, MAX_ANSWER_TOKENS, PROMPT_VERSION } from "../src/lib/ask/context.js";
import { writeAnswer } from "../src/lib/ask/generate.js";
import { onRequestPost, CAP, MODELS, neurons, pieceOf } from "../functions/api/ask/answer.js";

const PACK = {
  v: PROMPT_VERSION, lang: "en", question: "porto or lisbon in may",
  notes: [
    { n: 1, text: "Porto, Portugal; May: 19° by day, 60 mm rain; ~€101 est. a person a day; score 9.1 of 10" },
    { n: 2, text: "Lisbon, Portugal; May: 19° by day, 31 mm rain; ~€112 est. a person a day; score 9.1 of 10" },
    { n: 3, text: "Lisbon's Alfama is the oldest quarter, a maze of lanes below the castle." },
  ],
  places: [{ id: "OPO", city: "Porto" }, { id: "LIS", city: "Lisbon" }],
};
const KNOWN = ["Porto", "Lisbon", "Seville", "Madrid", "Nice"];

test("sentences split on end marks, never inside 9.1 or est.", () => {
  const { sentences } = splitSentences("Both score 9.1 [1][2]. Porto costs ~€101 est. a person a day [1]. Lisbon is drier. [2]");
  assert.equal(sentences.length, 3);
  assert.deepEqual(sentences[0].cites, [1, 2]);
  assert.equal(sentences[1].text, "Porto costs ~€101 est. a person a day.");
  assert.deepEqual(sentences[2].cites, [2]);
  assert.equal(cleanModelText("<think>hmm</think>Hi"), "Hi");
});

test("the checker drops invented figures, places and uncited sentences", () => {
  const good = "Lisbon gets 31 mm of rain in May and Porto 60 mm [1][2]. Porto costs ~€101 est. a person a day [1].";
  const r = verifyAnswer(good, PACK, KNOWN);
  assert.equal(r.kept.length, 2);
  assert.equal(r.withdrawn, false);
  const bad = verifyAnswer("Porto costs €80 a day [1]. Seville is warmer [2]. Lisbon is lovely. Both score 9.1 [1][2]. Lisbon has the Alfama [3].", PACK, KNOWN);
  assert.deepEqual(bad.failed.map((s) => s.why[0]), ["figure:80", "place:Seville", "nocite"]);
  assert.equal(bad.withdrawn, true, "3 of 5 failing withdraws the answer");
  assert.equal(verifyAnswer("Porto is nice [7].", PACK, KNOWN).failed[0].why[0], "badcite");
});

test("wire packs are checked before anything runs", () => {
  const w = wirePack(PACK);
  assert.deepEqual(readWirePack(w), w);
  assert.equal(readWirePack({ ...w, v: 9 }), null);
  assert.equal(readWirePack({ ...w, lang: "xx" }), null);
  assert.equal(readWirePack({ ...w, notes: Array(MAX_NOTES + 1).fill("x") }), null);
  assert.equal(readWirePack({ ...w, notes: ["x".repeat(301)] }), null);
  assert.equal(readWirePack({ ...w, question: "x".repeat(201) }), null);
  assert.match(userPrompt(w), /\[3\] Lisbon's Alfama/);
  assert.match(systemPrompt("de"), /German/);
});

test("stream lines in both Workers AI shapes", () => {
  assert.equal(pieceOf('data: {"response":"Hi"}'), "Hi");
  assert.equal(pieceOf('data: {"choices":[{"delta":{"content":"Yo"}}]}'), "Yo");
  assert.equal(pieceOf("data: [DONE]"), null);
});

// ---- The Function, with a fake model and a fake KV --------------------------

function fakeKV() {
  const m = new Map();
  return { m, get: async (k) => (m.has(k) ? m.get(k) : null), put: async (k, v) => { m.set(k, String(v)); } };
}
function fakeAI(text, calls) {
  return {
    run: async (id, opts) => {
      calls.push({ id, opts });
      const enc = new TextEncoder();
      const parts = text.match(/.{1,12}/g);
      return new ReadableStream({
        start(c) {
          for (const p of parts) c.enqueue(enc.encode(`data: ${JSON.stringify({ response: p })}\n\n`));
          c.enqueue(enc.encode("data: [DONE]\n\n"));
          c.close();
        },
      });
    },
  };
}
let ipN = 0;
async function call(env, body = wirePack(PACK)) {
  const pending = [];
  const request = new Request("https://carta.test/api/ask/answer", {
    method: "POST", body: JSON.stringify(body),
    headers: { "content-type": "application/json", "cf-connecting-ip": `10.0.0.${ipN++}` },
  });
  const res = await onRequestPost({ request, env, waitUntil: (p) => pending.push(p) });
  const text = await res.text();
  await Promise.all(pending);
  return { res, text };
}
const ANSWER = "Lisbon gets 31 mm of rain in May [2]. Porto costs ~€101 est. a person a day [1].";

test("no counter, no model: the Function refuses without the ASK binding", async () => {
  const calls = [];
  const { res, text } = await call({ AI: fakeAI(ANSWER, calls) });
  assert.equal(res.status, 503);
  assert.match(text, /nocap/);
  assert.equal(calls.length, 0);
});

test("answers, caches, settles the count, and stops at the cap", async () => {
  const calls = [];
  const ASK = fakeKV();
  const env = { AI: fakeAI(ANSWER, calls), ASK };
  const first = await call(env);
  assert.equal(first.res.status, 200);
  assert.match(first.text, /event: done/);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].id, MODELS[0].id);
  const day = [...ASK.m.keys()].find((k) => k.startsWith("n:"));
  const used = Number(ASK.m.get(day));
  assert.ok(used > 0 && used < 25, `one answer took ${used} Neurons`);
  const again = await call(env);
  assert.match(again.text, /"cached":true/);
  assert.equal(calls.length, 1, "a repeat is served from the cache");
  ASK.m.set(day, String(CAP));
  const capped = await call(env, { ...wirePack(PACK), question: "porto or lisbon in june" });
  assert.equal(capped.res.status, 429);
  // A guest stops at the guests' share, before CAP (askLimits.test.mjs has the order).
  assert.match(capped.text, /guests/);
  assert.equal(calls.length, 1);
});

test("every model failing hands the booked Neurons back (T1137-f)", async () => {
  const calls = [];
  const ASK = fakeKV();
  const env = { AI: { run: async (id) => { calls.push(id); throw new Error("capacity"); } }, ASK };
  const before = 120;
  const today = `n:${new Date().toISOString().slice(0, 10)}`;
  ASK.m.set(today, String(before));
  for (let i = 0; i < 3; i++) {
    const r = await call(env, { ...wirePack(PACK), question: `porto or lisbon, try ${i}` });
    assert.notEqual(r.res.status, 200);
    assert.match(r.text, /event: error/);
  }
  assert.ok(calls.length >= 3, "the models were tried");
  assert.equal(Number(ASK.m.get(today)), before, "the day's count is where it was");
});

test("writeAnswer streams only checked sentences from the server", async () => {
  const calls = [];
  const env = { AI: fakeAI("Lisbon gets 31 mm of rain in May [2]. Seville is hot [1]. Porto costs ~€101 est. a person a day [1]. Both score 9.1 [1][2].", calls), ASK: fakeKV() };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => onRequestPost({
    request: new Request(`https://carta.test${url}`, { ...init, headers: { ...init.headers, "cf-connecting-ip": "10.1.1.1" } }),
    env, waitUntil: () => {},
  });
  try {
    const seen = [];
    const r = await writeAnswer(PACK, { knownPlaces: KNOWN, onSentence: (s) => seen.push(s.text) });
    assert.equal(r.state, "done");
    assert.equal(r.backend, "server");
    assert.deepEqual(seen, ["Lisbon gets 31 mm of rain in May.", "Porto costs ~€101 est. a person a day.", "Both score 9.1."]);
  } finally { globalThis.fetch = realFetch; }
});

test("a text cut at the token limit, or a line that just closes, shows no half sentence and is not kept", async () => {
  const realFetch = globalThis.fetch;
  const whole = "Lisbon gets 31 mm of rain in May [2].";
  const half = " Porto gets 60";
  const sse = (extra) => ({ run: async () => new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ response: whole + half })}\n\n${extra}`)); c.close(); } }) });
  try {
    for (const steady of [false, true]) {
      for (const end of ['data: {"choices":[{"delta":{},"finish_reason":"length"}]}\n\n', `data: {"response":"","usage":{"completion_tokens":${MAX_ANSWER_TOKENS}}}\n\n`, '']) {
        const env = { AI: sse(end), ASK: fakeKV() };
        const pending = [];
        globalThis.fetch = async (url, init) => onRequestPost({ request: new Request(`https://carta.test${url}`, { ...init, headers: { ...init.headers, "cf-connecting-ip": "10.1.1.2" } }), env, waitUntil: (p) => pending.push(p) });
        const r = await writeAnswer(PACK, { knownPlaces: KNOWN, steady });
        await Promise.all(pending);
        assert.deepEqual(r.sentences.map((s) => s.text), ["Lisbon gets 31 mm of rain in May."]);
        assert.ok(![...env.ASK.m.keys()].some((k) => k.startsWith("a:")), "a cut answer is not kept for the next one");
      }
      globalThis.fetch = async () => new Response(`data: ${JSON.stringify({ t: whole + half })}\n\n`);
      const r = await writeAnswer(PACK, { knownPlaces: KNOWN, steady });
      assert.deepEqual(r.sentences.map((s) => s.text), ["Lisbon gets 31 mm of rain in May."]);
    }
  } finally { globalThis.fetch = realFetch; }
});

test("writeAnswer says why when the server cannot write", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('event: error\ndata: {"reason":"cap"}\n\n', { status: 429 });
  try {
    assert.equal((await writeAnswer(PACK)).state, "cap");
  } finally { globalThis.fetch = realFetch; }
  globalThis.fetch = async () => { throw new TypeError("offline"); };
  try {
    assert.equal((await writeAnswer(PACK)).state, "error");
  } finally { globalThis.fetch = realFetch; }
});

test("writeAnswer uses the on-device model first when it is ready", async () => {
  const onDevice = {
    isReady: () => true,
    generate: async ({ onToken, system }) => { assert.match(system, /English/); for (const p of ANSWER.split(" ")) onToken(`${p} `); },
  };
  const r = await writeAnswer(PACK, { knownPlaces: KNOWN, onDevice });
  assert.equal(r.backend, "device");
  assert.equal(r.sentences.length, 2);
});

// ---- Golden packs: small enough for the free allowance ----------------------

const pub = (p) => new URL(`../public/${p}`, import.meta.url);
const HAVE = existsSync(pub("app_data.json")) && existsSync(pub("search/guided.json")) && existsSync(pub("search_index.json"));

test("every golden question's pack fits about 400 free answers a day", { skip: !HAVE && "public/app_data.json not on this machine" }, async () => {
  const { buildAskVocab, parseIntent } = await import("../src/lib/ask/intent.js");
  const { answerFacts } = await import("../src/lib/ask/rank.js");
  const { composeAnswer } = await import("../src/lib/ask/compose.js");
  const { makeLabels } = await import("../src/lib/guidedSearch.js");
  const { computeCosts } = await import("../src/lib/costIndex.js");
  const { en } = await import("../src/i18n/en.js");
  const t = (k, v) => String(en[k] ?? k).replace(/\{(\w+)\}/g, (m, x) => (v && v[x] != null ? String(v[x]) : m));
  const data = JSON.parse(readFileSync(pub("app_data.json"), "utf8"));
  const costs = computeCosts(data.destinations, {});
  const rows = Object.values(data.destinations).map((d) => ({ ...d, cost: costs.get(d.id) }));
  const byId = new Map(rows.map((p) => [p.id, p]));
  const guided = JSON.parse(readFileSync(pub("search/guided.json"), "utf8"));
  const index = JSON.parse(readFileSync(pub("search_index.json"), "utf8"));
  const countries = [...new Map(rows.map((p) => [p.iso2, p.country])).entries()];
  const labels = { ...makeLabels({ t, lang: "en", guided, countries }), place: (id) => byId.get(id)?.city || id };
  const golden = JSON.parse(readFileSync(new URL("./fixtures/ask-golden.json", import.meta.url), "utf8"));
  const now = new Date(`${golden.now}T12:00:00`);
  const vocab = buildAskVocab({ rows, guided, index, countries, t, lang: "en" });
  let worst = 0; let sum = 0; let n = 0;
  for (const c of golden.cases.filter((x) => x.lang === "en")) {
    const intent = parseIntent(c.q, { vocab, lang: "en", now });
    const facts = answerFacts(intent, { rows, byId, guided, today: now });
    const answer = composeAnswer(facts, intent, { t, lang: "en", labels });
    const pack = buildPack({ question: c.q, lang: "en", facts, answer, labels: { monthsText: (d) => (d.climate?.best || []).map(labels.month).join(", ") } });
    assert.ok(readWirePack(wirePack(pack)), `${c.q}: the pack is not a valid wire pack`);
    const tin = Math.ceil((systemPrompt("en").length + userPrompt(pack).length) / 3.5);
    const cost = neurons(MODELS[0], tin, MAX_ANSWER_TOKENS);
    worst = Math.max(worst, cost); sum += cost; n += 1;
  }
  console.log(`ask packs: ${n} English golden questions, worst case ${worst} Neurons, mean ${(sum / n).toFixed(1)}, so ${Math.floor(CAP / (sum / n))} answers a day at the cap`);
  assert.ok(worst <= 25, `worst pack ${worst} Neurons`);
});

// T563: Workers AI may stream a lone digit as a number; a 0 must survive.
test("a streamed 0 is a digit, not nothing", () => {
  assert.equal(pieceOf('data: {"response":0}'), "0");
  assert.equal(pieceOf('data: {"response":8}'), "8");
  assert.equal(pieceOf('data: {"response":""}'), null);
});

// T563 v2: code writes the comparisons; a sentence that compares or judges
// must cite one of them, and an estimate keeps its tilde.
test("comparisons must cite a code-made comparison note; estimates keep their tilde", async () => {
  const { comparisonNotes } = await import("../src/lib/ask/context.js");
  const dest = (id, city, rain, high, score) => ({ id, city, country: "Portugal", rating: { score }, climate: { m: Array.from({ length: 12 }, () => [high, 10, rain, 80]), best: [6] } });
  const facts = {
    type: "compare", facets: { month: 5 },
    picks: [
      { id: "OPO", dest: dest("OPO", "Porto", 60, 19, 9.1), why: [{ k: "cost", dayEur: 101, est: true }] },
      { id: "LIS", dest: dest("LIS", "Lisbon", 31, 19, 9.1), why: [{ k: "cost", dayEur: 112, est: true }] },
    ],
  };
  const notes = comparisonNotes(facts);
  assert.ok(notes.some((n) => /^Lisbon is drier in May: 31 mm of rain against 60 mm/.test(n)), notes.join(" | "));
  assert.ok(notes.some((n) => /^Porto costs less a day than Lisbon/.test(n)));
  assert.ok(notes.some((n) => /same score, 9\.1/.test(n)));
  const pack = { question: "porto or lisbon", notes: [
    { n: 1, kind: "fact", text: "Porto, Portugal; May: 60 mm rain; ~€101 est. a person a day; best months June" },
    { n: 2, kind: "fact", text: "Lisbon, Portugal; May: 31 mm rain; ~€112 est. a person a day" },
    { n: 3, kind: "cmp", text: notes.find((n) => n.startsWith("Lisbon is drier")) },
  ] };
  const r = verifyAnswer("Porto has less rain than Lisbon [1][2]. Lisbon is drier in May, 31 mm against 60 mm [3]. Porto costs €101 a day [1]. Porto costs ~€101 est. a day [1]. The best months for Porto are June [1].", pack, ["Porto", "Lisbon"]);
  assert.deepEqual(r.failed.map((s) => s.why[0].split(":")[0]), ["compare", "estmark"]);
  assert.equal(r.kept.length, 3);
});

test("budget verdicts and when notes are written by code", async () => {
  const { comparisonNotes } = await import("../src/lib/ask/context.js");
  const b = comparisonNotes({ type: "budget", query: { budget: 1500 }, picks: [
    { dest: { city: "Barcelona" }, price: { group: "fits", total: 1148, core: 1044, est: false } },
    { dest: { city: "San Sebastián" }, price: { group: "tight", total: 1542, core: 1402, est: true } },
  ] });
  assert.match(b[0], /^Barcelona fits within/);
  assert.match(b[1], /^San Sebastián is over .* fits only by spending the buffer/);
  const months = [[3, 82], [4, 69], [9, 81]].map(([high, rain], i) => ({ m: i + 1, high, rain }));
  const w = comparisonNotes({ type: "when", when: { months }, picks: [{ dest: { city: "Hallstatt", crowding: { tier: 3 } } }] });
  assert.match(w[0], /driest month is February, 69 mm/);
  assert.match(w[1], /does not know its least crowded month/);
});

test("the cheapest months and the car fact reach the notes, ahead of the cap (T1136-d)", async () => {
  const { comparisonNotes, buildPack, MAX_NOTES } = await import("../src/lib/ask/context.js");
  const months = Array.from({ length: 12 }, (_, i) => ({ m: i + 1, high: 10 + i, rain: 100 - i }));
  const dest = { id: "DBV", city: "Dubrovnik", country: "Croatia", crowding: { tier: 3 } };
  const when = { type: "when", when: { months, best: [5, 6], cheapest: [1, 2] }, picks: [{ id: "DBV", dest, why: [] }] };
  assert.ok(comparisonNotes(when).includes("Beds in Dubrovnik are cheapest in January, February."));
  assert.match(comparisonNotes({ ...when, when: { months, best: [], cheapest: null } }).join(" "), /does not know its cheapest month/);
  // The twelve month rows of the answer table no longer push it out.
  const answer = { lead: "The best months for Dubrovnik are May, June.", notes: ["Beds are cheapest in January, February."], picks: [],
    table: { rows: months.map((m) => [`M${m.m}`, `${m.high}°`, `${m.rain} mm`, ""]) } };
  const pack = buildPack({ question: "when is the cheapest time for dubrovnik", lang: "en", facts: when, answer });
  assert.ok(pack.notes.length <= MAX_NOTES);
  assert.ok(pack.notes.some((n) => /cheapest in January, February/.test(n.text)));
  const about = (lt) => comparisonNotes({ type: "about", picks: [{ id: "x", dest: { city: "Interlaken", local_transport: lt }, why: [] }] });
  assert.deepEqual(about({ car_needed: false, transit_quality: "good", reason: "Rail hub between the lakes." }),
    ["You do not need a car in Interlaken: public transport is good; Rail hub between the lakes."]);
  assert.match(about({ car_needed: true })[0], /^You need a car to get around Interlaken/);
  assert.match(about(undefined)[0], /does not know whether you need a car/);
});
