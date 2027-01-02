# Mais quatro faixas originais do Club, geradas por conta (sem amostras de terceiros), que emendam ao repetir. Uso: python3 faixas.py <pasta de saida>   (precisa de ffmpeg)
import numpy as np, sys, subprocess, pathlib, json
SR = 44100; T = lambda d: np.arange(int(d * SR)) / SR; f = lambda m: 440 * 2 ** ((m - 69) / 12); out = pathlib.Path(sys.argv[1])
def lp(x, c): X = np.fft.rfft(x, len(x) * 2); q = np.fft.rfftfreq(len(x) * 2, 1 / SR); return np.fft.irfft(X / (1 + (q / c) ** 4) ** .5)[:len(x)]
def hp(x, c): return x - lp(x, c)
env = lambda t, d, a=300, r=60: np.minimum(1, t * a) * np.minimum(1, (d - t) * r)
class Faixa:
    def __init__(s, bpm, bars, seed): s.b = 60 / bpm; s.N = int(bars * 4 * s.b * SR); s.bars = bars; s.L = np.zeros((s.N, 2)); s.rng = np.random.default_rng(seed); s.cache = {}
    def put(s, sig, t, g=1, pan=0):
        n = len(sig); i = int(t * SR) % s.N; a = (pan + 1) * np.pi / 4; k = min(n, s.N - i); v = np.stack([np.cos(a) * sig, np.sin(a) * sig], 1) * g * 1.2; s.L[i:i + k] += v[:k]
        if n > k: s.L[:n - k] += v[k:]
    def ruido(s, d): return s.rng.standard_normal(int(d * SR))
    def fim(s, nome, bomba=0, ganho=.9):
        m = s.L
        if bomba: m = m * (1 - bomba * np.exp(-((np.arange(s.N) / SR) % s.b) * 11))[:, None]
        m = np.tanh(m * ganho); m *= .82 / np.abs(m).max(); pre = int(.25 * SR); x = np.concatenate([m[-pre:], m, m[:pre * 2]])
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-b:a', '112k', str(out / f'{nome}.mp3')], input=(x * 32767).astype('<i2').tobytes(), check=True); print(json.dumps({nome: {'dur': round(s.N / SR, 3), 'volta': [.25, round(.25 + s.N / SR, 3)]}}))
# instrumentos
def bumbo(d=.34, base=46, g=9.5, q=9): t = T(d); return np.sin(2 * np.pi * (base * t + g * (1 - np.exp(-t * 32)))) * np.exp(-t * q)
def grave808(n, d): t = T(d); return np.tanh(1.6 * np.sin(2 * np.pi * (f(n) * t + 1.5 * (1 - np.exp(-t * 30)))) * np.exp(-t * 1.6)) * env(t, d, 400, 40)
def palma(r): t = T(.22); return hp(lp(r, 5200), 900)[:len(t)] * (np.exp(-t * 24) + .7 * np.exp(-((t - .012) / .004) ** 2))
def chimbal(r, d, q): t = T(d); return hp(r, 7000)[:len(t)] * np.exp(-t * q)
def rhodes(ns, d, br=1):
    t = T(d); s = np.zeros(len(t))
    for n in ns:
        w = f(n); m = np.exp(-t * 5) * 1.4 * br
        for de in (-.0014, .0014): s += np.sin(2 * np.pi * w * (1 + de) * t + m * np.sin(4 * np.pi * w * t)) * np.exp(-t * 1.9) / len(ns)
    return s * env(t, d)
def violao(n, d=.9): # corda dedilhada (Karplus-Strong)
    P = int(SR / f(n)); r = np.random.default_rng(n).uniform(-1, 1, P); r = lp(r, 3800); y = np.zeros(int(d * SR)); k = len(y) // P + 1; b = r.copy(); o = []
    for _ in range(k): o.append(b); b = .994 * (.5 * b + .5 * np.roll(b, 1))
    y = np.concatenate(o)[:len(y)]; t = T(d)[:len(y)]; return y * env(t, d, 800, 30) * 1.4
def baixo(n, d): t = T(d); w = f(n); return np.tanh((np.sin(2 * np.pi * w * t) + .4 * np.sin(4 * np.pi * w * t) * np.exp(-t * 9)) * 1.3) * env(t, d, 250, 70)
def serra(ns, d, c): t = T(d); s = sum(((f(n) * k * t + .13 * n) % 1 - .5) for n in ns for k in (1.004, 1, .996)); return lp(s / len(ns), c) * env(t, d, 60, 20)
def sino(n, d=.7): t = T(d); return np.sin(2 * np.pi * f(n) * t + 1.1 * np.exp(-t * 9) * np.sin(6 * np.pi * f(n) * t)) * np.exp(-t * 6) * env(t, d, 500)
def tambor(n, d=.28): t = T(d); return np.sin(2 * np.pi * (f(n) * t + 1.2 * (1 - np.exp(-t * 40)))) * np.exp(-t * 13)

def orla(): # deep house, 116
    m = Faixa(116, 32, 3); b = m.b; r = m.ruido(.4); K, P, H, O = bumbo(), palma(r), chimbal(r, .05, 95), chimbal(r, .25, 15); PR = [(40, (55, 59, 62, 66)), (45, (55, 59, 60, 64)), (38, (54, 57, 61, 64)), (43, (54, 57, 59, 62))]; MEL = [78, None, None, 74, None, 76, None, None, 71, None, 74, None, None, 69, None, None]
    for c in range(32):
        t0 = c * 4 * b; root, ch = PR[c % 4]; part = c // 8
        for q in range(4):
            if part != 2 or c % 8 > 3: m.put(K, t0 + q * b, .9)
            m.put(O, t0 + (q + .5) * b, .13, .2); q % 2 and m.put(P, t0 + q * b, .24)
        for s in range(16): m.put(H, t0 + s * b / 4 + (.014 if s % 2 else 0), (.04, .07, .05, .1)[s % 4], -.3)
        for s, n, d in ((0, 0, .32), (5, 0, .15), (6, 7, .15), (9, 12, .15), (11, 0, .2), (14, 10, .15)): m.put(baixo(root + n, d), t0 + s * b / 4, .4)
        for s, d in ((0, 1.3), (7, .35), (10, .8)): m.put(rhodes(ch, d), t0 + s * b / 4, .4, -.15)
        m.put(serra([n + 12 for n in ch], 4 * b, 500 + 900 * (part % 3)), t0, .12)
        if part: [n and (m.put(sino(n), t0 + s * b / 4, .13, .45), m.put(sino(n), t0 + (s + 3) * b / 4, .05, -.5)) for s, n in enumerate(MEL)]
    m.fim('orla', .5)
def baile(): # batida de baile, 130
    m = Faixa(130, 32, 5); b = m.b; r = m.ruido(.4); K, P, H = bumbo(.3, 52, 7, 11), palma(r), chimbal(r, .05, 80); t = T(.12); CX = (hp(r[:len(t)], 1800) * np.exp(-t * 38) + .8 * np.sin(2 * np.pi * 210 * t) * np.exp(-t * 32)); RI = [64, None, 64, 67, None, 64, None, 62, 64, None, 67, None, 69, 67, None, 62]
    for c in range(32):
        t0 = c * 4 * b; part = c // 8; fill = c % 8 == 7
        for s in (0, 6, 8 if c % 2 else 10, 14): m.put(K, t0 + s * b / 4, .95)
        for s in (3, 6, 11, 12) if not fill else (3, 6, 8, 10, 11, 12, 13, 14): m.put(CX, t0 + s * b / 4, .36, .1)
        for s, n in ((2, 57), (5, 52), (7, 57), (9, 60), (10, 57), (13, 52), (15, 60)): part and m.put(tambor(n), t0 + s * b / 4, .2, -.35 if n < 57 else .35)
        for s in range(0, 16, 2): m.put(H, t0 + s * b / 4, .07, -.3)
        root = (40, 40, 43, 38)[c // 2 % 4]
        for s in (0, 3, 6, 10, 12): m.put(grave808(root, .2), t0 + s * b / 4, .32)
        if part in (1, 3): [n and m.put(serra([n, n + 12], .16, 2600), t0 + s * b / 4, .2, .2) for s, n in enumerate(RI)]
        if part == 2: [m.put(rhodes([root + 12, root + 15, root + 19, root + 24], .4), t0 + s * b / 4, .34, -.2) for s in (0, 6, 12)]
        if c % 4 == 3: m.put(P, t0 + 3 * b, .35)
    m.fim('baile', 0, .85)
def bossa(): # bossa de fim de tarde, 124 (dois por quatro)
    m = Faixa(124, 32, 7); b = m.b; r = m.ruido(.5); t = T(.09); S = hp(r[:len(t)], 5200) * np.sin(np.pi * t / .09) ** 2; t = T(.06); RIM = np.sin(2 * np.pi * 1650 * t) * np.exp(-t * 90) + .3 * hp(r[:len(t)], 3000) * np.exp(-t * 120); K = bumbo(.22, 55, 3, 14); PR = [(41, (57, 60, 64, 67)), (41, (57, 60, 64, 67)), (43, (57, 59, 65, 66)), (43, (57, 59, 64, 65)), (43, (58, 62, 65, 69)), (36, (58, 62, 64, 69)), (41, (57, 60, 64, 67)), (42, (58, 61, 64, 68))]
    MEL = [(0, 72, 3), (3, 76, 1), (4, 74, 2), (7, 72, 2), (10, 69, 4)], [(2, 71, 2), (4, 72, 1), (6, 74, 3), (10, 77, 2), (13, 76, 2)], [(0, 74, 4), (5, 70, 2), (8, 69, 2), (11, 67, 4)], [(1, 69, 2), (4, 67, 2), (7, 65, 1), (8, 64, 6)]
    for c in range(32):
        t0 = c * 4 * b; root, ch = PR[c % 8]; part = c // 8
        for s in range(16): m.put(S, t0 + s * b / 4, .1 if s % 4 == 0 else .055, .4)
        for s in ((0, 3, 6, 10, 13) if c % 2 == 0 else (2, 5, 8, 11, 14)): m.put(RIM, t0 + s * b / 4, .13, -.3)
        for q, n in ((0, 0), (1.5, 7), (2, 7), (3.5, 0)): m.put(baixo(root + n, b * 1.2 if q in (0, 2) else b * .4), t0 + q * b, .36); m.put(K, t0 + q * b, .3)
        for s in ((0, 3, 6, 10, 12) if c % 2 == 0 else (2, 4, 7, 10, 14)): [m.put(violao(n, .55), t0 + s * b / 4 + i * .006, .15, -.15) for i, n in enumerate(ch)]
        if part in (1, 3): [m.put(rhodes([n + 12] if part == 3 else [n], d * b / 4 + .25, .6), t0 + s * b / 4, .34, .25) for s, n, d in MEL[c // 2 % 4 if c % 2 == 0 else (c // 2 + 1) % 4]]
        if part == 2: m.put(serra(ch, 4 * b, 700), t0, .12)
    m.fim('bossa', 0, .8)
def neon(): # noite lenta, 92
    m = Faixa(92, 24, 9); b = m.b; r = m.ruido(.5); K, P = bumbo(.4, 44, 8, 7), palma(r); H, O = chimbal(r, .04, 110), chimbal(r, .22, 17); PR = [(33, (57, 60, 64, 71)), (29, (57, 60, 65, 67)), (36, (55, 60, 64, 71)), (31, (55, 59, 62, 69))]; ARP = [0, 2, 1, 3, 2, 1, 3, 2]
    for c in range(24):
        t0 = c * 4 * b; root, ch = PR[c % 4]; part = c // 8
        for s in ((0, 7, 10) if c % 2 == 0 else (0, 3, 10, 13)): m.put(K, t0 + s * b / 4, .9); m.put(grave808(root, .5), t0 + s * b / 4, .34)
        for s in (4, 12): m.put(P, t0 + s * b / 4, .4)
        for s in range(16): m.put(H, t0 + s * b / 4, .09 if s % 2 == 0 else .05, .3)
        if c % 4 == 3: [m.put(H, t0 + (12 + i / 3) * b / 4, .08, -.2) for i in range(12)]
        m.put(O, t0 + 14 * b / 4, .12, -.3); m.put(serra(ch, 4 * b, 800 + 500 * part), t0, .3)
        if part: [m.put(sino(ch[ARP[s // 2 % 8]] + 12, .9), t0 + s * b / 4, .12, .5 * (-1) ** (s // 2)) for s in range(0, 16, 2)]
        if part == 2: m.put(rhodes([ch[3] + 12, ch[2] + 12], 2 * b), t0 + 2 * b, .25)
    m.fim('neon', .25, .85)
orla(); baile(); bossa(); neon()
