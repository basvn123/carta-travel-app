# Report: the glass dock, from the owner's screen recording (K1)

Status: on `main` (the owner allowed the push; `b1085ffc` fast-forwarded `main`, then the glass pass below). Not deployed: a live ship builds `boot.json` from the local dataset, and the cloud session that built this has only an older copy of it and cannot reach the data host, so the deploy has to run on the owner's machine (below). ROADMAP: K1. Written 2026-12-10.

## What was asked

A screen recording (7.7 s) of a native app's tab bar, with: "look at the footer ... I want this kind of footer deployed ... I like the gloss styling and the sliding motion. Keep everything the same. The only thing you can change is the colour", and "really as low as possible" on a phone, because Viantra is a web application. The recording is the approved target picture (decision 0019); what it shows, frame by frame and measured at 390 px, is written down in the carta-design skill's `references/reels.md`, "Owner's reference: the glass tab bar".

## What was built

- **The bar.** One capsule of white glass (86 % white, 20 px blur, a one-pixel rim that catches the light, a soft float shadow), 62 px tall, 21 px in from each side, and 21 px over the bottom edge on a phone with a home indicator (the indicator sits in that gap), 10 px where there is none. On a tablet (to 1023 px) it stays a phone's capsule, 440 px, centred. From 1024 px the header, as before.
- **Five equal places.** Home, Explore, the + (Plan), Friends, My trips, icon over word, icon grey and word ink. The place showing is terracotta 700 on a neutral grey pill, 74 by 54 px; the first and last pill sit 4 px from the bar's ends, as in the recording. Friends keeps its count badge; a draft plan keeps "Continue" and gets a terracotta dot.
- **The lens.** On a tap the pill lifts into a clear lens a third taller than the bar (bright edge, faint terracotta fringe), crosses to the new place, holds there with the place magnified, and settles back into the pill, while the bar swells a little; about 440 ms. It leaves on the tap itself, not after the next page has rendered, and runs on the compositor. A tap on the place already showing lifts it in place. Reduced motion: no lens.
- **Content under the glass.** Home (its film now fills the screen behind the bar), Explore, Places, every slide-over panel (My trips, Friends, Account) and the tablet page shells run to the bottom edge and end with the dock's strip free; the pinned feet inside them (Settle up and the circle feet in Friends, the My trips pill, the past trip's actions) stand above the dock. The Plan flow and the map still end at the bar's top (their sticky go bars would otherwise sit behind it).

## What departed from the house defaults, and why

- The flat bar flush on the bottom edge with a raised + disc (owner's note 12 on checkpoint F) is replaced by the floating capsule: the newest owner input wins. The + is now a place like the others, as in the recording.
- The place showing is terracotta 700 (`--dock-ink`), not 600: 600 reaches only 3.76:1 on the pill over a black photo; 700 holds 4.69:1 there. Same hue.
- The icons stay the house's cut-paper icons and the words Overpass (the recording uses outline icons and the system font).
- The ripple on the + and the `--dock-safe`, `--dock-mid-w`, `--dock-plus`, `--dock-item-min`, `--dock-gap`, `--ripple-ink` and `--dur-ripple` tokens are gone; `--dock-rise` and `--dock-clear` stay at 0 for the bars that still add them.

## Second pass: glass, not white (same day)

The owner sent a screenshot of the first build on the phone: "This is glass not white". The bar read as a white pill on the stone: 86 % white, and on that screen nothing ran under it. Measured again in the recording, the bar there is near white too, but the page always runs under it with something ghosting through, and the page fades into a light frost at the bottom edge. Changed:

- The glass is two thirds white (`--dock-glass`) with a 12 px blur (`--dock-blur`), so a photo or a card shows through it.
- A frosted edge (`.bottom-nav-edge`, `--dock-edge`): over the bar's strip and 40 px above it the page fades into a light wash with a 3 px blur. It takes no pointer and hides wherever the bar hides (the keyboard, the Plan questions, the trip finder's wait and plan steps, a place page opened as a dialog, the full map drawer, from 1024 px).
- The pill is nearly solid grey (`--dock-pill`), so the place showing holds 4.5:1 over any photo. Worst case, a black photo under the bar: words 6.6, icons 3.4 (marks, 3:1; the token-contrast pair for the icons now asks 3:1, the rule for marks), terracotta 700 on the pill 4.7.
- Not reproduced here: in the owner's screenshot the Explore list stops at the bar's top, while in this container (Chromium, with the iPhone's 34 px bottom inset emulated, dev and production builds) it runs under the bar to the bottom edge. Only a real iPhone can say whether Safari draws its own band there; worth a look on the phone after the deploy.

Checked for this pass: `npm test` 2911 pass, 5 fail (the same data and environment tests as the first pass; the fast-build route gate passes once the hide rules are written as plain selector lists, not `:is()`); the dock tests 27 of 27; `verify_bottom_nav.mjs` 138 of 140 (the same two Plan top-inset failures); token-contrast 0 under the floor; design-lint 0 new; DESIGN.md tokens unchanged; screenshots of Explore, Home and My trips at 390 with the inset, and a side by side with the recording over a vivid photo.

## Third pass: white, not glass (correction)

The owner corrected the note: "White not glass". The second pass had read it the other way round. The bar is white again, as the recording's bar measures (pure white even over a red banner): `--dock-glass` 96 % white with the 20 px blur, the pill back to the neutral grey wash (`--dock-pill`, 8 % ink), the token-contrast pair for the icons back to 4.5:1 (worst case over a black photo: words 14.5, icons 7.7, terracotta 700 on the pill 5.7). Kept from the second pass: the white edge the page fades into under the bar (`.bottom-nav-edge`), which is in the recording too, and the hide rules that name it. Checked: `npm test` 2911 pass, 5 fail (the same data and environment tests); token-contrast 0 under the floor; design-lint 0 new; a side by side with the recording over a vivid photo.

## Fifth pass: the owner picks terracotta

Of the five bars on the colour sheet the owner sent back the terracotta one: "I like this". The bar is terracotta glass (`--dock-glass`, terracotta 600 at 94 %), words white, icons cream, the place showing in terracotta 700 on a white pill; the Friends count a white badge with terracotta figures, the plan's dot white, the focus ring white. Worst case over a white page: words 5.2, icons 4.2 (marks, 3:1), terracotta 700 on the pill 6.8, the count 7.3. Checked: token-contrast 0 under the floor, the dock tests 28 of 28, the shrink and grow run again, screenshots full, small and on Home.

## Fourth pass: a colour that fits, and Instagram's shrinking bar

The owner: the bar need not be white ("find something that fits with my application"), and Instagram's bar, which gets smaller while you scroll and larger when you tap it, with the same light vibration. Then, on the options: warm tints are fine.

- **Colour.** Ink glass (`--dock-glass`, the ink at 90 %), words stone, icons a step darker, the place showing white on a solid terracotta pill (a chosen chip fills solid). The Plan dot is white, since terracotta is under 3:1 on ink. Worst case over a white page: words 11.2, icons 8.9, white on the pill 5.8. Rendered beside it for the owner: sand, apricot, terracotta and umber bars (each a token change). The 2026-11-28 "no peach" note is loosened where it lives.
- **Shrink.** One capture `scroll` listener on the document: 24 px down shrinks the bar (on a page with 160 px or more to scroll, past the top 8 px), 16 px back up, the top, a new place or a tap grows it. Shrinking is a `scale` of 0.82 from the bottom edge, words fading and icons centring, so a place stays 44 px tall and the lens still lands. A tap on the small bar ticks once (the same `haptic('tick')`), grows it and goes to the place tapped. Reduced motion: the size changes at once.
- **Haptics.** The tick is the one the app already plays on a dock tap: `navigator.vibrate` on Android, the switch control's tick in iOS Safari (17.4 to 26.4), the native plugin in an app build. A web page cannot reach the iPhone's full haptic engine.

Checked: `npm test` 2912 pass, 5 fail (the same data and environment tests); the dock tests 28 of 28 with a new one for the shrink; a browser run of shrink, jitter, grow on the way up, grow on a tap, go on a tap, grow at the top, with and without reduced motion; `verify_bottom_nav.mjs` 138 of 140 (the same two); token-contrast 0 under the floor; design-lint 0 new; lint 0 errors; impeccable clean; a phone video and a colour sheet (kept out of git).

## Sixth pass: smooth, clean, and a pill you can drag

The owner, after trying the terracotta bar: make it really smooth and test it in the app; let a finger drag the pill to another place, "that's how the current apps do it"; and make it clean, "a bar that is being pushed ... makes a lot of movement".

- **One moving part.** The lens, the bar's swell and the glyph growth are gone. The pill slides on a tap (340 ms, plus 25 ms per extra slot, lifting to 1.04 by 1.1 halfway) and lifts in place on a tap on the place showing. Both are Web Animations on transforms, so the compositor runs them while the next page renders.
- **Whatever the pill covers is terracotta.** The pill lies over the row and carries a terracotta copy of the five places (`.bottom-nav-sel`, hidden from assistive tech, no links), moved against the pill so it stays exactly over the row (measured: within 0.5 px at rest, 1 px under the lifted pill). Halfway between two places, half of each reads terracotta. Before, the white and cream glyphs vanished on the white pill while it moved. A clip-path version was tried first and dropped: clip-path runs on the main thread and would lag behind the pill while a page renders.
- **Drag.** A press on a place that moves 8 px sideways (more sideways than up) lifts the pill, which follows the finger on a spring (45 ms for x, 90 ms for the lift), clamped between the first and the last place. A tick marks each place crossed. On release the pill settles in 280 ms, ticks and opens the place under it, once; a cancel goes back. The bar takes the pointer itself (`touch-action: none`, no selection, no link drag); the link's own loss of capture, which bubbles up when the bar takes it, is ignored; the click a browser sends after a drag is not a tap.
- **Clean.** The bar is solid terracotta, with no backdrop blur on the bar or the edge, so a phone does not blur the page under it on every scroll frame. The `--lens-*` and `--dock-blur` tokens are removed.
- **Focus.** The place showing sits under the pill, so its focus ring is drawn on the pill in terracotta.

Checked: a drag test with touch input on a CPU four times slower: under the finger plan > together > trips, release on My trips opens it once, a drag away and back opens nothing, a tap still works, a vertical swipe does nothing; drag movement 0 frames over 34 ms, scroll shrink and grow 0, release and taps 3 to 5 (the next page rendering; the pill runs on the compositor through them). The shrink test as before. `dockNav.test.mjs` 13 of 13 (rewritten for the pill, the copy and the drag); `verify_bottom_nav.mjs` 138 of 140 (the same two); token-contrast 0 under the floor; design-lint 0 new; eslint 0 errors; impeccable clean. A phone video and a frame sheet (kept out of git).

## Checked

- Phone 360 and 390, tablet 600, 768, 820 and 1023, desktop 1180 and 1440: no horizontal scroll, nothing of the bar off screen; desktop unchanged.
- `scripts/verify_bottom_nav.mjs` (rewritten for the capsule): 138 of 140. The two failures are the page face on Plan with a 47 px top inset (top 39 px); the same 39 px on the untouched code, so they were there before this change.
- `npm test`: 2911 pass, 5 fail, all data or environment tests the change does not touch (catalogue first paint, cover photo sizes, flight sweep queries, place linking set, taxonomy eval), failing the same way in this container's data.
- `npm run lint` 0 errors; design-lint 0 new; token-contrast 0 under the floor (three new pairs for the dock's worst case); impeccable detect clean on the changed files; axe serious 0 on Home and Places at 390 and 820 (Account's one finding is a `<dl>` in the account page, not the dock); docs checks clean; the fast build passes.
- A side-by-side of the recording and the build, settled and mid-lens, and a 2x phone video of the build (screenshots and video kept out of git).

## Deploy (owner, on the machine with the dataset)

```
git checkout main && git pull
node scripts/ship.mjs            # dry run
node scripts/ship.mjs --live     # data, preview, main
```

## Undo

`git revert` the smooth pass, the terracotta pass, the ink pass, the white pass, the glass pass, then `b1085ffc`, on `main`, newest first. No data or schema change.
