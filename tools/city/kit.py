# Peças básicas para modelar a NeewHonor City no Blender. Coordenadas como no jogo: x direita, y cima, z para quem chega.
# Cada prédio é escrito em coordenadas próprias (fachada em z = 0, olhando para +z) e colocado no mapa com lugar().
import bpy, bmesh, math, json, random, os
from mathutils import Vector, Matrix
from mathutils.geometry import tessellate_polygon
rad = math.radians; B = lambda x, y, z: Vector((x, -z, y))

# ---------- materiais: textura, metros por repetição, cor, aspereza, metal, emissão ----------
MATS = {
  'mosaico': (None, 1, (.33, .31, .29), .5, 0, 0), 'paralelo': ('paralelo', 2.2, None, .5, 0, 0), 'laje': ('laje', 2.4, None, .35, 0, 0), 'taco': ('taco', 2, None, .35, 0, 0), 'deck': ('deck', 1.8, None, .5, 0, 0), 'agua': (None, 1, (.02, .05, .07), .05, 0, 0),
  'reboco': ('reboco', 3, None, .85, 0, 0), 'travertino': ('travertino', 3.4, None, .7, 0, 0), 'concreto': ('concreto2', 3, None, .8, 0, 0), 'barro': ('barro', 2.2, None, .8, 0, 0), 'azulejo': ('azulejo', 1, None, .25, 0, 0),
  'ripa': ('ripa', 2.2, None, .5, 0, 0), 'carvalho': ('carvalho', 1.6, None, .4, 0, 0), 'couro': ('couro', .8, None, .45, 0, 0), 'pedra': ('pedra', 1.7, None, .12, 0, 0), 'telha': ('telha', 2.5, None, .6, 0, 0),
  'preto': (None, 1, (.022, .022, .025), .45, 0, 0), 'grafite': (None, 1, (.05, .05, .057), .6, 0, 0), 'branco': (None, 1, (.74, .71, .66), .55, 0, 0), 'azul': (None, 1, (.03, .1, .33), .5, 0, 0), 'turquesa': (None, 1, (.01, .32, .36), .35, 0, 0), 'lona': (None, 1, (.02, .02, .023), .85, 0, 0), 'terra': (None, 1, (.035, .024, .016), 1, 0, 0), 'creme': (None, 1, (.66, .57, .44), .8, 0, 0), 'vinho': (None, 1, (.3, .015, .025), .8, 0, 0), 'cinza': (None, 1, (.3, .3, .31), .7, 0, 0), 'telao': ('telao', 1, None, .5, 0, 0), 'quarto': ('quarto', 1, None, .5, 0, 0),
  'aco': (None, 1, (.03, .031, .035), .4, .5, 0), 'latao': (None, 1, (.83, .52, .18), .28, 1, 0), 'ouro': (None, 1, (1, .64, .17), .3, 1, 0), 'inox': (None, 1, (.5, .5, .5), .25, 1, 0), 'painel': (None, 1, (.085, .088, .1), .42, .6, 0),
  'vidro': (None, 1, (.9, .95, 1), .02, 0, 0), 'fume': (None, 1, (.2, .2, .22), .02, 0, 0),
  'luz': (None, 1, (1, .56, .2), 1, 0, 9), 'anel': (None, 1, (1, .66, .32), 1, 0, 16), 'fio': (None, 1, (1, .5, .15), 1, 0, 22), 'letra': (None, 1, (1, .84, .6), 1, 0, 3.2), 'letrao': (None, 1, (1, .6, .17), 1, 0, 3.4), 'dourada': (None, 1, (1, .6, .18), 1, 0, 3), 'ciano': (None, 1, (.05, .75, 1), 1, 0, 7), 'rubro': (None, 1, (1, .04, .03), 1, 0, 9), 'lampada': (None, 1, (1, .8, .52), 1, 0, 14),
}
EMI = {'luz', 'anel', 'fio', 'letra', 'letrao', 'dourada', 'ciano', 'rubro', 'lampada'}; METAL = {'latao', 'ouro', 'inox'}; VIDRO = {'vidro', 'fume'}
TOM = {'reboco': (1.55, 1.5, 1.42), 'ripa': (1.7, 1.6, 1.5), 'travertino': (1.15, 1.1, 1.0)}  # cor da textura multiplicada (o jogo usa a mesma tabela)
FORCA = {'AREA': 2.1, 'SPOT': 1.7, 'POINT': 1.5}
class K: pass
k = K(); k.M = Matrix(); k.o = (0, 0, 0, 0); k.zona = 'x'; k.parts = {}; k.info = {'solidos': [], 'pisos': [], 'props': [], 'verde': [], 'halos': [], 'jatos': [], 'interiores': []}; k.mats = {}; k.TEX = k.FONTS = ''; k.emb = None
def inicia(tex, tex2, fonts, emb): bpy.ops.wm.read_factory_settings(use_empty=True); k.TEX, k.TEX2, k.FONTS = tex, tex2, fonts; k.emb = json.load(open(emb))
def lugar(x=0, z=0, yaw=0, y=0): k.o = (x, y, z, yaw); k.M = Matrix.Translation(B(x, y, z)) @ Matrix.Rotation(rad(yaw), 4, 'Z')
def mundo(x, y, z): v = k.M @ B(x, y, z); return [round(v.x, 3), round(v.z, 3), round(-v.y, 3)]
def mat(n):
  if n in k.mats: return k.mats[n]
  tex, sc, col, ro, me, em = MATS[n]; m = bpy.data.materials.new(n); m.use_nodes = True; N = m.node_tree; p = N.nodes['Principled BSDF']; p.inputs['Roughness'].default_value = ro; p.inputs['Metallic'].default_value = me; c = (*(col or (.5, .5, .5)), 1); p.inputs['Base Color'].default_value = c
  if em: p.inputs['Base Color'].default_value = (0, 0, 0, 1); p.inputs['Emission Color'].default_value = c; p.inputs['Emission Strength'].default_value = em
  if n in VIDRO:  # na conta da luz o vidro deixa tudo passar
    t = N.nodes.new('ShaderNodeBsdfTransparent'); t.inputs[0].default_value = (.82, .82, .84, 1) if n == 'vidro' else (.3, .3, .32, 1); N.links.new(t.outputs[0], N.nodes['Material Output'].inputs[0])
  if tex:
    f = f'{k.TEX}/{tex}_cor.webp'; f = f if os.path.exists(f) else f'{k.TEX}/{tex}.webp' if os.path.exists(f'{k.TEX}/{tex}.webp') else f'{k.TEX2}/{tex}_cor.webp'
    t = N.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f, check_existing=True); uv = N.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'uv'; N.links.new(uv.outputs[0], t.inputs[0]); q = N.nodes.new('ShaderNodeVectorMath'); q.operation = 'MULTIPLY'; q.inputs[1].default_value = TOM.get(n, (1, 1, 1)); N.links.new(t.outputs[0], q.inputs[0]); N.links.new(q.outputs[0], p.inputs['Base Color'])
    if n in ('telao', 'quarto'): N.links.new(t.outputs[0], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = 1.6 if n == 'telao' else 1.3
  k.mats[n] = m; return m
def add(bm, m, M=None, smooth=False, uv=True, g=None):
  g = g or ('emissor' if m in EMI else k.zona); l = bm.loops.layers.uv.get('uv') or bm.loops.layers.uv.new('uv'); sc = MATS[m][1]; bm.normal_update()
  for f in bm.faces:
    f.smooth = smooth
    if uv:
      n = f.normal; a = max(range(3), key=lambda i: abs(n[i]))
      for lp in f.loops: c = lp.vert.co; u = ((c.y, c.z), (c.x, c.z), (c.x, c.y))[a]; lp[l].uv = (u[0] / sc, u[1] / sc)
  bm.transform(k.M @ M if M is not None else k.M); me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free(); me.materials.append(mat(m)); o = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(o); k.parts.setdefault((g, m), []).append(o); return o
def vivo(o, deg=40):  # quinas vivas acima do ângulo
  bm = bmesh.new(); bm.from_mesh(o.data)
  for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < rad(deg)
  bm.to_mesh(o.data); bm.free(); return o

# ---------- colisão, piso, objetos repetidos, plantas ----------
def solido(x0, x1, z0, z1, y0=0, y1=3): c = mundo((x0 + x1) / 2, 0, (z0 + z1) / 2); k.info['solidos'].append({'b': [c[0], c[2], round(abs(x1 - x0) / 2, 3), round(abs(z1 - z0) / 2, 3), k.o[3]], 'y': [round(y0 + k.o[1], 3), round(y1 + k.o[1], 3)]})
def redondo(x, z, r, y0=0, y1=3): c = mundo(x, 0, z); k.info['solidos'].append({'c': [c[0], c[2], round(r, 3)], 'y': [round(y0 + k.o[1], 3), round(y1 + k.o[1], 3)]})
def chao(x0, x1, z0, z1, ya, yb=None): c = mundo((x0 + x1) / 2, 0, (z0 + z1) / 2); k.info['pisos'].append([c[0], c[2], round((x1 - x0) / 2, 3), round((z1 - z0) / 2, 3), k.o[3], round(ya + k.o[1], 3), round((ya if yb is None else yb) + k.o[1], 3)])  # ya em z0, yb em z1
def prop(n, x, y, z, yaw=0, s=1): p = mundo(x, y, z); k.info['props'].append([n, *p, round((yaw + k.o[3]) % 360, 1), s])
def verde(t, *a, **o): k.info['verde'].append({'t': t, **o, 'p': [mundo(*q) for q in a]})  # t: palma, ipe, hera, flor, folhas, capim
def halo(x, y, z, s=1, c='q'): k.info['halos'].append([*mundo(x, y, z), s, c])

# ---------- formas ----------
def box(m, x0, x1, y0, y1, z0, z1, bev=0, rot=None, seg=2, solid=False, g=None):
  if solid: solido(x0, x1, z0, z1, y0, y1)
  bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); sx, sy, sz = x1 - x0, y1 - y0, z1 - z0; c = B((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
  for v in bm.verts: v.co = Vector((v.co.x * sx, v.co.y * sz, v.co.z * sy)) + (c if rot is None else Vector())
  if bev: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bev, .45 * min(sx, sy, sz)), segments=seg, affect='EDGES', profile=.6)
  return add(bm, m, None if rot is None else Matrix.Translation(c) @ rot, bool(bev), g=g)
def prisma(m, poly, a, b, eixo='y', furos=(), bev=0, smooth=False, tampas=(True, True)):
  # eixo y: poly em (x, z), de a até b na altura. eixo z: poly em (x, y), de a até b na profundidade. eixo x: poly em (z, y).
  P = {'y': lambda u, v, h: B(u, h, v), 'z': lambda u, v, h: B(u, v, h), 'x': lambda u, v, h: B(h, v, u)}[eixo]; bm = bmesh.new(); sc = MATS[m][1]; l = bm.loops.layers.uv.new('uv'); loops = [list(poly), *[list(f) for f in furos]]
  flat = [Vector((u, v, 0)) for lo in loops for u, v in lo]; tris = tessellate_polygon([[Vector((u, v, 0)) for u, v in lo] for lo in loops])
  for h, on in ((a, tampas[0]), (b, tampas[1])):
    if not on: continue
    vs = [bm.verts.new(P(p.x, p.y, h)) for p in flat]
    for t in tris:
      try: f = bm.faces.new([vs[i] for i in t])
      except ValueError: continue
      for lp in f.loops: i = vs.index(lp.vert); lp[l].uv = (flat[i].x / sc, flat[i].y / sc)
  for lo in loops:
    d = 0; n = len(lo); va = [bm.verts.new(P(u, v, a)) for u, v in lo]; vb = [bm.verts.new(P(u, v, b)) for u, v in lo]
    for i in range(n):
      j = (i + 1) % n; L = math.dist(lo[i], lo[j])
      if L < 1e-5: continue
      f = bm.faces.new((va[i], va[j], vb[j], vb[i]))
      for lp, uv in zip(f.loops, ((d, a), (d + L, a), (d + L, b), (d, b))): lp[l].uv = (uv[0] / sc, uv[1] / sc)
      d += L
  bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
  if bev: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > rad(40)], offset=bev, segments=2, affect='EDGES', profile=.6)
  o = add(bm, m, None, smooth or bool(bev), False); return vivo(o, 35) if smooth or bev else o
def torno(m, prof, x, y, z, seg=20, cap=True, M=None, quina=40):  # prof = [(raio, altura)...] de baixo para cima
  bm = bmesh.new(); l = bm.loops.layers.uv.new('uv'); sc = MATS[m][1]; rings = [[bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), h)) for i in range(seg)] for r, h in prof]; d = [0]; rr = max(p[0] for p in prof) * 2 * math.pi
  for (a, b), (c, e) in zip(prof, prof[1:]): d.append(d[-1] + math.hypot(c - a, e - b))
  for j in range(len(prof) - 1):
    for i in range(seg):
      q = (i + 1) % seg; f = bm.faces.new((rings[j][i], rings[j][q], rings[j + 1][q], rings[j + 1][i]))
      for lp, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))): lp[l].uv = (a / seg * rr / sc, d[b] / sc)
  if cap:
    for j, rv in ((0, True), (len(prof) - 1, False)):
      if prof[j][0] > .002:
        f = bm.faces.new(rings[j][::-1] if rv else rings[j])
        for lp in f.loops: lp[l].uv = (lp.vert.co.x / sc, lp.vert.co.y / sc)
  T = Matrix.Translation(B(x, y, z)); return vivo(add(bm, m, T @ M if M is not None else T, True, False), quina)
def volta(m, prof, cx, y, cz, a0, a1, rx=1, rz=None, passo=6, fecha=False, pontas=True, quina=40, uvn=None, g=None):
  # varre um perfil (afastamento, altura) em volta de uma elipse. Ângulo no plano do jogo: 90 graus aponta para +z (frente).
  rz = rx if rz is None else rz; n = max(1, round(abs(a1 - a0) / passo)); bm = bmesh.new(); l = bm.loops.layers.uv.new('uv'); sc = MATS[m][1]; P = prof + ([prof[0]] if fecha else []); d = [0]; rows = []; full = abs(abs(a1 - a0) - 360) < .01; c = len(prof)
  for (a, b), (e, h) in zip(P, P[1:]): d.append(d[-1] + math.hypot(e - a, h - b))
  for i in range(n + (0 if full else 1)): t = rad(a0 + (a1 - a0) * i / n); rows.append([bm.verts.new(B(cx + (rx + r) * math.cos(t), y + h, cz + (rz + r) * math.sin(t))) for r, h in prof])
  rm = (rx + rz) / 2 + max(p[0] for p in prof)
  for i in range(n):
    p, q = rows[i], rows[(i + 1) % len(rows)]
    for j in range(len(P) - 1):
      f = bm.faces.new((p[j], p[(j + 1) % c], q[(j + 1) % c], q[j]))
      for lp, (u, v) in zip(f.loops, ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))): lp[l].uv = ((1 - u / n) if uvn else rad(abs(a1 - a0) * u / n) * rm / sc, d[v] / d[-1] if uvn else d[v] / sc)
  if fecha and pontas and not full:
    for f in (bm.faces.new(rows[0][::-1]), bm.faces.new(rows[-1])):
      for lp in f.loops: lp[l].uv = (lp.vert.co.x / sc, lp.vert.co.z / sc)
  if fecha: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
  return vivo(add(bm, m, None, True, False, g), quina)
def disco(m, r, x, y, z, seg=48, rz=None, baixo=False):
  rz = rz or r; bm = bmesh.new(); v = [bm.verts.new(B(x + r * math.cos(2 * math.pi * i / seg), y, z - rz * math.sin(2 * math.pi * i / seg))) for i in range(seg)]; bm.faces.new(v[::-1] if baixo else v); return add(bm, m)
def tubo(bm, a, b, r, r2=None):
  a, b = B(*a), B(*b); d = b - a
  if d.length < 1e-4: return
  bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Diagonal((r, r2 or r, d.length, 1)))
def barras(m, segs, r, r2=None, g=None):
  bm = bmesh.new()
  for a, b in segs: tubo(bm, a, b, r, r2)
  return add(bm, m, g=g)
def cano(m, pts, r, seg=8, fecha=False):  # tubo redondo por pontos
  bm = bmesh.new(); P = [B(*p) for p in pts]; rows = []; n = len(P); up = Vector((0, 0, 1))
  for i, p in enumerate(P):
    t = (P[(i + 1) % n] - P[i - 1]) if fecha else P[min(i + 1, n - 1)] - P[max(0, i - 1)]; t.normalize(); u = t.cross(up); u = u.normalized() if u.length > .05 else Vector((1, 0, 0)); w = u.cross(t); rr = r[i] if isinstance(r, (list, tuple)) else r
    rows.append([bm.verts.new(p + (u * math.cos(2 * math.pi * j / seg) + w * math.sin(2 * math.pi * j / seg)) * rr) for j in range(seg)])
  for i in range(n if fecha else n - 1):
    for j in range(seg): bm.faces.new((rows[i][j], rows[i][(j + 1) % seg], rows[(i + 1) % n][(j + 1) % seg], rows[(i + 1) % n][j]))
  bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return add(bm, m, None, True)
def arco(x0, x1, y0, y1, h, n=12):  # contorno de porta ou janela com topo em arco de altura h
  c = (x0 + x1) / 2; w = (x1 - x0) / 2; return [(x0, y0), (x1, y0)] + [(c + w * math.cos(math.pi * i / n), y1 - h + h * math.sin(math.pi * i / n)) for i in range(n + 1)]
def arredonda(x0, x1, z0, z1, r, n=6):  # retângulo de cantos redondos; r = (canto x0z0, x1z0, x1z1, x0z1)
  r = r if isinstance(r, (tuple, list)) else (r,) * 4; out = []
  for (cx, cz, a), q in zip(((x0, z0, 180), (x1, z0, 270), (x1, z1, 0), (x0, z1, 90)), r):
    if q < .01: out.append((cx, cz)); continue
    ox, oz = cx + (q if cx == x0 else -q), cz + (q if cz == z0 else -q); out += [(ox + q * math.cos(rad(a + 90 * i / n)), oz + q * math.sin(rad(a + 90 * i / n))) for i in range(n + 1)]
  return out

# ---------- letras e emblema ----------
def letras(s, fonte, size, depth, bev=0, sp=1.0):
  c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.font = bpy.data.fonts.load(fonte if fonte.startswith('/') else f'{k.FONTS}/{fonte}.ttf', check_existing=True); c.size = size; c.extrude = depth / 2; c.bevel_depth = bev; c.bevel_resolution = 0; c.space_character = sp; c.resolution_u = 3; o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
  bm = bmesh.new(); bm.from_mesh(me); bpy.data.meshes.remove(me)
  for u in list(bm.loops.layers.uv.values()): bm.loops.layers.uv.remove(u)
  return bm
def larg(bm): xs = [v.co.x for v in bm.verts]; return min(xs), max(xs)
def texto(s, m, x, y, z, size, fonte='bc-700', depth=.08, lado=None, estica=1, bev=0, rot=None, sp=1.0):
  # frente das letras em +z. lado: material das laterais (a face da frente acende e a lateral é de metal)
  bm = letras(s, fonte, size, depth, bev, sp); a, b = larg(bm); M = Matrix.Translation(B(x, y, z)) @ (rot or Matrix()) @ Matrix.Rotation(rad(90), 4, 'X') @ Matrix.Diagonal((estica, 1, 1, 1)) @ Matrix.Translation((-(a + b) / 2, 0, 0))
  if lado:
    b2 = bm.copy(); bm.normal_update(); b2.normal_update(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < .9], context='FACES'); bmesh.ops.delete(b2, geom=[f for f in b2.faces if f.normal.z > .9], context='FACES'); add(b2, lado, M)
  add(bm, m, M); return (b - a) * estica
def texto_arco(s, m, cx, y, cz, r, ang, size, fonte='bc-700', depth=.08, lado=None, estica=1, sp=.04, rz=None):
  # letras de pé em volta de um círculo ou elipse, centradas no ângulo ang (graus, 90 = +z), lidas de fora
  rz = rz or r; L = []
  for ch in s:
    if ch == ' ': L.append((None, 0, size * .3)); continue
    bm = letras(ch, fonte, size, depth); a, b = larg(bm); L.append((bm, a, (b - a) * estica))
  tot = sum(w for *_, w in L) + sp * (len(L) - 1); ponto = lambda t: (cx + r * math.cos(t), cz + rz * math.sin(t)); t = rad(ang); rl = math.hypot(r * math.sin(t), rz * math.cos(t)); pos = -tot / 2
  for bm, a, w in L:
    if bm:
      q = t - (pos + w / 2) / rl; px, pz = ponto(q); nx, nz = math.cos(q) / r, math.sin(q) / rz; yaw = math.atan2(nx, nz); M = Matrix.Translation(B(px, y, pz)) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(rad(90), 4, 'X') @ Matrix.Diagonal((estica, 1, 1, 1)) @ Matrix.Translation((-a - w / estica / 2, 0, 0))
      if lado: b2 = bm.copy(); bm.normal_update(); b2.normal_update(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < .9], context='FACES'); bmesh.ops.delete(b2, geom=[f for f in b2.faces if f.normal.z > .9], context='FACES'); add(b2, lado, M)
      add(bm, m, M)
    pos += w + sp
def emblema(x, y, z, h, depth=.12, placa=True, dupla=False, rot=None, g=None):  # o emblema oficial em relevo: placa escura e ouro chanfrado
  T = Matrix.Translation(B(x, y, z)) @ (rot or Matrix())
  def peca(polys, m, d0, d1, bev):
    for p in polys:
      c = bpy.data.curves.new('e', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = max(1e-4, (d1 - d0) / 2 - bev); c.bevel_depth = bev; c.bevel_resolution = 0; c.offset = -bev
      for lo in p:
        s = c.splines.new('POLY'); s.points.add(len(lo) - 1); s.use_cyclic_u = True
        for q, (u, v) in zip(s.points, lo): q.co = (u * h, v * h, 0, 1)
      o = bpy.data.objects.new('e', c); bpy.context.scene.collection.objects.link(o); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); bm = bmesh.new(); bm.from_mesh(me); bpy.data.meshes.remove(me)
      for u in list(bm.loops.layers.uv.values()): bm.loops.layers.uv.remove(u)
      add(bm, m, T @ Matrix.Rotation(rad(90), 4, 'X') @ Matrix.Translation((0, 0, (d0 + d1) / 2)), g=g)
  if placa: peca(k.emb['placa'], 'preto', -depth * .3 if dupla else 0, depth * .3, .004 * h)
  peca(k.emb['ouro'], 'ouro', depth * .2 if not dupla else -depth * .5, depth * .5 if dupla else depth, min(.02 * h, depth * .3))

# ---------- luzes que só existem no cálculo ----------
QUENTE, CIANO, FRIA, RUBRO = (1, .6, .28), (.1, .8, 1), (.5, .6, 1), (1, .07, .05)
def luz(kind, x, y, z, w, cor=QUENTE, tam=.1, para=None, cone=60):
  l = bpy.data.lights.new('l', kind); l.color = cor; l.energy = w * FORCA[kind]
  if kind == 'AREA': l.size = tam
  else: l.shadow_soft_size = tam
  if kind == 'SPOT': l.spot_size = rad(cone); l.spot_blend = .7
  o = bpy.data.objects.new('l', l); bpy.context.scene.collection.objects.link(o); p = k.M @ B(x, y, z); o.location = p
  if para: o.rotation_euler = ((k.M @ B(*para)) - p).to_track_quat('-Z', 'Y').to_euler()
