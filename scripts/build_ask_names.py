"""The names Ask reads beside the catalogue's own (ROADMAP E1): one compact file for the chat.

A traveller types "Digione", "Wilno", "Teneryfa" or "Schottland" and means Dijon,
Vilnius, Tenerife and Scotland. The catalogue, the search index and the parser's
own lists do not know those names; GeoNames does (CC BY 4.0, credited in
continent-app/src/data/attribution.js). This keeps only what the app lacks:

  places   other names of catalogue places, in de en es fr it nl pl pt sv, and the
           telling part of a long name ("Rothenburg", "Cies", "Bohinj") when it
           belongs to one place or to one that is far bigger
  areas    the same for the guided search's areas (Alps, Sardinia, Tuscany)
  lakes    names of Europe's best lakes, each with the covered place nearest to it
  regions  every first-level region that holds catalogue places: its names and
           those places, so a question about Umbria is answered from Umbria
  lands    travel regions no office has a name for (the Vosges, the Costa del Sol) and
           famous long trails: where they lie, from LANDS and TRAILS below, and their
           names, from GeoNames; the places in them are taken in the app, by distance
  towns    names of towns of 25,000 people or more the catalogue lacks: a word
           typed in lower case is only worth a look in the gazetteer when it is here
  elsewhere  names the search index gives a place for a village in it, and that a far bigger town
           elsewhere has ("Hoorn" is no Terschelling): names.js takes them away
  words    ordinary words of the app's six languages that are also the name of a
           town ("auch", "essen", "mira"), read from the app's own texts
  no slips ordinary words, from the app's and the catalogue's texts, and the words of famous
           sights, people, characters and events (data/reference/ask_known_names.json), that lie a letter or two from the name of a place
           ("campagne", "waves", "Chambord", "Dante"): never a misspelt name

A catalogue place is matched to a GeoNames town by name and position. A lake, an
island or a mountain area has no position in the names file: there the record
named exactly so in the most languages is taken.

Usage (a new catalogue or new GeoNames files; the cache is only read):
    python scripts/build_ask_names.py --root "<checkout with cache/ and public/>"

Output: continent-app/src/data/ask-names.js, read by src/lib/ask/names.js, and ask-sights.js beside it
(scripts/ask_sights.py), read by src/lib/ask/sights.js.
"""

import argparse
import gzip
import io
import json
import math
import pickle
import re
import sys
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(HERE), str(HERE / "scripts")]
from ask_sights import KNOWN, known_words, load as load_json, sight_rows  # noqa: E402
from pipeline.place_alias import resolve  # noqa: E402
from pipeline.gazetteer_layer import fold as fold_name, read_admin1, read_countries, read_towns  # noqa: E402

# What a feature is, beside its name: "Lake Bohinj", "Tremiti Islands", "Krka National Park".
KIND_WORDS = set((
    "lake lakes lago lac loch lough island islands isle isles islet archipelago national park np nature reserve valley gorge gorges canyon castle palace fortress "
    "monastery abbey church cave caves falls waterfall waterfalls peninsula mountains mountain mount massif glacier forest delta beach cape head coast cliffs rocks rock dunes "
    "dune bridge quarry springs river county the of ancient northern").split())
# "Rothenburg ob der Tauber": what follows says which one.
WHICH = re.compile(r" (?:ob|am|an|im|in|auf|bei|vor|upon|on|sur|sous|en|di|del|della|dei|de|do|da|sul|nad|pod|aan|op) .+$")

# "East" and "Capital Region" are no name to look for.
COMPASS = set("east west north south leste este oeste norte sud nord est ovest ouest ost suden norden oosten westen centre center centro central centrale capital hauptstadt region eastern western southern northern pomoravlje".split())

LANGS = ("de", "en", "es", "fr", "it", "nl", "pl", "pt", "sv")
SIGHTS_OUT = HERE / "continent-app" / "src" / "data" / "ask-sights.js"
OUT = HERE / "continent-app" / "src" / "data" / "ask-names.js"
NEAR_KM = 30
BIG = 25000
# A sight farther than OWN_KM from a small place, itself within METRO_KM of a city of METRO people, is that city's.
METRO, METRO_KM, OWN_KM = 1000000, 17, 3

# Travel regions and natural regions, which no administrative list has: English name as GeoNames writes it,
# countries (the main one first), latitude and longitude of the middle, kilometres round it, more names. A "!" before the name: GeoNames has a
# bigger one elsewhere (Norfolk Island, the Gold Coast), so only the names given here count.
LANDS = """
Vosges;FR;48.05;7.0;50
Ardennes;BE,FR,LU;50.1;5.5;65;ardennen
Ardèche;FR;44.6;4.4;45
Dordogne;FR;45.0;0.9;60;périgord,perigord
Cévennes;FR;44.25;3.7;45;cevennen,cevenas,cevenne
Jura Mountains;FR,CH;46.7;6.1;60;jura,jura français
Auvergne;FR;45.4;3.0;75
Burgundy;FR;47.1;4.5;85;bourgogne,bourgondië,burgund,borgoña,borgogna,burgundia,borgonha
Champagne;FR;48.9;4.1;60;champagnestreek
Languedoc;FR;43.4;3.2;75
Camargue;FR;43.5;4.6;30
Eifel;DE;50.3;6.7;45
Harz;DE;51.75;10.7;40;harzgebirge,harz mountains
Moselle Valley;DE,LU;50.1;7.0;45;mosel,moezel,moselle,moseltal,mosella,mosela,moezelstreek
Sauerland;DE;51.2;8.3;45
Swabian Jura;DE;48.4;9.4;50;schwäbische alb,zwabische alb,jura souabe,jura de suabia,alb svevo
Lüneburg Heath;DE;53.1;9.9;40;lüneburger heide
Spreewald;DE;51.9;14.0;30
Franconia;DE;49.7;11.0;80;franken,franconie,franconië
Bavarian Forest;DE;49.0;13.1;40;bayerischer wald,beierse woud
Upper Middle Rhine Valley;DE;50.15;7.7;35;rhine valley,rheintal,rijndal,vallée du rhin,valle del rin,valle del reno,mittelrhein
Mecklenburg Lake Plateau;DE;53.4;12.7;45;mecklenburgische seenplatte,mecklenburg lake district
Allgäu;DE;47.6;10.3;40
South Tyrol;IT;46.6;11.4;55;südtirol,zuid tirol,tyrol du sud,tirol del sur,alto adige,haut adige,sudtirolo
Engadin;CH;46.6;10.0;40;engadine,engadina
Bernese Oberland;CH;46.6;7.9;35;berner oberland,berner alpen
Lake Geneva;CH,FR;46.4;6.6;35;lac léman,genfersee,genfer see,meer van genève,lago lemano,lago di ginevra,lago de ginebra
Lake Constance;DE,AT,CH;47.6;9.3;35;bodensee,bodenmeer,lac de constance,lago de constanza,lago di costanza
Wachau;AT;48.37;15.4;25
Zillertal;AT;47.2;11.9;25
Veluwe;NL;52.2;5.8;30
West Frisian Islands;NL;53.25;5.2;55;wadden islands,waddeneilanden,wadden,westfriesische inseln,îles de la frise,islas frisias,isole frisone
Achterhoek;NL;52.0;6.4;28
Alentejo;PT;38.3;-7.9;95
Minho;PT;41.8;-8.4;45;miño
Serra da Estrela;PT;40.35;-7.6;35
!Sierra Nevada;ES;37.0;-3.3;40
Costa del Sol;ES;36.6;-4.6;55
Costa Blanca;ES;38.5;-0.2;60
!Costa Dorada;ES;41.1;1.2;40;costa daurada
Costa de la Luz;ES;36.6;-6.2;65
Rías Baixas;ES;42.3;-8.8;35;rias bajas
La Mancha;ES;39.2;-3.2;90;castilla la mancha
Chianti;IT;43.5;11.3;25
Val d'Orcia;IT;43.05;11.65;22
Maremma;IT;42.6;11.2;40
Salento;IT;40.2;18.2;42
Gargano;IT;41.8;16.0;35
Cilento;IT;40.2;15.2;38
Aeolian Islands;IT;38.55;14.95;35
Transylvania;RO;46.3;24.7;130;transsilvanië,transsylvanien,siebenbürgen
Bukovina;RO;47.6;25.8;50;bucovina,bukowina,boekovina,bucovine
Danube Delta;RO;45.1;29.3;50;donaudelta,delta du danube,delta del danubio,delta dunarii
Masuria;PL;53.9;21.6;50;mazury,masuren,mazurië,mazurie,masurian lakes,lacs de mazurie,laghi masuri,lagos de masuria
Tatra Mountains;PL,SK;49.2;20.0;38;tatra,tatry,tatras,tatras mountains,high tatras,hohe tatra,hoge tatra,hautes tatras,altos tatras,alti tatra
Silesia;PL;50.6;17.0;130
Moravia;CZ;49.1;16.9;90
Bohemian Forest;CZ,DE;48.95;13.7;40;böhmerwald,šumava
Julian Alps;SI;46.35;13.8;30
Kvarner Gulf;HR;45.0;14.5;42;kvarner
Jutland;DK;56.2;9.2;130;jylland,jütland,jutlandia,jutlande
Funen;DK;55.3;10.4;40;fyn
Norwegian Fjords;NO;60.9;6.6;150;fjords,fjorden,fjorde,fjord,fiordos,fiordi,fiordy,fiordes,fjordland,noorse fjorden,norwegische fjorde,fjords norvégiens,fiordos noruegos,fiordi norvegesi
Finnish Lakeland;FI;61.9;28.5;110;finnische seenplatte,finse merengebied
Stockholm archipelago;SE;59.4;18.8;45;stockholmer schären,stockholms skärgård
County Donegal;IE;54.9;-8.0;50;donegal
County Kerry;IE;52.0;-9.8;45;kerry,ring of kerry
The Burren;IE;53.0;-9.2;30;burren
Yorkshire Dales;GB;54.2;-2.1;35
Peak District;GB;53.3;-1.8;30
New Forest;GB;50.9;-1.6;20
!Norfolk;GB;52.7;1.0;45
Devon;GB;50.7;-3.8;50
Somerset;GB;51.1;-2.9;40
Kent;GB;51.2;0.8;45
Sussex;GB;50.9;-0.2;60
Suffolk;GB;52.2;1.1;40
Cumbria;GB;54.6;-2.9;50
Yorkshire;GB;54.0;-1.4;80
Dorset;GB;50.8;-2.3;35
Northumberland;GB;55.3;-1.9;45
Outer Hebrides;GB;57.9;-7.0;75;western isles,hebrides,hebriden,hébrides,hébridas,ebridi
Pembrokeshire;GB;51.8;-5.0;35
Dodecanese;GR;36.6;27.3;125;dodekanes,dodekanesos,dodecaneso,dodécanèse,dodecaneso
Sporades;GR;39.2;23.6;40;sporaden,espóradas,sporadi
Pelion;GR;39.35;23.15;25
Mani Peninsula;GR;36.6;22.4;30
Lake Scutari;ME,AL;42.2;19.3;35;lake skadar,skadar lake,skadarsee,skutarisee,skadarmeer,meer van skadar,lac de skadar,lago di scutari,lago de skadar,lago di skadar,lago escutari,skadarsko jezero,lake shkodra,shkodrasee
Bay of Kotor;ME;42.45;18.7;22;bucht von kotor,baai van kotor,bouches de kotor,bocche di cattaro,bahía de kotor,boka kotorska
Albanian Riviera;AL;40.05;19.8;42;albanische riviera,albanese rivièra,riviera albanaise,riviera albanese,riviera albanesa
Rhodope Mountains;BG;41.6;24.7;60;rhodopes,rhodopen,rodopen,ródope,rodopi
Curonian Spit;LT;55.35;21.05;30;kurische nehrung,koerse schoorwal,isthme de courlande,istmo de curlandia,penisola curlandese
"""
# Long trails a traveller asks for by name. Nothing in the trail files says which are known by it.
TRAILS = """
West Highland Way;GB;56.4;-4.8;60
Hadrian's Wall Path;GB;55.0;-2.4;50;hadrian's wall,hadrianswall,muur van hadrianus,mur d'hadrien,muro de adriano,vallo di adriano
South West Coast Path;GB;50.4;-4.2;110
Pennine Way;GB;54.5;-2.2;90
Cotswold Way;GB;51.8;-2.1;45
Pembrokeshire Coast Path;GB;51.8;-5.0;35
Kerry Way;IE;51.95;-9.8;35
Dingle Way;IE;52.15;-10.2;25
GR34;FR;48.3;-3.6;115;gr 34,sentier des douaniers,zöllnerpfad
GR20;FR;42.2;9.05;45;gr 20
GR70;FR;44.6;3.8;45;gr 70,chemin de stevenson,stevenson trail
GR10;FR;42.85;0.3;110;gr 10
GR11;ES;42.65;0.4;110;gr 11
Tour du Mont Blanc;FR,IT,CH;45.87;6.9;28;tmb,mont blanc circuit
Haute Route;CH,FR;46.0;7.3;40;walker's haute route
Via Alpina;CH;46.6;8.0;60
Rheinsteig;DE;50.3;7.6;45
Malerweg;DE;50.93;14.15;25;painters' way
Rennsteig;DE;50.7;10.7;45
Harzer Hexenstieg;DE;51.75;10.7;35;hexenstieg
Eifelsteig;DE;50.3;6.6;50
Moselsteig;DE;50.1;7.0;50
Heidschnuckenweg;DE;53.1;9.9;45
Rothaarsteig;DE;51.1;8.2;35
Westweg;DE;48.4;8.2;60
Goldsteig;DE;49.1;12.8;60
Berliner Höhenweg;AT;47.1;11.8;25
Adlerweg;AT;47.3;11.6;70
Alpe Adria Trail;AT,SI,IT;46.6;13.4;60
Danube Cycle Path;AT;48.35;14.9;90;donauradweg,donaufietspad,danube à vélo,ciclabile del danubio
Alta Via 1;IT;46.5;12.1;35;alta via,dolomiten höhenweg
Path of the Gods;IT;40.62;14.55;14;sentiero degli dei,götterweg,sentier des dieux,sendero de los dioses,pad van de goden
Sentiero Azzurro;IT;44.13;9.7;12
Selvaggio Blu;IT;40.05;9.65;25
Via Francigena;IT;43.3;11.4;90
Kungsleden;SE;67.9;18.6;90;king's trail,königspfad,koningspad
Besseggen;NO;61.5;8.7;40
Laugavegur;IS;63.9;-19.2;40;laugavegur trail
Rota Vicentina;PT;37.6;-8.7;40;fishermen's trail,fisherman's trail,fischerpfad,vissersroute,trilho dos pescadores
Caminito del Rey;ES;36.9;-4.8;30
Ruta del Cares;ES;43.25;-4.8;25
Juliana Trail;SI;46.4;13.95;35
Peaks of the Balkans;AL,ME,XK;42.5;20.0;40
Pieterpad;NL;52.5;6.5;95
Vennbahn;BE,DE,LU;50.5;6.1;45
"""
# Names travellers write that GeoNames has no record of under the place itself.
GAPS = {"TFS": ["teneryfa"], "PMI": ["majorka"], "gem:figueres": ["figueras"]}
AREA_GAPS = {"alps": ["alpy", "alperna"], "canaries": ["ilhas canarias"], "pyrenees": ["pireneje", "pireneus"]}


def key(s):
    """As the parser splits a question: guidedSearch.js words(), joined."""
    return " ".join(w for w in re.split(r"[\s,;/.!?()&\"]+", fold_name(s)) if w)


def km(a, b):
    p = math.pi / 180
    x = math.sin((b[0] - a[0]) * p / 2) ** 2 + math.cos(a[0] * p) * math.cos(b[0] * p) * math.sin((b[1] - a[1]) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(x))


def read_names(path, keep, by_name=None):
    """{gid: {lang: [names]}} for the ids `keep` holds; with by_name, the ids that carry one of those names."""
    langs = set(LANGS)
    out = defaultdict(lambda: defaultdict(list))
    ids = defaultdict(set)
    with zipfile.ZipFile(path) as z, z.open("alternateNamesV2.txt") as raw:
        for line in io.TextIOWrapper(raw, encoding="utf-8", errors="replace"):
            c = line.split("\t")
            if len(c) < 8 or c[2] not in langs or c[6] == "1" or c[7].strip() == "1":
                continue
            gid = int(c[1])
            if gid in keep:
                out[gid][c[2]].append(c[3].strip())
            if by_name is not None:
                k = key(c[3])
                if k in by_name:
                    ids[k].add(gid)
    return {g: dict(v) for g, v in out.items()}, ids


def app_words(app):
    """The ordinary words of the six languages, from the app's own texts and the question words the parser knows."""
    text = {}
    for lang in ("en", "nl", "de", "fr", "es", "it"):
        src = (app / "src" / "i18n" / f"{lang}.js").read_text(encoding="utf-8")
        text[lang] = re.findall(r'": "((?:[^"\\]|\\.)*)"', src)
    low, inner, lists = Counter(), Counter(), set()
    german = set()
    for lang, lines in text.items():
        for s in lines:
            s = re.sub(r"\{\w+\}", " ", s)
            for part in re.split(r"[.!?:]\s+", s):
                ws = re.findall(r"[^\W\d_]+", part)
                for i, w in enumerate(ws):
                    if w[0].islower():
                        low[fold_name(w)] += 1
                    elif lang == "de":
                        german.add(fold_name(w))
                    elif i > 0:
                        inner[fold_name(w)] += 1
    # A German noun has a capital, like a name; a name has one in the other languages too.
    words = {w for w, n in low.items() if n >= inner[w]} | {w for w in german if w not in inner}
    for f in ("lib/guidedSearch.js", "lib/ask/kinds.js", "lib/ask/scopeWords.js", "lib/ask/followup.js"):
        src = (app / "src" / f).read_text(encoding="utf-8")
        for s in re.findall(r"'((?:[^'\\\n]|\\.)*)'", src):
            lists |= set(re.findall(r"[a-z]{3,}", s))
    return {w for w in words | {x for x in lists if x not in inner} if len(w) >= 3}


def text_words(dests):
    """Words the English place texts write small, at least three times as often as with a capital, and every word they hold."""
    low, up = Counter(), Counter()

    def walk(v):
        if isinstance(v, str):
            for w in re.findall(r"[^\W\d_]{4,}", v):
                (low if w[0].islower() else up)[fold_name(w)] += 1
        elif isinstance(v, dict):
            for x in v.values():
                walk(x)
        elif isinstance(v, list):
            for x in v:
                walk(x)
    for d in dests:
        for f in ("blurb", "guide", "local_transport", "activities", "transfer", "nature"):
            walk(d.get(f))
    return {w for w, n in low.items() if n >= 2 and n >= 3 * up[w]}, set(low) | set(up)


# "La montaña" is an old name of Cantabria, and in a question the mountains. ("The Marches" stays a region.)
LANDSCAPE = set("la montana,las montanas,la montagna,la montagne,les montagnes,la campagne,la campagna,la campina,la costa,la cote,il mare,la mer,el mar,la playa,el lago,il lago,le lac,la isla,l'ile,l'isola,de bergen,die berge,the mountains,the coast,the sea,the lakes,de kust,die kuste,el bosque,la foret,il bosco".split(","))


def shorter(w, n):
    """The word with up to n letters left out: two words a slip apart share one of these."""
    out = {w}
    for _ in range(n):
        out |= {x[:i] + x[i + 1:] for x in out for i in range(len(x))}
    return out


def slips_most(w):
    """As src/lib/ask/nearName.js counts them."""
    return 2 if len(w) >= 8 else 1


def slips(a, b):
    """Letters too many, too few, wrong or swapped, as src/lib/linking/edit.js counts them."""
    rows = [list(range(len(b) + 1))]
    for i in range(1, len(a) + 1):
        row = [i]
        for j in range(1, len(b) + 1):
            d = min(rows[-1][j] + 1, row[j - 1] + 1, rows[-1][j - 1] + (a[i - 1] != b[j - 1]))
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                d = min(d, rows[-2][j - 2] + 1)
            row.append(d)
        rows.append(row)
    return rows[-1][-1]


def near_a_name(words, names):
    """The words the chat could take for a slip in one of the names."""
    by = defaultdict(set)
    for n in names:
        if 4 <= len(n) <= 24:
            for x in shorter(n, slips_most(n)):
                by[x].add(n)
    out = []
    for w in sorted(words):
        if len(w) < 4 or w in names:
            continue
        near = {n for x in shorter(w, slips_most(w)) for n in by.get(x, ())}
        if any(n[0] == w[0] and slips(w, n) <= slips_most(w) for n in near):
            out.append(w)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=str(HERE), help="the checkout with cache/ and continent-app/public/")
    ap.add_argument("--keep", default="", help="a file to keep the names in between two runs")
    a = ap.parse_args()
    root = Path(a.root)
    cache, pub = root / "cache", root / "continent-app" / "public"
    app = HERE / "continent-app"
    load = lambda p: json.loads((pub / p).read_text(encoding="utf-8"))  # noqa: E731

    dests = load("app_data.json")["destinations"]
    dests = list(dests.values()) if isinstance(dests, dict) else dests
    # A retired page's names belong to the page that stands for it (D15).
    dests = [d for d in dests if resolve(d["id"]) == d["id"]]
    # The app shows one Paris: its other airports are no row there, so no name may point at them.
    gate = {d["id"]: d["gateway_of"] for d in dests if d.get("gateway_of")}
    dests = [d for d in dests if d["id"] not in gate]
    index = load("search_index.json")["entries"]
    guided = load("search/guided.json")
    lakes = load("lakes/top.json")
    lakes = lakes if isinstance(lakes, list) else next(v for v in lakes.values() if isinstance(v, list))
    towns = read_towns(cache / "geonames_cities500.txt")
    admin = read_admin1(cache / "geonames" / "admin1CodesASCII.txt")

    known = {key(d["city"]) for d in dests} | set(index)
    by_name = defaultdict(list)
    for g, t in towns.items():
        for n in {key(t["name"]), key(t["ascii"])}:
            by_name[n].append(g)

    # How many towns open with a name: "Villefranche" and "Serra" are many places.
    heads = Counter(" ".join(w[:n]) for k in by_name for w in [k.split()] for n in range(1, len(w) + 1))

    def spot(d):
        return (d.get("city_lat") or d["lat"], d.get("city_lon") or d["lon"])

    def parts(d):
        """'Luberon (Gordes)' is Luberon; the town in brackets is only where it lies."""
        return key(re.sub(r"\s*\(.*\)$", "", d["city"]))

    gid_of, features = {}, {}
    for d in dests:
        hits = [g for g in by_name.get(parts(d), []) if towns[g]["cc"] == d["iso2"] and km(spot(d), (towns[g]["lat"], towns[g]["lon"])) <= NEAR_KM]
        if hits:
            # Of two as big the older record: a town was in before the district around it ("Halle (Saale)").
            gid_of[d["id"]] = max(hits, key=lambda g: (towns[g]["pop"], -int(g)))
        else:
            features[d["id"]] = {parts(d)}
    # An island or a lake has more names in the search index ("tenerife" for the airport "Tenerife South").
    for n, l in index.items():
        for x in l:
            if x[0] == "d" and x[1] in features and len(l) == 1:
                features[x[1]].add(n)
    area_names = {x["id"]: [key(n) for n in x["label"].values()] for x in guided["areas"]}
    lake_names = {i: [key(n) for n in (x.get("name"), x.get("nameLocal")) if n] for i, x in enumerate(lakes)}
    land_rows = [(row.split(";") + [""])[:6] + [kind] for kind, block in (("", LANDS), ("trail", TRAILS)) for row in block.strip().splitlines()]
    wanted_names = {key(r[0]) for r in land_rows if not r[6]} | {n for l in features.values() for n in l} | {n for l in area_names.values() for n in l} | {n for l in lake_names.values() for n in l}
    lands_of = {c["gid"] for c in read_countries(cache / "geonames" / "countryInfo.txt").values()}
    keep = set(gid_of.values()) | {r["gid"] for r in admin.values()} | lands_of

    stash = Path(a.keep) if a.keep else None
    if stash and stash.exists():
        names, named = pickle.loads(stash.read_bytes())
    else:
        zp = cache / "geonames" / "alternateNamesV2.zip"
        names, ids = read_names(zp, keep, wanted_names)
        more, _ = read_names(zp, {g for l in ids.values() for g in l})
        named = {k: [more.get(g, {}) for g in l] for k, l in ids.items()}
        if stash:
            stash.write_bytes(pickle.dumps((names, named)))

    def best_named(keys, least=3):
        """The record that carries these names in the most languages, or nothing when that is one language."""
        found = [r for k in keys for r in named.get(k, [])]
        top = max(found, key=len, default={})
        return top if len(top) >= least else {}

    def flat(rec):
        return {key(n) for l in rec.values() for n in l}

    words = app_words(app)

    def common(n):
        """An ordinary word, or a landscape with its article, is no name of a region or a lake."""
        return n in words or n in LANDSCAPE

    size = {d["id"]: (d.get("geonames") or {}).get("population") or 0 for d in dests}

    # The search index calls Terschelling "Hoorn" for a village on it; who types Hoorn means the town of 68,000. Those names go.
    twice = defaultdict(list)
    for n, l in index.items():
        for i, label in {(x[1], x[2]) for x in l if x[0] == "m" and x[1] in size and x[1].startswith("gem:")}:
            d = next(d for d in dests if d["id"] == i)
            if f" {n} " in f" {key(d['city'])} " or n in flat(names.get(gid_of.get(i), {}) or best_named({parts(d)})):
                continue
            if any(towns[g]["name"] == label and km(spot(d), (towns[g]["lat"], towns[g]["lon"])) > NEAR_KM and towns[g]["pop"] >= max(BIG, 5 * size[i]) for g in by_name.get(n, [])):
                twice[n].append(i)
    # Free again when nothing else in the index has the name.
    known -= {n for n, ids in twice.items() if n not in {key(d["city"]) for d in dests} and all(x[1] in ids for x in index[n])}
    print(len(twice), "names of a village inside a place, and of a far bigger town elsewhere:", dict(twice))

    def telling(d):
        """The parts of a long name that may stand for it."""
        out = set()
        for n, piece in enumerate(re.split(r"[()&/,]", d["city"])):
            ws = key(piece).split()
            while ws and ws[0] in KIND_WORDS:
                ws = ws[1:]
            while ws and ws[-1] in KIND_WORDS:
                ws = ws[:-1]
            k = " ".join(ws)
            out.add(k)
            # "Serra da Estrela" is not every Serra: the first part must be a name few towns open with.
            if n == 0 and heads[WHICH.sub("", k)] <= 5:
                out.add(WHICH.sub("", k))
        # "Halle (Saale)" is written "Halle an der Saale" too; the river alone is no name of the town.
        river = re.fullmatch(r"([^()]+) \((\w+)\)", d["city"]) if d["iso2"] == "DE" else None
        if river:
            town, water = key(river[1]), key(river[2])
            out |= {f"{town} {x}{water}" for x in ("", "an der ", "am ")}
        return {k for k in out if len(k) >= 4 and k[-2:] != " s" and k not in KIND_WORDS and k not in words}

    # ---- places
    claims, shorts = defaultdict(dict), defaultdict(dict)
    for d in dests:
        i = d["id"]
        g = gid_of.get(i)
        rec = names.get(g, {}) if g else best_named(features[i], 4)
        own = flat(rec) | ({key(towns[g]["name"]), key(towns[g]["ascii"])} if g else set())
        for n in own:
            if n not in known and re.fullmatch(r"[a-z' ]{4,}", n):
                claims[n][i] = max(size[i], towns[g]["pop"] if g else 0)
        for n in telling(d):
            if n not in known and n not in claims and re.fullmatch(r"[a-z' ]{4,}", n):
                shorts[n][i] = max(size[i], 1)
    for n, who in shorts.items():
        top = sorted(who.values(), reverse=True)
        if n not in claims and (len(top) == 1 or top[0] >= 5 * top[1]):
            claims[n] = who
    places = defaultdict(list)
    for n, who in claims.items():
        i = max(who, key=who.get)
        # Another town of that very name, bigger than this one, keeps it.
        other = max((towns[g]["pop"] for g in by_name.get(n, []) if g != gid_of.get(i)), default=0)
        if other <= who[i] and not (n in words and " " not in n):
            places[i].append(n)

    for i, l in GAPS.items():
        places[i] += [n for n in l if n not in places[i]]

    # ---- areas and regions
    areas = {}
    for i, keys in area_names.items():
        areas[i] = sorted(n for n in flat(best_named(keys)) if n not in keys and len(n) >= 4 and re.fullmatch(r"[a-z' ]+", n) and n not in words)
        areas[i] += [n for n in AREA_GAPS.get(i, []) if n not in areas[i]]
    town_list = list(towns.values())
    grid = defaultdict(list)
    for t in town_list:
        grid[(int(t["lat"] // 1), int(t["lon"] // 1), t["cc"])].append(t)

    def region(d):
        la, lo = spot(d)
        g = gid_of.get(d["id"])
        if g:
            return f"{d['iso2']}.{towns[g]['a1']}"
        near = [t for y in (-1, 0, 1) for x in (-1, 0, 1) for t in grid[(int(la // 1) + y, int(lo // 1) + x, d["iso2"])]]
        t = min(near, key=lambda t: km((la, lo), (t["lat"], t["lon"])), default=None)
        return f"{d['iso2']}.{t['a1']}" if t else None

    inside = defaultdict(list)
    for d in dests:
        r = region(d)
        if r in admin:
            inside[r].append(d["id"])
    area_known = {n: i for i, l in area_names.items() for n in l}
    area_known.update({n: i for i, l in areas.items() for n in l})
    # "Provincia di ...", "Durres County": the office's name, which nobody types for the land itself.
    OFFICE = re.compile(r"\b(?:provincia|provincie|provinz|province|provinsen|region|regione|regionen|comunidad|comunita|communaute|comune|municipio|municipality|state|estado|staat|stato|county|counties|grafschaft|graafschap|contea|condado|comte|"
                        r"canton|cantone|kanton|departement|departamento|dipartimento|gemeente|gemeinde|distrito|distretto|distrikt|district|parrocchia|powiat|wojewodztwo|woiwodschaft|woiwodschap|voivodato|voivodship|voivodeship|voivodia|voivodie|voivodat|"
                        r"oblast|oblasti|regiao|republic|republik|republiek|autonomous|autonome|autonoma|autonoom|judetul|judet|okres|okrug|kreis|bezirk|stadt|freistaat|bundesland|general|raion|rajon|lan|fylke|kraj|obcina|opstina|zupanija|megye|departementet|"
                        r"hovedstaden|periferia|periferie|peripheria|peripherie|perifereia|apskritis|maakond|city|commune|commune|principality|governorate|governadoria|gouvernement|prefecture|prefectura|prefettura|prefektur|hrabstwo|lans)\b")
    regions = []
    for code, ids in sorted(inside.items()):
        r = admin[code]
        ns = flat(names.get(r["gid"], {})) | {key(r["name"]), key(r["ascii"])}
        ns = {n for n in ns if re.fullmatch(r"[a-z' ]{4,}", n) and not OFFICE.match(n)}
        area = next((area_known[n] for n in ns if n in area_known), "")
        # A name a place already has is that place: "Salzburg" is the city.
        ns = {n for n in ns if not all(w in COMPASS for w in n.split()) and n not in known and n not in claims and not common(n) and n not in area_known}
        if not ns:
            continue
        label = r["name"]
        regions.append((code, area, label, sorted(ns), sorted(ids)))

    # ---- lakes: the covered place nearest to the water
    lake_rows = {}
    for i, x in enumerate(lakes):
        la, lo = x.get("lat"), x.get("lon")
        if la is None:
            continue
        near = sorted(((km(spot(d), (la, lo)), d["id"]) for d in dests))[:1]
        if not near or near[0][0] > 40:
            continue
        for n in flat(best_named(lake_names[i])) | set(lake_names[i]):
            if n not in known and re.fullmatch(r"[a-z' ]{5,}", n) and not common(n) and n not in claims and n not in lake_rows:
                lake_rows[n] = near[0][1]

    # ---- travel regions and long trails
    taken = set(known) | set(claims) | {n for l in areas.values() for n in l} | {n for l in area_names.values() for n in l}
    lands, seen = [], set()
    for name, ccs, la, lo, r, more, kind in land_rows:
        lone, name = name[0] == "!", name.lstrip("!")
        hand = {key(name)} | {key(n) for n in more.split(",") if n}
        ns = {n for n in hand | (set() if kind or lone else flat(best_named([key(name)]))) if n in hand or (re.fullmatch(r"[a-z' ]{4,}", n) and not common(n) and not OFFICE.match(n))}
        ns = {n for n in ns if n not in taken and n not in seen}
        seen |= ns
        if ns:
            lands.append(f"{name}|{ccs}|{la}|{lo}|{r}|{kind}|{','.join(sorted(ns))}")

    # ---- the towns worth a look, and the words that are no place
    covered = set(known) | set(claims)
    big = {key(n) for t in town_list if t["pop"] >= BIG for n in (t["name"], t["ascii"])}
    big = sorted(n for n in big if n not in covered and re.fullmatch(r"[a-z ]{4,}", n) and n not in words)
    all_names = set(by_name) | known | set(claims)
    # A big city is a city also where our own texts write it small.
    cities = {key(d["city"]) for d in dests if size[d["id"]] >= 100000}
    plain_words = sorted(w for w in words if w in all_names and w not in cities)

    # Every name the chat can take a word for; the search index has the countries.
    slip_names = covered | set(area_known) | set(lake_rows) | {n for r in regions for n in r[3]} | {n for x in lands for n in x.split("|")[6].split(",")}
    slip_names |= {n for g in lands_of for n in flat(names.get(g, {}))}
    small, held = text_words(dests)
    # A name our texts hold needs no line here: read.js looks there itself.
    famous = load_json(HERE / KNOWN)
    metro, moved = [d for d in dests if size[d["id"]] >= METRO], []
    for s in famous["sights"]:
        s["id"] = s["id"] and resolve(s["id"])
        s["id"] = gate.get(s["id"], s["id"])
        # Kew Gardens lies nearest to Kingston upon Thames, and is in London: the big city around both, unless the sight stands in the smaller one.
        near = next((d for d in dests if d["id"] == s["id"]), None)
        if near and s["km"] > OWN_KM and size[s["id"]] < METRO:
            city = min(metro, key=lambda d: km(spot(d), spot(near)), default=None)
            if city and km(spot(city), spot(near)) <= METRO_KM:
                moved.append(f"{next(iter(s['names']))}: {near['city']} > {city['city']}")
                s["id"] = city["id"]
    no_slips = near_a_name(words | small | (known_words(famous, fold_name) - held), slip_names)
    print(len(moved), "sights go to the big city around them:", "; ".join(sorted(moved)[:60]))
    where = {d["id"]: spot(d) for d in dests}


    def elsewhere(n, i):
        """The people of the biggest town of that name, a quarter beside the sight left out ("Sagrada Familia")."""
        return max((towns[g]["pop"] for g in by_name.get(n, []) if not i or km(where[i], (towns[g]["lat"], towns[g]["lon"])) > 20), default=0)
    sights = sight_rows(famous, key=key, taken=slip_names | known, words=words | small, city={d["id"]: sorted({k for k in {parts(d), key(d["city"])} | flat(names.get(gid_of.get(d["id"]), {})) if len(k) >= 4}) for d in dests},
                        town_pop=elsewhere)

    def packed(rows):
        """One line a row; a sorted list compresses well as it is."""
        return "\n".join(rows)

    data = {
        "PLACES": packed(f"{i}|{','.join(sorted(l))}" for i, l in sorted(places.items())),
        "AREAS": packed(f"{i}|{','.join(l)}" for i, l in sorted(areas.items()) if l),
        "REGIONS": packed(f"{c}|{ar}|{lb}|{','.join(ns)}|{','.join(x.replace('gem:', ':') for x in ids)}" for c, ar, lb, ns, ids in regions),
        "LANDS": packed(lands),
        "LAKES": packed(f"{n}|{i}" for n, i in sorted(lake_rows.items())),
        "TOWNS": ",".join(big),
        "ELSEWHERE": packed(f"{n}|{','.join(sorted(ids))}" for n, ids in sorted(twice.items())),
        "WORDS": ",".join(plain_words),
        "NO_SLIPS": ",".join(no_slips),
    }
    head = ("// Generated by scripts/build_ask_names.py, never edited by hand: names Ask reads beside the catalogue's own (ROADMAP E1).\n"
            "// Names: GeoNames, CC BY 4.0. How each part is made stands at the top of that script; src/lib/ask/names.js reads it.\n")
    body = head + "".join(f"export const {k} = {json.dumps(v, ensure_ascii=False)};\n" for k, v in data.items())
    OUT.write_text(body, encoding="utf-8", newline="\n")
    rows = "\n".join(f"{i}|{','.join(sorted(ns))}" for i, ns in sorted(sights.items()))
    seen = ("// Generated by scripts/build_ask_names.py, never edited by hand: sights by name and the covered place nearest to each (ROADMAP E1).\n"
            "// Names: Wikidata, CC0. src/lib/ask/sights.js reads it; \"~\" marks a name of ordinary words only.\n"
            f"export const SIGHTS = {json.dumps(rows, ensure_ascii=False)};\n")
    SIGHTS_OUT.write_text(seen, encoding="utf-8", newline="\n")
    print(f"ask-sights.js: {sum(map(len, sights.values()))} names, {len(seen.encode()) / 1024:.1f} KB, {len(gzip.compress(seen.encode())) / 1024:.1f} KB gzipped")
    for k, v in data.items():
        print(f"{k}: {v.count(chr(10)) + 1 if k not in ('TOWNS', 'WORDS', 'NO_SLIPS') else v.count(',') + 1} rows, {len(v.encode()) / 1024:.1f} KB, {len(gzip.compress(v.encode())) / 1024:.1f} KB gzipped")
    print(f"ask-names.js: {len(body.encode()) / 1024:.1f} KB, {len(gzip.compress(body.encode())) / 1024:.1f} KB gzipped; {len(gid_of)} of {len(dests)} places matched to a town")


if __name__ == "__main__":
    main()
