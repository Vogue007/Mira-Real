// Morro do Sol ampliado (330 x 330 m): ladeiras, becos, casas, lajes com escada, campinho, quadra e a orla.
// A página e o servidor importam este mesmo arquivo: toda caixa daqui segura jogador e tiro dos dois lados.
// O morro sobe para o norte (-z); a orla fica no sul. Perto do centro o chão é quase plano, para ninguém ter vantagem.
import { createTerrain, createWorld } from './honor-world.js?v=1';
import { SIZE, EDGE, GRID, SPAN, createBuilder, network, withPads, noise2, smooth, mix, len, unit, r2 } from './honor-build.js?v=1';
export { SIZE, EDGE };
const B = createBuilder(20261228), { R, between, lot, free, occupy, vacant, inside, box, group, wall, stairs } = B;
export const BOXES = B.BOXES;

// ================= Ruas (com carros) e becos =================
export const ROADS = [
  [[0, -12], [3, -36], [-10, -64], [8, -92], [-6, -120], [4, -168]], [[0, 12], [-3, 40], [6, 70], [-2, 100], [2, 128], [0, 138]], [[-12, 0], [-38, 4], [-66, -5], [-98, 6], [-130, -2], [-168, 4]], [[12, 0], [36, -4], [68, 5], [100, -5], [134, 3], [168, -3]],
  [[-168, 139], [-120, 137], [-60, 139], [0, 138], [60, 139], [120, 137], [168, 139]], // orla
  [[-10, -64], [-44, -56], [-62, -34], [-66, -5], [-64, 32], [-46, 58], [6, 70], [44, 60], [64, 36], [68, 5], [60, -34], [42, -54], [-10, -64]],
];
export const TRAILS = [
  // raios
  [[-12, -11], [-24, -26], [-44, -56], [-58, -84], [-86, -104], [-112, -140], [-150, -150]], [[12, -11], [25, -27], [42, -54], [66, -76], [84, -104], [116, -120], [150, -152]], [[-12, 12], [-26, 28], [-46, 58], [-70, 74], [-92, 102], [-104, 137]], [[12, 12], [28, 26], [44, 60], [72, 74], [94, 100], [106, 137]],
  [[-15, -5], [-34, -16], [-62, -34], [-92, -40], [-122, -56], [-166, -62]], [[15, -5], [36, -18], [60, -34], [92, -38], [124, -54], [166, -60]], [[-15, 6], [-36, 18], [-64, 32], [-94, 40], [-126, 54], [-166, 66]], [[15, 6], [38, 16], [64, 36], [96, 42], [128, 56], [166, 64]],
  [[-24, -26], [-24, -44], [-28, -60], [-34, -90], [-46, -120], [-40, -164]], [[25, -27], [22, -44], [28, -59], [36, -88], [44, -122], [42, -164]], [[-26, 28], [-20, 46], [-22, 64], [-34, 92], [-40, 118], [-38, 138]], [[28, 26], [22, 44], [26, 65], [34, 94], [42, 118], [38, 138]],
  // voltas
  [[3, -36], [-24, -44], [-34, -16], [-38, 4], [-36, 18], [-20, 46], [-3, 40]], [[-3, 40], [22, 44], [38, 16], [36, -4], [36, -18], [22, -44], [3, -36]],
  [[8, -92], [-34, -90], [-58, -84], [-82, -66], [-92, -40], [-98, 6], [-94, 40], [-84, 66], [-70, 74], [-34, 92], [-2, 100]], [[-2, 100], [34, 94], [72, 74], [90, 62], [96, 42], [100, -5], [92, -38], [82, -62], [66, -76], [36, -88], [8, -92]],
  [[-6, -120], [-46, -120], [-86, -104], [-110, -84], [-122, -56], [-130, -2], [-126, 54], [-112, 84], [-92, 102], [-40, 118], [2, 128]], [[2, 128], [42, 118], [94, 100], [114, 82], [128, 56], [134, 3], [124, -54], [108, -88], [84, -104], [44, -122], [-6, -120]],
  [[-40, -148], [-112, -140], [-144, -108], [-152, -58], [-154, 2], [-150, 60], [-138, 108], [-120, 137]], [[42, -148], [116, -146], [146, -108], [152, -56], [154, 0], [150, 60], [138, 108], [120, 137]], [[-40, -148], [4, -146], [42, -148]],
];
const ROAD = 3, PATH = 1.35, roadEdge = network(ROADS.map(l => [l, ROAD])), trailEdge = network(TRAILS.map(l => [l, PATH]));
// Distância até a borda da rua ou do beco mais próximo (negativa em cima dele).
export const streetDistance = (x, z) => Math.min(roadEdge(x, z), trailEdge(x, z)), roadDistance = (x, z) => roadEdge(x, z) + ROAD, trailDistance = (x, z) => trailEdge(x, z) + PATH;

// ================= Lotes =================
// Primeiro os lugares marcantes, depois as casas ao longo de cada rua e beco, até o morro ficar cheio.
export const BUILDINGS = [], AREAS = {}; const pads = [];
function place(type, x, z, dir, w, d, o = {}) { const [c, s] = unit(dir), b = { type, x: r2(x), z: r2(z), c, s, w, d, y: 0, ...o }; occupy(lot(b.x, b.z, w + (o.yard || 0), d + (o.yard || 0), c, s)); BUILDINGS.push(b); return b; }
AREAS.pitch = place('pitch', -80, 121, [1, 0], 30, 17, { yard: .6 }); AREAS.court = place('court', 80, 120, [1, 0], 24, 16, { yard: 1 });
place('church', 104, 24, [0, 1], 16, 9, { yard: 1.4 }); place('school', -112, 26, [1, 0], 20, 11, { yard: 1.4 }); place('market', -20, 116, [1, .04], 16, 9, { yard: 1 }); place('market', 78, -90, [1, .4], 14, 8, { yard: .6 });
const facing = (x, z) => { const e = .5; let dx = streetDistance(x - e, z) - streetDistance(x + e, z), dz = streetDistance(x, z - e) - streetDistance(x, z + e); return len(dx, dz) < 1e-6 ? [0, 1] : unit([dx, dz]); };
const PAINT = 12; // cores de fachada (veja morro-map.js)
let homes = 0;
// Uma casa de frente para o caminho. (fx, fz): meio da fachada; (nx, nz): para onde ela olha.
function home(fx, fz, nx, nz, w, d) {
  const x = fx - nx * d / 2, z = fz - nz * d / 2, c = nz, s = -nx, p = lot(x, z, w, d, c, s); if (len(x, z) < 33 || z > 134 || !inside(p) || !vacant(p, -.04)) return false;
  for (const [u, v] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1], [0, 0], [-.5, -1], [.5, -1], [-.5, 1], [.5, 1]]) if (streetDistance(x + u * w / 2 * c - v * d / 2 * s, z + u * w / 2 * s + v * d / 2 * c) < .25) return false;
  const k = R(), big = w >= 6.4 && d >= 5.6, type = big && k < .2 ? 'open' : big && k < .42 ? 'laje' : 'house', floors = type === 'open' ? (R() < .5 ? 1 : 2) : type === 'laje' ? 1 : 1 + Math.floor(R() * (len(x, z) > 60 ? 3 : 2.3));
  occupy(p); BUILDINGS.push({ type, x: r2(x), z: r2(z), c, s, w: r2(w), d: r2(d), y: 0, floors, v: Math.floor(R() * PAINT), n: ++homes }); return true;
}
for (const [line, half] of [...ROADS.map(l => [l, ROAD + 1.1]), ...TRAILS.map(l => [l, PATH + .35])]) for (let i = 1; i < line.length; i++) for (const side of [-1, 1]) {
  const [ax, az] = line[i - 1], [bx, bz] = line[i], L = len(bx - ax, bz - az), c = (bx - ax) / L, s = (bz - az) / L; let t = between(.5, 3);
  while (t < L - 2) { const w = between(5, 8.6), d = between(4.8, 7.6), m = t + w / 2, nx = s * side, nz = -c * side, fx = ax + c * m - nx * half, fz = az + s * m - nz * half; // a frente olha para a rua
    if (m < L && home(fx, fz, nx, nz, w, d)) t += w + (R() < .27 ? between(1.5, 2.8) : .02); else t += .9; }
}
// Miolo dos quarteirões: casas de fundo, deixando quintais.
for (let t = 0; t < 2600; t++) { const x = between(-EDGE + 4, EDGE - 4), z = between(-EDGE + 4, 130), e = streetDistance(x, z); if (e < 5) continue; const [nx, nz] = facing(x, z), w = between(4.6, 7), d = between(4.4, 6.4); if (vacant(lot(x - nx * d / 2, z - nz * d / 2, w + 1.6, d + 1.6, nz, -nx))) home(x, z, nx, nz, w, d); }

// ================= Relevo =================
function raw(x, z) {
  const n = noise2(x / 60 + 3, z / 60 + 7, 1), up = smooth(26, 158, -z + (n - .5) * 26);
  let h = 3.2 + 15.5 * up + 3.6 * smooth(56, 160, Math.abs(x)) * smooth(90, -30, z) + (noise2(x / 27, z / 27, 2) - .5) * 1.7;
  return mix(h, .9, smooth(92, 136, z));
}
const CENTER = Math.round(raw(0, 0) * 10) / 10 + .1;
for (const b of BUILDINGS) if (b.type !== 'house') pads.push({ x: b.x, z: b.z, c: b.c, s: b.s, w: b.w / 2, d: b.d / 2, h: raw(b.x, b.z) });
export const TERRAIN = createTerrain(SPAN, GRID, withPads(raw, pads, CENTER, 5)), PLAZA_Y = CENTER;
const base = (x, z) => TERRAIN.at(x, z);

// ================= Caixas =================
B.obelisk(CENTER);
const FLOOR = 2.9, corners = b => [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([u, v]) => base(b.x + u * b.w / 2 * b.c - v * b.d / 2 * b.s, b.z + u * b.w / 2 * b.s + v * b.d / 2 * b.c));
export const FRONTS = []; // o que a página desenha em cada casa: { ...lote, y: chão na fachada, top }
for (const b of BUILDINGS) {
  const put0 = group(b.x, b.z, b.c, b.s, 0), v = b.v || 0;
  if (b.type === 'house') { // fechada: uma caixa só, que desce até o ponto mais baixo do terreno
    const g = corners(b), low = Math.min(...g); b.y = r2(base(b.x - b.s * b.d / 2, b.z + b.c * b.d / 2)); b.top = r2(Math.max(b.y, Math.max(...g) - 1.1) + b.floors * FLOOR); put0(0, 0, b.w, b.d, low - .6, b.top - low + .6, 'house', v); continue; }
  b.y = base(b.x, b.z); const put = group(b.x, b.z, b.c, b.s, b.y), X = b.w / 2 - .15, Z = b.d / 2 - .15, H = FLOOR;
  if (b.type === 'open') { // casa aberta: duas portas, janelas e móveis
    const side = b.v % 2 ? 1 : -1; b.top = b.y + b.floors * FLOOR; wall(put, 0, Z, -b.w / 2, b.w / 2, H, [[side * 1.5, 1.4, 0, 2.2], [-side * 1.4, 1.3, .95, 2.1]], 'plaster', v); wall(put, 0, -Z, -b.w / 2, b.w / 2, H, [[-side * 1.5, 1.4, 0, 2.2], [side * 1.5, 1.1, 1, 2.1]], 'plaster', v);
    for (const k of [-1, 1]) wall(put, 1, k * X, -Z + .15, Z - .15, H, k === side ? [[-.3, 1.3, .95, 2.1]] : [], 'plaster', v); put(0, 0, b.w + .2, b.d + .2, H, b.floors > 1 ? FLOOR : .24, b.floors > 1 ? 'house' : 'slab', v);
    put(side * (b.w / 2 - .85), -b.d / 2 + .8, .9, .8, 0, .8, 'table'); put(-side * (b.w / 2 - .7), b.d / 2 - 1.2, .8, 1.5, 0, .75, 'crate'); }
  else if (b.type === 'laje') { // casa fechada com escada na lateral: a laje é um lugar alto com mureta
    const side = b.v % 2 ? 1 : -1, W = b.w - 1.25, lx = -side * .625; b.top = b.y + FLOOR; b.side = side; put(lx, 0, W, b.d, 0, FLOOR, 'house', v); const run = r2((b.d - 1.1) / 10); for (let i = 0; i < 10; i++) put(side * (b.w / 2 - .6), b.d / 2 - (i + .5) * run, 1.2, run, 0, .29 * (i + 1), 'step', v); put(side * (b.w / 2 - .6), -b.d / 2 + .55, 1.2, 1.1, 0, FLOOR, 'step', v);
    const m = [.55, .95, .75][b.n % 3]; put(lx, b.d / 2 - .09, W, .18, FLOOR, m, 'parapet', v); put(lx, -b.d / 2 + .09, W, .18, FLOOR, .95, 'parapet', v); put(lx - side * (W / 2 - .09), 0, .18, b.d - .36, FLOOR, m, 'parapet', v); put(lx + side * (W / 2 - .09), .7, .18, b.d - 1.8, FLOOR, .95, 'parapet', v);
    if (b.n % 4) put(lx - side * (W / 2 - 1), -b.d / 2 + 1.1, 1.15, 1.15, FLOOR, 1.35, 'tank'); if (b.n % 3 === 0) put(lx + side * .6, b.d / 2 - 1.2, 1.5, .6, FLOOR, .8, 'bricks'); }
  else if (b.type === 'church') { b.h = 5.2; b.rise = 3; b.top = b.y + b.h; wall(put, 1, X, -Z + .15, Z - .15, b.h, [[0, 2, 0, 3]], 'plaster', 8, .3); wall(put, 1, -X, -Z + .15, Z - .15, b.h, [], 'plaster', 8); for (const k of [-1, 1]) wall(put, 0, k * Z, -b.w / 2, b.w / 2, b.h, [[k * 4.6, 1.5, 0, 2.3], [-k * .4, 1.2, 1.4, 3.4], [-k * 4.4, 1.2, 1.4, 3.4]], 'plaster', 8);
    for (let i = 0; i < 6; i++) put(0, 0, b.w + .5, (b.d + .7) * (1 - (i + .5) / 6), b.h + b.rise * i / 6, b.rise / 6, 'roof', 0); for (const x of [-5, -3.2, -1.4, .4, 2.2]) for (const k of [-1, 1]) put(x, k * 2.1, .5, 2.6, 0, .85, 'bench'); put(-6.6, 0, 1, 2.2, 0, 1.05, 'table'); put(b.w / 2 - 1.4, -b.d / 2 - 1.5, 2.6, 2.6, 0, 9.5, 'tower', 8); }
  else if (b.type === 'school') { b.h = 3.1; b.top = b.y + b.h; for (const k of [-1, 1]) { wall(put, 0, k * Z, -b.w / 2, b.w / 2, b.h, [[-7, 1.5, 0, 2.3], [-4, 1.6, 1, 2.3], [0, 2, 0, 2.4], [4, 1.6, 1, 2.3], [7, 1.5, 0, 2.3]], 'plaster', 9); wall(put, 1, k * X, -Z + .15, Z - .15, b.h, [[0, 1.6, 0, 2.3]], 'plaster', 9); wall(put, 1, k * 3, -Z + .15, Z - .15, b.h, [[k * 2.6, 1.6, 0, 2.3]], 'plaster', 9, .2); } put(0, 0, b.w + .8, b.d + .8, b.h, .26, 'slab', 9);
    for (const [x, z] of [[-7.8, -2.6], [-5.4, 1.4], [6, -1.6], [8, 2.6], [0, 3.6]]) put(x, z, 1.4, .8, 0, .78, 'table'); put(0, -3.6, 2.2, .7, 0, 1.7, 'crate'); }
  else if (b.type === 'market') { b.h = 3.6; b.top = b.y + b.h; const D = b.d / 2, W = b.w / 2; wall(put, 0, -D + .15, -W, W, b.h, [[W - 2, 1.5, 0, 2.3]], 'plaster', 10); wall(put, 0, D - .15, -W, W, b.h, [[-W / 2, 3, 0, 2.7], [W / 2, 3, 0, 2.7]], 'plaster', 10); for (const k of [-1, 1]) wall(put, 1, k * (W - .15), -D + .3, D - .3, b.h, k > 0 ? [[0, 1.5, 0, 2.3]] : [], 'plaster', 10); put(0, 0, b.w + .3, b.d + .3, b.h, .28, 'slab', 10);
    for (const x of [-W + 2.4, 0, W - 3.2]) put(x, -.4, 1, b.d - 4.2, 0, 1.65, 'shelf'); put(0, D + .9, b.w - 1, 1.8, 2.85, .12, 'awning', b.v || 1); }
  else if (b.type === 'pitch') { b.top = b.y; for (const k of [-1, 1]) { for (const [a, e] of [[-15, -6], [-3.4, 3.4], [6, 15]]) put((a + e) / 2, k * 8.5, e - a, .22, 0, .95, 'parapet', 3); for (const u of [-1, 1]) put(k * 15, u * 6, .22, 4.8, 0, .95, 'parapet', 3); for (const u of [-1.6, 1.6]) put(k * 13.6, u, .14, .14, 0, 2.1, 'pole', 1); put(k * 13.6, 0, .14, 3.34, 2, .12, 'pole', 2); } }
  else if (b.type === 'court') { b.h = 5; b.top = b.y + b.h; for (const x of [-11.4, -3.8, 3.8, 11.4]) for (const k of [-1, 1]) put(x, k * 7.4, .42, .42, 0, b.h, 'pole', 3); for (let i = 0; i < 4; i++) put(0, 0, b.w + 1.4, (b.d + 1.6) * (1 - i / 4.4), b.h + i * .4, .42, 'metalroof', 0); put(-9, 0, 4, 9, 0, .9, 'stage'); put(-10.4, 3, .9, 1.4, .9, 1.4, 'speaker'); put(-10.4, -3, .9, 1.4, .9, 1.4, 'speaker'); for (const k of [-1, 1]) put(2.4, k * 6.4, 8, .5, 0, .5, 'bench'); put(9.6, 0, 1, 4.4, 0, 1.1, 'counter'); }
}

// ---------- Coisas da rua ----------
export const VEHICLES = [], PROPS = [];
const open = (p, gap = .35) => free(p, gap);
function vehicle(type, x, z, dir, v = 0) { const [c, s] = unit(dir), size = { fusca: [4, 1.6], kombi: [4.4, 1.75], pickup: [5, 1.86], bus: [10.4, 2.5] }[type], p = lot(x, z, size[0], size[1], c, s); if (!open(p, .2)) return; occupy(p); const y = base(x, z), put = group(x, z, c, s, y); VEHICLES.push({ type, x, z, c, s, y, v });
  if (type === 'fusca') { put(0, 0, 4, 1.56, .22, .66, 'vehicle'); put(-.25, 0, 2, 1.3, .88, .56, 'vehicle'); } else if (type === 'kombi') { put(0, 0, 4.3, 1.72, .28, 1.02, 'vehicle'); put(-.1, 0, 4, 1.6, 1.3, .68, 'vehicle'); } else if (type === 'pickup') { put(0, 0, 5, 1.86, .3, .72, 'vehicle'); put(.35, 0, 1.6, 1.66, 1.02, .68, 'vehicle'); for (const k of [-1, 1]) put(-1.5, k * .88, 1.95, .1, 1.02, .34, 'vehicle'); } else { put(0, 0, 10.4, 2.5, .35, 1.15, 'vehicle'); put(0, 0, 10.2, 2.4, 1.5, 1.6, 'vehicle'); }
  const [q, w, r] = { fusca: [1.2, .68, .31], kombi: [1.35, .72, .33], pickup: [1.55, .8, .39], bus: [3.2, 1.08, .5] }[type]; for (const a of [-q, q]) for (const k of [-w, w]) put(a, k, r * 2, .24, .02, r * 2 - .02, 'wheel'); }
// Carros parados junto da calçada, dos dois lados da rua.
for (const line of ROADS) for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], [bx, bz] = line[i], L = len(bx - ax, bz - az), c = (bx - ax) / L, s = (bz - az) / L; for (let t = between(6, 13); t < L - 5; t += between(9, 21)) { const k = R() < .5 ? -1 : 1, x = ax + c * t - s * k * 1.95, z = az + s * t + c * k * 1.95, u = R(); if (len(x, z) < 22) continue; vehicle(u < .5 ? 'fusca' : u < .78 ? 'kombi' : 'pickup', r2(x), r2(z), [c + between(-.05, .05), s + between(-.05, .05)], Math.floor(R() * 5)); } }
vehicle('bus', 30, 136.3, [1, .02], 0); vehicle('bus', -52, 140.6, [-1, .01], 1); vehicle('bus', 4.6, -101, [.35, 1], 2);
function prop(kind, x, z, w, d, h, dir, v = 0, gap = .3) { const [c, s] = unit(dir), p = lot(x, z, w, d, c, s); if (!open(p, gap)) return null; occupy(p); const y = base(x, z); PROPS.push({ kind, x: r2(x), z: r2(z), c, s, w, d, h, y, v }); return group(x, z, c, s, y); }
const spin = () => [between(-1, 1), between(.1, 1)];
// Barraca de feira: balcão, postes e lona.
function stall(x, z, dir, v) { const put = prop('stall', x, z, 2.8, 2, 2.4, dir, v, .5); if (!put) return; put(0, .55, 2.6, .8, 0, .95, 'counter', v); for (const u of [-1.3, 1.3]) for (const w of [-.9, .9]) put(u, w, .08, .08, 0, 2.3, 'pole', 0); put(0, 0, 3, 2.2, 2.25, .12, 'awning', v); }
// Largo em volta do obelisco: feira e muretas, dos quatro lados.
[[21, 9, [2, 5]], [-21, -9, [2, 5]], [9, -21, [5, 2]], [-9, 21, [5, 2]], [25, -13, [3, -5]], [-25, 13, [3, -5]], [-13, -25, [5, -3]], [13, 25, [5, -3]], [31, 8, [1, 6]], [-31, -8, [1, 6]]].forEach(([x, z, d], i) => stall(x, z, d, i % 4));
for (const [x, z, d, l, h] of [[16.5, -8, [3, 5], 4.2, 1.1], [-16.5, 8, [3, 5], 4.2, 1.1], [8, 16.5, [5, -3], 4.2, 1.1], [-8, -16.5, [5, -3], 4.2, 1.1], [20, 20, [1, -1], 4.6, 1.5], [-20, -20, [1, -1], 4.6, 1.5], [20, -20, [1, 1], 4.6, 1.5], [-20, 20, [1, 1], 4.6, 1.5], [28, 1.5, [0, 1], 3.6, 1.05], [-28, -1.5, [0, 1], 3.6, 1.05], [2, 28, [1, 0], 3.6, 1.05], [-2, -28, [1, 0], 3.6, 1.05]]) prop('mureta', x, z, l, .32, h, d, 0, .2)?.(0, 0, l, .32, 0, h, 'parapet', 1);
for (let k = 0; k < 3000; k++) { const x = r2(between(-EDGE + 3, EDGE - 3)), z = r2(between(-EDGE + 3, EDGE - 14)), e = streetDistance(x, z), r = len(x, z), u = R(); if (r < 18) continue; const onRoad = roadDistance(x, z) < ROAD + .4; if (onRoad && u > .1) continue;
  if (e < .3 && trailDistance(x, z) < .75) continue; // o meio do beco fica livre para passar
  if (u < .16) { const p = prop('crates', x, z, 1.1, 1.1, 1.1, spin(), k % 3, .15); if (p) { p(0, 0, 1.1, 1.1, 0, 1.1, 'crate', k % 3); if (R() < .4) p(.05, .02, .85, .85, 1.1, .8, 'crate', k % 2); } }
  else if (u < .28) prop('bricks', x, z, 1.7, .9, 1, spin(), 0, .2)?.(0, 0, 1.7, .9, 0, r2(between(.75, 1.25)), 'bricks');
  else if (u < .38) prop('tank', x, z, 1.25, 1.25, 1.4, [1, 0], 0, .2)?.(0, 0, 1.15, 1.15, 0, 1.35, 'tank');
  else if (u < .5) prop('barrel', x, z, .64, .64, .95, [1, 0], k % 3, .15)?.(0, 0, .6, .6, 0, .92, 'barrel', k % 3);
  else if (u < .6 && e > -.2) prop('dumpster', x, z, 3, 1.6, 1.35, facing(x, z).reverse(), k % 3, .4)?.(0, 0, 3, 1.6, .12, 1.25, 'dumpster', k % 3);
  else if (u < .7) { const w = r2(between(2.2, 4.4)), h = r2(between(.9, 1.7)); prop('mureta', x, z, w, .3, h, spin(), 1, .5)?.(0, 0, w, .3, 0, h, 'parapet', R() < .5 ? 2 : 1); }
  else if (u < .78 && e > -.1) { const p = prop('bar', x, z, 1.9, 1.9, .75, spin(), 0, .4); if (p) { p(0, 0, .75, .75, 0, .74, 'bartable'); for (const q of [-.75, .75]) p(q, 0, .42, .42, 0, .8, 'chair', k % 2); } }
  else if (u < .86) { const p = prop('sacks', x, z, 1.8, .7, .9, spin(), 0, .3); p?.(0, 0, 1.8, .7, 0, .9, 'sandbag'); }
  else if (u < .93 && e > .2) prop('moto', x, z, 1.9, .7, 1, spin(), k % 4, .3)?.(0, 0, 1.85, .5, .1, .85, 'moto', k % 4); }
// Postes de luz ao longo das ruas; os fios são só desenho.
export const POLES = [];
for (const line of [...ROADS, ...TRAILS.slice(0, 12)]) { const road = ROADS.includes(line), off = road ? ROAD + .45 : PATH - .05; let due = 6; for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], [bx, bz] = line[i], L = len(bx - ax, bz - az), c = (bx - ax) / L, s = (bz - az) / L; let t = due; for (; t < L; t += 19) { const x = r2(ax + c * t - s * off), z = r2(az + s * t + c * off), p = lot(x, z, .3, .3); if (len(x, z) < 24 || !inside(p) || !vacant(p, .05)) continue; occupy(p); const y = base(x, z); box(x, z, .28, .28, y - .5, y + 7.4, 1, 0, 'pole', 0); POLES.push([x, y, z, c, s, road ? 1 : 0]); } due = t - L; } }
// Árvores nos quintais e palmeiras na orla: só o tronco segura tiro.
export const TREES = [];
function tree(x, z, v, w) { const p = lot(x, z, w, w); if (!open(p, .5) || roadDistance(x, z) < ROAD + .3 || trailDistance(x, z) < PATH + .1) return false; occupy(p); const y = base(x, z); box(x, z, w, w, y - .5, y + (v > 2 ? 7 : 4), 1, 0, 'tree', v); TREES.push([x, y, z, v, w]); return true; }
for (let x = -160; x <= 160; x += 11) tree(x, 145 + (x % 2 ? .6 : 0), 3 + Math.abs(x) % 2, .36);
for (let k = 0, n = 0; k < 6000 && n < 190; k++) if (tree(r2(between(-EDGE + 3, EDGE - 3)), r2(between(-EDGE + 3, 132)), Math.floor(R() * 3), r2(between(.32, .55)))) n++;
// Quiosques, jangadas e cadeiras na areia.
for (let x = -138; x <= 138; x += 46) { const p = prop('kiosk', x, 151.5, 4.4, 3.4, 2.7, [1, 0], Math.abs(x / 46) % 4, .3); if (!p) continue; wall(p, 0, -1.55, -2.2, 2.2, 2.6, [[0, 2.4, 1.05, 2.2]], 'planks', 0, .2); for (const k of [-1, 1]) p(k * 2.1, 0, .2, 3, 0, 2.6, 'planks', 0); p(0, 1.55, 3, .2, 0, 1.05, 'planks', 0); p(0, 0, 5.2, 4.2, 2.6, .3, 'thatch', 0); }
for (let k = 0; k < 90; k++) { const x = r2(between(-158, 158)), z = r2(between(148.5, 161)), u = R(); if (u < .4) prop('boat', x, z, 5, 1.5, .9, spin(), k % 4, .8)?.(0, 0, 4.8, 1.4, 0, .9, 'boat', k % 4); else prop('parasol', x, z, 1.6, 1.3, .6, spin(), k % 4, .8)?.(0, 0, 1.5, .62, 0, .5, 'lounger', k % 4); }

// ================= Só visual, mas igual em todas as qualidades =================
export const BUSHES = []; // [x, z, tamanho, variante]
for (let t = 0; t < 12000 && BUSHES.length < 230; t++) { const x = r2(between(-EDGE + 2, EDGE - 2)), z = r2(between(-EDGE + 2, 134)), s = r2(between(.7, 1.15)); if (len(x, z) < 20 || streetDistance(x, z) < .5 || !vacant(lot(x, z, 1.1 * s, 1.1 * s), .1) || BUSHES.some(b => (b[0] - x) * (b[0] - x) + (b[1] - z) * (b[1] - z) < 7)) continue; BUSHES.push([x, z, s, Math.floor(R() * 3)]); }
export const WORLD = createWorld(TERRAIN, BOXES, EDGE);
