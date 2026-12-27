// Shared collision layout of the public test arena ("Vale Verde", a nature map).
// Server and browser import this same file, so every obstacle blocks movement and
// shots identically on both sides. This does not alter any of the game's other maps.
//
// Rules to keep when editing:
// - Every block starts at the ground: the public server ignores a base height.
// - Only seeded integer random numbers, + - * / and sqrt: engines may differ in the
//   last digit of sin/cos/pow, and both sides must build exactly the same list.
// - Block: [x, z, width x, depth z, height, kind, variant]
export const PUBLIC_MAP_SIZE = 164;

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const R = rng(20261226), r2 = v => Math.round(v * 100) / 100;
const between = (a, b) => a + R() * (b - a);

const spawnF = [];
for (let row = 0; row < 10; row++) for (let col = 0; col < 10; col++) spawnF.push([-72 + col * 16, -72 + row * 16]);

// Visual guides, also used to keep trails and water free of obstacles.
export const TRAILS = [
  [[2, -81], [-2, -58], [3, -36], [0, -18], [0, 18], [-2, 32], [4, 56], [0, 81]],
  [[-81, -2], [-54, 3], [-32, -2], [-16, 0], [16, 0], [34, 3], [60, -3], [81, 1]],
  [[2, -32], [-14, -36], [-32, -46], [-48, -42.5]],
  [[1, 44], [16, 48], [32, 50], [48, 53], [48, 62]],
  [[-32, -2], [-36, 14], [-48, 32], [-49, 52], [-32, 64], [2, 64]],
  [[34, 3], [48, -16], [49, -40], [32, -56], [0, -58]],
];
export const CREEK = [[-86, 30], [-70, 33], [-56, 31], [-40, 33], [-22, 30.5], [-2, 32], [14, 33], [28, 30.5], [48, 32], [64, 33.5], [86, 30]];
export const CREEK_HALF_WIDTH = 1.7;
export const POND = [48, 32, 7.5, 6]; // x, z, radius x, radius z

export function lineDistance(line, x, z) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], dx = bx - ax, dz = bz - az;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const ex = x - ax - dx * k, ez = z - az - dz * k; best = Math.min(best, ex * ex + ez * ez);
  }
  return Math.sqrt(best);
}
export function trailDistance(x, z) { let d = Infinity; for (const t of TRAILS) d = Math.min(d, lineDistance(t, x, z)); return d; }
// Below 0 inside the water, otherwise roughly the distance in metres to its edge.
export function waterDistance(x, z) {
  const px = (x - POND[0]) / POND[2], pz = (z - POND[1]) / POND[3];
  return Math.min(lineDistance(CREEK, x, z) - CREEK_HALF_WIDTH, (Math.sqrt(px * px + pz * pz) - 1) * POND[3]);
}

const blocks = [
  [0, -82, 164, 1, 5, 'wall'], [0, 82, 164, 1, 5, 'wall'],
  [-82, 0, 1, 164, 5, 'wall'], [82, 0, 1, 164, 5, 'wall'],
];
const put = (x, z, w, d, h, kind, variant = 0) => blocks.push([r2(x), r2(z), r2(w), r2(d), r2(h), kind, variant]);
// Room for the spawn points and, unless pieces touch on purpose, room to walk between obstacles.
function free(x, z, w, d, gap, spawnGap = 1.5) {
  if (Math.abs(x) + w / 2 > 80.2 || Math.abs(z) + d / 2 > 80.2) return false;
  for (const [sx, sz] of spawnF) if (Math.abs(x - sx) < w / 2 + spawnGap && Math.abs(z - sz) < d / 2 + spawnGap) return false;
  // Straight lane between the first two spawns, used by the server's shooting tests.
  if (x + w / 2 > -73 && x - w / 2 < -55 && Math.abs(z + 72) < d / 2 + .8) return false;
  for (const [bx, bz, bw, bd] of blocks) if (Math.abs(x - bx) < (w + bw) / 2 + gap && Math.abs(z - bz) < (d + bd) / 2 + gap) return false;
  return true;
}
function scatter(count, area, size, spacing, make, trailGap = 1.9, waterGap = .8) {
  let placed = 0;
  for (let tries = 0; tries < count * 60 && placed < count; tries++) {
    const x = r2(between(area[0], area[1])), z = r2(between(area[2], area[3])), [w, d] = size();
    if (trailDistance(x, z) < trailGap + Math.max(w, d) / 2 || waterDistance(x, z) < waterGap + Math.max(w, d) / 2 || !free(x, z, w, d, spacing)) continue;
    make(x, z, w, d); placed++;
  }
}

// ---------- Centre: ancient stone ruins ----------
put(0, 0, 5, 5, .3, 'slab'); put(0, 0, 1.8, 1.8, 5.4, 'obelisk');
[[5, 13, 4.4], [-5, 13, 1.1], [5, -13, 3.1], [-5, -13, 4.4], [13, 5, 1.3], [13, -5, 4.4], [-13, 5, 4.4], [-13, -5, 2.4]].forEach(([x, z, h], i) => put(x, z, .95, .95, h, 'column', i));
put(7.6, 3, 3.4, .95, .95, 'fallen'); put(-7.6, -3, 3.4, .95, .95, 'fallen'); put(3, -7.6, .95, 3.4, .95, 'fallen'); put(-3, 7.6, .95, 3.4, .95, 'fallen');
for (const [sx, sz, a, b] of [[1, 1, 2.8, 1.2], [-1, 1, 1.2, 2.8], [1, -1, 1.2, 2.8], [-1, -1, 2.8, 1.2]]) {
  put(sx * 16.6, sz * 18.8, 5.6, .8, a, 'ruin'); put(sx * 19, sz * 16.2, .8, 4.4, b, 'ruin');
}

// ---------- Two log cabins and a camp ----------
function cabin(cx, cz) {
  const t = .36, h = 2.6;
  for (const s of [-1, 1]) { // doors on the two long sides, slightly out of line
    const z = cz + s * 2.9, door = cx + s * .9;
    const left = cx - 3.6, right = cx + 3.6;
    put((left + door - .8) / 2, z, door - .8 - left, t, h, 'logwall'); put((right + door + .8) / 2, z, right - door - .8, t, h, 'logwall');
    const x = cx + s * 3.42; // windows open up to the roof
    put(x, cz - 1.89, t, 1.66, h, 'logwall'); put(x, cz + 1.89, t, 1.66, h, 'logwall'); put(x, cz, t, 2.12, 1, 'logwall');
  }
  put(cx - 2.4, cz + .5, .9, 1.5, .75, 'table');
}
export const CABINS = [[-48, -48], [48, 48]];
for (const [x, z] of CABINS) cabin(x, z);
export const CAMPFIRE = [48, 65];
put(48, 65, 1.1, 1.1, .3, 'fire');
put(48, 62.6, 2.8, .6, .5, 'log', 1); put(45.6, 65.2, .6, 2.6, .5, 'log', 1); put(50.4, 65, .6, 2.6, .5, 'log', 1);
export const TENTS = [[44.6, 69.6], [51.6, 69.8]];
for (const [x, z] of TENTS) { put(x, z, 2.7, 3.2, .55, 'tent'); put(x, z, 1.8, 3.2, 1.1, 'tent'); put(x, z, .85, 3.2, 1.65, 'tent'); }
put(42.4, 61.4, 1.2, 1.2, 1.2, 'crate'); put(43.7, 61.2, 1, 1, 1, 'crate'); put(-43.2, -53.2, 1.2, 1.2, 1.2, 'crate'); put(-52.8, -43.4, 1.1, 1.1, 1.1, 'crate');

// ---------- Low bridges over the creek (walkable step) ----------
put(-2, 32, 3.2, 6, .3, 'bridge'); put(-48, 32, 3.2, 6, .3, 'bridge'); put(64, 33.4, 3.2, 6, .3, 'bridge');

// ---------- Rock formations: one tall core with smaller rocks leaning on it ----------
function formation(x, z, size, height) {
  const w = size * between(.8, 1.15), d = size * between(.8, 1.15);
  if (!free(x, z, w, d, 1.1)) return;
  const own = [[x, z, w, d, height]];
  for (let i = 0, n = 3 + Math.floor(R() * 3); i < n; i++) {
    const sw = size * between(.35, .7), sd = size * between(.35, .7), side = Math.floor(R() * 4), k = between(-.42, .42);
    const sx = side < 2 ? x + (side ? 1 : -1) * (w / 2 + sw * .22) : x + k * w, sz = side < 2 ? z + k * d : z + (side === 2 ? 1 : -1) * (d / 2 + sd * .22);
    if (free(sx, sz, sw, sd, 1.1)) own.push([sx, sz, sw, sd, height * between(.22, .7)]);
  }
  own.forEach(b => put(...b, 'rock', Math.floor(R() * 5)));
}
for (const [x, z, s, h] of [[32, -32, 5, 5.2], [64, -32, 4.6, 4.2], [64, -64, 5.6, 6.2], [32, -66, 4.8, 4.6], [47, -64, 3.6, 3], [66, -47, 3.8, 3.2], [33, -48, 3.2, 2.6], [64, -16, 4, 3.6], [32, -16.5, 3.4, 2.8], [16, -48, 3.4, 3],
  [-64, 16, 4.4, 4], [-16, 46, 3.8, 3.4], [-66, 48, 4.2, 3.8], [66, 16, 4, 3.4], [16, 66, 4.2, 3.8], [-32, 47, 3.4, 2.6], [-16, -64, 3.8, 3.4], [-64, -16, 4.2, 3.8], [66, 64, 4, 3.6], [32, 16, 3.6, 2.8], [-32, -18, 3.2, 2.6]]) formation(x, z, s, h);

// ---------- Trees (variant: 0-2 broadleaf, 3 giant, 4-5 birch, 6-8 pine) ----------
const square = (a, b) => () => { const w = r2(between(a, b)); return [w, w]; };
const tree = (first, count, height) => (x, z, w, d) => put(x, z, w, d, height, 'tree', first + Math.floor(R() * count));
for (const [x, z] of [[-32, 32 + 5], [-60, 64], [16, 30 - 5], [-16, 16 + 13], [64, 48], [-64, -64]]) if (free(x, z, 1.7, 1.7, 1.2)) put(x, z, 1.7, 1.7, 5.5, 'tree', 3);
scatter(80, [-80, -8, -80, -6], square(.62, .85), 2.6, tree(6, 3, 8));         // north-west: pine wood
scatter(16, [8, 80, -80, -6], square(.62, .85), 3.5, tree(6, 3, 8));            // north-east: rocks with a few pines
scatter(9, [8, 80, -80, -6], square(.7, .9), 4, tree(0, 3, 4.5));
scatter(34, [-80, -4, 4, 80], square(.8, 1.1), 4.2, tree(0, 3, 4.5));          // south-west: meadow with broad trees
scatter(18, [-80, 80, 22, 42], square(.5, .6), 3, tree(4, 2, 5));               // birches along the creek
scatter(30, [4, 80, 4, 80], square(.75, 1.05), 4, tree(0, 3, 4.5));            // south-east: camp and pond

// ---------- Low cover spread over the whole map ----------
const lying = () => { const l = between(3.4, 5.6), t = between(.7, .9); return R() < .5 ? [r2(l), r2(t)] : [r2(t), r2(l)]; };
scatter(26, [-79, 79, -79, 79], lying, 1.3, (x, z, w, d) => put(x, z, w, d, Math.min(w, d), 'log', 0));
scatter(34, [-79, 79, -79, 79], () => [between(1.2, 2.6), between(1.2, 2.6)], 1.3, (x, z, w, d) => put(x, z, w, d, between(.8, 1.7), 'rock', Math.floor(R() * 5)));
scatter(14, [-79, 79, -79, 79], square(.7, 1), 1.3, (x, z, w, d) => put(x, z, w, d, between(.45, .7), 'stump'));

// ---------- Bushes: decoration that hides but blocks nothing, equal for everyone ----------
export const BUSHES = [];
for (let tries = 0; tries < 4000 && BUSHES.length < 90; tries++) {
  const x = r2(between(-79, 79)), z = r2(between(-79, 79)), s = r2(between(.75, 1.25));
  if (trailDistance(x, z) < 2.4 || waterDistance(x, z) < 1 || !free(x, z, 1.4 * s, 1.4 * s, .1, 2.2)) continue;
  if (BUSHES.some(b => (b[0] - x) * (b[0] - x) + (b[1] - z) * (b[1] - z) < 9)) continue;
  BUSHES.push([x, z, s, Math.floor(R() * 3)]);
}

export const PUBLIC_MAP_LAYOUT = Object.freeze({ name: 'Vale Verde', blocks, spawnF, spawnA: spawnF.slice(0, 5), patrol: [] });
