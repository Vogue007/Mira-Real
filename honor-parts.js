// Peças das cenas do Morro do Sol e da Área Industrial: caixas com textura, janelas, veículos, árvores e chão.
// Tudo o que segura tiro é desenhado com as medidas da própria caixa do mapa.
import * as THREE from 'three';
import { Bag, at, crown, trunkGeometry, noise } from './public-map.js?v=3';
import { SIZE } from './honor-build.js?v=1';
import { TERRAIN } from './honor-place.js?v=2';
import { TIERS, TEX, mix, clamp, smooth, rng, surface, wind, sorter, turnOf, block, normalChunk } from './honor-kit.js?v=3';
import { createVehicles } from './honor-vehicles.js?v=3';

// ================= Chão: distância até as ruas e sombra de contato =================
const masks = new Map();
// Vermelho: distância até o meio da rua; verde: até o meio do beco ou trilho (8 m = 255); azul: sombra junto das caixas.
export function distanceMask(key, first, second, boxes, skip = []) {
  if (masks.has(key)) return masks.get(key); const n = 1024, step = 4, m = n / step + 1, s = SIZE / n, A = new Float32Array(m * m), C = new Float32Array(m * m), c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), img = g.createImageData(n, n), D = img.data;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const x = i * step * s - SIZE / 2, z = j * step * s - SIZE / 2; A[j * m + i] = first(x, z); C[j * m + i] = second(x, z); }
  const read = (Q, i, j) => { const x = i / step, y = j / step, a = x | 0, b = y | 0, u = x - a, v = y - b, q = b * m + a; return mix(mix(Q[q], Q[q + 1], u), mix(Q[q + m], Q[q + m + 1], u), v); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 4; D[k] = 255 * clamp(read(A, i, j) / 8, 0, 1); D[k + 1] = 255 * clamp(read(C, i, j) / 8, 0, 1); D[k + 3] = 255; }
  g.putImageData(img, 0, 0); g.globalCompositeOperation = 'lighter';
  for (const b of boxes) { if (skip.includes(b.kind) || b.y0 > TERRAIN.at(b.x, b.z) + .8) continue; const pad = .8; g.save(); g.translate((b.x + SIZE / 2) / s, (b.z + SIZE / 2) / s); g.rotate(Math.atan2(b.s, b.c));
    for (const [e, k] of [[pad, 40], [pad * .55, 50], [.12, 50]]) { g.fillStyle = `rgb(0,0,${k})`; g.fillRect(-(b.hw + e) / s, -(b.hd + e) / s, (b.hw + e) * 2 / s, (b.hd + e) * 2 / s); } g.restore(); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; masks.set(key, t); return t;
}
// Material do chão. paint: trecho GLSL que recebe P (metros), mk (máscara) e escreve vec3 c, float wet (0 a 1) e vec2 bumpUV.
export function groundMaterial(tier, key, { mask, uniforms, head = '', paint, fx }) {
  const pbr = TIERS[tier].pbr, m = surface(tier, key, { vertexColors: false, bump: .8, envMapIntensity: .5, patch: s => {
    Object.assign(s.uniforms, { uMask: { value: mask }, uField: fx.field, uGlow: fx.ring }, uniforms);
    s.vertexShader = 'varying vec3 vWorld;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWorld = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = `varying vec3 vWorld; uniform sampler2D uMask; uniform vec2 uField; uniform float uGlow;\n${head}\n` + s.fragmentShader.replace('#include <map_fragment>', `
      vec2 P = vWorld.xz; vec3 mk = texture2D(uMask, vec2(P.x, -P.y) / ${SIZE.toFixed(1)} + .5).rgb; float da = mk.r * 8., db = mk.g * 8., far = smoothstep(30., 90., length(vViewPosition)); vec3 c = vec3(1.); float wet = 0.; vec2 gN = vec2(0.);
      ${paint}
      c *= 1. - mk.b * .85; diffuseColor.rgb *= c;`)
      .replace(normalChunk(), pbr ? 'gN = (gN * 2. - 1.) * normalScale * (1. - far); normal = normalize(normal + (viewMatrix * vec4(gN.x, 0., -gN.y, 0.)).xyz * .85);' : normalChunk())
      .replace('float roughnessFactor = roughness * texture2D( normalMap, vNormalMapUv ).b;', 'float roughnessFactor = mix(.94, .12, wet);')
      .replace('#include <emissivemap_fragment>', 'float rim = abs(length(P) - uField.x); totalEmissiveRadiance += vec3(1., .66, .2) * uGlow * (exp(-rim * 4.) * .4 + exp(-rim * .8) * .05);'); } });
  m.customProgramCacheKey = () => 'nh-ground-' + key; return m;
}

// ================= Caixa de ferramentas de uma cena =================
export function createParts(scene, tier) {
  const S = sorter(scene), F = sorter(scene, 42, tier === 'high' ? 85 : tier === 'medium' ? 60 : 38), M = {}, pbr = TIERS[tier].pbr, high = tier === 'high', low = tier === 'low', R = rng(77);
  const mat = (k, tex, o) => M[k] ||= surface(tier, tex, o);
  // sem textura: a cor vem de cada peça
  const flat = (k, o = {}) => M[k] ||= pbr ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, metalness: 0, envMapIntensity: .75, ...o }) : new THREE.MeshLambertMaterial({ vertexColors: true, side: o.side ?? THREE.FrontSide });
  const cards = (k, o = {}) => M['card' + k] ||= (pbr ? new THREE.MeshStandardMaterial({ map: TEX[k], vertexColors: true, alphaTest: .5, roughness: .62, envMapIntensity: .75, polygonOffset: true, polygonOffsetFactor: -1, ...o }) : new THREE.MeshLambertMaterial({ map: TEX[k], vertexColors: true, alphaTest: .5, polygonOffset: true, polygonOffsetFactor: -1, ...o }));
  const grey = v => [v, v * .985, v * .95], midY = b => (b.y0 + b.y1) / 2;
  const foot = (b, base, top = 3) => { const g = TERRAIN.at(b.x, b.z), c = Array.isArray(base) ? base : grey(base); return (x, y) => { const v = mix(.52, 1, smooth(-.1, .9, y - g)) * mix(1, .8, smooth(top - .7, top, y - g)); return [c[0] * v, c[1] * v, c[2] * v]; }; };
  const put = (b, geo, m, color, lx = 0, y = 0, lz = 0, rx = 0, rz = 0, ry = 0) => S.bag(m, b.x, b.z).add(geo, new THREE.Matrix4().multiplyMatrices(at(b.x, 0, b.z, 0, turnOf(b)), at(lx, y, lz, rx, ry, rz)), color);
  const tiny = (b, geo, m, color, lx = 0, y = 0, lz = 0, rx = 0, rz = 0, ry = 0) => F.bag(m, b.x, b.z).add(geo, new THREE.Matrix4().multiplyMatrices(at(b.x, 0, b.z, 0, turnOf(b)), at(lx, y, lz, rx, ry, rz)), color); // enfeite: some de longe
  const whole = (b, m, size, color, sx = 1, sy = 1, sz = 1) => put(b, block(b.hw * 2, b.y1 - b.y0, b.hd * 2, size, b.x * 1.7 + b.z * .9, sx, sy, sz), m, color, 0, midY(b));
  // Quadro da folha de janelas, com o centro em (lx, y, lz), virado para fora (ry). cell: posição na imagem de 4 x 4.
  const card = (o, sheet, cell, w, h, lx, y, lz, ry = 0, color = [1, 1, 1]) => { const g = new THREE.PlaneGeometry(w, h), U = g.attributes.uv, i = cell % 4, j = Math.floor(cell / 4), e = .004; for (let q = 0; q < 4; q++) U.setXY(q, (i + mix(e, 1 - e, U.getX(q))) / 4, 1 - (j + mix(1 - e, e, U.getY(q))) / 4); put(o, g, cards(sheet), color, lx, y, lz, 0, 0, ry); };
  const crate = (b, wood, boards) => { const w = b.hw * 2, d = b.hd * 2, top = b.y1, base = Math.max(b.y0, TERRAIN.at(b.x, b.z) - .12), H = top - base, y = base + H / 2, t = .86 + noise(b.x * .5, b.z * .5, 3) * .28, c = [t, t * .96, t * .9]; put(b, block(w - .06, H - .04, d - .06, 1.3, b.x), wood, c.map(v => v * .8), 0, y); if (low) return;
    for (const u of [-1, 1]) for (const v of [-1, 1]) tiny(b, block(.1, H, .1, .8), boards, c, u * (b.hw - .05), y, v * (b.hd - .05)); for (const v of [-1, 1]) for (const s of [-1, 1]) { tiny(b, block(w, .1, .03, .8), boards, c, 0, y + s * (H / 2 - .05), v * (b.hd - .012)); tiny(b, block(.03, .1, d, .8), boards, c, v * (b.hw - .012), y + s * (H / 2 - .05), 0); } for (const v of [-1, 1]) tiny(b, block(Math.hypot(w, H) * .82, .09, .02, .8), boards, c.map(q => q * .92), 0, y, v * (b.hd - .012), 0, Math.atan2(H, w)); };
  const barrel = (b, m, color) => { const g = Math.max(b.y0, TERRAIN.at(b.x, b.z) - .1), H = b.y1 - g, n = low ? 10 : 16; put(b, new THREE.CylinderGeometry(b.hw, b.hw, H, n, 1), m, foot(b, color, 9), 0, g + H / 2); if (!low) for (const k of [.02, .35, .67, .98]) tiny(b, new THREE.CylinderGeometry(b.hw + .014, b.hw + .014, .035, n, 1), m, color.map(v => v * .75), 0, g + H * k); };
  const sandbag = (b, m, color = [1, 1, 1]) => { const L = b.hw * 2, base = TERRAIN.at(b.x, b.z), H = b.y1 - base, rows = Math.max(1, Math.round(H / .27)); for (let r = 0; r < rows; r++) { const n = Math.max(1, Math.round(L / .62)); for (let i = 0; i < n; i++) { const g = new THREE.SphereGeometry(.5, low ? 5 : 7, low ? 4 : 5), P = g.attributes.position; for (let q = 0; q < P.count; q++) P.setXYZ(q, Math.sign(P.getX(q)) * Math.pow(Math.abs(P.getX(q)) * 2, .55) / 2, P.getY(q), Math.sign(P.getZ(q)) * Math.pow(Math.abs(P.getZ(q)) * 2, .6) / 2); g.computeVertexNormals(); g.scale(L / n * 1.06, H / rows * 1.25, b.hd * 2 * (r % 2 ? .94 : 1)); const v = .8 + R() * .3; put(b, g, m, color.map(q => q * v), (i + .5) * L / n - L / 2 + (r % 2 ? .08 : -.05), base + (r + .5) * H / rows, 0, 0, (R() - .5) * .08); } } };
  // Casco arredondado feito de cortes ao longo do comprimento: [x, de, até, meia largura].
  const loft = (cuts, round = 4, n = low ? 10 : 18) => { const p = [], u = [], idx = [], w = n + 1; for (const [x, y0, y1, half] of cuts) for (let i = 0; i <= n; i++) { const a = i / n * 6.28319, c = Math.cos(a), s = Math.sin(a), e = 2 / round; p.push(x, (y0 + y1) / 2 + Math.sign(s) * Math.pow(Math.abs(s), e) * (y1 - y0) / 2, Math.sign(c) * Math.pow(Math.abs(c), e) * half); u.push(x / 2, i / n * 2); }
    for (let j = 0; j < cuts.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } for (const [j, flip] of [[0, 1], [cuts.length - 1, 0]]) for (let i = 1; i < n - 1; i++) flip ? idx.push(j * w, j * w + i, j * w + i + 1) : idx.push(j * w, j * w + i + 1, j * w + i);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); g.computeVertexNormals(); const N = g.attributes.normal; for (let j = 0; j < cuts.length; j++) { const a = j * w, b = a + n, v = [0, 1, 2].map(k => N.array[a * 3 + k] + N.array[b * 3 + k]), L = Math.hypot(...v) || 1; N.setXYZ(a, v[0] / L, v[1] / L, v[2] / L); N.setXYZ(b, v[0] / L, v[1] / L, v[2] / L); } return g; };
  // Veículos em duas versões: a caprichada só perto do jogador; de longe, uma simples, de um material só. Cada quadrado do mapa mostra uma das duas.
  const REACH = tier === 'high' ? 46 : tier === 'medium' ? 34 : 20, CELL = 28, squares = new Map(); let seenX = 1e9, seenZ = 1e9;
  const square = b => { const k = Math.floor(b.x / CELL) + ',' + Math.floor(b.z / CELL); if (!squares.has(k)) squares.set(k, { bags: [new Map(), new Map()], meshes: [[], []] }); return squares.get(k); };
  const into = level => (b, geo, m, color, lx = 0, y = 0, lz = 0, rx = 0, rz = 0, ry = 0) => { const bags = square(b).bags[level]; if (!bags.has(m)) bags.set(m, new Bag()); bags.get(m).add(geo, new THREE.Matrix4().multiplyMatrices(at(b.x, 0, b.z, 0, turnOf(b)), at(lx, y, lz, rx, ry, rz)), color); };
  const plainFar = () => flat('far', { roughness: .45, metalness: .05, envMapIntensity: 1 }), putNear = into(0), putFar = into(1), near = createVehicles({ put: putNear, tiny: low ? tiny : putNear, flat, low }), away = createVehicles({ put: putFar, tiny: () => {}, flat: plainFar, low: true, far: true });
  const hullOf = (v, far) => (cuts, c, round, m = flat('body')) => (far ? putFar : putNear)(v, loft(cuts.map(([x, a, b, w]) => [x, v.y + a, v.y + b, w]), round, far ? 8 : undefined), far ? plainFar() : m, c), both = (name, hull) => (v, ...a) => { near[name](v, ...a, ...(hull ? [hullOf(v)] : [])); away[name](v, ...a, ...(hull ? [hullOf(v, true)] : [])); };
  const flushF = F.flush, nearF = F.near; F.flush = () => { flushF(); for (const q of squares.values()) { q.box = new THREE.Box3(); q.bags.forEach((bags, level) => { for (const [m, bag] of bags) { const mesh = new THREE.Mesh(bag.geometry(), m); mesh.castShadow = !level; mesh.receiveShadow = true; mesh.visible = !level; mesh.geometry.computeBoundingBox(); q.box.union(mesh.geometry.boundingBox); q.meshes[level].push(mesh); scene.add(mesh); } }); q.bags = null; } };
  F.near = cam => { nearF(cam); if (Math.hypot(cam.x - seenX, cam.z - seenZ) < 2) return; seenX = cam.x; seenZ = cam.z; for (const { box: b, meshes } of squares.values()) { const on = Math.hypot(Math.max(0, b.min.x - seenX, seenX - b.max.x), Math.max(0, b.min.z - seenZ, seenZ - b.max.z)) < REACH; for (const m of meshes[0]) m.visible = on; for (const m of meshes[1]) m.visible = !on; } };
  return { S, F, M, R, mat, flat, cards, grey, midY, foot, put, tiny, whole, card, crate, barrel, sandbag, loft, wheel: both('wheel'), vehicle: both('vehicle'), tractor: both('tractor', true), loader: both('loader', true), forklift: both('forklift', true), low, high, pbr };
}

// ================= Árvores e moitas =================
export function addGreen(scene, tier, clock, { sun, trees, bushes, far = [], tone = [1, 1, 1] }) {
  const T = TIERS[tier], low = tier === 'low', R = rng(61), c = new THREE.Color(), leaf = k => wind(new THREE.MeshLambertMaterial({ map: TEX[k], vertexColors: true, alphaTest: .4, side: THREE.DoubleSide }), clock, { sun }), mats = [leaf('oak'), leaf('lime')], bark = surface(tier, 'bark', { color: 0xd8c4a4 });
  const shapes = [[[0, 4.6, 0, 1.7], [1.4, 3.9, .5, 1.4], [-1.3, 4, .7, 1.4], [.3, 3.8, -1.4, 1.3], [.4, 5.7, .2, 1.2]], [[0, 5, 0, 1.6], [1.2, 4.1, .9, 1.3], [-1.3, 4.4, -.4, 1.3], [.4, 3.9, -1.3, 1.2]], [[0, 4.2, 0, 1.6], [1.7, 3.7, -.4, 1.3], [-1.7, 3.7, .2, 1.3], [.2, 3.6, 1.6, 1.2], [-.3, 3.6, -1.6, 1.2]]];
  const near = shapes.map((b, i) => crown(b, low ? 11 : 22, low ? 2 : 1.45, 70 + i, 2.5)), away = shapes.map((b, i) => crown(b, 6, 2.5, 70 + i, 2.6)), trunk = trunkGeometry(4.4, .42, 4, 1), list = [];
  const add = (x, y, z, v, w, k) => list.push({ x, z, v, crown: at(x, y - .05, z, 0, R() * 6.283, 0, k, k * (.94 + R() * .14), k), trunk: at(x, y - .15, z, 0, R() * 6.283, 0, w, k, w), tone: [mix(.62, 1, R()) * tone[0], mix(.78, 1, R()) * tone[1], mix(.42, .66, R()) * tone[2]] });
  for (const [x, y, z, v, w] of trees) if (v < 3) add(x, y, z, v, w, .75 + w * .8); const inside = list.length; for (const [x, y, z, k] of far) add(x, y, z, Math.floor(R() * 3), .5 * k, k);
  const make = (g, m, n) => { const q = new THREE.InstancedMesh(g, m, Math.max(1, n)); q.count = 0; q.frustumCulled = false; q.castShadow = q.receiveShadow = true; q.setColorAt(0, c.set(0xffffff)); scene.add(q); return q; }, A = near.map((g, v) => make(g, mats[v % 2], list.length)), Q = away.map((g, v) => make(g, mats[v % 2], list.length)), C = make(trunk, bark, list.length); let lx = 1e9, lz = 1e9, all = true;
  function sort(cam) { if (!all && Math.hypot(cam.x - lx, cam.z - lz) < 5) return; lx = cam.x; lz = cam.z; const G = [...A, ...Q, C]; for (const m of G) m.count = 0; list.forEach((t, i) => { const m = all && i < inside || (t.x - cam.x) ** 2 + (t.z - cam.z) ** 2 < T.near ** 2 ? A[t.v] : Q[t.v]; m.setColorAt(m.count, c.setRGB(...t.tone)); m.setMatrixAt(m.count++, t.crown); if (i < inside) { C.setColorAt(C.count, c.setScalar(1)); C.setMatrixAt(C.count++, t.trunk); } }); for (const m of G) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
  // Iguais em todas as qualidades: quem se esconde aqui fica igualmente escondido para todos.
  [0, 1, 2].map(i => crown([[0, .55, 0, .55], [.45, .42, .2, .45], [-.43, .44, .1, .46], [.05, .4, -.45, .43]], 13, .8, 95 + i, .22)).forEach((g, i) => { const L = bushes.filter(b => b[3] === i), m = new THREE.InstancedMesh(g, mats[i % 2], Math.max(1, L.length)); L.forEach(([x, z, s], k) => { m.setMatrixAt(k, at(x, TERRAIN.at(x, z) - .06, z, 0, R() * 6.283, 0, s)); m.setColorAt(k, c.setRGB(mix(.6, .95, R()) * tone[0], mix(.72, .95, R()) * tone[1], .5 * tone[2])); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); });
  return { sort, settle() { all = false; lx = 1e9; } };
}

// ================= Luz e reflexo do céu =================
export function addLight(scene, tier, renderer, { sun: dir, sky, color, power, up, down, fill, ground, env = .75, box = 200, tall = 150 }) {
  const T = TIERS[tier]; scene.add(sky(1));
  if (T.pbr) { const s = new THREE.Scene(); s.add(sky(1)); const g = new THREE.Mesh(new THREE.CircleGeometry(400, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: ground })); g.position.y = -20; s.add(g); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(s, 0, .5, 800).texture; scene.environmentIntensity = env; pm.dispose(); }
  const sun = new THREE.DirectionalLight(color, power * (T.pbr ? 1 : .9)); sun.position.copy(dir).multiplyScalar(300); sun.castShadow = true; sun.shadow.mapSize.set(T.shadow, T.shadow); Object.assign(sun.shadow.camera, { left: -box, right: box, top: tall, bottom: -tall, near: 20, far: 620 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias = -.0006; sun.shadow.normalBias = tier === 'high' ? .09 : .18; sun.shadow.radius = 1.6; scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(up, down, T.pbr ? fill : fill * 1.7)); return sun;
}
