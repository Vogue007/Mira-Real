// Arenas públicas de teste (Etapa 02): as três categorias, a sala em que o jogador espera e a contagem.
// O servidor decide tudo (quem entra, quantos são, quando começa); aqui só se mostra o que ele mandou.
import { FIELD } from './honor-config.js?v=1';
const L = (pt, en, es) => ({ en, es })[window.NHI18N?.lang] || pt, LONG_WAIT = 120_000;
export const NAMES = { 10: () => 'Bronze', 20: () => 'Elite', 50: () => L('Lendária', 'Legendary', 'Legendaria') };
const people = () => L('jogadores', 'players', 'jugadores'), esc = n => String(n);
export const title = m => `${NAMES[m.entry]()} #${esc(m.number).padStart(3, '0')}`;
const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
export const price = entry => `${entry} ${L('NC de teste', 'test NC', 'NC de prueba')}`;
export const profile = m => `${m.players} ${people()} · ${m.diameter} m · ${m.ms / 60000} min`;
export const texts = {
  title: () => L('Arenas públicas', 'Public arenas', 'Arenas públicas'),
  intro: () => L('Escolha a categoria. O servidor encontra uma sala ou abre a próxima, só com pessoas.', 'Pick a category. The server finds a room or opens the next one, people only.', 'Elige la categoría. El servidor encuentra una sala o abre la siguiente, solo con personas.'),
  balance: () => L('Saldo de teste', 'Test balance', 'Saldo de prueba'),
  test: () => L('Teste · sem valor real', 'Test · no real value', 'Prueba · sin valor real'),
  pick: () => L('Escolha uma categoria.', 'Pick a category.', 'Elige una categoría.'),
  wait: () => L('Você está na fila. Deixe o jogo aberto.', 'You are in line. Keep the game open.', 'Estás en la fila. Deja el juego abierto.'),
  moved: () => L('Você foi para o começo da próxima sala.', 'You moved to the front of the next room.', 'Pasaste al inicio de la próxima sala.'),
  left: () => L('Você saiu da fila. Nada foi descontado.', 'You left the line. Nothing was charged.', 'Saliste de la fila. No se descontó nada.'),
  closed: () => L('A lista já fechou: a partida está sendo preparada.', 'The list is closed: the match is being prepared.', 'La lista ya cerró: la partida se está preparando.'),
  login: () => L('Entre na sua conta de novo para jogar nas arenas públicas.', 'Sign in again to play in the public arenas.', 'Entra en tu cuenta de nuevo para jugar en las arenas públicas.'),
  confirm: () => L('Entrar na fila?', 'Join the line?', '¿Entrar en la fila?'),
  confirmText: (entry, have) => L(`Quando a partida for formada, saem ${entry} NC de teste do seu saldo de teste (${have}). Não valem dinheiro, e sua carteira não é usada.`, `When the match is formed, ${entry} test NC leave your test balance (${have}). They have no cash value, and your wallet is not used.`, `Cuando se forme la partida, salen ${entry} NC de prueba de tu saldo de prueba (${have}). No valen dinero, y tu cartera no se usa.`),
  confirmYes: () => L('Entrar na fila', 'Join the line', 'Entrar en la fila'),
  cancelled: why => why === 'players' ? L('A partida foi cancelada: não havia jogadores prontos suficientes. Seus NC de teste voltaram.', 'The match was cancelled: not enough players were ready. Your test NC are back.', 'La partida se canceló: no había suficientes jugadores listos. Tus NC de prueba volvieron.') : L('A partida foi cancelada: o servidor não conseguiu preparar a arena. Seus NC de teste voltaram.', 'The match was cancelled: the server could not prepare the arena. Your test NC are back.', 'La partida se canceló: el servidor no pudo preparar la arena. Tus NC de prueba volvieron.'),
  preparing: () => L('Preparando arena', 'Preparing arena', 'Preparando arena'),
  others: (ready, of) => L(`Arena pronta. Esperando os outros: ${ready}/${of}`, `Arena ready. Waiting for the others: ${ready}/${of}`, `Arena lista. Esperando a los demás: ${ready}/${of}`),
  playing: () => L('Você ainda está em uma partida.', 'You are still in a match.', 'Todavía estás en una partida.'),
};
// Uma linha com o estado verdadeiro da sala que está formando.
function status(m, left) {
  const n = `${m.n}/${m.max} ${people()}`, miss = m.missing === 1 ? L('Falta 1', '1 more', 'Falta 1') : L(`Faltam ${m.missing}`, `${m.missing} more`, `Faltan ${m.missing}`);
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
// box: onde desenhar; act: { enter(entry), cancel(), training() }
export function createBoard(box, act) {
  let cats = [], mine = null, busy = false, at = 0, mineAt = 0, asked = 0, timer = 0, shape = '', old = false;
  box.classList.add('notr', 'fila'); box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.entry) act.enter(+b.dataset.entry); else if (b.dataset.do === 'stay') { asked = performance.now(); draw(); } else if (b.dataset.do) act[b.dataset.do](); });
  const set = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
  function build() {
    const key = [!!mine, window.NHI18N?.lang].join(); if (key === shape) return; shape = key;
    const rows = FIELD.tiers.map((t, i) => `<li><b>${i ? FIELD.tiers[i - 1].players + 1 : 10}–${t.players}</b> ${t.diameter} m · ${t.ms / 60000} min</li>`).join('');
    box.innerHTML = (mine ? `<section class="ficha minha" aria-live="polite"><small>${L('Sua sala', 'Your room', 'Tu sala')}</small><h2></h2><p class="est"></p><div class="barra" aria-hidden="true"><i></i><u></u></div><p class="dica"></p><div class="longa" hidden><p>${L('A espera está longa. O que você prefere?', 'This is taking long. What do you prefer?', 'La espera es larga. ¿Qué prefieres?')}</p><button type="button" data-do="stay">${L('Continuar esperando', 'Keep waiting', 'Seguir esperando')}</button><button type="button" data-do="training">${L('Ir para o treino', 'Go to training', 'Ir al entrenamiento')}</button></div><button type="button" data-do="cancel">${L('Sair da fila', 'Leave the line', 'Salir de la fila')}</button></section>` : '')
      + `<div class="cats">${Object.keys(NAMES).map(e => `<section class="cat c${e}" data-cat="${e}" aria-labelledby="cat${e}"><div class="ct">${emblem(e)}<div><h2 id="cat${e}">${NAMES[e]()}</h2><strong>${price(e)}</strong></div></div><p class="nf"></p><p class="est"></p><div class="min"><div class="barra" aria-hidden="true"><i></i></div><small></small></div><button type="button" data-entry="${e}"></button></section>`).join('')}</div>`
      + `<details class="ficha"><summary>${L('Como funciona', 'How it works', 'Cómo funciona')}</summary><p>${texts.intro()}</p><p class="agora"></p><p>${L('O tamanho e a duração da arena dependem do total de jogadores quando a lista fecha:', 'Arena size and duration depend on the number of players when the list closes:', 'El tamaño y la duración de la arena dependen del total de jugadores cuando la lista cierra:')}</p><ul>${rows}</ul></details>`;
  }
  function draw() {
    build(); const now = performance.now();
    if (mine) { const s = box.querySelector('.minha'), left = mine.left === null ? 0 : mine.left - (now - mineAt), forming = mine.state === 'forming'; set(s.querySelector('h2'), title(mine)); set(s.querySelector('.est'), status(mine, left)); s.querySelector('i').style.width = Math.min(100, mine.n / mine.max * 100) + '%'; s.querySelector('u').style.left = mine.min / mine.max * 100 + '%';
      set(s.querySelector('.dica'), mine.profile ? `${L('Arena confirmada', 'Arena confirmed', 'Arena confirmada')}: ${profile(mine.profile)}` : L('O tamanho e a duração da arena dependem do total final.', 'Arena size and duration depend on the final total.', 'El tamaño y la duración dependen del total final.')); s.querySelector('.longa').hidden = !(now - asked > LONG_WAIT && (forming || mine.state === 'waiting_server')); }
    for (const el of box.querySelectorAll('[data-cat]')) { const entry = +el.dataset.cat, here = mine?.entry === entry, c = old ? null : cats.find(x => x.entry === entry), m = here ? mine : c, b = el.querySelector('button'), bar = el.querySelector('.min');
      el.classList.toggle('on', here); b.disabled = !c || !!mine || busy; set(b, here ? L('Na fila', 'In line', 'En la fila') : L('Ver entrada', 'See entry', 'Ver entrada')); b.setAttribute('aria-label', b.textContent + ': ' + NAMES[entry]());
      if (!m) { set(el.querySelector('.nf'), L('Atualizando…', 'Updating…', 'Actualizando…')); set(el.querySelector('.est'), ''); bar.hidden = true; continue; } // sem dado do servidor, nenhum número
      const left = (m.left ?? 0) - (now - (here ? mineAt : at)), forming = m.state === 'forming' || m.state === 'empty';
      set(el.querySelector('.nf'), L(`${m.n} de ${m.max} na fila`, `${m.n} of ${m.max} in line`, `${m.n} de ${m.max} en la fila`)); set(el.querySelector('.est'), stage(m, left));
      bar.hidden = !forming; el.querySelector('i').style.width = Math.min(100, m.n / m.min * 100) + '%'; set(bar.querySelector('small'), L(`Mínimo para a contagem: ${m.min}`, `Minimum for the countdown: ${m.min}`, `Mínimo para la cuenta: ${m.min}`)); }
    const live = old ? [] : cats.filter(c => c.fighting || c.held); set(box.querySelector('.agora'), live.map(c => `${NAMES[c.entry]()}: ` + [c.fighting && `${c.fighting} ${L('em combate', 'in combat', 'en combate')}`, c.held && `${c.held} ${L('em salas já fechadas, esperando servidor', 'in closed rooms, waiting for a server', 'en salas ya cerradas, esperando servidor')}`].filter(Boolean).join(', ')).join(' · '));
  }
  addEventListener('nhlang', () => box.isConnected && box.classList.contains('fila') && draw());
  return {
    stale() { old = true; draw(); }, cats(list) { cats = list; old = false; at = performance.now(); draw(); }, busy(v) { busy = v; draw(); }, get mine() { return mine; },
    room(m) { if (m && (!mine || mine.entry !== m.entry)) asked = performance.now(); mine = m; mineAt = performance.now(); draw(); clearInterval(timer); if (m) timer = setInterval(() => box.isConnected && draw(), 250); },
    show() { clearInterval(timer); timer = setInterval(() => box.isConnected && draw(), 500); shape = ''; draw(); }, hide() { clearInterval(timer); shape = ''; box.classList.remove('notr', 'fila'); box.textContent = ''; }, open() { old = true; box.classList.add('notr', 'fila'); this.show(); },
  };
}
