# Mede se a pele visível atravessa a roupa nos movimentos. Uso: python3 -I medir.py <pasta glb bruta> <poses.json> <saida.json> [m|f] (SO=peça,peça mede só essas)
# Cada peça de cima é medida por cima de CALCAS; cada calça ou saia do acervo, por baixo de BLUSAS. O par do mesmo lote que não está na lista não foi medido.
import sys, os, json, struct; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from costura import *
import base64
def le(f):
  b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); o = 28 + n; T = {5126: 'f4', 5125: 'u4', 5121: 'u1'}; K = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
  def a(i): x = g['accessors'][i]; v = g['bufferViews'][x['bufferView']]; r = np.frombuffer(b, T[x['componentType']], x['count'] * K[x['type']], o + v['byteOffset']); return r.reshape(-1, K[x['type']]) if K[x['type']] > 1 else r
  p = g['meshes'][0]['primitives'][0]; at = p['attributes']; return dict(V=a(at['POSITION']).astype(float), J=a(at['JOINTS_0']).astype(int), W=a(at['WEIGHTS_0']).astype(float), F=a(p['indices']).reshape(-1, 3).astype(int), ex=g['scenes'][0].get('extras', {}))
def corpo_juntas(f): b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); x = g['accessors'][g['skins'][0]['inverseBindMatrices']]; v = g['bufferViews'][x['bufferView']]; return -np.frombuffer(b, 'f4', 22 * 16, 28 + n + v['byteOffset']).reshape(22, 4, 4)[:, 3, :3]
pasta, poses, saida = sys.argv[1:4]; PO = json.load(open(poses)); R = {}
def pele(m, M): h = np.concatenate([m['V'], np.ones((len(m['V']), 1))], 1); return np.einsum('ijkl,il,ij->ik', M[m['J']][:, :, :3], h, m['W'])
ONDE = ['x'] if os.environ.get('ONDE') else []
def salto(M, ju, g):  # o que o corpo faz no salto: pé desce g, dedos voltam para o chão
  M = np.array(M).copy(); c, s = np.cos(g), np.sin(g)
  for l in ('Left', 'Right'):
    f, t = OSSOS.index(l + 'Foot'), OSSOS.index(l + 'ToeBase'); d = ju[t] - ju[f]; e = np.array([d[2], 0, -d[0]]); e /= np.linalg.norm(e); K = np.array([[0, -e[2], e[1]], [e[2], 0, -e[0]], [-e[1], e[0], 0]]); R = np.eye(4); R[:3, :3] = np.eye(3) + s * K + (1 - c) * K @ K; T = lambda v: np.block([[np.eye(3), np.array(v)[:, None]], [np.zeros((1, 3)), np.ones((1, 1))]]); wf = M[f] @ T(ju[f]); rel = np.linalg.inv(wf) @ M[t] @ T(ju[t]); q = rel.copy(); q[:3, 3] = 0; M[f] = wf @ R @ T(-ju[f]); M[t] = wf @ R @ T(rel[:3, 3]) @ R.T @ q @ T(-ju[t])
  return M
def furo(T0, P0, N0, folga=.06): return np.array([i for i, (v, n) in enumerate(zip(P0, N0)) if T0.ray_cast(Vector(v + n * .0005), Vector(n), folga)[0] is not None], int)
def mede(p, q, ids, poses, ate=.03):  # dos pontos de q cobertos por p em repouso, quantos passam para fora dela em cada movimento
  r = {}; F = q['F']  # ate: no calçado só conta até 8 mm, porque mais fundo o raio já bate na sola do outro lado do pé
  for mov, qs in poses.items():
    fora, tot, prof = 0, 0, []
    for M in qs:
      M = np.array(M); G = pele(p, M); B = pele(q, M); N = normais(B, F); T = arvore(G, p['F']); tot += len(ids)
      for i in ids:
        a, _, _, d = T.ray_cast(Vector(B[i] - N[i] * .0005), Vector(-N[i]), ate)
        if a is not None and d > .0015 and T.ray_cast(Vector(B[i] + N[i] * .0005), Vector(N[i]), .05)[0] is None: fora += 1; prof.append(d); ONDE and ONDE.append((mov, int(i)))
    r[mov] = {'pct': round(100 * fora / max(tot, 1), 2), 'mm': round(float(np.percentile(prof, 90)) * 1000, 1) if prof else 0}
  return r
CALCAS = ('calca-cargo-preta', 'bermuda-verde', 'calca-reta-jeans', 'saia-lapis-fenda'); BLUSAS = ('camiseta-oversized-preta', 'blusa-decote-mostarda'); SO = [x for x in os.environ.get('SO', '').split(',') if x]
def tipo(n, p): return p['ex'].get('tipo') or ('cima' if n.split('-')[0] in ('jaqueta', 'camisa', 'camiseta', 'moletom') else 'pe' if n.startswith(('tenis', 'scarpin', 'sandalia', 'rasteirinha', 'sapatilha', 'bota')) else 'calca')
so = sys.argv[4] if len(sys.argv) > 4 else 'mf'
for s in so:
  C = le(f'{pasta}/corpo.{s}.glb'); C['ju'] = corpo_juntas(f'{pasta}/corpo.{s}.glb'); G = {}
  for f in sorted(os.listdir(pasta)):
    if f.endswith(f'.{s}.glb') and not f.startswith('corpo'): p = le(f'{pasta}/{f}'); G[p['ex']['peca']] = p
  NC = normais(C['V'], C['F'])
  for n, p in G.items():
    if SO and n not in SO: continue
    t = tipo(n, p); par = t == 'cima'
    # peça de cima é medida com a bermuda vestida
    hid = np.unpackbits(np.frombuffer(base64.b64decode(p['ex']['esconde']), 'u1'), bitorder='little')[:len(C['F']) // 2].astype(bool); cal = None if not par else G['bermuda-verde']['ex']['esconde']; hid = hid if cal is None else hid | np.unpackbits(np.frombuffer(base64.b64decode(cal), 'u1'), bitorder='little')[:len(hid)].astype(bool); vis = np.unique(C['F'][np.repeat(~hid, 2)]);mao = (C['W'][vis] * np.isin(C['J'][vis], [9, 17])).sum(1) > .3; vis = vis[~mao]
    if (par or t == 'vestido') and p['ex'].get('manga') == 0: vis = vis[(C['W'][vis] * np.isin(C['J'][vis], [7, 8, 15, 16])).sum(1) < .5]  # regata não cobre o braço: o braço encostado no corpo não conta
    T = arvore(p['V'], p['F']); ids = vis[furo(T, C['V'][vis], NC[vis])]; g_ = p['ex'].get('salto', 0); r = mede(p, C, ids, {k: [salto(M, C['ju'], g_) for M in v] for k, v in PO[s]['poses'].items()} if g_ else PO[s]['poses'], .008 if t == 'pe' else .03); cima = {}
    pares = [(p, G[m]) for m in CALCAS if m in G] if par else [(G[m], p) for m in BLUSAS if m in G] if 'tipo' in p['ex'] and t not in ('vestido', 'pe') else []
    for k, (c, q) in enumerate(pares): T = arvore(c['V'], c['F']); x = np.arange(len(q['V']))[::2]; x = x[furo(T, q['V'][x], normais(q['V'], q['F'])[x])]; cima.update({k: mede(c, q, x, PO[s]['poses'])} if len(x) >= 25 else {})  # blusa curta quase não encosta na calça
    R.setdefault(n, {})[s] = {k: {'ok': bool(v['pct'] <= 2 and all(c[k]['pct'] <= 6 for c in cima.values())), 'pele_fora_pct': v['pct'], 'p90_mm': v['mm'], **({'calca_fora_pct': max(c[k]['pct'] for c in cima.values())} if cima else {})} for k, v in r.items()}; print(n, s, len(ids), {k: tuple(v.values()) for k, v in R[n][s].items()}, flush=True)
json.dump(R, open(saida, 'w'), ensure_ascii=False, indent=1)
