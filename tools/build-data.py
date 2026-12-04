#!/usr/bin/env python3
"""Build Spezieria's ingredient dataset from Wikidata and Wikimedia Commons.

    python3 tools/build-data.py            # build or update everything
    python3 tools/build-data.py --offline  # use only the cache; fail on a miss
    python3 tools/build-data.py --refresh-images   # re-choose images not pinned in images.csv

Python 3.8+, standard library only. Images are resized with Pillow when it is
installed, else with ImageMagick's `convert`, else inside the Docker image
`python:3.12-slim` (pip install pillow). See DATA.md.

Inputs (data/seed/):
  ingredients.csv   the 149 ingredients (id, it, la, en, kind, taxon, wd_hint)
  wikidata.csv      id,qid,how: the pinned Wikidata item of each ingredient.
                    Rows whose `how` starts with "manual" are overrides and are
                    never changed; the others are written by this script on the
                    first run and then reused, so later runs are stable.
  taxa.csv          taxon,qid: the pinned Wikidata item of each taxon name
  images.csv        id,file,kind,work,note: manual image choices. `file` is a
                    Commons file title ("File:..."), or "none" for no image;
                    `kind` / `work` override the guessed ones. Rows with an
                    empty file only override kind/work of the automatic pick.
                    Images chosen automatically are pinned in
                    data/seed/images-auto.csv so reruns keep them.
Outputs: data/ingredients.json, data/img/<id>.jpg, data/CREDITS.md
Cache:   data/cache/ (git-ignored): every API response and downloaded file.
"""
import csv
import datetime
import hashlib
import html
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
SEED = os.path.join(DATA, "seed")
CACHE = os.path.join(DATA, "cache")
IMG = os.path.join(DATA, "img")
REVIEW = os.path.join(CACHE, "review")

UA = "spezieria-dataset-builder/0.1 (game dataset; https://github.com/sirmmo/spezieria)"
WD_API = "https://www.wikidata.org/w/api.php"
COMMONS_API = "https://commons.wikimedia.org/w/api.php"
SPARQL = "https://query.wikidata.org/sparql"
DELAY = 1.0          # seconds between network requests
MAX_SIDE = 480
JPEG_QUALITY = 80

OFFLINE = "--offline" in sys.argv
REFRESH_IMAGES = "--refresh-images" in sys.argv

SPECIES_RANK = "Q7432"

# Dataset-level link: Aldrovandi's herbarium has no stable per-species URL.
ALDROVANDI = [
    {"label": "Erbario di Ulisse Aldrovandi (Sistema Museale di Ateneo, Università di Bologna)",
     "url": "https://botanica.sma.unibo.it/aldrovandi/"},
    {"label": "Ulisse Aldrovandi Herbarium, collection page (SMA, University of Bologna)",
     "url": "https://sma.unibo.it/en/the-university-museum-network/botanic-garden-and-herbarium/collections/ulisse-aldrovandi-herbarium"},
]

# --------------------------------------------------------------------------- http

_last = [0.0]


def _cache_path(key, ext):
    h = hashlib.sha1(key.encode("utf-8")).hexdigest()
    d = os.path.join(CACHE, "http", h[:2])
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, h + ext)


def _fetch(url, data=None, accept=None):
    if OFFLINE:
        raise RuntimeError("offline: cache miss for " + url)
    for attempt in range(6):
        wait = DELAY - (time.time() - _last[0])
        if wait > 0:
            time.sleep(wait)
        req = urllib.request.Request(url, data=data, headers={"User-Agent": UA})
        if accept:
            req.add_header("Accept", accept)
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                body = r.read()
            _last[0] = time.time()
            return body
        except urllib.error.HTTPError as e:
            _last[0] = time.time()
            if e.code in (429, 500, 502, 503, 504):
                ra = e.headers.get("Retry-After")
                sleep = int(ra) if ra and ra.isdigit() else 5 * (attempt + 1)
                print("  HTTP %d, waiting %ds" % (e.code, sleep), file=sys.stderr)
                time.sleep(min(sleep, 120))
                continue
            raise
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            _last[0] = time.time()
            print("  network error %s, retrying" % e, file=sys.stderr)
            time.sleep(5 * (attempt + 1))
    raise RuntimeError("giving up on " + url)


def get_json(base, params):
    params = dict(params)
    params.setdefault("format", "json")
    url = base + "?" + urllib.parse.urlencode(sorted(params.items()))
    path = _cache_path(url, ".json")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    for attempt in range(5):
        body = _fetch(url, accept="application/json")
        d = json.loads(body.decode("utf-8"))
        code = d.get("error", {}).get("code") if isinstance(d, dict) else None
        if code in ("maxlag", "cirrussearch-too-busy-error", "ratelimited", "internal_api_error_DBQueryTimeoutError"):
            print("  %s, waiting" % code, file=sys.stderr)
            time.sleep(15 * (attempt + 1))
            continue
        break
    if isinstance(d, dict) and "error" in d:
        raise RuntimeError("API error %s for %s" % (d["error"], url))
    with open(path, "w", encoding="utf-8") as f:
        json.dump(d, f)
    return d


def get_file(url):
    path = _cache_path(url, ".bin")
    if not os.path.exists(path):
        body = _fetch(url)
        with open(path, "wb") as f:
            f.write(body)
    return path


def api(base, **params):
    params.setdefault("maxlag", "5")
    params.setdefault("formatversion", "2")
    return get_json(base, params)

# --------------------------------------------------------------------------- csv


def read_csv(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def write_csv(path, fields, rows):
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator="\n")
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k, "") for k in fields})

# --------------------------------------------------------------------------- wikidata


def sparql_taxa(names):
    """name -> list of (qid, rank qid) for items with that P225."""
    out = {}
    names = sorted(set(names))
    for i in range(0, len(names), 60):
        chunk = names[i:i + 60]
        values = " ".join('"%s"' % n.replace('"', '') for n in chunk)
        q = ("SELECT ?item ?name ?rank WHERE { VALUES ?name { %s } "
             "?item wdt:P225 ?name. OPTIONAL { ?item wdt:P105 ?rank } }" % values)
        d = get_json(SPARQL, {"query": q})
        for b in d["results"]["bindings"]:
            qid = b["item"]["value"].rsplit("/", 1)[1]
            rank = b.get("rank", {}).get("value", "").rsplit("/", 1)[-1]
            out.setdefault(b["name"]["value"], []).append((qid, rank))
    return out


def pick_taxon(cands):
    if not cands:
        return None
    sp = [q for q, r in cands if r == SPECIES_RANK]
    pool = sp or [q for q, r in cands]
    return sorted(set(pool), key=lambda q: int(q[1:]))[0]  # oldest item wins


def search_label(label):
    d = api(WD_API, action="wbsearchentities", search=label, language="en",
            uselang="en", type="item", limit="10")
    for r in d.get("search", []):
        desc = (r.get("description") or "").lower()
        if re.search(r"disambiguation|wikimedia|family name|given name|surname|record label|album|"
                     r"single by|song|film|band|commune|company|video game|painting by|"
                     r"genus of fungi|microkernel", desc):
            continue
        return r["id"], r.get("label", ""), r.get("description", "")
    return None, "", ""


def get_entities(qids):
    ents = {}
    qids = sorted(set(q for q in qids if q))
    for i in range(0, len(qids), 50):
        d = api(WD_API, action="wbgetentities", ids="|".join(qids[i:i + 50]),
                props="labels|descriptions|aliases|claims|sitelinks",
                languages="it|la|en|de|mul", sitefilter="itwiki|enwiki|commonswiki")
        ents.update(d["entities"])
    return ents


def claim_values(ent, prop):
    out = []
    for c in ent.get("claims", {}).get(prop, []):
        if c.get("rank") == "deprecated":
            continue
        dv = c.get("mainsnak", {}).get("datavalue")
        if not dv:
            continue
        v = dv["value"]
        if isinstance(v, dict) and "id" in v:
            v = v["id"]
        out.append((c.get("rank"), v))
    pref = [v for r, v in out if r == "preferred"]
    return pref + [v for r, v in out if r != "preferred"]


def first(ent, prop):
    v = claim_values(ent, prop)
    return v[0] if v else None


def label(ent, lang):
    """The label in `lang`; for la, en and de fall back to the multilingual (mul)
    label, which is where Wikidata now keeps most taxon names."""
    labels = ent.get("labels", {})
    v = labels.get(lang, {}).get("value", "")
    if not v and lang in ("la", "en", "de"):
        v = labels.get("mul", {}).get("value", "")
    return v


def desc(ent, lang):
    return ent.get("descriptions", {}).get(lang, {}).get("value", "")

# --------------------------------------------------------------------------- commons

# (regex on title + categories + description, tier score, kind, work)
WORKS = [
    (r"matth?ioli|matthiolus|discorsi|commentarii in (sex )?libros", 1000, "woodcut",
     "Pietro Andrea Mattioli, Commentarii / Discorsi on Dioscorides, 16th century"),
    (r"aldrovand", 1000, "woodcut", "Ulisse Aldrovandi, 16th–17th century"),
    (r"kre[üu]terbuch.*fuchs|fuchs.*1543|fuchs.*kre[üu]terbuch", 990, "woodcut",
     "Leonhart Fuchs, New Kreüterbuch, Basel 1543"),
    (r"fuchs|historia stirpium|historia stirpivm", 990, "woodcut",
     "Leonhart Fuchs, De historia stirpium, Basel 1542"),
    (r"gesner|gessner|historia animalium|icones animalium", 990, "woodcut",
     "Conrad Gesner, Historia animalium, Zurich 1551–1558"),
    (r"contrafayt", 980, "woodcut", "Otto Brunfels, Contrafayt Kreüterbuch, Strasbourg 1532"),
    (r"kreutterbuch von allem erdtgew", 950, "woodcut",
     "Eucharius Rösslin (Rhodion), Kreutterbuch von allem Erdtgewächs, Frankfurt: Egenolff 1533"),
    (r"destillierbuch|brunschwig|de arte distillandi", 945, "woodcut",
     "Hieronymus Brunschwig, Liber de arte distillandi, Strasbourg 1500"),
    (r"brunfels|herbarum vivae eicones", 980, "woodcut",
     "Otto Brunfels, Herbarum vivae eicones, Strasbourg 1530–1536"),
    (r"hieronymus bock|jerome bock|^file:(\d{4} )?bock |\bbock \d{4}|\btragus\b|bock.{0,40}kre[üu]tterbuch", 970, "woodcut",
     "Hieronymus Bock, Kreütterbuch, Strasbourg 1546"),
    (r"camerarius", 960, "woodcut", "Joachim Camerarius, De plantis epitome, Frankfurt 1586"),
    (r"dodoens|dodonae|cru[ÿy]deboeck|pemptades", 960, "woodcut", "Rembert Dodoens, 16th century"),
    (r"lonicer", 955, "woodcut", "Adam Lonicer, Kreuterbuch, 16th century"),
    (r"\blobel|lobelius|plantarum seu stirpium", 955, "woodcut",
     "Matthias de L'Obel, Plantarum seu stirpium historia, Antwerp 1576"),
    (r"clusius|rariorum aliquot|rariorum plantarum", 950, "woodcut", "Carolus Clusius, 16th century"),
    (r"gart der gesundheit|\bgart\b", 945, "woodcut", "Gart der Gesundheit, Mainz 1485"),
    (r"hortus sanitatis|ortus sanitatis", 945, "woodcut", "Hortus sanitatis, Mainz 1491"),
    (r"herbarius", 940, "woodcut", "Herbarius latinus, late 15th century"),
    # Le Grant Herbier: whole text pages with small cuts of several plants, hard to read
    (r"grant herbier", 650, "woodcut", "Le Grant Herbier en françoys, Paris, early 16th century"),
    (r"sloane 4016", 900, "illustration",
     "Tractatus de herbis, Lombardy c. 1440 (British Library, Sloane MS 4016)"),
    (r"egerton 747", 895, "illustration",
     "Tractatus de herbis, c. 1300 (British Library, Egerton MS 747)"),
    (r"casanatense 459", 900, "illustration",
     "Historia plantarum, Lombardy c. 1400 (Biblioteca Casanatense, ms. 459)"),
    (r"estense alfa", 890, "illustration",
     "Herbal, northern Italy, 15th century (Biblioteca Estense, Modena, ms. alfa.l.09.28)"),
    (r"tractatus de herbis", 890, "illustration", "Tractatus de herbis, 14th–15th century manuscript"),
    (r"taccuino sanitatis|casanatense 4182", 890, "illustration",
     "Tacuinum sanitatis, Lombardy, late 14th century (Biblioteca Casanatense, ms. 4182)"),
    (r"tacuinum", 890, "illustration", "Tacuinum sanitatis, late 14th century manuscript"),
    (r"besler|hortus eystettensis", 800, "illustration", "Basilius Besler, Hortus Eystettensis, 1613"),
    (r"blackwell|curious herbal|herbarium blackwellianum", 780, "illustration",
     "Elizabeth Blackwell, A Curious Herbal, 1737–1739"),
    (r"k[öo]e?hler", 700, "illustration", "Franz Eugen Köhler, Köhler's Medizinal-Pflanzen, 1887"),
    (r"woodville|medical botany", 690, "illustration", "William Woodville, Medical Botany, 1790–1793"),
    (r"bentley|trimen|medicinal plants", 690, "illustration",
     "Robert Bentley and Henry Trimen, Medicinal Plants, 1880"),
    (r"jacquin|redout|curtis|flora batava|flora danica|thom[ée]|sturm|lindman|"
     r"plantae selectae|trew|zorn|hayne|reichenbach|sibthorp|flora graeca|"
     r"icones|botanical illustration|chromolitho|lithograph|engraving|"
     r"\bpl\. |\(pl\.|\(tab\.|\bplate\b|\(t\. |bhl\d|watercolou?r|drawing|illustration|"
     r"tafel|planche|tav\.", 600, "illustration", ""),
]

BAD = re.compile(r"title page|titelblatt|frontispiece|portrait|bildnis|distribution|range map|"
                 r"\bmap\b|karte|coat of arms|wappen|logo|stamp|briefmarke|cover of|front cover|"
                 r"back cover|fastening|endpaper|signature|\bsvg\b|herbarium specimen|"
                 r"mhnt\.bot|\.pdf|\.djvu|street|straße|strasse|church|building", re.I)

SA_CATS = re.compile(r"cc-by-sa|gfdl|cc-by-nc|cc-by-nd|fair use|non-free", re.I)


def licence_ok(meta, title=""):
    """Return (ok, short, url, reason)."""
    if re.search(r"cc.?by.?sa|by-sa", title, re.I):
        return False, "", "", "the file's own title says share-alike"
    g = lambda k: html.unescape(re.sub(r"<[^>]+>", "", str(meta.get(k, {}).get("value", "")))).strip()
    lic = g("License").lower()
    short = g("LicenseShortName")
    url = g("LicenseUrl")
    cats = g("Categories")
    s = short.lower()
    restricted = re.compile(r"\b(sa|nc|nd)\b|gfdl|fair use|non-free")
    if restricted.search(lic.replace("-", " ")) or restricted.search(s.replace("-", " ")):
        return False, short, url, "share-alike / restricted: %s" % (short or lic)
    if lic.startswith("pd") or s.startswith("public domain") or s.startswith("pd"):
        # a PD tag next to a share-alike licence usually means the photograph of a
        # 3-D object carries the photographer's licence: refuse to be safe.
        if SA_CATS.search(cats):
            return False, short, url, "PD tag with a share-alike/GFDL licence alongside"
        return True, "Public domain", "https://creativecommons.org/publicdomain/mark/1.0/", ""
    if lic in ("cc0", "cc-zero") or s.startswith("cc0"):
        return True, "CC0", "https://creativecommons.org/publicdomain/zero/1.0/", ""
    m = re.match(r"cc-by-(\d(?:\.\d)?)$", lic)
    if m:
        return True, "CC BY %s" % m.group(1), url or ("https://creativecommons.org/licenses/by/%s/" % m.group(1)), ""
    return False, short, url, "licence not allowed: %s" % (short or lic or "unknown")


def strip(s):
    s = re.sub(r"<[^>]+>", " ", str(s or ""))
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


def commons_search(q, limit=50):
    try:
        d = api(COMMONS_API, action="query", list="search", srnamespace="6",
                srlimit=str(limit), srsearch=q)
    except RuntimeError as e:          # not cached: the next run tries again
        print("  search failed (%s): %s" % (str(e)[:80], q), file=sys.stderr)
        return []
    return [x["title"] for x in d.get("query", {}).get("search", [])]


def imageinfo(titles):
    out = {}
    titles = sorted(set(titles))
    for i in range(0, len(titles), 40):
        d = api(COMMONS_API, action="query", prop="imageinfo",
                iiprop="url|size|mime|extmetadata", iiurlwidth="500",
                iiextmetadatalanguage="en", titles="|".join(titles[i:i + 40]))
        norm = {n["from"]: n["to"] for n in d.get("query", {}).get("normalized", [])}
        for p in d.get("query", {}).get("pages", []):
            if p.get("missing") or not p.get("imageinfo"):
                continue
            out[p["title"]] = p["imageinfo"][0]
        for a, b in norm.items():
            if b in out:
                out[a] = out[b]
    return out


OLD_KW = ('(Fuchs OR Mattioli OR Matthioli OR Matthiolus OR Brunfels OR Bock OR Camerarius OR '
          'Dodoens OR Gesner OR Aldrovandi OR Gart OR "Hortus sanitatis" OR Herbarius OR '
          '"Tractatus de herbis" OR Tacuinum OR Sloane OR Egerton OR Casanatense OR Lonicer)')


def gather(item, cats, qids, taxon):
    """Candidate Commons file titles with how each was found."""
    found = {}

    def add(titles, how):
        for t in titles:
            found.setdefault(t, set()).add(how)
    for c in cats:
        add(commons_search('deepcat:"%s" filetype:bitmap %s' % (c, OLD_KW)), "cat")
        add(commons_search('incategory:"%s|%s - botanical illustrations|%s in art" filetype:bitmap'
                           % (c, c, c), 60), "cat")
        add(commons_search('deepcat:"%s" filetype:bitmap' % c, 60), "cat")
    for q in qids:
        add(commons_search("haswbstatement:P180=%s filetype:bitmap" % q, 60), "depicts")
    if taxon:
        add(commons_search('"%s" filetype:bitmap %s' % (taxon, OLD_KW), 30), "text")
        add(commons_search('intitle:"%s" filetype:bitmap' % taxon, 50), "title")
    for n in item.get("names", []):
        add(commons_search('intitle:"%s" filetype:bitmap %s' % (n, OLD_KW), 30), "name")
    return found


def classify(title, meta):
    # the old works are recognised by the title, the categories, the object name and the
    # artist only: a description may mention "Fuchs" for other reasons (a butterfly's
    # German name, a photographer)
    head = " ".join([title, strip(meta.get("Categories", {}).get("value")),
                     strip(meta.get("ObjectName", {}).get("value")),
                     strip(meta.get("Artist", {}).get("value"))]).lower()
    head = re.sub(r"(kleiner|gro(ss|ß)er) fuchs", "", head)
    text = head + " " + strip(meta.get("ImageDescription", {}).get("value"))[:400].lower()
    for rx, score, kind, work in WORKS:
        if re.search(rx, head if score >= 800 else text):
            return score, kind, work
    return 100, "photo", ""


def score_candidate(title, info, hows, item, p18s):
    meta = info.get("extmetadata", {})
    ok, short, url, why = licence_ok(meta, title)
    tier, kind, work = classify(title, meta)
    s = tier
    tl = title.lower()
    cats = strip(meta.get("Categories", {}).get("value")).lower()
    names = [n.lower() for n in (item.get("taxon"),) if n]
    if any(n in tl for n in names):
        s += 15
    by_name = "name" in hows and tier >= 940 and any(
        re.search(r"\b%s\b" % re.escape(n.lower()), tl) for n in item.get("names", []))
    if hows == {"name"} and not by_name:
        s -= 2000          # an old-herbal name search that found something else
    elif names and not by_name and not ({"cat", "depicts"} & hows) and not any(n in tl or n in cats for n in names):
        s -= 2000          # text hit that names the taxon nowhere in title or categories
    if title in p18s:
        s += 60
    if re.search(r"\(page \d+\)", tl) and tier >= 800:
        s -= 350           # a whole page scan of an old book: mostly text, plant unnamed
    if "(cropped)" in tl:
        s += 5
    if BAD.search(title) or BAD.search(strip(meta.get("ObjectName", {}).get("value"))):
        s -= 800
    if info.get("mime") not in ("image/jpeg", "image/png", "image/tiff", "image/gif", "image/webp"):
        s -= 3000
    w, h = info.get("width", 0), info.get("height", 0)
    if max(w, h) < 250:
        s -= 500
    if w and h and (w / h > 3 or h / w > 3):
        s -= 300
    return {"title": title, "score": s, "ok": ok, "licence": short, "licence_url": url,
            "why": why, "kind": kind, "work": work, "found": sorted(hows),
            "size": [w, h]}

# --------------------------------------------------------------------------- images


def have_pil():
    try:
        from PIL import Image  # noqa: F401  (a broken install raises here)
        return True
    except ImportError:
        return False


def resize(src, dst):
    tmp = dst + ".tmp.jpg"
    if have_pil():
        from PIL import Image
        im = Image.open(src)
        if im.mode in ("RGBA", "LA", "P"):
            im = im.convert("RGBA")
            bg = Image.new("RGB", im.size, (255, 255, 255))
            bg.paste(im, mask=im.split()[-1])
            im = bg
        im = im.convert("RGB")
        im.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
        im.save(tmp, "JPEG", quality=JPEG_QUALITY, optimize=True, progressive=True)
    elif shutil.which("convert"):
        subprocess.check_call(["convert", src + "[0]", "-background", "white", "-flatten",
                               "-colorspace", "sRGB", "-resize", "%dx%d>" % (MAX_SIDE, MAX_SIDE),
                               "-strip", "-interlace", "JPEG", "-sampling-factor", "4:2:0",
                               "-quality", str(JPEG_QUALITY), "jpg:" + tmp])
    elif shutil.which("docker"):
        d_src, d_dst = os.path.dirname(os.path.abspath(src)), os.path.dirname(os.path.abspath(tmp))
        code = ("from PIL import Image;im=Image.open('/in/%s').convert('RGB');"
                "im.thumbnail((%d,%d));im.save('/out/%s','JPEG',quality=%d,optimize=True)"
                % (os.path.basename(src), MAX_SIDE, MAX_SIDE, os.path.basename(tmp), JPEG_QUALITY))
        subprocess.check_call(["docker", "run", "--rm", "-v", d_src + ":/in:ro", "-v", d_dst + ":/out",
                               "python:3.12-slim", "sh", "-c",
                               "pip install -q pillow >/dev/null && python -c \"%s\"" % code])
    else:
        raise RuntimeError("no image resizer: install Pillow or ImageMagick, or Docker")
    os.replace(tmp, dst)

# --------------------------------------------------------------------------- main


def main():
    os.makedirs(IMG, exist_ok=True)
    os.makedirs(REVIEW, exist_ok=True)
    seed = read_csv(os.path.join(SEED, "ingredients.csv"))
    ids = [r["id"] for r in seed]
    assert len(ids) == len(set(ids)), "duplicate ids"

    # 1. Wikidata items, pinned ---------------------------------------------
    wd_path = os.path.join(SEED, "wikidata.csv")
    pins = {r["id"]: r for r in read_csv(wd_path)}
    taxa_path = os.path.join(SEED, "taxa.csv")
    taxa = {r["taxon"]: r["qid"] for r in read_csv(taxa_path)}
    missing_taxa = [r["taxon"] for r in seed if r["taxon"] and r["taxon"] not in taxa]
    if missing_taxa:
        res = sparql_taxa(missing_taxa)
        for t in missing_taxa:
            q = pick_taxon(res.get(t, []))
            if q:
                taxa[t] = q
            else:
                print("! no Wikidata item with P225 = %r" % t)
        write_csv(taxa_path, ["taxon", "qid"], [{"taxon": t, "qid": q} for t, q in sorted(taxa.items())])
    for r in seed:
        if r["id"] in pins and pins[r["id"]].get("qid"):
            continue
        if r["wd_hint"]:
            q, lab, de = search_label(r["wd_hint"])
            pins[r["id"]] = {"id": r["id"], "qid": q or "", "how": "search: %s" % r["wd_hint"]}
        elif r["taxon"] and taxa.get(r["taxon"]):
            pins[r["id"]] = {"id": r["id"], "qid": taxa[r["taxon"]], "how": "taxon P225: %s" % r["taxon"]}
        else:
            pins[r["id"]] = {"id": r["id"], "qid": "", "how": "unresolved"}
    write_csv(wd_path, ["id", "qid", "how"], [pins[i] for i in ids if i in pins])

    # 2. entities -------------------------------------------------------------
    qids = [pins[i]["qid"] for i in ids] + list(taxa.values())
    ents = get_entities(qids)

    # 3. images ---------------------------------------------------------------
    man = {r["id"]: r for r in read_csv(os.path.join(SEED, "images.csv"))}
    auto_path = os.path.join(SEED, "images-auto.csv")
    auto = {r["id"]: r for r in read_csv(auto_path)}
    items = []
    review_lines = []
    for r in seed:
        iid = r["id"]
        qid = pins[iid]["qid"]
        ent = ents.get(qid, {}) if qid else {}
        tq = taxa.get(r["taxon"]) if r["taxon"] else None
        tent = ents.get(tq, {}) if tq else {}
        taxon = r["taxon"] or first(ent, "P225") or ""
        # old-herbal names: the German name (the Fuchs/Brunfels/Bock files on Commons are
        # titled by it) and the pharmacy Latin of the seed (the Wellcome scans use it)
        hnames = []
        for n in (label(tent, "de") or label(ent, "de"), r["la"]):
            if n and len(n) > 3 and n.lower() != taxon.lower() and n not in hnames:
                hnames.append(n)
        item = {"id": iid, "taxon": taxon, "names": hnames}

        chosen = None
        mrow = man.get(iid, {})
        mfile = (mrow.get("file") or "").strip()
        if mfile.lower() == "none":
            chosen = "none"
        elif mfile:
            chosen = mfile if mfile.startswith("File:") else "File:" + mfile
        elif iid in auto and not REFRESH_IMAGES:
            chosen = auto[iid]["file"] or "none"

        if chosen is None:
            cats, cq = [], []
            for e, q in ((tent, tq), (ent, qid)):
                c = first(e, "P373")
                if c and c not in cats:
                    cats.append(c)
                if q and q not in cq:
                    cq.append(q)
            p18s = ["File:" + v for e in (ent, tent) for v in claim_values(e, "P18")]
            found = gather(item, cats, cq, taxon)
            for p in p18s:
                found.setdefault(p, set()).add("p18")
            infos = imageinfo(list(found))
            cands = [score_candidate(t, infos[t], found[t], item, p18s) for t in found if t in infos]
            cands.sort(key=lambda c: (-c["score"], c["title"]))
            with open(os.path.join(REVIEW, iid + ".json"), "w", encoding="utf-8") as f:
                json.dump(cands[:40], f, ensure_ascii=False, indent=1)
            good = [c for c in cands if c["ok"] and c["score"] > 0]
            chosen = good[0]["title"] if good else "none"
            auto[iid] = {"id": iid, "file": "" if chosen == "none" else chosen,
                         "score": good[0]["score"] if good else ""}
            write_csv(auto_path, ["id", "file", "score"], [auto[i] for i in ids if i in auto])

        image = None
        if chosen != "none":
            info = imageinfo([chosen]).get(chosen)
            if not info:
                print("! %s: file not found on Commons: %s" % (iid, chosen))
            else:
                meta = info.get("extmetadata", {})
                ok, short, lurl, why = licence_ok(meta, chosen)
                if not ok:
                    print("! %s: refused %s (%s)" % (iid, chosen, why))
                else:
                    _, kind, work = classify(chosen, meta)
                    kind = mrow.get("kind") or kind
                    work = mrow.get("work") or work
                    if kind == "illustration" and not work:
                        work = strip(meta.get("ObjectName", {}).get("value"))[:120]
                    image = make_image(iid, chosen, info, short, lurl, kind, work)
        items.append(build_item(r, qid, ent, tq, tent, taxon, image))
        review_lines.append("%-16s %-10s %-38s | %s" % (
            iid, qid, (label(ent, "en") + " / " + desc(ent, "en"))[:38],
            ("%s [%s] %s" % (image["kind"], image["licence"], image["title"])) if image else "NO IMAGE"))

    with open(os.path.join(CACHE, "review.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(review_lines) + "\n")

    # 4. outputs --------------------------------------------------------------
    built = datetime.date.today().isoformat()
    out = {
        "built": built,
        "source": "Wikidata (items, labels, descriptions, identifiers) and Wikimedia Commons "
                  "(images), selected by tools/build-data.py from data/seed/ingredients.csv",
        "licence": "CC0 for the metadata; images as credited",
        "links": ALDROVANDI,
        "items": items,
    }
    with open(os.path.join(DATA, "ingredients.json"), "w", encoding="utf-8") as f:
        f.write('{\n "built": %s,\n "source": %s,\n "licence": %s,\n "links": %s,\n "items": [\n' % (
            json.dumps(out["built"]), json.dumps(out["source"], ensure_ascii=False),
            json.dumps(out["licence"]), json.dumps(out["links"], ensure_ascii=False)))
        f.write(",\n".join("  " + json.dumps(it, ensure_ascii=False) for it in items))
        f.write("\n ]\n}\n")
    # remove images of items that no longer have one
    keep = {it["id"] + ".jpg" for it in items if it["image"]}
    for fn in os.listdir(IMG):
        if fn.endswith(".jpg") and fn not in keep:
            os.remove(os.path.join(IMG, fn))
    write_credits(items, built)
    report(items)


def make_image(iid, title, info, short, lurl, kind, work):
    meta = info.get("extmetadata", {})
    dst = os.path.join(IMG, iid + ".jpg")
    os.makedirs(os.path.join(CACHE, "stamps"), exist_ok=True)
    stamp = os.path.join(CACHE, "stamps", iid + ".txt")
    src_url = info.get("thumburl") or info["url"]
    if not (os.path.exists(dst) and os.path.exists(stamp) and open(stamp).read() == title):
        src = get_file(src_url)
        resize(src, dst)
        with open(stamp, "w") as f:
            f.write(title)
    author = strip(meta.get("Artist", {}).get("value"))
    credit_src = strip(meta.get("Credit", {}).get("value"))
    if "wellcome" in title.lower() or "wellcome" in credit_src.lower():
        author = (author + ", " if author and "wellcome" not in author.lower() else author) or ""
        if "wellcome" not in author.lower():
            author = (author + "Wellcome Collection").strip()
    author = re.sub(r"^(.+?)\s+\1$", r"\1", author)          # "Unknown author Unknown author"
    if not author or author.lower().startswith("unknown"):
        author = "Unknown author"
    author = re.sub(r"\s*\(?\s*(talk|contribs)\s*\)?", "", author)
    author = re.sub(r"^(?:[a-z]{2,3}:)?User:", "", author)
    if len(author) > 140:
        author = author[:137].rsplit(" ", 1)[0] + "…"
    page = "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_"), safe=":/(),'")
    if work and author != "Unknown author" and author.lower() not in work.lower():
        who = "%s (%s)" % (work, author)
    else:
        who = work or author
    credit = "%s. Wikimedia Commons, %s." % (who.rstrip("."), short)
    return {"file": "data/img/%s.jpg" % iid, "title": title, "page": page, "author": author,
            "licence": short, "licence_url": lurl, "credit": credit, "kind": kind, "work": work,
            "source_url": info["url"].split("?")[0]}


def build_item(r, qid, ent, tq, tent, taxon, image):
    def wp(e, site, lang):
        t = e.get("sitelinks", {}).get(site, {}).get("title")
        return ("https://%s.wikipedia.org/wiki/%s" % (lang, urllib.parse.quote(t.replace(" ", "_"), safe=":/(),'"))) if t else None
    links = []
    add = lambda lab, url: url and not any(l["url"] == url for l in links) and links.append({"label": lab, "url": url})
    if qid:
        add("Wikidata", "https://www.wikidata.org/wiki/" + qid)
    if tq and tq != qid:
        add("Wikidata (species)", "https://www.wikidata.org/wiki/" + tq)
    if image:
        add("Wikimedia Commons (image)", image["page"])
    for e in (ent, tent):
        add("Wikipedia (it)", wp(e, "itwiki", "it"))
    for e in (ent, tent):
        add("Wikipedia (en)", wp(e, "enwiki", "en"))
    for e in (ent, tent):
        c = first(e, "P373")
        if c:
            add("Commons category", "https://commons.wikimedia.org/wiki/Category:" + urllib.parse.quote(c.replace(" ", "_")))
            break
    for e in (tent, ent):
        v = first(e, "P846")
        if v:
            add("GBIF", "https://www.gbif.org/species/" + v)
            break
    for e in (tent, ent):
        v = first(e, "P5037")
        if v:
            add("POWO (Kew)", "https://powo.science.kew.org/taxon/" + v)
            break
    for e in (tent, ent):
        v = first(e, "P961")
        if v:
            add("IPNI", "https://www.ipni.org/n/" + v)
            break
    for e in (ent, tent):
        v = first(e, "P3365")
        if v:
            add("Treccani", "https://www.treccani.it/enciclopedia/" + v)
            break
    if taxon and " " in taxon:
        add("Biodiversity Heritage Library", "https://www.biodiversitylibrary.org/name/" + taxon.replace(" ", "_"))

    names_it = []
    for e in (ent, tent):
        for v in [label(e, "it")] + [a["value"] for a in e.get("aliases", {}).get("it", [])]:
            if v and v.lower() != r["it"].lower() and v.lower() != (taxon or "").lower() \
                    and v.lower() not in [n.lower() for n in names_it]:
                names_it.append(v)
    return {
        "id": r["id"], "qid": qid or None, "it": r["it"], "la": r["la"], "en": r["en"],
        "taxon": taxon or None, "taxon_qid": tq or None, "kind": r["kind"],
        "labels": {"it": label(ent, "it"), "la": label(ent, "la"), "en": label(ent, "en")},
        "description": {"it": desc(ent, "it") or desc(tent, "it"), "en": desc(ent, "en") or desc(tent, "en")},
        "aliases_it": names_it,
        "links": links,
        "image": image,
    }


def write_credits(items, built):
    lines = ["# Image credits", "",
             "Spezieria's ingredient cards (built %s by `tools/build-data.py`). Every image comes from "
             "[Wikimedia Commons](https://commons.wikimedia.org/) and is in the public domain, under CC0, "
             "or under a Creative Commons Attribution (CC BY) licence, which requires the credit below. "
             "No share-alike (CC BY-SA), GFDL, non-commercial or no-derivatives file is used. The images "
             "are reduced copies (%d px on the long side); follow each link for the original and its "
             "full licence statement. The card texts come from [Wikidata](https://www.wikidata.org/) (CC0)."
             % (built, MAX_SIDE), ""]
    for it in items:
        im = it["image"]
        if not im:
            lines.append("- **%s** (`%s`): no image (no public-domain, CC0 or CC BY file found)." % (it["it"], it["id"]))
            continue
        lines.append("- **%s** (`%s`): [%s](%s). %s Licence: [%s](%s)." % (
            it["it"], it["id"], im["title"][5:], im["page"], im["credit"], im["licence"], im["licence_url"]))
    with open(os.path.join(DATA, "CREDITS.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")


def report(items):
    from collections import Counter
    n = len(items)
    kinds = Counter(it["image"]["kind"] if it["image"] else "none" for it in items)
    lic = Counter(it["image"]["licence"] for it in items if it["image"])
    size = sum(os.path.getsize(os.path.join(IMG, f)) for f in os.listdir(IMG) if f.endswith(".jpg"))
    nq = sum(1 for it in items if it["qid"])
    none = [it["id"] for it in items if not it["image"]]
    print("items %d, with QID %d" % (n, nq))
    print("images by kind:", dict(kinds))
    print("images by licence:", dict(lic))
    print("image bytes: %d (%.1f MB)" % (size, size / 1e6))
    print("no image:", " ".join(none))
    # refresh the counts block of DATA.md, leaving the rest of the file alone
    path = os.path.join(ROOT, "DATA.md")
    if not os.path.exists(path):
        return
    nimg = n - len(none)
    block = [
        "<!-- counts: written by tools/build-data.py -->",
        "| | |", "|---|---:|",
        "| ingredients | %d |" % n,
        "| with a Wikidata item | %d |" % nq,
        "| with a taxon name | %d |" % sum(1 for it in items if it["taxon"]),
        "| with an image | %d |" % nimg,
        "| · Renaissance woodcuts (and 15th-century printed herbals) | %d |" % kinds.get("woodcut", 0),
        "| · illustrations (manuscript herbals, later botanical plates) | %d |" % kinds.get("illustration", 0),
        "| · photographs | %d |" % kinds.get("photo", 0),
        "| without an image | %d |" % len(none),
    ]
    for k, v in sorted(lic.items(), key=lambda kv: -kv[1]):
        block.append("| images under %s | %d |" % (k, v))
    block.append("| image files, total | %.1f MB (%.0f KB on average) |" % (size / 1e6, size / 1e3 / max(nimg, 1)))
    if none:
        block.append("")
        block.append("Without an image: %s." % ", ".join("`%s`" % i for i in none))
    block.append("<!-- /counts -->")
    with open(path, encoding="utf-8") as f:
        text = f.read()
    new = re.sub(r"<!-- counts:.*?<!-- /counts -->", lambda m: "\n".join(block), text, flags=re.S)
    if new != text:
        with open(path, "w", encoding="utf-8") as f:
            f.write(new)


if __name__ == "__main__":
    main()
