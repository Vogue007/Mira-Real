"""Moeda NX girando, para a magia de receber prêmio. Uso: python3 tools/temporada/moeda.py
Endireita a face da moeda de assets/carteira/nx.webp e grava meia volta em 24 quadros (6 x 4) em assets/temporada/giro.webp.
A outra meia volta é igual: as duas faces têm o mesmo desenho."""
from pathlib import Path
import numpy as np
from PIL import Image
G = Path(__file__).resolve().parents[2] / 'assets'
C, S = np.array([299.2, 225.8]), np.array([[109, 11.4], [11.4, 139.6]])  # elipse da face na arte original
UP = np.array([271., 82.])   # alto da moeda na arte, para a face ficar de pé
N, PX, SS, R, T = 24, 144, 3, .9, .17  # quadros, tamanho, amostras por lado, raio e espessura (meio quadro = 1)
art = np.asarray(Image.open(G / 'carteira/nx.webp').convert('RGB'), float) / 255

def face(u, v):  # u para a direita, v para baixo, disco de raio 1
    d = np.linalg.solve(S, UP - C); d /= np.hypot(*d); right = np.array([-d[1], d[0]])
    p = C[:, None] + S @ (np.outer(right, u) + np.outer(-d, v)); x, y = p
    x0, y0 = np.clip(x.astype(int), 0, 448), np.clip(y.astype(int), 0, 448); fx, fy = (x - x0)[:, None], (y - y0)[:, None]
    return (art[y0, x0] * (1 - fx) + art[y0, x0 + 1] * fx) * (1 - fy) + (art[y0 + 1, x0] * (1 - fx) + art[y0 + 1, x0 + 1] * fx) * fy

def frame(a):
    n = PX * SS; g = (np.arange(n) + .5) / n * 2 - 1; X, Y = (m.ravel() / R for m in np.meshgrid(g, g))
    c, s = np.cos(a), np.sin(a); flip = c < 0; c = abs(c); out = np.zeros((n * n, 4)); t = T / R
    # borda serrilhada: por trás da face, do lado que a volta mostra
    side = 1 if flip else -1; h = np.sqrt(np.clip(1 - Y * Y, 0, 1)); m = (abs(Y) < 1) & (side * X > -1) & (side * X <= c * h + t * s) & (side * X >= 0)
    ring = np.arcsin(np.clip(Y, -1, 1)); tooth = np.cos(ring * 30) > -.15; k = np.clip((side * X - c * h) / max(t * s, 1e-6), 0, 1); rim = (k < .16) | (k > .84)
    col = np.where(tooth[:, None], [.05, .8, 1.], [.05, .09, .13]) * (.45 + .75 * np.sqrt(np.clip(1 - Y * Y, 0, 1)))[:, None]; col[rim] = np.outer(.45 + .5 * h[rim], [.8, .95, 1.])
    out[m, :3], out[m, 3] = np.clip(col[m], 0, 1), 1
    if c > .02:
        u, v = X / c, Y; f = u * u + v * v < 1; col = face(u[f] * .985, v[f] * .985)
        col = np.clip(col * (1.25 + .35 * c) * [.72, .95, 1.15], 0, 1) ** .82; gl = np.exp(-((u[f] * .8 + v[f] * .6 - (c * 3.2 - 1.9)) / .16) ** 2) * .55  # reflexo que corre pela face
        out[f, :3], out[f, 3] = np.clip(col + gl[:, None] * [.75, .95, 1.], 0, 1), 1
    out = out.reshape(PX, SS, PX, SS, 4); al = out[..., 3].mean((1, 3)); rgb = (out[..., :3] * out[..., 3:]).sum((1, 3)) / np.maximum(out[..., 3].sum((1, 3)), 1)[..., None]
    return Image.fromarray((np.dstack([rgb, al]) * 255).round().astype('uint8'), 'RGBA')

at = Image.new('RGBA', (PX * 6, PX * 4))
for i in range(N): at.paste(frame(np.pi * i / N), (i % 6 * PX, i // 6 * PX))
at.save(G / 'temporada/giro.webp', quality=82, method=6); print((G / 'temporada/giro.webp').stat().st_size)
