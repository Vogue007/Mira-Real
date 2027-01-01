// Faz os modelos de exemplo do provedor de teste: pessoas do Microsoft Rocketbox (MIT), que o jogo já usa, com os nomes de ossos que o Meshy devolve.
// Uso: node modelos_teste.mjs <origem.glb> <saida.glb>
import fs from 'node:fs'; import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'; import { nomeOsso } from './servidor/montar.mjs';
await MeshoptDecoder.ready; await MeshoptEncoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder }), d = await io.read(process.argv[2]);
for (const j of d.getRoot().listSkins()[0].listJoints()) { const n = nomeOsso(j.getName()); if (n) j.setName('mixamorig:' + n); } fs.writeFileSync(process.argv[3], await io.writeBinary(d));
