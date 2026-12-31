# Gera as pinturas das armas (assets/skins/pintura/NN.webp): padrões 1024x1024 que se repetem sem emenda.
# Uso: python3 padroes.py [saida] [NN ...]   (precisa de numpy, scipy e opencv-python-headless)
import cv2, numpy as np, os, sys
from scipy.spatial import cKDTree
N = 1024; Y, X = np.mgrid[0:N, 0:N].astype('float32') / N
rng = np.random.default_rng
def noise(seed, lo, hi, ax=1, ay=1, p=1.2):  # ruído periódico: só frequências inteiras
    f = np.fft.fft2(rng(seed).normal(size=(N, N))); k = np.fft.fftfreq(N) * N
    r = np.hypot(k[None] * ax, k[:, None] * ay); f[(r < lo) | (r > hi)] = 0; f /= np.maximum(r, 1) ** p
    a = np.real(np.fft.ifft2(f)); return ((a - a.mean()) / a.std()).astype('float32')
def hx(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], 'float32')
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * (t[..., None] if np.ndim(t) == 2 else t)
def flat(h): return np.ones((N, N, 3), 'float32') * hx(h)
def ramp(t, stops):
    xs = [s[0] for s in stops]; cs = np.array([hx(s[1]) for s in stops]); return np.dstack([np.interp(t, xs, cs[:, i]) for i in range(3)]).astype('float32')
def voro(seed, n, sx=1, sy=1, warp=0):  # Voronoi periódico: distâncias F1, F2 e índice
    P = rng(seed).random((n, 2)); al = np.concatenate([P + (i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)]); idx = np.tile(np.arange(n), 9)
    x, y = X, Y
    if warp: x = X + warp * noise(seed + 1, 2, 14); y = Y + warp * noise(seed + 2, 2, 14)
    d, i = cKDTree(al * (sx, sy)).query(np.dstack([x * sx, y * sy]).reshape(-1, 2), k=2)
    return d[:, 0].reshape(N, N), d[:, 1].reshape(N, N), idx[i[:, 0]].reshape(N, N)
def draw(img, fn, x, y, r):  # fn(img, x, y) repetido nas bordas
    for dx in (-N, 0, N):
        for dy in (-N, 0, N):
            if -r < x + dx < N + r and -r < y + dy < N + r: fn(img, x + dx, y + dy)
def poly(img, pts, c): cv2.fillPoly(img, [np.round(np.float32(pts) * 16).astype('int32')], tuple(map(float, hx(c) if isinstance(c, str) else c)), cv2.LINE_AA, 4)
def line(img, pts, c, w): cv2.polylines(img, [np.round(np.float32(pts) * 16).astype('int32')], False, tuple(map(float, hx(c) if isinstance(c, str) else c)), w, cv2.LINE_AA, 4)
def blur(a, s): return np.roll(cv2.GaussianBlur(np.pad(a, ((64, 64), (64, 64)) + ((0, 0),) * (a.ndim - 2), 'wrap'), (0, 0), s)[64:-64, 64:-64], 0, 0)
def shade(im, k): return im * (1 + k * noise(99, 30, 200, p=.6))[..., None]

def scales(cols, rows, fn):  # escamas/penas: a ponta de cada fileira cobre o começo da seguinte (rows par)
    w = 1 / cols; h = 1 / rows; R0 = np.floor(Y / h).astype(int)
    def one(r):
        o = (r % 2) * .5; c = np.floor(X / w - o); u = (X - (c + o + .5) * w) / (w * .5); v = Y / h - r
        return u, v, ((c % cols) * 7 + (r % rows) * 13).astype(int), np.hypot(u, np.maximum(v - 1, 0)) * ss(0, 1, v)
    A, B = one(R0 - 1), one(R0); top = np.hypot(A[0], A[1] - 1) < 1; out = np.where(top[..., None], fn(*A), fn(*B))
    drop = np.where(top, 0, np.clip(np.hypot(A[0], A[1] - 1) - 1, 0, 1)); return out * (1 - .5 * np.where(top, 0, 1 - ss(0, .3, drop)))[..., None]  # sombra da ponta de cima
def bolts(seed, n, w0, segs=26, step=26):  # raios que se ramificam: devolve a linha fina
    g = np.zeros((N, N), 'float32'); R = rng(seed)
    def go(x, y, a, w, L):
        for _ in range(L):
            a2 = a + R.normal(0, .55); nx, ny = x + np.cos(a2) * step, y + np.sin(a2) * step
            draw(g, lambda im, px, py: cv2.line(im, (int(px), int(py)), (int(px + nx - x), int(py + ny - y)), 1., max(1, int(w)), cv2.LINE_AA), x, y, 60)
            x, y = nx % N, ny % N
            if w > 1.5 and R.random() < .2: go(x, y, a + R.choice([-1, 1]) * R.uniform(.5, 1.1), w * .55, L // 2)
    for _ in range(n): go(R.random() * N, R.random() * N, R.uniform(-.6, .6) + R.choice([0, np.pi]), w0, segs)
    return g
def glow(base, g, core, halo, s1=3, s2=16, k=1.5):
    h = np.clip(blur(g, s2) * k * 2.2, 0, 1); m = np.clip(blur(g, s1) * k, 0, 1); im = mix(base, hx(halo), h * .75); im = mix(im, hx(halo) * .55 + hx(core) * .45, m); return mix(im, hx(core), np.clip(g, 0, 1))
def carbon(a='#15181f', b='#262b35'):
    n = 64; u = (X * n) % 2; v = (Y * n) % 2; t = np.where((np.floor(u) + np.floor(v)) % 2 < 1, np.sin(np.pi * (u % 1)), np.sin(np.pi * (v % 1))); return mix(flat(a), hx(b), t)
def blossom(im, x, y, r, a, c, c2):
    for k in range(5):
        t = a + k * 2 * np.pi / 5; p = [(x + np.cos(t + d) * q * r, y + np.sin(t + d) * q * r) for d, q in ((0, .08), (-.34, .5), (-.38, .8), (-.2, 1), (0, .86), (.2, 1), (.38, .8), (.34, .5))]
        poly(im, p, c); poly(im, [(x + np.cos(t + d) * q * r, y + np.sin(t + d) * q * r) for d, q in ((-.2, .1), (0, .62), (.2, .1))], c2)
    cv2.circle(im, (int(x), int(y)), max(2, int(r * .13)), tuple(map(float, hx('#ffd36b'))), -1, cv2.LINE_AA)
def star(im, x, y, r, c, a0=-np.pi / 2): poly(im, [(x + np.cos(a0 + k * np.pi / 5) * r * (1 if k % 2 == 0 else .42), y + np.sin(a0 + k * np.pi / 5) * r * (1 if k % 2 == 0 else .42)) for k in range(10)], c)

def p02():
    im = flat('#7f9a45')
    for s, c, t in ((1, '#4c6428', .25), (2, '#b9b373', .75), (3, '#20271a', .95)):
        a = noise(s * 11, 3, 40, 1.35, .75, 1.7); im = mix(im, hx(c), ss(t - .05, t + .03, a))
    return shade(im, .05)
def p03():
    im = mix(carbon('#04162a', '#0a3557'), hx('#0a4f86'), ss(.2, 1.6, noise(5, 1, 5)) * .5); g = np.zeros((N, N), 'float32'); R = rng(4)
    for i in range(46):
        x, y = R.integers(0, 32) * 32, R.integers(0, 32) * 32; a, b, c = R.integers(2, 6) * 32, R.choice([-64, -32, 32, 64]), R.integers(1, 6) * 32; w = int(R.choice([2, 3, 5]))
        def f(q, px, py): cv2.polylines(q, [np.int32([(px, py), (px + a, py), (px + a + abs(b), py + b), (px + a + abs(b) + c, py + b)])], False, 1., w, cv2.LINE_AA); cv2.circle(q, (int(px), int(py)), w + 4, 1., -1 if i % 2 else 2, cv2.LINE_AA)
        draw(g, f, x, y, 480)
    return glow(im, g, '#c8fbff', '#12b9ff', 2, 9, .9)
def p04():
    t = noise(7, 1, 220, .12, 3, .7) * .16 + np.sin(2 * np.pi * (X + Y * 2)) * .28 + .55; return ramp(t, [(0, '#8a5413'), (.35, '#cf9430'), (.6, '#f0bf57'), (1, '#ffe7a2')])
def p05():
    im = flat('#c4131f'); s = (X * 4 + Y * 2) % 1; im = mix(im, hx('#e6332f'), ss(.46, .47, s) * (1 - ss(.93, .94, s))); im = mix(im, hx('#5d0a14'), ((s > .95) & (s < .985)).astype('float32'))
    for i in range(4):
        for j in range(4): draw(im, lambda q, x, y: (star(q, x + 3, y + 4, 40, '#6d0a12'), star(q, x, y, 38, '#f6f4ef')), i * 256 + 64 + (j % 2) * 128, j * 256 + 90, 60)
    return shade(im, .04)
def p06():
    im = np.zeros((N, N, 3), 'float32'); a = cv2.resize(noise(21, 2, 16, .8, 1.2, 1.4), (64, 64), interpolation=cv2.INTER_NEAREST) + rng(3).normal(0, .16, (64, 64)); a = np.kron(a, np.ones((16, 16)))
    for t, c in ((-9, '#6f4c33'), (-1.1, '#a86d43'), (-.45, '#d9b27a'), (.5, '#f0dba8'), (1.35, '#b98652')): im[a > t] = hx(c)
    return shade(im, .05)
def p07():
    f1, f2, i = voro(9, 150, 2.6, 1, .006); R = rng(8); t = R.random(150)[i]; g = R.normal(size=(150, 2))[i]; tilt = (g[..., 0] * (X - .5) + g[..., 1] * (Y - .5)) * 0
    im = ramp(t, [(0, '#0f3f8f'), (.3, '#2f86dc'), (.6, '#7fd6fb'), (.85, '#c9f3ff'), (1, '#ffffff')]); im = mix(im, hx('#ffffff'), (1 - ss(.004, .016, f2 - f1)) * .75); im = mix(im, hx('#0c2f73'), ss(.05, .22, f1) * .35); return shade(im, .06)
def p08():
    im = ramp(.5 + .22 * noise(31, 1, 4), [(0, '#1b0b4d'), (.5, '#43189a'), (1, '#7a3bf0')]); R = rng(12)
    for k in range(260):
        y = R.integers(0, 128) * 8; h = int(R.choice([4, 8, 8, 16, 24])); w = int(R.gamma(2, 45)); x = R.integers(0, N); c = R.choice(['#ff2fc0', '#ff2fc0', '#f7d8ff', '#28e6ff', '#7c49ff', '#2a0f70'])
        for d in (0, -N): cv2.rectangle(im, (int(x + d), int(y)), (int(x + d + w), int(y + h - 2)), tuple(map(float, hx(c))), -1)
    im[::8] *= .8; return im
def p09():
    s = (X * 4 + Y * 4) % 1; im = mix(carbon('#17191d', '#2a2d33'), hx('#ffcf21'), ss(.5, .505, s) * (1 - ss(.995, 1, s))); w = ss(1.35, 1.6, noise(41, 6, 120, p=.8)); return shade(mix(im, hx('#3b3a36'), w * .85), .05)
def p10():
    im = mix(flat('#fbeef3'), hx('#f4c6d8'), ss(-.2, 1.8, noise(51, 1, 6)) * .7); R = rng(6)
    for k in range(7):
        x, y, a = R.random() * N, R.random() * N, R.uniform(-.7, -.2); pts = [(0, 0)]
        for j in range(7): a += R.normal(0, .3); pts.append((pts[-1][0] + np.cos(a) * 52, pts[-1][1] + np.sin(a) * 52))
        draw(im, lambda q, px, py: [line(q, [(px + u[0], py + u[1]), (px + v[0], py + v[1])], '#5b2f3b', max(2, 8 - j)) for j, (u, v) in enumerate(zip(pts, pts[1:]))], x, y, 420)
        for j in range(8): p = pts[R.integers(1, 8)]; c = R.choice(['#f58ab4', '#ffb3cf', '#e0527f']); draw(im, lambda q, px, py, r=R.uniform(22, 46), a=R.random() * 6: blossom(q, px, py, r, a, c, '#c22c61'), x + p[0] + R.normal(0, 26), y + p[1] + R.normal(0, 26), 520)
    for k in range(70): a = R.random() * 6; draw(im, lambda q, px, py: poly(q, [(px + np.cos(a + d) * r, py + np.sin(a + d) * r) for d, r in ((0, 13), (.9, 7), (2.6, 9), (3.7, 9), (5.4, 7))], '#f79bbd'), R.random() * N, R.random() * N, 20)
    return im
def p11():
    f = X * 9 + .55 * noise(61, 1, 7) + .22 * np.sin(2 * np.pi * Y * 3); s = np.abs((f % 1) - .5) * 2; w = .52 + .3 * np.sin(2 * np.pi * (Y * 2 + X * 3)) + .1 * noise(62, 3, 30)
    im = ramp(.5 + .25 * noise(63, 1, 6), [(0, '#e0560c'), (.5, '#ff8a1f'), (1, '#ffc04d')]); return shade(mix(im, hx('#120d0c'), ss(w - .03, w + .05, s)), .06)
def p12():
    f1, f2, i = voro(71, 46, 1, 1, .018); e = f2 - f1; m = ss(-.1, 1.9, noise(72, 1, 6)); r = noise(73, 8, 200, p=1); im = mix(flat('#17120f'), hx('#4a3f3a'), ss(-1.5, 2, r)) * (.55 + .5 * ss(0, .05, e))[..., None]
    w = .004 + .012 * m; im = mix(im, hx('#ff3a05'), (1 - ss(w, w * 4.5, e)) * m); im = mix(im, hx('#ff8a1c'), (1 - ss(w * .6, w * 1.7, e)) * m); return mix(im, hx('#ffe9a0'), (1 - ss(w * .1, w * .8, e)) * m)
def p13():
    im = mix(flat('#efe3c4'), hx('#d9c69a'), ss(-.5, 1.5, noise(81, 1, 8)) * .6); out = im
    for k in range(5):  # cinco ondas, da mais longe para a mais perto
        x = X + k * .37; y0 = k * .2 + .07 * np.sin(2 * np.pi * (x * 2)) + .035 * np.sin(2 * np.pi * (x * 5 + .2)) + .012 * noise(82 + k, 5, 26); d = (Y - y0) % 1
        b = d < .15; st = (d * 46 + .6 * np.sin(2 * np.pi * x * 3)) % 1; c = mix(ramp(d / .15, [(0, '#2f7fb0'), (.4, '#1c5790'), (1, '#0f2f63')]), hx('#9fd0de'), ((st > .72) & (d > .025)).astype('float32') * .7)
        foam = d < .022 + .012 * noise(90 + k, 14, 60, p=.6); c[foam] = hx('#fffaf0'); fade = 1 - ss(.115, .15, d); out = np.where(b[..., None], mix(out, c, fade), out)
    f = ss(1.9, 2.1, noise(95, 40, 90, p=0)); return mix(out, hx('#fffdf5'), f * .8)
def p14():
    im = shade(flat('#14171b'), .25); a = noise(101, 3, 18, p=1.2); g = ss(1.02, 1.08, a); R = rng(14); ys, xs = np.where(g > .9)
    for k in R.choice(len(ys), 90): L = int(R.gamma(2, 38)); w = int(R.integers(5, 13)); draw(g, lambda q, px, py: (cv2.line(q, (int(px), int(py)), (int(px), int(py) + L), 1., w, cv2.LINE_AA), cv2.circle(q, (int(px), int(py) + L), int(w * .75), 1., -1, cv2.LINE_AA)), xs[k], ys[k], 340)
    for k in range(420): draw(g, lambda q, px, py: cv2.circle(q, (int(px), int(py)), int(R.gamma(1.4, 2.4)) + 1, 1., -1, cv2.LINE_AA), R.random() * N, R.random() * N, 20)
    g = np.clip(g, 0, 1); e = np.clip(g - blur(g, 7), 0, 1); return mix(im, ramp(.75 - e * 1.1, [(0, '#f6ff9a'), (.5, '#c4f51e'), (1, '#8fd00c')]), g)
def p15():
    n = 4; u = (X * n) % 1 - .5; v = (Y * n) % 1 - .5; r = np.hypot(u, v); a = np.arctan2(v, u); im = mix(flat('#f6f4ec'), hx('#dfe6ee'), ss(-.5, 2, noise(111, 2, 20)) * .6); B, D, L = hx('#2454c5'), hx('#12327f'), hx('#8fb4ee')
    def pt(m, c): nonlocal im; im = mix(im, c, m)
    E = .006; pet = r - (.12 + .15 * np.abs(np.cos(4 * a)) ** .7); pt(1 - ss(-E, E, pet), B); pt(1 - ss(-E, E, r - (.05 + .15 * np.abs(np.cos(4 * a)) ** 2.2)), L); pt(1 - ss(-E, E, r - (.03 + .1 * np.abs(np.cos(4 * a + np.pi / 2)) ** 2)), D); pt(1 - ss(.032, .04, r), hx('#f6f4ec'))
    pt(1 - ss(.004, .011, np.abs(r - .32)), D); pt((1 - ss(.012, .018, np.abs(r - .345 - .014 * np.cos(16 * a)))) * .9, B)
    U, V = .5 - np.abs(u), .5 - np.abs(v); q = np.hypot(U, V); b = np.arctan2(V, U); pt(1 - ss(-E, E, q - (.07 + .11 * np.abs(np.cos(2 * b)) ** .8)), B); pt(1 - ss(-E, E, q - (.03 + .08 * np.abs(np.cos(2 * b)) ** 2)), L); pt(1 - ss(.004, .01, np.abs(q - .2 - .01 * np.cos(12 * b))), D)
    pt((np.minimum(U, V) < .006).astype('float32') * .55, hx('#9aa6b8')); return im
def p16():
    t = X * 2 + Y * 2 + .2 * noise(121, 1, 4) + .03 * noise(122, 4, 12); im = ramp(t % 1, [(0, '#6fe3e6'), (.18, '#a7b6ff'), (.36, '#e58bf0'), (.52, '#ff9dbb'), (.66, '#b98cff'), (.84, '#4aa9e8'), (1, '#6fe3e6')])
    return mix(mix(im, hx('#3b2a86'), ss(.55, 1, np.cos(2 * np.pi * (t * 2 + .6))) * .45), 255., ss(.8, 1, np.cos(2 * np.pi * (t * 3 + .2))) * .55)
def p17():
    R = rng(1).random(4000)
    def f(u, v, i, r): c = ramp(np.clip(.15 + .75 * (1 - r) + .35 * (R[i % 4000] - .5), 0, 1), [(0, '#042b1f'), (.45, '#0f7a50'), (.8, '#2fc582'), (1, '#a4f3bd')]); c = mix(c, hx('#0a4a33'), (np.abs(u) < .05) * .5); return mix(c, hx('#d9a53f'), ss(.86, .92, r)) * (1 - .55 * ss(.965, 1, r))[..., None]
    im = scales(12, 18, f); return mix(im, im * hx('#ffd98a') / 255 * 1.2, ss(.4, 1.6, noise(131, 1, 4)) * .7)
def p18():
    a = noise(141, 1, 60, p=1.9); b = noise(142, 1, 60, p=1.9); im = ramp(.42 + .24 * a, [(0, '#07051c'), (.35, '#24107a'), (.6, '#6a2fd6'), (.8, '#c86bff'), (1, '#ffd9ff')]); im = mix(im, hx('#1f7bff'), ss(.4, 2, b) * .6); im = mix(im, hx('#05030f'), ss(.3, 1.8, -b) * .75); g = np.zeros((N, N), 'float32'); R = rng(5)
    for k in range(520): draw(g, lambda q, px, py: cv2.circle(q, (int(px * 8), int(py * 8)), int(R.gamma(1.2, 9)) + 6, 1., -1, cv2.LINE_AA, 3), R.random() * N, R.random() * N, 10)
    for k in range(16): r = R.uniform(10, 24); draw(g, lambda q, px, py: (cv2.line(q, (int(px - r), int(py)), (int(px + r), int(py)), .9, 1, cv2.LINE_AA), cv2.line(q, (int(px), int(py - r)), (int(px), int(py + r)), .9, 1, cv2.LINE_AA)), R.random() * N, R.random() * N, 30)
    return glow(im, g, '#ffffff', '#b98cff', 1.5, 6, .7)
def feathers(cols, rows, st, edge, barb):
    R = rng(2).random(4000)
    def f(u, v, i, r):
        t = np.clip(v / 2, 0, 1); c = ramp(np.clip(t + .16 * (R[i % 4000] - .5), 0, 1), st); b = .5 + .5 * np.sin((v * 1.0 - np.abs(u) * 1.2) * 34); c = c * (1 - barb * b)[..., None]; c = mix(c, hx(edge), (1 - ss(.02, .07, np.abs(u))) * .85); return mix(c, hx(edge), ss(.88, .94, r)) * (1 - .5 * ss(.965, 1, r))[..., None]
    return scales(cols, rows, f)
def p19(): return feathers(9, 8, [(0, '#b99d6c'), (.35, '#e9dcc0'), (1, '#fffaf0')], '#cf9d42', .13)
def p20():
    im = mix(flat('#0d0c10'), hx('#2b1216'), ss(-.4, 1.8, noise(151, 1, 7))); R = rng(16)
    for k in range(6):
        cx, cy = R.random() * N, R.random() * N
        for j in range(5): draw(im, lambda q, px, py, r=58 - j * 8: [cv2.circle(q, (int(px), int(py)), max(2, r - z), tuple(map(float, hx(c))), t, cv2.LINE_AA) for z, c, t in ((0, '#a9a3a6', -1), (5, '#3b363b', -1), (18, '#8d878b', 3), (30, '#6d676c', 2))], cx + j * 62, cy + 24 * np.sin(j * 1.9), 90)
    for k in range(6):
        x, y, a = R.random() * N, R.random() * N, R.uniform(.2, .9); pts = [(0, 0)]
        for j in range(7): a += R.normal(0, .35); pts.append((pts[-1][0] + np.cos(a) * 54, pts[-1][1] + np.sin(a) * 54))
        draw(im, lambda q, px, py: [line(q, [(px + u[0], py + u[1]), (px + v[0], py + v[1])], '#5c0f16', max(2, 9 - j)) for j, (u, v) in enumerate(zip(pts, pts[1:]))], x, y, 440)
        for j in range(9): p = pts[R.integers(1, 8)]; draw(im, lambda q, px, py, r=R.uniform(22, 48), a=R.random() * 6, c=str(R.choice(['#e0202c', '#f2434a', '#b4101f'])): blossom(q, px, py, r, a, c, '#6d0711'), x + p[0] + R.normal(0, 28), y + p[1] + R.normal(0, 28), 540)
    return im
def p21():
    im = ramp(.35 + .2 * noise(161, 1, 40, p=1.7), [(0, '#07050f'), (.5, '#1c0f3f'), (1, '#4a22a0')]); return glow(im, bolts(3, 8, 6), '#ffffff', '#8f45ff', 2.4, 15, 1.1)
def p22():
    R = rng(7).random(4000); w = .5 + .5 * np.sin(2 * np.pi * (X + 2 * Y + .1 * noise(171, 1, 4)))
    def f(u, v, i, r): c = ramp(np.clip(.08 + .62 * (1 - r) + .3 * (R[i % 4000] - .5) + .24 * w, 0, 1), [(0, '#03182c'), (.35, '#0b4a72'), (.65, '#14a3a6'), (1, '#a5fff0')]); c = mix(c, hx('#05304c'), (np.abs(u) < .045) * .45); return mix(c, hx('#4ff2dc'), ss(.88, .93, r) * (.35 + .65 * w)) * (1 - .6 * ss(.96, 1, r))[..., None]
    im = scales(13, 20, f); g = np.zeros((N, N), 'float32'); q = np.abs(Y - .5 - .16 * np.sin(2 * np.pi * X) - .05 * np.sin(2 * np.pi * (3 * X + .3))); g = 1 - ss(.004, .009, q); return glow(im, g.astype('float32'), '#dcfff8', '#25e0c8', 2, 12, .8)
def p23():
    im = feathers(8, 8, [(0, '#2c0104'), (.45, '#7d070c'), (.8, '#d0210d'), (1, '#ff7a1c')], '#f0a53a', .3); f = ss(.5, 2.2, noise(181, 1, 8)); return mix(im, np.clip(im * 1.35 + hx('#401000'), 0, 255), f * .7)
def p24():
    v = np.abs(noise(191, 2, 40, p=1.5)); v2 = np.abs(noise(192, 4, 90, p=1.4)); im = mix(flat('#0c0d12'), hx('#3a3d48'), ss(-.2, 2.4, noise(193, 1, 60, p=1.6)) * .9); im = mix(im, hx('#8b8f9c'), (1 - ss(0, .035, v2)) * .5)
    g = (1 - ss(.01, .07, v)) * ss(-1.8, -.5, noise(194, 1, 5)); im = glow(im, g.astype('float32'), '#fff0b8', '#ffae22', 2, 12, .9)
    return im
def save_motif(num, im, al, out): cv2.imwrite(f'{out}/{num}_d.webp', np.clip(np.dstack([im[:, :, ::-1], al * 255]), 0, 255).astype('uint8'), [cv2.IMWRITE_WEBP_QUALITY, 86])
def m24(out):  # a torre da arena com o eclipse no topo
    H, W = 712, 1024; yy, xx = np.mgrid[0:H, 0:W].astype('float32'); cx, cy = 512, 205; im = np.ones((H, W, 3), 'float32') * hx('#0b0c11'); r = np.hypot(xx - cx, yy - cy); th = np.arctan2(yy - cy, xx - cx); G = hx('#ffb92e')
    n = cv2.resize(noise(301, 2, 30, p=1.3), (W, H)); ray = np.clip(1 - np.abs(((th * 9 / np.pi + n * .35) % 1) - .5) * 5, 0, 1) * np.exp(-(r - 150) / 170) * (r > 150); im = mix(im, G, np.clip(ray, 0, 1) * .85)
    im = mix(im, G, np.exp(-np.abs(r - 150) / 14)); im = mix(im, hx('#fff0b8'), np.exp(-((r - 150) / 3.5) ** 2)); im[r < 144] = hx('#08080c')
    for R_, w in ((205, 2), (262, 1.6), (330, 1.3)): im = mix(im, G, np.exp(-((np.hypot((xx - cx), (yy - cy) * 1.25) - R_) / w) ** 2) * .8)
    im = mix(im, G, np.exp(-r / 48)); poly(im, [(cx, cy), (330, 712), (694, 712)], '#ffc552'); poly(im, [(cx, cy + 26), (346, 712), (540, 712)], '#3b3e49'); poly(im, [(cx, cy + 26), (540, 712), (678, 712)], '#14151b'); line(im, [(cx + 1, cy + 30), (540, 712)], '#ffe9ac', 7)
    R = rng(9)
    for k in range(9):
        y = cy + 90 + k * 46; f = (y - cy) / (712 - cy); x = cx - 160 * f; pts = [(x + (320 * f) * t, y + R.normal(0, 13)) for t in np.linspace(0, 1, 8)]; line(im, pts[:R.integers(4, 9)], '#ffc04a', 4)
    cv2.circle(im, (cx, cy), 34, (255., 246., 214.), -1, cv2.LINE_AA); e = np.maximum(np.abs(xx - cx) / 500, np.abs(yy - H / 2) / 348); al = 1 - ss(.72, .98, e); save_motif('24', im, al, out)
def m23(out):  # asa de fogo aberta
    H, W = 712, 1024; im = np.ones((H, W, 3), 'float32') * hx('#5a0509'); al = np.zeros((H, W), 'float32'); ox, oy = 215, 560
    for ring, (L0, w0, n) in enumerate(((790, 60, 13), (560, 50, 11), (350, 40, 9))):
        for k in range(n):
            t = k / (n - 1); a = -np.pi * (.03 + .5 * t); L = L0 * (1 - .28 * t); d = np.array([np.cos(a), np.sin(a)]); nr = np.array([-d[1], d[0]]); o = np.array([ox, oy]); q = np.linspace(0, 1, 24); wd = w0 * np.sin(np.pi * np.clip(q * .92 + .06, 0, 1)) ** .6; bend = 60 * q ** 2 * (1 - t)
            cl = o + d * (q[:, None] * L) + np.array([0, -1]) * bend[:, None]; up, dn = cl + nr * wd[:, None] * .5, cl - nr * wd[:, None] * .5; P = np.vstack([up, dn[::-1]])
            for s_, c in ((1.16, '#ffcf63'), (1, ['#c3130f', '#e8380f', '#ff7a1c'][ring])): m = P.mean(0) * 0 + cl.repeat(1, 0).mean(0); Q = np.vstack([cl + nr * wd[:, None] * .5 * s_, (cl - nr * wd[:, None] * .5 * s_)[::-1]]); poly(im, Q, c); 
            poly(im, np.vstack([cl[:14], (cl - nr * wd[:, None] * .5)[:14][::-1]]), ['#7d0709', '#b51a0c', '#e8480f'][ring]); line(im, cl, '#ffe29a', 4); mk = np.zeros((H, W, 3), 'float32'); poly(mk, P, (1., 1., 1.)); al = np.maximum(al, mk[..., 0])
    e = np.minimum(np.minimum(np.mgrid[0:H, 0:W][1], W - np.mgrid[0:H, 0:W][1]), np.minimum(np.mgrid[0:H, 0:W][0], H - np.mgrid[0:H, 0:W][0])); al = cv2.GaussianBlur(al, (0, 0), 2.5) * ss(4, 60, e.astype('float32')); save_motif('23', im, al, out)
if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '../../assets/skins/pintura'); os.makedirs(out, exist_ok=True)
    for i in sys.argv[2:] or [f'{k:02d}' for k in range(2, 25)]:
        im = np.clip(globals()['p' + i](), 0, 255).astype('uint8'); cv2.imwrite(f'{out}/{i}.webp', im[:, :, ::-1], [cv2.IMWRITE_WEBP_QUALITY, 80])
        if 'm' + i in globals(): globals()['m' + i](out)
