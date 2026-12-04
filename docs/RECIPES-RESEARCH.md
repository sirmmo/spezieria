# Spezieria recipes: research notes

File: `recipes.json` (51 recipes, same folder). Every recipe is a named formula read in a digitised period book. Links point to the exact archive.org leaf (`/page/nN`).

## Sources opened

| Source | Copy used | Used for |
|---|---|---|
| **Antidotarium Bononiense**, Collegio dei Medici, Bologna, V. Benatius, **1615** (approvals dated 1606 and 1615) | https://archive.org/details/BIUSante_pharma_res011035 (BIU Santé). Printed page = leaf − 108 (checked on page images of pp. 56, 88 and 136) | 42 recipes (main source) |
| Antidotarii Bononiensis epitome, Bologna, G. Rossi, **1574** | https://amshistorica.unibo.it/128 (handle 20.500.14008/78712). **Could not be opened**: the viewer and downloads are behind an AWS bot check. Also listed on Europeana/Manuscriptorium (Prague copy, NKCR). | not used; cited in every edition_note |
| Ricettario Fiorentino text, Venice, Valgrisi, **1556** ("Ricettario utilissimo...") | https://archive.org/details/hin-wel-all-00000666-001 (Wellcome) | main source for diachylon; `other_sources` for 17 others (heading + first ingredients seen in OCR) |
| Ricettario fiorentino di nuovo illustrato, Florence, **1597** | https://archive.org/details/hin-wel-all-00000667-001 | consulted for its distillation chapter only; not cited |
| P. A. Mattioli, *Discorsi*, Venice, Valgrisi, **1568** | https://archive.org/details/gri_33125014246561 | acqua vite, quinta essenza (p. 1382), the distillation treatise, and an index mention of cinnamon water |
| G. Fracastoro, *De contagione*, Venice, Giunta, **1546** | https://archive.org/details/bub_gb_VDVxfA1py5QC | diascordium (f. 98r, read on the page image) |
| Mesue, *Opera*, ed. Costa, Venice, Giunta, **1568** | https://archive.org/details/BIUSante_pharma_res005373 | diacodion (other_source) |
| J. J. Wecker, *Antidotarium speciale*, Basel | https://archive.org/details/antidotariumspe00weckgoog | distilled waters (cinnamon, wormwood, plantain, betony) and rose vinegar. IA dates the copy 1574, but its dedication is by Wecker's widow, so the printing is after 1586 (probably 1588). |

Also found but not used: Cordus, *Dispensatorium* (1553: `bub_gb_-Y8JIN31X8oC`); *Luminare maius* (1561: `BIUSante_pharma_res005020x01`); *Compendium aromatariorum* (1488: `compendiumaroma00ferrgoog`); Bologna 1750 (`BIUSante_pharma_006432`).

## How far each recipe is verified

- **All 51 formulas** were read in the OCR text of the cited page. Page images were also checked for theriac, alkermes, hiera picra, diascordium and acqua vite.
- **Quantities:** in the Bologna 1615 OCR, the brace groupings ("an. drach. ...") are often garbled. Where the grouping could not be read, `original_ingredients` says so (for example theriac, mithridate, aurea alexandrina, requies, gemmis, diarrhodon). For the game parts I kept only the quantities I could read; I did not fill gaps from memory.
- **Uses that are secondhand (not read in the source):** diachylon and aceto_rosato. The passages I read give only how to make them, and the uses text says so.
- **Public composition:** theriaca and mithridatium are marked `public: true`. The viper troches are also `public: true`, because they were made for the theriac. This rests on secondhand knowledge (public compounding in Bologna and Venice, and the 1574 Aldrovandi theriac dispute). It is not stated in the pages I read.
- **Dates:** only 7 recipes have a pre-1580 source as their *main* source:
  - diascordio (1546)
  - acqua_vite and quinta_essenza (1568)
  - diachylon (1556)
  - the five Wecker recipes, which are late 16th century (see the dating note above)

  The Bologna recipes come from the 1615 edition. For 17 of them, the 1556 Ricettario confirms that the formula existed before 1570.

## Ingredients missing from `ingredients.csv`

Essential ones (the recipe is not really playable without them):

| it | la | en | taxon / substance | needed by |
|---|---|---|---|---|
| Sugna di porco | Axungia porcina | Pork lard | *Sus scrofa domesticus* | unguento_rosato, populeon |
| Occhi di pioppo | Oculi populi | Black-poplar buds | *Populus nigra* | populeon |
| Scordio | Scordium | Water germander | *Teucrium scordium* | diascordio (and theriac, mithridate) |
| Scilla | Scilla / Squilla | Sea squill | *Drimia maritima* (Urginea maritima) | ossimele_scillitico, theriac (squill troches) |
| More di gelso | Mora celsi | Black mulberry | *Morus nigra* | diamoron |
| Prugne damaschine | Pruna damascena | Damson prunes | *Prunus domestica* subsp. *insititia* | diaprunis (also hamech) |
| Datteri | Dactyli / Phoenices | Dates | *Phoenix dactylifera* | diafenicon (also lohoch_sano) |
| Turbit | Turbith | Turpeth root | *Operculina turpethum* | diafenicon, benedetta, pillole_cocchie |
| Seta cremisi | Sericum chermes infectum | Kermes-dyed raw silk | *Bombyx mori* silk | alkermes (the game uses kermes grain instead) |
| Lapislazzuli | Lapis lazuli / cyaneus | Lapis lazuli | lazurite rock | alkermes |
| Aneto | Anethum | Dill | *Anethum graveolens* | trocisci_vipera, diachylon magnum |
| Pane biscotto | Panis triticeus | Wheat bread or flour | *Triticum aestivum* | trocisci_vipera |

Secondary ones (dropped in the simplifications):

- **Gems:** smeraldo/smaragdus (emerald), zaffiro (sapphire), topazio, rubino, granato (garnet).
- **Animal and mineral:** avorio/ebur (ivory), argento in foglia (silver leaf), spodio (burnt ivory), electrum (amber).
- **Plant drugs:**
  - mirabolani (*Terminalia chebula*, *T. bellirica*, *Phyllanthus emblica*)
  - fumosterno (*Fumaria officinalis*)
  - epitimo (*Cuscuta epithymum*)
  - esula (*Euphorbia esula*)
  - ermodattili (*Colchicum* / *Hermodactylus*)
  - stecade (*Lavandula stoechas*; distinct from spigo)
  - piretro (*Anacyclus pyrethrum*)
  - euforbio (*Euphorbia resinifera*)
  - asaro (*Asarum europaeum*)
  - xilobalsamo (*Commiphora gileadensis*)
  - doronico, been (behen)
  - macis (mace; could map to noce_moscata)
  - gomma arabica (*Acacia senegal*), dragante (tragacanth, *Astragalus*)
  - psillio (*Plantago afra*)
  - giuggiole (*Ziziphus jujuba*), sebesten (*Cordia myxa*), fichi secchi (*Ficus carica*), pinoli (*Pinus pinea*)
  - more di rovo (*Rubus fruticosus*)
- **Other bases:** sapa (boiled must), siero di capra (goat whey), penidi (barley sugar; treated as sugar), colla di pesce (isinglass), olio omphacino (unripe-olive oil; treated as olive oil).

## Doubts

- I could not see the 1574 text. The 1615 formulas are presumably close to it, but later editions were revised ("diligenter emendatum et auctum").
- Diamoron is unplayable until mulberry is added. Ossimele scillitico needs squill. Populeon and unguento rosato need lard and poplar buds.
- In populeon, "Solatrum" most likely means *Solanum nigrum*. The game's `solatro` is *Atropa belladonna*.
- The scanned Wecker copy is a posthumous printing (after 1586), not the 1574 edition its IA record gives.
