# Golden labels: place and stay prices

Rows hold a real, dated price quote for a town, so the price engine is scored on how far it is from the outside world, not on whether it agrees with itself. The set has 59 towns (60 chosen; Florence has no usable quote yet) and three measures per town: a double room per night, a hostel dorm bed per night and food per person per day. A measure with no quote is skipped, never invented.

## Why the rows count as `provenance: real`

Every row is a real, dated market quote read from an outside page (Booking.com, Budget Your Trip, Numbeo, Kayak, Price of Travel, tourist boards, newspaper surveys) on 2026-12-06, 2026-12-07 or a date the page states. The quote is a measurement of the market, not a drafted guess about what the app should answer. For beds the label (`low`, `typical`, `high`) is the quote's own range. **Food labels are derived**: no page shows food per person per day, so each food row is built from the real, dated meal prices of a Numbeo-style page with one formula (see "The one food formula"); a food row whose evidence has no meal prices is marked `derived` and is low confidence. What is drafted is the choice of which quote stands for a town and the conversion to euro, done by one rule ("One rate per currency"); the owner checks a sample on a sheet. The app's value is what is scored and is never a label.

## What "right" means

`input` names the town (`place_id`, `name`, `iso2`), the `measure` and the party (`people`: 2 for a double room, 1 for a dorm bed and for food). `expect` holds the quote:

- `low`, `typical`, `high`: the range the source shows, in euro. `typical` is the middle of what the source says; `low` and `high` bracket normal variation (area, season). Either end may be `null` when the source gives only one point.
- `unit`: `EUR per night` (a double room for 2 adults, or one dorm bed) or `EUR per person per day` (food).
- `quote_date`: the day the source showed the price (YYYY-MM-DD).
- `stay_dates`: a named stay date (for example "mid-July 2026 test date") or "average, year" for a whole-year average.
- `basis`: what the figure is. For a double room it is the quote's `kind` (for example "3-star hotel double"); for food, how the per-day figure was built (for example "2.5 x inexpensive meal, Numbeo").

A right quote:

1. is dated within 12 months of the run (older goes stale: refresh it or mark it `unverifiable`);
2. is a whole-year average, or names its stay date, so the season is known;
3. for a double room, is the total per night for 2 people including taxes and fees, not a per-person "from" price;
4. is converted to euro with the one dated rate of its currency (table below), written in the evidence; a figure that cannot be put on that rate, or a currency with no dated rate, is flagged `currency approximate` (`fx_approx`) and the row is `confidence: low`;
5. comes from a page the drafter read. A figure from a search snippet or from memory is not a read source: the row is `confidence: low` and the owner looks at it first.

Never use Carta's or Viantra's own price as a source.

## The strongest quote kind

A booking-site median for named stay dates is the strongest quote kind for a bed: a real search on Booking.com, read in a browser on 2026-12-07, 2 nights in May 2027 (2027-05-12 to 2027-05-14) and in August 2027 (2027-08-11 to 2027-08-13), the first 20 results, prices per night in EUR (a dorm search uses the hostel filter with 1 adult and keeps dorm beds; a double uses the 3-star filter with 2 adults). The label is `low` = the lower of the two monthly medians, `high` = the higher, `typical` = their mean. The row is `confidence: normal` when both months kept 8 or more results, else `low` with a thin-supply note. The signed-in browser may show member (Genius) prices, and Booking's default order is ranked, not a random sample. The prices can include or exclude city tax depending on the country: a quote, not an invoice. 13 bed rows are labelled this way (`evals/golden/prices/source/booking-quotes.json`).

## One rate per currency

One rate per currency, written once in `continent-app/scripts/eval/golden/prices/convert.mjs` (`RATES`) and used for every converted row; units of the currency per 1 EUR. Dated rates (from the drafts, 2026-12-04 to 2026-12-06): USD 1.0801, GBP 0.8341, PLN 4.449 (Banque de France parity 2026-12-04); RON 5.351, RSD 117.65, MKD 61.53, CZK 24.4, HUF 369 (the ratio the Numbeo page itself shows on its update date); BAM 1.95583 (fixed peg); DKK 7.46 (peg). No dated rate in the drafts, so approximate and flagged: CHF 0.9346, SEK 11.0, NOK 11.7, ISK 145, ALL 96. The builder recomputes every USD or GBP figure that traces to a source amount in its evidence on this rate; a row it cannot trace (and whose rate was not the dated one) is flagged `currency approximate`.

## The one food formula

Per person per day, from the meal prices a Numbeo-style page shows (inexpensive restaurant meal with its range, mid-range meal for two): typical = 2.5 x the inexpensive meal (two restaurant meals and a light breakfast); low = 2.5 x the meal's range low (2 x the meal when the page shows no range); high = 1.5 x the meal + 0.5 x the mid-range meal for two (3 x the meal when none is shown); converted at the one rate and rounded to whole euro. Every food row whose evidence shows the meal prices is recomputed with it, so food error is comparable across towns. A food row without meal prices (a Budget Your Trip traveller-reported spend, a drafter estimate) keeps the drafter's figure, is marked `derived`, low confidence, and is flagged `food derived` in the error file and listed in the README.

## Tolerances

- A figure is **in range** when the app value lies inside [`low`, `high`], but never a range narrower than `typical` plus or minus 25%. When `low` or `high` is `null`, or the quote is a point (`low` = `typical` = `high`), the range is `typical` plus or minus 25% (flagged `range assumed`). A range narrower than that on either side (for example two close monthly medians) is widened to it (flagged `range widened`).
- The error is the absolute percentage error against `typical`: `|app - typical| / typical`.
- Metrics: median absolute percentage error (MdAPE) and the in-range share, overall and by measure, tier, bed quality and class. The headline is the in-range share of measured beds (higher is better).
- Proposed gate (audit): MdAPE 25% or less and in-range 70% or more for measured beds. Not gated until the owner has checked 20 rows on a sheet.
- A town where the app shows no figure is reported as `missing`, never scored as 0.

## Tier: the price level of the country

`tier` is the country's price level for restaurants and hotels, from the Eurostat price level index buckets. High: CH, NO, IS, DK, IE, LU, FI, SE, GB, NL, FR, BE, AT, DE. Low: PL, HU, RO, BG, RS, BA, MK, AL, ME, XK, MD, LT. Everything else is mid. 20 towns each.

## Which figure the app shows (the mapping)

The adapter (`continent-app/scripts/eval/golden/adapters/golden-prices.mjs`, helper `prices/app-values.mjs`) asks the app's own price engine, the same call the screens use, on the current wire:

- **Double room** (2 adults): `priceDays` in `continent-app/src/lib/price/priceDay.js` with the default request (`DEFAULT_PRICE_REQUEST`, `request.js`: 2 adults, year average, 7 nights) at the stay tier closest to the quote's `kind`; the figure is the line `stayEur` (per person per night) times 2 seats. Mapping, first match wins: `private room` gives `private`; `budget hotel range` and `2 to 3 star` give `hotel2`; everything else (3-star, 3 to 4 star, all stars, mid-range, average, median) gives `hotel3`. The same figure at the default stay tier (`home`, an entire place) is stored next to it as `app_default`, for information; it is not scored.
- **Dorm bed**: the same call with one adult and tier `dorm`; the figure is `stayEur`.
- **Food** (changed 2026-12-24): like against like (`foodLikeQuote`). A quote on the one food formula is 2.5 inexpensive meals, so the app's own `meal_cheap_eur` goes through the same formula. A traveller's reported spend on meals is held against the app's food day without drinks and nights out. Before, the app's whole food and drink day (`foodBreakdown(dest, DEFAULT_PRICE_REQUEST, 1).total`, with a drink a day and a night out a week) was held against a quote for meals alone; that older number stays in the report as `food_whole_day`.
- **Named months** (2026-12-24): a bed quote for named dates (`stay_dates`) is held against the app's price for those months, read from the stays wire when it is there; the year's average stays in the report as `measured_beds_year_average`.
- A tier the town cannot price (the engine falls back to another tier: `tierFallback`) counts as `missing`, not as the fallback figure.

The quote's season may differ from the app's year average; the report lists it as a caveat.

## Worked examples

1. **Budapest, dorm bed.** Budget Your Trip: average dorm bed USD 19, 45 hostels, undated average page; converted at the one USD rate, 1.0801 per EUR (2026-12-04) = 17.6 EUR; every Budget Your Trip dorm row in the set is on that rate. Row: `low 15, typical 18, high 30`, `stay_dates: average`. The page was not fetched (snippet), so `confidence: low`. An app figure of 14 EUR is 22% under typical and outside the range.
2. **Budapest, double room.** Price of Travel, 2026-04-07: a 3-star hotel for two at USD 105 a night on a mid-July test date = 97.2 EUR. Only one dated high-season point, so `high` equals `typical`. An app figure of 80 EUR is inside [64, 97] although the quote date is high season: the report counts it in range and the season note stays.
3. **Budapest, food.** Numbeo, last updated 2026-12-06: inexpensive meal 4,500 HUF (3,500-7,379), mid-range meal for two 20,000 HUF, at 369 HUF per EUR. The one formula gives `low 24, typical 30, high 45` (2.5 x 3,500, 2.5 x 4,500, 1.5 x 4,500 + 0.5 x 20,000, all over 369). The owner checks the formula on a sample, not each town.

## Mark `unverifiable` when

The source shows no price for the date or the town, only a "from" price with no date, a rate that cannot be checked, a quote older than 12 months, a different town, or only Carta shows the place. One listing alone is allowed but set `confidence: low`.

## Irrelevant rows

Rows the owner called not a fair test case, appended by `cli.mjs apply`:
