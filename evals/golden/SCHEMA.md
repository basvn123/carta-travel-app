# Golden rows: the one format

Every golden set (Ask, prices, ranking, ratings, booking, recordings) uses this row format. The validator is `continent-app/scripts/eval/golden/lib/rows.mjs` (`validateRow`, `validateSet`, `guidelineSha`). The workflow behind it: section 5 of the 2026-11-19 eval audit (an LLM session drafts, the owner verifies a blind sample, agreement decides how far the draft is trusted).

## Layout

```
evals/golden/
  pins.json            { "<surface>": { version, heldout_sha256, rows } }
  RESULTS.md           the result file, for the admin page
  <surface>/
    GUIDE.md           what "right" means; ends with "## Irrelevant rows"
    set.json           { surface, version, about, rows }  dev rows only
    heldout.json       same shape, held-out rows only
    fields.json        optional: which fields the owner labels (see below)
    sheets/            owner check sheets and key files (committed, so apply works after a pull; the owner never opens the key)
  _selftest/           a 12-row fixture for the frame's own tests
```

Surfaces: `ask`, `prices`, `ranking`, `ratings`, `booking`, `recordings`. `CARTA_GOLDEN_DIR` points the code at another folder with this layout.

## A row

| Field | Type | Rule |
|---|---|---|
| `id` | string | unique across `set.json` and `heldout.json`; 8 or more characters if it is held-out (no code may name it) |
| `input` | object | what the feature is given |
| `expect` | object | the right answer |
| `source_url` | string or list | an outside source; empty only when `provenance` is `synthetic`; never the project's own data (hosts or paths containing `viantra`, `carta`, `app_data`, `continent-app/public`, `r2.dev`) |
| `evidence` | string | a quote or value read from that source; empty only for `synthetic` |
| `label` | enum | `draft`, `checked`, `verified`, `adjudicated`, `unverifiable` |
| `drafted_by` | string | for example `claude-code 2026-12-06` |
| `verified_by` | null or `owner` | set if and only if `label` is `verified` or `adjudicated` |
| `verified_on` | null or YYYY-MM-DD | same rule |
| `guideline_sha` | string | first 12 hex of the sha256 of the surface's `GUIDE.md`, taken over the bytes before the `## Irrelevant rows` heading (so a removed row does not make every other row stale). A stale sha is a warning |
| `split` | enum | `dev` (in `set.json`) or `heldout` (in `heldout.json`) |
| `provenance` | enum | `real`, `drafted`, `synthetic` |
| `slice` | object of strings | country, language, class, persona, tier: per surface |
| `why` | string | one line: "top-50 place", "failed 2026-11", "German traveller" |
| `relevance` | enum | `common`, `hard`, `edge`: target mix about 60, 30, 10; warns when common is under 45% or edge over 20% (sets of 10 rows or more) |
| `confidence` | optional enum | `low` or `normal`; `low` rows are over-sampled on check sheets |
| `disagrees_with_app` | optional boolean | the draft disagrees with the shipped value; over-sampled too. Never shown to the owner |
| `notes` | optional string | free text |
| `owner` | written by `apply` | `{ verdict, mode, values, correction?, note?, at, relabel_values? }`: the owner's own values, kept next to the draft. Only rows with `mode: "blind"` count toward agreement: on a verify sheet the owner saw the claim, so Right there verifies the row but is not an independent label |
| `owner_verdict` | written by `apply` | `wrong` when the owner disagreed |

## Line endings and hashes

`.gitattributes` keeps `*.json` and `*.md` as LF and leaves `*.csv` as written. The held-out pin, the guideline sha and `set_sha256` are also taken over text with CRLF turned into LF, so a Windows checkout with autocrlf still matches the pin. Sheets are `;` separated by default (Excel in a Dutch or Belgian locale); `apply` detects `;` or `,` from the header.

## Which fields the owner labels

`rows.mjs` has a default per surface (`DEFAULT_FIELDS`): the label field and how it is compared. A category field uses Cohen's kappa; a number uses a tolerance (`{ kind: 'number', rel: 0.15 }` or `{ abs: 1 }`) and a Wilson 95% interval. A surface's own `fields.json` (`{ "label": "expect.x", "fields": { "expect.x": { "kind": "category", "values": [...] } } }`) overrides the default, so the wave that fills a surface can change it without touching code.

## Held-out

`heldout.json` holds 20 to 25 percent of each set, stratified by slice. `pins.json` pins its sha256 and a version. The test `tests/goldenFrame.test.mjs` fails when `heldout.json` changes without a version bump, and when any file under `continent-app/src`, `continent-app/functions`, `prompts` or `supabase/functions` names a held-out id. Held-out rows are scored and reported, never tuned on. Change them only with `cli.mjs split`, `pin` or `apply`: those bump the version.
