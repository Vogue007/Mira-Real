# Modela, calcula a luz e exporta a cidade. Uso: python3 montar.py <tex da city> <tex do club> <fontes> <emblema.json> <ceu_linear.npy> <saida> [amostras]
# PREVIA=arquivo.png CAM=x,y,z,alvox,y,z[,angulo] faz só uma foto. ZONAS=lojas,praca monta só parte.
import sys, os, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, kit, cidade; from kit import *
TEX, TEX2, FONTS, EMB, CEU, OUT = sys.argv[1:7]; SPP = int(sys.argv[7]) if len(sys.argv) > 7 else 48; random.seed(8); t0 = time.time(); inicia(TEX, TEX2, FONTS, EMB); S = bpy.context.scene; so = os.environ.get('ZONAS'); cidade.tudo(so and so.split(','))
# céu como fonte de luz: sol a 24 graus para a direita do norte
h = np.load(CEU)[::4, ::4]; H, W = h.shape[0], h.shape[1]; full = np.concatenate([h, np.full((W // 2 - H, W, 3), (.1, .07, .12), np.float32)]); full = np.roll(full, int(W * (.25 + 24 / 360)), 1); im = bpy.data.images.new('ceu', W, W // 2, float_buffer=True); im.pixels.foreach_set(np.concatenate([full, np.ones((*full.shape[:2], 1), np.float32)], -1)[::-1].astype(np.float32).ravel())
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; N = w.node_tree; e = N.nodes.new('ShaderNodeTexEnvironment'); e.image = im; N.links.new(e.outputs[0], N.nodes['Background'].inputs[0]); N.nodes['Background'].inputs[1].default_value = float(os.environ.get('CEUF', .6))
S.render.engine = 'CYCLES'; S.cycles.samples = SPP; S.cycles.max_bounces = 6; S.cycles.diffuse_bounces = 4; S.cycles.transparent_max_bounces = 12; S.cycles.caustics_reflective = False; S.cycles.sample_clamp_indirect = 5; bpy.context.view_layer.update(); juntos = {}
for (g, m), obs in kit.k.parts.items():
  bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]
  if len(obs) > 1: bpy.ops.object.join()
  o = bpy.context.view_layer.objects.active; o.name = o.data.name = f'{g}__{m}'; juntos.setdefault(g, []).append(o)
tri = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for v in juntos.values() for o in v}; zs = {}
for a, b in tri.items(): zs[a.split('__')[0]] = zs.get(a.split('__')[0], 0) + b
print('triangulos', sum(tri.values()), zs, 'pecas', len(tri), 'maiores', sorted(tri.items(), key=lambda q: -q[1])[:14], f'{time.time() - t0:.0f}s')
json.dump(kit.k.info, open(f'{OUT}/cidade.json', 'w'), separators=(',', ':'))
# silhuetas dos objetos repetidos: só para a sombra de contato, não vão para o jogo
import mathutils
def proxy(x, y, z, sx, sy, sz, yaw=0, r=False):
  bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=.5) if r == 2 else bmesh.ops.create_cone(bm, segments=10, radius1=.5, radius2=.5, depth=1, cap_ends=True) if r else bmesh.ops.create_cube(bm, size=1); bm.transform(Matrix.Translation(B(x, y, z)) @ Matrix.Rotation(rad(yaw), 4, 'Z') @ Matrix.Diagonal((sx, sz, sy, 1))); me = bpy.data.meshes.new('px'); bm.to_mesh(me); bm.free(); me.materials.append(kit.mat('cinza')); o = bpy.data.objects.new('proxy', me); S.collection.objects.link(o)
for n, x, y, z, yaw, s in kit.k.info['props']:
  if n == 'mesa': proxy(x, y + .72, z, .8, .05, .8, 0, True); proxy(x, y + .36, z, .08, .72, .08, 0, True)
  elif n == 'cadeira': proxy(x, y + .45, z, .42, .05, .42, yaw); proxy(x - .2 * math.sin(rad(yaw)), y + .7, z - .2 * math.cos(rad(yaw)), .42, .4, .04, yaw)
  elif n == 'banco': proxy(x, y + .44, z, 1.9, .06, .5, yaw); proxy(x - .25 * math.sin(rad(yaw)), y + .7, z - .25 * math.cos(rad(yaw)), 1.9, .4, .05, yaw)
  elif n.startswith('guardasol'): proxy(x, y + 2.5, z, 2.6, .1, 2.6, 0, True)
  elif n.startswith('manequim'): proxy(x, y + .45, z, .3, .9, .2, yaw, True); proxy(x, y + 1.2, z, .42, .6, .26, yaw, True)
  elif n in ('barbeiro', 'poltrona'): proxy(x, y + .5, z, .6, .2, .8, yaw); proxy(x, y + .1, z, .5, .1, .5, 0, True)
  elif n == 'maca': proxy(x, y + .5, z, .6, .25, 1.5, yaw); proxy(x, y + .05, z, .7, .1, .7, 0, True)
  elif n == 'iate': proxy(x, y + 1.5, z, 4, 2.4, 14, yaw); proxy(x, y + 3.6, z, 3, 1.8, 7, yaw)
  elif n == 'carro': proxy(x, y + .5, z, 1.85, .6, 4.5, yaw); proxy(x, y + .95, z, 1.4, .4, 2.2, yaw)
  elif n == 'moto': proxy(x, y + .55, z, .35, .6, 1.9, yaw)
  elif n in ('poste', 'balizador'): proxy(x, y + .5, z, .16, 1, .16, 0, True)
for v in kit.k.info['verde']:
  if len(v['p']) > 1: continue
  (x, y, z), s = v['p'][0], v.get('s', 1)
  if v['t'] == 'palma': proxy(x, y + 3.2 * s, z, .3, 6.4 * s, .3, 0, True); [proxy(x + math.cos(a) * 1.2 * s, y + 6.3 * s, z + math.sin(a) * 1.2 * s, 2.2 * s, .05, .4, -math.degrees(a)) for a in range(6)]
  elif v['t'] == 'ipe': proxy(x, y + 1.2, z, .3, 2.6, .3, 0, True); [proxy(x + math.cos(a * 1.3) * 1.2 * s, y + (3.3 + .5 * (a % 2)) * s, z + math.sin(a * 1.3) * 1.2 * s, 1.5 * s, 1 * s, 1.5 * s, 0, 2) for a in range(5)]
  elif v['t'] in ('folhas', 'flor'): proxy(x, y + .28 * s, z, .42 * s, .4 * s, .42 * s, 0, 2)
if os.environ.get('PREVIA'):
  c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); S.collection.objects.link(o); S.camera = o; S.cycles.use_denoising = True; S.render.resolution_x, S.render.resolution_y = 1200, 675; S.view_settings.view_transform = 'AgX'; S.view_settings.exposure = float(os.environ.get('EXP', .6))
  for i, cam in enumerate(os.environ['CAM'].split(';')): q = [float(v) for v in cam.split(',')]; c.angle = rad(q[6] if len(q) > 6 else 65); o.location = B(*q[:3]); o.rotation_euler = (B(*q[3:6]) - o.location).to_track_quat('-Z', 'Y').to_euler(); S.render.filepath = os.environ['PREVIA'].replace('.png', f'{i}.png'); bpy.ops.render.render(write_still=True)
  sys.exit()

# sondas: quanta luz chega em cada objeto repetido, planta e ponto da calçada (ilumina cadeiras, palmeiras e pessoas no jogo)
I = kit.k.info; P = []; meio = {'palma': 3.5, 'ipe': 3.2, 'mata': 4.5}
for n, x, y, z, yaw, s in I['props']: P.append((x, y + {'guardasol_preto': 2.0, 'guardasol_claro': 2.0, 'balizador': 1.5, 'poste': 1.3, 'mesa': 1.0, 'cadeira': 1.05, 'banco': 1.1, 'vela': .3, 'carro': 1.35, 'moto': 1.3}.get(n, .9 if n.startswith('man') else .5), z))
for v in I['verde']:
  a = v['p'][0]; b = v['p'][-1]; h = meio.get(v['t'], .75) * v.get('s', 1); P.append((a[0] + (.5 if v['t'] == 'palma' else 0), a[1] + h, a[2]) if len(v['p']) == 1 else ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - v.get('cai', 1) * .4, (a[2] + b[2]) / 2))
GR = dict(x0=-58, z0=-44, passo=2, nx=57, nz=46, y=1.45); P += [(GR['x0'] + i * 2, GR['y'], GR['z0'] + j * 2) for j in range(GR['nz']) for i in range(GR['nx'])]
bm = bmesh.new(); l = bm.loops.layers.uv.new('luz'); L = 144; q = 0
for x, y, z in P:
  c = B(x, y, z)
  for d in ((0, 0, 1), (1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0)):
    d = Vector(d); u = d.orthogonal().normalized() * .03; w = d.cross(u); f = bm.faces.new([bm.verts.new(c + d * .05 + a_ * u + b_ * w) for a_, b_ in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    for lp, (a_, b_) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): lp[l].uv = ((q % L + a_) / L, (q // L + b_) / L)
    q += 1
me = bpy.data.meshes.new('sonda'); bm.to_mesh(me); bm.free(); me.materials.append(kit.mat('cinza')); o = bpy.data.objects.new('sonda', me); S.collection.objects.link(o); o['zona'] = 'sonda'; o.hide_render = True; assert q < L * L, q
json.dump({'pontos': len(P), 'props': len(I['props']), 'verde': len(I['verde']), 'grade': GR, 'L': L}, open(f'{OUT}/sondas.json', 'w'))
# segundo UV por zona, um desenho só com todas as peças da zona
SIZE = {'chao': 2048, 'fonte': 512, 'praca': 1024, 'lojas': 1536, 'arena': 1536, 'club': 1280, 'leste': 1280, 'orlap': 1536, 'avatar': 1024, 'oeste': 768, 'orla': 768}
for g, size in SIZE.items():
  obs = juntos.get(g)
  if not obs: continue
  bpy.ops.object.select_all(action='DESELECT')
  for o in obs: u = o.data.uv_layers.new(name='luz'); o.data.uv_layers.active = u; o.select_set(True); o['zona'] = g
  if g == 'chao':  # visto de cima: x de -60 a 56, z de -56 a 60
    for o in obs:
      me = o.data; u = me.uv_layers['luz'].data
      for lp in me.loops: c = o.matrix_world @ me.vertices[lp.vertex_index].co; u[lp.index].uv = ((c.x + 60) / 116, (c.y + 60) / 116)
    continue
  bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=rad(66), island_margin=.0006, area_weight=0, scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=2.0 / size, margin_method='FRACTION', rotate=True, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
SIZE['sonda'] = 576; json.dump(SIZE, open(f'{OUT}/tamanhos.json', 'w')); bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/cidade.blend'); print(f'blend {time.time() - t0:.0f}s')
bpy.ops.object.select_all(action='DESELECT')
for v in juntos.values():
  for o in v: o.select_set(True); o.data.uv_layers['uv'].active_render = True
for m in bpy.data.materials:
  for n in list(m.node_tree.nodes):
    if n.type == 'TEX_IMAGE': m.node_tree.nodes.remove(n)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/cidade.glb', use_selection=True, export_apply=True, export_yup=True, export_tangents=False, export_materials='EXPORT', export_image_format='NONE'); print(f'glb {time.time() - t0:.0f}s')
