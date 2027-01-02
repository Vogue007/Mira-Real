// Arena 3D do Neewhonor: o mesmo jogo, sem câmera, num mapa virtual em primeira pessoa.
// Usa o mesmo renderizador do vm3d.js (a arma em 3D é desenhada por cima do mundo).
// A página principal chama window.ARENA.* e passa um "ctx" com a sala, a rede e as regras.
// Mapa original: "Pátio 7", um pátio de contêineres com um galpão no meio, simétrico para os dois lados.
import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js';
import { MAPS, MAP_KEYS, boxGeo } from './maps.js?v=14';
import * as PEERPAINT from './peer-paint.js?v=2';
import * as LOOK from './look.js?v=2';
import { mobile } from './slim-textures.js?v=1';
import { prepare as prepareLight, detail } from './light-models.js?v=2';
import { FX } from './combat-fx.js?v=1';
import { HEAL } from './heal-fx.js?v=1';
import { PRONE_LIFT } from './prone-ground.js?v=3';
import * as SkeletonUtils from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/SkeletonUtils.js';

const V = window.VM3;
const EYE = 1.6, RAD = 0.34, SPEED = 4.6, ADS_SPEED = 2.4, RUN_SPEED = 7, G = 9.8; // RUN_SPEED: igual no servidor da arena pública
const NADE_R = 6, NADE_FUSE = 2000;
const BODY_H = 1.45, BODY_W = 0.3, HEAD_Y = 1.67, HEAD_R = 0.17;
// Posturas: em pé, agachado e deitado (altura do corpo, da cabeça e do olho; fator de velocidade)
const STANCE = [{ h: 1.45, head: 1.67, eye: 1.6, sp: 1 }, { h: 1.0, head: 1.2, eye: 1.15, sp: .5 }, { h: .42, head: .3, eye: .42, sp: .25 }, { h: .75, head: .8, eye: .9, sp: 1 }]; // 3: deslize
const SLIDE = { t: .8, from: 8, to: 3, min: 6, wait: 1.2 }, bodyH = st => st === 3 ? 1.2 : STANCE[st].h + .2; // deslize: igual em arena-physics.mjs do servidor (lá min é 5, com folga)
const JUMP_V = 5.2, STEP = .35;
const WKEYS = ['pistol', 'rifle', 'sniper', 'mpistol', 'smg', 'carbine']; // a ordem é enviada pela rede: novas armas só no fim
const SPREAD = { pistol: [.012, .002], rifle: [.026, .006], sniper: [.06, 0], mpistol: [.034, .014], smg: [.03, .01], carbine: [.024, .006] }; // [quadril, mirando] em radianos
const KICK = { pistol: .018, rifle: .011, sniper: .045, mpistol: .01, smg: .007, carbine: .008 };

// ================= Mapa (os mapas ficam em maps.js) =================
let MAP = null, MAPKEY = '', BOXES = [], RAYBOXES = [], SOLID = [], SPAWN_A = [], SPAWN_B = [], SPAWN_F = [], PATROL = [], WORLD = null; // WORLD: mapa com relevo e caixas giradas (honor-world.js); null nos mapas planos
function toBoxes(blocks) { return blocks.map(([x, z, w, d, h, kind, color, y0 = 0]) => ({ min: [x - w / 2, y0, z - d / 2], max: [x + w / 2, y0 + h, z + d / 2], kind, color, w, d, h, x, z, y0 })); }
function useMap(k) {
  MAPKEY = MAPS[k] ? k : 'patio'; MAP = MAPS[MAPKEY]; WORLD = MAP.world || null;
  if (!MAP.boxes) MAP.boxes = toBoxes(MAP.blocks);
  BOXES = MAP.boxes; RAYBOXES = BOXES.filter(b => b.kind !== 'invis'); SOLID = BOXES.filter(b => b.min[1] < 1.8); // os que bloqueiam o andar
  SPAWN_A = MAP.spawnA; SPAWN_B = SPAWN_A.map(([x, z]) => [-x, -z]); SPAWN_F = MAP.spawnF; PATROL = MAP.patrol;
}
const yawTo = (x, z) => Math.atan2(x, z); // olhar para o centro

// ================= Utilidades de raio =================
function rayBox(o, d, b) {
  let t0 = 0, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < b.min[i] || o[i] > b.max[i]) return Infinity; continue; }
    let a = (b.min[i] - o[i]) / d[i], c = (b.max[i] - o[i]) / d[i]; if (a > c) [a, c] = [c, a];
    if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return Infinity;
  }
  return t0;
}
function raySphere(o, d, c, r) {
  const ox = o[0] - c[0], oy = o[1] - c[1], oz = o[2] - c[2], b = ox * d[0] + oy * d[1] + oz * d[2], q = ox * ox + oy * oy + oz * oz - r * r, h = b * b - q;
  if (h < 0) return Infinity; const t = -b - Math.sqrt(h); return t >= 0 ? t : (q < 0 ? 0 : Infinity);
}
function rayMap(o, d, max = 300) { // distância até a primeira parede/chão
  if (WORLD) return WORLD.ray(o, d, max);
  let t = max; if (d[1] < -1e-6) t = Math.min(t, -o[1] / d[1]);
  let n = null;
  for (const b of RAYBOXES) { const k = rayBox(o, d, b); if (k < t) { t = k; n = b; } }
  return { t, box: n };
}
function rayPlayer(o, d, x, z, tol = 0, y = 0, st = 0, yaw = 0) {
  const S = STANCE[st] || STANCE[0]; let body;
  if (st === 2) { // deitado: o corpo se estende para trás da cabeça
    const bx = Math.sin(yaw), bz = Math.cos(yaw); body = Infinity;
    for (const k of [.35, .75, 1.15, 1.5]) body = Math.min(body, raySphere(o, d, [x + bx * k, y + .2, z + bz * k], .24 + tol));
  } else body = rayBox(o, d, { min: [x - BODY_W - tol, y, z - BODY_W - tol], max: [x + BODY_W + tol, y + S.h, z + BODY_W + tol] });
  const head = raySphere(o, d, [x, y + S.head, z], HEAD_R + tol);
  if (head === Infinity && body === Infinity) return null;
  return head <= body + .05 ? { t: head, head: true } : { t: body, head: false };
}
function boxNormal(b, p) { // normal da face atingida
  if (WORLD) { const dx = p[0] - b.x, dz = p[2] - b.z, u = (dx * b.c + dz * b.s) / b.hw, w = (dz * b.c - dx * b.s) / b.hd, gap = [Math.abs(Math.abs(u) - 1) * b.hw, Math.abs(Math.abs(w) - 1) * b.hd, Math.min(Math.abs(p[1] - b.y1), Math.abs(p[1] - b.y0))], i = gap.indexOf(Math.min(...gap)), s = Math.sign(i ? w : u);
    return i === 2 ? [0, Math.abs(p[1] - b.y1) < Math.abs(p[1] - b.y0) ? 1 : -1, 0] : i ? [-b.s * s, 0, b.c * s] : [b.c * s, 0, b.s * s]; }
  const e = .02;
  if (Math.abs(p[0] - b.min[0]) < e) return [-1, 0, 0]; if (Math.abs(p[0] - b.max[0]) < e) return [1, 0, 0];
  if (Math.abs(p[2] - b.min[2]) < e) return [0, 0, -1]; if (Math.abs(p[2] - b.max[2]) < e) return [0, 0, 1];
  if (Math.abs(p[1] - b.min[1]) < e) return [0, -1, 0]; return [0, 1, 0];
}
function collide(p, r = RAD, y = 0, h = 1.7) { // empurra um círculo para fora das caixas (só no plano do chão)
  if (WORLD) return WORLD.collide(p, y, h, r);
  for (let it = 0; it < 3; it++) for (const b of SOLID) {
    if (b.max[1] <= y + STEP || b.min[1] >= y + h) continue; // dá para subir (degrau) ou passar por baixo
    const cx = Math.max(b.min[0], Math.min(p.x, b.max[0])), cz = Math.max(b.min[2], Math.min(p.z, b.max[2]));
    let dx = p.x - cx, dz = p.z - cz; const L = Math.hypot(dx, dz);
    if (L >= r) continue;
    if (L < 1e-6) { // centro dentro da caixa: sai pela face mais próxima
      const o = [p.x - b.min[0], b.max[0] - p.x, p.z - b.min[2], b.max[2] - p.z], m = Math.min(...o), i = o.indexOf(m);
      if (i === 0) p.x = b.min[0] - r; else if (i === 1) p.x = b.max[0] + r; else if (i === 2) p.z = b.min[2] - r; else p.z = b.max[2] + r;
    } else { p.x = cx + dx / L * r; p.z = cz + dz / L * r; }
  }
}

function groundAt(x, z, y, r = RAD * .7) { // altura do chão sob o jogador (chão ou topo de caixa baixa)
  if (WORLD) return WORLD.ground(x, z, y, r);
  let g = 0;
  for (const b of SOLID) { const t = b.max[1]; if (t <= g || t > y + STEP) continue;
    if (x > b.min[0] - r && x < b.max[0] + r && z > b.min[2] - r && z < b.max[2] + r) g = t; }
  return g;
}

// ================= Texturas desenhadas no código =================
function canvasTex(n, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); draw(g, n);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function speckle(g, n, base, amp, count, size = 2) {
  g.fillStyle = base; g.fillRect(0, 0, n, n);
  for (let i = 0; i < count; i++) { const v = (Math.random() - .5) * amp | 0, a = Math.random() * .5 + .1;
    g.fillStyle = v > 0 ? `rgba(255,255,255,${a * v / amp})` : `rgba(0,0,0,${-a * v / amp})`; g.fillRect(Math.random() * n, Math.random() * n, size, size); }
}
const TEX = {};
function makeTextures() {
  TEX.ground = canvasTex(512, (g, n) => { speckle(g, n, '#5b5c5e', 120, 26000, 2);
    g.strokeStyle = 'rgba(20,20,20,.35)'; g.lineWidth = 2; for (let i = 0; i < 6; i++) { g.beginPath(); let x = Math.random() * n, y = Math.random() * n; g.moveTo(x, y);
      for (let k = 0; k < 8; k++) { x += (Math.random() - .5) * 60; y += (Math.random() - .5) * 60; g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 5; i++) { const r = g.createRadialGradient(Math.random() * n, Math.random() * n, 0, Math.random() * n, Math.random() * n, 120); r.addColorStop(0, 'rgba(0,0,0,.12)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); } });
  TEX.concrete = canvasTex(256, (g, n) => { speckle(g, n, '#a3a19b', 70, 9000, 2); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, n - 3, n, 3); g.fillRect(n - 3, 0, 3, n);
    const r = g.createLinearGradient(0, 0, 0, n); r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(60,50,40,.18)'); g.fillStyle = r; g.fillRect(0, 0, n, n); });
  TEX.cont = canvasTex(256, (g, n) => { g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, n, n);
    for (let x = 0; x < n; x += 16) { const r = g.createLinearGradient(x, 0, x + 16, 0); r.addColorStop(0, 'rgba(0,0,0,.28)'); r.addColorStop(.5, 'rgba(255,255,255,.18)'); r.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = r; g.fillRect(x, 0, 16, n); }
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, n, 10); g.fillRect(0, n - 10, n, 10); g.fillRect(0, 0, 8, n); g.fillRect(n - 8, 0, 8, n);
    for (let i = 0; i < 1800; i++) { g.fillStyle = `rgba(90,50,20,${Math.random() * .25})`; g.fillRect(Math.random() * n, Math.random() * n, 2 + Math.random() * 3, 1 + Math.random() * 2); } });
  TEX.crate = canvasTex(256, (g, n) => { g.fillStyle = '#9a7445'; g.fillRect(0, 0, n, n);
    for (let y = 0; y < n; y += 32) { g.fillStyle = `rgba(0,0,0,${.08 + Math.random() * .1})`; g.fillRect(0, y, n, 32); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, y, n, 2); }
    for (let i = 0; i < 400; i++) { g.strokeStyle = `rgba(60,35,15,${Math.random() * .3})`; g.beginPath(); const y = Math.random() * n; g.moveTo(0, y); g.lineTo(n, y + (Math.random() - .5) * 6); g.stroke(); }
    g.strokeStyle = '#5a3e1e'; g.lineWidth = 22; g.strokeRect(11, 11, n - 22, n - 22); g.lineWidth = 18; g.beginPath(); g.moveTo(16, 16); g.lineTo(n - 16, n - 16); g.stroke(); });
  TEX.barrier = canvasTex(256, (g, n) => { speckle(g, n, '#b7b4ab', 60, 7000, 2);
    g.save(); g.beginPath(); g.rect(0, 30, n, 40); g.clip(); for (let x = -64; x < n + 64; x += 48) { g.fillStyle = '#e0b400'; g.beginPath(); g.moveTo(x, 30); g.lineTo(x + 24, 30); g.lineTo(x + 64, 70); g.lineTo(x + 40, 70); g.fill(); g.fillStyle = '#1a1a1a'; g.beginPath(); g.moveTo(x + 24, 30); g.lineTo(x + 48, 30); g.lineTo(x + 88, 70); g.lineTo(x + 64, 70); g.fill(); } g.restore(); });
  TEX.roof = canvasTex(256, (g, n) => { g.fillStyle = '#4a4f55'; g.fillRect(0, 0, n, n); for (let x = 0; x < n; x += 20) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, 0, 4, n); } });
  TEX.hole = canvasTex(64, (g, n) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 30); r.addColorStop(0, 'rgba(10,10,10,1)'); r.addColorStop(.25, 'rgba(25,22,20,.95)'); r.addColorStop(.5, 'rgba(60,55,50,.5)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); });
  TEX.scorch = canvasTex(128, (g, n) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 62); r.addColorStop(0, 'rgba(10,8,6,.9)'); r.addColorStop(.6, 'rgba(20,16,12,.5)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); });
  TEX.blob = canvasTex(64, (g, n) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); });
  TEX.line = canvasTex(64, (g, n) => { g.fillStyle = 'rgba(240,230,200,.75)'; g.fillRect(0, 0, n, n); for (let i = 0; i < 300; i++) { g.clearRect(Math.random() * n, Math.random() * n, 2, 2); } });
}

// ================= Cena =================
let scene = null, cam = null, sun = null, built = false, fxRoot = null, decals = [];
const SCENES = {};
function build() { makeTextures(); cam = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 600); cam.rotation.order = 'YXZ'; built = true; }
function sceneFor(k) {
  if (!SCENES[k]) { const r = MAPS[k].build({ TEX }, MAPS[k].boxes); if (V.envMap && !r.scene.environment) r.scene.environment = V.envMap; r.fx = new THREE.Group(); r.scene.add(r.fx); SCENES[k] = r; }
  const r = SCENES[k]; scene = r.scene; sun = r.sun; fxRoot = r.fx;
}

// ================= Personagens dos outros jogadores =================
const SKIN = [0xe3b48f, 0xc08156, 0x9a5f3b, 0x5e3922];
function tagSprite(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.font = '700 34px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.7)'; g.strokeText(text, 128, 34); g.fillStyle = color; g.fillText(text, 128, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(1.1, .275, 1); return s;
}
// ================= Personagens (modelos 3D do Meshy) =================
// Luna e Raven têm esqueleto com animação de andar/correr; Atlas e Maya ainda vieram sem esqueleto (ficam parados na pose).
const CHARS = { luna: 'lunar.glb', raven: 'shadow.glb', atlas: 'obsidian.glb', maya: 'ember.glb', kaio: 'neon.glb' }, CHAR_V = '?v=2'; // v2: com Run_Jump, Vault_Obstacle e Slide
const CHAR_MODELS = {};
let charsLoading = null;
function loadChars() {
  if (charsLoading) return charsLoading;
  const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
  const one = async ([k, f]) => {
    try { const g = await V.slim(await L.loadAsync(new URL('./models/chars/' + f + CHAR_V, import.meta.url).href)); const m = g.scene;
      const bb = new THREE.Box3().setFromObject(m), sc = 1.78 / (bb.max.y - bb.min.y);
      // A esfera de cada boneco sai da caixa que acabou de ser medida, e as cópias a herdam. Sem ela, o three mede vértice por vértice cada boneco novo no meio da partida.
      let hand = null; m.traverse(o => { if (o.isSkinnedMesh && o.boundingBox) o.boundingSphere = o.boundingBox.getBoundingSphere(new THREE.Sphere()); if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; if (o.material) o.material.envMapIntensity = .6; } if (o.isBone && !hand && /(right.?hand|hand_r)$/i.test(o.name)) hand = o.name; });
      for (const c of g.animations) if (!/death/i.test(c.name)) for (const t of c.tracks) if (/(hips|pelvis)\.position$/i.test(t.name)) { // tira o deslocamento do quadril (a animação fica no lugar)
        const v = t.values, x0 = v[0], z0 = v[2]; for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; } }
      CHAR_MODELS[k] = { scene: m, anims: g.animations, scale: sc, y0: -bb.min.y * sc, hand, rigged: g.animations.length > 0 };
    } catch (e) { console.warn('personagem', k, e); }
  };
  charsLoading = Promise.all(Object.entries(CHARS).map(one));
  return charsLoading;
}
// ---- Roupa da NH Store: quem tem um look salvo aparece com ele, no lugar do operador (look.js) ----
// Cada look vira mais um molde em CHAR_MODELS, com os mesmos movimentos. Tudo fica pronto (textura, modelo leve, placa de vídeo) antes de entrar em cena.
const LOOKS = new Map(), LOOK_MAX = mobile ? 5 : 12, LOOK_LIFT = { m: .185, f: .13 }; // chave -> promessa; LOOK_LIFT: como PRONE_LIFT
function wearing(key) { if (self?.A.char === key || LOOK.current()?.key === key) return true; for (const P of peers.values()) if (P.A.char === key) return true; return false; }
function loadLook(look, calm) {
  const k = look.key; if (LOOKS.has(k)) return LOOKS.get(k);
  if (LOOKS.size >= LOOK_MAX) { const old = [...LOOKS.keys()].find(x => !wearing(x) && CHAR_MODELS[x]); if (!old) return Promise.resolve(null); CHAR_MODELS[old].drop(); delete CHAR_MODELS[old]; LOOKS.delete(old); }
  const job = (async () => {
    const woman = look.body === 'f', lend = CHAR_MODELS[woman ? 'luna' : 'raven'] || Object.values(CHAR_MODELS).find(c => c.rigged && !c.look); if (!lend) return null;
    const B = await LOOK.dress(look); await V.slim({ scene: B.scene }); const anims = await LOOK.moves(B, { scene: SkeletonUtils.clone(lend.scene), anims: lend.anims }, calm);
    B.scene.traverse(o => { if (o.isMesh) o.castShadow = true; }); const C = { scene: B.scene, anims, scale: B.scale, y0: B.y0 || 0, rigged: true, look, lift: LOOK_LIFT[look.body], drop: B.drop };
    const parts = []; B.scene.traverse(o => { if (o.isMesh) parts.push(o); }); for (const o of parts) { await prepareLight(o); if (calm) await new Promise(ok => setTimeout(ok, 30)); }
    CHAR_MODELS[k] = C; try { await readyLook(k, calm); } catch (e) { console.warn('preparo do look', e); } return C;
  })();
  LOOKS.set(k, job); job.then(C => { if (!C) LOOKS.delete(k); }, e => { LOOKS.delete(k); console.warn('look', e); }); return job.catch(() => null);
}
// Manda texturas e programas para a placa de vídeo antes de a pessoa aparecer: sem isso a imagem para no primeiro quadro dela
async function readyLook(k, calm) {
  const r = V.renderer; if (!r || !scene) return; const A = makeAvatar({ name: '', color: '#fff', char: k }, false); A.root.traverse(o => { if (o.isMesh) o.castShadow = false; }); A.tag.visible = false;
  const tex = new Set(); A.model.traverse(o => { if (o.material) for (const v of Object.values(o.material)) if (v?.isTexture) tex.add(v); }); for (const t of tex) { r.initTexture(t); if (calm) await new Promise(ok => setTimeout(ok, 30)); }
  await Promise.race([r.compileAsync(A.root, cam, scene), new Promise(ok => setTimeout(ok, 5000))]); A.model.traverse(o => { if (o.isSkinnedMesh) o.skeleton.dispose(); }); A.tag.material.map.dispose(); A.tag.material.dispose();
}
const lookOf = P => { const L = P.name && LOOK.of(P.name); return L && CHAR_MODELS[L.key] ? L.key : null; };
// Troca o boneco de quem já está na partida, um por quadro, sem mexer em posição, vida ou área de acerto.
function wearLook(id, P) {
  if (!P.name || fresh || !ctx.isAlive(id)) return; const L = LOOK.of(P.name); if (L === undefined) return; const now = CHAR_MODELS[P.A.char]?.look?.key || null; if ((L?.key || null) === now) return;
  if (L && !CHAR_MODELS[L.key]) { if (P.wants !== L.key) { P.wants = L.key; loadLook(L, on); } return; }
  const p = roomPlayers().find(q => q.id === id); if (!p) return; fresh = true; const old = P.A, A = P.A = makeAvatar({ ...p, char: L ? L.key : p.char }, ctx.room().mode === 'team' && !ctx.isFoe(id)); if (ctx.link || ctx.field) A.root.traverse(o => { if (o.isMesh) o.castShadow = false; });
  A.paint = old.paint; setAvatarGun(A, old.wp || 'pistol'); A.phase = old.phase; A.root.position.copy(old.root.position); A.root.rotation.copy(old.root.rotation); P.det = P.detGun = undefined; A.tag.visible = false; if (old.root.parent) scene.add(A.root); dropAvatar(old);
}
// Sombra no chão e anel: a mesma forma para todos e um material por cor, em vez de um novo a cada boneco.
let FLOOR = null; const RINGS = new Map();
function floorMarks(color) {
  FLOOR ||= { plane: new THREE.PlaneGeometry(1, 1), ring: new THREE.RingGeometry(.36, .42, 32), blob: new THREE.MeshBasicMaterial({ map: TEX.blob, transparent: true, depthWrite: false }) };
  if (!RINGS.has(color)) RINGS.set(color, new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: .85, depthWrite: false }));
  return [new THREE.Mesh(FLOOR.plane, FLOOR.blob), new THREE.Mesh(FLOOR.ring, RINGS.get(color))];
}
function makeCharAvatar(p, ally) {
  const C = CHAR_MODELS[p.char]; if (!C) return null;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const m = C.rigged ? SkeletonUtils.clone(C.scene) : C.scene.clone();
  m.scale.setScalar(C.scale); m.position.y = C.y0; m.rotation.y = Math.PI; body.add(m); // os modelos olham para +Z; o jogo usa -Z
  const A = { root, up: new THREE.Group(), legs: null, body, model: m, gunAt: new THREE.Group(), gun: null, wp: null, phase: 0, char: p.char, st: 0 };
  if (C.rigged) { const bn = {}, want = { rA: /(RightArm|upperarm_r)$/, rF: /(RightForeArm|lowerarm_r)$/, rH: /(RightHand|hand_r)$/, lA: /(LeftArm|upperarm_l)$/, lF: /(LeftForeArm|lowerarm_l)$/, lH: /(LeftHand|hand_l)$/, chest: /(Spine2|spine_03)$/, head: /(Head|head)$/, neck: /(Neck|neck_01)$/ };
    m.traverse(o => { if (o.isBone) for (const k in want) if (!bn[k] && want[k].test(o.name)) bn[k] = o; });
    if (Object.keys(want).every(k => bn[k])) { A.bones = bn; bn.arms = [bn.rA, bn.rF, bn.rH, bn.lA, bn.lF, bn.lH].map(b => [b, b.quaternion.clone()]);
      const leg = {}; m.traverse(o => { const q = o.isBone && /(Left|Right)(UpLeg|Leg|Foot)$/.exec(o.name); if (q) leg[q[1][0] + q[2]] = o; });
      if (Object.keys(leg).length === 6) bn.legs = ['L', 'R'].map(h => [leg[h + 'UpLeg'], leg[h + 'Leg'], leg[h + 'Foot'], h === 'R' ? 1 : -1]);
      bn.spine = []; for (let b = bn.chest; b && !/(Hips|pelvis)$/.test(b.name); b = b.parent) bn.spine.unshift(b);
      root.updateMatrixWorld(true); bn.look = new THREE.Vector3(0, 0, -1).applyQuaternion(bn.head.getWorldQuaternion(new THREE.Quaternion()).invert()); // para onde o rosto aponta, no espaço da cabeça
      bn.fing = { R: {}, L: {} };
      m.traverse(o => { const r = o.isBone && /(Right|Left)Hand(Thumb|Index|Middle|Ring|Pinky)([123])$/.exec(o.name); if (r) (bn.fing[r[1][0]][r[2]] ||= [])[r[3] - 1] = o; });
      for (const h of ['R', 'L']) for (const k of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']) { const f = bn.fing && bn.fing[h][k]; if (!f || f.length < 3 || !f[0] || !f[1] || !f[2]) { bn.fing = null; break; } }
      if (bn.fing) { bn.fingRest = new Map(); for (const h of ['R', 'L']) for (const k in bn.fing[h]) for (const b of bn.fing[h][k]) bn.fingRest.set(b, b.quaternion.clone()); } }
    // pose de descanso (pernas retas): usada quando o personagem está parado em pé, no lugar do quadro congelado da caminhada
    A.rest = []; m.traverse(o => { if (o.isBone && /(Hips|Spine\d?|(Left|Right)(UpLeg|Leg|Foot|ToeBase)|pelvis|spine_0\d|(thigh|calf|foot|ball)_[lr])$/.test(o.name)) A.rest.push([o, o.quaternion.clone(), /(Hips|pelvis)$/.test(o.name) ? o.position.clone() : null]); });
    A.idle = 1; A.clean = [...new Set([...A.rest.map(r => r[0]), ...(A.bones ? [bn.neck, bn.head] : [])])].map(o => [o, o.quaternion.clone(), o.position.clone()]); }
  if (C.rigged) { A.mixer = new THREE.AnimationMixer(m); A.acts = {};
    for (const c of C.anims) { const a = A.mixer.clipAction(c); a.play(); a.setEffectiveWeight(0); A.acts[c.name.toLowerCase().replace(/_inplace$/, '').replace(/_\d+$/, '')] = a; } }
  // arma: na frente do peito, apontando para onde o jogador olha
  A.gunAt.position.set(.16, 1.25, -.36); root.add(A.gunAt);
  const [blob, ring] = floorMarks(p.color); blob.rotation.x = -Math.PI / 2; blob.position.y = .015; const flat = A.flat = new THREE.Group(); root.add(flat); flat.add(blob);
  // anel no chão na cor do jogador, para saber quem é quem
  ring.rotation.x = -Math.PI / 2; ring.position.y = .02; flat.add(ring);
  const tag = tagSprite(p.name, ally ? '#5cf2a0' : '#ff8a8a'); tag.position.y = 2.05; if (ally) { tag.material.depthTest = false; tag.renderOrder = 5; } root.add(tag); A.tag = tag;
  return A;
}
// O mixer só escreve no osso quando o valor da animação muda. Com a pose parada (agachado sem andar), o giro da mira somava no do quadro
// anterior e o corpo se contorcia sem parar. Por isso os ossos voltam à pose limpa da animação antes de cada quadro.
function mix(A, dt) {
  if (A.clean) for (const [b, q, p] of A.clean) { b.quaternion.copy(q); b.position.copy(p); }
  A.mixer.update(dt);
  if (A.clean) for (const [b, q, p] of A.clean) { q.copy(b.quaternion); p.copy(b.position); }
}
// animações por postura: [parado, andando] (em pé usa andar/correr)
const STANCE_CLIPS = [null, ['squat_stance', 'cautious_crouch_walk_forward'], ['prone_idle', 'prone_idle']]; // deitado andando: corpo na pose deitada e pernas pelo crawlLegs
// Movimentos de uma vez só: A.move = { clip, t, rate, hold }. hold: segundo da animação em que espera no ar até tocar o chão.
function startMove(A, clip, rate, hold = Infinity) { if (A.acts?.[clip]) A.move = { clip, t: 0, rate, hold }; }
function moveAnim(A, dt) {
  const M = A.move, a = A.acts[M.clip], D = a.getClip().duration; M.t = Math.min(M.t + dt * M.rate, M.hold, D - .001); a.timeScale = 0; a.time = M.t;
  const f = Math.min(1, dt * 16); for (const key in A.acts) { const b = A.acts[key], cur = b.getEffectiveWeight(); b.setEffectiveWeight(cur + ((b === a ? 1 : 0) - cur) * f); }
  mix(A, dt); A.idle = 0; holdGun(A);
}
function charAnim(A, k, dt) { // k = velocidade / velocidade máxima da postura
  if (!A.mixer) { A.phase += dt * 9 * k; A.body.position.y = Math.abs(Math.sin(A.phase)) * .04 * Math.min(1, k); return; }
  if (A.move) return moveAnim(A, dt);
  const st = A.st | 0, pair = STANCE_CLIPS[st], has = pair && A.acts[pair[0]] && A.acts[pair[1]];
  const mv = THREE.MathUtils.clamp(k / .12, 0, 1);
  for (const key in A.acts) A.acts[key]._w = 0;
  if (has) { const idle = A.acts[pair[0]], go = A.acts[pair[1]]; if (st === 1) { idle.timeScale = 0; idle.time = idle.getClip().duration * .45; } idle._w = 1 - mv; go._w += mv; if (st === 1) go.timeScale = .6 + k * .6; }
  else {
    const w = ((A.char === 'luna' || A.char === 'maya') && A.acts.walking_woman) || A.acts.walking, r = A.acts.running, run = st ? 0 : THREE.MathUtils.clamp((k - .55) / .3, 0, 1);
    if (w) { w._w = 1 - run; w.timeScale = mv < .05 ? 0 : (.5 + k) * mv; if (mv < .05) w.time = .02; }
    if (r) { r._w = run; r.timeScale = .7 + k * .5; }
  }
  // troca suave entre animações
  const f = Math.min(1, dt * 8);
  for (const key in A.acts) { const a = A.acts[key], cur = a.getEffectiveWeight(); a.setEffectiveWeight(cur + (a._w - cur) * f); }
  mix(A, dt);
  if (st === 2 && has) { A.body.position.y += ((PRONE_LIFT[A.char] ?? CHAR_MODELS[A.char]?.lift ?? 0) - A.body.position.y) * Math.min(1, dt * 40); A.phase += dt * 7 * Math.min(1.2, k); A.crawl = (A.crawl || 0) + (mv - (A.crawl || 0)) * f; crawlLegs(A); } // deitado: encosta no chão
  if (A.rest) { // parado em pé: pernas e tronco voltam para a pose reta (sem perna torta)
    const want = st === 0 ? 1 - mv : 0; A.idle += (want - A.idle) * f;
    if (A.idle > .01) for (const [b, q, pos] of A.rest) { b.quaternion.slerp(q, A.idle); if (pos) b.position.lerp(pos, A.idle); } }
  holdGun(A);
}
// morte: toca a animação de queda (uma vez, e fica no chão). Devolve false se o personagem não tem essa animação.
function charDie(A, dt) {
  const d = A.mixer && A.acts.death_shot; if (!d) return false;
  A.move = null; if (!A.dying) { A.dying = true; d.reset(); d.setLoop(THREE.LoopOnce, 1); d.clampWhenFinished = true; d.timeScale = 1.15; d.play(); }
  const f = Math.min(1, dt * 14); // troca rápida da pose atual para a queda
  for (const key in A.acts) { const a = A.acts[key], cur = a.getEffectiveWeight(), w = a === d ? 1 : 0; a.setEffectiveWeight(cur + (w - cur) * f); }
  if (A.gun) A.gun.visible = false; // a arma cai da mão
  mix(A, dt); return true;
}
function charRevive(A) {
  if (!A.dying) return; A.dying = false; const d = A.acts.death_shot;
  d.setEffectiveWeight(0); d.setLoop(THREE.LoopRepeat, Infinity); d.clampWhenFinished = false; d.paused = false; d.timeScale = 1;
  if (A.gun) A.gun.visible = true;
}
// ================= Mãos na arma (IK de dois ossos: ombro-cotovelo-pulso) =================
// Ponto do cabo (mão direita) e do apoio (mão esquerda) em cada arma, e onde fica o pulso em relação a eles.
const GRIP = {
  pistol: { R: [0, -.046, .09], L: [0, -.054, .094], wR: [.01, -.05, .102], wL: [-.035, -.05, .102], },
  rifle: { R: [0, -.02, .147], L: [0, .02, -.067], wR: [.01, -.05, .197], wL: [-.03, -.06, -.027] },
  sniper: { R: [0, -.073, .153], L: [0, .008, -.13], wR: [.01, -.05, .2], wL: [-.03, -.07, -.05] },
  mpistol: { R: [0, -.038, .06], L: [0, -.046, .064], wR: [.01, -.05, .072], wL: [-.035, -.05, .072] },
  smg: { R: [0, -.033, .1], L: [0, .026, -.127], wR: [.01, -.05, .15], wL: [-.03, -.05, -.087] },
  carbine: { R: [0, -.033, .113], L: [0, .038, -.15], wR: [.01, -.06, .163], wL: [-.03, -.06, -.11] },
};
// onde a arma fica em relação ao peito: [frente, direita, cima] por postura
const HOLD = [[.24, .13, -.01], [.24, .13, -.01], [.3, .08, .0]], HOLD_P = [[.34, .03, .06], [.34, .03, .06], [.36, .04, .02]]; // armas longas (coronha no ombro) / pistolas (braços esticados)
const _ik = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(), e: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Quaternion(), p: new THREE.Quaternion() };
function aimBone(bone, pivot, from, to) { // gira o osso para que "from" vá até "to" (em volta de "pivot")
  const v1 = _ik.d.subVectors(from, pivot).normalize(), v2 = _ik.e.subVectors(to, pivot).normalize();
  _ik.q.setFromUnitVectors(v1, v2); bone.getWorldQuaternion(_ik.w); bone.parent.getWorldQuaternion(_ik.p);
  bone.quaternion.copy(_ik.p.invert().multiply(_ik.q.multiply(_ik.w))); bone.updateMatrixWorld(true);
}
function ik2(up, lo, end, target, pole) {
  const a = up.getWorldPosition(_ik.a), b = lo.getWorldPosition(_ik.b), c = end.getWorldPosition(_ik.c);
  const l1 = a.distanceTo(b), l2 = b.distanceTo(c), dir = _ik.t.subVectors(target, a); let d = dir.length(); if (d < 1e-4) return;
  d = Math.max(Math.abs(l1 - l2) + 1e-3, Math.min(l1 + l2 - 1e-3, d)); dir.normalize();
  const cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const n = _ik.n.subVectors(pole, a); n.addScaledVector(dir, -n.dot(dir)).normalize();
  const elbow = new THREE.Vector3().copy(a).addScaledVector(dir, l1 * cosA).addScaledVector(n, l1 * sinA), hand = new THREE.Vector3().copy(a).addScaledVector(dir, d);
  aimBone(up, a.clone(), b.clone(), elbow);
  const b2 = lo.getWorldPosition(new THREE.Vector3()), c2 = end.getWorldPosition(new THREE.Vector3());
  aimBone(lo, b2, c2, hand);
}
// Rastejar: a animação pronta erguia o tronco nos antebraços a cada passada, e aqui os braços seguram a arma (o corpo flutuava).
// O corpo fica na pose deitada e cada perna, por vez, puxa o joelho para o lado e empurra, sempre rente ao chão.
function crawlLegs(A) {
  const L = A.bones && A.bones.legs; if (!L) return; A.root.updateMatrixWorld(true);
  const yaw = A.root.rotation.y, fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), y = A.root.position.y;
  worldRot(A.bones.spine[0].parent, new THREE.Quaternion().setFromAxisAngle(fwd, Math.sin(A.phase) * .07 * A.crawl));
  for (const [u, l, ft, sg] of L) { const k = (.5 - .5 * Math.cos(A.phase + (sg > 0 ? Math.PI : 0))) * A.crawl, hip = u.getWorldPosition(new THREE.Vector3()), to = ft.getWorldPosition(new THREE.Vector3());
    to.addScaledVector(fwd, .02 + .4 * k).addScaledVector(right, sg * .1 * k); to.y = y + .14;
    ik2(u, l, ft, to, hip.clone().addScaledVector(fwd, -.3).addScaledVector(right, sg).setY(y + .1)); }
}
// Tronco e cabeça viram para onde a arma aponta: a animação de agachar olha de lado e fazia os braços se cruzarem.
// Com arma longa o ombro direito fica um pouco para trás; com pistola o peito fica de frente.
const UP = new THREE.Vector3(0, 1, 0);
function aimBody(A, B, yaw, q, st, pist, fwd) {
  const sR = B.rA.getWorldPosition(_ik.a), sL = B.lA.getWorldPosition(_ik.b), rx = sR.x - sL.x, rz = sR.z - sL.z;
  const turn = angDiff(yaw - (st === 2 ? 0 : pist ? .08 : .42), Math.atan2(-rz, rx)), n = B.spine.length, right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  for (const b of B.spine) { worldRot(b, new THREE.Quaternion().setFromAxisAngle(UP, turn / n)); if (st < 2 && q) worldRot(b, new THREE.Quaternion().setFromAxisAngle(right, q * .55 / n)); }
  const look = B.look.clone().applyQuaternion(B.head.getWorldQuaternion(new THREE.Quaternion())), qh = new THREE.Quaternion().setFromUnitVectors(look, fwd);
  const half = new THREE.Quaternion().slerp(qh, .45); worldRot(B.neck, half);
  look.copy(B.look).applyQuaternion(B.head.getWorldQuaternion(new THREE.Quaternion())); worldRot(B.head, new THREE.Quaternion().slerp(qh.setFromUnitVectors(look, fwd), .95));
}
// Ponta do cano no mundo: medida uma vez em cada arma (média dos vértices da frente).
const MUZZLE = {};
function muzzleOf(A) {
  const g = A.gun; if (!g) return null; g.updateWorldMatrix(true, true);
  let m = MUZZLE[A.wp];
  if (!m) { const inv = g.matrixWorld.clone().invert(), f = new THREE.Vector3(0, 0, -1).applyQuaternion(g.quaternion.clone().invert()), v = new THREE.Vector3(), M = new THREE.Matrix4(), S = new THREE.Vector3(); let top = -Infinity, n = 0;
    const each = fn => g.traverse(o => { const P = o.isMesh && o.geometry.attributes.position; if (!P) return; M.multiplyMatrices(inv, o.matrixWorld); for (let i = 0; i < P.count; i++) fn(v.fromBufferAttribute(P, i).applyMatrix4(M)); });
    each(p => { top = Math.max(top, p.dot(f)); }); each(p => { if (p.dot(f) > top - .012) { S.add(p); n++; } }); if (!n) return null; m = MUZZLE[A.wp] = S.divideScalar(n); }
  return g.localToWorld(m.clone());
}
function holdGun(A) {
  const B = A.bones; if (!B || !A.gun) return;
  const mv = A.move?.clip, free = mv === 'vault_obstacle'; // no salto de obstáculo a mão esquerda se apoia nele
  for (const [b, r] of free ? B.arms.slice(0, 3) : B.arms) b.quaternion.copy(r); // braços partem da pose de descanso, não da animação
  A.root.updateMatrixWorld(true);
  const yaw = A.root.rotation.y, q = A.aimQ || 0, st = A.st | 0, HT = A.wp === 'pistol' || A.wp === 'mpistol' ? HOLD_P : HOLD, H = HT[st] || HT[0];
  const fwd = new THREE.Vector3(-Math.sin(yaw) * Math.cos(q), Math.sin(q), -Math.cos(yaw) * Math.cos(q)), right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), upv = new THREE.Vector3(0, 1, 0), pist = A.wp === 'pistol' || A.wp === 'mpistol';
  if (mv !== 'slide') aimBody(A, B, yaw, q, st, pist, fwd);
  const T = B.chest.getWorldPosition(new THREE.Vector3()).addScaledVector(fwd, H[0]).addScaledVector(right, H[1]).addScaledVector(upv, H[2]);
  A.gunAt.position.copy(A.root.worldToLocal(T)); A.gunAt.rotation.set(q, 0, 0); A.gunAt.updateMatrixWorld(true);
  const G = GRIP[A.wp] || GRIP.pistol, s = A.gunS || 1, at = v => A.gunAt.localToWorld(new THREE.Vector3((v[0] - G.R[0]) * s, (v[1] - G.R[1]) * s, (v[2] - G.R[2]) * s));
  const down = upv.clone().multiplyScalar(-.7);
  const sR = B.rA.getWorldPosition(new THREE.Vector3()), sL = B.lA.getWorldPosition(new THREE.Vector3());
  if (st === 2 || mv === 'slide') down.multiplyScalar(.6); // deitado: cotovelos abertos, apoiados no chão
  const poleR = sR.clone().add(down).addScaledVector(right, st === 2 ? .8 : .45).addScaledVector(fwd, -.15), poleL = sL.clone().add(down).addScaledVector(right, st === 2 ? -.8 : pist ? -.45 : -.25).addScaledVector(fwd, -.05);
  ik2(B.rA, B.rF, B.rH, at(G.wR), poleR);
  if (!free) ik2(B.lA, B.lF, B.lH, at(G.wL), poleL);
  if (B.fing && (!cam || cam.position.distanceToSquared(A.root.position) < 196)) { const gq = A.gunAt.getWorldQuaternion(new THREE.Quaternion());
    gripHand(B, 'R', at(G.cR || G.R), gq, HANDS.R, s, poleR); if (!free) gripHand(B, 'L', at(G.cL || G.L), gq, pist ? HANDS.Lp : HANDS.L, s, poleL); }
}
// ================= Mão fechada na arma (pulso girado + dedos dobrados) =================
// Direções no espaço da arma (-Z = cano, +Y = cima, +X = direita): f = para onde apontam os dedos, n = para onde a palma olha, r = raio do cabo.
// curl = dobra de cada falange [1,2,3] em graus; o indicador direito fica quase reto, no gatilho.
const HANDS = {
  R: { f: [0, -.25, -1], n: [-1, 0, 0], r: .016, fr: .35, u: .04, curl: { Index: [12, 28, 18], Middle: [80, 95, 60], Ring: [82, 95, 60], Pinky: [84, 95, 60], Thumb: [22, 22, 15] } }, // empunhadura (aperto de mão)
  L: { f: [.75, .1, -.7], n: [-.1, 1, 0], r: .022, fr: .45, curl: { Index: [60, 70, 45], Middle: [62, 72, 45], Ring: [64, 74, 45], Pinky: [66, 74, 45], Thumb: [18, 18, 10] } }, // por baixo do guarda-mão
  Lp: { f: [.35, -.45, -1], n: [1, 0, .3], r: .034, fr: .55, u: .018, curl: { Index: [55, 65, 40], Middle: [58, 68, 40], Ring: [60, 70, 40], Pinky: [62, 70, 40], Thumb: [15, 15, 10] } }, // pistola: mão de apoio por fora da outra
};
const _g = { m1: new THREE.Matrix4(), m2: new THREE.Matrix4(), q: new THREE.Quaternion(), w: new THREE.Quaternion(), p: new THREE.Quaternion(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3() };
function worldRot(bone, q) { // aplica a rotação q (no mundo) ao osso
  bone.getWorldQuaternion(_g.w); bone.parent.getWorldQuaternion(_g.p);
  bone.quaternion.copy(_g.p.invert().multiply(_g.q.copy(q).multiply(_g.w))); bone.updateMatrixWorld(true);
}
function handFrame(B, h) { // f (dedos), t (lado do polegar), n (palma) da mão no mundo
  const H = h === 'R' ? B.rH : B.lH, F = B.fing[h], hp = H.getWorldPosition(new THREE.Vector3());
  const f = F.Middle[0].getWorldPosition(new THREE.Vector3()).sub(hp), len = f.length(); f.normalize();
  const t = F.Index[0].getWorldPosition(new THREE.Vector3()).sub(F.Pinky[0].getWorldPosition(new THREE.Vector3())).normalize();
  const n = h === 'R' ? new THREE.Vector3().crossVectors(t, f).normalize() : new THREE.Vector3().crossVectors(f, t).normalize();
  if (h === 'R') t.crossVectors(f, n); else t.crossVectors(n, f);
  return { H, hp, f, t, n, len };
}
function gripHand(B, h, grip, gq, P, s, pole) {
  const fd = new THREE.Vector3(...P.f).applyQuaternion(gq).normalize(), nd = new THREE.Vector3(...P.n).applyQuaternion(gq);
  nd.addScaledVector(fd, -nd.dot(fd)).normalize();
  const td = h === 'R' ? new THREE.Vector3().crossVectors(fd, nd) : new THREE.Vector3().crossVectors(nd, fd);
  const orient = () => { const c = handFrame(B, h); _g.m1.makeBasis(fd, td, nd); _g.m2.makeBasis(c.f, c.t, c.n).transpose(); _g.q.setFromRotationMatrix(_g.m1.multiply(_g.m2)); worldRot(c.H, _g.q.clone()); return c; };
  // 1) gira a mão; 2) leva o pulso até onde a palma encosta no cabo; 3) gira de novo (o braço mudou)
  let c = orient();
  const wrist = grip.clone().addScaledVector(nd, -(P.r * s + c.len * .14)).addScaledVector(fd, -c.len * P.fr).addScaledVector(td, P.u || 0);
  const lo = h === 'R' ? B.rF : B.lF; ik2(h === 'R' ? B.rA : B.lA, lo, c.H, wrist, pole);
  c = orient();
  // metade do giro do pulso vai para o antebraço, senão a pele torce toda no punho
  const rest = B.arms[h === 'R' ? 2 : 5][1], ax = c.H.position.clone().normalize(), rel = _g.p.copy(rest).invert(); rel.premultiply(c.H.quaternion);
  let tw = 2 * Math.atan2(ax.x * rel.x + ax.y * rel.y + ax.z * rel.z, rel.w); tw = Math.atan2(Math.sin(tw), Math.cos(tw));
  worldRot(lo, new THREE.Quaternion().setFromAxisAngle(c.H.getWorldPosition(new THREE.Vector3()).sub(lo.getWorldPosition(new THREE.Vector3())).normalize(), tw * .5)); c = orient();
  // dedos: partem sempre da pose de descanso (não da animação, senão tremem) e dobram em volta do eixo do polegar, na direção da palma
  const sg = h === 'R' ? 1 : -1, F = B.fing[h];
  for (const k in F) for (const b of F[k]) b.quaternion.copy(B.fingRest.get(b)); F.Index[0].parent.updateMatrixWorld(true);
  for (const k of ['Index', 'Middle', 'Ring', 'Pinky']) for (let i = 0; i < 3; i++) { _g.q.setFromAxisAngle(td, sg * P.curl[k][i] * Math.PI / 180); worldRot(F[k][i], _g.q.clone()); }
  for (let i = 0; i < 3; i++) { _g.q.setFromAxisAngle(fd, -sg * P.curl.Thumb[i] * Math.PI / 180); worldRot(F.Thumb[i], _g.q.clone()); }
}
function makeAvatar(p, ally) {
  const CA = p.char && makeCharAvatar(p, ally); if (CA) return CA;
  const root = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: 0x3a3f33, roughness: .9 }), boot = new THREE.MeshStandardMaterial({ color: 0x1c1b19, roughness: .8 });
  const vest = new THREE.MeshStandardMaterial({ color: new THREE.Color(p.color), roughness: .55 }), skin = new THREE.MeshStandardMaterial({ color: SKIN[p.skin ?? 1], roughness: .7 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: .45, metalness: .3 });
  const legs = [], body = new THREE.Group(); root.add(body);
  for (const sx of [-1, 1]) { const L = new THREE.Group(); L.position.set(sx * .11, .9, 0);
    const th = new THREE.Mesh(new THREE.CapsuleGeometry(.085, .62, 4, 8), cloth); th.position.y = -.42; L.add(th);
    const bt = new THREE.Mesh(new THREE.BoxGeometry(.13, .1, .26), boot); bt.position.set(0, -.85, -.04); L.add(bt); body.add(L); legs.push(L); }
  const up = new THREE.Group(); up.position.y = .92; body.add(up);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(.44, .56, .26), cloth); torso.position.y = .28; up.add(torso);
  const v = new THREE.Mesh(new THREE.BoxGeometry(.48, .42, .32), vest); v.position.y = .32; up.add(v);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, .1, 8), skin); neck.position.y = .62; up.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.12, 16, 12), skin); head.position.y = .75; up.add(head);
  const helm = new THREE.Mesh(new THREE.SphereGeometry(.14, 16, 10, 0, Math.PI * 2, 0, Math.PI * .55), dark); helm.position.y = .78; up.add(helm);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(.18, .035, .03), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: .2, metalness: .6 })); visor.position.set(0, .76, -.115); up.add(visor);
  // braços segurando a arma à frente
  const armR = new THREE.Mesh(new THREE.CapsuleGeometry(.055, .42, 4, 8), cloth); armR.position.set(.2, .38, -.16); armR.rotation.x = Math.PI / 2.4; armR.rotation.z = .25; up.add(armR);
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(.055, .46, 4, 8), cloth); armL.position.set(-.1, .36, -.24); armL.rotation.x = Math.PI / 2.2; armL.rotation.z = -.7; up.add(armL);
  const gunAt = new THREE.Group(); gunAt.position.set(.08, .4, -.42); up.add(gunAt);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: TEX.blob, transparent: true, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.position.y = .015; root.add(blob);
  const tag = tagSprite(p.name, ally ? '#5cf2a0' : '#ff8a8a'); tag.position.y = 2.05; if (ally) { tag.material.depthTest = false; tag.renderOrder = 5; } root.add(tag);
  root.traverse(o => { if (o.isMesh && o !== blob) o.castShadow = true; });
  return { root, up, legs, body, gunAt, tag, gun: null, wp: null, phase: 0, st: 0 };
}
const GUN_AT = [[.16, 1.25, -.36], [.16, .86, -.36], [.16, .3, -.62]];
function poseAvatar(A, st) { // agachado: corpo encolhido; deitado: corpo no chão para trás
  if (A.st === st) return; A.st = st; const B = A.body;
  B.scale.set(1, 1, 1); B.rotation.set(0, 0, 0); B.position.set(0, 0, 0);
  const anim = A.mixer && A.acts.squat_stance && A.acts.prone_idle; // personagem com animações de agachar/deitar
  if (anim) { if (st === 2) B.position.z = .75; } // deitado: o corpo fica atrás da cabeça (onde está a câmera)
  else if (st === 1 || st === 3) { B.scale.set(1.05, .68, 1.05); }
  else if (st === 2) { B.rotation.x = -Math.PI / 2; B.position.set(0, .2, 1.62); }
  if (!A.legs && !A.bones) A.gunAt.position.set(...GUN_AT[st] || GUN_AT[0]);
  A.tag.position.y = [2.05, 1.55, .85, 1.35][st] || 2.05;
}
function setAvatarGun(A, k) {
  if (A.wp === k && A.gun) { if (A.painted !== (A.paint || null)) paintGun(A); return; } // sem arma ainda (modelo não carregou): tenta de novo no próximo quadro
  const pist = k === 'pistol' || k === 'mpistol'; const g = V.gunClone && V.gunClone(k); if (!g) return;
  if (A.gun) A.gunAt.remove(A.gun); A.wp = k; const s = pist ? 1.35 : 1.25; g.scale.setScalar(s); A.gunS = s;
  if (A.bones) { const R = (GRIP[k] || GRIP.pistol).R; g.position.set(-R[0] * s, -R[1] * s, -R[2] * s); } // o cabo fica na origem (na mão)
  else if (!pist) g.position.z = .12;
  // material próprio dos personagens (não divide com a arma em primeira pessoa, que usa outra cena e outras luzes)
  g.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; o.visible = true; if (o.material) o.material = Array.isArray(o.material) ? o.material.map(gunMat) : gunMat(o.material); } });
  A.gun = g; A.gunAt.add(g); A.painted = null; if (A.paint) paintGun(A);
}
// Pintura (skin) do dono da arma. A.paint vem de peer-paint.js; null é a arma de fábrica.
function paintGun(A) {
  const P = A.painted = A.paint || null; A.gun.traverse(o => { if (!o.isMesh || Array.isArray(o.material)) return; const base = o.factory ||= o.material; o.material = P && V.paintCopy ? V.paintCopy(o, base, A.wp, P) : base; });
}
const GUN_MATS = new WeakMap();
function gunMat(m) { let c = GUN_MATS.get(m); if (!c) { c = m.clone(); c.transparent = false; c.opacity = 1; c.depthTest = true; c.depthWrite = true; c.side = THREE.DoubleSide; if (c.transmission || c.userData.glass) { c.transmission = 0; c.color.set(0x1b2a33); c.roughness = .15; } c.needsUpdate = true; GUN_MATS.set(m, c); } return c; } // lente da luneta sem vidro de verdade: com ele, um fuzil à vista fazia o mapa inteiro ser desenhado duas vezes por quadro

// ================= Estado =================
let ctx = null, on = false;
const me = { x: 0, z: 0, y: 0, vy: 0, st: 0, eyeH: EYE, air: false, yaw: 0, pitch: 0, vx: 0, vz: 0, eye: EYE, kick: 0, kickYaw: 0, bob: 0, shake: 0, deadT: 0, run: false, runK: 0, shotT: -1e9, foot: 0, slide: 0, slideWait: 0, slideX: 0, slideZ: 0, tilt: 0 };
const peers = new Map();   // id -> { A, s:[amostras], ... }
const hist = new Map();    // id -> [{t,x,z,y,s,a}] (validação no dono da sala)
const loots = new Map(), nadesLive = [], parts = [], tracers = [];
const dummies = [];
let sendT = 0, lastSent = null, histT = 0, hurtArc = [], lootAsk = {};

function myId() { return ctx.me.id; }
function roomPlayers() { return (ctx.room().players) || []; }
function pushHist(id, x, z, y = 0, s = 0, a = 0) { let h = hist.get(id); if (!h) hist.set(id, h = []); const t = performance.now(); h.push({ t, x, z, y, s, a }); while (h.length && t - h[0].t > 2500) h.shift(); }
function spawnFor(p, players) {
  const room = ctx.room(), i = Math.max(0, players.indexOf(p));
  let s;
  if (ctx.field) { s = ctx.field.spawn(p); return { x: s[0], z: s[1], yaw: yawTo(s[0], s[1]) }; }
  if (room.mode === 'team') { const mates = players.filter(q => q.team === p.team), j = mates.indexOf(p); s = (p.team === 0 ? SPAWN_A : SPAWN_B)[j % 5]; }
  else s = SPAWN_F[(p.sp ?? i) % SPAWN_F.length];
  return { x: s[0], z: s[1], yaw: yawTo(s[0], s[1]) };
}

// ================= Entrada: toque, teclado e mouse =================
const input = { joy: null, look: null, fireLook: null, keys: {}, dx: 0, dy: 0, locked: false, mouseFire: false };
let pad = null;
const TURN = 2; // giro com Q e E, em radianos por segundo
function sens() { return (input.locked ? .0022 : .0058) / (ctx.zoom() || 1) * (ctx.sensitivity?.() ?? 1); }
function grabMouse() { if (input.locked || !pad.requestPointerLock) return; try { pad.requestPointerLock()?.catch?.(() => {}); } catch (_) {} }
// No computador o mouse (ou touchpad) só vira a câmera preso ao jogo. Começar a andar pelo teclado também prende: sem isto,
// quem ainda não clicou na tela anda com W e a câmera não vira. Com menu ou aviso por cima do jogo, o cursor continua livre.
function grabOnWalk(e) {
  if (!on || e.repeat || input.locked || !matchMedia('(any-pointer: fine)').matches || !ctx.isAlive(myId())) return;
  if (document.elementFromPoint(innerWidth / 2, innerHeight / 2) === pad) grabMouse();
}
function onPadDown(e) {
  if (!on) return; e.preventDefault();
  if (e.pointerType === 'mouse') { grabMouse(); return; }
  const left = e.clientX < innerWidth * .45;
  if (left && !input.joy) input.joy = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
  else if (!input.look) input.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  try { pad.setPointerCapture(e.pointerId); } catch (_) {}
}
function onPadMove(e) {
  if (input.joy && e.pointerId === input.joy.id) { input.joy.x = e.clientX; input.joy.y = e.clientY; }
  else if (input.look && e.pointerId === input.look.id) { input.dx += e.clientX - input.look.x; input.dy += e.clientY - input.look.y; input.look.x = e.clientX; input.look.y = e.clientY; }
}
function onPadUp(e) {
  if (input.joy && e.pointerId === input.joy.id) input.joy = null;
  if (input.look && e.pointerId === input.look.id) input.look = null;
}
function onFireDown(e) { if (!on || e.pointerType === 'mouse') return; input.fireLook = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {} }
function onFireMove(e) { const f = input.fireLook; if (!f || e.pointerId !== f.id) return; input.dx += e.clientX - f.x; input.dy += e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; }
function onFireUp(e) { if (input.fireLook && e.pointerId === input.fireLook.id) input.fireLook = null; }
function onMouseMove(e) { if (input.locked) { input.dx += e.movementX; input.dy += e.movementY; } }
function onMouseDown(e) { if (!input.locked) return; if (e.button === 0) { ctx.setFiring(true); input.mouseFire = true; } if (e.button === 2) ctx.setAim(true); }
function onMouseUp(e) { if (e.button === 0 && input.mouseFire) { ctx.setFiring(false); input.mouseFire = false; } if (e.button === 2 && input.locked) ctx.setAim(false); }
// Dedo ou tecla que ficou "preso" (ligação, troca de app, giro do celular, conexão que caiu): para de andar e de atirar.
function release() { input.joy = input.look = input.fireLook = null; input.keys = {}; input.dx = input.dy = 0; input.mouseFire = false; if (on) ctx.setFiring(false); }
function onLock() { input.locked = document.pointerLockElement === pad; }
// Fora da partida ou digitando num campo, a tecla é do campo.
function onKey(e) { const d = e.type === 'keydown'; const k = e.code; if (d && (!on || document.querySelector('dialog[open]') || e.target.closest?.('input,textarea,select'))) return; if (/^(Key[WASDQE]|Arrow(Up|Down|Left|Right)|ShiftLeft)$/.test(k)) { input.keys[k] = d; e.preventDefault(); if (d && k !== 'ShiftLeft') grabOnWalk(e); }
  if (on && d && !e.repeat) { if (k === 'Space') { jump(); e.preventDefault(); } if (k === 'KeyC') stance(); if (k === 'KeyV' && inPlay()) ctx.changeView?.(); } }
// Jogando de fato: vivo e sem menu, pausa ou aviso por cima do jogo.
function inPlay() { return on && ctx.isAlive(myId()) && !document.querySelector('dialog[open]') && document.elementFromPoint(innerWidth / 2, innerHeight / 2) === pad; }
// Roda do mouse ou dois dedos no touchpad: próxima arma ou a anterior. O touchpad manda dezenas de eventos por gesto (e continua
// mandando depois que o dedo sai), então cada gesto troca uma arma só; o próximo começa após uma pausa ou ao inverter o sentido.
const WHEEL = { gap: 150, min: 40 }, roll = { t: -1e9, sum: 0, dir: 0 };
function onWheel(e) {
  if (!input.locked || e.ctrlKey || !inPlay()) return;
  const d = (e.deltaY || (e.shiftKey ? e.deltaX : 0)) * (e.deltaMode ? 33 : 1); if (!d) return; // com Shift (correr) a roda vira horizontal
  if (e.timeStamp - roll.t > WHEEL.gap) roll.sum = roll.dir = 0;
  roll.t = e.timeStamp; if (d * roll.sum < 0) roll.sum = 0; roll.sum += d;
  const dir = Math.sign(roll.sum); if (Math.abs(roll.sum) < WHEEL.min || dir === roll.dir) return;
  roll.dir = dir; ctx.setWp(WKEYS[(WKEYS.indexOf(ctx.wp()) + dir + WKEYS.length) % WKEYS.length]);
}
// Botões: PULAR e postura (abaixar -> deitar -> levantar)
const STANCE_LABEL = ['ABAIXAR', 'DEITAR', 'LEVANTAR'];
function stanceUI() { const b = document.getElementById('bStance'), go = me.st === 3 || canSlide(); me.goUI = go; if (b) { const w = go ? 'DESLIZAR' : STANCE_LABEL[me.st], t = window.NHI18N ? NHI18N.tr(w) : w; b.querySelector('.cx').textContent = t; b.setAttribute('aria-label', t); b.dataset.st = go ? 3 : me.st; b.classList.toggle('on', me.st > 0); } }
function canStand(h) { // há espaço acima da cabeça para mudar de postura?
  if (WORLD) return WORLD.headroom(me, h);
  for (const b of RAYBOXES) if (b.min[1] > me.y + .1 && b.min[1] < me.y + h && me.x > b.min[0] - .2 && me.x < b.max[0] + .2 && me.z > b.min[2] - .2 && me.z < b.max[2] + .2) return false;
  return true;
}
// Deslize: ABAIXAR durante a corrida. Só com servidor que conhece o movimento; fora dele o botão continua abaixando.
const slideOk = () => !ctx?.link || !!ctx.link.canSlide;
function canSlide() { return me.st === 0 && me.run && !me.air && slideOk(); }
function slide() {
  const v = Math.hypot(me.vx, me.vz); if (!canSlide() || me.slideWait > 0 || v < SLIDE.min) return false;
  Object.assign(me, { st: 3, slide: SLIDE.t, slideWait: SLIDE.t + SLIDE.wait, slideX: me.vx / v, slideZ: me.vz / v }); ctx.sound('slide', .5); stanceUI(); return true;
}
function setStance(st) { if (st === me.st) return; if (st < me.st && me.st !== 3 && !canStand(STANCE[st].h)) return; me.st = st; me.slide = 0; stanceUI(); }
function stance() { if (!on || !ctx.isAlive(myId())) return; if (slide()) return; if (me.st === 0 && me.run && slideOk() && me.slideWait > 0) return; setStance(me.st === 3 ? 1 : (me.st + 1) % 3); }
function jump() {
  if (!on || !ctx.isAlive(myId())) return;
  ctx.link?.jump();
  if (me.st) { setStance(0); return; } // agachado/deitado: o pulo primeiro levanta
  if (me.air) return; me.vy = JUMP_V; me.air = true; ctx.sound('pulo', .32);
  if (Math.hypot(me.vx, me.vz) > 2.5) { const o = obstacle(me.x, me.y, me.z, me.vx, me.vz); V.look(o ? 5 : 0, o ? -9 : -5); me.vault = o ? .7 : 0; if (o) ctx.sound('step', .3); } // a arma acompanha o salto
}
// Há algo baixo, que dá para saltar, no caminho? (x, y, z: pés; dx, dz: direção)
function obstacle(x, y, z, dx, dz) {
  const L = Math.hypot(dx, dz); if (L < .1) return false; const h = rayMap([x, y + .5, z], [dx / L, 0, dz / L], 4.2), b = h.box; if (!b || h.t >= 4.2) return false;
  const top = (b.max ? b.max[1] : b.y1) - y; return top > .4 && top < 1.5;
}
function bindInput() {
  pad = document.getElementById('arenaPad'); const fire = document.getElementById('bFire');
  pad.addEventListener('pointerdown', onPadDown); addEventListener('pointermove', onPadMove); addEventListener('pointerup', onPadUp); addEventListener('pointercancel', onPadUp);
  fire.addEventListener('pointerdown', onFireDown); fire.addEventListener('pointermove', onFireMove); fire.addEventListener('pointerup', onFireUp); fire.addEventListener('pointercancel', onFireUp);
  addEventListener('mousemove', onMouseMove); addEventListener('mousedown', onMouseDown); addEventListener('mouseup', onMouseUp); addEventListener('wheel', onWheel, { passive: true });
  addEventListener('blur', release); addEventListener('orientationchange', release); document.addEventListener('visibilitychange', () => document.hidden && release());
  document.addEventListener('pointerlockchange', onLock); addEventListener('keydown', onKey); addEventListener('keyup', onKey);
  const tap = (id, f) => { const b = document.getElementById(id); if (b) b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); f(); }); };
  tap('bJump', jump); tap('bStance', stance);
}
let bound = false;

// ================= Efeitos no mundo =================
const worldMotionQuery=window.matchMedia('(prefers-reduced-motion: reduce)');
const reducedWorldFX=()=>worldMotionQuery.matches;
function sprite(kind, pos, vel, life, s0, s1, color, op = 1) {
  const cap=reducedWorldFX()?55:150;if(parts.length>=cap){const old=parts.shift();old.s.parent?.remove(old.s);old.s.material.dispose()}
  const TX = V.fxTex(); if (!TX) return;
  const m = new THREE.SpriteMaterial({ map: kind === 'smoke' ? TX.smoke : TX.spark, color, transparent: true, opacity: op, depthWrite: false, blending: kind === 'smoke' ? THREE.NormalBlending : THREE.AdditiveBlending });
  const s = new THREE.Sprite(m); s.position.copy(pos); s.scale.setScalar(s0); m.rotation = Math.random() * 6.28; fxRoot.add(s);
  parts.push({ s, vel, life, max: life, s0, s1, kind, op, spin: (Math.random() - .5) * 2 });
}
function stepParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) { const P = parts[i]; P.life -= dt; if (P.life <= 0) { fxRoot.remove(P.s); P.s.material.dispose(); parts.splice(i, 1); continue; }
    const k = 1 - P.life / P.max; P.s.position.addScaledVector(P.vel, dt);
    if (P.kind === 'spark' || P.kind === 'blood') P.vel.y -= 6 * dt; else P.vel.multiplyScalar(1 - dt * (P.kind === 'smoke' ? .5 : 2));
    P.s.scale.setScalar(P.s0 + (P.s1 - P.s0) * (P.kind === 'smoke' ? 1 - Math.pow(1 - k, 2) : k)); P.s.material.rotation += P.spin * dt;
    P.s.material.opacity = P.op * (P.kind === 'smoke' ? Math.min(1, k * 6) * Math.pow(1 - k, 2) : 1 - k * k); }
  for (let i = tracers.length - 1; i >= 0; i--) { const T = tracers[i]; T.t += dt; const k = T.t / T.life; if (k >= 1) { T.m.parent?.remove(T.m); T.m.geometry.dispose(); T.m.material.dispose(); tracers.splice(i, 1); continue; } T.m.material.opacity = .9 * (1 - k); }
}
const tracerMat = () => new THREE.MeshBasicMaterial({ color: 0xffe3a0, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false });
function tracer(a, b, gap = 1.2) { // gap: distância do cano onde o risco começa
  if(reducedWorldFX())return;
  if(tracers.length>=20){const old=tracers.shift();old.m.parent?.remove(old.m);old.m.geometry.dispose();old.m.material.dispose()}
  const d = new THREE.Vector3().subVectors(b, a), L = d.length(); if (L < .5) return;
  const offset=Math.min(.35,gap/L),start=a.clone().addScaledVector(d,offset),len=Math.min(L*(1-offset),Math.max(.4,Math.min(5,L*.42)));
  const m = new THREE.Mesh(new THREE.CylinderGeometry(.006, .012, len, 5, 1, true), tracerMat());
  m.position.copy(start).addScaledVector(d.normalize(), len / 2); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); fxRoot.add(m);
  tracers.push({ m, t: 0, life: .095 });
}
let pingT = 0;
function wallSound(p) { // bala na parede: só perto, e uma de cada vez
  const d = Math.hypot(p[0] - me.x, p[1] - me.eye, p[2] - me.z), now = performance.now(); if (d > 28 || now - pingT < 70) return; pingT = now;
  ctx.sound('parede', Math.min(.45, 2.6 / Math.max(1, d)), [p[0], p[1], p[2]]);
}
function whiz(a, b) { // bala que passou raspando a cabeça
  const d = [b.x - a.x, b.y - a.y, b.z - a.z], L2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; if (L2 < 16) return;
  const k = ((me.x - a.x) * d[0] + (me.eye - a.y) * d[1] + (me.z - a.z) * d[2]) / L2; if (k < .1 || k > .98) return;
  const p = [a.x + d[0] * k, a.y + d[1] * k, a.z + d[2] * k], r = Math.hypot(p[0] - me.x, p[1] - me.eye, p[2] - me.z); if (r < 2.2) ctx.sound('zunido', .55 * (1 - r / 2.6), p);
}
function impact(p, n, onPlayer) {
  if (!onPlayer) wallSound(p);
  const P = new THREE.Vector3(...p), N = new THREE.Vector3(...n);
  const done = FX.play(onPlayer ? 'hit' : 'impact', onPlayer ? P : P.clone().addScaledVector(N, .02), onPlayer ? null : N, onPlayer ? 1.2 : 1.3);
  if(done){if(onPlayer)return;}
  else if(onPlayer){for(let i=0;i<(reducedWorldFX()?3:8);i++)sprite('spark',P,new THREE.Vector3((Math.random()-.5)*1.6,Math.random()*.9,(Math.random()-.5)*1.6),.14+Math.random()*.18,.05,.009,0xffd17c,.8);return;}
  if (!done) for (let i = 0; i < (reducedWorldFX()?3:9); i++) sprite('spark', P, N.clone().multiplyScalar(1 + Math.random() * 2).add(new THREE.Vector3((Math.random() - .5) * 2, Math.random() * 1.5, (Math.random() - .5) * 2)), .12 + Math.random() * .15, .03, .005, 0xffd27a);
  if(!done&&!reducedWorldFX())sprite('smoke', P.clone().addScaledVector(N, .05), N.clone().multiplyScalar(.4).add(new THREE.Vector3(0, .2, 0)), .65, .07, .42, 0xbab3a6, .45);
  const dm = new THREE.Mesh(new THREE.PlaneGeometry(.09, .09), new THREE.MeshBasicMaterial({ map: TEX.hole, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
  dm.position.copy(P).addScaledVector(N, .005); dm.lookAt(P.clone().add(N)); dm.rotation.z = Math.random() * 6.28; fxRoot.add(dm); decals.push(dm);
  if (decals.length > 80) { const o = decals.shift(); fxRoot.remove(o); o.geometry.dispose(); o.material.dispose(); }
}
// Reserva, para quando o Effekseer não está disponível.
function oldExplosion(P) {
  sprite('fire', P, new THREE.Vector3(0, .6, 0), .45, 1, 5, 0xffb24a); sprite('fire', P, new THREE.Vector3(0, 1, 0), .6, .6, 3.5, 0xff6a1a);
  for (let i = 0; i < 40; i++) sprite('spark', P, new THREE.Vector3(Math.random() - .5, Math.random() * .9 + .1, Math.random() - .5).normalize().multiplyScalar(5 + Math.random() * 9), .25 + Math.random() * .35, .08, .01, 0xffc46a);
  for (let i = 0; i < 18; i++) sprite('smoke', P.clone().add(new THREE.Vector3((Math.random() - .5) * 1.2, Math.random() * .6, (Math.random() - .5) * 1.2)), new THREE.Vector3((Math.random() - .5) * 2, .6 + Math.random(), (Math.random() - .5) * 2), 3 + Math.random() * 2, 1, 4.5, 0x5a5a5a, .8);
  if (window.NH_LITE | 0) return; // luz nova faz o celular refazer todos os materiais
  const L = new THREE.PointLight(0xff9a40, 80, 18, 1.6); L.position.copy(P).add(new THREE.Vector3(0, 1, 0)); scene.add(L); let t = .5; const f = () => { t -= .016; L.intensity = Math.max(0, t / .5) * 80; if (t > 0) requestAnimationFrame(f); else scene.remove(L); }; requestAnimationFrame(f);
}
function explosion(p) {
  const P = new THREE.Vector3(p[0], Math.max(.1, p[1]), p[2]);
  const floor = P.y + .3 - rayMap([P.x, P.y + .3, P.z], [0, -1, 0]).t, low = P.y - floor < 1.2; // altura do chão (ou do objeto) embaixo da explosão
  if (low) FX.play('ground', new THREE.Vector3(P.x, floor + .02, P.z));
  if (!FX.play('explosion', P)) oldExplosion(P);
  if (low) { const s = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ map: TEX.scorch, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); s.rotation.x = -Math.PI / 2; s.position.set(P.x, floor + .012, P.z); fxRoot.add(s); decals.push(s); }
  const d = Math.hypot(P.x - me.x, P.z - me.z); me.shake = Math.max(me.shake, Math.max(0, 1 - d / 14));
  ctx.sound('boom', Math.max(.06, Math.min(1, 6 / Math.max(1, d))), [P.x, P.y + .5, P.z], null, d);
}

// ================= Granadas =================
function stepNade(N, dt) {
  if (WORLD) return WORLD.nade(N.p, N.v, dt);
  const r = .07, p = N.p, v = N.v;
  v[1] -= G * dt; p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
  if (p[1] < r) { p[1] = r; if (v[1] < 0) v[1] = -v[1] * .35; v[0] *= .72; v[2] *= .72; }
  for (const b of BOXES) {
    if (p[0] < b.min[0] - r || p[0] > b.max[0] + r || p[1] < b.min[1] - r || p[1] > b.max[1] + r || p[2] < b.min[2] - r || p[2] > b.max[2] + r) continue;
    const o = [p[0] - (b.min[0] - r), (b.max[0] + r) - p[0], p[1] - (b.min[1] - r), (b.max[1] + r) - p[1], p[2] - (b.min[2] - r), (b.max[2] + r) - p[2]];
    const m = Math.min(...o), i = o.indexOf(m), ax = i >> 1, sg = i % 2 ? 1 : -1;
    p[ax] += sg * m; if (v[ax] * sg < 0) v[ax] = -v[ax] * .35; for (let a = 0; a < 3; a++) if (a !== ax) v[a] *= .75;
  }
}
function addNade(o, v, fuse, mine, n) {
  const m = V.nadeClone(); if (m) { m.scale.multiplyScalar(1.4); fxRoot.add(m); }
  nadesLive.push({ p: o.slice(), v: v.slice(), t: 0, fuse: fuse / 1000, m, mine, n, acc: 0 });
}
function nadeDamage(p) { // quem está perto da explosão e sem parede no meio
  const out = [], P = [p[0], Math.max(.3, p[1] + .25), p[2]];
  const test = (id, x, z, dummy) => { const c = [x, 1.1, z], d = [c[0] - P[0], c[1] - P[1], c[2] - P[2]], L = Math.hypot(...d); if (L > NADE_R) return;
    const u = d.map(q => q / (L || 1)); if (rayMap(P, u, L).t < L - .25) return; out.push({ id, k: Math.max(.25, 1 - L / NADE_R), dummy, x, z }); };
  for (const [id, Pp] of peers) { if (!ctx.isFoe(id) || !ctx.isAlive(id) || !Pp.cur || !Pp.live) continue; test(id, Pp.cur.x, Pp.cur.z, false); }
  for (const D of dummies) if (D.alive) test(D.id, D.x, D.z, true);
  return out;
}
function stepNades(dt) {
  for (let i = nadesLive.length - 1; i >= 0; i--) { const N = nadesLive[i]; N.t += dt; N.acc += dt;
    let hit = 0; const was = N.v.slice(); while (N.acc >= 1 / 120) { stepNade(N, 1 / 120); N.acc -= 1 / 120; hit = Math.max(hit, Math.hypot(N.v[0] - was[0], N.v[1] - was[1] + G / 120, N.v[2] - was[2])); for (let k = 0; k < 3; k++) was[k] = N.v[k]; }
    if (hit > 1.8 && N.t - (N.ping || 0) > .13) { N.ping = N.t; const q = Math.hypot(N.p[0] - me.x, N.p[2] - me.z); if (q < 30) ctx.sound('quique', Math.min(1, hit / 9) * Math.min(.6, 4 / Math.max(1, q)), [N.p[0], N.p[1] + .2, N.p[2]]); }
    if (N.m) { N.m.position.set(N.p[0], N.p[1], N.p[2]); N.m.rotation.x += dt * 8; N.m.rotation.z += dt * 3; }
    if (N.t >= N.fuse) { if (N.m) fxRoot.remove(N.m); nadesLive.splice(i, 1); explosion(N.p); if (N.mine) N.mine(nadeDamage(N.p), N.p.map(v => +v.toFixed(2))); } }
}

// ================= Bonecos de treino (modo solo) =================
let dummySeed = 0;
function makeDummies() {
  clearDummies(); dummySeed = Math.floor(Math.random() * 4);
  for (let i = 0; i < 3; i++) { const ks = Object.keys(CHAR_MODELS).filter(k => !CHAR_MODELS[k].look), A = makeAvatar({ name: 'Alvo ' + (i + 1), color: ['#ff7a00', '#e53935', '#8e3bd1'][i], skin: i, char: ks.length ? ks[(i + dummySeed) % ks.length] : null }, false); setAvatarGun(A, WKEYS[i]); scene.add(A.root);
    const path = PATROL[i]; dummies.push({ id: 'dummy' + i, name: 'Alvo ' + (i + 1), A, path, k: Math.random(), dir: 1, x: path[0][0], z: path[0][1], hp: 100, alive: true, fall: 0, back: 0, yaw: 0, wp: WKEYS[i], st: 0, see: 0, lost: 9, cd: 1, shots: 0, alert: 0, react: .7 + Math.random() * .5 }); }
  graceT = 3;
}
function clearDummies() { for (const D of dummies) scene && scene.remove(D.A.root); dummies.length = 0; }
// Os bonecos também atiram: quando veem você, param, viram, esperam um tempo de reação e disparam.
// A mira deles é imperfeita e piora com a distância, se você se mexe, agacha ou deita. Atrás de cobertura eles não acertam.
const BOT = { pistol: { cd: .65, dmg: 6, burst: 1, rest: .65, range: 24, acc: .6 }, rifle: { cd: .13, dmg: 4, burst: 4, rest: 1.2, range: 28, acc: .45 }, sniper: { cd: 2.4, dmg: 20, burst: 1, rest: 2.4, range: 45, acc: .7 } };
let graceT = 0, botsOff = false;
function botSees(D) { // devolve o ponto de você que o boneco enxerga (cabeça ou peito) ou null
  const S = STANCE[me.st], o = [D.x, (D.st ? 1.05 : 1.5), D.z];
  for (const y of [me.y + S.head - .08, me.y + S.h * .6]) { const v = [me.x - o[0], y - o[1], me.z - o[2]], L = Math.hypot(...v); if (L < .3) continue;
    const d = v.map(q => q / L); if (rayMap(o, d, L).t >= L - .2) return { p: [me.x, y, me.z], o, d, L }; }
  return null;
}
function botFire(D, seen) {
  const B = BOT[D.wp] || BOT.pistol, dist = seen.L, moving = Math.min(1, Math.hypot(me.vx, me.vz) / SPEED);
  const warm = Math.min(1, .35 + (D.see - D.react) / 2); // os primeiros tiros erram mais
  const pHit = B.acc * (ctx.botAcc || 1) * warm * Math.max(.15, 1 - dist / B.range) * [1, .7, .45, .5][me.st] * (1 - moving * .45) * (me.air ? .6 : 1);
  const hit = Math.random() < pHit && graceT <= 0;
  // ponto final: em você se acertou; perto de você se errou (o tiro continua até bater em algo)
  const o = seen.o, sp = hit ? 0 : .6 + Math.random() * .8, aim = [seen.p[0] + (Math.random() - .5) * sp, seen.p[1] + (Math.random() - .5) * sp * .7, seen.p[2] + (Math.random() - .5) * sp];
  let d = [aim[0] - o[0], aim[1] - o[1], aim[2] - o[2]]; const L = Math.hypot(...d); d = d.map(q => q / L);
  let e; if (hit) e = aim; else { const w = rayMap(o, d, 80); e = o.map((v, i) => v + d[i] * Math.min(w.t, 80)); if (w.box) impact(e, boxNormal(w.box, e), false); else if (w.t < 80) impact(e, [0, 1, 0], false); }
  // risco da bala saindo da arma do boneco
  const mz = muzzleOf(D.A) || new THREE.Vector3(o[0] + d[0] * .5, o[1] - .25, o[2] + d[2] * .5);
  tracer(mz, new THREE.Vector3(...e), .1); if (!FX.play('muzzle', mz, new THREE.Vector3(...d))) sprite('spark', mz, new THREE.Vector3(0, .3, 0), .06, .3, .08, 0xffd27a);
  ctx.sound(D.wp, Math.max(.05, Math.min(.7, 5 / Math.max(1, dist))), [mz.x, mz.y, mz.z], 'arma' + D.id); if (!hit) whiz(mz, new THREE.Vector3(...e));
  if (!hit) return;
  hurtArc.push({ x: D.x, z: D.z, t: performance.now() });
  ctx.botHit && ctx.botHit(B.dmg + (Math.random() < .12 ? Math.round(B.dmg * .8) : 0), D.name);
}
function stepDummies(dt) {
  graceT = Math.max(0, graceT - dt);
  const meAlive = ctx.isAlive(myId());
  for (const D of dummies) {
    if (!D.alive) { if (!charDie(D.A, dt)) { D.fall = Math.min(1, D.fall + dt * 2.5); D.A.root.rotation.x = -D.fall * Math.PI / 2; } D.back -= dt;
      if (D.back <= 0) { D.alive = true; D.hp = 100; D.fall = 0; D.A.root.rotation.x = 0; charRevive(D.A); D.A.tag.visible = true; D.path = PATROL[Math.floor(Math.random() * PATROL.length)]; D.k = 0; D.see = 0; D.lost = 9; D.st = 0; poseAvatar(D.A, 0); } continue; }
    setAvatarGun(D.A, D.wp); if (D.A.gun) D.A.gun.visible = true; // garante a arma na mão do robô
    // enxerga você? (dentro do alcance, na frente dele ou se ouviu tiro, e sem parede no meio)
    const B = BOT[D.wp] || BOT.pistol, dx = me.x - D.x, dz = me.z - D.z, dist = Math.hypot(dx, dz), toMe = Math.atan2(-dx, -dz);
    D.alert = Math.max(0, D.alert - dt);
    const facing = Math.abs(angDiff(toMe, D.yaw)) < 1.1 || D.alert > 0 || dist < 7 || D.see > 0;
    const seen = meAlive && !botsOff && dist < B.range + 6 && facing ? botSees(D) : null;
    if (seen) { D.see += dt; D.lost = 0; } else { D.see = Math.max(0, D.see - dt * 1.5); D.lost += dt; }
    const engaged = D.lost < 1.6 && meAlive;
    if (engaged) { // para, vira para você e atira
      D.yaw += angDiff(toMe, D.yaw) * Math.min(1, dt * 7);
      const want = D.wp === 'rifle' ? 1 : 0; if (D.st !== want) { D.st = want; poseAvatar(D.A, want); }
      D.A.aimQ = seen ? Math.atan2(seen.p[1] - seen.o[1], dist) : 0;
      D.cd -= dt;
      if (seen && D.see > D.react && Math.abs(angDiff(toMe, D.yaw)) < .2 && D.cd <= 0) {
        botFire(D, seen); D.shots++;
        if (D.shots >= B.burst) { D.shots = 0; D.cd = B.rest * (.8 + Math.random() * .5); } else D.cd = B.cd;
      }
      D.A.root.position.set(D.x, 0, D.z); D.A.root.rotation.y = D.yaw; walkAnim(D.A, 0, dt); continue;
    }
    if (D.st) { D.st = 0; poseAvatar(D.A, 0); } D.A.aimQ = 0; D.cd = Math.max(D.cd, .3);
    const [a, b] = D.path, L = Math.hypot(b[0] - a[0], b[1] - a[1]); D.k += D.dir * dt * 1.8 / L; if (D.k > 1 || D.k < 0) { D.dir *= -1; D.k = Math.max(0, Math.min(1, D.k)); }
    D.x = a[0] + (b[0] - a[0]) * D.k; D.z = a[1] + (b[1] - a[1]) * D.k;
    const tx = (b[0] - a[0]) * D.dir, tz = (b[1] - a[1]) * D.dir, wantYaw = Math.atan2(-tx, -tz); D.yaw += angDiff(wantYaw, D.yaw) * Math.min(1, dt * 6);
    D.A.root.position.set(D.x, 0, D.z); D.A.root.rotation.y = D.yaw; walkAnim(D.A, .4, dt);
  }
}
function alertDummies(r) { for (const D of dummies) if (D.alive && Math.hypot(D.x - me.x, D.z - me.z) < r) D.alert = 2.5; }
function respawn() { // treino: volta para um ponto de início depois de cair
  const s = SPAWN_A[Math.floor(Math.random() * SPAWN_A.length)];
  Object.assign(me, { x: s[0], z: s[1], y: 0, vy: 0, st: 0, slide: 0, slideWait: 0, air: false, yaw: yawTo(s[0], s[1]), pitch: 0, vx: 0, vz: 0, kick: 0, kickYaw: 0, deadT: 0 }); stanceUI();
  for (const D of dummies) { D.see = 0; D.lost = 9; } graceT = 3;
}
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
function walkAnim(A, k, dt) { if (!A.legs) return charAnim(A, k, dt); A.phase += dt * 9 * k; const s = Math.sin(A.phase) * .55 * Math.min(1, k); A.legs[0].rotation.x = s; A.legs[1].rotation.x = -s; }

// ================= Outros jogadores (rede) =================
function peer(id) {
  let P = peers.get(id); if (P) return P;
  const p = roomPlayers().find(q => q.id === id); if (!p) return null;
  const ally = ctx.room().mode === 'team' && !ctx.isFoe(id);
  const look = !p.npc && !ctx.solo && lookOf(p), A = makeAvatar(look ? { ...p, char: look } : p, ally); setAvatarGun(A, 'pistol'); scene.add(A.root); if (ctx.link || ctx.field) A.root.traverse(o => { if (o.isMesh) o.castShadow = false; });
  const sp = spawnFor(p, roomPlayers());
  P = { A, s: [{ t: performance.now() - 200, x: sp.x, z: sp.z, y: sp.yaw, q: 0, w: 0, h: 0, st: 0 }], cur: { x: sp.x, z: sp.z, y: WORLD ? groundAt(sp.x, sp.z, 20) : 0 }, fall: 0, speed: 0 };
  P.key = id; P.name = !p.npc && !ctx.solo ? p.name : ''; if (P.name) { PEERPAINT.ask(P.name); LOOK.ask(P.name); } peers.set(id, P); return P;
}
// Quando alguém volta para o treino, os NPCs que tinham caído voltam juntos: até 11 bonecos novos na mesma mensagem.
// No meio da partida nasce um por quadro; os outros esperam a próxima mensagem do servidor (0,05 s), e a imagem não para.
let joinedAt = -1e9; // última vez que apareceu alguém novo; as medidas de ritmo contam as travadas logo depois
let fresh = false; // já nasceu um boneco neste quadro
function dropAvatar(A) { A.root.parent?.remove(A.root); A.tag.material.map?.dispose(); A.tag.material.dispose(); A.model?.traverse(o => { if (o.isSkinnedMesh) o.skeleton.dispose(); }); }
function dropPeer(id, P) { dropAvatar(P.A); peers.delete(id); }
function onState(d) {
  if (d.gone) { const P = peers.get(String(d.i)); if (P && P.live && ctx.isAlive(String(d.i))) { P.live = false; P.s.length = 0; P.A.root.visible = false; P.A.tag.visible = false; } return; } // fora de vista: o servidor parou de mandar a posição
  const id = String(d.i || ''); if (!id || id === myId()) return;
  if (!roomPlayers().some(p => p.id === id)) return;
  if (on && !peers.has(id)) { if (fresh) return; fresh = true; joinedAt = performance.now(); }
  const P = peer(id); if (!P) return;
  const x = +d.p[0], z = +d.p[1]; if (!isFinite(x) || !isFinite(z)) return;
  const h = Math.max(WORLD ? -5 : 0, Math.min(WORLD ? 24 : 8, +d.v || 0)), st = Math.max(0, Math.min(3, d.s | 0)), yaw = +d.y || 0;
  const t = d.at || performance.now(), last = P.s[P.s.length - 1]; // d.at: hora do servidor já convertida para o relógio daqui (arena pública)
  if (!P.live || (last && Math.hypot(last.x - x, last.z - z) > 8)) { P.s.length = 0; P.live = true; P.cur = { x, z, y: h, st, yaw }; } // primeiro estado ou renasceu longe: não desliza pelo mapa
  P.s.push({ t, x, z, y: yaw, q: +d.q || 0, w: d.w | 0, h, st }); while (P.s.length > 30) P.s.shift();
  pushHist(id, x, z, h, st, yaw);
}
function samplePeer(P, t) {
  const s = P.s; if (!s.length) return null; if (t <= s[0].t) return s[0];
  for (let i = s.length - 1; i >= 0; i--) if (s[i].t <= t) { const a = s[i], b = s[i + 1]; if (!b) return a; const k = (t - a.t) / Math.max(1, b.t - a.t);
    return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, y: a.y + angDiff(b.y, a.y) * k, q: a.q + (b.q - a.q) * k, w: b.w, h: (a.h || 0) + ((b.h || 0) - (a.h || 0)) * k, st: b.st | 0 }; }
  return s[s.length - 1];
}
// Quem está inteiro atrás de pedra, parede ou tronco não precisa ser desenhado: confere umas 7 vezes por segundo, com folga nos lados.
// Em terceira pessoa a câmera fica atrás e acima do jogador e veria por cima do muro: adversário que os olhos do personagem
// não alcançam não aparece, para ninguém levar vantagem escolhendo essa visão.
const ASIDE = [[0, 1.6], [0, .5], [1.1, 1.1], [-1.1, 1.1], [0, 2.1]], BEHIND = [[0, 1.6], [0, .9], [0, .25], [.6, 1.1], [-.6, 1.1], [0, 1.95]];
function covered(P, id, S, dist) {
  const near = view.now; if (dist < (near ? 2 : 10) || !ctx.isAlive(id)) return P.cov = false; const now = performance.now(); if (now < (P.covT || 0)) return P.cov; P.covT = now + (near ? 60 : 120 + Math.random() * 60);
  const o = [me.x, me.eye, me.z], sx = (S.z - me.z) / dist, sz = -(S.x - me.x) / dist, h = S.h || 0;
  return P.cov = !(near ? BEHIND : ASIDE).some(([k, y]) => { const d = [S.x + sx * k - o[0], h + y - o[1], S.z + sz * k - o[2]], L = Math.hypot(...d); return rayMap(o, d.map(v => v / L), L).t >= L - .6; });
}
// No relevo, a sombra e o anel acompanham a ladeira; quem está deitado também.
const _up = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3(), _q1 = new THREE.Quaternion();
function tilt(A, S) { const n = WORLD.slope(S.x, S.z), c = Math.cos(S.y), s = Math.sin(S.y); _n.set(n[0] * c - n[2] * s, n[1], n[0] * s + n[2] * c); _q1.setFromUnitVectors(_up, _n); if (A.flat) A.flat.quaternion.copy(_q1); if (A.body && A.mixer) { if ((S.st | 0) > 1) A.body.rotation.x = Math.atan2(_n.z, _n.y); else if (A.leant) A.body.rotation.x = 0; A.leant = (S.st | 0) > 1; } }
let viewT = 0; // instante em que os outros jogadores estão sendo mostrados
const _view = new THREE.Frustum(), _ball = new THREE.Sphere(new THREE.Vector3(), 2.3), _m4 = new THREE.Matrix4();
function show(A, v) { A.root.visible = v; if (v !== !!A.root.parent) v ? scene.add(A.root) : scene.remove(A.root); } // fora da cena não custa nada
function stepPeers(dt) {
  fresh = false;
  if (ctx.link) { cam.updateMatrixWorld(); _view.setFromProjectionMatrix(_m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); }
  const t = viewT = performance.now() - (ctx.link ? ctx.link.delay : 130);
  for (const [id, P] of peers) {
    if (!roomPlayers().some(p => p.id === id)) { dropPeer(id, P); continue; }
    const S = samplePeer(P, t); if (!S) continue; wearLook(id, P);
    const px = P.cur.x, pz = P.cur.z, ph = P.cur.y; P.cur = { x: S.x, z: S.z, y: S.h || 0, st: S.st | 0, yaw: S.y };
    const sp = Math.hypot(S.x - px, S.z - pz) / Math.max(dt, 1e-3); P.speed += (sp - P.speed) * Math.min(1, dt * 8);
    const A = P.A, dist = Math.hypot(S.x - me.x, S.z - me.z); if (A.mixer) peerMove(P, A, S, px, pz, ph, dist, dt, ctx.isAlive(id)); stepSound(P, id, dist, Math.hypot(S.x - px, S.z - pz), S);
    A.root.position.set(S.x, S.h || 0, S.z); A.root.rotation.y = S.y; if (WORLD && dist < 60) tilt(A, S);
    if (ctx.link) { // arena com muita gente: só entra na cena quem cabe na tela, e quem está longe usa o modelo leve
      _ball.center.set(S.x, (S.h || 0) + 1, S.z); show(A, (dist < 4 || _view.intersectsSphere(_ball)) && !covered(P, id, S, dist));
      const zoom = ctx.zoom() || 1, far = dist / zoom, n = P.det === 0 ? (far > 9 ? 1 : 0) : far < 7 ? 0 : P.det === 2 ? (far < 30 ? 1 : 2) : far > 34 ? 2 : 1;
      if (n !== P.det || A.gun !== P.detGun) { P.det = n; P.detGun = A.gun; detail(A.model, n); detail(A.gun, Math.max(1, n)); }
      P.lag = (P.lag || 0) + dt; if (ctx.isAlive(id) && (!A.root.visible || P.lag < (far > 45 ? .1 : far > 20 ? .045 : 0))) continue; }
    else if (!(ctx.solo)) show(A, !(view.now && covered(P, id, S, dist)));
    const step = ctx.link ? Math.min(.2, P.lag) : dt; P.lag = 0; poseAvatar(A, ctx.isAlive(id) ? S.st | 0 : 0); A.up.rotation.x = S.q * .7; A.aimQ = S.q; if (!A.legs && !A.bones) A.gunAt.rotation.x = S.q; A.paint = PEERPAINT.of(P.name); setAvatarGun(A, WKEYS[S.w] || 'pistol');
    const alive = ctx.isAlive(id);
    if (!alive) { if (!charDie(A, step)) { P.fall = Math.min(1, P.fall + dt * 2.5); A.root.rotation.x = -P.fall * Math.PI / 2; } A.tag.visible = false; }
    else { P.fall = 0; A.root.rotation.x = 0; A.tag.visible = ctx.link ? ctx.link.tag(A.tag, id) : true; charRevive(A); walkAnim(A, P.speed / (SPEED * STANCE[S.st | 0].sp), step); }
  }
}
// Salto correndo, salto de obstáculo e deslize: saem da altura, da postura e do caminho que já chegam pela rede.
function peerMove(P, A, S, px, pz, ph, dist, dt, alive) {
  const say = P.self ? () => {} : ctx.sound; // os sons do próprio jogador já tocam no movimento dele
  const h = S.h || 0, vy = P.vy = (h - ph) / Math.max(dt, 1e-3), M = A.move; if (!alive) { A.move = null; P.air = 0; P.st3 = false; return; }
  if ((S.st | 0) === 3) { if (!P.st3) { P.st3 = true; P.air = 0; startMove(A, 'slide', 1.18); if (dist < 16) say('slide', .4 * (1 - dist / 16), [S.x, h + .3, S.z], 'pe' + P.key); } return; }
  if (P.st3) { P.st3 = false; if (M?.clip === 'slide') A.move = null; }
  if (P.air) {
    P.air += dt; const gap = h - groundAt(S.x, S.z, h); P.low = gap < .05 && Math.abs(vy) < 1.5 ? (P.low || 0) + dt : 0;
    if (P.low > (Math.abs(h - P.g0) < .4 ? .05 : .28) || P.air > 2) { P.air = 0; A.move = null; if (dist < 14) say('queda', .5 * (1 - dist / 14), [S.x, h + .3, S.z], 'pe' + P.key); } return;
  }
  if (vy < 1.5 || dist > 70 || (S.st | 0) !== 0 || h - groundAt(S.x, S.z, h) < .12) return;
  P.air = dt; P.low = 0; P.g0 = groundAt(S.x, S.z, h); if (dist < 14) say('pulo', .5 * (1 - dist / 14), [S.x, h + .3, S.z], 'pe' + P.key); const dx = S.x - px, dz = S.z - pz; if (Math.hypot(dx, dz) / Math.max(dt, 1e-3) < 2.5) return; // salto parado: só a pose de sempre
  obstacle(S.x, h - .15, S.z, dx, dz) ? startMove(A, 'vault_obstacle', .85, .72) : startMove(A, 'run_jump', .72, .6);
}
// passos dos outros jogadores: mais baixos agachado e deitado, somem com a distância
function stepSound(P, id, dist, moved, S) {
  const R = 14; if (dist >= R || moved <= 0 || moved > 1.5 || (S.h || 0) - (WORLD ? groundAt(S.x, S.z, S.h || 0) : 0) > .15 || !ctx.isAlive(id)) { if (dist >= R) P.foot = 0; return; }
  const st = S.st | 0; if (st === 3) return; const stride = [1.55, 1.2, 1.3][st]; P.foot = (P.foot || 0) + moved; if (P.foot < stride) return;
  P.foot %= stride; ctx.sound('step', [.34, .23, .14][st] * (1 - dist / R) ** 2, [S.x, (S.h || 0) + .3, S.z], 'pe' + id);
}
function onRemoteFire(d) {
  const id = String(d.i || ''); if (id === myId()) return; const P = peers.get(id); if (!P) return;
  const o = d.o, e = d.e; if (!Array.isArray(o) || !Array.isArray(e)) return;
  const a = (P.A.root.visible && muzzleOf(P.A)) || new THREE.Vector3(+o[0], +o[1] - .2, +o[2]), b = new THREE.Vector3(+e[0], +e[1], +e[2]);
  tracer(a, b, .1); if (d.n) impact(e, d.n, false);
  if (!FX.play('muzzle', a, b.clone().sub(a))) sprite('spark', a, new THREE.Vector3(0, .3, 0), .06, .35, .1, 0xffd27a);
  const dist = Math.hypot(a.x - me.x, a.z - me.z); whiz(a, b); if (ctx.link && dist > 80) return; ctx.sound(WKEYS.includes(d.w) ? d.w : 'pistol', Math.max(.05, Math.min(.8, 5 / Math.max(1, dist))), [a.x, a.y, a.z], 'arma' + id);
}
// Recarga de vida: a magia segue quem está se curando e some junto com ele
function healAt(id) {
  if (id === myId()) return ctx.isAlive(id) ? { x: me.x, y: me.y, z: me.z, seen: true } : null;
  const P = peers.get(id); return P && P.cur && ctx.isAlive(id) ? { x: P.cur.x, y: P.cur.y || 0, z: P.cur.z, seen: P.A.root.visible } : null;
}
function heal(id, on2, ok) { if (!on) return; if (!on2) return HEAL.stop(id, ok); if (id === myId() || peers.has(id)) HEAL.start(fxRoot, id, id === myId() && !view.now); }
function onRemoteNade(d) {
  const id = String(d.i || ''); if (id === myId() || !Array.isArray(d.o) || !Array.isArray(d.v)) return;
  addNade(d.o.map(Number), d.v.map(Number), Math.min(4000, +d.f || NADE_FUSE), null);
}

// ================= Caixas de munição =================
function addLoot(id, x, z, y = WORLD ? groundAt(x, z, 20) : 0) {
  if (loots.has(id) || !V.makeLoot) return; const r = V.makeLoot(id); r.position.set(x, y, z); scene.add(r); loots.set(id, r);
}
function removeLoot(id, grabbed) { const r = loots.get(id); if (!r) return; if (grabbed) r.userData.grab = 0; else { scene.remove(r); loots.delete(id); } }
function clearLoot() { for (const r of loots.values()) scene.remove(r); loots.clear(); lootAsk = {}; }
function stepLoot(dt) {
  for (const [id, r] of loots) { if (!V.animLoot(r, dt)) { scene.remove(r); loots.delete(id); continue; }
    if (r.userData.grab < 0 && ctx.isAlive(myId()) && Math.hypot(r.position.x - me.x, r.position.z - me.z) < 1.2) {
      const now = performance.now(); if (!lootAsk[id] || now - lootAsk[id] > 1500) { lootAsk[id] = now; ctx.touchLoot(id); } } }
}

// ================= Primeira ou terceira pessoa =================
// A escolha fica guardada no aparelho. Em terceira pessoa a câmera vai para trás do ombro direito; a mira continua no centro da tela
// e o tiro continua saindo dos olhos do personagem, que é o que o servidor confere.
const SHOULDER = { side: .5, up: .14, back: 2.3, aim: 1.45, gap: .2 }, view = { third: false, now: false, back: 0, side: 0, from: null, stop: null };
try { view.third = localStorage.getItem('nh_view') === '3'; } catch (_) {}
let self = null; // o próprio personagem, só para a tela deste jogador
function setView(third) { view.third = !!third; view.back = 0; try { localStorage.setItem('nh_view', third ? '3' : '1'); } catch (_) {} if (on && third) PEERPAINT.own(); return view.third; }
const lookDir = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
// Direção do tiro. Em terceira pessoa: acha o que está no centro da tela e aponta dos olhos até lá. far: distância até esse ponto.
function aimFrom(yaw, pitch) {
  const o = [me.x, me.eye, me.z], d = lookDir(yaw, pitch); if (!view.now || !view.from) return { o, d };
  const { wall, best } = castHit(view.from, d), to = T => { const v = view.from.map((q, i) => q + d[i] * T - o[i]), L = Math.hypot(...v); return { o, d: v.map(q => q / L), far: L }; };
  if (best) return { ...to(Math.max(1.2, best.t + .12)), far: 0 };
  // Mirando no fundo, a linha dos olhos pode cruzar alguém que está ao lado da mira: aí ela aponta para a mira na distância dessa pessoa, e o tiro passa ao lado.
  const A = to(Math.max(1.2, Math.min(wall.t, 200))), h = castHit(o, A.d).best; if (!h) return A;
  return to(Math.max(1.2, (h.x - view.from[0]) * d[0] + (o[1] + A.d[1] * h.t - view.from[1]) * d[1] + (h.z - view.from[2]) * d[2]));
}
function backCam(dt, alive) {
  const yaw = cam.rotation.y, pitch = cam.rotation.x, d = lookDir(yaw, pitch), R = [Math.cos(yaw), 0, -Math.sin(yaw)], aim = ctx.aiming(), g = SHOULDER.gap;
  const head = [me.x, me.y + (alive ? me.eyeH : EYE) + SHOULDER.up, me.z], side = Math.max(0, Math.min(SHOULDER.side, rayMap(head, R, SHOULDER.side + g).t - g));
  const from = view.from = head.map((v, i) => v + R[i] * side), want = alive ? aim ? SHOULDER.aim : SHOULDER.back : 3; let room = want;
  for (const k of [0, -g, g]) { const v = [0, 1, 2].map(i => -d[i] * (want + g) + R[i] * k), L = Math.hypot(...v), t = rayMap(from, v.map(q => q / L), L).t; if (t < L) room = Math.min(room, Math.max(0, t - g)); } // parede atrás: a câmera chega perto
  view.back = room < view.back ? room : view.back + (room - view.back) * Math.min(1, dt * 9);
  const shake = [cam.position.x - me.x, cam.position.z - me.z]; cam.position.set(from[0] - d[0] * view.back + shake[0], from[1] - d[1] * view.back, from[2] - d[2] * view.back + shake[1]); cam.rotation.z = 0;
}
function dropSelf() { if (self) dropAvatar(self.A); self = null; }
function makeSelf() {
  const p = roomPlayers().find(q => q.id === myId()) || ctx.me, mine = LOOK.current()?.key, char = CHAR_MODELS[mine] ? mine : CHAR_MODELS[p.char] ? p.char : Object.keys(CHAR_MODELS)[0]; if (self) return;
  const A = makeAvatar({ name: '', color: p.color || '#fff', skin: p.skin, char }, false); A.tag.visible = false; A.root.traverse(o => { if (o.isMesh) o.castShadow = false; }); // a sombra do mapa é fixa
  self = { A, self: true, key: 'eu', speed: 0, fall: 0, x: me.x, z: me.z, y: me.y }; A.paint = PEERPAINT.mine(); setAvatarGun(A, ctx.wp());
}
function stepSelf(dt, alive) {
  if (!view.now) { if (self) show(self.A, false); return; }
  const L = LOOK.current(); if (self && alive && (L ? CHAR_MODELS[L.key] && self.A.char !== L.key : CHAR_MODELS[self.A.char]?.look)) dropSelf(); // o look ficou pronto (ou foi tirado) com a partida andando
  if (!self) makeSelf();
  const P = self, A = P.A, S = { x: me.x, z: me.z, h: me.y, st: alive ? me.st : 0, y: me.yaw }, far = Math.hypot(me.x - P.x, me.z - P.z) > 3, load = V.reloading; // load: de 1 a 0 durante a recarga
  if (far) { P.air = 0; A.move = null; } else if (A.mixer) peerMove(P, A, S, P.x, P.z, P.y, 0, dt, alive);
  P.x = me.x; P.z = me.z; P.y = me.y; P.speed += (Math.hypot(me.vx, me.vz) - P.speed) * Math.min(1, dt * 10);
  A.root.position.set(S.x, S.h, S.z); A.root.rotation.y = S.y; if (WORLD) tilt(A, S);
  const q = Math.max(-1.45, Math.min(1.45, me.pitch + me.kick * 1.5 - (load > 0 ? Math.sin(Math.PI * load) * .55 : 0))); // recarregando: a arma abaixa e volta
  poseAvatar(A, S.st); A.up.rotation.x = q * .7; A.aimQ = q; if (!A.legs && !A.bones) A.gunAt.rotation.x = q; A.paint = PEERPAINT.mine(); setAvatarGun(A, ctx.wp());
  show(A, view.back > .55); // encostado na parede a câmera fica sobre o ombro, sem o corpo na frente
  if (!alive) { if (!charDie(A, dt)) { P.fall = Math.min(1, P.fall + dt * 2.5); A.root.rotation.x = -P.fall * Math.PI / 2; } }
  else { P.fall = 0; A.root.rotation.x = 0; charRevive(A); walkAnim(A, P.speed / (SPEED * STANCE[S.st].sp), dt); }
}

// ================= Quadro =================
const _v = new THREE.Vector3();
function baseFov() { return innerWidth > innerHeight ? 62 : 78; }
function update(dt) {
  if (!on) return;
  const alive = ctx.isAlive(myId());
  // olhar
  const s = sens(), dx = input.dx, dy = input.dy; input.dx = input.dy = 0;
  const turn = ((input.keys.KeyQ ? 1 : 0) - (input.keys.KeyE ? 1 : 0)) * TURN * dt / (ctx.zoom() || 1) * (ctx.sensitivity?.() ?? 1); // Q e E viram sem mouse
  if (alive && turn) { me.yaw += turn; V.look(THREE.MathUtils.radToDeg(turn), 0); }
  if (alive) { me.yaw -= dx * s; me.pitch = Math.max(-1.45, Math.min(1.45, me.pitch - dy * s)); V.look(THREE.MathUtils.radToDeg(dx * s) * -1, THREE.MathUtils.radToDeg(dy * s) * -1); }
  // andar
  let mx = 0, my = 0, push = false;
  if (input.joy) { const jx = input.joy.x - input.joy.x0, jy = input.joy.y - input.joy.y0, L = Math.hypot(jx, jy), R = 55; push = L >= R; if (L > 6) { const k = Math.min(1, L / R); mx = jx / L * k; my = -jy / L * k; } }
  const K = input.keys; if (K.KeyW || K.ArrowUp) my += 1; if (K.KeyS || K.ArrowDown) my -= 1; if (K.KeyD || K.ArrowRight) mx += 1; if (K.KeyA || K.ArrowLeft) mx -= 1;
  const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
  if (!alive) { mx = my = 0; }
  // correr: dedo até a borda do círculo (ou Shift), para a frente, em pé, sem mirar nem atirar
  me.run = alive && (!ctx.link || ctx.link.canRun) && (push || !!K.ShiftLeft) && my > .5 && me.st === 0 && !ctx.aiming() && performance.now() - me.shotT > 350;
  if (alive) ctx.link?.input({ r: me.run, x: mx, y: my, a: me.yaw, p: me.pitch, s: me.st, i: ctx.aiming(), w: Math.max(0, WKEYS.indexOf(ctx.wp())) }, me);
  const sp = (ctx.aiming() ? ADS_SPEED : me.run ? RUN_SPEED : SPEED) * STANCE[me.st].sp, fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
  if (me.slideWait > 0) me.slideWait -= dt;
  const tvx = (rx * mx + fx * my) * sp, tvz = (rz * mx + fz * my) * sp, a = Math.min(1, dt * 12);
  me.vx += (tvx - me.vx) * a; me.vz += (tvz - me.vz) * a;
  if (me.st === 3) { // deslizando: direção travada, freando até o fim; segurando a corrida, levanta e continua correndo
    if (me.slide > 0 && alive) { const v = SLIDE.to + (SLIDE.from - SLIDE.to) * Math.max(0, me.slide - dt / 2) / SLIDE.t; me.vx = me.slideX * v; me.vz = me.slideZ * v; me.slide -= dt; }
    else { me.st = 1; me.slide = 0; if (my > .5 && (push || K.ShiftLeft) && canStand(STANCE[0].h)) me.st = 0; stanceUI(); }
  } else if (me.goUI !== canSlide()) stanceUI();
  const p = { x: me.x, z: me.z }, steps = Math.max(1, Math.ceil(Math.hypot(me.vx, me.vz) * dt / .3)); // passos curtos: correndo não atravessa cerca fina
  for (let i = 0; i < steps; i++) { p.x += me.vx * dt / steps; p.z += me.vz * dt / steps; collide(p, RAD, me.y, bodyH(me.st)); } me.x = p.x; me.z = p.z;
  if (alive) (ctx.link || ctx.field)?.push?.(me, bodyH(me.st), dt); // Campo de Honra: a barreira empurra para dentro
  // pulo e gravidade (dá para subir em caixotes e muretas baixas)
  const gnd = groundAt(me.x, me.z, me.y); if (WORLD && !me.air && me.vy <= 0 && me.y - gnd < .3) me.y = gnd; // descendo a ladeira sem "pular"
  if (me.vy > 0 || me.y > gnd + .01) { me.vy -= G * 1.25 * dt; me.y += me.vy * dt; if (me.y <= gnd) { if (me.air && me.vy < -3) { me.shake = Math.max(me.shake, .25); ctx.sound('queda', Math.min(.6, -me.vy / 15)); } me.y = gnd; me.vy = 0; me.air = false; } else me.air = true; }
  else { me.y = gnd; me.vy = 0; me.air = false; }
  if (!alive && me.st) me.st = 0;
  me.eyeH += (STANCE[me.st].eye - me.eyeH) * Math.min(1, dt * 10);
  const speed = Math.hypot(me.vx, me.vz); V.walk(me.st === 3 ? .15 : Math.min(1.5, speed / SPEED));
  me.vault = Math.max(0, (me.vault || 0) - dt); me.tilt += ((reducedWorldFX() ? 0 : me.st === 3 ? .075 : me.vault > 0 && me.air ? -.05 : 0) - me.tilt) * Math.min(1, dt * 9);
  me.runK += ((me.st === 3 || me.run && speed > SPEED ? 1 : 0) - me.runK) * Math.min(1, dt * 7);
  if (me.run && !me.air) { me.foot += speed * dt; if (me.foot > 2.1) { me.foot = 0; ctx.sound('step', .16); } } else me.foot = 0; // o próprio passo, só correndo
  me.bob += dt * speed * 2.1;
  // morto: câmera cai no chão
  if (!alive) me.deadT = Math.min(1, me.deadT + dt * 1.6); else me.deadT = 0;
  me.eye = me.y + me.eyeH - me.deadT * (me.eyeH - .3);
  // coice volta aos poucos
  me.kick *= Math.pow(.002, dt); me.kickYaw *= Math.pow(.002, dt); me.shake = Math.max(0, me.shake - dt * 1.6);
  const sh = me.shake * me.shake * .06; view.now = view.third && !(ctx.aiming() && ctx.wp() === 'sniper'); V.setThird(view.now); // a luneta é sempre pelos olhos
  window.S3D?.listen(me.x, me.eye, me.z, me.yaw, me.pitch); // os sons ficam no lugar quando a cabeça vira
  cam.position.set(me.x, me.eye + (me.air || me.st === 3 ? 0 : Math.abs(Math.sin(me.bob)) * .035 * Math.min(1, speed / SPEED)) + (Math.random() - .5) * sh, me.z);
  cam.rotation.set(me.pitch + me.kick + (Math.random() - .5) * sh, me.yaw + me.kickYaw + (Math.random() - .5) * sh, me.deadT * .5 + me.tilt);
  if (view.now) backCam(dt, alive);
  const z = ctx.zoom() || 1; cam.aspect = innerWidth / innerHeight; cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(baseFov() + me.runK * 6) / 2) / z)); cam.updateProjectionMatrix();
  stepSelf(dt, alive);
  // rede: meu estado
  const now = performance.now(); sendT -= dt;
  const st = { t: 's', i: myId(), p: [+me.x.toFixed(2), +me.z.toFixed(2)], y: +me.yaw.toFixed(2), q: +me.pitch.toFixed(2), w: Math.max(0, WKEYS.indexOf(ctx.wp())), v: +me.y.toFixed(2), s: me.st };
  const moved = !lastSent || Math.abs(st.p[0] - lastSent.p[0]) + Math.abs(st.p[1] - lastSent.p[1]) > .02 || Math.abs(st.y - lastSent.y) > .02 || Math.abs(st.q - lastSent.q) > .03 || st.w !== lastSent.w || Math.abs(st.v - lastSent.v) > .05 || st.s !== lastSent.s;
  if (!ctx.solo && sendT <= 0 && (moved || sendT < -.45)) { ctx.pub(st); lastSent = st; sendT = me.air ? .06 : .1; }
  if (now - histT > 60) { histT = now; pushHist(myId(), me.x, me.z, me.y, me.st, me.yaw); }
  stepPeers(dt); stepDummies(dt); stepNades(dt); stepParts(dt); stepLoot(dt); HEAL.step(dt, healAt);
}
// Ritmo da imagem na arena pública: se o celular não acompanha, baixa a nitidez aos poucos e, por último, desliga a gravação.
const pace = { t: 0, n: 0, from: 0, hitch: 0, step: 0, all: 0, since: 0, worst: 0, join: 0, rec: 0 }, SHARP = [1.5, 1.2, 1, .8];
function resetPace(lite) { Object.assign(pace, { t: 0, n: 0, from: 0, hitch: 0, all: 0, worst: 0, join: 0, rec: 0, since: performance.now(), step: lite ? lite + 1 : 0 }); }
function keepPace() {
  const now = performance.now(), gap = now - pace.t; pace.t = now; if (gap > 1500) { pace.from = now; pace.n = 0; return; } // tela estava parada ou escondida
  pace.n++; pace.all++; if (gap > 120) { pace.hitch++; if (now - joinedAt < 2500) pace.join++; if (now - (window.CLIP?.at || -1e9) < 1200) pace.rec++; } pace.worst = Math.max(pace.worst, gap);
  if (now - pace.from > 4000) { const fps = pace.n * 1000 / (now - pace.from); pace.from = now; pace.n = 0;
    if (fps < 34 && now - pace.since > 5000) { if (pace.step < SHARP.length - 1) { pace.step++; if (Math.min(SHARP[pace.step], devicePixelRatio) < V.renderer.getPixelRatio()) V.renderer.setPixelRatio(Math.min(SHARP[pace.step], devicePixelRatio)); } else if (fps < 26) ctx.link?.slow?.(); } }
  if (now - pace.since > 45000) { ctx.link?.pace?.({ fps: Math.round(pace.all * 1000 / (now - pace.since)), hitch: pace.hitch, step: pace.step, worst: Math.round(pace.worst), join: pace.join, cut: pace.rec, gfx: MAP.tier }); pace.since = now; pace.all = pace.hitch = pace.worst = pace.join = pace.rec = 0; }
}
// Mapa com acabamento próprio (honor-map.js na qualidade Alta) desenha a cena do jeito dele.
function paint() { if (MAP.draw) MAP.draw(V.renderer, scene, cam, FX.overlay); else { V.renderer.render(scene, cam); FX.overlay(V.renderer, cam); } }
function render(dt) {
  if (ctx?.link || ctx?.field) keepPace();
  update(dt);
  (ctx?.link || ctx?.field)?.frame?.(dt, cam); paint();
}

// ================= Tiro =================
function aimRay(w, aiming) {
  const sp = SPREAD[w] || SPREAD.pistol, moving = Math.min(1, Math.hypot(me.vx, me.vz) / SPEED);
  const s = ((aiming ? sp[1] : sp[0]) + moving * (aiming ? .004 : .012)) * [1, .75, .55][me.st] + (me.air ? .03 : 0);
  const yaw = me.yaw + me.kickYaw + (Math.random() - .5) * 2 * s, pitch = me.pitch + me.kick + (Math.random() - .5) * 2 * s;
  return aimFrom(yaw, pitch);
}
function castHit(o, d) {
  const wall = rayMap(o, d); let best = null;
  for (const [id, P] of peers) { if (!ctx.isFoe(id) || !ctx.isAlive(id) || !P.cur || !P.live) continue; const h = rayPlayer(o, d, P.cur.x, P.cur.z, 0, P.cur.y, P.cur.st, P.cur.yaw); if (h && h.t < wall.t && (!best || h.t < best.t)) best = { ...h, id, x: P.cur.x, z: P.cur.z }; }
  for (const D of dummies) { if (!D.alive) continue; const h = rayPlayer(o, d, D.x, D.z, 0, 0, D.st | 0, D.yaw); if (h && h.t < wall.t && (!best || h.t < best.t)) best = { ...h, id: D.id, dummy: D, x: D.x, z: D.z }; }
  return { wall, best };
}
function fire(w, aiming, W) {
  if (!on) return null;
  me.shotT = performance.now();
  const { o, d } = aimRay(w, aiming), { wall, best } = castHit(o, d);
  me.kick += KICK[w] * (aiming ? .6 : 1); me.kickYaw += (Math.random() - .5) * KICK[w] * .6;
  const T = best ? best.t : Math.min(wall.t, 200), e = o.map((v, i) => v + d[i] * T);
  // risco da bala saindo da arma (um pouco abaixo e à direita do olho)
  const rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw), own = view.now && self?.A.root.visible && muzzleOf(self.A), muzzle = own || new THREE.Vector3(me.x + rx * .14 - Math.sin(me.yaw) * .5, me.eye - .12, me.z + rz * .14 - Math.cos(me.yaw) * .5);
  if (own) { tracer(own, new THREE.Vector3(...e), .1); if (!FX.play('muzzle', own, new THREE.Vector3(...d))) sprite('spark', own, new THREE.Vector3(0, .3, 0), .06, .3, .08, 0xffd27a); }
  else if (!aiming || w !== 'sniper') tracer(muzzle, new THREE.Vector3(...e));
  let n = null;
  if (best) impact(e, [0, 0, 0], true);
  else if (wall.box) { n = boxNormal(wall.box, e); impact(e, n, false); }
  else if (wall.t < 200) { n = [0, 1, 0]; impact(e, n, false); }
  if (ctx.link) { ctx.link.fire(w, Math.atan2(-d[0], -d[2]), Math.asin(Math.max(-1, Math.min(1, d[1]))), o, viewT); return null; } // arena pública: o servidor decide o acerto
  if (!ctx.solo) ctx.pub({ t: 'f', i: myId(), w, o: o.map(v => +v.toFixed(2)), e: e.map(v => +v.toFixed(2)), n });
  else alertDummies(22);
  if (!best) return null;
  _v.set(...e).project(cam); const sx = (_v.x + 1) / 2 * innerWidth, sy = (1 - _v.y) / 2 * innerHeight;
  const r = { id: best.id, head: best.head, o: o.map(v => +v.toFixed(3)), d: d.map(v => +v.toFixed(4)), sx, sy, x: +best.x.toFixed(2), z: +best.z.toFixed(2) };
  if (best.dummy) { const D = best.dummy, dmg = best.head ? W.head : W.body; D.hp -= dmg; r.dummy = true; r.dmg = dmg;
    if (D.hp <= 0) { D.alive = false; D.back = 4; D.A.tag.visible = false; r.kill = true; } dummyGroan(D); }
  return r;
}
const dummyGroan = D => ctx.groan?.(D.id, D.A.char, Math.hypot(D.x - me.x, D.z - me.z), !D.alive, [D.x, D.alive ? 1.5 : .6, D.z]);
function throwNade(n, cb) {
  if (!on) return; const pitch = me.pitch + .12, fx = -Math.sin(me.yaw) * Math.cos(pitch), fy = Math.sin(pitch), fz = -Math.cos(me.yaw) * Math.cos(pitch);
  const o = [me.x + fx * .4 + Math.cos(me.yaw) * .15, me.eye - .1, me.z + fz * .4 - Math.sin(me.yaw) * .15], sp = 14;
  const v = [fx * sp + me.vx * .5, fy * sp + 2.2, fz * sp + me.vz * .5];
  if (ctx.link) { ctx.link.nade(me.yaw, me.pitch, o, [me.vx * .5, me.vz * .5]); addNade(o, v, NADE_FUSE, null); return; } // o servidor decide quem foi atingido
  addNade(o, v, NADE_FUSE, (hits, p) => {
    for (const h of hits) if (h.dummy) { const D = dummies.find(q => q.id === h.id); if (D && D.alive) { D.hp -= Math.round(60 * h.k); if (D.hp <= 0) { D.alive = false; D.back = 4; D.A.tag.visible = false; h.kill = true; } dummyGroan(D); } }
    for (const h of hits) { _v.set(h.x, 1.6, h.z).project(cam); h.sx = (_v.x + 1) / 2 * innerWidth; h.sy = (1 - _v.y) / 2 * innerHeight; h.vis = _v.z < 1; }
    cb(hits, p);
  }, n);
  if (!ctx.solo) ctx.pub({ t: 'n', i: myId(), o: o.map(q => +q.toFixed(2)), v: v.map(q => +q.toFixed(2)), f: NADE_FUSE });
}
function aimLock() { // a mira está sobre um inimigo?
  if (!on) return false; const { o, d, far } = aimFrom(me.yaw, me.pitch), h = castHit(o, d);
  view.stop = far && !h.best && h.wall.t < far - .6 ? o.map((v, i) => v + d[i] * h.wall.t) : null; // a câmera vê por cima da cobertura, mas a bala bate nela
  return !!h.best;
}

// ================= Conferência no dono da sala (anti-trapaça) =================
// O dono guarda as posições recentes de todos e confere cada acerto: de onde saiu o tiro,
// se o alvo estava mesmo na linha do tiro e se não havia parede no meio.
const lastHit = {};
function nearHist(id, x, z, maxD, win = 1200, y = null) {
  const h = hist.get(id); if (!h || !h.length) return false; const now = performance.now();
  for (let i = h.length - 1; i >= 0; i--) { const s = h[i]; if (now - s.t > win && i < h.length - 1) break;
    if (Math.hypot(s.x - x, s.z - z) <= maxD && (y === null || (y > (s.y || 0) + .2 && y < (s.y || 0) + 1.75 + 1.2))) return true; }
  return false;
}
function checkShot(sid, tid, d, W) {
  const o = Array.isArray(d.o) ? d.o.map(Number) : null, dr = Array.isArray(d.d) ? d.d.map(Number) : null;
  if (!o || !dr || o.length !== 3 || dr.length !== 3 || ![...o, ...dr].every(isFinite)) return null;
  const L = Math.hypot(...dr); if (L < .5 || L > 1.5) return null; const u = dr.map(v => v / L);
  if (o[1] < (WORLD ? -5 : .1) || o[1] > (WORLD ? 30 : 9)) return null;
  if (!nearHist(sid, o[0], o[2], 1.6, 1200, o[1])) return null; // o tiro saiu de onde o atirador estava
  const now = performance.now(), k = sid + ':' + (d.w || ''); if (W && lastHit[k] && now - lastHit[k] < W.rate * .55) return null; // mais rápido que a arma permite
  const h = hist.get(tid); if (!h || !h.length) return null;
  const wall = rayMap(o, u).t; let ok = null;
  for (let i = h.length - 1; i >= 0; i--) { const s = h[i]; if (now - s.t > 1200 && i < h.length - 1) break;
    const r = rayPlayer(o, u, s.x, s.z, .3, s.y, s.s, s.a); if (r && r.t < wall + .3) { const hd = !!d.head && !!rayPlayer(o, u, s.x, s.z, .22, s.y, s.s, s.a)?.head; if (!ok || hd) ok = { head: hd }; if (hd) break; } }
  if (ok) lastHit[k] = now;
  return ok;
}
function checkNade(sid, tid, d) {
  const p = Array.isArray(d.p) ? d.p.map(Number) : null; if (!p || p.length !== 3 || !p.every(isFinite)) return null;
  if (!nearHist(sid, p[0], p[2], 45, 6000)) return null; // explodiu ao alcance de um arremesso
  const h = hist.get(tid); if (!h || !h.length) return null; const now = performance.now(); let best = 1e9;
  for (let i = h.length - 1; i >= 0; i--) { const s = h[i]; if (now - s.t > 1500 && i < h.length - 1) break; best = Math.min(best, Math.hypot(s.x - p[0], s.z - p[2])); }
  if (best > NADE_R + 1.2) return null;
  const maxK = Math.min(1, 1 - (best - 1.2) / NADE_R);
  return Math.max(.25, Math.min(maxK, +d.k || 0));
}
function near(id, x, z, r) { return nearHist(id, x, z, r, 1500); }
function posOf(id) { if (id === myId()) return { x: me.x, z: me.z, y: me.y }; const P = peers.get(id); if (P && P.cur) return { ...P.cur }; const h = hist.get(id); return h && h.length ? h[h.length - 1] : null; }

// ================= Desenho 2D por cima (joystick, indicador de dano) =================
function hurtFrom(id) { const p = posOf(id); if (!p) return; hurtArc.push({ x: p.x, z: p.z, t: performance.now() }); }
let ranOnce = false; try { ranOnce = !!localStorage.getItem('nh_ran'); } catch (_) {}
function draw2d(g) {
  if (!on) return; const W = innerWidth, H = innerHeight, now = performance.now();
  if (input.joy) { const j = input.joy, R = 55, dx = j.x - j.x0, dy = j.y - j.y0, L = Math.hypot(dx, dy), k = L > R ? 1 / L : 1 / R;
    if (me.run && !ranOnce) { ranOnce = true; try { localStorage.setItem('nh_ran', '1'); } catch (_) {} }
    if (!ranOnce && !(ctx.link && !ctx.link.canRun)) { g.fillStyle = '#fff'; g.font = '700 11px system-ui'; g.textAlign = 'center'; g.fillText(window.NHI18N ? NHI18N.tr('ATÉ A BORDA: CORRER') : 'ATÉ A BORDA: CORRER', j.x0, j.y0 - 64); } // dica só até a primeira corrida
    NHUD.stick(g, j.x0, j.y0, dx * k, dy * k, me.run); }
  else if (matchMedia('(pointer:coarse)').matches) { const p = NHUD.rest(); NHUD.stick(g, p.x, p.y, 0, 0, false); }
  for (let i = hurtArc.length - 1; i >= 0; i--) { const h = hurtArc[i], k = (now - h.t) / 1300; if (k > 1) { hurtArc.splice(i, 1); continue; }
    const vx = h.x - me.x, vz = h.z - me.z, f = -Math.sin(me.yaw) * vx - Math.cos(me.yaw) * vz, rr = Math.cos(me.yaw) * vx - Math.sin(me.yaw) * vz;
    g.save(); g.translate(W / 2, H / 2); g.rotate(Math.atan2(rr, f)); // 0 = à frente (topo da tela), gira no sentido horário g.strokeStyle = `rgba(255,50,60,${.85 * (1 - k)})`; g.lineWidth = 10; g.lineCap = 'round';
    g.beginPath(); g.arc(0, 0, Math.min(W, H) * .28, -Math.PI / 2 - .35, -Math.PI / 2 + .35); g.stroke(); g.restore(); }
  if (view.now && view.stop && ctx.isAlive(myId())) { _v.set(...view.stop).project(cam); if (_v.z < 1) { const x = (_v.x + 1) / 2 * W, y = (1 - _v.y) / 2 * H; g.save(); g.lineCap = 'round'; for (const [w, c] of [[5, 'rgba(0,0,0,.6)'], [2.5, '#ff5a5f']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); g.stroke(); } g.restore(); } }
  // caixa de munição fora da tela: seta indicando
  let near = null, nd = 1e9; for (const r of loots.values()) { if (r.userData.grab >= 0) continue; const d = Math.hypot(r.position.x - me.x, r.position.z - me.z); if (d < nd) { nd = d; near = r; } }
  if (near) { _v.set(near.position.x, near.position.y + .6, near.position.z).project(cam); const behind = _v.z > 1, onS = !behind && Math.abs(_v.x) < .92 && Math.abs(_v.y) < .92;
    let x = (_v.x + 1) / 2 * W, y = (1 - _v.y) / 2 * H; if (behind) { x = W - x; y = H - y; }
    g.save(); g.font = '700 12px system-ui'; g.textAlign = 'center'; g.fillStyle = 'rgba(120,240,255,.95)';
    if (onS) g.fillText('◆ ' + Math.round(nd) + ' m', x, y - 30);
    else { const m = 34, cx = W / 2, cy = H / 2, dx = x - cx, dy = y - cy, kk = Math.min((W / 2 - m) / Math.abs(dx || 1e-3), (H / 2 - m) / Math.abs(dy || 1e-3)), ax = cx + dx * kk, ay = cy + dy * kk, an = Math.atan2(dy, dx);
      g.translate(ax, ay); g.fillText(Math.round(nd) + ' m', 0, an > 0 ? -16 : 24); g.rotate(an); g.beginPath(); g.moveTo(14, 0); g.lineTo(-8, -10); g.lineTo(-3, 0); g.lineTo(-8, 10); g.closePath(); g.fill(); }
    g.restore(); }
}

// ================= Posição decidida pelo servidor (arena pública) =================
function place(x, y, z, yaw) { Object.assign(me, { x, y, z, vx: 0, vy: 0, vz: 0, air: false }); if (yaw !== undefined) me.yaw = yaw; }
function nudge(dx, dz) { const p = { x: me.x + dx, z: me.z + dz }; collide(p, RAD, me.y, bodyH(me.st)); me.x = p.x; me.z = p.z; }

// Troca a qualidade gráfica sem sair da partida: a cena é montada de novo no mesmo lugar.
function remake() { const old = SCENES[MAPKEY]; if (self) scene.remove(self.A.root); for (const P of peers.values()) scene.remove(P.A.root); if (warmed) scene.remove(warmed); clearWorldFX(); delete SCENES[MAPKEY]; useMap(MAPKEY); const keep = [...fxRoot.children]; sceneFor(MAPKEY); for (const o of keep) fxRoot.add(o); for (const o of loots.values()) scene.add(o); MAP.dispose?.(old); const r = V.renderer; r.shadowMap.needsUpdate = true; r.setPixelRatio(Math.min(MAP.sharp || 1.5, devicePixelRatio)); resetPace(0); }

// ================= Início e fim =================
// Arena pública: desenha uma vez, ainda na tela de carregamento, tudo o que pode aparecer (personagens, armas, granada, caixa e efeitos).
// Sem isso o celular prepara cada modelo na primeira vez que ele surge, e o jogo trava por um instante no meio da partida.
let warmed = null;
async function warm() {
  const wait = () => new Promise(ok => setTimeout(ok, 0)), r = V.renderer;
  try {
    for (const k in CHAR_MODELS) if (!CHAR_MODELS[k].look) { await prepareLight(CHAR_MODELS[k].scene); await wait(); } // os looks já chegam preparados
    const low = groundAt(me.x, me.z, me.y); cam.position.set(me.x, low + EYE, me.z); cam.rotation.set(0, me.yaw, 0); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
    for (const P of peers.values()) { P.A.root.traverse(o => { if (o.isMesh) o.castShadow = false; }); P.A.root.position.set(P.cur.x, P.cur.y || 0, P.cur.z); show(P.A, true); } // a sombra do mapa é fixa: personagem não entra nela
    if (warmed) { warmed.visible = true; scene.add(warmed); } else {
      const g = warmed = new THREE.Group();
      for (const k in CHARS) { const A = makeAvatar({ name: '', color: '#fff', char: k }, false); if (ctx.link) A.tag.material.fog = A.tag.material.toneMapped = false; g.add(A.root); } // a etiqueta igual à do jogo (coin-fx.js): o primeiro adversário à vista não para a imagem
      for (const k of WKEYS) { const h = { gunAt: new THREE.Group() }; setAvatarGun(h, k); if (h.gun) { await prepareLight(h.gun); g.add(h.gunAt); } const s = { gunAt: new THREE.Group(), paint: PEERPAINT.sample }; setAvatarGun(s, k); if (s.gun) g.add(s.gunAt); await wait(); } // com e sem pintura: a primeira skin que aparece na partida não para a imagem
      const n = V.nadeClone(); if (n) g.add(n); if (V.makeLoot) g.add(V.makeLoot('warm')); if ((ctx.link || ctx.field)?.canHeal) g.add(HEAL.sample());
      const TX = V.fxTex(); if (TX) for (const k of ['smoke', 'spark']) g.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: TX[k], transparent: true, depthWrite: false, blending: k === 'smoke' ? THREE.NormalBlending : THREE.AdditiveBlending })));
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(.006, .012, 1, 5, 1, true), tracerMat()), new THREE.Mesh(new THREE.PlaneGeometry(.09, .09), new THREE.MeshBasicMaterial({ map: TEX.hole, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })));
      g.traverse(o => { o.frustumCulled = false; if (o.isMesh) o.castShadow = false; }); scene.add(g);
    }
    warmed.position.set(me.x - Math.sin(me.yaw) * 6, low, me.z - Math.cos(me.yaw) * 6);
    await Promise.race([FX.load(r), new Promise(ok => setTimeout(ok, 6000))]); // internet lenta: entra com os efeitos antigos e troca quando chegar
    for (let i = 0; i < 2; i++) { paint(); await wait(); }
    await V.warm?.();
  } catch (e) { console.warn('preparo da arena', e); }
  if (warmed) scene.remove(warmed); // fica guardado: assim nada do que foi preparado é descartado
}
// Ainda na tela de carregamento: o look da própria pessoa e os de quem já está na partida. Quem demorar entra depois, sem parar o jogo.
async function dressRoom() {
  const wait = (p, ms) => Promise.race([p, new Promise(ok => setTimeout(ok, ms))]);
  try {
    const eu = await wait(LOOK.own(), 2500) || LOOK.current(), jobs = eu ? [loadLook(eu)] : []; await LOOK.settle(2500);
    for (const P of peers.values()) { const L = P.name && LOOK.of(P.name); if (L) jobs.push(loadLook(L)); }
    if (jobs.length) await wait(Promise.all(jobs), 8000); for (const [id, P] of peers) { fresh = false; wearLook(id, P); } fresh = false;
  } catch (e) { console.warn('looks da partida', e); }
}
async function start(c) {
  ctx = c; if (!built) build(); await loadChars(); useMap(ctx.field?.map || ctx.room().map || 'patio');
  const r = V.renderer; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true;
  const lite = ctx.link?.lite | 0; if (lite && !WORLD) r.shadowMap.enabled = false; // celular em que a arena já fechou sozinha
  r.setPixelRatio(Math.min([MAP.sharp || 1.5, 1, .8][lite], devicePixelRatio)); if (!bound) { bindInput(); bound = true; }
  // limpa a rodada anterior
  for (const [id, P] of peers) dropPeer(id, P); hist.clear(); clearLoot(); clearDummies();
  for (const N of nadesLive) N.m && fxRoot.remove(N.m); nadesLive.length = 0;
  clearWorldFX();hurtArc=[];
  dropSelf(); sceneFor(MAPKEY);
  input.joy = input.look = input.fireLook = null; input.keys = {}; input.dx = input.dy = 0;
  const players = roomPlayers(), mine = players.find(p => p.id === myId());
  const sp = ctx.solo ? { x: SPAWN_A[0][0], z: SPAWN_A[0][1], yaw: yawTo(SPAWN_A[0][0], SPAWN_A[0][1]) } : spawnFor(mine || players[0], players);
  Object.assign(me, { x: sp.x, z: sp.z, y: WORLD ? groundAt(sp.x, sp.z, 20) : 0, vy: 0, st: 0, eyeH: EYE, air: false, yaw: sp.yaw, pitch: 0, vx: 0, vz: 0, kick: 0, kickYaw: 0, shake: 0, deadT: 0, eye: EYE, run: false, runK: 0, foot: 0 }); stanceUI();
  for (const p of players) if (p.id !== myId()) peer(p.id);
  if (ctx.solo) makeDummies();
  await dressRoom();
  lastSent = null; sendT = 0; pushHist(myId(), me.x, me.z); view.back = 0; if (view.third) { makeSelf(); await PEERPAINT.own(); }
  await PEERPAINT.settle(2500); // as skins de quem já está na arena chegam ainda na tela de carregamento
  if (ctx.link || ctx.field) await warm();
  resetPace(lite); V.setGyro(false); V.setWorld(render); on = true; window.S3D?.walls((o, d, L) => rayMap(o, d, L).t);
  if (!ctx.solo) ctx.pub({ t: 's', i: myId(), p: [+me.x.toFixed(2), +me.z.toFixed(2)], y: +me.yaw.toFixed(2), q: 0, w: Math.max(0, WKEYS.indexOf(ctx.wp())) });
}
function clearWorldFX(){FX.clear();HEAL.clear();for(const P of parts){P.s.parent?.remove(P.s);P.s.material.dispose()}parts.length=0;for(const T of tracers){T.m.parent?.remove(T.m);T.m.geometry.dispose();T.m.material.dispose()}tracers.length=0;for(const o of decals){o.parent?.remove(o);o.geometry.dispose();o.material.dispose()}decals=[];}
function stop() {
  if (!on) return; clearWorldFX(); on = false; view.now = false; V.setThird(false); V.setWorld(null); V.setGyro(true); V.walk(0);
  const r = V.renderer; if (r) { r.shadowMap.enabled = false; r.setPixelRatio(Math.min(2, devicePixelRatio)); }
  if (document.pointerLockElement) try { document.exitPointerLock(); } catch (_) {}
  input.keys = {}; input.joy = input.look = input.fireLook = null;
  if (input.mouseFire) { ctx.setFiring(false); input.mouseFire = false; }
}
function onNet(d) { if (!on || !d) return; if (d.t === 's') onState(d); else if (d.t === 'f') onRemoteFire(d); else if (d.t === 'n') onRemoteNade(d); }

// ctx.link: partida decidida pelo servidor (public-arena.js, real-rooms.js). ctx.field: sala entre amigos num mapa de 330 m (room-maps.js).
window.ARENA = {
  start, stop, onNet, fire, throwNade, aimLock, draw2d, release, hurtFrom, respawn, place, nudge, heal, remake, forget(k) { delete SCENES[k]; }, get cam() { return cam; }, get world() { return WORLD; }, get me() { return me; },
  voice(id) { const A = id === myId() ? null : peers.get(String(id))?.A, L = A ? CHAR_MODELS[A.char]?.look : id === myId() ? LOOK.current() : null; return L ? L.body === 'f' ? 'maya' : 'kaio' : null; }, // gemido: acompanha o corpo que aparece
  checkShot, checkNade, near, posOf, jump, stance, setView, get third() { return view.third; }, get stanceNow() { return me.st; }, addLoot, removeLoot, clearLoot,
  get on() { return on; }, MAPS: MAP_KEYS, get map() { return MAPKEY; }, CHARS: Object.keys(CHARS), loadChars,
  _debug: { me, peers, CHAR_MODELS, makeAvatar, charAnim, setAvatarGun, poseAvatar, mix, loadLook, hist, get BOXES() { return BOXES; }, get SOLID() { return SOLID; }, get SPAWN_F() { return SPAWN_F; }, get SPAWN_A() { return SPAWN_A; }, get PATROL() { return PATROL; }, rayMap, rayPlayer, collide, dummies, pose: poseAvatar, set botsOff(v) { botsOff = !!v; } },
};
