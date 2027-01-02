// Personagem do catálogo: recebe o modelo com esqueleto (Meshy, modelo mixamo) e devolve no padrão dos operadores de models/chars:
// pose de descanso de pé, pés no chão e os mesmos movimentos (andar, correr, agachar, deitar, cair, pular, deslizar), já no arquivo.
// Uso: node montar.mjs PASTA_COM_ESQUELETO PASTA_DOS_ORIGINAIS PASTA_DO_SITE [código...]   (precisa de three, sharp, meshoptimizer e @gltf-transform/*)
import fs from 'node:fs'; import path from 'node:path'; import * as THREE from 'three'; import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, prune, dedup, resample } from '@gltf-transform/functions'; import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
const [, , DE, ORIG, SITE, ...so] = process.argv, LISTA = JSON.parse(fs.readFileSync(new URL('./lista.json', import.meta.url))), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]); const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const nome = n => n.replace(/^mixamorig:?/, ''), LADOS = ['Left', 'Right'];
const TODOS = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...LADOS.flatMap(h => ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase'].map(b => h + b))], FILHO = { Arm: 'ForeArm', ForeArm: 'Hand', UpLeg: 'Leg', Leg: 'Foot' };
const FPS = 20, FORA = /^prone_crawl/;

// árvore do three a partir dos nós do arquivo, com os nomes sem prefixo
function arvore(doc) {
  const raiz = new THREE.Group(), de = new Map(), B = {}; const faz = (n, pai) => { const o = new THREE.Object3D(); o.position.fromArray(n.getTranslation()); o.quaternion.fromArray(n.getRotation()); o.scale.fromArray(n.getScale()); o.name = nome(n.getName()); pai.add(o); de.set(n, o); B[o.name] ||= o; n.listChildren().forEach(c => faz(c, o)); };
  doc.getRoot().listScenes()[0].listChildren().forEach(n => faz(n, raiz)); raiz.updateMatrixWorld(true); return { raiz, B, de };
}
const clipes = (doc, de) => doc.getRoot().listAnimations().map(a => { const t = []; for (const c of a.listChannels()) { const s = c.getSampler(), o = de.get(c.getTargetNode()), p = c.getTargetPath(); if (!o) continue; const ti = Float32Array.from(s.getInput().getArray()), out = s.getOutput(), N = out.getCount(), k = out.getElementSize(), v = new Float32Array(N * k), e = []; for (let i = 0; i < N; i++) { out.getElement(i, e); for (let j = 0; j < k; j++) v[i * k + j] = e[j]; }
  t.push(p === 'rotation' ? new THREE.QuaternionKeyframeTrack(o.uuid + '.quaternion', ti, v) : new THREE.VectorKeyframeTrack(o.uuid + (p === 'scale' ? '.scale' : '.position'), ti, v)); } return new THREE.AnimationClip(a.getName(), -1, t); });
const pos = o => o.getWorldPosition(V()), giro = o => o.getWorldQuaternion(Q());
const poe = (o, q) => { o.parent.updateWorldMatrix(true, false); o.quaternion.copy(giro(o.parent).invert().multiply(q)); o.updateMatrixWorld(true); };

// O esqueleto pode vir sem os dedos do pé (sandália) ou sem algum dedo da mão (mão fechada numa peça só). Entram ossos sem peso em nenhum vértice,
// porque o Club e a City esperam o pé completo e a pose com a arma (lobby-pose.js) mede a palma pelos dedos.
function completa(d) {
  const sk = d.getRoot().listSkins()[0], de = n => sk.listJoints().find(j => nome(j.getName()) === n), m = n => new THREE.Matrix4().fromArray(n.getWorldMatrix()), pos = n => V().setFromMatrixPosition(m(n));
  const osso = (pai, final, p) => { const n = d.createNode(pai.getName().replace(nome(pai.getName()), final)).setTranslation(p.clone().applyMatrix4(m(pai).invert()).toArray()); pai.addChild(n); sk.addJoint(n); const a = sk.getInverseBindMatrices(), v = new Float32Array(a.getCount() * 16 + 16); v.set(a.getArray()); m(n).invert().toArray(v, a.getCount() * 16); a.setArray(v); return n; };
  for (const h of LADOS) { const pe = de(h + 'Foot'); if (!de(h + 'ToeBase')) osso(pe, h + 'ToeBase', pos(pe).add(V(0, -.05, .1)));
    const mao = de(h + 'Hand'), f = k => de(h + 'Hand' + k), meio = [1, 2, 3].map(i => pos(f('Middle' + i))), vaos = { Index: .022, Ring: -.02, Pinky: -.04, Thumb: .035 }; // no descanso do Meshy os braços estão abertos: +Z é o lado do polegar
    for (const k in vaos) { if (f(k + '1')) continue; let pai = mao; for (let i = 0; i < 3; i++) { const p = k === 'Thumb' ? pos(mao).lerp(meio[i], .35 + i * .1) : k === 'Pinky' && f('Ring3') ? pos(f('Ring' + (i + 1))).multiplyScalar(2).sub(meio[i]) : meio[i].clone(); if (!(k === 'Pinky' && f('Ring3') )) p.z += vaos[k]; pai = osso(pai, h + 'Hand' + k + (i + 1), p); } } }
}

const origem = {}; async function operador(sex) { if (!origem[sex]) { const d = await io.read(path.join(SITE, 'models/chars', sex === 'f' ? 'lunar.glb' : 'shadow.glb')), a = arvore(d); origem[sex] = { ...a, clipes: clipes(d, a.de) }; } return origem[sex]; }

// O Meshy corta a textura em milhares de ilhas pequenas: de longe a placa de vídeo mistura as vizinhas e as cores ficam salpicadas.
// Por isso cada vértice leva também a cor média da textura em volta dele (_TINT), e look.js passa para ela conforme a pessoa se afasta.
function tinta(d, s, L) {
  const p = d.getRoot().listMeshes()[0].listPrimitives()[0], P = p.getAttribute('POSITION'), U = p.getAttribute('TEXCOORD_0'), I = p.getIndices().getArray(), n = P.getCount(), e = [], dono = new Map(), de = [], soma = [];
  for (let i = 0; i < n; i++) { const k = P.getElement(i, e).map(x => x.toFixed(5)).join(); if (!dono.has(k)) { dono.set(k, soma.length); soma.push([0, 0, 0, 0]); } de.push(dono.get(k)); } // a emenda da textura não aparece: o mesmo ponto do corpo tem uma cor só
  const lin = Array.from({ length: 256 }, (_, i) => (i /= 255) <= .04045 ? i / 12.92 : ((i + .055) / 1.055) ** 2.4), srgb = x => Math.round(255 * (x <= .0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - .055)), uv = i => U.getElement(i, []);
  for (let t = 0; t < I.length; t += 3) { const u = [uv(I[t]), uv(I[t + 1]), uv(I[t + 2])], ar = Math.abs((u[1][0] - u[0][0]) * (u[2][1] - u[0][1]) - (u[1][1] - u[0][1]) * (u[2][0] - u[0][0])) + 1e-9;
    for (let c = 0; c < 3; c++) { const S = soma[de[I[t + c]]]; for (const [a, b] of [[.9, .05], [.7, .15], [.6, .35], [.6, .05], [.45, .28]]) { const k = [0, 0, 0]; k[c] = a; k[(c + 1) % 3] = b; k[(c + 2) % 3] = 1 - a - b; const x = Math.min(L - 1, Math.max(0, (k[0] * u[0][0] + k[1] * u[1][0] + k[2] * u[2][0]) * L | 0)), y = Math.min(L - 1, Math.max(0, (k[0] * u[0][1] + k[1] * u[1][1] + k[2] * u[2][1]) * L | 0)), j = (y * L + x) * 3; for (let q = 0; q < 3; q++) S[q] += lin[s[j + q]] * ar; S[3] += ar; } } }
  const out = new Uint8Array(n * 4).fill(255); for (let i = 0; i < n; i++) { const S = soma[de[i]]; if (S[3]) for (let q = 0; q < 3; q++) out[i * 4 + q] = srgb(S[q] / S[3]); } p.setAttribute('_TINT', d.createAccessor().setType('VEC4').setArray(out).setNormalized(true).setBuffer(d.getRoot().listBuffers()[0]));
}

// As ilhas da textura, medidas na malha original, avançam sobre o fundo da folha: a malha reduzida passa um pouco da borda e a cor do fundo apareceria como riscos.
async function pinta(d, arq) {
  const o = await io.read(arq), a = d.getRoot().listMaterials()[0], b = o.getRoot().listMaterials()[0], L = 2048, n = L * L, dentro = new Uint8Array(n);
  for (const m of o.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const U = p.getAttribute('TEXCOORD_0'), I = p.getIndices(), e = [[], [], []]; for (let t = 0; t < I.getCount(); t += 3) {
    for (let k = 0; k < 3; k++) { U.getElement(I.getScalar(t + k), e[k]); e[k] = [e[k][0] * L - .5, e[k][1] * L - .5]; } const [A, B, C] = e, ar = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (Math.abs(ar) < 1e-9) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]))), x1 = Math.min(L - 1, Math.floor(Math.max(A[0], B[0], C[0]))), y0 = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]))), y1 = Math.min(L - 1, Math.floor(Math.max(A[1], B[1], C[1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const u = ((B[0] - x) * (C[1] - y) - (B[1] - y) * (C[0] - x)) / ar, v = ((C[0] - x) * (A[1] - y) - (C[1] - y) * (A[0] - x)) / ar; if (u >= 0 && v >= 0 && u + v <= 1) dentro[y * L + x] = 1; } } }
  const miolo = Uint8Array.from(dentro); for (let y = 1; y < L - 1; y++) for (let x = 1; x < L - 1; x++) { const i = y * L + x; if (dentro[i] && !(dentro[i - 1] && dentro[i + 1] && dentro[i - L] && dentro[i + L])) miolo[i] = 0; } // a borda já vem misturada com o fundo
  const dono = new Int32Array(n).fill(-1); let fila = []; for (let i = 0; i < n; i++) if (miolo[i]) { dono[i] = i; fila.push(i); }
  for (let r = 0; r < 64 && fila.length; r++) { const prox = []; for (const i of fila) { const x = i % L; for (const j of [x ? i - 1 : -1, x < L - 1 ? i + 1 : -1, i - L, i + L]) if (j >= 0 && j < n && dono[j] < 0) { dono[j] = dono[i]; prox.push(j); } } fila = prox; }
  for (const [qual, lado, q] of [['BaseColorTexture', 1024, 86], ['NormalTexture', 512, 84], ['MetallicRoughnessTexture', 512, 84]]) { const de = b['get' + qual](), para = a['get' + qual](); if (!de || !para) continue; const px = await sharp(Buffer.from(de.getImage())).removeAlpha().resize(L, L).raw().toBuffer(), s = Buffer.from(px); for (let i = 0; i < n; i++) if (dono[i] >= 0 && dono[i] !== i) px.copy(s, i * 3, dono[i] * 3, dono[i] * 3 + 3); if (qual === 'BaseColorTexture') tinta(d, s, L);
    para.setImage(new Uint8Array(await sharp(s, { raw: { width: L, height: L, channels: 3 } }).resize(lado, lado).webp({ quality: q }).toBuffer())).setMimeType('image/webp'); }
}

for (const P of LISTA) {
  if (so.length && !so.includes(P.code)) continue; const S = await operador(P.sex), d = await io.read(path.join(DE, P.src + '.glb')), R = d.getRoot(); completa(d); const { raiz, B, de } = arvore(d), CADEIA = TODOS; for (const b of CADEIA) if (!B[b]) throw Error(P.code + ' sem ' + b);
  S.raiz.traverse(o => { o.userData.q ||= o.quaternion.clone(); o.userData.p ||= o.position.clone(); o.quaternion.copy(o.userData.q); o.position.copy(o.userData.p); }); S.raiz.updateMatrixWorld(true);
  // descanso novo: braços e pernas na direção dos do operador, pés apontando para o mesmo lado, rosto na vertical
  for (const b of CADEIA) { const h = b.match(/^(Left|Right)/)?.[0] || '', k = b.slice(h.length), f = h && FILHO[k]; let q = giro(B[b]);
    if (f) q.premultiply(Q().setFromUnitVectors(pos(B[h + f]).sub(pos(B[b])).normalize(), pos(S.B[h + f]).sub(pos(S.B[b])).normalize()));
    else if (k === 'Foot') { const a = b => { if (!B[h + 'ToeBase']) return 0; const v = pos(b[h + 'ToeBase']).sub(pos(b[h + 'Foot'])); return Math.atan2(v.x, v.z); }; q = de0(b).premultiply(Q().setFromAxisAngle(V(0, 1, 0), a(S.B) - a(B))); }
    else if (b === 'Head') q = de0(b); if (P.ergue?.[b]) q.premultiply(Q().setFromEuler(new THREE.Euler(...P.ergue[b].map(x => x * Math.PI / 180)))); poe(B[b], q); }
  function de0(b) { const n = [...de].find(([, o]) => o === B[b])[0], m = new THREE.Matrix4().fromArray(n.getWorldMatrix()), q = Q(); m.decompose(V(), q, V()); return q; }
  // pés no chão: mede a malha na pose nova
  const no = R.listNodes().find(n => n.getMesh()), sk = no.getSkin(), js = sk.listJoints(), inv = sk.getInverseBindMatrices(), M = () => js.map((j, i) => de.get(j).matrixWorld.clone().multiply(new THREE.Matrix4().fromArray(inv.getElement(i, []))));
  const malha = () => { const m = M(), b = new THREE.Box3(), e = [], J = [], W = [], v = V(), t = V(); for (const p of no.getMesh().listPrimitives()) { const A = p.getAttribute('POSITION'), a = p.getAttribute('JOINTS_0'), w = p.getAttribute('WEIGHTS_0'); for (let i = 0; i < A.getCount(); i++) { A.getElement(i, e); a.getElement(i, J); w.getElement(i, W); t.set(0, 0, 0); v.fromArray(e); for (let k = 0; k < 4; k++) if (W[k]) t.addScaledVector(v.clone().applyMatrix4(m[J[k]]), W[k]); b.expandByPoint(t); } } return b; };
  const mexe = y => { const h = B.Hips, p = pos(h); p.y += y; h.parent.worldToLocal(p); h.position.copy(p); raiz.updateMatrixWorld(true); }; let cx = malha(); mexe(-cx.min.y);
  { const p = pos(B.Hips); p.x = 0; B.Hips.parent.worldToLocal(p); B.Hips.position.copy(p); raiz.updateMatrixWorld(true); } cx = malha();
  for (const [n, o] of de) { n.setTranslation(o.position.toArray()); n.setRotation(o.quaternion.toArray()); }
  // movimentos: giro no mundo do operador desde o descanso, aplicado ao descanso daqui
  const perna = X => LADOS.reduce((s, h) => s + pos(X[h + 'UpLeg']).distanceTo(pos(X[h + 'Leg'])) + pos(X[h + 'Leg']).distanceTo(pos(X[h + 'Foot'])), 0), rs = {}, rt = {}; for (const b of CADEIA) { rs[b] = giro(S.B[b]).invert(); rt[b] = giro(B[b]); } const k = perna(B) / perna(S.B), h0 = pos(S.B.Hips), hip = pos(B.Hips), no_ = Object.fromEntries([...de].map(([n, o]) => [o.name, n])), buf = R.listBuffers()[0], mulher = S.clipes.some(c => /^walking_woman$/i.test(c.name));
  const pai0 = giro(B.Hips.parent).invert(), paiM = B.Hips.parent.matrixWorld.clone().invert(), elo = {}; for (const b of CADEIA) { let u = B[b].parent; const meio = Q(); while (u && !CADEIA.includes(u.name)) { meio.premultiply(u.quaternion); u = u.parent; } elo[b] = [u?.name, meio]; }
  R.listAnimations().forEach(a => a.dispose());
  for (const c of S.clipes) { const nm = c.name.toLowerCase(); if (FORA.test(nm) || (mulher ? nm === 'walking' : nm === 'walking_woman')) continue;
    const mx = new THREE.AnimationMixer(S.raiz), N = Math.max(2, Math.round(c.duration * (/^(prone_idle|squat)/.test(nm) ? 8 : FPS)) + 1), T = new Float32Array(N), p3 = new Float32Array(N * 3), r = CADEIA.map(() => new Float32Array(N * 4)), w = {}; mx.clipAction(c).play();
    for (let f = 0; f < N; f++) { T[f] = c.duration * f / (N - 1); mx.setTime(Math.min(T[f], c.duration - 1e-4)); S.raiz.updateMatrixWorld(true); pos(S.B.Hips).sub(h0).multiplyScalar(k).add(hip).applyMatrix4(paiM).toArray(p3, f * 3);
      CADEIA.forEach((b, i) => { const q = w[b] = giro(S.B[b]).multiply(rs[b]).multiply(rt[b]), [u, meio] = elo[b], l = (b === 'Hips' ? pai0.clone() : w[u].clone().multiply(meio).invert()).multiply(q).normalize(), j = f * 4, R_ = r[i]; if (f && R_[j - 4] * l.x + R_[j - 3] * l.y + R_[j - 2] * l.z + R_[j - 1] * l.w < 0) l.set(-l.x, -l.y, -l.z, -l.w); l.toArray(R_, j); }); }
    mx.stopAllAction(); const A = (t, a) => d.createAccessor().setType(t).setArray(a).setBuffer(buf), a = d.createAnimation(mulher && nm === 'walking_woman' ? 'Walking' : c.name), ti = A('SCALAR', T);
    const canal = (alvo, cam, out) => { const s = d.createAnimationSampler().setInput(ti).setOutput(out).setInterpolation('LINEAR'); a.addSampler(s).addChannel(d.createAnimationChannel().setTargetNode(no_[alvo]).setTargetPath(cam).setSampler(s)); };
    canal('Hips', 'translation', A('VEC3', p3)); CADEIA.forEach((b, i) => canal(b, 'rotation', A('VEC4', r[i]))); }
  await pinta(d, path.join(ORIG, P.original)); for (const m of R.listMaterials()) m.setDoubleSided(false); const alvo = path.join(SITE, 'models/chars', P.file + '.glb');
  await d.transform(resample({ tolerance: 1e-4 }), dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(alvo, d); const t = cx.getSize(V()); console.log(P.code, (fs.statSync(alvo).size / 1024 | 0) + ' KB', 'altura', t.y.toFixed(2), 'largura', t.x.toFixed(2), 'perna', k.toFixed(3), R.listAnimations().length + ' movimentos', js.length + ' ossos');
}
