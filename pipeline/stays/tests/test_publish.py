"""One publish path (T646): apply_stays publishes only a stamped, passed build.

Run:  python -m pytest pipeline/stays/tests -q
"""

import json
import shutil
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import pytest
import yaml

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import apply_stays as A  # noqa: E402
import build_stays as B  # noqa: E402
from bed_rules import same_beds  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]


def build(tmp_path, passed=True):
    (tmp_path / "PT.json").write_text('{"v":1,"cc":"PT","dests":{}}', encoding="utf-8")
    m = {"gate": {"passed": passed, "hash": B.files_hash(tmp_path)}}
    (tmp_path / "manifest.json").write_text(json.dumps(m), encoding="utf-8")
    return m


def test_a_passed_stamped_build_may_be_published(tmp_path):
    assert A.stamp_problem(build(tmp_path), tmp_path) is None


def test_a_failed_gate_is_refused(tmp_path):
    assert "did not pass" in A.stamp_problem(build(tmp_path, passed=False), tmp_path)


def test_a_build_without_a_stamp_is_refused(tmp_path):
    assert "no gate stamp" in A.stamp_problem({"gate": {"passed": True}}, tmp_path)


def test_files_changed_after_the_stamp_are_refused(tmp_path):
    m = build(tmp_path)
    (tmp_path / "PT.json").write_text('{"v":1,"cc":"PT","dests":{"X":{}}}', encoding="utf-8")
    assert "changed" in A.stamp_problem(m, tmp_path)


# D10 (wave 1, 0.1): the box applies its build to its own master, and an
# apply that would lose measured beds is refused.

def _master(n_measured=4, legacy=0):
    dests = {}
    for i in range(n_measured):
        dests[f"m{i}"] = {"accommodation": {"q": "measured", "captured": "2026-11-01",
                                            "beds": {"hotel3": 100}, "supply": {}}}
    for i in range(legacy):
        dests[f"l{i}"] = {"accommodation": {"q": "modelled", "captured": None,
                                            "beds": {"dorm": 34, "hotel3": 216}}}
    return {"meta": {"schema_version": 20}, "destinations": dests}


def _rec(**beds):
    return {"beds": beds or {"hotel3": 90}, "q": "measured", "captured": "2026-11-03", "supply": {}}


def test_apply_build_replaces_legacy_blocks_and_cleans_dorm():
    data = _master(n_measured=0, legacy=3)
    records = {"l0": _rec(), "l1": _rec(dorm=200, hotel3=100), "l2": _rec()}
    n, before, after = A.apply_build(data, records, {"built": "x"})
    assert n == 3 and before["measured"] == 0 and after["measured"] == 3
    assert after["dorm_above_hotel3"] == 0
    assert "dorm" not in data["destinations"]["l1"]["accommodation"]["beds"]
    assert A.loss_problem(before, after) is None


def test_the_block_names_its_modelled_tiers():
    rec = _rec(dorm=30, hotel3=90)
    rec["src"] = {"dorm": {"q": "modelled", "n": 2}, "hotel3": {"q": "measured", "n": 20}}
    assert A.compact(rec)["est"] == ["dorm"]
    rec["src"]["dorm"]["q"] = "measured"
    assert "est" not in A.compact(rec)


def test_the_block_keeps_the_charges_mark_only_when_the_record_has_it():
    rec = {**_rec(bnb_home={"2": 100}), "src": {"bnb_home": {"q": "measured", "n": 40, "charges": "out"}}}
    assert A.compact(rec)["charges"] == "out"
    # The mark speaks of the home price, so it goes with it.
    assert "charges" not in A.compact({**rec, "beds": {"bnb_home": {"2": 900}, "hotel3": 80}})
    rec["src"]["bnb_home"].pop("charges")
    assert "charges" not in A.compact(rec)
    assert "charges" not in A.compact(_rec())


def test_a_partial_build_is_refused(tmp_path, monkeypatch):
    path = tmp_path / "app_data.json"
    path.write_text(json.dumps(_master(n_measured=4)), encoding="utf-8")
    monkeypatch.setattr(A, "OVERRIDE", "")
    records = {"m0": _rec(), "m1": _rec()}          # half the places: 100% -> 50%
    try:
        A.patch(path, records, {"built": "x"})
        raise AssertionError("a partial build must be refused")
    except SystemExit as e:
        assert "places with a scraped bed price would fall" in str(e)
    assert json.loads(path.read_text(encoding="utf-8")) == _master(n_measured=4)   # untouched
    monkeypatch.setattr(A, "OVERRIDE", "test")
    assert A.patch(path, records, {"built": "x"}) == 2


def test_stays_task_writes_the_master():
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    from tasks.prices import TASKS
    stays = next(t for t in TASKS if t["key"] == "stays")
    assert stays["writes_app_data"] is True


class Remote:
    """R2 as folders on this disk, and the live site as a page a local server answers with."""

    def __init__(self, tmp, monkeypatch, page):
        import box_stays
        self.box, self.tmp, self.page = box_stays, tmp, page
        self.live, self.baked = tmp / "r2" / "live", tmp / "r2" / "baked"
        monkeypatch.setattr(box_stays, "V", tmp / "v1")
        monkeypatch.setattr(box_stays, "PREV", tmp / "prev")
        monkeypatch.setattr(box_stays, "STATE", tmp)
        for name, folder in (("LIVE_R2", self.live), ("BAKED_R2", self.baked), ("KEPT_R2", tmp / "r2" / "kept")):
            monkeypatch.setattr(box_stays, name, str(folder))
        monkeypatch.setattr(box_stays, "run", self.rclone)
        self.builds, self.breaks = 0, None

        def make(*a, **k):
            self.builds += 1
            return type("R", (), {"returncode": 0})()
        monkeypatch.setattr(box_stays.subprocess, "run", make)
        monkeypatch.setattr(box_stays, "JOURNAL_SCRAPE", tmp / "journal")
        monkeypatch.setattr(box_stays, "MASTER", tmp / "app_data.json")
        monkeypatch.setattr(A, "V", tmp / "v1")
        monkeypatch.setattr(A, "OVERRIDE", "")
        monkeypatch.setattr(A, "ROOT", tmp)
        monkeypatch.setattr(A, "MASTER", tmp / "app_data.json")
        monkeypatch.setattr(A, "SERVED", tmp / "absent.json")
        monkeypatch.setattr(A, "PUBLIC", tmp / "public_stays")
        A.MASTER.write_text(json.dumps(_master(n_measured=0, legacy=1)), encoding="utf-8")
        outer = self

        class Page(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200)
                self.end_headers()
                self.wfile.write(outer.page.encode())

            def log_message(self, *a):
                pass
        self.server = HTTPServer(("127.0.0.1", 0), Page)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        monkeypatch.setattr(box_stays, "SITE", f"http://127.0.0.1:{self.server.server_port}/")

    def rclone(self, cmd, dry=False):
        if cmd[1] in ("sync", "copy"):
            src, dst = Path(cmd[2]), Path(cmd[3])
            if not src.exists():
                return 3                    # as rclone answers for a folder that is not there
            files = {f.name: f.read_bytes() for f in sorted(src.glob("*")) if "--exclude" not in cmd or f.name != "manifest.json"}
            if cmd[1] == "sync":
                shutil.rmtree(dst, ignore_errors=True)
            dst.mkdir(parents=True, exist_ok=True)
            for name, data in files.items():
                (dst / name).write_bytes(data)
                if self.breaks == str(dst):
                    self.breaks = None
                    return 1                # the line dropped after one file
        return 0

    @staticmethod
    def write(folder, price, **manifest):
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "BE.json").write_text(json.dumps({"v": 1, "cc": "BE", "dests": {"l0": _rec(hotel3=price)}}), encoding="utf-8")
        m = {"gate": {"passed": True, "hash": B.files_hash(folder)}, **manifest}
        (folder / "manifest.json").write_text(json.dumps(m), encoding="utf-8")

    def price(self, folder):
        return json.loads((folder / "BE.json").read_text(encoding="utf-8"))["dests"]["l0"]["beds"]["hotel3"]

    def master(self):
        return json.loads(A.MASTER.read_text(encoding="utf-8"))["destinations"]["l0"].get("accommodation", {}).get("beds", {}).get("hotel3")

    def call(self, monkeypatch, *args):
        monkeypatch.setattr(sys, "argv", ["box_stays.py", *args])
        self.box.main()


OLD_APP = '<html><div id="root"></div></html>'
NEW_APP = '<html><meta name="bed-prices" content="2" /><div id="root"></div></html>'


@pytest.fixture
def remote(tmp_path, monkeypatch):
    r = Remote(tmp_path, monkeypatch, OLD_APP)
    r.write(r.live, 100, built="2026-11-03")
    r.write(r.baked, 100, built="2026-11-03")
    r.write(tmp_path / "v1", 150, built="2027-01-02", model=2)
    yield r
    r.server.shutdown()


def test_a_new_price_method_waits_for_the_app_and_can_go_back(remote, monkeypatch):
    before = json.loads(A.MASTER.read_text(encoding="utf-8"))
    with pytest.raises(SystemExit) as e:
        remote.call(monkeypatch)
    assert e.value.code == 2 and remote.price(remote.live) == 100
    assert json.loads(A.MASTER.read_text(encoding="utf-8")) == before
    remote.page = NEW_APP
    remote.call(monkeypatch)
    assert remote.price(remote.live) == 150 and remote.master() == 150
    # The next wire carries the new copy too, then the app is rolled back.
    remote.write(remote.baked, 150, built="2027-01-02", model=2)
    remote.page = OLD_APP
    monkeypatch.setenv("CARTA_STAYS_BACK", "1")
    remote.call(monkeypatch)
    assert [remote.price(f) for f in (remote.live, remote.baked, A.PUBLIC)] == [100, 100, 100]
    assert not list(remote.live.glob("master*")) and not list(A.PUBLIC.glob("master*"))
    now = json.loads(A.MASTER.read_text(encoding="utf-8"))
    assert now["destinations"] == before["destinations"] and now["meta"].get("stays") == before.get("meta", {}).get("stays")
    monkeypatch.delenv("CARTA_STAYS_BACK")
    with pytest.raises(SystemExit):          # and the next month does not undo it
        remote.call(monkeypatch)
    assert remote.price(remote.live) == 100
    # The guard knows the old beds by their checksums, for as long as they are there.
    marks = json.loads((remote.tmp / "went_back.json").read_text(encoding="utf-8"))
    assert marks["built"] == "2026-11-03" and same_beds(now["destinations"], marks["marks"])
    kept = {f.name: f.read_bytes() for f in (remote.tmp / "r2" / "kept").glob("*")}
    remote.page = NEW_APP                    # forward again
    remote.call(monkeypatch)
    assert remote.price(remote.live) == 150 and remote.master() == 150 and not (remote.tmp / "went_back.json").exists()
    assert {f.name: f.read_bytes() for f in (remote.tmp / "r2" / "kept").glob("*")} == kept


def test_a_build_that_waits_for_the_app_is_not_made_again(remote, monkeypatch, capsys):
    (remote.tmp / "journal").write_text("scraped", encoding="utf-8")
    with pytest.raises(SystemExit):
        remote.call(monkeypatch)
    out = capsys.readouterr().out
    assert remote.builds == 1 and "waits: the same command" in out
    line = [x for x in out.splitlines() if x.startswith("beds build waiting, made at ") and x.endswith(", gate passed")]
    assert len(line) == 1
    with pytest.raises(SystemExit) as e:     # the same line later, on its own, without a download or a change
        remote.call(monkeypatch, "--waiting")
    assert e.value.code == 0 and capsys.readouterr().out.splitlines() == line and remote.builds == 1
    remote.page = NEW_APP
    remote.call(monkeypatch)
    out = capsys.readouterr().out
    assert remote.builds == 1 and remote.price(remote.live) == 150
    assert "taken as it is" in out and "UTC, start: publish the country files" in out and "UTC, end: publish the country files, 0.0 minutes" in out
    remote.call(monkeypatch)                 # published: the next run makes its own
    assert remote.builds == 2


@pytest.mark.parametrize("what", ["journal", "master", "code", "live", "files", "age"])
def test_a_waiting_build_that_changed_is_refused_in_words(remote, monkeypatch, capsys, what):
    (remote.tmp / "journal").write_text("scraped", encoding="utf-8")
    with pytest.raises(SystemExit):
        remote.call(monkeypatch)
    checked = remote.tmp / "checked.json"
    if what == "journal":
        (remote.tmp / "journal").write_text("scraped more", encoding="utf-8")
    elif what == "master":
        A.MASTER.write_text(json.dumps(_master(n_measured=0, legacy=2)), encoding="utf-8")
    elif what == "code":
        source = remote.box.made_from
        monkeypatch.setattr(remote.box, "made_from", lambda: {**source(), "code": "another"})
    elif what == "live":
        remote.write(remote.live, 101, built="2026-11-04")
    elif what == "files":
        remote.write(remote.tmp / "v1", 151, built="2027-01-02", model=2)
    else:
        c = json.loads(checked.read_text(encoding="utf-8"))
        checked.write_text(json.dumps({**c, "at": c["at"] - 25 * 3600}), encoding="utf-8")
    remote.page = NEW_APP
    capsys.readouterr()
    live = remote.price(remote.live)
    with pytest.raises(SystemExit) as e:     # a hand run makes no new one in silence
        remote.call(monkeypatch)
    out = capsys.readouterr().out
    assert e.value.code == 2 and remote.builds == 1 and remote.price(remote.live) == live
    assert "REFUSED, nothing published" in out and "CARTA_STAYS_REBUILD=1" in out
    assert {"age": "older than 24 hours", "files": "not the ones that passed", "live": "the live files"}.get(what, f"changed since: {what}") in out
    with pytest.raises(SystemExit) as e:
        remote.call(monkeypatch, "--waiting")
    assert e.value.code == 2 and capsys.readouterr().out.startswith("NO beds build to publish: the one made at ")
    monkeypatch.setenv(*(("CARTA_TIER", "monthly") if what == "age" else ("CARTA_STAYS_REBUILD", "1")))
    remote.call(monkeypatch)                 # asked for, or a timer
    assert remote.builds == 2


@pytest.mark.parametrize("a_day_later", [False, True])
def test_an_upload_that_stops_halfway_leaves_the_kept_beds_alone(remote, monkeypatch, a_day_later):
    first = {f.name: f.read_bytes() for f in remote.live.glob("*")}
    remote.page, remote.breaks = NEW_APP, str(remote.live)
    with pytest.raises(SystemExit) as e:
        remote.call(monkeypatch)
    assert "publish failed" in str(e.value) and remote.price(remote.live) == 150
    # The manifest goes last, so a half upload still says it is the old build.
    assert json.loads((remote.live / "manifest.json").read_text(encoding="utf-8"))["built"] == "2026-11-03"
    if a_day_later:
        (remote.tmp / "checked.json").unlink()
    remote.call(monkeypatch)
    assert remote.builds == (2 if a_day_later else 1)
    kept = remote.tmp / "r2" / "kept"
    assert {f.name: f.read_bytes() for f in kept.glob("*") if f.name != "master.blocks"} == first
    remote.page = OLD_APP
    remote.call(monkeypatch, "--back")
    assert remote.price(remote.live) == 100 and remote.master() == 216


def test_a_file_that_fails_while_the_old_beds_are_kept_is_not_lost(remote, monkeypatch):
    """rclone goes on with the other files when one fails and says so at the end."""
    (remote.live / "SE.json").write_bytes((remote.live / "BE.json").read_bytes())
    first = {f.name: f.read_bytes() for f in remote.live.glob("*")}
    kept, fails = remote.tmp / "r2" / "kept", [1]

    def flaky(cmd, dry=False):
        rc = remote.rclone(cmd, dry)
        if cmd[1] in ("sync", "copy") and cmd[3] == str(kept) and fails:
            fails.pop()
            (kept / "BE.json").unlink()
            return 1
        return rc
    monkeypatch.setattr(remote.box, "run", flaky)
    remote.page = NEW_APP
    with pytest.raises(SystemExit) as e:
        remote.call(monkeypatch)
    assert "could not keep a copy" in str(e.value) and {f.name: f.read_bytes() for f in remote.live.glob("*")} == first
    remote.call(monkeypatch)
    assert {f.name: f.read_bytes() for f in kept.glob("*") if f.name != "master.blocks"} == first
    remote.page = OLD_APP
    remote.call(monkeypatch, "--back")
    assert {f.name: f.read_bytes() for f in remote.live.glob("*")} == first


@pytest.mark.parametrize("ends", [["2020-01-01", "2020-01-01"], ["2099-01-01", "2020-01-01"], ["2099-01-01", None], [None, None]])
def test_the_way_back_closes_with_the_known_states(remote, monkeypatch, ends):
    """One date: the guard's own list. Taken out or over, the guard refuses the wire of --back, so --back changes nothing."""
    rules = remote.tmp / "rules.yaml"
    rules.write_text(yaml.safe_dump({"known_states": [{"rule": r, "until": u} for r, u in zip(remote.box.OLD_BEDS, ends) if u]}), encoding="utf-8")
    monkeypatch.setattr(remote.box, "RULES", rules)
    remote.page = NEW_APP
    remote.call(monkeypatch)
    before = {p: p.read_bytes() for p in remote.tmp.rglob("*") if p.is_file()}
    remote.page = OLD_APP
    with pytest.raises(SystemExit) as e:
        remote.call(monkeypatch, "--back")
    assert "the way back is closed" in str(e.value) and {p: p.read_bytes() for p in remote.tmp.rglob("*") if p.is_file()} == before


def test_the_known_states_of_the_old_beds_go_together():
    """Both there with one day, or both gone: with one of them the guard refuses the old beds just the same."""
    states = yaml.safe_load((ROOT / "scripts" / "quality" / "rules.yaml").read_text(encoding="utf-8")).get("known_states") or []
    import box_stays
    days = [str(s["until"]) for s in states if s["rule"] in box_stays.OLD_BEDS]
    assert len(days) in (0, 2) and len(set(days)) <= 1


def test_a_later_month_goes_out_and_a_silent_site_holds_only_a_new_method(remote, monkeypatch):
    monkeypatch.setattr(remote.box, "SITE", "http://127.0.0.1:9/")
    with pytest.raises(SystemExit):
        remote.call(monkeypatch)
    assert remote.price(remote.live) == 100
    remote.write(remote.live, 140, built="2026-12-01", model=2)
    monkeypatch.setenv("CARTA_TIER", "monthly")
    remote.call(monkeypatch)
    assert remote.price(remote.live) == 150


def test_the_way_back_without_kept_files_changes_nothing(remote, monkeypatch):
    with pytest.raises(SystemExit):
        remote.call(monkeypatch, "--back")
    assert remote.price(remote.live) == 100 and remote.price(remote.baked) == 100


def test_the_app_says_it_reads_the_method_of_this_build():
    page = (Path(__file__).resolve().parents[3] / "continent-app" / "index.html").read_text(encoding="utf-8")
    assert f'<meta name="bed-prices" content="{B.pm.MODEL}" />' in page


def test_a_refused_bed_build_does_not_stop_the_monthly_run(tmp_path, monkeypatch):
    """The path of carta-monthly.timer: run_pipeline.py takes the stays task as it is registered."""
    sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
    import run_pipeline as RP
    stays = {**next(t for t in RP.TASKS if t["key"] == "stays")}
    after = next(t for t in RP.TASKS if t.get("writes_app_data") and t["key"] != "stays" and t.get("cmds"))
    ran, saved = [], {}

    def cmd(c, **k):
        ran.append(" ".join(map(str, c)))
        return 2 if "box_stays.py" in ran[-1] else 0
    for k, v in {"select_tasks": lambda a, s: [stays, {**after, "guard": None, "cmds": [["next-task"]]}], "run_cmd": cmd, "load_state": dict,
                 "save_state": saved.update, "backup_master": lambda: None, "heartbeat": lambda *a: None, "LOGS": tmp_path,
                 "LOCK": tmp_path / "lock", "other_python_running": list, "chain_followups": lambda *a: [], "held_back": lambda *a: [],
                 "report_pipeline_run": lambda *a: None, "build_freshness_report": lambda *a: {}, "print_freshness_summary": lambda *a: None,
                 "walks_kept": lambda *a: None, "dest_count": lambda: 1}.items():
        monkeypatch.setattr(RP, k, v)
    monkeypatch.setattr(sys, "argv", ["run_pipeline.py", "--max-cadence", "monthly"])
    assert RP.main() == 0
    assert "next-task" in ran and any("run build" in c for c in ran), ran     # the rest ran and shipped
    assert "stays" not in saved and after["key"] in saved                      # still due next month


def test_box_stays_applies_to_the_master(tmp_path, monkeypatch):
    import box_stays
    v = tmp_path / "v1"
    v.mkdir()
    (v / "BE.json").write_text(json.dumps({"v": 1, "cc": "BE", "dests": {"l0": _rec()}}), encoding="utf-8")
    m = {"built": "x", "gate": {"passed": True, "hash": B.files_hash(v)}}
    (v / "manifest.json").write_text(json.dumps(m), encoding="utf-8")
    master = tmp_path / "app_data.json"
    master.write_text(json.dumps(_master(n_measured=0, legacy=1)), encoding="utf-8")
    monkeypatch.setattr(box_stays, "V", v)
    monkeypatch.setattr(box_stays, "PREV", tmp_path / "prev")
    monkeypatch.setattr(box_stays, "STATE", tmp_path)
    monkeypatch.setattr(box_stays, "run", lambda cmd, dry=False: 0)
    monkeypatch.setattr(box_stays, "MASTER", master)
    monkeypatch.setattr(box_stays, "site_knows", lambda: 1)
    monkeypatch.setattr(box_stays.subprocess, "run", lambda *a, **k: type("R", (), {"returncode": 0})())
    monkeypatch.setattr(A, "V", v)
    monkeypatch.setattr(A, "MASTER", master)
    monkeypatch.setattr(A, "SERVED", tmp_path / "absent.json")
    monkeypatch.setattr(A, "PUBLIC", tmp_path / "public_stays")
    monkeypatch.setattr(A, "ROOT", tmp_path)
    monkeypatch.setattr(sys, "argv", ["box_stays.py"])
    box_stays.main()
    acc = json.loads(master.read_text(encoding="utf-8"))["destinations"]["l0"]["accommodation"]
    assert acc["q"] == "measured" and acc["captured"] == "2026-11-03"
