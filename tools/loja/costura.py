# Ferramentas de costura: malha, folga, corte, simulação do tecido e pintura por posição.
import io, math, numpy as np, bpy
from mathutils import Vector; from mathutils.bvhtree import BVHTree
from PIL import Image
from corpo import *
class Peca:  # V pontos, F triângulos, UV e FU por canto, W pesos, G grupo por triângulo (0 tecido de base)
  def __init__(s, V, F, UV, FU, W, G=None): s.V, s.F, s.UV, s.FU, s.W, s.G = V, F, UV, FU, W, np.zeros(len(F), int) if G is None else G
  def copia(s): return Peca(*[x.copy() for x in (s.V, s.F, s.UV, s.FU, s.W, s.G)])
  def N(s): return normais(s.V, s.F)
  def limpa(s): u, i = np.unique(s.F, return_inverse=True); s.V, s.W, s.F = s.V[u], s.W[u], i.reshape(-1, 3); u, i = np.unique(s.FU, return_inverse=True); s.UV, s.FU = s.UV[u], i.reshape(-1, 3); return s
  def so(s, m): s.F, s.FU, s.G = s.F[m], s.FU[m], s.G[m]; return s.limpa()
  def arestas(s): e = np.sort(np.concatenate([s.F[:, [0, 1]], s.F[:, [1, 2]], s.F[:, [2, 0]]]), 1); return np.unique(e, axis=0, return_counts=True)
  def media(s, X, n=1, k=.5, fixa=None):
    e, _ = s.arestas(); g = np.bincount(e.ravel(), minlength=len(s.V))[:, None]
    for _ in range(n):
      M = np.zeros_like(X); np.add.at(M, e[:, 0], X[e[:, 1]]); np.add.at(M, e[:, 1], X[e[:, 0]]); Y = X + (M / np.maximum(g, 1) - X) * k; X = Y if fixa is None else np.where(fixa[:, None], X, Y)
    return X
  def bordas(s):  # laços de borda em ordem
    dirs = np.concatenate([s.F[:, [0, 1]], s.F[:, [1, 2]], s.F[:, [2, 0]]]); S = set(map(tuple, dirs.tolist())); nx = {a: b for a, b in S if (b, a) not in S}; L = []
    while nx:
      a, b = nx.popitem(); l = [a]
      while b in nx: l.append(b); b = nx.pop(b)
      if len(l) > 5: L.append(l)
    return L
  def divide(s):  # cada triângulo vira quatro
    def f(F, *X):
      e = np.sort(np.stack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1).reshape(-1, 2), 1); u, i = np.unique(e, axis=0, return_inverse=True); m = i.reshape(-1, 3) + len(X[0]); a, b, c = F.T; x, y, z = m.T
      return np.stack([np.stack(t, 1) for t in ((a, x, z), (x, b, y), (z, y, c), (x, y, z))], 1).reshape(-1, 3), [np.concatenate([q, (q[u[:, 0]] + q[u[:, 1]]) / 2]) for q in X]
    s.F, (s.V, s.W) = f(s.F, s.V, s.W); s.FU, (s.UV,) = f(s.FU, s.UV); s.G = np.repeat(s.G, 4); return s
  def corta(s, d):  # fica o lado em que d(ponto) > 0, com corte exato
    F, FU, G, V, W, UV, n, c = [], [], [], list(s.V), list(s.W), list(s.UV), {}, {}; D = d(s.V)
    def meio(a, b, ua, ub):
      k = D[a] / (D[a] - D[b]); q = (min(a, b), max(a, b))
      if q not in n: n[q] = len(V); V.append(s.V[a] + (s.V[b] - s.V[a]) * k); W.append(s.W[a] + (s.W[b] - s.W[a]) * k)
      UV.append(s.UV[ua] + (s.UV[ub] - s.UV[ua]) * k); return n[q], len(UV) - 1
    for f, u, g in zip(s.F, s.FU, s.G):
      p = []
      for i in range(3):
        j = (i + 1) % 3
        if D[f[i]] > 0: p.append((f[i], u[i]))
        if (D[f[i]] > 0) != (D[f[j]] > 0): p.append(meio(f[i], f[j], u[i], u[j]))
      for i in range(1, len(p) - 1): F.append([p[0][0], p[i][0], p[i + 1][0]]); FU.append([p[0][1], p[i][1], p[i + 1][1]]); G.append(g)
    s.V, s.W, s.UV, s.F, s.FU, s.G = map(np.array, (V, W, UV, F, FU, G)); return s.limpa()
  def junta(s, *o):
    for p in o: s.F = np.concatenate([s.F, p.F + len(s.V)]); s.FU = np.concatenate([s.FU, p.FU + len(s.UV)]); s.V = np.concatenate([s.V, p.V]); s.W = np.concatenate([s.W, p.W]); s.UV = np.concatenate([s.UV, p.UV]); s.G = np.concatenate([s.G, p.G])
    return s
  def reta(s, n=10):  # tira o serrilhado das bordas
    for l in s.bordas():
      X = s.V[l]; o = X.copy(); q = np.ones(len(l), bool)
      for i in range(len(l)): a, b = o[i] - o[i - 2], o[(i + 2) % len(l)] - o[i]; q[i] = a @ b > .35 * np.linalg.norm(a) * np.linalg.norm(b)  # canto de gola e de carcela fica
      for _ in range(n): X = np.where(q[:, None], X * .5 + (np.roll(X, 1, 0) + np.roll(X, -1, 0)) * .25, X)
      s.V[l] = X
    return s
  def barra(s, dentro=.006, sobe=.02, quais=None):  # dobra da bainha para dentro: dá espessura à borda
    for l in s.bordas():
      if quais and not quais(s.V[l]): continue
      N = s.N()[l]; P = s.V[l]; ant = np.array([s.V[[t for t in s.F[(s.F == i).any(1)].ravel()]].mean(0) for i in l]); d = ant - P; d /= np.linalg.norm(d, axis=1, keepdims=True); k = len(l); u0 = {v: u for v, u in zip(s.F.ravel(), s.FU.ravel())}; uv = s.UV[[u0[i] for i in l]]
      a = len(s.V); au = len(s.UV); s.V = np.concatenate([s.V, P - N * dentro, P - N * dentro + d * sobe]); s.W = np.concatenate([s.W, s.W[l], s.W[l]]); s.UV = np.concatenate([s.UV, uv, uv, uv]); i = np.arange(k); j = (i + 1) % k; L = np.array(l)
      F = np.concatenate([np.stack([L[j], L[i], a + i], 1), np.stack([L[j], a + i, a + j], 1), np.stack([a + j, a + i, a + k + i], 1), np.stack([a + j, a + k + i, a + k + j], 1)]); U = np.concatenate([np.stack([au + j, au + i, au + i], 1)] * 1 + [np.stack([au + j, au + i, au + j], 1)] + [np.stack([au + j, au + i, au + i], 1), np.stack([au + j, au + i, au + j], 1)])
      s.F = np.concatenate([s.F, F]); s.FU = np.concatenate([s.FU, U]); s.G = np.concatenate([s.G, np.full(len(F), 9)])
    return s
def arvore(V, F): F = F if F.shape[1] == 3 else np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]); return BVHTree.FromPolygons(V.tolist(), F.tolist())
def afasta(V, T, folga, k=1, alcance=.06):  # empurra para fora do corpo o que estiver mais perto que a folga
  V = V.copy(); folga = np.broadcast_to(folga, len(V)); n = 0
  for i, v in enumerate(V):
    p, nn, _, d = T.find_nearest(Vector(v), alcance)
    if p is None: continue
    s = (Vector(v) - p).dot(nn)
    if s < folga[i]: V[i] = np.array(p) + np.array(nn) * (s + (folga[i] - s) * k); n += 1
  return V
def assenta(p, T, folga, voltas=6, alisa=.35, fixa=None):  # folga mínima sem marcar cada músculo
  for _ in range(voltas): p.V = afasta(p.media(p.V, 1, alisa, fixa), T, folga)
  return p
def tecido(p, corpo, quadros=36, massa=.25, dobra=.4, estica=18, presa=None, atrito=12, gravidade=1, dist=.004, encolhe=0):
  bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
  def obj(n, V, F): m = bpy.data.meshes.new(n); m.from_pydata(V.tolist(), [], F.tolist()); o = bpy.data.objects.new(n, m); sc.collection.objects.link(o); return o
  q = lambda V: np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1); b = obj('corpo', q(corpo.V), corpo.F); b.modifiers.new('c', 'COLLISION'); b.collision.thickness_outer = dist; b.collision.cloth_friction = atrito; o = obj('pano', q(p.V), p.F); c = o.modifiers.new('p', 'CLOTH'); s = c.settings; s.quality = 7; s.mass = massa; s.tension_stiffness = s.compression_stiffness = estica; s.shear_stiffness = estica * .4; s.bending_stiffness = dobra; s.air_damping = 3; s.shrink_min = encolhe; s.effector_weights.gravity = gravidade
  c.collision_settings.distance_min = dist; c.collision_settings.collision_quality = 4; c.collision_settings.use_self_collision = False
  if presa is not None: g = o.vertex_groups.new(name='presa'); [g.add([int(i)], float(w), 'REPLACE') for i, w in enumerate(presa) if w > 0]; s.vertex_group_mass = 'presa'
  c.point_cache.frame_end = quadros
  for f in range(1, quadros + 1): sc.frame_set(f)
  m = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.empty(len(m.vertices) * 3); m.vertices.foreach_get('co', v); v = v.reshape(-1, 3); p.V = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1); return p
def extruda(p, laco, passos, G=0, uv=(.0, .0, 1, 1)):  # sobe a borda em anéis: passos(i, pontos do laço, normais) -> lista de anéis
  A = passos(p.V[laco], p.N()[laco]); k = len(laco); m = len(A); V = np.concatenate([p.V[laco], *A]); W = np.tile(p.W[laco], (m + 1, 1)); j = np.arange(k + 1); U = np.stack([uv[0] + uv[2] * np.tile(j / k, m + 1), uv[1] + uv[3] * np.repeat(np.arange(m + 1) / m, k + 1)], 1); F, FU = [], []
  for r in range(m):
    for i in range(k): a, b, c, d = r * k + i, r * k + (i + 1) % k, (r + 1) * k + i, (r + 1) * k + (i + 1) % k; x, y, z, w = r * (k + 1) + i, r * (k + 1) + i + 1, (r + 1) * (k + 1) + i, (r + 1) * (k + 1) + i + 1; F += [[b, a, c], [b, c, d]]; FU += [[y, x, z], [y, z, w]]
  return Peca(V, np.array(F), U, np.array(FU), W, np.full(len(F), G))
def caixa(cx, ex, ey, ez, W, G, bisel=.25, uv=(0, 0, 1, 1)):  # placa de cantos macios: bolso, fivela, etiqueta
  P, F, U = [], [], []; n = 6; g = np.linspace(-1, 1, n)
  for a in g:
    for b in g: r = max(abs(a), abs(b)); h = 1 - bisel * max(0, (r - .55) / .45) ** 2; P.append(cx + ex * a + ey * b + ez * (h if r < .999 else 0)); U.append([uv[0] + uv[2] * (a + 1) / 2, uv[1] + uv[3] * (b + 1) / 2])
  for i in range(n - 1):
    for j in range(n - 1): a = i * n + j; F += [[a, a + n, a + n + 1], [a, a + n + 1, a + 1]]
  F = np.array(F); P = np.array(P); N = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]).sum(0)
  if N @ ez < 0: F = F[:, ::-1]
  return Peca(P, F, np.array(U), F.copy(), np.tile(W, (len(P), 1)), np.full(len(F), G))
def tubo(P, r, W, G, lados=6, uv=(0, 0, 1, 1), fecha=False):
  P = np.array(P, float); n = len(P); T = np.gradient(P, axis=0) if not fecha else np.roll(P, -1, 0) - np.roll(P, 1, 0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12; R = np.broadcast_to(r, n); u = np.cross(T[0], [0, 1, .3]); V, F, U = [], [], []
  for i in range(n):
    u = u - T[i] * (u @ T[i]); u /= np.linalg.norm(u); w = np.cross(T[i], u)
    for a in np.arange(lados) / lados * 2 * math.pi: V.append(P[i] + (u * math.cos(a) + w * math.sin(a)) * R[i]); U.append([uv[0] + uv[2] * i / n, uv[1] + uv[3] * a / 6.3])
  for i in range(n if fecha else n - 1):
    for j in range(lados): a, b = i * lados + j, i * lados + (j + 1) % lados; c, d = (a + lados) % len(V), (b + lados) % len(V); F += [[a, b, c], [b, d, c]]
  W = np.array(W); return Peca(np.array(V), np.array(F), np.array(U), np.array(F), np.tile(W, (len(V), 1)) if W.ndim == 1 else np.repeat(W, lados, 0), np.full(len(F), G))
# ---------- pintura ----------
def mapa(p, L):  # posição, normal e grupo de cada ponto da textura
  P = np.zeros((L, L, 3)); N = np.zeros((L, L, 3)); M = np.zeros((L, L), bool); G = np.zeros((L, L), int); nn = p.N(); uv = p.UV[p.FU] * L
  for t in range(len(p.F)):
    a, b, c = uv[t]; x0, y0 = np.floor(uv[t].min(0) - 1).astype(int).clip(0, L - 1); x1, y1 = np.ceil(uv[t].max(0) + 1).astype(int).clip(0, L - 1); d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if abs(d) < 1e-9 or x1 <= x0 or y1 <= y0: continue
    X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); w1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; w2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d; w0 = 1 - w1 - w2; e = -.02; m = (w0 >= e) & (w1 >= e) & (w2 >= e)
    if not m.any(): continue
    w = np.stack([w0[m], w1[m], w2[m]], 1); yy, xx = (np.nonzero(m)[0] + y0, np.nonzero(m)[1] + x0); P[yy, xx] = w @ p.V[p.F[t]]; N[yy, xx] = w @ nn[p.F[t]]; M[yy, xx] = True; G[yy, xx] = p.G[t]
  return P, N, M, G
def espalha(A, M, n=12):  # estende a cor para fora das ilhas: sem risco nas costuras
  A, M = A.astype(float).copy(), M.copy()
  for _ in range(n):
    S = np.zeros_like(A); C = np.zeros(M.shape)
    for d, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1)): m = np.roll(M, d, ax); S += np.roll(A, d, ax) * m[..., None]; C += m
    q = ~M & (C > 0); A[q] = S[q] / C[q][:, None]; M |= q
  A[~M] = A[M].mean(0) if M.any() else 0; return A
def grava(A, q=82, fmt='WEBP'): b = io.BytesIO(); Image.fromarray((np.clip(A, 0, 1)[::-1] * 255 + .5).astype('u1')).save(b, fmt, quality=q, method=6); return b.getvalue()
def ruido(P, esc, sem=0):  # ruído suave em três dimensões
  r = np.random.default_rng(sem); T = r.random((32, 32, 32)); q = P * esc; i = np.floor(q).astype(int); f = q - i; f = f * f * (3 - 2 * f); s = 0
  for a in (0, 1):
    for b in (0, 1):
      for c in (0, 1): s = s + T[(i[..., 0] + a) % 32, (i[..., 1] + b) % 32, (i[..., 2] + c) % 32] * np.where(a, f[..., 0], 1 - f[..., 0]) * np.where(b, f[..., 1], 1 - f[..., 1]) * np.where(c, f[..., 2], 1 - f[..., 2])
  return s
def relevo(H, P, M, base=None, k=1):  # altura em metros -> mapa de relevo somado ao de origem
  def g(ax): d = np.roll(H, -1, ax) - np.roll(H, 1, ax); l = np.linalg.norm(np.roll(P, -1, ax) - np.roll(P, 1, ax), axis=-1); ok = M & np.roll(M, 1, ax) & np.roll(M, -1, ax) & (l < .03); return np.where(ok, d / np.maximum(l, 1e-4), 0)
  n = np.stack([-g(1) * k, -g(0) * k, np.ones_like(H)], -1)
  if base is not None: b = base * 2 - 1; n[..., 0] += b[..., 0] / np.maximum(b[..., 2], .2); n[..., 1] += b[..., 1] / np.maximum(b[..., 2], .2)
  return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5
def imagem(f, L): return np.asarray(Image.open(f).convert('RGB').resize((L, L), Image.LANCZOS))[::-1] / 255.
