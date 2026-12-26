"""A timer rebuilds no ready-made trips until somebody looked at a new build (docs/owner/data-and-pipeline-runs.md, step 23)."""
from pipeline.tasks import outdoor


def test_a_timer_leaves_the_live_trips(monkeypatch, tmp_path):
    master = tmp_path / "app_data.json"
    master.write_text("{}", encoding="utf-8")
    monkeypatch.setattr(outdoor, "APP_DATA", master)
    monkeypatch.delenv("CARTA_TRIPS", raising=False)
    for tier in ("weekly", "monthly", "quarterly"):
        monkeypatch.setenv("CARTA_TIER", tier)
        ok, why = outdoor.guard_trips()
        assert not ok and "CARTA_TRIPS=1" in why
    monkeypatch.setenv("CARTA_TRIPS", "1")
    assert outdoor.guard_trips()[0]
    monkeypatch.delenv("CARTA_TRIPS")
    monkeypatch.delenv("CARTA_TIER")
    assert outdoor.guard_trips()[0], "a hand run builds them"
