// Treino pela câmera: alvos que surgem em volta da mira, presos na direção em que o celular aponta.
// Só desenho e pontaria. Munição, som, armas e tela de fim continuam no index.html.
const TIME = 60, PTS = 10, BULL = 25, KEY = 'nh_cam_record';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a);
export let on = false;
let api, W, T, root, tex, list = [], bits = [], look = null, drag = null, n = 0, pts = 0, streak = 0, best = 0, record = false, ends = 0, next = 0, last = 0, shown = '';
const dir = (yaw, pitch, v) => v.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));

function face() { // alvo: anéis vermelhos e brancos, centro dourado e aro luminoso
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.translate(256, 256);
  const disc = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); };
  const rim = g.createRadialGradient(0, 0, 214, 0, 0, 256); rim.addColorStop(0, '#ffca5c'); rim.addColorStop(.35, '#ffb636cc'); rim.addColorStop(1, '#ff8a0000'); disc(256, rim);
  disc(226, '#15161a'); disc(214, '#e8352c'); disc(168, '#f7f3ea'); disc(122, '#e8352c'); disc(76, '#f7f3ea'); disc(44, '#ffca5c');
  g.lineWidth = 3; g.strokeStyle = '#0000003d'; for (const r of [214, 168, 122, 76, 44]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
  g.fillStyle = '#231802'; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 11 : 27, a = i * Math.PI / 5 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
const halfW = () => Math.atan(Math.tan(W.fov() / 2) * innerWidth / innerHeight);
function aim() { const f = new T.Vector3(0, 0, -1).applyQuaternion(W.q); return { yaw: Math.atan2(-f.x, -f.z), pitch: Math.asin(clamp(f.y, -1, 1)), f }; }
function spawn(now) {
  const a = aim(), lv = Math.min(1, n / 25), hw = Math.min(halfW() * .72, .6), hh = Math.min(W.fov() / 2 * .55, .4), v = new T.Vector3();
  let yaw = 0, pitch = 0, ok = false; // dentro do que a câmera mostra, sem nascer na mira nem em cima de outro
  for (let i = 0; i < 12 && !ok; i++) { yaw = a.yaw + rnd(-hw, hw); pitch = clamp(a.pitch + rnd(-hh, hh), -.7, .8); dir(yaw, pitch, v); ok = v.angleTo(a.f) > .12 && list.every(t => t.m.position.angleTo(v) > .2); }
  const m = new T.Group(), disc = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
  const ring = new T.Mesh(new T.RingGeometry(.5, .545, 48), new T.MeshBasicMaterial({ color: 0x5ff2ff, transparent: true, opacity: .9, side: T.DoubleSide, depthWrite: false, toneMapped: false }));
  m.add(disc, ring); m.userData.own = [disc, ring]; W.scene.add(m);
  list.push({ m, ring, yaw, pitch, d: rnd(3.2, 5 + lv * 1.5), size: rnd(.8, 1) - lv * .2, born: now, life: 5200 - lv * 2200, vy: rnd(-1, 1) * (.04 + lv * .22), vp: rnd(-1, 1) * lv * .1, w: rnd(0, 6) });
}
function drop(t) { W.scene.remove(t.m); for (const o of t.m.userData.own) { o.geometry.dispose(); o.material.dispose(); } list.splice(list.indexOf(t), 1); }
function burst(t) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (let i = 0; i < (calm ? 0 : 16); i++) { const m = new T.Mesh(new T.CircleGeometry(rnd(.04, .1) * t.size * 1.4, 3), new T.MeshBasicMaterial({ color: [0xe8352c, 0xf7f3ea, 0xffca5c][i % 3], transparent: true, side: T.DoubleSide, toneMapped: false }));
    m.position.copy(t.m.position); m.quaternion.copy(t.m.quaternion); const a = rnd(0, 6.28), s = rnd(.8, 2.8); W.scene.add(m);
    bits.push({ m, t: 0, spin: rnd(-9, 9), v: new T.Vector3(Math.cos(a) * s, Math.sin(a) * s + .8, rnd(-.6, .6)).applyQuaternion(t.m.quaternion) }); }
}
const radius = t => Math.atan(t.size * .5 / t.d) + .012; // meio grau de folga para a mão que treme
function under() { const { f } = aim(); let b = null, bd = 9; for (const t of list) { const d = f.angleTo(t.m.position); if (d < radius(t) && d < bd) { b = t; bd = d; } } return b && { t: b, d: bd }; }
function screen(t) { const v = t.m.position.clone().applyQuaternion(W.q.clone().invert()), h = Math.tan(W.fov() / 2), behind = v.z > -.01, z = Math.max(.01, Math.abs(v.z)); return { behind, x: innerWidth / 2 * (1 + v.x / z / h / (innerWidth / innerHeight)), y: innerHeight / 2 * (1 - v.y / z / h) }; }
function hit(t, bull) { const p = screen(t); n++; streak++; best = Math.max(best, streak); const v = (bull ? BULL : PTS) + Math.min(10, streak - 1); pts += v; burst(t); drop(t); return { n, pts: v, bull, streak, x: p.x, y: p.y }; }

export function start(o) {
  stop(); api = o; W = o.vm.arWorld(true); if (!W) return; T = W.THREE; tex ||= face(); root = o.root; on = true; n = pts = streak = best = 0; record = false; shown = ''; look = null;
  const now = performance.now(); last = now; ends = now + TIME * 1000 + 900; next = now + 900;
  root.addEventListener('pointerdown', down); root.addEventListener('pointermove', move); for (const e of ['pointerup', 'pointercancel']) root.addEventListener(e, up);
  api.feed('Mova o celular até a mira ficar sobre o alvo e atire');
}
export function stop() {
  if (!on) return; on = false; for (const t of [...list]) drop(t); for (const b of bits) kill(b); bits = []; drag = null; api.vm.arWorld(false);
  root.removeEventListener('pointerdown', down); root.removeEventListener('pointermove', move); for (const e of ['pointerup', 'pointercancel']) root.removeEventListener(e, up);
}
const kill = b => { W.scene.remove(b.m); b.m.geometry.dispose(); b.m.material.dispose(); };
export function result() { return { n, pts, best, record }; }
// Sem sensor de movimento (computador ou permissão negada): arrasta a tela para mirar.
function down(e) { if (api.vm.hasOrient() || e.target.closest('button,#pausem')) return; const a = aim(); look ||= { yaw: a.yaw, pitch: a.pitch }; drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; }
function move(e) { if (!drag || drag.id !== e.pointerId || api.vm.hasOrient()) return; const k = W.fov() / innerHeight * 1.3; look.yaw -= (e.clientX - drag.x) * k; look.pitch = clamp(look.pitch - (e.clientY - drag.y) * k, -1.2, 1.2); drag.x = e.clientX; drag.y = e.clientY; W.q.setFromEuler(new T.Euler(look.pitch, look.yaw, 0, 'YXZ')); }
function up(e) { if (drag?.id === e.pointerId) drag = null; }

export function frame(g) { // a cada quadro; devolve o alvo que está na mira
  const now = performance.now(), dt = Math.min(.05, (now - last) / 1000), paused = document.getElementById('pausem').classList.contains('on'); if (paused || now - last > 1000) { const gap = now - last; ends += gap; next += gap; for (const t of list) t.born += gap; } last = now; if (paused) return null; // pausa e tela apagada não gastam o tempo
  const left = Math.max(0, Math.ceil((ends - now) / 1000)), text = Math.min(TIME, left) + '|' + n; if (text !== shown) { shown = text; api.hud(Math.min(TIME, left), n); }
  if (now >= ends) { let old = 0; try { old = +localStorage.getItem(KEY) || 0; if (pts > old) localStorage.setItem(KEY, pts); } catch (e) {} record = pts > old && old > 0; api.end(); return null; }
  if (!look && !api.vm.hasOrient() && now > ends - TIME * 1000 + 1500) { const a = aim(); look = { yaw: a.yaw, pitch: a.pitch }; api.feed('Sem sensor de movimento: arraste a tela para mirar'); }
  const max = n < 5 ? 1 : n < 14 ? 2 : 3; if (now >= next && list.length < max) { spawn(now); next = now + (n < 5 ? 350 : 550); }
  for (const t of [...list]) {
    const age = now - t.born, k = age / t.life; if (k >= 1) { streak = 0; drop(t); continue; }
    t.yaw += t.vy * dt; t.pitch = clamp(t.pitch + t.vp * dt, -.9, .9); dir(t.yaw, t.pitch, t.m.position).multiplyScalar(t.d); t.m.lookAt(0, 0, 0); t.m.rotateZ(Math.sin(now / 500 + t.w) * .08);
    const inn = Math.min(1, age / 260), pop = 1 + 2.7 * (inn - 1) ** 3 + 1.7 * (inn - 1) ** 2, out = k > .94 ? (1 - k) / .06 : 1; t.m.scale.setScalar(Math.max(.001, t.size * pop * out));
    t.ring.scale.setScalar(1 + (1 - k) * .45); t.ring.material.color.setHex(k > .7 ? 0xff5a4d : 0x5ff2ff); // o aro fecha: quando encosta, o alvo some
    const p = screen(t), W2 = innerWidth, H2 = innerHeight; if (p.behind || p.x < 0 || p.x > W2 || p.y < 0 || p.y > H2) arrow(g, p, W2, H2);
  }
  for (const b of [...bits]) { b.t += dt; if (b.t > .7) { kill(b); bits.splice(bits.indexOf(b), 1); continue; } b.v.y -= 5 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotateZ(b.spin * dt); b.m.material.opacity = 1 - b.t / .7; }
  return under()?.t || null;
}
function arrow(g, p, w, h) { // alvo fora da tela: seta na borda
  const m = 40, dx = p.x - w / 2, dy = p.y - h / 2, k = Math.min((w / 2 - m) / Math.abs(dx || 1e-3), (h / 2 - m) / Math.abs(dy || 1e-3));
  g.save(); g.translate(w / 2 + dx * k, h / 2 + dy * k); g.rotate(Math.atan2(dy, dx)); g.fillStyle = '#ffca5c'; g.strokeStyle = '#000a'; g.lineWidth = 3; g.beginPath(); g.moveTo(16, 0); g.lineTo(-10, -13); g.lineTo(-4, 0); g.lineTo(-10, 13); g.closePath(); g.stroke(); g.fill(); g.restore();
}
export function shoot() { const u = under(); if (!u) { streak = 0; return null; } return hit(u.t, u.d < Math.atan(u.t.size * .1 / u.t.d) + .006); }
export function blast() { const { f } = aim(); return list.filter(t => f.angleTo(t.m.position) < .35).map(t => hit(t, false)); }
