// Arma em primeira pessoa em 3D (three.js): modelos .glb, balanço com o movimento do celular,
// coice, clarão, recarga, troca de arma e mira (ADS).
// A página principal chama window.VM3.* e, a cada quadro, VM3.sync({...}).
import * as THREE from 'three'; // mapeado no importmap da página
import { FX } from './combat-fx.js?v=1';
import * as PAINT from './weapon-paint.js?v=2';
import { slim, mobile } from './slim-textures.js?v=1';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/environments/RoomEnvironment.js';

const BASE = new URL('./models/', import.meta.url).href;

// Cada arma: arquivo, comprimento na cena, pose no quadril e na mira.
// O cano dos modelos aponta para -X; giramos -90° em Y para ele apontar para a frente (-Z).
// sight/sightX: altura e desvio lateral do centro da alça/retículo no modelo. Ao mirar, esse ponto vai para o centro da tela, onde fica a mira branca e para onde vai o tiro.
const GUNS = {
  pistol: { file: 'pistol.glb?v=2', len: 0.26, sight: 0.0686, my: 0.042, port: 0.0, laser: 0.0235, hip: [0.09, -0.09, -0.41], ads: [0, -0.052, -0.26], yaw: 0.06, kick: 0.05, rise: 0.11 },
  // fuzil: M4 com braços e animações próprias (tiro, recarga, sacar). Os braços dele também seguram as outras armas.
  rifle:  { file: 'arms_m4.glb', rig: true, len: 0.72, sight: 0.0943, sightX: -0.0028, my: 0.018, port: 0.05, hip: [0.12, -0.1, -0.42],  ads: [0, -0.065, -0.3], yaw: 0.04, kick: 0.012, rise: 0.015 },
  sniper: { file: 'rifle.glb',  len: 0.72, my: 0.008, port: 0.07, hip: [0.125, -0.085, -0.42], ads: [0, -0.04, -0.26], yaw: 0.05, kick: 0.07, rise: 0.12 },
  // metralhadoras (tiro rápido): coice menor por disparo
  mpistol: { file: 'mpistol.glb', len: 0.21, sight: 0.0745, my: 0.037, port: 0.0, hip: [0.09, -0.09, -0.38], ads: [0, -0.052, -0.3], yaw: 0.06, kick: 0.028, rise: 0.05 },
  smg:     { file: 'smg.glb',     len: 0.58, sight: 0.117, sightX: -0.0054, my: 0.048, port: 0.05, hip: [0.12, -0.1, -0.38], ads: [0, -0.06, -0.28], yaw: 0.05, kick: 0.016, rise: 0.022 },
  carbine: { file: 'carbine.glb', len: 0.6, sight: 0.138, sightX: -0.0042, my: 0.063, port: 0.06, hip: [0.125, -0.105, -0.4], ads: [0, -0.06, -0.3], yaw: 0.05, kick: 0.018, rise: 0.025 },
};

let world = null, renderer, scene, camera, rig, gunHolder, flash, flashLight, cur = null, models = {}, last = performance.now();
const st = { wp: 'pistol', aiming: false, hidden: false, gyro: true, walk: 0 };
const anim = { recoil: 0, reload: 0, reloadDur: 1, swap: 1, adsK: 0, hideK: 0, flashT: 0 };
const fxMotionQuery=window.matchMedia('(prefers-reduced-motion: reduce)');
const reduceFX=()=>fxMotionQuery.matches;
const FX_STYLE={
  pistol:{flash:.15,life:.050,sparks:6,smoke:1,color:0xffe6a8},
  rifle:{flash:.18,life:.048,sparks:8,smoke:2,color:0xffcf78},
  sniper:{flash:.23,life:.065,sparks:12,smoke:3,color:0xffbd70},
  mpistol:{flash:.12,life:.035,sparks:4,smoke:1,color:0xffe5b3},
  smg:{flash:.14,life:.038,sparks:5,smoke:1,color:0xffdba0},
  carbine:{flash:.17,life:.045,sparks:7,smoke:2,color:0xffd58f}
};
const ease=(t)=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
function reloadPose(p){
  const down=ease(p/.22),up=ease((1-p)/.23),hold=down*up;
  const seat=Math.sin(Math.PI*Math.max(0,Math.min(1,(p-.58)/.19)));
  const settle=Math.sin(Math.PI*Math.max(0,Math.min(1,(p-.8)/.2)));
  return {hold,seat,settle};
}
// movimento do celular
const mot = { lx: 0, ly: 0, yawV: 0, pitchV: 0, rollV: 0, swayX: 0, swayY: 0, roll: 0, lastA: null, lastB: null, lastG: null, bob: 0, acc: 0 };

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
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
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
  const loadGun=async ([k, G]) => {
    const g = await loader.loadAsync(BASE + G.file); if (g.parser.json.images?.length > 4) await slim(g); // armas de poucas texturas ficam inteiras
    clearGlass(g.scene); if (G.rig) { models[k] = setupRig(g, G); PAINT.measure(models[k]); if (skinP) PAINT.apply(models[k], k, skinP); done++; onProgress && onProgress(done / Object.keys(GUNS).length); return; }
    const m = g.scene;
    m.traverse(o => { if (o.isMesh) { o.frustumCulled = false; if (o.material) { o.material.envMapIntensity = 0.8; } } });
    // centraliza e normaliza o tamanho
    const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    const s = G.len / size.x; m.position.sub(ctr); const wrap = new THREE.Group(); wrap.add(m); wrap.scale.setScalar(s);
    const turn = new THREE.Group(); turn.rotation.y = -Math.PI / 2; turn.add(wrap);
    // ponto do cano (frente) e altura do topo da arma, já em unidades da cena
    turn.userData.muzzleZ = -(size.x * s) / 2; turn.userData.topY = (box.max.y - ctr.y) * s;
    models[k] = turn; PAINT.measure(models[k]); if (skinP) PAINT.apply(models[k], k, skinP); done++; onProgress && onProgress(done / Object.keys(GUNS).length);
  };
  // Em celulares, evite os picos de memória ao decodificar seis GLBs de uma vez: dois por vez.
  if(mobile){const queue=Object.entries(GUNS),lane=async()=>{while(queue.length)await loadGun(queue.shift())};await Promise.all([lane(),lane()])}else await Promise.all(Object.entries(GUNS).map(loadGun));
  try { // granada 3D
    const g = await loader.loadAsync(BASE + 'grenade.glb'); const m = g.scene; const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    m.position.sub(ctr); nadeModel = new THREE.Group(); nadeModel.add(m); nadeModel.scale.setScalar(0.11 / Math.max(size.x, size.y, size.z));
  } catch (e) { console.warn('granada 3D', e); }
  try { await lootInit(loader); } catch (e) { console.warn('loot', e); }
  resize(); addEventListener('resize', resize);
  setWeapon(st.wp, true);
  enableSensors(); FX.load(renderer); // chega por trás, sem segurar a entrada na partida
  requestAnimationFrame(loop);
}

function resize() { if (!renderer) return; renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight;
  camera.fov = innerWidth > innerHeight ? 50 : 70; camera.updateProjectionMatrix(); }

// Vidro das lunetas: com "transmission" o three desenha a cena inteira outra vez a cada quadro. Aqui vira uma película transparente comum.
function clearGlass(root) { root.traverse(o => { for (const m of o.isMesh ? [].concat(o.material) : []) if (m.transmission) { m.transmission = 0; m.transparent = true; m.opacity = .1; m.depthWrite = false; m.userData.glass = true; m.needsUpdate = true; } }); }
// Desenha cada arma uma vez, ainda na tela de carregamento. Sem isso o aparelho prepara a arma na primeira troca, e o jogo para por um instante.
let warmedFor = null;
async function warm() {
  await Promise.race([skinReady, new Promise(ok => setTimeout(ok, 4000))]);
  const mark = skinCode || '-', own = st.wp, auto = renderer.autoClear; if (warmedFor === mark) return;
  for (const k of Object.keys(GUNS)) { if (!models[k]) continue; setWeapon(k, true); flash.visible = true; renderer.autoClear = false; renderer.render(scene, camera); renderer.autoClear = auto; await new Promise(ok => setTimeout(ok, 0)); }
  setWeapon(own, true); warmedFor = mark;
}
function setWeapon(k, instant) {
  if (!models[k]) return; st.wp = k;
  if (cur) gunHolder.remove(cur);
  cur = models[k]; gunHolder.add(cur);
  buildArms();
  const R = cur.userData.rig; if (R) rigPlay(R, instant ? null : 'Draw');
  const G = GUNS[k]; // no espaço local da arma o cano aponta para -X
  cur.add(flash); flash.position.set(cur.userData.muzzleZ - 0.025, G.my, 0);
  cur.add(flashLight); flashLight.position.set(cur.userData.muzzleZ - 0.02, G.my, 0);
  setupLaser(k); setupHolo(k);
  anim.swap = instant ? 1 : 0; anim.recoil=0;anim.reload=0;anim.flashT=0;flash.visible=false;flashLight.intensity=0;
}

// sensores: giro do celular -> a arma "atrasa" e inclina (inércia), como uma arma de verdade
function onOrient(e) {
  if (e.alpha == null || !st.gyro) return;
  const d = (a, b) => { let x = a - b; if (x > 180) x -= 360; if (x < -180) x += 360; return x; };
  if (mot.lastA != null) { mot.yawV += d(e.alpha, mot.lastA); mot.pitchV += d(e.beta, mot.lastB); mot.rollV += d(e.gamma, mot.lastG); }
  mot.lastA = e.alpha; mot.lastB = e.beta; mot.lastG = e.gamma;
}
function onMotion(e) { if (!st.gyro) return; const a = e.acceleration; if (!a || a.x == null) return; const m = Math.hypot(a.x, a.y, a.z); mot.acc += (m - mot.acc) * 0.2; }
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
  const dt = Math.min(0.08, (now - last) / 1000); last = now; // celular lento: o jogo pula quadros em vez de ficar em câmera lenta
  if (!cur || !renderer.domElement.isConnected || renderer.domElement.style.visibility==='hidden' || !document.getElementById('game')?.classList.contains('on')) return;
  const G = GUNS[st.wp];
  // giro acumulado neste quadro (graus). Em paisagem os eixos trocam: usamos a soma como "movimento".
  const land = innerWidth > innerHeight;
  const yawRate = land ? mot.pitchV : mot.yawV, pitchRate = land ? -mot.yawV : mot.pitchV;
  mot.yawV = mot.pitchV = 0; const rollRate = mot.rollV; mot.rollV = 0;
  // modo Arena: o giro vem do dedo/mouse e o balanço do andar vem da velocidade do personagem
  const yawR = yawRate + mot.lx, pitchR = pitchRate + mot.ly; mot.lx = mot.ly = 0;
  if (!st.gyro) mot.acc = lerp(mot.acc, st.walk * 1.6, 0.12);
  // mola amortecida: a arma fica para trás do movimento e volta
  mot.swayX = lerp(mot.swayX, THREE.MathUtils.clamp(-yawR * 0.012, -0.06, 0.06), 0.25);
  mot.swayY = lerp(mot.swayY, THREE.MathUtils.clamp(-pitchR * 0.012, -0.05, 0.05), 0.25);
  mot.roll = lerp(mot.roll, THREE.MathUtils.clamp(yawR * 0.02 + rollRate * 0.01, -0.35, 0.35), 0.18);
  mot.bob += dt * (2.2 + Math.min(6, mot.acc * 3));
  const bobA = 0.004 + Math.min(0.012, mot.acc * 0.004);

  anim.adsK = lerp(anim.adsK, st.aiming ? 1 : 0, 1 - Math.pow(0.0005, dt));
  anim.hideK = lerp(anim.hideK, st.hidden ? 1 : 0, 1 - Math.pow(0.002, dt));
  anim.swap = Math.min(1, anim.swap + dt / .36);
  anim.recoil = Math.max(0, anim.recoil - dt * (st.wp === 'sniper' ? 4 : 9));
  if (anim.reload > 0) anim.reload = Math.max(0, anim.reload - dt / anim.reloadDur);

  const a = anim.adsK, sw = 1 - a * 0.8;
  const hip = G.hip, ads = [-(G.sightX || 0), G.sight != null ? -G.sight : -cur.userData.topY + 0.008, G.ads[2]]; // sem sight: topo da arma alinhado com a mira
  let x = lerp(hip[0], ads[0], a), y = lerp(hip[1], ads[1], a), z = lerp(hip[2], ads[2], a);
  let rx = 0, ry = lerp(G.yaw, 0, a), rz = 0;
  // balanço parado/andando
  const bobK = bobA * (1 - a * 0.95); // mirando, quase não balança: a alça não sai de trás da mira branca
  x += Math.sin(mot.bob) * bobK; y += Math.abs(Math.cos(mot.bob)) * bobK;
  // inércia do giro do celular
  x += mot.swayX * sw; y += mot.swayY * sw; ry += mot.swayX * 2.2 * sw; rx += mot.swayY * 2 * sw; rz += mot.roll * sw;
  // coice
  const r = anim.recoil*anim.recoil, motion=reduceFX()?.38:1; z += r * G.kick*motion; rx += r * G.rise*motion; y += r * .008*motion;
  // Three phases: lower/tilt, magazine seat, and recover. The M4 keeps its authored clip.
  const R=cur.userData.rig;if(R)rigStep(R,dt);
  if(anim.reload>0){
    const p=1-anim.reload,{hold,seat,settle}=reloadPose(p);
    if(R){rz+=hold*.22*motion;rx+=hold*.05*motion;y+=hold*.02*motion;x-=hold*.016*motion;}
    else{rz+=hold*.68*motion;rx-=hold*.25*motion;y-=hold*.085*motion;x-=hold*.035*motion;z+=(seat*.018+settle*.014)*motion;}
  }
  // Draw from below, smooth deceleration and a subtle settle at the end.
  const swp=1-ease(anim.swap),settle=Math.sin(Math.PI*anim.swap)*swp;
  y-=swp*.23*motion;rx-=swp*.48*motion;rz+=settle*.16*motion;
  // escondida (luneta / morto / granada)
  y -= anim.hideK * 0.35;
  gunHolder.position.set(x, y, z); gunHolder.rotation.set(rx, ry, rz);

  anim.flashT=Math.max(0,anim.flashT-dt);
  const F=FX_STYLE[st.wp],fade=anim.flashT/F.life;
  flash.visible=anim.flashT>0&&!st.hidden;flashLight.intensity=flash.visible&&!reduceFX()?2.8*fade:0;if(flash.userData.off)flash.visible=false;
  if(flash.visible){const k=F.flash*(.62+.38*fade);flash.scale.set(k,k,1);flash.material.opacity=reduceFX()?.36:.8*fade;}
  fxStep(dt); tracerStep(dt); laserStep(); holoStep(); lootStep(dt); holesStep(dt);
  renderer.autoClear = false; renderer.clear();
  if (world) { try { world(dt, now); } catch (e) { console.warn('arena', e); } renderer.clearDepth(); }
  else if (lootRender()) renderer.clearDepth();
  if (!st.third) { renderer.render(scene, camera); FX.overlay(renderer, camera, 'view'); } // terceira pessoa: a arma está na mão do personagem, no mundo
  if (window.CLIP && CLIP.on) CLIP.paint(renderer.domElement); // clipe: copia o quadro logo depois do render
}

// ================= Braços e mãos (geometria procedural, masculino/feminino, tom de pele) =================
import { RoundedBoxGeometry } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/geometries/RoundedBoxGeometry.js';
const SKINS = ['#e3b48f', '#c08156', '#9a5f3b', '#5e3922'];
const armCfg = { female: false, skin: 1 };
// Empunhaduras medidas em cada modelo (metros, eixo da arma: frente = -Z).
// g = cabo (mão direita); f = apoio (mão esquerda). t = inclinação do cabo (rad). kind: 'grip' (cabo vertical) | 'rail' (guarda-mão horizontal)
const GRIPS = {
  pistol: { R: { p: [0, -0.046, 0.09], t: -0.42, r: 0.016 }, L: { p: [0, -0.054, 0.094], t: -0.42, r: 0.027, kind: 'support' }, elbowR: [0.16, -0.3, 0.32], elbowL: [-0.2, -0.3, 0.3] },
  rifle:  { R: { p: [0, -0.02, 0.147], t: -0.38, r: 0.017 }, L: { p: [0, 0.043, -0.067], r: 0.02, kind: 'rail' }, elbowR: [0.2, -0.3, 0.36], elbowL: [-0.16, -0.34, 0.05] },
  sniper: { R: { p: [0, -0.073, 0.153], t: -0.33, r: 0.017 }, L: { p: [0, 0.008, -0.13], r: 0.021, kind: 'rail' }, elbowR: [0.2, -0.3, 0.36], elbowL: [-0.16, -0.34, 0.08] },
  mpistol: { R: { p: [0, -0.038, 0.06], t: -0.42, r: 0.016 }, L: { p: [0, -0.046, 0.064], t: -0.42, r: 0.027, kind: 'support' }, elbowR: [0.16, -0.3, 0.32], elbowL: [-0.2, -0.3, 0.3] },
  smg:     { R: { p: [0, -0.033, 0.1], t: -0.35, r: 0.017 }, L: { p: [0, 0.048, -0.127], r: 0.022, kind: 'rail' }, elbowR: [0.2, -0.3, 0.3], elbowL: [-0.16, -0.34, 0.05] },
  carbine: { R: { p: [0, -0.033, 0.113], t: -0.4, r: 0.017 }, L: { p: [0, 0.063, -0.15], r: 0.025, kind: 'rail' }, elbowR: [0.2, -0.3, 0.27], elbowL: [-0.16, -0.34, -0.02] },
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
  if (armsGroup) { armsGroup.parent && armsGroup.parent.remove(armsGroup); if (!armsGroup.userData.rigArms) armsGroup.traverse(o => o.geometry && o.geometry.dispose()); armsGroup = null; }
  if (rigTint()) { if (cur.userData.rig) return; armsGroup = rigArmsFor(st.wp); if (armsGroup) { gunHolder.add(armsGroup); return; } }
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

// ================= Braços com esqueleto (vêm junto com a M4 do fuzil) =================
// O arquivo traz antebraços com luva e dedos articulados + as animações da M4.
// No fuzil tocamos as animações; nas outras armas copiamos os braços na pose parada
// e movemos cada antebraço até o cabo (mão direita) e o apoio (mão esquerda) daquela arma.
import { clone as skelClone } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/SkeletonUtils.js';
let RIGSRC = null; // { scene, clips, wrapPos, wrapScale }
const SKIN_TINT = ['#ffffff', '#e6c8b4', '#a07a64', '#5c4236'];
// ajuste fino por arma (metros, espaço da arma: frente = -Z). R/L: deslocamento extra da mão; rL/rR: giro extra do antebraço (rad, x/y/z)
const M4GRIP = { R: [0, -0.035, 0.13], L: [0, 0.034, -0.09] }; // cabo e guarda-mão da M4 no espaço da arma
const RIGFIT = { // medido em vistas laterais: mão direita fechada no cabo com o indicador no guarda-mato
  pistol:  { R: [0, 0.045, 0.012], L: [0, 0.04, 0.01], rL: [0, 0, 0], rR: [0, 0, 0] },
  mpistol: { R: [0, 0.045, 0.012], L: [0, 0.04, 0.01], rL: [0, 0, 0], rR: [0, 0, 0] },
  sniper:  { R: [0, 0.03, -0.07], L: [0, 0, 0], rL: [0, 0, 0], rR: [0, 0, 0] },
  smg:     { R: [0, 0.03, -0.02], L: [0, 0, 0], rL: [0, 0, 0], rR: [0, 0, 0] },
  carbine: { R: [0, 0.02, -0.01], L: [0, 0, 0], rL: [0, 0, 0], rR: [0, 0, 0] },
};
function shiftClips(list) { // as animações vêm numa linha do tempo só: cada uma passa a começar em 0
  const out = {};
  for (const c of list) { let t0 = Infinity; for (const t of c.tracks) t0 = Math.min(t0, t.times[0]);
    for (const t of c.tracks) for (let i = 0; i < t.times.length; i++) t.times[i] -= t0; c.resetDuration(); out[c.name] = c; }
  return out;
}
function rigWrap(m) { // mesma montagem para o fuzil e para as cópias dos braços: cano para -X dentro de "turn"
  const wrap = new THREE.Group(); wrap.add(m); wrap.scale.setScalar(RIGSRC.wrapScale); m.position.copy(RIGSRC.wrapPos);
  const inner = new THREE.Group(); inner.rotation.y = -Math.PI / 2; inner.add(wrap); // +Z (cano do arquivo) -> -X
  const turn = new THREE.Group(); turn.rotation.y = -Math.PI / 2; turn.add(inner); return turn;
}
function setupRig(g, G) {
  const m = g.scene, clips = shiftClips(g.animations);
  m.traverse(o => { if (o.isMesh) { o.frustumCulled = false; if (o.material) o.material.envMapIntensity = 0.8; } });
  const mixer = new THREE.AnimationMixer(m), idle = mixer.clipAction(clips.Fire); idle.play(); mixer.update(0); m.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(m.getObjectByName('Main_M4_D_0')), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
  const s = G.len / size.z;
  addSleeves(m, s); // antes de montar na hierarquia (matrizes dos pais ainda não atualizadas)
  RIGSRC = { scene: m, clips, wrapScale: s, wrapPos: ctr.clone().negate() };
  const turn = rigWrap(m);
  turn.userData.muzzleZ = -(size.z * s) / 2; turn.userData.topY = (box.max.y - ctr.y) * s;
  const R = { mixer, clips, act: idle, mag2: m.getObjectByName('Mag2'), scene: m };
  if (R.mag2) R.mag2.visible = false;
  mixer.addEventListener('finished', e => { if (e.action === R.act && e.action.getClip().name !== 'Fire') rigPlay(R, null); });
  turn.userData.rig = R; rigTint(); return turn;
}
// Os braços da M4 terminam logo atrás do cotovelo: quando a arma sobe (balanço, coice, recarga, armas mais curtas)
// a ponta aberta do braço aparecia "vazada" na tela. Uma manga de tecido presa no osso do antebraço
// cobre essa ponta e segue para trás até sair da tela, acompanhando todas as animações.
function addSleeves(m, s) {
  m.updateMatrixWorld(true);
  const skin = []; m.traverse(o => { if (o.isSkinnedMesh) { o.skeleton.update(); skin.push(o); } }); // matrizes dos ossos ainda não calculadas (antes do 1º quadro)
  const mat = new THREE.MeshStandardMaterial({ color: '#2f342b', roughness: 0.92, metalness: 0.02, envMapIntensity: 0.4, bumpMap: clothTex || (clothTex = noiseTex(128, 90, true)), bumpScale: 1.2 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: '#22261f', roughness: 0.85, envMapIntensity: 0.4 });
  for (const [fa, hd] of [['RightForeArm_04', 'RightHand_05'], ['LeftForeArm_027', 'LeftHand_028']]) {
    const bone = m.getObjectByName(fa), hand = m.getObjectByName(hd); if (!bone || !hand) continue;
    const A = bone.getWorldPosition(new THREE.Vector3()), H = hand.getWorldPosition(new THREE.Vector3());
    const ax = H.clone().sub(A); const L = ax.length(); ax.normalize();
    // anel de vértices na ponta de trás do braço (atrás do cotovelo): centro e raio
    const C = new THREE.Vector3(), v = new THREE.Vector3(), pts = []; let tMin = 0;
    for (const o of skin) { const P = o.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); o.applyBoneTransform(i, v); o.localToWorld(v);
        const d = v.clone().sub(A), t = d.dot(ax); if (t > L * 0.08 || d.clone().addScaledVector(ax, -t).length() > L * 0.35) continue;
        pts.push(v.clone()); C.add(v); tMin = Math.min(tMin, t); } }
    if (!pts.length) continue; C.divideScalar(pts.length);
    let r = 0; for (const q of pts) { const d = q.clone().sub(C); r = Math.max(r, d.addScaledVector(ax, -d.dot(ax)).length()); }
    const len = 0.45 / s; // 45 cm em unidades da cena
    const start = C.clone().addScaledVector(ax, -C.clone().sub(A).dot(ax)).addScaledVector(ax, tMin + 0.025 / s); // eixo do braço, 2,5 cm à frente da ponta aberta
    const geo = new THREE.CylinderGeometry(r * 0.92, r * 1.15, len, 18, 1, false); geo.translate(0, -len / 2, 0); // topo na origem, segue para -Y
    const sl = new THREE.Mesh(geo, mat); sl.userData.sleeve = true; sl.frustumCulled = false;
    sl.position.copy(start); sl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax); // -Y = para trás
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(r * 0.92, r * 0.08, 8, 24), cuffMat); cuff.rotation.x = Math.PI / 2; cuff.userData.sleeve = true; sl.add(cuff);
    sl.updateMatrix(); sl.updateMatrixWorld(true); bone.attach(sl);
  }
}
// toca uma animação uma vez (dur = segundos desejados); null = pose parada
function rigPlay(R, name, dur) {
  const c = R.clips[name || 'Fire']; if (!c) return;
  const a = R.mixer.clipAction(c); if (R.act && R.act !== a) R.act.stop();
  a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true;
  a.timeScale = name ? (dur ? c.duration / dur : 1) : 0; a.play(); R.act = a;
  if (R.mag2) R.mag2.visible = !!name && name.startsWith('Reload');
}
function rigStep(R, dt) { R.mixer.update(dt); }
function rigTint() { // tom de pele do perfil (a textura original é clara)
  if (!RIGSRC) return false;
  RIGSRC.scene.traverse(o => { if (o.isSkinnedMesh && o.material && /hand/i.test(o.material.name)) o.material.color.set(SKIN_TINT[armCfg.skin] ?? SKIN_TINT[1]); });
  return true;
}
const _fv = new THREE.Vector3();
function rigArmsFor(k) {
  const fit = RIGFIT[k], grip = GRIPS[k]; if (!fit || !grip) return null;
  const m = skelClone(RIGSRC.scene); m.position.set(0, 0, 0);
  const mixer = new THREE.AnimationMixer(m); mixer.clipAction(RIGSRC.clips.Fire).play(); mixer.update(0);
  const rm = []; m.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && !o.userData.sleeve) rm.push(o); }); rm.forEach(o => o.parent.remove(o));
  const turn = rigWrap(m); turn.userData.rigArms = true;
  gunHolder.add(turn); turn.updateMatrixWorld(true);
  const local = o => gunHolder.worldToLocal(o.getWorldPosition(new THREE.Vector3())); // GRIPS está no espaço do gunHolder
  const sides = { R: ['RightForeArm_04', 'RightHand_05', 'RightHandMiddle1_014'], L: ['LeftForeArm_027', 'LeftHand_028', 'LeftHandMiddle1_037'] };
  for (const side of ['R', 'L']) {
    const [fa, hd, kn] = sides[side].map(n => m.getObjectByName(n)); if (!fa) continue;
    // ponto onde a mão da M4 segura (entre punho e dedos), em espaço da arma
    // desloca o antebraço pela diferença entre o cabo/apoio desta arma e o da M4 (mesma convenção do GRIPS)
    const d = new THREE.Vector3(...grip[side].p).sub(_fv.set(...M4GRIP[side])).add(_fv.set(...fit[side]));
    const p = local(fa).add(d); gunHolder.localToWorld(p); fa.parent.worldToLocal(p); fa.position.copy(p);
    const r = fit['r' + side]; if (r[0] || r[1] || r[2]) fa.quaternion.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)));
  }
  gunHolder.remove(turn); return turn;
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
  const max=reduceFX()?36:100;if(parts.length>=max){const old=parts.shift();fxRoot.remove(old.sp);old.sp.material.dispose();}
  const add = kind !== 'smoke';
  const m = new THREE.SpriteMaterial({ map: kind === 'smoke' ? TX.smoke : TX.spark, color, transparent: true, opacity, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  const sp = new THREE.Sprite(m); sp.position.copy(pos); sp.scale.setScalar(s0); m.rotation = Math.random() * 6.28; fxRoot.add(sp);
  parts.push({ sp, vel, life, max: life, s0, s1, kind, op: opacity, spin: (Math.random() - .5) * 2 });
}
const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
const VIEW_FX={pistol:'view_small',mpistol:'view_small',rifle:'view_auto',smg:'view_auto',carbine:'view_auto',sniper:'view_heavy'};
function muzzleFx() {
  const pos=flash.getWorldPosition(new THREE.Vector3());cur.getWorldQuaternion(_q);
  const fwd=new THREE.Vector3(-1,0,0).applyQuaternion(_q),F=FX_STYLE[st.wp],quiet=reduceFX(),done=FX.play(VIEW_FX[st.wp]||'view_auto',pos,fwd,1,'view');
  flash.userData.off=done;
  if(!done)for(let i=0;i<(quiet?2:F.sparks);i++){const v=fwd.clone().multiplyScalar(.65+Math.random()*1.25).add(new THREE.Vector3((Math.random()-.5)*.8,(Math.random()-.2)*.65,(Math.random()-.5)*.8));
    spawn('spark',pos,v,.09+Math.random()*.13,.01+Math.random()*.008,.002,F.color,quiet?.4:.85);}
  // Arena already draws the world tracer; avoid duplicating it in the foreground.
  if(!world&&!quiet)tracer(pos);
  if(!done&&!quiet)for(let i=0;i<F.smoke;i++)spawn('smoke',pos.clone().addScaledVector(fwd,.015*i),fwd.clone().multiplyScalar(.22+Math.random()*.18).add(new THREE.Vector3(0,.1,0)),.36+Math.random()*.32,.025,.11,0xd8d8d8,.22);
  if(quiet)return;
  if(shells.length>=14){const old=shells.shift();fxRoot.remove(old.m);}
  const small=st.wp==='pistol'||st.wp==='mpistol',key=small?'small':'large';
  shellGeo[key]??=new THREE.CylinderGeometry(.0045,.0045,small?.018:.03,8);
  const sh=new THREE.Mesh(shellGeo[key],shellMat||(shellMat=new THREE.MeshStandardMaterial({color:'#c8a040',metalness:1,roughness:.3})));
  sh.position.copy(cur.localToWorld(new THREE.Vector3(GUNS[st.wp].port,GUNS[st.wp].my-.01,-.02)));
  fxRoot.add(sh);shells.push({m:sh,v:new THREE.Vector3(.65+Math.random()*.4,.65+Math.random()*.35,.12),w:new THREE.Vector3(Math.random()*16,Math.random()*20,0),life:.55});
}
let shellMat=null,tracerM=null;const shellGeo={};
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
  boomLight.position.copy(p).add(new THREE.Vector3(0, .5, 1)); boomLight.intensity = 60; boomT = .45;
  if (FX.play('explosion', p, null, .62, 'view')) return;
  spawn('fire', p, new THREE.Vector3(0, .3, 0), .38, .6, 3.2, 0xffb24a);
  spawn('fire', p, new THREE.Vector3(0, .5, 0), .55, .4, 2.2, 0xff6a1a);
  for (let i = 0; i < 46; i++) { const v = new THREE.Vector3((Math.random() - .5), Math.random() * .9 + .1, (Math.random() - .5)).normalize().multiplyScalar(3 + Math.random() * 6);
    spawn('spark', p, v, .18 + Math.random() * .28, .03 + Math.random() * .03, .004, 0xffc46a); }
  for (let i = 0; i < 22; i++) { const v = new THREE.Vector3((Math.random() - .5) * 1.4, .25 + Math.random() * .6, (Math.random() - .5) * 1.4);
    const g = 0x666666 + Math.floor(Math.random() * 0x30) * 0x010101;
    spawn('smoke', p.clone().add(new THREE.Vector3((Math.random() - .5) * .6, Math.random() * .3, (Math.random() - .5) * .6)), v, 2.8 + Math.random() * 2.2, .5 + Math.random() * .4, 2.6 + Math.random() * 1.6, g, .75); }
}
let boomT = 0;
function fxStep(dt) {
  FX.step(dt);
  for (let i = parts.length - 1; i >= 0; i--) { const P = parts[i]; P.life -= dt; if (P.life <= 0) { fxRoot.remove(P.sp); P.sp.material.dispose(); parts.splice(i, 1); continue; }
    const k = 1 - P.life / P.max; P.sp.position.addScaledVector(P.vel, dt);
    if (P.kind === 'spark') P.vel.y -= 4 * dt; else P.vel.multiplyScalar(1 - dt * (P.kind === 'smoke' ? .6 : 2));
    P.sp.scale.setScalar(P.s0 + (P.s1 - P.s0) * (P.kind === 'smoke' ? 1 - Math.pow(1 - k, 2) : k));
    P.sp.material.rotation += P.spin * dt;
    P.sp.material.opacity = P.op * (P.kind === 'smoke' ? Math.min(1, k * 6) * Math.pow(1 - k, 2.2) : 1 - k * k);
    if (k > .5 && P.sp.material.opacity < 0.01) P.life = 0; }
  for (let i = shells.length - 1; i >= 0; i--) { const S = shells[i]; S.life -= dt; if (S.life <= 0) { fxRoot.remove(S.m); shells.splice(i, 1); continue; }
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
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.003, 12), new THREE.MeshBasicMaterial({ color: 0xff2020 }));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.004, 1, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false }));
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,20,20,1)'); r.addColorStop(.42, 'rgba(255,20,20,1)'); r.addColorStop(.55, 'rgba(255,20,20,.4)'); r.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; // vermelho cheio (sem somar luz), para aparecer também contra parede clara e céu
    const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }));
    laser = { lens, beam, dot }; scene.add(beam); scene.add(dot);
  }
  const on = k === 'pistol'; laser.beam.visible = laser.dot.visible = on;
  if (on) { cur.add(laser.lens); laser.lens.position.set(cur.userData.muzzleZ - 0.0005, GUNS[k].laser, 0); /* na saída debaixo do cano */ laser.lens.rotation.y = -Math.PI / 2; }
  else laser.lens.parent && laser.lens.parent.remove(laser.lens);
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
function laserStep() {
  if (!laser || st.wp !== 'pistol') return;
  const vis = anim.hideK < .5; laser.beam.visible = vis; laser.dot.visible = vis && anim.adsK > .6; if (!vis) return;
  laser.lens.getWorldPosition(_a); cur.getWorldQuaternion(_q);
  // o laser aponta para onde a arma aponta, encontrando a mira lá longe
  _b.set(-1, 0, 0).applyQuaternion(_q).multiplyScalar(18).add(_a); _b.lerp(new THREE.Vector3(0, 0, -18), .85); // zerado na mira
  const d = _b.clone().sub(_a), L = d.length(); laser.beam.position.copy(_a).addScaledVector(d, .5); laser.beam.scale.set(1, L, 1);
  laser.beam.quaternion.setFromUnitVectors(Y, d.normalize());
  // ponto vermelho no centro da janela da mira; a câmera da arma só enxerga até 10 m, por isso ele fica a 9
  laser.dot.position.copy(_b).multiplyScalar(9 / _b.length()); const k = 0.12; laser.dot.scale.set(k, k, 1);
}

// ================= Retículo holográfico (carabina) =================
// Anel com ponto vermelho dentro da janela da mira. Como numa mira holográfica real, ele fica "no infinito":
// é calculado pela direção do olhar, então marca para onde vai o tiro mesmo com a arma balançando, e a moldura da janela o recorta.
const HOLO = { x: 0.0445, w: 0.036, h: 0.026 }; // plano logo à frente do vidro de trás, no espaço da arma
let holo = null;
function setupHolo(k) {
  if (!holo) {
    holo = new THREE.Mesh(new THREE.PlaneGeometry(HOLO.w, HOLO.h), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, uniforms: { k: { value: 0 }, axis: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec3 v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);v=p.xyz;gl_Position=projectionMatrix*p;}',
      fragmentShader: `uniform float k;uniform vec2 axis;varying vec3 v;
        void main(){
          vec2 p=(v.xy/-v.z-axis)*1000.;float r=length(p),w=max(fwidth(p.x),.5); // milésimos de radiano; w = um ponto da tela
          vec2 q=abs(p);float a=min(q.x,q.y),b=max(q.x,q.y);
          float ring=abs(r-28.)-1.9,tick=max(a-1.9,abs(b-32.5)-4.5),dot=r-4.2,d=min(min(ring,tick),dot);
          float line=1.-smoothstep(-.5*w,.6*w,d),glow=.38*exp(-max(d,0.)/3.2);
          gl_FragColor=vec4(mix(vec3(1.,.05,.03),vec3(1.,.3,.22),line*.5),max(line,glow)*k);
        }` }));
    holo.rotation.y = Math.PI / 2; holo.renderOrder = 5; holo.frustumCulled = false; // virado para o olho
  }
  holo.removeFromParent();
  if (k === 'carbine') { const G = GUNS[k]; holo.position.set(HOLO.x, G.sight, -G.sightX); cur.add(holo); holo.visible = true; }
}
function holoStep() {
  if (!holo || st.wp !== 'carbine') return;
  const a = THREE.MathUtils.clamp((anim.adsK - .5) / .4, 0, 1) * (1 - anim.hideK); holo.visible = a > .01; if (!holo.visible) return;
  cur.getWorldQuaternion(_q); _b.set(-1, 0, 0).applyQuaternion(_q); // zerado no centro da tela, com um resto do coice
  holo.material.uniforms.k.value = a; holo.material.uniforms.axis.value.set(_b.x / -_b.z, _b.y / -_b.z).multiplyScalar(.15);
}

// ================= Mundo AR: caixa de munição no chão onde o oponente caiu =================
// Sem rastreamento do chão no navegador, ancoramos pela bússola/giroscópio: a caixa fica numa
// direção absoluta (norte, sul...) e a uma distância estimada, no nível do chão (~1,35 m abaixo do celular).
const W3 = { scene: null, cam: null, box: null, items: new Map(), q: new THREE.Quaternion(), has: false, off: null, zoom: 1, tex: {} };
const EYE = 1.35, _e = new THREE.Euler(), _q0 = new THREE.Quaternion(), _qx = new THREE.Quaternion(-Math.sqrt(.5), 0, 0, Math.sqrt(.5)), _z = new THREE.Vector3(0, 0, 1);
function worldOrient(e) {
  if (e.alpha == null) return;
  let a = e.alpha;
  if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0) { // iPhone: corrige para o norte
    const o = (360 - e.webkitCompassHeading) - e.alpha; let d = o - (W3.off ?? o); if (d > 180) d -= 360; if (d < -180) d += 360; W3.off = (W3.off ?? o) + d * 0.05; a = e.alpha + W3.off;
  } else if (e.type !== 'deviceorientationabsolute' && W3.absOK) return; // no Android usamos o evento absoluto
  if (e.type === 'deviceorientationabsolute') W3.absOK = true;
  const or = THREE.MathUtils.degToRad((screen.orientation && screen.orientation.angle) || window.orientation || 0);
  _e.set(THREE.MathUtils.degToRad(e.beta), THREE.MathUtils.degToRad(a), -THREE.MathUtils.degToRad(e.gamma), 'YXZ');
  W3.q.setFromEuler(_e).multiply(_qx).multiply(_q0.setFromAxisAngle(_z, -or)); W3.has = true;
}
function glowTex(draw, n = 256) { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); draw(g, n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function makeLootTex() {
  W3.tex.ring = glowTex((g, n) => { const h = n / 2; g.translate(h, h); g.shadowColor = '#5ff2ff'; g.shadowBlur = 14; g.strokeStyle = '#bffaff';
    const R = h - 16; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(0, 0, R - 16, 0, 7); g.stroke();
    for (let i = 0; i < 36; i++) { g.save(); g.rotate(i / 36 * Math.PI * 2); g.lineWidth = i % 3 ? 2 : 4; g.beginPath(); g.moveTo(R - 12, 0); g.lineTo(R - (i % 3 ? 4 : 0), 0); g.stroke(); g.restore(); }
    g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI * 2; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * (R - 34), Math.sin(a) * (R - 34)); } g.stroke();
    g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * (R - 34), Math.sin(a) * (R - 34)); } g.stroke();
    for (let i = 0; i < 3; i++) { g.save(); g.rotate(i / 3 * Math.PI * 2); g.lineWidth = 6; g.beginPath(); g.arc(0, 0, R + 8, -.35, .35); g.stroke(); g.restore(); } });
  W3.tex.glow = glowTex((g, n) => { const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); r.addColorStop(0, 'rgba(255,240,170,.9)'); r.addColorStop(.35, 'rgba(90,230,255,.45)'); r.addColorStop(1, 'rgba(0,120,255,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); }, 128);
  W3.tex.beam = glowTex((g, n) => { const r = g.createLinearGradient(0, n, 0, 0); r.addColorStop(0, 'rgba(140,245,255,.85)'); r.addColorStop(.25, 'rgba(90,220,255,.35)'); r.addColorStop(1, 'rgba(60,180,255,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n);
    g.globalCompositeOperation = 'destination-in'; const s = g.createLinearGradient(0, 0, n, 0); for (let i = 0; i <= 8; i++) s.addColorStop(i / 8, i % 2 ? 'rgba(0,0,0,.55)' : 'rgba(0,0,0,1)'); g.fillStyle = s; g.fillRect(0, 0, n, n); }, 64);
  W3.tex.dot = glowTex((g, n) => { const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); r.addColorStop(0, 'rgba(255,255,230,1)'); r.addColorStop(.3, 'rgba(255,214,110,.8)'); r.addColorStop(1, 'rgba(255,160,40,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); }, 64);
}
async function lootInit(loader) {
  W3.scene = new THREE.Scene(); W3.scene.environment = scene.environment;
  W3.scene.add(new THREE.HemisphereLight(0xeaf2ff, 0x40362a, 1.1)); const k = new THREE.DirectionalLight(0xffffff, 1.4); k.position.set(2, 5, 3); W3.scene.add(k);
  W3.cam = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 200);
  makeLootTex();
  try { const g = await slim(await loader.loadAsync(BASE + 'ammobox.glb')); const m = g.scene; const b = new THREE.Box3().setFromObject(m), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
    m.position.set(-c.x, -b.min.y, -c.z); W3.box = new THREE.Group(); W3.box.add(m); W3.box.scale.setScalar(0.5 / Math.max(s.x, s.y, s.z)); W3.box.userData.h = s.y * 0.5 / Math.max(s.x, s.y, s.z);
  } catch (e) { console.warn('caixa 3D', e); W3.box = new THREE.Mesh(new THREE.BoxGeometry(.5, .3, .32), new THREE.MeshStandardMaterial({ color: 0x4b5a32, roughness: .7 })); W3.box.geometry.translate(0, .15, 0); W3.box.userData.h = .3; }
  addEventListener('deviceorientationabsolute', worldOrient); addEventListener('deviceorientation', worldOrient);
}
const addMat = (map, o = 1) => new THREE.MeshBasicMaterial({ map, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
function makeLoot(id) { // caixa com anel, brilho, feixe e partículas (usada no modo câmera e na Arena)
  const root = new THREE.Group(); root.userData = { t: 0, dist: 0, grab: -1, id };
  const box = W3.box.clone(); box.rotation.y = Math.random() * 6.28; root.add(box);
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), addMat(W3.tex.ring, .95)); ring.rotation.x = -Math.PI / 2; ring.position.y = .015; root.add(ring);
  const ring2 = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), addMat(W3.tex.ring, .6)); ring2.rotation.x = -Math.PI / 2; ring2.position.y = .02; root.add(ring2);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), addMat(W3.tex.glow, .8)); glow.rotation.x = -Math.PI / 2; glow.position.y = .01; root.add(glow);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.45, .6, 1.2, 32, 1, true), addMat(W3.tex.beam, .4)); beam.position.y = .6; root.add(beam);
  const parts = []; for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: W3.tex.dot, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.userData = { a: Math.random() * 6.28, r: .25 + Math.random() * .45, p: Math.random(), v: .25 + Math.random() * .35, w: (Math.random() - .5) * 1.5 }; root.add(s); parts.push(s); }
  root.userData.fx = { box, ring, ring2, glow, beam, parts };
  return root;
}
function addLoot(id, dx, dz, dist) {
  if (!W3.scene || W3.items.has(id)) return;
  const L = Math.hypot(dx, dz) || 1, d = THREE.MathUtils.clamp(+dist || 6, 1.5, 40);
  const root = makeLoot(id); root.position.set(dx / L * d, -EYE, dz / L * d); root.userData.dist = d;
  W3.scene.add(root); W3.items.set(id, root);
}
function removeLoot(id, grabbed) { const r = W3.items.get(id); if (!r) return; if (grabbed) r.userData.grab = 0; else { W3.scene.remove(r); W3.items.delete(id); } }
function clearLoot() { for (const r of W3.items.values()) W3.scene.remove(r); W3.items.clear(); }
function animLoot(r, dt) { // devolve false quando a animação de "pegou" terminou
  const u = r.userData, f = u.fx; u.t += dt;
  f.ring.rotation.z += dt * .6; f.ring2.rotation.z -= dt * 1.1; const pul = .85 + Math.sin(u.t * 4) * .15;
  f.glow.material.opacity = .7 * pul; f.beam.material.opacity = .3 * pul; f.beam.rotation.y += dt * .8; f.box.position.y = Math.max(0, Math.sin(u.t * 2.2)) * .012;
  for (const s of f.parts) { const q = s.userData; q.p += dt * q.v; if (q.p > 1) { q.p = 0; q.a = Math.random() * 6.28; } q.a += dt * q.w;
    const rr = q.r * (1 - q.p * .5); s.position.set(Math.cos(q.a) * rr, .05 + q.p * 1.3, Math.sin(q.a) * rr); s.material.opacity = Math.sin(q.p * Math.PI); const k = .05 + (1 - q.p) * .05; s.scale.set(k, k, 1); }
  if (u.grab >= 0) { u.grab += dt; const g = u.grab / .7; f.box.scale.setScalar(Math.max(0, 1 - g) * 1 + g * .2); f.box.position.y = g * 1.2;
    [f.ring, f.ring2, f.glow, f.beam].forEach(m => m.material.opacity *= Math.max(0, 1 - g)); f.beam.scale.set(1 + g * 2, 1 + g, 1 + g * 2);
    if (g >= 1) return false; }
  return true;
}
function lootStep(dt) {
  for (const r of W3.items.values()) if (!animLoot(r, dt)) { W3.scene.remove(r); W3.items.delete(r.userData.id); }
}
function worldFov() { const land = innerWidth > innerHeight, LONG = 68, t = Math.tan(THREE.MathUtils.degToRad(LONG / 2));
  const v = land ? 2 * Math.atan(t * innerHeight / innerWidth) : THREE.MathUtils.degToRad(LONG); return 2 * Math.atan(Math.tan(v / 2) / (W3.zoom || 1)); }
function lootRender() {
  if (!W3.scene || (!W3.items.size && !W3.extra && !HOLES.list.length && !HOLES.puffs.length)) return false;
  W3.cam.aspect = innerWidth / innerHeight; W3.cam.fov = THREE.MathUtils.radToDeg(worldFov()); W3.cam.updateProjectionMatrix();
  W3.cam.quaternion.copy(W3.q); renderer.render(W3.scene, W3.cam); return true;
}
const _lv = new THREE.Vector3(), _f = new THREE.Vector3();
function aimDir() { _f.set(0, 0, -1).applyQuaternion(W3.q); return { x: +_f.x.toFixed(3), z: +_f.z.toFixed(3) }; }
function lootAtCenter() { // a mira está sobre alguma caixa?
  _f.set(0, 0, -1).applyQuaternion(W3.q); let best = null, bd = 1e9;
  for (const r of W3.items.values()) { if (r.userData.grab >= 0) continue; _lv.copy(r.position); _lv.y += .2; const d = _lv.length(); const ang = _f.angleTo(_lv.normalize());
    if (ang < Math.atan(.55 / d) + .03 && d < bd) { bd = d; best = r.userData.id; } }
  return best;
}
function lootHint() { // seta na borda da tela para a caixa mais próxima fora de vista
  let near = null; for (const r of W3.items.values()) if (r.userData.grab < 0 && (!near || r.userData.dist < near.userData.dist)) near = r;
  if (!near) return null; _lv.copy(near.position); _lv.y += .25; _lv.project(W3.cam); const behind = _lv.z > 1;
  const on = !behind && Math.abs(_lv.x) < .92 && Math.abs(_lv.y) < .92; let x = _lv.x, y = _lv.y; if (behind) { x = -x; y = -y; }
  return { on, x: (x + 1) / 2 * innerWidth, y: (1 - y) / 2 * innerHeight, dist: Math.round(near.userData.dist), ang: Math.atan2(-y, x) };
}


// ================= Marcas de tiro: furo + poeira onde o tiro errou, preso no lugar pela bússola/giroscópio =================
const HOLES = { list: [], puffs: [], tex: null, dust: null, max: 40, dist: 7 };
function holeTex() {
  return glowTex((g, n) => { const h = n / 2; g.translate(h, h);
    const r = g.createRadialGradient(0, 0, 0, 0, 0, h); r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(.16, 'rgba(8,6,5,1)'); r.addColorStop(.22, 'rgba(60,52,44,.95)');
    r.addColorStop(.36, 'rgba(40,34,28,.55)'); r.addColorStop(.6, 'rgba(30,26,22,.18)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(-h, -h, n, n);
    g.strokeStyle = 'rgba(20,16,12,.75)'; g.lineCap = 'round';
    for (let i = 0; i < 9; i++) { const a = Math.random() * 6.28, L = h * (.35 + Math.random() * .5); g.lineWidth = 1 + Math.random() * 2; g.beginPath(); g.moveTo(Math.cos(a) * h * .18, Math.sin(a) * h * .18);
      const m = .5 + Math.random() * .2, b = a + (Math.random() - .5) * .5; g.lineTo(Math.cos(b) * L * m, Math.sin(b) * L * m); g.lineTo(Math.cos(a) * L, Math.sin(a) * L); g.stroke(); }
    g.fillStyle = 'rgba(200,190,175,.35)'; for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, d = h * (.2 + Math.random() * .2); g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 1 + Math.random() * 2, 0, 7); g.fill(); }
  }, 128);
}
function addHole(wp) {
  if (!W3.scene) return;
  if (!HOLES.tex) { HOLES.tex = [holeTex(), holeTex(), holeTex()]; HOLES.dust = W3.tex.glow ? glowTex((g, n) => { const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); r.addColorStop(0, 'rgba(190,178,160,.8)'); r.addColorStop(1, 'rgba(160,150,135,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); }, 64) : null; }
  const dir = new THREE.Vector3((Math.random() - .5) * (wp === 'rifle' ? .05 : .02), (Math.random() - .5) * (wp === 'rifle' ? .05 : .02), -1).normalize().applyQuaternion(W3.q);
  const d = HOLES.dist * (0.9 + Math.random() * .2), pos = dir.clone().multiplyScalar(d);
  const s = (wp === 'sniper' ? .4 : wp === 'rifle' ? .3 : .28) * (0.85 + Math.random() * .3);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: HOLES.tex[Math.random() * 3 | 0], transparent: true, depthWrite: false, opacity: 0 }));
  m.position.copy(pos); m.lookAt(0, 0, 0); m.rotateZ(Math.random() * 6.28); m.userData = { t: 0 }; W3.scene.add(m); HOLES.list.push(m);
  while (HOLES.list.length > HOLES.max) { const o = HOLES.list.shift(); W3.scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
  if (HOLES.dust) for (let i = 0; i < 7; i++) { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: HOLES.dust, transparent: true, depthWrite: false }));
    p.position.copy(pos).addScaledVector(dir, -.05); const v = new THREE.Vector3((Math.random() - .5), Math.random() * .6 + .2, (Math.random() - .5)).multiplyScalar(.9).addScaledVector(dir, -.8);
    p.userData = { v, t: 0, life: .5 + Math.random() * .5, s: .08 + Math.random() * .1 }; W3.scene.add(p); HOLES.puffs.push(p); }
}
function holesStep(dt) {
  for (const h of HOLES.list) { if (h.userData.t < 1) { h.userData.t += dt * 8; h.material.opacity = Math.min(1, h.userData.t); } }
  for (let i = HOLES.puffs.length - 1; i >= 0; i--) { const p = HOLES.puffs[i], u = p.userData; u.t += dt; const k = u.t / u.life;
    if (k >= 1) { W3.scene.remove(p); p.material.dispose(); HOLES.puffs.splice(i, 1); continue; }
    p.position.addScaledVector(u.v, dt); u.v.multiplyScalar(1 - dt * 2.5); u.v.y -= dt * .6; const sc = u.s * (1 + k * 2.5); p.scale.set(sc, sc, 1); p.material.opacity = (1 - k) * .7; }
}
function clearHoles(){for(const o of HOLES.list.concat(HOLES.puffs)){o.parent?.remove(o);if(o.isMesh)o.geometry.dispose();o.material.dispose()}HOLES.list=[];HOLES.puffs=[]}
function resetCombatFX(){
  FX.clear();
  for(const P of parts){fxRoot.remove(P.sp);P.sp.material.dispose()}parts.length=0;
  for(const S of shells)fxRoot.remove(S.m);shells.length=0;
  if(nade){fxRoot.remove(nade.m);nade=null}if(tracerM)tracerM.visible=false;
  boomT=0;if(boomLight)boomLight.intensity=0;anim.recoil=anim.reload=anim.flashT=0;anim.swap=1;
  if(flash)flash.visible=false;if(flashLight)flashLight.intensity=0;
  const R=cur?.userData.rig;if(R)rigPlay(R,null);clearHoles();
}

// ================= Pinturas (skins) da arma em primeira pessoa =================
// setSkin muda só a arma do próprio jogador. As cópias para outros bonecos nascem originais; a pintura de cada dono entra por paintCopy (arena.js). Desenho e ajustes: weapon-paint.js e skins-catalog.js.
const copyOf = new WeakMap(); // peça da cópia -> peça da arma original
let skinCode = null, skinP = null, skinReady = Promise.resolve();
function applySkin() { for (const [k, m] of Object.entries(models)) PAINT.apply(m, k, skinP); }
function setSkin(code) {
  const S = PAINT.entry(code), next = S ? S.code : null; if (next === skinCode && (!next || skinP)) return skinReady; skinCode = next;
  return skinReady = PAINT.load(next).then(P => { if (skinCode !== next) return; skinP = P; applySkin(); }).catch(e => { console.warn('pintura', e); if (skinCode === next) { skinCode = skinP = null; applySkin(); } });
}
window.VM3 = {
  ready: false,
  async start(canvas, onProgress) { await init(canvas, onProgress); this.ready = true; },
  hasArsenal(keys) { return this.ready && !renderer.getContext().isContextLost() && keys.length === Object.keys(GUNS).length && keys.every(k => !!models[k]) && !!nadeModel; },
  enableSensors,
  setWeapon(k) { if (k !== st.wp) setWeapon(k); }, warm,
  sync(s) { st.aiming = !!s.aiming; st.hidden = !!s.hidden; if (s.wp && s.wp !== st.wp) setWeapon(s.wp); },
  fire() {anim.recoil=1;anim.flashT=FX_STYLE[st.wp].life;flash.material.rotation=Math.random()*6.28;if(!st.hidden&&!st.third)muzzleFx();const R=cur?.userData.rig;if(R)rigPlay(R,'Fire',.5);},
  resetCombatFX,
  throwNade(ms) { nadeThrow(ms); },
  setArms(c) { Object.assign(armCfg, c); buildArms(); },
  debug() { return { THREE, scene, camera, renderer, gunHolder, get cur() { return cur; }, get arms() { return armsGroup; }, RIGFIT, GUNS }; },
  reload(ms, empty) { anim.reloadDur = ms / 1000; anim.reload = 1; const R = cur && cur.userData.rig; if (R) rigPlay(R, 'Reload', ms / 1000); }, // Reload_Empty puxa a alavanca junto do rosto e a mão cobre a tela; usamos a recarga normal sempre
  impact(wp) { addHole(wp); }, clearHoles,
  addLoot, removeLoot, clearLoot, lootAtCenter, lootHint, aimDir,
  // alvos do treino pela câmera: usam a mesma cena presa na direção do celular
  arWorld(on) { if (!W3.scene) return null; W3.extra = !!on; return { THREE, scene: W3.scene, cam: W3.cam, q: W3.q, fov: worldFov }; },
  fovV() { return worldFov(); },
  // ---- ganchos do modo Arena 3D (sem câmera) ----
  setThird(on) { st.third = !!on; }, get reloading() { return anim.reload; },
  setWorld(fn) { world = fn || null; }, setGyro(on) { st.gyro = !!on; if (!on) mot.yawV = mot.pitchV = mot.rollV = 0; },
  look(dYawDeg, dPitchDeg) { mot.lx += dYawDeg; mot.ly += dPitchDeg; }, walk(k) { st.walk = k; },
  gunClone(k) { const m = models[k]; if (!m) return null; const g = new THREE.Group(); g.rotation.y = m.rotation.y; const src = [], c = m.children[0].clone(); const rm = []; let i = 0;
    m.children[0].traverse(o => src.push(o)); // clone() copia userData como JSON: o material original só existe na peça de origem
    c.traverse(o => { const from = src[i++]; if (o.isSkinnedMesh || o.userData.sleeve || o.name === 'Mag2') rm.push(o); else if (o.isMesh) { copyOf.set(o, from); if (from.userData.orig) o.material = from.userData.orig; } }); rm.forEach(o => o.parent.remove(o)); g.add(c); return g; },
  setSkin, paintCopy(o, base, k, P) { const from = copyOf.get(o); return from ? PAINT.forCopy(from, base, k, P) : base; },
  nadeClone() { return nadeModel ? nadeModel.clone() : null; }, makeLoot, animLoot, slim, fxTex() { return TX; },
  get renderer() { return renderer; }, get envMap() { return scene && scene.environment; }, hasOrient() { return W3.has; }, setZoom(z) { W3.zoom = z || 1; },
};
