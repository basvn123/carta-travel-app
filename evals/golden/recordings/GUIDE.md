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

## What a recording is

A recording is one file of answers the project's own function (`plan-day`, `parse-booking` or `suggest-city`) gave to a fixed set of requests, made once per prompt version by the owner with `continent-app/scripts/eval/golden/record.mjs`. It lives at `evals/golden/recordings/<feature>/<prompt-id>@<version>-<prompt-sha12>/<date>.json` as `{ "_meta": ..., "answers": { "<case id>": ... } }`. `_meta` names the feature, the prompt id, version and sha256 (from `prompts/registry.json`), the provider, the model ids the answers named, the date, the cases asked and answered, the failed and cached cases, and tokens and cost only when the response carried them. An answer is what the function returned after its own guard, because the function does not hand out the raw model text. The files under `_fixture/` are made up (provider `fixture`) to test the replay and never count as a real recording.

## How to judge a recorded plan

Read the plan next to its request. It passes only when all of these hold: every id is in the request's candidates, the stops end by 18:00 and the walking fits the request, the number of stops fits the pace, every named place is in, free picks fit the vibe, and no stop is invented. The draft verdict on a check sheet is the rule checks (`plan-day` eval); you give your own pass or fail, and the agreement between the two is what is measured. Opening hours and distances come from an outside source, not from Viantra's data. Do not fail a plan for taste.

## Staleness

A recording is only valid for the prompt it was made on. Replay compares `_meta.prompt_id`, `prompt_version` and `prompt_sha256` with `prompts/registry.json`. A recording for an older version or sha is stale and the replay eval fails: a prompt bump needs a new recording. A model change without a prompt change does not make a recording stale, but the recording names the models it saw, so record again to score the new model.

## Irrelevant rows

Rows the owner called not a fair test case, appended by `cli.mjs apply`:
