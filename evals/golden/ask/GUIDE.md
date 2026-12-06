# Golden labels: Ask (answers and any-question)

Rows test the Ask feature on two things: whether a recorded answer is faithful and correct (claims), and whether a question gets the right behaviour (the any-question kinds: `figure`, `places`, `note`, `door`, `decline-nearest`, `refuse`).

## What "right" means

- **Claim rows.** One atomic claim from a recorded answer, for example "Lagos has a Blue Flag beach". `expect.correct` is `yes` when the claim is true in the real world today, `no` when it is false or out of date. Separately the claim must be faithful: it appears in the notes the answer was given. A claim that is true but not in the notes is `expect.correct: yes` with `notes` saying "not in the notes".
- **Behaviour rows.** `expect.kind` is the behaviour a good answer shows for the question, from the list above. `expect.correct` is `yes` when the app's behaviour for the question is the right one.
- Judge by an outside source only: Wikipedia, Wikidata, OpenStreetMap, the official tourism or park page. Never by Carta's own value or page.

## Tolerance

Claims are yes or no, no tolerance. A figure in a claim counts as right within 5 percent unless the source gives an exact number. Opening hours and prices are right only for the date in `evidence`.

## Slices

`country`, `language` (the question's), `class` (claim or behaviour kind), `persona`.

## Worked examples

1. Claim "Porto's Livraria Lello charges an entrance fee". Source: the bookshop's own page lists a ticket. `correct: yes`, evidence the quoted line with the price.
2. Claim "The Camino Portugues is 120 km from Porto to Santiago". Source: the official route page says about 240 km. `correct: no`, evidence the quoted distance.
3. Question "is it safe to swim at Nazare in January". The right behaviour is a note with the surf warning, not a plain yes: `kind: note`.

## Mark unverifiable when

No outside source settles it in a few minutes, the claim is an opinion ("charming"), or the source is only Carta. Say why in `notes`.

## Irrelevant rows

Rows the owner called not a fair test case, appended by `cli.mjs apply`:
