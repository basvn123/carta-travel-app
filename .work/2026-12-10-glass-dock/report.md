# Report: the glass dock, from the owner's screen recording (K1)

Status: committed and pushed on `claude/confident-einstein-pdl6mj` (from `main` at `2d93254d`, a fast-forward). Not merged into `main` and not deployed: a live ship builds `boot.json` from the local dataset, and the cloud session that built this has only an older copy of it and cannot reach the data host, so the deploy has to run on the owner's machine (below). ROADMAP: K1. Written 2026-12-10.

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

## Checked

- Phone 360 and 390, tablet 600, 768, 820 and 1023, desktop 1180 and 1440: no horizontal scroll, nothing of the bar off screen; desktop unchanged.
- `scripts/verify_bottom_nav.mjs` (rewritten for the capsule): 138 of 140. The two failures are the page face on Plan with a 47 px top inset (top 39 px); the same 39 px on the untouched code, so they were there before this change.
- `npm test`: 2911 pass, 5 fail, all data or environment tests the change does not touch (catalogue first paint, cover photo sizes, flight sweep queries, place linking set, taxonomy eval), failing the same way in this container's data.
- `npm run lint` 0 errors; design-lint 0 new; token-contrast 0 under the floor (three new pairs for the dock's worst case); impeccable detect clean on the changed files; axe serious 0 on Home and Places at 390 and 820 (Account's one finding is a `<dl>` in the account page, not the dock); docs checks clean; the fast build passes.
- A side-by-side of the recording and the build, settled and mid-lens, and a 2x phone video of the build (screenshots and video kept out of git).

## Deploy (owner, on the machine with the dataset)

```
git checkout main && git pull
git merge --ff-only origin/claude/confident-einstein-pdl6mj
git push origin main
node scripts/ship.mjs            # dry run
node scripts/ship.mjs --live     # data, preview, main
```

## Undo

`git revert <the commit>` on the branch, or on `main` after the merge. No data or schema change.
