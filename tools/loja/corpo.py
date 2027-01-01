# Corpos padrão da NH Store a partir dos dados CC0 do MakeHuman (pacote npm ara3d-data). Só lê dados: nada do pacote é executado.
import gzip, json, struct, numpy as np
TIPO = {'Uint32Array': 'u4', 'Uint16Array': 'u2', 'Uint8Array': 'u1', 'Int16Array': 'i2', 'Float32Array': 'f4'}
def pacote(p):
  b = gzip.decompress(open(p, 'rb').read()); assert b[:4] == b'MHP1'; n = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + n]); o = (8 + n + 3) // 4 * 4
  return h['meta'], {a['name']: np.frombuffer(b, TIPO[a['type']], a['length'], o + a['offset']) for a in h['arrays']}
# esqueleto comum: os 22 ossos dos movimentos do jogo, todos sem giro no descanso
OSSOS = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase']
PAI = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 0, 10, 11, 12, 3, 14, 15, 16, 0, 18, 19, 20]
CABECA = {'Hips': 'root', 'Spine': 'spine04', 'Spine1': 'spine03', 'Spine2': 'spine02', 'Neck': 'neck01', 'Head': 'head', 'Shoulder': 'clavicle', 'Arm': 'upperarm01', 'ForeArm': 'lowerarm01', 'Hand': 'wrist', 'UpLeg': 'upperleg01', 'Leg': 'lowerleg01', 'Foot': 'foot', 'ToeBase': 'toe1-1'}
def osso_de(n):
  b, _, l = n.partition('.'); L = {'L': 'Left', 'R': 'Right'}.get(l, '')
  if b in ('root', 'spine05', 'pelvis'): return 'Hips'
  if b == 'spine04': return 'Spine'
  if b == 'spine03': return 'Spine1'
  if b in ('spine02', 'spine01', 'breast'): return 'Spine2'
  if b.startswith('neck'): return 'Neck'
  for a, c in (('clavicle', 'Shoulder'), ('shoulder', 'Shoulder'), ('upperarm', 'Arm'), ('lowerarm', 'ForeArm'), ('wrist', 'Hand'), ('finger', 'Hand'), ('metacarpal', 'Hand'), ('upperleg', 'UpLeg'), ('lowerleg', 'Leg'), ('foot', 'Foot'), ('toe', 'ToeBase')):
    if b.startswith(a): return L + c
  return 'Head'
RECEITA = {'m': {'macrodetails/universal-male-young-averagemuscle-averageweight': .55, 'macrodetails/universal-male-young-maxmuscle-averageweight': .45, 'macrodetails/caucasian-male-young': .45, 'macrodetails/african-male-young': .4, 'macrodetails/asian-male-young': .15, 'macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions': .6},
  'f': {'macrodetails/universal-female-young-averagemuscle-averageweight': .8, 'macrodetails/universal-female-young-maxmuscle-averageweight': .2, 'macrodetails/caucasian-female-young': .4, 'macrodetails/african-female-young': .45, 'macrodetails/asian-female-young': .15, 'macrodetails/proportions/female-young-averagemuscle-averageweight-idealproportions': .6}}
class Corpo:
  def __init__(s, pasta, sexo):
    m, a = pacote(f'{pasta}/base.pack'); tm, ta = pacote(f'{pasta}/targets.pack'); s.pasta, s.sexo = pasta, sexo; v = a['positions'].reshape(-1, 3).astype(float)
    for nome, w in RECEITA[sexo].items():
      o, n, q = tm['targets'][nome]; i = np.cumsum(ta['idx'][o:o + n].astype(int)) % 65536
      f = lambda k: (((np.cumsum((ta[k + 'lo'][o:o + n].astype(int) | ta[k + 'hi'][o:o + n].astype(int) << 8)) + 32768) % 65536) - 32768) * q
      np.add.at(v, i, np.stack([f('x'), f('y'), f('z')], 1) * w)
    s.cru = v; s.chao = v[a['faceVerts']].min(0)[1]; s.V = s.metros(v); s.F = a['faceVerts'].reshape(-1, 4).astype(int); s.FU = a['faceUVs'].reshape(-1, 4).astype(int); s.UV = a['uvs'].reshape(-1, 2).astype(float)
    j = {k: s.V[x].mean(0) for k, x in m['joints'].items()}; s.J = np.array([j[(CABECA[b] if b in CABECA else CABECA[b.replace('Left', '').replace('Right', '')] + ('.L' if b[0] == 'L' else '.R')) + '____head'] for b in OSSOS])
    s.fim = {k: j[k] for k in j}; de = [OSSOS.index(osso_de(b['name'])) for b in m['bones']]; s.W = np.zeros((len(v), 22)); dono = np.repeat(np.arange(len(v)), np.diff(a['wOff'].astype(int))); np.add.at(s.W, (dono, np.array(de)[a['wBone']]), a['wVal']); s.W /= np.maximum(s.W.sum(1, keepdims=True), 1e-9)
  def metros(s, v): r = (v - [0, s.chao, 0]) * .1; return r
  def junta(s, n): return s.J[OSSOS.index(n)]
  def proxy(s, nome):  # cabelo, olhos, sobrancelha: peça presa a três pontos do corpo
    m, a = pacote(f'{s.pasta}/proxies/{nome}.pack'); r, w, o = a['refs'].reshape(-1, 3).astype(int), a['weights'].reshape(-1, 3), a['offsets'].reshape(-1, 3).astype(float)
    e = np.array([abs(s.cru[x[0], k] - s.cru[x[1], k]) / x[2] if x else 1 for k, x in enumerate(m['scale'])]); v = s.metros((s.cru[r] * w[..., None]).sum(1) + o * e); n = a['faceSizes'].astype(int); ini = np.cumsum(n) - n; F, U = [], []
    for c in (3, 4):
      for i in ini[n == c]:
        for t in ((0, 1, 2), (0, 2, 3))[:c - 2]: F.append([a['faceVerts'][i + k] for k in t]); U.append([a['faceUVs'][i + k] for k in t])
    return dict(V=v, F=np.array(F, int), FU=np.array(U, int), UV=a['uvs'].reshape(-1, 2).astype(float), W=np.einsum('ijk,ij->ik', s.W[r], w) if nome.startswith('_') else s.W[r[:, 0]], mat=m.get('material'))
def normais(V, F):
  N = np.zeros_like(V); T = F if F.shape[1] == 3 else np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]); n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); [np.add.at(N, T[:, k], n) for k in range(3)]; return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
# ---------- GLB ----------
def glb(saida, partes, J, extras=None):
  """partes: nome, V, N, UV, F (triângulos, índices já separados por uv), W (22 pesos), mat {cor, normal, orm: bytes de imagem, fator, rough, metal, alfa, dupla}, mais {'_X': vetor}"""
  blob, vistas, acc, mats, imgs, tex, malhas, nos = bytearray(), [], [], [], [], [], [], []
  def vista(b, alvo=None): (blob.extend(b'\0' * (-len(blob) % 4))); vistas.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(b), **({'target': alvo} if alvo else {})}); blob.extend(b); return len(vistas) - 1
  def ac(x, ct, tipo, alvo=34962, **k): acc.append({'bufferView': vista(x.tobytes(), alvo), 'componentType': ct, 'count': len(x), 'type': tipo, **k}); return len(acc) - 1
  def img(b): imgs.append({'bufferView': vista(b), 'mimeType': 'image/png' if b[:4] == b'\x89PNG' else 'image/jpeg' if b[:2] == b'\xff\xd8' else 'image/webp'}); tex.append({'source': len(imgs) - 1, 'sampler': 0}); return {'index': len(tex) - 1}
  nos = [{'name': 'mixamorig:' + b, 'translation': (J[i] - (J[PAI[i]] if PAI[i] >= 0 else 0)).tolist()} for i, b in enumerate(OSSOS)]
  for i, p in enumerate(PAI): p >= 0 and nos[p].setdefault('children', []).append(i)
  inv = np.tile(np.eye(4, dtype='f4'), (22, 1, 1)); inv[:, 3, :3] = -J; raiz = [0]
  for p in partes:
    w = p['W'].copy(); k = np.argsort(-w, 1)[:, :4]; w4 = np.take_along_axis(w, k, 1); w4 /= w4.sum(1, keepdims=True); k = np.where(w4 > 0, k, 0); m = p['mat']; M = {'name': p['nome'], 'pbrMetallicRoughness': {'baseColorFactor': m.get('fator', [1, 1, 1, 1]), 'roughnessFactor': m.get('rough', .8), 'metallicFactor': m.get('metal', 0)}}
    if 'cor' in m: M['pbrMetallicRoughness']['baseColorTexture'] = img(m['cor'])
    if 'orm' in m: M['pbrMetallicRoughness'].update(metallicRoughnessTexture=img(m['orm']), roughnessFactor=1, metallicFactor=1)
    if 'normal' in m: M['normalTexture'] = img(m['normal'])
    if m.get('alfa'): M.update(alphaMode=m['alfa'], **({'alphaCutoff': .45} if m['alfa'] == 'MASK' else {}))
    if m.get('dupla'): M['doubleSided'] = True
    mats.append(M); V = p['V'].astype('f4'); at = {'POSITION': ac(V, 5126, 'VEC3', min=V.min(0).tolist(), max=V.max(0).tolist()), 'NORMAL': ac(p['N'].astype('f4'), 5126, 'VEC3'), 'TEXCOORD_0': ac(np.stack([p['UV'][:, 0], 1 - p['UV'][:, 1]], 1).astype('f4'), 5126, 'VEC2'), 'JOINTS_0': ac(k.astype('u1'), 5121, 'VEC4'), 'WEIGHTS_0': ac(w4.astype('f4'), 5126, 'VEC4')}
    for n, x in p.get('mais', {}).items(): at[n] = ac(x.astype('f4'), 5126, 'SCALAR')
    malhas.append({'name': p['nome'], 'primitives': [{'attributes': at, 'indices': ac(p['F'].astype('u4').ravel(), 5125, 'SCALAR', 34963), 'material': len(mats) - 1}]}); nos.append({'name': p['nome'], 'mesh': len(malhas) - 1, 'skin': 0}); raiz.append(len(nos) - 1)
  ib = ac(inv, 5126, 'MAT4', None); blob.extend(b'\0' * (-len(blob) % 4)); vistas[acc[ib]['bufferView']].pop('target', None)
  g = {'asset': {'version': '2.0', 'generator': 'NH Fashion Factory'}, 'scene': 0, 'scenes': [{'nodes': raiz, **({'extras': extras} if extras else {})}], 'nodes': nos, 'meshes': malhas, 'materials': mats, 'skins': [{'joints': list(range(22)), 'inverseBindMatrices': ib, 'skeleton': 0}], 'accessors': acc, 'bufferViews': vistas, 'buffers': [{'byteLength': len(blob)}]}
  if imgs: g.update(images=imgs, textures=tex, samplers=[{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}])
  if any(i['mimeType'] == 'image/webp' for i in imgs): [t.update(extensions={'EXT_texture_webp': {'source': t.pop('source')}}) for t in tex]; g['extensionsUsed'] = g['extensionsRequired'] = ['EXT_texture_webp']
  j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(saida, 'wb').write(struct.pack('<4sIII4s', b'glTF', 2, 28 + len(j) + len(blob), len(j), b'JSON') + j + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
def separa(F, FU, *mais):  # um vértice por par (ponto, uv, extras por face)
  ch = np.stack([F.ravel(), FU.ravel(), *[np.repeat(x, F.shape[1]) for x in mais]], 1); u, inv = np.unique(ch, axis=0, return_inverse=True); return u, inv.reshape(F.shape)
