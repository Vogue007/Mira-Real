// Compacta corpos e peças (webp já pronto). Uso: MODULOS=<pasta com node_modules>/x.js node leve.mjs <pasta bruta> <loja/assets> [filtro]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; const req = createRequire(process.env.MODULOS || import.meta.url), imp = n => import(req.resolve(n));
const { NodeIO, Logger } = await imp('@gltf-transform/core'), { ALL_EXTENSIONS, EXTMeshoptCompression } = await imp('@gltf-transform/extensions'), F = await imp('@gltf-transform/functions'), { MeshoptDecoder, MeshoptEncoder } = await imp('meshoptimizer'); await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().setLogger(new Logger(1)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder }), [src, out, f = ''] = process.argv.slice(2);
for (const n of fs.readdirSync(src).filter(n => n.endsWith('.glb') && n.includes(f))) {
  const d = await io.read(`${src}/${n}`), corpo = n.startsWith('corpo.');
  // no corpo a ordem dos triângulos não pode mudar: é por ela que cada roupa esconde a pele coberta
  await d.transform(...(corpo ? [] : [F.dedup(), F.weld(), F.reorder({ encoder: MeshoptEncoder, target: 'size' })]), F.quantize({ quantizePosition: 14, quantizeTexcoord: 12, quantizeNormal: 8, quantizeWeight: 8 }));
  d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: corpo ? EXTMeshoptCompression.EncoderMethod.QUANTIZE : EXTMeshoptCompression.EncoderMethod.FILTER }); const to = `${out}/${corpo ? 'corpos' : 'pecas'}/${n}`; fs.mkdirSync(path.dirname(to), { recursive: true }); await io.write(to, d); console.log(n, fs.statSync(`${src}/${n}`).size >> 10, '->', fs.statSync(to).size >> 10, 'KB');
}
