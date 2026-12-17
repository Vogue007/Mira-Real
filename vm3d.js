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
  pistol: { file: 'pistol.glb', len: 0.21, hip: [0.105, -0.12, -0.33], ads: [0, -0.052, -0.3], yaw: 0.06, kick: 0.05, rise: 0.11 },
  rifle:  { file: 'fuzil.glb',  len: 0.68, hip: [0.13, -0.15, -0.40],  ads: [0, -0.065, -0.3], yaw: 0.05, kick: 0.025, rise: 0.035 },
  sniper: { file: 'rifle.glb',  len: 0.68, hip: [0.13, -0.145, -0.40], ads: [0, -0.06, -0.24], yaw: 0.05, kick: 0.07, rise: 0.12 },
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
  gunHolder = new THREE.Group(); rig.add(gunHolder);
  flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeFlashTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  flash.scale.set(.16, .16, 1); flash.visible = false;
  flashLight = new THREE.PointLight(0xffb050, 0, 1.2, 2);
  rig.add(flashLight);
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
  cur.add(flash); flash.position.set(0, 0.012, cur.userData.muzzleZ - 0.03);
  flashLight.position.set(0, 0, cur.userData.muzzleZ);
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
  renderer.render(scene, camera);
}

window.VM3 = {
  ready: false,
  async start(canvas, onProgress) { await init(canvas, onProgress); this.ready = true; },
  enableSensors,
  setWeapon(k) { if (k !== st.wp) setWeapon(k); },
  sync(s) { st.aiming = !!s.aiming; st.hidden = !!s.hidden; if (s.wp && s.wp !== st.wp) setWeapon(s.wp); },
  fire() { anim.recoil = 1; anim.flashT = 0.05; },
  reload(ms) { anim.reloadDur = ms / 1000; anim.reload = 1; },
};
