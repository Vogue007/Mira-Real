# Mede se a pele visível atravessa a roupa nos movimentos. Uso: python3 -I medir.py <pasta glb bruta> <poses.json> <saida.json>
import sys, os, json, struct; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from costura import *
import base64
def le(f):
  b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); o = 28 + n; T = {5126: 'f4', 5125: 'u4', 5121: 'u1'}; K = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
  def a(i): x = g['accessors'][i]; v = g['bufferViews'][x['bufferView']]; r = np.frombuffer(b, T[x['componentType']], x['count'] * K[x['type']], o + v['byteOffset']); return r.reshape(-1, K[x['type']]) if K[x['type']] > 1 else r
  p = g['meshes'][0]['primitives'][0]; at = p['attributes']; return dict(V=a(at['POSITION']).astype(float), J=a(at['JOINTS_0']).astype(int), W=a(at['WEIGHTS_0']).astype(float), F=a(p['indices']).reshape(-1, 3).astype(int), ex=g['scenes'][0].get('extras', {}))
pasta, poses, saida = sys.argv[1:4]; PO = json.load(open(poses)); R = {}
def pele(m, M): h = np.concatenate([m['V'], np.ones((len(m['V']), 1))], 1); return np.einsum('ijkl,il,ij->ik', M[m['J']][:, :, :3], h, m['W'])
ONDE = ['x'] if os.environ.get('ONDE') else []
def furo(T0, P0, N0, folga=.06): return np.array([i for i, (v, n) in enumerate(zip(P0, N0)) if T0.ray_cast(Vector(v + n * .0005), Vector(n), folga)[0] is not None], int)
def mede(p, q, ids, poses):  # dos pontos de q cobertos por p em repouso, quantos passam para fora dela em cada movimento
  r = {}; F = q['F']
  for mov, qs in poses.items():
    fora, tot, prof = 0, 0, []
    for M in qs:
      M = np.array(M); G = pele(p, M); B = pele(q, M); N = normais(B, F); T = arvore(G, p['F']); tot += len(ids)
      for i in ids:
        a, _, _, d = T.ray_cast(Vector(B[i] - N[i] * .0005), Vector(-N[i]), .03)
        if a is not None and d > .0015 and T.ray_cast(Vector(B[i] + N[i] * .0005), Vector(N[i]), .05)[0] is None: fora += 1; prof.append(d); ONDE and ONDE.append((mov, int(i)))
    r[mov] = {'pct': round(100 * fora / max(tot, 1), 2), 'mm': round(float(np.percentile(prof, 90)) * 1000, 1) if prof else 0}
  return r
so = sys.argv[4] if len(sys.argv) > 4 else 'mf'
for s in so:
  C = le(f'{pasta}/corpo.{s}.glb'); G = {}
  for f in sorted(os.listdir(pasta)):
    if f.endswith(f'.{s}.glb') and not f.startswith('corpo'): p = le(f'{pasta}/{f}'); G[p['ex']['peca']] = p
  NC = normais(C['V'], C['F'])
  for n, p in G.items():
    # peça de cima é medida com a bermuda vestida
    hid = np.unpackbits(np.frombuffer(base64.b64decode(p['ex']['esconde']), 'u1'), bitorder='little')[:len(C['F']) // 2].astype(bool); cal = None if n.startswith(('calca', 'bermuda', 'tenis')) else G['bermuda-verde']['ex']['esconde']; hid = hid if cal is None else hid | np.unpackbits(np.frombuffer(base64.b64decode(cal), 'u1'), bitorder='little')[:len(hid)].astype(bool); vis = np.unique(C['F'][np.repeat(~hid, 2)]);mao = (C['W'][vis] * np.isin(C['J'][vis], [9, 17])).sum(1) > .3; vis = vis[~mao]; T = arvore(p['V'], p['F']); ids = vis[furo(T, C['V'][vis], NC[vis])]; r = mede(p, C, ids, PO[s]['poses']); cima = {}
    if n.split('-')[0] in ('jaqueta', 'camisa', 'camiseta', 'moletom'):
      for m, q in G.items():
        if n.split('-')[0] != m.split('-')[0] and m.split('-')[0] in ('calca', 'bermuda'): x = np.arange(len(q['V']))[::2]; x = x[furo(T, q['V'][x], normais(q['V'], q['F'])[x])]; cima[m] = mede(p, q, x, PO[s]['poses'])
    R.setdefault(n, {})[s] = {k: {'ok': bool(v['pct'] <= 2 and all(c[k]['pct'] <= 6 for c in cima.values())), 'pele_fora_pct': v['pct'], 'p90_mm': v['mm'], **({'calca_fora_pct': max(c[k]['pct'] for c in cima.values())} if cima else {})} for k, v in r.items()}; print(n, s, len(ids), {k: tuple(v.values()) for k, v in R[n][s].items()}, flush=True)
json.dump(R, open(saida, 'w'), ensure_ascii=False, indent=1)
