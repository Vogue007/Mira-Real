// Traçado da Pista da Baía: só números, sem desenho. O cenário, o carro, o mapinha e os testes leem daqui.
// Metros; a baía fica em -z, como na cidade. Mudar um ponto muda a pista inteira e invalida os tempos já guardados: troque também VERSAO.
export const VERSAO = 1, NOME = 'Pista da Baía';
export const MEIA = 6.5, ZEBRA = 1.15, PASSO = 2; // meia largura do asfalto, largura da zebra e distância entre amostras
// x, z, altura. A volta começa na reta da orla, sobe o morro, desce de frente para o Pão de Açúcar e volta por cima da água.
const PONTOS = [
  [20, -14, 1.2], [90, -14, 1.2], [160, -14, 1.2], [212, -10, 1.6], [236, 14, 2.6], [222, 42, 4], [180, 48, 5.4], [142, 62, 7], [124, 104, 9], [116, 160, 11], [76, 200, 12.5], [26, 196, 13], [-8, 160, 12.5],
  [-46, 134, 12], [-92, 148, 12], [-128, 186, 11.5], [-180, 192, 10.5], [-216, 156, 9], [-222, 100, 6.4], [-218, 40, 3.8], [-220, -24, 3], [-214, -84, 3.2], [-180, -124, 3.4], [-132, -124, 3.4], [-96, -90, 3], [-62, -46, 2], [-26, -20, 1.3],
];
// contorno da terra: z da beira da baía em cada x
export const costa = x => -34 + 3.5 * Math.sin(x * .021 + 1) + 2 * Math.sin(x * .057);

const N0 = PONTOS.length, suave = t => t * t * (3 - 2 * t), passo01 = (a, b, v) => suave(Math.min(1, Math.max(0, (v - a) / (b - a))));
function curva(t) { // Catmull-Rom fechada
  const i = Math.floor(t), f = t - i, p = k => PONTOS[((i + k) % N0 + N0) % N0], a = p(-1), b = p(0), c = p(1), d = p(2), r = [];
  for (let k = 0; k < 3; k++) r.push(.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)); return r;
}
function monta() {
  const fino = []; for (let i = 0; i < N0 * 60; i++) fino.push(curva(i / 60)); const ac = [0]; for (let i = 1; i <= fino.length; i++) { const a = fino[i - 1], b = fino[i % fino.length]; ac.push(ac[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = ac[fino.length], n = Math.round(total / PASSO), P = []; let j = 0;
  for (let i = 0; i < n; i++) { const s = total * i / n; while (ac[j + 1] < s) j++; const f = (s - ac[j]) / (ac[j + 1] - ac[j]), a = fino[j], b = fino[(j + 1) % fino.length]; P.push([0, 1, 2].map(k => a[k] + (b[k] - a[k]) * f)); }
  // alisa o desenho: a curvatura passa a mudar aos poucos, e o volante não dá tranco
  for (let v = 0; v < 60; v++) { const o = P.map(p => p.slice()); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) P[i][k] = o[i][k] * .5 + (o[(i + 1) % n][k] + o[(i + n - 1) % n][k]) * .25; }
  let c = 0; for (let i = 0; i < n; i++) c += Math.hypot(P[(i + 1) % n][0] - P[i][0], P[(i + 1) % n][1] - P[i][1]);
  const A = k => new Float32Array(n).map((_, i) => k(i)), x = A(i => P[i][0]), z = A(i => P[i][1]), y = A(i => P[i][2]), q = i => (i + n) % n, ds = c / n;
  const tx = A(i => (x[q(i + 1)] - x[q(i - 1)])), tz = A(i => (z[q(i + 1)] - z[q(i - 1)])); for (let i = 0; i < n; i++) { const l = Math.hypot(tx[i], tz[i]); tx[i] /= l; tz[i] /= l; }
  // k > 0 = curva para a direita de quem dirige
  let k = A(i => { const a = q(i - 1), b = q(i + 1); return Math.asin(Math.max(-1, Math.min(1, tx[a] * tz[b] - tz[a] * tx[b]))) / (2 * ds); }); const media = (v, r) => A(i => { let t = 0; for (let j = -r; j <= r; j++) t += v[q(i + j)]; return t / (2 * r + 1); }); k = media(k, 2);
  const ponte = A(i => z[i] < costa(x[i]) + 3 ? 1 : 0), inclina = media(A(i => -Math.max(-.075, Math.min(.075, k[i] * 2.6))), 6); // borda de fora mais alta; d cresce para a direita
  // distância do muro: folga maior por fora das curvas, encostado na ponte
  const muro = lado => { let m = A(i => { if (ponte[i]) return MEIA + 1.5; let fora = 0; for (let j = -10; j <= 6; j++) fora = Math.max(fora, -lado * k[q(i + j)]); const dentro = Math.max(0, lado * k[i]); return Math.min(MEIA + 4.2 + passo01(.006, .024, fora) * 6, dentro > .004 ? .62 / dentro : 99); }); m = media(m, 7); const B = MEIA + 1.5; for (let i = 0; i < n; i++) if (ponte[i]) for (let j = -12; j <= 12; j++) { const a = q(i + j); m[a] = Math.min(m[a], B + Math.abs(j) * .32); } return m; };
  const graus = A(i => (y[q(i + 1)] - y[q(i - 1)]) / (2 * ds)), zebra = media(A(i => Math.abs(k[i]) > .0075 ? 1 : 0), 4);
  return { n, ds, L: c, x, y, z, tx, tz, k, ponte: media(ponte, 1), inclina, muroE: muro(-1), muroD: muro(1), sobe: graus, zebra };
}
export const T = monta();
// linha mais rápida, por aproximação: um elástico esticado dentro do asfalto. Serve só para a borracha no chão do cenário.
export const LINHA = (() => { const d = new Float32Array(T.n), { n } = T, q = i => (i + n) % n, lim = MEIA - 1.5; for (let v = 0; v < 900; v++) for (let i = 0; i < n; i++) { const a = q(i - 3), b = q(i + 3), X = (T.x[a] - T.tz[a] * d[a] + T.x[b] - T.tz[b] * d[b]) / 2, Z = (T.z[a] + T.tx[a] * d[a] + T.z[b] + T.tx[b] * d[b]) / 2, t = -(X - T.x[i]) * T.tz[i] + (Z - T.z[i]) * T.tx[i]; d[i] = Math.max(-lim, Math.min(lim, d[i] + (t - d[i]) * .9)); } return d; })();
export const SETORES = [1 / 3, 2 / 3]; // onde o tempo parcial é tirado, em fração da volta
// onde está (x, z) em relação à pista, procurando perto do último índice conhecido. d > 0 = à direita do meio
export function projeta(x, z, i0 = null) {
  let m = 0, dm = 1e9; const { n } = T; if (i0 === null) { for (let i = 0; i < n; i++) { const d = (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2; if (d < dm) { dm = d; m = i; } } } else for (let j = -14; j <= 14; j++) { const i = (i0 + j + n) % n, d = (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2; if (d < dm) { dm = d; m = i; } }
  let f = ((x - T.x[m]) * T.tx[m] + (z - T.z[m]) * T.tz[m]) / T.ds; let a = m; if (f < 0) { a = (m + n - 1) % n; f += 1; } f = Math.min(1, Math.max(0, f)); const b = (a + 1) % n, l = v => v[a] + (v[b] - v[a]) * f;
  let tx = l(T.tx), tz = l(T.tz); const q = Math.hypot(tx, tz); tx /= q; tz /= q; const d = -(x - l(T.x)) * tz + (z - l(T.z)) * tx;
  return { i: m, s: ((a + f) * T.ds) % T.L, d, tx, tz, k: l(T.k), y: l(T.y) + l(T.inclina) * d, inclina: l(T.inclina), sobe: l(T.sobe), muroE: l(T.muroE), muroD: l(T.muroD), zebra: l(T.zebra), ponte: l(T.ponte) };
}
export function ponto(s, d = 0) { const t = ((s / T.ds) % T.n + T.n) % T.n, a = Math.floor(t) % T.n, b = (a + 1) % T.n, f = t - Math.floor(t), l = v => v[a] + (v[b] - v[a]) * f, tx = l(T.tx), tz = l(T.tz), q = Math.hypot(tx, tz), X = tx / q, Z = tz / q; return { x: l(T.x) - Z * d, z: l(T.z) + X * d, y: l(T.y) + l(T.inclina) * d, tx: X, tz: Z, k: l(T.k), inclina: l(T.inclina), muroE: l(T.muroE), muroD: l(T.muroD), ponte: l(T.ponte) }; }
