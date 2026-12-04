// The achievements: the manifest, its icons and Italian words; what a game earns.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, newGame } from './load.mjs';
import { trackAchievements, earnedBy } from '../js/achievements.js';

const manifest = JSON.parse(readFileSync(join(ROOT, 'achievements.json'), 'utf8'));
const it = JSON.parse(readFileSync(join(ROOT, 'achievements-it.json'), 'utf8'));

test('every achievement has an icon and Italian words', () => {
  const ids = new Set();
  for (const a of manifest.achievements) {
    assert.ok(!ids.has(a.id), `${a.id} twice`);
    ids.add(a.id);
    assert.ok(existsSync(join(ROOT, a.icon)), a.icon);
    assert.ok(it[a.id]?.title && it[a.id]?.description, `${a.id} has no Italian`);
    if (a.stat) assert.ok(manifest.stats.some((s) => s.id === a.stat), `${a.id}: stat ${a.stat}`);
  }
  assert.deepEqual(Object.keys(it).sort(), [...ids].sort());
});

test('a game reports what it earns, once', async () => {
  const g = await newGame('ach');
  const log = [];
  const sink = { unlock: (id) => log.push(['unlock', id]), add: (k, n) => log.push(['add', k, n]), set: (k, v) => log.push(['set', k, v]) };
  const t = trackAchievements(() => sink);
  const r = g.apply({ do: 'buy', market: 'venezia', item: 'cannella', qty: 1 });
  for (const e of r.events) t.event(e, g);
  t.event({ type: 'bought', market: 'venezia' }, g);
  assert.deepEqual(log.filter((x) => x[1] === 'VENEZIA').length, 1);
  g.apply({ do: 'hire', staff: 'garzone' });
  assert.ok(!earnedBy(g.view, g.shop.stats, g.view.units).includes('GARZONE'), 'needs reputation 5 first');
  t.ended(g, { score: 10, rank: 'principiante' });
  assert.ok(log.some((x) => x[0] === 'add' && x[1] === 'games'));
});
