"""Tests for scripts/monitor/check.py (T235). Local stub servers only, no network.

Run: python -m unittest tests.test_monitor_check -v   (from the repo root)
"""
import json
import re
import sys
import threading
import unittest
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts" / "monitor"))
import check  # noqa: E402

check.TIMEOUT = 3


def iso(hours_ago):
    return (datetime.now(timezone.utc) - timedelta(hours=hours_ago)).isoformat()


class Stub:
    """One server standing in for app, data host, PostgREST and the alert webhook."""

    def __init__(self):
        self.routes = {}      # path -> (status, body)
        self.posted = []      # webhook bodies
        stub = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_GET(self):
                status, body = stub.routes.get(self.path.split("?")[0], (404, b"no"))
                self.send_response(status)
                self.end_headers()
                self.wfile.write(body)

            def do_POST(self):
                n = int(self.headers.get("Content-Length", 0))
                stub.posted.append(json.loads(self.rfile.read(n)))
                self.send_response(200)
                self.end_headers()

        self.srv = HTTPServer(("127.0.0.1", 0), H)
        self.url = f"http://127.0.0.1:{self.srv.server_port}"
        self.t = threading.Thread(target=self.srv.serve_forever, daemon=True)
        self.t.start()

    def stop(self):
        self.srv.shutdown()
        self.srv.server_close()


def healthy(stub):
    stub.routes["/"] = (200, b'<html><div id="root"></div></html>')
    for layer, field, n in [("beaches", "n_beaches", 2746), ("lakes", "n_lakes", 1681)]:
        stub.routes[f"/data/{layer}/index.json"] = (200, json.dumps({field: n}).encode())
    stub.routes["/rest/v1/pipeline_runs"] = (200, json.dumps([
        {"finished_at": iso(5), "failed": [], "soft_failed": [], "layer_counts": {"beaches": 2746, "lakes": 1681}},
        {"finished_at": iso(173), "failed": [], "soft_failed": [], "layer_counts": {"beaches": 2740, "lakes": 1680}},
    ]).encode())


def cfg_for(stub):
    return {
        "http": [
            {"name": "app", "url": stub.url + "/", "expect_status": [200], "body_contains": '<div id="root"'},
            {"name": "data-host", "url": stub.url + "/data/beaches/index.json", "json": True},
        ],
        "wire_layers": {"base": stub.url + "/data", "layers": {
            "beaches": {"path": "beaches/index.json", "field": "n_beaches", "floor": 2200},
            "lakes": {"path": "lakes/index.json", "field": "n_lakes", "floor": 1350}}},
        "pipeline": {"max_age_hours": 216, "max_drop_fraction": 0.10},
    }


class MonitorTests(unittest.TestCase):
    def setUp(self):
        self.stub = Stub()
        healthy(self.stub)
        self.cfg = cfg_for(self.stub)
        self.env = {"CARTA_SUPABASE_URL": self.stub.url, "CARTA_SUPABASE_SERVICE_KEY": "k"}

    def tearDown(self):
        self.stub.stop()

    def failing(self):
        return {n for n, ok, _ in check.run(self.cfg, self.env) if ok is False}

    def test_healthy_is_silent(self):
        self.assertEqual(self.failing(), set())
        self.assertEqual(check.build_payload(check.run(self.cfg, self.env))["failures"], [])

    def test_endpoint_stopped(self):
        self.stub.stop()
        f = self.failing()
        self.assertIn("http:app", f)
        self.assertIn("wire:beaches", f)
        self.assertIn("pipeline", f)

    def test_wrong_body_and_status(self):
        self.stub.routes["/"] = (200, b"<html>maintenance</html>")
        self.assertIn("http:app", self.failing())
        self.stub.routes["/"] = (502, b"bad gateway")
        self.assertIn("http:app", self.failing())

    def test_data_host_not_json(self):
        self.stub.routes["/data/beaches/index.json"] = (200, b"<html>error</html>")
        self.assertIn("http:data-host", self.failing())

    def test_wire_below_floor(self):
        self.stub.routes["/data/lakes/index.json"] = (200, json.dumps({"n_lakes": 900}).encode())
        self.assertEqual(self.failing(), {"wire:lakes"})

    def test_pipeline_stale(self):
        rows = json.loads(self.stub.routes["/rest/v1/pipeline_runs"][1])
        rows[0]["finished_at"] = iso(300)
        self.stub.routes["/rest/v1/pipeline_runs"] = (200, json.dumps(rows).encode())
        self.assertEqual(self.failing(), {"pipeline:age"})

    def test_pipeline_failed_task(self):
        rows = json.loads(self.stub.routes["/rest/v1/pipeline_runs"][1])
        rows[0]["failed"] = ["crowding"]
        self.stub.routes["/rest/v1/pipeline_runs"] = (200, json.dumps(rows).encode())
        self.assertEqual(self.failing(), {"pipeline:failed"})

    def test_pipeline_row_count_drop(self):
        rows = json.loads(self.stub.routes["/rest/v1/pipeline_runs"][1])
        rows[0]["layer_counts"]["beaches"] = 1200
        self.stub.routes["/rest/v1/pipeline_runs"] = (200, json.dumps(rows).encode())
        self.assertEqual(self.failing(), {"pipeline:row_counts"})
        rows[0]["layer_counts"] = {"lakes": 1681}  # beaches vanished
        self.stub.routes["/rest/v1/pipeline_runs"] = (200, json.dumps(rows).encode())
        self.assertEqual(self.failing(), {"pipeline:row_counts"})

    def test_no_rows_ever(self):
        self.stub.routes["/rest/v1/pipeline_runs"] = (200, b"[]")
        self.assertEqual(self.failing(), {"pipeline:runs"})

    def test_no_credentials_is_skip_not_ok(self):
        res = check.check_pipeline(self.cfg["pipeline"], {})
        self.assertEqual(res[0][1], None)

    def test_webhook_receives_payload_and_exit_code(self):
        import os
        import tempfile
        self.stub.routes["/"] = (503, b"down")
        p = Path(tempfile.mkdtemp()) / "t.json"
        p.write_text(json.dumps(self.cfg))
        old = dict(os.environ)
        os.environ.update(self.env)
        os.environ["ALERT_WEBHOOK_URL"] = self.stub.url + "/hook"
        try:
            code = check.main(["--targets", str(p), "--json"])
        finally:
            os.environ.clear()
            os.environ.update(old)
        self.assertEqual(code, 1)
        self.assertEqual(len(self.stub.posted), 1)
        self.assertIn("http:app", self.stub.posted[0]["text"])
        self.assertEqual(self.stub.posted[0]["failures"][0]["check"], "http:app")


class BackupFreshnessTests(unittest.TestCase):
    """T1159-c (T1211): a stopped nightly backup turns the monitor red."""
    NOW = datetime(2026, 11, 7, 12, 0, tzinfo=timezone.utc)
    CFG = {"max_age_hours": 36}

    def doc(self, at, status="ok"):
        return {"status": status, "file": "supabase-nightly-x.dump.gpg", "bytes": 4096, "at": at}

    def test_fresh_backup_passes(self):
        [(_, ok, _d)] = check.evaluate_backup(self.doc("20261107T030000Z"), self.CFG, self.NOW)
        self.assertTrue(ok)

    def test_old_backup_fails(self):
        [(_, ok, d)] = check.evaluate_backup(self.doc("20261105T030000Z"), self.CFG, self.NOW)
        self.assertFalse(ok)
        self.assertIn("57 hours", d)

    def test_failed_or_junk_status_fails(self):
        self.assertFalse(check.evaluate_backup(self.doc("20261107T030000Z", "failed"), self.CFG, self.NOW)[0][1])
        self.assertFalse(check.evaluate_backup(None, self.CFG, self.NOW)[0][1])
        self.assertFalse(check.evaluate_backup(self.doc("yesterday"), self.CFG, self.NOW)[0][1])

    def test_off_by_default_is_a_skip(self):
        self.assertIsNone(check.check_backup({"enabled": False})[0][1])
        self.assertIsNone(check.check_backup(None)[0][1])

    def test_unreadable_url_fails(self):
        [(_, ok, _d)] = check.check_backup({"enabled": True, "url": "http://127.0.0.1:9/backup.json"})
        self.assertFalse(ok)


class Fares(unittest.TestCase):
    """D10: what the sweep Worker reports about its sources turns the monitor red."""
    NOW = datetime(2027, 1, 12, 12, 0, tzinfo=timezone.utc)
    CFG = {"max_age_hours": 12}

    def doc(self, at="2027-01-12T09:00:00.000Z", alarm=(), asked=25500):
        day = {"asked": asked, "ok": 0, "empty": 0, "failed": 0, "refused": 0, "normal": asked}
        return {"v": 1, "at": at, "alarm": list(alarm), "sources": {"worker": {"day": day, "share": 1, "paused": None, "alarm": []}}}

    def ask(self, doc):
        [(_, ok, detail)] = check.evaluate_fares(doc, self.CFG, self.NOW)
        return ok, detail

    def test_a_good_report_says_how_many_pages_were_normal(self):
        self.assertEqual(self.ask(self.doc()), (True, "worker: 25500 normal pages of 25500 in a day"))
        self.assertEqual(self.ask(self.doc(asked=0)), (True, "nothing asked yet"))

    def test_its_alarm_an_old_report_and_junk_fail(self):
        ok, detail = self.ask(self.doc(alarm=["box is refused by Google (no-normal-pages) and stopped until 2027-01-13 09:00 UTC"]))
        self.assertFalse(ok)
        self.assertIn("no-normal-pages", detail)
        self.assertIn("27 hours", self.ask(self.doc(at="2027-01-11T09:00:00Z"))[1])
        for junk in (None, {}, {"at": "today", "alarm": []}):
            self.assertFalse(self.ask(junk)[0])

    def test_a_planted_refusal_goes_out_as_an_alert_and_ends_red(self):
        """The whole way: the file on the data host, the check, the message, the exit code that turns the run red."""
        stub = Stub()
        now = datetime.now(timezone.utc).isoformat()
        url = stub.url
        for alarm, code in (([], 0), (["worker got a normal page on 0 of its last 60 searches, over 3 hours"], 1)):
            stub.routes["/health.json"] = (200, json.dumps(self.doc(at=now, alarm=alarm)).encode())
            res = check.check_fares({"enabled": True, "url": f"{url}/health.json", "max_age_hours": 12})
            payload = check.build_payload(res)
            self.assertEqual(len(payload["failures"]), code)
        check.notify(payload, f"{url}/hook")
        self.assertIn("normal page on 0 of its last 60", json.dumps(stub.posted))
        stub.stop()

    def test_the_whole_monitor_asks_for_the_report(self):
        """Through run(), or the check can be unplugged with every other test still green."""
        stub = Stub()
        self.addCleanup(stub.stop)
        healthy(stub)
        cfg = {**cfg_for(stub), "fares": {"enabled": True, "url": f"{stub.url}/health.json", "max_age_hours": 12}}
        env = {"CARTA_SUPABASE_URL": stub.url, "CARTA_SUPABASE_SERVICE_KEY": "k"}
        now = datetime.now(timezone.utc).isoformat()
        for alarm, failing in (([], set()), (["worker is refused by Google"], {"fares"})):
            stub.routes["/health.json"] = (200, json.dumps(self.doc(at=now, alarm=alarm)).encode())
            self.assertEqual({n for n, ok, _ in check.run(cfg, env) if ok is False}, failing)

    def test_it_reads_the_file_the_worker_writes(self):
        root = Path(__file__).resolve().parents[1]
        src = (root / "continent-app/workers/flight-sweep/src/index.mjs").read_text(encoding="utf-8")
        prefix = re.search(r"const FILE_PREFIX = '([^']+)'", src).group(1)
        name = re.search(r"HEALTH_KEY = `\$\{FILE_PREFIX\}([^`]+)`", src).group(1)
        targets = json.loads((root / "scripts/monitor/targets.json").read_text(encoding="utf-8"))
        self.assertTrue(targets["fares"]["url"].endswith(f"/{prefix}{name}"))

    def test_off_by_default_is_a_skip(self):
        self.assertIsNone(check.check_fares({"enabled": False})[0][1])
        self.assertIsNone(check.check_fares(None)[0][1])


if __name__ == "__main__":
    unittest.main()
