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
  test: () => L('Teste — sem valor real', 'Test — no real value', 'Prueba — sin valor real'),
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
// box: onde desenhar; act: { enter(entry), cancel(), training() }
export function createBoard(box, act) {
  let cats = [], mine = null, busy = false, at = 0, mineAt = 0, asked = 0, timer = 0, shape = '';
  box.classList.add('notr', 'fila'); box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.entry) act.enter(+b.dataset.entry); else if (b.dataset.do === 'stay') { asked = performance.now(); draw(); } else if (b.dataset.do) act[b.dataset.do](); });
  const set = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
  function build() {
    const key = [cats.length, !!mine, window.NHI18N?.lang].join(); if (key === shape) return; shape = key;
    const rows = FIELD.tiers.map((t, i) => `<li><b>${i ? FIELD.tiers[i - 1].players + 1 : 10}–${t.players}</b> ${t.diameter} m · ${t.ms / 60000} min</li>`).join('');
    box.innerHTML = (mine ? `<section class="ficha minha" aria-live="polite"><small>${L('Sua sala', 'Your room', 'Tu sala')}</small><h2></h2><p class="est"></p><div class="barra" aria-hidden="true"><i></i><u></u></div><p class="dica"></p><div class="longa" hidden><p>${L('A espera está longa. O que você prefere?', 'This is taking long. What do you prefer?', 'La espera es larga. ¿Qué prefieres?')}</p><button type="button" data-do="stay">${L('Continuar esperando', 'Keep waiting', 'Seguir esperando')}</button><button type="button" data-do="training">${L('Ir para o treino', 'Go to training', 'Ir al entrenamiento')}</button></div><button type="button" data-do="cancel">${L('Sair da fila', 'Leave the line', 'Salir de la fila')}</button></section>` : '')
      + cats.map(c => `<div class="ficha cat" data-cat="${c.entry}"><b></b><p class="est"></p><p class="mais"></p><button type="button" data-entry="${c.entry}"></button></div>`).join('')
      + `<details class="ficha"><summary>${L('Tamanho e duração da arena', 'Arena size and duration', 'Tamaño y duración de la arena')}</summary><p>${L('Dependem do total de jogadores quando a lista fecha:', 'They depend on the number of players when the list closes:', 'Dependen del total de jugadores cuando la lista cierra:')}</p><ul>${rows}</ul></details>`;
  }
  function draw() {
    build(); const now = performance.now();
    if (mine) { const s = box.querySelector('.minha'), left = mine.left === null ? 0 : mine.left - (now - mineAt), forming = mine.state === 'forming'; set(s.querySelector('h2'), title(mine)); set(s.querySelector('.est'), status(mine, left)); s.querySelector('i').style.width = Math.min(100, mine.n / mine.max * 100) + '%'; s.querySelector('u').style.left = mine.min / mine.max * 100 + '%';
      set(s.querySelector('.dica'), mine.profile ? `${L('Arena confirmada', 'Arena confirmed', 'Arena confirmada')}: ${profile(mine.profile)}` : L('O tamanho e a duração da arena dependem do total final.', 'Arena size and duration depend on the final total.', 'El tamaño y la duración dependen del total final.')); s.querySelector('.longa').hidden = !(now - asked > LONG_WAIT && (forming || mine.state === 'waiting_server')); }
    for (const c of cats) { const el = box.querySelector(`[data-cat="${c.entry}"]`); if (!el) continue; const here = mine?.entry === c.entry, m = here ? mine : c, left = (m.left ?? 0) - (now - (here ? mineAt : at)), b = el.querySelector('button'), waiting = (here && !mine.profile ? mine.n : c.n) + c.held;
      set(el.querySelector('b'), `${NAMES[c.entry]()} · ${price(c.entry)}`); set(el.querySelector('.est'), (m.number && !here ? `#${esc(m.number).padStart(3, '0')} · ` : '') + status(m, left));
      set(el.querySelector('.mais'), `${L('Aguardando', 'Waiting', 'Esperando')}: ${waiting} · ${L('Em combate', 'In combat', 'En combate')}: ${c.fighting}` + (c.games ? ` (${c.games} ${c.games === 1 ? L('partida', 'match', 'partida') : L('partidas', 'matches', 'partidas')})` : ''));
      el.classList.toggle('on', here); b.disabled = !!mine || busy; set(b, here ? L('Na fila', 'In line', 'En la fila') : L('Entrar', 'Join', 'Entrar')); }
  }
  addEventListener('nhlang', () => box.isConnected && box.classList.contains('fila') && draw());
  return {
    cats(list) { cats = list; at = performance.now(); draw(); }, busy(v) { busy = v; draw(); }, get mine() { return mine; },
    room(m) { if (m && (!mine || mine.entry !== m.entry)) asked = performance.now(); mine = m; mineAt = performance.now(); draw(); clearInterval(timer); if (m) timer = setInterval(() => box.isConnected && draw(), 250); },
    show() { clearInterval(timer); timer = setInterval(() => box.isConnected && draw(), 500); shape = ''; draw(); }, hide() { clearInterval(timer); shape = ''; box.classList.remove('notr', 'fila'); box.textContent = ''; }, open() { box.classList.add('notr', 'fila'); this.show(); },
  };
}
