// Vale Verde ampliado (330 x 330 m), o mapa do Campo de Honra: relevo, construções, cercas, veículos, árvores e pedras.
// A página e o servidor importam este mesmo arquivo: toda caixa daqui segura jogador e tiro dos dois lados.
// Regras: sorteio com semente fixa e só + - * / e raiz quadrada, para os dois lados montarem a mesma lista.
// Nada além do obelisco pode ficar a menos de OBELISK.clear metros do centro.
import { createTerrain, createWorld, makeBox } from './honor-world.js?v=1';
import { OBELISK } from './honor-config.js?v=1';
export const SIZE = 330, EDGE = SIZE / 2 - .5;

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const mix = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
export function noise2(x, y, z = 0) { const i = Math.floor(x), j = Math.floor(y), f = v => v * v * (3 - 2 * v), u = f(x - i), v = f(y - j); return mix(mix(hash(i, j, z), hash(i + 1, j, z), u), mix(hash(i, j + 1, z), hash(i + 1, j + 1, z), u), v); }
const R = rng(20261227), r2 = v => Math.round(v * 100) / 100, between = (a, b) => a + R() * (b - a), len = (x, z) => Math.sqrt(x * x + z * z);

// ================= Caminhos e água =================
export const ROADS = [
  [[6, -168], [-4, -130], [8, -96], [4, -62], [-3, -34], [0, -12]], [[0, 12], [4, 36], [-4, 62], [2, 96], [12, 128], [4, 168]],
  [[-168, 10], [-128, 2], [-94, 12], [-60, 4], [-34, -3], [-12, 0]], [[12, 0], [36, 4], [64, -4], [98, 6], [130, -4], [168, 2]],
];
export const TRAILS = [
  [[4, -62], [26, -58], [46, -48], [58, -26], [64, -4]], [[64, -4], [58, 22], [44, 44], [20, 54], [-4, 62]], [[-4, 62], [-28, 58], [-46, 42], [-52, 22], [-60, 4]], [[-60, 4], [-58, -20], [-44, -42], [-20, -54], [4, -62]],
  [[8, -96], [36, -90], [66, -84], [92, -66], [104, -34], [98, 6]], [[98, 6], [108, 36], [104, 62], [86, 104], [48, 108], [2, 96]], [[2, 96], [-30, 108], [-62, 100], [-96, 74], [-106, 44], [-94, 12]], [[-94, 12], [-112, -22], [-104, -56], [-76, -86], [-36, -100], [8, -96]],
  [[-150, -146], [-124, -108], [-104, -56], [-44, -42], [-12, -9]], [[148, -150], [118, -112], [92, -66], [46, -48], [11, -10]], [[146, 148], [120, 122], [86, 104], [44, 44], [10, 11]], [[-148, 144], [-118, 112], [-96, 74], [-46, 42], [-10, 10]],
];
export const CREEK = [[-172, 66], [-130, 78], [-92, 86], [-50, 80], [-18, 78], [14, 84], [52, 76], [84, 82], [126, 76], [172, 86]], CREEK_HALF = 2, POND = [70, 80, 11, 8.5];
export function lineDistance(line, x, z) { let best = Infinity; for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], [bx, bz] = line[i], dx = bx - ax, dz = bz - az, k = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), ex = x - ax - dx * k, ez = z - az - dz * k; best = Math.min(best, ex * ex + ez * ez); } return Math.sqrt(best); }
export const roadDistance = (x, z) => Math.min(...ROADS.map(l => lineDistance(l, x, z))), trailDistance = (x, z) => Math.min(...TRAILS.map(l => lineDistance(l, x, z)));
export function waterDistance(x, z) { const px = (x - POND[0]) / POND[2], pz = (z - POND[1]) / POND[3]; return Math.min(lineDistance(CREEK, x, z) - CREEK_HALF, (Math.sqrt(px * px + pz * pz) - 1) * POND[3]); }

// ================= Construções: [tipo, x, z, direção, opções] =================
// Cada uma ganha um pedaço plano de terreno. direção = lado do comprimento.
const PLACES = [
  // Vila Velha (nordeste)
  ['house', 52, -72, [9, 2], { v: 0 }], ['house', 74, -70, [2, 9], { v: 1 }], ['house', 82, -92, [8, -3], { v: 2 }], ['ruined', 60, -96, [9, -1], { v: 0 }], ['house', 108, -78, [3, 8], { v: 3 }], ['ruined', 106, -100, [8, 4], { v: 1 }], ['shed', 92, -48, [6, 2], {}], ['well', 68, -85, [1, 0], {}],
  // Fazenda (sudoeste)
  ['barn', -82, 112, [9, 3], { v: 0 }], ['barn', -118, 92, [2, 9], { v: 1 }], ['house', -58, 122, [9, -2], { v: 1 }], ['silo', -98, 120, [1, 0], {}], ['silo', -103.5, 117.5, [1, 0], {}], ['shed', -76, 90, [7, 1], {}], ['well', -68, 110, [1, 0], {}], ['house', -132, 124, [6, 7], { v: 2 }],
  // Mata (noroeste)
  ['cabin', -88, -76, [8, 3], {}], ['cabin', -124, -88, [2, 7], {}], ['cabin', -66, -112, [7, -2], {}], ['ruined', -130, -48, [5, 6], { v: 2 }],
  // Ruínas (sudeste)
  ['ruined', 72, 118, [9, 2], { v: 0 }], ['ruined', 100, 118, [2, 9], { v: 1 }], ['ruined', 122, 96, [7, -3], { v: 2 }], ['ruined', 54, 132, [6, 5], { v: 1 }], ['house', 126, 54, [8, 2], { v: 0 }],
  // Beira de estrada
  ['barn', -134, -12, [9, 1], { v: 1 }], ['house', 122, 20, [9, 1], { v: 3 }], ['house', 126, -26, [2, 8], { v: 2 }], ['ruined', 22, -128, [8, 3], { v: 0 }], ['house', -26, -136, [9, -1], { v: 0 }], ['shed', 24, 120, [6, -2], {}], ['house', -22, 136, [8, 3], { v: 3 }], ['ruined', 144, 132, [6, -6], { v: 1 }],
  // Perto do centro (dentro da arena menor)
  ['ruined', -34, -30, [7, 4], { v: 0 }], ['house', 38, 28, [8, 3], { v: 1 }], ['shed', -30, 32, [6, -3], {}], ['house', -64, -34, [3, 8], { v: 2 }], ['ruined', 34, -30, [3, 7], { v: 1 }], ['cabin', -22, 66, [8, 1], {}], ['ruined', 66, 38, [7, -3], { v: 2 }],
];
const FOOT = { house: [9, 7], ruined: [9, 7], cabin: [7.6, 6], barn: [15, 9], shed: [6.4, 4.4], silo: [3.4, 3.4], well: [2, 2] };
const unit = ([a, b]) => { const L = len(a, b); return [a / L, b / L]; };
export const BUILDINGS = PLACES.map(([type, x, z, dir, o]) => { const [c, s] = unit(dir), [w, d] = FOOT[type]; return { type, x, z, c, s, w, d, ...o, y: 0 }; });

// ================= Relevo =================
const PADS = BUILDINGS.map(b => ({ x: b.x, z: b.z, c: b.c, s: b.s, w: b.w / 2 + .9, d: b.d / 2 + .9 }));
function rawHeight(x, z) {
  let h = 3.1 * noise2(x / 74 + 5, z / 74 + 9, 1) + 1.5 * noise2(x / 31, z / 31, 2) + .3 * noise2(x / 9, z / 9, 3);
  h = mix(h, h * .55 + 1.1, 1 - smooth(1.5, 7, Math.min(roadDistance(x, z), 9)));
  h *= mix(.04, 1, smooth(-.5, 15, waterDistance(x, z)));
  return h;
}
const CENTER = Math.round(rawHeight(0, 0) * 10) / 10 + .25; for (const p of PADS) p.h = rawHeight(p.x, p.z);
function height(x, z) {
  let h = rawHeight(x, z);
  for (const p of PADS) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx) + Math.abs(dz) > 34) continue; const u = Math.max(0, Math.abs(dx * p.c + dz * p.s) - p.w - 1.5), v = Math.max(0, Math.abs(dz * p.c - dx * p.s) - p.d - 1.5), k = 1 - smooth(0, 6.5, Math.sqrt(u * u + v * v)); if (k > 0) h = mix(h, p.h, k); }
  return mix(CENTER, h, smooth(17, 32, len(x, z)));
}
export const TERRAIN = createTerrain(SIZE + 4, 2, height), PLAZA_Y = CENTER;
for (const b of BUILDINGS) b.y = TERRAIN.at(b.x, b.z);

// ================= Caixas =================
export const BOXES = [];
const grid = new Map(), circles = []; // ocupação para o sorteio
function occupy(x, z, r) { const c = [x, z, r]; circles.push(c); for (let a = Math.floor((x - r) / 12); a <= Math.floor((x + r) / 12); a++) for (let b = Math.floor((z - r) / 12); b <= Math.floor((z + r) / 12); b++) { const k = a * 1000 + b; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(c); } }
function vacant(x, z, r, gap) { const q = r + gap; for (let a = Math.floor((x - q) / 12); a <= Math.floor((x + q) / 12); a++) for (let b = Math.floor((z - q) / 12); b <= Math.floor((z + q) / 12); b++) for (const c of grid.get(a * 1000 + b) || []) { const dx = c[0] - x, dz = c[1] - z, m = c[2] + q; if (dx * dx + dz * dz < m * m) return false; } return true; }
function box(x, z, w, d, y0, y1, c, s, kind, v = 0) { const b = makeBox(r2(x), r2(z), r2(w), r2(d), r2(y0), r2(y1), c, s, kind, v); BOXES.push(b); return b; }
// Conjunto de caixas com a mesma origem, direção e base.
const group = (x, z, c, s, y) => (lx, lz, w, d, y0, h, kind, v) => box(x + lx * c - lz * s, z + lx * s + lz * c, w, d, y + (y0 || -.6), y + y0 + h, c, s, kind, v);

// Obelisco: degraus com cantos recortados; o fuste afina em fatias de 90 cm (a parte visível acompanha com folga de até 3 cm).
{ const put = group(0, 0, 1, 0, CENTER);
  for (const [w, d] of [[5, 3.6], [3.6, 5], [4.4, 4.4]]) put(0, 0, w, d, 0, 1.7, 'obelisk', 1);
  for (const [w, d] of [[3.7, 2.7], [2.7, 3.7], [3.3, 3.3]]) put(0, 0, w, d, 1.7, 1.1, 'obelisk', 2);
  for (let i = 0; i < 8; i++) { const w = SHAFT(2.8 + (i + .5) * .9); put(0, 0, w, w, 2.8 + i * .9, .9, 'obelisk', 3); }
  put(0, 0, 1.5, 1.5, 10, .5, 'obelisk', 4); put(0, 0, .8, .8, 10.5, 1.5, 'obelisk', 5); }
export function SHAFT(y) { return 2.2 - (y - 2.8) / 7.2 * .95; }

const T = .3; // espessura das paredes
// Parede ao longo de X ou Z com aberturas [centro, largura, do chão, até]. broken: topo irregular, sem verga.
function wall(put, axis, at, from, to, h, holes, kind, v, broken) {
  const cuts = holes.map(([m, w, a, b]) => [m - w / 2, m + w / 2, a, b]).sort((p, q) => p[0] - q[0]), piece = (a, b, y0, y1, k = kind) => { if (b - a > .02 && y1 - y0 > .02) axis ? put(at, (a + b) / 2, T, b - a, y0, y1 - y0, k, v) : put((a + b) / 2, at, b - a, T, y0, y1 - y0, k, v); };
  const full = (a, b) => { if (!broken) return piece(a, b, 0, h); const n = Math.max(1, Math.round((b - a) / .9)); for (let i = 0; i < n; i++) piece(mix(a, b, i / n), mix(a, b, (i + 1) / n), 0, broken(mix(a, b, (i + .5) / n))); };
  let q = from; for (const [a, b, y0, y1] of cuts) { full(q, a); if (y0 > 0) piece(a, b, 0, broken ? Math.min(y0, broken((a + b) / 2)) : y0); if (!broken) piece(a, b, y1, h); q = b; } full(q, to);
}
// Telhado de duas águas: por baixo é um forro reto, por cima acompanha a inclinação em degraus.
function roof(put, w, d, h, rise, v, n = 5) { for (let i = 0; i < n; i++) put(0, 0, w + .5, (d + .7) * (1 - (i + .5) / n), h + rise * i / n, rise / n, 'roof', v); }
const HOUSE_H = 2.8, BARN_H = 4.2;
for (const b of BUILDINGS) {
  const put = group(b.x, b.z, b.c, b.s, b.y), x = b.w / 2 - T / 2, z = b.d / 2 - T / 2, win = m => [m, 1.3, .95, 2.15]; occupy(b.x, b.z, len(b.w, b.d) / 2 + .6);
  if (b.type === 'house' || b.type === 'cabin') { const k = b.type === 'cabin' ? 'logs' : 'plaster', o = b.type === 'cabin' ? .8 : 1.3; b.h = HOUSE_H; b.rise = b.type === 'cabin' ? 1.9 : 2.2;
    for (const s of [-1, 1]) { wall(put, 0, s * z, -b.w / 2, b.w / 2, b.h, [[s * o, 1.5, 0, 2.25], win(-s * 2.3)], k, b.v || 0); wall(put, 1, s * x, -z + T / 2, z - T / 2, b.h, [win(s * .4)], k, b.v || 0); }
    if (b.type === 'house') wall(put, 1, -.6, -z + T / 2, z - T / 2, b.h, [[b.v % 2 ? 1.3 : -1.3, 1.5, 0, 2.25]], k, b.v || 0);
    put(b.w / 2 - 1.1, z - 1, 1.3, .8, 0, .78, 'table'); put(-b.w / 2 + .85, -z + .9, .7, .7, 0, .7, 'crate'); roof(put, b.w, b.d, b.h, b.rise, b.type === 'cabin' ? 1 : 0); }
  else if (b.type === 'ruined') { b.h = HOUSE_H; const seed = b.x * 3 + b.z, top = s => m => r2(.55 + 2.25 * smooth(.2, .8, noise2(m * .55 + seed, s * 7 + 3, 11)));
    for (const s of [-1, 1]) { wall(put, 0, s * z, -b.w / 2, b.w / 2, b.h, [[-s * 1.2, 1.7, 0, 2.2], win(s * 2.4)], 'stone', b.v, top(s)); wall(put, 1, s * x, -z + T / 2, z - T / 2, b.h, s > 0 ? [[.6, 1.7, 0, 2.2]] : [], 'stone', b.v, top(s + 5)); }
    put(1.6, 1.4, 1.6, 1.1, 0, .55, 'rubble', 1); put(-2.6, -1.3, 1.1, 1.4, 0, .4, 'rubble', 2); }
  else if (b.type === 'barn') { b.h = BARN_H; b.rise = 2.6;
    for (const s of [-1, 1]) { wall(put, 1, s * x, -z + T / 2, z - T / 2, b.h, [[0, 3.4, 0, 3.3]], 'boards', b.v); wall(put, 0, s * z, -b.w / 2, b.w / 2, b.h, [[s * 3.6, 1.5, 0, 2.25], [-s * 2.2, 1.6, 1.3, 2.5]], 'boards', b.v); }
    put(-3.4, 2.9, 2.4, 1.3, 0, 1.3, 'hay', 0); put(-3.1, 2.9, 1.3, 1.25, 1.3, 1.2, 'hay', 0); put(2, -2.9, 1.3, 2.2, 0, 1.3, 'hay', 0); put(5.6, 3, 1.1, 1.1, 0, 1.1, 'crate'); put(-5.8, -3, 1.2, 1.2, 0, 1.2, 'crate'); roof(put, b.w, b.d, b.h, b.rise, 2, 6); }
  else if (b.type === 'shed') { b.h = 2.5; for (const u of [-1, 1]) for (const v of [-1, 1]) put(u * (b.w / 2 - .15), v * (b.d / 2 - .15), .18, .18, 0, 2.5, 'post'); put(0, 0, b.w + .5, b.d + .5, 2.5, .14, 'roof', 3); wall(put, 0, z, -b.w / 2 + .3, b.w / 2 - 1.6, 1.9, [], 'boards', 1); put(-1.9, -.4, 1.1, 1.1, 0, 1.1, 'crate'); put(1.4, .6, 1.7, .9, 0, .8, 'table'); }
  else if (b.type === 'silo') for (const [c, s] of [[1, 0], [.7071, .7071]]) box(b.x, b.z, 2.75, 2.75, b.y - .6, b.y + 7.4, c, s, 'silo');
  else if (b.type === 'well') for (const [c, s] of [[1, 0], [.7071, .7071]]) box(b.x, b.z, 1.55, 1.55, b.y - .6, b.y + .9, c, s, 'well');
}
const free = (x, z, r, gap = 1.1) => len(x, z) - r > OBELISK.clear + 1 && Math.abs(x) + r < EDGE - 1 && Math.abs(z) + r < EDGE - 1 && vacant(x, z, r, gap);
const base = (x, z) => TERRAIN.at(x, z);

// ---------- Veículos abandonados ----------
export const VEHICLES = [];
function vehicle(type, x, z, dir, v = 0) { const [c, s] = unit(dir), y = base(x, z), put = group(x, z, c, s, y); if (!free(x, z, 2.4, .4)) return; occupy(x, z, 2.5); VEHICLES.push({ type, x, z, c, s, y, v }); const wheels = (xs, w, r) => { for (const q of xs) for (const k of [-1, 1]) put(q, k * w, r * 2, .24, .02, r * 2 - .02, 'wheel'); };
  if (type === 'car') { put(0, 0, 4.2, 1.72, .28, .62, 'vehicle'); put(-.25, 0, 2.1, 1.46, .9, .54, 'vehicle'); wheels([-1.32, 1.32], .74, .32); }
  else if (type === 'pickup') { put(0, 0, 5, 1.86, .3, .72, 'vehicle'); put(.35, 0, 1.6, 1.66, 1.02, .68, 'vehicle'); for (const k of [-1, 1]) put(-1.5, k * .88, 1.95, .1, 1.02, .34, 'vehicle'); put(-2.45, 0, .1, 1.86, 1.02, .34, 'vehicle'); wheels([-1.5, 1.6], .8, .39); }
  else if (type === 'tractor') { put(.95, 0, 1.9, .82, .3, 1.05, 'vehicle'); put(-.6, 0, 1.2, 1, .3, .75, 'vehicle'); put(-.75, 0, 1.25, 1.35, 2.05, .1, 'vehicle'); for (const u of [-1.3, -.2]) for (const k of [-.6, .6]) put(u, k, .08, .08, 1.05, 1, 'vehicle'); wheels([-.75], .82, .72); wheels([1.45], .62, .38); }
  else { put(0, 0, 4.4, 2.1, .3, .48, 'vehicle'); for (const k of [-1, 1]) put(0, k * 1.02, 4.4, .07, .78, .5, 'vehicle'); put(2.17, 0, .07, 2.1, .78, .5, 'vehicle'); wheels([-.5, .45], .9, .36); } }
for (const a of [['car', 31, 10.5, [7, 2]], ['pickup', -38, 6.5, [8, -2]], ['car', 9.5, 45, [3, 8], 1], ['pickup', -7.5, -46, [2, 9], 1], ['car', 63, -58, [8, 4], 2], ['pickup', 90, -72, [1, 6]], ['car', 116, 3, [9, 2]], ['pickup', 108, -8, [6, -4], 1], ['tractor', -97, 100, [5, 4]], ['trailer', -104, 104, [6, 2]], ['tractor', -70, 78, [8, -3], 1], ['car', -122, 6, [9, -1], 1], ['pickup', -146, -1, [3, 5]], ['car', -8.5, -118, [2, 8]], ['trailer', 34, 104, [7, 1]], ['car', 18, 140, [5, -6], 2], ['pickup', 96, 100, [7, 5], 2], ['trailer', -48, -8.5, [9, 1]], ['car', 72, 9, [9, -2], 2], ['tractor', 140, 40, [2, 5]], ['car', -92, 26, [4, 7]]]) vehicle(...a);

// ---------- Cercas de madeira, com falhas ----------
export const FENCES = [];
function fence(line, broken = .14) { for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], [bx, bz] = line[i], L = len(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2.5)), c = (bx - ax) / L, s = (bz - az) / L, w = L / n;
  for (let k = 0; k < n; k++) { const x = ax + c * w * (k + .5), z = az + s * w * (k + .5); if (R() < broken || roadDistance(x, z) < 3.4 || trailDistance(x, z) < 2 || waterDistance(x, z) < .5 || !free(x, z, 1.2, -.3)) continue;
    const y = base(x, z), put = group(x, z, c, s, y); put(-w / 2 + .07, 0, .13, .13, 0, 1.12, 'post'); if (R() < .3) put(w / 2 - .07, 0, .13, .13, 0, 1.08, 'post'); put(0, 0, w, .06, .4, .13, 'rail'); if (R() > .12) put(0, 0, w, .06, .82, .13, 'rail'); FENCES.push([x, z]); } } }
fence([[-60, 62], [-84, 52], [-100, 58], [-96, 66]]); fence([[-112, 74], [-132, 70], [-146, 86], [-140, 106], [-126, 110]]); fence([[-66, 96], [-52, 104], [-44, 118], [-46, 132], [-62, 134]]); fence([[-104, 128], [-92, 138], [-72, 136]]);
fence([[42, -64], [40, -82], [48, -88]]); fence([[64, -60], [84, -60], [88, -64]]); fence([[92, -84], [98, -90], [94, -104], [84, -106]]); fence([[116, -86], [124, -78], [120, -64], [110, -62]]);
fence([[110, 14], [108, 30], [120, 34], [134, 32]]); fence([[116, -14], [114, -36], [126, -40], [138, -36]]); fence([[28, 36], [30, 44], [42, 52]]); fence([[20, 12], [30, 18], [46, 16]]); fence([[-18, 128], [-34, 128], [-38, 142]]); fence([[-16, -128], [-14, -142], [-32, -146]]);
fence([[-70, -26], [-76, -34], [-72, -46]]); fence([[-16, 20], [-26, 24], [-40, 26]]); fence([[116, 46], [114, 62], [130, 66]]); fence([[20, 76], [36, 88], [40, 100]]); fence([[-144, 20], [-136, 34], [-120, 38], [-104, 34]]);

// ---------- Muros caídos e barricadas ----------
function brokenWall(x, z, dir, length, max, kind = 'stone') { const [c, s] = unit(dir); if (!free(x, z, length / 2, .2)) return; const n = Math.round(length / .9), y = base(x, z), put = group(x, z, c, s, y), v = Math.floor(R() * 3); for (let i = 0; i < n; i++) { const u = (i + .5) / n, h = r2(max * (.4 + .6 * noise2(u * 3 + x, z, 13)) * smooth(-.15, .25, Math.min(u, 1 - u) + .1)); put(-length / 2 + u * length, 0, length / n, .42, 0, Math.max(.4, h), kind, v); } occupy(x, z, length / 2 + .3); }
for (const [x, z, d, l, h] of [[17, -14, [5, 4], 5.4, 1.5], [-16, 15, [6, 5], 5.4, 2.3], [15.5, 17, [4, -5], 4.5, 1.2], [-17.5, -13, [3, -5], 5.4, 1.9], [23, -5.5, [1, 5], 4.5, 1.1], [-24, 7, [2, 5], 5.4, 1.4], [6, 24, [6, 1], 4.5, 1.2], [-8, -24, [6, -1], 5.4, 2.2], [26, 40, [5, 3], 6.3, 1.7], [-44, 16, [2, 5], 6.3, 2], [48, -14, [5, 1], 6.3, 2.2], [-14, -40, [4, 3], 5.4, 1.3], [14, -44, [5, 1], 6.3, 1.9], [54, 10, [1, 4], 5.4, 1.4], [-50, -18, [5, 2], 6.3, 1.7], [-12, 48, [5, -2], 5.4, 1.4], [20, 66, [3, 4], 6.3, 2], [84, 116, [5, 2], 8.1, 2.4], [88, 134, [4, -3], 7.2, 2.1], [112, 112, [1, 5], 8.1, 2.5], [64, 104, [5, -1], 7.2, 1.7], [130, 118, [3, 4], 7.2, 2.3], [110, 136, [6, 1], 8.1, 2.2], [40, 122, [2, 5], 6.3, 1.9], [82, 60, [4, 3], 6.3, 1.6], [-84, -20, [3, 4], 6.3, 1.8], [-140, 44, [5, 1], 7.2, 2], [36, -116, [5, 3], 6.3, 1.8], [146, -60, [2, 5], 7.2, 2.1], [146, 76, [3, 5], 7.2, 2.1], [-50, -76, [4, 1], 6.3, 1.7], [78, -26, [2, 5], 6.3, 1.7], [30, -78, [4, -2], 5.4, 1.4]]) brokenWall(x, z, d, l, h);
export const SANDBAGS = [];
for (const [x, z, d] of [[19.5, 4.6, [1, 5]], [-20, -4.6, [1, 4]], [4.6, -20.5, [5, 1]], [-4.8, 21, [5, -1]], [44, 0, [1, 6]], [-55, 9, [2, 5]], [8.6, -72, [4, 1]], [-9, 70, [5, 1]], [86, 11, [1, 4]], [-86, 17, [1, 5]], [13.5, -104, [4, 2]], [-4, 106, [5, 2]], [56, -40, [3, 4]], [-40, -48, [4, -3]], [50, 36, [2, -5]], [-40, 48, [3, 4]], [138, 6, [1, 4]], [-148, 12, [1, 5]], [0, -146, [5, 1]], [14, 148, [5, -1]]]) { const [c, s] = unit(d); if (!free(x, z, 1.5, .2)) continue; const y = base(x, z); group(x, z, c, s, y)(0, 0, 2.7, .66, 0, .95, 'sandbag'); SANDBAGS.push([x, z, c, s, y]); occupy(x, z, 1.6); }
function crates(x, z) { if (!free(x, z, 1.4, .3)) return; const [c, s] = unit([between(-1, 1), 1]), put = group(x, z, c, s, base(x, z)), n = R(); put(-.55, 0, 1.1, 1.1, 0, 1.1, 'crate', 1); if (n > .25) put(.62, .15, 1, 1, 0, 1, 'crate', 0); if (n > .55) put(-.4, .1, .85, .85, 1.1, .85, 'crate', 0); if (n < .4) put(.7, -.2, .58, .58, 0, .9, 'barrel', Math.floor(R() * 3)); occupy(x, z, 1.5); }
for (const [x, z] of [[24, -20], [-26, -14], [21, 28], [-20, 40], [44, 12], [-44, -6], [12, -30], [60, -14], [58, -82], [80, -80], [100, -88], [90, -56], [-92, 104], [-110, 100], [-70, 116], [-126, 100], [-96, -70], [-82, -84], [-116, -96], [70, 124], [104, 106], [116, 28], [118, -34], [-126, -20], [-140, -4], [28, -122], [-34, -128], [18, 116], [-28, 130], [62, -100], [-36, 60], [76, 34], [132, 60], [146, -14], [-150, 60], [-60, -58], [40, 74], [30, 94]]) crates(x, z);

// ---------- Fardos de feno pelo campo da fazenda ----------
export const HAY = [];
for (const [x, z] of [[-74, 60], [-88, 64], [-66, 70], [-118, 60], [-126, 78], [-134, 92], [-110, 134], [-86, 130], [-60, 86], [-146, 112], [-78, 46], [-104, 50], [52, 58], [44, 92]]) { const [c, s] = unit([between(-1, 1), between(.2, 1)]); if (!free(x, z, 1.1, .4)) continue; const y = base(x, z); group(x, z, c, s, y)(0, 0, 1.3, 1.36, 0, 1.36, 'hayroll'); HAY.push([x, z, c, s, y]); occupy(x, z, 1.1); }
// ---------- Pontes baixas ----------
export const BRIDGES = [];
for (const [x, z, d] of [[-1.5, 79.6, [2, 32]], [-84, 85, [-3, 5]], [99, 78.6, [-2, 6]]]) { const [c, s] = unit(d); BRIDGES.push([x, z, c, s]); box(x, z, 7.4, 3.4, -.5, .42, c, s, 'bridge'); for (const k of [-1, 1]) box(x + c * k * 4.3, z + s * k * 4.3, 1.4, 3.4, -.5, .24, c, s, 'bridge'); occupy(x, z, 5.4); }

// ================= Natureza: sorteio com semente =================
const dry = (x, z, r, g) => roadDistance(x, z) > 2.9 + r + g && trailDistance(x, z) > 1.4 + r + g * .5 && waterDistance(x, z) > r + .5;
function scatter(count, [x0, x1, z0, z1], size, gap, make, want = () => 1, road = .5) { let n = 0; for (let t = 0; t < count * 40 && n < count; t++) { const x = r2(between(x0, x1)), z = r2(between(z0, z1)), r = size(); if (R() > want(x, z) || !dry(x, z, r, road) || !free(x, z, r, gap)) continue; make(x, z, r); occupy(x, z, r); n++; } }
const ALL = [-EDGE, EDGE, -EDGE, EDGE], turnBox = () => unit([between(-1, 1), between(.05, 1)]);
// Pedras: um núcleo alto e pedras menores encostadas nele.
function formation(x, z, size, h) { if (!free(x, z, size * .8, .8) || !dry(x, z, size * .7, .3)) return; const [c, s] = turnBox(), y = base(x, z), w = size * between(.8, 1.1), d = size * between(.7, 1), put = group(x, z, c, s, y - .15); put(0, 0, w, d, 0, h, 'rock', Math.floor(R() * 5));
  for (let i = 0, n = 3 + Math.floor(R() * 3); i < n; i++) { const a = between(.35, .62) * size, b = between(.35, .62) * size, k = between(-.4, .4), side = Math.floor(R() * 4), lx = side < 2 ? (side ? 1 : -1) * (w / 2 + a * .2) : k * w, lz = side < 2 ? k * d : (side === 2 ? 1 : -1) * (d / 2 + b * .2); put(lx, lz, a, b, 0, h * between(.24, .66), 'rock', Math.floor(R() * 5)); } occupy(x, z, size * .95); }
for (const [x, z, s, h] of [[126, 128, 6.4, 6.2], [136, 112, 5, 4.4], [114, 128, 4.4, 3.8], [132, 142, 5.4, 5], [148, 104, 4.6, 4.2], [-54, -60, 4.4, 3.8], [-78, -58, 4.6, 4], [-110, -70, 5, 4.6], [-136, -110, 5.6, 5.4], [-98, -122, 5, 4.4], [-46, -92, 4, 3.4], [44, -104, 4.2, 3.4], [128, -112, 5.6, 5], [140, -96, 4.4, 4], [140, -134, 5, 4.8], [28, 14, 3, 2.4], [-28, 14, 3.2, 2.6], [16, -26, 3, 2.3], [-24, -22, 2.8, 2.1], [40, -38, 3.6, 2.9], [-50, 30, 3.8, 3.2], [30, 58, 3.6, 3], [-72, 20, 4, 3.4], [80, 24, 4, 3.3], [70, -40, 3.8, 3], [-10, -78, 3.8, 3.1], [16, 80, 3.4, 2.4], [-40, 92, 3.8, 3], [-150, 130, 5, 4.6], [52, 148, 4.6, 4], [-146, -30, 4.8, 4.2], [150, 24, 4.6, 4], [54, -134, 4.6, 4], [-60, 148, 4.6, 3.8], [98, 44, 4.2, 3.4], [-122, 26, 4.2, 3.4], [84, -122, 4.8, 4.2], [-6, 150, 4.2, 3.6]]) formation(x, z, s, h);
// Árvores: tronco com a grossura do desenho. variante: 0-2 copa larga, 3-4 bétula, 5-7 pinheiro.
const tree = (first, n, h) => (x, z, r) => { const y = base(x, z), w = r2(r * 2); box(x, z, w, w, y - .5, y + h, 1, 0, 'tree', first + Math.floor(R() * n)); }, trunk = (a, b) => () => between(a, b) / 2, clump = (x, z) => smooth(.38, .7, noise2(x / 26, z / 26, 21)), inner = (x, z) => len(x, z) > 20 ? 1 : 0;
scatter(190, [-EDGE, -14, -EDGE, -10], trunk(.42, .66), 2.3, tree(5, 3, 8), (x, z) => smooth(.2, .55, noise2(x / 30, z / 30, 22)) * smooth(26, 90, len(x, z))); // mata do noroeste
scatter(75, [8, EDGE, -EDGE, -10], trunk(.5, .8), 3, tree(0, 3, 4.6), clump); scatter(28, [8, EDGE, -EDGE, -10], trunk(.42, .6), 3, tree(5, 3, 8), clump);
scatter(70, [-EDGE, -6, 10, EDGE], trunk(.55, .85), 3.4, tree(0, 3, 4.6), clump); scatter(80, [8, EDGE, 10, EDGE], trunk(.5, .8), 3, tree(0, 3, 4.6), clump); scatter(26, [90, EDGE, 60, EDGE], trunk(.42, .62), 2.8, tree(5, 3, 8), clump);
scatter(46, [-EDGE, EDGE, 62, 100], trunk(.3, .4), 2.4, tree(3, 2, 6), (x, z) => 1 - smooth(4, 13, waterDistance(x, z))); // bétulas na beira da água
scatter(26, [-60, 60, -60, 60], trunk(.5, .75), 3.6, tree(0, 3, 4.6), inner);
// Cobertura baixa por todo o mapa.
function lying(x, z) { const [c, s] = turnBox(), l = between(3.2, 5.2), t = between(.55, .8); box(x, z, l, t, base(x, z) - .4, base(x, z) + t, c, s, 'log'); }
scatter(56, ALL, () => 2.3, .6, lying); scatter(110, ALL, () => between(.6, 1.35), 1, (x, z, r) => { const [c, s] = turnBox(), y = base(x, z); box(x, z, r * 1.7, r * between(1.2, 1.7), y - .4, y + between(.75, 1.7), c, s, 'rock', Math.floor(R() * 5)); }); scatter(36, ALL, () => .45, 1, (x, z) => { const w = between(.6, .85), y = base(x, z); box(x, z, w, w, y - .3, y + between(.4, .65), 1, 0, 'stump'); });
scatter(16, [-70, 70, -70, 70], () => 2.3, .6, lying, inner); scatter(26, [-70, 70, -70, 70], () => between(.6, 1.2), 1, (x, z, r) => { const [c, s] = turnBox(), y = base(x, z); box(x, z, r * 1.7, r * 1.4, y - .4, y + between(.8, 1.6), c, s, 'rock', Math.floor(R() * 5)); }, inner);

// ================= Só visual, mas igual em todas as qualidades: escondem sem segurar tiro =================
export const BUSHES = []; // [x, z, tamanho, variante]
for (let t = 0; t < 9000 && BUSHES.length < 300; t++) { const x = r2(between(-EDGE + 2, EDGE - 2)), z = r2(between(-EDGE + 2, EDGE - 2)), s = r2(between(.75, 1.25)); if (len(x, z) < 17 || !dry(x, z, .7, .2) || !vacant(x, z, .6 * s, .1) || BUSHES.some(b => (b[0] - x) * (b[0] - x) + (b[1] - z) * (b[1] - z) < 9)) continue; BUSHES.push([x, z, s, Math.floor(R() * 3)]); }
export const REEDS = []; // capim alto: [x, z, tamanho]
for (let t = 0; t < 16000 && REEDS.length < 520; t++) { const x = r2(between(-EDGE + 2, EDGE - 2)), z = r2(between(-EDGE + 2, EDGE - 2)), w = waterDistance(x, z), field = noise2(x / 17, z / 17, 31); if (len(x, z) < 18 || !(w > -.3 && w < 2.5 || field > .72) || roadDistance(x, z) < 3 || trailDistance(x, z) < 1.8 || !vacant(x, z, .4, 0)) continue; REEDS.push([x, z, r2(between(.75, 1.15))]); }

export const WORLD = createWorld(TERRAIN, BOXES, EDGE);
