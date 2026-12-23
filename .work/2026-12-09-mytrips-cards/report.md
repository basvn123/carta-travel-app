# My trips list cards and the countries passport (K1, L2 design, 2026-12-09)

## What the owner asked
Round 6 notes on the built cards (clearer hierarchy, better bed and food icons, notes never pushed by faces, a quieter label on the photo, the heart on the photo, a walk with its area and country, a professional Breakdown), then a full L2 pass on the text on and beside the photo for every card kind and state, and a redesign of the countries sheet ("no white background", "a wow feeling").

## What was approved
- Cards: direction A (`direction-a.html`) with the photo as big as on the round 5c comp.
- Countries sheet: Passport (`countries.html` A) without the land strip.
- On the built passport: smaller gaps between sections and a nicer count header (reels.md note 26).

## What changed
- `src/auth/mytrips/ListCard.jsx`: one card skeleton for every kind: a notch figure cut into the photo, the heart or the tick as a dark glass disc on the photo, line icons (bed, food, clock, climb, peak, moon, lake, people), segments for grades, a fixed notes slot.
- `SavedTab.jsx`, `SharedList.jsx`: walks show their NUTS-2 area and country (`useAreaName.js`, `useFavoriteItems.js` adds `area`).
- `EuropeParts.jsx`: past-trip card with the spend in the notch, grade in ten segments, nights and price a night, the move against the estimate, Add the cost or a quiet Breakdown.
- `BadgesSheet.jsx`: no "Visit ..." line when the stamps name the countries.
- `MyTripsTabs.jsx` `VisitedCountriesSheet`: the passport (count band, land share, six region pages of stamps, the rest of Europe); trip stamps carry the month (`visitedRecord().tripWhen`), hand marks slam down as inked rings.
- `74-mytrips-e.css`, six i18n files, `verify_mytrips.mjs`, `verify_past_trip.mjs` (new selectors).

## Checks
- Screenshots at 390, 820, 1180 and 1440 in `shots6/` and `shots7/` (not committed).
- `verify_past_trip`: PASS. `verify_mytrips --variants next,empty`: 0 fails. `--variants years,lots` at 360, 390, 1180, 1440: 0 fails.
- Open: at 820 the Europe "years" check times out clicking Badges inside the full flow ("the past cards list intercepts pointer events"); a direct probe at 820 x 900 clicks it fine. Not resolved.
- `npm test`: 2,901 of 2,920 pass; 15 fail, a different set from run to run (slow DOM tests timing out), and css-routes fails on 72-atlas and 73-mytrips-ink, untouched here.
- design-lint 0 new, eslint clean, docs drift and entry points OK.

## Rounds 7 to 9 (same day, branch `p15-mytrips-round8`)
- Asked: one photo size, the whole photo, no notch; a name never split inside a word; the column never taller than the photo; the grade as a ring in the corner; the gap to the estimate beside the cost a night; the year card row removed; compact spacing on every tab; no border on the today panels; the moon level with its text; then "a clean distinction between each part" for the past trip column.
- Approved: round 7 and 8 version A (`publish/round8.html`); round 9 C, the facts block (`publish/round9.html`), with "pro Person" tight under the figure and Kosten toevoegen close under the block (reels.md notes 29 and 30).
- Changed: `ListCard.jsx` (one photo size, the figure's row holds only figure and controls, names keep whole words, flags before the month), `EuropeParts.jsx` (`GradeRing`, faces on the photo, the facts block markup), `YourEurope.jsx` (Add beside the title, year card row gone), `SavedTripsPanel.jsx` (crew faces; year card props dropped), `74-mytrips-e.css`, six i18n files (`mt.pastAdd`, `mt.pcCostPP`, `mt.pcNightL`, `mt.vsUnderL`, `mt.vsOverL`), `verify_mytrips.mjs` (one photo width, no column taller than its photo, no year card), `verify_past_trip.mjs` (grade ring selectors).
- Kept in code, unreached: `YearStudio`, `exportYearCard`, `YearCardRow` (the owner may bring the year card back).
- Follow-up (ROADMAP K1): a past trip as a shared log that friends add to needs a backend.
- Checks: past cards measured at 360, 390, 820 and 1440 in nl, de and fr: every column equals its photo's height. `verify_past_trip`: PASS. `verify_mytrips --variants lots,years,firstpast --widths 360,390,820,1440`: 36 cells 0 fail (one photo width, no column taller than its photo, no year card); still open, the same as before: the 820 Europe "years" Badges click times out. `npm test`: one failure in the visible part of the output, `worktree.test.mjs`, which compares the short temp path `GEBRUI~1` with the long one (environment, untouched here); the run's totals were cut off. Fast build and the css-routes gate green, design-lint 0 new, eslint 0 errors, docs drift and entry points OK.

## Round 10 (same day, on main)
- Asked (reels.md note 31): variant C on the saved cards too; the notes count bigger and beside its icon, then "redesign its UI, way nicer, the same space" (the owner picked the tinted chip with the count); the flag and country on the Hallstatt photo cut off, "clean up the code so this doesn't happen anymore"; Kosten toevoegen as wide as the facts block with a little more space; the heart removes the place (unchanged: it removes with Undo, as built; asked the owner).
- Changed: `ListCard.jsx` (`mid` is the facts block for every card, `PriceRank part`, `useFitOnPhoto` measures the words on the photo and steps them down, never under 12 px; the notes chip with a speech bubble), `SavedTab.jsx` and `SharedList.jsx` (rank, track and split in the block), `EuropeParts.jsx` (Add the cost full width), `74-mytrips-e.css` (block, chip, `--fit`, the grade ring's plus no longer stretched), `verify_mytrips.mjs` (fails on any word or flag outside its photo).
- Checks: `verify_mytrips --variants lots,years,firstpast --widths 360,390,820,1440`: 36 cells 0 fail; still the old 820 Badges timeout. `verify_past_trip`: PASS. `npm test`: 2,906 of 2,920 pass, 10 fail outside My trips (ask, boot index, cost card DOM, season strip, country covers, set.json, adapter, worktree short path); `hs-explore-parts`, the test that imports the card files, passes. design-lint 0 new, eslint 0 errors, fast build and css-routes green.

## Round 11 (same day)
- Asked (reels.md note 32): the flag on the photo cut off on the owner's iPhone (the French flag without its blue); the price move since saving inside the facts block.
- Found: cropping the owner's screenshots, Safari drew the flag about 2 px up and left inside its box: the left and top edges cut, a white band right and below. It was there at 16:49 too, before round 10. The SVG itself carried the radius, the ring and a fractional size (18.9 by 12.6).
- Changed: `ListCard.jsx` wraps each flag in `.mte-lc-flag`, a 21 by 14 frame that rounds, clips and rings; the SVG fills it. `SavedTab.jsx` moves the price move into `mid`.
- Checks: verify_mytrips 36 cells 0 fail (the old 820 Badges timeout stays), verify_past_trip PASS, hs-explore-parts 12 of 12, design-lint 0 new. Safari itself was not run here (no WebKit installed); the owner's phone is the check.

## Round 12 (same day)
- Asked: every fact inside the block "irrespective for which filter I choose". The owner's second picture (18:20) was taken before round 11 went live (18:43), so the move line still stood above the block there.
- Checked: the Bewaard cards rendered under every price filter (a day for one, a day for the group of 3, the trip for 3, the trip a person), with a saved price on every place, and the owner's own case (one saved place, no rank, a note). Every fact is a child of the block; nothing stands between the unit and the block. The live site serves the round 11 build.
- Changed: `74-mytrips-e.css`: in the block the move line's arrow sits in a 20 px slot with a 6 px gap, the bed and food icons' slot, so "€ 31" starts where "€ 25" does. A long move wraps under its own text; the column stays within the photo at 360 and 390 (12 and 19 px to spare with rank, track, move and split).
- Checks: verify_mytrips 36 cells 0 fail (the old 820 Badges timeout stays), design-lint 0 new.

## Round 13 (same day)
- Asked (reels.md note 34): on the Lisbon card the notes chip overlapped "per dag, per persoon"; a little more space under the price.
- Found: at 390 the unit's words started 5 px above the chip's bottom edge on every card whose unit ran under the chip (5 of 42 in the lots fixture; any "per dag, per persoon" card with a note).
- Changed: `74-mytrips-e.css`: the unit's pull under the figure from -12 to -6 px; the notes chip and the menu 3 px higher (their margins, the 44 px targets kept). Now 2 px clear at 360 and 4 px at 390. `verify_mytrips.mjs`: `__mteUnitHits` fails a saved card whose unit words touch the chip or the menu.
- Checks: verify_mytrips 36 cells 0 fail with the new check (the old 820 Badges timeout stays), design-lint 0 new.

## Undo
`git revert <commit>`. No data or schema change.
