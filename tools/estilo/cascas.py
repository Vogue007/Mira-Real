# Região da cabeça para os cortes raspados, degradês e barbas: uma malha só por corpo, medida a partir da junta Head, e um mapa de distância até a linha do cabelo (R), da barba cheia (G) e do cavanhaque (B).
# Uso: python3 cascas.py <assets do ara3d-data> <saida>
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../loja')); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as gf
from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator
A, S = sys.argv[1:3]; sys.argv = ['', A, S]; from costura import *; from cabelos import grava_glb
K, MG, E = .085 * np.pi / 180, 4000, .04 # metros por grau ao redor da cabeça, pontos por metro, alcance do mapa
COURO = [(-9, .30), (-9, .106), (0, .106), (14, .1075), (26, .104), (35, .094), (42, .084), (50, .077), (58, .069), (63, .058), (65.5, .04), (66.5, .002), (77, .002), (78.5, .035), (84, .051), (92, .055), (100, .049), (106, .032), (110, .006), (118, -.018), (130, -.032), (150, -.036), (189, -.036), (189, .30)]
BARBA = [(-9, -.0115), (0, -.0125), (5, -.0115), (12, -.010), (18, -.014), (24, -.024), (32, -.033), (42, -.034), (52, -.028), (60, -.016), (65, -.002), (66.5, .014), (77.5, .014), (79, -.010), (83, -.022), (86, -.036), (82, -.056), (64, -.076), (40, -.088), (0, -.092), (-9, -.092)]
CAVAN = [(-9, -.0115), (0, -.0125), (5, -.0115), (12, -.010), (17, -.0135), (19.5, -.024), (20, -.045), (19, -.066), (15, -.088), (0, -.092), (-9, -.092)]
def sd(pts, boca):
  W, H = int(200 * K * MG), int(.44 * MG); P = lambda a, y: ((a + 10) * K * MG, (.30 - y) * MG); im = Image.new('L', (W, H)); d = ImageDraw.Draw(im); d.polygon([P(*p) for p in pts], fill=255)
  if boca: x, y = P(0, -.0330); rx, ry = .0235 * MG, .0135 * MG; d.ellipse([x - rx, y - ry, x + rx, y + ry], fill=0)
  m = gf(np.asarray(im).astype(float), 6) > 127; return (edt(m) - edt(~m)) / MG
CAMPOS = [sd(COURO, 0), sd(BARBA, 1), sd(CAVAN, 1)]
def le(f, a, y): i = np.clip(((a + 10) * K * MG).astype(int), 0, f.shape[1] - 1); j = np.clip(((.30 - y) * MG).astype(int), 0, f.shape[0] - 1); return f[j, i]
for s in 'mf':
  c = Corpo(A, s); h = c.junta('Head'); P = c.V - h; N = normais(c.V, c.F); by = lambda y: y if s == 'm' else y * 1.13 - .007
  ang = np.degrees(np.arctan2(np.abs(P[:, 0]), P[:, 2])); campos = np.stack([le(CAMPOS[0], ang, P[:, 1]), le(CAMPOS[1], ang, by(P[:, 1])), le(CAMPOS[2], ang, by(P[:, 1]))], 1); cab = (c.W[:, 5] + c.W[:, 4]) > .6
  fica = cab[c.F].all(1) & (campos[c.F].max((1, 2)) > -.006) & (np.abs(P[c.F][:, :, 0]).max(1) < .0795 + (P[c.F][:, :, 1].min(1) > .056) * .05)
  # dentro da boca, nariz e orelha não entram
  ctr = P[c.F].mean(1); nf = N[c.F].mean(1); fica &= ~((np.abs(ctr[:, 0]) < .03) & (np.abs(by(ctr[:, 1]) + .033) < .016) & (nf[:, 2] < .2)) & ((nf * np.stack([ctr[:, 0], ctr[:, 1] - .05, ctr[:, 2]], 1)).sum(1) > -.01)
  F, FU = c.F[fica], c.FU[fica]; F = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]); FU = np.concatenate([FU[:, [0, 1, 2]], FU[:, [0, 2, 3]]]); u, T = separa(F, FU); uv = c.UV[u[:, 1]]; a, b = uv.min(0) - .002, uv.max(0) + .002; uv = (uv - a) / (b - a); p = P[u[:, 0]]
  # coordenada dos fios em metros, sem emenda: a partir do alto da cabeça e, na barba, a partir do queixo
  def plano(eixo, lado): q = p - [0, .045, 0]; q = q / np.linalg.norm(q, axis=1, keepdims=True); t = np.arccos(np.clip(q @ eixo, -1, 1)); cima = np.cross(eixo, lado); x, y = q @ lado, q @ cima; r = np.hypot(x, y) + 1e-9; return np.stack([x / r * t, y / r * t], 1) * .1
  e1 = np.array([0, .9, -.43589]); e2 = np.array([0, -.5, .8660254]); X = np.array([1., 0, 0]); fios = np.concatenate([plano(e1, X), plano(e2, X)], 1)
  grava_glb(f'{S}/cabeca.{s}.glb', p, N[u[:, 0]], uv, T, _FIO=fios); n = 512; g = (np.stack(np.meshgrid((np.arange(n) + .5) / n, 1 - (np.arange(n) + .5) / n), -1)).reshape(-1, 2); q = LinearNDInterpolator(uv, p)(g); z = np.isnan(q[:, 0]); q[z] = NearestNDInterpolator(uv, p)(g[z])
  an = np.degrees(np.arctan2(np.abs(q[:, 0]), q[:, 2])); im = np.stack([le(CAMPOS[0], an, q[:, 1]), le(CAMPOS[1], an, by(q[:, 1])), le(CAMPOS[2], an, by(q[:, 1]))], 1); Image.fromarray((np.clip(.5 + im / E, 0, 1) * 255).round().astype('u1').reshape(n, n, 3)).save(f'{S}/cabeca.{s}.webp', quality=92, method=6); print(s, len(p), 'pontos', len(T), 'triângulos', os.path.getsize(f'{S}/cabeca.{s}.webp') >> 10, 'KB')
