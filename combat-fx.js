// Efeitos de combate com o Effekseer (explosão, poeira, impacto, acerto e disparo).
// Os efeitos ficam em assets/fx/*.efk e são gerados por tools/fx (veja o LEIA-ME de lá).
// Enquanto o Effekseer não carregou, ou se falhar, play() devolve false e o jogo usa os efeitos antigos.
import * as THREE from 'three';

const BASE = new URL('.', import.meta.url).href, VER = '?v=1';
const NAMES = ['explosion', 'explosion_lite', 'ground', 'ground_lite', 'impact', 'impact_lite', 'hit', 'muzzle', 'view_small', 'view_auto', 'view_heavy', 'view_lite'];
// Quantos de cada tipo podem existir ao mesmo tempo: o mais antigo sai para o novo entrar.
const CAP = { explosion: 4, ground: 4, impact: 10, hit: 5, muzzle: 8, view: 3 };
const FAR = { impact: 45, hit: 70, muzzle: 60 }; // metros: mais longe que isso não se vê, então nem toca
const LITE_FAR = 18; // impacto a partir daqui usa a versão com menos partículas
const still = matchMedia('(prefers-reduced-motion: reduce)');

let ctx = null, renderer = null, loading = null, slow = false, frame = 1 / 60, lastNow = 0;
const fx = {}, live = []; // live: { h, kind, layer }
const kindOf = n => n.replace(/_.*/, '');

function script(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('não carregou ' + src)); document.head.appendChild(s); }); }
const limit = (p, ms, what) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('demorou: ' + what)), ms))]);

async function boot(r) {
  const small = (window.NH_LITE | 0) > 0; // celular que já ficou sem memória: textura de fogo menor
  if (!window.effekseer) await script(BASE + 'assets/vendor/effekseer/effekseer.min.js' + VER);
  await limit(new Promise((ok, no) => effekseer.initRuntime(BASE + 'assets/vendor/effekseer/effekseer.wasm' + VER, ok, no)), 30000, 'effekseer');
  const c = effekseer.createContext(); if (!c) throw new Error('sem contexto do effekseer');
  c.init(r.getContext(), { instanceMaxCount: 1200, squareMaxCount: 1500, enablePremultipliedAlpha: true });
  c.setRestorationOfStatesFlag(false);
  // imagens em webp, baixadas uma vez só e divididas entre os efeitos
  const images = {};
  c.setResourceLoader((path, ok, no) => { (images[path] ||= new Promise((y, n) => { const i = new Image(); i.onload = () => y(i); i.onerror = () => n(new Error('não carregou ' + path)); i.src = path; })).then(ok, e => no?.(e.message, path)); });
  const redirect = p => p.replace(/fire\.png$/, small ? 'fire_s.webp' : 'fire.webp').replace(/\.png$/, '.webp') + VER;
  await limit(Promise.all(NAMES.map(n => new Promise((ok, no) => { fx[n] = c.loadEffect(BASE + 'assets/fx/' + n + '.efk' + VER, 1, ok, m => no(new Error(n + ': ' + m)), redirect); }))), 30000, 'efeitos');
  // Toca tudo uma vez sem desenhar nenhum ponto: o celular já prepara os shaders e o primeiro tiro não trava.
  const gl = r.getContext(), one = new THREE.PerspectiveCamera(60, 1, .1, 100); one.position.z = 9; one.updateMatrixWorld();
  gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, 0, 0);
  for (const n of NAMES) c.play(fx[n], 0, 0, 0);
  c.setProjectionMatrix(one.projectionMatrix.elements); c.setCameraMatrix(one.matrixWorldInverse.elements);
  for (let i = 0; i < 3; i++) { c.update(4); c.draw(); }
  c.stopAll(); c.update(1); r.resetState(); renderer = r; ctx = c;
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3(), S = new THREE.Vector3(), P = new THREE.Vector3(), EYE = new THREE.Vector3();

export const FX = {
  get ready() { return !!ctx && !still.matches; },
  get lite() { return slow || (window.NH_LITE | 0) > 0; },
  // Celular que já perdeu o 3D duas vezes fica com os efeitos antigos, que são mais leves.
  load(r) { if ((window.NH_LITE | 0) > 1 || still.matches) return Promise.resolve(); return loading ||= boot(r).catch(e => console.warn('efeitos: usando os antigos', e)); },
  // pos: {x,y,z}; dir: para onde o efeito aponta; layer: 'world' (cenário) ou 'view' (arma na mão)
  play(name, pos, dir, scale = 1, layer = 'world') {
    if (!this.ready || document.hidden) return false;
    const kind = kindOf(name); let lite = this.lite;
    if (layer === 'world') { const d = EYE.distanceTo(pos); if (d > (FAR[kind] || Infinity)) return true; if (kind === 'impact' && d > LITE_FAR) lite = true; }
    const E = kind === 'view' && lite ? fx.view_lite : lite && fx[name + '_lite'] || fx[name], cap = lite ? Math.ceil(CAP[kind] / 2) : CAP[kind];
    const same = live.filter(l => l.kind === kind); if (same.length >= cap) { same[0].h.stop(); live.splice(live.indexOf(same[0]), 1); }
    const h = ctx.play(E, 0, 0, 0); if (!h) return false;
    if (dir) Q.setFromUnitVectors(UP, D.copy(dir).normalize()); else Q.identity();
    h.setMatrix(M.compose(P.copy(pos), Q, S.setScalar(scale)).elements); h.setRandomSeed?.(Math.random() * 1e6 | 0);
    live.push({ h, kind, layer }); return true;
  },
  step(dt) { // uma vez por quadro
    const now = performance.now(), gap = (now - lastNow) / 1000; lastNow = now;
    if (gap < .5) { frame += (gap - frame) * .03; slow = slow ? frame > 1 / 48 : frame > 1 / 34; } // aparelho sem folga: efeitos leves até recuperar
    if (!ctx || !live.length) return;
    ctx.update(Math.min(6, dt * 60));
    for (let i = live.length - 1; i >= 0; i--) if (!live[i].h.exists) live.splice(i, 1);
  },
  // Desenha por cima do que acabou de ser renderizado, no mesmo alvo e respeitando a profundidade.
  overlay(r, cam, layer = 'world') {
    if (layer === 'world') EYE.setFromMatrixPosition(cam.matrixWorld);
    if (!ctx || r !== renderer || !live.some(l => l.layer === layer)) return;
    ctx.setProjectionMatrix(cam.projectionMatrix.elements); ctx.setCameraMatrix(cam.matrixWorldInverse.elements);
    ctx.beginDraw(); for (const l of live) if (l.layer === layer) ctx.drawHandle(l.h); ctx.endDraw();
    r.resetState(); // o Effekseer muda o estado do WebGL por fora do three.js
    return true; // desenhou alguma coisa
  },
  clear() { if (ctx) ctx.stopAll(); live.length = 0; },
  get debug() { return { ctx, live, fx, get frame() { return frame; } }; },
};
