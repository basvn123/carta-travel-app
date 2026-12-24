"""The box run with a known quality state (D10): run_pipeline.py ends as 6, and
run_pipeline.sh still archives and reaches the publish guard, and ends red."""
from __future__ import annotations

import importlib.util
import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SH = ROOT / "infra" / "hetzner" / "cax11" / "run_pipeline.sh"

STUB = """#!/usr/bin/env bash
echo "$*" >> "$STUB_LOG"
case "$*" in
  run_pipeline.py*) exit "$STUB_PIPELINE" ;;
  *publish_guard.py*) exit "$STUB_GUARD" ;;
esac
exit 0
"""


def test_only_a_known_quality_state_alone_ends_as_six():
    sys.path.insert(0, str(ROOT))
    spec = importlib.util.spec_from_file_location("run_pipeline_known", ROOT / "run_pipeline.py")
    rp = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(rp)
    assert rp.exit_code([]) == 0
    assert rp.exit_code([rp.KNOWN_QUALITY]) == 6
    assert rp.exit_code(["quality"]) == 1
    assert rp.exit_code(["ship", rp.KNOWN_QUALITY]) == 1


def box(tmp_path, pipeline, guard=0):
    """The real script, dry, in a throwaway repo with a stub python. -> (exit code, output, the stub's calls)"""
    bash = shutil.which("bash")
    if os.name == "nt" or not bash or not shutil.which("flock"):
        pytest.skip("needs bash and flock (the box and CI are Linux)")
    repo, home = tmp_path / "repo", tmp_path / "home"
    (repo / "continent-app").mkdir(parents=True)
    home.mkdir()
    (repo / "run_pipeline.py").write_text("", encoding="utf-8")
    venv = tmp_path / "venv" / "bin"
    venv.mkdir(parents=True)
    (venv / "activate").write_text("", encoding="utf-8")
    (venv / "python").write_text(STUB, encoding="utf-8")
    (venv / "python").chmod(0o755)
    log = tmp_path / "calls.txt"
    env = {"PATH": os.environ["PATH"], "HOME": str(home), "CARTA_REPO": str(repo), "CARTA_VENV": str(tmp_path / "venv"),
           "CARTA_ENV_FILE": str(home / "none"), "VITE_DATA_BASE": "https://data.example/data", "CARTA_BOX_ML": "none",
           "STUB_LOG": str(log), "STUB_PIPELINE": str(pipeline), "STUB_GUARD": str(guard)}
    p = subprocess.run([bash, str(SH), "--dry-run"], cwd=repo, env=env, capture_output=True, text=True, timeout=120)
    return p.returncode, p.stdout + p.stderr, log.read_text(encoding="utf-8")


def test_the_box_reaches_the_guard_with_a_known_state_and_stays_red(tmp_path):
    rc, out, calls = box(tmp_path, 6)
    assert rc == 6, out
    assert "publish_guard.py" in calls and "publish guard: pass (dry run)" in out
    assert "push.py --only master-current" in calls and "--rc 6" in calls


def test_any_other_failure_still_stops_before_the_guard(tmp_path):
    rc, out, calls = box(tmp_path, 1)
    assert rc == 1 and "publish_guard.py" not in calls and "publish skipped: the pipeline failed" in out
    assert "push.py --only master-current" not in calls


def test_a_good_run_ends_as_zero(tmp_path):
    rc, out, calls = box(tmp_path, 0)
    assert rc == 0 and "publish_guard.py" in calls, out
