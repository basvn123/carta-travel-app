# Friends round 3 (K1), 2026-12-12

Branch `p15-friends-round3`, worktree `wt/friends-round3`. Merged into main (`f60d8c18bd`) and shipped live on 2026-12-12 at the owner's word ("erna mag je mergen en deployen"), with `node scripts/ship.mjs --live`: build, css, data, preview, main, prune, all done.

## What the owner asked

Friends round 3, run like Reizen round 3: a comp with real data first, then build, then every button tested at 390, 820, 1180 and 1440. The owner went through comp v1 to v6 on the design canvas (https://claude.ai/artifact/9mswf31i6c1yxinsEA1Lr9, page "Comp v6 (nieuwste)"), and said "ja bouw maar, alle vier de logica mee". Their notes 56 to 61 are in `.claude/skills/carta-design/references/reels.md`.

The four logic items they said yes to:

1. A cost belongs to a trip or to "Zonder reis" (the group itself).
2. Each group chooses its own cover photo, from its places or an own photo.
3. Wie kan wanneer per group, with Herinner.
4. Earlier trips per group, with their facts.

## What changed

**Vrienden home** (`together/home/*`, `styles/91-friends-r3-home.css`)
- The title with your face in a share ring: one arc per visibility switch, lit when on, plus an eye badge.
- The ring opens "Wat vrienden zien": how a friend sees you, then the switches as rows on the sand. When there is no photo, the preview is a brown ground with contour lines.
- Betaallink, Mijlpalen and the account left that sheet. They stay on the Jij page (owner option 2).
- Mensen | Groepen sits right under the title.
- Mensen: your friends first as a grid, then Wacht op jou, then Hun reizen (only trips of others, with their faces).
- Groepen: "Nieuwe groep" is the first tile, then each group as a 4:5 photo tile. A tile shows faces, a name and one line, plus a calendar leaf when the group has a dated trip.
- A group you are only invited to now shows too. `timeline.js` used to leave it out, so "Unif" had vanished.
- The invite message reads "Word mijn vriend op Viantra en laten we samen Europa verkennen." in six languages.

**The group page** (new `together/circle/CircleHub.jsx`, `hubFacts.js`, `hubData.js`, `hubMock.js`, `styles/91-friends-r3-hub.css`)
- A kring opens on its page (`tv=circlehub`), not on step 1. That includes a decided kring, and Back from any step returns here.
- The cover photo carries the name, faces, a + to add someone, Foto and the menu.
- Kosten: bars above the faces show who paid what, with the total and your balance as a signed green or red amount with a word.
- Plan een reis: the five steps open in any order. Wie kan wanneer sits under them, with Herinner, which shares the kring's link; nothing is sent by the app.
- Jullie reizen: coming and earlier trips, with nights and cost per person.
- Samen bewaard: the proposed places as photos.
- The page and the group's Kosten lie on the sand, top bar included.

**The group's Kosten** (new `together/circle/CircleCosts.jsx`, `circleLedger.js`, `circleLedgerMock.js`, `styles/91-friends-r3-costs.css`; `auth/mytrips/spend/SpendSheets.jsx`, `styles/72-spend.css`)
- The trip's Kosten structure: Kosten | Saldo's, "Tot nu betaald", and one chip that filters by trip.
- A photo band heads each trip. "Zonder reis" is a brown band with contour lines and the group's mark.
- The add sheet starts with a trip picker: the trip under way today, else Zonder reis. The chosen tile is ringed and ticked, and the button names the trip ("Toevoegen aan Lissabon").
- A cost moves to another trip from its sheet, with one undo.
- Saldo's adds the balances over the trips shown. Settling stays per trip, so no payment is made up across trips.
- Every add sheet, the trip's too, now has Betaald door on the sand with the payer ringed and ticked, and Waarvoor as a line.

**Migrations** (tested on scratch, then applied live on 2026-12-12 at the owner's request, in the order 080, 081, 084, 085; see `docs/owner/supabase-migrations.md`)
- `084_circle_purse.sql`: the Zonder reis ledger as one more group trip (`is_purse`, `circle_purse_group`, `circle_ledgers`). Needs 080 and 081 first, and neither is applied yet.
- `085_circle_cover.sql`: `circles.cover_place`, `cover_photo` and `cover_by`, written only through `circle_set_cover`.
- The tests are `supabase/diagnostics/084_circle_purse_test.sql` and `085_circle_cover_test.sql`. Both passed on a throwaway PostgreSQL 18 cluster, which was deleted afterwards.
- Until the migrations are live, the app probes once a session and hides the group's Kosten and the Foto pill; `?friendsmock` stands in.

**Docs:** `docs/HANDBOOK.md` ("Vrienden: the page" round 3 paragraph; "Kringen": the group page, cover photo, the group's Kosten), `ROADMAP.md` K1, `docs/owner/supabase-migrations.md`, reels.md notes 59 to 61.

## Checks (on a fast build with `VITE_E2E_SEAMS=1`, `?tab=together&friendsmock`)

- **Crawler**, every control on the Friends screens at 390, 820, 1180 and 1440: every tap answers.
  - The only "dead" taps are tabs that were already open: Groepen on Groepen, Saldo's on Saldo's, Kosten on Kosten.
  - A "cut" hit was the 1 px hidden file input behind Eigen foto. The crawler and pentest now skip 1 px elements.
- **Pentest** (a traveller's walk through the ring sheet, tabs, group page, each step and back, Foto, Kosten, Saldo's, the add sheet and the dock) at four widths: 80 steps pass. The dock always shows, nothing leaks from inert tabs, there is no sideways scroll, and every sheet is on sand.
- **Flash probe** at 390 and 1440: 25 taps, 0 flashes, 0 page errors.
- **`npm test`**: 2979 tests, 2959 pass, 7 fail, none in Friends.
  - 5 fail on main too: the worktree short path, set.json, the eval adapter, catalogue photos, and the season strip (2 tests).
  - The ranking timing test failed under load and passes alone.
- **eslint** on the touched folders: 0 errors (warnings only, pre-existing).
- **design-lint**: 0 new.
- **token-contrast**: 0 under the floor.
- **verify_vrienden.mjs** (1260 cells: variants by six languages by five widths), run on the before build and on this one:
  - Before: 457 cells fail. After: 423.
  - The 38 cells that fail only after are kinds both builds show at random under load: CSS transitions at first paint, a layout shift of 0.07 to 0.11, and the friend map in 3 cells.
  - Most of the shared failures are checks that read English words (votes, decided, flights), so they fail in every other language. The script needs its own round.
- **verify_friends.mjs**: the same 3 checks fail before and after (the empty page, and Friends under My trips at 390 and 1360). They come from main.

Side by side with comp v6 (D4, K6, L4, F6, A3, B5, M), these were fixed after the first look:
- The group page and its Kosten sat on cool stone; they are on sand now.
- The chosen trip tile's shadow was cut square by its scrolling row; it is gone, and the ring and tick say "chosen".
- The preview in Wat vrienden zien was a bare brown block; it now has contour lines.
- "Elke reis wordt apart verrekend." under Verrekenen repeated the settle sheet, which heads each trip; it went from the page and stays in the sheet.

## Departures from the comp, and why

- The calendar leaf on a group tile shows the first day of the group's best window or trip ("MEI 12"), as the comp does. A group with no dates has no leaf.
- "Nieuwe groep" is a tinted tile, not a photo: there is nothing to show yet.
- Wie kan wanneer reads "Samen vrij: 12 tot 16 mei" when everyone has given dates. When someone has not, it names them and offers Herinner. The comp showed only the second state.

## Open

- **Done 2026-12-12:** 080, 081, 084 and 085 are live and checked. They were tested first on a scratch cluster with 082 and 083 applied before them, as on the live project. `verify_live_policies.mjs` passes. The app of this round shipped the same day.
- `continent-app/scripts/verify_costs.mjs` still waits for the trip's empty "Tot nu betaald" head, which Reizen round 3 removed. That script needs its own update; this round did not cause it.

## How to undo

`git revert` the commit on `p15-friends-round3` (or the merge commit once merged). The migrations are live; to take them out, paste the `_down.sql` files in reverse order (085, 084, 081, 080) after the app revert is shipped. 084's down is one-way for the Zonder reis flag only, with every cost kept. 085's down is one-way for the chosen photos.
