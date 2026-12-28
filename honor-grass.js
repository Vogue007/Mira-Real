// Grama do Vale Verde feita com o modelo "Grass Bermuda 01" (Poly Haven, CC0), em versão leve para celular.
// Dois tamanhos numa malha só: moitas em cartões até o alcance da qualidade e plantas em volume perto do jogador.
// É só desenho: não segura tiro nem jogador, e o capim alto (REEDS) continua igual em todas as qualidades.
import * as THREE from 'three';
import { SIZE, EDGE } from './honor-layout.js?v=1';
import { OBELISK } from './honor-config.js?v=1';
import { TIERS, TEX, rng, heightTexture, HEIGHT_GLSL } from './honor-kit.js?v=2';
import { PLANTS } from './honor-grass-data.js?v=1';

const PLAN = { low: { cards: 2600, plants: 0, near: 1 }, medium: { cards: 8000, plants: 1500, near: 5 }, high: { cards: 23000, plants: 5200, near: 8 } };

export function addBermuda(scene, tier, clock, groundMask) {
  const T = TIERS[tier], N = PLAN[tier], R = rng(41), p = [], uv = [], root = [], kind = [], idx = [];
  const put = (x, y, z, u, v, rx, rz, reach, k) => { p.push(x, y, z); uv.push(u, v); root.push(rx, rz, reach); kind.push(k); };
  for (let i = 0; i < N.cards; i++) { const x = R() * T.reach * 2, z = R() * T.reach * 2, a = R() * 3.14, h = .34 + R() * .14, w = .34 + R() * .16, k = R();
    for (let q = 0; q < 2; q++) { const t = a + q * 1.57, c = R() * 8 | 0, u0 = .5 + (c & 1) * .25, v0 = 1 - (c >> 1) * .25, flip = R() < .5, n = kind.length;
      for (const [u, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) put(Math.cos(t) * w * u, y * h, Math.sin(t) * w * u, u0 + .25 * ((flip ? -u : u) * .485 + .5), v0 - .249 + y * .243, x, z, T.reach, k);
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3); } }
  for (let i = 0; i < N.plants; i++) { const [P, U, F] = PLANTS[R() * PLANTS.length | 0], x = R() * N.near * 2, z = R() * N.near * 2, a = R() * 6.28, c = Math.cos(a), s = Math.sin(a), h = .0019 + R() * .0011, k = R() * .8, n = kind.length;
    for (let q = 0; q < P.length / 3; q++) put((P[q * 3] * c + P[q * 3 + 2] * s) * h, P[q * 3 + 1] * h, (P[q * 3 + 2] * c - P[q * 3] * s) * h, U[q * 2] / 8190, 1 - U[q * 2 + 1] / 4095, x, z, N.near, k);
    for (const f of F) idx.push(n + f); }
  const n = kind.length, up = new Int8Array(n * 3); for (let i = 0; i < n; i++) up[i * 3 + 1] = 127;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(up, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(uv.map(v => Math.round(v * 65535))), 2, true)); g.setAttribute('root', new THREE.Float32BufferAttribute(root, 3)); g.setAttribute('kind', new THREE.BufferAttribute(new Uint8Array(kind.map(v => v * 255)), 1, true)); g.setIndex(idx);
  const map = TEX.bermuda, mat = new THREE.MeshLambertMaterial({ map, alphaTest: .4, side: THREE.DoubleSide }), eye = { value: new THREE.Vector2() };
  mat.onBeforeCompile = s => { Object.assign(s.uniforms, { uTime: clock, uEye: eye, uHeight: { value: heightTexture() }, uMask: { value: groundMask() }, uMoss: { value: TEX.moss } });
    s.vertexShader = `attribute vec3 root; attribute float kind; uniform float uTime; uniform vec2 uEye; uniform sampler2D uMask, uMoss; varying vec3 vTone; ${HEIGHT_GLSL}\n` + s.vertexShader.replace('#include <begin_vertex>', `
      float reach = root.z; vec2 at = mod(root.xy - uEye + reach, reach * 2.) - reach + uEye; float away = distance(at, uEye); vec3 mk = texture2D(uMask, vec2(at.x, -at.y) / ${SIZE.toFixed(1)} + .5).rgb;
      float wild = texture2D(uMoss, at / 71.).g, keep = step(mk.r * 1.6 + mk.g * 1.4, .55 + kind * .4) * step(mk.b, .34) * step(${(OBELISK.clear + 1.4).toFixed(1)}, length(at)) * step(max(abs(at.x), abs(at.y)), ${(EDGE - .3).toFixed(1)}) * step(kind, .55 + wild * 1.6);
      float size = keep * (1. - smoothstep(reach * .6, reach, away)) * (.7 + wild * .9); vec3 transformed = position * size;
      float gust = sin(uTime * 1.3 + at.x * .21 + at.y * .17) * .6 + sin(uTime * 3.1 + at.x * 1.1) * .4; transformed.xz += gust * position.y * position.y * .5; transformed += vec3(at.x, groundY(at) - .015, at.y);
      vTone = mix(vec3(3., 3.2, 2.5), vec3(4.5, 3.6, 2.4), smoothstep(.18, .42, wild)) * mix(.8, 1.2, kind) * mix(.62, 1.2, min(1., position.y * 4.));`);
    // de longe as folhas finas somem no recorte: o ganho por nível da textura mantém a moita cheia
    s.fragmentShader = 'varying vec3 vTone;\n' + s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('#include <map_fragment>', `#include <map_fragment>
      vec2 tx = vMapUv * vec2(${map.image.width}., ${map.image.height}.); float lod = .5 * log2(max(dot(dFdx(tx), dFdx(tx)), dot(dFdy(tx), dFdy(tx)))); diffuseColor.a *= 1. + max(0., lod) * .2; diffuseColor.rgb *= vTone;`); };
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return cam => eye.value.set(cam.x, cam.z);
}
