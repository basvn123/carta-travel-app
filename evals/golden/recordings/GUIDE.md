# Golden labels: recordings of Gemini answers

Rows are recorded answers of the paid Gemini features (`plan-day`, `parse-booking`, `suggest-city`) with a pass or fail label from a human reading. They let the evals score what the model actually did, and they calibrate the Gemini judge.

## What "right" means

`input` holds `feature` (`plan-day`, `parse-booking` or `suggest-city`), `request` (what was sent, redacted), `answer` (what the model returned) and `model` (the pinned model id). `expect.pass` is `pass` or `fail`, with `expect.reasons`, a list of short tags from the fixed list below.

- **plan-day** passes when every id exists, opening hours and walking time fit the day, the pace matches, must-includes are in, and nothing is invented. Fails: `invalid_id`, `closed_when_visited`, `too_much_walking`, `ignores_constraint`, `invented_place`.
- **parse-booking** passes when the fields match the document (see the booking guide). Fails: `wrong_field`, `missed_booking`, `invented_link`.
- **suggest-city** passes when the top three picks fit the wish and none is on the avoid list. Fails: `misses_wish`, `avoid_picked`, `far_away`.

Judge the answer against its request and an outside source (opening hours from the official site, distances from a map), never against Carta's own data for the same fact.

## Tolerance

Pass or fail, no tolerance. One failing reason is enough to fail the answer. A judge may count in a gate only at kappa 0.6 or more against these labels.

## Slices

`country`, `language`, `class` (feature), `persona`, `tier` (hard case: step-free, heat, must-include, 7 people, tiny town).

## Worked examples

1. A plan-day answer visits a museum closed on Mondays, on a Monday. `fail`, reasons `closed_when_visited`.
2. A suggest-city answer lists a town the user marked "avoid". `fail`, reasons `avoid_picked`.
3. A parse-booking answer with every field right but an extra, unrequested link. `fail`, reasons `invented_link`.

## Mark unverifiable when

The request is missing from the recording, or the answer depends on data you cannot check in a few minutes.

## Irrelevant rows

Rows the owner called not a fair test case, appended by `cli.mjs apply`:
