# A trip stays in Reizen (K1, L2 design, 2026-12-10)

## The ask
The owner sent voice notes and twelve screenshots of a live group trip in My trips (Reizen). The hard rule, which they corrected twice: every button on a trip in Reizen stays in Reizen, and opening a saved trip from Plan lands in Reizen too. They also asked for:
- a designed Vandaag row;
- three tiles with no empty slot;
- a cleaner money line with no arrow;
- voice and scan as icons only, each starting in one tap, with "niets gehoord" handled well and no square mic;
- a trip overview without sideways scroll or a second-colour top strip, its tabs the size of the Reizen switch with no counts, and Kosten that works like Tricount and links to the Friends group;
- the added photos shown somewhere.

## Target
Checkpoint F's approved pictures were the target, because the owner said "I did really like the design artifact". Gemini pictures and Instagram frames filled the gaps (reels.md notes 44 to 46 and the reference list under them).

The comp is at https://claude.ai/artifact/8JGZu3uZ2cmBs7812eragE:
- **v1:** checkpoint F restored with the owner's fixes.
- **v2:** after the owner said "Fotos en notities independent" and "geen square, volledig redesignen", Foto's and Notities became separate tabs, and voice came in three directions.

The owner picked voice **A, hold to talk on the card**, and asked to drop the middle dot between a day and its place.

Then three more rounds on the built pages (reels.md notes 47 to 50):
- **comp v3** (run folder `comp3/`): the flight as a boarding pass even when not booked, Kosten simpler, Documenten as a wallet, Notities with a whole-trip pin, the day redrawn.
- **comp v4** (run folder `comp4/`, the approved target): the card's money as a ring with a fourth tile Kosten (option B), Kosten with a trail to the estimate's pennant, the Overzicht as bubbles ("spending: A"), Verrekenen as slide to pay with coins and sound, the planned day with more air and the price apart from the name, the empty day with ideas and photos.

## What was built (branch `p15-trip-overview`)
1. `d9de7c1cf1`, **the Reizen layer:**
   - Every way into a trip from My trips, Vrienden or a saved trip in Plan opens the trip page and the day with the dock on Reizen. Back returns to the list at the same scroll spot. The layer is kept in the history entry (`src/shell/tripsLayer.js`).
   - The trip page has one slim head and the switch Reisplan · Kosten · Notities · Foto's, sized like the My trips switch, with no counts.
   - The top strip is the page's sand.
   - No sideways scroll: a stop row's More ran 14 px out of its row.
2. `db2ff76a69`, **Kosten, Tricount-like:**
   - Paid so far against the estimate as one bar, then one line saying who owes whom with Verrekenen.
   - Kosten | Saldo's, with every cost and who paid it. Saldo's has a "<group>, alle reizen" line that opens the group in Vrienden.
   - The overlapping day rail and the segmented food bar are gone; the spend per day and the estimate are one tap away.
   - Kosten toevoegen opens the add sheet on every tap; a one-shot module variable read only on a plan change was the cause.
   - After a save, the new line is lit on top with "€ X bewaard" and Undo.
3. `514aade806`, **one add row with voice A and scan:**
   - "+ Kosten toevoegen", then a round mic and a round camera, with no words. It appears on the live card and on Kosten.
   - Hold the mic to talk: recognition starts inside the pointerdown, which iOS requires. A live wave shows under the thumb and the words and chips above it. Release to see the cost with Wijzig and Bewaar; slide left to cancel.
   - Errors get their own messages: niets gehoord, mic blocked (and how to allow it), or no support (the mic hides).
   - Scan opens the camera inside the tap, then a confirm sheet with the total and the place.
4. `993c80148d`, **the card, Notities and Foto's:**
   - The card has a Vandaag row ("Plan je dag"), one money line with a slim bar and the owe pill (no ring, no arrow), and always three tiles (Morgen, Foto's, Groep or Notities).
   - Notities shows words only, per day, with who and when.
   - Foto's shows a gapless wall per day ("Dag 4", "donderdag in Lisbon"), the first photo big, and a full viewer.
   - Photos show for live and upcoming trips too.
   - A phone that refuses to store a photo now says so.
   - A live trip's first photo no longer wipes the trip's crew.
   - Your Europe's map no longer runs 12 px past a 390 screen; main had this bug too.

5. **Phase 5, comp v4** (the commits after `af48d35a87`, the reels notes):
   - **5a, Kosten:** Tot nu betaald with a trail to a pennant that says the estimate ("geschat" and the figure, tied to the paid line); a small Kosten | Saldo's switch; paid costs only, by day, a new one on top and lit; the Overzicht draws categories as bubbles, no bar chart; Saldo's keep the drawn axis; Verrekenen is slide to pay (coins, a chord, a buzz, Undo, a stamp when everyone is at zero).
   - **One estimate:** the card said € 2.281 and Kosten € 1.702 for the same trip. Both now read € 2.681 from one source (`useTripQuote`): four people, beds € 1.209,60, daily costs € 1.071,84 and the flight home 4 × € 100.
   - **5b, Reisplan and the day:** an unbooked way is an empty boarding pass with Vlucht toevoegen; an empty town is one Stop toevoegen row; Stad toevoegen moved into More; a day pill opens that day; the empty day is a drawing with three ideas (photos where the catalogue has one); the planned day has tint chips, the name on its own line and the prices in one column.
   - **5c, card, Notities, Documenten:** the money as a ring beside paid and "van € X geschat", a fourth tile Kosten; whole-trip notes pinned on top; Documenten as a wallet of passes.
   - **Price rule:** no "~" before a price anywhere; the word "geschat" marks an estimate.

## Checks (last run, phase 5)
- `npm test`: 2943 tests, 2937 pass, 6 fail, the same known six as main.
- `npm run lint`: 0 errors, 33 warnings, the same as main. The fast build passes. Docs checks: OK, 0 drift.
- `verify_plan_trips` at 390, 820 and 1440 (en): 0 failed. `verify_costs` at 390 and 1440 (nl): 103 and 106 ok, 0 failed.
- `verify_mytrips --variants spend --widths 390,1440`: 0 fail. `verify_addrow`: 15 cells, 1 fail, the known dev-server OCR worker error.
- Slide to pay in Playwright at 390 and 1440: 17 of 17.

## Checks (phase 4)
- `npm test`: 2945 tests, 2926 pass, 6 fail. The 6 are the known list: seasons, worktree, placeLinking, taxonomyEval, countryCovers, seasonStrip.
- `npm run lint`: 0 errors, 33 warnings, the same as main. The fast build passes.
- `verify_mytrips --variants spend,1 --widths 390,1440`: 0 fail. It now fails if a tap on a trip shows Plan or the page scrolls sideways.
- `verify_costs` at 390: 103 ok. `verify_spend` at 390: 20 cells, 0 fail on the fast build. `verify_addrow`: 16 cells, 0 fail. `verify_past_trip`: PASS.
- Overflow sweep of the trip page, the day, the card, Foto's, the viewer and Notities at 360, 390, 820, 1180 and 1440: 0 fail. The reduced-motion run also gave 0 fail.
- Docs checks: OK, 0 drift.

## Owner step done in this run
G15: the receipt reader's English model (`eng.traineddata.gz`, 2.95 MB, MIT, from `@tesseract.js-data/eng@1.0.0`) was uploaded with the owner's yes to R2 at `ocr/4.0.0_best_int/eng.traineddata.gz`, with a one-year immutable cache and CORS open to the site. rclone needs `--s3-no-check-bucket` for this key. A 404 from a test request just before the upload may sit in Cloudflare's edge cache for up to 4 hours after 21:30 on 2026-12-10.

## Open
- Not tried on a real iPhone: hold to talk, the viewer's swipe and the share sheet.
- The group line in Saldo's has no amount. No ledger counts a group's spending across its trips; the follow-up is under K1 in ROADMAP.
- Kosten lists paid costs only; the unpaid parts of the estimate are under the Overzicht's "De schatting".
- The planner's flight picks are not saved per trip, so a trip page with a pinned flight can still show a different estimate from the card.
- With no flight found, the empty boarding pass shows the search state, not a made-up price (the comp drew "geschat ~€ 310").
- Documenten guesses that a file is a flight pass from its file name.
- Reisplan keeps the itinerary, and a day opens as its own screen in the layer; a day pill on Reisplan now opens that day.
- The dev server cannot load the OCR worker (an ES module worker meets Tesseract's `importScripts`). Builds are fine, and main behaves the same.

## How to undo
`git revert -m 1` the merge of `p15-trip-overview` into main, or revert the branch's commits from newest to oldest (phase 5, then `993c80148d`, `514aade806`, `db2ff76a69`, `d9de7c1cf1`).
- Notes now store in a new `noteRows` field of the trip extras, kept in the browser's storage (phase 5 adds a whole-trip day to it). A revert leaves that field unread; nothing else stored changes.
- No schema change, no data migration.
- The R2 upload stays; it is harmless without the app.
