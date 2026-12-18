// Arma em primeira pessoa em 3D (three.js): modelos .glb, balanço com o movimento do celular,
// coice, clarão, recarga, troca de arma e mira (ADS).
// A página principal chama window.VM3.* e, a cada quadro, VM3.sync({...}).
import * as THREE from 'three'; // mapeado no importmap da página
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/environments/RoomEnvironment.js';

const BASE = new URL('./models/', import.meta.url).href;

// Cada arma: arquivo, comprimento na cena, pose no quadril e na mira.
// O cano dos modelos aponta para -X; giramos -90° em Y para ele apontar para a frente (-Z).
const GUNS = {
  pistol: { file: 'pistol.glb', len: 0.21, my: 0.033, port: 0.0, hip: [0.085, -0.088, -0.28], ads: [0, -0.052, -0.3], yaw: 0.06, kick: 0.05, rise: 0.11 },
  rifle:  { file: 'fuzil.glb',  len: 0.68, my: 0.062, port: 0.06, hip: [0.12, -0.132, -0.38],  ads: [0, -0.065, -0.3], yaw: 0.05, kick: 0.025, rise: 0.035 },
  sniper: { file: 'rifle.glb',  len: 0.68, my: 0.05, port: 0.07, hip: [0.12, -0.13, -0.38], ads: [0, -0.06, -0.24], yaw: 0.05, kick: 0.07, rise: 0.12 },
};

let renderer, scene, camera, rig, gunHolder, flash, flashLight, cur = null, models = {}, last = performance.now();
const st = { wp: 'pistol', aiming: false, hidden: false };
const anim = { recoil: 0, reload: 0, reloadDur: 1, swap: 1, adsK: 0, hideK: 0, flashT: 0 };
// movimento do celular
const mot = { yawV: 0, pitchV: 0, rollV: 0, swayX: 0, swayY: 0, roll: 0, lastA: null, lastB: null, lastG: null, bob: 0, acc: 0 };

function makeFlashTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,235,1)'); r.addColorStop(.25, 'rgba(255,215,110,.95)'); r.addColorStop(.6, 'rgba(255,120,30,.45)'); r.addColorStop(1, 'rgba(255,80,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,230,150,.8)';
  for (let i = 0; i < 6; i++) { g.save(); g.translate(64, 64); g.rotate(i * Math.PI / 3 + .3); g.beginPath(); g.moveTo(0, -5); g.lineTo(62, 0); g.lineTo(0, 5); g.fill(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

async function init(canvas, onProgress) {
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3226, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(0.5, 1.2, 0.6); scene.add(key);
  camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.01, 10);
  rig = new THREE.Group(); scene.add(rig);
  fxInit();
  gunHolder = new THREE.Group(); rig.add(gunHolder);
  flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeFlashTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  flash.scale.set(.16, .16, 1); flash.visible = false;
  flashLight = new THREE.PointLight(0xffb050, 0, 1.2, 2);

  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  let done = 0;
  await Promise.all(Object.entries(GUNS).map(async ([k, G]) => {
    const g = await loader.loadAsync(BASE + G.file);
    const m = g.scene;
    m.traverse(o => { if (o.isMesh) { o.frustumCulled = false; if (o.material) { o.material.envMapIntensity = 0.8; } } });
    // centraliza e normaliza o tamanho
    const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    const s = G.len / size.x; m.position.sub(ctr); const wrap = new THREE.Group(); wrap.add(m); wrap.scale.setScalar(s);
    const turn = new THREE.Group(); turn.rotation.y = -Math.PI / 2; turn.add(wrap);
    // ponto do cano (frente) e altura do topo da arma, já em unidades da cena
    turn.userData.muzzleZ = -(size.x * s) / 2; turn.userData.topY = (box.max.y - ctr.y) * s;
    models[k] = turn; done++; onProgress && onProgress(done / 3);
  }));
  try { // granada 3D
    const g = await loader.loadAsync(BASE + 'grenade.glb'); const m = g.scene; const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    m.position.sub(ctr); nadeModel = new THREE.Group(); nadeModel.add(m); nadeModel.scale.setScalar(0.11 / Math.max(size.x, size.y, size.z));
  } catch (e) { console.warn('granada 3D', e); }
  resize(); addEventListener('resize', resize);
  setWeapon(st.wp, true);
  enableSensors();
  requestAnimationFrame(loop);
}

function resize() { if (!renderer) return; renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight;
  camera.fov = innerWidth > innerHeight ? 50 : 70; camera.updateProjectionMatrix(); }

function setWeapon(k, instant) {
  if (!models[k]) return; st.wp = k;
  if (cur) gunHolder.remove(cur);
  cur = models[k]; gunHolder.add(cur);
  buildArms();
  const G = GUNS[k]; // no espaço local da arma o cano aponta para -X
  cur.add(flash); flash.position.set(cur.userData.muzzleZ - 0.025, G.my, 0);
  cur.add(flashLight); flashLight.position.set(cur.userData.muzzleZ - 0.02, G.my, 0);
  setupLaser(k);
  anim.swap = instant ? 1 : 0;
}

// sensores: giro do celular -> a arma "atrasa" e inclina (inércia), como uma arma de verdade
function onOrient(e) {
  if (e.alpha == null) return;
  const d = (a, b) => { let x = a - b; if (x > 180) x -= 360; if (x < -180) x += 360; return x; };
  if (mot.lastA != null) { mot.yawV += d(e.alpha, mot.lastA); mot.pitchV += d(e.beta, mot.lastB); mot.rollV += d(e.gamma, mot.lastG); }
  mot.lastA = e.alpha; mot.lastB = e.beta; mot.lastG = e.gamma;
}
function onMotion(e) { const a = e.acceleration; if (!a || a.x == null) return; const m = Math.hypot(a.x, a.y, a.z); mot.acc += (m - mot.acc) * 0.2; }
async function enableSensors() {
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission();
    if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission();
  } catch (e) {}
  addEventListener('deviceorientation', onOrient); addEventListener('devicemotion', onMotion);
}

const lerp = (a, b, k) => a + (b - a) * k;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!cur || !renderer.domElement.isConnected) return;
  const G = GUNS[st.wp];
  // giro acumulado neste quadro (graus). Em paisagem os eixos trocam: usamos a soma como "movimento".
  const land = innerWidth > innerHeight;
  const yawRate = land ? mot.pitchV : mot.yawV, pitchRate = land ? -mot.yawV : mot.pitchV;
  mot.yawV = mot.pitchV = 0; const rollRate = mot.rollV; mot.rollV = 0;
  // mola amortecida: a arma fica para trás do movimento e volta
  mot.swayX = lerp(mot.swayX, THREE.MathUtils.clamp(-yawRate * 0.012, -0.06, 0.06), 0.25);
  mot.swayY = lerp(mot.swayY, THREE.MathUtils.clamp(-pitchRate * 0.012, -0.05, 0.05), 0.25);
  mot.roll = lerp(mot.roll, THREE.MathUtils.clamp(yawRate * 0.02 + rollRate * 0.01, -0.35, 0.35), 0.18);
  mot.bob += dt * (2.2 + Math.min(6, mot.acc * 3));
  const bobA = 0.004 + Math.min(0.012, mot.acc * 0.004);

  anim.adsK = lerp(anim.adsK, st.aiming ? 1 : 0, 1 - Math.pow(0.0005, dt));
  anim.hideK = lerp(anim.hideK, st.hidden ? 1 : 0, 1 - Math.pow(0.002, dt));
  anim.swap = Math.min(1, anim.swap + dt * 3);
  anim.recoil = Math.max(0, anim.recoil - dt * (st.wp === 'sniper' ? 4 : 9));
  if (anim.reload > 0) anim.reload = Math.max(0, anim.reload - dt / anim.reloadDur);

  const a = anim.adsK, sw = 1 - a * 0.8;
  const hip = G.hip, ads = [0, -cur.userData.topY + 0.008, G.ads[2]]; // topo da arma alinhado com a mira
  let x = lerp(hip[0], ads[0], a), y = lerp(hip[1], ads[1], a), z = lerp(hip[2], ads[2], a);
  let rx = 0, ry = lerp(G.yaw, 0, a), rz = 0;
  // balanço parado/andando
  x += Math.sin(mot.bob) * bobA * sw; y += Math.abs(Math.cos(mot.bob)) * bobA * sw;
  // inércia do giro do celular
  x += mot.swayX * sw; y += mot.swayY * sw; ry += mot.swayX * 2.2 * sw; rx += mot.swayY * 2 * sw; rz += mot.roll * sw;
  // coice
  const r = anim.recoil; z += r * G.kick; rx += r * G.rise; y += r * 0.01;
  // recarga: tomba de lado, abaixa e volta
  if (anim.reload > 0) { const p = 1 - anim.reload, e = Math.sin(Math.min(1, p) * Math.PI); rz += e * 0.75; rx -= e * 0.35; y -= e * 0.07; x -= e * 0.02;
    if (p > 0.82 && p < 0.92) z += 0.015; }
  // troca de arma: sobe de baixo
  const s = 1 - anim.swap; y -= s * s * 0.25; rx -= s * 0.6;
  // escondida (luneta / morto / granada)
  y -= anim.hideK * 0.35;
  gunHolder.position.set(x, y, z); gunHolder.rotation.set(rx, ry, rz);

  anim.flashT -= dt; flash.visible = anim.flashT > 0; flashLight.intensity = anim.flashT > 0 ? 6 : 0;
  if (flash.visible) { flash.material.rotation = Math.random() * 6.28; const k = 0.12 + Math.random() * 0.08; flash.scale.set(k, k, 1); }
  fxStep(dt); tracerStep(dt); laserStep();
  renderer.render(scene, camera);
}

// ================= Braços e mãos (geometria procedural, masculino/feminino, tom de pele) =================
import { RoundedBoxGeometry } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/geometries/RoundedBoxGeometry.js';
const SKINS = ['#e3b48f', '#c08156', '#9a5f3b', '#5e3922'];
const armCfg = { female: false, skin: 1 };
// Empunhaduras medidas em cada modelo (metros, eixo da arma: frente = -Z).
// g = cabo (mão direita); f = apoio (mão esquerda). t = inclinação do cabo (rad). kind: 'grip' (cabo vertical) | 'rail' (guarda-mão horizontal)
const GRIPS = {
  pistol: { R: { p: [0, -0.042, 0.058], t: -0.42, r: 0.016 }, L: { p: [0, -0.05, 0.062], t: -0.42, r: 0.027, kind: 'support' }, elbowR: [0.16, -0.3, 0.32], elbowL: [-0.2, -0.3, 0.3] },
  rifle:  { R: { p: [0, -0.022, 0.15], t: -0.33, r: 0.017 }, L: { p: [0, 0.062, -0.13], r: 0.022, kind: 'rail' }, elbowR: [0.2, -0.3, 0.36], elbowL: [-0.16, -0.34, 0.05] },
  sniper: { R: { p: [0, -0.03, 0.15], t: -0.3, r: 0.017 }, L: { p: [0, -0.02, -0.081], t: 0, r: 0.016, kind: 'grip' }, elbowR: [0.2, -0.3, 0.36], elbowL: [-0.16, -0.34, 0.08] },
};
const Y = new THREE.Vector3(0, 1, 0);
function seg(a, b, r, mat) { // cápsula entre dois pontos
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, len), 4, 10), mat);
  m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(Y, d.normalize()); return m;
}
function taper(a, b, r0, r1, mat, rs = 16) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, rs, 1, false), mat);
  m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(Y, d.normalize()); return m;
}
// Mão direita fechada em volta de um cilindro de raio gr com eixo Y (topo = +Y, frente = -Z).
function buildHand(gr, mats, f, opts = {}) {
  const h = new THREE.Group(), k = f ? 0.88 : 1, fr = (f ? 0.0078 : 0.0096);
  const R = gr + fr * 0.9;
  const P = (th, y, rr = R) => new THREE.Vector3(Math.cos(th) * rr, y, Math.sin(th) * rr);
  const D = Math.PI / 180;
  // palma (lado direito + costas do cabo)
  const palm = new THREE.Mesh(new RoundedBoxGeometry(0.026 * k, 0.088 * k, 0.07 * k, 3, 0.012 * k), mats.skin);
  const pa = 38 * D; palm.position.copy(P(pa, -0.012 * k, gr + 0.013 * k)); palm.rotation.y = -pa; h.add(palm);
  if (mats.knuck) { const kn = new THREE.Mesh(new RoundedBoxGeometry(0.012 * k, 0.07 * k, 0.03 * k, 2, 0.005 * k), mats.knuck); const ka = -12 * D;
    kn.position.copy(P(ka, -0.002 * k, gr + 0.024 * k)); kn.rotation.y = -ka; h.add(kn); }
  // dedos médio, anelar, mínimo enrolados; indicador reto ao longo da arma (ou enrolado no apoio)
  const ys = [0.026, 0.006, -0.014, -0.033].map(v => v * k);
  const lens = [[-5, -62, -118, -160], [-5, -64, -122, -165], [-5, -62, -118, -158], [-5, -58, -108, -145]];
  ys.forEach((y, i) => {
    const r = fr * (i === 3 ? 0.82 : i === 0 ? 0.98 : 1);
    if (i === 0 && opts.trigger) { // indicador estendido no lado da armação
      const a = P(-8 * D, y + 0.006, R), b = new THREE.Vector3(R * 1.02, y + 0.014, -0.045 * k), c = new THREE.Vector3(R * 0.96, y + 0.016, -0.075 * k);
      h.add(seg(a, b, r, mats.skin)); h.add(seg(b, c, r * 0.95, mats.tip || mats.skin)); if (f) h.add(nail(c, b, r, mats.nail)); return;
    }
    const th = lens[i].map(v => v * D); let prev = P(th[0], y);
    for (let j = 1; j < th.length; j++) { const p = P(th[j], y - j * 0.002, R * (1 - j * 0.02)); h.add(seg(prev, p, r * (1 - j * 0.06), j === th.length - 1 ? (mats.tip || mats.skin) : mats.skin)); prev = p; }
    if (f) h.add(nail(prev, P(th[th.length - 2], y), r, mats.nail));
  });
  // polegar: por cima, descendo pelo lado esquerdo
  const t0 = P(70 * D, 0.03 * k, gr + 0.01), t1 = P(150 * D, 0.042 * k, gr + 0.012), t2 = P(195 * D, 0.03 * k, gr + 0.011), t3 = P(222 * D, 0.012 * k, gr + 0.01);
  h.add(seg(t0, t1, fr * 1.2, mats.skin)); h.add(seg(t1, t2, fr * 1.1, mats.skin)); h.add(seg(t2, t3, fr, mats.tip || mats.skin)); if (f) h.add(nail(t3, t2, fr, mats.nail));
  // punho: atrás e abaixo da palma
  h.userData.wrist = P(60 * D, -0.07 * k, gr + 0.012);
  return h;
}
function nail(tip, prev, r, mat) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r * 0.75, 8, 6), mat); m.scale.set(1, 0.45, 1.3);
  m.position.copy(tip); const d = new THREE.Vector3().subVectors(tip, prev).normalize(); m.lookAt(tip.clone().add(d)); return m;
}
let armsGroup = null, skinTex = null, clothTex = null;
function noiseTex(n, amp, lines) { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); const im = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const v = 128 + (Math.random() - .5) * amp + (lines ? Math.sin((i % n) * .9) * 18 : 0); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4); return t; }
// antebraço com formato real: fino no punho, músculo mais largo perto do cotovelo, levemente achatado
function forearm(a, b, rw, re, mat) {
  const pts = []; for (let i = 0; i <= 14; i++) { const u = i / 14; const r = rw + (re - rw) * (u < .55 ? Math.pow(u / .55, 1.6) * .92 : .92 + (u - .55) / .45 * .08) + Math.sin(u * Math.PI) * rw * .08; pts.push(new THREE.Vector2(r, u)); }
  const geo = new THREE.LatheGeometry(pts, 28); const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const m = new THREE.Mesh(geo, mat); m.scale.set(0.86, len, 1); m.position.copy(a); m.quaternion.setFromUnitVectors(Y, d.normalize()); return m; }
function sleeveMesh(a, b, r0, r1, mat) {
  const pts = []; for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push(new THREE.Vector2((r0 + (r1 - r0) * u) * (1 + .07 * Math.sin(u * 23) + .03 * Math.sin(u * 51)), u)); }
  const geo = new THREE.LatheGeometry(pts, 24); const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const m = new THREE.Mesh(geo, mat); m.scale.set(0.9, len, 1); m.position.copy(a); m.quaternion.setFromUnitVectors(Y, d.normalize()); return m; }
function buildArms() {
  if (!cur) return;
  if (armsGroup) { armsGroup.parent && armsGroup.parent.remove(armsGroup); armsGroup.traverse(o => o.geometry && o.geometry.dispose()); }
  const f = armCfg.female, skinC = new THREE.Color(SKINS[armCfg.skin] || SKINS[1]);
  const mats = {
    skin: new THREE.MeshPhysicalMaterial({ color: skinC.clone().multiplyScalar(0.6), roughness: 0.6, metalness: 0, envMapIntensity: 0.15, sheen: 0.15, sheenColor: new THREE.Color('#ff8a70'), sheenRoughness: .6, bumpMap: skinTex || (skinTex = noiseTex(128, 60)), bumpScale: 0.6, side: THREE.DoubleSide }),
    glove: new THREE.MeshStandardMaterial({ color: f ? '#232428' : '#1b1c1f', roughness: 0.78, bumpMap: clothTex || (clothTex = noiseTex(128, 90, true)), bumpScale: 0.8, metalness: 0.05, envMapIntensity: 0.5, side: THREE.DoubleSide }),
    knuck: new THREE.MeshStandardMaterial({ color: '#2e3036', roughness: 0.5, metalness: 0.2 }),
    nail: new THREE.MeshStandardMaterial({ color: '#b8336a', roughness: 0.25, metalness: 0.1 }),
    sleeve: new THREE.MeshStandardMaterial({ color: f ? '#2c2f3d' : '#4a5a3c', roughness: 0.92, bumpMap: clothTex || (clothTex = noiseTex(128, 90, true)), bumpScale: 1.2, side: THREE.DoubleSide }),
    cuff: new THREE.MeshStandardMaterial({ color: f ? '#1c1e28' : '#38452d', roughness: 0.85 }),
    watch: new THREE.MeshStandardMaterial({ color: '#15161a', roughness: 0.4, metalness: 0.6 }),
  };
  const g = GRIPS[st.wp]; armsGroup = new THREE.Group();
  const mk = (side, G, elbow) => {
    const hand = buildHand(G.r, { skin: mats.glove, nail: mats.nail, tip: f ? mats.skin : mats.glove, knuck: mats.knuck }, f, { trigger: side === 'R' });
    const holder = new THREE.Group(); holder.add(hand);
    if (side === 'L') hand.scale.x = -1;
    holder.position.set(...G.p);
    if (G.kind === 'rail') { holder.rotation.set(-Math.PI / 2, 0, 0); hand.rotation.y = 4.05; }
    else if (G.kind === 'support') { holder.rotation.x = G.t; hand.position.y = -0.022; hand.rotation.y = 0.25; }
    else holder.rotation.x = G.t || 0;
    armsGroup.add(holder); holder.updateMatrixWorld(true);
    // antebraço até o cotovelo (fora da tela)
    const wrist = hand.localToWorld(hand.userData.wrist.clone()); armsGroup.worldToLocal(wrist);
    const el = new THREE.Vector3(...elbow), rw = f ? 0.024 : 0.03, re = f ? 0.036 : 0.047;
    const wc = new THREE.Mesh(new THREE.SphereGeometry(rw * 0.92, 14, 10), mats.glove); wc.position.copy(wrist); armsGroup.add(wc);
    armsGroup.add(forearm(wrist, el, rw, re, mats.skin));
    const s0 = wrist.clone().lerp(el, f ? 0.42 : 0.3);
    armsGroup.add(sleeveMesh(s0, el.clone().addScaledVector(new THREE.Vector3().subVectors(el, wrist).normalize(), 0.1), (rw + (re - rw) * (f ? 0.42 : 0.3)) * 1.25, re * 1.32, mats.sleeve));
    const cuff = new THREE.Mesh(new THREE.TorusGeometry((rw + (re - rw) * (f ? 0.42 : 0.3)) * 1.18, f ? 0.004 : 0.006, 8, 20), mats.cuff);
    cuff.position.copy(s0); cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3().subVectors(el, wrist).normalize()); armsGroup.add(cuff);
    if (side === 'L' && !f) { const w = taper(wrist.clone().lerp(el, 0.07), wrist.clone().lerp(el, 0.1), rw * 1.06, rw * 1.08, mats.watch); armsGroup.add(w); }
    if (side === 'L' && f) { const b = new THREE.Mesh(new THREE.TorusGeometry(rw * 1.08, 0.0025, 6, 20), new THREE.MeshStandardMaterial({ color: '#d4af37', metalness: 1, roughness: 0.25 }));
      b.position.copy(wrist.clone().lerp(el, 0.07)); b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3().subVectors(el, wrist).normalize()); armsGroup.add(b); }
  };
  gunHolder.add(armsGroup); armsGroup.updateMatrixWorld(true);
  mk('R', g.R, g.elbowR); mk('L', g.L, g.elbowL);
}

// ================= Efeitos: faíscas, fumaça, cápsulas, granada e explosão =================
function texSpark() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,240,1)'); r.addColorStop(.3, 'rgba(255,200,90,.9)'); r.addColorStop(1, 'rgba(255,120,20,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function texSmoke() { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  for (let i = 0; i < 26; i++) { const x = 64 + (Math.random() - .5) * 50, y = 64 + (Math.random() - .5) * 50, rr = 18 + Math.random() * 30;
    const r = g.createRadialGradient(x, y, 0, x, y, rr); r.addColorStop(0, 'rgba(255,255,255,.22)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }
  // máscara redonda: nada de bordas quadradas aparecendo quando a fumaça se desfaz
  g.globalCompositeOperation = 'destination-in'; const m = g.createRadialGradient(64, 64, 20, 64, 64, 63); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = m; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
let TX = null; const parts = [], shells = [], fxRoot = new THREE.Group();
let nade = null, nadeModel = null, boomLight = null;
function fxInit() { TX = { spark: texSpark(), smoke: texSmoke() }; scene.add(fxRoot); boomLight = new THREE.PointLight(0xff9a40, 0, 12, 1.5); scene.add(boomLight); }
function spawn(kind, pos, vel, life, s0, s1, color, opacity = 1) {
  const add = kind !== 'smoke';
  const m = new THREE.SpriteMaterial({ map: kind === 'smoke' ? TX.smoke : TX.spark, color, transparent: true, opacity, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  const sp = new THREE.Sprite(m); sp.position.copy(pos); sp.scale.setScalar(s0); m.rotation = Math.random() * 6.28; fxRoot.add(sp);
  parts.push({ sp, vel, life, max: life, s0, s1, kind, op: opacity, spin: (Math.random() - .5) * 2 });
}
const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
function muzzleFx() {
  const pos = flash.getWorldPosition(new THREE.Vector3()); cur.getWorldQuaternion(_q); const fwd = new THREE.Vector3(-1, 0, 0).applyQuaternion(_q);
  const n = st.wp === 'sniper' ? 16 : 10;
  for (let i = 0; i < n; i++) { const v = fwd.clone().multiplyScalar(.8 + Math.random() * 1.6).add(new THREE.Vector3((Math.random() - .5) * 1.1, (Math.random() - .2) * 1.0, (Math.random() - .5) * 1.1));
    spawn('spark', pos, v, .14 + Math.random() * .2, .012 + Math.random() * .01, .003, 0xffd27a); }
  // rastro da bala: risco brilhante saindo do cano em direção à mira
  tracer(pos);
  const k = st.wp === 'sniper' ? 2 : 1;
  for (let i = 0; i < 2 + k; i++) spawn('smoke', pos.clone().addScaledVector(fwd, .02 * i), fwd.clone().multiplyScalar(.25 + Math.random() * .2).add(new THREE.Vector3((Math.random() - .5) * .1, .12, 0)), .7 + Math.random() * .6 * k, .03, .14 * k, 0xd8d8d8, .32);
  // cápsula ejetada para a direita
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(.0045, .0045, st.wp === 'pistol' ? .018 : .03, 8), shellMat || (shellMat = new THREE.MeshStandardMaterial({ color: '#c8a040', metalness: 1, roughness: .3 })));
  const sp = cur.localToWorld(new THREE.Vector3(GUNS[st.wp].port, GUNS[st.wp].my - .01, -.02)); sh.position.copy(sp);
  fxRoot.add(sh); shells.push({ m: sh, v: new THREE.Vector3(.7 + Math.random() * .4, .9 + Math.random() * .4, .15), w: new THREE.Vector3(Math.random() * 20, Math.random() * 20, 0), life: .7 });
}
let shellMat = null, tracerM = null;
function tracer(from) {
  if (!tracerM) { tracerM = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.004, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false })); fxRoot.add(tracerM); }
  const to = new THREE.Vector3(0, 0, -30), d = to.clone().sub(from); tracerM.userData = { from: from.clone(), d, t: 0 }; tracerM.visible = true;
}
function tracerStep(dt) { if (!tracerM || !tracerM.visible) return; const u = tracerM.userData; u.t += dt; const k = u.t / .09; if (k >= 1) { tracerM.visible = false; return; }
  const a = u.from.clone().addScaledVector(u.d, k * .6), b = u.from.clone().addScaledVector(u.d, Math.min(1, k * .6 + .12)); const dd = b.clone().sub(a);
  tracerM.position.copy(a).addScaledVector(dd, .5); tracerM.scale.set(1, dd.length(), 1); tracerM.quaternion.setFromUnitVectors(Y, dd.normalize()); tracerM.material.opacity = .95 * (1 - k); }
function nadeThrow(fuse) {
  if (!nadeModel) return; const m = nadeModel.clone(); fxRoot.add(m);
  nade = { m, t: 0, fuse: fuse / 1000, a: new THREE.Vector3(.14, -.14, -.32), b: new THREE.Vector3(0, -.45, -4.2) };
}
function explode(at) {
  const p = at || new THREE.Vector3(0, -.4, -4.2);
  spawn('fire', p, new THREE.Vector3(0, .3, 0), .38, .6, 3.2, 0xffb24a);
  spawn('fire', p, new THREE.Vector3(0, .5, 0), .55, .4, 2.2, 0xff6a1a);
  for (let i = 0; i < 46; i++) { const v = new THREE.Vector3((Math.random() - .5), Math.random() * .9 + .1, (Math.random() - .5)).normalize().multiplyScalar(3 + Math.random() * 6);
    spawn('spark', p, v, .18 + Math.random() * .28, .03 + Math.random() * .03, .004, 0xffc46a); }
  for (let i = 0; i < 22; i++) { const v = new THREE.Vector3((Math.random() - .5) * 1.4, .25 + Math.random() * .6, (Math.random() - .5) * 1.4);
    const g = 0x666666 + Math.floor(Math.random() * 0x30) * 0x010101;
    spawn('smoke', p.clone().add(new THREE.Vector3((Math.random() - .5) * .6, Math.random() * .3, (Math.random() - .5) * .6)), v, 2.8 + Math.random() * 2.2, .5 + Math.random() * .4, 2.6 + Math.random() * 1.6, g, .75); }
  boomLight.position.copy(p).add(new THREE.Vector3(0, .5, 1)); boomLight.intensity = 60; boomT = .45;
}
let boomT = 0;
function fxStep(dt) {
  for (let i = parts.length - 1; i >= 0; i--) { const P = parts[i]; P.life -= dt; if (P.life <= 0) { fxRoot.remove(P.sp); P.sp.material.dispose(); parts.splice(i, 1); continue; }
    const k = 1 - P.life / P.max; P.sp.position.addScaledVector(P.vel, dt);
    if (P.kind === 'spark') P.vel.y -= 4 * dt; else P.vel.multiplyScalar(1 - dt * (P.kind === 'smoke' ? .6 : 2));
    P.sp.scale.setScalar(P.s0 + (P.s1 - P.s0) * (P.kind === 'smoke' ? 1 - Math.pow(1 - k, 2) : k));
    P.sp.material.rotation += P.spin * dt;
    P.sp.material.opacity = P.op * (P.kind === 'smoke' ? Math.min(1, k * 6) * Math.pow(1 - k, 2.2) : 1 - k * k);
    if (k > .5 && P.sp.material.opacity < 0.01) P.life = 0; }
  for (let i = shells.length - 1; i >= 0; i--) { const S = shells[i]; S.life -= dt; if (S.life <= 0) { fxRoot.remove(S.m); S.m.geometry.dispose(); shells.splice(i, 1); continue; }
    S.v.y -= 5 * dt; S.m.position.addScaledVector(S.v, dt); S.m.rotation.x += S.w.x * dt; S.m.rotation.y += S.w.y * dt; }
  if (nade) { nade.t += dt; const k = Math.min(1, nade.t / Math.min(.9, nade.fuse * .7));
    nade.m.position.lerpVectors(nade.a, nade.b, k); nade.m.position.y += Math.sin(k * Math.PI) * .55; nade.m.rotation.x += dt * 9; nade.m.rotation.z += dt * 4;
    if (nade.t >= nade.fuse) { const p = nade.m.position.clone(); fxRoot.remove(nade.m); nade = null; explode(p); } }
  if (boomT > 0) { boomT -= dt; boomLight.intensity = Math.max(0, boomT / .45) * 60; }
}

// ================= Laser vermelho (pistola) =================
let laser = null;
function setupLaser(k) {
  if (!laser) {
    const mod = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.014, 0.02), new THREE.MeshStandardMaterial({ color: '#16171a', roughness: .5, metalness: .4 }));
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.003, 12), new THREE.MeshBasicMaterial({ color: 0xff2020 }));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.004, 1, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false }));
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.2, 'rgba(255,40,40,1)'); r.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    laser = { mod, lens, beam, dot }; scene.add(beam); scene.add(dot);
  }
  const on = k === 'pistol'; laser.beam.visible = laser.dot.visible = on;
  if (on) { cur.add(laser.mod); laser.mod.position.set(cur.userData.muzzleZ + 0.035, -0.005, 0); cur.add(laser.lens); laser.lens.position.set(cur.userData.muzzleZ + 0.0195, -0.005, 0); laser.lens.rotation.y = -Math.PI / 2; }
  else { laser.mod.parent && laser.mod.parent.remove(laser.mod); laser.lens.parent && laser.lens.parent.remove(laser.lens); }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
function laserStep() {
  if (!laser || st.wp !== 'pistol') return;
  const vis = anim.hideK < .5; laser.beam.visible = laser.dot.visible = vis; if (!vis) return;
  laser.lens.getWorldPosition(_a); cur.getWorldQuaternion(_q);
  // o laser aponta para onde a arma aponta, encontrando a mira lá longe
  _b.set(-1, 0, 0).applyQuaternion(_q).multiplyScalar(18).add(_a); _b.lerp(new THREE.Vector3(0, 0, -18), .85); // zerado na mira
  const d = _b.clone().sub(_a), L = d.length(); laser.beam.position.copy(_a).addScaledVector(d, .5); laser.beam.scale.set(1, L, 1);
  laser.beam.quaternion.setFromUnitVectors(Y, d.normalize());
  laser.dot.position.copy(_b); const k = 0.32 + Math.random() * .06; laser.dot.scale.set(k, k, 1);
}
window.VM3 = {
  ready: false,
  async start(canvas, onProgress) { await init(canvas, onProgress); this.ready = true; },
  enableSensors,
  setWeapon(k) { if (k !== st.wp) setWeapon(k); },
  sync(s) { st.aiming = !!s.aiming; st.hidden = !!s.hidden; if (s.wp && s.wp !== st.wp) setWeapon(s.wp); },
  fire() { anim.recoil = 1; anim.flashT = 0.07; muzzleFx(); },
  throwNade(ms) { nadeThrow(ms); },
  setArms(c) { Object.assign(armCfg, c); buildArms(); },
  debug() { return { THREE, scene, camera, renderer, gunHolder, get cur() { return cur; }, get arms() { return armsGroup; } }; },
  reload(ms) { anim.reloadDur = ms / 1000; anim.reload = 1; },
};
