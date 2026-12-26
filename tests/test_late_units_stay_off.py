"""D10: installing on the box never switches the late flight units on (owner, 2026-12-25)."""
import re
from pathlib import Path

INSTALL = Path(__file__).resolve().parents[1] / "infra" / "hetzner" / "cron" / "install.sh"


def test_install_only_restarts_a_late_unit_that_already_runs():
    lines = [x.strip() for x in INSTALL.read_text(encoding="utf-8").splitlines() if not x.strip().startswith("#")]
    verbs = {}
    for line in lines:
        if "systemctl" not in line or "echo" in line:
            continue
        verb = re.search(r"systemctl\s+([a-z-]+)", line)
        for unit in re.findall(r"carta-late-(?:sweep|fill)", line):
            verbs.setdefault(unit, set()).add(verb.group(1))
    assert verbs == {"carta-late-sweep": {"disable", "try-restart"}, "carta-late-fill": {"disable", "try-restart"}}
