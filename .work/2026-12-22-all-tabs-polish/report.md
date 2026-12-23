# All tabs polish (K1, 2026-12-22)

## What the owner asked
- Sixteen screenshots of the live app with a remark on each (reels notes 86 to 88): the photo to the very top, no white or cool boxes, transfers to the airport out, a timeline that reads at a glance, clearer pills, the groups page, the price block, the passport cover, Custom Trips.
- The comp "Viantra, all tabs polish: comp" (three versions) was approved ("I love everything really yesss"), with three changes: the photo till the top, a Stijl row that invites, the ground behind "n van 43 landen".
- "If done commit, deploy and merge", and a notification when it is live.

## What was built (branch `p15-all-tabs-polish`)
- **Every tab:** one warm ground, cream paper, no white and no cool grey; the strip under the clock takes the photo's tone only while the photo is there; no gap when a page is pulled down; clay still lifes for empty states and quick tiles.
- **Plan home:** the photo to the top, a smaller and higher ticket whose Stijl row is the style's own cover, four quick tiles, draft cards with five steps, Custom Trips as a flat deck with the name on the photo.
- **Reizen:** the passport cover "n van 43 landen" opens the stamps; the saved card leads with the price move; the unit is two pills. Town names are in the reader's language in the whole app (`scripts/build-town-names.mjs`, `localTownName`).
- **The trip page:** the ride to and from the airport is out of every price and every screen, so totals are lower by exactly that ride (a real trip went from 3406.13 to 3318.13 euro). Flights are tickets, "Andere luchthaven" is one sheet, "Plan je dagen" is one pill.
- **Vrienden:** a Nieuwe groep card, clay covers, one board "Jullie plan", no cost block.
- **Also:** the category tabs on tablet no longer sit under the band; the dock no longer blinks on the finder's wait screen.

## Decisions
- Airport rides are not priced any more (owner, note 86): `parts.transfers` is always 0 and a stored choice is kept but never read. `docs/logic/price.md` says so.
- Look defaults the approved comp overrides: the stone ground and white paper of the house style (now sand and cream).

## Checks
| Check | Result |
|---|---|
| `npm test` | 7 fail, all 7 on main too: the boot index size, catalogue photos, country covers, `set.json`, the season strip, the taxonomy adapter, the worktree path case. An eighth (the Explore foot bar in `dock.test`) failed on a comment inside a rule; fixed, `dock.test` passes. |
| eslint, design-lint, token-contrast | 0 errors, 0 new, 0 under the floor |
| fast build and css-routes | OK, 901 route selectors |
| `check_entry_points`, `drift` | clean |
| `verify_plan_home` on the build | 1440: 129 of 129; 390: 123 of 123 |
| `verify_bottom_nav` | 130 of 130, after three stale checks were corrected (Plan's head rises 8 px, Reizen has its own Inloggen, a bar measured too early) |
| `verify_plan_trips` 390 nl | 4 fail: they look for the English words "Ask Viantra" and "checked" in a Dutch run |
| `verify_axe` 390 and 1280 | 33 screens with 0 violations. The run stopped at its 40 minute limit. Not measured: the Explore map and the trip page, because the script taps buttons that no longer exist (`.xview-toggle` and the old trip opener) |
| Lanes against the comp at 390 x 844 | every measured box within about 2 px, text width aside |

## Open
- Better photos for five Custom Trips kinds (hostel, food, pilgrim, trail running, nature stays): shown to the owner first.
- Still English in the Dutch app: running text on place pages, names of lakes and regions, stored trip names.
- Not seen on a real iPhone: pulling Plan down, the strip under the clock, the name on Custom Trips. "Open de reis" on the group board was not tried with a real trip.
- `TellTicket.jsx` is no longer imported.

## How to undo
`git revert -m 1` the merge commit of `p15-all-tabs-polish`, then ship again. No data migration, no schema change; stored trips stay valid either way.

## Shipped
22 December 2026, from `main` at `02c918da0e`. Checked on www.carta-europetravel.com at 390 and 1440 in Dutch: Explore, Plan, Reizen, Vrienden and Account open without page errors or sideways scroll, on the new ground (`live-check.mjs`).

The last release step (`prune`) ran its folder syncs without asking. Its typed "delete" only guards whole top-level names, so stale files inside a folder can go unasked. A random sample of 220 live data files afterwards: all 220 served. The follow-up is in `ROADMAP.md` K1.
