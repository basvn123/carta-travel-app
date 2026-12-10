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

## What was built (branch `p15-trip-overview`, four commits)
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

## Checks (last run, phase 4)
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
- Unpaid estimate lines are back in the Kosten list, as comp v2 showed. Checkpoint F's note 2 had asked for paid costs only, so the owner should decide which wins.
- Reisplan keeps the itinerary, and a day opens as its own screen in the layer. The comp drew Reisplan as the day itself.
- The dev server cannot load the OCR worker (an ES module worker meets Tesseract's `importScripts`). Builds are fine, and main behaves the same.

## How to undo
`git revert` the merge, or the four commits from newest to oldest: `993c80148d`, `514aade806`, `db2ff76a69`, `d9de7c1cf1`.
- Notes now store in a new `noteRows` field of the trip extras, kept in the browser's storage. A revert leaves that field unread; nothing else stored changes.
- No schema change, no data migration.
- The R2 upload stays; it is harmless without the app.
