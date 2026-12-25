"""The rolling price refresh with a fake source: the queue, the budget, blocks,
restarts, the daily sample and the age limit.

The clock and the sleep are injected: no test waits and none uses the network.
    python -m pytest tests/test_refresh_engine.py -q
"""

import copy
import json
import random
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from pipeline.refresh import accuracy, engine, run  # noqa: E402
from pipeline.refresh.engine import DAY_S, Engine  # noqa: E402
from pipeline.refresh.sources import (BLOCKED, FAILED, NONE, ODD, PRICES, Answer,  # noqa: E402
                                      Question, question_from)
from pipeline.refresh.sources.fake import FakeSource, make_questions, prices  # noqa: E402
from pipeline.refresh.state import State  # noqa: E402

VECTORS = json.loads((ROOT / "tests" / "fixtures" / "refresh_vectors.json").read_text(encoding="utf-8"))
SHIPPED = json.loads((ROOT / "continent-app" / "config" / "refresh.json").read_text(encoding="utf-8"))
START = datetime(2027, 3, 1, 8, tzinfo=timezone.utc).timestamp()
KIND = "beds.fake"


class Clock:
    def __init__(self, now=START):
        self.now, self.slept = now, []

    def __call__(self):
        return self.now

    def sleep(self, seconds):
        assert seconds > 0
        self.slept.append(seconds)
        self.now += seconds


def config(pages_per_day=100, sample_per_day=0, **back_off):
    """The shipped numbers with a fake source; 100 pages less 20% is 80 a day."""
    cfg = copy.deepcopy(SHIPPED)
    cfg["sources"]["fake"] = {"pages_per_day": pages_per_day, "margin": 0.2, "pace_s": [3, 6],
                              "seconds_per_page": 9}
    cfg["kinds"][KIND] = {"source": "fake", "start_days": 30, "points_per_1000": None}
    cfg["accuracy"]["sample_per_day"] = sample_per_day
    cfg["back_off"].update(back_off)
    return cfg


@pytest.fixture
def lab(tmp_path):
    """make(questions, ...) -> (engine, source, clock, state) on one state file."""
    opened = []

    def make(questions=(), cfg=None, clock=None, **fake):
        clock = clock or Clock()
        state = State(tmp_path / "refresh.sqlite")
        opened.append(state)
        source = FakeSource(questions=questions, on_ask=lambda q: setattr(clock, "now", clock.now + 5), **fake)
        eng = Engine(source, state, cfg or config(), clock=clock, sleep=clock.sleep,
                     rng=random.Random(1), log=lambda text: None)
        return eng, source, clock, state
    yield make
    for state in opened:
        state.close()


ODD_PAGE = Answer(ODD, seconds=5, note="a header for another town")
NO_BEDS = Answer(NONE, seconds=5, note="0 properties found")
WALL = Answer(BLOCKED, seconds=1, note="403")


# ------------------------------------------------- the rules and the config --- #

def near(got, want):
    return got == pytest.approx(want, abs=1e-9)


@pytest.mark.parametrize("case", VECTORS["value"], ids=lambda c: c["name"])
def test_value(case):
    assert near(engine.value(case["facts"], VECTORS["config"]), case["expected"])


@pytest.mark.parametrize("case", VECTORS["age_limit"], ids=lambda c: c["name"])
def test_age_limit(case):
    assert engine.age_limit(case["pairs"], case["start_days"], VECTORS["config"]["drift"]) == case["expected"]


@pytest.mark.parametrize("case", VECTORS["budget_left"], ids=lambda c: c["name"])
def test_budget_left(case):
    assert engine.budget_left(case["pages_per_day"], case["margin"], case["spent"]) == case["expected"]


@pytest.mark.parametrize("case", VECTORS["back_off"], ids=lambda c: c["name"])
def test_back_off(case):
    assert engine.back_off(case["signs"], VECTORS["config"]["back_off"]) == case["expected"]


def test_every_number_in_the_config_has_its_reason():
    blocks = [SHIPPED[k] for k in ("demand", "need", "gain", "drift", "back_off", "accuracy")]
    blocks += [*SHIPPED["sources"].values(), *SHIPPED["kinds"].values()]
    assert len(blocks) > 8
    for block in blocks:
        named = set(block) - {"why", "hold"}      # a hold is its own reason
        if "start_days" in block:
            assert block["source"] in SHIPPED["sources"]
            named -= {"source"}
        assert set(block["why"]) == named
        assert all(len(text) > 20 for text in block["why"].values())


def test_freshness():
    assert [engine.freshness(a, 30, 3) for a in (30, 31, 90, 91)] == ["fresh", "old", "old", "gone"]


# ------------------------------------------------------------- a normal day --- #

def test_a_normal_day(lab):
    qs = make_questions(10)
    eng, source, clock, state = lab(qs, answers={qs[3].id: NO_BEDS})
    out = eng.run(qs)
    assert out["pages"] == 10 and out["stop"] == "nothing left to ask"
    assert out["answers"] == {PRICES: 9, NONE: 1, ODD: 0, BLOCKED: 0, FAILED: 0}
    assert source.asked == [q.id for q in qs]           # equal value: by id
    assert all(3 <= s <= 6 for s in clock.slept) and len(clock.slept) == 9
    assert state.spent("fake", "2027-03-01") == 10
    rows, at = state.rows(qs[0].id)
    assert [r["price"] for r in rows] == [80, 100, 120] and at > START
    assert state.answered(qs[0].id)["price"] == 100
    assert state.rows(qs[3].id) == (None, None)         # looked up, does not exist
    assert ("fake|p003|2027-08-17", NONE) in source.stored


def test_the_most_useful_question_first(lab):
    qs = make_questions(4)
    eng, source, _, _ = lab(qs)
    eng.places = {"p000": {"views": 5, "class": "village", "rating": 5},
                  "p001": {"views": 3000, "class": "metro", "rating": 9},
                  "p002": {"views": 200, "class": "city", "rating": 7}}
    held = Question(**{**qs[1].as_dict(), "id": "fake|p001|thick", "held": 20})
    two = Question(**{**qs[1].as_dict(), "id": "fake|p001|two", "pages": 3})
    eng.run([*qs, held, two])
    assert source.asked[0] == qs[1].id
    assert source.asked.index(qs[2].id) < source.asked.index(qs[0].id)
    assert source.asked.index(two.id) > 0 and source.asked.index(held.id) > source.asked.index(two.id)


def test_the_budget_ends_the_day_and_the_next_day_goes_on(lab):
    qs = make_questions(100)
    eng, source, clock, state = lab(qs)
    out = eng.run(qs)
    assert out["pages"] == 80 and out["stop"].startswith("the budget of 2027-03-01 is used (80 of 80")
    assert eng.run(qs)["pages"] == 0
    clock.now += DAY_S
    assert eng.run(qs)["pages"] == 20
    assert sorted(source.asked) == sorted(q.id for q in qs)   # nothing twice


def test_max_pages_and_max_hours(lab):
    qs = make_questions(50)
    eng, _, clock, _ = lab(qs)
    assert eng.run(qs, max_pages=7) == {**eng.run(qs, max_pages=0), "pages": 7,
                                        "answers": {PRICES: 7, NONE: 0, ODD: 0, BLOCKED: 0, FAILED: 0}}
    before = clock.now
    assert eng.run(qs, max_seconds=60)["stop"] == "--max-hours reached"
    assert clock.now - before < 60 + 11


# ------------------------------------------------------ never twice, and none --- #

def test_nothing_is_asked_twice_inside_its_age_limit(lab):
    qs = make_questions(5)
    eng, source, clock, _ = lab(qs)
    for _ in range(29):                       # the limit of the fake kind is 30 days
        eng.run(qs)
        clock.now += DAY_S
    assert len(source.asked) == 5
    clock.now += 2 * DAY_S
    eng.run(qs)
    assert len(source.asked) == 10


def test_none_comes_back_only_after_none_days(lab):
    qs = make_questions(1, day="2029-08-17")
    eng, source, clock, _ = lab(qs, default=NO_BEDS)
    eng.run(qs)
    clock.now += 179 * DAY_S
    eng.run(qs)
    assert len(source.asked) == 1
    clock.now += DAY_S
    eng.run(qs)
    assert len(source.asked) == 2


def test_a_passed_night_is_not_asked(lab):
    eng, source, clock, _ = lab()
    eng.run([Question("old", KIND, "fake", "p", {"date": "2027-02-28"}),
             Question("month", KIND, "fake", "p", {"date": "2027-03"}),
             Question("plain", KIND, "fake", "p")])
    assert sorted(source.asked) == ["month", "plain"]


def test_a_kind_under_stop_below_is_not_asked(lab):
    qs, cfg = make_questions(3), config()
    cfg["kinds"][KIND]["points_per_1000"] = cfg["gain"]["stop_below"] / 2
    eng, source, _, _ = lab(qs, cfg)
    assert eng.run(qs)["pages"] == 0 and source.asked == []
    # A list a person made is asked all the same.
    assert eng.run(qs, gap=True)["pages"] == 3


# ------------------------------------------------------------- odd and failed --- #

def test_odd_and_failed_never_become_a_price_or_none(lab):
    qs = make_questions(5)
    eng, source, clock, state = lab(qs, answers={
        qs[0].id: ODD_PAGE,
        qs[1].id: RuntimeError("the browser is gone"),
        qs[2].id: Answer(PRICES, [], 5),              # prices without rows
        qs[3].id: Answer(NONE, [{"price": 1}], 5),    # none, with a price on the page
        qs[4].id: "not an answer"})
    out = eng.run(qs)
    assert out["answers"] == {PRICES: 0, NONE: 0, ODD: 3, BLOCKED: 0, FAILED: 2}
    assert source.stored == []
    for q in qs:
        assert state.answered(q.id) is None and state.rows(q.id) == (None, None)
        assert state.last(q.id)["rows"] is None
    assert "RuntimeError: the browser is gone" in state.last(qs[1].id)["note"]


def test_a_later_odd_page_leaves_the_last_price_with_its_age(lab):
    qs = make_questions(1)
    eng, _, clock, state = lab(qs, answers={2: ODD_PAGE})
    eng.run(qs)
    first = state.rows(qs[0].id)
    clock.now += 31 * DAY_S
    eng.run(qs)
    assert state.last(qs[0].id)["status"] == ODD
    assert state.rows(qs[0].id) == first


def test_a_source_that_cannot_store_counts_as_failed(lab):
    qs = make_questions(1)
    eng, source, _, state = lab(qs)
    source.store = lambda q, a: 1 / 0
    assert eng.run(qs)["answers"][FAILED] == 1
    assert state.answered(qs[0].id) is None


def test_odd_is_asked_again_a_few_times_then_a_person_looks(lab):
    qs = make_questions(1)
    eng, source, clock, state = lab(qs, default=ODD_PAGE)
    for _ in range(10):
        eng.run(qs)
        eng.run(qs)                           # not twice on one day
        clock.now += DAY_S
    assert len(source.asked) == 1 + SHIPPED["need"]["odd_retries"]
    assert [r["id"] for r in state.for_person("fake", SHIPPED["need"]["odd_retries"])] == [qs[0].id]
    assert [e["kind"] for e in state.events()].count("person") == 1
    assert state.ask_again(qs[0].id) and not state.ask_again("unknown")
    clock.now += DAY_S
    eng.run(qs)
    assert len(source.asked) == 2 + SHIPPED["need"]["odd_retries"]


def test_failures_wait_longer_and_end_the_run(lab):
    qs = make_questions(20)
    eng, source, clock, state = lab(qs, default=OSError("no network"))
    out = eng.run(qs)
    assert out["pages"] == 6 and "6 failures in a row" in out["stop"]
    assert clock.slept == sorted(clock.slept) and clock.slept[0] >= 6
    assert state.pause("fake")["until"] == 0            # our network is not a block
    assert state.events()[0]["kind"] == "failed"
    clock.now += 3600
    eng.run(qs, max_pages=1)
    assert source.asked[-1] == qs[6].id                 # the failed ones wait their turn
    clock.now += 5 * 3600
    eng.run(qs, max_pages=1)
    assert source.asked[-1] == qs[0].id


# ------------------------------------------------------------ signs and stops --- #

def test_slow_answers_double_the_pause_and_a_clean_round_halves_it(lab):
    qs = make_questions(60)
    speed = {"seconds": 5.0}
    eng, _, clock, state = lab(qs, default=lambda q: prices(100, seconds=speed["seconds"]))
    eng.run(qs, max_pages=24)
    assert state.pause("fake")["factor"] == 1
    speed["seconds"] = 9.0
    eng.run(qs, max_pages=11)                 # five fast and seven slow would already do
    assert state.pause("fake")["factor"] == 2
    clock.slept.clear()
    speed["seconds"] = 5.0
    eng.run(qs, max_pages=5)
    assert all(6 <= s <= 12 for s in clock.slept[1:])
    eng.run(qs, max_pages=8)
    assert state.pause("fake")["factor"] == 1
    assert [e["kind"] for e in state.events()] == ["ease", "slow"]


def test_an_odd_run_slows_down_then_stops_the_source(lab):
    qs = make_questions(60)
    eng, source, clock, state = lab(qs, default=ODD_PAGE)
    out = eng.run(qs)
    # Four odd pages per doubling: 2, 4, 8, 16, 32 times 3 s passes the longest pause of 60 s.
    assert out["stop"].startswith("odd at") and len(source.asked) == 24
    assert max(clock.slept) <= SHIPPED["back_off"]["pause_max_s"]
    assert state.pause("fake")["until"] == pytest.approx(clock.now + DAY_S, abs=10)
    assert eng.run(qs)["pages"] == 0


def test_a_block_stops_the_source_and_a_second_one_for_longer(lab):
    qs = make_questions(70)
    eng, source, clock, state = lab(qs, answers={3: WALL, 5: WALL, 7: WALL})

    def blocked_for():
        out = eng.run(qs)
        assert out["stop"].startswith("blocked at") and out["answers"][BLOCKED] == 1
        days = (state.pause("fake")["until"] - clock.now) / DAY_S
        asked = len(source.asked)
        clock.now += days * DAY_S - 60
        assert eng.run(qs)["stop"].startswith("stopped until")
        assert len(source.asked) == asked
        clock.now += 120
        return round(days, 3)

    assert blocked_for() == 1
    assert blocked_for() == 2
    clock.now += 31 * DAY_S                   # both are forgotten
    assert blocked_for() == 1
    blocks = [e for e in state.events() if e["kind"] == "block"]
    assert [e["days"] for e in blocks] == [1, 2, 1] and all("403" in e["text"] for e in blocks)
    # The blocked question had no answer, so it is asked again.
    assert source.asked.count(source.asked[2]) == 2


def test_the_pause_after_a_block_starts_doubled(lab):
    qs = make_questions(10)
    eng, _, clock, _ = lab(qs, answers={1: WALL})
    eng.run(qs)
    clock.now += DAY_S + 60
    clock.slept.clear()
    eng.run(qs, max_pages=5)
    assert all(6 <= s <= 12 for s in clock.slept)


# ----------------------------------------------------- restarts and two at once --- #

def test_a_restart_in_the_middle(lab):
    qs = make_questions(100)
    first, killed, clock, _ = lab(qs, answers={31: KeyboardInterrupt()})
    with pytest.raises(KeyboardInterrupt):
        first.run(qs)
    second, source, _, state = lab(qs, clock=clock)      # a new process on the same file
    assert state.spent("fake", "2027-03-01") == 31       # the page that was out is counted
    out = second.run(qs)
    assert out["pages"] == 49 and "budget" in out["stop"]
    assert not set(killed.asked[:30]) & set(source.asked)
    assert source.asked[0] == killed.asked[30]
    assert 0 < clock.slept[30] <= 6                      # a restart is no way round the pause


def test_a_killed_request_holds_the_source_only_for_a_while(lab):
    eng, _, clock, state = lab(make_questions(1))
    hold = SHIPPED["back_off"]["ask_max_s"]
    assert state.reserve("fake", "2027-03-01", 1, 80, clock.now, hold, lambda: True) == ("go", None)
    # A second process while the first request is out: it waits.
    word, seconds = state.reserve("fake", "2027-03-01", 1, 80, clock.now + 10, hold, lambda: True)
    assert (word, seconds) == ("wait", hold - 10)
    eng.run(make_questions(1))
    assert clock.slept == [hold] and state.spent("fake", "2027-03-01") == 2


WORKER = """
import json, random, sys
sys.path.insert(0, {root!r})
from pipeline.refresh.engine import Engine
from pipeline.refresh.sources.fake import FakeSource, make_questions
from pipeline.refresh.state import State
now = [{start}]
def sleep(s): now[0] += s
def later(q): now[0] += 5
state = State(sys.argv[1])
cfg = json.load(open(sys.argv[2], encoding="utf-8"))
source = FakeSource(on_ask=later)
out = Engine(source, state, cfg, clock=lambda: now[0], sleep=sleep, log=lambda t: None).run(make_questions(200))
print(json.dumps([out["pages"], out["stop"]]))
"""


def test_two_processes_share_one_budget(tmp_path):
    (tmp_path / "config.json").write_text(json.dumps(config()), encoding="utf-8")
    script = tmp_path / "worker.py"
    script.write_text(WORKER.format(root=str(ROOT), start=START), encoding="utf-8")
    args = [sys.executable, str(script), str(tmp_path / "refresh.sqlite"), str(tmp_path / "config.json")]
    both = [subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True) for _ in range(2)]
    said = [p.communicate(timeout=300) for p in both]
    assert [p.returncode for p in both] == [0, 0], said
    pages = [json.loads(out)[0] for out, _ in said]
    assert sum(pages) == 80
    state = State(tmp_path / "refresh.sqlite")
    assert state.spent("fake", "2027-03-01") == 80
    assert state.con.execute("select count(*) from asked").fetchone()[0] == 80
    state.close()


# ---------------------------------------------------------- the daily accuracy --- #

def test_wilson():
    # The textbook case: 8 of 10 is 49% to 94%.
    assert accuracy.wilson(8, 10) == [0.4902, 0.9433]
    assert accuracy.wilson(0, 10)[0] == 0 and accuracy.wilson(10, 10)[1] == 1
    assert accuracy.wilson(0, 0) is None


def test_the_sample_is_repeatable_and_drawn_from_what_had_a_price(lab):
    qs = make_questions(40)
    cfg = config(sample_per_day=5)
    eng, source, clock, state = lab(qs, cfg, answers={qs[0].id: NO_BEDS, qs[1].id: ODD_PAGE})
    assert accuracy.draw(state, cfg, "fake", clock.now) == []      # nothing had a price before today
    eng.run(qs)
    clock.now += DAY_S
    first = [q.id for q in accuracy.draw(state, cfg, "fake", clock.now)]
    assert len(set(first)) == 5 and not {qs[0].id, qs[1].id} & set(first)
    assert [q.id for q in accuracy.draw(state, cfg, "fake", clock.now)] == first
    state.con.execute("delete from samples")                       # also when drawn afresh
    assert [q.id for q in accuracy.draw(state, cfg, "fake", clock.now + 3600)] == first
    assert [q.id for q in accuracy.draw(state, cfg, "fake", clock.now + DAY_S)] != first


def test_the_sample_is_asked_first_compared_and_resumed(lab):
    qs = make_questions(20)
    cfg = config(sample_per_day=6)
    eng, source, clock, state = lab(qs, cfg)                       # 100, range 90 to 110
    eng.run(qs)
    clock.now += 10 * DAY_S
    drawn = accuracy.draw(state, cfg, "fake", clock.now)
    ids = [q.id for q in drawn]
    source.asked.clear()
    source.answers = {ids[0]: prices(105), ids[1]: prices(111), ids[2]: prices(200), ids[3]: NO_BEDS,
                      ids[4]: ODD_PAGE, ids[5]: TimeoutError("slow")}
    eng.run(qs, sample=drawn)
    assert source.asked == ids                                     # the queue itself is fresh
    assert [q.id for q in accuracy.draw(state, cfg, "fake", clock.now)] == [ids[5]]   # only the failed one is left
    k = accuracy.report(state, cfg, "fake", clock.now, qs)["kinds"][KIND]
    assert (k["n"], k["n_range"], k["drawn"], k["gone"], k["odd"], k["not_answered"]) == (3, 3, 6, 1, 1, 1)
    assert k["within_10pct"] == round(2 / 3, 4)                    # 100 against 105 and 111, not 200
    assert k["in_range"] == round(1 / 3, 4)
    assert k["within_10pct_interval"] == accuracy.wilson(2, 3)
    assert k["against"] == ["last answer"]
    week_two = next(b for b in k["change_by_age"] if b["from_days"] == 7)
    assert week_two["n"] == 3 and week_two["median_change"] == 0.11
    assert k["alarm"] is None and "an alarm needs" in k["alarm_why"]


def test_the_sample_compares_with_what_the_app_shows(lab):
    qs, cfg = make_questions(3), config(sample_per_day=3)
    eng, source, clock, state = lab(qs, cfg)
    eng.run(qs)
    clock.now += DAY_S
    app = {qs[0].id: {"price": 100, "low": 90, "high": 95}, qs[1].id: None}

    def shown(q):
        return app[q.id] if q.id in app else 1 / 0
    source.shown = shown
    eng.run(qs, sample=accuracy.draw(state, cfg, "fake", clock.now))
    k = accuracy.report(state, cfg, "fake", clock.now)["kinds"][KIND]
    assert (k["n"], k["within_10pct"], k["in_range"], k["against"]) == (1, 1.0, 0.0, ["app"])


def put_samples(state, n, change, age, day="2027-03-01"):
    for i in range(n):
        state.con.execute("insert into samples (day, id, kind, status, age_days, old_price, new_price, "
                          "shown_price, shown_low, shown_high, against) values (?,?,?,?,?,?,?,?,?,?,?)",
                          (day, f"{age}|{change}|{i}", KIND, PRICES, age, 100, 100 * (1 + change),
                           100, 90, 110, "app"))


def test_drift_sets_the_age_limit(lab):
    qs = make_questions(1)
    eng, source, clock, state = lab(qs)
    put_samples(state, 30, 0.02, 5)
    put_samples(state, 29, 0.18, 21)
    assert eng.limit_days(KIND) == 30                              # 59 pairs: the starting value
    put_samples(state, 1, 0.181, 21)
    eng.limits.clear()
    assert eng.limit_days(KIND) == 13                              # halfway from 5 to 21 days
    eng.run(qs)
    clock.now += 14 * DAY_S
    eng.run(qs)
    assert len(source.asked) == 2
    k = accuracy.report(state, eng.config, "fake", clock.now)["kinds"][KIND]
    assert k["limit_days"] == 13 and k["limit_measured"]


def test_the_alarm(lab):
    eng, _, clock, state = lab()

    def alarm():
        return accuracy.report(state, eng.config, "fake", clock.now)["kinds"][KIND]["alarm"]
    put_samples(state, 59, 0.5, 5)
    assert alarm() is None
    put_samples(state, 1, 0.6, 5)
    assert alarm() is True
    put_samples(state, 400, 0.01, 5)
    assert alarm() is False
    clock.now += 14 * DAY_S                                        # the window has moved on
    assert alarm() is None


def test_the_report_says_why_a_number_is_missing(lab):
    eng, _, clock, state = lab()
    out = accuracy.report(state, eng.config, "fake", clock.now)
    k = out["kinds"][KIND]
    for field in ("within_10pct", "within_10pct_interval", "in_range", "points_per_1000", "alarm"):
        assert k[field] is None
    assert {"within_10pct", "in_range", "points_per_1000"} <= set(k["why_null"])
    assert out["circle"] is None and out["circle_why"]


def test_a_full_circle():
    cfg = config(sample_per_day=10)
    out = accuracy.circle(make_questions(701), cfg, "fake")
    assert out["pages"] == 701 and out["days"] == 11               # 80 a day, 10 for the sample
    cfg["accuracy"]["sample_per_day"] = 80
    assert accuracy.circle(make_questions(701), cfg, "fake")["days"] is None


# --------------------------------------------------------------- the command --- #

@pytest.fixture
def command(tmp_path, monkeypatch):
    """run.main on the fake source with 25 questions for 5 places."""
    (tmp_path / "config.json").write_text(json.dumps(config()), encoding="utf-8")
    monkeypatch.setattr(run, "load_places", lambda: [{"id": f"p{i}"} for i in range(5)])
    clock = Clock()

    def call(*args):
        return run.main(["--source", "fake", "--config", str(tmp_path / "config.json"),
                         "--state", str(tmp_path / "s" / "refresh.sqlite"), *args],
                        clock=clock, sleep=clock.sleep, rng=random.Random(1))
    call.clock, call.folder = clock, tmp_path
    return call


def test_the_plan_counts_and_asks_nothing(command, capsys, monkeypatch):
    monkeypatch.setattr(FakeSource, "ask", lambda *a: pytest.fail("the plan asked something"))
    command("--plan")
    text = capsys.readouterr().out
    assert [line.split() for line in text.splitlines() if line.startswith((KIND, "all"))] == \
        [[KIND, "25", "25", "25", "0.1", "1"], ["all", "25", "25", "25", "0.1", "1"]]
    assert "80 pages a day (100 less 20%), 0 used today, 9 s a page" in text
    assert "nothing was asked" in text


def test_a_run_writes_accuracy_json(command, capsys):
    path = command.folder / "s" / "accuracy.json"
    path.parent.mkdir()
    path.write_text(json.dumps({"version": 1, "sources": {"other": {"n": 1}}}), encoding="utf-8")
    command("--max-pages", "4")
    assert "session: 4 pages, 4 prices" in capsys.readouterr().out
    made = json.loads(path.read_text(encoding="utf-8"))["sources"]
    assert made["other"] == {"n": 1} and made["fake"]["pages_today"] == 4
    assert made["fake"]["circle"]["pages"] == 25


def test_a_gap_list_keeps_its_order_and_resumes(command, capsys):
    path = command.folder / "gap.json"
    listed = [q.as_dict() for q in make_questions(5)][::-1]
    listed.insert(2, listed[0])                                    # a double one
    listed.append({**listed[0], "id": "x", "source": "other"})     # for another machine
    path.write_text(json.dumps({"questions": listed}), encoding="utf-8")
    command("--gap", str(path), "--max-pages", "2")
    command("--gap", str(path))
    text = capsys.readouterr().out
    assert "session: 2 pages" in text and "session: 3 pages" in text
    state = State(command.folder / "s" / "refresh.sqlite")
    asked = [r["place"] for r in state.con.execute("select place from asked order by n")]
    state.close()
    assert asked == ["p004", "p003", "p002", "p001", "p000"]


def test_keep_going_waits_for_the_next_day_and_ends_at_a_block(command, capsys, monkeypatch):
    path = command.folder / "gap.json"
    path.write_text(json.dumps([q.as_dict() for q in make_questions(100)]), encoding="utf-8")
    calls = []

    def ask(self, q):
        calls.append(command.clock.now)
        command.clock.now += 5
        return Answer(BLOCKED, note="challenge") if len(calls) == 90 else prices(80)
    monkeypatch.setattr(FakeSource, "ask", ask)
    command("--gap", str(path), "--keep-going")
    # 80 the first day, then on the second day page 90 is a block: it ends there.
    assert len(calls) == 90 and "blocked at" in capsys.readouterr().out
    command("--gap", str(path), "--keep-going")
    assert len(calls) == 90 and "stopped until" in capsys.readouterr().out
    command.clock.now += DAY_S
    command("--gap", str(path), "--keep-going")
    assert len(calls) == 101 and "nothing left to ask" in capsys.readouterr().out
    per_day = {}
    for at in calls:
        per_day[int(at // DAY_S)] = per_day.get(int(at // DAY_S), 0) + 1
    assert max(per_day.values()) <= 80


@pytest.mark.parametrize("wrong", [
    {"id": "a", "kind": KIND, "source": "fake"},
    {"id": "a", "kind": KIND, "source": "fake", "place": "p", "pages": 0},
    {"id": "a", "kind": "beds.unknown", "source": "fake", "place": "p"},
    {"id": "a", "kind": KIND, "source": "fake", "place": "p", "params": {"date": "August"}},
])
def test_a_wrong_gap_list_is_refused_before_the_first_request(command, wrong):
    path = command.folder / "gap.json"
    path.write_text(json.dumps([wrong]), encoding="utf-8")
    with pytest.raises(SystemExit):
        command("--gap", str(path))
    assert not (command.folder / "s" / "accuracy.json").exists()


def test_question_from_ignores_what_it_does_not_know():
    q = question_from({"id": "a", "kind": KIND, "source": "fake", "place": "p", "pages": 2, "note": "x"})
    assert (q.id, q.pages, q.params) == ("a", 2, {})


def test_the_stop_switch_of_the_access_ladder(command, monkeypatch):
    path = command.folder / "config.json"
    cfg = json.loads(path.read_text(encoding="utf-8"))
    cfg["sources"]["fake"]["stop_env"] = "LADDER_STOP_FAKE"
    path.write_text(json.dumps(cfg), encoding="utf-8")
    monkeypatch.setenv("LADDER_STOP_FAKE", "1")
    with pytest.raises(SystemExit, match="LADDER_STOP_FAKE"):
        command()
    assert command("--plan") == 0


def test_the_state_never_lands_in_git(tmp_path):
    with pytest.raises(SystemExit):
        run.state_path(str(ROOT / "app_data" / "refresh.sqlite"))
    assert run.state_path(None, {"REFRESH_STATE": str(tmp_path / "r.sqlite")}) == (tmp_path / "r.sqlite").resolve()
    assert run.state_path(str(ROOT / "cache" / "stays" / "r.sqlite")).name == "r.sqlite"
