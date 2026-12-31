# Prepara as texturas do Poly Haven (CC0) para o Club: tom, tamanho e formato. Uso: python3 texturas.py <pasta com tex/ e .npy do céu> <saida>
import sys, os, numpy as np
from PIL import Image
src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True)
L = lambda t, m: np.asarray(Image.open(f'{src}/tex/{t}/{m}.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype(np.float32) / 255
def save(a, n, q=86, size=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    if size: im = im.resize(size, Image.LANCZOS)
    im.save(f'{out}/{n}.webp', quality=q, method=6)
def tint(t, mul, sat=1, gam=1, con=1):
    d = L(t, 'Diffuse') ** gam; g = d.mean(-1, keepdims=True); d = g + (d - g) * sat; m = d.mean((0, 1), keepdims=True); d = m + (d - m) * con; return d * np.array(mul)
def orm(t, r0=0, r1=1, metal=0):
    a = L(t, 'arm'); a[..., 1] = r0 + a[..., 1] * (r1 - r0); a[..., 2] = metal; return a
S = (512, 512)
save(tint('wood_planks', (.62, .47, .38), .8, 1.35, 1.1), 'piso_cor'); save(L('wood_planks', 'nor_gl'), 'piso_nor', 88); save(orm('wood_planks', .12, .62), 'piso_orm', 85, S)
save(tint('brown_leather', (1.5, 1.12, .9), 1.05, .95, 1.4), 'couro_cor', 86, S); save(L('brown_leather', 'nor_gl'), 'couro_nor', 88, S); save(orm('brown_leather', .22, .7), 'couro_orm', 85, S)
save(tint('black_painted_planks', (.95, .8, .72), .5, 1, 1.1), 'ripa_cor', 86, S); save(L('black_painted_planks', 'nor_gl'), 'ripa_nor', 88, S); save(orm('black_painted_planks', .2, .9), 'ripa_orm', 85, S)
save(tint('oak_wood_planks', (.42, .29, .2), .9, 1.2, 1.2), 'carvalho_cor', 86, S); save(L('oak_wood_planks', 'nor_gl'), 'carvalho_nor', 88, S); save(orm('oak_wood_planks', .15, .75), 'carvalho_orm', 85, S)
save(tint('brushed_concrete_03', (.34, .33, .34), .4), 'concreto_cor', 84, S); save(L('brushed_concrete_03', 'nor_gl'), 'concreto_nor', 86, S)
g = tint('box_profile_metal_sheet', (1, 1, 1), 0); save(g * .3, 'telha_cor', 84, S); save(L('box_profile_metal_sheet', 'nor_gl'), 'telha_nor', 86, S)
# pedra preta com veios: ruído próprio, sem imagem de terceiros
rng = np.random.default_rng(7); N = 1024; f = np.fft.fftfreq(N) * N; k = np.hypot(*np.meshgrid(f, f)); k[0, 0] = 1
def noise(p, lo=1): s = np.where(k >= lo, k ** -p, 0); n = np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * s).real; return n / n.std()
a, b, w = noise(2.4, 2), noise(2.2, 3), noise(1.5, 2); v = np.exp(-np.abs(a + b * .3) * 34) * np.clip(w + .6, 0, 2) + .5 * np.exp(-np.abs(b) * 40) * np.clip(noise(1.7, 2), 0, 2); base = .028 + .012 * np.clip(noise(1.3, 4), -1, 2)
save(np.stack([base + v * .34, base + v * .31, base * 1.08 + v * .28], -1), 'pedra_cor', 88)
# céu: faixa acima do horizonte do HDRI, com o pôr do sol no meio, mais escuro e azul (fim do crepúsculo)
h = np.load(f'{src}/hdr/the_sky_is_on_fire.npy').astype(np.float32); W = h.shape[1]; cx = int(W * .665); h = np.roll(h, W // 2 - cx, 1)
x0, x1, y0, y1 = W // 2 - 620, W // 2 + 620, 60, 498; c = h[y0:y1, x0:x1]; e = .62 / np.percentile(c.mean(-1), 97); c = c * e
t = np.linspace(0, 1, c.shape[0])[:, None, None]; cool = np.array([.42, .58, 1.12]) * (1 - t) + np.array([1.02, .74, .8]) * t; lum = c.mean(-1, keepdims=True); c = lum + (c - lum) * 1.12; c = np.clip(c, 0, None) * cool * (.42 + .75 * t ** 1.5)
blue = np.array([.045, .075, .19]) * (1 - t) + np.array([.17, .13, .26]) * t; c = (c / (1 + c * .9)) * np.array([.82, .7, .92]) * np.array([.23, .27, .36]) + blue * .42
c = c / (1 + c * .35); save(c ** (1 / 2.2), 'ceu', 90, (2048, 720))
