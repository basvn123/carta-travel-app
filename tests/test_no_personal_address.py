"""No script sends a person's own mail address to an outside service (owner, 2026-12-25).

The harvesters name themselves with the app and the site. If a service ever needs a contact
address, the owner chooses one and it comes from the environment, never from the code.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PERSONAL = re.compile(r"[\w.+-]+@(gmail|googlemail|outlook|hotmail|live|icloud|yahoo|telenet|skynet)\.[a-z]{2,}", re.I)


def test_no_personal_mail_address_in_the_pipeline():
    found = []
    for folder in ("pipeline", "scripts", "src", "infra"):
        for path in (ROOT / folder).rglob("*"):
            if path.suffix not in {".py", ".mjs", ".js", ".sh", ".ps1"} or "node_modules" in path.parts:
                continue
            if PERSONAL.search(path.read_text(encoding="utf-8", errors="ignore")):
                found.append(str(path.relative_to(ROOT)))
    assert not found, f"a personal mail address in {found}"
