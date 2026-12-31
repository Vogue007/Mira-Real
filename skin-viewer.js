// Prévia 3D de uma arma com a pintura da skin, só para olhar (não equipa nada).
import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/environments/RoomEnvironment.js';
import * as PAINT from './weapon-paint.js?v=1';
const GUNS = { pistol: ['pistol.glb?v=2', .26], rifle: ['arms_m4.glb', .72], sniper: ['rifle.glb', .72], mpistol: ['mpistol.glb', .21], smg: ['smg.glb', .58], carbine: ['carbine.glb', .6] };
const BASE = new URL('./models/', import.meta.url).href;

export function open(canvas, still) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, devicePixelRatio)); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose();
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3226, .9)); const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-1, 1.1, .5); scene.add(key);
  const cam = new THREE.PerspectiveCamera(28, 1, .01, 10), loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), stand = new THREE.Group(); stand.rotation.order = 'ZYX'; scene.add(stand);
  let cur = null, raf = 0, dead = false, yaw = -.32, tilt = 0, drag = null, touched = 0, job = 0, box = new THREE.Vector3(1, 1, 1);
  const cache = new Map();
  const get = k => { if (!cache.has(k)) cache.set(k, make(k).catch(e => { cache.delete(k); throw e; })); return cache.get(k); };
  async function make(k) { // mesma montagem do jogo: cano para a frente, medidas em metros
    const g = (await loader.loadAsync(BASE + GUNS[k][0])).scene, rm = [];
    g.traverse(o => { if (o.isSkinnedMesh || o.name === 'Mag2') rm.push(o); const m = o.material; if (m) { m.envMapIntensity = .8; if (m.transmission) { m.transmission = 0; m.transparent = true; m.opacity = .1; m.depthWrite = false; } } }); rm.forEach(o => o.removeFromParent());
    const inner = new THREE.Group(); inner.add(g); if (k === 'rifle') inner.rotation.y = -Math.PI / 2; const wrap = new THREE.Group(); wrap.add(inner); wrap.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(k === 'rifle' ? g.getObjectByName('Main_M4_D_0') : wrap), size = b.getSize(new THREE.Vector3()); inner.position.sub(b.getCenter(new THREE.Vector3())); const s = GUNS[k][1] / size.x; wrap.scale.setScalar(s);
    const turn = new THREE.Group(); turn.rotation.y = -Math.PI / 2; turn.add(wrap); turn.userData.box = new THREE.Box3().setFromObject(turn); return turn;
  }
  function draw(now) {
    raf = 0; if (dead) return; const w = canvas.clientWidth, h = canvas.clientHeight;
    if (cur && w && h && !document.hidden) {
      const pr = r.getPixelRatio(); if (Math.abs(canvas.width - w * pr) > 1 || Math.abs(canvas.height - h * pr) > 1) r.setSize(w, h, false);
      cam.aspect = w / h; const t = Math.tan(cam.fov * Math.PI / 360), d = Math.max(box.y * .5 / t, box.z * .5 / (t * cam.aspect)) * 1.03 + .04; cam.position.set(-d, 0, 0); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
      const idle = still || now - touched < 2500 ? 0 : Math.sin((now - touched - 2500) / 1900) * .3; stand.rotation.set(0, yaw + idle, tilt); r.render(scene, cam);
    }
    raf = requestAnimationFrame(draw);
  }
  const down = e => { drag = [e.clientX, e.clientY, yaw, tilt]; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} }, move = e => { if (!drag) return; touched = performance.now(); yaw = drag[2] + (e.clientX - drag[0]) * .011; tilt = Math.max(-.7, Math.min(.7, drag[3] - (e.clientY - drag[1]) * .007)); }, up = () => { drag = null; };
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  raf = requestAnimationFrame(draw);
  return {
    async show(k, code) {
      const my = ++job, [g, P] = await Promise.all([get(k), PAINT.load(code)]); if (dead || my !== job) return;
      if (cur !== g) { stand.clear(); const b = g.userData.box; b.getSize(box); g.position.copy(b.getCenter(new THREE.Vector3())).negate(); stand.add(g); cur = g; } PAINT.apply(g, k, P);
    },
    close() {
      dead = true; cancelAnimationFrame(raf); canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up);
      for (const p of cache.values()) p.then(g => g.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of new Set([o.material, o.userData.orig])) if (m) { for (const v of Object.values(m)) if (v && v.isTexture) v.dispose(); m.dispose(); } }), () => {});
      PAINT.forget(); scene.environment.dispose(); r.dispose(); r.forceContextLoss(); const c = canvas.cloneNode(true); canvas.replaceWith(c); // um canvas novo para a próxima abertura
    },
  };
}
