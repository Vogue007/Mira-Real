// Minimapa da arena pública: o Vale Verde visto de cima, com o jogador, as caixas de munição e só os adversários que ele está vendo.
import { PUBLIC_MAP_LAYOUT, PUBLIC_MAP_SIZE, TRAILS, CREEK, CREEK_HALF_WIDTH, POND } from './public-map-layout.js?v=1';
const SIZE = 264, K = SIZE / PUBLIC_MAP_SIZE, at = v => (v + PUBLIC_MAP_SIZE / 2) * K; // norte (-z) para cima
const LOOK = { tree: ['#1f5a2b', 1.9], rock: ['#8e959b', 1], log: ['#7a5734', 1], stump: ['#7a5734', 1], bridge: ['#b98a55', 1], logwall: ['#d9a566', 1.6], table: null, fire: ['#ff9b3d', 1.6], tent: ['#e8c16b', 1], crate: ['#b98a55', 1], wall: ['#2b3340', 1] };
let base = null, canvas = null, last = 0;

function ground() { // desenho fixo: feito uma vez só
  const c = document.createElement('canvas'); c.width = c.height = SIZE; const g = c.getContext('2d');
  g.fillStyle = '#4c7a3f'; g.fillRect(0, 0, SIZE, SIZE); g.lineCap = g.lineJoin = 'round';
  const line = (l, color, w) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); l.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](at(x), at(z))); g.stroke(); };
  for (const t of TRAILS) line(t, '#c2a26e', 5);
  line(CREEK, '#4fb3e6', Math.max(5, CREEK_HALF_WIDTH * 2 * K)); g.fillStyle = '#4fb3e6'; g.beginPath(); g.ellipse(at(POND[0]), at(POND[1]), POND[2] * K, POND[3] * K, 0, 0, 7); g.fill();
  for (const [x, z, w, d, , kind] of PUBLIC_MAP_LAYOUT.blocks) {
    const look = kind in LOOK ? LOOK[kind] : ['#d8d2c2', 1]; if (!look) continue; g.fillStyle = look[0]; // o resto são as ruínas de pedra
    const a = Math.max(2, w * K * look[1]), b = Math.max(2, d * K * look[1]);
    if (kind === 'tree') { g.beginPath(); g.arc(at(x), at(z), Math.max(2.4, a), 0, 7); g.fill(); } else g.fillRect(at(x) - a / 2, at(z) - b / 2, a, b);
  }
  return c;
}
export function showMap() {
  if (!canvas) { canvas = document.createElement('canvas'); canvas.id = 'pubMap'; canvas.width = canvas.height = NHUD.PX; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'Mapa'); document.getElementById('game').appendChild(canvas); }
  base ||= ground(); canvas.hidden = false; last = 0;
}
export function hideMap() { if (canvas) canvas.hidden = true; }
// me: { x, z, yaw }; foes e boxes: listas de [x, z]
export function drawMap(me, foes, boxes) {
  const now = performance.now(); if (!canvas || canvas.hidden || now - last < 90) return; last = now;
  const g = canvas.getContext('2d'), k = NHUD.PX / SIZE * NHUD.MAP, o = NHUD.PX / 2 * (1 - NHUD.MAP); g.clearRect(0, 0, NHUD.PX, NHUD.PX); g.save(); g.beginPath(); g.arc(NHUD.PX / 2, NHUD.PX / 2, NHUD.PX / 2 * NHUD.MAP + 1, 0, 7); g.clip(); g.translate(o, o); g.scale(k, k); g.drawImage(base, 0, 0);
  const rim = (x, z) => { const L = Math.hypot(x, z), R = PUBLIC_MAP_SIZE / 2 - 6; return L > R ? [x * R / L, z * R / L] : [x, z]; }, dot = (x, z, r, color) => { [x, z] = rim(x, z); g.beginPath(); g.arc(at(x), at(z), r, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = 2; g.strokeStyle = '#0b1422'; g.stroke(); };
  for (const [x, z] of boxes) dot(x, z, 5, '#ffffff');
  for (const [x, z] of foes) dot(x, z, 7, '#ff3b4e');
  const [mx, mz] = rim(me.x, me.z); g.save(); g.translate(at(mx), at(mz)); g.rotate(-me.yaw);
  g.fillStyle = '#ffe14d4d'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 58, -Math.PI / 2 - .62, -Math.PI / 2 + .62); g.fill(); // para onde está olhando
  g.lineWidth = 3; g.strokeStyle = '#0b1422'; g.fillStyle = '#ffd800'; g.beginPath(); g.moveTo(0, -23); g.lineTo(8, -9); g.lineTo(-8, -9); g.closePath(); g.fill(); g.stroke(); // bico: para onde está virado
  g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fill(); g.lineWidth = 4; g.stroke(); g.restore(); // ponto amarelo: você
  g.restore(); NHUD.mapFrame(g);
}
