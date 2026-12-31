// Pose de prontidão do operador no lobby: segura a arma de verdade com as duas mãos, respira e apoia o peso nos pés.
// É só apresentação. A conta das mãos segue a de arena.js, mas aqui nada mexe em animação, colisão ou movimento da partida.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), D = Math.PI / 180;
const long = { s: 1.25, at: [.215, .125, -.2], dir: [-.66, -.62, -.42] };
// Medidas no espaço da arma (cano para -Z): R = cabo, L = apoio da mão esquerda. at = cabo em relação ao peito [frente, direita, cima]; dir = para onde o cano aponta.
const GUN = {
  pistol: { R: [0, -.046, .09], L: [0, -.054, .094], s: 1.35, at: [.3, .06, -.27], dir: [-.42, -.62, -.66], pist: true },
  mpistol: { R: [0, -.038, .06], L: [0, -.046, .064], s: 1.35, at: [.3, .06, -.27], dir: [-.42, -.62, -.66], pist: true },
  rifle: { R: [0, -.02, .147], L: [0, .02, -.067], ...long },
  sniper: { R: [0, -.073, .153], L: [0, .008, -.13], ...long },
  smg: { R: [0, -.033, .1], L: [0, .026, -.127], ...long },
  carbine: { R: [0, -.033, .113], L: [0, .038, -.15], ...long },
};
// f = para onde apontam os dedos, n = para onde a palma olha, r = raio do que a mão segura; curl = dobra de cada falange em graus
const HANDS = {
  R: { f: [0, -.25, -1], n: [-1, 0, 0], r: .016, fr: .35, u: .04, curl: { Index: [12, 28, 18], Middle: [80, 95, 60], Ring: [82, 95, 60], Pinky: [84, 95, 60], Thumb: [22, 22, 15] } },
  L: { f: [.75, .1, -.7], n: [-.1, 1, 0], r: .022, fr: .45, u: 0, curl: { Index: [60, 70, 45], Middle: [62, 72, 45], Ring: [64, 74, 45], Pinky: [66, 74, 45], Thumb: [18, 18, 10] } },
  Lp: { f: [.35, -.45, -1], n: [1, 0, .3], r: .034, fr: .55, u: .018, curl: { Index: [55, 65, 40], Middle: [58, 68, 40], Ring: [60, 70, 40], Pinky: [62, 70, 40], Thumb: [15, 15, 10] } },
};
const pos = o => o.getWorldPosition(V());
function turn(bone, q) { // aplica no osso um giro dado no espaço do mundo
  const w = bone.getWorldQuaternion(Q()), p = bone.parent.getWorldQuaternion(Q());
  bone.quaternion.copy(p.invert().multiply(q.clone().multiply(w))); bone.updateMatrixWorld(true);
}
const swing = (bone, pivot, from, to) => turn(bone, Q().setFromUnitVectors(from.clone().sub(pivot).normalize(), to.clone().sub(pivot).normalize()));
function reach(up, lo, end, target, pole) { // ombro-cotovelo-pulso (ou quadril-joelho-pé) até o alvo
  const a = pos(up), b = pos(lo), c = pos(end), l1 = a.distanceTo(b), l2 = b.distanceTo(c), dir = target.clone().sub(a);
  const d = Math.max(Math.abs(l1 - l2) + 1e-3, Math.min(l1 + l2 - 1e-3, dir.length())); dir.normalize();
  const k = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), n = pole.clone().sub(a); n.addScaledVector(dir, -n.dot(dir)).normalize();
  swing(up, a, b, a.clone().addScaledVector(dir, l1 * k).addScaledVector(n, l1 * Math.sqrt(Math.max(0, 1 - k * k))));
  swing(lo, pos(lo), pos(end), a.clone().addScaledVector(dir, d));
}
// Lê o esqueleto. Devolve null quando o modelo não tem os ossos necessários: aí ele fica na pose de descanso, sem arma.
export function read(model) {
  const all = {}; model.traverse(o => { if (o.isBone) all[o.name.replace(/^mixamorig:?/, '')] = o; });
  const need = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head']; for (const s of ['Right', 'Left']) { need.push(s + 'Arm', s + 'ForeArm', s + 'Hand', s + 'UpLeg', s + 'Leg', s + 'Foot'); for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) for (const n of [1, 2, 3]) need.push(s + 'Hand' + f + n); }
  if (need.some(n => !all[n])) return null;
  return { all, rest: Object.values(all).map(b => [b, b.quaternion.clone(), b.position.clone()]) };
}
const fingers = (B, h, k) => [1, 2, 3].map(n => B.all[h + 'Hand' + k + n]);
function frameOf(B, h) { // eixos da mão no mundo: dedos, polegar, palma
  const H = B.all[h + 'Hand'], hp = pos(H), f = pos(B.all[h + 'HandMiddle1']).sub(hp), len = f.length(); f.normalize();
  const t = pos(B.all[h + 'HandIndex1']).sub(pos(B.all[h + 'HandPinky1'])).normalize(), n = (h === 'Right' ? V().crossVectors(t, f) : V().crossVectors(f, t)).normalize();
  if (h === 'Right') t.crossVectors(f, n); else t.crossVectors(n, f); return { H, f, t, n, len };
}
function grip(B, h, at, gq, P, s, pole) {
  const R = h === 'Right', fd = V(...P.f).applyQuaternion(gq).normalize(), nd = V(...P.n).applyQuaternion(gq); nd.addScaledVector(fd, -nd.dot(fd)).normalize();
  const td = R ? V().crossVectors(fd, nd) : V().crossVectors(nd, fd), up = B.all[h + 'Arm'], lo = B.all[h + 'ForeArm'];
  const orient = () => { const c = frameOf(B, h), a = new THREE.Matrix4().makeBasis(fd, td, nd), b = new THREE.Matrix4().makeBasis(c.f, c.t, c.n).transpose(); turn(c.H, Q().setFromRotationMatrix(a.multiply(b))); return c; };
  reach(up, lo, B.all[h + 'Hand'], at, pole); let c = orient();
  const wrist = at.clone().addScaledVector(nd, -(P.r * s + c.len * .14)).addScaledVector(fd, -c.len * P.fr).addScaledVector(td, P.u);
  reach(up, lo, c.H, wrist, pole); c = orient();
  // metade do giro do pulso vai para o antebraço, senão a pele torce toda no punho
  const rest = B.rest.find(r => r[0] === c.H)[1], ax = c.H.position.clone().normalize(), rel = c.H.quaternion.clone().multiply(rest.clone().invert());
  let tw = 2 * Math.atan2(ax.x * rel.x + ax.y * rel.y + ax.z * rel.z, rel.w); tw = Math.atan2(Math.sin(tw), Math.cos(tw));
  turn(lo, Q().setFromAxisAngle(pos(c.H).sub(pos(lo)).normalize(), tw * .5)); orient();
  const sg = R ? 1 : -1;
  for (const k of ['Index', 'Middle', 'Ring', 'Pinky']) fingers(B, h, k).forEach((b, i) => turn(b, Q().setFromAxisAngle(td, sg * P.curl[k][i] * D)));
  fingers(B, h, 'Thumb').forEach((b, i) => turn(b, Q().setFromAxisAngle(fd, -sg * P.curl.Thumb[i] * D)));
}
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
/* yaw = quanto o corpo está virado; o rosto desfaz a maior parte desse giro e olha para quem joga.
   Chamado a cada quadro. root = grupo com o modelo de costas para +Z (o cano aponta para -Z do root); gun = arma já em metros, ou null.
   legs: 0 = pernas da pose de descanso, 1 = pernas da caminhada de entrada (já escritas pelo mixer). */
export function pose(B, root, gun, key, time, legs = 0, yaw = 0) {
  const a = B.all, up = /^(Right|Left)(UpLeg|Leg|Foot|ToeBase)$/;
  for (const [b, q, p] of B.rest) { // tudo parte da pose limpa; na entrada só as pernas ficam com a caminhada
    const leg = up.test(b.name.replace(/^mixamorig:?/, '')); if (leg && legs > 0) b.quaternion.slerp(q, 1 - legs); else { b.quaternion.copy(q); b.position.copy(p); } }
  root.updateMatrixWorld(true);
  const rq = root.getWorldQuaternion(Q()), dir = v => v.clone().applyQuaternion(rq), right = dir(X), fwd = dir(Z).negate();
  const s = Math.sin, breath = s(time * 1.55), slow = s(time * .47), look = s(time * .31 + 1) * .6 + s(time * .83) * .4;
  if (legs < .01) { // peso do corpo: o quadril desloca um pouco e os pés continuam no mesmo ponto do chão
    const feet = ['Right', 'Left'].map(h => [h, pos(a[h + 'Foot']), a[h + 'Foot'].getWorldQuaternion(Q()), pos(a[h + 'Leg']).addScaledVector(fwd, .6)]);
    const move = pos(a.Hips).addScaledVector(right, slow * .011).add(V(0, -.006 + breath * .0015, 0)); a.Hips.position.copy(a.Hips.parent.worldToLocal(move)); a.Hips.updateMatrixWorld(true);
    turn(a.Hips, Q().setFromAxisAngle(fwd, slow * .012));
    for (const [h, p, q, knee] of feet) { reach(a[h + 'UpLeg'], a[h + 'Leg'], a[h + 'Foot'], p, knee); a[h + 'Foot'].quaternion.copy(a[h + 'Foot'].parent.getWorldQuaternion(Q()).invert().multiply(q)); a[h + 'Foot'].updateMatrixWorld(true); }
  }
  const G = gun && GUN[key], tw = G && !G.pist ? .2 : .06;
  for (const b of [a.Spine, a.Spine1, a.Spine2]) { turn(b, Q().setFromAxisAngle(Y, -tw / 3 + slow * .008)); turn(b, Q().setFromAxisAngle(right, breath * .0055)); turn(b, Q().setFromAxisAngle(fwd, -slow * .005)); }
  for (const h of ['Right', 'Left']) { const o = a[h + 'Shoulder']; if (o) turn(o, Q().setFromAxisAngle(fwd, (h === 'Right' ? -1 : 1) * breath * .012)); }
  turn(a.Neck, Q().setFromAxisAngle(Y, (tw - yaw) * .42 + look * .035)); turn(a.Head, Q().setFromAxisAngle(Y, (tw - yaw) * .5 + look * .05)); turn(a.Head, Q().setFromAxisAngle(right, -.015 - breath * .006));
  if (!G) { for (const h of ['Right', 'Left']) { const sg = h === 'Right' ? 1 : -1, sh = pos(a[h + 'Arm']); swing(a[h + 'Arm'], sh, pos(a[h + 'ForeArm']), sh.clone().addScaledVector(right, sg * .22).add(V(0, -1, 0))); swing(a[h + 'ForeArm'], pos(a[h + 'ForeArm']), pos(a[h + 'Hand']), pos(a[h + 'ForeArm']).addScaledVector(fwd, .22).add(V(0, -1, 0))); } return; }
  const chest = pos(a.Spine2), at = chest.clone().addScaledVector(fwd, G.at[0]).addScaledVector(right, G.at[1]).add(V(0, G.at[2] + breath * .004, 0));
  const z = dir(V(...G.dir).normalize()).negate().applyAxisAngle(right, breath * .006), x = V().crossVectors(Y, z).normalize(), y = V().crossVectors(z, x), gq = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  const spot = v => V(...v).sub(V(...G.R)).multiplyScalar(G.s).applyQuaternion(gq).add(at);
  gun.quaternion.copy(rq.clone().invert().multiply(gq)); gun.scale.setScalar(G.s); gun.position.copy(root.worldToLocal(spot([0, 0, 0])));
  const pole = (h, sg, out) => pos(a[h + 'Arm']).addScaledVector(right, sg * out).addScaledVector(fwd, -.22).add(V(0, -.7, 0));
  grip(B, 'Right', at.clone(), gq, HANDS.R, G.s, pole('Right', 1, .55)); grip(B, 'Left', spot(G.L), gq, G.pist ? HANDS.Lp : HANDS.L, G.s, pole('Left', -1, .5));
}
