// Tecido que se mexe: simula uma malha pequena da roupa (cerca de 600 pontos, feita em tools/loja/pano_movel.py) e a placa de vídeo leva o movimento à roupa inteira.
// Cada ponto segue a roupa vestida no esqueleto, sai dela só até o limite gravado na peça, tem peso, guarda a forma e não entra no corpo. Sem isso a peça continua certa, só fica parada no corpo.
import * as THREE from 'three';
const OSSOS = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];
// raios do corpo em metros, medidos na malha: [osso, próximo, raio no começo, raio no fim]
const CAPS = { m: [['UpLeg', 'Leg', .094, .059], ['Leg', 'Foot', .058, .036], ['Arm', 'ForeArm', .061, .047], ['ForeArm', 'Hand', .042, .025], ['Spine1', 'Neck', .125, .086]], f: [['UpLeg', 'Leg', .09, .06], ['Leg', 'Foot', .053, .029], ['Arm', 'ForeArm', .049, .037], ['ForeArm', 'Hand', .034, .021], ['Spine1', 'Neck', .107, .084]] };
const PASSOS = [0, 2, 4], b64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0)).buffer;
export const medeRepouso = (ossos, m) => { m.updateMatrixWorld(true); const i = m.matrixWorld.clone().invert(); return Object.fromEntries(OSSOS.map(n => [n, ossos[n].getWorldPosition(new THREE.Vector3()).applyMatrix4(i)])); };
// liga o deslocamento da malha pequena no material: duas linhas de uma textura, uma do lugar e outra da direção do pano
function liga(mat, u) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); let v = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 _pano;uniform highp sampler2D tPano;uniform mat3 uVolta;
vec3 doPano(int l){ivec3 i=ivec3(_pano.xyz+.5);float a=floor(_pano.w/256.),b=_pano.w-a*256.;vec3 w=vec3(a,b,max(0.,255.-a-b))/255.;return texelFetch(tPano,ivec2(i.x,l),0).xyz*w.x+texelFetch(tPano,ivec2(i.y,l),0).xyz*w.y+texelFetch(tPano,ivec2(i.z,l),0).xyz*w.z;}`);
    v = v.replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nobjectNormal=normalize(objectNormal)+normalize(uVolta[0])*doPano(1).x+normalize(uVolta[1])*doPano(1).y+normalize(uVolta[2])*doPano(1).z;').replace('#include <project_vertex>', 'transformed+=uVolta*doPano(0);\n#include <project_vertex>'); s.vertexShader = v;
  }; mat.customProgramCacheKey = () => 'nh-pano'; return mat;
}
export function criarPano(malha, d, ossos, rep, corpo) {
  const n = d.n, buf = b64(d.d), pi = new Int16Array(buf, 0, n * 3), ni = new Int8Array(buf, n * 6, n * 3), ji = new Uint8Array(buf, n * 9, n * 4), wi = new Uint8Array(buf, n * 13, n * 4), ri = new Uint8Array(buf, n * 17, n), di = new Uint8Array(buf, n * 18, n), ini = n * 19 + (n * 19) % 2, tri = new Uint16Array(buf, ini, d.t * 3);
  const P = Float32Array.from(pi, x => x / 10000), N = Float32Array.from(ni, x => x / 127), W = Float32Array.from(wi, x => x / 255), raio = Float32Array.from(ri, x => x / 500), pele = Float32Array.from(di, x => x / 500), livre = raio.map(r => r > .004 ? 1 : 0);
  const X = new Float32Array(n * 3), A = new Float32Array(n * 3), S = new Float32Array(n * 3), S0 = new Float32Array(n * 3), SN = new Float32Array(n * 3), Q = new Float32Array(n * 3), XN = new Float32Array(n * 3);
  // fios: arestas seguram o comprimento; a ponta oposta de dois triângulos segura a dobra
  const ar = new Map(); for (let t = 0; t < d.t; t++) for (let k = 0; k < 3; k++) { const a = tri[t * 3 + k], b = tri[t * 3 + (k + 1) % 3], c = tri[t * 3 + (k + 2) % 3], q = a < b ? a * 65536 + b : b * 65536 + a; (ar.get(q) || ar.set(q, []).get(q)).push(c); }
  const E = [], L = [], R = []; const fio = (a, b, k) => { if (a === b || !(livre[a] + livre[b])) return; E.push(a, b); L.push(Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2])); R.push(k); };
  for (const [q, o] of ar) { fio(q / 65536 | 0, q % 65536, 1); if (o.length === 2) fio(o[0], o[1], d.dobra); } const bo = new Map(), poe = (a, b) => (bo.get(a) || bo.set(a, []).get(a)).push(b); for (const [q, o] of ar) if (o.length === 1) { poe(q / 65536 | 0, q % 65536); poe(q % 65536, q / 65536 | 0); } for (const v of bo.values()) if (v.length === 2) fio(v[0], v[1], .6); // a barra corre lisa
  const e = Uint16Array.from(E), l = Float32Array.from(L), rg = Float32Array.from(R);
  // corpo: cápsulas que cada ponto pode tocar, com a distância que já tinha na peça parada para nada saltar
  const caps = []; for (const [a, b, r0, r1] of CAPS[corpo] || CAPS.m) for (const s of a === 'Spine1' ? [''] : ['Left', 'Right']) caps.push({ a: s + a, b: s + b, r0, r1, f: a === 'UpLeg' ? .018 : .008, pts: [], lim: [] });
  const seg = (x, y, z, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / (dx * dx + dy * dy + dz * dz))); return [t, Math.hypot(x - a.x - dx * t, y - a.y - dy * t, z - a.z - dz * t)]; };
  for (let i = 0; i < n; i++) if (livre[i]) for (const c of caps) { const [t, q] = seg(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], rep[c.a], rep[c.b]), r = c.r0 + (c.r1 - c.r0) * t + c.f; if (q < .45) { c.pts.push(i); c.lim.push(Math.min(1, q * .97 / r)); } }
  const tx = new THREE.DataTexture(new Float32Array(n * 8), n, 2, THREE.RGBAFormat, THREE.FloatType); tx.needsUpdate = true; const T = tx.image.data, u = { tPano: { value: tx }, uVolta: { value: new THREE.Matrix3() } }, M = OSSOS.map(o => ossos[o]), mm = new Float32Array(22 * 12), rp = OSSOS.map(o => rep[o]), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
  const orig = malha.material, mat = liga(orig.clone(), u), prof = liga(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), u); malha.material = mat; malha.customDepthMaterial = prof; let novo = true, forca = 0, vivo = true;
  function pele_() { // a roupa presa ao esqueleto, no mundo
    for (let b = 0; b < 22; b++) { const m = M[b].matrixWorld.elements, r = rp[b], o = b * 12; for (let k = 0; k < 3; k++) { mm[o + k] = m[k]; mm[o + 3 + k] = m[4 + k]; mm[o + 6 + k] = m[8 + k]; mm[o + 9 + k] = m[12 + k] - m[k] * r.x - m[4 + k] * r.y - m[8 + k] * r.z; } }
    for (let i = 0; i < n; i++) { const a = i * 3, x = P[a], y = P[a + 1], z = P[a + 2], p = N[a], q = N[a + 1], s = N[a + 2]; let X0 = 0, Y0 = 0, Z0 = 0, U = 0, V = 0, K = 0; for (let j = 0; j < 4; j++) { const w = W[i * 4 + j]; if (!w) continue; const o = ji[i * 4 + j] * 12; X0 += w * (mm[o] * x + mm[o + 3] * y + mm[o + 6] * z + mm[o + 9]); Y0 += w * (mm[o + 1] * x + mm[o + 4] * y + mm[o + 7] * z + mm[o + 10]); Z0 += w * (mm[o + 2] * x + mm[o + 5] * y + mm[o + 8] * z + mm[o + 11]); U += w * (mm[o] * p + mm[o + 3] * q + mm[o + 6] * s); V += w * (mm[o + 1] * p + mm[o + 4] * q + mm[o + 7] * s); K += w * (mm[o + 2] * p + mm[o + 5] * q + mm[o + 8] * s); } const sw = W[i * 4] + W[i * 4 + 1] + W[i * 4 + 2] + W[i * 4 + 3] || 1, h = Math.hypot(U, V, K) || 1; S[a] = X0 / sw; S[a + 1] = Y0 / sw; S[a + 2] = Z0 / sw; SN[a] = U / h; SN[a + 1] = V / h; SN[a + 2] = K / h; }
  }
  function normais(X, O) { O.fill(0); for (let t = 0; t < tri.length; t += 3) { const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3, ux = X[b] - X[a], uy = X[b + 1] - X[a + 1], uz = X[b + 2] - X[a + 2], vx = X[c] - X[a], vy = X[c + 1] - X[a + 1], vz = X[c + 2] - X[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const k of [a, b, c]) { O[k] += nx; O[k + 1] += ny; O[k + 2] += nz; } } for (let i = 0; i < O.length; i += 3) { const h = Math.hypot(O[i], O[i + 1], O[i + 2]) || 1; O[i] /= h; O[i + 1] /= h; O[i + 2] /= h; } }
  function passo(h, f) { // f: quanto do quadro já andou
    const g = 9.8 * h * h, ar_ = Math.pow(d.ar, h * 240), fm = 1 - Math.pow(1 - d.forma, h * 240);
    for (let i = 0; i < n; i++) { const a = i * 3; for (let k = 0; k < 3; k++) Q[a + k] = S0[a + k] + (S[a + k] - S0[a + k]) * f; if (!livre[i]) { for (let k = 0; k < 3; k++) { A[a + k] = X[a + k]; X[a + k] = Q[a + k]; } continue; } for (let k = 0; k < 3; k++) { const x = X[a + k], v = (x - A[a + k]) * ar_; A[a + k] = x; X[a + k] = x + v + (Q[a + k] - x - v) * fm; } X[a + 1] -= g * .55; }
    for (let i = 0, c = 0; i < e.length; i += 2, c++) { const a = e[i] * 3, b = e[i + 1] * 3, x = X[b] - X[a], y = X[b + 1] - X[a + 1], z = X[b + 2] - X[a + 2], q = Math.sqrt(x * x + y * y + z * z) || 1e-6, wa = livre[e[i]], wb = livre[e[i + 1]], m = (q - l[c]) / q * rg[c] / (wa + wb); X[a] += x * m * wa; X[a + 1] += y * m * wa; X[a + 2] += z * m * wa; X[b] -= x * m * wb; X[b + 1] -= y * m * wb; X[b + 2] -= z * m * wb; }
    for (const c of caps) { const A0 = c.pa, B0 = c.pb, dx = B0.x - A0.x, dy = B0.y - A0.y, dz = B0.z - A0.z, dd = dx * dx + dy * dy + dz * dz || 1; for (let k = 0; k < c.pts.length; k++) { const a = c.pts[k] * 3; let x = X[a] - A0.x, y = X[a + 1] - A0.y, z = X[a + 2] - A0.z; const t = Math.min(1, Math.max(0, (x * dx + y * dy + z * dz) / dd)), r = (c.r0 + (c.r1 - c.r0) * t + c.f) * c.lim[k]; x -= dx * t; y -= dy * t; z -= dz * t; const q = Math.sqrt(x * x + y * y + z * z); if (q < r && q > 1e-5) { const s = r / q - 1; X[a] += x * s; X[a + 1] += y * s; X[a + 2] += z * s; } } }
    for (let i = 0; i < n; i++) if (livre[i]) { const a = i * 3; let x = X[a] - Q[a], y = X[a + 1] - Q[a + 1], z = X[a + 2] - Q[a + 2]; const dn = x * SN[a] + y * SN[a + 1] + z * SN[a + 2], lim = -Math.max(0, Math.min(raio[i], pele[i] - .008)); if (dn < lim) { const s = lim - dn; x += SN[a] * s; y += SN[a + 1] * s; z += SN[a + 2] * s; } const q = Math.sqrt(x * x + y * y + z * z), r = raio[i]; if (q > r) { const s = r / q; x *= s; y *= s; z *= s; } X[a] = Q[a] + x; X[a + 1] = Q[a + 1] + y; X[a + 2] = Q[a + 2] + z; }
  }
  const D = new Float32Array(n * 3), D2 = new Float32Array(n * 3), viz = new Float32Array(n); for (const q of ar.keys()) { viz[q / 65536 | 0]++; viz[q % 65536]++; } const pares = Uint16Array.from([...ar.keys()].flatMap(q => [q / 65536 | 0, q % 65536]));
  const amacia = () => { D2.fill(0); for (let i = 0; i < pares.length; i += 2) { const a = pares[i] * 3, b = pares[i + 1] * 3; for (let k = 0; k < 3; k++) { D2[a + k] += D[b + k]; D2[b + k] += D[a + k]; } } for (let i = 0; i < n; i++) if (livre[i]) for (let k = 0; k < 3; k++) D[i * 3 + k] = D[i * 3 + k] * .45 + D2[i * 3 + k] / viz[i] * .55; };
  return {
    pontos: n,
    tick(dt, nivel) { // nivel 0 desligado, 1 leve, 2 completo
      if (!vivo || !(dt > 0)) return; const quer = nivel ? 1 : 0; forca += Math.sign(quer - forca) * Math.min(Math.abs(quer - forca), dt * 4); if (!nivel && !forca) return; S0.set(S); pele_();
      let salto = 0; for (let i = 0; i < n * 3; i += 30) salto = Math.max(salto, Math.abs(S[i] - S0[i])); if (novo || salto > .6) { X.set(S); A.set(S); S0.set(S); novo = false; }
      for (const c of caps) { c.pa = ossos[c.a].getWorldPosition(c.pa || new THREE.Vector3()); c.pb = ossos[c.b].getWorldPosition(c.pb || new THREE.Vector3()); } const np = Math.max(1, PASSOS[nivel || 1]), h = Math.min(dt, .05) / np; for (let k = 1; k <= np; k++) passo(h, k / np);
      for (let i = 0; i < n * 3; i++) D[i] = X[i] - S[i]; amacia(); amacia(); for (let i = 0; i < n * 3; i++) XN[i] = S[i] + D[i]; Q.set(XN); normais(Q, XN); normais(S, Q); for (let i = 0; i < n; i++) { const a = i * 3, t = i * 4, v = (n + i) * 4; for (let k = 0; k < 3; k++) { T[t + k] = D[a + k] * forca; T[v + k] = (XN[a + k] - Q[a + k]) * forca; } } tx.needsUpdate = true; u.uVolta.value.setFromMatrix4(malha.matrixWorld).invert();
    },
    descartar() { vivo = false; malha.material = orig; mat.dispose(); prof.dispose(); tx.dispose(); }, zera() { novo = true; }, get maior() { let m = 0; for (let i = 0; i < T.length / 2; i += 4) m = Math.max(m, Math.hypot(T[i], T[i + 1], T[i + 2])); return m; },
  };
}
// Escolhe sozinho: completo, leve ou desligado, pelo tempo que o aparelho gasta
export function reguaPano(inicio = 2) {
  let nivel = inicio, soma = 0, c = 0, lento = 0; return { get nivel() { return nivel; }, set nivel(v) { nivel = v; soma = c = lento = 0; }, get ms() { return c ? soma / c : 0; },
    conta(ms, dt) { soma += ms; lento += dt > .04 ? 1 : 0; if (++c < 90) return; if (nivel && (soma / c > 4 || lento > 60)) nivel--; soma = c = lento = 0; } };
}
