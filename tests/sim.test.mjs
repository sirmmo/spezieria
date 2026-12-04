// The simulator's bots: a careful apothecary does far better than one who hands out anything.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from './load.mjs';
import { makeBot } from '../js/bot.js';
import { standing } from '../js/core.js';

async function play(strategy, seed) {
  const g = await newGame(seed, 'anno');
  const bot = makeBot(strategy, g, seed);
  for (let d = 0; d < 200 && !g.over; d++) bot.playDay();
  assert.ok(g.over);
  return { g, st: standing(g) };
}

test('the expert beats chance, and harms nobody', async () => {
  const e = await play('esperto', 'sim-a');
  const c = await play('caso', 'sim-a');
  assert.ok(e.st.score > c.st.score + 40, `${e.st.score} vs ${c.st.score}`);
  assert.equal(e.g.shop.stats.harmed, 0);
  assert.ok(e.g.shop.stats.cured / e.g.shop.stats.dispensed > 0.6);
});
