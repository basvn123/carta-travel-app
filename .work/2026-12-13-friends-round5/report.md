# Friends round 5 (K1)

Status: merged into main (fast-forward to `e0680332dc`) and shipped live on 2026-12-13 with `node scripts/ship.mjs --live` (build, css, data, preview, main, prune; production deploy `01a28be2.carta-app.pages.dev`). Migration 087 applied live the same day at the owner's word ("ja"), checked after (tables, policies, bucket, `verify_live_policies` passed). The owner chose to keep the status bar as it is ("laat zoals nu").

## What the owner asked
Note 67 was a voice note with 16 iPhone screenshots; the owner refined it in notes 68 and 69. Comp v13 was approved on 2026-12-13 with "ga ervoor je mag het bouwen". The asks:
- **Friend page:** "Plan samen een dag" only on a trip you are both on; their trips behind a button; an empty state when nothing is shared.
- **Group page:** no sideways scroll; the photo up to the very top; a clearer Foto icon and Wie/Wanneer; a real Jullie reis empty state; a clearer invite.
- **Chat:** one chat per group instead of notes per step.
- **Waar:** the clock in its place; a worked-out place screen; Stel voor full screen.
- **Besloten:** a way back, and the flood animation.
- **Group style:** visible in the travel style flow.
- **Reisstijlen:** without prices, "per dag, per persoon" and Jouw smaak.
- **Reizen:** without "Hoi Bas"; the trip card opens the whole trip.

## How it was built
Picture first: comps v10 to v13 (`comp/gen13.py`, artifact "Viantra, Vrienden ronde 5, ontwerp"). The references were read on Instagram and are recorded in reels.md note 68.

Six lanes worked in one worktree, each with a progress file in this folder:
- P: the friend page;
- H: the group page and Besloten;
- T: the steps;
- C: the chat and 087;
- S: Reisstijlen;
- R: Reizen.

An integration pass followed:
- the Klaar tile: the faces no longer touch the title; "jou" instead of "Jij"; more than two names becomes a count;
- 24 px between sections on the group page and the steps (they were 40 to 48 px);
- "Data toevoegen" and the owner's pick button are pills.

## Changed files
Paths are under `continent-app/` unless they start with `supabase/`, `docs/` or `.claude/`.

**New:**
- **Friend page:**
  - `src/together/FriendTrips.jsx`
  - `src/together/friendTrips.js`
- **Group page:**
  - `src/together/circle/HubStyle.jsx`
  - `hubGlyphs.jsx`
  - `photoTop.js`
- **Steps:**
  - `src/together/circle/StandPlace.jsx`
  - `FullScreen.jsx`
  - `whenGrid.js`
  - `stepIcons.jsx`
- **Chat:**
  - `src/together/circle/CircleChat.jsx`
  - `circleChat.js`
  - `useCircleChat.js`
  - `chatMock.js`
- **Reisstijlen:**
  - `src/browse/styles/GroupStyleCards.jsx`
  - `src/auth/account/AccountTaste.jsx`
- **Reizen:**
  - `src/auth/mytrips/TripNowCard.jsx`
- **CSS:** `src/styles/95-friends-r5-{people,hub,steps,chat,styles,reizen}.css`
- **Migration 087:**
  - `supabase/migrations/087_circle_chat.sql`
  - `087_circle_chat_down.sql`
  - `supabase/diagnostics/087_circle_chat_test.sql`
- **Tests:**
  - `tests/friendPageTrips.test.mjs`
  - `circleChat.test.mjs`
  - `circleWhenGrid.test.mjs`
  - `stylesR5.test.mjs`
  - `reizenR5.test.mjs`

**Changed:**
- **Friends:**
  - `src/together/FriendView.jsx`, `AskJoin.jsx`, `TogetherPage.jsx`, `friendsMock.js`
  - `ui/NewGroupForm.jsx`
  - `circle/CircleHub.jsx`, `PlanTiles.jsx`, `HubTrip.jsx`, `nextStep.js`, `StepDone.jsx`, `CircleView.jsx`, `StepPage.jsx`, `StepWho.jsx`, `StepWhen.jsx`, `StepWhere.jsx`, `VoteClock.jsx`, `whereView.js`, `votesIn.js`, `circlePlans.js`, `NewCircle.jsx`
- **Reisstijlen and Account:**
  - `src/browse/styles/StyleOverview.jsx`, `StyleCards.jsx`, `StyleStudio.jsx`
  - `src/auth/account/TravelView.jsx`
  - `src/auth/mytrips/TasteChips.jsx`
- **Reizen:** `src/auth/mytrips/MtHead.jsx`, `TodayCard.jsx`
- **Shared:**
  - `src/components/HouseIcons.jsx`
  - `src/lib/urlState.js`
  - `src/styles/71-taste.css`, `79-style-page.css`
  - the six `src/i18n/*.js`
- **Check scripts:** `scripts/verify_vrienden.mjs`, `verify_mytrips.mjs`
- **Tests:** `tests/circleNextStep.test.mjs`, `circleVotesIn.test.mjs`, `circleWhere.test.mjs`, `pageFace.test.mjs`
- **Docs:**
  - `docs/HANDBOOK.md` (Kringen round 5, Reisstijlen round 5, Reizen round 5)
  - `docs/owner/supabase-migrations.md` (087, owner step K1-087-a)
  - `ROADMAP.md` (K1)
  - `.claude/skills/carta-design/references/reels.md` (notes 67 to 69)

**Deleted:** `src/browse/styles/StudioTaste.jsx`. Its chips moved to Account, under Jouw reizen, "Je interesses".

## Checks
- **npm test (full):**
  - 6 failures, all present on main before this round: country covers, set.json, the season strip (2), the taxonomy adapter, and the worktree path case.
  - 2 promptRegistry failures came from the deleted `StudioTaste.jsx` still being tracked. The commit resolves them.
- **Round 5 tests:** 128 of 128 pass (circle, i18n, friend page, styles, Reizen, design tokens).
- **Lint:** eslint 0 errors; design-lint 0 new; token-contrast 0 under the floor.
- **Docs:** `check_entry_points` and `drift` clean.
- **Fast build:** OK.
- **Migration 087:**
  - `T087 all passed` on a throwaway PostgreSQL 18 cluster (lane C), since deleted.
  - Not run against the linked project.
- **Screens at 360 and 390:** no page scrolls sideways on the group page, its fresh state, Wie, Wanneer, Waar, the chat, the friend page, the empty friend page, Besloten, Reisstijlen or Reizen, and there are no page errors.
  - Section gaps measured in the DOM: 24 px on the group page and in Wie.
  - Shots are in `shots/final/` (not committed).
- **Per lane:** 360, 390, 820 and 1440 checked next to the comp (see each progress file). `verify_mytrips` gave 168 cells and 0 failures (lane R).
- **verify_vrienden** (nl and en, 390 and 1440): 140 of 208 cells passed on the first run.
  - Two failures were the check script, now fixed:
    - the group style run still clicked round 4's Stand row; it now opens the full-screen place, and the style card's day figure matches Waar's (4 of 4);
    - "faces wrap onto 2 rows" fired because the mock has one friend more; round 3's grid wraps on purpose, so the check now fails only when the faces would fit on one row.
  - Every other failure is already open from round 4:
    - photo sharpness ("blurry", catalogue files);
    - animations at the Vrienden home's first paint;
    - Add's layout shift of 0.105.

## Differences from the comp
- **The ticket is sand, not cream, and "Nog open" is a solid tint.** Note 69 asks for no near-white cards and no dashed outlines.
- **Contrast fixes:**
  - the third shade of the month grid keeps dark numbers;
  - the near-deadline clock text uses the pressed action colour.
- **Functions kept that the comp left out:**
  - Kosten keeps its full add row (add, voice, receipt);
  - Waar keeps "Zet ze naast elkaar".
- **"Open het reisplan" on Besloten** shows only for a real made trip.
- **Chat:** day lines between days; send uses the house arrow.

## Open
- **Photo under the iPhone status bar.** In the installed app the status bar style is `default`, so iOS starts the page below the bar; the strip now takes the photo's dark top. Putting the photo under the clock needs `black-translucent`, which turns the clock white on every screen. This is the owner's choice. Not verified on a device.
- **Catalogue photos are smaller than drawn** (500 px Kotor and Sevilla on Waar's deck; 1280 px heroes at 820+). This needs the pipeline's images.
- **"Plan samen een dag"** is still offered on Mensen's overlap card (`home/Moments.jsx`); note 67a named the friend page.
- **Small gaps:**
  - "Vrienden sinds" uses the request date;
  - "Lake Como" shows in English in Stel voor;
  - the next-trip ticket still says "Alleen jij".
- **Unused keys:** `mte.tapToday`, `mt.hi` and `mt.bookingShort` are no longer used.
- **Owner step K1-087-a** (apply 087), only on the owner's word.

## How to undo
- **The app:** `git revert` of the round 5 commit(s) on the branch, or simply don't merge it.
- **087:** not applied, so nothing to undo live. If it is applied later, paste `087_circle_chat_down.sql`. It is lossless: the data is kept in `archive`, and pasting 087 again restores it.
