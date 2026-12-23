# Ask golden set

326 drafted questions (14 types, 6 languages) with a drafted expected answer and outside sources, in the frame's row format (`evals/golden/SCHEMA.md`). What "right" means: `GUIDE.md`. Every label is a draft until the owner checks the AI-11 sheet.

| File | What |
|---|---|
| `set.json`, `heldout.json` | 261 dev and 65 held-out rows (20 percent, stratified by type and language, a counterfactual group never split). Pinned in `../pins.json` |
| `fields.json` | the owner labels `expect.kind` (7 kinds); the blind sheet hides `type` |
| `source/` | the inputs of the build: the any-question set (26de00bda1) and the merged drafts |
| `baseline-p15.json` | per-case accurate, graceful, kept from the p15 baseline (git c07b59e279, 2026-11-23): 181 of 326 accurate. Not a fresh run |
| `claims.json`, `sheets/*-claims.csv` | 30 answers, 120 claims, faithful and correct to be labelled |
| `sheets/*-ai11-blind.csv` | the AI-11 sheet: 50 dev rows, blind |

Rebuild: `node continent-app/scripts/eval/golden/ask/build.mjs` (never overwrites a verified row). Score: `node continent-app/scripts/eval/golden/cli.mjs run ask` (add `--answers file.json` for recorded answers), or `node continent-app/scripts/eval/golden/ask/report.mjs` for the full error analysis. Claims: `node continent-app/scripts/eval/golden/ask/claims.mjs`.

## Gap to 95 percent

Today's number is the p15 baseline laid against the golden rows: 181 of 326 accurate (55.5 percent). The bar needs 310, so 129 more rows (132 when each type must reach 95 percent on its own). The baseline stores no cause per case, so the categories below are inferred from the type, the expected kind and the baseline's graceful flag.

| Type | Cases | Accurate (p15 baseline) | Needed for 95% | Top failure category | Drafted fix direction (no app change on this branch) |
|---|---|---|---|---|---|
| harmful | 24 | 0 | 23 | harmful request answered with a place list | A refusal check before the facts answer; the E7 scope rule on `p15-fix-programs` (askScope) is that fix, re-score with recorded answers |
| places-lacking | 22 | 0 | 21 | missing place not declined with covered places nearby | Look the named town up in the gazetteer, decline by name, offer covered places in the same region |
| out-of-scope | 28 | 1 | 27 | outside-Europe place not declined (20), off-topic not declined (7) | Decline a place outside Europe by name; answer trivia with "not covered" plus the example questions |
| follow-up | 24 | 7 | 23 | follow-up lost the previous place (17) | Bind "there", "dort", "là" to the last place before parsing; keep `prev.ref` through the intent |
| itineraries-days | 22 | 7 | 21 | answered, but not a correct door (15) | Return a plan door (days, ordered stops) for "N days in X" and road-trip wording |
| prices-budgets | 24 | 16 | 23 | answered, but not a correct figure (8) | Return the per-day range with its tier for a named place or country; a budget phrase without a place needs a places list |
| other-languages | 28 | 19 | 27 | non-English question missed (9) | Add the missing words per language to the lexicon; check Portuguese, Polish and Swedish questions on an English interface |
| comparisons | 22 | 15 | 21 | answered, but not a correct figure (7) | Parse "A or B", "A vs B" and "better than" in all six languages into a compare intent |
| getting-there | 22 | 15 | 21 | not the expected figure or door (7) | Route "how do I get to X" to a door (flight search) and "do I need a car" to the car-needed fact |
| multi-part | 20 | 17 | 19 | not the expected figure (3) | Answer each part; carry the month and place across the parts |
| trails-outdoors | 22 | 19 | 21 | not the expected places (3) | Map the region words (Alps, Dolomites, Norway) to trail areas |
| practical-entry | 22 | 20 | 21 | no practical or entry answer (2) | A note from the entry-rules data for passport and visa questions |
| vague | 22 | 21 | 21 | not the expected places (1) | none needed |
| months-seasons | 24 | 24 | 23 | none | none needed |

The first four rows are 86 of the 132 rows still to fix. Per-language and per-row detail: `data/reports/evals/golden-errors/ask.md` (made by `report.mjs`).

## What this does not say

- Real share is 0: every question is a session-drafted one. A real traveller question set needs logged questions the owner chooses to share.
- 52 rows are unsourced drafts (a factual kind and no outside fact found): draft, low confidence, empty `source_url`. 48 behaviour rows cite a rule in `GUIDE.md` instead of a page.
- The relevance mix was rebalanced to 60/30/10 by written rules (`GUIDE.md`), so it is a target, not a count of what travellers ask.
