# Veste as peças escolhidas do GarmentCodeData (ETH Zurich, CC BY 4.0) nos dois corpos da NH: registro do corpo, redução, folga, caimento, pesos e pintura própria.
# Uso: python3 -I acervo.py <ara3d-data/package/assets> <saida> <pasta com as peças rand_*> <registro.npz> [peça ...] [m|f]
# O registro sai de registro.py. Precisa do pacote meshoptimizer (MESHOPT=<pasta>, se não estiver instalado).
import sys, os, glob; sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.environ.get('MESHOPT', '')]
ARGV = sys.argv[:]; PECAS_, REG_, RESTO_ = ARGV[3], ARGV[4], ARGV[5:]; sys.argv = ARGV[:3]
from roupas import *; import meshoptimizer as mo; from scipy.spatial import cKDTree; from tecidos import CATALOGO, pano
SIMPL = {'cima': 7600, 'calca': 7200, 'saia': 7000}
def le_ply(f):
  b = open(f, 'rb').read(); e = b.index(b'end_header\n') + 11; h = b[:e].decode(); n, m = [int(h.split(f'element {x} ')[1].split()[0]) for x in ('vertex', 'face')]; dt = [(p.split()[2], {'float': '<f4', 'double': '<f8'}[p.split()[1]]) for p in h.split('\n') if p.startswith('property') and 'list' not in p]
  v = np.frombuffer(b, np.dtype(dt), n, e); f_ = np.frombuffer(b, np.dtype([('n', 'u1'), ('i', '<i4', 3)]), m, e + v.nbytes); assert (f_['n'] == 3).all(); return np.stack([v[x] for x in 'xyz'], 1).astype(float) / 100, np.stack([v['s'], v['t']], 1).astype(float), f_['i'].astype(int)
def solda(V): _, a, i = np.unique(V.round(6), axis=0, return_index=True, return_inverse=True); o = np.argsort(a); r = np.empty(len(o), int); r[o] = np.arange(len(o)); return a[o], r[i.ravel()]  # pontos iguais viram um, na ordem do arquivo (a mesma da lista de moldes)
def traz(ident, tipo):  # peça original -> Peca reduzida, com o nome do molde de cada triângulo e as costuras
  f = glob.glob(f'{PECAS_}/**/{ident}_sim.ply', recursive=True)[0]; V, T, F = le_ply(f); seg = open(f.replace('_sim.ply', '_sim_segmentation.txt')).read().split('\n'); a, r = solda(V); rot = np.array([x if not x.startswith('stitch') else '' for x in seg[:len(a)]])[r]
  from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; n, il = connected_components(coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), (len(V),) * 2), False); nomes = []
  for i in range(n): x = [y for y in rot[il == i] if y]; u, c = np.unique(x, return_counts=True) if x else (['?'], [1]); nomes.append(str(u[np.argmax(c)]))
  alvo = SIMPL[tipo] * 3; d = np.zeros(F.size, 'u4'); k = mo.simplify(d, F.astype('u4').ravel(), V.astype('f4'), target_index_count=alvo, target_error=.02) if F.size > alvo else 0; F2 = (d[:k].reshape(-1, 3) if k else F).astype(int)
  p = Peca(V[a], r[F2], T.copy(), F2.copy(), np.zeros((len(a), 22)), il[F2[:, 0]] + 20); p.G0 = nomes; p = tira_nulos(p); p.limpa(); return p
def tira_nulos(p): m = (p.F[:, 0] != p.F[:, 1]) & (p.F[:, 1] != p.F[:, 2]) & (p.F[:, 2] != p.F[:, 0]); p.F, p.FU, p.G = p.F[m], p.FU[m], p.G[m]; return p
def leva(a, X, R):  # do corpo neutro para o nosso: cada ponto acompanha a pele mais próxima, com giro e sem mudar a folga
  Y = R['y_' + a.sexo]; V = a.c.V[R['i_' + a.sexo]]; mm = a.c.W[R['i_' + a.sexo]]; ok = mm[:, [OSSOS.index(x) for x in ('LeftHand', 'RightHand')]].sum(1) < .3; ok &= mm[:, OSSOS.index('Head')] < .5; Y, V = Y[ok], V[ok]; t = cKDTree(Y); _, nb = t.query(Y, 120)
  cy, cv = Y[nb].mean(1), V[nb].mean(1); H = np.einsum('nki,nkj->nij', Y[nb] - cy[:, None], V[nb] - cv[:, None]); U, S, Wt = np.linalg.svd(H); D = np.tile(np.eye(3), (len(Y), 1, 1)); D[:, 2, 2] = np.sign(np.linalg.det(np.einsum('nij,njk->nik', U, Wt))); Rn = np.einsum('nji,njk,nkl->nil', Wt, D, U.transpose(0, 2, 1))
  d, i = t.query(X, 60); w = 1 / (d ** 2 + .0004 + .15 * d[:, :1] ** 2) ** 1.5; w /= w.sum(1, keepdims=True); Z = V[i] + np.einsum('nkij,nkj->nki', Rn[i], X[:, None] - Y[i]); return (Z * w[..., None]).sum(1)
def alisa(p, k, fixa):  # alisa só na direção do pano: a estampa não escorrega
  D = p.media(p.V, 1, k, fixa) - p.V; n = p.N(); return p.V + n * (D * n).sum(1, keepdims=True)
def pousa(p, T, folga, voltas, k, fixa):
  for _ in range(voltas): p.V = afasta(alisa(p, k, fixa), T, folga)
def encosta(p, T, maximo, k):  # cós: o pano não fica longe da cintura
  for i in np.nonzero(k > .01)[0]:
    q, n, _, d = T.find_nearest(Vector(p.V[i]), .2)
    if q is not None and d > maximo: p.V[i] += (np.array(q) - p.V[i]) * (1 - maximo / d) * k[i]
def por_ponto(p, teste): q = np.array([teste(p.G0[g - 20]) for g in p.G]); m = np.zeros(len(p.V), bool); m[p.F[q].ravel()] = True; return m
def pesos(a, p, tipo):  # pele mais próxima, só da parte do corpo que aquele molde cobre
  W = a.B.W; ix = lambda *n: [OSSOS.index(x) for x in n]; br = W[:, ix('LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand')].sum(1); mao = W[:, ix('LeftHand', 'RightHand')].sum(1); esq = W[:, ix('LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase')].sum(1); dr = W[:, ix('RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase')].sum(1)
  e = np.array([1, 1 if tipo == 'cima' else 3, 1])  # na saia e na calça vale a pele da mesma altura
  def busca(P, m): t = cKDTree(a.B.V[m] * e); d, i = t.query(P * e, 8); w = 1 / (d ** 2 + 1e-4); w /= w.sum(1, keepdims=True); return (W[m][i] * w[..., None]).sum(1)
  if tipo == 'cima':
    mg = por_ponto(p, lambda n: 'sleeve' in n or 'sl_' in n); R = np.zeros((len(p.V), 22)); R[~mg] = busca(p.V[~mg], br < .55)
    if mg.any(): R[mg] = busca(p.V[mg], (br > .25) & (mao < .5))
    return p.media(R, 5, .5)
  R = np.zeros((len(p.V), 22)); L = p.V[:, 0] > 0
  if tipo == 'calca':  # o lado vem do molde, não da posição: a barra larga cruza o meio do corpo
    lado = lambda t: por_ponto(p, lambda n: n.endswith('_' + t) or f'pant_{t}_' in n); l, r = lado('l'), lado('r'); um = l ^ r; sl = p.V[l & um, 0].mean() > p.V[r & um, 0].mean() if (l & um).any() and (r & um).any() else True; L = np.where(um, l == sl, L)
  for lado, m in ((L, dr < .3), (~L, esq < .3)): R[lado] = busca(p.V[lado], m & (br < .3))
  if tipo == 'calca': return p.media(R, 4, .5)
  c = 1 - suave(abs(p.V[:, 0]), .0, .055 * a.h); E = np.zeros_like(R); E[~L] = busca(p.V[~L], (dr < .3) & (br < .3)); E[L] = busca(p.V[L], (esq < .3) & (br < .3)); R = R * (1 - c[:, None] * .5) + E * c[:, None] * .5; return p.media(R, 4, .5)
def desdobra(p, T, fora, voltas=14):  # pano dobrado sobre ele mesmo perto do corpo vira risco: alisa até o avesso sumir
  for _ in range(voltas):
    C = p.V[p.F].mean(1); n = np.cross(p.V[p.F[:, 1]] - p.V[p.F[:, 0]], p.V[p.F[:, 2]] - p.V[p.F[:, 0]]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; ruim = np.zeros(len(C), bool)
    for i, c in enumerate(C): q, m, _, d = T.find_nearest(Vector(c), .05); ruim[i] = q is not None and n[i] @ np.array(m) < .15
    ruim &= ~fora
    if not ruim.any(): break
    v = np.zeros(len(p.V), bool); v[p.F[ruim].ravel()] = True; v[p.F[v[p.F].any(1)].ravel()] = True; p.V += (p.media(p.V, 1, .7) - p.V) * v[:, None]
def endireita(p, e, n=6):  # a linha da costura corre lisa
  g = np.bincount(e.ravel(), minlength=len(p.V)); k = (g == 2)[:, None]
  for _ in range(n): M = np.zeros_like(p.V); np.add.at(M, e[:, 0], p.V[e[:, 1]]); np.add.at(M, e[:, 1], p.V[e[:, 0]]); p.V = np.where(k, p.V + (M / 2 - p.V) * .5, p.V)
def costuras(p, linha=False):  # pontos ao longo das costuras (pence não conta) e das bordas
  e = np.concatenate([p.F[:, [0, 1]], p.F[:, [1, 2]], p.F[:, [2, 0]]]); u = np.concatenate([p.FU[:, [0, 1]], p.FU[:, [1, 2]], p.FU[:, [2, 0]]]); o = e[:, 0] > e[:, 1]; e[o] = e[o][:, ::-1]; u[o] = u[o][:, ::-1]; ch, i, c = np.unique(e, axis=0, return_inverse=True, return_counts=True); i = i.ravel(); pr = np.full((len(ch), 2, 2), -1)
  for k in range(len(e)): pr[i[k], 0 if pr[i[k], 0, 0] < 0 else 1] = u[k]
  mg = np.zeros(len(p.UV), int); mg[p.FU.ravel()] = np.repeat(p.G, 3); dif = (c > 1) & (mg[pr[:, 0, 0]] != mg[pr[:, 1, 0]]); b = c == 1
  if linha: return ch[dif]
  f = lambda m: (p.V[ch[m]][:, 0, None] * (1 - np.linspace(0, 1, 6))[None, :, None] + p.V[ch[m]][:, 1, None] * np.linspace(0, 1, 6)[None, :, None]).reshape(-1, 3); return f(dif), f(b)
def quadro(p):  # uv de cada molde em metros, de pé, com a altura batendo com a da roupa
  U = np.zeros_like(p.UV); e = p.F[:, [0, 1]]; l = np.linalg.norm(p.V[e[:, 0]] - p.V[e[:, 1]], axis=1); D = p.UV[p.FU[:, 0]] - p.UV[p.FU[:, 1]]; w = np.ones(len(l))
  for _ in range(6): s = np.linalg.lstsq((D ** 2) * w[:, None], l ** 2 * w, rcond=None)[0]; w = 1 / (1e-5 + abs(D ** 2 @ s - l ** 2))  # o atlas não guarda a proporção: uma escala para cada lado
  k = np.sqrt(np.maximum(s, 1e-6))
  for g in np.unique(p.G):
    m = p.G == g; u = p.FU[m].ravel(); v = p.F[m].ravel(); q = p.UV[u] * k; y = p.V[v, 1]; A = np.c_[q, np.ones(len(q))]; s = np.linalg.lstsq(A, y, rcond=None)[0][:2]; n = np.linalg.norm(s); s = s / n if n > .15 else np.array([0, 1.]); R = np.array([[s[1], -s[0]], [s[0], s[1]]]); z = q @ R.T; z += [p.V[v, 0].mean() - z[:, 0].mean(), y.mean() - z[:, 1].mean()]; U[u] = z
  return U
def veste(a, nome, tipo, ident, op, R):
  p = traz(ident, tipo); G0 = p.G0; p.V = leva(a, p.V, R); baixo = tipo != 'cima'; fl = op.get('folga', .008 if baixo else .010)
  def folga(): y = p.V[:, 1]; return np.full(len(y), fl) if baixo else fl + .012 * suave(a.cin + .24 * a.h - y, 0, .05)
  bd = np.zeros(len(p.V), bool); bd[[i for l in p.bordas() for i in l]] = True
  pousa(p, a.T, folga(), 5, .25, bd)
  if op.get('sim', 14):  # o pano assenta de novo no corpo novo; cós e gola ficam
    y = p.V[:, 1]; topo = y.max(); pr = suave(y, topo - .07, topo - .03) if baixo else suave(y, topo - .10, topo - .04); tecido(p, a.B, op.get('sim', 14), .2, op.get('dobra', .5), 16, pr, dist=.005); p.G0 = G0
  S, _ = costuras(p); ct = (1 - suave(cKDTree(S).query(p.V)[0], .012, .025)) * ~bd
  for _ in range(4): p.V += (p.media(p.V, 1, .6, bd) - p.V) * ct[:, None]  # dobras presas na costura abrem
  desdobra(p, a.T, np.array(['collar' in G0[g - 20] or 'hood' in G0[g - 20] for g in p.G])); endireita(p, costuras(p, True))
  if baixo: y = p.V[:, 1]; encosta(p, a.T, .010, suave(y, np.median(y[bd & (y > a.cin - .05)]) - .07, np.median(y[bd & (y > a.cin - .05)]) - .03))
  pousa(p, a.T, folga(), 4, .3, bd); p.V = afasta(p.V, a.T, folga()); p.W = pesos(a, p, tipo); p.reta(3); p.V = afasta(p.V, a.T, folga() * .9); return p
def faz(nome, sexo, L=1024):
  tipo, ident, estilo, op = [CATALOGO[nome][k] for k in ('tipo', 'id', 'pano', 'op')]; a = Ateliê(sexo); p = veste(a, nome, tipo, ident, op, np.load(REG_)); G0 = p.G0; S, B = costuras(p); Q = quadro(p); p.barra(.003, .012); Q = np.concatenate([Q, np.zeros((len(p.UV) - len(Q), 2))]); d = (p.F.ravel(), p.FU.ravel())
  P, N, M, G = mapa(p, L); q = Peca(np.c_[Q, np.zeros(len(Q))], p.FU, p.UV, p.FU, p.W, p.G); q.N = lambda: q.V; m0 = q.G != 9; q.F, q.FU, q.G = q.F[m0], q.FU[m0], q.G[m0]; U, _, _, GU = mapa(q, L); dist = lambda X: np.where(M, cKDTree(X).query(P.reshape(-1, 3))[0].reshape(M.shape), 1.) if len(X) else np.ones(M.shape)
  c, r, m, h = pano(estilo, a, P, N, M, GU, U[..., :2], dist(S), dist(B), G0, op); cor = espalha(sr(np.clip(c, 0, 1)), M); nm = espalha(relevo(h, P, M), M); orm = espalha(np.stack([np.ones_like(h), np.broadcast_to(r, h.shape), np.broadcast_to(m, h.shape)], -1), M, 4)
  u, F = separa(p.F, p.FU); n = p.N(); mat = {'cor': grava(cor, 84), 'normal': grava(nm, 78), 'orm': grava(orm[::2, ::2], 70), 'dupla': True}; W = p.W / p.W.sum(1, keepdims=True); hid = esconde(a, p, False, tipo == 'cima' and por_manga(G0), {'saia': .28, 'calca': .14}.get(tipo, .07), 3 if tipo == 'saia' else 2); ex = {'peca': nome, 'corpo': sexo, 'tipo': tipo, 'manga': int(por_manga(G0)), 'esconde': base64.b64encode(np.packbits(hid, bitorder='little').tobytes()).decode()}
  glb(f'{SAIDA}/{nome}.{sexo}.glb', [dict(nome=nome, V=p.V[u[:, 0]], N=n[u[:, 0]], UV=p.UV[u[:, 1]], F=F, W=W[u[:, 0]], mat=mat)], a.c.J, ex); print(nome, sexo, len(F), 'triângulos', os.path.getsize(f'{SAIDA}/{nome}.{sexo}.glb') >> 10, 'KB', 'esconde', int(hid.sum()), sorted(set(G0)), flush=True)
def por_manga(G0): return any('sleeve' in n or 'sl_' in n for n in G0)
if __name__ == '__main__':
  sx = [x for x in RESTO_ if x in 'mf'] or ['m', 'f']
  for n in [x for x in RESTO_ if x not in 'mf'] or list(CATALOGO):
    for s in sx: faz(n, s)
