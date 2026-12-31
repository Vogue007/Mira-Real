# Limpa o ruído dos mapas de luz e grava em webp. Uso: python3 luz.py <pasta com luz_*.npy e salao.json> <club/assets>
import sys, json, numpy as np
from PIL import Image
src, out = sys.argv[1:3]; import os; os.makedirs(out + '/luz', exist_ok=True); info = json.load(open(src + '/salao.json')); info['luz'] = {}
for g in ('piso', 'arq', 'movel'):
    a = np.load(f'{src}/luz_{g}.npy').astype(np.float32); L = np.clip(np.nan_to_num(a[..., :3]), 0, 60); m = (a[..., 3] > .5).astype(np.float32); R = 3 if g == 'piso' else 2; num = np.zeros_like(L); den = np.zeros(m.shape, np.float32); lg = np.log(L.mean(-1) + .02)
    for _ in range(2):  # filtro bilateral: alisa sem borrar as sombras
        num[:] = 0; den[:] = 0
        for dy in range(-R, R + 1):
            for dx in range(-R, R + 1):
                s = np.roll(L, (dy, dx), (0, 1)); w = np.roll(m, (dy, dx), (0, 1)) * np.exp(-(dx * dx + dy * dy) / (R * R)) * np.exp(-((np.roll(lg, (dy, dx), (0, 1)) - lg) / .55) ** 2); num += s * w[..., None]; den += w
        L = np.where(den[..., None] > 0, num / np.maximum(den, 1e-6)[..., None], L); lg = np.log(L.mean(-1) + .02)
    k = float(min(np.percentile(L[m > 0], 99.7), 6)); v = np.clip(L / k, 0, 1); v = np.where(v <= .0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - .055); v = v * 255 + np.random.default_rng(1).random(v.shape) * .9; Image.fromarray(np.clip(v, 0, 255).astype(np.uint8)).save(f'{out}/luz/{g}.webp', quality=90, method=6); info['luz'][g] = round(k, 4); print(g, k, os.path.getsize(f'{out}/luz/{g}.webp'))
json.dump(info, open(out + '/salao.json', 'w'))
