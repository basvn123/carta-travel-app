# Plan home at reel level (K1 step D, page 5)

2026-11-28 · L1 · design · branch `p15-plan-home-redesign` (worktree `wt/plan-home-redesign`), not merged.

## What was asked
Build the Plan page from the comp the owner approved on 2026-11-28 (`comp/plan-comp-standalone.html`, decision 0019 "picture first"), visual only, every function kept, then show it side by side with the comp. Mid-run the owner added: "the footer I like, this can be put in place, make sure to remove the old footer, and redundant sections".

## What changed
- **Tokens** (`continent-app/src/styles/01-tokens.css`): the atmosphere and depth set from the comp: `--wash-1`, `--wash-2`, `--wash-ground`, `--elev-soft`, `--elev-lift`, `--elev-action`, `--photo-grade`, `--photo-fade` (+ `--photo-fade-worst` for the contrast check), `--text-on-photo-shadow`, `--radius-hero`, `--radius-field`, `--radius-tile`, `--radius-dock`, `--radius-action`, `--glass`, `--glass-quiet` (+ `--glass-worst`), `--glass-blur`, `--text-hero-q` (44, 60, 78), `--tracking-hero-q`, `--leading-hero-q`, `--text-hero-name` (34, 40, 44), `--tracking-hero-name`, `--text-rail-head` (22, 26, 30), `--dur-arrival`, `--dur-arrival-long`, and the dock's `--dock-h`, `--dock-inset` (`--bottom-nav-h` now reserves dock, gap and home indicator). Six new pairs in `scripts/ci/token-contrast.mjs` (ink, text-2 and the quiet link on the wash; white on the fade's worst point; ink on glass over black): all pass, lowest 5.21.
- **The door** (`PlanDoor.jsx`): "Good morning / afternoon / evening" by the device's hour, the question as the big headline with the terracotta stroke under its last word (inline SVG, `aria-hidden`, works in all six languages), one lifted field with the search icon, the textarea (one line while empty, grows when typed) and Surprise me / Show trips inside it, one row of quick picks (the three chips plus the context picks, icons in terracotta; Like {name} now carries the route mark instead of the sparkle), the knows line, and Cheaper since you kept it as one slim glass line.
- **Plan home** (`PlanHome.jsx`): the wash; Up next as the hero card (graded photo or TripArt, countdown as a glass pill, More as a glass disc with the same menu and Delete confirm, the name and dates on the fade, the round white arrow; the card is one link); "Your trips" as the page's h1 with the tabs as pills (chosen solid terracotta, counts inside); Upcoming and Past as a rail of square tiles; Planning keeps its ruled rows and Delete empty drafts; the Ready-made rail (tall style tiles, See all). From 1180 px the words sit left of a 560 px hero and the two rails share a row. Empty state: the same top, the season's style as the hero card, the Ready-made rail under it.
- **Staged arrival**: once per session when the traveller opens Plan (`useArrival`, session flag `carta.planArrived.v1`), never when Plan is the first thing the app painted. One clock: wash, words, stroke, field and picks, hero and its photo, the countdown's spring, tiles, dock and header. Reduced motion: no animation.
- **The dock** (owner, mid-run): the bottom nav is a floating glass dock for every tab (`10-shell.css`), the old paper bar and its accent overrides removed (`24-destination-workspace.css`).
- **Redundant parts removed** (owner, mid-run): the old "Ready-made trips" door tile with its photo deck and the fan collection, now the Ready-made rail. About 200 dead rules for the classes Plan home no longer draws went from `86-plan-flow.css`, `planners-held.css` and `planners/90-plan-home.css` (`pf-open-*`, `pf-coll*`, `pfh-door*`, `pfh-new*`, `pfh-head`, `pfh-next*`, the old tab, card and door rules), with their keyframes. The new look is one section at the end of `planners/90-plan-home.css`.
- **Owner fixes after the first look (2026-11-28):** no text is cut off anywhere (the field hint wraps and the field grows, quick picks wrap onto a second row, rails rest on two or four whole tiles and snap, tile names are not clamped, tab pills wrap); the style line is one glass pill (suitcase icon, the state, the action with an arrow); the hero card sits closer under it.
- **Strings**: `pf.home.greet.morning/afternoon/evening`, `pf.door.placeholder`, `pf.home.upNext` in all six languages; "See all" reuses `rail.seeAllPlain` / `rail.seeAllNamed`.
- **Docs**: HANDBOOK "Plan home and the plan flow" (what it does, step 1), ROADMAP K1 status.

## Departures from the comp, and why
- **Header**: still today's header (terracotta Friends and Sign in, stone band). Restyling it quiet is the owner's open "header pills" call and touches every tab; the wash therefore starts under the header, not behind it.
- **Tap targets**: picks, tabs and See all are 44 px tall on touch (the comp draws 40 and 34). Accessibility binds.
- **Tile More**: each trip tile keeps its More disc (the comp's tiles have none); Delete must stay reachable.
- **Tiles have no countdown chip**; the hero carries the countdown, the tiles their dates.
- **Upcoming leaves out the Up next trip** and its count does too (T1044-a, an owner follow-up the handoff lists under parity). Its Delete is on the hero's More.
- **Budget icon** is the piggy bank; the kit has no euro icon.
- **The countdown spring** is flagged by impeccable's detector (bounce easing). Kept: the comp and the handoff ask for it as the screen's one overshoot, on `--ease-tick`.

## Checks
- Screens (run folder `shots/`, not committed): 390, 820, 1180, 1440, 1920 with trips and without; no cover photo, German and reduced motion at 390 and 1440; the comp's own frames at 390 and 1280 next to the build and today's page at 1280.
- Width sweep 360 to 1920: no sideways scroll, nothing outside the viewport.
- `verify_plan_rethink.mjs` at 390 and 1440: 0 failed. `verify_plan_short.mjs --expect` at 390: all ok.
- `verify_axe.mjs`: Plan home and the plan flow 0 serious, 0 critical (first run flagged the hero link's name; fixed). Home, Explore and the place page still show `label-content-name-mismatch` on Explore's receipt buttons (`.xreceipt-btn`), which this branch does not touch.
- `npm test`: 2676 tests, 46 failing in 18 files outside Plan home (admin views, paywall locales, the catalogue covers, the trip dock, pipeline overrides, SLO). Almost all are Vite or DOM checks that hit 60 to 300 s timeouts while builds and screenshot runs shared the machine; a rerun of those 18 files on this branch and on main was started to confirm they match main. `npm run lint`: 0 errors (27 warnings, the same as main). `design-lint`: 0 new. `token-contrast`: pass. `css-routes --check`: 920 route selectors, all route-only, none overridable.
- Docs: `check_entry_points.py` OK, `drift.py` 0 drift.
- The arrival checked in the browser: opening Plan from Explore plays it once and ends at full opacity.

## Open
- The euro pill on Up next (owner chose "later" in round 1; needs data from the trip store).
- The wash colour from the real cover photo.
- The header in the new look (owner's "header pills" call), then Explore, the trip page and the place page on the same tokens.

## Undo
`git revert` the branch's two commits (tokens and the dock, then Plan home). No data or schema change.
