# Objetos repetidos da cidade. Uso: python3 objetos.py <tex da city> <tex do club> <fontes> <emblema.json> <modelos baixados> <saida> [feitos|plantas|modelos]
# feitos.glb e plantas.glb são modelados aqui; modelos.glb traz os modelos livres (ver city/CREDITS.md) no tamanho real, de frente para +z.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import kit; kit.EMI.clear(); R = random.uniform
TEX, TEX2, FONTS, EMB, DL, OUT = sys.argv[1:7]; FAZ = sys.argv[7:] or ['feitos', 'plantas', 'modelos']
def exporta(nome, img=False):
  for (g, m), obs in k.parts.items():
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]; len(obs) > 1 and bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = o.data.name = f'{g}__{m}'; print(o.name, sum(len(p.vertices) - 2 for p in o.data.polygons))
  if not img:
    for m in bpy.data.materials: [m.node_tree.nodes.remove(n) for n in list(m.node_tree.nodes) if n.type == 'TEX_IMAGE']
  bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=f'{OUT}/{nome}.glb', use_selection=True, export_apply=True, export_yup=True, export_materials='EXPORT', export_image_format='AUTO' if img else 'NONE', export_vertex_color='NAME' if nome == 'plantas' else 'NONE', export_vertex_color_name='cor', export_animations=False); k.parts.clear()

def feitos():
  inicia(TEX, TEX2, FONTS, EMB); lugar(); k.zona = 'mesa'; torno('pedra', [(.001, .745), (.4, .745), (.4, .715), (.001, .715)], 0, 0, 0, 24, False); torno('ouro', [(.402, .712), (.408, .73), (.402, .748)], 0, 0, 0, 24); torno('aco', [(.24, 0), (.24, .02), (.035, .05), (.03, .7), (.12, .715)], 0, 0, 0, 12)
  k.zona = 'cadeira'; barras('aco', [((s * .2, 0, f), (s * .19, .45, f * .8)) for s in (-1, 1) for f in (.2, -.22)], .028); torno('preto', [(.001, .47), (.2, .47), (.22, .45), (.2, .43), (.001, .43)], 0, 0, 0, 14); volta('preto', [(0, .5), (.03, .86), (0, .88), (-.02, .86), (-.02, .5)], 0, 0, 0, 185, 355, .22, passo=17); volta('ouro', [(.032, .868), (.0, .892), (-.022, .868)], 0, 0, 0, 185, 355, .22, passo=17)
  k.zona = 'banco'
  for i in range(5): box('carvalho', -.95, .95, .43, .47, -.2 + i * .1, -.115 + i * .1, .006, seg=1)
  for i in range(4): box('carvalho', -.95, .95, .55 + i * .1, .635 + i * .1, -.265 - i * .022, -.23 - i * .022, .006, Matrix.Rotation(rad(12), 4, 'X'), 1)
  barras('aco', [q for s in (-.78, .78) for q in (((s, 0, .24), (s, .42, .24)), ((s, 0, -.24), (s, .42, -.2)), ((s, .41, .26), (s, .41, -.24)), ((s, .41, -.21), (s, .93, -.33)), ((s, .66, .24), (s, .66, -.26)), ((s, .42, .24), (s, .66, .24)))], .045)
  k.zona = 'poste'; torno('aco', [(.085, 0), (.085, .68), (.07, .69), (.07, .97), (.088, .98), (.088, 1.03), (.001, 1.04)], 0, 0, 0, 16, False); torno('lampada', [(.066, .7), (.066, .96)], 0, 0, 0, 12); barras('aco', [((.078 * math.cos(a), .68, .078 * math.sin(a)), (.078 * math.cos(a), .98, .078 * math.sin(a))) for a in (.78, 2.36, 3.93, 5.5)], .014); torno('ouro', [(.087, .62), (.09, .65), (.087, .68)], 0, 0, 0, 16)
  k.zona = 'balizador'; box('aco', -.085, .085, 0, 1.14, -.085, .085, .012, seg=1); torno('aco', [(.1, 1.14), (.1, 1.19), (.001, 1.24)], 0, 0, 0, 8, False); [box('lampada', *q) for q in ((-.045, .045, .84, 1.06, .086, .09), (-.045, .045, .84, 1.06, -.09, -.086), (.086, .09, .84, 1.06, -.045, .045), (-.09, -.086, .84, 1.06, -.045, .045))]
  k.zona = 'lanterna'; cano('aco', [(0, .05, 0), (0, .05, .2), (0, .34, .3), (0, .44, .25)], .012, 6); torno('preto', [(.12, .36), (.05, .44), (.02, .47), (.001, .48)], 0, 0, .25, 6, False); torno('preto', [(.001, .0), (.06, .0), (.07, .03), (.07, .04)], 0, 0, .25, 6, False); torno('lampada', [(.055, .06), (.085, .34)], 0, 0, .25, 6, False); barras('preto', [((.075 * math.cos(a), .03, .25 + .075 * math.sin(a)), (.11 * math.cos(a), .36, .25 + .11 * math.sin(a))) for a in [i * math.pi / 3 for i in range(6)]], .01); box('preto', -.04, .04, 0, .26, -.01, .02)
  k.zona = 'poste_barbeiro'; torno('latao', [(.001, 0), (.05, .03), (.11, .1), (.11, .2), (.09, .22)], 0, 0, 0, 20); torno('latao', [(.09, .88), (.11, .9), (.11, 1.0), (.06, 1.07), (.03, 1.1), (.06, 1.15), (.001, 1.22)], 0, 0, 0, 20); box('latao', -.04, .04, .1, .2, -.25, 0); box('latao', -.04, .04, .92, 1.0, -.25, 0)
  bm = bmesh.new(); n = 18; h = 12; l = bm.loops.layers.uv.new('uv')  # listras em espiral: faixas de faces
  for c, mm in ((0, 'branco'), (1, 'vinho'), (2, 'branco'), (3, 'azul')):
    bm = bmesh.new()
    for j in range(h):
      for i in range(16):
        if (i // 2 + j // 1) % 8 // 2 != c: continue
        P = [(i + q + j * 0, j + w) for q, w in ((0, 0), (1, 0), (1, 1), (0, 1))]; vs = [bm.verts.new(B(.088 * math.cos(a / 16 * 2 * math.pi), .22 + .66 * b / h, .088 * math.sin(a / 16 * 2 * math.pi))) for a, b in P]; bm.faces.new(vs)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
      if f.calc_center_median().xy.dot(f.normal.xy) < 0: f.normal_flip()
    add(bm, mm)
  for cor, m in (('preto', 'lona'), ('claro', 'creme')):
    k.zona = 'guardasol_' + cor; barras('aco', [((0, 0, 0), (0, 2.75, 0))], .05); N = 8
    for i in range(N): a, b = [2 * math.pi * q / N for q in (i, i + 1)]; r = 1.42; bm = bmesh.new(); vs = [bm.verts.new(B(*p)) for p in ((0, 2.78, 0), (r * math.cos(a), 2.3, r * math.sin(a)), (r * math.cos(b), 2.3, r * math.sin(b)), (r * 1.01 * math.cos(a), 2.14, r * 1.01 * math.sin(a)), (r * 1.01 * math.cos(b), 2.14, r * 1.01 * math.sin(b)))]; bm.faces.new((vs[0], vs[2], vs[1])); bm.faces.new((vs[1], vs[2], vs[4], vs[3])); bm.faces.new([bm.verts.new(v.co - Vector((0, 0, .012))) for v in (vs[0], vs[1], vs[2])]); add(bm, m)
    barras('carvalho', [((0, 2.74, 0), (1.4 * math.cos(2 * math.pi * i / N), 2.28, 1.4 * math.sin(2 * math.pi * i / N))) for i in range(N)], .025); torno('ouro', [(.03, 2.78), (.03, 2.84), (.001, 2.88)], 0, 0, 0, 8)
  k.zona = 'vela'; torno('ouro', [(.045, 0), (.045, .012), (.001, .013)], 0, 0, 0, 12); torno('dourada', [(.038, .012), (.038, .09), (.001, .085)], 0, 0, 0, 10); torno('ouro', [(.046, .1), (.046, .112)], 0, 0, 0, 12); barras('ouro', [((.045 * math.cos(a), .0, .045 * math.sin(a)), (.045 * math.cos(a), .11, .045 * math.sin(a))) for a in (0, 1.57, 3.14, 4.71)], .006)
  k.zona = 'veleiro'; n = 12; bm = bmesh.new(); rows = []
  for i in range(n + 1): t = i / n; z = -4.5 + 9 * t; b = 1.35 * math.sin(math.pi * min(1, .25 + t * .75)) ** .7; rows.append([bm.verts.new(B(*p)) for p in ((-b, .8 + .2 * t, z), (-b * .6, -.3, z), (b * .6, -.3, z), (b, .8 + .2 * t, z))])
  for p, q in zip(rows, rows[1:]): [bm.faces.new((p[j], p[j + 1], q[j + 1], q[j])) for j in range(3)]; bm.faces.new((p[3], p[0], q[0], q[3]))
  bm.faces.new(rows[0]); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.001); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); add(bm, 'branco', None, True); box('branco', -.7, .7, .9, 1.35, -1.6, 1.4, .1); barras('inox', [((0, .8, .8), (0, 12.5, .8)), ((0, 2, .8), (0, 1.9, -3.6))], .1)
  for P in ([(0, 2.1, .7), (.05, 2.0, -3.6), (0, 12.2, .7)], [(0, 1.2, 4.4), (.12, 1.7, 1.0), (0, 11, .9)]): bm = bmesh.new(); f = bm.faces.new([bm.verts.new(B(*p)) for p in P]); bmesh.ops.solidify(bm, geom=[f], thickness=.03); add(bm, 'creme')
  box('lampada', -.04, .04, 12.5, 12.6, .76, .84)
  k.zona = 'luva'; box('preto', -.2, .2, 0, .02, -.1, .1)
  exporta('feitos')

# ---------- plantas: recortes do desenho folhas.webp dobrados e curvados; cor do vértice = sombra dentro da copa ----------
REG = {'palma': (0, 0, 1024, 256), 'florA': (0, 256, 384, 384), 'florB': (384, 256, 384, 384), 'hera': (768, 256, 256, 512), 'larga': (0, 640, 384, 384), 'fina': (384, 640, 384, 384)}
MATS.update({'folha': (None, 1, (.2, .3, .1), .8, 0, 0), 'tronco': (None, 1, (.12, .09, .07), .9, 0, 0)})
def folha(grade, reg, cor=1.0):  # grade[i][j] = ponto do jogo; i corre em u, j em v (de baixo para cima)
  bm = bmesh.new(); l = bm.loops.layers.uv.new('uv'); cl = bm.loops.layers.float_color.new('cor'); X, Y, W, H = REG[reg]; n, m = len(grade) - 1, len(grade[0]) - 1; V = [[bm.verts.new(B(*p)) for p in c] for c in grade]
  for i in range(n):
    for j in range(m):
      f = bm.faces.new((V[i][j], V[i + 1][j], V[i + 1][j + 1], V[i][j + 1]))
      for lp, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))): lp[l].uv = ((X + 3 + (W - 6) * a / n) / 1024, 1 - (Y + H - 3 - (H - 6) * b / m) / 1024); c = cor(a / n, b / m) if callable(cor) else cor; lp[cl] = (c, c, c, 1)
  return add(bm, 'folha', uv=False)
def tronco(pts, r0, r1, n=7):  # galho afinando
  bm = bmesh.new(); cl = bm.loops.layers.float_color.new('cor'); R_ = []
  for i, p in enumerate(pts):
    d = (Vector(pts[min(i + 1, len(pts) - 1)]) - Vector(pts[max(0, i - 1)])).normalized(); u = d.orthogonal().normalized() if abs(d.y) < .95 else Vector((1, 0, 0)); u = (Vector((1, 0, .01)) - d * d.x).normalized(); w = d.cross(u); r = r0 + (r1 - r0) * i / (len(pts) - 1); R_.append([bm.verts.new(B(*(Vector(p) + (u * math.cos(a) + w * math.sin(a)) * r))) for a in [2 * math.pi * q / n for q in range(n)]])
  for a, b in zip(R_, R_[1:]): [bm.faces.new((a[q], a[(q + 1) % n], b[(q + 1) % n], b[q])) for q in range(n)]
  bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
  for f in bm.faces:
    for lp in f.loops: h = lp.vert.co.z; lp[cl] = (*[min(1, .5 + .12 * h)] * 3, 1)
  add(bm, 'tronco', None, True)
def touca(p, s, reg, dir_, cor):  # um cacho virado para fora da copa
  d = Vector(dir_).normalized(); a = R(0, 6.28); t = d.cross(Vector((0, 1, 0))).normalized() if abs(d.y) < .95 else Vector((1, 0, 0)); b = d.cross(t); u = t * math.cos(a) + b * math.sin(a); v = d.cross(u); P = Vector(p); c = d * .16 * s; folha([[P - u * s / 2 - v * s / 2 - c, P - u * s / 2 + v * s / 2 - c], [P - v * s / 2 + c, P + v * s / 2 + c], [P + u * s / 2 - v * s / 2 - c, P + u * s / 2 + v * s / 2 - c]], reg, cor)
def plantas():
  inicia(TEX, TEX2, FONTS, EMB); lugar(); random.seed(3)
  def coroa(h, n, L, x0=0, z0=0, cai=1.0, larg=.62, base=0):
    for i in range(n):
      a = 2 * math.pi * i / n * 2.39996 * n / (2 * math.pi) % 6.283; e = .95 - 1.25 * i / n + R(-.1, .1); q = L * R(.88, 1.08); g = []; seg = 5; x, y = .05, 0; ang = e
      P = [(x, y)]
      for s in range(seg): ang -= cai * (.18 + .11 * s); x += q / seg * math.cos(ang); y += q / seg * math.sin(ang); P.append((x, y))
      for s, (r, y) in enumerate(P): w = larg * (.55 + .45 * math.sin(math.pi * min(1, (s + .6) / seg))); g.append([(x0 + r * math.cos(a) - w * math.sin(a) * f, h + y - abs(f) * w * .3, z0 + r * math.sin(a) + w * math.cos(a) * f) for f in (-1, 0, 1)])
      sh = .62 + .38 * (1 - i / n); folha(g, 'palma', lambda u, v, sh=sh: sh * (.55 + .45 * u))
  k.zona = 'palma'; tronco([(.0, -.1, 0), (.1, .5, 0), (.22, 2, .02), (.26, 3.6, .05), (.14, 5.2, .06), (0, 6.35, 0)], .2, .11, 8); coroa(6.35, 21, 3.3, larg=.8)
  k.zona = 'ipe'; C = []
  def galho(p, d, L, r, nivel):
    d = d.normalized(); m = p + d * L * .5 + Vector((R(-.1, .1), .02, R(-.1, .1))) * L; q = p + d * L; tronco([p, m, q], r, r * .62, 6 if nivel < 2 else 4)
    if nivel == 3: C.append(q); return
    for i in range(3 if nivel < 2 else 2): a = 2.1 * i + R(0, 1.5) + nivel; galho(q, d * .75 + Vector((math.cos(a) * .8, .12 + R(0, .25), math.sin(a) * .8)), L * R(.66, .8), r * .6, nivel + 1)
  galho(Vector((0, -.1, 0)), Vector((.12, 1, .05)), 1.7, .15, 0); c0 = sum(C, Vector()) / len(C)
  for q in C:
    for i in range(7): p = q + Vector((R(-.62, .62), R(-.35, .45), R(-.62, .62))); d = (p - c0 + Vector((0, .35, 0))); touca(p, R(.95, 1.4), 'florA' if random.random() < .75 else 'florB', d, .55 + .45 * max(0, min(1, (p.y - c0.y) * .6 + .6)))
  k.zona = 'folhas'
  for i in range(7): a = i * 2.4; s = R(.5, .62); d = (math.cos(a), math.sin(a)); t = .1 if i < 4 else .02; folha([[(d[0] * (t + .28 * j) - d[1] * s * (u - .5) , -.06 + s * .95 * (j / 2) ** .8, d[1] * (t + .28 * j) + d[0] * s * (u - .5)) for j in range(3)] for u in (0, .5, 1)], 'larga', lambda u, v: .45 + .55 * v)
  k.zona = 'capim'
  for i in range(6): a = i * 2.4; s = R(.5, .65); d = (math.cos(a), math.sin(a)); folha([[(d[0] * (.04 + .2 * j) - d[1] * s * (u - .5), -.06 + s * (j / 2) ** .8, d[1] * (.04 + .2 * j) + d[0] * s * (u - .5)) for j in range(3)] for u in (0, .5, 1)], 'fina', lambda u, v: .45 + .55 * v)
  k.zona = 'flor'
  for i in range(7): a = i * 2.4; r = .2 if i else 0; touca((r * math.cos(a), .16 + R(0, .2), r * math.sin(a)), R(.42, .55), 'florB' if i % 2 else 'florA', (math.cos(a) * .8, .7, math.sin(a) * .8), .7 + .3 * (i % 2))
  k.zona = 'hera'; folha([[(-.5 * .5, -1, .02), (-.25, -.5, .07), (-.25, 0, .0)], [(0, -1, .1), (0, -.5, .16), (0, 0, .08)], [(.25, -1, .02), (.25, -.5, .07), (.25, 0, 0)]], 'hera', lambda u, v: .6 + .4 * v)
  k.zona = 'mata'; tronco([(0, 0, 0), (.1, 2.2, 0), (0, 4.4, 0)], .2, .1, 5)
  for i in range(46): a = R(0, 6.28); e = R(-.3, 1.5); d = Vector((math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e))); p = Vector((0, 4.6, 0)) + Vector((d.x * 2.1, d.y * 2.0, d.z * 2.1)) * R(.75, 1); touca(p, R(1.5, 2.1), 'larga', d + Vector((0, .3, 0)), .35 + .5 * max(0, d.y * .6 + .4))
  coroa(0, 7, 1, 0, 0) if 0 else None
  exporta('plantas')

# ---------- modelos livres ----------
def traz(f, nome, tam=None, eixo=2, giro=0, tri=None, so=None, tira=(), chao_=True, tex=None):  # tam = medida real no eixo (0 x, 1 y, 2 z do Blender)
  antes = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{DL}/{f}'); novos = [o for o in bpy.data.objects if o not in antes]; ms = []
  for o in novos:
    if o.type != 'MESH' or (so and not any(s in o.name for s in so)) or any(t in o.name or any(t in m.name for m in o.data.materials if m) for t in tira): continue
    ms.append(o)
  for o in ms: M = o.matrix_world.copy(); o.parent = None; o.matrix_world = M; o.modifiers.clear()
  for o in novos:
    if o not in ms: bpy.data.objects.remove(o)
  bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ms]; bpy.context.view_layer.objects.active = ms[0]; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); len(ms) > 1 and bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; return ajusta(o, nome, tam, eixo, giro, tri)
def ajusta(o, nome, tam, eixo, giro, tri):
  me = o.data; me.transform(Matrix.Rotation(rad(giro), 4, 'Z')); c = np.array([v.co for v in me.vertices]); a, b = c.min(0), c.max(0); s = tam / (b[eixo] - a[eixo]) if tam else 1; me.transform(Matrix.Scale(s, 4) @ Matrix.Translation((-(a[0] + b[0]) / 2, -(a[1] + b[1]) / 2, -a[2]))); n = sum(len(p.vertices) - 2 for p in me.polygons)
  if tri and n > tri: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tri / n; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='d')
  o.name = me.name = nome; print(nome, n, '->', sum(len(p.vertices) - 2 for p in me.polygons), np.round((b - a) * s, 2), [m.name for m in me.materials]); return o
def tinta(m, cor, ro, me_=0, tira=True):
  p = m.node_tree.nodes['Principled BSDF']
  for i in ('Base Color', 'Roughness', 'Metallic', 'Normal', 'Alpha') if tira else (): [m.node_tree.links.remove(l) for l in list(p.inputs[i].links)]
  p.inputs['Base Color'].default_value = (*cor, 1); p.inputs['Roughness'].default_value = ro; p.inputs['Metallic'].default_value = me_; p.inputs['Alpha'].default_value = 1; m.surface_render_method = 'DITHERED'
def novo(n, cor, ro, me_=0): m = bpy.data.materials.new(n); m.use_nodes = True; tinta(m, cor, ro, me_); return m
def manequim(f, nome, bone_=False):
  antes = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{DL}/{f}'); novos = [o for o in bpy.data.objects if o not in antes]; arm = next(o for o in novos if o.type == 'ARMATURE'); ms = [o for o in novos if o.type == 'MESH' and len(o.data.vertices) > 300]; arm.animation_data_clear(); P = {b.name.replace(' ', '_'): b for b in arm.pose.bones}
  for b in arm.pose.bones: b.matrix_basis = Matrix()
  bpy.context.view_layer.update()
  for s, sx in (('L', 1), ('R', -1)):  # braços soltos ao lado do corpo
    for n, d in ((f'Bip01_{s}_UpperArm', Vector((.2 * sx, .02, -1))), (f'Bip01_{s}_Forearm', Vector((.1 * sx, -.22, -1)))):
      b = P[n]; ch = P[n.replace('UpperArm', 'Forearm').replace('_Forearm', '_Forearm') if 'Upper' in n else f'Bip01_{s}_Hand']; W = arm.matrix_world; h = W @ b.head; cur = (W @ ch.head - h).normalized(); q = cur.rotation_difference(d.normalized() if (W @ P['Bip01_L_UpperArm'].head).x > 0 else Vector((-d.x, d.y, d.z)).normalized()); M = Matrix.Translation(h) @ q.to_matrix().to_4x4() @ Matrix.Translation(-h) @ W @ b.matrix; b.matrix = W.inverted() @ M; bpy.context.view_layer.update()
  dg = bpy.context.evaluated_depsgraph_get(); out = []
  for o in ms:
    vg = {g.index: g.name.replace(' ', '_') for g in o.vertex_groups}; dom = [vg.get(max(v.groups, key=lambda g: g.weight).group, '') if v.groups else '' for v in o.data.vertices]; me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world); q = bpy.data.objects.new('x', me); bpy.context.scene.collection.objects.link(q); bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
    cab = re.compile('Head|Eye|Jaw|Lip|Mouth|Cheek|Nose|Tongue|Brow|Chin|Nub|Teeth|MasterMouth'); pele = {v.index for v, d in zip(bm.verts, dom) if re.search('Hand|Finger|Neck', d)}; fora = {v.index for v, d in zip(bm.verts, dom) if cab.search(d)}; me.materials.append(BRANCO); ib = len(me.materials) - 1; bm.to_mesh(me) if 0 else None
    for f_ in bm.faces:
      if sum(v.index in pele for v in f_.verts) >= 2: f_.material_index = ib
    top = [v.co.copy() for v in bm.verts if v.index in fora]; bmesh.ops.delete(bm, geom=[f_ for f_ in bm.faces if sum(v.index in fora for v in f_.verts) >= 2], context='FACES'); bm.to_mesh(me); out.append(q); cabeca = top if len(top) > 50 and o is max(ms, key=lambda m: len(m.data.vertices)) else None
    if top: HEAD.setdefault(nome, []).extend(top)
  [bpy.data.objects.remove(o) for o in novos]; c = np.array([tuple(v) for v in HEAD[nome]]); ct = c.mean(0); z1 = c[:, 2].max(); cy = (c[:, 1].min() + c[:, 1].max()) / 2
  bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=12, radius=1)
  for v in bm.verts: t = v.co.z; w = .078 * (1 - .22 * max(0, -t) ** 1.5); v.co = Vector((v.co.x * w, v.co.y * .1 * (1 - .15 * max(0, -t)) - .01 * (1 - t), t * .128))
  bm.transform(Matrix.Translation((0 * ct[0], cy, z1 - .15))); me = bpy.data.meshes.new('h'); bm.to_mesh(me); bm.free(); me.materials.append(BRANCO); [setattr(p, 'use_smooth', True) for p in me.polygons]; h = bpy.data.objects.new('h', me); bpy.context.scene.collection.objects.link(h); out.append(h)
  if bone_: k.zona = 'tmp'; lugar(0, 0); z = z1 - .13; torno('preto', [(.088, 0), (.094, .05), (.078, .1), (.04, .128), (.001, .132)], 0, z, -cy, 16); box('preto', -.075, .075, z, z + .014, -cy + .05, -cy + .18, .006); out += [o for v in k.parts.values() for o in v]; k.parts.clear()
  bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in out]; bpy.context.view_layer.objects.active = out[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; bpy.ops.object.shade_smooth(); ajusta(o, nome, None, 2, 0, 4200)
def modelos():
  global BRANCO, HEAD; inicia(TEX, TEX2, FONTS, EMB); lugar(); BRANCO = novo('gesso', (.78, .75, .7), .45); HEAD = {}
  manequim('dl/rb_male-adult-10.glb', 'manequim_a', True); manequim('dl/rb_male-adult-04.glb', 'manequim_b')
  traz('mod/BarberShopChair_01/BarberShopChair_01.gltf', 'barbeiro', tri=2600); traz('mod/mid_century_lounge_chair/mid_century_lounge_chair.gltf', 'poltrona', tri=2200)
  o = traz('dl/ob_bicycle-467c6873.glb', 'bicicleta', 1.72, 1, 0, 3600); [tinta(m, (.03, .03, .033), .4, .3) for m in o.data.materials]
  traz('dl/ob_motorcycle-helmet-classic-a4d4ef2f.glb', 'capacete', .34, 1, 0, 1100)
  o = traz('dl/ob_motorcycle-custom-bike-jawa-low-poly-13771fe5.glb', 'moto', 2.05, 0, 0, 9000, tira=('hild',)); o.data.transform(Matrix.Rotation(rad(90), 4, 'Z'))
  for m in o.data.materials:
    n = m.name.split('.')[0]; tinta(m, *((.02, .02, .022), .45, 0) if n in ('black_paint', 'black_plastic', 'greu_plastic', 'Material') else ((.65, .65, .65), .25, 1) if n in ('chrome', 'metall', 'diskl') else ((1, .64, .17), .3, 1) if n in ('red_paint', 'gold_paint') else ((.09, .035, .015), .55, 0) if n == 'brown_skin' else ((.03, .03, .035), .22, .4))
  o = traz('dl/ob_fictional-supercar-v12-goblin-0a20e49a.glb', 'carro', 4.55, 1, 0, None, tira=('shadow',)); PRATA = novo('prata', (.55, .56, .58), .28, .85); OURO = novo('ouro_carro', (1, .64, .17), .3, 1); PRETO = novo('faixa', (.015, .015, .017), .3, .2)
  i = next(i for i, m in enumerate(o.data.materials) if 'clearcoat' in m.name); o.data.materials[i] = PRATA; o.data.materials.append(OURO); o.data.materials.append(PRETO); N = len(o.data.materials); bm = bmesh.new(); bm.from_mesh(o.data)
  for x in (-.34, -.28, -.08, .08, .28, .34): bmesh.ops.bisect_plane(bm, geom=list({g for f in bm.faces if f.material_index == i for g in (f, *f.edges, *f.verts)}), plane_co=(x, 0, 0), plane_no=(1, 0, 0))
  for f in bm.faces:
    if f.material_index != i or f.normal.z < .15: continue
    x = abs(f.calc_center_median().x); f.material_index = N - 2 if .28 < x < .34 else N - 1 if .08 < x < .28 else i
  for v in {v for f in bm.faces if f.material_index >= min(i, N - 2) for v in f.verts}: v.co += v.normal * .004  # o brilho fica por cima da lataria
  bm.to_mesh(o.data); bm.free(); g = o.vertex_groups.new(name='livre'); g.add(list({v for p in o.data.polygons if p.material_index not in (i, N - 1, N - 2) for v in p.vertices}), 1, 'REPLACE'); d = o.modifiers.new('d', 'DECIMATE'); d.vertex_group = 'livre'; d.ratio = .42; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='d'); o.vertex_groups.clear(); print('carro', sum(len(p.vertices) - 2 for p in o.data.polygons))
  for n in [n for m in o.data.materials for n in m.node_tree.nodes if n.type == 'TEX_IMAGE']:  # o verde de fábrica vira prata
    im = n.image; q = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(q); q = q.reshape(-1, 4); v = (q[:, 1] > q[:, 0] * 1.25) & (q[:, 1] > q[:, 2] * 1.25) & (q[:, 1] > .12); q[v, :3] = (q[v, 1:2] * .9 + .25); v = (q[:, 0] > q[:, 1] * 1.6) & (q[:, 0] > .2); q[v, :3] = .04; im.pixels.foreach_set(q.ravel()); im.update(); im.pack()
  o.data.transform(Matrix.Rotation(math.pi, 4, 'Z')); hit = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); z = .42; ok, p, *_ = o.ray_cast(Vector((0, 4, z)), Vector((0, -1, 0))); print('placa', ok, p); k.zona = 'carro'; box('preto', -.24, .24, z - .13, z + .15, -p.y - .03, -p.y + .01, .01); emblema(0, z + .01, -p.y - .035, .2, .01, False, rot=Matrix.Rotation(math.pi, 4, 'Z'))
  for m in o.data.materials:
    if 'glass' in m.name: tinta(m, (.01, .01, .012), .06, .2)
    if 'tire' in m.name: tinta(m, (.015, .015, .015), .8)
  for n, c in (('m006_body', .4), ('Standardmaterial', .28)):
    for t in [t for m in bpy.data.materials if m.name.startswith(n) for t in m.node_tree.nodes if t.type == 'TEX_IMAGE' and any(l.to_socket.name == 'Base Color' for l in t.outputs[0].links)]: im = t.image; q = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(q); q = q.reshape(-1, 4); q[:, :3] = q[:, :3].mean(1, keepdims=True) * c; im.pixels.foreach_set(q.ravel()); im.update(); im.pack()
  exporta('modelos', True)
import re, numpy as np
for f in FAZ: globals()[f]()
