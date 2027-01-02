// Compacta os veículos do NH Motors. Uso: MODULOS=<pasta com node_modules>/x.js node veiculos.mjs <pasta com cupe.glb, bugue.glb e scooter.glb> <city/assets/veiculos>
import { createRequire } from 'node:module'; import fs from 'node:fs'; const req = createRequire(process.env.MODULOS || import.meta.url), imp = n => import(req.resolve(n));
const { NodeIO, Logger } = await imp('@gltf-transform/core'), { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions'), F = await imp('@gltf-transform/functions'), { MeshoptEncoder, MeshoptDecoder } = await imp('meshoptimizer'), sharp = (await imp('sharp')).default; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().setLogger(new Logger(1)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }), [src, out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
for (const n of ['cupe', 'bugue', 'scooter']) {
  const d = await io.read(`${src}/${n}.glb`), r = d.getRoot(); for (const m of r.listMaterials()) m.setOcclusionTexture(null).setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]);
  for (const m of r.listMeshes()) for (const p of m.listPrimitives()) p.setAttribute('TANGENT', null); const base = new Set(r.listMaterials().map(m => m.getBaseColorTexture())); await d.transform(F.prune());
  for (const t of r.listTextures()) { const L = base.has(t) ? 1024 : 512; t.setImage(new Uint8Array(await sharp(t.getImage()).resize(L, L).webp({ quality: base.has(t) ? 84 : 78 }).toBuffer())).setMimeType('image/webp').setURI(''); }
  await d.transform(F.dedup(), F.weld(), F.meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write(`${out}/${n}.glb`, d); console.log(n, r.listMeshes().flatMap(m => m.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0), fs.statSync(`${out}/${n}.glb`).size >> 10, 'KB', r.listMaterials().length);
}
