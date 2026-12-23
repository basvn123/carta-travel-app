---
name: owner-eye
description: How the owner wants Viantra to look and feel, and how a visual task runs with them, distilled from every round from the first house style (2026-11-13) to the My trips list cards (2026-12-09). Use for any screen, section, card, sheet, chart or control a traveller sees, before the first sketch and again before shipping: what "reel level" means to the owner, spacing, sizing, colour, grounds, buttons, graphics, copy, what they love and reject, how to read their Instagram references in their Chrome, and the loop from comp to deploy. Pairs with carta-design (the house style) and impeccable (the craft engine).
---

# The owner's eye

The owner builds Viantra to look like the best app concept reels on Instagram, not like a tidy product. They judge with their eye, on their own iPhone, from screenshots and crops, and they say what they see in short, direct words. This skill is what they have taught so far, so they never have to say it twice.

It sits next to two others. `carta-design` is the house style (tokens, parts, the rules that always bind). `impeccable` is the craft engine. This skill is the owner's taste and the way of working with them. Where they differ, the newest owner note in `.claude/skills/carta-design/references/reels.md` wins, then this skill, then any older look default. The rules in carta-design section 1 (every function stays, honest numbers, accessibility, copy, one accent) always bind.

How the taste grew, round by round, with the owner's own words: [references/journey.md](references/journey.md).

## 1. The level they expect

- **Reel level, "wow feeling".** The bar is the strongest frames of zeepalm.labs, uiux.build and _averaks_ (plus adrien.ninet and the owner's saved reels). A tidy, correct screen built from rules reads as "generic" and is sent back. Quality comes from materials: imagery that carries the screen, atmosphere on the ground, soft depth, one hand-made element, one staged arrival, confident type.
- **A small part gets the same craft as the hero.** Every pill, label, count, chip, icon, chart and empty state is designed. The owner zooms in on details: a flag 2 px off, a "1" too far from its icon, a unit 5 px into a chip, a block 20 px wider than the button under it. They notice, every time.
- **"Clean", "professional", "custom", "modern", "insightful", "simple but effective".** These words recur. Clean means: one order, fixed slots, nothing loose, nothing pushing anything, nothing cut.
- **Bullet proof.** A fix holds for every state, every kind of card, every price filter, every width and every language, not only the one in the screenshot ("irrespective for which filter I choose"). When something breaks once, add a check so it cannot come back ("clean up the code so this doesn't happen anymore"): see `continent-app/scripts/verify_mytrips.mjs` (`__mteClipped`, `__mteUnitHits`).
- **Every function stays.** A visual change never removes logic, a control, a setting or a flow step. A control may become quieter or move into a menu, never disappear.

## 2. Spacing and sizing

- **Compact rhythm.** 12 px between the parts of one block, 16 px to its action, 24 px between sections. "Not too much space between sections, look at how other apps do it." No stretch of empty ground between a heading and what it heads; spare room goes above the main button.
- **A unit sits tight under its figure** ("closer to the value, really important"), with a few pixels of air ("a mini little more spacing"), and it never touches the controls beside it.
- **Nothing overlaps, nothing is cut.** No ellipsis, no clipped word, no flag cut by its frame, no name split inside a word, no chip running off the edge. Text wraps and its box grows; words on a photo shrink to fit (never under 12 px) and are measured.
- **Aligned edges.** An action under a block takes the block's width. Figures in one block start on one line: an arrow takes the same slot as the icons above or below it.
- **One size per family.** Every photo in a list is the same size, whatever the text beside it. The column beside a photo never runs taller than the photo.
- **No gap left empty.** A hole in a row or right of a photo is filled by what is there (the track grows and says its word, the column spreads over the photo's height), never left blank.
- **Targets stay 44 px** even when the visible chip is 30 px; use negative margins, not smaller targets.

## 3. Colour and grounds

- **Terracotta (the umber scale) is the one accent**: the main action, the chosen thing, links. The brown stays the brand colour. A chosen tab or chip is a terracotta filled rounded rectangle; idle is quiet.
- **Grounds are the warm sand and stone, one colour all the way up.** The strip under the status bar is the page's own ground, never a second colour ("super important").
- **Avoid plain white.** No white cards, white sheets, white backgrounds behind charts or rows of icons ("this makes it more ugly", "really ugly"). Sheets have a sand ground with the rows together on one cream card. Use a soft terracotta tint (about 8 to 11 percent) for the one surface that groups facts.
- **No dark umber grounds with orange glows** ("AI slop"), no teal ("AI blue"), no gradient text, no second accent. Saffron only as the one "together" mark; green and red only in money balances, with a sign and a word.
- **Photos carry the screens**: licensed, warm, graded as one set; never AI pictures of real places.

## 4. Buttons, controls, icons

- A button keeps its background (a pill), never a loose text link where an action matters; no black outlines on white pills.
- A state is a designed control (icon, value, action), not loose text and a text button. One pill named Filter in the same row as the view switch and Select.
- Segmented tabs as in Plan: a cream track with a hairline, the chosen one terracotta, titles only, never a count.
- Our own icons (`HouseIcons.jsx`, the line icons in `ListCard.jsx`), drawn for the job: bed and food, a speech bubble with lines for notes, a plus bubble to add one. A count sits right beside its icon, bold and big enough to read. No sparkle or "AI" tag.
- Dropdowns never leave the screen; prefer a control inside the sheet (a stepper). Date pickers look modern.
- Interactions feel alive: the press springs back, a selection paints, one staged arrival per screen, a light haptic tick on a tap that does something, a firmer one on a commit. Reduced motion shows the end state.

## 5. Graphics, charts, imagery

- **A picture before words.** Show a trend, a tally, an overlap or a split as a drawing first; if a picture needs a sentence to be read, redraw the picture.
- Charts: one loud figure and one clean shape on the page's own ground; clear axes when time is on one (a real time axis, real points only); no reference lines, record sublines or legends that add nothing; "simple, but insightful".
- No split bars that need decoding ("the icon with the prices is insightful enough").
- On a photo: the name, its flag with the country, and one quiet control (the heart). Never a cut-out or notch in the photo, never a coloured disc in a glass pill ("looks AI"). Flags render in a whole-pixel frame (Safari draws fractional, rounded, ringed SVGs off).
- Detail sits one tap away (a collapsed Verdeling, a notes button that opens everyone's notes), never as loose text under a card.
- Picking things is a moment, not a form (countries as stamps on a passport, not outlined chips on a white card).

## 6. Words

- Minimal text. No helper sentences, no unit sentences, no "explaining" sublines, no counts after labels or under tabs, no line the next element repeats ("it is already under it").
- Say it the way a friend would ("Lagos is €170 cheaper"), never a spreadsheet of labels and values.
- Questions are short labels a product would print ("Waar ben je geweest"), not chatty sentences.
- Never print a price's source or checked time, never a "Rounding" line; lines add up to the total.
- An error is a notice that pops up, never random text under the actions. An empty state is a designed picture with one way on, never one line of text.
- The owner reads the app in Dutch on the phone: check the Dutch strings fit, and German for length.

## 7. Their Instagram, in their Chrome

The owner has given permission to open Instagram in their own signed-in Chrome and read it, to find reference frames (owner, 2026-12-09: "you can search Instagram Reels in my Chrome browser ... you have permission to open it").

1. Load the Chrome tools in one ToolSearch call (see the chrome-browser skill), call `tabs_context_mcp`, open a new tab.
2. Read only: the reference accounts (`instagram.com/zeepalm.labs/`, `uiux.build`, `_averaks_`, `adrien.ninet`, and the per-part accounts in reels.md), a post (`instagram.com/p/<code>/`), the owner's saved posts (their profile, then Saved), or a search (`instagram.com/explore/search/keyword/?q=<term>`, terms like "travel app ui", "flutter card", "price chart app").
3. Never like, save, follow, comment, message, post or change a setting. Never type anything personal into a search. Close the tabs you opened.
4. For each frame you use, write in reels.md, the same turn: the link, the time in the reel, what it shows in words, and what you take from it. Describe; never copy art, logos or wording.

## 8. The loop with the owner

1. **Read** the newest notes in reels.md and `references/journey.md` for the screen's family; list every function the screen has (the parity list).
2. **Find the target**: two or three reel frames for the screen's job (reels.md, or a fresh read in Chrome).
3. **Comp first**: an artifact with the real app's data and photos (via `mcp__claude-artifacts__*`), phone first, sometimes two or three variants (A, B, C) for the owner to pick; or crops of the built screens before and after. Nothing in the app changes before the owner's yes ("build it", "this one", "je mag ervoor gaan").
4. **Build** to match, from tokens and the kit; restyle, never remove.
5. **Check like the owner looks**: render at 360, 390, 820 and 1440 with the mock data (`?tab=trips&savedmock=lots|years|firstpast`) and with the owner's own case (real saved places, their price filter: `&g=1&pv=t&ps=d`); measure overlaps, clipping and alignment in the DOM; crop the parts they will zoom on at 4x; think of Safari (WebKit draws some things differently from Chrome).
6. **Show** the crops with `SendUserFile` next to their screenshot; one short line for each change.
7. **Ship** when they say so ("build and deploy"): commit on a `p15-` branch, fast-forward main, `node scripts/ship.mjs --live`, then tell them it is live and to close and reopen the app (their phone may hold the old version; check the time on their screenshot against the deploy).
8. **Write it down**: their words as a numbered note in reels.md, the behaviour in `docs/HANDBOOK.md`, the status in `ROADMAP.md`, the round in the run report. When a note blocks an older rule, loosen the rule where it lives.

## 9. Before you show anything

- Would this sit in the same grid as the strongest reel frames?
- Is any word cut, any flag clipped, any count far from its icon, any unit touching a control?
- Do the edges in each block line up, and does the column fit within its photo, at 360 too?
- Is there any white card, any second ground colour, any helper line, any count after a label?
- Does it hold for every kind of card, every state and every price filter, not only the one in the screenshot?
- Is every function still there?
