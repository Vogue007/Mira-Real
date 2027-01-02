# Limpa o ruído dos mapas de luz,  e grava em webp. Uso: python3 luz.py <saida do montar> <city/assets>
# Cada mapa vai até um teto próprio, gravado em cidade.json; o jogo multiplica de volta. As sondas viram números por objeto.
import sys, os, json, glob, numpy as np; from PIL import Image; import pyoidn
src, out = sys.argv[1:3]; os.makedirs(out + '/luz', exist_ok=True); info = json.load(open(src + '/cidade.json')); info['luz'] = {}; rng = np.random.default_rng(1); so = sys.argv[3:]
for f in sorted(glob.glob(src + '/luz_*.npy')):
  g = os.path.basename(f)[4:-4]; L = np.load(f).astype(np.float32)
  if g == 'sonda': continue
  D = pyoidn.denoise(np.ascontiguousarray(L), hdr=True); D = np.clip(np.asarray(D), 0, None); m = D.max(-1) > 0; k = float(np.clip(np.percentile(D[m], 99.6), 1, 7)); v = np.clip(D / k, 0, 1); v = np.where(v <= .0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - .055) * 255
  Image.fromarray(np.clip(v + rng.random(v.shape) * .9, 0, 255).astype(np.uint8)).save(f'{out}/luz/{g}.webp', quality=88, method=6); info['luz'][g] = round(k, 4); print(g, L.shape[0], 'teto', round(k, 2), 'media', round(float(D[m].mean()), 3), os.path.getsize(f'{out}/luz/{g}.webp') // 1024, 'KB')
if os.path.exists(src + '/luz_sonda.npy'):
  q = json.load(open(src + '/sondas.json')); L = np.load(src + '/luz_sonda.npy').astype(np.float32); n, l = q['pontos'], q['L']; c = L.shape[0] // l; cel = L[::-1].reshape(l, c, l, c, 3).mean((1, 3)).reshape(-1, 3)[:n * 5].reshape(n, 5, 3); v = cel[:, 0] * .4 + cel[:, 1:].mean(1) * .6
  a, b, G = q['props'], q['props'] + q['verde'], q['grade']; g = v[b:].reshape(G['nz'], G['nx'], 3).copy()
  for _ in range(6):  # dentro das paredes não chega luz: copia dos vizinhos
    ruim = g.sum(-1) < .004; s_ = sum(np.roll(g * ~ruim[..., None], d, (0, 1)) for d in ((0, 1), (1, 0), (0, -1), (-1, 0))); w_ = sum(np.roll(~ruim, d, (0, 1)) * 1. for d in ((0, 1), (1, 0), (0, -1), (-1, 0))); g[ruim & (w_ > 0)] = (s_ / np.maximum(w_, 1)[..., None])[ruim & (w_ > 0)]
  r = lambda x: np.round(x, 3).tolist(); info['luzProps'] = r(v[:a]); info['luzVerde'] = r(v[a:b]); G['v'] = [round(float(x), 3) for x in g.ravel()]; info['grade'] = G; print('sondas', n, 'media', v.mean(0).round(3))
json.dump(info, open(out + '/cidade.json', 'w'), separators=(',', ':'))
