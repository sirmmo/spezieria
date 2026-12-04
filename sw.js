// Service worker: makes Spezieria installable and playable offline.
//
// The page, its code, the engine, the ruleset, the data, the fonts and the interface's icons are
// kept when the worker installs, and fetched from the network first afterwards, so a new deploy
// shows up on the next load (and the copy is used when offline); the simples' and the period's
// images are kept the first time they are shown, and served from the cache. Only caches whose
// names start with this game's prefix are ever deleted. Other sites and non-GET requests are never
// touched. The Pages workflow stamps __BUILD__ with the commit; the Wavedash and itch.io builds
// have no service worker at all.

const BUILD = '__BUILD__';            // replaced with the commit id when deploying
const PREFIX = 'spezieria-';
const CACHE = `${PREFIX}${BUILD}`;
const GAME = ['spezieria.inn', 'customers.inn', 'ingredients.inn', 'trade.inn', 'recipes.inn', 'economy.gbx',
  'inn-carriera.inn', 'inn-anno.inn', 'inn-teriaca.inn'].map((f) => `game/${f}`);
const CODE = ['main.js', 'core.js', 'i18n.js', 'art.js', 'achievements.js', 'install.js', 'wavedash.js'].map((f) => `js/${f}`);
const UI = ['laboratorio', 'erbe', 'spezie', 'bilancia', 'soldi', 'libri', 'libro', 'ricetta', 'collegio', 'medico', 'fornello',
  'alambicco', 'bottiglie', 'orto', 'bende', 'chirurgia', 'sepoltura', 'candela', 'studio', 'carro', 'corona', 'macina', 'registro',
  'strada', 'tesoro', 'festa', 'secchio', 'lente', 'forma-acqua', 'forma-sciroppo', 'forma-elettuario', 'forma-decotto',
  'forma-unguento', 'forma-polvere', 'mortaio', 'prescrizione', 'antidotario', 'corno'].map((n) => `icons/ui/${n}.png`);
const CORE = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'achievements.json', 'achievements-it.json',
  'vendor/openinn/openinn.wasm', 'vendor/openachievements/openachievements.js', 'vendor/openachievements/openachievements.wasm',
  'data/ingredients.json', 'data/recipes.json', 'data/art.json',
  'fonts/im-fell-english.woff2', 'fonts/im-fell-english-italic.woff2', 'fonts/im-fell-english-sc.woff2',
  'fonts/im-fell-dw-pica.woff2', 'fonts/im-fell-dw-pica-italic.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
  ...GAME, ...CODE, ...UI,
];
const STATIC = /\.(png|jpe?g|woff2?|wasm)$/;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

const inScope = (url) => {
  const scope = new URL(self.registration.scope);
  return url.origin === scope.origin && url.pathname.startsWith(scope.pathname);
};

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || !inScope(url)) return;
  event.respondWith(STATIC.test(url.pathname) ? cacheFirst(req) : networkFirst(req));
});

async function cacheFirst(req) {
  const hit = await caches.match(req);
  return hit || refresh(req);
}

async function networkFirst(req) {
  try {
    return await refresh(req);
  } catch (err) {
    const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (hit) return hit;
    throw err;
  }
}

async function refresh(req) {
  const res = await fetch(req);
  if (res.ok && res.type === 'basic') {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy));
  }
  return res;
}
