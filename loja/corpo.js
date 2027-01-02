// Corpo de prova da NH Store: veste as peças no mesmo esqueleto, esconde a pele coberta e toca os movimentos do jogo.
import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { criarPano, medeRepouso, reguaPano } from './pano.js?v=1';
import { MeshoptDecoder } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), at = p => new URL(p, import.meta.url).href, NEXT = { Arm: 'ForeArm', ForeArm: 'Hand', UpLeg: 'Leg', Leg: 'Foot' };
const nome = o => o.name.replace(/^mixamorig:?/, ''), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
let arquivos;
async function bin(p) { const r = await fetch(at(p)); if (!r.ok) throw Error('movimentos'); const raw = await r.arrayBuffer(), n = new DataView(raw).getUint32(0, true); return [JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), new Int16Array(raw, 4 + n)]; }
// Giro no mundo = movimento × ajuste entre as poses de descanso (igual ao Club, aqui com ossos sem giro no descanso)
function clipes(H, D, lista, ossos) {
  const B = H.bones.map(b => ossos[b]), W = H.bones.length * 4 + 3, pos = o => o.getWorldPosition(V()), leg = pos(ossos.LeftUpLeg).distanceTo(pos(ossos.LeftLeg)) + pos(ossos.LeftLeg).distanceTo(pos(ossos.LeftFoot)), h0 = pos(B[0]), pai = B.map(b => H.bones.indexOf(nome(b.parent)));
  const base = H.bones.map((b, i) => { const k = NEXT[b.replace(/^(Left|Right)/, '')]; return k ? Q().setFromUnitVectors(pos(ossos[b.match(/^(Left|Right)/)[0] + k]).sub(pos(B[i])).normalize(), V(...H.dirs[i])) : Q(); });
  return Object.fromEntries(Object.entries(lista).map(([n, [o, N, loop]]) => {
    const M = N + (loop ? 1 : 0), t = new Float32Array(M), p = new Float32Array(M * 3), r = B.map(() => new Float32Array(M * 4)), now = B.map(Q), q = Q();
    for (let f = 0; f < M; f++) { let c = o + (f % N) * W; t[f] = f / H.fps; p.set([h0.x + D[c++] / 16000 * leg, h0.y + (D[c++] / 16000 - H.hip) * leg, h0.z + D[c++] / 16000 * leg], f * 3);
      B.forEach((b, i) => { now[i].set(D[c++], D[c++], D[c++], D[c++]).normalize().multiply(base[i]); q.copy(now[i]); if (pai[i] >= 0) q.premultiply(now[pai[i]].clone().invert()); const k = f * 4 - 4; if (f && r[i][k] * q.x + r[i][k + 1] * q.y + r[i][k + 2] * q.z + r[i][k + 3] * q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); q.toArray(r[i], f * 4); }); }
    return [n, new THREE.AnimationClip(n, M / H.fps - (loop ? 1 / H.fps : 0), [new THREE.VectorKeyframeTrack(B[0].name + '.position', t, p), ...B.map((b, i) => new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', t, r[i]))])];
  }));
}
export async function criarCorpo({ corpo = 'm', pele = 2, balanco = true, tecido = true, solto = false, movimentos = true, cache = new Map() } = {}) {
  if (movimentos) arquivos ||= Promise.all([bin('../club/assets/movimentos.bin'), bin('assets/andar.bin')]).catch(e => { arquivos = null; throw e; });
  const [g, movs, tex] = await Promise.all([loader.loadAsync(at(`assets/corpos/corpo.${corpo}.glb`)), movimentos ? arquivos : null, new THREE.TextureLoader().loadAsync(at(`assets/corpos/pele.${corpo}.${pele}.webp`))]);
  const raiz = new THREE.Group(), m = g.scene, ossos = {}, slots = {}, desc = new Set(); raiz.add(m); let carne; m.updateMatrixWorld(true);
  const pinta = t => { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; carne.material.map?.dispose(); carne.material.map = t; carne.material.needsUpdate = true; };
  m.traverse(o => { if (o.isBone) ossos[nome(o)] = o; if (!o.isMesh) return; o.frustumCulled = false; desc.add(o.geometry).add(o.material); if (/^corpo/.test(o.name)) carne = o; else if (/eyebrows|eyelashes/.test(o.name)) o.material.depthWrite = false; else if (/^eyes/.test(o.name)) o.material.alphaTest = .5; /* a córnea é transparente na textura: sem isto ela tapa o olho de preto */ }); pinta(tex);
  const repouso = medeRepouso(ossos, m), regua = reguaPano(tecido === false ? 0 : tecido === true ? 2 : tecido);
  const todos = carne.geometry.index.array.slice(), clips = {}; // movimentos: false quando quem chama traz os dele (as partidas da arena)
  if (movs) { const [[H, D], [H2, D2]] = movs, so = c => Object.fromEntries(Object.entries(c).filter(([k]) => k.endsWith('_' + corpo)).map(([k, v]) => [k.slice(0, -2), v])); Object.assign(clips, clipes(H, D, so(H.clips), ossos), clipes({ ...H, clips: H2.clips }, D2, so(H2.clips), ossos)); }
  const mixer = new THREE.AnimationMixer(m), acoes = {}; let atual = '', vez = 0; const vento = { value: V() }, vel = V(), ant = V(), p = V();
  // vestido vale por blusa e saia: a parte de baixo some. Bota por baixo de calça comprida mostra só o que fica fora dela
  const emPe = x => new THREE.Matrix4().setPosition(repouso[nome(x.skeleton.bones[0])]).multiply(x.skeleton.boneInverses[0]); // a malha compactada só volta ao tamanho real pelos ossos
  function arruma() {
    const b = slots.bottom, c = slots.shoes, some = !!slots.top?.inteira; if (b) { b.fora = some; b.malhas.forEach(x => { x.visible = !some; }); }
    if (!c?.cano) return; let lim = Infinity; if (b && !some) { const q = new THREE.Box3(); b.malhas.forEach(x => q.union((x.geometry.boundingBox || (x.geometry.computeBoundingBox(), x.geometry.boundingBox)).clone().applyMatrix4(emPe(x)))); if (q.min.y < c.cano) lim = q.min.y + .035; }
    for (const x of c.malhas) { x.userData.todos ||= x.geometry; if (lim === Infinity) { x.geometry = x.userData.todos; continue; } const g = x.geometry = x.userData.todos.clone(), i = g.index.array, P = g.attributes.position, v = V(), E = emPe(x), y = new Float32Array(P.count); for (let k = 0; k < P.count; k++) y[k] = v.fromBufferAttribute(P, k).applyMatrix4(E).y; const o = []; for (let k = 0; k < i.length; k += 3) if (Math.min(y[i[k]], y[i[k + 1]], y[i[k + 2]]) < lim) o.push(i[k], i[k + 1], i[k + 2]); g.setIndex(o); desc.add(g); }
  }
  function pele_() { arruma(); const e = Object.values(slots).filter(s => !s.fora).map(s => s.esconde).filter(Boolean), idx = e.length ? todos.filter((_, i) => { const f = i / 6 | 0; return !e.some(b => b[f >> 3] >> (f & 7) & 1); }) : todos; carne.geometry.setIndex(new THREE.BufferAttribute(idx, 1)); m.position.y = Math.max(0, ...Object.values(slots).map(s => s.sola || 0)); }
  // salto: o pé desce e os dedos ficam no chão, por cima de qualquer movimento; desfaz antes de cada quadro
  const pes = ['Left', 'Right'].map(l => { const f = ossos[l + 'Foot'], t = ossos[l + 'ToeBase'], e = t.position; return { f, t, x: V(e.z, 0, -e.x).normalize(), qf: Q(), qt: Q() }; }), giro = Q(); let inclinado = 0;
  const desce = () => { if (inclinado) for (const p of pes) { p.f.quaternion.copy(p.qf); p.t.quaternion.copy(p.qt); } inclinado = 0; }, inclina = () => { desce(); inclinado = slots.shoes?.salto || 0; if (inclinado) for (const p of pes) { p.qf.copy(p.f.quaternion); p.qt.copy(p.t.quaternion); p.f.quaternion.multiply(giro.setFromAxisAngle(p.x, inclinado)); p.t.quaternion.premultiply(giro.invert()); } };
  const solta = s => { if (!slots[s]) return; slots[s].pano?.descartar(); slots[s].malhas.forEach(x => { x.removeFromParent(); x.skeleton.dispose(); }); delete slots[s]; };
  const self = {
    raiz, ossos, slots, clips, corpo, get anim() { return atual; }, altura: g.scene.userData.altura || 1.75,
    async pele(i) { pinta(await new THREE.TextureLoader().loadAsync(at(`assets/corpos/pele.${corpo}.${i}.webp`))); },
    // só baixa a peça escolhida; o resultado fica guardado para não baixar de novo
    async vestir(slot, url) {
      const n = ++vez; self[slot + '_'] = n; if (!url) { solta(slot); pele_(); return; }
      if (!cache.has(url)) cache.set(url, loader.loadAsync(url).catch(e => { cache.delete(url); throw e; })); const f = await cache.get(url); if (self[slot + '_'] !== n) return; solta(slot);
      const ud = f.scene.userData, malhas = []; f.scene.updateMatrixWorld(true); f.scene.traverse(o => { if (!o.isSkinnedMesh) return; const x = new THREE.SkinnedMesh(o.geometry, o.material); x.frustumCulled = false; x.name = o.name; x.castShadow = true; o.getWorldPosition(x.position); o.getWorldQuaternion(x.quaternion); o.getWorldScale(x.scale); m.add(x); x.updateMatrixWorld(true); x.bind(new THREE.Skeleton(o.skeleton.bones.map(b => ossos[nome(b)]), o.skeleton.boneInverses.map(b => b.clone())), new THREE.Matrix4()); if (!(ud.pano && tecido !== false && o.geometry.attributes._pano)) barra(x, slot); malhas.push(x); });
      const pano = ud.pano && tecido !== false && malhas[0]?.geometry.attributes._pano ? criarPano(malhas[0], ud.pano, ossos, repouso, corpo) : null;
      slots[slot] = { malhas, url, pano, sola: ud.sola || 0, salto: ud.salto || 0, cano: ud.cano || 0, inteira: !!ud.inteira, esconde: ud.esconde && Uint8Array.from(atob(ud.esconde), c => c.charCodeAt(0)) }; pele_();
    },
    tocar(k, fade = .3) { if (k === atual || !clips[k]) return; const a = acoes[k] ||= mixer.clipAction(clips[k]); a.reset().setEffectiveWeight(1).fadeIn(atual ? fade : 0).play(); if (atual) acoes[atual].fadeOut(fade); atual = k; },
    fixar(k, t) { mixer.stopAllAction(); const a = acoes[k] ||= mixer.clipAction(clips[k]); a.reset().setEffectiveWeight(1).play(); atual = k; desce(); mixer.setTime(0); a.time = clips[k].duration * t; mixer.update(0); inclina(); raiz.updateMatrixWorld(true); },
    get tecido() { return regua.nivel; }, set tecido(v) { regua.nivel = v; }, get tecidoMs() { return regua.ms; },
    balanco(v) { balanco = v; if (!v) vento.value.set(0, 0, 0); },
    // anima: outro misturador que mova estes ossos roda aqui dentro, entre desfazer e refazer o salto
    tick(dt, anima) { desce(); anima?.(dt); mixer.update(dt); inclina(); const ps = Object.values(slots).filter(s => s.pano && !s.fora); if (ps.length) { raiz.updateMatrixWorld(true); const t = performance.now(); for (const s of ps) s.pano.tick(dt, regua.nivel); if (regua.nivel) regua.conta(performance.now() - t, dt); } if (!balanco) return; raiz.updateMatrixWorld(true); ossos.Spine.getWorldPosition(p); raiz.worldToLocal(p); if (dt > 0 && ant.lengthSq()) { const a = ant.sub(p).multiplyScalar(1 / Math.max(dt, .008)); vel.addScaledVector(a, dt * 5).addScaledVector(vento.value, -dt * 90).multiplyScalar(Math.exp(-dt * 7)); vento.value.addScaledVector(vel, dt).clampLength(0, .012); } ant.copy(p); },
    descartar() { mixer.stopAllAction(); mixer.uncacheRoot(m); Object.keys(slots).forEach(solta); raiz.removeFromParent(); carne.material.map?.dispose(); desc.forEach(x => { x.map?.dispose(); x.dispose(); }); },
  };
  // balanço leve da barra: uma conta por ponto na placa de vídeo, só para fora do corpo; desliga com balanco(false)
  function barra(x, slot) {
    if (slot !== 'top') return; const y0 = x.geometry.boundingBox || (x.geometry.computeBoundingBox(), x.geometry.boundingBox), h = y0.max.y - y0.min.y; if (x.material.userData.vento) { x.material.userData.vento.value = vento.value; return; } const u = x.material.userData.vento = { value: vento.value }, lim = { value: new THREE.Vector2(y0.min.y, y0.min.y + h * .22) };
    x.material.onBeforeCompile = s => { s.uniforms.uVento = u; s.uniforms.uLim = lim; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uVento;uniform vec2 uLim;').replace('#include <project_vertex>', 'float kB=1.-smoothstep(uLim.x,uLim.y,position.y);transformed+=uVento*kB*max(0.,dot(normalize(uVento+1e-6),normalize(transformedNormal*normalMatrix)));\n#include <project_vertex>'); };
  }
  if (!solto) { self.tocar('idle'); mixer.update(0); } return self; // solto: quem chama cuida dos movimentos (o Club usa o misturador dele)
}
export const esvaziar = cache => { for (const p of cache.values()) p.then(f => f.scene.traverse(o => { if (o.isMesh) { o.geometry.dispose(); for (const t of Object.values(o.material)) if (t?.isTexture) t.dispose(); o.material.dispose(); } })).catch(() => {}); cache.clear(); };
