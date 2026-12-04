#!/bin/sh
# Assembles a build of Spezieria into a folder (for the site, Wavedash and itch.io alike):
#   sh tools/assemble.sh <folder>
# the page, its code, the engine (vendor/openinn: the WebAssembly and its licence), the ruleset
# (game/), the data (the ingredients and recipes with their references, their images and credits,
# the period illustrations), the fonts and icons, and the achievements (their list and the
# openachievements library). The service worker is not copied: the site adds it (Pages
# workflow); the platforms do without.
set -e
cd "$(dirname "$0")/.."
out=${1:?usage: sh tools/assemble.sh <folder>}
mkdir -p "$out/vendor/openinn" "$out/vendor/openachievements" "$out/data"
cp -r index.html style.css manifest.webmanifest achievements.json achievements-it.json icons js game fonts "$out/"
cp vendor/openinn/openinn.wasm vendor/openinn/LICENSE vendor/openinn/VERSION "$out/vendor/openinn/"
cp vendor/openachievements/openachievements.js vendor/openachievements/openachievements.wasm vendor/openachievements/LICENSE-MIT.txt vendor/openachievements/VERSION "$out/vendor/openachievements/"
cp data/ingredients.json data/recipes.json data/CREDITS.md "$out/data/"
cp -r data/img "$out/data/"
[ ! -f data/art.json ] || { cp data/art.json "$out/data/"; cp -r data/art "$out/data/"; }
[ ! -f data/CREDITS-ART.md ] || cp data/CREDITS-ART.md "$out/data/"
# Only the page's own code: the simulator and Node helpers are not needed in a browser.
rm -f "$out/js/node.js"
