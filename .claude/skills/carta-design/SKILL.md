---
name: carta-design
description: The app's house style and way of working (the footpath style, decision 0012): stone ground, umber as the paint, the blaze, the signpost plate, the relief from real peaks, the price formation, Overpass. Use for any change a traveller sees in continent-app: a screen, a section, a component, a colour, motion, copy, a recording, the home page. Wins over every other design source. Always pairs with the impeccable skill.
---

# The house style

Viantra is a trip planner to explore Europe with, and it shows what each day really costs. Whoever plans, the money is always on the table, so trust in the numbers is the product. The house style dresses prices in **the furniture of a European footpath**: the blaze painted where you choose, the signpost plate that holds a place, a time on foot and euros as one unit, the relief drawn only from a place's real peaks, and the formation, where getting there, the bed and food couple in front of the day figure. Modern, unique, alive, clean and honest.

This skill wins over every other design source (CLAUDE.md says so).

## 0. Picture first (decision 0019), the automatic loop

The look the owner wants is the look of three Instagram accounts: **zeepalm.labs, uiux.build and _averaks_** (plus adrien.ninet and the owner's saved reels, 2026-11-28). Their visual language, frame by frame, is in `references/reels.md`. Every visual task runs this loop by itself, without the owner having to push for it:

1. **Pick the target.** From `references/reels.md`, choose the two or three reference frames closest to the screen's job (a home, a list, a detail, an onboarding, a sheet). Name what each one gives: ground, depth, imagery, type, motion.
2. **Make the comp before code.** Build a hi-fi comp of the screen at phone and desktop (an HTML artifact with real data and the app's real photos, colour graded; or a generated image with `imagegen-frontend-mobile` for the phone). Put it next to the reference frames.
3. **Self-check against the target, not the rules.** Hold the comp next to the frames at the same size and answer: does the ground have atmosphere, do things have depth, does the imagery carry the screen, is there one hand-made element, is there one staged arrival? Any "no" is fixed before the owner sees it.
4. **The owner says yes to the comp** (an artifact with before, comp and the reference frames described side by side). Nothing in the app changes before that yes.
5. **Build to match** in tokens and kit, then run section 9 and judge side by side with the comp. The owner's eye beats a rubric score.

**Your input is written down, the same turn.** When the owner sends a reference (a reel, a screenshot, a site, an account) or a taste note ("too white", "more like this"), add it to `references/reels.md` (what it shows, in words, with the link) before designing, and the newest owner input wins over every older look rule in these files. A look rule that keeps blocking what the owner asks for is removed or loosened in the file where it lives, in the same change, and the report says so. The owner never has to repeat a preference.

What binds whatever the picture shows is section 1. Everything in sections 2, 5 and 8 that is a look default gives way to the approved comp; the report lists which defaults it overrode.

The owner's own taste and the loop of working with them (spacing, sizing, grounds, buttons, graphics, words, reading their Instagram in Chrome, from comp to deploy) are distilled in the `owner-eye` skill (`.claude/skills/owner-eye/`); load it with this one for every visual task.

Read, in this order:
1. `BRAND.md` (the promise, the brand lines, the voice, the logo and colour story; it wins on tone), `PRODUCT.md` (who, the vocabulary, the number rules, the banned words) and `DESIGN.md` (every token, part and rule with values) at the repo root.
2. The reference file for your screens in `references/`: `explore.md`, `place.md`, `outdoors.md`, `plan.md`, `trip.md`, `account.md`, `home.md`, `brand.md`, and `shared-product-rules.md` for rules every screen keeps. `reels.md` is the visual target for every screen (section 0). Their product rules bind; their look sections were written by each screen's lane (2026-11) and win over any older dated section in the same file. `app-rules.md` is a pointer; `_split-log.md` records the 2026-11-15 split.
3. `docs/design/craft-guide.md` for general practice (process, tools, judging).
Token values live in `continent-app/src/styles/01-tokens.css` (copied in `assets/tokens.css` for sketches; the app file wins). The live index of every part: `/?styleguide`.

## 1. What binds, always

- **Every function stays.** A visual change never removes a feature, a control, a flow step, a setting or a data field, and never changes what a button does (owner, 2026-11-13). A secondary control may move into a menu only if it stays reachable and behaves the same. If a visual idea needs a logic change, write it down as a suggestion; do not build it.
- **Honest numbers.** Every euro through `formatMoney()`. No made-up figure; a missing one is "Not yet" and stays out of every sum. A total is the engine's own total, and the printed lines add up to it exactly: round the lines so they sum (the cent that is left goes to the largest line), with no "Rounding" line (owner, 2026-12-02: "what does it mean, can you remove it?"). The flight price comes from Google Flights; no screen prints its source, checked time or "prices may have changed" (owner, 2026-12-01 and 2026-12-02: "this can't be mentioned", "remove this", the flight's own detail included; this replaces T840). "Book" is the door to the live price, and a flight that is an estimate still says "estimate".
- **Accessibility.** Text 4.5:1, marks 3:1 (`scripts/ci/token-contrast.mjs`), 44 px targets, a visible 3 px focus ring, reduced motion shows the end state, colour never alone, real links and buttons, axe serious and critical 0.
- **Copy.** No em or en dashes, no middots as separators, no banned words (PRODUCT.md), six languages through i18n keys, sentence case, the vocabulary in PRODUCT.md (one name per object). Minimal text: no unit sentences or sublines the context gives; the unit is said once.
- **One accent:** terracotta is the only colour on a page (BRAND.md "Colour"). Licensed photography with its credit; never AI pictures of places.

## 2. The look in one screen

The current defaults, which an approved comp (section 0) may override: atmosphere on the ground, soft depth, glass on a floating layer, tints, a graded photo, a choreographed arrival. `DESIGN.md` "Overview" says which rules hold whatever the look; everything else here may change through the tokens and the kit.

- Ground stone `#eef0ea`, paper `#ffffff` for sheets and cards, ink `#1e2421`; terracotta `#a54a26` (the `--umber-*` scale) is the one accent: the main action, links, every chosen thing, the blaze, the route and the chosen pin. A chosen chip fills solid. Delete, warnings and best value are ink. No second accent and no tinted boxes, with one exception the owner asked for (2026-12-02): in money balances between people, green means you get money back and red means you owe, each always with a plus or minus sign and a word, both passing contrast as tokens; nowhere else.
- Overpass for every word and figure with tabular figures; Sofia Sans Extra Condensed for plate names only; nothing under 12 px.
- Radius: 8 controls, 12 panels and sheets, 16 photos and cards, pills for chips, wagons and segments. Panels flat on a hairline; only floating things cast a shadow.
- The figure is always the loudest thing in its row or card.
- Selected: the wash, umber 800 text, an umber edge, and a mark (tick, paint bar, thumb or blaze).
- Text on a photo only with a scrim that passes contrast at its worst point; never on the relief's contours; no side stripes; no blaze as decoration; no plate as an ordinary card.

## 3. Build with the parts

Use the kit (`src/components/ui/`: Button, IconButton, Chip, Segmented, Tabs, Switch, Field, Card, CostRow, Money, DialogSheet and the rest) and the house parts (`Blaze`, `Plate`, `ScorePlate`, `Formation`, `Rail`, `RailCard`, `ReliefBand`, `StateBlock`, `Skeleton`, `NotYet`, `WorldTile`, `Figure`), the icons in `src/components/HouseIcons.jsx`, and the tokens. A screen's own CSS reads roles (`--surface`, `--text`, `--action`, `--select-bg`...), never a new hex, never a legacy name (`--paper`, `--ink`, `--accent`), never a literal duration, font size or radius (`node scripts/ci/design-lint.mjs` flags them). If the kit lacks something, ask for it (a foundation request) and build the closest thing from tokens meanwhile.

## 4. Three angles, every time

Design and check every screen at phone (390 x 844, holding at 360), tablet (820 x 1180 portrait and 1180 x 820 landscape) and desktop (1440 x 900, and 1920). A tablet is its own layout: two panes where content allows, toolbars that wrap or move extras into a More menu, never a stretched phone. Run the width sweep (360, 390, 600, 768, 820, 1024, 1180, 1280, 1440, 1920): no horizontal scroll, no overflowing element. Touch and pointer both work; hover is never the only way.

## 5. Alive, from one system

Every selection, toggle, add, save, step and screen change answers from the interaction kit (DESIGN.md "Motion & Micro-interaction"): the press springs back on `--ease-tick`, a selection paints, a switch thumb springs, a saved thing pops, a sheet follows the finger, a figure the traveller changed rolls once with a delta note (`Figure`). Overshoot only on the control the finger touched; figures, plates, pins and surfaces settle. One signature moment per screen, which may be a staged arrival when the traveller opens the screen (under about 700 ms, once per session, settle curve, reduced motion shows the end state). Never animate a price the traveller did not change, or list order while reading. Haptics (`src/lib/haptics.js`) are welcome (owner, 2026-12-01: "all for haptics"): a light tick on every tap that does something, navigation included (a place in the dock, the +, a tab, a selection, a toggle, a step, opening or closing a sheet), and a firmer one on a commit (save, send, invite, plan, delete). Always through the kit and on the tap itself, never on pointer down, scroll or hover, and never twice for one tap. Reduced motion: the end state at once.

## 6. Always use impeccable

Every design task runs through the **impeccable** skill; it is the craft engine, this skill is the brand.
1. Context first: `impeccable context --target <file>` once per session, then the surface brief for the area.
2. Pick the command: `polish`, `animate`, `layout`, `distill`, `bolder`, `delight`, `critique`, `audit`, `clarify`. Home is **Persuade**, app screens are **Operate**.
3. Read `reference/craft-floor.md` right before editing UI.
4. When done, `impeccable detect --json <changed files>` once and fix what it finds.
5. Bounded verification: build, inspect all three angles together, fix in one batch, check once more, stop.

## 7. How a design task runs

0. **Target and comp** (section 0): reference frames from `references/reels.md`, a comp, the owner's yes.
1. **Read** PRODUCT.md, DESIGN.md, this skill and your screen's reference file.
2. **Map the screen**: its one job, its main action, the information order, every control it has today (that list is your function-parity checklist).
3. **Build** from the parts and tokens; restyle, never remove.
4. **Check**: a fast build served statically (CLAUDE.md commands), screenshots at 390, 820, 1180 and 1440, the width sweep, `verify_axe.mjs`, the `verify_*.mjs` scripts for the screen, `npm test`, `npm run lint`, `design-lint`, `token-contrast`, `verify_relief.mjs` if it draws a relief.
5. **Judge**: screenshots side by side with the approved comp and its reference frames first; then the rubric in `docs/design/craft-guide.md` for the hard criteria only (accessibility, honest numbers, three angles, every function).
6. **Report** with crew's `document-run`: screens checked at three angles, before and after, what departed from DESIGN.md and why, how to undo.

## 8. Never

- Remove or change a function to make a screen look cleaner.
- Text on a photo or the relief's contours; a relief without real peaks and a printed height; a relief in a list header.
- A side stripe or coloured top border on a panel; a blaze as decoration; a plate as an ordinary card.
- A sparkle icon for AI, or an "AI" logo or tag on a choice or button (owner, 2026-12-01: say in words what Ask does instead), a globe, a compass rose, a plane with a dashed trail, emoji, AI-generated photos of real places.
- Gradient text, card in card in card, an eyebrow above every heading, one big radius everywhere. (Glass, blur, soft gradients on the ground and soft shadows are tools now, used when the comp calls for them; decision 0019.)
- A made-up number, a sum of rounded lines presented as the total, "free forever".
- An em or en dash.

## 9. Before you ship (the seven questions, plus three)

1. Is the screen's one job and main action obvious in 5 seconds at 390 and at 1440?
2. Is every function it had still there, working the same?
3. Does it read as the house style with the logo hidden (blaze, plate, formation, relief where real), from tokens and kit only?
4. Does every figure come from data through `formatMoney()`, is a missing one "Not yet", and does every sentence match the data?
5. Contrast, 3 px focus, 44 px targets, keyboard paths, axe clean?
6. All six languages fit (German for length), no dashes, no banned words, no redundant text?
7. Did impeccable's detector run clean, and is there one thing left to remove?
8. **Three angles:** phone, tablet and desktop each deliberate, and the width sweep clean?
9. **Interaction:** does every selection, toggle, add, save, step and screen change answer from the interaction kit, with haptics only on commits, and does reduced motion show the end state?
10. **The target:** next to the approved comp and its reference frames at the same size, does it read as the same level: atmosphere, depth, imagery, one hand-made element, one staged arrival?
