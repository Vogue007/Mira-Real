// Salas privadas do Desafio modo Real: Arena 3D ou câmera, de 1x1 a 5x5, melhor de 3, valendo NC da carteira.
// O servidor decide rodadas, acertos e prêmio; esta página só mostra e envia comandos. O endereço vem do config.js
// (salasReal) e só existe na homologação. O acesso ao jogo é por window.NHG, como na arena pública.
import { showResult, hideResult } from './public-result.js?v=5';
const G = window.NHG, $ = id => document.getElementById(id), W = () => window.NHW, SERVER = window.NH_CONFIG?.salasReal;
const WEAPONS = ['pistol', 'rifle', 'sniper', 'mpistol', 'smg', 'carbine'], MAPS = [['patio', 'Pátio 7'], ['morro', 'Morro do Sol'], ['galpao', 'Galpão 07']], STAKES = [1, 5, 10, 20, 50];
const nc = n => Number(n).toLocaleString(window.NHI18N?.locale || 'pt-BR', { maximumFractionDigits: 2 }) + ' NC', tr = s => window.NHI18N ? NHI18N.tr(s) : s;
const ERRORS = {
  no_points: 'Seu saldo em NC não basta para esse desafio.', kyc: 'Para desafios valendo NC, verifique sua conta (18+) na carteira.', paused: 'Sua conta está em pausa. Você pode voltar quando a pausa terminar.',
  country: 'O Desafio modo Real ainda não está liberado no seu país.', closed: 'O Desafio modo Real está fechado agora.', login: 'Entre na sua conta de novo para jogar valendo NC.', nick: 'Escolha um apelido no seu perfil antes de entrar.',
  elsewhere: 'Sua conta abriu o jogo em outro aparelho.', busy: 'Não consegui confirmar com a carteira. Se algo foi descontado, volta sozinho em alguns minutos.', already_in: 'Você já está em um desafio.', stake: 'Esse valor está fora do limite.',
  no_room: 'Não encontrei essa sala. Confira o código.', started: 'Essa sala já começou a partida.', full: 'Essa sala ou equipe está cheia.', slow: 'Muitas tentativas. Espere um minuto.', paid: 'Quem já pagou não troca de equipe.',
  colors: 'Escolha uma cor de camiseta diferente para cada jogador.', not_ready: 'Ainda falta alguém pagar, confirmar as cores ou voltar para a sala.', ending: 'A partida está terminando. Espere um instante.', invalid: 'Não consegui fazer isso. Tente de novo.',
};
let ws = null, wanted = false, retry = 0, retryT = 0, me = null, room = null, want = null, mine = [], mineT = 0;
let form = { world: 'arena', map: 'patio', size: 1, stake: 5 }, draft = {}, paying = false, camOk = false;
let inGame = false, frozen = true, spawn = null, round = 0, alive = true, q = 0, lastInput = 0, jumped = false, track = [], minOff = null, offAt = 0, inflight = {}, resultT = 0, last = null, loaded = false;
const send = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
const remember = on => { try { on ? sessionStorage.setItem('nh_sala', Date.now()) : sessionStorage.removeItem('nh_sala'); } catch (e) {} }; // página reaberta no meio da sala volta para ela
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// ================= Tela =================
const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'real-rooms.css?v=1'; document.head.append(css);
function build() {
  if ($('salas')) return;
  const s = document.createElement('section'); s.className = 'screen nh'; s.id = 'salas';
  s.innerHTML = `<main><header><div class="marca"><img src="assets/logo.png" alt=""><b>NEEW<span>HONOR</span></b></div><button type="button" class="ajuda" id="srBack" aria-label="Voltar"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg></button></header><div class="pg">
<h1>Desafio modo Real</h1><div class="ficha srBal"><p id="srBalP"></p><strong id="srNc">…</strong></div><p id="srMsg" role="status"></p>
<div id="srNew"><h2>Onde jogar</h2><div class="options" id="srWorld" role="group" aria-label="Onde jogar"><button type="button" data-v="arena">Arena 3D</button><button type="button" data-v="camera">Câmera</button></div>
<div id="srMapBox"><h2>Mapa</h2><div class="options" id="srMap" role="group" aria-label="Mapa">${MAPS.map(([k, n]) => `<button type="button" class="notr" data-v="${k}">${n}</button>`).join('')}</div></div>
<h2>Equipes</h2><div class="options" id="srSize" role="group" aria-label="Equipes">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="notr" data-v="${n}">${n}x${n}</button>`).join('')}</div>
<h2>Entrada de cada jogador</h2><div class="options" id="srStake" role="group" aria-label="Entrada de cada jogador">${STAKES.map(n => `<button type="button" class="notr" data-v="${n}">${n} NC</button>`).join('')}</div>
<div class="ficha srSum" id="srNewSum"></div><button type="button" class="gold" id="srCreate">Criar sala</button><p class="srFine">Criar a sala não desconta nada. Cada jogador confirma a própria entrada.</p>
<div id="srMine" hidden><h2>Prêmios em conferência</h2><div id="srMineL"></div></div></div>
<div id="srRoom" hidden><div class="srCode"><div><small>Código da sala</small><strong class="notr" id="srCodeT"></strong></div><button type="button" id="srInvite">Convidar</button></div>
<div class="ficha srSum" id="srSum"></div><div class="srTeams" id="srTeams"></div>
<div id="srColors" hidden><h2>Cores das camisetas</h2><p>Escolha a cor da camiseta de cada jogador. O servidor usa essas cores para conferir as fotos dos acertos.</p><div id="srColL"></div><button type="button" id="srColOk">Confirmar cores</button></div>
<button type="button" class="gold" id="srPay"></button><button type="button" class="gold" id="srStart">Iniciar partida</button><p id="srWait" role="status"></p><button type="button" id="srTeam">Trocar de equipe</button><button type="button" class="link" id="srLeave">Sair da sala</button></div></div></main>`;
  document.body.insertBefore(s, $('game'));
  $('srBack').onclick = () => room ? leaveRoom() : close();
  for (const [box, key, num] of [['srWorld', 'world'], ['srMap', 'map'], ['srSize', 'size', 1], ['srStake', 'stake', 1]]) $(box).onclick = e => { const b = e.target.closest('[data-v]'); if (b && !b.disabled) { form[key] = num ? +b.dataset.v : b.dataset.v; draw(); } };
  $('srCreate').onclick = () => { if (!me) return message('Conectando…'); if (me.blocked) return fail(me.blocked); if (me.nc < form.stake) return fail('no_points', form.stake); send({ t: 'create', world: form.world, map: form.map, size: form.size, stake: form.stake }); };
  $('srInvite').onclick = async () => { const url = location.origin + location.pathname + '#' + room.code, text = tr('Te desafiei no NEEWHONOR! Toque no link para entrar na minha sala') + ' ' + room.code + ': ' + url;
    if (navigator.share) try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(text); G.nhToast('Convite copiado'); } catch (e) { G.nhModal('Copie manualmente', text); } };
  $('srPay').onclick = pay; $('srTeam').onclick = () => send({ t: 'team' }); $('srLeave').onclick = leaveRoom;
  $('srStart').onclick = () => { $('srStart').disabled = true; send({ t: 'start' }); };
  $('srColOk').onclick = () => { if (self()?.marked) return send({ t: 'colors', marks: null }); const o = others(), m = Object.fromEntries(o.map(p => [p.id, draft[p.id]])); if (new Set(Object.values(m)).size !== o.length || Object.values(m).some(c => !c)) return fail('colors'); send({ t: 'colors', marks: m }); };
}
const message = t => { if ($('srMsg')) $('srMsg').textContent = t || ''; };
const self = () => room?.players.find(p => p.id === me?.id), others = () => room.players.filter(p => p.id !== me.id);
const prizeOf = (stake, size, rake) => { const pot = stake * size * 2; return Math.floor((pot - Math.round(pot * rake * 100) / 100) / size * 100) / 100; };
function summary(box, o) { // antes de pagar: quanto sai, quanto pode voltar, a taxa e como o resultado é conferido
  const pot = o.stake * o.size * 2, rows = [['Entrada de cada jogador', nc(o.stake)], ['Total da partida', nc(pot)], [`Taxa da NEEWHONOR (${Math.round(o.rake * 100)}%)`, nc(Math.round(pot * o.rake * 100) / 100)], ['Prêmio de cada vencedor', nc(prizeOf(o.stake, o.size, o.rake))]], dl = el('dl');
  for (const [k, v] of rows) { const d = el('div'); d.append(el('dt', '', k), el('dd', '', v)); dl.append(d); }
  box.replaceChildren(dl, el('p', '', 'Melhor de 3. Se ninguém vencer a série, todos recebem a entrada de volta.'), ...(o.world === 'arena' ? [el('p', '', 'O servidor decide movimentos, tiros e vencedor. O prêmio cai na hora.')] :
    [el('p', '', `Cada acerto envia uma foto da pessoa na mira. Só a equipe da NEEWHONOR vê, e ela é apagada quando o prêmio é resolvido.`), el('p', '', `O prêmio fica guardado por até ${o.hold} minutos. Quem perdeu pode confirmar ou contestar.`)]));
}
function draw() {
  if (!$('salas')) return; const L = me?.limits, real = W()?.info?.real_money;
  $('srBalP').textContent = real ? 'Saldo da sua carteira NeewCoin.' : 'NC de teste: sem valor em dinheiro.'; $('srNc').textContent = me ? nc(me.nc) : '…';
  $('srNew').hidden = !!room; $('srRoom').hidden = !room; if (room) return drawRoom();
  if (L) { if (!L.camera && form.world === 'camera') form.world = 'arena'; const max = form.world === 'camera' ? L.camera_max : L.max; if (form.stake > max) form.stake = STAKES.filter(v => v <= max).pop() || L.min; for (const b of $('srStake').children) b.hidden = +b.dataset.v > max || +b.dataset.v < L.min; $('srWorld').children[1].disabled = !L.camera; }
  for (const [box, v] of [['srWorld', form.world], ['srMap', form.map], ['srSize', form.size], ['srStake', form.stake]]) for (const b of $(box).children) b.setAttribute('aria-pressed', b.dataset.v === String(v));
  $('srMapBox').hidden = form.world === 'camera'; summary($('srNewSum'), { ...form, rake: L?.rake ?? .2, hold: L?.hold ?? 15 }); $('srCreate').disabled = !me; drawMine();
}
function drawRoom() {
  const my = self(), camera = room.world === 'camera', full = room.players.length === room.size * 2, lobby = room.state === 'lobby';
  $('srCodeT').textContent = room.code; summary($('srSum'), room);
  $('srSum').prepend(el('b', 'srWhat', camera ? `${tr('Câmera')} · ${room.size}x${room.size}` : `${tr('Arena 3D')} · ${MAPS.find(m => m[0] === room.map)?.[1]} · ${room.size}x${room.size}`));
  $('srTeams').replaceChildren(...[0, 1].map(t => { const box = el('div', 'ficha' + (my?.team === t ? ' my' : '')); box.append(el('h2', '', t ? 'Equipe 2' : 'Equipe 1'));
    const list = room.players.filter(p => p.team === t); for (const p of list) { const d = el('div', 'srP'); d.append(el('b', 'notr', p.name), el('span', p.paid ? 'ok' : '', !p.here ? 'Sem conexão' : p.paid ? camera && !p.marked ? 'Falta confirmar as cores' : 'Entrada paga' : 'Falta pagar')); if (p.id === room.owner) d.firstChild.classList.add('own'); box.append(d); }
    for (let i = list.length; i < room.size; i++) box.append(el('div', 'srP free', 'Vaga livre')); return box; }));
  $('srPay').hidden = !lobby || !my || my.paid; $('srPay').disabled = paying; $('srPay').textContent = paying ? 'Confirmando…' : tr('Pagar entrada') + ': ' + nc(room.stake);
  $('srStart').hidden = room.owner !== me.id || !lobby; $('srStart').disabled = !room.ready; $('srTeam').hidden = !lobby || !my || my.paid || paying || room.size * 2 === 2 && full;
  $('srWait').textContent = !lobby ? 'Preparando a partida…' : !full ? 'Envie o código. A partida começa quando a sala encher.' : room.ready ? room.owner === me.id ? '' : 'Aguardando o dono iniciar.' : 'Aguardando todos ficarem prontos.';
  $('srColors').hidden = !camera || others().length === 0; if (camera && others().length) drawColors(my);
}
function drawColors(my) {
  $('srColL').replaceChildren(...others().map(p => { const row = el('div', 'srCol'), dots = el('div', 'srDots'); row.append(el('b', 'notr', p.name), dots);
    for (const [name, c] of window.ARCal.palette) { const b = el('button'); b.type = 'button'; b.style.setProperty('--c', c); b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', (my.marked ? room.marks?.[p.id] : draft[p.id]) === c); b.disabled = my.marked; b.onclick = () => { draft[p.id] = c; drawColors(my); }; dots.append(b); } return row; }));
  $('srColOk').textContent = my.marked ? 'Mudar cores' : 'Confirmar cores';
}

// ================= Prêmios da câmera em conferência =================
async function loadMine() { clearTimeout(mineT); try { mine = await W()?.roomMine?.() || []; } catch (e) { mine = []; } if (wanted && !inGame) { drawMine(); mineT = setTimeout(loadMine, 30_000); } }
function drawMine() {
  if (!$('srMine')) return; const open = mine.filter(m => m.status === 'held'); $('srMine').hidden = !open.length; if ($('srMineL').contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA') return;
  $('srMineL').replaceChildren(...open.map(m => { const box = el('div', 'ficha srHeld'); box.append(el('b', '', m.won ? 'Você venceu' : 'Você perdeu'), el('span', 'notr', `${m.code} · ${nc(m.prize)}`));
    box.append(el('p', '', m.review ? 'Em análise pela equipe da NEEWHONOR.' : m.won ? `O prêmio sai em até ${Math.ceil(m.release_ms / 60000)} minutos, ou antes se todos confirmarem.` : m.answer ? 'Resposta enviada.' : `Você tem ${Math.ceil(m.release_ms / 60000)} minutos para confirmar ou contestar.`));
    if (!m.won && !m.answer && m.release_ms > 0) { const row = el('div', 'srAct'), yes = el('button', '', 'Confirmar resultado'), no = el('button', '', 'Contestar'); yes.type = no.type = 'button'; row.append(yes, no); box.append(row);
      const answer = async (ok, note) => { yes.disabled = no.disabled = true; try { mine = await W().roomAnswer(m.match, ok, note); drawMine(); message(ok ? 'Resultado confirmado.' : 'Contestação enviada. O prêmio fica guardado até a equipe decidir.'); } catch (e) { yes.disabled = no.disabled = false; message(e.message); } };
      yes.onclick = () => G.nhModal('Confirmar resultado?', 'O prêmio vai para quem venceu e não dá para voltar atrás.', 'Confirmar resultado', () => answer(true));
      no.onclick = () => { row.hidden = true; const t = el('textarea'); t.maxLength = 500; t.setAttribute('aria-label', 'O que aconteceu?'); t.placeholder = 'O que aconteceu?'; const go = el('button', '', 'Enviar contestação'); go.type = 'button'; go.onclick = () => { t.blur(); answer(false, t.value); }; box.append(t, go); t.focus(); }; }
    return box; }));
}

// ================= Entrar e sair =================
export function choose(free) { // "Criar sala": Treino (de graça) ou Real (valendo NC)
  let d = $('srChoose'); if (!d) { d = document.createElement('dialog'); d.id = 'srChoose'; d.className = 'nh'; d.setAttribute('aria-labelledby', 'srChT');
    d.innerHTML = `<h2 id="srChT">Criar sala</h2><button type="button" data-m="free"><b>Desafio modo Treino</b><span>De graça, sem mexer na carteira. Arena 3D ou câmera, de 2 a 10 jogadores.</span></button><button type="button" class="real" data-m="real"><b>Desafio modo Real</b><span>Valendo NC da sua carteira. Arena 3D ou câmera, de 1x1 a 5x5.</span></button><button type="button" class="link" data-m="">Voltar</button>`;
    document.body.append(d); }
  d.onclick = e => { const b = e.target.closest('[data-m]'); if (!b && e.target !== d) return; d.close(); if (b?.dataset.m === 'free') free(); else if (b?.dataset.m === 'real') open(); }; d.showModal();
}
export function enter(code) { want = code; open(); }
export function open() { build(); wanted = true; G.show('salas'); $('salas').scrollTop = 0; hideResult(); message(ws?.readyState === 1 ? '' : 'Conectando…'); if (me && want && !room) { send({ t: 'enter', code: want }); want = null; } connect(); draw(); loadMine(); }
function close() { wanted = false; want = null; room = null; clearTimeout(mineT); remember(false); drop(); G.show('menu'); }
function drop() { clearTimeout(retryT); const w = ws; ws = null; me = null; w?.close(); }
function leaveRoom() { const my = self(); if (room.state !== 'lobby') return fail('ending'); if (my?.paid) return G.nhModal('Sair da sala?', 'A partida ainda não começou. Sua entrada volta para a carteira.', 'Sair da sala', () => send({ t: 'leave' })); send({ t: 'leave' }); }
function store(need) { close(); G.openStore(need); }
function fail(code, stake = room?.stake || form.stake) {
  const text = ERRORS[code] || ERRORS.invalid; message(text); $('salas').scrollTop = 0;
  if (code === 'no_points') G.nhModal('Saldo insuficiente', text, 'Abrir carteira', () => { const need = Math.max(1, stake - (me?.nc || 0)); room && send({ t: 'leave' }); store(need); });
  else if (code === 'kyc') G.nhModal('Verificação 18+', text, 'Abrir carteira', () => { room && send({ t: 'leave' }); close(); G.openWallet(); });
}
async function pay() {
  if (paying) return; if (me.blocked) return fail(me.blocked); if (me.nc < room.stake) return fail('no_points');
  if (room.world === 'camera' && !camOk) { // confere a câmera antes de cobrar
    try { (await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })).getTracks().forEach(t => t.stop()); camOk = true; } catch (e) { return message('Sem acesso à câmera. Permita a câmera antes de pagar a entrada.'); }
  }
  const o = { stake: room.stake, size: room.size, world: room.world };
  G.nhModal('Confirmar entrada?', `Vamos descontar ${nc(o.stake)} da sua carteira. Você tem ${nc(me.nc)} e fica com ${nc(me.nc - o.stake)}. Se sua equipe perder ou desistir depois do início, você perde esse valor. Saindo antes do início, ele volta.`, 'Confirmar e pagar', () => { if (!room) return; paying = true; draw(); send({ t: 'pay', ...o }); });
}
function balance(n) { if (n == null || !me) return; me.nc = n; if (W()?.info) { W().info.balance = n; W().refresh(); } if ($('srNc')) $('srNc').textContent = nc(n); }

// ================= Conexão =================
function connect() {
  if (ws || !wanted) return; clearTimeout(retryT); const w = ws = new WebSocket(SERVER);
  w.onmessage = e => { if (w !== ws) return; let m; try { m = JSON.parse(e.data); } catch (_) { return; } on[m.t]?.(m); };
  w.onclose = () => { if (w !== ws) return; ws = null; me = inGame ? me : null; paying = false; if (!wanted) return; inGame ? G.status('Conexão perdida. Reconectando…', 4000) : (message('Conexão perdida. Tentando de novo…'), draw()); retryT = setTimeout(connect, Math.min(8000, 800 * 2 ** retry++)); };
}
const on = {
  async hello() { minOff = null; const w = ws, auth = await W()?.token?.().catch(() => null); if (w !== ws) return; if (!auth) { wanted = false; drop(); return fail('login'); } send({ t: 'join', auth, char: G.myChar() }); },
  joined(m) {
    retry = 0; me = { id: m.id, nc: Number(m.balance), blocked: m.blocked || null, limits: m.limits }; q = Date.now(); track = []; inflight = {}; message('');
    if (!m.code) { if (inGame) { stop(); message('A partida terminou enquanto você estava desconectado.'); } room = null; remember(false); if (want) { send({ t: 'enter', code: want }); want = null; } else if (me.blocked) message(ERRORS[me.blocked]); }
    draw();
  },
  room(m) { const fresh = !room; room = m; want = null; remember(true); if (fresh) { draft = {}; message(''); if (!inGame) $('salas').scrollTop = 0; } if (inGame && m.state === 'lobby') stop(true); if (!inGame) draw(); },
  paid(m) { paying = false; balance(m.balance); draw(); },
  left(m) { room = null; remember(false); balance(m.balance); draw(); message(m.pending ? 'Sua entrada volta para a carteira em alguns minutos.' : m.why ? 'A sala fechou por falta de movimento. Se você tinha pago, a entrada voltou.' : ''); loadMine(); },
  quit(m) { room = null; remember(false); balance(m.balance); stop(); draw(); message('Você desistiu da partida. Sua entrada ficou em jogo.'); },
  error(m) { paying = false; if (m.balance != null) balance(Number(m.balance)); if (m.error === 'elsewhere') { wanted = false; if (inGame) stop(); room = null; drop(); } if (m.on === 'join') { wanted = false; drop(); } if (inGame) return G.status(ERRORS[m.error] || ERRORS.invalid, 2500); draw(); fail(m.error); },
  // ---- partida
  go(m) { go(m); },
  state(m) { state(m); },
  round(m) { frozen = true; const t = m.winner === null ? 'Rodada empatada' : m.winner === self()?.team ? 'Sua equipe venceu a rodada' : 'Sua equipe perdeu a rodada'; G.status(`${tr(t)} · ${tally(m.wins)}`, 5000); score(m.wins); },
  settling() { frozen = true; if (inGame) G.status('Partida encerrada. Conferindo os valores…', 8000); },
  life(m) { hp(m.hp); },
  hurt(m) { if (inGame) m.hp > 0 ? G.hp(m.hp, m.by) : down(m.name); },
  fell(m) { if (!inGame) return; const p = G.room.players.find(x => x.id === m.id), by = G.room.players.find(x => x.id === m.by); if (!p) return; p.alive = false; p.hp = 0; G.drawAlive(); if (m.id === me.id && alive) down(by?.name); const n = x => `<span class="nm">${G.esc(x.name)}</span>`; G.feed(m.quit ? n(p) + ' saiu' : by ? `${n(by)} derrubou ${n(p)}` : n(p) + ' caiu', 'kill'); },
  shot(m) { if (inGame && window.ARENA?.on) ARENA.onNet({ t: 'f', i: m.i, w: WEAPONS[m.w], o: m.o, e: m.e, n: null }); },
  nade(m) { if (window.ARENA?.on) ARENA.onNet({ t: 'n', i: m.i, o: m.o, v: m.v, f: 2000 }); },
  nades(m) { if (inGame) G.nades(m.n); },
  blast(m) { if (inGame) for (const h of m.hits) G.confirm(false, h.kill, h.dmg); },
  fired(m) { ammo(m); if (m.hit && inGame) G.confirm(m.hit.head, m.hit.kill, m.hit.dmg); },
  miss(m) { ammo(m); },
  end(m) { balance(m.balance); stop(); const win = m.won, prize = win ? m.held != null ? m.prize : m.payout : m.stake;
    const sub = m.reason === 'forfeit' ? win ? 'A outra equipe abandonou a partida.' : 'Sua equipe abandonou a partida.' : win ? 'Sua equipe venceu a série.' : 'Sua equipe perdeu a série.';
    result({ kind: win ? 'win' : 'lose', prize, balance: m.balance, entry: m.stake, text: { title: win ? 'VITÓRIA' : 'DERROTA', label: win && m.held != null ? 'Prêmio guardado' : undefined,
      sub: `${tr(sub)} ${m.wins[m.team]} x ${m.wins[1 - m.team]}. ${m.review ? tr('A equipe da NEEWHONOR vai conferir esta partida antes de liberar o prêmio.') : m.held != null ? tr(win ? 'O prêmio sai quando a outra equipe confirmar ou quando o prazo acabar.' : 'Confirme ou conteste o resultado na tela das salas.') : ''}` } }); },
  refund(m) { balance(m.balance); stop(); const why = { draw: 'Ninguém venceu a série.', not_loaded: 'O jogo não abriu para todos.', abandoned: 'As duas equipes saíram.' }[m.reason] || 'A partida foi interrompida.';
    result({ kind: 'safe', prize: m.stake, balance: m.balance, entry: m.stake, text: { title: 'ENTRADA DEVOLVIDA', sub: tr(why) + ' ' + tr(m.pending ? 'Sua entrada volta para a carteira em alguns minutos.' : 'Sua entrada voltou para a carteira.') } }); },
};
function result(r) {
  loadMine(); draw(); const done = () => { hideResult(); draw(); };
  showResult({ into: 'salas', unit: W()?.info?.real_money ? 'NC' : 'NC de teste', ...r, text: { again: 'Jogar outra nesta sala', close: 'Sair da sala', ...r.text } }, { again: done, close: () => { hideResult(); room ? send({ t: 'leave' }) : draw(); }, clip() {} }, G.sfx, G.myFile()); $('prAgain').disabled = false;
}

// ================= Partida =================
const WCOLOR = (mate) => mate ? '#1e63e5' : '#e53935';
const tally = w => { const t = self()?.team ?? 0; return `${w[t]} x ${w[1 - t]}`; }; // minha equipe sempre primeiro
function score(w) { $('pubHud').textContent = `${tr('Rodada')} ${round} · ${tally(w)}`; }
function hp(list) { for (const [i, v] of list) { const p = G.room.players.find(x => x.id === i); if (p) p.hp = v; if (i === me.id && alive && v > 0) G.hp(v); } }
function down(by) { alive = false; G.down(by); }
function go(m) {
  const next = m.round !== round || !inGame; round = m.round; if (m.at) spawn = m.at; frozen = m.phase !== 'live';
  if (!inGame) begin(m); else if (next) { alive = true; for (const p of G.room.players) { p.alive = true; p.hp = 100; } G.revive(); track = []; inflight = {}; if (window.ARENA?.on && spawn) ARENA.place(spawn[0], 0, spawn[1], spawn[2]); }
  for (const [i, v] of m.hp) { const p = G.room.players.find(x => x.id === i); if (p) { p.hp = v; p.alive = v > 0; } if (i === me.id) { if (v <= 0) { if (alive) down(); } else G.hp(v); } }
  G.stock(m.ammo); G.nades(m.nades); G.drawAlive(); G.room.endAt = Date.now() + (m.phase === 'live' ? m.left : 300_000); score(m.wins);
  if (m.phase === 'count') countdown(m.left); else if (m.phase === 'live') { clearInterval(resultT); G.status('Valendo!', 1200); } else if (m.phase === 'load' && loaded) G.status('Esperando os outros jogadores…', 45_000);
}
function countdown(ms) { clearInterval(resultT); const end = performance.now() + ms, tick = () => { const n = Math.ceil((end - performance.now()) / 1000); if (n <= 0 || !inGame) return clearInterval(resultT); G.status(room.world === 'camera' ? `${tr('Afastem-se. Começa em')} ${n}` : `${tr('Começa em')} ${n}`, 1100); }; tick(); resultT = setInterval(tick, 500); }
function begin(m) {
  hideResult(); inGame = true; alive = true; loaded = false; const my = self().team, camera = room.world === 'camera';
  const players = room.players.map(p => ({ ...G.mkPlayer(p.id, p.name, WCOLOR(p.team === my), p.char), name: p.name, team: p.team }));
  $('game').classList.toggle('nonade', camera);
  const g = { code: '', world: camera ? 'ar' : 'arena', map: room.map, mode: 'team', time: 300, state: 'playing', endAt: Date.now() + 300_000, players, arVersion: 2, arMarks: { [me.id]: room.marks || {} } };
  G.start(me.id, g, link).then(() => { if (!inGame || G.room !== g) return;
    if ($('loading').style.display !== 'none') { const why = $('loadTxt').textContent; camOk = false; send({ t: 'leave' }); stop(); message(why); draw(); return; } // câmera ou 3D não abriu: avisa o servidor já
    loaded = true; if (window.ARENA?.on && spawn) ARENA.place(spawn[0], 0, spawn[1], spawn[2]); track = []; send({ t: 'ready' }); if (frozen) G.status('Esperando os outros jogadores…', 45_000); });
}
function stop() { if (!inGame) return; inGame = false; frozen = true; round = 0; clearInterval(resultT); $('game').classList.remove('nonade'); $('pubHud').textContent = ''; G.stop(); G.show('salas'); $('salas').scrollTop = 0; }
function state(m) {
  if (!inGame) return; const now = performance.now(), off = now - m.n; minOff = minOff === null ? off : Math.min(off, minOff + (now - offAt) * .01); offAt = now; G.room.endAt = Date.now() + m.left;
  if (alive && m.hp > 0) G.hp(m.hp); if (!window.ARENA?.on) return;
  const seen = new Set(m.p.map(p => p[0])); for (const p of G.room.players) if (!seen.has(p.id) && p.id !== me.id) ARENA.onNet({ t: 's', i: p.id, gone: true });
  for (const p of m.p) if (p[0] === me.id) { if (alive) reconcile(p, m.q); } else ARENA.onNet({ t: 's', i: p[0], p: [p[1], p[3]], v: p[2], y: p[4], q: p[5], s: p[6], w: p[7], at: m.n + minOff });
}
function reconcile(p, seq) { // compara com onde eu estava quando mandei o comando e corrige aos poucos (igual à arena pública)
  const i = track.findIndex(t => t.q === seq); if (i < 0) return; track.splice(0, i);
  const a = track[0], b = track[1] || ARENA.me, dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz, k = L ? Math.max(0, Math.min(1, ((p[1] - a.x) * dx + (p[3] - a.z) * dz) / L)) : 0, ex = p[1] - (a.x + dx * k), ez = p[3] - (a.z + dz * k), e = Math.hypot(ex, ez);
  if (e > 2.5) { ARENA.place(p[1], p[2], p[3]); track = []; return; } if (e < .06) return;
  ARENA.nudge(ex * .15, ez * .15); for (const t of track) { t.x += ex * .15; t.z += ez * .15; }
}
function ammo(m) { const k = WEAPONS[m.w]; inflight[k] = Math.max(0, (inflight[k] || 0) - 1); if (inGame) G.ammo(k, m.ammo - inflight[k]); }
const shoot = (w, m) => { inflight[w] = (inflight[w] || 0) + 1; send({ w: WEAPONS.indexOf(w), ...m }); };
const link = {
  delay: 150, record: null, canRun: true, get frozen() { return frozen; }, get canNade() { return !frozen && room?.world === 'arena'; }, get lite() { return window.NH_LITE | 0; },
  async prepare() {}, jump() { if (!frozen) jumped = true; },
  input(c, my) {
    if (frozen) { if (spawn) ARENA.place(spawn[0], 0, spawn[1]); return; }
    const now = performance.now(); if (now - lastInput < 50 || ws?.readyState !== 1) return; lastInput = now; const r = (v, n) => Math.round(v * n) / n;
    send({ t: 'input', q: ++q, x: r(c.x, 100), y: r(c.y, 100), a: r(c.a, 1000), p: r(c.p, 1000), s: c.s, i: c.i, r: c.r || undefined, w: c.w, j: jumped || undefined }); jumped = false;
    track.push({ q, x: my.x, z: my.z }); if (track.length > 100) track.shift();
  },
  fire(w, a, p, o, seen) { shoot(w, { t: 'fire', a, p, o, at: minOff === null ? undefined : seen - minOff }); },
  cam(w, photo) { shoot(w, { t: 'cam', photo: photo || undefined }); },
  nade(a, p, o, m) { send({ t: 'nade', a, p, o, m }); }, reload(w) { send({ t: 'reload', w: WEAPONS.indexOf(w) }); },
  tag(tag, i) { const P = G.room.players; return P.find(p => p.id === i)?.team === self()?.team; }, // nome só sobre os companheiros
  lost() { try { localStorage.setItem('nh_lite', JSON.stringify({ n: Math.min(2, (window.NH_LITE | 0) + 1), at: Date.now() })); } catch (e) {} remember(true); location.reload(); }, // o celular derrubou o 3D: volta mais leve
  leave() { if (!inGame) return false; $('pausem').classList.remove('on'); G.nhModal('Desistir da partida?', 'Sua entrada fica em jogo. Se a equipe toda sair, a outra equipe vence.', 'Desistir', () => send({ t: 'leave' })); return true; },
};
