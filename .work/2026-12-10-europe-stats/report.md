# Your Europe's statistics: passport stamps (K1, L2 crew:design, 2026-12-10)

**Status:** built on branch `p15-friends-create`, not merged, not live. Waiting for the owner to say deploy.

## What the owner asked
Your Europe showed Nights per year and What your trips cost fully expanded. The owner wanted a summary with a "Bekijk" button, like Badges, with the whole picture on its own page, at a "top-notch" level and robust under a year filter. On comp v1 they added:
- no white or cream tiles;
- no mini bars that need decoding;
- no figures split by vertical rules;
- icons;
- "the UI must be crazy".

## How it ran
1. **Brief and parity list.** In the main checkout's run folder: `.work/2026-12-10-europe-stats/brief.md`.
2. **Reference frames.** Three Instagram posts read in the owner's Chrome (reels.md note 39).
3. **Comp v1.** Two summary tiles and a stats page; the owner rejected it (note 40).
4. **Target pictures.** Made with Gemini in the owner's Chrome: a logbook (moons and a receipt) and a passport (ink stamps and tall city photos). A third direction, a calendar, was declined by Gemini and drawn by hand.
5. **Comp v2.** Three directions on those targets: https://claude.ai/artifact/YJ9qBiCdBYsq6fQzu7kZuJ. The owner picked **B, the passport** (note 41).
6. **Build and verify.** Built to B, then checked at 360, 390, 820, 1180 and 1440 in Dutch, German and English.

## What changed
- **Your Europe.**
  - The two open charts are gone.
  - Next to the Badges row is a Statistics row: the busiest (or picked) year as one passport stamp, then total nights under a moon icon, the average a day under a coin icon, and See all.
- **The Statistics sheet** (`SheetShell`, like Badges):
  - Year pills drive the same year filter as the map.
  - Nights: the big figure and one ink stamp per year, sized by nights, tilted and overlapping, the busiest or picked year lit; a tap on a stamp picks that year.
  - Spending: Per day / Per trip, the average as the big figure, and the trips as 2:3 photo cards.
  - A picked trip shows its nights and month, a chip with how far it is from the average, and up to three parts in whole euros, each with an icon and its difference.
  - Trips without spending show as one row with Fill in.
- **Fix: the scroll jump.** From 769 px a mouse click on Badges or Statistics landed on a trip: the browser anchored the scroll on a card in the sideways year rails and jumped about 700 px. Fixed with `.mt-pyear { overflow-anchor: none; }`.
- **Logic.** Moved to `lib/europeStats.js` (`costView`, `busiestYear`) with five unit tests. `YearBars` and `CostChart` were removed from `EuropeParts.jsx`.
- **Tokens and icons.**
  - New token `--text-stat: 56px` (DESIGN.md is unchanged; the generator ran).
  - A new `moon` house icon.
  - 7 strings in 6 languages.

Files:
- `continent-app/src/auth/mytrips/StatsSheet.jsx` (new)
- `continent-app/src/lib/europeStats.js` (new)
- `continent-app/tests/europeStats.test.mjs` (new)
- `continent-app/src/auth/mytrips/YourEurope.jsx`
- `continent-app/src/auth/mytrips/EuropeParts.jsx`
- `continent-app/src/auth/mytrips/SavedTab.jsx` (a comment only)
- `continent-app/src/components/HouseIcons.jsx`
- `continent-app/src/i18n/{en,nl,de,fr,es,it}.js`
- `continent-app/src/styles/01-tokens.css`
- `continent-app/src/styles/74-mytrips-e.css`
- `continent-app/scripts/verify_mytrips.mjs`
- `docs/HANDBOOK.md`
- `ROADMAP.md` (K1)
- `.claude/skills/carta-design/references/reels.md` (notes 40, 41)

## Checks
- `verify_mytrips.mjs`, with the years, empty, firstpast and spend variants at 360, 390, 820, 1180 and 1440:
  - 60 cells, 0 failures, max CLS 0.
  - The new block opens the sheet by mouse, then for every pill checks one lit stamp, no spill and no stamp outside the sheet, runs axe, and checks that Escape returns focus to the row.
- `npm test`: 2919 of 2926 pass. The 7 failures fail the same way on `main` in this checkout (the 8.3 temp path in `worktree.test.mjs` and local data: catalogue, country covers, set.json, season strip, taxonomy eval). design-lint has no new violations.
- `npm run lint`: 0 errors.
- Screenshots: phone and desktop, in the main checkout's `.work/2026-12-10-europe-stats/shots/app/` (not committed).

## Undo
`git revert <this commit>` on `p15-friends-create` (or on `main` after a merge). The change has no data or schema part.
