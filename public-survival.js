// Sobrevivência das arenas públicas de teste (Etapa 03): textos, placar no jogo e tela de resultado.
// Só aparece quando o servidor avisa que a regra está ligada. O servidor decide tudo; aqui só se mostra o que ele mandou.
import { showResult } from './public-result.js?v=5';
const L = (pt, en, es) => ({ en, es })[window.NHI18N?.lang] || pt, $ = id => document.getElementById(id);
const pts = n => Number(n).toLocaleString(window.NHI18N?.locale || 'pt-BR', { maximumFractionDigits: 0 });
const nc = n => `${pts(n)} ${L('NC de teste', 'test NC', 'NC de prueba')}`, signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + pts(Math.abs(n));
export const texts = {
  sim: () => L('Simulação — sem valor real', 'Simulation — no real value', 'Simulación — sin valor real'),
  rule: () => L('Você tem uma vida. Quem elimina herda tudo o que a pessoa acumulou.', 'You have one life. Whoever eliminates a player inherits everything they had.', 'Tienes una vida. Quien elimina hereda todo lo acumulado.'),
  last: () => L('Último sobrevivente', 'Last survivor', 'Último sobreviviente'),
  review: () => L('Resultado em revisão', 'Result under review', 'Resultado en revisión'),
  cancelled: () => L('Partida cancelada. Não houve vencedor, e a entrada de teste foi devolvida.', 'Match cancelled. There was no winner, and the test entry was returned.', 'Partida cancelada. No hubo ganador y la entrada de prueba fue devuelta.'),
  holding: () => L('A partida parou por uma falha. Aguarde o servidor restabelecer: ela volta de onde estava.', 'The match stopped because of a failure. Please wait for the server: it will continue where it stopped.', 'La partida se detuvo por una falla. Espera al servidor: seguirá donde estaba.'),
  gone: () => L('A partida não voltou em 10 minutos. Quando a conexão voltar, mostramos o que aconteceu. Se ela foi cancelada, sua entrada é devolvida.', 'The match did not come back in 10 minutes. When the connection returns, we will show what happened. If it was cancelled, your entry is returned.', 'La partida no volvió en 10 minutos. Cuando vuelva la conexión, mostraremos qué pasó. Si se canceló, tu entrada se devuelve.'),
  settled: m => m.why === 'draw' ? `${L('Empate confirmado', 'Draw confirmed', 'Empate confirmado')}: +${nc(m.amount)}` : `${L('Partida cancelada. Entrada devolvida', 'Match cancelled. Entry returned', 'Partida cancelada. Entrada devuelta')}: ${nc(m.amount)}`,
  video: () => L('Ver vídeo da eliminação', 'Watch the elimination video', 'Ver video de la eliminación'),
  save: () => L('Salvar no celular', 'Save to phone', 'Guardar en el celular'),
  mine: () => L('Gravação real da sua tela na última eliminação.', 'Real recording of your screen at your last elimination.', 'Grabación real de tu pantalla en tu última eliminación.'),
  theirs: () => L('Gravação real da tela de quem te eliminou:', 'Real recording of the screen of who eliminated you:', 'Grabación real de la pantalla de quien te eliminó:'),
  replay: () => L('Reconstrução aproximada, sem som, só com o que você podia ver.', 'Approximate reconstruction, without sound, showing only what you could see.', 'Reconstrucción aproximada, sin sonido, solo con lo que podías ver.'),
  kill: (name, got, pot) => `${L('Você eliminou', 'You eliminated', 'Eliminaste a')} ${name} · +${nc(got)} · ${L('Acumulado', 'Total held', 'Acumulado')}: ${pts(pot)}`,
};
export function hud(m) { // vivos no lugar da contagem de jogadores; o tempo é o relógio do jogo
  const box = $('pubHud'); if (!box.querySelector('small')) { box.classList.add('notr'); box.innerHTML = '<b></b><small></small>'; }
  set(box.firstChild, (m.al == null ? '' : (m.al === 1 ? L('1 vivo', '1 alive', '1 vivo') : `${m.al} ${L('vivos', 'alive', 'vivos')}`) + ' · ') + (m.k === 1 ? L('1 abate', '1 kill', '1 baja') : `${m.k ?? 0} ${L('abates', 'kills', 'bajas')}`));
  set(box.lastChild, `${L('Acumulado provisório', 'Provisional total', 'Acumulado provisional')}: ${nc(m.pot)}`); // ainda em disputa: não é saldo
}
const clock = ms => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const set = (el, t) => { if (el.textContent !== t) el.textContent = t; };
// Espera durante a partida: cobre o jogo e segura os toques. o: { until, go, lost } ou null para tirar.
let holdT = 0;
export function wait(o, leave) {
  let box = $('pubHold'); clearInterval(holdT); if (!o) { box?.remove(); return; }
  if (!box) { box = document.createElement('div'); box.id = 'pubHold'; box.className = 'notr'; box.setAttribute('role', 'alertdialog'); box.innerHTML = '<div><i aria-hidden="true"></i><h2></h2><p></p><strong></strong><button type="button"></button></div>'; $('game').append(box); }
  const [h, p, n, b] = ['h2', 'p', 'strong', 'button'].map(t => box.querySelector(t)); box.classList.toggle('go', !!o.go); b.hidden = !!o.go; b.textContent = L('Sair e esperar fora', 'Leave and wait outside', 'Salir y esperar fuera'); b.onclick = leave;
  set(h, o.go ? L('A partida vai voltar', 'The match is coming back', 'La partida va a volver') : o.lost ? L('Reconectando…', 'Reconnecting…', 'Reconectando…') : L('Aguarde o servidor restabelecer', 'Waiting for the server', 'Espera a que vuelva el servidor'));
  set(p, o.go ? L('Tudo continua de onde parou.', 'Everything continues where it stopped.', 'Todo sigue donde se detuvo.') : o.lost ? L('Estamos sem resposta do servidor. Confira também a sua internet. Se o servidor caiu, a partida volta de onde parou.', 'The server is not answering. Please check your internet too. If the server went down, the match continues where it stopped.', 'El servidor no responde. Revisa también tu internet. Si el servidor cayó, la partida seguirá donde se detuvo.') : L('A partida parou para todos e volta de onde estava. Se não voltar no tempo abaixo, ela é cancelada e todos recebem a entrada de volta.', 'The match stopped for everyone and will continue where it was. If it does not come back within the time below, it is cancelled and everyone gets their entry back.', 'La partida se detuvo para todos y seguirá donde estaba. Si no vuelve en el tiempo de abajo, se cancela y todos reciben su entrada.'));
  const draw = () => { const s = Math.max(0, Math.ceil((o.until - performance.now()) / 1000)); set(n, o.go ? String(s) : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); }; draw(); holdT = setInterval(draw, 250);
}
// Segundo botão da tela de resultado. state: 'wait' (partida em andamento), 'coming', 'making', 'ready', 'mine', 'none' ou null
export function videoButton(state) {
  const b = $('prVideo'); if (!b) return; b.hidden = !state; if (!state) return; b.disabled = state !== 'ready' && state !== 'mine';
  b.textContent = state === 'wait' ? L('Vídeo no fim da partida', 'Video when the match ends', 'Video al final de la partida') : state === 'coming' ? L('Recebendo o vídeo…', 'Receiving the video…', 'Recibiendo el video…') : state === 'making' ? L('Preparando o vídeo…', 'Preparing the video…', 'Preparando el video…') : state === 'mine' ? L('Ver seu vídeo', 'Watch your video', 'Ver tu video') : state === 'none' ? L('Sem vídeo desta eliminação', 'No video of this elimination', 'Sin video de esta eliminación') : L('Ver vídeo', 'Watch video', 'Ver video');
}
// Empate: dois ou mais que se eliminaram no mesmo instante dividem a soma por igual. A sobra existe só quando a conta não é exata.
const tied = o => { const n = o.group > 2 ? o.group : 2, rest = o.sum ? o.sum - o.result * n : 0; return `${L('Eliminação simultânea.', 'Simultaneous elimination.', 'Eliminación simultánea.')} ${n > 2 ? L(`${n} jogadores se eliminaram ao mesmo tempo, e a soma foi dividida por igual.`, `${n} players eliminated each other at the same time, and the total was split equally.`, `${n} jugadores se eliminaron al mismo tiempo, y la suma se dividió por igual.`) : L('Vocês dois se eliminaram ao mesmo tempo, e a soma foi dividida por igual.', 'You eliminated each other at the same time, and the total was split equally.', 'Se eliminaron al mismo tiempo, y la suma se dividió por igual.')}${rest > 0 ? ' ' + L(`Sobra para o caixa da empresa: ${nc(rest)}.`, `Left over for the company: ${nc(rest)}.`, `Sobra para la caja de la empresa: ${nc(rest)}.`) : ''}`; };
export const tag = v => `${pts(v)} NC`;

// o: { how: 'out' | 'last' | 'time' | 'draw' | 'review' | 'cancelled', result, start, kills, lost, by, nade, balance, entry, clip }
export function result(o, act, sfx, char) {
  const draw = o.how === 'draw', out = o.how === 'out', start = o.start ?? o.entry, review = o.how === 'review' || o.review, off = o.how === 'cancelled';
  showResult({ kind: out ? 'lose' : o.how === 'last' ? 'win' : 'safe', sign: '', wave: true, prize: out ? o.lost : off ? o.returned || 0 : o.result || 0, entry: o.entry, kills: o.kills, balance: o.balance, by: o.by, nade: o.nade, clip: o.clip, unit: L('NC de teste', 'test NC', 'NC de prueba') }, act, sfx, char);
  const box = $('pubResult'); box.classList.add('notr', 'sv'); box.classList.toggle('off', !!(off || review || draw)); const label = (id, t) => { $(id).parentNode.querySelector('dt').textContent = t; };
  const vid = document.createElement('button'); vid.type = 'button'; vid.id = 'prVideo'; vid.hidden = true; vid.onclick = act.video; $('prClip').after(vid);
  $('prTitle').textContent = draw ? L('Empate', 'Draw', 'Empate') : off ? L('Partida cancelada', 'Match cancelled', 'Partida cancelada') : out ? L('Você foi eliminado', 'You were eliminated', 'Fuiste eliminado') : o.how === 'review' ? L('Em revisão', 'Under review', 'En revisión') : o.how === 'last' ? L('Vitória', 'Victory', 'Victoria') : L('Você sobreviveu', 'You survived', 'Sobreviviste');
  $('prSub').textContent = draw ? tied(o) + (o.later ? ' ' + L('Entra no seu saldo quando a partida terminar.', 'It is added to your balance when the match ends.', 'Entra en tu saldo cuando termine la partida.') : '') : off ? (o.why === 'server' ? L('O servidor falhou antes de a partida começar.', 'The server failed before the match started.', 'El servidor falló antes de que empezara la partida.') : L('O servidor não voltou em 10 minutos. Não houve vencedor.', 'The server did not come back in 10 minutes. There was no winner.', 'El servidor no volvió en 10 minutos. No hubo ganador.')) : out ? (review ? L('Vocês se eliminaram ao mesmo tempo. O valor ficou em revisão.', 'You eliminated each other at the same time. The amount is under review.', 'Se eliminaron al mismo tiempo. El valor quedó en revisión.') : (o.nade ? L('Granada de ', 'Grenade from ', 'Granada de ') : L('Quem te eliminou: ', 'Eliminated by: ', 'Te eliminó: ')) + o.by) : o.how === 'review' ? L('Esta partida teve um caso sem regra definida. O valor abaixo não está confirmado.', 'This match had a case with no defined rule. The amount below is not confirmed.', 'Esta partida tuvo un caso sin regla definida. El valor no está confirmado.') : o.how === 'last' ? texts.last() : L('Tempo esgotado', 'Time is up', 'Tiempo agotado');
  $('prLabel').textContent = off ? (o.returned ? L('Entrada devolvida', 'Entry returned', 'Entrada devuelta') : L('Devolução em processamento', 'Refund in progress', 'Devolución en proceso')) : draw ? (o.group > 2 ? L('Sua parte', 'Your share', 'Tu parte') : L('Sua metade', 'Your half', 'Tu mitad')) : out ? (review ? L('Acumulado em revisão', 'Amount under review', 'Acumulado en revisión') : L('Acumulado transferido', 'Amount transferred', 'Acumulado transferido')) : o.how === 'review' ? L('Acumulado não confirmado', 'Unconfirmed amount', 'Acumulado sin confirmar') : L('Seu resultado', 'Your result', 'Tu resultado'); $('prValue').hidden = $('prUnit').hidden = off && !o.returned; // sem confirmação do servidor, nenhum valor
  label('prKills', L('Abates diretos', 'Direct kills', 'Bajas directas')); label('prEntry', L('Entrada', 'Entry', 'Entrada')); $('prEntry').textContent = pts(start); $('prKills').parentNode.hidden = o.kills == null;
  const fee = $('prFeeBox'), change = !off && !review; fee.hidden = !change; label('prFee', L('Variação', 'Change', 'Variación')); $('prFee').textContent = signed((out ? 0 : o.result) - start); label('prBalance', act.history ? L('Disponível', 'Available', 'Disponible') : L('Saldo de teste', 'Test balance', 'Saldo de prueba'));
  if (act.history) { const h = document.createElement('button'); h.type = 'button'; h.textContent = L('Ver extrato', 'See history', 'Ver extracto'); h.onclick = act.history; $('prClose').before(h); }
  $('prAgain').disabled = false; // o resumo da entrada diz quando falta saldo
  const line = (id, t, val, after) => { const d = document.createElement('div'); d.innerHTML = '<dt></dt><dd></dd>'; d.firstChild.textContent = t; d.lastChild.textContent = val; d.id = id; after.after(d); };
  if (change) line('prNet', L('Resultado', 'Result', 'Resultado'), pts(out ? 0 : o.result), $('prEntry').parentNode); // já inclui a entrada; a variação é a diferença
  if (o.time != null) line('prTime', L('Tempo de jogo', 'Time played', 'Tiempo de juego'), clock(o.time), $('prKills').parentNode);
  if (o.place) { const w = document.createElement('p'); w.className = 'prPlace'; w.textContent = o.place; $('prTitle').before(w); }
  const sim = document.createElement('p'); sim.className = 'svSim'; sim.textContent = texts.sim(); box.querySelector('dl').after(sim);
  $('prAgain').textContent = L('Buscar próxima partida', 'Find next match', 'Buscar próxima partida'); $('prClose').textContent = L('Voltar ao início', 'Back to start', 'Volver al inicio');
}
