// Peças comuns dos mapas de 330 m feitos depois do Vale Verde (morro-layout.js e industrial-layout.js).
// A página e o servidor importam os mesmos arquivos: toda caixa daqui segura jogador e tiro dos dois lados.
// Regras: sorteio com semente fixa e só + - * / e raiz quadrada, para os dois lados montarem a mesma lista.
import { makeBox } from './honor-world.js?v=1';
import { OBELISK } from './honor-config.js?v=1';
export const SIZE = 330, EDGE = SIZE / 2 - .5, GRID = 2, SPAN = SIZE + 4; // GRID e SPAN: malha do relevo, igual em todos os mapas

export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export const mix = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
export function noise2(x, y, z = 0) { const i = Math.floor(x), j = Math.floor(y), f = v => v * v * (3 - 2 * v), u = f(x - i), v = f(y - j); return mix(mix(hash(i, j, z), hash(i + 1, j, z), u), mix(hash(i, j + 1, z), hash(i + 1, j + 1, z), u), v); }
export const r2 = v => Math.round(v * 100) / 100, len = (x, z) => Math.sqrt(x * x + z * z), unit = ([a, b]) => { const L = len(a, b); return [a / L, b / L]; };
export const SHAFT = y => 2.2 - (y - 2.8) / 7.2 * .95; // fuste do obelisco, igual ao do Vale Verde
export function lineDistance(line, x, z) { let best = Infinity; for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], [bx, bz] = line[i], dx = bx - ax, dz = bz - az, k = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), ex = x - ax - dx * k, ez = z - az - dz * k; best = Math.min(best, ex * ex + ez * ez); } return Math.sqrt(best); }
// Distância até a rede de caminhos, com as linhas separadas em quadrados para não medir todas a cada ponto.
export function network(lines) { // [linha, meia largura]
  const C = 20, cells = new Map(), parts = []; for (const [line, half] of lines) for (let i = 1; i < line.length; i++) parts.push([[line[i - 1], line[i]], half]);
  const near = (x, z) => { const i = Math.floor(x / C), j = Math.floor(z / C), k = i * 1000 + j; if (!cells.has(k)) cells.set(k, parts.filter(([l]) => lineDistance(l, (i + .5) * C, (j + .5) * C) < C * .7072 + 16)); return cells.get(k); };
  return (x, z) => { let d = 12; for (const [l, half] of near(x, z)) d = Math.min(d, lineDistance(l, x, z) - half); return d; }; // no máximo 12: longe é longe
}

export function createBuilder(seed) {
  const R = rng(seed), between = (a, b) => a + R() * (b - a), BOXES = [], cells = new Map(), C = 12;
  const each = (p, q, fn) => { for (let a = Math.floor((p.x - q) / C); a <= Math.floor((p.x + q) / C); a++) for (let b = Math.floor((p.z - q) / C); b <= Math.floor((p.z + q) / C); b++) fn(a * 1000 + b); };
  // Lotes já ocupados: retângulos girados. gap: folga mínima entre dois.
  function apart(a, b, gap) { for (const [c, s, w, d] of [[a.c, a.s, a.hw, a.hd], [b.c, b.s, b.hw, b.hd]]) { const o = w === a.hw && c === a.c && s === a.s && d === a.hd ? b : a, dx = b.x - a.x, dz = b.z - a.z; for (const [ux, uz, own] of [[c, s, w], [-s, c, d]]) if (Math.abs(dx * ux + dz * uz) - own - Math.abs(o.c * ux + o.s * uz) * o.hw - Math.abs(-o.s * ux + o.c * uz) * o.hd >= gap - 1e-9) return true; } return false; }
  const lot = (x, z, w, d, c = 1, s = 0) => ({ x, z, c, s, hw: w / 2, hd: d / 2, r: len(w, d) / 2 });
  function vacant(p, gap = 0) { let ok = true; each(p, p.r + gap, k => { if (ok) for (const o of cells.get(k) || []) if (len(o.x - p.x, o.z - p.z) < o.r + p.r + gap && !apart(o, p, gap)) { ok = false; break; } }); return ok; }
  function occupy(p) { each(p, p.r, k => { if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); }); return p; }
  const inside = (p, clear = OBELISK.clear + 1) => { const q = Math.abs(p.c) * p.hw + Math.abs(p.s) * p.hd, v = Math.abs(p.s) * p.hw + Math.abs(p.c) * p.hd; if (Math.abs(p.x) + q > EDGE - .6 || Math.abs(p.z) + v > EDGE - .6) return false; const u = Math.max(0, Math.abs(p.x * p.c + p.z * p.s) - p.hw), w = Math.max(0, Math.abs(p.z * p.c - p.x * p.s) - p.hd); return len(u, w) > clear; };
  const free = (p, gap) => inside(p) && vacant(p, gap);
  function box(x, z, w, d, y0, y1, c, s, kind, v = 0) { const b = makeBox(r2(x), r2(z), r2(w), r2(d), r2(y0), r2(y1), c, s, kind, v); BOXES.push(b); return b; }
  // Conjunto de caixas com a mesma origem, direção e base. y0 = 0 desce 60 cm para dentro do chão.
  const group = (x, z, c, s, y) => (lx, lz, w, d, y0, h, kind, v) => box(x + lx * c - lz * s, z + lx * s + lz * c, w, d, y + (y0 || -.6), y + y0 + h, c, s, kind, v);
  // Parede ao longo de X (axis 0) ou Z (axis 1) com aberturas [centro, largura, do chão, até].
  function wall(put, axis, at, from, to, h, holes, kind, v = 0, T = .3) {
    const cuts = holes.map(([m, w, a, b]) => [m - w / 2, m + w / 2, a, b]).sort((p, q) => p[0] - q[0]), piece = (a, b, y0, y1) => { if (b - a > .02 && y1 - y0 > .02) axis ? put(at, (a + b) / 2, T, b - a, y0, y1 - y0, kind, v) : put((a + b) / 2, at, b - a, T, y0, y1 - y0, kind, v); };
    let q = from; for (const [a, b, y0, y1] of cuts) { piece(q, a, 0, h); if (y0 > 0) piece(a, b, 0, y0); piece(a, b, y1, h); q = b; } piece(q, to, 0, h);
  }
  // Escada de degraus de até 30 cm, que o jogador sobe andando. Sobe no sentido +x local (dir 1) ou -x (dir -1).
  function stairs(put, lx, lz, width, height, run, dir = 1, kind = 'step', v = 0) { const n = Math.ceil(height / .3); for (let i = 0; i < n; i++) put(lx + dir * (i + .5) * run, lz, run, width, 0, height * (i + 1) / n, kind, v); return n * run; }
  // Obelisco de Honra: as mesmas caixas do Vale Verde.
  function obelisk(y) { const put = group(0, 0, 1, 0, y);
    for (const [w, d] of [[5, 3.6], [3.6, 5], [4.4, 4.4]]) put(0, 0, w, d, 0, 1.7, 'obelisk', 1); for (const [w, d] of [[3.7, 2.7], [2.7, 3.7], [3.3, 3.3]]) put(0, 0, w, d, 1.7, 1.1, 'obelisk', 2);
    for (let i = 0; i < 8; i++) { const w = SHAFT(2.8 + (i + .5) * .9); put(0, 0, w, w, 2.8 + i * .9, .9, 'obelisk', 3); } put(0, 0, 1.5, 1.5, 10, .5, 'obelisk', 4); put(0, 0, .8, .8, 10.5, 1.5, 'obelisk', 5); }
  return { R, between, BOXES, lot, vacant, occupy, inside, free, box, group, wall, stairs, obelisk };
}
// Relevo com pedaços planos para as construções (pads: { x, z, c, s, w, d, h }), que se juntam ao resto em blend metros.
export function withPads(raw, pads, center, blend = 4) {
  const C = 24, cells = new Map(); for (const p of pads) { const q = len(p.w, p.d) + blend + 2; for (let a = Math.floor((p.x - q) / C); a <= Math.floor((p.x + q) / C); a++) for (let b = Math.floor((p.z - q) / C); b <= Math.floor((p.z + q) / C); b++) { const k = a * 1000 + b; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); } }
  return (x, z) => { let h = raw(x, z), sum = 0, top = 0, strong = 0; for (const p of cells.get(Math.floor(x / C) * 1000 + Math.floor(z / C)) || []) { const dx = x - p.x, dz = z - p.z, u = Math.max(0, Math.abs(dx * p.c + dz * p.s) - p.w - 1.5), v = Math.max(0, Math.abs(dz * p.c - dx * p.s) - p.d - 1.5), k = 1 - smooth(0, blend, len(u, v)); if (k > 0) { const w = k * k * k; sum += w; top += w * p.h; strong = Math.max(strong, k); } }
    if (sum > 0) h = mix(h, top / sum, strong); return mix(center, h, smooth(17, 32, len(x, z))); };
}
