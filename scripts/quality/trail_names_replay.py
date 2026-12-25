"""Trail name replay: the name code run over the shipped trail names (D7, wave 1 item 0.4).

Read-only. For every walk on the trails wire it runs what the next export and
the title ladder would do to the shipped name (export_title, then wire_name,
then dedupe_names over each country) and counts:

- unclean      names with any problem by pipeline/trails/names.name_problems
- end losses   a two-part name "A - B" (or "X: A - B") whose end B no longer
               appears in the new name. B is read from the readable original
               (network fold and fixme out) and compared without a trailing
               bracketed code ("Erze (SH-MR-002)" -> "Erze"): the code goes to
               the ref chip, which is not a loss of the end. Losses whose B
               alone is longer than TITLE_MAX are counted apart
               (end_losses_over_cap): no title can hold them.
- new dup groups  (country, folded name) groups shared by two or more walks
               after the replay that were not shared before.

Also printed: id_suffix, names ending ", no. <id>" or ", #<id>" (77 on the
2026-11-17 wire with the first dedupe, 57 with the second; it must not rise
without a reason), and too_long (allowed since wave 4: a name with no boundary ships whole, counted as kept_long).

dedupe_cut / dedupe_trim / dedupe_replaced (judge 3, fix 5) say what the
dedupe did to the start of a name it had to change (dedupe_kind). dedupe_cut,
a start cut inside a word or down to two words or fewer, must be 0.
dedupe_trim, trailing words dropped at a word boundary with three words and 16
characters kept, is capped at MAX_TRIM with the reason beside it.

Accepts (exit 0, prints ACCEPT) when unclean_left <= MAX_UNCLEAN (see there),
no end loss other than
those over the cap (still printed: end_losses_over_cap), head_cut == 0 (the
start A of a two-part name whose end alone is over the cap stays whole) and
new dup groups == 0; otherwise exit 1 and FAIL. Run it before the trails rebuild
(T1092-a) reaches the box; the owner deadline is 2027-01-16
(docs/owner/data-and-pipeline-runs.md).

    python -I scripts/quality/trail_names_replay.py [--public DIR] [--out FILE.json]

Adapted from the research script (.work/2026-11-17-data-quality-research,
main checkout) and the run's names_replay.py.
"""
from __future__ import annotations

import argparse
import collections
import importlib.util
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "continent-app" / "public"
# Names with a problem that a long name or a stage of a named walk does not
# explain (unclean_left). Measured 2026-12-25: 994 of the 17,404 walks on the
# 2026-11-17 wire, which still holds the old names, and 580 of the 18,580 walks
# in the lab with the names the next export writes. The limit is the first.
MAX_UNCLEAN = 994
# Rows the dedupe may trim at a word boundary (three or more words and 16
# characters kept) so a suffix fits a 42 character title: "Alta Via
# dell'Anfiteatro Morenico di Ivrea" (42) becomes "Alta Via dell'Anfiteatro,
# Fiorano Canavese". No title can hold a 42 character start and a suffix; the
# cap is the measured count on the 2026-11-17 wire (9, all Alta Via
# dell'Anfiteatro Morenico di Ivrea) plus a little room, and a
# cut inside a word or down to two words (dedupe_cut) is never allowed.
MAX_TRIM = 12
# Ends lost although start and end would fit in 42 together, each with the
# reason it cannot be avoided:
#   74251 "Agios Konstantinos - Katafygio Koromilias" is 41 characters and its
#   twin 74250 has the same start, so a suffix needs room the name does not
#   have; the id-free choice is "Agios Konstantinos, 4.1 km".
END_LOSS_ALLOWED = {74251}


def _names():
    spec = importlib.util.spec_from_file_location("trail_names", ROOT / "pipeline" / "trails" / "names.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


names = _names()


def run_one(n0: str, cc: str) -> str:
    """What the export does since D7 (data4): the title from the row's own name
    (names.export_title), then wire_name."""
    n1 = names.wire_name(names.export_title({"name": n0}, n0, cc), cc) or ""
    return names.never_worse(n0, n1, cc)     # the last step, as in the export


def codefree(n0: str, cc: str | None = None) -> str:
    """The readable name without its lead code: what the cap now gets, so the
    end counters measure the name a 42 character title could hold."""
    r = names.readable(n0, cc)
    free = names.split_code(r)[0]
    return free if free and not names.is_code(free) else r


def end_lost(n0: str, n1: str, cc: str | None = None) -> bool:
    # The end is read from the readable original, the string the cap gets:
    # "E3 - part Belgium" is "E3, Belgium" and "Saulcy - fixme" is "Saulcy"
    # before any shortening, by design (strip_network, _strip_fixme).
    tail = codefree(n0, cc).split(": ", 1)[-1]
    segs = names._DASH_SEP_RE.split(tail)
    if len(segs) != 2:
        return False
    end = names.split_code(segs[-1])[0] or segs[-1]
    # D7 (wave 3b): a note in brackets after the end place is not the place;
    # "Concise - Vaumarcus" keeps its end when "(par Le Camp ...)" goes.
    bare = re.sub(r"\s*[\(\[][^()\[\]]*[\)\]]\s*$", "", end).strip()
    # Data4: "h. Ray" ships as "Hizha Ray"; the place is what must be there.
    return names.squash(names.spell_place_marks(bare or end, cc)) not in names.squash(n1)


def head_cut(n0: str, n1: str, cc: str | None = None) -> bool:
    """A two-part name whose end B alone is over TITLE_MAX and whose start A
    fits a title: A must stand whole in the new name. Cutting inside A and
    then adding a piece of B's code ("Il Cammino di santa, CSG-T002_V26
    Valle") is worse than dropping B."""
    tail = codefree(n0, cc).split(": ", 1)[-1]
    segs = names._DASH_SEP_RE.split(tail)
    if len(segs) != 2:
        return False
    start = names.split_code(segs[0].strip())[0] or segs[0].strip()
    end = segs[-1].strip()      # as written, code included (cap_title measures it so)
    # A start longer than TITLE_MAX less the shortest id suffix (", no. 123456")
    # cannot stay whole when the dedupe has to add something: no title can.
    if len(end) <= names.TITLE_MAX or len(start) > names.TITLE_MAX - 12 or names.is_code(start):
        return False
    return names.squash(start) not in names.squash(n1)


_SEG_AFTER = re.compile(r"^(?:\s[-–]\s|:\s|,\s|\s\()")


def dedupe_kind(pre: str, new: str, orig: str) -> str | None:
    """How dedupe_names changed a name, judged on the start it kept.

    None      nothing changed, or the start is whole (the name before the last
              ", suffix" is the old name, or the old name up to a segment
              boundary: a comma part, an "A - B" or "A: B" segment, a bracket)
    replaced  the new name is a part of the readable original on its own (a
              quoted or bracketed part, the tail after ": ")
    trim      the start loses trailing words at a word boundary and keeps
              three or more words and 16 characters
    cut       anything else: inside a word, or down to two words or fewer.
              Required to be 0."""
    if new == pre:
        return None
    base = new.rsplit(", ", 1)[0] if ", " in new else new
    if pre == base or (pre.startswith(base) and _SEG_AFTER.match(pre[len(base):])):
        return None
    if names.squash(new) in names.squash(orig) and not pre.startswith(new):
        return "replaced"
    if pre.startswith(base) and pre[len(base):][:1] == " " and len(base.split()) >= 3 and len(base) >= 16:
        return "trim"
    return "cut"


def mid_word_loss(n0: str, n1: str, cc: str | None = None, require_code: bool = True) -> bool:
    """(judge 1 fix 4) The original's first "A - B" segment keeps its first word
    and loses its last word, while B survives: "PRC43SMI Pico das Camarinhas -
    Ponta da Ferraria" read "Pico das - Ponta da Ferraria". Code words are not
    counted (they ride the chip), and a name that dropped the start whole is a
    different matter (head_cut)."""
    r = names.readable(n0, cc)
    segs = re.split(r"\s[-–]\s", r)
    if len(segs) < 2:
        return False
    # Only a start that carries a code or a waymark symbol is judged here: the
    # code rides the chip and the word after it is the name ("PRC43SMI Pico das
    # Camarinhas"). Other starts cut to fit are counted by start_tail_cut.
    if require_code and not any(names.is_code(t) or re.fullmatch(r"\[.{1,3}\]", t) for t in segs[0].split()):
        return False
    if require_code:
        if segs[0].count("(") != segs[0].count(")"):
            return False        # the dash is inside a bracket: "N (A - B)" names the walk A - B
        toks = segs[0].split()
        last = max((i for i, t in enumerate(toks) if re.fullmatch(r"[A-Za-z]{1,5}-?\d[\w-]*|[A-Z\d]*\d[A-Z\d-]*[A-Z\d]|\[.{1,3}\]", t) and len(t) >= 4 or re.fullmatch(r"\[.{1,3}\]", t)), default=-1)
        if last < 0:
            return False
        after = next((t for t in toks[last + 1:] if re.search(r"[^\W\d_]", t)), "")
        tail = re.findall(r"[^\W\d_][\w'’]*", segs[-1])
        low = " " + " ".join(re.findall(r"[^\W_]+", n1.lower())) + " "
        w = " ".join(re.findall(r"[^\W_]+", after.lower()))
        kept = any(" " + " ".join(re.findall(r"[^\W_]+", t.lower())) + " " in low
                   for t in toks if len(t) > 2 and re.search(r"[^\W\d_]", t) and t != after and not names.is_code(t))
        # A start kept in part and cut at the word after its code; a start
        # dropped whole is a deliberate "keep the end" (names._keep_the_end).
        return kept and bool(w and tail) and " " + w + " " not in low and " " + " ".join(re.findall(r"[^\W_]+", tail[-1].lower())) + " " in low
    words = [w for w in re.findall(r"[^\W\d_][\w'’]*", segs[0]) if not names.is_code(w) and len(w) > 2]
    tail = re.findall(r"[^\W\d_][\w'’]*", segs[-1])
    if len(words) < 2 or not tail:
        return False
    low = " " + " ".join(re.findall(r"[^\W_]+", n1.lower())) + " "
    if names.squash(n1) == names.squash(r):
        return False                # the wire's own name, unchanged
    n1_seg0 = re.split(r"\s[-–]\s", n1)[0]
    r_seg0 = re.sub(r"^\[[^\]]{1,3}\]\s+", "", segs[0])
    if r_seg0.startswith(n1_seg0) and r_seg0[len(n1_seg0):len(n1_seg0) + 2] in (", ", ": ", " (", " ["):
        return False                # cut at a natural boundary, allowed
    if r_seg0 == n1_seg0:
        return False                # the start is whole; only the end was shortened
    if not r_seg0.startswith(n1_seg0):
        return False                # the start was dropped or reshaped whole, not cut in part
    has = lambda w: " " + w.lower() + " " in low
    return has(words[0]) and not has(words[-1]) and has(tail[-1])


def dangling_end(n1: str, n0_readable: str = "") -> bool:
    """(judge 2) A name that ends on a separator or a joining word: "Rail Trail:
    Birmingham International >", "...wokol", "...A Circular Walk Around"."""
    t = n1.strip()
    if not t or names.squash(t) == names.squash(n0_readable):
        return False        # the wire's own name, unchanged, is not the cleaner's doing
    if len(t) >= len(n0_readable):
        return False        # not cut: the wire's own length
    t = re.sub(r", (?:[\d.]+ km|no\. \d+|#\d+)$", "", t)    # the dedupe suffix is not the cut's end
    if re.search(r"\w-,\s[^\s]+-$", t):
        return False        # a suspended hyphen is a word
    if names.squash(n0_readable).endswith(names.squash(" ".join(t.split()[-3:]))):
        return False        # it ends on the source's own last words: "dw. kol.", "aut. m."
    if t[-1] in ">_|-:,/&(":
        return True
    # The cut's own rule (names.trim_dangling), so the rule and the counter cannot drift apart.
    return names.trim_dangling(t) != t


def _unbalanced(t: str) -> bool:
    """Brackets or quotes that do not pair up (the quote marks of a language
    open and close with a mark of the same set, so they count as one run)."""
    return (t.count("(") != t.count(")") or t.count("[") != t.count("]")
            or t.count('"') % 2 or t.count("«") != t.count("»")
            or (t.count("„") + t.count("“") + t.count("”")) % 2 == 1)


_UNIT = re.compile(r"(?<![\w.])(\d+(?:[.,]\d+)?)\s*(km|h|mi|m)\b", re.I)


def unit_dropped(n0: str, n1: str, cc: str | None = None) -> bool:
    """A number that had its unit in the wire's readable name and has none now."""
    for num, unit in _UNIT.findall(names.readable(n0, cc)):
        pos = re.search(r"(?<![\w.])" + re.escape(num) + r"(?![\w]|\.\d)", n1)
        if pos and not re.search(r"(?<![\w.])" + re.escape(num) + r"\s*" + unit + r"\b", n1, re.I):
            return True
    return False


def generic_only(n0: str, n1: str, cc: str | None = None) -> bool:
    """The new name keeps only descriptor words (names._GENERIC_PART, the list
    is shared, the test is written again) while the code-free wire name had a
    word that names a place: "versantul drept" for "Circuit Cheile ... - versantul drept"."""
    def words(t):
        t = re.sub(r", (?:[\d.]+ km|no\. \d+|#\d+|stage \d+\w*)$", "", t)
        return [m.group(0).casefold() for m in names._WORD_RE.finditer(t)]
    new, old = words(n1), words(codefree(n0, cc))
    return bool(new) and all(w in names._GENERIC_PART for w in new) and any(w not in names._GENERIC_PART for w in old)


_PLACE = re.compile(r"[^\W\d_]{3,}")


def place_lost(n0: str, n1: str, cc: str | None = None) -> bool:
    """The readable wire name has a place word (a capitalised mixed-case token of
    three letters or more that is no descriptor, joiner or code) and the new name has none."""
    def places(t):
        t = re.sub(r"^\[[^\]]*\]\s*", "", t)
        first = re.search(r"[^\W\d_]+", t)       # the first word is the kind of walk as often as a place
        return [m.group(0) for m in _PLACE.finditer(t)
                if not (first and m.start() == first.start())
                and m.group(0)[0].isupper() and any(c.islower() for c in m.group(0))
                and not names._is_descriptor(m.group(0))
                and m.group(0).casefold() not in names._DANGLING and not names.is_code(m.group(0))]
    # Judged by word, not by position: "Willemsoord - oranje route" keeps the place of
    # "WNW WaterReijk - Willemsoord - oranje route" whose network prefix is a documented removal.
    old = places(codefree(n0, cc))
    return bool(old) and not any(w.casefold() in n1.casefold() for w in old)


def fragment_start(n0: str, n1: str) -> bool:
    """The first word of the new name is only the tail of a hyphenated word of the wire
    name ("hegy" from "Jakab-hegy", "Seen-Land" from "Fünf-Seen-Land")."""
    m = re.match(r"[^\W\d_]+", n1)
    if not m or n1 == n0:
        return False
    w = m.group(0)
    toks = re.findall(r"(?<!\d)[^\W\d_]+(?:-[^\W\d_]+)*", n0)     # "14a-Sentiero" is a stage number, not a word
    return (w not in re.findall(r"(?<![-\w])[^\W\d_]+", n0)
            and any(t.endswith("-" + w) or ("-" + w + "-") in t for t in toks))


def plain_space_cut(n0: str, n1: str, cc: str | None = None) -> bool:
    """The new name, minus a dedupe suffix, is a prefix of the wire name (or of its
    code-free form) and the next character is a plain space: a cut that is no boundary."""
    b = re.sub(r", (?:no\. |#)\d+$|, \d+(?:\.\d+)? km$|, stage \d+\w*$", "", n1)
    for src in (n0, codefree(n0, cc)):
        rest = src[len(b):]
        if (src.startswith(b) and len(b) < len(src.rstrip()) and rest[:1] == " "
                and not re.match(r" *[-–:,(\[/|]", rest)
                and not re.match(r" [A-Z]{1,4}-[A-Za-z0-9]*\d", rest)):     # a stage code ends a name
            return True
    return False


def emptied(n0: str, n1: str, cc: str | None = None) -> bool:
    """A readable name with a word of three letters or more became nothing or a bare code."""
    r = names.readable(n0, cc)
    return bool(names._WORD_RE.search(r)) and not names.is_code(r) and (not n1.strip() or names.is_code(n1))


def worse_than_wire(n0: str, n1: str, cc: str | None, dedupe_touched: bool) -> str | None:
    """The guard's test, written again here so a fault in names.never_worse
    shows: the reason a shipped name is worse than the wire's readable one, else None.
    A name the dedupe touched keeps its documented base trim (no content test)."""
    r = names.readable(n0, cc)
    if not r.strip():
        return None
    if emptied(n0, n1, cc):
        return "emptied"
    if _unbalanced(n1) and not _unbalanced(r):
        return "unbalanced"
    if unit_dropped(n0, n1, cc):
        return "unit_dropped"
    if generic_only(n0, n1, cc):
        return "generic_only"
    if not dedupe_touched and len(r) <= names.TITLE_MAX:
        base = codefree(n0, cc)
        fold = names.squash(n1)
        for m in names._WORD_RE.finditer(base):
            if names.squash(m.group(0)) not in fold:
                return "content_missing"
    return None


def cap_kept_long(n0: str, n1: str, cc: str | None = None) -> bool:
    """(judge 2) The cap cut a name that has no boundary to cut at (no ", ", ": ",
    " - " or bracket) at a word, after the function words were stripped. Reported
    and allowed: the wire's own name is over 42 characters too."""
    r = names.readable(n0, cc)
    return len(n1) < len(r) and r.startswith(n1) and r[len(n1):len(n1) + 2] not in (", ", ": ", " -", " (", " [", " –")


def end_too_long(n0: str, cc: str | None = None) -> bool:
    """The end segment alone is longer than a title may be, so no 42
    character title can hold it whole. Counted apart; still a loss."""
    segs = names._DASH_SEP_RE.split(codefree(n0, cc).split(": ", 1)[-1])
    end = segs[-1].strip()
    if len(segs) != 2:
        return False
    # Over the cap: the end alone, or the whole start and the end together
    # ("Via Sancti Martini HW-37-02 ..." keeps its name, not half of it).
    start = names.split_code(segs[0].strip())[0] or segs[0].strip()
    return len(end) > names.TITLE_MAX or len(start) + 3 + len(end) > names.TITLE_MAX


def unclean_left(name: str) -> list[str]:
    """name_problems without the two that are allowed since the names are built
    from the tags: too_long (a name with no boundary ships whole) and the stage
    word of a name that also says which walk or places ("Marskramerpad, stage 6:
    Holten - Lettele"). A stage word with nothing beside it stays a problem."""
    left = [p for p in names.name_problems(name) if p != "too_long"]
    rest = names._STAGE_RE.sub(" ", name or "")
    if "stage_word" in left and names._WORD_RE.search(rest) and not names._only_generic(rest):
        left.remove("stage_word")
    return left


def load_rows(public: Path) -> list[dict]:
    rows = []
    for f in sorted((public / "trails").glob("[A-Z][A-Z].json")):
        blob = json.loads(f.read_text(encoding="utf-8"))
        for key in ("trips", "listed"):
            # Counted: the walks in `trips` (17,404 hikes on the 2026-11-17
            # wire, the research's base). Listed rows are deduped with them,
            # as the export does, but not counted.
            rows += [dict(r, _counted=key == "trips") for r in blob.get(key) or [] if isinstance(r, dict)]
    return rows


def replay(rows: list[dict]) -> dict:
    originals = {r["id"]: r.get("name") or "" for r in rows}
    for r in rows:
        r["name"] = run_one(originals[r["id"]], r.get("country"))
    pre = {r["id"]: r["name"] for r in rows}
    # The export dedupes every row of a country, whatever its category.
    names.dedupe_names(rows, originals)
    hikes = [r for r in rows if r.get("category") == "hike" and r.get("_counted")]
    before, after = collections.Counter(), collections.Counter()
    b_groups, a_groups = collections.defaultdict(list), collections.defaultdict(list)
    res = {"walks": len(hikes), "changed": 0, "unclean_before": 0, "unclean_after": 0, "unclean_left": 0, "kept_stage": 0,
           "end_segment_losses": 0, "end_losses_over_cap": 0, "head_cut": 0, "id_suffix": 0,
           "mid_word_loss": 0, "start_tail_cut": 0, "dangling_end": 0, "stray_bracket": 0, "unit_dropped": 0, "emptied": 0, "generic_only": 0, "worse_than_wire": 0, "kept_long": 0, "place_lost": 0, "fragment_start": 0, "plain_space_cut": 0, "dedupe_cut": 0, "dedupe_trim": 0, "dedupe_replaced": 0, "end_losses_unexplained": 0}
    residual, end_ex, head_ex, mid_ex = collections.defaultdict(list), [], [], []
    stc_ex, dang_ex, worse_ex = [], [], []
    dd_ex = collections.defaultdict(list)
    for r in hikes:
        n0, n1 = originals[r["id"]], r["name"] or ""
        p0, p1 = names.name_problems(n0), names.name_problems(n1)
        before.update(p0)
        after.update(p1)
        for k in p1:
            if len(residual[k]) < 15:
                residual[k].append([r["id"], r.get("country"), n0, n1])
        res["unclean_before"] += bool(p0)
        res["unclean_after"] += bool(p1)
        left = unclean_left(n1)
        res["unclean_left"] += bool(left)
        res["kept_stage"] += "stage_word" in p1 and "stage_word" not in left
        res["changed"] += n1 != n0
        res["id_suffix"] += bool(re.search(r", (?:no\. |#)\d+$", n1))
        kind = dedupe_kind(pre[r["id"]], n1, names.readable(n0, r.get("country")))
        if kind:
            res["dedupe_" + kind] += 1
            if len(dd_ex[kind]) < 40:
                dd_ex[kind].append([r["id"], n0, pre[r["id"]], n1])
        if mid_word_loss(n0, n1, r.get("country")):
            res["mid_word_loss"] += 1
            if len(mid_ex) < 25:
                mid_ex.append([r["id"], n0, n1])
        if mid_word_loss(n0, n1, r.get("country"), False):
            res["start_tail_cut"] += 1
            if len(stc_ex) < 25:
                stc_ex.append([r["id"], n0, n1])
        if dangling_end(n1, names.readable(n0, r.get("country"))):
            res["dangling_end"] += 1
            if len(dang_ex) < 25:
                dang_ex.append([r["id"], n0, n1])
        # D7 (wave 3b): a name unbalanced by the cleaner while the wire's own is balanced.
        res["stray_bracket"] += bool(_unbalanced(n1) and not _unbalanced(n0))
        res["unit_dropped"] += unit_dropped(n0, n1, r.get("country"))
        res["emptied"] += emptied(n0, n1, r.get("country"))
        res["generic_only"] += generic_only(n0, n1, r.get("country"))
        why = worse_than_wire(n0, n1, r.get("country"), n1 != pre[r["id"]])
        if why:
            res["worse_than_wire"] += 1
            worse_ex.append([r["id"], why, n0, n1])
        # D7 (wave 4, judge 1): no word cuts, so a name with no boundary ships whole; allowed, counted.
        res["kept_long"] += len(n1) > names.TITLE_MAX
        res["fragment_start"] += fragment_start(n0, n1)
        res["plain_space_cut"] += plain_space_cut(n0, n1, r.get("country")) and n1 == pre[r["id"]]
        res["place_lost"] += place_lost(n0, n1, r.get("country")) and n1 == pre[r["id"]]   # a dedupe base trim is counted by dedupe_trim
        if head_cut(n0, n1, r.get("country")):
            res["head_cut"] += 1
            if len(head_ex) < 25:
                head_ex.append([r["id"], n0, n1])
        if end_lost(n0, n1, r.get("country")):
            res["end_segment_losses"] += 1
            over = end_too_long(n0, r.get("country"))
            res["end_losses_over_cap"] += over
            res["end_losses_unexplained"] += not over and r["id"] not in END_LOSS_ALLOWED
            if len(end_ex) < 25:
                end_ex.append([r["id"], n0, n1])
        if n0.strip():
            b_groups[(r.get("country"), names.squash(n0))].append(r["id"])
        if n1.strip():
            a_groups[(r.get("country"), names.squash(n1))].append(r["id"])
    dup_b = {k for k, v in b_groups.items() if len(v) > 1}
    dup_a = {k for k, v in a_groups.items() if len(v) > 1}
    new = [k for k in dup_a if k not in dup_b]
    res.update(dup_groups_before=len(dup_b), dup_groups_after=len(dup_a), new_dup_groups=len(new),
               before=dict(before), after=dict(after))
    # A loss whose end segment alone is longer than TITLE_MAX cannot be
    # avoided by any 42 character title; it is counted and shown, and the
    # acceptance asks for zero of the others, and for head_cut == 0: the start
    # of a name is never cut (judge fix 1; the over-cap deviation is recorded
    # in the wave 1 report and printed with every run).
    res["accept"] = (res["unclean_left"] <= MAX_UNCLEAN
                     and res["end_losses_unexplained"] == 0
                     and res["dedupe_cut"] == 0 and res["dedupe_trim"] <= MAX_TRIM
                     and res["head_cut"] == 0 and res["mid_word_loss"] == 0 and res["start_tail_cut"] == 0
                     and res["dangling_end"] == 0 and res["stray_bracket"] == 0 and res["unit_dropped"] == 0
                     and res["emptied"] == 0 and res["generic_only"] == 0 and res["worse_than_wire"] == 0
                     and res["place_lost"] == 0 and res["fragment_start"] == 0 and res["plain_space_cut"] == 0
                     and not new and res["walks"] > 0)
    res["examples"] = {"residual": residual, "end_losses": end_ex, "head_cuts": head_ex, "mid_word_loss": mid_ex, "start_tail_cut": stc_ex, "dangling_end": dang_ex, "worse_than_wire": worse_ex, "dedupe": dd_ex,
                       "new_dups": [[list(k), a_groups[k][:4]] for k in new[:25]]}
    return res


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Trail name replay (D7)")
    ap.add_argument("--public", default=str(PUBLIC))
    ap.add_argument("--out", help="write the full result, with examples, to this JSON file")
    a = ap.parse_args(argv)
    res = replay(load_rows(Path(a.public)))
    if a.out:
        Path(a.out).write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps({k: v for k, v in res.items() if k != "examples"}, ensure_ascii=False))
    print("ACCEPT" if res["accept"] else "FAIL")
    return 0 if res["accept"] else 1


if __name__ == "__main__":
    sys.exit(main())
