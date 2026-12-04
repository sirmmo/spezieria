// Spezieria: the page. The OpenInn engine (vendor/openinn, WebAssembly) runs the shop; this module
// only shows its state and sends the player's commands. See js/core.js for the game's set-up.

import { engineFrom, Game, rulesetNames, SCENARIOS, standing, ROOM_CELLS } from './core.js';
import { t, setLang, getLang, nameOf, SAYS, FAMOUS, NAMES_EN, KIND_IT, TEXTS_EN } from './i18n.js';
import { albarello, galenChart, portico, figure, seal } from './art.js';
import { trackAchievements } from './achievements.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or blocked */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* blocked */ } },
};
const SAVE = 'spezieria:save';
const PREFS = 'spezieria:prefs';

let engine = null;
let G = null;
const DATA = { ingredients: {}, recipes: {}, art: {} };
const FILES = {};
const ui = { tab: 'banco', speed: 1, lab: { method: 'polverizzare', parts: {}, recipe: '', scale: 1, search: '' }, market: 'mercato', codex: 'recipes', codexSearch: '', guest: null, day: null, log: [], sign: '' };
let ach = null;
let ticker = null;
let sinceSave = 0;

// ---------- loading ----------

async function loadAll() {
  const prefs = store.get(PREFS) || {};
  setLang(prefs.lang || 'it');
  ui.speed = prefs.speed ?? 1;
  const [wasm, ingredients, recipes, art] = await Promise.all([
    fetch('vendor/openinn/openinn.wasm').then((r) => r.arrayBuffer()),
    fetch('data/ingredients.json').then((r) => (r.ok ? r.json() : { items: [] })).catch(() => ({ items: [] })),
    fetch('data/recipes.json').then((r) => r.json()),
    fetch('data/art.json').then((r) => (r.ok ? r.json() : { items: [] })).catch(() => ({ items: [] })),
  ]);
  window.WavedashHook?.progress(0.6);
  engine = await engineFrom(wasm);
  for (const it of ingredients.items || []) DATA.ingredients[it.id] = it;
  for (const r of recipes.recipes || []) DATA.recipes[r.id] = r;
  for (const a of art.items || []) DATA.art[`${a.group}/${a.id}`] = a;
  const names = new Set(Object.values(SCENARIOS).flatMap((s) => rulesetNames(Object.keys(SCENARIOS).find((k) => SCENARIOS[k] === s))));
  await Promise.all([...names].map(async (n) => { FILES[n] = await (await fetch(`game/${n}`)).text(); }));
  window.WavedashHook?.progress(0.9);
}

function filesFor(scenario) { return rulesetNames(scenario).map((n) => [n, FILES[n]]); }

// ---------- names and numbers ----------

function ingName(id) {
  const d = DATA.ingredients[id];
  if (getLang() === 'en' && d?.en) return d.en;
  return G?.ingredient(id)?.name ?? d?.it ?? id;
}
function ingLatin(id) { return DATA.ingredients[id]?.la || ''; }
function recipeName(id) {
  const r = DATA.recipes[id];
  if (!r) return G?.recipe(id)?.name ?? id;
  return getLang() === 'en' ? r.en : r.it;
}
function lotName(l) {
  if (l.kind === 'ingredient') return ingName(l.item);
  if (l.recipe) return recipeName(l.recipe);
  return nameOf('form', l.name, l.name);
}
function guestName(kind) { return nameOf('guest', kind, G.catalog.guests.find((g) => g.id === kind)?.name); }
function ailmentName(id) { return nameOf('ailment', id, G.ailment(id)?.name); }
function virtueName(id) { return nameOf('virtue', id, G.craft.virtues.find((v) => v.id === id)?.name); }
function techniqueName(id) { return nameOf('technique', id, G.craft.techniques.find((x) => x.id === id)?.name); }
function unitName(id) { return nameOf('unit', id, G.catalog.units.find((u) => u.id === id)?.name); }
function seasonName(id) { return nameOf('season', id, G.craft.calendar.seasons.find((s) => s.id === id)?.name); }
/** A ruleset text (Italian there) in the current language. */
function textOf(key, italian) { return getLang() === 'en' && TEXTS_EN[key] ? TEXTS_EN[key] : italian || ''; }
function fmtN(x) { return Number.isInteger(x) ? String(x) : (Math.round(x * 100) / 100).toString(); }
function soldi(x) { return `${fmtN(Math.round(x * 10) / 10)} ${t('ui.soldi')}`; }

const ORD_IT = ['', 'primo', 'secondo', 'terzo', 'quarto'];
const ORD_EN = ['', 'first', 'second', 'third', 'fourth'];
function deg(v) {
  const a = Math.abs(v);
  const whole = Math.round(a * 2) / 2;
  if (whole < 0.5) return null;
  const n = Math.floor(whole);
  const half = whole - n >= 0.5;
  const ord = getLang() === 'en' ? ORD_EN : ORD_IT;
  if (!half) return t('ui.deg.whole', { d: ord[Math.min(4, n)] });
  if (n === 0) return t('ui.deg.slight');
  return t('ui.deg.between', { a: ord[Math.min(4, n)], b: ord[Math.min(4, n + 1)] });
}
/** "hot in the second degree, dry in the first". */
function degrees(q) {
  const parts = [];
  const axes = G.craft.axes;
  axes.forEach((ax, i) => {
    const v = Array.isArray(q) ? q[i] : (q[ax.id] || 0);
    const d = deg(v);
    if (!d) return;
    const pole = v > 0 ? ax.poles[1] : ax.poles[0];
    const name = getLang() === 'en' ? NAMES_EN.axis[ax.id][v > 0 ? 1 : 0] : pole;
    parts.push(`${name} ${d}`);
  });
  return parts.length ? parts.join(', ') : t('ui.temperate');
}
function qArr(q) { return G.craft.axes.map((ax) => (Array.isArray(q) ? q[G.craft.axes.indexOf(ax)] : (q[ax.id] || 0))); }
function chartLabels() {
  const en = getLang() === 'en';
  return { hot: en ? 'hot' : 'caldo', cold: en ? 'cold' : 'freddo', dry: en ? 'dry' : 'secco', moist: en ? 'moist' : 'umido' };
}

// ---------- images ----------

function ingImage(id, cls = '') {
  const d = DATA.ingredients[id];
  if (d?.image?.file) return `<img class="ing-img ${cls}" src="${esc(d.image.file)}" alt="${esc(ingName(id))}" loading="lazy">`;
  const ing = G.ingredient(id);
  return `<span class="ing-img jar-img ${cls}">${albarello(id, ingLatin(id) || ing?.name || id, ing?.kind, { poison: ing?.poison })}</span>`;
}
function formIcon(lot) {
  const tech = lot.technique;
  const map = { polverizzare: 'forma-polvere', infondere: 'forma-decotto', distillare: 'forma-acqua', mescolare: 'forma-elettuario', conservare: 'forma-sciroppo', unguento: 'forma-unguento' };
  return `icons/ui/${map[tech] || 'bottiglie'}.png`;
}
function lotIcon(l, size = 44) {
  if (l.kind === 'ingredient') {
    const ing = G.ingredient(l.item);
    return `<span class="lot-jar">${albarello(l.item, ingLatin(l.item) || ing?.name || l.item, ing?.kind, { poison: l.poison, w: size * 0.66 })}</span>`;
  }
  return `<img class="lot-icon" src="${formIcon(l)}" alt="" width="${size}" height="${size}">`;
}
function portrait(kind) {
  const a = DATA.art[`customers/${kind}`];
  if (a) return `<img class="portrait" src="${esc(a.file)}" alt="${esc(guestName(kind))}" loading="lazy">`;
  return `<span class="portrait">${figure(kind)}</span>`;
}
function artImg(key, cls = '') {
  const a = DATA.art[key];
  return a ? `<figure class="art ${cls}"><img src="${esc(a.file)}" alt="${esc(a.title)}" loading="lazy"><figcaption>${esc(a.credit || a.title)}</figcaption></figure>` : '';
}
const icon = (n, cls = '') => `<img class="icon ${cls}" src="icons/ui/${n}.png" alt="" width="28" height="28">`;

// ---------- the game ----------

function startGame(scenario, seed, commands = null, sign = '') {
  G = new Game(engine, filesFor(scenario), scenario, seed, commands);
  ui.sign = sign || t('sign.default');
  ui.log = [];
  ui.day = newDay();
  ui.guest = null;
  ui.lab.parts = {};
  ui.lab.recipe = '';
  ach = trackAchievements(() => window.openachievements);
  show('game');
  if (!commands) {
    G.events.forEach(onEvent);
    save();
    help(true);
  }
  renderAll();
  startTicker();
}

function newDay() { return { earned: 0, spent: 0, served: 0, cured: 0, harmed: 0, away: 0, start: G?.money ?? 0 }; }

function save() {
  if (!G) return;
  const s = G.save();
  store.set(SAVE, { ...s, sign: ui.sign, at: Date.now() });
  sinceSave = 0;
}

/** Sends a command; shows its error, handles its events, renders. */
function send(command, { quiet = false } = {}) {
  const r = G.apply(command);
  if (r.error) {
    if (!quiet) toast(engineError(r.error), 'err');
    return false;
  }
  for (const e of r.events) onEvent(e);
  if (command.do !== 'tick' || ++sinceSave >= 20 || r.events.some((e) => e.type === 'phase')) save();
  ach?.after(G);
  if (G.over) endGame();
  return true;
}

// The engine's sentences are English; these are the ones a player meets, in Italian.
const ERRORS_IT = [
  [/^not enough (\w+): ([\d.]+) needed, ([\d.]+) left$/, (m) => `Non basta: servono ${m[2]} ${m[1] === 'Ore' ? 'ore' : m[1]}, ne restano ${m[3]}`],
  [/^not enough Soldi: ([\d.]+) needed$/, (m) => `Non hai abbastanza soldi: ne servono ${m[1]}`],
  [/^not enough (.+): ([\d.]+) needed, ([\d.]+) in stock$/, (m) => `Non basta ${m[1]}: ne servono ${m[2]}, ne hai ${m[3]}`],
  [/^(.+) has not that much (.+)$/, (m) => `${m[1]}: non c'è abbastanza ${m[2]}`],
  [/^(.+) is not open$/, (m) => `${m[1]}: chiuso`],
  [/^trips start in the morning$/, () => 'Si parte la mattina'],
  [/^you can only (\w+) .* while building$/, () => 'Si fa la mattina, a bottega chiusa'],
  [/^the (.+) is not unlocked yet$/, (m) => `${m[1]}: non ancora (serve più reputazione)`],
  [/^they cannot pay ([\d.]+): they have ([\d.]+)$/, (m) => `Non può pagare ${m[1]}: ha ${m[2]} soldi`],
  [/^not enough time left today$/, () => 'Non restano ore di lavoro oggi'],
  [/^(.+) takes at least ([\d.]+) parts$/, (m) => `${m[1]}: almeno ${m[2]} parti`],
  [/^(.+) needs at least (\d+)% of (.+)$/, (m) => `${m[1]}: almeno il ${m[2]}% di ${m[3]}`],
  [/^put something in it$/, () => 'Metti qualcosa nel mortaio'],
  [/^there is not a whole dose left$/, () => 'Non resta una dose intera'],
  [/^no (.+) free to send$/, () => 'Nessun garzone libero da mandare'],
  [/^only you can go to (.+)$/, (m) => `A ${m[1]} puoi andare solo tu`],
  [/^(.+) cannot be reached now$/, (m) => `${m[1]}: non si può andare ora`],
  [/^(\d+) is as many as the shop can keep$/, (m) => `La bottega ne tiene al massimo ${m[1]}`],
  [/^no (.+) will come yet$/, (m) => `Nessun ${m[1]} verrebbe ancora: serve più reputazione`],
  [/^the lot is assayed already$|^that lot is assayed already$/, () => 'Già saggiato'],
  [/^these parts do not make (.+) as it is written$/, (m) => `Queste parti non fanno ${m[1]} come è scritta`],
  [/^(.+) needs (.+)$/, (m) => `${m[1]}: serve ${m[2]}`],
  [/^something already stands there$/, () => 'Lì c\'è già qualcosa'],
];
function engineError(text) {
  if (getLang() !== 'it') return text;
  for (const [re, f] of ERRORS_IT) { const m = re.exec(text); if (m) return f(m); }
  return text;
}

function onEvent(e) {
  const d = ui.day || (ui.day = newDay());
  switch (e.type) {
    case 'phase':
      if (e.phase === 'mattina' && e.day > 1 && !G.over) {
        const day = ui.day;
        ui.day = newDay();
        queueModal(() => eveningReport(e.day - 1, day));
      }
      break;
    case 'season':
      queueModal(() => seasonBanner(e.season, e.year));
      break;
    case 'arrive': {
      const g = G.view.guests.find((x) => x.id === e.guest);
      log(t('ui.event.arrive', { who: guestName(e.kind) }) + (g?.ailment ? ` · ${ailmentName(g.ailment)}` : ''), 'arrive');
      if (FAMOUS[getLang()][e.kind]) queueModal(() => famousVisit(e.kind));
      sound('bell');
      break;
    }
    case 'dispense': {
      d.earned += e.price;
      d.served += 1;
      if (e.cured) d.cured += 1;
      if (e.harm > 0) d.harmed += 1;
      break;
    }
    case 'leave': {
      const who = guestName(e.kind);
      const key = { cured: 'cured', 'not helped': 'helped', harmed: 'harmed', died: 'died', 'tired of waiting': 'left', 'shown the door': 'sent' }[e.why] || 'left';
      if (key === 'left') d.away += 1;
      log(t(`ui.result.${key}`, { who }), key);
      toast(t(`ui.result.${key}`, { who }), key === 'cured' ? 'good' : key === 'harmed' || key === 'died' ? 'bad' : '');
      if (ui.guest === e.guest) { ui.guest = null; closeModal(); }
      break;
    }
    case 'bought': d.spent += e.cost; log(t('ui.event.bought', { q: fmtN(e.qty), i: ingName(e.item) })); break;
    case 'gathered': {
      const list = e.items.map(([i, n]) => `${ingName(i)} ×${n}`).join(', ');
      log(e.items.length ? t('ui.event.gathered', { list }) : t('ui.event.nothing'), 'good');
      if (!e.helper) queueModal(() => tripReport(e));
      break;
    }
    case 'harvest': log(t('ui.event.harvest', { list: e.items.map(([i, n]) => `${ingName(i)} ×${n}`).join(', ') })); break;
    case 'prepared': log(t('ui.event.prepared', { n: e.recipe ? recipeName(e.recipe) : nameOf('form', e.name, e.name), d: e.doses }), 'good'); sound('mortar'); break;
    case 'spoiled': log(t('ui.event.spoiled', { i: e.item && G.ingredient(e.item) ? ingName(e.item) : e.item }), 'bad'); break;
    case 'assayed': {
      const i = G.ingredient(e.item) ? ingName(e.item) : e.item;
      toast(t(e.false ? 'ui.event.assay_false' : 'ui.event.assay_ok', { i }), e.false ? 'bad' : 'good');
      log(t(e.false ? 'ui.event.assay_false' : 'ui.event.assay_ok', { i }), e.false ? 'bad' : '');
      break;
    }
    case 'inspection': d.spent += e.fine; queueModal(() => inspectionReport(e)); break;
    case 'ceremony': queueModal(() => ceremonyReport(e)); break;
    case 'staff': if (e.why === 'unpaid') log(t('ui.event.staff_unpaid'), 'bad'); break;
    default: break;
  }
  ach?.event(e, G);
}

function log(text, cls = '') {
  const s = G.shop;
  ui.log.unshift({ text, cls, when: `${seasonName(s.season)} ${s.year}, ${t('ui.day')} ${s.season_day}` });
  if (ui.log.length > 200) ui.log.length = 200;
}

// ---------- the clock ----------

function startTicker() {
  clearInterval(ticker);
  ticker = setInterval(() => {
    if (!G || G.over || ui.speed === 0) return;
    if (G.view.phase !== 'giorno' || modalOpen()) return;
    send({ do: 'tick', n: 1 }, { quiet: true });
    renderTick();
  }, ui.speed === 2 ? 110 : 260);
}

// ---------- screens ----------

function show(id) {
  for (const s of $$('.screen')) s.hidden = s.id !== id;
  document.body.dataset.screen = id;
}

function renderTitle() {
  $('#title-art').innerHTML = portico();
  const saved = store.get(SAVE);
  $('#btn-continue').hidden = !saved;
  for (const el of $$('[data-t]')) el.textContent = t(el.dataset.t);
  $('#btn-lang').textContent = t('ui.lang');
  const list = $('#scenarios');
  list.innerHTML = Object.keys(SCENARIOS).map((id) => `<button class="scenario" data-scenario="${id}">
      <b>${esc(t(`scenario.${id}`))}</b><span>${esc(t(`scenario.${id}.text`))}</span></button>`).join('');
  for (const b of $$('.scenario', list)) b.onclick = () => newGameDialog(b.dataset.scenario);
}

function newGameDialog(scenario) {
  const seed = `bologna-${Math.floor(Math.random() * 90000 + 10000)}`;
  openModal(`<h2>${esc(t(`scenario.${scenario}`))}</h2><p>${esc(t(`scenario.${scenario}.text`))}</p>
    <label class="field"><span>${esc(t('ui.sign'))}</span><input id="f-sign" value="${esc(t('sign.default'))}" maxlength="60"></label>
    <label class="field"><span>${esc(t('ui.seed'))}</span><input id="f-seed" value="${esc(seed)}" maxlength="40"></label>
    <p class="disclaimer">${esc(t('ui.disclaimer'))}</p>
    <div class="row"><button class="primary" id="f-go">${esc(t('ui.start'))}</button></div>`, 'narrow');
  $('#f-go').onclick = () => {
    const s = $('#f-seed').value.trim() || seed;
    const sign = $('#f-sign').value.trim();
    closeModal();
    startGame(scenario, s, null, sign);
  };
}

function continueGame() {
  const s = store.get(SAVE);
  if (!s) return;
  try {
    startGame(s.scenario, s.seed, s.commands, s.sign);
    ach?.reset(G);
  } catch (e) {
    console.error(e);
    toast(String(e.message || e), 'err');
  }
}

// ---------- render ----------

function renderAll() {
  if (!G) return;
  renderTop();
  renderScene();
  renderPanel();
}

function renderTick() {
  renderTop();
  renderScene();
  if (ui.tab === 'banco') renderPanel();
}

/** The city's word on the shop now, by its reputation (the final standing is by the score). */
function repRank(r) {
  return r < 0 ? 'disgrazia' : r < 15 ? 'principiante' : r < 35 ? 'onesto' : r < 70 ? 'stimato' : r < 120 ? 'rinomato' : 'celebre';
}

function renderTop() {
  const s = G.shop;
  const v = G.view;
  const open = v.phase === 'giorno';
  $('#top').innerHTML = `
    <div class="sign"><span class="sign-name">${esc(ui.sign)}</span><span class="date">${esc(seasonName(s.season))} ${s.year} · ${t('ui.day')} ${s.season_day} ${t('ui.of')} ${s.season_days}</span></div>
    <div class="stats">
      <span class="stat" title="${esc(t('ui.soldi'))}">${icon('soldi')}<b>${fmtN(Math.round(G.money))}</b></span>
      <span class="stat" title="${esc(t('ui.reputation'))}">${icon('corona')}<b>${fmtN(Math.round(G.reputation))}</b><small>${esc(t(`rank.${repRank(G.reputation)}`))}</small></span>
      <span class="stat" title="${esc(t('ui.hours_left'))}">${icon('candela')}<b>${fmtN(s.time)}</b><small>${esc(t('ui.hours'))}</small></span>
    </div>
    <div class="clock">
      ${open ? `<div class="daybar"><i style="width:${Math.round((100 * v.phase_tick) / Math.max(1, v.phase_length))}%"></i></div>
        <button class="small ${ui.speed === 0 ? 'on' : ''}" data-speed="0" title="${esc(t('ui.pause'))}">❚❚</button>
        <button class="small ${ui.speed === 1 ? 'on' : ''}" data-speed="1" title="${esc(t('ui.play'))}">▶</button>
        <button class="small ${ui.speed === 2 ? 'on' : ''}" data-speed="2" title="${esc(t('ui.fast'))}">▶▶</button>
        <button class="small" id="btn-close-day">${esc(t('ui.close_early'))}</button>`
    : `<button class="primary" id="btn-open">${esc(t('ui.open_shop'))}</button>`}
      <button class="small icon-btn" id="btn-menu" aria-label="${esc(t('ui.menu'))}">☰</button>
    </div>`;
  for (const b of $$('[data-speed]', $('#top'))) b.onclick = () => { ui.speed = Number(b.dataset.speed); store.set(PREFS, { ...(store.get(PREFS) || {}), speed: ui.speed }); startTicker(); renderTop(); };
  const open1 = $('#btn-open');
  if (open1) open1.onclick = () => { if (send({ do: 'next' })) { sound('bell'); renderAll(); } };
  const closeDay = $('#btn-close-day');
  if (closeDay) closeDay.onclick = () => {
    const left = v.phase_length - v.phase_tick;
    if (left > 0) send({ do: 'tick', n: left });
    renderAll();
  };
  $('#btn-menu').onclick = menu;
}

const DECOR = ['A. ROSAR.', 'SYR. VIOL.', 'THERIACA', 'MITHRID.', 'CONF. ALK.', 'DIACATH.', 'MEL ROS.', 'UNG. ROS.', 'PULV. DIAMB.', 'AQ. CINN.', 'OL. HYPER.', 'TROCH. VIP.'];
const DECOR_KIND = ['fiore', 'fiore', 'spezia', 'resina', 'animale', 'erba', 'base', 'fiore', 'spezia', 'legno', 'fiore', 'animale'];

const seenGuests = new Set();

function renderScene() {
  const v = G.view;
  const s = G.shop;
  const open = v.phase === 'giorno';
  const wide = matchMedia('(min-width: 901px)').matches;
  // The shelves: a jar for every lot in stock, the empty ones behind; the remedies in their vessels.
  const lots = s.lots.slice().sort((a, b) => (a.kind === b.kind ? b.qty - a.qty : a.kind === 'product' ? -1 : 1));
  const perRow = wide ? 7 : 7;
  const rows = wide ? 4 : 1;
  const items = [];
  for (let i = 0; i < perRow * rows; i++) {
    const l = lots[i];
    if (l) items.push(`<button class="shelf-item" data-lot="${l.id}" title="${esc(lotName(l))} · ${fmtN(l.qty)}">${lotIcon(l, 64)}</button>`);
    else items.push(`<span class="shelf-item empty" aria-hidden="true">${albarello(`decor${i}`, DECOR[i % DECOR.length], DECOR_KIND[i % DECOR_KIND.length], { w: 40 })}</span>`);
  }
  const shelfRows = [];
  for (let r = 0; r < rows; r++) shelfRows.push(`<div class="shelf-row">${items.slice(r * perRow, (r + 1) * perRow).join('')}</div>`);
  const guests = v.guests.filter((g) => g.ailment);
  const cards = guests.map((g) => {
    const p = g.patience ? Math.max(0, 1 - g.waiting / g.patience) : 1;
    const fresh = !seenGuests.has(g.id);
    seenGuests.add(g.id);
    return `<button class="guest ${ui.guest === g.id ? 'sel' : ''} ${fresh ? 'new' : ''}" data-guest="${g.id}">
      ${portrait(g.kind)}
      <span class="g-name">${esc(guestName(g.kind))}</span>
      <span class="g-ail">${g.asks ? icon('prescrizione', 'tiny') : ''}${esc(ailmentName(g.ailment))}</span>
      <span class="patience" title="${esc(t('ui.patience'))}"><i style="width:${Math.round(p * 100)}%" class="${p < 0.3 ? 'low' : ''}"></i></span>
    </button>`;
  }).join('');
  const croc = G.units('coccodrillo').length ? `<div class="croc" aria-hidden="true">${crocodile()}</div>` : '';
  const sky = open ? (v.phase_tick / Math.max(1, v.phase_length) > 0.75 ? 'dusk' : 'day') : 'dawn';
  const more = lots.length > perRow * rows ? `<span class="more">+${lots.length - perRow * rows}</span>` : '';
  $('#scene').innerHTML = `
    <div class="room">
      <div class="beams"></div>${croc}
      <div class="wall">
        <div class="shelves">${shelfRows.join('')}${more}</div>
        <div class="doorway ${sky}">${doorway(open)}</div>
      </div>
      <div class="counter ${open ? 'open' : 'shut'}">
        <div class="queue">${open ? (cards || `<p class="quiet">${esc(t('ui.no_customers'))}</p>`) : `<p class="quiet">${esc(t('ui.morning'))}</p>`}</div>
      </div>
    </div>`;
  for (const b of $$('.guest', $('#scene'))) b.onclick = () => consult(Number(b.dataset.guest));
  for (const b of $$('button.shelf-item', $('#scene'))) b.onclick = () => lotCard(Number(b.dataset.lot));
}

/** The shop's door onto the portico: arches in perspective, the street's light by the hour. */
function doorway(open) {
  // Across the street, the opposite portico: three arches on pillars, in the light of the hour.
  const arches = [0, 1, 2].map((i) => `<path d="M${14 + i * 46} 210 V150 a20 20 0 0 1 40 0 V210" class="far-arch"/>`).join('');
  return `<svg viewBox="0 0 160 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><clipPath id="dw-clip"><path d="M8 260 V80 a72 72 0 0 1 144 0 V260z"/></clipPath></defs>
    <g clip-path="url(#dw-clip)">
      <rect width="160" height="260" class="sky"/>
      <rect y="110" width="160" height="110" fill="#c46a3c"/>
      <rect y="110" width="160" height="8" fill="#9c4a26"/>
      ${arches}
      <rect y="210" width="160" height="50" fill="#a88a64"/>
      <path d="M0 260 L40 210 M160 260 L120 210" stroke="#8a6a46" stroke-width="2"/>
      ${open ? '' : '<rect width="80" height="260" fill="#5a3720"/><rect x="80" width="80" height="260" fill="#4f301b"/><path d="M80 0 V260" stroke="#2b1d12" stroke-width="3"/><g stroke="#3a2416" stroke-width="2">' + [1, 2, 3, 4, 5, 6].map((k) => `<path d="M8 ${k * 40} H152"/>`).join('') + '</g>'}
    </g>
    <path d="M8 260 V80 a72 72 0 0 1 144 0 V260" fill="none" stroke="#2b1d12" stroke-width="12"/>
    <path d="M2 260 V80 a78 78 0 0 1 156 0 V260" fill="none" stroke="#8a5a33" stroke-width="4"/>
  </svg>`;
}

function crocodile() {
  return `<svg viewBox="0 0 240 70" aria-hidden="true">
    <path d="M120 0 V16 M60 0 V20" stroke="#2b1d12" stroke-width="1.5"/>
    <path d="M4 38 q10 -6 30 -8 l30 -4 q20 -10 50 -10 q40 0 70 10 q20 6 40 14 q-14 2 -30 2 q-10 6 -30 6 q-30 6 -70 4 q-30 0 -50 -6 q-26 -2 -40 -8z" fill="#5d6b3a" stroke="#2b1d12" stroke-width="2"/>
    <path d="M206 40 q-16 -2 -30 0" stroke="#2b1d12" stroke-width="1.5" fill="none"/>
    <path d="M70 40 l-10 18 l-8 2 M150 42 l-6 18 l-8 2 M78 24 l-8 -12 l-8 -2 M156 22 l-4 -12 l-8 -2" stroke="#2b1d12" stroke-width="4" stroke-linecap="round" fill="none"/>
    <path d="M40 34 q60 -14 140 -2" stroke="#3f4a26" stroke-width="5" stroke-dasharray="4 5" fill="none"/>
    <circle cx="196" cy="31" r="2.2" fill="#e9c48d"/>
  </svg>`;
}

const TABS = [
  ['banco', 'medico'], ['lab', 'laboratorio'], ['stock', 'bottiglie'], ['market', 'spezie'], ['trips', 'erbe'], ['build', 'orto'], ['codex', 'antidotario'], ['log', 'registro'],
];

function renderPanel() {
  $('#tabs').innerHTML = TABS.map(([id, ic]) => `<button class="tab ${ui.tab === id ? 'on' : ''}" data-tab="${id}">${icon(ic)}<span>${esc(t(`ui.tab.${id}`))}</span></button>`).join('');
  for (const b of $$('.tab', $('#tabs'))) b.onclick = () => { ui.tab = b.dataset.tab; renderPanel(); $('#panel').scrollTop = 0; };
  const body = $('#panel');
  const f = { banco: panelBanco, lab: panelLab, stock: panelStock, market: panelMarket, trips: panelTrips, build: panelBuild, codex: panelCodex, log: panelLog }[ui.tab];
  f(body);
}

// ---------- the counter ----------

function panelBanco(el) {
  const v = G.view;
  const guests = v.guests.filter((g) => g.ailment);
  if (v.phase !== 'giorno') {
    el.innerHTML = `<div class="hint-card">${icon('candela')}<p>${esc(t('ui.morning'))}</p></div>${morningBox()}`;
    for (const b of $$('[data-recipe]', el)) b.onclick = (e) => { e.preventDefault(); loadRecipe(b.dataset.recipe, 1); };
    for (const b of $$('[data-goto]', el)) b.onclick = () => { ui.tab = b.dataset.goto; renderPanel(); };
    return;
  }
  el.innerHTML = guests.length ? guests.map((g) => `<div class="queue-row">
      ${portrait(g.kind)}<div><b>${esc(guestName(g.kind))}</b><p>“${esc(saying(g))}”</p>
      <button class="primary small" data-consult="${g.id}">${esc(t('ui.dispense'))}…</button></div></div>`).join('')
    : `<div class="hint-card">${icon('medico')}<p>${esc(t('ui.no_customers'))}</p></div>`;
  for (const b of $$('[data-consult]', el)) b.onclick = () => consult(Number(b.dataset.consult));
}

function morningBox() {
  const s = G.shop;
  const season = s.season;
  // What the season brings in, by the ailments' weights.
  const common = G.craft.ailments.filter((a) => seasonWeight(a.id, season) >= 2).map((a) => ailmentName(a.id));
  const ready = G.craft.recipes.filter((r) => r.parts.every(([i, n]) => stockOf(i) >= n));
  const near = G.craft.recipes.filter((r) => !ready.includes(r) && r.parts.filter(([i, n]) => stockOf(i) < n).length === 1).slice(0, 6);
  const products = s.lots.filter((l) => l.kind === 'product');
  return `<div class="morning">
    ${common.length ? `<p>${esc(t('ui.morning.season'))}: <b>${esc(common.join(', '))}</b>.</p>` : ''}
    <p>${esc(t('ui.morning.stock', { p: products.reduce((n, l) => n + Math.floor(l.qty), 0), i: s.lots.filter((l) => l.kind === 'ingredient').length }))}</p>
    ${ready.length ? `<p>${esc(t('ui.morning.ready'))}: ${ready.slice(0, 8).map((r) => `<a href="#" data-recipe="${r.id}">${esc(recipeName(r.id))}</a>`).join(', ')}</p>` : ''}
    ${near.length ? `<p>${esc(t('ui.morning.near'))}: ${near.map((r) => `<a href="#" data-recipe="${r.id}">${esc(recipeName(r.id))}</a>`).join(', ')}</p>` : ''}
    <div class="row left"><button data-goto="market">${icon('spezie', 'tiny')} ${esc(t('ui.tab.market'))}</button><button data-goto="trips">${icon('erbe', 'tiny')} ${esc(t('ui.tab.trips'))}</button><button data-goto="lab">${icon('laboratorio', 'tiny')} ${esc(t('ui.tab.lab'))}</button></div>
    ${todayBox()}</div>`;
}

/** How often an ailment comes in a season: the ruleset's `season` (or `weight`) lines. */
function seasonWeight(ailment, season) {
  const text = FILES['customers.inn'];
  const at = text.indexOf(`ailment ${ailment}\n`);
  if (at < 0) return 0;
  const block = text.slice(at, text.indexOf('\nend', at));
  const lines = block.split('\n').map((l) => l.trim().split(/\s+/));
  const s = lines.find((w) => w[0] === 'season' && w[1] === season);
  if (s) return Number(s[2]);
  if (lines.some((w) => w[0] === 'season')) return 0;
  const w = lines.find((x) => x[0] === 'weight');
  return w ? Number(w[1]) : 1;
}

function todayBox() {
  const s = G.shop;
  const finds = s.sites.filter((x) => x.open).map((x) => `${nameOf('site', x.id, G.craft.sites.find((y) => y.id === x.id).name)}: ${x.finds.slice(0, 5).map(ingName).join(', ')}${x.finds.length > 5 ? '…' : ''}`);
  return `<div class="today"><h4>${esc(t('ui.morning.finds'))}</h4><ul>${finds.map((f) => `<li>${esc(f)}</li>`).join('')}</ul></div>`;
}

function saying(g) {
  const list = SAYS[getLang()][g.ailment] || [''];
  return list[g.id % list.length];
}

function consult(id) {
  const g = G.view.guests.find((x) => x.id === id);
  if (!g) return;
  ui.guest = id;
  const a = G.ailment(g.ailment);
  const target = qArr(a.quality).map((x) => -x);
  const lots = G.shop.lots.filter((l) => l.qty >= 1);
  const products = lots.filter((l) => l.kind === 'product');
  const simples = lots.filter((l) => l.kind === 'ingredient');
  const def = G.catalog.guests.find((x) => x.id === g.kind);
  const tol = { madre: 'child', vecchio: 'old' }[g.kind];
  const row = (l) => {
    const prescribed = g.asks && l.recipe === g.asks;
    return `<label class="lot-row ${prescribed ? 'prescribed' : ''} ${l.spoiled ? 'spoiled' : ''}">
      <input type="radio" name="lot" value="${l.id}">
      ${lotIcon(l, 36)}
      <span class="lr-name"><b>${esc(lotName(l))}</b>${prescribed ? ` <em class="badge">${esc(t('ui.prescribed'))}</em>` : ''}${l.spoiled ? ` <em class="badge bad">${esc(t('ui.spoiled'))}</em>` : ''}${l.false_known ? ` <em class="badge bad">${esc(t('ui.false'))}</em>` : ''}
        <small>${esc(degrees(l.quality))}${virtuesLine(l.virtues)}</small></span>
      <span class="lr-qty">${fmtN(Math.floor(l.qty))} ${esc(t(l.kind === 'product' ? 'ui.doses' : 'ui.units'))}</span>
      <span class="lr-price">${soldi(l.price)}</span>
      ${l.toxic > 0 ? `<span class="tox" title="${esc(t('ui.toxic_warn', { n: fmtN(l.toxic) }))}">☠ ${fmtN(l.toxic)}</span>` : ''}
    </label>`;
  };
  const points = lots.filter((l) => !a.any).slice(0, 40).map((l) => ({ q: l.quality, key: l.id, cls: l.kind }));
  openModal(`<div class="consult">
    <div class="c-head">${portrait(g.kind)}<div>
      <h2>${esc(guestName(g.kind))}</h2>
      ${FAMOUS[getLang()][g.kind] ? `<p class="famous">${esc(FAMOUS[getLang()][g.kind])}</p>` : ''}
      <blockquote>“${esc(saying(g))}”</blockquote>
      <p class="purse">${icon('soldi', 'tiny')} ${esc(t('ui.customer.purse', { n: fmtN(g.purse) }))}${tol ? ` · ${esc(t(`ui.customer.${tol}`))}` : ''}</p>
      ${g.asks ? `<p class="rx">${icon('prescrizione', 'tiny')} ${esc(t('ui.customer.prescription'))}: <b>Recipe ${esc(recipeName(g.asks))}</b></p>` : ''}
    </div></div>
    <div class="c-body">
      <div class="c-judge">
        <h3>${esc(t('ui.customer.reading'))}: ${esc(ailmentName(g.ailment))}</h3>
        ${a.any ? `<p>${esc(t('ui.customer.any'))}</p>` : `<p>${esc(degrees(a.quality))}. <b>${esc(t('ui.customer.wants'))}:</b> ${esc(degrees(target))}.</p>`}
        ${a.wants.length ? `<p><b>${esc(t('ui.customer.virtues'))}:</b> ${a.wants.map(([v, n]) => `${esc(virtueName(v))} (${fmtN(n)})`).join(', ')}</p>` : ''}
        <div class="chart-box" id="c-chart">${galenChart({ target, points, labels: chartLabels(), any: a.any })}</div>
      </div>
      <div class="c-lots">
        <h3>${esc(t('ui.choose_remedy'))}</h3>
        ${lots.length ? '' : `<p class="quiet">${esc(t('ui.nothing_in_stock'))}</p>`}
        ${products.length ? `<h4>${esc(t('ui.remedies'))}</h4>${products.map(row).join('')}` : ''}
        ${simples.length ? `<h4>${esc(t('ui.simples'))}</h4>${simples.map(row).join('')}` : ''}
      </div>
    </div>
    <div class="c-foot">
      <label class="field inline"><span>${esc(t('ui.price'))}</span><input id="c-price" type="number" min="0" step="0.5" inputmode="decimal"></label>
      <label class="check"><input type="checkbox" id="c-free"> ${esc(t('ui.free'))}</label>
      <span class="grow"></span>
      <button id="c-away">${esc(t('ui.send_away'))}</button>
      <button class="primary" id="c-give" disabled>${esc(t('ui.dispense'))}</button>
    </div></div>`, 'wide', () => { ui.guest = null; });
  const radios = $$('input[name=lot]');
  const pick = (lotId) => {
    const l = G.shop.lots.find((x) => x.id === lotId);
    $('#c-give').disabled = !l;
    if (l) $('#c-price').value = fmtN(l.price);
    $('#c-chart').innerHTML = galenChart({ target, points, labels: chartLabels(), any: a.any, mark: l && !a.any ? l.quality : null });
    for (const r of radios) r.closest('.lot-row').classList.toggle('on', Number(r.value) === lotId);
  };
  for (const r of radios) r.onchange = () => pick(Number(r.value));
  const pre = g.asks && radios.find((r) => G.shop.lots.find((l) => l.id === Number(r.value))?.recipe === g.asks);
  if (pre) { pre.checked = true; pick(Number(pre.value)); }
  $('#c-free').onchange = () => { $('#c-price').disabled = $('#c-free').checked; };
  $('#c-give').onclick = () => {
    const r = radios.find((x) => x.checked);
    if (!r) return;
    const price = $('#c-free').checked ? 0 : Number($('#c-price').value);
    const ok = send({ do: 'dispense', guest: id, lot: Number(r.value), price: Number.isFinite(price) ? price : undefined });
    if (ok) { closeModal(); sound('coin'); renderAll(); }
  };
  $('#c-away').onclick = () => { if (send({ do: 'eject', guest: id })) { closeModal(); renderAll(); } };
  void def;
}

function virtuesLine(v) {
  const vs = G.craft.virtues.map((x, i) => [x.id, v[i]]).filter(([, n]) => n >= 0.3).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return vs.length ? ` · ${vs.map(([id, n]) => `${virtueName(id)} ${fmtN(n)}`).join(', ')}` : '';
}

// ---------- the laboratory ----------

function stockOf(id) { return G.stock(id); }
const TECH_ART = { polverizzare: 'macinazione', infondere: 'decozione', distillare: 'distillazione', mescolare: 'elettuari', conservare: 'sciroppi', unguento: 'unguenti' };

function panelLab(el) {
  const L = ui.lab;
  const techs = G.craft.techniques;
  const units = new Set(G.view.units.map((u) => u.unit));
  const recipes = G.craft.recipes.slice().sort((a, b) => recipeName(a.id).localeCompare(recipeName(b.id)));
  const parts = Object.entries(L.parts).filter(([, n]) => n > 0);
  const pv = parts.length ? G.preview(L.method, parts) : null;
  const r = pv?.recipe ? DATA.recipes[pv.recipe] : null;
  const tech = techs.find((x) => x.id === L.method);
  const inStock = G.craft.ingredients.filter((i) => stockOf(i.id) > 0 || L.parts[i.id]);
  const q = L.search.trim().toLowerCase();
  const shown = inStock.filter((i) => !q || ingName(i.id).toLowerCase().includes(q) || ingLatin(i.id).toLowerCase().includes(q));
  const rd = L.recipe ? G.recipe(L.recipe) : null;
  const missing = rd ? rd.parts.filter(([i, n]) => stockOf(i) + 1e-9 < n * L.scale) : [];
  el.innerHTML = `<div class="lab">
    <div class="techs">${techs.map((x) => {
      const ok = !x.at.length || x.at.some((a) => units.has(a.unit));
      return `<button class="tech ${x.id === L.method ? 'on' : ''} ${ok ? '' : 'off'}" data-tech="${x.id}">
        ${icon({ polverizzare: 'mortaio', infondere: 'fornello', distillare: 'alambicco', mescolare: 'laboratorio', conservare: 'forma-sciroppo', unguento: 'forma-unguento' }[x.id])}
        <b>${esc(techniqueName(x.id))}</b><small>${esc(t('ui.lab.time', { n: x.time }))}${ok ? '' : ` · ${esc(t('ui.lab.needs'))} ${esc(x.at.map((a) => unitName(a.unit)).join(' / '))}`}</small></button>`;
    }).join('')}</div>
    <div class="lab-recipe">
      <label class="field"><span>${esc(t('ui.lab.recipe'))}</span><select id="l-recipe"><option value="">${esc(t('ui.lab.choose_recipe'))}</option>
        ${recipes.map((x) => `<option value="${x.id}" ${x.id === L.recipe ? 'selected' : ''}>${esc(recipeName(x.id))} · ${esc(techniqueName(x.method))}</option>`).join('')}</select></label>
      <label class="field small"><span>${esc(t('ui.lab.scale'))}</span><select id="l-scale">${[0.25, 0.5, 1, 2].map((s) => `<option value="${s}" ${s === L.scale ? 'selected' : ''}>×${s}</option>`).join('')}</select></label>
      ${missing.length ? `<p class="missing">${esc(t('ui.lab.missing'))}: ${missing.map(([i, n]) => `${esc(ingName(i))} ${fmtN(n * L.scale - stockOf(i))}`).join(', ')}</p>` : ''}
    </div>
    <div class="lab-grid">
      <div class="lab-ings">
        <h3>${esc(t('ui.lab.ingredients'))}</h3>
        <input id="l-search" class="search" placeholder="${esc(t('ui.lab.search'))}" value="${esc(L.search)}">
        <div class="ing-list">${shown.map((i) => `<div class="ing-row ${L.parts[i.id] ? 'in' : ''}">
          <span class="ir-jar">${albarello(i.id, ingLatin(i.id) || i.name, i.kind, { poison: i.poison, w: 26 })}</span>
          <span class="ir-name"><b>${esc(ingName(i.id))}</b><small>${esc(degrees(i.quality))}</small></span>
          <span class="ir-stock">${fmtN(stockOf(i.id))}</span>
          <button class="small" data-dec="${i.id}" aria-label="−">−</button><span class="ir-n">${fmtN(L.parts[i.id] || 0)}</span><button class="small" data-inc="${i.id}" aria-label="+">+</button>
        </div>`).join('') || `<p class="quiet">${esc(t('ui.nothing_in_stock'))}</p>`}</div>
      </div>
      <div class="lab-out">
        ${artImg(`techniques/${TECH_ART[L.method]}`, 'small tech-art')}
        <h3>${esc(t('ui.lab.result'))}</h3>
        ${pv ? `<div class="chart-box">${galenChart({ points: [], mark: pv.quality, labels: chartLabels(), size: 220 })}</div>
          <p class="named">${r ? esc(t('ui.lab.named', { name: recipeName(r.id), source: `${r.source.title.split(' ').slice(0, 2).join(' ')} ${r.source.year}${r.source.page ? `, ${r.source.page}` : ''}` })) : esc(t('ui.lab.unnamed', { form: nameOf('form', tech.form, tech.form) }))}</p>
          <dl class="facts"><dt>${esc(t('ui.card.qualities'))}</dt><dd>${esc(degrees(pv.quality))}</dd>
            <dt>${esc(t('ui.card.virtues'))}</dt><dd>${virtuesLine(pv.virtues).slice(3) || '—'}</dd>
            <dt>${esc(t('ui.lab.potency'))}</dt><dd>${fmtN(pv.potency)}</dd>
            <dt>${esc(t('ui.lab.toxic'))}</dt><dd class="${pv.toxic > 0.5 ? 'bad' : ''}">${fmtN(pv.toxic)}</dd>
            <dt>${esc(t('ui.doses'))}</dt><dd>${fmtN(pv.doses)} · ${soldi(pv.price)} / ${esc(t('ui.dose'))}</dd>
            <dt>${esc(t('ui.hours'))}</dt><dd>${fmtN(pv.time)}</dd></dl>
          ${r && G.recipe(r.id)?.public ? `<p class="public">${esc(t('ui.lab.public', { n: G.recipe(r.id).public.days }))}</p>` : ''}
          ${pv.problem ? `<p class="problem">${esc(engineError(pv.problem))}</p>` : ''}
          <div class="row"><button id="l-clear">${esc(t('ui.lab.clear'))}</button><button class="primary" id="l-go" ${pv.problem ? 'disabled' : ''}>${esc(t('ui.lab.prepare'))}</button></div>`
    : `<p class="quiet">${esc(t('ui.lab.empty'))}</p>`}
      </div>
    </div></div>`;
  for (const b of $$('[data-tech]', el)) b.onclick = () => { L.method = b.dataset.tech; renderPanel(); };
  for (const b of $$('[data-inc]', el)) b.onclick = () => { const i = b.dataset.inc; L.parts[i] = Math.min(stockOf(i), (L.parts[i] || 0) + 1); L.recipe = ''; renderPanel(); };
  for (const b of $$('[data-dec]', el)) b.onclick = () => { const i = b.dataset.dec; L.parts[i] = Math.max(0, (L.parts[i] || 0) - 1); L.recipe = ''; renderPanel(); };
  $('#l-search', el).oninput = (e) => { L.search = e.target.value; const pos = e.target.selectionStart; renderPanel(); const s = $('#l-search'); s.focus(); s.setSelectionRange(pos, pos); };
  $('#l-recipe', el).onchange = (e) => loadRecipe(e.target.value, L.scale);
  $('#l-scale', el).onchange = (e) => { L.scale = Number(e.target.value); if (L.recipe) loadRecipe(L.recipe, L.scale); else renderPanel(); };
  const go = $('#l-go', el);
  if (go) go.onclick = () => {
    if (send({ do: 'prepare', method: L.method, parts })) { L.parts = {}; L.recipe = ''; renderAll(); }
  };
  const clear = $('#l-clear', el);
  if (clear) clear.onclick = () => { L.parts = {}; L.recipe = ''; renderPanel(); };
}

function loadRecipe(id, scale = 1) {
  const L = ui.lab;
  L.recipe = id;
  L.scale = scale;
  if (!id) { renderPanel(); return; }
  const r = G.recipe(id);
  L.method = r.method;
  L.parts = {};
  for (const [i, n] of r.parts) L.parts[i] = n * scale;
  ui.tab = 'lab';
  renderPanel();
}

// ---------- the shelves ----------

function panelStock(el) {
  const s = G.shop;
  const lots = s.lots.slice().sort((a, b) => (a.kind === b.kind ? lotName(a).localeCompare(lotName(b)) : a.kind === 'product' ? -1 : 1));
  el.innerHTML = `<p class="poisons">${icon('sepoltura', 'tiny')} ${esc(t('ui.poisons', { n: s.poisons, k: Math.min(s.poisons, s.locks) }))}${s.poisons > s.locks ? ' ⚠' : ''}</p>
    <div class="lots">${lots.map((l) => `<button class="lot ${l.spoiled ? 'spoiled' : ''} ${l.false_known ? 'false' : ''}" data-lot="${l.id}">
      ${lotIcon(l, 52)}<b>${esc(lotName(l))}</b><small>${fmtN(l.qty)} ${esc(t(l.kind === 'product' ? 'ui.doses' : 'ui.units'))} · ${esc(t('ui.age', { n: l.age }))}${l.spoiled ? ` · ${esc(t('ui.spoiled'))}` : ''}${l.false_known === true ? ` · ${esc(t('ui.false'))}` : l.false_known === false ? ` · ${esc(t('ui.genuine'))}` : ''}</small></button>`).join('') || `<p class="quiet">${esc(t('ui.nothing_in_stock'))}</p>`}</div>`;
  for (const b of $$('.lot', el)) b.onclick = () => lotCard(Number(b.dataset.lot));
}

function lotCard(id) {
  const l = G.shop.lots.find((x) => x.id === id);
  if (!l) return;
  if (l.kind === 'ingredient') { ingredientCard(l.item, l); return; }
  const r = l.recipe ? DATA.recipes[l.recipe] : null;
  openModal(`<div class="card product">
    <div class="card-head">${lotIcon(l, 64)}<div><h2>${esc(lotName(l))}</h2><p>${esc(nameOf('technique', l.technique, techniqueName(l.technique)))} · ${fmtN(l.qty)} ${esc(t('ui.doses'))} · ${esc(t('ui.age', { n: l.age }))} · ${l.keeps ? esc(t('ui.keeps', { n: l.keeps })) : esc(t('ui.forever'))}</p>
      ${l.approved ? `<p class="badge good">${esc(t('ui.ceremony'))} ✓</p>` : ''}</div></div>
    <div class="chart-box small">${galenChart({ mark: l.quality, labels: chartLabels(), size: 200 })}</div>
    <dl class="facts"><dt>${esc(t('ui.card.qualities'))}</dt><dd>${esc(degrees(l.quality))}</dd><dt>${esc(t('ui.card.virtues'))}</dt><dd>${virtuesLine(l.virtues).slice(3) || '—'}</dd>
      <dt>${esc(t('ui.lab.potency'))}</dt><dd>${fmtN(l.potency)}</dd><dt>${esc(t('ui.lab.toxic'))}</dt><dd>${fmtN(l.toxic)}</dd><dt>${esc(t('ui.price'))}</dt><dd>${soldi(l.price)}</dd></dl>
    <p>${l.parts.map(([i, n]) => `${esc(ingName(i))} ${fmtN(n)}`).join(' · ')}</p>
    ${r ? `<p class="source">${esc(t('ui.codex.source'))}: ${sourceLink(r.source)}</p>` : ''}
    <div class="row"><button id="lc-discard">${esc(t('ui.discard'))}</button></div></div>`, 'narrow');
  $('#lc-discard').onclick = () => { if (send({ do: 'discard', lot: id })) { closeModal(); renderAll(); } };
}

function sourceLink(src) {
  if (!src) return '';
  const label = `${src.title}${src.place ? `, ${src.place}` : ''}${src.year ? ` ${src.year}` : ''}${src.page ? `, ${src.page}` : ''}`;
  return src.url ? `<a href="${esc(src.url)}" target="_blank" rel="noopener">${esc(label)}</a>` : esc(label);
}

function ingredientCard(id, lot = null) {
  const d = DATA.ingredients[id] || {};
  const ing = G.ingredient(id);
  const inRecipes = G.craft.recipes.filter((r) => r.parts.some(([i]) => i === id));
  const where = [];
  for (const m of G.craft.markets) if (m.sells.some((s) => s.ingredient === id)) where.push(nameOf('market', m.id, m.name));
  for (const s of G.craft.sites) {
    const f = s.finds.find((x) => x.ingredient === id);
    if (f) where.push(`${nameOf('site', s.id, s.name)}${f.seasons.length ? ` (${f.seasons.map(seasonName).join(', ')})` : ''}`);
  }
  for (const u of G.craft.units || []) if (u.grows.some((g) => g.ingredient === id)) where.push(unitName(u.id));
  const links = (d.links && d.links.length ? d.links : ing.refs) || [];
  const kindName = getLang() === 'en' ? NAMES_EN.kind[ing.kind] || ing.kind : KIND_IT[ing.kind] || ing.kind;
  const desc = d.description ? d.description[getLang()] || d.description.en || '' : '';
  openModal(`<div class="card ingredient">
    <div class="card-img">${d.image?.file ? `<img src="${esc(d.image.file)}" alt="${esc(ingName(id))}">` : albarello(id, ingLatin(id) || ing.name, ing.kind, { poison: ing.poison, w: 120 })}
      ${d.image ? `<p class="credit">${esc(d.image.credit || '')}${d.image.page ? ` · <a href="${esc(d.image.page)}" target="_blank" rel="noopener">${esc(t('ui.card.image'))}</a>` : ''}</p>` : ''}</div>
    <div class="card-text">
      <h2>${esc(ingName(id))}</h2>
      <p class="latin">${esc(d.la || '')}${d.taxon ? ` · <i>${esc(d.taxon)}</i>` : ''} · ${esc(kindName)}</p>
      ${desc ? `<p class="desc">${esc(desc)}</p>` : ''}
      ${ing.poison ? `<p class="warn">${esc(t('ui.card.poison'))}</p>` : ''}
      ${ing.toxic > 0 ? `<p class="warn">${esc(t('ui.card.toxic', { n: fmtN(ing.toxic) }))}</p>` : ''}
      <dl class="facts"><dt>${esc(t('ui.card.qualities'))}</dt><dd>${esc(degrees(ing.quality))}</dd>
        <dt>${esc(t('ui.card.virtues'))}</dt><dd>${Object.entries(ing.virtues).map(([v, n]) => `${esc(virtueName(v))} ${fmtN(n)}`).join(', ') || '—'}</dd>
        <dt>${esc(t('ui.card.where'))}</dt><dd>${esc(where.join('; ') || '—')}</dd>
        <dt>${esc(t('ui.price'))}</dt><dd>${esc(t('ui.card.price', { n: fmtN(ing.price) }))}${ing.keeps ? ` · ${esc(t('ui.keeps', { n: ing.keeps }))}` : ''}</dd>
        ${inRecipes.length ? `<dt>${esc(t('ui.card.in_recipes'))}</dt><dd>${inRecipes.map((r) => `<a href="#" data-recipe="${r.id}">${esc(recipeName(r.id))}</a>`).join(', ')}</dd>` : ''}
        <dt>${esc(t('ui.card.names'))}</dt><dd>${esc([d.it || ing.name, d.la, d.en].filter(Boolean).join(' · '))}</dd></dl>
      <h3>${esc(t('ui.card.links'))}</h3>
      <ul class="links">${links.map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.label)}</a></li>`).join('')}</ul>
      ${lot ? `<div class="row">${lot.false_known === null ? `<button id="ic-assay">${icon('bilancia', 'tiny')} ${esc(t('ui.assay'))} (1 ${esc(t('ui.hours'))})</button>` : ''}<button id="ic-discard">${esc(t('ui.discard'))}</button></div>` : ''}
    </div></div>`, 'wide');
  for (const a of $$('[data-recipe]')) a.onclick = (e) => { e.preventDefault(); recipeCard(a.dataset.recipe); };
  const as = $('#ic-assay');
  if (as) as.onclick = () => { if (send({ do: 'assay', lot: lot.id })) { closeModal(); renderAll(); } };
  const di = $('#ic-discard');
  if (di) di.onclick = () => { if (send({ do: 'discard', lot: lot.id })) { closeModal(); renderAll(); } };
}

function recipeCard(id) {
  const r = DATA.recipes[id];
  const g = G.recipe(id);
  const uses = r?.uses || {};
  openModal(`<div class="card recipe">
    <div class="card-head">${icon('antidotario')}<div><h2>${esc(recipeName(id))}</h2><p class="latin">${esc(r?.la || '')}</p></div></div>
    <p>${esc(techniqueName(g.method))}${g.public ? ` · ${esc(t('ui.lab.public', { n: g.public.days }))}` : ''}</p>
    <ul class="parts">${g.parts.map(([i, n]) => `<li><a href="#" data-ing="${i}">${esc(ingName(i))}</a> <b>${fmtN(n)}</b> <small>(${fmtN(stockOf(i))})</small></li>`).join('')}</ul>
    ${g.for.length ? `<p><b>${esc(t('ui.codex.for'))}:</b> ${g.for.map((a) => esc(ailmentName(a))).join(', ')}</p>` : ''}
    ${g.invented ? `<p class="warn">${esc(t('ui.codex.invented'))}</p>` : ''}
    ${r ? `<p class="source"><b>${esc(t('ui.codex.source'))}:</b> ${sourceLink(r.source)}</p>
      ${r.source.edition_note ? `<p class="note">${esc(r.source.edition_note)}</p>` : ''}
      ${(r.other_sources || []).length ? `<p class="source"><b>${esc(t('ui.codex.other'))}:</b> ${r.other_sources.map(sourceLink).join('; ')}</p>` : ''}
      <details><summary>${esc(t('ui.codex.uses'))}</summary><p>${esc(uses[getLang()] || uses.it || '')}</p>${uses.source_text ? `<p class="quote">“${esc(uses.source_text)}”</p>` : ''}</details>
      <details><summary>${esc(t('ui.codex.original'))}</summary><ul class="orig">${(r.original_ingredients || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <p><b>${esc(t('ui.codex.simplified'))}:</b> ${esc(r.simplified || '')} ${esc(r.game_note || '')}</p></details>` : ''}
    <div class="row"><button class="primary" id="rc-load">${esc(t('ui.codex.load'))}</button></div></div>`, 'narrow');
  for (const a of $$('[data-ing]')) a.onclick = (e) => { e.preventDefault(); ingredientCard(a.dataset.ing); };
  $('#rc-load').onclick = () => { closeModal(); loadRecipe(id, 1); };
}

// ---------- the market ----------

function panelMarket(el) {
  const s = G.shop;
  const m = s.markets.find((x) => x.id === ui.market) || s.markets[0];
  const def = G.craft.markets.find((x) => x.id === m.id);
  el.innerHTML = `<div class="seg">${s.markets.map((x) => `<button class="${x.id === m.id ? 'on' : ''}" data-market="${x.id}">${esc(nameOf('market', x.id, G.craft.markets.find((y) => y.id === x.id).name))}</button>`).join('')}</div>
    <p class="note">${esc(def.restock ? t('ui.market.restock', { n: def.restock }) : t('ui.market.season'))}${m.id === 'piazza' ? ` · ${esc(t('ui.market.charlatan'))}` : ''}</p>
    <div class="offers">${m.offers.map((o) => `<div class="offer">
      <button class="o-img" data-card="${o.ingredient}">${ingImage(o.ingredient)}</button>
      <span class="o-name"><b>${esc(ingName(o.ingredient))}</b><small>${esc(ingLatin(o.ingredient))} · ${esc(degrees(G.ingredient(o.ingredient).quality))}</small></span>
      <span class="o-qty">${fmtN(o.qty)}</span><span class="o-price">${soldi(o.price)}</span>
      <button class="small" data-buy="${o.ingredient}" data-n="1">+1</button><button class="small" data-buy="${o.ingredient}" data-n="${Math.min(5, o.qty)}">+${fmtN(Math.min(5, o.qty))}</button>
    </div>`).join('') || `<p class="quiet">${esc(t('ui.market.empty'))}</p>`}</div>`;
  for (const b of $$('[data-market]', el)) b.onclick = () => { ui.market = b.dataset.market; renderPanel(); };
  for (const b of $$('[data-buy]', el)) b.onclick = () => { if (send({ do: 'buy', market: m.id, item: b.dataset.buy, qty: Number(b.dataset.n) })) { sound('coin'); renderAll(); } };
  for (const b of $$('[data-card]', el)) b.onclick = () => ingredientCard(b.dataset.card);
}

// ---------- gathering ----------

function panelTrips(el) {
  const s = G.shop;
  const morning = G.view.phase === 'mattina';
  el.innerHTML = `${morning ? '' : `<p class="note">${esc(t('ui.trips.morning'))}</p>`}<div class="sites">${s.sites.map((x) => {
    const def = G.craft.sites.find((y) => y.id === x.id);
    return `<div class="site ${x.open ? '' : 'off'}">
      <h3>${icon(x.id === 'appennino' ? 'strada' : 'erbe')} ${esc(nameOf('site', x.id, def.name))}</h3>
      <p class="note">${esc(t('ui.trips.closes', { n: def.days }))}${def.cost ? ` · ${soldi(def.cost)}` : ''}</p>
      <p><b>${esc(t('ui.trips.finds'))}:</b></p><div class="chips">${x.finds.map((i) => `<button class="chip" data-card="${i}">${esc(ingName(i))}</button>`).join('')}</div>
      <div class="row"><button class="primary" data-go="${x.id}" ${x.open && morning ? '' : 'disabled'}>${icon('carro', 'tiny')} ${esc(t('ui.trips.go'))}</button>
      ${def.helper ? `<button data-send="${x.id}" ${x.helper && x.open ? '' : 'disabled'}>${esc(t('ui.trips.send'))}</button>` : ''}</div></div>`;
  }).join('')}</div>`;
  for (const b of $$('[data-go]', el)) b.onclick = () => { if (send({ do: 'gather', site: b.dataset.go })) renderAll(); };
  for (const b of $$('[data-send]', el)) b.onclick = () => { if (send({ do: 'gather', site: b.dataset.send, helper: true })) renderAll(); };
  for (const b of $$('[data-card]', el)) b.onclick = () => ingredientCard(b.dataset.card);
}

// ---------- building ----------

const GROUPS = {
  equipment: ['mortaio', 'mortaio_bronzo', 'fornello', 'alambicco', 'lambicco'],
  shop: ['scaffale', 'armadio'],
  garden: ['aiuola_rose', 'aiuola_viole', 'aiuola_salvia', 'aiuola_ruta', 'aiuola_camomilla', 'aiuola_menta', 'aiuola_papaveri', 'aiuola_finocchio', 'aiuola_lattuga', 'aiuola_borragine'],
  studio: ['coccodrillo', 'corallo_ramo', 'nautilo', 'pesce_istrice', 'giardino_secco', 'alicorno'],
};
const UNIT_ICON = { mortaio: 'mortaio', mortaio_bronzo: 'macina', fornello: 'fornello', alambicco: 'alambicco', lambicco: 'alambicco', scaffale: 'bottiglie', armadio: 'collegio', coccodrillo: 'studio', corallo_ramo: 'studio', nautilo: 'studio', pesce_istrice: 'studio', giardino_secco: 'libro', alicorno: 'corno' };

/** The reputation a block's `if global Reputazione atLeast N` line asks (the catalog leaves it out). */
function blockLock(kind, id) {
  const text = FILES['spezieria.inn'];
  const at = text.indexOf(`\n${kind} ${id}\n`);
  if (at < 0) return 0;
  const block = text.slice(at, text.indexOf('\nend', at + 1));
  const m = /if global Reputazione atLeast (\d+)/.exec(block);
  return m ? Number(m[1]) : 0;
}
function unitLock(u) { return blockLock('unit', u.id); }

function panelBuild(el) {
  const morning = G.view.phase === 'mattina';
  const units = G.catalog.units;
  const card = (id) => {
    const u = units.find((x) => x.id === id);
    const n = G.units(id).length;
    const room = u.rooms[0];
    const cell = u.rooms.map((r) => G.freeCell(r)).find(Boolean);
    const lock = unitLock(u);
    const locked = G.reputation < lock;
    const grows = (G.craft.units || []).find((x) => x.id === id)?.grows || [];
    const why = locked ? t('ui.build.locked', { n: lock }) : !cell ? (room === 'orto' || room === 'studio' ? t('ui.build.no_room') : t('ui.build.full')) : '';
    return `<div class="unit-card ${locked ? 'locked' : ''}">
      ${icon(UNIT_ICON[id] || (id.startsWith('aiuola') ? 'orto' : 'bottiglie'))}
      <div><b>${esc(unitName(id))}</b><small>${esc(textOf(`unit:${id}`, u.text))}</small>
      ${grows.length ? `<small>${esc(t('ui.build.grows'))}: ${grows.map((g) => `${esc(ingName(g.ingredient))} ${fmtN(g.amount)} (${g.seasons.map(seasonName).join(', ')})`).join('; ')}</small>` : ''}
      ${n ? `<small class="owned">${esc(t('ui.build.owned', { n }))}</small>` : ''}</div>
      <button class="small" data-build="${id}" ${why || !morning ? 'disabled' : ''} title="${esc(why)}">${esc(why || t('ui.build.buy', { n: u.cost }))}</button></div>`;
  };
  const plot = (room) => {
    const c = G.growCell(room);
    const cost = G.catalog.rooms.find((r) => r.id === room).cost;
    return c ? `<button class="small" data-dig="${room}" ${morning ? '' : 'disabled'}>${esc(t(room === 'orto' ? 'ui.build.plot' : 'ui.build.room_plot', { n: cost }))}</button>` : '';
  };
  const staff = G.craft.staff.map((s) => {
    const n = G.global(s.global);
    const lock = blockLock('staff', s.id);
    return `<div class="unit-card ${G.reputation < lock ? 'locked' : ''}">${icon('registro')}<div><b>${esc(nameOf('staff', s.id, s.name))} × ${fmtN(n)}</b><small>${esc(t('ui.build.wage', { n: s.wage, h: s.time }))}</small><small>${esc(textOf(`staff:${s.id}`, s.text))}</small></div>
      <div class="col"><button class="small" data-hire="${s.id}" ${G.reputation < lock || n >= s.max ? 'disabled' : ''}>${esc(G.reputation < lock ? t('ui.build.locked', { n: lock }) : t('ui.build.hire', { n: s.cost }))}</button>
      ${n ? `<button class="small" data-dismiss="${s.id}">${esc(t('ui.build.dismiss'))}</button>` : ''}</div></div>`;
  }).join('');
  el.innerHTML = `${morning ? '' : `<p class="note">${esc(t('ui.build.morning'))}</p>`}
    <h3>${esc(t('ui.build.equipment'))}</h3><div class="units">${GROUPS.equipment.map(card).join('')}</div>
    <h3>${esc(t('ui.build.shop'))}</h3><div class="units">${GROUPS.shop.map(card).join('')}</div>
    <h3>${esc(t('ui.build.garden'))} ${plot('orto')}</h3><div class="units">${GROUPS.garden.map(card).join('')}</div>
    <h3>${esc(t('ui.build.studio'))} ${plot('studio')}</h3>${artImg('scenes/museo', 'small')}<div class="units">${GROUPS.studio.map(card).join('')}</div>
    <h3>${esc(t('ui.build.staff'))}</h3><div class="units">${staff}</div>`;
  for (const b of $$('[data-build]', el)) b.onclick = () => {
    const u = units.find((x) => x.id === b.dataset.build);
    const cell = u.rooms.map((r) => G.freeCell(r)).find(Boolean);
    if (cell && send({ do: 'build', x: cell[0], y: cell[1], unit: u.id })) { sound('coin'); renderAll(); }
  };
  for (const b of $$('[data-dig]', el)) b.onclick = () => {
    const c = G.growCell(b.dataset.dig);
    if (c && send({ do: 'dig', x: c[0], y: c[1], room: b.dataset.dig })) renderAll();
  };
  for (const b of $$('[data-hire]', el)) b.onclick = () => { if (send({ do: 'hire', staff: b.dataset.hire })) renderAll(); };
  for (const b of $$('[data-dismiss]', el)) b.onclick = () => { if (send({ do: 'dismiss', staff: b.dataset.dismiss })) renderAll(); };
}

// ---------- the antidotary (the codex) ----------

function panelCodex(el) {
  const tabs = ['recipes', 'simples', 'ailments', 'history'];
  const q = ui.codexSearch.trim().toLowerCase();
  let body = '';
  if (ui.codex === 'recipes') {
    const list = G.craft.recipes.filter((r) => !q || recipeName(r.id).toLowerCase().includes(q) || (DATA.recipes[r.id]?.la || '').toLowerCase().includes(q))
      .sort((a, b) => recipeName(a.id).localeCompare(recipeName(b.id)));
    body = `<div class="codex-list">${list.map((r) => {
      const d = DATA.recipes[r.id];
      const can = r.parts.every(([i, n]) => stockOf(i) >= n);
      return `<button class="codex-item ${can ? 'can' : ''}" data-recipe="${r.id}">${icon({ polverizzare: 'forma-polvere', infondere: 'forma-decotto', distillare: 'forma-acqua', mescolare: 'forma-elettuario', conservare: 'forma-sciroppo', unguento: 'forma-unguento' }[r.method], 'tiny')}
        <span><b>${esc(recipeName(r.id))}</b><small>${esc(techniqueName(r.method))} · ${esc(r.for.map(ailmentName).join(', '))}</small><small class="src">${esc(d ? `${d.source.title.split(/[\s(]/).slice(0, 2).join(' ')} ${d.source.year}` : '')}</small></span></button>`;
    }).join('')}</div>`;
  } else if (ui.codex === 'simples') {
    const list = G.craft.ingredients.filter((i) => !q || ingName(i.id).toLowerCase().includes(q) || ingLatin(i.id).toLowerCase().includes(q))
      .sort((a, b) => ingName(a.id).localeCompare(ingName(b.id)));
    body = `<div class="simples">${list.map((i) => `<button class="simple" data-card="${i.id}">${ingImage(i.id)}<b>${esc(ingName(i.id))}</b><small>${esc(ingLatin(i.id))}</small></button>`).join('')}</div>`;
  } else if (ui.codex === 'ailments') {
    body = `<div class="ailments">${G.craft.ailments.map((a) => {
      const rs = G.craft.recipes.filter((r) => r.for.includes(a.id));
      return `<div class="ailment"><h4>${esc(ailmentName(a.id))}</h4>
        <p>${a.any ? esc(t('ui.customer.any')) : `${esc(t('ui.codex.reading'))}: ${esc(degrees(a.quality))} → ${esc(degrees(qArr(a.quality).map((x) => -x)))}`}</p>
        ${a.wants.length ? `<p>${esc(t('ui.customer.virtues'))}: ${a.wants.map(([v, n]) => `${esc(virtueName(v))} ${fmtN(n)}`).join(', ')}</p>` : ''}
        ${rs.length ? `<p>${esc(t('ui.codex.remedies'))}: ${rs.map((r) => `<a href="#" data-recipe="${r.id}">${esc(recipeName(r.id))}</a>`).join(', ')}</p>` : ''}</div>`;
    }).join('')}</div>`;
  } else {
    body = historyHtml();
  }
  el.innerHTML = `<div class="seg">${tabs.map((x) => `<button class="${x === ui.codex ? 'on' : ''}" data-codex="${x}">${esc(t(`ui.codex.${x}`))}</button>`).join('')}</div>
    ${ui.codex === 'recipes' || ui.codex === 'simples' ? `<input class="search" id="cx-search" placeholder="${esc(t('ui.lab.search'))}" value="${esc(ui.codexSearch)}">` : ''}${body}`;
  for (const b of $$('[data-codex]', el)) b.onclick = () => { ui.codex = b.dataset.codex; renderPanel(); };
  for (const b of $$('[data-recipe]', el)) b.onclick = (e) => { e.preventDefault(); recipeCard(b.dataset.recipe); };
  for (const b of $$('[data-card]', el)) b.onclick = () => ingredientCard(b.dataset.card);
  const s = $('#cx-search', el);
  if (s) s.oninput = (e) => { ui.codexSearch = e.target.value; const pos = e.target.selectionStart; renderPanel(); const n = $('#cx-search'); n.focus(); n.setSelectionRange(pos, pos); };
}

function historyHtml() {
  const jars = Object.values(DATA.art).filter((a) => a.group === 'jars');
  return `<div class="history">${document.getElementById(`history-${getLang()}`).innerHTML}
    ${jars.length ? `<h3>${esc(t('ui.history.jars'))}</h3><div class="jar-gallery">${jars.map((a) => `<figure><img src="${esc(a.file)}" alt="${esc(a.title)}" loading="lazy"><figcaption>${esc(a.title)}</figcaption></figure>`).join('')}</div>` : ''}
    <h3>${esc(t('ui.credits'))}</h3><ul class="credits">${Object.values(DATA.art).map((a) => `<li>${esc(a.credit)}${a.source_page ? ` · <a href="${esc(a.source_page)}" target="_blank" rel="noopener">${esc(a.licence)}</a>` : ''}</li>`).join('')}</ul>
    <p class="note">${esc(t('ui.credits.simples'))}</p></div>`;
}

function panelLog(el) {
  el.innerHTML = `<ol class="log">${ui.log.map((x) => `<li class="${x.cls}"><small>${esc(x.when)}</small> ${esc(x.text)}</li>`).join('')}</ol>`;
}

// ---------- reports ----------

const queue = [];
function queueModal(f) {
  queue.push(f);
  if (!modalOpen()) nextModal();
}
function nextModal() {
  const f = queue.shift();
  if (f) f();
}

function eveningReport(day, d) {
  if (!G) return;
  openModal(`<div class="report"><h2>${icon('candela')} ${esc(t('ui.evening', { n: day }))}</h2>
    <dl class="facts"><dt>${esc(t('ui.evening.served'))}</dt><dd>${d.served}</dd><dt>${esc(t('ui.evening.cured'))}</dt><dd>${d.cured}</dd>
    <dt>${esc(t('ui.evening.away'))}</dt><dd>${d.away}</dd>${d.harmed ? `<dt>${esc(t('ui.evening.harmed'))}</dt><dd class="bad">${d.harmed}</dd>` : ''}
    <dt>${esc(t('ui.evening.earned'))}</dt><dd>${soldi(d.earned)}</dd><dt>${esc(t('ui.evening.spent'))}</dt><dd>${soldi(d.spent)}</dd></dl>
    <div class="row"><button class="primary" id="ev-ok">${esc(t('ui.evening.next'))}</button></div></div>`, 'narrow');
  $('#ev-ok').onclick = closeModal;
}

function seasonBanner(season, year) {
  openModal(`<div class="report season-banner"><h2>${esc(t('ui.season', { s: seasonName(season), y: year }))}</h2>
    ${todayBox()}<div class="row"><button class="primary" id="sb-ok">${esc(t('ui.close'))}</button></div></div>`, 'narrow');
  $('#sb-ok').onclick = closeModal;
}

function famousVisit(kind) {
  openModal(`<div class="report famous-visit">${portrait(kind)}<h2>${esc(guestName(kind))}</h2><p>${esc(FAMOUS[getLang()][kind])}</p>
    <div class="row"><button class="primary" id="fv-ok">${esc(t('ui.close'))}</button></div></div>`, 'narrow');
  $('#fv-ok').onclick = closeModal;
}

function tripReport(e) {
  openModal(`<div class="report">${artImg('scenes/bologna', 'small')}<h2>${icon('erbe')} ${esc(nameOf('site', e.site, G.craft.sites.find((s) => s.id === e.site).name))}</h2>
    <div class="chips">${e.items.map(([i, n]) => `<span class="chip">${esc(ingName(i))} ×${n}</span>`).join('') || esc(t('ui.event.nothing'))}</div>
    <div class="row"><button class="primary" id="tr-ok">${esc(t('ui.close'))}</button></div></div>`, 'narrow');
  $('#tr-ok').onclick = closeModal;
}

function faultList(faults) {
  return `<ul class="faults">${faults.map((f) => `<li>${esc(G.ingredient(f.item) ? ingName(f.item) : f.item)}: ${esc(t(`ui.fault.${f.fault}`))} · ${soldi(f.fine)}</li>`).join('')}</ul>`;
}

function inspectionReport(e) {
  const inquiry = e.why !== 'visit';
  openModal(`<div class="report inspection">${seal()}${artImg('scenes/galeno', 'small')}<h2>${esc(t(inquiry ? 'ui.inspection.inquiry' : 'ui.inspection'))}</h2>
    ${e.faults.length ? faultList(e.faults) : `<p>${esc(t('ui.inspection.clean'))}</p>`}
    ${e.fine ? `<p class="bad"><b>${esc(t('ui.inspection.fine', { n: fmtN(e.fine) }))}</b></p>` : ''}
    <p class="note">${esc(t('ui.reputation'))} ${e.reputation >= 0 ? '+' : ''}${fmtN(Math.round(e.reputation * 10) / 10)}</p>
    <div class="row"><button class="primary" id="in-ok">${esc(t('ui.close'))}</button></div></div>`, 'narrow');
  $('#in-ok').onclick = closeModal;
  sound('seal');
}

function ceremonyReport(e) {
  const r = recipeName(e.recipe);
  openModal(`<div class="report ceremony">${artImg('scenes/teriaca') || artImg('scenes/bottega')}<h2>${esc(t('ui.ceremony'))}: ${esc(r)}</h2>
    <p>${esc(t('ui.ceremony.text'))}</p>
    <p class="${e.ok ? 'good' : 'bad'}"><b>${esc(t(e.ok ? 'ui.ceremony.ok' : 'ui.ceremony.fail', { r }))}</b></p>
    ${e.faults.length ? faultList(e.faults) : ''}
    <div class="row"><button class="primary" id="ce-ok">${esc(t('ui.close'))}</button></div></div>`, 'narrow');
  $('#ce-ok').onclick = closeModal;
}

function endGame() {
  clearInterval(ticker);
  const st = standing(G);
  ach?.ended(G, st);
  const s = G.shop.stats;
  queueModal(() => {
    show('end');
    $('#end-body').innerHTML = `<h1>${esc(t('ui.end.title'))}</h1><p class="sign-name">${esc(ui.sign)}</p>
      <h2>${esc(t('ui.end.standing'))}: ${esc(t(`rank.${st.rank}`))}</h2>
      <p class="score">${esc(t('ui.end.score'))}: <b>${st.score}</b></p>
      <dl class="facts">${Object.entries(st.parts).map(([k, v]) => `<dt>${esc(t(`ui.end.parts.${k}`))}</dt><dd>${v}</dd>`).join('')}</dl>
      <p class="note">${esc(t('ui.end.summary', { d: s.dispensed, c: s.cured, p: s.prepared, i: s.inspections, y: G.shop.year }))}</p>
      <div class="row"><button class="primary" id="end-again">${esc(t('ui.end.again'))}</button><button id="end-title">${esc(t('ui.end.title_screen'))}</button><button id="end-save">${esc(t('ui.download'))}</button></div>`;
    $('#end-again').onclick = () => { store.del(SAVE); toTitle(); newGameDialog(G.scenario); };
    $('#end-title').onclick = () => { store.del(SAVE); toTitle(); };
    $('#end-save').onclick = download;
  });
}

// ---------- modal, toasts, menu ----------

let onClose = null;
function modalOpen() { return $('#dlg').open || window.openachievements?.isListOpen?.(); }
function openModal(html, cls = '', closeHook = null) {
  const d = $('#dlg');
  if (d.open) { onClose?.(); d.close(); }
  d.className = cls;
  $('#dlg-body').innerHTML = html;
  onClose = closeHook;
  d.showModal();
  $('#dlg-body').scrollTop = 0;
}
function closeModal() {
  const d = $('#dlg');
  if (d.open) d.close();
}

function toast(text, cls = '') {
  const el = document.createElement('div');
  el.className = `toast ${cls}`;
  el.textContent = text;
  $('#toasts').append(el);
  setTimeout(() => el.classList.add('out'), 2600);
  setTimeout(() => el.remove(), 3200);
}

function menu() {
  openModal(`<div class="menu-dlg"><h2>${esc(ui.sign)}</h2>
    <button data-m="help">${esc(t('ui.how'))}</button>
    <button data-m="ach">${esc(t('ui.achievements'))}</button>
    <button data-m="history">${esc(t('ui.history'))}</button>
    <button data-m="lang">${esc(t('ui.lang'))}</button>
    <button data-m="save">${esc(t('ui.download'))}</button>
    <button data-m="title">${esc(t('ui.save_quit'))}</button>
    <div class="install-slot"></div></div>`, 'narrow');
  for (const b of $$('[data-m]')) b.onclick = () => {
    const m = b.dataset.m;
    closeModal();
    if (m === 'help') help();
    if (m === 'ach') window.openachievements?.showList?.();
    if (m === 'history') { ui.tab = 'codex'; ui.codex = 'history'; renderPanel(); }
    if (m === 'lang') switchLang();
    if (m === 'save') download();
    if (m === 'title') { save(); toTitle(); }
  };
  window.renderInstall?.();
}

function help(first = false) {
  openModal(`<div class="help">${artImg('scenes/bottega', 'small')}${document.getElementById(`help-${getLang()}`).innerHTML}
    <div class="row"><button class="primary" id="hp-ok">${esc(t('ui.close'))}</button></div></div>`, first ? 'wide first' : 'wide');
  $('#hp-ok').onclick = closeModal;
}

function switchLang() {
  setLang(getLang() === 'it' ? 'en' : 'it');
  store.set(PREFS, { ...(store.get(PREFS) || {}), lang: getLang() });
  localizeAchievements();
  if (G && !$('#game').hidden) renderAll();
  renderTitle();
}

function download() {
  const blob = new Blob([JSON.stringify(store.get(SAVE) || G.save())], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `spezieria-${G?.seed || 'save'}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function toTitle() {
  clearInterval(ticker);
  G = null;
  closeModal();
  queue.length = 0;
  renderTitle();
  show('title');
}

// ---------- sound (a few soft clicks, made here) ----------

let audio = null;
function sound(kind) {
  if ((store.get(PREFS) || {}).mute) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    const now = audio.currentTime;
    const o = audio.createOscillator();
    const g = audio.createGain();
    const f = { bell: 880, coin: 1320, mortar: 180, seal: 220 }[kind] || 440;
    o.type = kind === 'mortar' || kind === 'seal' ? 'triangle' : 'sine';
    o.frequency.setValueAtTime(f, now);
    if (kind === 'bell') o.frequency.exponentialRampToValueAtTime(f * 0.75, now + 0.6);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(kind === 'mortar' ? 0.12 : 0.06, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (kind === 'bell' ? 0.9 : 0.25));
    o.connect(g).connect(audio.destination);
    o.start(now);
    o.stop(now + 1);
  } catch { /* no audio */ }
}

// ---------- achievements' words in Italian ----------

let achText = null;
function localizeAchievements() {
  const oa = window.openachievements;
  if (oa?.opts) { oa.opts.unlockedText = t('ui.ach_unlocked'); oa.opts.listTitle = t('ui.achievements'); }
}
window.achText = (v) => {
  if (getLang() !== 'it' || !achText) return null;
  return achText[v.id] || null;
};

// ---------- start ----------

async function main() {
  window.WavedashHook?.progress(0.1);
  try {
    await loadAll();
  } catch (e) {
    console.error(e);
    $('#loading').textContent = String(e.message || e);
    window.WavedashHook?.ready();
    return;
  }
  try { achText = (await (await fetch('achievements-it.json')).json()); } catch { achText = null; }
  localizeAchievements();
  $('#loading').hidden = true;
  renderTitle();
  show('title');
  $('#btn-continue').onclick = continueGame;
  $('#btn-ach').onclick = () => window.openachievements?.showList?.();
  $('#btn-how').onclick = () => help();
  $('#btn-history').onclick = () => openModal(`${historyHtml()}<div class="row"><button class="primary" id="hi-ok">${esc(t('ui.close'))}</button></div>`, 'wide');
  document.addEventListener('click', (e) => { if (e.target.id === 'hi-ok') closeModal(); });
  $('#btn-lang').onclick = switchLang;
  $('#dlg').addEventListener('close', () => {
    const f = onClose; onClose = null; f?.();
    if (G) { renderAll(); setTimeout(nextModal, 60); }
  });
  $('#dlg').addEventListener('click', (e) => { if (e.target === $('#dlg') && !$('#dlg').classList.contains('first')) closeModal(); });
  document.addEventListener('keydown', (e) => {
    if (!G || $('#game').hidden || modalOpen() || e.target.matches('input, select, textarea')) return;
    if (e.key === ' ') { e.preventDefault(); ui.speed = ui.speed ? 0 : 1; startTicker(); renderTop(); }
    const n = Number(e.key);
    if (n >= 1 && n <= TABS.length) { ui.tab = TABS[n - 1][0]; renderPanel(); }
  });
  addEventListener('pagehide', () => { if (G && !G.over) save(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G && !G.over) save(); });
  window.WavedashHook?.ready();
  // A hook for tests and the store's screenshots.
  window.__spezieria = {
    get game() { return G; }, ui, send, renderAll, consult, ingredientCard, recipeCard, loadRecipe, startGame, show, closeModal, modalOpen,
    setSpeed(s) { ui.speed = s; startTicker(); },
  };
}

main();
