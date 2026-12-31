# Faixa original do Club, gerada por conta (sem amostras de terceiros): house a 120 bpm, 32 compassos que emendam. Uso: python3 musica.py <saida.wav>
import numpy as np, sys, wave
SR, BPM, BARS = 44100, 120, 32; beat = 60 / BPM; N = int(BARS * 4 * beat * SR); rng = np.random.default_rng(12); L = np.zeros((N, 2)); 
def put(sig, t, g=1, pan=0):  # soma dando a volta no fim, para a emenda ser perfeita
    i = int(t * SR); idx = (i + np.arange(len(sig))) % N; L[idx, 0] += sig * g * np.cos((pan + 1) * np.pi / 4) * 1.2; L[idx, 1] += sig * g * np.sin((pan + 1) * np.pi / 4) * 1.2
T = lambda d: np.arange(int(d * SR)) / SR; f = lambda m: 440 * 2 ** ((m - 69) / 12)
def lp(x, c): 
    X = np.fft.rfft(x, len(x) * 2); q = np.fft.rfftfreq(len(x) * 2, 1 / SR); return np.fft.irfft(X / (1 + (q / c) ** 4) ** .5)[:len(x)]
def hp(x, c): return x - lp(x, c)
t = T(.34); kick = np.sin(2 * np.pi * (46 * t + 9.5 * (1 - np.exp(-t * 32)) / 1)) * np.exp(-t * 9) + .25 * np.exp(-t * 260) * rng.standard_normal(len(t))
t = T(.22); clap = hp(lp(rng.standard_normal(len(t)), 5200), 900) * (np.exp(-t * 24) + .7 * np.exp(-((t - .012) / .004) ** 2) + .7 * np.exp(-((t - .024) / .004) ** 2))
t = T(.05); hat = hp(rng.standard_normal(len(t)), 7000) * np.exp(-t * 95); t = T(.26); ohat = hp(rng.standard_normal(len(t)), 6500) * np.exp(-t * 15) * np.minimum(1, t * 400); t = T(.09); shk = hp(rng.standard_normal(len(t)), 5000) * np.sin(np.pi * t / .09) ** 2
PROG = [(45, (57, 60, 64, 67, 71)), (41, (57, 60, 64, 65, 69)), (38, (57, 60, 62, 65, 69)), (43, (55, 59, 62, 65, 69))]  # Am9, Fmaj7, Dm7, G7
def keys(ns, d, bright=1):
    t = T(d); s = np.zeros(len(t))
    for n in ns:
        w = f(n); m = np.exp(-t * 5) * 1.5 * bright
        for de in (-.0016, .0016): s += np.sin(2 * np.pi * w * (1 + de) * t + m * np.sin(2 * np.pi * w * 2 * t)) * np.exp(-t * 2.6) / len(ns)
    return s * np.minimum(1, t * 300) * np.minimum(1, (d - t) * 60)
def bass(n, d):
    t = T(d); w = f(n); s = np.sin(2 * np.pi * w * t) + .42 * np.sin(4 * np.pi * w * t) * np.exp(-t * 9) + .2 * np.sin(6 * np.pi * w * t) * np.exp(-t * 14); return np.tanh(s * 1.3) * np.minimum(1, t * 250) * np.minimum(1, (d - t) * 70)
def pad(ns, d):
    t = T(d); s = sum(((w * t + p) % 1 - .5) for n in ns for w, p in ((f(n) * 1.003, .1 * n), (f(n) * .997, .37 * n))); return lp(s / len(ns), 850) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** .5
def bell(n, d=.7): t = T(d); return np.sin(2 * np.pi * f(n) * t + 1.1 * np.exp(-t * 9) * np.sin(2 * np.pi * f(n) * 3.01 * t)) * np.exp(-t * 7) * np.minimum(1, t * 500)
RIFF = [76, None, 72, None, 71, 72, None, 67, None, 69, None, 72, None, 71, None, None]
for b in range(BARS):
    b0 = b * 4 * beat; root, ch = PROG[b % 4]; part = b // 8; full = b % 8 != 7
    for q in range(4):
        if not (b % 16 == 15 and q > 1): put(kick, b0 + q * beat, .95)
        put(ohat, b0 + (q + .5) * beat, .17 if part else .1, .2)
        if q % 2: put(clap, b0 + q * beat, .32 if b >= 4 else .2)
    for s in range(16):
        sw = .012 if s % 2 else 0; put(hat, b0 + s * beat / 4 + sw, (.05, .1, .07, .12)[s % 4], -.25)
        if part in (1, 3): put(shk, b0 + s * beat / 4 + sw, .07, .45)
    for s, n, d in ((0, 0, .2), (3, 0, .14), (6, 12, .12), (7, 0, .14), (10, 0, .2), (13, 7, .12), (14, 12, .16)): put(bass(root - (0 if root > 40 else 0) + n, d), b0 + s * beat / 4, .42)
    for s, d in ((3, .3), (6, .22), (11, .34)) if part != 2 else ((0, .7), (6, .4), (10, .5)): put(keys(ch, d, .8 + .4 * (b % 2)), b0 + s * beat / 4, .34, -.12)
    put(pad([n - 12 for n in ch[:4]], 4 * beat + .3), b0, .3 if part else .22)
    if part in (1, 2, 3):
        for s, n in enumerate(RIFF):
            if n and (full or s < 8): put(bell(n + (12 if part == 3 and s % 5 == 0 else 0)), b0 + s * beat / 4, .15, .5); put(bell(n), b0 + (s + 3) * beat / 4, .055, -.6)
duck = 1 - .5 * np.exp(-((np.arange(N) / SR) % beat) * 11); mix = L * (.55 + .45 * duck[:, None]); mix = np.tanh(mix * .85); mix *= .82 / np.abs(mix).max(); pre = int(.25 * SR); out = np.concatenate([mix[-pre:], mix, mix[:pre * 2]])
w = wave.open(sys.argv[1], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out * 32767).astype('<i2').tobytes()); w.close(); print('volta', .25, .25 + N / SR)
