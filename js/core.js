// Spezieria's side of the engine: which files make the ruleset, the scenarios, how a game starts,
// and small helpers on the engine's view. Shared by the page (js/main.js), the tests and the
// simulator (tools/simulate.mjs), so all three play the same game.

export const RULESET = ['spezieria.inn', 'customers.inn', 'ingredients.inn', 'trade.inn', 'recipes.inn', 'economy.gbx'];

// The shop's plan: the counter room on the street and the laboratory behind it, dug at no cost.
export const PLAN = {
  do: 'plan',
  cells: [
    { x: 1, y: 0, room: 'bottega' }, { x: 2, y: 0, room: 'bottega' }, { x: 3, y: 0, room: 'bottega' },
    { x: 0, y: 1, room: 'laboratorio' }, { x: 1, y: 1, room: 'laboratorio' }, { x: 2, y: 1, room: 'laboratorio' },
    { x: 3, y: 1, room: 'laboratorio' },
  ],
};

// Where each room may grow: the garden to the east, the study at the back.
export const ROOM_CELLS = {
  bottega: [[0, 0], [1, 0], [2, 0], [3, 0]],
  laboratorio: [[0, 1], [1, 1], [2, 1], [3, 1]],
  orto: [[4, 0], [4, 1], [5, 0], [5, 1], [6, 0], [6, 1], [7, 0], [7, 1]],
  studio: [[0, 2], [1, 2], [2, 2], [3, 2]],
};

export const SCENARIOS = {
  carriera: {
    file: 'inn-carriera.inn',
    start: [PLAN, { do: 'build', x: 1, y: 0, unit: 'banco' }, { do: 'build', x: 0, y: 1, unit: 'mortaio' }],
  },
  anno: {
    file: 'inn-anno.inn',
    start: [PLAN, { do: 'build', x: 1, y: 0, unit: 'banco' }, { do: 'build', x: 0, y: 1, unit: 'mortaio' }],
  },
  teriaca: {
    file: 'inn-teriaca.inn',
    start: [PLAN, { do: 'build', x: 1, y: 0, unit: 'banco' }, { do: 'build', x: 0, y: 1, unit: 'mortaio_bronzo' },
      { do: 'build', x: 1, y: 1, unit: 'fornello' }, { do: 'build', x: 2, y: 1, unit: 'alambicco' },
      { do: 'build', x: 2, y: 0, unit: 'armadio' }, { do: 'build', x: 3, y: 0, unit: 'scaffale' }],
  },
};

export function rulesetNames(scenario) {
  return [...RULESET, SCENARIOS[scenario].file];
}

/** The engine, from the WebAssembly's bytes (Node and browser alike). */
export async function engineFrom(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const w = instance.exports;
  return {
    call(request) {
      const b = new TextEncoder().encode(JSON.stringify(request));
      const ptr = w.inn_alloc(b.length);
      new Uint8Array(w.memory.buffer, ptr, b.length).set(b);
      const out = w.inn_call(ptr, b.length);
      return JSON.parse(new TextDecoder().decode(new Uint8Array(w.memory.buffer, out, w.inn_out_len())));
    },
  };
}

/** A running game: start, apply, and the view's handy parts. */
export class Game {
  constructor(engine, files, scenario, seed, commands = null) {
    this.engine = engine;
    this.files = files;
    this.scenario = scenario;
    this.seed = seed;
    const r = engine.call({ op: 'start', files, seed, commands: commands || SCENARIOS[scenario].start });
    if (r.error) throw new Error(r.error);
    this.catalog = r.catalog;
    this.craft = r.catalog.craft;
    this.view = r.view;
    this.events = r.events;
  }

  apply(command) {
    const r = this.engine.call({ op: 'apply', command });
    if (r.error) return { error: r.error, events: [] };
    this.view = r.view;
    return { events: r.events };
  }

  preview(method, parts) {
    const r = this.engine.call({ op: 'preview', method, parts });
    return r.error ? { problem: r.error } : r.preview;
  }

  assess(guest, lot) { return this.engine.call({ op: 'assess', guest, lot }); }
  save() { return { scenario: this.scenario, ...this.engine.call({ op: 'save' }) }; }
  fingerprint() { return this.engine.call({ op: 'fingerprint' }).fingerprint; }

  global(id) { const g = this.view.globals.find(([k]) => k === id); return g ? g[1] : 0; }
  get money() { return this.global('Soldi'); }
  get reputation() { return this.global('Reputazione'); }
  get shop() { return this.view.shop; }
  get over() { return this.view.over; }
  ingredient(id) { return this.craft.ingredients.find((i) => i.id === id); }
  recipe(id) { return this.craft.recipes.find((r) => r.id === id); }
  ailment(id) { return this.craft.ailments.find((a) => a.id === id); }
  /** Units in stock of an ingredient (all its lots). */
  stock(id) { return this.shop.lots.filter((l) => l.kind === 'ingredient' && l.item === id).reduce((s, l) => s + l.qty, 0); }
  units(kind) { return this.view.units.filter((u) => u.unit === kind); }
  /** A free cell of a room kind (dug, with nothing on it), or null. */
  freeCell(room) {
    const taken = new Set(this.view.units.map((u) => `${u.x},${u.y}`));
    const c = this.view.cells.find((c) => c.room === room && !taken.has(`${c.x},${c.y}`));
    return c ? [c.x, c.y] : null;
  }
  /** The next cell where a room can grow (next to a dug cell), or null. */
  growCell(room) {
    const dug = new Set(this.view.cells.map((c) => `${c.x},${c.y}`));
    for (const [x, y] of ROOM_CELLS[room]) {
      if (dug.has(`${x},${y}`)) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => dug.has(`${x + dx},${y + dy}`))) return [x, y];
    }
    return null;
  }
}

/** The standing at the end (or now): a score and its parts. */
export function standing(g) {
  const s = g.shop.stats;
  const parts = {
    reputation: Math.round(g.reputation),
    money: Math.round(g.money / 20),
    stock: Math.round((g.shop.value || 0) / 40),
    cured: s.cured,
    by_the_book: s.by_the_book,
    ceremonies: g.shop.lots.some((l) => l.approved) || s.ceremonies > 0 ? 15 * Math.min(3, s.ceremonies) : 0,
    clean: 3 * s.clean,
    harmed: -6 * (s.harmed - s.died),
    died: -25 * s.died,
  };
  const score = Object.values(parts).reduce((a, b) => a + b, 0);
  return { score, parts, rank: rankOf(score / years(g)), perYear: Math.round(score / years(g)) };
}

/** The game's length in years (its nights over the calendar's year). */
export function years(g) {
  const k = g.craft.calendar;
  return Math.max(1, g.catalog.inn.nights / (k.days * k.seasons.length));
}

// The city's judgement, by the score a year (tuned with the simulator: docs/BALANCE.md).
export const RANKS = [
  [-Infinity, 'disgrazia'], [0, 'principiante'], [40, 'onesto'], [90, 'stimato'], [160, 'rinomato'], [270, 'celebre'],
];
export function rankOf(perYear) {
  let r = RANKS[0][1];
  for (const [min, id] of RANKS) if (perYear >= min) r = id;
  return r;
}

/** How often each ailment comes in a season (the ruleset's `season` and `weight` lines, which the
 *  catalog does not carry): {ailment: weight}. */
export function seasonWeights(files, season) {
  const text = (files.find(([n]) => n === 'customers.inn') || [])[1] || '';
  const out = {};
  const re = /^ailment (\S+)\n([\s\S]*?)^end/gm;
  let m;
  while ((m = re.exec(text))) {
    const lines = m[2].split('\n').map((l) => l.trim().split(/\s+/));
    const s = lines.find((w) => w[0] === 'season' && w[1] === season);
    if (s) out[m[1]] = Number(s[2]);
    else if (lines.some((w) => w[0] === 'season')) out[m[1]] = 0;
    else { const w = lines.find((x) => x[0] === 'weight'); out[m[1]] = w ? Number(w[1]) : 1; }
  }
  return out;
}
