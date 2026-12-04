// The ruleset on the vendored OpenInn engine: recipes and qualities, gathering by season,
// inspections, toxicity, the economy, saves and replays.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from './load.mjs';
import { judge } from '../js/bot.js';

const ok = (g, c) => { const r = g.apply(c); assert.ok(!r.error, `${JSON.stringify(c)}: ${r.error}`); return r.events; };
const evs = (g, c, type) => ok(g, c).filter((e) => e.type === type);
const lotOf = (g, item) => g.shop.lots.find((l) => l.item === item);
const fresh = async (seed = 't', scenario = 'carriera') => newGame(seed, scenario);
/** Run the shop to the next morning, sending away whoever comes. */
function nextDay(g) {
  if (g.view.phase === 'mattina') ok(g, { do: 'next' });
  const out = [];
  while (!g.over && g.view.phase === 'giorno') {
    out.push(...ok(g, { do: 'tick', n: 5 }));
    for (const x of g.view.guests) out.push(...ok(g, { do: 'eject', guest: x.id }));
  }
  return out;
}
function give(g, item, qty, market = 'mercato', price = 1) {
  ok(g, { do: 'supply', market, item, qty, price });
  ok(g, { do: 'buy', market, item, qty });
}

test('a new career: the shop, the date, the markets', async () => {
  const g = await fresh();
  assert.equal(g.view.phase, 'mattina');
  assert.equal(g.shop.year, 1570);
  assert.equal(g.shop.season, 'primavera');
  assert.equal(g.units('banco').length, 1);
  assert.equal(g.units('mortaio').length, 1);
  assert.equal(g.craft.ingredients.length, 148);
  assert.ok(g.craft.recipes.length >= 30 && g.craft.recipes.length <= 60);
  assert.ok(g.shop.markets.find((m) => m.id === 'venezia').offers.length > 30);
});

test('recipes: the parts in their proportions make the recipe, with its qualities', async () => {
  const g = await fresh('recipe');
  ok(g, { do: 'build', x: 1, y: 1, unit: 'fornello' });
  give(g, 'viola', 4);
  give(g, 'zucchero', 8);
  // Syrup of violets: violets 2, sugar 4. The sugar is the vehicle: the qualities are the violets'.
  const p = g.preview('conservare', [['viola', 2], ['zucchero', 4]]);
  assert.equal(p.recipe, 'sciroppo_violato');
  assert.deepEqual(p.quality, [-1, -2]);
  assert.equal(p.problem, null);
  // Twice the batch is still the recipe; violets alone are not, nor a third of sugar.
  assert.equal(g.preview('conservare', [['viola', 4], ['zucchero', 8]]).recipe, 'sciroppo_violato');
  assert.match(g.preview('conservare', [['viola', 4]]).problem, /Zucchero|Miele/);
  assert.equal(g.preview('conservare', [['viola', 4], ['zucchero', 3]]).recipe, null);
  const [e] = evs(g, { do: 'prepare', method: 'conservare', parts: [['viola', 2], ['zucchero', 4]] }, 'prepared');
  assert.equal(e.recipe, 'sciroppo_violato');
  assert.equal(e.doses, 12);
  const lot = g.shop.lots.find((l) => l.recipe === 'sciroppo_violato');
  assert.ok(lot.potency > 1, 'a recipe made by the book is stronger');
  assert.equal(g.stock('viola'), 2);
});

test('qualities: a mixture is the weighted mean of its active parts', async () => {
  const g = await fresh('mean');
  give(g, 'salvia', 3);
  give(g, 'rosa', 3);
  // Sage hot and dry 2, rose cold 1 dry 1: two of sage and one of rose.
  const p = g.preview('polverizzare', [['salvia', 2], ['rosa', 1]]);
  assert.deepEqual(p.quality, [1, 1.67]);
  assert.equal(p.recipe, null);
});

test('equipment: distilling needs an alembic', async () => {
  const g = await fresh('still');
  give(g, 'piantaggine', 2);
  assert.match(g.preview('distillare', [['piantaggine', 2]]).problem, /Alambicco/);
  ok(g, { do: 'build', x: 1, y: 1, unit: 'alambicco' });
  const p = g.preview('distillare', [['piantaggine', 2]]);
  assert.equal(p.problem, null);
  assert.equal(p.recipe, 'acqua_piantaggine');
});

test('gathering follows the seasons, and the trip shuts the shop', async () => {
  const g = await fresh('gather');
  const pianura = () => g.shop.sites.find((s) => s.id === 'pianura');
  assert.ok(pianura().finds.includes('viola'), 'violets in spring');
  const [e] = evs(g, { do: 'gather', site: 'pianura' }, 'gathered');
  assert.ok(e.items.length > 3);
  assert.equal(g.view.day, 2, 'the trip took the day');
  assert.equal(g.view.stats.arrived, 0, 'nobody came to a shut shop');
  while (g.shop.season !== 'inverno') nextDay(g);
  assert.ok(!pianura().finds.includes('viola'), 'no violets in winter');
  const ap = g.shop.sites.find((s) => s.id === 'appennino');
  assert.equal(ap.open, false, 'the Apennine is closed in winter');
  assert.ok(g.shop.sites.find((s) => s.id === 'colli').finds.includes('elleboro_nero'), 'the Christmas rose flowers in winter');
});

test('the market restocks, prices vary, and outside supply stays', async () => {
  const g = await fresh('market');
  const ven = () => g.shop.markets.find((m) => m.id === 'venezia');
  const before = ven().offers.find((o) => o.ingredient === 'cannella').price;
  ok(g, { do: 'supply', market: 'venezia', item: 'pepe', qty: 40, price: 1.5 });
  for (let i = 0; i < 6; i++) nextDay(g);
  assert.equal(g.shop.season, 'estate');
  assert.ok(ven().offers.some((o) => o.ingredient === 'pepe' && o.supplied && o.qty === 40), 'the galleys\' pepper is still there');
  const after = ven().offers.find((o) => o.ingredient === 'cannella').price;
  assert.notEqual(before, after);
});

test('the economy: what is bought is paid, what is dispensed is earned', async () => {
  const g = await fresh('money');
  const m0 = g.money;
  const offer = g.shop.markets.find((m) => m.id === 'mercato').offers.find((o) => o.ingredient === 'miele');
  ok(g, { do: 'buy', market: 'mercato', item: 'miele', qty: 2 });
  assert.equal(Math.round((m0 - g.money) * 100), Math.round(offer.price * 2 * 100));
  ok(g, { do: 'next' });
  let guest = null;
  while (!guest) { ok(g, { do: 'tick', n: 1 }); guest = g.view.guests.find((x) => x.ailment && x.purse >= 3); if (g.view.phase !== 'giorno') ok(g, { do: 'next' }); }
  const lot = lotOf(g, 'miele');
  const m1 = g.money;
  const [d] = evs(g, { do: 'dispense', guest: guest.id, lot: lot.id, price: 3 }, 'dispense');
  assert.equal(d.price, 3);
  assert.equal(g.money, m1 + 3);
  assert.equal(g.shop.stats.dispensed, 1);
});

test('toxicity: a poison harms, may kill, and brings the College', async () => {
  const g = await fresh('poison');
  give(g, 'mandragora', 1, 'venezia', 8);
  ok(g, { do: 'next' });
  let child = null;
  for (let i = 0; i < 2000 && !child; i++) {
    if (g.view.phase === 'mattina') ok(g, { do: 'next' });
    ok(g, { do: 'tick', n: 1 });
    child = g.view.guests.find((x) => x.kind === 'madre');
    for (const x of g.view.guests) if (x !== child && x.waiting > 3) ok(g, { do: 'eject', guest: x.id });
  }
  assert.ok(child, 'a mother with her child came');
  const lot = lotOf(g, 'mandragora');
  const a = g.assess(child.id, lot.id);
  assert.ok(a.harm >= 2, `mandrake to a child: harm ${a.harm}`);
  const rep = g.reputation;
  const events = ok(g, { do: 'dispense', guest: child.id, lot: lot.id, price: 0 });
  const d = events.find((e) => e.type === 'dispense');
  assert.ok(d.died);
  assert.ok(events.some((e) => e.type === 'inspection' && e.why === 'death'));
  assert.ok(g.reputation < rep - 20);
  assert.equal(g.shop.stats.died, 1);
});

test('the reading: the bot\'s judgement is the engine\'s efficacy', async () => {
  const g = await fresh('judge');
  give(g, 'issopo', 2);
  give(g, 'salvia', 2);
  ok(g, { do: 'next' });
  let guest = null;
  while (!guest) { ok(g, { do: 'tick', n: 1 }); guest = g.view.guests.find((x) => x.ailment); }
  for (const l of g.shop.lots) assert.equal(Math.round(judge(g, guest.ailment, l) * 100) / 100, g.assess(guest.id, l.id).efficacy);
});

test('inspections: false and spoiled goods are fined, poisons must be locked', async () => {
  const g = await fresh('inspect');
  ok(g, { do: 'supply', market: 'mercato', item: 'zafferano', qty: 2, price: 1, false: true });
  ok(g, { do: 'buy', market: 'mercato', item: 'zafferano', qty: 2 });
  give(g, 'giusquiamo', 1, 'mercato', 1);
  give(g, 'aconito', 1, 'mercato', 1);
  const found = [];
  for (let d = 0; d < 120 && !g.over && !found.length; d++) {
    for (const e of nextDay(g)) if (e.type === 'inspection') found.push(e);
  }
  assert.ok(found.length, 'the College came');
  const kinds = found[0].faults.map((f) => f.fault);
  assert.ok(kinds.includes('unlocked'), JSON.stringify(found[0]));
  assert.ok(found[0].fine > 0);
  assert.ok(g.shop.stats.fines > 0);
});

test('assaying tells a false lot', async () => {
  const g = await fresh('assay');
  ok(g, { do: 'supply', market: 'piazza', item: 'zafferano', qty: 1, price: 1, false: true });
  ok(g, { do: 'buy', market: 'piazza', item: 'zafferano', qty: 1 });
  const lot = lotOf(g, 'zafferano');
  assert.equal(lot.false_known, null);
  const [e] = evs(g, { do: 'assay', lot: lot.id }, 'assayed');
  assert.equal(e.false, true);
  assert.equal(lotOf(g, 'zafferano').false_known, true);
});

test('saves replay to the same fingerprint; another seed differs', async () => {
  const g = await fresh('replay');
  give(g, 'salvia', 3);
  ok(g, { do: 'gather', site: 'colli' });
  nextDay(g);
  nextDay(g);
  const save = g.save();
  const again = await newGame(save.seed, save.scenario, save.commands);
  assert.equal(again.fingerprint(), g.fingerprint());
  assert.deepEqual(again.view, g.view);
  const other = await newGame('another');
  assert.notEqual(other.fingerprint(), (await newGame('replay')).fingerprint());
});

test('the scenarios load and start as they say', async () => {
  const anno = await newGame('s', 'anno');
  assert.equal(anno.catalog.inn.nights, 24);
  const ter = await newGame('s', 'teriaca');
  assert.equal(ter.shop.year, 1574);
  assert.ok(ter.reputation >= 30);
  assert.equal(ter.units('alambicco').length, 1);
});
