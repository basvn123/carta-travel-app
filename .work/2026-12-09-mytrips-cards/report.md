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

## Undo
`git revert <commit>`. No data or schema change.
