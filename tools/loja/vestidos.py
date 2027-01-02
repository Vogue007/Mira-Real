# Vestidos e blusas com decote: moldes do MakeHuman (CC0) ajustados aos dois corpos, com caimento, pesos, panos e estampas da NH.
# Vestido vale por blusa e saia juntas (extras.inteira): quem veste esconde a parte de baixo.
# Uso: MESHOPT=<pasta> python3 -I vestidos.py <ara3d-data/package/assets> <saida> [peça ...] [m|f]
import sys, os; MEUS_ = sys.argv[:]; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.argv = MEUS_[:3] + ["", ""]
from acervo import *; from tecidos import hx, CREME, BRANCO, CORAL, VERDE, MARINHO, VINHO, MOSTARDA, PETROL, CHUMBO, ROSA, LILAS, OURO, INDIGO, CEU, PRETO
RUBI = hx('7a0f1d'); ESMERALDA = hx('084534')
def molde(a, nome, limite=8200):
  q = a.c.proxy('outfit_' + nome); p = Peca(q['V'], q['F'], q['UV'], q['FU'], q['W'])
  if len(p.F) > limite: u, F = separa(p.F, p.FU); d = np.zeros(F.size, 'u4'); k = mo.simplify(d, F.astype('u4').ravel().copy(), p.V[u[:, 0]].astype('f4').copy(), target_index_count=limite * 3, target_error=.03); F = d[:k].reshape(-1, 3).astype(int); p = Peca(p.V, u[:, 0][F], p.UV, u[:, 1][F], p.W)
  p = tira_nulos(p); p.limpa(); e = np.concatenate([p.FU[:, [0, 1]], p.FU[:, [1, 2]]]); from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; n, l = connected_components(coo_matrix((np.ones(len(e)), e.T), (len(p.UV),) * 2), False); g = l[p.FU[:, 0]]; p.G = g + 20; p.G0 = []
  mg = a.manga(p.V)
  for i in range(n): v = p.F[g == i]; p.G0.append(('sleeve_' if len(v) and mg[v].mean() > .8 else 'p_') + str(i))
  return p
def limpa_g(p, G0): p.G0 = G0; return p
def fecha_cintura(a, p):  # blusa e saia do molde se cobrem dois centímetros na cintura: sem fresta quando a pessoa se mexe
  for l in p.bordas():
    X = p.V[l]; y = X[:, 1].mean()
    if not (a.cin < y < a.cin + .27 * a.h and np.ptp(X[:, 0]) > .18 and abs(X[:, 0].mean()) < .03): continue
    f = np.isin(p.F, l).any(1); s = np.sign(y - p.V[p.F[f]].mean((0, 1))[1]); p.V[l] += [0, .020 * s, 0]
def ajusta(a, p, op, tipo='vestido'):  # solta do corpo, assenta a saia e refaz os pesos
  G0 = p.G0; fl = op.get('folga', .010 if por_manga(G0) else .007); fecha_cintura(a, p); cs = a.cin + .05 * a.h; bd = np.zeros(len(p.V), bool); bd[[i for l in p.bordas() for i in l]] = True; solto = .012 * (tipo == 'cima'); fl += .002 * (a.sexo == 'm' and por_manga(G0)); fol = lambda: fl + .004 * suave(cs - p.V[:, 1], 0, .1) + solto * suave(a.cin + .24 * a.h - p.V[:, 1], 0, .08) * ~a.manga(p.V); pousa(p, a.T, fol(), 4, .2, bd)
  if op.get('sobe'): p.V[:, 1] += op['sobe'] * suave(p.V[:, 1], a.cin + .15, a.cin + .25)
  if op.get('chao'): p.V[:, 1] = np.maximum(p.V[:, 1], op['chao'])
  if op.get('sim', 20): pr = suave(p.V[:, 1], cs - .03, cs + .05); tecido(p, a.B, op.get('sim', 20), .2, op.get('dobra', .6), 18, pr, dist=.005); p.G0 = G0
  pousa(p, a.T, fol(), 2, .2, bd)
  for c in op.get('corta', ()): p.corta(lambda V: c(a, V)); p.G0 = G0
  p.reta(op.get('reta', 5)); p.V = afasta(p.V, a.T, fol() * .9)
  W1 = pesos(a, p, 'cima'); k = suave(cs + .02 - p.V[:, 1], 0, .09)[:, None]; W = W1
  if (k > 0).any(): W = W1 * (1 - k) + pesos(a, p, 'saia') * k
  p.W = p.media(W, 3, .5); return p
V_ = lambda fundo, larg: (lambda a, V: np.where((V[:, 2] > .0) & (abs(V[:, 0]) < .3), np.maximum(abs(V[:, 0]) - larg * a.h * suave(V[:, 1], a.neck - fundo * a.h, a.neck - .01 * a.h) ** .8, (a.neck - fundo * a.h) - V[:, 1]), 1.))  # decote em V: fundo abaixo do pescoço e largura em cima
ate = lambda y: (lambda a, V: np.where(a.manga(V), 1., V[:, 1] - (a.cin + y * a.h)))  # barra da blusa
def v(tipo, molde_, nome, preco, pano_, **op): return dict(tipo=tipo, molde=molde_, nome=nome, preco=preco, pano=pano_, op=op)
VESTIDOS = {
  'vestido-frente-unica-rubi': v('vestido', 'toigo_halter_dress_midi', 'Vestido frente única rubi', 5, 'cetim', cores=[RUBI], fosco=.16),
  'vestido-frente-unica-hibisco': v('vestido', 'toigo_halter_dress_midi', 'Vestido frente única hibisco', 5, 'estampa', des='hibisco', tam=.42),
  'vestido-recortes-preto': v('vestido', 'toigo_cut_out_dress', 'Vestido preto com recortes', 4, 'malha', cores=[PRETO], sim=0),
  'vestido-festa-dourado': v('vestido', 'toigo_cut_out_dress', 'Vestido de festa dourado', 6, 'paete', cores=[OURO], sim=0),
  'vestido-coracao-florido': v('vestido', 'toigo_bodice_dress_with_lace_ruffle_skirt', 'Vestido decote coração florido', 5, 'estampa', des='florzinha', tam=.3),
  'vestido-coracao-bolinhas': v('vestido', 'toigo_bodice_dress_with_lace_ruffle_skirt', 'Vestido decote coração de bolinhas', 5, 'pois', cores=[RUBI, CREME], r=.005, w=.03),
  'vestido-ombro-folhagem': v('vestido', 'toigo_strapless_ruffle_top_dress', 'Vestido ombro a ombro folhagem', 5, 'estampa', des='folhagem', tam=.42),
  'vestido-camadas-branco': v('vestido', 'toigo_dress_with_tiered_skirt', 'Vestido branco de camadas', 6, 'linho', cores=[BRANCO], dobra=.9, sim=8),
  'vestido-sereia-esmeralda': v('vestido', 'toigo_halter_dress_with_fluted_skirt', 'Vestido longo esmeralda', 7, 'cetim', cores=[ESMERALDA], fosco=.16, sereia=1, dobra=.9, sim=8),
  'vestido-sereia-noite': v('vestido', 'toigo_halter_dress_with_fluted_skirt', 'Vestido longo noite', 7, 'paete', cores=[hx('20222c')], sereia=1, dobra=.9, sim=8),
  'corselet-preto': v('cima', 'toigo_bodice_dress_with_lace_ruffle_skirt', 'Corselet preto', 3, 'couro', cores=[PRETO], vivo=OURO, sim=0, corta=(ate(.135),)),
  'corselet-rosa': v('cima', 'toigo_bodice_dress_with_lace_ruffle_skirt', 'Corselet rosa', 3, 'cetim', cores=[ROSA * .8], fosco=.18, sim=0, corta=(ate(.135),)),
  'blusa-ombro-a-ombro-coral': v('cima', 'toigo_strapless_ruffle_top_dress', 'Blusa ombro a ombro coral', 3, 'linho', cores=[CORAL], sobe=.014, sim=0, corta=(ate(.10),)),
  'top-frente-unica-petroleo': v('cima', 'toigo_halter_dress_midi', 'Top frente única petróleo', 3, 'cetim', cores=[PETROL], fosco=.14, sim=0, corta=(ate(.115),)),
  'body-decote-v-preto': v('cima', 'toigo_cut_out_dress', 'Blusa decote V manga longa', 3, 'malha', cores=[PRETO], sim=0, corta=(V_(.20, .085), ate(.235))),
  'camiseta-decote-v-branca': v('cima', 'female_casualsuit02', 'Camiseta decote V branca', 2, 'malha', cores=[BRANCO], sim=0, corta=(V_(.17, .09), ate(.05)), so=lambda a, p: p.V[:, 1].mean() > a.cin + .1, emb=[(0, .22, .15, False)]),
  'camiseta-decote-v-listrada': v('cima', 'female_casualsuit02', 'Camiseta decote V listrada', 2, 'listra', cores=[CREME, MARINHO], w=.03, cheio=.45, sim=0, corta=(V_(.17, .09), ate(.05)), so=lambda a, p: p.V[:, 1].mean() > a.cin + .1),
}
def pedaco(a, p, teste):  # fica só com a parte do molde que interessa (a blusa de um conjunto)
  from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; G0 = p.G0; e, _ = p.arestas(); n, l = connected_components(coo_matrix((np.ones(len(e)), e.T), (len(p.V),) * 2), False); m = np.zeros(len(p.F), bool)
  for i in range(n): k = l[p.F[:, 0]] == i; m |= k & (k.sum() > 30 and teste(a, p.copia().so(k)))
  p.so(m); p.G0 = G0; return p
def faz_v(nome, sexo, L=1024):
  d = VESTIDOS[nome]; op = d['op']; a = Ateliê(sexo); p = molde(a, d['molde']); tipo = d['tipo']
  if 'so' in op: p = pedaco(a, p, op['so'])
  if op.get('sereia'):  # cauda recolhida: dá para andar e dançar
    y = p.V[:, 1]; k = suave(a.joe - .02 - y, 0, .3); r = np.hypot(p.V[:, 0], p.V[:, 2]); lim = .20 + .09 * k; f = np.where(r > lim, (lim + (r - lim) * .22) / np.maximum(r, 1e-6), 1); p.V[:, [0, 2]] *= f[:, None]; p.V[:, 1] = np.maximum(y, 0) * .955 + .045 * (1 - suave(y, 0, a.joe)) + y * .045 * suave(y, 0, a.joe)
  p = ajusta(a, p, op, tipo); G0 = p.G0; mg = por_manga(G0); S, B = costuras(p); Q = quadro(p); p.barra(.0025, .010); Q = np.concatenate([Q, np.zeros((len(p.UV) - len(Q), 2))])
  P, N, M, G = mapa(p, L); q = Peca(np.c_[Q, np.zeros(len(Q))], p.FU, p.UV, p.FU, p.W, p.G); q.N = lambda: q.V; m0 = q.G != 9; q.F, q.FU, q.G = q.F[m0], q.FU[m0], q.G[m0]; U, _, _, GU = mapa(q, L); dist = lambda X: np.where(M, cKDTree(X).query(P.reshape(-1, 3))[0].reshape(M.shape), 1.) if len(X) else np.ones(M.shape)
  c, r, m, h = pano(d['pano'], a, P, N, M, GU, U[..., :2], dist(S), dist(B), G0, op); r = r + op.get('fosco', 0) * (m < .3); cor = espalha(sr(np.clip(c, 0, 1)), M); nm = espalha(relevo(h, P, M), M); orm = espalha(np.stack([np.ones_like(h), np.broadcast_to(r, h.shape), np.broadcast_to(m, h.shape)], -1), M, 4)
  u, F = separa(p.F, p.FU); n = p.N(); mat = {'cor': grava(cor, 84), 'normal': grava(nm, 78), 'orm': grava(orm[::2, ::2], 70), 'dupla': True}; W = p.W / p.W.sum(1, keepdims=True); hid = esconde(a, p, False, mg, .28 if tipo == 'vestido' else .05, 2); ex = {'peca': nome, 'corpo': sexo, 'tipo': tipo, 'pano_tipo': d['pano'], 'manga': int(mg), **({'inteira': 1} if tipo == 'vestido' else {}), 'esconde': base64.b64encode(np.packbits(hid, bitorder='little').tobytes()).decode()}
  glb(f'{SAIDA}/{nome}.{sexo}.glb', [dict(nome=nome, V=p.V[u[:, 0]], N=n[u[:, 0]], UV=p.UV[u[:, 1]], F=F, W=W[u[:, 0]], mat=mat)], a.c.J, ex); print(nome, sexo, len(F), 'triângulos', os.path.getsize(f'{SAIDA}/{nome}.{sexo}.glb') >> 10, 'KB', 'esconde', int(hid.sum()), flush=True)
if __name__ == '__main__':
  R_ = MEUS_[3:]; sx = [x for x in R_ if x in 'mf'] or ['m', 'f']
  for n in [x for x in R_ if x not in 'mf'] or list(VESTIDOS):
    for s in sx: faz_v(n, s)
