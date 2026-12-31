# Modela o salão do Club 18+ no Blender (pip install bpy), calcula a luz e exporta. Uso:
#   python3 salao.py layout.json <texturas> <fontes> <emblema.webp> <saida> [amostras]
# Coordenadas escritas como no jogo (x direita, y cima, z para quem entra); B() converte para o Blender.
import bpy, bmesh, sys, json, math, random, os, numpy as np
from mathutils import Vector, Matrix
LAY, TEX, FONTS, EMB, OUT = sys.argv[1:6]; SPP = int(sys.argv[6]) if len(sys.argv) > 6 else 64; PREVIEW = os.environ.get('PREVIEW')
L = json.load(open(LAY)); R, BAR, ST, FL, SO, LO = L['ROOM'], L['BAR'], L['STAGE'], L['FLOOR'], L['SOFA'], L['LOUNGE']; random.seed(5); rad = math.radians
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; COL = S.collection
B = lambda x, y, z: Vector((x, -z, y)); H = R['h']

# ---------- materiais: (textura, metros por repetição, cor, aspereza, metal, emissão) ----------
MATS = {
  'piso': ('piso', 2.4, None, .4, 0, 0), 'pista': ('piso', 2.4, (.25, .22, .22), .25, 0, 0), 'couro': ('couro', .8, None, .45, 0, 0), 'ripa': ('ripa', 2.2, None, .5, 0, 0), 'carvalho': ('carvalho', 1.6, None, .4, 0, 0),
  'pedra': ('pedra', 1.7, None, .12, 0, 0), 'concreto': ('concreto', 3, None, .85, 0, 0), 'telha': ('telha', 2.5, None, .7, 0, 0),
  'aco': (None, 1, (.022, .023, .027), .45, .6, 0), 'latao': (None, 1, (.83, .52, .18), .28, 1, 0), 'preto': (None, 1, (.016, .016, .018), .35, 0, 0), 'inox': (None, 1, (.35, .34, .33), .3, 1, 0), 'espuma': (None, 1, (.03, .03, .034), .9, 0, 0), 'vidro': (None, 1, (.05, .06, .07), .08, 0, 0),
  'luz': (None, 1, (1, .58, .2), 1, 0, 14), 'anel': (None, 1, (1, .66, .3), 1, 0, 38), 'fio': (None, 1, (1, .5, .13), 1, 0, 34), 'ouro': (None, 1, (1, .62, .16), 1, 0, 7), 'letra': (None, 1, (1, .93, .82), 1, 0, 2.6), 'tela': (None, 1, (.25, .5, 1), 1, 0, 2),
}
mats = {}
def mat(n):
  if n in mats: return mats[n]
  tex, sc, col, ro, me, em = MATS[n]; m = bpy.data.materials.new(n); m.use_nodes = True; N = m.node_tree; p = N.nodes['Principled BSDF']; p.inputs['Roughness'].default_value = ro; p.inputs['Metallic'].default_value = me
  c = (*(col or (.5, .5, .5)), 1)
  if em: p.inputs['Base Color'].default_value = (0, 0, 0, 1); p.inputs['Emission Color'].default_value = c; p.inputs['Emission Strength'].default_value = em
  else: p.inputs['Base Color'].default_value = c
  if tex:
    t = N.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{TEX}/{tex}_cor.webp', check_existing=True); uv = N.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'uv'; N.links.new(uv.outputs[0], t.inputs[0])
    if col: mx = N.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; N.links.new(t.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = c; N.links.new(mx.outputs[2], p.inputs['Base Color'])
    else: N.links.new(t.outputs[0], p.inputs['Base Color'])
  mats[n] = m; return m
parts = {}
g_static = lambda g: g in ('arq', 'movel')
def add(bm, group, m, M=None, smooth=False, uv=True):  # UV de textura em metros, antes de girar a peça
  if m in ('latao', 'inox', 'aco') and g_static(group): group = 'metal'  # metal quase só reflete: fica fora do mapa de luz
  l = bm.loops.layers.uv.get('uv') or bm.loops.layers.uv.new('uv'); sc = MATS[m][1]; bm.normal_update()
  for f in bm.faces:
    f.smooth = smooth
    if uv:
      n = f.normal; a = max(range(3), key=lambda i: abs(n[i]))
      for lp in f.loops: c = lp.vert.co; u = ((c.y, c.z), (c.x, c.z), (c.x, c.y))[a]; lp[l].uv = (u[0] / sc, u[1] / sc)
  if M is not None: bm.transform(M)
  me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free(); me.materials.append(mat(m)); o = bpy.data.objects.new('p', me); COL.objects.link(o); parts.setdefault((group, m), []).append(o); return o
def box(g, m, x0, x1, y0, y1, z0, z1, bev=0, rot=None, seg=2):
  bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); sx, sy, sz = x1 - x0, y1 - y0, z1 - z0; c = B((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
  for v in bm.verts: v.co = Vector((v.co.x * sx, v.co.y * sz, v.co.z * sy)) + (c if rot is None else Vector())
  if bev: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bev, segments=seg, affect='EDGES', profile=.6)
  return add(bm, g, m, None if rot is None else Matrix.Translation(c) @ rot, bool(bev))
def lathe(g, m, prof, x, y, z, seg=20, cap=True):  # prof = [(raio, altura)...] de baixo para cima
  bm = bmesh.new(); l = bm.loops.layers.uv.new('uv'); sc = MATS[m][1]; rings = [[bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), h)) for i in range(seg)] for r, h in prof]; d = [0]
  for (a, b), (c, e) in zip(prof, prof[1:]): d.append(d[-1] + math.hypot(c - a, e - b))
  for j in range(len(prof) - 1):
    for i in range(seg):
      k = (i + 1) % seg; f = bm.faces.new((rings[j][i], rings[j][k], rings[j + 1][k], rings[j + 1][i])); rr = max(p[0] for p in prof) * 2 * math.pi
      for lp, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))): lp[l].uv = (a / seg * rr / sc, d[b] / sc)
  if cap:
    for j, rv in ((0, True), (len(prof) - 1, False)):
      if prof[j][0] > .002:
        f = bm.faces.new(rings[j][::-1] if rv else rings[j])
        for lp in f.loops: lp[l].uv = (lp.vert.co.x / sc, lp.vert.co.y / sc)
  o = add(bm, g, m, Matrix.Translation(B(x, y, z)), True, False); sharp(o, 40); return o
def sharp(o, deg):
  bm = bmesh.new(); bm.from_mesh(o.data)
  for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < rad(deg)
  bm.to_mesh(o.data); bm.free()
def arc(g, m, prof, cx, y, cz, a0, a1, step=6, closed=False, ends=True, crease=40):  # varre um perfil (raio, altura) em volta de (cx, cz); ângulo no plano x/z do jogo
  n = max(2, round((a1 - a0) / step)); bm = bmesh.new(); l = bm.loops.layers.uv.new('uv'); sc = MATS[m][1]; P = prof + ([prof[0]] if closed else []); d = [0]; rows = []
  for (a, b), (c, e) in zip(P, P[1:]): d.append(d[-1] + math.hypot(c - a, e - b))
  full = abs(a1 - a0 - 360) < .01
  for i in range(n + (0 if full else 1)):
    a = rad(a0 + (a1 - a0) * i / n); rows.append([bm.verts.new(B(cx + r * math.cos(a), y + h, cz + r * math.sin(a))) for r, h in prof])
  rm = max(p[0] for p in prof); K = len(prof)
  for i in range(n):
    p, q = rows[i], rows[(i + 1) % len(rows)]
    for j in range(len(P) - 1):
      f = bm.faces.new((p[j], p[(j + 1) % K], q[(j + 1) % K], q[j]))
      for lp, (u, v) in zip(f.loops, ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))): lp[l].uv = (rad(a0 + (a1 - a0) * u / n) * rm / sc, d[v] / sc)
  if closed and ends and not full:
    for f in (bm.faces.new(rows[0][::-1]), bm.faces.new(rows[-1])):
      for lp in f.loops: lp[l].uv = (lp.vert.co.x / sc, lp.vert.co.z / sc)
  if closed: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
  o = add(bm, g, m, None, True, False); sharp(o, crease); return o
def tube(bm, a, b, r):  # barra quadrada entre dois pontos do jogo
  a, b = B(*a), B(*b); d = b - a; M = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Diagonal((r, r, d.length, 1)); bmesh.ops.create_cube(bm, size=1, matrix=M)
def truss(a, b, h, w=.0, r=.075, bay=1.15):  # viga treliçada: banzos, montantes e diagonais
  bm = bmesh.new(); a, b = Vector(a), Vector(b); n = max(2, round((b - a).length / bay)); up = Vector((0, h, 0)); d = (b - a).normalized(); s = d.cross(Vector((0, 1, 0))) * w
  for k in ((0, 1) if w else (0,)):
    o = s * (k - .5) if w else Vector()
    tube(bm, a + o, b + o, r); tube(bm, a + o + up, b + o + up, r)
    for i in range(n):
      p, q = a.lerp(b, i / n) + o, a.lerp(b, (i + 1) / n) + o; tube(bm, p, p + up, r * .7); tube(bm, *((p, q + up) if i % 2 else (p + up, q)), r * .6)
  add(bm, 'arq', 'aco')
def tower(x, z, y1, w=.5, r=.07):
  bm = bmesh.new(); C = [(x + i * w / 2, z + j * w / 2) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; n = round(y1 / .75)
  for c in C: tube(bm, (c[0], 0, c[1]), (c[0], y1, c[1]), r)
  for i in range(n):
    y, yy = y1 * i / n, y1 * (i + 1) / n
    for k in range(4): p, q = C[k], C[(k + 1) % 4]; tube(bm, (p[0], yy, p[1]), (q[0], yy, q[1]), r * .6); tube(bm, (p[0], y if i % 2 else yy, p[1]), (q[0], yy if i % 2 else y, q[1]), r * .5)
  add(bm, 'arq', 'aco'); box('arq', 'aco', x - w * .7, x + w * .7, 0, .06, z - w * .7, z + w * .7)

# ---------- piso, paredes e teto ----------
def plane(g, m, x0, x1, z0, z1, y, up=True):
  bm = bmesh.new(); v = [bm.verts.new(B(x, y, z)) for x, z in ((x0, z1), (x1, z1), (x1, z0), (x0, z0))]; bm.faces.new(v if up else v[::-1]); return add(bm, g, m)
plane('piso', 'piso', R['x0'], R['x1'] + .1, R['z0'], R['z1'], 0)
disc = lambda m, r, y: lathe('piso', m, [(r, 0), (.001, 0)], FL['x'], y, FL['z'], 64, False)
disc('pista', FL['r'] - .04, .006)
def flat(m, pts, w, y=.009, g='piso'):  # fita embutida no piso, seguindo pontos
  bm = bmesh.new(); prev = None
  for i, p in enumerate(pts):
    a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]; d = Vector((b[0] - a[0], b[1] - a[1])).normalized(); n = (-d.y * w / 2, d.x * w / 2); c = [bm.verts.new(B(p[0] + s * n[0], y, p[1] + s * n[1])) for s in (1, -1)]
    if prev: bm.faces.new((prev[0], c[0], c[1], prev[1]))
    prev = c
  bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
  if sum(f.normal.z for f in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
  return add(bm, g, m)
circ = lambda r, n=96: [(FL['x'] + r * math.cos(i / n * 2 * math.pi), FL['z'] + r * math.sin(i / n * 2 * math.pi)) for i in range(n + 1)]
flat('latao', circ(FL['r']), .13); flat('latao', circ(FL['r'] - .42), .045); flat('luz', circ(FL['r'] + .1), .02, .01, 'emissor')
def bez(p, n=40): return [tuple(sum(c * q[k] for c, q in zip(((1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3), p)) for k in (0, 1)) for t in (i / n for i in range(n + 1))]
flat('latao', bez([(2.9, 12.8), (2.6, 7.5), (-.9, 4.2), (1.75, -2.55)]), .17); flat('latao', bez([(3.3, 12.8), (3, 7.6), (-.45, 4.2), (2.1, -2.75)]), .03)
X0, X1, Z0, Z1 = R['x0'], R['x1'], R['z0'], R['z1']
box('arq', 'ripa', X0 - .2, X0, 0, H, Z0, Z1); box('arq', 'concreto', X0, X1 + .1, 0, H, Z1, Z1 + .2); box('arq', 'ripa', X0, 3.6, 0, H, Z0 - .2, Z0)
plane('arq', 'telha', X0, X1 + .1, Z0, Z1, H, False)
for z in (-12.5, -8.2, -3.9, .4, 4.7, 9): truss((X0, H - 1.15, z), (X1, H - 1.15, z), 1.05, .34)
for x in (-6.4, .4, 7.2): truss((x, H - .95, Z0), (x, H - .95, Z1), .85, 0, .06)
tower(3.75, -13.3, H, .62); tower(10.6, -13.6, H, .5); tower(10.55, 5.2, H, .5); tower(-9.4, 8.2, H, .5)
# janelas do chão ao teto: parede da direita e canto do fundo
bm = bmesh.new(); zs = [Z0 + i * (Z1 - Z0) / 10 for i in range(11)]; xs = [3.9 + i * (X1 - 3.9) / 3 for i in range(4)]
for i, z in enumerate(zs): tube(bm, (X1, 0, z), (X1, H, z), .17 if i % 2 == 0 else .1)
for i, x in enumerate(xs): tube(bm, (x, 0, Z0), (x, H, Z0), .13)
for y, r in ((.08, .16), (1.02, .05), (3.7, .12), (5.9, .1), (H - .06, .16)): tube(bm, (X1, y, Z0), (X1, y, Z1), r); tube(bm, (3.9, y, Z0), (X1, y, Z0), r)
add(bm, 'arq', 'aco')
bm = bmesh.new()  # guarda-corpo da varanda, do lado de fora
for y, r in ((1.1, .06), (.6, .025), (.35, .025)): tube(bm, (X1 + 1.5, y, Z0 - 1.6), (X1 + 1.5, y, Z1), r); tube(bm, (3.9, y, Z0 - 1.6), (X1 + 1.5, y, Z0 - 1.6), r)
for i in range(18): z = Z0 - 1.6 + i * 1.65; tube(bm, (X1 + 1.5, 0, z), (X1 + 1.5, 1.1, z), .04)
for i in range(6): x = 3.9 + i * 1.55; tube(bm, (x, 0, Z0 - 1.6), (x, 1.1, Z0 - 1.6), .04)
add(bm, 'arq', 'aco'); box('arq', 'concreto', X1 + .1, X1 + 1.7, -.2, -.02, Z0 - 1.8, Z1); box('arq', 'concreto', 3.7, X1 + .1, -.2, -.02, Z0 - 1.8, Z0)
# entrada, atrás de quem chega
box('arq', 'aco', -1.6, 1.6, 0, 3, Z1 - .1, Z1, .02); box('arq', 'preto', -1.45, -.03, .05, 2.85, Z1 - .14, Z1 - .09, .01); box('arq', 'preto', .03, 1.45, .05, 2.85, Z1 - .14, Z1 - .09, .01)
for x in (-.18, .13): box('arq', 'latao', x, x + .05, .8, 1.7, Z1 - .2, Z1 - .15, .015)
box('emissor', 'luz', -1.6, 1.6, 3.06, 3.1, Z1 - .1, Z1 - .05)

# ---------- palco, painel e mesa do DJ ----------
sx0, sx1, sz, sh = ST['x0'], ST['x1'], ST['z1'], ST['h']
box('arq', 'ripa', sx0 - .4, sx1, 0, sh - .06, Z0, sz); box('arq', 'preto', sx0 - .4, sx1 + .04, sh - .06, sh, Z0, sz + .04, .015); box('emissor', 'luz', sx0 - .3, sx1 - .06, sh - .11, sh - .08, sz + .005, sz + .02); box('arq', 'latao', sx0 - .4, sx1 + .02, .02, .07, sz, sz + .025)
box('arq', 'preto', sx0 + .5, sx1 - .3, sh, H - .9, Z0 + .02, Z0 + .3, .03)
for i in range(7): x = sx0 + .5 + (sx1 - sx0 - .8) * i / 6; box('arq', 'aco', x - .02, x + .02, sh, H - .9, Z0 + .3, Z0 + .33)
P = Z0 + .36
for s in (-1, 1):  # barras de luz e chevrons dourados dos dois lados
  cx = -1.7 + s * 3.35; box('emissor', 'ouro', cx - .05, cx + .05, 3.1, 5.9, P, P + .05); box('arq', 'latao', cx - .13, cx + .13, 3, 6, P - .04, P)
  cx = -1.7 + s * 4.15; box('emissor', 'ouro', cx - .03, cx + .03, 1.6, 4.4, P, P + .05)
  for k in range(3): M = Matrix.Rotation(rad(-s * 38), 4, 'Y'); y = 1.7 + k * .62; box('emissor', 'ouro', -1.7 + s * 2.75 - .035, -1.7 + s * 2.75 + .035, y - .75, y + .75, P, P + .05, 0, M)
im = bpy.data.images.load(EMB); em = bpy.data.materials.new('emblema'); em.use_nodes = True; N = em.node_tree; pb = N.nodes['Principled BSDF']; t = N.nodes.new('ShaderNodeTexImage'); t.image = im; uvn = N.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'uv'; N.links.new(uvn.outputs[0], t.inputs[0]); N.links.new(t.outputs[0], pb.inputs['Base Color']); N.links.new(t.outputs[1], pb.inputs['Alpha'])
MATS['emblema'] = (None, 1, None, .4, 0, 0); mats['emblema'] = em
def emblem(cx, cy, z, s, rot=None, g='marca'):
  bm = bmesh.new(); l = bm.loops.layers.uv.new('uv'); v = [bm.verts.new((x * s / 2, 0, y * s / 2)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; f = bm.faces.new(v)
  for lp, uv in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): lp[l].uv = uv
  M = Matrix.Translation(B(cx, cy, z)) @ (rot or Matrix()); return add(bm, g, 'emblema', M, False, False)
emblem(-1.7, 5.05, P + .12, 1.75)
def text(s, m, size, x, y, z, font='bc-700i', depth=.035, align='LEFT', sp=1.0, rot=None, g='emissor'):
  c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.font = bpy.data.fonts.load(f'{FONTS}/{font}.ttf', check_existing=True); c.size = size; c.extrude = depth; c.bevel_depth = 0; c.align_x = align; c.space_character = sp; c.resolution_u = 3
  o = bpy.data.objects.new('t', c); COL.objects.link(o); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); w = max(v.co.x for v in me.vertices) - min(v.co.x for v in me.vertices); bpy.data.objects.remove(o)
  bm = bmesh.new(); bm.from_mesh(me)
  for u in list(bm.loops.layers.uv.values()): bm.loops.layers.uv.remove(u)
  add(bm, g, m, Matrix.Translation(B(x, y, z)) @ (rot or Matrix()) @ Matrix.Rotation(rad(90), 4, 'X')); return w
w = text('NEEW', 'letra', .98, -3.72, 3.4, P + .1); text('HONOR', 'ouro', .98, -3.72 + w + .06, 3.4, P + .1)
text('CLUB', 'ouro', .56, -1.7, 2.8, P + .08, 'bc-700', .03, 'CENTER', 1.5)
for s in (-1, 1): box('emissor', 'ouro', -1.7 + s * 1.45 - .5, -1.7 + s * 1.45 + .5, 2.97, 2.995, P + .05, P + .08)
dz = -11.05; box('arq', 'preto', -3.55, .15, sh, sh + 1.02, dz - .35, dz + .35, .02); box('arq', 'pedra', -3.65, .25, sh + 1.02, sh + 1.08, dz - .42, dz + .4, .01); box('emissor', 'luz', -3.5, .1, sh + .985, sh + 1.01, dz + .36, dz + .375)
for k, (x, a) in enumerate(((-3, 40), (-2.55, 40), (-.85, -40), (-.4, -40))): box('emissor', 'ouro', x - .025, x + .025, sh + .16, sh + .86, dz + .36, dz + .38, 0, Matrix.Rotation(rad(a), 4, 'Y'))
emblem(-1.7, sh + .52, dz + .37, .62)
y = sh + 1.08  # equipamento: dois toca-discos, mixer com botões, notebook
for x in (-2.55, -.85): box('arq', 'espuma', x - .24, x + .24, y, y + .07, dz - .25, dz + .15, .01); lathe('arq', 'inox', [(.16, 0), (.16, .015), (.001, .016)], x, y + .07, dz - .04, 24, False); lathe('arq', 'preto', [(.075, 0), (.07, .02), (.001, .021)], x, y + .085, dz - .04, 18, False); box('emissor', 'tela', x - .09, x + .09, y + .071, y + .074, dz - .24, dz - .2)
box('arq', 'espuma', -1.95, -1.45, y, y + .08, dz - .25, dz + .15, .01)
for i in range(4):
  for j in range(4): lathe('arq', 'inox', [(.016, 0), (.013, .025), (.001, .026)], -1.88 + i * .12, y + .08, dz - .2 + j * .075, 8, False)
  box('emissor', 'luz', -1.9 + i * .12, -1.87 + i * .12, y + .081, y + .084, dz + .09, dz + .13)
for x in (sx0 + .35, sx1 - .85):  # caixas de som
  for k in range(2): yy = sh + k * 1.02; box('arq', 'espuma', x - .38, x + .38, yy, yy + .98, -11.9, -11.2, .025); lathe('arq', 'preto', [(.29, 0), (.3, .03), (.26, .035), (.1, -.07), (.001, -.04)], 0, 0, 0, 24, False).matrix_world = Matrix.Translation(B(x, yy + .4, -11.2)) @ Matrix.Rotation(rad(90), 4, 'X'); lathe('arq', 'inox', [(.1, 0), (.09, .015), (.001, .02)], 0, 0, 0, 16, False).matrix_world = Matrix.Translation(B(x, yy + .82, -11.2)) @ Matrix.Rotation(rad(90), 4, 'X')
# refletores vermelhos nas treliças do palco
SPOTS = [(-4.6, -9.2), (-3.4, -9.2), (.4, -9.2), (2.2, -9.2)]
for x, z in SPOTS: box('arq', 'preto', x - .11, x + .11, H - 1.62, H - 1.25, z - .11, z + .11, .02); box('arq', 'aco', x - .02, x + .02, H - 1.25, H - 1.1, z - .02, z + .02)

# ---------- bar ----------
b0, b1, z0, z1, bh = BAR['x0'], BAR['x1'], BAR['z0'], BAR['z1'], BAR['h']
box('movel', 'carvalho', b0 + .1, b1 - .1, .12, bh - .07, z0 + .06, z1 - .06); box('movel', 'preto', b0 + .14, b1 - .16, 0, .12, z0 + .1, z1 - .1); box('movel', 'pedra', b0 - .12, b1 + .1, bh - .07, bh, z0 - .08, z1 + .08, .015)
n = 14
for i in range(n + 1): z = z0 + .1 + (z1 - z0 - .2) * i / n; box('movel', 'preto', b1 - .1, b1 - .075, .14, bh - .1, z - .02, z + .02)
box('emissor', 'luz', b1 - .02, b1 + .015, bh - .095, bh - .08, z0, z1); box('emissor', 'luz', b1 - .15, b1 - .13, .1, .118, z0 + .1, z1 - .1)
bm = bmesh.new(); tube(bm, (b1 + .13, .24, z0 + .1), (b1 + .13, .24, z1 - .1), .045); [tube(bm, (b1 - .1, .24, z), (b1 + .13, .24, z), .03) for z in (-4, -1, 2, 5, 6.2)]; add(bm, 'movel', 'latao')
xw = X0; box('movel', 'carvalho', xw, xw + .62, 0, .9, z0 - .3, z1 + .3); box('movel', 'pedra', xw, xw + .66, .9, .95, z0 - .34, z1 + .34, .01)
SH = (1.5, 2.12, 2.74, 3.36)
for i in range(7): z = z0 - .3 + (z1 - z0 + .6) * i / 6; box('movel', 'carvalho', xw, xw + .36, .95, 3.95, z - .03, z + .03)
box('movel', 'carvalho', xw, xw + .4, 3.92, 4.02, z0 - .34, z1 + .34)
for yy in SH: box('movel', 'carvalho', xw, xw + .34, yy - .04, yy, z0 - .3, z1 + .3); box('emissor', 'luz', xw + .02, xw + .04, yy + .005, yy + .025, z0 - .26, z1 + .26)
box('emissor', 'luz', xw + .02, xw + .04, .96, .98, z0 - .26, z1 + .26)
# pérgola sobre o bar, com os pendentes e as plantas
for z in (z0 - .1, 1, z1 + .1): box('movel', 'aco', -6.7, -5.15, 4.12, 4.2, z - .04, z + .04); [box('movel', 'aco', x - .02, x + .02, 4.2, H - 1.1, z - .02, z + .02) for x in (-6.6, -5.25)]
for x in (-6.7, -5.95, -5.2): box('movel', 'carvalho', x - .05, x + .05, 4.02, 4.14, z0 - .4, z1 + .4)
box('movel', 'preto', -6.6, -5.3, 4.2, 4.42, z0 - .3, z1 + .3)
PEND = [(-5.75, 2.95 + (.18 if i % 2 else 0), z0 + .5 + i * 1.7) for i in range(7)]
def pendant(x, y, z, top):
  bm = bmesh.new(); tube(bm, (x, y + .26, z), (x, top, z), .012); add(bm, 'movel', 'aco'); lathe('movel', 'latao', [(.035, .16), (.06, .165), (.06, .21), (.02, .27)], x, y, z, 12); lathe('emissor', 'fio', [(.008, -.09), (.022, -.05), (.022, .09), (.008, .13)], x, y, z, 8)
for p in PEND: pendant(*p, 4.05)
for i in range(6):  # bancos
  z = -3.4 + 1.7 * i; x = -4.98; lathe('movel', 'couro', [(.17, .66), (.2, .67), (.215, .70), (.215, .735), (.19, .765), (.1, .775), (.001, .776)], x, 0, z, 24, False); lathe('movel', 'latao', [(.2, .635), (.212, .64), (.212, .665), (.2, .67)], x, 0, z, 24)
  bm = bmesh.new(); [tube(bm, (x + .12 * c, .64, z + .12 * s), (x + .22 * c, 0, z + .22 * s), .028) for c, s in ((.707, .707), (-.707, .707), (.707, -.707), (-.707, -.707))]; add(bm, 'movel', 'aco'); arc('movel', 'latao', [(.19, 0), (.21, 0), (.21, .02), (.19, .02)], x, .24, z, 0, 360, 20, True)
for z in (-4.1, -2.4, .7, 2.6, 5.9): lathe('movel', 'vidro', [(.03, 0), (.036, .004), (.04, .13)], b1 - .25, bh, z, 12)
box('movel', 'inox', b0 + .02, b0 + .2, bh, bh + .32, 3.6, 3.9, .02)

# ---------- anéis de luz ----------
RINGS = [(.55, 5.75, -2.7, 3.05), (.55, 5.2, -2.7, 2.05), (.55, 4.8, -2.7, 1.0)]
for cx, y, cz, r in RINGS:
  arc('arq', 'preto', [(r, 0), (r + .09, 0), (r + .09, .17), (r, .17)], cx, y, cz, 0, 360, 5, True); arc('emissor', 'anel', [(r - .012, .03), (r - .012, .13)][::-1], cx, y, cz, 0, 360, 5); arc('emissor', 'anel', [(r + .02, -.004), (r + .07, -.004)], cx, y, cz, 0, 360, 5)
  bm = bmesh.new(); [tube(bm, (cx + (r + .045) * math.cos(a), y + .17, cz + (r + .045) * math.sin(a)), (cx + (r + .045) * math.cos(a), H - 1.1, cz + (r + .045) * math.sin(a)), .012) for a in (.5, 2.6, 4.7)]; add(bm, 'arq', 'aco')

# ---------- mesa de desafios com sofá curvo ----------
cx, cz, a0, a1 = SO['x'], SO['z'], SO['a0'], SO['a1']; seg = 8; st = (a1 - a0) / seg
arc('movel', 'preto', [(1.62, 0), (2.42, 0), (2.42, .16), (1.62, .16)], cx, 0, cz, a0, a1, 6, True); arc('movel', 'latao', [(2.5, .13), (2.52, .13), (2.52, .19), (2.5, .19)], cx, 0, cz, a0, a1, 5, True); arc('emissor', 'luz', [(2.44, .05), (2.44, .08)], cx, 0, cz, a0 + 1, a1 - 1, 5); arc('emissor', 'luz', [(1.6, .05), (1.6, .08)][::-1], cx, 0, cz, a0 + 1, a1 - 1, 5)
for i in range(seg):
  p, q = a0 + st * i + .35, a0 + st * (i + 1) - .35; arc('movel', 'couro', [(1.52, .18), (2.2, .18), (2.2, .44), (1.62, .47), (1.55, .455), (1.51, .41)], cx, 0, cz, p, q, 5, True, True, 60)
  arc('movel', 'couro', [(2.16, .4), (2.46, .2), (2.5, .5), (2.5, .92), (2.46, .98), (2.38, 1.0), (2.3, .97), (2.26, .9), (2.12, .5)], cx, 0, cz, p, q, 5, True, True, 60)
arc('movel', 'couro', [(2.44, .18), (2.505, .18), (2.505, .95), (2.44, .95)], cx, 0, cz, a0, a1, 5, True)
lathe('movel', 'pedra', [(.001, .66), (.83, .66), (.86, .675), (.86, .70), (.84, .72), (.001, .721)], cx, 0, cz, 48, False); lathe('movel', 'latao', [(.862, .672), (.874, .676), (.874, .7), (.862, .704)], cx, 0, cz, 48, False); lathe('movel', 'preto', [(.42, 0), (.4, .04), (.12, .1), (.11, .6), (.3, .66)], cx, 0, cz, 28); arc('emissor', 'luz', [(.6, .0), (.615, .0)][::-1], cx, .7235, cz, 0, 360, 8)
for a in (300, 384, 468): lathe('movel', 'vidro', [(.03, 0), (.036, .004), (.038, .1)], cx + .72 * math.cos(rad(a + 12)), .722, cz + .72 * math.sin(rad(a + 12)), 12)
def trophy(x, y, z, s, g='movel'):
  P2 = [(.001, 0), (.075, 0), (.08, .01), (.075, .035), (.04, .045), (.03, .06), (.018, .085), (.016, .11), (.026, .125), (.02, .14), (.05, .17), (.078, .21), (.092, .26), (.1, .32), (.102, .335), (.095, .335), (.085, .27), (.06, .2), (.001, .175)]
  lathe(g, 'latao', [(r * s, h * s) for r, h in P2], x, y, z, 28, False); lathe(g, 'preto', [(.085 * s, -.03 * s), (.085 * s, .001)], x, y + .03 * s, z, 20)
  for sd in (-1, 1):
    bm = bmesh.new(); pts = [(.098, .315), (.14, .31), (.155, .27), (.135, .22), (.085, .19), (.062, .195)]; [tube(bm, (x + sd * a[0] * s, y + .03 * s + a[1] * s, z), (x + sd * b[0] * s, y + .03 * s + b[1] * s, z), .013 * s) for a, b in zip(pts, pts[1:])]; add(bm, g, 'latao')
trophy(cx - .28, .722, cz + .6, .95)
# almofadas
for a, t in ((286, 0), (520, 1)):
  M = Matrix.Rotation(-rad(a) - math.pi / 2, 4, 'Z') @ Matrix.Rotation(rad(-22), 4, 'X'); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=5, use_grid_fill=True)
  for v in bm.verts: u, w2 = v.co.x * 2, v.co.z * 2; k = (1 - abs(u) ** 2.5) * (1 - abs(w2) ** 2.5); v.co = Vector((v.co.x * .44, v.co.y * (.03 + .13 * max(0, k) ** .5), v.co.z * .44))
  add(bm, 'movel', 'espuma', Matrix.Translation(B(cx + 2.02 * math.cos(rad(a)), .69, cz + 2.02 * math.sin(rad(a)))) @ M, True)
# ---------- lounge da janela ----------
lx, lz = LO['x'], LO['z']; box('movel', 'preto', lx + 1.4, lx + 2.35, 0, .16, lz - 1.4, lz + 1.4); box('emissor', 'luz', lx + 1.385, lx + 1.395, .05, .08, lz - 1.35, lz + 1.35)
for i in range(3): p = lz - 1.4 + i * .9333; box('movel', 'couro', lx + 1.36, lx + 2.05, .17, .46, p + .01, p + .92, .05, None, 3); box('movel', 'couro', lx + 2.0, lx + 2.35, .17, .9, p + .01, p + .92, .07, None, 3)
for s in (-1, 1): box('movel', 'couro', lx + 1.36, lx + 2.35, .17, .66, lz + s * 1.52 - .11, lz + s * 1.52 + .11, .06, None, 3)
lathe('movel', 'pedra', [(.001, .4), (.46, .4), (.47, .41), (.47, .43), (.46, .44), (.001, .441)], lx + .1, 0, lz, 32, False); lathe('movel', 'latao', [(.25, 0), (.25, .02), (.04, .03), (.04, .4)], lx + .1, 0, lz, 20)
# mesinhas com lanterna
def lantern(x, y, z, s=1): lathe('movel', 'latao', [(.12 * s, 0), (.12 * s, .02 * s), (.02 * s, .025 * s)], x, y, z, 16); arc('movel', 'latao', [(.11 * s, 0), (.12 * s, 0), (.12 * s, .012 * s), (.11 * s, .012 * s)], x, y + .3 * s, z, 0, 360, 24, True); bm = bmesh.new(); [tube(bm, (x + .115 * s * math.cos(a), y, z + .115 * s * math.sin(a)), (x + .115 * s * math.cos(a), y + .31 * s, z + .115 * s * math.sin(a)), .008) for a in (0, 1.57, 3.14, 4.71)]; add(bm, 'movel', 'latao'); lathe('emissor', 'fio', [(.012, .05 * s), (.026, .08 * s), (.026, .18 * s), (.008, .23 * s)], x, y, z, 8)
LANT = [(3.35, .62, 5.6), (lx + .1, .441, lz)]
lathe('movel', 'inox', [(.4, 0), (.4, .56), (.42, .57), (.42, .61), (.4, .62), (.001, .621)], 3.35, 0, 5.6, 36, False)
for p in LANT: lantern(*p)
POTS = [(4.9, 6.9, .42, .5), (10, -11.9, .34, .5), (10.1, 8.6, .36, .55), (10.2, -4.6, .34, .5), (4.6, -12.6, .32, .45), (-5.4, 8.6, .36, .55)]
for x, z, r, h in POTS: lathe('movel', 'preto', [(r * .78, 0), (r * .98, h * .9), (r, h), (r * .9, h), (r * .86, h - .06), (.001, h - .05)], x, 0, z, 28, False); lathe('movel', 'latao', [(r * .99, h * .93), (r * 1.015, h * .93), (r * 1.02, h), (r * .99, h)], x, 0, z, 28, False)

# ---------- luz ----------
def light(kind, p, col, w, size=.1, to=None, spot=60):
  l = bpy.data.lights.new('l', kind); l.color = col; l.energy = w
  if kind == 'AREA': l.size = size
  else: l.shadow_soft_size = size
  if kind == 'SPOT': l.spot_size = rad(spot); l.spot_blend = .8
  o = bpy.data.objects.new('l', l); COL.objects.link(o); o.location = B(*p)
  if to: o.rotation_euler = (B(*to) - B(*p)).to_track_quat('-Z', 'Y').to_euler()
AMB, VERM = (1, .56, .22), (1, .06, .05)
for p in PEND: light('POINT', p, AMB, 80, .05)
for p in LANT: light('POINT', (p[0], p[1] + .15, p[2]), AMB, 26, .04)
for i in range(7):
  for yy in (1.42, 2.04, 2.66, 3.28): light('AREA', (xw + .2, yy, z0 + (z1 - z0) * (i + .5) / 7), AMB, 7, .3, (xw + .2, 0, z0 + (z1 - z0) * (i + .5) / 7))
light('SPOT', (cx, 5.8, cz), (1, .74, .45), 230, .3, (cx, 0, cz), 62); light('POINT', (cx, 1.15, cz), (1, .68, .25), 16, .25)
light('SPOT', (.4, 6.3, 7.4), (1, .74, .45), 210, .3, (.4, 0, 7), 75); light('SPOT', (lx + 1, 5.8, lz), (1, .74, .45), 130, .3, (lx + 1, 0, lz), 60); light('SPOT', (-1.7, 6.2, -8.8), (1, .8, .6), 260, .2, (-1.7, 2.2, -11.9), 40)
light('SPOT', (-1.7, 6.3, -10.2), (1, .85, .65), 320, .3, (-1.7, 4.6, -13.7), 75)
for (x, z), t in zip(SPOTS, ((-3, -5), (-1.6, -6), (-.5, -4), (.6, -5.4))): light('SPOT', (x, H - 1.6, z), VERM, 1000, .1, (t[0], 0, t[1]), 34)
light('POINT', (sx0 + .9, 2.4, -13.2), VERM, 200, .3); light('POINT', (sx1 - .7, 2.4, -13.2), VERM, 200, .3)
light('AREA', (X1 + .6, 3.6, 0), (.24, .38, 1), 560, 9, (0, 1, 0)); light('AREA', (7.5, 3.6, Z0 - .6), (.3, .4, 1), 200, 6, (5, 1, 0))
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (.05, .08, .22, 1); W.node_tree.nodes['Background'].inputs[1].default_value = 1.2

# ---------- junta por grupo e material ----------
S.render.engine = 'CYCLES'; S.cycles.samples = SPP; S.cycles.use_denoising = False; S.cycles.max_bounces = 6; S.cycles.diffuse_bounces = 5; S.cycles.caustics_reflective = False; S.cycles.sample_clamp_indirect = 6
bpy.context.view_layer.update(); joined = {}
for (g, m), os_ in parts.items():
  for o in os_: o.data.transform(o.matrix_world); o.matrix_world = Matrix()
  bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in os_]; bpy.context.view_layer.objects.active = os_[0]
  if len(os_) > 1: bpy.ops.object.join()
  o = bpy.context.view_layer.objects.active; o.name = f'{g}__{m}'; o.data.name = o.name; joined.setdefault(g, []).append(o)
print('triangulos', {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for v in joined.values() for o in v})
if PREVIEW:
  c = bpy.data.cameras.new('c'); c.angle = rad(82); o = bpy.data.objects.new('c', c); COL.objects.link(o); o.location = B(.9, 1.95, 10); o.rotation_euler = (B(1.2, 1.95, 0) - o.location).to_track_quat('-Z', 'Y').to_euler(); S.camera = o; S.cycles.use_denoising = True
  S.render.resolution_x, S.render.resolution_y = 1440, 669; S.view_settings.exposure = float(os.environ.get('EXP', '0')); S.render.filepath = PREVIEW; bpy.ops.render.render(write_still=True); sys.exit()

# ---------- luz pré-calculada: um mapa por grupo, no segundo UV ----------
SIZE = {'piso': 1024, 'arq': 2048, 'movel': 2048}; meta = {}
for g, size in SIZE.items():
  bpy.ops.object.select_all(action='DESELECT'); obs = joined[g]
  for o in obs: u = o.data.uv_layers.new(name='luz'); o.data.uv_layers.active = u; o.select_set(True)
  bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
  bpy.ops.uv.smart_project(angle_limit=rad(66), island_margin=.0008 if g != 'piso' else .002, area_weight=0, scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=2.2 / size, margin_method='FRACTION', rotate=False if g == 'piso' else True); bpy.ops.object.mode_set(mode='OBJECT')
  im = bpy.data.images.new('L' + g, size, size, float_buffer=True, alpha=True); im.generated_color = (0, 0, 0, 0)
  for o in obs:
    for s in o.material_slots: N = s.material.node_tree; t = N.nodes.get('BAKE') or N.nodes.new('ShaderNodeTexImage'); t.name = 'BAKE'; t.image = im; N.nodes.active = t
    # metal não tem luz difusa: no cálculo ele recebe luz como se fosse fosco
  keep = [(m, m.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value) for m in mats.values()]
  for m, _ in keep: m.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = 0
  S.render.bake.margin = 6; S.render.bake.margin_type = 'EXTEND'; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True)
  for m, v in keep: m.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = v
  a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a); np.save(f'{OUT}/luz_{g}.npy', a.reshape(size, size, 4)[::-1].astype(np.float16)); print('luz', g, float(np.percentile(a.reshape(-1, 4)[:, :3], 99)))
bpy.ops.object.select_all(action='DESELECT'); 
for v in joined.values():
  for o in v:
    o.select_set(True)
    if 'uv' in o.data.uv_layers: o.data.uv_layers['uv'].active_render = True
for m in mats.values():
  for n in list(m.node_tree.nodes):
    if n.type == 'TEX_IMAGE': m.node_tree.nodes.remove(n)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/salao.glb', use_selection=True, export_apply=True, export_yup=True, export_tangents=False, export_materials='EXPORT', export_image_format='NONE')
json.dump({'pendentes': PEND, 'lanternas': LANT, 'aneis': RINGS, 'refletores': [[x, H - 1.6, z] for x, z in SPOTS], 'vasos': POTS, 'prateleiras': SH, 'estante': [xw, z0 - .3, z1 + .3]}, open(f'{OUT}/salao.json', 'w'))
