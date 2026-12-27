// Scene of the public arena ("Vale Verde"): forest, meadow, creek, rocks, ruins and cabins.
// Everything that blocks a player or a shot comes from public-map-layout.mjs, the file the
// server also uses. Grass, bushes, leaves, water and the outside scenery are only visual.
import * as THREE from 'three';
import { PUBLIC_MAP_LAYOUT, PUBLIC_MAP_SIZE, TRAILS, CREEK, CREEK_HALF_WIDTH, POND, BUSHES, CABINS, CAMPFIRE, TENTS, trailDistance, waterDistance } from './public-map-layout.js?v=1';

const HALF = PUBLIC_MAP_SIZE / 2, EDGE = HALF - .5; // EDGE: inner face of the boundary
const SUN = [-52, 58, 34], HAZE = 0xbfd3d6;
const phone = () => typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 0x5bd1e995) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const mix = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
function noise(x, y, z = 0) { // smooth value noise, 0..1
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), f = v => v * v * (3 - 2 * v), u = f(x - xi), v = f(y - yi), w = f(z - zi);
  const at = (a, b, c) => hash(xi + a, yi + b, zi + c);
  return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v), mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w);
}

// ================= Textures drawn in code, made once and reused by the replay =================
const cache = {};
function canvasTex(key, w, h, draw, { srgb = true, repeat = true } = {}) {
  if (cache[key]) return cache[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return cache[key] = t;
}
// Draws near the border are repeated on the other side so the texture tiles without seams.
function wrap(g, n, x, y, r, draw) { for (const ox of [0, x < r ? n : x > n - r ? -n : null]) for (const oy of [0, y < r ? n : y > n - r ? -n : null]) if (ox !== null && oy !== null) { g.save(); g.translate(x + ox, y + oy); draw(); g.restore(); } }
const TEX = {
  grass: () => canvasTex('grass', 512, 512, (g, n) => { const R = rng(3); g.fillStyle = '#57702f'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 90; i++) { const r = 20 + R() * 60, c = ['88,104,40', '58,88,36', '112,116,56'][i % 3]; wrap(g, n, R() * n, R() * n, r, () => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, `rgba(${c},.35)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(-r, -r, 2 * r, 2 * r); }); }
    const tones = ['#3d5a22', '#4d6d2a', '#66843a', '#7d9445', '#8f9c52', '#35501f', '#a09a5c'];
    for (let i = 0; i < 15000; i++) { const L = 5 + R() * 13, a = R() * 6.283; g.strokeStyle = tones[Math.floor(R() * tones.length)]; g.globalAlpha = .35 + R() * .5; g.lineWidth = .7 + R() * 1.1; const x = R() * n, y = R() * n, b = (R() - .5) * 5; wrap(g, n, x, y, 20, () => { g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L / 2, b, L, 0); g.stroke(); }); }
    g.globalAlpha = 1; }),
  dirt: () => canvasTex('dirt', 512, 512, (g, n) => { const R = rng(5); g.fillStyle = '#87694a'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 120; i++) { const r = 12 + R() * 55, c = i % 2 ? '104,78,52' : '164,132,94'; wrap(g, n, R() * n, R() * n, r, () => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, `rgba(${c},.4)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(-r, -r, 2 * r, 2 * r); }); }
    for (let i = 0; i < 9000; i++) { g.fillStyle = R() < .5 ? `rgba(60,42,26,${R() * .4})` : `rgba(206,178,138,${R() * .4})`; g.fillRect(R() * n, R() * n, 1 + R() * 2, 1 + R() * 2); }
    for (let i = 0; i < 260; i++) { const r = 1.5 + R() * 5, v = 120 + R() * 70 | 0, a = R() * 3; wrap(g, n, R() * n, R() * n, 8, () => { g.rotate(a); g.fillStyle = 'rgba(40,28,18,.5)'; g.beginPath(); g.ellipse(1, 1.4, r, r * .7, 0, 0, 7); g.fill(); g.fillStyle = `rgb(${v},${v * .93 | 0},${v * .82 | 0})`; g.beginPath(); g.ellipse(0, 0, r, r * .7, 0, 0, 7); g.fill(); }); } }),
  rock: () => canvasTex('rock', 512, 512, (g, n) => { const R = rng(7); g.fillStyle = '#8d8a82'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 260; i++) { const r = 10 + R() * 60, c = ['70,68,64', '176,170,158', '122,110,92', '92,98,86'][i % 4]; wrap(g, n, R() * n, R() * n, r, () => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, `rgba(${c},.34)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(-r, -r, 2 * r, 2 * r); }); }
    for (let i = 0; i < 14000; i++) { g.fillStyle = R() < .5 ? `rgba(40,38,36,${R() * .3})` : `rgba(225,220,208,${R() * .28})`; const s = 1 + R() * 2.4; g.fillRect(R() * n, R() * n, s, s); }
    for (let i = 0; i < 34; i++) { const a = R() * 6.28; wrap(g, n, R() * n, R() * n, 90, () => { g.rotate(a); for (const [c, o] of [['rgba(28,26,24,.55)', 0], ['rgba(230,224,210,.25)', 1.6]]) { g.strokeStyle = c; g.lineWidth = 1.3; g.beginPath(); g.moveTo(0, o); let y = 0; const Q = rng(i); for (let x = 0; x < 84; x += 9) { y += (Q() - .5) * 11; g.lineTo(x, y + o); } g.stroke(); } }); }
    for (let i = 0; i < 40; i++) { const r = 4 + R() * 12; wrap(g, n, R() * n, R() * n, 20, () => { for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(${120 + R() * 40 | 0},${134 + R() * 30 | 0},${70 + R() * 30 | 0},.3)`; g.beginPath(); g.arc((R() - .5) * r, (R() - .5) * r, 1 + R() * 3, 0, 7); g.fill(); } }); } }),
  bark: () => canvasTex('bark', 256, 256, (g, n) => { const R = rng(9); g.fillStyle = '#6a5138'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 420; i++) { const L = 24 + R() * 80, d = R() < .55, w = 1 + R() * 4, k = (R() - .5) * 8; wrap(g, n, R() * n, R() * n, 100, () => { g.strokeStyle = d ? `rgba(36,24,15,${.25 + R() * .45})` : `rgba(158,130,98,${.15 + R() * .35})`; g.lineWidth = w; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(k, L / 2, 0, L); g.stroke(); }); } }),
  birch: () => canvasTex('birch', 256, 256, (g, n) => { const R = rng(12); g.fillStyle = '#d9d5c8'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(150,142,126,${R() * .3})`; g.fillRect(R() * n, R() * n, 10 + R() * 50, 1); }
    for (let i = 0; i < 46; i++) { const w = 8 + R() * 44, h = 1.5 + R() * 6; wrap(g, n, R() * n, R() * n, 60, () => { g.fillStyle = `rgba(38,34,30,${.5 + R() * .4})`; g.beginPath(); g.ellipse(0, 0, w / 2, h / 2, 0, 0, 7); g.fill(); }); } }),
  rings: () => canvasTex('rings', 128, 128, (g, n) => { g.fillStyle = '#5b4128'; g.fillRect(0, 0, n, n); g.fillStyle = '#c39a66'; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill(); for (let r = 54; r > 3; r -= 5) { g.strokeStyle = 'rgba(112,74,40,.6)'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(64, 64, r, r * .95, r, 0, 7); g.stroke(); } }, { repeat: false }),
  planks: () => canvasTex('planks', 256, 256, (g, n) => { const R = rng(14); for (let y = 0; y < n; y += 32) { const v = 100 + R() * 34; g.fillStyle = `rgb(${v | 0},${v * .76 | 0},${v * .52 | 0})`; g.fillRect(0, y, n, 32); for (let k = 0; k < 22; k++) { g.strokeStyle = `rgba(50,32,18,${R() * .3})`; const q = y + R() * 32; g.beginPath(); g.moveTo(0, q); g.lineTo(n, q); g.stroke(); } g.fillStyle = 'rgba(20,12,6,.7)'; g.fillRect(0, y, n, 3); } }),
  bricks: () => canvasTex('bricks', 512, 512, (g, n) => { const R = rng(16); g.fillStyle = '#4b463d'; g.fillRect(0, 0, n, n);
    for (let row = 0; row < 8; row++) for (let k = -1; k < 5; k++) { const x = k * 128 + (row % 2) * 64, y = row * 64, seed = hash(row, (k + 4) % 4, 3), v = 138 + seed * 46; g.fillStyle = `rgb(${v | 0},${v * .96 | 0},${v * .84 | 0})`; g.beginPath(); g.roundRect ? g.roundRect(x + 3, y + 3, 122, 58, 9) : g.rect(x + 3, y + 3, 122, 58); g.fill(); g.fillStyle = 'rgba(255,250,230,.18)'; g.fillRect(x + 8, y + 5, 112, 5); g.fillStyle = 'rgba(20,18,14,.22)'; g.fillRect(x + 8, y + 52, 112, 7); }
    for (let i = 0; i < 9000; i++) { g.fillStyle = R() < .6 ? `rgba(40,36,28,${R() * .3})` : `rgba(235,228,205,${R() * .25})`; g.fillRect(R() * n, R() * n, 1 + R() * 3, 1 + R() * 2); }
    for (let i = 0; i < 60; i++) { const r = 6 + R() * 22; wrap(g, n, R() * n, R() * n, 30, () => { for (let k = 0; k < 24; k++) { g.fillStyle = `rgba(${74 + R() * 34 | 0},${98 + R() * 28 | 0},42,.28)`; g.beginPath(); g.arc((R() - .5) * r * 1.6, (R() - .5) * r, 1 + R() * 4, 0, 7); g.fill(); } }); } }),
  canvas: () => canvasTex('canvas', 128, 128, (g, n) => { const R = rng(18); g.fillStyle = '#8c8455'; g.fillRect(0, 0, n, n); for (let i = 0; i < 128; i += 2) { g.fillStyle = `rgba(50,46,24,${R() * .22})`; g.fillRect(i, 0, 1, n); g.fillRect(0, i, n, 1); } }),
  leaves: () => canvasTex('leaves', 256, 256, (g, n) => { const R = rng(21);
    for (let i = 0; i < 230; i++) { const deep = i / 230, a = R() * 6.283, r = Math.sqrt(R()) * 104, L = 13 + R() * 13, v = .5 + deep * .55 + (R() - .5) * .22;
      g.save(); g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); g.rotate(a + (R() - .5) * 1.8); g.fillStyle = `rgb(${clamp(150 * v, 0, 255) | 0},${clamp(178 * v, 0, 255) | 0},${clamp(88 * v, 0, 255) | 0})`;
      g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(0, -L * .62, L, 0); g.quadraticCurveTo(0, L * .62, -L, 0); g.fill(); g.strokeStyle = `rgba(230,240,170,${.12 + deep * .2})`; g.lineWidth = 1; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L, 0); g.stroke(); g.restore(); } }, { repeat: false }),
  needles: () => canvasTex('needles', 256, 256, (g, n) => { const R = rng(23); g.lineCap = 'round'; // a drooping branch, base at the top of the picture
    const twig = (x, y, a, L, w) => { const ex = x + Math.sin(a) * L, ey = y + Math.cos(a) * L; g.strokeStyle = '#4b3b28'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
      for (let k = 0; k < L * 1.5; k++) { const t = R(), s = R() < .5 ? -1 : 1, l = (12 + R() * 9) * (1.1 - t * .45), v = .55 + R() * .6, b = a + s * (.55 + R() * .5); g.strokeStyle = `rgb(${96 * v | 0},${134 * v | 0},${92 * v | 0})`; g.lineWidth = 2 + R() * 1.4; const px = x + Math.sin(a) * L * t, py = y + Math.cos(a) * L * t; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.sin(b) * l, py + Math.cos(b) * l); g.stroke(); } };
    for (let y = 12; y < 215; y += 19) for (const s of [-1, 1]) twig(128, y, s * (1.02 - y * .0016), 104 - y * .3 + R() * 8, 3); twig(128, 2, 0, 232, 5); }, { repeat: false }),
};

// ================= Geometry helpers =================
// Collects triangles with position, normal, uv and colour, then makes one light mesh per material.
class Bag {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  add(geo, matrix, color = [1, 1, 1], uv) {
    const g = geo.index ? geo.toNonIndexed() : geo; if (matrix) g.applyMatrix4(matrix);
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array;
    for (let i = 0; i < P.length; i += 3) {
      this.p.push(P[i], P[i + 1], P[i + 2]); this.n.push(N[i], N[i + 1], N[i + 2]);
      const j = i / 3 * 2, t = uv ? uv(P[i], P[i + 1], P[i + 2], N[i], N[i + 1], N[i + 2]) : [U[j], U[j + 1]]; this.u.push(t[0], t[1]);
      const c = typeof color === 'function' ? color(P[i], P[i + 1], P[i + 2], N[i], N[i + 1], N[i + 2]) : color; this.c.push(c[0], c[1], c[2]);
    }
    g.dispose(); return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return g;
  }
}
const _e = new THREE.Euler(), _q = new THREE.Quaternion();
const at = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')).clone(), new THREE.Vector3(sx, sy, sz));
// Texture laid on the world itself: no stretching and no visible joints between pieces.
const worldUV = size => (x, y, z, nx, ny, nz) => { const a = Math.abs(nx), b = Math.abs(ny), c = Math.abs(nz); return b >= a && b >= c ? [x / size, z / size] : a > c ? [z / size, y / size] : [x / size, y / size]; };

// A rock that fills its collision box: only the corners are worn, faces stay within a few centimetres.
function rockGeometry(w, d, h, seed) {
  const n = v => clamp(Math.ceil(v / .6), 3, 8), g = new THREE.BoxGeometry(w, h, d, n(w), n(h), n(d)), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i) / w * 2, y = P.getY(i) / h * 2, z = P.getZ(i) / d * 2; const L = Math.max(Math.hypot(x, z), .001), corner = Math.max(0, L - 1) / .414;
    const k = 1 - corner * .23; x *= k; z *= k; const lip = Math.max(0, y) * Math.max(Math.abs(x), Math.abs(z)); y -= lip * lip * .24;
    const X = x * w / 2, Y = y * h / 2 + h / 2, Z = z * d / 2, f = 1.5, j = Math.min(.34, .2 * Math.min(w, d));
    P.setXYZ(i, X + (noise(X * f + seed, Y * f, Z * f) - .5) * j, Y + (Y > .05 ? (noise(X * f, Y * f + seed, Z * f) - .5) * j : -.08), Z + (noise(X * f, Y * f, Z * f + seed) - .5) * j);
  }
  const flat = g.toNonIndexed(); g.dispose(); flat.computeVertexNormals(); return flat;
}
const rockColor = (tone, height) => (x, y, z, nx, ny) => { // moss on top, damp and dark at the foot
  const foot = mix(.55, 1, smooth(0, .7, y)), moss = smooth(.55, .95, ny) * smooth(.3, .62, noise(x * .7, z * .7, 4)) * .85, v = tone * foot * mix(.92, 1.06, noise(x, y, z));
  return [mix(v, .5 * tone, moss), mix(v * .98, .66 * tone, moss), mix(v * .94, .3 * tone, moss)];
};
// Clump of crossed leaf cards. Normals point out of the crown, so light wraps around it softly.
function crown(blobs, cards, size, seed, low) {
  const R = rng(seed), g = { p: [], n: [], u: [], c: [] }, X = new THREE.Vector3(), Y = new THREE.Vector3(), O = new THREE.Vector3(), N = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let cx = 0, cy = 0, cz = 0; for (const b of blobs) { cx += b[0] / blobs.length; cy += b[1] / blobs.length; cz += b[2] / blobs.length; }
  for (const [bx, by, bz, r] of blobs) for (let i = 0; i < cards; i++) {
    const t = R() * 6.283, v = R() * 1.8 - .8, s = Math.sqrt(Math.max(0, 1 - v * v)), rr = r * (.62 + R() * .38);
    N.set(Math.cos(t) * s, v, Math.sin(t) * s); O.set(bx, Math.max(low, by + N.y * rr * .85), bz).addScaledVector(new THREE.Vector3(N.x, 0, N.z), rr);
    N.add(new THREE.Vector3(R() - .5, R() - .5, R() - .5)).normalize(); X.crossVectors(Math.abs(N.y) > .9 ? new THREE.Vector3(1, 0, 0) : up, N).normalize(); Y.crossVectors(N, X);
    const a = R() * 6.283, ca = Math.cos(a), sa = Math.sin(a), h = size * (.75 + R() * .5) / 2, U = X.clone().multiplyScalar(ca).addScaledVector(Y, sa), V = Y.clone().multiplyScalar(ca).addScaledVector(X, -sa);
    const quad = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    for (const [q, w] of quad) { const px = O.x + (U.x * q + V.x * w) * h, py = O.y + (U.y * q + V.y * w) * h, pz = O.z + (U.z * q + V.z * w) * h;
      const nx = px - cx, ny = (py - cy) * 1.2 + .8, nz = pz - cz, L = Math.hypot(nx, ny, nz) || 1; g.p.push(px, py, pz); g.n.push(nx / L, ny / L, nz / L); g.u.push(q / 2 + .5, w / 2 + .5);
      const shade = mix(.5, 1.12, clamp((py - cy) / (r * 2.4) + .5, 0, 1)); g.c.push(shade, shade, shade * .94); }
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); o.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3)); return o;
}
function pineCrown(seed, tiers, base, top, radius) { // rings of drooping branches
  const R = rng(seed), p = [], n = [], u = [], c = [];
  for (let k = 0; k < tiers; k++) { const t = k / (tiers - 1), y = mix(base, top, t), r = radius * (1 - t * .86) * (.9 + R() * .2), count = t > .7 ? 5 : 8, turn = R() * 6.28;
    for (let i = 0; i < count; i++) { const a = turn + i / count * 6.283 + (R() - .5) * .3, dx = Math.cos(a), dz = Math.sin(a), w = r * mix(.52, .7, t), drop = r * (.34 + R() * .16), rise = .25;
      const A = [-dz * w * .5, rise, dx * w * .5], B = [dz * w * .5, rise, -dx * w * .5], E = [dx * r - dz * w * .62, -drop, dz * r + dx * w * .62], F = [dx * r + dz * w * .62, -drop, dz * r - dx * w * .62];
      for (const [v, uv, tip] of [[A, [0, 1], 0], [E, [0, 0], 1], [F, [1, 0], 1], [A, [0, 1], 0], [F, [1, 0], 1], [B, [1, 1], 0]]) { p.push(v[0], y + v[1], v[2]); const L = Math.hypot(1, .9); n.push(dx / L, .9 / L, dz / L); u.push(...uv); const s = mix(.42, 1.1, tip) * mix(.8, 1.1, t); c.push(s, s, s); } } }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); o.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return o;
}
// Trunk one metre wide (as its collision box) and one metre tall per unit of height.
function trunkGeometry(height, taper, branches, seed) {
  const R = rng(seed), bag = new Bag(), rows = 7, g = new THREE.CylinderGeometry(1, 1, 1, 9, rows, true), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const t = P.getY(i) + .5, a = Math.atan2(P.getZ(i), P.getX(i)), y = t * t * height, r = .54 * mix(1, taper, t) + Math.max(0, .5 - y) * .2 * (1 + .5 * Math.sin(a * 4 + seed)), bend = Math.sin(t * 2.4) * .1 * smooth(2, height, y); P.setXYZ(i, Math.cos(a) * r + bend, y - .05, Math.sin(a) * r); }
  g.computeVertexNormals(); const shade = (x, y) => { const v = mix(.6, 1, smooth(0, 1.2, y)); return [v, v, v]; };
  const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * 2, P.getY(i) / 1.6); bag.add(g, null, shade);
  for (let k = 0; k < branches; k++) { const a = k / branches * 6.283 + R(), L = height * .38, m = new THREE.CylinderGeometry(.09, .2, L, 5, 1, true); m.translate(0, L / 2, 0); bag.add(m, at(0, height * (.55 + R() * .2), 0, 0, a, .75 + R() * .3), [.8, .8, .8]); }
  return bag.geometry();
}

// ================= Materials =================
// Leaves, grass and water move with one shared clock, advanced only when the scene is drawn.
function sway(mat, clock, amount, fade) {
  mat.onBeforeCompile = s => { s.uniforms.uTime = clock;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 root = modelMatrix * ${fade ? 'instanceMatrix * ' : '\n#ifdef USE_INSTANCING\n instanceMatrix *\n#endif\n'} vec4(0., 0., 0., 1.);
      float gust = sin(uTime * 1.3 + root.x * .21 + root.z * .17) * .6 + sin(uTime * 2.9 + root.x * .9 + position.y * 1.7) * .4;
      ${fade ? `float far = distance(root.xz, cameraPosition.xz); transformed *= 1. - smoothstep(${(fade * .6).toFixed(1)}, ${fade.toFixed(1)}, far); float bend = position.y * position.y;` : 'float bend = max(0., position.y - 1.) * .25 + length(position.xz) * .2;'}
      transformed.x += gust * bend * ${amount.toFixed(3)}; transformed.z += gust * bend * ${(amount * .6).toFixed(3)};`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
  mat.customProgramCacheKey = () => 'sway' + amount + '/' + (fade || 0); return mat;
}
const solid = (map, o) => new THREE.MeshLambertMaterial({ map, vertexColors: true, ...o });

function groundMask() { // r: trail, g: water bank, b: shade under trees and rocks
  return canvasTex('mask', 1024, 1024, (g, n) => {
    const img = g.createImageData(n, n), D = img.data, s = PUBLIC_MAP_SIZE / n, step = 4, m = n / step + 1, T = new Float32Array(m * m), W = new Float32Array(m * m);
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const x = i * step * s - HALF, z = j * step * s - HALF; T[j * m + i] = trailDistance(x, z); W[j * m + i] = waterDistance(x, z); }
    for (const [cx, cz] of [[0, 0], CAMPFIRE, ...CABINS]) for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const d = Math.hypot(i * step * s - HALF - cx, j * step * s - HALF - cz) - 2.4; if (d < T[j * m + i]) T[j * m + i] = d; }
    const read = (A, i, j) => { const x = i / step, y = j / step, a = x | 0, b = y | 0, u = x - a, v = y - b, q = b * m + a; return mix(mix(A[q], A[q + 1], u), mix(A[q + m], A[q + m + 1], u), v); };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 4, w = noise(i * .06, j * .06) - .5 + (noise(i * .22, j * .22, 9) - .5) * .5;
      D[k] = 255 * (1 - smooth(.8, 2.1, read(T, i, j) + w * 1.3)); D[k + 1] = 255 * (1 - smooth(-.2, 1.7, read(W, i, j) + w)); D[k + 2] = 0; D[k + 3] = 255; }
    g.putImageData(img, 0, 0); g.globalCompositeOperation = 'lighter';
    for (const [x, z, w, d, , kind] of PUBLIC_MAP_LAYOUT.blocks) { if (kind === 'wall' || kind === 'bridge' || kind === 'slab') continue;
      const pad = kind === 'tree' ? 1.5 : .8, px = (x + HALF) / s, pz = (z + HALF) / s; g.save(); g.translate(px, pz); g.scale((w / 2 + pad) / s, (d / 2 + pad) / s);
      const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, 'rgba(0,0,215,1)'); q.addColorStop(.45, 'rgba(0,0,170,1)'); q.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore(); }
  }, { srgb: false, repeat: false });
}
function groundMaterial() {
  const mat = new THREE.MeshLambertMaterial({ map: TEX.grass() }), mask = groundMask(), dirt = TEX.dirt();
  mat.onBeforeCompile = s => { s.uniforms.uMask = { value: mask }; s.uniforms.uDirt = { value: dirt };
    s.vertexShader = 'varying vec2 vWorld;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWorld = (modelMatrix * vec4(position, 1.)).xz;');
    s.fragmentShader = 'varying vec2 vWorld; uniform sampler2D uMask, uDirt;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      vec3 m = texture2D(uMask, vec2(vWorld.x, -vWorld.y) / ${PUBLIC_MAP_SIZE.toFixed(1)} + .5).rgb;
      vec3 turf = mix(texture2D(map, vWorld / 3.1).rgb, texture2D(map, vWorld.yx / 11.7).rgb, .4);
      float patchy = texture2D(map, vWorld / 61.).g; turf *= mix(vec3(.82, .92, .8), vec3(1.3, 1.17, .92), smoothstep(.1, .24, patchy));
      vec3 soil = mix(texture2D(uDirt, vWorld / 3.7).rgb, texture2D(uDirt, vWorld.yx / 13.).rgb, .35);
      float edge = dot(turf, vec3(.8)); vec3 c = mix(turf, soil, smoothstep(.25, .75, m.r + (edge - .12) * -.9));
      c = mix(c, soil * vec3(.62, .58, .52), smoothstep(.1, .8, m.g)); c *= 1. - m.b * .5; diffuseColor.rgb *= c;`); };
  return mat;
}
function waterMaterial(clock) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { sun: { value: new THREE.Vector3(...SUN).normalize() } }]),
    vertexShader: `varying vec3 vW; varying float vEdge; attribute float edge;\n#include <fog_pars_vertex>\nvoid main(){ vEdge = edge; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `varying vec3 vW; varying float vEdge; uniform vec3 sun; uniform float uTime;\n#include <fog_pars_fragment>
      float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
      void main(){ vec2 p = vW.xz * 1.7 + vec2(-uTime * .55, uTime * .08); float e = .12;
        float a = n(p) + .5 * n(p * 2.3 + uTime * .4), b = n(p + vec2(e, 0)) + .5 * n((p + vec2(e, 0)) * 2.3 + uTime * .4), c = n(p + vec2(0, e)) + .5 * n((p + vec2(0, e)) * 2.3 + uTime * .4);
        vec3 N = normalize(vec3((a - b) * .55, 1., (a - c) * .55)), V = normalize(cameraPosition - vW); float f = .06 + .94 * pow(1. - max(dot(N, V), 0.), 4.);
        vec3 deep = mix(vec3(.12, .15, .08), vec3(.03, .11, .1), smoothstep(.1, .8, vEdge)); vec3 col = mix(deep, vec3(.26, .43, .54), clamp(f, 0., .8));
        col += vec3(1., .9, .7) * pow(max(dot(reflect(-sun, N), V), 0.), 90.) * 1.6; col += vec3(.5) * smoothstep(.2, .03, abs(vEdge - .1 - a * .05)) * .22;
        gl_FragColor = vec4(col, smoothstep(0., .22, vEdge) * mix(.72, .93, smoothstep(.2, .9, vEdge)));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}` });
}

// ================= Parts of the scene =================
function addSky(scene) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(520, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: new THREE.Vector3(...SUN).normalize() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vP; uniform vec3 sun;
      float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
      float fbm(vec2 p){ return n(p) * .5 + n(p * 2.1 + 7.) * .27 + n(p * 4.3 + 3.) * .15 + n(p * 8.7) * .08; }
      void main(){ vec3 d = normalize(vP); float y = max(d.y, 0.); vec3 c = mix(vec3(.66, .8, .86), vec3(.13, .36, .68), pow(y, .5));
        float s = max(dot(d, sun), 0.); c += vec3(1., .8, .5) * (pow(s, 900.) * 5. + pow(s, 24.) * .3 + pow(s, 4.) * .1);
        vec2 q = d.xz / (y + .16) * 1.5; float a = fbm(q), k = smoothstep(.47, .72, a) * smoothstep(.02, .2, d.y); float lit = clamp((a - fbm(q + sun.xz * .25)) * 2.6 + .72, .45, 1.1);
        c = mix(c, vec3(1., .97, .92) * lit, k * .88); gl_FragColor = vec4(c, 1.);\n#include <colorspace_fragment>\n}` }));
  m.renderOrder = -2; m.frustumCulled = false; scene.add(m);
}
const squareAt = (u, s) => { const k = (u % 1 + 1) % 1 * 4, side = Math.floor(k), t = (k - side) * 2 - 1; return side === 0 ? [t * s, -s] : side === 1 ? [s, t * s] : side === 2 ? [-t * s, s] : [-s, -t * s]; };
const cliffTop = (x, z) => 6.4 + noise(x * .05, z * .05, 2) * 4.5 + noise(x * .21, z * .21, 5) * 1.4;
function hillHeight(x, z) { const s = Math.max(Math.abs(x), Math.abs(z)), k = clamp((s - EDGE) / 170, 0, 1); return cliffTop(x, z) + k * 34 * noise(x * .014 + 9, z * .014) + k * k * 26; }
function ring(rows, columns, point, close) { // square ring around the arena, from the inside out
  const p = [], u = []; for (let j = 0; j < rows.length; j++) for (let i = 0; i <= columns; i++) { const v = point(i / columns, rows[j], j); p.push(v[0], v[1], v[2]); u.push(v[3], v[4]); }
  const idx = [], w = columns + 1; for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < columns; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function addSurroundings(scene, rock) {
  // Cliff: its foot stands exactly on the collision boundary and it only leans outwards.
  const columns = 4 * 80, levels = [-.1, .9, 2, 3.2, 4.5, 1e3], cliff = ring(levels, columns, (u, y, j) => {
    const [ex, ez] = squareAt(u, EDGE), top = cliffTop(ex, ez), h = j === levels.length - 1 ? top : y, ridge = noise(ex * 1.3 + 200, h * .6, ez * 1.3 + 200), out = j === 0 ? 0 : ridge * .55 + h * .1 + (j === levels.length - 1 ? .5 : 0), [x, z] = squareAt(u, EDGE + out);
    return [x, h, z, u * 4 * 164 / 3.4, h / 3.4]; });
  const flat = cliff.toNonIndexed(); cliff.dispose(); flat.computeVertexNormals(); const P = flat.attributes.position, N = flat.attributes.normal, C = [];
  for (let i = 0; i < P.count; i++) C.push(...rockColor(.92)(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i) * 1.5, N.getZ(i))); flat.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const wall = new THREE.Mesh(flat, new THREE.MeshLambertMaterial({ map: rock.map, vertexColors: true, side: THREE.DoubleSide })); wall.castShadow = wall.receiveShadow = true; scene.add(wall);
  const hills = ring([EDGE + .3, 84, 88, 96, 108, 126, 150, 185, 235, 300], 160, (u, s) => { const [x, z] = squareAt(u, s); return [x, hillHeight(x, z) + (s < 83 ? -1.4 : s < 86 ? .15 : 0), z, x / 9, z / 9]; });
  scene.add(new THREE.Mesh(hills, new THREE.MeshLambertMaterial({ map: TEX.grass(), color: 0xc4d2a8, side: THREE.DoubleSide })));
  // Mountains on the horizon, already tinted by the distance.
  const mp = [], mc = [], seg = 150, low = new THREE.Color(0x8fabb4), high = new THREE.Color(0x7690a4), snow = new THREE.Color(0xe8eef2);
  const peak = i => { const a = i / seg * 6.283, k = noise(Math.cos(a) * 3.1 + 5, Math.sin(a) * 3.1 + 5) * .7 + noise(i * .31, 3) * .2 + noise(i * .9, 8) * .1; return 46 + k * k * 210; };
  for (let i = 0; i < seg; i++) { const v = [[i, 0], [i + 1, 0], [i, .62], [i + 1, 0], [i + 1, .62], [i, .62], [i, .62], [i + 1, .62], [i, 1], [i + 1, .62], [i + 1, 1], [i, 1]];
    for (const [k, t] of v) { const a = (k % seg) / seg * 6.283, r = 470 - t * 40 * noise(k * .7, 2), h = peak(k % seg) * t; mp.push(Math.cos(a) * r, h - 4, Math.sin(a) * r); const c = low.clone().lerp(high, t).lerp(snow, t === 1 ? smooth(95, 135, h) : 0); mc.push(c.r, c.g, c.b); } }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3)); mg.setAttribute('color', new THREE.Float32BufferAttribute(mc, 3));
  const mountains = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); mountains.renderOrder = -1; scene.add(mountains);
}
function addWater(scene, clock) {
  const p = [], e = [], quad = (a, b, c, d) => { for (const v of [a, b, c, b, d, c]) { p.push(v[0], .03, v[1]); e.push(v[2]); } };
  const line = new THREE.CatmullRomCurve3(CREEK.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal').getPoints(110).filter(v => Math.abs(v.x) <= EDGE + .4), half = CREEK_HALF_WIDTH + .35, across = [-1, -.55, 0, .55, 1];
  const rows = line.map((v, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L; return across.map(k => [v.x + nx * k * half, v.z + nz * k * half, 1 - Math.abs(k)]); });
  const inPond = v => ((v[0] - POND[0]) / POND[2]) ** 2 + ((v[1] - POND[1]) / POND[3]) ** 2 < .8;
  for (let i = 1; i < rows.length; i++) if (!inPond(rows[i][2]) || !inPond(rows[i - 1][2])) for (let k = 1; k < across.length; k++) quad(rows[i - 1][k - 1], rows[i - 1][k], rows[i][k - 1], rows[i][k]);
  const rings = [0, .5, .8, 1.05], n = 40, spot = (i, r) => { const a = i / n * 6.283, w = 1 + (noise(Math.cos(a) * 2 + 4, Math.sin(a) * 2 + 4) - .5) * .16 * r; return [POND[0] + Math.cos(a) * POND[2] * r * w, POND[1] + Math.sin(a) * POND[3] * r * w, clamp((1.05 - r) * 2.4, 0, 1)]; };
  for (let j = 1; j < rings.length; j++) for (let i = 0; i < n; i++) quad(spot(i, rings[j - 1]), spot(i + 1, rings[j - 1]), spot(i, rings[j]), spot(i + 1, rings[j]));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('edge', new THREE.Float32BufferAttribute(e, 1));
  const mat = waterMaterial(clock); mat.uniforms.uTime = clock; mat.side = THREE.DoubleSide; const m = new THREE.Mesh(g, mat); m.renderOrder = 2; scene.add(m);
}
function addGrass(scene, clock, lite) {
  const R = rng(41), size = 12, cells = Math.ceil(PUBLIC_MAP_SIZE / size), reach = lite ? 22 : 32, per = lite ? 2.6 : 5, p = [], n = [], c = [];
  for (let i = 0; i < 8; i++) { const a = R() * 6.283, r = R() * .2, x = Math.cos(a) * r, z = Math.sin(a) * r, h = .17 + R() * .19, t = R() * 6.283, w = .014 + R() * .008, dx = Math.cos(t), dz = Math.sin(t), lx = (R() - .5) * .22, lz = (R() - .5) * .22;
    const v = [[x - dx * w, 0, z - dz * w, 0], [x + dx * w, 0, z + dz * w, 0], [x + lx * .4 - dx * w * .8, h * .6, z + lz * .4 - dz * w * .8, .6], [x + lx * .4 + dx * w * .8, h * .6, z + lz * .4 + dz * w * .8, .6], [x + lx, h, z + lz, 1]];
    for (const k of [0, 1, 2, 1, 3, 2, 2, 3, 4]) { p.push(v[k][0], v[k][1], v[k][2]); n.push(0, 1, 0); const s = mix(.42, 1.2, v[k][3]); c.push(s, s, s * .85); } }
  const tuft = new THREE.BufferGeometry(); tuft.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); tuft.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); tuft.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const fp = [], fn = [], fc = []; for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283, b = a + .9, q = (r, t, y) => [Math.cos(t) * r, y, Math.sin(t) * r]; for (const v of [q(0, 0, .34), q(.05, a, .355), q(.05, b, .355)]) { fp.push(...v); fn.push(0, 1, 0); fc.push(1, 1, 1); } }
  for (const v of [[-.005, 0, 0], [.005, 0, 0], [0, .34, 0]]) { fp.push(...v); fn.push(0, 1, 0); fc.push(.12, .3, .08); }
  const flower = new THREE.BufferGeometry(); flower.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); flower.setAttribute('normal', new THREE.Float32BufferAttribute(fn, 3)); flower.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
  const mat = sway(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), clock, .9, reach), O = new THREE.Object3D(), col = new THREE.Color(), chunks = [];
  const bases = PUBLIC_MAP_LAYOUT.blocks.filter(b => b[5] !== 'wall'), petals = [0xfff3d0, 0xf2c83c, 0xb68be0, 0xf08a9a];
  for (let cz = 0; cz < cells; cz++) for (let cx = 0; cx < cells; cx++) {
    const x0 = -HALF + cx * size, z0 = -HALF + cz * size, near = bases.filter(b => Math.abs(b[0] - x0 - size / 2) < b[2] / 2 + size / 2 + 1 && Math.abs(b[1] - z0 - size / 2) < b[3] / 2 + size / 2 + 1), spots = [], blooms = [];
    for (let i = 0; i < size * size * per; i++) { const x = x0 + R() * size, z = z0 + R() * size; if (Math.abs(x) > EDGE - .1 || Math.abs(z) > EDGE - .1) continue;
      const wild = noise(x * .13, z * .13, 6); if (R() > .35 + wild * 1.1 || trailDistance(x, z) < 1.5 + wild || waterDistance(x, z) < .5 || Math.hypot(x, z) < 4.6 || CABINS.some(b => Math.abs(x - b[0]) < 3.6 && Math.abs(z - b[1]) < 3.1) || Math.hypot(x - CAMPFIRE[0], z - CAMPFIRE[1]) < 3) continue;
      if (near.some(b => Math.abs(x - b[0]) < b[2] / 2 + .04 && Math.abs(z - b[1]) < b[3] / 2 + .04)) continue;
      (noise(x * .17 + 30, z * .17, 2) > .66 && R() < .16 ? blooms : spots).push([x, z, wild]); }
    for (const [list, geo] of [[spots, tuft], [blooms, flower]]) { if (!list.length) continue; const m = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(([x, z, wild], i) => { const s = .7 + wild * .55 + R() * .3; O.position.set(x, 0, z); O.rotation.y = R() * 6.283; O.scale.set(s * 1.25, geo === flower ? .8 + R() * .3 : s, s * 1.25); O.updateMatrix(); m.setMatrixAt(i, O.matrix);
        geo === flower ? col.setHex(petals[Math.floor(noise(x * .1, z * .1, 12) * 3.99)]) : col.setRGB(mix(.1, .25, noise(x * .09, z * .09, 1)) + R() * .05, mix(.24, .33, R()), .045 + R() * .03); m.setColorAt(i, col); });
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + size / 2, .2, z0 + size / 2), size * .75); m.receiveShadow = true; m.userData.at = [x0 + size / 2, z0 + size / 2]; scene.add(m); chunks.push(m); }
  }
  return camera => { for (const m of chunks) { const dx = m.userData.at[0] - camera.x, dz = m.userData.at[1] - camera.z, r = reach + size * .75; m.visible = dx * dx + dz * dz < r * r; } };
}
function instanced(scene, geo, mat, list, shadow = true) { // list: [matrix, colour]
  if (!list.length) return null; const m = new THREE.InstancedMesh(geo, mat, list.length), c = new THREE.Color();
  list.forEach(([matrix, color], i) => { m.setMatrixAt(i, matrix); m.setColorAt(i, c.set(color ?? 0xffffff)); }); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); return m;
}
function addTrees(scene, clock) {
  const lite = phone(), n = v => lite ? Math.round(v * .62) : v, big = lite ? 1.18 : 1; // phones draw fewer, larger leaf cards
  const R = rng(61), kinds = PUBLIC_MAP_LAYOUT.blocks.filter(b => b[5] === 'tree');
  const leaf = sway(new THREE.MeshLambertMaterial({ map: TEX.leaves(), vertexColors: true, alphaTest: .42, side: THREE.DoubleSide }), clock, .05), needle = sway(new THREE.MeshLambertMaterial({ map: TEX.needles(), vertexColors: true, alphaTest: .36, side: THREE.DoubleSide }), clock, .03);
  const bark = solid(TEX.bark()), birch = solid(TEX.birch());
  const round = [[[0, 6.4, 0, 1.9], [1.7, 5.4, .5, 1.5], [-1.5, 5.5, .9, 1.5], [.3, 5.2, -1.7, 1.5], [-.7, 5, 1.6, 1.3], [.8, 7.3, .3, 1.3]], [[0, 7, 0, 1.8], [1.4, 5.8, 1, 1.5], [-1.6, 6.1, -.4, 1.5], [.5, 5.5, -1.5, 1.4], [-.2, 8.2, .3, 1.2]], [[0, 5.9, 0, 1.8], [2, 5.2, -.4, 1.4], [-2, 5.2, .2, 1.4], [.2, 5, 1.9, 1.4], [-.4, 5.1, -1.9, 1.4], [.9, 6.7, .7, 1.3]]];
  const crowns = [...round.map((b, i) => crown(b, n(17), 1.75 * big, 70 + i, 3.6)), crown([[0, 9.4, 0, 2.8], [3, 8, .6, 2.4], [-2.8, 8.2, 1.4, 2.4], [.6, 7.8, -3, 2.4], [-1, 7.6, 3, 2.2], [1.4, 11, .6, 2.1]], n(24), 2.5 * big, 80, 5),
    crown([[0, 6.6, 0, 1.2], [.6, 5.4, .4, 1.1], [-.6, 5.2, -.4, 1.1], [.1, 7.8, -.1, .9]], n(15), 1.25 * big, 81, 3.6), crown([[.2, 6.9, 0, 1.2], [-.6, 5.7, .5, 1.1], [.6, 5.1, -.4, 1], [0, 8, .1, .8]], n(15), 1.25 * big, 82, 3.6)];
  const pines = [pineCrown(90, 9, 3.3, 11.6, 2.5), pineCrown(91, 10, 3.1, 13.4, 2.3), pineCrown(92, 8, 3.4, 10.2, 2.7)];
  const oakTrunk = trunkGeometry(6, .42, 5, 1), giantTrunk = trunkGeometry(9, .45, 6, 2), birchTrunk = trunkGeometry(7.4, .3, 0, 3), pineTrunk = trunkGeometry(11, .16, 0, 4);
  const heads = Array.from({ length: 9 }, () => []), trunks = [[], [], [], []];
  const plant = (x, y, z, w, v, k) => { const turn = R() * 6.283, tone = new THREE.Color(), t = R();
    if (v < 6) tone.setRGB(mix(.62, 1.05, t), mix(.8, 1, R()), mix(.42, .6, R())); else tone.setRGB(mix(.72, .98, t), mix(.88, 1.05, R()), mix(.75, .95, R())); if (v < 3 && R() < .12) tone.setRGB(1.35, .86, .34);
    heads[v].push([at(x, y, z, 0, turn, 0, k, k * (.95 + R() * .1), k), tone]); trunks[v < 3 ? 0 : v === 3 ? 1 : v < 6 ? 2 : 3].push([at(x, y, z, 0, Math.floor(R() * 4) * Math.PI / 2, 0, w, k, w), new THREE.Color().setScalar(mix(.8, 1.1, R()))]); };
  for (const [x, z, w, , , , v] of kinds) plant(x, 0, z, w, v, v === 3 ? 1.08 : v < 3 ? .86 + w * .25 : v < 6 ? .95 + R() * .15 : .72 + w * .5);
  for (let i = 0, placed = 0; i < 2000 && placed < (lite ? 120 : 300); i++) { const [x, z] = squareAt(R(), 85 + R() * R() * 130 + 1); if (noise(x * .03, z * .03, 4) < .3) continue; const v = R() < .72 ? 6 + Math.floor(R() * 3) : Math.floor(R() * 3), k = 1 + R() * .7; plant(x, hillHeight(x, z) - .5, z, .8 * k, v, k); placed++; }
  // One group per quarter of the map: what is behind the player is skipped as a whole.
  const quarters = list => { const q = [[], [], [], []]; for (const item of list) q[(item[0].elements[12] > 0 ? 1 : 0) + (item[0].elements[14] > 0 ? 2 : 0)].push(item); return q; };
  heads.forEach((list, v) => quarters(list).forEach(part => instanced(scene, v < 6 ? crowns[v] : pines[v - 6], v < 6 ? leaf : needle, part))); [[oakTrunk, bark], [giantTrunk, bark], [birchTrunk, birch], [pineTrunk, bark]].forEach(([g, m], i) => instanced(scene, g, m, trunks[i]));
  const bush = [0, 1, 2].map(i => crown([[0, .5, 0, .5], [.42, .38, .2, .4], [-.4, .4, .1, .42], [.05, .36, -.42, .38]], 9, .7, 95 + i, .22)), rows = [[], [], []];
  for (const [x, z, s, v] of BUSHES) rows[v].push([at(x, -.05, z, 0, R() * 6.283, 0, s), new THREE.Color().setRGB(mix(.55, .85, R()), mix(.75, .95, R()), .5)]); rows.forEach((list, i) => instanced(scene, bush[i], leaf, list));
}
function addObstacles(scene, rock) {
  const R = rng(51), rocks = [new Bag(), new Bag(), new Bag(), new Bag()], bark = new Bag(), cut = new Bag(), wood = new Bag(), stone = new Bag(), cloth = new Bag(), dark = new Bag(), glow = new Bag();
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), foot = (x, y) => { const v = mix(.62, 1, smooth(0, .8, y)); return [v, v, v]; };
  for (const [x, z, w, d, h, kind, v] of PUBLIC_MAP_LAYOUT.blocks) {
    const alongX = w >= d, L = Math.max(w, d), T = Math.min(w, d), turn = alongX ? 0 : Math.PI / 2;
    if (kind === 'rock') rocks[(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)].add(rockGeometry(w, d, h, v * 7.3 + x), at(x, 0, z), rockColor(mix(.86, 1.06, hash(x * 9 | 0, z * 9 | 0, 1))), worldUV(2.8));
    else if (kind === 'log') { const r = T * .53, g = new THREE.CylinderGeometry(r * .96, r * 1.03, L, 10, 1, true); bark.add(g, at(x, h * .5, z, Math.PI / 2, alongX ? Math.PI / 2 : 0), (px, py, pz, nx, ny) => { const m = smooth(.35, .9, ny) * .7 * smooth(.4, .65, noise(px, pz, 3)); return [mix(.85, .55, m), mix(.82, .85, m), mix(.8, .35, m)]; });
      for (const s of [-1, 1]) cut.add(new THREE.CircleGeometry(r * .98, 10), alongX ? at(x + s * L / 2, h * .5, z, 0, s * Math.PI / 2) : at(x, h * .5, z + s * L / 2, 0, s > 0 ? 0 : Math.PI)); }
    else if (kind === 'stump') { bark.add(new THREE.CylinderGeometry(w * .5, w * .6, h, 10, 1, true), at(x, h / 2, z), foot); cut.add(new THREE.CircleGeometry(w * .5, 10), at(x, h, z, -Math.PI / 2)); }
    else if (kind === 'logwall') { const n = Math.round(h / .29), r = h / n / 2; for (let k = 0; k < n; k++) bark.add(new THREE.CylinderGeometry(r * 1.12, r * 1.12, L + (k % 2 ? .1 : 0), 7, 1, false), at(x, r + k * r * 2, z, Math.PI / 2, alongX ? Math.PI / 2 : 0), (px, py) => { const q = mix(.95, 1.5, smooth(0, 1, py)); return [q * 1.12, q, q * .85]; }); }
    else if (kind === 'ruin') { const n = Math.max(2, Math.round(L / 1.1)), step = L / n; for (let k = 0; k < n; k++) { const q = -L / 2 + (k + .5) * step, top = h - (hash(k, x | 0, z | 0) < .45 ? .06 : 0); stone.add(box(alongX ? step : T, top, alongX ? T : step), at(x + (alongX ? q : 0), top / 2, z + (alongX ? 0 : q)), foot, worldUV(2.6)); } }
    else if (kind === 'column') { stone.add(new THREE.CylinderGeometry(w * .46, w * .5, h, 12), at(x, h / 2, z), foot, (a, b, c) => [Math.atan2(c - z, a - x) / 2.1, b / 2.6]); stone.add(box(w * 1.12, .24, d * 1.12), at(x, .12, z), [.8, .8, .8], worldUV(2.6)); if (h > 4) stone.add(box(w * 1.2, .34, d * 1.2), at(x, h - .17, z), [1, 1, 1], worldUV(2.6)); }
    else if (kind === 'fallen') { for (const [q, l] of [[-.27, .44], [.24, .48]]) stone.add(new THREE.CylinderGeometry(T * .5, T * .52, L * l, 12), at(x + (alongX ? q * L : 0), T * .48, z + (alongX ? 0 : q * L), Math.PI / 2, alongX ? Math.PI / 2 : 0), foot, worldUV(2.6)); }
    else if (kind === 'slab') stone.add(box(w, h, d), at(x, h / 2, z), [.95, .95, .95], worldUV(3.2));
    else if (kind === 'obelisk') { stone.add(box(w, .9, d), at(x, .75, z), foot, worldUV(2.6)); const g = new THREE.CylinderGeometry(w * .53, w * .64, h - 1.2, 4, 1); g.rotateY(Math.PI / 4); const f = g.toNonIndexed(); f.computeVertexNormals(); stone.add(f, at(x, 1.2 + (h - 1.2) / 2, z), [1.05, 1.03, .98], worldUV(2.6)); const c = new THREE.ConeGeometry(w * .53, .9, 4); c.rotateY(Math.PI / 4); stone.add(c, at(x, h + .45, z), [1.1, 1.06, .95], worldUV(2.6));
      for (const [s, a] of [[1, 0], [1, 1], [1, 2], [1, 3]]) glow.add(new THREE.PlaneGeometry(.14, 1.7), at(x + Math.sin(a * Math.PI / 2) * w * .435 * s, 2.9, z + Math.cos(a * Math.PI / 2) * w * .435 * s, 0, a * Math.PI / 2), [.08, .95, .75]); }
    else if (kind === 'crate' || kind === 'table') { if (kind === 'crate') { wood.add(box(w, h, d), at(x, h / 2, z), foot, worldUV(1)); for (const s of [-1, 1]) for (const y of [.06, h - .06]) { dark.add(box(w + .03, .12, .08), at(x, y, z + s * d / 2), [.33, .23, .14]); dark.add(box(.08, .12, d + .03), at(x + s * w / 2, y, z), [.33, .23, .14]); } } else { wood.add(box(w, .09, d), at(x, h - .045, z), [1.1, 1, .9], worldUV(1)); wood.add(box(w * .86, h - .1, d * .86), at(x, h / 2 - .05, z), [.6, .55, .5], worldUV(1)); } }
    else if (kind === 'bridge') { for (let q = -d / 2 + .16; q < d / 2; q += .33) wood.add(box(w, .09, .29), at(x, h - .045, z + q, 0, 0, 0), [1.1 + R() * .3, 1 + R() * .2, .95], worldUV(1.3)); for (const s of [-1, 1]) bark.add(new THREE.CylinderGeometry(.14, .14, d, 7), at(x + s * (w / 2 - .2), h - .2, z, Math.PI / 2), [1, .9, .8]); }
    else if (kind === 'fire') { for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283; rocks[3].add(rockGeometry(.3, .26, .26, k), at(x + Math.cos(a) * .52, 0, z + Math.sin(a) * .52, 0, a), rockColor(.8), worldUV(2)); } for (let k = 0; k < 4; k++) bark.add(new THREE.CylinderGeometry(.05, .06, .8, 5), at(x, .17, z, Math.PI / 2 - .25, k * 1.6), [.35, .3, .28]); glow.add(new THREE.CircleGeometry(.3, 10), at(x, .09, z, -Math.PI / 2), [2.4, .7, .12]); }
  }
  for (const [x, z] of TENTS) { const w = 1.42, h = 1.78, a = Math.atan2(h, w), s = Math.hypot(w, h); for (const k of [-1, 1]) cloth.add(new THREE.BoxGeometry(s, .04, 3.3), at(x + k * w / 2, h / 2, z, 0, 0, -k * a), [1, 1, .95]); const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, 0, h, 0], 3)); f.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); f.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 1, 1], 2)); cloth.add(f.clone(), at(x, 0, z + 1.6), [.7, .7, .66]); cloth.add(f, at(x, 0, z - 1.6, 0, Math.PI), [.8, .8, .76]); dark.add(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-.42, 0, 0), new THREE.Vector3(.42, 0, 0), new THREE.Vector3(0, 1.35, 0)]).setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2)), at(x, .02, z - 1.63, 0, Math.PI), [.05, .05, .04]); }
  for (const [cx, cz] of CABINS) { // roof above the walls: too high to reach, so it needs no collision
    const half = 3.55, rise = 1.7, a = Math.atan2(rise, half), s = Math.hypot(half, rise) + .35; for (const k of [-1, 1]) wood.add(box(8.3, .12, s), at(cx, 2.72 + rise / 2 - .06, cz + k * (half / 2 + .08), k * a), [.78, .66, .58], (x, y, z) => [y * 1.1, x / 2]);
    const gable = new THREE.BufferGeometry(); gable.setAttribute('position', new THREE.Float32BufferAttribute([-3.1, 2.6, 0, 3.1, 2.6, 0, 0, 4.1, 0], 3)); gable.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); gable.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2));
    for (const k of [-1, 1]) wood.add(gable.clone(), at(cx + k * 3.42, 0, cz, 0, k * Math.PI / 2), [.9, .78, .68], (x, y, z) => [z / 1.4, y / 1.4]); wood.add(box(6.6, .04, 5.6), at(cx, .025, cz), [.85, .75, .68], worldUV(1.5));
  }
  const put = (bag, mat) => { if (!bag.p.length) return; const m = new THREE.Mesh(bag.geometry(), mat); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  rocks.forEach(b => put(b, rock)); put(bark, solid(TEX.bark())); put(cut, solid(TEX.rings())); put(wood, solid(TEX.planks(), { side: THREE.DoubleSide })); put(stone, solid(TEX.bricks())); put(cloth, solid(TEX.canvas(), { side: THREE.DoubleSide }));
  put(dark, solid(null, { side: THREE.DoubleSide })); const g = put(glow, new THREE.MeshBasicMaterial({ vertexColors: true })); g.castShadow = false;
}

export const PUBLIC_MAP = {
  ...PUBLIC_MAP_LAYOUT,
  build() {
    const scene = new THREE.Scene(), clock = { value: 0 }, low = window.NH_LITE | 0, lite = low > 0 || phone(), still = low > 0 || calm();
    scene.background = new THREE.Color(HAZE); scene.fog = new THREE.Fog(HAZE, 45, 330); addSky(scene);
    scene.add(new THREE.HemisphereLight(0xd8ebff, 0x7b7a4c, 1.55));
    const sun = new THREE.DirectionalLight(0xffe2b0, 3.1), c = sun.shadow.camera; sun.position.set(...SUN).multiplyScalar(1.6); sun.castShadow = true; // shadows are baked once per match by the game
    sun.shadow.mapSize.setScalar(low ? 512 : lite ? 2048 : 4096); c.left = c.bottom = -100; c.right = c.top = 100; c.near = 10; c.far = 290; sun.shadow.bias = -.0006; sun.shadow.normalBias = .09; scene.add(sun, sun.target);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(PUBLIC_MAP_SIZE + 2, PUBLIC_MAP_SIZE + 2), groundMaterial()); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const rock = solid(TEX.rock()); addSurroundings(scene, rock); addObstacles(scene, rock); addTrees(scene, clock); addWater(scene, clock);
    const cull = low > 1 ? () => {} : addGrass(scene, clock, lite);
    scene.onBeforeRender = (_r, _s, camera) => { if (!still) clock.value = performance.now() / 1000 % 3600; cull(camera.position); };
    return { scene, sun };
  },
};

// Peças reaproveitadas pelo mapa do Campo de Honra (honor-map.js).
export { Bag, at, crown, pineCrown, trunkGeometry, rockGeometry, noise, worldUV };
