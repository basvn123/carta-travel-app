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
