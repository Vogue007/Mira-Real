# Calçados femininos da NH: forma do pé, cabedal, tiras, sola e salto feitos do zero, nos dois corpos.
# O cabedal nasce no pé reto. No salto, o corpo inclina o pé (extras.salto, em radianos) e sobe (extras.sola); só o salto é desenhado já inclinado e trazido de volta.
# Uso: python3 -I calcados.py <ara3d-data/package/assets> <saida> [peça ...] [m|f]
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ARGV = sys.argv[:]; RESTO_ = ARGV[3:]; sys.argv = ARGV[:3]
from roupas import *; from scipy.spatial import ConvexHull
K = 40; IX = lambda *n: [OSSOS.index(x) for x in n]
NUDE = hx_("a87f5e"); ROSA = hx_("c9788f"); CARAMELO = hx_("6e3f1c"); PRATA = np.array([.62, .63, .66]); CREME = hx_("e9dfca"); VINHO = hx_("5b1524")
class Pe:  # medidas de um pé: z para a ponta, x para fora, tudo relativo ao tornozelo
  def __init__(s, a, s_, aberta=False):
    s.aberta = aberta
    s.a, s.s, s.L = a, s_, 'Left' if s_ > 0 else 'Right'; f, t = a.J[s.L + 'Foot'], a.J[s.L + 'ToeBase']; e = (t - f) * [1, 0, 1]; s.e = e / np.linalg.norm(e); s.x = np.cross([0, 1., 0], s.e) * s_; s.o = f * [1, 0, 1]; s.ty = f[1]; s.A = np.array([0, f[1], 0]); s.T = s.loc(t[None])[0]
    w = a.B.W[:, IX(s.L + 'Leg', s.L + 'Foot', s.L + 'ToeBase')].sum(1) > .5; s.F = a.B.F[w[a.B.F].all(1)]; s.V = s.loc(a.B.V); P = s.V[np.unique(s.F)]; b = P[P[:, 1] < .08]; s.z0, s.z1 = b[:, 2].min(), b[:, 2].max(); e_ = np.sort(np.concatenate([s.F[:, [0, 1]], s.F[:, [1, 2]], s.F[:, [2, 0]]]), 1); s.E = np.unique(e_, axis=0)
    s.hy = s.ty + .050 * a.h; q = s.corte([0, s.hy, 0], [0, 1, 0]); s.H = np.array([0, s.hy, q[:, 2].max() + .014])
  def loc(s, P): d = P - s.o; return np.stack([d @ s.x, d[:, 1], d @ s.e], 1)
  def mundo(s, P): return s.o + P[:, :1] * s.x + P[:, 1:2] * [0, 1, 0] + P[:, 2:] * s.e
  def corte(s, o, n): d = (s.V - o) @ np.array(n, float); i, j = s.E.T; m = (d[i] > 0) != (d[j] > 0); i, j = i[m], j[m]; k = (d[i] / (d[i] - d[j]))[:, None]; return s.V[i] + (s.V[j] - s.V[i]) * k
  def reto(s, z): P = s.corte([0, 0, z], [0, 0, 1]); return P[P[:, 1] < s.hy]  # só o pé: a canela passa por cima
  def anel(s, P, cima, fol):  # casco convexo da seção, com folga, em K raios a partir do meio
    cima = np.array(cima, float); q = np.stack([P[:, 0], P @ cima], 1); c = (q.min(0) + q.max(0)) / 2; an = np.arange(K) / K * 2 * math.pi; D = np.stack([np.sin(an), np.cos(an)], 1); S = ((q - c) @ D.T).max(0) + fol; C = D @ D.T; r = np.array([min(S[j] / C[i, j] for j in range(K) if C[i, j] > .25) for i in range(K)]); r = (np.roll(r, 1) + 2 * r + np.roll(r, -1)) / 4; return c + D * r[:, None]
  def forma(s, bico='fino', ponta=.03, alto=0, fol=.0035, real=False):  # anéis da ponta ao cano
    R = []; zb = s.T[2] + .004; cb = s.anel(s.reto(zb), [0, 1, 0], fol); cb[:, 1] = np.maximum(cb[:, 1], -.001)
    if real: R += [np.c_[s.anel(s.reto(z), [0, 1, 0], fol), np.full(K, z)] for z in np.linspace(zb + .022, zb, 5)[:-1]]
    else:
      pw, q, baixo = {'fino': (1.35, .80, .42), 'redondo': (2.6, .52, .62), 'quadrado': (4.5, .5, .55)}[bico]; comp = s.z1 - zb + ponta; pt = s.V[np.unique(s.F)]; pt = pt[pt[:, 2] > s.z1 - .006]; cx = pt[:, 0].mean() * .55 + cb[:, 0].mean() * .45
      for t in (1 - np.linspace(0, 1, 15) ** 1.6)[:-1]:
        t = min(t, .9995); g = (1 - (1 - baixo) * suave(t, 0, .8)) * (1 - t ** 10) ** .5; m = cb[:, 0].mean(); R.append(np.stack([m + (cx - m) * suave(t, 0, 1) + (cb[:, 0] - m) * (1 - t ** pw) ** q, cb[:, 1] * g, np.full(K, zb + comp * t)], 1))
    R.append(np.c_[cb, np.full(K, zb)])
    for z in np.linspace(zb, s.H[2], 9)[1:]: R.append(np.c_[s.anel(s.reto(z), [0, 1, 0], fol), np.full(K, z)])
    for f in np.linspace(0, math.pi / 2, 15)[1:]:  # leque em volta do peito do pé
      u = np.array([0, math.cos(f), math.sin(f)]); n = np.array([0, -math.sin(f), math.cos(f)]); P = s.corte(s.H, n); P = P[(P - s.H) @ u < .004]; q = s.anel(P - s.H, u, fol); R.append(s.H + q[:, :1] * [1, 0, 0] + q[:, 1:] * u)
    for y in np.linspace(s.hy, max(alto, s.hy + .03), max(3, int((alto - s.hy) / .024)))[1:]: P = s.corte([0, y, 0], [0, 1, 0]); q = s.anel(P, [0, 0, 1], fol + .004 * suave(y, s.hy, s.hy + .05)); R.append(np.stack([q[:, 0], np.full(K, y), q[:, 1]], 1))
    R = np.array(R); i0 = 5 if real else 15
    for _ in range(2): R[i0:-1] = R[i0:-1] * .5 + (R[i0 - 1:-2] + R[i0 + 1:]) * .25  # passa a mão
    return R
  def peso(s, P, duro=False):  # pele mais próxima no cano; na planta, pé e dedos
    w = s.a.peso(s.mundo(P)); d = suave(P[:, 2], s.T[2] - .022, s.T[2] + .022); q = np.zeros_like(w); q[:, IX(s.L + 'Foot')[0]] = 1 - d; q[:, IX(s.L + 'ToeBase')[0]] = d
    if duro: return q
    l = np.zeros_like(w); ii = IX(s.L + 'Leg', s.L + 'Foot', s.L + 'ToeBase', s.L + 'UpLeg'); l[:, ii] = w[:, ii]; l /= np.maximum(l.sum(1, keepdims=True), 1e-9); k = 0 if s.aberta else suave(P[:, 2], s.T[2] - .01, s.T[2] + .02)[:, None]; return l * (1 - k) + q * k
  def inclina(s, P, W, g):  # como o jogo vai mostrar: pé para baixo, dedos no chão
    c, n = math.cos(g), math.sin(g); R = np.array([[1, 0, 0], [0, c, -n], [0, n, c]]); F = s.A + (P - s.A) @ R.T; T = P - s.T + s.A + (s.T - s.A) @ R.T; f, t = W[:, IX(s.L + 'Foot')], W[:, IX(s.L + 'ToeBase')]; return P * (1 - f - t) + F * f + T * t
  def volta(s, P, g): c, n = math.cos(g), math.sin(g); return s.A + (P - s.A) @ np.array([[1, 0, 0], [0, c, -n], [0, n, c]])
def casca(s, R, G=0, uv=(.01, .30, .98, .69), W=None):  # anéis -> malha
  n, k = R.shape[:2]; V = R.reshape(-1, 3); F, U = [], []; i, j = np.meshgrid(np.arange(n), np.arange(k + 1), indexing='ij'); UV = np.stack([uv[0] + uv[2] * j / k, uv[1] + uv[3] * i / (n - 1)], -1).reshape(-1, 2)
  for a in range(n - 1):
    for b in range(k): c = (b + 1) % k; p, q, r, t = a * k + b, a * k + c, (a + 1) * k + b, (a + 1) * k + c; x, y, z, w = [e * (k + 1) + f for e, f in ((a, b), (a, b + 1), (a + 1, b), (a + 1, b + 1))]; F += [[p, q, r], [q, t, r]]; U += [[x, y, z], [y, w, z]]
  return Peca(V.copy(), np.array(F), UV, np.array(U), s.peso(V) if W is None else W, np.full(len(F), G))
def vira(p, fora):  # normais para fora; fora: pontos de dentro da peça
  C = p.V[p.F].mean(1); n = np.cross(p.V[p.F[:, 1]] - p.V[p.F[:, 0]], p.V[p.F[:, 2]] - p.V[p.F[:, 0]])
  if (n * (C - fora(C))).sum() < 0: p.F, p.FU = p.F[:, ::-1].copy(), p.FU[:, ::-1].copy()
  return p
def contorno(P, n=60):  # casco visto de cima, pontos a passo igual
  q = P[:, [0, 2]]; h = q[ConvexHull(q).vertices]; return passo(h, n)
def passo(h, n): h = np.r_[h, h[:1]]; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(h, axis=0), axis=1))]; t = np.linspace(0, l[-1], n, endpoint=False); o = np.stack([np.interp(t, l, h[:, i]) for i in (0, 1)], 1); return o if (o[:, 0] * np.roll(o[:, 1], -1) - np.roll(o[:, 0], -1) * o[:, 1]).sum() > 0 else o[::-1]
def planta(P, n=72):  # contorno da sola por fatias: acompanha a cintura do pé
  z = np.linspace(P[:, 2].min() + 1e-4, P[:, 2].max() - 1e-4, 46); h = .0055; E, D = [], []
  for k in z:
    m = abs(P[:, 2] - k) < h; m = m if m.sum() > 2 else abs(P[:, 2] - k) < h * 2.5; E.append(P[m, 0].min()); D.append(P[m, 0].max())
  E, D = [np.convolve(np.r_[x[0], x, x[-1]], [.25, .5, .25], 'valid') for x in (np.array(E), np.array(D))]
  for i, f in ((0, .5), (1, .85), (-1, .5), (-2, .85)): c, b = (E[i] + D[i]) / 2, (D[i] - E[i]) / 2; E[i], D[i] = c - b * f, c + b * f
  return passo(np.r_[np.c_[D, z], np.c_[E, z][::-1]], n)
def tampa(c, anel, base, inv): return [[c, base + (i + 1) % anel, base + i] if inv else [c, base + i, base + (i + 1) % anel] for i in range(anel)]
def faixas(o, base, inv):  # tampa em tiras de lado a lado, do calcanhar à ponta: dobra junto com os dedos
  n = len(o); l = r = int(o[:, 1].argmin()); F = []
  for _ in range(n - 2):
    a, b = (l + 1) % n, (r - 1) % n
    if (o[a, 1] <= o[b, 1] or b == l) and a != r: F.append([r, l, a]); l = a
    else: F.append([b, r, l]); r = b
  F = [t for t in F if len(set(t)) == 3]; return [[base + i for i in (t[::-1] if inv else t)] for t in F]
def sola(s, R, esp, aba=.0015, topo=.0005, plat=None):  # sola de bordas macias; esp: espessura no chão
  P = R[:, :, :].reshape(-1, 3); P = P[P[:, 1] < .008]; o = planta(P); n = len(o); d = np.roll(o, -1, 0) - np.roll(o, 1, 0); nn = np.stack([d[:, 1], -d[:, 0]], 1); nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9; E = np.full(n, esp) if plat is None else esp + (plat - esp) * suave(o[:, 1], s.T[2] - .05, s.T[2] - .02); A = []
  for e, y in ((-.004, 0), (aba, .0), (aba + .0012, .25), (aba + .0012, .75), (aba - .0005, 1), (-.006, 1)): q = o + nn * e; A.append(np.stack([q[:, 0], topo - E * y, q[:, 1]], 1))
  c = o.mean(0); V = np.concatenate([[[c[0], topo, c[1]]], [[c[0], topo - E.mean() if plat is None else topo - esp, c[1]]], *A]); c0, c1 = faixas(o, 2, False), faixas(o, 2 + n * (len(A) - 1), True); F = c0 + c1; G = [6] * len(c0) + [2] * len(c1)
  for a in range(len(A) - 1):
    for i in range(n): p, q = 2 + a * n + i, 2 + a * n + (i + 1) % n; F += [[p, p + n, q], [q, p + n, q + n]]; G += [6 if a == 0 else 2] * 2
  x0, x1, z0, z1 = V[:, 0].min(), V[:, 0].max(), V[:, 2].min(), V[:, 2].max(); U = []; FU = []
  for t, g in zip(F, G):  # por cima, por baixo e a lateral em faixas separadas
    ba = len(U); alto = all(V[i][1] > topo - 1e-6 for i in t)
    for i in t: v = V[i]; U.append([.01 + .30 * (v[2] - z0) / (z1 - z0) + (0 if alto else .32), .01 + .12 * (v[0] - x0) / (x1 - x0)] if alto or (i < 2 or (i - 2) // n >= 4) and min(t) != 0 else [.66 + .33 * (((i - 2) % n) / n), .01 + .12 * ((i - 2) // n) / 5])
    FU.append([ba, ba + 1, ba + 2])
  FU = np.array(FU); U = np.array(U); m = (U[FU][:, :, 0].max(1) - U[FU][:, :, 0].min(1) > .25) & (U[FU][:, :, 0].min(1) > .65)
  for t in np.nonzero(m)[0]: [U.__setitem__((i, 0), .99) for i in FU[t] if U[i, 0] < .68]
  p = Peca(V, np.array(F), U, FU, s.peso(V, True), np.array(G)); return vira(p, lambda C: np.tile(V.mean(0), (len(C), 1))), o
def salto(s, o, g, esp, tipo, alt_y):  # salto em pé no chão inclinado de volta; alt_y: altura do chão com o pé já inclinado
  m = o[:, 1] < s.z0 + (.050 if tipo == 'bloco' else .040); q = o[m]; fr = q[:, 1].max(); V0 = np.stack([q[:, 0], np.full(len(q), -esp * .6), q[:, 1]], 1); h = contorno(V0, 28); c = np.array([h[:, 0].mean(), h[:, 1].mean()]); W = np.zeros((1, 22)); W[0, IX(s.L + 'Foot')[0]] = 1
  T = np.stack([h[:, 0], np.full(28, -esp * .6), h[:, 1]], 1); T = s.inclina(T, np.repeat(W, 28, 0), g); y0 = alt_y; tras = T[:, 2].min(); cx = T[:, 0].mean(); an = np.linspace(0, 2 * math.pi, 28, endpoint=False); ph = math.atan2(*(h[0] - c)[::-1]); se = np.sign((h[0] - c)[0] * (h[1] - c)[1] - (h[0] - c)[1] * (h[1] - c)[0]); D = np.stack([np.cos(ph + se * an), np.sin(ph + se * an)], 1)
  r, cz = {'fino': ((.0052, .0052), tras + .016), 'bloco': ((.021, .020), tras + .026), 'medio': ((.011, .010), tras + .019)}[tipo]; B = np.stack([cx + D[:, 0] * r[0], np.full(28, y0), cz + D[:, 1] * r[1]], 1)
  if tipo == 'bloco': k = 1 / np.maximum(abs(D[:, 0]), abs(D[:, 1])) ** .6; B = np.stack([cx + D[:, 0] * r[0] * k, np.full(28, y0), cz + D[:, 1] * r[1] * k], 1)
  A = []
  for t in np.linspace(0, 1, 11): k = {'fino': 1 - (1 - t) ** 3.2, 'bloco': t ** .9, 'medio': 1 - (1 - t) ** 2.3}[tipo]; Q = T + (B - T) * k; Q[:, 1] = T[:, 1] + (y0 - T[:, 1]) * t; A.append(Q)
  V = np.concatenate([*A, [B.mean(0)]]); n = 28; F = [x for a in range(10) for i in range(n) for x in ([a * n + i, a * n + n + i, a * n + (i + 1) % n], [a * n + (i + 1) % n, a * n + n + i, a * n + n + (i + 1) % n])] + tampa(len(V) - 1, n, 10 * n, True); U, FU = [], []
  for t in F:
    b = len(U); i_ = [i % n for i in t]; w = max(i_) - min(i_) > 14
    for i in t: U.append([.01 + .40 * (((i % n) + (n if w and i % n < 14 else 0)) / n) if i < len(V) - 1 else .2, .15 + .12 * ((i // n) / 11)])
    FU.append([b, b + 1, b + 2])
  p = Peca(s.volta(V, g), np.array(F), np.array(U), np.array(FU), np.repeat(W, len(V), 0), np.where(np.arange(len(F)) >= 20 * n, 2, 4)); return vira(p, lambda C: np.stack([np.full(len(C), cx), C[:, 1], np.full(len(C), cz)], 1) if g < .01 else s.volta(np.stack([np.full(len(C), cx), s.inclina(C, np.repeat(W, len(C), 0), g)[:, 1], np.full(len(C), (cz + T[:, 2].mean()) / 2)], 1), g))
def monta(a, d):  # d: descrição do calçado
  g = math.radians(d.get('graus', 0)); tudo = None; baixo = 0; info = {}
  for l in (1, -1):
    s = Pe(a, l, d.get('aberta', False)); alto = d.get('cano', 0) * a.h; cb = s.forma(d.get('bico', 'fino'), d.get('ponta', .028), alto, d.get('folga', .0045), d.get('aberta', False)); R = s.forma(d.get('bico', 'redondo'), d.get('ponta', .012) if not d.get('aberta') else .001, 0) if d.get('aberta') else cb; esp = d.get('esp', .004); so, o = sola(s, R, esp, d.get('aba', .0015), plat=d.get('plat'))
    partes = [so]; T = arvore(s.V, s.F if l > 0 else s.F[:, ::-1])
    for corta, fol, grupo in d['cabedal'](s, a):  # cada pedaço é um recorte da forma
      p = casca(s, cb, grupo); p = vira(p, lambda C, s=s: np.stack([0 * C[:, 0] + (s.T[0] * suave(C[:, 2], 0, s.T[2])), np.clip(C[:, 1], .03, None), np.minimum(C[:, 2], s.H[2] * .6)], 1)); p.V = p.V + p.N() * fol; p.V = np.where((d.get('aberta', False) | (p.V[:, 2] < s.T[2]))[:, None], afasta(p.V, T, .0022 + fol), p.V); [p.corta(c) for c in (corta if isinstance(corta, tuple) else (corta,))]; p.reta(12); p.barra(d.get('grossura', .0016), .005); partes.append(p)
    W = so.W; chao = s.inclina(so.V, W, g)[:, 1].min()
    if g > .05 or d.get('salto'): partes.append(salto(s, o, g, esp, d.get('salto', 'fino'), chao))
    for f in d.get('extras', lambda *_: [])(s, a, partes): partes.append(f)
    for p in partes: p.V = s.mundo(p.V)
    if l < 0:
      for p in partes: p.F, p.FU = p.F[:, ::-1].copy(), p.FU[:, ::-1].copy()
    baixo = min(baixo, chao); p = partes[0]; p.junta(*partes[1:]); tudo = p if tudo is None else tudo.junta(p); info[l] = s
  return tudo, {'sola': float(-baixo), 'salto': g, 'cano': float(d.get('cano', 0) * a.h)}, info
def fivela(y, dx=.0, tam=.008):  # fivela dourada do lado de fora
  def f(s, a, partes):
    T = arvore(np.concatenate([p.V for p in partes[1:]]), np.concatenate([p.F + sum(len(q.V) for q in partes[1:i]) for i, p in enumerate(partes) if i > 0])); q, n, _, _ = T.ray_cast(Vector((.2, y(s) if callable(y) else y, dx)), Vector((-1, 0, 0)))
    if q is None: return []
    q = np.array(q); w = s.peso(q[None])[0]; e = [q + np.array([.0016, math.cos(t) * tam, math.sin(t) * tam * .8]) for t in np.arange(12) / 12 * 2 * math.pi]; return [tubo(e, .0013, w, 5, 5, (.45, .15, .2, .05), True)]
  return f
# ---------- recortes: d(V) > 0 fica ----------
def gaspea(boca, lado=.030, tras=.052):  # sapato fechado na frente e aberto no peito do pé
  return lambda s, a: [(lambda V, s=s: (lado + (tras - lado) * suave(-V[:, 2], -.02, .035) + .09 * suave(V[:, 2], s.T[2] + boca - .012, s.T[2] + boca + .016)) * a.h - V[:, 1], 0, 0)]
def faixa(f, w, baixo=-.002): return lambda V: w / 2 - f(V), lambda V: w / 2 + f(V), lambda V: V[:, 1] - baixo  # um corte de cada vez: sai exato
def tiras(s, a, *quais):
  tor = lambda V: V[:, 1] - (s.hy + .012) ; R = []
  for q in quais:
    if q == 'dedos': R.append((faixa(lambda V: V[:, 2] - s.T[2] - .004 - V[:, 0] * -.18, .016), .0020, 0))
    if q == 'dedos2': R += [(faixa(lambda V, k=k: V[:, 2] - s.T[2] - k - V[:, 0] * -.18, .008), .0020, 0) for k in (-.014, .004)]
    if q == 'larga': R.append((faixa(lambda V: V[:, 2] - s.T[2] + .004 - V[:, 0] * -.18, .034), .0020, 0))
    if q == 'cruz': R += [(faixa(lambda V, k=k: V[:, 2] - s.T[2] + .006 - V[:, 0] * k, .013), .0020 + .0016 * (k > 0), 0) for k in (-.75, .75)]
    if q == 'tornozelo': R.append((faixa(tor, .009), .0020, 0))
    if q == 'peito': R.append((faixa(lambda V: V[:, 0] - s.T[0] * suave(V[:, 2], 0, s.T[2]), .009, .03) + (lambda V: V[:, 2] - .015, lambda V: s.hy + .014 - V[:, 1]), .0030, 0))
    if q == 'calcanhar': R.append(((lambda V: .058 * a.h * (1 - .5 * suave(V[:, 2], -.03, .03)) - V[:, 1], lambda V: .018 - V[:, 2], lambda V: V[:, 1] + .002), .0022, 0))
    if q == 'sobe': R.append((faixa(lambda V: V[:, 2] + .012, .010, .02) + (lambda V: s.hy + .016 - V[:, 1],), .0032, 0))
  return R
def bota(s, a, alto, boca=.0): return [(lambda V: alto * a.h - .001 + boca * suave(abs(V[:, 0]), .0, .04) - V[:, 1], 0, 0)]
def couro(cor, sol, slt=None, brilho=.34, metal=0, ponto=None, det=None, grao=1., palm=None):  # pintura
  def pinta(a, info, P, N, M, G, L):
    S = np.where(P[..., 0] > 0, 1, -1); q = np.zeros(P.shape)
    for l, s in info.items(): m = S == l; q[m] = s.loc(P[m])
    s = info[1]; x, y, z = q[..., 0], q[..., 1], q[..., 2]; g = ruido(P, 420, 3) * ruido(P, 900, 5); um = np.ones(M.shape); c = um[..., None] * cor; c = c * (1 + .22 * (g - .25)[..., None] * grao); h = -g * .00035 * grao; r = brilho + .12 * g; m = metal * um; cos = 0 * um
    if det: c, h, r, m = det(a, s, x, y, z, c, h, r, m)
    if ponto is not None:
      for d in ponto(s, a, x, y, z): cos = np.maximum(cos, linha(d, .0011) * (G == 0)); 
      c = mix(c, np.clip(cor * .45, 0, 1), cos * .8); h = h - cos * .0005
    so = G == 2; c = np.where(so[..., None], sol, c); r = np.where(so, .55, r); m = np.where(so, 0, m); k = G == 4; c = np.where(k[..., None], cor if slt is None else slt, c); r = np.where(k, .28, r); m = np.where(k & (slt is not None) & (metal > 0), metal, m); p = G == 6; c = np.where(p[..., None], cor * .6 if palm is None else palm, c); r = np.where(p, .7, r); m = np.where(p, 0, m); f = G == 5; c = np.where(f[..., None], OURO, c); r = np.where(f, .25, r); m = np.where(f, .95, m); return c, r, m, np.where((G == 0) | (G == 9), h, 0)
  return pinta
ziper = lambda s, a, x, y, z: [np.where(x < 0, z + .002, 1) + .004, np.where(x < 0, z + .002, 1) - .004]
CAB = {'salto': dict(graus=30, salto='fino', esp=.0032, bico='fino', ponta=.030)}
SAPATOS = {
  'scarpin-preto': (dict(CAB['salto'], cabedal=gaspea(.030)), couro(PRETO * 1.3, PRETO, brilho=.16, grao=.15)),
  'scarpin-vermelho': (dict(CAB['salto'], cabedal=gaspea(.030)), couro(np.array([.27, .006, .010]), PRETO, brilho=.18, grao=.15)),
  'scarpin-nude': (dict(CAB['salto'], graus=24, salto='medio', cabedal=gaspea(.028)), couro(NUDE, CARAMELO * .8, brilho=.40)),
  'sandalia-salto-dourada': (dict(graus=29, salto='fino', esp=.0035, aberta=True, bico='redondo', grossura=.0012, cabedal=lambda s, a: tiras(s, a, 'dedos', 'tornozelo', 'calcanhar', 'sobe'), extras=fivela(lambda s: s.hy + .012, .0)), couro(OURO, OURO * .5, OURO, brilho=.26, metal=.9, grao=.4, palm=CREME * .5)),
  'sandalia-salto-preta': (dict(graus=27, salto='bloco', esp=.005, plat=.012, aberta=True, bico='redondo', cabedal=lambda s, a: tiras(s, a, 'cruz', 'tornozelo', 'calcanhar', 'sobe'), extras=fivela(lambda s: s.hy + .012, .0)), couro(PRETO * 1.4, PRETO, brilho=.42, palm=PRETO * 2)),
  'sandalia-plataforma-rosa': (dict(graus=24, salto='bloco', esp=.006, plat=.026, aberta=True, bico='redondo', cabedal=lambda s, a: tiras(s, a, 'larga', 'tornozelo', 'calcanhar', 'sobe'), extras=fivela(lambda s: s.hy + .012, .0)), couro(ROSA, ROSA * .8, brilho=.30)),
  'rasteirinha-caramelo': (dict(esp=.008, aberta=True, bico='redondo', cabedal=lambda s, a: tiras(s, a, 'dedos2', 'peito', 'tornozelo', 'calcanhar'), extras=fivela(lambda s: s.hy + .012, .0)), couro(CARAMELO, CARAMELO * .45, brilho=.5, palm=CARAMELO * .9)),
  'sapatilha-rosa': (dict(esp=.006, bico='redondo', ponta=.010, cabedal=gaspea(.016, .028, .046)), couro(ROSA, CARAMELO * .5, brilho=.38)),
  'sapatilha-preta': (dict(esp=.006, bico='redondo', ponta=.010, cabedal=gaspea(.016, .028, .046)), couro(PRETO * 1.4, PRETO, brilho=.22, grao=.4)),
  'bota-curta-preta': (dict(graus=21, salto='bloco', esp=.006, bico='redondo', ponta=.016, cano=.20, cabedal=lambda s, a: bota(s, a, .20, .006)), couro(PRETO * 1.5, PRETO, brilho=.38, ponto=ziper)),
  'bota-curta-caramelo': (dict(graus=21, salto='bloco', esp=.006, bico='redondo', ponta=.016, cano=.20, cabedal=lambda s, a: bota(s, a, .20, .006)), couro(CARAMELO, CARAMELO * .3, CARAMELO * .35, brilho=.55, ponto=ziper)),
  'bota-longa-preta': (dict(graus=24, salto='bloco', esp=.005, bico='fino', ponta=.022, cano=.40, cabedal=lambda s, a: bota(s, a, .40)), couro(PRETO * 1.4, PRETO, brilho=.24, ponto=ziper, grao=.5)),
  'bota-longa-branca': (dict(graus=24, salto='bloco', esp=.005, bico='fino', ponta=.022, cano=.40, cabedal=lambda s, a: bota(s, a, .40)), couro(BRANCO * 1.1, BRANCO * .8, brilho=.26, ponto=ziper, grao=.5)),
}
def esconde_pe(a, p, d):  # pele coberta; no sapato fechado os dedos somem de vez
  h = esconde(a, p, False, False, .02, 1); V = a.c.V
  if d.get('aberta'): return np.zeros(len(h), bool)
  for l in (1, -1):
    s = Pe(a, l); q = s.loc(V); m = a.c.W[:, IX(s.L + 'Foot', s.L + 'ToeBase')].sum(1) > .5; z = s.T[2] - .002 if not d.get('cano') else -9; h |= (m & (q[:, 2] > z))[a.c.F].all(1)
    if d.get('cano'): h |= ((a.c.W[:, IX(s.L + 'Foot', s.L + 'ToeBase', s.L + 'Leg')].sum(1) > .5) & (V[:, 1] < d['cano'] * a.h - .02))[a.c.F].all(1)
    else: h |= (m & (q[:, 1] < .030) & (q[:, 2] < .02) | m & (q[:, 1] < .012))[a.c.F].all(1)
  return h
def faz_pe(nome, sexo, L=1024):
  a = Ateliê(sexo); d, pinta = SAPATOS[nome]; p, ex, info = monta(a, d); P, N, M, G = mapa(p, L); c, r, m, h = pinta(a, info, P, N, M, G, L); cor = espalha(sr(np.clip(c, 0, 1)), M); nm = espalha(relevo(h, P, M), M); orm = espalha(np.stack([np.ones_like(h), np.broadcast_to(r, h.shape), np.broadcast_to(m, h.shape)], -1), M, 4)
  u, F = separa(p.F, p.FU); n = p.N(); mat = {'cor': grava(cor, 84), 'normal': grava(nm, 80), 'orm': grava(orm[::2, ::2], 72), 'dupla': True}; W = p.W / p.W.sum(1, keepdims=True); hid = esconde_pe(a, p, d); ex = {'peca': nome, 'corpo': sexo, 'tipo': 'pe', **ex, 'esconde': base64.b64encode(np.packbits(hid, bitorder='little').tobytes()).decode()}
  glb(f'{SAIDA}/{nome}.{sexo}.glb', [dict(nome=nome, V=p.V[u[:, 0]], N=n[u[:, 0]], UV=p.UV[u[:, 1]], F=F, W=W[u[:, 0]], mat=mat)], a.c.J, ex); print(nome, sexo, len(F), 'triângulos', os.path.getsize(f'{SAIDA}/{nome}.{sexo}.glb') >> 10, 'KB', 'sobe', round(ex['sola'], 3), 'esconde', int(hid.sum()), flush=True)
if __name__ == '__main__':
  sx = [x for x in RESTO_ if x in 'mf'] or ['m', 'f']
  for n in [x for x in RESTO_ if x not in 'mf'] or list(SAPATOS):
    for s in sx: faz_pe(n, s)
