# Owner procedure: Product and design decisions only you can make (T1072, ROADMAP A3)

Each row asks for a call, a confirmation or an approval. Answer in chat with the row id; the session that picks it up edits PRODUCT.md or carta-design if the answer changes a rule.

Steps are the open register rows with Owner `user` that belong to this system, in register order: the Order column first, then task number. A row's own wording says what it waits on ("after", "before"); that is repeated beside the step. Nothing here is new: each step is a row, and the task report named in the row has the detail. When a step is done, delete it here (docs/decisions/0003-open-items-owner-steps-and-roadmap.md).

Rows: 18 (5 numbered, 13 in the tables); 7 added by the house style run on 2026-11-17.

Owner sweep 2026-11-12: every other step was decided, done or found obsolete by the decisions lane; `.work/2026-11-12-owner-decisions/report.md` lists each with its outcome.

## Steps

1. **T220-c**: (Mon 8 March 2027 at the latest, the T228 gate) Buy one Trip Pass (EUR 6.99) on your own card on the live site, then refund it in the Stripe dashboard and check the credit note arrives. Do it after registration and once the supabase lane says live checkout is on. If it is not done by 8 March, the public opening on 9 March runs as a free beta until it is (ROADMAP section 16, Launch runway).
2. **T207-a**: (Tue 27 April 2027, D-7) Read the run reports for T229, T230 and T231 and write go or no-go for the 4 May launch in your own words in `.work/INDEX.md` or tell a session. The dates are set: public opening Tue 9 March 2027, launch Tue 4 May 2027 (`docs/decisions/0009-launch-plan-fast-track.md`).
3. **T300-s**: After the supabase lane has applied migrations 040 and 041, sign in as owner (with your second factor), open Admin, Overview, and check that the pipeline health card and the AI failures card show figures or an honest empty state, not an error. Tell a session what you saw.
4. **T605-c**: In the Claude desktop app open Help, Troubleshooting, Review Pinned Git Origins and confirm the Carta repository's origin. Done when a session worktree can merge main's `.claude/skills/carta-design` without a pinned-origin warning.
5. **T033-d**: Handed to the supabase lane (2026-11-12): in Stripe test mode, check that a German and a Belgian address both show the Belgian rate (amount_tax 121 on 699). Waits on T033-a and T033-b.

## Moved from unsorted.md (owner sweep 2026-11-12)

| ID | Item | Order |
|---|---|---|
| T1131-b | Fill the journalist list: names and public editorial addresses per `docs/marketing/journalist-list.md`, grow it to about 40 rows (UK outlets later) and keep the filled copy out of the repo |  |
| T1135-h | Ask's free Workers AI Neurons cover about 560 answers a day (about 2,800 MAU); past that switch on the Workers paid plan or Ask answers with facts only |  |
| T1168-d | The ask-docs question set was written by its builder; replace with real questions and measure Material's built in search on the same set |  |
| T1172-a | Register the affiliate programmes and set the four partner ids; until then partner links stay plain (owner step) |  |
| T1213-f | Travelpayouts Data API signup and token for the P1 coverage run |  |
| T1213-i | Partner applications at the milestones in docs/data/access-ladder.md |  |

## From the house style run (2026-11-17)

Visual-only run: these were left as calls because they change logic or a rule. Report: `.work/2026-11-13-house-style/report.md`.

| ID | Item | Order |
|---|---|---|
| HS-a | The trip page counts bookings two ways: the head says "0 of 5 booked", Still to book says "0 of 7" (`TripSummary.jsx` vs `BookPasses.jsx`). Pick one count | |
| HS-b | The trip total prints cents (EUR 2,293.39) while lists show whole euros: keep cents on the total, or round it like the lists | |
| HS-c | Phone rail cards: two across (T968) or one large card at 76 % width (DESIGN.md now); say which | |
| HS-d | Mountain pages: add the relief drawn from the real peaks (needs a DESIGN.md rule for a page whose own peak is the subject) | |
| HS-e | At the next deploy: rewrite the CSP style hashes (`node continent-app/scripts/csp-hashes.mjs --write`), keeping the old prerender hash until R2's prerendered pages are re-uploaded | at the next deploy |
| HS-f | The new name: the wordmark slot holds "Carta" until you choose the name; the identity is name-free | |
| HS-g | Real-phone check of the haptic tick ("Vibrate on tap" in Settings) on an Android phone and an iPhone | before launch |

## 2026-11-19 defaults

The fix programs run without stops (`.work/2026-11-19-fix-programs/plan.md` section 3). Each line is a default a program applied; overrule any line and the program changes course.

| Program | Default applied | How to reverse |
|---|---|---|
| logic | A baby takes a car seat: baby under 2, child 2 to 11, teen 12 to 17; a family with teens stays a family; a couple fits two adults only (default 2, wave 0b `kindFits`) | change `kindFits` in `travelStyles.js` |
| logic | One party model (wave 3, E2, `lib/party.js`): a baby under 2 takes a car seat on every screen; a car holds five (`party.car`, proposed 2026-12-26, you confirm it with E2), so 4 adults and a baby are one car on Explore, Places, the planner and the day card; a child is 2 to 11; a teen 12 to 17 is priced as an adult and keeps a family a family; the day budget divides by adults and children; one baby cap (`party.limits`); a car's footprint is shared over every car (default 2) | set `E2` back to `old` in `continent-app/config/flags.json` |
| logic | Flag flip (wave 3, E2): `E2` ships as `old`. Flip to `shadow`, check `node scripts/eval/shadow-diff.mjs E2 --out <folder>`, then to `new` with a deploy; flipping back is the undo. The Style Studio party step then shows a teens control (`browse/styles/StyleSteps.jsx`), which needs a yes on its look | one line in `config/flags.json` |
| logic | One stay ladder (wave 3, E3, `lib/price/ladder.js`): a missing bed tier falls dorm, private room, 2-star, 3-star, the entire place only last and labelled; a dear request falls 5-star, 4-star, 3-star; a group in entire places books places for two with cleaning charged per place; children share the parents' room, up to 2 a room, and take a dorm bed each (defaults 3 and 4) | set `E3` back to `old` in `continent-app/config/flags.json` |
| logic | Flag flip (wave 3, E3): `E3` ships as `old`. Flip to `shadow`, check `node scripts/eval/shadow-diff.mjs E3 --out <folder>`, then to `new` with a deploy; flipping back is the undo. The "Not yet measured" and fallback notes next to a bed figure come with it; the owner wants them in the receipt, not on a card, so that comes first | one line in `config/flags.json` |
| logic | The Explore month stays app-wide and is named on the settings line (default 7) | say so; the month source is `lib/when.js` |
| logic | Budget search counts getting there when the engine prices it, otherwise says "before getting there"; a total that leaves a part out is never "fits" or "under budget" (default 1, wave 1 E1, `lib/price/gaps.js`) | set `E1` back to `old` in `continent-app/config/flags.json` |
| logic | An entitlement that cannot be read fails open for a traveller with a known payment and closed for one who never paid; the server stays the authority (default 13, wave 1 E10, `lib/paywallDecision.js`) | set `E10` back to `old` |
| logic | Over-budget trips sink below fitting ones and keep an "over by" line, never hidden (default 16, wave 1 E1) | `RECOMMEND.budget.sinkPer100` in `config/recommend.json` |
| logic | Flag flip (wave 1): `E1` and `E10` ship as `old`. Flip each to `shadow` first, check `node scripts/eval/shadow-diff.mjs E1 --out <folder>`, then to `new` in `continent-app/config/flags.json` with a deploy; flipping back is the undo. The server side of E10 (checkout, webhook) is not flagged and goes live with its deploy (`docs/owner/stripe.md` step 6) | one line in `config/flags.json` |
| logic | State scope (wave 2, E9 phase A): a reload of the device's own address pulls the account, sign-in holds instead of overwriting, a new trip lifts a hold, the language is pushed only from the picker, hidden filters are retired, the shortlist, home point and taste leave the address bar. The home point is stored at 0.01 degree, about 1 km (default 12; unflagged) | set `E9` back to `old` in `continent-app/config/flags.json` |
| logic | Flag flip (wave 2): `E9` ships as `old`. Flip to `shadow` first, check `node scripts/eval/shadow-diff.mjs E9 --out <folder>`, then to `new` with a deploy; flipping back is the undo. Unflagged and live with the next deploy: the 0.01 degree rounding on read, `carta:things-changed`, the service worker reload wait, `?pm=` | one line in `config/flags.json`; revert the commits for the rest |
| logic | For you is offered only where it can score, and stays behind persona gate 7 for the default sort (default 10, wave 0b `forYouOffered`) | change `forYouOffered` in `taste.js` |
| ai | North-star decision section 13 recommendations taken as approved (owner, 2026-11-17); owner-only steps are in `docs/owner/ai.md` and their gates stay open | say which recommendation to drop |
| ai | Per-user daily AI limit, the same for every tier: 20 plans and 10 grounded a day (wave 1, `ai_models.json` `capacity.user_daily_limit`) | change the two numbers in `ai_models.json`, run `node continent-app/scripts/ai/gen_ai_config.mjs`, deploy the functions; 0 means no limit |
| ai | Spend breaker: Ask guests cut at half the shared daily ceiling (lane 6), free accounts at the ceiling, Pass holders never (`capacity.breaker`) | change `guest_share` or `free_share` in `ai_models.json` and regenerate |
| ai | The `trips` batch job keeps its old Gemini chain until its golden set passes on Flash-Lite (owner step AI-9) | run AI-9; a session then moves it |
| data | 19: all `app_data` work goes to the box master through pipeline code or overrides, never a hand edit; the guard lets the two live bed faults through until 2027-01-31 (`known_states` in `scripts/quality/rules.yaml`), so other data keeps going out | say "hold the data": the two entries go, and no data is published until the box stays run (step 6 in `docs/owner/data-and-pipeline-runs.md`) |
| data | 21 (wave 3, D-8, D-9): the v5 rank stays within one kind (a 9.0 lake and a 9.0 walk are not on one scale), and peak access (lift, road) stays in the score at weight 0.20; documented in HANDBOOK "Outdoor row and grade vocabulary" | to normalise across kinds or drop `access` from `STANDOUT_ON` in `pipeline/mountains/peak_index.py` and re-rate: say so, a session does it and the box re-rates |
| data | 20: the launch gate is the top 300 places by the rule `TOP300_RULE` in `scripts/quality/launch_gate.py` plus the top-band trails (ROADMAP section 4); you confirm the list later | name another list or size: change `TOP300_RULE` and `top_places(n=300)` in `launch_gate.py` and its tests, rerun `python -I scripts/quality/launch_gate.py` |
| data | Hidden gems, fewer and surer (wave 4, E11): the editors' flag no longer reaches past the 40th fame percentile (was 60th) and unmeasured fame is never a gem; 380 to 312 on the shipped data (about 350 after the next `fame` run), and in the held-out half of 90 labels known places called a gem go from 7 to 0; the price is recall, 8 instead of 15 of the 19 really lesser known places are still flagged | raise `HIDDEN_GEM_CURATED_MAX_FAME_PCTL` in `pipeline/rating_layer.py` and run `fame` |
| data | A place under 6.0 keeps no band word (1,396 of 3,855, C-14): the number stands alone | add a sixth band with a lower cutoff to `bands` in `config/rating.json` |
| data | The v4 formula stays in the code as the rollback (C-9) | say "retire v4": a session removes it and its config keys |
| data | Evidence v2 for ratings is built and off (wave 4, E11): no gain on the sourced pairs, about 1,800 places would move 0.3 or more | set `evidence_v2.live` in `config/rating.json` to true and recalibrate in the same run |
| logic | One way there (wave 4, E4): the toll model is the pipeline's per-country method for any start (default 5, `car.toll`, sources and the two options weighed in `.work/2026-11-19-fix-logic-w4/decision.md`); the plane way on Explore, the place page and Places is one price, the fare and the baby's lap fee, without the airport transfer (default 6 as changed by your notes 86 and 87, `lib/price/planeWay.js`) and, since 2026-12-26, without a hire car: which place needs one was read from its category words (2,115 of 3,859), so a car is counted only when the traveller asks for it (the programme lead asked, you confirm it with `E4`); a library car trip opens as the traveller's own car when their way is the car, else as a hire car (default 15, `lib/plan/seed.js`); one cap of 20 hours for a ground way (`way.choice.max_ground_hours`) | change the rule in `config/pricing.json`; undo by leaving `E4` at `old` |
| logic | Flag flip (wave 4, E4): `E4` ships as `old`. Flip to `shadow`, check `node scripts/eval/shadow-diff.mjs E4 --out <folder>` (12 of 12 personas change: the four screens now agree), then to `new` in `continent-app/config/flags.json` with a deploy; flipping back is the undo. Before the flip, settle the two new lines on the price card (`destx.wayChosenMissing`, `destx.wayNeedsFerry`): the look review wants them in the receipt. `E4` needs `E2` at `new` first or in the same deploy: with `E2` at `old`, four adults and a baby to Annecy by car is EUR 285 on Explore, the place page and Places and EUR 571 in the planner (one car against two); with both at `new` it is 571 everywhere. Also needs the flight file v2 step in `docs/owner/flight-file-v2.md` only for B-12 and B-13 (the app reads v1 and v2 either way) | `config/flags.json` |
