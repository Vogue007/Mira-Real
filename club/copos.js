// Copos do bar: o vidro, a bebida e o braço que segura. O braço direito é ajustado por cima do movimento que estiver tocando (andar, sentar, conversar);
// dançando, o copo some da mão e volta quando a dança acaba.
import * as THREE from 'three';
import { MENU } from './cardapio.js?v=1';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), CIMA = V(0, 1, 0), B = new THREE.Matrix4();
const base = (f, t) => { const a = f.clone().normalize(), n = a.clone().cross(t).normalize(), c = n.clone().cross(a); return Q().setFromRotationMatrix(B.makeBasis(a, c, n)); }; // a = para onde aponta, c = lado do polegar
// perfil de cada copo: pontos [raio, altura] do vidro, e [raio de baixo, raio de cima, começo, fim] da bebida
const FORMAS = [{ v: [[.001, 0], [.036, 0], [.038, .008], [.041, .09]], b: [.034, .038, .01, .066], pega: .045 }, { v: [[.001, 0], [.03, 0], [.031, .01], [.037, .145]], b: [.028, .034, .012, .118], pega: .06 }, { v: [[.001, 0], [.032, 0], [.031, .004], [.005, .01], [.004, .075], [.012, .084], [.036, .115], [.039, .15], [.034, .178]], b: [.02, .037, .096, .145], pega: .085 }, { v: [[.001, 0], [.022, 0], [.033, .02], [.036, .058]], b: [.026, .034, .014, .05], pega: .03, louca: 1 }];

export function criarCopos({ scene, bar }) {
  const lixo = [], fica = x => (lixo.push(x), x), vidro = fica(new THREE.MeshStandardMaterial({ color: 0xdfeaf0, roughness: .05, metalness: 0, transparent: true, opacity: .26, envMapIntensity: 1.8, side: THREE.DoubleSide, depthWrite: false })), louca = fica(new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: .35, side: THREE.DoubleSide })), gelo = fica(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .1, transparent: true, opacity: .4, depthWrite: false })), cubo = fica(new THREE.BoxGeometry(.018, .018, .018));
  const geo = FORMAS.map(f => [fica(new THREE.LatheGeometry(f.v.map(p => new THREE.Vector2(...p)), 24)), fica(new THREE.CylinderGeometry(f.b[1], f.b[0], f.b[3] - f.b[2], 20).translate(0, (f.b[3] - f.b[2]) / 2, 0))]), liquido = {}, mao = new Map(), balcao = new Map();
  function copo(item) { const m = MENU[item], k = m.copo, f = FORMAS[k], g = new THREE.Group(), c = new THREE.Mesh(geo[k][0], f.louca ? louca : vidro), b = new THREE.Mesh(geo[k][1], liquido[item] ||= fica(new THREE.MeshStandardMaterial({ color: m.cor, roughness: .25, emissive: m.cor, emissiveIntensity: .22 }))); c.renderOrder = 4; b.position.y = f.b[2]; g.add(b, c); if (k < 2) for (let i = 0; i < 3; i++) { const e = new THREE.Mesh(cubo, gelo); e.position.set(Math.cos(i * 2.1) * .015, f.b[3] - .012, Math.sin(i * 2.1) * .015); e.rotation.set(i, i * 2, .4); e.renderOrder = 5; g.add(e); } g.userData = { b, pega: f.pega, alto: f.v.at(-1)[1] }; return g; }
  // o braço em descanso: de que lado cada osso aponta e onde fica o polegar
  function descanso(body) { const r = body.repouso; if (!r) return null; const o = {}; for (const [k, a, b] of [['braco', 'RightArm', 'RightForeArm'], ['ante', 'RightForeArm', 'RightHand'], ['mao', 'RightForeArm', 'RightHand']]) { const d = r.p[b].clone().sub(r.p[a]).normalize(); o[k] = { inv: base(d, V(0, 0, 1)).invert(), d, q: r.q[k === 'mao' ? 'RightHand' : a] }; } o.a = r.p.RightArm.distanceTo(r.p.RightForeArm); o.b = r.p.RightForeArm.distanceTo(r.p.RightHand); return o; }
  const S = V(), T = V(), E = V(), H = V(), f = V(), d = V(), pw = Q(), yaw = Q(), q = Q(), dir = V(), lado = V(), mistura = (o, mundo, w) => { o.parent.getWorldQuaternion(pw).invert(); o.quaternion.slerp(pw.multiply(mundo), w); o.updateWorldMatrix(false, false); };
  return {
    tem: p => mao.get(p)?.item || null,
    poe(p, item, goles = 6) { const c = mao.get(p); if (c) { c.g.removeFromParent(); mao.delete(p); } if (!item || !MENU[item]) return; const g = copo(item); g.visible = false; scene.add(g); mao.set(p, { g, item, goles, cheio: goles / 6, w: 0, t: 9, gesto: '' }); },
    gole(p, goles) { const c = mao.get(p); if (c) { c.goles = goles; c.gesto = 'gole'; c.t = 0; } }, brinde(p, alvo) { const c = mao.get(p); if (c) { c.gesto = 'brinde'; c.t = 0; c.alvo = alvo; } },
    servir(p, item, ms) { const g = copo(item); g.position.set(bar.x0 + .42, bar.h + .005, THREE.MathUtils.clamp(p.z, bar.z0 + .4, bar.z1 - .4)); g.userData.b.scale.y = .01; scene.add(g); const v = balcao.get(p); v?.g.removeFromParent(); balcao.set(p, { g, t: 0, ms: ms / 1000 }); },
    remove(p) { for (const M of [mao, balcao]) { M.get(p)?.g.removeFromParent(); M.delete(p); } },
    tick(dt) {
      for (const [p, s] of balcao) { s.t += dt; s.g.userData.b.scale.y = Math.min(1, Math.max(.01, (s.t - .5) / (s.ms - .9))); if (s.t > s.ms + .6) { s.g.removeFromParent(); balcao.delete(p); } }
      for (const [p, c] of mao) {
        const b = p.body, ok = b?.root.visible && !p.away && !/^dance/.test(p.act || '') && !(b.busy > 0 && !b.upper); c.w += ((ok ? 1 : 0) - c.w) * Math.min(1, dt * 7); c.g.visible = !!b && c.w > .5 && b.root.visible; if (!b || c.w < .01) continue; const R = c.r ||= descanso(b); if (!R) continue; c.t += dt;
        const O = b.osso, ua = O('RightArm'), fa = O('RightForeArm'), h = O('RightHand'), e = b.headPos(H); b.root.getWorldQuaternion(yaw); const g = c.gesto === 'gole' ? Math.sin(Math.PI * Math.min(1, c.t / 1.7)) ** .7 : 0, r = c.gesto === 'brinde' ? Math.sin(Math.PI * Math.min(1, c.t / 1.9)) ** .6 : 0; if (c.t > 1.9) { if (c.gesto === 'gole' && c.goles <= 0) { c.g.removeFromParent(); mao.delete(p); continue; } c.gesto = ''; }
        // alvo da mão, medido a partir da cabeça: [direita, cima, frente]
        const M = (a, x, y, z, k) => { a[0] += (x - a[0]) * k; a[1] += (y - a[1]) * k; a[2] += (z - a[2]) * k; return a; }, a = [.2, -.43, .3]; M(a, .055, -.045, .2, g); M(a, .1, -.02, .44, r); T.set(a[0], a[1], -a[2]).applyQuaternion(yaw).add(e);
        ua.getWorldPosition(S); d.copy(T).sub(S); const L = Math.min(d.length(), (R.a + R.b) * .985), x = (R.a * R.a - R.b * R.b + L * L) / (2 * L), y = Math.sqrt(Math.max(0, R.a * R.a - x * x)); d.normalize(); T.copy(S).addScaledVector(d, L); lado.set(.55, -1, .25).applyQuaternion(yaw); lado.addScaledVector(d, -lado.dot(d)).normalize(); E.copy(S).addScaledVector(d, x).addScaledVector(lado, y);
        f.copy(E).sub(S).normalize(); dir.copy(R.braco.d).applyQuaternion(b.holder.getWorldQuaternion(Q())); const giroBase = b.holder.getWorldQuaternion(Q()); mistura(ua, q.setFromUnitVectors(dir, f).multiply(giroBase).multiply(R.braco.q), c.w);
        const fr = f.copy(T).sub(E).normalize(), pol = V(.15, 1, .25 * g).applyQuaternion(yaw); mistura(fa, base(fr, pol).multiply(R.ante.inv).multiply(R.ante.q), c.w); const fm = fr.clone().lerp(V(-.25, -.05, -1).applyQuaternion(yaw), .55).normalize(); mistura(h, base(fm, pol).multiply(R.mao.inv).multiply(R.mao.q), c.w);
        h.getWorldPosition(S); const palma = fm.clone().multiplyScalar(.085), dentro = V(-1, 0, 0).applyQuaternion(yaw); c.g.position.copy(S).add(palma).addScaledVector(dentro, .035); q.setFromAxisAngle(V(1, 0, 0).applyQuaternion(yaw), g * 1.0 * (1.15 - c.cheio * .5)); c.g.quaternion.copy(q); c.g.position.sub(V(0, c.g.userData.pega, 0).applyQuaternion(q)); const alvo = Math.max(0, c.goles / 6); if (!g || c.t > .9) c.cheio += (alvo - c.cheio) * Math.min(1, dt * 3); c.g.userData.b.scale.y = Math.max(.01, c.cheio); c.g.userData.b.visible = c.cheio > .03;
      }
    },
    fim() { for (const p of [...mao.keys(), ...balcao.keys()]) this.remove(p); lixo.forEach(x => x.dispose()); },
  };
}
