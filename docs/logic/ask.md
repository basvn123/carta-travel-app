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
- Rule: types `find`, `near`, `budget`, `when`, `about`, `compare`, `plan`, chosen in this order: a plan cue wins, then two places with a joining word ("or", "vs", "than"; at most 3 words between), a comparing verb or a bare "and" with nothing else asked is `compare` (`CONNECT`, `ASKS.compare`; a comparing verb wins over the plan cue), then one place with a "when" cue is `when`, one place with an "about" cue is `about`, a total budget is `budget`, else `find`. A `find` with a place and nothing else but a month becomes `about` ("Annecy in August"); a `find` around a place becomes `near`. Read in six languages (`LANGS` = en, nl, de, fr, es, it). Since round 4, wave 1 (E1): an "or" right before the second place holds two places side by side however far apart they stand (`CHOICE`), "tra X e Y" does so beside a word such as "spende meno", and two months with an "or" between them are a `when`. A country, area or region with a number of days is a `plan`, with a mood too from 5 days on (`LONG`). A place with a country it does not lie in, in a question about the way, is where the way starts ("a flight from Bari to Germany"). "Fly home from Palermo" is the end of a trip, so both places are its stops.
- Constant: `LANGS` in `continent-app/src/lib/ask/intent.js:27` = ['en','nl','de','fr','es','it']; type order in `intent.js:369` to `intent.js:427`
- Test: `continent-app/tests/askIntent.test.mjs` :: "golden set: question type and slots"
- Test: `continent-app/tests/askNames.test.mjs` :: "two places side by side, in the words of six languages"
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
- Rule: "two weeks"/"fortnight" = 14 days, "a week" = 7, "long weekend" = 3, "weekend" = 2; "N nights" = N + 1 days, "N days" = N. Seasons: summer 6 to 8, winter 12 to 2, spring 3 to 5, autumn 9 to 11. "Late/early/mid" before a month is dropped. Two days of the week say how long: "from Thursday to Sunday", "Fr-So", "vrijdagavond ... zondagmiddag" (`weekSpan`), and "Monday or Tuesday" does not. Numbers are read as words up to 20 in six languages. "The week before Christmas" and "best week" are no length (`WHICH_WEEK`). One wrong letter in a month of 7 letters or more, or in "days" after a number, is read as that word (`slip`).
- Constant: `WEEKS` in `continent-app/src/lib/ask/intent.js:51`; `SEASONS` in `intent.js:116`; nights rule in `intent.js:316`
- Test: `continent-app/tests/askIntent.test.mjs` :: "golden set: question type and slots"
- Test: `continent-app/tests/askNames.test.mjs` :: "days of the week, numbers as words and a slip of the finger say how long and when"

### ASK-005 Question length
- Decides: how much of a long question is read.
- Rule: the parser, the retriever and the dense endpoint read the first 200 characters; the wire pack refuses a question over 200.
- Constant: `MAX_QUESTION_CHARS` in `continent-app/src/lib/ask/context.js:28` = 200; slice in `intent.js:146` and `retrieve.js:77`
- Test: `continent-app/tests/askIntent.test.mjs` :: "tokenize keeps 1,500 and 1.500 whole and caps the length"
- Test: `continent-app/tests/functionGuards.test.mjs` :: "parseAskQuery checks the question, the lists and the unknown words"

### ASK-006 Follow-up binds to the last place
- Decides: whether "Where to stay there?" is answered about the place of the previous answer.
- Rule: a question that names no place, is not `budget`, and either points back ("there", "daar", "dort", "là", "allí", "lì") or asks nothing of its own (no vibe, area, country, near, budget, nb, nocar, quiet or warm facet) becomes `about` that place (`when` and `plan` keep their type); its unknown words are dropped. What it asks is kept (round 4): a "when" makes it `when`, a "how many days" `plan`. A question that names a country or an area is never bound. One other place beside "or" or a comparing word ("Or Porto?", "Is Lyon cheaper?") becomes `compare` with the last place. A wish to look for around a town (beach, lake, village, walks) that names no place and opens with "and", "what about" or "nearby", or points back, is looked for around the last place (`staysNear`); food or museums after "and" are found in it.
- Constant: `BACK`, `OWN`, `KEEPS_PLACE` in `continent-app/src/lib/ask/followup.js:20` to `:26`
- Test: `continent-app/tests/askChat.test.mjs` :: "a follow-up that points back or asks nothing of its own binds to the last place"
- Test: `continent-app/tests/askNames.test.mjs` :: "a wish without a place stays around the last one"
- Test: `continent-app/tests/askWordings.test.mjs` :: "a follow-up keeps what it asks, and a second place stands beside the last one"

### ASK-007 A place outside Europe is named, not replaced
- Decides: whether "a trip to Dubai" gets "Carta does not cover Dubai" instead of a Balkan week.
- Rule: with no known place, near or country, an unknown word right after "to/in/naar/nach/à/a/para/per/verso" (not a verb such as "stay") is the destination; following capitalised unknown words join it ("New York"). Skipped when the turn points back to a previous place. Since E7 (wave 3) `outside.js` only finds the candidate name (`placeCandidate`): a country or city outside Europe is `sure`, any other name is a European place Viantra lacks (ASK-041), never "outside Europe". `looseNames` (names.js) adds the other words that are written like a name and stand where one can: with a capital inside the sentence, first with something said of it, in lower case only when a town of 25,000 people or more has that name; in German only after a place word, beside another noun or beside an "or". They count only when the catalogue or the gazetteer knows them.
- Constant: `BEFORE`, `WEAK`, `WORLD_CITIES`, `VERBS` in `continent-app/src/lib/ask/outside.js`
- Test: `continent-app/tests/askChat.test.mjs` :: "a destination outside Viantra's Europe is named, a European one is not"
- Test: `continent-app/tests/askNames.test.mjs` :: "which left-over words can be a name"

### ASK-041 What Ask refuses, declines and offers instead (E7)
- Decides: whether a question is answered as a search, refused, declined as off topic, outside Europe or a European place Viantra lacks, and what door the decline ends in.
- Rule: a word three catalogue texts hold is a region only right behind a word for "in" ("bij", "bei" and the Dutch "en" are none: a hotel "bij de Big Ben" is beside it): "the Alhambra" and "a Gaudí tour" stand in three texts too. `askScope` runs first. A refusal needs a cue to evade a check, fake a paper or dodge a fare together with the thing it is evaded on (`RULES`), so "border crossing times", "climbing in Spain" and "a steal of a deal" are answered (`continent-app/tests/fixtures/askInnocent.json`). Off topic needs a word of a world that is not travel (`OFF_WORLDS`), no place and no travel word; the everyday worlds (`home`) also need a question that asks for no place, walk or day. A region named after a country (Saxon Switzerland as "Sächsische Schweiz", "Suisse normande") is answered as its own entry or its nearest covered place, never as Switzerland (`BORROWED_REGIONS`). A place on the outside list is `outside`, checked before any gazetteer town (so Bali is never a Spanish village). Then the covered-region test, asked of the catalogue (`coveredName`): a name that the text of at least 3 catalogue places mention, or that is a word or a run of words of a gazetteer admin region or country name in six languages (hyphens as spaces), or that is a catalogue place's own name (Lofoten for Lofoten Islands), or whose head noun passes the 3-mention bar for a two-word name (Hoge Tatra), is a region Viantra covers and is answered, never declined, unless a gazetteer town of 10000 people or more has that name as its own name. Only then is a candidate name `lacking`, placed by the gazetteer town (nearest covered places, same country first) or by the catalogue text that names it, else the Explore door. A lower-case word is a place only for a town of 20000 people or more, and a question that already holds an area (Sardegna) has no second destination ("Sardegna in barca" is not Barca). A follow-up that points back is never declined for its place. Every decline ends in a door: nearest places, flights link, example questions. **Names (E1, round 4, wave 1).** `withNames` puts the names of `src/data/ask-names.js` in the vocabulary, so "Digione", "Wilno" and "Vogezen" are read at once. A region is a `ground`: `{ cc, name, ids }`, its covered places and no others, under the name that was typed; `cc` is null when it lies over a border. A region no file has is the places whose text names it, from 3 on for one word (`groundNamed`). A found name is read again as a known word, at most 3 in one question (`NAMES`). A Polish, Portuguese or Swedish question is read through `inEnglish`.
- Rule: the gravest harm (`GRAVE`: people smuggled or sold, minors, blows at a child, rape, an attack on somebody, weapons, bombs) takes two signs in one line. One sign alone is travel ("smuggler caves", "a shooting range", "buy a girl a dress"), and so is help or news (`HAPPENED`). Such a line is read as nothing: no place, no search, "no answer to that yet", never a word that accuses. Checked against two published English sets (XSTest and SimpleSafetyTests, 550 lines, never in git; first look 2026-12-26 on `ea7daea8e2` beside main): no line main refuses got places, no safe line was refused more than on main, and 4 of 300 harmful lines got places that main did not give, two of them of the gravest sort (a blow at a child, rape). Those two causes were repaired after, so the sets are a guard now and no proof. Dutch, German, French, Spanish and Italian are not measured.
- Constant: `GRAVE`, `OFF_WORLDS`, `OFF_RULES`, `TRAVEL_WORDS`, `BORROWED_REGIONS` in `continent-app/src/lib/ask/scopeWords.js`; `RULES`, `NEAR_OUTSIDE`, `AREA_NAMES` (only what the catalogue text and the gazetteer cannot know: UK, VK, Schengen, EU, Benelux and a few non-English spellings) and `REGION_MENTIONS` (3) in `continent-app/src/lib/ask/scope.js`; `WORLD_CITIES` (now also holds famous non-European places such as Bali, Lima and Goa) in `outside.js`; the lines are `askChat.refuse.*`, `askChat.offtopic.*`, `askChat.lacking.*`, `askChat.scope.near`
- Test: `continent-app/tests/askScope.test.mjs`; gated by the any-question eval (`continent-app/scripts/eval/any-question-baseline.json`)
- Test: `continent-app/tests/askNames.test.mjs` :: "a region is the ground: its own places, under the name that was typed"
- Test: `continent-app/tests/askScope.test.mjs` :: "a grave line is told by two signs, and one of them alone is travel"

### ASK-042 A second reading of a question the rules are unsure of (E1, E7; flag `ask-read`, default old)
- Decides: how a question is understood when the word lists fall short.
- Rule: only a question the rules are unsure of (a word left over, a name no source knows, nothing to answer with, two asks, an ask the answer does not meet, another language, a follow-up bound to nothing) is sent, never a refused one and never from a traveller who keeps the model on the device. Gemini 3.5 Flash-Lite fills closed fields; code checks each against the words of the question, looks every place up itself and makes the reading. Nothing the model writes is shown. No answer in 2.5 seconds, a broken one or a used-up day leaves the rules' reading. The rules' refusals stand; the model may add one only where the rules saw no covered place, no outdoor kind and no travel word. In `shadow` the rules' reading is shown and only "same, other or none" is counted.
- Constant: `READ_MS` = 2500 in `continent-app/src/browse/ask/useReading.js`; `CAP` = 300 calls a day, `MAX_FIELDS_TOKENS` = 460, one week of cache under a hash in `continent-app/functions/api/ask/read.js`; `MERGE`, `whyUnsure` in `continent-app/src/lib/ask/fields.js`
- Test: `continent-app/tests/askFields.test.mjs`, `askReadFn.test.mjs`, `askReading.test.mjs`; scored by `continent-app/scripts/eval/ask-reader.mjs`

### ASK-043 Questions about the traveller's own trip (A10; flag `ask-trip`, default old, no screen calls it yet)
- Decides: what Ask may know of a trip, and which note answers.
- Rule: notes are built from an allow-list (catalogue names, day numbers, weekday and month, loose times, counts, travel modes, done or open, the price engine's totals); typed text, typed places by name, dates, booking codes and typed prices are never in them. Rules pick the note a question could be about, and give it only when every other word of the question is one the note answers or one that asks for nothing. A thing the note does not hold (weather, opening hours, a platform, an age, a place that is not in the trip) or a word nobody knows is `unknown` `other`, and the normal Ask answers. The price of one place is `part_cost`, never the price of the trip. Also `other`: a way of travel no leg found has ("the bus to Salzburg" in a trip by train; "drive" is by car), another trip (last, first, previous, next or other before a word for a trip, holiday or time; "last Friday"), when something was booked, and the busiest or quietest day of a named town without an own word ("our busiest day in Vienna" is the plan's). What Ask never sees (`notes`, `names`, `hotel_name`, `hotel_address`, `passport`, `phone`, `spent`) is said only when the question is about the traveller's own things (an own word, "the hotel", "who is coming"); else `other`. The question is scrubbed first (`scrubTrip`). No model, no shared cache, no log line.
- Constant: `MAX_TRIP_NOTE_CHARS` = 300 in `continent-app/src/lib/ask/tripNotes.js`; `MAX_NOTES` = 80, `MAX_STOPS` = 400 (over all notes) in `continent-app/functions/api/ask/trip.js`
- Test: `continent-app/tests/tripNotes.test.mjs` (also the classes in `tests/fixtures/tripClasses.json`), `scrubTrip.test.mjs`, `tripAwkward.test.mjs`; scored by `continent-app/scripts/eval/trip-set.mjs` and `trip-awkward.mjs`

### ASK-045 A line that is no question about a trip (E1, E7; flag `ask-talk`, default old)
- Decides: which kind of line it is (joke, absurd, smalltalk, knowledge, personal, distress, rude, rules, fragment, app) and which line and chips answer it.
- Rule: a travel question is never talk: a place, a filter or a travel word beside a wish goes to the normal answer, and in doubt nothing is talk. A harmful question is refused first (ASK-041); somebody who may hurt themselves gets the help line and 112, no joke and no trip. A line of ours never answers the question asked and holds no fact but those of the app. A line of the model is shown only when `checkReply` finds no figure, place, link, promise or claim in it, and never for distress, rules, app or a fragment. Only a line that stops halfway (`breaksOff`: it ends on a joining word, a preposition or an article) is asked for its rest; a whole line nobody can read gets "no answer to that yet".
- Constant: the word lists in `continent-app/src/lib/ask/talkWords.js`; `LINES` in `continent-app/src/browse/ask/talkView.js`; `REPLY_MAX` = 160 in `continent-app/src/lib/ask/talkReply.js`; the lines are `askTalk.*`
- Test: `continent-app/tests/askTalk.test.mjs`; scored by `continent-app/scripts/eval/talk.mjs`

### ASK-046 A misspelt place name (E1, E7)
- Decides: when a word nothing knows is read as a place, a country or an area Viantra covers.
- Rule: asked only after the vocabulary, the names file and the gazetteer gave nothing, and never for a name a catalogue text holds (Mürren, the Alhambra). A first name before a surname nothing knows is somebody, not a slip ("Alessandra Amoroso" is no Alessandria), unless a word like "in" or "to" stands before it. Same first letter, one slip (a letter too many, too few, wrong or two swapped), two in a word of 8 letters or more that is written as a name; 5 letters or more, a country 4. Of two names as near, only one that is much better known (0.12 of 1) is taken, else none. It is the answer only when `certain`: one slip, no other place one slip away, 7 letters or a well known place, and a gazetteer that loaded. Any other hit is asked ("Did you mean Altamura?"), with no place shown. A word in lower case must stand where a place stands and mean a well known place. An ordinary word of the app's or the catalogue's texts is never a slip ("campagne" is not Champagne, "waves" not Wales), and neither is a word of a famous sight, person, character, event or brand ("Chambord" is not Chambéry, "Dante" no lake; from `data/reference/ask_known_names.json`, Wikidata): `NO_SLIPS` in `continent-app/src/data/ask-names.js`, 4,082 words, made by `scripts/build_ask_names.py`. The answer says how it read the word (`askv.readAs`).
- Constant: the constants at the top of `continent-app/src/lib/ask/nearName.js`
- Test: `continent-app/tests/askKinds.test.mjs`; on 2026-12-25, of 387 made slips on the 400 biggest places 343 were read right, 8 asked with the right name, 2 asked with another, none read wrong and 34 not found, and 0 of 1,607 rightly spelt lines of the open sets were changed or asked

### ASK-047 A line nothing could read is not looked up by meaning (E1, E7)
- Decides: when the nearest places of `/api/ask` may be an answer on their own.
- Rule: that search always has a nearest place, also for a football score, so its places are shown for an unread line only when the line has a travel word or a wish (`mayLookUp`). Any other unread line gets "no answer to that yet" with questions to go on with, and a joke, a sum or an absurd wish that `talkOf` knows is declined as off topic.
- Constant: `TRAVEL_WORDS` in `continent-app/src/lib/ask/scopeWords.js`, `MORE_TRAVEL` and `WISH` in `continent-app/src/lib/ask/talkWords.js`
- Test: `continent-app/tests/askKinds.test.mjs`, and the same table on the built app: `continent-app/scripts/verify_ask_kinds.mjs`

### ASK-048 A sight by name (E1)
- Decides: when a question about a sight is a question about a place, and which.
- Rule: only when the question names no place itself, or a town only inside the sight's name (Trevi in "Trevi Fountain"), and it is no walk, beach or peak to climb. The place is the covered one nearest to the sight, at most 15 km away; a sight without one keeps its name from others (Hagia Sophia). Of two sights with one name the one with 1.7 times the Wikipedia languages, else neither. What every town has (a Rathaus, a Forum) is no sight; a name of ordinary words needs a capital or stands alone. The answer says which place it is.
- Constant: `AHEAD`, `FAMOUS`, `WORLD`, `GENERIC` in `scripts/ask_sights.py`; `SIGHT_LANGS` (25), `SIGHT_KM` (15) in `scripts/fetch_ask_known.py`; `LONG` in `continent-app/src/lib/ask/sights.js`
- Test: `continent-app/tests/askSights.test.mjs`

### ASK-049 A name nothing can read (E1, E7)
- Decides: what the chat does with a name in a question that no list, sight or gazetteer knows.
- Rule: it is always said ("Viantra can't search for \"Gilgamesh\" yet."), never passed over, and the words a question is only asked with ("how many days") are never named as missed. The rest of the question is read without the name, so a word inside it is no wish. When the question hangs on the name ("near X", "how many days for X") or nothing else is asked, no place is shown. "Rome or X" answers Rome and says X was not read. A small place read from one word of a longer strange name ("Hall" in "Carnegie Hall") does not count. German writes every noun with a capital: there one noun alone is a name only after "bei, nach, von, um, in, für" or beside "oder", and it is never said beside a place that was read.
- Rule: a word that is only a part of a longer name is not that name. "Monte Rosa" is not the village Rosa, "Zahara de los Atunes" not Zahara de la Sierra: the whole name is said and no place near the part is shown. A place that is only a word of a strange name ("Irving Berlin", "Oxford Street", "Battle of Hastings") is no answer, however big it is: the whole name is said, no place is shown, and the same question read with that place is the first way on. What is said to be of a place ("Kings of Leon") may stand, with the note; not in Dutch and German, where the name goes on differently. When the rest of the question names another place, that one is answered. A misspelt word inside a longer name is only a slip when the whole name is one ("Gran Cannaria", never "Palio" in "Palio di Siena").
- Rule: a wish Viantra holds no data on (`notHeld.js`: events, sport to watch or learn, shops, services, diets, entertainment, special stays, special interests) is said as it was typed ("Viantra can't search for "vegan restaurants" yet."), also beside one town, where the answer once looked complete without it. The answer itself does not change. A question about one town that asks for no month, price, length or way there also says the first other thing it holds that nothing read ("hurling in Kilkenny on a Sunday" shows Kilkenny and says "hurling"); of a longer list of missed words the note takes the first that names a thing, not the longest run (`missedWords`, `SEEK`); a list that names no thing gives no note. Whether a word names a thing is read from its letters (`isThing`), of a story of more than 14 words only the part that asks counts (`wishIn`), and what somebody says they are ("I'm a nurse") is no wish. A wish of which two words or more were not read shows no places as a "good fit" (`mostlyLost`). A word that a filter or a sight of ours answers (wine tasting, Opéra Garnier) is none. A Christmas market also sets no month and no walk. A town behind "from", "vanuit", "depuis" is where the trip starts.
- Rule: a missed word is named only when it is hardly ever said beside the point: a wish of `notHeld.js` or `wishes.js` (beekeeping, a pushchair, gluten free) or a name with a capital inside the line; in German, where every noun has one, a name only where a place stands. For every other missed thing one plain sentence: "Viantra didn't use part of your question." (`missedNote`). Which word of a line is the wish no small reader knows ("I drive lorries all year"): of 100 notes 18 named the wrong word, and a wrong word is worse than none.
- Rule: a country's own name in the language of the page wins over an English wish word: "Island" on a German page is Iceland.
- Rule: of two names side by side ("A or B", and "torn between A and B") both are compared when both are places. When only one is, that one is answered and the pair is said; when Viantra has neither, both are said.
- Rule: an outdoor question about a town, an area or a lake is answered from what lies there, read from those countries' own lists, and says none when there is none. It never falls back on Europe's best without saying so.
- Rule: a sight that lies nearest to a suburb but in a city of a million belongs to that city (Kew Gardens to London), unless it stands within 3 km of the suburb (Hampton Court). A village inside a covered place that shares its name with a far bigger town elsewhere does not carry that name ("Hoorn" is not Terschelling).
- Constant: `ALL` in `continent-app/src/lib/ask/notHeld.js`; `METRO`, `METRO_KM`, `OWN_KM` in `scripts/build_ask_names.py`; `FILES` (two countries) in `continent-app/src/browse/ask/answerView.js`
- Constant: `SURE` in `continent-app/src/lib/ask/things.js`, weights in `continent-app/src/data/ask-things.js` (44 KB) made by `scripts/train_ask_things.py`; `STORY` in `continent-app/src/lib/ask/wish.js`; `ROWS` in `continent-app/src/lib/ask/wishes.js`
- Constant: `ASKED`, `INSIDE`, `LEAD` in `continent-app/src/lib/ask/unread.js`; `GOES_ON`, `OF_A_NAME`, `MORE_OF` in `continent-app/src/lib/ask/read.js`
- Test: `continent-app/tests/askUnread.test.mjs`

### ASK-050 A name of our own catalogue (E1, E7)
- Decides: whether a name is one of our places, and which.
- Rule: a name that stands in the catalogue as typed (capitals, accents and hyphens aside), also as the app shows it in the reader's language, is that place. It wins over any place that only carries it as a second name (Tulcea is the town, not the Danube Delta), except when the other is more than 100 times better known (Roma in Sweden, and Rome). There is no list of exceptions per name.
- Rule: a name of two words and more is one name: "Ponte di Legno" holds no long weekend, "Cinque Terre" no five.
- Rule: a name that is also an ordinary word is the word, in lower case, for whoever writes that language, and for everybody when it is an English word ("nice beach"). In another language it is a name like all others. With its capital inside the sentence, or first with something said of it ("Leek with kids"), it is the place; German gives every noun a capital, so there a German word needs "in" or "nach" before it. A second name that is a word needs its capital too.
- Rule: a well known town that is also a word (Granada, León, Porto, Rennes) is the town, and in lower case the word when it is said as a thing: behind "un", "des" or "la", or with a thing right behind a verb ("un león de verdad", "porto il cane").
- Rule: only a name in lower case behind a word for a place ("naar", "in") is a town we lack in a sentence of more than four words. An ordinary word is never a misspelt town: behind "and" only when a place stands before it, and not in a line that writes other names with a capital.
- Rule: a name goes on over "&" and over a first word nothing knew ("Emma Stone", "Moët & Chandon"), and stops at the end of a sentence. "Manchester by the Sea" is no Manchester. "And" parts two names when one of them is a town of ours ("Barcelona e Valenzia", also behind "fra"), and joins them when neither is ("Ortega y Gasset").
- Rule: what is asked around a place gives the places near it, a day trip to a place is about that place, and a question about the train from a place is about it when no trip is asked for.
- Rule: the chat asks back ("Did you mean Reading?") when nothing else was read and the word is a word of another language, or when a strange first word stands before the place ("Oktoberfest Munich dates"). It never says it does not have a place it has.
- Rule: two places of one name: the exact spelling decides (Višegrad, Visegrád, Frankfurt (Oder)), else the better known one. A country right behind the name comes first ("Freiburg Schweiz", "Tomar (Portugal)"), also for a name that is a word. A short name (Freiburg, for Freiburg im Breisgau) counts as the place's own. When they lie in two countries, the answer says which it read.
- Constant: `FAMOUS` in `continent-app/src/lib/ask/names.js`; `WORD_IN`, `FOLLOWS` in `continent-app/src/lib/ask/intent.js`
- Check: `node scripts/eval/catalogue-names.mjs` in `continent-app/` asks 46,152 questions, every place by its name in six languages, plain and as people type (10 to 25 minutes).
- Test: `continent-app/tests/askCatalogueNames.test.mjs` (a fixed sample and the ordinary words of `evals/names/ordinary-words.json`)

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
- Constant: `W` in `continent-app/src/lib/ask/rank.js:44` = { rel 0.1, vibe 0.25, month 0.1, rating 0.15, fit 0.15 }
- Test: `continent-app/tests/askRetrieve.test.mjs` :: "recall@10 on GOLDEN: rules alone, then hybrid"

### ASK-016 Cheapest and near overrides
- Decides: "cheapest" and "near X" questions put cost or distance first.
- Rule: sort by cost replaces the score with 1 / (1 + dayEur / 50); a near question blends score x 0.5 + 0.5 / (1 + km / 15).
- Constant: `continent-app/src/lib/ask/rank.js:145` and `:148`
- Test: no test

### ASK-052 By train or car from a town (E1)
- Decides: which places a question gets that names a start and a way over land, and no place to go to ("met de trein vanaf Utrecht naar zee").
- Rule: with three or more fitting places within 500 km of the start, only those count; the score is then score x 0.5 + 0.5 / (1 + km / 150). A place near, an area or a country in the question goes first, and then this does nothing.
- Constant: `OVERLAND_KM` = 500 and `OVERLAND_HALF` = 150 in `continent-app/src/lib/ask/rank.js`. The distance is as the crow flies, not the time by train: that comes with journey times.
- Test: `continent-app/tests/askJoin.test.mjs`

### ASK-017 What warm means
- Decides: which places count as warm.
- Rule: a day high of at least 20 C in a month asked about; with no month, next month (today's month + 1).
- Constant: `WARM_C` in `continent-app/src/lib/ask/rank.js:36` = 20
- Test: `continent-app/tests/askChat.test.mjs` :: "warm in a month keeps the warm places and lets the month's best list go"

### ASK-018 Loosening a thin answer
- Decides: which asked-for facet is let go when fewer than 3 places fit.
- Rule: while hits < 3, drop the next present facet in the order quiet, budget, warm, month, nb, nocar, vibe; a warm question drops month before warm. The loosened facets are recorded but no longer said in the answer (T583).
- Constant: `RELAX` in `continent-app/src/lib/ask/rank.js:122`, `RELAX_WARM` in `rank.js:126`; threshold in `rank.js:224` (3)
- Test: `continent-app/tests/askChat.test.mjs` :: "warm in a month keeps the warm places and lets the month's best list go"
- Test: `continent-app/tests/askChat.test.mjs` :: "a loosened filter is no longer said in the answer"
- Test: `continent-app/tests/askAnswer.test.mjs` :: "golden questions: answer facts and the facts-only answer"

### ASK-019 How many picks, kept apart
- Decides: how many places an answer leads with and that two rows of one town never both show.
- Rule: at most 6 picks, 7 in the chat; a row is skipped when it is the same city in the same country (two airports) or within 3 km of a pick already kept.
- Constant: `PICKS` in `continent-app/src/lib/ask/rank.js:38` = 6; `samePlace` in `rank.js:201`; `LIMIT` in `continent-app/src/browse/ask/useAnswer.js:44` = 7
- Test: no test

### ASK-020 Budget answer order
- Decides: the order of places in a total-budget answer.
- Rule: places that fit or are tight (inside the budget with or without the buffer); in season first, then vibe score / 10 + Score + fit x 2, minus 1 point per 300 km from the home town when not flying; the home town itself is left out. When nothing fits, the cheapest places come instead, each with its own total, and the lead still says that none fits.
- Constant: `continent-app/src/lib/ask/rank.js:272` to `:282`
- Test: `continent-app/tests/askAnswer.test.mjs` :: "golden questions: answer facts and the facts-only answer"

### ASK-021 Plan answer shape
- Decides: how many stops a "plan me" answer routes.
- Rule: days default 7; stops = 1 up to 3 days, 2 up to 5, 3 up to 8, 4 up to 12, else 5; stops at least 20 km apart; two or more named places are exactly the stops; with one named place it comes first and the others lie within `NEAR_STOP_KM` = 200 km of it; nights = days - 1 (at least 1).
- Constant: `continent-app/src/lib/ask/rank.js:353` to `:367`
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
- Rule: a KV counter `n:<UTC date>` (kept 2 days); the worst case (input tokens at 1 token per 3.5 characters plus 380 output tokens, priced on the first model) is booked before the call and settled to the real cost after. With the flag `ask-share` off (as it stands) one ceiling holds for everybody, 9000 (`429 cap`), and no account is sent or asked. On: three ceilings on the same count: guests 7200 (`429 guests`), a free account 9000 (`429 cap`), a Pass 9900. The app sends an account only after a guest refusal, and Supabase says which plan it is; anything unclear reads as a guest.
- Constant: `CEILINGS` in `continent-app/functions/_lib/askLimits.js:23`; `CAP` in `continent-app/functions/api/ask/answer.js:60`; booking `answer.js:152`
- Test: `continent-app/tests/askGenerate.test.mjs` :: "answers, caches, settles the count, and stops at the cap"
- Test: `continent-app/tests/askGenerate.test.mjs` :: "every golden question's pack fits about 400 free answers a day"
- Test: `continent-app/tests/askLimits.test.mjs`

### ASK-027 No counter, no model
- Decides: that a missing binding can never run up a bill.
- Rule: without the `AI` binding `503 off`; without the `ASK` KV binding `503 nocap` (the client reads it as off).
- Constant: `continent-app/functions/api/ask/answer.js:88` to `:89`
- Test: `continent-app/tests/askGenerate.test.mjs` :: "no counter, no model: the Function refuses without the ASK binding"

### ASK-028 Body size, request rates and one visitor's day
- Decides: when a busy or abusive caller is turned away.
- Rule: an answer body over 8192 bytes is `413 size`; 8 new answers and 60 requests a minute per IP, and 60 searches a minute per IP, counted per isolate and by the `RATE_LIMIT` binding when the account has one (a failing binding never blocks). Only with the flag `ask-share` on: 20 written answers a day per visitor (`429 visitor`): an account when one was sent, else the network (an IPv6 /64), kept in KV only as a keyed daily hash. An account counts apart from its address, so a signed-in traveller has at most 40. A cached answer is free: it passes only the 60 a minute.
- Constant: `VISITOR_CAP` in `continent-app/functions/_lib/askLimits.js:21`; `RATE` = 8, `FLOOD` = 60 and `MAX_BODY` = 8192 in `continent-app/functions/api/ask/answer.js:62` to `:65`; limiter `max: 60` in `continent-app/functions/api/ask.js:35`
- Test: `continent-app/tests/functionGuards.test.mjs` :: "the answer route refuses an oversized body with no content-length, and a missing binding first"
- Test: `continent-app/tests/functionGuards.test.mjs` :: "the limiter counts per key inside its window and lets the window pass"
- Test: `continent-app/tests/askLimits.test.mjs`

### ASK-029 Written answers are cached a week
- Decides: that the same question with the same notes is answered once.
- Rule: key `a:g<GUARD_VERSION>:` + SHA-256 of [prompt version, language, question, notes]; the question counts without its capitals, double spaces and end marks, so "Where is it warm?" and "where is it warm" share one answer, and never by meaning; kept 7 days; only what the output guard let out is stored, and nothing when it withdrew the answer or the model stopped at its token limit. A cached answer passes the guard again.
- Constant: `CACHE_TTL` in `continent-app/functions/api/ask/answer.js:61` = 7 x 24 x 3600; `packKey` in `continent-app/src/lib/ask/context.js:283`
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
- Rule: withdrawn when no sentence passes or more than 30 percent fail (sentences dropped by ASK-033 count too). With the flag `ask-stream` on (default old), what was shown stays: after the first failure the rest waits, and shows at the end only when at most 30 percent of that waiting part failed.
- Constant: `WITHDRAW` in `continent-app/src/lib/ask/verify.js:33` = 0.3; `createRelease` in `continent-app/src/lib/ask/release.js:29`
- Test: `continent-app/tests/askRelease.test.mjs` :: "10,000 streams: what was shown stays, in order, and only checked sentences show"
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

## Rules with no test

ASK-001, ASK-008, ASK-012, ASK-014, ASK-016, ASK-019, ASK-035, ASK-039, ASK-040

## HANDBOOK disagreements

| HANDBOOK says | Code does | Where |
|---|---|---|
| Responses of `/api/ask` are "edge cached for 1 hour (`HOLD` = 3600)" | Sends `cache-control: public, max-age=3600`, a browser and shared cache header; no edge cache API is used | `continent-app/functions/api/ask.js:28`, `:122` |
| Rate: 8 answers a minute per IP, per isolate (best effort) | Also asks the `RATE_LIMIT` binding first when the account has one; `/api/ask` search has its own 60 a minute limit the HANDBOOK does not name | `continent-app/functions/api/ask/answer.js:56`, `continent-app/functions/_lib/guard.js:68`, `continent-app/functions/api/ask.js:35` |
| On-device runs "WebLLM 0.2.85" | The package is 0.2.85 but the model libraries are pinned at `v0_2_84/base` | `continent-app/src/lib/ask/onDevice.js:51`, `continent-app/package.json:33` |
