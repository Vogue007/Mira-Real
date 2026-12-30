// Valor acumulado nas arenas: o $ verde sobre a cabeça dos adversários, as moedas que voam até você na eliminação e o seu total no alto da tela.
// Só desenha. Quem decide os valores é o servidor: a página mostra o que ele mandou, e o total só espera as moedas chegarem.
const G = window.NHG, $ = id => document.getElementById(id), COINS = 12, FLY = 950, GREEN = '#3dff74';
export const money = n => '$' + Number(n).toLocaleString(window.NHI18N?.locale || 'pt-BR', { maximumFractionDigits: 2 });

// ---- valor sobre a cabeça
// Longe, a etiqueta cresce com a distância para continuar legível; a partir de um limite ela volta a diminuir. As paredes continuam cobrindo.
// who { name, color }: jogador de verdade no Treino Online; o nome fica em cima do valor, na mesma etiqueta (nenhum objeto a mais na cena).
export function tag(s, v, who = null) {
  const m = s.material, d = s.userData, name = who?.name, color = who?.color, rows = name ? 2 : 1;
  if (d.pts !== v || d.name !== name || d.color !== color) {
    if (d.pts === undefined) { m.fog = m.toneMapped = false; m.needsUpdate = true; }
    const c = m.map.image, g = c.getContext('2d'); if (c.height !== rows * 64) { m.map.dispose(); c.height = rows * 64; } s.center.set(.5, .2 / rows);
    g.clearRect(0, 0, c.width, c.height); g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
    line(g, money(v), rows * 64 - 30, 54, 11, GREEN, 'rgba(0,22,8,.92)'); if (name) line(g, name, 34, 44, 9, color, dark(color) ? 'rgba(255,255,255,.95)' : 'rgba(0,0,0,.88)');
    m.map.needsUpdate = true; d.pts = v; d.name = name; d.color = color;
  }
  const cam = window.ARENA?.cam, at = s.parent?.position; if (!cam || !at) return;
  const far = Math.hypot(at.x - cam.position.x, at.y - cam.position.y, at.z - cam.position.z), h = Math.max(.42, Math.min(2.2, .1 * far / cam.projectionMatrix.elements[5])); s.scale.set(h * 4, h * rows, 1);
}
function line(g, t, y, px, edge, fill, stroke) { // o texto encolhe até caber na etiqueta
  do g.font = `900 ${px}px system-ui,sans-serif`; while (g.measureText(t).width > 236 && (px -= 4) > 20);
  g.lineWidth = edge; g.strokeStyle = stroke; g.strokeText(t, 128, y, 240); g.fillStyle = fill; g.fillText(t, 128, y, 240);
}
const dark = c => { const n = parseInt(c.slice(1), 16); return (n >> 16) * .213 + (n >> 8 & 255) * .715 + (n & 255) * .072 < 90; }; // azul, roxo e preto levam contorno branco

// ---- total no alto
let owed = 0, last = null, layer = null; const timers = new Set(); // owed: valor das moedas que ainda estão no ar
export function total(pot) { // o que mostrar agora; enquanto há moedas no ar o número só sobe
  const v = owed > 0 ? Math.max(last ?? 0, Math.round((pot - owed) * 100) / 100) : pot; return last = v;
}
export function clear() { for (const t of timers) clearTimeout(t); timers.clear(); owed = 0; last = null; layer?.remove(); layer = null; }
const later = (f, ms) => { const t = setTimeout(() => { timers.delete(t); f(); }, ms); timers.add(t); };

// ---- moedas. at: lugar de quem caiu { x, y, z }, ou null quando não se sabe
function onScreen(at) {
  const cam = window.ARENA?.cam, W = innerWidth, H = innerHeight; if (!cam || !at) return [W / 2, H * .45];
  const v = new cam.position.constructor(at.x, (at.y || 0) + 1.1, at.z).project(cam); if (v.z > 1) return [W / 2, H * .8]; // atrás de você
  return [Math.max(20, Math.min(W - 20, (v.x + 1) / 2 * W)), Math.max(20, Math.min(H - 20, (1 - v.y) / 2 * H))];
}
export function gain(value, at) {
  const box = $('pubHud'), to = (box?.querySelector('.hv') || box)?.getBoundingClientRect(); if (!(value > 0) || !to?.width) return;
  if (!layer) { layer = document.createElement('div'); layer.id = 'coinFx'; layer.className = 'notr'; layer.setAttribute('aria-hidden', 'true'); $('game').append(layer); }
  const [x, y] = onScreen(at), X = to.left + to.width / 2, Y = to.top + to.height / 2;
  const plus = document.createElement('b'); plus.textContent = '+' + money(value); plus.style.left = Math.max(60, Math.min(innerWidth - 60, x)) + 'px'; plus.style.top = Math.max(70, y - 26) + 'px'; layer.append(plus); later(() => plus.remove(), 1300);
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return pop();
  // cada moeda salta de quem caiu, vem na sua direção (cresce) e sobe até o total
  owed += value; let paid = 0;
  for (let i = 0; i < COINS; i++) {
    const c = document.createElement('i'), a = Math.random() * 6.283, r = 26 + Math.random() * 44, bx = x + Math.cos(a) * r, by = y + Math.sin(a) * r * .7 - 14, nx = innerWidth / 2 + (Math.random() - .5) * innerWidth * .22, ny = innerHeight * (.6 + Math.random() * .14), wait = i * 45;
    const step = (px, py, s, spin, offset, easing = 'linear') => ({ transform: `translate(${px}px,${py}px) scale(${s}) rotateY(${spin}deg)`, offset, easing }); layer.append(c);
    c.animate?.([step(x, y, .3, 0, 0, 'ease-out'), step(bx, by, .75, 200, .24, 'ease-in-out'), step(nx, ny, 1.35, 520, .6, 'ease-in'), step(X, Y, .6, 900, 1)], { duration: FLY, delay: wait, fill: 'both' });
    const end = i === COINS - 1, share = end ? value - paid : Math.floor(value * (i + 1) / COINS) - paid; paid += share;
    later(() => { c.remove(); owed = end && owed - share < .005 ? 0 : owed - share; pop(); if (i % 2 === 0) chime(i); }, FLY + wait);
  }
}
function pop() { $('pubHud')?.querySelector('.hv')?.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.28)' }, { transform: 'scale(1)' }], 170); }
function chime(i) { // tilintar curto, um pouco mais agudo a cada moeda
  const s = G.sfx(); if (!s) return; const { ac, bus } = s, t = ac.currentTime;
  for (const [f, v] of [[1568 + i * 60, .05], [2637 + i * 100, .035]]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .005); g.gain.exponentialRampToValueAtTime(.001, t + .2); o.connect(g).connect(bus); o.start(t); o.stop(t + .22); }
}
