#!/usr/bin/env python3
"""Grama do Vale Verde, feita a partir de "Grass Bermuda 01" (Rico Cilliers, Poly Haven, CC0).

python3 tools/mapas/bermuda.py <pasta com g.gltf, .bin, diff2k.jpg e alpha.png (2k)>

O modelo original tem 224 mil triângulos. Aqui ele vira:
- assets/honor/{l,m,h}/bermuda.webp: à esquerda a folha original com as plantas; à direita oito moitas já desenhadas, para o tapete.
- honor-grass-data.js: as plantas pequenas do modelo, para a grama em volume perto do jogador."""
import json, pathlib, sys
import numpy as np
from PIL import Image

src, root = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).resolve().parents[2]
g = json.loads((src / 'g.gltf').read_text())
data = (src / g['buffers'][0]['uri']).read_bytes()
KIND = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}
def read(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
    return np.frombuffer(data, KIND[a['componentType']], a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
plants = {}
for node in g['nodes']:
    p = g['meshes'][node['mesh']]['primitives'][0]; at = p['attributes']
    plants[node['name'].replace('grass_bermuda_01_', '')] = (read(at['POSITION']).astype(float), read(at['TEXCOORD_0']).astype(float), read(p['indices']).reshape(-1, 3))

rgb = np.asarray(Image.open(src / 'diff2k.jpg').convert('RGB')).astype(np.float32) / 255
a16 = np.asarray(Image.open(src / 'alpha.png')).astype(np.float32); alpha = a16 / a16.max()
if alpha.ndim == 3: alpha = alpha[..., 0]
N = alpha.shape[0]
def bleed(c, a):  # espalha a cor para fora do recorte: sem isso as folhas ganham contorno preto de longe
    c, w = c * (a > .5)[..., None], (a > .5).astype(np.float32); out, have = c.copy(), w > 0
    im, wt = c, w
    while min(im.shape[:2]) > 1:
        im = im.reshape(im.shape[0] // 2, 2, im.shape[1] // 2, 2, 3).sum((1, 3)); wt = wt.reshape(wt.shape[0] // 2, 2, wt.shape[1] // 2, 2).sum((1, 3))
        k = c.shape[0] // im.shape[0]; up = np.repeat(np.repeat(im / np.maximum(wt, 1e-6)[..., None], k, 0), k, 1); uw = np.repeat(np.repeat(wt, k, 0), k, 1) > 0
        new = uw & ~have; out[new] = up[new]; have |= uw
    return out
sheet = bleed(rgb, alpha)

W, H, HIGH = 1024, 512, .31  # cada moita; altura da figura em metros
def clump(seed):
    R = np.random.default_rng(seed); C, A = np.zeros((H, W, 3), np.float32), np.zeros((H, W), np.float32); px = H / HIGH; jobs = []
    leafy = [k for k in plants if k[:5] in ('mediu', 'small')]
    for i in range(46): jobs.append((R.choice(leafy), R.random(), R.uniform(1.7, 2.9)))
    for i in range(3): jobs.append((R.choice(['dead_a', 'dead_b', 'flattened_a']), R.uniform(.5, 1), R.uniform(2, 2.8)))
    for i in range(3): jobs.append((R.choice(['seedling_a', 'seedling_b', 'seedling_c', 'seedling_d']), R.uniform(.1, .8), R.uniform(1.5, 1.9)))
    for name, depth, s in sorted(jobs, key=lambda j: j[1]):
        P, U, F = plants[name]; u = R.uniform(-1, 1); s *= 1 - .45 * u * u; yaw, lean = R.uniform(0, 6.283), R.normal(0, .16)
        x = (P[:, 0] * np.cos(yaw) + P[:, 2] * np.sin(yaw)) * s; y = P[:, 1] * s; x, y = x * np.cos(lean) + y * np.sin(lean), y * np.cos(lean) - x * np.sin(lean)
        X, Y = W / 2 + u * W * .40 + x * px, H - 6 - (y + .004) * px; shade = .7 + .35 * depth
        for f in F:
            fx, fy, uv = X[f], Y[f], U[f]; x0, x1 = max(4, int(fx.min())), min(W - 5, int(fx.max()) + 1); y0, y1 = max(4, int(fy.min())), min(H - 1, int(fy.max()) + 1)
            d = (fy[1] - fy[2]) * (fx[0] - fx[2]) + (fx[2] - fx[1]) * (fy[0] - fy[2])
            if x1 < x0 or y1 < y0 or abs(d) < 1e-6: continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); a = ((fy[1] - fy[2]) * (gx - fx[2]) + (fx[2] - fx[1]) * (gy - fy[2])) / d; b = ((fy[2] - fy[0]) * (gx - fx[2]) + (fx[0] - fx[2]) * (gy - fy[2])) / d; c = 1 - a - b
            t = a[..., None] * uv[0] + b[..., None] * uv[1] + c[..., None] * uv[2]; tx, ty = np.clip((t[..., 0] * N).astype(int), 0, N - 1), np.clip((t[..., 1] * N).astype(int), 0, N - 1)
            m = (a >= -.01) & (b >= -.01) & (c >= -.01) & (alpha[ty, tx] > .45)
            col = sheet[ty, tx] * shade * (.7 + .3 * np.clip((H - gy) / (H * .45), 0, 1))[..., None]
            C[y0:y1 + 1, x0:x1 + 1][m] = col[m]; A[y0:y1 + 1, x0:x1 + 1][m] = 1
    return C, A

atlas, mask = np.zeros((2048, 4096, 3), np.float32), np.zeros((2048, 4096), np.float32)
atlas[:, :2048], mask[:, :2048] = sheet, alpha
right, rmask = np.zeros((2048, 2048, 3), np.float32), np.zeros((2048, 2048), np.float32)
for i in range(8):
    r, c = divmod(i, 2); C, A = clump(100 + i); right[r * H:(r + 1) * H, c * W:(c + 1) * W], rmask[r * H:(r + 1) * H, c * W:(c + 1) * W] = C, A
atlas[:, 2048:], mask[:, 2048:] = bleed(right, rmask), rmask
full = [Image.fromarray((np.clip(v, 0, 1) * 255).astype(np.uint8)) for v in (atlas, mask)]
for d, w in (('l', 512), ('m', 1024), ('h', 2048)):
    im = full[0].resize((w, w // 2), Image.LANCZOS); im.putalpha(full[1].resize((w, w // 2), Image.BOX))
    f = root / 'assets/honor' / d / 'bermuda.webp'; im.save(f, quality=84, alpha_quality=90, exact=True, method=6); print(f, f.stat().st_size)

out = []
for k, (P, U, F) in plants.items():
    if k[:5] in ('mediu', 'small', 'dead_', 'flatt') and len(F) <= 30: out.append([np.round(P * 1000).astype(int).ravel().tolist(), np.round(U * 4095).astype(int).ravel().tolist(), F.ravel().tolist()]); print(k, len(F), len(P))
(root / 'honor-grass-data.js').write_text('// Gerado por tools/mapas/bermuda.py: plantas de "Grass Bermuda 01" (Rico Cilliers, Poly Haven, CC0).\n// Cada uma: posição em milímetros, lugar na folha de textura (0 a 4095) e triângulos.\nexport const PLANTS = ' + json.dumps(out, separators=(',', ':')) + ';\n')
