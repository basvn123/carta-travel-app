"""The sights Ask knows by name, for scripts/build_ask_names.py (ROADMAP E1).

"Visit the Alhambra" is a question about Granada. The names come from data/reference/ask_known_names.json
(Wikidata, scripts/fetch_ask_known.py); this keeps those a traveller can mean only one way:

  * no name of a covered place, region or lake, and no town of some size
  * no ordinary word ("Dom"); a name of ordinary words only when the sight is very famous and called so in
    three languages or more ("Big Ben", not "Grote Markt")
  * what is left without the place or the kind counts too: "Acropolis" (of Athens), "Neuschwanstein" (Castle)
  * of two sights with one name the far better known one, else neither ("Old Town Hall")
"""

import json
import re
from collections import Counter
from pathlib import Path

KNOWN = Path("data/reference/ask_known_names.json")

# Wikipedia has the sight in this many languages: then a name of ordinary words counts.
FAMOUS = 45
# One of two with the same name wins when it has this many times the languages.
AHEAD = 1.7
TOWN_POP = 5000
SHORT = 6
# A single word only one language uses must be this long ("Eiffeltoren", not "Lycee").
LONG = 9
# Known the world over: then one language is enough, and the word may be an ordinary one too ("Colosseum").
WORLD = 90
WELL_KNOWN = 60
# Every town has one.
GENERIC = set("""rathaus stadhuis ayuntamiento municipio mairie beurs bourse borse borsa borsen mall science halles liceo lycee masia forum agora globe casino theater teatro arena museum zoo
aquarium oper opera parliament parlament parlement parlamento planetarium observatory observatorium universitat university universiteit hauptbahnhof bahnhof station stazione estacion
markthalle mercado mercato marche kathedrale kathedraal cattedrale catedral cathedrale synagoge sinagoga synagogue moschee mezquita mosquee moschea basilika basiliek zitadelle citadel
citadelle ciudadela cittadella orangerie orangery planetario acquario acuario velodrome hippodrome ippodromo nationalmuseum nationaltheater staatsoper volkstheater kunsthalle kunsthaus
ateneum athenaeum charite blucher leman stol canne brocken""".split())
LONGEST = 5
ARTICLE = re.compile(r"^(?:the|de|het|der|die|das|la|le|les|el|los|las|il|lo|gli|i|l) ")
OF = r"(?:of|de|del|della|di|du|des|van|von|d|in|zu|do|da)"
KIND = (r"(?:castle|palace|cathedral|museum|abbey|tower|bridge|stadium|monument|national park|theatre|basilica|church|monastery|temple|fountain|square|garden|gardens|"
        r"schloss|burg|dom|kloster|kirche|turm|brucke|platz|kasteel|paleis|slot|toren|brug|kerk|plein|chateau|palais|cathedrale|musee|abbaye|tour|pont|stade|basilique|eglise|"
        r"castillo|palacio|catedral|museo|abadia|torre|puente|estadio|basilica|iglesia|castello|palazzo|duomo|cattedrale|abbazia|ponte|stadio|chiesa|mount|mont|monte|berg)")
KIND_FIRST = re.compile(rf"^{KIND} (?:{OF} )?(?:{ARTICLE.pattern[1:]})?")
KIND_LAST = re.compile(rf" {KIND}$")


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def forms(n, city):
    """The name, and what is left of it without the covered place and without the kind of thing it is."""
    out = [n]
    for c in city:
        out.append(re.sub(rf" (?:{OF} )?(?:the )?{re.escape(c)}$", "", n))
    for x in list(out):
        out += [KIND_FIRST.sub("", x), KIND_LAST.sub("", x)]
    return [ARTICLE.sub("", x) for x in dict.fromkeys(out)]


def sight_rows(known, *, key, taken, words, city, town_pop):
    """{place id: {names}} of the sights, by the covered place nearest to each; "~" before a name of ordinary words only."""
    claims = {}
    # "Van Gogh" (Museum) and "Shakespeare" ('s Globe) are people first, by the end of their name.
    people = {" ".join(ws[i:]) for n in known["others"] for ws in [key(n).split()] for i in range(len(ws))}
    for s in known["sights"]:
        # One without a covered place takes part all the same: its name is not free for another.
        at = s["id"] if s["id"] in city else None
        famous = s["links"] >= FAMOUS
        # A form with how many languages lead to it, and whether one of them says exactly that.
        found, exact = Counter(), set()
        for name, langs in s["names"].items():
            whole = key(re.sub(r"\s*\(.*?\)\s*$", "", name))
            for n in set(forms(whole, city.get(at, []))):
                found[n] += langs
                if n == ARTICLE.sub("", whole):
                    exact.add(n)
        own = set()
        for n, langs in found.items():
            if len(n) < 4 or len(n.split()) > LONGEST or not re.fullmatch(r"[a-z0-9' ]+", n) or n in taken or n in GENERIC or (n in people and not (famous and n in exact) and s["links"] < WORLD) or town_pop(n, at) >= (4 * TOWN_POP if s["links"] >= WORLD else TOWN_POP):
                continue
            one = " " not in n
            if one and ((n in words and s["links"] < WORLD) or (langs < 2 and len(n) < LONG and s["links"] < WELL_KNOWN)):
                continue
            # "Castle" and "Athens" taken off must leave a name, not an adjective.
            if n not in exact and (langs < (2 if s["links"] >= WORLD else 3) or (one and (not famous or len(n) < SHORT))):
                continue
            if all(w in words or len(w) < 4 for w in n.split()):
                if not famous or (n not in exact and s["links"] < WORLD) or (langs < 3 and not one):
                    continue
                n = f"~{n}"
            own.add(n)
        # "Alhambra de Granada" is found by "Alhambra" or by Granada.
        # One word alone is too little in lower case ("eiffel tower"), so there the longer name stays.
        shorter = {n.strip("~") for n in own if " " in n}
        for n in own:
            if not any(x != n.strip("~") and f" {x} " in f" {n.strip('~')} " for x in shorter | set(city.get(at, []))):
                had = claims.setdefault(n, {})
                had[at] = max(had.get(at, 0), s["links"])
    out = {}
    for n, who in claims.items():
        top = sorted(who.items(), key=lambda x: (-x[1], x[0] or ""))
        if len(top) > 1 and top[0][1] < AHEAD * top[1][1]:
            continue
        if top[0][0]:
            out.setdefault(top[0][0], set()).add(n)
    return out


def known_words(known, fold):
    """Every word of four letters or more in a famous name: none of them is a misspelt town."""
    names = known["others"] + [n for s in known["sights"] for n in s["names"]]
    return {fold(w) for n in names for w in re.findall(r"[^\W\d_]{4,}", n)}
