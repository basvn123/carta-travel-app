"""Where a score stands in its group, said honestly (E11, ROADMAP D15 and D23).

Tier: Library

The one place that turns a score into "top n%". A percentile gives a tie group
its best member's position, and rounding then sharpens it again: on the master
of 2026-11-08, 410 of 442 "Top n%" lines claimed more than the truth. Here every
member of a tie group gets the same, lower claim: the share of the group that
scores at least as high, rounded up.
"""


def top_share(score, scores):
    """n in "top n%": 1 to 100, the share of `scores` at or above `score`,
    rounded up. A place alone at the top of 250 gets 1, each of five sharing
    the top of 100 gets 5. Whole numbers only, so no float error can round a
    claim down."""
    n = len(scores)
    if not n:
        raise ValueError("top_share needs at least one score")
    at_or_above = sum(1 for s in scores if s >= score)
    return max(1, -(-100 * at_or_above // n))


def tied(score, scores):
    """How many of the group hold this score, itself included (1 = alone)."""
    return sum(1 for s in scores if s == score)


def shared_ranks(scores):
    """[1-based rank per score], best first; equal scores share the best
    position (1, 1, 3), so no two equal places get an arbitrary order."""
    first = {}
    for pos, s in enumerate(sorted(scores, reverse=True), 1):
        first.setdefault(s, pos)
    return [first[s] for s in scores]
