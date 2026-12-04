# Store art and text

What Spezieria's store pages use, on Wavedash and on itch.io. None of it is part of the game's
builds (`tools/assemble.sh` copies only the game's own folders).

| File | Size | What it shows |
|---|---|---|
| `cover.png` | 1920 × 1080 (16:9) | The cover: the title, its only words, on a wooden plaque in the shop: shelves of majolica albarelli (blank labels), the arch onto a Bolognese portico, the counter with a bronze mortar and the scales. |
| `itch-cover.png` | 630 × 500 | The same, closer. |
| `itch-banner.png` | 1920 × 600 (960 × 300 at 2×) | The page banner: the title over the shelves and the portico. `itch-banner-960.png` is the same at 960 × 300. |
| `preview.webm` | 1280 × 720, about 25 s, VP8, no sound | The title; a shop in 1574 (the year of the theriac) run by the game's own bot for a few days; a morning in the laboratory, the theriac made in public before the College; the shop open, customers at the counter, one served with the square of qualities; a simple's card. |
| `screenshot-1-title.png` | 1920 × 1080 | The title: the portico, the three games, the warning that this is history, not medical advice. |
| `screenshot-2-shop.png` | 1920 × 1080 | The shop open: the shelves of albarelli, the stuffed crocodile, customers at the counter (Vecellio's woodcuts), what they say. |
| `screenshot-3-consult.png` | 1920 × 1080 | A customer with a physician's prescription: the humoral reading, the square of qualities with the remedies on the shelves, the choice. |
| `screenshot-4-laboratory.png` | 1920 × 1080 | The laboratory: the techniques, the theriac loaded from the antidotary (Antidotarium Bononiense, 1615, pp. 88–91), what is missing, the woodcut of the technique. |
| `screenshot-5-card.png` | 1920 × 1080 | A simple's card: mandrake, a poison, with its qualities, virtues, where it is found, the recipes it is in, its references. |
| `screenshot-6-phone.png` | 1920 × 1080 | Three phone screens (390 × 844 at 2×, touch): the shop open, a customer, the laboratory. |
| `listing.md` | | The store text in Italian and English: title, tagline, short and long description, credits and licence, and the classification for each store. |

## Where each goes

**Wavedash** (Developer Portal, the game's page): cover art `cover.png`; preview video
`preview.webm` (16:9); screenshots `screenshot-1-title.png` to `screenshot-6-phone.png`, in that
order; description, genre and tags from `listing.md`.

**itch.io** (Edit game): cover image `itch-cover.png`; banner (Edit theme → Banner image)
`itch-banner.png`; the screenshots; the trailer only as a YouTube or Vimeo link, so `preview.webm`
would have to be uploaded there first; the long description and the credits; the classification
from `listing.md`; the HTML5 build pushed by `tools/itch.sh` (`sirmmo/spezieria:html5`), marked
"This file will be played in the browser"; embed options: viewport 1280 × 720, "Fullscreen button"
on, "Mobile friendly" on, "Automatically start on page load" off.

## How they were made

From the game served locally, with Playwright (Chromium) in Docker,
`mcr.microsoft.com/playwright:v1.49.1-noble`:

```sh
python3 -m http.server 8770 --bind 127.0.0.1 &      # from the repository's root
docker run --rm --network host -v $PWD:/w -w /w mcr.microsoft.com/playwright:v1.49.1-noble sh -c '
  npm i --no-save playwright@1.49.1 >/dev/null &&
  node tools/store/render-art.mjs http://127.0.0.1:8770/ store . &&   # the covers, the banner and the app icons
  node tools/store/stills.mjs http://127.0.0.1:8770/ store &&         # the screenshots (and the phone screens)
  node tools/store/video.mjs http://127.0.0.1:8770/ store/preview.webm'
convert store/phone-a.png store/phone-b.png store/phone-c.png ... # the phone triptych, see below
```

- The covers are drawn by `tools/store/scene.html` from the game's own albarello painter
  (`js/art.js`), with the title in IM Fell English SC: nothing on them is text but the title.
- The app's icons (`icons/`) are an albarello on walnut, `tools/store/icon.html`.
- The screenshots and the video drive the game through `window.__spezieria`, with the simulator's
  expert bot (`js/bot.js`) playing the days before, on the seeds `demo-0`, `demo-1` and `demo-video`.
- The phone triptych: the three 780 × 1688 screens scaled to 1000 px high and set side by side on
  walnut, 1920 × 1080 (ImageMagick).
