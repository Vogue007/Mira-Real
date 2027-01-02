# Desenha no Blender os recortes de folhagem (folha de palmeira, cachos de flor, trepadeira e arbusto) num só arquivo com transparência.
# Uso: python3 folhas.py <saida.webp>
import bpy, bmesh, math, random, sys, os, cv2, numpy as np, tempfile
from mathutils import Vector, Matrix, Euler
from PIL import Image
random.seed(3); T = tempfile.mkdtemp(); R = random.uniform
def scene(w, h, sx):
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.samples = 48; S.cycles.use_denoising = False; S.render.film_transparent = True; S.render.resolution_x, S.render.resolution_y = w, h; S.view_settings.view_transform = 'Standard'
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = sx; o = bpy.data.objects.new('c', c); o.location = (0, 0, 20); S.collection.objects.link(o); S.camera = o; W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[1].default_value = .95
    l = bpy.data.lights.new('s', 'SUN'); l.energy = 2.2; l.angle = .5; o = bpy.data.objects.new('s', l); o.rotation_euler = (.5, .35, 0); S.collection.objects.link(o); return S
def mat(cols):  # cor por vértice
    m = bpy.data.materials.new('f'); m.use_nodes = True; N = m.node_tree; a = N.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'c'; N.links.new(a.outputs[0], N.nodes['Principled BSDF'].inputs['Base Color']); N.nodes['Principled BSDF'].inputs['Roughness'].default_value = .55; return m
def leaf(bm, M, L, w, c0, c1, n=6, fold=.25, tip=1.0, curl=.15):  # folha com nervura dobrada
    l = bm.loops.layers.color.get('c') or bm.loops.layers.color.new('c'); prev = None
    for i in range(n + 1):
        t = i / n; k = w * math.sin(math.pi * min(1, t ** .8 * tip * .97 + .03)) ** .8; z = -curl * L * t * t; row = [bm.verts.new(M @ Vector((s * k, t * L, z + abs(s) * k * fold))) for s in (-1, 0, 1)]
        if prev:
            for a in (0, 1):
                f = bm.faces.new((prev[a], prev[a + 1], row[a + 1], row[a])); f.smooth = True
                for lp in f.loops: v = row if lp.vert in row else prev; e = .8 if lp.vert == v[1] else 1; u = t if lp.vert in row else (i - 1) / n; lp[l] = (*[(x * (1 - u) + y * u) * e for x, y in zip(c0, c1)], 1)
        prev = row
def done(S, bm, name):
    me = bpy.data.meshes.new('m'); bm.to_mesh(me); me.materials.append(mat(0)); S.collection.objects.link(bpy.data.objects.new('m', me)); S.render.filepath = f'{T}/{name}.png'; bpy.ops.render.render(write_still=True); return Image.open(f'{T}/{name}.png').convert('RGBA')
def v(c, a=.25): k = R(1 - a, 1 + a); return tuple(x * k for x in c)
G1, G2, P1, P2, P3 = (.05, .13, .025), (.16, .27, .05), (.62, .03, .25), (.82, .1, .42), (.45, .015, .2)
def palma():  # nasce à esquerda, ponta à direita
    S = scene(1024, 256, 4); bm = bmesh.new(); leaf(bm, Matrix.Translation((-1.98, 0, .02)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z'), 3.9, .022, (.3, .24, .09), (.2, .27, .08), 8, 0, .6, 0)
    for i in range(86):
        t = (i + .5) / 86; x = -1.9 + 3.82 * t; L = .5 * (math.sin(math.pi * (t * .86 + .1)) ** .55) * R(.9, 1.08)
        for s in (-1, 1): a = math.radians(-90 + s * (74 - 44 * t) + R(-5, 5)); leaf(bm, Matrix.Translation((x, 0, R(-.03, .03))) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(R(-.5, .5), 4, 'Y'), L, R(.016, .024), v((.06, .13, .03)), v((.22, .31, .08)), 4, .3, 1, .05)
    return done(S, bm, 'palma')
def cacho(nf, ng):  # cacho redondo de flores com folhas entre elas
    S = scene(384, 384, 2.1); bm = bmesh.new()
    def p(r): a = R(0, 6.283); q = r * math.sqrt(random.random()); q = q * (1 + .12 * math.sin(a * 5)); return q * math.cos(a), q * math.sin(a), q
    for _ in range(ng): x, y, q = p(.9); leaf(bm, Matrix.Translation((x, y, -.3 + R(0, .3))) @ Euler((R(-.5, .5), R(-.5, .5), R(0, 6.28))).to_matrix().to_4x4(), R(.16, .26), R(.05, .075), v(G1), v(G2))
    for _ in range(nf):
        x, y, q = p(.88); M = Matrix.Translation((x, y, .6 * (1 - q * q) + R(-.12, .12))) @ Euler((R(-.9, .9), R(-.9, .9), R(0, 6.28))).to_matrix().to_4x4(); c = random.choice((P1, P1, P2, P2, P3)); k = R(.85, 1.15)
        for j in range(4): leaf(bm, M @ Matrix.Rotation(j * math.pi / 2, 4, 'Z') @ Matrix.Rotation(.45, 4, 'X'), .115 * k, .056 * k, v(tuple(a * .55 for a in c), .1), v(c, .15), 4, -.15, .95, .3)
        bmesh.ops.create_uvsphere(bm, u_segments=5, v_segments=4, radius=.012, matrix=M @ Matrix.Translation((0, 0, .03)))
    l = bm.loops.layers.color['c']
    for f in bm.faces:
        if sum(lp[l][3] for lp in f.loops) < .5:
            for lp in f.loops: lp[l] = (.9, .75, .35, 1)
    return done(S, bm, 'cacho')
def hera():  # ramo pendente, cresce para baixo
    S = scene(256, 512, 2); bm = bmesh.new()
    for s in range(5):
        x, y = R(-.28, .28), .98
        while y > -.95 + R(0, .5) * (s % 3):
            for _ in range(2): leaf(bm, Matrix.Translation((x + R(-.05, .05), y, R(-.15, .25))) @ Euler((R(-.6, .2), R(-.6, .6), math.pi + R(-1.2, 1.2))).to_matrix().to_4x4(), R(.1, .17), R(.04, .062), v(G1), v((.2, .3, .06)), 5, .2)
            x += R(-.03, .03); x = max(-.36, min(.36, x)); y -= .052
    return done(S, bm, 'hera')
def arbusto(big):  # folhas largas saindo da base, como nos canteiros
    S = scene(384, 384, 2); bm = bmesh.new()
    for i in range(26 if big else 90):
        a = R(-1.25, 1.25); L = R(.9, 1.65) * (1 - .28 * abs(a)) if big else R(.5, 1.5); w = R(.11, .17) if big else R(.03, .05); leaf(bm, Matrix.Translation((R(-.12, .12), -.97, R(-.4, .4))) @ Matrix.Rotation(-a, 4, 'Z') @ Matrix.Rotation(R(-.6, .6), 4, 'Y'), L, w, v((.04, .1, .02)), v((.17, .33, .07)), 9, .35, 1, .2)
    return done(S, bm, 'arb')
A = Image.new('RGBA', (1024, 1024)); put = lambda im, x, y: A.paste(im, (x, y)); put(palma(), 0, 0); put(cacho(150, 60), 0, 256); put(cacho(85, 130), 384, 256); put(hera(), 768, 256); put(arbusto(True), 0, 640); put(arbusto(False), 384, 640)
a = np.asarray(A).astype(np.float32); rgb, al = a[..., :3], a[..., 3:] / 255; num, den = rgb * al, al.copy()  # cor das bordas se espalha no transparente
fill = rgb.copy(); cur, w = num, den
for r in (1, 2, 4, 8, 16, 32): b = lambda x: cv2.GaussianBlur(x, (0, 0), r).reshape(x.shape); n, d = b(num), b(den); fill = np.where((al < .6) & (w < .05), n / np.maximum(d, 1e-4), fill); w = np.where(w < .05, d, w)
Image.fromarray(np.concatenate([np.clip(fill, 0, 255), a[..., 3:]], -1).astype(np.uint8), 'RGBA').save(sys.argv[1], quality=86, alpha_quality=90, method=6, exact=True); print(os.path.getsize(sys.argv[1]) // 1024, 'KB')
