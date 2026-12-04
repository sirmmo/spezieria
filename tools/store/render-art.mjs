// Renders the store's art from tools/store/scene.html: the 1920 × 1080 cover (the title its only
// words), the 630 × 500 itch.io cover, the 1920 × 600 banner (960 × 300 at 2×), and the app icons.
//   node tools/store/render-art.mjs <base url of the repository> <out folder>
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://127.0.0.1:8851/';
const out = process.argv[3] || 'store';
const browser = await chromium.launch();
async function render(file, w, h, scale = 1, extra = '') {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
  await page.goto(`${base}tools/store/scene.html?w=${w}&h=${h}${extra}`);
  await page.waitForSelector('body[data-ready="1"]');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/${file}`, clip: { x: 0, y: 0, width: w, height: h } });
  await page.close();
}
await render('cover.png', 1920, 1080);
await render('itch-cover.png', 630, 500);
await render('itch-banner.png', 960, 300, 2);
await render('itch-banner-960.png', 960, 300, 1);
// The app's icons: an albarello on walnut.
const icon = await browser.newPage({ viewport: { width: 512, height: 512 } });
await icon.goto(`${base}tools/store/icon.html`);
await icon.waitForSelector('body[data-ready="1"]');
for (const [file, size, mask] of [['icons/icon-512.png', 512, 0], ['icons/icon-192.png', 192, 0], ['icons/apple-touch-icon.png', 180, 1], ['icons/maskable-512.png', 512, 1], ['icons/favicon-32.png', 32, 0]]) {
  await icon.setViewportSize({ width: size, height: size });
  await icon.evaluate(([s, m]) => window.draw(s, m), [size, mask]);
  await icon.screenshot({ path: `${process.argv[4] || '.'}/${file}`, omitBackground: true });
}
await browser.close();
