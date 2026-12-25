"""The one interface every price source of the rolling refresh sits behind.

The engine knows a source only by what is written here, so a licensed feed can
take a scraper's place without a change in the engine.

A source is an object with
  name                 the key in continent-app/config/refresh.json "sources"
  questions(place)     the Questions this place can bring (place: a dict, see
                       run.load_places)
  ask(question)        one Answer; loads at most question.pages pages, because
                       the budget reserves that many before the call
  close()              frees the browser or connection
and, when it can,
  store(question, answer)   writes a `prices` or `none` answer where the build
                            reads it; never called for anything else
  shown(question)           {"price", "low", "high"} the app shows for this
                            question now, None when it shows no price; without
                            it the daily sample compares with the last answer
  summary(rows)             {"price", "low", "high"} of one answer; without it
                            the median and the quartiles of the rows' "price"

Each module pipeline/refresh/sources/<name>.py has open_source(config), where
config is the whole refresh.json. Opening must not touch the network: --plan
opens a source too.
"""

import contextlib
import importlib
import json
import sys
from dataclasses import asdict, dataclass, field
from pathlib import Path

PRICES, NONE, ODD, BLOCKED, FAILED = "prices", "none", "odd", "blocked", "failed"
STATUSES = (PRICES, NONE, ODD, BLOCKED, FAILED)
STAYS = Path(__file__).resolve().parents[2] / "stays"


@contextlib.contextmanager
def stays_modules():
    """Imports inside it find pipeline/stays, with its own `common`: the repo has four
    modules of that name, and the first one loaded would answer for all of them."""
    before = sys.modules.pop("common", None)
    sys.path.insert(0, str(STAYS))
    try:
        yield
    finally:
        sys.modules.pop("common", None)
        if before is not None:
            sys.modules["common"] = before


@dataclass(frozen=True)
class Question:
    """One page load that can bring prices. The id is stable and says everything
    the answer depends on: "booking|gem:trevi|2027-08-17|class3"."""
    id: str
    kind: str
    source: str
    place: str
    # params["date"], "2027-08-17" or "2027-08", is the asked night or month: the
    # engine reads it for how near the question is and to drop it once passed.
    params: dict = field(default_factory=dict, hash=False)
    pages: int = 1
    # Properties or fares already held for what this question answers. None: the
    # number of rows of its own last answer.
    held: int | None = None

    def as_dict(self):
        return asdict(self)


@dataclass
class Answer:
    """What a page said.

    prices   rows that meet the source's contract
    none     the page itself says there is nothing
    odd      anything else without rows: never stored as a price or as none
    blocked  403, 429, a challenge page, a search the site dropped
    failed   network or browser
    """
    status: str
    rows: list = field(default_factory=list)
    seconds: float | None = None
    note: str = ""


def question_from(raw):
    """A Question from a dict of a --gap file; a wrong one is refused with its
    text, because a run must not start on half a list."""
    known = ("id", "kind", "source", "place", "params", "pages", "held")
    if not isinstance(raw, dict) or not all(isinstance(raw.get(k), str) and raw[k]
                                            for k in ("id", "kind", "source", "place")):
        raise ValueError(f"a question needs id, kind, source and place: {json.dumps(raw)[:200]}")
    q = Question(**{k: raw[k] for k in known if raw.get(k) is not None})
    if isinstance(q.pages, bool) or not isinstance(q.pages, int) or q.pages < 1:
        raise ValueError(f"pages must be a whole number from 1: {q.id}")
    return q


def open_source(name, config):
    """The source by its name in refresh.json."""
    if name not in config["sources"]:
        raise SystemExit(f"unknown source {name!r}; refresh.json has {', '.join(sorted(config['sources']))}")
    path = f"{__name__}.{name}"
    try:
        module = importlib.import_module(path)
    except ModuleNotFoundError as e:
        if e.name != path:
            raise                     # the source is there, one of its own imports is not
        raise SystemExit(f"pipeline/refresh/sources/{name}.py does not exist yet") from e
    return module.open_source(config)
