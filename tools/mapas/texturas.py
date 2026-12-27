#!/usr/bin/env python3
"""Texturas do Morro do Sol e da Área Industrial, feitas por código (sem material de terceiros).
Uso: python3 tools/mapas/texturas.py   (precisa de numpy e Pillow). Grava em assets/honor/{h,m,l}/.
"_n": direção da superfície em vermelho e verde, aspereza em azul, como as outras de assets/honor."""
import os, sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'honor'); N = 1024
def noise(cells, seed, oct=5, gain=.5, n=N, aspect=1):
    """Ruído suave que repete sem emenda, de 0 a 1."""
    out = np.zeros((n, n), np.float32); tot = 0
    for o in range(oct):
        cx, cy = int(cells * 2 ** o), max(1, int(cells * aspect * 2 ** o))
        if cx > n // 2 or cy > n // 2: break
        g = np.random.RandomState(seed + o * 17).rand(cy, cx).astype(np.float32)
        def ax(c): p = np.arange(n) * c / n; i = p.astype(int); f = p - i; return i, (i + 1) % c, f * f * (3 - 2 * f)
        x0, x1, u = ax(cx); y0, y1, v = ax(cy); u = u[None]; v = v[:, None]
        a = g[y0][:, x0] * (1 - u) + g[y0][:, x1] * u; b = g[y1][:, x0] * (1 - u) + g[y1][:, x1] * u
        out += (a * (1 - v) + b * v) * gain ** o; tot += gain ** o
    out /= tot; lo, hi = out.min(), out.max(); return (out - lo) / (hi - lo)
def cracks(cells, seed, width=.02, warp=.35):
    """Trincas: divisas entre células (Voronoi) entortadas por ruído."""
    R = np.random.RandomState(seed); P = R.rand(cells, cells, 2); w1, w2 = noise(cells * 2, seed + 1, 4) - .5, noise(cells * 2, seed + 2, 4) - .5
    y, x = np.mgrid[0:N, 0:N].astype(np.float32) / N * cells; x = x + w1 * warp * 2; y = y + w2 * warp * 2; ix, iy = np.floor(x).astype(int), np.floor(y).astype(int); d1 = np.full((N, N), 9., np.float32); d2 = d1.copy()
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            cx, cy = ix + a, iy + b; p = P[cy % cells, cx % cells]; d = np.hypot(cx + p[..., 0] - x, cy + p[..., 1] - y); m = d < d1; d2 = np.where(m, d1, np.minimum(d2, d)); d1 = np.where(m, d, d1)
    return np.clip(1 - (d2 - d1) / width, 0, 1)
def smooth(a, b, v): k = np.clip((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k)
def mixc(a, b, k): return a + (np.asarray(b, np.float32) - a) * k[..., None]
def flat(c): return np.ones((N, N, 3), np.float32) * np.asarray(c, np.float32)
def save(name, color, height, rough, strength=3., big=True, q=78):
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength * 8; gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength * 8
    l = np.sqrt(gx * gx + gy * gy + 1); nm = np.stack([-gx / l * .5 + .5, gy / l * .5 + .5, np.clip(rough, 0, 1)], -1)
    ao = np.clip(1 + (height - np.asarray(Image.fromarray((np.clip(height, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(14)), np.float32) / 255) * .9, .45, 1.12)
    c = Image.fromarray((np.clip(color * ao[..., None], 0, 1) * 255).astype(np.uint8)); m = Image.fromarray((np.clip(nm, 0, 1) * 255).astype(np.uint8))
    for d, s in (('h', 1024 if big else 512), ('m', 512), ('l', 256)):
        c.resize((s, s), Image.LANCZOS).save(f'{OUT}/{d}/{name}.webp', quality=q if d == 'h' else 74, method=5)
        if d != 'l': m.resize((s, s), Image.LANCZOS).save(f'{OUT}/{d}/{name}_n.webp', quality=82, method=5)
    print(name)
Y, X = np.mgrid[0:N, 0:N].astype(np.float32) / N
def asphalt():
    g = np.random.RandomState(5).rand(N, N).astype(np.float32); g = np.asarray(Image.fromarray((g * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255; g = np.clip((g - .5) * 4 + .5, 0, 1); big = noise(4, 3, 5); patch = smooth(.62, .66, noise(3, 41, 3)); cr = cracks(5, 11, .022) * smooth(.45, .7, noise(4, 21, 3))
    v = .21 + (g - .5) * .11 + (big - .5) * .09 - patch * .055 - cr * .13; c = flat([1, .985, .95]) * v[..., None]; oil = smooth(.7, .9, noise(6, 77, 4)); c = mixc(c, [.09, .088, .09], oil * .55)
    save('asphalt', c, .5 + (g - .5) * .3 - cr * .5 + patch * .06, .92 - oil * .4, 1.6)
def concrete():
    b, f = noise(3, 9, 6, .6), noise(40, 12, 4); stain = smooth(.55, .85, noise(5, 31, 5)); drip = noise(26, 8, 4, .5, aspect=.12); cr = cracks(3, 14, .012) * smooth(.4, .6, noise(3, 25, 3)); pits = smooth(.8, .88, noise(90, 4, 2))
    v = .55 + (b - .5) * .22 + (f - .5) * .1 - drip * .07 - cr * .25 - pits * .13; c = flat([1, .975, .93]) * v[..., None]; c = mixc(c, [.30, .27, .22], stain * .35)
    save('concrete', c, .5 + (b - .5) * .12 + (f - .5) * .08 - cr * .5 - pits * .4, .86 + (f - .5) * .15, 1.6)
def brick():
    """Tijolo baiano: blocos de 30 x 20 cm com ranhuras, massa grossa e mal acabada. 1 repetição = 2,4 m."""
    rows, cols = 12, 8; warp = (noise(12, 3, 4) - .5) * .004; y = (Y + warp) * rows; r = np.floor(y).astype(int) % rows; x = X * cols + (r % 2) * .5 + (noise(12, 5, 4) - .5) * .03; i = np.floor(x).astype(int) % cols; fx, fy = x - np.floor(x), y - np.floor(y)
    ed = np.minimum(np.minimum(fx, 1 - fx) * 1.5, np.minimum(fy, 1 - fy)) + (noise(60, 8, 3) - .5) * .05; mort = 1 - smooth(.045, .09, ed); T = np.random.RandomState(2).rand(rows, cols, 3)[r, i]; ridges = .5 + .5 * np.cos(fy * 6.2832 * 5); f = noise(50, 17, 4); chip = smooth(.72, .8, noise(24, 19, 4)) * T[..., 1]
    c = flat([.63, .30, .175]) * (.72 + T[..., :1] * .5) ; c[..., 1] *= .9 + T[..., 2] * .28; c *= (.8 + f * .3 + ridges * .1)[..., None]; c = mixc(c, [.40, .17, .10], chip * .6); m = flat([.56, .53, .48]) * (.75 + noise(70, 23, 3) * .45)[..., None]; c = mixc(c, m, mort); dust = smooth(.5, .9, noise(4, 29, 5)); c = mixc(c, [.52, .46, .39], dust * .3)
    save('brick', c, .45 + (1 - mort) * .3 + ridges * (1 - mort) * .1 - chip * .2 + (noise(80, 6, 2) - .5) * .12, .9 - f * .1, 1.5)
def redbrick():
    """Tijolo aparente antigo dos prédios da fábrica. 1 repetição = 2 m."""
    rows, cols = 26, 8; y = Y * rows; r = np.floor(y).astype(int) % rows; x = X * cols + (r % 2) * .5; i = np.floor(x).astype(int) % cols; fx, fy = x - np.floor(x), y - np.floor(y); ed = np.minimum(np.minimum(fx, 1 - fx) * 3.2, np.minimum(fy, 1 - fy)) + (noise(80, 8, 3) - .5) * .1; mort = 1 - smooth(.08, .16, ed); T = np.random.RandomState(12).rand(rows, cols, 3)[r, i]; f = noise(60, 17, 4)
    c = flat([.42, .19, .135]) * (.6 + T[..., :1] * .65); c = mixc(c, [.20, .13, .11], smooth(.86, .92, T[..., 1]) * .8); c *= (.78 + f * .42)[..., None]; c = mixc(c, flat([.46, .43, .39]) * (.7 + f * .4)[..., None], mort); soot = smooth(.45, .9, noise(3, 33, 5)); c = mixc(c, [.13, .115, .10], soot * .4)
    save('redbrick', c, .45 + (1 - mort) * .35 + (f - .5) * .18, .88 - f * .08, 1.4)
def wall():
    """Reboco pintado e gasto: cinza claro, para receber a cor de cada casa. 1 repetição = 4 m."""
    b, f = noise(4, 51, 6, .6), noise(48, 52, 4); drip = noise(30, 53, 4, .55, aspect=.1); peel = smooth(.765, .79, noise(5, 54, 6, .55)); edge = smooth(.745, .77, noise(5, 54, 6, .55)) - peel; cr = cracks(4, 55, .01) * smooth(.5, .7, noise(4, 56, 3)); trowel = noise(16, 57, 3, .5, aspect=.5)
    v = .86 + (b - .5) * .14 + (f - .5) * .05 - smooth(.55, .95, drip) * .22 + (trowel - .5) * .05; c = flat([1, .99, .97]) * v[..., None]; c = mixc(c, flat([.50, .47, .42]) * (.8 + f * .35)[..., None], peel); c *= (1 - cr * .45 - np.clip(edge, 0, 1) * .16)[..., None]
    save('wall', c, .55 + (trowel - .5) * .14 + (f - .5) * .07 - peel * .16 - cr * .4, .82 + peel * .14, 1.7)
def ground():
    """Cimento e terra batida dos becos. 1 repetição = 4 m."""
    b, f = noise(4, 61, 6, .6), noise(70, 62, 3); soil = smooth(.5, .62, noise(4, 63, 6)); cr = cracks(6, 64, .02); peb = smooth(.74, .82, noise(64, 65, 2)) * soil; v = .47 + (b - .5) * .2 + (f - .5) * .1 - cr * .14 * (1 - soil)
    c = flat([1, .955, .88]) * v[..., None]; c = mixc(c, flat([.42, .30, .20]) * (.75 + f * .5)[..., None], soil * .8); c = mixc(c, [.56, .5, .42], peb * .7); save('ground', c, .5 - soil * .1 + peb * .3 - cr * .3 * (1 - soil) + (f - .5) * .14, .93 - (1 - soil) * .08, 1.6)
def sand():
    f, r = noise(110, 72, 3), noise(18, 73, 4, .5, aspect=1.7); foot = smooth(.62, .8, noise(20, 74, 2)); v = .78 + (f - .5) * .16 + (r - .5) * .12 - foot * .08; c = flat([1, .90, .72]) * v[..., None]; save('sand', c, .5 + (r - .5) * .4 - foot * .25 + (f - .5) * .1, .96 - f * .04, 1.4, False)
def corrugated():
    """Chapa trapezoidal de contêiner e galpão: cinza claro, tingida depois. 1 repetição = 2 m."""
    k = (X * 7) % 1; h = smooth(.08, .2, k) - smooth(.58, .7, k); f = noise(60, 82, 4); rust = smooth(.74, .92, noise(5, 83, 6, .55)) ; drip = smooth(.6, .95, noise(40, 84, 4, .5, aspect=.08)); scr = smooth(.8, .84, noise(90, 85, 2, aspect=.2)); lo = noise(3, 86, 5)
    v = .80 + (f - .5) * .07 + (lo - .5) * .16 - (1 - h) * .13; c = flat([1, 1, 1]) * v[..., None]; c = mixc(c, flat([.40, .20, .10]) * (.7 + f * .6)[..., None], np.clip(rust * .75 + drip * .28, 0, .85)); c = mixc(c, [.62, .60, .57], scr * .3); save('corrugated', c, h * .8 + (f - .5) * .03 - rust * .04, .50 + rust * .4 + (f - .5) * .1, 1.1)
def sheet():
    """Chapa pintada lisa com solda e ferrugem (tanques, máquinas). 1 repetição = 3 m."""
    f, lo = noise(60, 91, 4), noise(3, 92, 5); seam = np.maximum(1 - np.minimum(X, 1 - X) / .004, 1 - np.minimum(np.abs(Y - .5), np.minimum(Y, 1 - Y)) / .004).clip(0, 1); near = np.exp(-np.minimum(np.abs(Y - .5), np.minimum(Y, 1 - Y)) * 18); rust = smooth(.62, .86, noise(8, 93, 6, .6) * .82 + near * .22); drip = smooth(.62, .95, noise(34, 94, 4, .5, aspect=.07)); v = .82 + (f - .5) * .06 + (lo - .5) * .15 - seam * .22
    c = flat([1, 1, 1]) * v[..., None]; c = mixc(c, flat([.42, .21, .10]) * (.65 + f * .7)[..., None], np.clip(rust * .8 + drip * .3, 0, .88)); save('sheet', c, .5 + seam * .25 + (f - .5) * .05 - rust * .06, .48 + rust * .42, 1.2)
def skies():
    im = np.asarray(Image.open(f'{OUT}/h/sky.webp').convert('RGB'), np.float32) / 255; H = im.shape[0]; el = (1 - np.arange(H) / H)[:, None, None]; lum = im.mean(2, keepdims=True); sat = im.max(2, keepdims=True) - im.min(2, keepdims=True); cloud = np.clip((.36 - sat) * 3.4, 0, 1) * np.clip((lum - .34) * 2.6, 0, 1)
    day = np.array([.60, .80, .97]) * (1 - el) ** 1.5 + np.array([.13, .38, .80]) * (1 - (1 - el) ** 1.5); a = day * (1 - cloud) + np.clip(lum * 1.28, 0, 1) * np.array([1, 1, 1.01]) * cloud
    grey = np.array([.86, .72, .58]) * (1 - el) ** 3 + np.array([.36, .44, .54]) * (1 - (1 - el) ** 3); veil = np.clip(cloud * .9 + .1, 0, 1); b = grey * (1 - veil * .8) + (np.clip(lum * .92, 0, 1) * np.array([.93, .95, 1.02])) * veil * .8
    for n, s in (('sky_morro', a), ('sky_industrial', b)):
        i = Image.fromarray((np.clip(s, 0, 1) * 255).astype(np.uint8)); i.save(f'{OUT}/h/{n}.webp', quality=86, method=6); i.resize((1024, 256), Image.LANCZOS).save(f'{OUT}/m/{n}.webp', quality=84); i.resize((1024, 256), Image.LANCZOS).save(f'{OUT}/l/{n}.webp', quality=70)
    print('skies')
for f in ([globals()[k] for k in sys.argv[1:]] or [asphalt, concrete, brick, redbrick, wall, ground, sand, corrugated, sheet, skies]): f()
