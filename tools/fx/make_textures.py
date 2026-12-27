"""Gera as texturas dos efeitos (fogo, fumaça e atlas) a partir de ruído, sem imagens de terceiros.
Uso: python3 make_textures.py PASTA_DE_SAIDA   (precisa de numpy, scipy e pillow)"""
import sys, os
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter, zoom
from PIL import Image

out = sys.argv[1]; os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(7)

def noise3(n, freq, seed):
    """ruído suave periódico n³ com 'freq' células"""
    g = np.random.default_rng(seed).random((freq,) * 3)
    c = np.arange(n) * freq / n
    p = np.meshgrid(c, c, c, indexing='ij')
    return map_coordinates(g, p, order=3, mode='grid-wrap')

def fbm3(n, base, octaves, seed):
    v, a, s = 0, 1, 0
    for o in range(octaves):
        v = v + a * (np.abs(noise3(n, base * 2 ** o, seed + o) * 2 - 1) if o else noise3(n, base, seed)); s += a; a *= .55
    v = v / s
    return (v - v.min()) / (v.max() - v.min())

N, Z = 256, 72                       # quadro e profundidade
NOISE = fbm3(96, 3, 5, 11).astype(np.float32)
NOISE2 = fbm3(96, 3, 4, 41).astype(np.float32)
ax = np.linspace(-1, 1, N, dtype=np.float32); az = np.linspace(-1, 1, Z, dtype=np.float32)
Y, X, ZZ = np.meshgrid(-ax, ax, az, indexing='ij')   # linha 0 = topo
R = np.sqrt(X * X + Y * Y + ZZ * ZZ)

def sample(vol, sx, sy, sz, k):
    n = vol.shape[0]
    return map_coordinates(vol, [(X * k + sx) * n, (Y * k + sy) * n, (ZZ * k + sz) * n], order=1, mode='grid-wrap')

def puff(radius, rough, soft, t, seed):
    """densidade de uma nuvem redonda deformada por ruído"""
    ox, oy, oz = np.random.default_rng(seed).random(3)
    n = sample(NOISE, ox, oy - t * .10, oz + t * .05, .34 - t * .05)
    m = sample(NOISE2, oy, oz - t * .16, ox, .62)
    d = radius - R + (n - .5) * rough + (m - .5) * rough * .45
    return np.clip(d / soft, 0, 1), n, m

def light_from_top(d, k):
    """quanto da luz de cima chega em cada ponto"""
    return np.exp(-np.cumsum(d, axis=0) * k / N)

def ramp(x, stops):
    xs = [s[0] for s in stops]
    return np.stack([np.interp(x, xs, [s[1][c] for s in stops]) for c in range(3)], -1)
FIRE = [(0, (.10, .02, .005)), (.25, (.62, .10, .02)), (.45, (1.0, .32, .05)), (.68, (1.25, .68, .16)), (1, (1.45, 1.2, .72))]

def composite(d, col, k):
    """soma as camadas da frente para trás"""
    a = 1 - np.exp(-d * k * 2 / Z)
    T = np.cumprod(1 - a, axis=2); T = np.concatenate([np.ones_like(T[:, :, :1]), T[:, :, :-1]], 2)
    w = (a * T)[..., None]
    c = (w * col).sum(2); al = w.sum(2)[..., 0]
    return c / np.maximum(al[..., None], 1e-4), al

def save(rgb, a, name, bleed=True):
    a = np.clip(a, 0, 1)
    im = np.concatenate([np.clip(rgb, 0, 1), a[..., None]], -1)
    Image.fromarray((im * 255 + .5).astype(np.uint8)).save(os.path.join(out, name))

def edge(a):  # garante borda transparente em cada quadro
    r = np.sqrt(X[:, :, 0] ** 2 + Y[:, :, 0] ** 2); return a * np.clip((1 - r) / .12, 0, 1)

# ---------- fogo que vira fumaça: 16 quadros ----------
sheet = np.zeros((1024, 1024, 3), np.float32); al = np.zeros((1024, 1024), np.float32)
for f in range(16):
    t = f / 15
    d, n, m = puff(.42 + .30 * (1 - (1 - t) ** 2), .62 + .25 * t, .20 + .22 * t, t, 3)
    d = d * np.clip(1.25 - t * .95 - (m - .5) * t * 1.3, 0, 1)
    heat = np.clip(1.22 - t * 1.75 + (n - .5) * 1.15 - R * .35 + d * .25, 0, 1)
    lit = light_from_top(d, 7.0)
    smoke = (.055 + .30 * lit)[..., None] * np.array([1, .93, .86], np.float32)
    glow = np.clip(heat * 2.2, 0, 1)[..., None]
    col = smoke * (1 - glow) + ramp(heat, FIRE) * glow
    c, a = composite(d, col, 11 - 5 * t)
    c = c ** (1 / 1.25)
    y, x = divmod(f, 4); sheet[y * 256:y * 256 + 256, x * 256:x * 256 + 256] = c; al[y * 256:y * 256 + 256, x * 256:x * 256 + 256] = edge(a) * (1 - .25 * t)
save(sheet, al, 'fire.png')

# ---------- fumaça clara (a cor vem do efeito): 4 nuvens diferentes ----------
sheet = np.zeros((512, 512, 3), np.float32); al = np.zeros((512, 512), np.float32)
for f in range(4):
    d, n, m = puff(.60, .85, .42, .3 + f * .1, 20 + f)
    lit = light_from_top(d, 5.0)
    c, a = composite(d, (.42 + .58 * lit)[..., None] * np.ones(3, np.float32), 4.6)
    y, x = divmod(f, 2); s = (slice(y * 256, y * 256 + 256), slice(x * 256, x * 256 + 256)); sheet[s] = c; al[s] = edge(a)
save(sheet, al, 'smoke.png')

# ---------- atlas 4x2 de 128: brilho, clarão, anel, risco, estilhaço, pluma, poeira, labareda ----------
n = 128; g = np.linspace(-1, 1, n * 4); x, y = np.meshgrid(g, -g); r = np.hypot(x, y); th = np.arctan2(y, x)
def down(a): return a.reshape(n, 4, n, 4).mean((1, 3))
lim = np.clip((1 - r) / .15, 0, 1)
cells = []
W = np.ones(3)
glow = np.exp(-r * r * 7) * .75 + np.exp(-r * r * 40) * .6
cells.append((np.minimum(glow, 1) * lim, W))
spikes = np.zeros_like(r)                                    # clarão do disparo: pontas desiguais
for i in range(11):
    a0 = i / 11 * 2 * np.pi + rng.normal(0, .16); L = rng.uniform(.45, .95); w = rng.uniform(.05, .11)
    dl = np.abs((th - a0 + np.pi) % (2 * np.pi) - np.pi)
    spikes = np.maximum(spikes, np.clip(1 - dl * r / (w * np.clip(1 - r / L, 0, 1) + 1e-4), 0, 1) * (r < L) * (dl < 1.2))
cells.append((np.clip(gaussian_filter(spikes, 2) * 1.1 + np.exp(-r * r * 22) * 1.2, 0, 1) * lim, W))
wob = gaussian_filter(rng.random(720), 14, mode='wrap'); wob = (wob - wob.mean()) / wob.std()
wr = np.interp(th, np.linspace(-np.pi, np.pi, 720), wob)
ring = np.exp(-((r - .84) / .05) ** 2) + .45 * np.clip((r - .35) / .5, 0, 1) ** 2 * (r < .84) * (1 + .25 * wr)
cells.append((np.clip(ring, 0, 1) * np.clip((1 - r) / .06, 0, 1), W))
streak = np.exp(-(x / (.05 + .10 * np.clip((y + 1) / 2, 0, 1))) ** 2) * np.clip((y + .96) / 1.5, 0, 1) ** 1.3 * np.clip((.96 - y) / .16, 0, 1)
cells.append((np.clip(streak * 1.25, 0, 1), W))
poly = np.full_like(r, 9.)
for i, L in enumerate((.72, .55, .80, .60, .74, .50, .66)):
    a0 = i / 7 * 2 * np.pi + (.2 if i % 2 else 0); poly = np.minimum(poly, L - (x * np.cos(a0) + y * np.sin(a0)))
shade = .55 + .45 * np.clip(y * .6 + x * .3 + .4, 0, 1)
cells.append((np.clip(poly / .04, 0, 1), shade))
fb = zoom(NOISE[:, :, 20], n * 4 / 96, order=1)[:n * 4, :n * 4]
yy = (y + 1) / 2; plume = np.exp(-(x / (.12 + .42 * yy * (1.1 - yy))) ** 2 * 1.4) * np.clip(yy / .10, 0, 1) * np.clip((1 - yy) / .75, 0, 1) ** 1.2 * (.55 + .8 * fb)
cells.append((np.clip(plume * 1.35, 0, 1) * np.clip((1 - np.abs(y)) / .06, 0, 1), W))
fd = zoom(NOISE2[:, 30, :], n * 4 / 96, order=1)[:n * 4, :n * 4]
dust = np.clip(1.15 - r * 1.25 + (fd - .5) * 1.5, 0, 1) ** 1.3 * lim
cells.append((dust * .9, .75 + .25 * np.clip(y + .5, 0, 1)))
fa = zoom(NOISE[25], n * 4 / 96, order=1)[:n * 4, :n * 4]
cells.append((np.clip((1.05 - r * 1.35 + (fa - .5) * 1.7) * 1.7, 0, 1) * lim, W))
atlas = np.zeros((256, 512, 3)); aa = np.zeros((256, 512))
for i, (a, c) in enumerate(cells):
    yy_, xx_ = divmod(i, 4); s = (slice(yy_ * n, yy_ * n + n), slice(xx_ * n, xx_ * n + n)); aa[s] = down(a)
    atlas[s] = 1 if c is W else down(c)[..., None]
save(atlas, aa, 'atlas.png')
