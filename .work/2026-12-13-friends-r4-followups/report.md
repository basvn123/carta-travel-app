# Friends round 4 follow-ups (K1)

Status: shipped live 2026-12-13 at the owner's word ("merge, and deploy"): fast-forwarded into main and deployed with `node scripts/ship.mjs --live` (production https://52c53f61.carta-app.pages.dev).

The owner asked to fix the open items of Friends round 4 ("fix all of this"): the extras in Ontdek's trips, the group-screen check script, English place names when proposing a place, older group trips priced for two, and an undo that deletes data.

## What changed

- **Extras in finder trips.** The style's souvenirs and margin flow into the finder's input and planner state (`planner/finder/finderHooks.js`, `lib/recommend/trips.js`, also in `answerKey`). They show as their own slot, `extras` in `config/slots.json` with `lib/recommend/adapters/extras.js`, which reads the quote's parts and prices nothing itself. A style without extras has no such line.
  - A finder card's total equals the planned trip's `quoteTrip` total to the cent.
  - A swap's delta includes the margin's share (`slots.js` `lift`).
  - The found trip's price card prints the line (`priceCard.js`, `FoundTripPage.jsx`).
  - Six languages: `tf.slot.extras`, `tf.slot.extrasSub`.
- **Place names.** Proposing a place prints the reader's own place name, and search finds a place by either name (`together/circle/StepWhere.jsx` ProposeSheet). A friend's next trip on their page does the same (`together/FriendView.jsx`).
- **Group trips priced for two.**
  - `together/circle/circleTrip.js` `withCircleParty`: a group's trip whose first stop holds no party is read at its group's joined headcount (`auth/tripPlanStorage.js`, both readers).
  - `makeCircleTrip` writes the headcount on every new trip, also without a group style.
  - No live data write: one such trip exists live, and its group has one joined member.
- **Undo without loss.** `086_circle_plan_down.sql` copies the deadline times, closes, tie picks, group styles, approvals and notes into the private schema `archive` before it drops anything. Pasting `086_circle_plan.sql` again restores them and drops the copy (its new restore block, which does nothing without an archive). The live database is unchanged.
- **`scripts/verify_vrienden.mjs` v4** (round 4 markup):
  - Variants for the hub, every step page and the group style.
  - The owner's notes as checks: photo to the edge, the paper horizon, faces on the best window, the Klaar gate, the same euro figure.
- **Findings from the script, fixed:**
  - The hub holds Kosten's place while the ledger loads: layout shift 0.14 to 0.17 becomes under 0.05.
  - Waar waits for its plan read (`circlePlans.js` `settled`): 0.19 becomes under 0.05.
  - The vote clock and the paid-by row are named by what they show (axe).
  - "Eerlijkst" passes contrast.
  - The hub's no-costs receipt no longer animates on a deep link.

## Checks

- **`npm test`:** 3046 tests, 3026 pass, 7 fail.
  - Six also fail on main: countryCovers, placeLinking set.json, seasonStrip x2, taxonomyEval adapter, worktree.
  - The seventh, `bootSplashFlow`, passes alone (timing under load).
  - Finder tests 44 of 44 after the delta fix; new `finderExtras.test.mjs` and `circleTripParty.test.mjs`.
- **Lint:** 0 errors. **design-lint:** 0 new. **token-contrast:** 0 under the floor.
- **086 on a throwaway PostgreSQL 18 cluster** (deleted after): `T086 down keeps the data`, `T086 restore passed`, `T086 all passed`. The down was pasted twice.
- **`verify_vrienden.mjs` at 390 and 1440, nl:** 74 of 104 cells pass. Before the refresh it was 35 of 84.
  - 24 of the 30 failures are photo sharpness only.
  - Round 4's cells (friend, where, hub, trip, done, groupstyle) in nl and de: only photo sharpness fails.

## Open (ROADMAP K1)

- Catalogue photos are smaller than they are drawn: 500 and 960 px files on Waar's deck, Klaar and the hub photo. This is pipeline images, not this round.
- The Vrienden home animates at first paint (many, guest).
- Add's layout shift is 0.105.
- Not run: the six-language sweep, and the 360, 820 and 1180 widths.

## How to undo

`git revert` the commit (or the merge) and ship. No live database change was made.
