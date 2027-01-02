# Fachada da NH Store com as peças de verdade nos dois manequins. Uso: python3 -I fachada.py <pasta bruta dos glb> <saida.png> [amostras] [largura] [altura]
import bpy, sys, os, math, glob; from mathutils import Vector, Quaternion, Matrix
BR, OUT = sys.argv[1:3]; SP, RW, RH = [int(x) for x in (sys.argv[3:6] + ['96', '1600', '900'][len(sys.argv[3:6]):])]; R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; C = sc.collection
def mat(n, cor, rough=.6, metal=0, emit=0, alpha=1, trans=0):
  m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*cor, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
  if emit: b.inputs['Emission Color'].default_value = (*cor, 1); b.inputs['Emission Strength'].default_value = emit
  if trans: b.inputs['Transmission Weight'].default_value = trans; b.inputs['IOR'].default_value = 1.0 + .08
  return m
PRETO = mat('preto', (.012, .012, .013), .55); LONA = mat('lona', (.016, .016, .017), .85); MAD = mat('madeira', (.035, .022, .014), .5); OURO = mat('ouro', (.83, .56, .2), .28, 1); LED = mat('led', (1, .58, .22), .5, 0, 14); PEDRA = mat('pedra', (.10, .085, .07), .35); PISO = mat('piso', (.05, .04, .033), .18); BONECO = mat('boneco', (.82, .80, .77), .35)
def noise(m, esc, a, b, bump=.1):
  t = m.node_tree; n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = esc; n.inputs['Detail'].default_value = 6; co = t.nodes.new('ShaderNodeTexCoord'); t.links.new(co.outputs['Object'], n.inputs['Vector']); r = t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = (*a, 1); r.color_ramp.elements[1].color = (*b, 1); r.color_ramp.elements[0].position = .35; r.color_ramp.elements[1].position = .68; B = t.nodes['Principled BSDF']; t.links.new(n.outputs['Fac'], r.inputs['Fac']); t.links.new(r.outputs['Color'], B.inputs['Base Color']); u = t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = bump; t.links.new(n.outputs['Fac'], u.inputs['Height']); t.links.new(u.outputs['Normal'], B.inputs['Normal'])
noise(MAD, 5, (.014, .009, .006), (.06, .036, .02)); noise(PEDRA, 9, (.05, .04, .032), (.17, .14, .11)); noise(LONA, 220, (.010, .010, .011), (.024, .024, .025), .25)
def add(n, V, F, m): me = bpy.data.meshes.new(n); me.from_pydata(V, [], F); me.materials.append(m); o = bpy.data.objects.new(n, me); C.objects.link(o); return o
def cubo(n, x0, x1, y0, y1, z0, z1, m, b=.006): o = add(n, [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m); x = o.modifiers.new('b', 'BEVEL'); x.width = b; x.segments = 2; return o
# calçada portuguesa com ondas
cal = add('calcada', [(-9, -9, 0), (9, -9, 0), (9, 0, 0), (-9, 0, 0)], [(0, 1, 2, 3)], mat('calcada', (.5, .5, .5), .45)); t = cal.data.materials[0].node_tree; B = t.nodes['Principled BSDF']; co = t.nodes.new('ShaderNodeTexCoord'); v = t.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 17; v.feature = 'DISTANCE_TO_EDGE'; w = t.nodes.new('ShaderNodeTexWave'); w.wave_profile = 'SIN'; w.bands_direction = 'Y'; w.inputs['Scale'].default_value = .30
sep = t.nodes.new('ShaderNodeSeparateXYZ'); sn = t.nodes.new('ShaderNodeMath'); sn.operation = 'MULTIPLY'; sn.inputs[1].default_value = 1.9; s2 = t.nodes.new('ShaderNodeMath'); s2.operation = 'SINE'; s3 = t.nodes.new('ShaderNodeMath'); s3.operation = 'MULTIPLY_ADD'; s3.inputs[1].default_value = .42; cb = t.nodes.new('ShaderNodeCombineXYZ'); L = t.links; L.new(co.outputs['Object'], sep.inputs[0]); L.new(sep.outputs['X'], sn.inputs[0]); L.new(sn.outputs[0], s2.inputs[0]); L.new(s2.outputs[0], s3.inputs[0]); L.new(sep.outputs['Y'], s3.inputs[2]); L.new(s3.outputs[0], cb.inputs['Y']); L.new(cb.outputs[0], w.inputs['Vector'])
r1 = t.nodes.new('ShaderNodeValToRGB'); r1.color_ramp.interpolation = 'CONSTANT'; r1.color_ramp.elements[0].color = (.018, .017, .017, 1); r1.color_ramp.elements[1].color = (.46, .42, .36, 1); r1.color_ramp.elements[1].position = .5; L.new(w.outputs['Fac'], r1.inputs[0]); r2 = t.nodes.new('ShaderNodeValToRGB'); r2.color_ramp.elements[1].position = .07; L.new(v.outputs['Distance'], r2.inputs[0]); mx = t.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = .85; L.new(r1.outputs[0], mx.inputs['A']); L.new(r2.outputs[0], mx.inputs['B']); L.new(mx.outputs['Result'], B.inputs['Base Color']); L.new(co.outputs['Object'], v.inputs['Vector']); bp = t.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .5; bp.inputs['Distance'].default_value = .02; L.new(r2.outputs[0], bp.inputs['Height']); L.new(bp.outputs[0], B.inputs['Normal'])
# loja: y cresce para dentro; vitrine em y=0
W = 3.0; H = 2.75
cubo('piso', -W, W, 0, 3.6, -.1, .04, PISO); cubo('fundo', -W, W, 3.5, 3.6, 0, 3.4, MAD); cubo('ladoE', -W - .1, -W, 0, 3.6, 0, 3.4, MAD); cubo('ladoD', W, W + .1, 0, 3.6, 0, 3.4, MAD); cubo('teto', -W, W, 0, 3.6, H + .25, H + .35, PRETO)
for i in range(15): x = -W + .2 + i * .4; cubo('ripa', x, x + .05, 3.44, 3.5, 0, 3.2, MAD)
cubo('pilE', -W - .45, -W, -.12, .15, 0, 4.3, PEDRA); cubo('pilD', W, W + .45, -.12, .15, 0, 4.3, PEDRA); cubo('testa', -W - .45, W + .45, -.1, .2, H, 4.35, PEDRA); cubo('muroE', -9, -W - .45, 0, .3, 0, 5, PEDRA); cubo('muroD', W + .45, 9, 0, .3, 0, 5, PEDRA)
for x in (-W + .03, -1.0, 1.0, W - .03): cubo('caixilho', x - .03, x + .03, -.03, .03, .04, H, PRETO)
cubo('trilhoA', -W, W, -.03, .03, H - .07, H, PRETO); cubo('trilhoB', -W, W, -.03, .03, .04, .10, PRETO)
# toldo
a0, a1, z0, z1, d = -W - .35, W + .35, 2.72, 4.0, 1.15
add('toldo', [(a0, -.1, z1), (a1, -.1, z1), (a1, -d, z0), (a0, -d, z0), (a1, -d, z0 - .2), (a0, -d, z0 - .2), (a0, -.1, z0 - .2), (a1, -.1, z0 - .2)], [(0, 3, 2, 1), (3, 5, 4, 2), (0, 6, 5, 3), (1, 2, 4, 7)], LONA); cubo('filete', a0, a1, -d - .008, -d, z0 - .012, z0, LED, .001); cubo('filete2', a0, a1, -.12, -.1, z1, z1 + .015, OURO, .001)
inc = math.atan2(z1 - z0, d - .1); N = Vector((0, -math.sin(inc), math.cos(inc))); up = Vector((0, math.cos(inc), math.sin(inc))); mid = Vector((0, -(d + .1) / 2, (z0 + z1) / 2)); rot = Matrix((Vector((1, 0, 0)), up, N)).transposed().to_4x4()
f = bpy.data.curves.new('nome', 'FONT'); f.body = 'NH STORE'; f.font = bpy.data.fonts.load(os.path.abspath(R + '/assets/bc-700.ttf')); f.size = 1.0; f.extrude = .035; f.bevel_depth = .008; f.align_y = 'CENTER'; o = bpy.data.objects.new('nome', f); f.materials.append(mat('letra', (.95, .66, .27), .35, .7, .35)); C.objects.link(o); o.matrix_world = Matrix.Translation(mid + N * .05 + Vector((-.95, 0, 0))) @ rot
def emblema(tam, M, forca=.0):
  m = mat('emblema', (1, 1, 1), .35, .6); t = m.node_tree; i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.abspath(R + '/club/assets/emblema.webp')); B = t.nodes['Principled BSDF']; t.links.new(i.outputs['Color'], B.inputs['Base Color']); t.links.new(i.outputs['Alpha'], B.inputs['Alpha'])
  if forca: t.links.new(i.outputs['Color'], B.inputs['Emission Color']); B.inputs['Emission Strength'].default_value = forca
  h = tam / 2; o = add('emblema', [(-h, -h, 0), (h, -h, 0), (h, h, 0), (-h, h, 0)], [(0, 1, 2, 3)], m); u = o.data.uv_layers.new(); [setattr(u.data[k], 'uv', c) for k, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1)))]; o.matrix_world = M; return o
emblema(1.15, Matrix.Translation(mid + N * .04 + Vector((-1.75, 0, 0))) @ rot, .35); emblema(.72, Matrix.Translation((.5, 3.40, 2.12)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), 1.2)
# luz quente em faixas, anel e araras
for x0, x1, y, z in ((-W, W, 3.38, 2.55), (-W, W, 3.38, .42), (-2.85, -.75, 3.2, 1.72), (.75, 2.85, 3.2, 1.72)): cubo('led', x0 + .1, x1 - .1, y, y + .03, z, z + .025, LED, .001)
bpy.ops.mesh.primitive_torus_add(location=(-1.6, 1.7, 2.62), major_radius=.72, minor_radius=.022, major_segments=64); bpy.context.object.data.materials.append(LED)
def glbs(nomes, pos, giro, sexo='m', boneco=True, cabide=False, esc=1):
  antes = set(bpy.data.objects); raiz = bpy.data.objects.new('raiz', None); C.objects.link(raiz)
  for n in ([f'corpo.{sexo}'] if boneco else []) + [f'{x}.{sexo}' for x in nomes]:
    bpy.ops.import_scene.gltf(filepath=f'{BR}/{n}.glb')
  novos = [o for o in bpy.data.objects if o not in antes and o != raiz]
  for o in novos:
    if o.type == 'ARMATURE':
      for b in o.pose.bones:
        s = 1 if 'Left' in b.name else -1; g = None
        if b.name.endswith(('LeftArm', 'RightArm')): g = Matrix.Rotation(s * math.radians(27), 4, 'Y')
        if b.name.endswith(('LeftForeArm', 'RightForeArm')): g = Matrix.Rotation(s * math.radians(6), 4, 'Y') @ Matrix.Rotation(math.radians(4), 4, 'X')
        if g: M = b.bone.matrix_local; h = M.to_translation(); b.matrix_basis = M.inverted() @ (Matrix.Translation(h) @ g @ Matrix.Translation(-h)) @ M
    if o.type == 'MESH' and boneco:
      base = o.name.split('.')[0]
      if base in ('eyes', 'eyebrows', 'eyelashes', 'hair'): bpy.data.objects.remove(o); continue
      if base == 'corpo': o.data.materials.clear(); o.data.materials.append(BONECO)
  for o in novos:
    try:
      if o.parent is None: o.parent = raiz
    except ReferenceError: pass
  raiz.location = pos; raiz.rotation_euler = (0, 0, giro); raiz.scale = (esc,) * 3; return raiz
def pedestal(x, y): cubo('pedestal', x - .5, x + .5, y - .42, y + .42, .04, .36, PEDRA, .012); cubo('ledp', x - .49, x + .49, y - .43, y - .415, .05, .07, LED, .001)
pedestal(-2.0, .95); pedestal(.05 - .1, 1.0); pedestal(2.0, .95)
glbs(['jaqueta-corrida-vermelha', 'calca-de-pista', 'tenis-vermelho'], (-2.0, .95, .375), -.12); glbs(['jaqueta-grafite-nh', 'calca-cargo-preta', 'tenis-dourado'], (-.05, 1.0, .375), .06); glbs(['camisa-linho-branca', 'bermuda-verde', 'tenis-nautico'], (2.0, .95, .375), .2, 'f')
for lado in (-1.8, 1.8):
  cubo('arara', lado - .95, lado + .95, 3.0, 3.03, 1.62, 1.65, OURO, .002); [cubo('pe', lado + k * .95 - .012, lado + k * .95 + .012, 3.0, 3.03, .04, 1.65, OURO, .002) for k in (-1, 1)]
k = 0
for lado in (-1.8, 1.8):
  for i, n in enumerate(['jaqueta-corrida-vermelha', 'jaqueta-grafite-nh', 'moletom-areia', 'camiseta-oversized-preta', 'camisa-linho-branca', 'jaqueta-grafite-nh', 'moletom-areia']): glbs([n], (lado - .78 + i * .26, 3.0, .12), math.pi / 2 - .25, 'm', False)
for i, n in enumerate(['tenis-dourado', 'tenis-vermelho', 'tenis-nautico']): glbs([n], (-.62 + i * .62, 3.1, .5), .5, 'm', False, esc=.95)
cubo('prateleira', -.95, .95, 2.95, 3.35, .44, .48, MAD)
def area(p, alvo, tam, f, cor): l = bpy.data.lights.new('a', 'AREA'); l.size = tam; l.energy = f; l.color = cor; o = bpy.data.objects.new('a', l); o.location = p; o.rotation_euler = (Vector(alvo) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); C.objects.link(o)
for x in (-2.0, -.05, 2.0): area((x - .2, -.15 + .25, 2.6), (x, 1.0, 1.2), .35, 15, (1, .84, .68))
area((0, 2.2, 2.7), (0, 3.2, 1), 1.6, 50, (1, .7, .42)); area((-3.5, -6, 5.5), (0, -.4, 3), 3, 760, (1, .84, .66)); area((4, -5, 3), (1, 0, 2), 4, 90, (.55, .65, 1))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.05, .06, .11, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
cam = bpy.data.cameras.new('c'); cam.lens = 30; o = bpy.data.objects.new('c', cam); C.objects.link(o); vertical = RH > RW; o.location = (-.7, -6.9, 1.7) if not vertical else (-1.3, -7.4, 1.7); o.rotation_euler = (Vector((0 if not vertical else -.95, .3, 2.0)) - o.location).to_track_quat('-Z', 'Y').to_euler(); sc.camera = o
sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.samples = SP; cy.use_denoising = True; cy.max_bounces = 6; cy.use_adaptive_sampling = True; sc.render.resolution_x, sc.render.resolution_y = RW, RH; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .35; sc.render.filepath = OUT; sc.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True); print('ok')
