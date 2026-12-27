// Cena do Vale Verde ampliado (330 x 330 m): terreno, construções, natureza, céu e luz do fim da tarde.
// Tudo o que segura jogador ou tiro vem de honor-layout.js, o mesmo arquivo do servidor.
// As três qualidades mudam só a aparência: arbustos, capim alto, árvores e obstáculos são iguais em todas.
import * as THREE from 'three';
import { Bag, at, crown, pineCrown, trunkGeometry, rockGeometry, noise, worldUV } from './public-map.js?v=3';
import { SIZE, EDGE, ROADS, CREEK, CREEK_HALF, POND, TERRAIN, PLAZA_Y, BOXES, BUILDINGS, VEHICLES, FENCES, SANDBAGS, HAY, BRIDGES, BUSHES, REEDS, WORLD, roadDistance, trailDistance, waterDistance } from './honor-layout.js?v=1';
import { OBELISK } from './honor-config.js?v=1';
import { createFx } from './honor-fx.js?v=1';

export const TIERS = {
  low: { dir: 'l', shadow: 2048, pbr: false, grass: 2600, reach: 13, dome: 0, fx: .4, water: false, near: 40, sharp: 1, ani: 2 },
  medium: { dir: 'm', shadow: 2048, pbr: true, grass: 9500, reach: 20, dome: 1, fx: .7, water: true, near: 60, sharp: 1.35, ani: 4 },
  high: { dir: 'h', shadow: 4096, pbr: true, grass: 26000, reach: 28, dome: 2, fx: 1, water: true, near: 95, sharp: 1.75, ani: 8, post: true },
};
export const SUN = new THREE.Vector3(-.74, .44, .5).normalize(), HAZE = new THREE.Color(0xd3c4a4);
const SOLO = ['grass', 'moss', 'dirt', 'gravel', 'rock', 'bark', 'birch', 'planks', 'boards', 'plaster', 'tiles', 'steel', 'paint', 'stone', 'obsidian', 'marble', 'gold', 'paving'], CARDS = ['oak', 'lime', 'birchleaf', 'pine', 'tuft', 'reed'];
const mix = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// ================= Texturas (uma pasta por qualidade; só a escolhida é baixada) =================
let TEX = {}, loaded = '';
export async function load(tier, onProgress) {
  if (loaded === tier) return; TEX = {}; loaded = ''; // as antigas continuam com a cena antiga até ela ser descartada
  const T = TIERS[tier], loader = new THREE.TextureLoader(), jobs = []; let done = 0;
  const get = (key, file, color, card) => jobs.push([key, file, color, card]);
  for (const k of SOLO) { get(k, k, true); if (T.pbr) get(k + '_n', k + '_n', false); } for (const k of CARDS) get(k, k, true, true); get('sky', 'sky', true, true);
  const next = async () => { for (let j; (j = jobs.shift());) { const [key, file, color, card] = j, t = await loader.loadAsync(`assets/honor/${T.dir}/${file}.webp`); if (color) t.colorSpace = THREE.SRGBColorSpace; if (!card) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (key === 'sky') t.wrapS = THREE.RepeatWrapping; t.anisotropy = T.ani; TEX[key] = t; onProgress?.(++done / (done + jobs.length)); } };
  await Promise.all(Array.from({ length: 6 }, next)); TEX.logo ||= await loader.loadAsync('assets/logo.png'); TEX.logo.colorSpace = THREE.SRGBColorSpace; loaded = tier;
}

// ================= Materiais =================
// As texturas "_n" guardam a direção da superfície (vermelho e verde) e a aspereza (azul).
const NORMAL = ['vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', 'vec3 mapN; mapN.xy = texture2D( normalMap, vNormalMapUv ).xy * 2. - 1.; mapN.z = sqrt(max(.05, 1. - dot(mapN.xy, mapN.xy)));'];
const normalChunk = () => THREE.ShaderChunk.normal_fragment_maps.replace(NORMAL[0], NORMAL[1]);
export function surface(tier, key, o = {}) {
  const { rough = 1, bump = 1, patch, map = TEX[key], ...rest } = o; if (!TIERS[tier].pbr) { delete rest.metalness; delete rest.envMapIntensity; const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, ...rest }); if (patch) { m.onBeforeCompile = patch; m.customProgramCacheKey = () => 'nh-' + key; } return m; }
  const m = new THREE.MeshStandardMaterial({ map, normalMap: TEX[key + '_n'], normalScale: new THREE.Vector2(bump, bump), vertexColors: true, roughness: rough, metalness: 0, envMapIntensity: .75, ...rest });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', normalChunk()).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * texture2D( normalMap, vNormalMapUv ).b;'); patch?.(s); };
  m.customProgramCacheKey = () => 'nh-s' + (patch ? key : ''); return m;
}
// Folhas e capim balançam no mesmo vento.
function wind(mat, clock, { amount = .05, grass = 0, uniforms } = {}) {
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
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * vec3(1., .82, .42) * pow(max(dot(normalize(-vViewPosition), normalize((viewMatrix * vec4(${SUN.toArray().map(v => v.toFixed(3))}, 0.)).xyz)), 0.), 5.) * .55;\n#include <opaque_fragment>`); };
  mat.customProgramCacheKey = () => 'nh-wind' + amount + grass; return mat;
}

// ================= Terreno =================
let maskCache = null, heightCache = null;
export function heightTexture() { // altura do chão para os efeitos que correm na placa de vídeo
  if (heightCache) return heightCache; const n = TERRAIN.n, d = new Uint16Array(n * n); for (let i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(TERRAIN.H[i]);
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return heightCache = t;
}
export const HEIGHT_GLSL = `uniform sampler2D uHeight; float groundY(vec2 p){ return texture2D(uHeight, ((p + ${(TERRAIN.size / 2).toFixed(1)}) / ${TERRAIN.step.toFixed(1)} + .5) / ${TERRAIN.n.toFixed(1)}).r; }`;
function groundMask() { // vermelho: terra batida; verde: beira da água; azul: sombra junto de paredes, troncos e pedras
  if (maskCache) return maskCache; const n = 1024, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), img = g.createImageData(n, n), D = img.data, s = SIZE / n, step = 4, m = n / step + 1, T = new Float32Array(m * m), W = new Float32Array(m * m);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const x = i * step * s - SIZE / 2, z = j * step * s - SIZE / 2; let d = Math.min(roadDistance(x, z) - 1.7, trailDistance(x, z)); T[j * m + i] = d; W[j * m + i] = waterDistance(x, z); }
  for (const b of BUILDINGS) for (let j = Math.max(0, Math.floor((b.z - 14 + SIZE / 2) / s / step)); j < Math.min(m, (b.z + 14 + SIZE / 2) / s / step); j++) for (let i = Math.max(0, Math.floor((b.x - 14 + SIZE / 2) / s / step)); i < Math.min(m, (b.x + 14 + SIZE / 2) / s / step); i++) { const dx = i * step * s - SIZE / 2 - b.x, dz = j * step * s - SIZE / 2 - b.z, u = Math.max(0, Math.abs(dx * b.c + dz * b.s) - b.w / 2), v = Math.max(0, Math.abs(dz * b.c - dx * b.s) - b.d / 2), d = Math.hypot(u, v) + .1; if (d < T[j * m + i]) T[j * m + i] = d; }
  const read = (A, i, j) => { const x = i / step, y = j / step, a = x | 0, b = y | 0, u = x - a, v = y - b, q = b * m + a; return mix(mix(A[q], A[q + 1], u), mix(A[q + m], A[q + m + 1], u), v); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 4, w = noise(i * .09, j * .09) - .5 + (noise(i * .31, j * .31, 9) - .5) * .6; D[k] = 255 * (1 - smooth(.5, 2.4, read(T, i, j) + w * 1.6)); D[k + 1] = 255 * (1 - smooth(-.2, 1.9, read(W, i, j) + w)); D[k + 3] = 255; }
  g.putImageData(img, 0, 0); g.globalCompositeOperation = 'lighter';
  for (const b of BOXES) { if (b.kind === 'bridge' || b.kind === 'roof' || b.kind === 'rail' || b.y0 > TERRAIN.at(b.x, b.z) + .8) continue; const pad = b.kind === 'tree' ? 1.5 : b.kind === 'obelisk' ? 1.4 : .75; g.save(); g.translate((b.x + SIZE / 2) / s, (b.z + SIZE / 2) / s); g.rotate(Math.atan2(b.s, b.c)); g.filter = 'none'; g.scale((b.hw + pad) / s, (b.hd + pad) / s); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, 'rgba(0,0,150,1)'); q.addColorStop(.5, 'rgba(0,0,105,1)'); q.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return maskCache = t;
}
function addTerrain(scene, tier, fx) {
  const pbr = TIERS[tier].pbr, high = tier === 'high';
  const mat = surface(tier, 'grass', { vertexColors: false, rough: 1.05, bump: .8, envMapIntensity: .35, patch: s => {
    Object.assign(s.uniforms, { uMask: { value: groundMask() }, uMoss: { value: TEX.moss }, uDirt: { value: TEX.dirt }, uGravel: { value: TEX.gravel }, uDirtN: { value: TEX.dirt_n || null }, uField: fx.field, uGlow: fx.ring });
    s.vertexShader = 'varying vec3 vWorld;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWorld = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = 'varying vec3 vWorld; uniform sampler2D uMask, uMoss, uDirt, uGravel, uDirtN; uniform vec2 uField; uniform float uGlow;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      vec2 P = vWorld.xz; vec3 mk = texture2D(uMask, vec2(P.x, -P.y) / ${SIZE.toFixed(1)} + .5).rgb;
      float wide = texture2D(uMoss, P / 71.).g, mid = texture2D(uMoss, P.yx / 23.).r;
      vec3 turf = mix(texture2D(map, P / 2.6).rgb, texture2D(map, P.yx / 9.3).rgb, .42) * mix(vec3(.95, 1.02, .8), vec3(1.55, 1.3, .8), smoothstep(.18, .42, wide));
      vec3 moss = texture2D(uMoss, P / 4.3).rgb * vec3(.92, .9, .72); turf = mix(turf * 1.18, moss, smoothstep(.22, .5, mid) * .72);
      vec3 soil = ${high ? 'mix(texture2D(uDirt, P / 3.1).rgb, texture2D(uDirt, P.yx / 10.7).rgb, .35)' : 'texture2D(uDirt, P / 3.3).rgb'} * vec3(1.12, 1.02, .88), stones = texture2D(uGravel, P / 3.9).rgb * vec3(1.05, .98, .84);
      soil = mix(soil, stones, smoothstep(.2, .42, texture2D(uMoss, P / 13.).b + mk.r * .12));
      float blade = dot(turf, vec3(.7)), k = smoothstep(.22, .78, mk.r + (.16 - blade) * 1.1); vec3 c = mix(turf, soil, k); c = mix(c, soil * vec3(.52, .5, .45), smoothstep(.08, .8, mk.g)); c *= 1. - mk.b * 1.05; diffuseColor.rgb *= c;`)
      .replace(normalChunk(), pbr ? `vec3 gN; gN.xy = mix(texture2D(normalMap, P / 2.6).xy, texture2D(uDirtN, P / 3.1).xy, k) * 2. - 1.; gN.xy *= normalScale * (1. - smoothstep(25., 70., length(vViewPosition))); normal = normalize(normal + (viewMatrix * vec4(gN.x, 0., -gN.y, 0.)).xyz * .85);` : normalChunk())
      .replace('float roughnessFactor = roughness * texture2D( normalMap, vNormalMapUv ).b;', 'float roughnessFactor = mix(.95, .62, smoothstep(.2, .9, mk.g));')
      .replace('#include <emissivemap_fragment>', `float rim = abs(length(P) - uField.x); totalEmissiveRadiance += vec3(1., .66, .2) * uGlow * (exp(-rim * 4.) * .4 + exp(-rim * .8) * .05);`); } });
  const n = TERRAIN.n, parts = 6, per = Math.ceil((n - 1) / parts), h = TERRAIN.size / 2; let N = null;
  { const g = new THREE.BufferGeometry(), p = new Float32Array(n * n * 3), idx = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) p.set([i * TERRAIN.step - h, TERRAIN.H[j * n + i], j * TERRAIN.step - h], (j * n + i) * 3); for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); N = g.attributes.normal.array; g.dispose(); }
  for (let v = 0; v < parts; v++) for (let u = 0; u < parts; u++) { const i0 = u * per, j0 = v * per, i1 = Math.min(n - 1, i0 + per), j1 = Math.min(n - 1, j0 + per), w = i1 - i0 + 1, p = [], q = [], uv = [], idx = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * n + i, x = i * TERRAIN.step - h, z = j * TERRAIN.step - h; p.push(x, TERRAIN.H[k], z); q.push(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]); uv.push(x / 2.6, z / 2.6); }
    for (let j = 0; j < j1 - j0; j++) for (let i = 0; i < i1 - i0; i++) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m); }
}

// ================= Céu, montanhas e penhasco em volta =================
function skyMesh(boost = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(560, 40, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { map: { value: TEX.sky }, sun: { value: SUN }, haze: { value: HAZE }, turn: { value: Math.atan2(SUN.z, SUN.x) / (2 * Math.PI) }, boost: { value: boost } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vP; uniform sampler2D map; uniform vec3 sun, haze; uniform float turn, boost;
      void main(){ vec3 d = normalize(vP); float a = atan(d.z, d.x) / 6.2831853 + .5 - turn, y = asin(clamp(d.y, -1., 1.)) / 1.5707963, k = pow(max(y, 0.), .8);
        vec2 e = vec2(dFdx(a), dFdy(a)); e -= floor(e + .5); vec3 c = textureGrad(map, vec2(a, clamp(k, .004, .995)), vec2(e.x, dFdx(k)), vec2(e.y, dFdy(k))).rgb;
        c = pow(c, vec3(1.05)) * 1.25; float s = max(dot(d, sun), 0.); c += vec3(1., .78, .42) * (pow(s, 1400.) * 14. + pow(s, 60.) * .35 + pow(s, 7.) * .16);
        c = mix(c, haze * 1.02 + vec3(.28, .16, .02) * pow(s, 4.), 1. - smoothstep(-.02, .13, d.y)); gl_FragColor = vec4(c * boost, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
  m.renderOrder = -2; m.frustumCulled = false; return m;
}
const squareAt = (u, s) => { const k = (u % 1 + 1) % 1 * 4, side = Math.floor(k), t = (k - side) * 2 - 1; return side === 0 ? [t * s, -s] : side === 1 ? [s, t * s] : side === 2 ? [-t * s, s] : [-s, -t * s]; };
const cliffTop = (x, z) => 9 + noise(x * .04, z * .04, 2) * 7 + noise(x * .19, z * .19, 5) * 1.8, hill = (x, z) => { const s = Math.max(Math.abs(x), Math.abs(z)), k = clamp((s - EDGE) / 190, 0, 1); return cliffTop(x, z) + k * 42 * noise(x * .012 + 9, z * .012) + k * k * 26; };
function ring(rows, columns, point) { const p = [], u = [], idx = [], w = columns + 1; rows.forEach((r, j) => { for (let i = 0; i <= columns; i++) { const v = point(i / columns, r, j); p.push(v[0], v[1], v[2]); u.push(v[3], v[4]); } }); for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < columns; i++) { const a = j * w + i; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; }
const mossy = tone => (x, y, z, nx, ny) => { const foot = mix(.55, 1, smooth(0, .8, y - TERRAIN.at(clamp(x, -EDGE, EDGE), clamp(z, -EDGE, EDGE)))), moss = smooth(.55, .95, ny) * smooth(.35, .62, noise(x * .6, z * .6, 4)) * .8, v = tone * foot * mix(.88, 1.1, noise(x * .8, y * .8, z * .8)); return [mix(v, .62 * tone, moss), mix(v, .78 * tone, moss), mix(v, .36 * tone, moss)]; };
function addSurroundings(scene, tier) {
  const levels = [-1, 1, 3, 5.4, 8, 1e3], cols = 4 * 110, cliff = ring(levels, cols, (u, y, j) => { const [ex, ez] = squareAt(u, EDGE), g = TERRAIN.at(ex, ez), top = cliffTop(ex, ez), h = j === levels.length - 1 ? top : g + y, r = noise(ex * .9 + 200, h * .5, ez * .9 + 200), out = j === 0 ? 0 : r * .9 + (h - g) * .12 + (j === levels.length - 1 ? .8 : 0), [x, z] = squareAt(u, EDGE + out); return [x, h, z, u * 4 * SIZE / 4.6, h / 4.6]; });
  const flat = cliff.toNonIndexed(); flat.computeVertexNormals(); const P = flat.attributes.position, N = flat.attributes.normal, C = [], tone = mossy(1.05); for (let i = 0; i < P.count; i++) C.push(...tone(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), Math.abs(N.getY(i)) * 1.4)); flat.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const wall = new THREE.Mesh(flat, surface(tier, 'rock', { side: THREE.DoubleSide, bump: 1.2 })); wall.receiveShadow = true; wall.castShadow = true; scene.add(wall);
  const hills = ring([EDGE + .5, 169, 174, 184, 200, 225, 260, 310, 380], 180, (u, s) => { const [x, z] = squareAt(u, s); return [x, hill(x, z) + (s < 168 ? -1.6 : 0), z, x / 8, z / 8]; }); scene.add(new THREE.Mesh(hills, new THREE.MeshLambertMaterial({ map: TEX.moss, color: 0xb5c088, side: THREE.DoubleSide })));
  const mp = [], mc = [], seg = 150, low = HAZE.clone().multiplyScalar(.92), high = new THREE.Color(0x8f97a6), snow = new THREE.Color(0xf3e2c6), peak = i => { const a = i / seg * 6.283, k = noise(Math.cos(a) * 3.1 + 5, Math.sin(a) * 3.1 + 5) * .7 + noise(i * .31, 3) * .2 + noise(i * .9, 8) * .1; return 70 + k * k * 210; };
  for (let i = 0; i < seg; i++) for (const [k, t] of [[i, 0], [i + 1, 0], [i, .62], [i + 1, 0], [i + 1, .62], [i, .62], [i, .62], [i + 1, .62], [i, 1], [i + 1, .62], [i + 1, 1], [i, 1]]) { const a = (k % seg) / seg * 6.283, r = 520 - t * 40 * noise(k * .7, 2), h = peak(k % seg) * t; mp.push(Math.cos(a) * r, h - 4, Math.sin(a) * r); const c = low.clone().lerp(high, t * .8).lerp(snow, t === 1 ? smooth(120, 170, h) * .8 : 0); mc.push(c.r, c.g, c.b); }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3)); mg.setAttribute('color', new THREE.Float32BufferAttribute(mc, 3)); const mountains = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); mountains.renderOrder = -1; scene.add(mountains);
}

// ================= Água =================
function addWater(scene, clock, tier) {
  const p = [], e = [], y = (x, z) => TERRAIN.at(x, z) + .05, quad = (a, b, c, d) => { for (const v of [a, b, c, b, d, c]) { p.push(v[0], y(v[0], v[1]), v[1]); e.push(v[2]); } };
  const line = new THREE.CatmullRomCurve3(CREEK.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal').getPoints(210).filter(v => Math.abs(v.x) <= EDGE + 1), across = [-1, -.6, -.25, .25, .6, 1], half = CREEK_HALF + .3;
  const rows = line.map((v, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z); return across.map(k => [v.x - (b.z - a.z) / L * k * half, v.z + (b.x - a.x) / L * k * half, 1 - Math.abs(k)]); }), inPond = v => ((v[0] - POND[0]) / POND[2]) ** 2 + ((v[1] - POND[1]) / POND[3]) ** 2 < .8;
  for (let i = 1; i < rows.length; i++) if (!inPond(rows[i][2]) || !inPond(rows[i - 1][2])) for (let k = 1; k < across.length; k++) quad(rows[i - 1][k - 1], rows[i - 1][k], rows[i][k - 1], rows[i][k]);
  const spot = (i, r) => { const a = i / 44 * 6.283, w = 1 + (noise(Math.cos(a) * 2 + 4, Math.sin(a) * 2 + 4) - .5) * .16 * r; return [POND[0] + Math.cos(a) * POND[2] * r * w, POND[1] + Math.sin(a) * POND[3] * r * w, clamp((1.05 - r) * 2.4, 0, 1)]; }, rings = [0, .25, .5, .7, .88, 1.05]; for (let j = 1; j < rings.length; j++) for (let i = 0; i < 44; i++) quad(spot(i, rings[j - 1]), spot(i + 1, rings[j - 1]), spot(i, rings[j]), spot(i + 1, rings[j]));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('edge', new THREE.Float32BufferAttribute(e, 1));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), sun: { value: SUN }, uTime: clock, sky: { value: TEX.sky }, turn: { value: Math.atan2(SUN.z, SUN.x) / (2 * Math.PI) } },
    vertexShader: 'varying vec3 vW; varying float vEdge; attribute float edge;\n#include <fog_pars_vertex>\nvoid main(){ vEdge = edge; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: `varying vec3 vW; varying float vEdge; uniform vec3 sun; uniform float uTime, turn; uniform sampler2D sky;\n#include <fog_pars_fragment>
      float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
      float wv(vec2 p){ return n(p) + .5 * n(p * 2.3 + uTime * .4)${TIERS[tier].water ? ' + .25 * n(p * 5.1 - uTime * .7)' : ''}; }
      void main(){ vec2 p = vW.xz * 1.6 + vec2(-uTime * .55, uTime * .08); float e = .1, a = wv(p), b = wv(p + vec2(e, 0)), c = wv(p + vec2(0, e)); vec3 N = normalize(vec3((a - b) * .5, 1., (a - c) * .5)), V = normalize(cameraPosition - vW), R = reflect(-V, N); R.y = abs(R.y); float f = .05 + .95 * pow(1. - max(dot(N, V), 0.), 4.);
        vec3 deep = mix(vec3(.13, .13, .07), vec3(.03, .085, .075), smoothstep(.1, .8, vEdge)), up = ${TIERS[tier].water ? 'textureLod(sky, vec2(atan(R.z, R.x) / 6.2831853 + .5 - turn, clamp(asin(R.y) / 1.5707963, .01, .98)), 2.).rgb * 1.1' : 'vec3(.5, .56, .6)'}; vec3 col = mix(deep, up, clamp(f, 0., .85)); col += vec3(1., .82, .5) * pow(max(dot(R, sun), 0.), 140.) * 2.4; col += vec3(.45) * smoothstep(.2, .03, abs(vEdge - .1 - a * .05)) * .2;
        gl_FragColor = vec4(col, smoothstep(0., .22, vEdge) * mix(.7, .94, smoothstep(.2, .9, vEdge)));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}` });
  const m = new THREE.Mesh(g, mat); m.renderOrder = 2; scene.add(m);
}

// ================= Capim: um tapete que anda com a câmera, todo na placa de vídeo =================
function addGrass(scene, tier, clock) {
  const T = TIERS[tier], R = rng(41), side = T.reach * 2, p = [], uv = [], root = [], kind = [], idx = [];
  for (let i = 0; i < T.grass; i++) { const x = R() * side, z = R() * side, a = R() * 3.14, h = .15 + R() * .13, w = .22 + R() * .2, k = R(); for (let q = 0; q < 2; q++) { const t = a + q * 1.57, dx = Math.cos(t) * w, dz = Math.sin(t) * w, v = p.length / 3; for (const [u, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { p.push(dx * u, y * h * 1.55, dz * u); uv.push(u / 2 + .5, y * .66); root.push(x, z); kind.push(k); } idx.push(v, v + 1, v + 2, v, v + 2, v + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(p.length).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('root', new THREE.Float32BufferAttribute(root, 2)); g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 1)); g.setIndex(idx);
  const mat = new THREE.MeshLambertMaterial({ map: TEX.tuft, alphaTest: .36, side: THREE.DoubleSide }), eye = { value: new THREE.Vector2() };
  mat.onBeforeCompile = s => { Object.assign(s.uniforms, { uTime: clock, uEye: eye, uHeight: { value: heightTexture() }, uMask: { value: groundMask() }, uMoss: { value: TEX.moss } });
    s.vertexShader = `attribute vec2 root; attribute float kind; uniform float uTime; uniform vec2 uEye; uniform sampler2D uMask, uMoss; varying vec3 vTone; ${HEIGHT_GLSL}\n` + s.vertexShader.replace('#include <begin_vertex>', `
      vec2 at = mod(root - uEye + ${T.reach.toFixed(1)}, ${side.toFixed(1)}) - ${T.reach.toFixed(1)} + uEye; float away = distance(at, uEye); vec3 mk = texture2D(uMask, vec2(at.x, -at.y) / ${SIZE.toFixed(1)} + .5).rgb;
      float wild = texture2D(uMoss, at / 71.).g, mid = texture2D(uMoss, at.yx / 23.).r, keep = step(mk.r * 1.6 + mk.g * 1.4, .55 + kind * .4) * step(mk.b, .34) * step(${(OBELISK.clear + 1.4).toFixed(1)}, length(at)) * step(max(abs(at.x), abs(at.y)), ${(EDGE - .3).toFixed(1)}) * step(kind, .55 + wild * 1.6);
      float size = keep * (1. - smoothstep(${(T.reach * .6).toFixed(1)}, ${T.reach.toFixed(1)}, away)) * (.7 + wild * .9); vec3 transformed = position * size; float gust = sin(uTime * 1.3 + at.x * .21 + at.y * .17) * .6 + sin(uTime * 3.1 + at.x * 1.1) * .4; transformed.xz += gust * position.y * position.y * .5; transformed += vec3(at.x, groundY(at) - .02, at.y);
      vTone = mix(vec3(.62, .78, .5), vec3(1.1, .96, .56), smoothstep(.18, .42, wild)) * mix(.8, 1.2, kind) * mix(.45, 1.15, uv.y * 1.5);`);
    s.fragmentShader = 'varying vec3 vTone;\n' + s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= vTone;'); };
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return cam => eye.value.set(cam.x, cam.z);
}

// ================= Construções e objetos =================
// Junta tudo por material e por quadrante: poucas chamadas de desenho e o que está atrás do jogador é pulado.
function sorter(scene) { const bags = new Map(); return { bag(mat, x, z) { const k = mat.uuid + (Math.floor((x + 168) / 84) * 10 + Math.floor((z + 168) / 84)); if (!bags.has(k)) bags.set(k, [mat, new Bag()]); return bags.get(k)[1]; }, flush(cast = true) { for (const [mat, b] of bags.values()) { const m = new THREE.Mesh(b.geometry(), mat); m.castShadow = cast && !mat.transparent; m.receiveShadow = true; scene.add(m); } bags.clear(); } }; }
const turnOf = b => Math.atan2(-b.s, b.c);
// Caixa com a textura em tamanho real, nas direções da própria peça.
function block(w, h, d, size, shift = 0, sx = 1, sy = 1, sz = 1) { const g = new THREE.BoxGeometry(w, h, d, sx, sy, sz), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; for (let i = 0; i < P.count; i++) { const nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i)), x = P.getX(i), y = P.getY(i), z = P.getZ(i); U.setXY(i, ((nx > .5 ? z : x) + shift) / size, ((ny > .5 ? z : y) + shift * .37) / size); } return g; }
function addObjects(scene, tier) {
  const S = sorter(scene), M = {}, mat = (k, tex, o) => M[k] ||= surface(tier, tex, o), high = tier !== 'low';
  const house = v => mat('plaster' + v, 'plaster', { color: [0xfff1d8, 0xf0e2c8, 0xdfe5e2, 0xf6dcbc][v % 4] }), stone = mat('stone', 'stone', { bump: 1.3 }), wood = mat('wood', 'planks', { color: 0xf0d8b8 }), boards = mat('boards', 'boards', { color: 0xe6d6bd }), red = mat('red', 'boards', { color: 0xc07a5c }), tiles = mat('tiles', 'tiles', { side: THREE.DoubleSide }), rock = mat('rock', 'rock', { bump: 1.25 }), steel = mat('steel', 'steel', { rough: .9, metalness: .25 }), bark = mat('bark', 'bark'), dark = mat('dark', 'paving', { color: 0x4a4038 }), hay = mat('hay', 'dirt', { color: 0xffd98a }), bag = mat('bag', 'dirt', { color: 0xe2d2a8, bump: .6 }), rubber = mat('rubber', 'paving', { color: 0x37342f, rough: 1 }), floorM = mat('floor', 'planks', { color: 0xb59a7c });
  const paint = [0x9fb3bd, 0xc9b07a, 0xa9b38d].map((c, i) => mat('paint' + i, 'paint', { color: c, rough: .8, metalness: .3 })), R = rng(77);
  // sombreado de contato: escuro junto do chão e sob beirais
  const foot = (b, base, top = 3) => { const g = TERRAIN.at(b.x, b.z); return (x, y) => { const v = base * mix(.5, 1, smooth(-.1, .9, y - g)) * mix(1, .78, smooth(top - .7, top, y - g)); return [v, v * .985, v * .95]; }; };
  const put = (b, geo, m, color, lx = 0, ly = 0, lz = 0, rx = 0, rz = 0, ry = 0) => S.bag(m, b.x, b.z).add(geo, new THREE.Matrix4().multiplyMatrices(at(b.x, 0, b.z, 0, turnOf(b)), at(lx, ly, lz, rx, ry, rz)), color);
  const midY = b => (b.y0 + b.y1) / 2;
  for (const b of BOXES) { const w = b.hw * 2, d = b.hd * 2, h = b.y1 - b.y0, sh = b.x * 1.7 + b.z * .9, tone = .86 + noise(b.x * .5, b.z * .5, 3) * .28;
    if (b.kind === 'plaster') put(b, block(w, h, d, 3, sh, 1, h > 1.5 ? 4 : 1), house(b.v), foot(b, 1.12), 0, midY(b));
    else if (b.kind === 'logs') { if (!high) { put(b, block(w, h, d, 2, sh, 1, 2), wood, foot(b, 1), 0, midY(b)); continue; } const along = w >= d, L = along ? w : d, n = Math.max(1, Math.round(h / .3)); for (let i = 0; i < n; i++) { const g = new THREE.CylinderGeometry(h / n * .56, h / n * .56, L, 7, 1, false), U = g.attributes.uv; for (let q = 0; q < U.count; q++) U.setXY(q, U.getX(q) * .55 + i * .37, U.getY(q) * L / 2); put(b, g, bark, foot(b, .95 + (i % 3) * .06), 0, b.y0 + (i + .5) * h / n, 0, along ? 0 : Math.PI / 2, along ? Math.PI / 2 : 0); } }
    else if (b.kind === 'boards') put(b, block(w, h, d, 1.9, sh, 1, h > 1.5 ? 4 : 1), b.v === 1 ? red : boards, foot(b, 1.05, 4.6), 0, midY(b));
    else if (b.kind === 'stone') { const g = block(w, h, d, 2, sh, 2, h > 1 ? 3 : 1, 1), P = g.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) > h / 2 - .01) P.setY(i, h / 2 + (noise(P.getX(i) * 2.1 + sh, P.getZ(i) * 3, 7) - .5) * .22); g.computeVertexNormals(); put(b, g, stone, foot(b, 1.1), 0, midY(b)); }
    else if (b.kind === 'rubble') { for (let i = 0; i < 5; i++) { const s = .35 + R() * .5; S.bag(stone, b.x, b.z).add(rockGeometry(Math.min(w * s * 1.3, w), Math.min(d * s * 1.3, d), (b.y1 - TERRAIN.at(b.x, b.z)) * (.6 + R() * .4), i + b.x), at(b.x + (R() - .5) * w * .5, TERRAIN.at(b.x, b.z), b.z + (R() - .5) * d * .5, 0, R() * 3), [.9, .87, .82], worldUV(1.6)); } }
    else if (b.kind === 'table') { put(b, block(w, .06, d, 1.4, sh), wood, [1, 1, 1], 0, b.y1 - .03); for (const u of [-1, 1]) for (const v of [-1, 1]) put(b, block(.08, h - .06, .08, 1), wood, [.7, .7, .7], u * (b.hw - .08), midY(b) - .03, v * (b.hd - .08)); }
    else if (b.kind === 'crate') { const top = b.y1, base = Math.max(b.y0, TERRAIN.at(b.x, b.z) - .12), H = top - base, y = base + H / 2, c = [tone, tone * .96, tone * .9]; put(b, block(w - .06, H - .04, d - .06, 1.3, sh), wood, c.map(v => v * .8), 0, y); for (const u of [-1, 1]) for (const v of [-1, 1]) put(b, block(.1, H, .1, .8), boards, c, u * (b.hw - .05), y, v * (b.hd - .05)); for (const v of [-1, 1]) for (const s of [-1, 1]) { put(b, block(w, .1, .03, .8), boards, c, 0, y + s * (H / 2 - .05), v * (b.hd - .012)); put(b, block(.03, .1, d, .8), boards, c, v * (b.hw - .012), y + s * (H / 2 - .05), 0); } for (const v of [-1, 1]) put(b, block(Math.hypot(w, H) * .82, .09, .02, .8), boards, c.map(q => q * .92), 0, y, v * (b.hd - .012), 0, Math.atan2(H, w)); }
    else if (b.kind === 'hay') put(b, block(w, h, d, .9, sh), hay, foot(b, 1), 0, midY(b));
    else if (b.kind === 'post' || b.kind === 'rail') put(b, block(w, h, d, .9, sh), boards, [tone * .95, tone * .9, tone * .82], 0, midY(b), 0, 0, b.kind === 'rail' ? (noise(b.x, b.z, 4) - .5) * .03 : 0);
    else if (b.kind === 'bridge') { const n = Math.round(w / .34); for (let i = 0; i < n; i++) put(b, block(w / n - .03, .09, d, 1.2, i * .7), wood, [tone, tone, tone], (i + .5) * w / n - w / 2, b.y1 - .045); for (const k of [-1, 1]) put(b, block(w, .22, .2, 1.2), wood, [.6, .6, .6], 0, b.y1 - .2, k * (b.hd - .3)); }
    else if (b.kind === 'rock') S.bag(rock, b.x, b.z).add(rockGeometry(w, d, h, sh), at(b.x, b.y0, b.z, 0, turnOf(b)), mossy(1.12 * tone), worldUV(2.7));
    else if (b.kind === 'log') { const g = new THREE.CylinderGeometry(b.hd * .96, b.hd * 1.02, w, 12, 1), U = g.attributes.uv; for (let i = 0; i < 26; i++) U.setY(i, U.getY(i) * w / 1.8); put(b, g, bark, foot(b, .95), 0, b.y1 - b.hd, 0, 0, Math.PI / 2); }
    else if (b.kind === 'stump') { const g = new THREE.CylinderGeometry(b.hw * .95, b.hw * 1.12, h, 11, 1); put(b, g, bark, foot(b, .95), 0, midY(b)); const t = new THREE.CircleGeometry(b.hw * .93, 11); t.rotateX(-Math.PI / 2); put(b, t, wood, [1.35, 1.2, .95], 0, b.y1 + .005); }
    else if (b.kind === 'barrel') { const g = TERRAIN.at(b.x, b.z), H = b.y1 - g, m = paint[b.v % 3]; put(b, new THREE.CylinderGeometry(b.hw, b.hw, H, 16, 1), m, foot(b, 1), 0, g + H / 2); for (const k of [.02, .35, .67, .98]) put(b, new THREE.CylinderGeometry(b.hw + .014, b.hw + .014, .035, 16, 1), m, [.75, .75, .75], 0, g + H * k); }
  }
  const at2 = (o, lx, lz) => [o.x + lx * o.c - lz * o.s, o.z + lx * o.s + lz * o.c], local = (o, geo, m, color, lx, y, lz, rx = 0, ry = 0, rz = 0) => S.bag(m, o.x, o.z).add(geo, new THREE.Matrix4().multiplyMatrices(at(o.x, o.y, o.z, 0, turnOf(o)), at(lx, y, lz, rx, ry, rz)), color);
  for (const b of BUILDINGS) { const white = [1, .97, .9];
    if (b.rise) { const half = (b.d + .7) / 2, L = b.w + .5, slope = Math.hypot(half, b.rise), a = Math.atan2(b.rise, half), wall = b.type === 'house' ? house(b.v) : b.type === 'cabin' ? wood : b.v === 1 ? red : boards, cover = b.type === 'barn' ? steel : b.type === 'cabin' ? wood : tiles;
      for (const s of [-1, 1]) { const g = block(L, .1, slope, 2.6, b.x); local(b, g, cover, (x, y) => { const v = .82 + noise(x * .7, y * 1.4, 5) * .4; return [v, v, v]; }, 0, b.h + b.rise / 2 + .03, s * half / 2, s * a); }
      const n = b.type === 'house' ? 3 : 2.2; for (const s of [-1, 1]) { const x = s * (b.w / 2 - .02), H = b.rise * .97, D = half - .3, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -D, 0, 0, D, 0, H, 0, 0, 0, D, 0, 0, -D, 0, H, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([s, 0, 0, s, 0, 0, s, 0, 0, s, 0, 0, s, 0, 0, s, 0, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([-D / n, 0, D / n, 0, 0, H / n, D / n, 0, -D / n, 0, 0, H / n], 2)); if (s < 0) { const P = g.attributes.position.array; for (let i = 0; i < 18; i += 9) for (let q = 0; q < 3; q++) [P[i + q], P[i + 3 + q]] = [P[i + 3 + q], P[i + q]]; } local(b, g, wall, [.95, .93, .88], x, b.h, 0); for (const v of [-1, 1]) local(b, block(.09, .16, slope, 1.2), wood, [.75, .7, .62], x + s * .25, b.h + b.rise / 2 - .06, v * half / 2, v * a); }
      local(b, block(L - .1, .05, half * 2 - .3, 1.8), floorM, [.7, .68, .64], 0, b.h + .02, 0); }
    if (b.type === 'house' || b.type === 'cabin') { const o = b.type === 'cabin' ? .8 : 1.3, z = b.d / 2 - .15, x = b.w / 2 - .15, frame = (lx, lz, w, y0, y1, side) => { const T = .36, c = [.8, .74, .66]; for (const k of [-1, 1]) local(b, side ? block(T, y1 - y0 + .1, .09, 1) : block(.09, y1 - y0 + .1, T, 1), wood, c, side ? lx : lx + k * w / 2, (y0 + y1) / 2, side ? lz + k * w / 2 : lz); for (const y of y0 > 0 ? [y0, y1] : [y1]) local(b, side ? block(T + .04, .09, w + .2, 1) : block(w + .2, .09, T + .04, 1), wood, c, lx, y, lz); };
      for (const s of [-1, 1]) { frame(s * o, s * z, 1.5, 0, 2.25, false); frame(-s * 2.3, s * z, 1.3, .95, 2.15, false); frame(s * x, s * .4, 1.3, .95, 2.15, true); }
      if (b.type === 'house') local(b, block(1, 1.3, .8, 1.6), stone, [.9, .88, .84], b.w * .27, b.h + b.rise * .72 + .15, -b.d * .18); }
    if (b.type !== 'silo' && b.type !== 'well') local(b, block(b.w - .1, .06, b.d - .1, 2.2), b.type === 'barn' || b.type === 'shed' ? hay : floorM, b.type === 'ruined' ? [.55, .52, .47] : [.72, .68, .62], 0, .0, 0);
    if (b.type === 'shed') local(b, block(b.w + .5, .1, b.d + .5, 2.4), steel, white, 0, 2.57, 0);
    if (b.type === 'silo') { local(b, new THREE.CylinderGeometry(1.42, 1.42, 7.5, 20, 1, false), steel, (x, y) => { const v = mix(.55, 1.1, smooth(0, 2, y - b.y)); return [v, v, v]; }, 0, 3.6, 0); local(b, new THREE.ConeGeometry(1.6, 1.3, 20), steel, [.9, .85, .8], 0, 8, 0); for (let i = 1; i < 6; i++) local(b, new THREE.CylinderGeometry(1.46, 1.46, .07, 20, 1), steel, [.6, .58, .55], 0, i * 1.25, 0); }
    if (b.type === 'well') { local(b, new THREE.CylinderGeometry(.8, .84, .95, 16, 1, true), stone, white, 0, .42, 0); const r = new THREE.RingGeometry(.52, .86, 16); r.rotateX(-Math.PI / 2); local(b, r, stone, [1.1, 1.05, 1], 0, .9, 0); const w = new THREE.CircleGeometry(.53, 16); w.rotateX(-Math.PI / 2); local(b, w, dark, [.25, .3, .32], 0, .72, 0); } }
  // Veículos: chapa arredondada dentro das mesmas medidas que seguram o tiro
  for (const v of VEHICLES) { const m = paint[(v.v + (v.type === 'car' ? 0 : v.type === 'pickup' ? 1 : 2)) % 3], glass = [.16, .19, .21];
    const hull = (len, w, y0, y1, lx, lz, c = [1, 1, 1], taper = 0, mt = m) => { const g = block(len, y1 - y0, w, 1.6, lx, 6, 3, 4), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const u = P.getX(i) / len * 2, t = P.getY(i) / (y1 - y0) + .5, q = P.getZ(i) / w * 2; P.setX(i, P.getX(i) * (1 - taper * t * .32 - .03 * q * q * Math.abs(u))); P.setZ(i, P.getZ(i) * (1 - (taper ? .12 : .05) * t - .05 * u * u)); P.setY(i, P.getY(i) - (t > .9 ? .05 * u * u * u * u : 0)); } g.computeVertexNormals(); local(v, g, mt, c, lx, (y0 + y1) / 2, lz); };
    const wheel = (lx, lz, r) => { const g = new THREE.CylinderGeometry(r, r, .24, 18, 1); g.rotateX(Math.PI / 2); local(v, g, rubber, [1, 1, 1], lx, r - .02, lz); const c = new THREE.CylinderGeometry(r * .55, r * .55, .26, 12, 1); c.rotateX(Math.PI / 2); local(v, c, steel, [.7, .65, .6], lx, r - .02, lz); };
    if (v.type === 'car') { hull(4.2, 1.72, .28, .92, 0, 0); hull(2.1, 1.46, .9, 1.44, -.25, 0, glass, .55, rubber); hull(1.35, 1.2, 1.4, 1.46, -.25, 0); for (const q of [-1.32, 1.32]) for (const k of [-.74, .74]) wheel(q, k, .32); for (const k of [-1, 1]) for (const e of [-1, 1]) local(v, block(.05, .13, .3, 1), steel, e > 0 ? [1.5, 1.4, 1.1] : [.9, .2, .12], e * 2.05, .72, k * .58); }
    else if (v.type === 'pickup') { hull(5, 1.86, .3, 1.02, 0, 0); hull(1.6, 1.66, 1, 1.68, .35, 0, glass, .5, rubber); hull(1.1, 1.4, 1.63, 1.71, .35, 0); for (const k of [-1, 1]) local(v, block(1.95, .34, .1, 1.6), m, [.95, .95, .95], -1.5, 1.19, k * .88); local(v, block(.1, .34, 1.86, 1.6), m, [.95, .95, .95], -2.45, 1.19, 0); for (const q of [-1.5, 1.6]) for (const k of [-.8, .8]) wheel(q, k, .39); for (const k of [-1, 1]) local(v, block(.05, .16, .3, 1), steel, [1.5, 1.4, 1.1], 2.46, .82, k * .65); }
    else if (v.type === 'tractor') { hull(1.9, .82, .3, 1.35, .95, 0); hull(1.2, 1, .3, 1.05, -.6, 0, [.8, .8, .8]); local(v, block(1.25, .1, 1.35, 1.6), m, [1, 1, 1], -.75, 2.1, 0); for (const u of [-1.3, -.2]) for (const k of [-.6, .6]) local(v, block(.07, 1.05, .07, 1), steel, [.7, .7, .7], u, 1.55, k); for (const k of [-.82, .82]) wheel(-.75, k, .72); for (const k of [-.62, .62]) wheel(1.45, k, .38); local(v, new THREE.CylinderGeometry(.05, .05, .7, 8), rubber, [1, 1, 1], 1.3, 1.65, .25); }
    else { local(v, block(4.4, .14, 2.1, 1.4), wood, [.9, .86, .8], 0, .7, 0); local(v, block(4.2, .3, .9, 1.4), rubber, [.8, .8, .8], 0, .48, 0); for (const k of [-1, 1]) for (const y of [.88, 1.14]) local(v, block(4.4, .18, .06, 1.4), wood, [1, .95, .9], 0, y, k * 1.02); local(v, block(.06, .48, 2.1, 1.4), wood, [.9, .86, .8], 2.17, 1.02, 0); for (const q of [-.5, .45]) for (const k of [-.9, .9]) wheel(q, k, .36); } }
  for (const [x, z, c, s, y0] of HAY) { const o = { x, z, c, s, y: y0 ?? TERRAIN.at(x, z) }, g = new THREE.CylinderGeometry(.68, .68, 1.28, 20, 1); g.rotateZ(Math.PI / 2); local(o, g, hay, (px, py) => { const v = mix(.6, 1.1, smooth(0, .8, py - o.y)); return [v, v, v]; }, 0, .67, 0); for (const k of [-.35, 0, .35]) { const r = new THREE.CylinderGeometry(.69, .69, .03, 20, 1, true); r.rotateZ(Math.PI / 2); local(o, r, hay, [.6, .5, .4], k, .67, 0); } }
  for (const b of BOXES) if (b.kind === 'sandbag') { const L = b.hw * 2, base = TERRAIN.at(b.x, b.z), H = b.y1 - base, rows = Math.max(1, Math.round(H / .27)); for (let r = 0; r < rows; r++) { const n = Math.max(1, Math.round(L / .62)); for (let i = 0; i < n; i++) { const g = new THREE.SphereGeometry(.5, 8, 6), P = g.attributes.position; for (let q = 0; q < P.count; q++) P.setXYZ(q, Math.sign(P.getX(q)) * Math.pow(Math.abs(P.getX(q)) * 2, .55) / 2, P.getY(q), Math.sign(P.getZ(q)) * Math.pow(Math.abs(P.getZ(q)) * 2, .6) / 2); g.computeVertexNormals(); g.scale(L / n * 1.06, H / rows * 1.25, b.hd * 2 * (r % 2 ? .94 : 1)); const v = .8 + R() * .3; put(b, g, bag, [v, v * .97, v * .9], (i + .5) * L / n - L / 2 + (r % 2 ? .08 : -.05), base + (r + .5) * H / rows, 0, 0, (R() - .5) * .08); } } }
  S.flush();
}

// ================= Árvores, arbustos e capim alto =================
function addNature(scene, tier, clock) {
  const T = TIERS[tier], R = rng(61), leafMat = k => wind(new THREE.MeshLambertMaterial({ map: TEX[k], vertexColors: true, alphaTest: .4, side: THREE.DoubleSide }), clock), mats = { oak: leafMat('oak'), lime: leafMat('lime'), birch: leafMat('birchleaf'), pine: leafMat('pine') }, bark = surface(tier, 'bark', { color: 0xd8c4a4 }), birch = surface(tier, 'birch', { color: 0xf2eee4 });
  const broad = [[[0, 7.2, 0, 2.3], [2, 6.1, .6, 1.9], [-1.8, 6.2, 1, 1.9], [.4, 5.8, -2, 1.8], [-.8, 5.6, 1.9, 1.6], [.9, 8.5, .3, 1.6]], [[0, 7.8, 0, 2.2], [1.7, 6.4, 1.2, 1.8], [-1.9, 6.8, -.5, 1.8], [.6, 6, -1.8, 1.7], [-.2, 9.2, .3, 1.5]], [[0, 6.6, 0, 2.2], [2.4, 5.7, -.5, 1.7], [-2.4, 5.7, .3, 1.7], [.2, 5.5, 2.2, 1.7], [-.4, 5.6, -2.2, 1.7], [1, 7.6, .8, 1.6]]], tall = [[[0, 6.8, 0, 1.3], [.7, 5.5, .4, 1.2], [-.7, 5.3, -.4, 1.2], [.1, 8.1, -.1, 1]], [[.2, 7.1, 0, 1.3], [-.7, 5.8, .5, 1.2], [.7, 5.2, -.4, 1.1], [0, 8.3, .1, .9]]];
  const near = [...broad.map((b, i) => crown(b, tier === 'low' ? 12 : 26, tier === 'low' ? 2.6 : 1.9, 70 + i, 3.9)), ...tall.map((b, i) => crown(b, tier === 'low' ? 9 : 20, tier === 'low' ? 1.8 : 1.35, 81 + i, 3.7)), pineCrown(90, 19, 2.1, 11.8, 2.5), pineCrown(91, 21, 2, 13.4, 2.4), pineCrown(92, 17, 2.2, 10.4, 2.6)];
  const far = [...broad.map((b, i) => crown(b, 7, 3.1, 70 + i, 3.9)), ...tall.map((b, i) => crown(b, 6, 2.1, 81 + i, 3.7)), pineCrown(90, 6, 2.6, 11.4, 3), pineCrown(91, 6, 2.4, 13, 2.8), pineCrown(92, 6, 2.8, 10, 3.2)];
  const trunks = [trunkGeometry(6.6, .42, 5, 1), trunkGeometry(7.6, .3, 0, 3), trunkGeometry(11, .16, 0, 4)], kindOf = v => v < 3 ? 0 : v < 5 ? 1 : 2, skin = [mats.oak, mats.lime, mats.oak, mats.birch, mats.birch, mats.pine, mats.pine, mats.pine], trees = [], c = new THREE.Color();
  const plant = (x, y, z, w, v, k) => { const t = R(), tone = v < 5 ? [mix(.7, 1.12, t), mix(.82, 1.02, R()), mix(.5, .72, R())] : [mix(.72, .95, t), mix(.8, .98, R()), mix(.6, .8, R())]; if (v < 3 && R() < .1) { tone[0] = 1.5; tone[1] = .92; tone[2] = .4; } trees.push({ x, z, v, crown: at(x, y - .05, z, 0, R() * 6.283, 0, k, k * (.94 + R() * .14), k), trunk: at(x, y - .15, z, 0, Math.floor(R() * 4) * Math.PI / 2, 0, w, k, w), tone }); };
  for (const b of BOXES) if (b.kind === 'tree') { const w = b.hw * 2, v = b.v; plant(b.x, TERRAIN.at(b.x, b.z), b.z, w, v, v < 3 ? .8 + w * .4 : v < 5 ? .95 + R() * .2 : .74 + w * .62); }
  const inside = trees.length; for (let i = 0, n = 0; i < 4000 && n < (tier === 'low' ? 200 : 460); i++) { const [x, z] = squareAt(R(), 167 + R() * R() * 150); if (noise(x * .025, z * .025, 4) < .34) continue; const v = R() < .7 ? 5 + Math.floor(R() * 3) : Math.floor(R() * 3), k = 1.1 + R() * .8; plant(x, hill(x, z) - .5, z, .8 * k, v, k); n++; }
  const cap = v => trees.filter(t => t.v === v).length, make = (g, m, n) => { const q = new THREE.InstancedMesh(g, m, Math.max(1, n)); q.count = 0; q.frustumCulled = false; q.castShadow = q.receiveShadow = true; q.setColorAt(0, c.set(0xffffff)); scene.add(q); return q; };
  const A = near.map((g, v) => make(g, skin[v], cap(v))), B = far.map((g, v) => make(g, skin[v], cap(v))), C = trunks.map((g, k) => make(g, k === 1 ? birch : bark, trees.filter(t => kindOf(t.v) === k).length)); let lx = 1e9, lz = 1e9, all = true;
  // perto: copa cheia; longe: copa com poucas folhas grandes, no mesmo contorno
  function sortTrees(cam) { if (!all && Math.hypot(cam.x - lx, cam.z - lz) < 5) return; lx = cam.x; lz = cam.z; for (const m of [...A, ...B, ...C]) m.count = 0; for (const t of trees) { const m = all && trees.indexOf(t) < inside || (t.x - cam.x) ** 2 + (t.z - cam.z) ** 2 < T.near ** 2 ? A[t.v] : B[t.v], k = C[kindOf(t.v)]; m.setColorAt(m.count, c.setRGB(...t.tone)); m.setMatrixAt(m.count++, t.crown); k.setColorAt(k.count, c.setScalar(1)); k.setMatrixAt(k.count++, t.trunk); } for (const m of [...A, ...B, ...C]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
  // Iguais em todas as qualidades: quem se esconde aqui fica igualmente escondido para todos.
  const bushes = [0, 1, 2].map(i => crown([[0, .55, 0, .55], [.45, .42, .2, .45], [-.43, .44, .1, .46], [.05, .4, -.45, .43]], 13, .8, 95 + i, .22)); bushes.forEach((g, i) => { const list = BUSHES.filter(b => b[3] === i), m = new THREE.InstancedMesh(g, i === 1 ? mats.oak : mats.lime, list.length); list.forEach(([x, z, s], k) => { m.setMatrixAt(k, at(x, TERRAIN.at(x, z) - .06, z, 0, R() * 6.283, 0, s)); m.setColorAt(k, c.setRGB(mix(.65, .95, R()), mix(.72, .92, R()), .55)); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); });
  const q = new Bag(); for (let i = 0; i < 3; i++) { const g = new THREE.PlaneGeometry(1.25, 1.25); g.translate(0, .6, 0); q.add(g, at(0, 0, 0, 0, i * Math.PI / 3), (x, y) => { const v = mix(.5, 1.05, y / 1.2); return [v, v * .96, v * .8]; }); } const rg = q.geometry(), N = rg.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 1, 0);
  const reed = wind(new THREE.MeshLambertMaterial({ map: TEX.reed, vertexColors: true, alphaTest: .35, side: THREE.DoubleSide }), clock, { amount: .1, grass: 1 }), reeds = new THREE.InstancedMesh(rg, reed, REEDS.length); REEDS.forEach(([x, z, s], k) => { reeds.setMatrixAt(k, at(x, TERRAIN.at(x, z) - .04, z, 0, R() * 3, 0, s)); reeds.setColorAt(k, c.setRGB(mix(.85, 1.15, R()), mix(.85, 1.05, R()), .75)); }); reeds.receiveShadow = true; reeds.frustumCulled = false; scene.add(reeds);
  return { sort: sortTrees, settle() { all = false; lx = 1e9; } };
}

// ================= Cena pronta =================
// renderer é usado para gerar o reflexo do próprio céu.
export function build(tier, renderer) {
  const T = TIERS[tier], scene = new THREE.Scene(), clock = { value: 0 }, quiet = still(); scene.fog = new THREE.Fog(HAZE, 70, 560);
  const sky = skyMesh(); scene.add(sky);
  if (T.pbr) { const s = new THREE.Scene(), ball = skyMesh(1); s.add(ball); const g = new THREE.Mesh(new THREE.CircleGeometry(400, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4d4a30 })); g.position.y = -20; s.add(g); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(s, 0, .5, 800).texture; scene.environmentIntensity = .75; pm.dispose(); }
  const sun = new THREE.DirectionalLight(0xffd294, T.pbr ? 3.9 : 3.5), box = 172; sun.position.copy(SUN).multiplyScalar(260); sun.castShadow = true; sun.shadow.mapSize.set(T.shadow, T.shadow); Object.assign(sun.shadow.camera, { left: -box, right: box, top: 118, bottom: -118, near: 20, far: 520 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias = -.0006; sun.shadow.normalBias = tier === 'high' ? .09 : .16; sun.shadow.radius = 1.6; scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xb9d0ee, 0x8d7a52, T.pbr ? 1.15 : 2));
  const fx = createFx(scene, { tier, T, TEX, SUN, HAZE, clock, surface, heightTexture, HEIGHT_GLSL });
  addTerrain(scene, tier, fx); addSurroundings(scene, tier); addWater(scene, clock, tier); addObjects(scene, tier); const nature = addNature(scene, tier, clock), carpet = addGrass(scene, tier, clock);
  let shadowDone = false;
  const frame = cam => { if (!quiet) clock.value = performance.now() / 1000 % 3600; carpet(cam.position); nature.sort(cam.position); if (shadowDone === true) return; if (shadowDone === 1) { nature.settle(); shadowDone = true; } else shadowDone = 1; };
  scene.onBeforeRender = (_r, _s, camera) => frame(camera);
  return { scene, sun, tier, honor: fx, clock, tex: TEX };
}
export function dispose(r) { r.scene.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) m?.dispose?.(); }); r.scene.environment?.dispose(); r.sun.shadow.map?.dispose(); r.honor.dispose?.(); for (const k in r.tex) if (r.tex !== TEX) r.tex[k].dispose(); }
