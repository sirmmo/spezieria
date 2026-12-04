// The store's screenshots (1920 × 1080) and the phone triptych, from the game served locally,
// driven through window.__spezieria with the simulator's expert bot choosing the moves.
//   node tools/store/stills.mjs <base url> <out folder>
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://127.0.0.1:8851/';
const out = process.argv[3] || 'store';
const browser = await chromium.launch();

async function setUp(page, { scenario = 'teriaca', seed = 'demo-0', days = 4, lang = 'it' } = {}) {
  await page.goto(base);
  await page.evaluate((l) => { localStorage.clear(); localStorage.setItem('spezieria:prefs', JSON.stringify({ lang: l, speed: 0 })); }, lang);
  await page.goto(base);
  await page.waitForSelector('#title:not([hidden])');
  await page.evaluate(async ([scenario, seed, days]) => {
    const S = window.__spezieria;
    window.openachievements = null;   // no toasts in the store's pictures
    S.startGame(scenario, seed, null, scenario === 'teriaca' ? 'Spezieria all\'insegna della Fenice' : '');
    S.closeModal();
    S.setSpeed(0);
    const { makeBot } = await import('./js/bot.js');
    window.__bot = makeBot('esperto', S.game, seed);
    for (let d = 0; d < days; d++) window.__bot.playDay();
    window.__bot.morning();
    S.closeModal();
    S.renderAll();
  }, [scenario, seed, days]);
  await page.evaluate(() => { const S = window.__spezieria; while (S.modalOpen()) S.closeModal(); });
}

async function openUntilCustomers(page, n = 3) {
  await page.evaluate((n) => {
    const S = window.__spezieria;
    if (S.game.view.phase === 'mattina') S.send({ do: 'next' });
    for (let i = 0; i < 300 && S.game.view.guests.length < n; i++) S.send({ do: 'tick', n: 1 });
    S.ui.tab = 'banco';
    S.renderAll();
  }, n);
  await page.waitForTimeout(700);
}

const desk = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await desk.goto(base);
await desk.waitForSelector('#title:not([hidden])');
await desk.waitForTimeout(500);
await desk.screenshot({ path: `${out}/screenshot-1-title.png` });

await setUp(desk, { days: 5 });
await openUntilCustomers(desk, 3);
await desk.evaluate(() => { const S = window.__spezieria; while (S.modalOpen()) S.closeModal(); });
await desk.screenshot({ path: `${out}/screenshot-2-shop.png` });
const gid = await desk.evaluate(() => {
  const S = window.__spezieria;
  const g = S.game.view.guests.find((x) => x.asks) || S.game.view.guests[0];
  S.consult(g.id);
  return g.id;
});
await desk.waitForTimeout(300);
const radio = await desk.$('input[name=lot]:checked') || await desk.$('input[name=lot]');
if (radio) { await radio.check(); await desk.waitForTimeout(200); }
await desk.screenshot({ path: `${out}/screenshot-3-consult.png` });
await desk.evaluate(() => window.__spezieria.closeModal());
await desk.evaluate(() => { const S = window.__spezieria; S.loadRecipe('teriaca', 0.5); S.renderAll(); });
await desk.waitForTimeout(300);
await desk.screenshot({ path: `${out}/screenshot-4-laboratory.png` });
await desk.evaluate(() => window.__spezieria.ingredientCard('mandragora'));
await desk.waitForTimeout(600);
await desk.screenshot({ path: `${out}/screenshot-5-card.png` });
void gid;

// The phone: three screens side by side.
const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
await setUp(phone, { days: 3, seed: 'demo-1' });
await openUntilCustomers(phone, 2);
await phone.screenshot({ path: `${out}/phone-a.png` });
await phone.evaluate(() => { const S = window.__spezieria; S.consult(S.game.view.guests[0].id); });
await phone.waitForTimeout(300);
await phone.screenshot({ path: `${out}/phone-b.png` });
await phone.evaluate(() => { const S = window.__spezieria; S.closeModal(); S.loadRecipe('sciroppo_violato', 1); S.renderAll(); });
await phone.waitForTimeout(300);
await phone.screenshot({ path: `${out}/phone-c.png` });
await browser.close();
