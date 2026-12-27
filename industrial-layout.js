// Área Industrial (330 x 330 m): galpões, pátios de contêineres, tanques, usina, pátio de trens e oficinas.
// A página e o servidor importam este mesmo arquivo: toda caixa daqui segura jogador e tiro dos dois lados.
// Ruas largas em quadrícula e chão quase plano; a cobertura vem dos prédios e das cargas.
import { createTerrain, createWorld } from './honor-world.js?v=1';
import { SIZE, EDGE, GRID, SPAN, createBuilder, network, withPads, noise2, smooth, mix, len, unit, r2 } from './honor-build.js?v=1';
export { SIZE, EDGE };
const B = createBuilder(20261229), { R, between, lot, free, occupy, vacant, inside, box, group, wall, stairs } = B;
export const BOXES = B.BOXES;

// ================= Ruas e trilhos =================
const line = (a, b) => [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b];
export const ROADS = [line([0, -12], [0, -168]), line([0, 12], [0, 168]), line([-12, 0], [-168, 0]), line([12, 0], [168, 0]), ...[-112, -57, 57, 112].flatMap(v => [line([v, -168], [v, 168]), line([-168, v], [168, v])])];
export const TRAILS = [[[-11, -11], [-28, -28], [-57, -57]], [[11, -11], [28, -28], [57, -57]], [[-11, 11], [-28, 28], [-57, 57]], [[11, 11], [28, 28], [57, 57]]];
export const RAILS = [[[-168, -139], [168, -139]], [[-168, -145.5], [168, -145.5]], [[-168, -132.5], [168, -132.5]]];
const ROAD = 4, PATH = 1.6, roadEdge = network(ROADS.map(l => [l, ROAD])), trailEdge = network(TRAILS.map(l => [l, PATH])), railEdge = network(RAILS.map(l => [l, 1.5]));
export const streetDistance = (x, z) => Math.min(roadEdge(x, z), trailEdge(x, z)), roadDistance = (x, z) => roadEdge(x, z) + ROAD, trailDistance = (x, z) => trailEdge(x, z) + PATH, railDistance = (x, z) => railEdge(x, z) + 1.5;

// ================= Quadras =================
// 36 quadras. Cada letra é um tipo de lugar; as quatro do meio (.) ficam mais abertas, com o obelisco no centro.
const PLAN = ['CWTTWC', 'YPWOPY', 'TWGGWT', 'WCGGCW', 'OPWWPT', 'CWYOWC'], MID = [-138.5, -84.5, -30.5, 30.5, 84.5, 138.5], HALF = [22, 21, 20, 20, 21, 22];
export const BUILDINGS = [], AREAS = []; const pads = [], later = [];
function place(type, x, z, dir, w, d, o = {}) { const [c, s] = unit(dir), b = { type, x: r2(x), z: r2(z), c, s, w, d, y: 0, ...o }; occupy(lot(b.x, b.z, w + (o.yard || 0), d + (o.yard || 0), c, s)); BUILDINGS.push(b); return b; }
PLAN.forEach((row, j) => [...row].forEach((t, i) => { const x = MID[i], z = MID[j], turn = (i + j) % 2, dir = turn ? [0, 1] : [1, 0], v = (i * 7 + j * 3) % 6, rail = j === 0;
  AREAS.push({ t, x, z, turn, v, w: HALF[i], d: HALF[j] });
  if (t === 'W') rail ? place('warehouse', x, z + 13, [1, 0], 34, 15, { v, yard: 1.6 }) : place('warehouse', x, z, dir, 34, 23, { v, yard: 1.6 });
  if (t === 'O') { place('office', x + (turn ? -8 : 0), z + (turn ? 0 : -8), dir, 22, 11, { v, yard: 1.4 }); place('workshop', x + (turn ? 10 : 0), z + (turn ? 0 : 10), dir, 20, 9, { v, yard: 1 }); }
  if (t === 'P') { place('plant', x, z, dir, 24, 12, { v, yard: 1.4 }); }
}));

// ================= Relevo =================
const raw = (x, z) => 1.4 + 1.1 * noise2(x / 70 + 4, z / 70 + 2, 5) + (noise2(x / 24, z / 24, 6) - .5) * .35;
const CENTER = Math.round(raw(0, 0) * 10) / 10 + .1;
for (const b of BUILDINGS) pads.push({ x: b.x, z: b.z, c: b.c, s: b.s, w: b.w / 2, d: b.d / 2, h: raw(b.x, b.z) });
export const TERRAIN = createTerrain(SPAN, GRID, withPads(raw, pads, CENTER, 6)), PLAZA_Y = CENTER;
const base = (x, z) => TERRAIN.at(x, z);

// ================= Prédios =================
B.obelisk(CENTER);
for (const b of BUILDINGS) { b.y = base(b.x, b.z); const put = group(b.x, b.z, b.c, b.s, b.y), W = b.w / 2, D = b.d / 2, X = W - .15, Z = D - .15, v = b.v;
  if (b.type === 'warehouse') { b.h = 7.2; b.rise = 2.4; const gate = b.d > 18 ? 6 : 5;
    for (const k of [-1, 1]) { wall(put, 1, k * X, -Z + .15, Z - .15, b.h, [[0, gate, 0, 4.8], [k * (D - 2.6), 1.4, 0, 2.3]], 'metal', v); wall(put, 0, k * Z, -W, W, b.h, [[-k * 7, 4.4, 0, 4.2], [k * 9.5, 1.4, 0, 2.3], [k * 3, 3, 4.6, 5.8], [k * 14, 3, 4.6, 5.8]], 'metal', v); }
    for (let i = 0; i < 5; i++) put(0, 0, b.w + .8, (b.d + 1) * (1 - (i + .5) / 5), b.h + b.rise * i / 5, b.rise / 5, 'roof', v);
    for (const x of [-W + 6, 0, W - 6]) for (const k of [-1, 1]) put(x, k * (Z - .45), .5, .5, 0, b.h, 'column');
    if (b.d > 18) { // mezanino com escada, prateleiras altas e ponte rolante
      put(-W + 5.6, -D + 3.1, 10.4, 5, 2.85, .2, 'deck'); for (const x of [-W + 1, -W + 10.4]) put(x, -D + 5.4, .3, .3, 0, 2.85, 'column'); stairs(put, -W + 14, -D + 3.1, 1.6, 3.05, .36, -1, 'step'); put(-W + 5.6, -D + 5.5, 10.2, .1, 3.05, 1, 'rail'); put(-W + 2, -D + 1.4, 1.8, 1, 3.05, .95, 'crate');
      for (const [x, z] of [[-3, 6.6], [6.5, 6.6], [6.5, -6.4]]) put(x, z, 7.4, 1.3, 0, 4.4, 'rack', v); put(-2.6, -2.2, 1.2, 4.6, 0, 1.3, 'machine', 1); put(8.4, 0, 2.6, 2.2, 0, 2, 'machine', 2); put(-10.4, 3.6, 2.4, 1.2, 0, 1.2, 'pallet', 1); put(-6.4, -.2, 1.2, 1.2, 0, 1.2, 'crate', 1); put(3.2, 1.6, 1.3, 1.2, 0, 1.15, 'pallet', 0); put(13, 7, 1.2, 1.2, 0, 1.2, 'crate', 0); put(12, -4.4, 1.2, 2.2, 0, 1.2, 'pallet', 2); put(0, 0, 1.1, b.d - 1, 6.1, .7, 'beam'); }
    else { for (const x of [-9, 1, 10]) put(x, 2.6, 5, 1.3, 0, 3.6, 'rack', v); put(-4, -3, 2.4, 1.2, 0, 1.2, 'pallet', 1); put(6, -3.2, 1.2, 1.2, 0, 1.2, 'crate', 1); put(-12.4, -3.2, 2.2, 2, 0, 1.8, 'machine', 2); } }
  else if (b.type === 'office') { b.h = 3.2; b.top = b.y + 6.6; for (const k of [-1, 1]) { wall(put, 0, k * Z, -W, W, b.h, [[-8, 1.6, .95, 2.2], [-4.4, 1.6, .95, 2.2], [0, 2.2, 0, 2.5], [4.4, 1.6, .95, 2.2], [8, 1.6, .95, 2.2]], 'brick', v); wall(put, 1, k * X, -Z + .15, Z - .15, b.h, [[k * 1.6, 1.5, 0, 2.3]], 'brick', v); wall(put, 1, k * 3.6, -Z + .15, Z - .15, b.h, [[k * 2.4, 1.6, 0, 2.3]], 'brick', v, .2); }
    put(0, 0, b.w + .1, b.d + .1, b.h, 3.4, 'brickbox', v); for (const [x, z] of [[-8.6, -3], [-6, 2], [6.4, 1.4], [8.8, -3.4]]) put(x, z, 1.6, .8, 0, .78, 'table'); put(0, -3.4, 2.4, .8, 0, 1.1, 'counter'); put(-9.8, 3.4, .6, 1.6, 0, 1.9, 'locker'); }
  else if (b.type === 'workshop') { b.h = 4.2; wall(put, 0, -Z, -W, W, b.h, [[-W + 2, 1.4, 0, 2.3]], 'metal', v); for (const k of [-1, 1]) wall(put, 1, k * X, -Z + .15, Z, b.h, [[0, 2.6, 0, 2.8]], 'metal', v); for (const x of [-W + .3, -W / 3, W / 3, W - .3]) put(x, Z, .5, .4, 0, b.h, 'column'); for (let i = 0; i < 3; i++) put(0, 0, b.w + .6, (b.d + .8) * (1 - i / 3.4), b.h + i * .35, .36, 'roof', v); put(-5, -2.6, 3, 1, 0, 1, 'counter'); put(3, -2.4, 2.2, 1.6, 0, 1.7, 'machine', 1); put(7.6, 1.8, 1.2, 1.2, 0, 1.2, 'crate'); put(-1, 1.6, 4.2, 1.8, .2, .7, 'chassis'); }
  else if (b.type === 'plant') { b.h = 0; // usina: torres de processo, passarela com escada e tubos altos
    for (const [x, z, r, h] of [[-8, -2.4, 3, 11], [-3, 2.6, 2.4, 8.5], [8.6, 2, 3.4, 13]]) for (const [c, s] of [[1, 0], [.7071, .7071]]) box(b.x + x * b.c - z * b.s, b.z + x * b.s + z * b.c, r * .92, r * .92, b.y - .6, b.y + h, b.c * c - b.s * s, b.s * c + b.c * s, 'tower', v);
    put(2.4, -2.6, 5, 3, 0, 2.2, 'machine', 3); put(3, 3.4, 3.2, 1.6, 0, 1.3, 'machine', 1); put(-9.8, 4, 1.6, 1.6, 0, 1.6, 'machine', 2); put(0, 0, b.w, 1.5, 3.05, .18, 'deck'); for (const x of [-11, -5.4, .4, 5.6, 11]) for (const k of [-.65, .65]) put(x, k, .2, .2, 0, 3.05, 'column'); stairs(put, 16, 0, 1.4, 3.2, .36, -1, 'step'); for (const k of [-1, 1]) put(0, k * .7, b.w, .08, 3.23, .95, 'rail'); for (const k of [-1, 0, 1]) put(0, 4.9 + k * .62, b.w + 6, .5, 4.6, .5, 'pipe', k + 1); for (const x of [-13, -4, 5, 13]) for (const k of [-.9, .9]) put(x, 4.9 + k, .24, .24, 0, 4.6, 'column'); }
}

// ================= Cargas e objetos das quadras =================
export const VEHICLES = [], PROPS = [];
function prop(kind, x, z, w, d, h, dir, v = 0, gap = .5) { const [c, s] = unit(dir), p = lot(x, z, w, d, c, s); if (!free(p, gap)) return null; occupy(p); const y = base(x, z); PROPS.push({ kind, x: r2(x), z: r2(z), c, s, w, d, h, y, v }); return group(x, z, c, s, y); }
const spin = () => [between(-1, 1), between(.1, 1)], CW = 6.06, CD = 2.44, CH = 2.6;
// Pilha de contêineres. ladder: degraus de carga que levam ao topo do primeiro.
function container(x, z, dir, levels = 1, ladder = false, v = Math.floor(R() * 6)) { const put = prop('container', x, z, CW, CD, CH * levels, dir, v, .15); if (!put) return false; for (let i = 0; i < levels; i++) put(i ? (v % 3 - 1) * .12 : 0, 0, CW, CD, i * CH, CH, 'container', (v + i * 2) % 6);
  if (ladder && levels === 1) { const [c, s] = unit(dir), k = CW / 2 + 1.8, q = prop('stack', x + c * k, z + s * k, 3.4, 1.5, CH, dir, 0, .02); if (q) stairs(q, 1.68, 0, 1.4, CH, .37, -1, 'step', 1); } return true; }
function vehicle(type, x, z, dir, v = 0) { const [c, s] = unit(dir), size = { truck: [12.6, 2.5], van: [5.2, 1.95], forklift: [3.1, 1.3], wagon: [12.6, 2.8], loader: [6, 2.4] }[type], p = lot(x, z, size[0], size[1], c, s); if (!free(p, .35)) return; occupy(p); const y = base(x, z), put = group(x, z, c, s, y), wheels = (xs, w, r) => { for (const a of xs) for (const k of [-w, w]) put(a, k, r * 2, .28, .02, r * 2 - .02, 'wheel'); }; VEHICLES.push({ type, x, z, c, s, y, v });
  if (type === 'truck') { put(5, 0, 2.3, 2.4, .5, 2.4, 'vehicle'); put(-1.4, 0, 9.6, 1.1, .7, .45, 'vehicle'); put(-1.5, 0, 9.6, 2.45, 1.15, v % 3 === 2 ? .2 : 2.6, 'vehicle', v); wheels([-5, -3.8, 4.8], 1, .5); if (v % 3 === 2) { put(-3.4, 0, 3, 1.9, 1.35, 1.1, 'pallet', 1); put(.8, 0, 2.6, 1.9, 1.35, .9, 'pipes'); } }
  else if (type === 'van') { put(0, 0, 5.2, 1.9, .3, .85, 'vehicle'); put(-.5, 0, 4, 1.8, 1.15, .95, 'vehicle'); wheels([-1.6, 1.6], .8, .36); }
  else if (type === 'forklift') { put(-.3, 0, 1.9, 1.2, .25, .85, 'vehicle'); put(-.35, 0, 1.2, 1.1, 2, .1, 'vehicle'); for (const a of [-.9, .2]) for (const k of [-.5, .5]) put(a, k, .08, .08, 1.1, .9, 'vehicle'); put(.85, 0, .16, .9, .1, 2.3, 'vehicle'); wheels([-.95, .45], .52, .28); }
  else if (type === 'wagon') { put(0, 0, 12.4, 2.7, .95, v % 3 ? 2.7 : .5, 'vehicle', v); if (v % 3 === 0) { put(-3, 0, 5, 2.2, 1.45, 1.3, 'coal'); put(3, 0, 5, 2.2, 1.45, 1.1, 'coal'); } for (const a of [-4.2, 4.2]) put(a, 0, 2.6, 1.9, .05, .9, 'wheel'); }
  else { put(-.6, 0, 3.2, 1.7, .5, 1.1, 'vehicle'); put(-.9, 0, 1.5, 1.4, 1.6, 1.3, 'vehicle'); put(2.3, 0, 1, 2.4, .1, 1, 'vehicle'); wheels([-1.5, 1], .95, .65); } }
function tank(x, z, r, h, v = 0, kind = 'tank') { const p = lot(x, z, r * 1.85, r * 1.85); if (!free(p, .5)) return false; occupy(p); const y = base(x, z); PROPS.push({ kind, x: r2(x), z: r2(z), c: 1, s: 0, w: r * 2, d: r * 2, h, y, v }); for (const [c, s] of [[1, 0], [.9239, .3827], [.7071, .7071], [.3827, .9239]]) box(x, z, r * 1.414 * 1.2, r * 1.414 * .8, y - .6, y + h, c, s, kind, v), box(x, z, r * 1.414 * .8, r * 1.414 * 1.2, y - .6, y + h, c, s, kind, v); return true; }
const small = { crate: [1.2, 1.2, 1.2], pallet: [1.3, 1.1, 1.15], drums: [1.3, 1.3, .95], barrier: [3, .55, 1.05], sandbag: [2.7, .66, .95], spool: [1.7, 1.2, 1.7], bigpipe: [4.6, 1.5, 1.5], beams: [5, .9, .8], generator: [2.6, 1.3, 1.6], tires: [1.1, 1.1, 1] };
function cargo(kind, x, z, dir, v = 0, gap = .35) { const [w, d, h] = small[kind], put = prop(kind, x, z, w, d, h, dir, v, gap); if (!put) return false; if (kind === 'drums') for (const a of [-.33, .33]) for (const b of [-.33, .33]) put(a, b, .58, .58, 0, .9, 'drum', v); else put(0, 0, w, d, 0, h, kind, v); if (kind === 'crate' && v % 3 === 0) put(.06, -.04, .95, .95, h, .95, 'crate', 1); return true; }

// Chaminés: marcos altos nos cantos.
for (const [x, z] of [[-160.8, 160.8], [160.8, 160.8], [-160.8, -118.6], [160.8, -118.6]]) tank(x, z, 2.6, 34, 0, 'chimney');
// Em volta do obelisco: barreiras e cargas baixas, iguais dos quatro lados.
for (const [c, s] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const at = (x, z) => [x * c - z * s, x * s + z * c], go = (kind, x, z, dir, v) => cargo(kind, ...at(x, z), at(...dir), v, .15); go('barrier', 18.6, 4.4, [.2, 1], 0); go('barrier', 18.6, -4.4, [-.2, 1], 0); go('sandbag', 17, 11, [-1, 1.3], 0); go('crate', 22, 8, [.4, 1], 0); go('drums', 21.6, -8.6, [1, 0], 1); go('spool', 25.4, 14.6, [1, .6], 0); go('bigpipe', 27, -8.6, [.3, 1], 0); go('generator', 23, 23, [1, -1], 0); go('barrier', 31.6, 5, [0, 1], 1); go('pallet', 29.4, 20, [1, .2], 1); go('beams', 35, -12, [1, .1], 0); }
for (const [i, a] of AREAS.entries()) { const [dx, dz] = a.turn ? [0, 1] : [1, 0], at = (u, w) => [a.x + u * dx - w * dz, a.z + u * dz + w * dx], dir = [dx, dz], side = [-dz, dx];
  if (a.t === 'C') { const top = a.z < -116; for (const [u, w, l] of [[-13, -15, 2], [-6.2, -15, 1], [4.5, -15, 3], [11.4, -15, 2], [-14, -8.6, 1], [2.6, -8.4, 2], [10, -8.4, 1], [-9, -1, 2], [-2, -1, 2], [9.5, 0, 3], [-14.5, 6.2, 3], [-3.4, 6.6, 1], [4.4, 6.6, 2], [13.6, 6.6, 1], [-9.6, 14, 1], [-1.5, 14.4, 2], [8.4, 14, 1]]) { const [x, z] = at(u, w); if (top && z < -128) continue; container(x, z, [dir[0] + between(-.03, .03), dir[1] + between(-.03, .03)], l, l === 1 && (u + i) % 2 !== 0); } vehicle('forklift', ...at(3, 1.6), spin()); }
  if (a.t === 'T') for (const [u, w, r, h] of [[-11, -10, 5.4, 8], [4, -11.6, 4.4, 7], [14.6, -9, 3.4, 9], [-13, 6, 4.2, 6.4], [-1.6, 3.4, 5, 8.6], [11.4, 5.6, 4.8, 7.4], [-6.6, 15, 3, 5], [4, 15.4, 3.2, 6]]) { const [x, z] = at(u, w); if (a.z < -116 && z < -125) continue; tank(x, z, r, h, Math.floor(R() * 3)); }
  if (a.t === 'Y') for (const [u, w, k] of [[-10, -15.5, 0], [6, -15.5, 1], [-6, -9, 2], [11, -8.6, 4], [-11, 3.4, 5], [5.5, 3.4, 0], [-6, 10.4, 1], [9.6, 10.4, 2], [0, 16.6, 3]]) vehicle('truck', ...at(u, w), [dir[0] * (k % 2 ? 1 : -1) + between(-.04, .04), dir[1] * (k % 2 ? 1 : -1) + between(-.04, .04)], k);
  if (a.t === 'G') { const o = [Math.sign(a.x), Math.sign(a.z)]; container(o[0] * 42, o[1] * 24, [0, 1], 1, true, i % 6); container(o[0] * 24, o[1] * 43, [1, 0], 1, true, (i + 2) % 6); container(o[0] * 45, o[1] * 35, [0, 1], 2, false, (i + 4) % 6); container(o[0] * 35, o[1] * 46, [1, 0], 2, false, (i + 1) % 6); vehicle('van', o[0] * 38, o[1] * 12, [1, .2 * o[1]], i % 5); vehicle('forklift', o[0] * 13, o[1] * 38, [.4, 1], 0); tank(o[0] * 37, o[1] * 37, 2.6, 5.4, i % 3, 'tank'); }
  // sobras de cada quadra
  for (let k = 0, n = 0; k < 260 && n < 19; k++) { const x = r2(a.x + between(-a.w, a.w)), z = r2(a.z + between(-a.d, a.d)); if (streetDistance(x, z) < .8 || railDistance(x, z) < 3 || len(x, z) < 20) continue; const u = R(), kind = u < .22 ? 'crate' : u < .4 ? 'pallet' : u < .56 ? 'drums' : u < .64 ? 'spool' : u < .74 ? 'bigpipe' : u < .82 ? 'beams' : u < .88 ? 'generator' : u < .94 ? 'tires' : 'sandbag'; if (cargo(kind, x, z, R() < .6 ? (R() < .5 ? dir : side) : spin(), k % 6, .8)) n++; }
}
// Trens parados, com vãos para atravessar.
for (const [z, xs] of [[-139, [-150, -136.4, -88, -74.4, -28, -14, 30, 78, 91.6, 128]], [-145.5, [-120, -106.4, -52, 8, 21.6, 60, 110, 146]], [-132.5, [-60, -46.4, 44, 57.6, 152]]]) xs.forEach((x, i) => vehicle('wagon', x, z, [1, 0], Math.abs(Math.round(x + z)) % 6 + (i % 2)));
// Nas ruas: barreiras, caminhões parados e cargas, sempre deixando passagem.
for (const l of ROADS) { const [ax, az] = l[0], [bx, bz] = l[2], L = len(bx - ax, bz - az), c = (bx - ax) / L, s = (bz - az) / L; let k = 0; for (let t = between(14, 24); t < L - 8; t += between(15, 27), k++) { const q = k % 2 ? 1 : -1, x = r2(ax + c * t - s * q * 2.3), z = r2(az + s * t + c * q * 2.3), u = R(); if (len(x, z) < 26 || railDistance(x, z) < 4) continue; if (u < .34) cargo('barrier', x, z, [c + .1 * q, s + .1], 0); else if (u < .5) cargo('barrier', x, z, [-s, c], 1); else if (u < .68) vehicle('van', x, z, [c * q, s * q], k % 5); else if (u < .8) vehicle('truck', x, z, [c * q, s * q], k % 6); else if (u < .9) cargo('sandbag', x, z, [-s, c], 0); else vehicle('loader', x, z, [c * q + .2, s * q], 0); } }
// Postes de luz nas esquinas e ao longo das ruas.
export const POLES = [];
for (const l of ROADS) { const [ax, az] = l[0], [bx, bz] = l[2], L = len(bx - ax, bz - az), c = (bx - ax) / L, s = (bz - az) / L; for (let t = 16; t < L; t += 26) { const x = r2(ax + c * t - s * 4.7), z = r2(az + s * t + c * 4.7), p = lot(x, z, .3, .3); if (len(x, z) < 26 || railDistance(x, z) < 2.4 || streetDistance(x, z) < .3 || !inside(p) || !vacant(p, .1)) continue; occupy(p); const y = base(x, z); box(x, z, .26, .26, y - .5, y + 8, 1, 0, 'lamp', 0); POLES.push([x, y, z, c, s]); } }

export const TREES = [], BUSHES = []; // mato nas beiras: só visual, igual em todas as qualidades
for (let t = 0; t < 9000 && BUSHES.length < 130; t++) { const x = r2(between(-EDGE + 2, EDGE - 2)), z = r2(between(-EDGE + 2, EDGE - 2)), s = r2(between(.6, 1)); if (len(x, z) < 30 || streetDistance(x, z) < 1.2 || railDistance(x, z) < 1.8 || !vacant(lot(x, z, 1.1 * s, 1.1 * s), .05) || vacant(lot(x, z, 3.4, 3.4), 0) || BUSHES.some(b => (b[0] - x) * (b[0] - x) + (b[1] - z) * (b[1] - z) < 6)) continue; BUSHES.push([x, z, s, Math.floor(R() * 3)]); }
export const WORLD = createWorld(TERRAIN, BOXES, EDGE);
