# The target: the owner's reference accounts (decision 0019)

The owner wants Viantra to look like the work of three Instagram accounts: **zeepalm.labs**, **uiux.build** and **_averaks_** (owner, 2026-11-28: "I like everything from zeepalm.labs and uiux.build, _averaks_. As close as possible, follow this"). On 2026-11-28 the owner added **adrien.ninet** and their saved reels ("this is the quality that I need and that I want my system to be set up for"). This file describes their visual language in words, frame by frame, so every visual task can start from it without the owner pushing (SKILL.md section 0). It describes; it never copies their art, logos or wording.

Read 2026-11-28 in the owner's signed-in Chrome (DevTools window). Re-read the accounts when a task needs a frame this file does not cover; add what you learn here.

## What makes them premium, in one list
1. **The picture carries the screen.** One big photo per screen, graded so every photo in the set shares one light (golden hour, warm, slightly lifted shadows). The UI around it stays quiet.
2. **The ground has atmosphere.** A soft wash or haze at the top of the screen (peach, cream, sky) that fades into a light ground. Never a flat grey.
3. **Depth.** Cards and fields float on soft, wide, low shadows; a sheet slides up over a photo with large top corners.
4. **One accent, on the action only.** A single bright colour on the arrow inside the search field or the main button. Everything else is ink and white.
5. **Editorial type.** A big, tight headline (tracking about -0.03em), short, often ending with a full stop or a question mark. A small greeting or label above it.
6. **One hand-made element.** A brush stroke under a word, a drawn route, an illustrated city, contour lines.
7. **The figure as hero.** A price set huge, with its unit small beside it.
8. **One staged arrival.** Each part enters on its own slice of one clock: the sheet, then the title, then the figure, a small spring on one badge.
9. **Fewer words.** A screen says its one thing; labels are one or two words; no paragraphs.
10. **A whole set in one system.** uiux.build shows 25 screens of one app in one grid: the same radius, the same photo grade, the same buttons on every screen.

## Per account

### zeepalm.labs (Flutter app concepts, shown in the iOS simulator next to the code)
- **Travel home (Airbnb-style):** a pink haze behind the header; a search pill (white, soft shadow) with a round accent arrow at its end; a row of category tiles with icons, the chosen one tinted; one large photo card (about 24 px corners) with a "Most loved" tag, a heart disc, the place with a pin icon and a price pill with an arrow on the photo's lower edge; a "Discover nearby" rail of small photo tiles with place and price; a floating bottom dock with a central brand button.
- **Ride home (Uber-style):** "Good morning," in small grey, then "Where to next?" in a large serif with a hand-drawn brush stroke under one word (a custom painter, animated by progress); the search pill with the accent arrow; an isometric illustrated city with a pin and a car on a route; three quick-pick pills with icons (Home, Work, Airport); a "Your usual ride" card on a soft warm tint.
- **Trip map:** a map with photo pins joined by a drawn route; a search field and filter icon; a "Pins" rail of photos in scalloped stamp frames; a month accordion where the month in focus is a wide photo card and the others are thin vertical slivers.
- **Stay detail (Booking-style):** the photo fills the top 40 %, round paper discs for back, share and save; a sheet rises over it with large top corners; the title types in; the rating seal springs (overshoot); then the price, the best-value mark and the room rows each arrive on their own time slice.
- **Technique:** one `clock`, every element on `span(t, start, end)` with its own curve; custom painters for marks; Flutter. The look is a choreography as much as a layout.

### uiux.build (Darpan, product designer; app and web case studies as carousels)
- **Travello, a travel app in 25+ screens:** a full-bleed photo splash (a plane wing over clouds at dusk) with a small logo; onboarding with the photo filling the top and a black pill "Get started"; "Hello, Darpan" and "Where to next?" over a search field; a hero destination card with the city name and "From" price on the photo and a round arrow; "Popular destinations" as square photo tiles with names under them; filter pills where the chosen one is solid black; a detail page with photo, name, rating, the price "per person" large, highlight icons and one black "Book now" bar; a package choice as rows with photo, facts and price; a calendar with a solid black chosen day; a map with pins and a hotel card floating over it; a confirmation with a green tick in a circle.
- **Before and after redesigns** (for example a mail app): the same content, cleaner hierarchy, softer chips, more air.
- **Look:** a near-white ground, ink black for the main action and the chosen state, 20 to 24 px card corners, very clean photos all in one grade, a clean sans throughout, almost no colour besides the photos.

### _averaks_ (an Australian web studio; websites, CRMs, apps)
- **Studio posts:** huge, tight grotesk headlines that end with a full stop ("Who we are.", "How to get started."); thin flowing contour lines across a white ground; numbered steps in small outlined circles with one solid; hairlines; a lot of white.
- **Offer post:** a black pill label, then a headline, then the figure set enormous ("$1500", about four times the headline), then a short line, then the work on a laptop and a phone with soft reflections.
- **Client sites:** full-bleed photo heroes with a dark fade under white text, a small tracked label, a pill button; an elegant serif on the softer brands.

### adrien.ninet (AI designer and founder; added by the owner 2026-11-28)
- Tutorials on making AI-built UI look designed, not generated. His "unslop" rule set names what makes AI apps look alike: **stock icons, gradient heroes and empty empty states**. Read as a checklist: our own icons (`HouseIcons.jsx`), the picture as the hero instead of a gradient, and every empty state carrying a real first thing to do plus a picture of what it will look like.
- Short, bold title cards over a person or a product ("The Journey", "The Stack"): one or two words, very heavy, on the image.

### The owner's saved reels (read 2026-11-28)
The saved list is mostly AI tooling; the design ones and what each adds:
- **zeepalm.labs, trip map** ([DgJ93-9IByd](https://www.instagram.com/p/DgJ93-9IByd/)): the closest frame to My trips. A map fills the top half with photo pins (small polaroids with a white edge, tilted a few degrees) joined by a hand-drawn route; a glass search field floats on the map's foot; a "Pins" rail of photo stamps (scalloped frames) where each card carries the place, a pin glyph and a **stack of friends' faces with "+4"**; a "Shared with friends" toggle in the rail head; then a year ("2026", "18 places, 6 cities") as an accordion of tall photo slivers with the month written vertically, the month in focus opened wide.
- **mutazdotdev, "cheap vs premium"** ([DgOjo9_hMmd](https://www.instagram.com/p/DgOjo9_hMmd/)): four differences, none changes what the app does: 1. loading shows the layout with grey placeholders, never a spinner on blank; 2. images fade in softly, never pop; 3. buttons press down with you and give a slight haptic; 4. an empty screen shows a clear first thing to do. (We have all four as parts: `Skeleton`, the photo fade, the press spring with `haptics.js`, `StateBlock`. Use them on every screen.)
- **uiux.build, MediCare before and after** ([DfMjW3Pz75M](https://www.instagram.com/p/DfMjW3Pz75M/)): "Your app doesn't need more features, it needs better UX." Before: a promo banner, an 8-icon grid, two offers. After: "Good morning!", the search field, **one** big action card, the user's own numbers as two small figure tiles, the next appointment as one row. Lesson: lead with the person's own next thing; put the rest one tap away.
- **uiux.build, colour cards**: stacked pill swatches; the brown one (`#2b211b` to `#f3e6d3`) is a near match for our umber scale, so the brand already sits in their world.
- **uiux.build, Travello profile screen** (post [DgPKwezt7Xb](https://www.instagram.com/p/DgPKwezt7Xb/), last screen): a round photo face centred, the name, the email small, a tinted "Premium member" pill, then rows (My trips, Saved places, Notifications, Payment methods, Settings, Help) with an icon, a label and a chevron. The figures are the profile.
- **zeepalm.labs, Paywall** ([Df1X9mIouyL](https://www.instagram.com/reel/Df1X9mIouyL/)): a near-black ground with one coloured glow behind a product picture, a small pill label, a two-line headline ending in a full stop, one grey line, a glass panel of perks (icon disc, bold name, grey line), one wide pill button with an arrow. The rewards reel ([Df6oT2LoWuN](https://www.instagram.com/reel/Df6oT2LoWuN/)) is the same world with a warm orange glow rising from the foot, a tracked caps label, a big white headline and a white pill "Continue": a premium moment is dark with one warm light. Not in Viantra: the owner rejected a dark umber ground with an orange glow as AI slop (2026-11-29, see the round 3 notes); a premium moment stays on the stone and the wash.

## Reference accounts the owner added 2026-11-29 (reel tabs round 2, K1)
The owner named one account per part. Frame ids (`R..` saved posts, `A..` these accounts) and what each frame shows are in the run folder `.work/2026-11-29-reel-tabs-v2/refs-*.md`; the frames the redesign uses are listed under "Reference board, round 2" below once checkpoint A is approved.

| Account | The owner uses it for |
|---|---|
| uiux_magicvibes | The dock: a footer with a raised centre button |
| flutteryourway, flutter.deviser | My trips: the segmented tabs at the top |
| bricklay.design | Plan home: the photo header with "Your location" and the current place |
| tegadesigns1 | Plan home: the "weekly discovery" section, the model for one hero card |
| ui_motion_prompts | Buttons: loading and success states, the ripple |
| startuxdesign | Empty states |

Owner rules for this round (2026-11-29): every visual change names one frame from a saved reel or one of these accounts (link, frame, what is taken), no source no change; the phone has no header; the dock sits flush on the screen bottom; base screens stay simple with related functions behind one button; every control must explain itself from its icon, label and place; nothing stock.

### Reference board, round 2 (approved by the owner 2026-12-01, checkpoint A: "I like everything from the proposal")
Frames are in the run folder's `frames/`; ids are `R` (a saved post), `A` (a named account), `G` (the gap search). Links are `https://www.instagram.com/p/<code>/`.
- **Dock:** R13 DbplTWUNMYu (uiux_magicvibes: style 03 the bar bumps up to hold the +, style 06 the bar cut around a floating +); A2 DetjjWsDSu8 (flutteryourway travel app, white and terracotta: bar flush on the bottom, raised terracotta centre disc, the active place solid terracotta with its label); R33 Dff1mjbSs9V @0:01 (guhmp4: the disc rises out of the bar's top edge, the active place in a soft capsule); G3 DfR87ptoUs- @0:04 (zeepalm.labs: the + in the bar with a soft ring); R42 DgJ93-9IByd @0:12 (custom solid icons, the sliding capsule).
- **No header:** R20 DgPcjPmIed1 @0:04 (zeepalm.labs ride app: the greeting starts under the status bar); R42 @0:02.
- **Plan home:** A4 DW8x4YojOq6 (brickclay.design, the account the owner meant by "bricklay.design": the "Your Location" label over the place, a round search button; on a plain ground there); R20 @0:04 (picture melting into a sand ground, one long pill with a terracotta arrow disc, solid-icon quick picks); R36 DfJxyPgpH5e @0:14 (dailyflutterui_2001: picture header, the main card overlapping its foot); A5 DeJziP4MeK2 and DefPTXdt023 (tegadesigns1: the "Weekly Discovery" hero card, a "Featured stay" hero in off-white and terracotta).
- **Style edge tab:** R20 @0:06 and @0:08 (a terracotta half disc out of the right edge; decoration in the reel, the Style tab here). No other reference shows an edge tab.
- **Question step:** R03 DgXt7-ggcjb @0:07 (pendevhq "Wayfare": dash progress with a count, answer cards with a tick disc); R20 @0:08 (back disc top left, rows, the chosen row outlined, one pinned pill).
- **Buttons:** G4 DgKKMy8ne4r (ui_motion_prompts: ripple crosses in about 0.4 s; pill to circle 0.2 s, spin, tick draws in 0.2 s); A1 Dd8f2FntGCG (uiux_magicvibes: six states of one button and a success toast); R44 Df1X9mIouyL @0:09 to 0:11; R20 @0:12 (pill becomes a tick circle).
- **My trips:** A2 DehTG1RsTma (flutteryourway: one segmented control right under the title; layout only); R36 @0:16 (next trip as hero, segments with counts, ticket cards).
- **Friends:** R42 @0:12 (photo stamps with a face stack, a moment on a route line); G3 DfR87ptoUs- @0:04 and @0:06 (zeepalm.labs: the group as a ring of faces, one person's page).
- **Empty states:** R33 @0:01 (one line, one pill, one drawing on a soft shape); A7 DZAOuqVE6zi (startuxdesign: a dashed card in the live screen; the anatomy).
- **Sheets:** R31 DfuqEHWJa8h @0:10 (mutazdotdev: grabber, short title, big figure, one action, quiet Cancel); R44 @0:07; G6 DfWBEVCggI9 (ui_motion_prompts: six sheet behaviours).
- **Home, phone:** G2 DfR87ptoUs- @0:02 (zeepalm.labs: a picture built from the product, a two-line claim, one wide pill, one text link); G2 Dd5xKC_NrSn. **Home, desktop:** G1 DfSa8apMoV6 (tegadesigns1: a whole travel landing page, hero to footer); R34 Dfc-Q-0yy0W @0:03; R28 DezxScEuE0I @0:17.
- **Icons (approved style):** solid "cut-paper" glyphs on discs, a second tone at 32 % for depth, cuts in the ground colour; idle is ink on a warm disc, chosen is white on terracotta. Source A2 DetjjWsDSu8, R20 @0:04, R42 @0:12.
- **Flow ground (approved):** Sand for the steps (the reel's flat warm sand at the top, R20 @0:08, settling into our stone at the foot); Photo melt for Plan home (a licensed photo melting into the sand from the top right, R20 @0:04). No dark ground, no glow.

Owner note on the dock (2026-12-01, on a sketch with three places left of the + and two right): "you can't put 3 icons on the left and 2 on the right, must be symmetric". The dock always has the same number of places on each side of the centre +. With five places besides the +, one of them lives outside the dock (the traveller's face at the top right of a page, as in A4, R20 and A2).

The dock the owner approved (2026-12-01, checkpoint B, "accepted"): one white bar flush on the bottom edge that rises around a raised terracotta + (64 px, the word "Plan" under it, "Continue" with a white dot when an unfinished trip waits); Home and Explore on the left, Friends (with its count) and My trips on the right; the active place in a sliding tinted capsule that holds icon and word; Profile as the traveller's face at the top right of every page (a "Sign in" pill when signed out); no header below 1024 px, the same places in the header from 1024 px. Comp: `.work/2026-11-29-reel-tabs-v2/comp/checkpoint-b.html`.

Owner notes on the Plan home comp, round 1 (2026-12-01, checkpoint C):
- No licence or credit text on the photo itself. The credit stays reachable (attribution is owed), off the picture.
- A second way to start (the typed field) must earn its place: if it stays it must be impossible to break and the difference with "Plan with Viantra" must be clear at a glance. Typing a place shows recommendations (the owner typed "Lisbon" as the example).
- "Viantra's Custom Trips" needs a designed image, not one photo with a title on it: "try to really be creative here".
- Quick picks must not sit under the trips list ("it confuses me that the tabs are under upcoming"): give them a better place, a structure, alignment and even sizes.
- In general: "try to really look at the reels, and really enhance the design, UI UX must be really elevated here".

Plan home as the owner approved it (2026-12-01, checkpoint C version 2, "remove the white background, then start building"): a licensed photo of the traveller's place melting into the sand; "Your location" and the place on a paper plate, the face top right, the Style tab as a paper half circle under the face (a chosen style shows its icon in terracotta with a tick); the question "Where to next?" with a hand-drawn stroke under one word; one terracotta pill "Plan with Viantra" with its arrow on a white disc; a quiet line "Or type it: Lisbon in May" that opens a sheet with recommended places and what was understood as removable chips; quick starts as an even row of paper discs on a drawn dashed line (Surprise me, With friends, From saved, Like {trip}); "Your trips" as one segmented control with counts and the next trip as a photo card; "Viantra's Custom Trips" as a cover-flow of tall photo slivers, one per kind of trip, the name along each, the one in focus wide, on the page's own ground with no card behind it; photo credits as a link at the page foot. Comp: `.work/2026-11-29-reel-tabs-v2/comp/checkpoint-c.html`.

Owner note on the Style edge tab and the title (2026-12-01, on a Plan home sketch where the tab with a style name ran into "Where do you start?"): "make sure the title and the style doesn't overlap, style as high as possible". The Style tab sits as high as the screen allows (right under the traveller's face on a page that has one, at the very top on a question step), and a page's title always starts below the tab's foot, at every width and in every language.

Owner note on the Style edge tab (2026-12-01, on the first sketch: a shifted full disc with a gradient, a shadow and an unclear flag icon): "make sure this is also better and more clean". The tab is a true half circle flush on the edge, flat terracotta, no gradient and no heavy shadow, one clear icon centred over the word, clear of the headline.

## Screen recipe for an account page (2026-11-28)
Opens on the traveller, not on settings: the next trip's photo as a cover fading into the wash (the wash alone when there is none), the face over its foot, the name big with the stroke, the handle small; the counts as figure tiles that each carry their proof (owner 2026-11-28: a plain number strip is too flat): Countries on the Europe plate with the visited countries filled and their codes, Trips with three trip photos as tilted polaroids, Friends with the face stack; only the known ones, never a 0, and no line explaining a missing one; "Your travel" as a ticket (the home airport code huge in the plate face, the travellers as person glyphs, a perforation, the stay with a photo, the price view); a data page's counts as picture tiles (photo tiles for trips and photos, the route for day plans, faces for friends); then every other setting as soft paper groups of rows (icon tile, label, value in ink, chevron). Inner views: a big title with the stroke, the one figure that matters (the day price, the plans left) as the hero. Comp: `.work/2026-11-28-account-reel-redesign/comp/`.

## Screen recipes for people and personal pages (2026-11-28)
- **A personal hub (My trips):** the next trip as the hero photo card (name and dates on the fade, the countdown as a glass pill, the day figure on a paper pill), then the traveller's own figures as small tiles (countries, nights, trips), then rails. The map is a stage, not a panel: full bleed at the top on a phone with photo pins and the drawn route, a glass field or tab bar floating on its foot. Past trips as a year of photo slivers. Saved places as a photo grid with figure pills on the photos.
- **A people page (Friends):** faces lead. A strip of large round faces (photo or tone with initials) with a soft ring for "waiting on you"; the one thing that needs an answer as a glass card with one action; shared moments as photo cards with a stack of faces on the photo's foot ("+2"), the city name on the fade; the soonest overlap as the one wide hero. A friend's page opens on their face, big, over a wash, with the shared figures in a row (both been, you saved the same, next trip).

- **An empty state** (owner asked 2026-11-28, "how will you design the empty states?"): never an empty empty state (adrien.ninet, mutazdotdev). The screen keeps its full frame (map or wash, headline, tabs, dock) so content arriving later changes nothing around it. The hand-made element shows in its waiting form: the route and the stroke drawn dashed, painted solid by the first real thing. A ghost of what comes: dashed outlines in the shape of the real card, never invented trips, people or prices. Then one primary action and See an example (example mode under its pill, never saved or counted). Signed out: the same frame, one "What it looks like" photo card, Sign in. Loading: the same layout in shimmering grey placeholders, never a spinner on blank.

## Owner notes on the small parts (2026-11-28, round 2 of My trips and Friends)
The owner loved the comps and then flagged every small part that was drawn as a plain box or a plain row: a map label under a pin ("cluttered"), the journey line ("needs to be better"), three figure tiles, the "A day, a person" chip, the "14 of 44 countries" figure, two bar charts ("nicer, more interactive, more insightful"), the overlap lanes with their buttons, and the figures row on a friend's page. The lesson: **a small part gets the same craft as the hero.** In practice:
- No label pill hanging under a photo pin: put the name in the photo's own frame (a caption strip), the rest in the journey line.
- Figures are not three identical white boxes: one surface with hairline dividers, each figure with its own small visual (a ring, a photo stack, a mini map), and a door.
- A setting shows its current value as a designed control (icon, value, divider, value), not as a text chip.
- A big figure carries its context visually (a ring or segmented bar, a breakdown), not a sentence beside it.
- A chart answers a question: value labels on the bars, the change against last year, the peak named, a tap selects. Use an unusual form when it fits (a month clock instead of twelve bars).
- Comparison bars (two people's dates) sit on a real date scale with faces at their starts and the shared days marked; actions get icons and full width.

## Owner notes on Plan home and the flow (2026-11-28)
- **No text is ever cut off** (owner, on the built Plan home: a field hint ending in "a b"). No ellipsis, no clipped hint, no chip running off the edge under a fade, no rail resting on half a tile with a cut name. Text wraps and its container grows; a row of pills wraps onto a second line; a rail rests on whole tiles and snaps to them. This beats the comp's one-row picks and peeking rails.
- **A state line is a designed control** (owner: "No style, Choose a style, make this better"): one glass pill with an icon, the state in ink and the action in terracotta with an arrow, not loose text and a text button. Keep the space under it tight to what follows.
- **The whole Plan flow at reel level** (owner, next task): every stage after Plan home, on phone and desktop, made top notch and easy to use: the questions, the moment the trips are ranked (a loading moment worth watching, never a spinner on blank), the results, the trip overview, the day plan, every button and section, and how everything updates as the traveller changes things. A full comp artifact comes first.

## Owner notes on the flow comp, round 1 (2026-11-28)
- Give a control under a headline room: the style pill sat too close under "Who's going?".
- The ranking moment must feel like the reels, not a diagram: the dot board with dashed arcs from the airport was not understood and the white progress card was too plain. Build it from the reels' materials (photo slivers, a huge figure, numbered step marks), and make it move while it works.
- A status badge and a figure side by side must align on one baseline and read as one designed unit, not two loose pills.
- A hero trip card states only what helps choosing (no "door to door" jargon); facts as icons over values, the price clear.
- The results head (answers, sort, filters) must be calm and structured: one answers summary, one sort control, one filter button, not three rows of chips.
- The price section (total, flights, stay, food) gets the most craft on the page: a clear total, a breakdown with icons and words, no icon-only wagons.
- Settings tiles (When, Who, From, Stay) as designed tiles with icon, value and label, not a cramped table.
- Choice cards need their own drawn icons and human subtext (what happens for me), never system wording.
- A day page shows no "a day" price; headlines that wrap keep tight line spacing (about 1.0).

## Owner notes on the flow comp, round 2 (2026-11-29)
- Facts on a trip are the reels' highlight icons (a round paper disc with the icon, the value, a plain line), not a boxed table of cells.
- A price breakdown is a figure-first card: a small ink label, the total set huge, one line on what it covers, then a list where each part has its icon, what it is in words and its amount. A split bar that needs decoding goes; a bar stays only where it answers a question at a glance.
- Settings that set the price are one calm card (label, value, one Change action), not tiles each with an arrow.
- The owner approved the flow comp after round 3 ("if this is done, you can start").

## Owner notes on the flow comp, round 3 (2026-11-29)
- "These colours look AI slop" (the ranking moment on dark umber with a terracotta glow). Keep every Plan screen on the stone ground and the warm wash; no dark brown grounds, no orange glows, no glowing bars. This overrides any older note that puts a premium moment on umber with a glow.
- Photos that change in one card slide over one another; never cross-fade two photos (or two names) into a blend.

## The same thing in Viantra's terms

| In the reels | In Viantra | Why it changes |
|---|---|---|
| A graded photo set, often AI-made | Licensed photos (Wikimedia, Unsplash licence) given one grade per surface through a token (`--photo-grade`, a CSS filter), chosen for warm light | No AI pictures of real places; the grade makes mixed sources read as one set |
| A haze behind the header | A wash taken from the page's own photo (its main tones, much lighter) fading into stone; on screens with no photo, a stone to warm-stone wash | Atmosphere that belongs to the place shown |
| A brush stroke under a word | The blaze painted under one word | The house sign for "here" |
| Accent arrow inside the search pill | Terracotta "Surprise me" or "Show" inside the field; the only terracotta on the screen | One accent, on the action |
| Price pill on the photo | The day figure on a paper pill on the photo ("€62 a day", through `formatMoney()`), or a "Not yet" pill | Honest numbers; the cost of a day is the product |
| The figure as hero ("$1500") | The day figure or trip total set huge where the screen is about it (place page, receipt, trip), unit small beside it | The figure is the loudest thing |
| Contour lines on the ground | The relief, drawn only from the page's real peaks, with a printed height | No relief without real peaks |
| Black pill buttons, black chosen chips | Terracotta main action; chosen chips solid terracotta; secondary in ink | Brand colour story (BRAND.md) |
| Month accordion of photos | Trips as photo slivers on the route line, the next one open | The journey line is a house sign |
| A sheet rising over a photo | `DialogSheet` with 16 px top corners over the photo top, figures settling in | Kit part, house radius |
| Choreography on one clock | One staged arrival per screen from `motionTokens.js` (settle curve, under about 700 ms, once per session); the spring only on one small badge | Decision 0019; reduced motion shows the end state |
| Friends' faces stacked on a pin card ("+4") | A face stack on the photo's foot (paper ring round each face), the count in ink on a paper pill | Faces are neutral tones, never umber (umber means chosen) |
| Saffron in a moment (none in the reels) | Saffron stays the one "together" mark per screen (decision 0017) on the soonest overlap | A second colour only for one meaning, once |
| Serif headline (Uber) | Overpass 800 by default; a display face only if the owner picks one for a surface | The serif-plus-terracotta look is a known AI tell |

## Owner notes on the questions comp (2026-12-01, reel tabs round 2, checkpoint D1)
- On the Style half circle with a small tick badge: "this needs to have really better UI". Then, on a version with a terracotta disc inside a white half circle: "I would do the terracotta colour as background (instead of the white), and then the leaf in the background colour of the main section. But no terracotta in the white background." So: with a style chosen, the whole half circle is terracotta and its icon and word take the page's ground colour (sand). With no style it is a soft tint with an ink icon. Never a white half circle, never a badge. This replaces the paper half circle approved at checkpoint C, on Plan home too.
- "Avoid as much as possible the plain white background." Applies everywhere from here: answer rows sit straight on the ground with a hairline between them (as R20 at 0:08) and only the chosen one lifts; cards, fields, tiles and sheets use warm cream or a tint, not `#ffffff`. This goes further than the "paper for sheets and cards" default in the skill's section 2, which gives way.

- Approval of the questions (checkpoint D1, 2026-12-01), with two changes: "style a button a bit below. the x at the top must be as much to the right as possible" (the Style half circle sits just under the top row, beside the title, which keeps clear of it; the cross is the right-most thing in the top row), and "make sure you optimize spacing ... a big gap between who's going and the actual content" (content follows its title directly; never a stretch of empty ground between a heading and what it heads; spare room goes above the main button). "All the other things are perfect."

## Owner notes on the trips and trip page comp (2026-12-01, checkpoint D2+D3, round 1)
Fourteen notes on the first page; the general lessons first, then each.
- General: photos carry these screens and must be large, full width and well cropped; every message (empty, error, nothing found) is designed, never a bare sentence, on every step; give the traveller the rich facts they need to choose, but keep it simple and clean; "custom, professional, insightful".
1. The cover-flow of photos on the wait: the sizing must be better, each photo must fit its frame.
2. "No flight from Brussels fits 12 to 19 May within your budget." as plain text: show messages in a visually designed way. Holds for every step.
3. The answers line on the trips list ("2 people, 12 to 19 May, Brussels", "1 answer guessed", "Trip settings"): better structured and nicer.
4. The best-fit card: more insight into why it is the best fit, still simple and clean.
5. The other trips: bigger photos, the full width, a richer UI with the facts people use to choose. "This is really important."
6. Compare: really complete, custom and professional, exactly what people need to decide.
7. The price card: "for the bed and food" needs a nicer way to be said. "Google Flights, seen 28 Nov" must go: "this can't be mentioned!!!"
8. That whole price section needs a much better UI.
9. "Saved" and "In 32 days" on the trip photo need a nicer UI.
10. The town names under the day strip ("Porto", "Pinhão") must be tied visually to the days they cover. The flight block: show the airline's own mark, no "seen 28 Nov", as professional as the flight cards in the reels.
11. "Metro to the centre, 30 min": find a nicer place and shape for it.
12. Costs: people must be able to change their costs. Combine the estimated trip cost with entering what you really paid, and put the existing shared-costs (Tricount-like) function to real use here.
13. "Plan your days": the first two choices ("Viantra plans them", "Plan them with Ask") are not clear; make the difference much clearer, and do not use the "AI" logo.
14. The day plan: much cleaner. The walk lines, the plus buttons and the chosen stop overlap; "really make this super clean".
Rules loosened for these notes (in `SKILL.md`): the flight price's source and checked time no longer print on cards (they move into the flight's own detail); no boxed "AI" tag on a choice.

## Owner notes on the trips and trip page comp, round 2 (2026-12-01): "everything else is perfect"
Round 2 is approved except for five notes:
1. Compare: "must be cleaner, less cluttered, modern, better UI. Base on the reels! It's a lot of info which is not well structured."
2. The price card: "let people choose how they see it, a day or total", and make it cleaner.
3. The price card: remove the white (cream) card background behind it, "this makes it more ugly". Same lesson as the Custom Trips block on Plan home: a made object sits on the ground, not in a pale box.
4. Airlines: use the real airline logos ("I have them, if not find them").
5. Costs: it feels busy, make it more space efficient. The shared-costs function (add a cost, divide it, assign it to people, like Tricount) must be fully integrated here, and reachable while on the trip itself. "Really important": professional, simple, efficient, easy, not complex, top UI.

## Owner notes on the trips and trip page comp, round 3 (2026-12-02)
1. The flight detail sheet's foot line "Price found on Google Flights, checked 28 Nov. Prices may have changed. See it there": "remove this". After being told twice, the source line is gone from every screen, the flight's own detail included. "Book" is the door to the live price.
2. The price card in the day view: "the €66, it is not clear with what this belongs". The big figure must carry its own label and visibly own the parts that make it up; what is not part of it is clearly apart.
3. "Rounding, in the estimate €0.40": "what does it mean, can you remove it?" No "Rounding" line. Printed lines are rounded so that they add up to the total exactly (the cent that is left goes to the largest line).
4. Shared costs (the Tricount-like part): the receipt upload and the voice entry exist and must be in the design, prominent and easy; tie the whole thing to the reels and their quality; "it needs to be really easy to use"; and "one thing you need to enhance is the colour use" (the settle-up sheet read flat). Use the house colours with more life: terracotta, its tints, saffron as the "together" colour, warm neutrals for faces; no new hues such as teal.
Rules changed for these notes (in `SKILL.md` section 1): no flight price source line anywhere; no "Rounding" line, lines are made to add up.

## Owner notes on the trips and trip page comp, round 4 (2026-12-02)
The price card passed without a note. Two notes:
1. Compare: "needs to be human, language, more custom, it can be more simple, try to enhance this UI". A table of labels and values reads like a spreadsheet. Say it the way a friend would ("Lagos is €170 cheaper", "Dubrovnik gets you there 45 minutes sooner"), fewer rows, a made look.
2. Costs and balances: "use green for in the plus and red for in the minus"; "everything with these costs must be as simple as possible, UI must be clear, professional, modern and easy to quickly grasp an overview"; "enhance the colours, make it more professional"; "every functionality must be clear".
Rule loosened for note 2 (in `SKILL.md` section 2): in money balances only, green means you get money back and red means you owe, always with a plus or minus sign and a word; terracotta stays the one accent everywhere else.

- Round 5 (2026-12-02): "perfect, start". The trips, the trip page and the days are approved in full: compare as plain sentences under two postcards with the figures one tap behind each sentence; Costs with green for "gets back" and red for "owes", one chip, one row a person, "Add a cost" with "Say it" and "Scan" beside it.

## The level check (run on every comp before the owner sees it)
Hold the comp next to the matching frames above at the same size. Each "no" is fixed first.
1. Does one photo carry the screen, in the shared grade?
2. Does the ground have atmosphere at the top, not a flat colour?
3. Do the field and the floating cards have soft depth?
4. Is terracotta only on the main action and the chosen things?
5. Is the headline big, tight and short, with at most one small line above it?
6. Is there exactly one hand-made element (the blaze stroke, the route, the relief)?
7. Is the figure, where there is one, the loudest thing on the screen?
8. Is there one staged arrival, and does reduced motion show the end state?
9. Could you remove one more word?
10. Would this screen sit in the same 25-screen grid as the others (radius, grade, buttons)?

## Screen recipes
- **A start or plan screen:** greeting line, big question with the blaze stroke, search field with the action inside, quick-pick pills, then one hero photo card (the next trip or the season's trip) with its figure pill, then one rail.
- **A list:** filter pills (chosen solid), then rows or rail cards; each card is photo first, name, place, figure pill. About ten rows per phone screen in a list (PRODUCT.md); big photo cards only on rails.
- **A detail page:** the photo fills the top 40 %, paper discs on it; a sheet rises with the name, the Score plate, the figure huge with its unit, then highlights as icons, then one main action pinned at the foot.
- **A flow step:** one question, big; answers as rows or tiles with photos where the answer is a place or a style; the route of steps as waymarks; Continue pinned.
- **A confirmation:** one drawn mark arriving (the blaze painting in), one line, one action.


## Owner notes on checkpoint E, round 1 (My trips and Friends, 2026-12-02)

On version 1 of https://claude.ai/artifact/3C9s5m3GK3jDRp41njFQLR, twelve notes with screenshots. Everything not named was not objected to.

1. My trips top bar: "must be more professional, look how I did this with the plan tab". The counts under the tabs ("4", "42", "17") go.
2. The step circles under the next-trip ticket (Dates, Travel, Beds, Days): remove the white (cream card) background behind them.
3. Coming up list: "I want the image to have the total width of the screen". Full-width photos, not thumbnails in rows.
4. Followed prices ("Hostel Celica, a bed in Ljubljana, 44"): "check if this is possible, because do I have specific hotel/hostel data??" Only show what the data really holds. "also make this UI better, tie this really to reels!! quality must be more nice".
5. Saved grid: "the white tabs on the image, I'm not convinced" (the cream price plate on the photo). Look at the reels for a much nicer way.
6. Saved by country rows (Porto, Lagos): "the images need to be better, feel more custom".
7. Your Europe: "here I need a map, I don't like the tiles at all!" A real map of Europe, no tile grid.
8. Your Europe first section (17 of 43, the ring, the region counts): "can be more enhanced, look at the reels, maybe some different ones, level up, more visually top".
9. Country sheet: show the country's flag (Portugal). Remove the line "Trips stay on this device until you sign in."
10. Empty state: title and picture formatted as in the Plan tab's empty state.
11. The circle's vote: "make sure this is really connected with everything my app has to offer!! also now I see flights, but what if they wanna go by car, ensure every possible choice can be covered here". The third tab must cover every way of getting there the app has, not only flights.
12. "You both saved" and a friend's next trip: images wider.

Rules that follow, for every later screen: photos run the full width of the screen wherever a list is about places or trips; no count numbers under tab names; no cream card behind a row of icons; no plate on a photo unless a reel frame shows a better way; a country is shown with its flag; a map of Europe is a map.

13. On the whole of checkpoint E (owner, 2026-12-02, right after the twelve notes): "in general UI must be enhanced, I really want that wow feeling". Fixing the twelve points is not enough: every screen of My trips and Friends must reach the level of the strongest reel frames (imagery that carries the screen, depth, one hand-made element, one staged arrival, confident type), not a tidy list.


## Owner notes on checkpoint E, round 2 (My trips and Friends, 2026-12-02)

On version 2 of the same page, seven notes with screenshots, and a general one that outranks the rest.

General: "I know I said images to be full width but, I want you in depth to go over all these things, and maybe also the previous things I mentioned, try to tie them to reels, you can look up reels again, and really make it visually top notch, wow feeling, UI must really better. for the user everything must be clear and professional". And: "I really like graphical enhancements, visual things, animations, you can try out with gemini to find inspiration". So full width is not a rule to apply mechanically: each screen is designed from a reel frame, in depth.

1. Coming up trips (photo, then a line of dates and a price under it): "enhance UI, the text below and price, must have better UI, maybe on the image".
2. Saved list (photo, then the price under it): the same; "investigate my reels and really level this up".
3. Prices you follow: "do something different with this, this doesn't work, show it mostly visually, not too much text, but the visual should be clear".
4. A circle's vote: "more interactive, look at reels and enhance this. here you need to provide all the information that is needed to be able to make a nice vote". The line under a place ("4 for") is "just ugly", "not graphically top".
5. More space between "Dubrovnik leads" and "4 of 5 voted. Lea has not yet." "this entire tab must be more complete. every functionality need to be clear, more that wow feeling, if you feel things need different do this."
6. Who is free when: "you have some idea, but not necessarily all the details. for every functionality think about which details users need, want and include this cleanly."
7. What happens next: "try to make this as simple as possible". "go over these aspects again, and try to really get structure, logic, and a more nicer app. I feel that the together with a group planning should be thought about in depth, to ensure you cover everything smoothly, also this UI must be clear. research what each group discusses about".

Rules that follow: for each function, first list what a person needs to know to use it, then draw it; information is shown as a picture before it is shown as words (a trend, a tally, an overlap); the group planning flow is designed from research into what a group really has to settle, in the order they settle it.

Owner, 2026-12-02, on the gaps in the saved reels (no group vote, no who-is-free overlap, no price history card): "you can search my instagram with some terms" and "full flexibility". A read-only Instagram search fills those gaps (frames E3-*, notes in the run folder refs-e-instagram.md), and a structure may change where a better one serves the function.


## Owner notes on checkpoint E, round 3 (My trips and Friends, 2026-12-02 evening)

On version 3 of the same page, seven notes with screenshots. Goal in his words: "really go to reel level with the design". Everything not named was not objected to.

1. The travelling screen's money block ("811.40 paid of 1,240 estimate", the "You owe" pill, the bar): "make this better, UI needs to be enhanced".
2. Prices you follow (the strip of three small line pictures): "more professional, more simple but effective, maybe a carrousel where you can swipe! enhance".
3. The followed price sheet ("A bed in Hallstatt, Down 28", the line, the explaining paragraph): "completely redesign! limit text, let the visual speak".
4. Your Europe's "17 of 43 countries": "enhance please the UI of this, make it more appealing".
5. The circle's When step: remove "Darker: more of you are free. The small number says how many." and "3 nights, all five. Free of your own trips." "keep the text to a minimum, let the visual speak".
6. The circle's Where step, the block under each photo ("All in, for you, 3 nights", "Your flight, return", "A day there, a person", weather, flight time): "try to really enhance this more! completely redesign this, think about what users value here. only this where screen, put a lot of effort into making this clean, more simple, more natural, and more clear what it does".
7. The Travel step: remove "Each from their own town, their own way."

Rules that follow: no explaining sentence under a picture: if a picture needs a sentence to be read, redraw the picture; helper lines and legends are cut unless a person cannot act without them; a set of like things that does not fit is a swipe carousel, not a shrunken row.

Owner on checkpoint E round 4 (2026-12-02, late evening): "3 A" and "go on". Read as: round 4 of My trips and Friends is approved for building, and the circle Where step is variant A (photo cards with a For button), not B (the photos as the tally). Not answered: which of the 16 new-logic items may be built; they stay unbuilt until he says.

Owner's answers on the new logic in a circle (2026-12-03, pasted from the decision page https://claude.ai/artifact/4DVypMHYLEqJfYeojzdNzx):
NO: "A tie: Bas decides"; the best days ranked with who cannot; "Free of your own trips" and "None of these work for me".
YES: "About 447 all in, for you"; weather that month on a place; "See them side by side"; flight time on a place and in Travel (where the data has it); "Cheapest days to fly"; Plan opening with the circle's answers filled in; in, maybe, out on each face; "Reply by" and "Vote by" dates; "My limit", private; "Nudge"; a way and a town per person (plane, train, car); "Costs, shared" from a circle.
LATER: train and car with time and price, and "2 seats free".
The yes rows that need a database change (in/maybe/out, the dates, the private limit, a way and town per person, costs shared from a circle) are written as a migration with a down file and a test, as files only; applying is the owner's step. Not asked yet: the three small extras the build plan found (storing that a circle is decided, a money nudge in a group, leaving a circle).

Owner, 2026-12-03, on the built followed price sheet ("A bed in Hallstatt", 146 to 118 joined by a curved line, as drawn in checkpoint E round 4): "why no clean graph here with x axis time, optimize this please". This overrides the round 4 drawing: the sheet shows a clean time graph (time on the x axis from the day followed to today, the real measured points only, straight segments, the change as the headline above it). Also found: the bed was labelled "a day, each"; a bed's unit is "a night".

Owner's answers on the open questions page (2026-12-04, https://claude.ai/artifact/JE6xjy3waKKYuEPGtNybaf):
1. Empty town box on the desktop trip page: B, add the box with true words, "Rome has no stops yet", and a button that opens Add a stop for that town.
2. A booking the app read from a confirmation ticks its row in Bookings; a typed price does not.
3. Desktop header: keep the filled "Plan a trip" pill. 4. Keep the brand's serif wordmark. 5. Photo credits stay a link under the photo.
6. Your Europe colours a country by the year you were LAST there, as the picture.
7. The circle's When step: only the best window. 8. The question count may change (honest count).
9. Undo after "Stop following" a price, on the dark line like every other remove.
10. Add a stop gets the picture's three filters: Saved, Nearby, Ideas.
11. Of the unasked extras: build "Decided remembered after a reload" and "leaving a circle"; the stop times and the exact "Add a stop here" insert wait.
12 to 18. Confirmed as built: New trip on the dock's +; Saved's one Select; the day's doors; price rows as sheets and the logo in the pass; the stay's controls and Check guesses; Costs; Friends' menus and Undo.
19, 20. All days and the group trip look right as built.

## Owner's notes on checkpoint F (8 Dec 2026)

Given on the final review page, next to the built screens. These override the approved pictures where they differ.

1. Compare: the small text under the title ("Rome: 12 to 19 Jan, 7 nights. Salzburg and Hallstatt: ...") and the small note lines need a cleaner look and a nicer feel.
2. Costs tab: a cost that is not paid yet is left out of the Costs list. It stays in the estimate ("of EUR 1,956 estimate").
3. Balances: "Tap a person for who paid what" and "Add who came along" must look cleaner and nicer.
4. "1 payment settles the trip" (the count line on Settle up) goes.
5. "With my group" sheet: the dropdown for Traveller 2 is cut off. Fix it and make the section cleaner.
6. My trips, Saved on the map: make the map cleaner and real.
7. A followed price ("A bed in Hallstatt"): the graph must be much better: clean, insightful, clear axes. Remove "Scale from ...".
8. Your Europe: the map feels cut off.
9. Your Europe: less gap between "Countries as a list" and "Past trips".
10. Past trips: remove "2 trips, 11 nights" next to the year.
11. Settle up receipt: make the difference between "Your part" and "You paid" clearer, with more structure.
12. The dock: the white part rises above the + button. This cannot be. It must be really better.
13. The desktop header needs the same background as the main section.
14. Desktop: the "Viantra's Custom Trips" row needs more width (it sits as a narrow strip in the middle of the page).
15. The "Style" button (the pale half circle with sliders at the screen's edge): its look really needs to be better.

### Owner notes 2026-12-08 (My trips, Saved)

1. The new-list form ("a white field, a grey button and Cancel under the tiles") is not reel level: naming a list is its own sheet, the field a cream pill, one full pill to make it.
2. The space between the lists and the content must be really minimal, with a clearer structure: tiles, filters, the list's head on one line, the cards.
3. A sheet is never white (the price sheet read as "that white screen"): sand ground, the rows together on one cream card, the name in the body size over its value, the tick centred at the row's end.
4. Switching a view (List or Map) must be clean: what sits above the switch never moves; only what is under it changes.
5. A note on a saved thing is a mark on its photo (a note disc) that opens the note, never a loose line under the card.
6. Dropdowns must never leave the screen; prefer a control inside the sheet (a stepper) over a popover. Grounds are the warm sand, never white or pale stone.
7. Past trips: swipe through full photo cards per year (the next one peeking in, dots under), never tap a thin sliver to open one.
8. Charts must feel top notch and insightful: each on its own cream stage, a loud lead figure with the whole record beside it, summary figures before the rows (average, cheapest, priciest), the bars rising once. "Your extremes" is gone.
9. Trips tab: a little air (not much) between the tabs and the example bar; a hero photo never crosses the screen's edges, it sits in the gutter with its corners; no "After {trip}" row; no counts after section heads like "Coming up".
10. More compact, "not too much space between sections, look at how other apps do it": 12 px between the parts of one block, 16 px to its action, 24 px between sections.
11. The top strip under the status bar is always the page's own ground, never a second colour. Say a list's name once (the chosen tile), not again as a heading. A filter control is one pill named Filter in the same row as the view switch and Select. No counts after chip labels. A row of swiped photos has no shadow band under it. Charts: no cream card behind them unless it earns it; the answer as one big figure; "make this top level".
12. On the chart comp (2026-12-09): nights per year keeps its columns but loses the record line ("De meeste in 2025: 25, +4 op 2024") and the dashed average line; "When you travel" goes ("I won't use it"); the cost chart gets a new try that shows the value better and reads clearer: "simple, but insightful", reel level. Read: no reference lines or record sublines on a chart; one insight said plainly beats a precise but busy plot.
13. Round 2 of the cost chart (a price-against-grade plot and a stay/food split) was turned down: "fully redesign it, more clear, no text that doesn't add value", and "rather no white background". Owner's saved reference: vamshi.work, "Stop adding containers to your UI" (https://www.instagram.com/p/DgEz8nVHwe_/): group with white space, one surface only for the one focus. Seen next to it: uimamun615's finance app frames (https://www.instagram.com/p/DfOxAxcoHg0/): the amount first, soft pill columns with one lit and a floating label over it, round photos as the recognisers. Read: a chart is one figure and one shape on the page's own ground; names appear on demand, not as rows.
14. Round 4 liked ("I like this, but less white space ... give more detail"); round 5's detail bar was "not adding much": the chosen trip's parts became figures (each with its difference from the average) and the name left the column's label. Approved and built ("bouw het").
15. Your Europe's counter and country sheet (2026-12-09): the ring "4 van 43 landen" half behind the map is not clear or insightful; "Toon bewaard" and "Markeer als geweest" read as "random text" and their difference is unclear. Read: a count says what it is part of and what is next; an action on a sheet is a real button that says what it does, and a button with nothing behind it (0 saved) is not shown.
16. Adding an earlier trip (2026-12-09, a screenshot of the inline form under "Eerdere reizen"): "the questions are not professional", "the UI is still very ugly", it "is really important": a professional, very clean way to add a past trip where the traveller chooses how detailed to go. Read: questions are short labels a product would print, not chatty sentences ("Waar ben je geweest", "Geef deze reis een naam, optioneel"); no grey band behind the actions, no washed-out disabled pill as the loudest thing; the essentials (places, dates) are one calm card and every extra level of detail is a visible, optional choice, never a wall of fields.
17. Round 4 notes (2026-12-09, phone screenshots): the strip above Add a booking and Sign in still showed a second colour: "one colour, all the way up, super important". An empty list is "just one line of ordinary text": an empty state is the house state picture with a way on. A gap in the middle of a row is filled by the control that is there (the List or Map track grows and says its word), not left empty; counts under a list's tile go. A date pop-up must look modern. Opening a past trip must not drop a white section under its card: a tap opens it to edit, in the same clean sheet it was added in, and every trip, planned or added later, reads the same. A button keeps its background (Add a past trip as a pill). Badges are tappable with extra information and the same set everywhere. An error is a notice that pops up, never "random text" under the actions.
18. The tabs Reizen, Bewaard and Jouw Europa (2026-12-09, a screenshot of Plan's switch): the same as Plan, a cream track with a hairline, a terracotta filled rounded rectangle for the chosen one, titles only, never a count.
19. Badges and shared lists, round 5 (2026-12-09): a badge's detail is "not nice yet": no white card, graphical, "outstanding". Shared-list cards must match ordinary list cards: one card for all lists and trails, a much bigger photo on the left, the text on the right; the faces button in the list's head is ugly, remove it. On the first comp: "just make the photo bigger"; a note must not sit under the card but behind a notes button that opens a nice view of everyone's notes; likes and the icons are good; the price needs more, "make the UI really insightful", the bed and food prices too, "in a custom style"; the place and its flag sit on the photo to save space, the price may too; the same card for unshared lists and for trails (no price there); the title not too big.
20. Read in the owner's saved posts (Instagram, 2026-12-09). pendevhq "One brief made this" (https://www.instagram.com/p/DgXt7-ggcjb/): a travel app in cream and terracotta; the stays list "Lisbon 12-16 May" shows tall photo cards with the name in a light serif and the price per night as a chip on the photo, the place's page has small tinted fact pills (22° in May, €€, 2h 45 from LHR). A property app in the same saved set: "Featured listings" photo cards with the price set on the photo's lower edge and a small Map pill floating over the list. arshan.adili "what happens when users turn your app sideways" (https://www.instagram.com/p/DgezX06yZz5/): a stay card ("Oia cave house") keeps its book button and its price line visible in every orientation. Read: the photo carries the identity (place, flag, price); the text column carries the insight, not the name again.
21. Past trips in Your Europe (2026-12-09, phone screenshots): one photo across the full width "does not give much value"; make the photo smaller and put on the right, "visually really top", what the trip cost, the rating the traveller gave if there is one, and the rest that matters. A name on the map's photo pin must never be cut off with dots ("Noge..."): show it whole.
22. On comp round 5c (2026-12-09), approved ("je mag ervoor gaan") with: the bed and food prices each with a small icon, nicer; flags with the country; notes only behind a button that opens them, never text under the photo. Then on three crops: the two-tone bar over bed and food "certainly away"; the trail card's UI "must be much better", and the label on its photo nicer; a past trip's cost split goes behind a collapsed button that opens the detailed split with icons, "super clean". Read: no split bars; a figure with its icon says the part; detail sits one tap away, not on the card.
23. Round 6 on the built cards (2026-12-09, phone crops): the words "bed" and "eten" under the figures go, and "van 3 hier" goes; "better icons for bed and food"; the faces push the notes button away: "optimise the placing, make sure everything is clean"; the label on the photo (the cream glass pill with a terracotta disc and "7 u 50") "looks AI"; "UI, structure and hierarchy of the info must be much clearer!!!"; "maybe the heart on the photo?"; a walk shows "just the area and the country, like places, and the details on the right", and its title was cut off; the badge line "Bezoek Estland, Letland, Litouwen" goes ("it is already under it", the stamps name them); the past trip's "Verdeling" pill: "much more professional, not the white background!". Then: "a full L2 deep task for the text on the photo and beside it, so the whole Reizen tab is top notch and clean; capture every possibility, then propose, I will approve". Read again in the saved set (vamshi.work, pendevhq, arshan.adili above): no boxes in the text column, spacing makes the groups, one surface for one focus; a quiet line "area, country" under the name; small icon chips only where they carry a figure. Read: a card has one fixed skeleton for every kind and state, with fixed slots so nothing pushes anything; a label on a photo is plain and quiet, never a coloured disc in a glass pill; a line the next element repeats goes.
24. The countries sheet "Landen waar je bent geweest" (2026-12-09, a phone screenshot: a white card with a region badge "Groot-Brittannie en Ierland, 0 van 2" at the top, then every country as an outlined white pill with its flag, the chosen one filled terracotta, "Staat al op je lijst door een reis" under them, Klaar bottom right): "this must be much better"; the white background "really ugly"; the buttons with the black outline and white background "not nice"; "Staat al op je lijst door een reis" goes in any case; "fully redesign it, more custom, more clean, no white background, based on the reels, really modern, unmatched UI"; "I like the idea, but give it in a more interesting way so the user really has a wow feeling". Read: picking countries is a moment, not a form: no white card, no outlined chips; the choice itself should feel like collecting (a map, stamps, flags coming alive), on the page's own ground.
25. On the round 5c comp, seen again on a phone (2026-12-09, the shared list card: Porto with the adder's face, "€ 104 /dag" as a cream pill on the photo, rank and meter, the two-tone bar, bed and food tiles, the vote, faces and notes): "already much better"; the bar "is not needed", "the icon with the prices is insightful enough"; "the price on the card I would design a little nicer"; "make sure there is no real gap right of the photo, it must be nicely filled"; "for the rest I think it is really top". Read: keep this card's skeleton (photo left with place and price, insight right); the price label on the photo earns a more designed form; the right column spreads over the photo's full height (top: insight, bottom: actions, the middle filled, never a hole).
26. On the built countries passport (2026-12-09, a phone screenshot: the stamps by region, and a crop of the hero "6 van 43 landen" over "20% van het land in Europa"): "make spacing between sections smaller"; the hero "make the UI more nice". Read: region pages sit close, one rhythm (24 px between pages, 8 px head to stamps), no empty row under stamps without a date; the count and the land share are one composed band (the count big with the total small, the share big on the right behind a hairline), not two loose lines.
27. On the built round 6 cards, seen on the phone (2026-12-09, Hallstatt "€ 1.094" and Malta "€ 849" crops): "the images must all be the same size" (Malta's width is good; Hallstatt's photo grew with its longer price); the heart sits on the cut-out and "the price is literally cut out of the image, I don't understand why you cut the image"; "the section on the right must be much better and clearer"; "much cleaner", "spend a lot of time on this". Read: the photo is whole, one fixed size for every card, never notched or cut by a label; nothing on the photo but the name, its country and one quiet control; the price leaves the photo or sits on it without cutting it; the column reads in one clear order with no wrapped helper lines and no stray counts.
28. The year card and the past trips (2026-12-09, phone crops of the "Jouw jaarkaart 2026" row with Aanpassen and Delen, and a past trip card): "I just want to tap it", not only through Aanpassen, and see the year card; "a better concept" made with Gemini (three directions: photo-led, map on dark umber with a round photo stamp, polaroid collage with a route; https://gemini.google.com was the tool, its AI place photos are layout only), "fine-tuned to the user", "visually cool"; share the card "as a photo, like a photo from your phone", or download it, "as simple as possible", so "travel influencers" love it, "a real overview". The past trip card image "the same as the other image cards in the list", the text "aligned and clear", no "bigger gap between the image" and the column; "Eerdere reis toevoegen" in "the optimal position". Read: a shareable thing opens on a tap and shows itself big, with Share as the one main action; the traveller tunes it in place; every list card in Reizen has one skeleton; an add action sits with its section title.
29. On the round 7 and 8 comps and the built cards (2026-12-09, phone crops of Barcelona, Peneda and the past trip cards): version A wins over B (the ghost card); a name "never splits" inside a word; the column right of the photo is never taller than the photo, "watch your spacing"; the grade "somewhere on the right, like a circle to save space", "in the corner"; "€ 34 onder schatting" right of the cost a night; "de jaarkaart mag weg, ben er nog niet van overtuigd"; the gap between the meter and the bed and food line "too big", "also for other tabs, spacing must be nice and compact"; loved: the Verdeling, the grade ring, the estimate beside the price. Then: the today checklist and money panels "skip the border"; the moon icon level with its text; the column "feels like different things together, no structure", "the visual UI must be really levelled up, a clean distinction between each part"; a past trip could become a log that friends add to. Read: a card column is one ordered stack that fits within the photo; compact rhythm; a figure keeps its unit tight under it.
30. Round 9, three structures for the past trip column (2026-12-09, `round9.html`: A a stat strip, B a ledger, C a facts block): "I love C, het feitenblok, build it!!!", "minimize the spacing between the nights and Kosten toevoegen", and "pro Person" moved up, "closer to the value, really important". Read: a card's facts may live in one soft terracotta tinted panel (the one surface in the column), under a head of figure, unit and controls; the unit sits tight under its figure, and the action follows the panel closely.
31. On the built round 9 (2026-12-09, phone screenshots of Hallstatt and a Frankrijk past trip): the heart on the photo removes the saved place; the notes count "1" is far from its icon and small, "make it really bigger", next to the icon; the flag and "Oostenrijk" on the Hallstatt photo are cut off, "the image is not clean"; "we discussed variant C, but I don't see it on Hallstatt"; on the past trip the nights block is much wider than Kosten toevoegen, "more aligned", and "a little more spacing, not too much"; "clean up the code so this doesn't happen anymore". Read: an approved structure applies to every card of the family at once; a count sits with its icon; the words on a photo must fit it whole at any width or text size, guarded by a check; an action under a block shares its width.
32. On the live round 10 (2026-12-09, iPhone screenshots): "the flag is cut off", "the blue part of the French flag is not on it" (Safari only; the Chrome screenshots looked whole), "investigate"; and "the € 11 since you saved it should be in the background with the food and sleep icons". Read: check a look on the owner's own phone engine, not only Chrome; every fact about the price lives inside the facts block.
33. On round 12 (2026-12-09, a Lisbon card: the rank, the track, "€ 11 sinds je het bewaarde" with its arrow in the icons' slot wrapping under its own text, then bed and food, all in the block): "This is fine". Read: the facts block with every row is the approved shape for a saved place, in every price filter; a move line that wraps under its own text is fine.
34. Same day, on that Lisbon card: "make sure that the note icon does not overlap with the per dag per persoon", and "the per dag per persoon can have a mini little more spacing under the price". Read: the unit stays close to its figure but never touches the controls beside it; a few pixels of air are welcome.
35. Friends, round 1 (2026-12-09, phone screenshots of the Friends page): the strip at the very top of the phone "has a different color than below", it must be the app's colour; "Nodig een vriend uit" (the loose cream pill top left) "not optimized enough, put it somewhere more nice"; the empty state "I don't like", "I don't see an example" as in Reizen, and the example must "show everything vrienden can do, even if someone has no friends"; after naming a new kring, "Er is niets verloren" appears as "random text under the button", "the UI needs to be better there"; a new group must also invite "people that are not yet on Viantra" (a link they open) and must go to the next step without friends; call it "nieuwe groep", not "kring"; "Nieuwe groepsreis" is "really ugly, like it was before", buttons not aligned, and creating one failed ("lukte niet, probeer opnieuw"), "really important". Read: an empty page shows what it will hold (real-looking examples on the page itself, marked Voorbeeld), invite lives where the people are (a face in the strip), every create screen shares one shape (name pill, faces, the link for outsiders, one go pill), an error is a notice above the go pill with Opnieuw. Comp: https://claude.ai/artifact/1Vcpr83iBv1SThFene6ZM4
36. Friends, after approving the round 1 comp (2026-12-09): the example "must be the same as in Reizen", in its style; a person who is not on Viantra yet can still be added to a group "a bit like in Tricount", and later picks "which person that is" from the invitation, so the group goes on to the next steps; the "Nieuw" button needs a better place; "Vrienden" at the very top; the button that shows what you share with friends "must be visible and very professional"; look on Instagram for the level. Read: people come before accounts (a named seat now, claimed later); the example borrows Reizen's example pattern, not a new one; the share action is a first-class control in the head, not a face in a row.
   Frames read for it (2026-12-09, owner's Chrome, read only): https://www.instagram.com/p/DTuuQgCkTKe/ (nina.skrbic_, frame 1, a chat app): a big two-line title at the very top, then a row of round faces that opens with an outlined "Add" circle, each face named under it; take: invite is the first face of the people row, the title owns the top. https://www.instagram.com/p/DbxblpOjEFr/ (hosein.b3h, frame 1 of the carousel, a social prompts app): the empty state is one centred mark, one short title and one pinned dark pill at the foot; take: an empty page is a picture, a line and one way on, as Reizen already does. Comp: https://claude.ai/artifact/ApwHpTHHEGnX8YuH8ddUiZ
37. On the round 2 comp (2026-12-10): "I agree"; "the color of the voorbeeld needs to be the same as the one of Reizen"; go over all the UI again and make it "more clean, more professional, more insightful, more clear, more modern", "keep it as simple as possible", "really focus on delivering the value"; build everything and deploy. Read: reuse the exact part another tab already has (Reizen's example bar, its empty state) instead of a look-alike; when in doubt, take a step out (the share buttons left the create screen for the group itself).
38. The owner's audit ask (2026-12-10): go over "each single thing" of Reizen and Friends in every combination (many or no friends, trips, saved places), find what is not yet optimised and fix it; reel-level, "as simple as possible for the user", "don't let them do too much". Read: fewer taps and fewer things on screen beat more features; every state, also the empty and the crowded one, is designed.
   Saved posts read for it (2026-12-10, owner's Chrome, read only): https://www.instagram.com/p/Dgf3UO4Auje/ (ose.builds, a calorie app home refined): one hero figure, one goals block, one list, one plus button instead of an action on every row, text contrast raised; take: one add action per screen, not one per row. https://www.instagram.com/p/DgbTe9aIbU8/ (kopp, ten navigation patterns): a bottom bar that morphs into the chosen action, a top pill that grows; take: the one action of a screen can live in the dock area, pinned. https://www.instagram.com/p/DgezX06yZz5/ (arshan.adili, mistakes): half a screen left blank and a bottom button that slides away on scroll; take: no stretch of empty ground, the main button stays put. https://www.instagram.com/p/Dfz2-VJG1Ut/ (ale.uiux, eight onboarding styles, frame on 07 empty state): an empty state with one clear button, a setup that asks one question a step; take: the zero state is one picture, one line, one button. https://www.instagram.com/p/DfJxyPgpH5e/ (a flight app sign-in in a simulator): a warm illustration over a sheet with one full-width pill; take: one primary pill per sheet, social options quiet below. https://www.instagram.com/p/Der7C5Bpbrl/ (viralapplaunch, a short building moment before a result): a one to three second "building your plan" beat; take: a staged arrival after a create step reads as earned, never longer than a beat.

## Owner's reference: the glass tab bar (2026-12-10)

A screen recording from the owner's phone (7.7 s, 1170 x 2532, a native sports app's tab bar, not ours to copy beyond the bar), with the note: "look at the footer ... I like the gloss styling and the sliding motion. Keep everything the same. The only thing that you can change is the colour", and "really as low as possible" on a phone, because Viantra is a web application. Saved Instagram posts of the same bar were mentioned. What the frames show, measured at 390 px:

1. **The bar.** One capsule of near-white glass (the page faintly visible through it, blurred), 62 px tall, 21 px in from each side and 21 px over the bottom edge, the home indicator in that gap. A soft shadow under it, a bright one-pixel rim. Content scrolls under it to the bottom edge.
2. **The places.** Five of equal weight, icon over word, the icons grey, the words ink at about 13 px, regular weight. The place showing: icon and word in the brand colour on a neutral grey pill, 74 by 54 px, 4 px inside the bar; the first and last pill touch that 4 px margin, so the pill is wider than a fifth of the bar. A count badge at the icon's top right.
3. **The motion (60 fps).** A tap: the pill lightens (frame 14), lifts into a clear lens a third taller than the bar with a bright rim and an iridescent fringe (16), crosses to the new place in about 100 ms, stretched along its way (16 to 22), holds there with the place under it magnified (22 to 30) and shrinks back into the grey pill (30 to 36): about 370 ms. The whole bar swells a little while the lens is up. The new place turns to the brand colour as the lens arrives.

**Taste note, same night (owner, a screenshot of our first build on the phone: "This is glass not white", corrected to "White not glass").** The bar is white, as in the recording, where it measures pure white even over a red banner; only the darkest of the page ghosts through it, and the page fades into a white edge at the bottom. A first reading of the note made the bar see-through (two thirds white); that was wrong and is undone. Keep the bar white.

**Taste notes, later the same day (owner).** "The footer doesn't necessarily need to be white ... find something that fits with my application"; and Instagram's bar: "when you're scrolling, the footer automatically gets smaller, and when you click on it, it gets larger", with the same light vibration on the press. Then, on the colour options: "warm tints are fine!!", which loosens the 2026-11-28 "no peach anywhere" note (the tokens file says so where it lives). Five bars were rendered on the app (ink, sand, apricot, terracotta, umber) and the owner picked terracotta with a screenshot: "I like this". Built: terracotta glass, white words and cream icons, the place showing in terracotta 700 on a white pill. The bar shrinks to its icons while the page scrolls on and grows on a tap or the way back up.

**Taste note, the same evening (owner, after trying the terracotta bar).** "Try to make it really smooth, so test it in the app. It needs to feel smooth, feel nice. And also when I press a button, I can swipe ... to another tab ... I want to be able to drag it with me and not just click on the other tab ... That's how the current apps do it. And make it clean, because now I see already a bar that is being pushed. That makes a lot of movement." Read: one moving part, the pill; nothing else swells, grows or flashes (the recording's lens and bar swell are dropped, which loosens point 3 above for Viantra); the pill follows the finger along the bar like a native tab bar and settles into the place it is let go on, with a light tick per place crossed; whatever it covers reads terracotta, so the place under it is never a white glyph on a white pill. Smooth is measured, not felt: every frame of a drag and a slide under 34 ms on a phone CPU four times slower, the slide on the compositor while the next page renders. Built: solid terracotta, no blur; the pill carries a terracotta copy of the places.

Built as the dock (HANDBOOK "The dock"): the same bar, our terracotta for the brand colour (700, for contrast on the pill over a photo), our cut-paper icons and Overpass, the + as the middle place. Looks this loosened: note 12 on checkpoint F (a flat paper bar flush on the bottom edge, the + a disc half above it) is replaced; the bar floats and nothing rises over it.
