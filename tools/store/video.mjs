// The store's preview video (1280 × 720, about 25 s, no sound): the title, a morning in the
// laboratory, the public theriac, the shop open and a customer served, recorded with Playwright
// from the game served locally, driven through window.__spezieria and the simulator's bot.
//   node tools/store/video.mjs <base url> <out.webm>
import { chromium } from 'playwright';
import { copyFileSync, mkdtempSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const base = process.argv[2] || 'http://127.0.0.1:8851/';
const out = process.argv[3] || 'store/preview.webm';
const dir = mkdtempSync(join(tmpdir(), 'video-'));
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir, size: { width: 1280, height: 720 } } });
const page = await ctx.newPage();
const wait = (ms) => page.waitForTimeout(ms);
await page.goto(base);
await page.evaluate(() => { localStorage.clear(); localStorage.setItem('spezieria:prefs', JSON.stringify({ lang: 'it', speed: 0 })); });
await page.goto(base);
await page.waitForSelector('#title:not([hidden])');
await wait(2600);
await page.evaluate(async () => {
  const S = window.__spezieria;
  window.openachievements = null;
  S.startGame('teriaca', 'demo-video', null, 'Spezieria all\'insegna della Fenice');
  S.closeModal();
  S.setSpeed(0);
  const { makeBot } = await import('./js/bot.js');
  window.__bot = makeBot('esperto', S.game, 'demo-video');
  for (let d = 0; d < 3; d++) window.__bot.playDay();
  while (S.modalOpen()) S.closeModal();
  S.renderAll();
});
await wait(1500);
// A morning in the laboratory: the syrup of violets, then the theriac, before the College.
await page.evaluate(() => { const S = window.__spezieria; for (const [m, i, q] of [['venezia', 'oppio', 1.5], ['venezia', 'pepe_lungo', 1.5], ['venezia', 'cannella', 1.5], ['venezia', 'mirra', 0.5], ['venezia', 'zafferano', 0.5], ['mercato', 'miele', 15], ['mercato', 'vipera', 1.5]]) S.send({ do: 'supply', market: m, item: i, qty: q, price: 1 }) && S.send({ do: 'buy', market: m, item: i, qty: q }); S.send({ do: 'supply', market: 'mercato', item: 'genziana', qty: 0.5, price: 1 }); S.send({ do: 'buy', market: 'mercato', item: 'genziana', qty: 0.5 }); S.loadRecipe('teriaca', 0.5); S.renderAll(); });
await wait(3000);
await page.click('#l-go').catch(() => {});
await wait(3500);
await page.evaluate(() => { const S = window.__spezieria; while (S.modalOpen()) S.closeModal(); S.ui.tab = 'banco'; S.renderAll(); });
await wait(800);
// The shop open: customers come in.
await page.evaluate(() => { const S = window.__spezieria; if (S.game.view.phase === 'mattina') S.send({ do: 'next' }); S.renderAll(); });
for (let i = 0; i < 60; i++) {
  await page.evaluate(() => { const S = window.__spezieria; while (S.modalOpen()) S.closeModal(); S.send({ do: 'tick', n: 1 }); S.renderAll(); });
  await wait(70);
  if (await page.evaluate(() => window.__spezieria.game.view.guests.length >= 2)) break;
}
await wait(1200);
const gid = await page.evaluate(() => window.__spezieria.game.view.guests[0]?.id);
if (gid) {
  await page.evaluate((id) => { const S = window.__spezieria; while (S.modalOpen()) S.closeModal(); S.consult(id); }, gid);
  await wait(1500);
  const best = await page.evaluate(async (id) => {
    const { judge } = await import('./js/bot.js');
    const S = window.__spezieria;
    const g = S.game.view.guests.find((x) => x.id === id);
    let b = null;
    for (const l of S.game.shop.lots) { const e = judge(S.game, g.ailment, l); if (l.qty >= 1 && l.price <= g.purse && (!b || e > b.e)) b = { e, id: l.id }; }
    return b?.id;
  }, gid);
  if (best) { await page.check(`input[name=lot][value="${best}"]`); await wait(1800); await page.click('#c-give'); }
  await wait(2200);
}
for (let i = 0; i < 40; i++) { await page.evaluate(() => { const S = window.__spezieria; S.send({ do: 'tick', n: 1 }); S.renderAll(); }); await wait(80); }
await page.evaluate(() => { window.__spezieria.ingredientCard('vipera'); });
await wait(2500);
await ctx.close();
await browser.close();
const f = readdirSync(dir).find((x) => x.endsWith('.webm'));
copyFileSync(join(dir, f), out);
console.log('video', out);
