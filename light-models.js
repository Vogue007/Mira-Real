// Versões leves dos personagens e das armas para quem está longe. Usa os mesmos vértices do modelo original
// e só troca a lista de triângulos, por isso quase não ocupa memória. Feito uma vez, durante o carregamento.
import * as THREE from 'three';
import { MeshoptSimplifier as S } from './assets/vendor/meshopt_simplifier.js?v=1';
const made = new WeakMap(); // geometria original -> [original, média, longe]
const LEVELS = [[.15, .02], [.05, .05]]; // [parte dos triângulos, desvio máximo em relação ao tamanho]

function levels(geometry) {
  if (made.has(geometry)) return made.get(geometry);
  const list = [geometry, geometry, geometry]; made.set(geometry, list); const ix = geometry.index, p = geometry.attributes.position; if (!ix || ix.count < 1500) return list;
  const pos = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { pos[i * 3] = p.getX(i); pos[i * 3 + 1] = p.getY(i); pos[i * 3 + 2] = p.getZ(i); }
  let last = Uint32Array.from(ix.array);
  LEVELS.forEach(([part, error], i) => {
    const [out] = S.simplify(last, pos, 3, Math.floor(ix.count * part / 3) * 3, error); if (!out.length) { list[i + 1] = list[i]; return; } last = out;
    const g = new THREE.BufferGeometry(); for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]);
    g.setIndex(new THREE.BufferAttribute(p.count > 65535 ? out : Uint16Array.from(out), 1)); g.boundingBox = geometry.boundingBox; g.boundingSphere = geometry.boundingSphere; list[i + 1] = g;
  });
  return list;
}
// A lista fica fora de userData: ao copiar um modelo, o three.js transforma userData em texto e a geometria se perderia.
const ofMesh = new WeakMap(); // malha -> as três geometrias dela
export async function prepare(root) { if (!S.supported) return; await S.ready; root.traverse(o => { if (o.isMesh && !Array.isArray(o.material)) { try { ofMesh.set(o, levels(o.geometry)); } catch (e) { console.warn('modelo leve', e); } } }); }
// n: 0 completo, 1 médio, 2 longe
export function detail(root, n) { root?.traverse(o => { if (!o.isMesh) return; const list = ofMesh.get(o) || made.get(o.geometry); if (!list) return; ofMesh.set(o, list); if (o.geometry !== list[n]) o.geometry = list[n]; }); }
