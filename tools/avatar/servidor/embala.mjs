// O gerador devolve a textura com as ilhas coladas umas nas outras. Ao reduzir a malha e ao ver de longe, a cor da ilha vizinha vaza nas emendas (riscos claros no cabelo e na roupa).
// Aqui cada ilha ganha uma margem e um lugar novo, a cabeça fica com mais pontos da imagem, e o que sobra é preenchido com a cor mais próxima.
const MARGEM = 5;
/** partes que usam a mesma imagem -> { uv: [Float32Array], px: Buffer RGB, lado }. peso(parte, vértice) de 0 a 1 diz quanto o ponto é cabeça. */
export function embala(partes, { data, info }, lado, peso) {
  const ilhas = [], W = info.width, H = info.height;
  partes.forEach((p, pi) => {
    const n = p.uv.length / 2, pai = new Int32Array(n).map((_, i) => i), acha = i => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; }, igual = new Map();
    for (let i = 0; i < n; i++) { const k = `${p.pos[i * 3].toFixed(5)},${p.pos[i * 3 + 1].toFixed(5)},${p.pos[i * 3 + 2].toFixed(5)},${p.uv[i * 2].toFixed(5)},${p.uv[i * 2 + 1].toFixed(5)}`; if (igual.has(k)) pai[acha(i)] = acha(igual.get(k)); else igual.set(k, i); }
    for (let i = 0; i < p.idx.length; i += 3) { const a = acha(p.idx[i]); pai[acha(p.idx[i + 1])] = a; pai[acha(p.idx[i + 2])] = a; }
    const m = new Map(); for (let i = 0; i < p.idx.length; i += 3) { const r = acha(p.idx[i]); let o = m.get(r); if (!o) m.set(r, o = { pi, tri: [], x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, c: 0 }); o.tri.push(i); for (let k = 0; k < 3; k++) { const v = p.idx[i + k], x = p.uv[v * 2] * W, y = p.uv[v * 2 + 1] * H; o.x0 = Math.min(o.x0, x); o.y0 = Math.min(o.y0, y); o.x1 = Math.max(o.x1, x); o.y1 = Math.max(o.y1, y); o.c += peso(p, v); } }
    for (const o of m.values()) { o.cabeca = o.c / (o.tri.length * 3) > .5; ilhas.push(o); }
  });
  // maior escala em que tudo cabe; a cabeça nunca perde para o corpo
  const poe = e => { for (const o of ilhas) { o.e = Math.min(1, o.cabeca ? e * 1.6 : e); o.w = Math.ceil((o.x1 - o.x0) * o.e) + 1 + MARGEM * 2; o.h = Math.ceil((o.y1 - o.y0) * o.e) + 1 + MARGEM * 2; if (o.w > lado) return false; } const q = ilhas.slice().sort((a, b) => b.h - a.h), ceu = new Int32Array(lado); // linha do céu: cada ilha vai para o lugar mais baixo em que cabe
    for (const o of q) { let mx = -1, my = 1e9; for (let x = 0; x + o.w <= lado; x += 2) { let y = 0, k = 0; for (; k < o.w; k++) { if (ceu[x + k] > y) y = ceu[x + k]; if (y >= my) break; } if (k === o.w && y < my) { my = y; mx = x; } } if (mx < 0 || my + o.h > lado) return false; o.x = mx; o.y = my; ceu.fill(my + o.h, mx, mx + o.w); } return true; };
  let a = 0, b = 1; if (!poe(1)) { for (let i = 0; i < 7; i++) { const m = (a + b) / 2; if (poe(m)) a = m; else b = m; } if (!a || !poe(a)) return null; }
  const px = new Float32Array(lado * lado * 3), cheio = new Float32Array(lado * lado), uv = partes.map(p => Float32Array.from(p.uv)), C = info.channels;
  const le = (x, y, o) => { x = Math.min(W - 1.001, Math.max(0, x - .5)); y = Math.min(H - 1.001, Math.max(0, y - .5)); const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, q = (j * W + i) * C; for (let k = 0; k < 3; k++) o[k] = (data[q + k] * (1 - f) + data[q + C + k] * f) * (1 - g) + (data[q + W * C + k] * (1 - f) + data[q + W * C + C + k] * f) * g; }, c = [0, 0, 0];
  for (const o of ilhas) { const p = partes[o.pi], dx = v => (p.uv[v * 2] * W - o.x0) * o.e + o.x + MARGEM, dy = v => (p.uv[v * 2 + 1] * H - o.y0) * o.e + o.y + MARGEM;
    for (const t of o.tri) { const [i, j, k] = [p.idx[t], p.idx[t + 1], p.idx[t + 2]], X = [dx(i), dx(j), dx(k)], Y = [dy(i), dy(j), dy(k)], area = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]), sinal = Math.sign(area) || 1, E = [0, 1, 2].map(s => { const u = (s + 1) % 3, l = Math.hypot(X[u] - X[s], Y[u] - Y[s]) || 1; return [(X[u] - X[s]) / l, (Y[u] - Y[s]) / l, X[s], Y[s]]; });
      for (const v of [i, j, k]) { uv[o.pi][v * 2] = dx(v) / lado; uv[o.pi][v * 2 + 1] = dy(v) / lado; }
      for (let y = Math.max(0, Math.floor(Math.min(...Y) - 1)); y <= Math.min(lado - 1, Math.max(...Y) + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(...X) - 1)); x <= Math.min(lado - 1, Math.max(...X) + 1); x++) { const q = y * lado + x; if (cheio[q] === 2) continue; let d = 1e9; for (const [ex, ey, a0, b0] of E) d = Math.min(d, sinal * (ex * (y + .5 - b0) - ey * (x + .5 - a0))); if (d < -.75) continue; if (d < 0 && cheio[q]) continue;
        le((x + .5 - o.x - MARGEM) / o.e + o.x0, (y + .5 - o.y - MARGEM) / o.e + o.y0, c); px[q * 3] = c[0]; px[q * 3 + 1] = c[1]; px[q * 3 + 2] = c[2]; cheio[q] = d < 0 ? 1 : 2; } } }
  // o vazio recebe a média do que há por perto, do grosso para o fino
  const niveis = [{ l: lado, p: px, w: cheio.map(x => x ? 1 : 0) }]; while (niveis.at(-1).l > 1) { const { l, p, w } = niveis.at(-1), m = l >> 1, P = new Float32Array(m * m * 3), Z = new Float32Array(m * m); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { let s = 0; const q = y * m + x; for (const r of [2 * y * l + 2 * x, 2 * y * l + 2 * x + 1, (2 * y + 1) * l + 2 * x, (2 * y + 1) * l + 2 * x + 1]) if (w[r]) { s++; for (let k = 0; k < 3; k++) P[q * 3 + k] += p[r * 3 + k]; } if (s) { Z[q] = 1; for (let k = 0; k < 3; k++) P[q * 3 + k] /= s; } } niveis.push({ l: m, p: P, w: Z }); }
  for (let n = niveis.length - 2; n >= 0; n--) { const { l, p, w } = niveis[n], g = niveis[n + 1]; for (let y = 0; y < l; y++) for (let x = 0; x < l; x++) { const q = y * l + x; if (!w[q]) { const r = (y >> 1) * g.l + (x >> 1); for (let k = 0; k < 3; k++) p[q * 3 + k] = g.p[r * 3 + k]; } } }
  const out = Buffer.alloc(lado * lado * 3); for (let i = 0; i < out.length; i++) out[i] = Math.round(px[i]); return { uv, px: out, lado, escala: a || 1, ilhas: ilhas.length };
}
