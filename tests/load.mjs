// Loads the game in Node: the vendored engine and the game folder's files.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { engineFrom, Game, rulesetNames } from '../js/core.js';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let engine = null;

export async function loadEngine() {
  if (!engine) engine = await engineFrom(readFileSync(join(ROOT, 'vendor/openinn/openinn.wasm')));
  return engine;
}

export function files(scenario = 'carriera') {
  return rulesetNames(scenario).map((n) => [n, readFileSync(join(ROOT, 'game', n), 'utf8')]);
}

export async function newGame(seed = 'test', scenario = 'carriera', commands = null) {
  return new Game(await loadEngine(), files(scenario), scenario, seed, commands);
}
