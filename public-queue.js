// Arenas públicas: com NC da carteira (arenasValendo no config.js) ou, sem isso, com créditos de teste. As três categorias, a sala em que o jogador espera e a contagem.
// O servidor decide tudo (quem entra, quantos são, quando começa); aqui só se mostra o que ele mandou.
import { FIELD } from './honor-config.js?v=1';
import { placeOf, placeForEntry } from './honor-maps.js?v=2';
const L = (pt, en, es) => ({ en, es })[window.NHI18N?.lang] || pt, LONG_WAIT = 120_000;
export const PAY = !!window.NH_CONFIG?.arenasValendo; // valendo NC da carteira
export const NAMES = { 10: () => 'Bronze', 20: () => 'Elite', 50: () => L('Lendária', 'Legendary', 'Legendaria') };
const people = () => L('jogadores', 'players', 'jugadores'), esc = n => String(n);
export const title = m => `${NAMES[m.entry]()} #${esc(m.number).padStart(3, '0')}`;
const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
export const price = entry => `${entry} ${PAY ? 'NC' : L('NC de teste', 'test NC', 'NC de prueba')}`;
export const profile = m => `${m.players} ${people()} · ${m.diameter} m · ${m.ms / 60000} min`;
export const texts = {
  title: () => L('Arenas públicas', 'Public arenas', 'Arenas públicas'),
  intro: () => L('Escolha a categoria. O servidor encontra uma sala ou abre a próxima, só com pessoas.', 'Pick a category. The server finds a room or opens the next one, people only.', 'Elige la categoría. El servidor encuentra una sala o abre la siguiente, solo con personas.'),
  balance: () => PAY ? L('Sua carteira', 'Your wallet', 'Tu cartera') : L('Saldo de teste', 'Test balance', 'Saldo de prueba'),
  test: () => PAY ? L('Valendo NC', 'Playing for NC', 'Por NC') : L('Teste · sem valor real', 'Test · no real value', 'Prueba · sin valor real'),
  buy: () => L('Comprar NC', 'Buy NC', 'Comprar NC'),
  pick: () => L('Escolha uma categoria.', 'Pick a category.', 'Elige una categoría.'),
  wait: () => L('Você está na fila. Deixe o jogo aberto.', 'You are in line. Keep the game open.', 'Estás en la fila. Deja el juego abierto.'),
  moved: () => L('Você foi para o começo da próxima sala.', 'You moved to the front of the next room.', 'Pasaste al inicio de la próxima sala.'),
  left: () => PAY ? L('Você saiu da fila. Sua entrada volta para a carteira.', 'You left the line. Your entry goes back to your wallet.', 'Saliste de la fila. Tu entrada vuelve a la cartera.') : L('Você saiu da fila. Nada foi descontado.', 'You left the line. Nothing was charged.', 'Saliste de la fila. No se descontó nada.'),
  closed: () => L('A lista já fechou: a partida está sendo preparada.', 'The list is closed: the match is being prepared.', 'La lista ya cerró: la partida se está preparando.'),
  login: () => L('Entre na sua conta de novo para jogar nas arenas públicas.', 'Sign in again to play in the public arenas.', 'Entra en tu cuenta de nuevo para jugar en las arenas públicas.'),
  charge: entry => PAY ? L(`Os ${entry} NC saem da sua carteira agora. Se você sair antes de a lista fechar, eles voltam. A arena não cobra taxa: o que você ganhar é todo seu.`, `The ${entry} NC leave your wallet now. If you leave before the list closes, they come back. The arena charges no fee: everything you win is yours.`, `Los ${entry} NC salen de tu cartera ahora. Si sales antes de que cierre la lista, vuelven. La arena no cobra tasa: todo lo que ganes es tuyo.`) : L(`Os ${entry} NC de teste saem do saldo quando a partida é formada. Se você sair da fila antes, nada é descontado.`, `The ${entry} test NC leave your balance when the match is formed. If you leave the line before that, nothing is charged.`, `Los ${entry} NC de prueba salen del saldo cuando se forma la partida. Si sales de la fila antes, no se descuenta nada.`),
  cancelled: why => PAY ? why === 'players' ? L('A partida foi cancelada: não havia jogadores prontos suficientes. Sua entrada volta para a carteira.', 'The match was cancelled: not enough players were ready. Your entry goes back to your wallet.', 'La partida se canceló: no había suficientes jugadores listos. Tu entrada vuelve a la cartera.') : L('A partida foi cancelada: o servidor não conseguiu preparar a arena. Sua entrada volta para a carteira.', 'The match was cancelled: the server could not prepare the arena. Your entry goes back to your wallet.', 'La partida se canceló: el servidor no pudo preparar la arena. Tu entrada vuelve a la cartera.') : why === 'players' ? L('A partida foi cancelada: não havia jogadores prontos suficientes. Seus NC de teste voltaram.', 'The match was cancelled: not enough players were ready. Your test NC are back.', 'La partida se canceló: no había suficientes jugadores listos. Tus NC de prueba volvieron.') : L('A partida foi cancelada: o servidor não conseguiu preparar a arena. Seus NC de teste voltaram.', 'The match was cancelled: the server could not prepare the arena. Your test NC are back.', 'La partida se canceló: el servidor no pudo preparar la arena. Tus NC de prueba volvieron.'),
  preparing: () => L('Preparando arena', 'Preparing arena', 'Preparando arena'),
  others: (ready, of) => L(`Arena pronta. Esperando os outros: ${ready}/${of}`, `Arena ready. Waiting for the others: ${ready}/${of}`, `Arena lista. Esperando a los demás: ${ready}/${of}`),
  playing: () => L('Você ainda está em uma partida.', 'You are still in a match.', 'Todavía estás en una partida.'),
};
// Uma linha com o estado verdadeiro da sala que está formando.
function status(m, left) {
  const n = `${m.n}/${m.max} ${L('na fila', 'in line', 'en la fila')}`, miss = m.missing === 1 ? L('Falta 1', '1 more', 'Falta 1') : L(`Faltam ${m.missing}`, `${m.missing} more`, `Faltan ${m.missing}`);
  if (m.state === 'countdown') return left > 0 ? `${n} · ${L('Início em', 'Starts in', 'Inicio en')} ${clock(left)}` : `${n} · ${L('Fechando a lista', 'Closing the list', 'Cerrando la lista')}`;
  if (m.state === 'waiting_server') return `${n} · ${L('Aguardando servidor', 'Waiting for a server', 'Esperando servidor')}`; if (m.state === 'preparing') return `${n} · ${texts.preparing()}`;
  return `${n} · ${miss} ${L('para iniciar a contagem', 'to start the countdown', 'para iniciar la cuenta')}`;
}
// Emblemas das categorias: cobre com um galão, aço com dois, ouro com a coroa.
const METAL = { 10: ['#f0b48a', '#b4683a', '#5a2c14'], 20: ['#f1f6fb', '#8fa2b5', '#34414f'], 50: ['#fff0b5', '#e9ae38', '#7a4d08'] };
const MARK = { 10: '<path d="m14 27 10 7 10-7"/>', 20: '<path d="m14 21 10 7 10-7"/><path d="m14 29 10 7 10-7"/>', 50: '<path d="M14 32V19l5.5 5L24 16l4.5 8 5.5-5v13Z"/>' };
const emblem = e => `<svg class="emb" aria-hidden="true" viewBox="0 0 48 52"><defs><linearGradient id="emb${e}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${METAL[e][0]}"/><stop offset=".55" stop-color="${METAL[e][1]}"/><stop offset="1" stop-color="${METAL[e][2]}"/></linearGradient></defs><path d="M24 2 44 9v17c0 12-8.5 19.5-20 24C12.5 45.5 4 38 4 26V9Z" fill="#0b0c10" stroke="url(#emb${e})" stroke-width="4"/><g fill="none" stroke="url(#emb${e})" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${MARK[e]}</g></svg>`;
// Situação da próxima sala de uma categoria, sem repetir quantos estão na fila.
function stage(m, left) {
  if (m.state === 'countdown') return left > 0 ? `${L('Início em', 'Starts in', 'Inicio en')} ${clock(left)}` : L('Fechando a lista', 'Closing the list', 'Cerrando la lista');
  if (m.state === 'waiting_server') return L('Aguardando servidor', 'Waiting for a server', 'Esperando servidor'); if (m.state === 'preparing') return texts.preparing();
  return m.missing === 1 ? L('Falta 1 para a contagem', '1 more to start the countdown', 'Falta 1 para la cuenta') : L(`Faltam ${m.missing} para a contagem`, `${m.missing} more to start the countdown`, `Faltan ${m.missing} para la cuenta`);
}
// Resumo antes de reservar: mostra entrada, saldo e regras. Nada é enviado ao abrir ou ao voltar.
// o: { entry, have, one: regra de uma vida ligada }; act: { ok(), back(sending), training() }
let sheet = null;
export function closeEntry() { sheet?.close(); }
export function openEntry(o, act) {
  if (sheet?.open) return; if (!sheet) { sheet = document.createElement('dialog'); sheet.id = 'pubEntry'; sheet.className = 'notr'; sheet.setAttribute('aria-labelledby', 'peT'); (document.getElementById('nhLayer') || document.body).append(sheet); }
  const { entry, have } = o, short = have < entry, num = n => Number(n).toLocaleString(window.NHI18N?.locale || 'pt-BR', { maximumFractionDigits: 2 }), nc = n => `${num(n)} NC`, row = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`; let sending = false;
  const rules = o.one ? [L('Uma vida. Sem reentrada nesta partida.', 'One life. No re-entry in this match.', 'Una vida. Sin reingreso en esta partida.'), L('Ao eliminar, você recebe o acumulado do adversário.', 'When you eliminate someone, you receive everything they held.', 'Al eliminar, recibes lo acumulado del rival.'), L('Se for eliminado, perde o acumulado, incluindo a entrada.', 'If you are eliminated, you lose what you hold, including the entry.', 'Si te eliminan, pierdes lo acumulado, incluida la entrada.'), L('Ao fim do tempo, cada sobrevivente mantém o que acumulou.', 'When time runs out, each survivor keeps what they hold.', 'Al acabar el tiempo, cada sobreviviente conserva lo acumulado.')] : [];
  sheet.innerHTML = `<div class="peH">${emblem(entry)}<div><h2 id="peT">${placeOf(o.arena).name} · ${NAMES[entry]()}</h2><span class="simC${PAY ? ' vale' : ''}">${PAY ? texts.test() : L('Simulação — sem valor real', 'Simulation — no real value', 'Simulación — sin valor real')}</span></div></div>
<div class="peB"><dl>${row(L('Entrada', 'Entry', 'Entrada'), price(entry))}${row(L('Disponível', 'Available', 'Disponible'), nc(have))}${short ? row(L('Falta', 'Missing', 'Falta'), `<em>${nc(entry - have)}</em>`) : row(L('Após a reserva', 'After reserving', 'Después de la reserva'), nc(have - entry))}</dl>
${short ? `<p class="peN">${PAY ? L('Seu saldo não cobre esta entrada. Nada foi descontado.', 'Your balance does not cover this entry. Nothing was charged.', 'Tu saldo no cubre esta entrada. No se descontó nada.') : L('Seu saldo de teste não cobre esta entrada. Nada foi reservado, e nenhuma compra é feita sozinha.', 'Your test balance does not cover this entry. Nothing was reserved, and nothing is bought automatically.', 'Tu saldo de prueba no cubre esta entrada. No se reservó nada y no se compra nada automáticamente.')}</p>` : `<ul>${rules.map(r => `<li>${r}</li>`).join('')}<li>${o.charge || texts.charge(entry)}</li></ul>`}</div>
<div class="peA"><button type="button" class="gold" data-a="${short ? 'train' : 'ok'}">${short ? L('Treinar sem entrada', 'Train with no entry', 'Entrenar sin entrada') : `${L('Confirmar entrada', 'Confirm entry', 'Confirmar entrada')} · ${entry} NC`}</button>${short && o.add ? `<button type="button" data-a="add">${o.add}</button>` : ''}<button type="button" data-a="back">${L('Voltar', 'Back', 'Volver')}</button></div>`;
  const back = () => { act.back(sending); sheet.close(); };
  sheet.onclose = () => sheet.replaceChildren(); // o emblema escondido aqui apagaria o do cartão: os dois usam a mesma cor de fundo pelo nome
  sheet.oncancel = e => { e.preventDefault(); back(); };
  sheet.onclick = e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; if (b.dataset.a === 'back') return back(); if (b.dataset.a === 'add') { sheet.close(); return act.add(); } if (b.dataset.a === 'train') { sheet.close(); return act.training(); }
    if (sending) return; sending = b.disabled = true; b.textContent = L('Enviando…', 'Sending…', 'Enviando…'); act.ok(); };
  sheet.showModal();
}
// Arco da espera: aberto embaixo, como os arcos do campo de energia. value de 0 a 1.
const ARC = 'M 34.5 105.5 A 48 48 0 1 1 85.5 105.5', arc = `<div class="arco" aria-hidden="true"><svg viewBox="0 0 120 120"><path class="fundo" d="${ARC}" pathLength="100"/><path class="cheio" d="${ARC}" pathLength="100"/></svg><strong></strong><small></small></div>`, COUNT = 45_000;
// box: onde desenhar; act: { enter(entry), cancel(), training() }
export function createBoard(box, act) {
  let cats = [], mine = null, kept = null, busy = false, at = 0, mineAt = 0, asked = 0, timer = 0, shape = '', old = false;
  box.classList.add('notr', 'fila'); box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.entry) act.enter(+b.dataset.entry); else if (b.dataset.do === 'stay') { asked = performance.now(); draw(); } else if (b.dataset.do === 'how') box.querySelector('.comoD').showModal(); else if (b.dataset.do === 'ok') box.querySelector('.comoD').close(); else if (b.dataset.do) act[b.dataset.do](); });
  const set = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
  // O mapa de cada categoria é fixo e quem manda é o servidor; o servidor antigo, sem essa informação, usa sempre o Vale Verde.
  const arena = entry => { const c = cats.find(c => c.entry === entry); return c ? c.arena || 'vale' : placeForEntry(entry).key; };
  function build() {
    const key = [!!mine, window.NHI18N?.lang].join(); if (key === shape) return; shape = key;
    const rows = FIELD.tiers.map((t, i) => `<li><b>${i ? FIELD.tiers[i - 1].players + 1 : 10}–${t.players}</b> ${t.diameter} m · ${t.ms / 60000} min</li>`).join('');
    box.classList.toggle('espera', !!mine);
    box.innerHTML = (mine ? `<section class="minha">${arc}<div class="mt"><small>${L('Sua sala', 'Your room', 'Tu sala')} · <span class="onde"></span></small><h2></h2><p class="est"></p><p class="dica"></p><p class="res"></p><div class="longa" hidden><p>${L('A espera está longa. O que você prefere?', 'This is taking long. What do you prefer?', 'La espera es larga. ¿Qué prefieres?')}</p><button type="button" data-do="stay">${L('Continuar esperando', 'Keep waiting', 'Seguir esperando')}</button><button type="button" data-do="training">${L('Ir para o treino', 'Go to training', 'Ir al entrenamiento')}</button></div><button type="button" class="sair" data-do="cancel">${L('Sair da fila', 'Leave the line', 'Salir de la fila')}</button></div><p class="sr" role="status"></p></section>` : '')
      + `<div class="cats">${Object.keys(NAMES).map(e => `<section class="cat c${e}" data-cat="${e}" aria-labelledby="cat${e}"><div class="mapa"><img alt="" width="480" height="270"><span></span></div><div class="ct">${emblem(e)}<div><h2 id="cat${e}">${NAMES[e]()}</h2><strong>${price(e)}</strong></div></div><p class="nf"></p><p class="est"></p><div class="min"><div class="barra" aria-hidden="true"><i></i></div><small></small></div><button type="button" data-entry="${e}"></button></section>`).join('')}</div>`
      + `<button type="button" class="como" data-do="how">${L('Como funciona', 'How it works', 'Cómo funciona')}</button><dialog class="comoD" aria-label="${L('Como funciona', 'How it works', 'Cómo funciona')}"><p>${texts.intro()}</p><p class="agora"></p><p>${L('O tamanho e a duração da arena dependem do total de jogadores quando a lista fecha:', 'Arena size and duration depend on the number of players when the list closes:', 'El tamaño y la duración de la arena dependen del total de jugadores cuando la lista cierra:')}</p><ul>${rows}</ul><button type="button" class="gold" data-do="ok">${L('Entendi', 'Got it', 'Entendido')}</button></dialog>`;
  }
  function draw() {
    build(); const now = performance.now();
    if (mine) {
      const s = box.querySelector('.minha'), left = mine.left === null ? 0 : mine.left - (now - mineAt), forming = mine.state === 'forming', count = mine.state === 'countdown' && left > 0, lost = L('Sem conexão. Dados desatualizados; tentando de novo…', 'No connection. Data is out of date; trying again…', 'Sin conexión. Datos desactualizados; intentando de nuevo…');
      set(s.querySelector('.onde'), placeOf(arena(mine.entry)).name); set(s.querySelector('h2'), title(mine)); set(s.querySelector('.est'), old ? lost : status(mine, left)); s.classList.toggle('conta', count && !old); s.classList.toggle('velho', old); set(s.querySelector('.sr'), old ? lost : `${title(mine)} · ${stage(mine, count ? COUNT : left)}`);
      set(s.querySelector('.arco strong'), old ? '—' : count ? clock(left) : String(mine.n)); set(s.querySelector('.arco small'), old ? '' : count ? L('para começar', 'to start', 'para empezar') : L('na fila', 'in line', 'en la fila'));
      s.querySelector('.cheio').style.strokeDashoffset = 100 - 100 * (old ? 0 : count ? Math.min(1, left / COUNT) : forming ? Math.min(1, mine.n / mine.min) : 1);
      set(s.querySelector('.dica'), mine.profile ? `${L('Arena confirmada', 'Arena confirmed', 'Arena confirmada')}: ${profile(mine.profile)}` : L('A partida dura de 5 a 10 minutos. O tamanho e a duração dependem do total final.', 'The match lasts 5 to 10 minutes. Size and duration depend on the final total.', 'La partida dura de 5 a 10 minutos. El tamaño y la duración dependen del total final.'));
      set(s.querySelector('.res'), kept ? L(`Reserva de ${price(mine.entry)} confirmada. Sair antes de a lista fechar libera tudo.`, `${price(mine.entry)} reserved. Leaving before the list closes releases everything.`, `Reserva de ${price(mine.entry)} confirmada. Salir antes de que cierre la lista libera todo.`) : `${L('Entrada', 'Entry', 'Entrada')}: ${price(mine.entry)}. ${L('Se você sair antes de a lista fechar, nada é descontado.', 'If you leave before the list closes, nothing is charged.', 'Si sales antes de que cierre la lista, no se descuenta nada.')}`);
      s.querySelector('.sair').hidden = mine.state === 'preparing'; s.querySelector('.longa').hidden = !(now - asked > LONG_WAIT && (forming || mine.state === 'waiting_server'));
    }
    for (const el of box.querySelectorAll('[data-cat]')) { const entry = +el.dataset.cat, spot = placeOf(arena(entry)), img = el.querySelector('.mapa img'), here = mine?.entry === entry, c = old ? null : cats.find(x => x.entry === entry), m = here ? mine : c, b = el.querySelector('button'), bar = el.querySelector('.min');
      if (img.getAttribute('src') !== spot.thumb) img.src = spot.thumb; set(el.querySelector('.mapa span'), spot.name); el.classList.toggle('on', here); b.disabled = !c || !!mine || busy; set(b, here ? L('Na fila', 'In line', 'En la fila') : L('Ver entrada', 'See entry', 'Ver entrada')); b.setAttribute('aria-label', b.textContent + ': ' + NAMES[entry]());
      if (!m) { set(el.querySelector('.nf'), L('Atualizando…', 'Updating…', 'Actualizando…')); set(el.querySelector('.est'), ''); bar.hidden = true; continue; } // sem dado do servidor, nenhum número
      const left = (m.left ?? 0) - (now - (here ? mineAt : at)), forming = m.state === 'forming' || m.state === 'empty';
      set(el.querySelector('.nf'), L(`${m.n} de ${m.max} na fila`, `${m.n} of ${m.max} in line`, `${m.n} de ${m.max} en la fila`)); set(el.querySelector('.est'), stage(m, left));
      bar.hidden = !forming; el.querySelector('i').style.width = Math.min(100, m.n / m.min * 100) + '%'; set(bar.querySelector('small'), L(`Mínimo para a contagem: ${m.min}`, `Minimum for the countdown: ${m.min}`, `Mínimo para la cuenta: ${m.min}`)); }
    const live = old ? [] : cats.filter(c => c.fighting || c.held); set(box.querySelector('.agora'), live.map(c => `${NAMES[c.entry]()}: ` + [c.fighting && `${c.fighting} ${L('em combate', 'in combat', 'en combate')}`, c.held && `${c.held} ${L('em salas já fechadas, esperando servidor', 'in closed rooms, waiting for a server', 'en salas ya cerradas, esperando servidor')}`].filter(Boolean).join(', ')).join(' · '));
  }
  addEventListener('nhlang', () => box.isConnected && box.classList.contains('fila') && draw());
  return {
    held(n) { kept = n; draw(); }, // carteira de teste: quanto o servidor diz que está reservado
    stale() { old = true; draw(); }, cats(list) { cats = list; old = false; at = performance.now(); draw(); }, busy(v) { busy = v; draw(); }, arena, get mine() { return mine; },
    room(m) { if (m) old = false; if (m && (!mine || mine.entry !== m.entry)) asked = performance.now(); mine = m; mineAt = performance.now(); draw(); clearInterval(timer); if (m) timer = setInterval(() => box.isConnected && draw(), 250); },
    show() { clearInterval(timer); timer = setInterval(() => box.isConnected && draw(), 500); shape = ''; draw(); }, hide() { clearInterval(timer); shape = ''; box.classList.remove('notr', 'fila'); box.textContent = ''; }, open() { old = true; box.classList.add('notr', 'fila'); this.show(); },
  };
}
