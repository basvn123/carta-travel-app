# Run report: a smaller My trips head and a quieter Your Europe (K1, L2 design)

Date: 2026-12-10. Branch: `p15-mytrips-head` (on top of `p15-friends-create`). Playbook: crew:design, picture first (decision 0019).

## The ask
The owner found the My trips tab bar (Reizen, Bewaard, Jouw Europa) not top-notch: it should be smaller, more professional and quieter. The top of Your Europe (8 of 43 countries, the region strip, the big map) was too big, and adding an earlier trip should sit behind a button. "Look at how professional apps do it", with Instagram and Gemini allowed.

## How it ran
1. Read the reference accounts on Instagram in the owner's Chrome; Gemini (the Deeper analysis model, after the default one errored) drew two targets: A, an underline switch over a map card, and B, a segmented switch over a summary row.
2. Comp v1 (https://claude.ai/artifact/Umo2s7b5U3kKZvATT9HMi1) showed A, B and C with the real app data, at phone size.
3. Owner: "I like B, but just remove, nog 1: Ierland. go and execute"; later "this is also fine!!!" on A's head (kept B; switching is a CSS change). Notes 42 and 43 in `references/reels.md`.

## What changed
- **Head** (`MtHead.jsx`, `74-mytrips-e.css`): one row. A segmented switch on the sand track (`--mt-seg-track`), the chosen tab a raised cream pill (`--elev-chip`), 14 px words, targets 44 px through `::before`. The tab is now "Europa"/"Europe" (`mt.tabEurope`); the page title keeps "Jouw Europa" (`mte.yourEurope`). Add a booking is a 40 px round icon below 1024 px and keeps its word from 1024 px. A guest's Sign in pill is left out of the row (the face opens Account).
- **Your Europe below 1024 px, once there is a trip** (`EuropeStage.jsx`): one summary row (map thumbnail, "8 van 43 landen", progress bar, chevron), then the year line. The row opens the counter, region strip and map in a sheet (`.fsheet.mte-mapsheet`); marking a country and the year filter work there as before; focus returns to the row. The region goal ("Nog 1: Ierland") is gone from the row, per the owner. Hand marks alone keep the map on the page. From 1024 px the page is as it was.
- **Owner, same day** ("does this still have value?" on the year line, then "optimize the spacing, so there is no gap"): below 1024 px the year line lives only in the map sheet; the row always counts every year, and closing the sheet drops a picked year. The row sits 16 px under the head (was 40).
- **Add a past trip** (`YourEurope.jsx`): below 1024 px it is pinned over the dock like the Friends New ("Eerdere reis", `mte.addPast`); from 1024 px it stays at the head of Past trips.
- i18n in six languages: `mt.tabEurope`, `mte.yourEurope`, `mte.addPast`, `mte.openMap`.
- `scripts/verify_mytrips.mjs`: the head check measures the round plate and that the switch and plate share one row; the Europe checks open the summary row below 1024 px and run inside the sheet; the empty state and the add check expect the pin below 1024 px.

Every function stays: book, switch, face, mark and unmark countries, the list, year filter, add a past trip.

## Tokens
No new tokens. Used: `--mt-seg-track`, `--plan-cream`, `--plan-sand`, `--plan-hair`, `--action`, `--elev-chip`, `--tap`, `--text-body`, `--text-signpost`, `--radius-mt-card`, `--radius-card`, `--bottom-nav-h`.

## Checks
- `npm run lint`: 0 errors. `npm test`: design-lint passes; the 7 known failures (catalogue, countryCovers, placeLinking, seasonStrip, seasons, taxonomyEval, worktree) fail the same on main.
- `verify_mytrips.mjs` on years, empty, firstpast, spend and guest at 360, 390, 820 and 1440.
- Head fit measured in all six languages at 360, 390, 820, 1440: no overflow.
- Screenshots (not committed) in this run folder's `shots/`.

## Undo
`git revert` the commit on main. No data or schema change.
