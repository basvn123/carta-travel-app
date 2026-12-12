# Reizen round 2 (K1, L2 design, 2026-12-11)

Branch `p15-reizen-round2`, merged into `main`. Target picture: comp v6,
https://claude.ai/artifact/6B7usLASfZtABdWogSLTM6 (owner: "je mag bouwen en uw suggesties volgen";
on L8: "origineel was dit toch clean?", so Reisplan keeps its look and only loses its bar).

## What the owner asked (voice note and 16 photos, notes 51 and 52 in reels.md)
Bugs: the dock vanished when switching tabs (B1); the trip's foot bar showed on Vrienden (B2);
test every switch (B3, T1). Look: sheets "blauw" (P1, L1), Kosten toevoegen to a new level (L1),
the Kosten head (L2), empty Kosten and Notities (L3, L5), no "De schatting" (L4), the pass's •••
(L6), Vlucht toevoegen on the flight sweep (L7), no Reisplan foot bar (L8), one start for
planning a day (L9), Europa compact without the example (L10), Boekingen to Notities, modern
Paklijst and tips (L11, L12).

## What changed
- B1, B2: the dock hides only for a day or trip page that is really on screen (not under an
  inert overlay); the tab wrappers under an overlay are `visibility: hidden`, so no pinned bar
  shows through Vrienden or the Reizen list (also the card's doubled "Kosten toevoegen").
- P3, P11: no tilde before the ticket's and the photo card's figure; day idea names wrap.
- P4, L6: the ••• rows' styles moved to the always-loaded `14-filters-panels.css`; the pass menu
  is three rows on one cream card with discs, centred.
- P1: every sheet on `--plan-sand`, the scrim a warm umber (`--scrim`), disabled buttons in a
  sheet on the sand disc colour.
- L1: Kosten toevoegen: a big centred amount, the currency pill, Waarvoor, one row of category
  discs, Betaald door as faces, Iedereen | Per persoon | Alleen ik inline, mic and camera discs
  at the foot. Every way (type, say, scan, "Zoals vorige") stays.
- L2, L3, L4: the Kosten | Saldo's switch centred and bigger, one "betaald · geschat" line that
  opens the Overview; a drawn empty state; the estimate fold is gone, Budget instellen and
  Vlucht naar huis are rows in the trip's More.
- L5, L11a: Notities opens on Notities | Boekingen; empty notes get the notebook picture;
  Boekingen (and the documents) left the Reiskit.
- L8: Reisplan's bottom bar (Tot nu betaald, the calendar, Kosten toevoegen) is gone.
- L9: one start sheet (DaysPrompt) from Reisplan's Stop toevoegen, the empty day and the card's
  Plan je dag: Viantra vult hem / Samen met Vraag Viantra / Ik plan hem zelf, Tempo, and a
  "Plan alle dagen" pill for the calendar's old job. A day that already has stops adds a stop
  directly.
- L7: Vlucht toevoegen on sand with five nearby days from the flight sweep (one fare a day, "?"
  where the sweep has none), "<dag> is € n goedkoper", live fares added when they arrive, and a
  designed empty state. Choosing another day moves the trip's dates, as the old sheet did.
- B4: Reizen returns to the trip page (and its tab) a dock tap left; Reizen on the trip page
  itself opens the list.
- L12: Paklijst with a progress ring, an add field, round ticks, delete with Undo, the basics
  pill and a face per row (`who`, stored in the trip's extras).
- L11b: Voor je vertrekt as a deck: category chips, Terug / Overslaan / Bewaar, swipe, Bewaard N
  (`savedTips` in the trip's extras).
- L10: Europa's compact row for any record on phone and tablet; with no past trips an
  "Eerdere reizen" empty state with "+ Eerdere reis" and "Bekijk een voorbeeld".

## Checks
- `npm test`: 2949 of 2968 pass; the 6 failures fail on main too (country covers, set.json, the
  season strip x2, the taxonomy adapter, the worktree path test). New tests: `tripKit.test.mjs`,
  `flightSheet.test.mjs`, `costsOverview.test.mjs` updated.
- `npm run lint`: 0 errors. `verify_costs.mjs` at 390: 100 ok.
- `verify_spend.mjs` at 390: 1 fail, "Cannot use import statement outside a module" from the
  receipt reader's worker on the dev server. Dev-only and older than this round (the worker is
  built as a classic script only in the production build; `ocr.js` unchanged since 2026-11-26).
- T1 click-through (`pentest.mjs`, not committed): the trip page from the card, all four trip
  tabs, Saldo's, Kosten toevoegen, Vlucht toevoegen, the start sheet, Notities and Boekingen,
  Vrienden / Startpagina / Plannen and back to the trip, Reizen re-tap to the list, Europa, at
  390, 820, 1180 and 1440: 84 checks, 0 problems (dock or top menu always there, nothing from an
  inert tab showing, no sideways scroll, no cut text, no white or grey-green sheet).

## Open
- Tip texts are English in every language. Plan (decision 0005, Gemini only): a pipeline task
  (`tips_i18n` in `pipeline/tasks/content.py` through `pipeline/ai_gateway.py`) translating
  `continent-app/src/lib/cheapTips.json` (196 tips) and `app_data/country_insights.json` (43
  countries) into nl, de, fr, es, it, keeping figures and names, with a missing-key and
  changed-figure check; `CheapTipsSection.jsx` falls back to English per field. About 180,000
  characters times five. In ROADMAP K1.
- The booking editor inside its sheet is restyled, not redrawn.
- At 1440 Europa's empty block sits under the big map, below the fold.
- The desktop trip page shows grey loading blocks on the stone ground for about a second.

## Undo
`git revert -m 1 <merge commit>` on main, then deploy. No data migration, no schema change;
the trip extras gain optional `who` and `savedTips` fields that older code ignores.

# Round 3 (K1, 2026-12-11)

Branch `p15-reizen-round3`. Target pictures: comp v7, v8 and v9 on the same canvas,
https://claude.ai/artifact/6B7usLASfZtABdWogSLTM6 (owner on v7: the strips, switches and add
row approved, "voor de rest vind ik de upgrade ... al veel beter"; on v8 the wallet stack and
the invite; on v9 Kosten variant A, "erna bouw maar"). The owner's words: V1-V15 and W1-W13 in
`owner-r3.md` (not committed), notes 53 and 54 in reels.md.

## What changed
- No flashes (V1, V3, V5): the trip tab is set before the plan loads, a lazy screen is awaited
  before the switch (`lazyScreens.js` `load()`/`isReady()`, `crossTab(commit, until)`), the
  Reizen list hint keeps Bewaard from showing first, warm loading blocks on the sand instead of
  grey. The frame-by-frame probe went from 20 of 37 taps with a flash to 0 at 390 and 1440.
- Bug found on the way: "Reis bewerken" made empty trips (`openPlanInList` now matches `{id, edit}`);
  the desktop ••• menu is clickable again.
- V2, V11, W10: the day strip scrolls with snap and an edge fade; no overflow.
- V15: Foto's shows whole photos (each tile keeps its photo's ratio, `photoWall.js`).
- V4, H1: Vraag Viantra opens as a full-screen sand chat.
- W1: every word dot (`sp-dot`) is gone; `tests/noWordDots.test.mjs` keeps it so.
- W2: the start sheet: "Vandaag, dag 4 in …", the three ways as cards, Tempo as one switch.
- W3, W13: Delen is its own page: faces to plan with (first names, never cut) and "Stuur een
  uitnodiging", whose sheet holds Meeplannen | Alleen kijken and "Deel de link". The link list
  and the guides row are gone from view (`SHOW_LINK_ADMIN = false`, the code stays).
- W4: one quieter example pill (`ExamplePill.jsx`) on every example state.
- W5, W6, W11: Kosten variant A: "Tot nu betaald", the figure with small cents, one sand chip
  "Viantra schat € n" that opens the overview; no "elk" line; with no costs no head at all.
- W8: the car advice is hidden (`SHOW_CAR_ADVICE = false`).
- W9: the tip deck shows a heart or a cross as you swipe.
- W7: the flight sheet: airline logos on cream cards, no lines, the cheapest day tagged, "Kies
  deze vlucht voor € n".
- W12: Boekingen is a document wallet: Vlucht, Verblijf, Verzekering stacked; a tap lifts a card
  and opens its document; "+" adds a file of a kind (`docWallet.js`, `DocWallet.jsx`).
- V10 (lane G): Reizen's head carries the account ("Hoi" and the first name, or Inloggen) and a
  cream "Boeking" pill at the very top; under it Reizen / Bewaard / Europa as a full-width strip
  with a sliding terracotta bar (`TabStrip.jsx`), the same strip on the trip page, and a page swipe
  between tabs (`useSwipeTabs.js`: axis lock, rubber band, the left edge and sideways scrollers left
  alone). The trip tab (`tt`) stays on the trip page only, and comes back when the dock returns to it.
- Delen's names wrap instead of "…"; the flight sheet has no rule under its head and keeps the
  Goedkoopst tag inside the strip.

## Checks
- Every button (`crawl.mjs`, not committed): on each Reizen screen (list, Bewaard, Europa, Reisplan,
  Kosten with and without costs, Notities, Boekingen, Foto's, Delen) every control a finger can
  reach is tapped from a fresh start and checked for a page error, no effect, sideways scroll, cut
  text, a white sheet and a missing dock. 390: 146 taps, 1440: 266 taps. No problem in this
  round's screens; the only "dead" taps are on the tab already chosen. Found elsewhere: see Open.
- Click-through (`pentest.mjs`) at 390, 820, 1180 and 1440: 0 problems. A run with the crawler at
  the same time stalled the local test server at 1440; the run on its own is clean.
- Frame by frame (`flashprobe.mjs`, production build): 37 taps at 390 and 37 at 1440, 0 flashes,
  0 page errors (was 20 of 37 before this round).
- `verify_mytrips.mjs` at 390 and 1440 (spend, lots, guest): 0 fail, CLS 0. Its head checks follow
  the new head and strip; People now opens Delen; the example way is the example pill.
- Lane probes: G's sweep of both strips at 12 widths 360-1440 and real touch swipes at 390; H's
  chat and Delen; I's Kosten, wallet, flight sheet and start sheet; D's day strip; E's photos.
- `npm test`: 2955 of 2974 pass; the 6 failures are the known ones that fail on main too. New:
  `noWordDots.test.mjs`, `tripNotesWallet.test.mjs`, a `tt` test in `urlPlaces.test.mjs`.
- `npm run lint`: 0 errors. design-lint: 0 new. Docs: entry points OK, drift 0, DESIGN.md tokens match.

## Open
- Ontdek's place and trail pages, opened from Bewaard, sit on white and cut long region names
  ("Canton of Ticino, Zwitse…"); the footer's legal pages are white too. Not this round's screens.
- Bewaard's map pins shorten long names ("BergeS…").
- Swiping between tabs is proven with touch at 390; at 820 and 1440 only the layout was swept.
- Old CSS of the previous head and trip switch (`.mte-hrow`, `.mte-seg`, `.tpg-switch`) is dead and
  can go in a cleanup.
- With no costs, Kosten has no head, so the Overview opens from ••• only.
- Tip texts are still English in every language (round 2's plan stands).

## Undo
`git revert -m 1 <merge commit>` on main (or `git revert <commit>` before a merge), then deploy.
No data migration, no schema change. Document files gain an optional `kind` in the browser's
own store; older code ignores it.
