// Fim de rodada da arena pública e das salas: vitória, derrota e os demais estados, com a cena de result-stage.js.
// Só mostra o que quem chama recebeu do servidor: nada aqui calcula prêmio, taxa ou saldo, nem pede partida sozinho.
import { stage, medal, warm, calm, TONES, frame, nameOf, fit as fitTo } from './result-stage.js?v=1';
const $ = id => document.getElementById(id), known = n => n != null && n !== '' && Number.isFinite(Number(n));
const pts = n => known(n) ? Number(n).toLocaleString(window.NHI18N?.locale || 'pt-BR', { maximumFractionDigits: 2 }) : '—'; // sem valor confirmado: traço, nunca zero
let stopMusic = null, raf = 0, scene = null, fitted = null;
warm();

export function hideResult() { cancelAnimationFrame(raf); raf = 0; quiet(); scene?.stop(); scene = null; if (fitted) removeEventListener('resize', fitted); fitted = null; $('pubResult')?.remove(); }

// unit: 'NC' no Desafio modo Real; sem ele, pontos.
// into: id da tela que recebe o resultado (padrão 'pub'); text: troca textos { title, sub, label, again, close }.
// r: { kind: 'win' | 'safe' | 'lose', tone, place, prize, entry, kills, fee, balance, by, nade, clip }; act: { again, clip, close }
// tone: 'ext' (extração) ou 'off' (cancelada, empate, revisão). Resultado que esta tela não conhece fica neutro, nunca derrota.
export function showResult(r, act, sfx, char) {
  hideResult(); const win = r.kind === 'win', lose = r.kind === 'lose', tone = r.tone || (win || lose || r.kind === 'safe' ? r.kind : 'off'), box = document.createElement('div'), born = performance.now();
  box.id = 'pubResult'; box.className = (win || lose ? r.kind : 'safe') + ' t-' + tone; box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 'prTitle'); box.setAttribute('aria-describedby', 'prSub'); box.style.setProperty('--at', TONES[tone].at + 's');
  box.innerHTML = `<div class="prBody">${medal(tone)}<h1 id="prTitle"></h1><p id="prSub"></p>
<div class="prPrize"><strong id="prValue" role="img"></strong><div><span id="prLabel"></span><small id="prUnit">pontos de demonstração</small></div></div>
<dl><div><dt>Eliminações</dt><dd id="prKills"></dd></div><div><dt>Entrada</dt><dd id="prEntry"></dd></div><div id="prFeeBox"><dt>Taxa de 20%</dt><dd id="prFee"></dd></div><div><dt>Saldo</dt><dd id="prBalance"></dd></div></dl>
<div class="prActs"><button type="button" id="prAgain">Entrar de novo</button><button type="button" id="prClip"></button><button type="button" id="prClose">Escolher outra arena</button></div></div>`;
  $(r.into || 'pub').appendChild(box);
  const who = nameOf(char); box.prepend(...frame(window.NHG?.name?.() || who, who));
  if (r.place) { const p = box.querySelector('.prPlace'); p.textContent = r.place; p.hidden = false; }
  if (r.unit) $('prUnit').textContent = r.unit;
  $('prTitle').textContent = win ? 'VITÓRIA' : lose ? 'DERROTA' : r.kind === 'safe' ? 'VOCÊ SOBREVIVEU' : 'PARTIDA ENCERRADA';
  $('prSub').textContent = win ? (r.last ? 'Você foi o último em pé.' : 'Você terminou a rodada em pé.') : lose ? (r.by ? (r.nade ? 'Granada de ' : 'Quem te eliminou: ') + r.by : 'Você foi eliminado.') : r.kind === 'safe' ? 'A rodada acabou e sua entrada voltou.' : '';
  $('prLabel').textContent = win ? 'Prêmio' : lose ? 'Você perdeu' : 'Devolvido';
  $('prKills').textContent = pts(r.kills); $('prKills').parentNode.hidden = r.kills == null; // servidor antigo não informa
  $('prEntry').textContent = pts(r.entry); $('prFee').textContent = pts(r.fee); $('prFeeBox').hidden = !r.fee; $('prBalance').textContent = pts(r.balance);
  for (const [k, i] of [['title', 'prTitle'], ['sub', 'prSub'], ['label', 'prLabel'], ['again', 'prAgain'], ['close', 'prClose']]) if (r.text?.[k]) $(i).textContent = r.text[k];
  clipButton(r.clip); $('prClip').onclick = act.clip; $('prClose').onclick = act.close; $('prAgain').onclick = act.again;
  $('prAgain').disabled = r.balance < r.entry;
  // o toque de tiro que encerrou a partida e o toque duplo não apertam nada
  let pressed = 0; box.addEventListener('click', e => { const b = e.target.closest('button'), now = performance.now(); if (b && (now - born < 700 || now - pressed < 500)) { e.preventDefault(); e.stopPropagation(); return; } if (b) { pressed = now; return; } if (now - born > 400) skip(); }, true);
  box.addEventListener('keydown', e => { if (e.repeat && (e.key === ' ' || e.key === 'Enter')) e.preventDefault(); });
  // a contagem é só visual e termina no valor recebido; perda e valor desconhecido aparecem prontos
  const value = $('prValue'), sign = r.sign ?? (win ? '+' : lose ? '−' : ''), put = t => value.textContent = (known(t) && Number(t) ? sign : '') + pts(t), end = () => put(r.prize); value.setAttribute('aria-label', (known(r.prize) && Number(r.prize) ? sign : '') + pts(r.prize));
  const skip = () => { if (box.classList.contains('still')) return; box.classList.add('still'); cancelAnimationFrame(raf); raf = 0; end(); scene?.skip(); };
  if (calm()) { box.classList.add('still'); end(); } else if (lose || !known(r.prize) || !(r.prize > 0)) end(); else {
    const from = born + TONES[tone].at * 1000 + 330, step = now => { raf = 0; if (!box.isConnected) return; const k = Math.min(1, Math.max(0, (now - from) / 560)); if (k === 1) return end(); put(Math.floor(r.prize * (1 - (1 - k) ** 3))); raf = requestAnimationFrame(step); }; put(0); raf = requestAnimationFrame(step); }
  try { scene = stage(box, { tone, file: char, sfx }); } catch (e) { console.warn('cena do resultado', e); } // sem a cena, os valores e os botões continuam
  if (tone === 'safe') try { const s = sfx(); if (s?.ac) stopMusic = ease(s); } catch (e) { console.warn('música', e); }
  fitted = () => fit(box); requestAnimationFrame(fitted); document.fonts?.ready.then(() => box.isConnected && fit(box)); addEventListener('resize', fitted); new MutationObserver(fitted).observe(box.querySelector('.prActs'), { subtree: true, childList: true, attributeFilter: ['hidden'] });
  setTimeout(() => { if (box.isConnected && !box.contains(document.activeElement) && !document.querySelector('dialog[open]')) $('prAgain')?.focus({ preventScroll: true }); }, 900);
}

const shownIn = q => [...q.children].filter(e => !e.hidden).length;
function fit(box) { for (const q of [box.querySelector('dl'), box.querySelector('.prActs')]) q.dataset.n = shownIn(q); fitTo(box, box.querySelector('h1'), box.querySelector('.prBody')); }

// Botão da gravação: { text, wait } ou nada
export function clipButton(c) { const b = $('prClip'); if (!b) return; b.hidden = !c; if (c) { b.textContent = c.text; b.disabled = !!c.wait; } }
export function quiet() { stopMusic?.(); stopMusic = null; scene?.quiet(); }

// ================= Música calma de quem sai vivo (vitória e derrota usam os MP3 de result-stage.js) =================
const hz = m => 440 * 2 ** ((m - 69) / 12);
function band({ ac, bus, verb }, gain) { // instrumentos simples ligados a um volume só, para poder parar com suavidade
  const out = ac.createGain(), wet = ac.createGain(), nodes = []; out.gain.value = gain; wet.gain.value = .3; out.connect(bus); out.connect(wet); wet.connect(verb);
  const env = (g, t, peak, att, hold, rel) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + att); g.gain.setValueAtTime(peak, t + att + hold); g.gain.exponentialRampToValueAtTime(.0001, t + att + hold + rel); };
  const run = (n, t, len) => { n.start(t); n.stop(t + len); nodes.push(n); };
  return {
    strings(m, t, len, v = .05) { const f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'lowpass'; f.frequency.value = 1100; env(g, t, v, len * .35, len * .3, len * .5); f.connect(g).connect(out);
      for (const d of [-9, 0, 8]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = d; o.connect(f); run(o, t, len * 1.2); } },
    bell(m, t, v = .07) { for (const [r, a] of [[1, 1], [2.76, .35], [5.4, .12]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = hz(m) * r; env(g, t, v * a, .004, 0, 1.5 / r + .2); o.connect(g).connect(out); run(o, t, 1.9); } },
    stop() { const t = ac.currentTime; out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0, t, .08); for (const n of nodes) try { n.stop(t + .5); } catch (e) {} setTimeout(() => { out.disconnect(); wet.disconnect(); }, 700); },
  };
}
function ease(s) { const B = band(s, .8), T = s.ac.currentTime + .06; [62, 66, 69, 74, 78].forEach((m, i) => B.bell(m, T + i * .16, .08)); for (const m of [50, 57, 62, 66]) B.strings(m, T, 2.6, .035); return B.stop; }
