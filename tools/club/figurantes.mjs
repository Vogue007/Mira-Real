// Deixa leves os avatares Rocketbox (MIT) usados como DJ, atendente e figurantes: sem expressões faciais, texturas menores, geometria compactada.
// Uso: node figurantes.mjs <pasta de origem> <pasta de saída> nome=arquivo...
import { createRequire } from 'node:module'; const req = createRequire(process.env.MODULOS || import.meta.url), imp = n => import(req.resolve(n));
const { NodeIO } = await imp('@gltf-transform/core'), { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions'), F = await imp('@gltf-transform/functions'), { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = await imp('meshoptimizer'), sharp = (await imp('sharp')).default;
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder }), [src, out, ...list] = process.argv.slice(2);
for (const it of list) {
  const [name, file] = it.split('='), d = await io.read(`${src}/${file}.glb`), r = d.getRoot(); await d.transform(F.dequantize());
  for (const m of r.listMeshes()) { m.setWeights([]); for (const p of m.listPrimitives()) { for (const t of p.listTargets()) p.removeTarget(t); for (const s of p.listSemantics()) if (/^(TEXCOORD_[1-9]|COLOR|TANGENT)/.test(s)) p.setAttribute(s, null); } } r.listNodes().forEach(n => n.setWeights([]));
  for (const m of r.listMaterials()) { m.setMetallicRoughnessTexture(null).setOcclusionTexture(null).setMetallicFactor(0).setRoughnessFactor(.78); }
  await d.transform(F.prune(), F.weld(), F.simplify({ simplifier: MeshoptSimplifier, ratio: .7, error: .002 }), F.textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /baseColor/, resize: [1024, 1024], quality: 82 }), F.textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /normal/, resize: [512, 512], quality: 82 }), F.prune(), F.meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(`${out}/${name}.glb`, d); console.log(name, r.listMaterials().map(m => m.getName() + ':' + m.getAlphaMode()).join(' '), r.listNodes().slice(-3).map(n => n.getName()).join());
}
