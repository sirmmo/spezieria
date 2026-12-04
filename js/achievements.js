// Spezieria's achievements: what the player's own games earn. achievements.json (at the root) lists
// them; the openachievements library (vendor/openachievements) keeps the progress and reports it
// (to Wavedash, when the game runs there). This module only decides what to report, from the
// engine's events and view after each of the player's own commands: a save being replayed, the
// simulator and the tests earn nothing, and it never changes the game.
//
//   const ach = trackAchievements(() => window.openachievements);
//   ach.event(e, game)   // every event of a live command
//   ach.after(game)      // after each live command
//   ach.ended(game, standing)

const NATURALIA = ['coccodrillo', 'alicorno', 'nautilo', 'corallo_ramo', 'pesce_istrice', 'giardino_secco'];

/** What the state of a game has earned so far (ids). */
export function earnedBy(view, stats, units) {
  const out = [];
  const has = (k) => units.filter((u) => u.unit === k).length;
  if (units.filter((u) => u.unit.startsWith('aiuola_')).length >= 5) out.push('ORTO');
  if (NATURALIA.every((k) => has(k) > 0)) out.push('NATURALIA');
  if (has('lambicco')) out.push('LAMBICCO');
  if ((view.globals.find(([k]) => k === 'Garzoni') || [0, 0])[1] >= 1) out.push('GARZONE');
  if (stats.by_the_book > 0) out.push('SECONDO_ANTIDOTARIO');
  return out;
}

export function trackAchievements(sink) {
  const done = new Set();
  let recipes = new Set();
  let free = 0;
  let guests = new Map();
  const report = (fn) => {
    const oa = sink();
    if (!oa) return;
    try { fn(oa); } catch (e) { console.warn('achievements:', e); }
  };
  const unlock = (id) => { if (!done.has(id)) { done.add(id); report((oa) => oa.unlock(id)); } };
  return {
    event(e, g) {
      switch (e.type) {
        case 'arrive': guests.set(e.guest, e.kind); break;
        case 'dispense':
          report((oa) => oa.add('served', 1));
          if (e.cured) report((oa) => oa.add('cured', 1));
          if (e.price === 0) { free += 1; if (free >= 10) unlock('CARITA'); }
          if (e.cured && guests.get(e.guest) === 'aldrovandi') unlock('ALDROVANDI');
          if (e.cured && guests.get(e.guest) === 'tagliacozzi') unlock('TAGLIACOZZI');
          break;
        case 'prepared':
          report((oa) => oa.add('prepared', 1));
          if (e.recipe) { recipes.add(e.recipe); if (recipes.size >= 10) unlock('DIECI_RICETTE'); }
          break;
        case 'ceremony':
          if (e.ok && e.recipe === 'teriaca') unlock('TERIACA');
          if (e.ok && e.recipe === 'mitridato') unlock('MITRIDATO');
          break;
        case 'inspection': if (!e.faults.length) unlock('IN_REGOLA'); break;
        case 'assayed': if (e.false) unlock('FALSO'); break;
        case 'bought': if (e.market === 'venezia') unlock('VENEZIA'); break;
        case 'gathered': if (e.site === 'appennino') unlock('APPENNINO'); break;
        default: break;
      }
      void g;
    },
    after(g) {
      for (const id of earnedBy(g.view, g.shop.stats, g.view.units)) unlock(id);
    },
    ended(g, st) {
      report((oa) => oa.add('games', 1));
      report((oa) => oa.set('best_score', Math.max(0, st.score)));
      if (g.shop.stats.harmed === 0 && g.shop.stats.dispensed >= 20) unlock('SENZA_DANNO');
      if (g.scenario === 'carriera' && ['stimato', 'rinomato', 'celebre'].includes(st.rank)) unlock('CARRIERA');
    },
    /** After a save is replayed: what it holds counts as done (its events are not reported again). */
    reset(g) {
      done.clear();
      recipes = new Set(g.shop.lots.filter((l) => l.recipe).map((l) => l.recipe));
      free = 0;
      guests = new Map(g.view.guests.map((x) => [x.id, x.kind]));
      for (const id of earnedBy(g.view, g.shop.stats, g.view.units)) done.add(id);
    },
  };
}
