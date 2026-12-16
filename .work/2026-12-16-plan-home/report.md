# Plan round 1 (K1)

Status: merged into main (fast-forward to `d090141d6c`) and shipped live on 2026-12-16 at the owner's word ("ja") with `node scripts/ship.mjs --live` (build, css, data, preview, main, prune; production deploy `be3ad785.carta-app.pages.dev`; the prune found nothing to delete at the top level). Not yet seen on the owner's iPhone.

## What the owner asked
Notes 71 to 76 in `.claude/skills/carta-design/references/reels.md` (2026-12-16, voice notes in Dutch with screenshots). The owner approved comp v5 with "B en optie 1 en flow wijzigingen mogen mee". The asks:
- **Structure:** Plan home must guide. People have to know which tap gets them what.
- **Custom Trips:**
  - no subline and no black button;
  - real motion on a swipe;
  - big, sharp photos.
- **Your trips:** the switch as in Vrienden and Reizen, without counts.
- **Empty states:** a trip without a photo, a draft and every empty tab get a designed empty state.
- **White surfaces:** no white search fields, sheets or bars, starting with "Waar vertrek je?".
- **Stijl and Vertrek:** unique and clear. Stijl should be "iets als zo pop-up".
- **Snel starten:** without the generated look.
- **The photo:** it runs as high as it can.
- **The logic:** every door lands cleanly in one Plan flow ("niet 1000 verschillende flows").
- **Zeg het in een zin:** joins that flow and loses "Nog geen idee waar".
- **Simplify:** "duidelijk is key".

## How it was built
**Picture first: comps v1 to v5.**
- Artifact: "Viantra, Plan ronde 1, ontwerp".
- Sources: `comp/gen3.py`, `gen4.py` and `gen5.py` in the run folder (not committed).
- References:
  - read on Instagram in the owner's Chrome (their Saved, plus searches) and recorded in reels.md notes 71, 73 and 75;
  - a direction picture from Gemini (only its order was used).

**The flow map.** An Explore pass mapped how every door enters the flow; it is in the run folder (`flow-map.md`).

**Four lanes in one worktree,** each with a progress file in this folder:
- **T, the top:**
  - the ticket (`home/Ticket.jsx`);
  - the style fan;
  - Snel starten option B;
  - the strip in the photo's tone;
  - the integration of the page.
- **R, Your trips (`trips/`):**
  - the switch without counts;
  - the day bar;
  - the draft card;
  - the postcard cover;
  - three empty states.
- **K, the Custom Trips deck:** `KindFlow.jsx`.
- **F, the flow:**
  - Zeg het as the Tell step with the ticket on top;
  - one entrance, `startDoor.js`;
  - one departure editor, `StartStep.jsx`;
  - the dead code removed.

**Integration:**
- **The photo:** it melts into the sand before the question, so the ink stands on calm ground on a busy photo.
- **The strip:** My trips and Friends no longer put stone back over Plan's photo when they close (`restingThemeColor`).
- **The style fan:** the traveller count sits on one line.
- **The Tell step, made simpler:**
  - no helper line;
  - the understood answers are solid pills;
  - the open questions sit behind "Meer vertellen".
- **The departure sheet:** no focus ring on its title when it opens.
- **Checks:** the check scripts were brought up to date (`verify_plan_home`, `verify_plan_rethink`, `plan_phone_timing_G12`, `verify_axe`).

## Every function kept
Each of these still works:
- **Departure:** now Van on the ticket.
- **Travel style:**
  - the Stijl row and its fan;
  - with no style, the row opens the Studio.
- **The doors into the flow:**
  - Plan met Viantra;
  - typing a sentence (now the Tell step);
  - Verras me;
  - Met vrienden (the group sheet, or Friends);
  - Uit bewaard with "N goedkoper";
  - Zoals {trip}.
- **Your trips:**
  - the three tabs;
  - the next trip with its countdown and More;
  - delete with its confirm;
  - clear empty drafts with its confirm (now in a draft's More).
- **Custom Trips:**
  - focus, swipe and keys;
  - open a kind, and Alles.
- **The rest of the page:**
  - the photo credits;
  - the staged arrival;
  - the haptics.

**Moved:**
- The Style tab and the typed line left the page.
- The TypeSheet's month and budget chips went, because the flow asks When and Budget itself.
- The Tell step's open-question chips moved behind "Meer vertellen".

**Added:** "Een eerdere reis toevoegen" is now always reachable from Past. Before, it showed only while a trip was under way.

## Changed files
Paths are under `continent-app/` unless they start with `docs/`, `.claude/` or `ROADMAP`.

**New:**
- `src/planner/flow/home/`:
  - `Ticket.jsx`
  - `StyleFan.jsx`
  - `QuickTiles.jsx`
  - `fitText.js`
  - `fanPlace.js`
  - `homePeople.js`
  - `photoTone.js`
- `src/planner/flow/trips/`:
  - `TripsSection.jsx`
  - `DraftCard.jsx`
  - `TripMore.jsx`
  - `Postcard.jsx`
  - `EmptyTab.jsx`
  - `tripsModel.js`
  - `tripText.js`
  - `door.js`
- `src/planner/flow/TellTicket.jsx`, `tellTicket.js`, `placeRecs.js`
- `src/lib/plan/startDoor.js`
- `src/lib/photoTop.js`
- `src/styles/96-plan-r1-{top,trips,deck,flow}.css`
- Tests:
  - `tests/photoTone.test.mjs`
  - `photoTopRest.test.mjs`
  - `planStartDoor.test.mjs`
  - `planTell.test.mjs`
  - `planTicket.test.mjs`
  - `planTrips.test.mjs`

**Changed:**
- `src/planner/flow/`:
  - `PlanHome.jsx`
  - `PlaceTop.jsx`
  - `PlanFlow.jsx`
  - `QuestionScreen.jsx`
  - `setupScreens.jsx`
  - `flowGraph.js`
  - `KindFlow.jsx`
  - `kindFlowModel.js`
- `src/browse/settings/StartStep.jsx`, `startModel.js`
- `src/lib/plan/parseTrip.js` (a comment only)
- `src/together/circle/photoTop.js` (re-exports the shared hook)
- `src/together/TogetherPage.jsx`
- `src/auth/SavedTripsPanel.jsx`
- `src/styles/planners/90-plan-home.css`
- the six `src/i18n/*.js`
- Tests:
  - `tests/flowMemory.test.mjs`
  - `kindFlow`
  - `pageFace`
  - `parseTrip`
  - `planDoorGroup`
  - `planFlowFresh`
  - `planFlowShort`
  - `planHomeParts`
  - `planPrefill`
- Scripts:
  - `scripts/verify_plan_home.mjs`
  - `verify_plan_rethink.mjs`
  - `verify_axe.mjs`
  - `perf/plan_phone_timing_G12.mjs`
- Docs and notes:
  - `docs/HANDBOOK.md` ("Plan home and the plan flow", the round 1 paragraph)
  - `ROADMAP.md` (K1)
  - `.claude/skills/carta-design/references/reels.md` (notes 71 to 76)

**Deleted:**
- `src/planner/flow/`:
  - `QuickStarts.jsx`
  - `TypeSheet.jsx`
  - `typeSheetModel.js`
  - `prefill.js`
- `tests/typeSheet.test.mjs`

## Checks
- **npm test (full, before the commit):** 3131 tests, 9 failing.
  - **Failing on main as well (7):**
    - country covers;
    - set.json;
    - the season strip (2);
    - the taxonomy adapter;
    - the worktree path case;
    - the real boot index's first-paint size (the data in `public/`).
  - **Gone after the commit (2):** the two promptRegistry tests failed only because git still tracked the deleted files.
- **Lint:**
  - eslint: 0 errors, the same 34 warnings as main;
  - design-lint: 0 new;
  - token-contrast: 0 under the floor.
- **Docs and build:**
  - `check_entry_points` and `drift` are clean;
  - the fast build is OK.
- **verify_plan_home** (rewritten), all cells passing:

  | Width | Dev | Fast build |
  |---|---|---|
  | 360 | 118/118 | 119/119 |
  | 390 | 118/118 | 119/119 |
  | 820 | 112/112 | 113/113 |
  | 1440 | 124/124 | 125/125 |

  On dev the arrival check is skipped, because StrictMode runs the arrival twice there.
- **verify_axe** (plan-home and the four first questions, at 390 and 1280):
  - 0 violations;
  - every tab stop shows a ring;
  - no stuck focus.
- **verify_plan_rethink:**
  - everything on Plan home passes;
  - 2 cells fail at every width, in the old booked walk on the trip page (it predates the Reizen rounds; this round does not touch it).
- **plan_phone_timing_G12:** it stops at the When question, whose text selector predates checkpoint D1.
- **Each lane:** 360, 390, 820 and 1440 next to the comp; no sideways scroll and no clipped words. The shots are in the run folder and are not committed.

## Differences from the comp
- **Opening a kind on the deck:** a press, not a grow transition, because the kind's page has nothing for the card to grow into.
- **The departure sheet:** a country is ticked only when the start is a whole country. A town start (Brussels) ticks none; the comp ticked België.
- **"Use my location" in the flow:** it now snaps to the nearest Viantra town within 250 km, as the pill always did. The old flow panel kept the exact point.
- **The Tell step:** it keeps its "Reisinstellingen" and "Boeking toevoegen" rows, which are functions the comp left out.

## Open
- **Not seen on a real iPhone:**
  - the strip's tone, in Safari and in the installed app;
  - the haptics.
- **Desktop:**
  - the docked Settings overview still has a white background;
  - the style fan opens in the middle of the screen, not over the ticket.
- **At 820:** the ticket is capped at 600 px while Your trips runs full width.
- **Place names:** they keep their English name until picked ("Brussels", Tell suggests "Lisbon"). This is `lib/search/localNames.js`'s current rule.
- **Old breaks in scripts:**
  - `plan_phone_timing_G12`'s When step;
  - the booked walk in `verify_plan_rethink`.
- **Left in place, unused:**
  - `TripArt.jsx` (no users left on Plan home);
  - `FromCountryPanel` in `FromPicker.jsx`;
  - the keys `pf.type.*`, `pf.tell.skip` and `pf.tell.understood`.

## How to undo
`git revert` the round's commit on `p15-plan-round1`, or do not merge the branch. There is no migration and no data change.
