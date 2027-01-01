# Texturas da NeewHonor City. Uso: python3 texturas.py <pasta com tex/ e hdr/ do Poly Haven> <referencias/> <city/assets/tex>
import sys, os, cv2, numpy as np
from PIL import Image
src, ref, out = sys.argv[1:4]; os.makedirs(out, exist_ok=True); rng = np.random.default_rng(11)
def L(t, m, n=1024): return np.asarray(Image.open(f'{src}/tex/{t}/{m}.jpg').convert('RGB').resize((n, n), Image.LANCZOS)).astype(np.float32) / 255
def save(a, n, q=84, size=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); im = im.resize(size, Image.LANCZOS) if size else im; im.save(f'{out}/{n}.webp', quality=q, method=6)
def tint(t, mul, sat=1, gam=1, con=1):
    d = L(t, 'Diffuse') ** gam; g = d.mean(-1, keepdims=True); d = g + (d - g) * sat; m = d.mean((0, 1), keepdims=True); return (m + (d - m) * con) * np.array(mul)
def orm(t, r0, r1): a = L(t, 'arm'); a[..., 1] = r0 + a[..., 1] * (r1 - r0); a[..., 2] = 0; return a
S = (512, 512)
def trio(n, t, mul, sat=1, gam=1, con=1, r=(.2, .8), big=False, o=True):
    save(tint(t, mul, sat, gam, con), n + '_cor', 82, None if big else S); save(L(t, 'nor_gl'), n + '_nor', 84, None if big else S)
    if o: save(orm(t, *r), n + '_orm', 80, (256, 256))
trio('paralelo', 'cobblestone_square', (.62, .6, .62), .35, 1.1, 1.1, (.25, .75), True); trio('laje', 'granite_tile', (.5, .49, .52), .35, 1.1, 1, (.12, .5))
trio('reboco', 'white_plaster_02', (1.02, .98, .92), .5, 1, 1, o=False); trio('travertino', 'concrete_wall_008', (1.18, 1.06, .93), .6, .8, .8, o=False); trio('concreto2', 'concrete_wall_006', (.62, .6, .6), .4, 1, 1, o=False)
trio('barro', 'clay_roof_tiles_02', (1, .84, .76), .85, 1, 1.1, o=False); trio('deck', 'wood_floor_deck', (.85, .74, .66), .9, 1.1, 1.1, (.25, .8)); trio('rocha', 'rock_face_03', (.9, .82, .8), .6, 1, 1.2, o=False)

# ---------- calçada portuguesa: cada pedrinha guarda a distância até o próprio centro (R, G) e o tom com o rejunte (B) ----------
N, K = 1024, 36; c = N / K; gy, gx = np.mgrid[0:K, 0:K]; px = (gx + .5 + rng.uniform(-.2, .2, (K, K))) * c; py = (gy + .5 + rng.uniform(-.2, .2, (K, K))) * c; tone = rng.uniform(.74, 1, (K, K)); rot = rng.uniform(-.25, .25, (K, K))
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); d1 = np.full((N, N), 1e9, np.float32); d2 = d1.copy(); ox = np.zeros_like(d1); oy = ox.copy(); to = ox.copy(); ci, cj = (yy // c).astype(int), (xx // c).astype(int)
for di in (-1, 0, 1):
    for dj in (-1, 0, 1):
        i, j = ci + di, cj + dj; I, J = i % K, j % K; qx = px[I, J] + (j - J) / K * N; qy = py[I, J] + (i - I) / K * N; dx, dy = qx - xx, qy - yy; a = rot[I, J]; u = np.abs(dx * np.cos(a) + dy * np.sin(a)); v = np.abs(-dx * np.sin(a) + dy * np.cos(a)); d = (u ** 4 + v ** 4) ** .25
        n = d < d1; d2 = np.where(n, d1, np.minimum(d2, d)); ox = np.where(n, dx, ox); oy = np.where(n, dy, oy); to = np.where(n, tone[I, J], to); d1 = np.where(n, d, d1)
edge = np.clip((d2 - d1 - 1.2) / 5.5, 0, 1); edge = edge * edge * (3 - 2 * edge); spk = cv2.GaussianBlur(rng.standard_normal((N, N)).astype(np.float32), (0, 0), 1.3); spk /= spk.std(); tom = to * (.3 + .7 * edge) * (1 + .05 * spk)
Image.fromarray((np.clip(np.stack([ox / c / 2 + .5, oy / c / 2 + .5, tom], -1), 0, 1) * 255).astype(np.uint8)).save(f'{out}/mosaico.webp', quality=92, method=6)
h = cv2.GaussianBlur(edge, (0, 0), 1.6) * 5 + to * 2 + spk * .25; gxn = np.roll(h, -1, 1) - np.roll(h, 1, 1); gyn = np.roll(h, -1, 0) - np.roll(h, 1, 0); n = np.stack([-gxn, gyn, np.full_like(h, 1.6)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); save(n * .5 + .5, 'mosaico_nor', 84, S)

# ---------- tacos de madeira em espinha ----------
w = tint('oak_wood_planks', (.62, .42, .27), .9, 1.1, 1.1); tab = []; P = 128
for i in range(16): y = rng.integers(0, 1024 - P); tab.append(w[y:y + P] * rng.uniform(.78, 1.12))
pq = np.zeros((1024, 1024, 3), np.float32); q = P
for by in range(-8, 9):
    for bx in range(-8, 9):  # peças 4:1 alternando horizontal e vertical
        x0, y0 = (bx * 4 * 1 + by) * q, (by - bx * 4) * q + 0
        b = tab[(bx * 7 + by * 3) % 16]; s = int(abs(bx * 131 + by * 57) % 500); hb = b[:, s:s + 4 * q].copy(); hb[:2] *= .35; hb[:, :2] *= .35; v = tab[(bx * 5 + by * 11 + 4) % 16][:, s:s + 4 * q].copy(); v[:2] *= .35; v[:, :2] *= .35; v = v.transpose(1, 0, 2)
        for img, X, Y in ((hb, x0, y0), (v, x0 + 4 * q - 0, y0 - 3 * q)):
            ys = (np.arange(img.shape[0]) + Y); xs = (np.arange(img.shape[1]) + X); ok = (ys >= -4096) & (ys < 4096); pq[np.ix_(ys[ok] % 1024, xs % 1024)] = img[ok]
save(pq, 'taco_cor', 84, S)

# ---------- artes aprovadas, endireitadas e usadas como pintura de parede e telão ----------
def quad(f, q, W, H): im = cv2.imread(f'{ref}/{f}'); M = cv2.getPerspectiveTransform(np.float32(q), np.float32([[0, 0], [W, 0], [W, H], [0, H]])); return cv2.warpPerspective(im, M, (W, H), flags=cv2.INTER_CUBIC)[..., ::-1].astype(np.float32) / 255
j = quad('02_NH_Store_Barber_Ink.png', [(1086, 128), (1337, 262), (1337, 418), (1086, 362)], 1024, 420); m = np.clip((j[..., 0] - j[..., 2] - .17) / .17, 0, 1) * np.clip((j[..., 0] - .36) / .14, 0, 1); m = cv2.bilateralFilter(m.astype(np.float32), 7, .5, 3); m = np.clip((cv2.GaussianBlur(m, (0, 0), 1.3) - .36) / .28, 0, 1)
jz = cv2.warpPerspective(np.ones((941, 1672), np.float32), cv2.getPerspectiveTransform(np.float32([(1086, 128), (1337, 262), (1337, 418), (1086, 362)]), np.float32([[0, 0], [1024, 0], [1024, 420], [0, 420]])), (1024, 420))
t = np.zeros((941, 1672), np.float32); cv2.fillPoly(t, [np.int32([(1200, 308), (1318, 338), (1316, 392), (1200, 365)])], 1); t = cv2.warpPerspective(t, cv2.getPerspectiveTransform(np.float32([(1086, 128), (1337, 262), (1337, 418), (1086, 362)]), np.float32([[0, 0], [1024, 0], [1024, 420], [0, 420]])), (1024, 420)); m *= 1 - np.clip(cv2.GaussianBlur(t, (0, 0), 2) * 2, 0, 1); m[:, :12] = 0; m[:6] = 0; m[-5:] = 0; m[:, -8:] = 0; m[375:, 440:] = 0
Image.fromarray((m * 255).astype(np.uint8)).save(f'{out}/onca.webp', quality=88, method=6)
def nitido(a, k=.9): return np.clip(a + (a - cv2.GaussianBlur(a, (0, 0), 2.2)) * k, 0, 1)
save(nitido(quad('05_NH_Arena_Arsenal.png', [(440, 120), (958, 205), (958, 384), (440, 322)], 1024, 420)), 'telao', 84)
# painel de azulejos com ondas azuis, como no prédio da direita da vista geral
W, H = 1024, 512; y, x = np.mgrid[0:H, 0:W].astype(np.float32); cel = 11; jx = (x // cel), (y // cel); hs = np.modf(np.sin(jx[0] * 127.1 + jx[1] * 311.7) * 43758.5)[0]; hs = np.abs(hs); X, Y = jx[0] * cel + cel / 2, jx[1] * cel + cel / 2
f = Y + 62 * np.sin(X / 150 + .5) + 22 * np.sin(X / 61 + Y / 90) ; b = (f / 128) % 1; cor = np.where((b < .36)[..., None], np.array([.06, .16, .46]), np.where((b < .5)[..., None], np.array([.16, .36, .68]), np.array([.86, .84, .78]))); g = np.minimum(np.minimum(x % cel, cel - x % cel), np.minimum(y % cel, cel - y % cel)); save(cor * (.78 + .3 * hs[..., None]) * np.clip(.5 + g[..., None] * .5, .5, 1), 'azulejo', 84)
# céu do pôr do sol: faixa de 360 graus acima do horizonte, com o sol no meio; coral embaixo e violeta em cima
h = cv2.imread(f'{src}/hdr/the_sky_is_on_fire_2k.hdr', -1)[..., ::-1].astype(np.float32); W = h.shape[1]; h = np.roll(h, W // 2 - int(W * .665), 1)[:508]; h = h / np.percentile(h[:470].mean(-1), 92) * .62
R = h.shape[0]; ang = (np.arange(W) / W - .5) * 360  # casas, morros e postes da foto somem: ali entra o próprio céu borrado na horizontal
fora = np.clip((np.abs(ang) - 56) / 14, 0, 1)[None, :]; linha = np.arange(R)[:, None]; m = np.clip((linha - (R - 84)) / 16, 0, 1) * fora; poste = np.clip(1 - np.abs(ang + 159) / 14, 0, 1)[None, :] * 2; m = np.maximum(m, np.clip(poste, 0, 1) * np.clip((linha - (R - 260)) / 20, 0, 1))
m = np.maximum(m, np.clip((linha - (R - 6)) / 3, 0, 1)); f = h.copy()
for y in range(R - 84, R): f[y] = f[R - 84 + (y - R + 84) // 14] * (1 - fora[0][:, None]) + f[R - 88] * fora[0][:, None] if y < R - 6 else f[R - 8]
w = np.concatenate([f, f, f], 1); w = cv2.blur(w, (260, 1)); w = cv2.GaussianBlur(w, (0, 0), 8)[:, W:2 * W]; h = h * (1 - m[..., None]) + w * m[..., None]
t = np.linspace(0, 1, R)[:, None, None]; az = np.abs(np.linspace(-1, 1, W))[None, :, None]; lum = h.mean(-1, keepdims=True); c = np.clip(lum + (h - lum) * 1.6, 0, None); c = c / (1 + c * .5); mul = np.array([.72, .6, 1.0]) * (1 - t) + np.array([1.3, .74, .74]) * t; c = c * mul * (.6 + .62 * t ** 1.2) * (1.08 - .3 * az); c = np.clip(c, 0, 1)
np.save(f'{src}/hdr/ceu_linear.npy', (h * mul * (1.08 - .3 * az)).astype(np.float32)); save(c ** (1 / 2.2), 'ceu', 90, (2048, 508))
print({f: os.path.getsize(f'{out}/{f}') // 1024 for f in sorted(os.listdir(out))})
# quatro cômodos acesos vistos de fora (janelas dos prédios) e o mural do estúdio de dança
def comodo(i, n=256):
    r = np.random.default_rng(40 + i); y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n; a = np.stack([.62 - .2 * y, .36 - .14 * y, .16 - .06 * y], -1); px, py = r.uniform(.3, .7), r.uniform(.15, .35); a += np.array([1, .68, .34]) * (.9 * np.exp(-((x - px) ** 2 + (y - py) ** 2) * 16))[..., None]
    def ret(x0, x1, y0, y1, c): a[int(y0 * n):int(y1 * n), int(x0 * n):int(x1 * n)] = np.array(c) * (.8 + .4 * a[int(y0 * n):int(y1 * n), int(x0 * n):int(x1 * n)])
    ret(0, 1, .88, 1, (.2, .1, .05)); ret(.1, .62, .66, .88, (.34, .27, .2)) if i % 2 else ret(.3, .95, .7, .88, (.16, .1, .07)); ret(.68, .88, .28, .62, (.24, .15, .09)); ret(.7, .86, .31, .59, (.75, .55, .34)); ret(px - .01, px + .01, 0, py, (.05, .03, .02))
    for s in (0, 1): k = np.clip((.2 - np.abs(x - s)) / .03, 0, 1)[..., None]; c = (np.array([.72, .52, .33]) * (.55 + .3 * np.sin(x * 130) + .2 * (1 - y))[..., None]); a = a * (1 - k) + c * k
    return a
save(np.vstack([np.hstack([comodo(0), comodo(1)]), np.hstack([comodo(2), comodo(3)])]), 'quarto', 82)
m = quad('04_NH_Dance.png', [(645, 60), (850, 108), (850, 360), (600, 322)], 768, 480); m = nitido(cv2.bilateralFilter(quad('04_NH_Dance.png', [(530, 20), (852, 105), (852, 362), (530, 322)], 768, 484), 5, .12, 4), .6)
save(m, 'mural', 84)
