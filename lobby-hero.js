// Operador do lobby: o modelo 3D da conta, com a arma e a pintura equipadas, na frente do hangar.
// Entra andando uma vez, para em prontidão e só desenha enquanto o lobby está à vista. Nada aqui passa para a partida.
import * as THREE from 'three';
import { clone } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/SkeletonUtils.js';
import * as PAINT from './weapon-paint.js?v=2';
import { read, pose } from './lobby-pose.js?v=1';

const GUNS = { pistol: ['pistol.glb?v=2', .26], rifle: ['arms_m4.glb', .72], sniper: ['rifle.glb', .72], mpistol: ['mpistol.glb', .21], smg: ['smg.glb', .58], carbine: ['carbine.glb', .6] };
// Enquadramento por operador: metros visíveis de alto a baixo, altura do rosto e giro do corpo
const LOOK = { luna: { h: 1.08, face: 1.6 }, raven: { h: 1.1, face: 1.6 }, atlas: { h: 1.12, face: 1.6 }, maya: { h: 1.08, face: 1.6 }, kaio: { h: 1.1, face: 1.585 } };
const ENTER = .95, WALK = 1.05; // segundos e metros da entrada

// gltf(chave) devolve o arquivo do personagem com uma cópia limpa em .rest; loader carrega as armas; base = pasta models
export function createHero({ renderer, loader, base, environment, gltf }) {
  const scene = new THREE.Scene(); scene.environment = environment; scene.environmentIntensity = .34;
  const sun = (c, i, x, y, z) => { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); scene.add(l); return l; };
  scene.add(new THREE.HemisphereLight(0xb9cdf5, 0x2a2018, .5));
  const key = sun(0xffdcb8, 1.55, .9, 1.5, 2.6); // rosto
  sun(0x5f8fff, .8, -2.8, .5, .5); // preenchimento azul
  sun(0xffe9d2, .95, .4, -1.8, 2); // de baixo: mostra as mãos e a arma
  const rims = [sun(0xffa040, 4.6, 2.1, 1.5, -2.3), sun(0xff9a3d, 3.2, -2.2, 1.7, -2.1)]; // contraluz âmbar dos dois lados
  const cam = new THREE.PerspectiveCamera(23, 1, .1, 20), chars = new Map(), guns = new Map(); let P = null, now = null, start = 0, entered = false;

  const once = (map, key, make) => { if (!map.has(key)) map.set(key, make().catch(e => { map.delete(key); throw e; })); return map.get(key); };
  const getChar = key => once(chars, key, async () => {
    const g = await gltf(key), m = clone(g.rest), box = new THREE.Box3().setFromObject(m), s = 1.78 / (box.max.y - box.min.y), root = new THREE.Group();
    m.scale.multiplyScalar(s); m.position.y = -box.min.y * s; m.rotation.y = Math.PI; root.add(m); root.visible = false; scene.add(root);
    m.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
    const B = read(m), names = key === 'luna' || key === 'maya' ? ['walking_woman', 'walking'] : ['walking'], clip = names.map(n => g.animations.find(c => c.name.toLowerCase() === n)).find(Boolean);
    let walk = null;
    if (B && clip) { // passo medido no próprio clipe: a cada metro andado o pé avança o mesmo tanto, sem patinar
      const c = clip.clone(); c.tracks = c.tracks.filter(t => /UpLeg|Leg|Foot|ToeBase/.test(t.name) && /quaternion/.test(t.name));
      const mixer = new THREE.AnimationMixer(m), act = mixer.clipAction(c); act.play(); const foot = B.all.RightFoot, v = new THREE.Vector3(), z = [];
      for (let i = 0; i < 24; i++) { mixer.setTime(c.duration * i / 24); root.updateMatrixWorld(true); z.push(root.worldToLocal(foot.getWorldPosition(v)).z); }
      walk = { mixer, len: c.duration, stride: (Math.max(...z) - Math.min(...z)) * 2 };
    }
    return { key, root, B, walk };
  });
  const getGun = key => once(guns, key, async () => { // mesma montagem do jogo: cano para a frente, medidas em metros
    const [file, len] = GUNS[key], g = (await loader.loadAsync(new URL(file, base).href)).scene, rm = [];
    g.traverse(o => { if (o.isSkinnedMesh || o.name === 'Mag2') rm.push(o); const m = o.material; if (m) m.envMapIntensity = key === 'rifle' || key === 'smg' ? 4.5 : 2; if (m && m.transmission) { m.transmission = 0; m.transparent = false; m.color.set(0x1b2a33); m.roughness = .15; } }); rm.forEach(o => o.removeFromParent());
    const inner = new THREE.Group(), wrap = new THREE.Group(), turn = new THREE.Group(), out = new THREE.Group(); inner.add(g); if (key === 'rifle') inner.rotation.y = -Math.PI / 2; wrap.add(inner); wrap.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(key === 'rifle' ? g.getObjectByName('Main_M4_D_0') : wrap); inner.position.sub(box.getCenter(new THREE.Vector3())); wrap.scale.setScalar(len / box.getSize(new THREE.Vector3()).x);
    turn.rotation.y = -Math.PI / 2; turn.add(wrap); out.add(turn); out.traverse(o => { if (o.isMesh) o.frustumCulled = false; }); return out;
  });
  async function gunFor(key, skin) { const g = await getGun(key); let paint = null; try { paint = await PAINT.load(skin); } catch (e) { console.warn('pintura', e); } return { g, paint }; }

  // miniatura real da arma equipada, com a pintura
  function thumb(gun) {
    const s = new THREE.Scene(), c = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 10), home = gun.parent, q = gun.quaternion.clone(), p = gun.position.clone(), k = gun.scale.clone();
    s.environment = environment; s.environmentIntensity = 1.6; const l = new THREE.DirectionalLight(0xffffff, 7); l.position.set(2, 2, 1); s.add(l);
    s.add(gun); gun.quaternion.identity(); gun.position.set(0, 0, 0); gun.scale.setScalar(1); gun.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(gun), z = b.getSize(new THREE.Vector3()), o = b.getCenter(new THREE.Vector3()), W = 396, H = 212, half = Math.max(z.y / 2, z.z / 2 * H / W) * 1.04;
    c.left = -half * W / H; c.right = -c.left; c.top = half; c.bottom = -half; c.updateProjectionMatrix(); c.position.set(o.x + 3, o.y, o.z); c.lookAt(o); renderer.setSize(W, H, false); renderer.render(s, c);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.getContext('2d').drawImage(renderer.domElement, 0, 0); if (home) home.add(gun); else gun.removeFromParent(); gun.quaternion.copy(q); gun.position.copy(p); gun.scale.copy(k); return cv.toDataURL();
  }
  return {
    get key() { return P && P.char.key; },
    // troca de operador, arma ou pintura; onGun recebe a miniatura. Sem a arma, o operador aparece com os braços soltos.
    async set(char, gun, skin, stale) {
      const [c, g] = await Promise.all([getChar(char), gunFor(gun, skin).catch(e => { console.warn('arma do lobby', e); return null; })]); if (stale()) return null;
      if (P && P.gun) P.gun.removeFromParent(); if (P) P.char.root.visible = false;
      if (g) PAINT.apply(g.g, gun, g.paint); if (g && c.B) c.root.add(g.g);
      if (!P || P.char !== c) { start = 0; entered = false; } P = { char: c, gun: g && c.B ? g.g : null, wp: gun }; c.root.visible = true; return { thumb: g ? thumb(g.g) : '' };
    },
    // O mesmo operador, parado e com a arma, para as telas de resultado. g: contexto 2D de quem pede; rim: cor do contorno; light: força da luz do rosto
    figure(g, { w, h, vis, face, rim, light, time }) {
      if (!P) return false; const { char, gun, wp } = P, L = LOOK[char.key] || LOOK.atlas, was = [...rims, key].map(l => [l, l.color.getHex(), l.intensity]);
      try {
        for (const l of rims) { l.color.setHex(rim); l.intensity = 4.2; } key.intensity *= light; char.root.rotation.y = Math.PI + .2; char.root.position.set(0, 0, 0); if (char.B) pose(char.B, char.root, gun, wp, time, 0, .2);
        cam.aspect = w / h; cam.position.set(0, L.face - (.5 - face) * vis, vis / 2 / Math.tan(cam.fov * Math.PI / 360)); cam.rotation.set(0, 0, 0); cam.updateProjectionMatrix();
        renderer.setSize(w, h, false); renderer.render(scene, cam); g.drawImage(renderer.domElement, 0, 0, w, h); return true;
      } finally { for (const [l, c, i] of was) { l.color.setHex(c); l.intensity = i; } }
    },
    frame(canvas, time, still, portrait) {
      if (!P || !canvas.clientWidth || !canvas.clientHeight) return; const { char, gun, wp } = P, L = LOOK[char.key] || LOOK.atlas;
      const cw = canvas.clientWidth, ch = canvas.clientHeight, k = Math.min(devicePixelRatio || 1, 2, Math.sqrt(1.5e6 / (cw * ch))), w = Math.round(cw * k), h = Math.round(ch * k);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      // entrada: o corpo anda até o lugar e as pernas passam para a pose de prontidão no fim
      let legs = 0, z = 0; if (!start) start = time;
      if (!entered && char.walk && !still) { const t = (time - start) / ENTER, e = Math.min(1, t), d = 1 - (1 - e) ** 2; z = -(1 - d) * WALK; legs = 1 - THREE.MathUtils.smoothstep(e, .62, 1); char.walk.mixer.setTime((d * WALK / char.walk.stride) * char.walk.len); if (t >= 1) entered = true; }
      const yaw = .2; char.root.rotation.y = Math.PI + yaw; char.root.position.set(0, 0, z);
      if (char.B) pose(char.B, char.root, gun, wp, still ? 0 : time, legs, yaw);
      rims[0].intensity = 4.6 + (still ? 0 : Math.sin(time * .85) * .35);
      const vis = portrait ? L.h * .98 : L.h, dist = vis / 2 / Math.tan(cam.fov * Math.PI / 360), asp = w / h, fx = portrait ? .5 : .31 * innerWidth / cw, fy = portrait ? .36 : .245;
      cam.aspect = asp; cam.position.set((.5 - fx) * vis * asp, L.face - (.5 - fy) * vis, dist); cam.rotation.set(0, 0, 0); cam.updateProjectionMatrix();
      renderer.setSize(w, h, false); renderer.render(scene, cam); const g = canvas.getContext('2d'); g.clearRect(0, 0, w, h); g.drawImage(renderer.domElement, 0, 0, w, h);
    },
  };
}
