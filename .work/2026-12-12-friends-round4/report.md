# Friends round 4 (K1), 2026-12-12

Branch `p15-friends-round4`, worktree `wt/friends-round4`. Built at the owner's word ("je mag bouwen", note 64; "Build everything, then merge push and deploy", after comp v9). Migration 086 applied live at the owner's word ("Yes", 2026-12-12). Merged into main (`aa9a237e52`), pushed, and shipped live on 2026-12-13 with `node scripts/ship.mjs --live` (build, css, data, preview, main, prune, all done). Before the ship, css-routes flagged one admin rule (`.adminpage-table .num`) that round 4's sheets made overridable; it is held in `admin-held.css` (`943853ea4d`).

## What the owner asked

- **Note 62 (comp v7):** a group's page and its whole "Plan een reis" flow:
  - the photo to the top edge, and a designed cover for a group without one;
  - Kosten toevoegen on the page;
  - five picture tiles for the steps;
  - step pages: Wie; Wanneer with several date ranges; Waar with a vote clock, swiping and proposing from Bewaard; Reis as in Reizen; Klaar with a gate and a sheet naming who must still vote;
  - notes per step;
  - an empty state for Mensen.
- **Notes 63 and 64 (comp v8):**
  - one travel style used everywhere; a group picks one so everyone sees the same price, and members approve it;
  - a style door in Plan;
  - Reisstijlen as a professional full page;
  - the studio in five screens with an Extra's step (souvenirs, margin) that moves the price honestly;
  - the explanation as swipeable subtext;
  - no split bar;
  - a middle option on two-ended questions.
- **Note 65 (comp v9):**
  - a modern Wanneer best window;
  - the studio's figure as a designed object, with one main button;
  - no helper lines;
  - better cover pictures, generated ("maak met Gemini of zo").
- **Note 66:** no price while choosing in the studio. Notes 62 to 66 are in `.claude/skills/carta-design/references/reels.md`.

## What changed

**The group page and Vrienden** (lane H: `together/circle/CircleHub.jsx`, `PlanTiles.jsx`, `NextDock.jsx`, `HubTrip.jsx`, `nextStep.js`, `hubFacts.js`, `together/ui/PaperHorizon.jsx`, `home/TheirTripsEmpty.jsx`, `GroupCards.jsx`, `VriendenHome.jsx`, `styles/92-friends-r4-hub.css`)
- The photo runs to the top edge.
- A group without a photo wears a drawn paper horizon, on the page and in Groepen.
- Kosten toevoegen sits on the page.
- Plan een reis is five picture tiles with the next move under them.
- Mensen with friends but nothing shared shows suitcases, "Nog geen gedeelde reizen" and Bekijk een voorbeeld.

**The steps** (lane T: `StepPage.jsx`, `StepNotes.jsx`, `StepWho.jsx`, `StepWhen.jsx`, `StepWhere.jsx`, `VoteClock.jsx`, `StepTravel.jsx`, `StepDone.jsx`, `MissingVotesSheet.jsx`, `votesIn.js`, `circleNotes.js`, `CircleView.jsx`, `auth/circlePlans.js`, `styles/93-friends-r4-steps.css`)
- Each step is a page with shared notes.
- Wanneer takes several date ranges per person.
- The best window is two calendar leaves with the faces of who can ("3 van 4 kunnen", comp v9 D).
- Waar is a deck with a vote clock; the owner can close voting.
- Reis is the trip as Reizen shows it.
- Klaar waits for every vote, and a sheet names who still has to vote.

**One travel style for the group** (lane G: `groupPricer.js`, `useGroupPricer.js`, `GroupStylePage.jsx`, `circleTrip.js`, `lib/groupTripStyle.js`, `planner/flow/TripStyleCard.jsx`, `TripSettingsSheet.jsx`, `hooks/useTripPlanner.js`, `auth/circles.js`, `styles/94-friends-r4-style.css`)
- The owner sets the group's style. The land is priced from it for everyone; only Jouw vlucht is each member's own.
- Members press Akkoord.
- Klaar writes the style's choices onto the group's trip, which fixes circle trips being priced for two.
- Plan's trip settings show the style as a locked card, with the same day figure as the group page (a test checks it).

**The travel style studio** (lane S: `browse/styles/*`, `lib/price/extras.js`, `lib/travelStyles.js`, `hooks/useTravelStyles.js`, `lib/price/*`, `tripTotal.js`, `tripCost.js`, `receipt.js`, `planPdf.js`, `styleForAi.js`, `styles/79-style-page.css`, `src/assets/styles/`)
- Reisstijlen is a full page. The cards use five clay still-life covers (comp v9 A).
- The studio has five screens with no price, X | name | Bewaar on top and back + Volgende at the foot.
- A result screen after Smaak shows the figure once, with four part tiles, then Bewaar stijl.
- Extra's adds souvenirs and a margin, which flow into every total, the receipt and the PDF.
- Two-ended questions have a middle ("Beide").
- Fixed: day trips were left out of a trip's cost parts (`PART_OF` in `tripCost.js`).

**The covers**
- Five clay still lifes of travel things: no places, no people.
- Generated in Canva (media ids in `src/assets/styles/README.md`). Its credits ran out before a full-size download, so each was finished at 1248x832 with Gemini 2.5 Flash Image from its Canva preview.
- Stored as 960x640 webp files of 11 to 24 KB.

**Migration 086** (`supabase/migrations/086_circle_plan.sql`, down file, test `supabase/diagnostics/086_circle_plan_test.sql`)
- `circles.vote_ends_at`, `votes_closed_at`, `chosen_proposal_id`, `travel_style` and `travel_style_rev`.
- The `circle_style_ok` and `circle_notes` tables.
- A vote guard once voting is closed.
- The functions `circle_close_votes`, `circle_choose`, `circle_set_style` and `circle_style_ok`.
- Tested on a throwaway PostgreSQL 18 cluster ("T086 all passed"), then applied live on 2026-12-12.

**Docs**
- `docs/HANDBOOK.md`: a round 4 paragraph each under "Travel styles" and "Kringen".
- `ROADMAP.md` K1.
- `docs/owner/supabase-migrations.md` (K1-086-a done).
- reels.md notes 62 to 66.

## Checks

On fast builds with `VITE_E2E_SEAMS=1`, using the mocks `?friendsmock=hubnew|hubvoted|groupstyle`.

- **Screenshots** at 390, 820 and 1440 (and 1180 for the hub), next to comps v7 to v9: `shots/H`, `shots/T`, `shots/G`, `shots/S9`.
  - No sideways scroll, no target under 44 px, no raw keys.
  - No card text crosses the cover art.
  - The result tiles add up to the figure (102 + 53 + 7 + 16 = 178).
- **Fixed after my look:**
  - The next-step dock was sticky over the tile labels; it is now in the flow.
  - The best window's faces overlapped their initials.
  - Plan's style card showed the studio median (€ 93) where the group page showed € 68 for the same trip.
- **`npm test`:** 7 fail, none in this round's files.
  - 6 fail the same way on main: the catalogue photos, set.json, the season strip (2 tests), the eval adapter and the worktree short path.
  - css-routes passes alone.
- **eslint:** 0 errors (34 old warnings).
- **design-lint:** 0 new.
- **token-contrast:** 0 under the floor.
- **The fast build** passes.
- **Not run:** a fresh crew judge. The owner judged comps v7 to v9 themselves, and the build was compared with them board by board.
- **Not run:** `scripts/verify_vrienden.mjs`. It still reads the round 3 markup (follow-up in ROADMAP K1).

## Departures from the comps

- The group style page's mini cards are one column under 600 px: the card face needs the width.
- A step's foot has a round back button. On step 1 it returns to Reisstijlen (asking first when there are unsaved changes), as the old back did.

## Open (ROADMAP K1)

- Finder trips do not add the extras yet (slot row, adapter, finder state).
- `verify_vrienden.mjs` needs a round of its own.
- Propose tiles show English place names.
- Circle trips made before this round keep their 2-person pricing.

## How to undo

- **The app:** `git revert` the merge commit of `p15-friends-round4`, then ship.
- **086 is additive.** To take it out after the app revert has shipped, paste `supabase/migrations/086_circle_plan_down.sql`. That is one-way for the group styles, approvals, notes and vote clocks stored since: they are dropped.
