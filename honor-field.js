// Campo de Honra: tamanho da barreira a cada instante e o empurrão para dentro.
// O servidor decide; a página usa as mesmas contas só para mostrar sem atraso. A barreira nunca tira vida.
import { FIELD } from './honor-config.js?v=1';
const LAST = FIELD.curve[FIELD.curve.length - 1], D0 = FIELD.curve[0][1], D1 = LAST[1];
const POINTS = FIELD.curve.map(([m, d]) => [m / LAST[0], (d - D1) / (D0 - D1)]); // [fração do tempo, fração do diâmetro]
export const tierFor = players => FIELD.tiers.find(t => players <= t.players) || FIELD.tiers[FIELD.tiers.length - 1];

// round: { at: início, ms: duração, d0: diâmetro inicial, d1: diâmetro final }
export const newRound = (at, players, ms) => { const t = tierFor(players); return { at, ms: ms || t.ms, d0: t.diameter, d1: FIELD.finalDiameter }; };
export const progress = (round, now) => Math.max(0, Math.min(1, (now - round.at) / round.ms));
const scale = (round, k) => round.d1 + (round.d0 - round.d1) * k;
function share(f) { let i = 1; while (i < POINTS.length - 1 && POINTS[i][0] <= f) i++; const [a, u] = POINTS[i - 1], [b, v] = POINTS[i]; return u + (v - u) * Math.max(0, Math.min(1, (f - a) / (b - a))); }
export const diameterAt = (round, now) => scale(round, share(progress(round, now)));
export const radiusAt = (round, now) => diameterAt(round, now) / 2;
// m/s em que a barreira anda agora
export const closingSpeed = (round, now) => Math.max(0, radiusAt(round, now) - radiusAt(round, now + 100)) * 10;
// Próximo limite da curva e quanto falta (ms) para chegar nele.
export function nextLimit(round, now) { const f = progress(round, now), p = POINTS.find(q => q[0] > f && q[1] < share(f) - 1e-9); return p ? { d: scale(round, p[1]), in: (p[0] - f) * round.ms } : { d: round.d1, in: 0 }; }
// Final maior quando sobra muita gente (opção desligada em honor-config.js). Nunca faz a arena crescer.
export function crowdedFinal(round, now, alive, cfg = FIELD.crowdedFinal) {
  if (!cfg.enabled || round.decided || progress(round, now) < cfg.decideAt) return false;
  round.decided = true; const want = Math.min(cfg.maxDiameter, FIELD.finalDiameter + Math.max(0, alive - cfg.survivors) * cfg.metersPerExtra), k = share(progress(round, now)), d = scale(round, k);
  if (want <= round.d1 || want > d) return false;
  round.d1 = want; round.d0 = want + (d - want) / k; return true; // a barreira continua de onde estava e para mais longe
}

// Anda em passos curtos, para nunca atravessar uma cerca fina.
function shift(world, p, y, h, dx, dz) { const n = Math.ceil(Math.sqrt(dx * dx + dz * dz) / .12); for (let i = 0; i < n; i++) { p.x += dx / n; p.z += dz / n; world.collide(p, y, h); } }
// Empurra para dentro sem salto. Devolve quanto ainda falta (metros): maior que zero quando um obstáculo segura o jogador.
export function pressIn(world, p, y, h, radius, dt) {
  const limit = radius - FIELD.margin; let r = Math.sqrt(p.x * p.x + p.z * p.z); if (r <= limit) return 0;
  const k = Math.max(limit, r - FIELD.pushSpeed * dt) / r; shift(world, p, y, h, p.x * (k - 1), p.z * (k - 1));
  r = Math.sqrt(p.x * p.x + p.z * p.z); return Math.max(0, r - limit);
}

// ================= Caminho para dentro (só no servidor) =================
// Para cada ponto do mapa guarda o vizinho que leva ao centro saindo o mínimo possível para fora.
// Serve para contornar casas e muros em vez de esmagar o jogador contra eles.
export const CELL = .5;
export function createGuide(world) {
  const N = Math.round(world.edge * 2 / CELL) + 1, half = world.edge, open = new Uint8Array(N * N), out = new Float32Array(N * N).fill(Infinity), len = new Float32Array(N * N), next = new Int32Array(N * N).fill(-1);
  const X = c => (c % N) * CELL - half, Z = c => Math.floor(c / N) * CELL - half, cell = (x, z) => Math.max(0, Math.min(N - 1, Math.round((z + half) / CELL))) * N + Math.max(0, Math.min(N - 1, Math.round((x + half) / CELL)));
  const fits = (x, z) => { if (Math.abs(x) > half - .4 || Math.abs(z) > half - .4) return false; const g = world.terrain.at(x, z);
    for (const b of world.around(x, z)) { if (b.y1 <= g + .35 || b.y0 >= g + 1.65) continue; const dx = x - b.x, dz = z - b.z, u = Math.max(0, Math.abs(dx * b.c + dz * b.s) - b.hw), v = Math.max(0, Math.abs(dz * b.c - dx * b.s) - b.hd); if (u * u + v * v < .1369) return false; } return true; };
  const raw = new Uint8Array(N * N); for (let c = 0; c < raw.length; c++) raw[c] = fits(X(c), Z(c)) ? 1 : 0;
  // Dijkstra: menor "raio máximo do caminho"; o comprimento só desempata.
  const heap = [], key = new Float64Array(N * N).fill(Infinity), up = i => { while (i) { const q = i - 1 >> 1; if (key[heap[q]] <= key[heap[i]]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
  const pop = () => { const r = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; let i = 0; for (;;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && key[heap[k + 1]] < key[heap[k]]) k++; if (key[heap[i]] <= key[heap[k]]) break; [heap[k], heap[i]] = [heap[i], heap[k]]; i = k; } } return r; };
  const rad = c => Math.hypot(X(c), Z(c)), STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], done = new Uint8Array(N * N);
  for (let c = 0; c < raw.length; c++) if (raw[c]) { const r = rad(c); if (r > 6 && r < 7) { out[c] = r; key[c] = r; heap.push(c); up(heap.length - 1); } } // em volta do obelisco
  while (heap.length) { const c = pop(); if (done[c]) continue; done[c] = open[c] = 1; const i = c % N, j = Math.floor(c / N);
    for (const [a, b] of STEPS) { const u = i + a, v = j + b, n = v * N + u; if (u < 0 || v < 0 || u >= N || v >= N || !raw[n] || done[n] || a && b && (!raw[j * N + u] || !raw[v * N + i])) continue;
      const o = Math.max(out[c], rad(n)), l = len[c] + (a && b ? 1.4142 : 1) * CELL, k = o + l * 1e-4; if (k < key[n]) { key[n] = k; out[n] = o; len[n] = l; next[n] = c; heap.push(n); up(heap.length - 1); } } }
  function nearest(x, z, max = 8) { const c = cell(x, z); if (open[c]) return c; let best = -1, d = Infinity; const i = c % N, j = Math.floor(c / N);
    for (let b = -max; b <= max; b++) for (let a = -max; a <= max; a++) { const u = i + a, v = j + b, k = a * a + b * b; if (u >= 0 && v >= 0 && u < N && v < N && k < d && open[v * N + u]) { d = k; best = v * N + u; } } return best; }
  // Direção para dentro contornando obstáculos, e quanto é preciso sair para fora antes (detour).
  function route(x, z) { const s = nearest(x, z); if (s < 0) return null; let c = s; const detour = out[s] - Math.sqrt(x * x + z * z);
    for (let k = 0; k < 3 && next[c] >= 0; k++) c = next[c]; const dx = X(c) - x, dz = Z(c) - z, L = Math.sqrt(dx * dx + dz * dz); return L < 1e-3 ? null : { x: dx / L, z: dz / L, detour }; }
  return { N, CELL, open, out, next, cell, X, Z, nearest, route, isOpen: (x, z) => !!open[cell(x, z)] };
}
// Um passo do empurrão no servidor, depois do movimento normal. before: posição antes do movimento.
export function holdInside(world, guide, p, before, h, round, now, dt) {
  const radius = radiusAt(round, now), y = p.y || 0, r = Math.sqrt(p.x * p.x + p.z * p.z); let excess = 0, guided = false;
  if (r > radius - 14) { // longe da barreira não há o que fazer
    const speed = closingSpeed(round, now), way = guide.route(p.x, p.z), x = p.x, z = p.z;
    excess = pressIn(world, p, y, h, radius, dt);
    // Contorna quando o empurrão direto não resolve, ou um pouco antes, se a saída for por fora.
    if (way && (excess > .02 || way.detour > .3 && r + way.detour > radius - FIELD.margin - 1 - speed * (2 + way.detour * .7))) {
      guided = true; p.x = x; p.z = z; const back = (x - before.x) * way.x + (z - before.z) * way.z; if (back < 0) { p.x -= back * way.x; p.z -= back * way.z; }
      const v = Math.min(FIELD.pushSpeed, Math.max(FIELD.slideSpeed, speed * 1.6 + Math.max(0, r - radius) * 1.5)) * dt; shift(world, p, y, h, way.x * v, way.z * v);
      excess = Math.max(0, Math.sqrt(p.x * p.x + p.z * p.z) - radius + FIELD.margin);
    }
  }
  if (excess > .6) p.trapped = (p.trapped || 0) + dt * 1000; else p.trapped = 0;
  return { excess, guided, stuck: p.trapped > FIELD.stuckMs };
}
