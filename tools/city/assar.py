# Calcula e limpa o mapa de luz de uma zona. Uso: python3 assar.py <saida do montar> <city/assets/luz> <amostras> <zona>...
import sys, json, bpy, numpy as np, time; from PIL import Image
SRC, OUT, SPP = sys.argv[1], sys.argv[2], int(sys.argv[3]); SIZE = json.load(open(SRC + '/tamanhos.json')); ESC = float(__import__('os').environ.get('ESCALA', 1))
for g in sys.argv[4:]:
  t = time.time(); bpy.ops.wm.open_mainfile(filepath=SRC + '/cidade.blend'); S = bpy.context.scene; S.cycles.samples = SPP; S.cycles.use_denoising = False; size = int(SIZE[g] * (1 if g == 'sonda' else ESC)); obs = [o for o in S.objects if o.get('zona') == g]; im = bpy.data.images.new('L', size, size, float_buffer=True, alpha=True); im.generated_color = (0, 0, 0, 0)
  for m in bpy.data.materials:
    p = m.node_tree.nodes.get('Principled BSDF')
    if p: p.inputs['Metallic'].default_value = 0
  bpy.ops.object.select_all(action='DESELECT')
  for o in obs:
    o.hide_render = False; o.select_set(True); o.data.uv_layers.active = o.data.uv_layers['luz']
    for s in o.material_slots: N = s.material.node_tree; q = N.nodes.new('ShaderNodeTexImage'); q.image = im; N.nodes.active = q
  bpy.context.view_layer.objects.active = obs[0]; S.render.bake.margin = 8 if g != 'sonda' else 0; S.render.bake.margin_type = 'EXTEND'; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True)
  a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(size, size, 4)[::-1]; L = np.ascontiguousarray(np.clip(np.nan_to_num(a[..., :3]), 0, 40)); np.save(f'{SRC}/luz_{g}.npy', L.astype(np.float16)); print('luz', g, size, f'{time.time() - t:.0f}s', np.percentile(L, [50, 90, 99]).round(3), flush=True)
