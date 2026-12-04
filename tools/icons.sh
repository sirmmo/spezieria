#!/bin/sh
# Shrinks the few bought icons Spezieria uses into icons/ui/ (96 px, PNG). The packs themselves are
# never in this repository: they are the user's, bought on Humble Bundle, and live outside it
# (HUMBLE, default /srv/games/assets/humble). See icons/ui/README.md for the packs and licences.
#   sh tools/icons.sh
set -e
cd "$(dirname "$0")/.."
H=${HUMBLE:-/srv/games/assets/humble}
T="$H/medievaltechnologyandskillicons/PNG"          # Medieval Technology and Skill Icons
P="$H/potionicons_windows/potionicons"               # Potion Icons
M="$H/magicitems/magicitems/MagicItems_png/transparent"   # Magic Items
F="$H/foodiconpack/foodiconpack"                      # Food Icon Pack
out=icons/ui
mkdir -p "$out"
icon() { convert "$1" -resize 96x96 -strip -define png:compression-level=9 "$out/$2.png"; }
# name <- Medieval Technology and Skill Icons
for pair in Medicine_R:laboratorio Herbalism_R:erbe Spices_R:spezie Trade_R:bilancia Currency_R:soldi \
  Books_2_R:libri Learning_R:libro Calculus_R:ricetta Code_of_Laws_R:collegio Philosophy_R:medico \
  Foundry_R:fornello Potion_Making_R:alambicco Bottle_Making_R:bottiglie Irrigation_R:orto \
  First_Aid_R:bende Surgery_R:chirurgia Burial_R:sepoltura Candle_R:candela Astronomy_1_R:studio \
  Wagon_R:carro Leadership_R:corona Grinding_Stone_R:macina Mathematics_R:registro Dirt_Roads_R:strada \
  Treasury_R:tesoro Celebrations_R:festa Hygiene_R:secchio Optics_R:lente; do
  icon "$T/${pair%%:*}.png" "${pair##*:}"
done
# Potion Icons: the remedies' forms.
icon "$P/11.png" forma-acqua
icon "$P/24.png" forma-sciroppo
icon "$P/44.PNG" forma-elettuario
icon "$P/46.png" forma-decotto
icon "$P/addons/PotionIconsAdd_20.PNG" forma-unguento
# Magic Items: the mortar, the prescription, the antidotary, the unicorn's horn.
icon "$M/artifact_02_t.PNG" mortaio
icon "$M/scroll_11_t.png" prescrizione
icon "$M/book_12_t.png" antidotario
icon "$M/addons/addons_37_t.png" corno
# Food Icon Pack: powders.
icon "$F/spices.png" forma-polvere
ls "$out" | wc -l
du -sh "$out"
# Achievements' icons (128 px), from Medieval Technology and Skill Icons.
mkdir -p icons/achievements
for pair in First_Aid_R:prima-cura Medicine_R:cento-guariti Books_1_R:secondo-antidotario Learning_R:dieci-ricette \
  Potion_Making_R:teriaca Bottle_Making_R:mitridato Code_of_Laws_R:in-regola Trade_R:falso Trade_Routes_R:venezia \
  Dirt_Roads_R:appennino Irrigation_R:orto Optics_R:naturalia Foundry_R:lambicco Calculus_R:garzone Currency_R:carita \
  Philosophy_R:aldrovandi Surgery_R:tagliacozzi Hygiene_R:senza-danno Leadership_R:carriera; do
  convert "$T/${pair%%:*}.png" -resize 128x128 -strip -define png:compression-level=9 "icons/achievements/${pair##*:}.png"
done
ls icons/achievements | wc -l
