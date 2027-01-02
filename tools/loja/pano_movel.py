# Prepara o tecido que se mexe: uma malha pequena (cerca de 600 pontos) por peça, que o aparelho simula, e a ligação de cada ponto da roupa com ela.
# A jaqueta grafite fica de fora: tem camisa e gola por dentro, e as camadas se atravessariam.
# Uso: python3 -I pano_movel.py <pasta glb bruta> <saida> [peça ...]   (entra entre roupas.py/acervo.py e leve.mjs)
import sys, os, json, struct, base64; sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.environ.get('MESHOPT', '')]
import numpy as np, meshoptimizer as mo; from costura import arvore, normais, Vector, OSSOS; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; from scipy.spatial import cKDTree
T = {5126: 'f4', 5125: 'u4', 5121: 'u1', 5123: 'u2'}; K = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
# peso do pano: quanto cai, quanto balança e quanto guarda a forma
PANOS = {'mole': dict(forma=.010, dobra=.06, ar=.985), 'medio': dict(forma=.022, dobra=.16, ar=.978), 'firme': dict(forma=.05, dobra=.4, ar=.965)}
MOLE = {'cetim', 'estampa', 'pois', 'degrade', 'linho', 'calcadao'}; FIRME = {'jeans', 'couro', 'paete'}
def le(f):
  b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); return g, bytearray(b[28 + n:])
def ac(g, b, i): x = g['accessors'][i]; v = g['bufferViews'][x['bufferView']]; r = np.frombuffer(bytes(b[v['byteOffset']:v['byteOffset'] + v['byteLength']]), T[x['componentType']])[:x['count'] * K[x['type']]]; return r.reshape(-1, K[x['type']]) if K[x['type']] > 1 else r
def solda(V): u, a, i = np.unique(V.round(5), axis=0, return_index=True, return_inverse=True); return a, i.ravel()
def prepara(f, corpo, saida):
  g, b = le(f); p = g['meshes'][0]['primitives'][0]; A = p['attributes']; ex = g['scenes'][0].setdefault('extras', {}); nome = ex['peca']; V = ac(g, b, A['POSITION']).astype(float); J = ac(g, b, A['JOINTS_0']); W = ac(g, b, A['WEIGHTS_0']); F = ac(g, b, p['indices']).reshape(-1, 3).astype(int)
  tipo = ex.get('tipo') or ('cima' if nome.startswith(('jaqueta', 'cami', 'moletom')) else 'calca'); a, i = solda(V); S = V[a]; Q = i[F]; Q = Q[(Q[:, 0] != Q[:, 1]) & (Q[:, 1] != Q[:, 2]) & (Q[:, 2] != Q[:, 0])]
  n, l = connected_components(coo_matrix((np.ones(len(Q) * 2), (np.r_[Q[:, 0], Q[:, 1]], np.r_[Q[:, 1], Q[:, 2]])), (len(S),) * 2), False); c = np.bincount(l[Q[:, 0]], minlength=n); Q = Q[c[l[Q[:, 0]]] > 300]  # botão, corrente e bolso só acompanham
  d = np.zeros(Q.size, 'u4'); k = mo.simplify(d, Q.astype('u4').ravel().copy(), S.astype('f4').copy(), target_index_count=1150 * 3, target_error=.08); C = d[:k].reshape(-1, 3).astype(int); C = C[(C[:, 0] != C[:, 1]) & (C[:, 1] != C[:, 2]) & (C[:, 2] != C[:, 0])]; u, C = np.unique(C, return_inverse=True); C = C.reshape(-1, 3); X = S[u]; JJ, WW = J[a][u], W[a][u]
  # quanto cada ponto pode sair do lugar: nada onde a roupa encosta, mais onde sobra pano
  BT = corpo['T']; ds = np.array([BT.find_nearest(Vector(x), 1.)[3] for x in X]); y = X[:, 1]; cin = corpo['cin']; h = corpo['h']; s = lambda x, p, q: (lambda k: k * k * (3 - 2 * k))(np.clip((x - p) / (q - p), 0, 1))
  r = np.clip((ds - .016) * 1.5, 0, .10 if tipo == 'cima' else .12)
  if tipo == 'saia': r = np.maximum(r, s(cin - .02 * h - y, 0, .55 * h) * .34) * s(cin - .03 * h - y, 0, .12)
  elif tipo == 'vestido': r = np.maximum(np.minimum(r, .03), s(cin - .02 * h - y, 0, .55 * h) * (.10 if 'sereia' in nome else .14 if 'frente-unica' in nome else .30)) * np.maximum(s(cin - .03 * h - y, 0, .12), .0)
  elif tipo == 'calca': r *= s(cin - .02 * h - y, 0, .15)
  else: r *= 1 - s(y, corpo['neck'] - .14 * h, corpo['neck'] - .08 * h) * (abs(X[:, 0]) < .16 * h)
  e = np.unique(np.sort(np.concatenate([C[:, [0, 1]], C[:, [1, 2]], C[:, [2, 0]]]), 1), axis=0); gr = np.bincount(e.ravel(), minlength=len(X))
  for _ in range(3): m = np.zeros(len(X)); np.add.at(m, e[:, 0], r[e[:, 1]]); np.add.at(m, e[:, 1], r[e[:, 0]]); r = np.minimum(r * 1.15, r * .4 + .6 * m / np.maximum(gr, 1))
  den = lambda J, W: (lambda M: (np.add.at(M, (np.arange(len(J))[:, None], J), W), M)[1])(np.zeros((len(J), 22))); DW = den(J, W); CW = den(JJ, WW)[C].mean(1); VN = ac(g, b, A['NORMAL']).astype(float); CT = arvore(X, C); IW = np.zeros((len(V), 4), 'u2')
  for j, v in enumerate(V):
    L = CT.find_nearest_range(Vector(v), .035) or [CT.find_nearest(Vector(v))]; q, _, t, _ = min(L, key=lambda o: o[3] + .05 * np.abs(CW[o[2]] - DW[j]).sum() + .01 * (1 - np.array(o[1]) @ VN[j])); A0, B0, C0 = X[C[t]]; M = np.stack([B0 - A0, C0 - A0], 1); w = np.clip(np.linalg.lstsq(M, np.array(q) - A0, rcond=None)[0], 0, 1); w0 = max(0., 1 - w.sum()); z = np.array([w0, *w]); z /= z.sum(); IW[j] = [*C[t], int(round(z[0] * 255)) << 8 | min(255 - int(round(z[0] * 255)), int(round(z[1] * 255)))]
  try:
    from tecidos import CATALOGO; est = CATALOGO[nome]['pano'] if nome in CATALOGO else ex.get('pano_tipo', '')
  except ImportError: est = ''
  cl = 'mole' if est in MOLE or nome.startswith(('camisa-linho', 'camiseta')) else 'firme' if est in FIRME or nome.startswith(('jaqueta', 'calca-jeans', 'calca-cargo')) else 'medio'
  N = normais(X, C); bi = np.concatenate([(X * 10000).round().astype('<i2').tobytes(), ]) if 0 else (X * 10000).round().astype('<i2').tobytes() + (N * 127).round().astype('i1').tobytes() + JJ.astype('u1').tobytes() + (WW * 255).round().astype('u1').tobytes() + (np.clip(r, 0, .5) * 500).round().astype('u1').tobytes() + (np.clip(ds, 0, .5) * 500).round().astype('u1').tobytes()
  bi += b'\0' * (len(bi) % 2) + C.astype('<u2').tobytes(); ex['pano'] = dict(n=len(X), t=len(C), d=base64.b64encode(bi).decode(), **PANOS[cl]); b.extend(b'\0' * (-len(b) % 4)); g['bufferViews'].append(dict(buffer=0, byteOffset=len(b), byteLength=IW.nbytes, target=34962)); b.extend(IW.tobytes()); g['accessors'].append(dict(bufferView=len(g['bufferViews']) - 1, componentType=5123, count=len(V), type='VEC4')); A['_PANO'] = len(g['accessors']) - 1; b.extend(b'\0' * (-len(b) % 4)); g['buffers'][0]['byteLength'] = len(b)
  j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(saida, 'wb').write(struct.pack('<4sIII4s', b'glTF', 2, 28 + len(j) + len(b), len(j), b'JSON') + j + struct.pack('<I4s', len(b), b'BIN\0') + bytes(b)); print(os.path.basename(f), len(X), 'pontos', len(C), 'faces', 'soltos', int((r > .004).sum()), 'até %.0f mm' % (r.max() * 1e3), cl, flush=True)
def le_corpo(pasta, s):
  g, b = le(f'{pasta}/corpo.{s}.glb'); p = g['meshes'][0]['primitives'][0]; A = p['attributes']; V = ac(g, b, A['POSITION']).astype(float); J = ac(g, b, A['JOINTS_0']); W = ac(g, b, A['WEIGHTS_0']); F = ac(g, b, p['indices']).reshape(-1, 3).astype(int); ib = ac(g, b, g['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4); P = -ib[:, 3, :3]; ju = dict(zip(OSSOS, P)); dono = J[np.arange(len(V)), W.argmax(1)]; cap = []
  for n, o, q in (('UpLeg', 'Leg', 2), ('Leg', 'Foot', 2), ('Arm', 'ForeArm', 2), ('ForeArm', 'Hand', 2), ('Hips', 'Spine', 0), ('Spine1', 'Neck', 0)):
    x, z = (ju['Left' + n], ju['Left' + o]) if q else (ju[n], ju[o]); m = np.isin(dono, [OSSOS.index('Left' + n)] if q else [OSSOS.index(k) for k in (('Hips',) if n == 'Hips' else ('Spine1', 'Spine2', 'Spine'))]); d = z - x; t = (V[m] - x) @ d / (d @ d); r = np.linalg.norm(V[m] - x - np.clip(t, 0, 1)[:, None] * d, axis=1); f = lambda lo, hi: float(np.median(r[(t > lo) & (t < hi)])) if ((t > lo) & (t < hi)).any() else float(np.median(r)); cap.append([n, o, round(f(0, .35), 3), round(f(.65, 1), 3)])
  return dict(T=arvore(V, F), cin=ju['Hips'][1], neck=ju['Neck'][1], h=V[:, 1].max() / 1.757, cap=cap)
if __name__ == '__main__':
  pasta, saida, *so = sys.argv[1:]; os.makedirs(saida, exist_ok=True); CO = {s: le_corpo(pasta, s) for s in 'mf'}; [print(s, json.dumps(CO[s]['cap'])) for s in 'mf']
  for f in sorted(os.listdir(pasta)):
    n, s = f.rsplit('.', 2)[:2]
    if n != 'corpo' and not n.startswith(('tenis', 'scarpin', 'sandalia', 'rasteirinha', 'sapatilha', 'bota', 'jaqueta-grafite')) and (not so or n in so): prepara(f'{pasta}/{f}', CO[s], f'{saida}/{f}')
