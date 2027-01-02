// Avatar gerado em cima do corpo da NH Store: entra como uma "peça" no mesmo esqueleto e esconde a pele que substitui.
// Serve ao estúdio, à cidade e ao Club: recebe o objeto de criarCorpo (loja/corpo.js) e não muda nada do que ele já faz.
import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js';
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), nome = o => o.name.replace(/^mixamorig:?/, '');
const guias = /^(eyes|eyebrows|eyelashes|hair)/, CHAVE = 'avatar'; // peças da cabeça padrão
// a faixa que some no pescoço é desenhada como se estivesse 1,5 cm mais perto: assim ela sempre cobre o pescoço e a passagem fica lisa
const frente = s => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvec4 perto = projectionMatrix * vec4(mvPosition.xyz * (1. - .015 / length(mvPosition.xyz)), 1.); gl_Position.z = perto.z / perto.w * gl_Position.w;'); };
const pele = c => { let m; c.raiz.traverse(o => { if (o.isMesh && /^corpo/.test(o.name)) m = o; }); return m; };
export function tirarAvatar(c) { const s = c.slots[CHAVE]; if (!s) return; for (const m of s.malhas) { m.removeFromParent(); m.skeleton.dispose(); m.geometry.dispose(); for (const t of ['map', 'normalMap']) m.material[t]?.dispose(); m.material.dispose(); } delete c.slots[CHAVE]; c.raiz.traverse(o => { if (o.isMesh && guias.test(o.name)) o.visible = true; }); pele(c).material.color.setRGB(1, 1, 1); return c.vestir(CHAVE + '_', null); }
/** url: endereço do .glb entregue pelo estúdio. Devolve { tipo, corpo }. Se falhar, o corpo continua como estava. */
export async function porAvatar(c, url) {
  const vez = c.__avatar = (c.__avatar || 0) + 1, g = await loader.loadAsync(url), ud = g.scene.userData; if (c.__avatar !== vez) return null; if (!ud.nh || ud.corpo !== c.corpo) throw Error('este avatar é de outro corpo');
  await tirarAvatar(c); const raiz = pele(c).parent, malhas = []; g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (!o.isSkinnedMesh) return; const m = o.material, x = new THREE.SkinnedMesh(o.geometry, m); m.envMapIntensity = .7; if (/pescoco/.test(o.name)) { m.depthWrite = false; m.onBeforeCompile = frente; x.renderOrder = 1; } if (/tubo/.test(o.name)) { const a = pele(c).material; m.roughness = a.roughness; m.metalness = a.metalness; m.envMapIntensity = a.envMapIntensity; m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -1; } /* mesma pele do corpo */ x.name = 'avatar-' + o.name; x.frustumCulled = false; x.receiveShadow = true; x.castShadow = !/pescoco/.test(o.name); o.getWorldPosition(x.position); o.getWorldQuaternion(x.quaternion); o.getWorldScale(x.scale); raiz.add(x); x.updateMatrixWorld(true); x.bind(new THREE.Skeleton(o.skeleton.bones.map(b => c.ossos[nome(b)]), o.skeleton.boneInverses.map(b => b.clone())), new THREE.Matrix4()); malhas.push(x); });
  c.slots[CHAVE] = { malhas, url, sola: ud.sola || 0, esconde: Uint8Array.from(atob(ud.esconde), x => x.charCodeAt(0)) }; c.raiz.traverse(o => { if (o.isMesh && guias.test(o.name)) o.visible = false; }); if (ud.matiz) pele(c).material.color.setRGB(...ud.matiz); await c.vestir(CHAVE + '_', null); // refaz a pele escondida
  return { tipo: ud.tipo, corpo: ud.corpo, tom: ud.tom };
}
