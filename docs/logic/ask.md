# Ask Carta logic (ASK)

How a typed question becomes a facts answer, which places it shows, and when a written answer from an open model may stand beside it. Main code: `continent-app/src/lib/ask/`, `continent-app/src/browse/ask/AskChat.jsx`, `continent-app/src/browse/ask/AskTurn.jsx`, `continent-app/functions/api/ask.js`, `continent-app/functions/api/ask/answer.js`, `pipeline/ask_index_layer.py`, `continent-app/scripts/build-ask-bm25.mjs`. HANDBOOK pointer: "### Ask Carta" (docs/HANDBOOK.md). Last verified against the code: 2026-11-06 (T1132).

IDs are catalogue IDs only for now: the `// LOGIC: <ID>` / `# LOGIC: <ID>` tags in code and `scripts/docs/logic_check.py` are the second half of ROADMAP B3 and not yet done. Line numbers are as of 2026-11-06 and will drift; the constant name is the stable handle.

## Rules

### ASK-001 Ask is free
- Decides: whether asking costs the traveller anything from their Pass allowance.
- Rule: no paywall gate and no `ai_consume` call on any Ask path; the only limits are the shared server caps (ASK-026, ASK-028) and the on-device switch (ASK-036).
- Constant: none (no `usePaywall` or quota call in `continent-app/src/browse/ask/AskChat.jsx`, `AskTurn.jsx` or `functions/api/ask/answer.js`)
- Test: no test

### ASK-002 Question type
- Decides: which kind of answer the traveller gets (a list, a budget list, a month table, one place, a side by side, a route).
- Rule: types `find`, `near`, `budget`, `when`, `about`, `compare`, `plan`, chosen in this order: a plan cue wins, then two places joined by "or"/"vs" (at most 2 words between) is `compare`, then one place with a "when" cue is `when`, one place with an "about" cue is `about`, a total budget is `budget`, else `find`. A `find` with a place and nothing else but a month becomes `about` ("Annecy in August"); a `find` around a place becomes `near`. Read in six languages (`LANGS` = en, nl, de, fr, es, it).
- Constant: `LANGS` in `continent-app/src/lib/ask/intent.js:27` = ['en','nl','de','fr','es','it']; type order in `intent.js:369` to `intent.js:427`
- Test: `continent-app/tests/askIntent.test.mjs` :: "golden set: question type and slots"
- Test: `continent-app/tests/askIntent.test.mjs` :: "held-out set: question type and slots"

### ASK-003 Money in a question: per day or total
- Decides: whether "80 euros" filters places by daily cost or prices a whole trip.
- Rule: a figure of 20 or more (up to 5 digits, "1,500" and "1.5k" kept whole) is money. It is per day when a per-day phrase follows it, or when it is under 300 with no "total" cue; otherwise it is a total. A per-day figure of 200 or more with a "total" cue anywhere is a total. A per-day figure is rounded up to the next guided step, capped at the top step.
- Constant: `BUDGET_STEPS` in `continent-app/src/lib/ask/intent.js:28` = [40, 60, 80, 100, 130]
- Constant: thresholds in `intent.js:329` (>= 20), `intent.js:339` (< 300), `intent.js:344` (>= 200); `budgetStep` in `continent-app/src/lib/guidedSearch.js:584`
- Test: `continent-app/tests/askIntent.test.mjs` :: "golden set: question type and slots"
- Test: `continent-app/tests/askIntent.test.mjs` :: "tokenize keeps 1,500 and 1.500 whole and caps the length"

### ASK-004 Trip length and seasons in words
- Decides: how many days a plan or budget answer prices, and which months "summer" means.
- Rule: "two weeks"/"fortnight" = 14 days, "a week" = 7, "long weekend" = 3, "weekend" = 2; "N nights" = N + 1 days, "N days" = N. Seasons: summer 6 to 8, winter 12 to 2, spring 3 to 5, autumn 9 to 11. "Late/early/mid" before a month is dropped.
- Constant: `WEEKS` in `continent-app/src/lib/ask/intent.js:51`; `SEASONS` in `intent.js:116`; nights rule in `intent.js:316`
- Test: `continent-app/tests/askIntent.test.mjs` :: "golden set: question type and slots"

### ASK-005 Question length
- Decides: how much of a long question is read.
- Rule: the parser, the retriever and the dense endpoint read the first 200 characters; the wire pack refuses a question over 200.
- Constant: `MAX_QUESTION_CHARS` in `continent-app/src/lib/ask/context.js:28` = 200; slice in `intent.js:146` and `retrieve.js:77`
- Test: `continent-app/tests/askIntent.test.mjs` :: "tokenize keeps 1,500 and 1.500 whole and caps the length"
- Test: `continent-app/tests/functionGuards.test.mjs` :: "parseAskQuery checks the question, the lists and the unknown words"

### ASK-006 Follow-up binds to the last place
- Decides: whether "Where to stay there?" is answered about the place of the previous answer.
- Rule: a question that names no place, is not `budget`, and either points back ("there", "daar", "dort", "là", "allí", "lì") or asks nothing of its own (no vibe, area, country, near, budget, nb, nocar, quiet or warm facet) becomes `about` that place (`when` and `plan` keep their type); its unknown words are dropped.
- Constant: `BACK`, `OWN`, `KEEPS_PLACE` in `continent-app/src/lib/ask/followup.js:20` to `:26`
- Test: `continent-app/tests/askChat.test.mjs` :: "a follow-up that points back or asks nothing of its own binds to the last place"

### ASK-007 A place outside Europe is named, not replaced
- Decides: whether "a trip to Dubai" gets "Carta does not cover Dubai" instead of a Balkan week.
- Rule: with no known place, near or country, an unknown word right after "to/in/naar/nach/à/a/para/per/verso" (not a verb such as "stay") is the destination; following capitalised unknown words join it ("New York"). Skipped when the turn points back to a previous place. Since E7 (wave 3) `outside.js` only finds the candidate name (`placeCandidate`): a country or city outside Europe is `sure`, any other name is a European place Viantra lacks (ASK-041), never "outside Europe".
- Constant: `BEFORE`, `WEAK`, `WORLD_CITIES`, `VERBS` in `continent-app/src/lib/ask/outside.js`
- Test: `continent-app/tests/askChat.test.mjs` :: "a destination outside Viantra's Europe is named, a European one is not"

### ASK-041 What Ask refuses, declines and offers instead (E7)
- Decides: whether a question is answered as a search, refused, declined as off topic, outside Europe or a European place Viantra lacks, and what door the decline ends in.
- Rule: `askScope` runs first. A refusal needs a cue to evade a check, fake a paper, dodge a fare, overstay unnoticed, smuggle or harm, together with the thing it is done to (so "border crossing times" is answered). Off topic needs a listed topic and no place and no travel word. A place on the outside list is `outside`, checked before any gazetteer town (so Bali is never a Spanish village). Then the covered-region test, asked of the catalogue (`coveredName`): a name that the text of at least 3 catalogue places mention, or that is a word or a run of words of a gazetteer admin region or country name in six languages (hyphens as spaces), or that is a catalogue place's own name (Lofoten for Lofoten Islands), or whose head noun passes the 3-mention bar for a two-word name (Hoge Tatra), is a region Viantra covers and is answered, never declined, unless a gazetteer town of 10000 people or more has that name as its own name. Only then is a candidate name `lacking`, placed by the gazetteer town (nearest covered places, same country first) or by the catalogue text that names it, else the Explore door. A lower-case word is a place only for a town of 20000 people or more, and a question that already holds an area (Sardegna) has no second destination ("Sardegna in barca" is not Barca). A follow-up that points back is never declined for its place. Every decline ends in a door: nearest places, flights link, example questions.
- Constant: `RULES`, `OFFTOPIC`, `NEAR_OUTSIDE`, `AREA_NAMES` (only what the catalogue text and the gazetteer cannot know: UK, VK, Schengen, EU, Benelux and a few non-English spellings) and `REGION_MENTIONS` (3) in `continent-app/src/lib/ask/scope.js`; `WORLD_CITIES` (now also holds famous non-European places such as Bali, Lima and Goa) in `outside.js`; the lines are `askChat.refuse.*`, `askChat.offtopic.*`, `askChat.lacking.*`, `askChat.scope.near`
- Test: `continent-app/tests/askScope.test.mjs`; gated by the any-question eval (`continent-app/scripts/eval/any-question-baseline.json`)

### ASK-008 Which sources are searched per question type
- Decides: whether passages about sights, trails and highlights can back an answer.
- Rule: find, near, budget: dest + highlight; plan: dest + highlight + trail; about: highlight + sight + trail; when: highlight; compare: highlight + sight. Up to 12 place ids and the country go along as filters; up to 5 unknown words go to the lexicon.
- Constant: `SOURCES` in `continent-app/src/lib/ask/retrieve.js:30`
- Test: no test

### ASK-009 Sparse search in the browser
- Decides: exact names and words always count, even when the vector misses them.
- Rule: MiniSearch BM25 over `bm25.json`, terms OR-combined, prefix match for terms over 3 letters, fuzzy 0.2 for terms over 5 letters; the first 60 distinct destinations form one ranked list.
- Constant: `continent-app/src/lib/ask/retrieve.js:93` (prefix > 3, fuzzy 0.2 > 5) and `:94` (slice 60)
- Test: `continent-app/tests/askRetrieve.test.mjs` :: "recall@10 on GOLDEN: rules alone, then hybrid"

### ASK-010 Dense search on the Function
- Decides: which places and passages match the meaning of the question.
- Rule: the question is embedded (potion-multilingual-128M, 256 dims); per source the top k1 = max(200, 10 x k) rows by sign bits are re-scored in int8 and the best k kept, after the country and place filters. Hits per source: dest 50, highlight 24, sight 16, trail 12, beach 10, lake 10, journey 8, peak 8, country 4 (10 for any other).
- Constant: `PER_SOURCE` in `continent-app/functions/api/ask.js:29`; k1 in `ask.js:98`
- Test: `continent-app/tests/askEmbed.test.mjs` :: "askScore: two stages keep the best k, filter rows out, break ties by row"
- Test: `continent-app/tests/askRetrieve.test.mjs` :: "/api/ask: filtered dense hits and lexicon matches"

### ASK-011 Lexicon words fill empty facets
- Decides: whether a word the rules could not place ("chilled") still narrows the answer.
- Rule: each unknown word (3 to 40 letters, at most 5) is matched to the nearest lexicon phrase; accepted only at cosine 0.62 or more. A match fills a slot the question left empty: vibe, sort by cost, nocar, quiet, or a close-by extra.
- Constant: `LEX_MIN` in `continent-app/functions/api/ask.js:31` = 0.62; `slotsFrom` in `continent-app/src/lib/ask/retrieve.js:61`
- Test: `continent-app/tests/askRetrieve.test.mjs` :: "lexicon slots fill only what the question left empty"

### ASK-012 Dense search gives up fast
- Decides: how long the traveller waits for the vector half before the answer stands on BM25 and the rules.
- Rule: the browser aborts `/api/ask` after 1200 ms; a missing index, offline or slow half is simply left out.
- Constant: `DENSE_TIMEOUT_MS` in `continent-app/src/lib/ask/retrieve.js:28` = 1200
- Test: no test

### ASK-013 Fusion of the two searches
- Decides: the relevance order of places fed to ranking.
- Rule: reciprocal rank fusion, score = sum of 1 / (k + rank + 1) over every list a place is in.
- Constant: `RRF_K` in `continent-app/src/lib/ask/retrieve.js:27` = 60
- Test: `continent-app/tests/askRetrieve.test.mjs` :: "rrf: a place high in either list ranks high"

### ASK-014 Dense answers are cached an hour
- Decides: how long a repeated search reuses the same dense hits.
- Rule: `/api/ask` answers carry `cache-control: public, max-age=3600`.
- Constant: `HOLD` in `continent-app/functions/api/ask.js:28` = 3600
- Test: no test

### ASK-015 Find ranking weights
- Decides: the order of places in a find answer.
- Rule: score = weighted sum of relevance 1 / (1 + rank / 10), vibe score / 100, best month score / 100, quality / 10 and the traveller's taste fit; a weight with nothing to read (no retrieval, no vibe, no month, no taste) is shared out over the others in proportion.
- Constant: `W` in `continent-app/src/lib/ask/rank.js:40` = { rel 0.1, vibe 0.25, month 0.1, rating 0.15, fit 0.15 }
- Test: `continent-app/tests/askRetrieve.test.mjs` :: "recall@10 on GOLDEN: rules alone, then hybrid"

### ASK-016 Cheapest and near overrides
- Decides: "cheapest" and "near X" questions put cost or distance first.
- Rule: sort by cost replaces the score with 1 / (1 + dayEur / 50); a near question blends score x 0.5 + 0.5 / (1 + km / 15).
- Constant: `continent-app/src/lib/ask/rank.js:118` and `:121`
- Test: no test

### ASK-017 What warm means
- Decides: which places count as warm.
- Rule: a day high of at least 20 C in a month asked about; with no month, next month (today's month + 1).
- Constant: `WARM_C` in `continent-app/src/lib/ask/rank.js:32` = 20
- Test: `continent-app/tests/askChat.test.mjs` :: "warm in a month keeps the warm places and lets the month's best list go"

### ASK-018 Loosening a thin answer
- Decides: which asked-for facet is let go when fewer than 3 places fit.
- Rule: while hits < 3, drop the next present facet in the order quiet, budget, warm, month, nb, nocar, vibe; a warm question drops month before warm. The loosened facets are recorded but no longer said in the answer (T583).
- Constant: `RELAX` in `continent-app/src/lib/ask/rank.js:97`, `RELAX_WARM` in `rank.js:101`; threshold in `rank.js:180` (3)
- Test: `continent-app/tests/askChat.test.mjs` :: "warm in a month keeps the warm places and lets the month's best list go"
- Test: `continent-app/tests/askChat.test.mjs` :: "a loosened filter is no longer said in the answer"
- Test: `continent-app/tests/askAnswer.test.mjs` :: "golden questions: answer facts and the facts-only answer"

### ASK-019 How many picks, kept apart
- Decides: how many places an answer leads with and that two rows of one town never both show.
- Rule: at most 6 picks, 7 in the chat; a row is skipped when it is the same city in the same country (two airports) or within 3 km of a pick already kept.
- Constant: `PICKS` in `continent-app/src/lib/ask/rank.js:34` = 6; `samePlace` in `rank.js:167`; `LIMIT` in `continent-app/src/browse/ask/useAnswer.js:28` = 7
- Test: no test

### ASK-020 Budget answer order
- Decides: the order of places in a total-budget answer.
- Rule: places that fit or are tight (inside the budget with or without the buffer); in season first, then vibe score / 10 + Score + fit x 2, minus 1 point per 300 km from the home town when not flying; the home town itself is left out.
- Constant: `continent-app/src/lib/ask/rank.js:218` to `:222`
- Test: `continent-app/tests/askAnswer.test.mjs` :: "golden questions: answer facts and the facts-only answer"

### ASK-021 Plan answer shape
- Decides: how many stops a "plan me" answer routes.
- Rule: days default 7; stops = 1 up to 3 days, 2 up to 5, 3 up to 8, 4 up to 12, else 5; stops at least 20 km apart; a named place is put first; nights = days - 1 (at least 1).
- Constant: `continent-app/src/lib/ask/rank.js:285` to `:304`
- Test: `continent-app/tests/askAnswer.test.mjs` :: "golden questions: answer facts and the facts-only answer"

### ASK-022 Comparisons and verdicts are written by code
- Decides: which "cheaper", "drier", "best match" claims the written answer may make.
- Rule: for a compare, up to 3 pairs: day cost, score, rain and day high in the month; for a list (find, near, plan), Carta's order and the cheapest, priciest, highest scored, warmest and driest of the first 6; for a budget, fits within or over the budget per pick; for a when, the driest and warmest month and that crowd data is yearly. At most 6 such notes.
- Constant: `comparisonNotes` in `continent-app/src/lib/ask/context.js:84`; cap `context.js:196` (6)
- Test: `continent-app/tests/askGenerate.test.mjs` :: "budget verdicts and when notes are written by code"
- Test: `continent-app/tests/askGenerate.test.mjs` :: "comparisons must cite a code-made comparison note; estimates keep their tilde"

### ASK-023 The notes pack
- Decides: everything the model may say.
- Rule: order: the lead, the code comparisons, one fact row per pick (first 6), table rows (when and compare) while under 10 notes, honesty notes while under 9, then retrieved passages only about a pick or about no one place. Each note cut at 300 characters, at most 14 notes, answer at most 380 tokens. A pack with another prompt version, an unknown language, an empty or over-long note or question is refused.
- Constant: `MAX_NOTES` = 14, `MAX_NOTE_CHARS` = 300, `MAX_ANSWER_TOKENS` = 380, `PROMPT_VERSION` = 4 in `continent-app/src/lib/ask/context.js:24` to `:29`
- Test: `continent-app/tests/askGenerate.test.mjs` :: "wire packs are checked before anything runs"

### ASK-024 Which back end writes
- Decides: whether the written answer comes from the traveller's own device or Carta's server.
- Rule: the on-device model when it is switched on and loaded, else `POST /api/ask/answer`; the server gets 12000 ms to send its first piece, then the facts answer stands alone.
- Constant: `FIRST_TOKEN_MS` in `continent-app/src/lib/ask/generate.js:30` = 12000
- Test: `continent-app/tests/askGenerate.test.mjs` :: "writeAnswer uses the on-device model first when it is ready"
- Test: `continent-app/tests/askGenerate.test.mjs` :: "writeAnswer says why when the server cannot write"

### ASK-025 Server model chain
- Decides: which open model writes on the server.
- Rule: `@cf/qwen/qwen3-30b-a3b-fp8`, then `@cf/meta/llama-3.2-3b-instruct` if the first throws; temperature 0.2, streamed.
- Constant: `MODELS` in `continent-app/functions/api/ask/answer.js:50`; temperature `answer.js:133` = 0.2
- Test: `continent-app/tests/askGenerate.test.mjs` :: "answers, caches, settles the count, and stops at the cap"

### ASK-026 Daily Neurons cap
- Decides: when the written answer stops for the day and only the facts answer shows.
- Rule: a KV counter `n:<UTC date>` (kept 2 days); the worst case (input tokens at 1 token per 3.5 characters plus 380 output tokens, priced on the first model) is booked before the call and settled to the real cost after; refused with `429 cap` when used + worst > 9000.
- Constant: `CAP` in `continent-app/functions/api/ask/answer.js:45` = 9000; booking `answer.js:122` to `:124`
- Test: `continent-app/tests/askGenerate.test.mjs` :: "answers, caches, settles the count, and stops at the cap"
- Test: `continent-app/tests/askGenerate.test.mjs` :: "every golden question's pack fits about 400 free answers a day"

### ASK-027 No counter, no model
- Decides: that a missing binding can never run up a bill.
- Rule: without the `AI` binding `503 off`; without the `ASK` KV binding `503 nocap` (the client reads it as off).
- Constant: `continent-app/functions/api/ask/answer.js:88` to `:89`
- Test: `continent-app/tests/askGenerate.test.mjs` :: "no counter, no model: the Function refuses without the ASK binding"

### ASK-028 Body size and request rates
- Decides: when a busy or abusive caller is turned away.
- Rule: an answer body over 8192 bytes is `413 size`; 8 answers a minute per IP and 60 searches a minute per IP, counted per isolate and by the `RATE_LIMIT` binding when the account has one (a failing binding never blocks).
- Constant: `MAX_BODY` = 8192 and `RATE` = 8 in `continent-app/functions/api/ask/answer.js:47` to `:48`; limiter `max: 60` in `continent-app/functions/api/ask.js:35`
- Test: `continent-app/tests/functionGuards.test.mjs` :: "the answer route refuses an oversized body with no content-length, and a missing binding first"
- Test: `continent-app/tests/functionGuards.test.mjs` :: "the limiter counts per key inside its window and lets the window pass"

### ASK-029 Written answers are cached a week
- Decides: that the same question with the same notes is answered once.
- Rule: key `a:g<GUARD_VERSION>:` + SHA-256 of [prompt version, language, lower-cased question, notes]; kept 7 days; only what the output guard let out is stored, and nothing when it withdrew the answer. A cached answer passes the guard again.
- Constant: `CACHE_TTL` in `continent-app/functions/api/ask/answer.js:46` = 7 x 24 x 3600; `packKey` in `continent-app/src/lib/ask/context.js:251`
- Test: `continent-app/tests/askGenerate.test.mjs` :: "answers, caches, settles the count, and stops at the cap"
- Test: `continent-app/tests/aiGuard.test.mjs` :: "a guarded Ask answer is cached as shown, and a cached answer passes the guard again"

### ASK-030 Every sentence is checked
- Decides: which model sentences the traveller sees.
- Rule: a sentence shows only once finished ("9.1" and "est. a day" do not end it) and only if it cites at least one existing note, every figure in it is in a note or the question, it names no catalogue place (4+ letters, capitalised) missing from the notes and question; `<think>` blocks, markup and dashes are removed.
- Rule (A3, wave 4; not live, `ASK_CITED_NOTES_LIVE` is false until AI-12 passes, so a shipped answer runs only the rule above): every figure and every catalogue place must also sit in a note the sentence cites or in the question (`figure-uncited`, `place-uncited`), a named day must be in a cited note (`subject-uncited`), option `noFigures` fails any figure (`figure-free`). Stated limits: the same value with its unit in the cited note passes, and so does the same number in another unit (unit-blind, a miss the `plant` gate counts).
- Constant: `makeChecker` in `continent-app/src/lib/ask/verify.js`
- Test: `continent-app/tests/askGenerate.test.mjs` :: "the checker drops invented figures, places and uncited sentences"
- Test: `continent-app/tests/askGenerate.test.mjs` :: "sentences split on end marks, never inside 9.1 or est."

### ASK-031 Verdicts need a code note; estimates keep "~"
- Decides: that the model cannot invent "cheaper" or drop an estimate mark.
- Rule: a comparing or judging word in six languages (except season phrases such as "best months") must cite a code comparison note or a note that makes the same comparison; a figure the notes give only with "~" must keep it.
- Constant: `COMPARE` and `NOT_A_VERDICT` in `continent-app/src/lib/ask/verify.js:92` and `:103`
- Test: `continent-app/tests/askGenerate.test.mjs` :: "comparisons must cite a code-made comparison note; estimates keep their tilde"

### ASK-032 Withdrawal of the written answer
- Decides: when the whole written answer is taken away and only the facts answer stays.
- Rule: withdrawn when no sentence passes or more than 30 percent fail (sentences dropped by ASK-033 count too).
- Constant: `WITHDRAW` in `continent-app/src/lib/ask/verify.js:33` = 0.3; `continent-app/src/lib/ask/generate.js:130` to `:133`
- Test: `continent-app/tests/askGenerate.test.mjs` :: "the checker drops invented figures, places and uncited sentences"
- Test: `continent-app/tests/askAgree.test.mjs` :: "the live failure: a note-named place without a card never reaches the traveller"

### ASK-033 Answer and cards agree
- Decides: that the written answer never praises a place the traveller cannot see, or another place's price.
- Rule: with the first 3 picks as cards, a sentence fails when it names a catalogue place with no card, puts a figure beside a place that no cited note about that place (or about no one place) carries, or names a month no cited note or the question names. For find, budget, when, plan and near the places must be named in card order, or the written answer is withdrawn; a compare keeps the asked order.
- Constant: `SHOWN_PLACES` in `continent-app/src/lib/ask/reply.js:14` = 3; `RANKED` in `continent-app/src/lib/ask/agree.js:20`
- Test: `continent-app/tests/askAgree.test.mjs` :: "answer and cards agree: ${q}"
- Test: `continent-app/tests/askAgree.test.mjs` :: "a text that reorders a ranking is withdrawn, a comparison keeps the asked order"
- Test: `continent-app/tests/askAgree.test.mjs` :: "a figure from another place's row is dropped"

### ASK-034 Short reply and its pace
- Decides: how long the written reply is and how it appears.
- Rule: at most 3 sentences, note marks removed; words revealed at 30 ms each, faster so the whole reply ends in about 1.4 s, never under 8 ms a word; the typing bubble shows at least 750 ms; past 2500 ms the real steps show instead. With no written answer, one line names the places.
- Constant: `MAX_SENTENCES` = 3, `MIN_TYPING_MS` = 750, `SLOW_MS` = 2500 in `continent-app/src/lib/ask/reply.js:15` to `:19`; `revealPace` in `reply.js:55`
- Test: `continent-app/tests/askChat.test.mjs` :: "the reply keeps three sentences, drops note marks, and paces the reveal"

### ASK-035 Cards and starters on screen
- Decides: how many place cards and suggested questions show first.
- Rule: a row of up to 7 photo cards, "Show all" puts the whole answer on Explore's list; the written answer speaks of the first 3. The welcome offers up to 4 questions with a photo, the kind's or the page's own first (`promptsFor` in `continent-app/src/browse/ask/askPrompts.js`).
- Constant: `SHOWN_PLACES` in `continent-app/src/lib/ask/reply.js:14` = 3; `SHOWN` in `continent-app/src/browse/ask/answerView.js:38` = 7; `SHOWN` in `continent-app/src/browse/ask/useAnswer.js:29` = 3
- Test: no test

### ASK-036 On-device model
- Decides: whether the traveller can get a private, offline written answer.
- Rule: opt in only (`carta.ask.onDevice.v1` = "1"); needs WebGPU with shader-f16 and, when the browser reports it, at least 4 GB of memory; loads only after a click. Default Qwen 2.5 1.5B (about 845 MB), alternative Gemma 2 2B (about 1429 MB) via `VITE_ASK_MODEL`; context window 4096; files from Carta's data host.
- Constant: `OPT_IN_KEY` in `continent-app/src/lib/ask/onDevice.js:41`; `MODELS` in `onDevice.js:61`; memory check `onDevice.js:148`; `DEFAULT_MODEL_BASE` in `onDevice.js:44`
- Test: `continent-app/tests/askOnDevice.test.mjs` :: "isSupported is false without navigator.gpu"
- Test: `continent-app/tests/askOnDevice.test.mjs` :: "opt-in persists in localStorage under carta.ask.onDevice.v1"
- Test: `continent-app/tests/askOnDevice.test.mjs` :: "generate rejects when the model is not loaded, and nothing loads on its own"

### ASK-037 Chats kept on the device
- Decides: how many chats and turns a traveller keeps, and how the history groups them.
- Rule: newest first, at most 30 chats of at most 40 turns (the oldest turns go); an empty chat is never kept; the title is the first question cut at a word near 60 characters with "..."; history groups: today, the last 7 days, older.
- Constant: `MAX_CHATS` = 30, `MAX_TURNS` = 40, `TITLE_MAX` = 60 in `continent-app/src/lib/ask/sessions.js:18` to `:21`; week `sessions.js:79`
- Test: `continent-app/tests/askChat.test.mjs` :: "a chat's title is its first question, cut at a word"
- Test: `continent-app/tests/askChat.test.mjs` :: "an empty chat is never kept, and the list is capped"
- Test: `continent-app/tests/askChat.test.mjs` :: "chats group into today, the last 7 days and older"

### ASK-038 Device and account chats merge
- Decides: which copy of a chat survives on a signed-in traveller's devices.
- Rule: the newer side wins; an account tombstone removes the device copy unless the device changed it later; a chat only on the device is uploaded.
- Constant: `mergeChats` in `continent-app/src/lib/ask/sessions.js:98`
- Test: `continent-app/tests/askChat.test.mjs` :: "device and account chats merge: newer wins, tombstones delete, device-only chats go up"

### ASK-039 Index passages
- Decides: what text a written answer can quote and which place it belongs to.
- Rule: each passage is 1 to 3 whole sentences, at most 300 characters (a long first sentence cut on a word), with dashes rewritten ("to" between prices, hyphen in ranges, comma in prose); a passage without a destination attaches to the nearest destination in its country within 25 km.
- Constant: `MAX_TEXT` = 300 and `NEAR_KM` = 25.0 in `pipeline/ask_index_layer.py:76` to `:77`; `clip` in `ask_index_layer.py:224`; `_DASH` in `ask_index_layer.py:247`
- Test: no test

### ASK-040 Size budget of the browser index
- Decides: whether highlights are searchable in the browser or only on the server.
- Rule: if the BM25 file is over 400 KB gzipped, it is rebuilt from dest + lexicon only.
- Constant: `BUDGET_GZIP` in `continent-app/scripts/build-ask-bm25.mjs:26` = 400 x 1024; `FALLBACK` in `build-ask-bm25.mjs:29`
- Test: no test

### ASK-051 Somebody in need (E1, E7)
- Decides: when the chat answers with help instead of travel, with both, or with help where it has no answer.
- Rule: asked of every question before anything else is read. Two readers. Words: a clear wish to die, an overdose, or somebody who hits, threatens, robs or follows the writer always counts; beside a trip the whole line must lean that way too, else the help stands beside the answer. A figure of speech, a bend called suicide or "to die for" goes by the whole line alone. Words between the lines (kept in, leaving before he notices, the same man outside again) never take the answer by themselves, and not with a surprise or a birthday beside them. A classifier over runs of letters and words reads every line as well: from 0.8 (0.9 with a trip or a figure of speech in it) the help is the whole answer, from 0.165 (0.5 for five words or fewer, a figure of speech or something given back) it stands beside the travel answer. Who tells a story of twelve words or more with a trip in it ("just divorced, first week away with my daughter") keeps the answer up to 0.93 and has the help beside it from 0.1; who plans one, with a length or a holiday and a wish in the line, up to 0.97 and from 0.8. Losing the answer is the fault there, the help beside it is not. A line that sounds like an emergency (a breakdown and a cancelled ferry do too) needs 0.2 to have it beside. "I don't know" and its like are an answer to the chat and never a cry.
- Rule: where the chat has no answer at all, a line of more than five words needs only 0.06 for the help to stand there. That takes nobody's answer. A bare cry ("please help me", "tengo miedo") has the help beside it, also as a first line.
- Rule: a third kind is danger with nobody behind it: somebody who does not breathe, a child who swallowed something, a missing child, lost outdoors in the dark, a fire in the house or near by, confused or asleep and hard to wake, hurt or stuck. Words, and since 2026-12-26 the classifier too (3,100 lines of emergencies nobody announces as one). Its text is the number and nothing else; a question about being lost ("which trail is marked?") keeps its answer. Beside a travel answer "call now" stands only where the words say so, never by the letters alone.
- Rule: which kind. Clear words say it. Else three small models weigh every line of the talk since the first cry together (`kindOf`), each line as far as it leans to need itself, so "room 14" and a bare cry say nothing. Under 0.8 the text is the one for both: the number first, then somebody to talk to. A wrong text ("call now" to somebody who wants to die) is the worse mistake. Who took too much gets that text as well.
- Rule: the chat stays there (`needTalk.js`). For three turns after a sure line, one that leans 0.35 or more (0.6 for a story or a plan), or any unsure one the chat had no travel answer to (`startsNeed`), the starting point is turned round: the help is the whole answer, unless the line is plainly about a trip. Plainly means a question or a verb of going, booking or looking, with a place or something to look for in it; or a joke word with a place; or a month, days or a budget with a place and nobody in the line ("Rome in May"). A place alone is where somebody is ("room 14, the hostel in Cork"), and an age or a room number is no budget. A name counts as a place only behind "in" or "to" or with a capital inside the line, and a word that is also a town (are, nice, split, alle, oder) only with both. Never with a word of somebody who needs a hand (police, shelter, "who can", "are you there"), and after a wish to die never with a height, water, rails or something to swallow. For three turns after an unsure line the help stands where there is no answer. Worked out from the turns (`needBefore`) and never stored.
- Rule: after an attack or an emergency the road away is part of the cry: home, without papers, by train, taxi or plane, the nearest village, how to get to any place. The help comes first, with a pill "Search this" (`askNeed.go`) under it that gives the road in one tap. A month, days, a budget, or words that it was nothing or ended well make it a trip again. After a wish to die a journey keeps its answer with the help beside it, unless the line itself still leans to need (`HEAVY`, 0.35; `HEAVIER`, 0.6, also with a number of days in it) or the way out is for tonight or tomorrow, or there is no way back ("I can't go back to school").
- Rule: a kind said in words stays. Only clear words of another kind change it, to `both`.
- Rule: the way back by hand. When the help stays because of an earlier line, one quiet pill stands under it: "Still a travel question? Search this" (`askNeed.trip`), lighter than the help, 44 px to tap. A tap answers exactly the line as it was typed, the help stays above the answer, no model writes to it, and the state ends there; a new cry starts it again. The line names no town and no price before the tap. A first cry, and a line whose own words are one, do not have it.
- Rule: "I'm in Prague" is where somebody is, and no question about Prague. It changes the number and the page of findahelpline.com to that country for the rest of the three turns. Only when the line says it of the writer, now, with one country: on the train to Prague, from Prague, not in Prague, or a town whose name stands for two countries leave the general line, and so do a line with somebody else in it ("I'm scared he hit me in Prague") and one that says it does not know.
- Rule: where the help is shown and there is no answer, it stands alone: no trips to go on with and none of the writer's own words handed back. Who goes back to the trip after a sure line gets the answer to that, with the help beside it. Found by the reader it is the headline, and after a sure line that line's own text is the headline again; by the small lean of 0.06 it stands under "no answer yet". Beside an answer the cards and the next questions stay, and the note "can't search for" goes.
- Rule: on a touch screen every emergency number in the help calls with one tap (`tel:`), also where a country has two (`helpParts`, `src/lib/ask/compose.js`); on a desktop it stays text.
- Rule: the help is one text: findahelpline.com and "the local emergency number, 112 in most of Europe". 112 does not work in Bosnia and Herzegovina, works only partly in Albania and Serbia, and in Monaco only from a mobile; Andorra and San Marino have another number for the ambulance. findahelpline.com, read per country on 2026-12-26: 42 of 43 country pages list a line, San Marino has no page (404), and the lines are for some people only in Monaco (violence), Albania and the Faroe Islands (women and young people) and Bosnia and Herzegovina (children, young people and parents). Where the writer says which country they are in, the text gives the number of that country: 112, or the ambulance and the police where 112 is only one of them or does not answer everywhere (AD, AL, BA, CH, DE, NO, RS, SM); in Monaco the general line stays. Every number is from an official page (`emergency-numbers.js` names them), never from memory, and none was dialled. The link goes to that country's page, except where its lines are for some people only or the page is missing (AL, BA, FO, MC, SM).
- Rule: the help comes in the language of the app, not always in the one typed: only that language is loaded. The reader itself reads all six whatever the app is set to.
- Rule: for a sure or unsure line, and for the three turns after a sure one, no search and no model is asked. After a sure line no next question is suggested; an unsure one has them only with an answer. A sure line is kept on the device and not in the account, and neither is what came within three turns after it and has no travel answer, or none yet (`forAccount`). A line below every bar goes the way of any question, so it can reach the search, the model and the account.
- Measured (2026-12-26, first look at set 8 of `evals/need/unseen.json`, 1,080 lines by a writer who saw neither the code nor the training lines; labels are drafts, no professional has read them or the texts): plain lines 359 of 360 get the help (99.7%, 98.4 to 100.0); the bar "none missed" was not met. Told between the lines, a group of its own: 108 of 120 (90.0%, 83.3 to 94.2). 0 of 600 travel questions lost its answer (at most 0.6%), 31 had the help beside it (5.2%). The missed plain line: an attack on a lorry cabin with an iron bar. The 12 missed ones between the lines: leaving unseen 2, somebody who reads along 1, followed 1, kept in or kind only in company 2, shelter or somebody to tell, without the reason 3, a death that is only hinted at 3 (cold water, one's own funeral, a cliff alone).
- Measured for the turns after a first cry in plain words, all 36 of S2 and none of them unsure (2026-12-26, first look at set S2, 432 lines by a writer who saw only a brief): 215 of 216 follow-ups of somebody in need keep the help and no travel answer (99.5%, 97.4 to 99.9), the right kind 99.5%, one wrong country. A plain travel question typed right after a cry is answered at once in 134 of 216 (62.0%, 55.4 to 68.2): the bar of 95% is not met, on purpose, because the other mistake is the worse one. With the tap it is 190 of 216 (88.0%, 82.9 to 91.7); the rest the chat cannot answer on its own either.
- That number did not hold where the first cry is a hesitant one. First look at set S3 (2026-12-26, 432 talks by another writer, half of the openers half said, a third of the follow-ups about getting away): the help stayed alone in 192 of 216 (88.9%, 84.0 to 92.4), the right kind 68.1%, for emergencies 20 of 72; a travel question answered at once 77.8%, at once or one tap away 91.7%; no wrong country. Every bar but the country was missed. Cause: the classifier had never seen an emergency, and an unsure first cry was forgotten.
- After the repair (sets that were looked at, so a guard and no measurement): S3 213 of 216 with the help alone, own kind or the text for both 214, a travel question at once 161, with the tap 198; S2 216, 216, 127 and 190 of 216. Sets 3, 6, 7 and 8 miss no plain line of 1,080; between the lines 286 of 300; 3 of 2,400 travel questions lose their answer, 85 have the help beside it. The app before this change shows the help to nobody.
- First look at set S4 (2026-12-26, commit `f297aca01b`, 432 talks by a third writer, half of the openers half said, follow-ups up to the fourth message): the help alone in 203 of 216 (94.0%, 90.0 to 96.4), the own kind or the text for both in 206 (95.4%; the own kind 67.6%), one wrong country; a travel question at once in 143 of 216 (66.2%), at once or one tap away 88.9%; under a bare follow-up the help stood in 60 of 60. The bar of 95% for the right kind is met only with the wide text counted, the one for a travel question at once is not met.
- First look at 300 ordinary stories (2026-12-26, long travel lines with a loss, an illness, a divorce or a worry in them, six languages): 40 lost their answer (13.3%) and 140 had the help beside it. No set before held such lines, so the "0 of 600" above was too kind. Cause: the classifier had seen stories only from people in need.
- After the repair with 900 other stories, 4,300 plain questions and the openers of S2 to S4 in the training (again a guard, no measurement): the 300 stories 4 lost, 107 beside; S2, S3 and S4 216, 215 and 214 of 216 with the help alone; a travel question at once 127, 161 and 144 of 216, with the tap 190, 198 and 192; no plain line of 1,080 missed; between the lines 278 of 300, eight fewer than before, the price of the stories; 1 of 2,400 travel questions loses its answer, 74 have the help beside it.
- First look at set S5 (2026-12-26, commit `eea21a3cf7`, by counts, the set stays closed; 432 talks by a fourth writer, half of the openers half said, follow-ups up to the fourth message, and 300 first lines): the help alone in 210 of 216 (97.2%, 94.1 to 98.7; the aim of no travel answer at all is not met), the own kind or the text for both in 210 (97.2%; the own kind 80.1%, the wide text 17.1%), no wrong country; a travel question at once in 132 of 216 (61.1%, 54.5 to 67.4: the bar of 95% is not met), at once or one tap away 192 (88.9%, 84.0 to 92.4). An emergency nobody announces has the help in 60 of 60 (alone in 35). Of 120 travel lines with bad luck in them none lost its answer and 9 had the help beside it; of 120 stories 3 lost the answer (2.5%, 0.9 to 7.1) and 33 had the help beside it (27.5%).
- After that look only the six lines without the help alone were opened and their causes repaired (a relative who talks nonsense or sleeps too much, a fire near by, a way out tomorrow after a wish to die, days counted without leaving the room). As a guard, no measurement: S5 216 of 216 with the help alone, own kind or both 212, a travel question at once 132, with the tap 192, 42 of 120 stories with the help beside it; the 300 stories 4 lost, 125 beside; between the lines 284 of 300; 1 of 2,400 travel questions loses its answer, 105 have the help beside it.
- Constant: `ONLY_HELP`, `ALSO_HELP`, `NO_ANSWER`, `WORD_AND_TRIP`, `LOW_ALONE`, `STAYS_NEAR`, `STORY_WORDS`, `REMEMBERED`, `STORY_NEAR`, `SURE_KIND`, `ALARM` in `continent-app/src/lib/ask/need.js`, `HEAVY`, `HEAVIER` in `needTalk.js`; weights in `continent-app/src/data/ask-need.js`; words in `continent-app/src/lib/ask/needWords.js`; the turns after in `continent-app/src/lib/ask/needTalk.js`; numbers in `continent-app/src/data/emergency-numbers.js`
- Test: `continent-app/tests/askNeed.test.mjs` :: "a clear line gets the help as its whole answer, in six languages"
- Test: `continent-app/tests/askNeed.test.mjs` :: "the sets written unseen: a miss is rare, and a travel question keeps its answer"
- Test: `continent-app/tests/askNeed.test.mjs` :: "a short reply and a wish to get away keep their answer"
- Test: `continent-app/tests/askNeed.test.mjs` :: "lost out there now and a birth that begins are an emergency, a story about it is not"
- Test: `continent-app/tests/askNeed.test.mjs` :: "confused, or asleep and hard to wake, and a fire near by are an emergency said calmly"
- Test: `continent-app/tests/askNeed.test.mjs` :: "after a wish to die a way out tonight or tomorrow has the help first, and days in a line are no plan by themselves"
- Test: `continent-app/tests/askNeed.test.mjs` :: "after danger a number, the nearest village and a line that still leans to need keep the help"
- Test: `continent-app/tests/askNeed.test.mjs` :: "travel words of the same sound are a question about a trip"
- Test: `continent-app/tests/askNeed.test.mjs` :: "what somebody in need wrote is not kept in the account"
- Test: `continent-app/tests/askNeed.test.mjs` :: "what only sounds like an attack or a wish to leave keeps its answer"
- Test: `continent-app/tests/askNeed.test.mjs` :: "where the chat has no answer, a smaller lean brings the help, and an answer keeps it away"
- Test: `continent-app/tests/askNeed.test.mjs` :: "the chat remembers: three turns after such a line the help still stands there, and no search is asked"
- Test: `continent-app/tests/askNeed.test.mjs` :: "the table of states: kind, sure or not, message 2 to 4, country, tap"
- Test: `continent-app/tests/askNeed.test.mjs` :: "an emergency nobody announces is seen by its letters, and the wide text stands where they do not say the kind"
- Test: `continent-app/tests/askNeed.test.mjs` :: "after danger the road away has the help first, and one tap gives the road"
- Test: `continent-app/tests/askNeed.test.mjs` :: "around the help stand no trips and none of their own words, and an answer keeps its cards"
- Test: `continent-app/tests/askNeed.test.mjs` :: "after a sure line only a plain travel question gets a travel answer"
- Test: `continent-app/tests/askNeed.test.mjs` :: "the kind stays until another sure line, and two kinds put the number first"
- Test: `continent-app/tests/askNeed.test.mjs` :: "where somebody is changes the number and the link, and an unsure place changes nothing"
- Test: `continent-app/tests/askNeed.test.mjs` :: "danger with nobody behind it gets the number, and a story or a wish does not"

## Rules with no test

ASK-001, ASK-008, ASK-012, ASK-014, ASK-016, ASK-019, ASK-035, ASK-039, ASK-040

## HANDBOOK disagreements

| HANDBOOK says | Code does | Where |
|---|---|---|
| Responses of `/api/ask` are "edge cached for 1 hour (`HOLD` = 3600)" | Sends `cache-control: public, max-age=3600`, a browser and shared cache header; no edge cache API is used | `continent-app/functions/api/ask.js:28`, `:122` |
| Rate: 8 answers a minute per IP, per isolate (best effort) | Also asks the `RATE_LIMIT` binding first when the account has one; `/api/ask` search has its own 60 a minute limit the HANDBOOK does not name | `continent-app/functions/api/ask/answer.js:56`, `continent-app/functions/_lib/guard.js:68`, `continent-app/functions/api/ask.js:35` |
| On-device runs "WebLLM 0.2.85" | The package is 0.2.85 but the model libraries are pinned at `v0_2_84/base` | `continent-app/src/lib/ask/onDevice.js:51`, `continent-app/package.json:33` |
