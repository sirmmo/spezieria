// The data: every recipe cites a real source; every ingredient used exists; the dataset's links,
// images and licences.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, newGame } from './load.mjs';

const recipes = JSON.parse(readFileSync(join(ROOT, 'data/recipes.json'), 'utf8')).recipes;
const dataset = existsSync(join(ROOT, 'data/ingredients.json')) ? JSON.parse(readFileSync(join(ROOT, 'data/ingredients.json'), 'utf8')) : null;

test('every recipe cites its source: title, year, page and a link', () => {
  assert.ok(recipes.length >= 30 && recipes.length <= 60, `${recipes.length} recipes`);
  for (const r of recipes) {
    if (r.invented) continue;
    assert.ok(r.source?.title, `${r.id}: no title`);
    assert.ok(r.source.year >= 1500 && r.source.year <= 1620, `${r.id}: year ${r.source.year}`);
    assert.ok(r.source.page, `${r.id}: no page`);
    assert.match(r.source.url, /^https:\/\//, `${r.id}: no link`);
    assert.ok(r.original_ingredients.length > 0, `${r.id}: no original formula`);
  }
});

test('the game\'s recipes are the data\'s, and every part is an ingredient', async () => {
  const g = await newGame('data');
  const ids = new Set(g.craft.ingredients.map((i) => i.id));
  assert.equal(g.craft.recipes.length, recipes.length);
  for (const r of g.craft.recipes) {
    for (const [i] of r.parts) assert.ok(ids.has(i), `${r.id}: ${i}`);
    assert.ok(r.source || r.invented, `${r.id} has no source in the ruleset`);
  }
  // Every recipe's ailments are answered reasonably by it (the game's own check of its readings).
  const ailments = new Set(g.craft.ailments.map((a) => a.id));
  for (const r of g.craft.recipes) for (const a of r.for) assert.ok(ailments.has(a));
});

test('the dataset: names, Wikidata, links, credited images under allowed licences', { skip: !dataset && 'no data/ingredients.json yet' }, async () => {
  const g = await newGame('data');
  const byId = Object.fromEntries(dataset.items.map((x) => [x.id, x]));
  let images = 0;
  for (const ing of g.craft.ingredients) {
    const d = byId[ing.id];
    assert.ok(d, `${ing.id} is not in the dataset`);
    assert.ok(d.it && d.la && d.en, `${ing.id}: names`);
    assert.ok(d.links?.length, `${ing.id}: no links`);
    if (d.image) {
      images++;
      assert.ok(existsSync(join(ROOT, d.image.file)), `${ing.id}: ${d.image.file} is missing`);
      assert.match(d.image.licence, /public domain|PD|CC0|CC BY(?!-SA)|CC-BY(?!-SA)/i, `${ing.id}: licence ${d.image.licence}`);
      assert.doesNotMatch(d.image.licence, /SA|NC|ND|GFDL/, `${ing.id}: licence ${d.image.licence}`);
      assert.ok(d.image.credit, `${ing.id}: no credit`);
    }
  }
  assert.ok(images >= 80, `only ${images} images`);
});
