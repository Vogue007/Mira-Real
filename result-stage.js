// Cena das telas de resultado: hangar, anel, partículas, brilho e operador, mais o som do impacto.
// É só apresentação: não conhece saldo, prêmio nem servidor. O texto e os botões ficam no HTML de quem chama.
// O operador é o 3D que o lobby já tem pronto (mesma skin e arma); sem ele, o recorte oficial do personagem.
const TAU = Math.PI * 2, clamp = x => Math.min(1, Math.max(0, x)), ease = x => 1 - (1 - clamp(x)) ** 3, smooth = x => (x = clamp(x), x * x * (3 - 2 * x)), mix = (a, b, t) => a + (b - a) * t;
// at: instante do impacto, em segundos; rim: luz de contorno do operador 3D
export const TONES = {
  win: { gold: '#ffbf3e', pale: '#fff1ae', hot: '#fa7808', at: .41, n: 190, rim: 0xffa040, face: 1 },
  lose: { gold: '#ff5844', pale: '#ffb79b', hot: '#d01d16', at: .52, n: 130, rim: 0xff3a2a, face: .8, tint: ['#16305a38', '#07112596'] },
  ext: { gold: '#4fe0a8', pale: '#d6ffec', hot: '#0f9a78', at: .41, n: 110, rim: 0x4fe0a8, face: .95 },
  safe: { gold: '#58c8ff', pale: '#d9f4ff', hot: '#1f6fe0', at: .41, n: 70, rim: 0x58c8ff, face: .9 },
  off: { gold: '#a9bacd', pale: '#eef4fb', hot: '#4d6076', at: .41, n: 36, rim: 0xa9bacd, face: .75, tint: ['#1a263766', '#0b122088'] },
};
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const FW = 760, FH = 860, FACE = 165, VIS = 1.12 / 700 * FH; // figura do operador: unidades da cena e metros visíveis na altura dela

// ================= Som =================
const SOUND = { win: 'vitoria', ext: 'vitoria', lose: 'derrota' }, raw = {};
const bytes = n => raw[n] ||= fetch(`assets/sfx/${n}.mp3`).then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }).catch(e => { delete raw[n]; throw e; });
export const warm = () => { for (const n of new Set(Object.values(SOUND))) bytes(n).catch(() => {}); };
// O MP3 já traz a preparação antes do impacto. Se demorar a chegar, entra no ponto certo; se passou da hora, fica sem som.
function play(tone, sfx, born) {
  const name = SOUND[tone]; let src = null, out = null, dead = false; if (!name) return () => {};
  (async () => { const s = sfx?.(); if (!s?.ac) return; const b = await s.ac.decodeAudioData((await bytes(name)).slice(0)), late = (performance.now() - born) / 1000; if (dead || late > 1.5 || s.ac.state === 'closed') return;
    out = s.ac.createGain(); out.gain.value = .85; src = s.ac.createBufferSource(); src.buffer = b; src.connect(out).connect(s.bus); src.onended = () => out.disconnect(); src.start(0, late > .06 ? late : 0); })().catch(e => console.warn('som do resultado', e));
  return () => { dead = true; if (!src) return; const t = src.context.currentTime; out.gain.setTargetAtTime(0, t, .06); try { src.stop(t + .35); } catch (e) {} src = null; };
}

// ================= Cena =================
// box recebe a camada .rs como primeiro filho. o: { tone, file, sfx, once }; once: a tela não volta depois de escondida; devolve { skip, quiet, stop }
export function stage(box, o) {
  const T = TONES[o.tone] || TONES.off, lose = o.tone === 'lose', born = performance.now(), weak = (typeof NH_LITE === 'number' ? NH_LITE : 0) > 0, el = document.createElement('div');
  el.className = 'rs'; el.dataset.tone = TONES[o.tone] ? o.tone : 'off'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<div class="rsBg"></div><div class="rsTint"></div><canvas></canvas><div class="rsShade"></div><div class="rsBeams"><i></i><i></i><i></i></div><div class="rsFlash"></div>';
  box.prepend(el); const cv = el.querySelector('canvas'), c = cv.getContext('2d'), fig = document.createElement('canvas'), fx = fig.getContext('2d');
  let raf = 0, timer = 0, last = 0, cost = 0, frames = 0, level = weak ? 2 : 0, art = null, live = null, figured = false, ended = false, jump = calm(), W = 0, H = 0, S = 1, up = false, k = 1, hush = play(o.tone, o.sfx, born);

  // brilho de cada cor pronto em imagem: bem mais leve que um degradê por partícula
  const spot = col => { const s = document.createElement('canvas'); s.width = s.height = 64; const g = s.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, col); r.addColorStop(1, col + '00'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return s; };
  const SP = { gold: spot(T.gold), pale: spot(T.pale), hot: spot(T.hot) }, P = [];
  for (let i = 0; i < T.n; i++) { const z = Math.random(); P.push({ burst: i < T.n * .63, a: Math.random() * TAU, v: 120 + Math.random() * 650, z, r: 1.1 + Math.random() * 2.9, p: Math.random() * 30, d: Math.random() * .21, c: z < .3 ? 'pale' : z < .7 ? 'gold' : 'hot', f: i % 7 === 0 }); }
  const glow = (key, x, y, rx, ry, a) => { if (a <= .004) return; c.globalAlpha = Math.min(1, a); c.drawImage(SP[key], x - rx, y - ry, rx * 2, ry * 2); };
  const arc = (r, b, e, col, w) => { c.beginPath(); c.arc(0, 0, r, b, e); c.strokeStyle = col; c.lineWidth = w; c.stroke(); };

  // ---- operador ----
  const img = new Image(); img.onload = () => { art = img; figured = false; if (!raf) draw(); }; img.onerror = () => console.warn('operador do resultado', o.file); if (o.file) img.src = `assets/cards/${o.file}_s.webp`;
  function tint() { if (!T.tint) return; const g = fx.createLinearGradient(0, 0, 0, fig.height); g.addColorStop(0, T.tint[0]); g.addColorStop(1, T.tint[1]); fx.globalCompositeOperation = 'source-atop'; fx.fillStyle = g; fx.fillRect(0, 0, fig.width, fig.height); fx.globalCompositeOperation = 'source-over'; }
  function figure(t) {
    const w = Math.round(FW * k), h = Math.round(FH * k); if (fig.width !== w || fig.height !== h) { fig.width = w; fig.height = h; figured = false; }
    if (live === null && (!weak || window.NHFigure?.dressed?.())) try { live = !!window.NHFigure?.ready(o.file); } catch (e) { live = false; }
    if (live && (!figured || level < 2)) try { fx.clearRect(0, 0, w, h); if (!NHFigure.draw(fx, { w, h, vis: VIS, face: FACE / FH, rim: T.rim, light: T.face, time: jump && calm() ? 0 : t })) throw Error('operador 3D indisponível'); tint(); figured = true; } catch (e) { console.warn('operador do resultado', e); live = false; figured = false; }
    if (!live && !figured && art) { fx.clearRect(0, 0, w, h); const s = 1.51 * k; fx.drawImage(art, w / 2 - 262 * s, 33 * k - 54 * s, 512 * s, 768 * s); tint(); figured = true; }
    return figured;
  }

  // ---- medidas: 700 de altura deitado, 880 de largura em pé, como no protótipo ----
  function size() {
    const bw = cv.clientWidth, bh = cv.clientHeight; if (!bw || !bh) return false; up = innerWidth <= innerHeight; const s = up ? bw / 880 * 1.24 : bh / 700, q = Math.min(devicePixelRatio || 1, 2, Math.sqrt((level ? 5e5 : 1.1e6) / (bw * bh))), w = Math.round(bw * q), h = Math.round(bh * q);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } S = s * q; W = w / S; H = h / S; k = Math.min(1.5, S); return true;
  }
  function particles(t, dt, front) {
    const reveal = ease(dt / .3), dir = lose ? 1 : -1;
    for (const p of P) { if (p.f !== front || level && p.z > .55) continue; let x, y, a, len;
      if (p.burst) { const u = dt - p.d; if (u <= 0 || u > 2.6) continue; const d = 70 + p.v * (1 - Math.exp(-u * 2.35)); x = Math.cos(p.a) * d; y = Math.sin(p.a) * d * .8 + (lose ? 152 : 90) * u * u; a = clamp(1.26 - u * .5); len = 2 + 21 * Math.exp(-u * 3); }
      else { x = Math.cos(p.a) * (142 + p.v * .49) + Math.sin(p.p + t * .75) * 23; y = ((p.p * 72 + dir * t * (39 + p.z * 85) + 1e6) % 910) - 415; a = .91 * reveal; len = 1.8; }
      if (front && Math.abs(x) < 172 || x > 430) continue; const r = p.r * (front ? 2 : 1); a *= .8 + .3 * Math.sin(p.p + t * 4); if (p.z > .28) glow(p.c, x, y, r * 4, r * 4, a * .33);
      c.save(); c.globalAlpha = clamp(a); c.translate(x, y); c.rotate(p.a + t * (p.z - .5) * 5); c.fillStyle = T[p.c]; c.beginPath(); c.moveTo(-r * len, 0); c.lineTo(r, -r * .6); c.lineTo(r * 1.6, 0); c.lineTo(r, r * .5); c.fill(); c.restore(); }
  }
  function draw() {
    if (!size()) return false; const t = jump ? Math.max(3.2, (performance.now() - born) / 1000) : (performance.now() - born) / 1000, dt = t - T.at, reveal = ease(dt / .3), wind = smooth(t / T.at), kick = dt >= 0 ? Math.exp(-dt * 6.6) : 0;
    c.setTransform(S, 0, 0, S, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, W, H); c.translate(up ? W / 2 : Math.max(250, W * .36), 313); c.lineCap = c.lineJoin = 'round';
    glow('hot', 0, -60, 500, 500, (lose ? .39 : .5) * wind); glow('gold', 0, -50, 342, 342, .34 * wind + .48 * kick);
    // anel: na derrota os pedaços se soltam
    c.save(); c.translate(0, -19); const z = 1 + .16 * (1 - reveal); c.scale(z, z); c.rotate(t * (lose ? -.021 : .034));
    for (let j = 0; j < 3; j++) for (let i = 0; i < 8; i++) { const r = [212, 244, 251][j], b = TAU * i / 8 + j * .08, off = lose ? (1 - Math.exp(-Math.max(0, dt) * 1.6)) * (i % 3) * 20 : 0; c.save(); c.globalAlpha = (.83 - j * .16) * .98 * wind; c.translate(off * Math.cos(b), off * Math.sin(b)); arc(r, b + .01, b + .755, T.gold, j === 1 ? 2 : 1); if (j === 1) arc(r - 6, b + .058, b + .28, T.pale, 3); c.restore(); }
    c.globalAlpha = .68 * wind; c.fillStyle = T.gold; for (let i = 0; i < 116; i++) { c.rotate(TAU / 116); c.fillRect(222, -.8, i % 4 ? 4 : 11, 1.6); } c.restore();
    // riscos de luz da abertura, dos dois lados do operador
    if (!jump) for (const side of [-1, 1]) for (let i = 0; i < 3; i++) { const j = clamp((t - .08 - i * .041) / .72), a = Math.sin(j * Math.PI) * .82; if (a <= .01) continue; const l = mix(-880, 420, ease(j)), r = mix(-860, 440, smooth(j)); c.save(); c.globalAlpha = a; c.scale(side, 1); c.translate(l, 46 + i * 65); c.rotate(-.38); const g = c.createLinearGradient(0, 0, Math.min(-3, r - l), 0); g.addColorStop(0, T.pale); g.addColorStop(.5, T.gold); g.addColorStop(1, T.hot + '00'); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.lineTo(r - l, 12); c.lineTo(r - l, 3); c.lineTo(0, -5); c.fill(); c.restore(); }
    particles(t, dt, false);
    if (figure(t)) { const e = lose ? 1 - .07 * ease(t / 1.65) : 1.13 - .13 * ease(t / 1.55); c.save(); c.globalAlpha = ease(t / .4); c.translate(-25 * (1 - wind), FACE - 313 + (lose ? 35 * (1 - ease(t / .89)) + 24 * reveal : -8 * (1 - ease(t / .89)))); c.scale(e, e); c.drawImage(fig, -FW / 2, -FACE, FW, FH); c.restore(); }
    glow('gold', -221, -140, 132, 22, .5 * wind); glow('pale', -221, -140, 58, 3, .82 * wind); glow('hot', 213, -152, 163, 41, .45 * wind); particles(t, dt, true);
    c.globalAlpha = 1; return true;
  }
  // 60 quadros na entrada, 30 depois; parada depois de um minuto, ou no quadro final em celular lento e com movimento reduzido
  function tick() {
    raf = 0; if (ended) return; if (!box.isConnected) return stop(); const now = performance.now(), t = (now - born) / 1000; if (!cv.clientWidth) { if (o.once) return stop(); timer = setTimeout(go, 500); return; }
    if (now - last >= (t > 2 ? 32 : 15)) { last = now; draw(); const ms = performance.now() - now; cost += ms; if (++frames === 12) { if (cost / 12 > 20 && level < 2) level++; frames = cost = 0; } }
    if (jump && calm() || t > (weak ? 7 : 60)) return; go();
  }
  function go() { if (!raf && !ended) raf = requestAnimationFrame(tick); }
  const resize = () => { if (!ended) { draw(); } }, hidden = () => { if (document.hidden) hush(); };
  addEventListener('resize', resize); document.addEventListener('visibilitychange', hidden); if (jump) el.classList.add('still'); go();
  function stop() { if (ended) return; ended = true; cancelAnimationFrame(raf); clearTimeout(timer); hush(); removeEventListener('resize', resize); document.removeEventListener('visibilitychange', hidden); img.onload = img.onerror = null; cv.width = cv.height = fig.width = fig.height = 1; el.remove(); }
  return { at: T.at, skip() { jump = true; el.classList.add('still'); if (!raf) draw(); }, quiet: () => hush(), stop };
}

// Troféu, escudo partido e demais emblemas, desenhados com as formas do protótipo
const WING = '<path d="M40-16 128-24 112-13 45-9zM40-3 107-11 92 0 47 4zM40 10 86 2 72 13 49 17z"/><path class="ln" d="M134-17H318L117-13z"/>';
const MARK = {
  win: '<path d="M-26-28H26L21-4 15 4 5 11 4 20 15 23 17 28H-17L-15 23-4 20-5 11-15 4-21-4z"/><path class="ha" d="M22-20H34L31-6 26 0 15 3M-22-20H-34L-31-6-26 0-15 3"/><path class="in" d="m0-21 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z"/>',
  lose: '<path d="M-26-19 0-29-6-5 3-7-9 21-22 9-26 1zM7-25 27-18V5L21 15-3 31 11-14 2-11z"/>',
  ext: '<path d="M0-30 27-4 17 5 0-12-17 5-27-4zM0-5 27 21 17 30 0 13-17 30-27 21z"/>',
  safe: '<path d="M0-30 27-19V5L20 17 0 32-20 17-27 5V-19z"/><path class="in2" d="m-12 0 9 9 16-18"/>',
  off: '<path d="M0-30 27-19V5L20 17 0 32-20 17-27 5V-19z"/><path class="in2" d="M-11 0H11"/>',
};
let nth = 0;
export function medal(tone) {
  const t = TONES[tone] ? tone : 'off', c = TONES[t], id = 'rsm' + ++nth;
  return `<svg class="rsMedal" viewBox="-170 -36 340 74" aria-hidden="true"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="-36" x2="0" y2="38"><stop stop-color="#fff6dc"/><stop offset=".33" stop-color="${c.pale}"/><stop offset=".66" stop-color="${c.gold}"/><stop offset="1" stop-color="${c.hot}"/></linearGradient></defs><g fill="url(#${id})" stroke="none"><g class="wl">${WING}</g><g transform="scale(-1 1)"><g class="wl">${WING}</g></g>${MARK[t]}</g></svg>`;
}

// Marca no alto e quem jogou embaixo, ao lado do operador
export function frame(nick, who) {
  const a = document.createElement('div'), b = document.createElement('div'); a.className = 'prBrand'; a.setAttribute('aria-hidden', 'true'); a.innerHTML = '<img src="assets/logo.png" alt=""><b class="notr">NEEWHONOR</b>';
  b.className = 'prWho'; b.innerHTML = '<i aria-hidden="true"></i><div><b class="notr"></b><span class="notr"></span><p class="prPlace" hidden></p></div>'; b.querySelector('b').textContent = nick || who; b.querySelector('span').textContent = who === nick ? '' : who; return [a, b];
}
export const nameOf = file => window.NHLobbyBridge?.characters().find(c => c.file === file)?.name || '';

// O título encolhe até caber na largura e, se a tela for baixa, até tudo caber sem rolagem
export function fit(box, h, body) {
  if (!body.clientWidth) return; const room = body.clientWidth - 2 * parseFloat(getComputedStyle(body).paddingLeft);
  for (const tight of [false, true]) { box.classList.toggle('tight', tight); for (let k = 1; k > .5; k -= .06) { box.style.setProperty('--k', k.toFixed(2)); if (h.scrollWidth * 1.08 <= room && body.scrollHeight <= body.clientHeight + 1) return; } }
}

// Fim das partidas de câmera e dos treinos (#end em index.html): a mesma cena atrás do placar que já existe. Trocar de tela encerra tudo.
let seen = null;
export function dressEnd(o) {
  const box = document.getElementById('end'), h = document.getElementById('endT'), card = box.querySelector('.card'), born = performance.now(); seen?.();
  const parts = frame(o.nick, nameOf(o.file)); box.prepend(...parts); card.querySelector('.nh-result-hero').insertAdjacentHTML('afterbegin', medal(o.tone)); let scene = null; try { scene = stage(box, { ...o, once: true }); } catch (e) { console.warn('cena do resultado', e); }
  const refit = () => fit(box, h, card), eye = new MutationObserver(refit), out = new MutationObserver(() => box.classList.contains('on') || seen?.()), guard = e => { if (performance.now() - born < 700 && e.target.closest('button')) { e.preventDefault(); e.stopPropagation(); } }; // o toque de tiro do fim da partida não aperta nada
  eye.observe(h, { childList: true }); for (const i of ['endPrize', 'score']) eye.observe(document.getElementById(i), { childList: true }); for (const i of ['contestBox', 'clipBox', 'cForm']) eye.observe(document.getElementById(i), { attributes: true, attributeFilter: ['hidden'] });
  out.observe(box, { attributes: true, attributeFilter: ['class'] }); box.addEventListener('click', guard, true); addEventListener('resize', refit); requestAnimationFrame(refit); document.fonts?.ready.then(refit);
  seen = () => { seen = null; eye.disconnect(); out.disconnect(); box.removeEventListener('click', guard, true); removeEventListener('resize', refit); scene?.stop(); parts.forEach(x => x.remove()); card.querySelector('.rsMedal')?.remove(); };
}
