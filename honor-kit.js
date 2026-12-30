// Peças comuns das cenas dos mapas de 330 m: qualidade, texturas, materiais, céu e a junção das malhas.
// Cada mapa tem a sua cena (honor-map.js, morro-map.js, industrial-map.js) e usa estas peças.
import * as THREE from 'three';
import { Bag } from './public-map.js?v=3';
import { TERRAIN } from './honor-place.js?v=2';
import { GRID, SPAN } from './honor-build.js?v=1';

export const SUN = new THREE.Vector3(-.74, .44, .5).normalize(), HAZE = new THREE.Color(0xd3c4a4); // sol e névoa do Vale Verde
export const TIERS = {
  low: { dir: 'l', shadow: 2048, pbr: false, grass: 2600, reach: 13, dome: 0, fx: .4, water: false, near: 40, sharp: 1, ani: 2 },
  medium: { dir: 'm', shadow: 2048, pbr: true, grass: 9500, reach: 20, dome: 1, fx: .7, water: true, near: 60, sharp: 1.35, ani: 4 },
  high: { dir: 'h', shadow: 4096, pbr: true, grass: 26000, reach: 28, dome: 2, fx: 1, water: true, near: 95, sharp: 1.75, ani: 8, post: true },
};
export const mix = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// ================= Texturas (uma pasta por qualidade; só a escolhida é baixada) =================
// set: { key, solo, cards, plain, sky }. solo repete e tem relevo; cards tem transparência; plain é imagem única, sem relevo.
export let TEX = {}; let loaded = '';
export const OBELISK_TEX = ['obsidian', 'marble', 'gold', 'paving']; // usadas pelo obelisco e pela praça, em todos os mapas
export async function load(tier, onProgress, set) {
  const mark = set.key + '/' + tier; if (loaded === mark) return; TEX = {}; loaded = ''; // as antigas continuam com a cena antiga até ela ser descartada
  const T = TIERS[tier], loader = new THREE.TextureLoader(), jobs = []; let done = 0;
  const get = (key, file, color, card) => jobs.push([key, file, color, card]);
  for (const k of set.solo) { get(k, k, true); if (T.pbr) get(k + '_n', k + '_n', false); } for (const k of set.cards || []) get(k, k, true, true); for (const k of set.plain || []) get(k, k, true, true); get('sky', set.sky || 'sky', true, true);
  const next = async () => { for (let j; (j = jobs.shift());) { const [key, file, color, card] = j, t = await loader.loadAsync(`assets/honor/${T.dir}/${file}.webp`); if (color) t.colorSpace = THREE.SRGBColorSpace; if (!card) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (key === 'sky') t.wrapS = THREE.RepeatWrapping; t.anisotropy = T.ani; TEX[key] = t; onProgress?.(++done / (done + jobs.length)); } };
  await Promise.all(Array.from({ length: 6 }, next)); TEX.logo ||= await loader.loadAsync('assets/logo.png'); TEX.logo.colorSpace = THREE.SRGBColorSpace; loaded = mark;
}

// ================= Materiais =================
// As texturas "_n" guardam a direção da superfície (vermelho e verde) e a aspereza (azul).
export const NORMAL = ['vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', 'vec3 mapN; mapN.xy = texture2D( normalMap, vNormalMapUv ).xy * 2. - 1.; mapN.z = sqrt(max(.05, 1. - dot(mapN.xy, mapN.xy)));'];
export const normalChunk = () => THREE.ShaderChunk.normal_fragment_maps.replace(NORMAL[0], NORMAL[1]);
export function surface(tier, key, o = {}) {
  const { rough = 1, bump = 1, patch, map = TEX[key], ...rest } = o; if (!TIERS[tier].pbr) { delete rest.metalness; delete rest.envMapIntensity; const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, ...rest }); if (patch) { m.onBeforeCompile = patch; m.customProgramCacheKey = () => 'nh-' + key; } return m; }
  const m = new THREE.MeshStandardMaterial({ map, normalMap: TEX[key + '_n'], normalScale: new THREE.Vector2(bump, bump), vertexColors: true, roughness: rough, metalness: 0, envMapIntensity: .75, ...rest });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', normalChunk()).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * texture2D( normalMap, vNormalMapUv ).b;'); patch?.(s); };
  m.customProgramCacheKey = () => 'nh-s' + (patch ? key : ''); return m;
}
// Folhas e capim balançam no mesmo vento.
export function wind(mat, clock, { amount = .05, grass = 0, uniforms, sun = SUN } = {}) {
  mat.onBeforeCompile = s => { s.uniforms.uTime = clock; Object.assign(s.uniforms, uniforms);
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vec4 root = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.);
      #else
      vec4 root = modelMatrix * vec4(0., 0., 0., 1.);
      #endif
      float gust = sin(uTime * 1.1 + root.x * .12 + root.z * .09) * .6 + sin(uTime * 2.7 + root.x * .9 + position.y * 1.6) * .4;
      float bend = ${grass ? 'position.y * position.y' : 'max(0., position.y - 1.) * .22 + length(position.xz) * .22'}; transformed.x += gust * bend * ${amount.toFixed(3)}; transformed.z += gust * bend * ${(amount * .6).toFixed(3)};`);
    // luz atravessando a folha contra o sol
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * vec3(1., .82, .42) * pow(max(dot(normalize(-vViewPosition), normalize((viewMatrix * vec4(${sun.toArray().map(v => v.toFixed(3))}, 0.)).xyz)), 0.), 5.) * .55;\n#include <opaque_fragment>`); };
  mat.customProgramCacheKey = () => 'nh-wind' + amount + grass + sun.x.toFixed(3); return mat;
}

let heightCache = null, heightOf = null;
export function heightTexture() { // altura do chão para os efeitos que correm na placa de vídeo
  if (heightOf === TERRAIN) return heightCache; heightCache?.dispose(); heightOf = TERRAIN; const n = TERRAIN.n, d = new Uint16Array(n * n); for (let i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(TERRAIN.H[i]);
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return heightCache = t;
}
export const HEIGHT_GLSL = `uniform sampler2D uHeight; float groundY(vec2 p){ return texture2D(uHeight, ((p + ${(SPAN / 2).toFixed(1)}) / ${GRID.toFixed(1)} + .5) / ${(SPAN / GRID + 1).toFixed(1)}).r; }`;

// tint: cor do clarão em volta do sol.
export function skyMesh(boost = 1, { sun = SUN, haze = HAZE, tint = [1, .78, .42], low = [.28, .16, .02] } = {}) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(560, 40, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { map: { value: TEX.sky }, sun: { value: sun }, haze: { value: haze }, turn: { value: Math.atan2(sun.z, sun.x) / (2 * Math.PI) }, boost: { value: boost } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.); gl_Position = p.xyww; }', // o céu acompanha a câmera e fica sempre no fundo: longe do centro do mapa ele passava do alcance da câmera e abria um buraco preto
    fragmentShader: `varying vec3 vP; uniform sampler2D map; uniform vec3 sun, haze; uniform float turn, boost;
      void main(){ vec3 d = normalize(vP); float a = atan(d.z, d.x) / 6.2831853 + .5 - turn, y = asin(clamp(d.y, -1., 1.)) / 1.5707963, k = pow(max(y, 0.), .8);
        vec2 e = vec2(dFdx(a), dFdy(a)); e -= floor(e + .5); vec3 c = textureGrad(map, vec2(a, clamp(k, .004, .995)), vec2(e.x, dFdx(k)), vec2(e.y, dFdy(k))).rgb;
        c = pow(c, vec3(1.05)) * 1.25; float s = max(dot(d, sun), 0.); c += vec3(${tint.map(v => v.toFixed(3))}) * (pow(s, 1400.) * 14. + pow(s, 60.) * .35 + pow(s, 7.) * .16);
        c = mix(c, haze * 1.02 + vec3(${low.map(v => v.toFixed(3))}) * pow(s, 4.), 1. - smoothstep(-.02, .13, d.y)); gl_FragColor = vec4(c * boost, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
  m.renderOrder = -2; m.frustumCulled = false; return m;
}
export const squareAt = (u, s) => { const k = (u % 1 + 1) % 1 * 4, side = Math.floor(k), t = (k - side) * 2 - 1; return side === 0 ? [t * s, -s] : side === 1 ? [s, t * s] : side === 2 ? [-t * s, s] : [-s, -t * s]; };
export function ring(rows, columns, point) { const p = [], u = [], idx = [], w = columns + 1; rows.forEach((r, j) => { for (let i = 0; i <= columns; i++) { const v = point(i / columns, r, j); p.push(v[0], v[1], v[2]); u.push(v[3], v[4]); } }); for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < columns; i++) { const a = j * w + i; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; }

// Junta tudo por material e por quadrante: poucas chamadas de desenho e o que está atrás do jogador é pulado.
// Com reach, a peça some além dessa distância (enfeites pequenos): chame near(câmera) a cada quadro.
export function sorter(scene, cell = 84, reach = 0) { const bags = new Map(), list = []; let lx = 1e9, lz = 1e9; return { near(cam) { if (Math.hypot(cam.x - lx, cam.z - lz) < 3) return; lx = cam.x; lz = cam.z; for (const m of list) { const b = m.geometry.boundingBox; m.visible = Math.hypot(Math.max(0, b.min.x - lx, lx - b.max.x), Math.max(0, b.min.z - lz, lz - b.max.z)) < reach; } }, bag(mat, x, z) { const k = mat.uuid + (Math.floor((x + 168) / cell) * 100 + Math.floor((z + 168) / cell)); if (!bags.has(k)) bags.set(k, [mat, new Bag()]); return bags.get(k)[1]; }, flush(cast = true) { for (const [mat, b] of bags.values()) { const m = new THREE.Mesh(b.geometry(), mat); m.castShadow = cast && !mat.transparent; m.receiveShadow = true; if (reach) { m.geometry.computeBoundingBox(); list.push(m); } scene.add(m); } bags.clear(); } }; }
export const turnOf = b => Math.atan2(-b.s, b.c);
// Caixa com a textura em tamanho real, nas direções da própria peça.
export function block(w, h, d, size, shift = 0, sx = 1, sy = 1, sz = 1) { const g = new THREE.BoxGeometry(w, h, d, sx, sy, sz), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; for (let i = 0; i < P.count; i++) { const nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i)), x = P.getX(i), y = P.getY(i), z = P.getZ(i); U.setXY(i, ((nx > .5 ? z : x) + shift) / size, ((ny > .5 ? z : y) + shift * .37) / size); } return g; }

export function dispose(r) { r.scene.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) m?.dispose?.(); }); r.scene.environment?.dispose(); r.sun.shadow.map?.dispose(); r.honor.dispose?.(); for (const k in r.tex) if (r.tex !== TEX) r.tex[k].dispose(); }

// Relevo desenhado em 36 pedaços, para pular o que está atrás do jogador.
export function terrainMeshes(scene, mat) {
  const n = TERRAIN.n, parts = 6, per = Math.ceil((n - 1) / parts), h = TERRAIN.size / 2; let N = null;
  { const g = new THREE.BufferGeometry(), p = new Float32Array(n * n * 3), idx = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) p.set([i * TERRAIN.step - h, TERRAIN.H[j * n + i], j * TERRAIN.step - h], (j * n + i) * 3); for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); N = g.attributes.normal.array; g.dispose(); }
  for (let v = 0; v < parts; v++) for (let u = 0; u < parts; u++) { const i0 = u * per, j0 = v * per, i1 = Math.min(n - 1, i0 + per), j1 = Math.min(n - 1, j0 + per), w = i1 - i0 + 1, p = [], q = [], uv = [], idx = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * n + i, x = i * TERRAIN.step - h, z = j * TERRAIN.step - h; p.push(x, TERRAIN.H[k], z); q.push(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]); uv.push(x / 2.6, z / 2.6); }
    for (let j = 0; j < j1 - j0; j++) for (let i = 0; i < i1 - i0; i++) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m); }
}
