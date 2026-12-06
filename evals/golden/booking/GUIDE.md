# Golden labels: parse-booking

Rows are booking documents (an email, a PDF text, a photo scan's text) with the fields a correct parse returns. They score recorded Gemini answers by precision, recall and F1 per field kind, and invented links.

## What "right" means

`input` holds `document` (the text, with personal data redacted) and `language`. `expect` holds the gold:

- `kind`: `flight`, `stay`, `train`, `activity` or `other`.
- `fields`: the values the document states, per kind. Stay: `name`, `check_in`, `check_out` (YYYY-MM-DD), `address`, `total` and `currency`. Flight: `from`, `to`, `depart` (local date and time), `flight_number`. Only values that are written in the document count: a field the document does not state is `null`, and a parse that fills it counts as an invention.
- `bookings`: the number of separate bookings in the document (a PDF can hold two).

Never take a value from the app. The document itself is the source: `source_url` points at where the document came from (a redacted original, or `synthetic` for a made-up one).

## Tolerance

Dates and times exact. Amounts exact to the cent; the currency exact. Names equal after ignoring case, accents and "Hotel" or "The" prefixes. Addresses equal on street, number and town.

## Slices

`country`, `language`, `class` (document type: confirmation email, e-ticket, scan, multi-booking), `tier` (real or synthetic redaction).

## Worked examples

1. A German stay confirmation, "Anreise 12.03.2027": `check_in: 2027-03-12`. Day first is the rule for this language.
2. A PDF with a flight and a hotel: `bookings: 2`, one `flight` and one `stay`.
3. A scan with a smudged total: `total: null` and `confidence: low`; a parse that guesses a number is an invention.

## Mark unverifiable when

The document is unreadable even to you, or the gold depends on information outside it.

## Irrelevant rows

Rows the owner called not a fair test case, appended by `cli.mjs apply`:
