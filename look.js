// A roupa da NH Store no personagem do jogo: o corpo da loja vestido, pronto para a arena, o lobby e os resultados.
// O que a pessoa veste vem do banco (criador_visual): o próprio look sempre, o dos outros só de quem deixou aparecer.
// Quem usa um personagem do catálogo (personagens.js) aparece com ele, antes de qualquer roupa. Sem look salvo, ou se algo falhar, o jogo continua com o operador de sempre.
import * as THREE from 'three';
import { criarCorpo } from './loja/corpo.js?v=5';
import { arquivo } from './loja/arquivos.js?v=1';

export const HEIGHT = 1.78; // mesma altura dos operadores: a área de acerto não muda com a roupa
const BASIC = { top: 'camiseta-oversized-preta', bottom: 'calca-jeans-azul', shoes: 'tenis-branco' }; // parte que falta no look, como no Club
const nameOf = o => o.name.replace(/^mixamorig:?/, ''), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), nap = () => new Promise(ok => setTimeout(ok, 0));
const W = () => window.NHW, open = () => !!(window.NH_CONFIG?.loja && W()?.aff && W().user);

// ================= Quem veste o quê =================
const KEEP = 'nh_look', AGAIN = 20_000; let mine = null, minePromise = null, mineAt = -1e9; const known = new Map(), subs = new Set();
export const persona = (code, body = 'm') => ({ persona: code, body, key: 'look|p|' + code });
const clean = v => { if (v?.persona && /^[a-z]{2,24}$/.test(v.persona) && /^[mf]$/.test(v.body)) return persona(v.persona, v.body); if (!v || !/^[mf]$/.test(v.body) || !Array.isArray(v.pieces)) return null; const wear = {}; for (const s in BASIC) { const p = v.pieces.find(x => x.slot === s); wear[s] = p?.models?.[v.body] || `assets/pecas/${BASIC[s]}.${v.body}.glb`; }
  const skin = Math.max(0, Math.min(4, v.skin | 0)); return { body: v.body, skin, wear, key: ['look', v.body, skin, ...Object.values(wear)].join('|') }; };
const askDb = async nick => clean(await W().aff('criador_visual', { p_nick: nick }));
const me = () => open() ? W().info?.nick || null : null;
export const current = () => { const n = me(); return n && mine?.nick === n ? mine.look : null; };
try { const k = JSON.parse(localStorage.getItem(KEEP)); if (k?.look?.key && (k.look.wear || k.look.persona)) mine = k; } catch (e) {}
// O look da própria pessoa. Responde na hora com o último conhecido e confere no banco no máximo a cada 20 s.
export function own(force) {
  const n = me(); if (!n) return Promise.resolve(null); if (mine?.nick === n && !force && performance.now() - mineAt < AGAIN) return Promise.resolve(mine.look); if (minePromise) return minePromise;
  return minePromise = askDb(n).then(look => { const was = current()?.key; mine = { nick: n, look }; mineAt = performance.now(); try { look ? localStorage.setItem(KEEP, JSON.stringify(mine)) : localStorage.removeItem(KEEP); } catch (e) {} if (was !== look?.key) for (const f of subs) f(look); return look; },
    e => { console.warn('look', e); return current(); }).finally(() => { minePromise = null; });
}
export const onChange = f => subs.add(f);
// O look de outra pessoa da partida: undefined enquanto não se sabe, null para quem não tem ou não deixou aparecer
export const of = nick => known.get(nick)?.look;
let busy = 0; const line = [];
export function ask(nick) {
  if (!open() || !nick || nick === me()) return; const k = known.get(nick), now = performance.now(); if (k && (k.wait || now - k.at < AGAIN)) return;
  known.set(nick, { look: k?.look, wait: true }); line.push(nick); pump();
}
function pump() { while (busy < 4 && line.length) { const n = line.shift(); busy++; askDb(n).catch(e => { console.warn('look de outro jogador', e); return null; }).then(look => { known.set(n, { look, at: performance.now() }); busy--; pump(); }); } }
export const settle = async ms => { const end = performance.now() + ms; while ((busy || line.length) && performance.now() < end) await new Promise(ok => setTimeout(ok, 40)); };

// ================= Dedos =================
// O esqueleto da loja termina no punho. Aqui entram os 15 ossos de cada mão (tools/loja/maos.mjs), com os mesmos nomes dos operadores: a conta que fecha a mão na arma é a mesma.
const hands = {};
const handFile = s => hands[s] ||= fetch(new URL(`./loja/assets/corpos/maos.${s}.bin`, import.meta.url)).then(async r => { if (!r.ok) throw Error('mãos'); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); return { ...h, id: new Uint16Array(b.slice(4 + n, 4 + n + h.n * 2)), q: new Uint8Array(b, 4 + n + h.n * 2) }; }).catch(e => { delete hands[s]; throw e; });
function addFingers(flesh, bones, F) {
  const g = flesh.geometry, P = g.attributes.position; if (P.count !== F.vertices) throw Error('mãos de outro corpo');
  const sk = flesh.skeleton, all = sk.bones.slice(), inv = sk.boneInverses.map(m => m.clone()), first = all.length, prefix = bones.LeftHand.name.replace(/LeftHand$/, '');
  ['Left', 'Right'].forEach((h, s) => { const hand = bones[h + 'Hand'], i = all.indexOf(hand); // tudo sem giro no descanso: basta a diferença entre as posições
    F.dedos.forEach((d, f) => { let up = hand; for (let k = 0; k < 3; k++) { const b = new THREE.Bone(), at = V(...F.juntas[s * 15 + f * 3 + k]); b.name = prefix + h + 'Hand' + d + (k + 1); up.updateWorldMatrix(true, false); b.position.copy(up.worldToLocal(at.clone())); up.add(b); b.updateWorldMatrix(false, false);
      bones[h + 'Hand' + d + (k + 1)] = b; all.push(b); inv.push(b.matrixWorld.clone().invert().multiply(hand.matrixWorld).multiply(sk.boneInverses[i])); up = b; } }); });
  const J = g.attributes.skinIndex, Wt = g.attributes.skinWeight, j = new Uint8Array(P.count * 4), w = new Float32Array(P.count * 4); for (let i = 0; i < P.count; i++) for (let k = 0; k < 4; k++) { j[i * 4 + k] = J.getComponent(i, k); w[i * 4 + k] = Wt.getComponent(i, k); }
  const H = { L: all.indexOf(bones.LeftHand), R: all.indexOf(bones.RightHand) };
  for (let n = 0; n < F.n; n++) { const i = F.id[n], q = F.q.subarray(n * 8, n * 8 + 8), side = Math.max(...q.subarray(0, 4)) > 15 ? 'R' : 'L'; for (let k = 0; k < 4; k++) { j[i * 4 + k] = q[k] ? first + q[k] - 1 : H[side]; w[i * 4 + k] = q[4 + k] / 255; } }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(j, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); const old = flesh.skeleton; flesh.bind(new THREE.Skeleton(all, inv), flesh.bindMatrix); old.dispose();
}

// ================= Corpo vestido =================
// Devolve { scene, bones, clips, sex, scale, y0, drop() }: um molde, para ser copiado com SkeletonUtils.clone. clips: caminhada da loja, só quando pedida.
const wardrobe = new Map();
export async function dress(look, { walk = false } = {}) {
  if (look.persona) return figure(look);
  const c = await criarCorpo({ corpo: look.body, pele: look.skin, tecido: false, balanco: false, solto: true, movimentos: walk, cache: wardrobe });
  try {
    const F = await handFile(look.body); c.raiz.updateMatrixWorld(true); let flesh; c.raiz.traverse(o => { if (o.isMesh && /^corpo/.test(o.name)) flesh = o; }); addFingers(flesh, c.ossos, F);
    await Promise.all(Object.entries(look.wear).map(async ([slot, p]) => c.vestir(slot, await arquivo(p)).catch(e => console.warn('peça do look', slot, e))));
    for (const s of Object.values(c.slots)) for (const m of s.malhas) if (s.fora) m.removeFromParent(); // calça por baixo de vestido não precisa nem existir
    const lift = Math.max(0, ...Object.values(c.slots).map(s => s.sola || 0)), heel = c.slots.shoes?.salto || 0, scale = HEIGHT / (c.altura + lift);
    if (heel) for (const h of ['Left', 'Right']) { const [qf, qt] = tip(c.ossos[h + 'ToeBase'].position, heel); c.ossos[h + 'Foot'].quaternion.multiply(qf); c.ossos[h + 'ToeBase'].quaternion.premultiply(qt); } // o pé do salto já faz parte do descanso
    if (walk) { // telas do menu: ombros baixos na pose parada e pele e tecido sem estourar com as luzes feitas para os uniformes escuros
      for (const [h, g] of [['Left', -1], ['Right', 1]]) c.ossos[h + 'Shoulder'].quaternion.premultiply(Q().setFromAxisAngle(V(0, 0, 1), g * .26)); const seen = new Set();
      c.raiz.traverse(o => { if (o.isMesh && o.material.color && !/^eyes/.test(o.name) && !seen.has(o.material)) { seen.add(o.material); const m = o.material; m.userData.cor ||= m.color.clone(); m.color.copy(m.userData.cor).multiplyScalar(/^corpo/.test(o.name) ? [.58, .64, .78, .95, 1][look.skin] : .72); } }); }
    c.raiz.traverse(o => { if (o.isMesh) { o.frustumCulled = false; if (o.material.envMapIntensity != null) o.material.envMapIntensity = .6; } }); c.raiz.updateMatrixWorld(true);
    return { scene: c.raiz, bones: c.ossos, sex: look.body, heel, scale, height: c.altura, clips: walk ? [c.clips.walk].filter(Boolean).map(k => { const n = heeled(k, c.ossos, heel); n.name = 'Walking'; return n; }) : [], drop: () => c.descartar() };
  } catch (e) { c.descartar(); throw e; }
}
// De longe, a textura cortada em milhares de ilhas vira um salpicado de cores vizinhas. Quando um ponto da tela cobre vários da textura, entra a cor média guardada em cada vértice (_tint, de montar.mjs).
function farColor(m) {
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 _tint; varying vec3 vTint;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = mix(_tint.rgb / 12.92, pow((_tint.rgb + .055) / 1.055, vec3(2.4)), step(.04045, _tint.rgb));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;').replace('#include <map_fragment>', `float nhFar = 0.;
#ifdef USE_MAP
  { vec2 nhA = dFdx(vMapUv), nhB = dFdy(vMapUv); nhFar = smoothstep(1., 2.6, .5 * log2(max(max(dot(nhA, nhA), dot(nhB, nhB)) * float(textureSize(map, 0).x * textureSize(map, 0).x), 1e-6))); }
#endif
#include <map_fragment>
diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * vTint, nhFar);`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, nhFar));');
  };
}
// Personagem do catálogo: já vem vestido e com os movimentos no arquivo (tools/personagens/montar.mjs)
async function figure(look) {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js'), import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js')]);
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(new URL(`./models/chars/${look.persona}.glb?v=1`, import.meta.url).href), m = g.scene; m.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(m), scale = HEIGHT / (b.max.y - b.min.y);
  m.traverse(o => { if (!o.isMesh) return; o.frustumCulled = false; o.material.envMapIntensity = .6; if (o.geometry.attributes._tint) farColor(o.material); if (o.boundingBox) o.boundingSphere = o.boundingBox.getBoundingSphere(new THREE.Sphere()); });
  for (const c of g.animations) if (!/death/i.test(c.name)) for (const t of c.tracks) if (/hips\.position$/i.test(t.name)) for (let v = t.values, i = 3; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; } // a animação fica no lugar
  return { scene: m, sex: look.body, heel: 0, scale, y0: -b.min.y * scale, height: b.max.y - b.min.y, clips: g.animations, anims: g.animations, drop() { m.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); for (const v of Object.values(o.material)) if (v?.isTexture) { v.dispose(); v.image?.close?.(); } o.material.dispose(); }); } };
}
const tip = (toe, a) => { const q = Q().setFromAxisAngle(V(toe.z, 0, -toe.x).normalize(), a); return [q, q.clone().invert()]; }; // mesma conta de inclina() em loja/corpo.js
function heeled(clip, bones, a) { // salto: o pé desce e os dedos ficam no chão, em qualquer movimento
  const c = clip.clone(); if (!a) return c; const q = Q(); for (const h of ['Left', 'Right']) { const [qf, qt] = tip(bones[h + 'ToeBase'].position, a); for (const [b, f] of [[h + 'Foot', () => q.multiply(qf)], [h + 'ToeBase', () => q.premultiply(qt)]]) { const t = c.tracks.find(t => t.name === bones[b].name + '.quaternion'); if (t) for (let i = 0; i < t.values.length; i += 4) { q.fromArray(t.values, i); f(); q.toArray(t.values, i); } } } return c;
}

// ================= Movimentos da partida =================
// Os movimentos são os dos operadores. Giro no mundo = giro do operador desde o descanso × ajuste entre as poses de descanso dos dois.
const CHAIN = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...['Left', 'Right'].flatMap(h => ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase'].map(b => h + b))];
const NEXT = { Arm: 'ForeArm', ForeArm: 'Hand', Hand: null, UpLeg: 'Leg', Leg: 'Foot' }, FPS = 20, SKIP = /^prone_crawl/; const baked = new Map();
/** from: { scene, anims } do operador que empresta os movimentos (cópia própria, pode ser mexida). calm: no meio da partida, uma parte por vez. */
export async function moves(body, from, calm) {
  if (body.anims) return body.anims; const id = body.sex; if (!baked.has(id)) baked.set(id, bake(body, from, calm).catch(e => { baked.delete(id); throw e; })); return (await baked.get(id)).map(c => heeled(c, body.bones, body.heel));
}
async function bake(body, { scene, anims }, calm) {
  const src = {}, root = new THREE.Group(); root.add(scene); root.updateMatrixWorld(true); scene.traverse(o => { if (o.isBone) src[nameOf(o)] = o; }); const T = body.bones, at = o => o.getWorldPosition(V());
  // descanso do corpo da loja: ossos sem giro; as posições locais dão as direções mesmo com o pé já inclinado
  const B = CHAIN.filter(b => src[b] && T[b]), rest = {}, fix = {}; for (const b of B) rest[b] = src[b].getWorldQuaternion(Q()).invert();
  for (const b of B) { const h = b.match(/^(Left|Right)/)?.[0] || '', k = b.slice(h.length), from = k === 'Hand' ? h + 'ForeArm' : b, n = h && NEXT[from.slice(h.length)]; fix[b] = n ? Q().setFromUnitVectors(T[h + n].position.clone().normalize(), at(src[h + n]).sub(at(src[from])).normalize()) : Q(); }
  const leg = (S, real) => real ? at(S.LeftUpLeg).distanceTo(at(S.LeftLeg)) + at(S.LeftLeg).distanceTo(at(S.LeftFoot)) : T.LeftLeg.position.length() + T.LeftFoot.position.length(), k = leg(T) / leg(src, true), h0 = at(src.Hips), hip = T.Hips.position.clone(), out = [];
  const list = anims.filter(c => !SKIP.test(c.name.toLowerCase())), woman = list.some(c => /^walking_woman$/i.test(c.name)) && body.sex === 'f';
  for (const c of list) { const nm = c.name.toLowerCase(); if (woman ? nm === 'walking' : nm === 'walking_woman') continue;
    const mixer = new THREE.AnimationMixer(scene), N = Math.max(2, Math.round(c.duration * (/^(prone_idle|squat)/.test(nm) ? 8 : FPS)) + 1), times = new Float32Array(N), pos = new Float32Array(N * 3), rot = B.map(() => new Float32Array(N * 4)), world = {}, p = V(); mixer.clipAction(c).play();
    for (let f = 0; f < N; f++) { const t = times[f] = c.duration * f / (N - 1); mixer.setTime(Math.min(t, c.duration - 1e-4)); scene.updateMatrixWorld(true);
      src.Hips.getWorldPosition(p).sub(h0).multiplyScalar(k).add(hip).toArray(pos, f * 3);
      B.forEach((b, i) => { const q = src[b].getWorldQuaternion(Q()).multiply(rest[b]).multiply(fix[b]); world[b] = q; const up = nameOf(T[b].parent), l = world[up] && b !== 'Hips' ? world[up].clone().invert().multiply(q) : q.clone(), r = rot[i], j = f * 4; if (f && r[j - 4] * l.x + r[j - 3] * l.y + r[j - 2] * l.z + r[j - 1] * l.w < 0) l.set(-l.x, -l.y, -l.z, -l.w); l.toArray(r, j); }); }
    mixer.stopAllAction(); mixer.uncacheRoot(scene);
    out.push(new THREE.AnimationClip(woman && nm === 'walking_woman' ? 'Walking' : c.name, c.duration, [new THREE.VectorKeyframeTrack(T.Hips.name + '.position', times, pos), ...B.map((b, i) => new THREE.QuaternionKeyframeTrack(T[b].name + '.quaternion', times, rot[i]))])); if (calm) await nap(); }
  return out;
}
