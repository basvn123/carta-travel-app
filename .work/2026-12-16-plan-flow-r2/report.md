# Plan round 2: the flow (K1, 2026-12-16)

## What the owner asked
- **The audit:** the whole Plan flow mapped and audited, with bugs and back navigation at every step (note 77 i).
- **The review:** the owner reviewed it step by step in the review artifact "Viantra, Plan-flow review" (answers in this folder's `review-answers.md`, note 80).
  - They approved the one-flow proposal as a whole.
  - They decided six things: prices right after the basics, the ticket grows along, the place is kept on the device and in the account, a new door asks "Ga verder of nieuw", no day price on the surprise card, and every bug ships with the new design.
  - The look: the blue and the white go everywhere, and every screen must be top notch.
- **The comp:** four rounds of the comp artifact "Viantra, Plan ronde 2: de flow" (notes 81 to 84).
  - v4 was approved ("I love it"), then "yes" to build.
  - Mid-build (note 85): "as close as possible to the comp, this is really critical".

## What was built (branch `p15-plan-round2`)
The full description is the round 2 paragraph in `docs/HANDBOOK.md`, "Plan home and the plan flow". In short:
- **One flow, one back.** History steps run from the questions to the trips list and back. Leeftijden is a normal step, and there are no counters.
- **The ticket on every question.** The ground is warm sand; the style is a stack of cards; the step you are on is a cream lift with a terracotta ring.
- **The questions as tile screens.** Start names are local ("Brussel", "Gent", "Antwerpen"), and Tell underlines the words it understood. Prices come after the basics.
- **Resume per draft, on the device and in the account** (the step rides the trips' account sync, the newer step wins; covered by `tests/planPlaceSync.test.mjs` with two stubbed devices, not tried signed in in a browser). Drafts with answers are listed under In planning with step circles, and "Je was bezig met een plan" shows on a new door.
- **Reizen voor jou.** It opens with the one-line ticket; you can swipe (photo stamps), switch to the list (Bewaard cards) or the map. Each card has a flight slot (open, none or priced, never a guessed fare). Honest per-day figures; Help me kiezen is a side path; the bare "Mijn reis" became Je concept.
- **De reis.** One figure with two word flips; the split as circles that always add up; the route with photo stamps; one "Plan deze reis" pill.
- **Reisinstellingen** on sand. Onderweg without a trip opens "Plan je dag". Reizen and Plan agree on drafts.
- **Bugs.** All 22 from `../2026-12-16-plan-audit/drive/report.md` were handled. Bug 2 was fixed in the door logic but could not be replayed, because Verras me now opens the surprise.

**How it was built:**
1. **Foundation:** the sand tokens, `FlowTicket`, `RouteArc` and `StyleMark`.
2. **Four lanes in one worktree**, each with its progress file in this folder:
   - F: the flow, questions, back and resume;
   - L: the trips list, Help me kiezen and Je concept;
   - D: De reis;
   - S: Reisinstellingen, Je reizen and Onderweg.
3. **Matching the comp:** each lane measured its screens side by side with the comp at 390 x 844, until they agreed within about 2 px. Shots are in `shots/*-vs-comp-*.png` (not committed).

## Checks
| Check | Result |
|---|---|
| `npm test` | 3195 tests, 3182 pass, 7 fail. All 7 failed on main before this round: the boot index size, catalogue photos, country covers, `set.json`, the season strip, the taxonomy adapter, the worktree path case. |
| eslint on the changed files | 0 errors |
| design-lint | 0 new |
| token-contrast | 104 pairs, 0 under the floor |
| fast build | OK |
| `check_entry_points`, `drift` | clean |
| `verify_axe` (plan-home, booked, who, when, from, at 390 and 1280) | 0 violations, 0 same-name tab stops, rings everywhere |
| `verify_plan_trips.mjs` 390 nl | 140 ok, 4 fail, then stops in the days sheet. The 4 are stale checks of the planned trip page and the days sheet (`.bgo-card`, `.tpf-own`, `.pdh-way`, an English regex), which exist only in CSS on main as well. |
| Lanes' DOM probes | No overflow or clipping at 360, 390, 820 and 1440; the "Past het best" pill never touches the heart. |

**Not verified:**
- On a real iPhone: the back gesture, the swipe momentum, the sand in Safari.
- The priced flight state live: the flight files are blocked by CORS on the dev origin, so it was only covered in tests.

## Open (engineering follow-ups, in ROADMAP K1)
- `verify_plan_trips.mjs`: the planned trip page and days sheet blocks are stale.
- The `.day-stay-search` rules in `18-detail-panel.css` are unused.
- White grounds remain on other tabs: Explore's Settings sheet, Explore search, the place rating sheet, the Account panes, and the style studio tile.

## How to undo
`git revert` the merge commit of `p15-plan-round2`. There is no data migration and no schema change.

Device data stays valid either way. A paused draft's place moved from session storage to localStorage under `carta.plan.place.v2`, and the old code ignores that key.

## Shipped
Merged into main (`a53023e07e`) and shipped live on 2026-12-16 with `node scripts/ship.mjs --live`: build, css proof, data to R2, preview (`96516f44`), production (`50a34829`), prune; every step done. Checked on www.carta-europetravel.com at 390 (nl-BE): Plan met Viantra opens the new question with the ticket ("Van Brussel"), the sand ground and the tiles; the browser's Back returns to Plan home; no page errors.
