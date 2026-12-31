// Versão leve dos operadores para o Club: menos triângulos, só caminhada e corrida. Uso: node operadores.mjs <models/chars> <saida>
import { createRequire } from 'node:module'; const req = createRequire(process.env.MODULOS || import.meta.url), imp = n => import(req.resolve(n));
const { NodeIO } = await imp('@gltf-transform/core'), { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions'), F = await imp('@gltf-transform/functions'), { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = await imp('meshoptimizer'), sharp = (await imp('sharp')).default;
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder }), [src, out] = process.argv.slice(2);
for (const f of ['lunar', 'shadow', 'obsidian', 'ember', 'neon']) {
  const d = await io.read(`${src}/${f}.glb`), r = d.getRoot(); for (const a of r.listAnimations()) if (!/^(Walking|Running|Walking_Woman)$/.test(a.getName())) { a.listChannels().forEach(c => c.dispose()); a.listSamplers().forEach(c => c.dispose()); a.dispose(); }
  await d.transform(F.dequantize(), F.prune(), F.weld(), F.simplify({ simplifier: MeshoptSimplifier, ratio: .3, error: .004 }), F.textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /baseColor/, resize: [1024, 1024], quality: 82 }), F.textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /normal|metallic|occlusion|emissive/, resize: [512, 512], quality: 80 }), F.resample(), F.prune(), F.meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(`${out}/${f}.glb`, d); console.log(f, r.listMeshes().flatMap(m => m.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0));
}
