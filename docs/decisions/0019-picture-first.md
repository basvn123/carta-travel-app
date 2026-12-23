---
status: accepted
date: 2026-11-28
decided-by: Bas
---

# 0019 · Picture first: a target image leads, the look bans become tools

> Supersedes in part [0012](0012-house-style.md): its look bans (no gradient, glass, glow, tint or entrance motion; panels always flat) become tools a target picture may call for. Its palette, type, signature parts and the fixed rules stand.

## Context
On 2026-11-28 the owner reviewed three careful, rule-abiding directions for the Plan page and rejected all three as generic: "why does it feel so generic, and still not how I want it to look?" The reference was the Instagram reels the owner saves, above all zeepalm.labs (Flutter UI concepts for Airbnb, Uber, Booking and a trip map). Those screens get their quality from materials, not layout: art-directed photography with one colour grade, an atmospheric background (haze, soft gradient, an illustrated scene), soft depth, one hand-drawn element and a choreographed arrival.

The workflow blocked every one of those materials:
- **Rules first, picture never.** The house style grew from critics and judges and is mostly bans: no gradients, no glass, no tinted boxes, flat panels on hairlines, no entrance motion. Each is reasonable alone; together they leave a safe, sterile middle.
- **Committees average out taste.** Crew critics and rubrics reward rule-following. No step asked "does this look like the picture the owner wants?"
- **Words, not a target.** The brand research already found it (aiyana_creative, 2026-11-22): give Claude real references, not adjectives. The house style was still adjectives and rules.
- **Translation back into the rules.** The Plan run read the reels correctly, then listed most of what made them good under "what we leave out".

This is the same failure decision 0006 named on 2026-10-30 ("rule-abiding designs as flat"); the 0012 house style rebuilt the bans.

## Options considered
1. **Keep the bans, push harder on layout.** Already tried three times; produces the same flat result.
2. **Drop the house style.** Loses accessibility, honest numbers and the recognisable parts.
3. **Picture first.** A target picture the owner approves leads every visual task. The fixed rules still bind. The look bans become tools the picture may call for. Judges compare against the picture.

## Decision
We chose **option 3**.

**Always binding, whatever the picture shows:**
- Accessibility (DESIGN.md fixed rule 1), measured where text sits on a gradient, a photo or glass, at its worst point.
- Honest numbers, copy rules, six languages, every function kept.
- Licensed photography. No AI-generated pictures of real places. Generated or drawn illustration of non-real scenes is allowed.
- Tokens and kit only (DESIGN.md fixed rule 5): a new look becomes new tokens in `01-tokens.css`, not literals.
- One accent for action and choice: terracotta means "do this" or "chosen". Atmosphere may use other colours (a photo's own tones, a wash), never for a control or a state.
- Gate V is the logo; no sparkle icon for Ask.

**Now tools, used when the target picture calls for them:**
- Atmospheric grounds: soft gradients, washes taken from the page's photo, haze, an illustrated scene behind the top of a page.
- Depth: soft shadows and layered cards, not only on floating things.
- Glass and blur on a layer that floats over imagery or a map.
- Tinted surfaces and a second surface colour.
- Text on a photo, with a scrim that passes contrast.
- One choreographed arrival per screen (staged, under about 700 ms, reduced motion shows the end state).
- Display type that differs from Overpass, when the picture needs it.
- Colour grading of licensed photos (one grade per surface).

**The new order of a visual task:**
1. **Target first.** Collect two or three reference frames the owner picks (reels, shots, sites), or make a comp with `imagegen-frontend-mobile` / `image-to-code`. The owner says yes to the target before any code. It goes in the run folder with a note on what to take from it.
2. **Name the departures.** List which defaults the target overrides. That list is the brief, not a risk.
3. **Build to match,** in tokens and kit.
4. **Judge side by side** with the target at the same size. The owner's eye is the final judge; a rubric score never overrules it.

## Consequences
- Good: the look can reach the level of the owner's references; the hard rules still keep screens accessible, honest and complete.
- Harder: every visual task needs a target picture first, which costs a step. Contrast must be measured on more complex grounds. New atmosphere and depth tokens have to be added and documented as they are first used.
- The look sections in `.claude/skills/carta-design/references/*.md` are defaults; an approved target picture wins over them for its screen.
- Files changed with this record: `.claude/skills/carta-design/SKILL.md`, `DESIGN.md`, `docs/design/craft-guide.md`, `CLAUDE.md`, `docs/decisions/0012-house-style.md` (status note), `docs/decisions/README.md`.
- Undo: `git revert` the commit that adds this record.

## How we'll know it works
The owner accepts a visual direction in the first or second round, and says it looks like the reference.
