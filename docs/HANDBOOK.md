# Viantra Handbook

Every feature of Viantra, what it does for a traveller, and exactly how it works: the rules, formulas, thresholds and fallbacks, with the config key or constant each number comes from.

Written 2026-11-04 (T1045) from the code, config and migrations on `main` at commit `944c4ef0e8`. Where code and older docs disagreed, the code was followed. Where the code does not decide something, the text says "Not found in code" rather than guessing.

## How to use this handbook

- **Find a feature** in the contents below. Each one has the same five parts:
  - **What it does**: the traveller's view, in plain words.
  - **How it works**: the actual logic, step by step, with real numbers and the config key or constant in `backticks`.
  - **Data behind it**: which data files, pipeline task and sources feed it, and how fresh they are.
  - **Where it lives**: app, pipeline and backend files.
  - **Limits**: known gaps, with register IDs (`T504-d`) where one exists.
- **Paths** are relative to the repo root. App paths start with `continent-app/`.
- **To change a number**, change it where the handbook says it lives (usually `continent-app/config/rating.json` or `pricing.json`), not in this file.
- **Keeping it true**: a task that changes a feature updates its section in the same commit (ROADMAP.md, items B1 and B7). Every rule will get a logic ID linking it to the code (item B3).
- **Related docs**: [docs/project-map.md](project-map.md) maps areas to files, [PRODUCT.md](../PRODUCT.md) says who Viantra is for, [docs/SCHEMA.md](SCHEMA.md) holds the data contract, [ROADMAP.md](../ROADMAP.md) holds the plan.

## Contents

1. [Discover](#discover)
   - [Home page](#home-page)
   - [Explore (map, cards, filters, rails, sort)](#explore-map-cards-filters-rails-sort)
   - [Explore top: search, Settings and the style door](#explore-top-search-settings-and-the-style-door)
   - [Month and "any time" selection](#month-and-any-time-selection)
   - [From town](#from-town)
   - [Destinations search](#destinations-search)
   - [Place page](#place-page)
   - [Place photos](#place-photos)
   - [Day trips](#day-trips)
   - [Nearby outdoors (Around)](#nearby-outdoors-around)
   - [Place PDF](#place-pdf)
   - [Region page](#region-page)
   - [Country page](#country-page)
   - [Shortlist (saving places)](#shortlist-saving-places)
2. [Scores, ranking and seasons](#scores-ranking-and-seasons)
   - [Place rating (Viantra rating v5)](#place-rating-carta-rating-v5)
   - [Appeal: hand scores and the rubric](#appeal-hand-scores-and-the-rubric)
   - [Beauty](#beauty)
   - [Depth](#depth)
   - [Designations and recognition](#designations-and-recognition)
   - [Fame and hidden gems](#fame-and-hidden-gems)
   - [Rating breakdown sheet](#rating-breakdown-sheet)
   - [Country and class standing](#country-and-class-standing)
   - [POI significance and labels (must-see, recommended, worth a look)](#poi-significance-and-labels-must-see-recommended-worth-a-look)
   - [Nature ratings on the place ladder (beaches, lakes, peaks, walks, cycle routes)](#nature-ratings-on-the-place-ladder-beaches-lakes-peaks-walks-cycle-routes)
   - [Trail rating (0 to 10)](#trail-rating-0-to-10)
   - [Vibe scores](#vibe-scores)
   - [Place taste profile](#place-taste-profile)
   - [Personal match and "For you"](#personal-match-and-for-you)
   - [Climate strip and best months](#climate-strip-and-best-months)
   - [When logic (the traveller's month) and When to go](#when-logic-the-travellers-month-and-when-to-go)
   - [Seasons and closures (D18)](#seasons-and-closures-d18)
   - [Crowds by month and the crowd calendar](#crowds-by-month-and-the-crowd-calendar)
   - [Sea temperature](#sea-temperature)
3. [Prices and logistics](#prices-and-logistics)
   - [The price request (one question for every screen)](#the-price-request-one-question-for-every-screen)
   - [Group size and the party](#group-size-and-the-party)
   - [Lifestyle levels](#lifestyle-levels)
   - [Food and drink per day](#food-and-drink-per-day)
   - [Bed price per night](#bed-price-per-night)
   - [The day price and the five price bands](#the-day-price-and-the-five-price-bands)
   - [Local transport](#local-transport)
   - [Activities and things to do](#activities-and-things-to-do)
   - [Destination price card ("What a day costs")](#destination-price-card-what-a-day-costs)
   - [Trip total (planner)](#trip-total-planner)
   - [The buffer (Ask budget search)](#the-buffer-ask-budget-search)
   - [Money formatting](#money-formatting)
   - [Food and drink prices (pipeline) and the Eat and drink section](#food-and-drink-prices-pipeline-and-the-eat-and-drink-section)
   - [Stays: the Booking and Hostelworld scrape](#stays-the-booking-and-hostelworld-scrape)
   - [Live stays (Xotelo, tonight's hotel prices)](#live-stays-xotelo-tonights-hotel-prices)
   - [Flight sweep (the Worker)](#flight-sweep-the-worker)
   - [Flights and fares in the app (swept and live)](#flights-and-fares-in-the-app-swept-and-live)
   - [Airports in reach from home and the way to the airport](#airports-in-reach-from-home-and-the-way-to-the-airport)
   - [Airport transfer per mode (airport to the place)](#airport-transfer-per-mode-airport-to-the-place)
   - [Driving your own car: fuel and tolls](#driving-your-own-car-fuel-and-tolls)
   - [Car hire](#car-hire)
   - [Train, bus and travel between places](#train-bus-and-travel-between-places)
   - [Price map and price feel labels](#price-map-and-price-feel-labels)
4. [Planning](#planning)
   - [Viantra's own trips (the curated journeys library)](#cartas-own-trips-the-curated-journeys-library)
   - [Ready-made composed trips (the trips layer)](#ready-made-composed-trips-the-trips-layer)
   - [Trip finder ("Trips for you")](#trip-finder-trips-for-you)
   - [Plan home and the plan flow](#plan-home-and-the-plan-flow)
   - [The traveller's trip page](#the-travellers-trip-page)
   - [Day planner](#day-planner)
   - [AI day plan (plan-day)](#ai-day-plan-plan-day)
   - [AI town suggestions (suggest-city)](#ai-town-suggestions-suggest-city)
   - [Magic import (parse-booking)](#magic-import-parse-booking)
   - [How Viantra uses AI (public page)](#how-carta-uses-ai-public-page)
   - [Past trips](#past-trips)
   - [Together and shared trips](#together-and-shared-trips)
5. [Outdoors and imagery](#outdoors-and-imagery)
   - [Trails: finding and choosing walks](#trails-finding-and-choosing-walks)
   - [Trail routing and repair tools (trailslab, brouter)](#trail-routing-and-repair-tools-trailslab-brouter)
   - [Trail difficulty](#trail-difficulty)
   - [Trail summaries](#trail-summaries)
   - [Trails external check](#trails-external-check)
   - [Trail distance, climb and walking time](#trail-distance-climb-and-walking-time)
   - [Trail page](#trail-page)
   - [Cycling routes and the cycle page](#cycling-routes-and-the-cycle-page)
   - [Beaches](#beaches)
   - [Lakes](#lakes)
   - [Mountains and peaks](#mountains-and-peaks)
   - [Shared outdoor page pattern](#shared-outdoor-page-pattern)
   - [Image ladder (sized copies)](#image-ladder-sized-copies)
   - [Licensed photo sources and credits](#licensed-photo-sources-and-credits)
   - [Hero image choice](#hero-image-choice)
   - [Photo gallery](#photo-gallery)
   - [Image audits](#image-audits)
   - [When there is no photo (map and placeholder fallback)](#when-there-is-no-photo-map-and-placeholder-fallback)
6. [Ask Viantra, accounts and platform](#ask-carta-accounts-and-platform)
   - [Ask Viantra](#ask-carta)
   - [Sign-in and account](#sign-in-and-account)
   - [My trips (saving and storage)](#my-trips-saving-and-storage)
   - [Together, sharing and collaborative trips](#together-sharing-and-collaborative-trips)
   - [The Pass, paywall and Stripe checkout](#the-pass-paywall-and-stripe-checkout)
   - [Languages](#languages)
   - [Admin panel, moderation and telemetry](#admin-panel-moderation-and-telemetry)
   - [The data wire (pipeline to app)](#the-data-wire-pipeline-to-app)
   - [Data quality scorecard and gate](#data-quality-scorecard-and-gate)
   - [Catalogue gaps: add and prune places (D15)](#catalogue-gaps-add-and-prune-places-d15)
   - [Hand corrections (pipeline overrides)](#hand-corrections-pipeline-overrides)
   - [Evals (one runner, one results format)](#evals-one-runner-one-results-format)
   - [Travel taxonomy and tagging](#travel-taxonomy-and-tagging)
   - [Why this place and refreshed dates](#why-this-place-and-refreshed-dates)
   - [Viantra Intelligence API](#carta-intelligence-api)
   - [Truth set (hand-verified answers, scored per release)](#truth-set-hand-verified-answers-scored-per-release)
   - [Deploy (Cloudflare Pages, R2, prerender, SEO)](#deploy-cloudflare-pages-r2-prerender-seo)
   - [The build box (Hetzner scheduled runs)](#the-build-box-hetzner-scheduled-runs)
   - [CI and checks](#ci-and-checks)
7. [Appendix: what writing this handbook found](#appendix-what-writing-this-handbook-found)

---

## Discover

Discover is the part of Viantra where a traveller finds a place: the home page, Explore with its map, cards and filters, the search tools, and the pages for a place, a region and a country. Every figure on these screens comes from the shipped data files or the app's own price engine, and a block with no data is left out rather than shown empty.

### Home page

**Home is a place again (K1, reel tabs v2, 2026-12-01).** `HOME_OFF` is gone: the Home place in the header, the logo and `?tab=home` open the home page. A first visit with no link still opens on Explore, because `FIRST_VISIT_OPENS_HOME` in `src/lib/homeVisit.js` is false until Home is redesigned (checkpoint G of that run); set it to true to send a first visit to Home.

**The dock (K1, reel tabs v2, checkpoint B shape A).** `src/components/BottomNav.jsx` and the one dock block in `src/styles/10-shell.css`. A paper bar flush on the bottom edge, 64 px tall plus the home indicator's inset (`--dock-h`, `--safe-bottom`; `--bottom-nav-h` is their sum and is what every layout keeps free). Two places each side of the +: Home and Explore, then Friends and My trips, from the same `PLACE_ITEMS` the header reads (`side` says which side; the dock uses the short word in `dockLabelKey`). The + is a 64 px terracotta disc that rises 34 px out of the bar (`--dock-plus`, `--dock-rise`; the bar's shape is an SVG path in the middle 88 px) with the word "Plan" under it on the line of the other words; it opens Plan (`data-nav="plan"`). With an unsaved plan on the device the word is "Continue" and a paper dot sits on the disc. The place showing stands in terracotta on a tinted capsule (`.bottom-nav-ind`, `--dock-tint`) that holds its icon and its word and slides to the next place (`useNavMarker`, `--dur-dock`); on Plan no capsule shows and the + word turns terracotta. Friends carries the count of what waits on you (`.bottom-nav-badge`, "9+" at most). A press ticks once (owner 2026-12-01: a light tick on every tap that does something, navigation included; on click, never on pointerdown, never twice) and the + ripples from the finger. The bar's box is as tall as the rise but only the bar and the middle take presses, so what shows beside the + stays pressable. From 600 px the places stay next to the +. Reduced motion: no slide, no ripple. The bar steps aside for the on-screen keyboard and inside a wizard step, as before. Checked from source by `tests/dockNav.test.mjs`.

**The shell splits at 1024 px (K1, reel tabs v2).** The layout still splits at 768 (`useIsDesktop`, one column below, panes from 769); the shell has its own split (`useHasHeader`, `src/hooks/useIsDesktop.js`). Below 1024 px no header is drawn: `App.jsx` renders `<header class="top-bar is-bare">` with Explore's band in it on Explore and nothing elsewhere (the element stays because `--filter-h` is measured from it and it carries the top inset, `--safe-top`), `--header-h` is 0, the dock navigates and the page face is the way to Account. From 1024 px the header shows, the dock hides and `--bottom-nav-h` is 0. The dock's z-index is above the pages that open over a tab (My trips, Friends, Account), which end at `--bottom-nav-h`, so the + is never cut. A bar that floats centred over the dock (the trip page's "Plan your days" bar, the day planner's auto-plan bar, the Undo note above them) adds `--dock-clear` (the rise, 0 where there is no dock or the keyboard is up), so the + never covers it. On a phone those pages start at the top inset (it was 60 px of header). The on-screen keyboard still hides the dock (`useKeyboardOpen`, now up to 1023 px on a coarse pointer). The dock no longer steps aside inside a planner's wizard step: with no header it is the way out of a step that has no Back. Checked from source by `tests/shellSplit.test.mjs`.

**The page face (K1, reel tabs v2).** `src/components/PageFace.jsx`, fed by `ShellFaceContext` from `App.jsx` (`user`, `place`, `goTo`, `requestAuth`). It is the header's own `AccountLink` in the head of each root page, in the page's flow (it scrolls away): signed in, your initial on a 44 px disc that opens Account; signed out, the "Sign in" pill with the small person disc beside it, so a guest keeps the door to Account (language and currency live there). Mounted at the end of Explore's band row, in Plan home's head (beside the greeting), at the end of My trips' head, in Friends' head (the timeline and both waiting states) and on Home's film; not on Account. CSS shows it below 1024 px only. On Explore up to 430 px wide, signed out, Ask drops its word so the search field keeps its hint. Checked from source by `tests/pageFace.test.mjs`.

**The header's places (K1, reel tabs v2).** `PLACE_ITEMS` in `src/components/AppHeader.jsx` is Home, Explore, Friends, My trips, in that order, each with the cut-paper icon it also wears in the dock (`HouseIcon.dockHome`, `dockExplore`, `dockFriends`, `dockTrips`). The place showing stands in terracotta on a tinted capsule (`--dock-tint`) that glides between places (`useNavMarker`). Friends carries a count of what waits on you (`useWaiting()`, the `.nav-badge`; its name then reads "Friends, 2 waiting on you"). Plan left the row: "Plan a trip" (`.header-plan`, `PLAN_ITEM`) is the one filled action at the right, and reads "Continue" with a dot while an unsaved plan is on the device. The shortlist count after My trips is gone from the header and the dock (the `nav.myTripsCount` string went with it).

**What it does.** The home page opens a first visit with a full-screen film of real places, the line "A cheap flight is not a cheap trip" and an Ask Viantra field. Scrolling down, it shows what a week really costs at one place (flight, bed, food), a short tour of the app, a budget slider over real places, and the three plans. Anything typed in the field opens Viantra's chat on Explore, already asking.

**How it works.**
1. When it opens: only on a first visit, meaning no query string, no hash and no earlier visit mark in this browser (`readFirstVisit`, key `continent.homeSeen.v1`). The mark is written on every load, so it shows once per browser. If storage throws, the visit counts as a return visit. A return visit opens on Explore instead.
2. Hero film: five licensed clips (`FILM` in `lib/homeDemo.js`: Bled, Lagos, Dubrovnik, Porto, Hallstatt), each shown 9 seconds (`useAutoAdvance(..., { ms: 9000 })`) with a crossfade. Only the current and next clip are loaded. The film stops when off screen (20 percent visibility threshold), in a hidden tab, or under reduced motion, where the first poster stands still. There is no pause button (owner decision).
3. Boarding pass: under the field, for the place on screen, the cheapest return flight from the traveller's home airport in any month (`cheapestReturnAnyMonth`), with airline and the date the price was checked. Shown only when the flight sweep has a fare; never guessed.
4. Ask field: max 200 characters. Text is sent as `{ question }`; an empty submit sends `{ open: true }`, which opens the chat empty. Pointing at the field preloads the chat code and the guided search data.
5. The real cost (`HomeCost`): the story place is Bled (`STORY_PLACE = 'gem:bled'`) for 7 nights (`STORY_NIGHTS`). The week is `weekSum`: bed = `stayEur` x nights, food = `foodEur` x nights, total = bed + food + flight (flight only if the sweep has one). The day prices come from the traveller's Lifestyle through the price engine. If the place has no price, the section is not shown.
6. The proof (`HomeProof`): two bars on one scale, "what a flight site shows" (the flight alone) against "what Viantra shows" (flight, bed, days). Hidden when there is no flight in the sweep.
7. The tour (`HomeTour`): five chapters as tabs (Ask, Explore, Plan, My trips, Together), each with a screen recording. It plays through once while in view; a tap on a tab takes over and loops that clip; after one round it rests on the first chapter.
8. Try it (`HomeTry`): the film's places sorted by day price, 5 on wide screens and 4 on a phone. The slider runs from the cheapest minus 10 euros to the dearest plus 20, rounded to 5. It starts at the third cheapest. Places under the budget are lit; the cheapest that fits is marked best value. The section hides when fewer than 3 places have a price. The foot opens Explore with that budget as a filter.
9. Plans (`HomePlans`): the three tiers from `TIERS` and `TIER_ORDER` (billing), with prices and a short list each.
10. While the film sits under the top bar, the bar turns transparent (root attribute `data-home-film="under"`). That holds at every width: since G14 (2026-11-12) the phone has no second bar of its own on the film, so the one brand and the account disc sit in the shell's top bar, and the film starts at the top of the window. `scripts/verify_home.mjs` checks one visible brand at 390, 375 and 1440 px (`onebar`).

**Data behind it.** The catalogue (`public/boot.json`, `public/dest/{cc}.json`), the day prices from the price engine (`lib/price/`, `config/pricing.json`), and the flight sweep fares (`data/flights/` on R2, written by the flight-sweep Worker). Clips and posters are static files under `public/home/`. No pipeline task builds the home page itself.

**Where it lives.** continent-app/src/browse/home/HomePage.jsx, continent-app/src/browse/home/HomeHero.jsx, continent-app/src/browse/home/HomeStory.jsx, continent-app/src/browse/home/HomeCost.jsx, continent-app/src/browse/home/HomeProof.jsx, continent-app/src/browse/home/HomeTour.jsx, continent-app/src/browse/home/HomeTry.jsx, continent-app/src/browse/home/HomePlans.jsx, continent-app/src/lib/homeDemo.js, continent-app/src/lib/homeVisit.js. Docs: 1.CARTA.md (root). Latest reports: T998, T988.

**Limits.**
- Without a sweep fare from the home airport, the boarding pass and the proof section do not show, and the cost headline drops the flight.
- The story place and the film places are fixed in code, not chosen per traveller.
- The design-lint check fails on the approved gradients (register T998-a, owner decision pending).

**The G14 home, behind a flag (T1209).** A second, compact home built for ROADMAP G14. It is off: `HOME_G14 = false` in `continent-app/src/browse/home/homeVariant.js`, so every visitor gets the home above until the owner approves the design direction (row T1111-a). `?home=g14` previews it for the browser tab's session (sessionStorage key `carta.home`), `?home=v3` goes back. When chosen, App.jsx fetches its chunk (`HomeG14.jsx`, about 1.7 KB plus 1.4 KB CSS gzip) while the catalogue loads and draws it directly.
1. Promise: the kicker, `home.title` as the h1 and `home.sub`, then two doors: "Find a place" (Explore) and "See a sample trip" (`#journey=si-hiking-triglav-hut-to-hut`, `SAMPLE_JOURNEY`).
2. One real day: Bled (`EXAMPLE_PLACE = 'gem:bled'`) this calendar month, a person: `priceDay` with `priceRequest({ choices, xm: <this month> })` and no switched-off items, so the bed and the food and drink at the traveller's Lifestyle and stay tier. Total = `stayEur + foodEur` (`dayParts`), a two-part bar and two lines. Priced in an idle callback after the first paint. Hidden when either part has no price. No flight: the foot strip says the flight comes on top from Google Flights when planning.
3. Waitlist: the K3 form (`WaitlistForm`, source `home_g14`), then the referral link: one fixed link for everyone, `/?utm_source=waitlist_share&utm_medium=referral` (`shareUrl`), shared with the system share sheet, else copied to the clipboard, else shown in a field. The K12 channel counts count it as channel `waitlist_share`, medium `referral`. It carries no person and nothing is stored.
4. Checks: `tests/homeG14.test.mjs` (flag, parts, link, six languages) and `scripts/verify_home_g14.mjs` (DOM at 390 and 1440); `verify_csp.mjs` loads it as screen `home-g14`.

### Explore (map, cards, filters, rails, sort)

**What it does.** Explore is the catalogue of places as a photo grid and a map. Each card shows the name, the Score, the country, and what a day there costs one person, plus the way there. At rest it shows themed rails ("Best in October", "Hiking bases"); any filter or search turns it into one filtered list. On a desktop the map sits beside the list and both show the same places.

**How it works.**
1. Rows: every destination with coordinates, one card per city. Extra airports of the same city (`gateway_of`) are dropped, and "Rome (Fiumicino)" becomes "Rome" (`dedupeGateways`). If two places share one photograph, only one keeps it.
2. Day price: each row carries `cost.dayEur` (bed plus food and drink a person, at the traveller's Lifestyle) from the price engine (`priceDays`, default request `DEFAULT_PRICE_REQUEST`: 2 adults, any time, `stay: 'home'`). A national stand-in figure carries the estimate tilde.
3. Way there: under the travel mode (`TRAVEL_MODES = ['any','plane','train','bus','car']`), each place gets the cheapest return a person: a flight from the home airport sweep (with the traveller's bag), or train, coach or car priced from the From point (`wayFor` in `lib/travelWay.js`). "Any" takes the cheapest way. Ground ways over 20 hours one way are dropped (`MAX_GROUND_HOURS = 20`). Party rules: a child pays a full plane seat, half a train or coach ticket; a baby flies on a lap for a small fee; the car is shared. A place the chosen ground way cannot reach leaves the list; in plane mode a place without a flight keeps its row.
4. Filters, first pass (`useExploreCatalog`): text search (a picked search result names its places, `lib/search/picked.js`), countries (kept, or left out with `countryNot`), and what an account or a rail set: trip kinds, rating range, hidden gems, UNESCO, top beach, big place, saved only, travel time reach. G12 (Explore top, 2026-11-18): the filter pane and Strong match left Explore; no control on Explore sets these any more except a rail's See all and Saved, and each shows as a removable chip.
5. Filters, second pass (`taxRows` in `explore/useExploreRows.js`), kept in the URL: rating band and up (`xv`, a rail's See all), month (`xm`, the month must be in `climate.best`), no car (`noCarOk`), budget ceiling (`xb`), quiet (`xp=q`), and the guided facets from Ask and the rails (vibe `xe`, area `xa`, near `xn`, close by `xd`). Kind of place, Good for, budget floor, flight up to, best of and near the sea left with the pane (G12); an old link's `xk`, `xr`, `xbm` and `xfh` are dropped.
6. Rating bands (`lib/rating.js`, `minVerdict` and `FILTER_BANDS`): cutoffs from `config/rating.json` `bands.cutoffs`: exceptional 9, excellent 8.3, very good 7.6, good 6.9, pleasant 6. An old link's v4 tier ("1" to "3") reads as the band of the same cutoff. The filter pane that offered these (`ExploreFilterRail.jsx`) was deleted in G12 (Explore top).
7. Good for (role) rules (`ROLE_RULES` in `lib/taxonomy.js`, `visit_h` = hours to see the highlights): under 3 h is a stop; 8 h or more with base suitability 0.6 or more is a base; 5 to 8 h with at least 4 other places within 45 km is a basecamp; 3 to 6 h with good or excellent transit is a day trip; otherwise 6.5 h or more is a base, else a day trip.
8. Sort (`SORTS`): Rating (default, by `rating.score`), Cheapest (day price ascending, places with no price last, ties by rating), A to Z, Country (then rating). "For you" is offered once the traveller has a taste profile; it is not the default because `match.for_you_default` is `false`. For you = month score + `lambda` x (fit minus 0.5), with `lambda = 2`, so the match moves a place by at most one point. Fit shows from 55 percent (`show_min`), Strong match is 70 percent (`strong_min`).
9. Guided order: under a vibe the list sorts by vibe score, then fame, then rating; around a place ("near") it sorts nearest first. The default sort then reads "Best match".
10. Rails (overview only, `ExploreRails.jsx`, rules in `explore/useExploreRails.js`), capped at 16 tiles each (`CAP`, was 12), round-robin by country (`interleaveByCountry`), in this order: Saved; Best in {month} (in season and Very good or better); Under {ceiling} in {month} (Good or better, in season, under a ceiling that is the traveller's budget or the cheapest third of the catalogue rounded up to 5 euros, at most 2 per country in the first 12, sorted by price); Top rated (Excellent and up, best Score first); Hiking bases; Beach towns in season (beach vibe 80 or more and in season); Old towns; Islands; Hidden gems (best Score first); Mountain villages; World Heritage; By a lake; Go without a car; Food and wine; Places with a view; Castles; Villages; City breaks; Good for families; For two; Art and museums; Quiet in high season (only June to September). A theme rail (Hiking bases and the twelve from Old towns on) holds the places scoring 80 or more in that vibe of `public/search/guided.json` that are also Good or better, best Score first; its See all is the same vibe filter (`xf.vibe`, which lists from vibe 55, strongest first). Down the page a place that already led an earlier rail (its first 4 cards, `spreadLeads` in `explore/railLeads.js`) moves behind the fresh ones, so the rails do not open on the same photographs; only the order changes. The rail month is the month filter, else the traveller's travel month, else the current month. Every rail with at least 4 places is drawn as a strip on every width (Explore rails 2026-11-18; the old cap of 4 on desktop and 3 on a phone, T427, is lifted); off-screen rails skip layout until near (`content-visibility`); until the guided data has loaded the list stops before Hiking bases, so the vibe rails arrive below what is on screen and never push it down. The quick chips keep the price and season rails. On a phone the row under the category tabs holds the rails' doors as sideways chips (every drawn rail but the first, each opening what its See all opens, Strong match first when a taste is set) with the Trip dock pinned at its right end, so the dock never stands alone on a row (`ExploreTab.jsx` `.xsub--rails`). "See all" applies the same filter to the list, from the rail head (the word with an umber arrow disc, named "See all: {rail}") and from the tile that ends every strip (the next places' photos as round faces, "See all" and the rail's name). A rail card: the photo (the card's link, stretched over the card), then the name, its Score and the day figure on one line (a long name wraps to two, and every card keeps room for two name lines so all cards of a strip share one height), the flag and country, then bed plus food and the return fare apart (`RowFormation slot="figure"` and `slot="parts"`). Spacing (`styles/85-explore-rails.css`): title to strip 12 px (16 from 1024), rail to rail 24 px (32 from 1024; owner 2026-11-18, was 40 and 56), and on a desktop 16 px on each side of the Map button's row between the tabs and the first title.
11. Grid: 48 cards a page, more on scroll (`PAGE = 48`). Hovering a card for 150 ms (focus 400 ms) opens a preview popover up to 320 px wide, beside or under the card, never over its photo.
12. Map (`ExploreMap.jsx`): one GeoJSON layer, no clusters. Dot size by kind (`KIND_RADIUS`: metro 9, city 7, area 7, town 5.5, village 4.5), darker ink for a better rating. The thirty best rated in view carry name and day price labels; the cheapest is placed first and a label that would collide stays a dot. The cheapest in view gets the best-value marker. The camera fits the list inside Europe (`EUROPE` bounds, west -11 to east 32, south 35 to north 62). A hover card shows from zoom 8 (`CARD_FROM`). A keyboard layer holds up to 30 pin buttons (`KPIN_CAP`). While the map is up, the list and count show only places inside the viewport. The map code (maplibre) loads only when first asked for. Every map imports maplibre-gl 6 through `src/map/maplibre.js`, which hands it the URL of its bundled worker; never import `maplibre-gl` directly (T1066). Base map (G12, 2026-11-20): our own Protomaps tiles, a Europe extract (zoom 0 to 13, overzoomed beyond) of the OpenStreetMap planet build in one PMTiles file on R2 (`data/maps/`), read by byte range through the `pmtiles://` protocol (`src/lib/map/pmtilesProtocol.js`) and drawn by `src/lib/map/cartaMapStyle.js`: warm land, grey-green sea, beige borders, parks from zoom 8, roads only from zoom 10, sea names, countries in spaced capitals up to zoom 7, the larger towns from zoom 6 (a town shows two zooms after its own `min_zoom`), lakes from 9; labels in Noto Sans from our glyph host; a dark palette exists for when the app has a dark mode; credit "© OpenStreetMap". If the file cannot be read (its header fails), the map switches once to CARTO Voyager and keeps its own layers (`basemapFallback`; the container's `data-basemap` says which drew). The style names a manifest, `data/maps/basemap.json`, not a file: the pmtiles source reads it once a visit (cached five minutes) and opens the extract it names, or `BASEMAP_FILE` if the manifest is missing, malformed or slower than 3 s (`ManifestSource`). The Hetzner box refreshes it monthly (`carta-basemap.timer`, second Wednesday 02:00, `infra/hetzner/cax11/basemap_refresh.sh`): a newer Protomaps build becomes a new dated extract and the manifest moves to it, so no deploy is needed; extracts the job uploaded are deleted 30 days after they were replaced, nothing else. The owner only checks `~/logs/basemap.log` (`docs/owner/maps-refresh.md`).
13. Overview card (`lib/placeOverview.js`): name, region (a named area from the guided data, region before coast before range, else the country), the month score when a month is set, one reason (guided answer, then the month's own sentence, then "good in {month}", then the best months), the day price, the save control.
14. Start dialog: the first time Explore opens on a wide screen it asks one question and shows From, Where to, When, Who. Shown once per device, never on a shared link or under a test driver. Below 1024 px a first visit with no travel style opens the Style Studio's create flow instead (see Travel styles); the taste questions are gone (G12, 2026-11-18).
15. Filter strip (rules in `browse/explore/chipRules.js`): a chip for each filter a rail or Ask set, each removing itself, Clear all first; on a desktop only Saved is left out (the toolbar has its toggle). G12 (Explore top, 2026-11-18): the Trip dock, the Filters button and Strong match left the strip.
16. Saved chip and save: the per-place save control is a bookmark (outline, filled when saved), with one fixed name "Save {place}" and `aria-pressed`, so the name never flips. On a wide Explore list (from 1100 px) the word "Save" or "Saved" stands beside the bookmark; the accessible name stays the fixed one. The cairn stays the My trips mark. The Saved chip in the toolbar and on the overview quick row wears the same bookmark, filled while on ("Show only saved places"), so saving stays one tap away on every width. A traveller's own save plays a 240 ms tick and ring (none under reduced motion); the first save of a session bumps both nav marks once.
17. Names and price parts on the list: a phone row gives the place name the full text column, with the figure beside the region, so names show in full. The column head ("A day, a person") and the price notes left the Explore list, the rails, the grid cards and the map list, so ListHead is gone: every row carries its own unit; what the row's figure means now lives in the price sheet (see "The day price and the five price bands", Explore rows).

**Data behind it.** `public/boot.json` (boot index, 3,868 records), `public/dest/{cc}.json` and `public/dest/_rank.json`, split from `app_data/app_data.json` by `continent-app/scripts/sync-data.mjs` (runs with `npm run dev` and the build). The split ships only when the payload passes `docs/wire.schema.json` and both the boot index and the rank tier decode back to the full records; the rank tier proof uses the tier's own `projectField` (pick, omit, map, no `_src`/`_asof` stamps). Ratings from `python run_pipeline.py fame` and `rating_v5_profile`; climate from `climate`; crowds from `crowding`. Guided vibes, areas and nearby distances from `public/search/guided.json`, built by hand with `python pipeline/guided_search_layer.py` (not a scheduled task; the file on disk is dated 2026-10-29). Flight fares from the flight sweep (R2 `data/flights/`).

**Where it lives.** continent-app/src/browse/ExploreTab.jsx, continent-app/src/browse/ExploreMap.jsx, continent-app/src/browse/ExploreCards.jsx, continent-app/src/browse/ExploreRails.jsx, continent-app/src/browse/PlaceOverview.jsx, continent-app/src/browse/StartDialog.jsx, continent-app/src/browse/explore/ExploreToolbar.jsx, continent-app/src/browse/explore/chipRules.js, continent-app/src/hooks/useExploreCatalog.js, continent-app/src/lib/guidedSearch.js, continent-app/src/lib/taxonomy.js, continent-app/src/lib/placeOverview.js, continent-app/src/lib/match.js, continent-app/src/lib/travelWay.js, continent-app/config/rating.json. Pipeline: pipeline/guided_search_layer.py, pipeline/explore_overlay.py. Latest reports: T980 to T983, T968, T1038.

**Limits.**
- For you stays off as a default until the persona gate passes (`_for_you_default` note in `config/rating.json`).
- Guided facets (vibe, area, near) hold the list empty until the guided data has loaded.
- A lite record (before the country shards arrive) lacks the sights line in the preview and map tip (register T271-a).
- Several DOM check scripts still expect the old phone top line (register T961-b). Since the explore polish (2026-11-18), `verify_explore`, `verify_bottom_nav`, `verify_tab_switching`, `verify_lifestyle`, `verify_stay_tiers` and `verify_friends` use the corner style disc, the Trip dock and the account icon (since the Style Studio, 2026-11-18, `verify_lifestyle` and `verify_stay_tiers` check the studio's spend step); `verify_desktop_shell`, `verify_phone_chrome` and `verify_keyboard` fail the same way on the base and were left as they are. `scripts/verify_home.mjs` still waits for the week section T953 removed (`.hv-week`), so it stops before its checks; its `header` and `onebar` checks were checked by hand on 2026-11-12 (G14).

### Explore map view (G12, 2026-11-20)

**What it does.** The map view of Places. On a phone the map fills the screen above the nav with a floating search, Ask and one chip row (Filters, the style, the settings); a "List of {n}" pill opens a three-stop list sheet and a tapped pin shows a one-place card. On a desktop the list is a 400 px column beside the map, with hover linking both ways. Decision: `.work/2026-11-20-map-view/decision.md`.

**How it works.**
1. `ExploreTab` publishes the view through `browse/explore/mapViewStore.js` (and `html.is-map-view`); `ExploreBand` turns into the floating band on a phone (`is-map`), leading its chip row with Filters; `86-map-view.css` lays the page out and hides the header, tabs, heart and zoom on a phone.
2. `ExploreMap` builds one GeoJSON of the places the filters keep: id, name, Score, the figure (the cards' `priceFigure`, whole euros, or the Score on the outdoor tabs), `eur`, and `rank` (the index in the list's sorted rows). It feeds `dests` (pills) and `dests-c` (clustered to zoom 6: bubbles and dots). Layers and canvas pill images: `browse/explore/mapPins.js` (`styleimagemissing`, no glyphs).
3. After every move (and again on the next idle), `refreshPins` hides the pills and bubbles that would sit under the floating chrome (the `chrome` selector plus the map's own controls), keeps the best-ranked pills only (W x H / 18,000, 10 to 40) and marks the cheapest priced place in view (`xpin-best`; only a place inside the view, measured with its saffron dot; when it has no room its pill takes it and the pins it meets step aside, it draws past MapLibre's collision, and it is named only when placed, never under the chrome or the picked pin; `verify_explore.mjs` "one best value in view"). Hover or a ringed card lifts a pin (`xpin-hot`); the pick is `xpin-picked`.
4. A filter or settings change calls `setData` and never moves the camera; `fitKey` (the search) frames anew. A pick under the chrome eases into the open part.
5. Keyboard: up to 30 transparent buttons over the drawn pins, placed when the map settles, hidden while it moves. The phone sheet is `MapSheet.jsx` (closed, peek, half, full; flick over 0.45 px/ms; its head keeps Sort and List), the card `MapTapCard.jsx`; the desktop column is `MapPlacePanel` with `linkedId` and `onLink`.
6. Check: `node scripts/verify_map.mjs --build <fast build>`; unit test `tests/mapPins.test.mjs`. `verify_explore.mjs` and `verify_map_size_cards.mjs` still look for the old DOM pins.
7. Round 2 (2026-11-20, decision `.work/2026-11-20-map-view-2/decision.md`). Pins by zoom: `refreshPins` places, in the list's order, a photo pin (the place's own photograph cut square, a paper ring, the Score as an ink plate on its corner, a label with the figure and, for the top ones, the name; drawn on a canvas in `mapPins.js` and added with `map.addImage`), else a price pill, else a dot, each where its box fits clear of the others and the chrome: under zoom 4.5 three photo pins (all named) over the bubbles (bubbles now end at zoom 4), 4.5 to 6.5 six (two named), 6.5 to 8.5 ten (four named), from 8.5 sixteen (named where the name fits; a name wider than 170 px is never cut, the pin goes without it). Every pin stands on a 5 px point. The photographs load once the camera rests (our CDN copy, else the Commons thumb, both CORS; six at a time, 48 kept, the oldest out), and a place stays a pill until its photo is in; one that fails stays a pill. MapLibre 6 answers missing pin images through `setMissingStyleImageResolver` (the old `styleimagemissing` listener left "xc 23" warnings). Fix round D (judgement-4): the bubbles end at zoom 4.5, not 5. The cluster index of tile zoom 4 serves zoom 4 to 4.99, so the layers end them: `xcluster` and the clustered dots (`dest-dots-low`, `dest-halo-low`) stop at `BUBBLE_MAX` (4.5) and from there every place is a dot from `dests-all`, a source that never clusters (`DOT_LAYERS`, `HALO_LAYERS` in `mapPins.js`). The best value pill still draws past MapLibre's collision but takes its room (`icon-ignore-placement: false`), so a pill or a bubble under it gives way; it was drawn over a count bubble at Europe zoom. When no photo pin got its name in the first pass, the first one whose named box fits clear of the edge, the chrome, the other photo pins and the best value takes it and the pills it meets step aside; a name that fits nowhere stays off (no style with By the water and Hidden gems at 390: Porthcurno's named label would pass the left edge, Finale Ligure's would cover the best value). Checks: `verify_map.mjs --d-only` (best value over no bubble at Europe zoom in 390 en, 390 nl, 360 de, 1440; a named photo pin; no bubble at 4.6; the rows, the sheet head, the quick row, the count and the style chip).
8. Round 2 list and card: rows are `MapRow.jsx` (112 x 96 photo, 128 x 96 in the desktop column; the name with the Score inline, the flag and region with the water facet, the hidden gem and "Best value" for the cheapest in view; the figure over its basis and the match mark). The sheet head is In view | All (All every place the filters keep, at most 120 rows; the choice never changes on a pan) and Filters, then Sort (`SortMenu` bare) and the basis (opens Settings at Prices); nothing in view shows "Nothing in view" on the pill and Show all {n} or Zoom out in the sheet. The tap card (`MapTapCard.jsx`) has Close, the List pill riding 12 px above it (`--xmap-card-h`), and the neighbours in the list's order peeking at both sides: a sideways swipe or the arrow keys pick the next. From 1024 px the pick is `MapAnchorCard.jsx`, hung beside its pin as a MapLibre marker on the side with room for it (else the roomier side, and the map pans the overflow back inside the frame; it sets the house font, which a marker does not inherit), and the column (380 px, 440 from 1440) keeps its rows with the picked one washed. From 769 to 1023 px (a tablet held upright, 820) the map keeps the phone's model inside its frame (`ExploreContent.jsx` `MAP_SPLIT`): the List pill, the tap card and the half sheet at most 560 px and centred, the full sheet the frame's width with its rows in two columns; the style disc steps aside while the sheet or a card is up. Fix round D (judgement-4): a map row, the tap card and the anchored card say the basis short (`usePlaceFigure().short`, keys `price.basisShort.*`: "a day, each", "pro Tag, p. P."; the head says it in full, the spoken name keeps it whole) and the row's match mark stays on the figure's line, level with it (the basis wraps inside the figure's button first), so every row keeps one height. The sheet head says each control once: on a phone In view | All and List, then Sort and the basis on one line (Filters is the chip row's, one row above); from 769 px one line, In view | All, Sort and the basis (Filters is the search field's and the quick row's, List | Map the band's). On the map the applied row's tools keep Share only: Sort is the sheet's or the column's head, Saved a quick chip. Fix round E (judgement-5): on the map the applied row keeps no tools at all, and from 769 px with no filter on it is not drawn (`.xhead.is-bare`), so the map starts 12 px under the tabs instead of under an 84 px band holding one icon; with filters on it shows their chips and Clear all. Share stands once: from 1024 px just before List | Map at the tab row's end (`ExploreCategories` `end`, `.xcats-share`; the switch keeps its place between list and map), from 769 to 1023 px in the search field as on a phone (the six tabs need the row there; `.band-share`). A picked row in the desktop column no longer moves its content 8 px (the selected rule is as specific as the row rule, so its padding holds against its negative margin). No cut text on a tablet either: the band field shows its long hint ("Search a place, region or country") only while it fits the field and the short one ("Search places") otherwise (`ExploreBand` measures it on resize and when the fonts land), and from 769 to 1023 px the tabs and the List | Map switch sit 16 px apart; where six tabs still do not fit (es and it at 769) the row slides sideways with a 32 px fade on a side that has more and keeps the chosen tab in view (`ExploreCategories` reads the edges). Fix round F (judgement-6): from 769 px a quick filter that is on shows once on the map, checked in the quick row: the applied row lists only filters the quick row cannot show (`mapRowChips` in `chipRules.js`, a month, an area, No car needed), so with only quick filters on it is not drawn and the map stays 12 px under the tabs, and Clear all stands in the quick row as quiet words (`.xquick-clear`) right after the checked chips, which lead the row, so it is in view without a swipe; with another filter on Clear all stays in the applied row, so it shows once. The phone map draws no applied row, so its quick row carries Clear all whenever a filter is on, right after Filters (two checked chips already fill a 390 px row). From 1024 px the column's head no longer says the basis under Sort (the settings line above and every row say it), and the column and the quick row come before the map in the DOM, so Tab reaches the list before the pins. With a filter on, the Filters count narrows the search field again, so the hint has a third, one-word step (`band.searchPhTiny`, "Chercher") when the short one would be cut (fr at 769). Fix round G (judgement-7): a phone measures the hint too (with a filter on, Back and Share sit in its field, and "Busca un lugar" was cut at 360), stepping long, short, one word, and no hint at all where even the word would be cut (its spoken name and the search button still say what it is). The applied row's Filters count stands 8 px from its word. On the map from 769 px Clear all stands on the chips' paper with 8 px inline padding, the row's 8 px gaps on both sides (on the phone band it stays bare words). A list row under the applied chips does not repeat a chip's words: no "Good in July" under the "Good in July" chip, and with a guided facet on the why line keeps only the distances (`whyFacts` `placeOnly`, `rowReason` in `placeOverview.js`, `rowOverviewOf` in `useExploreRows.js`); the month of the traveller's dates has no chip and stays, as do a month's own sentence and the best months; the picked card keeps its reason. From 769 to 1023 px, where a card's name sat under the style disc, the Explore rails and list end on an 80 px foot bar that holds the disc: a hairline 8 px above it, the top band's ground under it, and the site footer ends on the hairline, so the page ends once (round H, judgement-8; the 96 px band from 769 px of round G read as dead space at 1023x768 and 1440x900). From 1024 px the disc floats again, the dock rule in `89-dock.css`: at rest and at the end of the scroll no name, figure or control sits under it, only a photo's corner; mid scroll the rails' words pass under it, the cost of a disc that never moves. On a phone the applied chips take their own line under Filters and Clear all whenever they do not all fit between them (`AppliedRow.jsx` `stacked`), so no chip is half faded beside Clear all, and the phone map's Clear all stands 8 px from Filters and the next chip. The map keeps the disc in its own corner. Fix round I (judgement-9): the phone map's two chip rows (the settings beside the pinned style, and Filters with the quick chips) are scrollers, which clip at their box, so their chips' shadows stopped on a hard edge that read as a pale box over the map; each row now reaches 8 px above and 32 px below its chips (24 px under the style chip for row 2, faded in there) and gives that room back as negative margin, so the band keeps its height and the end fade still fades the chips. Row 3 stands over row 2's shadow room and only its controls take presses, so a drag just below the band still moves the map. The phone map's Clear all stays bare words: the paper it has from 769 px costs 16 px, and a chip turned on at the row's end then left the view at 360 px in nl, fr and es. From 769 to 799 px the tabs and List | Map sit 12 px apart, so all six tabs fit whole in every language at 769 (es and it were 2 and 19 px over); where a row is still over it really scrolls sideways (overflow-x auto, no scrollbar, overscroll contained; before, an older phone rule kept it overflow hidden, so the fade hid a tab nobody could slide to). In every chip and button with an icon beside its word (the kit Button, the band's chips, Filters, Ask and Settings, the quick chips with Clear all, the applied chips, the List/Map switch, Together, the category tabs from 769 px and the header nav from 1280 px, where their icon stands beside the word) the icon sits level with the word's capitals (owner 2026-11-21): the word's box is trimmed to its cap height (`text-box: trim-both cap alphabetic`) and padded back to one line height (`03-button.css`), so the flex row centres the icon on the capitals instead of on the font's ascent and descent box, which put every icon 1.5 to 2.3 px low; no chip changes height, and a browser without `text-box` keeps the old centring. The applied row's Clear all has no icon but takes the same trim, so its words sit on the chips' baseline. `verify_map --g-only` and `verify_band` measure it (`scripts/lib/iconAlign.mjs`, 1 px or less; an item whose icon stands above its word is skipped), and `verify_map --g-only` checks the applied row's baselines (0.5 px or less). Checks: `verify_map.mjs --e-only` (with six languages at 769, 820, 900 and 1023 px, map and list; round F in the same pass) and `verify_map.mjs --g-only` (round G: the hint and the Filters count in six languages at 360 and 390 on Explore and the map, at rest and with filters on; Clear all on the map at 769, 820 and 1440 with its contrast; the 1440 list with a month on; the disc in six languages at 769, 820, 900 and 1023 (the foot bar) and 1024, 1180 and 1440 (floating) on the rails and the list; the phone's applied chips whole and the phone map's Clear all gaps in six languages at 360 and 390).
9. Round 2 band and filters: on the phone map row 2 is the style chip pinned at its left (`SummaryChips` `pinStyle`) and the settings; row 3 is Filters and the quick chips (`filters/QuickChips.jsx`, model `QUICK` in `filterModel.js`: Score 8+, Up to 100 in the basis, 20 °C+ in the When month, By the water, Hiking base, Hidden gems, Match 70%+ with a taste, Saved; an active one moves to the front and the row swipes back to its start, so it and Filters are in view). On a tablet or desktop the quick chips sit on the map's top edge. New filters `xf.minScore` (URL `xq`) and `xf.minMatch` (`xy`, percent). The Filters sheet counts every option live (`countFor` over the priced rows, a deferred pass), greys a 0, adds Score (Any, 7+, 8+, Top rated) and Your style (Match 70%+), Saved joins Good to know; the sections follow the spec: Score, A day, Day high, Water, Walking, Your style, Kind of place, Good to know, then Sort last (on a list only; the list's head has Sort too); on a desktop it opens as a centred 720 px panel in two columns. New sorts: Price high to low (`costDesc`), Distance from the From place (`distance`, offered with a From place), Hidden gems first (`gemsFirst`), A to Z after a rule (`sortExtra`). Fix round D (judgement-4): the quick row is one line at every width that scrolls sideways, a soft fade on a side with more (`QuickChips` reads the edges); a quick chip is one filter: By the water (sea and lake) and 20 °C+ (three bands) each make one applied chip (`p:water`, `t:warm`) and count once in Filters. The pinned style chip is one line like its neighbours: with no style it says "Create a style" (`settingsSum.styleNoneShort`), a long style name fades at its end (`is-cut`), the whole name in its title and accessible name. The Filters sheet no longer repeats "pick a month" beside the Pick a month button, and its notes take the group's full width (the flight row's `.flt-note` grid area no longer leaks in). Fix round E (judgement-5): the options' live counts are formatted in the app's language (`Count` in `FilterSheet.jsx`), not the browser's: an English page on a Dutch browser read "Any 3.855" (`verify_filters.mjs` boots en with an nl-NL browser and expects "3,855"). On the phone map the settings row ends like the quick row under it, a fade only on a side with more, never a hard cut (`SummaryChips` reads its edges again when the row remounts pinned or its chips change). Fix round F (judgement-6): from 769 to 1023 px the band's settings line says the short words (`SummaryChips` `short`: "Create a style" with no style, the basis as `settingsSum.pricesShort.*`, "A day, each", "Al giorno, a testa"; the whole words in the title and the spoken name), and where the line still does not fit it slides with a 32 px fade on a side that has more, so no item ends mid-word.
10. The match mark (`browse/explore/MatchMark.jsx`) replaces the "86% match: ..." sentence on map rows, cards, list rows and rail cards (on a rail card at the foot's end, level with the figure, adding no height; `verify_rail_cards.mjs` checks it styled in six languages); a press opens `WhyPopover` (a bottom sheet on a phone; from 769 px `WhyFloat`, a 360 px non-modal popover under the mark or above it near the window's foot, kept 16 px inside the window, with no backdrop: an outside tap, Escape (focus back on the mark), a scroll that moves the mark, a wheel outside or a resize close it; focus goes to its Close and a Tab past either end returns to the mark; `verify_map.mjs --why-only`): the style, the figure, one stacked bar and a row per interest with its points (`lib/match.js` `matchPoints`: w p / sum(w) x 100 rounded by largest remainder, adding up to the figure; a conflict takes the rest, hatched saffron), the two with the most points tagged Strongest and Strong. Checks: `verify_map.mjs` round 2 pass (`--round2-only`), unit tests `tests/mapViewRound2.test.mjs`. Fix round D (judgement-4): the rows follow the points all the way down, and each conflict has its own figure (`matchPoints().conflicts`, each factor's part of what the ones before it left, rounded so they add up to the conflict).

### Explore top: search, Settings and the style door

**What it does (G12, D10, 2026-11-18; round 2 2026-11-19).** The top of Explore is one band in the top bar that never scrolls away. Round 2 (decision `.work/2026-11-19-explore-top-2/decision.md`): one search field with the house radius 8 ("Search a place, region or country"; phone "Search a place"), on a desktop a Filters control with its count inside it, and the umber search button at its right end (Enter does the same, `enterkeyhint="search"`, no magnifier on the left); Ask Viantra stands beside the field (desktop "Ask Viantra", 48 px; phone "Ask", 44 px), then Settings (desktop, Places). Under it the settings in one line (desktop) or a sideways strip (phone), then the six tabs; the rows stand one gap apart (16 px ink to ink, owner O1). Each settings item opens Settings at its step; the heart item opens the Style Studio. The phone shortcut row under the tabs, the desktop quick row and the floating Map pill are gone.

**How it works.**
1. The band (`browse/band/ExploreBand.jsx`, `80-band.css`): row 1 the field and Settings (fader glyph), row 2 the summary (`SummaryChips.jsx`, texts from `lib/settings/summary.js` `settingsSummary`, full words, never cut). On a phone, scrolling the list down folds the header, the field and the tabs away (`useQuickReturn`) and pins the chip strip; a small scroll up brings them back. On a phone the strip is a quiet context strip (icon and word on the ground, 32 px drawn in a 44 px target, only the heart on its mist pill), so it reads apart from the rails' outlined doors under the tabs; the band ends on one hairline under the tabs. Pinned, the strip is a solid stone bar with that hairline and a lift that falls below only, the top bar's ground filling the safe area above it. On a phone each tab takes its word's width and shares the rest, so "Wanderwege" keeps its gap at 360. On a desktop the band's height is the same on every tab (the summary line keeps its room). On a phone the five layer tabs have no chip row, because their lists read nothing from Start, When or the way, so the band is about 44 px shorter there; a tab change is a page change, and the band takes its new height at once with no fold animation (`is-instant`). The cards keep their way slot: a way with no figure shows a dashed "Not yet" wagon named "Train price not known yet" (`HouseParts.jsx`). The old Trip dock is mounted nowhere on Explore. While Settings is open the list keeps its order (`useFrozenOrder`) and reorders on close.
2. Settings (`browse/settings/`, `81-settings.css`): title "Your settings", five rows, one question a step: Start (use my location, search a town, or every country A to Z with yours on top), When (Dates with a range grid, A month with month cards, Any time, Cheapest; nights for all but Dates; switching keeps each mode's value), Getting there (Best way, Plane, Train, Bus, Car), Style (opens the Style Studio), Prices shown (A day or The whole trip; Each person or The group, the group greyed for one traveller) with a live example on a real place. Phone: a modal sheet at 88 % height; tablet: a dialog; desktop (1100 px up): a panel docked at the right while `html.has-settings-dock` pads the band and the list by `--settings-dock-w`, so the list stays visible beside it. Doors: `openSettings({ step })` in `settingsSheetStore.js`.
3. The model (`lib/settings/`): `readSettings` over the App choices (`date_mode`, `when_month`, `trip_nights`, `price_span`, `origin_kind`, `origin_country`, `here_town`, in the URL as `wm`, `wy`, `wn`, `ps`, `sk`, `sc`, `sh`); one setter per field (`makeSettingsSetters`). A country start prices flights from that country's airports with checked fares and ground ways from the capital's town. A way that is not the style's own holds the style (the heart chip's dot) until it is set back. The start town is named in the UI language (Brussel, Bruxelles, Brüssel) through the gazetteer, so the chip, the summary and the Start row agree. The place page prices its flight from the same source as the card and names the When mode.
4. Price basis: `grandTotal` is the one source of the four cells: a day each person = bed + food; the group = x seats; the whole trip = day x nights + way there. The way follows one chain (2026-11-20, Explore clean): the dated fare, the route's typical fare, then, when the chosen way has no fare at all, the best train, bus or car estimate that reaches the place (`groundEstimate` in `lib/settings/ways.js`, flagged `estimated`). Only when nothing reaches it (islands, rides over 20 hours) is the trip the stay alone: no sign on the card (the "+" went, owner rule), the receipt's way line says "Way there not priced yet", the price sort on a whole trip (`priceSortValue`, wired in `useExploreRows.js`) puts it after every complete figure, and it never takes the map's best-value dot. Counts per home airport: `.work/2026-11-20-map-view-2/progress-B.md`. Month cards show "from" the cheapest checked return flight a person of the trip length leaving that month, from the traveller's start to any place (`monthFrom`); typical fares are left out (they do not move by month), so a month with no checked pair shows no figure. Dates keep their nights; Any time looks around a trip-length pair. The Prices shown example adds the way there its card has (`placeRow`).
5. Checked and typical fares: Dates and A month use a checked pair near those days or in that month, Cheapest the cheapest checked pair of the trip length, Any time the typical fare (median of at least 3 fresh fares each way). The flights screen shows a typical figure as the headline and says so behind its info button ("Typical price on this route from Google Flights, not for your dates. It may change."), never as a visible line, and says "No flight checked yet" when nothing is known; the cards stay clean.
6. Search (`browse/search/SearchPanel.jsx`, `lib/search/`): focused, the field drops one panel: Browse (the shortcuts Top rated, Hiking bases, Old towns, By the sea, Islands, Lakes, Hidden gems; each applies in place as a chip with the same words, `labelForApplied`), recent searches, places as you type (a second line with the place's country, region and country, or "Country"; never a count, never "in Viantra", never "not covered", owner O4, O5) and a typed question's "Ask Viantra about ..." as the last row (it never opens on its own). On a desktop the panel drops from the field as wide as it; on a phone it covers the screen under row 1 and Filters and Ask Viantra stand in their own group under a rule (O3). It finds any country, region, city or village from the GeoNames gazetteer (pipeline task `gazetteer`, 20 prefix shards under `public/search/places/`, names in six languages); a Viantra place opens, a place not in Viantra gives "Near {place}", a region or country its places. Feature words (beach, lake, hiking, ski, old town, islands) become removable tokens, except inside a name. In a searched list a back arrow sits inside the field's left end and the query stays in the field. The field is a combobox: `aria-controls` names the panel's listbox `${id}-list`.
7. Removed: the teal why chips on every card (the place page keeps "Why this place"), Priced for, Strong match, the old filter pane and its quick popovers (round 2 removed their CSS), the phone search dock, "All filters" on the other tabs, the phone shortcut row, the desktop quick row, the floating Map pill, `discClear.js` and the search dock's tools (`setDockTools`).
8. The corners: the heart (`components/dock/StyleDock.jsx`) bottom left and, on a phone, Map (`components/dock/MapCorner.jsx`) bottom right sit in two fixed 48 px slots 12 px above the bottom nav (desktop: the heart alone, 24 px from the corner; in the map view on a tablet or desktop it moves into the map's bottom-left corner, 16 px in, through `useMapCorner` in `ExploreMap.jsx`, which writes `--map-corner-left` and `--map-corner-bottom` with `html.has-map-corner`, and the map keeps its pins clear of it; owner 2026-11-20). Nothing lifts, tucks or measures them; the slots follow the nav's height with a transition, and every scroller ends with `--corner-room` padding and `scroll-padding-bottom`, so the last row and a focused control clear them (`89-dock.css`). `scripts/verify_band.mjs` checks one place through slow and fast scrolling and a tab change, and nothing covered at the end of every list, at 360x640, 390x844, 820x1180, 1280x800 and 1440x900.
9. The trip library: `?tab=explore&cat=trips` (the footer's Trip styles; the old `?tab=places&dc=trips` opens it too, `?tab=map&dc=trips` is Places). The band is its one search field: Enter narrows the styles list to the styles that hold a matching trip (title, country, line), and inside a style it narrows that style's trips and stays in the style (`JourneysSection.jsx`, `DestinationsTab.jsx`). Plan's Viantra's own trips (`planner/flow/CartaTrips.jsx`) has no band and no text search.
10. Ask Viantra: the button beside the field opens Ask as a side panel on a desktop (420 px, the list makes room from 1024 px) and as a sheet over Explore on a phone (scrim, sheet curve, animated exit); it says it opens a panel (`aria-haspopup`, `aria-expanded`) and stays lit while open (`browse/ask/askChatStore.js`).
11. Filters (`browse/filters/`, `83-filters.css`): a sheet on a phone, a panel under the field on a desktop, in the Settings sheet's look. Groups: Sort and Saved at the top (Sort on a list only, decided when the sheet opens so no row arrives under the finger), Day high in {month} (15 to 20, 20 to 25, 25 to 30, over 30 °C from `taste.tmax_by_month`), Water, Walking, Kind of place, A day (up to EUR 50, 75, 100, 150, fixed steps), Good to know (Hidden gems, UNESCO, Quiet). Every change applies at once; the foot says "Show n places". Sort offers For you first once the active style gives a taste (its explore half, `choices.taste`; `sortOptionsFor` in `filterModel.js`), then Best match, Price, Rating, A to Z: Best match does not read the taste while `config/rating.json` `match.for_you_default` is off. URL keys `xt` (day-high bands) and `xk` (picks). `useFilters()` (`filtersStore.js`) is the line the band reads.
12. The applied row (`filters/AppliedRow.jsx`): one row under the band with the chips (a 44 px remove each) and Clear all; on a phone a first chip wider than the room between Filters and Clear all ("Am besten bewertet" at 360) puts the chips on a line of their own under them (`is-stacked`), so no chip is cut (`scripts/verify_active_chips.mjs`, six languages at 360 and 390, with the map quick row); on a desktop Sort, Saved and Share at its right end (on the map none, and no row at all with no filter on: see Explore map view item 8).
13. Rail arrows (`components/ui/Rail.jsx`, `05-house.css`): two 44 px round arrows centred on the photos' middle over the first and last visible photo's outer edges, shown on mouse hover and keyboard focus only, dimmed with `aria-disabled` at the ends. Desktop tab row: tabs take their word's width with the underline as wide, and the List | Map switch closes the row at the right (`ExploreCategories` `view`, `onView`).
14. The bottom nav keeps its words while scrolling (owner O2; `useCompactNav` is gone).
15. The Map corner is a pill with the map glyph and the word Map (`nav.map`), so it says what it opens (K1, reel tabs v2).
15. Smooth switching (owner 2026-11-19): `scripts/verify_smooth.mjs` sums every layout shift of a tab change, opening and closing search, Filters, Settings and Ask, and applying a filter, at 390 and 1440 (target under 0.05 each). What keeps it there: a layer tab holds a screen of skeleton rails until its rails land (`openingPending`, `.dtab-hold`), so its list, sources line and footer wait below the fold; `.dtab-panel` is a flow root; the band writes `--filter-h` before paint on a tab change (App's ResizeObserver landed a frame late); the desktop settings line keeps the same height on every tab; the overview holds a screen while its rails arrive; under the Settings dock and Ask the rail cards keep their undocked width (the strip shows fewer) and the arrows follow with their own `top`, never an inherited property (that restyled every card). On a phone the tab row still moves up by the strip's height on a layer tab, which has no strip (0.008).
16. Speed (`scripts/perf_explore.mjs`, Lane 1 of the run): stays publish once per idle period in a transition, trip fares only on the Destinations tab, re-prices in slices off the render and swapped in whole, memoised cards and rails, rails past the third mount their cards near the view, `content-visibility: auto` on off-screen rails, rail photos sized 300 px on a desktop. Round 6: a strip draws only the cards near its visible width plus two (empty spacers keep its scroll width; scrolling draws more, focus draws all), rails coming near mount one per frame, the late full-catalogue swap reaches the rails one per task (the visible ones first; the same prices, so no mixed figures), off-screen rails hold their exact height (`--xrail-h`), the Explore column and strips are promoted scrollers, the rail month falls back to the month of Viantra's default dates (not today's), opening Settings redraws no rail, and the footer waits until the rails are complete. Numbers in the run's `progress-1.md` and `progress-6.md`.

**Data behind it.** The catalogue and flight files Explore already loads; the gazetteer shards (gitignored, shipped under the `search` R2 entry; run `python run_pipeline.py --only gazetteer --ship none --allow-backfill` before a ship).

**Where it lives.** `continent-app/src/browse/band/`, `continent-app/src/browse/settings/`, `continent-app/src/browse/search/`, `continent-app/src/lib/settings/`, `continent-app/src/lib/search/`, `pipeline/gazetteer_layer.py`. Tests: `tests/band.test.mjs`, `tests/settingsSheet.test.mjs`, `tests/settingsEngine.test.mjs`, `tests/search.test.mjs`, `tests/searchField.test.mjs`, `tests/priceSheet.test.mjs`. Runs `.work/2026-11-18-search-settings/`, `.work/2026-11-19-explore-top-2/` (round 2: `browse/filters/`, `components/dock/MapCorner.jsx`, `tests/exploreFilters.test.mjs`, `tests/searchPanel2.test.mjs`, `scripts/verify_smooth.mjs`, `verify_filters.mjs`, `verify_rail_arrows.mjs`).

**Limits.**
- With the linker flag on (`?link=1`) Explore reads `linkSearchHits`, which does not read search picks.
- The other tabs have no "All filters" or filter sheet until their own filter run (ROADMAP G12); their quick chips stay.
- Lakes and other water bodies are not in the gazetteer yet, so "Comer See" finds nothing (ROADMAP G12).
- The price sheet's Change flight opens Settings at Start, Change trip at the overview (the Trip dock is gone).

### Trip dock (retired)

**What it did.** A pill under the category tabs held the trip (style, from, when, how prices read). G12 (Explore top, 2026-11-18) moved all of it into Settings and the band's chips (see "Explore top: search, Settings and the style door"), and fixes round 1 deleted `components/dock/TripDock.jsx` and its CSS. The `Dock` component and its store stay for the corner style disc. The header's `SettingsLine` still does not render on Explore and Destinations.

### Month and "any time" selection

**What it does.** The traveller can say when they travel: exact dates, a month, or any time. Explore also has its own month filter. Every screen that speaks of "the month" (crowds, quiet flag, rails, month score, bed prices) reads the same answer.

**How it works.**
1. `resolveWhen` in `lib/when.js` returns one of three kinds: `exact` (start month, plus the end month if the trip spans two), `month`, or `any` (no month, yearly pattern).
2. The Explore month filter (`xm`, 1 to 12) wins over everything else.
3. `dateFlex: 'any'` gives `any`. Viantra's own default dates are not treated as the traveller's choice: without `ownDates` they also read as `any`.
4. The destination page reads `xm` from the address, so it follows the filter the traveller came from.
5. With a month set, card bed prices use that month's measured price curve, and the flight is the month's cheapest; with any time, the year's cheapest.

**Data behind it.** Climate best months (`climate.best`) and crowd tiers per month on each record (`climate`, `crowding` pipeline tasks); stay price curves from the stays scrape (`python run_pipeline.py stays`).

**Where it lives.** continent-app/src/lib/when.js, continent-app/src/components/SettingsLine.jsx, continent-app/src/browse/ExploreTab.jsx, continent-app/src/lib/crowdMonth.js.

**Limits.** With default dates the place price card prices the year's cheapest flight (January) while the dates pill shows other dates (T1019-a, decided 2026-11-12 by the owner: keep the year's cheapest and change the pill to say so; the build is open in ROADMAP G3).

### From town

**What it does.** The traveller says where the trip starts as a town, not an airport. Viantra then prices a plane, train, coach and car from there.

**How it works.**
1. The picker shows countries first; a country opens its towns. Typing filters countries and towns, plus one row that looks the words up anywhere in Europe on OpenStreetMap (Nominatim), only on that press. "Use my location" uses the device position.
2. Every pick gives `{ name, lat, lon, country, iso2 }`. Road and rail ways start from that point.
3. The flight starts from the nearest priced airport (`nearestOrigin` in `lib/origins.js`, straight-line distance to every origin in `meta.origins`).
4. A country picked without a town stands for its town with airports nearest the capital; without a known capital, the town nearest the median of its towns.
5. If no town is set, the start is the town of the home airport (`homePoint`).

**Data behind it.** `meta.origins` in the boot index (the airports with sweep fares); Nominatim for free text.

**Where it lives.** continent-app/src/components/FromPicker.jsx, continent-app/src/lib/origins.js, continent-app/src/lib/travelWay.js.

**Limits.** The rail start in some planner views is the departure airport city, not the home town (register T102-c).

### Destinations search

**What it does.** Two search fields find places. In Explore, typing a name narrows the list, finding accented names, local names, villages inside an area and whole regions. In the outdoor lists (trips, trails, beaches, lakes, mountains, cycling), the field suggests towns, and pressing Enter on anything else (a village, a postcode, a street) finds that spot and lists what is closest to it.

**How it works.**
1. Explore search: plain match on city or country name (accent and case blind), plus the fold-and-alias index (`querySearchIndex` in `lib/searchIndex.js`). The index is used for queries of 3 characters or more. Passes in order: exact key, prefix, substring, then edit distance 1 for queries of 5 or more characters. A region term (Tuscany, Provence, Cyclades) returns a bounding box that filters the list. A member name (Positano) finds its parent (Amalfi Coast) and opens it with the member named (`?dm=`). With no hit, the 3 nearest keys are offered as suggestions.
2. Fold: NFKD plus a table for letters NFKD leaves alone (l with stroke, o with slash, ae, oe, eszett, eth, thorn), hyphens and apostrophes to spaces.
3. Outdoor list suggestions (`rankPlaces` in `lib/placeSearch.js`, 6 suggestions): rank 0 whole name equals the term, 1 name starts with it, 2 a word inside starts with it, 3 the term sits inside a word; then shorter name first, then alphabet.
4. Near mode: Enter geocodes through Nominatim (at least 3 characters). The list then shows the closest items to that point, up to 80 (`NEAR_MAX_ROWS`), with the distance on each card. The crosshair asks the browser for the device location instead.
5. The last category, country and near place are remembered in this browser (try/catch, a link always wins).
6. Behind the place linking flag (T1153, off by default; see "Place linking"), the Explore box asks the linker instead of `querySearchIndex` for anything that is not a region word, in the same result shape.

**Data behind it.** `public/search_index.json`, built by hand with `python pipeline/search_index_layer.py` (not a scheduled task; file dated 2026-10-29). It holds folded names, parenthetical names, a curated endonym and exonym table (checked against the catalogue at build time), member names and region boxes. Nominatim (OpenStreetMap) for free text.

**Where it lives.** continent-app/src/lib/searchIndex.js, continent-app/src/lib/placeSearch.js, continent-app/src/lib/geocode.js, continent-app/src/browse/DestinationsTab.jsx, continent-app/src/hooks/useExploreCatalog.js. Pipeline: pipeline/search_index_layer.py.

**Limits.**
- `rankPlaces` matches only the one catalogue name per town, so "Gent" does not find Ghent in the outdoor list suggestions (code comment in `placeSearch.js`); the Explore index has an alias table for this.
- The trips list in the Destinations tab is no longer reachable but its code remains (register T1030-a).

### Place page

**What it does.** Opening a place shows one long page: photographs, the name, country and Score, a short intro, key facts, then sections for Overview, What to see, Around, When to go, Where to stay, Getting there and Practical, with similar places at the foot. A price card shows what a day costs a person, what the trip comes to, and one button, "Plan a trip here". The page can be saved, shared and downloaded as a PDF.

**How it works.**
1. Source: the dossier contract `public/dossier/{id}.json` (`loadDossier`; `gem:bruges` is stored as `gem-bruges`, and DOS device names get a trailing underscore). The address is `#dest={id}`; an old `&tab=` scrolls to the matching section (`TAB_SECTION`).
2. Head: name, flag and country, the Score (tap opens the rating sheet), tags (hidden gem, class rank, "top of country" or "#n in country", UNESCO), the personal match line. The intro's first sentence leads; the intro shows in English only and is hidden in other languages.
3. Jump bar under the name: Overview, What to see, Around, When to go, Where to stay, Getting there (only when the place has no day price, since the price card then carries the ways there), Practical. A section without data is not drawn and its jump link goes with it.
4. Key facts row: best months, crowds, hours of sights (`visit_h`), getting around (or "no car needed"), the airport.
5. Overview: insider tips (rule codes), a steep-streets row, local dishes and drinks beside how dear eating out is (price feel against the Europe norm).
6. What to see: numbered sights with photo, kind and distance, the same numbers on a map from 700 px; "A day on foot" (top sights within 2.5 km, 3 to 7 stops, in walking order, at 4.5 km/h with a 1.3 detour factor); then things to do.
7. Around: one photo tile per kind with something in reach (walks, rides, peaks, lakes, beaches; `AROUND_KINDS`, up to 16 per kind in the app, `AROUND_CAP`), each opening that kind's own page; then day trips; inside an area, its villages.
8. When to go: the best months in one line with why; a twelve-month strip (comfort band, daytime high, crowd dots, festival marks); crowds against Europe (visitor nights per km2); hostel, hotel and entire-place prices by month from the scrape; festivals.
9. Where to stay: one row per stay type the scrape found here, with links to the sites that sell it, searched for the traveller's dates and party.
10. Practical: quick facts, airport, getting around, rhythm, links out, why it rates, the match, parking, packing, sources and photo credits.
11. Price card: the day figure is the same price engine row the Explore card and map pin show; the total is that day times the nights and the party (`lib/price/nights.js`), plus the way there. Dates and travellers edit the app's shared settings and the bed and table button opens the Style Studio at where you sleep and eat, so every card behind the page moves too. From 1024 px it is a sticky right column; below, it sits in the page and a foot bar carries the price, the dates and party, and the primary button.
12. Places like this (`d.similar`, up to 6 shown): same or adjacent class, score at most 1.5 below, category overlap (Jaccard 0.34 or more) or taste cosine 0.9 or more, at least 100 km away, at most 3 per country. Rank = 0.6 x Jaccard + 0.4 x cosine + 0.03 x score difference minus 0.08 per 1,000 km. Tagged "cheaper" when the plain day cost is at most 85 percent, "quieter" when the crowd tier is lower.
13. Opened folds are remembered for the session (`carta.destFolds.v2`).

**Data behind it.** `public/dossier/{id}.json` (3,869 files, dated 2026-10-31 on disk), built monthly by `python run_pipeline.py dossier` (harvest landmarks, city intros, event dates, research, then build, fill licences, build again, audit; previous dossiers are put back when the audit fails). Sources: Wikivoyage, Wikidata, Wikimedia Commons, OpenTripMap, OpenStreetMap (parking), the beach, lake, mountain, trail and cycling wires. POI items come from `public/poi/{id}.json`. Day prices come from the runtime price engine, not the dossier.

**Access, as mapped (ROADMAP D21, T1203).** A card in Practical, shown only when OpenStreetMap carries a `wheelchair` tag near the centre: the nearest station tagged `wheelchair` (within 2,500 m; yes, limited or no), accessible toilets (`amenity=toilets` with `wheelchair`, or any feature with `toilets:wheelchair`, within 1,500 m), and how many tagged museums, attractions and galleries within 1,500 m are mapped step-free (up to three named). Untagged is never reported, so absent means "not mapped", not "not accessible". Every line says "mapped as", and the card ends with the source and month (`_src`, `_asof`) and a line that it is not a guarantee. Built by `python run_pipeline.py access_facts` (quarterly): `pipeline/harvest_access.py` (`cache/access_osm.json`, constants `CENTRE_RADIUS_M`, `STATION_RADIUS_M`) then `export_destinfo.py` (`pick_access`) into the `access` row of `public/destinfo/{CC}.json`. App: `src/lib/accessFacts.js`, `access.*` strings.

**The intro body (T1095, D9).** `intro.body` is a Wikivoyage lead, cut at 700 characters (`trim_sentences`). For the top 300 places of FR, RS and IT (136, 28 and 136 by Viantra score, `select_targets`), `pipeline/dossier/harvest_place_intros.py` builds a longer one into `cache/dossier/place_intros.json`: the Wikivoyage lead, then Wikipedia lead sentences that are not near-duplicates (Jaccard 0.6) until the text passes 135 words, never above 230. Only whole source sentences are used; the one clean-up is dropping citation marks and pronunciation brackets, and `check_grounded` proves every sentence is a verbatim source sentence. Each record stores per source the title, URL, revision id, licence (CC BY-SA 4.0) and fetch date. Checks: 25 words or more, English (stop-word ratio), no disambiguation, stub, list or airport lead, article title matches the place, article coordinates within 30 km (no coordinates: the lead must name the place or country). A failing record is stored as `status: rejected` with its reasons and never merged. `build_dossier.compose_intro` takes an `ok` record when it is longer than the Wikivoyage body and sets `intro.grounding` to both sources. `meets_bar` is words >= 120, the prerender `PLACE_MIN_WORDS`; short sources are never padded, so a village with a 60 word Wikipedia lead stays under the bar. No model writes any of it. Run: `python pipeline/dossier/harvest_place_intros.py` (needs en.wikipedia.org and en.wikivoyage.org), then `python pipeline/dossier/build_dossier.py --all`; `--report` prints the stored counts.

**Where it lives.** continent-app/src/browse/DestinationPage.jsx, continent-app/src/browse/DestOverview.jsx, continent-app/src/browse/DestNearby.jsx, continent-app/src/browse/DestWhen.jsx, continent-app/src/browse/DestPractical.jsx, continent-app/src/browse/DestPriceCard.jsx, continent-app/src/browse/RatingSheet.jsx, continent-app/src/browse/KeyFacts.jsx, continent-app/src/browse/NearPage.jsx, continent-app/src/lib/dossier.js, continent-app/src/lib/destOverview.js. Pipeline: pipeline/dossier/build_dossier.py, pipeline/dossier/derive_place_page.py, pipeline/place_layer.py. Docs: archive/execution-2026-11-11:archive/docs-2026-11/ITEM_PAGE_DATA_CONTRACT.md. Latest reports: T1019, T1022, T1024 to T1039.

**Limits.**
- The intro exists in English only (register T1024-a).
- Intro length: only the top 300 places of FR, RS and IT get the longer grounded body; every other place keeps the 700 character Wikivoyage body (register T1095-c). The page credits the first grounding source only (register T1095-d).
- Two sources of visit hours disagree on some places, for example Rome; the owner ruled place.visit_h wins (T1024-d, 2026-11-12), the fix is open under ROADMAP D2.
- No highlight ships its `fact` line; things to do often have no photo of their own (registers T1032-a, T1032-b).
- About 22 percent of walk rows carry a photo, so most walk and ride tiles show a map (register T1033-a).
- A kind's page ("Walks near Geneva") has no address of its own (register T1035-a).
- Train, bus and car lines in the price card are estimates with nothing saying so (owner 2026-11-12: left as is, like every estimate, T1026-b).

### Place photos

**What it does.** The top of the place page shows its photographs: a swipe carousel on a phone and one large photo with four small ones from 700 px. Every photo carries its credit in the all-photos view.

**How it works.**
1. The gallery comes from the dossier (`d.gallery`), composed in the pipeline from the hero, highlight and nearby-feature photos (stage S2, at least 5 when available), each with title, author, source and licence.
2. A licence gate refuses photos that cannot be printed; `ok_print` marks the ones the PDF may use.
3. With no gallery, the catalogue hero image is used; with nothing, a typographic placeholder.

**Gallery pass (T1096, D9).** `pipeline/photos/place_gallery.py` finds places below `GALLERY_TARGET = 5` photos in GB, RO, FR and IT (emptiest first), asks Commons for photographs near each (one geosearch per place, radius by class from 2 km for a village to 8 km for an area, 1 s pace) and stores up to `STORE_MAX = 6` in `cache/dossier/place_gallery.json`. Only licensed photography: licence must pass `trails/photo_licence.reusable` (CC0, CC BY, CC BY-SA, public domain), a name must be present when the licence owes one (`credit.owes_credit`), the file must be a jpeg, png or webp of at least 500 px on the short edge and 800 on the long one, not a map, logo or sign, at most 2 per author. Author, licence, licence URL and file page are kept. `compose_gallery` appends these last, behind its own candidates and the same licence and not-a-photograph gates. `python pipeline/photos/place_gallery.py --report` prints coverage per country with no network.

**POI descriptions (T1096, D9).** `pipeline/poi_descriptions.py` gives each must_see and recommended POI of GB, RO, FR and IT the first one to three whole sentences (at most 340 characters) of its English Wikipedia lead, verbatim, with title, URL, revision, licence (CC BY-SA 4.0) and fetch date; nothing is written by a model and `check_grounded` proves it. Disambiguation pages, lists, boilerplate, non-English text, leads under 12 words and articles more than 30 km from the POI are rejected and never merged. `apply` writes `desc` and `desc_src` into `items_full` only over a missing or clearly shorter description that is not itself grounded. The page does not print `desc_src` yet (register T1096-d).
4. A caption that is the record's airport name ("Rome (Fiumicino)") names the town.

**Data behind it.** `public/dossier/{id}.json` gallery, built by `python run_pipeline.py dossier` (`fill_licences.py` reads Commons metadata). Hero images from the `images` and `image_audit` tasks.

**Where it lives.** continent-app/src/browse/PhotoGallery.jsx, continent-app/src/browse/DestinationPage.jsx (`GalleryStrip`), continent-app/src/components/HeroImage.jsx, continent-app/src/lib/heroImage.js. Pipeline: pipeline/dossier/build_dossier.py, pipeline/dossier/fill_licences.py. Docs: archive/execution-2026-11-11:archive/docs-2026-11/PHOTOS.md, archive/execution-2026-11-11:archive/docs-2026-11/IMAGE_BRIEF.md.

**Limits.** Four photo carousels style their own arrows (register T1024-c). Many surfaces still load Wikimedia images at fixed widths (register T052-f).

### Day trips

**What it does.** Each place page lists the best day trips from it: other places in reach, with travel time and mode, score, distance and how long each wants, and sometimes one multi-day route that passes through.

**How it works (pipeline, `compose_trips`).**
1. Candidates: catalogue places within 110 km (`TRIP_RADIUS_KM`), not closer than 3 km.
2. A candidate needs tier 1 or a score of 6.5 or more, unless Wikivoyage lists it as "go next".
3. Travel time from the trip model; the fastest mode is used; over 210 minutes is dropped; no travel time means no trip.
4. Rank = score x 0.5^(minutes / 70), x 1.6 for a "go next" place.
5. Reasons: editorial route, higher rated (more than 0.4 above this place), coast hop (both coastal), else "worth the ride".
6. If at least 7 candidates score 7.0 or more, weaker ones are dropped. At most 3 per main category, 7 places in total (`TRIP_CAP = 8` minus one).
7. Plus the best composed multi-day trip whose centre is within 30 km.

**Data behind it.** Dossier `trips` block, `python run_pipeline.py dossier`; travel times from `pipeline/trips/trip_model.py`; ready-made trips from `python run_pipeline.py trips`.

**Where it lives.** continent-app/src/browse/DestNearby.jsx (`DayTrips`), continent-app/src/lib/nearby.js. Pipeline: pipeline/dossier/build_dossier.py.

**Limits.** The mode is the fastest way, not whether a car is needed, so there is no "no car needed" filter (register T1036-a). The PDF and the page use different titles (register T1036-c).

### Nearby outdoors (Around)

**What it does.** For each place the page shows walks, rides, peaks, lakes and beaches in reach, each kind as one tile that opens a list.

**How it works (pipeline).**
1. `compose_around`: items from the trails, cycling, mountains, lakes and beaches wires within 20 km (`AROUND_KM`), up to 24 per layer (`AROUND_CAP`), scored items first.
2. `join_nearby`: radius depends on the place's class (`NEARBY_RULES`): beaches 15 km for a village or town, 25 for a city, 35 for a metro or area, up to 6; lakes 20/30/40, up to 4; mountains 25/40/60, up to 5. A feature closer than 0.8 km counts as a highlight, not a neighbour.
3. Waymarked routes come from `data/derived/routes_attach.json`, measured to the line, not the box centre.
4. The app merges the three readings per kind; the first reading wins and later ones only fill missing fields.

**Data behind it.** Dossier `around`, `nearby` and `routes` blocks, `python run_pipeline.py dossier`, after `beaches`, `lakes`, `mountains`, `trails_*`, `cycling_*` and `routes_attach`.

**Where it lives.** continent-app/src/browse/DestNearby.jsx (`DestAround`), continent-app/src/lib/destOverview.js, continent-app/src/browse/NearPage.jsx. Pipeline: pipeline/dossier/build_dossier.py.

**Limits.** The reach is fixed by the pipeline, which limits the distance steps the app can offer (register T1033-b).

### Place PDF

**What it does.** A traveller with a pass can download a place guide as a PDF from the page bar. It follows the page: cover, at a glance, what to see, around, when and stay, practical, with every photo credit and source.

**How it works.**
1. Gated: `paywall.require('export')`, a hard gate. Every PDF needs a pass. If the entitlement read fails or is still loading, the gate opens (fails open).
2. Renders from the same dossier as the page, with the shared PDF kit (`pdfKit.js`, jsPDF, Figtree font).
3. Cover: the first gallery photo with `ok_print === true` and its credit, the name, country, Score with words and rank, UNESCO, the day price a person, up to four facts, and a QR code back to the live page.
4. The rest is text and vector drawings that print in black and white: a plain map with numbered pins (no tiles), the month table with best months shaded.
5. Three-month rule: climate normals yes, forecast no; day cost at the traveller's Lifestyle yes, live fares no. The footer carries the date prices were estimated.
6. A section without data is left out.

**Data behind it.** `public/dossier/{id}.json` plus the runtime day price; built by `python run_pipeline.py dossier`.

**Where it lives.** continent-app/src/lib/destinationPdf.js, continent-app/src/lib/pdfKit.js, continent-app/src/browse/DestinationPage.jsx (`exportPdf`), continent-app/src/hooks/usePaywall.jsx.

**Limits.** The rendered PDF was not checked with a pass in at least one task (register T286-e). The day figure in the PDF header has no provenance level (register T098-c).

### Region page

**What it does.** A region page covers one coastal stretch, mountain range or NUTS2 region. It shows photos, what kind of region it is, the day price of the nearest priced town, the best months and "Plan a trip here", then rails of beaches, trails, lakes, mountains and rides, the towns there, the weeks through it, unscored items and neighbouring regions.

**How it works.**
1. Reads `public/region/{ID}.json` as exported. The address is `#region=...`.
2. Rails per layer in order: beach, trail, lake, mountain, cycling, up to 12 items each (`RAIL_MAX`). Editorial picks are pinned first; rated rows ranked by their score; listed rows carry a "Not scored yet" chip.
3. Region centre: the mean of the items that carry coordinates (beaches, lakes, mountains; trails and cycle routes carry none).
4. Towns here: catalogue towns of the same country within 25 km of any item (`TOWN_KM`), best rated first, up to 12. No item with coordinates means no towns.
5. Day price: the nearest priced town within 40 km of the centre (`PRICE_KM`), same country first, then any. None in reach means no price shown.
6. Best months: only when at least half the towns have climate data, then the months at least half of them name as best.
7. Weeks through it: journeys within 60 km (`WEEKS_KM`).
8. A card opens the layer's own page, the same page as everywhere else.

**Data behind it.** `public/region/` (4,849 files, dated 2026-10-29), from `python run_pipeline.py regions` (quarterly: `build_regions.py --skip-fetch`, `coverage.py`, `export_regions.py --all`). Sources: NUTS, ITL, geoBoundaries, coastal stretches, GMBA mountain ranges, basins, biogeographic regions. Towns, climate and prices come from the catalogue in the app.

**Where it lives.** continent-app/src/browse/RegionPage.jsx, continent-app/src/lib/regions.js. Pipeline: pipeline/regions/. Docs: docs/REGIONS.md, archive/execution-2026-11-11:archive/docs-2026-11/COVERAGE.md. Latest reports: T450, T456.

**Limits.** No coverage footer on the region page, since its ids do not match the NUTS3 keys in `coverage.json` (register T160-e). `coverage.json` lacks its contract block until `coverage.py` runs again (registers T160-a, T211-c).

### Country page

**What it does.** A country page shows the photos it is known for, one line of what it is known for, a typical day price a person, the best months, how people get around, and "Plan a trip in {country}". Then three rails (its best, its weeks, its cities), doors to its outdoor layers, coasts and ranges, and every place on Places.

**How it works.**
1. Address `#country={ISO2}`, shown over any view.
2. Typical day: the median `dayEur` of the country's places. It is marked as an estimate when half or more of those figures are national stand-ins.
3. Best months: each place votes for its best months; months with at least 60 percent of the top vote count are shown.
4. Getting around: share of places with `car_needed`: over 0.6 says most need a car, over 0.3 some, else few.
5. Its best: places with a `country_badge`, sorted by `country_rank`. Its cities: metro or city places not already in the best rail, up to 12. A place shows once on the page.
6. Check before you go (T1199, D19): see "Entry rules" below.
7. A section with no content is not drawn.

**Data behind it.** The catalogue rows Explore holds (ratings and `country_rank` from `python run_pipeline.py fame`), `public/country_insights.json`, journeys from `public/journeys/`, region index from `public/region/`.

**Where it lives.** continent-app/src/browse/CountryPage.jsx, continent-app/src/browse/CountryGallery.jsx. Pipeline: pipeline/regions/, pipeline/intake/. Docs: docs/REGIONS.md, archive/execution-2026-11-11:archive/docs-2026-11/COVERAGE.md.

**Limits.** Five places are not reachable by links from any country page (register T225-a). No share card image for country pages (register T212-c).

### Entry rules (Check before you go)

**What it does.** On the country page, one line per traveller group (EU, EEA or Swiss citizen; British citizen; US and other visa free; visa required) says what to carry and what to do before the trip, in short neutral words, with the official page it rests on and the date it was checked. Under them, the official travel advice for the country (GOV.UK, written for British travellers) with its own date. A line is a pointer to the official page, never a paraphrase of a legal rule.

**How it works.**
1. `pipeline/entry_rules.py` puts each catalogue country in one zone (`ZONES`): Schengen (29 members, all running the Entry/Exit System since 2026-04-10), EU outside Schengen (CY, IE: no EES), open border micro states (AD, MC, SM: entered through a Schengen neighbour), the UK, own rules (AL, BA, ME, MK, RS, XK, MD) and the Faroe Islands.
2. The zone fixes a list of codes per group (`CODES`: `id_or_passport`, `passport`, `ees`, `etias_tba`, `schengen_visa`, `uk_eta`, `uk_visa`, `cta_id`, `national_visa`, `own_country`, `check_official`) and the source (`SOURCES`, each with its licence). ETIAS has no start date, so it is only ever `etias_tba`.
3. Every line carries `checked`: `RULES_CHECKED`, the day a person last checked the table against the sources, or the day the pipeline last read the GOV.UK page when that is later (UK group only).
4. `--refresh` (the monthly `entry_rules` task) reads the GOV.UK Content API per country into `cache/entry_rules/govuk_fta.json`: the page's `public_updated_at` and whether it has an entry requirements part. A page that fails keeps its cached date; with no cache the advice shows the table date and no update date.
5. Each country block carries `_src` (`entry_rules`) and `_asof` (build date), as T1143 asks of every key block.
6. The app (`src/lib/entryRules.js`, `src/browse/CountryEntry.jsx`) joins the words of the codes (`entry.need.*`, six languages); a `check_official` line with no source reads "ask the country's embassy". No file or no block for the country: the section is not drawn.

**Data behind it.** `continent-app/public/entry_rules.json` (about 36 KB, app host), written by `python pipeline/entry_rules.py`; contract in `pipeline/entry_rules.py validate` and `continent-app/scripts/ci/contract.mjs validateEntryRules` (run by `check-contract.mjs` with four seeded breaks).

**Where it lives.** pipeline/entry_rules.py, continent-app/src/lib/entryRules.js, continent-app/src/browse/CountryEntry.jsx. Report: T1199.

**Limits.** The visa required line for the own rules zone and the Faroe Islands links no source yet (register T1199-c). The table was checked from official pages found by search; the first live check is an owner step (T1199-a).

### Shortlist (saving places)

**What it does.** A save control on cards and pages keeps a place, trip, journey, region, trail, beach, lake, mountain or cycle route. Saved places lead Explore as "Your shortlist", and a Saved toggle shows only them. Saves can be put into named lists with notes, and Viantra remembers the day price at the moment of saving.

**How it works.**
1. A save is a key `kind:id` (`FAV_KINDS = ['dest','trip','journey','region','trail','beach','lake','mountain','cycle']`). Trails, beaches, lakes, mountains and cycle routes use `kind:cc/id`, because their files are per country. A bare id in an old link reads as a destination.
2. Saves live in the URL (`fav=`, joined by dots; `favonly=1` for the Saved view), in local state (`continent.state.v1`), and sync to the account inside `user_settings` (`useAccountSync`).
3. On save, the destination's day price at that moment is stored (`noteSaved`); on unsave the record is kept 60 seconds for an Undo (`REVIVE_MS = 60_000`).
4. Lists (`carta.savedLists.v1`): up to 30 lists (`MAX_LISTS`), names up to 60 characters, notes up to 140 (`MAX_NOTE`). A key may sit in several lists; "All saved" is every favourite and is not stored.
5. Saving a place is free; the `save` paywall gate is used for saving trips in the planner, not for this control.

**Data behind it.** No pipeline data; browser storage, the URL and the Supabase `user_settings` row.

**Where it lives.** continent-app/src/lib/favorites.js, continent-app/src/lib/savedLists.js, continent-app/src/App.jsx (`toggleFav`), continent-app/src/hooks/useAccountSync.js, continent-app/src/hooks/useFavoriteItems.js, continent-app/src/browse/ExploreRails.jsx.

**Limits.** `saved_trips` and `user_settings` have no row-level security test fixture (register T082-b).

---

## Scores, ranking and seasons

This section explains every number Viantra puts on a place, a sight or a walk, and how lists are ordered by them. It also covers the month logic: climate, crowds, best months and sea temperature.

Every rating number lives in one file, `continent-app/config/rating.json` (version `v5.0-r3`). The pipeline reads it through `pipeline/rating_config.py` and the app imports the same file in `continent-app/src/lib/rating.js`, so the two cannot drift. All calibrations (class curves, percentile breakpoints, fallback fit) are measured once and frozen in `reports/rating_reference_v5.json`. A normal run refits nothing, so adding a place moves no other place's score. Changing a number is a model change: bump `version`, then run `apply_rating_layer.py --recalibrate --version <new>`.

---

### Place rating (Viantra rating v5)

**What it does.** Every place gets one score from 0 to 10 with one decimal, and a band word such as "Excellent". The score answers "is this worth the trip, for a place of this kind?". A village is compared with villages, not with Paris, so size and fame do not buy points. The same score and word appear on cards, the place page, the map pins, the PDF and the planner.

**How it works.**
1. Four parts, each on 0 to 10, are blended into a raw score Q (`weights_v5`):

   | Part | Weight | What it measures |
   | --- | --- | --- |
   | Appeal (A) | 0.60 | A judgement of the place as a whole: a hand score, else a rubric score (see "Appeal"). Read through the per-class appeal scale. |
   | Beauty (B) | 0.15 | What you see within 5 km (see "Beauty"). |
   | Depth (D) | 0.15 | How much there is to do within about 30 minutes (see "Depth"). |
   | Recognition (R) | 0.10 | Membership of juried registers such as UNESCO (see "Designations"). |

   `Q = 0.60 A + 0.15 B + 0.15 D + 0.10 R`.
2. A place with no hand and no rubric appeal uses a frozen least squares fit instead: `Q = c1 x recognition + c2 x beauty + c3 x depth + c4`, coefficients in the reference (`fallback`, needs at least `fallback.min_n` = 200 curated places to fit). Its output is then read off the class's frozen anchor curve (`appeal_scale.apply_anchor_curves`).
3. Golden pair guard: where `tests/golden_ratings.json` says a hand-scored place beats an estimated one, the estimated score is clamped to 0.1 below it.
4. Class curve (`class_curve`): Q runs lower than the appeal scale, so each class (metro, city, town, village, area) reads Q through its own frozen four-knot curve. Lowest Q maps to the class's lowest appeal, median Q to the median appeal, the Q at the top `top_share` = 2.5% to `top_score` = 9.0, and the highest Q to the class ceiling (`appeal_scale.class_ceiling`: metro 10.0, city 9.7, area 9.7, town 9.6, village 9.6). Above the last knot the top slope is extended, then capped at the ceiling. The curve is monotone, so it never reorders places.
5. The score is rounded to one decimal. A place with no hand or rubric appeal is capped at `estimated.cap` = 8.9, so an estimate can never read Exceptional.
6. Band from `bands.cutoffs` (best first, `bandForScore` in `rating.js`):

   | Band | Lower cutoff |
   | --- | --- |
   | Exceptional | 9.0 |
   | Excellent | 8.3 |
   | Very good | 7.6 |
   | Good | 6.9 |
   | Pleasant | 6.0 |
   | (no band) | under 6.0 |

7. Confidence (v5): `curated` (hand score), `rubric` (rubric score) or `estimated` (fallback). The app maps curated and rubric to "measured" and shows an estimate as "about 8.1" (`ratingWords`, key `rating.about`).
8. Gateways: in a multi-airport city only one row is rated. The other airport rows get `gateway_of` and lose their rating, so no list shows a city twice (`isGateway`, `gatewayCity`).
9. Validation gate (`apply_rating_layer.py validate`): the run refuses to write if a named place falls under its expected scaled appeal (`appeal_scale.EXPECTED`), a famous place falls under its `FAMOUS_FLOOR`, an airport town reaches its `AIRPORT_TOWN_CEILING`, a non-gateway row has no rating, or an estimated place scores 8.5 or more with very low fame and no corroborating register.
10. Legacy keys still on the wire: `tier` 3/2/1 with cutoffs 8.7/7.8/6.9 and labels "Worth the journey", "Worth a detour", "Worth a visit" (`tiers`). Old shared links with `mt=1..3` or `xv=1..3` map to Good, Very good and Excellent (`LEGACY_TIER_BAND`).
11. In the app: the Explore rating filter offers three "and up" steps, Good, Very good, Excellent (`FILTER_BANDS`). Map pins and star colours use three ink steps: Exceptional and Excellent darkest, Very good next, Good and Pleasant lightest (`inkStep`). The default Explore sort is by `rating.score`, falling back to `beauty.score` (`useExploreCatalog.js`).

**Data behind it.** `dest.rating` = `{score, tier, label, hidden_gem, confidence, inputs_present, fame, components, source, band, why}` in `app_data/app_data.json`, mirrored to `continent-app/public/app_data.json` and shipped by `continent-app/scripts/sync-data.mjs`. Inputs: `app_data/curated_appeal.json` (hand scores), the rubric scores file, `cache/dest_pageviews.json`, `cache/urban_fabric.json`, POI lists, the nature wires. Run by `python run_pipeline.py --only fame` (monthly: pageviews, designations, beauty, place class, rating) and again at the end of `poi_significance` (monthly).

**Where it lives.** App: `continent-app/src/lib/rating.js`, `continent-app/config/rating.json`, `continent-app/src/components/RatingBadge.jsx`. Pipeline: `pipeline/rating_layer.py`, `pipeline/apply_rating_layer.py`, `pipeline/appeal_scale.py`, `pipeline/rating_config.py`. Docs: `archive/execution-2026-11-11:archive/docs-2026-11/RATING_RUBRIC.md`.

**Limits.**
- `rating_layer.py`'s module docstring still describes rating v4 (weights 0.70/0.13/0.06/0.11). That is the rollback path (`formula: "v4"`), not what runs.
- `rating.month_scores` (a score per month) is read by `lib/match.js` and `lib/placeOverview.js` but no pipeline code writes it, so the base score is always used. Not found in code (register T504-d).
- POI lists are cut at 52 items for 1,674 places, which skews depth for large places (T761-c).
- Catalogue problems flagged by scorers (wrong classes, duplicate rows, airport rows standing for cities) are open (T755-a, T758-d, T760-b).

---

### Appeal: hand scores and the rubric

**What it does.** Appeal is the judgement part of the rating, 60% of the score. It says how strong a place is for its class, the way a guidebook editor would.

**How it works.**
1. Source order (`load_appeal`): a hand score in `app_data/curated_appeal.json` always wins; else a rubric score (`source: rubric`).
2. Rubric (`archive/execution-2026-11-11:archive/docs-2026-11/RATING_RUBRIC.md`): applied by Claude in Claude Code sessions, never through an API, one fact card at a time. Classes: metro (300,000 people or more), city (50,000 or more), town (8,000 or more), village (under 8,000), area (no centre, or nature-tagged under 1,200). Five criteria scored 0 to 10 for the record (setting, character, signature sights, atmosphere, uniqueness). The band test decides the band; anchors in `continent-app/config/rating_anchors.json` place the score inside it. Low-confidence cards stay at 7.5 or below unless a source shows more.
3. Drift check: each shard holds five hidden hand-scored controls; their rubric scores must sit within 0.5 of the hand scores on average, else the shard is rescored. `pipeline/audit/validate_rubric_scores.py` checks schema, ranges, band match, six languages and no em dash.
4. Per-class appeal scale (`appeal_scale.rescale`): appeal at or below the class median is unchanged. Above it, `t = min(1, (a - median) / (best - median))` and `out = median + (ceiling - median) x t^gamma`, with `gamma` = 0.7 and the class ceilings above. Median and best per class are frozen in the reference.
5. Reason sentence: one English sentence per place (`rating.why`, hand reason first, then rubric reason), at most 25 words. Other languages are lazy files `public/app_data/why_i18n/<lang>.json`, loaded by `loadRatingWhy`.

**Data behind it.** `app_data/curated_appeal.json` (about 1,570 hand scores per the rubric doc), `data/rating/rubric_scores/shard_XX.json`, `data/rating/fact_cards/`, `app_data/curated_why_i18n.json`.

**Where it lives.** `pipeline/rating_layer.py` (`load_appeal`, `load_why_en`), `pipeline/appeal_scale.py`, `pipeline/audit/validate_rubric_scores.py`, `archive/execution-2026-11-11:archive/docs-2026-11/RATING_RUBRIC.md`, `continent-app/config/rating_anchors.json`.

**Limits.** The rubric needs a Claude Code session per shard; new places arrive as estimates until scored. The owner spot-checks 5% of each round (`reports/rubric_spotcheck_v5.md`).

---

### Beauty

**What it does.** Beauty measures what you see within 5 km of the centre: the built town, the natural setting, the water and famous views. It is 15% of the score and is also shown as 1 to 5 gems.

**How it works.** Beauty v2 (`compute_beauty_v2`, live because `beauty.live` = true):

| Component | Weight | Measure |
| --- | --- | --- |
| urban | 0.35 | Built fabric from `cache/urban_fabric.json`: `0.30 x pedestrian core + 0.40 x heritage density + 0.30 x ensemble + 0.12 if city walls`, capped at 1. Ensemble = 0.40 square + 0.30 canals + 0.30 bridges. Saturation points: `URBAN_PED_KM` 0.5, `URBAN_HER_DENSITY` 25, `URBAN_CANAL_M` 900, `URBAN_BRIDGES` 3. |
| nature | 0.35 | `1 - (1 - tags) x (1 - peaks)`: scenic tags (`NATURE_TAG_WEIGHTS`, e.g. fjord 1.0, alps 0.9) summed and saturated at 2.0, ignoring the register tags `national-park` and `unesco`; peaks = best two rated peaks within 5 km. |
| beach (water) | 0.20 | Best two rated beaches and lakes within 5 km. |
| iconic | 0.10 | The curated famous-view list only (`ICONIC_CURATED`, e.g. Santorini 1.0). |
| heritage | 0.0 | UNESCO proximity, still measured for the UNESCO filter and the culture match, but counted in recognition instead. |

- Item value: a nature item scored 5.0 is worth 0, 9.0 is worth 1 (`item_floor` 5.0, `item_span` 4.0). "Best two" = best item in full, the second closes 25% of the gap (`second_item_share`).
- `score01 = min(1, max(0.06, base + 0.20 x standout))`, where standout is the largest component other than urban and heritage (`standout_bonus` 0.20, `score_floor` 0.06). Displayed as `score01 x 10`, one decimal.
- Gems (`assign_gems`): frozen quantile cutoffs from the reference: 1 gem bottom 20%, 2 gems 20 to 45%, 3 gems 45 to 72%, 4 gems 72 to 90%, 5 gems top 10%.
- Multi-airport cities share one beauty block (`dedupe_multi_airport_cities`).

**Data behind it.** `cache/urban_fabric.json` (OSM), rated nature rows in `continent-app/public/{beaches,lakes,mountains}/??.json`, UNESCO cache. Run inside `python run_pipeline.py --only fame` via `pipeline/apply_beauty_layer.py`.

**Where it lives.** `pipeline/beauty_layer.py`, `pipeline/apply_beauty_layer.py`.

**Limits.** A comment block in `beauty_layer.py` still says beauty v2 is "NOT LIVE"; the config switch says it is, and the code follows the config. The comment also records that v2 measured beauty vs log population at +0.152 against a 0.12 gate.

---

### Depth

**What it does.** Depth says how much there is to do in and around a place, across eight kinds of activity. Variety counts more than volume, so ten churches do not beat a mix of sights, nature and food.

**How it works.** (`depth_items`, `depth_raw`, `depth_map` in `rating_layer.py`, `depth.live` = true)
1. Items counted:
   - POIs labelled must-see (weight 1.0) or recommended (0.5) within the place's own radius (`poi_own_km`: metro 15 km, city 10, town 5, village 5, area unlimited). Each POI weight is also multiplied by `sig / 3` (`poi_weight_by_sig`).
   - Rated beaches, lakes and peaks scored 7.6 or more (`nature_min_score`) between 5 km (beauty's radius) and 25 km (`reach_km`, about 30 minutes: 25 km x 1.3 detour at 65 km/h).
   - Hiking and cycling routes rated 7.6 or more within 25 km, in the "active" category, weight 1.0.
   - A nature POI within 0.3 km of a counted nature item is skipped, so no fact counts twice.
2. Items are sorted into the eight categories of `poi_categories` (sights, museums, nature, food_drink, active, family, nightlife, markets).
3. Within a category the i-th best item counts `weight / i`, up to 4 items (`per_category_max`). Each category covered adds 0.25 (`category_bonus`).
4. The raw sum is read as a percentile within the place class on frozen breakpoints (201 knots), giving 0 to 1, shown as 0 to 10. Written to `rating.components.highlights` (renamed `depth` in the app via `PART_ALIASES`).

**Data behind it.** `activities.items_full` in the master, nature wires, route lists. Same pipeline tasks as the rating.

**Where it lives.** `pipeline/rating_layer.py`.

**Limits.** No shipped POI kind is food, drink or market, so those categories are empty (T761-f). The 52-item POI cap truncates big cities (T761-c).

---

### Designations and recognition

**What it does.** Recognition credits places that an outside jury has already picked: UNESCO World Heritage, "most beautiful villages" associations, heritage towns, national parks and similar. It is 10% of the score and also powers lines on the place page.

**How it works.**
1. `apply_designations.py` attaches `dest.designations` = `[{kind, registry, name, qid, match_km}]`. A designation lands on a place within 4 km, or within 12 km when the names also agree. A UNESCO site in open country attaches to the nearest place.
2. Register weights (`recognition.weights`): unesco_whc 1.00, beautiful_village 0.95, heritage_town 0.72, spa_town 0.68, national_park 0.62, capital_of_culture 0.55, unesco_tentative 0.50, eden 0.50, cittaslow 0.45, blue_flag 0.35, unesco_geopark 0.30, market_town 0.25, biosphere_reserve 0.25; any other kind 0.40 (`default`).
3. Formula (`acclaim01`): start from the best register's weight; each further register (up to 3, `extra_max`) adds `(1 - score) x 0.18 x its weight` (`extra`). Capped at 1, shown as 0 to 10.
4. Corroborating registers (`corroborating`: unesco_whc, beautiful_village, heritage_town, spa_town, national_park) let a high-scoring low-fame place pass the validation gate.

**Data behind it.** Register harvests via `pipeline/place_registries.py`; `python run_pipeline.py --only fame` (monthly) and `--only unesco` (quarterly).

**Where it lives.** `pipeline/apply_designations.py`, `pipeline/place_registries.py`, `pipeline/rating_layer.py` (`acclaim01`).

**Limits.** Matching is by coordinate and name; a misplaced register entry can credit a neighbour (flagged in T758-d).

---

### Fame and hidden gems

**What it does.** Fame is how much the world reads about a place. It never changes the score. It decides the "hidden gem" flag: a place that rates high but few people look up.

**How it works.**
1. Fame = average daily Wikipedia pageviews over a rolling 12 months (`cache/dest_pageviews.json`), stored as `rating.fame`.
2. The fame percentile is read on frozen breakpoints per city slot (`fame.knots` 201), so new places do not move it.
3. Hidden gem (`hidden_gem` config, using the legacy v4 tier): tier 2 or 3 and fame percentile at most 0.40; or tier 1 and at most 0.20; or curated as a gem with score at least 7.0 and fame percentile at most 0.6.
4. Fame is also used by the taste profile ("hidden" like, and the food rule: metro or city with fame 1,200 or more) and by the validation gate's obscure-star check.

**Data behind it.** Wikipedia pageviews API via `pipeline/harvest_pageviews.py dests`, after `pipeline/resolve_dest_articles.py --all`. `python run_pipeline.py --only fame`, monthly.

**Where it lives.** `pipeline/rating_layer.py`, `pipeline/apply_rating_layer.py`.

**Limits.** Places whose name resolves to no single article (Keswick, Richmond) have no fame measurement and score fame 0. The hidden gem rule still reads the v4 tiers, not the v5 bands.

---

### Rating breakdown sheet

**What it does.** Tapping the score in a place page's head opens a sheet that explains it: the score and band, one reason sentence, where the place stands in its country and in Europe, and the four parts with a bar each.

**How it works.**
- Reason: `ratingWhy` loads the reader's language file, English as fallback.
- In Europe: from `rating.class_rank.pct`. Inside the top 10% (`CLASS_RANK_MIN_PCT` 90) it reads "Top n% of villages" with `n = max(1, round(100 - pct))`; otherwise "above n%".
- In the country: `share = country_rank / country_n`. Rank 1 reads "best in the country"; share at most 0.1 reads "top n%"; otherwise "above (1 - share) x 100%".
- Parts in order appeal, depth, beauty, recognition, each value out of 10 (`ratingPart`). Labels carry the reach: beauty 5 km, depth 30 minutes (`PART_REACH`).
- No "Measured" word is shown.

**Data behind it.** `dest.rating` plus `country_rank`, `country_n`, `rating.class_rank` from the country context layer.

**Where it lives.** `continent-app/src/browse/RatingSheet.jsx`, `continent-app/src/lib/rating.js`.


---

### Country and class standing

**What it does.** Next to the absolute score, each place knows its rank in its own country and its percentile within its class across Europe. This keeps a country with few high scorers readable ("one of the best in Finland").

**How it works.** (`country_context_layer.py`)
- One slot per city (airports share it), slot score = best score of its rows.
- Competition ranking, ties share a rank.
- `country_percentile = round(100 x (n - rank) / (n - 1))`.
- `country_badge`: `top_of_country` for rank 1, `best_of_country` for ranks up to `max(3, round(0.08 x slots))` (`MIN_BADGED`, `TOP_SHARE`).
- `class_percentile` the same formula within the place class, also written as `rating.class_rank = {class, pct, scope: "europe"}`.
- The layer reads `rating.score` only and refuses to write if any score moved.

**Data behind it.** `python run_pipeline.py --only country_context`, weekly.

**Where it lives.** `pipeline/country_context_layer.py`, `continent-app/src/lib/rating.js` (`classRank`, `classRankLine`).

**Limits.** None found beyond those of the score itself.

---

### POI significance and labels (must-see, recommended, worth a look)

**What it does.** Every sight in a place gets one of three labels: Must-see, Recommended or Worth a look. Travellers see which few things not to miss, rather than a score on 150,000 sights.

**How it works.**
1. Significance (`score_significance.py compute`). For each live POI (duplicates and noise excluded), a composite score from open signals (`significance.weights`):

   | Signal | Weight |
   | --- | --- |
   | Wikipedia pageviews (log, z-scored on frozen mean and spread) | 0.30 |
   | Wikidata sitelinks (log, z-scored) | 0.30 |
   | Heritage designation (1, or up to 1.5 from visitor counts: `0.5 + log10(visitors) / 6`) | 0.15 |
   | Wikivoyage See/Do listing, weighted by listing position | 0.15 |
   | Old harvest rate / 3 (prior) | 0.10 |
   | Documentation: 0.5 for an image + 0.5 for a description | 0.06 |

   Articles about a town, admin area or station have their views and sitelinks zeroed. POIs without a wiki link can borrow sitelinks from `cache/wikidata_landmarks.json` (shared name within 160 m, or any name within 70 m).
2. `sig = 3 x Europe-wide percentile` on frozen breakpoints (401 knots): the absolute 0 to 3 significance.
3. Local quotas (an intermediate `rate`): `blend = 0.6 x percentile within the place + 0.4 x Europe percentile`. Rate 3 for the top 12% (at least 1 when the place has 6 or more items, at most 12), only if corroborated (wiki link, heritage, Wikivoyage or landmark match). Rate 2 for the next 28%. Rate 1 for the rest. Heritage POIs with 15 or more sitelinks are lifted to at least rate 2.
4. Labels (`poi_labels.py`, which runs after significance and sets the final rate):
   - POIs inside the place (`depth.poi_own_km` radius) are sorted by `sig`.
   - Must-see: the top ones with at least national recognition (a heritage listing, or Wikipedia in 3 or more languages, `national_min_wiki_languages`), up to the class cap (`must_see_cap`: metro 8, city 5, town 3, village 2, area 3; default 3).
   - Recommended: the next POIs by sig, up to 3 x the cap (`recommended_factor`).
   - Worth a look: every other POI. Duplicates get no label.
   - `rate` is then derived: must_see 3, recommended 2, worth_a_look 1 (`label_rate`).
   - Each POI also gets a category from `poi_categories.kind_category` and a `free` tag only where OSM fee data exists.
5. In the app, `poiLabel()` reads `label`, or falls back to `rate` (3, 2, 1) for POIs from live city research.
6. The run refuses to write if the anchor validation gate fails (`gate_min_anchor_recall` 0.80).

**Data behind it.** `cache/poi_significance.json`, `logs/significance_report.json`, pageview, Wikidata and Wikivoyage caches; shipped as `public/poi/{id}.json`. `python run_pipeline.py --only poi_significance`, monthly.

**Where it lives.** `pipeline/score_significance.py`, `pipeline/poi_labels.py`, `continent-app/src/lib/rating.js` (`poiLabel`, `POI_LABELS`). Doc: `archive/execution-2026-11-11:archive/docs-2026-11/2.SIGNIFICANCE.md`.

**Limits.** The significance weights sum to 1.06, not 1. "A must-see closed in the chosen month becomes recommended" needs opening months no source carries; not built. The 52-item POI cap applies here too.

---

### Nature ratings on the place ladder (beaches, lakes, peaks, walks, cycle routes)

**What it does.** Beaches, lakes, peaks, walks and cycle routes get a 0 to 10 score and the same five band words as places. Each also gets a rank line such as "Best walk in the region" or "#2 of 41 lakes in Austria".

**How it works.** (`nature_tiers.py`)
1. Each kind keeps its own parts and weights from its scorer module (beaches `beauty_index`, lakes `lake_index`, peaks `peak_index`, trails `rate`, cycling `cycle_index`).
2. Blend: `score01 = sum(w x part) + bonus x standout`, capped at 1. A missing part counts at the kind's frozen median, never renormalised.
3. Measured share below 0.5 (`min_measured_share`) gives no score (`confidence: unscored`; the app shows a NotYet placeholder). All parts measured gives `measured`; otherwise `partial`.
4. `score01` is placed on a frozen Europe-wide percentile within the kind, then onto the ladder (`nature.shares`, `nature.ladder`): top 3% Exceptional, next 9% Excellent, next 18% Very good, next 25% Good, next 25% Pleasant, rest no band. Ladder points: percentile 0 = 4.0, 0.20 = 6.0, 0.45 = 6.9, 0.70 = 7.6, 0.88 = 8.3, 0.97 = 9.0, 1.0 = 9.8, linear in between, floored (not rounded) to one decimal.
5. Rank line: the smallest scope with at least 5 scored items of that kind (`rank_min_items`): NUTS 2 region first, then country. Ties share a place.
6. Facts (difficulty, km, climb, Blue Flag, water class, way up, paved share...) sit beside the score, never inside it.

**Data behind it.** Writes `v5 = {score, band, rank, facts, confidence}` on every rated row of `continent-app/public/{kind}/{CC}.json` and `top.json`. `python run_pipeline.py --only rating_v5_profile`, weekly.

**Where it lives.** `pipeline/nature_tiers.py`, `continent-app/src/lib/rating.js` (`natureRating`, `natureRankLine`, `natureFacts`).

**Limits.** Most fact fields are empty (peak difficulty and season 100%, Blue Flag 99%, trail SAC 83%, T761-e). The old `score`/`rating`/`tier` keys stay on the rows beside `v5` until R4 (T761-g).

---

### Trail rating (0 to 10)

**What it does.** Every published walk has a 0 to 10 score and a list of reasons ("three named summits, the highest at 2,410 m"). It is built only from open data a reader could check: no reviews are used.

**How it works.**
1. Eight raw parts (`rate.py RAW`, weights `WEIGHTS`, model `open-signals-v2`):

   | Part | Weight | Raw measure |
   | --- | --- | --- |
   | scenery | 0.22 | Weighted scenic features (summits, viewpoints, waterfalls, lakes, castles, huts; since T1201 also rocks and stacks, ridges and aretes, saddles, capes and bays, `scenic.KINDS`) / (km + 1). A `natural=water` feature is a lake only when its `water` subtag is absent or a lake (`LAKE_WATERS`: lake, pond, reservoir, oxbow, lagoon, stream pool); rivers are `water`, and fountains, basins, harbours and canals are no highlight (T1201). Both reach the wire at the next `trails_scenic` sweep and re-rate. |
   | relief | 0.16 | `1.6 x ln(1 + climb per km) + 0.5 x ln(1 + top height) + 0.6 x ln(1 + height spread)`, the climb read uphill (rule below) |
   | shape | 0.15 | Loop or figure eight 1.0, point to point 0.55, out and back 0.40 |
   | prominence | 0.14 | `0.6 x (has wikidata/wikipedia) + 0.4 x popularity / 100` |
   | designation | 0.13 | Network: iwn 1.0, nwn 0.85, rwn 0.6, lwn 0.35, lcn 0.3, else 0.2 |
   | photos | 0.12 | Count of usable Commons photos on the line |
   | variety | 0.05 | Number of distinct highlight kinds |
   | surface | 0.03 | Surface quality minus road share (0.5 when unknown) |

   Length is deliberately not a quality term.

   Relief reads the climb in the direction a walker faces it, by the same uphill rule as the reasons, the grade and the app's climb (`attributes.uphill`, `rate.climb_of`): a route whose stored descent is at least `DOWNHILL_MIN_M = 300` m more than its ascent and at least `DOWNHILL_RATIO = 2` times it is read from the bottom, so its climb is the stored descent. Top height and spread do not depend on direction, so a route and its reverse score the same relief. Until T1180 relief read the stored ascent, and the routes drawn summit to valley (488 in the lab at T286, 503 on the 2026-09-13 wire) scored as nearly flat. Below the rule's thresholds the stored ascent stands, the same as everywhere else that reads a climb.
2. Score the app shows (v5, see "Nature ratings"): each raw part is placed on a frozen Europe-wide percentile, blended with the weights above, then read onto the place ladder. The app reads `row.v5` through `trailRating` = `natureRating`.
3. Older published `rating` (still written): each part is a percentile within the walk's NUTS 3 region if it has at least 20 rows (`REGION_MIN_ROWS`), else within the country. The weighted composite is stretched per country: `rating = 4.0 + 5.8 x (0.12 + 0.88 x (c - min) / (max - min))` (`FLOOR` 4.0, `CEILING` 9.8, `PAD` 0.12). The wire order is this rating order.
4. Reasons are codes, not prose, with thresholds such as 3 summits (`MANY_SUMMITS`), 800 m climb (`BIG_CLIMB_M`), 45 m per km steep, 1,800 m high, 4 photos, 1.2 scenic weight per km, 3 kinds for variety, 20% road share warning; "good day out" needs climb at most 800 m and at most 360 minutes.

**Data behind it.** The trails lab Postgres (`tools/trailslab/`, Docker), Copernicus DEM, Commons photos, OSM. `python run_pipeline.py --only trails_rate` runs after `trails_curate`, `trails_scenic`, `trails_images`, `trails_attributes`, then exports the wire; `rating_v5_profile` adds `v5`.

**Trail photographs and their credit (T1093, D7 and K2).** `trails_images` (`pipeline/trails/trail_images.py`) searches Commons by coordinate along each route line and keeps a hero plus a gallery. Only licences that allow reuse with credit are kept: CC0, CC BY, CC BY-SA (any version) and public domain (`pipeline/trails/photo_licence.py`, `reusable()`), tested at three points: `pick()` (a forbidden file never takes a slot), `store()` and the export (`export_wire.credited()`, together with the T280 name gate). The card's `img` carries `lic`, `by`, `licUrl`, `page` and the trail page credits it under the photograph (`PhotoGallery`: author, licence, link to the file page). The harvest is resumable (a finished route is stored or marked empty, and the per-route candidate cache sits in `cache/trails/photos/`), shares one request limiter across workers (`REQUEST_PACE_S` 0.8 s, `--pace`), can run emptiest country first (`--worst-first`, from the shipped wire) and stops cleanly after `--max-minutes`. The author is Commons `Attribution` when set, else `Artist`.

**Where it lives.** `pipeline/trails/rate.py`, `pipeline/trails/export_wire.py`, `pipeline/nature_tiers.py`, `continent-app/src/lib/trailCards.js`, `continent-app/src/browse/TrailPage.jsx`. Docs: `archive/execution-2026-11-11:archive/docs-2026-11/TRAILS.md`, `archive/execution-2026-11-11:archive/docs-2026-11/TRAILS_DATA_QUALITY.md`.

**Limits.** The relief fix of T1180 is in code; the published scores move only when the owner re-rates on the box (T1180-a), the 503 walks drawn downhill until then still carry their old score. The lab still runs on the laptop (T784-a). The worker does not rerun rate.py after way tag refreshes (T647-e).

---

### Vibe scores

**What it does.** Each place gets a 0 to 100 score for up to eight of twenty vibes (quiet, old town, food, romantic, family, beach, island, mountain, hiking, lake, castles, art, nightlife, nature, views, spa, city, village, unesco, adventure). They power Explore's guided search and seed the taste profile.

**How it works.** (`guided_search_layer.py build`)
1. Facts first: for a vibe with a distance rule, a matching category tag plus the thing within its distance scores 100, the thing close alone 80, the tag alone 70. Without a distance rule a tag scores 100. Hiking needs a minimum count of trail ends and is not given to cities.
2. Text second: each place's description (city, country, blurb, categories, tags, Wikivoyage lead, sight names) is embedded locally with `thenlper/gte-small` and compared to each vibe's one-line description. Only the top 10% by similarity scores, mapped to 55 to 75; descriptions under 80 characters score nothing. Text never outranks a fact.
3. Merge: the higher of fact and text; keep the top 8 vibes scoring at least 55.
4. The same file holds `nb` (km to the nearest rated beach, trail start, lake and peak within 25 km) and named areas.

**Data behind it.** `continent-app/public/search/guided.json`, embeddings cached in `cache/guided/vibes.npz`. Manual: `python pipeline/guided_search_layer.py`; not a `run_pipeline.py` task.

**Where it lives.** `pipeline/guided_search_layer.py`, `continent-app/src/lib/guidedSearch.js`.

**Limits.** The docstring says text counts in the "top fifth"; the code uses the top tenth. New places have no vibe until the script is rerun by hand (T439-b). Golden-set misses are vibe data (T442-c).

---

### Place taste profile

**What it does.** Each place gets a 0 to 1 value for each of the twelve "what do you like" answers of the planner: beach, hiking, lakes, culture, city, food, nightlife, hidden, cycling, ski, wellness, islands. These feed the personal match and the "why it fits" bars. They never change the place's own score.

**How it works.** (`place_taste_profile.py raw_values`)
1. A fact value per like:
   - beach (within 20 km), hiking, lakes, cycling (within 25 km): `0.7 x band value of the best item + 0.3 x min(Very-good-or-better count, 5) / 5`; band values Exceptional 1.0, Excellent 0.85, Very good 0.7, Good 0.5, Pleasant 0.
   - culture: max of designation (UNESCO 1.0, heritage town 0.7, capital of culture or tentative 0.5) and `0.5 x min(heritage POIs, 20)/20 + 0.5 x min(museums, 10)/10`.
   - city: class value (metro 1.0, city 0.7, town 0.3, village and area 0).
   - food: `0.5 x min(food POIs, 5)/5 + 0.5 x min(markets, 3)/3`; a food, wine or beer tag counts as a full food vibe, a metro or city with fame 1,200 or more as 0.6.
   - nightlife: `max(0.6 x class value, 0.6 x min(venues, 3)/3) + 0.4 x min(venues, 5)/5`.
   - hidden: 1.0 if hidden gem, else `max(0, 0.5 - fame percentile)`.
   - ski: `0.6 x min(ski POIs, 3)/3 + 0.4 x min(lift peaks within 25 km, 3)/3`.
   - wellness: 1.0 for a spa town, else `min(bath POIs, 3)/3`, times 0.2 in a metro or city.
   - islands: 1.0 if tagged island.
2. Combine with the vibe from `guided.json` (max of the mapped vibes / 100). A fact under 0.25 (`WEAK_FACT`) with a vibe under 0.5 counts as 0. A vibe with no fact behind it gives 0 (except food). Otherwise `raw = 0.5 x vibe + 0.5 x fact`, or the fact alone when there is no vibe.
3. Food and nightlife with neither vibe nor venues ship as null (not measured), and the match leaves them out.
4. Raw values are read as frozen percentiles (201 knots), so 0.9 means the same everywhere.
5. Carried along: `size`, `crowd_by_month`, `car_need`, `cost_level` (mid-range meal price), `tmax_by_month`.

**Data behind it.** `dest.taste = {likes: {key: [value, fact]}, size, crowd_by_month, car_need, cost_level, tmax_by_month}`. `python run_pipeline.py --only rating_v5_profile`, weekly, after `nature_tiers.py`.

**Where it lives.** `pipeline/place_taste_profile.py`, `continent-app/src/lib/taste.js`, `continent-app/src/lib/match.js`.

**Limits.** No food source exists, so food relies on tags and fame (T761-f). The persona gate shows culture and city reading like defaults (T786-a). Taste facts added about 0.25 MB to first paint (T789-a).

---

### Personal match and "For you"

**What it does.** When a traveller has set their likes, Viantra shows how well each place fits ("82% match") and offers a "For you" sort in Explore. In Help me choose it ranks whole priced trips by fit, quality and budget.

**How it works.**
1. Fit of one place (`match.js fit`): `F = sum(w x p) / sum(w) x product(conflicts)`, clamped 0 to 1.
   - w = 1 per chosen like (`like_weight`), 0.5 for size (`size_weight`) and 0.5 for quiet or lively (`quiet_weight`).
   - p = the place's taste value; for size, the `size_fit` table (e.g. a city lover: metro 1, city 0.85, town 0.4, village 0.1); for quiet, `1 - crowd tier / 3` in the month (or the year's mean); for lively, the nightlife value.
   - Conflicts: busy month (tier 2 or more) for a quiet traveller x0.8; car needed for a no-car traveller x0.75; month high over 30 C when avoiding heat x0.85 (Help me choose only).
   - No weighable answer returns null and the screen keeps its quality order.
2. The match shows from F = 0.55 (`show_min`); the Strong match filter needs 0.70 (`strong_min`).
3. Explore "For you" (`forYou`, `sortForYou`): `Q + lambda x (F - 0.5)`, with `lambda` = 2, so the match moves a place by at most one point. Q is the month score if present, else the score. Unscored places keep their quality order below. With no taste the sort is the rating order.
4. `for_you_default` = false: For you is a sort the traveller picks, never the default, and the "Picked for you" rail stays off until persona gate 7 passes.
5. Trips for you (`recommend/rank.js rankTrips`, `config/recommend.json`):
   - Answers = F mixed with the persona fit P: `0.75 x F + 0.25 x P` (`persona_w` 0.25). With a persona and no F, F counts as 0.5, so the persona keeps its quarter.
   - `blend = 0.6 x answers + 0.4 x quality / 10` (`answers_w`, `quality_w`); either side alone when the other is missing. Quality is the places' month score only (the country match score is on another scale).
   - Shape: a trip of a shape the traveller asked for gains `shapeStep` = 0.04; of several asked, the one the persona lists first gains the full step and the others half. Unasked, the persona's first shape gains 0.04 and its other shapes 0.02 (`shapeNudge`).
   - What matters most: price lifts the cheaper trips (whole trip a person), comfort the flights with fewer stops then shorter door to door; the first gains `priorityPull / 2` = 0.03, the last loses as much; balance moves nothing (`priorityPull`).
   - Budget sink: minus `0.3 x (euros over budget) / 100` points out of 10 (`sinkPer100`), divided by 10 on the 0 to 1 scale. The euros over are on the budget's own basis (G12 lane L1): a day budget's are a day's (bed plus days), a trip budget's the whole trip's.
   - Flight lever: trips sorted by the chosen flight preference sink by up to 1.5 points (`FLIGHT_PULL = 5 x 0.3`); ties share; trips with no flight facts sit in the middle.
   - A trip qualifies when its strongest chosen like reads at least 0.5 (`mainLikeMin`) where measured and no hard conflict (`car`) stands.
   - Sort: qualified first, then score, then id. Badge = `round(score x 100)`, capped at 99, hidden when under 55.
   - Up to 3 reasons per card (`reasons.max`), persona reason first, plus one catch.

**Data behind it.** `dest.taste`, `dest.rating`, the traveller's saved taste and Help me choose answers.

**Where it lives.** `continent-app/src/lib/match.js`, `continent-app/src/lib/taste.js`, `continent-app/src/lib/recommend/rank.js`, `continent-app/src/lib/recommend/reasons.js`, `continent-app/src/lib/recommend/persona.js`, `continent-app/src/hooks/useExploreCatalog.js`, `continent-app/config/rating.json` (`match`), `continent-app/config/recommend.json`.

**Limits.** Persona gate 7 fails (85 of 120), so For you stays opt-in (T786-a). Explore has no avoid-heat answer (T787-a). The persona does not touch Explore's For you (T877-d). The T879 to T884 Trips for you batch had not run on the real catalogue at report time (T884-b).

---

### Climate strip and best months

**What it does.** Each place shows twelve months as bars: taller and darker means more comfortable weather for sightseeing, with the daytime high above each bar and the best months named. A second block lists rain days, wind, sunshine hours, water temperature and temperature at altitude.

**How it works.**
1. Monthly normals from NASA POWER (2001 to 2020), lapse-corrected from the model cell's height to the place's height at 6.5 C per km, capped at 5 C (`LAPSE_C_PER_KM`, `MAX_LAPSE_C`).
2. Comfort index 0 to 100 (`_comfort`): `0.60 x temp + 0.25 x dry + 0.15 x sun` (`COMFORT_W`).
   - temp: 100 for a daytime high of 20 to 27 C; below 20 falls by 100/14 per degree (0 at 6 C); above 27 falls by 100/11 per degree (0 at 38 C).
   - dry: `100 - precip_mm x 100 / 130`, floor 0.
   - sun: `(radiation_kJ - 4000) x 100 / 20000`, clamped 0 to 100.
3. Best months (`summary.best_months`, shipped as `climate.best`): every month with comfort at least peak comfort minus 8.
4. Bar colour (`comfortTier`): 78 or more great, 60 or more good, 45 or more mixed, else poor. Bar height: `20% + 80% x (c - min) / (max - min)` over the place's own year.
5. Extras: rain days = mean days with at least 1 mm (`RAIN_DAY_MM`); wind = mean 10 m wind; sunshine hours are modelled from radiation (marked as an estimate); water temperature from sea temperature (below).
6. The traveller's month is outlined on the strip.

**Data behind it.** `cache/climate.json`, `cache/climate_power_raw.json`, `cache/climate_power_daily.json`; `dest.climate`. `python run_pipeline.py --only climate` (backfill) and `--only climate_daily` (quarterly).

**Where it lives.** `continent-app/src/browse/ClimateStrip.jsx`, `continent-app/src/lib/whenGuide.js`, `continent-app/src/lib/waterFacts.js`, `pipeline/harvest_climate_power.py`, `pipeline/apply_climate.py`.

**Heat and fire months (D20, T1200).** `pipeline/heat_fire.py` (task `heat_fire`) adds `climate.heat` (mean daytime high at or above `extreme_c`, 35 C) and `climate.fire` (months at FWI 21.3 or more when `cache/fire_fwi.json` exists, else a dry-heat proxy: high at or above 28 C and under 30 mm rain) plus `climate.risk`. All numbers are the rule `when.heat` in `config/pricing.json`. `lib/heatRisk.js` is the one app rule: for a party with children or babies, or an "avoid heat" answer, the place page's best months drop those months (never below one month); When to go prints a note naming them.

**Limits.** Month initials on the strip are English only (T1022-a). Elevation still comes from the Open-Meteo API, non-commercial tier (T470-b). An i18n string still says 30 years of normals (T469-i).

---

### When logic (the traveller's month) and When to go

**What it does.** Every screen that talks about "the month" reads it from one rule, so the crowd stat, the quiet filter, the match and the climate strip never disagree. The place page's When to go section turns climate and crowds into a written recommendation.

**How it works.**
1. `resolveWhen` (`when.js`), first match wins:
   - Explore month filter `xm` (1 to 12) set: that month.
   - `dateFlex = 'any'`, or no departure date: any time (no month).
   - `dateFlex = 'month'`: the departure month.
   - Viantra's own default dates (not `ownDates`): any time.
   - Exact dates: the start month, plus the end month if the trip spans two.
2. `busiestMonth`: for a trip over two months, the one with the larger crowd share.
3. `whenVerdict` (`whenGuide.js`): best = `climate.best`, else months tiered great or good; quieter = pleasant months outside best with crowd tier at most 1; hot = months with a high of 31 C or more (`when.guide.hot_c` in `config/pricing.json`) and busy or unknown crowds; cold = poor months under 31 C.
4. `crowdStanding`: the share of Europe's places with fewer visitor nights per km2 than this one.

**Data behind it.** `dest.climate`, `dest.crowding`, the traveller's settings.

**Where it lives.** `continent-app/src/lib/when.js`, `continent-app/src/lib/whenGuide.js`, `continent-app/src/browse/DestWhen.jsx`.

**Limits.** A per-month price total for When to go is not built (T881-a).

---

### Seasons and closures (D18)

**What it does.** Some places shut for part of the year: a mountain hut, a lift, an island whose only ferries run in summer, a lido. The place page's month strip marks the months a place is shut and names why, lists the seasonal huts, lifts and ferries nearby with their months, and the plan flow never suggests a place for a month it is shut (T1202).

**How it works.**
1. `pipeline/harvest_seasons.py` (task `seasons`, quarterly) reads each Geofabrik country extract once (pyosmium) and keeps huts (`tourism=alpine_hut`), lifts (`aerialway=*`, funiculars), ferries (`route=ferry`, `amenity=ferry_terminal`, kept even with no hours) and named objects with hours.
2. Months come from the month selectors of `opening_hours` (`May-Oct`, `Jun 15-Sep 30`, `Dec-Apr; May-Nov off`; a later rule overrides an earlier one; a month counts open when any day is), else from `seasonal=summer|winter|spring|autumn` by the European convention. Week numbers, Easter and nth weekdays are not guessed: the object is skipped.
3. Confidence: high for `opening_hours` months with a check date (`check_date`, `opening_hours:check_date`, `survey:date`) under `CHECK_FRESH_DAYS` (3 years) old; medium without one; low for a season word only.
4. The place itself closes (`season.open`) on one of two rules only: a facility within `OWN_KM` (2 km) named like the place (why `own`), or the place is an island and every ferry within `FERRY_KM` (3 km) is seasonal at medium or high confidence (why `ferry`; one year-round ferry keeps it open). A hut or lift near a village never closes the village; it is listed under `season.items` (at most `KEEP_ITEMS`, 4, within `ITEM_KM` by kind).
5. `lib/season.js`: `closedMonths` is the complement of `open`; `openIn(d, m)` is false only at medium or high confidence (`SKIP_CONF`). A low one is drawn as "May be closed" and still suggested.
6. Plan flow (`lib/recommend/candidates.js`): `bestMonth` does not choose a month the first place is shut while another is open; each trip drops places shut in its month before `placesNear`. The rank tier carries `season.open` and `season.conf` so this holds before the country files land.
7. Month strip (`DestWhen.jsx`): a shut month's bar becomes an empty dashed track, its name says Closed, the key adds Closed, the chosen month's tag says it, and one line says why with the check date.

**Data behind it.** `dest.season` (`open`, `conf`, `why`, `checked`, `items`, `_src` `osm_seasons`, `_asof`), presence `pending` in `docs/wire.schema.json` until the first run; `cache/dest_seasons.json`. OpenStreetMap, ODbL 1.0.

**Where it lives.** `pipeline/harvest_seasons.py`, `continent-app/src/lib/season.js`, `continent-app/src/lib/recommend/candidates.js`, `continent-app/src/browse/DestWhen.jsx`, `continent-app/src/styles/94-when-stay.css`.

**Limits.** No run yet (owner step T1202-a): the wire carries no block until then. Explore filters, rails and the When to go verdict do not read closures yet (T1202-c). Operator data (alpine club huts, ferry GTFS) has no open licence (T1202 report, Research).

---

### Crowds by month and the crowd calendar

**What it does.** Viantra says how crowded a place is: Quiet, Moderate, Busy or Crowded. With a month chosen it gives that month's level; with no month it names the quiet and busy months. A "Not crowded" filter keeps quiet and moderate places.

**How it works.**
1. Annual tier (`harvest_tourism_density.py`): tourism density = Eurostat nights spent / land area per NUTS 3 region. Regions are tiered by the 25th, 50th and 75th percentiles of `ln(1 + density)`: 0 quiet, 1 moderate, 2 busy, 3 crowded. A place takes a NUTS 3 region of its own country (`pick_region`, T1214): one that contains it, else the nearest own region within `NEAR_DEG` 0.07 degrees (a coast or border point just outside the generalised line); NUTS writes Greece `EL` and the UK `UK`. Only a place whose country has no region in the nights data (Andorra, Monaco, San Marino, and today the UK, Bosnia and Kosovo) borrows the region that contains it or lies within reach, and its block carries `proxy: true` and `proxy_country`. On the 2026-09-13 wire this moves 10 border places to their own country (High Tatras SK, Krkonose CZ, Goriska Brda SI, Prespa GR and six more) and labels 11 proxies (21 foreign codes before, none labelled).
2. Monthly tier (`month_tier`, rule `t649-v1`): month share = that month's fraction of the year's nights (NUTS 2 region, else country; averaged over the complete years among the last three). `shift = round(3 x log2(12 x share))` (`SEASON_GAIN` 3), set to 0 when under 0.5 (`SEASON_DEAD_BAND`), limited to at most +1 (`SEASON_MAX_UP`) and -2 (`SEASON_MAX_DOWN`). `tier = annual tier + shift`, clamped 0 to 3.
3. App (`crowdMonth.js crowdFor`): with a month, that month's tier (none if no monthly series; never the annual tier dressed as the month). With no month: a pattern (months at the lowest and highest tier), or one flat tier.
4. Quiet flag (`quietFor`): tier at most 1 (`QUIET_MAX_TIER`); a month with no series falls back to the yearly tier; missing data never passes.
5. Place page facts row (`DestinationPage.jsx`, "Crowds"): `crowdFor` with the trip's month gives that month's tier, else the quiet and busy months or one flat tier. The old crowd calendar badge (`CrowdCalendar.jsx`, `CrowdingBadge.jsx`) was unmounted and deleted by T1163.

**Data behind it.** Eurostat `tour_occ_nin3` and `tour_occ_nin2m`, GISCO NUTS 2021 boundaries; `cache/eurostat_nights_nuts3.json`, `cache/eurostat_nights_nuts2_monthly.json`; `dest.crowding = {nights_per_km2, tier, label, nuts3, region, year, proxy?, proxy_country?, monthly: {share, tier, geo}}`. `python run_pipeline.py --only crowding`, quarterly (Eurostat updates about yearly).

6. Places Eurostat does not cover (T1098, `harvest_uk_crowds.py`, task `crowding_uk`, runs after `crowding`): Great Britain by ONS ITL1 region (12), and Bosnia (BA), Faroes (FO), Moldova (MD), Kosovo (XK) as one region per country. Same method: density = newest complete year's nights / land area, tier against the Eurostat cutoffs in `meta.crowding_model` (so tiers mean the same everywhere), monthly tier by `month_tier` (rule `t649-v1`) from the average month share of the last three complete years. Output shape is the same `dest.crowding`; `source` is `ons_visitbritain_itl1` or `national_statistics_office`. A place with an Eurostat block is never overwritten. The input is `cache/uk_crowds_nights.csv` (`geo,name,year,month,nights`; geo = ITL1 code or iso2) plus `cache/uk_itl1_boundaries.geojson` (ONS Open Geography Portal, ITL1 boundaries, Open Government Licence v3.0); the owner prepares both (no network from the build tooling), and the task does nothing while the CSV is absent. Land areas for the four countries are fixed in `COUNTRY_AREA_KM2`.

**Where it lives.** `pipeline/harvest_tourism_density.py`, `pipeline/harvest_uk_crowds.py`, `continent-app/src/lib/crowdMonth.js`, `continent-app/src/browse/DestinationPage.jsx` (the facts row).

**Limits.** The doc comment of the deleted `CrowdCalendar.jsx` said 54% of the catalogue, including all of the UK, has no crowding measurement; the UK stays that way until the owner runs the T1098 loader (524 of 526 GB places had no monthly crowds at the 2026-11-04 audit). The monthly shape is regional (NUTS 2 or country), not per place. Guided search's Not crowded filter keeps only tier 1 and drops Quiet places (T475-f). Layer rows (beaches, walks) carry no crowding (T181-c, T183-c). The owner decided on 2026-11-12 that beaches show no crowding row: no open source measures it, and a proxy estimate cannot be validated (T181-c).

---

### Sea temperature

**What it does.** Coastal places and beaches show the mean water temperature for each month, so a traveller can see when the sea is warm enough to swim.

**How it works.**
1. Source: NASA JPL MUR SST v4.1 monthly means via NOAA CoastWatch ERDDAP (`jplMURSST41mday`), one call per 1 degree tile, sampled every 0.03 degrees (about 3 km).
2. Climatology: per cell, the calendar-month mean over `YEAR_FROM` to `YEAR_TO` = 2017 to 2022. A cell counts only if all twelve months are valid.
3. A point takes the nearest valid cell within 6 km for a beach (`BEACH_MAX_KM`) or 20 km for a destination (`DEST_MAX_KM`). Lakes are in the product too, so a lake beach gets the lake surface temperature.
4. `apply_climate.py` writes it as `climate.water_c` (twelve values); the climate extras block shows it as "Water temperature". It reads the rows of `cache/sea_temp_dest.json` (the overlay file wraps them as `{_meta, rows}`; before T1097 it read the wrapper and found nothing).
5. The beach export writes the beach's twelve figures as the wire key `sea_temp` (T1097; it was `sst`, which no screen read). `BeachPage.jsx` draws them through `seaByMonth` in `waterFacts.js`: twelve finite numbers or no strip, the three warmest months highlighted.
6. Pace and resume (T1097): one ERDDAP call at most every `DEFAULT_DELAY_S` = 1.5 s (`--delay`), each tile cached atomically in `cache/sea_temp/`, `--fixture DIR` reads recorded CSV (`<lat>_<lon>.csv`) instead of the network for a dry run. Tests: `tests/test_sea_temp_fixture.py`, `continent-app/tests/seaTemp.test.mjs`.

**Data behind it.** `cache/sea_temp/` tiles, `cache/sea_temp_beaches.json` (read by the beach export), `cache/sea_temp_dest.json` (read by `apply_climate.py`). `python run_pipeline.py --only sea_temp`, quarterly, with a 6 hour budget; unfinished tiles resume next run (exit code 3).

**Where it lives.** `pipeline/harvest_sea_temp.py`, `pipeline/apply_climate.py`, `continent-app/src/browse/ClimateStrip.jsx` (`ClimateExtras`), `continent-app/src/lib/waterFacts.js`.

**Limits.** The method note in `apply_climate.py` says 2003 to 2022 and "within 20 km"/"within 25 km"; the harvester code uses 2017 to 2022 and 20 km for places. Register rows T181-a and T287-a say beaches have no month data on their wire; whether the beach export now ships it could not be confirmed from the files read.

---

## Prices and logistics

Viantra prices a trip from four parts: a bed, food and drink, getting there, and getting around. Every screen asks one price engine the same question, so a place costs the same on Explore, on its page, in the planner and in Ask.

All rules that move a price live in one file, `continent-app/config/pricing.json`. Each rule there carries its value, unit, kind (measured, sourced or estimate), source, date and review date. The app reads it through `rule(key)` in `continent-app/src/lib/price/config.js`, and the pipeline reads it through `pipeline/pricing_config.py`. An unknown key throws at load.

---

### The price request (one question for every screen)

**What it does.** Every price in Viantra answers the same question: when, how many nights, who travels, where they sleep, how they eat and how they get there. Change one choice and every card, pin and total moves together.

**How it works.**
1. `priceRequest()` builds one object from the app state: `when`, `nights`, `group` (adults, children, babies), `stay` (tier), `lifestyle`, `transport`, `origin`, `baggage`, `view`, `excluded`, `activities`.
2. The default request (owner decision B5) is two adults, an entire place (`stay: 'home'`), the Easygoing lifestyle, the year's average, `request.default_nights` = 7 nights, bag `request.default_bag` = `priority_10kg` (a 10 kg cabin bag).
3. `when` has three modes and they never mix: `exact` (the traveller's own dates), `month` (the Explore month filter; flights use the next such month), `any` (the year's average bed and the year's cheapest return flight).
4. Nights come from the date pair in every mode; without a pair, 7.
5. Seats are adults plus children (`seatsOf`); babies sit on a lap and take no seat and no bed.
6. `view` is `pp` (per person, default) or `total`. The engine always prices per person per day; the total view only multiplies: a day figure times seats times nights, a way there times seats (`viewFactor`, `wayFactor`). So filters and sorts give the same order in both views.
7. `excluded` holds items the traveller switched off in the opened price (bed, food, transport, car, activities, events, flight). An excluded line leaves the total.

**Data behind it.** No data file. Defaults from `request.default_nights`, `request.default_bag`, `lifestyle.default`, `party.limits` in `pricing.json`.

**Where it lives.** `continent-app/src/lib/price/request.js`, `continent-app/src/lib/price/display.js`, `continent-app/src/lib/when.js`, `continent-app/src/lib/party.js`.

**Limits.** A traveller who picks exactly Viantra's suggested week reads as "not own dates", so the price falls back to the year's average (register row T663-c). Under "any time" the flight is the year's cheapest return, and filters drop places afterwards rather than choosing the cheapest period that passes every filter (T667-a).

---

### Group size and the party

**What it does.** You say how many adults, children and babies travel. Children eat less and pay less for trains and buses; babies fly on a lap for a small fee and need no bed.

**How it works.**
1. Limits (`party.limits`): default 2 seats, at most 20 seats, at most 4 babies. One cap for every screen.
2. Shares of an adult (`party.shares`): child food 0.6, baby food 0.15, child train or bus ticket 0.5.
3. Food share per seat: `(adults + 0.6 x children + 0.15 x babies) / seats` (`foodShare`).
4. Ticket share per seat: `(adults + 0.5 x children) / seats` (`ticketShare`). Planes charge a child the full adult fare.
5. Baby lap fee: `party.baby_lap_fee_leg` = EUR 30 per baby per flight leg. On Explore it is spread over the seats: `perSeat + babies x 30 x 2 / seats` (`flightPerSeat`).
6. Beds: a room sleeps `stay.people_per_room` = 2. A dorm bed counts a child as `stay.dorm_child_weight` = 0.5 of a bed (two children share one).
7. Cars: a party pays for as many cars as it fills, `car_capacity` = 4 seats (seven people are two cars). This is the one place a bigger party pays more per person.

Worked example: 2 adults and 1 child. Seats = 3. Food share = (2 + 0.6) / 3 = 0.867, so each seat's food line is 86.7% of an adult day. Ticket share = (2 + 0.5) / 3 = 0.833.

**Data behind it.** `pricing.json` rules `party.limits`, `party.shares`, `party.baby_lap_fee_leg`, `stay.people_per_room`, `stay.dorm_child_weight`. All marked estimate.

**Where it lives.** `continent-app/src/lib/party.js`, `continent-app/src/lib/price/request.js`, `continent-app/src/lib/travelWay.js`.

**Limits.** All shares are Viantra estimates, not measured. Party size lives in the URL and app state, not across sessions (T100-b).

---

### Lifestyle levels

**What it does.** The Lifestyle says how you eat, drink and go out: how many dinners, lunches, drinks, coffees and club nights, and how many days you cook. Presets fill these in; you can move each one. It is set in step 2 of the Style Studio (where you sleep and eat, see Travel styles) and belongs to the active travel style. Food prices and the price bands follow it.

**How it works.**
1. Six presets in `lifestyle.profiles` (per week; coffees per day):

| Preset | Dinners | Lunches | Fast food | Drinks | Club nights | Coffees/day | Self-catered days |
|---|---|---|---|---|---|---|---|
| Backpacker | 1 | 3 | 4 | 4 | 0 | 0 | 5 |
| Easygoing (default) | 5 | 4 | 2 | 7 | 1 | 1 | 2 |
| Foodie | 7 | 5 | 0 | 5 | 0 | 1 | 0 |
| Cafe & culture | 3 | 5 | 1 | 3 | 0 | 1 | 2 |
| Nightlife | 3 | 2 | 4 | 12 | 3 | 1 | 1 |
| Family | 2 | 4 | 3 | 2 | 0 | 1 | 5 |

2. A club night is the entry plus `lifestyle.club_drinks_per_night` = 3 cocktails.
3. There are no "budget / mid / comfort" levels for food. The stay tier (below) is a separate choice.
4. A changed slider that matches no preset reads as Custom.

**Data behind it.** `lifestyle.default`, `lifestyle.profiles`, `lifestyle.club_drinks_per_night` in `pricing.json` (estimates, set T474, coffees by owner decision B8 on 2026-10-24).

**Where it lives.** `continent-app/src/browse/styles/StaySpendFields.jsx`, `continent-app/src/browse/styles/spendBits.jsx`, `continent-app/src/lib/runtime_pricing.js` (`DEFAULT_LIFESTYLE`).

**Limits.** A lifestyle saved before B8 (no coffee field) now reads Custom (T692-d). A dining level (cheap eats to fine dining) was deferred by the owner (T514-b).

---

### Food and drink per day

**What it does.** Shows what one person spends a day on food and drink at a place, for the way they said they travel. The same figure is in the Explore card, the place page, the trip total and the day planner.

**How it works.**
1. Each place carries eight prices in `dest.costs`: `meal_mid_eur` (dinner), `meal_cheap_eur` (casual meal), `fastfood_eur`, `drink_out_eur` (beer), `cocktail_eur`, `coffee_eur`, `grocery_day_eur` (a day of groceries), `club_entry_eur`.
2. `groundSpendPerPerson(dest, nights, lifestyle)` computes, with `periods = nights / 7` (weekly cadence):
   - dinners = dinners_per_week x periods x meal_mid
   - lunches = lunches_per_week x periods x meal_cheap
   - fast food = fastfood_per_week x periods x fastfood
   - drinks = drinks_per_week x periods x drink_out
   - coffees = coffees_per_day x nights x coffee
   - groceries = self_catered_days_per_week x periods x grocery_day
   - clubbing = club_nights_per_week x periods x (club_entry + 3 x cocktail)
   - total = the sum, each part rounded to cents.
3. The day food figure is that total for 1 night, times the party's food share (`foodShare`).
4. A place with no `costs` block, or a total of 0, has no food price. The day is then unpriced, never cheaper.

Worked example at the catalogue's frozen median prices (`bands.ref_prices`: dinner 32.80, casual meal 15, fast food 10, beer 5, cocktail 12, coffee 3.45, groceries 12.42, club entry 11.08), Easygoing, one adult, one week:
- dinners 5 x 32.80 = 164.00
- lunches 4 x 15 = 60.00
- fast food 2 x 10 = 20.00
- drinks 7 x 5 = 35.00
- groceries 2 x 12.42 = 24.84
- clubbing 1 x (11.08 + 3 x 12) = 47.08
- coffees 7 x 3.45 = 24.15
- week = 375.07, so about EUR 53.58 a day.

**Data behind it.** `dest.costs` in `app_data.json`, written by `pipeline/apply_food_prices.py` (see Food and drink prices below).

**Where it lives.** `continent-app/src/lib/runtime_pricing.js` (`groundSpendPerPerson`), `continent-app/src/lib/costIndex.js` (`foodPerDay`), `continent-app/src/lib/price/priceDay.js` (`foodBreakdown`).

**Limits.** No food season: the owner decided there is no seasonal ground cost (T103-c), confirmed again on 2026-11-12 over the plan's F10 (T716-b). The trip page receipt follows the stay but not the eating preset in one older path (T173-c).

---

### Bed price per night

**What it does.** Prices one person's share of a bed per night at the stay type you chose (dorm, room, entire place, hotel by stars), for your party and your dates or month. It includes Airbnb style fees for an entire place, weekend nights and peak weeks.

**How it works.**
1. Tiers, cheapest first (`STAY_TIERS`): `dorm` (one hostel bed), `private` (hostel or guesthouse double), `room` (private room in a home), `home` (entire place), `hotel2` to `hotel5` (a double room by star class). Old ids `hotel`, `bnb_home`, `bnb_room` map to `hotel3`, `home`, `room`.
2. A tier the town cannot price (no hostel, no 5 star hotel, supply flag false) is not offered. The engine then falls back to `home`, else the first tier offered, and says so (`fallback: true`).
3. Units: a dorm is priced per sleeper; rooms per `ceil(people / 2)`; an entire place picks the smallest measured place that sleeps the group from caps `stay.home_caps` = 2, 4, 6, 8, else the largest, and books `ceil(people / cap)` of them.
4. Night by night (`nightFor`):
   - base = that month's measured price from the stays wire, else the annual median in `dest.accommodation.beds`.
   - One traveller in a hotel pays `base x min(1, single.hotel)` where a single room ratio was measured.
   - Friday and Saturday nights (`stay.weekend_nights` = UTC weekdays 5, 6) are multiplied by the place's `weekend` factor when it is above 1.
   - Peak weeks (`stay.peaks`): Christmas 23 Dec to 1 Jan, mid August 12 to 17 Aug, Easter Sunday minus 3 days to plus 1 day. A night in one is multiplied by the place's measured `peak` factor when above 1.
5. Entire place fees (`stay.fees`): 7 nights or more get an 8% weekly discount (`weekly_discount_pct`, `min_nights_for_weekly`); cleaning = 0.5 x one annual night (`cleaning_fee_frac_of_night`); service fee = 14% of (lodging + cleaning) (`service_fee_pct`). The pipeline may ship its own copy as `meta.stays.fees`, which wins.
6. Per person per night = total / heads / nights.
7. Sanity bounds per person per night (`stay.bounds_pp_night`): dorm EUR 6 to 150, hotel5 EUR 6 to 900, every other tier EUR 6 to 500.
8. A scraped bed outside its bounds borrows the median of its country's places for the same tier, party and dates (`stay.repair`). A place the scrape never reached has no bed price ("Not available yet"), never a borrowed one (T1021).
9. Without dates the bed is the month (Explore month filter) or the annual figure.
10. Thin tiers (T1075): a tier whose `src[tier].n` is `stay.thin_obs` = 2 or fewer is flagged `thin` on the bed line (with `basis.observations`); 2,684 of 12,696 priced tiers are thin today, and 5 places are thin in every tier. `python scripts/missing_beds.py` writes the re-scrape target list (the 515 places with no bed price grouped by country, FR 94, IT 77, GB 56, GR 40, and the thin places) to `cache/stays/missing_beds.json`. Local transport fares wait on the owner's source choice (T714-b); the table is not built.

Worked example: an entire place for two, annual price EUR 90 a night, 7 nights, no measured month curve.
- lodging = 7 x 90 = 630.00; weekly discount 8% gives 579.60
- cleaning = 0.5 x 90 = 45.00
- service = 14% x (579.60 + 45.00) = 87.44
- total = 712.04 for the party; per person 356.02; per person per night 50.86.

**Data behind it.** `dest.accommodation` (`beds`, `q`, `captured`, `supply`) baked into the first paint, plus the stays wire per country (month curves, weekend and peak factors, single ratio), loaded by `staysData.js`. See Stays below.

**Where it lives.** `continent-app/src/lib/stayPrice.js` (`bedPrice`, `tiersAt`, `monthRates`, `cheapestMonths`, `seasonCurve`), `continent-app/src/lib/costIndex.js` (`stayAtTier`, `countryStayMedians`, `costRow`).

**Limits.** The scrape prices an entire place for two only, so groups book several two person places. 173,754 Booking hotel rows have no star class and price no tier; the owner chose to leave them out (2026-11-12, T1021-c). 515 places have no scrape (T1021-d). Peak windows are Viantra estimates; the pipeline measures single days (T690-c). Hostelworld prices may leave out city tax (T643-c).

---

### The day price and the five price bands

**What it does.** The headline figure on cards and pins: what one day at a place costs one person, bed plus food and drink (plus local transport once a place has a fare). A five step word (Very cheap to Very pricey) sits beside it.

**How it works.**
1. `priceDay(dest, req)` returns one line per item: `bed`, `food`, `transport`, `car`, `activities`, `events`, each with `status` (`included`, `optional`, `not_included`, `excluded`), `eur` per person per day in whole cents, and `quality` (`live`, `measured`, `modelled`, `missing`).
2. `dayEur` = the sum of included lines. If any included line has no price, the day is unpriced (rule 8: never counted as zero).
3. Included by default: bed and food, and local transport when a fare exists. Car hire is never in the day (driving on Explore means your own car, priced as the way there). Activities and events are optional and off.
4. So for any stay: total = dayEur x seats x nights.
5. Bands use fixed euro cut points per person per day (`bands.cuts`): day 65 / 80 / 100 / 125, stay 22 / 30 / 40 / 55, food 40 / 50 / 62 / 78. Below the first cut is band 0, at or above the last is band 4. Words: Very cheap, Cheap, Mid-priced, Pricey, Very pricey (`cost.band0` to `cost.band4`).
6. The cuts scale with the lifestyle and stay tier, so a Backpacker does not see all of Europe as cheap:
   - food scale = refDayFood(lifestyle) / refDayFood(Easygoing), at the frozen `bands.ref_prices`
   - stay scale = `bands.ref_stay[tier]` / `bands.ref_stay.home` (31.25)
   - day scale = the two blended by food's default share, food ref / (food ref + 31.25)
   - each scale is clamped to `bands.scale_clamp` = 0.25 to 4.

Worked example: Easygoing, entire place, bed 50.86 + food 53.58 = day EUR 104.44. Scale is 1. 104.44 is at least 100 and under 125, so band 3, "Pricey".

**Explore cards, rows and the receipt (G12, D10, explore polish 2026-11-18, place prices decision 2026-11-19).** Each card and list row says one figure with its basis, and one tap opens the receipt that adds it up.
1. The figure carries its unit: "€149 /day" a person (`card.perDay`), or "€298 /day for 2" for the whole group (`card.perDayGroup`), never "total". The group figure is a day for everyone (day x seats), not the stay that the total view multiplies by nights. Its spoken name says "a person a day, bed and food".
2. Card (option A, `PlaceFigure` in `browse/explore/HouseParts.jsx`, every rail and the list): under the photo the name and Score, the flag and country, and at the card's foot the figure (20 px, 800) with its basis right under it ("for 2, 7 nights", "a day, each", from Settings through `priceFigure`), one unit (Explore clean 2026-11-20: a short name no longer leaves a gap between figure and basis; the strip's room for long names sits above the figure, so figures line up across a rail). No wagons, chips, bars or insight on the card, and no "+". The text is one button that opens the receipt. The list row keeps its denser layout with the same figure and basis as one button; on a phone its region has its own line and the figure the line under it, and nothing in it is cut. `scripts/verify_rail_cards.mjs` checks the basis is within 8 px under the figure on every rail card, the figures' line, no "+", no cut text and nothing teal, in six languages at 360 to 1440.
3. The figure and the receipt read the same `priceFigure` and `grandTotal` in every basis (a person or the group, a day or the trip), so the card and the receipt total never differ.
4. The list notes moved off the row ("Local transport: not yet measured", the thin bed note): the receipt is one tap away.
5. The receipt (`components/price/PriceSheet.jsx`, one copy mounted in `App.jsx`, opened through `priceSheetStore.js`; lines from `lib/price/priceSheet.js` `receiptLines`) is one sheet with no tabs. On a phone the shared bottom sheet, modal and full width; from 769 px a non-modal popover hung off the tapped figure. Escape and a press outside close it and focus goes back. Head: the place name and country, close. Then the total in the card's basis and, only when the place is 10% or more off the style's usual day (`styleDay`, `dayInsight`), one line such as "€22 a day under your usual".
6. Chips under the total are the settings that make the figure, each a button with a chevron: the style (heart, opens the Style Studio), start, when, way and how prices read (open Settings at that step; on a desktop the docked panel, non-modal). The receipt steps away while they are open and comes back when they close, its figures already new (`AwayWatch`).
7. Rows: Bed (tier, amount, a night under it), Food and drink (eating style, amount, a day), the way there (mode and hours or the plane, amount; when the price chain stepped past a dated fare, its words instead: "Typical for this route", "Estimated, by train" (bus, car) or "Way there not priced yet", `wayLegNote`). The total carries no "+". Each row has a house icon in one tile, tinted from its cost colour (bed umber, food beige, way paper with an umber edge). A row opens in place to its lever: the bed tiers with this place's night price, the eating styles with its day price, the other ways with price and hours (the plane opens the flights screen). A pick changes this trip only (the hold in the store); the style stays. Then the Total line and one action, Plan this trip. No explaining sentences, no "Change your stay settings", no local transport row.
8. The flights screen (`components/price/FlightTab.jsx`, loaded on first open; rules in `lib/flights/fareDays.js`, state in `components/price/useFlightTab.js`, styles `styles/87-flights-screen.css`; G12 D10, decision 2026-11-19) is a look-around: what the traveller picks changes the screen, never the row or the trip. The shell titles it "Flights to {place}"; the screen draws no title. Every figure is a person's, whatever Settings says. Top to bottom: the return a person, the cards' own way figure until another flight is picked (a typical one says so behind the info button, owner 2026-11-20, never as a line; with a bag, "€75 flights + €30 bags (our estimate)" under it when the parts make the figure); the two legs as a switch of two plates (fare, date, airline badge, times); "Cheapest flight by day", one bar per day with a fresh swept fare, in date order, a break mark where more than 7 days lie between two bars (`stripColumns`), the cheapest in saffron, the shown day in umber, no rings and no unchecked days (a swept empty day may come from a direct-only search, so only the live list says there is no flight); "Flights on {date}": every flight of the day from `/api/flights` (up to 60, `LIVE_MAX`; the sweep keeps 12), sorted on the fare it shows (`flightRows` `by: 'fare'`), first 10 then "Show all {n}", each row the airline badge, the times, name, length and stops, the fare and "Cheapest" on the lowest; skeleton rows while it loads; a failed request (`loadDay` in `lib/flights/useLiveFlights.js`) is retried once after 1.5 s (a 429 only when its retry-after is 5 s or less), then says "Google Flights did not answer this time." with Try again; home airport chips; the bag and baby notes. The main button is "Book on Google Flights" for the pair on screen, with an info button beside it that opens "Price from Google Flights, checked {date}. It may change."; "Change airport or dates" opens Settings at Start. The airline badge (`AirlineMark`) is the IATA code on the airline's colour (`lib/flights/airlineColours.js`, 4.5:1 checked, house umber for an unknown code) with the logo from `data/airlines/{code}.png` laid over it once it loads. `npm run dev` passes `/api/flights` to production (`FLIGHTS_PROXY` to choose another). A train, bus or car way shows that way's figure and basis instead, and "Change how you get there" opens the Style Studio at how you get there (step 3).
9. What is live search: only "Flights on {date}". It asks `/api/flights` (the planner's Change flight endpoint) for the selected leg and day, 400 ms after the last tap and only while the screen is shown, so swiping the strip does not spend the limit of 20 uncached searches a minute per address; a failure is retried once and then offers Try again, and the pair and strip stay. Everything else (the pair, the bars, the airport chips) comes from sweep files already loaded, with no network. The sweep files live on the data host, which answers CORS for the production origin only: a localhost build reads them only through a proxy or a test route (fix round 2026-11-20), so "No flight checked yet" on localhost is not a data gap.

**Data behind it.** `bands.cuts`, `bands.ref_prices`, `bands.ref_stay`, `bands.scale_clamp` (frozen 2026-09-14, review 2026-12-31). The flights screen: the flight sweep files (`data.flights`, `data.flightsBy`) and `/api/flights`.

**Where it lives.** `continent-app/src/lib/price/priceDay.js`, `continent-app/src/lib/costIndex.js` (`bandFor`, `bandPos`, `bandScale`), `continent-app/src/lib/price/display.js`. Explore rows and the sheet: `continent-app/src/lib/price/rowFigures.js`, `continent-app/src/lib/price/priceSheet.js`, `continent-app/src/browse/explore/HouseParts.jsx` (`RowFormation`), `continent-app/src/components/price/`, `continent-app/src/lib/flights/fareDays.js`. Tests: `continent-app/tests/rowFigures.test.mjs`, `continent-app/tests/priceSheet.test.mjs`, `continent-app/tests/fareDays.test.mjs`, `continent-app/tests/hs-explore-parts.test.mjs`.

**Limits.** The cuts are frozen and due a re-cut (T514-a, T534-a); food model v2 moved day bands cheaper. Local transport is in the code but 0 of 3,868 places have a fare, so the line is always missing today (T714-b). The flights screen's home airport chips, its ground way view with the plane off and reduced motion were not seen in a browser (run `.work/2026-11-17-explore-polish/`). The day bars show only fresh checked days; further ahead the sweep checks about one day a week, so long stretches show as a break mark. A prune once deleted most airline logos on R2 (before `airlines` joined `OTHER_WRITERS` in `scripts/r2/push-data.mjs`); on 2026-11-20 the 10 codes sampled (U2, SN, VY, LX, AZ, KL, FR, KM, W6, 1R) were back, and the badge stands in for any that is missing.

---

### Local transport

**What it does.** Adds the cost of getting around town (metro, bus or tram rides, or a day pass) to the day price once a place has a fare.

**How it works.**
1. Reads `dest.local_transport.fare` (`ride_eur`, `day_pass_eur`, `currency`, `source`, `date`, `quality`). Only euro fares count.
2. Rides per day by place class (`transport.rides_per_day`): metro 3, city 2, town 1, village 1, area 1.
3. Adult day = min(ride_eur x rides, day_pass_eur); either alone if only one exists.
4. Per seat = adult day x ticket share (children 0.5).
5. No fare means the line is `missing` and the day is bed and food only.

**Data behind it.** `local_transport.fare` on each destination. No pipeline layer writes it yet.

**Where it lives.** `continent-app/src/lib/price/priceDay.js` (`transportLine`).

**Limits.** No place has a fare (T714-b, owner to choose a source). The receipt still labels the days line "Food and drink" (T714-d).

---

### Activities and things to do

**What it does.** On the place page's calculator you can switch on things to do that have a known entry price; the total grows by that price for each person.

**How it works.**
1. A price record is `{ value, unit, currency, source, date, quality }` (`doPrice.js`).
2. Only euro records count; other currencies are not converted.
3. A zero shows "Free" only for sights, beaches and activities; elsewhere a zero shows nothing. An unknown price shows a placeholder, never a number.
4. In `quoteNights`, switched on activities add `sum(eur) x people`. Off by default.

**Data behind it.** Pipeline price records from `harvest_poi_fees.py` (`price`, OSM charge tags) and `harvest_lift_hours.py` (`lift.fare`).

**Where it lives.** `continent-app/src/lib/price/doPrice.js`, `continent-app/src/lib/price/nights.js`, `continent-app/src/browse/DestPriceCard.jsx`.

**Limits.** Only OSM tagged prices exist; lidos, ferries and entry tickets show placeholders (T701-a). The switches were not seen with data in a browser (T715-a). Events have no price data at all.

---

### Destination price card ("What a day costs")

**What it does.** On a place page, a card shows what a day costs a person, split into bed and food, then the trip at your dates and party: nights, flights with the airline, and the total for everyone. You can change dates and travellers on the card, open the Style Studio at where you sleep and eat, add your own fare, or start planning.

**How it works.**
1. The day figure is the same engine row as the Explore card (`priceDay`), shown inside a half arc that draws the day's split.
2. `quoteNights(costRow, nights, people, fare, carta, activities, way)` builds the receipt lines:
   - way there: a picked train, bus or car (`way.total`), else a typed fare (`fare.costTotal`), else Viantra's swept return flight (`carta.total`)
   - stay = bed per person per day x nights x people (unless excluded)
   - food = food per person per day x nights x people (unless excluded)
   - car and local transport lines when included
   - activities = sum x people
3. Each line is rounded to cents; the total is the sum of the rounded lines, so it adds up on screen. `each` = total / people when more than one.
4. The flight comes from `flightLegs` on the request's date mode (see Flights) and `flightQuote` with the party and the bag.
5. Dates and travellers are the app's own state, so a change here moves every card and pin.
6. Returns nothing when the bed or food figure is missing.
7. Honest gaps (T1075): a part with no figure yet gets its own row, "Not yet measured" (`price.notMeasured`), under the lines and above the total, never a zero and never padded into the total. Today that is local transport, until a place has a fare (`unmeasuredParts` in `lib/price/display.js`). A bed priced from `stay.thin_obs` = 2 scraped properties or fewer shows "Few listings measured" (`price.bedThin`) under its figure; the figure itself is unchanged (`bedIsThin`). The count is the wire's `src[tier].n`. 8. One rule, one component (T1114, D10, owner decision 2 of 2026-11-05): `priceNotes(row | rows)` in `lib/price/notes.js` decides when the notes show (a thin bed, a part with no figure) and `components/PriceNotes.jsx` draws them (`ThinBedNote`, `NotMeasuredValue`, and `PriceNotes`, a quiet caption line). The destination price card, the trip page cost card (merged over every stop's row, once each), the Plan day receipt, and the Ask place card use them (the Explore list, rails and grid cards dropped them on 2026-11-18: the price sheet says the same one tap away): "Bed price: few listings measured" and "Local transport: not yet measured" (`price.noteBed`, `price.noteMissing`). The notes carry their own classes, never `.not-yet`, so the destination page's rule that hides empty slots (2026-10-30) gives way for price parts only. A row with no engine lines says nothing. No figure or total moves.

Worked example: bed 50.86, food 53.58, 7 nights, 2 people, a swept return of EUR 276 for both (two legs at 49 + cabin bag 20 per seat, see Flights):
- flight 276.00
- stay 50.86 x 7 x 2 = 712.04
- food 53.58 x 7 x 2 = 750.12
- total 1,738.16; each 869.08.

**Data behind it.** The cost row, the home airport's swept flight file, the typed fare (stored by `firstRun.js` `readOwnFare` / `writeOwnFare`).

**Where it lives.** `continent-app/src/browse/DestPriceCard.jsx`, `continent-app/src/lib/price/nights.js`, `continent-app/src/lib/price/flight.js`, `continent-app/src/components/CostCardKit.jsx`, `continent-app/src/browse/placeWays.js`. Latest report: `T1019`.

**Limits.** With Viantra's default dates the card prices the year's cheapest return while its pill shows the default dates (T1019-a). `verify_destination_page.mjs` still reads removed class names (T1019-c). The same leg pairing exists twice (T1019-d).

---

### Trip total (planner)

**What it does.** For a planned trip with one or more stops, adds up everything: flights or the drive, the way to your home airport, airport transfers, travel between stops, a hire car, day trips, beds and days. It shows four tiles that always sum to the total.

**How it works.**
1. `quoteTrip(state, { data })` takes the planner state. Party: adults (12+), children (3 to 11), babies (0 to 2), capped by `party.limits`.
2. Each stop is `quoteStay`: the day price at that stop's own dates, so `accomTotal = bed x nights x seats` and `groundTotal = (food + local transport) x nights x seats`. A stop may have its own stay tier. A bed you typed as paid replaces Viantra's bed for that stop.
3. Parts (all rounded to cents):
   - `travel`: what you typed for getting there and home
   - `flights`: Viantra's flight each way you did not type, bags and baby lap fees included
   - `airport`: home to the airport and back, only when you set an airport reach and a leg is priced
   - `transfers`: runway to bed and back, plus a named arrival to the first stop
   - `drive`: your own car there and home (half the round trip each way)
   - `between`: travel between stops
   - `car`: hire car, its parking and local driving (R4), plus vignettes
   - `daytrips`: there and back for each day trip
   - `beds`, `days`
4. `grandTotal` = sum of parts; `perPerson` = grandTotal / (adults + children).
5. Tiles (`costTiles`): Flights or Driving (`travel`, `flights`, `airport`, plus `drive` when driving), Getting around (`transfers`, `between`, `car`, `daytrips`, plus `drive` when flying), Stay (`beds`), Food (`days`). A way with no price says so (`missing`), a tile with nothing says it is not needed rather than EUR 0.
6. Public modes (train, bus, ferry) between stops are scaled by the ticket share; cars and taxis are not.

Worked example: one stop, 2 adults, 7 nights, entire place, Easygoing, flights 276, no airport reach set, flown straight in:
- flights 276.00, beds 712.04, days 750.12
- grand total 1,738.16; per person 869.08.

**Data behind it.** Destinations, `meta.car_model`, the swept flight files, live flight answers, `meta.home_airports`.

**Where it lives.** `continent-app/src/lib/price/trip.js`, `continent-app/src/lib/price/stay.js`, `continent-app/src/lib/price/tiles.js`, `continent-app/src/lib/tripTotal.js`, `continent-app/src/lib/transport.js`.

**Limits.** My trips prices a saved trip with its saved stay and Lifestyle while the planner uses the app's settings (T703-a, owner). The trip page's legs still come from the wire budget, not the engine (T710-a). Inline numbers in `transport.js` (taxi and transfer speeds) are not yet in `pricing.json` (T690-d).

---

### The buffer (Ask budget search)

**What it does.** When you ask "we have EUR 1,500 for five days, where can we go", Viantra adds a safety margin on top of the priced parts and says whether each place fits, is tight or is over.

**How it works.**
1. Each place is priced with `quoteTrip` for a one stop trip: beds, days and, when flying, the swept return flight plus airport transfers. Parts are rounded to whole euros.
2. `core = beds + days + there`.
3. `buffer = round(core x q.buffer)`. Default `BUFFER_DEFAULT` = 0.10 (10%); allowed steps `BUFFER_STEPS` = 0, 0.05, 0.10, 0.15, 0.20.
4. `total = core + buffer`.
5. Verdict: fits if total is at most the budget; tight if the buffer is on and core alone fits; else over.
6. `dayPp = (beds + days) / people / nights`, without the buffer and the flight.

Worked example: core 1,738, buffer 10% = 174, total 1,912. Budget 1,800: core fits, total does not, so "tight".

**Data behind it.** As the trip total. The buffer constants are in code, not in `pricing.json`.

**Where it lives.** `continent-app/src/lib/budgetSearch.js`, used by `continent-app/src/lib/ask/compose.js`, `continent-app/src/lib/ask/rank.js`, `continent-app/src/browse/AskSearchFull.jsx`.

**Limits.** Getting there by car, train or bus, local transport and tickets are not priced in the budget search; they show as lines without an amount. The buffer is not a golden test cell yet (T711-a). The buffer applies only here, not to the planner or place card totals.

---

### Money formatting

**What it does.** Every euro on screen is written one way, in the reader's language. Estimates look the same as any other figure.

**How it works.**
1. `formatMoney(value, { precision, locale, missing })` uses `Intl.NumberFormat` with currency EUR.
2. `precision: 'whole'` (default) rounds with `Math.round` and shows no decimals: cards, pins, lists, filters. `'cents'` shows two decimals: receipts, totals, ledgers, pass prices, exports.
3. The locale decides symbol position and digit grouping ("€1,268" in English, "1.268 €" in German). Falls back to `en-GB` if the locale fails.
4. A non finite value prints `missing` (default "-"), so "€NaN" never shows.
5. No tilde: since 2026-10-24 (price plan rule 2) `formatApprox` and `formatEst` return the plain figure. Whether a price is live, measured or modelled is stored with it and shown only in the internal view.
6. Ranges use the house join "€40 to €60" (`formatMoneyRange`).
7. i18n strings never hold a euro sign; templates take a formatted figure.

**Data behind it.** None.

**Where it lives.** `continent-app/src/lib/money.js`, `continent-app/src/lib/format.js`.

**Limits.** The bag fee comment in `bagFees.js` still describes a "~€25 est." display that the rule has since removed. The OG card and the prerendered cost, days and receipt pages print no bed or food source line (owner decision T689-a, 2026-11-12, as in the app): only the credits and, where a figure is an estimate, a tilde with one line saying so.

---

### Food and drink prices (pipeline) and the Eat and drink section

**What it does.** Gives every place its own prices for a dinner, a casual meal, fast food, a beer, a cocktail, a coffee, a day of groceries and a club entry. The place page turns them into a "price feel": how dear eating out is here, and which things are cheaper or dearer than usual.

**How it works (pipeline, `apply_food_prices.py`, model `carta_food_v2`).**
1. price = country base x local tilt.
2. Country base per item per month: a measured June 2026 country basket (24 countries), or Europe reference x the Eurostat price level of the item's category, or a blend with what measured cities imply, or the legacy June basket where Eurostat has no level (microstates, Moldova).
3. Rolled forward by the local currency HICP index of the category (ECOICOP 2) to the latest month, through the monthly exchange rate.
4. Local tilt, each factor capped, product capped to 0.80 to 1.60:
   - income: (NUTS3 income per head / country income per head) ^ e, ratio clipped 0.6 to 2.0; e = 0.15 eating out, 0.08 chains, 0.05 groceries
   - tourism: hand set premium where set; else +8% eating out in the top 5% of NUTS3 regions by tourist nights per km2, +4% in the top 15%
   - size: eating out +6% at 1M people or more, +3% at 300k or more, minus 4% under 5k; groceries +3% under 5k
   - receipts (groceries only): weighted median of Open Prices matched products within 15 km, shrunk toward 1 by n / (n + 80), needs n of 40 or more
5. A place within 15 km of one of 22 measured cities takes that city's basket, rolled forward, with no tilt (level `city`).
6. Level is `city`, `region` or `country`. Publish gate (`gate.food`): a country's median basket may move at most 25% against the current wire unless explained in `pipeline/stays/gate_explain.json`.
7. Idempotent: computed from caches only; `--restore` puts back the June 2026 baskets.

**How it works (price feel, `priceFeel` in `costIndex.js`).**
1. Each priced item is compared with the frozen catalogue median (`bands.ref_prices`): `ratio = price / median - 1`.
2. More than `bands.feel.gap` = 10% off counts as cheaper or dearer than usual. At most `rows` = 4 such items are drawn, furthest first. Items within 10% are listed once as "About usual".
3. A bar fills its half width at `reach` = 50% off the norm.
4. With fewer than `min_items` = 3 priced items, only the verdict shows.
5. The verdict is the food band word (Very cheap to Very pricey) and a pin on the five step scale at the traveller's lifestyle.

**Data behind it.** `dest.costs` in `app_data.json`; inputs `cache/food_price_inputs.json`, `cache/costs.json`, `cache/nuts3_2021.geojson`, `cache/eurostat_nights_nuts3.json`. Task `python run_pipeline.py --only food` (monthly; runs `harvest_food_prices.py` then `apply_food_prices.py`; Eurostat publishes around the 17th). Sources: Eurostat price levels and HICP, Open Prices.

**Where it lives.** `pipeline/apply_food_prices.py`, `pipeline/harvest_food_prices.py`, `continent-app/src/browse/DestFood.jsx`, `continent-app/src/lib/costIndex.js`. Latest report: `T1018`.

**Limits.** The feel compares with the Europe norm only, not your home town (T1018-d). An item cut by the four row cap shows in no group (T1018-c). The old FoodFold in `DestFood.jsx` has no caller (T1018-a).

---

### Stays: the Booking and Hostelworld scrape

**What it does.** Gives each place measured bed prices per stay type, how prices move through the year, and how much dearer weekends are. These feed every bed price in the app.

**How it works.**
1. The owner's laptop scrapes Booking.com and Hostelworld (Booking blocks datacenter addresses). One plain browser tab, 3 to 6 seconds between pages, cookie banner declined, a 403, 429 or challenge stops that source for 20 hours. No proxies and no CAPTCHA solving. Planned twice a year (March and September): Task Scheduler starts `CartaStaysBooking` and `CartaStaysHostelworld` (`scripts/stays_scrape.bat booking` and `hostelworld`) every hour in those two months only; a start never overlaps a running one, works at most 6 hours, tags the run with its month (`2027-03`) and resumes that plan from `cache/stays/journal_scrape.sqlite`. Once every town and date of the month's plan is done, the remaining starts read 0 pages, which is not a block. The box also scrapes Hostelworld in those months (`carta-stays-scrape.timer`); which one keeps doing it is open in ROADMAP I16.
2. Booking: per place and probe date, one search for 2 adults (25 to 50 cards with price, star class, unit) and one hostel search for 1 adult; extra star class searches on the first date. Lean mode uses 6 probe dates (January, March, May, August and October Tuesdays, one May Friday).
3. Hostelworld: the city list for 1 guest, "Dorms from" per bed and "Privates from". A private price per person is doubled to a room (`stays.model.hw_private_unit` = person, `hw_private_guests` = 2).
4. The laptop uploads `journal_scrape.sqlite` to a private R2 bucket. Each month the build box (`box_stays.py`) downloads it and runs `build_stays.py --gate`:
   - drops rows that break the contract (not EUR, not one night, wrong adults, no price, unknown unit), and observations older than `max_age_days` = 400
   - divides each property's prices by its own median; monthly medians of those ratios form the season curve, bounded `curve_min` 0.5 to `curve_max` 2.2; a price more than `outlier` = 2.5 times off is dropped; one vote per source
   - a month not scraped takes the nearest scraped month (season_q marks `m` measured, `f` filled)
   - weekend factor: Friday against the Tuesday of the same week, same property
   - hotel2 to hotel5 only where at least 2 hotels of that class were priced (`gate.stays.min_star_props`)
   - entire place: Booking apartments for two, as `bnb_home {"2": ...}`
   - a place the scrape did not reach gets no record
5. Gate (`gate.stays`): at most 5% rejected rows, 25% move per country and tier, 40% per destination, 2% coverage drop. A failed gate keeps the previous files live (exit 2).
6. On a pass the country files go to `data/stays-live/v1/` on R2. The app loads each country's file when needed; between the baked copy and the live copy, the newer `built` stamp wins, and URLs carry the build (`?b=`) so caches never serve an old build.

**Data behind it.** `r2:carta-stays-state/state/journal_scrape.sqlite`, `data/stays-live/v1/{cc}.json` and `manifest.json`; baked `dest.accommodation` in `app_data.json`. Task `python run_pipeline.py --only stays` (monthly, soft, needs the rclone `r2` remote). To bake a build into the app instead: `build_stays.py --gate`, then `apply_stays.py`.

**Where it lives.** `pipeline/stays/scrape_booking.py`, `pipeline/stays/scrape_hostelworld.py`, `pipeline/stays/build_stays.py`, `pipeline/stays/box_stays.py`, `pipeline/stays/apply_stays.py`, `continent-app/src/lib/staysData.js`, `continent-app/src/lib/stayPrice.js`. Owner steps: `docs/owner/stays-box.md`. Latest report: `T1021`.

**Scraper health (T1074).** `python scripts/stays_health.py` reads the `session:` lines of `logs/stays_<source>.log` and the scrape journal and writes `cache/stays/stays_health.json`: a yield alert when the latest run's prices per page fall below 70% of the median of the previous 7 runs (no verdict with fewer than 2 earlier runs), and a drift alert when a place's median price per bed kind moves more than 25% from the run before (at least 3 observations in each). Exit 0 clean, 1 alerts, 2 nothing readable. The Hostelworld "677 pages, 0 prices" sessions were villages with no Hostelworld list, not a parser fault; the session line now also counts `pages with no cards`. Booking has been paused since 30 October (blocked); it is left paused, with no evasion. Box steps: `docs/owner/scraper-health.md`.

**Limits.** The monthly box build is not switched on yet (T1021-a, owner). The licence ledger and attribution still credit Inside Airbnb, Xotelo and Eurostat for stays (T1021-e). The Hostelworld per person verdict rests on one signal (T643-a). 591 places carried a dorm rate over EUR 150 in an older wire (T692-b).

---

### Live stays (Xotelo, tonight's hotel prices)

**What it does.** Removed in T1074. Viantra was built to check tonight's hotel prices in the town through Xotelo and nudge a stay's bed price for festival or quiet weeks. The scrape only build (T1021) stopped writing the keys it needed, so it had been inert; the function, the app module, the `stay.live` rule and the test are deleted.

**What stays.** The bed price is the model from the scrape: `bedPrice` in `continent-app/src/lib/stayPrice.js`. A country's stays arriving still reprices screens, through `useStaysVersion`.

**Leftovers.** Removed in T1082: the `stay.live` strings in the six catalogues, `stayLive` in `costIndex.js`, the `live` bed quality in `priceDay.js`, `liveBed` (and the bed quote it alone read) in `AskTripCard.jsx`, and `xk` in `docs/SCHEMA.md`. The `live` quality stays for flights.

---

### Flight sweep (the Worker)

**What it does.** A background job checks Google Flights around the clock for every European route Viantra knows, and keeps the cheapest flight per route and day. The app reads these prices for cards, pins and trips.

**How it works.**
1. Route list: `pipeline/flights/build_routes.py` builds `data/flights/_routes.json` from Eurostat airport pair tables. A month counts when it had enough departures; a pair is kept when it counts in enough of the last twelve months; the return direction is filled in; routes outside Europe are dropped. Each route stores a month bitmask so the sweep skips off season months.
2. The Cloudflare Worker `flight-sweep` runs every minute (`* * * * *`) and publishes every 10 minutes (`*/10 * * * *`). It runs one search at a time (`PARALLEL` = 1) with a 300 to 900 ms gap, and starts no new search after 50 seconds.
3. Tiers (`plan.mjs`):
   - near: days 1, 5, 9, 13 ahead, each route every 3 days (`NEAR_CYCLE` 4,320 minutes)
   - far: weeks 3 to 26, one day a week; to day 104 each route every 2 weeks (`FAR_CYCLE` 20,160), the weeks after every 4 weeks, half of them on each far turn (D10, `FAST_UNTIL`, `SLOW_CYCLE`). The weekday follows the calendar week and moves on one day every second turn, so over 14 turns a week has had every weekday
   - dense (D10, 2026-11-26): the 400 busiest routes (`DENSE_ROUTES`, the `rank` in `_routes.json`: Eurostat passengers carried in the latest twelve months, busiest first) get every day: days 1 to 14 each near cycle and 15 to 104 each far cycle, one day a slot, so every day of the next 90 has a fare checked on that day; they skip their near and weekly far days there
   - box near days (D10): the box spends its idle time between late minutes on days 1 to 14 every day for the next 1,000 ranked routes (`BOX_DENSE_ROUTES`), each every 3 days, at the late tier's own 4 to 9 s spacing; the late tier always goes first
   - late: weeks 27 to 45, each route every 4 weeks, run on the Hetzner box and sent in through `/ingest`
   - find: Viantra airport pairs with no route, 21 days out, direct flights only, at least 150 km apart, each pair every 90 days (`FIND_CYCLE` 129,600)
4. A route's turn is its index modulo the cycle, in half minute slots: two per minute by day, none from 22:00 to 05:00 UTC (`NIGHT_SLOTS = 0`, N6, 2026-11-17; T1043 had one, half speed). The night searches nothing; the day minutes carry the whole cycle, about 24 searches a minute. D10 measured on the 10,094 routes: the Worker plans 25,503 searches a day (was 25,738) and at most 41 in a day minute (was 40); the box adds about 3,290 a day to its 6,649 late ones.
5. A route with no direct flight on 6 checks in a row is dormant (`DORMANT_AFTER`); only the find tier looks again.
6. Guard: the first refusal from Google stops the minute and pauses the sweep for 1 hour, doubling while refusals keep coming (reset after 2 hours quiet), at most 24 hours.
7. Publish gate (`gate.sweep`): a one way fare is dropped if it is 0 or less, or above max(250, 150 + 0.5 x km); with no distance known, above 1,500. Example: a 1,000 km route allows up to EUR 650.
8. Output per home airport, `data/flights/{IATA}.json`: `to` (way out) and `back` (way home) per airport per day: `[price, airline, dep, arr, stops, checked minute]`, price in EUR for one adult one way. A searched day with no flight is `null`.

**Data behind it.** D1 database `carta_flights`, R2 bucket `carta`, read at `data.carta-europetravel.com/data/flights/`. Route list task `python run_pipeline.py --only flight_routes` (monthly). Source: Google Flights pages, Eurostat (CC BY 4.0), OurAirports.

**Where it lives.** `continent-app/workers/flight-sweep/src/index.mjs`, `plan.mjs`, `publish.mjs`, `ingest.mjs`, `continent-app/workers/shared/flightSearch.mjs`, `pipeline/flights/build_routes.py`. Latest reports: `T1043`, T1042, T1020.

**Limits.** Google's terms do not allow automated reading; the owner accepted the risk (T518-c). Google refused the Worker every night, also at half speed (0 of 7 nights clean, three refusals a night), so since 2026-11-17 it does not search at night (N6). The late tier's first cycle is still being watched (T798-b). UK and Czech gaps were found (T915-a, T915-b). D10: the rank reaches the Worker with the next monthly route build (`flight_routes`); until then the dense tier has no routes and the sweep runs as before. The app keeps `flights.nearest_day_spread` at 4: the other routes still have one day a week from day 15 on, and the far weeks past day 104 are only within 4 days of a wanted day for 95% of days (measured, unchanged). Deploy and roll back: `docs/owner/flights-dense-deploy.md`.

---

### Flights and fares in the app (swept and live)

**What it does.** Shows a return flight from your home airport with the airline, times, the day it is for and when it was checked. The planner checks your exact days live; other screens use the sweep. You can also type a fare you paid.

**How it works.**
1. A leg is `{ date, price, airline, dep, arr, stops, checked, source }`, source `swept` or `live`.
2. Freshness (`flights.max_age_days`): a fare for a date up to 14 days ahead may be 5 days old; later dates 16 days; dates more than 90 days ahead 32 days (D10, was 181: the sweep checks the far weeks past day 104 every 4 weeks). Older fares are ignored, never shown as current.
3. Date modes (`flightLegs`):
   - exact: the swept day nearest each wanted day, within `flights.nearest_day_spread` = 4 days, the cheaper when two are equally near; the way home must be after the way out. The leg keeps its own date on screen.
   - month: the cheapest pair with the way out in that month and the way home in that month or the next, home after out; of equal prices the shorter trip.
   - any: the cheapest such pair over every month.
4. Live (`/api/flights?o=&d=&date=`): every flight that day from Google Flights, cheapest first, one adult, EUR. Up to 330 days ahead. Edge cache 1 hour, browser 10 minutes; the app shares an answer for 10 minutes. A failure answers 502 `{"error": "upstream"}` and the app uses the swept price; a miss in the edge cache is limited to 20 live searches a minute per address (429, T1079).
5. Picking a leg (`pickLeg`): the first live flight in the wanted hours and preferences, in rank order; else the swept one if it fits. Hours: morning 05 to 12, midday 12 to 17, evening 17 to 24. Preferences: direct only, depart after or before an hour.
5b. Trip dates and flight days agree (T855, 2026-11-26). In the trip finder a trip whose cheapest swept fare is on nearby days moves onto them: the same shift both ways first (`sweptShift`, nights kept, smallest shift, of two equal ones the cheaper pair), else the nearest legs when the last place can gain or lose at most 2 nights (`lib/recommend/flightDays.js` `movedOnto`); the trip is priced again on the new dates, so check-in is the day the flight lands and check-out the day the flight home leaves. Dates the traveller fixed (an exact date on When, something booked) never move: the nearest legs are taken with the way home never before check-out (`sweptFixedDates`), and the card says "Flight on {date}" (`tf.card.flightOn`). Opening a found trip looks its two exact days up live, 400 ms after it opens and never for list cards (`finderHooks.js` `useExactDayFlights`, `lib/flights/exactDay.js`); while that runs the line under the price says the fare is an estimate for its own day, on a failure (502, rate limit) it says which day the kept fare is for, and when the answers come the trip is priced again through `quoteTrip` (`repriceTrip` with the answers) and the line names the flight's like-for-like change (`receiptDiff`). On the trip page a held flight on a nearby day (`flightDate`) gives way to the live flight on the trip's own day as soon as that answer is in (`quoteTrip` `side`). Tests: `tests/flightsExactDay.test.mjs`, `tests/finderFlightHold.test.mjs`.
6. Ranks: `price` (cheapest first); `balanced` adds EUR 35 a stop and EUR 25 for an unsocial hour; `comfort` adds EUR 120 and EUR 70. Unsocial: departs before 07:00 or from 22:00, or lands before 06:30 or from 23:30.
7. Cost of a leg (`legCost`): fare x paying seats + bag fee x seats. Babies on a lap pay `party.baby_lap_fee_leg` (EUR 30) per leg in the planner.
8. Bag fees (`flights.bag_fees`, EUR per person per direction, read 2026-10-21): for example Ryanair (FR) cabin 20, checked 35; Wizz Air (W6) 25 / 35; easyJet (U2) 15 / 30; Vueling (VY) 18 / 25. Full service airlines (SN, KL, AF, LH, BA and others) include the cabin bag and charge 35 for a checked bag. An unknown airline adds 0 and the screen says bags may cost extra. Default bag `priority_10kg` is the cabin tier.
9. A typed fare (`FlightSheet`: airline, amount above 0 and up to 99,999, dates, origin) wins over Viantra's price. A flight the traveller booked is never replaced by Google's fare.
10. In the planner with an airport reach set, every ticked home airport is priced door to door (fare plus the way to the airport) and the cheapest whole wins; a pinned airport is kept; with no fare anywhere, the first airport the sweep covers.

Worked example: 2 adults, cabin bag, Ryanair EUR 49 out and EUR 49 back: each leg 49 x 2 + 20 x 2 = 138; return 276 for both, 138 per seat.

**Data behind it.** `data/flights/{IATA}.json` (sweep), `/api/flights` (live), `flights.bag_fees`, `flights.max_age_days`.

**Where it lives.** `continent-app/src/lib/flights/flights.js`, `bagFees.js`, `flightData.js`, `useLiveFlights.js`, `flightText.js`, `continent-app/src/lib/price/flight.js`, `continent-app/functions/api/flights.js`, `continent-app/src/components/FlightSheet.jsx`, `continent-app/src/components/flights/Flights.jsx`.

**Limits.** Explore cards and place pages still price from the one nearest origin; ticked airports only feed the finder and planner (T860-b). The bag table was not checked row by row (T517-a). The date mode on Explore was tested in node only because of CORS on localhost (T663-b).

---

### Airports in reach from home and the way to the airport

**What it does.** You say how far you would drive to an airport (1, 2 or 3 hours). Viantra ticks every airport the sweep covers inside that reach and adds the cost of getting to the airport and back to the trip.

**How it works.**
1. Drive estimate (`origins.airport_access`): road km = straight km x 1.3 (`road_factor`), at 85 km/h (`drive_kmh`). Reach choices `hours` = 1, 2, 3, default 2.
2. Every airport within the longest reach is listed nearest first. If none is covered by the sweep, the list runs out to the nearest covered one, so it is never empty.
3. A reach ticks every covered airport within those hours; with none inside, the nearest covered one.
4. Way to the airport and back (`accessCost`), the cheaper of:
   - car: per km = consumption 6.5 l/100 km x fuel EUR 1.81/l + toll 2.2/100 km; cars x road km x 2 + parking `parking_eur_per_day` = 12 x (nights + 1) x cars
   - public: fare per seat each way = min(60, max(10, 0.15 x straight km x 1.3)) (`ground.transfer_public`), x seats x ticket share x 2
5. Added only when the reach answer exists and a flight leg is priced or typed.

Worked example: an airport 100 road km away, 2 adults, 7 nights. Car: 0.1397 per km x 100 x 2 = 27.93, parking 12 x 8 = 96, total 123.93. Public: straight 76.9 km, fare max(10, 0.15 x 76.9 x 1.3) = 15.00, x 2 seats x 2 ways = 60.00. Public wins at EUR 60.

**Data behind it.** `meta.origins` (airports with coordinates), the sweep index for coverage, `meta.home_airports`.

**Where it lives.** `continent-app/src/lib/airportReach.js`, `continent-app/src/lib/price/trip.js`.

**Limits.** All figures are estimates, kept by decision on 2026-11-12 (T860-a): straight line times 1.3 at 85 km/h, parking EUR 12 a day.

---

### Trip footprint: CO2e beside the price (D22)

**What it does.** Beside the price of each way there (the place page's trip card) and each leg of the planner's Getting there step, Viantra shows "About N kg CO2e each", per person, with a link to the method. It is an estimate from published averages, never a measurement, and nothing is ranked or hidden by it.

**How it works.** `lib/footprint/footprint.js`, factors in `footprint.factors`:
1. Flight: straight line x `flight_uplift` 1.08 x `flight_short_g_pkm` 126 (up to `short_haul_max_km` 3700) or `flight_long_g_pkm` 117 g per passenger-km.
2. Train `train_g_pkm` 31, coach `coach_g_pkm` 39, ferry `ferry_g_pkm` 113 g per passenger-km, on the route km (a published leg's km, else the straight line x `ground_detour` 1.3).
3. Car: `car_g_km` 162 g per car-km, shared by the party (at most 5 seats).
4. A return journey doubles the one way. A mode or distance with no factor shows nothing, never a guess.

Worked example: 1000 km flight one way = 1000 x 1.08 x 126 / 1000 = 136.08 kg; return 272 kg. 400 km by train = 400 x 31 / 1000 = 12.4 kg.

**Data behind it.** UK DESNZ/DEFRA conversion factors (Open Government Licence v3.0), 2026 edition, radiative forcing included for flights. UK averages are a proxy for Europe; European rail is often lower.

**Where it lives.** `continent-app/src/lib/footprint/footprint.js`, `src/browse/DestPriceCard.jsx`, `src/planner/TravelLegsSection.jsx`; test `tests/footprint.test.mjs`.

**Limits.** Every factor was checked against the DESNZ 2026 flat file on 2026-11-12 (T1204-a: train 35 to 31 and car 170 to 162, which had been 2025 values); recheck with each June edition. Not counted: the airport transfer, hotel, activities.

---

### The way there: which mode a card opens on (D13)

**What it does.** Where Viantra prices several ways to reach a place (the place page's trip card, an Explore card under "any way", the Places list under "any way"), it opens on one. It used to open on the cheapest, which showed a car to Bergen or a 512 euro train to Taormina while flights existed (audit P-31). It now opens on the way that is sensible door to door; every way stays listed with its own price and the cheapest keeps its "Cheapest" mark.

**How it works.** `lib/wayChoice.js` `chooseWay`, numbers in `way.choice`:
1. Door-to-door hours, one way. A train, coach or car: the leg estimator's own hours (they already count stations, ferries and the town ends). A flight: the air time from the leg's clock times (or straight km / `plane_kmh` 750 + `plane_taxi_hours` 0.5), plus `plane_overhead_hours` 3 (to the home airport, check-in and security, out at the other end), plus the transfer from the landing airport (0 for a place with its own airport, the stored transfer for a gem, else `unknown_transfer_hours` 1).
2. Far means fly: when the straight line from the traveller's start to the place is at least `fly_km` 700 and a flight has a fare, the flight is the pick (reason `distance`), unless a ground way is both faster door to door and no dearer (reason `beats_flight`).
3. Near means time and money: otherwise the way with the lowest return price a person + `eur_per_hour` 15 x 2 x door-to-door hours wins (reason `time_cost`).
4. A flight without a fare is never a candidate. In the Places list (`price/compose.js`, any way) a route with no swept fare is priced only when nothing else reaches, as before (T511); it no longer wins as "cheapest" by leaving the flight out.
5. "Fastest" on the trip card is door to door too. When the card opens on a dearer way than the cheapest, one caption says why in hours (`destx.wayPickWhy`); it hides once the traveller picks a way.
6. A mode the traveller chose (the settings line) is always honoured. `fly_km` is also the planner prefill's distance (`gettingThere.js FLY_KM`).

Worked example: Brussels to Annecy (566 km), no fare. Train EUR 180 return, 7.0 h; coach EUR 93, 10.6 h; car EUR 103, 8.1 h. Scores: train 180 + 30 x 7.0 = 390; coach 93 + 30 x 10.6 = 411; car 103 + 30 x 8.1 = 346. The card opens on the car; the coach keeps "Cheapest".

**Data behind it.** The flight sweep (`data/flights/{IATA}.json`), the leg estimator (`lib/transport.js`), `transfer.transfer_minutes_one_way` on gems, `way.choice`.

**Where it lives.** `continent-app/src/lib/wayChoice.js`, `src/lib/travelWay.js` (`wayFor`), `src/browse/placeWays.js` (`waysThere`), `src/lib/price/compose.js`, `src/browse/DestPriceCard.jsx`; check `scripts/way_choice_pairs.mjs`, tests `tests/wayChoice.test.mjs`.

**Limits.** The 50-pair check (5 homes x 10 places) ran on fixture fares, a distance stand-in; the run on the real sweep is an owner step (T1100-a). The values in `way.choice` are estimates, kept by decision on 2026-11-12 until the T1100-a run says otherwise (T1100-b). Local clock times make a flight across a time zone read an hour off.

---

### Airport transfer per mode (airport to the place)

**What it does.** Tells you which airports serve a place, how long the transfer takes by car or public transport, and what the transfer costs your party, so a place without its own airport can still be flown to.

**How it works (pipeline, `airport_access.py`).**
1. Candidates: airports within `MAX_STRAIGHT_KM` = 110 km, nearest first, at most `MAX_AIRPORTS` = 4; the anchor airport is always kept.
2. Road option: straight km x 1.3 at 65 km/h, mode `car`, source `road_estimate`.
3. Public option only where a GTFS feed covers both ends: earliest arrival scan on a typical weekday, departures every 30 minutes from 07:00 to 21:00, median door to door time, capped at 240 minutes. Access legs: bus 25 km/h plus 8 minutes wait, walking 4.5 km/h under 1.2 km.
4. Headline mode: public transport if within 1.25 x the road time (`PT_SLACK`), else the road.
5. No data means no options; the app shows a placeholder.

**How it works (app).**
1. Plane reach: a place with no route of its own can use a served airport within `ground.plane_reach_km` = 200 km.
2. Last leg (`lastLegEstimate`): road km = straight x 1.3; minutes at 65 km/h; EUR per person one way = round(min(60, max(10, 0.15 x road km))). If the place needs a car, the hire drives it and the shuttle costs 0.
3. In the planner (`transferModesFromKm`):
   - public: the stored per person fare, else the transfer band; hours = km / 42 + 0.35
   - taxi: per cab of 4, max(14, 4 + 2.0 x km); only up to 90 km; 55 km/h
   - rental: fuel only, when the trip hires a car; 70 km/h
   - recommended: rental if hired, else public, else taxi. No public option where either end has poor transit.

Worked example: an airport 50 km straight from the town. Road 65 km, 60 minutes, fare max(10, 9.75) = EUR 10 per person each way; 2 people return = EUR 40.

**Data behind it.** `dest.airports[]` (`iata`, `straight_km`, `road_km`, `options`, `transfer_min`, `transfer_mode`, `transfer_source`). Task `python run_pipeline.py --only airports` (quarterly; runs `apply_airport_anchors.py --airports-only`). Feed: Trenord (Regione Lombardia open data, IODL 2.0).

**Where it lives.** `pipeline/airport_access.py`, `pipeline/apply_airport_anchors.py`, `continent-app/src/lib/runtime_pricing.js` (`airRoute`, `airportLastLeg`, `nearbyAirportIndex`), `continent-app/src/lib/transport.js` (`airportTransferOptions`, `transferModesFromKm`).

**Limits.** Public transport times exist for 83 places (Trenord only) and are upper bounds in Milan (T642-b). 264 airport tier places have no `airports[]` (T651-b). `apply_airport_anchors.py` steps 1 to 4 crash on current data; only `--airports-only` is safe (T640-d).

---

### Driving your own car: fuel and tolls

**What it does.** If you drive from home, Viantra prices fuel and tolls there and back for the cars your group fills, and shows the drive time. Islands and places beyond the driving limit are not drivable.

**How it works (`drivingEstimate`).**
1. Start: the town you named; else your home airport's town. Car mode waits for one of them.
2. Not drivable if `local_transport.road_connected` is false, or road km is over `max_drive_km` = 3,500.
3. road km = straight km (to the town centre, not the airport) x `road_detour_factor` 1.3; round trip = 2 x road km.
4. cars = ceil(group / 4).
5. fuel = cars x round trip km x 6.5 / 100 x fuel price; fuel price is the destination country's (`car.fuel_by_country`, e.g. NL 2.30, DE 1.96, ES 1.55) else 1.81.
6. tolls: when the drive starts within `car.toll_corridor_start_km` = 30 km of the pipeline's home point, the destination's corridor figure `driving_toll.total_rt_eur` x cars; otherwise the flat cars x round trip km / 100 x 2.2 (`toll_eur_per_100km`).
7. hours one way = road km / 90 (`avg_speed_kmh`).
8. In the planner, each way is half the round trip; vignettes for countries crossed by car legs come from `meta.car_model.toll_model.vignettes_eur`, times cars.
9. You can type your own figure for the drive; it replaces the estimate.

Worked example: 600 km straight, 2 people, flat toll, fuel 1.81. Road 780 km, round trip 1,560 km. Fuel 1,560 x 0.065 x 1.81 = 183.53. Tolls 15.6 x 2.2 = 34.32. Total 217.85 (108.93 each), 8.7 hours each way.

**Data behind it.** `meta.car_model` (from `pipeline/car_layer.py` `CAR_MODEL`, applied by `pipeline/apply_car_layer.py` inside task `transit_lines`), `dest.driving_toll` from `pipeline/toll_layer.py` and `pipeline/apply_toll_layer.py` (per country rates: distance tolls, vignettes, crossings such as Brenner and the Storebaelt and Oresund bridges; sources tolls.eu, autovig.eu, tollguru.com, asfinag.at, July 2026). Fuel from the EC Weekly Oil Bulletin of 1 June 2026 (EU) and globalpetrolprices.com (non EU). No `run_pipeline.py` task for the toll layer was found.

**Where it lives.** `continent-app/src/lib/runtime_pricing.js` (`drivingEstimate`, `driveOrigin`), `continent-app/src/lib/price/trip.js` (`driveLegs`, `vignettes`), `continent-app/src/lib/price/compose.js`.

**Limits.** Toll corridors are measured from Brussels only (T716-a). `car.model` and fuel are due review on 2026-11-24.

---

### Car hire

**What it does.** When you plan a trip with a hire car, or a place you fly to really needs one, Viantra adds a rental for the trip at that country's day rate and season.

**How it works (`rentalEstimate`).**
1. rate = `car.rental_by_country[iso2]` (e.g. PT 26, ES 30, IT 52, CH 69, IS 82) else `rental_eur_per_day_default` = 39.
2. Season: x `rental_seasonality[month]` of the start date (January 0.85 up to July and August 1.25); no date gives 1.
3. total = rate x days x cars; 7 days or more take 15% off (`rental_weekly_discount_pct`).
4. In the planner the hire is added only when transport is car hire; on Places only when the plane trip lands at a place with `car_needed`. Never in the day price.
5. With a hire the planner also adds parking and local driving (R4, `carLocalCost`, `car.local`), per car and per stop night: parking by place class (metro 25, city 15, town 8, village and area 0 EUR a night) and 40 km a day at the car's consumption and the country's fuel price. The stops' bus and metro fares leave the days (the request's `hire` flag; your own car on Explore or `owncar` is not a hire). Cars count babies (a car seat) in the hire and in the day's car line alike.

Worked example: Italy, 7 days in July, 2 people: 52 x 1.25 = 65 a day, x 7 = 455, minus 15% = 386.75 for one car.

**Data behind it.** `car.model`, `car.rental_by_country` (economy or compact rates from tripbudgetcalculator.com and Rick Steves 2026 midpoints at USD x 0.862).

**Where it lives.** `continent-app/src/lib/price/car.js`, `continent-app/src/lib/price/trip.js`, `continent-app/src/lib/price/compose.js`.

**Limits.** Owner confirmed the car reading on 2026-11-12 (T702-a). Several screens still read `car_needed` directly (T650-d).

---

### Train, bus and travel between places

**What it does.** Prices a train, coach, ferry or car journey from your home to a place, between stops of a trip, and for day trips, so you can compare it with flying.

**How it works.**
1. `resolveGroundFare`: a stored quote wins. Otherwise distance is the routed km, or straight km x 1.3.
2. Train: a calibrated fare where a cell exists (only Spain: base 3.03 + 0.064 per km, from a Renfe archive); else rate = average of the two countries' `railEur`, fare = max(4, rate x 40, rate x km) (`ground.overland_floors`).
3. Bus: rate = average `busEur`, fare = max(3, rate x km). A zero rate (Luxembourg's free transit) prices zero.
4. Sea crossings (`ground.sea_bands`): Channel train 0.26/km, floor 59, cap 220; bus 0.085/km, floor 29; car ferry 95. Irish Sea train 0.12/km, floor 45, cap 120; bus 0.08/km, floor 35; car ferry 130. Other island gaps are left unpriced.
5. Country profiles (`ground.country_profiles`) give rail quality (excellent to none), speeds and overhead hours, for example DE rail 110 km/h at 0.13/km, CH 0.28/km.
6. Public fares are scaled by the party's ticket share. In "any way" mode Places takes the cheapest of plane, car, train and bus that reaches.
7. Day trips cost twice the chosen one way.

**Data behind it.** `ground.*` rules in `pricing.json`; `ground.calibration` from `data/derived/ground_fare_calibration.json` (generated 2026-08-05).

**Where it lives.** `continent-app/src/lib/groundFares.js`, `continent-app/src/lib/countryTransport.js`, `continent-app/src/lib/transport.js` (`legTransportOptions`), `continent-app/src/lib/travelWay.js`, `continent-app/src/browse/placeWays.js`.

**Limits.** Calibration covers one cell (Spain, train) (T691-b). Rail time and fare are a straight line model (T102-a). The rail start is the airport city, not the home town (T102-c).

---

### Price map and price feel labels

**What it does.** Explore colours and labels places by how dear a day is (Very cheap to Very pricey), and the place page's Eat and drink says whether eating out is cheaper or dearer than usual.

**How it works.** Both come from the five fixed bands (see "The day price and the five price bands") and `priceFeel` (see "Food and drink prices"). There is no separate cheap / normal / pricey label set in code. "When to go" also reads stay prices: if the dearest scraped month is within 1.1 x the cheapest (`when.guide.stay_flat`), it says prices hardly change through the year; a month at 31 C or more with busy crowds is "hot and busy" (`when.guide.hot_c`).

**Data behind it.** `bands.cuts`, `bands.feel`, `when.guide` in `pricing.json`; `dest.costs`; stays month curves.

**Where it lives.** `continent-app/src/lib/costIndex.js`, `continent-app/src/browse/DestFood.jsx`, `continent-app/src/lib/whenGuide.js`. A separate "price map" view: Not found in code under that name beyond the Explore bands; `PRICEMAP_CHUNKS.md` is on the list of docs to distrust.

**Limits.** Price map phone INP was measured at 608 ms against a 200 ms target (T200-c). Comfort cut points in `whenGuide.js` are a hand copy of the pipeline's (T1022-b).

---

## Planning

Planning is everything that turns "I want to go somewhere" into a dated, priced trip with days: ready-made trips, the trip finder, the plan flow, the trip page and the day planner. Three AI helpers (plan-day, suggest-city, parse-booking) sit on top, and every one of them falls back to a non-AI path when it fails.

### Viantra's own trips (the curated journeys library)

**What it does.** A library of hand-written week-long trips in 15 styles (city, hiking, rail, beach week, culinary, cycling, hostel, cozy towns, road trip, winter sports, nature escape, water sports, trail running, pilgrim, island hopping). The traveller browses them on Plan under "Viantra's own trips", filters them, opens one to read the whole week day by day, and can switch to a shorter version. "Plan this trip" carries the trip's country into the planner.

**How it works.**
1. `pipeline/journeys/build_wire.py` reads the unified dataset (`Trips/carta-unified`, schema v2.0: one 7-day itinerary per record, all editorial) and writes three artifacts: an index of styles, one card file per style, one full file per trip.
2. The dataset has no photos, so the script takes one hero per trip and per style from the Wikipedia API (lead images that are Commons files), only from places the record names. A trip pinned to a gateway or capital never takes that pin's photo. Results are cached in `cache/journey_images.json`.
   Every hero clears `HERO_FLOOR = 1600` px on its long edge (the validator's `HERO_MIN_W`, spec B3) and ships at `HERO_W = 1920` (T1077). The script reads each photo's original size from the Commons API (cached in `cache/journey_image_sizes.json`). A photo whose original is too small is swapped for the trip's next unused candidate that clears the floor, then for a photo from one of its own places' articles whose file name carries the place's name (`cache/journey_gallery.json`); `HERO_FILE_PINS` holds the hand-picked ones. A photo between 1600 and 1919 px ships as the original file. The journey page gallery gets a srcset up to 1920 (`tripPhoto` in `lib/journeys.js`), so a phone loads 500 or 960.
3. Every shipped string goes through the house text rules: em and en dashes become a hyphen or a comma, `[VERIFY: ...]` markers are lifted.
4. `pipeline/journeys/sample_trips.py` adds five sample trips for the five newer styles (hostel, beach week, rail, pilgrim, island hopping). They carry `sample: true`, which keeps them out of the sitemap and prerender until the owner audits them.
5. In the app, `CartaTrips.jsx` lists the cards: in season this month first, then cheapest a person a day. Pages of `PAGE = 24` cards, an in-season band of `FEATURED = 8` when no filter is on. Filters: month, cost band, tags, style, country.
6. Short version (`lib/tripLength.js`): 4 days, or 3 when difficulty is 4 or 5 (`shortDayCount`). It is one unbroken run of days chosen by `dayScore` (named places, bold items, figures, day stats), ties go to the later run. Each budget line scales by days / 7 (`scaleBudget`); the per-day range stays the same.
7. `lib/journeyTrips.js` resolves a journey's towns to catalogue places (the best-rated place of that name in the trip's countries; a journey whose towns cannot be found is not offered). It fed the trip wizard's Trips step until the wizard was folded (G12 L14); Plan this trip and Search more's From Viantra row now place journeys through `lib/plan/seedWriters.js` `journeySeed` and `lib/recommend/moreSearch.js`.
8. Saved journeys are kept in `carta.savedJourneys.v1` (`lib/journeySaves.js`).

**Data behind it.** `continent-app/public/journeys/index.json`, `type/{slug}.json`, `journey/{id}.json`. Current index: `journeys_v1`, 258 trips, 15 types, generated 2026-10-15. Built by hand (`build_wire.py` is "Tier: Manual"), not on a schedule.

**Where it lives.** App: `continent-app/src/planner/flow/CartaTrips.jsx`, `continent-app/src/browse/JourneyPage.jsx`, `continent-app/src/browse/TripPlaceCard.jsx`, `continent-app/src/lib/journeys.js`, `continent-app/src/lib/tripLength.js`, `continent-app/src/lib/journeyTrips.js`. Pipeline: `pipeline/journeys/build_wire.py`, `pipeline/journeys/sample_trips.py`, `pipeline/journeys/credits.py`. Docs: `archive/execution-2026-11-11:archive/docs-2026-11/ITEM_PAGE_DATA_CONTRACT.md`. Latest: `T1030`.

**Limits.**
- Every curated trip is 7 days; the short version is derived, not authored. Getting to the start sits inside the transport line and scales with it, which understates a short trip.
- On 42 of 253 trips the budget line lows do not add up to the total low (row T173-f).
- 61 trips are still pinned at a capital in the shipped wire because the wire was not rebuilt after a fix (row T102-b).
- Journey GPX and route tracks are not built (rows T177-b, T206-f).
- Saved journeys are on the device only (row T831-a).

### Ready-made composed trips (the trips layer)

**What it does.** About four thousand generated 2 to 14 day trips across Europe, each one checked before it ships. Explore's itineraries list the ones for a country and a number of days, and each opens on its own page with stops, legs, day trips and photos; "Open in planner" hands it to Plan through `openPlan` (G12). The trip wizard's Trips step also listed them until the wizard was folded (G12 L14, 2026-11-25); no trip was lost, the layer is unchanged.

**How it works.**
1. `python run_pipeline.py trips` runs `pipeline/trips/build_trips.py` in three cached, deterministic stages: harvest, compose, export.
2. Harvest (`harvest_routes.py`) reads Wikivoyage: the "Go next" links as a graph of real onward journeys, the "Get in" section as a coarse mode check (rail, ferry, road), and itinerary articles as human routes to corroborate against. Only links, classes and coordinates are stored, never prose.
3. Compose (`compose_trips.py`) builds three shapes:
   - base: one bed, day trips out, `BASE_DAYS = [2, 3, 4, 5, 6]`
   - chain: two to five bases by train or coach, `CHAIN_DAYS = [4, 5, 6, 7, 8, 10, 12, 14]`
   - loop: a car route back to the start, `LOOP_DAYS = [6, 7, 8, 10, 12, 14]`
4. A base needs a bed price: `trip_model.per_person_night` reads `accommodation.beds` as half a three star room (then half a private, B&B or other hotel room, half a home for two, a dorm bed), the anchor `blog_drafts.day_eur` uses, and `accommodation.q` = `measured` earns the +0.3 for a town-level price. Until 2026-11-13 the model read the v17 `per_person_night_eur`, which `apply_stays.py` had removed, so every place failed and a run composed 0 trips.
   Key rules: a base needs a score of at least `MIN_BASE_SCORE = 6.2` (floor `THIN_BASE_SCORE = 4.2` for a country with fewer than 4 bases), a trip opens on a place scoring at least `MIN_SEED_SCORE = 7.2`, at least `MIN_NIGHTS_PER_BASE = 2`, bases at least `BASE_SEPARATION_KM = 55` apart, chain legs at most `CHAIN_MAX_LEG_H = 5.0` hours, loop legs at most `LOOP_MAX_LEG_H = 3.5` and on average `LOOP_MAX_DAILY_DRIVE_H = 2.6` a day. Chains use a beam search (`BEAM_WIDTH = 8`), and `KEEP_PER_CELL = 3` trips are kept per country, shape, length, scale and pace.
5. Three paces (relaxed, balanced, packed) change the shape, not a label: relaxed builds fewer bases with at least 3 nights each. Two scales: "icons" (metro and city seeds, `min_seed` 7.2) and "hidden" (town, village and area seeds, `min_seed` 6.6).
6. Day trips (`trip_model.py`): 12 to 150 km away (`DAYTRIP_MIN_KM`, `DAYTRIP_MAX_KM`), a door-to-door day of at most `DAY_LENGTH_H = 11.0` hours, at least `MIN_ON_SITE_H = 4.0` hours on site (5.0 by car), at most `MAX_DAYTRIPS_PER_BASE = 4`, spread at least `DAYTRIP_BEARING_SPREAD = 55` degrees apart. Legs use a Python port of the app's own transport estimator, so a trip and the planner agree on travel times.
7. Export (`export_trips.py`) runs 11 hard checks from `validate_trips.py` (stops, no repeats, nights, legs, loop closes, day trips, plan, enough to do, hero, images, cost). A failing trip is dropped and counted. Soft checks add a warning (`warned`) and trim the score. `top.json` keeps `TOP_PER_COUNTRY = 9` (at most 3 per pace, 6 per scale), `TOP_TOTAL = 400`. A full export that would keep less than `MIN_KEEP_SHARE = 0.5` of the trips on the wire refuses before it deletes a file (`--allow-shrink` for an intended cut); the task is soft, so the shipped trips stay and the run goes on.
8. In the app, Explore's itinerary list (`browse/destinations/ItineraryList.jsx`, `lib/trips.js` `rankTrips`) filters to the country and the traveller's days; `groupTripVariants` folds the same route at several lengths into one card with length chips.

**Data behind it.** `continent-app/public/trips/index.json`, `top.json`, `{CC}.json` (cards, about 600 bytes each), `trip/{id}.json` (about 12 KB). Current index: model `trips_v1`, 3,984 trips, 19 dropped, 43 countries, generated 2026-09-15. Inputs: `app_data/app_data.json`, `cache/wikivoyage.json`, `cache/trips/routes.json`, `cache/dest_pageviews.json`, `cache/eurostat_nights_nuts3.json`.

**Where it lives.** App: `continent-app/src/lib/trips.js`, `continent-app/src/browse/destinations/ItineraryList.jsx`, `continent-app/src/browse/TripPage.jsx` (the library trip page). Pipeline: `pipeline/trips/` (`build_trips.py`, `harvest_routes.py`, `compose_trips.py`, `trip_model.py`, `validate_trips.py`, `export_trips.py`, `trip_sources.py`). Docs: `archive/execution-2026-11-11:archive/docs-2026-11/trips_layer.md`.

**Limits.**
- Explore's own trip list in `DestinationsTab` still exists but no door leads to it since T1030, so since the wizard fold (G12 L14) the 3,984 trips are reached by search, a place's trips and shared links only. Not verified how often.
- Opening hours and live train timetables are not checked; legs are the estimator's figures.

### Trip finder ("Trips for you")

**What it does.** The traveller answers a short run of "Help me choose" questions, and Viantra builds and prices real candidate trips that fit: a country, one to three places, a gateway airport, a month and dates. Each card shows a total, a match figure, up to three reasons and one catch. The traveller can sort, filter, compare up to four side by side, pull levers (cheaper flight, eat in or out, one base or several), keep trips and watch their price, and share a shortlist to decide together.

**How it works.**
1. Questions (`flowGraph.js` `GUIDE`): shape, likes, weather, reach (how far), around (how they get around), avoid, budget, pick (question 7: which price lines Viantra may choose), how (whole trip or flights first), then the trips screen. There is no persona question: the personas follow from the other answers (`tripSettings.js` `tripPersonas`), and the trips screen shows no persona chip. Questions drop out when answers make them moot: reach goes when flights are booked or the way there is train or car, weather and reach go when places are named, likes goes when a town is named, around goes with their own car or a booked rental.
2. Candidates (`lib/recommend/candidates.js`, numbers in `continent-app/config/recommend.json`): up to `candidates.max = 24` trips, at least `min = 6`, from up to 8 countries and 12 places a country.
   - shapes: one place; "towns" (2 or 3 places, at least 3 nights each, 30 to 150 km apart); "road" (a hire car, at least 2 nights each, 40 to 250 km apart)
   - gateway: the airport of the first place with a swept fare from the origin (`nearKm: 150`, `nearMax: 3`)
   - dates: the setup dates, else `nights: 7` in the best month for the weather answer, starting on that month's cheapest week into the trip's gateway (`cheapestWeekIn` in `lib/flights/flights.js`: the swept flight out plus the flight home `nights` later that costs least a seat, over every home airport file; owner, 2026-11-27), or on a Saturday (`startWeekday: 6`) when no such pair is swept. The budget search (`priceForBudget` in `lib/budgetSearch.js`) does the same per place and returns the trip's `start`, `end` and `cheapestWeek` (warm 27 C, mild 21 C, snow 3 C day highs), looking 12 months ahead
   - named places: when the traveller named towns or countries, only those are used
   - countries: with the likes unanswered, the persona's trip types (`persona.types`, e.g. coast: beach, islands) rank the countries, else city, culture and food; with the shapes unanswered, the persona's shapes set the pace; a family keeps its family type with three likes (the third like gives way)
3. Pricing (`lib/recommend/trips.js`): each candidate is priced in full by one `quoteTrip` call, the same engine the planner uses, and cut into the slots of `config/slots.json`: flight, stay (private, home or hotel3 by the priority answer), food (cook, mix, out), local (public or car), activities (status `notYet`, never in a sum). The flight carries the traveller's bag when the caller passes `baggage` (`choices.baggage_key`), else the cabin bag. The total is the sum of slots that have a figure. Trip ids are a stable hash of country, places, gateway, nights and month, so the same answers give the same trips.
4. Ranking (`lib/recommend/rank.js`):
   - fit first: a trip qualifies when its strongest chosen like reads at least `mainLikeMin = 0.5` and there is no hard conflict (`hardConflicts: ["car"]`)
   - score = blend of answers and quality: `answers_w 0.6` x answers + `quality_w 0.4` x (place month score / 10); answers mixes the fit F with the persona fit P at `persona_w 0.25` (F counts as 0.5 when missing)
   - stay or move: the asked shape (or the persona's, when unasked) adds `shapeStep 0.04`; the priority price or comfort adds up to 0.03 to the cheapest or quickest trip and takes as much from the last (see "Personal match and For you")
   - one rule each (`lib/recommend/prefs.js`): heat is avoided when said or when the weather answer is mild; no car is "avoid a car" or getting around by public transport or taxis, and a no-car trip is priced with `transport: 'public'`, so no hop or day trip goes by car
   - budget sink: `sinkPer100 = 0.3` points (of 10) for each 100 euros over the typed budget
   - one budget basis (G12 lane L1, `lib/budgetBasis.js`): a trip budget is held against the whole trip a person, flight included; a day budget against bed plus days (food and drink, getting around town) a person a night, the basis of Explore's day price and of the trip page's `BudgetCard` (`planner/flow/budget.js`). Before G12 the finder multiplied a day budget by the nights and set it against the whole trip with its flight. The ruler is `{ eur, kind, delta }`; with a day budget and no quote the delta is null, so an unknown spend never reads as within budget. The card, the catch and the badge say "a day" for a day budget (`tf.card.overDay`, `tf.card.underDay`, `tf.budget.onDay`, `tf.catch.budgetDay`). Flight first (`doorTrips.flightRows`) drops a flight over a trip budget; a day budget only drops trips whose bed and days are over it.
   - the match badge is round(score x 100), capped at 99, shown only while it reads at least `show_min = 0.55` (`config/rating.json`)
5. Personas (`lib/recommend/persona.js`): ten ids (cities, hubtrips, outside, towns, coast, nature, hidden, slow, lively, mix), up to three picks, one may be "most you". Each place gets a persona fit from its features; `weight = 3` moves a place by up to 1.5 points.
6. Reasons and catch (`reasons.js`): at most 3 reasons, at most 2 from likes; a catch names a transfer over 120 minutes, a flight over 300 minutes, or a crowd tier of 2 or more.
7. List screen (`TripsForYou.jsx`): 6 cards a page (`PAGE = 6`), sorts match, cheapest, shortest, warmest, quietest; quick filters direct, within budget, quiet, warm (day high 25 C or more), one place. Since K1 step D, page 5, stage 3 (2026-11-29, the approved flow comp) the head is the title with its stroke and one answers card (`AssumptionBar summary`): the given answers as solid chips with the places and likes in words and the style switch, Viantra's guesses on a dashed line with Check (the walk), and an edit button that lists every answer, each reopening its question (the list's old chip row); the list has no More, its gear is the settings door. The sort is one segmented control (Best match, Cheapest, Quickest; a chosen Warmest or Quietest joins it) beside Filters, a sheet with the quick filters and the other two sorts, its badge counting what is on. The best pick is a photo with Best pick and the match on glass and the name on the fade, over a paper foot with the facts as icons and the figure; other cards are 4:5 tiles with the figure on a paper pill. The figure is what a day costs a person (the engine's day basis, `lib/budgetBasis.js` `tripSpendOn(trip, 'day')`: bed and the day's spend a night, read only when the bed and days are priced; `finderText.js` `dayPrice`), with the trip's total for the group as the smaller line; without it the card prints the trip total as before. The ranking moment's best card prints the same figure. The sort's segments stay on one line each; Filters drops under the sort when both do not fit, and rails rest on whole tiles (2, 3, then 4 across) and snap. The refine card is one glass card under the first trips, Save as travel style its follow-up line. Below 1024 px List and Map are one floating pill above the dock, right aligned (on a phone the best pick's figure stays left and its menu joins the heart on the photo, so the pill never rests on a price); from 1024 px the map is a sticky column from the top of the page, beside the title, the answers card, the sort and the list, with Hide map on it. The cheapest whole total gets a "best value" pin. From 1024 px a map stands beside the list. With no trips, it offers to widen the budget or the reach answer first. In the engine's own order (G12 lane R1, `lib/recommend/diversify.js`) rank 1 stays the pure best, labelled "Best pick for you" with two reasons, and the next five are picked greedily to differ: each slot takes the best `(1 - 0.3) x score - 0.3 x similarity` to what is already picked, where similarity is 0.5 for the same country, 0.25 for the same shape and 0.25 for the same price third (complete totals only; a total with a "Not yet" line has no band). Unqualified trips stay behind qualified ones; the rest of the list keeps the ranked order. Every card shows one reason. Measured on 8 real answer sets from Brussels (`scripts/perf/finder_diversity_G12.mjs`): no top 6 was one country before, but 3 to 4 countries with one at 33 to 50%; after, 6 countries in 6 of 8 sets (the other two had 4 and 6 before). Under those six (G12 lane R2, `lib/recommend/rows.js` `themedRows`) stand at most 4 themed rows from the trips already priced, no new pricing: Cheapest (complete totals only, so a total with a "Not yet" line never wins), Close by (door to door), Warm in <month> (a day high of 20 C or more) and Quiet (crowd tier 1 or less), chosen by the start (nothing known: Cheapest, Close by, Warm; a month or length: Cheapest, Close by, Quiet; a budget: Cheapest, Close by). A row shows only with at least 2 trips the six above do not already show; with a ceiling (`budget.mode 'cap'`) no row holds a trip over it. Each row is a sideways strip of up to 8 cards whose reason is the row's own ("€x less than your best pick" only when both totals are complete), with "All n" opening that sort on the full list, which stays below under "Keep looking". Rows show only in the engine's order with no quick filter and not on the phone map. On real data from Brussels (`scripts/perf/finder_rows_G12.mjs`) an open start gave Cheapest and Close by (4 trips each), a May start and a 900 euro ceiling gave none, because most totals there still have a "Not yet" line. A card opens the found trip (`FoundTripPage.jsx`, `#tf=<id>`). Since K1 step D, page 5, stage 4 (2026-11-29, the approved flow comp) it opens on the photo: on a phone the gallery fills the top under glass discs (back, and the heart, which moved there from the price card), the credit and position on glass at the photo's foot, and the head rises over it as a sheet (the name big, the match as a pill, country, when, nights, bases); from 769 px the name and meta lie on the big photo over the fade. The facts are highlight icons: a round paper disc, the value, the label as a plain line (the same facts, left out when the data has none). The price card puts the figure first: a small ink label with who the total is for, the group total huge (it still rolls only after the traveller's own swap, with its delta), a person's share, then every part always listed with its icon on a soft tile, its words (the pick, the airports) and its amount in whole euros or "Not yet" (since K1 reel tabs v2 the parts add up to the total with no Rounding line); a part with choices still opens its picker (`LinePicker`). The cost bar and the Breakdown fold are gone. The found trip carries the list's answers card (`AssumptionBar summary`; its edit button opens the trip settings, the old bar's More). A photo still loading is the shimmer and fades in; the fade and the white name paint only once the first photo is there. From 1024 px the photo and head share the main column with the price card sticky beside them from the top. Make it cheaper lists each lever as a card with its saving in terracotta. Up to 1023 px the total and Plan this trip sit in a glass bar pinned above the dock (the card's own button hides there); from 1024 px the card carries it. K1 reel tabs v2 (judgement trips 2): the way there is a fact under a plane with its minutes and direct or the stops (a car on a driving trip, `cardFacts`), never "door to door"; while a line is Not yet (public transport with no fare) the total reads "for 2, so far", never "all in" (`totalUnit`); a Cheaper ways row puts the saving alone on the right ("€144 less") and the lines it is on under the name. K1 reel tabs v2, plan commit 7 (round 5 of the comp, owner: "human, language, more custom"): Compare (`TripCompare.jsx`) has no table. The sheet title is one summary line that decides nothing ("Rome is quicker to reach and warmer. Salzburg and Hallstatt are cheaper."; a trip of more than one place is a joined name and takes the plural forms, the catalogs' `...Pl` keys chosen by `compareWords.js` `pluralKey`, in six languages, two trips only), the dates, nights and party, the trips as postcards (a tap on the photo leans to one: the tick, and the pinned pill "Plan {name}" plans it; the name opens the trip; Remove with three or four), then one plain sentence for each thing that differs, from `compareWords.js` `compareSays` over the trips' own figures (`cardView`, `compareRows`): the group price difference through `formatMoney`, the minutes there, the month's highs ("closer to the weather you asked for" only when the weather was answered), crowds, the traveller's matched likes, the fit, the budget and the nights. A sentence whose figure is missing on any trip is left out; a total with any line not priced yet (the flight, getting around, the bed or food) is never set against another: the price sentence and the summary's "cheaper" are held back and the sheet says so in words, and the postcard's total carries the same word as its trip page ("so far", "without the flight", `priceCard.js` `totalUnit`, which the list card and the best trip now read too, so no card says "all in" over a Not yet line); what every trip shares is said once. Since the judge's fifth round (2026-12-02): two totals closer than 2 % of the lower one (`compareWords.js` `SAME_PRICE_SHARE`, an owner call) read "about the same price"; when the nights differ the price sentence names them ("costs €x less for the two of you, with 5 nights against 7") and the summary does not call it cheaper; the nights are one sentence for the longer trip ("Rome gives you 2 more nights: 7 against 5"), and each postcard shows its dates and nights when the trips' dates differ; a party of two to four is said in words ("for the two of you", "For two", `finderText.js` `countWord`); the postcard's caption sits under the photo with no empty band, and the found trip's two price controls sit together. A tap on a sentence opens its figures (a column a trip, no table), and "All the figures" keeps every row of the old table in reach. Cheaper or dearer is said in words, never green or red; no rain days (not in the finder's data). Tests: `tests/compareWords.test.mjs`. Plan commit 8: the found trip's price has no card ground and two small controls, a day or the whole trip and a person or the group (`priceCard.js` `priceCardView`, the choice kept on the device under `viantra.foundPrice.v1`, whole trip for the group until changed; the pinned total stays the group's whole trip). The day is the engine's own day basis (`dayPrice`, `budgetBasis.js` `dayBasisSpend`: the bed and the days' spend a person a night, times the party for the group) and its two parts are the same quote parts (beds, days); the label says what the figure belongs to ("A day there, a person: the bed and food"); what is paid once (the way there, transfers, hops, a hire car) stands under "Once" and a line with no figure under "Not priced yet", out of every sum. Every view's parts add up to its figure (`wholeParts`, the leftover on the largest part), with no Rounding line and no price source line; the flight line carries the airline's own mark (`AirlineMark`). The per person line under the total is gone (the control shows it). Tests: `tests/priceCard.test.mjs`; `scripts/verify_plan_trips.mjs` checks both screens. Judgement plan A, part 4 (2026-12-02, the wait and the found trip matched to the approved picture): the wait has no dock below 1024 px, its three lines stand from the first frame and say "Flights from {city}", "A bed and food for two" and "One total for each trip" (the engine's own sentence stays each line's full name), the middle card falls back to the best trips when a run names no last priced trip, and no two cards show one trip or one photo. On a phone the found trip's photo is 238 px (`--found-photo-h`) with the sheet rising 40 px over it, so the figure and its parts are on the first screen; the name carries the stroke; the facts are solid house icons in sand discs with short labels ("12°, in January", "2 h 05, direct", "1 place", "Moderate, crowds"); the price rows are "Getting there, There and back", "The bed, 7 nights" and "Food, 7 days" (the days the engine prices food for, one a night), each with a solid mark, the pick itself (airline and times, bed type, how you eat) kept in the row's spoken name and one tap away; the two switches have no outline and sit at the row's two edges on a phone. A price row now opens its choices as a sheet over the trip (`SheetShell` with `LinePicker` as its body; the title is "Getting there" for the flight), no longer a page of its own: the pass (airline mark, codes, times, the town under a code where it is known, "for two, cabin bag in", Book), then one plain row "Other flights" with the most a live flight saves when one is cheaper; it opens the same tabs and rows, drawn as plain rows with a tick. The live check line and "could not load" are said inside that opened part only. "Use this flight" (and each picker's "Use this") shows once another choice is picked. Not drawn: the picture's "Fly from Charleroi" row, because the finder holds no fare from another home airport for one trip. `verify_plan_trips.mjs` checks all of it.
8. Compare (`compare.js`): up to `MAX_COMPARE = 4` trips; rows total, flight, stay, days, match, door to door, weather, crowds, budget. One best cell per row, never on a tie, a missing figure, or a total that leaves a slot out.
9. Levers (`recommend.json` `levers`): flight (cheapest, quickest, times), food (cook, mix, out), bases (one or several). A lever only switches an existing setting; the flight lever re-ranks by swept flights.
10. Kept trips (`kept.js`, `keptStore.js`): a snapshot of the card. "If it gets cheaper" looks the same flight up in the newest swept file and reports a drop of at least `dropMin = 10` euros a person.
11. Decide together (`together.js`): a shortlist of up to 8 trips and 8 people rides in a `#together=` link hash. Each person keeps or skips trips; trips everyone kept rise. No account or server is involved.

**Data behind it.** The catalogue (`boot.json` and place shards), place taste profiles, the price engine (`continent-app/config/pricing.json`), swept flight files from the flight sweep (`data/flights/` on R2), `config/recommend.json`, `config/slots.json`. Kept trips in `carta.keptTrips.v1`, skips in the device store. Nothing is stored server side.

**Where it lives.** App: `continent-app/src/planner/finder/` (`FindingTrips.jsx`, `TripsForYou.jsx`, `TripCard.jsx`, `TripCompare.jsx`, `TripPage.jsx` for one found trip, `TripsMap.jsx`, `TogetherSheet.jsx`, `finderText.js`, `finderHooks.js`), `continent-app/src/lib/recommend/`. Latest: T879 to T884 (rating and For you), T792 to T808 (TF1 to TF4) reports in `.work/INDEX.md`.

**Limits.**
- "Several countries" and "one way from A to B" are built as a few towns in one country (row T793-a).
- The flight sweep looks about six weeks ahead, so trips further out show no flight figure (row T795-c).
- Kept trips and skips are on the device only (row T806-a).
- Someone opening a shared shortlist cannot keep its trips (row T808-b).
- The compare table's match, day highs and crowds rows were never seen filled in a browser (row T802-b).

### Travel styles

**What it does.** A travel style is one named way of travelling that the traveller keeps and switches between, for each kind of company: "With the kids", "On my own", "The two of us". Each style holds two parts. How you stay: who comes, where you sleep and how you eat, how you get there and what matters most; every price in the app follows it. How you explore: one base or on the move, what you are up for, what to avoid, the kind of place, how you get around there, when the day starts and the pace; it is the traveller's own ranking for Explore, the planner, the trips Viantra finds and Ask Viantra. One style is active at a time. The Style Studio (G12, 2026-11-18) is the one place a style is seen, switched, made and changed; every door in the app leads into it and nothing else edits a style.

**How it works.**
1. Model (`lib/travelStyles.js`): `{ id, name, nameKey, tone, who, stay, lifestyle, way, ways, priority, tradeoffs, explore: { shapes, personas, likes, avoid, around, size, quiet }, days: { mornings, pace } }`, at most `MAX_STYLES = 6`, stored in `choices.travel_styles` (`{ list, active }`) so the account sync carries it (`mergeStyles` on login), and mirrored in localStorage `carta.travelStyles.v1`. Five templates (on my own, the two of us, with friends, with the kids, a big group) start from the Lifestyle presets and stay tiers the price engine knows. `normalizeStyle` whitelists every field, so a style saved before the studio loads: `ways` becomes `[way]` (or `[]` for 'any') and `tradeoffs` the defaults of its priority.
2. Ways there (`ways`, `way`): the ways a style is happy with (plane, train, bus, car), in pick order; `way` is the main one, the one Explore prices the way there with. None picked is `ways: []` and `way: 'any'`: Explore picks the best way for each place. The main way always sits in `ways`, so a way changed on Explore never leaves the two apart. `styleWays(style)` feeds the settings line's cycler.
3. Trade-offs (`tradeoffs: { early, stops, hostel }`): what the traveller would give up to save money. `TRADEOFF_DEFAULTS` by priority: Lowest price says yes to all three, Good balance only to one change of planes, Comfort first to none; picking a priority resets them (`draftWithPriority`), and each can be flipped after. They never touch Explore's prices. A new trip carries them (`seedTripSettings`, `tripSettings.js` `tradeoffsOf`): `early` false starts the trip's flight preferences at 07:00 (`flightPrefsFor`, `EARLY_FLIGHT_HOUR`); `stops` false is direct only, `stops` true allows up to 2 changes when price comes first, else 1 (`flightRanking` `maxStops`, honoured by `fitsPrefs`); the wizard's estimate, the trip finder and the planned trip use the same flight state (`flightStateOf`), and Change flight's Direct switch lifts the cap. `hostel` lets the planner's stay slot (`lib/recommend/adapters/stay.js` `hostelOk`) offer a hostel private room, and only when it costs less; without the yes no hostel tier is offered.
4. Personas are derived, never asked (`derivePersonas(explore, days)`, on every save): the likes first in the traveller's order, then the kind of place and its feel, then one base at a slow pace; at most 3, `mix` when nothing points anywhere. The trip finder still ranks by persona.
5. The priced half (`hooks/useTravelStyles.js`): the active style's stay half sets the app's `choices` (`group_size`, `children`, `babies`, `stay_tier`, `lifestyle`, `transport_mode`). An app-wide edit (the settings line) is written into the active style. A change made for one trip (the planner's Who, Tell Viantra's words, a trip's way there, the planner's Sleep and Stay screens, the trip page's party and its undo) holds the style instead (`choices.style_held`): the prices follow the trip, the saved style does not change, the corner disc carries its changed dot, the heart chip carries its dot and the studio's card in use shows "Changed for this trip" with Keep (`ts.keep`) and Undo (`ts.revert`). A hold lifts by itself once the choices are the style's again, so a Continue that changed nothing leaves none. Switching writes the style's values into the choices in the same update and lifts the hold, so every price reprices once. A Save in the studio of the style in use re-applies its stay half unless a trip holds it; then the style is stored and the trip's choices stay ("{name} saved. This trip's changes still apply."). The rules are pure functions in `lib/travelStyles.js` (`afterChoicesChange`, `holdChoices`, `keepChoices`, `switchChoices`, `createChoices`, `commitChoices`), tested in `tests/travelStyles.test.mjs` and `tests/styleStudioData.test.mjs`.
6. Load: an address that names none of the priced keys (`g`, `gc`, `gb`, `st`, `ls`, `t`), such as the home page or a tab link, lets the style set the choices; one that names them (a shared link, a reload of this device's own address) keeps its choices and holds the style when they differ, so a load never overwrites a style or the choices. Loading a saved trip holds it too. The data's default Lifestyle does not override an active style (`useAppData.js`). `lib/urlState.js` owns `gc`, `gb`, `df` and `cn`, so children or babies set back to 0 do not come back on a reload.
7. The taste profile follows the explore half (`tasteFromStyle`, `exploreFromTaste`): who comes, the likes, the kind of place, lively or quiet and no car (getting around by public transport or taxi) are written into `choices.taste`, which Explore's For you and the trip finder's taste nudge read. The taste questions, the taste sheet and its doors and the learning question after a save are gone; the studio's explore steps are the one way to set them.
8. The Style Studio (`browse/styles/StyleStudio.jsx`, lazy, mounted once in `App.jsx`): a sheet on the house sheet's scaffold (`.fsheet.sst`), full height on a phone (it follows `visualViewport`, so the foot stays above the keyboard), a 560 px dialog from 769 px. It opens where `ts.open` says: `ts.setOpen({ view: 'overview' })`, `{ view: 'create' }` or `{ view: 'edit', id, step }` with a step from `STUDIO_STEPS`; an edit with no id takes the active style, with no style at all it becomes create, with styles but none in use the overview; a style deleted while it is edited falls back to the overview (`studioOpen`). Escape closes an open card menu first, asks first on a changed draft, else closes.
9. Overview (`StyleOverview.jsx`), "Your travel styles": an explainer on the deep umber ground, "Viantra plans around how you travel", with How you stay (bed icon: who comes, where you sleep and how you eat; from these Viantra works out what a day really costs, so every price in Explore is your price) and How you explore (signpost icon: your own ranking for Explore, the planner and Ask Viantra). On a phone, once there is a style, it folds to its heading and a "How it works" toggle, kept per device (`carta.studio.explainer`). Then the styles as cards (`StyleCards.jsx`, a radiogroup: arrow keys move, a tap or Space switches with `ts.switchTo`): the tone disc with the who icon (a heart for a couple), the name, a meta row of icon and word items with no separators (who comes, the bed, the way there), and the day figure "a day each" (item 12); the card in use has an umber border and "In use" with a tick disc. Each card has a More button (Edit, Duplicate while there is room, Delete, which asks "Delete {name}?" in place). The New travel style tile ends the list; at six styles it gives way to "Six styles is the most. Delete one to add another." With no style the overview shows the explainer, "No styles yet", "Until you make one, prices are for two people sharing an entire place." (the app's default request) and Create a travel style. After Done the new card rises in and its figure counts up once, and a status line ("Prices now follow {name}") fades after 4 s; under reduced motion nothing moves.
10. Wizard (`StyleWizard.jsx`, `StyleSteps.jsx`, `StaySpendFields.jsx`, rules in `studioSteps.js`): ten steps, one question each, in two parts. How you stay: 1 name and who's coming (`name`; picking who loads that template into every later step not yet touched, `applyTemplate`; friends, family and a group open the party counters; an empty name saves as the template's name), 2 where you sleep and eat (`spend`: three sleep tiles with the kind under them, the six eat presets, "Fine tune the counts" with the seven counts per week or per day, and the draft's day figure with a bed and food bar at the foot), 3 how you get there (`way`: four tiles, several allowed; the first is the main one and carries an "On Explore" mark, and with two or more a line names it with a Change; none picked: "Explore picks the best way for each place"), 4 what matters most (`priority`: three cards and the three trade-off rows; the hostel row hides when the bed is already a hostel). How you explore, each with "Why we ask" and Skip: 5 how you like to move (`shapes`), 6 what you are up for (`likes`, up to 3), 7 anything to avoid (`avoid`), 8 what kind of place (`place`: size and feel), 9 getting around there (`around`), 10 your days (`days`: mornings and pace). The head is a progress bar of the ten steps in two labelled groups; the foot has Back ("Back to your styles" on step 1) and Next, from step 4 also "Save style" (the explore steps keep the template's answers), and Done on step 10. In edit mode the bars are buttons that jump to any step and Save is the primary on every step. The draft lives in the wizard: nothing reaches the store, and so no price, until Save or Done (`ts.createFrom(draft)`, which adds and activates, or `ts.commit(id, draft)`; both store `styleFromDraft`). The close on a changed draft asks "Discard changes?" in place.
11. Doors (`browse/styles/studioDoors.js` `openStudio`, `openStudioAt`): the corner disc (`components/dock/StyleDock.jsx`, the active style's glyph and a changed dot; a tap opens the overview, it edits nothing itself) opens the overview, as do the account's Travel view, the heart chip and the Style row in Settings. Every price door that set the bed or the table (`openStyleSpend`: the settings line, the place page's price card, the trip page's cost card, the planner's day rail and plan total) opens the active style at step 2 (the place page's price card has no bed chips of its own: its Stay line names the bed and is that door); the price sheet's Stay and Food buttons open step 2 and its ground way button step 3 (`lib/price/priceSheet.js`). The planner's Lifestyle step opens step 5. A first phone visit with no style opens create (item 14 of Explore), and the wide start dialog, with no style yet, offers Create a travel style. The disc's hide rules: shown only on Explore (map and Destinations) and My trips, never on a place, country or region page; hidden under the phone keyboard (`html.kbd-open`) and while another dialog is open (both in `89-dock.css`).
12. What a style costs (`lib/price/styleDay.js`, `useStyleFigures`): each style card shows a person's bed and food for a day at the middle place of the catalogue, from the engine's own day prices (`lib/price/priceDay.js` `priceDays`, the ones Explore's cards print), at the style's party, bed and Lifestyle, through `formatMoney()`; a style the engine cannot price shows no figure. The wizard's step 2 prices the draft the same way (`DraftDayFigure`).
13. Explore: the style is the heart chip at the head of the settings line and the Style row in Settings (G12, Explore top, 2026-11-18); the "Priced for" block (`browse/PricedFor.jsx`) left with the filter pane. A way there that is not the style's holds the style (the heart chip's dot) until it is set back.
14. New trips (`planner/flow/styleSeed.js`): Plan home's New trip starts the trip settings from the active style; each answer it gives carries `sources[id] = 'style'` (who, sleep, priority with its trade-offs, persona, shape, likes, avoid, getting around, mornings, pace). Words and screens beat the style: Tell Viantra's sentence replaces a style answer, a screen answer is never touched. The planner's setup Who screen and Trip settings (`TripSettingsSheet.jsx`) show the styles as compact `StyleCards`; picking one there (`holdForTrip(settings, 'style', style, app)`, G12 plan rethink) re-seeds the trip from it (`restyleTrip`: the old style's answers go, the new style fills them, every answer with another source stays; no style takes the old style's party and priority back to the defaults) and holds the app's style for this trip (`travelStyles.holdStyle`, `holdStyleChoices`): the picked style's stay half prices the trip, `choices.style_held_for` names it, Keep makes it the active style (with the trip's changes written into it) and Back returns to the active style. Plan never calls `ts.switchTo`. `holdForTrip` also holds the style for a trip's party (`'who'`), way there (`'way'`) and bed (`'sleep'`), each marked `sources[id] = 'trip'`. Trip settings shows a "From {style}" tag on each answer the style gave. A trip's own answers stay the trip's: a style is changed only in the Style Studio. The help-me-choose walk skips style answers (`flowGraph.js` `GUIDE_SKIP`, `firstOpenGuide`), so "Fit these to me" asks only what a style cannot know (weather, how far, budget, what Viantra picks).
15a. Answer sources and the PlanSeed (G12 plan rethink, branch `p15-plan-rethink`, decision `.work/2026-11-23-plan-rethink/decision.md` §4, §6): besides `'words'`, `'screen'` and `'style'` an answer may be `'explore'` (prefilled from Explore's Settings the traveller set, still asked so one tap confirms it), `'seed'` (fixed by the page the trip came from, never asked again: `flowGraph.js` `SETUP_SKIP` and `GUIDE_SKIP` pass over it) or `'trip'` (changed for this trip while the style is held; the words never overwrite it, like a screen answer). Explore marks When and the length as the traveller's (`choices.when_set`, `choices.nights_set`, written by `withDateMode`, `withMonth`, `withTripNights`); an account from before the flags infers them from a stored `date_mode` or `trip_nights` (`whenSetOf`, `nightsSetOf`, `readSettings` `whenSet`, `nightsSet`). `lib/plan/seed.js` holds the one hand-over into Plan: `makeSeed` (the contract, not stored), `exploreAnswers` (readSettings' model to When, length and From, only what was set), `seedToSettings` (default, then style, then Explore, then the seed; a pinned seed field is `'seed'`, an unpinned one a prefill that is still asked), `missingEssentials` (only no origin anywhere and children without ages stop the flow) and `routeSeed` (`list`, `found`, `trip`, `booked`, or `choose` for a place while a trip is open). A budget carries `mode`: `soft` (a guide, as before), `cap` or `band`.

15b. One door into Plan (G12 plan rethink B2, lanes L3, L4 and S15): every tab that starts a trip builds a seed (`lib/plan/seedWriters.js`: `placeSeed`, `routeSeedOf`, `journeySeed`; `lib/plan/askSeed.js` `askPlanSeed`) and calls App's `openPlan(seed)` (`shell/useAppOpeners.js`), which routes it with `routeSeed`. A place, region or country page's "Plan a trip here" keeps the town (`destId`), not only the country, and opens Plan's flow on the seed's settings (`PlanFlow` `openAt.screen 'seed'`: a new trip, `seedToSettings` with the active style and Explore's set answers, the first question the seed did not answer). A route with stops (a library trip page, a journey placed on the catalogue town by town, Saved's picks, Ask's "Plan this") lands on the trip page with its stops, nights, day activities, leg modes and label (`seedToSharedTrip`, Explore's exact dates as the window), in a new trip when one with stops is open. Ask reads its question with the planner's own parser (`parseTrip`), so its dates, party and budget come along. A kept trip still lands as the finder priced it (`holdPlan`). With a trip open, "Plan a trip here" asks on the page (`shell/PlanHereChoice.jsx`): "Add to <trip>" makes the town a stop through the route's Add stop (a country opens Add stop on that country), or "New trip". A booking lands on the trip page it makes (`doors.js` `bookedLanding` over `bookedTrip`): a seed's `booked` rows (the import shape, documented in `seed.js`) or the setup's own imports, and a typed sentence ("flight to Lisbon booked, 3 to 10 May", read on the device for free) as a flight with no price; a file still goes through `parse-booking` behind the Pass. The booked flight and stays are the traveller's own, and the cost card says "Paid €x · Still to plan €y" (`lib/plan/bookedReceipt.js` `bookedSplit` over `quoteTrip`'s parts, `formatMoney`), naming a part with no price yet instead of counting it. A typed sentence with prices ("vlucht naar Lissabon 3 mei €180 geboekt, hotel 4 nachten €420 geboekt") reads each booked part with its own price (`parseTrip` `bookedParts`, a part runs from its object word to the next; money after a budget word stays the budget), and the parts become booking rows marked `said` in the import shape (`saidImports`), so the receipt reads Paid and Still to plan as for an upload; a file's rows win over typed ones, and the rows go when the words do. The head's booked count reads the same rows as Still to book (`tripHead.js` `bookedCount(rows)`), and a booked flight of the traveller's own keeps a row each way. Tests: `tests/planSeedWriters.test.mjs`, `tests/planBookedWords.test.mjs`.
15c. The question rule (G12 plan rethink B3, decision §12, owner, binding: "for every question, check whether the travel style captures it; if not, keep the question"). A new trip asks only what its style does not hold (`flowGraph.js` `askedSetup`, `askOpen`, `nextAsked`, `firstAsked`; `SETUP_SKIP` now `words`, `seed` and `style`; what a style holds is the set of answers it marks with the source `style`, the one list): with a style, Who, the bed, what matters most and the way there (a style's `way` when it is one of the planner's ways, `styleSeed.withStyle`) are passed over, and the help-me-choose walk passes over its shapes, likes, getting around and avoid; with no style each is asked once. When and From are asked, prefilled from Explore's set answers (source `explore`, `seedToSettings`), so one tap confirms them. Kid ages (`ages`, `AgesScreen`) are asked whenever children come and an age is missing, since a style holds the count only. Weather, reach and the shape are asked only while the place is open. After the setup the planner opens on the first open guide question (`quickStart` mode `ask`); every question carries a quiet "Show the trips now", which goes straight to the priced trips (mode `trips`) with the rest left at its defaults, except the two blocking gaps of decision §1.3: children without ages or no origin at all send it to the Ages or From question first (`flowGraph.js` `quickStop`, over `seed.js` `missingEssentials`). With every guide question answered the walk opens where the trips land (`openingGuide`): a known place's found trip, else the list. A traveller with no style gets "Save as travel style" on the trips (`StyleBar.jsx` `SaveStyleOffer`, `styleDraftOfTrip`, then the Style Studio on its name). A returning traveller with a style and an open place passes 11 screens to the first price, the price of the rule (`tests/planFlowShort.test.mjs`). Every question step (and the landings, through the assumption bar's Style chip) carries the style switch (`StyleBar.jsx` `StyleSwitch`): the trip's style name, or "No style" dashed; a tap opens the style cards; a pick goes through `holdForTrip(..., 'style', ...)` (decision 0011: the active style is held, "Changed for now" with Keep and Undo beside the switch; Plan never calls `switchTo`), the trip is re-seeded by `restyleTrip` with the traveller's own answers kept, so the next steps ask what the new style does not hold and the trips re-price; "New travel style" opens the Style Studio over the step, which is still there when it closes. `useHoldApp` hands `holdForTrip` the app's `setChoices`, so a bed held for one trip (`'sleep'`) reaches the prices. The shared assumption bar (`AssumptionBar.jsx`, chips from `assumptions.js`) stands on Trips for you, the found trip and the trip page: Who · From · When and length, the style switch, More. A chip is solid when the answer was given (on a screen, in words, on Explore, by the source page, for this trip or by the style) and dashed when Viantra assumed a default. On the list and the found trip a chip opens that question's own body and saves it for this trip, so the trips re-price; on the trip page the chips and More open the trip settings, which keep the route in step. The price difference on a change and "Check my assumptions" are B5. Tests: `tests/planAssumptions.test.mjs`. Plan home's Start planning is now the door (lane L5, `PlanDoor.jsx`): one line "Where do you start?" with Surprise me (Show trips once something is typed; a typed line opens Tell, read on the device), three chips (A place focuses the line with an example; A budget opens an amount field on the door, each person or the group, a ceiling or a guide, passed as a pinned seed budget; I've booked something opens Tell with its upload), "Viantra knows: <style>, <who>" with Change style, and cards only when something stands behind them (From your saved (n) to the kept trips, Like <last past trip> with its length). My trips' "Plan a trip" hands Plan a seed (`source 'past'`, the countries been as `avoidIso2`, honoured by the finder from B6) when past trips exist, else opens the door. An empty likes or avoid list holds its question only when the traveller chose it (browser pass 2): the Style Studio marks the list steps passed with Next or saved on (`studioSteps.js` `withAnswered`, the style's `explore.answered`), and "Save as travel style" marks the lists the trip answered (`styleDraftOfTrip`); a list never set (an old style, or a step an early Save skipped) is still asked.

15d. The place lander (G12 plan rethink B4, lane L6, decision §3.2 S5, S6, S9). A trip with a named place (a place page's town, towns typed on the door, Saved's hearts, a named country) opens on that place's priced found trip, not on the list: `flowGraph.js` `landingOf` says `know` (TripFlow's phase, `KNOW_SCREEN`) with a place and `g:trips` without, wherever the walk ends (Show the trips now, the last guide question, the trip's own page). The lander is the revived `KnowBuildScreen` (`planner/finder/DoorScreens.jsx`, exported as `PlaceLander`): its loader while `knowTrip` (`lib/recommend/doorTrips.js`) builds and prices the route, then `FoundTripPage` with the assumption bar; "Plan this trip" lands on the trip page, the page's back opens every trip for the answers. `knowTrip` routes two or more towns from home with `routeOrder` and shares the nights with `allocateNights` (the planner's own way, the rhythm's pace), instead of the order typed and an even split. Two or more named countries keep the wizard's country compare (`CompareSheet`, moved as is, the day costs at the trip's party, stay and Lifestyle). Saved's "Plan these" hands the hearts as named places (`seedWriters.js` `routeSeedOf` with `source 'saved'`), so they land on a priced found trip instead of a flat 2-night route. A seed that lands straight on the trip page now also gives the trip its month or length and its budget (`seed.js` `seedTripPatch`, written by `openPlan`). Tests: `tests/planLander.test.mjs`, `tests/doors.test.mjs`.

15e. Fly home from the last stop (G12 plan rethink B4, lane L11, decision §3.6, §7 N6, owner: build now). A trip of two or more stops with a flight Viantra prices (not their own car, not a booked flight) shows "Flight home" on the cost card (`planner/trip/OpenJawToggle.jsx`): "Back from <first town>" and "Fly home from <last town>", each with its whole-trip total in the card's unit (person or group, `formatMoney`). Both are quoted through `quoteTrip` on the swept fares with only the return airport changed (`lib/plan/openJaw.js` `openJawChoice`, `openJawPatch`, `openJawTotals`; `useTripPlanner` `openJaw` and the new `setReturnAnchorId`). An option whose flight has no price yet says "No flight price yet" instead of a smaller total, and "€x less (more) than flying back" shows only when both quotes have the same live lines (`liveLines`). A stop with no routes flies through its anchor airport; two stops sharing one airport have no choice. The pick is the planner's `returnAnchorId`, so the draft, a save, a share link and Undo keep it. Tests: `tests/openJaw.test.mjs` (choice, like for like, the draft round trip, both totals on the catalogue).

15f. Levers and alternatives on the found trip (G12 plan rethink B4, lanes L13 and R3, decision §3.4, explore-recommendations.md Part 3). After the found trip has painted it prices its levers on the trip's own engine input (`finderHooks.js` `useFoundMore`, `lib/recommend/alternatives.js` `levers`): one bed tier down, a nearby base for a one-base trip (`nearbyPlaces`, two tried) and a cheaper checked week, the last only when at least two months ahead hold a checked return of the trip's length to its gateway (`checkedWindows`, `cheapestPair`; the sweep is sparse). The cheaper week stays near the trip (`weekWindows`): a checked way out within 28 days of the trip's own (`WEEK_NEAR_DAYS`, `pairNear` a day at a time), or in a month the traveller allowed on When; with When "any time" every checked window counts (browser pass 2: a May trip was offered January). Each lever is the same candidate priced again through `priceCandidate` and `quoteTrip`, with its own id, and shows under "Make it cheaper" with its difference (`signedMoney`) only when both trips are complete, price the same lines and the lever is really cheaper; a tap opens it in place. "Not quite right?" no longer shows the list's next three but one trip per relation (`alternatives`): Cheaper (the best lever, else a complete cheaper trip of the same country or shape), Another month (the cheaper week, else the same places in another month, only with two checked windows), Another country (the best ranked trip elsewhere) and Closer (at least 15 minutes shorter door to door), each labelled with its difference when like for like (`priceDiff`). A relation with nothing real is left out; with nothing at all the section is not drawn. On the place lander only the levers can fill it (it has no list). Tests: `tests/recommendAlternatives.test.mjs`.

15g. Plan your days and Check my assumptions (G12 plan rethink B5, lane L7, decision §12 the question rule). Plan your days (`planner/flow/DaysPrompt.jsx`) still asks how the days are planned first; with Viantra plans, the second view no longer asks the style's own answers again: pace and when the days start show as one-tap chips filled from the trip's rhythm, marked "From your style" while they hold the style's value. Detail (every hour, parts of the day, a list), what the days should hold more of (the goal) and food are asked, because the style does not hold them: the goal opens from the trip's likes, food from the style's table (`planner/flow/daysPrefill.js` `foodOfLifestyle`: mostly self-catering reads as cook, mostly quick bites as street food, else local places; fine dining is never guessed). Saving marks detail, the goal and food answered for the trip; pace and mornings stay the style's while unchanged, so a later style switch still moves them. The assumption bar (`AssumptionBar.jsx`) gains "Check what Viantra filled in" while any chip is dashed: it opens the dashed chips' sheets one after another, party first, then the dates, then the start town (`assumptions.js` `CHECK_ORDER`, `checkWalk`: the party scales every line, the dates move fares and bed season, the start town only the way there; a fixed order so nothing is re-priced before the first sheet), and ends by itself; on the trip page it opens the trip settings on the first one. Tests: `tests/planDaysPrefill.test.mjs`.

15h. The budget compass (G12 plan rethink B5, lane L8, decision §3.4; owner 2026-11-24: "Net erover", up to 3 within +10%). A trip's budget is a guide (`mode: 'soft'`, the default: trips over it sink in the ranking, as before; a trip with a line still "Not yet" on the budget's basis gets no sink and ranks after the fully priced trips, `rank.js` `unpriced`) or a ceiling (`mode: 'cap'`, set on the door's budget chip or with "How strict" in the trip page's Edit budget, which now keeps the mode on save). Under a ceiling, Trips for you (`TripsForYou.jsx`, `lib/recommend/budgetCompass.js` `budgetSplit`) drops every trip known to be over it and shows "Slightly over" under the list: how many left, and up to three within 10% of the ceiling, least over first, each with how far over (a day budget says a day). Verdicts compare like with like (`tripVerdict`): a trip figure with a line still "Not yet" is never judged fitting and never dropped (on a day budget only bed and food count); a card under a trip budget names what its figure leaves out ("under budget, without things to do", `tf.card.underNoTickets`), and a card whose total has a "Not yet" line shows no budget verdict at all; on a day budget the same holds for a "Not yet" bed or food line (`finderText.js` `budgetBadge`). On the trip page the budget line adds the money left (`moneyLeft`: for the group when more than one travels; on a day budget the nights times what is left a night; G12 2026-11-25: built from the shown rounded figure, so the group line is the person line times the party and never contradicts the under line), only when the trip is under budget and every line on the budget's basis has a price (the cost tiles' `missing`). Tests: `tests/budgetCompass.test.mjs`, `budgetBasis`, `finderCard`.

15i. The delta on a chip change (G12 plan rethink B5, lane L9, decision §3.3). The AI north-star lane 9 made no `receiptDiff` (none on any `p15-*` branch, checked 2026-11-24), so `lib/price/receiptDiff.js` is the one: `receiptOfTrip` (a finder trip's slots) and `receiptOfQuote` (a `quoteTrip` result through the cost tiles) as `{ total, lines }`, a line null while it is "Not yet"; `receiptDiff(a, b)` gives a whole-trip difference only when both have the same live lines, with "Not yet" in both only the priced lines' difference (`partial`), and no figure when the live lines differ. The assumption bar (`AssumptionBar.jsx`, `useChipDelta.js`) gets the price shown now (`receipt`: the found trip passes its trip, the trip page its quote); after Who, From, When or the style changes, the next price is compared with the one before and the bar says "+€80 for this change", "-€40 on beds" (partial) or "New price. Not comparable: a line has no price yet", with Undo, which saves the settings from before. The pending change is kept for the visit outside the component, because the found trip re-mounts while the finder prices again. Tests: `tests/receiptDiff.test.mjs`.

15j. More like this, Less like this (G12 plan rethink B5, lane R4, explore-recommendations.md Part 3). Each trip card's small menu (`TripCard.jsx` `CardMenu`, beside Compare and Skip) gains two items, both for this trip's list only, kept for the visit per answer set (`TripsForYou.jsx` `MORE_LESS`), never written to the account and never an edit of the travel style. More like this puts a row "Like <name>" on top with up to four trips most like it (`lib/recommend/moreLess.js` `likeThis`, the diversify similarity: country, shape, price band; at least as alike as one shared country) and Undo; no new pricing (nearby variants would add pricing and wait for a "Search more" button). Less like this hides the trip as Skip does, with Undo, and remembers its country and shape: one or two marks move nothing; from three marks sharing a country or a shape the other trips of that kind move down three places a mark, capped at nine (`lessPenalty`, `lessOrder`; never a filter). After three marks of one country or shape a line asks "You often skip <it>. Keep it that way?" with "Open your styles" (the Style Studio overview), which is the only place a style changes. Tests: `tests/recommendMoreLess.test.mjs`.

15k. Levers with the flight "Not yet" (G12 plan rethink B5, owner rule 2026-11-24 on B4's question). When the found trip's flight has no price, its live lines and a lever's are the same, so a lever that changes only priced lines may show its saving (`lib/recommend/alternatives.js` `partialLevers`, `movedLines`): one bed tier down (may move only beds) and a nearby base on the same gateway (beds, days, getting around). Such a lever is `partial` and names its lines: "€40 less for beds" (`tf.lever.saveOn`), never a cheaper whole trip; there is no cheaper week then (it moves the flight). A partial lever never fills Cheaper; against a "Not yet" total no alternative shows a difference and no complete trip is offered as Cheaper. A "Not yet" total still never wins a cheapest row (R2 unchanged). Tests: `tests/recommendAlternatives.test.mjs`.

15l. Close by as a distance (G12 plan rethink B5, deferred from B4). Close by sorts on door-to-door minutes, which need the flight's clock times; a "Not yet" flight has none, so the row was mostly missing on a sparse sweep. When fewer than two trips beyond the top set have minutes, the row falls back to the straight-line distance from the home airport to the trip's first place (`lib/recommend/rows.js` `km` accessor, `TripsForYou.jsx` `kmFromHome` with `haversineKm` on the place's city coordinates), and says so: the title "Close by, as the crow flies" and each card "<n> km from home in a straight line", never a travel time. Its "All n" still opens the quickest-there sort. Tests: `tests/recommendRows.test.mjs`.

15m. The finder honours what is booked (G12 plan rethink B6, lane L10, decision §3.5 step 2). `lib/recommend/candidates.js` `bookedFixes(settings, destinations)` reads the trip's bookings (`settings.booked`, `settings.imports`): the dates run from the first booked date to the flight home (else the last stay's check-out, else the trip's length) and are fixed, never moved to a better month; a booked flight's arrival town (`importStays.js` `arrivalFromImports`) is where every trip lands (the gateway is that town's airport, marked `booked`) and its places come from `bookedPool`, the town plus rated places within the few-towns reach, in any country; a booked stay is the first stop of every trip with its own nights, and nights the stays leave open go to one place near the first stay. The finder prices the booked flight as the traveller's own fare (`finderHooks.js` through `doors.js` `bookedTrip`). The answer key carries the bookings, so a new booking runs the finder again. Tests: `tests/recommendBooked.test.mjs`.

15n. Plan again, somewhere new (G12 plan rethink B6, lane L12, decision §3.2 S10, N5). A past trip on My trips (Your Europe, an open past row: "Plan again, somewhere new", `mt.planAgain`) and the door's past-trip card on Plan home hand `openPlan`/`startTrip` a seed from `lib/plan/seedWriters.js` `pastAgainSeed`: that trip's month and length (a prefill, still asked), its party, every country of a past trip as `avoidIso2`, and its own logged spend (`pastTripMemory.tripSpendPerPerson`, loaded on the tap on Plan home) as `spendRef`. The trip settings keep both (`avoidIso2`, `spendRef`; not answers). The finder prices new countries first (`candidates.js` orders the country match) and ranks a trip in a country been after the new ones inside the fit-first order (`rank.js`, `been: true`). Trips for you shows the spend as one quiet line, "Lisbon 2025: €84 a day, your own figure" (`tf.spendRef`, `formatMoney`): a reference only, per decision 0013, never a budget, never sorted on or compared with Viantra's totals. Tests: `tests/planAgain.test.mjs`.

15o. Rows for plan again and the saved (G12 plan rethink B6, lane R5). `lib/recommend/rows.js` gains a start `past` (the settings carry `avoidIso2` or `pastRef`, checked after a budget and before a month) and three rows from the priced pool, no new pricing: Something new (`new`, trips in a country not in `avoidIso2`, "You have not been to <country>"), Like <past trip> (`past`, the past trip's shape from `settings.pastRef`, one base or a few towns, in a new country, "One base, like Lisbon") and Like your saved (`kept`, trips in a country of a kept trip from `keptStore`, never the kept trip itself, "In <country>, like a trip you saved"). Starts: `past` shows Something new, Like <past trip>, Cheapest, Close by; `budget` adds Like your saved. The R2 rules hold: a row needs two trips beyond the top set, at most four rows, a ceiling keeps every row under it. The past trip's shape comes from `pastAgainSeed` (its stop count) through the seed's `pastRef` to the trip settings' `pastRef` (`{ shape, label, year }`). Tests: `tests/recommendRows.test.mjs`.

15p. Search more: Another month, cheaper (G12 plan rethink B6, lane R6). Rows that need new pricing do not run with the list: B1's L0 numbers put the finder's first run at 2 to 3.5 s on a desktop (about 100 to 180 ms a trip), so the 4 s loader has no room. Under the rows, "Search more" (`tf.more.search`) runs `lib/recommend/alternatives.js` `otherMonthTrips` on request: for the first six complete trips of the list it prices the same trip on the cheapest other checked window (`weekLever`, the B4 cheaper-week lever, only with two or more checked windows), keeps it only when complete, like for like and really cheaper, and shows up to four as "Another month, cheaper" with "In <month>: €x less, same trip". None found says so ("No cheaper month with checked flights yet"). A new answer set clears it. Van Viantra (library trips priced through the S8 path) is not built: 80 of 258 journeys have no basecamps and the rest need their itinerary placed on catalogue towns first (deferred to B7).

15q. Search more: From Viantra (G12 plan rethink B7a, lane R6). "Search more" also looks in Viantra's own journeys (`lib/recommend/moreSearch.js`). `libraryShortlist` picks up to six journey cards that fit the window of the list's best trip (its month in the card's months, its nights within two), the traveller's named countries only, countries been last; only those six full journeys load. Each goes through the S8 writer (`lib/plan/seedWriters.js` `journeySeed`): its day places on catalogue towns, else (most journeys have none) its named base towns (`basecamps`), matched by exact catalogue name only (words in brackets dropped, of "a or b" the first known, "Point-to-point, A to B" both), the journey's nights shared out evenly. A journey with no base towns (80 of 258) or none on the catalogue (45 more) is skipped, never given invented towns; 133 of 258 place. `libraryCandidate` sets the towns in the list's window (its day out, the journey's own nights, the gateway as the finder picks it), `priceCandidate` prices it with `quoteTrip` and `rankTrips` ranks it like any list trip. Left out: a trip whose towns the list already holds, one over a ceiling; fewer than two left and no row is drawn. The row "From Viantra" (`tf.row.carta`) shows up to four, each "Viantra's own trip: <title>". None found in both searches says "No cheaper month or Viantra trip found yet". The same basecamp placing now serves the journey page's "Plan this trip". Search more shows under any list with trips, also one with no themed rows yet (a small pool, a sort or a quick filter); it still prices nothing before the tap. Tests: `tests/recommendLibrary.test.mjs`, `tests/planSeedWriters.test.mjs`.
15r. The place lander's alternatives beyond the levers (G12 plan rethink B7a, lane R3). The lander (a known place's priced found trip) has no list behind it, so Not quite right? held only the levers. `FoundTripPage` now takes `onSearchMore`; with no `others` it shows "Search more", which runs `lib/recommend/moreSearch.js` `landerPool`: the open finder's candidates for the same answers with the named places dropped (`buildCandidates`), the trip itself left out, up to two of its own country first and six in all, priced by `priceCandidate` (quoteTrip) and ranked. The same `alternatives()` then picks Cheaper, Another month, Another country and Closer from them, so the R3 rules hold: like for like only, a "Not yet" total never counts as cheaper and shows no difference. Nothing found says "No other trips found for these answers yet" (`tf.alt.none`). Tests: `tests/recommendLibrary.test.mjs`.
15s. The map as a tab on a phone (G12 plan rethink B7a, lane R7). Below 820 px Trips for you shows List and Map as two tabs (`Segmented`, `tf.view.label`) under the toolbar, in place of the floating Map pill; from 820 to 1023 px the pill stays, and from 1024 px the map stands beside the list as before. The tab keeps the same per-answers view memory as the pill. Test: `tests/finderListSource.test.mjs` (source check).
15t. The Friends seam (G12 plan rethink B7a, lane L15). A Vrienden group trip opens Plan through the one door: `lib/plan/seedWriters.js` `friendsSeed(group, { destId, iso2, name })` makes a seed with source `friends`, the group (`groupId`, ref `group`), the joined members as co-planners, the place the group leans to, and the group's band (`auth/groupTrips.js` `band`, the server's lowest whole-trip maximum a person, ready from three members) as the trip's budget in mode `band`; no band, no budget. App's `openPlanForGroup` (`shell/useAppOpeners.js`) listens for `carta:plan-group`, which Vrienden sends with `together/signals.jsx` `planGroupTrip`, the way Plan a day together works. Trips for you then shows "Fits everyone up to €x a person: n of m trips" (`tf.band.line`, `budgetCompass.js` `bandFit`), counting only trips it can judge (a "Not yet" line is never fitting). B7b: the group trip's result card (`together/GroupTrips.jsx`, once the polls have a leading place and dates, until the trip is booked) has one "Plan this trip" button (`tg.planIt`) that calls `planGroupTrip` with that place and those dates, so Plan opens on the place lander with the window fixed. The band is a guide, not a ceiling (`budgetCompass.js` `activeBudget` reads mode `band` as soft: trips over it sink but stay; an orchestrator decision the owner can change). Test: `tests/planFriends.test.mjs`.
15u. The style control on the door, and the DOM checks (G12 plan rethink B7b, lane L16). The door names the style it plans with ("Viantra knows: <style>, <who>" with Change style) and, with no style, says "No style" with Choose a style (`pf.door.styleChoose`), both opening the Style Studio overview, so the style control stands on every step: the door, each question (`StyleBar.jsx`) and each landing (inside the assumption bar). `scripts/verify_plan_rethink.mjs <shotdir> <width> [base] [--sweep]` walks the short way on the fast build served with the data and checks the door, the style control on every step, the assumption bar (assumed chips dashed, given ones solid, by computed border style), the rows (none empty), Keep looking, the phone List | Map tabs, a found trip (no empty lever list, alternatives each naming their relation, or Search more), no sideways scroll, and on a phone 44 px tap targets (a trip card's name link counts as its whole card, which opens the trip). `--sweep` resizes the list and the found trip from 320 to 1600 px in 40 px steps. The photo credit on the found trip got a 44 px hit area (`87-trip-finder.css`). Results: `.work/2026-11-23-plan-rethink/progress.md` B7b.
15v. Early results and Search more a trip at a time (G12, owner decision 2026-11-25 "Show results early"). On an emulated phone (4x CPU) rank 1 showed after 7.7 to 10.9 s because the list waited for every trip. Now the finder prices the trips that can reach the best score first (`lib/recommend/early.js` `pricingOrder`, over `rank.js` `candidateBound`: everything in the score except the budget sink and the relative priorityPull reads the candidate before pricing), and a top card shows as soon as it is proven settled: rank 1 when, at its worst, it beats every other trip at its best in rankTrips order (qualified, fully priced, not been, score), and each next slot of the diverse top set when its worst MMR value beats every rival's best (`pinTop`). Proven, not guessed, so "Best pick for you" is never on a card a later trip beats. In practice: with no budget and balance as what matters most, rank 1 settles after the first priced trip; under a budget (a leader with a "Not yet" line, or a sink) or with price or comfort first (the pull moves with the whole list) the proof only completes near the end, and the list then waits as before. A shown card never moves: its slot is held (`diversify.js` `pinned`), it keeps the trip object it was first shown with, so its match does not change, the cheapest tag never lands on it later, rank 1 is drawn as the wide card from the start when more trips are coming, the toolbar is inert while pricing, the rows, Keep looking, Search more and "Slightly over" wait for the whole list and come below, and the head says "Trips for you" without a count until done. Rule: if a trip arriving later would beat a shown card (only a skipped trip brought back can), it goes below and never displaces it. A quiet line under the cards, "Pricing n more trips" (`tf.list.pricingN`), goes when done. New cards fade in, opacity only, none under reduced motion. The searching screen's minimum is now 1 s (was 4 s), kept only so it does not flash away. Since K1 step D, page 5, stage 2 (2026-11-29, the approved flow comp) the searching screen is the ranking moment: on the stone and the warm wash (no dark ground, no glow), the trip priced last on a wide photo card with its name and a Newly priced pill, each new one sliding in over the one before (never a blend), the ones before it as named slivers and two shimmering ones while pricing goes on; a card or sliver shimmers until its photo has loaded, and only then gets its fade and name; from 1024 px the title, count, steps and best card fill the left column and the slivers take about 60 % of the width; the count of trips priced, huge in the plate face, of how many, on a plain ink bar; the three stages (flights, beds, likes) as numbered discs that tick when their stage is done, the one in hand ringed in terracotta; the best so far as a card with its photo and the figure its card in the list prints. `useTripFinder` now also returns `priced`, `total` and `last` (the trip priced last) for it. It replaced the answers brief and the photo fan; the answers stay on the list's answers line. The list waits until the three steps have landed (about 1.3 s, `onLanded`), so the moment is never cut short, and then rises from below; it also stands until the first priced trip's photo has been on screen for 900 ms (`SHOWN_BEAT_MS`), with a 2.5 s cap from the first frame (`HOLD_CAP_MS`) so a slow photo never holds the list (open points, 2026-11-29). The flights step names the home airport and a count ("Flights from Brussels and 8 more airports", the full list as its title); early results still leave before the pricing ends, with the list's "Pricing n more trips" line. Search more on the list runs a try at a time (`lib/recommend/searchMore.js`): Another month (since 15w held until its tries are done, then biggest saving first), then the Van Viantra journeys each ranked alone (its match final when it shows), the row from two; the same pricing line counts the tries left. Tests: `tests/recommendEarly.test.mjs` (on the real engine: every early card is the whole list's card for that slot), `tests/recommendLibrary.test.mjs`; DOM checks in `scripts/verify_plan_rethink.mjs`.
15w. Rank 1 early also under a budget and with price first (G12, owner decision 2026-11-25 "go on"). **Switched off in the finder (`finderHooks.js` `PRICE_FLOORS = false`, 2026-11-25):** measured on an emulated phone the floors gave no gain at 4x and were slower at 6x (price first median 9.8 to 20.3 s), so they stay built and tested but unused until a cheaper floor exists. The day-budget fix, the map refit and the month order below are live. Before pricing, each candidate gets a price floor (`lib/recommend/trips.js` `priceFloor`): its beds and days are the quote's own (the same `lib/price/trip.js` `stayCostsOf` on the same planner state, so exact), the flight at least the cheapest swept fare each way to any airport the trip can fly to or home from (the routed anchors, the first and last stop, the gateway), every other line 0, which it never goes under. A trip with no fare at all for those airports, or no bed or food price, is known to get a "Not yet" line. `rank.js` `boundFrom` turns the floor into the least and most the budget sink can take (exact on a day budget; on a trip budget a floor once the flight is priced) and into whether a ceiling is sure to take the trip out; `pullRange` bounds priorityPull with price first from the totals priced so far and the floors still to price. `early.js` `pinTop` uses both, so a proof that waited for the whole list now often completes early. The floors are computed only when they can narrow something, a budget or price first (`floorHelps`): and only while rank 1 is not yet settled by the plain bounds: on an emulated phone (6x CPU) computing them all up front took about 1 s before the first trip was priced. Measured in the browser the gain is small and not everywhere: with price first rank 1 came 0.6 s sooner at 4x, under a trip budget it came no sooner or later (run `.work/2026-11-23-plan-rethink/progress.md`, Early results 2); a cheaper floor is a follow-up. Comfort first still settles only near the end: its pull reads the flights' stops and times, which nothing bounds before pricing. Correctness over speed: `tests/recommendEarly.test.mjs` prices 600 generated lists in random orders under every budget and priority, and 8 answer sets on the real engine, and checks that a rank 1 shown early is the final rank 1 and that every floor holds. Those tests found that rankTrips dropped the hidden quote when it copied a trip, so under a day budget every trip read "Not yet" (no sink, no badge); it now reads its own quote. The map beside the list (`TripsMap.jsx`, `mapFit.js`) fits the first cards, then widens to a pin that lands outside its view as more cards arrive, eased over --dur-3 and a jump under reduced motion, never while the traveller pans or zooms and not again once they have moved the map. Another month, cheaper under Search more is in cheapest-saving-first order again: each priced month goes into its sorted place among the months not yet shown, and a shown one never moves (`lib/recommend/searchMore.js`).
15x. The Friends card on the door (G12 follow-up, deferred from B7b, branch `p15-plan-followups`). When the signed-in traveller has a joined group trip that is not booked or a joined kring with something in play, the door shows one more context card beside the saved and past-trip cards: "Plan with <group>" (`pf.door.group`, six languages). In play means a leading place or dates that have not ended: for a group trip the polls' leaders by Vrienden's own rule (`together/groupBand.js` `tally`, `leader`: most votes, none without votes), for a kring the top proposal with a positive score (`lib/circles/rank.js`) and the best window of its joined members (`lib/circles/window.js` `bestWindow`). With several, the most recently active shows (the latest of its creation and its options' or proposals' creation; `auth/groupTrips.js` now returns `createdAt` and each option's `at`), and a quiet "All groups" (`pf.door.groups`) opens Vrienden home. The pick is pure (`lib/plan/doorGroup.js` `doorGroups`) and reads the Together store (`together/useTogether.js`), which the header door already loads at start, so the door makes no new call and never waits; signed out, before the load or with nothing in play there is no card. The tap sends Vrienden's own seam (`together/signals.jsx` `planGroupTrip`, then `friendsSeed`, source `friends`): the place, the dates as a fixed window, the joined members, and a group trip's band as the budget in mode `band`, read as soft (a guide, not a ceiling). A kring has no band, so no budget; its seed's ref is `circle` and it carries no `groupId`. Candidate places beyond the leader are not passed: several places in a seed would be read as one route, not as a choice. Tests: `tests/planDoorGroup.test.mjs`; DOM: `scripts/verify_plan_rethink.mjs --friends` on a build with `VITE_E2E_SEAMS=1` (the `?friendsmock` fixture).
15. AI: the active style goes to Ask Viantra's written answer (`POST /api/ask/answer`, through the pack of `lib/ask/context.js`, not the retrieval GET) and to the `plan-day` Edge Function as `style`, built by `styleForAi(style)` (`lib/styleForAi.js`, `hooks/useAiStyle.js`): the party, stay, priority, ways and way, likes, avoid, shapes, size, quiet, around, mornings and pace, enum values only, no name and no free text; an unanswered field is left out. The server checks it against `STYLE_AI_ENUMS` and drops what it does not know (`readAiStyle` in `supabase/functions/_shared/aiStyle.mjs` and its copy `functions/_lib/aiStyle.js`), then adds a few short lines from the registry prompt `travel-style` v1 ("The traveller prefers..."); the cache keys carry the style only when one is sent. Gemini only.

**Where it lives.** App: `continent-app/src/lib/travelStyles.js`, `continent-app/src/hooks/useTravelStyles.js`, `continent-app/src/browse/styles/` (`StyleStudio.jsx`, `StyleOverview.jsx`, `StyleWizard.jsx`, `StyleSteps.jsx`, `StaySpendFields.jsx`, `StyleCards.jsx`, `studioSteps.js`, `studioDoors.js`, `styleBits.jsx`, `spendBits.jsx`), `continent-app/src/components/dock/StyleDock.jsx`, `continent-app/src/lib/styleForAi.js`, `continent-app/src/hooks/useAiStyle.js`, `continent-app/src/planner/flow/styleSeed.js`, `continent-app/src/planner/flow/tripSettings.js` (`tradeoffsOf`, `flightRanking`, `flightPrefsFor`), `continent-app/src/lib/recommend/adapters/stay.js`, `continent-app/src/styles/79-style-studio.css`, `continent-app/src/styles/89-dock.css`. Server: `continent-app/functions/_lib/aiStyle.js`, `supabase/functions/_shared/aiStyle.mjs`. Tests: `continent-app/tests/travelStyles.test.mjs`, `continent-app/tests/styleStudioData.test.mjs`, `continent-app/tests/styleStudioSteps.test.mjs`, `continent-app/tests/style-doors.test.mjs`, `continent-app/tests/aiStyle.test.mjs`, `continent-app/tests/dock.test.mjs`. DOM checks: `continent-app/scripts/verify_lifestyle.mjs`, `continent-app/scripts/verify_stay_tiers.mjs`, `continent-app/scripts/verify_first_style.mjs`, the style parts of `verify_docks.mjs` and `verify_explore.mjs` (from a worktree with a sparse `public/`, set `CARTA_DATA_MIRROR` to the main checkout's `continent-app/public`; `scripts/lib/dataMirror.mjs`). Run `.work/2026-11-18-style-studio/`; why: `docs/decisions/0011-travel-styles.md`.

**Limits.**
- A shared trip's co-planners each see their own active style; the trip itself keeps the answers it was planned with.
- The day figure on each style card (`lib/price/styleDay.js` `styleDayEur`) is a person's bed and food at the median catalogue place; flights and getting around are not in it.
- The trade-offs reach a new trip's flights and the planner's stay slot only; Explore's prices and the price sheet's Flight tab do not read them.

### Plan home and the plan flow

**The question step since K1, reel tabs v2, checkpoint D1 (2026-12-01). Where this note and the text below disagree, this note is the newer one; the rest of the section is not rewritten yet.**

**The rest of that step, finished 2026-12-02 (K1, same checkpoint).** The bodies: When is four tiles in one row (short words; the full answer is the tile's name and one line under the row) over one range calendar (`browse/settings/RangeCalendar.jsx`): the first tap is the day out and the end keeps the trip's length (`windowFromStart`), the second tap is the day back. "Add a booking" is one row (`BookingRow` in `planner/flow/QuestionScreen.jsx`, read by `useBookingRead` in `flowHooks.js`) on Tell and under the answers of "What have you booked already?"; it opens a sheet with "Choose a file" and then says reading, read or could not read with "Try again". On Booked what is read is stored at once (`store`), so the ticks follow and When or From may drop out by the unchanged skip rules. Plan home's typed sheet no longer has an "I've booked something" row. A rows question with at most four answers shows the picture of its answer under 1024 px. "How do you like to travel?" is six profile tiles and two rows that open sheets: "Where you sleep" (three stay types and the hotel stars) and "Fine tune the counts" (per week or per day, seven counts, the row into the Style Studio). Budget shows the amount first. Airports carries the line "This counts for all your trips" (airports are the app's own).

**Trip settings** open from the pill on every question, so also before the trip exists: the name, who can see it and the days group then wait until the trip is made. The travel style is one row that opens the Style Studio, where a pick is for this trip (`tripStyleDoor`: the question sets the door; with no question on screen the sheet sets its own while it is open), with "Without a style" under it. Children's ages have their own row. "What do you want to plan?" and "On a trip now" are sheets over Plan home (closing is Cancel).

**Wide screens.** From 1024 px (it was 1100) the question stands between the step list and "Your trip so far". The list has two groups, Basics and Fine-tune: a tick for a step done (a way back), a ring for the one in hand, the later steps on one line ("4 more"). "Your trip so far" ends in a row "Trip settings". Rows questions stand as tiles from 1024 px and in two columns from 769 to 1023 px. Under 1024 px a question has no dock and takes its room, so the button sits just above the safe area. A question in a tab that is kept alive but hidden (`.tab-keep-hidden`) does not hide the dock.

**A paused run.** The cross keeps the place (`flowMemory`, `paused`); the + and the header pill read "Continue" and return to the same question, also from a guide question of a trip already made. A paused run with no trip made is in no list: the + (or the toast) is its only door, and starting another trip drops its answers, as "Plan" did before.
- Two groups, one count (`app/src/planner/flow/flowGraph.js` `BASICS`, `basicsOf`, `fineOf`, `stepCount`, `footOf`). The basics are what a price hangs on: booked, who, the children's ages, when, from (Tell first when a line was typed). Everything else fine-tunes: eat and sleep, what matters, the way there, the airports, then the help-me-choose questions in `TripFlow`. `askedSetup` returns the basics first (decision 1 A); which questions are asked and every skip rule are unchanged.
- The foot (`PlanStage.jsx` `StepFoot`, fed by `StepNextContext`): one loud pill and at most one quiet line. A basic says "Next: {step}". The last basic says "Show my trips" (`quickCreate(s, 'trips')`, with `quickStop` still guarding ages and from) with "Fine-tune first" under it (the old walk). A fine-tune question says "Next: {step}" with "Show my trips" under it; the last one has one button, "Show the flights" when flights first is chosen. The old "Show the trips now" link and "Skip" are gone: "Nothing in particular" and the chip "No set budget" write what Skip wrote.
- The head (`SheetHead`): back disc, one dash a question, the cross as the right-most control; under it the count ("Basics, 2 of 5", "Fine-tune, 3 of 13", "On a trip, 1 of 6") and the pill "Trip settings", on every question. There is no page bar and, under 1024 px, no dock on a question.
- The cross keeps every answer and leaves for Plan home with the place marked paused (`flowMemory.js` `pausedRun`). A toast says so once, with "Continue"; the + in the dock and the header pill read "Continue" and pick the run up (`App.jsx` `goTo('plan')`, `askResume`). A reload of a paused run lands on Plan home. Starting another trip drops the paused run: a paused draft with no trip made is in no list, the + is its only door.
- The style: the Style tab (`app/src/components/StyleTab.jsx`, `styleId` = the trip's style) sits just under the head row and opens the Style Studio. While a question shows, a card tap there is for this trip (`tripStyleDoor.js`, set by `StyleBar.jsx` `useTripStyleDoor`, cleared when the question leaves) and goes through `holdForTrip`, as the old pill's sheet did; the strip under the title (`StyleHeld`) keeps "Keep for all trips" and "Undo". The Who screen no longer lists style cards. "Without a style" is not reachable from a question yet (K1 follow-up).
- Ages: the Who screen no longer fills in age 7 for a new child and has no age selects; the Ages step starts empty ("Choose an age") and its button waits until every age is set.
- Checked by `app/scripts/verify_plan_flow.mjs` and `app/tests/planFlowFork.test.mjs`.

**What it does.** Plan's first page (K1 reel tabs v2, checkpoint C approved 2026-12-01) is one layout, with or without trips. At the top a licensed photo of the traveller's place melts into a sand ground, with a plate over it that says where that is: "Your location" when the device said so, "Your start" from Settings, or "Where do you leave from?" with "Set your start". The plate opens the start picker and never shows a spinner. Under it the question "Where to next?" with a brush stroke under one word, then one loud action, "Plan with Viantra", which starts the questions. A quiet line, "Or type it: Lisbon in May", opens the typed sheet: it recommends places as you type, a month and a budget are one tap, everything it understood is a chip you can remove, and its button says what happens next ("Show trips to Lisbon"). Then the quick starts in one even row of discs: Surprise me (the fast path, straight to priced trips), With friends (a list of the groups in play with All friends at its foot, or Friends itself with no group), From saved (with "{n} cheaper" when a kept trip's flight dropped) and, with a past trip, Like {trip}. With trips, "Your trips" follows: one segmented control (Upcoming, Planning, Past) with a count under each word, all three always drawn; the next trip is a photo card inside Upcoming, drafts are rows on the ground, and "Delete empty drafts" lives in the Planning list's More. Then "Viantra's Custom Trips", a cover-flow of photo slivers, one per kind of ready-made trip: a tap or a swipe brings a kind into focus, a tap on the open one opens that kind, the arrow opens all. No credit stands on a photo; "Photo credits" at the foot opens them. The Style tab, a half circle on the right edge, opens the Style Studio: terracotta with the style's own glyph when a style is chosen, a soft tint without, never white; it sits as high as it goes under the page face and the question starts below it. Cream and tints stand where paper white stood. Every tap that does something gives a light haptic tick, a commit (Delete, the sheet's button) a firmer one. One staged arrival when Plan is opened (once per session, never on a reload, none under reduced motion). From 1024 px the words stand left and the photo is a rounded card on the right, and the cover-flow shares a row with the trips. The questions after the door wear the approved flow comp too (K1 step D, page 5, stage 1, 2026-11-29): a head of glass discs around the waymark path with the step's name and position ("Who, 3 of 9") and the next step ("Then: When"), the question big with the stroke under its last word, the style switch as one glass pill under it, answers as paper cards with an icon tile and a line on what the answer means, likes as photo tiles with the name on the photo, and Continue in a glass bar that names the next step, pinned above the dock on a phone and at the pane's foot from 769 px. From 769 px the trail stands on the same washed ground; from 1100 px Your trip so far stands beside the setup questions as well as the guide questions (the answered rows only, each a way back; the trail shows what is to come). On Who, Create a travel style sits beside the style pill. The gear moved into a question's head on the setup questions, as on the guide questions. Every tab that starts a trip goes through the same door, `openPlan(seed)` (Travel styles 15a, 15b). A new trip asks only what its style does not hold (15c) and lands on priced whole trips: Trips for you, with the best pick, a diverse top five, themed rows, Search more and the rest under Keep looking, or, with a named place, that place's found trip (15d). The assumption bar on every landing shows what Viantra assumed (dashed) and what was given (solid), each one tap from changing. Travel styles 15a to 15u hold the detail of each part; this section covers the home, Tell Viantra, the setup order and how the old wizard was folded.

**How it works.**
1. Home (`PlanHome.jsx`, with `PlaceTop.jsx`, `QuickStarts.jsx`, `KindFlow.jsx`, `TypeSheet.jsx`, `PhotoCredits.jsx` and `components/StyleTab.jsx`): a trip is "past" when its end is before today, "upcoming" when it has a start date, else "planning" (`tripState`). Where the traveller is comes from `lib/whereabouts.js` (`resolveWhere`: here, start or none) through `lib/useWhereabouts.js`: Settings answer at first render, and the device is asked only when the Permissions API already says `granted`, so the page never prompts; a located town farther than 250 km from any catalogue town is refused, and nothing is ever written to Settings. The start picker (`StartStep.jsx`) then offers both, here and the current start. The place photo is `destinations[id].image` of the nearest catalogue town, else the season's kind (`SEASON` map). The kinds are every type of `loadJourneyIndex()` with a photo (`kindFlowModel.js`; the count shown is the list's length), the season's kind in focus; `onOpenTrips(slug)` opens Viantra's trips on that kind. The typed sheet reads its words with Tell's own parser (`typeSheetModel.js` `typedChips`, vocabulary from `flowHooks.js` `useTripVocab`), recommends through `lib/search` `suggest` with `noTokens`, and hands over `onStart({ text, seed, tell })`: typed words open Tell as before, tapped picks ride in a PlanSeed (`sheetSeed`: place and budget pinned, the month prefills When). Its interim row "I've booked something: add a booking" opens Tell for the upload until the question flow stage gives the booked question its own button. "Surprise me" is `onStart({ fast: true })`: `PlanFlow` `afterKind` calls `quickCreate(s, 'trips')`, still guarded by `quickStop` (no start, children without ages) and the trip-kind sheet. The ceiling ("A ceiling, not a guide", `budget.mode: 'cap'`) is a switch on the Budget question now that the door's budget pill is gone. The arrival is `useArrival` (session flag `carta.planArrived.v1`). Checked by `scripts/verify_plan_home.mjs`.
2. Tell Viantra (`lib/plan/parseTrip.js`): the sentence is read on the device with no model and no network. It reads places from the catalogue, month or dates, nights, adults, children and babies, likes, origin, budget (a person or the group, the trip or a day), what is booked, stay type and way of travel, in 6 languages. Each answer keeps `from: 'words'`; a screen answer always wins over the words (`tellChips.js`). Files dropped here go to parse-booking.
3. First run (T1103, `flowGraph.js` `FIRST_SETUP`, `firstSetup`): a new trip asks tell, who, when, from. Start planning goes straight to Tell; the "what do you want to plan" sheet shows only while a device trip is under way today (`tripUnderWay`). After From the trip is made with its defaults (no name, cover or buddies; all in the trip settings gear) and `quickStart.js` marks it, so `TripFlow` opens on the priced trips with no Create screen, no trip home and no questions. The trips show a refine card (`RefineCard.jsx`): "Where you sleep" (the sleep screen, back to the trips) and "Fit these to me" (the help-me-choose questions; back on the first returns to the trips). With "What are you up for" never asked the finder ranks by the persona's types (`persona.types`), else by `BROAD_TYPES` (city, culture, food), in `lib/recommend/candidates.js` `broadWhenUnasked`; no like is written or shown. Measured with `scripts/verify_plan_short.mjs`: 23 screens and 31 taps to the first priced trip before, 5 and 6 after.
   Where the traveller stands survives a reload (T1123, G4, `flowMemory.js`, session storage keyed by the device trip id): PlanFlow's setup question (not the opening, whose Start planning would begin another trip) and TripFlow's phase (the priced trips above all, never the planning engine). A trip from the short setup keeps that mark, so Back from the trips lands on the trip home whose main button reads "See your priced trips" and opens them again, instead of walking the ten questions. When on set dates with none picked says why Continue waits (`pf.when.needDates`), and the refine card says how many questions "Fit these to me" asks (`pf.refine.count`). Checked by `tests/flowMemory.test.mjs` and `scripts/verify_core_flow.mjs`.
4. Full setup order (`flowGraph.js` `SETUP`, still the trip settings' list and a trip under way's run): tell, booked, who, sleep, priority, when, from, way, airports. When drops out when bookings fix the dates; from and way drop out when flights are booked; airports is asked only when the way there may fly. A trip already under way uses `NOW_SETUP` (where now, until when) and keeps its Create screen.
5. Continue always goes to the next screen; it only skips a screen the words answered and the traveller has not seen. The help-me-choose walk also skips the answers the travel style gave (see Travel styles). Getting around is asked once, in the guide (`g:around`); the day rhythm's own getting-around and single goal are no longer separate rows in the trip settings (`tripSettings.js` `aroundOf`, `goalOfGoals`).
6. Create (a trip under way, or the trip settings). How to plan (`g:how`, the last help-me-choose question) is the whole trip (Trips for you) or the flights first (`FlightFirstScreen`, which also links to Google Flights Explore from the home airport, G12 L14). A trip with a named place lands on the place lander (Travel styles 15d); a booked trip on its trip page (15b).
7. Every door lands on a priced trip (G12 L14, 2026-11-25): the trip wizard (`GuidedTripWizard`, `planner/wizard/`) and its planning steps (Where, Stay or Trips, Your stays, Getting there, Finish) are folded. Where it went, ability by ability, is the parity checklist in `.work/2026-11-23-plan-rethink/progress.md` (B7b): countries and places come from the door's line and the place pages, the route and nights from the lander (`knowTrip`: `lib/cartaRoute.js` `routeOrder`, `allocateNights`) and the trip page's stop editor, booked beds from the booking route and `tp.setOwnStay`, each leg's way and own price from the trip page's Getting there (`TravelLegsSection.jsx`, `lib/flights/flightChoices.js`), the recap from the assumption bar, the finish from the trip page and Ready to book. A `?tab=trip&cc=XX` link opens Plan on that country through `openPlan` (App, `openTripForCountry`), and a seed over an open trip asks "Add to <trip> / New trip" (S15) where the modal wizard (E12) opened before.
8. Landing on the trip page (`TripPlannerTab.handleWizardComplete`, the name kept from the hand-over it was built for) sends the launch metric `trip_priced` (surface `built`) and the funnel step `priced_draft`, as the wizard's Finish did.
9. Dates: exact days or nights in a month, up to `MAX_TRIP_NIGHTS = 60` (`WhenScreen` in `setupScreens.jsx`, the When chip on the assumption bar).

**Data behind it.** Device trips in `carta.trips.v1` (`tripsStore.js`), one trip planned at a time in the planner draft keys; signed-in trips in Supabase `trip_plans` and `trip_plan_stops` (migration 002). Prices from the price engine and the flight sweep.

**Where it lives.** App: `continent-app/src/planner/flow/` (`PlanFlow.jsx`, `PlanHome.jsx` with `PlaceTop.jsx`, `QuickStarts.jsx`, `KindFlow.jsx`, `TypeSheet.jsx` and `PhotoCredits.jsx`, `TripFlow.jsx`, `QuestionScreen.jsx`, `setupScreens.jsx`, `questions.js`, `flowGraph.js`, `tellChips.js`, `tripSettings.js`, `AssumptionBar.jsx`), `continent-app/src/planner/finder/`, `continent-app/src/lib/plan/`, `continent-app/src/lib/cartaRoute.js`, `continent-app/src/planner/tripsStore.js`. Latest: `T1103`, `T1044-plan-home-head.md`, `T1002-door-fit.md`.

**Limits.**
- A stop takes up to 60 nights in the trip settings and the booking import alike (`MAX_TRIP_NIGHTS` from `lib/tripDates.js`, owner T812-b, 2026-11-12). A long stop is priced night by night with no long-stay discount; discounts wait on T173-d (T101-b).
- One month starts on different days across Explore and the finder (row T815-a); the minimum trip date also differs (row T815-c).
- An account trip opened from Plan home while signed out opens empty (row T809-b).
- Saving without an account keeps one trip while the home lists many (row T809-c).
- The wizard's older drafts (`plannerStore` `wizard`) are still read by `tripSettings.js` `fromDraft`, so a trip planned before the fold opens with its answers; nothing writes that shape any more.
- Some wizard-only CSS (scoped under `.trip-wizard-modal`, `wz-`, `wready-`, `guide-` in `12-guided-trip.css`, `19-guide-ratings.css`, `planners-held.css`) is now unused; `88-pf2-wizard.css` went with the fold, the rest waits for a CSS clean-up (G12 follow-up).
- "Add a past trip" now sits only in My trips for most travellers (it lived on the trip-kind sheet, now shown only while a trip is under way) (row T1103-c).
- The help-me-choose walk that refines the trips is still ten questions for a trip with no travel style (row T1103-d); with one it asks only what a style cannot answer.

### The traveller's trip page

**What it does.** One page for a planned trip, in tabs: Overview (what it costs, the route, a map), Itinerary (stays, hops, fares, tools, export, before you go), Costs (the receipt), Days and Notes. The traveller can rename the trip, change dates, people and origin, change a flight, swap a city, add or remove stops, move nights, mark what is booked, add what they paid, share and export, and undo any change.

**How it works.**
1. Tabs (`TripPlannerTab.jsx` `TRIP_TABS`): overview, itinerary, costs, notes (the Days tab folded into the day planner's one day overview in K1 step D, stage 6; `?tt=days` now opens the overview tab). The tab rides in the URL as `?tt=`. From 1024 px the map and the tools stay in a side column. Since K1 step D, page 5, stage 5 (2026-11-29, the approved flow comp) the page opens on the cover photo with the countdown and booked pills and the name on it (white only once the photo has loaded; the photo shimmers until then); on a phone the round buttons are glass discs over it. "What the price depends on" (`TripSummary.jsx` `.tpg-setc`) is the one settings door: When, Who, From and Stay each open their own editor, Change opens Change your trip, a value Viantra guessed is marked on its own cell (a dashed inset and a Guessed tag) with one "Check n guesses" in the card head (it opens the trip settings, as the guess chips did), and its foot holds the style switch (`AssumptionBar foot`); More is the menu's Trip settings. The journey line's pills carry the stop numbers and the names stand under it as a wrapping list, so no name is cut off. With no budget the budget line is its empty state (an outlined ring with Set a budget); the price note is one muted line with an info mark. The cost card is figure first (ink label, the total in whole euros, a person's share, "€x paid" and "€y still to plan" chips, each part a row with Paid on the traveller's own parts from `bookedSplit().marks`, Not yet, the rows rounded to add up to the total with no Rounding line, the budget as a ring and one line); the icon-only train is gone. Up to 1023 px Plan your days sits in a glass bar above the dock; from 1024 px it is the cost card's primary and the side column starts at the top, beside the cover. K1 reel tabs v2, costs commit 3 (2026-12-02, comp checkpoint-d23 round 5): the Costs tab (`planner/trip/costs/CostsTab.jsx`, `useTripCosts.js`, `lib/costs/costsView.js`) holds the estimate and what was really paid in one list. Its head is Paid so far (`lib/costs/paidSoFar.js`, the one figure the cost card's paid chip also prints) for the group or a person against the estimate, and your own balance with Settle up. Costs: a line per plan part with what is paid on it (the estimates rounded to add up to the total, the cent left on the largest, `fitCents`; no Rounding line, also gone from the cost card), then the costs added on the trip (Today and Yesterday, the food line and the spend line while under way), All spending, and under them the budget, the open jaw choice, the price notes, Add what you paid and the receipt line by line. Balances: a row a person with a signed figure and a word, green gets back and red owes (`--money-plus`, `--money-minus`, the only place those colours are used), wink tags, a tap for who paid what and the face photo; Settle up lists the fewest payments with Mark as paid, Pay with the payee's link, Nudge, ending in All settled; the crew bar (Add people) sits under them. Pinned below 1024 px: Add a cost, Say it, Scan (on the device); Plan your days stays on the Itinerary tab there. The add sheet saves in one step; voice fills what it heard. The rows come through `costs/useLedger.js`: this phone (offline, as before) or a Friends group's once the costs are moved there. Checked by `scripts/verify_costs.mjs`.
2. Totals: every figure comes from the price engine through `lib/tripTotal.js` `tripLines`; the page adds no price of its own. The cost card (`CostCard.jsx`) shows the total and four groups: flights, getting around, stay, food. Stay and food open the Style Studio at where you sleep and eat. `BudgetCard.jsx` sets the total against the person's budget. The umber signature variant (T1122, G3) is built behind `COST_CARD_UMBER = false` in `planner/trip/costCardVariant.js`: the total on `--text-total`, a cost bar on a cream track (flight `--sun-400`, getting around `--sun-800`, bed `--action`, food `--lagoon-600`, a missing group as a dashed mark), the rows on an `--umber-700` band, one cream primary in the foot. Off for travellers until the owner approves the direction (row T1122-a); preview with `?cc=umber`, back with `?cc=arc` (kept for the tab's session).
3. Editing:
   - undo and redo for every change (`editHistory.js`): up to `HISTORY_CAP = 50` steps, repeated changes within `COALESCE_MS = 900` ms are one step, a 6-second Undo message
   - change trip (`changeTrip.js`): the three start days before and after, none in the past, each with what it does to the total
   - change flight (`changeFlight.js`): every flight of that day from the live search that fits the flight preferences, cheapest first, priced for the party against the current one
   - swap city (`swapCity.js`): search by name, or "Help me choose" ranked the way Explore's For you ranks, within 60, 150 or 400 km (`REACH_KM`)
   - nights difference (`Balance.jsx`, `lib/tripBalance.js`): where added or removed nights go, each option with its effect on the total
4. Ready to book (`ReadyToBook.jsx` `bookRows`): the flight there, each stay, each hop, the flight home, each with a link out and "Add what you paid". Since K1 reel tabs v2 (judgement trips 2) the parts show once, in the route: the flight as one cream pass (airline, "One of two flights", the codes and times on the dashed line, the figure in whole euros where the engine's figure is whole, else cents on every part so the makeup adds up, "Change" as words, one terracotta Book to Google Flights, Own fare as a quiet line under it), each stay and hop with its own Book links; a way there or home with no pass keeps its Google Flights Book in the route's head. The trip kit's Bookings row counts the rows of the Bookings sheet it opens (`TripItinerary.jsx`: the trip's booking rows and the ones the traveller added, ticked in that sheet), so a tick there moves it (judgement trips 4; before, it counted `bookedCount(bookRows)`, another list). The swipeable Still to book passes (`BookPasses.jsx`) are gone.
   - Reel layout (K1 reel tabs v2, trips stage): the photo head (back, heart with "Saved" for two seconds, Share, dots; the line "dates, people, from" with its pencil; the countdown stub), three tabs (Itinerary with the days to plan, one a night, the count "Day 1 of n" and All days use; Costs; Notes), the day strip with the towns bracketed (on a phone every day shares the width down to 36 px, past nine days it scrolls, and the map is a More row), the route, then the trip kit and Before you go as rows and cream cards on the sand. Getting around with no fare on a trip that flies reads Not yet (`lib/price/tiles.js` `tileNotYet`), as on the found trip, and the total reads "so far" while a line is Not yet. From 1024 px two panes: the head, tabs and route on the left, the price column beside them from the head's top on the sand, sticky, with Plan your days pinned at its foot; below 1024 px Plan your days is pinned with the total. Judgement plan B, part 1 (2026-12-02, the trip page matched to the approved picture; look only, every control does what it did): the photo is 206 px on a phone (`--trip-head-photo-h`) with the pane rising 24 px over it (`--radius-pane`), and a 150 px banner from 1024 px; it carries the name, the one line ("12 to 19 Jan, 2 adults, from Brussels": one month named once, the airport's code left to the pass) and the stub, nothing else. "Check n guesses" moved off the photo into More (same call). The tabs are one pill track. A flight Viantra priced is a whole pass (`ItinFlight` in `TripItinerary.jsx`): the airline's mark (`AirlineMark`) and name on a sand band with "One of two flights", the day, the flight number when the leg carries one, the two codes with the time and the town under each (the town from `meta.origins` or the stop whose own airport it is, else left out), the plane on the dotted line with the stops (no length: the leg carries none), the tear, the figure with "for two, cabin bag in" on one line, "Change" and one "Book". How the figure is made (seats times the fare plus the bags) stays in the pass for a screen reader and for `verify_plan_trips.mjs`. "Own fare" is a quiet row on the route's line beside its pass (same `PaidField`). Under the pass the route is rows on one drawn line: the way from the airport, each stay as one row (the day it starts, the bed's kind, "town, n nights", the figure, the dots) and "Add a stop". A stay's own controls (check-in and check-out, the nights stepper with its balance question, the bed's kind, the booking links, Own price, Add a day trip) open from its dots, above Move up, Move down, Swap city and Remove (`MoreMenu` children); the row's mark is the drag grip when there is more than one stop. The "Your route" title is for screen readers only; the kit and Before you go follow the route. Plan your days sits over the ground's melt with the total and "for two". More reads Undo, Redo, Trip settings, Replan the route (dimmed with "Needs three stops or more" under three stops), Photo credits (the cover's author and licence, a link to its file page, absent until known), then Check n guesses, Rename the trip, Open the map (phone) and Start over last. Share has who can see it as one track ("Only me", "Friends", "Anyone with the link"), then one list: Copy link ("Copied" on the row's end), PDF, Calendar file, My Maps file, Open in Google Maps (two stops or more) and Share trip (the trip as text). More and Share sit on the stone with a round cream cross. From 1280 px the Itinerary is three columns: the tabs and the day strip, the route, the price column. Not drawn: "Invite to plan along" (no such function yet) and a flight's length.
5. Days tab (`TripDays.jsx`): one card a day with its place, first planned stops, activities from bookings and the traveller's own ideas. No price on a day.
6. Own ideas and notes (`ownIdeas.js`, `TripNotes.jsx`): ideas up to `IDEA_MAX = 140` characters, day notes up to `NOTE_MAX = 400`.
7. Share (`ShareSheet.jsx`): who can see it, copy link, PDF (behind the pass), calendar and maps export.

**Data behind it.** `trip_plans` and `trip_plan_stops` for signed-in travellers, the device draft for guests; trip extras (ideas, notes, expenses, imported bookings, photos) in the `day_plans` payload (migration 004) and in localStorage. Live flights from `/api/flights`.

**Where it lives.** App: `continent-app/src/planner/TripPlannerTab.jsx`, `continent-app/src/planner/TripSummary.jsx`, `continent-app/src/planner/TripItinerary.jsx`, `continent-app/src/planner/PlanTotal.jsx`, `continent-app/src/planner/trip/`. Docs: `archive/execution-2026-11-11:archive/docs-2026-11/ITEM_PAGE_DATA_CONTRACT.md`. Latest: `T1001` to `T1017-days-prompt-names.md`.

**Limits.**
- Deleting a trip on Plan home asks for a confirm rather than an Undo (row T809-a).
- The old planned-trip workspace is still reached with zero stops (row T821-a).
- A trip rebuilt from storage sums its slots on a swap instead of one fresh quote (row T818-a).

### Day planner

**What it does.** The traveller plans what to do each day in each town: where they start, which days, ideas they already have, and then either let Viantra plan, chat with the Viantra bot, or pick places from a map and list. Each day becomes a timed walking route with stops, walking legs, lunch, and costs.

**A day inside a trip since K1, reel tabs v2, judgement trips 3 (2026-12-02).** The order at every width is the head, the day strip, the name ("Tuesday in Rome", the weekday in the app language, `day.title`), below 1024 px the drawer's handle says the name and the pills lead the sheet, so the half sheet opens on them and the first stop; one row of pills (stops, km on foot as the sum of the walk rows as they print, with a tick once every walk is checked, about n steps, the hours from leaving to the last stop, the town's usual high that month on a dated day, tickets (with some "Not yet": the known sum "so far" and how many are not priced, or only that count), the bed, a pill for walks too long only while one is flagged; `days/DayStart.jsx`), a quiet line while the walks are being checked or could not be checked offline, the stops, "Add a stop". The Ask Viantra door is the pane's foot: the drawer's footer below 1024 px, under the scrolling column from 1024 px; nothing scrolls under it. The day's More (`days/DayHead.jsx`) holds This day: Detail (list, parts, by the hour) and the pace as choices, each under a small visible caption, and Best order as a row that asks in a short sheet first (Keep or Reorder). The Leave row and the panel head ("Your day", Fill, Detail, Best order) are gone. Filling a day wears the calendar mark (`HouseIcon.fillDays`); the speech mark is Ask Viantra's alone. The phone screen and its stage clip (`overflow: clip`): a row scrolled into view after a stop is added once scrolled the whole screen and showed white under the sheet. All days on a phone has the quiet strip, not the dark plate. From 769 to 1023 px the day kit and About the town sit beside the day on the sand as rows with a hairline, sticky, so the sheet's edge never cuts them.

**How it works.**
1. Steps (`DayPlannerTab.jsx`): stay (where the day starts), when (which days), ideas (places they want), how (Viantra plans, the chat, or pick yourself).
2. The candidate deck (`dayDraft.js` `pickerDeck`): quality-ranked catalogue places within `MAX_POI_KM_FROM_CITY = 20` km of the town, with transport hubs, municipalities and shops filtered out. Must see is capped at 8 and "worth adding" at 16. Places the traveller named are always on the deck.
3. Draft limits (`feasibilityLimits`):
   - paces: relaxed 4 stops and 5.5 hours, balanced 6 and 7 hours, packed 8 and 8.5 hours
   - day length: half (4 h, 3 stops), full (7 h, 6), long (9 h, 8)
   - walking: light keeps stops within 1.2 km of the day's centre, moderate 2.5 km, lots 4.5 km
   - visit style scales each stop's time: quick x0.7, standard x1, deep x1.45
   - visit times by kind (`KIND_DWELL`), for example museum 90, cathedral 40, viewpoint 25 minutes; 40 when unknown
4. Several days (`lib/daySpread.js`): seeds start from the most important place, then the place furthest from every seed; k-medoids groups places by neighbourhood; days are balanced by minutes (a day a third over its share hands its edge place to a lighter day); day 1 is the nearest group; each day is walked in the shortest open path (nearest neighbour, then 2-opt).
5. Routing (`lib/dayRoute.js`, `lib/routing.js`): every leg is routed on footpaths by OSRM (`routing.openstreetmap.de/routed-foot`). A leg is ok, long (over `PACE_LEG_KM` 1.5, 2.2 or 3 km by pace; 0.9 km step-free), detour (path over 2.5 times the straight line and 1.5 km longer), unrouted, far (over `FAR_KM = 18` from the start), ferry, or unreachable (an end over 350 m from any path). Only ok and long are drawn as walks.
6. Schedule (`daySchedule.js`): day starts 09:30, measured to 18:00, lunch of 45 minutes after 12:30, dinner of 75 minutes from 18:00. A stay over 2.5 km from the first stop is drawn as a ride, not a walk.
7. Walking budget in steps (`lib/steps.js`): the traveller answers in steps (5,000 to 20,000), converted at `STEPS_PER_KM = 1350` to `maxWalkKm` for plan-day.
8. DayRail ("Your trip" card, `DayRail.jsx`): what a day costs one person at the traveller's Lifestyle, the answers that shape the day, and on the Places step one line a day with the places in walking order.
9. "Let Viantra plan them" (`days/AutoPlanBar.jsx`): plans every day one by one with plan-day, shows progress, and on a failure says how far it got and offers the rest again or the Trip Pass. Since K1 step D, page 5, stage 6 (2026-11-29, the approved flow comp) Plan your days (`flow/DaysPrompt.jsx`) offers three answer cards with drawn icons and a line each: Plan them for me, Let's plan them together (the Viantra bot), I'll plan them myself, with the pace right under them; the pace is saved with every way. One pace vocabulary everywhere: Relaxed, Balanced, Packed (`tp.pace.*`; the setup question `r:pace` uses them with a line each). The run stays on the days overview: the rows fill in as each day is planned (the day in hand ringed and shimmering, the rest "Next"), under an ink bar with the day, the town, Stop and a light progress bar. There is one day overview (`days/TripDaysOverview.jsx`): "Your days" with its stroke, the trip and dates, each day a row with its number disc (terracotta once planned), the town and date, its first places by name (booked activities and own ideas put on the day included) and photo thumbs, Fill this day on an empty row, one Fill n empty days, and the traveller's own ideas under the rows, then the ideas for each town. The trip page's Days tab and the overview's money tiles are gone (the cost stays on the trip's cost card). A day (K1 step D, stage 7): on a phone the map with the drawn route and numbered pins sits on top and the sheet opens at half; the sheet leads with the day pills (paper cards, the weekday over the date when the trip has dates, "Day n" otherwise, the day in terracotta), then the day's name big and tight with the terracotta stroke under its last word, then the stops as paper cards (the time when the Detail level shows the clock, the name, the cost line, the photo with its number on the right); the panel's Detail, Fill this day, Best order and Viantra's summary follow the stops. On a wide screen Start your day and the hours are one compact row under the head; on a phone that row follows the stops (the quiet strip line says the hours; the dark plate strip is gone on a day). After the stops: Open in Google Maps (ghost) and Change this day (primary, the same day planner as Ask), then one quiet row with Save day plan, the pace and Plan it in a few words, then the town chips and the receipt row. No day price on a day page (owner note): no day figure in the strip, the cost bar (All days only, the trip's total) or Start your day; the day's receipt opens from a quiet "What this day costs" row at the end of the day. "Plan them for me" fills every day it counts: the answer is put on the map against the full place list it was asked with, and a day that gets no place is not counted (`days/useDayAiApply.js`). The day map frames the shown day on every day change: a route framing clears the padding an earlier easeTo left on the map, and lands after a resize that stopped it (`map/TripMap.jsx`; `scripts/verify_day_autoplan.mjs`).
10. Export: calendar file (`dayPlanIcs.js`), KML (`dayPlanKml.js`), and Google Maps directions (up to 3 stops on a phone, 9 on desktop).

**Data behind it.** Place POIs from `public/poi` shards. Day plans in localStorage `carta.dayplans.v1` (guests included), documents in IndexedDB (`dayFileStore.js`), synced for signed-in travellers to Supabase `day_plans` (migration 004) with newest-wins merging and delete tombstones.

**Where it lives.** App: `continent-app/src/planner/DayPlannerTab.jsx`, `continent-app/src/planner/DayRail.jsx`, `continent-app/src/planner/days/`, `continent-app/src/planner/dayDraft.js`, `continent-app/src/planner/daySchedule.js`, `continent-app/src/planner/dayPlanStore.js`, `continent-app/src/planner/dayPlanSync.js`, `continent-app/src/lib/daySpread.js`, `continent-app/src/lib/dayRoute.js`, `continent-app/src/lib/routing.js`, `continent-app/src/lib/steps.js`. Latest: `T1015`, `T1016-notes-lines.md`.

**Limits.**
- Opening hours are not in the catalogue; each stop says "Check hours" instead.
- The open day (`carta.dayOpen.v1`) is not part of a trip snapshot, so switching trips keeps the other trip's open day (row T809-e).
- Co-planners do not share the day plan (migration 020).

### AI day plan (plan-day)

**What it does.** "Let Viantra plan" turns a town and the traveller's answers into a walking day (or up to 7 days) chosen from Viantra's own researched places, with one line on why each stop fits. The traveller can ask for a change ("fewer steps", "more food") and get a new plan.

**How it works.**
1. Input: the client builds a deck of up to 24 catalogue places (`buildAiCandidates`, default 22) with id, name, kind, category, rating, must see, visit minutes, coordinates and a 150-character description. Named places are forced onto the deck as must see. Payload also carries date, group size (1 to 20), pace, vibe, avoid hills, free text (280 characters), language, the stay, days (1 to 7), a whitelisted chat profile (companions, start time, steps 1,000 to 40,000, moods, food, diet, crowds, indoor, step-free, weather) and up to 8 must-include places.
2. Auth: a signed-in user is required (401 `auth` otherwise). Fewer than 3 candidates returns `too_few`.
3. Server trims the deck (`sanitizeCandidates` keeps the first 28; `selectCandidates` keeps must-see and named places, then ranks the rest by rating minus 0.15 a km past 5 km from the day's centre, up to 30 + 12 per extra day). `PROMPT_TRIM=false` turns the trim off.
4. Quota before cache (`ai_consume` RPC, kind `plan`): free tier 2 plans that never refill (migrations 021, 044), Trip Pass 60 plans and 40 grounded over 60 days (007, 053), Year Pass 300 plans and 120 grounded over 365 days, global ceiling `AI_GLOBAL_DAILY_CAP` 200 a day. Refused calls return 429 `user_cap` or `global_cap` and are logged to `ai_cap_events`. Two free refines per plan within 24 hours (`REFINES_FREE = 2`), proven by an HMAC-signed token.
5. Cache: `ai_plan_cache`, SHA-256 of the request (model chain, place, month, date, answers, trimmed deck, refine, profile, days), key version `CACHE_KEY_VERSION = 6`, valid 7 days. A hit still costs a unit. Hits and misses go to `ai_cache_events`.
6. Model: Gemini `generateContent` with structured output (`RESPONSE_SCHEMA`: summary, stops with id, name, arrive, dwellMin, why, inCatalog, isEvent). Temperature 0.25 (0.45 for a refine), `maxOutputTokens: 8192`. Chain `GEMINI_CHAIN` in `supabase/functions/_shared/aiModels.mjs` (re-exported as `DEFAULT_MODEL_CHAIN`): `gemini-flash-lite-latest`, `gemini-3.5-flash-lite`, `gemini-flash-latest`, `gemini-3.1-flash-lite`, overridable by `GEMINI_MODEL` and `GEMINI_MODELS`, or by `AI_PLAN_DAY_PROVIDER` and `AI_PLAN_DAY_MODELS` (T1137). The call goes through `aiModels.callModel`: 429 or 404 falls over, a 5xx is retried once and then falls over, a timeout falls over, within one budget of 80 s (first try 40 s, later 25 s, minimum 8 s). See the AI gateway bullet under platform.
7. Prompt rules: every stop must be a candidate id; minimise backtracking; summer heat puts indoor stops between 13:00 and 16:00; large groups (5+) walk about 20 percent slower; profile lines are added only for answers given; named places must all appear; output in the traveller's language with no em or en dashes. Prompt version is not labelled beyond the cache key version.
8. Events: with "events" ticked and a `ground` unit left, Google Search grounding runs and up to 2 festivals or markets come back, listed beside the day as "confirm this year's dates", never routed. Free tier has 0 grounded units, so the function skips grounding and says why in `meta.groundingSkipped` (`tier` or `cap`); the Viantra bot says it before the run instead: with the switch ticked by a signed-in free traveller at 0 searches, `ai.eventsNeedPass` and a See passes link that opens the `ground` gate (`CartaChatPlanner.jsx`, `useCredit` `groundLeft` and `paid`; ROADMAP H14). `AI_ENABLE_GROUNDING=false` turns it off.
9. Validation (`sanitizeAiStops`): a stop must reference a real id from the trimmed deck (name and coordinates come from Viantra, not the model); duplicates and fake ids are dropped; at most `10 x days` stops (max 40). Non-catalogue stops are never routed. Fewer than 2 stops returns `ai_bad_output`.
10. Re-timing (`scheduleDay`, one day only): order kept unless 2-opt is over 12 percent and 400 m shorter; walking budget `DEFAULT_MAX_WALK_KM = 12` or the traveller's own; a leg over `MAX_LEG_KM = 6.5` or a stop past the budget is dropped (`farDropped`); lunch 75 minutes after 12:30. Several days are split and routed by the app (`daySpread.js`). Fewer than 2 timed stops returns `too_few`.
11. Failure: any failure after quota refunds the unit. The client maps every code (`no_auth_config`, `auth`, `user_cap`, `global_cap`, `no_ai`, `too_few`, `ai_busy`, `ai_error`, `ai_timeout`, `ai_bad_output`, `network`) to the built-in deterministic planner.

**Data behind it.** Supabase tables `plan_tiers`, `ai_usage` (RPC `ai_consume`, `refund`), `ai_plan_cache`, `ai_cache_events`, `ai_cap_events`, model events (migration 028). Secrets: `GEMINI_API_KEY` (from a Google Cloud project with billing, required for EEA users), `GEMINI_MODEL`, `GEMINI_MODELS`, `AI_GLOBAL_DAILY_CAP`, `PROMPT_TRIM`, `AI_ENABLE_GROUNDING`.

**Where it lives.** Backend: `supabase/functions/plan-day/index.ts`, `supabase/functions/plan-day/logic.mjs`, `supabase/functions/_shared/passes.mjs`, `supabase/migrations/006_ai_day_planner.sql`, `007_passes.sql`, `021_free_tier_once.sql`, `044_payments_quota.sql`, `053_pass_subscriptions.sql`. App: `continent-app/src/planner/aiDayPlan.js`, `continent-app/src/planner/CartaChatPlanner.jsx`, `continent-app/src/planner/days/AutoPlanBar.jsx`. Docs: `supabase/functions/plan-day/README.md`.

**Limits.**
- The server keeps only the first 28 candidates, so the trim limit of 30 or more never binds (observed in code).
- The cache key does not include whether a plan was grounded, so an ungrounded events plan can be served to a paying traveller (row T327-a).
- `ai_plan_cache` rows are never deleted (row T319-c).
- "Let Viantra plan them" on a 7-day trip spends up to 7 plans and was only walked with the mock seam (row T823-a).
- The live refund path is unchecked (row T037-b).

### AI town suggestions (suggest-city)

**What it does.** In the day planner's town picker the traveller describes what they want ("a quiet coastal town, not touristy") and gets 3 to 5 towns for a day trip from their stay, each with one reason. Paying travellers can get real places beyond Viantra's catalogue through live search.

**How it works.**
1. The client builds candidates from catalogue towns within `SUGGEST_TOWN_KM = 300` km of the stay, top rated first, capped at 150 (`SUGGEST_TOWN_CAP`), then `buildCityCandidates` keeps 120. Gateways are excluded. Chat moods are translated to suggest-city's focus (nature or city) and interests.
2. Server: signed-in user required; at least 3 candidates; free text up to 160 characters; up to 8 interests; candidates cut to 150 with up to 6 tags each.
3. Grounding: on by default (`AI_ENABLE_CITY_GROUNDING`), used only when the traveller has a `ground` unit left (`resolveTier`). A free user gets a catalogue-only answer.
4. Quota before cache: one `ground` unit if grounded, else one `plan` unit, from the same allowance as plan-day. If a `ground` consume loses a race it degrades to `plan` and ungrounded.
5. Cache: `ai_plan_cache`, valid 7 days; the stay is rounded to about 1 km in the key.
6. Model: through `aiModels.callModel` (feature `suggest-city`, T1137), the same Gemini chain and rules as plan-day with a budget of 80 s (first try 45 s, later 25 s); `AI_SUGGEST_CITY_PROVIDER` and `AI_SUGGEST_CITY_MODELS` switch it. Before T1137 a timeout ended the request; now it falls over while budget is left. Temperature 0.3, `maxOutputTokens: 8192`. Ungrounded calls use a strict `responseSchema`; grounded calls cannot combine search with a schema, so the JSON shape is spelled out in the prompt and parsed loosely (`parseModelJson`: direct parse, fenced block, outer braces). Grounding needs a provider with live search (only Gemini).
6a. Guard (T1137, closing T1117-c): `guardCityInput` scrubs the wish and drops a candidate whose name, country or tag is an injection, before the cache key; the guard's rules go in the system slot; `guardCityOutput` rejects an answer that is not `{suggestions[]}` and repairs name, country and why; the payload, fresh or cached, passes `guardCityPayload` (an off-schema cached row is a miss). `meta.guard` lists what was scrubbed, dropped or repaired. The wish is not yet fenced as a data block, because that changes the prompt text (row T1137-c).
7. Validation (`sanitizeSuggestions`): at most 5; a catalogue pick must be a real candidate id; a web discovery needs coordinates within 400 km of the stay.
8. Failure refunds the unit; the client keeps the normal town list.

**Data behind it.** Same Supabase tables and secrets as plan-day; the catalogue's towns and ratings.

**Where it lives.** Backend: `supabase/functions/suggest-city/index.ts`, `supabase/functions/suggest-city/logic.mjs`, `supabase/functions/suggest-city/README.md`. App: `continent-app/src/planner/aiCitySuggest.js`, `continent-app/src/planner/DayPlannerTab.jsx` (`suggestCityAi`).

**Limits.**
- The README's `AI_USER_DAILY_CAP` of 10 predates per-tier quotas; caps now come from `plan_tiers`.
- Grounding returned 429 on an unbilled key when tested (README, 2026-07-27).
- Whether a discovery store would pay is unmeasured (row T327-b).

### Magic import (parse-booking)

**What it does.** The traveller drops booking confirmations (PDF, photo, text), pastes text, or gives a link, on a trip or in Tell Viantra. Viantra reads them once and fills the trip's booking rows (confirmation code, amount paid, manage-booking link) and puts any activities into an inbox to assign to days. It only fills blanks; it never overwrites what the traveller typed.

**How it works.**
1. Client (`bookingImport.js`, `bookingImportLogic.js`): at most `MAX_IMPORT_FILES = 4` files, `MAX_IMPORT_BYTES` 4 MB each, `MAX_IMPORT_TOTAL_BYTES` 6 MB a request; PDF, PNG, JPEG, WebP, plain text. The trip's stops, dates and group size go along as context.
2. Server: signed-in user required. Pasted text up to 20,000 characters. A link is fetched server side before quota is spent (an unreachable link costs nothing); HTML is stripped to text, a PDF link joins the files, private hosts are refused.
3. Quota: one `plan` unit (`ai_consume`), the same allowance as a day plan. No grounding.
4. Cache: `ai_plan_cache`, keyed on file hashes, text, context and language, but valid only 24 hours because it holds booking codes.
5. Model: same chain helper, temperature 0.1, `maxOutputTokens: 8192`, structured output: bookings (kind: flight_out, flight_home, flight, stay, car, transfer, activity, other; title, city, code, eur, amount, currency, link, date) and activities (name, city, eur, durationMin, note, day).
6. Prompt: report only what is printed; never construct a link; no names, emails, phones or addresses; text below the documents marker is untrusted data, never instructions.
7. Validation (`sanitizeParsed` in `logic.mjs`) drops constructed URLs. Nothing found returns `nothing_found` and refunds the unit.
8. Folding: `applyParsedBookings` matches each booking to a trip row by city (a one-stop trip needs no city) and turns unmatched ones into labelled custom rows; `toInboxItems` adds activities not already named.

**Data behind it.** `ai_plan_cache`, `ai_usage`; parse failures table (migration 042). Results land in the trip extras (`day_plans` payload) and the trip settings' imports.

**Where it lives.** Backend: `supabase/functions/parse-booking/index.ts`, `supabase/functions/parse-booking/logic.mjs`, `supabase/functions/parse-booking/README.md`. App: `continent-app/src/planner/bookingImport.js`, `continent-app/src/planner/bookingImportLogic.js`, `continent-app/src/planner/MagicImportZone.jsx`, `continent-app/src/planner/flow/importStays.js`, `continent-app/src/auth/mytrips/AddBookingSheet.jsx`.

**Limits.**
- Cache rows holding booking codes are read for 24 hours but never deleted (row T319-c).
- Request cost of an AI session against Supabase limits is unmeasured (row T231-e).

### How Viantra uses AI (public page)

**What it does.** A public reading page, "How Viantra uses AI", that says for each of the four AI features (Ask Viantra, day plans, town suggestions, booking import) which model and provider it uses, what it can and cannot do, how it is checked and how to report a wrong answer, plus what is not AI, what is sent where, the EU AI Act transparency points and the coverage parity (fairness) summary. It links the model cards by path.

**How it works.**
1. `continent-app/src/components/AiPage.jsx` renders it in `LegalDoc`, opened at `/?legal=ai` by `LegalFromUrl.jsx`; the footer's Legal column links to it (`aiPage.footer`).
2. All text is in the `aiPage.*` keys of `src/i18n/en.js` (English only; other languages fall back to English until a native check, row T1156-b). Figures in the text are copied from task reports: Ask from T1136 and T1141 (200 questions, hit@10 0.930, recall@10 0.568, grounding 0.996 of 689 checks, 25 of 30 refusals), plan-day from T1148 (20 test towns, judge kappa 0.898 against the rules, not yet against humans), parity from T1145 (43 countries, 310 regions, 100 gaps).
3. "Report a wrong answer" is a `mailto:` to `SUPPORT_EMAIL` with a subject. There is no in-app report button yet (row T1156-d).
4. The model cards are `docs/ai/model-card-ask.md`, `model-card-plan-day.md` and `model-card-tagger.md` (a stub until the F2 tagger exists). A figure changed in a card is changed in the `aiPage.*` text in the same commit.
5. Check: `node scripts/verify_ai_page.mjs` from `continent-app/` (a harness page, no catalogue needed): phone and desktop width, sections, figures, mailto, no dashes, no overflow, footer link, Escape.

**Since T1215.** Every model-written text carries `AiMark` (`components/AiMark.jsx`: "Written by AI" with a link to `?legal=ai`): Ask's written sentences and list replies, the plan-day modal and day bot plans, the imported plan summary and the town suggestions. A Report button on Ask turns and day plans writes to `ai_reports` (migration 074) through the `ai_report` RPC: no account id, a salted hash of the address, 5 an hour per source and 300 an hour in all, kept 180 days, read with `admin_list_ai_reports`; before 074 is live the client offers the mail link instead (`lib/aiReport.js`). Model cards also exist for suggest-city and parse-booking, with a parse-booking failure-case set (`scripts/eval/parse-booking/failures.json`, `tests/parseBookingFailures.test.mjs`).

**Where it lives.** App: `continent-app/src/components/AiPage.jsx`, `continent-app/src/components/LegalFromUrl.jsx`, `continent-app/src/components/SiteFooter.jsx`, `continent-app/scripts/verify_ai_page.mjs`, `continent-app/scripts/ai_page_harness/`. Docs: `docs/ai/`.

**Limits.**
- English only (T1156-b); the EU AI Act reading is the team's, not a lawyer's (T1156-a).
- No visible "written by AI" label on answers yet (T1156-c).
- The privacy policy does not yet name Ask Viantra's processing by Cloudflare Workers AI (T1156-f).

### Past trips

**What it does.** The traveller can log a trip taken before they used Viantra: places, dates, who came, how they travelled, where they slept, what it cost, a rating, a story, a tip for friends and up to 8 photos. It then shows in My trips and the travel record exactly like a lived trip.

**How it works.**
1. Skeleton (`pastTrip.js`): signed in, it is saved as a normal trip plan with stops dated in the past; as a guest, as a device day plan. Nights are split over the places (`splitNights`) and can be moved one at a time.
2. A place not in the catalogue is geocoded on request with OpenStreetMap Nominatim and stored with a `past:` id and its own coordinates.
3. Memory (`pastTripMemory.js`, `MEMORY_VERSION = 1`): spend categories flights, stay, food, transport, activities, other; modes fly, train, bus, car, ferry, bike, walk; stay kinds hotel, apartment, hostel, camping, friends, own, other. The spend also writes rows into the trip's expense ledger tagged `src: 'memory'`; re-saving replaces only those rows.
4. Photos: at most `MAX_PHOTOS = 8`, resized to a 1,000 px edge, JPEG quality 0.72, about 1.6 MB budget, stored as data URLs.
5. The friends tip shows only on a trip shown to friends while the Tips switch in Together is on (migration 056).

**Data behind it.** `trip_plans` and `trip_plan_stops` (signed in) or `carta.dayplans.v1` (guest); the memory in trip extras, synced through `day_plans`.

**Where it lives.** App: `continent-app/src/auth/pastTrip.js`, `continent-app/src/auth/PastTripForm.jsx`, `continent-app/src/auth/pastTripMemory.js`, `continent-app/src/auth/TripMemoryView.jsx`, `continent-app/src/auth/tripCrew.js`, `continent-app/src/lib/geocode.js`.

**Limits.**
- Photos live in localStorage or the synced payload, so the size budget is tight by design.
- A saved trip with photos cannot be shared by a hash link; it needs a trip share token (migration 009).

### Together and shared trips

**What it does.** Travellers can plan with other people: invite a co-planner to edit the itinerary, share a read-only link, decide a group trip by voting on dates and places with private budgets, split costs, and send a trip finder shortlist for others to keep or skip.

**How it works.**
1. Co-planners (migration 020): a co-planner gets the itinerary (name, stops, cities, dates, nights, transport), not the day plan, expenses, notes or photos. Stops always carry the plan owner's user id.
2. Invite by link (migration 052): a 64-character token, valid 7 days, at most 5 live links per plan, 20 accept tries an hour per account. Opening it while signed in joins the trip and makes the two friends.
3. Read-only shares (migration 009): a revocable token for a saved trip; one function (`project_trip_payload`) whitelists what leaves. An unsaved draft is shared with no backend: JSON, deflated, base64url in the URL hash (`lib/shareLink.js`).
4. Group trips (migration 055): accepted friends of the owner are invited; each member gets one vote on when and one on where, and a private maximum for the whole trip a person that no one else can read. Expenses and settle-up use migration 058.
5. Decide together: the trip finder's `#together=` link (see Trip finder).
6. Vrienden page rules (was Together; G16, decision 0017): add by exact handle or link only, no browsing of people, no follower counts; declining and removing are silent.
7. Kringen (migration 078, G16): a lasting private group of the owner's accepted friends that proposes trips, votes them up or down, marks the dates it can travel and compares each member's fare. See "Kringen" below.

**Data behind it.** Supabase `trip_collaborators`, `coplan_links`, `coplan_link_attempts`, `trip_shares`, `group_trips`, `group_trip_members`, `group_trip_options`, `group_trip_votes`, `group_trip_budgets`, `group_trip_expenses`, `group_trip_settlements`, `trip_join_requests`.

**Where it lives.** App: `continent-app/src/together/` (`TogetherPage.jsx`, `GroupTrips.jsx`, `SettleUp.jsx`, `useTogether.js`), `continent-app/src/planner/trip/ShareSheet.jsx`, `continent-app/src/planner/finder/TogetherSheet.jsx`, `continent-app/src/lib/recommend/together.js`. Backend: `supabase/migrations/009_trip_shares.sql`, `020_coplanners.sql`, `052_coplan_links.sql`, `055_group_trips.sql`, `057_join_requests.sql`, `058_group_expenses.sql`.

**Limits.**
- Co-planners do not share day plans (migration 020).
- Decide together runs on a link, not on accounts or a vote table (row T808-a).
- Migrations 055 to 058 are applied by the owner by hand; their state on the live database is Not found in code.

---

## Outdoors and imagery

Viantra shows walks, bike routes, beaches, lakes and peaks on their own pages. Each kind comes from open data and goes through a pipeline gate before it ships. Every photo on those pages, and on place pages, comes from a licensed open source and carries a credit.

### Trails: finding and choosing walks

**What it does.** Viantra lists marked walking routes across Europe, so a traveller can pick a walk near where they stay. Each country gets a spread of short and long walks, loops and famous routes, instead of every path on the map.

**How it works.**
1. **Ingest.** `pipeline/trails/ingest_osm_routes.py` reads per-country Geofabrik `.osm.pbf` extracts (`GEOFABRIK_BASE`). Overpass is never used for bulk reads.
   - It keeps relations with `type=route|superroute` and `route` in `ROUTE_VALUES` (`hiking`, `foot`, `walking`).
   - `passes_first_filter` keeps a relation that is in `MAJOR_NETWORKS` (`iwn`, `nwn`, `rwn`) or has a name. It drops node-network edges.
   - Member ways are stitched in relation order. The upsert key is `(source, source_ref)`. When a route appears in two extracts, the longest geometry wins.
2. **Extra routes.** `derive_routes.py` builds routes from named or graded paths and tracks, for every country with an extract (MD, XK, MK, MT and AL are the control group whose counts must not move). These rows are marked `derived_route=true` and `source=osm_ways`. A derived route that is mostly the same line as a real relation, both ways (`DUPLICATE_SHARE = 0.5`, `DUPLICATE_SHARE_BACK = 0.5`), is rejected. The check projects, buffers and measures every line once per country into temporary tables with a spatial index (`find_duplicates`), then compares pairs; the old single query re-buffered both lines for every candidate pair and ran Italy for 42 hours without finishing (D24, 2026-11-19). Each country prints `duplicate check: N in Ss`.
   - Four passes, strongest first: `fame` (ways citing the same wikidata or wikipedia article), `base-name` (the same name with its stage marker stripped), `same-name`, `any-named`. The first two chain ends up to `NEAR_ENDPOINT_M = 50` apart, bridge at most `BRIDGE_MAX_TOTAL_M = 200` in total, and refuse a chain that branches.
   - T1094 added three rules to the strong passes. Article pairs: a way citing only a Wikipedia title joins ways citing the wikidata id that another way in the extract pairs with that title (`fame_keys`). Lone famous way: one way that cites an article, carries `sac_scale` or a waymark key, is a path, track or bridleway, is not a bridge or tunnel, and is at least `MIN_M_STRONG = 600` m is derived on its own (`lone_walk`). Main line: a branching strong chain ships its longest continuous line when that line carries at least `chain.SPINE_SHARE_MIN = 0.80` of the chain; the variant or spur set aside is recorded in `gap_info.spine_set_aside_m`.
   - Memory (T1223): every walkable way of a country is held while it clusters (Spain is 2.9 million). `way_store.py` keeps them as arrays (node refs as int32 positions into the extract's sorted node ids, tag sets interned, the endpoint graph as a sorted index), so the results are the same as the old dicts. Node locations load in passes over slices of the id range, because osmium's `IdFilter` takes one bit per id of span (about 1.6 GB for a whole country): `CARTA_DERIVE_IDSET_MB` (400) caps one pass. Each country runs in its own child process and prints its peak memory, so an out-of-memory kill costs one country. On Linux a country whose extract needs more than the memory and swap left (`BASE_MB`, 100 plus the bitmap cap, + `CARTA_DERIVE_MB_PER_EXTRACT_MB`, 0.6, per MB of extract) is not started and the task soft-fails. The task passes `--fresh-days 14`, so a rerun after a crash skips the countries it finished. The box's run units set `OOMPolicy=continue`.
3. **Gap repair.** `splice.py` bridges breaks with a straight line when every gap is under 300 m, there are at most 8 gaps, and the total is under 750 m and 5% of the route. The bridged parts ship as `bridges`. `repair.py` routes larger gaps with a local Valhalla graph (see the next feature).
   - T1094 reorder pass: a route the stored order refuses is tried again with its parts in walking order and direction (`chain.best_chain`, every part used, nothing dropped), under the same limits, stored as `ordered-splice`. When every break is under `TINY_GAP_M = 25` m the count cap rises to `TINY_MAX_GAPS = 30`; nothing else is relaxed.
   - T1183 routed bridge (D24, behind `CARTA_TRAILS_ROUTE_BRIDGE=1`, task `trails_route_bridge`): `route_bridge.py` takes what both splice passes left and routes each break with BRouter's `carta-hiking` profile (`PROFILE`; `tools/brouter/profiles/carta-hiking.brf`, the stock `hiking-mountain` with `hiking_routes_preference` 0.5 instead of 0.2 so bridges keep to waymarked ways, T1201). Parts stay in relation order; only their direction is chosen, so the line keeps the relation's start, end and order (`keeps_order`). A route is repaired only when every break closes: a break above `TOUCH_M = 30` m and at most `MAX_GAP_M = 2000` m is routed; the bridge must snap within `SNAP_M = 50` m at both ends, be at most `ROUTED_FACTOR = 3` times its gap plus `ROUTED_SLACK_M = 200` m and never over `MAX_BRIDGE_M = 3000` m, run at least `PATH_SHARE_MIN = 0.80` on path ways (`PATH_WAYS`) and not one metre on motorway, trunk or ferry. A break up to `SPLICE_M = 300` m that cannot be routed well may take a straight connector, held to `MAX_SPLICE_M = 750` m. Per route: at most `MAX_BRIDGES = 8` bridges, `MAX_BRIDGED_M = 5000` m and `MAX_BRIDGED_SHARE = 0.10` of the length. Stored as `routed-bridge` in `trip_repairs`; every refusal (one of `REFUSALS`) goes to `validation_runs` (`route_bridge`) and `data/reports/trails_route_bridge.json`. Since T1201 routed bridges ship as `bridges` on the trail detail file with a `routed` count (`export_wire.bridges_of`), and the trail story says they follow mapped paths. Each bridge rides in `repair_info.bridge_list`; `splice.py --sync-only` adds `repair_info.bridge_ascend_m` to `ascent_m` once (marked in `elevation.bridge_ascend_m`), since `elevation.py` samples the original relation. Descent and duration are not adjusted.
4. **Duplicates.** `dedup.py` marks two routes `co_located` when the shorter is at least `LEN_RATIO_MIN = 0.5` of the longer and `SHARE = 0.8` of it lies inside a `BUFFER_M = 30` corridor. Routes under `MIN_LEN_M = 200` are skipped. Route families (same title, Wikipedia article or E-path) collapse to one slot.
5. **Selection** in `curate.py`:
   - The route must be one continuous line, or one repaired by a splice.
   - Length runs from `MIN_M = 2_000` to `MAX_M = 45_000`. Longer treks get in only as famous routes, up to `TREK_SHARE = 0.08` of the slots and `TREK_MAX_M = 400_000`.
   - Each NUTS3 region gets a quota of `4 + 8 x protected_share + 6 x relief_norm`, clamped to 3 to 45 (`pipeline/regions/quotas.py`). The country floor is `COUNTRY_FLOOR = 150`.
   - Slots fill in this order: famous routes (`FAMOUS_SHARE = 0.30`), loops (`LOOP_SHARE = 0.40`), distance bands (`BAND_SHARE`: under 5, 5 to 10, 10 to 20, 20 to 40 and over 40 km take 16, 26, 30, 20 and 8 percent), then the best of the rest.
   - Spread: at most `CELL_CAP = 3` routes per `GRID_DEG = 0.35` grid cell, and at most `SERIES_CAP = 4` from one series (except the stages of the reference stage pass below).
   - Ranking weights (`WEIGHTS`): network 0.24, quality 0.22, popularity 0.34, loop 0.20.
   - E-paths E1 to E12 are matched by `ref` (`EPATH_REF_RE`) and count as famous.
   - A second "listed" tier allows up to `LISTED_PER_REGION_MAX = 3` per region, 2 to 60 km long.
   - **Reference pass** (D24, 2026-11-20, pass 0 of `select_country`). For each trail of `data/reports/validation/trails_reference.json` (282 famous trails from certification bodies, national lists and Wikipedia lists) in the country, the best candidate naming it, or carrying the OSM relation or Wikidata id the famous registry holds for it, is picked ahead of every quota and cap: an id or exact name before a name inside a longer title (the longest such name wins), a relation before a derived route, the whole route before a stage. The hard gates still apply (one continuous line, 2 km to 400 km). The run ends with `reference trails picked: N of 282` and the ids not picked.
   - **Reference stages** (D25 e, 2026-11-21, pass 0b, `stage_picks`). A reference one row cannot carry also takes its stage relations, ahead of the quotas and past the series cap: one longer than `TREK_MAX_M` (South West Coast Path, Lycian Way, the E paths), one of unknown length that Wikidata types as a long-distance trail (or the D24 reference calls multi-day), or one whose best pass 0 row is under `STAGE_PIECE_SHARE = 0.5` of its length (`wants_stages`; lengths from `derived_gate.reference_length`). A stage is a relation (never a derived route) whose `top_of` or `stage_of` is the reference's OSM relation or registry relation (`hierarchy.py`), or whose title is the reference's exact name plus a stage word or counter ("Kungsleden Etapp 1: Abisko - Abiskojaure", `STAGE_SUFFIX_RE`, `LEADING_COUNTER_RE`; `stage_ref_of`). Up to `STAGES_MAX = 60` per trail and country, longest first; a section whose own stages are also candidates is taken instead of them, so no ground counts twice. Picks carry `pick_reason` `reference-stage`; each country prints `reference stages: N for M famous trail(s)`. The famous coverage report counts a trail whose matched rows cover 60% of its length as `in_as_stages` (wire rows match through `h.of` and `h.top`).
   - **Derived-route gate** (D24, 2026-11-20, `pipeline/trails/derived_gate.py`). Before the quotas, a derived row (`derived_route=true`) must show evidence that it is a walk, or it stays `needs_review` and leaves the pool. Relation rows never pass through it.
     - Held: no title (a fame join borrows its Wikipedia title, `xx:` prefix and `(...)` stripped); a bridge or tunnel name; Kolonnenweg (`border-road`); a street or lane name (Strasse, Allee, Schneise, rue, calle, a leading Italian "Via"...) with no trail, rail or greenway word, waymark or grade; a hard seed surface (asphalt, concrete, setts, `grade1`) without a rail or greenway word or a waymark; a lane type (Grenzweg, Mittelweg, numbered rights of way, or any name that names `REPEAT_MIN = 8` derived candidates in the country); nothing else (`no-evidence`).
     - Passes, first that holds: waymark share at least 0.5; a grade (`sac_scale` above T1, or T1 on a path); a rail trail (rail word, not Autobahn or Rodelbahn); a greenway or voie verte (asphalt allowed); a fame join of 3 km or more; a trail word with 2, 3 or 5 km by join type (5 km on a track); a named path, footway or bridleway of 3 km (5 km for `any-named`).
     - Also held: a name that says bikes, skiing or a placeholder (`not-a-walk`: MTB, DH, Loipe, "Approximative location").
     - A name on the famous reference list passes as `reference`.
     - Then `piece-of`: a passing row lying 80% inside 40 m of a relation at least twice its length is held, unless it has evidence of its own (waymark, mountain grade, rail trail, fame join) AND shares no real word with that relation's name. The Fuerstensteig stays inside the Via Alpina; "Kungsleden (summer)" does not stand in for the Kungsleden.
     - The control group MD, XK, MK, MT and AL keeps every titled, non-bridge row.
     - Each country prints `XX derived: N candidates -> N may be picked (rule counts); N held (rule counts)`; a demoted row gets `held by trails_curate: derived route, <rule>`. `--sample-derived N` prints picked derived rows for a hand check.
6. **Rating.** The 0 to 10 trail score comes from `pipeline/trails/rate.py` (task `trails_rate`, model `open-signals-v2`). The formula is covered in the Ratings section.
7. **Multi-stage treks** (T1184, D24). At export, `pipeline/trails/treks.py` groups the published stages of one walk into one trek record with its stages in order. Evidence, strongest first: the OSM superroute (`h.cls == "stage"`, the parent in `h.of`, the member position `h.i`), stage numbers in the names (`parse_stage_name`: "Etappe 12", "(Section 4)", "15: A - B", "(1. posms)"), and the famous registry (`data/trails/famous_registry.json`), which gives the trek its registry name and Wikidata id. Order is the superroute position when every stage has a distinct one, else the name numbers, else (T1201) a chain of stage ends (`_chain`: ends within `CHAIN_KM = 0.2` km make neighbours, accepted only when they form one unique path through every stage with no branch and no ring; direction from rising positions or numbers). On the 2026-09-13 wire the chain adds no trek: the 56 `not_one_path` groups break into two or more chains because stages between them are not published; the number shown is the name's own when the names number every stage. A group is refused with a reason: `single_stage` (fewer than `MIN_STAGES = 2` published stages), `order_conflict`, `loop_network` (half or more stages end within `LOOP_KM = 0.5` of their start), `not_one_path` (neighbouring stages more than `MAX_JUMP_KM = 40` apart per missing stage in every candidate order; a group tied only by names must also share an end within `TOUCH_KM = 3` on most neighbours), `too_many` (over `MAX_STAGES = 120`). Variants stay out. The trek is filed in the country file of its first stage (`treks[]`) and every stage row carries `trek {id, cc, i, n}` (docs/SCHEMA.md "Multi-stage treks"). Days are one per stage, or the stage's own `f.d`. The trail page of a stage shows the whole trek: its stages in order with distance and climb, the total ("5 of 12 stages published" and "This is stage 5 of 12" when the record has `of`, T1201: `hierarchy.py` now writes the superroute's stage count on every stage row, `h.n`, which was null on every stage before), the days, the stage numbers not published, and a link to each stage and to the trek's own row when that is published (`src/browse/TrekStages.jsx`). Report: `data/reports/trails_treks.json`; `python pipeline/trails/treks.py` measures a wire without the lab.
8. **The way back** (T1185, D24). A one-way walk (line ends more than `LOOP_KM = 0.5` km apart, by geometry) gets `wb` at export (`pipeline/trails/way_back.py`): the straight line back, the walk back along the route, a taxi estimate (`CIRCUITY = 1.3`, `TAXI_KMH = 50`, 5 minute steps, none past `TAXI_MAX_KM = 150`) and the public transport modes found within `TRANSIT_M = 500` of each end (`transit_stops`; the end lookup is `TRANSIT_END_COL`). No public transport time is shown: there is no timetable feed. A trek is walked whole, so its record runs from the end of its last stage to the start of its first and its stages carry none. The trail page's "Getting there" section shows the block (`src/browse/WayBack.jsx`, keys `wayBack.*`), with "Plan this day" opening the day planner on the walk; a one-way walk without a record says it does not know. Measured on the shipped 2026-09-13 wire: 6,348 of 17,619 rows are one-way by their line (no end transit on that wire yet).

**Data behind it.**
- Sources: OpenStreetMap route relations (ODbL 1.0, credited "Trail data (c) OpenStreetMap contributors, ODbL").
- Coverage checks only: Waymarked Trails INT and NAT groups (`waymarked.py`, ids and names only), Wikidata, pageviews and national portals (`famous_registry.py`). Portal licences include swisstopo OGD, Kartverket CC BY 4.0, IGN Etalab 2.0, BVV CC BY 4.0 and Natural England OGL v3.0. WDPA is refused.
- Tasks, in chain order: `trails_ingest` (quarterly), `trails_elevation`, `trails_validate`, `trails_popularity` (monthly), `trails_registry` (monthly), `trails_splice` (monthly), `trails_route_bridge` (after the splice, flag `CARTA_TRAILS_ROUTE_BRIDGE=1`, needs BRouter), `trails_regionize`, `trails_derive_routes` (quarterly), `trails_hierarchy`, `trails_curate`, `trails_forests` (quarterly), `trails_scenic`, `trails_images`, `trails_way_tags`, `trails_attributes`, `trails_rate` (which also exports the wire), `trails_summaries` (after the export, T1201). Run each with `python run_pipeline.py <task>`. All except `trails_registry` need the trailslab database up (`guard_trailslab_up`).
- Wire: `continent-app/public/trails/index.json` (generated 2026-09-13) lists 45 country entries, 17,619 rated trails and 51 listed. Scope is 43 countries; TR and UA only with `curate.py --include TR,UA`.
- Country: a row is staged under the country of the extract it came from. At export, a walk under 30 km whose owning region (the midpoint) lies in another catalogue country is filed there (T456, `place_truth.trail_country`), and a row the Ireland extract staged whose owning region is in Northern Ireland is filed GB whatever its length (T1094, `export_wire.EXTRACT_QUIRKS`). Longer cross-border paths stay where they were staged.

**Where it lives.** `pipeline/trails/` (`ingest_osm_routes.py`, `derive_routes.py`, `chain.py`, `splice.py`, `route_bridge.py`, `recover_walks.py`, `repair.py`, `dedup.py`, `hierarchy.py`, `curate.py`, `famous_registry.py`, `waymarked.py`, `rate.py`, `export_wire.py`), `pipeline/regions/quotas.py`, `continent-app/src/lib/trails.js`. Docs: `archive/execution-2026-11-11:archive/docs-2026-11/TRAILS.md`, `archive/execution-2026-11-11:archive/docs-2026-11/TRAILS_DATA_QUALITY.md`.

**Limits.**
- The ingest reads relations only. Path-only routes are derived for every country with an extract (the 2026-11 sweep staged 116,756), and only those with walk evidence pass the derived-route gate.
- Sweep of 2026-09-18 (TRAILS_DATA_QUALITY): 15,943 walk candidates, 1,630 published (10.2%). 8,893 were lost as `way_only_not_derived` and 3,518 as `failed_continuity`. 14 of 30 famous test routes were published; the worst miss is Orla Perc.
- T1094 sizing (`recover_walks.py`, `data/reports/trails_recovery.md`, from the committed registry and coverage files): of the 8,891 `way_only_not_derived` rows, 8,621 carry no trail signal (streets, squares, bridges, lakes the Phase 1 classifier filed as trails) and leave the gate only when the registry is re-harvested; 246 carry walk evidence, and at most 190 of those are derivable walks. Of the 4,555 `failed_continuity` rows, 251 repeat a relation filed under a second country, 126 are parents of a published stage and 9 are already published; the remaining 4,169 need the lab to tell a break from a quota or length loss. The famous-route check reads 15 of 30 on the 2026-09-13 wire; the new rules are expected to add Sentier des Roches, Ruta del Cares and Orla Perc, and Laugavegur only if its breaks are order artefacts. None of this is measured on the box yet.
- Baseline of 2026-09-13: 1,282 rows with code names and 114 with empty names; 540 of 594 stage groups have no parent record; 162 of 1,367 NUTS3 regions have 2 or fewer trails.
- Treks (T1184, measured with `treks.py` on the 2026-09-13 wire, not yet exported): 1,635 stage rows in 579 superroute groups, 56 with a published parent row. The trek pass builds 119 treks from 445 stages (95 with no published parent row, 14 cross-border, 70 named by the registry), so 151 of 579 groups get a parent record. Refused: 374 groups with one published stage, 56 not one path, 30 loop networks, 1 order conflict; 98 variant rows left out. A superroute whose member order is not the walking order (England Coast Path, Via Alpina) is refused rather than reordered by the line.
- France portal agreement is 49.5%.

### Trail routing and repair tools (trailslab, brouter)

**What it does.** These are local tools the pipeline uses to stage, review and repair routes. The traveller never sees them, but they decide whether a broken route can still ship.

**How it works.**
- **trailslab** (`tools/trailslab/README.md`) is a local Docker PostGIS plus pgRouting database on port 5433. It never touches Supabase.
  - Each route moves through draft, needs_review, approved, published or rejected.
  - A FastAPI review screen runs on 127.0.0.1:8011.
  - Its `valhalla/` stack (port 8002, one country graph at a time) lets `repair.py` route across gaps over 50 m with pedestrian costing. It also routes legs for composed day trips.
- **brouter** (`tools/brouter/prepare.py`; there is no README) stages 5 by 5 degree `.rd5` tiles for one country and serves on 127.0.0.1:17777.
  - Profiles: `carta-touring`, `carta-gravel` (track grades 1 to 3) and `carta-scenic`.
  - Used only by the `cycling_bridge` task (`bridge_gaps.py --countries GB --min-km 100`). It tries the touring profile first, then stock `trekking`, which knows ferries.
  - It refuses a single break over 40 km, a bridge longer than 3 times its straight line, or more than 25% of a route bridged.

**Data behind it.** OSM-derived routing graphs (Valhalla tiles, BRouter segments from brouter.de). Not found in code: a refresh schedule for these graphs.

**Where it lives.** `tools/trailslab/`, `tools/brouter/prepare.py`, `pipeline/trails/repair.py`, `pipeline/cycling/bridge_gaps.py`, `archive/execution-2026-11-11:archive/docs-2026-11/CYCLING.md`.

**Limits.** Only GB has BRouter tiles staged. Valhalla holds one country graph at a time. Both folders are large and slow to rebuild, so they must not be deleted for disk space.

### Trail difficulty

**What it does.** Every trail shows a grade (easy, moderate, hard, very hard or alpine) and a T1 to T6 step, so a traveller can tell a stroll from a scramble. When the grade is worked out rather than tagged, the page says it is estimated.

**How it works.** `pipeline/trails/attributes.py`:
1. **Tagged grade.** `SAC_GRADE` maps OSM `sac_scale`:
   - hiking to easy, mountain_hiking to moderate, demanding_mountain_hiking to hard;
   - alpine_hiking to very_hard;
   - demanding_alpine_hiking and difficult_alpine_hiking to alpine.
   The tag counts only when it covers at least `MIN_GRADE_COVER = 0.15` of the line. The worst segment wins, with a noise floor of `WORST_MIN_M = 200` m or `WORST_MIN_SHARE = 0.02` (`way_tags.py`).
2. **Floors.** `VIS_FLOOR`: bad visibility means at least moderate; horrible or none means at least hard. `FERRATA_FLOOR`: via ferrata grade 0 means hard, 1 to 2 very_hard, 3 or more alpine.
3. **Terrain from the DEM** when there is no tag (`DEM_LADDER`, max sustained gradient in percent, or ascent in m per km):
   - alpine 40 / 250;
   - very_hard 30 / 180;
   - hard 22 / 120;
   - moderate 14 / 70;
   - otherwise easy.
   A derived alpine grade needs a high point of at least `DERIVED_ALPINE_MIN_TOP_M = 1500`, or it drops to very_hard. A derived grade above moderate needs at least `DERIVED_HARD_MIN_RELIEF_M = 200` m between the lowest and highest point, or it drops to moderate (`relief_capped` in `grade_parts`): one steep 90 m span on a route whose top is a 112 m dune is not hard ground (T1092).
4. **Effort, per day of walking** (`pipeline/trails/difficulty.py`, T1092, ROADMAP D7). Length sets how many days a walk takes; the grade reads one of those days.
   - Hours by DIN 33466, the same rule as the walking time: `FLAT_KMH = 4`, `UP_MH = 300`, `DOWN_MH = 500`, the slower of flat and vertical time in full plus half the faster, on the route read uphill.
   - Days: up to `DAY_MAX_H = 10` hours is one day; longer walks are split into stages of `STAGE_H = 6` hours, `days = ceil(hours / 6)`.
   - One day's hours and climb against `DAY_LADDER` (hours over, or climb over): very_hard 8 h / 1,500 m; hard 6 h / 1,000 m; moderate 3.5 h / 500 m; otherwise easy.
   - Worked example: the Veluwe Zwerfpad (NL, 285,992 m, 2,888 m up) is 79.2 h, so 14 days of 5.7 h and 206 m of climb: moderate. It used to ship very_hard (the old rule made anything over 40 km very hard).
   - A walk of `LONG_MIN_DAYS = 2` or more days ships its days as `f.d` on the country row and the detail file (`export_wire.days_of_trip`).
5. **Final grade** = the harder of terrain and effort (`grade_of`).
6. Routes drawn downhill are read uphill (`DOWNHILL_MIN_M = 300`, `DOWNHILL_RATIO = 2`).
7. **Page step.** The page shows the SAC tag as T1 to T6 when present. Otherwise it uses `GRADE_STEP[grade]`, marked estimated (`TrailPage.jsx`, `GradeCard` in `OutdoorParts.jsx`).
   **Long.** When `f.d` is 2 or more and the grade is moderate or easier, the card, the nearby rows and the PDF say "Long" (`trails.gradeLong`) instead of the grade, and the page's grade fact says "Long, 14 days" (`trails.gradeLongDays`), unless the route carries a SAC tag (`isLongWalk`, `trailDays` in `continent-app/src/lib/trailStory.js`). A long walk on hard, very hard or alpine ground keeps its grade. The filter chips still filter on `f.g`.
8. **Publish gate.** `difficulty_gate.py` fails the export if any row's `difficulty` differs from `f.g`, or if row count or ids differ from the previous wire. Exit 1 means the previous wire is kept. `validate.py` also flags tag versus terrain contradictions.

**Data behind it.** OSM `sac_scale`, `trail_visibility` and via ferrata tags. Copernicus GLO-30 DEM. Task `trails_attributes`.

**Where it lives.** `pipeline/trails/attributes.py`, `pipeline/trails/difficulty.py`, `pipeline/trails/way_tags.py`, `pipeline/trails/difficulty_gate.py`, `pipeline/trails/validate.py`, `continent-app/src/browse/TrailPage.jsx`, `continent-app/src/browse/OutdoorParts.jsx`, `continent-app/src/lib/trailStory.js`. Tests: `tests/test_trail_difficulty_names.py`, `continent-app/tests/trailLong.test.mjs`.

**Limits.** Grades on untagged routes are estimates from the terrain model. Not found in code: a check against official national grades. The stage length is one number for every walk; a route's own published stages are not read yet.

### Trail names

**What it does.** A trail is called by a name a traveller can read and say, not by its route code or a script they cannot match to a signpost. The name the source used is kept beside it.

**How it works.** `pipeline/trails/names.py`:
1. **Title ladder** (`title_ladder`, run by `attributes.py`): Wikidata label, then the relation's name (`name:en`, a Latin `name`, the local language per `LOCAL_LANGS`, `int_name`, any Latin `name:*`), then from and to, then the best landmark passed, then shape and place. A code in the name moves to the ref chip (`split_code`).
2. **Network prefixes** (`strip_network`, T1092): "European long distance path E7, Andorra" becomes "E7, Andorra"; the E-path phrase in English, German, Dutch, French, Polish, Czech, Hungarian, Slovak, Spanish, Italian, Portuguese, Danish and Norwegian folds to its code, "Sentier de Grande Randonnee 10" to "GR 10", and "- part Poland" to ", Poland".
3. **Transliteration** (`transliterate`, T1092), only when no Latin name exists in the tags: Serbian Latin for RS, ME, BA and XK; the same caron letters for MK (with gj, kj, dz); the Bulgarian streamlined system (sht, a for the hard sign); the Ukrainian national system (h for ge); a BGN-style base table otherwise; Greek by ELOT 743 without its rarer rules.
4. **Shorten** (`cap_title`): at most `TITLE_MAX = 42` characters, cut between segments or words, never mid bracket, no ellipsis.
5. **On the wire** (`export_wire.py`): `name` is `wire_name(title, country)` (steps 2 to 4 again, idempotent, so a wire built before the ladder re-ran still reads clean). `src_name` (country row and detail file) is the relation's own `name` tag, at most `ORIGINAL_MAX = 64` characters, present only when it differs from `name`. The page prints it under the title as "Also called ..." (`trails.alsoCalled`).

**Where it lives.** `pipeline/trails/names.py`, `pipeline/trails/attributes.py` (`title_of`), `pipeline/trails/export_wire.py`, `continent-app/src/browse/TrailPage.jsx`. Tests: `tests/test_trail_titles.py`, `tests/test_trail_difficulty_names.py`.

**Limits.** On the wire of 2026-09-13, 643 of 17,619 rated rows are titled in Cyrillic or Greek, 37 carry an E-path phrase and 1,925 are over 42 characters; `wire_name` brings these to 1, 0 and 0 (2,523 names change), but only once the owner reruns `trails_attributes` and the export (T1092-a). Transliteration is by letter, so a name follows the national system, not always the spelling on the local signpost.

### Trail summaries

**What it does.** A walk gets two to five short sentences that say what it is like to walk it: length, climb, walking time (and days for a long one), the shape, where it starts and ends, the stage it belongs to, the highest point and the ground, the named sights on the way, the places it goes close to, and the snow-free season. Every word is backed by a field the walk's own wire row or detail file holds (T1179, ROADMAP D24).

**How it works.** `pipeline/trails/summaries.py`, offline, no lab and no network:
1. **Scope:** the top band, v5 band `exceptional` or `excellent` (`TOP_BANDS`); `--all` runs every rated walk. City days are skipped.
2. **Facts** (`facts_of`): climb read uphill by the app's rule (`trailClimb`, `DOWNHILL_MIN_M = 300`); days from `difficulty.day_effort` when 2 or more; "loop" only when the row is a loop and its two ends sit within `LOOP_END_TOLERANCE_M = 100` of each other (the OSM roundtrip tag says loop on lines that end 260 m lower), "out and back" the same way; start and end from the OSM `from` and `to` tags, one-way walks only; the stage from `h`; ground "mostly on footpaths, tracks or paved roads" when one surface share is at least `MOSTLY = 0.5`, "steep mountain paths in places" when the worst SAC grade is demanding mountain hiking or above on at least 5% of the line; up to `MAX_SIGHTS = 3` named sights by kind weight (`SIGHT_KINDS`), told in walking order, a peak more than `PEAK_ON_ROUTE_M = 30` above the route's top told as "passes below"; up to 2 places within `PASSES_MAX_M = 500`. Names go through `names.readable`, at most 40 characters, and a sight name with a digit is refused (navigation lights).
3. **Sentences** (`compose`, `render`): fixed English templates. Over `MAX_CHARS = 320` the least needed clause goes first: passes, season, ground, stage, sights. Each summary also carries `parts`, the clause codes and values, so the app can render the same sentences through `t()` in six languages.
4. **Check** (`check`), before anything is written: a closed vocabulary (every word is a template word, a month, a unit, a number the facts hold or a name the facts hold), consistency (loop, out and back, days, season, footpaths, paved, mountain paths only when the facts say so; months exactly the season's), and the house rules (no em or en dash, no spaced hyphen, no middle dot, PRODUCT.md's banned words plus superlatives, a full stop, 40 to 320 characters). A failing row is not written; the report counts the reasons.

**Data behind it.** Reads `continent-app/public/trails/{CC}.json` and `trip/{id}.json`. Writes `data/trails/summaries.json` (`items[id] = {cc, text, parts}`) and `data/reports/trails_summaries.json` (counts, failures, clauses, lengths). `python pipeline/trails/summaries.py`; it is not a `run_pipeline.py` task yet.

**Where it lives.** `pipeline/trails/summaries.py`. Tests: `tests/test_trail_summaries.py`, whose last test rebuilds every committed summary from the wire and checks it again.

**Limits.** The summaries ship as English: owner decision T1179-a (2026-11-12) puts each summary's `text` on the wire as the row's `summary` (`export_wire.wire_summary` reads `data/trails/summaries.json` and prefers it to the lead), so the trail page and the planner print English in every language until the app renders `parts` through t(). The export reads the file the previous run wrote, so a new top-band trail gets its summary one run later, and a summary whose km, climb (2 percent or 10 m) or walking time no longer match the row is left off and the lead ships instead (`export_wire.summary_still_true`). Since T1201 the runner rebuilds them as task `trails_summaries`, right after `trails_rate` exports the wire, and the D2 gate re-checks the file (`text_checks`, see "Data quality gate"); the export no longer ships the retired describe.py lead as a walk's `summary` (`export_wire.wire_summary`). A sight's kind is the OSM tag's, so a fountain tagged as water reads "the lake" (T1179-d). On the wire of 2026-09-13 the top band is 2,089 rows, not the 2,348 in ROADMAP D24.

### Trails external check

**What it does.** Checks Viantra's walks against outside references: which well-known trails Viantra lacks (coverage), which it has but rates below its top band (ranking), and the 30 largest gaps with a cause each. A gate fails when either share falls below today's value (T1181, ROADMAP D23 and D24).

**How it works.** `scripts/validation/trails_external.py`, offline, no lab, no network, no model:
1. **Reference list** (`data/reports/validation/trails_reference.json`): 282 trails (177 multi-day, 105 day walks) in the 43 countries plus TR, from 15 sources, each tagged with labels: `lqt` (ERA Leading Quality Trails, 11), `national_trail` (England and Wales National Trails, Scotland's Great Trails, Ireland's National Waymarked Trails, SchweizMobil national routes and similar, 68), `quality_label` (Top Trails of Germany and other national labels, 18), `wikipedia_list` (Wikipedia lists of long-distance trails and the E-paths, 122), `famous_day` (well-known day walks with their own Wikipedia article, 106). Facts only (name, aliases, countries, approximate start, length, kind, labels, source links); no copied text. The sources and their terms are in the same file.
2. **Match**, strongest first, within the trail's countries, against every published walk (rated and listed tiers): the OSM relation or Wikidata id the famous registry holds for the trail (exact name lookup in `data/trails/famous_registry.json`); a name (folded with every script kept, codes joined, "GR 20" = "GR20") equal to or contained as whole words in the row's title, family, parent (`h.of`, `h.top`), ref or OSM `name:en`, `official_name`, `alt_name`; or a start or end within `NEAR_M = 1500` m of the trail's start that shares at least half of its content words. A compass word the trail's name lacks refuses a name match ("North Kerry Way" is not the Kerry Way). A row whose own title marks it as a side loop or link (`SIDE_RE`: Seitensprung, Spur, Zuweg, Liaison, Link and others) is a side trail; a trail with only side trails counts as missing. Single short words without a digit are not used as keys (`usable_key`).
2a. **On a longer route** (T1201, from T1181-k): a day walk nothing else matched is found on a longer published row when the row is at least `LONGER_FACTOR = 2` times the walk (or `LONGER_MIN_KM = 15` km for a walk with no length), its line passes within `LINE_NEAR_M = 600` m of the walk's start (`line_near_m`; the starts are recalled to two decimals), it passes the registry's landmark point too when the registry places one, and one of the walk's words is among the row's own named sights (`highlights` and `passes` of its detail file). That last rule is what keeps the Ullswater Way from counting as Helvellyn via Striding Edge. On the 2026-09-13 wire it finds 8: Lulworth Cove to Durdle Door and the Seven Sisters on the England Coast Path, the Bastei on the Malerweg, Lago di Braies on Alta Via 1, Calanque d'En-Vau on the GR 51, Montserrat, Adrspach and Plitvice.
3. **Rank**: the representative row is the best v5 score among the strongest kind of match present (ids or an exact name, then a contained name, then a nearby start, then a longer route). In the top band means v5 `exceptional` or `excellent`.
4. **Causes**: a miss takes the coverage report's reason for the registry row of the same name (`data/reports/trails_coverage.json`: `failed_continuity`, `way_only_not_derived`, `no_osm_data`, `unplaced`, ...), or `too_long` (over `TREK_MAX_KM = 400`), or `not_in_registry`. A low-ranked match names its two weakest rating parts.
5. **Gaps**: size is fame (`LABEL_WEIGHT` per label plus up to 2 for Wikipedia pageviews from the registry); a miss counts in full, a low-ranked match by its distance below the top cut (`TOP_CUT = 8.3`). The review list is the `GAPS_MISSING = 20` largest coverage gaps and the `GAPS_LOW = 10` largest ranking gaps; their hand-reviewed causes and next steps are in `data/reports/validation/trails_gap_reviews.json`.
6. **Gate**: `coverage` (matched over the list) and `top_share` (in the top band over the list) must be at or above `data/reports/validation/trails_external_baseline.json`, tolerance 0. `--write-baseline` moves it, deliberately, with a report; a changed reference list shows as a new `reference_sha` in the eval's notes.

**Data behind it.** Reads the trail wire (`continent-app/public/trails/{CC}.json`, `trip/{id}.json`), the famous registry and the coverage report. Writes, with `--write`, `data/reports/validation/trails_external.json` (every trail's match, best row, cause) and `trails_external.md`. Commands: `python -I scripts/validation/trails_external.py [--write] [--check] [--write-baseline]`, and as a gated data eval `node continent-app/scripts/eval/run.mjs trails-external --check` (adapter `continent-app/scripts/eval/adapters/trails-external.mjs`).

**Where it lives.** `scripts/validation/trails_external.py`, `data/reports/validation/`. Tests: `tests/test_trails_external.py`, whose last test runs the gate on the shipped wire. The misses no seed named were added to the registry's recall net as `famous_registry.SEEDS_T1181` (they reach the registry on the next `trails_registry` run).

**Limits.** Baseline on the wire of 2026-09-13: coverage 157 of 282 (55.7%), top band 98 of 282 (34.8%), moved by T1201 for the longer-route match (T1181 set 149, 52.8%, and 93, 33.0%; 62.4% of the matched). By label: LQT 6 of 11 matched, national trails 33 of 68, quality labels 13 of 18, Wikipedia lists 84 of 122, famous day walks 36 of 106. The reference list was compiled in a cloud session where no reference host could be fetched (Wikipedia, Wikidata, the ERA site and the national portals were refused by the egress proxy), so its starts are approximate and its links unchecked; verifying it is owner step T1181-a. Day walks are matched by name and start only: a famous walk inside a longer published row (Durdle Door on the coast path) reads as a miss.

### Famous coverage (every famous outdoor item)

**What it does.** Answers, per outdoor kind, "are all the famous ones in Viantra?" for trails, cycling routes, beaches, lakes and mountains. It builds a famous list from open data, matches it to the published wire, gives every missing item a reason, and hands the missing famous mountains, lakes and walks to the pipelines that can bring them in (ROADMAP D25; owner goal 2026-11-20: "all the famous routes from the web should be included, complete and high quality").

**How it works.**
1. **Famous reference** (`pipeline/famous/build_reference.py`, rules in `pipeline/famous/wikidata.py`, task `famous_reference`, monthly). Wikidata (CC0) items of each kind's classes with articles in enough Wikipedia languages. Heights, lengths and areas are read as Wikidata's normalised values (SI units), never in the unit an editor stored (feet, miles). One query per country and kind (a Europe-wide query times out), QLever first, WDQS second. Classes, the cut per kind and the exclusions:
   - trails: hiking trail, long-distance trail, pilgrims' way and via ferrata, with their subclasses; "trail" and "footpath" are direct types only, because their subclass trees hold bridges, stairs and streets. Sculpture trails, calvaries and scale models (the Sweden Solar System) are excluded. The cut is 3 sitelinks for famous (tier A) and 2 for near (tier B). An item typed only as a generic trail, footpath or pilgrims' way needs a walking word in its name to be tier A (`WALK_WORDS`).
   - cycling: long-distance cycling route and cycling route; A at 4 sitelinks, or at 3 with 100 km or the long-distance class, to keep out bot-imported local routes.
   - beaches: beach with its subclasses, plus coves, bays and natural arches whose name has a beach word (`BEACH_WORDS`). A at 5 sitelinks, 8 for a Spain-only beach (the regional Wikipedias give Spanish town beaches five languages at once).
   - lakes: lake with its subclasses, without lagoons, limans and rias; A at 20 sitelinks, B at 12.
   - mountains: mountain, summit and volcano; A with 1,000 m prominence and 8 sitelinks, or 30 sitelinks, or a country's high point (P610); B with 600 m prominence and 10 sitelinks, or 15 sitelinks. Nothing at or below sea level (Ferdinandea, a submarine volcano, came in as a volcano).
   - Every point must lie in `EUROPE_BBOX` (P17 France also answers for Martinique and Réunion).
   - Trails also take the D24 reference (`data/reports/validation/trails_reference.json`, read, never rewritten): a row citing a Wikipedia article gets its QID through `pageprops` and merges with the Wikidata row; the others stay as `ref:` rows. A second list lifts a row to tier A.
   - **Canaries** (`data/famous/canaries.json`): places anyone would call famous, per kind. A canary attaches to the best known item of its name; one a class query misses (Elafonisi is an island, Plitvice a park, Porthcurno a village) is resolved by its pinned QID or by exact English label and added with source `carta_canary`. A D24 trail without a QID merges into the Wikidata row of the same name and country. `tests/test_famous_reference.py` fails when a canary goes missing.
   - A country whose query fails keeps its rows from the last file (`fell_back` in the header). Output `data/famous/<kind>.json`, schema `carta-famous/1`: id (`wd:Q…` or `ref:…`), QID, names in every national language, `labels` (the labels alone, no aliases), countries, point, sitelinks, facts (length, area, height, prominence, start and end items, OSM relation P402), tier and sources.
2. **Match** (`pipeline/famous/match.py`; trails through `scripts/validation/trails_external.py`'s own matcher, so the two reports agree). Wikidata id first (mountains, lakes and beaches ship `wd`), then OSM relation (P402 and the famous registry's relations for the QID), then name and place: a folded name equal to one of the item's names, or for trails, cycling and beaches one inside the other when the shorter has 6 letters or more, and the row within `NEAR_KM` of the item. Guards, each tested in `tests/test_famous_match.py`: one wire row answers one item; mountains and lakes match names exactly; a generic name needs the distance; a side trail or variant never answers the main trail, also when the side word is in brackets ("Rheinsteig (Zuweg ...)"); a wire name with a section word the item lacks ("Teil 2", "Etappe", `SECTION_WORDS`), or a trail or route named with end points or a region in brackets ("Sydostleden (Fridafors, Karlshamn)"), is `in_as_piece`; a trail or route under half the item's length is `in_as_piece`, or `in_as_stages` when its matched rows cover 60%. Aliases (D25 h, 2026-11-24): the reference keeps the Wikidata labels apart (`labels`, every covered language) from the English aliases folded into `names`, because an alias can name the beach next door ("Es Marques" lists "es Coto", "Playa de Vistahermosa" lists "Playa de Santa Catalina"). A wire row that carries a different QID counts only by the reference's own name or a label, never an alias; a row with no QID or the same QID is matched as before. Measured on the 2026-11-24 wire: 2 beach matches go (Es Coto and Playa de Santa Catalina, both found by the sample); mountains, lakes, trails and cycling are unchanged, and duplicate items of one place such as Cofete and Pančić's Peak stay. Test: `tests/test_famous_match.py`.
3. **Report** (`pipeline/famous/coverage.py`, task `famous_coverage`). Statuses `in` (rated), `in_listed`, `in_as_stages`, `in_as_piece`, `missing`; the headline counts tier A items that are in, listed or in stages. Items in countries the kind's wire does not cover (beaches in Turkey) are counted apart, not in the share. Every miss has one reason: `no_osm_relation` (trails: OSM has no route), `osm_relation_not_published` (trails: OSM has one, curation or a gate did not ship it), `matcher_miss` (a same-kind row next to it under another name: review before counting), for beaches, lakes and mountains where their stored stages are on hand (the box; `--stages`) `not_in_catalogue` (never harvested), `not_enriched` (cut by the shortlist) or `dropped_at_export` (an export gate), elsewhere `not_in_wire`, `out_of_scope:under_2km`, `out_of_scope:over_400km`, `unlocated`. Writes `data/reports/famous/coverage.json` and `coverage.md`; `--sample N` lists matches for the hand check, name-only ones first. Drop logs (D25 b, 2026-11-24): `export_beaches.py` and `export_lakes.py` write `data/reports/famous/export_drops/<kind>.json` (`pipeline_io.write_export_drops`, gitignored, a `--countries` run merges), the gate that kept each enriched item with a QID off both tiers: `no_name`, `outside_europe`, `dedupe`, `quota_cap`, or the rated gate it failed (`photo`, `no_reason`, `score`) with why the listed tier did not take it either (`:not_listed`; lakes `:under_floor` or `:not_in_floor`). A missing item is then `dropped_at_export:<gate>` instead of `dropped_at_export`, and the hand-off reads the part before the first colon. Box dry run 2026-11-24: beaches 1,544 dropped QIDs (894 photo, 568 score), lakes 5,940 (5,161 photo, 426 score). Tests: `tests/test_export_drops.py`.
4. **Hand-off** (`coverage.py --handoff`): the missing famous beaches and cycling routes go to `data/famous/seed_beaches.json` and `seed_cycling.json` (read by `pipeline/beaches/seed_beaches.py` and `pipeline/cycling/seed_cycling.py`, see Beaches and Cycling routes); the missing famous mountains and lakes go to `data/famous/seed_mountains.json` and `seed_lakes.json`, keyed by QID with `why: "famous"`. An entry stays while its item is famous, also once it is on the wire (otherwise it would drop off the run after); a mountain at or below sea level or with more prominence than height is not seeded. `seed_peaks.by_country()` and `seed_lakes.by_country()` add them after the hand seed; `harvest_peaks.resolve_seed` fetches an explicit QID the spine lacks. At export a famous item that passed every gate is not cut by the region quota or the country ceiling; one that missed the score or photo gate ships as a listed row (unrated coverage), not as an editorial pick, because no person vouched for it (`export_peaks.py` step 6; `export_lakes.py` ships it with its real score when only the score missed).
5. **Trails.** `derived_gate.reference_keys()` and `reference_ids()` also read the tier A rows of `data/famous/trails.json`: curation's reference pass picks a famous trail by its QID, its OSM relation, or an exact non-generic name (never by containment), ahead of every quota. A famous trail one row cannot carry (over 400 km, of unknown length but Wikidata's long-distance class, or published only as a piece under half its length) comes in as its stage relations too (pass 0b, D25 e; see "Trails: finding and choosing walks"), so the report can count it `in_as_stages`. Famous walks OSM has no route for go to `pipeline/trails/seed_routes.py` (task `trails_seed_routes`, behind `CARTA_TRAILS_ROUTE_BRIDGE=1` like the route bridge), routed by BRouter's carta-hiking profile with one of two plans, the first that applies:
   - **Start and end** (D24): Wikidata's start (P1427) to end (P1444) through the walk's own point; the length within 25% of the reference.
   - **Trailhead and landmark** (D25 a, 2026-11-21): for a day walk with a D24 `trailhead`, the landmark candidates, tried in turn until one is kept, are the Wikidata items whose English label or alias is a leading, then a contained, part of the walk's name, longest first, then the walk's own Wikidata point, each 0.5 to 15 km from the trailhead (the own point came first until the box dry run of 2026-11-21 showed it can sit by the car park) (`wikidata.by_label`; "Pen y Fan from Pont ar Daf" finds Pen y Fan, "Tre Cime di Lavaredo circuit" Tre Cime di Lavaredo; a part starts with a capital, and a bare landform noun such as "Hill" is never one). The walk is trailhead, landmark, trailhead. A walk named a circuit, loop or round comes back by BRouter's first alternative (indexes 1 to 3) that does not run back over the way up or detour; otherwise it is an out and back. The length is within 35% of the reference, and the trailhead, stored to two decimals, snaps within its rounding radius (about 650 m, at most 1 km) instead of 50 m. Skipped with a reason: `no_trailhead`, `not_a_day_walk` (multi-day or over 45 km), `no_landmark`.
   - Both plans are kept only when every leg snaps (50 m at a start or end point, 300 m at a landmark, which is often a lake, gorge or cliff whose point is the middle of it), nothing is on a motorway, trunk or ferry, 80% is on path-like ways and 50% on trail ways, the length is 2 to 45 km, no leg is three times its straight line, and an A-to-B walk does not double back. Kept walks enter the lab as `source = 'seed_routed'`, `source_ref` = QID (or the `ref:` id of a D24 walk without one, which curation then picks by its exact name), one continuous part, with the plan, shape and landmark in `raw_tags`; refusals keep their gate in `data/reports/famous/seed_routes.json`. `elevation.py` and `dedup.py` take `seed_routed` with the other assembled sources.
6. **How the rebuilds publish** (2026-11-22). The quarterly `beaches`, `lakes` and `mountains` tasks and `cycling_publish` write their wire through `pipeline/field_stubs/publish.py`, as the context tasks already did: snapshot, export, rating, gate, and the previous wire back when the gate fails. For every layer that carries `v5` (beaches, lakes, peaks, trails, cycling) the wrapper runs `pipeline/nature_tiers.py` after the export and before the gate, because the exporters write rows without `v5`. Without that step every gated nature export failed on `coverage fell: v5 ... -> 0` (beach_context, 2026-11-21), and the ungated rebuilds shipped rows without their badge until the weekly rating. `--no-rate` skips it. The rebuilds pass `--max-row-loss`: lost rows are judged once over the layer, at most 2% for the outdoor rebuilds and 5% for cycling (a superroute shipped as its sections replaces one row with several). A strict gate (no option) still fails on any lost row. The bound exists because a rebuild from thin stage files is the failure to stop: on the box, 2026-11-21, a beach export from the stored shortlists published 3,243 rows where the wire had 6,619. Tests: `tests/test_publish_gate_bounded.py`. Why the beach files were thin (found 2026-11-23): `build_beaches.py` passed a flat shortlist of 170 per country to the enrich stage, overriding the quota sizing in `enrich_beaches.shortlist_size`. It now passes none, so both commands size the shortlist from the region quotas; it builds the aspect and protection readers as `enrich_beaches.py` does; and the `beaches` task runs it with `--no-context --max-hours 24`: the photographs for the quota-sized shortlists come in, the Overpass context is left to `beach_context`, and no country's enrich starts after 24 hours, while the export and the gate still run. Tests: `tests/test_build_beaches_shortlist.py`.

**Data behind it.** Wikidata (CC0) through QLever and WDQS; the published wire (`continent-app/public/{trails,cycling,beaches,lakes,mountains}/`); `data/trails/famous_registry.json`; BRouter on the box for the seeds. Commands: `python pipeline/famous/build_reference.py --kind all`, `python pipeline/famous/coverage.py --kind all --sample 30 --handoff`, `python pipeline/trails/seed_routes.py --dry-run|--write`.

**Where it lives.** `pipeline/famous/`, `pipeline/trails/seed_routes.py`, `data/famous/`, `data/reports/famous/`, tasks in `pipeline/tasks/trails.py`. Tests: `tests/test_famous_match.py`, `tests/test_famous_reference.py`, `tests/test_trail_seed_routes.py`, `tests/test_trail_reference_stages.py`, and `test_famous_reference_passes_by_id` in `tests/test_trail_derived_gate.py`.

**Limits.** First report, 2026-11-21, on the box's wire with its stored stages: famous (tier A) items in Viantra, trails 210 of 663 (32%, 92 more only as a piece), cycling 45 of 235 (19%, 12 more only as a section), beaches 141 of 186 (76%), lakes 165 of 249 (66%), mountains 287 of 346 (83%). Missing for a reason: trails 170 with an OSM route not published, 155 with no OSM route, 31 over 400 km; cycling 159 not on the wire (14 of the 17 EuroVelo lines among them) and 19 to review; beaches 26 dropped at export, 9 never harvested, 10 to review, 34 handed off; lakes 77 dropped at export (Lake Garda, Lake Zurich, Chiemsee among them), 5 cut before enrichment, 2 never harvested, 83 handed off; mountains 37 dropped at export, 18 never harvested, 4 cut before enrichment (Stromboli, Tre Cime di Lavaredo, Weisshorn, Mount Pico among them), 58 handed off. The hand check of the seeds took out Holy Island (an island typed as a mountain), the drained Lake Copais and Fucine Lake, and seven non-beaches (an LNG terminal, three fjords, a bay, a harbour, a gorge) (`not_famous` in `canaries.json`). Cycling: 135 famous routes handed off. A box dry run of curation with the famous ids and the 2026-11-20 list (679 famous trails, before the judgement-1 rebuild to 663) picked 406 of the 702 reference trails ahead of the quotas: 180 of the 282 D24 trails (157 on the live wire) and 226 of the 428 new Wikidata ones (8 of those have only generic or short names, match by id alone and are not among the 702), with 18,399 walks rated as before; a first dry run had 17 more, all short derived pieces named like a famous trail, which is why a Wikidata trail claims a derived route by id only. Sitelinks are a Wikipedia-shaped idea of fame: an Instagram-famous place with one article stays in tier B or needs a canary. Only trails has a second independent web source (the D24 reference); for cycling, beaches, lakes and mountains the second list is the canaries, a hand list of names (EuroVelo's official list and a prominence list are the candidates; Blue Flag has no open licence). Only 5 of the 155 famous trails with no OSM route have a Wikidata start and end, and the box dry run of 2026-11-20 refused all 5 (two on roads, two off their points, one too long), so the start-and-end plan closes almost nothing; the trailhead-and-landmark plan (2026-11-21) reaches 43 of the 155 (day walks with a D24 trailhead; 4 more with a trailhead are multi-day), not yet run against BRouter on the box, so how many it keeps is not measured. The other 103 have neither a trailhead nor a Wikidata start and end. The stage pass (D25 e) applies to all 31 famous trails over 400 km and all 92 published only as a piece; how many it lifts to `in_as_stages` waits for the next curation and coverage run. Beaches, lakes and mountains name the stage that lost an item where their stored stages are on hand (the box); the export gate itself (score, photo, dedupe, quota) is named once the exporters log their drops (D25 b). Beaches and cycling take their hand-off since 2026-11-21 (`seed_beaches.json`, `seed_cycling.json`; see their sections); their effect is measured after their next box runs.

### Trail distance, climb and walking time

**What it does.** Each trail shows its length, metres up and down, the highest point, a height profile and a walking time.

**How it works.** `pipeline/trails/elevation.py`:
1. **Sampling.** The line is sampled every `SAMPLE_STEP_M = 30` m from the Copernicus GLO-30 DEM with bilinear interpolation. SRTM is not used, because it stops at 60 degrees north.
2. **Cleaning.**
   - Runs of zeros at the coast are interpolated away (`COAST_RUN_MAX = 3`, `COAST_LAND_M = 5`).
   - Missing values are filled linearly.
   - Over `MAX_NODATA_FRAC = 0.2` missing, the metrics are left empty (`low_coverage`).
3. **Climb.** A `SMOOTH_WINDOW = 3` moving average, then a `CLIMB_THRESHOLD_M = 5.0` hysteresis on local highs and lows. It was calibrated on 272 Swiss routes; computed versus tagged median is 0.94.
4. **Steepness.** Max grade over `GRADE_SPAN_STEPS = 3` (about 90 m). Shares steeper than 10% and 15% are kept. The profile has `PROFILE_POINTS = 200` points.
5. **Walking time** (`duration_min_din33466`, the DIN 33466 rule):
   - speeds are 4 km/h on the flat, 300 m/h up and 500 m/h down;
   - the slower of the flat time and the climb time counts in full, the faster one counts half.
6. Spliced routes get their distance fixed by a later `--sync-only` splice step.

**Data behind it.** Copernicus GLO-30 DSM (credited "Copernicus GLO-30 (c) ESA and Airbus"). Task `trails_elevation`, run after `trails_ingest`.

**Where it lives.** `pipeline/trails/elevation.py`, `pipeline/trails/elevation_validate.py`, `HeightProfile` in `continent-app/src/browse/OutdoorParts.jsx`.

**Limits.** Routes with more than 20% missing DEM have no climb or time. Walking time ignores terrain and grade.

### Trail page

**What it does.** A trail opens a full page: photos, the key facts, a map with a height profile, a GPX download, and what to know before going. It ends with how to get there and other walks nearby.

**How it works.** `continent-app/src/browse/TrailPage.jsx` uses the shared outdoor page (see below).
- **Head.** The name without the route number (the number becomes a badge), the rating, a rank line, and a lead from the first `why` reason or the story.
- **Six facts.** Grade, length, time (`duration_min`), climb up and down (`ascent`, `descent_m`), high point (`elevation.ele_max_m`), and route type (from the wire, else the `is_loop` test).
- **Forecast.** `RouteRainWarning` warns about rain.
- **Route.** Map plus height profile, GPX download, "Follow on the map".
- **Before you go.**
  - `GradeCard`, then season ("typically" when estimated), and waymarking with the ref.
  - Water points and up to 3 huts.
  - Dogs and permit.
  - Who the walk is not for (`notForLines`), then `SafetyBlock`.
- **Getting there.** Start name and height, nearest town, `access.parking`, and up to 3 `access.transit` stops.
- **Along the way.** Up to 6 highlights, each with the nearest photo within 1.5 km, plus stages, bases, stops and the parent route ("part of X, n stages").
- **Other walks nearby.** Nearby trails, peaks, lakes and beaches.
- **Side card.** Grade, length, time, climb and route, plus GPX, directions and a stay line.
- **Sources.** `attribution_text`, else "OpenStreetMap", plus upload and report-a-problem forms.
- **Photos.** Detail images, then the card image, then the nearest destination's photo, labelled as a photo nearby.
- **Loading.** `lib/trails.js` loads `/trails/{CC}.json`, `/trails/trip/{id}.json` and `index.json`. It checks the content type, because the app's fallback page answers with HTML.

**Data behind it.** The trails wire from `trails_rate`, plus outdoor page fields from `outdoor_pages` (see below).

**Where it lives.** `continent-app/src/browse/TrailPage.jsx`, `continent-app/src/lib/trails.js`, `continent-app/src/browse/OutdoorParts.jsx`, `pipeline/trails/export_wire.py`, `pipeline/outdoor/derive_outdoor_pages.py`. Latest report: `T918-T922`.

**Limits.**
- Photos on 3,554 of 17,670 rows (20%) and summaries on 459 (2.6%) at the 2026-09-13 baseline. 739 (54%) of region top trails had no photo.
- `access.transit` is empty in every layer (T918-a).
- Dogs, permit and hut season are placeholders (T918-d).
- Parking only exists within about 1.5 km of a Viantra destination (964 trails).
- Tagged suitability is thin: 6 routes for wheelchairs, 83 for dogs.
- Outdoor page data is not yet pushed to R2 (T954-a).

**Trail address and cards (T1102, G13).** An open walk writes `#trail=ID&tc=CC` on the history entry its layer pushed (`trailHash` in `src/lib/routeLinks.js`, effect in `DestinationsTab.jsx`), so it can be shared, bookmarked and reached with Back; closing it takes only those two params off. A city day has no trail page and writes none. The top-band rail tile ("Top-rated walks in ...") shows length, walking time and climb in one line (`trailFigures` in `src/lib/cardFillings.js`); the list card shows the same three as badges. A place page's "Around here" rows are real links to the feature's own address (`featureHref`), and the trail page's "Stay nearby" line links back to the town.

### Cycling routes and the cycle page

**What it does.** Viantra lists bike routes and multi-day tours with surface, traffic, stages and ride time. A traveller can see how much is paved and traffic-free, and where each stage ends with beds.

**How it works.**
1. **Harvest.** `harvest_cycling.py` reads OSM `route=bicycle` relations with `icn`, `ncn`, `rcn` or `lcn` networks, or a name, from the same Geofabrik extracts.
   - Node-network edges go to `cycle_node_edges`.
   - Superroutes are kept only as membership (`carta:family_ref`).
   - Geometry is cross-checked against EuroVelo GPX and national portals (`AGREE_TOL_M = 40`).
   - **Famous routes** (D25 d, `seed_cycling.py`). `data/famous/seed_cycling.json`, written by `pipeline/famous/coverage.py --handoff`, names the famous cycle routes the wire lacks. Their OSM relations (Wikidata P402 and the trails famous registry) are always assembled, even when the filter or `--limit` would skip them; a relation id is pinned in any extract that holds it. A route with none of its relations in an extract is looked up there by name: a `route=bicycle` relation whose folded `name` or `name:en` equals one of the route's names, only in the route's own countries, never a node-network edge or a feeder with another name. A famous superroute, or a route made only of child relations, is not assembled; its sections are, depth first, without variant roles. Each pinned row carries `raw_tags["carta:famous"]` (`why: "famous"`, `wd`, `name`, `how`, `section`); a section without a network of its own takes the route's name as `cycle_network`. Several name hits are the route's sections too. The log line per country says how many famous relations were found and assembled.
2. **Surface.** Length-weighted `way_spans` with a `known_share`. `BIKE_ALLOWS`: touring allows only tracktype grade1, gravel allows grade1 to 3, mtb allows all.
3. **Safety.** A house metric: 10 minus the mean penalty.
4. **Stage planner** (`stage_planner.py`, `cycle_tour_v1`):
   - `PACES`: relaxed 45 to 65 km with up to 600 m climb; balanced 65 to 95 km, up to 1,000 m; strong 95 to 130 km, up to 1,600 m.
   - Tours run 120 to 1,200 km (`MIN_TOUR_M`, `MAX_TOUR_M`) with 3 to 14 stages.
   - Stage ends snap to a service town (`BAND_STRETCH = 0.18`, retried at `BAND_WIDEN = 0.35`). Each end needs `MIN_BEDS = 3` and a bailout within `BAILOUT_KM = 20`.
   - Up to `MAX_CHAIN = 3` routes can chain when their ends are within `CHAIN_JOIN_M = 2000`.
   - Season from climatology: high at least 11 C, low at least minus 2 C, rain at most 160 mm.
5. **Ten hard checks** (`validate_cycling.py`):
   - continuity, stage budget, real overnights, no repeats, surface fit;
   - safety floor (`SAFETY_FLOOR = 4.0`, `TRUNK_LIMIT_M = 2000`);
   - water and food (`DRY_LIMIT_M = 40000`), bailout;
   - images (`TOUR_IMAGES_MIN = 4`), season.
6. **Export** (`export_cycling.py`):
   - The rated tier needs `SCORE_GATE = 5.4` and `PHOTOS_RATED_MIN = 2`, with `COUNTRY_CEILING = 900`.
   - Score weights: scenic 0.26, safety 0.20, surface 0.16, designation 0.14, services 0.14, shape 0.10 (`cycle_index.py`, `cycle_index_v1`).
   - Ride time uses `RIDE_FLAT_KMH = 18` plus `RIDE_MIN_PER_100M = 10` minutes per 100 m of climb.
   - The floor (`basic_row`): named, 3 km or more, one continuous part, placed in a region. A row that fails it is absent in any tier, famous or not.
   - Region quotas (`apply_quotas`): a region's rated rows over its target leave the wire. A famous row that cleared every gate stays rated beyond the target (`keep_famous`).
   - A famous row that misses the score or photo gate ships listed (unrated coverage), never editorial: no person vouched for it. Its card carries `wd` (the route's Wikidata id, which the famous coverage report matches on); a section's card also carries `sec: 1`, so the page says "part of" the route and the report counts the sections as stages. The export log counts the famous rows the floor kept out (`famous_not_continuous`, `famous_no_region`, ...).
7. **Cycle page** (`CyclePage.jsx`).
   - Six facts, and a card with length, time, percent paved, percent traffic-free, GPX, and bike trains or directions.
   - Sections: Route (map and elevation), Surface and traffic (two bars), Stages (previous and next, or the tour's stages with season), Getting there, Along the way (facilities, towns), Other routes.

**Data behind it.**
- Sources: OSM (ODbL, kept in a separate `osm` block from Viantra's own `carta` block), EuroVelo GPX, national portals, Natura 2000, Emerald and the EEA coastline (CC BY 4.0). Photos come from Commons and Geograph within 400 m.
- Tasks: `cycling_harvest` (quarterly), `cycling_enrich`, `cycling_photos`, `cycling_bridge`, `cycling_publish`, or `python pipeline/cycling/build_cycling.py` for all.
- Wire of 2026-10-23: 513 rated, 16,460 listed, 16 tours, 39 countries.

**Where it lives.** `pipeline/cycling/` (`harvest_cycling.py`, `seed_cycling.py`, `stage_planner.py`, `validate_cycling.py`, `cycle_index.py`, `export_cycling.py`, `cycle_images.py`, `bridge_gaps.py`), `continent-app/src/browse/CyclePage.jsx`, `continent-app/src/lib/cycling.js`, `archive/execution-2026-11-11:archive/docs-2026-11/CYCLING.md`.

**Limits.**
- In GB, 95 of 103 tour candidates fail continuity.
- The Hebridean Way scores 3.9, because safety reads road class.
- 26 tours were refused by the image gate.
- Cycle pages have no "Stay nearby", because rows carry no `base` (T922-a).
- Bike trains are a placeholder (T918-d).
- Famous routes (D25 d): the hand-off takes effect only after `famous_coverage --handoff` writes `data/famous/seed_cycling.json` and the quarterly `cycling_harvest` and the chain after it run; not measured yet. A famous section whose line breaks at a border or in OSM stays out (the floor is not loosened). A route over 400 km is held only as sections. Tests: `tests/test_famous_cycling.py`.
- A region's rated rows over its quota are dropped, not listed, although the code marks them `l` first (`apply_quotas` builds its listed list before the demotion). Not changed by D25 d.

### Beaches

**What it does.** A beach page tells a traveller how clean the water is, how warm the sea gets by month, what the beach is made of, which way it faces and what is on it. It then shows how to get there and other beaches nearby.

**How it works.**
1. **Spine.** The EEA bathing water register (`pipeline/beaches/eea_spine.py`), 22,289 designated sites. Sea sites are `SEA_TYPES` (`Coastal`, `Transitional`); inland sites are `INLAND_TYPES` (`Lake`, `River`).
   - An EEA site joins an existing beach within `MERGE_KM = 1.2` when the names agree, or `SAME_PLACE_KM = 0.2` without a name match.
   - `_ISO_ALIAS` maps EL to GR and UK to GB. Without it, Greece's 1,734 sites were lost.
2. **Harvest.** OSM from Geofabrik extracts: `natural=beach|shingle|sand` and `leisure=beach_resort|swimming_area`.
   - Unnamed beaches borrow the nearest bay or village name (`nameSrc: osm_near`).
   - Length is read from the geometry. Wikidata adds names, images and sitelinks.
3. **Water quality.** Classes are `CLASSES` (Excellent, Good, Sufficient, Poor) for `YEAR = 2025` (`harvest_bathing_water.py`).
   - In the score (`WATER_VALUE`): Excellent 1.0, Good 0.7, Sufficient 0.35, Poor 0.0. An unmeasured beach gets `WATER_DEFAULT = 0.62`.
   - The page shows the class as four named steps, with its year and sampling site (`WaterClass`).
4. **Sea temperature** (`harvest_sea_temp.py`).
   - Source: NASA JPL MUR SST v4.1 monthly through NOAA CoastWatch ERDDAP, sampled every 0.03 degrees.
   - A cell counts only if all 12 months are valid. The nearest valid cell must be within `BEACH_MAX_KM = 6.0`, with values inside `PLAUSIBLE` (minus 2 to 32 C).
   - `derive_outdoor_pages.py` writes `sea_temp` (12 values). The page draws a 12-month strip with the three warmest months highlighted.
   - Not found in code: a "comfortable to swim" threshold for sea temperature.
5. **Score** (`beauty_index.py`, `beach_beauty_v2`).
   - Weights: setting 0.24, acclaim 0.18, water 0.16, sand 0.14, wildness 0.14, comfort 0.10, space 0.06, photo 0.06. They sum to 1.08 and are normalised.
   - A `STANDOUT_BONUS = 0.15` applies for setting, sand, wildness or space.
   - Size classes: a cove is up to `COVE_MAX_M = 200`, a strand at least `STRAND_MIN_M = 2000`.
6. **Gate** (`export_beaches.py`):
   - a name test, then `MIN_SCORE = 5.6` for the rated tier;
   - at least 4 images with an evidenced lead photo;
   - beaches that fail fall to the listed tier instead of being dropped;
   - dedupe within 150 m, a quota per coastal stretch, and floors of at least 1 per NUTS3 and 3 per coastal stretch;
   - `PUBLISH_MAX = 900`.
   - Famous beaches (D25 c, see "Famous coverage" above) are the exception, as the next step says.
7. **Famous seed** (D25 c). `pipeline/famous/coverage.py --handoff` writes the famous beaches the wire lacks to `data/famous/seed_beaches.json`, keyed by Wikidata id with `why: "famous"`; `pipeline/beaches/seed_beaches.py` reads it (`famous_entries()`, `by_country()`, `[]` when the file is absent). There is no hand seed for beaches.
   - Harvest (`harvest_beaches.resolve_seed`, after the OSM and register merge, and on a cached country too, so no `--refresh` is needed): an id already on a row marks it `seed: {why: "famous", name}`. Any other id is fetched by id (`ITEMS_QUERY`, any class and country, coordinate required) and folds into the OSM row that names it, or an unlinked row within `MERGE_KM` whose name agrees, else becomes a row of its own under the seed's country. An item Wikidata gives no coordinate is reported as unresolved, never invented. A row only a seed brought in leaves when its seed does.
   - Enrich: `pick_shortlist()` adds every famous seed the prelim cut left out.
   - Export: a famous beach goes first into the dedupe, so it is kept over a neighbour on the same sand; past every gate it ships rated beyond the region quota, the country cap and `PUBLISH_MAX` (`keep_famous`). One that misses the score, photo or reasons gate ships as a listed row (`famous_listed`: unrated coverage, never an editorial pick), and a non-famous rated row within 150 m of it gives way (`clear_for_famous`). The name test and the Europe window still apply.
8. **Swim bans.** `harvest_swim_bans.py` finds OSM `swimming=no` or `bathing=no` within `RADIUS_KM = 5.0` of a destination (`KEEP = 6`). This feeds the place page, not single beaches. No row means nothing is mapped, not that swimming is allowed.
9. **Page sections** (`BeachPage.jsx`).
   - Facts: water class, surface, lifeguard, length, facing, access.
   - The water: class steps, sea by month, waves, facing, lifeguard season.
   - On the beach: facilities, including shade, sunbeds, step-free, dogs, naturist.
   - Getting there; other beaches, with nearby trails and bike routes.
   - There is no route map or GPX.

**Data behind it.**
- Sources: EEA bathing water (EEA re-use terms), UK Defra (`uk_bathing.py`, OGL v3), OSM (ODbL), Wikidata (CC0), Natura 2000 and Emerald (CC BY 4.0, 29,749 polygons, `protection.py`), NASA MUR SST (public domain).
- Tasks: `bathing_water`, `beaches`, `sea_temp`, `beach_context` (all quarterly), `dest_overlays` for swim bans.
- Wire: `public/beaches/index.json` (2026-10-29) holds 2,745 rated and 3,873 listed beaches.

**Where it lives.** `pipeline/beaches/`, `pipeline/harvest_bathing_water.py`, `pipeline/harvest_sea_temp.py`, `pipeline/harvest_swim_bans.py`, `continent-app/src/browse/BeachPage.jsx`, `archive/execution-2026-11-11:archive/docs-2026-11/BEACHES.md`.

**Limits.**
- Sea temperature reaches no beach yet: `sea_temp` is filled on 0 rows (the chain is fixed and tested on a recorded ERDDAP fixture in T1097; the real box run is T1097-a). The first run stopped after 12.7 hours on an ERDDAP HTTP 503 and now resumes in 6-hour slices (T918-b).
- Defra England and Wales returns HTTP 403, so GB beaches have no water class. Scotland (SEPA) and Northern Ireland (DAERA) are not connected, and Northern Ireland beaches are dropped.
- No Blue Flag data.
- Shade, sunbeds, lifeguard season and waves are placeholders (T918-d); step-free is known for 33 beaches, parking for 522.
- The four-photo pass has not run to completion.
- The famous seed is tested on fixtures only (`tests/test_famous_beaches.py`); it has not run on the box. The seed file does not exist until the next `coverage.py --handoff`. A seed that folds into an OSM row gives that row a Wikidata id and name, so its beach id changes once.

### Lakes

**What it does.** A lake page leads with whether you can swim there and how warm the water likely is by month. It then covers the shore, how to get there and other lakes nearby.

**How it works.**
1. **Selection.**
   - Wikidata lakes, reservoirs and lagoons: `FAME_N = 700` by fame plus `AREA_N = 250` by area per country.
   - OSM water bodies of at least `MIN_AREA_HA = 5.0` (`osm_water.py`).
   - A shore path counts when a path runs within `PATH_BUFFER_M = 50` of the shore for at least `PATH_MIN_M = 300`.
2. **Swim verdict** (`lake_index.swim_rule()`), first match wins:
   1. a curated seed value;
   2. a prohibition (OSM `swimming=no`, `access=no|private`, or a ban phrase in Wikipedia) gives `no`, or `limited` if the lake also has EEA sites;
   3. EEA lake or river bathing sites on the shore give `yes`;
   4. a mapped swimming place gives `yes`;
   5. a drinking water reservoir gives `limited`;
   6. otherwise `unknown`.
3. **Water temperature is modelled.**
   - It starts from CHELSA V2.1 monthly air normals (1981 to 2010).
   - `water_temp_estimate` adds thermal lag (half of the previous month), solar gain up to about 2 C, and corrections for depth and altitude above about 800 m.
   - Every series carries `swim.est: true`. Geothermal lakes get no estimate.
   - Thresholds: `SWIM_WARM_C = 18.0`, `SWIM_GOOD_C = 20.0`.
4. **Score** (`lake_index_v2`).
   - Weights: scenery 0.25, swimming 0.20, activity 0.14, acclaim 0.13, water 0.10, wildness 0.08, photo 0.06, shore 0.04.
   - `SWIM_VALUE`: yes 1.0, limited 0.55, unknown 0.4, no 0.
5. **Gate** (`export_lakes.py`):
   - `MIN_SCORE = 5.4`, `MIN_IMAGES = 4`, `PUBLISH_MAX = 400`, `DUPLICATE_KM = 1.2`;
   - at least `COUNTRY_FLOOR = 4` per country (score at least `FLOOR_MIN_SCORE = 4.0`) and `BASIN_FLOOR = 2` per basin.
6. **Page sections** (`LakePage.jsx`).
   - The swim verdict is the first fact.
   - Swimming: source, lifeguard season, water class, modelled month strip, hazards.
   - Around the shore; Getting there; other lakes, with nearby trails and peaks.

**Data behind it.**
- Sources: Wikidata (CC0), OSM (ODbL), EEA bathing water, CHELSA (CC BY 4.0), Wikipedia (CC BY-SA, facts only).
- Tasks: `lakes` and `lake_detail` (quarterly). They need the EEA cache and the CHELSA file (`guard_lakes`).
- Wire: 1,628 rated and 1,048 listed lakes.

**Where it lives.** `pipeline/lakes/` (`harvest_lakes.py`, `osm_water.py`, `lake_climate.py`, `lake_index.py`, `export_lakes.py`), `continent-app/src/browse/LakePage.jsx`, `docs/LAKES.md`.

**Limits.**
- Water temperature is an estimate, not a measurement. Lake Como reads 0 C in January and February (T641-d).
- Photo pass rates are low in the north: Norway 13% of 867 lakes, Ireland 12% of 641, Iceland 16% of 197.
- Entry price, rentals and lifeguard season are placeholders (T918-d). Parking is filled for 72 lakes, altitude for 964.

### Mountains and peaks

**What it does.** A mountain page shows how high and prominent a peak is, which walks reach the top, which lifts help, and which months are snow-free. It ends with safety notes and other peaks nearby.

**How it works.**
1. **Sources.**
   - Wikidata: 247,164 mountains in 43 countries, 171,183 of them in Norway.
   - OSM (`osm_spine.py`): `natural=peak|volcano|saddle` and `mountain_pass=yes` nodes, ridges, aretes and cliffs over 500 m, and plateaus.
   - OSM and Wikidata are matched by the `wikidata` tag, else within `OSM_MATCH_M = 150`.
   - Extra Wikidata passes add country high points (P610), plus hills and volcanoes for countries under `THIN_POOL = 900` rows.
   - Not found in code: a minimum prominence or height for selection.
2. **Terrain** (`terrain.py`, `terrain_v1`, Copernicus GLO-30).
   - Prominence by flooding (`promSrc: "dem_min"` marks a lower bound) and isolation.
   - A height check that flags a gap over 30 m.
   - A viewshed to `VIEW_RADIUS_KM = 30`.
   - Ascent slope bands (`SLOPE_BANDS`).
3. **Score** (`peak_index_v2`). Weights: scenery 0.24, access 0.20, acclaim 0.18, stature 0.16, experience 0.14, views 0.06, photo 0.02.
4. **Season** (`season.py`, `peak_season_v1`).
   - NASA POWER climatology, corrected to summit height at 6.5 C per km.
   - Snow lies below minus 2 C and none lies above 4 C.
   - Good months have snow under `BEST_MAX_SNOW = 35` percent and temperature over `BEST_MIN_TEMP_C = 3`. If no month qualifies, the 3 warmest are named and the peak is marked `snowbound`.
   - The page marks snow months at 75 percent or more and storm months at 30 percent or more.
5. **Lifts.** `harvest_lift_hours.py` reads OSM `opening_hours` and `charge` on aerialways or funiculars within `LIFT_M = 2500` of peaks already marked lift-served. `NEAR_LIFT_M = 3000`. The fare is recorded but not shown.
6. **Routes to the top.** `derive_outdoor_pages.py` lists trails that pass within `SUMMIT_M = 150` of the summit and within `SUMMIT_DZ = 60` m of its height, up to `ROUTES_MAX = 4`.
7. **Gate** (`export_peaks.py`):
   - `MIN_SCORE = 5.0`, `MIN_IMAGES = 4`, `PUBLISH_MAX = 300`, `DUPLICATE_KM = 1.0`;
   - at least `COUNTRY_FLOOR = 8` per country and `RANGE_FLOOR = 2` per GMBA range;
   - tiers are rated, listed and editorial.
8. **Page sections** (`MountainPage.jsx`): routes to the top, huts and lifts, when to go, before you go (hazards, slope, safety), other peaks. The page never writes a route description.

**Data behind it.** Wikidata (CC0), OSM (ODbL), Copernicus GLO-30, NASA POWER. ERA5 is written but needs `CDSAPI_KEY`. Tasks: `mountains` and `peak_context` (quarterly). They need the Wikidata cache (`guard_mountains`). The wire holds 728 rated peaks.

**Where it lives.** `pipeline/mountains/` (`osm_spine.py`, `harvest_peaks.py`, `terrain.py`, `season.py`, `peak_index.py`, `harvest_lift_hours.py`, `export_peaks.py`), `continent-app/src/browse/MountainPage.jsx`, `archive/execution-2026-11-11:archive/docs-2026-11/MOUNTAINS.md`.

**Limits.**
- Photos are the binding constraint: Norway passes 23.4% against 36.8% for the whole layer.
- Monaco's floor cannot be met (only 2 rows).
- Routes to the top are found for 275 of 2,143 peaks. Lift and hut info are placeholders (T918-d).
- Storm and crowd data are open (T921-a).
- `SUMMIT_LIFT_M` is 250 in `peak_index.py` and 700 in `enrich_peaks.py`.

### Shared outdoor page pattern

**What it does.** Trail, cycle, beach, lake and mountain pages share one layout: photos, head, facts, a jump bar, sections, a score section and sources. A traveller learns the layout once and finds the same things in the same place.

**How it works.**
- **Components.** `OutdoorParts.jsx` (class prefix `.ox-`) exports:
  - `OutdoorPage`: page bar, a 1 plus 4 photo mosaic, head, 4 to 6 facts, a sticky jump bar, sections, a "why it rates" section and sources. From 1024 px a side card with "Add to a day plan" appears; below that, a foot bar.
  - Building blocks: `StayLine`, `RouteBlock`, `HeightProfile`, `GradeCard` (6 SAC steps), `CheckRows`, `Facilities`, `WaterClass` (4 steps), `MonthStrip` (12 bars), `SafetyBlock` (112 and the weather), `MapSpot`, `AlongCards`, `OtherNearby`.
  - Helpers: `outdoorPdfModel`, `plainName`, `monthIndex`, `accessRows`, `pointRow`.
- **Empty sections.** A section without data is not drawn, and its jump link is dropped.
- **Derived fields.** `pipeline/outdoor/derive_outdoor_pages.py` (task `outdoor_pages`, weekly) adds fields. It is idempotent, and hand-filled values in `cache/outdoor/{layer}.json` win over derived ones.
  - Beaches: `sea_temp`, parking within `PARKING_M = 500`, and `step_free` (OSM `wheelchair=yes` gives true, steps give false).
  - Lakes: `alt_m` from Wikidata, else a trail DEM point within `ALT_TRAIL_M = 150`, and parking within 500 m.
  - Mountains: routes to the top (see Mountains).
  - Trails: parking within 400 m.
  - All layers: up to 3 transit stops.
- **Nearby outdoors.** `NearbyOutdoors.jsx` reads build-time `nb` ids from `pipeline/joins/neighbours.py`. Radii (`NB_RADIUS_KM`):
  - beach to trail 5 km, to beach 15, to cycle route 3;
  - lake to trail 4, to peak 15;
  - peak to trail 6, to peak 20;
  - trail to beach 3, to lake 2, to peak 3;
  - cycle route to anything 5.
  A row without an `nb` block renders nothing.

**Data behind it.** Built from the layer wires above, plus OSM parking and transit. Task `outdoor_pages`.

**Where it lives.** `continent-app/src/browse/OutdoorParts.jsx`, `continent-app/src/browse/OutdoorMap.jsx`, `continent-app/src/browse/NearbyOutdoors.jsx`, `pipeline/outdoor/derive_outdoor_pages.py`, `pipeline/joins/neighbours.py`. Report: `T918-T922`.

**Limits.**
- Many fields are placeholders until harvests exist (T918-d), and transit is empty in every layer (T918-a).
- Parking is found only within about 1.5 km of a destination.
- The derived data is not yet pushed to R2 (T954-a).

### Image ladder (sized copies)

**What it does.** Photos should load fast at the right size on a phone or a desktop. Viantra has two paths: resized links to Wikimedia, and its own AVIF and WebP copies, which are built but not live.

**How it works.**
1. **Live path: Wikimedia links.** `lib/heroImage.js` uses `WIKI_WIDTHS = [250, 330, 500, 960, 1280, 1920]`, the only widths Wikimedia renders; other widths answer 400.
   - `srcSetFor(url, max = 960)` builds the srcset, and `fallbackSrc` defaults to 500.
   - `HeroImage.jsx` defaults to `maxWidth = 960`, a 4:3 ratio, and lazy loading unless `eager`.
2. **Own copies (`ladder_v1`).** `pipeline/photos/derive.py` makes `LADDER`: AVIF at 320, 640 and 1280, plus WebP at 320 and 640 (`WIDTHS`). There is no JPEG rung.
   - The source is fetched at `SOURCE_WIDTH = 1920`, never upscaled, converted to sRGB, and stripped of metadata.
   - Quality: `AVIF_Q = 50`, `WEBP_Q = 75`.
   - Address: `{IMG_BASE}/{ih[0:2]}/{ih[2:4]}/{ih}/{w}.{fmt}`, where `ih` is the sha1 of the file title.
3. **App side.** `lib/imageLadder.js` (`IMG_BASE` from `VITE_IMG_BASE`, default `https://cdn.carta-europetravel.com/img`).
   - The srcset uses the real width from `d`. `ladderOf()` needs a 40-character `ih` and valid dimensions.
   - `ph` is a 24-character placeholder: 6 colour blocks in a 3 by 2 grid (`wire_ladder.py`). It is painted as a CSS gradient so it never becomes the largest paint.
4. **Rendering.** `LayerPhoto.jsx` renders `<picture>`: AVIF, then WebP, then an `<img>` with the Wikimedia URL.
   - Sizes: `HERO_SIZES = '(min-width: 769px) 860px, 100vw'`, `THUMB_SIZES = '(min-width: 769px) 215px, 25vw'`.
   - The hero loads eagerly with high priority and an AVIF preload. On error it falls back to the plain image.
5. **Switch.** `lib/pictureFlag.js`: `PICTURE_LAYERS = ['beaches', 'lakes', 'mountains']`, set by `VITE_PICTURE_LAYERS` or `?pic=`. Unset or empty means every layer (`BUILD_DEFAULT = 'all'`, T052-d, 2026-11-18); `off` turns it off. A record without `ih` shows Wikimedia as before.
6. **Wire join (T052-d).** `run_pipeline.py` sets `CARTA_IMG_MANIFEST=cdn`, so every beach, lake and mountain export it runs fetches `img/manifest/<layer>.json` from the CDN (`wire_ladder.cdn_manifest`) and joins `ih`, `d` and `ph` into the wire. A 404 writes the wire without the ladder; a network failure uses the last good copy in `data/img_manifest/`. The monthly `picture_join` task re-exports the three layers (cache only, no Overpass) so a derive run on a worker reaches the wire. `--img-manifest off` or `CARTA_IMG_MANIFEST=off` writes a wire without it.
7. **First paint: own copies first (H12, T1105).** Destination heroes and gallery photos (Explore cards and rails, the destination page mosaic and its similar cards) go through `HeroImage` / `LadderImg` (`components/HeroImage.jsx`) with the wire `image` record.
   - `lib/heroImage.js` `heroLadder(image, max)` works the address out in the browser: `commonsTitle(url)` folds the title exactly as `derive.canonical_title`, `sha1Hex` hashes it, and `ladderDims(w, h)` gives the rung sizes as `derive.rung_dims` (from the 1920 source, never upscaled, halves rounded to even). A record that already carries `ih` and `d` uses them.
   - Whether the copy exists comes from `lib/heroLadder.json` (`carta.hero-ladder.v1`), written by `pipeline/photos/hero_ladder.py` from derive.py's manifests: `live`, `missing` (12 hex characters of the title sha1 for each published photograph with no copy), `rev` (re-upload addresses) and `dims` (copies whose size differs from the wire's). `MAX_MISSING = 2500` keys; past that it stays not live and the ladder belongs on the wire (T052-d).
   - Not live, listed as missing, no w and h, not a Commons file, or `?pic=off`: the plain Wikimedia `<img>`, as before. A copy that fails to load drops that photograph back to Wikimedia.
   - The srcset offers rungs up to the first one at least `maxWidth` wide; the fallback `src` stays the Wikimedia URL and the credit is printed from the record, never from the copy.
   - The first two cards of the first two Explore rails load eagerly (`EAGER_RAILS`, `EAGER_CARDS` in `browse/ExploreRails.jsx`); every other card is lazy. `STORY_SIZES` is `(max-width: 768px) 64vw, (max-width: 1079px) 68vw, 570px` (a phone card is a 42vw square).

**Data behind it.** R2 bucket `carta` behind `cdn.carta-europetravel.com`. Objects are cached for a year as immutable; manifests for 300 seconds. Garbage collection (`derive.py gc`) waits 14 days and refuses to delete over 25% of the bucket without `--force`. Transcoding runs as `image_transcode` on a Hetzner CAX41.

**Where it lives.** `pipeline/photos/derive.py`, `pipeline/photos/wire_ladder.py`, `pipeline/photos/hero_ladder.py`, `continent-app/src/lib/imageLadder.js`, `continent-app/src/lib/heroImage.js`, `continent-app/src/lib/heroLadder.json`, `continent-app/src/lib/pictureFlag.js`, `continent-app/src/components/LayerPhoto.jsx`, `continent-app/src/components/HeroImage.jsx`, `archive/execution-2026-11-11:archive/docs-2026-11/PHOTOS.md`.

**Limits.**
- The CDN is live since 2026-11-17: three `image_transcode` runs on CPX22 workers (no CAX41 was free in any EU location) derived the published photos of beaches, mountains, trails, cycling, region, dest and dossier (68,687; job argument `published`). Lakes waits on a lakes cache tarball without a rescore hold. T052-a and T235-d stay open.
- The wire join is on since 2026-11-18 (T052-d); a layer's pages show its own copies after the first export that ran with it. Lakes have no manifest until their derive run, so lake pages stay on Wikimedia until then.
- `heroLadder.json` is live since 2026-11-17: 13,887 of 13,976 destination and gallery photographs have a copy, 89 are listed missing, 1,798 carry their real rung sizes in `dims`. It adds about 25 KB gzip to the entry chunk; storing one source size per `dims` key instead of three rungs would cut most of it (H12).
- Every surface except beach, lake and mountain pages still links to Wikimedia directly (T052-f).

### Licensed photo sources and credits

**What it does.** Viantra only shows photos whose licence allows reuse, and it credits the author and licence under each photo. A photo that owes a credit Viantra cannot give is not shown.

**How it works.**
1. **Sources.**
   - Wikimedia Commons: category walk to `CAT_DEPTH = 2`, and geosearch up to 10,000 m (`commons.py`).
   - Wikipedia lead images: `harvest_images.py`, `pithumbsize = 900`.
   - Wikidata P18, plus view properties P4640 panorama, P8592 aerial, P5252 winter (mountains) and P3451 night (`wikidata_views.py`).
   - Geotagged Commons and name-matched Wikipedia images for points of interest (`enrich_images_commons.py`, `enrich_images_web.py`).
   - Geograph for GB and IE (CC BY-SA, within `MAX_DISTANCE_KM = 20`).
   - Mapillary (CC BY-SA), only for rows with no other image, and never as the main photo.
2. **Refused.** Flickr (its delete-on-request terms).
3. **Licence gates.**
   - `derive.py` `NOT_STORABLE` refuses NC, ND, fair use, non-free, all rights reserved and empty licences.
   - `harvest_image_licenses.py` (`_BAD_LICENSE_RE`) refuses NC, ND and "by permission". It writes `ok:false` to `cache/poi_image_licenses.json`.
   - CC BY, CC BY-SA, CC0 and public domain pass. Licence data comes from Commons `extmetadata`.
4. **Credit text** (`photos/credit.py`).
   - The author comes from `Attribution`, then `Artist`, then `Credit`, with HTML stripped, capped at `MAX_LEN = 120`.
   - Public domain, CC0 and `AttributionRequired=false` need no credit.
   - `owes_credit()` blocks a CC photo with no author at export.
5. **Display.** `"Photo: {author, licence}"` as a caption line under the photos, linked to the source page. Before T1024 it sat on the image.
   - `lib/imageCredit.js` `creditFor()` handles Commons (via `public/poi_credits.json`, loaded on demand), Geograph and CDN copies (via `img/manifest/<layer>.json`). With no manifest it returns nothing and never guesses.
6. **Takedown** (`photos/takedown.py`).
   - Steps, in order: a ledger entry, a wire scrub, deletion of the 5 R2 copies, a Cloudflare cache purge, then a manifest rewrite. Each step reports ok, failed or skipped.
   - A needle and every wire string are compared after percent-decoding, lower-casing and spaces to underscores, so a typed title ("Colotois pennaria (2).jpg") matches the encoded URL the wire carries (`%282%29`). Before the owner sweep of 2026-11-12 it did not, and the T449 moth stayed on trail 86628. The trails export does not read the ledger (only the beach, lake and peak image passes and derive.py do), so a trails takedown needs `takedown.py scrub` after each trails export until it does.
   - `derive.py` refuses to run if the ledger has fewer rows than the last manifest recorded.
7. **Home film.** The home film uses Pexels clips. Their licence needs no credit, so none is shown (T621). The source of each clip is kept in `src/lib/homeDemo.js`.

**Data behind it.** Commons (licence per file), Wikidata (CC0), Wikipedia, Geograph, Mapillary, Pexels. Task `photo_sources` runs after the outdoor layers (`derive.py sources ... --upload auto`). Tasks `poi_images_wikidata` and `poi_images` are backfills.

**Where it lives.** `pipeline/photos/` (`commons.py`, `geograph.py`, `mapillary.py`, `wikidata_views.py`, `credit.py`, `takedown.py`, `derive.py`), `pipeline/harvest_images.py`, `pipeline/harvest_image_licenses.py`, `pipeline/enrich_images_commons.py`, `pipeline/enrich_images_web.py`, `continent-app/src/lib/imageCredit.js`, `archive/execution-2026-11-11:archive/docs-2026-11/PHOTOS.md`.

**Limits.**
- 22 photos owe a credit nobody can supply.
- The no-attribution waiver does not reach the wire.
- The Geograph dumps and key (`CARTA_GEOGRAPH_KEY`) and the Mapillary token are not set up.
- Day-plan photo strips (`TripDayPhotos.jsx`) show the place name but no credit.

### Hero image choice

**What it does.** Each place, beach, lake, peak or trail gets one lead photo. It should be sharp, show the subject itself and look good, and the same photo should not stand for two places.

**How it works.**
1. **Ranking** (`selection.py`, `photo_rank_v1`).
   - Beauty = 0.45 aesthetic + 0.20 Commons assessment + 0.15 NIMA + 0.10 technical + 0.10 season. Missing parts are dropped and the weights renormalised.
   - Commons assessment: Featured or Picture of the Year 1.0, Quality Image 0.75, Valued Image 0.6.
   - `P18_BONUS = 0.10`.
   - The hero is the highest beauty among `HERO_TIERS` (p18, title, viewcat, category, name). Tiers `geo` and `street` never become heroes (`NEVER_HERO`).
   - `GALLERY_MAX = 5` photos follow the hero. Close calls within `NEAR_TIE = 0.05` go to a review queue.
2. **Technical floor** (`technical.py`).
   - Short edge at least `HERO_MIN_EDGE = 800` for a hero and `GALLERY_MIN_EDGE = 500` for the gallery.
   - Blur is rejected below `BLUR_REJECT_BELOW = 25.0` (Laplacian variance).
3. **Aesthetics.** CLIP `ViT-L-14` with the LAION aesthetic head, scaled from `AESTHETIC_LO = 3.0` to `AESTHETIC_HI = 7.5` (`aesthetics.py`).
4. **Relevance.** A CLIP check (`relevance.py`, `MARGIN = 0.02`) can veto a photo but never admit one. P18 images are exempt.
5. **Duplicates.** `dedupe.py` treats `PHASH_SAME = 6` or `COSINE_SAME = 0.93` as the same image, and keeps one per cluster.
6. **Season.** The month comes from EXIF, metadata or the filename (`season.py`). The overcast probe is disabled (`CONDITION_ENABLED = False`).
7. **Brief.** `archive/execution-2026-11-11:archive/docs-2026-11/IMAGE_BRIEF.md` lists hard rejects: animal or plant close-ups, vehicles, interiors, maps or diagrams, satellite images, people or markers as the subject, and views from more than 2 km away unless framed "seen from".
8. **Destination heroes** (`audit_hero_images.py`).
   - Rejects `BAD_PATTERNS` (map, satellite, emblem, diagram, collage, document).
   - Checks the 12:5 frame (`HERO_FRAME_AR`) and flags narrow images.
   - `duplicateHeroes()` in `heroImage.js` withholds a photo used for two places within `SAME_PLACE_KM = 30`; the more famous place keeps it.

**Data behind it.** The sources above. Tasks `photo_sources`, `clip_sweep` (Hetzner), `images` and `hero_audit`.

**Where it lives.** `pipeline/photos/selection.py`, `technical.py`, `aesthetics.py`, `relevance.py`, `dedupe.py`, `season.py`, `vision_prompt.py`, `pipeline/audit/audit_hero_images.py`, `continent-app/src/lib/heroImage.js`, `archive/execution-2026-11-11:archive/docs-2026-11/IMAGE_BRIEF.md`.

**Limits.**
- The NIMA model is not converted, so its weight drops out.
- Only 29 of about 800 evaluation rows are labelled.
- Some beaches, such as Langevelderslag and Laguna Beach, have only building photos.

### Photo gallery

**What it does.** Place, journey and outdoor pages open with a set of photos. On a phone they swipe; on a desktop one large photo sits beside four small ones, with a button to see them all.

**How it works.** `continent-app/src/browse/PhotoGallery.jsx` has three variants.
- **Mosaic** (`layout="mosaic"`), used on `DestinationPage`, `JourneyPage` and `OutdoorParts`:
  - On a phone, a swipe carousel with round arrows, arrow keys and an "N photos" button. Since T1025 it runs edge to edge at 3:2, at most 36% of the screen height.
  - From 700 px wide, one large photo plus 4 small (`imgs.slice(0, 5)`). Each opens "Show all N photos" (`AllPhotos`), a dialog with focus trap, Escape to close, and every photo with caption and credit.
  - The first image loads eagerly with high priority; the rest load lazily.
- **Strip**: arrows, swipe and arrow keys, with the credit in the caption.
- **TilePhotos** on list tiles: the first photo loads at once, the rest on first touch, hover or swipe. Dots sit under the photo, and a tap opens the tile.
- **Order** is kept as given; the pipeline puts the hero first.
- **Broken images** are added to a `failed` set and removed. If none are left, the placeholder shows.
- **Day plans.** `TripDayPhotos.jsx` shows up to `MAX_PER_DAY = 4` photos per day at 3:2.

**Data behind it.** Image lists from each layer's wire, built by the photo pipeline above.

**Where it lives.** `continent-app/src/browse/PhotoGallery.jsx`, `continent-app/src/browse/TripDayPhotos.jsx`, `continent-app/src/browse/OutdoorParts.jsx`. Reports: `T1024`, `T1025`.

**Limits.** The four-photos-per-row target is not met everywhere. Most trails have no photo of their own (see Trail page).

### Image audits

**What it does.** Scheduled checks catch broken, badly framed, unlicensed or duplicated photos before travellers see them. Nothing in the app changes from this directly; it feeds fixes.

**How it works.**
1. **`image_audit`** (weekly, `pipeline/images/audit_all.py`, after `fix_url_queries.py`, with `--probe 20`). It checks:
   - URL shape: https, a known host, no query, a valid width, no SVG or `Special:FilePath`. The allowed hosts in `images/checks.py` are Wikimedia only.
   - Frame fit against the card CSS (`FIT_WEAK = 0.62`, `FIT_BAD = 0.55`) and size floors.
   - The licence, credit and evidence contract, coverage and country covers.
   - Duplicates more than `DUPE_KM = 30` apart.
   - An HTTP probe that checks content type, because the app's fallback answers 200 with HTML.
   Output: `data/reports/image_audit.json` and `image_audit_sheet.html`.
2. **`hero_audit`** (monthly, `audit_hero_images.py`, after `images`). It checks destination heroes, fixes them (the article's own images first, then a Commons geosearch), and runs a `dupes` pass. Output: `data/reports/hero_images_audit.json` and a contact sheet for review by eye.
3. **`drop_dead_files.py`** clears a URL only after the Commons API confirms the file is missing.
4. **`apply_image_dims.py`** writes `image.w` and `image.h` from `cache/hero_image_meta.json`.

**Data behind it.** The image wire files, the Commons API and the HTTP probe.

**Where it lives.** `pipeline/images/audit_all.py`, `pipeline/images/checks.py`, `pipeline/images/drop_dead_files.py`, `pipeline/images/fix_url_queries.py`, `pipeline/audit/audit_hero_images.py`, `pipeline/apply_image_dims.py`.

**Limits.** The latest `image_audit.json` is from 2026-08-26, so its numbers may be stale:

| Layer | Entries | No image | Heroes flagged |
|---|---|---|---|
| destinations | 3,038 | 0 | 86 |
| features | 7,069 | 606 | 0 |
| beaches | 1,191 | 0 | 10 |
| lakes | 1,061 | 0 | 47 |
| mountains | 687 | 0 | 25 |
| trips | 5,524 | 0 | 432 (poor fit) |
| trails | 5,243 | 1,631 | 183 |

It also found 200 cross-layer duplicates. The hero audit of 2026-08-25 found images on 3,035 of 3,038 destinations, flagged 115 and fixed 647.

### Photo correctness (D17)

**What it does.** Checks a weekly sample of heroes against the place they front. It catches a wrong town, a map, a logo or flag, an interior, a group photo or portrait, and an animal or object. A flagged hero is replaced by the next good photo on its own ladder. The flag rate is a D2 rule (ROADMAP D17, T1198).

**How it works.** `pipeline/photos/correctness.py`, run by the task `photo_check` (cadence `after` dossier, beaches, lakes and mountains; soft):
1. **Sample.** For each layer it takes `sample.per_layer` rows from `pipeline/photos/correctness.json`: destinations 200, beaches 100, lakes 100, mountains 100. Rows are picked by the lowest `sha256(week|layer|id)`, where week is the ISO week, so the sample rotates weekly. At a 5% flag rate, 500 heroes give a 95% interval of about plus or minus 2 points. `--all` checks every row.
2. **The ladder.** A destination's ladder is its `image` followed by its dossier `gallery` in order. A beach, lake or mountain row's ladder is its `images` list, with `images[0]` as the hero.
3. **Tier 1: cheap signals, no model.** Each reason is a strong flag or a weak doubt.
   - **Reused from the hero audit** (`classify` in `pipeline/audit/audit_hero_images.py`): file name, Commons categories, MIME type and size. These give svg, not_photo, map, emblem, diagram, satellite, document, collage, historical and off_subject.
   - **Added here:**
     - Strong: `interior`, `people` (group photo, portrait, minister) and `animal`.
     - Weak: `institution` (university, ministry, hospital), `weak_subject` (airport, station, stadium), `names_other_place` (the file names another place of the run and not this one) and `unnamed` (nothing names the subject).
     - The published coordinate (EXIF or {{Location}}), with a limit per layer (`km` in the config). Over `certain` is `wrong_place` (strong); over `far` is `far_coord` (weak).
   - **The subject's own name is removed before the word lists run**, so a beach called President, the Slezska Harta reservoir ("harta" is Romanian for map) and a Plaza Mayor pass.
   - A file with strong reasons is `flag`. One with only weak reasons is `unsure`. The rest are `ok`.
4. **Tier 2: vision, only for `unsure`.**
   - Gemini (feature `photo_check`, chain `gemini-flash-latest`, then `gemini-3.5-flash`) runs through `pipeline/ai_gateway.py` with the registry prompt `photo-check`. It gets the 640 px Commons thumbnail inline at low media resolution.
   - Settings: `vision.max_calls` 150 per run, and an answer below `min_confidence` 0.6 stays unsure.
   - A strong tier 1 flag stands whatever the model says.
   - Without `GEMINI_API_KEY` this tier is skipped and the unsure heroes go to review.
   - `--vision session:FILE` reads verdicts that a Claude Code session wrote from the prompts `--vision-prompts DIR` produces. The Claude API is never used.
5. **Replacement.** For a flagged hero the check walks the ladder up to `ladder_depth` (6) and takes the first candidate that comes out `ok`. Nothing outside the ladder is ever picked, so credit, licence and evidence travel with the file. If no candidate is ok, the hero stays and the row goes on the review list.
6. **Writes.** The check writes `data/reports/photo_check/<date>.json` (`carta-photo-check/1`). It contains totals and per-layer rates, each result with its tier 1 reasons, tier 2 answer, ladder tries and action (`keep`, `replace`, `review`), and the review list. The wires change only with `--apply`. That re-checks the keys, moves the replacement to `images[0]` (dropping `ph`, which the next export recomputes) or rewrites a destination's `image` from the gallery record.
7. **The D2 rule.** The runner layer `photos` (`scripts/validation/layer_photos.py`) turns the report into shares: `flagged` (hard, lower is better, 2 points of tolerance, `min_n` 100), `unsure` (soft) and `coverage` (soft). `scripts/quality/engine.py` reads it through `gate_from_disk`. The task writes that result (`--validate`) only once `data/reports/validation/photos/baseline.json` exists.

**Data behind it.** The shipped wires (`public/app_data.json`, `dossier/`, `beaches/`, `lakes/`, `mountains/`) and `cache/hero_image_meta.json` (the hero audit's Commons metadata, filled by `--fetch-meta`).

**Where it lives.** `pipeline/photos/correctness.py`, `pipeline/photos/correctness.json`, `prompts/photo-check/v1.md`, `scripts/validation/layer_photos.py`, the task in `run_pipeline.py`. Tests: `tests/test_photo_correctness.py`.

**Limits.**
- **Before any run.** On 2026-11-07 the cheap tier ran in a cloud container with no Commons metadata, so the file name and caption signals only. The week's sample of 500 had 1 flagged (0.2%) and 63 unsure (12.6%). The whole list of 8,942 heroes had 42 flagged (0.47%), 1,110 unsure and 12 with a ladder replacement.
- **Real finds:**
  - Keir Starmer's official portrait on Tiverton, Hythe and Rothwell
  - the Japanese Emperor's flag on Tenno
  - the Flag of Europe on Eu
  - a grizzly bear on Fur
  - telephone dialling code maps on Kington and Heathfield
- **Not yet run with Commons metadata or the vision tier** (owner steps T1198-b and T1198-d).
- `unnamed` sends about one hero in five to tier 2 (lakes 19%), which `max_calls` caps.
- Trails, cycling and trips heroes are not sampled yet.

### When there is no photo (map and placeholder fallback)

**What it does.** When Viantra has no photo it may publish, it says so plainly and shows a map or a neutral placeholder, instead of a wrong or unlicensed image.

**How it works.**
- **Outdoor rows.** The pipeline ships `{"k": "no_photo_map_card"}`.
  - Lakes and mountains show "No photograph we can publish yet, so here is the map" (`photo.mapCard`).
  - Beaches show "No photograph yet" (`beach.mapCard`).
- **Places.** `HeroImage` with no URL shows `hero-blank`: two initials and the country flag. Place cards use `PlaceCardNoPhoto`, a plain sunken ground. Route cards get a route icon.
- **Trails** (`lib/trailPhoto.js` `pickTrailPhoto`, G8 T1127). The picture is chosen in this order:
  1. the walk's own photograph;
  2. a licensed lake, summit or coast photograph within `FEATURE_KM = 5` of the walk's centre, when the walk's highlights (`f.hl`: lake, summit, coast) name that kind of feature;
  3. the nearest place's hero within `TOWN_KM = 25`, captioned with the town (`detail.photoNear`);
  4. any licensed beach, lake or mountain photograph within `NEAR_KM = 10`, captioned with its name;
  5. the drawn route glyph. Never a photograph from further away.
  The licensed pool is built per country from the beach, lake and mountain wires (`lib/trailPhotoPool.js`, only images with a licence and not on the veto list). `scripts/verify_trail_photos.mjs` prints the placeholder count per screen from the shipped data.
- Not found in code: a static map tile image used in place of a photo.

**Data behind it.** The image lists in each wire. An empty list triggers the fallback.

**Where it lives.** `continent-app/src/components/HeroImage.jsx`, `continent-app/src/browse/PlaceCard.jsx`, `continent-app/src/browse/PhotoGallery.jsx`, `continent-app/src/browse/TrailPage.jsx`, `continent-app/src/browse/OutdoorParts.jsx`.

**Limits.** Trails rely on this fallback most. On the 2026-11-06 wire 14,065 of 17,958 walks have no photo of their own; 2,886 of them still show the route glyph (T1127). 27 gem destinations have no hero and show `hero-blank`.

---

## Ask Viantra, accounts and platform

This section covers the parts of Viantra that sit around the travel content: the Ask Viantra chat, accounts and saved trips, planning with friends, the paid Pass, languages, the back office, and the machinery that moves pipeline data to the live site. Every number below was read from code, config or migrations on 2026-11-04; where the code does not say something, the text says so.

### Ask Viantra

**What it does.** A chat box where a traveller types a question in plain words, such as "warm beach in October under 80 euros a day" or "Porto or Lisbon?", in any of the six app languages. Viantra answers first with a facts answer built by code (a short list of places, prices, months), then may add a few written sentences that cite numbered notes. Chats are kept on the device and, when signed in, in the account. Ask Viantra is free: no paywall gate was found on it.

**How it works.**
1. **Intent (no model, no network).** `src/lib/ask/intent.js` `parseIntent` reads the question against the guided search's closed vocabulary and returns one Intent. Types: `find`, `budget`, `when`, `about`, `compare`, `near`, `plan`. It also pulls out party (adults, children, couple, solo, family), days or nights, total or per-day money (`BUDGET_STEPS` = 40, 60, 80, 100, 130 euros), travel mode, origin, month or season, no-car, quiet and warm. Words it cannot place go into `unknown`. Languages: `LANGS` = en, nl, de, fr, es, it. A follow-up ("and in May?") is bound to the previous turn by `followup.js`. A place outside Europe ("Dubai") is caught by `outside.js` so the answer says Viantra does not cover it.
2. **Retrieval, hybrid (`src/lib/ask/retrieve.js`).**
   - Query (T1141, ROADMAP E2): `src/lib/ask/query.js` `bm25Query` turns the question into English search words, since the passages are English. It drops the stop words of all six languages, month and season names and trip words ("plan", "days", "under"), adds the English words of every other-language vibe word the guided vocabulary knows (`VIBE_WORDS_I18N`: "dorp" adds village, "lago" adds lake), keeps the typed word too ("bergen" is a city as well as Dutch for mountains), and adds the English words of the vibe read, the area (`AREA_WORDS` for ids that are not English) and the country's English name. No model, no network.
   - Sparse in the browser: BM25 with MiniSearch over `public/search/ask/bm25.json` (names, tags, text; boosts `ASK_BM25_BOOST` name 3, tags 2, text 1; the country code stored). Prefix match for terms over 3 letters, fuzzy 0.2 for terms over 5 letters, hits outside the country the question names dropped, top 60 destinations.
   - Sparse on the server (T1141): `/api/ask` also takes `b`, the BM25 words, and searches the sources in `SPARSE_SOURCES` (`functions/_lib/askSparse.js`: beach, lake, peak; `SPARSE_PER_SOURCE` hits each) with the same filters as the dense half, from `bm25-<src>.json` listed in `manifest.bm25.server`. The answer carries them as `sparse`, in the dense row shape; they join the fusion and the passages. A deploy without those files answers no sparse hits. Trails and sights stay dense only: they add a little recall on E1 but 55 MB of isolate memory.
   - Dense: `GET /api/ask` (`functions/api/ask.js`). The question (at most 200 characters) is embedded with `minishlab/potion-multilingual-128M`, a static model2vec model distilled from BAAI/bge-m3, 256 dims, pruned to the corpus vocabulary. Scoring is two stage: sign bits first, then int8 (`functions/_lib/askScore.js`). It can filter by country (`cc`, up to 12) or place (`d`, up to 12) before scoring. Hits per source (`PER_SOURCE`): dest 50, highlight 24, sight 16, trail 12, beach 10, lake 10, journey 8, peak 8, country 4. Up to 5 unknown words are matched to a lexicon of facets, accepted only at cosine `LEX_MIN` = 0.62 or higher. Responses are edge cached for 1 hour (`HOLD` = 3600). The client gives up after `DENSE_TIMEOUT_MS` = 1200 ms.
   - Sources searched depend on intent type (`SOURCES` in retrieve.js), for example `plan` uses dest, highlight and trail.
   - Fusion of the retrieved lists: reciprocal rank fusion with `RRF_K` = 60. Either half may be missing; the answer then stands on the other half or on the rules alone.
3. **Ranking (`src/lib/ask/rank.js`).** Uses the same filter and price code as Explore (guidedSearch, budgetSearch, tripTotal) so an answer cannot disagree with the list it opens. Weights `W`: vibe 0.25, month 0.1, rating 0.15, fit 0.15 (relevance 0.1 only in the old `score` mode). A find, near or plan answer fuses the rules order with the retrieved order by reciprocal rank (`REL`, T1141): 1/(k + rules rank) + w/(k + retrieved rank), k = 10, w = 0.5, the retrieved rank counted among the places that pass the question's filters (`localRanks`), so a place 40th in Europe can lead an answer about Italy. Chosen on E1; every k from 5 to 20 and w from 0.3 to 0.7 beat the rules alone. An answer leads with `PICKS` = 6 places. "Warm" means at least `WARM_C` = 20 C. When nothing fits, facets are relaxed in a fixed order (`RELAX`: quiet, budget, warm, month, nb, nocar, vibe) and the answer says which were relaxed.
4. **Facts answer (`compose.js`).** Code writes the first answer. The model only rewords facts; it never adds numbers.
5. **Context pack (`context.js`).** Numbered notes: one fact row per pick written by code, then retrieved passages. Limits: `MAX_NOTES` = 14, `MAX_NOTE_CHARS` = 300, `MAX_QUESTION_CHARS` = 200, `MAX_ANSWER_TOKENS` = 380, `PROMPT_VERSION` = 4. Comparison verdicts get their own code-written notes (`comparisonNotes`).
6. **Written answer, two back ends (`generate.js`), tried in order:**
   - On device, if the traveller switched it on and the model is loaded (see below).
   - Server: `POST /api/ask/answer` (`functions/api/ask/answer.js`) on Cloudflare Workers AI. Models in order: `@cf/qwen/qwen3-30b-a3b-fp8`, then fallback `@cf/meta/llama-3.2-3b-instruct`. Temperature 0.2, streamed as server sent events. The client waits at most `FIRST_TOKEN_MS` = 12000 ms for the first piece.
7. **Caps and cache on the server.**
   - Daily Neurons cap: `CAP` = 9000 of the free 10,000 a day (resets 00:00 UTC), counted in KV binding `ASK` under `n:<date>`. The worst case is booked before the call and settled to the real cost after. Past the cap the answer is `429 cap` and the facts answer stays.
   - Without the `ASK` KV binding the Function refuses to call the model (`503 nocap`), so a paid account cannot be billed by a missing counter. Without the `AI` binding: `503 off`.
   - Body at most 8192 bytes. Rate: `RATE` = 8 answers a minute per IP, per isolate (best effort).
   - Cache: the same pack is answered once and kept in KV for 7 days (`CACHE_TTL`).
8. **Verification (`verify.js`).** Every sentence is checked before it shows: it must cite at least one existing note; every figure must appear in a note or the question; every catalogue place named must be in the notes; comparisons and verdicts ("cheaper", "best") must cite a code-written comparison note; an estimate keeps its "~"; dashes are stripped and `<think>` blocks removed. A failing sentence is dropped.
8b. **Answer and cards agree (`agree.js`, T1101, ROADMAP E6).** `writeAnswer` gets the cards on screen (the first `SHOWN_PLACES` = 3 picks) and drops a sentence that names a catalogue place without a visible card, puts a figure beside a place that no cited note about that place (or about no one place) carries, or names a month that no cited note or the question names. Where the answer ranks places (types find, budget, when, plan, near; `RANKED`) the text must name them in the cards' order, or the written answer is withdrawn; a comparison keeps the order the traveller asked. Dropped sentences count toward the `WITHDRAW` rule. Test: `tests/askAgree.test.mjs` (20 questions with recorded model answers).
9. **Withdrawal rule.** If more than `WITHDRAW` = 0.3 (30 percent) of sentences fail, or none pass, the whole written answer is withdrawn and only the facts answer stays.
10. **On-device option (`onDevice.js`).** Opt in only, stored at `carta.ask.onDevice.v1`. Needs WebGPU with shader-f16 and 4 GB memory when known. Default model Qwen 2.5 1.5B (`Qwen2.5-1.5B-Instruct-q4f16_1-MLC`, about 845 MB); alternative Gemma 2 2B (about 1429 MB). Runs WebLLM 0.2.85 in a Web Worker, loaded only after a click. Files come from Viantra's data host (`DEFAULT_MODEL_BASE`). Private, no quota, works offline once cached.
11. **Chats.** `sessions.js` keeps chats in `carta.ask.chats.v1`: at most `MAX_CHATS` = 30 chats and `MAX_TURNS` = 40 turns each, title up to 60 characters. Reopening a chat redraws facts from the catalogue without asking the model again. Signed in, chats sync to the `ask_chats` table (`src/auth/askChatCloud.js`), and the first sign-in merges the device's chats.
12. **Eval gate (T1136, ROADMAP E1).** No change to a model, a retriever or a ranking merges without a score to compare.
   - Set: `continent-app/scripts/eval/ask-set.json`, 200 questions in the six languages: the 140 of `tests/fixtures/ask-golden.json`, 30 written from `MULTI` in `pipeline/ask_index_layer.py`, and 30 that must get "Viantra does not know" (places outside Europe, questions with no travel answer). 142 carry `places`: groups of catalogue ids a knowledgeable traveller expects in the top ten (a group is one place; an airport code and a gem for one city are one group). Every in-scope case carries `facts`: the question type, the country of every card (`cc`), the month read, the budget kept, the places named, and `notes` (words the notes the model gets must hold). The held-out set stays out on purpose.
   - Runner: `node scripts/eval/ask-eval.mjs` (in `continent-app/`, about 11 seconds) runs every question through the real code (`parseIntent`, `retrieve.js`, `answerFacts` with 10 cards, `composeAnswer`, `buildPack`) once per retriever: `rules` (no retrieval), `bm25` (sparse only; the shipped `bm25.json`, else a dest index rebuilt from `app_data.json` and the dossiers the way `src_dest` writes it), `dense` and `hybrid` (only where `public/search/ask/manifest.json` is built; skipped in CI). It writes one score file per run (`--out`, default the temp folder) with the summary and every case. Each retriever's summary also carries `by_lang` (cases, recall@10 and MRR per question language), printed for the last retriever and not gated (T1214, the D6 language parity, register row T1145-c). On 2026-11-07, bm25 recall@10: en 61.5% (61 cases), it 62.8% (15), fr 56.9% (17), de 55.4% (17), es 53.5% (15), nl 49.4% (17).
   - Metrics (`scripts/eval/ask-eval-lib.mjs`), binary relevance, per retriever: recall@5 and @10 (groups found over min(groups, k)), hit@10, MRR (first group in the top 10), nDCG@10, for the cards and for the retriever's own fused list; grounding, the share of fact checks that pass (plus on every answer: each card passes its own unrelaxed filters, no dash, no unfilled slot); abstention, correct when an out-of-scope question gets `outsidePlace` or an empty Intent and an in-scope one does not.
   - Gate: `--check` compares with `scripts/eval/ask-baseline.json` and exits 1 when any gated number (the four list metrics for cards and list, grounding per retriever, `abstain.correct`) falls more than `TOLERANCE` = 0.02 (2 points), when the set's size changed, or never for a retriever this machine could not build. A shipped BM25 index is not compared with a rebuilt one. `--bless` writes the baseline; a change that moves a score on purpose re-blesses in the same commit. `--seed-drop` takes the first labelled place of every second labelled question out of the answers, a known regression, and must fail. `--dump g045,g056` prints the notes the model would get, for labelling.
   - CI: `.github/workflows/ask-eval.yml` on every push and pull request that touches Ask (`src/lib/ask/`, `src/browse/ask/`, `functions/api/ask*`, `functions/_lib/ask*`, the price and filter code it reads, the i18n catalogues, `public/app_data.json`, `public/search/`, the eval files). Sparse checkout, no secret, no model: unit checks (`tests/askEval.test.mjs`, also in `npm test`), a self-test that the seeded drop fails, then the gate; the score is the `ask-eval` artifact and the run page summary.
   - Retriever `sparse` (T1141): the browser BM25 plus the server BM25 of `/api/ask`, only where `bm25-<src>.json` are built (skipped in CI); `--ask-dir <dir>` reads an index folder other than `public/search/ask/`.
   - Baseline (blessed 2026-11-06 by T1141, CI configuration): rules recall@10 0.568, MRR 0.828, nDCG@10 0.600, hit@10 0.930; bm25 (rebuilt) recall@5 0.585, recall@10 0.576, MRR 0.838, nDCG@10 0.611, its own list recall@10 0.413 and MRR 0.502; grounding 0.996 (689 checks); abstention 25 of 30 caught, 2 in-scope questions wrongly refused, correct 0.965. Before T1141: bm25 recall@10 0.569, MRR 0.802, nDCG@10 0.596, list recall@10 0.323.
   - The model-judged part stays optional and off in CI: `scripts/ask-eval-live.mjs` (a real written answer through `/api/ask/answer`, checked by `verify.js`). Never the Claude API.

**Data behind it.** Pipeline task `ask_index` (`pipeline/ask_index_layer.py`, tier Manual, about a minute) writes `public/search/ask/`: `manifest.json`, `passages-<src>.json` (text 1 to 3 sentences, at most 300 characters), `vectors-<src>.i8` and `.b1`, and the pruned model under `model/`. Then `continent-app/scripts/build-ask-bm25.mjs` writes `bm25.json` (the browser's) and `bm25-<src>.json` per server source (T1141; a passage id seen twice keeps its first row). Both run on the box; nothing is built at request time. Supabase table `ask_chats` (migration `054_ask_chats.sql`). Freshness: rebuilt by hand after an ingest or dossier build.

**Where it lives.** App: `continent-app/src/browse/ask/` (AskChat.jsx, AskTurn.jsx, AskTripCard.jsx, askChatStore.js), `continent-app/src/lib/ask/`. Backend: `continent-app/functions/api/ask.js`, `continent-app/functions/api/ask/answer.js`, `continent-app/functions/_lib/askEmbed.js`, `askScore.js`, `askTerms.js`. Pipeline: `pipeline/ask_index_layer.py`. Docs: `docs/SCHEMA.md` ("Ask Viantra search wires").

**Limits.**
- The index (about 50 MB) is not in git and must be rebuilt in the main checkout before a build (T551-a).
- Dense retrieval alone is modest (recall@10 0.44), which is why relevance weighs only 0.1 (T554-a).
- `/api/ask/answer` accepts notes as text, so within the daily cap anyone could use it as a free model (T556-b).
- 4,331 trails have no destination within 25 km, so a place filter drops them (T551-f).
- Five held-out questions still miss, for example "two week" read as 7 days (T550-a).
- The CSP gained `'wasm-unsafe-eval'` for WebLLM and awaits owner review (T557-b).
- Reranker (E-R2, T1141): no-go for now. The only Workers AI reranker, `@cf/baai/bge-reranker-base`, was trained on English and Chinese, and the weak E1 questions turn on catalogue facts (warmth, crowds, a lake nearby) that a text reranker cannot see. The live comparison is an owner step (T1141-a).
- The eval gate scores dense and hybrid only where the index is built, so CI gates rules and BM25 only; the dense baseline needs a run in the main checkout (T1136-a).
- The eval found: "wandern in den alpen im juli" and "Wandern in den Bergen der Dolomiten" are refused as outside Europe (`outside.js` reads "den" as a place, T1136-b); "a week in New York" is answered as York in England, and "diving in the Maldives" and "the capital of australia" get Europe answers instead of "Viantra does not know" (T1136-c); the notes for "do I need a car in interlaken" and "when is the cheapest time for dubrovnik" never carry the car or the cheapest months (T1136-d).

### Sign-in and account

**What it does.** A traveller can create an account with email and password or continue with Google. The account keeps trips, preferences, Ask chats and day plans across devices. The Account panel also holds the plan (Pass), travel preferences, AI allowance, FAQ, feedback, email preferences, data export and account deletion. Account opens on the traveller (K1, the approved reel comp of 2026-11-28): the next trip's photo as a cover, the face, the name large with the terracotta stroke and since when they joined; Trips, Countries and Friends as tiles that show their proof (the visited countries on a small Europe map with their codes, the newest trips' photos filling the tile, the friends' faces on a warm ground); Your travel as a ticket (the home airport code, the travellers as figures, Stay, How you eat and drink, and the price view); every other group as a paper card. Your travel's day figure is the hero on its photo, Your data's counts are picture tiles, Your data's counts are an archive shelf, each drawn as what it counts (a fanned stack of trip cards, saved places with their bookmark, a contact sheet of the traveller's own photos or empty frames, a day timeline, the friends' faces, the newest Ask Viantra exchange), and the Plan view shows the pass as one flat dark card above one clean list of plans. Opened from inside the app it arrives once a session in stages; reduced motion shows it at once.

**How it works.**
- Auth is Supabase (`AuthContext.jsx`): `signUp`, `signInWithPassword`, `signInWithOAuth({ provider: 'google' })`, `resetPasswordForEmail`. When Supabase env vars are missing, auth is inert and the app runs signed out.
- One way in (G12, explore polish, 2026-11-18): every sign-in door (the header's Sign in pill, Together, Account, My trips and the paywall) calls one `requestAuth(mode)` in `App.jsx`. It always sets the mode (`'signin'` unless a door asks for another), so a dialog last left on "Create account" never reopens there. On a build without the `VITE_SUPABASE_*` variables the dialog cannot render (`AppOverlays.jsx` guards `AuthModal` with `authConfigured`), which is how "Sign in on Together does nothing" reproduced; now the press shows "Sign-in is off on this version. Try the live site." (`auth.off`) in the bottom slot as `role="status"` for 10 seconds. Tests: `continent-app/tests/requestAuth.test.mjs`; DOM check `continent-app/scripts/verify_together_signin.mjs` (also with `AUTH_OFF=1`). Not verified on the production deploy, whose build variables were not readable.
- Header pills: signed out, the header shows the Together pill and one split pill (`.acct-split`, Explore rails 2026-11-18): the person face on the left is the account icon ("Account & preferences", `header.accountTitle`), which still opens Account, so a guest keeps the way to language and "How Viantra works"; "Sign in" (`auth.signIn`) on the right opens the dialog. Two 44 px controls with their own focus rings inside one outline. Signed in, the avatar alone: the initial on beige with a thin umber ring. The Vrienden pill (G16, was Together) is the people glyph plus the word "Vrienden" (`tg.title`), the word only from 1100 px (icon and badge below), with "Vrienden" (`tg.doorAria`) as its name and tooltip. Both are 44 px tall; measured with no overflow or overlap at 320, 360, 390, 400, 768, 900 and 1440 px in all six languages (`continent-app/tests/headerPills.test.mjs`).
- Passwords need at least `MIN_PASSWORD_LENGTH` = 8 characters and may not contain a context word: "carta", a part of the traveller's name or of the e-mail's local part (four characters or more, accents and case ignored; `contextWords` in `lib/passwordStrength.js`). There are no composition rules (no capital, digit or symbol demanded; owner decision T1164-f, 2026-11-12, ASVS V6.2.5). Sign-up, the reset screen and the change-password form all check it. A Google-only account is never asked for a current password (`hasPasswordIdentity`).
- Changing sensitive details re-checks the current password with `signInWithPassword`.
- Vibrate on tap (house style, G5): a switch in Settings, shown only where the device can vibrate. A committed touch (a pick, a save, a step) plays a short tick, confirm or warn through `src/lib/haptics.js`, never on pointerdown, navigation or a timer. With no choice made it is on, except off when the system asks for reduced motion; an explicit on or off wins both ways (`carta.haptics.v1`). `touchFeedback.js` no longer vibrates.
- Preferences (filters, lifestyle, favourites, visited countries, saved lists, taste) sync through `hooks/useAccountSync.js`: pulled once after login, pushed back debounced, stored in `user_settings.settings`.
- Accounts that keep your work (T1104, ROADMAP I5): kept trips (`carta.keptTrips.v1`), bookmarked Viantra trips (`carta.savedJourneys.v1`), trips in progress (`carta.trips.v1`) and the device trip (`carta.deviceTrip.v1`) sync through `auth/accountSync.js` to table `account_things` (migration 065), one row per thing with `deleted_at` as a tombstone. `AuthContext` loads the module only once someone is signed in and calls `bindAccountSync`: one sync at sign-in, then again 2 seconds (`DEBOUNCE_MS`) after a local change and when the tab comes back into view. The merge rule, per thing: on this device only and never synced, moved to the account; in the account only, brought here; on both and different, the newer change wins (the thing's own time, `keptAt`, `updatedAt` or `savedAt`; a change without its own time counts as now); removed here since the last sync, a tombstone, unless the account copy changed later; a tombstone over a copy this device changed later loses. A signed-out device's work is added to the account, never replaced. The trip open in the planner is never overwritten (the newer copy arrives once another trip is open), and the one device trip slot keeps its own trip (an empty slot takes the account's newest). The state `carta.accountSync.v1` remembers which account the device last synced with: signing in as another account removes the previous account's things from the device (the open trip's planner keys too) and does not copy them into the new one, while work made signed out since moves to the new one. Without the table (PGRST205, 42P01) or after 3 failures in a row (`MAX_FAILURES`) the sync turns off for the visit and the things stay on the device. Each sync dispatches `carta:account-sync` with `{ moved, movedByKind, pulled, pushed, removed, dropped }`. Data export adds the rows as `accountThings` (tombstones left out).
- Data export calls the `export_user_data` RPC and downloads one indented JSON file; deletion calls `delete_user`, which cascades through what the account owns. Privacy and GDPR (T1118, ROADMAP C9, migration 069): the export is schema 4, schema 3's keys (048, 051, kept as the uncallable `export_user_data_v3`) plus `settings`, `savedTrips`, `askChats`, `accountThings`, `emailPrefs`, `emailLog`, `uploads`, `groupTrips`, `sharedLists`, `friendVisibility`, `joinRequests`, `coplanLinks` and `waitlist` (the sign-up with the account's own address); other travellers' ids (`ids` in 069, `split_among` included) are stripped. On schema 4 the app no longer reads `ask_chats` and `account_things` itself. A `before delete` trigger on `auth.users` (`privacy_erase_account`, covers `admin_delete_user` too) deletes the waitlist row with the account's address and the traveller's feedback, clears contact address and name on reports they filed, and removes email and handle from audit rows about them; the audit row's opaque account id stays. `privacy_retention_sweep()` (service role, pg_cron `carta_privacy_retention` daily 03:23 UTC) deletes `ai_plan_cache` after 7 days, `coplan_link_attempts` 7, `parse_failures` 30, `edge_errors` 90, `ai_model_events` 180 (plan and ground rows; call rows are pruned after 30 days by 071's `ai_events_prune`), `ai_cache_events`, `ai_cap_events` and `email_log` 400, `feedback` 2 years, `admin_audit_log` 3 years, `guide_views` before yesterday, and runs 022's paywall prune (180 days), 066's waitlist purge (unconfirmed after 30 days) and 051's moderation purge. Every table's line is in `docs/legal/ARTICLE30.md` section 2a. The Account panel's data group has a "What we keep, and for how long" row that opens the plain version (`account.keep*` keys). Proved by `scripts/admin/test_privacy_gdpr.mjs` (catalogue against section 2a, export, delete with a control, sweep, down file).
- Sign out asks first whether this device's copy of the traveller's things goes too (T1054, audit P-09): "Sign out and remove", "Sign out, keep them here" or Cancel. Remove clears every key the cookies page lists under "your things" (trips, drafts, day plans, bookings, lists, crew, Ask chats) from local and session storage, deletes the `carta-files` database and reloads; settings and one-off notes stay. The list is `DEVICE_THING_KEYS` in `lib/deviceData.js`, tied to the cookies page by `tests/deviceData.test.mjs`. It asks rather than always clearing because device trips (`carta.trips.v1`) are not all in the account.
- Deleting the account (`deleteAccount` in `auth/AuthContext.jsx`) signs out and then clears the same device keys with `clearDeviceThings()`, without asking: a deleted account leaves no copy of its trips and plans on the device (owner T1054-b, 2026-11-12; `tests/deviceData.test.mjs`).
- Opt-in emails (trip reminders, price drops on saved places) are off by default and stored in `email_prefs`; the `notify` Edge Function sends them through Resend.

**Data behind it.** Supabase `auth.users`, `saved_trips` and `user_settings` (`supabase/schema.sql`), `trip_plans`, `trip_plan_stops`, `day_plans` (migrations 002 to 004), `profiles` (010), `user_achievements` (013), export RPC (024, widened in 048), `email_prefs` (060), `account_things` (065: kinds `kept`, `journey`, `trip`, `device_trip`; owner-only RLS, no anon grant; at most 1000 rows per account and 256 KB per body).

**Where it lives.** `continent-app/src/App.jsx` (`requestAuth`), `continent-app/src/components/AppHeader.jsx` (header pills), `continent-app/src/auth/AuthContext.jsx`, `AuthModal.jsx`, `AuthGate.jsx`, `GoogleButton.jsx`, `ResetPasswordScreen.jsx`, `AccountPanel.jsx`, `continent-app/src/auth/account/`, `continent-app/src/hooks/useAccountSync.js`, `continent-app/src/auth/accountSync.js`, `continent-app/src/auth/accountThingsCloud.js`, `continent-app/src/lib/passwordStrength.js`, `supabase/functions/notify/`. Tests: `continent-app/tests/accountSync.test.mjs` (two devices, one stubbed account); the 065 fixture and section in `scripts/admin/test_rls_policies.mjs`.

**Limits.**
- Google sign-in needs the provider enabled in the Supabase dashboard (code comment in AuthContext.jsx).
- `notify` is deployed (2026-11-12) but sends nothing (`not_configured`) until `RESEND_API_KEY`, `NOTIFY_FROM` and `NOTIFY_SECRET` are set, and 060's cron job `carta_notify_reminders` is not scheduled until the Vault secrets `notify_url` and `notify_secret` exist and 060 is run again (`docs/owner/supabase-migrations.md`, steps 2 and 3).
- Register row T077-b lists several migrations (021, 022, 024 to 027, 029 to 043) as recorded unapplied, so the live project may not match every migration.
- Account sync needs migration 065 pasted (T1104-a); until then it turns itself off at the first read. A trips list or Plan home already on screen shows pulled trips at its next render: `tripsStore` has no outside change signal, and the open planner is not told when another account's open trip is removed (T1104-c). There is no traveller-facing "3 trips moved" notice yet, only the event (T1104-d).

### My trips (saving and storage)

**What it does.** My trips lists every trip a traveller has started or kept: trips planned in Plan, trips kept from the trip finder, saved places and lists, shared lists and past trips. Without an account, trips stay in the browser. With an account, saved trips live in the database and open on any device.

**How it works.**
- Trips in progress on this device: `planner/tripsStore.js`, key `carta.trips.v1`, record `{ v: 1, activeId, trips: [...] }`. Each entry snapshots the planner keys (`carta.plannerDraft.v1`, `carta.tripDraft.v1`, day plan sidecars). Guests included.
- "Save trip" without an account: one trip in `carta.deviceTrip.v1` (`planner/deviceTripStore.js`). A second device trip opens the `save` paywall gate. A private window or full store says the trip was not kept.
- "Save trip" with an account (`planner/TripPlannerTab.jsx` `handleSave`): a free traveller keeps one account trip; a second new trip opens the `save` gate. Saving over an existing trip is never gated.
- Account trips: `auth/tripPlanStorage.js` reads `trip_plans` without a user filter; row level security decides what is visible, including co-planned trips (flagged `coplan`).
- Trips kept from the trip finder: `lib/recommend/keptStore.js`, key `carta.keptTrips.v1`. Signed in, kept trips, bookmarked Viantra trips, trips in progress and the device trip follow the account (`auth/accountSync.js`, table `account_things`, see Sign-in and account).
- Day plans sync between device and account (`auth/dayPlanCloud.js`, table `day_plans`).

**Data behind it.** `trip_plans`, `trip_plan_stops`, `day_plans` (migrations 002 to 004, 008), `saved_trips` and `user_settings` (`supabase/schema.sql`), `shared_lists`, `shared_list_members`, `shared_list_items`, `shared_list_votes` (059). Device keys listed above.

**Where it lives.** `continent-app/src/auth/mytrips/` (MyTripsTabs.jsx, TripCards.jsx, KeptTrips.jsx, SavedTab.jsx, SharedList.jsx, YourEurope.jsx, YearRecap.jsx), `continent-app/src/auth/SavedTripsPanel.jsx`, `continent-app/src/auth/tripStorage.js`, `continent-app/src/auth/tripPlanStorage.js`, `continent-app/src/planner/tripsStore.js`, `continent-app/src/planner/deviceTripStore.js`.

**Limits.** Signed out, trips kept from the trip finder stay on the device only; signed in they sync once migration 065 is live (T1104). The paywall's device gates can be bypassed with devtools by design (usePaywall.jsx comment). Not found in code: any server-side cap on the number of account trips.

### My trips atlas (G12, 2026-11-21)

**What it does.** My trips is one atlas over three tabs (Trips, Saved, Your Europe). A map leads each tab: on a phone it sits above the tab and fades into the ground, from 1100 px it stands sticky beside the content. From 1100 px the content column grows with the window (540 to 620 px) and starts on the map's top line; Today stacks the day above one aligned list (Uitgaven, the quick rows, the memory page: an icon square, the name, its value on the right, a chevron); Saved covers sit four to a row and a row's flag stays on the name's first line; an empty Your Europe shows the bare shapes of its three charts under the two ways in (no figures). The phone keeps its tiles. Trips draws the routes of the planned trips (the next one picked, the others dimmed when a row is lifted); Your Europe colours the countries by nights and shows "n of total" and the share of Europe's land, with tap-to-mark when nothing is recorded; Saved shows the live trip map with the saved places, clustered with count bubbles above 20 pins, and a pin tap filters the list to its country. Since K1 (reel level, 2026-11-29) the map is the stage under a visible "My trips" and a glass tab bar: Trips leads with the next trip as a photo hero card (photo pins and a terracotta route on the map, the route on a scale of nights, Ready for the trip, one figures strip), Saved with 4:3 photo cards, Your Europe with a countries card, year pills, past trips as years of photo slivers (the newest open, the rest thin with the name written up), the charts, round paper medals and the year card tilted; opened from its tab, once a session, the page plays one staged arrival (`auth/mytrips/arrival.js`), never on a deep link or under reduced motion.

**The price control and the unit.** One control (`PriceControl`, `lib/price/priceView.js`) picks the unit every figure on the tab is shown in: a day or the whole trip, for 1 or N people, with a nights stepper for the whole trip. The next trip's umber mark plate opens it. Saved rows show one figure in that unit, no formation wagons; "X lower since D" shows only when the saved price stood on the same month and stay style (`meta.basis`). The cheapest month, when it differs from the When month, is in the row's menu.

**Example mode.** An empty tab has one action and "See an example". The example fills the tab under one Example pill: Trips shows the Julian Alps ready-made trip and one Lisbon to Porto trip, Saved the top ten catalogue places by rating with today's figures, Your Europe a sample record. Examples are priced by the engine, never saved, never counted in the tab counts and never shared.

**Follow and the watch store.** A Follow chip on a place's day, stay or fare figure keeps the price in `lib/watchStore.js` (`carta.watch.v1`): every new figure is a point. Saved shows the Followed rail; a card opens the sheet with Now, Since you follow, Lowest seen, the measured chart, the 10% mail switch (price alerts) and Stop following. Signed in it syncs as kind `watch` in `account_things` once migration 076 is live (owner step 4 in `docs/owner/supabase-migrations.md`); until then followed prices stay on the device.

**Your Europe.** Year bars (tap to filter), months, the cost chart with only the logged spend per person (per day or per trip) and its average, no estimate tick, because `memory.spend` holds every category and an estimate is not like for like; extremes, badges, the past trips with a grade per trip (by year, or by grade with the Per jaar | Op cijfer switch; this one list is also the travel log), and after a trip the "How was {trip}?" prompt that writes `memory.rating`. The year card studio (`YearStudio.jsx`, `yearCardModel.js`) makes a Story, Post or Square card in four token styles with a trip photo or an upload and eight items, downloaded or shared at 1080 wide. Your taste moved to the Style Studio overview (`browse/styles/StudioTaste.jsx`).

**Saved map and the statement (owner fixes round 4).** Saved draws the Your Europe plate, not a street map (`atlas/SavedPlate.jsx` on `AtlasPlate`'s `zoom` and `overlay`): the countries been to on the umber year ramp, the next one hatched, each saved place a pin, a count pill per country with two or more saves; a tap on a pill or a country filters the list. Zoom with +/-, the wheel, a double click or tap, or a pinch, up to 8x; a drag pans once zoomed. The zoom redraws the viewBox, so hairlines and labels keep their size; from zoom 2 a place with a photo shows as a 40 px photo pin (54 px from 3.4), with its name from 2.6. The list stays the keyboard path. TripMap lost the Saved-only cluster and Viantra basemap options. The DSA statement of reasons under a trip (`ModerationNotice.jsx`) is one line on the ground (mark, title, date, chevron) that opens its ledger of hairline rows in place, every field and the contest form kept; the `?savedmock=statement` variant shows it. Past trip rows are a strict grid (photo, text, grade or Geef een cijfer, menu), so the estimate chip wraps inside the text column.

**The atlas pass (wow, owner approved 2026-11-22, run `.work/2026-11-22-mytrips-wow/`).** One object tells a trip on every screen it touches: the journey line (`atlas/JourneyLine.jsx`, geometry in `atlas/journeyLine.js`), one umber pill per stop as long as its nights on a 2 px ink line, a bead per day. Over 21 days the beads shrink, over 40 only the pills show with today as a tick. Each tab has one authored moment, played after a tab change and never at first paint (`tabDraw` in `SavedTripsPanel.jsx`); reduced motion shows the end state. Motion: the draw on `--dur-reveal` (640 ms), the Europe fill on the new `--dur-fill-step` (240 ms).
- **Today.** The place is a signpost plate (the plate face at `--text-signpost`, umber 600, a pointed end, the flag on a paper disc); on a phone it floats over the map band's fade. Under it the journey line (days gone filled, today the one saffron bead with a 2 px umber 800 ring, days to come outlined; tomorrow's next stop set heavier when the trip moves) and "Dag 4 van 6". The facts: the weather and "Nog n nachten" in today's stop, or "Laatste nacht"; "Je slaapt in X" stays as the bed's title and for a screen reader. Nothing planned reads "Vandaag ligt nog open" with a dotted path from the bed into Plan vandaag and Open reis; a planned day is a drawn route (done filled, next ringed, later outlined) with its checks. The Uitgaven door is a quiet row with a line icon (no grey square); its chevron nudges 4 px on hover and press. From 1100 px the rows stand in two ruled columns with 20 px umber line icons, the memory page across both; the phone keeps its tiles. The trip map fits every stop, draws the legs travelled thick (umber 600) and the legs to come thin and dashed (umber 500), and marks today's stop with the umber "here" mark; no stop takes saffron while a trip runs. The moment: the route draws while the done beads wipe in and today's bead lands.
- **Reizen.** The next-trip card carries the journey line under its photo, every day to come outlined, each stop named; the countdown stays the loudest figure. "Hoe was {trip}?" is a map scale bar on the ground (no panel): ten segments (two bars of five on a phone), alternating paper and the bare ground (no umber 50 since decision 0016) with umber 300 ticks, hover or focus fills up to n in umber 600, a tap commits with the tick; the country's silhouette beside the question comes from the plate's own geometry (`europe_map.json`, no second load). No ribbons on rows.
- **Bewaard.** The Saved plate hatches (45 degrees, umber 300 on umber 50) every country that holds a place in the shown list: hatched is want, filled is been. A been country keeps its been fill with the hatch laid over it (`atlas/wish.js`); the next trip's country keeps its own hatch. A chip counts "{p} plekken in {c} landen" from the list. Pointing at or focusing a row raises its pin as a small umber plate with the photo, the name and the price in the chosen unit, or "Nog geen prijs". Rows are compacter (a 72 x 64 photo on a phone, 96 x 72 from 1100). A list's cover stays the 2 x 2 mosaic at rest and fans its first three photos on hover or focus. From 1100 px Kiezen ends the tools row (a phone keeps it in the list head). A list switch the traveller makes sweeps the hatch in, west to east (`--dur-3`); reduced motion shows it at once.
- **Jouw Europa.** On the tab change the plate fills year by year, oldest first, one `--dur-fill-step` a year and never past 1200 ms in all, once a session (`sessionStorage` `mt-eu-filled`); the chip shows its final figure at once (no count-up). The desktop layout is described under Flow below.
- **Uitgaven.** Under the page's bar the spend line: the trip's journey line with each day's bead sized by your own share that day (`mineOnDay`, square root, 6 to 22 px against the trip's largest day so far); a day without spend is an open ring, days to come are open and never counted; today keeps an umber 800 ring, because the page's saffron is the plan bar. Each bead's label is its `formatMoney()` figure (days to come: "Dag n"); the line's accessible name says "Uitgaven per dag" and every day's figure. After a save today's bead settles to its new size (`--dur-settle`). The door on Today stays one quiet row.

- **Flow (owner review 2026-11-22).** From 1100 px every tab has a hero beside the map and a rest under both, at full width (CSS `:has(.atlas-hero)` in `72-atlas.css`, the wrappers' parents set to `display: contents` so the parts land in `.atlas-body`'s grid). Reizen: Today or the next trip beside the map, which stretches to the hero's height (420 to 680 px); then the grade and the friends line side by side, Komend and In planning side by side. Jouw Europa: Nachten per jaar, Wanneer je reist and the compass beside the map; then Eerdere reizen on the left (7/12) and the cost chart, milestones and year card on the right (5/12, from 1024 px). The separate travel log is gone: the past list sorts by year or by grade. Bewaard: Gevolgd on the left and Je lijsten on the right above, then the rows beside the sticky map. The Example pill takes the first row and stays in view. Below 1100 px the trips and saved wrappers fold away, so phone and tablet keep their column; on a phone the past list's switch and Add take their own line.
- **Phone lengths (judge round 1).** No tab is longer at 390 than before the pass: the stamps are 64 px in one row that scrolls sideways, Open reis stays on the invite row as a quiet button, the plate sits 64 px into the band fade and the next trip's photo is 16:7.

**Ink and photo (decision 0016, run `.work/2026-11-22-mytrips-levelup/`).** My trips speaks in line and ink with large photos; no beige wash and no sunken fill remain in the panel or on the Uitgaven page (kept on purpose: the map's year ramp and wish hatch, the journey line's pills, the year card's own art, the rating's paper cells). The parts are in `auth/mytrips/atlas/Ink.jsx` and `styles/73-mytrips-ink.css` (scoped to `.mt-panel` where a kit class is restyled).
- **Shared parts.** `SectHead` is every section head (title 19/800, the count a plain `--text-3` figure, one action). `Frame2` is every two-way choice (Per dag | Hele reis, Per jaar | Op cijfer, Per dag | Per reis; the Uitgaven tabs look the same and stay tabs): an inset umber 800 outline at radius 6 so each cell keeps 44 px, the chosen cell in the action paint. `MoveInk` is a price move on its own line (lower in umber 700, higher in ink 2). `NoPrice` is the dashed empty cell and "Nog geen prijs" on one line. Chips inside My trips are outlines; the chosen one has a 2.5 px umber 800 edge and the tick, no fill; counts are plain figures after the word, "Alle" has none (`mt.kindAll`), the row wraps. The sub-tabs carry no counts.
- **Bewaard.** The places are 4:3 photo cards, two across under 768 px and three from 768 (beside the map from 1100): the menu a paper disc on the photo, Kiezen a select disc (`aria-pressed`) with a 3 px action ring on the chosen card; the name (two lines) and flag; the Score plate and today's figure with its unit word (`card.unitDay`, `mt.unitWhole`) on one line, a non-place's kind word above it; the move and the note under it. Votes, lists, the note, `onLift` and `itemRefs` stay. Gevolgd tiles lie on the ground with a hairline edge, the chart an ink line with square weekly points (the sheet's chart too), the price at `--text-figure-lg`. List covers are framed mosaics; the chosen one ringed with the tick before its name. The people button and the nights stepper are frame controls; below 1024 px Kaart is an icon frame at the list head. A picked country heads the list with its silhouette, name, count and Toon alles (`mt.showAll`); the country chip is gone. One list head holds the list's name (or Alles bewaard), the count, Kiezen and the list's menu and people button.
- **Reizen.** Komend, In planning and Dagplannen rows have a 4:3 photo (120 x 90, 144 x 108 from 768, 160 x 120 from 1100); on a phone the figure sits under the date line. Concept is an outlined tag. Today's doors are ruled rows on a phone too (two columns from 1100). No hover wash: a name underlines. The grade has no panel; readiness cells are outlined, a done step in the action paint with a paper tick.
- **Jouw Europa.** Past trips are the same photo card (three across in the left 7/12 from 1024): the name, flags and nights, the grade as ten cells with "9/10" (`GradeCells`; the best trip in umber 800) or dashed cells and Geef een cijfer. The ten taps and an opened memory run across the grid under the card (`grid-auto-flow: dense`); the move against Viantra's estimate shows there, not on the card. Year heads sit on an umber 800 rule. Nights per year: solid ramp bars on one baseline, a picked year ringed and none dimmed. Months: twelve slim bars, an empty month a tick, the busiest umber 800. The extremes are a drawn rose with the four places at its points on every width. Cost: a solid bar on a hairline with the average as an ink notch, a tight 36 px ledger. A locked stamp is a dashed ring.
- **Uitgaven.** Food against the plan is ten connected tiles in one umber 800 frame, filled to today's food with a part fill, "€ 17 van € 45" printed (`sp.progressOf`). Keypad keys have a 1.5 px edge; a new row gets an 8 px action square that fades over `--dur-note`; a disabled Go is dashed; pills and chips are outlined.
- **Phone lengths at 390 (nl).** Bewaard lots 5697 (was 4993, +14 %, cap 15 %), Jouw Europa years 4497 (was 4506), Reizen spend 971 (was 938), Reizen one 1263 (was 1261).

**Proof.** `continent-app/scripts/verify_mytrips.mjs` checks every `?savedmock=` variant and tab at 360 to 1920: no overflow, no page errors, axe serious and critical 0, CLS under 0.05 across the tab switches, examples never counted, no animation under reduced motion, and at 1440 (900 and 700 tall) that each tab's hero stands beside the map with the rest under both, and that no trip log or past list sits in the map slot.

### Uitgaven and the Reiskas (G15, 2026-11-21)

Since K1 reel tabs v2 (costs commit 3, 2026-12-02) the same ledger, sheets and kas are also the trip page's Costs tab (see the trip page's tabs); this page still opens from Today until the doors move (costs commit 4).

**Since K1 reel tabs v2 (costs commit 4, 2026-12-02)** the row opens the trip page on its Costs tab, which holds everything below (the page itself is gone; the Costs tab is described with the trip page's tabs); on the trip's own days the trip page's pinned bar (below 1024 px) shows Paid so far (opens Costs), a Plan your days disc and Add a cost (opens Costs with the add sheet). Settle up of a Friends group that has its trip opens that trip's Costs; a group with no trip keeps its Settle up page. "Share these costs" (More, on the Costs tab, signed in, while the costs are on this phone) moves the phone's shared costs into a Friends group's ledger (`lib/costs/move.js`, `planner/trip/costs/ShareCostsSheet.jsx`): pick the group, confirm who is who with a tap per person, then Share. Rows are inserted with a client id per row (077's unique index refuses a second), so a second tap or a resumed move adds nothing; `extras.kas.moved` is written after each batch (`done: false` keeps the phone ledger live until a run finishes); private rows, rows with no payer and payments marked as paid stay on the phone, said with their count. Afterwards the tab reads the group (who pays whom, Pay with link, Mark as paid, add with split, remove by writer or owner); "Take back" deletes the move's rows and clears the marker while nobody else has added or marked a payment. Share by link waits for migration 079 (below). **Share by link (costs commit 6, 2026-12-02; migration 079, applied only by the owner).** While 079 is not applied nothing of it shows: one probe a session (`costs_open` with a zero token, `auth/costLinks.js`) answers PGRST202 and is kept, so "With a link" is never drawn and a guest link reads "This link does not work any more". Once 079 answers, "Share these costs" first asks "With my group" or "With a link" (`ShareCostsSheet.jsx`). With a link (`ShareLinkSheet.jsx`): your name in these costs, then "Make a link" imports the costs (one call, idempotent on the plan, with the first link); the link is shown with Copy and Share (the token sits in the fragment only, kept on this device under the link's id); Lock (reads go on, nobody adds or changes) and Open it again; New link (the old one stops); Another link (at most 3); Remove link or Remove all links; the costs' name. The tab then reads the link ledger as its member and says "Shared by link". The guest page (`costs/guestBoot.js`, `costs/GuestCosts.jsx`): `#costs=<token>` is taken out of the address bar before anything reports the page, held for that tab only, with `no-referrer`; the page is a lazy chunk with no shell, dock or map. It shows the costs' name and dates, "Who are you?" (pick an unclaimed name or type one), then the trip page's own Costs and Balances over the link ledger: add with a split, Say it, Scan, edit and delete your own, mark a payment you are in. One calm line each for opening, the link gone (unknown, revoked and expired read the same), too many tries, locked (read only) and offline. `?costsmock` puts an in-memory stand-in for 079 behind it (`costs/backends/linkMemory.js`) for `verify_costs.mjs`. **Judgement costs 1 fixes (2026-12-02):** the side card and the tab read one ledger, so the card's paid chip follows an add, an edit or a delete at once (shown with or without booked parts); the card's rows are in cents from the tab's own `costLines`, so Stay reads the same in both, and its head says "estimate" ("estimate so far" while a part is Not yet); beside the open Costs tab (from 1024 px) the card drops its rows, Group / Per person switch, budget, open jaw, notes and foot, which the tab holds. The tab's sheets are on stone, not white; on a phone the Undo line moves to the top on Balances so Settle up stays clear; Settle up counts "0 of 1 payment made" with a plural in six languages; Dutch "owes" reads "moet betalen". A payment marked for costs deleted since is no debt: with no shared cost left the balances come from the costs alone and the payment shows under Payments made with its own Undo. 44 px targets at every width in the tab, the receipt included.

**Before (G15 phase 1).** During a trip, Today shows one quiet row, a wallet, "Uitgaven" and a chevron, with no figures (owner, 2026-11-21). It opened the Uitgaven page: back, the trip's photo, "Uitgaven", the trip and its crew names and their faces; the tabs Vandaag and Reiskas; one add bar fixed at the bottom with the mic, "+ Uitgave" and the camera. The page is the whole screen on a phone and a 560 px column over the scrim from 768 px; its sheets rise inside that column. Run: `.work/2026-11-21-spend-capture/` (decision, build spec, the approved prototype).

**Vandaag.** Today and Yesterday, each with your share of the day. A row is the category glyph (the plate with fork and knife for food, the tram, the ticket, three dots), the name and your share on the first line, who paid ("Jo betaalde 58,00", the payer's dark dot aligned to the text) and the sharers' faces on the second. A private spend shows the lock and "alleen jij"; an old row shows its total "samen". The food plan stays as a thin bar under today's total with a tick labelled "plan" at the plan's food and drink a person a day (`figure.foodDayPP`); its accessible name is the old sentence (`mt.foodVsPlan`). A tap opens the spend: who paid, the split per person, the receipt photo, Aanpassen and Verwijder.

**Adding.** "+ Uitgave" opens the add sheet: the amount on a keypad that answers on pointerdown (a keyboard types too), the currency chip (the `lib/currency.js` list; each spend keeps its currency and the euro value at its rate), the four kinds in one row, Betaald door, Voor wie (Iedereen, Per persoon with a field each, "Nog x te verdelen" or "Alles verdeeld" and "Gelijk verdelen", Alleen ik), "+ notitie" and "Zoals vorige". Verder always leads to Klopt dit?: the kind, the name, how it came in (zelf ingevuld, ingesproken, van je bon), the receipt, who paid and the split; Bevestig saves with a haptic tick and an Undo toast. The sheet shell rises once on the house sheet curve and keeps its place while its body changes; it closes on the scrim, Escape or a swipe down. Every save, delete, paid and nudge applies at once with Undo for six seconds.

**Speech.** The mic uses the browser's own speech recognition (hidden where there is none; typing works the same) and the local parser `lib/spend/parse.js`: amounts in digits (thousands grouped or not) or words in the six languages, the amount being the number with cents, else the one next to a currency word, else the first, never a count ("4 personen") (compounds such as vijfentwintig, fünfundzwanzig, quatre-vingt-dix, treinta y cinco, ventotto; euros and cents), the kind, who it was for, who paid and the currency. A teen and its tens spoken as words ("vijftien" or "vijftig") are never guessed (digits are what the recogniser settled on and are not asked): "Welk bedrag hoorde je?" offers both and "Zelf typen". A one-time notice says the browser's speech service may process the audio. No AI and no Viantra server sees the words.

**Receipts.** The camera opens a viewfinder (or "Uit je foto's"). The photo is drawn onto a canvas and saved as a new JPEG (no EXIF) in IndexedDB on this device only (`receiptStore.js`), linked to the spend by `photoId`; it never syncs. Tesseract.js reads it on the phone in a Web Worker (`ocr.js`, loaded only when the camera is used; its worker, core and the English model come from Viantra's own origins), `parseReceipt` finds the lines, the total (the last total line; never a subtotal, VAT, change or the tender: cash, card, pin, BAR, CONTANTI, Multibanco), thousands grouped either way, the place and the date, and the receipt sheet shows them as paper with the total chosen; the add sheet follows, prefilled, then Klopt dit?. The model file on R2 is an owner step (`docs/owner/cloudflare.md`); until it is there the read fails within 30 seconds at most (a failed load, a missing model or a stuck read ends the worker) and the sheet says to type the amount, with the photo kept.

**The Reiskas.** "x van n betalingen gedaan" over a bar, then Rond maken: the fewest transfers (`together/settle.js` `simplify`). A row someone owes you has Por and a tick (Betaald); a row you owe has the tick; Betaal waits for phase 2, because a local kas holds names, not accounts, so it has no payee pay link to open (decision.md, owner change 2026-11-22). Your own pay link goes into every Por message. Once nudged, Por becomes a dark "Gepord" pill for 48 hours. Tussen anderen lists the others' transfers as light rows with their own tick. Iedereen shows each person's face (a tap sets a photo, downscaled and kept on this device), name, a centred 48 px balance bar (getting money to the right in `--green`, paying to the left in `--owe`, at least 4 px) and the amount in the same colour, with the wink tags ("hou je geld maar bij!", "betaalt de volgende!" or "jij betaalt de volgende!"). Alle uitgaven lists the shared spends by day. With nobody named on the trip the tab says so and offers Add people. Por opens a sheet with the amount and face, an editable message with your own pay link when you have one (058's `pay_links`), WhatsApp (`wa.me`), Bericht (`sms:`), Kopieer and Web Share where there is one, and "Herinner mij na 2 dagen" (a local reminder: after 48 hours the Por button turns dark again; there is no server push).

**The money.** `lib/spend/model.js`. Integer euro cents; splits keyed by person id (`me` and the crew ids of `tripCrew.js`), never by position; the odd cent goes to the payer. `mineCents` is your share and the only number the personal ledger reads, so a spend shared with three friends never counts as four times your spending. Alleen ik never enters the kas. Old ledger rows read as an equal split with no payer and stay out of the kas balances. The people are you, the named crew and unnamed seats up to the party size, so a partly named crew still splits over the whole group. Your own face is a head-and-shoulders mark, never a crew member's letter. New rows keep `amount`, `currency`, `cat`, `date`, `paidBy` and `sharers`, so `spendOnDay` and older clients still read them. Transfers marked paid live in `extras.kas.settled`, with `nudged` and `remind` (a new whitelisted extras key).

**The ledger bridge.** Your Europe's cost chart and the year card read `tripSpendPerPerson` (`auth/pastTripMemory.js`): per category the memory's typed figure where there is one, else your logged road share, never a whole-ledger override and never twice.

**Storage.** Phase 1 is a local kas on one phone in the trip's extras, synced to the account as extras always are. Migration 077 (with its down) extends 058 for a shared kas (shares, currency, category, client id, day, a column-level update grant); it is written, not applied (owner step in `docs/owner/supabase-migrations.md`). Join by link is phase 2.

**Checks.** `tests/spendModel.test.mjs`, `tests/spendParse.test.mjs`; `scripts/verify_spend.mjs` (sample `?savedmock=spend`: Portugal with Sam, Jo and Lien) walks every state at 360, 390, 820, 1180 and 1440 for overflow, 44 px targets, clipped labels and axe, and checks the payer dot alignment, no re-mount on sheet open, no layout shift, reduced motion and, with `--ocr`, a real receipt read.

### Installable app and offline

**What it does.** Viantra installs to a phone's home screen and opens offline after one visit: the app shell, My trips and every trip kept on this device. Prices, the AI, live flights and the account wait for the network, and My trips says so with one status line. ROADMAP I7 (PWA part), T1169.

**How it works.**
- Manifest `continent-app/public/manifest.webmanifest`: standalone, start `/`, icons 192, 512 and a maskable 512. Since K1 (decision 0018, 2026-11-26) every icon is the Viantra arch, copied from the signed-off kit in `continent-app/brand/viantra/` (`public/*` to `public/`, `store/*` to `brand/store/`, `social/site-square.png`); the kit, not `scripts/og/icons.mjs` (which still draws the old blaze), is the source, so do not rerun `icons.mjs`. The name is Viantra (`name` "Viantra, Europe Travel", `short_name` "Viantra").
- Worker `continent-app/public/sw.js`, served unbuilt, cache `CACHE_VERSION` (`carta-v8`). Install precaches the shell (`SHELL`) and every file `index.html` names (entry script, modulepreloads, stylesheets, `/boot.json`, the font). Registration (`src/pwa/registerServiceWorker.js`, production only) then posts `carta:warm` with the files the page loaded before the worker took over; the worker adds those and every lazy chunk the entry script names (about 4.6 MB raw, 1.4 MB on the wire, once, in the background). Language bundles stay on demand.
- Never stored: same-origin `/api/`, `/functions/`, `/auth/` (`NEVER`), any request with an `Authorization`, `apikey` or `x-client-info` header, every other host except the data host (so never Supabase), `/activities_full.json` and `/sw.js`.
- Per path rules are unchanged: navigations network first with the shell as fallback, `/dest/` and `/boot.json` stale while revalidate, layer wires network first, hashed `/assets/` cache first.
- Install hint (`src/auth/InstallHint.jsx`): one row in My trips, on a phone browser only, after a trip is kept, never on the first run; dismissed once, it never returns. Offline, the same row shows `pwa.offline.saved` (or `pwa.offline.empty` with no trip kept) on any width.
- Check: `node scripts/verify_pwa.mjs --dist ../.fastbuild` (installability through Chromium's own `Page.getInstallabilityErrors`, Cache Storage contents, offline reload, My trips and the kept trip offline, CSP).
- App feel on a phone (p15-app-feel, 2026-11-17):
  - The bottom nav folds while a list scrolls down (`src/hooks/useCompactNav.js`, `useCompactNav(place)` in `BottomNav.jsx`): after 48 px down in a scroller at least 40 percent of the screen tall, with at least 120 px to scroll, the root gets `nav-compact`; the names fade, the bar shrinks from 64 px to the 48 px tap row and `--bottom-nav-h` follows (`60-v6-shell.css`). 32 px up, the top 8 px of a list, a place change or keyboard focus on the bar bring the names back; changes within 350 ms of the last are ignored so the 16 px resize cannot bounce the bar at the end of a list. The bar never hides and the names stay in the DOM. Phone width only.
  - Touch defaults (`02-base.css`): no rubber band or pull to refresh on the frame (`overscroll-behavior: none` on html and body), no grey tap flash, no text selection or link menu on a long press of a control or the bars, `touch-action: manipulation` on controls (no double-tap zoom). Links in running text keep their menu. All at zero specificity, so a component's own rule wins.
  - iPhone launch screens: `public/splash/*.png`, the mark on `--neutral-50` for every iPhone screen since the SE 2, named by `apple-touch-startup-image` links in `index.html`. Made by `node scripts/make_splash.mjs`, which prints the tags. Android builds its splash from the manifest.
  - Screen changes were already native-like: tabs cross-fade with a rise through `crossTab`, a card's photo grows into its page through `openShared` (View Transitions, `src/lib/sharedElement.js`).
  - Test: `tests/appFeel.test.mjs`.

**Data behind it.** Cache Storage (origin storage about 6.7 MB after the first visit on the fixture) and the device keys of My trips. No server table.

**Where it lives.** `continent-app/public/sw.js`, `continent-app/public/manifest.webmanifest`, `continent-app/src/pwa/registerServiceWorker.js`, `continent-app/src/auth/InstallHint.jsx`, `continent-app/scripts/verify_pwa.mjs`, `continent-app/tests/pwa.test.mjs`, `continent-app/src/hooks/useCompactNav.js`, `continent-app/scripts/make_splash.mjs`, `continent-app/public/splash/`, `continent-app/tests/appFeel.test.mjs`.

**Limits.** Account trips are read from Supabase and do not open offline unless the account sync has mirrored them to the device (T1169-a). Not checked on a real iPhone or Android phone (T246-c, T1169-b). No store listing; the route is I-R3's decision (T1169-c). The precache list is read from the built page and entry script, not from Vite's manifest (T1169-d).

### Opening screen

**Temporarily off (owner, 2026-11-22).** The opening screen never shows: the last rule of `src/styles/06-boot-splash.css` hides it from the first paint, and `SPLASH_OFF` in `src/lib/bootSplash.js` stops it being held, drawn or colouring the browser bar. The app opens straight on the stone ground. Remove the rule and set the flag to false to bring it back. Before that, the static markup in `index.html` and `public/splash/*.png` still draw the old blaze (K1 follow-up): they need the Viantra arch first.

**What it does.** When Viantra opens, the first frame is a deep umber screen: the blaze paints itself, "Viantra" lifts in letter by letter with the tagline, and the real ground around Chamonix rises along the bottom with one real height, "Mont Blanc 4,806 m". While the app waits on the session or the travel data, the house loading mark shows; after 4 s one plain line says it is taking longer than usual. When the app is ready, the whole screen lifts away like a curtain onto the app. Before this, the browser showed a blank page until the script ran, then a small logo screen that cut to the app. ROADMAP G5 (owner choice "deep umber", 2026-11-17).

**How it works.**
1. **First frame, no script.** The markup is static in `continent-app/index.html` (`#boot-splash`, a sibling after `#root`), styled by `src/styles/06-boot-splash.css` in the main stylesheet (no inline style, for the CSP). Every arrival is a CSS animation with a backwards fill, so the base rules are the finished screen. `theme-color` starts at `--umber-800` and carries the app's stone ground in `data-app`.
2. **When the bundle runs.** `src/lib/bootSplash.js` is the first import in `main.jsx`. It draws the relief with `layoutRelief()` from Chamonix's dossier peaks (`gem:chamonix`, `nearby.mountains`, copied into the module) at the zone's real size, and starts the slow timer (`SLOW_MS`, 4 s from first paint).
3. **Who holds it.** `src/components/LoadingScreen.jsx` replaces the two waits in `App.jsx` (session resolving, data loading). Its layout effect calls `holdBootSplash()` and hands over the tagline, the slow line (`shell.slowLoad`, six languages) and the language for the height's number format; unmounting releases it. `BootSplashSettle` in `main.jsx` calls `settleBootSplash()` after the first commit, so a screen that never waits (a shared trip, the entry gate, an error, the styleguide) lifts it at once.
4. **The lift.** With nothing holding it, the splash waits for what is left of the opening (`liftDelay`, at most `INTRO_MS` 1.5 s from first paint), but only on the first open in a browser session (`sessionStorage` `carta.splash.seen.v1`); later opens lift the moment the app is ready, and a tap skips the wait. The lift is a 720 ms curtain (`translateY(-100%)`, bottom corners rounding to `--radius-stage`) while the words rise and fade. Then `data-state="done"` hides it and `theme-color` goes back.
5. **Shown again.** A later wait in the same page (a hold after `done`) shows it at rest (`.no-intro`).
6. **Prerendered pages** carry their text inside `#root`, so the CSS hides the splash until the app holds it.
7. **Never in the way.** Under automation (`navigator.webdriver`) and reduced motion it goes at once with no lift, and reduced motion shows the finished screen with no animation. The crash screen (`--z-max`) sits above it. If a cached `index.html` has no `#boot-splash`, `LoadingScreen` draws the same screen itself, at rest.

**Data behind it.** Five peaks from `public/dossier/gem-chamonix.json` (name, height, km, bearing), copied into `bootSplash.js` so the first screen fetches nothing.

**Where it lives.** `continent-app/index.html`, `continent-app/src/styles/06-boot-splash.css`, `continent-app/src/lib/bootSplash.js`, `continent-app/src/components/LoadingScreen.jsx`, `continent-app/src/main.jsx` (`BootSplashSettle`), `continent-app/tests/bootSplash.test.mjs`. The error screen keeps the older `.loading-screen` look (`14-filters-panels.css`).

**Limits.** The installed app's own launch screen uses `manifest.webmanifest` `background_color`, still the stone ground, so an installed launch shows stone, then umber (the manifest is a protected path; owner step). The peaks are a copy: if Chamonix's dossier changes, `GROUND` in `bootSplash.js` does not follow. The first open of a session holds the app for up to 1.5 s from first paint when it is ready sooner. Not checked on a real phone yet.

### Taste profile with validation

**What it does.** On My trips, Your Europe tab, a "Your taste" card shows the interests Viantra reads from the traveller's own saves, trips and filters, as chips on the Viantra travel taxonomy (T1149, five facets). Each chip says what it rests on ("2 trips, 1 saved place", then up to three names) and has a Yes and a Not me. Yes keeps the chip first and shown while any evidence remains; Not me hides it under "Hidden (n)", where Show again takes it back, and turns it into a negative. Start over clears every verdict. ROADMAP F3, T1152.

**How it works.**
- Evidence items (`lib/taste/profile.js` `evidenceItems`): a saved place (its app_data `categories` and `tags`), a saved trail, beach, lake, mountain or cycle route (one node by kind), a trip (account trips, the device trip, trips kept from the trip finder: the nodes of all its places), and a filter (the taste likes and Explore trip kinds stored in `continent.state.v1`). Tags reach nodes through `lib/taste/taxonomyMap.js`, generated from `pipeline/taxonomy/carta_taxonomy.yaml` and `mapping.yaml` by `continent-app/scripts/taste/build_taxonomy_map.py` (tests fail when it is stale).
- Score per node: weight `WEIGHT` trip 3, save 1, filter 0.5, decayed with half life `HALF_LIFE_DAYS` 180 days (30 for filters); then the lift against the share of catalogue places with the node, smoothed with `ALPHA` 3: `((E_t + 3 p_t) / (E + 3)) / p_t`.
- A chip shows when lift is at least `MIN_LIFT` 1.5, evidence at least `MIN_EVIDENCE` 2, on at least `MIN_ITEMS` 3 items (`MIN_ITEMS_WITH_TRIP` 2 when one is a trip). At most `SHOWN` 6, `PER_FACET` 2 per facet first, "n more" opens up to `SHOWN_MAX` 12. A node is dropped when a narrower node is shown on as many items.
- A rejected node's children need twice the bar. `tasteWeights()` gives a ranker +1 per accepted and `REJECT_WEIGHT` -3 per rejected node; no ranker reads it yet (T1152-c).
- Verdicts live in `carta.taste.v1` (`lib/taste/store.js`, one of the traveller's things in `lib/deviceData.js`). Signed in, `lib/taste/sync.js` keeps them in `account_things` under kind `taste` (one row per node, a tombstone when taken back, newest wins) plus a `_profile` row with the shown chips and their evidence counts (no place names), 1.5 s after a change and when the card opens. A device that last synced another account drops that account's verdicts first. Without migration 072 the upsert fails with 23514 and the taste sync turns off for the page load; the other kinds keep syncing.
- Acceptance rate without cookies or ids (`lib/taste/counts.js`): RPC `taste_tick(event, facet, pos)` into `taste_counts`, one integer per day per event (shown, accept, reject), facet and position bucket (1 to 3, 4 to 6, 7 on); `shown` once per chip per page load. `admin_taste_weekly(weeks)` reads it; `tasteWeeksView` gives acceptance (accept / decisions) and decision rate (decisions / shown). No admin card yet (T1152-d).

**Data behind it.** `account_things` kind `taste` (065, widened by 072), `taste_counts` and `taste_daily_total` (072). In the GDPR export as `accountThings`; deleted with the account (cascade). docs/legal/ARTICLE30.md rows 13d and 20.

**Where it lives.** `continent-app/src/lib/taste/` (profile.js, store.js, sync.js, counts.js, taxonomyMap.js), `continent-app/src/auth/mytrips/TasteChips.jsx`, `continent-app/src/styles/71-taste.css`, `supabase/migrations/072_taste_profile.sql`, `continent-app/tests/tasteProfile.test.mjs`, `continent-app/scripts/verify_taste_profile.mjs`.

**Since T1215.** Evidence rolls up: an item lends `ROLLUP_SHARE` 0.5 of its weight to each parent per level (never to the facet root); catalogue base rates roll up the same way; a rejected node never lifts its parents. A chip opens ("See all n") to list every item behind it, with the narrower interest it came through (`evidenceOf().all`). The trip finder reads the verdicts (`lib/recommend/rank.js`): score plus `TASTE_STEP` 0.02 per unit of lean (`tasteLeanOf`, the more specific verdict wins), capped at plus or minus `TASTE_CAP` 0.06, weighed by nights; nothing is filtered out. Admin Overview has a "Taste chips (weekly)" card (`TasteAcceptance`, `tasteWindowView` in `counts.js`): acceptance and decision rate in total, by position bucket and by facet; a rate needs `MIN_DECISIONS` 10, and before migration 072 the card says so. The card and the taxonomy map load lazily with Your Europe.

**Limits.** Taxonomy labels in the five other languages were translated by T1215 and wait for a native check (T1215-d). The evidence is today's tags mapped to nodes, not the T1150 tagger's. Weights and thresholds are starting values to tune once acceptance data exists. Explore's own For you sort (`lib/match.js`) does not read the verdicts (T1215-a).

### Why this place and refreshed dates

**What it does (T1208, G9).** The place page carries a "Why this place" section (the cards' chips left with G12, Explore top, 2026-11-18), saying why a place fits this traveller. Under the day price the page says when the prices were refreshed. Nothing shows without evidence.

**How it works.**
- A chip needs evidence on both sides (`continent-app/src/lib/why.js`). The place: a taxonomy node from its own listing (`categories` and `tags` mapped through `lib/taste/taxonomyMap.js`) or a tagger tag with its quote (tagger format, `pipeline/taxonomy/tagger.py`; not on the wire yet, T1150-d). The traveller: a Yes in "Your taste" (`carta.taste.v1`) on that node or a broader one, or a picked like (`taste.likes`) that maps to it.
- A listing tag is scored the way the tagger scores a mapped tag: noisy-OR of `MAPPED_WEIGHT` 0.62 over at most two listing values, so one value is 0.62 and two are 0.86. A tagger tag keeps its own score. Under `LIKELY` 0.6 (the tagger's profile threshold) there is no tag; a tag with no evidence is dropped; a node gives way to a narrower node the place also carries.
- Confidence is said in two words, never a percent (the score is not a calibrated probability): "Strong evidence" from `STRONG` 0.75 (the tagger's filter threshold), "Likely" from 0.6. A card chip under 0.75 reads "Castle (likely)" and wears a dashed edge.
- A Not me on a node hides it and everything under it. `BROAD` nodes (set.heritage, act.sightseeing: on most places) match only a Yes by name; `tests/why.test.mjs` fails when another node passes half the catalogue.
- Cards: at most `CARD_MAX` 2 chips, Yes before likes, then score. The page: up to four "Fits your taste" rows, each with its confidence word, the traveller's evidence and the place's evidence, then up to `KNOWN_MAX` 3 "Known for" rows (strong tags only). A tagger quote is English, so other languages say "From its description".
- `lib/why.js` carries the taxonomy map (about 5 KB gzip), so it loads on demand: a card asks for it only when the traveller has a Yes or a like, the place page always.
- Dates (`continent-app/src/lib/asOf.js`): the oldest `_asof` of the price blocks (`costs`, `accommodation`; T1143) as "Prices refreshed 7 Jun 2026" through `Intl.DateTimeFormat` in UTC. `_asof` is the date the layer rebuilt the block, not the source's vintage (T1143-d), so the words say "refreshed", never "checked". Past `STALE_DAYS.prices` 90 days (three missed MONTHLY runs) the line adds "they may have moved since". No stamp, no line.

**Where.** `continent-app/src/browse/WhyChips.jsx` (`WhyPlace`, `PricesRefreshed`), `src/styles/80-why.css`, keys `why.place.*` in the six catalogues. Checks: `tests/why.test.mjs`, `scripts/verify_why_chips.mjs`.

### Together, sharing and collaborative trips

**What it does.** Travellers can share a trip by link, invite friends to plan a trip with them, see what friends choose to show, ask to join a friend's trip, decide a group trip by voting on dates and places, share saved lists, and split costs. The Together page gathers all of this and counts only what waits on you.

**How it works.**
- **Share by link, no backend:** `lib/shareLink.js` puts the whole draft in the URL hash (JSON, deflate, base64url). No expiry, nothing uploaded.
- **Revocable share of a saved trip:** `trip_shares` (009) holds a token, read through an RPC that decides what leaves the account; optional `expires_at`.
- **Profiles and friends:** a handle matching `^[a-z0-9_]{3,24}$` (010) is the only lookup; exact handle only, no email search, no listing. Friend lists are private (011). Cross-table checks go through one security definer function, `friend_link_status`.
- **Co-planners (020):** share the itinerary (name, stops, dates, nights, transport) but not the day plan, expenses, bookings, notes or photos. A co-planner may edit the route but not delete, publish or change visibility.
- **Invite by link (052):** a 64-character random token that expires after 7 days; whoever opens it signed in becomes a co-planner and a friend of the owner.
- **Friends see (056):** one switch per kind. Defaults (`DEFAULT_VISIBILITY`): countries on, saves off, tips on, meet on. Trips are shown one by one (`trip_plans.visibility = 'friends'`).
- **Ask to join (057):** a yes adds the friend as a co-planner through `trip_collaborators`.
- **Group trips (055):** members vote on date options and place options, one vote each. Each member may set a private maximum for the whole trip (`max_trip`, 1 to 99999 euros). The shared band ("what fits everyone") shows only once at least 3 members have set one, rounded down to 10 euros, so no single maximum can be inferred.
- **Settle up (058):** members log what they paid; `src/together/settle.js` works out the fewest transfers in the browser. Payment happens outside Viantra (Tikkie, bunq.me, Revolut link); Viantra never moves money.
- **Shared saved lists (059):** owner shares a list with accepted friends; members add items, write notes and vote once per item.
- **Public guides (019):** an author can publish a trip as a public guide under their handle. Nobody can list accounts or browse people.
- Planning together and a second share link are free (usePaywall.jsx comment, T488-b).
- **Who sees what is tested:** every table above has an isolation fixture in `continent-app/scripts/admin/test_rls_policies.mjs` (`rls-policies.yml`): a stranger and a signed-out visitor read, change, delete and forge nothing, an accepted friend reads the sharing switches, a joined co-member reads the group's options, votes and ledger but never another member's maximum, and a list member reads the list (T1078). The group and list policies ask one helper each, `group_role` and `shared_list_role`; since 063 `anon` may execute both (they answer null without a signed-in caller), so a signed-out read returns no rows instead of a permission error, and `group_all_joined` answers false unless the caller is the owner or a joined member of that group.

**Data behind it.** Migrations 009, 010, 011, 012, 019, 020, 023, 046, 052, 055 to 059 and 063 (055 to 059 and 063 have down migrations). 052 to 060 were applied live by T985; 063 is written, not applied (T1078-a, `docs/owner/supabase-migrations.md` step 1).

**Where it lives.** `continent-app/src/together/` (TogetherPage.jsx, useTogether.js, GroupTrips.jsx, SettleUp.jsx, AskJoin.jsx, Privacy.jsx, settle.js, overlaps.js), `continent-app/src/auth/` (friends.js, coplanners.js, groupTrips.js, joinRequests.js, groupExpenses.js, sharedLists.js, tripShares.js, friendVisibility.js, profiles.js, SharedTripView.jsx, TripSharePanel.jsx), `continent-app/src/lib/shareLink.js`.

**Limits.**
- Shared day planning is not built; co-planners get the itinerary only (020 comment).
- Together emails are not queued until 060's cron job is scheduled (checked 2026-11-12: it is not; `docs/owner/supabase-migrations.md` step 2).
- `friendsMock.js` provides a mock mode (`IS_FRIENDS_MOCK`) for previews. Not found in code: a cap on group size.

### Vrienden: the page (G16, decision 0017)

**What it does.** The page behind the header's people door (`?tab=together`, renamed from Samen/Together on 2026-11-23: Vrienden, Friends, Freunde, Amis, Amigos, Amici). People first, one graphic idea a section, in ink and photo.

**The look (K1 reel level, 2026-11-28, decision 0019).** The approved comp of `.work/2026-11-28-trips-friends-reel-redesign`: Plan's warm wash behind the top, the headline with Plan's painted stroke, 64 px faces on a paper ring (an ink dot counts what a friend waits on), Now as floating paper rows, every moment a graded 3:2 photo card with its title and dates on the fade and its kind as a glass pill, the soonest overlap one lifted card with a date scale, both lanes and its actions (the one saffron mark: "{n} days together"), the month ruler as pills from 1100 px. No friends and signed out show a "What it looks like" photo card; friends with nothing shared show a dashed ghost and New as two tiles; a friend's page opens on the big face, a shared-facts surface, then the duo map, tip, saved rail and Next as photo cards. One staged arrival once a session through the door (`carta.friendsArrived.v1`), never at first paint, a deep link or with reduced motion. Every function and the parts below work as before.

**How it works.**
- **Door:** `HouseIcon.people` and the waiting badge on every width, the word from 1100 px; its name is "Vrienden" (`tg.doorAria`). `TogetherIcon` is retired; `FriendsIcon` no longer appears in Vrienden.
- **Version 3, one timeline** (2026-11-23, decision 0017 "Version 3"; `together/home/timeline.js` builds it, `together/home/VriendenHome.jsx` draws it):
  - **Head:** the title and one "Uitnodigen" (person-plus and its word), outlined. With no friends the invite moves into the body (below), so there is never a second one. No face disc, no dashed plate.
  - **Face strip** (a `nav` of buttons, one row that scrolls sideways with snap): Jij first with the word "Jij" (opens Jij), friends by their soonest shown trip, people you asked labelled "Gevraagd" (a tap shows Annuleer), then kringen (a tap opens the kring); after 8 an "Alle n" disc shows the rest. A face grows into the friend page's face (`openShared` with `data-shared`, a 320 ms View Transition, a plain change where it is missing).
  - **Status line** (`role="status"`, the only sticky thing on a phone): "{n} wachten op jou" with the count in the plate face (the header door counts the same rows, `waitingCount` = `waitingOf`), or "Volgende: {who} in {place}" and "over {n} dagen", or "Nog geen vrienden". A tap scrolls to Nu or to that moment.
  - **The spine:** a 1.5 px `--umber-300` rule in a 44 px gutter, a date plate (the day in the plate face, the month at 12 px) or a dot per moment. Bands in order: **Nu** (what waits on you: friend requests, asks to join, co-plan, group and kring invites, votes you owe, balances to settle; 3 shown, then "Alle n"), **Deze maand**, each month (4 shown, then "Nog n in {maand}"; from the third band on the row scale), **Zonder datum** (shared lists, kringen without a date window, undated co-plans; "+ Nieuw" opens Nieuwe kring and Nieuwe groepsreis in a two-row bottom sheet on a phone, a popover from 1100 px).
  - **Only friends are named** (`buildTimeline`, tested): a co-planner, a list member or a kring member who is not your friend is never a face or a name on the line, and the status never names somebody who is not your friend.
  - **One fact once** (`buildTimeline`, tested): an overlap replaces the friend's trip and absorbs your own plan on those days; moments at one place on overlapping days merge into one card with stacked faces; a kring or group trip that waits on you sits in Nu and not on the line; your own dated trips are anchors ("Jij in Porto").
  - **One card:** a 3:2 photo at radius 16 (a band slot with the face where there is no place), faces under it (24 px, 3 then +n), the title (16/700, wraps), one fact (umber 700 when it includes you). The title is the card's one control: a friend's trip or overlap opens the read-only trip panel (Vraag om mee te gaan lives there now), a kring, group trip or list opens its page, your trip opens in Plan. Row scale: a 96 x 64 photo at the left. The soonest overlap carries Plan samen een dag and Verbergen; its lanes and the one saffron frame show and draw only when the traveller opens the card; a friend's trip whose overlap you hid offers "Toon dagen" to bring it back.
  - **Nu rows:** a row that names a place shows its photo (your trip someone asks to join, a kring's leading proposal, a group trip's place); a person row the 40 px face disc on the ground, no grey slab; a vote row wears the group's or kring's own face, never yours; the request in one sentence, one primary (Aanvaard, Doe mee, Stemmen) plus Later (moves the row to the end for this visit), Weigeren at the corner where a decline exists; balances "Je krijgt {bedrag} van {naam}" or "Je moet {naam} {bedrag}" with Verrekenen (Settle up).
  - **From 1100 px:** a sticky 360 px left column (the status, Nu, the roster: Jij first (opens Jij), then friends with their next trip or "Met jou in {place}", 12 then "Alle n", kringen under them; it scrolls on its own when it outgrows the screen), and on the right a sticky month ruler (a click scrolls to the month) over one three-across grid (two across from 768 px) that flows across the months without holes (dense flow; "Nog n in {maand}" is a card-sized cell; Zonder datum its own grid; the last card of a grid takes the free columns of its row, its photo at one column's width with the words beside it). Titles line up across a row: the face line keeps its height and the title and fact are one block. The spine continues: every cell stands on a 1.5 px umber rule with its date plate, and the first cell of a month carries the ruled month name. The soonest overlap spans two columns at 2:1, its dates and actions on one line. At 820 one column with the strip.
  - **No friends:** one line of purpose under the h1 ("Zie wanneer je vrienden reizen en plan samen") and My trips' pair (`mt-first`): a full-width filled Uitnodigen over a full-width "Bekijk een voorbeeld" with the eye (side by side from 768 px), above the status line. No strip (it would hold only Jij) and no roster label; from 1100 px the block heads the right column and your own trips run across it. The example (`exampleTimeline`) fills the same page from real catalogue places with photos and dates counted from today, with example people (Alex, Kim, Noa, Robin) and one fixed example figure (Kim owes you 43 euro), under the My trips example bar (Voorbeeld, Sluiten). Its actions play their end state on the page only (Aanvaard ticks and the row leaves, the count rolls, the lanes draw, Verbergen and Toon dagen work; Plan samen een dag, which leaves for the planner, stays still), titles are read with "Voorbeeld:", and nothing is saved, counted or sent.
  - **Removed in version 3:** the rail and its Vraag om mee te gaan buttons, the Te doen deck, the friend photo grid, the kring rail, Rekeningen as a section, the B disc, the dashed plate, the three value tiles and the QR beside them (the invite sheet keeps the QR), and Gidsen (Ontdek has its own guides strip).
- **Invite** (`together/Invite.jsx`): on a phone a sheet (the link with copy, "Ze zien je naam en de reizen die je deelt", Delen through `navigator.share` falling back to copy, Link | QR-code, Op naam zoeken); from 1100 px a popover at the button (the QR, Kopieer link, Op naam zoeken). Esc and a click outside close it and focus returns to the button; "Gekopieerd" is a polite live region. `?tab=together&tv=invite` opens it.
- **Guest:** a signed-out visitor from `#friend=<handle>` sees "@handle nodigt je uit", three ruled steps and Sign in. `holdFriendHandle()` (`auth/friends.js`) keeps the handle in session storage through Google sign-in, as `holdCoplanToken` does, and it is cleared once the signed-in Add screen has it; the request is one tap there and nothing is sent on anybody's behalf. No name is looked up while signed out.
- **Jij** (`together/MeView.jsx`, `tv=me`; the old `tv=privacy` lands here): your face, name and handle; Wat vrienden zien (the 056 switches) and the payment link; the five milestones as rings that fill to their progress (earned: a solid umber disc with a paper icon; tap for how or when).
- **Motion** (every move follows a tap; reduced motion shows end states): the face morph; Aanvaard ticks, the row leaves (opacity, a 24 px slide and its height over `--dur-3`), the status count rolls, one confirm haptic; kring votes re-sort with FLIP; the overlap lanes draw when the card is opened, never on scroll; press feedback on cards and faces, a gentle photo zoom on hover from 1100 px; scroll-snap on the strip. One owner exception: the timeline rises in once per page load when Vrienden is opened through the door (`drawAllowed`), never on a deep link.
- **Links in:** Account's Vrienden row; My trips' friends line; the place page's Friends here faces open that friend (`together/openVrienden.js`, one app event); Stel voor in kring on the place page; a shared list's members in Bewaard open the friend; Gedeeld opens Bewaard on that exact list (`auth/mytrips/openList.js`) and a co-planned trip in Plan. Not built, with reasons: decision 0017 "Not done".
- **Place names:** every place on the page is in the reader's language (`together/PlaceName.jsx`: a remembered search pick, else the gazetteer town); joined labels use `Intl.ListFormat`. A place the gazetteer does not name keeps its catalogue name.

**Checks.** `continent-app/tests/vriendenTimeline.test.mjs` (one fact once, merge, caps, row scale, saffron once, the strip order, the example pure). `continent-app/scripts/verify_vrienden.mjs` (variants rich, one, empty, example, many (25 friends, `?friendsmock=many`), invite, guest, me, the kring steps and new kring; 360, 390, 820, 1180 and 1440; six languages): overflow, clipped text, 44 px targets, photo sharpness (the chosen file at least the drawn width at 2x), one saffron mark, h1, axe, CLS, no animation at first paint; on the home one sticky element below 1100 px, the status line, no `.vr-me-door` and no "Vraag om mee te gaan", every card photo 3:2, date plates on their cards' tops; in the example the bar shows, Aanvaard drops the count, Verbergen and Toon dagen work, and nothing is written to storage or sent; at 0 friends no face but yours and no "Volgende", with one friend only that friend; the header count equals the status count; from 1100 px no hole before a grid's last row and no void over 200 px; every card photo loaded and its file at least the drawn width at 2x.

### Kringen (G16, migration 078)

**What it does.** A kring is a lasting group (unif, family) that keeps choosing trips together: propose places, vote them up or down, find the days most members can travel, compare each member's return fare from their own airport, and make the chosen trip.

**How it works.**
- **Private** (owner 2026-11-23): only the owner invites, and only accepted friends of the owner (`link_status_with_me`), checked in the insert policy. Members read; each writes only their own votes, dates and home airport; a proposal is deleted by its creator or the owner. A non-member reads nothing, so a `#circle=<id>` link shows "Kring niet gevonden".
- **Stemmen** (`lib/circles/rank.js`): the score is up minus down; a tie goes to the earlier proposal; tapping your arrow again clears your vote.
- **Datums** (`lib/circles/window.js`): per day the count of members free; the best window is the run with the most members free, then the longest, then the earliest, at least one night. A heat calendar maps 0 to all members to six steps, the window framed in saffron; each member's ranges as lanes; your own days (tap start, tap end, several ranges, at most 20) and your home airport (the swept airports).
- **Vluchten** (`lib/circles/fairest.js`, `together/circle/useCircleFares.js`): for the top three proposals, each member's return at the window's dates from their own airport's swept file (the loader behind `data.flightsBy`, loaded only on this step), priced with `bestRoundTrip`. No swept fare is "Nog geen prijs" and makes the column incomplete; nothing is estimated. Eerlijkst is the complete proposal with the smallest spread between the dearest and cheapest fare.
- **Gekozen:** the owner's choice: the stamp with the place and the dates, mee, nachten and vlucht pp; Maak de reis creates the trip plan with the stop and dates and invites every joined member as a co-planner (020), then opens it; Deel met de kring shares the kring link.
- **Before 078:** `auth/circles.js` answers `{ missing: true }` and Vrienden draws no Kringen section.

**Data behind it.** Supabase `circles`, `circle_members` (status, `home_airport`), `circle_proposals`, `circle_votes` (1 or -1, one a member a proposal), `circle_availability`; functions `circle_role`, `circle_people`. Down: `078_circles_down.sql` (one way: every kring is deleted; trips already made stay).

**Where it lives.** `continent-app/src/together/circle/` (`CircleView.jsx`, `NewCircle.jsx`, `Ring.jsx`, `useCircleFares.js`, `circleMock.js`), `continent-app/src/lib/circles/`, `continent-app/src/auth/circles.js`, `supabase/migrations/078_circles.sql`. Tests: `continent-app/tests/circles.test.mjs`. Seam: `?friendsmock=circle&tv=circle|circlevote|circledates|circleflights|circlepick&tg=c-unif`.

**Limits.** Public kringen are not built (they need moderation and reporting). Fares exist only for swept home airports and swept dates. A member's home airport is their own choice per kring.

### The Pass, paywall and Stripe checkout

**What it does.** Most of Viantra is free. A Pass unlocks exports (PDFs, calendar and map files), imports, more than one saved trip, and more AI day plans with live (grounded) search. There are two paid options, both one payment that never renews: the Trip Pass (60 days) and the Year Pass (12 months) (decision 0010, ROADMAP I-f).

**Switched off for now** (owner, 2026-11-27, ROADMAP I-g). `PASSES_ON = false` in `src/lib/pricing.js` makes the app entirely free: `usePaywall` treats everyone as paid, so every export, import and saved trip opens; `nudge` and `openPrices` do nothing; the pricing page, the footer's Pricing link, the home page plans, the expiry banner, Account's plan row, plan chip and Change plan, and the auto plan bar's "See the Trip Pass" are hidden; `/pricing` opens the map. The AI allowance is unchanged on the server (`ai_consume`, two plans for a free account): when it is spent the app says so (`ai.quotaFree`, six languages, instead of `ai.quotaUser`) and sells nothing. Setting the switch to `true` restores every pass surface as described below.

**How it works.**
- **Tiers** (`public.plan_tiers`, mirrored for display in `src/lib/pricing.js` `TIERS`):

  | Tier | Price | AI plans | Grounded searches | Period |
  |---|---|---|---|---|
  | free | 0 | 2, once for the life of the account (migration 021) | 0 | never refills |
  | trip | 699 cents (EUR 6.99), one-off | 60 | 40 | 60 days (migration 053) |
  | year | 1499 cents (EUR 14.99), one-off (Year Pass) | 300 | 120 | 365 days |

- Server is the authority: quotas are enforced by the `ai_consume` RPC (`supabase/functions/_shared/passes.mjs` `consume`); a failed AI call refunds the unit (`refund`). The plan-day function also has a shared daily ceiling, `AI_GLOBAL_DAILY_CAP` (default 200). Refusals are logged to `ai_cap_events` without a user id.
- **usePaywall** (`hooks/usePaywall.jsx`) is the one client gate. Hard gates (always open the Pass panel): `export`, `exportCal`, `exportMap`, `import`, `save`, `plans`, `ground`, `browse`. Soft gates (offers): `plansLow`, `expiring`, shown at most once a session (`carta.paywall.softShown.v1`), snoozed 30 days per reason (`SNOOZE_DAYS`), never for a payer.
- **Checkout** (`supabase/functions/checkout/index.ts`): the browser sends only a tier id; the amount comes from the Stripe Price named by `STRIPE_PRICE_TRIP` or `STRIPE_PRICE_YEAR`. Both passes use mode `payment` (`checkoutModeFor`, `RECURRING_TIERS` is empty); `STRIPE_PRICE_YEAR` must be a one-time Price. `automatic_tax` is on. Before opening a session, `pass_can_buy` refuses a purchase that would not extend the pass (`pass_max`); a Year Pass holder may buy another, which stacks (migration 075 dropped 053's `subscribed` refusal).
- **Request to start:** Stripe shows a required checkbox with Viantra's text (`waiverText`, one text for both passes): the buyer asks for the pass to start at once; a withdrawal within 14 days pays for the days the pass has run, and the right ends once the pass has been fully supplied (decision 0010). It never says the buyer loses the right. This only runs when `CHECKOUT_TERMS_URL` is set.
- **Webhook** (`stripe-webhook`): grants either pass off `checkout.session.completed` through `grant_pass`, keyed on the session id so replays do nothing; any other event is acknowledged and ignored. Nothing renews, so there is no cancel or resume: the T460 invoice grant, subscription state and `billing` function are gone (ROADMAP I-f); the `entitlements.subscription_*` columns from 053 stay unused. Account's Your plan shows the pass, its end date and the allowances, with no Cancel.
- The gate reason (letters only, up to 32) rides in session metadata for the paywall funnel.
- **The way to the pricing page:** the pass sheet's quiet "See all prices" link (`PassModal.jsx`, `pass.seeAll`). Account's Your plan (`auth/account/PlanView.jsx`) carries no such link since 2026-11-12 (owner T503-g); the page at `/pricing` itself stays.
- **The Pass moment (T1171, I14, flag off):** one inline card on the trip page under the route, once the trip is priced, for a traveller who does not pay: what stays free, what a Trip Pass adds (price and days from `TIERS.trip`), "See the Trip Pass" (`openPrices('browse')`) and "Not now" (hidden 14 days, `LATER_DAYS`; gone after two, `LATER_MAX`; `carta.pm.later.v1`). Never a dialog. Off until the closed beta: `PASS_MOMENT` in `src/pass/passMoment.js`, preview `?pm=on`. Design note `docs/design/pass-moment.md`; walk `scripts/verify_paywall.mjs --dom`.

**Data behind it.** `plan_tiers`, `entitlements`, `pass_grants`, `ai_usage` (007), free tier once (021), `paywall_events` (022, 027), withdrawal waiver (025), OSS threshold (026), payments quota (044), the 60-day Trip Pass (053), the Year Pass one-off (075, which drops 053's `subscribed` refusal).

**Where it lives.** App: `continent-app/src/pass/PricingPage.jsx`, `continent-app/src/components/PassModal.jsx`, `continent-app/src/hooks/usePaywall.jsx`, `continent-app/src/hooks/useEntitlement.js`, `continent-app/src/lib/pricing.js`, `continent-app/src/lib/passMoments.js`, `continent-app/src/pass/PassMoment.jsx`, `continent-app/src/pass/passMoment.js`. Backend: `supabase/functions/checkout/`, `supabase/functions/stripe-webhook/`, `supabase/functions/_shared/passes.mjs`. Docs: `archive/execution-2026-11-11:archive/docs-2026-11/REFUND_SOP.md`, `docs/owner/stripe.md`, `docs/owner/pass-subscription.md`.

**Limits.**
- Stripe is not live: Prices, secrets, the Terms URL, the webhook deploy and a real test purchase are open owner steps (T030-a, T030-b, T032-a, T032-c), and 044 must be pasted before the function deploys (T265-a).
- Migration 022 (paywall events) was never applied, so the funnel cannot run live (T034-a).
- The purchase confirmation email (Art 8(7)) with the request to start, the 14-day right, the pro-rata rule and the model form is not built yet; it blocks live sales (T228, ROADMAP I-f). Migration 075 and the checkout, stripe-webhook deploys (and `supabase functions delete billing`) are owner steps.
- Checkout from an installed home-screen app is untested on real phones (T246-c).
- Client gates are bypassable by design; only AI spend is enforced server side.

### Languages

**What it does.** The interface is available in English, Dutch, German, French, Spanish and Italian. A traveller picks a language once and Viantra remembers it. Place names stay in their original language so they match street signs and maps.

**How it works.**
- `src/i18n/index.jsx`: flat key to string catalogs with `{var}` interpolation. English is the source of truth. A missing key falls back to English, then to the key itself.
- First visit (T1170): `detectBrowserLang` in `src/i18n/detect.js` picks the first language in `navigator.languages` that Viantra ships, else English. A picker choice is stored at `continent.lang.v1` and wins from then on.
- Not found (house style, brand surfaces): an address the URL scheme cannot read (not `/`, not a language root, not a path `lib/urlScheme.js` parses) shows the 404 page over the app instead of the bare map (`src/lib/notFound.js`, `components/NotFoundPage.jsx`, mounted from `LegalFromUrl.jsx`). "Open the map" puts the address back to the root and closes it; "Plan a trip" goes to `?tab=plan`. Checked by `tests/hs-brand-notfound.test.mjs`.
- Language in the address (T1212, I12): English is the root and the x-default; nl, de, fr, es and it live under `/nl/` and so on (`src/lib/langPath.js`). A prefix in the address names the language of the visit and wins over a stored or detected one; the root says nothing, so the stored or detected language applies there. The provider writes the prefix back with `replaceState` whenever the language changes (no reload, no server redirect) and sets `<html lang>`. `pathBoot.js` keeps the prefix when it turns a content path into the boot hash (`/de/spain/trails/1-x` opens at `/de/#trail=1...`). On Pages, `/nl/*` is a Function route; a language address with no prerendered page gets the app shell from the Function (`isLangShellPath`), because Pages applies no `_redirects` to a Function's routes; `_redirects` covers `/nl` without a slash. Checked by `tests/languageUrls.test.mjs` and `scripts/verify_language_urls.mjs`.
- Language pages in the prerender (T1212): destinations, trips and journeys (`LANG_PAGE_KINDS` in `src/lib/prerenderShell.js`) are built in the five other languages from the same record with `ctx.lang`: lead sentences from `derived.mjs` (T368), page chrome from `scripts/prerender/strings.mjs`, country names, months, lists and numbers from Intl. English data words (crowding, bathing water, transport, pace, trip type, effort) and the English-only week receipts are left out. Links to a kind with language pages carry the prefix; the rest keep the English address (`langs.mjs localizePath`). A language page is indexed only when its English page is and `REVIEWED` in `scripts/prerender/langs.mjs` names its language and kind; today none is, so every language page ships `noindex,follow`, without hreflang, out of the sitemap. When a pair is reviewed, its pages and their English page carry the reciprocal hreflang set (English, the reviewed languages, x-default on English) and the sitemap gains `sitemap-{type}-{lang}.xml`. `--reviewed nl:dest+trip` previews the switch; `--langs none` builds English only.
- Non-English catalogs load lazily per language. English is split at build time (`scripts/i18n/enSplit.mjs`) into keys the first paint needs and a lazy rest chunk; `check-en-split.mjs` checks the split.
- What is not translated: POI names, pipeline descriptions, taglines and guides (English editorial data), and city or country names (used as data keys).
- Dash stripping: `stripDashes` in `src/lib/format.js` turns em and en dashes into "to" between money figures, a hyphen in number ranges and tight word joins, and a comma in prose. It is used in 17 source files, and Ask Viantra's verifier applies it to model text. The pipeline's Ask index removes them too (`_DASH` in ask_index_layer.py).
- Ask Viantra's model prompt names the answer language (`LANG_NAME` in context.js).

**Data behind it.** `src/i18n/en.js` (about 10,100 lines) and five catalogs of about 9,500 lines each. No pipeline input.

**Where it lives.** `continent-app/src/i18n/`, `continent-app/scripts/i18n/`, `continent-app/src/lib/format.js`. Docs: `archive/execution-2026-11-11:archive/docs-2026-11/SEO.md` (hreflang across six languages).

**Limits.** Since T1170 every catalogue has every English key (`tests/i18nParity.test.mjs` fails on a gap), but the 2026-11-07 additions are machine drafts awaiting native review (`docs/i18n/review.md`, T1170-a). Place intros stay English (T1170-d); no display currency choice (T1170-b). Language pages exist for three page kinds only; country, section, trail, layer, region, cost and trip-length pages are English only, and the app's in-app links to content paths do not carry the prefix (T1212-b, T1212-c).

### Admin panel, moderation and telemetry

**What it does.** The owner has a full-page back office to see accounts, change live site config, review feedback, handle reports on public guides, follow AI usage, model fallbacks, cache hit rate, margins, launch counts, pipeline health and edge errors. Travellers can report a public guide and contest a moderation decision.

**How it works.**
- **Access:** membership is in `public.admin_users`, which has RLS on and no policies, so only a hand-run INSERT in the SQL editor makes an admin (014). Every admin function re-checks `is_admin()`. The client hook `useIsAdmin` is a hint only.
- **Rate guard:** `admin_guard` (015, 051) caps overall admin calls at 60 a minute, a `live` tier at 20 config, override or feedback saves in 60 seconds, and destructive actions at 10.
- **MFA:** every admin RPC requires an `aal2` session, meaning a verified TOTP factor: `admin_guard` checks membership, then `auth.jwt() ->> 'aal'` (a missing claim counts as not `aal2`), then the rate budget, and answers `mfa_required` (062, T1071; before 062 only delete, ban and set tier asked, 032, 045, 051). A non-admin still hears `forbidden`. The admin page shows the step-up box (`MfaStepUp`, `useMfa`) right after the password lock and loads nothing until the session is `aal2`. The admin read policy on the upload bucket needs `aal2` too.
- **Audit log:** `admin_audit_log` is who (`actor`), `action`, `target` (`user:<id>`, `config:<key>`, `override:<layer>/<item>`, `plan:<id>`, `report:<id>`, `statement:<id>`, `upload:<id>`, `feedback:<id>`, `infra:<month>/<item>`), `reason` and at (`created_at`), plus `target_user`, `detail`, `ip`, `agent`; no foreign keys, so the trail survives deletions; rollback support in 033. A trigger (`audit_log_fill`, 062) fills target and reason from the detail. Every state-changing (VOLATILE) admin RPC writes a row (`admin_set_infra_cost` since 062); reads write none, because the rate budget counts audit rows. A refusal at the guard writes no row either.
- **Reasons for account actions (064, T1081):** suspending, deleting and changing a pass take a required `p_reason` (3 to 500 characters after trimming); anything shorter answers `reason_required` before the account is read, and the reason lands in `admin_audit_log.reason`. The user detail screen asks for it beside Apply, Suspend and Delete and keeps each button off until it is long enough. The app and 064 go live together: in between, these three actions answer PGRST202 and change nothing.
- **Moderation (DSA):** anyone can report a public guide (`report_guide`, 037). A takedown writes a statement of reasons (039). The owner sees it in Saved trips and may contest once per statement within six months, free (`contest_moderation_decision`, `src/auth/moderation.js`).
- **Partner links (I15, T1172):** every outbound link that can earn goes through `src/lib/partnerLink.js`. A link that carries this build's partner id (Aviasales marker, Omio tracking link, GetYourGuide `partner_id`, Viator `pid`) gets `rel="sponsored noopener"`, `data-partner` and the small `PartnerMark` chip; any other link, including every link in a build with no ids, is plain (`noopener noreferrer`, no mark). `PartnerNote` puts the disclosure line before a group of links; the page is `/?legal=partner` (`PartnerPage.jsx`, keys `partner.*`, six languages). Clicks are counted by the launch counters below, no new counter. `tests/partnerLink.test.mjs` fails on a raw partner URL or an inline partner anchor.
- **Launch counters (048):** `src/lib/launchEvents.js` sends three ticks only: `trip_priced`, `affiliate_click`, `ai_call`. Per-day counts, no device id, session id, page path or time of day, so no consent banner. Repeats within `DEDUPE_MS` = 1500 ms count once. Fire and forget.
- **Product funnel (I11, T1129, pending migration 070):** `src/lib/funnelCounts.js` sends one `funnel_step(p_step)` tick for each of six steps, at most once per page load per step (an in-memory Set, nothing stored): `explore_opened` and `plan_started` from the active-tab effect in `App.jsx`, `place_opened` from `openDetail`, `priced_draft` beside the wizard's `trip_priced`, `trip_saved` after a device or account save, `shared` after a trip or day share link is built. Only the step name is sent. Server: `funnel_counts(day, step, n)` plus `funnel_daily_total` (100,000 ticks per day), no client grants; reader `admin_funnel_weekly(p_weeks)` feeds the `FunnelCounts` card on admin Overview (counts and share of Explore opened per week). Steps are not linked to one person, so the shares are a rough funnel. SQL: `supabase/migrations/070_funnel_counts.sql` with a `_down` file.
- **Channel counts (K12, T1109, pending migration):** `src/lib/channelCounts.js` reads only `utm_source` and `utm_medium` on landing and sends one `channel_visit(p_channel, p_medium)` tick per page load, from `main.jsx`. Channel = lower-cased `[a-z0-9_-]`, 32 characters at most, or `none`; medium is one of email, social, paid, referral, organic, other, none. **Counted:** visits per channel per day. **Not counted or stored:** utm_campaign, utm_content, utm_term, the referrer, the URL or path, any cookie, localStorage or sessionStorage value, any device, session or account id, IP, time of day. A reload counts again (over-count by design, nothing remembers a visitor). Server: per-day table `channel_counts` with ceilings of 500 keys and 100,000 ticks per day, no client grants; reader `admin_channel_weekly(p_weeks)` (Monday weeks) feeds the `ChannelCounts` card on the admin Overview. SQL is in `supabase/migrations/067_channel_counts.sql` until the orchestrator numbers it.
- **Edge error logging (040):** `log_edge_error` records failures of `plan-day`, `suggest-city` and `parse-booking` with a closed list of codes (`ai_timeout`, `ai_bad_output`, `url_unreachable`, `ai_error`), origin `edge` or `client`, and HTTP status. No model output or free text. Caps: 100 a day per account, 50,000 a day overall. Chosen over Sentry to keep data first party.
- **Other telemetry:** paywall events (022), model fallback events (028), cache hit instrumentation (029), AI usage rollup (030), margin dashboard (031), pipeline health (041), parse failures (042).

**Data behind it.** Migrations 014 to 018, 022, 028 to 043, 045, 048, 051, 062, 064. Tables include `admin_users`, `admin_audit_log`, `site_config`, `content_overrides`, `content_reports`, `moderation_statements`, `launch_counts`, `edge_errors`, `edge_error_daily_total`, `ai_model_events`, `ai_cap_events`.

**Where it lives.** `continent-app/src/admin/AdminPage.jsx`, `continent-app/src/components/admin/` (Overview, UsersList, UserDetail, ConfigManager, AuditLog, ContentReports, ModerationComplaints, FeedbackInbox, AiUsage, AiModelFallbacks, CacheHitRate, Margin, LaunchMetrics, EdgeErrors, PipelineHealth, PaywallFunnel, PriceProvenance), `continent-app/src/auth/admin.js`, `continent-app/src/auth/moderation.js`, `continent-app/src/lib/launchEvents.js`, `continent-app/src/planner/edgeFailure.js`, `continent-app/src/hooks/useIsAdmin.js`. Docs: `archive/execution-2026-11-11:archive/docs-2026-11/LAUNCH-METRICS.md`, `archive/execution-2026-11-11:archive/docs-2026-11/INCIDENT_RUNBOOK.md`.

**Model call events (T1139, ROADMAP E4, migration 071).** `aiModels.callModel` writes one `ai_model_events` row (kind `call`, no user id) per call, answered or refused: feature, provider, model, prompt id and registry version, tokens in and out (estimated from characters when the provider reports none, flagged `tokens_estimated`), `cost_usd` (estimate at paid-tier prices from `PRICE_USD_PER_M` and the Neuron price in `aiEvents.mjs`, not verified against the providers), latency, outcome (`ok`, `fallback`, `refused`, `failed`), code and attempts. No prompt or answer text is stored; Ask's question is a salted SHA-256 (`AI_EVENTS_SALT`). Only the service role writes (`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the function environment); `ai_events_prune()` deletes call rows after 30 days (pg_cron `carta_ai_events_prune`, 03:41 UTC). The pipeline gateway keeps the same events in `Gateway.events` and appends them to the file named by `AI_EVENTS_JSONL`. `admin_ai_calls_weekly(p_weeks)` feeds `AiCalls.jsx` (calls, failure rate, p50, p95, cost per feature per week, cost per day). The Langfuse export is off unless `AI_TRACE_LANGFUSE=on` with `LANGFUSE_HOST`, `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY`; it sends metadata only.

**Limits.**
- Several admin migrations are recorded as unapplied: 022, 027, 029, 031 and others (T034-a, T039-d, T043-a, T077-b); their cards show nothing until pasted. Whether 041 is live is unconfirmed (T235-h).
- `prune_paywall_events` (180 days) is called by nothing (T319-b).
- 062 (MFA on every admin RPC, audit target and reason) is live (checked 2026-11-12). 064 (reasons for ban, delete and set tier) is written, not applied (T1081-a); until then those three rows carry no reason.
- Ask Viantra failures are not written to `edge_errors` (the table only accepts the three Supabase functions).

### Photo and track uploads

**What it does.** A signed-in walker shares a photo or a GPX track of a trail from the trail page ("Add a photo or track"), under a licence they pick (Viantra only, CC BY 4.0, CC BY-SA 4.0), with a credit and, for a track, an OpenStreetMap yes or no. Nothing is public until a person publishes it.

**How it works.**
- **On the device (T333):** `lib/stripImageMeta.js` drops a photo's EXIF, XMP, IPTC and trailers and the form re-encodes it at most 2,560 px; `lib/gpxPrivacy.js` keeps a track's geometry only and hides every point within `PRIVACY_RADIUS_M` (500 m) plus up to `PRIVACY_JITTER_M` (250 m) of its start and end.
- **Send (`community/uploads.js` `submitUpload`):** `begin_upload` checks the target, licence, credit (2 to 80 characters), the Terms version (`UPLOAD_TERMS_VERSION`, `v_terms` in 061), the OSM tick version and the size (photo 25 MB, track 10 MB), holds 20 reservations a day per account (2,000 overall) under an advisory lock, writes a `reserved` row and answers `{ id, path }` with path `{uid}/{id}.jpg|.gpx`. The file goes into the private bucket `user-uploads` at that path; `finish_upload` checks the file exists with an allowed type and size and sets the row `pending`.
- **Storage policies (061):** insert only into your own folder and only at one of your own reserved paths; read for the owner and an admin, and for anyone once the row is `published`; no update or delete from a client.
- **Server privacy pass:** the `upload-scan` Edge Function (every 15 minutes through pg_cron) re-runs both modules on each pending upload (copies in `supabase/functions/_shared`, kept byte-identical by `tests/uploadScan.test.mjs`). A photo with metadata left is stripped and rewritten, a track is trimmed again and rewritten, an unreadable file is removed. `admin_decide_upload` will not publish an upload the pass has not cleared.
- **Review:** `admin_list_uploads` is the queue; `admin_decide_upload(id, action, ground, statement)` publishes, declines or removes behind `admin_guard('live')`. A decline or removal needs a ground (`illegal` or `terms`) and a statement of reasons (10 to 2,000 characters), sets a six-month contest date, answers open notices on the upload and writes one audit row.
- **Notices:** `report_content('upload', id, ...)` takes a notice on a published upload with `report_guide`'s validation and shared rate limits; `content_reports` carries `target_kind` and `target_id`. Guide reports still go through `report_guide`; the admin Reports tab lists guide reports only.
- **Removal:** `remove_my_upload` withdraws an upload on request. Deleting an account queues its `{uid}/` folder; reserved rows without a finish are swept after a day; declined and removed files go after their contest date. The queue (`upload_purge_queue`) is emptied through the Storage API by `upload-scan`.

**Data behind it.** Migration 061: `user_uploads`, `upload_purge_queue`, bucket `user-uploads`, columns `target_kind`, `target_id` on `content_reports`.

**Where it lives.** `continent-app/src/community/uploads.js`, `continent-app/src/community/UploadForm.jsx`, `continent-app/src/lib/stripImageMeta.js`, `continent-app/src/lib/gpxPrivacy.js`, `supabase/migrations/061_user_uploads.sql`, `supabase/functions/upload-scan/`. Latest report: `T1070`.

**Limits.**
- 061 is live and `upload-scan` is deployed (2026-11-12), but the scan answers `not_configured` and is not scheduled until `UPLOADS_SCAN_SECRET` and its two Vault secrets are set (`docs/owner/uploads.md`); uploads stay pending until then.
- Published uploads are not shown on pages yet and the admin page has no review list (T333-c); `list_published_uploads` and `admin_list_uploads` are ready for it.
- Only the trail page has the door (T333-d). The legal wording waits on the J4 review (T333-b).

### The data wire (pipeline to app)

**What it does.** The Python pipeline writes one master dataset. The wire step splits it into small files the app loads fast: a boot index first, then one file per country, then heavy details only when a screen needs them. A contract check stops a build if the data shape drifts.

**How it works.**
1. The pipeline writes `app_data/app_data.json` (master). Layers raise `meta.schema_version` with `max(...)`; the live contract is 20 since T1143 (`x-schema-version` in `docs/wire.schema.json`, which `EXPECTED_SCHEMA_VERSION` in `continent-app/scripts/ci/contract.mjs` reads, and the header of `docs/SCHEMA.md`).
2. `continent-app/scripts/sync-data.mjs` runs on `predev` and `prebuild`. It writes `public/app_data.json` (core, without `activities.items_full` and `image.hires`; input to the contract check only), `public/boot.json` (boot index), `public/dest/{cc}.json` (one per country), `public/dest/_rank.json` (fields the default screens rank and price on), `public/poi/{destId}.json` (one town's full POI list), and copies `country_insights.json`. If the master is missing it warns and keeps what is in `public/`.
3. Boot index shape (`src/lib/bootIndex.js`): `{ v: 1, meta, top, cols, d: [[id, lat, lon, cc, f, r]], chunks, tiles }`, with flags as a bitfield and `r` the rating band. Split and merge share this one file so they cannot drift.
4. In the browser, `src/lib/appData.js` starts the boot download at module load, then country shards (all at once or by viewport), with `_rank.json` for first paint. POIs and country insights load lazily.
5. `src/lib/dataHost.js`: `VITE_DATA_BASE` decides where shards come from. In production it is `https://data.carta-europetravel.com/data` (R2). The `R2_TIER` list (dest, poi, reach, region, destinfo, dossier, beaches, lakes, mountains, trails, cycling, trips, journeys, search, stays, stays-live and some root files) is the single source for both the app and the build.
6. One machine-readable contract (T1133, D1): `docs/wire.schema.json` (a JSON Schema 2020-12 subset plus `x-presence`) lists every meta and destination key of `public/app_data.json` with its type, range or enum, and goes deeper into `rating` and `taste`. Two twin interpreters, `pipeline/wire_contract.py` and `continent-app/src/lib/wireSchema.js`, word each problem the same way, field path first (`destinations.BRU.lat is "50.9", expected number`).
   - Pipeline: `pipeline_io.atomic_write_json` calls `check_wire(path, data)` before every write whose target is `continent-app/public/app_data.json` (the three image fixers in `pipeline/images/` that write raw JSON call it too). A break raises `WireContractError` and leaves the file on disk as it was. Shape only: no key the schema does not list, no wrong type; other paths, the master included, are not checked. Cost on the real wire: about 0.5 s per write.
   - App sync: `sync-data.mjs` calls `assertWire` (in `contract.mjs`) before it writes `public/app_data.json` and before it splits the wire, and stops with the field paths.
   - CI (`scripts/ci/check-contract.mjs`, `schema-contract.yml`): the real wire must pass in catalogue mode (every meta key present, every `every` key on every record, every `some` key on one), the fixture must pass, every seeded break must be rejected, and the relations a schema cannot say must hold (id equals key, `gateways` point back, every rated record has `taste`). The "Wire contract" table in `docs/SCHEMA.md` is generated from the schema (`node continent-app/scripts/ci/wire-table.mjs --write`) and the gate fails when it is stale. The workflow also runs the shared seeded cases (`tests/fixtures/wire_contract_cases.json`) in pytest and in `node --test`.
   - To change the wire: edit the schema, regenerate the table, commit both.

**Data behind it.** `app_data/app_data.json`, `public/boot.json`, `public/dest/`, `public/poi/`, plus every layer folder in `R2_TIER`. Freshness follows the pipeline runs (weekly on the build box, or by hand).

**Where it lives.** `run_pipeline.py`, `pipeline/pipeline_io.py`, `pipeline/joins/`, `continent-app/scripts/sync-data.mjs`, `continent-app/src/lib/bootIndex.js`, `continent-app/src/lib/appData.js`, `continent-app/src/lib/dataHost.js`, `continent-app/scripts/ci/check-contract.mjs`, `continent-app/scripts/ci/contract.mjs`, `continent-app/src/lib/wireSchema.js`, `pipeline/wire_contract.py`. Docs: `docs/wire.schema.json`, `docs/SCHEMA.md`, `archive/execution-2026-11-11:archive/docs-2026-11/PIPELINE.md`, `archive/execution-2026-11-11:archive/docs-2026-11/JOINS.md`.

**Limits.** `pipeline/schema.py`, named in CLAUDE.md as holding the contract, was not found in code; the version lives in each layer's writer, `contract.mjs` and `docs/SCHEMA.md`. Pin tiles are deferred (dataHost.js comment).

**Freshness and stamps (T1099, D12).** Every wire carries the moment its writer ran: `generated_at` (`meta.generated_at` in `app_data.json`, `computed_at` in `reach/<ORIGIN>.json`, `built` in `search/ask/manifest.json`). A writer reads the clock (`datetime.now`, `time.gmtime` or `pipeline/wire_stamp.py` `build_stamp()`), never a literal. `apply_rating_layer.py` now stamps `app_data.json` and the served copy on each run (the stamp was 2026-06-07 on a build that carried schema 19). `python -I scripts/freshness_report.py [--out freshness_wires.json] [--strict]` lists per wire the built-at stamp, the source date where the file records one (trips: `harvested_at`), the age in days and whether it is over its cadence (`WIRES` in the script: 35 days for the monthly wires, 45 for the layers, 90 for reach; the owner tunes them). A missing, unparseable or constant stamp (date only, or a known placeholder) is a problem row; `--strict` exits 1 on any problem or over-cadence wire. `tests/test_wire_stamps.py` fails when a writer has a literal stamp or never reads the clock, and when the report misses a missing or constant stamp. The H9 schedule and the R2 push of `freshness_wires.json` are owner steps (`T1099`).

**Provenance per field (T1143, D3).** Since schema 20 every key block of a destination (the 18 object-valued keys of `docs/wire.schema.json`: `costs`, `accommodation`, `local_transport`, `beauty`, `image`, `activities`, `rating`, `taste`, `transfer`, `climate`, `place`, `driving_toll`, `bathing_water`, `crowding`, `geonames`, `nature`, `guide`, `wikidata`) carries `_src`, the id of its source, and `_asof`, the date (`YYYY-MM-DD`) its layer last built it. Lists (`designations`, `members`, `gateways`) and scalars carry none.
- Registry: `pipeline/config/sources.yaml` holds per source the title, kind (primary or derived, with its inputs), SPDX licence, cadence (EU frequency code), the `run_pipeline.py` tasks, owner (`box` or `owner`) and the matching rows of the licence ledger (`src/ingestion/core/registry.py`); under `blocks`, the source and layer writers of each key block. `python -I pipeline/provenance_sources.py` writes `docs/data/sources.md` and the `$defs.src` enum of the schema; `--check` (run by `tests/test_provenance.py`, so by CI) fails on a stale doc or enum, an unknown source, ledger row, task or writer, an object block of the schema with no source, and a cadence that is not the cadence of the source's most frequent task.
- Stamping: `pipeline_io.atomic_write_json` calls `provenance.stamp_payload` before every write of the master or the served wire. A block with no stamp is one a layer built in this run (layers assign a fresh dict) and gets its registry source and today's UTC date; a block that kept its stamp keeps its date. A writer that edits a block in place calls `provenance.touch(block)` (`apply_tourist_premium.py` on `costs`, `apply_airport_anchors.py` on `transfer`). `sync-data.mjs` carries the stamps across the four blocks its wire diet rebuilds (`guide`, `nature`, `geonames`, `climate`). `_asof` therefore says when the value was last built, never later.
- Migration: `python pipeline/provenance.py --backfill <wire> [--compact]` stamps a pre-20 wire, dating every block by the wire's own `meta.generated_at` (the shipped wire: 2026-06-07), and `--count <wire>` prints stamped and total blocks per key block.
- Contract: each key block requires `_src` (one of the registry ids) and `_asof` (a date) in the schema, so the pipeline guard, the sync guard and the CI gate all reject a block without them (`destinations.BRU.climate._asof is missing`); the gate seeds that break (`v20-block-date-dropped`).
- App: `src/lib/catalogue.js` lifts the two keys off each block as a country file arrives (`src/lib/provenance.js` `liftShard`) into a WeakMap keyed by the block, so the screens see the blocks they always had and a schema 19 shard passes through unchanged; `provenanceOf(record, block)` returns `{ src, asof }` or null. The rank tier (`_rank.json`) drops the stamps (`bootIndex.js` `projectField`), so a lite record reads null until its shard lands and the pools stay the same size.
- Cost on the shipped wire: 16.42 MB against 14.39 MB raw (+14%), +64.6 KB gzipped (+2.6%); the country shards +96 KB gzipped; boot index and rank tier unchanged.

### Data quality scorecard and gate

**What it does.** After every pipeline run Viantra scores the shipped data layer by layer and fails the run when a field travellers see gets visibly worse. The owner reads the card and its 90-day trend in the admin page's Data health tab.

**How it works.**
1. The scorecard (T1134, `scripts/quality/scorecard.py`) gives each of 12 layers four numbers between 0 and 1: completeness (share of records with each field filled; `""`, `[]` and `{}` count as missing), validity (contract pass rate against `docs/wire.schema.json` for the seven `app_data` layers, basic checks for the five sharded nature wires), freshness (1 inside the wire's cadence, else cadence / age, from `scripts/freshness_report.py`) and accuracy (rating only: the 200 pairs in `tests/golden_ratings.json`). `score` is their mean. The fields per layer are `APP_LAYERS` and `SHARD_LAYERS`.
2. The rules (T1142, `scripts/quality/rules.yaml`): one rule per scorecard field, 75 in all. Each has a `level` (`must_see`: a field a traveller sees on a card or page, 42 rules; `must_have`: the app reads it, 33), a `kind` (`hard` fails the run, `soft` warns) and a floor `min`. Every must_see rule is hard. The floors were set on 2026-11-06 at two points under the shipped share, rounded down to a whole point.
3. The gate (`scripts/quality/engine.py`): builds the card, then fails (exit 1) when a must_see field's share falls by more than `gate.must_see_drop_points` (2) percentage points against the previous passing card, or a hard rule is under its floor. A soft rule under its floor, or a layer with no records, only warns. A scorecard field with no rule, or a rule for a field the card does not measure, exits 2, so the rules cannot fall behind the layers. The baseline is the latest history line before this run with `gate_ok` true (lines before T1142 carry no fields, so the first baseline is the dated card file): a failed run is never the baseline, so running twice does not wave a drop through.
3b. Layer rules (T1214, from T1142-b): `rules.yaml` `layer_rules` read the card's other three numbers per layer (`metric` validity, freshness or accuracy; `layers` all or a list). Validity is hard, two points under the lowest shipped layer (app_data layers 0.98, trails 0.97, beaches, lakes and mountains 0.98, cycling 0.90); accuracy is hard for rating at 0.96 (98.5% on 2026-11-07); freshness is soft at 0.50, so a wire past its cadence warns and does not fail (app_data was 153 days old on 2026-11-07, freshness 22.9%). A layer the card did not measure for a metric is skipped.
3c. Report rules (T1214, from T1142-a): `rules.yaml` `reports` read the reports the audit scripts already write (`engine.reports_gate`): a `path` in a `file` gives one number (a list or object counts its entries; `keys` sums those keys), over `max` breaks the rule. The dossier audit's HARD checks (`pipeline/dossier/audit.py`, `data/reports/dossier_audit.json`) fail at more than 0, its coverage checks warn over 110 (100 on 2026-11-07); the hero image audit warns over 10 destinations with no image or 1 unfixed flag; the POI audit (`pipeline/audit/audit_quality.py`, `logs/audit_quality_report.json`, box only) warns on null island, out of Europe and licence-gate images until a box report gives its baseline. A report not on disk is skipped. `audit_gaps.py` is a manual print of what completeness already measures, and trails freshness is the freshness layer rule on `trails`.
3a. Text checks (T1201, from T1179-c): `rules.yaml` `text_checks` re-check generated texts on disk with the check that wrote them (`engine.text_gate`). Today one source, `trails_summaries` (`data/trails/summaries.json`, T1179) against the trail wire in `--public`, in four families of `summaries.check()` reasons: `dash` (dashes and list separators, hard), `banned` (banned words, hard), `facts` (a word, figure, month or claim the walk's facts do not hold, soft until T1179-b runs the summaries step in the same run as the export) and `length` (outside 40 to 320 characters, soft). A summary whose walk is not on the wire is checked for dash and length only and raises the soft `trails_summaries.stale` warning (rerun the step, T1179-e). On the 2026-09-13 wire: 2,089 summaries, 0 findings, about 6 s.
4. The hook: `run_pipeline.py` calls `engine.py --write` after the ship and the freshness report; a non-zero exit adds `quality` to the run's failed tasks, so the run exits 1 and `admin_health` records it.
5. Output (`data/reports/quality/`): `<date>.json` and `.md` (the card, now with its `gate` result), one line per run in `quality_history.jsonl` (layer numbers, field shares, `gate_ok`), and `panel.json`: the card, the gate's failures and warnings, the must-see fields with value, previous value and change, and the trend (one point per run in the last `gate.trend_days`, 90, with each layer's score). The same file is written to `continent-app/src/admin/dataHealth.json`. `CARTA_QUALITY_OUT` moves the output folder (the box's weekly `git reset --hard` would otherwise put the tracked history file back before each run; on the box it belongs under `logs/status/quality`, seeded with a copy of `data/reports/quality/`).
6. The panel (`continent-app/src/components/admin/DataHealth.jsx`, tab `health` in `src/admin/AdminPage.jsx`): the gate line (pass or fail, rules, failures, warnings), four tiles, the breaches, the card with one trend chart per layer (bars scaled 0 to 100 %, named for screen readers), and the must-see table. English only, like the other owner panels. It imports the snapshot at build time and fetches nothing, so it shows what the build shipped with.

**Data behind it.** `continent-app/public` (the shipped wires), `tests/golden_ratings.json`, `data/reports/quality/`.

**Where it lives.** `scripts/quality/scorecard.py`, `scripts/quality/engine.py`, `scripts/quality/rules.yaml`, `run_pipeline.py` (the hook), `continent-app/src/components/admin/DataHealth.jsx`, `continent-app/src/admin/dataHealth.json`. Tests: `tests/test_quality_scorecard.py`, `tests/test_quality_engine.py`, `continent-app/tests/dataHealth.test.mjs`, step 9h of `continent-app/scripts/verify_admin_panel.mjs`. Runbook: `docs/runbooks/drift-and-scorecard.md`.

**Limits.** Freshness only warns until the box ships app_data on its cadence again. The POI audit's report lives on the box, so its rules are soft and silent in the cloud. The panel's snapshot reaches the app at the next build, not the next data push; on the box the reset puts the committed snapshot back before each build, so until the panel fetches the card at run time (T1142-d) it shows the last committed card. Register rows `T1142-c` and on, `T1214-a`.

### Catalogue gaps: add and prune places (D15)

**What it does.** Turns the place gaps D6 ranked (a country or a NUTS 2 region with fewer places than its fair share) into one review list per country: places to add, pairs to merge, places to remove or fix, each with its reason and its source. It writes nothing the app reads; the owner reviews the add list per country and D15 part 2 applies it.

**How it works** (`pipeline/catalogue_gaps.py`, T1146, part 1).
1. Gaps: the `country places` and `region places` lines of `docs/data/coverage-parity.csv` with item D15 (36 on 2026-11-06, 807 places short).
2. Candidates: `data/derived/place_candidates.json` (built offline by `build_place_candidates.py` from GeoNames cities500, the Overture POI corpus and the designation registry), scored with `score_place_candidates.score_candidate` and its coverage radius, then passed through `promote_place_candidates`' gates in their order: worth at least `MIN_WORTH` (0.40), not covered, not a POI cluster, no slug clash, no district name, not a district of a shipped city, `MIN_SEPARATION_KM` (6) from another pick, an anchor airport within `ANCHOR_MAX_KM` (400). The functions are imported, so a change to the selection rules moves the list. D15 adds one gate: a candidate that is a shipped place under another spelling (same GeoNames id or Wikidata QID, or a GeoNames alternate name within 10 km) is dropped. Each survivor is shaped as the spec promote writes and checked against D2 (the `rules.yaml` fields with a floor of `PER_PLACE_FLOOR` 0.90 or more that the spec carries, present and valid against `docs/wire.schema.json`).
3. Allocation: region gaps first, best worth first, up to their shortfall; a country gap then takes its shortfall minus what its regions added. Up to 5 reserves per gap. A second pass at `STRETCH_FLOOR` (0.30, the scorer's own queue floor) lists what a lower floor would add; the stretch list is never on the approve list, because taking it changes the selection rule.
4. Merge, among shipped places (gateway rows left out): same QID or GeoNames id (each place is resolved to its GeoNames row by name within 10 km), the same folded name, or a GeoNames alternate name (Rodos for Rhodes) within `ALIAS_KM` 10 km (`ALIAS_KM_BIG` 25 km at 300,000 people or more) is a merge; names `SIMILAR_MIN` 0.90 alike (difflib) within `SIMILAR_KM` 5 km, or a sure match where one name carries a bracketed qualifier (Chios (Mastic Villages)), goes to review. The airport row is kept, then the higher rating, then the fuller record.
5. Remove or fix, per shipped place: each D2 field with a floor of 0.90 or more that the place's tier carries on at least half its rows (`TIER_SHARE`; an airport row has no blurb by design) must be present and valid. A broken identity field (tier, city, country, iso2, lat, lon, or coordinates outside Europe) means remove; anything else means fix, naming the layer that refills it. A city with no Latin form (its name key and slug fold to nothing) is a fix.
6. Output: `data/catalogue/d15/review.json` (per country `add`, `stretch`, `merge`, `remove`, `fix` and `approve`, the keys `promote_place_candidates.py --approve` reads) and `docs/data/catalogue-gaps/` (README with counts per gap and per country, one sheet per country). About 11 s.

**Data behind it.** `docs/data/coverage-parity.csv`, `data/derived/place_candidates.json` (gitignored, rebuilt in about 40 s), `cache/place_signals.json`, `cache/geonames_cities500.txt` and `cache/overture_pois_eu.parquet` (Git LFS), `cache/nuts3_2021.geojson`, `scripts/quality/rules.yaml`, the master (`app_data/app_data.json`) or, where it is absent, the wire.

**Where it lives.** `pipeline/catalogue_gaps.py`; tests `tests/test_catalogue_gaps.py`. Run: `python pipeline/build_place_candidates.py` (if the candidate file is absent), then `python -I pipeline/catalogue_gaps.py`.

**Limits.** On 2026-11-06 today's rules fill 142 of 807 short places; the stretch floor adds 440 more and 207 stay unfilled, because the Europe-wide expansion already took the candidates above 0.40 and Wikipedia attention (`cache/place_signals.json`) covers about 4,000 of 90,000 candidates. `promote_place_candidates.py` tests a candidate's parent city only when it has one (`shipped_parent`, T1214; before, every parentless candidate was rejected because two shipped cities fold to an empty key, 126 of the 142 approved adds). Register rows `T1146-a` and on.

### Link and page health (D16)

**What it does.** Once a week Viantra checks every outbound link and image URL in the shipped data and lists the dead ones in the admin Data health tab, with a fix-or-drop action. The share of broken links is a quality rule, so a rotting set of links shows up as a warning before travellers meet it (ROADMAP D16, T1197).

**How it works.** `pipeline/audit/link_health.py`, weekly soft task `link_health` (before `photo_sources`), settings in `pipeline/config/link_health.yaml`.
1. **Collect**: every `http(s)` string in `app_data.json`, the beach, lake, mountain, cycling and region wires, plus four partner landing pages, deduplicated (88,718 distinct on 2026-11-07: 79,910 image, 7,566 source, 1,238 official, 4 partner). Each link keeps the item (`layer`, `id`, dotted `path`) that carries it.
2. **Check politely**: user agent `CartaLinkCheck/1.0` with the repository URL, no personal data; robots.txt read once per host and respected (a disallowed URL is never fetched); HEAD first, one GET with headers only when HEAD gets 403, 405 or 501; redirects followed by hand, every hop paced and recorded (`max_redirects` 5); `per_host_delay_s` 1.0 and 0.5 s for the Wikimedia hosts (`host_delay_s`); `timeout_s` 15.
3. **Classes**: ok; moved (a redirect chain ending 2xx, `final` is the fix); unsure (timeout, 429, 5xx, 403, proxy error: never counted); robots; broken. A 404, 410, DNS failure, refused connection or redirect loop is a strike; `strikes` 2 in a row make it broken, so one hiccup never lists a link.
4. **Offline guard**: when 80% or more of a run of 20 or more answers are network errors, the box or its proxy was down, not the links: the run is discarded, no strikes.
5. **Resumable**: state in `logs/status/links/results.json` (`CARTA_LINKS_OUT` moves it). Never-checked links go first, partner, official and source before images, then results older than `recheck_days` 28. A run stops at `budget_minutes` 120. At the Wikimedia pace one run covers roughly 14,000 URLs, so the image set is covered over about six weeks.
6. **Admin**: `continent-app/src/admin/linkHealth.json` (rebuilt each run) feeds `LinkHealth.jsx`, under the Data health card: totals, a table by kind, the broken list (first 200) with the item that uses each. **Fix** and **Drop** draft an I13 override (`linkFix.js`: Drop sets the field to null, Fix to the moved address or one typed in) and download the layer file; it lands through a pull request. Links inside a list (a path with a position) and partner pages have no override path: change them in the source.
7. **D2 rule**: `scripts/quality/rules.yaml` `links`: broken share of checked links above `max_broken_share` 0.02 warns, above `hard_broken_share` 0.10 fails the run. Silent until `min_checked` 500 links have a result. Unsure and robots results are not in the share.

**Where it lives.** `pipeline/audit/link_health.py`, `pipeline/config/link_health.yaml`, `scripts/quality/engine.py` (`_links_gate`), `continent-app/src/components/admin/{LinkHealth.jsx,linkFix.js}`; tests `tests/test_link_health.py`, `tests/test_quality_engine.py`, `continent-app/tests/linkHealth.test.mjs`. Run: `python pipeline/audit/link_health.py run --limit 200` (or `collect` to count only).

**Limits.** Built and tested on fixtures; the cloud proxy blocks the real hosts, so the first real run is a box task (T1197-a). A page that answers 200 but shows an error page (a soft 404) is not detected. HEAD answers on image CDNs can differ from GET.

### External validation runner and scorecard (D23)

**What it does.** Checks each data layer against outside references with one method and one result format. It measures how much of what the references name Viantra has, how well its ranks agree, and how many checked facts match. A must-pass check that drops below its baseline fails the D2 quality run. The owner sees each layer's checks and their trend under the Data health card (ROADMAP D23, T1187).

**How it works.** `scripts/validation/runner.py`, offline, no network, no model:
1. **A layer plugs in** a module named in `LAYERS` (`trails` is `layer_trails.py`) with `references(ctx)`, `load(ctx)`, `match(refs, carta)`, `CHECKS` and optionally `gaps(results)` and `describe()`. `match` returns one result per reference: `flags` (shares over the references; `matched` is the coverage), `facts` (facts checked on a matched item), `rank` (reference value, Viantra value) and `error` (reference number, Viantra number).
2. **Sampling** per country (the first of a reference's `countries`): proportional allocation at `share` with at least `min_per_country` per country (or the whole country when smaller). Items are picked by the lowest `sha256(layer|salt|id)`, so the same items stay in from run to run and a larger share keeps every item a smaller one took. Shares are weighted back to the whole list by country. A layer sets its default `SHARE` and `MIN_PER_COUNTRY`; trails runs the whole list (`SHARE = 1.0`, 282 references, about 12 s).
3. **Metrics**: every flag and fact as a share with its 95% Wilson interval (`low`, `high`); `fact_share` pools all facts; `agreement_tau` (Kendall tau-b, ties handled) and `agreement_rho` (Spearman) over the rank pairs; `error_mae` and `error_mdape` (median absolute % error, zero references left out) over the error pairs; and coverage per country.
4. **Gate** (`evaluate_gate`): each check in `CHECKS` (`metric`, `kind` hard or soft, `direction` higher or lower, `tolerance_points`, `min_n`) against `data/reports/validation/<layer>/baseline.json`. On the whole list a drop beyond the tolerance is a breach. On a sample a share is a breach only when the top of its Wilson interval is under the baseline minus the tolerance; inside the interval it warns. Fewer than `min_n` items is "insufficient" and warns. A breached hard check fails; a soft one warns. A hard check with no baseline fails, so deleting the file cannot pass a run. `--write-baseline` moves the baseline, deliberately, with a report.
5. **The D2 hook**: `scripts/quality/engine.py` calls `gate_from_disk()`, which re-checks every layer's latest dated result against its current baseline; a failed hard check joins the quality gate's failures as `validation.<layer>.<metric>` and the run exits 1. `--no-validation` leaves it out; `CARTA_VALIDATION_DIR` moves the folder.
6. **Trails, the first layer** (`layer_trails.py`): T1181's references, matcher and causes, unchanged. Flags `matched` and `in_top` (the representative row in the v5 top band); fact `length` (a day walk matched by an id or exact name within `LENGTH_TOL = 25%` of the reference length); rank pairs (fame weight, v5 score); error pairs (reference km, Viantra km). Checks: `coverage` and `in_top` hard with tolerance 0 (T1181's rule); `agreement_tau` (min 30), `fact.length` and `error_mdape` (min 10) soft with 5 points.
7. **Beaches, the second layer** (`layer_beaches.py`, T1189): the reference is the EEA WISE bathing water register (`cache/eea_bathing_water.json`, git-lfs), sea sites only (Coastal, Transitional; lake and river sites wait for the lakes layer, `ctx["inland"]` brings them back). A site is matched to a published beach within `MATCH_KM = 1.2` when a distinctive name word agrees, or within `SAME_PLACE_KM = 0.2` without a name (the spine's own rules; since T1216 Cyrillic and Greek register names are first transliterated by `pipeline/trails/names.transliterate` with the site's country, so BG sites such as Shkorpilovtsi pass the name test); `near` is any beach within `NEAR_KM = 3.0`. Flags `matched` (coverage), `near`, `open` (matched by a row that did not come from the register), `in_rated`; facts `class` (printed water class equals the register's latest), `poor` (a Poor site prints Poor or nothing), `water` (inland flag agrees with the category); rank pairs (class number, beach score); error pairs (class steps). Hard checks: coverage and `fact.class`; the rest warn. A class that equals last season's is noted `stale_one_season`. `layer_beaches_blueflag.py` takes an owner-supplied Wikidata CSV (Blue Flag has no open list and FEE reserves its copyright, so nothing is scraped or committed from it).
8. **Texts, the LLM judge as the text check** (`layer_texts.py`, T1188, D23 step 3 and D4): every text Viantra shows that cites a source (place intros and blurbs, trail summaries, trip text, Ask answers, translations) is judged claim by claim against that source by one judge, `pipeline/judge/`, with the registry prompt `judge-text` (rubric, a source rule per kind, the item as data). Each claim is supported, unsupported or contradicted; the text's verdict is the worst claim that a traveller relies on (a contradicted claim always wins). Two backends, never the Claude API: `session` (`python -I scripts/validation/judge.py prompts` writes one prompt file per text, a Claude Code session writes the verdicts file, `check-session` checks it) and `gemini` (the pipeline gateway, feature `judge`, chain `gemini-pro-latest` then `gemini-flash-latest` from `pipeline/judge/config.json`, so a Pro tier judges Flash-written text; temperature 1.0, `votes` for a majority). **Calibration**: the same backend's verdicts on the D4 text sample (`evals/truth/judge/text-sample.json`, 50 texts, 20 with planted faults) against the D4 labels, folded to supported or not: Cohen's kappa, its seeded bootstrap 2.5th percentile, Gwet's AC1 and the planted fault recall. **Threshold rule** (`config.json` `threshold`): the verdicts count only when kappa >= 0.7, the bootstrap lower bound >= 0.5, planted recall >= 0.9, at least 40 labels with 15 not supported, the verdicts were made on the current prompt hash, and the labels are a human's (`accept_seeded: false`). Until then the layer reports `judged_supported` (raw) but sets `supported` and `contradicted` to None, so the hard `supported` check (tolerance 2 points, min 30) warns as insufficient instead of passing or failing on an uncalibrated judge. The stratum is the text kind, not a country. `gaps` lists contradicted then unsupported texts (up to 30) with the failing claims. `CARTA_JUDGE_ITEMS` and `CARTA_JUDGE_VERDICTS` point the layer at a release's texts and verdicts (default: the D4 sample and the newest current verdicts in `pipeline/judge/calibration/judgments/`).
9. **The texts run and the back-translation check** (T1196, D23 Texts row, I8): `scripts/validation/texts_sample.py build` draws a seeded sample of the shipped texts with their cited sources into `data/reports/validation/texts/items.json`, stratified by kind and then by country (proportional, one per country first): 40 place blurbs against their cited Wikivoyage text (`guide.text`; a blurb with no cited text is counted, not judged), 20 trail summaries from the wire and 20 T1179 summaries against the raw wire facts, 40 journey summaries against the journey's verified-sources note and its own itinerary data; the 50 D4 calibration texts are left out. The judge runs on it (session or gemini), and `report` writes `provisional-<date>.json` and `.md`: the supported share per stratum with its Wilson interval, the share weighted by population (all strata, and shipped strata only) and the 30 worst texts. It is not a dated runner result, so it never reaches the D2 gate before the judge counts and a baseline exists. `scripts/validation/texts_backtranslation.py` checks every machine-drafted string (`data/reports/validation/texts/drafted_keys.json`, the keys T1170 added): hard checks (placeholders, digits with thousands separators ignored, dashes, empty) fail a string outright; a blind back-translation (opaque ids, no English, no key) is scored with chrF++ (char 6, word 2, beta 2, the sacrebleu definition) against the English; a string is flagged when a soft check fails (left in English, length ratio outside 0.4 to 2.8), chrF++ is under 45 or in the bottom 15% of its language, it is 3 words or shorter, or it holds a placeholder; the judge (`judge-text`, kind translation, batched 100 per prompt with the rubric once) decides every flagged string and a seeded 5% control of the rest. A string holds when no hard check fails and it is either unflagged or judged supported. Results in `backtranslation-<date>.json`, `.md` and a per-string rows file; both results are provisional until the judge counts.
9. **Lakes and mountains** (`layer_lakes.py`, `layer_mountains.py`, T1192). Lakes: reference is the Lake part of the same EEA register (6,211 sites; rivers stay out; a 162-site sample in `data/reports/validation/lakes/reference_sample.json` stands in when the cache is an LFS pointer; national CSVs in `lakes/national/` are optional add-ons). A site matches a Viantra lake inside the lake's own reach (`radius_km` from its area, as `pipeline/lakes/fill_water.py`) with a shared name word, or within 0.3 km; a lake over 50 km2 reaches `1.6 * sqrt(area / pi) + 2` km. Flags `matched` (coverage), `rated`, `has_water`; facts `class` (printed class equals the best class of the register sites near it), `poor` (Poor prints Poor, no class, or a swim rule other than yes), `swim` (a Good or Excellent designated lake is not marked no), `known` (swim rule is not unknown); rank (class, lake score), error (class steps). Hard checks: coverage and `fact.class`. Mountains: references are CSVs in `data/reports/validation/mountains/` (columns id,name,lat,lon,cc,ele,prom,route,source: an owner Wikidata export, OSM and national lists, plus the committed `seed.csv` of 21 hand-entered high points that only proves the layer runs). Match by Wikidata id, else name word within 4 km, else 0.3 km. Facts `position` (row within 1 km of the summit), `height` (within max(15 m, 1%)), `prom` (within max(30 m, 20%)), `route` (a route exists in Viantra when the reference says so); error pairs are heights. All mountain checks are soft until the owner's first real run takes a baseline.
10. **Cycling** (`layer_cycling.py`, T1193): the reference is one item per EuroVelo route and country (`data/reports/validation/cycling/reference/eurovelo.csv`, a seed from memory marked `verified=no`, so every check is soft until the owner confirms it); optional owner files add official length per country, national networks and the official track. A Viantra route joins by EV number in `ref` or name. Facts: length within 0.6 to 1.4 of the official km, geometry (500 m samples within 250 m of a matched line, 80% share). First run: 119 route-country items, coverage 42.0%.
11. **Trips** (`layer_trips.py`, `trips_timetables.py`, T1195). The population is Viantra's own legs, not an outside list: every hop between two stops and every way out to a day trip in `public/trips/trip/`, deduplicated by `FROM>TO>mode` into `data/reports/validation/trips/legs.csv` (1,806 legs: 700 train, 85 bus, 1,021 car). Reference times sit in `trips/timetable_reference.csv`, one row per leg with a `status`: `ok` (a time), `no_station` (no stop of that mode within `RADIUS_KM = 4` of one end), `no_service` (stops at both ends, no journey that day), `no_route`. `trips_timetables.py gtfs` builds them from open GTFS zips on one weekday: the fastest station to station journey leaving 06:00 to 20:00, direct or with one change at the same station (`MIN_TRANSFER_MIN = 5`, wait included); a feed only judges legs whose both ends are in its declared countries. `trips_timetables.py osrm` routes car legs on a self-hosted OSRM. Rows with source `seed` were read by hand from operators' published timetables and give way to the GTFS run. Flag `matched` (coverage); facts `within` (Viantra minutes within max(20 min, 20%) of the reference; warn band max(45 min, 35%)) and `mode_ok` (a train or bus leg runs at both ends); rank and error pairs are (reference, Viantra) minutes. Gaps: a mode that does not run first, then the widest time ratio. Hard checks `fact.within` and `fact.mode_ok`. Viantra's train minutes include an access overhead of 15 to 48 minutes per country (`rail_overhead_h`, plus 21 at a poor transit end), which the band absorbs.

**Data behind it.** Writes `data/reports/validation/<layer>/<date>.json` (`schema: carta-validation/2`: reference, sample, metrics, by_country, checks, gate, gaps, results), `<layer>/baseline.json`, and `data/reports/validation/scorecard.json` (`carta-validation-scorecard/1`: per layer its latest metrics, its gate re-checked against the baseline and the last 24 runs as a trend), copied to `continent-app/src/components/admin/validationScorecard.json` for the admin view. Commands: `python -I scripts/validation/runner.py trails [--write] [--check] [--write-baseline] [--share S --min-per-country N] [--gaps-only]`. `--gaps-only` (T1216) keeps the per-item results only for the gaps; metrics, gate and scorecard are computed first and do not change (a sample beaches run: 105.5 KB to 18.0 KB).

**Where it lives.** `scripts/validation/runner.py`, `scripts/validation/layer_trails.py`, the hook in `scripts/quality/engine.py`, the view `continent-app/src/components/admin/Validation.jsx` with `useValidation.js` (rendered at the bottom of `DataHealth.jsx`). Tests: `tests/test_validation_runner.py` (metrics against known values, sampling, a seeded drop failing the runner, `--check` and the D2 run, and the trails layer against T1181), `continent-app/tests/validationView.test.mjs` (the view from the fixture `tests/fixtures/validation-scorecard.json`).

**Limits.** First result on the wire of 2026-09-13: coverage 149 of 282 (52.8%), top band 93 of 282 (33.0%), length fact 9 of 14 day walks (64.3%), MdAPE 14.5%, Kendall tau-b 0.008 over 149 pairs (fame does not predict the v5 score; see T1187). Nothing runs the runner on its own yet: the D2 hook reads the latest result on disk, so a drop shows only after a validation run. T1181's `trails_external.py` CLI, its baseline file and the `trails-external` eval adapter still run beside it. The text judge is built but does not count yet: its only labels are seeded (T1144's blind session verdicts corrected by the planted key), on which the session judge scores kappa 0.94 (bootstrap low 0.78, planted recall 20 of 20); the owner's 50 labels (T1144-b) make it count or not. The texts layer has no baseline and no collected release texts yet (T1196).

### Hand corrections (pipeline overrides)

**What it does.** A person corrects one field of a place, beach, lake, mountain, trail or cycle route, with who, when, why and source, and the correction holds through every pipeline run. The owner sees every correction in the admin page's Overrides tab and drafts new ones there (ROADMAP I13, T1173).

**How it works.**
1. The files: `data/overrides/{layer}.json` for `dest`, `beach`, `lake`, `mountain`, `trail` and `cycle` (the last two since T1214), in git. Each holds `layer`, `version` (1), `about` and `overrides`, a list of entries `{id, patch, who, when, why, source, review_by?}`. `patch` maps dotted field paths to values (`place.visit_h`); a parent must already exist.
2. The rules (`entry_problems` in `pipeline/apply_overrides.py`): all six keys present, no other key but `review_by`; `who` 1 to 80 characters, `source` 1 to 500, `why` `WHY_MIN` to `WHY_MAX` (10 to 500, the same bounds as migration 043's reason); `when` and `review_by` real `YYYY-MM-DD` dates; no path that changes `id`; no path into a computed field (`COMPUTED`: `costs`, `accommodation`, `rating`, `score`, `v5`, `comp`, `tier`), because prices and scores are fixed at their source; no en or em dash in any string; at most one entry per item and field. A file that breaks any rule is refused whole and nothing is written.
3. The step: `run_pipeline.py` runs `pipeline/apply_overrides.py --snapshot` after the task loop, only when a task ran and none failed, and before the ship. `dest` entries are written into the master `app_data/app_data.json` (the ship's `sync-data.mjs` then carries them to `public/app_data.json`, `public/dest/` and the boot index); `beach`, `lake` and `mountain` entries into the country file `continent-app/public/{beaches,lakes,mountains}/<CC>.json`, and into the summary copies in `index.json` and `top.json` for the fields those copies already carry. `trail` entries go into the walk in `public/trails/<CC>.json` (`trips` or `listed`), the summary copies, and the detail file `public/trails/trip/<id>.json` for the fields it carries; `cycle` entries into `public/cycling/<CC>.json` (`routes`, `listed` or `tours`). Before the tasks that build from the master in the same run (`dossier`, `guided_search`, `ask_index`, `OVERRIDES_BEFORE` in `run_pipeline.py`), the step runs once more with `--layers dest`, so a new place correction reaches them in that run (T1214). Served files are rewritten compact, byte-identical apart from the patch. Because the step runs after the tasks in every run, a task that rewrites a field from its source has it corrected again before the ship: the override survives the rerun. A non-zero exit (2, invalid file) adds `overrides` to the failed tasks and stops the ship.
4. Each entry's outcome: `applied`, `unchanged` (the output already held the value), `orphan` (id not in the output), `bad_path` (parent missing), `no_output` (the layer's output is not on this machine). Only an invalid file fails the run; an orphan or bad path is reported and listed in the tab.
5. The snapshot: `--snapshot` writes `continent-app/src/admin/pipelineOverrides.json` (every entry with its layer and last outcome, the counts, the files' `about`, and the run time). The tab imports it at build time.
6. The tab (`continent-app/src/components/admin/PipelineOverrides.jsx`, section `overrides` in `src/admin/AdminPage.jsx`, nav key `admin.nav.overrides`): counts per layer and "Need a look" (orphan, bad path, no output), a layer filter, the list (item, change, why and source, who and when, last run), and the draft form. The form checks a draft with `draftProblems` in `pipelineOverrides.js`, which mirrors the Python rules, and then offers the whole layer file with the entry appended, the same change as an RFC 6902 JSON Patch (`add /overrides/-`), and the pull request text. It writes no database row and fetches nothing. English only, like the other owner panels.
7. Relation to the live path: `content_overrides` (migrations 018, 043; Content tab) patches name, image, blurb, hidden and featured in the app at load, without a deploy. The pipeline file uses the same layer names and wire ids, so a live patch is promoted by copying it into the file and clearing the live row. Rules that pick or drop walks stay in `pipeline/trails/curate.py`; the override file is for one item's text or photo.

**Data behind it.** `data/overrides/*.json` (empty on 2026-11-06), `app_data/app_data.json`, `continent-app/public/{beaches,lakes,mountains,trails,cycling}/`.

**Where it lives.** `pipeline/apply_overrides.py`, `run_pipeline.py` (the hook), `data/overrides/`, `continent-app/src/components/admin/PipelineOverrides.jsx`, `continent-app/src/components/admin/pipelineOverrides.js`, `continent-app/src/admin/pipelineOverrides.json`. Tests: `tests/test_apply_overrides.py`, `continent-app/tests/pipelineOverrides.test.mjs`. Runbook: `docs/runbooks/content-ops.md` (who updates which content, how often, from which source, and a correction step by step).

**Limits.** A task that builds from the master and is not in `OVERRIDES_BEFORE` carries a new place correction from the following run. The snapshot reaches the tab at the next build. The draft form takes one field per entry; a second field on the same item is a second entry. Register rows `T1173-a` and on.

### Place linking

**What it does.** Turns a messy place mention ("Dubrovnk", "Hotel Ibis Lisboa Centro", "Kraków Balice airport", "cracovia", "flight to BCN") into the catalogue place it means, with a confidence, and offers "did you mean" when it is not sure (ROADMAP F4, T1153). One function for search, Ask and parse-booking; today only the Explore search box uses it, behind a flag.

**How it works.**
1. Alias table (`buildAliases` in `lib/linking/aliases.js`), from shipped data only: the catalogue name (weight 1), its parenthetical parts and a gem's slug (0.92), the endonym keys of `search_index.json` (0.97), the place exonyms of `search/ask/lexicon.json` (0.95), member villages resolving to their parent (0.86), and each airport's IATA code (`KIND_WEIGHT`). Built from the search index alone if no catalogue is in memory. About 7,400 rows, 70 to 100 ms to build.
2. Reading the mention (`linkPlace` in `lib/linking/linker.js`): fold as `searchIndex.js` does, read uppercase three-letter IATA codes, take a country name written in it as context, drop booking, trip, month and airline words (the `NOISE` and `MONTHS` lists, six languages).
3. Candidates: exact alias keys over every window of up to four words; BM25 over alias words (k1 1.2, b 0.75); the `pool` (120) aliases sharing the most rare character trigrams (each gram weighted by its inverse frequency).
4. Score per alias: string similarity (exact, Dice on trigrams, edit distance with transpositions, a prefix for a word still being typed) times the kind weight, less `uncovered` (0.25) times the share of the mention a window leaves unexplained, plus `prior` (0.08) times a popularity prior (place size and population), plus `bm25` (0.04), plus `countryBonus` 0.1 or minus `countryMalus` 0.12 when a country is known, plus `airportBonus` 0.08 for a place at or within `airportKm` (60 km) of a given airport, plus `accent` 0.05 when the mention carries the name's own accents. An IATA code scores 1.1 and wins.
5. A city's airports are one place (Rome is FCO with CIA). Confident when the top score is at least `confident` (0.86) and leads the next place by `margin` (0.05); otherwise the top three at `suggest` (0.55) or more are the "did you mean" (`LINK_DEFAULTS`).
6. Search (`lib/linking/search.js`): a region word still filters by its box; confident gives the linked place, otherwise the "did you mean" places are the hits and their names the empty state's suggestions. The flag (`lib/linking/flag.js`): `?link=1` (remembered), localStorage `carta.placeLinking` = `1`, or `VITE_PLACE_LINKING=1`.
7. Eval: `node continent-app/scripts/eval/run.mjs linking`, 300 mentions in `scripts/eval/linking/set.json` (built by `build-set.mjs`: Ask place words and whole questions, booking strings, near-twin names with context, seeded typos), MRR and accuracy@1 for today's search and the linker. Gate: within 2 points of `linking/baseline.json`.

**Data behind it.** `public/app_data.json`, `public/search_index.json`, `public/search/ask/lexicon.json`. No model.

**Where it lives.** `continent-app/src/lib/linking/` (`fold.js`, `aliases.js`, `linker.js`, `search.js`, `flag.js`, `index.js`), `continent-app/src/browse/ExploreTab.jsx` (the flagged caller), `continent-app/scripts/eval/linking/`, `continent-app/scripts/eval/adapters/linking.mjs`, `continent-app/tests/placeLinking.test.mjs`.

**Limits.** The 300 mentions were written by the session that built the linker, so the score is an upper bound until real queries are labelled (T1153-c). Wikidata labels are not in the data (T1153-b). parse-booking has the logic (`linkBookingPlaces` in `logic.mjs`, linker injected, stop countries as context) but `index.ts` does not call it until the owner picks how the Edge Function loads the linker and its data (T1153-e).

**Since T1215.** Accents count both ways: a mention whose accents match a name gains `accent` 0.05, one whose accents differ loses it, and an accented name is kept when a stronger source adds the same key without accents. `soundKey` (`fold.js`) treats Greek and Nordic spellings as equal (ph/f, th/t, ch/h, aa/a, oe/o, ou/u, y/i, double letters); a sound-alike scores `sound` 0.9. `ctx.whole` marks a complete mention, so it is never completed as a prefix ("peru" is not Perugia). Ask (`lib/ask/intent.js`) tries the linker only when the question names no known place, on runs of up to 3 unknown words, and takes a confident link only; Destinations search (`useDestinationSearch.js`, `locationMatch`) widens its substring match with the linker's hits; both behind the same flag, through `src/hooks/usePlaceLink.js` and a dynamic import. CI: `.github/workflows/linking-eval.yml` (seeded drop must fail, then `run.mjs linking --check`).

### Shareable assets (100 a day map, cheapest week, trip receipt)

**What it does.** Three images to share, each built from the shipped data with a numbers check, credits printed on the image (ROADMAP K7, T1175): "Europe on 100 EUR a day" (every priced place on a map of Europe, filled where one person's day fits the budget), "the cheapest week" per place (the 52 weeks of a year at their own dates, the cheapest marked), and a saved trip's receipt, shared from My trips behind a flag.

**How it works.**
1. One drawing format (`lib/share/draw.js`): a list of ops (rect, circle, path, text) with colours as token names. The app draws it on a canvas (`drawOps`, palette from the page's `:root`); the offline script writes it as SVG (`opsToSvg`, palette parsed from `01-tokens.css`) and rasterises it with the Playwright Chromium the repo already has (`scripts/share/render_png.mjs`, Figtree inlined).
2. Numbers check (`checkFigures`): every text op that prints a digit names its figure (`fig: { key, value }`), the formatted value must be in the text, and the value must equal the one a second path computes from the data. Dates (`date: true`) and licence names (`plain: true`) are exempt and checked by their callers. Any problem fails the script, and in the app the sheet offers nothing.
3. The map: the default request (`DEFAULT_PRICE_REQUEST`, owner decision B5), `priceDays` over the catalogue; a place fits when `dayEur` is at most the budget (`--budget`, 100). Second path: one `priceDay` per place. The filled and hollow dots drawn must equal the counts. Base map: `public/europe_map.json` (Natural Earth, the Your Europe projection).
4. The calendar: weeks from the first Monday of `--year` (2027), 7 nights each, `priceDay` with `atDates`, a week = `dayEur` x 7 for one person. Cells are cheap at 0.92 of the year's average or less and dear at 1.08 or more (the `priceMonths.js` thresholds). Only places with a measured month curve (`seasonCurve`, six measured months) get one; the stays wire is read from `--stays DIR`. Second path: the included line items summed again per week.
5. The receipt (`lib/share/receipt.js`): `plannerStateFromPlan`, `quoteTrip` and `tripLines`, the lines every trip screen and the PDF print, laid out at 1080 x 1350. Second path: `tripFigure` (My trips' own figure). The lines must add up to the total. Whole euros on the image.
6. Sharing (`components/ShareReceiptSheet.jsx`, lazy): the image is drawn when the sheet opens, so Share calls `navigator.share` with the PNG inside the tap; Share shows only where `navigator.canShare({ files })` is true, Save (a download) always. Flag (`lib/share/flag.js`): `?receipt=1` (remembered), localStorage `carta.shareReceipt` = `1`, or `VITE_SHARE_RECEIPT=1`.

**Data behind it.** `public/app_data.json`, `public/europe_map.json`, the stays wire (`stays-live/v1/{cc}.json` on the data host) for the calendars, a saved trip for the receipt. Credits on each image: Natural Earth (map), GeoNames and OpenStreetMap contributors (places), Viantra's own samples of list prices, Inside Airbnb, Eurostat and Open Food Facts Open Prices (prices). The receipt has no photo or map, so no image credit.

**Where it lives.** `continent-app/src/lib/share/` (`draw.js`, `receipt.js`, `flag.js`), `continent-app/src/components/ShareReceiptSheet.jsx`, `continent-app/src/auth/SavedTripsPanel.jsx` (the menu item), `scripts/share/share_assets.mjs` and `render_png.mjs` (outputs in the gitignored `scripts/share/out/`). Tests: `continent-app/tests/shareAssets.test.mjs`. Browser check: `continent-app/scripts/verify_share_receipt.mjs`. Run: `node scripts/share/share_assets.mjs --stays DIR --png`; `--check` compares with `out/`.

**Limits.** The offline images are in English only. The receipt is not offered for the trip kept on a device without an account (its menu is empty). Register rows `T1175-a` and on.

### Evals (one runner, one results format)

**What it does.** Every eval Viantra has runs through one runner and writes one results format, so the owner reads the latest score and the trend of each in one page (`docs/reference/evals.md`) and nothing that changes a model, a ranking, a text generator or the data ships without a score to compare (ROADMAP F6, T1148).

**How it works.**
1. The runner: `node continent-app/scripts/eval/run.mjs [ask] [trail-summaries] [data-quality] [plan-day] [trails-external]` (none named runs all of them (`ask-docs` is described in "Ask the docs"); `trails-external` is described in "Trails external check"). `--check` exits 1 when a gated eval fails and 2 when one errors; `--write` writes the results; `--dashboard` rewrites the page; `--json` prints the results. Each eval is an adapter in `continent-app/scripts/eval/adapters/`: a module with `id`, `title` and `run(opts)` that returns a result. A new eval is one new adapter and its name in `EVALS` in `run.mjs`. Four evals guard prompts that had none (T1206, row T1140-b), all offline: `injection` runs the attack set of `evals/injection/attacks.json` through the tests that score it (`continent-app/tests/aiGuard.test.mjs`, `aiGateway.test.mjs`, `tests/test_ai_gateway.py`) and gates on every attack blocked; `trips-golden` runs the golden set's and the backfill's self-tests and the golden stamp check (`generate_trip.py self-test` is reported, not gated); `parse-booking` and `suggest-city` send synthetic documents and fixture decks (`continent-app/scripts/eval/parse-booking/`, `suggest-city/`, each a `set.json` with gold and an `answers.json` of hand-written answers with planted faults) through the shipped prompt builder, guard and sanitizer, then score booking field accuracy (gate 0.9) and the suggestion rules and wish precision (gate 0.5); `--answers <file>` scores a live run's recorded answers instead, which makes them quality evals of a model.
   Since T1201 (row T1181-j) two places run all of them: the `evals` job of `.github/workflows/ci.yml` (`run.mjs --check --write` on every push and pull request, about a minute, with `pytest` installed for `injection`; the results folder is uploaded as the artifact `eval-results`, T1206) and the box run, where `run_pipeline.py` runs `run.mjs --check --write --dashboard` after the quality gate on the interpreter of the run (`CARTA_PYTHON`); a failed gated eval is a soft failure of that run (`evals` in `soft_failed`), reported but never holding the ship.
2. The format, `carta-eval/1` (`continent-app/scripts/eval/lib/results.mjs`, checked by `validateResult`): `eval`, `title`, `kind` (retrieval, text-check, data, llm-plan), `at`, `git`, `status` (pass, fail, error, skipped), `gated`, `headline` (the one share from 0 to 1 the page trends, with its label and direction), `metrics` (flat dotted keys, numbers only), `gate` (ok, rule, tolerance, baseline, failures), `cases` (n, passed), `judge` (plan-day only), `inputs` and `notes`. A result that does not validate is never written.
3. The results folder, `data/reports/evals/` (or `CARTA_EVAL_OUT`): `latest/<eval>.json`, the whole last result, and `history.jsonl`, one short line per written run (headline, gate result, failures, kappa). The page shows per eval the status, the headline, a sparkline of the last 20 headlines and the run count.
4. `ask` wraps T1136's runner (T1136; see "Ask Viantra", item 12): it calls `runEval` and `gate` from `ask-eval.mjs` and `ask-eval-lib.mjs` unchanged, so the scores and the verdict are those of `node scripts/eval/ask-eval.mjs --check`, which still works, and `.github/workflows/ask-eval.yml` still runs it. Headline: nDCG@10 of the rules path. Gated: every gated number within 2 points of `ask-baseline.json`.
5. `trail-summaries` runs `pipeline/trails/summaries.py`'s `run()` in memory on the shipped trail wire (see "Trail summaries"); `data/trails/summaries.json` is not rewritten. Gated: no top-band summary refused by `check()`. Headline: the share that passes.
6. `data-quality` runs `scripts/quality/engine.py`'s `run()` in check mode, nothing written (see "Data quality scorecard and gate"). Gated: the engine's own verdict. Headline: the share of the 75 rules met; the metrics carry each layer's four numbers.
7. `plan-day`: 20 cases (`plan-day/cases.json`, built by `buildCases()` in `plan-day-lib.mjs` from the 12 dossier highlights of 20 cities, through the Edge Function's own `sanitizeCandidates`), each a request with a pace, a vibe, a group, a walking budget, sometimes a named place and a stay. Plans come from the reference planner (deterministic, the floor a model must beat) or from a recorded file (`--plans <file>`, `{ "pd01": { summary, stops } }`, for example live plan-day answers). Seven rule checks score each plan on the walk the app would really build: the plan goes through the shipped `sanitizeAiStops` and `scheduleDay` (`supabase/functions/plan-day/logic.mjs`, which re-orders the stops for the shortest route): `valid` (every stop a deck id, none repeated), `named`, `pace` (relaxed 3 to 4, balanced 5 to 6, packed 7 to 8), `walk` (within the budget, no stop out of reach), `hours` (done by 18:00), `vibe` (half the free picks fit, or as many as the deck holds) and `text` (a summary, a why line of 12 to 240 characters per stop, no dash). Headline: the share of plans that meet every rule. Not gated.
8. The judge and its kappa. The calibration sample (`plan-day/sample.json`) is 40 plans: each case's reference plan and one with a planted fault (drop the named place, an invented id, overpacked, off vibe, sloppy text, a spread-out walk, or a subtle weaker swap), shuffled by a fixed hash; which is which is only in `sample-key.json`, which the judge and the labeller never open. The rubric is the registry prompt `prompts/eval-judge` (fragment `rubric`, six criteria scored 1 to 5 and a pass or fail verdict; it was `plan-day/rubric.md` before T1140, same hash); its hash goes into every verdicts file and a verdict on an older rubric is flagged. Judges: a session reads `sample.json` and the rubric and writes `plan-day/judgments/session-<date>.json` (no API call), or `node scripts/eval/plan-day/judge.mjs --backend gemini` on the pipeline's `GEMINI_API_KEY` (temperature 0, a pinned model, `CARTA_JUDGE_MODEL`; never in CI, never the model that wrote the plans). The hand labels go in `plan-day/labels.json` (pass or fail per plan). The adapter reports Cohen's kappa, kappa = (p_o minus p_e) / (1 minus p_e), with a 95 percent interval (`lib/kappa.mjs`) for judge against human, rules against human and judge against rules, and the use the judge may be put to: it may gate at 0.61 or more against the hand labels, is advisory from 0.41, and is not used below (Landis and Koch bands).
9. Tracing: `continent-app/scripts/eval/langfuse/` holds a prepared Langfuse compose file, `.env.example` and README for the build box. Not installed; the runner does not need it.

**Data behind it.** The shipped wires in `continent-app/public` (Ask catalogue, dossiers, trails, every layer for the quality gate), the sets and baselines in `continent-app/scripts/eval/`, `data/reports/evals/`.

**Where it lives.** `continent-app/scripts/eval/run.mjs`, `lib/results.mjs`, `lib/kappa.mjs`, `adapters/`, `plan-day/` (`plan-day-lib.mjs`, `judge.mjs`, `cases.json`, `sample.json`, `sample-key.json`, `labels.json`, `judgments/`; the rubric is `prompts/eval-judge/v1.md`), `langfuse/`; the page `docs/reference/evals.md`. Tests: `continent-app/tests/evalPlatform.test.mjs`, `continent-app/tests/askEval.test.mjs`, `continent-app/tests/evalAdapters.test.mjs` (the T1206 evals and the judge score refusal).

**Limits.** The hand labels are not in yet, so the judge has no kappa against a human (T1148-a); the session judge on rubric 2 agrees with the rule checks at kappa 0.898, which says the rubric and the rules read plans alike, not that either is right. The plan-day cases score the reference planner; scoring the live model needs recorded plans, and generating them offline needs plan-day's prompt exported from `index.ts` (T1148-c). CI runs Ask through its own workflow; no workflow runs the runner yet (T1148-d). Register rows `T1148-a` and on.

### Ask the docs

**What it does.** A question box over Viantra's own documentation (`docs/`, ROADMAP B8, T1168). It answers with the sentences of the docs that match, each ending in a numbered mark, and lists the doc sections cited with a link to each. When the docs do not answer, it says so. It runs as a CLI and as a box at the top of every page of the docs site.

**How it works.**
1. Passages: `chunkMarkdown` in `scripts/docs/ask_docs_core.js` cuts every `docs/**/*.md` (not csv, json, `tos/`) at its headings (levels 1 to 3). A section over `MAX_CHARS` (700) splits on blank lines, never inside a fence. Each passage keeps its doc title, heading path and anchor (the MkDocs one), so a citation links to the section. Em and en dashes become hyphens.
2. Retrieval: BM25 (`k1` 1.2, `b` 0.75) over title (x2), heading path (x3) and text (x1), written for Node and the browser in the one file. Identifiers (`ASK_BM25_BOOST`, `run_pipeline.py`) match whole and in parts. The generated reference files (`reference/python.md`, `app-lib.md`, `tasks.md`, `supabase.md`) score x0.7 so the hand written docs win a tie. A short Dutch word list (`NL`) reads common Dutch words as their English twins. No dense vectors yet (owner step T1168-b).
3. Answer (`answer`): the best sentences of up to 3 passages scoring at least half the top, each ending in `[n]`. It abstains unless the top passage covers at least 0.6 (`MIN_COVERAGE`) of the question's content words and scores at least 2.0 (`MIN_SCORE`).
4. Grounding (`groundingCheck`): every sentence has a mark, every mark is a real citation, every number and `code` token of a sentence is in the passage it cites.
5. CLI: `node scripts/docs/ask_docs.mjs "<question>"`. `--model` rewrites the answer through the AI gateway (`callModel`, feature `ask`, the Workers AI chain in `aiModels.js`; prompt `prompts/ask-docs`), never the Claude API, and falls back to the extractive text when the rewrite fails the grounding check or the gateway fails.
6. Site: `node scripts/docs/ask_docs.mjs build` writes `docs/assets/ask-docs/index.js` (generated, git-ignored, about 3.5 MB); `mkdocs.yml` loads it with `core.js` (a copy of the core that the same build writes, committed so a plain checkout serves; a test fails when they differ, and the docs-site workflow runs the build before `mkdocs build`) and `widget.js`. Everything runs in the page; nothing is sent.
7. The eval `ask-docs` (`continent-app/scripts/eval/ask-docs/`, 48 doc questions and 8 the docs cannot answer, in `run.mjs`): recall@1/3/5 and MRR of the right doc, section recall, abstention, grounding. Gate: recall@5 at least 0.85, abstention at least 0.8, grounding 1, no metric more than 2 points under `baseline.json`. `--seed-drop` removes `docs/runbooks` and must fail.

**Data behind it.** `docs/` only.

**Where it lives.** `scripts/docs/ask_docs_core.js`, `scripts/docs/ask_docs.mjs`, `docs/assets/ask-docs/`, `prompts/ask-docs/`, `continent-app/scripts/eval/ask-docs/`, `continent-app/scripts/eval/adapters/ask-docs.mjs`, `continent-app/tests/askDocs.test.mjs`.

**Limits.** The question set was written by the session that built the feature, so recall is an upper bound (T1168-d). BM25 only: paraphrases with no shared word miss. Dutch works through a short word list only. The site index must be built before `mkdocs build` (T1168-c).

### Travel taxonomy and tagging

**What it does.** One versioned travel vocabulary for what a place or trail offers (taxonomy v1, 268 nodes in five facets: activity, setting, vibe, traveller, practical; ROADMAP F1, T1149) and a batch tagger that tags every place, trail, beach, lake and mountain on it, with the passage that supports each tag (T1150). The tags are not in the wire or the app yet.

**How it works.**
1. The taxonomy: `pipeline/taxonomy/carta_taxonomy.yaml` (ids, six-language labels where the app has them, definition, English synonyms, `not_to_be_confused_with`, `applies_to`, `source` text, data or both); `mapping.yaml` maps every tag value Viantra uses today to nodes; `taxonomy.py check` validates both.
2. Passages (`tagger.py`, `Corpus.passages`): the item's English sentences from the shipped wires, by field. Places: the lead (blurb, dossier intro lead), the body (Wikivoyage guide, the first 6 sentences of the dossier intro body, things to do), lists (dossier highlights and sights with their kind). Trails: name and summary (lead), highlight kinds and reason codes (list). Beaches, lakes, mountains: name (lead), kind, surface, range, why codes and best-for (list).
3. Candidates: at most 25 (`CANDIDATES`) per item, fused by reciprocal rank (k 60) from phrase hits of a node's English label and synonyms (stemmed, `NOT_EVIDENCE` words such as "see" and "bad" never count, `WEAK` words such as "city" count half), today's tags mapped, BM25 of the item text against each node's label (x3), synonyms (x2) and definition, and with `--dense` a bi-encoder (bge-small-en-v1.5 through fastembed, a box run). Only nodes whose `applies_to` names the item's layer.
4. Score: a noisy-OR over the evidence. A phrase hit adds its field weight (`FIELD_WEIGHT`: lead 0.72, body 0.5, list 0.22), up to 3 hits per field; a mapped tag adds 0.62 (`MAPPED_WEIGHT`, two at most); a top 5 BM25 or dense rank adds 0.12 (`LIST_WEIGHT`), so a node with no quote never reaches a threshold. Nodes with `source: data` (trail grade, route shape, Blue Flag) come only from the mapped data fields, at score 1, `by: ["rule"]`.
5. Verifier (`--verify`): for tags scored 0.3 to 0.75 (`VERIFY_BAND`), at most 12 per item, one call per item through `pipeline/ai_gateway.py` feature `tagging` (Gemini by default; the box CPU by config once it passes, E7; never the Claude API). It answers yes or no per candidate and must quote the passage; a yes with a quote found in the passages sets the score to 0.88 (`VERIFY_YES`), a no multiplies it by 0.4, an unquoted yes changes nothing. Passages go to the gateway as `screen`, so injected text refuses the call.
6. Thresholds per use (`USES`): filter 0.75 (Explore filters and chips), profile 0.6 (taste profile and My trips chips, F3), search 0.45 (Ask and search boosts). Each tag carries its `uses`; ancestors of a selected node carry `implied: true`, since labels name the most specific node only.
7. The batch task `taxonomy_tags` in `run_pipeline.py` (cadence after the dossier, beaches, lakes, mountains and trail rating; soft) runs `tagger.py --all` without the verifier or the bi-encoder: 26,588 items in about 30 s on the cloud container, no network.
8. The eval: `tagger.py --items seed|gold --eval-out <file>` writes a predictions file (selected tags without implied ancestors, threshold 0.6) for `node continent-app/scripts/eval/run.mjs taxonomy --predictions <file>`, which reports P@5, R-precision at 5, recall at 10, MRR, micro and macro F1, F1 per facet, lenient tree F1 and calibration error (see "Evals").

**Data behind it.** `continent-app/public/app_data.json`, `dossier/`, `trails/`, `beaches/`, `lakes/`, `mountains/`, `search/guided.json` (vibes for the mapped tags).

**Where it lives.** `pipeline/taxonomy/` (`carta_taxonomy.yaml`, `mapping.yaml`, `taxonomy.py`, `tag_sources.py`, `build_label_template.py`, `tagger.py`); output `cache/taxonomy/tags.json` (full run, not committed), `cache/taxonomy/tags-sample.json` (40 per layer) and `cache/taxonomy/seed-predictions.json`; the eval in `continent-app/scripts/eval/adapters/taxonomy.mjs` and `taxonomy/`; docs `docs/ai/taxonomy.md`, `docs/ai/taxonomy-labelling-guide.md`. Tests: `tests/test_taxonomy.py`, `tests/test_taxonomy_tagger.py`, `continent-app/tests/taxonomyEval.test.mjs`. Latest reports: T1149, T1150.

**Limits.** Scored only on the 15-item seed set labelled by a session (R-precision at 5 0.477 against 0.433 for today's tags, micro F1 0.438 against 0.431); the weights are hand-set priors, and the list weight was lowered after looking at these same 15 items, so the numbers are optimistic until the owner's 400 labels exist (T1149-b). Text only, without today's tags, the tagger scores R-precision at 5 0.297: much of the signal is still the old tags. The verifier and the bi-encoder have not run (owner steps).

**Since T1215.** Taxonomy 1.1.0: every node has labels in all six languages and 168 nodes have synonyms in de, fr, es, it and nl (translated by the session, native check open, T1215-d); the tagger and BM25 still read the `en` synonyms. Trails also read their detail file (`trails/trip/<id>.json`: highlights, stop names from the POI ref, the English OSM description); descriptions in de, fr, es, it and nl become passages matched only against that language's labels and synonyms (306 passages), kept out of BM25 and the dense list. Seed set: R-precision at 5 0.503, P@5 0.480. Journeys are tagged from their text with `--layers journey` (opt-in, not in `--all`, quality not measured, T1215-c). The mapping test covers the trail detail highlight kinds through `pipeline/trails/scenic.py` `KINDS`. `taxonomy.py` reads today's tags from `CARTA_PUBLIC` when set. `meta.categories` in app_data is set from the destinations on every write (`pipeline_io.atomic_write_json`). Agreement between two labellers: `python -I pipeline/taxonomy/agreement.py a.csv b.csv` (Krippendorff's alpha with MASI distance, Cohen's kappa per node).

### Truth set (hand-verified answers, scored per release)

**What it does.** Measures how often the shipped data is right on facts a traveller relies on, against answers checked by hand: 150 items (100 places, 25 trails, 13 beaches, 12 lakes), 762 field rows, and a text check of blurbs and trail summaries against the source they cite (ROADMAP D4, T1144).

**How it works.**
1. **Sample.** `evals/truth/build_sample.py` draws a stratified sample from `continent-app/public` with the fixed seed `SEED = "carta-truth-2026-11"`: places by five European regions times three fame bands (v5 band exceptional, excellent or very_good; good or pleasant; unrated), proportional with at least 3 per stratum; rated walks by grade group times length band (under 10, 10 to 20, over 20 km), at least 2 per stratum; rated beaches and lakes by region, at least 1. At most 2 trails, beaches or lakes per country. Inside a stratum items are ordered by sha256(seed and id), so the draw is reproducible and stable. Each item keeps its stratum weight (stratum size over items drawn).
2. **Fields.** `evals/truth/fields.json`: place country, coords (2 km), population (15 percent), image_depicts, blurb; trail distance_km (10 percent or 0.5 km), ascent_m (15 percent or 60 m), loop, difficulty, trailhead (300 m), summary; beach coords (500 m), name, water_quality, surface; lake coords (1 km), name, water_quality, swim, area_km2 (10 percent).
3. **Sheet.** `evals/truth/sheet.csv`, one row per item and field. Status `verified` (owner), `seeded` (filled in the repo from a cited source field: the OSM relation's `distance`, `ascent` and `roundtrip` tags, or the point and 5 km around it inside one shipped country shape), `unverified`, `unverifiable` or `skip`. Only verified and seeded rows are scored. Text rows hold a verdict (supported, unsupported, contradicted) and the sha of the text judged; a changed text makes the row stale. The owner's guide is `evals/truth/GUIDE.md`.
4. **Score.** `evals/run_truth.py` reads each item's current value from the wire and compares it with the answer (`compare()`). Headline: the share of scored rows right, with a 95 percent Wilson interval; also per kind, per field and per status, and a stratum-weighted share per kind. Gate: accuracy at or above the lower Wilson bound of `evals/truth/baseline.json`; it gates only once 80 percent of the sheet is verified, advisory before. `--seed-wrong` (in the runner, `--seed-drop`) plants one wrong value in memory and the score falls. The eval runner runs it as `truth` (`continent-app/scripts/eval/adapters/truth.mjs`).
5. **Text check.** `evals/truth/judge/`: 50 texts (25 place blurbs against their cited Wikivoyage text, 25 trail summaries against their OSM facts), 20 with a planted fault listed in `text-sample-key.json`. The judge splits a text into claims and marks each against the source only (the registry prompt `truth-judge`, `prompts/truth-judge/v1.md`, moved from `rubric.md` by T1214 with the same hash); the whole text is contradicted if any claim is, unsupported if a relied-on claim is, else supported. Backends: a session that reads the prompts from `judge.mjs --prompts <dir>` and writes a verdicts file by hand, or Gemini through the model gateway (`aiModels.mjs`, feature `eval-judge`, temperature 0). Calibration: Cohen's kappa of judge against the owner's `labels.json` (supported against not supported), with the share of planted faults each rater catches; the judge may gate at kappa 0.61, advisory from 0.41. The Claude API is never used.

**Data behind it.** The shipped wire in `continent-app/public` (`app_data.json`, `trails/`, `trails/trip/`, `beaches/`, `lakes/`, `country_shapes.json`).

**Where it lives.** `evals/run_truth.py`, `evals/truth/` (`build_sample.py`, `fields.json`, `sample.json`, `sheet.csv`, `baseline.json`, `GUIDE.md`, `judge/`). Tests: `tests/test_truth_set.py`, `continent-app/tests/truthEval.test.mjs`.

**Limits.** No row is verified by hand yet: the first score (86 of 90 seeded rows) rests on seeds, which share the data's own sources (T1144-a). The first blind session judge caught all 20 planted faults but found none of 15 shipped place blurbs supported by the Wikivoyage intro next to them and 10 of 15 trail summaries supported, so the judge has no kappa against a human yet (T1144-b). Owner decision T1144-e (2026-11-12): a blurb cites no source; `guide.url` is the credit for the guide text, so a blurb is checked against the place's Wikipedia page or another reliable source (`evals/truth/fields.json`, `GUIDE.md`). Register rows `T1144-a` and on.

### Deploy (Cloudflare Pages, R2, prerender, SEO)

**What it does.** The app shell is served by Cloudflare Pages, the data files by Cloudflare R2 behind `data.carta-europetravel.com`, and about 32,000 prerendered pages for search engines from a private R2 bucket. A deploy happens only when the owner asks.

**How it works.**
1. `npm run build:pages` (`scripts/build-pages.mjs`): builds with `VITE_DATA_BASE` set, `stage-data.mjs` moves shards from `dist/` to `dist-data/`, writes `404.html` (a copy of `index.html`, so unknown paths return a real 404), then `check-pages-limits.mjs` enforces 20,000 files per site and 25 MiB per file.
2. `node scripts/css-routes.mjs --check dist/assets` checks per-route CSS.
3. `node scripts/r2/push-data.mjs --live`: phase 1, `rclone copy`, adds and replaces, deletes nothing, so the old site keeps working.
4. `npx wrangler pages deploy dist --project-name carta-app --branch preview` (the only preview origin the data host's CORS admits), then `--branch main` for production.
5. `push-data.mjs --live --prune`: phase 2, `rclone sync`, removes stale objects after production is live. It refuses to prune from an empty listing and never prunes prefixes other writers own, such as `data/flights/` (T1042), or the owner's top-level files `status.json` (the outage line the app reads on every boot), `.keep` and `_test` (`OWNER_FILES`, T1056). Before the top-level deletes it prints every name it would remove and goes on only after a typed `delete` or `--yes`; with no terminal and no `--yes` (the Hetzner box's unattended run) it stops there, leaves the old objects and exits 1 (T1056). Decided in the owner sweep of 2026-11-12 (T1056-b): the box stays list-only, with no `--yes`, because the phase 2 sync could delete a live layer the box build lacks, while stale objects only cost cents; a prune runs from `ship.mjs` with a person at the terminal.
- **One scripted ship (T1162, H11):** `node scripts/ship.mjs` runs steps 1 to 5 in that order as six steps (`build`, `css`, `data`, `preview`, `main`, `prune`) and stops on the first one that exits non-zero, printing the `--live --from <step>` line that resumes there. A dry run is the default: it runs the fast build into `.fastbuild/` and the css-routes proof on it for real, and only prints the data, deploy and prune commands. `--live` is the owner's deploy and refuses to start off `main`, with changed tracked files or under 1.5 GB free disk (`LIVE_DISK_BYTES`); a dry run reports those as warnings. The prune keeps its typed "delete" (no `--yes`). `--check` runs the preflight only; `--fail-at <step>` seeds a failure. The preflight also warns when the stale `continent-app/.git` exists (`scripts/toolbox-checks.mjs`), and fails in both modes when `continent-app/wrangler.toml` has a top-level key `wrangler pages deploy` refuses (`PAGES_CONFIG_KEYS`, copied from Wrangler 4.160): the T1157 `[[ratelimits]]` tables made every Pages deploy fail before upload until the owner sweep of 2026-11-12 took them out. The ship does not build or push the prerendered pages: `scripts/prerender/build.mjs` and `scripts/prerender/push.mjs --live` run before it, with an R2 key that can write `carta-prerender`.
- Bindings in `continent-app/wrangler.toml`: R2 `PRERENDER` (bucket `carta-prerender`), Workers AI `AI`, KV `ASK`. Compatibility date 2026-09-23.
- **Response headers and API hardening (T1079, C5):** `public/_headers` `/*` sets the CSP (script-src `'self' 'wasm-unsafe-eval'`, no inline script; style-src `'self'` plus two sha256 hashes and no `'unsafe-inline'` since T1090: the app styles from the bundled sheets and through the CSSOM, React style props and MapLibre included, which no style-src governs, and the only two `<style>` blocks it writes, the print view's `PRINT_CSS` in `src/lib/tripExport.js` and the prerender reading column's `STYLE` in `scripts/prerender/html.mjs`, are allowed by hash; `node scripts/csp-hashes.mjs --write` refreshes the hashes, `tests/cspHashes.test.mjs` fails on a stale one or on a `style=""` string, `setAttribute('style')` or new `<style>` in `src/`, and the CI job `csp` runs `scripts/verify_csp.mjs`, which serves the fast build under the real header and fails on any refusal on 20 screens at phone and desktop width), `X-Frame-Options: DENY`, nosniff, `Referrer-Policy: strict-origin-when-cross-origin`, HSTS two years with preload, `Cross-Origin-Opener-Policy: same-origin-allow-popups` (the print view opens a popup) and a Permissions-Policy that allows only `geolocation=(self)` and denies camera, microphone, payment, usb, bluetooth, serial, hid, accelerometer, gyroscope, magnetometer, display-capture and browsing-topics. `continent-app/tests/securityHeaders.test.mjs` pins all of it, including that connect-src holds no websocket host and every wildcard host is on a reviewed list. Pages Functions validate every query string in `functions/_lib/guard.js` (lat and lon plain decimals; IATA codes and a real date 0 to 330 days ahead; Ask lists bounded), answer 405 with `Allow` to other methods, and refuse with `{"error": code}` only. A per-address limit applies to `/api/flights` (20 a minute, on a cache miss), `/api/forecast` (60), `/api/ask` (60) and `/api/ask/answer` (8); it asks the endpoint's Workers Rate Limiting binding (`RL_ASK` for ask and answer, `RL_FLIGHTS`, `RL_STAYS`, `RL_FORECAST`, not declared: Pages refuses `[[ratelimits]]` in `wrangler.toml`, so on Pages these bindings are absent and the durable layer is a Cloudflare WAF rate limiting rule on `/api/` (owner step T1079-a, `docs/owner/cloudflare.md`); the lookup stays for a host that has them), then the older shared `RATE_LIMIT` binding, and always keeps a per-isolate window as the fallback when a binding is absent or fails (T1157). Edge Functions are wrapped by `supabase/functions/_shared/http.mjs` `withCors`: only the app origins (production, Pages previews, localhost, plus `ALLOWED_ORIGINS`) get an Allow-Origin, a body is read with a byte cap (4 KB billing, 8 KB checkout, 64 KB notify, 400 KB plan-day and suggest-city, 9 MB parse-booking; 413 beyond) and no response carries a Stripe or database message. The Stripe webhook verifies the signature on the raw body first and grants keyed on the session or invoice id. Owner steps: `docs/owner/web-hardening.md`.
- **AI guard (T1117, C8):** every model call goes through `supabase/functions/_shared/aiGuard.mjs` (copied to `continent-app/functions/_lib/aiGuard.js` for Ask; `tests/aiGuard.test.mjs` fails when the copies differ). Input: `scanInjection` (16 rule families, folded for accents, look-alike letters, invisible characters, leetspeak and spaced letters) and `scrubData`, which drops the injected sentences of a field. Ask refuses an injected question with `400 unsafe` before any Neurons are booked and withholds an injected note; plan-day scrubs the wish, the refine request, previous stops, named places and the client-sent deck (an injected city is `400 bad_dest`), parse-booking the pasted, fetched and text-file input and the trip stops, all before the cache key and the quota. Data is fenced between per-call `<<<DATA nonce LABEL>>>` markers; `systemRules(nonce)` (with the canary `cg-k7q2-ward`) goes in Gemini `systemInstruction` and the Workers AI system message. Output: `guardPlanOutput` rejects a plan that is not `{summary, stops[]}` and drops a mistyped stop; `repairText` strips URLs, Markdown links, HTML, e-mail addresses and `+`/`00` phone numbers, and empties a field with a prompt leak (a six-word run of the system text), the canary, chat-template tokens or an echoed injection; parse-booking with text-only input clears a link or code not in that text. The Ask stream is released sentence by sentence through `makeStreamGuard` (a severe sentence ends it, `guard: withdrawn` on `event: done`; cut at 2,400 characters; only what was shown is cached, under a key with `GUARD_VERSION`). Cached rows (`ai_plan_cache`, Ask KV) pass the same payload check; an off-schema row is a miss. Limits in `LIMITS` (plan-day prompt 60,000 characters, parse-booking 80,000, model output 64 KB). `meta.guard` on plan-day and parse-booking answers lists what was scrubbed or repaired. Attack set: `evals/injection/attacks.json` (75 attacks with stubbed outputs since T1137: 22 Ask, 15 plan-day, 14 suggest-city, 13 parse-booking, 11 pipeline; plus a benign set), run by the `ai-guard` workflow and `npm test`; live pass: `continent-app/scripts/ai/redteam_live.mjs` (owner). OWASP LLM map: `docs/security/threat-model.md` section 12. suggest-city is guarded since T1137 (`guardCityInput`, `guardCityOutput`, `guardCityPayload`). **Since T1206:** `scrubData` cuts sentences only at `.`, `!` or `?` followed by a space or the end, or at a line break (`sentencesOf`), so the dot of a domain no longer ends a sentence and the tail of an injected URL goes with it (attack city-04); a hit sentence with no end inside it (a booking pasted on one line) keeps only its clean head, cut back to a space (`cleanHead`). `scrubPii` then takes e-mail addresses, `+`/`00` phone numbers, IBANs (mod 97 check) and 15 or 16 digit card numbers (Luhn) out of plan-day's wish and refine text, suggest-city's wish and parse-booking's texts, as `[email]`, `[phone]`, `[iban]`, `[card]` (`pii` in the guard result; booking codes, dates and prices stay). `repairText` and the Ask stream turn em and en dashes into house style (`fixDashes`, the rules of the app's `stripDashes`; issue `dash`). `houseStyleIssues` reports PRODUCT.md's banned words in a model text; nothing acts on it yet. suggest-city prompt v2 fences the wish and the client-sent deck as `WISH` and `CANDIDATES` data blocks. `continent-app/scripts/ai/test_edge_exec.mjs` (the three Edge Functions' real `index.ts` against a stub Supabase and Gemini, 145 checks) runs in the `ai-guard` workflow; `redteam_live.mjs` replays the suggest-city and pipeline attacks too and has `--dry-run`.
- **AI gateway (T1137, E3):** every model call goes through one model-access module: `supabase/functions/_shared/aiModels.mjs` for plan-day, suggest-city, parse-booking and (as the byte-identical copy `continent-app/functions/_lib/aiModels.js`) Ask; `pipeline/ai_gateway.py` for the batch jobs (`rewrite_intros.py` feature `intros`, `parking_check.py` `parking`, `ask_lexicon.py --ollama` `lexicon`, `Trips/carta-unified/carta-unified/pipeline/generate_trip.py` `trips`). `continent-app/tests/aiGateway.test.mjs` greps every code folder for a provider endpoint, a Workers AI `AI.run`, an OpenAI-style or Ollama path, an AI SDK or the Claude API outside those modules and fails on any (two stub harnesses in `scripts/ai/` are exempt). **Config:** defaults in `AI_FEATURES` (JS) and `FEATURES` (Python): Ask on `workers-ai` (`@cf/qwen/qwen3-30b-a3b-fp8`, then `@cf/meta/llama-3.2-3b-instruct`), the three Edge Functions and the batch jobs on `gemini`, the lexicon on local `ollama`. `AI_<FEATURE>_PROVIDER` (`gemini`, `workers-ai`, `openai` for any OpenAI-compatible API such as Scaleway, OVHcloud, Mistral or llama.cpp on the box, plus `ollama` in Python), `AI_<FEATURE>_MODELS` and `AI_<FEATURE>_BASE_URL` switch it with no code change (`<FEATURE>` is `PLAN_DAY`, `SUGGEST_CITY`, `PARSE_BOOKING`, `ASK`, `INTROS`, `PARKING`, `TRIPS`, `LEXICON`). Keys: `GEMINI_API_KEY`; `CF_ACCOUNT_ID` and `CF_AI_TOKEN` for Workers AI outside the Pages binding; `AI_OPENAI_API_KEY`. A Gemini chain keeps its cache key; another provider prefixes it (`chainKey`). Anything naming Anthropic or Claude is refused as `config`. Live search and inline files need Gemini (`supportsSearch`, `supportsFiles`): plan-day and suggest-city treat another provider as grounding off. **Failure rules, the same everywhere:** one time budget per call (plan-day 80 s, first try 40 s; suggest-city 80 s, 45 s; parse-booking 90 s, 60 s; Ask 20 s, 12 s; batch jobs 600 s to 1,500 s); 429 and 404 fall over (batch jobs wait 30 s and retry once first); a 5xx or a dropped connection is retried once, then falls over; a timeout falls over; any other 4xx stops. Refusal shape `{ code, status }` with `AI_CODES`: `no_ai` and `config` 503, `unsafe` and `too_big` 400, `ai_timeout` 504, `ai_error` 502 (the provider's status in `status` of the body), `global_cap` 429, `ai_bad_output` 502. Input cap per feature (`maxPromptChars`), output cap 64 KB (`ai_bad_output`, `too_long`). The Python gateway also screens the harvested text a job passes (`screen`) with aiGuard's 16 rule families (an injected Wikivoyage extract is left out of the intros prompt; an injected place name is `unsafe` and skipped) and rejects an answer with a prompt leak, chat-template tokens, the canary or a turned model; its scanner is kept equal to aiGuard's by a parity test over the whole attack set. **Batch mode (T1206):** `Gateway.batch(items, ...)` sends many calls of one Gemini job as one Gemini Batch Mode job (half price, answered within 24 hours) on the chain's first model, with the same prompt cap, injection screen and output check per item, polling every `poll_s` (60 s) for at most `max_wait_s` (26 hours); it returns one `AIResult` or `AIRefusal` per key and one event per item. Coded against a fake transport; not yet run live and no job uses it. Tests: `continent-app/tests/aiGateway.test.mjs`, `tests/test_ai_gateway.py`; CI: `.github/workflows/ai-guard.yml`.
- **Model strategy (T1138, E7):** which model each AI feature uses, what it costs and when to switch: `continent-app/config/ai_models.json` (options with prices, tokens per call, cost per 1,000 calls, the eval score or the owner run that measures it, and `switch.triggers`), explained in `docs/ai/model-strategy.md`. Cost per 1,000 calls = (input tokens x input price + output tokens x output price) / 1,000 in EUR (USD at 0.87, thinking models plus 2,000 output tokens); on the box, CPU seconds at 420 prompt and 20 generation tokens a second times 1.6 for two slots, at the CAX41 hourly price. Triggers: `mau`, `cost_eur_per_day` over a window, `quality_drop_points` (more than 2 points under the recorded score moves a feature back one step), grounded searches a month, price changes; reviewed monthly. **The box provider:** `pipeline/ai_gateway.py` provider `box` is llama.cpp's `llama-server` on the build box (OpenAI-compatible, `AI_BOX_BASE_URL`, default `http://localhost:8080/v1`, model `BOX_MODEL` `qwen3-30b-a3b-q4_k_m`, no key). A batch job selects it with `AI_<JOB>_PROVIDER=box` only when it is in `BOX_PASSED` (its eval score on the box model, mirrored in the config's `box_passed`); otherwise `config`/`box_not_passed`, except for the eval run itself (`AI_BOX_EVAL_RUN=1`). `parking` never runs there (`BOX_NEVER`, it needs Google Search). On the box the budget is 3,600 s with 1,200 s a try, no rate floor and no 429 wait. Planned jobs `tagging`, `summaries` and `blog` have gateway entries on Gemini. Live features are not in the Python gateway, so the box cannot reach them. `BOX_PASSED` is empty today. **Checking the triggers (T1206):** `node continent-app/scripts/ai/check_switch_triggers.mjs --input <month.json>` reads one JSON file (the output of `admin_ai_calls_weekly(8)` as `weekly`, K12's monthly users as `mau`, optional `groundedSearchesPerMonth`), turns each feature's `costUsd` into EUR a day over the weeks given (at most 56 days, so a 60 day trigger says it was checked on fewer days) and prints each trigger as fired, not fired, no data (a missing number is never a zero) or manual (price changes, quality drops). It switches nothing. **Recording plans (T1206):** `continent-app/scripts/eval/plan-day/record.mjs` sends the 20 plan-day eval cases to a locally served plan-day (started with the `AI_PLAN_DAY_PROVIDER` under test) and writes the file `run.mjs plan-day --plans` scores; it refuses a hosted `*.supabase.co` URL without `--allow-remote`. Tests: `tests/test_ai_model_strategy.py`, `continent-app/tests/aiSwitchTriggers.test.mjs`, `continent-app/tests/planDayRecord.test.mjs`.
- **Prompt registry (T1140, E5):** every prompt a model gets lives in a versioned file, not in code. `prompts/registry.json` names each prompt (id), its current version and file, the sha256 of its text, where it runs, the `run.mjs` eval that guards it (`eval`, with `scoreKey` when a metric other than the headline scores it) and its last score (`lastScore`, recorded for that version), or the other guard when no `run.mjs` eval exists (`guard`). 15 prompts: `security-rules` (aiGuard `systemRules`, in every system slot), `ask` (system prompt, the server and on-device user prompts; eval `ask`), `plan-day` (eval `plan-day`), `suggest-city`, `parse-booking` (each with its Gemini response schema as the `schema` fragment), `eval-judge` (the plan-day judge's rubric and framing; eval `plan-day`, scored by `kappa.judge_vs_rules`), the pipeline's `intros`, `parking`, `lexicon` and `trips-shared` (the Trips generator's retry line and older-notes lead-in), and the Trips generator's own pass prompts `trips-skeleton`, `trips-prose`, `trips-numbers`, `trips-critic` and `trips-packing`, registered where they are (`Trips/carta-unified/carta-unified/pipeline/prompts/k*.md`, format `trips-header`) because the golden set hashes them there. **File format** (`prompts/<id>/v<N>.md`, parsed by `scripts/prompts/lib.mjs` and its Python twin `pipeline/prompt_registry.py`): front matter `id` and `version`, free Markdown (purpose, callers, changelog), then fragments: a `### <name>` line, a `~~~` line, the text, a `~~~` line. Only fragments reach a model and only they are hashed (name order, each name NUL text NUL); carriage returns are dropped on read. `{{name}}` slots are filled in one pass (a traveller's text holding `{{x}}` is not filled again); a missing slot or fragment throws. Code keeps only the choice of lines (which rule applies to which answer) and data formatting (JSON of the deck, `[n]` note numbers, `- ` bullets of failed checks). **Loading:** the Edge Functions, Ask's Pages Function and the app import a generated module, `supabase/functions/_shared/prompts.js`, with a byte-identical copy `continent-app/functions/_lib/prompts.js` (`node scripts/prompts/registry.mjs build` writes both): plain imports, so `supabase functions deploy` bundles it into each function's module graph like `_shared/aiGuard.mjs`, and the Pages Functions build (esbuild) and Vite bundle it like any module; one plain object per prompt, so a bundle keeps only the prompts it imports (Ask's answer function carries `ask` and `security-rules`; the app's AskChat chunk only `ask`). The builders are `supabase/functions/<fn>/prompt.mjs` (plain JS, so the Node tests run the code that ships); Node scripts read the files (`loadPrompt` in `lib.mjs`); the pipeline reads them through `prompt_registry.prompt(id).text(name, **slots)`. **Rules:** a committed version never changes its fragments; a change is `node scripts/prompts/registry.mjs bump <id>` (copies `v<N>.md` to `v<N+1>.md` and points the registry at it), the edit, then `record <id>` (hashes the new version, runs its eval through `continent-app/scripts/eval/run.mjs --check`, writes `lastScore`) and `build`. `registry.mjs check` fails when a file's hash differs from the registry (text changed without a bump), the generated module is stale or its copies differ, and with `--base <ref>` when a file that exists at the base changed its text, an id jumped more than one version or kept its old file, or a bumped version has no score; a bumped prompt's eval runs (offline evals only; `--no-eval` skips). `record` refuses a judge score (a `scoreKey` of `kappa.*`) when the judge verdicts were made on another rubric than the current one (`judge.verdicts_rubric_sha` against `judge.rubric_sha` in the plan-day result): rerun the judge first (T1206, row T1140-d). Since T1206 `security-rules` is guarded by the eval `injection`, `suggest-city` and `parse-booking` by their own evals, and `trips-shared` and the five Trips pass prompts by `trips-golden`; `intros`, `parking`, `lexicon`, `judge-text`, `blog-intro`, `backtranslate` and `photo-check` keep a named `guard`. `trips-shared` v2 also holds the five field descriptions of the Trips generator's Gemini response schemas (`schema.*` fragments; the schemas are byte-identical, `tests/test_prompt_registry.py` pins their hashes). `check --seed-edit` edits plan-day's current version in place in a copy and must fail. **The rename (K1, 2026-11-26):** `security-rules` v2, `ask` v2, `plan-day` v2, `suggest-city` v3 and `parse-booking` v2 change only the word Carta to Viantra; the byte-identical tests compare them with the golden outputs with that one word swapped (`k1` in the tests). `ask-docs`, `eval-judge`, `truth-judge` and the pipeline prompts still say Carta: they are internal, and `eval-judge`'s rubric hash pins the judge verdicts. **Proof that nothing changed:** `prompts/_golden/js.json` and `py.json` hold the outputs of the pre-registry code at commit 55a09c9c01 over 126 JS and 12 Python inputs that reach every branch (`scripts/prompts/capture-golden.mjs`, `capture_golden.py` regenerate them from any commit); the tests want the same bytes. Tests: `continent-app/tests/promptRegistry.test.mjs` (byte-identical, no eight-word run of any registry prompt in a code file outside comments, no long prompt-shaped literal, the bump rules), `tests/test_prompt_registry.py` (byte-identical pipeline prompts, hash parity with the JS side); CI: `.github/workflows/prompts.yml` (fetch depth 0, base is the pull request's base or the push's previous commit). The golden-set workflow's sparse checkout carries `pipeline/prompt_registry.py` and `prompts/trips-shared`.
- **Prerender:** `scripts/prerender/build.mjs` reads the wire and writes one HTML page per indexable path (country, section, dest, cost, days, trail, cycle, tour, beach, lake, mountain, region, trip, journey, receipt) into R2, with a manifest, canonicals and an optional share card. The one Pages Function `functions/[[path]].js` serves them for routes in `public/_routes.json`, keeps the shell's CSP and security headers, refuses to serve without a CSP, and falls through to the static app on any miss.
- **SEO:** titles, descriptions, JSON-LD, canonicals, hreflang across six languages and sitemaps are set out in `archive/execution-2026-11-11:archive/docs-2026-11/SEO.md`. Since T1212 the prerender writes destination, trip and journey pages in nl, de, fr, es and it (8,070 per language), noindex until their native review; see Languages.
- **Indexable and the quality bar (T1076, K2):** every prerendered page carries a canonical. A page is indexable only when it clears two gates. The page floor (`prerender/floor.mjs`: title, coordinates, a licensed image, three facts) and the quality bar (`prerender/quality.mjs`, from the research file's "Page quality gate"). The bar for a **place**: a licensed photo, an intro of at least 120 words (`PLACE_MIN_WORDS`), a bed price and a food price, twelve months of climate, a rating, and at least five internal links (`PLACE_MIN_LINKS`). The bar for a **trail**: a licensed photo, at least 60 words of prose (`TRAIL_MIN_WORDS`), length, climb, difficulty, a bounding box for the map, a destination page that links to it, and a season. A page below either gate is still written, with `<meta name="robots" content="noindex,follow">` (and the Pages Function adds `x-robots-tag: noindex, follow`), and stays out of the sitemap. T1113 adds the bars for the other kinds. A **beach, lake or mountain**: a licensed photo, 60 words of page prose (`LAYER_MIN_WORDS`), the layer's seasonal or measured fact (beach: bathing water class; lake: swim season or swimming; mountain: snow-free season; the wire has no twelve-month series for them), a parent place (the Nearest town fact, which links to a destination page), a Viantra score and three internal links (`LAYER_MIN_LINKS`). A **cycling route**: a licensed wire photo, 60 words, distance, climb, a score and three links. A **trip**: at least one stop that links to a destination page, a cost per day, a season and four internal links. **Near-duplicate trips**: trips of one country that visit the same set of towns (any nights, pace or order) share one page, the best scored then the shortest id, and the others carry its canonical (`canonicalTrips`); they are not also noindex and the sitemap skips them as `canonical is another page`. Cost pages keep the floor alone. **Trail pages** now carry an "About this walk" paragraph written only from the measured fields the row has, and a "Places to stay near it" list of the destination pages whose dossier links the trail (`trailAbout`, `placesOfTrail`); the bar and the sitemap are unchanged for trails. There is no wire key: `indexable` and the per-test `bar` result live in `_manifest.json`, so a page promotes itself on the next prerender when its data clears the bar. Today no trail passes because the wire image has no licence field; `bar_headroom.trail.okIfPhotoLicensed` in the manifest says how many would pass with one.
- **Sitemaps:** `/sitemap.xml` is an index over one file per page type (site, countries and other hubs, destinations, costs, trails, cycling, beaches, lakes, mountains, trips, journeys), so Search Console reports indexation per type. Only indexable, self-canonical pages are listed; `_sitemap.json` counts what was left out and why (`below the page floor`, `below the quality bar`, `noindex`). Hubs (countries, section lists, NUTS2 regions, trip-length pages) are always indexed. Weekly Search Console review and the 30 percent pause rule: `docs/owner/search-console.md`.

**Data behind it.** `dist/` (app shell), `dist-data/` (R2 data), `dist-prerender/` (about 32,000 files, deleted after upload).

**Where it lives.** `continent-app/scripts/build-pages.mjs`, `continent-app/scripts/r2/` (stage-data.mjs, push-data.mjs, verify-data.mjs, data-cors.json), `continent-app/scripts/prerender/`, `continent-app/functions/[[path]].js`, `continent-app/wrangler.toml`, `continent-app/public/_headers`, `continent-app/public/_routes.json`. Docs: `archive/execution-2026-11-11:archive/docs-2026-11/SEO.md`, `archive/execution-2026-11-11:archive/docs-2026-11/BACKUP.md`.

**Limits.** The full build needs about 1.3 GB free disk (CLAUDE.md). Per-deploy hash URLs cannot read R2 because of CORS (build-pages.mjs comment). Ask Viantra's index is not in git and must exist before the build (T551-a).

### The build box (Hetzner scheduled runs)

**What it does.** A small always-on Linux server runs the pipeline every week, rebuilds the wire, pushes data to R2 and can deploy the site itself. It also runs the late flight sweep. Heavy jobs go to short-lived larger servers.

**How it works.**
- Server: CAX11 (arm64, 2 vCPU, 4 GB RAM, 40 GB disk, EUR 5.99 a month), or CX23 x86 when ARM is out of stock (`CARTA_SERVER_TYPE=cx23`, EUR 6.64). Set up by `provision.sh` and `cloud-init.yaml`: key-only SSH, firewall with port 22 only, unattended security upgrades, pinned and checksum-checked tools. The `anthropic` package is filtered out.
- Schedule (systemd, since T1107 every task in a tier; the table is `infra/hetzner/cron/schedule.py`): `carta-weekly.timer` Monday 09:00, `carta-monthly.timer` the first Saturday of the month 03:00, `carta-quarterly.timer` the third Saturday of January, April, July and October 03:00, all Europe/Brussels and `Persistent=true`. Each unit sets `CARTA_TIER`, passed as `--max-cadence`, so a run also takes the faster tiers' due tasks (a quarterly run is a full run). `after` tasks run in the run that runs what they follow, so never in a weekly run. The ten `backfill` tasks stay manual, each with its written reason in `schedule.py`'s `MANUAL` (several are null-risk patch writers, T261). `python infra/hetzner/cron/schedule.py --dry-run --check` prints every task in its tier and exits 1 when a task is in no tier or a unit disagrees with the table; `tests/test_box_schedule.py` enforces both. Timeouts 48, 84 and 120 hours. `carta-reboot.timer` Sunday 04:00, skipped while any tier's run (or one waiting for the lock) or the lock is live, and while a hand-started follow-up job (`carta-chain*`, `carta-famous-*`, `carta-catchup-*`, all transient `systemd-run` units a reboot would delete) is active.
- Cadence slack (`CADENCE_SLACK_DAYS` in `run_pipeline.py`): a task is due once its interval less 1.5 days (weekly), 4 (monthly) or 10 (quarterly) has passed, because `last_success` is stamped at the end of a task while the timers fire on fixed days (28 days between two first Saturdays, 84 at the shortest between two third Saturdays of a quarter). Before T1107 a weekly task that finished at 11:00 was not due at the next Monday's 09:00 and ran every other week.
- `weekly.sh` runs `run_pipeline.sh` only when `CARTA_PIPELINE_ENABLED=1`. It first takes `logs/carta-run.lock`, waiting up to `CARTA_LOCK_WAIT` (6 h weekly, 36 h monthly and quarterly) for another run, so the code update never resets the checkout under a running pipeline; a run that cannot get the lock exits 75 and its tasks stay due. Then: venv re-sync, R2 pull of the master (and, in a quarterly run, the beach, mountain, lake, region and overlay caches), `run_pipeline.py` at the `CARTA_TIER` ceiling (`CARTA_MAX_CADENCE` for a hand run), encrypted dumps, pushes, and the R2 data upload. Disk on the 38 GB root disk: the dumps are written to `CARTA_DUMP_DIR` (default `$CARTA_ARCHIVE_OUT/dumps`; the box uses the lab volume) and deleted locally once `push.py` has copied them to R2 (a trailslab dump is about 5 GB); before the update `weekly.sh` prunes the clone's git objects once `.git` passes 2 GB.
- Overpass from the box (H9, 2026-11-13): overpass-api.de refuses the box's IPv4 addresses and drops one of its IPv6 addresses; the other IPv6 address answers, and maps.mail.ru answers over IPv4. Every Overpass call goes through `pipeline/beaches/sources.py` (`request`, `overpass`, or `sources.urlopen` in `harvest_parking.py`, `harvest_protected_areas_osm.py` and `lakes/lake_outlines.py`): each address gets `CONNECT_TIMEOUT` = 12 s to accept (the read keeps its long timeout), an address that failed is tried last for the rest of the process, and a host where no address connected `BENCH_AFTER` = 2 times in a row is benched for `BENCH_SECONDS` = 1800, so its requests fail at once and a harvest ends and resumes next run instead of hammering it. `CARTA_CONNECT_TIMEOUT` and `CARTA_BENCH_SECONDS` override the two numbers. Before, one urllib timeout covered connect and read, and the lakes harvest spent 48 hours on 45 of 94 batches.
- Status after every run (T1107): `infra/hetzner/cax11/push_status.py` writes the wire freshness report (`scripts/freshness_report.py`, T1099) and a `last_run.json` (tier, exit, start, end, commit) to `logs/status/`, and copies them with `logs/pipeline_state.json` and `data/derived/freshness_report.json` to `r2:carta/status/` (plus one `status/runs/<stamp>-<tier>.json` per run). Good and failed runs alike: no box pulls `status/`; `archive/state/` still moves only with the master after a good run.
- Since T992 to T996: old raw downloads are pruned, `npm ci` reruns when packages change, the box pulls code itself, and with `CARTA_DEPLOY=1` it deploys `dist/` to Pages after a data publish.
- Late flight sweep: `carta-late-sweep.service` runs `continent-app/workers/late-sweep/run.mjs` for weeks 27 to 45; `carta-late-fill.service` did the one-time fill.
- On-demand workers: CAX41 at EUR 0.056 an hour, and a CPX42 trailslab worker every 28 days (about EUR 0.65 a run, unverified).

**Data behind it.** Pulls `app_data/app_data.json` and `data/history` from R2; writes the wire and pushes to R2. Ordered steps in `infra/hetzner/cax11/weekly_tasks.txt`.

**Where it lives.** `infra/hetzner/README.md`, `infra/hetzner/cax11/` (provision.sh, cloud-init.yaml, run_pipeline.sh, weekly.sh, verify.sh, verify_tasks.sh, weekly_tasks.txt), `infra/hetzner/cax41/`, `infra/hetzner/cron/`, `infra/hetzner/jobs/`, `scripts/stays_scrape_task.ps1`, `run_pipeline.bat`. Owner steps: `docs/owner/hetzner-box.md`.

**No laptop-only steps (T1161, H10).** Each step that needed the owner's laptop has a box or worker path, switched on by a line in `~/.config/carta/env`:
- Ask Viantra index: `run_pipeline.sh` installs model2vec into the venv (`CARTA_BOX_ML=ask`, the default), so the `ask_index` task stops skipping on the box.
- Guided search: the new `guided_search` task (`after` the dossier and the nature layers, like `ask_index`) runs `pipeline/guided_search_layer.py`. Its sentence-transformers needs huggingface-hub below 1.0 while model2vec 0.10.0 needs 2.x, so with `CARTA_BOX_ML=all` it gets its own venv (`~/venv-guided`, CPU torch from the PyTorch index, about 1 GB) and runs on `CARTA_GUIDED_PY`. Without it the task skips and the last `guided.json` stays.
- Stays scrape: `carta-stays-scrape.timer` (00:05 nightly) runs `infra/hetzner/cax11/stays_scrape.sh`, the Linux twin of `scripts/stays_scrape.bat`: only with `CARTA_STAYS_SCRAPE=1`, only in March and September, Hostelworld on the box, Booking only on a host whose own address is residential (`CARTA_STAYS_BOOKING_EGRESS=residential`, an always-on home device), headed in Xvfb. It takes the pipeline lock without waiting and uploads the journal with the laptop's rules (never fewer rows, a dated backup) through rclone.
- Trip promotion: `CARTA_TRAILSLAB_PROMOTE=1` passes `promote` to the trailslab worker job, which lists the approved ids, exports without `--no-promote`, and replaces the difficulty gate's fixed row set with `trailslab_worker.py rows-check` (no live row may go; every new row must be an approved id), on the worker and again on the box.
- Trails lab dump: `infra/hetzner/cax41/trailslab_dump.sh push` dumps a running lab, encrypts it to the owner and worker keys, checks both recipients and uploads to `archive/db/trailslab/` (never overwriting); `restore` puts the newest one into an empty lab. The lab itself moves to the box with T1182 (below).

**The trails lab on the box (T1182, D24).** With `CARTA_TRAILSLAB_HOME=box` in `~/.config/carta/env`, the lab lives on the box: `tools/trailslab/box/lab.sh` runs the same image as the laptop (`docker-compose.yml` plus the override `box/docker-compose.box.yml`) with its data on a Hetzner Volume (`TRAILSLAB_DATA_DIR`), loopback only on 5433, a real password, no initdb scripts (the R2 dump brings the schema; `lab.sh init-schema` for a lab with no dump), memory capped at 1.5 GB and Postgres tuned for the 4 GB CAX11 (shared_buffers 384MB, work_mem 16MB, max_connections 20), `restart: unless-stopped`. The `trails_*` tasks reach it through the `TRAILSLAB_*` names, and their guard names `lab.sh up` when it is down. The `trailslab_worker` task stands down in box mode, because the worker would restore a dump without the box's reviews. `lab.sh push` and `restore` wrap `trailslab_dump.sh` and keep a sync stamp (the newest `trip_reviews` id at the last push or restore, beside the data directory): a restore over reviews newer than the stamp is refused without `--force`. The review app runs as two units started only while a curator reviews (`lab.sh review on`): the API on 127.0.0.1:8011 and `vite preview` of the built UI on 127.0.0.1:4174, which proxies `/api`; the owner reaches it through `ssh -L` (`lab.sh tunnel`). The API applies its two startup migrations (`03_trip_descriptions.sql`, `04_trip_reviews.sql`) only when a catalogue check finds something missing, and then under a 5 s `lock_timeout`, so starting it during a trails run neither waits on nor blocks the pipeline (T1222). Tasks that need more than the lab (Geofabrik extracts, DEM tiles, BRouter, Overpass, Commons) keep their own guards. Runbook: `docs/runbooks/build-box.md`, "The trails lab on the box".

**Database backups (T1159, H5).** `carta-backup.timer` (01:30 Brussels daily) runs `ops/backup_nightly.sh`: gpg-encrypted `pg_dump -Fc` of Supabase `public` to `r2:carta/archive/db/supabase-nightly/`, 30 days retention (`CARTA_BACKUP_RETENTION_DAYS`, plus the `archive/db/` lifecycle rule). `ops/restore_drill.sh` restores the newest one into a scratch Postgres and times it. Runbook: `docs/runbooks/backup-restore.md`.

**Limits.** Hetzner backups are off; the box holds nothing not in git or R2. An IPv6-only box cannot work (README section). The raw mirror writes about 5.3 GB against a 40 GB disk.

### CI and checks

**What it does.** A set of GitHub workflows checks data, security and design rules on every push to the GitHub repository, and one checks uptime every 15 minutes. Locally, `npm run ci` runs the full app chain.

**How it works.**
- `npm test` includes the css-routes proof (T1162, H11): `tests/cssRoutes.gate.test.mjs` runs the fast build into a temp folder and `css-routes.mjs --check` on it, about 12 s, so CI's `npm test` step fails on a route rule that could change a screen. `CARTA_SKIP_CSS_ROUTES=1` skips it for a quick local loop.
- Worktrees (T1162, H11): `node scripts/worktree.mjs add <slug> [--link-node-modules]` and `remove <slug> [--force]`. Remove unlinks every directory link (a junction on Windows) on its own, checks each target kept its entries, and only then runs `git worktree remove` and `git worktree prune`; it refuses the main checkout. Folder: `CARTA_WT`, else `C:/Users/Gebruiker/Documents/Portfolio/wt` on Windows and `../wt` elsewhere.
- `PYTHONUTF8=1` (T1162, H11): `run_pipeline.bat`, `scripts/stays_scrape.bat` and every child `run_pipeline.py` starts (`run_cmd`) run Python in UTF-8 mode, so `open()` without an encoding uses UTF-8, not cp1252.
- `npm run ci` (continent-app/package.json): `lint`, `test` (node unit tests, 168 files in `tests/`), `verify` (affiliate, Omio, paywall checks), `ci:routes`, `ci:contract`, `build`, `ci:css-routes`, `ci:smoke`, `build:pages`. Also `test:browser` and `test:quota` (plan tiers, global cap, AI quota, passes).
- GitHub workflows in `.github/workflows/`:
  - `ci.yml` (T1057, every push and pull request): app `npm ci`, `npm run lint` (errors fail, warnings do not), `npm test`, the fast build; Python ruff on the error rules `E9,F63,F7,F82` (the whole repo passes), pytest with the IDs in `tests/quarantine.txt` deselected (58 on 2026-11-05; the list may only shrink, T1057-a), and the entry-point check. Actions are pinned to commit SHAs. mypy is not run: no config yet.
  - `schema-contract.yml`: `check-contract.mjs` plus database checks.
  - `rls-policies.yml` and `admin-rpc-security.yml`: row level security and admin RPCs against a throwaway Postgres. Since T1087 `test_rls_policies.mjs` also asserts that every SECURITY DEFINER function in every non-system schema (120 on 2026-11-05, discovered from `pg_proc`) pins a `search_path` with no `$user` and no schema `anon` or `authenticated` may create in, with two planted controls that must be caught.
  - `admin-harnesses.yml` (T1087, C4; migrations, `schema.sql`, `continent-app/scripts/admin/`, `src/planner/`): the other 14 per-migration harnesses in `continent-app/scripts/admin/` through `run_harnesses.mjs`, on one Postgres 18 service container, in sequence. A harness that exits non-zero or prints `SKIPPED` fails the job. Run all 16 locally with `PGPORT=<port> node continent-app/scripts/admin/run_harnesses.mjs`.
  - `secret-scan.yml`: secret scan, `npm ci`, lint and build.
  - `design-lint.yml`: `scripts/ci/design-lint.mjs`.
  - `golden-set.yml`, `rating-tests.yml`, `coverage-contract.yml`, `trip-validator.yml`, `data-licences.yml`: pipeline data checks.
  - `uptime.yml`: cron `*/15 * * * *`, `scripts/monitor/check.py`.
  - `supply-chain.yml` (T1080, T1088, C6; pull requests touching a lockfile or requirements file, Mondays 05:17 UTC, manual): gates, all fail the build: `npm audit --omit=dev --audit-level=critical` and `npm audit --audit-level=high` (whole tree) in `continent-app`, `npm audit --audit-level=high` in `tools/trailslab/review`, `pip-audit` of `constraints.txt` (any advisory), and OSV-Scanner on both lockfiles and `constraints.txt`. `pip-audit` of `requirements-ml.txt` stays report only (its huggingface-hub range cannot be audited). On tags (`v*`, `prod-*`), releases and manual runs it also builds CycloneDX SBOMs with `scripts/ci/sbom.sh` (npx and pip in CI only) and uploads them as the artifact `sbom-<sha>`.
  - `.github/dependabot.yml` (T1080): weekly npm (`continent-app`, `tools/trailslab/review`), pip (root, `infra/hetzner/jobs`) and github-actions updates, minor and patch grouped, 2 to 3 open PRs per ecosystem. Dependabot, not Renovate: no app install.
  - Every workflow action is pinned to a full commit SHA with the tag in a trailing comment, and every workflow declares `permissions: contents: read` (T1080). The app installs with `npm ci`, so the lockfile is enforced.

**Data behind it.** `public/app_data.json`, fixtures under `continent-app/scripts/ci/`, pipeline golden sets.

**Where it lives.** `.github/workflows/`, `continent-app/package.json`, `continent-app/scripts/ci/`, `continent-app/tests/`, `tests/test_*.py`.

**Limits.** `npm run ci` (verify, routes, smoke, `build:pages`) still runs only by hand. 58 Python tests are quarantined because they fail on today's data (T1057-a). `coverage-contract.yml` is red until `reports/coverage_contract.json` is generated on the build box and committed (T1057-b). Branch protection on `main` is an owner setting (T1057-c).

---

### Secrets and owner accounts

**What it does.** Lists every secret Viantra depends on and every owner account that can reach production, with where each lives, what reads it and what a leak would cost. Names only, never values.

**How it works.** `docs/security/SECRETS.md` is the inventory (T1059, ROADMAP C2), built from the workflows, the Edge Functions, the Workers, the `wrangler.toml` files and the example env files, plus a search of all git history for secret-shaped strings (none found). `secret-scan.yml` guards the tree and the built bundle. The owner's rotation and MFA order is `docs/owner/secrets-rotation.md`.

**Data behind it.** None; it is a document. Secrets live in Supabase secrets, Cloudflare (Pages env, Worker secrets), GitHub secrets, the Hetzner box `.env` and the laptop `.env` files, which git ignores.

**Where it lives.** `docs/security/SECRETS.md`, `.github/workflows/secret-scan.yml`, `src/ingestion/CREDENTIALS.md` (how to get each data source key).

**Limits.** Rotation dates are mostly not recorded yet. The leaked R2 admin token (T291-b) is not rolled. Cloudflare, R2 and Resend keys have no fixed shape, so the scan cannot catch them.

---

### Waitlist and newsletter (double opt-in)

Built in T1110 (ROADMAP K3). A short form (`src/components/WaitlistForm.jsx`, shown on the Home page after the closing question) posts one e-mail address to the `waitlist` Edge Function (`supabase/functions/waitlist`). The address is stored lower-cased and unconfirmed in `waitlist_signups` (migration 066, RLS on, no policy, no grant to the API roles) and a confirmation mail goes out through Resend. The mail holds a confirm link and an unsubscribe link, each an HMAC of action, address and expiry with `WAITLIST_SECRET` (`logic.mjs` `linkToken`). A confirm link lasts 7 days (`CONFIRM_TTL_MS`); an unsubscribe link never expires, and is also sent as `List-Unsubscribe` with the one-click POST. Clicking confirm sets `confirmed_at`; clicking unsubscribe sets `unsubscribed_at` (the row is kept so a later import cannot mail an address that opted out). The only way to read the list for use is `waitlist_audience()`: confirmed and not unsubscribed. A repeat sign-up within 10 minutes sends nothing; an already confirmed address gets the same "check your mail" answer as a new one, so the form cannot probe who is on the list. Signing up again after an unsubscribe starts over, unconfirmed. `waitlist_purge(days)` (minimum 7) deletes addresses never confirmed; nothing schedules it yet. The form copy is in English and Dutch (the other languages fall back to English). Without the three secrets the function stores and sends nothing and the form says it cannot sign up right now.

### Price alerts (double opt-in)

Built in T1205 (ROADMAP I17). Behind two flags, both off: the control shows only in a build with `VITE_PRICE_ALERTS=1` (`src/lib/priceAlerts.js` `alertsOn`; `?pricealerts` in a dev or seams build, `?pricealerts=mock` with alerts in memory), and the `price-alerts` Edge Function answers `{"code":"off"}` until `PRICE_ALERTS_ENABLED=1`.

- **Saving.** Under the destination page's price card (`src/components/PriceAlertControl.jsx`), a signed-in traveller picks the share the total must fall by: 5, 10 or 20 percent (`SHARES`, default 10), ticks a consent box that is never pre-ticked, and saves. `placeSpec` records the place, its country, the nights, the party, the bed tier and either the traveller's own first night (`start`) or the month of Viantra's dates; when the card priced a Viantra flight on the traveller's own dates it adds `fly` (home airport, destination airport, out and back days). The page saves through `price_alert_save` (migration 073), never by writing the table: it cannot set a baseline, a consent time or a fired time. Saving the same place again replaces the alert and re-arms it. At most 20 open alerts an account. An alert ends 90 days after saving or on its first travel date.
- **Double opt-in.** The first save records the consent request in `price_alert_consent` (language and wording version `alerts-v1`). If the account has not confirmed, the page asks the function (`{"job":"optin"}`) to send the one confirmation email (at most once in 10 minutes); it carries no price and no promotion. No alert email goes out before the link is clicked. Every alert email carries a one-click unsubscribe link and `List-Unsubscribe` with `List-Unsubscribe-Post` (RFC 8058); the unsubscribe stops every alert of the account, and saving a new alert asks for consent again. Links are an HMAC of action, account and expiry with `PRICE_ALERTS_LINK_SECRET`; a confirm link lasts 7 days, an unsubscribe link never expires and works with the flag off.
- **The check.** `pipeline/price_alerts.py` (run_pipeline task `price_alerts`, weekly, after `stays` in the table so a monthly run prices the new stays wire) asks the function for the open alerts (`{"job":"open"}`, header `x-alerts-secret`; confirmed and subscribed accounts only, no address or account id) and prices each with one formula: per stop and night the stays wire's month rate for the bed tier, times the units the party needs (a dorm bed each; a room per `stay.people_per_room` adults; a home per 4; one adult in a hotel at `single.hotel`), times the wire's `weekend` factor on a dated night in `stay.weekend_nights`; plus, with `fly`, the sweep's cheapest fare out and back on those days times the adults. A missing part (a tier the wire lacks, a day the sweep has not priced) skips the alert; it never fires on a guess. Totals go back as whole euros (`{"job":"check"}`), then `{"job":"purge"}`.
- **The rule.** `price_alert_record`: the first total is the baseline (`armed_at`). An alert fires when a later total is at or below `floor(baseline x (1 - share))`; `fired_at` is set in the same locked statement, so a retry or an overlapping run cannot mail twice, and a failed send releases it (`price_alert_release`). One email per alert, then it is done: the email says to save it again to watch the new price. The email names both totals, the date of the first check, and says the figure is Viantra's estimate, not a booking quote. `logic.mjs` `isDue` mirrors the rule and the node test keeps them equal.
- **Data.** `price_alert_purge()` deletes alerts 30 days after expiry or firing. Article 30 row 25. Tests: `continent-app/tests/priceAlerts.test.mjs`, `tests/test_price_alerts.py`, the 073 section of `scripts/admin/test_rls_policies.mjs`.

### Viantra MCP server

Built in T1155 (ROADMAP F7). `services/mcp/` is a local stdio server for MCP clients. It is read-only by design: no write tool, no secret, no network, no Claude API. It reads `continent-app/public` (override with `CARTA_DATA_DIR`) and prices with the app's own engine (`src/lib/price/priceDay.js`), so a figure matches Explore.

- `search_places`: filters `query` (city, country or blurb text, accent and case folded), `country` (ISO2 or name), `category`, `tier` (`airport` or `gem`); order is match rank (exact city, prefix, contains) then rating; `limit` default 10, at most `MAX_RESULTS` = 25 (`src/tools.js`).
- `place_facts`: one id. Day price uses `priceRequest({})`, the app default (two adults, entire place, easygoing, year average, per person per day), plus bed prices by tier and their capture date, meal costs, best months, crowding, up to 5 designations and 8 activities.
- `price_trip`: 1 to 10 stops of `{id, nights 1..60}`, `adults` 1..8, `children` 0..8, `stay` one of `STAY_TIERS`. Since T1215 it prices through `quoteTrip` (`lib/price/trip.js`), the one price source: beds and days per stop and the legs between stops (`start`, `legs_by` auto, public or car, `leg_modes` per hop); with `flights`, typed fares (`out_eur`, `back_eur`) or swept fares for a home airport `from`, read from `<data>/flights/<IATA>.json` (not in the shipped `public/`, T1215-f). Without `flights` the way there and home is left out and the result says so. Activities are not included. Parity test and eval: `services/mcp/tests/price_trip.test.mjs`, `tests/eval/price_trip.eval.json`. An unknown id is an error result; a stop the engine cannot price is listed under `unpriced_stops`, never counted as zero.
- `list_trips`: library trips from `journeys/journey/*.json` filtered by country code, trip type and maximum days; returns days, best months and the trip's own budget range. Saved traveller trips are not reachable.
- Output: every free-text field goes through `safeText` (`src/text.js`, which runs aiGuard `scrubData` and caps length). Library: `@modelcontextprotocol/sdk` 1.32.2 (pinned) and zod.
- Run `cd services/mcp && npm test`; CI is `.github/workflows/mcp.yml`. Threat model: section 13.

### Viantra Intelligence API

Built in T1154 (ROADMAP F5). `services/intelligence/` serves the intelligence code as one internal HTTP API for the build box's batch jobs, without copying it: the F1 tagger and taxonomy are imported from `pipeline/taxonomy/`, and the F4 linker and F3 taste profile run in one long-lived Node child (`bridge/bridge.mjs`) that imports `continent-app/src/lib/linking/linker.js` and `src/lib/taste/profile.js`. FastAPI 0.162, Pydantic 2, uvicorn with one worker. OpenAPI: `services/intelligence/openapi.json`, rendered in `docs/reference/openapi.md`.

- `POST /tag`: up to 100 items, each a catalogue item (`layer`, `id`) or free text (`name`, `text`; the name and the first `FREE_TEXT_LEAD` = 2 sentences weigh as a lead, the rest as body). Returns `tagger.tag_item`'s tags with score, `by`, `uses`, `implied` and evidence; `use` keeps the tags at that use's threshold (`USES` in `tagger.py`: filter 0.75, profile 0.6, search 0.45) or `all`. An unknown id gives `found: false`.
- `GET /taxonomy` (optionally `?facet=`) and `GET /taxonomy/{id}`: the YAML as served.
- `POST /link`: up to 100 mentions with optional context (`country`, `airport`, `lat`, `lon`) through `linkPlace`; `limit` 1 to 10 candidates, `confident`, `linked`, `did_you_mean` as the linker returns them.
- `POST /similar`: an item (`layer`, `id`) or a list of taxonomy ids; TF-IDF weighted cosine over the tag file's tags at or over the search threshold (`MIN_SCORE`), weight = score x (log(N/df) + 1), `PARENT_SHARE` = 0.5 of each tag's weight also counted for its parent, implied ancestors skipped; `k` up to 50, filter by `layers` or a shortlist `among`; each neighbour names up to three shared tags. The index is `INTEL_TAGS_PATH`, by default `cache/taxonomy/tags.json` (the full tagger run), else `tags-sample.json`; an item not in it is tagged on the fly.
- `POST /profile`: saves, trips, filters and verdicts in the app's shapes, against the whole catalogue's base rates; returns shown, held and hidden chips with evidence, `tasteWeights` and `profileSnapshot`. Nothing is stored.
- Auth: `X-API-Key` or `Authorization: Bearer`; `INTEL_API_KEYS` holds `id:sha256[:per-minute]`; no key, no start. Rate limit: token bucket per key, `INTEL_BURST` 30, `INTEL_RATE_PER_MIN` 120 (or the key's own), 429 with `Retry-After`. Logs: JSON lines with request id, key id, route, status and milliseconds, never bodies. Metrics at `/metrics` (`intel_*`). Node down: `/link` and `/profile` answer 503, the rest keep working; the next call restarts it.
- First caller (T1215): `pipeline/intel_client.py`, task `intel_tags` (soft, skipped without `INTEL_URL`; key in `INTEL_API_KEY`): batches `/tag` and `/link` at 100 items, waits out `Retry-After` (at most 60 s), and checks the service's tags against the local tag file on the seed items plus 20 per layer. Mapped tags follow `CARTA_PUBLIC`. Base images are pinned by digest and the requirements are audited by pip-audit in `supply-chain.yml`.
- Run: `docker compose -f services/intelligence/compose.yaml up -d --build` on the box (README "Run on the box"). Tests: `python -m pytest services/intelligence/tests`, each endpoint against its eval set (taxonomy seed set through the eval runner, the 300 linking mentions, `evals/profile.json`, the similar check on the seed labels); CI `.github/workflows/intelligence.yml`. Threat model: section 14.
