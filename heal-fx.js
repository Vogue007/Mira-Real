// Magia da recarga de vida: círculo rúnico no chão, coluna de luz e partículas que sobem em espiral.
// Fica em volta de quem está se curando e acompanha o jogador. Uso: start(id), stop(id, completou), step(dt, onde).
import * as THREE from 'three';

const MAX = 6, UP = 34, PLUS = 9; // magias ao mesmo tempo; pontos de luz e sinais de mais em cada uma
const still = matchMedia('(prefers-reduced-motion: reduce)');
let tex = null;
const pool = [], live = new Map(); // live: id -> magia

function paint(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function textures() {
  const ring = paint(256, 256, g => {
    g.translate(128, 128); g.strokeStyle = g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 8;
    for (const [r, w] of [[118, 5], [92, 2.5], [50, 2.5]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
    g.lineWidth = 2.5; for (const o of [0, Math.PI / 3]) { g.beginPath(); for (let i = 0; i < 3; i++) g.lineTo(Math.cos(o + i * Math.PI * 2 / 3) * 92, Math.sin(o + i * Math.PI * 2 / 3) * 92); g.closePath(); g.stroke(); }
    for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * Math.PI / 6); g.translate(0, -105); g.beginPath(); const s = i * 7 % 5; g.moveTo(-5, 6); g.lineTo(0, -6); g.lineTo(5, 6); if (s & 1) g.lineTo(-5, 0); if (s & 2) { g.moveTo(-5, -5); g.lineTo(5, 0); } g.stroke(); g.restore(); }
    g.lineWidth = 9; g.beginPath(); g.moveTo(-17, 0); g.lineTo(17, 0); g.moveTo(0, -17); g.lineTo(0, 17); g.stroke();
  });
  const dot = paint(64, 64, g => { const d = g.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, '#fff'); d.addColorStop(.25, 'rgba(255,255,255,.75)'); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.fillRect(0, 0, 64, 64); });
  const plus = paint(64, 64, g => { g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 9; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.moveTo(16, 32); g.lineTo(48, 32); g.moveTo(32, 16); g.lineTo(32, 48); g.stroke(); });
  const beam = paint(64, 128, g => { const d = g.createLinearGradient(0, 0, 0, 128); d.addColorStop(0, 'rgba(255,255,255,0)'); d.addColorStop(1, 'rgba(255,255,255,.85)'); g.fillStyle = d; g.fillRect(0, 0, 64, 128); g.globalCompositeOperation = 'destination-out'; for (let x = 0; x < 64; x += 8) { g.fillStyle = `rgba(0,0,0,${.15 + x * 5 % 7 * .09})`; g.fillRect(x, 0, 5, 128); } });
  return { ring, dot, plus, beam };
}
const glow = o => ({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, ...o });
function cloud(n, map, size, color) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const p = new THREE.Points(g, new THREE.PointsMaterial(glow({ map, size, color }))); p.frustumCulled = false;
  p.userData.seed = Array.from({ length: n }, (_, i) => [i / n, Math.random() * 6.28, .75 + Math.random() * .5, .8 + Math.random() * .4]); return p;
}
function make() {
  tex ||= textures(); const g = new THREE.Group();
  const flat = (size, color) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial(glow({ map: tex.ring, color, polygonOffset: true, polygonOffsetFactor: -5, side: THREE.DoubleSide }))); m.rotation.x = -Math.PI / 2; g.add(m); return m; };
  const ring = flat(2.5, 0x4dffa6), inner = flat(1.45, 0xffe58a); ring.position.y = .03; inner.position.y = .05;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.82, .95, 2.5, 28, 1, true), new THREE.MeshBasicMaterial(glow({ map: tex.beam, color: 0x22e884, side: THREE.DoubleSide }))); beam.position.y = 1.26; g.add(beam);
  const dots = cloud(UP, tex.dot, .13, 0x8dffc4), plus = cloud(PLUS, tex.plus, .2, 0xfff0a8); g.add(dots, plus);
  return { g, ring, inner, beam, dots, plus, t: 0, end: 0, ok: false, own: false };
}
function rise(p, t, own, count) { // cada ponto nasce no chão e sobe girando, cada vez mais perto do corpo
  const a = p.geometry.attributes.position, R = own ? 1.35 : .95, H = own ? 2.1 : 2.4;
  p.userData.seed.forEach(([at, turn, speed, wide], i) => { if (i >= count) return a.setXYZ(i, 0, -50, 0); const k = (at + t * .42 * speed) % 1, r = R * wide * (1 - k * (own ? .15 : .45)), an = turn + t * 2.2 + k * 4; a.setXYZ(i, Math.cos(an) * r, k * H, Math.sin(an) * r); });
  a.needsUpdate = true;
}
export const HEAL = {
  sample() { const m = make(); pool.push(m); return m.g; }, // para o preparo da arena desenhar uma vez antes da partida
  start(scene, id, own) {
    const old = live.get(id); if (old) end(id, old); if (live.size >= MAX) { const [k, m] = [...live].find(([, m]) => !m.own) || []; if (!m) return; end(k, m); }
    const m = pool.pop() || make(); Object.assign(m, { t: 0, end: 0, ok: false, own: !!own }); m.g.visible = false; scene.add(m.g); live.set(id, m);
  },
  stop(id, ok) { const m = live.get(id); if (m && !m.end) { m.end = m.t; m.ok = !!ok; } },
  // onde(id): { x, y, z, seen }, ou null quando o jogador saiu
  step(dt, onde) {
    for (const [id, m] of live) {
      const p = onde(id); m.t += dt; const out = m.end ? (m.t - m.end) / (m.ok ? .8 : .35) : 0; if (!p || out >= 1 || m.t > 8) { end(id, m); continue; }
      m.g.visible = p.seen; if (!p.seen) continue; m.g.position.set(p.x, p.y, p.z);
      const inn = Math.min(1, m.t / .35), k = inn * (1 - out), big = m.ok ? 1 + out * .9 : 1, calm = still.matches, few = calm || (window.NH_LITE | 0) > 0, pulse = calm ? 1 : .86 + Math.sin(m.t * 7) * .14, t = calm ? 0 : m.t;
      m.ring.rotation.z = t * .9; m.inner.rotation.z = -t * 1.6; m.ring.scale.setScalar(big * (.6 + inn * .4)); m.inner.scale.setScalar(big * (.6 + inn * .4));
      m.ring.material.opacity = .95 * k * pulse; m.inner.material.opacity = .8 * k; m.beam.visible = !m.own; m.beam.rotation.y = t * .7; m.beam.scale.set(big, inn * (1 + out * .3), big); m.beam.position.y = 1.26 * inn; m.beam.material.opacity = .5 * k * pulse;
      m.dots.material.opacity = k; m.plus.material.opacity = k; rise(m.dots, t, m.own, few ? UP / 2 : UP); rise(m.plus, t * .8, m.own, few ? 4 : PLUS);
    }
  },
  clear() { for (const [id, m] of live) end(id, m); },
  get size() { return live.size; },
};
function end(id, m) { m.g.parent?.remove(m.g); live.delete(id); pool.push(m); }
