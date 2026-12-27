// Sobrevivência das arenas públicas de teste (Etapa 03): textos, placar no jogo e tela de resultado.
// Só aparece quando o servidor avisa que a regra está ligada. O servidor decide tudo; aqui só se mostra o que ele mandou.
import { showResult } from './public-result.js?v=4';
const L = (pt, en, es) => ({ en, es })[window.NHI18N?.lang] || pt, $ = id => document.getElementById(id);
const pts = n => Number(n).toLocaleString(window.NHI18N?.locale || 'pt-BR', { maximumFractionDigits: 0 });
const nc = n => `${pts(n)} ${L('NC de teste', 'test NC', 'NC de prueba')}`, signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + pts(Math.abs(n));
export const texts = {
  sim: () => L('Simulação — sem valor real', 'Simulation — no real value', 'Simulación — sin valor real'),
  rule: () => L('Você tem uma vida. Quem elimina herda tudo o que a pessoa acumulou.', 'You have one life. Whoever eliminates a player inherits everything they had.', 'Tienes una vida. Quien elimina hereda todo lo acumulado.'),
  last: () => L('Último sobrevivente', 'Last survivor', 'Último sobreviviente'),
  time: () => L('Tempo esgotado — você sobreviveu', 'Time is up — you survived', 'Tiempo agotado — sobreviviste'),
  review: () => L('Resultado em revisão', 'Result under review', 'Resultado en revisión'),
  cancelled: () => L('Partida cancelada. Não houve vencedor, e nada saiu da sua carteira.', 'Match cancelled. There was no winner, and your wallet was not touched.', 'Partida cancelada. No hubo ganador y tu cartera no se tocó.'),
  replay: () => L('Reconstrução aproximada, sem som, só com o que você podia ver.', 'Approximate reconstruction, without sound, showing only what you could see.', 'Reconstrucción aproximada, sin sonido, solo con lo que podías ver.'),
  kill: (name, got, pot) => `${L('Você eliminou', 'You eliminated', 'Eliminaste a')} ${name} · +${nc(got)} · ${L('Acumulado', 'Total held', 'Acumulado')}: ${pts(pot)}`,
};
export function hud(m) { // vivos no lugar da contagem de jogadores; o tempo é o relógio do jogo
  if (m.al != null) set($('alive'), m.al === 1 ? L('1 vivo', '1 alive', '1 vivo') : `${m.al} ${L('vivos', 'alive', 'vivos')}`);
  const box = $('pubHud'); if (!box.querySelector('small')) { box.classList.add('notr'); box.innerHTML = '<b></b><small></small>'; }
  set(box.firstChild, `${L('Abates', 'Kills', 'Bajas')}: ${m.k ?? 0} · ${L('Acumulado', 'Total held', 'Acumulado')}: ${nc(m.pot)}`); set(box.lastChild, texts.sim());
}
const set = (el, t) => { if (el.textContent !== t) el.textContent = t; };
export const tag = v => `${pts(v)} NC`;

// o: { how: 'out' | 'last' | 'time' | 'review' | 'cancelled', result, start, kills, lost, by, nade, balance, entry, clip }
export function result(o, act, sfx, char) {
  const out = o.how === 'out', start = o.start ?? o.entry, review = o.how === 'review' || o.review, off = o.how === 'cancelled';
  showResult({ kind: out ? 'lose' : o.how === 'last' ? 'win' : 'safe', sign: '', prize: out ? o.lost : o.result || 0, entry: o.entry, kills: o.kills, balance: o.balance, by: o.by, nade: o.nade, clip: o.clip, unit: L('NC de teste', 'test NC', 'NC de prueba') }, act, sfx, char);
  const box = $('pubResult'); box.classList.add('notr', 'sv'); const label = (id, t) => { $(id).parentNode.querySelector('dt').textContent = t; };
  $('prTitle').textContent = off ? L('Partida cancelada', 'Match cancelled', 'Partida cancelada') : out ? L('Você foi eliminado', 'You were eliminated', 'Fuiste eliminado') : o.how === 'review' ? L('Em revisão', 'Under review', 'En revisión') : o.how === 'last' ? texts.last() : L('Você sobreviveu', 'You survived', 'Sobreviviste');
  $('prSub').textContent = off ? L('O servidor falhou e a partida não teve vencedor.', 'The server failed and the match had no winner.', 'El servidor falló y la partida no tuvo ganador.') : out ? (review ? L('Vocês se eliminaram ao mesmo tempo. O valor ficou em revisão.', 'You eliminated each other at the same time. The amount is under review.', 'Se eliminaron al mismo tiempo. El valor quedó en revisión.') : (o.nade ? L('Granada de ', 'Grenade from ', 'Granada de ') : L('Quem te eliminou: ', 'Eliminated by: ', 'Te eliminó: ')) + o.by) : o.how === 'review' ? L('Esta partida teve um caso sem regra definida. O valor abaixo não está confirmado.', 'This match had a case with no defined rule. The amount below is not confirmed.', 'Esta partida tuvo un caso sin regla definida. El valor no está confirmado.') : o.how === 'last' ? L('Só você ficou de pé.', 'Only you are left standing.', 'Solo tú quedaste en pie.') : texts.time();
  $('prLabel').textContent = out ? (review ? L('Acumulado em revisão', 'Amount under review', 'Acumulado en revisión') : L('Acumulado transferido', 'Amount transferred', 'Acumulado transferido')) : o.how === 'review' ? L('Acumulado não confirmado', 'Unconfirmed amount', 'Acumulado sin confirmar') : L('Seu resultado', 'Your result', 'Tu resultado'); $('prLabel').parentNode.hidden = off;
  label('prKills', L('Abates diretos', 'Direct kills', 'Bajas directas')); label('prEntry', L('Valor inicial', 'Starting value', 'Valor inicial')); $('prEntry').textContent = pts(start); $('prKills').parentNode.hidden = o.kills == null;
  const fee = $('prFeeBox'), change = !off && !review; fee.hidden = !change; label('prFee', L('Variação simulada', 'Simulated change', 'Variación simulada')); $('prFee').textContent = signed((out ? 0 : o.result) - start); label('prBalance', L('Saldo de teste', 'Test balance', 'Saldo de prueba'));
  const sim = document.createElement('p'); sim.className = 'svSim'; sim.textContent = texts.sim(); box.querySelector('dl').after(sim);
  $('prAgain').textContent = L('Buscar próxima partida', 'Find next match', 'Buscar próxima partida'); $('prClose').textContent = L('Voltar ao início', 'Back to start', 'Volver al inicio');
}
