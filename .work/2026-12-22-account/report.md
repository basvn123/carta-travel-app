# Account as your passport (K1, 2026-12-22)

## What the owner asked
- "Investigate my account page fully, and in the meanwhile create a comp for this, which is also top notch"; then "do a deep analysis of everything that should be in there" and "make it way nicer".
- The comp "Viantra, account page: comp" (version 2) was approved: "build my guy" (reels note 89).

## What was built (branch `p15-account-passport`)
- **The page:** a passport cover with the traveller's face, name and country stamps; three doors (Reizen, Bewaard, Vrienden); "Zo reis je" as six picture tiles; quiet rows for the rest. Nothing on it is about one trip.
- **Six choices, each its own sheet:** Thuis, Wie, Slapen, Eten en tempo, Interesses, Paspoort. A value set here is the value on Explore and Plan at once.
- **The passport group:** the reader picks a group (EU/EEA/Swiss, British, no visa needed, visa needed), never a number or a copy. A country page then shows that group's entry rule first.
- **Sub-pages:** Veiligheid en gegevens in one place, all four switches in Vrienden en privacy, App, Hulp. Old `?view=` addresses land on the page that holds their content.
- **Signing out** works for this device only; "Uitloggen op alle toestellen" is its own choice.
- **States:** signed out, first visit, loading, failed reads with a retry, offline.

## Decisions
- E-mail settings are built but hidden (`EMAILS_ON = false`): no mail key is set, so nothing would be sent. Owner step in `docs/owner/supabase-migrations.md`.
- The ticket, the cover photo, tiles without a link and the double rows are gone. Every function in the inventory stayed.

## Checks
| Check | Result |
|---|---|
| `npm test` | 3,260 tests, 7 fail: the same 7 as on main |
| eslint, design-lint | 0 errors, 0 new |
| Against the comp at 390 x 844 | measured boxes within 2 px |
| `verify_account_panel` | 41 of 41 |
| `verify_top_bar` | 0 failed, after its dock count was corrected (the sliding marker draws the row twice) |
| `verify_tab_switching` | every step passes up to "Stay opens the Style Studio" on a phone; that step looks for `.sdock-pill`, removed in an earlier round. It is rewritten with the Explore round |
| axe, account and account-guest | 0 violations at 390 and 1440 |
| Sign-out | proven against an intercepted backend, not with a real account |

## Not checked
- `verify_data_export` skipped: it needs a signed-in account. `verify_lifestyle` needs a full build and `verify_admin_panel` was not run.
- Not seen on a real iPhone.

## Open
- Plan checks that still look for the old button `.pfx-go`: `verify_core_flow`, `verify_paywall`, `verify_phone_chrome`, `verify_plan_flow`, `verify_plan_mocks`, `verify_plan_short`, `lib/verify_planflow`.

## Shipped
2026-12-22, from `main` at `613e3befad`, with `ship.mjs --live --fail-at prune`: build, css, data, preview and production done. The clean-up of old files on R2 was left out on purpose, because it deletes for good.
Checked on www.carta-europetravel.com, signed out: Account, Explore, Plan, Reizen and Vrienden at 390 and 1440, no page errors, no sideways overflow.

## How to undo
`git revert -m 1` the merge commit of `p15-account-passport`, then ship again. No data migration and no schema change; a stored passport group is simply not read any more.
