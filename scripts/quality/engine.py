"""Data quality gate per pipeline run (ROADMAP D2, T1142).

Builds the scorecard (scripts/quality/scorecard.py), checks it against
scripts/quality/rules.yaml, and writes the card, a history line and the Data
health panel snapshot with the 90-day trend.

A run fails (exit 1) when
- a must_see field's completeness falls by more than gate.must_see_drop_points
  percentage points against the previous passing card, or
- a hard rule's field is under its floor (`min`), or
- a hard check of a layer's latest external validation result (D23,
  scripts/validation/runner.py gate_from_disk) fails against its baseline.
- a hard text check (rules.yaml `text_checks`, T1201 from T1179-c) finds a
  shipped generated text that breaks the house rules: today the trail
  summaries in data/trails/summaries.json, re-checked with the same
  pipeline/trails/summaries.py check() that wrote them.
- a hard layer rule (rules.yaml `layer_rules`, T1214 from T1142-b) finds a
  layer's validity or accuracy under its floor. Freshness is a soft layer
  rule: a stale wire warns, it does not fail the run.
- a hard report rule (rules.yaml `reports`, T1214 from T1142-a) finds an
  audit script's report over its limit: the dossier audit, the hero image
  audit and the POI audit. A report file that is not on disk is skipped (the
  POI audit runs on the box only).
- with `invariants` on (the publish guard, `--invariants`), a hard
  invariant (rules.yaml `invariants`, D10 wave 1) breaks: a count over the
  whole wire above its `max`, such as a dorm bed dearer than a 3-star room.
  Off by default, so the CI eval of the committed wire keeps judging the D2
  rules only; the publish guard turns them on for what is about to go live.
A soft rule under its floor only warns. A scorecard field with no rule, or a
rule for a field the scorecard does not measure, is a configuration error
(exit 2) so the rules cannot fall behind the layers.

    python -I scripts/quality/engine.py                 # check only, print the result
    python -I scripts/quality/engine.py --write         # also write the card, history line and panel
    python -I scripts/quality/engine.py --write --out DIR --public DIR --now 2026-11-06T12:00:00Z

`run_pipeline.py` calls it with --write after the ship; a failure adds
`quality` to the run's failed tasks. CARTA_QUALITY_OUT overrides --out's
default (the box keeps its history under logs/, which its git reset leaves). Reads only what is on disk; no network.
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import os
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
RULES = HERE / "rules.yaml"
APP_SNAPSHOT = ROOT / "continent-app" / "src" / "admin" / "dataHealth.json"
LINKS = ROOT / "continent-app" / "src" / "admin" / "linkHealth.json"
SUMMARIES = ROOT / "data" / "trails" / "summaries.json"
VALIDATION = Path(os.environ.get("CARTA_VALIDATION_DIR") or ROOT / "data" / "reports" / "validation")
PANEL_VERSION = 1
LEVELS, KINDS = {"must_see", "must_have"}, {"hard", "soft"}
METRICS = {"validity", "freshness", "accuracy"}


def _scorecard():
    if "scorecard" in sys.modules:
        return sys.modules["scorecard"]
    spec = importlib.util.spec_from_file_location("scorecard", HERE / "scorecard.py")
    mod = importlib.util.module_from_spec(spec)
    sys.modules["scorecard"] = mod
    spec.loader.exec_module(mod)
    return mod


def _validation_gate(valid_dir):
    """D23 (T1187): the latest external validation result of every layer,
    re-checked against its baseline; a failed hard check fails this run."""
    if valid_dir is None:
        return [], []
    spec = importlib.util.spec_from_file_location("validation_runner", ROOT / "scripts" / "validation" / "runner.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.gate_from_disk(Path(valid_dir))


def _links_gate(cfg: dict, snap_path: Path | None) -> tuple[list, list]:
    """D16 (T1197): the share of broken links in the latest link health
    snapshot, against rules.yaml `links`. No snapshot, or fewer than
    min_checked results, is silent: nothing was measured yet."""
    rule = cfg.get("links")
    if not rule or snap_path is None or not Path(snap_path).is_file():
        return [], []
    try:
        t = json.loads(Path(snap_path).read_text(encoding="utf-8")).get("totals") or {}
    except ValueError:
        return [], []
    share = t.get("broken_share")
    if share is None or (t.get("checked") or 0) < rule["min_checked"]:
        return [], []
    row = {"id": rule["id"], "layer": "links", "field": "broken_share", "level": "must_have", "kind": "soft",
           "min": rule["max_broken_share"], "value": share, "previous": None, "delta_points": None}
    if share > rule["hard_broken_share"]:
        return [{**row, "kind": "hard", "why": f"{share * 100:.1f}% of {t['checked']} checked links are broken (hard limit {rule['hard_broken_share'] * 100:.0f}%)"}], []
    if share > rule["max_broken_share"]:
        return [], [{**row, "why": f"{share * 100:.1f}% of {t['checked']} checked links are broken (limit {rule['max_broken_share'] * 100:.0f}%)"}]
    return [], []


def _dig(blob, path: str):
    for part in path.split("."):
        if not isinstance(blob, dict) or part not in blob:
            return None
        blob = blob[part]
    return blob


def _count(v):
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return v
    if isinstance(v, (list, dict)):
        return len(v)
    return None


def reports_gate(checks: list[dict], root: Path = ROOT) -> tuple[list, list]:
    """T1214 (from T1142-a): the audit scripts' own reports, read from disk.
    Each check reads one number at `path` in `file` (a list or object counts
    its entries; `keys` sums those keys of an object) and compares it with
    `max`. A report that is not on disk, or a path it does not carry, is
    skipped: that audit did not run here."""
    failures, warnings = [], []
    for c in checks:
        f = root / c["file"]
        if not f.is_file():
            continue
        try:
            blob = json.loads(f.read_text(encoding="utf-8"))
        except ValueError:
            (failures if c["kind"] == "hard" else warnings).append(
                {"id": c["id"], "kind": c["kind"], "why": f"{c['file']} does not parse"})
            continue
        node = _dig(blob, c["path"])
        if c.get("keys"):
            if not isinstance(node, dict):
                continue
            v = sum(_count(node.get(k)) or 0 for k in c["keys"])
        else:
            v = _count(node)
        if v is None or v <= c["max"]:
            continue
        (failures if c["kind"] == "hard" else warnings).append(
            {"id": c["id"], "layer": "reports", "field": c["path"], "level": "must_have", "kind": c["kind"],
             "min": c["max"], "value": v, "previous": None, "delta_points": None,
             "why": f"{v:g} in {c['file']} {c['path']} (limit {c['max']:g}; written by {c['source']})"})
    return failures, warnings


def _when(s: str) -> datetime:
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


def load_rules(path: Path = RULES) -> dict:
    d = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    rules = d.get("rules") or []
    errors = []
    seen = set()
    for r in rules:
        rid = r.get("id")
        if rid in seen:
            errors.append(f"duplicate rule id {rid}")
        seen.add(rid)
        if r.get("level") not in LEVELS:
            errors.append(f"{rid}: level must be one of {sorted(LEVELS)}")
        if r.get("kind") not in KINDS:
            errors.append(f"{rid}: kind must be one of {sorted(KINDS)}")
        m = r.get("min")
        if not isinstance(m, (int, float)) or not 0 <= m <= 1:
            errors.append(f"{rid}: min must be a share between 0 and 1")
    if errors:
        raise ValueError("rules.yaml: " + "; ".join(errors))
    texts = d.get("text_checks") or []
    for c in texts:
        if c.get("kind") not in KINDS:
            errors.append(f"{c.get('id')}: kind must be one of {sorted(KINDS)}")
        if c.get("source") not in TEXT_SOURCES:
            errors.append(f"{c.get('id')}: source must be one of {sorted(TEXT_SOURCES)}")
        if c.get("check") not in TEXT_CHECKS:
            errors.append(f"{c.get('id')}: check must be one of {sorted(TEXT_CHECKS)}")
    if errors:
        raise ValueError("rules.yaml: " + "; ".join(errors))
    layer_rules = d.get("layer_rules") or []
    seen_lr = set()
    for r in layer_rules:
        rid = r.get("id")
        if rid in seen_lr or rid in seen:
            errors.append(f"duplicate rule id {rid}")
        seen_lr.add(rid)
        if r.get("metric") not in METRICS:
            errors.append(f"{rid}: metric must be one of {sorted(METRICS)}")
        if r.get("kind") not in KINDS:
            errors.append(f"{rid}: kind must be one of {sorted(KINDS)}")
        m = r.get("min")
        if not isinstance(m, (int, float)) or not 0 <= m <= 1:
            errors.append(f"{rid}: min must be a share between 0 and 1")
        lays = r.get("layers")
        if lays != "all" and not (isinstance(lays, list) and lays and all(isinstance(x, str) for x in lays)):
            errors.append(f"{rid}: layers must be 'all' or a list of layer names")
    if errors:
        raise ValueError("rules.yaml: " + "; ".join(errors))
    reports = d.get("reports") or []
    for c in reports:
        rid = c.get("id")
        if rid in seen or rid in seen_lr:
            errors.append(f"duplicate rule id {rid}")
        seen_lr.add(rid)
        if c.get("kind") not in KINDS:
            errors.append(f"{rid}: kind must be one of {sorted(KINDS)}")
        for k in ("file", "path", "source"):
            if not isinstance(c.get(k), str) or not c[k]:
                errors.append(f"{rid}: {k} must be a non-empty string")
        if not isinstance(c.get("max"), (int, float)) or c["max"] < 0:
            errors.append(f"{rid}: max must be a number of at least 0")
        if "keys" in c and not (isinstance(c["keys"], list) and c["keys"]):
            errors.append(f"{rid}: keys must be a non-empty list")
    if errors:
        raise ValueError("rules.yaml: " + "; ".join(errors))
    invariants = d.get("invariants") or []
    for c in invariants:
        rid = c.get("id")
        if rid in seen or rid in seen_lr:
            errors.append(f"duplicate rule id {rid}")
        seen_lr.add(rid)
        if c.get("kind") not in KINDS:
            errors.append(f"{rid}: kind must be one of {sorted(KINDS)}")
        if c.get("check") not in INVARIANT_CHECKS:
            errors.append(f"{rid}: check must be one of {sorted(INVARIANT_CHECKS)}")
        if not isinstance(c.get("max"), (int, float)) or c["max"] < 0:
            errors.append(f"{rid}: max must be a number of at least 0")
        if c.get("on", "wire") not in ("wire", "staged"):
            errors.append(f"{rid}: on must be wire or staged")
    if errors:
        raise ValueError("rules.yaml: " + "; ".join(errors))
    known = d.get("known_states") or []
    seen_ks = set()
    for k in known:
        rid = k.get("rule")
        if rid not in seen and rid not in {c.get("id") for c in invariants}:
            errors.append(f"known_states: {rid} is not a rule or an invariant")
        if rid in seen_ks:
            errors.append(f"known_states: {rid} is named twice")
        seen_ks.add(rid)
        if isinstance(k.get("value"), bool) or not isinstance(k.get("value"), (int, float)) \
                or not 0 <= k["value"] < float("inf"):
            errors.append(f"known_states {rid}: value must be a number of at least 0")
        # yaml reads 2027-01-31 as a date and a time as a datetime, which is a date too.
        if type(k.get("until")) is not date:
            errors.append(f"known_states {rid}: until must be a date (YYYY-MM-DD)")
        for f in ("reason", "owner_step"):
            if not isinstance(k.get(f), str) or not k[f]:
                errors.append(f"known_states {rid}: {f} must be a non-empty string")
    if errors:
        raise ValueError("rules.yaml: " + "; ".join(errors))
    gate = d.get("gate") or {}
    lk = d.get("links")
    if lk is not None:
        for k in ("max_broken_share", "hard_broken_share"):
            if not isinstance(lk.get(k), (int, float)) or not 0 <= lk[k] <= 1:
                errors.append(f"links.{k} must be a share between 0 and 1")
        if not isinstance(lk.get("min_checked"), int) or lk["min_checked"] < 0:
            errors.append("links.min_checked must be a whole number")
        if not errors and lk["max_broken_share"] > lk["hard_broken_share"]:
            errors.append("links.max_broken_share must not exceed hard_broken_share")
    if errors:
        raise ValueError("rules.yaml: " + "; ".join(errors))
    return {"links": lk, "invariants": invariants, "known_states": known, "rules": rules, "texts": texts, "layer_rules": layer_rules, "reports": reports, "drop_points": float(gate.get("must_see_drop_points", 2)),
            "trend_days": int(gate.get("trend_days", 90))}


# --- Invariants (D10, wave 1 item 0.3) ---------------------------------------
# One number over the whole app_data wire, compared with a `max`. Each check
# takes the loaded wire and the run's time, so the publish guard can hand it a
# wire it changed in memory (CARTA_PUBLISH_SEED_BREAK) or the staged tree.

def _dorm_above_hotel3(data: dict, now: datetime, public: Path | None = None) -> int:
    br = _scorecard()._bed_rules()
    return sum(1 for d in (data.get("destinations") or {}).values()
               if isinstance(d, dict) and not d.get("gateway_of")
               and br.dorm_above_hotel3((d.get("accommodation") or {}).get("beds")))


def _generated_at_age_days(data: dict, now: datetime, public: Path | None = None):
    at = (data.get("meta") or {}).get("generated_at")
    if not isinstance(at, str):
        return None
    t = _when(at)
    if t.tzinfo is None:
        t = t.replace(tzinfo=now.tzinfo)
    return round((now - t).total_seconds() / 86400, 1)


def _rated_without_taste(data: dict, now: datetime, public: Path | None = None):
    """Rated places with no taste profile (D2 wave 2 step 1.2). The profile is
    what the My trips chips and the place page's likes read. Paired with the
    count of rated places: a wire with none rated has not been measured."""
    rated = missing = 0
    for d in (data.get("destinations") or {}).values():
        if not isinstance(d, dict) or d.get("gateway_of") or not d.get("rating"):
            continue
        rated += 1
        if not (d.get("taste") or {}).get("likes"):
            missing += 1
    return missing if rated else None


def _hero_bans_module():
    spec = importlib.util.spec_from_file_location("quality_hero_bans", ROOT / "pipeline" / "photos" / "hero_bans.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _wrong_hero_tokens(data: dict, now: datetime, public: Path | None = None):
    """Heroes whose file name trips pipeline/photos/hero_bans.py (a flag, a
    map, a portrait...). Soft: a place whose whole ladder is banned keeps its
    hero and waits for T1198-f."""
    hb = _hero_bans_module()
    n = places = 0
    for d in (data.get("destinations") or {}).values():
        if not isinstance(d, dict) or d.get("gateway_of"):
            continue
        url = (d.get("image") or {}).get("url")
        if not url:
            continue
        places += 1
        n += hb.is_banned(url, d.get("city") or d.get("name") or "")
    return n if places else None


def _article_module():
    spec = importlib.util.spec_from_file_location("quality_place_article", ROOT / "pipeline" / "photos" / "place_article.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _article_of_two_places(data: dict, now: datetime, public: Path | None = None):
    """Places whose photo article is also the article of a place more than
    AREA_KM away: it cannot be about both (D17: Morley and Holt both carried
    "United Kingdom", photo and readers). Needs no network, so it runs on every
    build; the rule itself (pipeline/photos/place_article.py) runs at harvest."""
    art = _article_module()
    by_article: dict = {}
    for did, d in (data.get("destinations") or {}).items():
        pair = art.pair_of((d.get("image") or {}).get("page")) if isinstance(d, dict) and not d.get("gateway_of") else None
        at = [d[c] if d.get(c) is not None else d.get(c[5:]) for c in ("city_lat", "city_lon")] if pair else [None]
        if None not in at:
            by_article.setdefault(pair, []).append(at)
    if not by_article:
        return None
    return sum(any(art.km_between(*a, *b) > art.AREA_KM for b in ats) for ats in by_article.values() for a in ats)


def _must_see_square_mislabelled(data: dict, now: datetime, public: Path | None = None):
    """Must-see POIs filed as kind "Square" whose name has no "square" in it
    (Manneken Pis is a statue; the kind came from an OSM place=square tag on
    the nearest feature). Read from the POI shards, so only on the served tree."""
    shards = (public / "poi") if public else None
    if shards is None or not shards.is_dir():
        return None
    n = seen = 0
    for f in shards.glob("*.json"):
        try:
            items = json.loads(f.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        for p in items if isinstance(items, list) else []:
            if isinstance(p, dict) and p.get("label") == "must_see":
                seen += 1
                n += p.get("kind") == "Square" and "square" not in str(p.get("name", "")).lower()
    return n if seen else None


INVARIANT_CHECKS = {"dorm_above_hotel3": _dorm_above_hotel3,
                    "generated_at_age_days": _generated_at_age_days,
                    "rated_without_taste": _rated_without_taste,
                    "wrong_hero_tokens": _wrong_hero_tokens,
                    "article_of_two_places": _article_of_two_places,
                    "must_see_square_mislabelled": _must_see_square_mislabelled}


def invariants_gate(checks: list[dict], data: dict, now: datetime, public: Path | None = None,
                    label: str = "wire") -> tuple[list, list]:
    """Failures and warnings of the rules.yaml invariants over one loaded wire.
    A check that cannot be measured (no generated_at) breaks too: an
    unmeasured invariant must not read as a pass."""
    failures, warnings = [], []
    for c in checks:
        if c.get("on", label) != label:
            continue        # a check that reads fields the staged rows do not carry
        v = INVARIANT_CHECKS[c["check"]](data, now, public)
        if v is not None and v <= c["max"]:
            continue
        why = (f"{c['check']} could not be measured" if v is None
               else f"{c['check']} is {v:g} (limit {c['max']:g})")
        (failures if c["kind"] == "hard" else warnings).append(
            {"id": c["id"], "layer": "invariants", "field": c["check"], "level": "must_have", "kind": c["kind"],
             "min": c["max"], "value": v, "previous": None, "delta_points": None, "why": why})
    return failures, warnings


# --- Text checks (T1201, register row T1179-c) -------------------------------
# A generated text is checked when it is written; this re-checks what is on
# disk, so an edited file or a changed template cannot ship unnoticed. Each
# check sorts the reasons summaries.check() gives into one family:
#   dash     a dash or a list separator           (house rule)
#   banned   a banned word or superlative          (house rule)
#   facts    a word, figure, month or claim the walk's own facts do not hold
#   length   outside summaries.MIN_CHARS to MAX_CHARS
TEXT_SOURCES = {"trails_summaries"}
TEXT_CHECKS = {"dash", "banned", "facts", "length"}


def _summaries_module():
    if "trail_summaries" in sys.modules:
        return sys.modules["trail_summaries"]
    path = ROOT / "pipeline" / "trails" / "summaries.py"
    sys.path.insert(0, str(path.parent))
    spec = importlib.util.spec_from_file_location("trail_summaries", path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules["trail_summaries"] = mod
    spec.loader.exec_module(mod)
    return mod


def text_family(reason: str) -> str:
    if reason in ("dash", "separator"):
        return "dash"
    if reason.startswith("banned word"):
        return "banned"
    if reason.startswith("length"):
        return "length"
    return "facts"


def trail_summary_findings(items: dict, wire_dir: Path, sm=None) -> dict:
    """{family: [(id, reason)]} over the summaries file's items, plus
    `not_on_wire`: ids whose walk is not on this wire (the file is older than
    the wire; T1179-e reruns it), checked for dash and length only."""
    sm = sm or _summaries_module()
    rows = {}
    for cc in sorted({(v or {}).get("cc") for v in items.values()} - {None}):
        try:
            blob = json.loads((wire_dir / f"{cc}.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        for r in (blob.get("trips") or []) + (blob.get("listed") or []):
            rows[str(r.get("id"))] = r
    out = {f: [] for f in TEXT_CHECKS}
    out["not_on_wire"] = []
    for tid, item in items.items():
        text = (item or {}).get("text") or ""
        row = rows.get(str(tid))
        if row is None:
            out["not_on_wire"].append((tid, "walk not on this wire"))
            reasons = (["dash"] if sm.DASH_RE.search(text) else []) + (
                ["separator"] if sm.SEPARATOR_RE.search(text) else []) + (
                [f"length {len(text)}"] if not sm.MIN_CHARS <= len(text) <= sm.MAX_CHARS else [])
        else:
            reasons = sm.check(text, sm.facts_of(row, sm.load_detail(wire_dir, row)))
        for b in reasons:
            out[text_family(b)].append((tid, b))
    return out


def text_gate(checks: list[dict], public: Path, summaries: Path | None) -> tuple[list, list]:
    """Failures and warnings of the rules.yaml text checks."""
    if not checks or summaries is None or not summaries.is_file():
        return [], []
    try:
        items = (json.loads(summaries.read_text(encoding="utf-8")) or {}).get("items") or {}
    except ValueError:
        items = None
    failures, warnings = [], []
    if items is None:
        for c in checks:
            (failures if c["kind"] == "hard" else warnings).append(
                {"id": c["id"], "kind": c["kind"], "why": f"{summaries.name} does not parse"})
        return failures, warnings
    found = trail_summary_findings(items, public / "trails")
    for c in checks:
        bad = found.get(c["check"]) or []
        if bad:
            eg = "; ".join(f"{i}: {r}" for i, r in bad[:3])
            (failures if c["kind"] == "hard" else warnings).append(
                {"id": c["id"], "kind": c["kind"],
                 "why": f"{len(bad)} of {len(items)} summaries ({eg})"})
    if found["not_on_wire"] and checks:
        warnings.append({"id": "trails_summaries.stale", "kind": "soft",
                         "why": f"{len(found['not_on_wire'])} of {len(items)} summaries name a walk not on this wire "
                                "(rerun pipeline/trails/summaries.py, T1179-e)"})
    return failures, warnings


def measured_fields() -> set[tuple[str, str]]:
    sc = _scorecard()
    out = {(layer, f) for layer, fields in sc.APP_LAYERS.items() for f in fields}
    out |= {(layer, f) for layer, spec in sc.SHARD_LAYERS.items() for f in spec[3]}
    out |= {(layer, f) for layer, fields in sc.DERIVED.items() for f in fields}
    return out


def measured_layers() -> set[str]:
    sc = _scorecard()
    return set(sc.APP_LAYERS) | set(sc.SHARD_LAYERS)


def layer_rule_problems(layer_rules: list[dict]) -> list[str]:
    known = measured_layers()
    out = []
    for r in layer_rules:
        if isinstance(r.get("layers"), list):
            out += [f"layer rule {r['id']} names {x}, which the scorecard does not measure"
                    for x in r["layers"] if x not in known]
    return out


def evaluate_layers(card: dict, layer_rules: list[dict]) -> tuple[list, list]:
    """Validity, freshness and accuracy per layer against rules.yaml
    `layer_rules` (T1214, from T1142-b). A layer the card did not measure for
    that metric (no records, or accuracy n/a) is skipped: completeness already
    reports an empty layer, and accuracy exists only where an eval set does."""
    failures, warnings = [], []
    for r in layer_rules:
        lays = [x["layer"] for x in card["layers"]] if r["layers"] == "all" else r["layers"]
        for row in card["layers"]:
            if row["layer"] not in lays:
                continue
            v = row.get(r["metric"])
            if v is None or v >= r["min"]:
                continue
            extra = f", {row.get('age_days')} days old" if r["metric"] == "freshness" and row.get("age_days") is not None else ""
            item = {"id": f"{r['id']}.{row['layer']}", "layer": row["layer"], "field": r["metric"],
                    "level": "must_have", "kind": r["kind"], "min": r["min"], "value": v,
                    "previous": None, "delta_points": None,
                    "why": f"{r['metric']} {v * 100:.1f}% is under the floor {r['min'] * 100:.0f}%{extra}"}
            (failures if r["kind"] == "hard" else warnings).append(item)
    return failures, warnings


def coverage_problems(rules: list[dict]) -> list[str]:
    have = {(r.get("layer"), r.get("field")) for r in rules}
    need = measured_fields()
    return ([f"no rule for {lay}.{f}" for lay, f in sorted(need - have)]
            + [f"rule for {lay}.{f}, which the scorecard does not measure" for lay, f in sorted(have - need)])


def previous_fields(out: Path, before: str) -> tuple[dict, str | None]:
    """Field shares of the latest passing card generated before `before`:
    from quality_history.jsonl (lines since T1142 carry the fields), else from
    the dated card files (T1134's first card). A failed run is never the
    baseline, so a drop cannot be waved through by running twice."""
    cut = _when(before)
    best, best_at = None, None
    hist = out / "quality_history.jsonl"
    if hist.is_file():
        for line in hist.read_text(encoding="utf-8").splitlines():
            try:
                h = json.loads(line)
            except ValueError:
                continue
            at = h.get("generated_at")
            if not at or _when(at) >= cut or h.get("gate_ok") is False:
                continue
            fields = {k: v.get("fields") for k, v in (h.get("layers") or {}).items() if v.get("fields")}
            if fields and (best_at is None or _when(at) > _when(best_at)):
                best, best_at = fields, at
    if best is None:
        for f in sorted(out.glob("????-??-??.json")):
            try:
                c = json.loads(f.read_text(encoding="utf-8"))
            except ValueError:
                continue
            at = c.get("generated_at")
            if not at or _when(at) >= cut or c.get("gate", {}).get("ok") is False:
                continue
            if best_at is None or _when(at) > _when(best_at):
                best = {r["layer"]: r.get("fields", {}) for r in c.get("layers", [])}
                best_at = at
    return best or {}, best_at


def evaluate(card: dict, cfg: dict, prev: dict) -> dict:
    by_layer = {r["layer"]: r for r in card["layers"]}
    failures, warnings, must_see = [], [], []
    for r in cfg["rules"]:
        lay, fld = r["layer"], r["field"]
        v = (by_layer.get(lay) or {}).get("fields", {}).get(fld)
        p = (prev.get(lay) or {}).get(fld)
        delta = None if v is None or p is None else round((v - p) * 100, 2)
        row = {"id": r["id"], "layer": lay, "field": fld, "level": r["level"], "kind": r["kind"],
               "min": r["min"], "value": v, "previous": p, "delta_points": delta}
        if r["level"] == "must_see":
            must_see.append(row)
        if v is None:
            # An empty layer (no records) reads null: the scorecard could not measure it.
            (failures if r["kind"] == "hard" else warnings).append({**row, "why": "not measured"})
            continue
        if delta is not None and r["level"] == "must_see" and -delta > cfg["drop_points"]:
            failures.append({**row, "why": f"fell {-delta:.1f} points (gate {cfg['drop_points']:g})"})
        if v < r["min"]:
            (failures if r["kind"] == "hard" else warnings).append(
                {**row, "why": f"{v * 100:.1f}% is under the floor {r['min'] * 100:.0f}%"})
    return {"ok": not failures, "failures": failures, "warnings": warnings,
            "rules": len(cfg["rules"]), "must_see": must_see}


def trend(out: Path, now: str, days: int, current: dict | None = None) -> list[dict]:
    """One point per history line in the last `days` days (plus the current
    card when given), oldest first: each layer's score and whether the gate passed."""
    end = _when(now)
    start = end - timedelta(days=days)
    pts = []
    hist = out / "quality_history.jsonl"
    if hist.is_file():
        for line in hist.read_text(encoding="utf-8").splitlines():
            try:
                h = json.loads(line)
            except ValueError:
                continue
            at = h.get("generated_at")
            if not at or not start <= _when(at) <= end:
                continue
            pts.append({"at": at, "gate_ok": h.get("gate_ok"),
                        "scores": {k: v.get("score") for k, v in (h.get("layers") or {}).items()}})
    if current:
        pts.append(current)
    pts.sort(key=lambda p: _when(p["at"]))
    return pts


def panel(card: dict, result: dict, points: list[dict], days: int, baseline_at: str | None) -> dict:
    keep = ("layer", "wire", "records", "completeness", "validity", "freshness", "age_days", "accuracy", "score")
    return {
        "version": PANEL_VERSION,
        "generated_at": card["generated_at"],
        "public": card.get("public"),
        "gate": {"ok": result["ok"], "rules": result["rules"], "baseline_at": baseline_at,
                 "failures": result["failures"], "warnings": result["warnings"]},
        "layers": [{k: r.get(k) for k in keep} for r in card["layers"]],
        "must_see": result["must_see"],
        "trend": {"days": days, "points": points},
    }


def run(public: Path, now: datetime | None, out: Path, rules_path: Path = RULES,
        write: bool = False, snapshot: Path | None = APP_SNAPSHOT,
        validation: Path | None = VALIDATION, links: Path | None = LINKS,
        summaries: Path | None = SUMMARIES, reports_root: Path | None = ROOT,
        invariants: bool = False) -> tuple[int, dict]:
    cfg = load_rules(rules_path)
    problems = coverage_problems(cfg["rules"]) + layer_rule_problems(cfg.get("layer_rules") or [])
    if problems:
        return 2, {"config_errors": problems}
    sc = _scorecard()
    card = sc.build(public, now)
    prev, prev_at = previous_fields(out, card["generated_at"])
    result = evaluate(card, cfg, prev)
    mfail, mwarn = evaluate_layers(card, cfg.get("layer_rules") or [])
    result["failures"] += mfail
    result["warnings"] += mwarn
    if reports_root is not None:
        rfail, rwarn = reports_gate(cfg.get("reports") or [], reports_root)
        result["failures"] += rfail
        result["warnings"] += rwarn
    vfail, vwarn = _validation_gate(validation)
    lfail, lwarn = _links_gate(cfg, links)
    result["failures"] += vfail + lfail
    result["warnings"] += vwarn + lwarn
    tfail, twarn = text_gate(cfg.get("texts") or [], public, summaries)
    result["failures"] += tfail
    result["warnings"] += twarn
    if invariants and cfg.get("invariants"):
        wire = json.loads((public / "app_data.json").read_text(encoding="utf-8"))
        ifail, iwarn = invariants_gate(cfg["invariants"], wire, _when(card["generated_at"]), public)
        result["failures"] += ifail
        result["warnings"] += iwarn
    result["ok"] = not result["failures"]
    card["gate"] = {"ok": result["ok"], "failures": len(result["failures"]),
                    "warnings": len(result["warnings"]), "baseline_at": prev_at}
    current = {"at": card["generated_at"], "gate_ok": result["ok"],
               "scores": {r["layer"]: r["score"] for r in card["layers"]}}
    if write:
        sc.write_card(card, out, extra={"gate_ok": result["ok"]})
        points = trend(out, card["generated_at"], cfg["trend_days"])
    else:
        points = trend(out, card["generated_at"], cfg["trend_days"], current)
    data = panel(card, result, points, cfg["trend_days"], prev_at)
    if write:
        text = json.dumps(data, indent=1) + "\n"
        (out / "panel.json").write_text(text, encoding="utf-8")
        if snapshot is not None:
            snapshot.parent.mkdir(parents=True, exist_ok=True)
            snapshot.write_text(text, encoding="utf-8")
    return (0 if result["ok"] else 1), data


def main(argv=None) -> int:
    sc = _scorecard()
    ap = argparse.ArgumentParser(description="Data quality gate (D2)")
    ap.add_argument("--public", default=str(sc.PUBLIC))
    ap.add_argument("--now", help="ISO time to age the wires against (tests)")
    # The box resets its checkout before each run (weekly.sh), which would put a
    # tracked history file back; CARTA_QUALITY_OUT moves the output to a
    # folder the reset leaves alone (logs/status/quality on the box).
    ap.add_argument("--out", default=os.environ.get("CARTA_QUALITY_OUT") or str(sc.OUT))
    ap.add_argument("--rules", default=str(RULES))
    ap.add_argument("--write", action="store_true", help="write the card, a history line and the panel")
    ap.add_argument("--no-snapshot", action="store_true",
                    help="do not refresh continent-app/src/admin/dataHealth.json")
    ap.add_argument("--validation", default=str(VALIDATION),
                    help="folder of the D23 validation results whose hard checks join the gate")
    ap.add_argument("--links", default=str(LINKS), help="link health snapshot (D16) whose broken share joins the gate")
    ap.add_argument("--no-validation", action="store_true", help="leave the D23 validation gate out")
    ap.add_argument("--invariants", action="store_true",
                    help="also check rules.yaml `invariants` (the publish guard does)")
    a = ap.parse_args(argv)
    now = _when(a.now) if a.now else None
    try:
        rc, data = run(Path(a.public).resolve(), now, Path(a.out), Path(a.rules), a.write,
                       None if a.no_snapshot else APP_SNAPSHOT,
                       None if a.no_validation else Path(a.validation), Path(a.links),
                       invariants=a.invariants)
    except ValueError as e:
        print(f"quality: {e}", file=sys.stderr)
        return 2
    if rc == 2:
        for p in data["config_errors"]:
            print(f"quality: {p}", file=sys.stderr)
        return 2
    g = data["gate"]
    print(f"quality gate: {'PASS' if g['ok'] else 'FAIL'}, {g['rules']} rules, "
          f"{len(g['failures'])} failed, {len(g['warnings'])} warnings, baseline {g['baseline_at'] or 'none'}")
    for f in g["failures"]:
        print(f"  FAIL [{f['kind']}] {f['id']}: {f['why']}")
    for w in g["warnings"]:
        print(f"  warn [{w['kind']}] {w['id']}: {w['why']}")
    return rc


if __name__ == "__main__":
    sys.exit(main())
