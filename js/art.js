// Drawn things: majolica albarelli for the shelves, the Galenic chart (hot and cold, dry and moist),
// the Bolognese portico of the title, and a plain figure where a customer has no picture. All SVG
// strings, so they scale and print, and cost nothing to download.

const PALETTES = {
  erba: ['#1d4e89', '#5d7a3a', '#c8902e'],
  fiore: ['#1d4e89', '#a4482c', '#c8902e'],
  radice: ['#6b4a2f', '#1d4e89', '#c8902e'],
  seme: ['#c8902e', '#1d4e89', '#5d7a3a'],
  frutto: ['#a4482c', '#c8902e', '#1d4e89'],
  resina: ['#c8902e', '#a4482c', '#1d4e89'],
  spezia: ['#a4482c', '#c8902e', '#2a3f6e'],
  legno: ['#6b4a2f', '#c8902e', '#1d4e89'],
  minerale: ['#2a3f6e', '#7d8fa8', '#c8902e'],
  animale: ['#6b4a2f', '#a4482c', '#c8902e'],
  base: ['#1d4e89', '#c8902e', '#5d7a3a'],
  altro: ['#5d7a3a', '#1d4e89', '#c8902e'],
  veleno: ['#2b1d12', '#a4482c', '#c8902e'],
};

function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** A majolica albarello (drug jar) with its label: kind picks the colours, the id the pattern. */
export function albarello(id, label, kind, { poison = false, w = 64 } = {}) {
  const [a, b, c] = PALETTES[poison ? 'veleno' : kind] || PALETTES.altro;
  const h = hash(id);
  const pattern = h % 4;
  const uid = `j${h.toString(36)}`;
  let deco = '';
  if (pattern === 0) { // leaves (foglie)
    for (let i = 0; i < 5; i++) deco += `<path d="M${12 + i * 10} 40 q4 -7 8 0 q-4 7 -8 0z" fill="${b}"/>`;
  } else if (pattern === 1) { // scales (embricazioni)
    for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) deco += `<path d="M${10 + i * 9 + r * 4.5} ${36 + r * 7} a4.5 4.5 0 0 1 9 0" fill="none" stroke="${b}" stroke-width="1.6"/>`;
  } else if (pattern === 2) { // peacock feather eyes (penna di pavone)
    for (let i = 0; i < 4; i++) deco += `<ellipse cx="${16 + i * 11}" cy="40" rx="3.5" ry="5" fill="${c}" stroke="${b}" stroke-width="1.2"/><circle cx="${16 + i * 11}" cy="40" r="1.4" fill="${a}"/>`;
  } else { // zigzag band
    let d = 'M10 37';
    for (let i = 0; i < 9; i++) d += ` l${3.1} ${i % 2 ? -5 : 5}`;
    deco += `<path d="${d}" fill="none" stroke="${b}" stroke-width="2"/><path d="${d.replace('37', '43')}" fill="none" stroke="${c}" stroke-width="1.4"/>`;
  }
  const text = esc(label.length > 14 ? `${label.slice(0, 13)}.` : label);
  return `<svg class="jar" viewBox="0 0 64 96" width="${w}" height="${w * 1.5}" role="img" aria-label="${esc(label)}">
  <defs>
    <linearGradient id="${uid}g" x1="0" x2="1"><stop offset="0" stop-color="#d9cdb0"/><stop offset=".35" stop-color="#fbf5e6"/><stop offset=".7" stop-color="#efe5cc"/><stop offset="1" stop-color="#bfae8a"/></linearGradient>
    <clipPath id="${uid}c"><path d="M8 18 q-3 4 -1 14 q3 18 0 34 q-2 12 2 16 h46 q4 -4 2 -16 q-3 -16 0 -34 q2 -10 -1 -14 z"/></clipPath>
  </defs>
  <ellipse cx="32" cy="91" rx="25" ry="3.5" fill="rgba(0,0,0,.25)"/>
  <path d="M8 18 q-3 4 -1 14 q3 18 0 34 q-2 12 2 16 h46 q4 -4 2 -16 q-3 -16 0 -34 q2 -10 -1 -14 z" fill="url(#${uid}g)" stroke="#5c4a33" stroke-width="1"/>
  <g clip-path="url(#${uid}c)">
    <rect x="0" y="18" width="64" height="7" fill="${a}"/>
    <rect x="0" y="30" width="64" height="19" fill="${c}" opacity=".25"/>
    ${deco}
    <rect x="0" y="49" width="64" height="2.2" fill="${a}"/>
    <rect x="0" y="74" width="64" height="2.2" fill="${a}"/>
    <rect x="0" y="79" width="64" height="8" fill="${b}"/>
  </g>
  <path d="M12 53 h40 q3 5 0 12 h-40 q-3 -6 0 -12z" fill="#fbf5e6" stroke="${a}" stroke-width="1"/>
  ${text ? `<text x="32" y="61.6" text-anchor="middle" font-family="'Fell', serif" font-style="italic" font-size="${text.length > 10 ? 6.2 : 7.4}" fill="#2b1d12">${text}</text>` : '<path d="M20 59.5 h24 M24 63 h16" stroke="#8a7a60" stroke-width=".8"/>'}
  <path d="M10 18 q22 -5 44 0 v-6 q-22 -6 -44 0z" fill="#efe5cc" stroke="#5c4a33" stroke-width="1"/>
  <path d="M14 11 q18 -9 36 0 v-2 q-18 -5 -36 0z" fill="#a98b5d" stroke="#5c4a33" stroke-width=".8"/>
  ${poison ? `<path d="M26 66 l12 8 m0 -8 l-12 8" stroke="#a4482c" stroke-width="2.4" stroke-linecap="round"/>` : ''}
</svg>`;
}

/**
 * The Galenic chart: hot to the right, cold to the left; dry above, moist below, in degrees.
 * target: [caldo, secco] (the remedy wanted), points: [{q:[c,s], label, cls, key}], mark: [c,s].
 */
export function galenChart({ target = null, points = [], mark = null, range = 4, labels, size = 260, any = false } = {}) {
  const pad = 26;
  const s = (size - pad * 2) / (range * 2);
  const X = (v) => pad + (v + range) * s;
  const Y = (v) => pad + (range - v) * s;
  let grid = '';
  for (let i = -range; i <= range; i++) {
    const strong = i === 0;
    grid += `<line x1="${X(i)}" y1="${Y(range)}" x2="${X(i)}" y2="${Y(-range)}" class="${strong ? 'axis' : 'grid'}"/>`;
    grid += `<line x1="${X(-range)}" y1="${Y(i)}" x2="${X(range)}" y2="${Y(i)}" class="${strong ? 'axis' : 'grid'}"/>`;
  }
  const L = labels || { hot: 'caldo', cold: 'freddo', dry: 'secco', moist: 'umido' };
  let marks = '';
  if (target && !any) {
    const [tx, ty] = target;
    marks += `<circle cx="${X(tx)}" cy="${Y(ty)}" r="${s * 1.6}" class="halo"/><circle cx="${X(tx)}" cy="${Y(ty)}" r="${s * 0.8}" class="halo2"/>`;
    marks += `<path d="M${X(tx) - 7} ${Y(ty) - 7} l14 14 m0 -14 l-14 14" class="target"/>`;
  }
  for (const p of points) {
    const [px, py] = p.q;
    marks += `<g class="pt ${p.cls || ''}" data-key="${esc(p.key ?? '')}"><circle cx="${X(px)}" cy="${Y(py)}" r="5.5"/>${p.label ? `<text x="${X(px) + 8}" y="${Y(py) + 4}">${esc(p.label)}</text>` : ''}</g>`;
  }
  if (mark) marks += `<g class="pt mark"><circle cx="${X(mark[0])}" cy="${Y(mark[1])}" r="8"/><circle cx="${X(mark[0])}" cy="${Y(mark[1])}" r="3"/></g>`;
  if (any) marks += `<text x="${size / 2}" y="${size / 2 - 6}" text-anchor="middle" class="any">∗</text>`;
  return `<svg class="galen" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(L.hot)} / ${esc(L.cold)}, ${esc(L.dry)} / ${esc(L.moist)}">
  <rect x="${pad}" y="${pad}" width="${size - pad * 2}" height="${size - pad * 2}" class="field"/>
  <rect x="${X(0)}" y="${pad}" width="${(size - pad * 2) / 2}" height="${(size - pad * 2) / 2}" class="q choler"/>
  <rect x="${pad}" y="${pad}" width="${(size - pad * 2) / 2}" height="${(size - pad * 2) / 2}" class="q melan"/>
  <rect x="${X(0)}" y="${Y(0)}" width="${(size - pad * 2) / 2}" height="${(size - pad * 2) / 2}" class="q blood"/>
  <rect x="${pad}" y="${Y(0)}" width="${(size - pad * 2) / 2}" height="${(size - pad * 2) / 2}" class="q phlegm"/>
  ${grid}
  <text x="${size - 4}" y="${Y(0) - 5}" text-anchor="end" class="lab">${esc(L.hot)}</text>
  <text x="4" y="${Y(0) - 5}" class="lab">${esc(L.cold)}</text>
  <text x="${X(0) + 5}" y="${pad - 8}" class="lab">${esc(L.dry)}</text>
  <text x="${X(0) + 5}" y="${size - 8}" class="lab">${esc(L.moist)}</text>
  ${marks}
</svg>`;
}

/** The title's view: a Bolognese portico, arches receding, the shop's sign under them. */
export function portico() {
  let arches = '';
  for (let i = 0; i < 6; i++) {
    const x = 40 + i * 150;
    arches += `<path d="M${x} 520 V230 a65 65 0 0 1 130 0 V520z" fill="url(#shade)"/>`;
    arches += `<path d="M${x} 520 V230 a65 65 0 0 1 130 0 V520" class="arch"/>`;
    if (i % 2) arches += `<g transform="translate(${x + 65} 250)"><path d="M0 -40 V-8" stroke="#2b1d12" stroke-width="2"/><rect x="-26" y="-8" width="52" height="34" rx="4" fill="#3a2416" stroke="#c8902e" stroke-width="2"/><circle cy="9" r="8" fill="#c8902e"/></g>`;
    arches += `<rect x="${x - 14}" y="200" width="14" height="320" class="pillar"/>`;
    arches += `<rect x="${x - 20}" y="505" width="26" height="15" class="base"/>`;
  }
  return `<svg class="portico" viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9c48d"/><stop offset="1" stop-color="#c98c55"/></linearGradient>
    <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b4562f"/><stop offset="1" stop-color="#8c3f22"/></linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8c6a4a"/><stop offset="1" stop-color="#4a3424"/></linearGradient>
    <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a2e18" stop-opacity=".75"/><stop offset=".55" stop-color="#7a4a2a" stop-opacity=".45"/><stop offset="1" stop-color="#3a2416" stop-opacity=".6"/></linearGradient>
  </defs>
  <rect width="960" height="540" fill="url(#sky)"/>
  <path d="M0 0 H960 V200 H0z" fill="url(#wall)"/>
  <g opacity=".22" stroke="#5a2512" stroke-width="1">${Array.from({ length: 12 }, (_, r) => `<line x1="0" y1="${r * 17}" x2="960" y2="${r * 17}"/>`).join('')}</g>
  <path d="M0 520 H960 V540 H0z" fill="url(#floor)"/>
  <g class="arches">${arches}</g>
  <g opacity=".5"><path d="M0 200 H960" stroke="#5a2512" stroke-width="4"/></g>
</svg>`;
}

/** A plain figure (a woodcut-like silhouette) for a customer without a picture. */
export function figure(kind) {
  const h = hash(kind);
  const robe = ['#5c3a24', '#3d4a5c', '#6b2f2a', '#4a5a3a', '#5a4a6b'][h % 5];
  return `<svg class="figure" viewBox="0 0 80 100" aria-hidden="true">
  <rect width="80" height="100" fill="#efe3c8"/>
  <circle cx="40" cy="30" r="13" fill="#d9b38c" stroke="#2b1d12" stroke-width="1.4"/>
  <path d="M27 24 q13 -16 26 0 q-4 -9 -13 -9 q-9 0 -13 9z" fill="#2b1d12"/>
  <path d="M14 100 q2 -40 26 -48 q24 8 26 48z" fill="${robe}" stroke="#2b1d12" stroke-width="1.4"/>
  <path d="M33 52 l7 10 l7 -10" fill="none" stroke="#efe3c8" stroke-width="2"/>
</svg>`;
}

/** A small seal of the College of Physicians for the inspection's page. */
export function seal() {
  return `<svg class="seal" viewBox="0 0 100 100" aria-hidden="true">
  <circle cx="50" cy="50" r="46" fill="#8c2f1f"/><circle cx="50" cy="50" r="38" fill="none" stroke="#e9c48d" stroke-width="2"/>
  <path d="M50 22 v56 M34 34 q16 14 32 0 M34 66 q16 -14 32 0" stroke="#e9c48d" stroke-width="3" fill="none"/>
  <circle cx="50" cy="22" r="5" fill="#e9c48d"/>
</svg>`;
}
