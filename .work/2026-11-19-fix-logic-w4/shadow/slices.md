# Slices: E4 way-there golden set, before and after (G5)

The table forces the path (`runGolden({ which, sets })`): old is the flag off, new the flag on.

| Slice | old (flag off) | new (flag on) |
|---|---|---|
| set way (28 cases) | 9 of 28 (current 8/8) | 28 of 28 |
| class=cap | current 1/1, target 0/1 | current 1/1, target 1/1 |
| class=car | current 0/0, target 0/4 | current 0/0, target 4/4 |
| class=named | current 1/1, target 0/2 | current 1/1, target 2/2 |
| class=pick | current 3/3, target 1/5 | current 3/3, target 5/5 |
| class=plane | current 1/1, target 0/4 | current 1/1, target 4/4 |
| class=reach | current 2/2, target 0/4 | current 2/2, target 4/4 |
| country=BE | current 0/0, target 0/1 | current 0/0, target 1/1 |
| country=ES | current 2/2, target 0/2 | current 2/2, target 2/2 |
| country=FR | current 5/5, target 1/10 | current 5/5, target 10/10 |
| country=GB | current 0/0, target 0/5 | current 0/0, target 5/5 |
| country=IE | current 0/0, target 0/1 | current 0/0, target 1/1 |
| country=PT | current 1/1, target 0/1 | current 1/1, target 1/1 |
| persona=backpacker | current 0/0, target 0/1 | current 0/0, target 1/1 |
| persona=beach-family | current 2/2, target 0/2 | current 2/2, target 2/2 |
| persona=family-toddler | current 0/0, target 0/1 | current 0/0, target 1/1 |
| persona=friends-out | current 5/5, target 1/8 | current 5/5, target 8/8 |
| persona=hiking-couple | current 1/1, target 0/8 | current 1/1, target 8/8 |

All 28 cases: old 0.3214, new 1.
No current case moved: with a flag off the answers are today's (the regression guards pass on both paths).
