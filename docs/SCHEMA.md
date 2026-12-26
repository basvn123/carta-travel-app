# app_data schema

Live master: `meta.schema_version` = 20. The `Schema vN` sections further down
are the additive changelog of layers (their numbering ran ahead of the meta
field; treat the sections as history, `meta.schema_version` as the contract).

CI reads this file. The version on the line above and the "Wire contract" table
at the end are checked against the shipped `public/app_data.json` by
`continent-app/scripts/ci/check-contract.mjs` (T082), so a renamed, added or
dropped top-level field fails the build until the table says so.

The pipeline and the React app share one contract. A trip is priced three ways,
all from real data:

1. **Getting there**, either the cheapest Ryanair round-trip for the chosen
   dates, OR (for destinations within `max_drive_km` road km of home and road-
   reachable) the fuel + tolls to drive there and back. The app lets you switch
   between the two; the map can be re-priced for either mode.
2. **Accommodation**, an Airbnb entire-home nightly estimate, adjusted for
   season, length-of-stay discount, and the cleaning + service fees a traveller
   actually pays.
3. **On-the-ground**, the user's lifestyle (dinners, casual meals, fast food,
   bar drinks, club nights, coffees, self-catered days) priced at the
   destination's real local rates.

A fourth layer, **a car at the destination**, is added when a destination needs
one (`local_transport.car_needed`) AND you arrive by plane: an economy rental,
scaled by nights and group size. If you drove there, you already have a car, so
no rental is added.

`run_pipeline.py` (the orchestrator, driving the scripts in `pipeline/`) writes
`app_data.json`; `continent-app/scripts/sync-data.mjs` splits it for the wire and
the app reads it via `runtime_pricing.js`. Cost data originally came from
notebook `03_costs` (Numbeo anchors + Eurostat PLI) and accommodation from
`03b_accommodation` (Inside Airbnb anchors + Eurostat PLI); those v1 notebooks
are archived in `archive/execution-2026-11-11:archive/notebooks/`. Since schema v18 (T530-T536) the live
accommodation path is `pipeline/stays/` (see "Schema v18" below).

## app_data.json

```jsonc
{
  "meta": {
    "generated_at": "ISO-8601",
    "schema_version": 7,
    "currency": "EUR",
    "origins": ["BRU", "CRL"],
    "home_city": "Brussels",
    "home": { "lat": 50.8466, "lon": 4.3528 },
    "start_date": "2026-05-12",
    "end_date": "2026-08-31",
    "categories": ["city", "beach", ...],   // controlled vocabulary, for filters
    "defaults": {
      "group_size": 7,
      "trip_length_days": 7,
      "baggage": "priority_10kg",
      "lifestyle": {                          // per person; lifestyle slider starts
        "dinners_per_week": 5,
        "lunches_per_week": 4,
        "fastfood_per_week": 2,
        "drinks_per_week": 7,
        "club_nights_per_week": 1,
        "coffees_per_day": 1,
        "self_catered_days_per_week": 2
      }
    },
    "baggage_options": {
      "small":         { "label": "Small cabin (free)", "per_direction_eur": 0.0 },
      "priority_10kg": { "label": "10 kg priority",      "per_direction_eur": 25.0 },
      "checked_20kg":  { "label": "20 kg checked",       "per_direction_eur": 42.0 }
    },
    "cost_basket": {                          // item -> human label
      "meal_mid_eur":    "mid-range restaurant meal, per person",
      "meal_cheap_eur":  "inexpensive restaurant meal, per person",
      "fastfood_eur":    "fast food / street meal (McMeal combo)",
      "drink_out_eur":   "domestic draught beer 0.5L at a bar",
      "cocktail_eur":    "club / premium drink (~imported beer x 2.4)",
      "coffee_eur":      "cappuccino",
      "grocery_day_eur": "one person, one day of self-catering groceries",
      "club_entry_eur":  "nightclub cover charge (estimate)"
    },
    "cost_validation": { "overall_mae_pct": 17.9, "per_item_mae_pct": {...} },
    "stays": {                                // v18: bed prices (pipeline/stays)
      "v": 1, "built": "2026-11-02T05:41:10Z",
      "url": "https://data.carta-europetravel.com/data/stays-live/v1/",  // monthly refresh
      "fees": { "service_fee_pct": 14, "cleaning_fee_frac_of_night": 0.5,
                "weekly_discount_pct": 8, "min_nights_for_weekly": 7 },  // Airbnb, entire place
      "tiers": ["dorm", "private", "room", "home", "hotel2", "hotel3", "hotel4", "hotel5"]
    },
    "car_model": {                            // drive-vs-fly + rental parameters
      "consumption_l_per_100km": 6.5,         // compact car, mixed driving
      "fuel_price_eur_per_l": 1.81,           // EU-27 average petrol, fallback
      "fuel_price_by_iso2": { "BE": 1.91, "FR": 2.16, ... },  // petrol EUR/L per country
      "road_detour_factor": 1.3,              // road km / straight-line km
      "toll_eur_per_100km": 2.2,              // motorway toll / vignette allowance
      "avg_speed_kmh": 90,                    // for the drive-time estimate
      "car_capacity": 4,                      // seats per car (fuel & rental split)
      "max_drive_km": 3500,                   // offer driving to any road-connected European destination
      "rental_eur_per_day_by_iso2": { "PT": 28, ... }, // economy rental/day per country
      "rental_eur_per_day_default": 42,
      "rental_weekly_discount_pct": 15.0      // rentals of 7+ days
    },
    "n_destinations": 450,
    "is_mock": false
  },
  "destinations": {
    "<id>": {
      "id": "MAD",
      "tier": "airport",            // "airport" | "gem"
      "iata": "MAD",                // null for gems
      "city": "Madrid",
      "country": "Spain",
      "iso2": "ES",
      "lat": 40.4168,              // for airport tier this is the AIRPORT
      "lon": -3.7038,
      "city_lat": 40.4165,          // v13: actual city centre. For gems == lat/lon;
      "city_lon": -3.7026,          //   for airport tier the median of its POIs (the
                                    //   airport can be 90 km out, e.g. Stockholm/Skavsta).
                                    //   Use for "distance to the town" (day-trip advice,
                                    //   day-planner map centring, POI radii), not fares.
      "categories": ["city", "art"],
      "tags": [],
      "blurb": null,
      "no_ryanair_route": false,
      "anchor_airport": "MAD",      // Ryanair-served airport used for fares; null if none
      "routes": {
        "<origin>": {               // one per origin (BRU, CRL) that has fares
          "anchor_airport": "MAD",
          "ground_transport_one_way_eur": 0,    // gems only; 0 for airports
          "ground_transport_minutes": 0,        // gems only; 0 for airports
          "outbound_fare": { "2026-06-07": 29.99, ... },  // date -> cheapest EUR (daily)
          "return_fare":   { "2026-06-07": 29.99, ... },  // date -> cheapest EUR (daily)
          "fare_model": "interpolated_monthly_cheapest"   // see meta.flight_model
        }
      },
      "costs": {                    // per-person local prices (EUR); null if unknown
        "meal_mid_eur": 25.0,
        "meal_cheap_eur": 15.0,
        "fastfood_eur": 10.0,
        "drink_out_eur": 3.0,
        "cocktail_eur": 7.7,
        "coffee_eur": 2.12,
        "grocery_day_eur": 11.62,
        "club_entry_eur": 9.76,
        "level": "region",          // "city" | "region" | "country" (see Food price model v2)
        "price_source": "carta_food_v2",  // older data: numbeo_city | numbeo_direct | pli_scaled
        "drivers": {"inc": 1.03, "tour": 1.04, "size": 1.03, "rcpt": 0.99},  // optional
        "n_rcpt": 312,              // optional: matched shop prices within 15 km
        "city": "Porto"             // level "city" only: whose measured basket
      },
      "accommodation": {            // v18 bed prices (EUR, annual medians); absent if none
        "beds": {
          "dorm": 26,                    // one hostel bed, per person
          "private": 71,                 // hostel or guesthouse private double, per room
          "bnb_room": 64,                // Airbnb private room, per room
          "bnb_home": { "2": 98, "4": 113, "6": 143, "8": 161 },  // entire place by sleepers
          "hotel2": 66, "hotel3": 84, "hotel4": 115, "hotel5": 190  // double room by star
        },
        "q": "measured",                 // measured | nearby | modelled (best of the beds)
        "captured": "2026-10-21",        // newest observation behind the figures
        "supply": { "hostel": true, "hotel": true, "hotel5": true, "bnb": true },
        "neighbourhoods": [              // Inside Airbnb medians, towns with 300+ listings
          { "name": "Oia", "night_eur": 320, "cap": 4, "n": 200 }
        ]
      },
      "local_transport": {          // "do I need a car here?" (category estimate)
        "car_needed": false,             // true -> a rental is added when you fly in
        "transit_quality": "excellent",  // excellent | good | limited | poor
        "reason": "Compact and well served by public transport, skip the car.",
        "rental_eur_per_day": 48,        // economy rental/day for this country
        "road_connected": true           // false for islands / sea-separated (no drive option)
      },
      "beauty": {                   // schema v9 "Beauty Index" (beauty_layer.py)
        "score": 5.2,                    // 0-10 composite (display)
        "gems": 3,                       // 1-5, dataset quantiles (meta.beauty_model.gem_cutoffs)
        "unesco": true,                  // a WHS within ~60 km (powers the UNESCO filter)
        "top_beach": false,              // strong, well-flagged beach (Top-beaches filter)
        "components": { "heritage": 0.96, "nature": 0.0, "iconic": 0.12, "beach": 0.0 }
      },
      "image": {                    // schema v10 (harvest_images.py), null if none
        "url": "https://upload.wikimedia.org/.../900px-...jpg",  // sized hero (~900px)
        "hires": "https://upload.wikimedia.org/.../...jpg",      // full-res original
        "credit": "Bruges",              // Wikipedia article title
        "page": "https://en.wikipedia.org/wiki/Bruges",          // attribution link
        "source": "wikipedia"
      },
      "activities": {               // schema v10 (harvest_activities.py), null if none
        "source": "wikivoyage",          // opentripmap | wikivoyage | wikipedia_geosearch
        "items": [                       // up to 8 real named attractions
          { "name": "Grote Markt", "kind": "Square" },
          { "name": "Groeninge Museum", "kind": "Museum", "link": "https://..." }
        ],
        "items_full": [                  // schema v11, OpenTripMap-sourced dests ONLY;
                                          // absent otherwise. Up to 40 sights + up to 12
                                          // "get active" POIs, WITH coordinates, Day
                                          // Planner's pool for day-by-day assignment and
                                          // map pins. Falls back to `items` (name-only,
                                          // no coordinates) when this key is missing.
          {
            "name": "Grote Markt", "kind": "Square", "lat": 51.208, "lon": 3.225,
            "rate": 3,                    // v15.1 (2026-08): recalibrated composite
                                          // significance 0..3 (score_significance.py):
                                          // pageviews + Wikidata sitelinks/heritage +
                                          // Wikivoyage See/Do listings + old-rate prior,
                                          // blended per-dest/catalogue percentile, local
                                          // quota (~top 12% = 3, next ~28% = 2). Was
                                          // raw OTM importance before v15.1. Drives the
                                          // Day planner's must-see gradation.
            "dup": true,                  // v15.1: near-duplicate of a richer entry in
                                          // this list (dedupe_pois.py). Kept in place so
                                          // saved-plan indices stay valid; scoring quotas
                                          // and exports skip it. (optional)
            "noise": 1,                   // v15.1: commercial noise demoted by
                                          // normalize_poi_kinds.py; rate forced 0. (optional)
            "heritage": true,             // v12: on a cultural-heritage register (optional)
            "active": true,               // v12: "get active" POI (sport/amusements/natural;
                                          // optional, sights omit it)
            "img": "https://upload.wikimedia.org/...400px-...jpg",  // v12: Wikipedia thumb
            "desc": "Central square of Bruges",                      // v12: one-line summary
            "wiki": "https://en.wikipedia.org/wiki/...",             // v12: article link
                                          // img/desc/wiki only when the POI name resolves to
                                          // a Wikipedia article within 30 km (top 24 sights
                                          // + all actives are attempted; see enrich())
            "pop": 1370                   // v12.1: avg daily Wikipedia pageviews over the
                                          // last 12 months (int, enrich_activities.py).
                                          // Only on items with a resolved article. The Day
                                          // planner orders same-rate sights by this fame
                                          // signal (must-see tier, deck ranking).
          }
        ]
      }
    }
  }
}
```

## How the app prices a trip

- **Flights (plane mode):** look up `outbound_fare[departDate]` +
  `return_fare[returnDate]` for the cheapest origin, add round-trip baggage,
  multiply by group size.
- **Airport transfer:** when the flight lands at an `anchor_airport` rather than
  the destination itself (curated gems, and auto-anchored places, see below),
  `ground_transport_one_way_eur` is a per-person one-way bus/shuttle fare. The app
  has it in no total since 2026-12-22 (K1, owner notes 86 and 87). It is 0 for
  destinations you fly straight into.
- **Driving (car mode):** only when `road_connected` and the road distance
  (`haversine(home, dest) * road_detour_factor`) is `<= max_drive_km`. Number of
  cars = `ceil(group / car_capacity)`. Cost = `cars * 2*road_km *
  (consumption/100) * fuel_price[iso2]` (fuel) `+ cars * 2*road_km/100 *
  toll_per_100km` (tolls). No baggage, no per-person multiply, it is already a
  group total. Drive time = `road_km / avg_speed_kmh`.
- **Rental at the destination:** added only in plane mode when
  `local_transport.car_needed`. Cost = `cars * nights * rental_eur_per_day[iso2]`,
  with `rental_weekly_discount_pct` off for stays of 7+ nights. In car mode you
  brought your own car, so this is skipped.
- **Accommodation (per person):** start from `per_person_night_eur`, scale by the
  depart-month `seasonality`, apply the weekly discount when
  `nights >= min_nights_for_weekly`, add the per-booking `cleaning_per_person_eur`,
  then add `service_fee_pct` on the subtotal:
  `((per_person_night*season*N*los) + cleaning) * (1 + service_fee_pct/100)`,
  then multiply by group size.
- **On-the-ground (per person):** for a trip of `N` nights (`weeks = N/7`):
  `dinners_per_week*weeks*meal_mid + lunches_per_week*weeks*meal_cheap +
  fastfood_per_week*weeks*fastfood + drinks_per_week*weeks*drink_out +
  club_nights_per_week*weeks*(club_entry + 3*cocktail) + coffees_per_day*N*coffee +
  self_catered_days_per_week*weeks*grocery_day`, then multiply by group size.
  (A club night = cover charge + 3 premium drinks.)
- **Total** = flights + accommodation + on-the-ground. The map shows this; the
  detail panel breaks it down; Skyscanner verifies the flight.

## Flight data provenance (legacy notebook 02_flights, now archive/execution-2026-11-11:archive/notebooks/, + fix_data.py)

- The Ryanair harvest (`02_flights`) stored the **cheapest fare per calendar
  month** per route (~4 anchor dates). `fix_data.py` then **densifies** this into
  a daily calendar: each day is linearly interpolated between the real
  monthly-cheapest anchors (anchor days keep their exact API price), with a small
  weekend uplift on filled days, and past dates dropped. So every served route
  prices on any chosen date. `meta.flight_model` records the method and every
  touched route carries `fare_model: "interpolated_monthly_cheapest"`. To replace
  these with true daily API fares, re-run `02_flights` with a full per-day walk.
- `no_ryanair_route` is True only for destinations reachable by **neither** a
  Ryanair flight **nor** a drive (road_connected and within `max_drive_km`).
- **Auto-anchored destinations (`apply_airport_anchors.py`):** places with no
  Ryanair route that are not drivable but sit within 50 km of a served airport
  (and are not islands), i.e. that airport basically *is* the city's airport
  (Venice Marco Polo/Treviso, Rome Ciampino/Fiumicino), are given that airport's
  fare calendar plus an estimated transfer (`anchor_airport`,
  `ground_transport_one_way_eur` from ~0.15 EUR/road-km, floored 10 / capped 60).
  Such dests are flagged `anchor_estimated: true` and `no_ryanair_route: false`.
  Idempotent: a re-run resets prior auto-anchors first. Everything farther stays
  `no_ryanair_route: true`, the app still shows those, flagged unreachable via
  Ryanair (muted map dot + a separate list section), it just doesn't price them.

## Food price model v2 (T513, `pipeline/apply_food_prices.py`)

Replaces the 90 copied baskets with a price per place, rolled to the latest
month. Run monthly by `run_pipeline.py --only food` (harvest, then apply, ~1 min,
no keys). `price = country base x local tilt`.

- **Country base.** The June 2026 country basket (`cache/costs.json`) where it was
  measured (24 countries, `meta.food_country[cc].anchor = "measured"`); else a Europe
  reference price x the Eurostat price level of the item's category (`modelled`, 5);
  blended by geometric mean with what the country's measured cities imply once their
  own tilt is divided out (`city-anchored`, 8: AT, BG, CZ, DK, EE, FI, HR, RS); else the
  June basket (`legacy`: microstates and Moldova). Every base is rolled from
  its period to the latest month by the local HICP (ECOICOP 2: CP111 eating out, CP011
  food) through the monthly euro exchange rate.
- **Local tilt** (`costs.drivers`, product capped to 0.80 to 1.60): regional income per
  head (NUTS3, elasticity 0.15 eating out, 0.08 chains, 0.05 groceries), tourist pressure
  (the curated `apply_tourist_premium.PREMIUM_TIERS`, else +4% / +8% eating out in the
  top 15% / 5% of NUTS3 regions by tourist nights per km2), town size (GeoNames), and
  for groceries the Open Food Facts Open Prices matched-product index within 15 km
  (needs 40 prices, shrunk by n / (n + 80)). A driver equal to 1 is left out.
- **Measured cities.** A place within 15 km of one of the 25 measured cities (the 22
  June baskets plus Vienna, Prague and Split from `fix_data.py`, which had written them
  onto whole countries) keeps that city's prices, rolled forward, untilted (`level:
  "city"`, `costs.city`); items the city never measured come from its country.
- **`level`**: `region` when any driver moved the price, `country` when none did, `city`
  as above.
- **Meta.** `meta.food_model` (version, `asof` month, Europe reference prices,
  elasticities, sources, validation: leave-one-country-out error per item and the
  measured-city check) and `meta.food_country` (country base per item plus its anchor).
- **Inputs.** `cache/food_price_inputs.json` (Eurostat price levels, HICP, FX, NUTS3 income;
  the Open Prices shop index), from `pipeline/harvest_food_prices.py`.
- **Rollback.** The first apply saves the blocks it replaces to
  `cache/food_prices_pre_v2.<folder>_<file>.json`; `apply_food_prices.py --restore` puts
  them back exactly.
- `apply_tourist_premium.py` still runs in `lodging`, but only bumps `level == "country"`
  blocks. A curated place always has a tourism driver, so it is never `country` here
  and is never bumped twice.

## Cost data provenance (legacy notebook 03_costs, now archive/execution-2026-11-11:archive/notebooks/)

- Real **Numbeo** euro prices for **23 anchor countries + 22 cities** (June 2026,
  cached in `cache/numbeo_raw.json`), covering 6 dining/drink items per location.
- `cocktail_eur` (= imported beer x 2.4) and `club_entry_eur` (Belgium-anchored,
  PLI-scaled) are estimates, Numbeo has no direct item; see `meta.estimated_items`.
- Long-tail countries are scaled from the Belgium baseline by **Eurostat 2024
  Price Level Indices** (restaurants & hotels for dining/drinks, food for
  groceries). The notebook validates the scaling against the Numbeo anchors and
  records the per-item error in `meta.cost_validation` (meals ~15-20%; cafe/bar
  items noisier). Anchored countries and cities use real prices directly.
- Collection note: the June 2026 harvest was cut short by a Numbeo IP rate-limit
  (reset ~2026-07-01); re-run the collection agents after that to replace any
  remaining PLI-scaled locations with real anchors in `numbeo_raw.json`.
- `fix_data.py` corrected the three most-affected estimated countries against live
  Numbeo (Austria=Vienna, Croatia=Split, Czechia=Prague, June 2026), promoting
  them from `pli_scaled` to `numbeo_direct`. Czechia had been the most off (cheap
  meal +49%, beer +35%). 37 long-tail locations remain `pli_scaled`.

## Accommodation provenance (legacy notebook 03b_accommodation, now archive/execution-2026-11-11:archive/notebooks/)

- Real **Inside Airbnb** listing-level medians (CC-BY 4.0, captured June 2026) for
  ~30 European cities, filtered to entire homes and capacity-matched, then divided
  by capacity to a per-person nightly. Used directly for covered cities/countries.
- Long-tail countries are scaled from the Belgium baseline by the **Eurostat 2024
  restaurants & hotels PLI** (closest official lodging proxy). Validated against
  the anchors; error recorded in `meta.accommodation_validation` (~17%).
- Five accuracy adjustments make the figure match real checkout prices: median
  (not mean), capacity-matched per person, summer seasonality, a weekly discount,
  and the cleaning + service fees. Season/discount/fees live in
  `meta.accommodation_model` and are applied at runtime. Refresh the anchors with
  the `compute_anchor_from_csv` helper in `03b_accommodation` on a fresh download.

---

## Schema v14 (added 2026-07-14)

Four layers on top of v13; every one has an `apply_*.py` and is idempotent.

### 1. Traveller rating, `dest.rating` (rating_layer.py + apply_rating_layer.py)

Rewritten for rating v5 (T762); the section described rating_v2 until then.

```jsonc
"rating": {
  "score": 9.6,                  // 0-10, one decimal, absolute
  "tier": 3,                     // OLD cutoffs 8.7 / 7.8 / 6.9 ("Worth the journey",
  "label": "Worth the journey",  //   "a detour", "a visit"), kept until the app moves (T763)
  "hidden_gem": false,           // rated high with low fame for its class, or a curated gem
  "confidence": "curated",       // curated (hand appeal) | rubric (rubric appeal) | estimated
  "fame": 4029,                  // avg daily Wikipedia pageviews (hidden_gem only, never the score)
  "components": { "beauty": 0.53, "highlights": 0.575, "acclaim": 1, "appeal": 1 },
                                 // highlights holds depth D since T759 (renamed in R4)
  "source": "v5.0-r3",           // config/rating.json version
  "band": "exceptional",         // v19: exceptional >= 9.0 | excellent >= 8.3 | very_good >= 7.6
                                 //   | good >= 6.9 | pleasant >= 6.0 | null
  "why": "Ancient capital ...",  // v19: the English reason (hand, else rubric); the other
                                 //   five languages are lazy files, see Schema v19
  "class_rank": { "class": "metro", "pct": 99, "scope": "europe", "top": 2 }
                                 // v19; `top` (E11, additive, absent before the first run) is the n of
                                 //   "Top n%": the share of the class scoring at least as high, rounded
                                 //   up. `pct` gives a tie its best position: never print it as "top n%"
}
```

Formula v5 (T759, Roadmap 2.10b rating v5): Q = 0.60 appeal + 0.15 beauty +
0.15 depth + 0.10 recognition, each 0 to 10, read through a frozen per-class
curve. Appeal is the hand score (`app_data/curated_appeal.json`), else the
rubric score (`app_data/rubric_appeal.json`); a place with neither is
`estimated` and capped at 8.9. Every weight, cutoff and cap lives in
`continent-app/config/rating.json`; every measured breakpoint in the frozen
`reports/rating_reference_v5.json`. Fame never moves the score.
Multi-airport cities hold ONE row; the other airports carry `gateway_of`.

### 2. Per-country tolls, `dest.driving_toll` (toll_layer.py + apply_toll_layer.py)

Replaces the flat 2.2 EUR/100 km: the home->destination corridor is sampled
along the great circle, classified per country (Natural Earth 50m polygons in
`cache/ne_50m_admin0.geojson`), and priced with real 2026 rates, France ~8,
Italy ~6.5 EUR/100 km, vignettes (AT/CH/SI/CZ/SK/HU/RO/BG) once per trip, plus
fixed crossings (Brenner, Tauern, Storebaelt, Oresund). Stored round-trip PER
CAR: `{ toll_rt_eur, vignettes_eur, crossings_eur, total_rt_eur, countries,
vignettes[], crossings[], source }`. `runtime_pricing.drivingEstimate()`
prefers it (exposes `toll_notes` for the detail panel) and falls back to the
flat rate when absent; `transport.js` per-leg car costs use the per-country
rates of the leg's endpoints and now multiply by cars needed.
`meta.car_model.toll_model` holds the tables.

### 3. Tourist premium, `costs.tourist_premium` / `accommodation.tourist_premium`
(apply_tourist_premium.py)

~57 curated honeypots (Santorini, Amalfi, Venice, Zermatt, Ibiza, Hallstatt...)
get a three-tier markup over their country basket, extreme +40% dining /
+45% lodging, high +25%, mild +12% (groceries move half as much), applied
ONLY while the block still carries `level: "country"`; real city data wins and
strips it. Originals live under `premium_base`, so reruns recompute cleanly.
`meta.tourist_premium_model` documents tiers and sources.

### 4. Real city anchors + occupancy (harvest_accommodation.py +
apply_accommodation_anchors.py)

Every Inside Airbnb city/region snapshot currently published (June-2026,
CC BY 4.0) is harvested - ~40 anchors across ~32 datasets. Booking.com was
evaluated and rejected as a source: no public API, ToS forbid scraping,
Cloudflare/AWS-WAF enforcement, Inside Airbnb covers the same need legitimately.
`accommodation.n_listings`/`captured` record provenance.

The harvest v2 is specific on three axes, all stored per destination (optional
fields, runtime falls back cleanly when absent):
- **where** each anchor is a real listing-level median for that city/island;
  `apply_accommodation_anchors.py` assigns it ONLY to destinations that sit on the
  city (<= 20 km of its centre, `inside_airbnb_city`, `level: "city"`). A town that
  merely sits near a covered city is NOT given that city's rate - borrowing a
  neighbour's number is the same fake-specificity as copying it; those keep the
  honest country/PLI(+pop) estimate instead.
- **when** `accommodation.seasonality` is that city's OWN 12-month curve, derived
  from its review history (`reviews.csv`; Inside Airbnb dropped forward prices from
  `calendar.csv`, so the monthly review histogram - real stays, no booking-curve
  bias - is the signal, damped to a price-like amplitude), overriding the one
  global summer curve, so Santorini's steep peak and Berlin's flat one differ.
- **what** `accommodation.capacity_buckets` are OBSERVED whole-home nightlies per
  group size (2..8), replacing the modelled occupancy^0.55 curve when present;
  `accommodation.neighbourhoods` carry per-neighbourhood medians (city matches).

### 4b. Long-tail settlement tier (apply_longtail_granularity.py)

Markets with no Inside Airbnb coverage (PL, HR, Nordics, Baltics, Balkans...)
keep a country median / PLI estimate. There is no open sub-national lodging-price
dataset, so within-country variation is added from the one honest signal present
- `dest.geonames.population`: a gentle, capped (+-15%) tier multiplier (metro
+15% ... village -12%) applied ONLY to `level: "country"` blocks, recorded as
`settlement_tier`/`pop_factor`, source suffixed `+pop`, base stashed under
`longtail_base` for idempotent reruns. Modelled, not measured, and marked so.

## Schema v15, non-Wikipedia data sources (added 2026-07-16)

Two independent open datasets now sit alongside the Wikipedia / Wikivoyage /
OpenTripMap pipeline (`harvest_osm_wikidata.py`, since superseded and moved to
`archive/`; idempotent + resumable via
`cache/osm_wikidata.json`). `meta.data_sources` records provenance/licence.

### 1. OpenStreetMap (Overpass API), thin-POI top-up
Destinations whose `activities.items_full` had `< 6` POIs (OpenTripMap/Wikivoyage
covered them barely, e.g. Gallipoli 0, Kerry 0) are topped up with real OSM POIs
(tourism=attraction|viewpoint|museum, historic=castle|monument|ruins|
archaeological_site, natural=beach|peak|cave, waterway=waterfall, leisure=
nature_reserve). Each added item carries `lat`/`lon` and `src: "osm"`, `rate`
capped at 2 (never the OTM-only rate-3 "must see" tier); a POI OSM has linked to
Wikidata/Wikipedia is ranked first. `activities.osm_filled` counts the top-up.
Licence: ODbL 1.0, (c) OpenStreetMap contributors.

### 2. Wikidata (Special:EntityData), independent notability signal
`dest.wikidata = { qid, sitelinks, heritage, protected, image_p18, source }`
(added to the 2026-07c gem batch). `sitelinks` (count of language Wikipedias) is
a fame proxy that does NOT depend on pageviews, a cross-check for the rating
layer's fame component; `heritage` (P1435) / `protected` (P3018) validate the
beauty layer's UNESCO/heritage signals; `image_p18` is an independent image
backstop. Licence: CC0 1.0.

### v15 catalogue additions
43 new gems (2026-07c batch, `new_gems_2026_07c.json` + `add_appeal_2026_07c.py`)
took the catalogue from 685 -> 728: 12 beaches/coast (Lefkada, Bol/Zlatni Rat,
Tarifa, Vieste, Villasimius, La Maddalena, Sagres, Comporta, Ios, Carvoeiro,
Gallipoli, Otranto), 15 nature/walks (Snowdonia, Brecon Beacons, Peak District,
Yorkshire Dales, Dartmoor, Cairngorms, Loch Lomond, Ordesa, Camargue, Kranjska
Gora, Titisee, Transfagarasan, Jurassic Coast, Samaria Gorge, Preikestolen,
Millau) and 16 towns (Malbork, Bacharach, Aachen, Vicenza, Padua, Parma,
Chartres, Figueres, Peniscola, Trento, Portovenere, Langhe, Bergamo Alta,
Erfurt, Potsdam). All carry image, activities, beauty, rating, tolls, costs.

---

`meta.accommodation_model` also gains `occupancy_exponent: 0.55` +
`occupancy_ref_capacity: 4`: whole-home prices grow ~capacity^0.55, so the
runtime rescales the stored 4-sleeper per-person nightly to the real group
(x1.37 for a couple, x0.78 for seven), fixes couples paying for half a house.

Day planner (client-side, dayDraft.js): `poiScore()` = rate + heritage +
Wikipedia presence + log-scaled `pop` (now filled on 6,294 POIs); the
"Must see" shelf keeps only the top ~18% (max 8) of rate-3 sights, and every
"Must see" badge uses `isMustSee()` (rate 3 AND corroborating evidence)
instead of the old rate>=3, which had badged 57% of all POIs.

Pipeline order (updated; scripts live in `pipeline/`, run from the repo root -
`run_pipeline.py` automates the scheduled subset):
    apply_car_layer -> apply_airport_anchors -> apply_airport_categories
    -> apply_beauty_layer -> harvest_pageviews -> apply_rating_layer
    -> apply_toll_layer -> harvest_accommodation -> apply_accommodation_anchors
    -> apply_tourist_premium -> harvest_hostelworld + harvest_hotels_liteapi
    -> apply_stay_tiers -> enrich_activities apply -> sync-data (build)

## Stay tiers (added 2026-07-28): hostels + hotels beside the Airbnb anchor

`accommodation.tiers` (see the destination schema above) lets a traveller pick
how expensive to sleep: dorm bed, private hostel room, entire place (the
classic anchor), 3-star or 4/5-star hotel. Two new harvesters feed it:

- `harvest_hostelworld.py` - Hostelworld Partner API (affiliate credentials in
  `HW_CONSUMER_KEY`/`HW_CONSUMER_SECRET`; apply at partners.hostelworld.com).
  Per city, 4 date probes spread over the year; median per-property cheapest
  dorm (HOSTEL) and cheapest private (HOSTEL+GUESTHOUSE), de-seasoned into an
  annual figure. -> `cache/hostel_city_anchors.json`
- `harvest_hotels_liteapi.py` - LiteAPI v3 (`LITEAPI_KEY`, self-service at
  liteapi.travel; picked after Amadeus Self-Service shut down 2026-07-17).
  Star-rated hotel list per city, then 4 rate probes for a 2-adult double;
  medians per star bucket (3.0-3.5 vs 4.0-5.0). -> `cache/hotel_city_anchors.json`
- `apply_stay_tiers.py` assigns anchors city-only (<=20 km, no regional
  borrowing, same rule as the Airbnb anchors) onto `accommodation.tiers` of
  both app_data targets. Idempotent (strips old tiers first). REFUSES
  src="fixture" anchors unless `--allow-fixtures` (dev chain:
  `pipeline/oneoff/make_stay_fixtures.py` -> `harvest_* --fixtures`).

Runtime (`runtime_pricing.js`): `choices.stay_tier` ('home' default, URL param
`st`). Dorms price per bed; private/hotel rooms are doubles, ceil(g/2) rooms
split across the group. Non-home tiers keep the seasonality curve but charge
no cleaning fee, no service fee and no weekly discount. A tier with no
measurement falls back to the entire-home price with `tier_fallback: true`,
surfaced in the breakdown ("no measured dorm price here"). Booking links
follow the tier: Hostelworld search (dorm/private), KAYAK hotels (hotel
tiers), Airbnb (home).

## Schema v16, bathing-water quality (added 2026-07-18)

A third independent open data layer (`harvest_bathing_water.py`), from the
European Environment Agency's WISE Bathing Water Quality database (Bathing
Water Directive 2006/7/EC), the official Excellent/Good/Sufficient/Poor
classification of ~22,000 EU + EEA bathing sites (coastal, lake and river),
pulled from the EEA discomap ArcGIS REST service (2025 season, cached in
`cache/eea_bathing_water.json`). Idempotent + resumable; re-download with
`--refresh`. `meta.data_sources.eea_bathing_water` records provenance.

For every destination within `radius_km` (15 km) of one or more official sites:

```jsonc
"bathing_water": {
  "rating": "Excellent",        // median Directive class of the nearby sites (headline)
  "excellent_pct": 89,          // share of nearby sites rated Excellent (latest season)
  "n_sites": 19,                // classified bathing sites inside the radius
  "counts": { "Excellent": 17, "Good": 2 },   // per-class tallies (zeros dropped)
  "water_types": ["Coastal"],   // any of Coastal / Lake / River / Transitional
  "nearest": {                  // closest classified site (a "which beach" hint)
    "name": "PLAYA DE LA BARCELONETA PM1",   // EEA name, ALL CAPS, title-cased in the UI
    "class": "Good", "dist_km": 1.0, "type": "Coastal",
    "profile": "https://..."    // national bathing-water profile deep link (may be null)
  },
  "trend": "improving",         // vs three seasons earlier: improving | stable | declining
  "radius_km": 15, "year": 2025, "source": "eea_wise_2025"
}
```

898 destinations carry a block (inland cities near no official site get none).
The data is attached to all of them, but the UI only SHOWS it for swim-relevant
places (`swimRelevant()` in `components/WaterQualityBadge.jsx`, categories
beach/coast/island/lake/surf/diving/sailing/fjord), so an inland city near a
new river bathing site (e.g. the Seine at Paris) does not get a scary pill.
`WaterQualityBadge` renders the colour-coded pill in the DetailPanel rating row
(labelled) and the ResultsList sub-row (icon-only); `knownForFacts` adds a
"Water quality" fact row. Class words use the official Directive translations
(`water.*` i18n keys, 6 languages). `useDestinationSearch` copies
`bathing_water` onto the priced row so the list badge can read it.

Pipeline: run `harvest_bathing_water.py` any time after the catalogue is built
(it only reads coords), then `npm run data` / dev / build ships it.

## Schema v17, regional crowding / tourism density (added 2026-07-18)

The JRC European Tourism Dashboard's Tourism Density indicator
(`harvest_tourism_density.py`), from two official Eurostat open sources:

- `tour_occ_nin3`, nights spent at tourist accommodation per NUTS 3 region
  (Eurostat JSON API; latest available year per region, cached in
  `cache/eurostat_nights_nuts3.json`).
- GISCO NUTS 3 2021 boundaries (1:10M GeoJSON, `cache/nuts3_2021.geojson`) -
  used for point-in-polygon (shapely STRtree) AND to compute each region's land
  area with a spherical-polygon formula (no projection dependency).

density = nights / area_km2; regions ranked into four tiers by the log-density
distribution (25/50/75 percentiles). Each destination is placed in its NUTS 3
region by point-in-polygon (with a small nearest-region fallback for coastal
points just outside the generalised boundary):

```jsonc
"crowding": {
  "nights_per_km2": 5343,       // regional tourism density (int)
  "tier": 3,                    // 0 quiet | 1 moderate | 2 busy | 3 crowded
  "label": "Crowded",
  "nuts3": "ES511",             // region code
  "region": "Barcelona",        // region name
  "year": 2024,                 // reference year of the nights figure
  "source": "jrc_eurostat_nuts3"
}
```

1389 destinations carry a block. `meta.crowding_model` holds the tier cutoffs.
**UK destinations get no block**, the UK stopped reporting tourism nights to
Eurostat post-Brexit (honest gap, not faked). NUTS 3 is province-level, so a
famous village in a large rural province can read lower than it feels (e.g.
Hallstatt = Busy, not Crowded), inherent to regional data.

UI: the place page facts row (`browse/DestinationPage.jsx`, `crowdFor` in
`lib/crowdMonth.js`) and the `knownForFacts` "Crowds" row; the old header
pill (`components/CrowdingBadge.jsx`) was deleted by T1163. i18n `crowd.*` keys, 6 languages.
`useDestinationSearch` copies `crowding` onto the priced row.

Pairs with (but is independent of) `rating.hidden_gem` (fame-based) and the
curated `tourist_premium` honeypots: crowding is an objective regional measure.

## POI expansion, lifting the 52-cap (built 2026-07-18, apply pending)

`activities.items_full` is capped at 52 (40 OpenTripMap sights + 12 active).
Measured, that truncates a real 3-9x of available sightseeing POIs (Barcelona
52 -> 465 net-new named OSM POIs, Rome 475). Two harvesters were built to lift
it; both keep the sightseeing taxonomy only (no restaurants/shops), cap OSM/
Overture rate at 2 (never the rate-3 must-see tier), and dedup vs existing
items_full by folded name. No UI work needed, existing items_full consumers
(day-planner pins, DetailPanel) just get more entries.

- `harvest_pois_osm.py` (superseded by the Overture path, moved to `archive/`),
  per-destination Overpass (node-only, explicit historic
  values; the catch-all `[historic]` + ways times out in cities). Fine for a few
  hundred dests; does NOT scale to the full 24k catalogue (ban risk).
- `harvest_pois_overture.py`, THE scalable path. `extract` runs one DuckDB
  query over the Overture Maps places GeoParquet (release 2026-06-17.0) for the
  Europe bbox, sightseeing categories + named + confidence>=0.5, to
  `cache/overture_pois_eu.parquet` (807,130 POIs, 26 MB, done). `assign` KD-tree
  matches every dest to POIs within 5 km, merges to a 150 cap. Adds
  `items_full[].src: "overture"` and `activities.overture_added`. Needs
  duckdb + scipy.

APPLY IS DEFERRED: a concurrent session expanded the catalogue (1570 -> 24803
GeoNames dests) mid-session and re-patches app_data.json. Run the real
`python harvest_pois_overture.py assign` + `npm run data` only once that
harvest is finished, or it will be clobbered.

## Flight prices (T511 to T518, added 2026-10-21)

This replaces "Fare provenance, contract A" (2026-08-05) and "Flight-cost
input" (T058, T267, T273). T511 removed the per-origin fare slices
(`public/fares/<ORIGIN>.json`), the master `data.fares` table, the
`e_out`/`e_ret` estimate bands and every reader of them; the old contract is
in git history and in the Execution reports. Flight prices are now Google
Flights' prices, read by Carta's own Worker and published to R2. None of
these files is in `public/`; the app reads them from the data host
(`src/lib/flights/flightData.js`).

### Route list (T512)

`pipeline/flights/build_routes.py`, the monthly `flight_routes` task in
`run_pipeline.py`. Sources: Eurostat `avia_par_{cc}` (monthly passenger
flights per airport pair, CC BY 4.0) and OurAirports (public domain) for
ICAO to IATA and airport positions. A pair is kept when it has at least 4
departures in at least 2 of the last 12 months; the return direction is
filled in (the UK stopped reporting after 2019); partners outside Europe are
dropped.

- `data/flights/_routes.json`: `{ built, through, reporters, source, routes:
  { ORIGIN: { DEST: monthMask } } }`, one entry per one-way route, where
  `monthMask` is a 12-bit mask of the calendar months it flies (bit 0 =
  January, 4095 = all year) and `through` is the last Eurostat month used.
  Uploaded to R2 `carta/data/flights/_routes.json`, where the sweep Worker
  reads it.
- `data/flights/_airports.json`: per IATA code `name`, `city`, `country`,
  `lat`, `lon`. `continent-app/scripts/sync-data.mjs` reads it for the origin
  picker (`meta.origins`).

### Per-airport price file (T514)

Written hourly by the `flight-sweep` Worker to R2 `data/flights/{IATA}.json`,
one file per home airport, both directions:

```jsonc
{
  "v": 1,
  "from": "BRU",                 // the home airport
  "checked": "2026-10-21T21:07:00Z", // when the file was published
  "to": {                        // home -> DEST
    "<DEST>": {
      "2026-11-18": [87, "VY", "21:55", "23:59", 0, 29355847, "n"]
    }
  },
  "back": { "<DEST>": { } },     // DEST -> home, same shape
  "none": {                      // days Google itself says have no flight
    "to": { "<DEST>": { "2026-11-19": [29355847, "n"] } },
    "back": { }
  }
}
```

Per day: `[price, airline, dep, arr, stops, checkedMinute, tier]`, the cheapest
flight's price on Google Flights (EUR, one adult, one way), the airline's
IATA code, local departure and arrival, the number of stops and the minute
it was checked (minutes since 1970). `tier` is how far ahead the day was at
that check (`n` to 14 days, `f` to 104, `l` past it); a file from before
2026-12-24 has none. With `E4` new it sets how long a fare lives
(`flights.max_age_days`), except within 14 days of the day; with `E4` old the
date alone does. A no-flight day uses the tier with either value.
A missing date was not checked, or the check failed. `none` holds the days
with proof that nothing flies: Google's page then offers other days or
airports and names no airport to change at (`provenNone`,
`workers/shared/flightSearch.mjs`); they age by their tier. A plain `null` among the fares is from before that proof existed and
reads as not checked. Writer: `workers/flight-sweep/src/publish.mjs`.

`data/flights/_index.json`: `{ checked, origins: { IATA: n }, airlines:
{ code: { name, logo } } }`, the airports that have a file and every airline
the sweep has seen. `data/airlines/{code}.png` is the airline's logo, copied
once from Google's 70 px logos.

### Live search (T515)

`continent-app/functions/api/flights.js`: `GET /api/flights?o=&d=&date=`
returns every flight of that day for one route, cached at the edge for one
hour; 502 when Google refuses the search or its page comes back empty
without proof that nothing flies that day. Two marks appear only when they
hold: `partial: true`, Google had not finished the list, so the fares are real
but none sets a price; `selfTransfer: n`, a fare on separate tickets below
every normal one, in euro, which no screen shows yet.

### What the app shows (T517, T518)

Per direction, the first that exists wins:

1. A fare the traveller typed in (`ownFlight`, `ownLegs` in the planner),
   shown as theirs.
2. In the trip planner, the live search for the exact day, filtered by the
   chosen hours (any, morning, afternoon, evening).
3. The sweep's price for the same day; on pages priced at the app's dates,
   the nearest day within 3 days, and the flight then shows its own date.
4. Nothing.

A price checked more than 3 days ago is never shown. A flight price is
Google Flights' figure, not Carta's estimate, so it carries no tilde; it
always shows the airline, the times, when it was checked and a link to
Google Flights with "prices may have changed". Bag fees per airline (10 kg
cabin, 20 kg checked, `src/lib/flights/bagFees.js`) are Carta's estimates and
carry the tilde and "est.". The airport transfers are in no price (K1,
2026-12-22).

## Explore completeness, routes and peaks (T630, added 2026-10-23)

Additive only: no key renamed or removed. Every key below is absent, not null,
when the pass has nothing to say, and the app shows the shared placeholder
(`components/NotYet.jsx`) for an absent one. "Awaiting run" means the code is
written and a pipeline run has not filled the wire yet.

| Layer | Key | Where | Source | State |
|---|---|---|---|---|
| trails | `sac_scale` | country row `trips[]` | relation tag, else worst member way (`grade_parts.sac_worst`), `export_wire.sac_scale_of` | awaiting run |
| trails | `technique` `{worst, share}` | detail | OSM `hiking_technique` on member ways, worst wins, `way_tags.py` | awaiting run |
| trails | `exposure` `{worst, share}` | detail | OSM `hiking_exposure`, same pattern | awaiting run |
| trails | `sac_segments` `[[from_m, to_m, "T2"]]` | detail | member ways with `sac_scale`, run length coded, positions approximate (member order) | awaiting run |
| trails | `transit` `{rail, bus, ferry}` | country row | stub, `pipeline/field_stubs/t630_routes.py` | stub |
| trails | `duration_min` | row and detail | DIN 33466 (`elevation.py:duration_min_din33466`: 4 km/h, 300 m/h up, 500 m/h down, the smaller of flat and vertical time counted half), with `elevation.duration_rule` | live |
| trails | `f.d` | country row and detail, inside `f` | days the walk takes, only when 2 or more: DIN 33466 hours, one day up to 10 h, else 6 h stages (`pipeline/trails/difficulty.py`, `export_wire.days_of_trip`, T1092); the app prints "Long" for it when `f.g` is moderate or easier | awaiting run |
| trails | `src_name` | country row and detail | the relation's own `name` tag (any script, at most 64 characters), only when more than a symbol, a code or a board number differs from `name`; `name` itself is now `names.wire_name()` (network prefix folded, Cyrillic and Greek transliterated, 72 characters or whole places up to 120), T1092, D7 | awaiting run |
| trails | `img` `{u, w, h, lic, by?, licUrl?, page?}` | country row, inside the card | the hero photograph with the credit it owes: `lic` the Commons licence (only CC0, CC BY, CC BY-SA, public domain ship, `photo_licence.reusable`), `by` the photographer (absent on CC0 and public domain), `licUrl` the licence text, `page` the Commons file page; `export_wire.card_img` (T1093). The detail file's `images[]` keep `author`, `license`, `license_url`, `page`. The contract check `validateTrailImages` rejects a disallowed licence, a named-licence photo with no `by`, and a half-rebuilt wire | awaiting run |
| cycling | `rt` `loop` / `out_back` / `point` | country card and detail | `export_cycling.route_shape`, from the line (roundtrip=yes stays `loop`) | awaiting run |
| cycling | `dur.min`, `dur.rule` = `flat18_climb10` | card and detail | house rule, 18 km/h plus 10 min per 100 m of climb | live |
| mountains | `slopeDeg` | full row | `terrain.easiest_slope`, steepest stretch of the gentlest side; the app warns over 30 | awaiting run |
| mountains | `huts[]` `{name, kind, m, beds, open, phone, web, email, ele}` | full row | OSM tourism=alpine_hut / wilderness_hut near the summit, `enrich_peaks.hut_record` | awaiting run |
| mountains | `rangeRank` `{n, h, p}` | full and stub rows | rank by height and prominence within `range`, across countries, `peak_index.range_ranks` | awaiting run |
| mountains | `lift.price`, `lift.hours` | full row | stub | stub |

Pace multipliers, break time, average grade and the SAC T-grade mapping are
applied in the app (`src/lib/routeEffort.js`) on the stored base time. The app
never recomputes DIN 33466.

## Served data split (added 2026-07-12)

The master `app_data/app_data.json` is unchanged, but `continent-app/scripts/sync-data.mjs`
now splits it for the wire at dev/build time:

- `public/app_data.json`: core dataset; `activities.items_full` and `image.hires` removed
- `public/activities_full.json`: `{ destinationId: items_full }`, lazy-fetched by the Day planner
- `public/country_insights.json`: copy of `app_data/country_insights.json` (schema v1):
  `{ generated_at, schema_version, countries: { <Country Name>: { iso2, currency, languages,
  budget_level, daily_budget_eur:[lo,hi], best_months, best_time_note, rail{operator,url,note},
  bus{operators,url,note}, driving{side,vignette,tolls,warnings,car_recommended_for,car_not_needed_in},
  must_see:[{name,region,why}], insights:[..], food:[..], events:[..], sources:[..] } } }`

## Ask Carta search wires (T551, added 2026-10-22)

Written by `pipeline/ask_index_layer.py` (run_pipeline task `ask_index`) and,
for `bm25.json`, `continent-app/scripts/build-ask-bm25.mjs`, into
`public/search/ask/`. Read by the Ask Carta box in the browser (passages,
BM25) and by the Pages Function `functions/api/ask.js` (model and vectors,
through `functions/_lib/askEmbed.js` and `askScore.js`). Built data, not
committed (`.gitignore`); `public/search` is in `R2_TIER`, so the files move
to the data host with the other search wires when `VITE_DATA_BASE` is set.
This is not part of the CI wire contract below, which pins `app_data.json`.

| Wire | Shape |
|---|---|
| `search/ask/manifest.json` | `{version: 1, model, dims, built, catalogue: {file, generated_at, schema_version}, sources: {<src>: {n, passages, i8, b1}}, model_files: {vocab, emb, scale}, bm25: {file, fields, boost, sources, n, bytes, gzip, options, server: {<src>: "bm25-<src>.json"}}}`. `catalogue` is the `app_data.json` meta the index was read from (T1206); `bm25.server` lists the server BM25 indexes (T1141) |
| `search/ask/passages-<src>.json` | `{source, rows: [[pid, destId or null, text, payload]]}`; pid `<src>:<id>`, unique within the file (T1206: the layer folders' `top.json` and `index.json` are not read, and a sight whose name has no Latin letters gets `x-` plus a short hash of the name); text 1 to 3 sentences, at most 300 characters, no em or en dashes; payload `{cc, kind, m: [best months], tags, ref: {type, id}, name}`, for `lexicon` `{slot, value, lang}` |
| `search/ask/vectors-<src>.i8` | n x D int8, row order of the passages: each row L2-normalised, x127, rounded |
| `search/ask/vectors-<src>.b1` | n x D/8 bytes: sign bits, dimension i at byte i>>3, bit i&7 |
| `search/ask/model/vocab.json` | `{version, type: "unigram", model, dims, unk_id, normalizer: [steps], metaspace: {replacement, prepend}, max_tokens, pieces: [...], scores: [...]}`: the pruned tokenizer |
| `search/ask/model/emb.i8` | vocab x D int8, one row per piece: the row / its max absolute value x127 |
| `search/ask/model/scale.f32` | vocab float32 little endian: each row's max absolute value |
| `search/ask/bm25.json` | MiniSearch `toJSON()`; id = pid, fields name, tags, text, stores `cc` (the passage's country code, T1141, so the browser filters on country); load with `ASK_BM25_OPTIONS` from `functions/_lib/askTerms.js`. The browser downloads it whole: over 400 KB gzip with every source it covers `dest` and `lexicon` only (`manifest.bm25.sources`) |
| `search/ask/bm25-<src>.json` | T1141: one server index per source in `SPARSE_SOURCES` of `functions/_lib/askSparse.js` (today `beach`, `lake`, `peak`), same MiniSearch shape and options as `bm25.json`, written by `build-ask-bm25.mjs` and listed in `manifest.bm25.server`. Read by `/api/ask` only, never downloaded by the browser, so no gzip budget |
| `search/ask/lexicon.json` | input, not output: `{version, phrases: [[phrase, lang, slot, value]]}` (T552), indexed as the `lexicon` source when present |

Sources (one adapter each in `SOURCES`): `dest` (every destination: city,
country, blurb or dossier intro, categories, Wikivoyage lead), `highlight`
(dossier highlights with a fact, up to eight per destination), `sight`
(activity items not already a highlight), `trail` (published trails),
`journey` (the curated weeks), `beach`, `lake`, `peak` (the layer files),
`country` (`country_insights.json`), `lexicon`. `ref.type` is what a hit
opens: `dest` for dest, highlight and sight; otherwise `trail`, `journey`,
`beach`, `lake`, `peak` or `country`. `destId` is the destination a hit
belongs to or is nearest (same country, 25 km; 40 km for a journey), or
null.

`GET /api/ask` (T554, T1141) takes `q` (the question), `src`, `cc`, `d`,
`u` and `b`: `b` is the question's English BM25 words
(`src/lib/ask/query.js`, at most 200 characters), searched over the server
indexes of `manifest.bm25.server` with the same `cc` and `d` filters. The
answer is `{v, hits: {<src>: [[pid, destId, score, text, name]]}, sparse:
{<src>: [same rows]}, lex: [[word, slot, value, score]]}`; `sparse` holds
the BM25 hits per server source and is empty without `b` or without the
server indexes.

Staleness (T1206, ROADMAP E2 item 4): `continent-app/scripts/check-ask-index.mjs`
fails when `manifest.catalogue.generated_at` is older than the
`meta.generated_at` of the `app_data.json` on the wire (a manifest without
`catalogue` is compared by its `built` time), and `build-ask-bm25.mjs` runs
the same check before it builds, so the `ask_index` task stops on a stale
index.

## Explore completeness, climate, lakes and beaches (T631, added 2026-10-23)

Additive keys only: nothing is renamed or removed, `schema_version` is not
bumped, and the CI contract table below is unchanged (only top-level
`app_data` keys are pinned there). Every key below is optional. The app reads
each with absence tolerated and shows the shared placeholder
(`components/NotYet.jsx`) where it is missing. All of the pipeline code is
written and compiled but NOT run: the "after" coverage of these keys is 0%
until the named step runs.

### Destination climate (`dest.climate`)

The existing tuple `m` (twelve `[t_high, t_low, precip_mm, comfort]`) and
`best` are untouched. Three parallel keys sit beside them.

| Master key (`app_data/app_data.json`) | Wire key (compact, `sync-data.mjs`) | Meaning | Written by |
|---|---|---|---|
| `climate.rain_days` | `climate.rd` | 12 numbers: mean days per calendar month with at least 1 mm (NASA POWER daily PRECTOTCORR, 2001 to 2020) | `harvest_climate_power.py --daily`, then `apply_climate.py` |
| `climate.wind_ms` | `climate.wind` | 12 numbers: mean 10 m wind in m/s (WS10M); the app shows km/h | same |
| `climate.elev_m` | `climate.elev` | ground elevation in metres the temperatures are lapse corrected to (Copernicus DEM via Open-Meteo, `cache/climate_elevations.json`, 3,868 of 3,868) | `apply_climate.py` |
| `climate.heat` | `climate.heat` | optional (D20): month numbers (1 to 12) whose mean daytime high is at or above `when.heat` `extreme_c` | `heat_fire.py` (reads `months` on the master, `m` on a wire) |
| `climate.fire` | `climate.fire` | optional (D20): wildfire danger months, from `cache/fire_fwi.json` FWI when present, else the dry-heat proxy | `heat_fire.py` |
| `climate.risk` | `climate.risk` | optional (D20): `{src, fire_basis, asof}`, where the two lists came from | `heat_fire.py` |

`harvest_climate_power.py --daily` keeps only the twelve monthly aggregates
per destination in `cache/climate_power_daily.json` (resumable) and folds them
into `cache/climate.json`. Run order: `harvest_climate_power.py` (existing),
`harvest_climate_power.py --daily`, `apply_climate.py`, `sync-data.mjs`.

Temperature at altitude is derived in the app (`lib/waterFacts.js
altitudeSeries`), not stored: the valley `m` series minus 6.5 C per 1,000 m
over the difference between the highest mapped peak in the dossier
(`around.mountains[].elev_m`) and `climate.elev`. It needs `climate.elev`, so
it appears after the `apply_climate.py` run, and only where the peak is at
least 150 m above or below the town. It is labelled as derived on the sheet.

NASA POWER has no sunshine duration (only `ALLSKY_SFC_SW_DWN` radiation), so
sunshine hours are a stub (`climate.sun_h`, `pipeline/field_stubs/t631_water.py`).

### Lakes (`public/lakes/{CC}.json`)

| Key | Meaning | Written by |
|---|---|---|
| `water.zones` | `[{n, q, km}]` up to 12 EEA bathing sites on the lake: name, class, km from the lake centre, nearest first. `water.class` is kept as the headline | `enrich_lakes.join_bathing` stores `lake["water"]["zones"]`, `export_lakes.zones_of` exports it. Needs a lake re-enrich, then an export |
| `sports` | water sport codes mapped on or at the shore, in the order windsurfing, sailing, water_ski, canoe, rowing, scuba_diving, surfing, fishing, swimming. From the `sport` counts the Overpass context sweep already caches in `lake["context"]` (`enrich_lakes.py` CONTEXT_CLAUSES), nothing new is fetched | `export_lakes.watersports_of` |
| `ferry` | `{stops: n}` ferry terminals found by the sweep. Counts only; line names are a stub (`ferry.lines`) | `export_lakes.ferry_of` |
| `beaches` | `[{id, n, km}]` up to 8 published beaches marked `inland` within `shore_radius_km(lake) + 0.5` km of the lake centre, nearest first, same country. Distances are from the lake centre. No lake polygon reaches the export, so this is a circle of the same area, not the shore | `export_lakes.beaches_around`, reads `public/beaches/{CC}.json`; run the beach export before the lake export |

Kept as is and shown: `size.areaKm2` (93.1%), `size.depthM` (33.1%), `swim.temps`
(99.8%, a CHELSA model, `swim.est` true), `swim.rule` (100%, 84.3% not
"unknown"), `hazards` (31.8% non-empty), `water.class` (55.0%), the `ferry` tag
in `services` (6.1%).

### Beaches (`public/beaches/{CC}.json`)

All from the OSM tags the harvest keeps on every beach (`osm_tags`) and the
proximity context (`enrich_beaches.py` CONTEXT_CLAUSES). Each key is omitted
when the source says nothing; absence means unknown, never "no".

| Key | Values | Source |
|---|---|---|
| `fee` | `free` (fee=no), `paid` (fee=yes), `mixed` (leisure=beach_resort, or fee=no on a beach_resort) | `export_beaches.access_model` |
| `dog` | `yes`, `leash`, `no`, `seasonal` | OSM `dog`, `export_beaches.dog_rule` |
| `shade` | `yes` (shade=yes, trees, natural, partial), `no` | OSM `shade`, `export_beaches.shade_of` |
| `operator` | string, 80 characters at most | OSM `operator` |
| `pool` | `true` | context bucket `swimming_pool` (leisure=swimming_pool added to the existing leisure clause, plus water_park) |
| `kidsPool` | `true` | context bucket `kids_pool`: a swimming pool whose `pool=` value or name says children |
| `rentals` | `true` | context bucket `sunbed_rental`: a new Overpass clause, `rental` matching umbrella, sunbed, sun_lounger, deckchair or beach |
| `sst` | 12 numbers | input key on an enriched beach; `v2_fields` forwards it to the wire as `sea_temp` (T1097) |

The context buckets only exist after `enrich_beaches.py` re-runs its Overpass
context pass (two extra lookups per batch), then `export_beaches.py`.
Lifeguard (`lifeguard: true`, 5.8%), `surface` (57.5%), `services` toilets
16.1%, showers 9.3%, food 19.6% and `water` (82.6%) are existing keys.

### Derived in the app, not stored

Water shoes (from `surface`: pebble, shingle, rock, gravel give yes, sand and
fineGravel give no, everything else nothing), the audience tags (family from
`bestFor` families, quiet from `bestFor` seclusion, dog friendly from `dog`;
luxury is a stub), and the slippery-rock warning on trails (SAC T2 or harder
via `sac_scale`, or `f.hl` containing `gorge`, with at least 1 mm of rain in the
next three MET Norway forecast days at the trailhead; nothing is shown when the
forecast is unavailable).

### Field stubs

Fields with a slot on the sheet and no source are listed in
`pipeline/field_stubs/t631_water.py` (sunshine hours, lake wind profile and
thermal winds, water temperature for beaches and destinations, ferry line
names, water sport zones, lake lifeguards, swimming bans, currents, lido prices,
surface at the water entry, walk from pier and centre, luxury audience, gorge
flag). `python pipeline/field_stubs/report.py` lists them.

## Wire contract, checked in CI (T082, machine-readable since T1133)

The contract for `public/app_data.json` is `docs/wire.schema.json`, one
machine-readable file (JSON Schema 2020-12 subset). It lists every top-level
`meta` and `destination` key with its type, range or enum and its presence,
and it goes deeper where a wrong shape has broken a screen before (`rating`,
`rating.class_rank`, `taste` and its twelve likes). It sits here beside this
file because three readers share it and none of them owns it:

- the pipeline writers: `pipeline/wire_contract.py` is called from
  `pipeline_io.atomic_write_json` (and from the three image fixers that write
  the wire directly) before every write of `continent-app/public/app_data.json`.
  A payload that breaks the schema raises `WireContractError`, naming each
  field path, and the file on disk is left as it was. The pipeline checks
  shape only: no unknown key, no wrong type.
- the app sync: `continent-app/scripts/sync-data.mjs` checks the core payload
  the same way before it writes `public/`, and stops with the field path.
- the CI gate: `continent-app/scripts/ci/contract.mjs` (`validateAppData`) and
  `check-contract.mjs`, in `npm run ci` and `.github/workflows/schema-contract.yml`,
  add the presence half on the real catalogue: a `meta` key must be present, a
  `destination` key marked `every` must be on every record (its value may be
  null where the schema allows it), and one marked `some` must be on at least
  one record. They also hold the relations a schema cannot say (an id matches
  its key, a city's `gateways` point back at it, every rated record has a
  `taste`).

Both interpreters, `pipeline/wire_contract.py` and
`continent-app/src/lib/wireSchema.js`, word each problem the same way, so a
seeded bad value fails `pytest tests/test_wire_contract.py` and `npm test`
(`tests/wire-contract.test.mjs`) with the same message, for example
`destinations.BRU.lat is "50.9", expected number`. The shared cases are in
`tests/fixtures/wire_contract_cases.json`.

To change the wire, change `docs/wire.schema.json` in the same commit, then
run `node continent-app/scripts/ci/wire-table.mjs --write` to regenerate the
table below; the gate fails when the table is stale. If `meta.schema_version`
moves, change `x-schema-version` and the `meta.schema_version` const in the
schema and the header line above, and follow CLAUDE.md for a contract change
end to end.

`routes`, described in the first block, is not on the wire. Since T511 there
are no fare slices; flights come from the sweep files ("Flight prices" above).

The column after the presence says where this file describes the field.
"Not yet described" marks a field that ships and is read but has no section
here yet.

<!-- wire-table:start, generated from docs/wire.schema.json by continent-app/scripts/ci/wire-table.mjs; do not edit by hand -->
| Key | Block | Presence | Described |
|---|---|---|---|
| `schema_version` | meta | required | header line; read on boot |
| `currency` | meta | required | app_data.json block; read on boot |
| `start_date` | meta | required | app_data.json block; read on boot |
| `end_date` | meta | required | app_data.json block; read on boot |
| `defaults` | meta | required | app_data.json block; read on boot |
| `baggage_options` | meta | required | app_data.json block; read on boot |
| `generated_at` | meta | required | app_data.json block |
| `origins` | meta | required | app_data.json block |
| `home_city` | meta | required | app_data.json block |
| `home` | meta | required | app_data.json block |
| `categories` | meta | required | app_data.json block |
| `cost_basket` | meta | required | app_data.json block |
| `cost_validation` | meta | required | app_data.json block |
| `stays` | meta | required | app_data.json block |
| `food_model` | meta | required | food and drink model v2 (T513): method and validation |
| `food_country` | meta | required | food and drink model v2 (T513): the country bases |
| `car_model` | meta | required | app_data.json block; Schema v14 section 2 |
| `n_destinations` | meta | required | app_data.json block |
| `is_mock` | meta | required | app_data.json block |
| `beauty_model` | meta | required | app_data.json block (`beauty.gems`) |
| `flight_model` | meta | required | app_data.json block (`fare_model`) |
| `data_sources` | meta | required | Schema v16 |
| `crowding_model` | meta | required | Schema v17 |
| `activities_model` | meta | required | not yet described |
| `climate_model` | meta | required | not yet described |
| `climate_period` | meta | required | not yet described |
| `country_context_model` | meta | required | not yet described |
| `designation_model` | meta | required | not yet described |
| `image_model` | meta | required | not yet described |
| `member_model` | meta | required | not yet described |
| `place_model` | meta | required | not yet described |
| `rating_model` | meta | required | Schema v14 section 1 |
| `tourist_premium_model` | meta | required | Schema v14 section 3 |
| `id` | destination | every | app_data.json block; the record's key |
| `tier` | destination | every | app_data.json block |
| `iata` | destination | every | app_data.json block |
| `city` | destination | every | app_data.json block |
| `country` | destination | every | app_data.json block |
| `iso2` | destination | every | app_data.json block |
| `lat` | destination | every | app_data.json block |
| `lon` | destination | every | app_data.json block |
| `categories` | destination | every | app_data.json block |
| `tags` | destination | every | app_data.json block |
| `blurb` | destination | every | app_data.json block |
| `no_ryanair_route` | destination | every | app_data.json block |
| `airports` | destination | pending | T642 (T651), pending until the committed wire carries it (the box master does since 2026-11-10): up to four airports within 110 km of the place, each with the straight and road distance, whether Ryanair flies there, the transfer options (`options`: mode, minutes, source; a road estimate, or a GTFS train) and the best of them (`transfer_min`, `transfer_mode`, `transfer_source`, null when no option is known). Written by the `airports` task (`apply_airport_anchors.py --airports-only`), read by the place page's nearest airport fact (`airportPick.js`) |
| `anchor_airport` | destination | every | app_data.json block |
| `costs` | destination | every | app_data.json block |
| `accommodation` | destination | some | app_data.json block; Schema v18. `some` until ROADMAP D10 fills bed prices for the 515 places that lack them (T1057); then back to `every` |
| `local_transport` | destination | every | app_data.json block |
| `beauty` | destination | every | app_data.json block |
| `image` | destination | every | app_data.json block (`hires` stripped on the wire) |
| `activities` | destination | every | app_data.json block (`items_full` moved to `poi/`) |
| `rating` | destination | some | Schema v14 section 1; on every record except a gateway (T755), which is rated as its city; `tests/test_one_row_per_city.py` holds "rated or a gateway" |
| `gateways` | destination | some | Schema v19: on a city row, the ids of the airport rows that stand for it (the reverse of `gateway_of`) |
| `taste` | destination | some | Schema v19: the place taste profile, on every rated record |
| `gateway_of` | destination | some | T755: on the other airports of a multi-airport city (CIA, ORY, BVA, STN, LTN, LGW, BGY, LIN, TSF, NYO, BMA, WMI, TRF), the id of the city's row; such a record has no `rating` and ranks nowhere, flight search still reads it |
| `transfer` | destination | every | not yet described (minutes and euros one way from the anchor airport) |
| `climate` | destination | every | not yet described (twelve monthly rows and the best months) |
| `place` | destination | every | not yet described (place class and visit hours, `apply_place_layer.py`) |
| `country_rank` | destination | every | not yet described (`country_context_layer.py`) |
| `country_n` | destination | every | not yet described (`country_context_layer.py`) |
| `country_top_pct` | destination | pending | the n of "top n%" in the country: the share of its places scoring at least as high, rounded up, so a tie shares the lower claim (E11, `country_context_layer.py`); pending until the committed wire carries it |
| `country_tied` | destination | pending | how many places of the country hold this score, itself included; 1 = alone (E11, `country_context_layer.py`); pending until the committed wire carries it |
| `country_percentile` | destination | every | not yet described (`country_context_layer.py`) |
| `country_badge` | destination | every | not yet described (`country_context_layer.py`) |
| `class_percentile` | destination | every | not yet described (`country_context_layer.py`) |
| `city_lat` | destination | some | app_data.json block |
| `city_lon` | destination | some | app_data.json block |
| `driving_toll` | destination | some | Schema v14 section 2 |
| `bathing_water` | destination | some | Schema v16 |
| `crowding` | destination | some | Schema v17 |
| `geonames` | destination | some | Schema v14 section 4b (`geonames.population`) |
| `designations` | destination | some | not yet described (heritage and award registries, `apply_designations.py`) |
| `nature` | destination | some | not yet described (nearest protected area, `harvest_protected_areas_osm.py`) |
| `guide` | destination | some | not yet described (Wikivoyage lead and link, `apply_wikivoyage.py`) |
| `members` | destination | some | not yet described (towns grouped under this one, `member_layer.py`) |
| `wikidata` | destination | some | Schema v15 section 2 |
| `season` | destination | pending | T1202 (D18): open months of the place (`open`, only when it closes part of the year), `conf`, `why` (own or ferry), `checked`, and up to four seasonal huts, lifts or ferries nearby (`items`), from OSM opening_hours and seasonal (`harvest_seasons.py`) |
| `anchor_estimated` | destination | some | Flight data provenance (auto-anchored destinations) |
<!-- wire-table:end -->

## Schema v18 (added 2026-10-21, T530-T536): bed prices for every bed type and month

Replaces the v16/v17 accommodation layer (Inside Airbnb anchors scaled by
country price level and population, and the fixture hotel/hostel tiers). The
old scripts are in `pipeline/archive/`.

- **Sources (all free):** Xotelo (TripAdvisor-based, dated per-OTA prices for a
  few anchor properties per destination, monthly), Inside Airbnb (CC BY 4.0,
  entire place by capacity, private room), the owner's twice-yearly Booking.com
  and Hostelworld list scrape (star class, dorm beds, gaps), OpenStreetMap
  (supply, stars), Eurostat (HICP CP112 drift, price level, nights). Only
  medians per destination are published.
- **`dest.accommodation`** carries the annual medians (above). The **stays wire**
  `stays/v1/{iso2}.json` carries, per destination: `month[bed][12]` (EUR per
  unit, measured per month), `weekend` (Friday and Saturday factor), `peak`
  (`xmas`, `easter`, `aug15` factors), `single.hotel` (1-adult room ratio),
  `season_q` (one letter per month: `m` measured, `f` filled), `src[bed]`
  (`q`, `from`, `km`, `n`, `scaled`; `src.bnb_home.charges` is `"out"` only when the source
  leaves cleaning and service out of the price, absent when they are in, as on Booking; the
  place then carries `accommodation.charges`). `month` and `beds` hold the median, for `bnb_home` the
  home at 30% from the cheapest (`bed_model.HOME_POINT`). The old optional `xk` (Xotelo property keys for a live price)
  was removed in T1082: nothing writes or reads it. The app keeps the newer of the baked copy
  (`public/stays/v1/`) and the monthly refresh (`meta.stays.url`).
- **Observation contract (T643):** every journal row says `currency`, `unit`
  (`bed`, `person`, `room` or `place`), `tax_included`, `from_or_discount`, and
  keeps the page's `price_text` and `per_text`. `build_stays.py` rejects a row
  with an unknown unit or a currency other than EUR and counts rejections per
  source; rows from before the contract take their source's known behaviour
  (`LEGACY`) and count as legacy. The manifest's `model` is the version of the price
  method (`bed_model.MODEL`), on every country file too, so the app can tell our own
  correction from a price that moved (`price/stayMethod.js`); a file without it was built by method 1. Hostelworld's private prices are per person
  (B4 sample, `scripts/hw_unit_sample.py`) and are doubled into a room.
- **One publish path (T645, T646):** `python run_pipeline.py --only stays`.
  `build_stays.py --gate` runs the gate (contract rejections over 5% per source,
  a country x bed tier median moving over 25% or a destination's bed tier over
  40% against the last published copy unless listed in
  `pipeline/stays/gate_explain.json`, a lost country or measured tier, minimum
  samples, the six test destinations, SerpApi references) and writes
  `cache/stays/gate_report.md`. The manifest carries the stamp:
  `gate.passed`, `gate.hash` (sha256 of the country files) and `build` (its
  first 12 characters), plus `levels` and `cc_cov` per country for the next
  comparison. `apply_stays.py` refuses a build without a passed stamp or whose
  files changed after it; `--override "reason"` is the only way round, and the
  reason lands in `meta.stays.override`. Food prices gate inside
  `apply_food_prices.py` (a country basket moving over 25%, key `food:CC` in the
  same explain file) before anything is written.
  The first build after a change of method (`model` in the manifest differs from
  `bed_model.MODEL`) is judged once by other limits, because every price moves:
  the moves and losses above become notes, all of them listed in the report, and
  it blocks when a country's dorm, private or home median more than doubles or halves,
  another tier with 5 or more towns moves over 25%, a country loses over 35% of
  the towns of such a tier (private rooms excepted), or 2% of the places
  (`build_stays.method_change`, D10, 2026-12-24).
- **`src[bed].q`:** `measured` means enough properties of the town itself, with a
  dated price, in a list that proved its place (`bed_model.OWN_SHARE_MEASURED`,
  `list_proof.py`). `modelled` means few properties, or resting on Hostelworld's
  undated price, or a list that did not prove its place, or a home that no hotel room of
  the place confirms or that stands in a country of `bed_model.HOME_UNSURE`. Nothing is borrowed from
  other towns or tiers. `dest.accommodation.est` lists the
  modelled tiers, absent when there are none, so a screen without the stays wire
  does not call them measured (`stayPrice.tierQuality`).
- **`guess[bed]`** (D10, 2026-12-25): a two, three or four star class that stands in
  the place but has no price we trust, estimated from the place's other kinds
  (`kind_guess.py`): `{eur, month: [12], err}`, `err` a share. On the place it is
  `dest.accommodation.guess = {hotel3: 120}`. It is never in `beds`, `month` or `src`
  and counts for no gate, share or median. Only `stayPrice.bedPrice` reads it, for the
  class the traveller asked for, and answers `guess: true`, which the opened price
  prints as "Estimate". Absent when there is none.
- **`guess.bnb_home`** (D10, 2026-12-26): a home for two where the scrape found neither
  a home nor a hotel (`home_extra.py`): `{eur, month: [12]}`, with `from` when it is
  another site's price and `charges: "out"` when that price leaves cleaning and service
  out, so the app adds them. On the place: `accommodation.guess.bnb_home`, a number, and
  `accommodation.guess_from.bnb_home`. Such a place may have `beds: {}`. It follows the
  rules of `guess[bed]`, and no median, usual day, country figure, "costs less nearby" or
  Ask comparison takes it.
- **Versioned fetch (T646):** the app asks for each country file as
  `stays/v1/{cc}.json?b={built}` (the baked copy with `meta.stays.built`, the
  live copy with its manifest's `built`), so a fixed build reaches browsers at
  once despite the hour of `max-age` and the day of `stale-while-revalidate`;
  the live manifest is fetched with `cache: 'no-cache'` and network first in
  the service worker.
- **Live (T540):** `/api/stays?k=keys&n=nights&a=adults` (a Pages Function)
  answers Xotelo's median rate per property and night; `liveStays.js` turns it
  into a factor and `bedPrice()` moves a dated hotel or private-room stay by
  `(factor / model season) ^ 0.6`, marked `q: 'live'`.
- **Runtime:** `continent-app/src/lib/stayPrice.js` `bedPrice()` prices night by
  night (each night its month, weekend and peak factors), sizes rooms to the
  party (dorm per bed, rooms `ceil(people / 2)`, the smallest home that sleeps
  the group) and adds `meta.stays.fees` on an entire place only.
- **Refresh:** `.github/workflows/stays-refresh.yml` (weekly Xotelo slice,
  monthly build and gated publish), `scripts/stays_scrape.bat` (owner's laptop,
  March and September), `run_pipeline.py` tasks `stays` and `stays_discover`.

## Explore completeness, practical, things to do and export (T632, added 2026-10-23)

Additive only. Every key below is optional in the dossier (`SCHEMA = "dossier_v2"`
is unchanged) and the app shows "Not available yet" where a key is absent.

| Key (dossier) | Type | Source | Status |
|---|---|---|---|
| `do[].kind` | string, the normalized POI kind (`Viewpoint`, `Cave`, ...) | `derive_do.facts_of`, from the POI shard `kind` | code written, awaiting dossier rebuild |
| `do[].town` | string, nearest member town within 8 km, or the destination name when it has no members | `derive_do.town_of` | code written, awaiting dossier rebuild |
| `around.<layer>[]` / `nearby.*[]` `o`, `km_from` (wave 3, D7, D-14) | object, `"line"` or `"centre"` | `o` is `{v5:{score,band,rank}, g, d, up_m, km, min, rt}` from `pipeline/outdoor_row.py`, stamped on the country-file row by `nature_tiers.write_kind` and copied verbatim by `build_dossier.load_layer_index`; a key is absent when the kind has no such fact, never null; a measured 0 is kept. `km_from` says whether `km` is to the route line (`data/derived/routes_line_km.json`, written by `attach.py`) or the bbox centre. The legacy keys below ride along one release; `difficulty` follows `o.g` | code written, awaiting dossier rebuild |
| `around.trails[]` / `around.cycling[]` / `nearby.*[]` `ascent_m`, `descent_m`, `sac_scale` (trails), `duration_min` (cycling riding time, from the wire's `dur.min`) | number (m), number (m), OSM word (`mountain_hiking`, ...), integer minutes | copied from the country wires by `build_dossier.load_layer_index` (T640, T630-h); a key is omitted when the wire row has none, `sac_scale` appears once `export_wire.py` has run with the T630 way tags | code written, awaiting dossier rebuild |
| `do[].fee` | `"yes"` or `"no"` | OSM `fee` tag, not in the POI shards today | stub `harvest_do_fee` |
| `do[].fee_eur` | number | OSM `charge`, Wikidata P2555 | stub `harvest_do_fee` |
| `do[].duration_min` | integer minutes | Wikivoyage / operator pages | stub `harvest_do_duration` |
| `practical.transit.train` / `.bus` / `.ferry` | list of `{name, from, to, minutes?, operator?, source, date, method}` | open GTFS, OSM ferry relations | wired by T641 (bus still a stub) |
| `practical.local_rules` | list of `{code, text, url}` | none known as open data | stub `harvest_local_rules` |
| `water.bans` | list of `{site, from, to, reason}` | EEA prohibitions, regional notices | stub `harvest_swimming_bans` |
| `practical.emergency` | `{number, hospital}` | 112 and OSM | stub `harvest_emergency_contacts` |

Not new keys, now shown by the app: `parking.web.restricted` and
`parking.web.restricted_note` (the warning slot), `parking.spots`,
`parking.park_ride`. The destination PDF prints, per listed hiking and cycling
route, the URL of its route page, where the GPX downloads. Offline map and
emergency contacts in the PDF are stubs (`build_pdf_offline_map`,
`harvest_emergency_contacts`). Stubs live in
`pipeline/field_stubs/t632_practical.py`.

## Explore data fill, open sources for the field stubs (T641, added 2026-10-23)

Additive only; every key is absent, not null, when its harvest has not run or
the source says nothing (absence means "not mapped", never "none"). Price
fields are records `{value, unit, currency, source, date, quality}`, are not
read by any screen and are not added to any total. Harvests write
`cache/<name>.json` as `{"_meta": {...}, "rows": {id: row}}`
(`pipeline/explore_overlay.py`); the exports and the dossier builder merge the
row for the id they write.

| Layer | Key | Shape | Source and licence | Method | Written by |
|---|---|---|---|---|---|
| destinations | `climate.sun_h` (wire `sun_h`) | 12 numbers, sunshine hours per month | NASA POWER ALLSKY_SFC_SW_DWN (open) through Angstrom-Prescott a=0.25 b=0.50 (FAO-56) | modelled | `derive_sunshine.py`, folded by `apply_climate.py` |
| destinations | `climate.water_c` (wire `water_c`) | 12 numbers, C, only when open water lies within 20 km | NASA JPL MUR SST v4.1 monthly mean 2017 to 2022, via NOAA CoastWatch ERDDAP (public domain) | measured | `harvest_sea_temp.py --dests`, folded by `apply_climate.py` |
| destinations | `practical.transit.train` / `.bus` / `.ferry` | list of `{name, from, to, minutes?, operator?, freq_per_day?, trips?, source, date, method}`; a mode with no line is omitted | train and bus: GTFS feeds in `pipeline/transit/feeds.json` that carry a verified commercial licence (today Trenord, CC BY 4.0); ferry: also OpenStreetMap `route=ferry` (ODbL 1.0). `from` and `to` are a destination or one of its member towns | measured | `transit/gtfs_lines.py`, `transit/osm_ferry_legs.py`, `dossier/derive_practical.py` |
| destinations | `practical.emergency` | `{numbers: ["112", ...], general?: "112", hospital?: {name, km_line, lat, lon, emergency, phone?}, src: {numbers, hospital, date, method}}` | Wikidata P2852 (CC0); OSM `amenity=hospital` (ODbL 1.0). Wikidata does not say which service answers which number, so none is labelled; mountain rescue numbers are not in it and are not invented | measured | `harvest_emergency.py` |
| destinations | `water.bans` | list of `{site, reason, lat, lon, src, date, method}` | OSM `swimming=no`, `bathing=no` within 5 km of the centre or a member town (ODbL 1.0). The EEA bathing water layer has no prohibition field | measured | `harvest_swim_bans.py` |
| destinations | `do[].fee` `"yes"`/`"no"`, `do[].price` | `price` = `{value, unit, currency, source, date, quality: "osm_text"}`; `fee_eur` is NOT written | OSM `fee` and `charge` on the object at the POI (ODbL 1.0) | measured | `harvest_poi_fees.py`, `dossier/derive_do.facts_of` |
| lakes | `ferry.lines` | `[{ref, operator?, stops: [...], min?: [lo, hi], n}]` trips folded by (operator, ref) | OSM `route=ferry` relations within 300 m of the lake shape (ODbL 1.0) | measured | `lakes/harvest_water_detail.py` |
| lakes | `sportZones` | `[{sport, name?, lat, lon}]` up to 40, no geometry | OSM `sport=` windsurfing, kitesurfing, sailing, water_ski, wakeboarding, canoe, kayak, rowing, scuba_diving, surfing within 200 m of the lake shape | measured | same |
| lakes | `lifeguards` | `{n, sites: [{n?, lat, lon}]}` | OSM `lifeguard=yes/seasonal`, `emergency=lifeguard*`, `leisure=swimming_area` + `supervised=yes` | measured | same |
| lakes | `swim.ban` | `{n, sites: [...], src: "osm"}` | OSM `swimming=no`, `bathing=no` | measured | same |
| lakes | `wind.profile` | `{ms: [12], src, m: "modelled"}` mean 10 m wind in m/s | NASA POWER WS10M climatology 2001 to 2020 at the lake centre (open). Thermal winds are not in any open source | modelled | same |
| beaches | `sea_temp` (T1097: was written as `sst`, which no screen read) | 12 numbers, C | NASA JPL MUR SST, nearest valid cell within 6 km | measured | `harvest_sea_temp.py --beaches`, `export_beaches.v2_fields` |
| beaches | `walkFrom` | `{centre?: {km, min, town, m}, pier?: {km, min, name?, m}}`, `m` = `modelled` | base town and beach positions, OSM ferry terminals within 4 km; straight line x 1.3 at 4.5 km/h, not a routed path | modelled | `beaches/harvest_beach_walks.py` |
| mountains | `lift.hours` (string), `lift.fare` (price record, not shown) | OSM `opening_hours` string kept unparsed; `charge` when it parses to one amount | OSM aerialway and funicular within 2.5 km of the peak | measured | `mountains/harvest_lift_hours.py`, `export_peaks.py` |
| trails | `transit` `{rail?, bus?, ferry?}` | each true only when found within 500 m of the start of the line; the key is absent when none was found | OSM stations, coach stations, bus stops (`highway=bus_stop`, `public_transport=platform` + `bus=yes`) and ferry terminals in `transit_stops` | measured | `trails/transit_stops.py` (new kinds `ferry`, `bus_stop`), `trails/export_wire.py` |

The transit line shape is the contract T642's car rule reads: `practical.transit.train`,
`practical.transit.bus`, `practical.transit.ferry`, each a list of lines
`{name, from, to, minutes?, operator?, source, date, method}`.

The gorge flag needs no new key: 1,224 of 17,619 trails already carry
`f.hl` = `gorge` (OSM `natural=gorge`), which the wet rock warning reads.

Still stubs (no open source, or no licence that allows it), in
`pipeline/field_stubs/`: lido prices, surface at the water entry, luxury
audience, lake currents, lake thermal winds, bus services, local rules, visit
duration, the lift price, the offline map in the PDF.

## Wrong values fixed at the source (T642, added 2026-10-23)

All additive. Existing keys keep their meaning.

| Key | Shape | Source | Notes |
|---|---|---|---|
| `dest.airports[]` | `{iata, straight_km, road_km, ryanair, options[], transfer_min, transfer_mode, transfer_source}` | `pipeline/airport_access.py` (airport tier rows, GTFS) | up to 4 airports within 110 km, nearest first, the anchor always kept. `options[]` is `{mode, minutes, source}` with source `road_estimate` (mode `car`, haversine x 1.3 at 65 km/h) or `gtfs:<feed>+access_estimate` (mode `train`, median door to door over a Wednesday, 07:00 to 21:00 every 30 min). |
| `dest.transfer.transfer_mode` / `transfer_mode_source` | `"car"` / `"road_estimate"` | `apply_airport_anchors.py` | the existing `transfer_minutes_one_way` is the road estimate, now labelled. |
| `practical.getting_there.airports[]` | `{iata, km, transfer_min, transfer_mode, options[]}` | `build_dossier.py` | read by `browse/DestinationPage.jsx` and `browse/TripPractical.jsx` (the Airport key fact). |
| `dest.local_transport.car_basis` | `"category"` or `"transit_lines"` | `car_layer.py` | `transit_lines` when `practical.transit.*` decided the value. |
| `dest.local_transport.car_useful_for` | string | `car_layer.py` | what a car still adds where it is optional (remote valleys, trailheads). |
| `dest.local_transport.parking_hard` | bool | `cache/parking_osm.json` | fewer than 2 public lots within 1.5 km of the centre; absent without a parking harvest. |
| `dest.local_transport.fare` | `{ride_eur, day_pass_eur, currency, source, date, quality}` | not produced yet (price plan F8, T714: a fare source is open) | optional, additive. The app's engine (`lib/price/priceDay.js`) prices local transport a person a day from it, times `config/pricing.json transport.rides_per_day` by `place.class`, capped by the day pass, and puts it in the day price; absent means the day is bed and food, never a zero. `quality` is `measured` or `modelled`. |
| `dest.crowding.monthly` | `{share[12], tier[12], geo, years[], source}` | Eurostat `tour_occ_nin2m` (NUTS 2, else country) | `share` is the month's part of the year's nights; `tier[i]` is the annual tier moved by that month's seasonality (T649, see below; the T642 rule applied the annual cutoffs to density x 12 x share and left almost every place flat). |
| trips `difficulty` | grade, else the old class raised to the distance/ascent ladder and SAC grade | `export_wire.wire_difficulty` | never below the floors `attributes.py` applies. |
| lake `beaches[]` | `{id, n, km}` | `lake_outlines.py`, `cache/lake_outlines.json` | beaches within 400 m of the lake outline, any `inland` value; no outline falls back to the old circle plus `inland`. |

## Crowds by month (T649, added 2026-10-24)

`crowding.monthly.tier[i]` uses the same scale as `crowding.tier`: 0 quiet, 1 moderate, 2 busy, 3 crowded.
`crowding.monthly.rule` is the rule version (`t649-v1`). Shape otherwise unchanged
(`share[12]`, `tier[12]`, `geo`, `years[]`, `source`, `rule`); `meta.crowding_model.monthly_rule` records the constants.

Rule (`harvest_tourism_density.month_tier`): `ratio = share * 12` (1.0 is an even month);
`shift = round(SEASON_GAIN * log2(ratio))`, zero when its size is under `SEASON_DEAD_BAND`, then clamped to
`-SEASON_MAX_DOWN .. +SEASON_MAX_UP`; `tier[i] = clamp(annual tier + shift, 0, 3)`.
Constants: `SEASON_GAIN` 3.0, `SEASON_MAX_UP` 1, `SEASON_MAX_DOWN` 2, `SEASON_DEAD_BAND` 0.5.
Seasonality is regional (NUTS 2, else country), so two places in one region share a share curve and differ
only through their annual tier.


## Mobility score (T650, added 2026-10-24)

Additive. `local_transport.car_needed`, `car_basis`, `car_useful_for` (string) and `parking_hard` keep their T642 meaning;
`car_needed` is read by the price plan's car line and stays.

| Key | Shape | Source | Notes |
|---|---|---|---|
| `dest.local_transport.mobility` | `{car_free, modes[], car_useful_for?[], parking_hard?, basis, source}` | `car_layer.mobility_for`, written by `apply_car_layer.py` | one grade of how well the place works without a car |
| `mobility.car_free` | `"good"`, `"ok"` or `"hard"` | lines, else the category rule | good: rail or ferry plus a second mode (the T642 `transit_service` "served" rule); ok: one mode ("thin"); hard: a remote category (`REMOTE_STRONG`, unless the place is also tagged `city`), an island without a ferry line, or a place the category rule sends to a car and no line contradicts |
| `mobility.modes` | subset of `["train","bus","ferry"]` in that order, may be `[]` | `practical.transit` | `[]` whenever basis is `category`: no line is ever invented |
| `mobility.car_useful_for` | codes from `trailheads`, `lake_villages`, `countryside`, in `USEFUL_FOR` order, every match | categories | omitted when none match; the T642 string next to it is unchanged |
| `mobility.parking_hard` | bool | `cache/parking_osm.json` | omitted when no parking harvest covers the place; true when fewer than 2 public lots lie within 1.5 km of the centre |
| `mobility.basis` | `"transit_lines"` or `"category"` | | `transit_lines` when `practical.transit` lines gave the grade. Without them (every place outside a harvested feed) the grade is the category rule: tagged `city` or transit_quality excellent gives good, any other place the rule does not send to a car gives ok, a place it sends to a car gives hard |
| `mobility.source` | string | | for example `practical.transit (Trenord) + categories`, or `categories (no transit lines for this place)` |

`crowding.monthly` and `local_transport.mobility` reach the app wire unchanged: `sync-data.mjs` has no strip rule for either block.

## Schema v19 (rating v5 batch R3, T761 and T762, 2026-10-28)

Additive only: every v18 key keeps its value (`rating.tier` and its 8.7 /
7.8 / 6.9 cutoffs, `rating.components`, POI `rate`, the nature `score`,
`rating` and `tier`); the app moves to the new keys in R4 (T763 to T766),
which also removes the old ones. `scripts/ci/contract.mjs` checks every key
below for presence and type (gate 8, T082-d).

### On a destination (`public/app_data.json`)

- `rating.band`, `rating.why`, `rating.class_rank`: see Schema v14 section 1.
- `rating.confidence`: `curated | rubric | estimated` since T759.
- `gateways`: `["ORY", "BVA"]` on the city row, the reverse of `gateway_of`.
- `taste` (pipeline/place_taste_profile.py), on every rated record:

```jsonc
"taste": {
  "likes": {                       // the twelve LIKES of planner/flow/tripSettings.js
    "lakes":  [0.97, {"n": 6, "best": "Hallstatter See", "band": "exceptional", "minutes": 1}],
    "culture": [0.91, {"unesco": true, "heritage": 12, "museums": 3}],
    "hidden": [0.40, {"hidden_gem": false, "fame_pct": 0.62}],
    ...                            // beach, hiking, city, food, nightlife, cycling, ski,
  },                               // wellness, islands: [value 0..1, fact]
  "size": "village",               // place.class
  "crowd_by_month": [0,1,1,1,2,3,3,3,3,2,0,1],   // crowding.monthly.tier, or null
  "car_need": true,                // local_transport.car_needed
  "cost_level": 39.0               // costs.meal_mid_eur (EUR), the place's price figure
}
```

Each value is a percentile against the frozen reference set (the `taste`
part of `reports/rating_reference_v5.json`), so it means the same in every
country. The fact next to it is what the bar line shows; both come from the
same numbers.

### Reasons in five more languages (lazy)

`public/app_data/why_i18n/{nl,de,fr,es,it}.json`: `{id: reason}`, written by
`scripts/sync-data.mjs` from `app_data/curated_why_i18n.json` and
`app_data/rubric_appeal.json`. They are separate files so the main wire does
not grow by five languages (T762 measured both options; the numbers are in
`T761-T762`).

### On a nature row (`public/{trails,beaches,lakes,mountains,cycling}/*.json`)

Every rated row (trails: rated hikes) carries `v5` (pipeline/nature_tiers.py):

```jsonc
"v5": {
  "score": 8.4,            // the place ladder: a frozen Europe-wide percentile within
  "band": "excellent",     //   the kind, read onto the same cutoffs as places; null band
                           //   under 6.0
  "rank": {"scope": "region", "rank": 2, "of": 41, "unit": "lakes"},
                           // smallest scope (NUTS 2 region, then country) with 5+ items
  "facts": {...},          // next to the score, never in it: trails difficulty (SAC),
                           //   km, climb_m, hours, loop; beaches water_class, blue_flag,
                           //   surface, lifeguard; lakes swimming, water_class,
                           //   shore_access; mountains way_up, difficulty, season;
                           //   cycling paved_share, traffic_free_share, climb_m, family.
                           //   null where the data has no value (never estimated)
  "confidence": "partial"  // measured (every part) | partial | unscored (under half
}                          //   measured: no score, band or rank)
```

It sits under `v5` because three kinds already ship a `score` with the old
meaning; R4 replaces the old keys.

### On a POI (`public/poi/{id}.json`, from `activities.items_full`)

- `label`: `must_see | recommended | worth_a_look` (null on a duplicate), capped
  per place class (pipeline/poi_labels.py). `rate` is derived from it (3/2/1,
  1 for a null label). Since T785 the shards ship `label` only and
  `lib/appData.js` `fetchDestPois` derives `rate` on load; the master keeps both.
- `nearby` (true) and `km` (E11, additive, both absent otherwise): a nationally
  recognised sight outside the place but within `depth.reach_km` (25 km), at
  least as significant as the place's own weakest must-see. Its `label` stays
  `worth_a_look`; at most the class's must-see cap per place. No page reads it yet.
- `category`: one of the eight of config `poi_categories`.
- `tags`: practical tags from OpenStreetMap where a harvest answered
  (`free` from the `fee` tag); a key absent is unknown, never false.

### T785 to T789: the wire after rating v5 (no schema bump)

The master is unchanged in shape; `sync-data` ships less of it.

- `rating.tier` and `rating.label` (the v4 tiers and their "Worth the journey"
  words) stay in the master and leave the wire; no screen reads them since T763.
- `rating.components` ships under the v5 part names: `highlights` as `depth`,
  `acclaim` as `recognition` (`lib/rating.js` `ratingPart` reads either).
- POI `rate` leaves the shards (see "On a POI").
- `rating.why` (English) leaves the wire for `public/app_data/why_i18n/en.json`,
  beside the five other languages; RatingBreakdown loads it (T789).
- `crowding.monthly` ships `{share, tier}` only, shares rounded to three
  decimals; `geo`, `years`, `source` and `rule` stay in the master (T789).
- `taste.likes.<like>` is `[value, fact]`, or `[value]` on the wire where the
  like scored 0 or was not measured. `value` is null only for `food` and
  `nightlife`, where neither a guided vibe nor a venue measures the place
  (T786); the match leaves a null like out.
- `taste.tmax_by_month`: twelve rounded mean day highs (NASA POWER, the
  climate layer), or null; the heat conflict reads it (T787).

## Place page and trip page redesign keys (T911, added 2026-10-30)

Additive only; `SCHEMA = "dossier_v2"` is unchanged. Every key is optional and
absent, not null, when there is no data ("Sections are independently absent").
Built by `pipeline/dossier/derive_place_page.py`, called from
`build_dossier.py` (stage S10). A placeholder file has the shape
`{"_about": "...", "dests": {id: ...}}`, keyed by the app_data destination id
(`OPO`, `gem:montagnana`), so a later harvest fills it with no code change.

| Key (dossier) | Shape | Source | Status |
|---|---|---|---|
| `essentials` | `{languages: [ISO 639-1], currency: ISO 4217, tipping: "round"\|"5-10"\|"10-15"\|"included"\|"none", plugs: ["C", "F"], volts: 230, tap_water: "safe"\|"bottled"\|"varies", emergency: "112", source: "country"}`; a field that is not certain for a country is left out | `COUNTRY_ESSENTIALS` in `derive_place_page.py`; `emergency` prefers `practical.emergency.general` (T641 harvest) | derived, every country in app_data |
| `eat` | `{dishes: [{name, kind: "dish"\|"drink"\|"sweet", wiki?}] (at most 8), source: "place"\|"country"}` | `cache/dossier/eat_place.json` per place (placeholder, Porto filled), else `pipeline/dossier/eat_country.json` (curated, 4 to 8 per country; FO, XK, AD, LI, SM, MC have none) | country table live, per place placeholder |
| `walk` | `{stops: [{id, name, lat, lon, min}], km, walk_min, visit_h}` | the dossier's own `highlights`: best `rank_score` within 2.5 km of the centre, up to 7, a stop more than 1.5 km from every other dropped, shortest open path (Held-Karp); `min` = leg km x 1.3 at 4.5 km/h, 0 for the first stop; `visit_h` = max(`place.visit_h`, walk time), else walk time plus 0.5 h a stop, to the half hour. Only with 3 stops or more, never for class `area` | derived |
| `similar` | `[{id, name, country, iso2, score, dist_km, why: ["cheaper"\|"quieter"\|"same_class"\|"same_style"]}]`, at most 6, at most 3 per country | app_data destinations: same or adjacent class (village, town, city, metro; area only with area), score at most 1.5 below, 100 km or more away, category Jaccard (class words left out) at least 0.34 or taste cosine at least 0.9; ranked by 0.6 Jaccard + 0.4 cosine, a small pull to higher scores and to nearer places. `cheaper`: a three star night, two meals and two coffees at most 85 percent of this place's; `quieter`: lower `crowding.tier`; `same_style`: Jaccard at least 0.4 or cosine at least 0.9. The app prices by id at runtime | derived |
| `access` | `{steep: bool, note?: "funicular"}` | `cache/dossier/access.json` | placeholder (Porto filled) |
| `sleep.neighbourhoods[].suits` | `["central"\|"nightlife"\|"quiet"\|"families"\|"food"\|"budget"]` | `cache/dossier/neighbourhood_suits.json`, `{id: {neighbourhood name: [codes]}}`, names matched folded | placeholder (two Porto rows) |

Journeys (`continent-app/public/journeys/journey/{id}.json`, `build_wire.py`):

| Key | Shape | Source | Status |
|---|---|---|---|
| `fit` | `{good: [string], less: [string]}`, short plain English phrases, an empty side left out | `Trips/carta-unified/carta-unified/data/fit.json`, `{journeys: {id: {good, less}}}` | placeholder (pt-culinary-douro-valley filled) |

## Outdoor page keys (T918, added 2026-10-30)

Additive only; no wire version changes. The redesigned trail, beach, lake,
mountain and cycling pages read these. Every key is optional and absent, not
null, when there is no data. Built by `pipeline/outdoor/derive_outdoor_pages.py`,
a post-pass over the published wires (run_pipeline task `outdoor_pages`, after
every nature export, through the publish gate; it is idempotent). A placeholder
file has the shape `{"_about": "...", "items": {id: {...}}}`, keyed by the
layer's own wire id, lives in `cache/outdoor/{trails,beaches,lakes,mountains,cycling}.json`,
and a value there wins over a derived one field by field, so a later harvest
fills it with no code change. Keys starting with `_` inside an item are notes
and are never published.

Shared shape, `access`:
`{parking?: {name?, lat, lon, m, fee?: true|false, eur_day?}, transit?: [{name, mode: "bus"|"train"|"tram"|"ferry", lat, lon, m}]}`,
`m` = metres from the start or entrance, rounded to 10; transit nearest first, at most 3.
Parking is derived from `cache/parking_osm.json` (OSM car parks harvested within about
1.5 km of each Carta destination; private and kerbside spots left out), so a place far
from every destination has no parking row: absent means "not known", never "none".
Transit has no offline source (the stops table lives in the trailslab lab and the
Overture extract carries no stops): placeholder everywhere.
Beaches (9 rows) and lakes (369 rows) already carry an older string `access`
("road", "steps", "hike", "boat"); the pass never overwrites it, so on those rows
`access` stays a string and the object is not written (2 beaches and 12 lakes lose
a derived parking row this way). Read `typeof access === "object"`.

| Layer, file | Key | Shape | Source | Status (all countries) |
|---|---|---|---|---|
| trails, `trails/trip/{id}.json` | `start` | `{name?, lat, lon, ele?}` | first vertex of the line, its Copernicus GLO-30 height; `name` = nearest OSM village or town within 1.2 km (`cache/osm_settlements.json`) | derived, 17,619 (name on 7,278) |
| | `access` | shared shape, from the start point, parking within 400 m | parking derived, transit placeholder | 964 |
| | `dogs` | `"yes"\|"leash"\|"no"` | `cache/outdoor/trails.json` | placeholder (0) |
| | `permit` | short plain English sentence | `cache/outdoor/trails.json` | placeholder (0) |
| | `bridges` | `{n, max_m, total_m, routed?}` | `trip_repairs.repair_info`: `straight-splice` (splice.py, straight connectors) or `routed-bridge` (route_bridge.py, T1183; `routed` = how many of the `n` breaks follow mapped paths, the rest are straight); `export_wire.bridges_of` (T1201) | derived, only on repaired rows |
| | `huts[].season`, `huts[].booking` | `[fromMonth, toMonth]`, `true\|false`, merged into the existing `huts[]` by folded hut name | `cache/outdoor/trails.json` `huts: {name: {...}}` | placeholder (0) |
| beaches, `beaches/{CC}.json` rows (`beaches` and `listed`) | `sea_temp` | 12 numbers, monthly mean sea surface temperature, C | the row's `sst`, else `cache/sea_temp_beaches.json` (T641 NASA MUR harvest, `pipeline/harvest_sea_temp.py`, not on disk in this checkout), else placeholder; written by `export_beaches.v2_fields` (T1097) | 0 until the box harvest runs (T1097-a) |
| | `access` | shared shape, parking within 500 m of the beach point | parking derived, transit placeholder | 522 |
| | `step_free` | `true\|false` | OSM `wheelchair=yes` (row `wheelchair`) is true, `access: "steps"` is false; placeholder wins | derived, 33 |
| | `shade` | `true\|false` (trees or cover within 50 m) | placeholder (no offline tree layer) | 0 |
| | `sunbeds` | `{eur_day}` | placeholder | 0 |
| | `lifeguard_season` | `[fromMonth, toMonth]` | placeholder | 0 |
| | `waves` | `"calm"\|"moderate"\|"surf"` | placeholder | 1 (Figueirinha) |
| lakes, `lakes/{CC}.json` rows (`lakes` and `listed`) | `alt_m` | metres | placeholder, else the export's Wikidata height `size.elevM`, else the lowest non-zero GLO-30 vertex of a published trail within 150 m of the lake's first linked bathing beach (or of the lake point when the lake is 1 km2 or smaller). Checked on 36 lakes that have both: median error 4 m, 89 percent within 20 m | derived, 964 (900 Wikidata, 64 trail heights) |
| | `access` | shared shape, parking within 500 m of the same shore point | parking derived, transit placeholder | 72 |
| | `entry_eur` | number, 0 for free | placeholder | 1 (Cinco Reis) |
| | `rentals` | `[{kind: "boat"\|"sup"\|"pedalo"\|"kayak", eur_hour?}]` | placeholder | 0 |
| | `lifeguard_season` | `[fromMonth, toMonth]` | placeholder | 0 |
| mountains, `mountains/{CC}.json` rows (`mountains` and `listed`) | `routes` | `[{id, cc, name, grade, km, ascent_m, duration_min}]`, at most 4, best first (v5 score, then rating) | published hikes from every trails wire whose detail line passes within 150 m of the summit and whose GLO-30 height there (or the row's `ele.max` when the line has no height) is within 60 m plus the peak's `eleGap` of the summit; `grade` is the trail's `f.g` | derived, 275 of 2,143 peaks |
| | `lift_info` | `{name, season?: [from, to], return_eur?, top_ele?}` | placeholder | 0 |
| | `hut_info` | `{name, ele?, season?: [from, to], booking?}` | placeholder | 1 (Triglav) |
| cycling, `cycling/route/{id}.json` | `stations` | `{start?: {name, m}, end?: {name, m}}` | the route's own service towns (`carta.services`, enrich_cycling.py): the nearest town with a railway station within 3 km of each end of the line; `name` is the station's name, `m` the metres to its town, rounded to 100 | derived, 7,598 |
| | `stages` | `{prev?: {id, name, km}, next?: {id, name, km}}` | the same numbered series in the published wires ("part Portugal 30", "Etappe 4", the word between kept in the key), else for a stretch (`sec`) of an icn, ncn or rcn ref the route of the same ref whose end is within 1.5 km of this one's start or end | derived, 788; absent where the neighbouring part is not published (EV1 part Portugal 30) |
| | `services` | `{water?: taps, repair?: [town names], cafes?}` | water and repair from the service towns within 2 km of the line (drinking water taps; a repair station or bike shop), at most 5 names; `cafes` placeholder | derived, 11,625 (cafes 0) |
| | `bike_trains` | short plain English sentence | placeholder (`pipeline/cycling/seed_bike_rail.py` holds the per operator policy, not yet per route) | 1 (57332) |
| | `rental` | `[{name, eur_day?}]` | placeholder | 0 |

Gate: `pipeline/field_stubs/gate.py` ranges `sea_temp` 0 to 32, `alt_m` -450 to
5000, `entry_eur` 0 to 500, `eur_day`, `eur_hour`, `return_eur` above 0; enum
`waves` on beaches. Size growth (full wires): trail detail +1.08 MB (+0.31%),
beaches +37 KB (+0.28%), lakes +16 KB (+0.21%), mountains +53 KB (+0.87%),
cycling detail +1.26 MB (+0.28%); the trails and cycling country files are
unchanged.

## Schema v20: provenance per key block (T1143, ROADMAP D3, 2026-11-06)

Every key block of a destination, the 18 object-valued keys the wire
contract lists, carries two more keys:

| Key | Type | Means |
|---|---|---|
| `_src` | string, one of the ids in `pipeline/config/sources.yaml` (the schema's `$defs.src` enum) | where the block's values come from |
| `_asof` | string `YYYY-MM-DD` | the date its pipeline layer last built the block |

```
"rating": { "score": 8.1, "band": "very_good", ..., "_src": "carta_rating", "_asof": "2026-11-06" }
```

The sources, their licence, cadence and owner, and which block each one
stamps are in `docs/data/sources.md`, generated from the registry. Lists
(`designations`, `members`, `gateways`), scalars and `null` blocks carry no
stamp. The schema requires both keys on every key block, so a v19 wire fails
the v20 contract until it is migrated (`python pipeline/provenance.py
--backfill <wire>`, which dates every block by the wire's own
`meta.generated_at`). The app reads both: its loader lifts the stamps off
the blocks into a side table (`continent-app/src/lib/provenance.js`) and a
v19 shard has none to lift. Every v19 key keeps its name and value.

## Multi-stage treks on the trails wire (T1184, ROADMAP D24, 2026-11-06)

Additive, no schema version change. Written by `pipeline/trails/export_wire.py`
through `pipeline/trails/treks.py`; checked by `validateTrailTreks` in
`continent-app/scripts/ci/contract.mjs` (run by `check-contract.mjs`, with
seeded breaks); read by `continent-app/src/lib/trails.js` `loadTreks` and
`src/lib/treks.js`. Status: code and fixtures, awaiting the export run.

Country file `trails/{CC}.json`, key `treks` (absent when none is filed there):

| Key | Type | Means |
|---|---|---|
| `id` | string | `trek-r{osm}` when the parent relation is known, else `trek-{cc}-{slug}`; unique across the wire |
| `name` | string | the registry name when the registry knows the trek, else the parent relation's, through `names.wire_name` |
| `cc` | ISO code | the country file it is filed in: the country of its first stage |
| `countries` | ISO codes | every country a stage is filed under |
| `how` | strings | evidence used: `superroute`, `name`, `registry` |
| `order` | `position` or `name` | what set the order: the superroute member position, else the numbers in the names (the first that passes the line check) |
| `n` | integer, 2 or more | published stages |
| `of` | integer, optional (T1201) | stages the whole path has: the superroute's member count, which `hierarchy.py` writes on each stage row and on the superroute's own row as `h.n`; present only when at least `n` and at least the highest stage number shown |
| `km`, `up`, `down`, `min` | numbers | sums over the published stages (km, metres up, metres down, minutes) |
| `days` | integer | one per stage, or the stage's own `f.d` when it is a multi-day walk |
| `stages` | `[{id, i, name, cc, km, up, min}]` | the published stages in walking order; `i` is the stage number shown (the name's own, else the position) |
| `row` | integer, optional | the trek's own published row (a parent relation that is itself on the wire) |
| `osm` | integer, optional | the parent relation id |
| `wd` | string, optional | Wikidata id from the registry |
| `missing` | integers, optional | stage numbers between the first and last that are not published (at most 40) |
| `_src`, `_asof` | `osm`, `YYYY-MM-DD` | provenance as in schema v20 (T1143): the source id and the export date |

Stage row (`trips[]` and `listed[]`), key `trek` (absent when the row is not a
stage of a built trek): `{id, cc, i, n}`, the trek id, the country file that
holds it, this stage's number and the published count. The contract requires
each pointer to name a trek that lists the row under that number, and each
listed stage that is loaded to point back. A group known to be a piece of a
longer route, one of three stages or less without proof, and one whose stages
do not meet get no trek record (`mostly_missing`, `unproven_few`, `loose_ends`
in `treks.py`, 2026-12-25): their stages carry no `trek`. Size on the 2026-09-13 wire: the 45
country files grow by about 105 KB (0.32%); detail files are unchanged.

## Planned: local transport fare per place (T1115, 2026-11-06)

Not in the wire, not produced by any script. The owner's decision 4 (2026-11-05) on the fare source is "Not now"; this section fixes the shape so a later session can build the layer without redesigning it. It refines the one-line row `dest.local_transport.fare` in the T642 table above (same key, same engine reading).

`dest.local_transport.fare`, optional and additive, one object per place; absent means "Not yet measured" and the day price stays bed and food, never a zero.

| Key | Type | Rule |
|---|---|---|
| `ride_eur` | number, 0 to 20 | single ticket, adult, full price, zone 1 or the central fare, in euro |
| `day_pass_eur` | number or null, 0 to 60 | 24 hour pass for the same zone; null when the operator sells none |
| `currency` | ISO 4217 string | the currency the operator publishes in (`PLN`, `GBP`, `CHF`...) |
| `ride_local` | number | the same single ticket as published, in `currency` |
| `day_pass_local` | number or null | the same day pass as published, in `currency` |
| `source` | string | operator name plus the page URL, or the dataset name and version |
| `date` | `YYYY-MM-DD` | the as-of date: the day the fare was read from the source, not the day it is valid from |
| `quality` | `"measured"` or `"modelled"` | `measured` only for a fare read from the source for this city; `modelled` for a country or tier prior |

Rules for the layer when it is built:
- Euro values are converted from the local value with `cache/fx_rates_eur.json` and a stated rate date; the local value is kept so a rate move never rewrites history.
- `ride_eur <= day_pass_eur` is not required (a day pass can be cheaper than two rides); `day_pass_eur` must be at least `ride_eur` when present.
- A fare older than 18 months is flagged stale in the report, not dropped.
- The first scope is the 127 metros in `reports/local_fares_metros_127.csv`, then the 614 cities (roadmap D10). The engine is `lib/price/priceDay.js`, with `transport.rides_per_day` in `config/pricing.json`; no engine change is needed when the field appears.
- Add the keys to the "Wire contract" table and `scripts/ci/contract.mjs` only in the task that produces data, with the schema version note.

## Way back on the trails wire (T1185, ROADMAP D24, 2026-11-06)

Additive, no schema version change. Written by `pipeline/trails/way_back.py`
from `export_wire.py` (after the treks, so a stage knows its trek); checked by
`validateTrailWayBack` in `continent-app/scripts/ci/contract.mjs` (seven seeded
breaks); read by `src/lib/wayBack.js` and shown by `src/browse/WayBack.jsx`.
Status: code and fixtures, awaiting the export run on the box.

`wb` sits on a country-file row that is a one-way walk (its line's ends are
more than `LOOP_KM = 0.5` apart, judged by the line, not by `is_loop`) and is
NOT a trek stage, and on every trek record (from the end of its last stage to
the start of its first). Loops, listed-tier rows and trek stages carry none.

| Key | Type | Means |
|---|---|---|
| `km` | number | straight line from the end back to the start |
| `walk` | `{km, min}` | on foot back along the route: its own distance and time (forward time; a trek adds every stage) |
| `taxi` | `{km, min, est: true}` | road estimate: straight line x 1.3, 50 km/h, minutes rounded up to 5; absent beyond 150 km straight line |
| `pt` | `{s, e, both}` | modes (`rail`, `bus`, `ferry`) found within 500 m of the start, of the end, and at both. Absent = transit not looked up (no `transit_stops` table), which is not the same as empty lists = looked up, none found. There are no public transport minutes: the repo holds no timetable |
| `_src`, `_asof` | string | provenance (T1143) |

The page says "we do not know" for a one-way walk with no `wb`.

## destinfo `access` row (D21, T1203)

Additive, no schema version change. `public/destinfo/{CC}.json` `dests.{id}.access`, built by `pipeline/export_destinfo.py` `pick_access` from `cache/access_osm.json` (`harvest_access.py`, format `access_v1`, OSM `wheelchair` and `toilets:wheelchair` tags): `{station?: {wc: "yes"|"limited"|"no"|"designated", m, name?, tw?}, toilets?: {n, m}, places?: {yes, limited, no, named?[]}, _src: "openstreetmap", _asof: "YYYY-MM-DD"}`. A part is present only when a tag exists; absent means "not mapped", never "not accessible". `destinfo/index.json` counts the rows per country as `access`. The app words every line "mapped as" (`src/lib/accessFacts.js`).
