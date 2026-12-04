# The data

Spezieria's ingredients are the simples and compounds a Bolognese apothecary kept on his shelves
around 1570: 148 of them, herbs, roots, seeds, gums, spices, animal parts, earths and minerals,
each under the name his jars and his *ricettario* gave it, with its pharmacy Latin, its English
name and, for plants and animals, its modern scientific name. Every one is a card in the game, and
every card says where its facts and its picture come from: its **Wikidata** item, its Wikipedia
articles, the biodiversity databases that name the species, and an image from **Wikimedia
Commons**, preferably a woodcut from a printed herbal of the apothecary's century or the one before, in the public
domain or under a licence that only asks for a credit. This file says what the dataset holds,
where each part comes from, under which licence, and how to rebuild it.

## Licences

- **The metadata** (labels, descriptions, Italian aliases, taxon names, identifiers, links) comes
  from [Wikidata](https://www.wikidata.org/), whose data is released under
  [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Our own part (the list of
  ingredients, their Italian, Latin and English names, their kinds, the choice of items and
  images) is released under CC0 as well. You may use `data/ingredients.json` for anything, without
  asking.
- **The images** (`data/img/<id>.jpg`, reduced copies of 480 px on the long side) come from
  Wikimedia Commons, and each keeps the licence its file page states, in `image.licence`:
  - `Public domain`: old woodcuts, manuscripts and plates whose Commons page carries a
    public-domain tag (PD-old, PD-art, PD-US and the like), and photographs their authors placed in
    the public domain;
  - `CC0`;
  - `CC BY` (any version): free to use **with the credit** given in `image.credit` and in
    `data/CREDITS.md`, with a link to the licence (`image.licence_url`).

  **Nothing else is used.** Files under CC BY-SA (any version), GFDL, non-commercial (NC) or
  no-derivatives (ND) licences, or fair use, are refused by the builder, as is a file that carries a
  public-domain tag *and* a share-alike or GFDL licence alongside (usually a photograph of an old
  object, whose photographer keeps rights in the photograph). An ingredient with no allowed image
  has `image: null`, and the game draws a placeholder.
- **The code** (`tools/build-data.py`) is under the game's licence.

## Sources

| Source | What is taken |
|---|---|
| [Wikidata](https://www.wikidata.org/) (API `wbgetentities`, `wbsearchentities`, and the [Query Service](https://query.wikidata.org/)) | the item of each ingredient; labels in Italian, Latin and English; descriptions in Italian and English; Italian aliases; taxon name (P225); Commons category (P373); image (P18); GBIF (P846), POWO (P5037), IPNI (P961) and Treccani (P3365) identifiers; the Italian and English Wikipedia articles |
| [Wikimedia Commons](https://commons.wikimedia.org/) (API search and `imageinfo` with `extmetadata`) | the image, its author, its credit and its licence, read from the file page itself |
| The herbals on Commons | the woodcuts and miniatures themselves, scanned by the libraries that hold the books: Leonhart Fuchs (*De historia stirpium*, 1542; *New Kreüterbuch*, 1543), Pietro Andrea Mattioli (*Commentarii* and *Discorsi*, 1554–1572, and the Czech *Herbář* of 1562), Otto Brunfels, Hieronymus Bock, Eucharius Rösslin's *Kreutterbuch* (1533), the *Gart der Gesundheit* (Mainz 1485) and the *Hortus sanitatis* (Mainz 1491), Hieronymus Brunschwig's book of distillation (1500); the manuscript *Tractatus de herbis* (British Library, Sloane 4016 and Egerton 747), the Lombard *Historia plantarum* (Biblioteca Casanatense, ms. 459) and *Tacuinum sanitatis* (Casanatense, ms. 4182); Köhler's *Medizinal-Pflanzen* (1887) and a few other plates where nothing older was found. Many of the Fuchs and Brunfels scans are the Wellcome Collection's, under CC BY 4.0 |
| [Biodiversity Heritage Library](https://www.biodiversitylibrary.org/) | a link to its name search for each species (no data is copied) |
| [Erbario di Ulisse Aldrovandi](https://botanica.sma.unibo.it/aldrovandi/), Sistema Museale di Ateneo, Università di Bologna | one dataset-level link (see *Aldrovandi's herbarium* below) |

The builder asks politely: one request at a time with a pause of a second between requests, any
`Retry-After` obeyed and `maxlag` set on the Wikimedia APIs, a User-Agent that names the tool and
nobody (`spezieria-dataset-builder/0.1 (game dataset; https://github.com/sirmmo/spezieria)`), and
every response kept in a cache (`data/cache/`, not in the repository), so a rerun asks for nothing
it already has.

## Files

| File | |
|---|---|
| `data/seed/ingredients.csv` | the 148 ingredients: `id`, `it`, `la`, `en`, `kind`, `taxon` (plants and animals), `wd_hint` (a search label for minerals and products) |
| `data/seed/wikidata.csv` | `id,qid,how`: the pinned Wikidata item of each ingredient and how it was found (`taxon P225: …`, `search: …`, or `manual: …` for a correction by hand) |
| `data/seed/taxa.csv` | `taxon,qid`: the pinned Wikidata item of each taxon name |
| `data/seed/images.csv` | `id,file,kind,work,note`: images chosen or refused by hand (`file` a Commons title, or `none`) |
| `data/seed/images-auto.csv` | `id,file,score`: the image the builder chose for every other ingredient, pinned so a rerun keeps it |
| `data/ingredients.json` | **the dataset**: `{ built, source, licence, links, items }`, one item per line |
| `data/img/<id>.jpg` | the image of each ingredient that has one, 480 px on the long side, JPEG quality 80 |
| `data/CREDITS.md` | one line per ingredient: the Commons file, its full credit and its licence, with links |
| `tools/build-data.py` | the builder |

## Fields

Each item of `items`:

| Field | |
|---|---|
| `id` | the ingredient's id, as in the seed (stable: the game's rules refer to it) |
| `qid` | its Wikidata item. For a plant or an animal it is the species (found by its taxon name, P225, preferring the item of rank species); for a mineral or a product (wine, honey, opium, musk) the substance; for olive oil, raisins and sugar the product, with the source species in `taxon_qid` |
| `it`, `la`, `en` | the names the game uses: the apothecary's Italian, the pharmacy Latin of the jars, and English (from the seed, not from Wikidata) |
| `taxon`, `taxon_qid` | the scientific name of the plant or animal, and its Wikidata item; `null` for minerals and most products |
| `kind` | the seed's kind: `fiore`, `erba`, `radice`, `seme`, `frutto`, `spezia`, `resina`, `legno`, `animale`, `minerale`, `base`, `altro` |
| `labels` | `{it, la, en}`: the Wikidata item's own labels (empty when Wikidata has none) |
| `description` | `{it, en}`: Wikidata's short descriptions (of the species when a product's own item has none) |
| `aliases_it` | other Italian names, from the item's Italian label and aliases (and the species' for a product), without the game's own name and the scientific name |
| `links` | `[ {label, url} ]`, in this order when present: Wikidata, Wikidata (species), Wikimedia Commons (image), Wikipedia (it), Wikipedia (en), Commons category, GBIF, POWO (Kew), IPNI, Treccani, Biodiversity Heritage Library (a name search, for every binomial) |
| `image` | `null`, or `{ file, title, page, author, licence, licence_url, credit, kind, work, source_url }`: the local file; the Commons file title and page; the author as Commons gives it (`Unknown author` when it gives none; `Wellcome Collection` for the Wellcome Library's scans); the licence (`Public domain`, `CC0`, `CC BY 4.0`…) and its URL; a credit line ready to print; `kind` (`woodcut`, `illustration` or `photo`); `work` (e.g. `Leonhart Fuchs, De historia stirpium, Basel 1542`, empty for photographs); and the URL the copy was made from |

At the top level, `links` holds the links that belong to the whole dataset (Aldrovandi's
herbarium).

## How the images were chosen

For every ingredient the builder looks on Commons in the species' category and its subcategories
(`deepcat:`), in its *botanical illustrations* and *in art* subcategories, among files whose
structured data says they depict the species (`haswbstatement:P180=Q…`), among files that name the
species in their title, and at the item's own image (P18). It reads every candidate's licence from
the file page (`extmetadata`: `License`, `LicenseShortName`, `Artist`, `Credit`, `UsageTerms` and
the licence categories), drops what is not allowed, and ranks the rest:

1. **Woodcuts of the apothecary's century and the one before**: Mattioli's *Commentarii* and *Discorsi* on
   Dioscorides, Fuchs's *De historia stirpium* (1542) and *New Kreüterbuch* (1543), Brunfels's
   *Herbarum vivae eicones* (1530), Bock's *Kreütterbuch*, Camerarius, Dodoens, L'Obel, Gesner's
   *Historia animalium* for animals; then the printed herbals of the century before, the *Gart der
   Gesundheit* (1485) and the *Hortus sanitatis* (1491), whose chapters on stones, earths and
   animal simples give the minerals (quicksilver, gold, white lead, Armenian bole, sealed earth,
   salt) and the animal drugs their pictures. `kind: "woodcut"`.
2. **Manuscript herbals**: the *Tractatus de herbis* (British Library, Sloane MS 4016, Lombardy
   c. 1440, and Egerton MS 747, c. 1300), the Lombard *Historia plantarum* of the Casanatense, the
   *Tacuinum sanitatis*, whose shop scenes show the wine, honey, sugar, vinegar and pork of the
   cards. `kind: "illustration"`.
3. **Later botanical plates**: Köhler's *Medizinal-Pflanzen* (1887), Woodville's *Medical Botany*,
   Bentley and Trimen, Blackwell, Besler and others. `kind: "illustration"`.
4. **Photographs**, for the minerals and substances that no old picture shows well (stibnite,
   litharge, copper vitriol, verdigris, corrosive sublimate, beeswax). `kind: "photo"`.

Whole text pages with small cuts (the *Grant Herbier* and the scanned pages of Dodoens or Mattioli
that do not name their plant) rank below the later plates, and a candidate found only by a text
search must name the species in its title or categories.

The choice was then checked by eye on contact sheets of every image and corrected by hand (64 rows
of `data/seed/images.csv`, each with a note) where the builder picked another plant, a text page,
or something with only a word in common: a passionflower for spearmint, a butterfly for the nettle
(its German name is *Kleiner Fuchs*), a bock-beer poster for barley, a mountain for sulphur, chilli
for black pepper (Fuchs's *Indianischer Pfeffer* is a capsicum).

## Links

Every card links its Wikidata item, the Commons page of its image, its Italian and English
Wikipedia articles, its Commons category, and for species GBIF, POWO and IPNI (plants) when
Wikidata has their identifiers, Treccani when it has one, and a
[Biodiversity Heritage Library](https://www.biodiversitylibrary.org/) name search
(`https://www.biodiversitylibrary.org/name/Genus_species`), which lists the old books and journals
that name the species, many with plates.

### Aldrovandi's herbarium

Ulisse Aldrovandi (1522–1605) founded Bologna's botanic garden in 1568, at the time of the game,
and his herbarium, about 5,000 specimens in 15 volumes begun around 1551, is one of the oldest
that survive. The University of Bologna's Sistema Museale di Ateneo has put the whole of it
online: <https://botanica.sma.unibo.it/aldrovandi/> (the collection page is
<https://sma.unibo.it/en/the-university-museum-network/botanic-garden-and-herbarium/collections/ulisse-aldrovandi-herbarium>).
The viewer is an interactive application without stable per-species addresses, so the dataset
holds the link **once, at the top level** (`links` in `ingredients.json`), not on each card. The
Biblioteca Universitaria di Bologna's [Aldrovandi 500](https://bub.unibo.it/it/bub-digitale/aldrovandi-500)
pages gather his manuscripts and the studies of the herbarium.

## Counts

<!-- counts: written by tools/build-data.py -->
| | |
|---|---:|
| ingredients | 148 |
| with a Wikidata item | 148 |
| with a taxon name | 121 |
| with an image | 147 |
| · Renaissance woodcuts (and 15th-century printed herbals) | 87 |
| · illustrations (manuscript herbals, later botanical plates) | 54 |
| · photographs | 6 |
| without an image | 1 |
| images under Public domain | 132 |
| images under CC BY 4.0 | 12 |
| images under CC0 | 2 |
| images under CC BY 2.5 | 1 |
| image files, total | 5.3 MB (36 KB on average) |

Without an image: `giacinto`.
<!-- /counts -->

## Rebuilding

```sh
python3 tools/build-data.py                    # build or update everything (Python 3.8+, standard library)
python3 tools/build-data.py --offline          # use only data/cache/; fail on anything not cached
python3 tools/build-data.py --refresh-images   # choose again every image not pinned by hand
```

The builder is **incremental**: the Wikidata items are pinned in `data/seed/wikidata.csv` and
`taxa.csv`, the images in `images.csv` (by hand) and `images-auto.csv` (by the builder), and every
API response and downloaded file is kept in `data/cache/`. A rerun with the cache asks the network
for nothing (a rerun takes under a second); without it, a full build takes about an hour, most of
it waiting politely on Commons search. To add an ingredient, add its row
to `data/seed/ingredients.csv` and run the builder: it resolves only what is not pinned. To correct
a match, write `manual: <why>` in the `how` column of `wikidata.csv` with the right QID; to change
an image, add a row to `images.csv` (and delete `data/img/<id>.jpg` if you want it remade at once).
The counts above are rewritten by the builder on every run; the rest of this file is not touched.

**Resizing.** The images are reduced with [Pillow](https://python-pillow.org/) when it is
installed (`python3 -c "from PIL import Image"`); otherwise with ImageMagick's `convert`
(`-resize 480x480> -strip -quality 80`), which is what built the current files; otherwise inside
Docker (`docker run --rm python:3.12-slim`, with `pip install pillow`), which the builder does by
itself when neither of the others is available.

## Checks and doubts

- Wikidata's search put the wrong item first for many plain words (a surname for *honey*, *musk*,
  *raisin*; a record label for *opium* and *mercury*; *alumnus* for *alum*; a painting for *lead
  white*; a microkernel for *zircon*); all were corrected by hand (`manual:` in `wikidata.csv`), and
  every item was then checked against its labels and descriptions.
- Two taxon names are spelled differently in Wikidata: *Atropa bella-donna* and *Iris × germanica*.
- *sugna* (lard) first resolved to a surname; it is Q72827, lard.
- For a few products the item is the source species, as the seed's taxon says: *manna* is the
  manna ash (*Fraxinus ornus*), the resins are their trees (myrrh, frankincense, mastic, storax…),
  the spices their plants, *corno di cervo* the red deer, *carne di vipera* the asp viper. Olive
  oil, raisins, sugar and opium have their own items, with the species in `taxon_qid`.
- Many taxon items now keep their names only in Wikidata's multilingual (`mul`) label; `labels.la`
  and `labels.en` fall back to it, so for a species they often read as its scientific name.
- *Giacinto* has no image: every photograph of zircon or jacinth found on Commons is CC BY-SA, and
  no old picture of the stone was found. `Beeswax.jpg` (for *cera*) is offered under GFDL *or* CC BY
  2.5; it is used under CC BY 2.5.
- The *giacinto* of the apothecaries is the jacinth, the reddish gem variety of zircon (Q2659217);
  *vetriolo* is taken as blue vitriol, copper(II) sulfate, as the seed says, though the shops also
  sold green (iron) vitriol; *zucchero* is sucrose; *terra sigillata* is the Lemnian earth, not the
  Roman pottery of the same name.
- A manuscript folio or a herbal page may show more than one plant; the card's image is the page
  as Commons has it.

## Game data

The dataset above is facts about the simples. What the game makes of them is in two hand-kept
tables and one compiled file, all CC0, turned into the ruleset by `python3 tools/build-game.py`:

- **`data/seed/qualities.csv`**: for each simple its Galenic qualities (`caldo`: −4 cold … 4 hot;
  `secco`: −4 moist … 4 dry, in degrees), its virtues (`purga`, `pettorale`, `cordiale`,
  `sonnifero`, `astringente`, `vulnerario`, `alessifarmaco`, `stomatico`, `diuretico`, `vermifugo`,
  `emolliente`, and `rarita` for the collector's rarities, each 0.5–4), its toxicity per dose
  (0–4, against a customer's tolerance of 0.4 for a child to 1.2), whether it is a poison to be kept
  locked, how many game days it keeps (0: for ever), its price in soldi an ounce, where it is found
  (`colli`, `pianura`, `appennino`, `orto`, `mercato`, `venezia`) and in which seasons it is
  gathered (`p`, `e`, `a`, `i`).
  **These are the game's, not quotations.** The degrees follow the Galenic tradition as Mattioli's
  commentaries and the antidotaries repeat it (cinnamon hot and dry in the third degree, ginger hot
  in the third and moist in the first, opium cold in the fourth, roses cold and dry), simplified to
  two axes and whole or half degrees; where the tradition disagrees, or is silent (minerals, some
  exotic drugs), the value is an estimate. The virtues group the period's *facultates* into eleven
  for play. Toxicity is set from modern knowledge, on the side of caution (aristolochia, harmless
  to the period, is mildly toxic here; aconite, realgar and corrosive sublimate are deadly). Prices
  and keeping times are invented for the game's economy.
- **`data/recipes.json`**: the 49 recipes, compiled by `tools/curate-recipes.py` from research in
  digitised period books (see `docs/RECIPES-RESEARCH.md`). Each keeps its **source** (title,
  author, place, year, page, a link to the page, a note on the edition), other sources that confirm
  it, the **original ingredients** in the source's words, what the source says it is for, which
  toxic simples it holds, what was verified and how; and the **game's version**: the technique, two
  to eleven of its ingredients in parts that keep the source's proportions, the ailments a
  physician may prescribe it for, its price a dose, its strength (`bonus`), whether it is made in
  public, and the reputation it needs. Every simplification is written on the recipe (`simplified`,
  `game_note`). The book of record is the *Antidotarium Bononiense* in its 1615 Bologna edition
  (40 recipes), with the Florentine *Ricettario* (Venice, 1556), Mattioli's *Discorsi* (Venice,
  1568), Fracastoro (Venice, 1546) and Wecker's *Antidotarium speciale* (a Basel printing after
  1586).
- **`game/customers.inn`** (hand-written): the 21 ailments, each with the humoral reading the game
  gives it (a distemper on the two axes, the virtues it calls for), simplified so that the remedies
  the antidotary writes for it answer it; and the customers.

The period illustrations (customers, techniques, scenes, real albarelli) are a separate set,
`data/art.json` and `data/art/`, credited in `data/CREDITS-ART.md`: 36 images, public domain, CC0
or CC BY 4.0 (Rijksmuseum, The Met, Wellcome Collection, Wikimedia Commons).
