// Modo Extração das Arenas públicas: botão, contagem, avisos, som e textos.
// Só é baixado quando o servidor avisa que o modo existe. O servidor decide tudo: aqui se pede e se mostra a resposta.
const G = window.NHG, $ = id => document.getElementById(id), L = (pt, en, es) => ({ en, es })[window.NHI18N?.lang] || pt;
const num = n => Number(n).toLocaleString(window.NHI18N?.locale || 'pt-BR', { maximumFractionDigits: 0 }), secs = ms => Math.max(0, Math.ceil(ms / 1000));
const PAY = !!window.NH_CONFIG?.arenasValendo, unitOf = () => PAY ? 'NC' : L('NC de teste', 'test NC', 'NC de prueba'); // valendo NC da carteira
export const texts = {
  changed: () => L('Esta opção mudou no servidor. Confira e confirme de novo. Nada foi descontado.', 'This option changed on the server. Check it and confirm again. Nothing was charged.', 'Esta opción cambió en el servidor. Revísala y confirma de nuevo. No se descontó nada.'),
  mode_off: () => L('O modo Extração está desligado agora. Nada foi descontado.', 'Extraction mode is off right now. Nothing was charged.', 'El modo Extracción está apagado ahora. No se descontó nada.'),
  map_unavailable: () => L('Este mapa está indisponível agora. Nada foi descontado, e você não vai para outro mapa.', 'This map is unavailable right now. Nothing was charged, and you will not be moved to another map.', 'Este mapa no está disponible ahora. No se descontó nada y no irás a otro mapa.'),
  mismatch: () => texts.changed(),
  no_points: () => PAY ? L('Saldo insuficiente', 'Not enough balance', 'Saldo insuficiente') : L('Saldo de teste insuficiente', 'Not enough test balance', 'Saldo de prueba insuficiente'),
  already_in: () => L('Você já está em uma fila ou partida.', 'You are already in a line or match.', 'Ya estás en una fila o partida.'),
  quit: () => L('Abandonar partida', 'Abandon match', 'Abandonar partida'),
  quitTitle: () => L('Abandonar a partida?', 'Abandon the match?', '¿Abandonar la partida?'),
  quitText: () => L('Abandonar não é extrair. Seu personagem continua na arena, pode ser eliminado, e você perde o que acumulou. Para sair com os seus NC, use Extrair.', 'Abandoning is not extracting. Your character stays in the arena, can be eliminated, and you lose what you hold. To leave with your NC, use Extract.', 'Abandonar no es extraer. Tu personaje sigue en la arena, puede ser eliminado y pierdes lo acumulado. Para salir con tus NC, usa Extraer.'),
};
// Por que parou, ou por que não começou.
const STOP = {
  dano: () => L('dano recebido', 'damage taken', 'daño recibido'), tiro: () => L('você atirou', 'you fired', 'disparaste'), granada: () => L('você lançou uma granada', 'you threw a grenade', 'lanzaste una granada'), cura: () => L('você usou a recarga de vida', 'you used a heal', 'usaste la recarga de vida'),
  circulo: () => L('você saiu do círculo', 'you left the circle', 'saliste del círculo'), andar: () => L('você mudou de piso', 'you changed floors', 'cambiaste de piso'), zona: () => L('você saiu da área segura', 'you left the safe area', 'saliste del área segura'), conexao: () => L('conexão perdida', 'connection lost', 'conexión perdida'),
  final: () => L('fase final', 'final phase', 'fase final'), fim: () => L('a partida terminou', 'the match ended', 'la partida terminó'), servidor: () => L('o servidor parou', 'the server stopped', 'el servidor se detuvo'),
};
const DENY = {
  abate: () => L('Elimine um adversário para poder extrair', 'Eliminate an opponent to be able to extract', 'Elimina a un rival para poder extraer'), final: () => L('Extração fechada: fase final', 'Extraction closed: final phase', 'Extracción cerrada: fase final'), cura: () => L('Espere a recarga de vida terminar', 'Wait for the heal to finish', 'Espera a que termine la recarga de vida'),
  solo: () => L('Fique parado no chão para extrair', 'Stand on the ground to extract', 'Quédate en el suelo para extraer'), zona: () => L('Volte para a área segura para extrair', 'Return to the safe area to extract', 'Vuelve al área segura para extraer'),
};
const UP = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5M5 22h14"/></svg>', RING = 2 * Math.PI * 21;
const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'public-extraction.css?v=2'; document.head.append(css);

let fx = null, fxLoad = null, on = false, match = null, me = null, box = null, mine = null, last = {}, tap = 0, asked = 0, said = {}, beat = 0, send = () => {}, paint = '';
const others = new Map();
function build() {
  if (box) return; box = document.createElement('div'); box.id = 'extHud'; box.className = 'notr'; box.hidden = true;
  box.innerHTML = `<button type="button" id="bExt">${UP}<span><b></b><small></small></span></button><div class="run" hidden><svg class="ring" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"/><circle class="go" cx="24" cy="24" r="21"/></svg><strong role="timer"></strong><span><b></b><small></small></span><button type="button" id="bExtNo"></button></div>`;
  $('game').append(box); const press = (el, f) => el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); f(); }); press(box.querySelector('#bExt'), start); press(box.querySelector('#bExtNo'), cancel);
  for (const b of box.querySelectorAll('button')) b.addEventListener('click', e => { if (e.detail === 0) b.id === 'bExt' ? start() : cancel(); }); // teclado e leitor de tela
  addEventListener('keydown', e => { if (on && !e.repeat && (e.key === 'x' || e.key === 'X') && !document.querySelector('dialog[open]')) mine ? cancel() : start(); });
}
function start() { if (!on || mine || box.hidden) return; if (!last.k) return G.status(DENY.abate(), 1600); if (last.xc <= match.rules.ms) return G.status(DENY.final(), 1600); const now = performance.now(); if (now - asked < 400) return; asked = now; tap = Math.max(tap, last.xn || 0) + 1; send({ t: 'extract', n: tap }); }
function cancel() { if (mine) send({ t: 'extcancel' }); }
const set = (el, t) => { if (el.textContent !== t) el.textContent = t; };
function draw() {
  if (!box || box.hidden) return; const now = performance.now(), a = box.querySelector('#bExt'), r = box.querySelector('.run'), unit = unitOf(); a.hidden = !!mine; r.hidden = !mine;
  if (mine) { const left = Math.max(0, mine.until - now), k = 1 - left / (mine.until - mine.from); set(r.querySelector('strong'), String(secs(left))); r.querySelector('.go').style.strokeDashoffset = RING * k; set(r.querySelector('b'), L('Fique no círculo', 'Stay in the circle', 'Quédate en el círculo')); set(r.querySelector('small'), `${L('Você leva', 'You take', 'Te llevas')} ${num(last.pot || 0)} ${unit}`); set(r.querySelector('button'), L('Cancelar extração', 'Cancel extraction', 'Cancelar extracción')); return; }
  const shut = last.xc <= match.rules.ms, ready = last.k > 0 && !shut, warn = ready && last.xc <= match.rules.warnMs, key = matchMedia('(pointer:fine)').matches ? ' (X)' : '';
  a.classList.toggle('off', !ready); a.classList.toggle('warn', warn); a.setAttribute('aria-disabled', !ready);
  set(a.querySelector('b'), shut ? L('Extração fechada', 'Extraction closed', 'Extracción cerrada') : L('Extrair', 'Extract', 'Extraer') + (ready ? key : ''));
  set(a.querySelector('small'), shut ? L('Fase final', 'Final phase', 'Fase final') : !ready ? L('Elimine 1 adversário', 'Eliminate 1 opponent', 'Elimina a 1 rival') : warn ? `${num(last.pot || 0)} NC · ${L('inicie em até', 'start within', 'inicia en')} ${secs(last.xc - match.rules.ms)} s` : `${L('Leva', 'Take', 'Llevas')} ${num(last.pot || 0)} ${unit}`);
}
// ---------- Som: curto, feito na hora ----------
function tone(list, peak = .07) { try { const s = G.sfx(); if (!s) return; const t = s.ac.currentTime; for (const [f, at, len, type = 'sine'] of list) { const o = s.ac.createOscillator(), g = s.ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(.0001, t + at); g.gain.exponentialRampToValueAtTime(peak, t + at + .02); g.gain.exponentialRampToValueAtTime(.0001, t + at + len); o.connect(g).connect(s.bus); o.start(t + at); o.stop(t + at + len + .05); } } catch (e) {} }
// ---------- Chamado pela arena pública ----------
export const arm = (m, id, post) => { match = m; me = id; send = post; last = { k: 0, xc: Infinity, xn: 0 }; said = {}; mine = null; others.clear(); fx?.clear(); };
export function begin() { if (!match) return; build(); on = true; box.hidden = false; $('game').classList.add('extracao'); set($('bQuit'), texts.quit()); $('bQuit').classList.add('notr'); fxLoad ||= import('./extraction-fx.js?v=1').then(m => { fx = m.createExtractionFx(!!window.NH_LITE || (navigator.deviceMemory || 8) < 4); if (on) for (const [id, e] of others) fx.begin(id, e); }).catch(() => { fxLoad = null; }); draw(); }
export function finish() { on = false; mine = null; others.clear(); fx?.clear(); if (box) box.hidden = true; $('game').classList.remove('extracao', 'extraindo'); if ($('bQuit').classList.contains('notr')) { $('bQuit').classList.remove('notr'); $('bQuit').textContent = 'Sair da partida'; } match = null; }
export function state(m) { // xc: quanto falta para a extração fechar; xn: último pedido que o servidor aceitou ler
  if (!on || !match || m.xc === undefined) return; last = m;
  const R = match.rules, before = m.xc - R.ms; if (!said.warn && m.xc <= R.warnMs && before > 0) { said.warn = true; G.status(L(`Fase final em ${secs(m.xc)} s: inicie a extração em até ${secs(before)} s`, `Final phase in ${secs(m.xc)} s: start extracting within ${secs(before)} s`, `Fase final en ${secs(m.xc)} s: inicia la extracción en ${secs(before)} s`), 3600); tone([[660, 0, .18], [660, .24, .18]]); }
  if (!said.shut && before <= 0 && !mine) { said.shut = true; if (said.warn) G.status(DENY.final(), 2400); } draw();
}
export function news(m) { // alguém começou: o círculo fica no lugar que o servidor marcou
  const now = performance.now(), e = { x: m.x, y: m.y, z: m.z, r: match?.rules.radius || 2, from: now - (m.ms - m.left), until: now + m.left }; if (m.i === me) { if (mine && mine.n === m.n) { mine.until = e.until; return; } mine = { ...e, n: m.n }; beat = 0; $('game').classList.add('extraindo'); tone([[392, 0, .16], [587, .1, .22]]); draw(); }
  others.set(m.i, e); if (on) fx?.begin(m.i, e);
}
export function stop(m) {
  others.delete(m.i); fx?.stop(m.i, m.ok); if (m.i !== me) return; const had = mine; mine = null; $('game').classList.remove('extraindo'); draw(); if (m.ok || !had) return;
  G.status(m.why === 'cancelado' ? L('Extração cancelada', 'Extraction cancelled', 'Extracción cancelada') : `${L('Extração interrompida', 'Extraction interrupted', 'Extracción interrumpida')}: ${(STOP[m.why] || STOP.conexao)()}`, 2600); tone([[330, 0, .16, 'triangle'], [220, .12, .26, 'triangle']], .09);
}
export function denied(m) { G.status((DENY[m.why] || DENY.solo)(), 1800); }
export function done() { mine = null; if (box) box.hidden = true; $('game').classList.remove('extraindo'); G.status(L('EXTRAÇÃO CONCLUÍDA', 'EXTRACTION COMPLETE', 'EXTRACCIÓN COMPLETADA'), 2600); tone([[523, 0, .5], [659, .09, .5], [784, .18, .6], [1047, .3, .9]], .08); }
export function frame(scene) { fx?.frame(scene); if (!mine) return; const s = secs(mine.until - performance.now()); if (s !== beat) { if (beat) tone([[s <= 3 ? 988 : 740, 0, .09]], .04); beat = s; } draw(); }
