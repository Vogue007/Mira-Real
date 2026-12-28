// Fim de rodada da arena pública: tela de vitória ou de eliminado, com animação e música feita na hora (sem baixar áudio).
const $ = id => document.getElementById(id), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pts = n => Number(n).toLocaleString(window.NHI18N?.locale || 'pt-BR', { maximumFractionDigits: 2 });
let stopMusic = null, raf = 0;

export function hideResult() { cancelAnimationFrame(raf); raf = 0; stopMusic?.(); stopMusic = null; $('pubResult')?.remove(); }

// unit: 'NC' no Desafio modo Real; sem ele, pontos.
// into: id da tela que recebe o resultado (padrão 'pub'); text: troca textos { title, sub, label, again, close }.
// r: { kind: 'win' | 'safe' | 'lose', prize, entry, kills, fee, balance, by, nade, clip }; act: { again, clip, close }
export function showResult(r, act, sfx, char) {
  hideResult(); const win = r.kind === 'win', lose = r.kind === 'lose', box = document.createElement('div');
  box.id = 'pubResult'; box.className = r.kind; box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 'prTitle');
  box.innerHTML = `<div class="prRays" aria-hidden="true"></div><canvas aria-hidden="true"></canvas>
<div class="prHero" aria-hidden="true"><img alt=""></div>
<div class="prBody"><h1 id="prTitle"></h1><p id="prSub"></p>
<div class="prPrize"><span id="prLabel"></span><strong id="prValue">0</strong><small id="prUnit">pontos de demonstração</small></div>
<dl><div><dt>Eliminações</dt><dd id="prKills"></dd></div><div><dt>Entrada</dt><dd id="prEntry"></dd></div><div id="prFeeBox"><dt>Taxa de 20%</dt><dd id="prFee"></dd></div><div><dt>Saldo</dt><dd id="prBalance"></dd></div></dl>
<div class="prActs"><button type="button" class="gold" id="prAgain">Entrar de novo</button><button type="button" id="prClip"></button><button type="button" id="prClose">Escolher outra arena</button></div></div>`;
  $(r.into || 'pub').appendChild(box); box.querySelector('img').src = `assets/cards/${char}_s.webp`;
  if (r.unit) $('prUnit').textContent = r.unit;
  $('prTitle').textContent = win ? 'VITÓRIA' : lose ? 'ELIMINADO' : 'VOCÊ SOBREVIVEU';
  $('prSub').textContent = win ? (r.last ? 'Você foi o último em pé.' : 'Você terminou a rodada em pé.') : lose ? (r.nade ? 'Granada de ' : 'Quem te eliminou: ') + r.by : 'A rodada acabou e sua entrada voltou.';
  $('prLabel').textContent = win ? 'Prêmio' : lose ? 'Você perdeu' : 'Devolvido';
  $('prKills').textContent = r.kills ?? 0; $('prKills').parentNode.hidden = r.kills == null; // servidor antigo não informa
  $('prEntry').textContent = pts(r.entry); $('prFee').textContent = pts(r.fee || 0); $('prFeeBox').hidden = !r.fee; $('prBalance').textContent = pts(r.balance);
  for (const [k, i] of [['title', 'prTitle'], ['sub', 'prSub'], ['label', 'prLabel'], ['again', 'prAgain'], ['close', 'prClose']]) if (r.text?.[k]) $(i).textContent = r.text[k];
  clipButton(r.clip); $('prClip').onclick = act.clip; $('prClose').onclick = act.close; $('prAgain').onclick = act.again;
  $('prAgain').disabled = r.balance < r.entry;
  const value = $('prValue'), sign = r.sign ?? (win ? '+' : lose ? '−' : ''), end = t => value.textContent = sign + pts(t);
  if (calm()) end(r.prize); else { const t0 = performance.now(), g = win && !r.wave && canvas(box.querySelector('canvas'));
    const step = now => { if (!box.isConnected) return; const k = Math.min(1, Math.max(0, now - t0 - 500) / 1300), e = 1 - (1 - k) ** 3; end(k === 1 ? r.prize : Math.round(r.prize * e)); const more = g && g(now - t0); if (k < 1 || more) raf = requestAnimationFrame(step); };
    end(0); raf = requestAnimationFrame(step); }
  box.addEventListener('click', e => { if (e.target.closest('button') || box.classList.contains('still')) return; box.classList.add('still'); cancelAnimationFrame(raf); raf = 0; box.querySelector('canvas').hidden = true; end(r.prize); }); // um toque pula a animação
  try { const s = sfx(); if (s?.ac) stopMusic = win ? fanfare(s) : lose ? lament(s) : ease(s); } catch (e) { console.warn('música', e); }
  setTimeout(() => $('prAgain')?.focus({ preventScroll: true }), 50);
}

// Botão da gravação: { text, wait } ou nada
export function clipButton(c) { const b = $('prClip'); if (!b) return; b.hidden = !c; if (c) { b.textContent = c.text; b.disabled = !!c.wait; } }
export function quiet() { stopMusic?.(); stopMusic = null; }

// ================= Papel picado =================
function canvas(c) {
  const g = c.getContext('2d'), k = Math.min(1.5, devicePixelRatio), C = ['#ffca5c', '#fff3cf', '#ff8a3d', '#5cc8ff', '#5cf2a0'], P = [];
  const size = () => { c.width = c.clientWidth * k; c.height = c.clientHeight * k; }; size();
  for (let i = 0; i < 130; i++) P.push({ x: Math.random(), y: -.1 - Math.random() * 1.1, v: .22 + Math.random() * .22, w: 4 + Math.random() * 6, h: 7 + Math.random() * 8, a: Math.random() * 6.3, s: 2 + Math.random() * 5, d: Math.random() * 6.3, c: C[i % C.length] });
  let last = 0;
  return t => { const dt = Math.min(.05, (t - last) / 1000); last = t; g.clearRect(0, 0, c.width, c.height); let live = false;
    for (const p of P) { p.y += p.v * dt; p.a += p.s * dt; if (p.y > 1.05) { if (t > 6500) continue; p.y = -.05; } live = true;
      g.save(); g.translate((p.x + Math.sin(t / 900 + p.d) * .02) * c.width, p.y * c.height); g.rotate(p.a); g.scale(1, Math.cos(p.a * 1.7)); g.fillStyle = p.c; g.fillRect(-p.w * k / 2, -p.h * k / 2, p.w * k, p.h * k); g.restore(); }
    return live; };
}

// ================= Música =================
const hz = m => 440 * 2 ** ((m - 69) / 12);
function band({ ac, bus, verb, noise }, gain) { // instrumentos simples ligados a um volume só, para poder parar com suavidade
  const out = ac.createGain(), wet = ac.createGain(), nodes = []; out.gain.value = gain; wet.gain.value = .3; out.connect(bus); out.connect(wet); wet.connect(verb);
  const env = (g, t, peak, att, hold, rel) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + att); g.gain.setValueAtTime(peak, t + att + hold); g.gain.exponentialRampToValueAtTime(.0001, t + att + hold + rel); };
  const run = (n, t, len) => { n.start(t); n.stop(t + len); nodes.push(n); };
  return {
    brass(m, t, len, v = .1) { const f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'lowpass'; f.Q.value = .8; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(2600, t + .07); f.frequency.linearRampToValueAtTime(1300, t + len); env(g, t, v, .03, Math.max(.02, len - .1), .22); f.connect(g).connect(out);
      for (const d of [-7, 6]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = d; o.connect(f); run(o, t, len + .3); } },
    strings(m, t, len, v = .05) { const f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'lowpass'; f.frequency.value = 1100; env(g, t, v, len * .35, len * .3, len * .5); f.connect(g).connect(out);
      for (const d of [-9, 0, 8]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = d; o.connect(f); run(o, t, len * 1.2); } },
    bell(m, t, v = .07) { for (const [r, a] of [[1, 1], [2.76, .35], [5.4, .12]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = hz(m) * r; env(g, t, v * a, .004, 0, 1.5 / r + .2); o.connect(g).connect(out); run(o, t, 1.9); } },
    drum(t, v = .5, f = 95) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .5, t + .3); env(g, t, v, .003, 0, .6); o.connect(g).connect(out); run(o, t, .7); },
    crash(t, v = .16) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = 'highpass'; f.frequency.value = 5200; env(g, t, v, .004, 0, 1.6); s.connect(f).connect(g).connect(out); run(s, t, 1.7); },
    stop() { const t = ac.currentTime; out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0, t, .08); for (const n of nodes) try { n.stop(t + .5); } catch (e) {} setTimeout(() => { out.disconnect(); wet.disconnect(); }, 700); },
  };
}
function fanfare(s) { // ré maior, 126 bpm
  const B = band(s, .8), T = s.ac.currentTime + .06, b = 60 / 126, at = n => T + n * b;
  for (const [n, m, l] of [[0, 69, .3], [.33, 69, .3], [.66, 69, .3], [1, 74, 1], [2, 73, .5], [2.5, 74, .5], [3, 76, 1.5], [4.5, 74, .5], [5, 78, 1], [6, 76, .5], [6.5, 78, .5], [7, 81, 3.4]]) { B.brass(m, at(n), l * b, .12); B.brass(m - 12, at(n), l * b, .06); }
  for (const [n, c, l] of [[1, [50, 57, 62, 66], 2], [3, [45, 57, 61, 64], 2], [5, [47, 59, 62, 66], 1], [6, [43, 55, 59, 62], 1], [7, [50, 57, 62, 66, 69], 3.6]]) for (const m of c) { B.brass(m, at(n), l * b, .045); B.strings(m + 12, at(n), l * b, .02); }
  for (const n of [0, .33, .66, 1, 3, 4.5, 5, 6, 6.5, 7]) B.drum(at(n), n % 1 && n < 1 ? .28 : .5, n >= 7 ? 73 : 92);
  B.crash(at(1)); B.crash(at(7), .24); [86, 90, 93, 98].forEach((m, i) => B.bell(m, at(7.5 + i * .25)));
  return B.stop;
}
function lament(s) { // ré menor, lento
  const B = band(s, .8), T = s.ac.currentTime + .06, b = 60 / 66, at = n => T + n * b;
  for (const [n, c, l] of [[0, [38, 50, 57, 62, 65], 2], [2, [34, 50, 58, 62, 65], 2], [4, [31, 50, 55, 58, 62], 1.6], [5.6, [33, 49, 57, 61, 64], 1.2], [6.8, [38, 50, 57, 62], 2.4]]) for (const m of c) B.strings(m, at(n), l * b * 1.1, .045);
  for (const [n, m] of [[0, 77], [1, 76], [1.5, 74], [2, 70], [3, 74], [4, 72], [4.5, 70], [5.6, 69], [6.8, 62]]) B.bell(m, at(n), .06);
  for (const n of [0, .22, 4, 6.8]) B.drum(at(n), .45, 58);
  return B.stop;
}
function ease(s) { const B = band(s, .8), T = s.ac.currentTime + .06; [62, 66, 69, 74, 78].forEach((m, i) => B.bell(m, T + i * .16, .08)); for (const m of [50, 57, 62, 66]) B.strings(m, T, 2.6, .035); return B.stop; }
