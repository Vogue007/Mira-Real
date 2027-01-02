# As doze peças de teste da NH Store, nos dois corpos de prova.
# Uso: python3 -I roupas.py <pasta ara3d-data/package/assets> <saida> [peça ...] [m|f]
import sys, os, json, base64; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from costura import *
A, SAIDA, *RESTO = sys.argv[1:]; os.makedirs(SAIDA, exist_ok=True); EMB = Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../club/assets/emblema.webp')).convert('RGBA')
CINZA = np.array([.040, .042, .048]); OURO = np.array([.86, .60, .22]); PRETO = np.array([.011, .011, .013]); VERM = np.array([.42, .008, .012]); BRANCO = np.array([.70, .695, .68])
def sr(c): return np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)  # as cores acima são de luz; a imagem guarda sRGB
class Ateliê:
  def __init__(s, sexo): s.sexo, s.c = sexo, Corpo(A, sexo); c = s.c; s.B = Peca(c.V, np.concatenate([c.F[:, [0, 1, 2]], c.F[:, [0, 2, 3]]]), c.UV, np.concatenate([c.FU[:, [0, 1, 2]], c.FU[:, [0, 2, 3]]]), c.W).limpa(); s.T = arvore(s.B.V, s.B.F); s.J = {n: c.J[i] for i, n in enumerate(OSSOS)}; s.neck, s.cin, s.joe = s.J['Neck'][1], s.J['Hips'][1], s.J['LeftLeg'][1]; s.h = c.V[np.unique(c.F)][:, 1].max() / 1.757
  def base(s, nome, *caixas):  # separa a peça pelo desenho do molde (caixas em uv) ou por altura
    q = s.c.proxy(nome); p = Peca(q['V'], q['F'], q['UV'], q['FU'], q['W']); from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; e, _ = p.arestas(); k = len(p.V); n, l = connected_components(coo_matrix((np.ones(len(e)), e.T), (k, k)), False); d = l[p.F[:, 0]]; R = []
    for i in range(n):
      if (d == i).sum() > 60: r = p.copia().so(d == i); r.W = r.media(r.W, 2, .5); R.append(r)
    return sorted(R, key=lambda r: r.V[:, 1].mean())
  def osso(s, *n): w = np.zeros(22); w[[OSSOS.index(x) for x in n]] = 1 / len(n); return w
  def peso(s, P):  # pesos da pele mais próxima
    P = np.atleast_2d(P); d = ((P[:, None] - s.B.V[None]) ** 2).sum(-1); k = np.argpartition(d, 6, 1)[:, :6]; w = 1 / (np.take_along_axis(d, k, 1) + 1e-5); w /= w.sum(1, keepdims=True); return (s.B.W[k] * w[..., None]).sum(1)
  def braco(s, P):  # t: 0 ombro, 1 cotovelo, 2 punho; ang: 0 em cima
    L = P[..., 0] > 0; a, b, c = [np.where(L[..., None], s.J['Left' + n], s.J['Right' + n]) for n in ('Arm', 'ForeArm', 'Hand')]; f = lambda p, q: ((P - p) * (q - p)).sum(-1) / ((q - p) ** 2).sum(-1); t1, t2 = f(a, b), f(b, c); t = np.where(t2 > 0, 1 + t2, t1); o = np.where((t2 > 0)[..., None], b + (c - b) * t2[..., None], a + (b - a) * t1[..., None]); r = P - o; d = np.where((t2 > 0)[..., None], c - b, b - a); d = d / np.linalg.norm(d, axis=-1, keepdims=True); up = np.array([0, 1., 0]) - d * d[..., 1:2]; up /= np.linalg.norm(up, axis=-1, keepdims=True); z = np.cross(d, up); return t, np.arctan2((r * z).sum(-1), (r * up).sum(-1)), np.linalg.norm(r, axis=-1)
  def perna(s, P):  # t: 0 quadril, 1 joelho, 2 tornozelo; ang: 0 para fora
    L = P[..., 0] > 0; a, b, c = [np.where(L[..., None], s.J['Left' + n], s.J['Right' + n]) for n in ('UpLeg', 'Leg', 'Foot')]; t = np.where(P[..., 1] > b[..., 1], (a[..., 1] - P[..., 1]) / (a[..., 1] - b[..., 1]), 1 + (b[..., 1] - P[..., 1]) / (b[..., 1] - c[..., 1])); k = t[..., None]; o = np.where(k < 1, a + (b - a) * k, b + (c - b) * (k - 1)); r = P - o; return t, np.arctan2(r[..., 2], r[..., 0] * np.where(L, 1, -1)), np.hypot(r[..., 0], r[..., 2])
  def manga(s, P): t, a, r = s.braco(P); return (t > .12) & (r < .13) & (abs(P[..., 0]) > abs(s.J['LeftArm'][0]) * .95)
def suave(x, a, b): k = np.clip((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k)
def linha(d, l): return 1 - suave(abs(d), l * .6, l * 1.1)
def mix(a, b, k): k = np.asarray(k)[..., None]; return a * (1 - k) + np.asarray(b) * k
def decalque(P, N, cx, cy, tam, frente=True, img=EMB):  # estampa projetada
  E = np.asarray(img.resize((512, int(512 * img.height / img.width)))) / 255.; h, w = E.shape[:2]; u = (P[..., 0] - cx) / tam * (1 if frente else -1) + .5; v = .5 - (P[..., 1] - cy) / (tam * h / w); ok = (u > 0) & (u < 1) & (v > 0) & (v < 1) & ((N[..., 2] > .1) if frente else (N[..., 2] < -.1)); c = E[(v * h).astype(int).clip(0, h - 1), (u * w).astype(int).clip(0, w - 1)]; return c[..., :3], c[..., 3] * ok
def trama(P, e=900, s=1): return ruido(P, e, s) - .5
# ---------- receitas: cada uma devolve (peça, pintura, textura de relevo de origem, opções) ----------
def jaqueta_grafite(a):
  ps = a.base('outfit_male_casualsuit05')[1:]; ps.sort(key=lambda p: len(p.F)); gola, cam, jaq = ps; assenta(cam, a.T, .009, 5); assenta(gola, a.T, .010, 3, .2); jaq.V = jaq.V + jaq.N() * .006; assenta(jaq, a.T, np.where(jaq.V[:, 1] < a.cin + .12, .022, .017), 6, .25); solta(a, jaq, np.where(jaq.V[:, 1] < a.cin + .12, .031, .017)); jaq.corta(lambda V: np.where(a.manga(V), 1.86 - a.braco(V)[0], 1.)); jaq.reta(12); jaq.barra(.006, .016); cam.G[:] = 1; gola.G[:] = 1; gola.V += gola.N() * -.002; p = jaq.junta(cam, gola)
  z = p.V[p.V[:, 2] > 0]; W = a.osso('Spine1', 'Spine2')
  def pinta(P, N, M, G, L):
    x, y = abs(P[..., 0]), P[..., 1]; t, ang, r = a.braco(P); mg = a.manga(P) & (G != 1); c = np.ones(P.shape) * CINZA * (1 + .5 * trama(P, 1100)[..., None]); ou = np.zeros(M.shape); corpo = ~mg
    for d in (linha(y - (a.neck - .135 * a.h), .0035) * corpo * (x < .26), linha(ang - .55, .035) * mg, linha(ang + .55, .035) * mg, linha(t - 1.74, .012) * mg, linha(y - (a.cin + .035), .003) * corpo): ou = np.maximum(ou, d)
    faixa = (abs(ang) < .5) & mg; c = mix(c, PRETO * 1.3, faixa * .8); ou *= G != 1; c = mix(c, OURO, ou); dec, al = decalque(P, N, .115 * a.h, a.neck - .19 * a.h, .075); al = al * (G == 0) * corpo; c = mix(c, dec ** 2.2, al); dec, al2 = decalque(P, N, 0, a.neck - .27 * a.h, .2, False); al2 = al2 * (G == 0) * corpo; c = mix(c, dec ** 2.2, al2); c = np.where((G == 1)[..., None], PRETO * (1 + .4 * trama(P)[..., None]), c); m = np.maximum(ou, np.maximum(al, al2)); return c, np.where(m > .4, .34, np.where(G == 1, .9, .62)), m * .85, ou * .0012 + trama(P, 700, 3) * .0003
  return p, pinta, 'outfit_male_casualsuit05_normal.jpg', {}
def solta(a, p, folga):  # da cintura para baixo o pano faz ponte em vez de colar no corpo
  k = suave(a.cin + .22 * a.h - p.V[:, 1], 0, .1) * ~a.manga(p.V); b = np.zeros(len(p.V), bool); b[[i for l in p.bordas() for i in l]] = True
  for _ in range(3): p.V += (p.media(p.V, 10, .5, b) - p.V) * k[:, None]; p.V = afasta(p.V, a.T, folga)
  i = k > 0; w = p.W.copy(); w[i] = a.peso(p.V[i]); w = p.media(w, 2, .5); p.W = p.W * (1 - k[:, None]) + w * k[:, None]; return p  # na barra, os pesos da pele logo abaixo: o pano acompanha a calça
def legs(a, folga, perna=0, src='outfit_male_casualsuit03', desce=0):
  p = a.base(src)[0]; t, ang, r = a.perna(p.V); n = p.N(); k = suave(t, .15, .8)[:, None] * perna; n[:, 1] *= .2; p.V = p.V + n * k; assenta(p, a.T, folga, 7, .28); return p
def bolso(a, p, t0, ang, lw, lh, prof, G=2, uv=(.05, .05, .25, .28)):  # bolso lateral preso na coxa
  out = []
  for s in (1, -1):
    h, kn = a.J['LeftUpLeg'] * [s, 1, 1], a.J['LeftLeg'] * [s, 1, 1]; o = h + (kn - h) * t0; d = np.array([math.cos(ang) * s, 0, math.sin(ang)]); T = arvore(p.V, p.F); q, n, _, _ = T.ray_cast(Vector(o + d * .4), Vector(-d)); q, n = np.array(q), np.array(n); ey = (h - kn) / np.linalg.norm(h - kn); ex = np.cross(ey, n); ex /= np.linalg.norm(ex); b = caixa(q - n * .002, ex * lw, ey * lh, n * prof, a.osso(('Left' if s > 0 else 'Right') + 'UpLeg'), G, .15, uv)
    for i, v in enumerate(b.V):  # acompanha a curva da perna
      w, nn, _, _ = T.ray_cast(Vector(v + n * .2), Vector(-n));
      if w is not None: b.V[i] = np.array(w) + n * ((v - q) @ n + .001)
    b.W = a.peso(b.V); out.append(b)
  return out
def calca_cargo(a):
  p = legs(a, .008, .012); p.barra(.005, .015); b = bolso(a, p, .62, .05, .062, .075, .014) + [x for x in bolso(a, p, .50, .05, .066, .024, .021, 3, (.35, .05, .25, .12))]; p = p.junta(*b)
  T = arvore(p.V, p.F); s = -1; anel = []; h = a.cin + .01  # corrente dourada do passante da frente ao de trás
  for i in range(21):
    k = i / 20; an = 1.25 - 2.35 * k; d = np.array([s * math.cos(an), 0, math.sin(an)]); y = h - .135 * a.h * math.sin(math.pi * k) ** .8; q, n, _, _ = T.ray_cast(Vector(np.array([0, y, 0]) + d * .5), Vector(-d)); anel.append((np.array(q) + np.array(n) * .009, np.array(n)))
  for i in range(20):
    c0, n0 = anel[i]; c1, _ = anel[i + 1]; e = c1 - c0; l = np.linalg.norm(e) * .72; e /= np.linalg.norm(e); w = n0 if i % 2 else np.cross(e, n0); w = w - e * (w @ e); w /= np.linalg.norm(w); m = (c0 + c1) / 2; ang = np.arange(8) / 8 * 2 * math.pi; p.junta(tubo([m + e * l * math.cos(g) + w * .0048 * math.sin(g) for g in ang], .0016, a.peso(m)[0] * 0 + a.osso('Hips') * .6 + a.osso('RightUpLeg') * .4, 4, 4, (.65, .05, .3, .1), True))
  def pinta(P, N, M, G, L):
    t, ang, r = a.perna(P); c = PRETO * 1.5 * (1 + .6 * trama(P, 1200)[..., None]); c = mix(c, PRETO * 3, linha(abs(ang) - .0, .012) * (t > .05) * .5); ou = linha(P[..., 1] - (a.cin + .083 * a.h), .004) * 0; c = np.where((G == 4)[..., None], OURO, c); cos = linha(t - .97, .012) * (ang > -1.9) * .6; c = mix(c, PRETO * .6, cos); return c, np.where(G == 4, .3, .78), (G == 4) * .95, trama(P, 600, 3) * .0005 - cos * .001
  return p, pinta, 'outfit_male_casualsuit03_normal.jpg', {}
def calca_pista(a):
  p = legs(a, .007, .006); p.barra(.005, .015)
  def pinta(P, N, M, G, L):
    t, ang, r = a.perna(P); fora = np.cos(ang) > 0; w = r * np.sin(ang); c = PRETO * 1.25 * (1 + .5 * trama(P, 1200)[..., None]); f = (abs(w) < .021) & fora; c = mix(c, VERM, f); c = mix(c, BRANCO, np.maximum(linha(w - .024, .0032), linha(w + .024, .0032)) * fora); j = linha(t - .80, .01) + linha(t - 1.22, .01); j = np.clip(j, 0, 1) * (~f) * suave(np.sin(ang), -.1, .25); c = mix(c, VERM * .8, j); return c, np.where(f, .5, .58), 0 * t, f * .0008 + trama(P, 700, 3) * .0003
  return p, pinta, 'outfit_male_casualsuit03_normal.jpg', {}
def jeans(a):
  p = legs(a, .007, .004, 'outfit_male_casualsuit02'); p.barra(.005, .012); cor = imagem(f'{A}/textures/outfit_male_casualsuit02.jpg', 1024)
  def pinta(P, N, M, G, L): c = imagem(f'{A}/textures/outfit_male_casualsuit02.jpg', L) ** 2.2; return c, .85 + 0 * P[..., 0], 0 * P[..., 0], trama(P, 900, 3) * .0004
  return p, pinta, 'outfit_male_casualsuit02_normal.jpg', {}
def bermuda(a):
  p = legs(a, .008, .03); y = a.joe + .045 * a.h; p.corta(lambda V: V[:, 1] - y); t, ang, r = a.perna(p.V); n = p.N(); n[:, 1] = 0; p.V += n * (suave(t, .35, .95) * .016)[:, None]; p.barra(.006, .022, lambda V: V[:, 1].mean() < a.cin - .1)
  def pinta(P, N, M, G, L):
    t, ang, r = a.perna(P); c = np.array([.055, .17, .085]) * (1 + .5 * trama(P, 1300)[..., None]) * (.9 + .25 * ruido(P, 40, 5)[..., None]); b = linha(P[..., 1] - (y + .028), .0015); c = mix(c, np.array([.02, .07, .035]), b); dec, al = decalque(P, N, .13 * a.h, y + .06, .045); c = mix(c, dec ** 2.2, al); return c, .82 - al * .45, al * .85, -b * .001 + trama(P, 700, 3) * .0006
  return p, pinta, 'outfit_male_casualsuit03_normal.jpg', {}
def camisa_linho(a):
  p = a.base('outfit_male_casualsuit03')[1]; fx = np.zeros(len(p.V), bool); fx[[i for l in p.bordas() for i in l]] = True; fx &= (abs(p.V[:, 0]) < .05) & (p.V[:, 2] > 0); n = p.N(); n[:, 0] *= abs(p.V[:, 0]) > .05; p.V += n * .005; assenta(p, a.T, np.where(p.V[:, 1] < a.cin + .12, .019, .010), 6, .22, fx); solta(a, p, np.where(p.V[:, 1] < a.cin + .12, .022, .010)); p.reta(); p.barra(.003, .012)
  def pinta(P, N, M, G, L):
    f = trama(P * [1, .12, 1], 900, 1) + trama(P * [.12, 1, .12], 900, 2); c = np.array([.80, .775, .72]) * (1 + .16 * f[..., None]); S = imagem(f'{A}/textures/outfit_male_casualsuit03.jpg', L); bt = (S.mean(-1) > .72) & (abs(P[..., 0]) < .03) & (N[..., 2] > .3); c = mix(c, [.30, .19, .10], bt * .9); return c, .9 - bt * .5, 0 * f, f * .0005
  return p, pinta, 'outfit_male_casualsuit03_normal.jpg', {}
def camiseta(a):
  p = a.base('outfit_male_casualsuit06')[1]; t, ang, r = a.braco(p.V); mg = a.manga(p.V); k = np.where(mg, suave(t, .1, .55), .6 * suave(a.neck - p.V[:, 1], .05, .25)); n = p.N(); d = np.sign(p.V[:, :1]) * 0; p.V = p.V + n * (k * .026)[:, None]; i = np.where(mg, suave(t, .2, .55), 0); L = p.V[:, 0] > 0; dr = np.where(L[:, None], a.J['LeftForeArm'] - a.J['LeftArm'], a.J['RightForeArm'] - a.J['RightArm']); p.V += dr * (i * .22)[:, None]; p.V[:, 1] -= np.where(mg, 0, suave(a.cin + .2 - p.V[:, 1], 0, .2) * .05); assenta(p, a.T, np.where(p.V[:, 1] < a.cin + .14, .020, .009), 4, .2); tecido(p, a.B, 30, .2, .25, 14); assenta(p, a.T, np.where(p.V[:, 1] < a.cin + .14, .020, .008), 3, .15); p.W = a.peso(p.V) * .5 + p.W * .5; solta(a, p, np.where(p.V[:, 1] < a.cin + .14, .027, .008)); p.reta(); p.barra(.0025, .01)
  def pinta(P, N, M, G, L):
    c = PRETO * 1.15 * (1 + .5 * trama(P, 1400)[..., None]); d1, a1 = decalque(P, N, .1 * a.h, a.neck - .17 * a.h, .06); d2, a2 = decalque(P, N, 0, a.neck - .22 * a.h, .24, False); c = mix(mix(c, d1 ** 2.2, a1), d2 ** 2.2, a2); m = np.maximum(a1, a2); return c, .92 - m * .5, m * .7, trama(P, 900, 3) * .0003
  return p, pinta, 'outfit_male_casualsuit06_normal.jpg', {}
def larga(a, infla, folga, quadros, **k):  # base de manga comprida com caimento simulado
  p = a.base('outfit_male_casualsuit02')[1]; p.divide(); t, ang, r = a.braco(p.V); mg = a.manga(p.V); f = np.where(mg, .75 - .45 * suave(t, 1.5, 1.95), suave(a.neck - p.V[:, 1], .02, .2)); p.V = p.media(p.V + p.N() * (f * infla)[:, None], 2, .4)
  if k.pop('longa', 0): L = p.V[:, 0] > 0; dr = np.where(L[:, None], a.J['LeftHand'] - a.J['LeftForeArm'], a.J['RightHand'] - a.J['RightForeArm']); p.V += dr * (np.where(mg, suave(t, 1, 1.9), 0) * .015)[:, None]
  fl = np.where(p.V[:, 1] < a.cin + .13, folga + .008, folga); fl = np.where((p.V[:, 1] > a.neck - .07), np.minimum(folga, .008), fl); assenta(p, a.T, fl, 4, .25); pr = np.clip(suave(p.V[:, 1], a.neck - .05, a.neck - .01) + np.where(mg, suave(t, 1.72, 1.9), 0), 0, 1); tecido(p, a.B, quadros, presa=pr, **k); assenta(p, a.T, fl, 3, .12); solta(a, p, fl); p.corta(lambda V: np.where(a.manga(V), 1.84 - a.braco(V)[0], 1.)); p.reta(12); return p
def jaqueta_corrida(a):
  p = larga(a, .018, .014, 30, massa=.35, dobra=2.5, estica=22, longa=1); l = max(p.bordas(), key=lambda l: p.V[l][:, 1].mean()); cn = p.V[l].mean(0)
  def sobe(P, N): r = P - cn; r[:, 1] = 0; r /= np.linalg.norm(r, axis=1, keepdims=True); return [P + [0, .018, .002] + r * .002, P + [0, .036, .004] - r * .001, P + [0, .040, .004] - r * .006, P + [0, .020, .002] - r * .007]
  g = extruda(p, l, sobe, 5, (.05, .05, .6, .06)); g.W = a.peso(g.V); p.barra(.005, .015, lambda V: V[:, 1].mean() < a.neck - .1); zx = p.V[(abs(p.V[:, 0]) < .012) & (p.V[:, 2] > .05)]; zz = np.linspace(zx[:, 1].min() + .006, a.neck - .01, 30); T = arvore(p.V, p.F); cam = []
  for y in zz: q, n, _, _ = T.ray_cast(Vector((0, y, .6)), Vector((0, 0, -1))); cam.append(np.array(q) + [0, 0, .0012]) if q is not None else 0
  z = tubo(cam, .0042, a.peso(np.array(cam)), 6, 5, (.05, .13, .6, .02)); p.junta(g, z)
  def pinta(P, N, M, G, L):
    x, y = abs(P[..., 0]), P[..., 1]; t, ang, r = a.braco(P); mg = a.manga(P); c = VERM * (1 + .25 * trama(P, 1200)[..., None]); omb = suave(y, a.neck - .115 * a.h, a.neck - .112 * a.h) * ~mg + 0.; w = r * ang; fm = mg & (abs(w) < .034); c = mix(c, BRANCO, np.maximum(omb, fm)); q = .017
    ch = ((np.floor(np.where(mg, w, P[..., 0]) / q) + np.floor(np.where(mg, t * .26, np.where(N[..., 2] > 0, y, y)) / q)) % 2) > 0; zona = (fm & (t < 1.15)) | ((omb > .5) & (x > .075)); c = np.where((zona & ch)[..., None], PRETO, c); li = np.maximum(linha(y - (a.neck - .118 * a.h), .003) * ~mg, np.maximum(linha(w - .037, .003), linha(w + .037, .003)) * mg); c = mix(c, PRETO, li); bd = np.maximum(suave(a.cin + .055 - y, 0, .004) * ~mg * (G == 0), suave(t, 1.70, 1.71) * mg); c = mix(c, PRETO * 1.3, bd); lat = (x > .125 * a.h) & ~mg & (y < a.neck - .2); c = mix(c, BRANCO, linha(x - .135 * a.h, .006) * ~mg * (y < a.neck - .118 * a.h) * (abs(N[..., 2]) > .3) * (1 - bd))
    d1, a1 = decalque(P, N, .085 * a.h, a.neck - .175 * a.h, .065); d2, a2 = decalque(P, N, 0, a.neck - .25 * a.h, .19, False); c = mix(mix(c, d1 ** 2.2, a1), d2 ** 2.2, a2); c = np.where((G == 5)[..., None], PRETO * 1.3, c); c = np.where((G == 6)[..., None], OURO, c); m = np.maximum(np.maximum(a1, a2) * .8, (G == 6) * .9); return c, np.where(m > .4, .35, .46), m, li * -.0006 + bd * (np.sin(np.where(mg, ang * 30, P[..., 0] * 700)) * .0006) + trama(P, 600, 3) * .0003
  return p, pinta, None, {}
def moletom(a):
  p = larga(a, .026, .018, 34, massa=.45, dobra=1.2, estica=14, longa=1); l = max(p.bordas(), key=lambda l: p.V[l][:, 1].mean()); cn = p.V[l].mean(0)
  def capuz(P, N):
    r = P - cn; an = np.arctan2(r[:, 0], r[:, 2]); tr = suave(abs(an), .5, 2.3)[:, None]; r[:, 1] = 0; r /= np.linalg.norm(r, axis=1, keepdims=True); up = np.array([0, 1., 0]); R = [(.012, .012, .0), (.026, .030, .012), (.030, .050, .034), (.024, .052, .062), (.012, .030, .085), (.002, -.010, .092), (-.004, -.050, .086), (-.006, -.085, .070), (-.008, -.100, .046)]
    F = [(.006, .012), (.009, .026), (.006, .036), (.0, .038), (-.005, .032), (-.007, .022), (-.008, .012), (-.008, .004), (-.008, .0)]; return [P + r * f[0] * (1 - tr) + up * f[1] * (1 - tr) + (r * b[2] * 1.05 + up * b[1]) * tr for b, f in zip(R, F)]
  g = extruda(p, l, capuz, 5, (.05, .05, .6, .13)); g.V = g.media(g.V, 2, .35, np.arange(len(g.V)) < len(l)); g.V[len(l):] = afasta(g.V[len(l):], arvore(p.V, p.F), .006, 1, .05); g.W = np.tile(a.osso('Spine2', 'Neck'), (len(g.V), 1)) .__mul__(1); k = np.array([suave(a.T.find_nearest(Vector(v))[3], .012, .05) for v in g.V])[:, None]; g.W = g.W * k + a.peso(g.V) * (1 - k); g.W[:len(l)] = p.W[l]; g.W = g.media(g.W, 3, .5, np.arange(len(g.V)) < len(l)); p.barra(.006, .018, lambda V: V[:, 1].mean() < a.neck - .1); T = arvore(p.V, p.F); cy = a.cin + .135 * a.h; b = caixa(np.array([0, cy, .3]), np.array([.125, 0, 0]), np.array([0, .068, 0]), np.array([0, 0, .007]), a.osso('Spine'), 7, .1, (.05, .20, .5, .25))
  for i, v in enumerate(b.V):
    u, w = v[0] / .125, (v[1] - cy) / .068; x = v[0] * (1 - .30 * max(0, w)); q, n, _, _ = T.ray_cast(Vector((x, v[1], .6)), Vector((0, 0, -1))); b.V[i] = np.array(q) + [0, 0, (v[2] - .3) + .001]
  b.W = a.peso(b.V); cord = []
  for s in (1, -1):
    top = p.V[l][np.argmin(abs(p.V[l][:, 0] - s * .032) - p.V[l][:, 2] * 2)]; C = []
    for k in np.linspace(0, 1, 12): q, n, _, _ = T.ray_cast(Vector((top[0] + s * .006 * k, top[1] + .004 - .15 * k, .6)), Vector((0, 0, -1))); C.append(np.array(q) + [0, 0, .004])
    cord.append(tubo(C, [.0026] * 10 + [.0038, .0038], a.peso(np.array(C)), 8, 5, (.05, .47, .5, .02)))
  p.junta(g, b, *cord)
  def pinta(P, N, M, G, L):
    t, ang, r = a.braco(P); mg = a.manga(P) & (G == 0); y = P[..., 1]; cor = np.array([.44, .33, .205]); c = cor * (1 + .22 * trama(P, 900)[..., None]) * (.93 + .14 * ruido(P, 60, 4)[..., None]); bd = np.maximum(suave(a.cin + .058 - y, 0, .003) * (~mg) * (G == 0), suave(t, 1.68, 1.69) * mg); c = mix(c, cor * .8, bd); c = np.where((G == 8)[..., None], BRANCO * .9, c); d1, a1 = decalque(P, N, 0, a.neck - .19 * a.h, .12); a1 = a1 * (G == 0); c = mix(c, d1 ** 2.2, a1); cs = linha(y - (a.cin + .058), .0015) * ~mg; return c, .94 - a1 * .5, a1 * .7, bd * np.sin(np.where(mg, ang * 34, np.arctan2(P[..., 0], P[..., 2]) * 130)) * .0009 - cs * .001 + trama(P, 500, 3) * .0006
  return p, pinta, None, {}
# ---------- calçados ----------
def sapato(a, base, sola, cores, pala=True):
  q = a.c.proxy(base); p = Peca(q['V'], q['F'], q['UV'], q['FU'], q['W']); meia = (p.UV[p.FU][:, :, 0].min(1) > .75) & (p.UV[p.FU][:, :, 1].max(1) < .17); p.G[meia] = 1; n = p.N(); sh = np.zeros(len(p.V), bool); sh[np.unique(p.F[~meia])] = True; p.V[sh] += n[sh] * .0035; p.V[~sh] += n[~sh] * .001; out = []
  for s in (1, -1):
    lado = 'Left' if s > 0 else 'Right'; m = sh & (p.V[:, 0] * s > 0); Q = p.V[m]; ymin = Q[:, 1].min(); R = Q[Q[:, 1] < ymin + .035]; c = R[:, [0, 2]].mean(0); an = np.linspace(0, 2 * math.pi, 48, endpoint=False); D = np.stack([np.cos(an), np.sin(an)], 1); sup = ((R[:, [0, 2]] - c) @ D.T).max(0)  # contorno do pé visto de cima
    K = 2 * D @ D.T; H = np.array([min(((sup[j]) / (D[j] @ d) for j in range(48) if D[j] @ d > .3)) for d in D]); O = c + D * H[:, None]; z0, z1 = O[:, 1].min(), O[:, 1].max(); k = (O[:, 1] - z0) / (z1 - z0); alt = sola[0] + (sola[1] - sola[0]) * (1 - suave(k, .1, .75)); bico = suave(k, .78, 1) * .012; anel = []
    nn = D; fundo = ymin - sola[2]
    for e, y in ((.000, 0), (.006, .002), (.0075, .35), (.0055, .5), (.0075, .65), (.0065, .96), (.001, 1.0), (-.012, .97)): yy = np.where(y < 1e-9, 0, 1) * 0 + fundo + (alt + sola[2]) * y + bico * (1 - y * .6); anel.append(np.stack([O[:, 0] + nn[:, 0] * e, yy, O[:, 1] + nn[:, 1] * e], 1))
    V = np.concatenate([np.repeat([[c[0], fundo + .002, c[1]]], 1, 0), *anel]); F = [[0, 1 + i, 1 + (i + 1) % 48] for i in range(48)]; U = [[.93, .93]] + [[.60 + .38 * (i / 48), .60 + .03 * r] for r in range(len(anel)) for i in range(48)]
    for r in range(len(anel) - 1):
      for i in range(48): x, y, z, w = 1 + r * 48 + i, 1 + r * 48 + (i + 1) % 48, 49 + r * 48 + i, 49 + r * 48 + (i + 1) % 48; F += [[x, z, y], [y, z, w]]
    d = ((V[:, None] - p.V[m][None]) ** 2).sum(-1).argmin(1); so = Peca(V, np.array(F), np.array(U), np.array(F), p.W[m][d], np.full(len(F), 2)); dz = suave(V[:, 2], a.J['LeftToeBase'][2] - .02, a.J['LeftToeBase'][2] + .03); w = np.zeros((len(V), 22)); w[:, OSSOS.index(lado + 'Foot')] = 1 - dz; w[:, OSSOS.index(lado + 'ToeBase')] = dz; so.W = w; out.append(so)
    if pala:  # cadarço de verdade: cinco voltas
      T = arvore(p.V, p.F); f = a.J[lado + 'Foot']; tb = a.J[lado + 'ToeBase']; ei = tb - f; ei[1] = 0; ei /= np.linalg.norm(ei); la = np.cross([0, 1, 0], ei)
      for j in range(5):
        for cr in (1, -1):
          C = []
          for h in np.linspace(-1, 1, 7): b = f + ei * (.048 + .0155 * j + .0075 * h * cr) * a.h * 1.05 + la * .019 * h; q, n, _, _ = T.ray_cast(Vector(b + [0, .2, 0]), Vector((0, -1, 0))); C.append(np.array(q) + np.array(n) * .0022) if q is not None else 0
          if len(C) > 3: out.append(tubo(C, .0022, w[0] * 0 + a.osso(lado + 'Foot'), 3, 4, (.60, .88, .38, .02)))
  p.junta(*out); p.sola = -(p.V[:, 1].min())
  def pinta(P, N, M, G, L):
    b, det, sol, cad, met = cores; S = np.where(P[..., 0] > 0, 1, -1); f = np.where((S > 0)[..., None], a.J['LeftFoot'], a.J['RightFoot']); tb = np.where((S > 0)[..., None], a.J['LeftToeBase'], a.J['RightToeBase']); e = tb - f; e[..., 1] = 0; e /= np.linalg.norm(e, axis=-1, keepdims=True); z = ((P - f) * e).sum(-1); x = (P[..., 0] - f[..., 0]) * e[..., 2] - (P[..., 2] - f[..., 2]) * e[..., 0]; y = P[..., 1]; c = np.ones(P.shape) * b; h = np.zeros(M.shape); hd = (z < -.012 - (y - .04) * .3); dt = np.maximum(hd, (z > .165 * a.h) * 1.) * (G == 0); c = mix(c, det, dt); fx = np.zeros(M.shape)
    for k in (.020,): fx = np.maximum(fx, linha((z - .045 - k) + (y - .045) * 1.1, .010) * (y < .078) * (abs(x) > .018) * (G == 0))
    c = mix(c, det if not met else OURO, fx); c = np.where((G == 1)[..., None], np.array([.80, .80, .78]) * (.9 + .1 * np.sin(np.arctan2(P[..., 0] - f[..., 0], P[..., 2] - f[..., 2]) * 40))[..., None], c); c = np.where((G == 2)[..., None], sol, c); c = np.where((G == 3)[..., None], cad, c); bor = linha(z + .012 + (y - .04) * .3, .002) + linha(z - .165 * a.h, .002); fr = np.sin(z * 500) * (G == 2) * (y < .004); mm = (met * np.maximum(dt, fx) * .85 if met else 0 * fx); return c * (1 + .12 * trama(P, 900)[..., None]), np.where(G == 2, .55, np.where(G == 1, .95, np.where(mm > .4, .32, .5))), mm, -np.clip(bor, 0, 1) * (G == 0) * .0008 + fx * .0008 + fr * .001
  return p, pinta, None, {'sola': float(p.sola)}
def tenis_dourado(a): return sapato(a, 'shoes_shoes05', (.030, .038, .010), (PRETO * 1.3, OURO, BRANCO, OURO * .9, 1))
def tenis_vermelho(a): return sapato(a, 'shoes_shoes05', (.028, .036, .010), (VERM, BRANCO, BRANCO, BRANCO, 0))
def tenis_nautico(a): return sapato(a, 'shoes_shoes05', (.020, .024, .006), (np.array([.018, .05, .15]), np.array([.50, .33, .17]), BRANCO, BRANCO, 0))
# ---------- conjunto neon: estampa própria da NH (emblema, caveiras, estrelas, raios, coroas e chamas) ----------
NEON = [(255, 62, 168), (64, 236, 255), (124, 255, 92), (255, 214, 70), (176, 96, 255), (255, 92, 70), (236, 232, 222), (214, 168, 96)]; TILE = {}
def icone(k, cor):  # cada desenho em um quadrado próprio
  from PIL import ImageDraw; S = 400; i = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(i); c = S / 2; P = lambda v: [(c + x * c, c + y * c) for x, y in v]; e = (20, 16, 24, 255); cor = tuple(cor) + (255,)
  if k == 'caveira':
    d.ellipse((c - .72 * c, c - .86 * c, c + .72 * c, c + .42 * c), fill=cor); d.rounded_rectangle((c - .42 * c, c + .1 * c, c + .42 * c, c + .8 * c), 34, fill=cor)
    for z in (-1, 1): d.ellipse((c + z * .31 * c - 42, c - .28 * c - 40, c + z * .31 * c + 42, c - .28 * c + 46), fill=e)
    d.polygon(P([(0, .02), (-.1, .24), (.1, .24)]), fill=e); [d.line(P([(x, .46), (x, .78)]), fill=e, width=11) for x in (-.2, 0, .2)]
  elif k == 'estrela': d.polygon(P([(math.sin(a * math.pi / 5) * (.86 if a % 2 == 0 else .36), -math.cos(a * math.pi / 5) * (.86 if a % 2 == 0 else .36)) for a in range(10)]), fill=cor)
  elif k == 'raio': d.polygon(P([(.18, -.9), (-.5, .12), (-.06, .12), (-.22, .9), (.52, -.22), (.06, -.22)]), fill=cor)
  elif k == 'coroa': d.polygon(P([(-.8, .5), (-.8, -.4), (-.38, .02), (0, -.66), (.38, .02), (.8, -.4), (.8, .5)]), fill=cor); d.line(P([(-.8, .26), (.8, .26)]), fill=e, width=16)
  elif k == 'chama': d.polygon(P([(0, -.92), (.24, -.42), (.5, -.52), (.64, .2), (.42, .72), (0, .9), (-.42, .72), (-.64, .2), (-.36, -.12), (-.16, -.3)]), fill=cor); d.polygon(P([(.04, -.05), (.28, .34), (.18, .66), (0, .74), (-.18, .66), (-.28, .34)]), fill=e)
  elif k == 'nh': a = EMB.split()[3].resize((S, int(S * EMB.height / EMB.width))); g = np.asarray(EMB.convert('L').resize(a.size)) / 255.; M = (np.asarray(a) / 255. * np.clip(.35 + g * 1.5, 0, 1) * 255).astype('u1'); y = (S - a.height) // 2; i.paste(Image.new('RGBA', a.size, cor), (0, y), Image.fromarray(M))
  return i
def neon_tile(claro=False, n=7, L=1400):
  from PIL import ImageDraw
  if claro in TILE: return TILE[claro]
  fundo = (238, 236, 230) if claro else (13, 12, 15); im = Image.new('RGB', (L, L), fundo); r = np.random.default_rng(11 + claro); q = L / n
  K = ['caveira', 'nh', 'estrela', 'raio', 'nh', 'coroa', 'caveira', 'chama', 'estrela']
  for y in range(n):
    for x in range(n):
      k = K[(x * 2 + y * 5) % 9]; cor = NEON[(x * 3 + y * 5 + x * y) % 8]; cor = tuple(int(v * .78) for v in cor) if claro else cor; t = int(q * (1.0 if k in ('caveira', 'nh') else .66)); i = icone(k, cor).resize((t, t), Image.LANCZOS).rotate(r.uniform(-14, 14), Image.BICUBIC, True); px, py = int((x + .5 * (y % 2) + .5) * q - i.width / 2), int((y + .5) * q - i.height / 2); [im.paste(i, (px + a, py + b), i) for a in (-L, 0, L) for b in (-L, 0, L)]
  d = ImageDraw.Draw(im)
  for y in range(n):
    for x in range(n): cx, cy = ((x + .5 * (y % 2)) * q) % L, y * q; c = NEON[(x + 3 * y) % 8]; d.ellipse((cx - 8, cy - 8, cx + 8, cy + 8), fill=tuple(int(v * .8) for v in c))
  TILE[claro] = (np.asarray(im) / 255.) ** 2.2; return TILE[claro]
def neon(u, v, claro=False, tam=.40): T = neon_tile(claro); L = len(T); return T[(-v / tam * L).astype(int) % L, (u / tam * L).astype(int) % L]
def jaqueta_neon(a):
  p, _, _, _ = jaqueta_corrida(a); T = arvore(p.V, p.F); C = []  # corrente de elos no peito
  for an in np.linspace(-1.25, 1.25, 27):
    x = math.sin(an) * .088 * a.h; y = a.neck + .012 * a.h - .115 * a.h * (math.cos(an) + .1); q, n, _, _ = T.ray_cast(Vector((x, y, .6)), Vector((0, 0, -1)));
    if q is not None: C.append(np.array(q) + np.array(n) * .006)
  for i in range(len(C) - 1):
    e = C[i + 1] - C[i]; l = np.linalg.norm(e) * .74; e /= np.linalg.norm(e) + 1e-9; w = np.cross(e, [0, 0, 1]) if i % 2 else np.array([0, 0, 1.]); w -= e * (w @ e); w /= np.linalg.norm(w); m = (C[i] + C[i + 1]) / 2; p.junta(tubo([m + e * l * math.cos(g) + w * .0044 * math.sin(g) for g in np.arange(6) / 6 * 2 * math.pi], .0017, a.peso(m)[0], 8, 3, (.72, .05, .2, .05), True))
  b = C[len(C) // 2] - [0, .019, 0]; k = caixa(b, np.array([.012, 0, 0]), np.array([0, .015, 0]), np.array([0, 0, .005]), a.peso(b)[0], 8, .2, (.72, .12, .1, .05)); p.junta(k)
  def pinta(P, N, M, G, L):
    x, y = P[..., 0], P[..., 1]; t, ang, r = a.braco(P); mg = a.manga(P); br = mg & (x > 0); u = np.where(mg, ang * .058, np.arctan2(x, P[..., 2] - .005) * .15); v = np.where(mg, -t * .28, y); c = np.where(br[..., None], neon(u, v, True), neon(u, v)); brilho = c.max(-1)
    bd = np.maximum(suave(a.cin + .055 - y, 0, .004) * ~mg * (G == 0), suave(t, 1.70, 1.71) * mg); c = mix(c, PRETO * 1.1, bd); c = mix(c, BRANCO, linha(t - 1.695, .01) * mg); c = np.where((G == 5)[..., None], BRANCO, c); g = (G == 6) | (G == 8); c = np.where(g[..., None], OURO, c)
    return c * (1 + .12 * trama(P, 1200)[..., None]), np.where(g, .28, .62 - .12 * (brilho > .3)), g * .95, bd * (np.sin(np.where(mg, ang * 30, x * 700)) * .0006) + trama(P, 600, 3) * .0003
  return p, pinta, None, {}
def calca_neon(a):
  p = legs(a, .008, .012); p.barra(.005, .015)
  def pinta(P, N, M, G, L):
    t, ang, r = a.perna(P); fora = np.cos(ang) > 0; w = r * np.sin(ang); c = neon(ang * .078 * np.where(P[..., 0] > 0, 1, -1) + .1, P[..., 1] + .07); f = (abs(w) < .022) & fora; c = mix(c, BRANCO, f); c = mix(c, PRETO, np.maximum(linha(w - .0235, .002), linha(w + .0235, .002)) * fora); bd = suave(t, 1.80, 1.805); c = mix(c, PRETO * 1.1, bd); return c * (1 + .12 * trama(P, 1200)[..., None]), np.where(f, .55, .6), 0 * t, bd * np.sin(ang * 40) * .0006 + trama(P, 700, 3) * .0003
  return p, pinta, 'outfit_male_casualsuit03_normal.jpg', {}
def tenis_branco(a): return sapato(a, 'shoes_shoes05', (.032, .040, .012), (BRANCO * 1.1, BRANCO, BRANCO, BRANCO, 0))
# ---------- rua: ideias vistas em personagens de streetwear, com corte, cor e estampa nossos ----------
LIMAO = np.array([.30, .78, .06]); MENTA = np.array([.16, .44, .27])
def agasalho_preto(a):
  p, _, _, _ = jaqueta_corrida(a)
  def pinta(P, N, M, G, L):
    x, y = abs(P[..., 0]), P[..., 1]; t, ang, r = a.braco(P); mg = a.manga(P) & (G == 0); fr = ~mg & (G == 0); c = PRETO * 1.35 * (1 + .3 * trama(P, 1300)[..., None]); d = y - (a.neck - .10 * a.h - .30 * a.h * (1 - np.clip(x / (.15 * a.h), 0, 1) ** 1.6)); viv = linha(d, .0032) * fr * (x < .16 * a.h); viv = np.maximum(viv, linha(ang - .35, .032) * mg * (t < 1.66)); pal = fr & (d > 0); c = np.where(pal[..., None], c * 1.9, c); c = mix(c, BRANCO, viv); bd = np.maximum(suave(a.cin + .055 - y, 0, .004) * fr, suave(t, 1.70, 1.71) * mg); c = mix(c, PRETO, bd); d1, a1 = decalque(P, N, .085 * a.h, a.neck - .17 * a.h, .05); a1 = a1 * (G == 0); c = mix(c, d1 ** 2.2, a1); z = G == 6; c = np.where(z[..., None], BRANCO * .8, c)
    return c, np.where(z, .35, np.where(pal, .42, .58)) - a1 * .1, np.maximum(a1 * .8, z * .9), viv * .0009 + bd * np.sin(np.where(mg, ang * 30, P[..., 0] * 700)) * .0006 + trama(P, 700, 3) * .0002
  return p, pinta, None, {}
def calca_agasalho(a):
  p = legs(a, .009, .022); p.barra(.005, .015)
  def pinta(P, N, M, G, L): t, ang, r = a.perna(P); w = r * np.sin(ang); f = linha(w, .0035) * (np.cos(ang) > 0); c = mix(PRETO * 1.35 * (1 + .3 * trama(P, 1300)[..., None]), BRANCO, f); v = linha(ang - 1.57, .02) * (t > .1) * .5; return mix(c, PRETO * 2.6, v), .58 + 0 * t, 0 * t, f * .0009 + v * .0006 + trama(P, 700, 3) * .0002
  return p, pinta, 'outfit_male_casualsuit03_normal.jpg', {}
def moletom_caveira(a):
  p, _, _, _ = moletom(a); cv = icone('caveira', (150, 255, 70)); cr = icone('coroa', (255, 214, 70)); ig = Image.new('RGBA', (400, 620)); ig.alpha_composite(cr.resize((250, 250)), (75, 0)); ig.alpha_composite(cv, (0, 200))
  def pinta(P, N, M, G, L):
    t, ang, r = a.braco(P); mg = a.manga(P) & (G == 0); y = P[..., 1]; c = PRETO * 1.5 * (1 + .25 * trama(P, 900)[..., None]); e = np.where(mg, ang * .06, P[..., 0]); esc = (.5 + .5 * np.sin(e * 190 + 1.3 * np.sin(e * 71))) ** 3; gota = suave(np.where(mg, t * .28 - 1.50 * .28, (a.cin + .125 * a.h) - y) + esc * .05, .028, .031) * (G == 0); bd = np.maximum(suave(a.cin + .058 - y, 0, .003) * (~mg) * (G == 0), suave(t, 1.68, 1.69) * mg); c = mix(c, LIMAO, gota); c = mix(c, LIMAO * .55, bd); c = np.where((G == 8)[..., None], LIMAO, c); c = np.where((G == 7)[..., None], PRETO * 2, c)
    d1, a1 = decalque(P, N, 0, a.neck - .17 * a.h, .15, True, ig); d2, a2 = decalque(P, N, 0, a.neck - .24 * a.h, .22, False); a1, a2 = a1 * (G == 0), a2 * (G == 0); c = mix(mix(c, d1 ** 2.2, a1), d2 ** 2.2, a2); return c, .93 - a2 * .5, a2 * .7, bd * np.sin(np.where(mg, ang * 34, np.arctan2(P[..., 0], P[..., 2]) * 130)) * .0009 + gota * .0006 + trama(P, 500, 3) * .0006
  return p, pinta, None, {}
def casaco_menta(a):
  p, _, _, _ = jaqueta_corrida(a)
  def pinta(P, N, M, G, L):
    x, y = P[..., 0], P[..., 1]; t, ang, r = a.braco(P); mg = a.manga(P) & (G == 0); u = np.where(mg, ang * .058, np.where(abs(N[..., 2]) > .35, x, P[..., 2])); v = np.where(mg, t * .28, y); q = .042; f = lambda k: (np.abs((k / q) % 1 - .5) < .25) * 1.; cr = BRANCO * 1.05; c = mix(np.ones(P.shape) * cr, MENTA, .5 * f(u) + .5 * f(v)); c = mix(c, hx_('1f5b41'), np.maximum(linha((u / q + .5) % 1 - .5, .035), linha((v / q + .5) % 1 - .5, .035)) * .55); bd = np.maximum(suave(a.cin + .055 - y, 0, .004) * ~mg * (G == 0), suave(t, 1.70, 1.71) * mg); c = mix(c, hx_('1f5b41'), bd); c = np.where((G == 5)[..., None], hx_('1f5b41'), c); z = G == 6; c = np.where(z[..., None], OURO, c); d2, a2 = decalque(P, N, 0, a.neck - .25 * a.h, .2, False); a2 = a2 * (G == 0); c = mix(c, d2 ** 2.2, a2)
    return c * (1 + .15 * trama(P, 1100)[..., None]), np.where(z, .3, .8) - a2 * .4, np.maximum(a2 * .8, z * .9), bd * np.sin(np.where(mg, ang * 30, x * 700)) * .0008 + trama(P, 600, 3) * .0006
  return p, pinta, None, {}
def hx_(t): c = np.array([int(t[i:i + 2], 16) for i in (0, 2, 4)]) / 255.; return ((c + .055) / 1.055) ** 2.4
def calca_couro(a):
  p = legs(a, .007, .005); p.barra(.005, .015)
  def pinta(P, N, M, G, L): t, ang, r = a.perna(P); g = ruido(P, 260, 3) * ruido(P, 520, 5); j = np.clip(sum(linha(t - k, .006) for k in (.84, .90, .96, 1.02, 1.08)), 0, 1) * (np.sin(ang) > .1); return PRETO * 1.3 * (1 + .4 * g[..., None]) * (1 - .4 * j[..., None]), .30 + .25 * g, 0 * t, -g * .0009 - j * .0012
  return p, pinta, 'outfit_male_casualsuit03_normal.jpg', {}
def tenis_limao(a): return sapato(a, 'shoes_shoes05', (.034, .042, .013), (LIMAO, LIMAO * .35, LIMAO * .8, BRANCO, 0))
PECAS = {'jaqueta-grafite-nh': jaqueta_grafite, 'calca-cargo-preta': calca_cargo, 'tenis-dourado': tenis_dourado, 'jaqueta-corrida-vermelha': jaqueta_corrida, 'calca-de-pista': calca_pista, 'tenis-vermelho': tenis_vermelho, 'camisa-linho-branca': camisa_linho, 'bermuda-verde': bermuda, 'tenis-nautico': tenis_nautico, 'camiseta-oversized-preta': camiseta, 'moletom-areia': moletom, 'calca-jeans-azul': jeans, 'jaqueta-neon-nh': jaqueta_neon, 'calca-neon-nh': calca_neon, 'tenis-branco': tenis_branco, 'jaqueta-agasalho-preta': agasalho_preto, 'calca-agasalho-preta': calca_agasalho, 'moletom-caveira-limao': moletom_caveira, 'jaqueta-xadrez-menta': casaco_menta, 'calca-couro-preta': calca_couro, 'tenis-limao': tenis_limao}
def esconde(a, p, calcado=False, cima=False, alcance=.07, voltas=2):  # faces do corpo cobertas pela peça, longe das aberturas
  T = arvore(p.V, p.F); V, N = a.c.V, normais(a.c.V, a.c.F); us = np.unique(a.c.F); cob = np.zeros(len(V), bool)
  for i in us: cob[i] = T.ray_cast(Vector(V[i] - N[i] * .002), Vector(N[i]), alcance)[0] is not None
  e = np.concatenate([a.c.F[:, [0, 1]], a.c.F[:, [1, 2]], a.c.F[:, [2, 3]], a.c.F[:, [3, 0]]])
  for _ in range(voltas): x = cob.copy(); np.logical_and.at(x, e[:, 0], cob[e[:, 1]]); np.logical_and.at(x, e[:, 1], cob[e[:, 0]]); cob = x
  h = cob[a.c.F].all(1)
  if calcado: k = a.c.W[:, [OSSOS.index(b) for b in ('LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase')]].sum(1) > .5; h |= k[a.c.F].any(1)
  if cima:  # axila: o pano dobra ali; a pele por baixo nunca aparece
    for o in ('LeftArm', 'RightArm'): h |= (np.linalg.norm(V - (a.J[o] + [0, -.05 * a.h, 0]), axis=1) < .088 * a.h)[a.c.F].all(1)
  if cima == 2: h |= ((V[:, 1] < a.neck + .012 * a.h) & (V[:, 1] > a.neck - .1) & (abs(V[:, 0]) < .09 * a.h))[a.c.F].all(1)  # base do pescoço, dentro da gola do capuz
  return h
def faz(nome, sexo, L=1024):
  a = Ateliê(sexo); p, pinta, rel, op = PECAS[nome](a); P, N, M, G = mapa(p, L); c, r, m, h = pinta(P, N, M, G, L); nb = imagem(f'{A}/textures/{rel}', L) if rel else None
  if nb is not None: nb = np.where((nb.sum(-1) < .3)[..., None] | ((G > 0) & (G != 9) & (G != 1))[..., None], [.5, .5, 1], nb)
  cor = espalha(sr(np.clip(c, 0, 1)), M); nm = espalha(relevo(h, P, M, nb), M); orm = espalha(np.stack([np.ones_like(h), np.broadcast_to(r, h.shape), np.broadcast_to(m, h.shape)], -1), M, 4)
  u, F = separa(p.F, p.FU); n = p.N(); mat = {'cor': grava(cor, 84), 'normal': grava(nm, 80), 'orm': grava(orm[::2, ::2], 70), 'dupla': True}; W = p.W / p.W.sum(1, keepdims=True); hid = esconde(a, p, nome.startswith('tenis'), 2 if nome.startswith('moletom') else nome.startswith(('jaqueta', 'cami'))); ex = {'peca': nome, 'corpo': sexo, 'esconde': base64.b64encode(np.packbits(hid, bitorder='little').tobytes()).decode(), **{k: v for k, v in op.items() if k == 'sola'}}
  glb(f'{SAIDA}/{nome}.{sexo}.glb', [dict(nome=nome, V=p.V[u[:, 0]], N=n[u[:, 0]], UV=p.UV[u[:, 1]], F=F, W=W[u[:, 0]], mat=mat)], a.c.J, ex); print(nome, sexo, len(F), 'triângulos', os.path.getsize(f'{SAIDA}/{nome}.{sexo}.glb') >> 10, 'KB', 'esconde', int(hid.sum()), flush=True)
if __name__ == '__main__':
  sx = [x for x in RESTO if x in 'mf'] or ['m', 'f']; nm = [x for x in RESTO if x not in 'mf'] or list(PECAS)
  for n in nm:
    for s in sx: faz(n, s)
