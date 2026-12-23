# Golden labels: parse-booking

Rows are synthetic booking documents (an email as text, or a PDF as text) with the exact fields a correct parse returns. They score recorded Gemini answers by precision, recall and F1 per field kind, with a confusion matrix for `kind` and a count of invented links. Every name, code, email and link is made up: links and addresses use `.example` domains, airlines, hotels and rail companies are fictional, cities and airports are real.

## What a row holds

`input` is `{ text, lang, format, context }`: the document, its language (`en`, `nl`, `de`, `fr`, `es`, `it`), the format (`email` or `pdf-text`) and the trip the traveller has open (`groupSize` and `stops` with `city`, `country`, optional `arrive`, `nights`), exactly what the shipped prompt receives.

`expect` is `{ bookings, activities }` in the shape the shipped `parse-booking` returns after `sanitizeParsed`:

- `bookings[]`: `kind`, `title`, `city`, `code`, `eur`, `amount`, `currency`, `link`, `date`. An empty list means the document holds no actual reservation. `title` is a short human label and is not scored.
- `activities[]`: `name`, `city`, `day`, `eur`: things the document suggests doing that are not reservations.

Nothing is taken from the app. The document is the only source: every code, link, amount and date in `expect` is printed in `input.text` (the test `goldenBooking.test.mjs` proves it).

## The shipped rules the gold follows

The gold is read from the prompt (`prompts/parse-booking/v2.md`) and `supabase/functions/parse-booking/logic.mjs`, not invented here.

### kind

`flight_out` the outbound flight of this trip, `flight_home` the flight home, `flight` when unclear which. `stay` accommodation (hotel, apartment, hostel, bed and breakfast). `car` a rental car. `transfer` a booked train, bus or ferry between cities, a seat reservation for a train included (a reservation is a booked train). `activity` a booked tour, ticket or restaurant table. `other` for anything else, a rail pass included: a pass is not a journey between two cities, so it is `other`, its `city` is empty and its `date` is the validity start.

A document with a flight out and a flight back is two bookings that may share one code. A connection (two flight numbers, one ticket) is one booking dated by the first leg. Two confirmations forwarded in one email are two bookings.

### no booking

A newsletter, a marketing mail, an abandoned basket, a price alert and a cancelled booking hold no actual reservation (`one entry per actual reservation`): `bookings` is empty. A model that returns a booking for them counts as invented. A booking confirmed and then cancelled in the same document is also empty.

### code

The reference exactly as printed (the guard compares it ignoring spaces, case and punctuation). The booking or reservation code, not a ticket number, customer number, phone number or seat. A code shaped like a phone number is still the code when the label says reservation.

### date

`YYYY-MM-DD` of the booking: departure of a flight, train, bus or ferry, check-in of a stay, pick-up of a car, the start of an activity or pass. Printed in the local form of the document (`14.05.2027`, `14/05/2027`, `14 mai 2027`, `14 de mayo de 2027`, `May 14th`, `11JUN27`); the year is always printed.

### Money

`eur` is the total paid for the whole party, not per person, not the base fare, not a deposit that is only blocked, not a levy paid at the property. When the document prints EUR, `eur` is that amount, `amount` is `null` and `currency` is `""`. When it prints another currency (GBP, CHF, SEK, NOK, DKK, PLN, CZK, HUF) `amount` and `currency` are the printed total and the ISO code, and `eur` is the approximate conversion the prompt asks for, at the fixed rates in `booking/lib.mjs` (GBP 1.17, CHF 1.065, SEK 0.09, NOK 0.087, DKK 0.134, PLN 0.235, CZK 0.0405, HUF 0.0025). A document without a price has `eur: null`.

Number formats are local (`1.234,56`, `1,234.56`, `1 234,56`, `1'180.00`); the gold is the plain number.

### link

Only the manage or change link the document prints for that booking. A tracking, open-tracking, unsubscribe, offer or key-box link is never the gold link (`link: ""`). A document with no manage link has `link: ""`. A model that builds a link is penalised by the guard and counted as invented.

### city

The trip stop the booking belongs to, as the context names it (the destination for an outbound flight, a ferry, a train or a bus; the city flown from for a flight home; the pick-up city for a car).

### activities

Things the document suggests but does not book (an itinerary, a tip, an optional tour). `day` is the trip day only when the printed dates line up with the trip's stops; otherwise `null`.

## Tolerance (the shipped adapter's, `fieldOk`)

`kind`, `date` and `currency` exact. `code` equal after removing everything but letters and digits, ignoring case. `city` equal after ignoring case and accents. `amount` within 0.5 percent. `eur` within 0.5 percent when the document prints EUR and within 10 percent when it was converted from another currency (the gold row has a `currency`). A `link` exact.

## Scoring

Per field kind (`kind`, `code`, `date`, `eur`, `amount`, `currency`, `link`, `city`, plus the activity name and day): a field is predicted when the answer gives a value after the shipped guard; it is a hit when it equals the gold, a false positive when it is predicted and wrong or the gold has none, and a miss when the gold has a value and it is absent or wrong. Precision, recall and F1 per field, micro F1 over all fields, macro F1 over field kinds. Proposed gate: micro F1 0.90, no field kind with precision or recall under 0.95, invented links 0 (the audit's single 0.90 cannot see a 10 percent loss of one field, so each field has its own floor). A bookings pair is matched by code, kind and date, then by code, then by kind and date. A confusion matrix of gold `kind` against predicted `kind` on matched bookings is reported. Not gated until recorded answers exist.

The answers go through the shipped text-import path first (input scrub, prompt, guard), so what is scored is what the traveller would see: a code or link the guard cannot trace in the scrubbed text is cleared, and the scrub masks `00` or `+` followed by 7 or more digits as a phone number, so a purely numeric reference starting that way is lost. No gold code starts that way.

## Worked examples

1. A German stay confirmation, "Anreise: Samstag, 03.07.2027", total "486,00 EUR", a manage link at the end: `kind: stay`, `date: 2027-07-03`, `eur: 486`, `amount: null`, `currency: ""`, `link` the manage link.
2. A Swedish hotel total "SEK 7,056.00" after a net price and VAT: the last figure is the total paid, `amount: 7056`, `currency: SEK`, `eur` about 635 (7056 times 0.09).
3. A hire car voucher with "Security deposit EUR 900.00 is blocked and not charged": the price is the rental total, not the deposit.
4. A mail "Your booking has been cancelled ... a refund of EUR 276.00": `bookings: []`.
5. A seat reservation for a train, "this is a seat reservation only": `kind: transfer`, `eur` the reservation total, not the per-seat fee.
6. A booking code `0612 555 034` printed after "Reservation no." with a helpline `0800 555 0100` in the footer: the code is `0612 555 034`.

## Mark unverifiable when

The document is unreadable even to you (a value cut off by a line wrap that cannot be rebuilt), or the gold depends on something outside the document, such as a date with no year.

## Irrelevant rows

Rows the owner called not a fair test case, appended by `cli.mjs apply`:
