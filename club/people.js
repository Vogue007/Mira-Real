// Pessoas do Club: operadores dos jogadores (sem arma), DJ, atendente e figurantes.
// Os movimentos capturados ficam em movimentos.bin e são adaptados aqui ao esqueleto de cada personagem.
import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js';
import { clone } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/SkeletonUtils.js';
import { EXTRAS, SEATS, WALK, RUN } from './layout.js?v=1';

export const CHARS = { luna: ['lunar', 'f'], raven: ['shadow', 'm'], atlas: ['obsidian', 'm'], maya: ['ember', 'f'], kaio: ['neon', 'm'] };
export const DANCES = ['dance1', 'dance2', 'dance3'], ONCE = ['wave', 'clap', 'cheer', 'laugh'];
const Q = () => new THREE.Quaternion(), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), SEAT_REF = .47;
const BIP = b => 'Bip01_' + (({ Hips: 'Pelvis', Neck: 'Neck', Head: 'Head' })[b] || (/^Spine/.test(b) ? b : (b[0] === 'L' ? 'L_' : 'R_') + ({ Shoulder: 'Clavicle', Arm: 'UpperArm', ForeArm: 'Forearm', Hand: 'Hand', UpLeg: 'Thigh', Leg: 'Calf', Foot: 'Foot', ToeBase: 'Toe0' })[b.replace(/^(Left|Right)/, '')]));
const NEXT = { Arm: 'ForeArm', ForeArm: 'Hand', UpLeg: 'Leg', Leg: 'Foot' }, UPPER = /^(Spine|Neck|Head|LeftShoulder|LeftArm|LeftForeArm|LeftHand|RightShoulder|RightArm|RightForeArm|RightHand)/;

// mais = outro arquivo no mesmo formato de movimentos.bin (a cidade usa para andar e dançar), um endereço ou uma lista; dancas = movimentos a mais que todo operador sabe fazer; gente = pasta dos figurantes
export async function createPeople({ scene, glow, low = false, base, mais = null, dancas = [] }) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), at = p => new URL(p, base).href, files = new Map(), all = new Set(), geos = new Set(), texs = new Set();
  const raw = await fetch(at('club/assets/movimentos.bin')).then(r => { if (!r.ok) throw Error('movimentos'); return r.arrayBuffer(); }), n = new DataView(raw).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), W = H.bones.length * 4 + 3; let D = new Int16Array(raw, 4 + n);
  for (const arq of [mais].flat().filter(Boolean)) { const r2 = await fetch(at(arq)).then(r => { if (!r.ok) throw Error('movimentos'); return r.arrayBuffer(); }), n2 = new DataView(r2).getUint32(0, true), H2 = JSON.parse(new TextDecoder().decode(new Uint8Array(r2, 4, n2))), D2 = new Int16Array(r2, 4 + n2), all2 = new Int16Array(D.length + D2.length); all2.set(D); all2.set(D2, D.length); for (const [k, [o, N, l]] of Object.entries(H2.clips)) H.clips[k] = [o + D.length, N, l]; D = all2; }
  const boneOf = model => { const m = {}; model.traverse(o => { if (o.isBone || /^(mixamorig|Bip01)/.test(o.name)) m[o.name.replace(/^mixamorig:?/, '').replace(/ /g, '_')] = o; }); return b => m[b] || m[BIP(b)]; };
  // Giro no mundo = movimento × ajuste entre as poses de descanso × descanso do personagem
  function retarget(model, names) {
    const B = boneOf(model), bones = H.bones.map(B), list = []; if (bones.some(b => !b)) throw Error('esqueleto sem ' + H.bones.filter(b => !B(b))); model.updateMatrixWorld(true);
    const wq = o => o.getWorldQuaternion(Q()), wp = o => o.getWorldPosition(V()), rest = bones.map(wq), leg = wp(B('LeftUpLeg')).distanceTo(wp(B('LeftLeg'))) + wp(B('LeftLeg')).distanceTo(wp(B('LeftFoot'))), hips = bones[0], h0 = wp(hips), pq = wq(hips.parent).invert();
    const base = H.bones.map((b, i) => { const k = NEXT[b.replace(/^(Left|Right)/, '')]; if (!k) return rest[i]; const d = wp(B(b.match(/^(Left|Right)/)[0] + k)).sub(wp(bones[i])).normalize(); return Q().setFromUnitVectors(d, V(...H.dirs[i])).multiply(rest[i]); });
    const chain = bones.map(b => { const mid = Q(); let p = b.parent; while (p && !bones.includes(p)) { mid.premultiply(p.quaternion); p = p.parent; } return p ? [bones.indexOf(p), mid] : [-1, wq(b.parent)]; });
    for (const name of names) {
      const [o, N, loop] = H.clips[name], M = N + (loop ? 1 : 0), times = new Float32Array(M), pos = new Float32Array(M * 3), rot = bones.map(() => new Float32Array(M * 4)), now = bones.map(Q), par = Q(), q = Q(), v = V();
      for (let f = 0; f < M; f++) { let c = o + (f % N) * W; times[f] = f / H.fps; v.set(D[c++] / 16000 * leg, (D[c++] / 16000 - H.hip) * leg, D[c++] / 16000 * leg).add(h0); hips.parent.worldToLocal(v); v.toArray(pos, f * 3);
        for (let i = 0; i < bones.length; i++) { now[i].set(D[c++], D[c++], D[c++], D[c++]).normalize().multiply(base[i]); const [p, mid] = chain[i]; if (p < 0) par.copy(mid); else par.copy(now[p]).multiply(mid); q.copy(par.invert()).multiply(now[i]); if (f) { const r = rot[i], k = (f - 1) * 4; if (r[k] * q.x + r[k + 1] * q.y + r[k + 2] * q.z + r[k + 3] * q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); } q.toArray(rot[i], f * 4); } }
      list.push(new THREE.AnimationClip(name.replace(/_[mf]$/, ''), M / H.fps - (loop ? 1 / H.fps : 0), [new THREE.VectorKeyframeTrack(hips.name + '.position', times, pos), ...bones.map((b, i) => new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', times, rot[i]))]));
    }
    return list;
  }
  const load = (path, make) => { if (!files.has(path)) files.set(path, loader.loadAsync(at(path)).then(make).catch(e => { files.delete(path); throw e; })); return files.get(path); };
  const track = m => m.traverse(o => { if (!o.isMesh) return; o.frustumCulled = false; geos.add(o.geometry); geos.add(o.material); for (const v of Object.values(o.material)) if (v?.isTexture) texs.add(v); });
  const fit = (m, h) => { m.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(m), s = h / (b.max.y - b.min.y); m.scale.multiplyScalar(s); m.position.y -= b.min.y * s; };
  // metros por segundo de um passo: o quanto o pé direito vai e volta
  const passo = (m, c, n) => { const probe = clone(m), mx = new THREE.AnimationMixer(probe), f = boneOf(probe)('RightFoot'), z = []; mx.clipAction(c).play(); for (let i = 0; i < 16; i++) { mx.setTime(c.duration * i / 16); probe.updateMatrixWorld(true); z.push(f.getWorldPosition(V()).z); } mx.uncacheRoot(probe); return (Math.max(...z) - Math.min(...z)) * n / c.duration; };
  // char: um operador, ou 'p|código|corpo' para um personagem do catálogo (personagens.js)
  function operator(char, hd) {
    const pr = /^p\|([a-z]{2,24})\|([mf])$/.exec(char), [file, sex] = pr ? pr.slice(1) : CHARS[char] || CHARS.atlas; return load(pr ? `models/chars/${file}.glb?v=1` : hd && !low ? `models/chars/${file}.glb?v=clube` : `club/assets/operadores/${file}.glb`, g => {
      const m = g.scene; fit(m, 1.78); track(m); m.traverse(o => { if (o.isMesh) o.material.envMapIntensity = .85; }); m.updateMatrixWorld(true); const rb = boneOf(m), repouso = { p: {}, q: {} }; for (const k of ['RightArm', 'RightForeArm', 'RightHand']) { repouso.p[k] = rb(k).getWorldPosition(V()); repouso.q[k] = rb(k).getWorldQuaternion(Q()); }
      const find = n => g.animations.find(c => c.name.toLowerCase() === n), walk = sex === 'f' && find('walking_woman') || find('walking'), run = find('running'), hip = boneOf(m)('Hips').name;
      for (const t of walk.tracks) if (/Hand(Thumb|Index|Middle|Ring|Pinky)\d\.quaternion$/.test(t.name)) { const b = m.getObjectByName(t.name.split('.')[0]); if (b) b.quaternion.fromArray(t.values, 0); }
      const names = ['idle', 'look', ...DANCES, ...ONCE, 'sit', 'sit2', 'talk'].map(k => k + '_' + sex).concat(dancas), clips = retarget(m, names), stride = {};
      for (const [k, c0] of [['walk', walk], ['run', run]]) { const c = c0.clone(); c.name = k; const z0 = c.tracks.reduce((s, t) => Math.min(s, t.times[0]), 9); for (const t of c.tracks) { t.times = t.times.map(x => x - z0); if (t.name === hip + '.position') for (let i = 3; i < t.values.length; i += 3) { t.values[i] = t.values[0]; if (Math.abs(t.values[i + 2] - t.values[2]) > 1e-6 && /^(mixamorig)/.test(hip)) t.values[i + 2] = t.values[2]; } } c.tracks = c.tracks.filter(t => !t.name.endsWith('.scale')); c.resetDuration(); clips.push(c);
        stride[k] = passo(m, c, k === 'run' ? 3 : 2); }
      return { m, clips, stride, sex, repouso };
    });
  }
  // Corpo da NH Store com as roupas da conta, no lugar do operador. roupas = { top, bottom, shoes } já com o endereço do arquivo.
  let loja = null; const pecas = new Map();
  async function vestido({ corpo, pele, roupas, tecido = 0 }) {
    loja ||= import('../loja/corpo.js?v=4'); const L = await loja, c = await L.criarCorpo({ corpo, pele, tecido: tecido || false, balanco: false, solto: true, cache: pecas });
    try { const m = c.raiz; m.updateMatrixWorld(true); const clips = [...Object.values(c.clips), ...retarget(m, dancas)], rb = boneOf(m), repouso = { p: {}, q: {} }; for (const k of ['RightArm', 'RightForeArm', 'RightHand']) { repouso.p[k] = rb(k).getWorldPosition(V()); repouso.q[k] = rb(k).getWorldQuaternion(Q()); }
      const probe = (k, n) => { const c0 = c.clips[k], mx = new THREE.AnimationMixer(m), f = rb('RightFoot'), z = []; mx.clipAction(c0).play(); for (let i = 0; i < 16; i++) { mx.setTime(c0.duration * i / 16); m.updateMatrixWorld(true); z.push(f.getWorldPosition(V()).z); } mx.stopAllAction(); mx.uncacheRoot(m); m.updateMatrixWorld(true); return (Math.max(...z) - Math.min(...z)) * n / c0.duration; }, stride = { walk: probe('walk', 2), run: probe('run', 3) };
      await Promise.all(Object.entries(roupas).map(([s, u]) => u && c.vestir(s, u).catch(e => console.warn('peça', s, e)))); m.traverse(o => { if (o.isMesh) { o.frustumCulled = false; if (o.material.envMapIntensity != null) o.material.envMapIntensity = .85; } });
      return { m, clips, stride, sex: corpo, repouso, vivo: c }; } catch (e) { c.descartar(); throw e; }
  }
  const extra = (model, names) => load(model.includes('/') ? model + '.glb' : `club/assets/gente/${model}.glb`, g => { const m = g.scene; m.updateMatrixWorld(true); track(m); m.traverse(o => { if (o.isMesh) { o.material.envMapIntensity = .5; o.material.roughness = .8; } }); const B = {}; m.traverse(o => { B[o.name.replace(/ /g, '_')] = o; }); for (const [k, q] of Object.entries(H.fingers)) B[k.replace(/ /g, '_')]?.quaternion.fromArray(q); const clips = retarget(m, names), stride = {}, w = clips.find(c => c.name === 'walk'); if (w) stride.walk = passo(m, w, 2); return { m, clips, stride, sex: model.split('/').pop()[0] === 'f' ? 'f' : 'm' }; });
  // sombra de contato: manchas suaves no corpo e nos pés
  const shMat = new THREE.MeshBasicMaterial({ map: glow, color: 0, transparent: true, opacity: .62, depthWrite: false }), shGeo = new THREE.PlaneGeometry(1, 1); shGeo.rotateX(-Math.PI / 2); geos.add(shMat); geos.add(shGeo);
  const upperClip = new Map();
  function body(src) {
    const root = new THREE.Group(), m = src.vivo ? src.m : clone(src.m), holder = new THREE.Group(); holder.rotation.y = Math.PI; holder.add(m); root.add(holder); scene.add(root); const mixer = new THREE.AnimationMixer(m), B = boneOf(m), blobs = [1.05, .42, .42].map((s, i) => { const o = new THREE.Mesh(shGeo, shMat); o.scale.set(s, 1, s * (i ? 1.25 : .9)); o.renderOrder = 0; root.add(o); return o; }), head = B('Head'), feet = [B('LeftFoot'), B('RightFoot')], act = {}; root.updateMatrixWorld(true); const headRest = head.getWorldQuaternion(Q()).invert().multiply(holder.quaternion); let cur = '', over = null, idleT = 6 + Math.random() * 8;
    const get = name => act[name] ||= mixer.clipAction(src.clips.find(c => c.name === name)), v = V(), self = {
      root, holder, head, headRest, osso: B, repouso: src.repouso, sex: src.sex, get anim() { return cur; }, lift: 0,
      play(name, fade = .28) { if (cur === name || !src.clips.some(c => c.name === name)) return; const a = get(name); a.reset().setEffectiveWeight(1).setLoop(THREE.LoopRepeat).fadeIn(cur ? fade : 0).play(); if (cur) act[cur].fadeOut(fade); cur = name; },
      // gesto de uma vez só: por cima do que estiver tocando; sentado, só da cintura para cima
      once(name, upper) { const c0 = src.clips.find(c => c.name === name); if (!c0) return; if (over) over.fadeOut(.2); let c = c0; if (upper) { const k = src.m.uuid + name; if (!upperClip.has(k)) { const names = new Set(H.bones.filter(b => UPPER.test(b)).map(b => boneOf(src.m)(b).name)), x = c0.clone(); x.tracks = x.tracks.filter(t => names.has(t.name.split('.')[0]) && t.name.endsWith('quaternion')); upperClip.set(k, x); } c = upperClip.get(k); }
        const a = mixer.clipAction(c); a.reset().setLoop(THREE.LoopOnce).setEffectiveWeight(1).fadeIn(.2).play(); over = a; if (!upper && cur) act[cur].fadeOut(.2); self.busy = c.duration - .3; self.upper = upper; },
      stop() { if (!over) return; over.fadeOut(.25); over = null; self.busy = 0; if (!self.upper && cur) act[cur].reset().fadeIn(.25).play(); }, busy: 0,
      speed(k, s) { if (act[k] && src.stride[k]) act[k].timeScale = THREE.MathUtils.clamp(s / src.stride[k], .6, 1.9); },
      tick(dt) { const vivo = src.vivo && !self.longe; if (!vivo) mixer.update(dt); if (self.busy > 0 && (self.busy -= dt) <= 0) self.stop(); holder.position.y += (self.lift - holder.position.y) * Math.min(1, dt * 9); if (cur === 'idle' && !over && (idleT -= dt) < 0) { idleT = 9 + Math.random() * 9; self.once('look', true); }
        root.updateMatrixWorld(true); if (vivo) src.vivo.tick(dt, x => mixer.update(x)); /* por dentro: o salto é refeito depois do movimento */ root.getWorldPosition(v); const gy = v.y; blobs[0].position.set(0, .012, 0); feet.forEach((f, i) => { f.getWorldPosition(v); root.worldToLocal(v); blobs[i + 1].position.set(v.x, .014, v.z - .08); blobs[i + 1].visible = v.y < .32; }); if (self.lift > .1) blobs[0].position.y = .012; },
      headPos(o) { return head.getWorldPosition(o); }, remove() { mixer.stopAllAction(); mixer.uncacheRoot(m); root.removeFromParent(); if (src.vivo) src.vivo.descartar(); else m.traverse(o => o.isSkinnedMesh && o.skeleton.dispose()); all.delete(self); },
    }; all.add(self); return self;
  }
  async function addExtras() {
    const out = [], seat = Object.fromEntries(SEATS.map(s => [s.id, s]));
    await Promise.all(EXTRAS.filter(e => !low || e.core).map(async e => { const b = body(await extra(e.model, e.clips)), s = seat[e.seat]; if (s) { b.root.position.set(s.x, 0, s.z); b.root.rotation.y = s.yaw; b.lift = s.y - SEAT_REF; b.holder.position.y = b.lift; } else { b.root.position.set(e.x, e.y || 0, e.z); b.root.rotation.y = e.yaw; } b.play(e.clips[0].replace(/_[mf]$/, '')); b.tick(Math.random() * 6);
      if (e.id === 'dj') { const g = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: .4 }), gold = new THREE.MeshStandardMaterial({ color: 0xd9963f, metalness: 1, roughness: .3 }), band = new THREE.TorusGeometry(.098, .011, 8, 24, Math.PI), cup = new THREE.CylinderGeometry(.043, .043, .034, 18).rotateZ(Math.PI / 2), rim = new THREE.CylinderGeometry(.03, .03, .038, 18).rotateZ(Math.PI / 2); g.add(new THREE.Mesh(band, dark)); for (const s of [-1, 1]) { const a = new THREE.Mesh(cup, dark), r = new THREE.Mesh(rim, gold); a.position.set(s * .098, -.012, 0); r.position.copy(a.position); g.add(a, r); } [dark, gold, band, cup, rim].forEach(x => geos.add(x)); b.hat = g; scene.add(g); }
      b.info = e; b.next = 14 + Math.random() * 8; out.push(b); })); const p = V(), q = Q(), up = V(0, .085, .012);
    return { list: out, tick(dt, f) { out.forEach((b, i) => { if (low && (f + i) % 2) return; b.tick(low ? dt * 2 : dt); if (b.info.clips.length > 1 && (b.next -= dt) < 0) { b.next = 15 + Math.random() * 6; b.play(b.info.clips[b.anim === b.info.clips[0].replace(/_[mf]$/, '') ? 1 : 0].replace(/_[mf]$/, ''), .7); }
      if (b.hat) { b.head.getWorldQuaternion(q).multiply(b.headRest); b.headPos(p); b.hat.quaternion.copy(q); b.hat.position.copy(p).add(up.clone().applyQuaternion(q)); } }); } };
  }
  return { operator, vestido, extra, body, addExtras, seatRef: SEAT_REF, dispose() { [...all].forEach(b => b.remove()); geos.forEach(x => x.dispose()); texs.forEach(t => { t.dispose(); t.image?.close?.(); }); files.clear(); upperClip.clear(); loja?.then(L => L.esvaziar(pecas)).catch(() => {}); } };
}
export const speedOf = r => r ? RUN : WALK;
