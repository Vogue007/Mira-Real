// "Meu personagem" na cidade: o corpo comum da NH Store, vestido e com o visual da pessoa, no mesmo formato de corpo que a cidade já usa para os operadores (club/people.js).
import * as THREE from 'three';
import { criarCorpo } from '../loja/corpo.js?v=4';
import { aparencia, comDancas } from './aparencia.js?v=1';
const EM_CIMA = /^(Spine|Neck|Head|LeftShoulder|LeftArm|LeftForeArm|LeftHand|RightShoulder|RightArm|RightForeArm|RightHand)/, V = () => new THREE.Vector3();

async function comAvatar(c, av) { const [{ porAvatar }, { baixaAvatar }] = await Promise.all([import('../avatar/corpo.js?v=1'), import('../avatar/meu.js?v=1')]), u = await baixaAvatar(window.NHW, av.files[av.variant + '.glb']); try { const r = await porAvatar(c, u); if (r?.tom != null) await c.pele(r.tom); } finally { URL.revokeObjectURL(u); } }

export async function criarPedestre({ eu, scene, glow, leve = false, cache = new Map() }) {
  const av = eu.avatar, inteiro = av?.variant === 'inteiro', visto = l => av ? { ...l, hair: '', beard: '', tats: inteiro ? [] : l.tats } : l; // com avatar, cabelo e barba são os dele; o de corpo inteiro também traz a roupa
  const c = await criarCorpo({ corpo: eu.body, pele: eu.skin, balanco: !leve, cache, tecido: leve ? false : undefined }); try { await Promise.all([comDancas(c), aparencia(c, visto(eu.look || {}), { leve }), ...Object.entries(inteiro ? {} : eu.veste || {}).map(([s, u]) => c.vestir(s, u))]); if (av) await comAvatar(c, av); } catch (e) { c.descartar(); throw e; }
  const root = new THREE.Group(), holder = new THREE.Group(), m = c.raiz.children[0]; holder.rotation.y = Math.PI; holder.add(c.raiz); root.add(holder);
  // metros por segundo de cada passo: o quanto o pé vai e volta
  const pe = c.ossos.RightFoot, passo = {}; for (const [k, n] of [['walk', 2], ['run', 3]]) { if (!c.clips[k]) continue; const z = []; for (let i = 0; i < 12; i++) { c.fixar(k, i / 12); z.push(pe.getWorldPosition(V()).z); } passo[k] = (Math.max(...z) - Math.min(...z)) * n / c.clips[k].duration; }
  c.raiz.traverse(o => { if (o.isMesh) o.castShadow = false; });
  const mx = new THREE.AnimationMixer(m), ac = {}, cima = {}, get = k => ac[k] ||= mx.clipAction(c.clips[k]), sm = new THREE.MeshBasicMaterial({ map: glow, color: 0, transparent: true, opacity: .62, depthWrite: false }), sg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), manchas = [1.05, .42, .42].map((s, i) => { const o = new THREE.Mesh(sg, sm); o.scale.set(s, 1, s * (i ? 1.25 : .9)); root.add(o); return o; }), pes = [c.ossos.LeftFoot, pe], v = V(); let cur = '', over = null;
  c.clips.nada = new THREE.AnimationClip('nada', 1, []); c.fixar('nada', 0); // daqui em diante quem anima é este misturador; o do corpo só cuida do tecido
  c.tocar = c.fixar = () => {}; scene.add(root);
  const self = { root, holder, corpo: c, sex: eu.body, eu, lift: 0, busy: 0, upper: false, get anim() { return cur; },
    play(k, fade = .28) { if (cur === k || !c.clips[k]) return; const a = get(k); a.reset().setEffectiveWeight(1).setLoop(THREE.LoopRepeat).fadeIn(cur ? fade : 0).play(); if (cur) ac[cur].fadeOut(fade); cur = k; },
    once(k, sup) { const c0 = c.clips[k]; if (!c0) return; over?.fadeOut(.2); let x = c0; if (sup) { x = cima[k]; if (!x) { x = cima[k] = c0.clone(); x.tracks = x.tracks.filter(t => EM_CIMA.test(t.name.replace(/^mixamorig:?/, '')) && t.name.endsWith('quaternion')); } } const a = mx.clipAction(x); a.reset().setLoop(THREE.LoopOnce).setEffectiveWeight(1).fadeIn(.2).play(); over = a; if (!sup && cur) ac[cur].fadeOut(.2); self.busy = c0.duration - .3; self.upper = sup; },
    stop() { if (!over) return; over.fadeOut(.25); over = null; self.busy = 0; if (!self.upper && cur) ac[cur].reset().fadeIn(.25).play(); },
    speed(k, s) { if (ac[k] && passo[k]) ac[k].timeScale = THREE.MathUtils.clamp(s / passo[k], .6, 1.9); },
    tempo(k) { return ac[k]?.time || 0; }, poe(k, t) { if (ac[k]) ac[k].time = t; },
    tick(dt) { c.tick(dt, d => mx.update(d)); if (self.busy > 0 && (self.busy -= dt) <= 0) self.stop(); holder.position.y += (self.lift - holder.position.y) * Math.min(1, dt * 9); root.updateMatrixWorld(true); manchas[0].position.set(0, .012, 0); pes.forEach((f, i) => { f.getWorldPosition(v); root.worldToLocal(v); manchas[i + 1].position.set(v.x, .014, v.z - .08); manchas[i + 1].visible = v.y < .32; }); },
    headPos(o) { return c.ossos.Head.getWorldPosition(o); }, visual: l => aparencia(c, visto(l), { leve }), vestir: (s, u) => c.vestir(s, u), pele: i => c.pele(i),
    remove() { mx.stopAllAction(); mx.uncacheRoot(m); c.descartar(); root.removeFromParent(); sm.dispose(); sg.dispose(); } };
  return self;
}
