# Junta as camadas do jsfxr (camadas.mjs) com as gravações reais e grava assets/sfx.
# Uso: python3 mixar.py <pasta das camadas .f32> <pasta das gravações .wav> <assets/sfx>
# Gravações (CC0, FSD50K/Freesound): 67469, 67470, 67473 (granada M67), 182429 (explosão grave), 421141 e 422751 (pés no chão), 259553 e 54850 (metal), 267341 (bala na parede).
import sys, os, subprocess, tempfile
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly
L, R, OUT = sys.argv[1:4]; SR = 44100; rng = np.random.default_rng(5); os.makedirs(OUT, exist_ok=True)
lay = lambda n: np.fromfile(f'{L}/{n}.f32', 'f4').astype(float)
def rec(n):
    x, sr = sf.read(f'{R}/{n}.wav'); x = x.mean(1) if x.ndim > 1 else x; assert sr == SR
    i = int(np.argmax(np.abs(x) > .25 * np.abs(x).max())); x = x[max(0, i - 40):]; return x / np.abs(x).max()
def filt(x, kind, f, o=2): return sosfilt(butter(o, f, kind, fs=SR, output='sos'), x)
def pitch(x, k): n = int(len(x) / k); return np.interp(np.arange(n) * k, np.arange(len(x)), x)
def mix(sec, *parts):
    y = np.zeros(int(sec * SR))
    for x, at, g in parts: a = int(at * SR); n = min(len(x), len(y) - a); y[a:a + n] += x[:n] * g
    return y
def fade(x, s): n = min(len(x), int(s * SR)); x = x.copy(); x[-n:] *= np.linspace(1, 0, n) ** 2; return x
def save(name, x, peak=.9, mp3=False):
    x = filt(x, 'highpass', 25); x = fade(x, .02 if len(x) < SR else .4); x = x / np.abs(x).max() * peak
    if not mp3: sf.write(f'{OUT}/{name}.wav', resample_poly(x, 1, 2), SR // 2, subtype='PCM_16'); return  # curtos: WAV, sem atraso no começo
    with tempfile.TemporaryDirectory() as t:
        sf.write(f'{t}/a.wav', x, SR, subtype='PCM_16'); subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', f'{t}/a.wav', '-ac', '1', '-b:a', '96k', f'{OUT}/{name}.mp3'], check=True)

for i, k in enumerate([1, 1.08, .93], 1):
    save(f'pulo{i}', mix(.34, (pitch(lay('pulo-pe'), k), 0, .7), (filt(pitch(lay('pulo-ar'), k), 'lowpass', 3800), .015, .34), (fade(pitch(filt(rec('422751'), 'lowpass', 4200)[:int(.2 * SR)], k * 1.1), .1), 0, .4)), .7)
    boots = filt(rec('421141'), 'lowpass', 2600)[:int(.3 * SR)]; soil = rec('422751')[:int(.25 * SR)]
    save(f'queda{i}', mix(.4, (pitch(lay('queda-baque'), k), 0, .22), (fade(pitch(boots, k), .12), 0, .8), (fade(pitch(filt(soil, 'lowpass', 5000), k), .1), .012, .3), (filt(pitch(lay('queda-sola'), k), 'lowpass', 3000), .004, .12)), .8)
    ring = rec('259553')[:int(.4 * SR)]; hard = rec('54850')[:int(.25 * SR)]
    save(f'quique{i}', mix(.42, (fade(pitch(ring, k * .8), .15), 0, .7), (fade(pitch(hard, k * .9), .1), 0, .5), (pitch(lay('quique-metal'), k), 0, .08), (lay('quique-baque'), 0, .3)), .7)
    hit = rec('267341')[:int(.4 * SR)]
    save(f'parede{i}', mix(.4, (fade(pitch(hit, k), .15), 0, .8), (pitch(lay('parede-estalo'), k), 0, .3), (pitch(lay('parede-po'), k), .01, .22)), .7)
    save(f'zunido{i}', mix(.26, (pitch(lay('zunido'), k), 0, 1)), .7)
save('arremesso', mix(.3, (filt(lay('arremesso'), 'lowpass', 4500), 0, 1)), .6)

deep = rec('182429')
def debris(sec, start, n):  # pedrinhas e terra caindo depois da explosão
    y = np.zeros(int(sec * SR)); p = lay('pedrinha')
    for _ in range(n):
        t = start + rng.exponential(.38); x = pitch(p, rng.uniform(.5, 1.5)) * rng.uniform(.15, 1) * np.exp(-(t - start) * 1.1); a = int(t * SR)
        if a + len(x) < len(y): y[a:a + len(x)] += x
    return filt(y, 'lowpass', 5200)
def near(crack, k, seed):
    c = rec(crack); sec = 2.6
    y = mix(sec, (lay('bomba-estalo'), 0, .55), (filt(pitch(c, k * .9), 'highpass', 90), 0, 1.0), (pitch(deep, k * .85), .004, .95), (pitch(lay('bomba-corpo'), k), .006, .3), (pitch(lay('bomba-grave'), k), .004, .42))
    y = np.tanh(y * 1.9) / np.tanh(1.9)  # comprime como um microfone perto da explosão
    tail = filt(rng.standard_normal(int(sec * SR)), 'lowpass', 420) * np.exp(-np.arange(int(sec * SR)) / SR * 2.2) * np.minimum(1, np.arange(int(sec * SR)) / SR / .12)
    return y + tail / np.abs(tail).max() * .2 + debris(sec, .28, 46) * .2
save('bomba1', near('67470', 1, 1), .95, True); save('bomba2', near('67473', .93, 2), .95, True); save('bomba3', near('67469', 1.06, 3), .95, True)
far = mix(3, (filt(pitch(deep, .72), 'lowpass', 420), 0, 1), (filt(pitch(rec('67473'), .7), 'lowpass', 700), .01, .5), (pitch(lay('bomba-grave'), .8), 0, .4), (filt(pitch(deep, .6), 'lowpass', 260), .42, .3))
save('bomba-longe', far, .9, True)
