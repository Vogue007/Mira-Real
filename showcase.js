// Vitrine da sala: as armas 3D do jogo girando devagar nos cartões de escolha.
// Um único renderer WebGL fora da tela desenha cada arma e copia para o <canvas> do cartão.
import * as THREE from 'three';
import { slim, mobile } from './slim-textures.js?v=1';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/environments/RoomEnvironment.js';

const BASE = new URL('./models/', import.meta.url).href;
const FILES = { pistol: 'pistol.glb?v=2', rifle: 'arms_m4.glb', sniper: 'rifle.glb', mpistol: 'mpistol.glb', smg: 'smg.glb', carbine: 'carbine.glb' };
// ajuste fino por arma: tamanho relativo e inclinação de apresentação
const LOOK = { pistol: { s: 0.82, tilt: 0.12 }, rifle: { s: 1.0, tilt: 0.08 }, sniper: { s: 1.0, tilt: 0.08 }, mpistol: { s: 0.82, tilt: 0.12 }, smg: { s: 0.95, tilt: 0.08 }, carbine: { s: 0.98, tilt: 0.08 } };
const KEYS = Object.keys(FILES);

let renderer, scene, camera, cards = [], models = {}, playing = false, raf = 0, last = 0, sel = 'pistol', t0 = performance.now();

function init() {
  const cv = document.createElement('canvas');
  renderer = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.setClearColor(0x000000, 0);
  scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x404858, 1.0));
  const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(1, 2, 2); scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfd8ff, 1.2); rim.position.set(-2, 1, -2); scene.add(rim);
  camera = new THREE.PerspectiveCamera(32, 1.5, 0.05, 20); camera.position.set(0, 0.42, 1.7); camera.lookAt(0, 0, 0);
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  let wait = Promise.resolve(); // no celular, um modelo de cada vez
  for (const [k, f] of Object.entries(FILES)) {
    const get = () => loader.loadAsync(BASE + f).then(g => slim(g)); (mobile ? wait = wait.then(get, get) : get()).then(g => {
      const m = g.scene;
      if (f === 'arms_m4.glb') { // fuzil: o arquivo traz braços e um pente reserva; na vitrine fica só a arma, cano para -X
        const rm = []; m.traverse(o => { if (o.isSkinnedMesh || o.name === 'Mag2') rm.push(o); }); rm.forEach(o => o.parent.remove(o));
        m.rotation.y = -Math.PI / 2; m.updateMatrixWorld(true);
      }
      const box = new THREE.Box3().setFromObject(m.getObjectByName('Main_M4_D_0') || m), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
      m.position.sub(c); const wrap = new THREE.Group(); wrap.add(m); wrap.scale.setScalar(LOOK[k].s / Math.max(size.x, size.y, size.z));
      const spin = new THREE.Group(); spin.add(wrap); spin.rotation.z = LOOK[k].tilt; spin.visible = false; scene.add(spin);
      models[k] = spin;
    }).catch(e => console.warn('vitrine', k, e));
  }
}

function inView(c) { const r = c.getBoundingClientRect(), p = c.closest('#wpick'), pr = p ? p.getBoundingClientRect() : { left: 0, right: innerWidth };
  return r.width > 0 && r.right > pr.left && r.left < pr.right; }
function frame(now) {
  raf = playing ? requestAnimationFrame(frame) : 0;
  if (now - last < 30) return; last = now; // ~30 quadros por segundo bastam
  const t = (now - t0) / 1000;
  for (const c of cards) {
    const k = c.dataset.g, m = models[k]; if (!m || !c.isConnected) continue;
    if (!inView(c)) continue; // no carrossel, só desenha os cartões que aparecem
    const w = Math.max(2, Math.round(c.clientWidth * Math.min(2, devicePixelRatio))), h = Math.max(2, Math.round(c.clientHeight * Math.min(2, devicePixelRatio)));
    if (!w || !h) continue;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    for (const o of Object.values(models)) o.visible = false;
    m.visible = true;
    const big = k === sel ? 1.06 : 1; m.scale.setScalar(big);
    m.rotation.y = Math.sin(t * 0.7 + KEYS.indexOf(k) * 1.3) * 0.6; // balança mostrando o lado (girando inteira ela ficava de frente e parecia minúscula) 
    m.position.y = Math.sin(t * 1.3 + k.length) * 0.012;
    renderer.render(scene, camera);
    const g = c.getContext('2d'); g.clearRect(0, 0, w, h); g.drawImage(renderer.domElement, 0, 0, w, h);
  }
}

window.SHOW = {
  mount(list) { if (!renderer) init(); cards = list; },
  play() { if (!renderer || playing) return; playing = true; raf = requestAnimationFrame(frame); },
  pause() { playing = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
  select(k) { sel = k; },
};
