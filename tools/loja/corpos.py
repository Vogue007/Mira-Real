# Os dois corpos de prova: corpo.<m|f>.glb (com roupa de baixo lisa pintada), cinco tons de pele e cabelo. Uso: python3 -I corpos.py <assets> <saida>
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from costura import *
A, SAIDA = sys.argv[1:3]; os.makedirs(SAIDA, exist_ok=True); L = 1024
CABELO = {'m': sys.argv[3] if len(sys.argv) > 3 else 'hair_short04', 'f': 'hair_ponytail01'}; SEXO = {'m': 'male', 'f': 'female'}
def alisa(c):  # tronco liso por baixo da roupa
  B = Peca(c.V.copy(), np.concatenate([c.F[:, [0, 1, 2]], c.F[:, [0, 2, 3]]]), c.UV, c.F[:, :3], c.W); k = c.W[:, [OSSOS.index(o) for o in ('Spine', 'Spine1', 'Spine2', 'Hips')]].sum(1); k = np.clip((k - .6) / .3, 0, 1)[:, None]; c.V = c.V + (B.media(c.V, 34, .5) - c.V) * k
def busto(c, V0):  # no corpo feminino a ponta do busto fica lisa, como por baixo de um top: a curva de quem está em volta cobre o meio
  us = np.zeros(len(c.V), bool); us[np.unique(c.F)] = True; q = lambda P: np.c_[np.ones(len(P)), P, P ** 2, P[:, :1] * P[:, 1:]]
  for L in 'LR':
    d = np.linalg.norm(V0 - c.fim[f'breast.{L}____tail'], axis=1); m = us & (d > .034) & (d < .075) & (c.V[:, 2] > .05); o = c.V[us & (d < .02)].mean(0); k = np.linalg.lstsq(q((c.V[m] - o)[:, :2]), c.V[m][:, 2], rcond=None)[0]; z = q((c.V - o)[:, :2]) @ k; w = np.clip((.055 - d) / .025, 0, 1); c.V[:, 2] += (z - c.V[:, 2]) * w * w * (3 - 2 * w)
for s in 'mf':
  c = Corpo(A, s); V0 = c.V.copy(); alisa(c); s == 'f' and busto(c, V0); J = {n: c.J[i] for i, n in enumerate(OSSOS)}; h = c.V[np.unique(c.F)][:, 1].max() / 1.757
  B = Peca(c.V, np.concatenate([c.F[:, [0, 1, 2]], c.F[:, [0, 2, 3]]]), c.UV, np.concatenate([c.FU[:, [0, 1, 2]], c.FU[:, [0, 2, 3]]]), c.W); P, N, M, G = mapa(B, L); q = lambda *n: c.W[:, [i for i, o in enumerate(OSSOS) if o.replace('Left', '').replace('Right', '') in n]].sum(1); B.V = np.stack([q('Arm', 'ForeArm', 'Hand'), q('UpLeg', 'Leg'), q('Neck', 'Head')], 1); K = mapa(B, L)[0]; B.V = c.V; x, y, z = abs(P[..., 0]), P[..., 1], P[..., 2]; nk = J['Neck'][1]
  ang = np.clip(x / (.095 * h), 0, 1); dec = nk - .02 * h - np.where(z > J['Neck'][2], .085, .05) * h * np.sqrt(1 - ang ** 2); rp = M & (K[..., 0] < .42) & (K[..., 2] < .5) & (y < np.where(x < .095 * h, dec, 9)) & (y > J['LeftLeg'][1] + .20 * h)
  if s == 'f':  # faixa (estreita nas costas) e short: o colo e as costas ficam livres para os decotes
    py = c.fim['breast.L____tail'][1]; k = np.clip((z + .015 * h) / (.085 * h), 0, 1); k = k * k * (3 - 2 * k); alto = py + (-.072 + .110 * k - .012 * np.cos(np.clip(x / (.1 * h), 0, 2) * math.pi) * k) * h; baixo = py + (-.102 + .024 * k) * h
    rp = (rp & (y < J['Hips'][1] + .091 * h)) | (M & (y < alto) & (y > baixo) & (K[..., 0] < .42))
  cos = abs(y - (J['Hips'][1] + .075 * h)) < .016 * h; borda = ruido(P, 1200, 1) - .5; tec = np.where(cos[..., None], .035, np.array([.012, .0125, .015])) * (1 + .4 * borda[..., None]); sk = lambda e: imagem(f'{A}/textures/skin_young_{e}_{SEXO[s]}.jpg', L) ** 2.2
  ca, asi, af = sk('caucasian'), sk('asian'), sk('african'); tons = [ca * .74, asi * .62 + af * .05, asi * .34 + af * .5, af * .85 + asi * .06, af * .55]
  for i, t in enumerate(tons):
    t = np.clip(t * (.9 if i else .88), 0, 1); k = espalha(np.where(rp[..., None], tec, t) ** (1 / 2.2), M, 8); open(f'{SAIDA}/pele.{s}.{i}.webp', 'wb').write(grava(k, 82))
  n = normais(c.V, c.F); u, F = separa(c.F, c.FU); F = np.stack([F[:, [0, 1, 2]], F[:, [0, 2, 3]]], 1).reshape(-1, 3)
  partes = [dict(nome='corpo', V=c.V[u[:, 0]], N=n[u[:, 0]], UV=c.UV[u[:, 1]], F=F, W=c.W[u[:, 0]], mat={'fator': [1, 1, 1, 1], 'rough': .62})]
  def px(nome, tex, cor=None, lado=512, **k):
    q = c.proxy(nome); uu, FF = separa(q['F'], q['FU']); nn = normais(q['V'], q['F']); im = Image.open(f'{A}/textures/{tex}').convert('RGBA'); im = im.resize((lado, lado * im.height // im.width), Image.LANCZOS); a = np.asarray(im).astype(float)
    if cor is not None: l = a[..., :3].mean(-1, keepdims=True) / 255; l = l / max(.05, np.percentile(l[a[..., 3] > 120], 80)); a = np.concatenate([np.clip(l * np.array(cor) * 255, 0, 255), a[..., 3:]], -1)
    b = io.BytesIO(); Image.fromarray(a.astype('u1')).save(b, 'WEBP', quality=84, method=6); W = q['W'][uu[:, 0]]
    if k.pop('cabeca', 1): W = np.zeros_like(W); W[:, OSSOS.index('Head')] = 1
    partes.append(dict(nome=nome.split('_')[0], V=q['V'][uu[:, 0]], N=nn[uu[:, 0]], UV=q['UV'][uu[:, 1]], F=FF, W=W, mat={'cor': b.getvalue(), 'rough': k.pop('rough', .6), **k}))
  px('eyes_high-poly', 'eyes_darkbrown.png', lado=256, rough=.12); px('eyebrows_eyebrow001' if s == 'm' else 'eyebrows_eyebrow005', 'eyebrows_eyebrow001.png' if s == 'm' else 'eyebrows_eyebrow005.png', (.07, .05, .04), 256, alfa='BLEND', dupla=True); px('eyelashes_eyelashes02', 'eyelashes_eyelashes02.png', None, 256, alfa='BLEND', dupla=True); px(CABELO[s], CABELO[s] + '.png', (.085, .06, .048), 1024, alfa='MASK', dupla=True, rough=.9)
  glb(f'{SAIDA}/corpo.{s}.glb', partes, c.J, {'corpo': s, 'altura': float(c.V[np.unique(c.F)][:, 1].max())}); print(s, {p['nome']: len(p['F']) for p in partes}, flush=True)
