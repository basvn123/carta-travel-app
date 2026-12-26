"""Shared, crash-safe IO for the offline data pipeline.

Tier: Library

Every script that rewrites the multi-megabyte master (app_data/app_data.json)
should write through ``atomic_write_json`` so an interrupted write - a Ctrl-C,
a crash, or a full disk - can never leave a truncated, unparseable file behind.
A direct ``path.write_text(json.dumps(...))`` truncates the file first and then
streams the new bytes, so a failure mid-write destroys the dataset the app and
every downstream script load.

The pattern mirrors the cache writer already in enrich_activities.py: dump to a
temp file on the same directory, flush + fsync it to disk, then ``os.replace``
onto the target (atomic on the same filesystem). ``indent=1`` is the pipeline's
canonical on-disk format, so keeping every writer on this one helper also stops
the whole-file git churn caused by scripts disagreeing on serialization.

Usage:
    from pipeline_io import atomic_write_json, load_json
    data = load_json(MASTER)
    ...
    atomic_write_json(MASTER, data)
"""
import json
import time
import os

try:                                   # flat import, as the pipeline scripts do
    import place_alias
    import provenance
    from photos import place_article
    from wire_contract import check_wire
except ImportError:                    # imported as pipeline.pipeline_io
    from . import place_alias, provenance
    from .photos import place_article
    from .wire_contract import check_wire


def atomic_write_json(path, data, *, indent=1, ensure_ascii=False,
                      separators=None):
    """Serialize ``data`` to ``path`` atomically (tmp -> fsync -> os.replace).

    ``path`` may be a str or pathlib.Path. The temp file lives beside the target
    so os.replace stays on one filesystem and is truly atomic. Pass ``indent=
    None, separators=(",", ":")`` for the compact form served files use.

    A write of the served wire (continent-app/public/app_data.json) is checked
    against docs/wire.schema.json first (T1133): a payload that breaks the
    contract raises WireContractError, naming each field path, and the file
    on disk is left as it was.

    A write of the master or the served wire first stamps every key block
    that has no ``_src``/``_asof`` yet with its source and today's date
    (T1143, ``provenance.stamp_payload``) and lifts the schema to 20, and
    sets ``meta.categories`` to the categories the destinations use
    (``sync_meta_categories``). It also takes the retired rows of
    ``place_alias`` out (D15), so no step can bring a second page of one
    place back, and puts the photos a person decided in place (D17,
    ``photos/place_articles.json``), so no step can bring a refused one back.
    """
    path = os.fspath(path)
    if provenance.is_stamped_path(path):
        place_alias.drop_retired(data)
        place_article.apply(data.get("destinations") or {}, place_article.registry())
        provenance.stamp_payload(data)
        sync_meta_categories(data)
    check_wire(path, data)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=indent, ensure_ascii=ensure_ascii,
                  separators=separators)
        f.flush()
        os.fsync(f.fileno())
    _replace_with_retry(tmp, path)


def sync_meta_categories(data) -> bool:
    """Set ``meta.categories`` to exactly the categories the destinations hold.

    T1215 (row T1149-i): the vocabulary was only ever unioned by the two
    apply_*_categories scripts, so a category every place had lost (palace)
    stayed listed, and categories written by other steps (catalogue_gaps,
    the town expansion: culture, fjords, islands, lakes) never got in. Doing
    it on every write of the master and the served wire keeps the two equal
    whichever step wrote last. A payload without ``meta.categories`` is left
    alone. Returns True when the list changed.
    """
    if not isinstance(data, dict) or not isinstance(data.get("destinations"), dict):
        return False
    meta = data.get("meta")
    if not isinstance(meta, dict) or "categories" not in meta:
        return False
    used = sorted({c for d in data["destinations"].values() if isinstance(d, dict)
                   for c in (d.get("categories") or []) if isinstance(c, str)})
    changed = meta["categories"] != used
    meta["categories"] = used
    return changed


# On Windows os.replace raises PermissionError (WinError 5) whenever ANY other
# handle is open on the target: a second pipeline script reading it, an editor,
# or the virus scanner that opens every file the moment it is written. It is
# transient and clears in seconds, but it aborted a four-hour POI harvest on
# 2026-08-17 at the very last write, leaving the finished work stranded in the
# .tmp file. Retrying costs nothing and turns a lost run into a pause.
_REPLACE_TRIES = 6
_REPLACE_BACKOFF_S = 1.5


def _replace_with_retry(tmp, path):
    last = None
    for attempt in range(_REPLACE_TRIES):
        try:
            os.replace(tmp, path)
            return
        except PermissionError as e:          # Windows: target handle is open
            last = e
            time.sleep(_REPLACE_BACKOFF_S * (attempt + 1))
    # Out of retries. The temp file is complete and valid, so say exactly where
    # it is: the caller's work is recoverable with a single move.
    raise PermissionError(
        f"could not replace {path} after {_REPLACE_TRIES} attempts "
        f"({last}). The finished data is intact at {tmp} - close whatever "
        f"holds the target and move it into place.")


def load_json(path, default=None):
    """Read + parse JSON, returning ``default`` (``{}`` when unset) on any
    failure (missing file, partial/corrupt content)."""
    try:
        with open(os.fspath(path), "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {} if default is None else default


# ---------------------------------------------------------------------------
# What the catalogue means by Europe
# ---------------------------------------------------------------------------

# One window, shared, because harvesting by ISO2 country code quietly drags in
# whatever that country owns worldwide. FR brings Reunion, Guadeloupe, Mayotte,
# Martinique, St Martin and French Guiana; NL brings Aruba; GB brings Bermuda.
# A traveller planning a European trip does not mean any of them, and the
# mountains layer hit this first: the highest point of the Netherlands is Mount
# Scenery on Saba, an 870 m volcano in the Caribbean.
#
# INSIDE on purpose: the Canaries, Madeira and the Azores, because the app
# prices them, and Svalbard, which is Norwegian, sits on the European
# continental shelf and has scheduled flights from Oslo. Svalbard is the reason
# the north edge is 81 rather than the 72 the mountains layer used: everything
# the catalogue holds between 72N and 81N is Svalbard and nothing else.
EUROPE_WINDOW = (-32.0, 26.0, 46.0, 81.0)          # W, S, E, N


def in_europe(lat, lon):
    """Is this coordinate inside the window the catalogue calls Europe?

    Accepts a row's lat/lon. A row with no usable coordinate is NOT in Europe:
    an unplaceable row cannot be shown on a map, so admitting it helps nobody.
    """
    if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
        return False
    w, s, e, n = EUROPE_WINDOW
    return w <= lon <= e and s <= lat <= n


# D25 b: the drop log an export writes ({qid: the gate that kept it off the
# wire}), read by pipeline/famous/coverage.py on the same machine.
EXPORT_DROPS_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                                "data", "reports", "famous", "export_drops")


def write_export_drops(kind, drops, generated, merge=False, path=None):
    """Save an export's drop log. A --countries run passes merge=True, so the
    countries it did not look at keep their reasons from the last log."""
    path = path or os.path.join(EXPORT_DROPS_DIR, f"{kind}.json")
    old = {}
    if merge and os.path.exists(path):
        try:
            with open(path, encoding="utf-8") as f:
                old = json.load(f).get("drops", {})
        except (OSError, ValueError):
            old = {}
    merged = {**old, **drops}
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"generated_at": generated, "n": len(merged),
                   "drops": dict(sorted(merged.items()))},
                  f, ensure_ascii=False, indent=0)
        f.write("\n")
