// Campo de Honra na partida: carrega o mapa novo, acompanha a barreira, avisos, placar, minimapa e qualidade gráfica.
// O servidor decide o tamanho da área e a posição de cada um; aqui as mesmas contas servem só para mostrar sem atraso.
import { FIELD } from './honor-config.js?v=1';
import { SIZE } from './honor-build.js?v=1';
import { KEY as PLACE, NAME, LAYOUT, BOXES, BUILDINGS, BUSHES, WORLD, usePlace } from './honor-place.js?v=1'; // sempre os do mapa em uso
import { placeOf } from './honor-maps.js?v=1';
import { progress, radiusAt, closingSpeed, nextLimit, pressIn } from './honor-field.js?v=1';
import { createSounds } from './honor-sound.js?v=1';
import { createPost } from './honor-post.js?v=2';

const tr = s => window.NHI18N ? NHI18N.tr(s) : s, smooth = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
// ================= Qualidade =================
const KEY = 'nh_gfx', NAMES = { auto: 'Automática', low: 'Baixa', medium: 'Média', high: 'Alta' };
export const quality = { get value() { try { const v = localStorage.getItem(KEY); return NAMES[v] ? v : 'auto'; } catch (e) { return 'auto'; } }, set value(v) { try { localStorage.setItem(KEY, v); } catch (e) {} } };
function pickTier() {
  if (window.NH_LITE) return 'low'; if (quality.value !== 'auto') return quality.value;
  if (matchMedia('(pointer:coarse)').matches) return (navigator.deviceMemory || 6) < 4 || (navigator.hardwareConcurrency || 6) < 6 ? 'low' : 'medium';
  const gl = window.VM3?.renderer?.getContext(), x = gl?.getExtension('WEBGL_debug_renderer_info'), gpu = x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; return /swiftshader|llvmpipe|basic render/i.test(gpu) ? 'low' : /intel|uhd|iris/i.test(gpu) ? 'medium' : 'high';
}
export function qualityPicker(box, onChange) {
  const d = document.createElement('div'); d.className = 'honorGfx'; d.innerHTML = `<b>Qualidade gráfica</b><div role="group" aria-label="Qualidade gráfica">${Object.entries(NAMES).map(([k, v]) => `<button type="button" data-q="${k}">${v}</button>`).join('')}</div><small>Mais bonito pesa mais no aparelho. Os obstáculos e os esconderijos são iguais em todas.</small>`;
  const paint = () => d.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.q === quality.value)); d.onclick = e => { const b = e.target.closest('[data-q]'); if (!b) return; quality.value = b.dataset.q; paint(); onChange?.(); }; paint(); box.append(d); return d;
}

// ================= Minimapa =================
const PX = NHUD.PX, FULL = 792, K = FULL / SIZE, at = v => (v + SIZE / 2) * K; let canvas = null, drawn = 0; const bases = new Map();
function ground() { // desenho fixo, feito uma vez por mapa; norte (-z) para cima
  const c = document.createElement('canvas'); c.width = c.height = FULL; const g = c.getContext('2d'), { ROADS, TRAILS, RAILS = [] } = LAYOUT, P = PAPER[PLACE]; g.fillStyle = P.floor; g.fillRect(0, 0, FULL, FULL); g.lineCap = g.lineJoin = 'round';
  const line = (l, color, w) => { g.strokeStyle = color; g.lineWidth = w * K; g.beginPath(); l.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](at(x), at(z))); g.stroke(); };
  const rect = (b, w, d, color) => { g.save(); g.translate(at(b.x), at(b.z)); g.rotate(Math.atan2(b.s, b.c)); g.fillStyle = color; g.fillRect(-w / 2, -d / 2, w, d); g.restore(); };
  P.under?.(g, line); for (const t of TRAILS) line(t, P.trail[0], P.trail[1]); for (const t of ROADS) line(t, P.road[0], P.road[1]); for (const t of RAILS) { line(t, '#6d5b4a', 2.6); line(t, '#b9b3a8', .9); }
  g.fillStyle = P.bush; for (const [x, z, s] of BUSHES) { g.beginPath(); g.arc(at(x), at(z), s * K * .8, 0, 7); g.fill(); }
  for (const b of BOXES) { const color = P.look[b.kind]; if (!color) continue; if (b.kind === 'tree') { g.fillStyle = color; g.beginPath(); g.arc(at(b.x), at(b.z), 1.5 * K, 0, 7); g.fill(); continue; } rect(b, Math.max(2, b.hw * 2 * K), Math.max(2, b.hd * 2 * K), color); }
  for (const b of BUILDINGS) { if (P.skip.includes(b.type)) continue; rect(b, b.w * K + P.edge * 2, b.d * K + P.edge * 2, P.line); rect(b, b.w * K, b.d * K, P.roofs[b.type] || P.roofs.other[(b.v || 0) % P.roofs.other.length]); }
  g.fillStyle = '#23211f'; g.beginPath(); g.arc(at(0), at(0), 14 * K, 0, 7); g.fill(); g.strokeStyle = '#d9a441'; g.lineWidth = 2; for (const r of [7, 11, 13.4]) { g.beginPath(); g.arc(at(0), at(0), r * K, 0, 7); g.stroke(); } return c;
}
// Cores do minimapa de cada mapa.
const PAPER = {
  vale: { floor: '#56733c', trail: ['#a98b5c', 2], road: ['#c7a670', 4.4], bush: '#2f4f2a', line: '#30261c', edge: 1.5, skip: ['ruined'], roofs: { house: '#d07a52', cabin: '#a9774a', barn: '#b8573f', shed: '#9aa0a0', other: ['#c9c2b2'] },
    under(g, line) { const { CREEK, CREEK_HALF, POND } = LAYOUT; line(CREEK, '#4fa3cf', CREEK_HALF * 2 + .6); g.fillStyle = '#4fa3cf'; g.beginPath(); g.ellipse(at(POND[0]), at(POND[1]), POND[2] * K, POND[3] * K, 0, 0, 7); g.fill(); },
    look: { tree: '#264a22', rock: '#9a9c98', stone: '#d3cab4', log: '#7a5734', stump: '#7a5734', crate: '#b98a55', vehicle: '#8fa3ad', sandbag: '#cbb98a', hay: '#d9b95c', hayroll: '#d9b95c', post: '#8b6b45', bridge: '#b98a55', barrel: '#8fa3ad' } },
  morro: { floor: '#86765c', trail: ['#c3bba9', 2.7], road: ['#5b5f66', 6], bush: '#3f6233', line: '#2c2119', edge: .8, skip: ['pitch', 'court'], roofs: { church: '#f1ead8', school: '#e0c98f', market: '#7fc0a4', other: ['#e7dfd0', '#d9a24d', '#b4583a', '#5fb0b4', '#cf6a4c', '#b4583a', '#7fae66', '#e0c266', '#b4583a', '#6c8fce', '#cf7d8b', '#b4583a'] },
    under(g) { g.fillStyle = '#e3cf9e'; g.fillRect(0, at(145), FULL, FULL); g.fillStyle = '#e9e6de'; g.fillRect(0, at(141.6), FULL, 4 * K); g.fillStyle = '#4d8a4a'; for (const b of BUILDINGS) if (b.type === 'pitch') g.fillRect(at(b.x - 15), at(b.z - 8.5), 30 * K, 17 * K); g.fillStyle = '#a9b0b5'; for (const b of BUILDINGS) if (b.type === 'court') g.fillRect(at(b.x - 12), at(b.z - 8), 24 * K, 16 * K); },
    look: { tree: '#2f5a28', crate: '#b98a55', vehicle: '#dfe5ea', sandbag: '#cbb98a', bricks: '#a8492c', tank: '#3b78b8', dumpster: '#3c7a4c', parapet: '#d8d2c4', planks: '#8b6b45', boat: '#c65b3c' } },
  industrial: { floor: '#7d7f7c', trail: ['#a99b63', 1.6], road: ['#3f444a', 8], bush: '#50683e', line: '#1f2326', edge: 1.5, skip: ['plant'], roofs: { office: '#b06a4c', workshop: '#8d989d', other: ['#7f99a6', '#b2563f', '#c9b58a', '#6f9780', '#c5c9c8', '#5b74a0'] },
    look: { container: '#c96a35', tank: '#d9dbd6', chimney: '#b4aa9c', tower: '#d9dbd6', vehicle: '#e2c65a', crate: '#b98a55', pallet: '#b98a55', bigpipe: '#a5a49c', barrier: '#d5d2c8', sandbag: '#cbb98a', machine: '#5d8f79', generator: '#d49a3a', beams: '#9a5b40', spool: '#a07a4c', drum: '#4f7fa8', tires: '#26282a' } },
};
export function showMap() { if (!canvas) { canvas = document.createElement('canvas'); canvas.id = 'pubMap'; canvas.width = canvas.height = PX; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'Mapa'); document.getElementById('game').appendChild(canvas); } if (!bases.has(PLACE)) bases.set(PLACE, ground()); canvas.hidden = false; drawn = 0; }
export function hideMap() { if (canvas) canvas.hidden = true; }
export function drawMap(me, foes, boxes) { // mostra só adversários que o servidor diz estarem à vista
  const now = performance.now(); if (!canvas || canvas.hidden || now - drawn < 90) return; drawn = now; const g = canvas.getContext('2d'), view = Math.min(SIZE / 2, round ? round.d0 / 2 : SIZE / 2), k = PX / 2 * NHUD.MAP / view, m = v => PX / 2 + v * k, far = PX / 2 / k, src = (at(far) - at(-far));
  g.clearRect(0, 0, PX, PX); g.save(); g.beginPath(); g.arc(PX / 2, PX / 2, PX / 2 * NHUD.MAP + 1, 0, 7); g.clip(); g.fillStyle = PAPER[PLACE].floor; g.fillRect(0, 0, PX, PX); g.drawImage(bases.get(PLACE), at(-far), at(-far), src, src, 0, 0, PX, PX); const circle = r => { g.beginPath(); g.arc(m(0), m(0), Math.max(1, r * k), 0, 7); };
  if (round) { const R = radiusAt(round, clock()), n = nextLimit(round, clock()); g.fillStyle = '#0a0d14a6'; g.beginPath(); g.rect(0, 0, PX, PX); g.arc(m(0), m(0), R * k, 0, 7, true); g.fill('evenodd'); if (n.d / 2 < R - .5) { g.strokeStyle = '#ffffffd9'; g.lineWidth = 2; circle(n.d / 2); g.stroke(); } g.strokeStyle = '#ffc94d'; g.lineWidth = 4; circle(R); g.stroke(); }
  const dot = (x, z, r, color) => { g.beginPath(); g.arc(m(x), m(z), r, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = 2; g.strokeStyle = '#0b1422'; g.stroke(); };
  g.save(); g.translate(m(0), m(0)); g.rotate(Math.PI / 4); g.fillStyle = '#ffd76b'; g.strokeStyle = '#1a1206'; g.lineWidth = 2.5; g.fillRect(-6, -6, 12, 12); g.strokeRect(-6, -6, 12, 12); g.restore(); // obelisco
  for (const [x, z] of boxes) dot(x, z, 5, '#ffffff'); for (const [x, z] of foes) dot(x, z, 7.6, '#ee3a4a');
  g.save(); g.translate(m(me.x), m(me.z)); g.save(); g.setLineDash([3, 6]); g.strokeStyle = '#ffe9b0b0'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(m(0) - m(me.x), m(0) - m(me.z)); g.stroke(); g.restore(); g.rotate(-me.yaw); g.fillStyle = '#ffe14d4d'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 54, -Math.PI / 2 - .62, -Math.PI / 2 + .62); g.fill(); g.lineWidth = 3; g.strokeStyle = '#0b1422'; g.fillStyle = '#ffd800'; g.beginPath(); g.moveTo(0, -21); g.lineTo(8, -8); g.lineTo(-8, -8); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill(); g.lineWidth = 4; g.stroke(); g.restore();
  g.restore(); NHUD.mapFrame(g);
}

// ================= Estado da partida =================
let round = null, offset = 0, on = false, over = false, scene = null, post = null, said = {}, notes = [], noteT = 0, hud = null, beat = 0, hitAt = 0, held = 0, warnAt = 0, closing = false;
const snd = createSounds(() => window.NHG.sfx()), clock = () => performance.now() - offset;
export const info = { get round() { return round; }, get now() { return clock(); }, get radius() { return round ? radiusAt(round, clock()) : 0; }, get tier() { return scene?.tier; }, get scene() { return scene; }, touch(x, z) { scene?.honor.touch(x, WORLD.terrain.at(x, z) + 1.2, z); }, remakeAs(q) { return change(q); } };
export function setClock(off) { offset = off; }
export function setField(m) { round = m && { at: m.at, ms: m.ms, d0: m.d0, d1: m.d1 }; over = false; if (round) { const f = progress(round, clock()); said = { on: f > .03, close: f > .13, near: 0, final: f >= FIELD.finalAt + .02, last: round.at + round.ms - clock() < 25000 }; closing = false; } }
export function rescued(ms) { held = performance.now() + ms; }

function banner(text, small) { notes.push([text, small]); if (!noteT) nextNote(); }
function nextNote() { const n = notes.shift(); noteT = 0; if (!n || !on) { hud?.note.classList.remove('on'); return; } hud.note.innerHTML = '<b></b><span></span>'; hud.note.children[0].textContent = tr(n[0]); hud.note.children[1].textContent = n[1] ? tr(n[1]) : ''; hud.note.classList.remove('on'); void hud.note.offsetWidth; hud.note.classList.add('on'); noteT = setTimeout(nextNote, 2900); }
function buildHud() { if (hud) return; const box = document.createElement('div'); box.id = 'honorHud'; box.innerHTML = '<div class="chip"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l7 18-7-4-7 4z"/></svg><b></b><i></i><u class="hs"></u><em></em></div>'; const note = document.createElement('div'); note.id = 'honorNote'; note.setAttribute('role', 'status'); document.getElementById('game').append(box, note); hud = { box, note, arrow: box.querySelector('svg'), size: box.querySelector('b'), next: box.querySelector('i'), left: box.querySelector('em'), t: 0 }; }
const time = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

export const link = { // chamado pelo arena.js
  // Mesmo empurrão do servidor, para a tela não "voltar" depois. Nunca mexe na vida, na mira nem na recarga.
  push(me, h, dt) { if (!round || over) return; const R = radiusAt(round, clock()), r = Math.hypot(me.x, me.z); if (r < R - FIELD.margin - .02) return; pressIn(WORLD, me, me.y, h, R, dt); const n = performance.now(); if (n - hitAt > 700) { const k = R / Math.max(r, .1); scene?.honor.touch(me.x * k, me.y + 1.2, me.z * k); snd.contact(pan(me, me.x, me.z)); } hitAt = n; },
  frame(dt, cam) {
    if (!scene) return; const t = clock(), me = window.ARENA.me, R = round ? radiusAt(round, t) : 400, f = round ? progress(round, t) : 0, speed = round && !over ? closingSpeed(round, t) : 0; scene.honor.step(cam, { radius: R, f, speed, on: !!round && !over }, Math.min(dt, .1)); if (!round) return;
    const r = Math.hypot(me.x, me.z), gap = R - r, n = performance.now(); if (over) return snd.near(0, 0); snd.near(smooth(16, 1, gap), pan(me, me.x, me.z));
    if (f > .22) { const every = f > .94 ? 1500 : f > .5 ? 2600 : 4200; if (n - beat > every) { beat = n; snd.pulse(pan(me, 0, 0), r); } }
    if (!said.on && on) { said.on = true; banner('CAMPO DE HONRA ATIVADO', 'A barreira não tira vida: ela só empurra para dentro'); snd.activate(0); }
    if (speed > 0 && !closing) { closing = true; if (!said.close) { said.close = true; banner('O CAMPO ESTÁ SE FECHANDO'); snd.closing(pan(me, me.x, me.z)); } }
    if (f >= FIELD.finalAt && !said.final) { said.final = true; banner('CONFRONTO FINAL'); snd.final(); }
    if (round.at + round.ms - t <= 30000 && !said.last && round.ms > 90000) { said.last = true; banner('ÚLTIMOS 30 SEGUNDOS'); snd.last(); }
    if (gap < FIELD.warnDistance && speed > 0 && f < FIELD.finalAt && n - warnAt > 14000 && !noteT) { warnAt = n; banner('APROXIME-SE DO CENTRO'); }
    if (hud && n - hud.t > 120) { hud.t = n; const x = nextLimit(round, t), a = Math.atan2(-me.x, -me.z), front = Math.atan2(-Math.sin(me.yaw), -Math.cos(me.yaw)); hud.arrow.style.transform = `rotate(${(front - a) * 180 / Math.PI}deg)`; hud.size.textContent = Math.round(R * 2) + ' m'; hud.next.textContent = x.in > 0 ? '→ ' + Math.round(x.d) + ' m' : tr('limite final'); hud.left.textContent = x.in > 0 ? time(x.in) : ''; hud.box.classList.toggle('near', gap < FIELD.warnDistance && speed > 0); }
  },
};
function pan(me, x, z) { const dx = x - me.x, dz = z - me.z, L = Math.hypot(dx, dz) || 1; if (L < .5 || (x === me.x && z === me.z)) { const q = Math.hypot(me.x, me.z) || 1; return (Math.cos(me.yaw) * me.x - Math.sin(me.yaw) * me.z) / q * .8; } return (Math.cos(me.yaw) * dx - Math.sin(me.yaw) * dz) / L * .8; }

// ================= Mapa dentro do jogo =================
// O traçado, a cena e o desenho do minimapa são os do mapa pedido (honor-maps.js); sem pedido, Vale Verde.
let MAP3D = null, shown = ''; // cena do mapa em uso; shown: mapa e qualidade de MAPS.honra
export const fetchPlace = key => { const p = placeOf(key); return Promise.all([p.layout(), p.scene()]); }; // baixa antes de entrar, para avisar cedo se faltar internet
export async function prepare(MAPS, progressText, arena) {
  const tier = pickTier(), key = placeOf(arena).key, mark = key + '/' + tier; if (MAPS.honra && shown === mark) return;
  const next = await placeOf(key).scene(); await next.load(tier, progressText); const old = scene; if (old) { MAPS.honra.dispose(old); scene = null; } if (PLACE !== key) { post?.dispose(); post = null; }
  await usePlace(key); MAP3D = next; MAPS.honra = entry(tier); shown = mark; window.ARENA?.forget?.('honra');
}
function entry(tier) {
  const R = () => window.VM3.renderer, D = MAP3D, T = D.TIERS[tier], ring = Array.from({ length: 12 }, (_, i) => { const a = i / 12 * 6.283; return [Math.cos(a) * 20, Math.sin(a) * 20]; });
  return { name: NAME, tier, world: WORLD, boxes: [], blocks: [], sharp: T.sharp, spawnA: ring.slice(0, 6), spawnF: ring, patrol: [], build() { scene = D.build(tier, R()); if (T.post) post ||= createPost(R()); return scene; },
    draw: T.post ? (r, s, cam, overlay) => post.draw(s, cam, overlay, scene.honor, scene.clock.value) : null, dispose(old) { if (old) D.dispose(old); if (!T.post && post) { post.dispose(); post = null; } } };
}
async function change(q) { if (q) quality.value = q; const tier = pickTier(), M = (await import('./maps.js?v=14')).MAPS; if (!MAP3D || M.honra?.tier === tier) return tier; await MAP3D.load(tier); M.honra = entry(tier); shown = PLACE + '/' + tier; if (window.ARENA?.on) ARENA.remake(); else window.ARENA?.forget?.('honra'); return tier; }
export function begin() { on = true; over = false; buildHud(); hud.box.hidden = hud.note.hidden = false; notes = []; beat = performance.now(); showMap(); }
export function finish() { on = false; clearTimeout(noteT); noteT = 0; notes = []; hud?.note.classList.remove('on'); if (hud) hud.box.hidden = hud.note.hidden = true; snd.stop(); hideMap(); round = null; }
// O replay por reconstrução usa a versão leve da cena, em outro desenhista.
export function replayScene(renderer) { const r = MAP3D.build('low', renderer); return { scene: r.scene, release: () => MAP3D.dispose(r) }; }
export function celebrate() { if (over) return; over = true; scene?.honor.celebrate(); snd.stop(); snd.end(); }
