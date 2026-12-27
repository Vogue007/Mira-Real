// Mundo físico do Campo de Honra: terreno com relevo e caixas que podem estar giradas.
// A página e o servidor usam este mesmo arquivo, então andar, atirar e se proteger dá o mesmo resultado nos dois.
// Só + - * / e raiz quadrada nas contas do mapa: seno e potência podem variar no último dígito entre aparelhos.
export const RADIUS = .34, STEP = .35;
const GRAVITY = 9.8, NADE_R = .07;

// height: função do relevo. O relevo vira uma grade de triângulos, a mesma que é desenhada na tela.
export function createTerrain(size, step, height) {
  const n = Math.round(size / step) + 1, half = size / 2, H = new Float32Array(n * n); let top = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = Math.max(0, Math.round(height(i * step - half, j * step - half) * 1000) / 1000); H[j * n + i] = h; if (h > top) top = h; }
  function at(x, z) {
    const u = Math.max(0, Math.min(n - 1.0001, (x + half) / step)), v = Math.max(0, Math.min(n - 1.0001, (z + half) / step)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * n + i;
    return a + b <= 1 ? H[k] + (H[k + 1] - H[k]) * a + (H[k + n] - H[k]) * b : H[k + n + 1] + (H[k + n] - H[k + n + 1]) * (1 - a) + (H[k + 1] - H[k + n + 1]) * (1 - b);
  }
  return { size, step, n, H, top, at };
}
// Caixa: centro, meia largura e meia profundidade, altura de y0 a y1 e direção (c, s) do lado da largura.
export function makeBox(x, z, w, d, y0, y1, c = 1, s = 0, kind = '', v = 0) {
  const hw = w / 2, hd = d / 2, ex = Math.abs(hw * c) + Math.abs(hd * s), ez = Math.abs(hw * s) + Math.abs(hd * c);
  return { x, z, hw, hd, y0, y1, c, s, kind, v, min: [x - ex, y0, z - ez], max: [x + ex, y1, z + ez] };
}
export function createWorld(terrain, boxes, edge) {
  const CELL = 8, M = Math.ceil(terrain.size / CELL) + 2, off = M / 2, near = Array.from({ length: M * M }, () => []), exact = Array.from({ length: M * M }, () => []), none = [];
  const slot = v => Math.floor(v / CELL + off);
  boxes.forEach((b, i) => { b.i = i; b.q = 0;
    for (const [grid, pad] of [[near, 1.2], [exact, 1e-6]]) for (let a = slot(b.min[0] - pad); a <= slot(b.max[0] + pad); a++) for (let e = slot(b.min[2] - pad); e <= slot(b.max[2] + pad); e++) if (a >= 0 && e >= 0 && a < M && e < M) grid[e * M + a].push(b); });
  const around = (x, z) => near[slot(z) * M + slot(x)] || none, limit = edge - RADIUS;

  function collide(p, y = 0, h = 1.7, r = RADIUS) { // empurra o círculo do jogador para fora das caixas
    const list = around(p.x, p.z);
    for (let it = 0; it < 3; it++) for (const b of list) {
      if (b.y1 <= y + STEP || b.y0 >= y + h) continue;
      const dx = p.x - b.x, dz = p.z - b.z, lx = dx * b.c + dz * b.s, lz = dz * b.c - dx * b.s, cx = Math.max(-b.hw, Math.min(lx, b.hw)), cz = Math.max(-b.hd, Math.min(lz, b.hd));
      let ux = lx - cx, uz = lz - cz; const L = Math.sqrt(ux * ux + uz * uz); if (L >= r) continue; let nx, nz;
      if (L < 1e-6) { const o = [lx + b.hw, b.hw - lx, lz + b.hd, b.hd - lz], i = o.indexOf(Math.min(...o)); nx = i === 0 ? -b.hw - r : i === 1 ? b.hw + r : lx; nz = i === 2 ? -b.hd - r : i === 3 ? b.hd + r : lz; }
      else { nx = cx + ux / L * r; nz = cz + uz / L * r; }
      p.x = b.x + nx * b.c - nz * b.s; p.z = b.z + nx * b.s + nz * b.c;
    }
    p.x = Math.max(-limit, Math.min(limit, p.x)); p.z = Math.max(-limit, Math.min(limit, p.z)); return p;
  }
  function ground(x, z, y, r = RADIUS * .7) { // chão sob o jogador: terreno ou topo de algo baixo
    let g = terrain.at(x, z);
    for (const b of around(x, z)) { if (b.y1 <= g || b.y1 > y + STEP) continue; const dx = x - b.x, dz = z - b.z; if (Math.abs(dx * b.c + dz * b.s) < b.hw + r && Math.abs(dz * b.c - dx * b.s) < b.hd + r) g = b.y1; }
    return g;
  }
  function headroom(p, h) { // cabe em pé aqui?
    const y = p.y || 0; for (const b of around(p.x, p.z)) if (b.y0 > y + .1 && b.y0 < y + h) { const dx = p.x - b.x, dz = p.z - b.z; if (Math.abs(dx * b.c + dz * b.s) < b.hw + .2 && Math.abs(dz * b.c - dx * b.s) < b.hd + .2) return false; }
    return true;
  }
  let hitAxis = 0, hitSide = 1;
  function boxRay(o, d, b, max) {
    const ox = o[0] - b.x, oz = o[2] - b.z, O = [ox * b.c + oz * b.s, o[1], oz * b.c - ox * b.s], D = [d[0] * b.c + d[2] * b.s, d[1], d[2] * b.c - d[0] * b.s], lo = [-b.hw, b.y0, -b.hd], hi = [b.hw, b.y1, b.hd]; let t0 = 0, t1 = max, axis = 1, side = 1;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(D[i]) < 1e-9) { if (O[i] < lo[i] || O[i] > hi[i]) return Infinity; continue; }
      let a = (lo[i] - O[i]) / D[i], e = (hi[i] - O[i]) / D[i], q = -1; if (a > e) { const k = a; a = e; e = k; q = 1; }
      if (a > t0) { t0 = a; axis = i; side = q; } if (e < t1) t1 = e; if (t0 > t1) return Infinity;
    }
    hitAxis = axis; hitSide = side; return t0;
  }
  function groundRay(o, d, max) {
    const flat = Math.sqrt(d[0] * d[0] + d[2] * d[2]); let from = 0;
    if (o[1] > terrain.top) { if (d[1] >= 0) return Infinity; from = (terrain.top - o[1]) / d[1]; if (from > max) return Infinity; }
    if (o[1] < terrain.at(o[0], o[2])) return 0;
    const stepT = Math.min(3, .75 / Math.max(flat, .05)); let a = from;
    while (a < max) {
      const t = Math.min(max, a + stepT), y = o[1] + d[1] * t; if (y > terrain.top && d[1] >= 0) return Infinity;
      if (y < terrain.at(o[0] + d[0] * t, o[2] + d[2] * t)) { let lo = a, hi = t; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (o[1] + d[1] * m < terrain.at(o[0] + d[0] * m, o[2] + d[2] * m)) hi = m; else lo = m; } return hi; }
      a = t;
    }
    return Infinity;
  }
  let query = 0;
  // Primeira coisa que o raio encontra: { t, box, normal }. box é null quando é o chão ou nada.
  function ray(o, d, max = 300) {
    let t = Math.min(max, groundRay(o, d, max)), box = null, normal = null; if (t < max) normal = slope(o[0] + d[0] * t, o[2] + d[2] * t); query++;
    let i = slot(o[0]), j = slot(o[2]); const sx = d[0] > 0 ? 1 : -1, sz = d[2] > 0 ? 1 : -1, dx = Math.abs(d[0]) < 1e-9 ? Infinity : CELL / Math.abs(d[0]), dz = Math.abs(d[2]) < 1e-9 ? Infinity : CELL / Math.abs(d[2]);
    let nx = dx === Infinity ? Infinity : ((i - off + (sx > 0 ? 1 : 0)) * CELL - o[0]) / d[0], nz = dz === Infinity ? Infinity : ((j - off + (sz > 0 ? 1 : 0)) * CELL - o[2]) / d[2], enter = 0;
    for (let guard = 0; guard < 4 * M && enter <= t; guard++) {
      if (i >= 0 && j >= 0 && i < M && j < M) for (const b of exact[j * M + i]) { if (b.q === query) continue; b.q = query; const k = boxRay(o, d, b, t); if (k < t) { t = k; box = b; normal = hitAxis === 0 ? [b.c * hitSide, 0, b.s * hitSide] : hitAxis === 1 ? [0, hitSide, 0] : [-b.s * hitSide, 0, b.c * hitSide]; } }
      else if ((sx > 0 ? i >= M : i < 0) || (sz > 0 ? j >= M : j < 0)) break;
      if (nx < nz) { enter = nx; nx += dx; i += sx; } else { enter = nz; nz += dz; j += sz; }
      if (enter === Infinity) break;
    }
    return { t, box, normal };
  }
  function slope(x, z) { const e = .5, a = terrain.at(x - e, z) - terrain.at(x + e, z), b = terrain.at(x, z - e) - terrain.at(x, z + e), L = Math.sqrt(a * a + b * b + 4 * e * e); return [a / L, 2 * e / L, b / L]; }
  function clear(a, b, slack = 1e-3) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]); return L < 1e-6 || ray(a, [d[0] / L, d[1] / L, d[2] / L], L).t >= L - slack; }
  function nade(p, v, h) { // um passo do voo da granada
    v[1] -= GRAVITY * h; for (let i = 0; i < 3; i++) p[i] += v[i] * h;
    const g = terrain.at(p[0], p[2]) + NADE_R; if (p[1] < g) { p[1] = g; if (v[1] < 0) v[1] *= -.35; v[0] *= .72; v[2] *= .72; }
    for (const b of around(p[0], p[2])) {
      const dx = p[0] - b.x, dz = p[2] - b.z, l = [dx * b.c + dz * b.s, p[1], dz * b.c - dx * b.s], gaps = [l[0] + b.hw + NADE_R, b.hw + NADE_R - l[0], l[1] - b.y0 + NADE_R, b.y1 + NADE_R - l[1], l[2] + b.hd + NADE_R, b.hd + NADE_R - l[2]]; if (gaps.some(q => q < 0)) continue;
      const w = [v[0] * b.c + v[2] * b.s, v[1], v[2] * b.c - v[0] * b.s], m = Math.min(...gaps), i = gaps.indexOf(m), ax = i >> 1, sg = i % 2 ? 1 : -1; l[ax] += sg * m; if (w[ax] * sg < 0) w[ax] *= -.35; for (let k = 0; k < 3; k++) if (k !== ax) w[k] *= .75;
      p[0] = b.x + l[0] * b.c - l[2] * b.s; p[1] = l[1]; p[2] = b.z + l[0] * b.s + l[2] * b.c; v[0] = w[0] * b.c - w[2] * b.s; v[1] = w[1]; v[2] = w[0] * b.s + w[2] * b.c;
    }
    const e = edge - NADE_R; for (const i of [0, 2]) if (Math.abs(p[i]) > e) { p[i] = Math.max(-e, Math.min(e, p[i])); v[i] *= -.35; }
  }
  return { terrain, boxes, edge, collide, ground, headroom, ray, clear, nade, slope, around };
}
