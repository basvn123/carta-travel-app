"""LiteAPI (now Nuitee Connect) as a source of the rolling refresh: hotel prices by a
key, in place of a page that is read. On hold: there is no key yet, and whether
prices may be kept is not answered (refresh.json, `hold` and `may_store`).

One question is one place and one night, asked once and sorted into our stay types
afterwards, because the free use is counted in searches. A dorm bed is a question
of its own: it is priced for one adult.

The rates answer does not say what kind of property a hotel is. So a question can
take three requests: the names of the property types (once a run), the hotels round
the place with their type, stars and coordinates (once a place), and the rates.
Question.pages says three, the most it can be, because the budget reserves that.

What we are not sure of is left out, never guessed: a type name we do not know, half
stars, a room name that says neither dorm nor private, a tax without its amount.

The key comes from LITEAPI_KEY and goes into one header. It is not logged, not kept
and taken out of every text that leaves this file.
"""

import http.client
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
from pipeline.refresh.sources import (BLOCKED, FAILED, NONE, ODD, PRICES, Answer, Question,  # noqa: E402
                                      stays_modules)

with stays_modules():
    from booking.page import BED_WORDS
    from common import haversine_km
    from scrape_booking import probe_dates
    from take_gap import FAR_KM, NEAR_KM, too_far

BASE = "https://api.liteapi.travel/v3.0"
KEY_ENV = "LITEAPI_KEY"
USER_AGENT = "hotel-rates-client/1.0"
TIMEOUT_S = 30          # the most the API allows for a search
SOCKET_S = 60           # it may need a moment on top of its own limit
GUEST = "DE"            # some rates differ by nationality; a guest from the EU's largest country
RATES_LIMIT = 200       # hotels per search, the API's own default
HOTELS_LIMIT = 1000     # its maximum here is not written down; the rates allow 5000. Not verified.
TIERS = ("dorm", "private", "hotel2", "hotel3", "hotel4", "hotel5", "home")

# The one place where a type name becomes ours. The ids are not documented, so the
# names are read at the first request. None: known, and in no tier of ours. A name
# that is not here is printed and its properties are left out.
TYPE_GROUPS = {
    "hotel": "hotel", "hotels": "hotel", "motel": "hotel", "motels": "hotel", "resort": "hotel",
    "resorts": "hotel", "inn": "hotel", "inns": "hotel",
    "hostel": "hostel", "hostels": "hostel", "youth hostel": "hostel",
    "apartment": "home", "apartments": "home", "holiday home": "home", "holiday homes": "home",
    "vacation home": "home", "vacation homes": "home", "vacation rental": "home", "villa": "home",
    "villas": "home", "chalet": "home", "chalets": "home", "cottage": "home", "cottages": "home",
    # A flat in a hotel building, or a room in someone's house: neither a whole home nor a star hotel.
    "aparthotel": None, "aparthotels": None, "guest house": None, "guest houses": None, "guesthouse": None,
    "guesthouses": None, "bed and breakfast": None, "bed and breakfasts": None, "homestay": None,
    "homestays": None, "campsite": None, "campsites": None,
}
# A hostel room that is sold whole. Asked after BED_WORDS: "Bed in Dorm, private bathroom" is a bed.
WHOLE_ROOM = re.compile(r"\bprivate\b(?!\s+(?:bath|shower|toilet))|\b(?:double|twin|triple|quadruple|family)\b.*\broom\b", re.I)


class KeyRefused(SystemExit):
    """The key is wrong or withdrawn: asking on is of no use, so the run ends."""


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """urllib would send the key along to wherever a redirect points."""

    def redirect_request(self, *_args, **_kwargs):
        return None


def fetch(request):
    """(status, body) of one request. The only line in this file that uses the network."""
    try:
        with urllib.request.build_opener(_NoRedirect).open(request, timeout=SOCKET_S) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        with e:
            return e.code, e.read()


def the_key():
    key = os.environ.get(KEY_ENV, "").strip()
    if not key:
        raise SystemExit(f"{KEY_ENV} is not set: put the key in the shell, never in a file")
    # http.client puts a header it refuses into its error text, so look first.
    if not re.fullmatch(r"[\x21-\x7e]+", key):
        raise SystemExit(f"{KEY_ENV} holds a character a key cannot have")
    return key


def question(place_id, day, what, at, radius_km=NEAR_KM):
    """what: all (2 adults, every type but the dorm) or dorm (1 adult). at: (lat, lon)."""
    return Question(f"liteapi|{place_id}|{day}|{what}", f"beds.liteapi.{what}", "liteapi", place_id,
                    {"date": day, "what": what, "lat": round(at[0], 5), "lon": round(at[1], 5),
                     "radius_km": radius_km}, pages=3)


def radius_for(place_class):
    """How far to search. The hotels are dropped by Booking's rule afterwards; a wide
    search in a city would only fill the 200 hotels with its suburbs."""
    return NEAR_KM if place_class in ("metro", "city") else FAR_KM


# ------------------------------------------------- reading one answer --- #

def _number(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and x >= 0


def group_of(type_name):
    """(known, group) of a property type by its name."""
    name = " ".join(re.sub(r"[^a-z]+", " ", str(type_name).lower().replace("&", " and ")).split())
    return name in TYPE_GROUPS, TYPE_GROUPS.get(name)


def total_eur(rate):
    """What the guest pays for this rate, with the taxes that come on top; None when
    it is not in euro or a tax does not say what it costs or whether it is in."""
    retail = rate.get("retailRate") or {}
    price = next((t.get("amount") for t in retail.get("total") or [] if t.get("currency") == "EUR"), None)
    if not _number(price) or not price:
        return None
    for tax in retail.get("taxesAndFees") or []:
        if tax.get("included") is True:
            continue
        if tax.get("included") is not False or tax.get("currency") != "EUR" or not _number(tax.get("amount")):
            return None
        price += tax["amount"]
    return round(price, 2)


def tier_of(group, stars, room, adults):
    """Our stay type for one rate, None when it is in none or we are not sure."""
    if adults == 1:
        return "dorm" if group == "hostel" and BED_WORDS.search(room) else None
    if group == "hostel":
        return "private" if WHOLE_ROOM.search(room) and not BED_WORDS.search(room) else None
    if group == "hotel":
        return f"hotel{int(stars)}" if stars in (2, 3, 4, 5) else None
    return "home" if group == "home" else None


def rows_of(data, hotels, adults):
    """([{price, tier, hotel, km}], Counter of why hotels were left out): per property
    and type the cheapest rate."""
    left, best = Counter(), {}
    known = {str(h["hotelId"]): hotels.get(str(h["hotelId"])) for h in data}
    far = {key for _, key in too_far([("here", k, f"{f['km']:.3f} km from map centre")
                                      for k, f in known.items() if f and f["km"] is not None])}
    for hotel in data:
        key = str(hotel["hotelId"])
        facts = known[key]
        if not facts or not facts["known"]:
            left["type not known"] += 1
            continue
        if facts["km"] is None or key in far:
            left["too far, or no coordinates"] += 1
            continue
        found = {}
        priced = False
        for room in hotel["roomTypes"]:
            for rate in room.get("rates") or []:
                price = total_eur(rate)
                if price is None or rate.get("adultCount") not in (None, adults):
                    continue
                priced = True
                tier = tier_of(facts["group"], facts["stars"],
                               f"{room.get('name') or ''} | {rate.get('name') or ''}", adults)
                if tier and price < found.get(tier, float("inf")):
                    found[tier] = price
        if not found:
            left["in no stay type of ours" if priced else "no clear euro price"] += 1
        for tier, price in found.items():
            if price < best.get((key, tier), float("inf")):
                best[key, tier] = price
    return [{"price": p, "tier": t, "hotel": k, "km": round(known[k]["km"], 1)} for (k, t), p in best.items()], left


# ------------------------------------------------------------ the source --- #

class LiteApi:
    name = "liteapi"

    def __init__(self, config, fetch=fetch):
        self.may_store = config["sources"]["liteapi"]["may_store"]
        self.fetch = fetch
        self.types = None       # {type id: (known, group)}
        self.places = {}        # {(lat, lon, km): {hotel id: facts}}, in memory only
        self.seen = {}          # the last rates answer: sandbox, hotels, left_out

    def questions(self, place):
        """The nights Booking is asked for, and one night for a dorm bed."""
        days = [d.isoformat() for _, d in probe_dates(date.today().replace(day=1))]
        at, km = (place["lat"], place["lon"]), radius_for(place.get("cls") or place.get("class"))
        return ([question(place["id"], d, "all", at, km) for d in days]
                + [question(place["id"], days[0], "dorm", at, km)])

    # ---- one request

    def _send(self, path, query=None, body=None):
        """(the list the answer holds, the whole answer, None), or (None, None, the
        Answer that says what went wrong)."""
        key = the_key()
        url = f"{BASE}{path}" + (f"?{urllib.parse.urlencode(query)}" if query else "")
        headers = {"X-API-Key": key, "Accept": "application/json", "User-Agent": USER_AGENT}
        if body is not None:
            headers["Content-Type"] = "application/json"
        request = urllib.request.Request(url, headers=headers, method="GET" if body is None else "POST",
                                         data=None if body is None else json.dumps(body).encode())
        try:
            status, raw = self.fetch(request)
        except (OSError, http.client.HTTPException) as e:
            return None, None, Answer(FAILED, note=f"network at {path}: {type(e).__name__}")
        if status == 401:
            raise KeyRefused("LiteAPI: the key is refused (401)")
        try:
            said = json.loads(raw)
        except ValueError:
            said = None
        error = said.get("error") if isinstance(said, dict) else None
        note = f"status {status} at {path}"
        if error:
            text = f"{error.get('code')} {error.get('message')}" if isinstance(error, dict) else str(error)
            note += f": {text}".replace(key, "<key>")[:200]
        if status in (403, 429):
            return None, None, Answer(BLOCKED, note=note)
        rows = said.get("data") if isinstance(said, dict) else said
        if status != 200 or not isinstance(rows, list) or (isinstance(said, dict) and "error" in said):
            return None, None, Answer(ODD, note=note + ("" if error else ", not the shape we know"))
        return rows, said, None

    def _type_names(self):
        rows, _, wrong = self._send("/data/hotelTypes")
        if wrong or not rows:
            return wrong or Answer(ODD, note="the list of property types is empty")
        self.types = {str(t["id"]): group_of(t.get("name")) for t in rows}
        strange = sorted({str(t.get("name")) for t in rows if not group_of(t.get("name"))[0]})
        if strange:
            print(f"LiteAPI: {len(strange)} property types we do not know, left out until they are in "
                  f"TYPE_GROUPS: {', '.join(strange)}", flush=True)
        return None

    def _hotels_round(self, q):
        lat, lon, km = q.params["lat"], q.params["lon"], q.params["radius_km"]
        rows, _, wrong = self._send("/data/hotels", {"latitude": lat, "longitude": lon,
                                                     "radius": int(km * 1000), "limit": HOTELS_LIMIT})
        if wrong:
            return wrong
        facts = {}
        for h in rows:
            known, group = self.types.get(str(h.get("hotelTypeId")), (False, None))
            there = _coordinate(h.get("latitude")) and _coordinate(h.get("longitude"))
            facts[str(h["id"])] = {"known": known, "group": group, "stars": h.get("stars"),
                                   "km": haversine_km(lat, lon, h["latitude"], h["longitude"]) if there else None}
        self.places[lat, lon, km] = facts
        return None

    # ---- one question

    def ask(self, q):
        try:
            return self._ask(q)
        except (AttributeError, KeyError, TypeError) as e:
            # A field that is not what the documentation says: never a price, never none.
            return Answer(ODD, note=f"an answer in another shape ({type(e).__name__})")

    def _ask(self, q):
        self.seen = {}
        place = (q.params["lat"], q.params["lon"], q.params["radius_km"])
        wrong = (self._type_names() if self.types is None else None) \
            or (self._hotels_round(q) if place not in self.places else None)
        if wrong:
            return wrong
        adults, day = (1 if q.params["what"] == "dorm" else 2), q.params["date"]
        body = {"latitude": place[0], "longitude": place[1], "radius": int(place[2] * 1000),
                "checkin": day, "checkout": (date.fromisoformat(day) + timedelta(days=1)).isoformat(),
                "currency": "EUR", "guestNationality": GUEST, "occupancies": [{"adults": adults, "children": []}],
                "timeout": TIMEOUT_S, "limit": RATES_LIMIT}
        if q.params["what"] == "dorm":
            hostels = [int(i) if i.isdigit() else i for i, (_, group) in self.types.items() if group == "hostel"]
            if not hostels:
                return Answer(ODD, note="no property type is called a hostel")
            # Else the 200 hotels of the answer hold hardly a hostel.
            body["hotelTypeIds"] = hostels
        data, said, wrong = self._send("/hotels/rates", body=body)
        if wrong:
            return wrong
        if not isinstance(said, dict):
            return Answer(ODD, note="a bare list, not the shape we know")
        self.seen = {"sandbox": said.get("sandbox"), "hotels": len(data), "left_out": Counter()}
        if not data:
            return Answer(NONE, note="no hotels in the answer")
        rows, self.seen["left_out"] = rows_of(data, self.places[place], adults)
        note = (f"{len(rows)} prices from {len(data)} hotels, sandbox {said.get('sandbox')}; left out: "
                + (", ".join(f"{n} {why}" for why, n in self.seen["left_out"].most_common()) or "none"))
        return Answer(PRICES if rows else ODD, rows, note=note)

    # ---- keeping

    def store(self, q, _answer):
        """Refuses. The engine then records a failed page without its prices, so
        nothing of the answer stays on disk."""
        if not self.may_store:
            raise RuntimeError("liteapi prices may not be kept: may_store is false in refresh.json")
        raise RuntimeError("keeping liteapi prices is not built: the written permission says in which form")

    def close(self):
        """Forgets everything it was told."""
        self.types, self.places, self.seen = None, {}, {}


def _coordinate(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def open_source(config):
    return LiteApi(config)
