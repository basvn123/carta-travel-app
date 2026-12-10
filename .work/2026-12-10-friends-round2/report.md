# Friends round 2 and the audit of every state (K1, 2026-12-10)

## What the owner asked
1. Round 2 of Friends (comp approved, "I agree"): Reizen's example colour, cleaner and simpler everywhere; build and deploy.
2. Then: go over every part of Reizen and Friends in every combination (many or no friends, trips, saved places), fix what is not optimal, read their saved Instagram posts, keep it as simple as possible for the traveller.

## Round 2 (commit a02b280b3a, live)
- Named seats for people not on Viantra (migration 083, applied live; undo in `docs/owner/supabase-migrations.md`), "Wie ben jij" from a group link, one list on the new-group screen, Vrienden at the top with Uitnodigen, Nieuw pinned, the empty page as Reizen's.
- Shipped with `node scripts/ship.mjs --live` (build, css, data, preview, main, prune all ok).

## Audit
Every state shot at 390 in Dutch (`?savedmock=guest|empty|one|next|drafts|nopast|firstpast|lots|years|error` on Reizen and Bewaard, `?friendsmock=guest|empty|one|rich|many`), then tall pages for the lower sections. Saved posts read: reels.md note 38.

Found and fixed:
| Where | What | Fix |
|---|---|---|
| Reizen, a trip running | The Komend lead card broke its name "Portu / gal" beside "~€ 121 per dag, per persoon" | The name is never narrower than its longest word; the figure wraps under it. `verify_mytrips.mjs` now fails a name with more lines than words |
| Reizen, only drafts | "In planning" sat on the tab track (0 px) | 12 px, as above the ticket |
| Reizen, load failed | Two-sentence error | "Je reizen zijn niet geladen" beside Opnieuw proberen (also Friends) |
| Friends, nothing shared | Two "new" rows repeated the pinned Nieuw; broken Dutch "Raken je data die van een vriend…" | Picture and "Gedeelde data zie je hier"; Nieuw is the one way on |
| Friends, requests | "Wacht op jou 7" next to "Alle 7"; "Groepen 1" | No count after a label (the status count stays for screen readers) |

Checked and left alone: the guest Reizen page (a slow first load in the shooter, not a bug), the strip of many friends running off the right edge (a scroll row), "Lisbon" in Dutch (worktree data only, not on main).

## Checks
- `npm test`: 2907 pass, 7 fail, the same 7 that fail on main (local data and Windows path quirks).
- `verify_vrienden.mjs` empty, one, rich, many at 390 and 1440 in nl: the only failure is the worktree-only "Lisbon".
- `verify_mytrips.mjs` lots, drafts, nopast, error, empty at 360, 390, 820, 1440 in nl: see the result below.

## Undo
`git revert <audit commit>` undoes the audit; `git revert a02b280b3a` undoes round 2 (and run `083_group_seats_down.sql`).
