// Junta os movimentos capturados da biblioteca Microsoft Rocketbox (MIT) num arquivo só, sem esqueleto próprio:
// guarda o giro de cada osso em relação à pose de descanso, e club/people.js aplica em qualquer personagem.
// Uso: node movimentos.mjs <avatar.glb> <pasta dos movimentos> <saida.bin>
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const req = createRequire(process.env.MODULOS || import.meta.url), T = await import(req.resolve('three').replace('.cjs', '.module.js'));
const [avatar, dir, out] = process.argv.slice(2), FPS = 15;
export const BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...['Left', 'Right'].flatMap(s => ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase'].map(b => s + b))];
const BIP = b => ({ Hips: 'Pelvis', Spine: 'Spine', Spine1: 'Spine1', Spine2: 'Spine2', Neck: 'Neck', Head: 'Head' })[b] || (b.startsWith('Left') ? 'L ' : 'R ') + ({ Shoulder: 'Clavicle', Arm: 'UpperArm', ForeArm: 'Forearm', Hand: 'Hand', UpLeg: 'Thigh', Leg: 'Calf', Foot: 'Foot', ToeBase: 'Toe0' })[b.replace(/^(Left|Right)/, '')];
const TAKE = { // nome no jogo: [arquivo, início, duração, repete]
  idle_m: ['m-idle-neutral-01', 0, 11.7, 1], idle_f: ['f-idle-neutral-01', 0, 15.5, 1], look_m: ['m-idle-look-around-01', 0, 4.6, 1], look_f: ['f-idle-look-around-01', 0, 4.5, 1],
  dance1_m: ['m-dancing-cool', 2, 22, 1], dance2_m: ['m-dancing-neutral', 1, 19, 1], dance3_m: ['m-dancing-aggressive', 2, 21, 1], dance1_f: ['f-dancing-cool', 1, 21, 1], dance2_f: ['f-dancing-affective', 2, 24, 1], dance3_f: ['f-dancing-aggressive', 1, 21, 1],
  wave_m: ['m-wave-01', 0, 2.85, 0], wave_f: ['f-wave-01', 0, 3.6, 0], cheer_m: ['m-cheer-01', 0, 4.5, 0], cheer_f: ['f-cheer-01', 0, 4.5, 0], clap_m: ['m-claphands-01', 0, 5, 0], clap_f: ['f-claphands-01', 0, 5, 0], laugh_m: ['m-gestic-laugh-loud', 0, 6, 0], laugh_f: ['f-gestic-laugh-loud', 0, 6, 0],
  sit_m: ['m-sit-chair-idle-neutral-01', 0, 16, 1], sit_f: ['f-sit-chair-idle-neutral-01', 0, 16, 1], sit2_m: ['m-sit-chair-idle-relaxed-01', 0, 16, 1], sit2_f: ['f-sit-chair-idle-relaxed-01', 0, 16, 1],
  talk_m: ['m-gestic-talk-neutral-01', 1, 16, 1], talk_f: ['f-gestic-talk-neutral-01', 1, 16, 1], dj1: ['m-headphones-idle', 0, 16, 1], work: ['m-work-table', 0, 11.3, 1], drink: ['f-drink-idle', 0, 14, 1], listen: ['m-gestic-listen-neutral-01', 1, 15, 1],
};
function open(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n), nodes = j.nodes.map(x => { const o = new T.Object3D(); o.name = x.name || ''; if (x.matrix) new T.Matrix4().fromArray(x.matrix).decompose(o.position, o.quaternion, o.scale); if (x.translation) o.position.fromArray(x.translation); if (x.rotation) o.quaternion.fromArray(x.rotation); if (x.scale) o.scale.fromArray(x.scale); return o; });
  j.nodes.forEach((x, i) => (x.children || []).forEach(c => nodes[i].add(nodes[c]))); const root = new T.Object3D(); nodes.forEach(o => o.parent || root.add(o));
  const acc = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], k = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type]; return new Float32Array(bin.buffer.slice(bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0), bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0) + a.count * k * 4)); };
  const tr = (j.animations?.[0]?.channels || []).map(c => { const s = j.animations[0].samplers[c.sampler], o = nodes[c.target.node], p = c.target.path, q = p === 'rotation', K = q ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack; return new K(o.uuid + (q ? '.quaternion' : p === 'scale' ? '.scale' : '.position'), acc(s.input), acc(s.output)); });
  const by = {}; nodes.forEach(o => by[o.name.replace('Bip01 ', '')] = o); root.updateMatrixWorld(true); return { root, by, clip: tr.length && new T.AnimationClip('a', -1, tr) };
}
const q = o => o.getWorldQuaternion(new T.Quaternion()), p = o => o.getWorldPosition(new T.Vector3()), base = open(avatar), rest = BONES.map(b => q(base.by[BIP(b)])), hip0 = p(base.by.Pelvis), foot = p(base.by['L Foot']), leg = hip0.y - foot.y;
const NEXT = { Arm: 'Forearm', ForeArm: 'Hand', UpLeg: 'Calf', Leg: 'Foot' }, dirs = BONES.map(b => { const k = NEXT[b.replace(/^(Left|Right)/, '')]; return k && p(base.by[(b[0] === 'L' ? 'L ' : 'R ') + k]).sub(p(base.by[BIP(b)])).normalize().toArray().map(v => +v.toFixed(4)); });
console.log('avatar', 'quadril', hip0.toArray(), 'pé', foot.toArray(), 'dedo', p(base.by['L Toe0']).toArray(), dirs[7], dirs[10]);
const clips = {}, data = []; let at = 0, fingers = null;
for (const [name, [file, t0, dur, loop]] of Object.entries(TAKE)) {
  const m = open(path.join(dir, file + '.glb')), mix = new T.AnimationMixer(m.root), h0 = m.by['L Calf'].position.length() + m.by['L Foot'].position.length(); mix.clipAction(m.clip).play(); const legM = h0 * m.by['L Calf'].getWorldScale(new T.Vector3()).x;
  const N = Math.round(dur * FPS), F = loop ? 9 : 0, fr = []; let cx = 0, cz = 0;
  for (let i = 0; i < N + F; i++) { mix.setTime(Math.min(m.clip.duration - .001, t0 + i / FPS)); m.root.updateMatrixWorld(true); const h = p(m.by.Pelvis).divideScalar(legM); cx += h.x / (N + F); cz += h.z / (N + F); fr.push({ h, r: BONES.map((b, k) => q(m.by[BIP(b)]).multiply(rest[k].clone().invert())) }); }
  if (name === 'idle_m') { mix.setTime(1); fingers = {}; for (const [k, o] of Object.entries(m.by)) if (/Finger\d\d?$/.test(k)) fingers['Bip01 ' + k] = o.quaternion.toArray().map(v => +v.toFixed(4)); }
  for (let i = 0; i < F; i++) { const w = i / F, a = fr[N + i], b = fr[i]; b.h.lerpVectors(a.h, b.h, w); b.r = b.r.map((x, k) => a.r[k].clone().slerp(x, w)); } // emenda o fim no começo
  const buf = new Int16Array(N * (BONES.length * 4 + 3)); let c = 0;
  for (let i = 0; i < N; i++) { const f = fr[i]; buf[c++] = (f.h.x - cx) * 16000; buf[c++] = f.h.y * 16000; buf[c++] = (f.h.z - cz) * 16000; f.r.forEach((x, k) => { if (i && x.dot(fr[i - 1].r[k]) < 0) x.set(-x.x, -x.y, -x.z, -x.w); x.toArray().forEach(v => buf[c++] = Math.round(v * 32767)); }); }
  clips[name] = [at, N, loop]; at += buf.length; data.push(Buffer.from(buf.buffer)); console.log(name, N, 'quadril/perna', (fr.reduce((s, f) => s + f.h.y, 0) / fr.length).toFixed(3));
}
const head = Buffer.from(JSON.stringify({ fps: FPS, hip: +(hip0.y / (base.by["L Calf"].position.length() + base.by["L Foot"].position.length()) / base.by["L Calf"].getWorldScale(new T.Vector3()).x).toFixed(4), bones: BONES, dirs, clips, fingers })), pad = Buffer.alloc((4 - (head.length + 4) % 4) % 4, 32), len = Buffer.alloc(4); len.writeUInt32LE(head.length + pad.length);
fs.writeFileSync(out, Buffer.concat([len, head, pad, ...data])); console.log(out, fs.statSync(out).size);
