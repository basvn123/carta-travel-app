# Report: Viantra's opening screen, logo and favicon (G5, K1)

- **Status:** done, shipped live 2026-12-13 (`node scripts/ship.mjs --live` from `main` at `a13ab34009`: build, css proof, data, preview, production; the prune found nothing to delete)
- **Date:** 2026-12-12 to 2026-12-13
- **Branch:** `p15-opening-screen` (worktree `C:/Users/Gebruiker/Documents/Portfolio/wt/opening-screen`), merged into `main`
- **Owner's choice:** "Doe A. Merge, deploy push je mag alles aanpassen" (A, "De poort"; the protected `public/` folder may change)

## What the traveller sees now
Opening Viantra, the first frame is terracotta with the cream Gate V in the middle, the same frame as the iPhone launch image and the Android launch colour, so nothing jumps or flashes. "Viantra" rises under the mark. When the app is ready, the arch turns into a window onto the app, the V stays, and the view zooms through the gate; the V slides out at the bottom and the app is there. A first open in half an hour shows the name for 850 ms; any other open goes as soon as the app is ready, and a tap skips the wait. The error screen, the Costs summary, the PDFs, the share receipt and the year card now sign with the Gate V, not the old blaze. The favicon, tab icon and home-screen icons were already the Gate V (since the rename), and the opening now matches them.

## How it was made
Intake, three explorers (boot path, references, the owner's taste), a read of the owner's Instagram and other apps' launch screens (GetYourGuide, Pinterest, Klook and others; `reels.md`), comp v1 with three directions, three critics (generic and target, performance, brand), comp v2 (https://claude.ai/artifact/8ShpDsU2x2QNdA99UQLzf2), the owner's pick A. Then the build. Judge 1 failed it at 3.53 (the old blaze in `Logo.jsx`, a light line on the screen's rim during the open, a tap that could reach the app, a second dwell after a hold during the open, no state-machine tests). All five were fixed. Judge 2 (3.82) and judge 3 (3.82) each found one more place still signing with the blaze: the PDFs and the share receipt, then the year card's export and preview. Both were fixed, tested and rendered (`logo-check/`). The three judge loops were used up, so the last fix was not judged again; every other criterion scored 4 in judgement-3.

The rim line was worth knowing about: a delayed WAAPI opacity fade on the splash made it a compositor surface for the whole open, which drew the moving pane's last row see-through. The fade now starts by a timer when it is due. Found with the compositor's own frames (CDP screencast), not page screenshots (`docs/lessons.md`).

## Design tokens
- `--brand-mark` `#b5532c` (terracotta): the ground of the opening screen, the launch images and the manifest.
- `--brand-cream` `#f5ede1` (new): the mark and the wordmark on terracotta; a logo colour, never body text (4.27:1).
- The slow line: white on terracotta, 4.95:1.
- Motion: name rise `--dur-sheet` from 150 ms; the mark fades 180 ms; the zoom is 620 ms from 100 ms, `cubic-bezier(0.6, 0, 0.2, 1)`; last fade 120 ms; transform and opacity only.

## Checks
`checks.md`: splash tests 17/17; full `npm test` green apart from 6 tests that fail the same way on `main` (local data and paths); lint 0 errors; design-lint 0 new; DESIGN.md tokens match; docs checks clean; fast build. The real splash was checked in Chromium at 360, 390, 600, 820, 1024, 1180, 1440, 1920 and 844 x 390, plus reduced motion and a reload within 30 minutes. The launch PNG matches the first frame (0.07 % of pixels differ). No seam in 656 compositor frames. Screenshots and recordings are in this run folder (not committed).

## Open
- **G5-a (owner, iPhone):** close Viantra, open it from the home screen and look at the first two seconds. Check that the launch image and the page are one frame, the strip under the clock is terracotta, and the zoom runs smoothly. If the mark jumps, the status-bar heights in `continent-app/scripts/make_splash.mjs` are the ones to tune.

## Changed files
- `continent-app/index.html`: the `#boot-splash` markup (panes, gate, frame, mark, wordmark, slow line); `theme-color` starts terracotta.
- `continent-app/src/styles/06-boot-splash.css`: rewritten for the gate.
- `continent-app/src/lib/bootSplash.js`: rewritten (hold, release, open, `coverScale`, `openDelay`, `isRecent`, `PANE_AT`).
- `continent-app/src/components/LoadingScreen.jsx`: holds the splash; the fallback draws the same first frame.
- `continent-app/src/components/Logo.jsx`: the Gate V tile instead of the blaze.
- `continent-app/src/lib/pdfKit.js` (`logoTile`, the wordmark and footer), `continent-app/src/lib/share/receipt.js` (`logoTileOps`), `continent-app/src/lib/share/draw.js` (`SHARE_TOKENS`), `continent-app/src/map/tokenColors.js` (the brand colours for print), `continent-app/src/auth/mytrips/YearRecap.jsx`, `continent-app/src/auth/mytrips/YearStudio.jsx`, `continent-app/src/styles/72-atlas.css`: the Gate V in the PDFs, the receipt and the year card.
- `continent-app/src/styles/01-tokens.css`: `--brand-cream`.
- `continent-app/scripts/make_splash.mjs`, `continent-app/public/splash/*.png` (10): the launch images, terracotta with the cream mark under each status bar.
- `continent-app/public/manifest.webmanifest`: `background_color` and `theme_color` terracotta.
- `continent-app/public/sw.js`: cache `carta-v9`.
- `continent-app/tests/bootSplash.test.mjs`, `continent-app/tests/bootSplashFlow.test.mjs` (new).
- `continent-app/scripts/ci/design-md-tokens.mjs`, `DESIGN.md`: `brand-cream` in the token header and the brand-mark note.
- `docs/HANDBOOK.md` ("Opening screen"), `ROADMAP.md` (G5, K1), `docs/owner/owner-checks.md` (G5-a), `docs/lessons.md`, `.claude/skills/carta-design/references/reels.md`.

## Undo
`git revert <merge or commit>` on `main`, then `node scripts/ship.mjs --live`. Nothing is one-way: no data or schema change. Installed apps pick up the reverted page when the service worker cache moves on again (bump `CACHE_VERSION` in the revert).
