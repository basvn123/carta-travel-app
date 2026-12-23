# Explore, the final round (K1, 2026-12-22 and 23)

## What the owner asked
- "Investigate in depth explore": every tab, every page, the search bar, the assistant, the links with other tabs. "Every specific destination page needs to feel super custom and nice, UI top notch, not generic wow feeling."
- The comp (version 2, notes 90 to 100) was approved: "you can go and build I absolutely adore it (after the changes)". Prices belong to another worktree; what is inside the page tabs follows later, tab by tab.

## What was built (branch `p15-explore-v2`)
- **The front:** the search bar, the Filter pill, six photo tiles that fold into a slim row, the travel style cards with their meaning in words, the list's name as its sort, one card for all six kinds, one map with its sheet.
- **The search screen:** places, regions, countries and all outdoor kinds in one list, ideas before typing, a question goes on to the guide.
- **The filter:** one pane for six kinds, with price and score histograms, drawings, photo tiles, months, countries and live counts.
- **The travel style:** cards above the list and one sheet with everything the Style Studio has.
- **The guide:** the clay arch bottom right on Explore and every page. The chat grows out of it, answers with photo cards, and puts its answer on the list.
- **The pages:** one frame for places, walks, beaches, lakes, mountains, rides, countries and regions: photo, rising pane, honey score arch, four facts, tabs, a foot with the day price and the plan button.

## Fixed on the way
- 1,810 mountain range pages crashed on three-letter country codes.
- Villages named in a trip got the first town of that name anywhere (Monterosso landed on Sicily, 851 km away); now only one within 60 km of the place counts (`pipeline/member_layer.py`, takes effect at the next pipeline run).
- A flat coast walk read "T4, alpine": the T step now comes only from the mapper's own tag.
- Found at the release: the place page loaded the bed and food tiles through `import.meta.glob`, which pulled all late English into the first file every visitor downloads (676 KB of script compressed without it, 803 KB with it, 682 KB before this round). Now an ordinary import.
- Found in the last check: a 76 px empty strip above the tiles on the five outdoor lists from 769 px; the search bar stopped short of the edge on a tablet; the guide asked the sea question on every outdoor page.

## Changed for the traveller
- Explore's bar no longer has the account button on a phone, as in the comp. Account is reached from Home, Friends and Reizen.
- The rails, the trip questions and the settings button left Explore's front. Their functions live in the filter, the search screen, the style sheet and Account.

## Checks
| Check | Result |
|---|---|
| App tests | 3,272 pass, 7 fail; the same 7 fail on `main` (`catalogue`, `countryCovers`, `placeLinking`, `taxonomyEval`, `worktree`, two in `seasonStrip`) |
| Python tests | 12 fail, none through this change: 11 also fail on `main`, and one (`test_poi_labels`) passes on `main` and needs the master data file, which a worktree lacks. `tests/test_member_layer.py` passes |
| eslint, design-lint, token contrast, css-routes, docs drift | 0 errors, 0 new, 0 under the floor, holds, 0 drift |
| Seen at | 360, 390, 820, 1180 and 1440; no sideways overflow |

In a browser, against the development server (all pass on their last run):

| Script | Covers |
|---|---|
| `verify_explore` (rewritten) | the places list, price, sort, save, map, search and old links, on a phone and a desktop: 63 checks |
| `verify_explore_kinds` (new) | the list and the page of the five outdoor kinds, phone and desktop |
| `verify_filters` | the filter pane for all six kinds at 390 px in Dutch |
| `verify_ask`, `verify_destination_page`, `verify_trail_page` | the guide and chat, a place's page, a walk's page |
| `verify_tab_switching`, `verify_top_bar` | moving between the tabs, the bars, the language |
| `verify_beaches`, `verify_lakes`, `verify_mountains` | now the data checks only; their screen half is in `verify_explore_kinds` |

- **"Page crashed" in two of the old scripts:** not reproduced. 21 loads of the same pages in a row, and every script since, ran without one. The old scripts left a page open after each failed pass while other tests filled the laptop's memory, which is the likely cause; each pass now closes its own.
- **Seen once, not explained:** in one run of `verify_tab_switching` the travel style card did not appear on Explore for 30 seconds. The same script passed on its next run and 8 repeats of the route showed the card every time.

## Live
- Live on 2026-12-23 around 12:50 from `c46738862c`: build, css, data, preview, main. The prune step was not run: the owner has not approved it.
- Checked on www.carta-europetravel.com on a phone and a desktop: the list with prices, a place page and back, the filter, the travel style, the five outdoor lists, the map, the other tabs. No page errors.
- During the changeover, for under a minute, the old page was served while some program files answered 404, so a visitor in that moment could see an empty list. It cleared by itself.
- GitHub `ci` fails on the same tests as the previous merge; `rating-tests` and `admin-harnesses` were red before this round too.

## Not checked
- Not seen on a real iPhone.
- The guide's written answers ran against a stand-in, not the live model.

## Open
- 49 files of the old Explore (rails, old map, old lists, old styles) were deleted on 2026-12-23, after the owner said yes. They were not in the build, so the site did not change; they are in git at `0bcc5d367b`.
- `src/lib/ask/onDevice.js` and `onDevice.worker.js` (answers written on the traveller's own device) have no switch in the app since before this round. Kept: a feature, not old Explore code. The owner decides: bring the switch back or delete it.
- Photo links in the published cycling files still carry `utm_` tracking marks (2,982 of them, live today as well). To be taken off in the pipeline, `ROADMAP.md` K1.
- My trips on a desktop, signed out: the footer covers the travel style button in the corner, so it cannot be pressed. Live today as well; not part of this round.
- The insides of the page tabs, tab by tab (owner, note 95).

## How to undo
`git revert -m 1` the merge commit of `p15-explore-v2`, then ship again. No data migration and no schema change.
