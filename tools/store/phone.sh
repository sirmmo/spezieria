#!/bin/sh
# The phone triptych for the stores: store/phone-a.png, -b and -c (390 × 844 at 2×, from
# tools/store/stills.mjs) scaled to 1000 px high and set side by side on walnut, 1920 × 1080.
set -e
cd "$(dirname "$0")/../.."
convert -size 1920x1080 xc:'#3a2416' \
  \( store/phone-a.png -resize x1000 \) -geometry +118+40 -composite \
  \( store/phone-b.png -resize x1000 \) -geometry +729+40 -composite \
  \( store/phone-c.png -resize x1000 \) -geometry +1340+40 -composite \
  store/screenshot-6-phone.png
echo store/screenshot-6-phone.png
