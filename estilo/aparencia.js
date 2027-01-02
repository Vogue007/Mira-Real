// Aparência sobre o corpo comum da NH Store: cortes, barbas, cores, tatuagens e danças. Recebe o objeto de criarCorpo e não muda o arquivo dele.
// As tatuagens são carimbadas na pele, medidas na pose de descanso: acompanham o movimento e somem sozinhas onde a roupa esconde a pele.
import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js';
import { CORTES, BARBAS, CORES, DESENHOS, LUGARES, DANCAS, MAX_TATS } from './catalogo.js?v=1';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), at = p => new URL(p, import.meta.url).href, V = (...a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion(), nome = o => o.name.replace(/^mixamorig:?/, '');
const guarda = new Map(), uma = (k, f) => { if (!guarda.has(k)) guarda.set(k, f().catch(e => { guarda.delete(k); throw e; })); return guarda.get(k); };
const imagem = (p, cor) => uma(p, async () => { const t = await new THREE.TextureLoader().loadAsync(at(p)); t.flipY = false; if (cor) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }), modelo = p => uma(p, async () => (await loader.loadAsync(at(p))).scene);
const cor = k => new THREE.Color((CORES[k] || CORES.castanho)[1]);

// ---------- fios em camadas: raspados, degradês e barbas ----------
let fio; function fios() { // um ponto por fio; o brilho do ponto diz até que camada ele chega
  if (fio) return fio; const n = 256, c = Object.assign(document.createElement('canvas'), { width: n, height: n }), x = c.getContext('2d'), im = x.createImageData(n, n), d = new Uint8Array(n * n); let s = 9; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) { const px = r() * n, py = r() * n, h = 90 + r() * 165, R = 2.3 + r() * 1.2; for (let j = -4; j <= 4; j++) for (let k = -4; k <= 4; k++) { const a = (Math.floor(px) + k + n) % n, b = (Math.floor(py) + j + n) % n, q = Math.hypot(k + Math.floor(px) - px, j + Math.floor(py) - py) / R; if (q < 1) d[b * n + a] = Math.max(d[b * n + a], h * (1 - q * q)); } }
  for (let i = 0; i < n * n; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = d[i]; im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0); fio = new THREE.CanvasTexture(c); fio.wrapS = fio.wrapT = THREE.RepeatWrapping; fio.anisotropy = 4; return fio;
}
async function rente(corpo, op, tom, barba, camadas) {
  const [g, mapa] = await Promise.all([modelo(`assets/cabelo/cabeca.${corpo.corpo}.glb`), imagem(`assets/cabelo/cabeca.${corpo.corpo}.webp`)]); let src; g.traverse(o => { if (o.isMesh) src = o.geometry; });
  const mm = Math.max(op.topo || 0, op.lado || 0, (op.mm || 0) + (op.queixo || 0)), n = Math.max(3, Math.min(camadas, Math.round(3 + mm * 1.1))), geo = new THREE.InstancedBufferGeometry(); geo.index = src.index; for (const k of ['position', 'normal', 'uv', '_fio']) geo.setAttribute(k, src.attributes[k]); geo.instanceCount = n; geo.setAttribute('aCamada', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i / (n - 1)), 1));
  const u = { uMapa: { value: mapa }, uFio: { value: fios() }, uA: { value: barba ? new THREE.Vector4(op.mm / 1000, (op.queixo || 0) / 1000, op.cheio, op.bigode ? 1 : 0) : new THREE.Vector4(op.lado / 1000, op.topo / 1000, op.de, op.ate) }, uB: { value: new THREE.Vector4(op.some ?? -1, op.faixa || 0, op.cacho || 0, barba ? op.campo : 0) } };
  const m = new THREE.MeshStandardMaterial({ color: tom, roughness: .62, metalness: 0, transparent: true, depthWrite: false }); m.customProgramCacheKey = () => 'nh-rente';
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute float aCamada;attribute vec4 _fio;uniform vec4 uA,uB;varying vec2 vU,vF;varying vec3 vP;varying float vC;`).replace('#include <begin_vertex>', `vU=uv;vC=aCamada;vP=position;vF=uB.w>.5?_fio.zw:_fio.xy;float mm_;
if(uB.w>.5)mm_=uA.x+uA.y*smoothstep(.0,-.07,position.y)*smoothstep(.03,.07,position.z);else{mm_=mix(uA.x,uA.y,smoothstep(uA.z,uA.w,position.y));if(uB.y>0.)mm_=mix(uA.y*(.7+.3*smoothstep(-.02,.1,position.y)),uA.x,smoothstep(uB.y*.75,uB.y,abs(position.x)));}
vec3 dir_=normalize(normal+vec3(0.,uB.w>.5?-.55:(uB.y>0.?.9:.0),uB.w>.5?.1:0.));vec3 transformed=position+dir_*(mm_*aCamada+.0004);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uMapa,uFio;uniform vec4 uA,uB;varying vec2 vU,vF;varying vec3 vP;varying float vC;`).replace('#include <color_fragment>', `#include <color_fragment>
vec3 mp=(texture2D(uMapa,vU).rgb-.5)*.04;float d=uB.w<.5?mp.r:uB.w<1.5?mp.g:mp.b;if(uA.w>.5&&uB.w>.5)d=min(d,vP.y+.036);
vec2 f=vF*${barba ? '17.' : '15.'};if(uB.z>.5)f=vF*7.+.05*vec2(sin(vC*9.+vP.x*160.),cos(vC*8.+vP.y*150.));
float h=texture2D(uFio,f).r,borda=smoothstep(-.0004,uB.w>.5?.0035:.0022,d),a=uB.z>.5?smoothstep(vC*.85,vC*.85+.16,h+.12):smoothstep(vC*.92,vC*.92+.2,h+.05);
float cheio=uB.w>.5?uA.z:1.;if(uB.x>=0.)cheio*=smoothstep(uB.x-.045,uB.x+.03,vP.y);if(uB.y>0.)cheio*=mix(1.,.5,smoothstep(uB.y*.8,uB.y,abs(vP.x)));
if(vC<.01)a=.72;a*=borda*cheio;a*=mix(1.,smoothstep(0.,.006,d),vC);if(a<.02)discard;
diffuseColor.rgb*=mix(.45,1.5,vC)*(.45+1.1*h);diffuseColor.a=a;`); };
  const malha = new THREE.Mesh(geo, m); malha.frustumCulled = false; malha.renderOrder = barba ? 2 : 1; malha.name = barba ? 'nh_barba' : 'nh_corte'; malha.userData.solta = () => { geo.dispose(); m.dispose(); }; return malha;
}
async function malhado(corpo, arq, tom) {
  const [g, t] = await Promise.all([modelo(`assets/cabelo/${arq}.${corpo.corpo}.glb`), imagem(`assets/cabelo/${arq}.webp`, true)]), r = g.clone(true), m = new THREE.MeshStandardMaterial({ map: t, color: tom.clone().multiplyScalar(1.5).addScalar(.004), roughness: .5, alphaTest: .42, side: THREE.DoubleSide });
  m.alphaToCoverage = true; m.customProgramCacheKey = () => 'nh-cabelo'; m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{float l=dot(texture2D(map,vMapUv).rgb,vec3(.333));diffuseColor.rgb*=.4+2.1*l*l;}').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(1.05-.75*texture2D(map,vMapUv).g,.5,.95);'); };
  r.traverse(o => { if (o.isMesh) { o.material = m; o.castShadow = true; o.frustumCulled = false; } }); r.name = 'nh_corte'; r.userData.solta = () => m.dispose(); return r;
}

// ---------- tatuagens ----------
function tinta(corpo) {
  let pele; corpo.raiz.traverse(o => { if (o.isSkinnedMesh && /^corpo/.test(o.name)) pele = o; }); if (!pele) throw Error('corpo sem pele'); const ud = pele.material.userData; if (ud.tinta) return ud.tinta;
  const S = pele.skeleton, J = {}; S.bones.forEach((b, i) => { J[nome(b)] = V().setFromMatrixPosition(S.boneInverses[i].clone().invert()); }); const real = corpo.ossos.LeftForeArm.position.length(), esc = real / J.LeftForeArm.distanceTo(J.LeftArm), vs = () => Array.from({ length: MAX_TATS }, () => new THREE.Vector4());
  const u = { uTat: { value: null }, uTN: { value: 0 }, uTO: { value: vs() }, uTA: { value: vs() }, uTR: { value: vs() }, uTP: { value: vs() }, uTL: { value: vs() } }; // origem+escala, eixo+raio, frente+giro em volta, tamanho/altura/giro/desenho, limites+faixa
  const antes = pele.material.onBeforeCompile; pele.material.customProgramCacheKey = () => 'nh-pele-tinta'; pele.material.onBeforeCompile = (s, r) => { antes?.call(pele.material, s, r); Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTat=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
#define NT ${MAX_TATS}
varying vec3 vTat;uniform sampler2D uTat;uniform int uTN;uniform vec4 uTO[NT],uTA[NT],uTR[NT],uTP[NT],uTL[NT];`).replace('#include <map_fragment>', `#include <map_fragment>
float passo=length(fwidth(vTat));for(int i=0;i<NT;i++){if(i>=uTN)break;vec3 q=(vTat-uTO[i].xyz)*uTO[i].w;float t=dot(q,uTA[i].xyz);if(t<uTL[i].x||t>uTL[i].y)continue;vec3 r=q-uTA[i].xyz*t;float R=length(r);if(R>uTA[i].w*2.)continue;
vec3 lado=cross(uTA[i].xyz,uTR[i].xyz);float fi=atan(dot(r,lado),dot(r,uTR[i].xyz))-uTR[i].w;fi=mod(fi+PI,2.*PI)-PI;vec2 p;bool fx=uTL[i].z>.5;
if(fx){p=vec2(fract(fi/(2.*PI)*uTL[i].w),.5-(t-uTP[i].y)/uTP[i].x);p.y=1.-p.y;}else{vec2 d=vec2(-fi*mix(uTA[i].w,R,.5),t-uTP[i].y);float c=cos(uTP[i].z),s=sin(uTP[i].z);d=mat2(c,-s,s,c)*d;p=d/uTP[i].x+.5;}
if(p.x<0.||p.x>1.||p.y<0.||p.y>1.)continue;float n=uTP[i].w;vec2 cel=vec2(mod(n,5.),floor(n/5.)),uvT=(cel+clamp(p,.004,.996))/5.;float lod=max(0.,log2(passo*uTO[i].w*.34*400./uTP[i].x));vec4 k=textureLod(uTat,uvT,min(lod,4.));
vec3 tin=mix(k.rgb,k.rgb*diffuseColor.rgb*2.2,.35)+.012;diffuseColor.rgb=mix(diffuseColor.rgb,tin,min(1.,k.a*1.08)*.93);}`); }; pele.material.needsUpdate = true;
  return ud.tinta = { J, esc, u };
}
async function tatuar(corpo, tats) {
  const T = tinta(corpo), l = tats.filter(t => DESENHOS[t.id] && LUGARES[t.place]).slice(0, MAX_TATS); if (l.length) T.u.uTat.value = await imagem('assets/desenhos.webp', true);
  l.forEach((t, i) => { const D = DESENHOS[t.id], P = LUGARES[t.place], a = T.J[P.de], eixo = T.J[P.ate].clone().sub(a).normalize(), frente = V(...P.lado); frente.addScaledVector(eixo, -frente.dot(eixo)).normalize(); const tam = P.tam * (t.scale || 1), rep = D.faixa ? Math.max(1, Math.round(2 * Math.PI * P.raio / tam)) : 1, cima = eixo.y > 0 ? Math.PI : 0;
    T.u.uTO.value[i].set(a.x, a.y, a.z, T.esc); T.u.uTA.value[i].set(eixo.x, eixo.y, eixo.z, P.raio); T.u.uTR.value[i].set(frente.x, frente.y, frente.z, (t.around || 0) * Math.PI / 180); T.u.uTP.value[i].set(D.faixa ? tam * .8 : tam, P.meio + (t.along || 0) * (P.t[1] - P.t[0]) / 2, (t.turn || 0) * Math.PI / 180 + cima, D.n); T.u.uTL.value[i].set(P.t[0], P.t[1], D.faixa ? 1 : 0, rep); });
  T.u.uTN.value = l.length;
}

// ---------- danças ----------
const PROX = { Arm: 'ForeArm', ForeArm: 'Hand', UpLeg: 'Leg', Leg: 'Foot' }, bin = p => uma(p, async () => { const r = await fetch(at(p)); if (!r.ok) throw Error('movimentos'); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true); return [JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), new Int16Array(b, 4 + n)]; });
// acrescenta as danças da NH Dance aos movimentos do corpo; só vale chamar com ele na pose inicial ou andando, a conta usa o descanso
export async function comDancas(corpo) {
  if (corpo.clips.samba) return corpo; const [[H], [h2, D]] = await Promise.all([bin('../club/assets/movimentos.bin'), bin('assets/dancas.bin')]), O = H.bones.map(b => corpo.ossos[b]), W = O.length * 4 + 3, pai = O.map(b => H.bones.indexOf(nome(b.parent))), J = {};
  let pele; corpo.raiz.traverse(o => { if (o.isSkinnedMesh && /^corpo/.test(o.name)) pele = o; }); pele.skeleton.bones.forEach((b, i) => { J[nome(b)] = V().setFromMatrixPosition(pele.skeleton.boneInverses[i].clone().invert()); });
  const perna = corpo.ossos.LeftLeg.position.length() + corpo.ossos.LeftFoot.position.length(), desc = corpo.clips.idle.tracks[0], h0 = V(0, J.Hips.y, 0); { const e = corpo.ossos.LeftLeg.position.length() / J.LeftLeg.distanceTo(J.LeftUpLeg), pe = Math.min(J.LeftFoot.y, J.RightFoot.y); h0.y = (J.Hips.y - pe) * e + (corpo.ossos.Hips.userData.pe ??= .078); } // altura do tornozelo ao chão
  const base = H.bones.map((b, i) => { const k = PROX[b.replace(/^(Left|Right)/, '')]; return k ? Q().setFromUnitVectors(J[b.match(/^(Left|Right)/)[0] + k].clone().sub(J[b]).normalize(), V(...H.dirs[i])) : Q(); });
  for (const [n, [o, N]] of Object.entries(h2.clips)) { const M = N + 1, t = new Float32Array(M), p = new Float32Array(M * 3), r = O.map(() => new Float32Array(M * 4)), now = O.map(Q), q = Q();
    for (let f = 0; f < M; f++) { let c = o + (f % N) * W; t[f] = f / H.fps; p.set([D[c++] / 16000 * perna, h0.y + (D[c++] / 16000 - H.hip) * perna, D[c++] / 16000 * perna], f * 3); O.forEach((b, i) => { now[i].set(D[c++], D[c++], D[c++], D[c++]).normalize().multiply(base[i]); q.copy(now[i]); if (pai[i] >= 0) q.premultiply(now[pai[i]].clone().invert()); const k = f * 4 - 4; if (f && r[i][k] * q.x + r[i][k + 1] * q.y + r[i][k + 2] * q.z + r[i][k + 3] * q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); q.toArray(r[i], f * 4); }); }
    corpo.clips[n] = new THREE.AnimationClip(n, N / H.fps, [new THREE.VectorKeyframeTrack(O[0].name + '.position', t, p), ...O.map((b, i) => new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', t, r[i]))]); }
  return corpo;
}

// aplicar o visual: { hair, hairColor, beard, beardColor, tats: [{ id, place, scale, along, around, turn }] }. Só refaz o que mudou.
export async function aparencia(corpo, v, { leve = false } = {}) {
  const A = corpo.visual_ ||= { n: 0 }, n = ++A.n, head = corpo.ossos.Head, camadas = leve ? 9 : 22, tc = cor(v.hairColor || 'castanho'), tb = cor(v.beardColor || v.hairColor || 'castanho'); if (!A.original) { A.original = []; corpo.raiz.traverse(o => { if (o.isMesh && /^hair/.test(o.name)) A.original.push(o);  if (o.isMesh && /^eyes/.test(o.name) && !o.material.alphaTest) { o.material.alphaTest = .5; o.material.needsUpdate = true; } /* a córnea do modelo é transparente na imagem; sem isto ela tampa o olho de preto */ }); const d = corpo.descartar; corpo.descartar = () => { A.n = 1e9; for (const k of ['hair', 'beard']) A[k]?.userData.solta(); d(); }; }
  const troca = async (slot, chave, faz) => { if (A[slot + 'K'] === chave) return; const m = await faz(); if (A.n !== n) { m?.userData.solta(); return; } if (A[slot]) { A[slot].removeFromParent(); A[slot].userData.solta(); } A[slot] = m; A[slot + 'K'] = chave; if (m) head.add(m); if (slot === 'hair') A.original.forEach(o => { o.visible = !m; }); };
  const C = CORTES[v.hair], B = BARBAS[v.beard];
  await Promise.all([troca('hair', C ? v.hair + v.hairColor : '', async () => !C ? null : C.malha ? malhado(corpo, C.malha, tc) : rente(corpo, C.rente, tc, false, camadas)), troca('beard', B ? v.beard + (v.beardColor || v.hairColor) : '', async () => B ? rente(corpo, B, tb, true, camadas) : null), (v.tats?.length || A.tatuado) && (A.tatuado = true, tatuar(corpo, v.tats || []))]);
  if (!C) A.original.forEach(o => { if (v.hairColor) { o.userData.cor ||= o.material.color.clone(); } });
  return corpo;
}
export const esvaziarAparencia = () => { for (const p of guarda.values()) p.then(x => { if (x?.isTexture) x.dispose(); else x?.traverse?.(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }).catch(() => {}); guarda.clear(); fio?.dispose(); fio = null; };
export { CORTES, BARBAS, CORES, DESENHOS, LUGARES, DANCAS, MAX_TATS };
