"""A source without a network, for the tests of the rolling refresh.

It answers from a script: `answers` maps a question id, or the number of the
page (1 for the first), to an Answer, an Exception to raise, or a function of
the question. Anything not in the script gets `default`.
"""

from . import PRICES, Answer, Question


def prices(*values, seconds=5.0):
    return Answer(PRICES, [{"price": v} for v in values], seconds)


class FakeSource:
    def __init__(self, name="fake", questions=(), answers=None, default=None, on_ask=None):
        self.name = name
        self.listed = list(questions)
        self.answers = answers or {}
        self.default = default or prices(80, 100, 120)
        self.on_ask = on_ask          # called with each question, e.g. to move a test's clock
        self.asked = []
        self.stored = []
        self.closed = False

    def questions(self, place):
        return [q for q in self.listed if q.place == place["id"]]

    def ask(self, question):
        self.asked.append(question.id)
        if self.on_ask:
            self.on_ask(question)
        answer = self.answers.get(question.id, self.answers.get(len(self.asked), self.default))
        if callable(answer):
            answer = answer(question)
        if isinstance(answer, BaseException):
            raise answer
        return answer

    def store(self, question, answer):
        self.stored.append((question.id, answer.status))

    def close(self):
        self.closed = True


def make_questions(n, kind="beds.fake", source="fake", day="2027-08-17"):
    """n questions for n places: "fake|p000|2027-08-17"."""
    return [Question(f"{source}|p{i:03d}|{day}", kind, source, f"p{i:03d}", {"date": day})
            for i in range(n)]


def open_source(config):
    """For run.py: five questions for each place, as `fake` in a test's config."""
    class Listed(FakeSource):
        def questions(self, place):
            return [Question(f"fake|{place['id']}|2030-0{m}-15", "beds.fake", "fake",
                             place["id"], {"date": f"2030-0{m}-15"}) for m in range(1, 6)]
    return Listed()
