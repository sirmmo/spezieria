// The simulator: bots (js/bot.js) keep the shop for whole games, and the numbers say how the
// rules play: the standing reached, money, reputation, cures, harm, fines, public preparations.
//
//   node tools/simulate.mjs [--games 8] [--scenario carriera|anno|teriaca] [--bots esperto,avaro,semplici,caso] [--json]
//
// Runs in Node 22 with the vendored engine (vendor/openinn/openinn.wasm); docs/BALANCE.md has the
// numbers from the last run.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { engineFrom, Game, rulesetNames, standing } from '../js/core.js';
import { makeBot } from '../js/bot.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const games = Number(opt('games', 8));
const scenario = opt('scenario', 'carriera');
const bots = opt('bots', 'esperto,avaro,semplici,caso').split(',');
const asJson = args.includes('--json');

const engine = await engineFrom(readFileSync(join(ROOT, 'vendor/openinn/openinn.wasm')));
const files = rulesetNames(scenario).map((n) => [n, readFileSync(join(ROOT, 'game', n), 'utf8')]);

export function play(strategy, seed) {
  const g = new Game(engine, files, scenario, seed);
  const bot = makeBot(strategy, g, seed);
  let days = 0;
  while (!g.over && days++ < 1000) bot.playDay();
  const st = standing(g);
  const s = g.shop.stats;
  return {
    score: st.score, rank: st.rank, money: Math.round(g.money), reputation: Math.round(g.reputation),
    arrived: g.view.stats.arrived, dispensed: s.dispensed, cured: s.cured, harmed: s.harmed, died: s.died, away: s.turned_away,
    fines: Math.round(s.fines), inspections: s.inspections, clean: s.clean, prepared: s.prepared, by_the_book: s.by_the_book,
    ceremonies: s.ceremonies, approved: g.shop.lots.some((l) => l.approved) || s.ceremonies > 0,
  };
}

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const results = {};
const t0 = Date.now();
for (const b of bots) {
  results[b] = [];
  for (let i = 0; i < games; i++) results[b].push(play(b, `sim-${i}`));
}
if (asJson) {
  console.log(JSON.stringify(results, null, 1));
} else {
  console.log(`Spezieria, scenario "${scenario}", ${games} games per bot (${((Date.now() - t0) / 1000).toFixed(1)} s)\n`);
  const cols = ['score', 'money', 'reputation', 'arrived', 'dispensed', 'cured', 'harmed', 'died', 'away', 'fines', 'clean', 'prepared', 'by_the_book', 'ceremonies'];
  console.log(['bot'.padEnd(9), ...cols.map((c) => c.slice(0, 9).padStart(9)), '  ranks'].join(''));
  for (const b of bots) {
    const r = results[b];
    const ranks = {};
    for (const x of r) ranks[x.rank] = (ranks[x.rank] || 0) + 1;
    console.log([b.padEnd(9), ...cols.map((c) => mean(r.map((x) => x[c])).toFixed(c === 'score' || c === 'money' ? 0 : 1).padStart(9)),
      '  ', Object.entries(ranks).map(([k, v]) => `${k} ${v}`).join(', ')].join(''));
  }
  const cure = (b) => mean(results[b].map((x) => x.cured / Math.max(1, x.dispensed)));
  console.log(`\ncure rate (cured / dispensed): ${bots.map((b) => `${b} ${(100 * cure(b)).toFixed(0)}%`).join(', ')}`);
}
