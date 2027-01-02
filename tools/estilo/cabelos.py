# Cabelos do MakeHuman (CC0) ajustados aos dois corpos da NH Store, presos ao osso da cabeça. Uso: python3 cabelos.py <assets do ara3d-data> <saida bruta>
# Cada um vira <id>.<m|f>.glb (só malha, medida a partir da junta Head) e <id>.webp (tom neutro; a cor entra na página).
import sys, os, struct, json, io; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../loja'))
import numpy as np
from PIL import Image
from costura import *
A, S = sys.argv[1:3]; os.makedirs(S, exist_ok=True); CAT = json.load(open(f'{A}/catalog.json'))['hair']
def grava_glb(p, V, N, UV, F, **mais):
  blob = bytearray(); vis, ac = [], []
  def a(x, ct, t, alvo): blob.extend(b'\0' * (-len(blob) % 4)); vis.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': x.nbytes, 'target': alvo}); blob.extend(x.tobytes()); k = {'bufferView': len(vis) - 1, 'componentType': ct, 'count': len(x), 'type': t}; ac.append({**k, **({'min': x.min(0).tolist(), 'max': x.max(0).tolist()} if t == 'VEC3' and not any('min' in q for q in ac) else {})}); return len(ac) - 1
  at = {'POSITION': a(V.astype('f4'), 5126, 'VEC3', 34962), 'NORMAL': a(N.astype('f4'), 5126, 'VEC3', 34962), 'TEXCOORD_0': a(np.stack([UV[:, 0], 1 - UV[:, 1]], 1).astype('f4'), 5126, 'VEC2', 34962)}
  for k, x in mais.items(): at[k] = a(x.astype('f4'), 5126, 'VEC4' if x.ndim > 1 else 'SCALAR', 34962)
  g = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0}], 'meshes': [{'primitives': [{'attributes': at, 'indices': a(F.astype('u4').ravel(), 5125, 'SCALAR', 34963)}]}], 'accessors': ac, 'bufferViews': vis, 'buffers': [{'byteLength': len(blob)}]}
  j = json.dumps(g).encode(); j += b' ' * (-len(j) % 4); open(p, 'wb').write(struct.pack('<4sIII4s', b'glTF', 2, 28 + len(j) + len(blob), len(j), b'JSON') + j + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
if __name__ == '__main__':
  for s in 'mf':
    c = Corpo(A, s); h = c.junta('Head')
    for x in CAT:
      q = c.proxy('hair_' + x['id']); u, F = separa(q['F'], q['FU']); n = normais(q['V'], q['F']); grava_glb(f'{S}/{x["id"]}.{s}.glb', q['V'][u[:, 0]] - h, n[u[:, 0]], q['UV'][u[:, 1]], F)
      if s == 'm':
        t = x['material']; f = f"{A}/textures/{t.get('dye') or t['diffuse']}"; im = Image.open(f).convert('RGBA'); k = 1024 / max(im.size); im = im.resize((max(1, round(im.width * min(1, k))), max(1, round(im.height * min(1, k)))), Image.LANCZOS); a = np.asarray(im).astype(float); l = a[..., :3].mean(-1); ref = np.percentile(l[a[..., 3] > 120], 80); l = np.clip(l / ref * 200, 0, 255)
        Image.fromarray(np.stack([l, l, l, a[..., 3]], -1).astype('u1')).save(f'{S}/{x["id"]}.webp', quality=82, method=6); print(x['id'], len(F), im.size, os.path.getsize(f'{S}/{x["id"]}.webp') >> 10, 'KB', 'dye' if t.get('dye') else 'sem dye')
