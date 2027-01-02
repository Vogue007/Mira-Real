# Monta o apartamento da NH Residence no Blender (pip install bpy), calcula duas luzes (pôr do sol e lâmpadas) e exporta. Uso:
#   python3 apartamento.py <pasta com os modelos do Poly Haven em .gltf> <saida> [amostras]
# Coordenadas como no jogo: x direita, y cima, a janela em -z. Paredes, piso, sofá e móveis recebem mapa de luz; plantas e enfeites, luz por vértice.
import bpy, bmesh, sys, math, json, numpy as np
from mathutils import Vector, Matrix
SRC, OUT = sys.argv[1:3]; SPP = int(sys.argv[3]) if len(sys.argv) > 3 else 64; rad = math.radians
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; COL = S.collection; B = lambda x, y, z: Vector((x, -z, y)); mats = {}; MAPA, PONTO = [], []
CORES = {'parede': (.72, .69, .64), 'teto': (.8, .79, .77), 'piso': (.42, .28, .17), 'ripa': (.2, .11, .06), 'sofa': (.55, .5, .44), 'tapete': (.5, .46, .4), 'preto': (.02, .02, .022), 'latao': (.75, .5, .2), 'deck': (.3, .19, .12), 'luz': (1, .62, .28), 'almofada': (.6, .3, .12), 'branco': (.8, .79, .76)}
def mat(n):
  if n not in mats: m = mats[n] = bpy.data.materials.new(n); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*CORES[n], 1); p.inputs['Roughness'].default_value = .7
  return mats[n]
def poe(nome, bm, m, lista=MAPA, liso=False, esc=1.0):
  d = bpy.data.meshes.new(nome); uv = bm.loops.layers.uv.verify()
  for f in bm.faces:  # desenho em metros, pelo lado para o qual a face olha
    n = f.normal; a = max(range(3), key=lambda i: abs(n[i])); f.smooth = liso
    for l in f.loops: c = l.vert.co; l[uv].uv = ((c.x, c.y), (c.x, c.z), (c.y, c.z))[2 - a if a != 1 else 1] if a != 0 else (c.y, c.z)
  bm.to_mesh(d); bm.free(); o = bpy.data.objects.new(nome, d); o.data.materials.append(mat(m)); o['esc'] = esc; COL.objects.link(o); lista.append(o); return o
def caixa(nome, m, x0, x1, y0, y1, z0, z1, r=0, seg=2, lista=MAPA, bm=None, **k):
  b = bm or bmesh.new(); g = bmesh.ops.create_cube(b, size=1)['verts']; bmesh.ops.scale(b, vec=(x1 - x0, z1 - z0, y1 - y0), verts=g); bmesh.ops.translate(b, vec=B((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), verts=g)
  if r: bmesh.ops.bevel(b, geom=list({e for v in g for e in v.link_edges}), offset=r, segments=seg, affect='EDGES', profile=.6)
  return b if bm else poe(nome, b, m, lista, r > .03, **k)
def face(nome, m, pts, **k): b = bmesh.new(); b.faces.new([b.verts.new(B(*p)) for p in pts]); b.normal_update(); return poe(nome, b, m, **k)
W, Z0, Z1, H = 4.5, -3.25, 3.25, 3.0
# ---------- casca: só o lado de dentro ----------
face('piso', 'piso', [(-W, 0, Z1), (W, 0, Z1), (W, 0, Z0), (-W, 0, Z0)], esc=1.5); face('teto', 'teto', [(-W, H, Z0), (W, H, Z0), (W, H, Z1), (-W, H, Z1)], esc=.7)
face('parede_e', 'parede', [(-W, 0, Z1), (-W, 0, Z0), (-W, H, Z0), (-W, H, Z1)]); face('parede_f', 'parede', [(W, 0, Z1), (-W, 0, Z1), (-W, H, Z1), (W, H, Z1)]); face('parede_d', 'parede', [(W, 0, Z0), (W, 0, Z1), (W, H, Z1), (W, H, Z0)])
b = bmesh.new(); [caixa('', '', W - .07, W - .005, .0, H - .12, -1.9 + i * .13, -1.9 + i * .13 + .075, bm=b) for i in range(30)]; poe('ripas', b, 'ripa', esc=.6)
b = bmesh.new(); caixa('', '', -W, W, 0, .05, Z0 - .04, Z0 + .04, bm=b); caixa('', '', -W, W, H - .1, H, Z0 - .05, Z0 + .05, bm=b); [caixa('', '', x - .025, x + .025, .05, H - .1, Z0 - .035, Z0 + .035, bm=b) for x in (-W + .025, -2.25, 0, 2.25, W - .025)]; poe('esquadria', b, 'preto', esc=.3)
b = bmesh.new(); [caixa('', '', *q, bm=b) for q in ((-W, W, 0, .09, Z1 - .025, Z1), (-W, -W + .02, 0, .09, Z0 + .05, Z1))]; poe('rodape', b, 'branco', esc=.3)
caixa('porta', 'ripa', 2.9, 3.85, 0, 2.3, Z1 - .035, Z1 - .002, .004, esc=.6); b = bmesh.new(); [caixa('', '', *q, bm=b) for q in ((2.84, 2.9, 0, 2.36, Z1 - .05, Z1), (3.85, 3.91, 0, 2.36, Z1 - .05, Z1), (2.84, 3.91, 2.3, 2.36, Z1 - .05, Z1), (3.0, 3.03, .95, 1.25, Z1 - .08, Z1 - .05))]; poe('batente', b, 'preto', esc=.3)
# varanda
caixa('varanda', 'deck', -W - .6, W + .6, -.12, -.02, Z0 - 2.0, Z0 - .05, esc=.5); b = bmesh.new(); caixa('', '', -W - .6, W + .6, 1.02, 1.06, Z0 - 1.95, Z0 - 1.9, bm=b); [caixa('', '', x - .02, x + .02, 0, 1.02, Z0 - 1.945, Z0 - 1.905, bm=b) for x in (-5, -3, -1, 1, 3, 5)]; poe('guarda', b, 'preto', esc=.2); caixa('laje_cima', 'teto', -W - .6, W + .6, H, H + .2, Z0 - 2.0, Z0 - .06, esc=.3)
# ---------- sofá em L, com almofadas que cedem ----------
def almofada(junto, x0, x1, y0, y1, z0, z1, r=.07, gordo=.035, vira=None):
  bm = bmesh.new(); g = bmesh.ops.create_cube(bm, size=1)['verts']; es = list({e for v in g for e in v.link_edges}); bmesh.ops.subdivide_edges(bm, edges=es, cuts=5, use_grid_fill=True); g = list(bm.verts); d = (x1 - x0, z1 - z0, y1 - y0); c = B((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
  for v in g:
    p = Vector(v.co) * 2; q = Vector([max(-1, min(1, a)) for a in p]); i = Vector([max(-1 + 2 * r / d[j], min(1 - 2 * r / d[j], q[j])) * d[j] / 2 for j in range(3)]); e = Vector([q[j] * d[j] / 2 for j in range(3)]) - i; w = i + (e.normalized() * r if e.length > 1e-6 else e); k = int(np.argmin(d)); o = [j for j in range(3) if j != k]; w[k] += math.copysign(1, q[k]) * gordo * (1 - q[o[0]] ** 2) * (1 - q[o[1]] ** 2) * (abs(q[k]) > .5); v.co = vira @ (w + c) if vira else w + c
  t = bpy.data.meshes.new('t'); bm.to_mesh(t); bm.free(); junto.from_mesh(t)
b = bmesh.new(); X = -W + .14
caixa('', '', X, X + .98, .1, .27, -1.75, 1.55, .03, bm=b); caixa('', '', X + .98, X + 1.95, .1, .27, .6, 1.55, .03, bm=b); [almofada(b, X + .24, X + 1.0, .26, .45, z, z + 1.02) for z in (-1.5, -.47)]; almofada(b, X + .24, X + 1.96, .26, .45, .57, 1.5); [almofada(b, X + .02, X + .3, .36, .84, z, z + 1.0, .09, .05) for z in (-1.5, -.48, .54)]; almofada(b, X, X + 1.0, .1, .6, -1.78, -1.52, .07, .015); poe('sofa', b, 'sofa', liso=True, esc=1.3)
b = bmesh.new(); [caixa('', '', x - .03, x + .03, 0, .1, z - .03, z + .03, bm=b) for x, z in ((X + .1, -1.6), (X + .88, -1.6), (X + .1, 1.45), (X + 1.85, 1.45), (X + 1.85, .7))]; poe('pes', b, 'preto', lista=PONTO)
b = bmesh.new()
for x, z, g, t in ((X + .42, -1.22, 12, 70), (X + .44, .95, -14, 68)): almofada(b, -.23, .23, -.075, .075, -.23, .23, .05, .06, Matrix.Translation(B(x, .69, z)) @ Matrix.Rotation(rad(g), 4, 'Z') @ Matrix.Rotation(rad(t), 4, 'Y'))
poe('almofadas', b, 'almofada', liso=True, esc=.8); caixa('tapete', 'tapete', -3.3, .5, .002, .016, -1.95, 1.35, .004, esc=.8)
# luminárias: fitas e anel da marca
luzes = []
b = bmesh.new(); caixa('', '', -W + .02, W - .02, H - .035, H - .015, Z1 - .09, Z1 - .05, bm=b); caixa('', '', W - .12, W - .09, H - .1, H - .085, -1.9, 2.0, bm=b); caixa('', '', 4.0, 4.36, .1, .112, -1.15, 1.2, bm=b); luzes.append(poe('fitas', b, 'luz', lista=PONTO))
b = bmesh.new(); n = 72
for r0, r1, y0, y1 in ((.66, .7, 2.28, 2.34),):
  P = [[b.verts.new(B(-1.35 + r * math.cos(i * 2 * math.pi / n), y, -.3 + r * math.sin(i * 2 * math.pi / n))) for r, y in ((r0, y0), (r1, y0), (r1, y1), (r0, y1))] for i in range(n)]; [b.faces.new([P[i][j], P[i][(j + 1) % 4], P[(i + 1) % n][(j + 1) % 4], P[(i + 1) % n][j]]) for i in range(n) for j in range(4)]
bmesh.ops.recalc_face_normals(b, faces=b.faces); luzes.append(poe('anel', b, 'luz', lista=PONTO)); b = bmesh.new(); [caixa('', '', -1.35 + .68 * math.cos(a) - .003, -1.35 + .68 * math.cos(a) + .003, 2.34, H, -.3 + .68 * math.sin(a) - .003, -.3 + .68 * math.sin(a) + .003, bm=b) for a in (.5, 2.6, 4.7)]; poe('fios', b, 'preto', lista=PONTO)
caixa('moldura', 'preto', -W + .002, -W + .035, 1.28, 2.42, -1.06, 1.06, lista=PONTO)  # a imagem do quadro é posta pelo jogo, 1 cm à frente
# ---------- móveis do Poly Haven (CC0) ----------
def movel(k, x, y, z, giro=0, esc=1, so=None, lista=MAPA, faces=0, nome=None, peso=1.0, lata=None):
  a = set(S.objects); bpy.ops.import_scene.gltf(filepath=f'{SRC}/{k}/{k}.gltf'); N = [o for o in S.objects if o not in a]; bpy.context.view_layer.update(); M = [o for o in N if o.type == 'MESH' and (not so or so in o.name)]; cs = [o.matrix_world @ Vector(c) for o in M for c in o.bound_box]; cx, cy = [(min(c[i] for c in cs) + max(c[i] for c in cs)) / 2 for i in (0, 1)]; z0 = min(c.z for c in cs)
  for o in M:
    m = Matrix.Translation(B(x, y, z)) @ Matrix.Rotation(rad(giro), 4, 'Z') @ Matrix.Scale(esc, 4) @ Matrix.Translation((-cx, -cy, -z0)) @ o.matrix_world; o.parent = None; o.data = o.data.copy(); o.data.transform(m); o.matrix_world = Matrix(); o.name = nome or k; o['esc'] = peso; lista.append(o); t = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if faces and t > faces / len(M): bpy.context.view_layer.objects.active = o; q = o.modifiers.new('d', 'DECIMATE'); q.ratio = faces / len(M) / t; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.modifier_apply(modifier='d')
    u = o.data.uv_layers
    while len(u) > 1: u.remove(u[-1])
  for o in N:
    if o not in M: bpy.data.objects.remove(o, do_unlink=True)
movel('modern_coffee_table_01', -1.35, .016, -.3, 0, 1.05, lista=PONTO); movel('mid_century_lounge_chair', .95, .0, -1.75, 118, .98, lista=PONTO); movel('modern_wooden_cabinet', 4.18, 0, .0, -90, 1, faces=9000, lista=PONTO)
movel('ceramic_vase_01', 4.15, .68, -.75, 0, 1.1, lista=PONTO, faces=2400); movel('ceramic_vase_03', 4.2, .68, -.48, 20, .8, lista=PONTO, faces=1600); movel('potted_plant_04', 4.15, .68, .8, 0, 1.2, lista=PONTO, faces=3500); movel('ceramic_vase_03', -1.35, .42, -.5, 0, .6, lista=PONTO, faces=1200)
[movel('modern_ceiling_lamp_01', 4.0, 2.05, z, 0, 1, lista=PONTO, faces=2400) for z in (-.8, .0, .8)]; movel('side_table_01', -3.9, 0, 2.15, 0, 1, peso=.5)
VA = 'pachira_aquatica_01'; movel(VA, -3.75, .42, -2.62, 30, 1.0, so='_d', lista=PONTO, faces=9000, nome='planta_pachira')
b = bmesh.new(); P = [[b.verts.new(B(-3.75 + r * math.cos(i * math.pi / 14), y, -2.62 + r * math.sin(i * math.pi / 14))) for r, y in ((.17, 0), (.25, .43), (.22, .43), (.2, .36), (.001, .36))] for i in range(28)]; [b.faces.new([P[i][j], P[i][j + 1], P[(i + 1) % 28][j + 1], P[(i + 1) % 28][j]]) for i in range(28) for j in range(4)]; bmesh.ops.recalc_face_normals(b, faces=b.faces); poe('planta_pachira_vaso', b, 'preto', lista=PONTO, liso=True)
movel('potted_plant_02', -3.75, 0, -2.6, 0, 1.15, lista=PONTO, faces=12000, nome='planta_folhas'); movel('potted_plant_01', -3.05, 0, -2.85, 40, .62, lista=PONTO, faces=9000, nome='planta_folhas'); print([o.name for o in PONTO], flush=True)
# ---------- mapa de luz ----------
for o in MAPA: o.data.uv_layers.new(name='luz'); o.data.uv_layers.active = o.data.uv_layers['luz']
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in MAPA]; bpy.context.view_layer.objects.active = MAPA[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=rad(60), island_margin=0, area_weight=0, scale_to_bounds=False); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
for o in MAPA:
  u = o.data.uv_layers['luz'].data; a = np.empty(len(u) * 2, np.float32); u.foreach_get('uv', a); u.foreach_set('uv', a * o['esc'])
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=.006, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
SZ = 1024; im = bpy.data.images.new('L', SZ, SZ, float_buffer=True, alpha=True); S.render.engine = 'CYCLES'; S.cycles.samples = SPP; S.cycles.use_denoising = False; S.cycles.max_bounces = 8
for o in MAPA:
  for i, s in enumerate(o.material_slots): s.material = s.material.copy() if s.material.get('b') is None else s.material
  for s in o.material_slots: N = s.material.node_tree; q = N.nodes.new('ShaderNodeTexImage'); q.image = im; N.nodes.active = q; s.material['b'] = 1
for m in bpy.data.materials:
  p = m.node_tree and m.node_tree.nodes.get('Principled BSDF')
  if p: p.inputs['Metallic'].default_value = 0; [m.node_tree.links.remove(l) for l in list(p.inputs['Metallic'].links)]
for o in PONTO: o.data.attributes.new('A', 'FLOAT_COLOR', 'POINT'); o.data.attributes.new('B', 'FLOAT_COLOR', 'POINT')
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']
def lampada(t, x, y, z, e, tam=.1, para=None, cor=(1, .68, .38), sy=None):
  l = bpy.data.lights.new('l', t); l.energy = e; l.color = cor; o = bpy.data.objects.new('l', l); o.location = B(x, y, z); COL.objects.link(o)
  if t == 'AREA': l.size = tam; l.shape = 'RECTANGLE'; l.size_y = sy or tam
  elif t != 'SUN': l.shadow_soft_size = tam
  if para: o.rotation_euler = (B(*para) - o.location).to_track_quat('-Z', 'Y').to_euler()
  return o
sol = [lampada('SUN', 0, 5, -10, 5.5, para=(1.9, 2.2, 0), cor=(1, .55, .27))]; sol[0].data.angle = .03
noite = [lampada('AREA', -1.35, 2.25, -.3, 42, 1.3, (-1.35, 0, -.3)), lampada('AREA', -1.35, 2.38, -.3, 16, 1.3, (-1.35, 3, -.3)), lampada('AREA', 0, 2.9, 3.1, 42, 8.6, (0, 1.2, 3.25), sy=.08), lampada('AREA', 4.3, 2.86, 0, 26, .08, (4.5, 1, 0), sy=3.8), lampada('AREA', 4.0, .09, 0, 7, .3, (4.0, 0, 0), sy=2.2), *[lampada('POINT', 4.0, 2.0, z, 9, .12) for z in (-.8, 0, .8)], lampada('SPOT', -2.9, 2.95, 0, 34, .05, (-4.5, 1.75, 0))]
def assa(nome, grupo):
  for o in sol + noite: o.hide_render = o not in grupo
  bg.inputs[0].default_value = (1, .58, .5, 1) if grupo is sol else (.16, .1, .2, 1); bg.inputs[1].default_value = 1.5 if grupo is sol else .12
  for o in luzes: o.hide_render = True
  bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in MAPA]; bpy.context.view_layer.objects.active = MAPA[0]; S.render.bake.margin = 6; S.render.bake.target = 'IMAGE_TEXTURES'; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True)
  a = np.empty(SZ * SZ * 4, np.float32); im.pixels.foreach_get(a); np.save(f'{OUT}/luz_{nome}.npy', a.reshape(SZ, SZ, 4)[::-1][..., :3]); print(nome, np.percentile(a.reshape(-1, 4)[:, :3], [50, 90, 99]).round(2), flush=True)
  S.render.bake.target = 'VERTEX_COLORS'
  for o in PONTO:
    o.hide_render = False; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; o.data.attributes.active_color = o.data.attributes[nome]
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True)
assa('A', sol); assa('B', noite); info = {}
for o in PONTO:
  n = len(o.data.vertices); v = {}
  for k in 'AB': a = np.empty(n * 4, np.float32); o.data.attributes[k].data.foreach_get('color', a); v[k] = a.reshape(n, 4)[:, :3]
  for k in 'AB': o.data.attributes.remove(o.data.attributes[k]); q = o.data.attributes.new('_LUZ' + k, 'FLOAT_VECTOR', 'POINT'); q.data.foreach_set('vector', np.clip(v[k], 0, 8).ravel())
for o in MAPA:  # volta aos materiais por nome, um por tipo
  for s in o.material_slots:
    q = s.material.node_tree.nodes.active; s.material.node_tree.nodes.remove(q); s.material.name = s.material.name.split('.')[0] + '_L'
for o in sol + noite: bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.export_scene.gltf(filepath=OUT + '/sala.glb', export_attributes=True, export_image_format='WEBP', export_yup=True, export_animations=False, export_apply=False); print('pronto', sum(len(p.vertices) - 2 for o in MAPA + PONTO for p in o.data.polygons), 'triângulos', flush=True)
