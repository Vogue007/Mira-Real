// Modo Extração no 3D: círculo de 2 m no chão, feixe até a torre, centelhas e o clarão de quem saiu.
// Só desenho: não entra na colisão, no tiro nem no relógio, e as paredes escondem tudo normalmente.
import * as THREE from 'three';
import { WORLD, PLAZA_Y } from './honor-place.js?v=2'; // do mapa em uso

const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n', TOP = 11.24, OUT = 1300;
const MOVE = 'gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.);';
export function createExtractionFx(lite) {
  const all = new Map(), time = { value: 0 }, SEG = lite ? 32 : 64; let home = null;
  // A luz soma e cobre só um pouco do fundo, para o dourado aparecer também de dia.
  const glow = (vertexShader, fragmentShader, uniforms) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uTime: time, ...uniforms }, vertexShader, fragmentShader });
  function make(e) {
    const U = { uShow: { value: 0 }, uK: { value: 0 }, uFlash: { value: 0 } }, group = new THREE.Group(), own = [], R = e.r; group.position.set(e.x, e.y, e.z);
    const put = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; m.frustumCulled = false; group.add(m); own.push(geo, mat); return m; };
    // No relevo o círculo acompanha a ladeira; em uma laje ou passarela ele é plano.
    const land = Math.abs(WORLD.terrain.at(e.x, e.z) - e.y) < .6, high = (x, z) => land ? WORLD.terrain.at(e.x + x, e.z + z) - e.y : 0;
    const p = [], q = [], idx = [], radii = [0, .5, .8, 1.04]; for (const k of radii) for (let i = 0; i <= SEG; i++) { const a = i / SEG * Math.PI * 2, x = Math.sin(a) * R * k, z = -Math.cos(a) * R * k; p.push(x, high(x, z) + .06, z); q.push(i / SEG, k); }
    for (let j = 0; j < radii.length - 1; j++) for (let i = 0; i < SEG; i++) { const v = j * (SEG + 1) + i; idx.push(v, v + 1, v + SEG + 1, v + 1, v + SEG + 2, v + SEG + 1); }
    const floor = new THREE.BufferGeometry(); floor.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); floor.setAttribute('uv', new THREE.Float32BufferAttribute(q, 2)); floor.setIndex(idx);
    const disc = glow('varying vec2 vUv; void main(){ vUv = uv; ' + MOVE + ' }', `varying vec2 vUv; uniform float uTime, uShow, uK, uFlash; void main(){ float r = vUv.y, a = vUv.x;
      float rim = smoothstep(.035, .012, abs(r - .985)), inner = smoothstep(.02, .006, abs(r - .84)) * step(.5, fract(a * 18. + uTime * .25)), done = step(a, uK) * smoothstep(.055, .03, abs(r - .915)), haze = smoothstep(0., 1., r) * .16;
      float k = (rim * 1.25 + inner * .7 + done * 1.35 + haze * (.8 + .4 * sin(uTime * 4.)) + uFlash * (1. - r) * .8) * uShow; gl_FragColor = vec4(mix(vec3(1., .62, .14), vec3(1., .88, .5), done + rim * .5) * k, min(.8, k * .62));${END}}`, U); disc.polygonOffset = true; disc.polygonOffsetFactor = disc.polygonOffsetUnits = -4; put(floor, disc, 4);
    // Cortina baixa de luz na beirada (abaixo do joelho, para nunca esconder alguém); no fim ela sobe em um clarão rápido.
    const w = [], wq = [], wi = []; for (let i = 0; i <= SEG; i++) { const a = i / SEG * Math.PI * 2, x = Math.sin(a) * R, z = -Math.cos(a) * R, y = high(x, z); w.push(x, y, z, x, y, z); wq.push(i / SEG, 0, i / SEG, 1); if (i < SEG) wi.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const wall = new THREE.BufferGeometry(); wall.setAttribute('position', new THREE.Float32BufferAttribute(w, 3)); wall.setAttribute('uv', new THREE.Float32BufferAttribute(wq, 2)); wall.setIndex(wi);
    put(wall, glow('varying vec2 vUv; uniform float uFlash; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); w.y += uv.y * (.55 + uFlash * 7.); gl_Position = projectionMatrix * viewMatrix * w; }', `varying vec2 vUv; uniform float uTime, uShow, uFlash; void main(){ float k = pow(1. - vUv.y, 2.2) * (.42 + .2 * sin(vUv.x * 75. + uTime * 3.) + uFlash * .8) * uShow; gl_FragColor = vec4(vec3(1., .7, .24) * k, min(.6, k * .5));${END}}`, U), 7);
    // Feixe: sai da beirada do lado da torre, passa por cima da cabeça de quem joga e termina no cristal.
    const L = Math.hypot(e.x, e.z) || 1, from = new THREE.Vector3(-e.x / L * R, high(-e.x / L * R, -e.z / L * R) + .1, -e.z / L * R), to = new THREE.Vector3(-e.x, PLAZA_Y + TOP - e.y, -e.z), N = 24, b = [], bq = [], bi = [], d = to.clone().sub(from), long = d.length(); d.normalize();
    for (let i = 0; i <= N; i++) { const v = from.clone().lerp(to, i / N); for (const s of [-1, 1]) { b.push(v.x, v.y, v.z); bq.push(i / N, s); } if (i < N) bi.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const line = new THREE.BufferGeometry(); line.setAttribute('position', new THREE.Float32BufferAttribute(b, 3)); line.setAttribute('uv', new THREE.Float32BufferAttribute(bq, 2)); line.setIndex(bi);
    put(line, glow('varying vec2 vUv; uniform vec3 uDir; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vec3 side = normalize(cross(uDir, cameraPosition - w.xyz) + vec3(1e-5)); w.xyz += side * uv.y * mix(.16, .34, uv.x); gl_Position = projectionMatrix * viewMatrix * w; }', `varying vec2 vUv; uniform float uTime, uShow, uLong, uFlash; void main(){ float e = max(0., 1. - abs(vUv.y)), run = pow(.5 + .5 * sin(vUv.x * uLong * .55 - uTime * 9.), 3.); float soft = pow(e, 2.), hot = pow(e, 9.), ends = smoothstep(0., .02, vUv.x); float k = (soft * (.34 + run * .5) + hot * (.9 + run * .8) + uFlash * soft) * ends * uShow; gl_FragColor = vec4(mix(vec3(1., .62, .16), vec3(1., .93, .7), hot) * k, min(.85, k * .6));${END}}`, { ...U, uDir: { value: d }, uLong: { value: long } }), 8);
    // Centelhas que sobem dentro do círculo.
    const n = lite ? 14 : 44, seed = new Float32Array(n * 4), size = { value: 600 }; for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    const dots = new THREE.BufferGeometry(); dots.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); dots.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    const spark = glow(`attribute vec4 seed; uniform float uTime, uSize, uFlash; varying float vA; void main(){ float k = fract(uTime * (.25 + seed.z * .3) + seed.y), a = seed.x * 6.2832 + uTime * .8, r = ${R.toFixed(2)} * mix(1., .35 + seed.w * .5, k); vec4 v = viewMatrix * modelMatrix * vec4(cos(a) * r, k * (1.2 + uFlash * 6.), sin(a) * r, 1.); vA = sin(k * 3.1416); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uSize * (.03 + seed.z * .04) / max(.8, -v.z), 1.5, 26.); }`, `varying float vA; uniform float uShow, uFlash; void main(){ float d = length(gl_PointCoord - .5), k = smoothstep(.5, .05, d) * vA * uShow * (.8 + uFlash); gl_FragColor = vec4(vec3(1., .78, .36) * k, k * .5);${END}}`, { ...U, uSize: size });
    const motes = new THREE.Points(dots, spark); motes.renderOrder = 7; motes.frustumCulled = false; group.add(motes); own.push(dots, spark);
    return { group, own, U, size, at: performance.now(), end: 0, ok: false };
  }
  const drop = (id, o) => { o.group.removeFromParent(); for (const x of o.own) x.dispose(); all.delete(id); };
  return {
    get count() { return all.size; },
    begin(id, e) { this.stop(id); const old = all.get(id); if (old) drop(id, old); all.set(id, { e, ...make(e) }); },
    stop(id, ok) { const o = all.get(id); if (o && !o.end) { o.end = performance.now(); o.ok = !!ok; } },
    frame(scene) { const now = performance.now(); time.value = now / 1000 % 1000; if (home !== scene) home = scene;
      for (const [id, o] of all) { if (scene && o.group.parent !== scene) scene.add(o.group); const past = o.end ? now - o.end : 0, last = o.ok ? OUT : 260; if (o.end && past > last) { drop(id, o); continue; }
        o.U.uK.value = o.ok ? 1 : Math.max(0, Math.min(1, (now - o.e.from) / (o.e.until - o.e.from))); o.U.uShow.value = Math.min(1, (now - o.at) / 250) * (o.end ? 1 - past / last : 1); o.U.uFlash.value = o.ok ? past / last : 0; o.size.value = innerHeight * .9; } },
    clear() { for (const [id, o] of [...all]) drop(id, o); home = null; },
  };
}
