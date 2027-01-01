# Modela a NeewHonor City: praça, fonte, orla e as fachadas com interior. Metros; fonte em (0, 0), baía em -z. Quem roda é montar.py.
from kit import *
SERIF = '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf'; R = random.uniform
COSTA = [(53, 46), (53, -4), (44, -20), (44, -42), (-58, -42)]  # linha do cais

# ---------- peças repetidas dos prédios ----------
def vitrine(x0, x1, y0, y1, z, n, porta=None, m='aco', e=.07, vidro='vidro', meio=None, solid=True):  # esquadria preta com vidro; porta = vão que fica aberto
  S = [((x0, y0 + e / 2, z), (x1, y0 + e / 2, z)), ((x0, y1, z), (x1, y1, z))]; w = (x1 - x0) / n; porta = () if porta is None else porta if isinstance(porta, tuple) else (porta,); S = S[1:] if porta else S
  for i in range(n + 1): S.append(((x0 + w * i, y0, z), (x0 + w * i, y1, z)))
  if meio: S.append(((x0, meio, z), (x1, meio, z)))
  for i in range(n):
    a, b = x0 + w * i, x0 + w * (i + 1)
    if i in porta:
      if not meio: S.append(((a, y0 + 2.5, z), (b, y0 + 2.5, z)))
      pane(a, b, meio or y0 + 2.5, y1, z, vidro); continue
    pane(a, b, y0, y1, z, vidro)
    if porta: S.append(((a, y0 + e / 2, z), (b, y0 + e / 2, z)))
    if solid: solido(a, b, z - .08, z + .08, y0, y1)
  barras(m, S, e, e * 1.5)
def pane(a, b, y0, y1, z, m='vidro'):
  bm = bmesh.new(); bm.faces.new([bm.verts.new(B(*p)) for p in ((a, y0, z), (b, y0, z), (b, y1, z), (a, y1, z))]); add(bm, m)
def paneL(p, q, y0, y1, m='vidro'):  # vidro entre dois pontos do chão
  bm = bmesh.new(); bm.faces.new([bm.verts.new(B(*v)) for v in ((p[0], y0, p[1]), (q[0], y0, q[1]), (q[0], y1, q[1]), (p[0], y1, p[1]))]); add(bm, m)
def sala(x0, x1, z0, z1, h, piso='laje', parede='ripa', teto='preto', y=0, t=.2, lados=(True, True, True), fora=None):  # caixa com piso, teto e paredes do fundo, esquerda e direita
  box(piso, x0, x1, y - .1, y + .03, z0, z1); box(teto, x0, x1, y + h, y + h + .15, z0, z1)
  if lados[0]: box(parede, x0 - t, x1 + t, y, y + h, z0 - t, z0, solid=True)
  if lados[1]: box(parede, x0 - t, x0, y, y + h, z0, z1, solid=True)
  if lados[2]: box(parede, x1, x1 + t, y, y + h, z0, z1, solid=True)
def anel(x, y, z, r, alt=.1, cabo=0, rz=None, m='anel'):  # luminária circular
  volta('preto', [(0, 0), (.07, 0), (.07, alt), (0, alt)], x, y, z, 0, 360, r, rz, 7.5, True); volta(m, [(-.008, .02), (-.008, alt - .02)][::-1], x, y, z, 0, 360, r, rz, 7.5); volta(m, [(.012, -.004), (.058, -.004)], x, y, z, 0, 360, r, rz, 7.5)
  if cabo: barras('aco', [((x + r * math.cos(a), y + alt, z + (rz or r) * math.sin(a)), (x + r * math.cos(a), cabo, z + (rz or r) * math.sin(a))) for a in (.5, 2.6, 4.7)], .015)
def pendente(x, y, z, topo):  # cúpula preta de oficina
  torno('preto', [(.24, 0), (.23, .03), (.12, .16), (.05, .2), (.05, .27), (.001, .28)], x, y, z, 18, False); disco('lampada', .1, x, y + .04, z, 12, baixo=True); barras('aco', [((x, y + .27, z), (x, topo, z))], .015); luz('SPOT', x, y - .02, z, 70, tam=.1, para=(x, 0, z), cone=120); halo(x, y, z, .8)
def vaso(x, z, r=.34, h=.62, m='preto', y=0, s=1.0, tipo='folhas', solid=True):
  torno(m, [(r * .72, 0), (r * .96, h * .85), (r, h), (r * .9, h), (r * .88, h - .05), (.001, h - .04)], x, y, z, 22); verde(tipo, (x, y + h - .08, z), s=s)
  if solid: redondo(x, z, r, y, y + h + .6)
def poste(x, z, y=0, solid=True): prop('poste', x, y, z); luz('POINT', x, y + .8, z, 14, tam=.09); halo(x, y + .82, z, .9); solid and redondo(x, z, .12, y, y + 1)
def telhado(x0, x1, z0, z1, y, h, eixo='x', beira=.35):  # duas águas de barro; cumeeira no eixo x ou z
  for s in (-1, 1):
    bm = bmesh.new(); l = bm.loops.layers.uv.new('uv')
    if eixo == 'x': c = (z0 + z1) / 2; e = z1 + beira if s > 0 else z0 - beira; W = math.hypot(e - c, h); V = [(x0 - beira, y - .08, e), (x1 + beira, y - .08, e), (x1 + beira, y + h, c), (x0 - beira, y + h, c)]; L = x1 - x0 + 2 * beira
    else: c = (x0 + x1) / 2; e = x1 + beira if s > 0 else x0 - beira; W = math.hypot(e - c, h); V = [(e, y - .08, z1 + beira), (e, y - .08, z0 - beira), (c, y + h, z0 - beira), (c, y + h, z1 + beira)]; L = z1 - z0 + 2 * beira
    f = bm.faces.new([bm.verts.new(B(*v)) for v in V])
    for lp, uv in zip(f.loops, ((0, 0), (L / 2.2, 0), (L / 2.2, W / 2.2), (0, W / 2.2))): lp[l].uv = uv
    bm.normal_update()
    if f.normal.z < 0: bmesh.ops.reverse_faces(bm, faces=[f])
    add(bm, 'barro', uv=False); beiral(V[0], V[1])
  box('reboco', x0, x1, y - .3, y - .05, z0, z1)
  a, b = ((x0 - beira, y + h, (z0 + z1) / 2), (x1 + beira, y + h, (z0 + z1) / 2)) if eixo == 'x' else (((x0 + x1) / 2, y + h, z0 - beira), ((x0 + x1) / 2, y + h, z1 + beira)); cano('barro', [a, b], .11)
  for e in ((x0, x1) if eixo == 'x' else (z0, z1)):
    T = [(z0, y - .1), (z1, y - .1), ((z0 + z1) / 2, y + h - .05)] if eixo == 'x' else [(x0, y - .1), (x1, y - .1), ((x0 + x1) / 2, y + h - .05)]; prisma('reboco', T, e - .1 if e in (x1, z1) else e, e if e in (x1, z1) else e + .1, 'x' if eixo == 'x' else 'z')
def beiral(a, b, passo=.24):  # fila de telhas na ponta do telhado
  n = int(math.dist(a, b) / passo); bm = bmesh.new(); d = (Vector(b) - Vector(a)) / n; t = d.normalized()
  for i in range(n):
    p = Vector(a) + d * (i + .5); o = Vector((-t.z, 0, t.x)) * .16; q = p - o; w = p + o; A, C = B(*q), B(*w); D = C - A; bmesh.ops.create_cone(bm, cap_ends=True, segments=7, radius1=.1, radius2=.1, depth=D.length, matrix=Matrix.Translation((A + C) / 2) @ D.to_track_quat('Z', 'Y').to_matrix().to_4x4())
  add(bm, 'barro', None, True)
def guarda(pts, y, h=1.05, m='aco', vidro=False, passo=.12, solid=False):  # guarda-corpo por pontos (x, z)
  S = []; 
  for (a, c), (b, d) in zip(pts, pts[1:]):
    L = math.dist((a, c), (b, d)); S += [((a, y + h, c), (b, y + h, d))]; 
    if vidro: paneL((a, c), (b, d), y + .04, y + h - .03)
    else:
      S += [((a, y + .1, c), (b, y + .1, d))]; n = max(1, round(L / passo)); S += [((a + (b - a) * i / n, y + .1, c + (d - c) * i / n), (a + (b - a) * i / n, y + h, c + (d - c) * i / n)) for i in range(n + 1)]
  barras(m, S, .026 if not vidro else .045)
def toldo(x0, x1, y, h, prof, marca=True, m='lona'):  # toldo inclinado com saia
  prisma(m, [(0, y + h), (prof, y), (prof, y - .22), (prof - .03, y - .22), (prof - .03, y - .03), (0, y + h - .06)], x0, x1, 'x'); a = math.atan2(h, prof)
  if marca: emblema((x0 + x1) / 2, y + h * .5, prof * .5 + .04, .55, .03, False, rot=Matrix.Rotation(-(math.pi / 2 - a), 4, 'X'))
def arara(x0, x1, y, z, cores, tam=.62):  # roupas penduradas num cabideiro
  barras('latao', [((x0, y, z), (x1, y, z))], .025); n = int((x1 - x0) / .085)
  for i in range(n):
    x = x0 + .05 + i * .085; L = tam * R(.85, 1.1); w = R(.19, .24); c = cores[i % len(cores)]; bm = bmesh.new(); V = [(-.06, 0), (-w, -.07), (-w - .07, -.5 * L), (-w - .01, -.52 * L), (-w + .03, -.25), (-w + .03, -L), (w - .03, -L), (w - .03, -.25), (w + .01, -.52 * L), (w + .07, -.5 * L), (w, -.07), (.06, 0)]
    for s in (-.022, .022): bm.faces.new([bm.verts.new(B(x + s + R(-.01, .01), y - .03 + v, z + u)) for u, v in V])
    add(bm, c)
def prateleiras(x0, x1, z, ys, prof=.32, m='carvalho', led='luz', lado=1):  # encostadas na parede em z, avançando para +z
  for y in ys: box(m, x0, x1, y - .035, y, z, z + prof * lado if lado > 0 else z); box(led, x0 + .03, x1 - .03, y - .05, y - .036, z + .02, z + .05)
def bone(x, y, z, m='preto'): torno(m, [(.085, 0), (.09, .04), (.07, .09), (.03, .115), (.001, .12)], x, y, z, 12, False); box(m, x - .07, x + .07, y, y + .012, z + .06, z + .17, .005)
def tenis(x, y, z, m='branco'): box(m, x - .05, x + .05, y, y + .035, z - .14, z + .14, .012); box(m, x - .042, x + .042, y + .03, y + .1, z - .13, z + .02, .02); box('ouro', x - .051, x + .051, y + .05, y + .06, z - .06, z + .0)
def janela_casarao(x, y, w=1.15, h=2.2, z=0):  # moldura azul em arco, folhas de vidro e balcão de ferro
  e = .14; prisma('azul', arco(x - w / 2 - e, x + w / 2 + e, y, y + h + e, .42), z, z + .1, 'z', [arco(x - w / 2, x + w / 2, y + .02, y + h, .36)], smooth=False); prisma('quarto', arco(x - w / 2, x + w / 2, y, y + h, .36), z - .22, z - .2, 'z'); S = [((x, y, z - .05), (x, y + h, z - .05))] + [((x - w / 2, y + t, z - .05), (x + w / 2, y + t, z - .05)) for t in (.05, .55, 1.1, 1.65)]; barras('branco', S, .045)
def sacada(x0, x1, y, z=0, prof=.75, m='aco'): box('reboco', x0 - .05, x1 + .05, y - .16, y, z, z + prof + .05, .03); guarda([(x0, z), (x0, z + prof), (x1, z + prof), (x1, z)], y, 1.0, m, passo=.13)
def lanterna(x, y, z): prop('lanterna', x, y, z); luz('POINT', x, y + .22, z + .28, 26, tam=.05); halo(x, y + .2, z + .25, 1.1)
def canteiro(x0, x1, z0, z1, h=.5, m='concreto', led=True, flores=.35, y=0, dens=1.6, solid=True, grande=None):  # canteiro retangular com luz no pé
  box(m, x0, x1, y + .06, y + h, z0, z1, .03, solid=False); box('terra', x0 + .1, x1 - .1, y + h - .02, y + h + .01, z0 + .1, z1 - .1); solid and solido(x0, x1, z0, z1, y, y + h + .5); box('preto', x0 + .05, x1 - .05, y, y + .08, z0 + .05, z1 - .05)
  if led: [box('luz', *q) for q in ((x0 + .02, x1 - .02, y + .03, y + .055, z1 - .04, z1 - .02), (x0 + .02, x1 - .02, y + .03, y + .055, z0 + .02, z0 + .04), (x0 + .02, x0 + .04, y + .03, y + .055, z0, z1), (x1 - .04, x1 - .02, y + .03, y + .055, z0, z1))]
  n = max(1, int((x1 - x0) * (z1 - z0) * dens))
  for i in range(n): verde('flor' if random.random() < flores else random.choice(('folhas', 'folhas', 'capim')), (R(x0 + .25, x1 - .25), y + h, R(z0 + .2, z1 - .2)), s=R(.7, 1.1))
def mesa(x, z, sombra=None, yaw=0, cad=4, y=0):  # mesinha de café com cadeiras e guarda-sol
  prop('mesa', x, y, z); redondo(x, z, .42, y, y + .8)
  for i in range(cad): a = rad(yaw + 360 / cad * i); px, pz = x + .78 * math.sin(a), z + .78 * math.cos(a); prop('cadeira', px, y, pz, yaw + 360 / cad * i + 180); redondo(px, pz, .2, y, y + .8)
  prop('vela', x + .1, y + .745, z + .05); halo(x + .1, y + .84, z + .05, .45); luz('POINT', x + .1, y + 1, z, 5, tam=.05)
  if sombra: prop('guardasol_' + sombra, x, y, z)

# ---------- prédios ----------
def store():
  w, h, d = 4.55, 4.0, 9.6; sala(-w, w, -d, 0, h, 'laje', 'ripa'); box('ripa', -w - .2, w + .2, h + .15, 7.3, -d - .2, 0, solid=True); box('preto', -w - .25, w + .25, 7.3, 7.45, -d - .25, .08, .02)
  for x in (-w - .1, w + .1): box('preto', x - .12, x + .12, 0, 5.9, -.1, .16, .015, solid=True)
  vitrine(-w, w, .02, 3.62, -.04, 4, 3); toldo(-w - .15, w + .15, 3.72, 1.75, 1.45, False); a = math.atan2(1.75, 1.45); rot = Matrix.Rotation(-(math.pi / 2 - a), 4, 'X'); emblema(-2.6, 4.66, .79, 1.5, .1, False, rot=rot); texto('NH STORE', 'letrao', 1.05, 4.62, .8, 1.15, depth=.1, lado='ouro', rot=rot, estica=1.08); luz('AREA', 0, 5.9, 2.4, 60, tam=3, para=(0, 4.5, .6)); box('luz', -w, w, 3.5, 3.53, 1.36, 1.39)
  for i in range(11): x = -w + .3 + i * .86; verde('flor', (x, 7.3 + R(-.1, .15), .15 + R(0, .2)), s=R(.9, 1.5))
  verde('flor', (-.5, 6.9, .3), (w + .2, 6.9, .3), cai=1.6, n=26); verde('hera', (-w, 7.3, .12), (w, 7.3, .12), cai=1.7, n=20); verde('hera', (-w - .1, 7.3, .2), (-w + .5, 7.3, .2), cai=3.6, n=6)
  # vitrine: dois manequins sobre blocos iluminados
  for x, mm in ((-3.1, 'manequim_a'), (-1.15, 'manequim_b')): box('pedra', x - .72, x + .72, .1, .36, -1.75, -.55, .02, solid=True); box('luz', x - .7, x + .7, .06, .09, -1.73, -.57); prop(mm, x, .36, -1.15); luz('SPOT', x + .5, 3.8, .2, 150, para=(x, 1.4, -1.15), cone=50)
  anel(-1.9, 3.35, -2.6, 1.25, .09, h); emblema(0, 2.45, -d + .06, 1.25, .1); luz('SPOT', 0, 3.9, -d + 2.2, 120, para=(0, 2.3, -d), cone=55)
  for x0, x1 in ((-4.4, -1.5), (1.5, 4.4)): box('carvalho', x0, x1, 2.35, 2.42, -d + .02, -d + .45); box('luz', x0, x1, 2.32, 2.345, -d + .05, -d + .08); arara(x0 + .1, x1 - .1, 2.05, -d + .35, ('preto', 'vinho', 'creme', 'grafite', 'preto', 'branco')); prateleiras(x0, x1, -d + .02, (.35, .7))
  for i in range(7): tenis(-4.1 + i * .38, .7, -d + .2, 'branco' if i % 2 else 'grafite'); tenis(1.8 + i * .38, .35, -d + .2, 'branco')
  for s in (-1,): prop_x = -w + .02; [box('carvalho', -w, -w + .34, y - .035, y, -7.4, -3.2) or box('luz', -w + .02, -w + .05, y - .055, y - .037, -7.4, -3.2) for y in (.9, 1.45, 2.0, 2.55)]
  for i, y in enumerate((.9, 1.45, 2.0, 2.55)):
    for j in range(7): bone(-w + .17, y, -7.1 + j * .6, ('preto', 'grafite', 'vinho', 'preto')[(i + j) % 4])
  box('pedra', w - 1.05, w - .35, 0, 1.0, -6.4, -3.4, .02, solid=True); box('luz', w - 1.06, w - 1.04, .08, .11, -6.4, -3.4); box('preto', w - .9, w - .6, 1.0, 1.32, -5.2, -4.8, .02); box('carvalho', -.9, .9, 0, .8, -6.6, -5.2, .03, solid=True)
  for i in range(5): box(('preto', 'vinho', 'creme')[i % 3], -.75 + i * .32, -.5 + i * .32, .8, .86 + .03 * (i % 3), -6.2, -5.7, .012)
  vaso(1.5, -.9, .33, .66, s=1.5); vaso(-3.9, -d + 1.4, .28, .5, s=1.1, solid=False); verde('hera', (-w + .5, h, -2), (-w + .9, h, -2.6), cai=1.1, n=5)
  for x, z in ((0, -2.5), (-2.6, -5.5), (2.4, -5.5), (0, -8)): luz('AREA', x, h - .05, z, 85, tam=1.2)
  vaso(w + .1, .85, .38, .8, 'concreto', s=1.5, tipo='folhas')
def barber():
  w, h, d = 3.05, 3.75, 9.0; sala(-w, w, -d, -.3, h, 'mosaico', 'concreto', 'preto'); prisma('reboco', [(-w - .2, 0), (w + .2, 0), (w + .2, 7.7), (-w - .2, 7.7)], -.3, 0, 'z', [arco(-2.45, 2.45, -.01, 3.25, .75, 18)] + [arco(x - .58, x + .58, 4.72, 6.92, .36) for x in (-1.35, 1.35)])
  for x in (-w - .2, 2.45): solido(x, x + .8, -.3, 0)
  e = .2; prisma('azul', arco(-2.45 - e, 2.45 + e, 0, 3.25 + e, .85, 18), -.05, .09, 'z', [arco(-2.45, 2.45, -.01, 3.25, .75, 18)]); vitrine(-2.45, 2.45, .02, 2.5, -.2, 4, 2, 'preto'); pane(-2.3, 2.3, 2.5, 3.2, -.2)
  box('reboco', -w - .2, w + .2, 4.3, 7.7, -d - .2, -.35, solid=True); box('reboco', -w - .3, w + .3, 4.2, 4.42, 0, .14, .03); box('reboco', -w - .35, w + .35, 7.45, 7.7, -.1, .25, .05); texto('NH BARBER', 'preto', 0, 3.6, .05, .72, SERIF, .08); luz('SPOT', 0, 4.1, 1.6, 90, para=(0, 3.7, 0), cone=110)
  for x in (-1.35, 1.35): janela_casarao(x, 4.72)
  sacada(-2.6, 2.6, 4.66, 0, .85); telhado(-w - .1, w + .1, -d, 0, 7.7, 1.5); luz('AREA', 0, 7.2, 1.1, 30, tam=2, para=(0, 5.5, 0)); verde('hera', (w + .1, 7.5, .1), (w - .35, 7.5, .1), cai=4.3, n=12); verde('flor', (-w - .1, 7.0, .2), (-w + 1.1, 6.6, .25), cai=1.3, n=10)
  for x in (-2.95, 2.95): lanterna(x, 2.75, .02)
  prop('poste_barbeiro', -2.95, 1.35, .22); luz('POINT', -2.95, 1.9, .5, 10)
  for x in (-1.5, .1): prop('barbeiro', x, .03, -3.4, 200); redondo(x, -3.4, .45, 0, 1.3)
  for x in (-2.2, -.7, .8):  # espelhos com lâmpadas na parede do fundo e da esquerda
    P = arredonda(x - .36, x + .36, 1.0, 2.35, .34, 7); prisma('inox', P, -d + .02, -d + .05, 'z')
    for i in range(18): a = i / 18 * 2 * math.pi; torno('lampada', [(.001, -.032), (.032, 0), (.001, .032)], x + .44 * math.cos(a), 1.675 + .74 * math.sin(a) * .98, -d + .07, 8, False)
    luz('AREA', x, 1.7, -d + .35, 34, tam=.6, para=(x, 1.5, 0))
  box('carvalho', -2.9, 1.3, .8, .9, -d, -d + .5, .01, solid=True); box('preto', -2.9, 1.3, 0, .8, -d, -d + .45); prateleiras(1.6, 2.95, -d + .02, (1.1, 1.55, 2.0))
  for i in range(8): torno(('latao', 'preto', 'branco')[i % 3], [(.035, 0), (.035, .12), (.015, .14), (.015, .18), (.001, .185)], -2.6 + i * .5, .9, -d + .25, 8)
  for x, z in ((-1.5, -2.6), (.1, -2.6), (1.7, -4.6)): pendente(x, 2.55, z, h)
  box('couro', 1.7, 2.9, .2, .48, -4.9, -3.1, .06, solid=True); box('couro', 2.65, 2.95, .45, .95, -4.9, -3.1, .06); vaso(2.5, -1.3, .26, .5, s=1, solid=False); luz('AREA', 0, h - .05, -5.5, 70, tam=1.6)
  for i in range(3): box('preto', w - .03, w - .01, 1.5, 2.1, -6.8 + i * .9, -6.3 + i * .9); box('creme', w - .04, w - .03, 1.56, 2.04, -6.74 + i * .9, -6.36 + i * .9)
  vaso(-2.1, .75, .42, .9, 'concreto', s=1.6); vaso(w + .05, .75, .36, .8, 'concreto', s=1.4)
def ink():
  w, h, d = 4.5, 3.55, 11.0; sala(-w, w, -d, 0, h, 'laje', 'grafite'); vitrine(-w + .1, w - .1, .02, 3.1, -.06, 4, 2)
  for x in (-w - .05, w + .05): box('grafite', x - .2, x + .2, 0, 8.3, -.3, .1, .02, solid=True)
  box('grafite', -w, w, 3.1, 8.0, -.25, 0); box('preto', -w - .25, w + .25, 3.1, 3.32, -.1, .16, .02); box('preto', -w - .3, w + .3, 7.7, 7.95, -.1, .2, .03); box('luz', -w, w, 3.06, 3.09, .02, .05)
  bm = bmesh.new(); l = bm.loops.layers.uv.new('uv'); f = bm.faces.new([bm.verts.new(B(*p)) for p in ((-4.35, 3.45, .012), (4.35, 3.45, .012), (4.35, 7.25, .012), (-4.35, 7.25, .012))])
  for lp, uv in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): lp[l].uv = uv
  MATS.setdefault('onca', (None, 1, (.06, .05, .045), .5, 0, 0)); add(bm, 'onca', uv=False, g='arte'); texto('NH INK', 'letrao', 1.75, 3.85, .06, 1.25, depth=.12, lado='ouro'); luz('AREA', 0, 7.4, 1.8, 70, tam=4, para=(0, 5.2, 0))
  beiral((-w - .3, 8.05, .2), (w + .3, 8.05, .2))
  # estúdio de tatuagem
  prop('poltrona', .9, .03, -3.2, 215, 1.05); redondo(.9, -3.2, .6, 0, 1.2); box('preto', -1.9, -.1, .5, .62, -4.2, -3.5, .05, solid=True); box('preto', -2.6, -1.85, .55, .95, -4.15, -3.55, .05, Matrix.Rotation(rad(-35), 4, 'Y')); box('aco', -1.2, -.8, 0, .5, -4, -3.7)
  for i in range(5):
    for j in range(2): x = -3.7 + i * 1.15 + (j % 2) * .1; y = 1.25 + j * .95; box('preto', x, x + .62, y, y + .8, -d + .02, -d + .05); box('creme', x + .04, x + .58, y + .04, y + .76, -d + .05, -d + .06); torno('grafite', [(.16, 0), (.001, .004)], x + .31, y + .4, -d + .065, 7, False, Matrix.Rotation(rad(90), 4, 'X'))
  for i in range(4): box('preto', -w + .02, -w + .05, 1.2, 2.1, -6.8 + i * 1.1, -6.1 + i * 1.1); box('creme', -w + .05, -w + .06, 1.25, 2.05, -6.75 + i * 1.1, -6.15 + i * 1.1)
  box('preto', 2.9, 3.9, 0, .95, -6.2, -5.3, .03, solid=True); [box('aco', 2.88, 2.9, y, y + .02, -6.1, -5.4) for y in (.3, .55, .8)]; box('carvalho', -w + .1, -w + .6, 0, .9, -8.8, -7, .02, solid=True)
  for x, z in ((-1.2, -3.6), (1.2, -3.4), (3, -6)): pendente(x, 2.4, z, h)
  vaso(-3.8, -1, .27, .5, s=1.1, solid=False); luz('AREA', 0, h - .05, -6.5, 80, tam=1.8); luz('SPOT', -1, 3.3, -d + 2, 90, para=(-1.3, 1.8, -d), cone=90)
  # NH Dance: andar de cima, janelas em arco para a praça (lado +x local)
  y0 = 3.85; hh = 4.05; box('taco', -w, w, y0 - .15, y0, -d, -.25); chao(-w, w, -d, -.25, y0); box('preto', -w, w, y0 + hh, y0 + hh + .15, -d, 0); box('reboco', -w - .2, w, y0, y0 + hh + .5, -d - .2, -d, solid=True); box('reboco', -w - .2, -w, y0, y0 + hh + .5, -d, 0, solid=True); solido(-w, w, -.25, 0, y0, y0 + 4)
  A = [(-7.6, -4.6), (-4.1, -1.1)]; prisma('reboco', [(-d - .2, 0), (0, 0), (0, 8.35), (-d - .2, 8.35)], w, w + .22, 'x', [arco(a, b, y0 + .05, y0 + 3.5, 1.05, 14) for a, b in A] + [arco(-10.1, -8.9, y0, y0 + 2.5, .3, 8)]); solido(w, w + .2, -8.9, 0, y0, y0 + 4); solido(w, w + .2, -d, -10.1, y0, y0 + 4); solido(w, w + .2, -d, 0, 0, 3.5)
  for a, b in A: c = (a + b) / 2; barras('aco', [((w + .1, y0 + .05, z), (w + .1, y0 + 3.4, z)) for z in (a + .03, c, b - .03)] + [((w + .1, y0 + 2.45, a), (w + .1, y0 + 2.45, b))], .06); paneL((w + .1, a), (w + .1, b), y0 + .05, y0 + 3.3)
  box('preto', -w - .25, w + .3, 8.35, 8.5, -d - .25, .05, .02); beiral((w + .32, 8.5, 0), (w + .32, 8.5, -d))
  texto('NH DANCE', 'letrao', w + .28, 7.45, -4.4, .75, 'bc-700i', .08, 'ouro', 1.1, rot=Matrix.Rotation(rad(90), 4, 'Z')); emblema(w + .24, 7.75, -8.1, 1.15, .1, rot=Matrix.Rotation(rad(90), 4, 'Z')); texto('NH DANCE', 'letrao', w + .28, 2.55, -1.75, .42, 'bc-700i', .05, 'ouro', 1.1, rot=Matrix.Rotation(rad(90), 4, 'Z'))
  n = 22; L = 7.0; x0, x1 = w + .25, w + 1.75  # escada externa até a porta do estúdio
  for i in range(n): z = -.9 - i * L / n; box('pedra', x0, x1, y0 * i / n, y0 * (i + 1) / n, z - L / n, z); box('luz', x0 + .05, x1 - .05, y0 * (i + 1) / n - .035, y0 * (i + 1) / n - .02, z, z + .008)
  box('pedra', x0, x1, y0 - .2, y0, -10.3, -7.9); box('grafite', x0, x1, 0, y0 - .2, -10.3, -7.9, solid=True); chao(w, x1, -7.9, -.9, y0, 0); chao(w - .1, x1, -10.3, -7.9, y0); guarda([(x1, -7.9), (x1, -10.3), (x0, -10.3)], y0, 1.05, solid=True); barras('latao', [((x1, 1.0, -.9), (x1, y0 + 1, -7.9))] + [((x1, y0 * i / 7, -.9 - i), (x1, y0 * i / 7 + 1, -.9 - i)) for i in range(8)], .04); solido(x1 - .04, x1 + .08, -10.3, -1.1, 0, y0 + 1.1); solido(x0, x1, -10.45, -10.3, 0, y0 + 1.1)
  emblema(-1.6, y0 + 2.35, -d + .06, 1.9, .12); MATS.setdefault('mural', ('mural', 1, None, .7, 0, 0))
  quad(('mural'), (-.3, y0 + .9, -d + .03), (4.3, y0 + .9, -d + .03), 2.9)
  for z in (-3.2, -6.5): anel(0, y0 + 3.15, z, 1.25, .1, y0 + hh); luz('AREA', 0, y0 + 3.1, z, 130, tam=2)
  for i in range(7): box('ripa', -w + .02, -w + .5, y0, y0 + 1.25, -9.8 + i * .85, -9 + i * .85, .01); emblema_p(-w + .52, y0 + .85, -9.4 + i * .85)
  solido(-w, -w + .5, -9.8, -3.9, y0, y0 + 1.3); box('couro', -3.3, -2.7, y0 + .22, y0 + .45, -8.5, -6.7, .05, solid=True); box('preto', -3.25, -2.75, y0, y0 + .22, -8.4, -6.8)
  box('preto', 3.0, 3.75, y0, y0 + 1.5, -1.25, -.6, .03, solid=True); box('ciano', 3.1, 3.65, y0 + .75, y0 + 1.35, -1.262, -1.25); [box('preto', -4.2, -3.5, y0 + k_ * .62, y0 + .6 + k_ * .62, -1.3, -.7, .03) for k_ in range(3)]; solido(-4.2, -3.5, -1.3, -.7, y0, y0 + 2); vaso(3.7, -10.3, .3, .6, 'latao', y0, 1.2); verde('hera', (-w + .3, y0 + hh, -1), (-w + .3, y0 + hh, -9), cai=1.0, n=16); verde('hera', (w - .2, y0 + hh, -4.1), (w - .2, y0 + hh, -4.6), cai=1.2, n=5)
def emblema_p(x, y, z): box('ouro', x, x + .01, y - .07, y + .07, z - .05, z + .05)
def quad(m, a, b, h, g='arte'):  # imagem em pé entre dois pontos
  bm = bmesh.new(); l = bm.loops.layers.uv.new('uv'); f = bm.faces.new([bm.verts.new(B(*p)) for p in (a, b, (b[0], b[1] + h, b[2]), (a[0], a[1] + h, a[2]))])
  for lp, uv in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): lp[l].uv = uv
  add(bm, m, uv=False, g=g)
def loja_rasa(x0, x1, h, prof=3.2, n=3, tema='roupa'):  # vitrine fechada, com fundo mobiliado
  box('carvalho', x0, x1, -.05, .05, -prof, 0); box('ripa', x0, x1, 0, h, -prof - .1, -prof); box('preto', x0, x1, h, h + .1, -prof, 0); [box('ripa', x - .05, x + .05, 0, h, -prof, 0) for x in (x0, x1)]; vitrine(x0, x1, .02, h, -.06, n); c = (x0 + x1) / 2; L = x1 - x0
  if tema == 'roupa': arara(x0 + .3, x1 - .3, 1.95, -prof + .4, ('creme', 'branco', 'preto', 'vinho', 'cinza')); prateleiras(x0 + .2, x1 - .2, -prof + .02, (2.3,)); prop('manequim_b', x0 + L * .3, .05, -1, 15); prop('manequim_a', x0 + L * .72, .05, -1.1, -15)
  else:
    prateleiras(x0 + .2, x1 - .2, -prof + .02, (1.2, 1.65, 2.1)); box('pedra', x0 + .4, x1 - .4, 0, 1.05, -2.1, -1.5, .02)
    for i in range(int(L / .22)): torno(random.choice(('barro', 'latao', 'branco', 'azul')) if 0 else random.choice(('latao', 'branco', 'azul', 'vinho')), [(.04, 0), (.05, .1), (.03, .2), (.001, .21)], x0 + .35 + i * .21, random.choice((1.2, 1.65, 2.1)), -prof + .18, 8)
  luz('AREA', c, h - .1, -1.4, 26 * L, tam=min(2, L * .6)); box('luz', x0 + .1, x1 - .1, h - .04, h - .01, -prof + .1, -prof + .14)
def casarao():
  w, d, h = 6, 10.5, 7.6; prisma('reboco', [(-w, 0), (w, 0), (w, h), (-w, h)], -.3, 0, 'z', [[(-5.4, -.01), (-.5, -.01), (-.5, 2.95), (-5.4, 2.95)], [(.5, -.01), (5.4, -.01), (5.4, 2.95), (.5, 2.95)]] + [arco(x - .58, x + .58, 4.3, 6.5, .36) for x in (-3.7, 0, 3.7)]); box('reboco', -w, w, 3.1, h, -d, -.35); box('reboco', -w, w, 0, h, -d, -3.4); [box('reboco', s * w - (.3 if s > 0 else 0), s * w + (.3 if s < 0 else 0), 0, h, -d, -.3) for s in (-1, 1)]; solido(-w, w, -d, 0, 0, h)
  loja_rasa(-5.35, -.55, 2.9); loja_rasa(.55, 5.35, 2.9, tema='cafe'); [toldo(a, b, 2.75, .95, 1.5) for a, b in ((-5.6, -.35), (.35, 5.6))]
  for x in (-3.7, 0, 3.7): janela_casarao(x, 4.3); sacada(x - .95, x + .95, 4.24, 0, .6)
  box('reboco', -w - .1, w + .1, 3.95, 4.12, 0, .12, .03); box('reboco', -w - .12, w + .12, h - .28, h, -.05, .26, .05); box('azul', -w - .01, -w + .35, 0, h - .3, .0, .05); box('azul', w - .35, w + .01, 0, h - .3, 0, .05); telhado(-w, w, -d, 0, h, 1.9)
  for x in (-5.75, 0, 5.75): lanterna(x, 2.95, .05)
  for s in (-1, 1): janela_lado(s * w, 4.3, -3, s); janela_lado(s * w, 4.3, -6.5, s)
  luz('AREA', 0, 7.2, 1.6, 60, tam=4, para=(0, 5.2, 0)); verde('hera', (-w + .1, h - .1, .15), (-w - .1, h - .1, .1), cai=5, n=9); [vaso(x, .6, .32, .7, 'concreto', s=1.3) for x in (-5.9, 5.9)]
def janela_lado(x, y, z, s): box('azul', min(x, x + s * .08), max(x, x + s * .08), y - .12, y + 2.1, z - .7, z + .7, .02); box('quarto', min(x, x + s * .1), max(x, x + s * .1), y, y + 1.98, z - .56, z + .56); barras('branco', [((x + s * .11, y, z), (x + s * .11, y + 1.98, z)), ((x + s * .11, y + 1, z - .56), (x + s * .11, y + 1, z + .56))], .05)
def mural():
  w, d, h = 6, 10.5, 6.4; prisma('travertino', [(-w, 0), (w, 0), (w, h), (-w, h)], -.3, 0, 'z', [[(-5.4, -.01), (5.4, -.01), (5.4, 2.75), (-5.4, 2.75)]]); box('travertino', -w, w, 2.9, h - .15, -d, -.3); box('travertino', -w, w, 0, 3, -d, -3.4); [box('travertino', a, a + .3, 0, h, -d, -.3) for a in (-w, w - .3)]; solido(-w, w, -d, 0, 0, h); loja_rasa(-5.35, 5.35, 2.7, n=5); [toldo(a, b, 2.55, .85, 1.4) for a, b in ((-5.6, -.2), (.2, 5.6))]
  box('travertino', -4.9, 4.9, 3.5, 6.0, 0, .1, .02); quad('azulejo', (-4.7, 3.62, .115), (4.7, 3.62, .115), 2.26); luz('AREA', 0, 6.1, 1.7, 80, tam=5, para=(0, 4.6, 0)); box('luz', -4.8, 4.8, 6.02, 6.04, .1, .13)
  box('deck', -w + .3, w - .3, h - .15, h - .05, -d + .3, -.3); box('travertino', -w, w, h - .1, h + .55, -.3, 0); [box('travertino', a, a + .3, h - .1, h + .55, -d, -.3) for a in (-w, w - .3)]; verde('hera', (-w, h + .5, .1), (w, h + .5, .1), cai=1.5, n=24); verde('hera', (-w + .1, h + .5, .1), (-w + .9, h + .5, .12), cai=5, n=12); verde('hera', (w - .1, h + .5, .1), (w - .9, h + .5, .12), cai=4.4, n=9)
  pergola(-w + .8, -.4, h - .05, -6.5, -1.2); box('creme', -4.6, -2, h, h + .42, -5.8, -5.1, .08); box('creme', -4.6, -2, h, h + .85, -6.1, -5.75, .08); [vaso(x, z, .3, .5, 'concreto', h - .05, 1.3, solid=False) for x, z in ((1.4, -1), (3, -1), (5, -1), (5, -4), (5, -7))]; mesa(3.2, -4, 'claro', y=h - .05)
def pergola(x0, x1, y, z0, z1, h=2.5): [box('carvalho', x - .07, x + .07, y, y + h, z - .07, z + .07) for x in (x0, x1) for z in (z0, z1)]; [box('carvalho', x0 - .3, x1 + .3, y + h, y + h + .16, z - .06, z + .06) for z in (z0, z1)]; n = int((x1 - x0) / .45); [box('carvalho', x0 + (x1 - x0) * i / n - .035, x0 + (x1 - x0) * i / n + .035, y + h + .16, y + h + .28, z0 - .3, z1 + .3) for i in range(n + 1)]; box('luz', x0, x1, y + h - .03, y + h, z1 - .05, z1 - .02); luz('AREA', (x0 + x1) / 2, y + h - .1, (z0 + z1) / 2, 60, tam=2)
def avatar_studio():
  # pavilhão redondo: vidro em dois andares, anel claro com faixa turquesa e cobertura em disco
  r = 7.6; disco('laje', r, 0, .03, 0, 72); volta('pedra', [(0, 0), (.25, 0), (.25, .05), (0, .05)], 0, 0, 0, 0, 360, r, passo=5, fecha=True); disco('travertino', r - .1, 0, 3.55, 0, 72, baixo=True)
  ent = (72, 108); n = 40
  for i in range(n):
    a0, a1 = 360 / n * i, 360 / n * (i + 1); p, q = [(r * math.cos(rad(a)), r * math.sin(rad(a))) for a in (a0, a1)]; barras('aco', [((p[0], 0, p[1]), (p[0], 3.55, p[1]))], .07); fundo = 200 <= (a0 + a1) / 2 <= 300
    if ent[0] <= (a0 + a1) / 2 <= ent[1]: paneL(p, q, 2.5, 3.55); barras('aco', [((p[0], 2.5, p[1]), (q[0], 2.5, q[1]))], .07); continue
    if fundo: bm = bmesh.new(); bm.faces.new([bm.verts.new(B(*v)) for v in ((p[0], 0, p[1]), (q[0], 0, q[1]), (q[0], 3.55, q[1]), (p[0], 3.55, p[1]))]); add(bm, 'ripa')
    else: paneL(p, q, .05, 3.55)
    c = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); redondo(c[0], c[1], .42, 0, 3.5)
  volta('branco', [(-.3, 3.55), (.75, 3.55), (.9, 3.7), (.9, 5.0), (.75, 5.15), (-.3, 5.15)], 0, 0, 0, 0, 360, r, passo=5, fecha=True); volta('luz', [(.55, 3.545), (.66, 3.545)], 0, 0, 0, 0, 360, r, passo=5); volta('luz', [(.7, 5.16), (.78, 5.16)][::-1], 0, 0, 0, 0, 360, r, passo=5)
  volta('turquesa', [(.91, 3.85), (.97, 3.85), (.97, 4.9), (.91, 4.9)], 0, 0, 0, 20, 158, r, passo=4, fecha=True)  # faixa onde fica o nome
  fita_queda(r + .97, 158, 205, 4.9, 3.85); texto_arco('AVATAR STUDIO', 'letra', 0, 4.02, 0, r + 1.02, 100, 1.0, 'dm-700', .09, 'inox', 1.0, .07); luz('AREA', 1, 5.6, r + 3.2, 110, tam=4, para=(0, 4.4, r))
  rr = 6.2; m = 32; volta('branco', [(-.15, 7.6), (1.7, 7.6), (1.85, 7.75), (1.85, 8.1), (1.7, 8.25), (-.15, 8.25)], 0, 0, 0, 0, 360, rr, passo=5, fecha=True); disco('branco', rr, 0, 8.2, 0, 64); disco('branco', rr, 0, 7.62, 0, 64, baixo=True); disco('carvalho', r + .1, 0, 5.16, 0, 64); volta('luz', [(1.4, 7.595), (1.5, 7.595)], 0, 0, 0, 0, 360, rr, passo=5)
  for i in range(m): a0, a1 = 360 / m * i, 360 / m * (i + 1); p, q = [(rr * math.cos(rad(a)), rr * math.sin(rad(a))) for a in (a0, a1)]; paneL(p, q, 5.2, 7.6); barras('aco', [((p[0], 5.15, p[1]), (p[0], 7.6, p[1]))], .06)
  volta('quarto', [(0, 5.2), (0, 7.5)], 0, 0, 0, 0, 360, 4.2, passo=10, uvn=None); guarda([((r + .7) * math.cos(rad(a)) * 1.0, (r + .7) * math.sin(rad(a))) and ((r + .6) * math.cos(rad(a)), (r + .6) * math.sin(rad(a))) for a in range(0, 361, 10)], 5.15, .9, vidro=True)
  for a in range(8, 360, 13): verde('folhas' if a % 3 else 'capim', ((rr + .9) * math.cos(rad(a)), 5.16, (rr + .9) * math.sin(rad(a))), s=R(.8, 1.2)); a % 2 and verde('folhas', ((rr + .2) * math.cos(rad(a)), 8.25, (rr + .2) * math.sin(rad(a))), s=R(.8, 1.3))
  verde('hera', *[((r + .9) * math.cos(rad(a)), 5.1, (r + .9) * math.sin(rad(a))) for a in (215, 300)], cai=1.6, n=14)
  # interior: pedestal de prévia, console, espelho e parede de madeira com o emblema
  torno('pedra', [(2.0, 0), (2.0, .28), (1.9, .34), (.001, .345)], 0, .03, -.8, 56); volta('luz', [(.01, .03), (.01, .06)], 0, .03, -.8, 0, 360, 2.0, passo=6); redondo(0, -.8, 2.0, 0, .5); [volta('ciano', [(0, 0), (.03, 0)][::-1], 0, .385, -.8, 0, 360, q, passo=6) for q in (1.0, 1.35, 1.65)]; anel(0, 2.95, -.8, 1.5, .05, 3.55, m='ciano'); anel(0, 3.3, -.8, 3.4, .1, 3.55); luz('SPOT', 0, 3.4, -.8, 160, (.5, .9, 1), .3, (0, 0, -.8), 60); prop('manequim_a', 0, .375, -.8, 0, 1)
  emblema(-2.2, 2.35, -6.75, 1.5, .1, rot=Matrix.Rotation(rad(18), 4, 'Z')); [luz('AREA', x, 3.4, z, 110, tam=1.5) for x, z in ((-3.5, 1), (3.5, 1), (0, -4.5), (0, 4))]
  M = Matrix.Rotation(rad(-28), 4, 'X'); box('preto', -3.9, -2.3, 0, .95, 1.6, 2.1, .06, solid=True); box('ciano', -3.75, -2.45, 1.03, 1.06, 1.55, 2.15, 0, M); box('preto', -3.9, -2.3, .98, 1.03, 1.5, 2.2, .02, M)
  prisma('preto', arredonda(3.6, 4.7, .05, 2.3, .5), -3.6, -3.5, 'z'); prisma('inox', arredonda(3.68, 4.62, .13, 2.22, .43), -3.5, -3.49, 'z'); solido(3.6, 4.7, -3.65, -3.4, 0, 2.3); box('couro', 3.4, 5.4, .18, .46, .6, 1.3, .08, solid=True); box('preto', 3.5, 5.3, 0, .18, .7, 1.2); box('carvalho', .6, 3.2, 0, 2.3, -7.1, -6.5, solid=True); arara(.8, 3.0, 1.9, -6.35, ('preto', 'vinho', 'creme', 'preto')); box('luz', .7, 3.1, 2.24, 2.27, -6.5, -6.3); [vaso(x, z, .32, .6, s=1.5) for x, z in ((-5.4, 3.4), (5.6, 3), (-5.5, -3))]
def fita_queda(r, a0, a1, ya, yb):  # curva turquesa que desce do anel até o chão
  n = 18; bm = bmesh.new(); rows = []
  for i in range(n + 1): t = i / n; a = rad(a0 + (a1 - a0) * t); s = t * t * (3 - 2 * t); hi = ya * (1 - s) + .05 * s + .55 * math.sin(math.pi * t) * 0; lo = yb * (1 - s) + 0; lo = max(0, lo - .9 * math.sin(math.pi * t)); rows.append([bm.verts.new(B((r + q) * math.cos(a), y, (r + q) * math.sin(a))) for q, y in ((0, hi), (0, lo), (-.1, lo), (-.1, hi))])
  for p, q in zip(rows, rows[1:]):
    for j in range(4): bm.faces.new((p[j], p[(j + 1) % 4], q[(j + 1) % 4], q[j]))
  bmesh.ops.recalc_face_normals(bm, faces=bm.faces); add(bm, 'turquesa', None, True)
def arena():
  # bacia elíptica que abre para cima, anel de luz no topo, telão, aletas douradas e pódio com escada e rampa. Frente em 90 graus.
  rx, rz, y = 12.6, 9.6, 1.05; volta('concreto', [(0, 0), (0, y)], 0, 0, 0, 0, 360, rx + 2.2, rz + 2.2, 6, g='arena'); disco('laje', rx + 2.2, 0, y, 0, 80, rz + 2.2)
  for i in range(7): t = i * .36; volta('pedra', [(t, 0), (t, y - i * .15), (t - .4, y - i * .15)], 0, 0, 0, 62, 118, rx + 2.2, rz + 2.2, 4) if i else None; i and volta('luz', [(t + .005, y - i * .15 - .035), (t + .005, y - i * .15 - .02)], 0, 0, 0, 62.5, 117.5, rx + 2.2, rz + 2.2, 4)
  k.info['elipses'] = k.info.get('elipses', []) + [{'c': [k.o[0], k.o[2], k.o[3]], 'rx': rx + 2.2, 'rz': rz + 2.2, 'y': y, 'escada': [62, 118, 2.3]}]
  N = 48
  for i in range(N):
    a0, a1 = 360 / N * i, 360 / N * (i + 1); c = (a0 + a1) / 2; p, q = [(rx * math.cos(rad(a)), rz * math.sin(rad(a))) for a in (a0, a1)]; barras('aco', [((p[0], y, p[1]), (p[0], 4.5, p[1]))], .09); vidro = 20 < c < 160
    if 83 < c < 97: paneL(p, q, y + 2.5, 4.5); barras('aco', [((p[0], y + 2.5, p[1]), (q[0], y + 2.5, q[1]))], .09); continue
    if vidro: paneL(p, q, y, 4.5); barras('aco', [((p[0], y + 2.5, p[1]), (q[0], y + 2.5, q[1]))], .05)
    m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); solido_seg(p, q, 0, 5)
  volta('painel', [(0, 0), (0, 4.5)], 0, 0, 0, 160, 380, rx, rz, 5)
  volta('painel', [(0, 4.45), (2.5, 4.55), (2.7, 4.75), (2.7, 5.95), (2.45, 6.1), (0, 6.1)], 0, 0, 0, 28, 152, rx, rz, 4, True); volta('luz', [(2.3, 4.535), (2.45, 4.542)], 0, 0, 0, 30, 150, rx, rz, 4); volta('luz', [(2.72, 4.78), (2.72, 4.83)], 0, 0, 0, 30, 150, rx, rz, 4)
  texto_arco('NH ARENA', 'letrao', 0, 4.95, 0, rx + 2.78, 90, 1.3, 'bc-700i', .12, 'ouro', 1.5, .1, rz=rz + 2.78); luz('AREA', 0, 7, rz + 5, 120, tam=5, para=(0, 5.2, rz + 2.6))
  W = lambda yy: .25 + 2.3 * ((yy - 6) / 5.2) ** .9 if yy > 6 else .25; H = [6, 7, 8, 9, 10, 11.2]
  for s in range(24):  # painéis metálicos com junta entre eles
    a = s * 15; volta('painel', [(W(h_), h_) for h_ in H], 0, 0, 0, a + .18, a + 14.82, rx, rz, 5)
  volta('preto', [(.1, 5.9), (2.2, 11.1)], 0, 0, 0, 0, 360, rx, rz, 6); volta('painel', [(2.55, 11.2), (2.95, 11.35), (2.95, 12.0), (2.5, 12.45), (.4, 13.0), (-3, 13.3)], 0, 0, 0, 0, 360, rx, rz, 5); volta('anel', [(2.97, 11.55), (2.97, 11.68)], 0, 0, 0, 0, 360, rx, rz, 5); disco('painel', rx - 3, 0, 13.3, 0, 64, rz - 3)
  Y = (6.45, 10.75); f = lambda d, n_=6: [(W(Y[0] + (Y[1] - Y[0]) * i / n_) + d, Y[0] + (Y[1] - Y[0]) * i / n_) for i in range(n_ + 1)]
  volta('telao', f(.16), 0, 0, 0, 60, 112, rx, rz, 2, uvn=True, g='arte'); [volta('ouro', [(W(y_) + .02, y_), (W(y_) + .24, y_), (W(y_ + .14) + .24, y_ + .14), (W(y_ + .14) + .02, y_ + .14)], 0, 0, 0, 59.5, 112.5, rx, rz, 3, True) for y_ in (6.3, 10.75)]
  for a in (59.3, 112.6): volta('ouro', [(d, y_) for d, y_ in f(.24)] + [(d, y_) for d, y_ in f(.02)][::-1], 0, 0, 0, a - 1, a + 1, rx, rz, 1, True)
  for s0, s1 in ((34, 57.5), (114.5, 130)):  # aletas douradas dos dois lados do telão
    for i in range(9): y_ = 6.5 + i * .47; volta('ouro', [(W(y_) + .03, y_), (W(y_) + .32, y_ + .05), (W(y_) + .32, y_ + .16), (W(y_ + .2) + .03, y_ + .2)], 0, 0, 0, s0, s1, rx, rz, 4, True); volta('luz', [(W(y_) + .06, y_ - .03), (W(y_) + .15, y_ - .03)][::-1], 0, 0, 0, s0, s1, rx, rz, 4)
  a = rad(143); d = W(8.6) + .2; px, pz = (rx + d) * math.cos(a), (rz + d) * math.sin(a); yaw = math.atan2(math.cos(a) / rx, math.sin(a) / rz); emblema(px, 8.6, pz, 3.6, .25, rot=Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(rad(22), 4, 'X')); luz('AREA', px * 1.3, 7.5, pz * 1.35, 90, tam=2, para=(px, 8.6, pz)); luz('AREA', 0, 8.5, rz + 7, 200, (.9, .5, .7), 6, (0, 8, rz + 1))
  # saguão visível pelo vidro: anéis, palco, troféu e bancadas
  box('preto', -9, 9, y + 3.35, y + 3.45, -6, 5); anel(0, 3.9, 1, 3.2, .1, 4.4, 2.2); anel(0, 3.5, 1, 2.2, .1, 4.4, 1.5); torno('preto', [(.7, 0), (.7, .9), (.62, 1)], 0, y, 1, 32); volta('luz', [(.01, .9), (.01, .94)], 0, y, 1, 0, 360, .7, passo=10); redondo(0, 1, .75, y, y + 2); trofeu(0, y + 1, 1, 2.9); luz('SPOT', 0, 4.3, 3, 160, para=(0, 2.4, 1), cone=50)
  box('ripa', -9.5, 9.5, y, 4.4, -4.3, -4.1, solid=True); emblema(0, 3.05, -4.04, 1.9, .12)
  for s in (-1, 1):
    box('preto', s * 6.3 - 2, s * 6.3 + 2, y + .7, y + .78, -1.2, -.4, .01, solid=True); [box('preto', s * 6.3 + q - .28, s * 6.3 + q + .28, y + .95, y + 1.35, -.85, -.8, .01) for q in (-1.4, -.47, .47, 1.4)]; [box('ciano' if s < 0 else 'dourada', s * 6.3 + q - .25, s * 6.3 + q + .25, y + .98, y + 1.32, -.795, -.79) for q in (-1.4, -.47, .47, 1.4)]; box('luz', s * 6.3 - 2, s * 6.3 + 2, y + .66, y + .69, -.42, -.4); luz('SPOT', s * 5, 4.3, -2, 200, (.35, .5, 1) if s < 0 else (1, .5, .25), .2, (s * 4, y, 2), 60)
    for q in range(3): box('dourada', s * (3.6 + q * .9) - .03, s * (3.6 + q * .9) + .03, y + .6, 4.1, -4.08, -4.05, 0, Matrix.Rotation(rad(s * 24), 4, 'Y'))
  [luz('AREA', x, 4.3, 2, 110, tam=2) for x in (-7, 0, 7)]; [vaso(s * 6.1, rz + .9, .5, 1, 'concreto', y, 1.9) for s in (-1, 1)]
  for s in (-1, 1): barras('inox', [((s * 1.6, y + 1, rz + 2.15), (s * 1.6, 1.0, rz + 4.5)), ((s * 1.6, y, rz + 2.15), (s * 1.6, y + 1, rz + 2.15)), ((s * 1.6, 0, rz + 4.5), (s * 1.6, 1, rz + 4.5)), ((s * 1.6, .55, rz + 3.3), (s * 1.6, 1.5, rz + 3.3))], .05)
def solido_seg(p, q, y0, y1):  # parede fina entre dois pontos locais
  c = mundo((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2); a = math.degrees(math.atan2(-(q[1] - p[1]), q[0] - p[0])); k.info['solidos'].append({'b': [c[0], c[2], round(math.dist(p, q) / 2, 3), .1, round((a + k.o[3]) % 360, 2)], 'y': [y0, y1]})
def trofeu(x, y, z, s):
  P = [(.001, 0), (.075, 0), (.08, .01), (.075, .035), (.04, .045), (.03, .06), (.018, .085), (.016, .11), (.026, .125), (.02, .14), (.05, .17), (.078, .21), (.092, .26), (.1, .32), (.102, .335), (.095, .335), (.085, .27), (.06, .2), (.001, .175)]; torno('ouro', [(r * s, h * s) for r, h in P], x, y, z, 24, False)
  for d in (-1, 1): cano('ouro', [(x + d * a * s, y + b * s, z) for a, b in ((.098, .315), (.14, .31), (.155, .27), (.135, .22), (.085, .19), (.062, .195))], .007 * s, 6)
def arsenal():
  w, d, h = 4.6, 7.6, 3.3; P = arredonda(-w, w, -d, 0, (.01, .01, 1.6, 1.6)); box('laje', -w + .1, w - .1, -.05, .03, -d + .1, -.1); prisma('painel', arredonda(-w - .35, w + .35, -d - .1, .45, (.01, .01, 1.9, 1.9)), h, h + 1.55, 'y', bev=0, smooth=True); pts = P[2:]  # vidro em volta da frente
  F = [(w, -d), *[p for p in P if p[1] > -d + .5], (-w, -d)]; S = []
  def reta(p, q, n):
    for i in range(n): a, b = [(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) for t in (i / n, (i + 1) / n)]; yield a, b
  for p, q in zip(F, F[1:]):
    L = math.dist(p, q)
    for a, b in reta(p, q, max(1, round(L / 1.7))):
      S.append(((a[0], 0, a[1]), (a[0], h, a[1]))); porta = abs(a[1]) < .01 and abs(b[1]) < .01 and abs((a[0] + b[0]) / 2) < .9
      if porta: paneL(a, b, 2.45, h); S.append(((a[0], 2.45, a[1]), (b[0], 2.45, b[1])))
      else: paneL(a, b, .04, h); S.append(((a[0], .04, a[1]), (b[0], .04, b[1]))); solido_seg(a, b, 0, 4)
  barras('aco', S, .07); box('ripa', -w, w, 0, h, -d - .1, -d, solid=True)
  Q = arredonda(-w - .37, w + .37, -d - .1, .47, (.01, .01, 1.9, 1.9)); fr = [p for p in Q if p[1] > -3.4] ; fr = [(w + .37, -3.4)] + fr + [(-w - .37, -3.4)]; cano('ciano', [(x, h + .22 + (.9 if z < -3 else 0), z) for x, z in fr], .035, 5); cano('luz', [(x * .97, h - .02, z * .97 - .05) for x, z in [(w, -d)] + [q for q in Q if q[1] > -3.4] + [(-w, -d)]], .025, 5)
  texto('ARSENAL', 'letrao', 0, h + .55, .5, .95, 'bc-700', .1, 'ouro', 1.15, sp=1.1); luz('AREA', 0, h + 1.8, 2, 60, tam=3, para=(0, h + .8, .4))
  for y_ in (.5, 1.1, 1.7, 2.3): box('preto', -w + .3, w - .3, y_ - .04, y_, -d + .02, -d + .5); box('ciano' if y_ in (1.1, 2.3) else 'luz', -w + .3, w - .3, y_ - .06, y_ - .042, -d + .46, -d + .48)
  for i in range(6): prop('capacete', -3.6 + i * 1.45, 2.3, -d + .27, 0, .3); box('preto', -3.9 + i * 1.45, -3.3 + i * 1.45, 1.1, 1.42, -d + .1, -d + .42, .05); box('ouro', -3.63 + i * 1.45, -3.57 + i * 1.45, 1.2, 1.32, -d + .42, -d + .43); box('preto', -3.95 + i * 1.45, -3.2 + i * 1.45, .5, .86, -d + .1, -d + .45, .04)
  arara(-3.9, 3.9, 2.0, -d + .75, ('preto', 'ouro', 'grafite', 'preto', 'azul')); prop('manequim_b', 3.3, .05, -1.5, -15); prop('manequim_a', -3.2, .05, -1.6, 20); box('pedra', -1.3, 1.3, 0, .95, -4.2, -3.2, .03, solid=True); box('ciano', -1.28, 1.28, .05, .08, -3.21, -3.19); [prop('capacete', x, .95, -3.7, 30 * x, .3) for x in (-.8, 0, .8)]; [luz('AREA', x, h - .1, -3.5, 90, tam=1.5) for x in (-2.5, 2.5)]; luz('AREA', 0, 2, -d + 1, 30, CIANO, 3, (0, 1.5, 0))
def motors():
  w, d, h = 7, 10.5, 6.6; sala(-w, w, -d, 0, 5.2, 'pedra', 'travertino', 'preto'); box('grafite', -w - .25, w + .25, 5.3, h, -d - .2, 0, solid=True); box('preto', -w - .3, w + .3, h, h + .15, -d - .25, .3, .02); box('preto', -w - .25, -w + .15, 0, h, -.2, .25, .02, solid=True); box('preto', w - .15, w + .25, 0, h, -.2, .25, .02, solid=True); box('grafite', -w, w, 3.95, h, -.1, .2); vitrine(-w + .1, w - .1, .02, 3.95, -.05, 6, 5, e=.09); box('luz', -w, w, h - .1, h - .06, .2, .24)
  box('luz', -w + .1, w - .1, .0, .03, .02, .06); emblema(-5.1, 5.2, .22, 1.9, .14, False); texto('NH MOTORS', 'letrao', .6, 4.75, .24, 1.35, 'bc-700', .12, 'ouro', 1.1, sp=1.08); luz('AREA', 0, 6.4, 2.6, 110, tam=5, para=(0, 5.2, 0))
  prop('carro', -2.4, .05, -3.2, 62); k.info['carro'] = mundo(-2.4, .05, -3.2); solido(-4.4, -.4, -4.6, -1.8, 0, 1.4); torno('pedra', [(1.5, 0), (1.5, .2), (1.45, .24), (.001, .245)], 3.2, .03, -5.4, 48); volta('luz', [(.01, .03), (.01, .07)], 3.2, .03, -5.4, 0, 360, 1.5, passo=8); prop('moto', 3.2, .28, -5.4, -35); redondo(3.2, -5.4, 1.5, 0, 1.3); k.info['moto'] = mundo(3.2, .28, -5.4)
  for i, (r, dx) in enumerate(((2.9, 0), (2.5, .35), (2.1, .1))): anel(-2.3 + dx, 4.35 - i * .38, -3.6, r, .09, 5.2, r * .62)
  for i in range(18): box('carvalho', -w + .02, -w + .12, .0, 4.6, -d + .3 + i * .28, -d + .42 + i * .28)
  prateleiras(.5, 6, -d + .02, (1.4, 2.1, 2.8)); [prop('capacete', .9 + i * .95, y_, -d + .2, 0, .3) for i in range(6) for y_ in (1.4, 2.1)]; box('preto', -5.8, -3.6, 0, 1.05, -9.3, -8.5, .03, solid=True); box('luz', -5.8, -3.6, .1, .13, -8.49, -8.47); emblema(-3.2, 3.1, -d + .05, 1.5, .1)
  [luz('AREA', x, 5.1, z, 150, tam=1.6) for x, z in ((-4, -3), (0, -3), (4, -4), (-2, -8), (4, -8))]; verde('flor', (-w, h + .1, .3), (-w + 4.5, h + .1, .3), cai=1.4, n=24); verde('hera', (-w + 3, h + .1, .3), (w, h + .1, .3), cai=1.5, n=24); [verde('palma', (x, h + .1, -2 - abs(x) * .3), s=.42) for x in (-4, -.5, 3.5)]; [verde('folhas', (R(-w, w), h + .1, R(-1, .1)), s=R(.9, 1.5)) for _ in range(16)]
def residencia(hotel=False):
  w, d, n, a = 7.2, 11, 5, 3.15; y0 = 4.2; box('travertino', -w, w, 0, y0 + n * a, -d, -3.4); solido(-w, w, -d, -3.4, 0, 20); box('travertino', -w - .2, -w + 2.6, 0, y0 + n * a + .8, -d, .3, .04, solid=True); box('grafite', -w + .35, -w + 2.25, y0 - .2, y0 + n * a - .3, .3, .42, .02)
  emblema(-w + 1.3, y0 + n * a - 3.4, .44, 2.1, .16, False); luz('AREA', -w + 1.3, y0 + n * a - 5.5, 2.5, 70, tam=1.5, para=(-w + 1.3, y0 + n * a - 3.2, .4)); xs, xe = -w + 2.6, w + .9
  for i in range(n + 1):  # lajes de borda curva com guarda-corpo de vidro
    y = y0 + i * a; z1 = 1.9 - .22 * i; P = arredonda(xs, xe, -7, z1, (.01, 1.2, 2.4, .01), 7); prisma('travertino', P, y - .42, y, 'y', smooth=True); prisma('carvalho', arredonda(xs, xe - .3, -7, z1 - .3, (.01, 1, 2.2, .01), 7), y - .44, y - .425, 'y')
    if i == n: break
    G = [p for p in arredonda(xs, xe - .12, -7, z1 - .12, (.01, 1.2, 2.3, .01), 7) if p[1] > -5.5 or p[0] > xs + 2]; G = [(xe - .12, -5.6)] + [p for p in G if p[1] > -1.5] ; guarda(G, y, 1.0, 'inox', True); box('preto', xs, xe - 1.9, y, y + a - .42, -2.1, -2.0); q = 5
    for j in range(q): u = (xe - 2 - xs) / q; quad2('quarto', xs + u * j + .06, xs + u * (j + 1) - .06, y + .06, y + 2.45, -1.99, j % 2, (i + j) % 2); barras('aco', [((xs + u * j, y, -1.95), (xs + u * j, y + 2.5, -1.95))], .06)
    bm = bmesh.new(); bm.faces.new([bm.verts.new(B(xe - 1.9, *p)) for p in ((y, -2), (y, -6.8), (y + 2.5, -6.8), (y + 2.5, -2))]); add(bm, 'quarto'); box('luz', xs + .2, xe - 2.2, y + a - .47, y + a - .44, -1.2, -1.14); luz('AREA', (xs + xe) / 2, y + a - .6, -.6, 55, tam=2.4, para=((xs + xe) / 2, y, -.4))
    for _ in range(4): verde('folhas', (R(xs + .5, xe - 2.5), y + .02, z1 - .6), s=R(.9, 1.5))
    if i % 2: box('creme', xs + 2, xs + 4, y, y + .4, -.9, -.2, .08); box('creme', xs + 2, xs + 4, y, y + .75, -1.15, -.88, .08)
    verde('hera', (xs + .2, y, z1), (xs + 1.6 + (i % 3), y, z1), cai=1.9, n=10); i % 2 and verde('hera', (xe - 2.4, y, z1 - .05), (xe - 3.6, y, z1), cai=1.3, n=6)
  T = y0 + n * a; pergola(xs + .6, xe - 2, T, -5, -.4, 2.6); guarda([(xe - .2, -5.6), (xe - .2, -1), (xe - 1.4, .5), (xs, .7)], T, 1, 'inox', True); verde('hera', (-w - .1, T + .8, .35), (-w + 2.6, T + .8, .35), cai=3.6, n=20); [verde('palma', (x, T, z), s=.4) for x, z in ((xs + 1, .1), (xe - 1, -2.5), (0, -6))]; [verde('folhas', (R(xs, xe - 1.5), T, R(-.1, .5)), s=R(.9, 1.5)) for _ in range(14)]
  if hotel: box('travertino', -w, w, 0, y0 - .4, -3.5, .6); solido(-w, w + .9, -3.5, .9, 0, 20); box('luz', -w + 2.8, w, .05, .09, .61, .63); [quad2('quarto', -w + 3 + i * 2.6, -w + 5.2 + i * 2.6, .3, 3, .62, i % 2, 0) for i in range(4)]; return
  # térreo recuado, marquise curva com o nome e pilares iluminados
  C = arredonda(-3.9, w + 2.2, -3.4, 5.4, (.01, 2, 3, 3), 8); prisma('travertino', C, 3.3, 4.35, 'y', smooth=True); prisma('carvalho', arredonda(-3.7, w + 2, -3.4, 5.2, (.01, 2, 2.9, 2.9), 8), 3.27, 3.295); texto('NH RESIDENCE', 'letrao', 1.6, 3.58, 5.46, .62, 'dm-700', .05, 'latao', 1, sp=1.12); luz('AREA', 1.5, 4.9, 7.4, 60, tam=3, para=(1.5, 3.8, 5.4)); box('luz', -1, 5.4, 3.255, 3.27, 4.9, 4.96)
  for x in (-3.1, 5.9): box('travertino', x - .55, x + .55, 0, 3.3, 3.5, 4.6, .03, solid=True); box('luz', x + (.56 if x < 0 else -.58), x + (.58 if x < 0 else -.56), .1, 3.2, 4.02, 4.08); luz('SPOT', x, 3.1, 5.2, 40, para=(x, 0, 5), cone=90)
  box('pedra', -3.9, w + .6, -.05, .03, -6, 3); vitrine(-3.3, w, .02, 3.3, -2.0, 6, None); box('ripa', -3.9, w, 0, 3.3, -3.4, -3.3); [box('carvalho', -3.2 + i * .5, -3.0 + i * .5, 0, 3.2, -3.3, -3.24) for i in range(20)]; box('pedra', -.2, 2.8, 0, 1.05, -2.9, -2.5, .02); anel(1.5, 2.7, -2.7, .5, .06, 3.3); [luz('AREA', x, 3.2, z, 80, tam=1.4) for x, z in ((-1, 1.5), (3.5, 1.5), (1.5, -2.6))]
  vaso(-1.7, .8, .55, 1.0, 'concreto', s=2.1); vaso(4.6, .8, .55, 1.0, 'concreto', s=2.1)
def quad2(m, x0, x1, y0, y1, z, i, j):  # um dos quatro desenhos do atlas de cômodos
  bm = bmesh.new(); l = bm.loops.layers.uv.new('uv'); f = bm.faces.new([bm.verts.new(B(*p)) for p in ((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z))])
  for lp, (u, v) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): lp[l].uv = ((u + i) / 2, (v + j) / 2)
  add(bm, m, uv=False)
def club():
  w, d, e, t, y = 7.5, 24, 5.6, 9.2, .45  # meia largura, fundo, beiral, cumeeira, altura do patamar
  box('pedra', -w, w, 0, y, -d, 0); [box('pedra', -4.6 + .0 * i, 4.6, 0, y - i * .15, 2.0 + (i - 1) * .4, 2.0 + i * .4, .01) for i in (1, 2)]; box('pedra', -4.6, 4.6, 0, y, 0, 2.0, .01); [box('luz', -4.5, 4.5, y - i * .15 - .05, y - i * .15 - .03, 2.0 + i * .4 + .001, 2.0 + i * .4 + .012) for i in (0, 1, 2)]; chao(-4.6, 4.6, 0, 2.0, y); chao(-4.6, 4.6, 2.0, 2.9, y, 0); [solido(a, b, 0, .2, 0, 6) for a, b in ((-w, -1.7), (-1.7, 1.7), (1.7, w))]; solido(-w, w, -d, .1, 0, 9)
  # frente: miolo de madeira preta, pórtico dourado em ponta e vidro dos lados
  gab = [(-3.6, y), (3.6, y), (3.6, 8.1), (0, 9.95), (-3.6, 8.1)]; prisma('ripa', gab, -.3, .12, 'z', [[(-1.75, y - .01), (1.75, y - .01), (1.75, 4.05), (-1.75, 4.05)]]); prisma('preto', [(-3.9, 7.95), (0, 9.97), (3.9, 7.95), (3.9, 8.2), (0, 10.25), (-3.9, 8.2)], -.5, .4, 'z')
  ch = lambda x0, x1, ya, h1, yb: [(x0, ya), (x0, h1), (0, yb), (-x0, h1), (-x0, ya), (-x1, ya), (-x1, h1 - .12), (0, yb - .42), (x1, h1 - .12), (x1, ya)]
  prisma('ouro', ch(-2.75, -2.42, y, 6.9, 8.75), .12, .3, 'z'); prisma('luz', ch(-2.38, -2.31, y, 6.74, 8.24), .13, .2, 'z')
  for s in (-1, 1):
    for h0 in (1.6, 4.0): P = [(2.85, h0), (3.55, h0 + .75), (3.55, h0 + 1.2), (2.85, h0 + .45)]; prisma('ouro', [(s * a, b) for a, b in P], .12, .24, 'z'); prisma('luz', [(s * 2.85, h0 - .08), (s * 3.55, h0 + .67), (s * 3.55, h0 + .72), (s * 2.85, h0 - .03)], .13, .19, 'z')
    xs = [3.6, 4.9, 6.2, w - .05]; top = lambda x: e + (t - e) * (1 - abs(x) / w) - .1; S = [((s * x, y, 0), (s * x, top(x), 0)) for x in xs] + [((s * 3.6, h_, 0), (s * w, h_, 0)) for h_ in (y + .05, 2.6, 4.7)] + [((s * 3.6, top(3.6), 0), (s * w, top(w), 0))]; barras('aco', S, .11)
    for a, b in zip(xs, xs[1:]): bm = bmesh.new(); bm.faces.new([bm.verts.new(B(*p)) for p in ((s * a, y, 0), (s * b, y, 0), (s * b, top(b), 0), (s * a, top(a), 0))]); add(bm, 'vidro')
    N = 10; S = []; X = s * w  # lateral envidraçada com treliça no alto
    for i in range(N + 1): z = -d * i / N; S += [((X, y, z), (X, e, z))]; i < N and S.append(((X, e - .9 if i % 2 else e, z), (X, e if i % 2 else e - .9, z - d / N)))
    S += [((X, h_, 0), (X, h_, -d)) for h_ in (y + .06, 2.5, e - .9, e)]; barras('aco', S, .12); paneL((X, 0), (X, -d), y, e - .9); paneL((X, 0), (X, -d), e - .9, e); box('luz', min(X, X + s * .12), max(X, X + s * .12), y - .14, y - .1, -d, -.1)
    A = math.atan2(t - e, w); W = math.hypot(w + .5, (t - e) * (w + .5) / w); bm = bmesh.new(); l = bm.loops.layers.uv.new('uv'); k_ = (t - e) / w; V = [(s * (w + .5), e - .5 * k_, .55), (s * (w + .5), e - .5 * k_, -d - .4), (s * 2.0, t - 2.0 * k_, -d - .4), (s * 2.0, t - 2.0 * k_, .55)]; f = bm.faces.new([bm.verts.new(B(*v)) for v in V])
    for lp, uv in zip(f.loops, ((0, 0), (d / 2.5, 0), (d / 2.5, W / 2.5), (0, W / 2.5))): lp[l].uv = uv
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.16); add(bm, 'telha', uv=False); yy = t - 2.0 * k_  # lanternim com janelas
    barras('aco', [((s * 2, yy, -2 - i * 2), (s * 2, yy + 1.1, -2 - i * 2)) for i in range(11)] + [((s * 2, yy + 1.1, -2), (s * 2, yy + 1.1, -22)), ((s * 2, yy + .05, -2), (s * 2, yy + .05, -22))], .1); quad3('quarto', s * 1.96, yy + .1, yy + 1.05, -2, -22, s); bm = bmesh.new(); f = bm.faces.new([bm.verts.new(B(*v)) for v in ((s * 2.4, yy + 1.0, -1.7), (s * 2.4, yy + 1.0, -22.3), (0, yy + 2.0, -22.3), (0, yy + 2.0, -1.7))]); bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.12); add(bm, 'telha')
  prisma('ripa', [(-w, 0), (w, 0), (w, e), (0, t), (-w, e)], -d - .15, -d, 'z')
  emblema(0, 6.45, .2, 1.9, .2); texto('CLUB 18+', 'letrao', 0, 4.5, .22, 1.02, 'bc-700i', .12, 'ouro', 1.18, sp=1.05); luz('AREA', 0, 5.2, 4.4, 130, tam=4, para=(0, 5.8, 0))
  for s in (-1, 1): box('fume', min(s * .03, s * 1.7), max(s * .03, s * 1.7), y + .02, 4.0, -.12, -.1); cano('ouro', [(s * .16, 1.5, .1), (s * .16, 3.1, .1)], .035, 8); barras('ouro', [((s * .16, h_, .1), (s * .16, h_, -.1)) for h_ in (1.6, 3.0)], .03)
  barras('aco', [((x, y, -.08), (x, 4.02, -.08)) for x in (-1.72, 0, 1.72)] + [((-1.72, 4.02, -.08), (1.72, 4.02, -.08))], .09)
  # o que se vê de fora: bar aceso, anéis, palco e fachos vermelhos
  box('ripa', -w + .3, w - .3, y, e, -d + .1, -d + .3); box('deck', -w + .2, w - .2, y, y + .02, -d, -.3); box('carvalho', -w + .6, -w + 1.2, y, y + 1.1, -14, -3.5); box('ripa', -3.2, -3.0, y, 4.5, -14, -3.5) if 0 else None
  for y_ in (1.6, 2.2, 2.8, 3.4): box('carvalho', -w + .3, -w + .32, y_, y_ + .02, -14, -3.5)
  for s, zs in ((-1, (-13, -3)),):
    for y_ in (1.75, 2.35, 2.95): box('luz', -5.6, -5.57, y_, y_ + .02, -13, -3); box('carvalho', -5.9, -5.55, y_ - .05, y_, -13, -3); [torno(random.choice(('latao', 'vinho', 'branco', 'preto')), [(.04, 0), (.04, .17), (.014, .24), (.014, .32), (.001, .325)], -5.72, y_, -12.8 + i * .42, 7, False) for i in range(24)]
  box('ripa', -6.0, -5.9, y, 3.6, -13, -3); anel(1.5, 4.9, -7, 2.6, .14, 6.8); anel(1.5, 4.3, -7, 1.8, .12, 6.8); box('preto', -2, 5.5, y, 1.2, -d + .3, -d + 4); emblema(1.7, 3.6, -d + .36, 2.2, .1); [box('rubro', x - .08, x + .08, 4.9, 5.05, -d + 5, -d + 5.2) for x in (-1, 1, 3, 5)]
  [luz('SPOT', x, 5, -d + 5, 700, RUBRO, .1, (x * .6 + 1, y, -9), 40) for x in (-1, 2, 5)]; luz('POINT', 2, 3, -d + 5, 260, RUBRO, .4); [luz('AREA', x, 5.2, z, 190, tam=2) for x, z in ((-4, -4), (3, -5), (-4, -10), (3, -12))]
  for s in (-1, 1): vaso(s * 3.5, .75, .5, 1.0, 'preto', y, 2.2); vaso(s * 6.3, 1.1, .4, .6, 'preto', 0, 1.6)
  for i in range(6): canteiro(w + .15, w + .75, -4 * i - 3, -4 * i - 1, .35, 'preto', False, .1, solid=False, dens=2.5); solido(w, w + .75, -4 * i - 3, -4 * i - 1, 0, 1)
  for s in (-1, 1):  # cordões e leitor de acesso
    P = [(s * 1.7, 2.6), (s * 1.9, 4.9)] if s < 0 else [(1.7, 2.6), (1.95, 3.9), (2.9, 5.2)]
    for x, z in P: torno('ouro', [(.17, 0), (.17, .03), (.03, .06), (.028, .9), (.05, .93), (.06, .99), (.04, 1.05), (.001, 1.07)], x, .0 if z > 2.9 else .15, z, 14, False); redondo(x, z, .15)
    for p, q in zip(P, P[1:]): cano('vinho', [(p[0] + (q[0] - p[0]) * i / 8, .92 - .32 * math.sin(math.pi * i / 8) + .08 * (1 - i / 8), p[1] + (q[1] - p[1]) * i / 8) for i in range(9)], .035, 6); solido_seg(p, q, 0, 1.1)
  box('ouro', 2.55, 2.95, 0, 1.15, 4.0, 4.3, .03, solid=True); box('preto', 2.53, 2.97, 1.1, 1.32, 3.96, 4.34, .03, Matrix.Rotation(rad(-22), 4, 'X')); texto('18+', 'letra', 2.75, .62, 4.31, .17, 'bc-700', .015); box('ciano', 2.66, 2.84, .95, .98, 4.301, 4.31)
def quad3(m, x, y0, y1, z0, z1, s): bm = bmesh.new(); bm.faces.new([bm.verts.new(B(x, *p)) for p in ((y0, z0), (y0, z1), (y1, z1), (y1, z0))]); add(bm, m)
def casa_baixa():  # restaurante de telhado de barro voltado à praça
  w, d, h = 5, 8.5, 3.9; prisma('reboco', [(-w, 0), (w, 0), (w, h), (-w, h)], -.3, 0, 'z', [[(-4.5, -.01), (-.3, -.01), (-.3, 2.9), (-4.5, 2.9)], [(.3, -.01), (4.5, -.01), (4.5, 2.9), (.3, 2.9)]]); box('reboco', -w, w, 0, h, -d, -3.4); [box('reboco', a, a + .3, 0, h, -d, -.3) for a in (-w, w - .3)]; box('reboco', -w, w, 3, h, -d, -.3); loja_rasa(-4.45, -.35, 2.85, tema='cafe'); loja_rasa(.35, 4.45, 2.85, tema='cafe'); solido(-w, w, -d, 0, 0, 6); telhado(-w, w, -d, .6, h, 1.8, beira=.5); [lanterna(x, 2.6, .05) for x in (-4.75, 0, 4.75)]; verde('flor', (-w, h - .1, .7), (-w + 2.5, h - .1, .7), cai=.9, n=10); luz('AREA', 0, 3.4, 2, 40, tam=3, para=(0, 2, 0))
  mesa(-3, 2.1, 'claro', 20); mesa(.2, 2.6, 'claro', 50); mesa(3.3, 2.1, 'claro', 10)

# ---------- praça, rua e orla ----------
def chao_(m, pts, y):  # desenho plano no piso; tem um mapa de luz só dele, visto de cima
  z = k.zona; k.zona = 'chao'; prisma(m, pts, y - .02, y, tampas=(False, True)); k.zona = z
chapa = chao_
def fonte():
  torno('pedra', [(6.6, 0), (6.6, .12), (6.35, .16), (6.3, .62), (6.5, .68), (6.5, .8), (5.75, .8), (5.72, .3)], 0, 0, 0, 72, False); volta('luz', [(.01, .03), (.01, .07)], 0, 0, 0, 0, 360, 6.6, passo=5); volta('luz', [(.0, .63), (.0, .655)], 0, 0, 0, 0, 360, 6.32, passo=5); disco('pedra', 5.74, 0, .3, 0, 64)
  torno('pedra', [(3.35, .3), (3.35, 1.18), (3.5, 1.24), (3.5, 1.36), (3.1, 1.36), (3.08, 1.1), (.001, 1.1)], 0, 0, 0, 64, False); volta('luz', [(.0, .5), (.0, .53)], 0, 0, 0, 0, 360, 3.37, passo=6); torno('pedra', [(1.7, 1.1), (1.6, 1.5), (1.35, 1.6), (.001, 1.6)], 0, 0, 0, 8, False); redondo(0, 0, 6.6, 0, 4)
  emblema(0, 4.95, 0, 7.4, .9, True, True)
  for i in range(16): a = i * 2 * math.pi / 16 + .2; x, z = 4.6 * math.cos(a), 4.6 * math.sin(a); k.info['jatos'].append([round(x, 2), .62, round(z, 2), 1.5 + .7 * (i % 2)]); luz('POINT', x, .75, z, 42, tam=.08); halo(x, .7, z, 1.1)
  for i in range(4): a = i * math.pi / 2 + .79; luz('SPOT', 5.3 * math.cos(a), .9, 5.3 * math.sin(a), 800, tam=.25, para=(0, 4.8, 0), cone=70)
  for a in (35, 145): luz('SPOT', 11 * math.cos(rad(a)), 1.2, 11 * math.sin(rad(a)), 900, (1, .7, .42), .4, (0, 5, 0), 42)
def praca():
  for r0, r1, m in ((8.2, 8.45, 'pedra'), (19.3, 19.7, 'pedra')): n = 96; prisma(m, [(r1 * math.cos(i / n * 2 * math.pi), r1 * math.sin(i / n * 2 * math.pi)) for i in range(n)], 0, .012, 'y', [[(r0 * math.cos(i / n * 2 * math.pi), r0 * math.sin(i / n * 2 * math.pi)) for i in range(n)]])
  # letreiro curvo com canteiro
  cz = 6.5; r = 11.2; volta('travertino', [(0, 0), (0, .62), (-.35, .62), (-.35, .5)], 0, .0, cz, 57, 123, r, passo=3); volta('luz', [(.01, .03), (.01, .07)], 0, 0, cz, 57, 123, r, passo=3); volta('terra', [(-.35, .5), (-2.3, .55)], 0, 0, cz, 57, 123, r, passo=5); volta('travertino', [(-2.3, .6), (-2.3, 0)], 0, 0, cz, 57, 123, r, passo=3); volta('travertino', [(-2.3, .6), (-2.45, .6), (-2.45, 0)], 0, 0, cz, 57, 123, r, passo=3)
  for a in (57, 123): p, q = [(t * math.cos(rad(a)), cz + t * math.sin(rad(a))) for t in (r, r - 2.45)]; paneL(p, q, 0, .6, 'travertino')
  for i in range(11): a = rad(59 + i * 6.2); redondo((r - 1.2) * math.cos(a), cz + (r - 1.2) * math.sin(a), 1.25, 0, 1.9)
  texto_arco('NEEWHONOR CITY', 'letra', 0, .68, cz, r - .12, 90, 1.62, 'bc-700', .22, 'inox', 1.02, .07)
  for i in range(7): a = rad(62 + i * 9.4); luz('AREA', (r + .9) * math.cos(a), .25, cz + (r + .9) * math.sin(a), 30, tam=.6, para=((r) * math.cos(a), 1.4, cz + r * math.sin(a)))
  for i in range(70): a = rad(R(59, 121)); q = r - R(.7, 2.1); verde(random.choice(('folhas', 'folhas', 'folhas', 'capim', 'flor')), (q * math.cos(a), .55, cz + q * math.sin(a)), s=R(1.0, 1.7))
def rua():
  chapa('paralelo', [(-5.6, 46), (-5.6, 21.5), (-9.4, 14.5), (-7.6, 13), (-4.5, 18.6), (4.5, 18.6), (7.6, 13), (9.4, 14.5), (5.6, 21.5), (5.6, 46)], .016)
  for s in (-1, 1):
    P = [(s * 5.6, 45.5), (s * 5.6, 21.5), (s * 9.4, 14.5)]
    for a, b in zip(P, P[1:]): L = math.dist(a, b); t = math.atan2(b[0] - a[0], b[1] - a[1]); box('luz', (a[0] + b[0]) / 2 - .03, (a[0] + b[0]) / 2 + .03, .0, .024, (a[1] + b[1]) / 2 - L / 2, (a[1] + b[1]) / 2 + L / 2, 0, Matrix.Rotation(t, 4, 'Z')); box('pedra', (a[0] + b[0]) / 2 - .16, (a[0] + b[0]) / 2 + .16, .0, .018, (a[1] + b[1]) / 2 - L / 2, (a[1] + b[1]) / 2 + L / 2, 0, Matrix.Rotation(t, 4, 'Z'))
    for z in (42.5, 34.5, 27.5, 22): poste(s * 6.1, z)
  # canteiros, flores e bancos da rua
  for x, z0, z1 in ((7.0, 29.5, 31.5), (-7.2, 37.2, 39), (7, 41, 43.5)): canteiro(x - .75, x + .75, z0, z1, .45, flores=.5, dens=3)
  arvore(-7.3, 22.6, 1.0); arvore(8.0, 18.8, 1.0); arvore(7.6, 36.5, .9); mesa(-7.6, 33.6, 'preto', 30); mesa(-7.8, 30.9, 'preto', 70); banco(7.4, 24.2, -90); prop('bicicleta', 7.6, 0, 26.6, 75); redondo(7.6, 26.6, .5, 0, 1); vaso(-6.9, 27.4, .4, .7, 'concreto', s=1.5)
def arvore(x, z, s=1, m='concreto', r=1.05, y=0):  # primavera ou ipê florido num canteiro redondo com luz no pé
  torno(m, [(r, .08), (r, .52), (r - .12, .56), (r - .16, .46), (.001, .46)], x, y, z, 28, False); torno('preto', [(r - .08, 0), (r - .08, .1)], x, y, z, 28, False); volta('luz', [(-.06, .03), (-.06, .06)], x, y, z, 0, 360, r, passo=12); redondo(x, z, r, y, y + 2.2); verde('ipe', (x, y + .44, z), s=s); [verde(random.choice(('folhas', 'flor', 'capim')), (x + .55 * math.cos(i * 1.25), y + .46, z + .55 * math.sin(i * 1.25)), s=R(.6, .9)) for i in range(5)]; luz('SPOT', x + .6, y + .6, z + .5, 130, para=(x, y + 4, z), cone=100)
def palmeira(x, z, s=1, y=0, solta=False):
  if not solta: torno('travertino', [(.62, 0), (.62, .3), (.5, .3), (.5, .22), (.001, .22)], x, y, z, 20, False); redondo(x, z, .55, y, y + 3)
  verde('palma', (x, y + .15, z), s=s); luz('SPOT', x + .5, y + .4, z + .35, 160, para=(x, y + 6 * s, z), cone=70)
def banco(x, z, yaw=0): prop('banco', x, 0, z, yaw); o = k.o; c = math.radians(yaw); solido_seg((x - 1.0 * math.cos(c), z + 1.0 * math.sin(c)), (x + 1.0 * math.cos(c), z - 1.0 * math.sin(c)), 0, .9)
def jardins():
  for x, z, s in ((-15.5, 3.2, 1.15), (12.6, 9.4, 1.15), (-10.5, -13.4, 1.1), (16.2, 2.2, 1.0), (-22, -4.5, 1.1)): arvore(x, z, s, r=1.2)
  for x, z, s in ((-20.4, 4.6, 1), (-20.8, 15.2, .95), (-24, 20, 1.05), (-27, 22, .9), (11.5, -12.5, .9), (9.5, -18, 1.05), (6.5, -26, 1), (-6.5, -26, 1.05), (-8.6, -30, .95), (-3.6, -33.5, 1.1), (4, -33, 1), (13, -28, 1), (-20, -31, 1.1), (-52, -6, 1), (-46, 0, 1), (-54, 8, 1.05), (17, 14, 1), (26, 15.4, .95), (26, -2.2, 1)): palmeira(x, z, s)
  for z in (40, 32.5, 25, 17, 9.5, 2, -4.5): palmeira(50.4, z, 1.0 + .06 * math.sin(z)); banco(51.0, z - 3.4, -90)
  for z in (43, 36, 21.2, 13, 5.5, -1.6): canteiro(50.0, 51.0, z - 1.2, z + 1.2, .45, flores=.55, dens=4)
  for x in range(-50, 44, 9): palmeira(x + 2.5, -39.3, 1.0 + .07 * math.sin(x)); banco(x + 6.5, -38.9, 180) if x % 2 else None
  for a in (22, 68, 112, 158, 205, 250, 292, 335): poste(18.6 * math.cos(rad(a)), 18.6 * math.sin(rad(a)))
  for a in (-62, -118, 180, 0): x, z = 15 * math.cos(rad(a)), 15 * math.sin(rad(a)); banco(x, z, math.degrees(math.atan2(-x, -z)))
  for x, z, c in ((-13.2, 7.6, 'preto'), (-15.8, 9.2, 'preto'), (-12.4, 10.6, 'preto'), (-17.5, -2.6, 'claro'), (-20, .6, 'claro'), (15.4, -6.2, 'claro'), (18.2, -5.0, 'claro')): mesa(x, z, c, R(0, 90))
  canteiro(-30, -24.5, -5.3, -3.4, .6, flores=.45, dens=2.5); canteiro(28.6, 31.5, 21.0, 22.3, .5, flores=.4, dens=3); canteiro(-20.5, -18.6, 18.4, 21.8, .5, dens=2.5)
  prop('bicicleta', 48.6, 0, 27.2, 20); prop('bicicleta', 48.3, 0, 28.1, 20); solido(47.7, 49.2, 26.8, 28.5, 0, 1)
  # lateral e fundo fechados por muro verde e árvores
  for x0, x1, z0, z1 in ((-57.5, -56.5, -42, 46), (-57.5, -12, 44.5, 45.5), (12, 53, 44.5, 45.5)): canteiro(x0, x1, z0, z1, 1.0, 'concreto', False, .2, dens=1.3); solido(x0, x1, z0, z1, 0, 4)
  for s in (-1, 1): box('grafite', s * 11.2 - .6, s * 11.2 + .6, 0, 5.4, 43.8, 45.2, .03, solid=True); box('luz', s * 10.58 - .01, s * 10.58 + .01, .2, 5.2, 44.4, 44.5); emblema(s * 11.2, 4.1, 43.78, 1.3, .1, rot=Matrix.Rotation(math.pi, 4, 'Z'))
  box('grafite', -11.8, 11.8, 5.4, 6.3, 43.9, 45.1, .03); texto('NEEWHONOR', 'letra', 0, 5.55, 43.86, .75, 'bc-700i', .08, 'ouro', 1.1, rot=Matrix.Rotation(math.pi, 4, 'Z')); solido(-11, 11, 45.2, 45.6, 0, 4); [verde('palma', (x, 0, 48 + abs(x) * .12), s=1.1) for x in (-9, -4, 4, 9)]
  [verde('mata', (x, 0, z), s=R(.9, 1.4)) for x, z in [(-60 - R(0, 6), z) for z in range(-38, 48, 5)] + [(x, 49 + R(0, 6)) for x in range(-56, 56, 6) if abs(x) > 12]]
def orla():
  C = COSTA; prisma('concreto', [*C, (-58, 46)], -3.4, -.02, tampas=(False, False)); chao_('mosaico', [*C, (-58, 46)], 0); prisma('pedra', [(53.15, 46), (53.15, -4.05), (44.15, -20.05), (44.15, -42.15), (-58, -42.15), (-58, -41.6), (43.6, -41.6), (43.6, -19.9), (52.6, -3.9), (52.6, 46)], -.3, .06)
  vao = lambda p, q: False; abre = (47.0, -14.6)
  for p, q in zip(C, C[1:]):  # guarda-corpo preto, com vão no píer
    L = math.dist(p, q); n = round(L / 2.1); pt = lambda i: (p[0] + (q[0] - p[0]) * i / n - .25 * (1 if p[0] > 40 and q[0] > 40 else 0), p[1] + (q[1] - p[1]) * i / n + (.25 if p[1] == q[1] else 0)); S = []
    for i in range(n):
      a, b = pt(i), pt(i + 1); m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); prop('balizador', a[0], 0, a[1])
      if math.dist(m, abre) < 1.9: continue
      S += [((a[0], h_, a[1]), (b[0], h_, b[1])) for h_ in (1.02, .7, .4)]; solido_seg(a, b, 0, 1.2)
      if i % 4 == 2: luz('POINT', a[0], 1.25, a[1], 12, tam=.08); halo(a[0], 1.16, a[1], .8)
    barras('aco', S, .05)
  # píer da marina, perpendicular ao cais inclinado
  lugar(48.5, -12, 60.6); L = 26; box('deck', -1.5, 1.5, -.15, .02, -.6, L); box('deck', -7.5, -1.5, -.15, .02, 15, 17); chao(-1.5, 1.5, -.6, L, 0); k.info['pier'] = [-1.5, 1.5, L]
  for i in range(8):
    for s in (-1, 1): torno('grafite', [(.14, -3), (.14, .75), (.001, .78)], s * 1.62, 0, 1 + i * 3.5, 10, False); i % 2 and (halo(s * 1.62, .95, 1 + i * 3.5, .8), luz('POINT', s * 1.62, 1.0, 1 + i * 3.5, 12), torno('lampada', [(.06, .78), (.06, .95), (.001, .97)], s * 1.62, 0, 1 + i * 3.5, 8, False))
  solido(-1.75, -1.5, .4, L, 0, 1.2); solido(1.5, 1.75, .4, L, 0, 1.2); solido(-1.6, 1.6, L, L + .2, 0, 1.2); lugar(60.5, -1.5, 62); iate(); lugar()
def iate():  # lancha de 15 m com três conveses
  n = 16; L = 15; bm = bmesh.new(); rows = []
  for i in range(n + 1): t = i / n; z = -L / 2 + L * t; b = 2.1 * (1 - max(0, (t - .45) / .55) ** 2.2); sh = 1.35 + .75 * t ** 2; rows.append([bm.verts.new(B(*p)) for p in ((-b, sh, z), (-b * .92, .5, z - .1 * t), (-b * .55, -.9, z - .9 * t), (b * .55, -.9, z - .9 * t), (b * .92, .5, z - .1 * t), (b, sh, z))])
  for p, q in zip(rows, rows[1:]): [bm.faces.new((p[j], p[j + 1], q[j + 1], q[j])) for j in range(5)]; bm.faces.new((p[5], p[0], q[0], q[5]))
  bm.faces.new(rows[0]); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.001); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); M = Matrix.Translation((0, 0, -1.3)); vivo(add(bm, 'branco', M, True), 30)
  Y = -1.3; cab = lambda x, z0, z1, y0, y1, m, r: prisma(m, arredonda(-x, x, z0, z1, (.2, .2, r, r), 6), Y + y0, Y + y1, smooth=True)
  cab(1.75, -6.2, 4.4, 1.5, 1.75, 'branco', 1.5); cab(1.6, -4.4, 3.4, 1.75, 2.5, 'preto', 1.3); cab(1.75, -6, 3.2, 2.5, 2.75, 'branco', 1.4); cab(1.25, -2.8, 1.6, 2.75, 3.4, 'preto', 1.0); cab(1.55, -4.6, 1.3, 3.4, 3.58, 'branco', 1.2); box('luz', -1.62, 1.62, Y + 1.78, Y + 1.84, -4.45, -4.42); [box('quarto', s * 1.61 - .01, s * 1.61 + .01, Y + 1.95, Y + 2.35, -3.9, 1.8) for s in (-1, 1)]; barras('inox', [((s * .9, Y + 3.5, -2), (0, Y + 4.7, -2.4)) for s in (-1, 1)] + [((0, Y + 4.7, -2.4), (0, Y + 5.6, -2.5))], .06); luz('AREA', 0, Y + 2.4, -5.2, 60, tam=1.5); halo(0, Y + 2.2, -5, 1.6)

PREDIOS = [  # zona, função, x, z, giro
  ('lojas', store, -11, 35.25, 90), ('lojas', barber, -11, 27.25, 90), ('lojas', ink, -11, 19.5, 90), ('leste', casarao, 11, 22, -90), ('leste', mural, 11, 34, -90), ('avatar', avatar_studio, -33, 9, 62),
  ('arena', arena, -39, -22, 24), ('arena', arsenal, -12.8, -19.2, -50), ('orlap', motors, 41.5, 31, 90), ('orlap', residencia, 39.5, 12, 90), ('oeste', lambda: residencia(True), -35.5, 30, 78), ('club', club, 18, -12, -30), ('leste', casa_baixa, 21, 7, -90),
]
def tudo(so=None):
  for z, f, x, zz, yaw in PREDIOS:
    if so and z not in so: continue
    k.zona = z; lugar(x, zz, yaw); f()
  lugar()
  for z, f in (('fonte', fonte), ('praca', praca), ('praca', rua), ('praca', jardins), ('orla', orla)):
    if so and z not in so: continue
    k.zona = z; lugar(); f()
  if not so or 'orlap' in so: k.zona = 'orla'; chapa('laje', [(42, 24.5), (46.4, 24.5), (47.2, 20), (47.2, 6), (46, 2.5), (42, 2.5)], .014)
