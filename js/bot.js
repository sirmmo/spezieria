import { seasonWeights } from './core.js';

// Bots that keep the shop, for the simulator (tools/simulate.mjs), the tests and the store's
// preview. They see what a player sees (the view and the catalog: qualities, virtues, toxicity,
// prices), never what the view hides (whether a lot is false, before an assay).
//
//   const bot = makeBot('esperto', game); bot.morning(); bot.serve();   // or bot.playDay()
//
// Strategies:
//   esperto   reads every complaint, prepares the recipes the season calls for, buys from honest
//             merchants, assays what it buys in Venice, locks its poisons, builds and hires.
//   avaro     buys at the charlatan's, never assays nor locks, gives whatever is nearest.
//   semplici  never prepares: gathers and buys simples and gives them as they are.
//   caso      gives a random lot to whoever comes.

/** The efficacy the player can work out from what is shown: the engine's formula. */
export function judge(game, ailmentId, lot) {
  const a = game.ailment(ailmentId);
  const axes = game.craft.axes;
  let err2 = 0;
  axes.forEach((ax, i) => { const d = (lot.quality[i] + (a.quality[ax.id] || 0)) / ax.range; err2 += d * d; });
  const fit = a.any ? 1 : Math.max(0, 1 - Math.sqrt(err2));
  const virt = game.craft.virtues.map((v) => v.id);
  const vf = a.wants.length ? a.wants.reduce((s, [v, n]) => s + Math.min(1, lot.virtues[virt.indexOf(v)] / n), 0) / a.wants.length : 1;
  const cap = game.craft.workshop.potency ?? 1.25;
  return Math.min(1, fit * (0.4 + 0.6 * vf) * Math.min(lot.potency, cap));
}

const TOLERANCE = { madre: 0.4, vecchio: 0.7 };

class Rng {
  constructor(seed) { this.s = 0; for (const c of String(seed)) this.s = (Math.imul(this.s ^ c.charCodeAt(0), 2654435761) >>> 0); this.s ||= 1; }
  next() { let x = this.s; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.s = x >>> 0; return this.s / 4294967296; }
}

export function makeBot(strategy, game, seed = 'bot') {
  const rng = new Rng(`${seed}:${strategy}`);
  const g = game;
  const send = (c) => { const r = g.apply(c); return !r.error; };
  const stock = (id) => g.stock(id);
  const season = () => g.shop.season;

  function build(unit) {
    const u = g.catalog.units.find((x) => x.id === unit);
    for (const room of u.rooms) {
      const c = g.freeCell(room);
      if (c && send({ do: 'build', x: c[0], y: c[1], unit })) return true;
    }
    return false;
  }

  function buyFor(recipe, scale, honest = true) {
    for (const [i, n] of recipe.parts) {
      let need = n * scale - stock(i);
      if (need <= 0) continue;
      const markets = g.shop.markets.filter((m) => m.open && (honest ? m.id !== 'piazza' : true));
      const offers = markets.flatMap((m) => m.offers.filter((o) => o.ingredient === i).map((o) => ({ ...o, market: m.id })))
        .sort((a, b) => a.price - b.price);
      for (const o of offers) {
        if (need <= 0) break;
        const q = Math.min(need, o.qty);
        if (q <= 0 || g.money < o.price * q + 20) continue;
        if (send({ do: 'buy', market: o.market, item: i, qty: q })) need -= q;
      }
      if (need > 1e-9) return false;
    }
    return true;
  }

  /** The recipes worth making now: written for this season's ailments, affordable, makeable. */
  function wanted() {
    const units = new Set(g.view.units.map((u) => u.unit));
    const weights = {};
    for (const a of g.craft.ailments) weights[a.id] = 0;
    // How often each ailment comes this season, from what has come (a running count) and the season.
    const known = seasonWeights(g.files, season());
    for (const [a, w] of Object.entries(known)) weights[a] = w;
    for (const [a, w] of Object.entries(seasonal[season()] || {})) weights[a] += w / 4;
    return g.craft.recipes
      .filter((r) => { const t = g.craft.techniques.find((x) => x.id === r.method); return !t.at.length || t.at.some((a) => units.has(a.unit)); })
      .filter((r) => !r.public || g.reputation >= 35)
      .map((r) => ({ r, score: r.for.reduce((s, a) => s + (weights[a] || 0), 0) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);
  }

  const seasonal = {};
  let lastTrip = -99;
  function learn(view) {
    for (const guest of view.guests) {
      if (!guest.ailment) continue;
      const s = (seasonal[season()] ||= {});
      s[guest.ailment] = (s[guest.ailment] || 0) + 1;
    }
  }

  function onHand(recipeId) {
    return g.shop.lots.filter((l) => l.recipe === recipeId && !l.spoiled).reduce((n, l) => n + l.qty, 0);
  }

  const expert = {
    morning() {
      // Throw away what has spoiled (the College fines it) and what the assay found false.
      for (const l of g.shop.lots.slice()) if (l.spoiled || l.false_known === true) send({ do: 'discard', lot: l.id });
      // Equipment, as money allows.
      const have = (u) => g.units(u).length > 0;
      if (!have('fornello') && g.money > 60) build('fornello');
      if (!have('alambicco') && g.money > 120) build('alambicco');
      if (!have('armadio') && (g.shop.poisons > 0 || g.money > 150)) build('armadio');
      if (!have('mortaio_bronzo') && g.money > 220 && g.reputation >= 10) build('mortaio_bronzo');
      if (g.money > 300 && g.view.cells.filter((c) => c.room === 'orto').length < 2) {
        const c = g.growCell('orto');
        if (c) send({ do: 'dig', x: c[0], y: c[1], room: 'orto' });
      }
      for (const bed of ['aiuola_rose', 'aiuola_viole', 'aiuola_salvia']) if (!have(bed) && g.money > 200) build(bed);
      if (g.money > 400 && g.reputation >= 15 && !have('coccodrillo')) build('coccodrillo');
      if (g.global('Garzoni') < 1 && g.money > 160 && g.reputation >= 5) send({ do: 'hire', staff: 'garzone' });
      // Assay what came from Venice, once.
      for (const l of g.shop.lots) if (l.from === 'venezia' && l.false_known === null && g.shop.time >= 3) send({ do: 'assay', lot: l.id });
      // Prepare what the season calls for, keeping a few doses of each.
      for (const { r } of wanted().slice(0, 6)) {
        if (onHand(r.id) >= 4) continue;
        const total = r.parts.reduce((s, [, n]) => s + n, 0);
        const scale = total > 24 ? Math.max(0.25, 8 / total) : total < 4 ? 2 : 1;
        if (g.shop.time < g.craft.techniques.find((t) => t.id === r.method).time) break;
        if (!buyFor(r, scale)) continue;
        send({ do: 'prepare', method: r.method, parts: r.parts.map(([i, n]) => [i, n * scale]) });
      }
      // Gentian for the theriac grows only up the Apennine: once a summer or autumn, go for it.
      if (g.reputation >= 30 && stock('genziana') < 2) {
        const ap = g.shop.sites.find((x) => x.id === 'appennino' && x.open && x.finds.includes('genziana'));
        if (ap && g.money > 100 && send({ do: 'gather', site: 'appennino' })) return;
      }
      // The public theriac, once the shop is known.
      const ter = g.recipe('teriaca');
      if (ter && g.reputation >= 35 && onHand('teriaca') < 1 && g.money > 400 && g.units('mortaio_bronzo').length) {
        if (buyFor(ter, 0.5)) send({ do: 'prepare', method: ter.method, parts: ter.parts.map(([i, n]) => [i, n * 0.5]) });
      }
      // Simples for the season's recipes that only grow wild: gather them (a helper goes, if there is
      // one; otherwise the shop shuts for the day, every few days at most).
      if (g.view.phase === 'mattina') {
        const missing = new Set();
        for (const { r } of wanted().slice(0, 6)) for (const [i, n] of r.parts) if (stock(i) < n && !g.shop.markets.some((m) => m.id !== 'piazza' && m.offers.some((o) => o.ingredient === i))) missing.add(i);
        const site = g.shop.sites.filter((x) => x.open && x.id !== 'appennino').map((x) => ({ x, n: x.finds.filter((i) => missing.has(i)).length })).sort((a, b) => b.n - a.n)[0];
        if (site && site.n > 0) {
          if (site.x.helper) send({ do: 'gather', site: site.x.id, helper: true });
          else if (g.view.day - lastTrip >= 3) { lastTrip = g.view.day; send({ do: 'gather', site: site.x.id }); return; }
        }
      }
      // Herbs: a helper goes if there is one, otherwise the shop shuts once a season.
      if (g.view.phase === 'mattina') {
        const site = g.shop.sites.find((s) => s.open && s.helper && s.finds.length);
        if (site && g.global('Garzoni') >= 1) send({ do: 'gather', site: site.id, helper: true });
      }
    },
    give(guest) {
      const tol = TOLERANCE[guest.kind] ?? 1;
      const lots = g.shop.lots.filter((l) => l.qty >= 1 && l.toxic < tol * 0.8 && l.price <= guest.purse && l.false_known !== true);
      if (guest.asks) {
        const rx = lots.find((l) => l.recipe === guest.asks);
        if (rx) return { lot: rx.id };
      }
      let best = null;
      for (const l of lots) {
        const e = judge(g, guest.ailment, l) - (l.spoiled ? 0.3 : 0);
        if (!best || e > best.e) best = { e, l };
      }
      if (best && best.e >= 0.45) return { lot: best.l.id };
      return null;
    },
  };

  const greedy = {
    morning() {
      const have = (u) => g.units(u).length > 0;
      if (!have('fornello') && g.money > 60) build('fornello');
      for (const { r } of wanted().slice(0, 4)) {
        if (onHand(r.id) >= 4) continue;
        const total = r.parts.reduce((s, [, n]) => s + n, 0);
        const scale = total > 24 ? Math.max(0.25, 8 / total) : 1;
        if (!buyFor(r, scale, false)) continue;
        send({ do: 'prepare', method: r.method, parts: r.parts.map(([i, n]) => [i, n * scale]) });
      }
      // Cheap rare drugs from the charlatan, to sell on.
      const p = g.shop.markets.find((m) => m.id === 'piazza');
      for (const o of p?.offers || []) if (g.money > o.price * 2 + 40) send({ do: 'buy', market: 'piazza', item: o.ingredient, qty: Math.min(2, o.qty) });
    },
    give(guest) {
      const lots = g.shop.lots.filter((l) => l.qty >= 1 && l.price <= guest.purse);
      let best = null;
      for (const l of lots) {
        const e = judge(g, guest.ailment, l) + l.price / 40;
        if (!best || e > best.e) best = { e, l };
      }
      return best ? { lot: best.l.id } : null;
    },
  };

  const simples = {
    morning() {
      const site = g.shop.sites.find((s) => s.open && s.finds.length);
      if (g.shop.lots.length < 6 && site && rng.next() < 0.5) send({ do: 'gather', site: site.id });
      const m = g.shop.markets.find((x) => x.id === 'mercato');
      for (const o of (m?.offers || []).slice(0, 8)) if (g.money > 40 && stock(o.ingredient) < 2) send({ do: 'buy', market: 'mercato', item: o.ingredient, qty: Math.min(3, o.qty) });
    },
    give(guest) { return expert.give(guest); },
  };

  const random = {
    morning() {
      const m = g.shop.markets.find((x) => x.id === 'mercato');
      const o = m?.offers[Math.floor(rng.next() * (m?.offers.length || 1))];
      if (o && g.money > 30) send({ do: 'buy', market: 'mercato', item: o.ingredient, qty: Math.min(4, o.qty) });
    },
    give(guest) {
      const lots = g.shop.lots.filter((l) => l.qty >= 1 && l.price <= guest.purse);
      if (!lots.length) return null;
      return { lot: lots[Math.floor(rng.next() * lots.length)].id };
    },
  };

  const S = { esperto: expert, avaro: greedy, semplici: simples, caso: random }[strategy];
  if (!S) throw new Error(`no strategy ${strategy}`);

  return {
    morning() { if (g.view.phase === 'mattina' && !g.over) S.morning(); },
    /** Serves whoever waits now. */
    serve() {
      learn(g.view);
      for (const guest of g.view.guests.slice()) {
        if (!guest.ailment) continue;
        const pick = S.give(guest);
        if (pick) send({ do: 'dispense', guest: guest.id, lot: pick.lot });
        else send({ do: 'eject', guest: guest.id });
      }
    },
    /** A whole day: the morning, then the shop open, serving as they come. */
    playDay() {
      if (g.over) return;
      this.morning();
      if (g.view.phase === 'mattina') send({ do: 'next' });
      let guard = 0;
      while (!g.over && g.view.phase === 'giorno' && guard++ < 2000) {
        send({ do: 'tick', n: 3 });
        if (g.view.guests.some((x) => x.ailment && x.waiting >= 2)) this.serve();
      }
    },
  };
}
