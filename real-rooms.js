// Salas entre amigos (câmera, sem NC) e salas privadas do Desafio modo Real: Arena 3D ou câmera, de 1x1 a 5x5, melhor de 3, valendo NC da carteira.
// O servidor decide rodadas, acertos e prêmio; esta página só mostra e envia comandos. O endereço vem do config.js
// (salasReal). O acesso ao jogo é por window.NHG, como na arena pública.
import { showResult, hideResult } from './public-result.js?v=5';
import { MAPS, feeOf, prizeOf, pushState, enablePush } from './challenge-invites.js?v=6';
const G = window.NHG, $ = id => document.getElementById(id), W = () => window.NHW, SERVER = window.NH_CONFIG?.salasReal;
const WEAPONS = ['pistol', 'rifle', 'sniper', 'mpistol', 'smg', 'carbine'], STAKES = [5, 10, 20, 50, 100, 250, 500, 1000];
const nc = n => Number(n).toLocaleString(window.NHI18N?.locale || 'pt-BR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' NC', tr = s => window.NHI18N ? NHI18N.tr(s) : s, L3 = (pt, en, es) => ({ en, es })[window.NHI18N?.lang] || pt;
const ERRORS = {
  no_points: 'Seu saldo em NC não basta para esse desafio.', kyc: 'Para jogar valendo NC, sua conta precisa da verificação 18+ aprovada. Envie seus dados na carteira, na parte Sacar. Se já enviou, aguarde a aprovação.', paused: 'Sua conta está em pausa. Você pode voltar quando a pausa terminar.',
  guest: 'O Desafio modo Real está abrindo aos poucos e ainda não chegou à sua conta.', bonus: 'Moedas de bônus não entram no Desafio modo Real. Use NC comprados ou ganhos.',
  country: 'O Desafio modo Real ainda não está liberado no seu país.', closed: 'O Desafio modo Real está fechado agora.', login: 'Entre na sua conta de novo para jogar valendo NC.', nick: 'Escolha um apelido no seu perfil antes de entrar.',
  elsewhere: 'Sua conta abriu o jogo em outro aparelho.', busy: 'Não consegui confirmar com a carteira. Se algo foi descontado, volta sozinho em alguns minutos.', already_in: 'Você já está em um desafio.', stake: 'Esse valor está fora do limite.',
  no_room: 'Não encontrei essa sala. Confira o código.', started: 'Essa sala já começou a partida.', full: 'Essa sala ou equipe está cheia.', slow: 'Muitas tentativas. Espere um minuto.', paid: 'Quem já pagou não troca de equipe.',
  colors: 'Escolha uma cor de camiseta diferente para cada jogador.', not_ready: 'Ainda falta alguém pagar, confirmar as cores ou voltar para a sala.', ending: 'A partida está terminando. Espere um instante.', kept: 'As vagas livres desta sala estão guardadas para quem foi convidado.', no_player: 'Não encontrei esse apelido. Confira como ele aparece no jogo.', yourself: 'Esse é o seu próprio apelido.', team_full: 'Seu time já tem 20 pessoas.',
  not_yours: 'Só o dono da sala chama jogadores para a outra equipe.', here: 'Essa pessoa já está na sala.', elsewhere_room: 'Essa pessoa já está em outra sala.', invited: 'Essa pessoa já foi convidada.', invalid: 'Não consegui fazer isso. Tente de novo.',
};
let ws = null, wanted = false, retry = 0, retryT = 0, me = null, myId = null, room = null, want = null, mine = [], mineT = 0; // myId continua valendo sem conexão: a sala segue desenhada até voltar
let form = { world: 'arena', map: 'vale', size: 1, stake: 5 }, draft = {}, paying = false, camOk = false;
let view = 'new', frPage = 0, pkPage = 0, minePage = 0, mineSeen = false, colWho = null; // aba aberta e páginas das listas
let slides = false, inGame = false, frozen = true, spawn = null, field = null, round = 0, alive = true, q = 0, lastInput = 0, helloOff = 0, H = null, friends = { team: [], muted: [] }, agreed = null, pickTeam = 0, livre = false, criar = 0, jumped = false, track = [], minOff = null, offAt = 0, inflight = {}, resultT = 0, last = null, loaded = false;
const ico = d => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const IC = { new: '<path d="M4 12h16M12 4v16"/>', time: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/>', regras: '<path d="M5 2h14v20H5zM9 7h6M9 12h6M9 17h6"/>', box: '<path d="m2 7 10-5 10 5v10l-10 5-10-5z"/><path d="m2 7 10 5 10-5M12 12v10"/>', cam: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>', info: '<circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7h.01"/>', bell: '<path d="M5 10a7 7 0 0 1 14 0v5l2 3H3l2-3zM10 21h4"/>', check: '<path d="m5 12 5 5 9-10"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>',
  wallet: '<path d="M20 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6"/><path d="M21 12h-4a2 2 0 0 0 0 4h4"/>', cup: '<path d="M7 4h10v6a5 5 0 0 1-10 0zM7 6H3v1a4 4 0 0 0 4 4M17 6h4v1a4 4 0 0 1-4 4M12 15v5M8 21h8"/>', shield: '<path d="M12 2l9 3v6q0 7-9 11Q3 18 3 11V5z"/><path d="m8 12 3 3 5-6"/>' };
// Escalação: quem o dono quer chamar primeiro. Fica só neste aparelho; convite só sai dentro da sala, com um toque.
const ESCALA = 'nh_escala'; let lineup = [], making = false;
const loadLineup = () => { try { const o = JSON.parse(localStorage.getItem(ESCALA) || 'null'); lineup = o && o.u === W()?.user?.id && Array.isArray(o.l) ? o.l.filter(n => typeof n === 'string') : []; } catch (e) { lineup = []; } };
const saveLineup = l => { lineup = l; try { localStorage.setItem(ESCALA, JSON.stringify({ u: W()?.user?.id, l })); } catch (e) {} };
const picked = (size = form.size) => lineup.filter(n => friends.team.includes(n)).slice(0, size - 1);
const TABS = [['new', 'Criar sala'], ['time', 'Meu time'], ['sala', 'Sala'], ['cores', 'Cores'], ['regras', 'Regras'], ['premios', 'Prêmios']], PANES = { new: 'srNew', time: 'srTeamBox', sala: 'srRoom', cores: 'srColors', regras: 'srRules', premios: 'srMine' };
const send = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
const remember = on => { try { on ? sessionStorage.setItem('nh_sala', Date.now()) : sessionStorage.removeItem('nh_sala'); } catch (e) {} }; // página reaberta no meio da sala volta para ela
const FREE = 'nh_sala_livre', setLivre = v => { livre = !!v; try { v ? sessionStorage.setItem(FREE, 1) : sessionStorage.removeItem(FREE); } catch (e) {} }; // sala entre amigos: sem entrada, prêmio ou carteira
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// ================= Tela =================
function build() {
  if ($('salas')) return;
  const s = document.createElement('section'); s.className = 'screen nh'; s.id = 'salas';
  s.innerHTML = `<main class="rm"><header class="rmHd"><button type="button" class="nhSq" id="srBack" aria-label="Voltar aos modos">${ico('<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>')}</button><div class="nhBrand"><img src="assets/logo.png" alt=""><h1 id="srH">Desafio privado</h1></div><div class="srCode"><small>Código da sala</small><strong class="notr" id="srCodeT"></strong></div><button type="button" class="nhSec" id="srInvite">Enviar link</button><nav id="srTabs" role="tablist" aria-label="Desafio privado">${TABS.map(([k, n]) => `<button type="button" role="tab" id="srT_${k}" data-t="${k}" aria-controls="${PANES[k]}">${IC[k] ? ico(IC[k]) : ''}<span>${n}</span></button>`).join('')}</nav><div class="rmBal"><small id="srBalP"></small><strong class="notr" id="srNc">…</strong></div><button type="button" class="nhSec" id="srLeave">Sair</button></header><div class="pg"><p id="srMsg" role="status"></p>
<div class="srPane srTwo" id="srNew" role="tabpanel" aria-labelledby="srT_new"><div class="srPick"><div class="srRow"><div><h2>Onde jogar</h2><div class="rmOps" id="srWorld" role="group" aria-label="Onde jogar"><button type="button" data-v="arena">${ico(IC.box)}<span>Arena 3D</span></button><button type="button" data-v="camera">${ico(IC.cam)}<span>Câmera</span></button></div></div>
<div><h2>Jogadores por time</h2><div class="rmOps" id="srSize" role="group" aria-label="Jogadores por time">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="notr" data-v="${n}">${n}x${n}</button>`).join('')}</div></div></div>
<div id="srMapBox"><h2>Mapa</h2><div id="srMap" role="group" aria-label="Mapa">${MAPS.map(([k, n]) => `<button type="button" class="rmThumb notr" data-v="${k}"><img src="assets/salas/${k}.webp" alt=""><i>${ico(IC.check)}</i><b>${n}</b></button>`).join('')}</div></div><div id="srCamBox" hidden></div>
<div><h2>Entrada por jogador · NC</h2><div class="rmOps" id="srStake" role="group" aria-label="Entrada por jogador · NC">${STAKES.map(n => `<button type="button" class="notr" data-v="${n}" aria-label="${nc(n)}">${n.toLocaleString(window.NHI18N?.locale || 'pt-BR')}</button>`).join('')}</div></div></div>
<aside class="rmPan srSide"><div class="rmLn"><h2>Resumo</h2><span class="notr" id="srTeamN"></span></div><label class="srOther"><span>Entrada individual</span><span class="srAmt"><input id="srOther" class="notr" inputmode="numeric" maxlength="4" autocomplete="off" aria-label="Entrada individual"><b class="notr">NC</b></span></label><div class="srSum" id="srNewSum" aria-live="polite"></div><p class="srFine" id="srWhy"></p><button type="button" class="gold nhGo" id="srCreate">Criar sala</button></aside></div>
<div class="srPane srTwo" id="srTeamBox" role="tabpanel" aria-labelledby="srT_time" hidden><section class="rmPan srList"><div class="rmLn"><h2 id="srFrT">Amigos salvos</h2><span class="notr" id="srFrN"></span></div><form id="srAdd"><input id="srAddN" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Apelido do amigo" aria-label="Apelido do amigo"><button class="gold nhGo">Guardar</button></form><div id="srFriends"></div><p id="srNone">Guarde o apelido dos amigos e chame todos com um toque.</p><div class="srNav" id="srFrNav"></div></section>
<aside class="rmPan srSide srMy"><div class="rmBan"><h2 class="notr" id="srMyT"></h2></div><div id="srForm"><div class="rmLn"><b>Formação</b><strong class="notr" id="srFormN"></strong></div><p class="notr" id="srMyP"></p></div><div class="srBell" id="srBell">${ico(IC.bell)}<b>Avisos de convites</b><button type="button" class="nhSec" id="srPush">Ligar</button><em id="srPushOn">Ligados</em></div><p id="srPushP"></p><button type="button" class="nhSec" id="srGo"></button></aside></div>
<div class="srPane srTwo" id="srRules" role="tabpanel" aria-labelledby="srT_regras" hidden><section class="rmPan" id="srGuide"></section><aside class="rmPan srSide srEx" id="srEx"><div class="rmBan"><h2 class="notr" id="srExT"></h2></div><div class="srSum" id="srExSum"></div></aside></div>
<div class="srPane" id="srMine" role="tabpanel" aria-labelledby="srT_premios" hidden><h2>Prêmios em conferência</h2><div id="srMineL"></div><div class="srNav" id="srMineNav"></div></div>
<div class="srPane srTwo" id="srRoom" role="tabpanel" aria-labelledby="srT_sala" hidden><div class="srTeams" id="srTeams"></div>
<aside class="rmPan srSide"><div class="srSum" id="srSum"></div><p id="srWait" role="status"></p><button type="button" class="gold nhGo" id="srPay"></button><button type="button" class="gold nhGo" id="srColGo">Cores das camisetas</button><button type="button" class="gold nhGo" id="srStart">Iniciar partida</button><div class="srAct"><button type="button" class="nhSec" id="srCall" hidden>Chamar meu time</button><button type="button" class="nhSec" id="srTeam">Trocar de equipe</button></div></aside></div>
<div class="srPane" id="srColors" role="tabpanel" aria-labelledby="srT_cores" hidden><p>Escolha a cor da camiseta de cada jogador. O servidor usa essas cores para conferir as fotos dos acertos.</p><div id="srColL"></div><div class="srDots" id="srDots"></div><button type="button" class="gold nhGo" id="srColOk">Confirmar cores</button></div></div></main>`;
  document.body.insertBefore(s, $('game'));
  $('srOther').oninput = e => { const v = +(e.target.value = e.target.value.replace(/\D/g, '')), c = Math.min(limit(), Math.max(me?.limits?.min || 1, v)); if (!v) return; form.stake = c; if (v > c) e.target.value = c; draw(); };
  $('srAdd').onsubmit = e => { e.preventDefault(); const nick = $('srAddN').value.trim().normalize('NFC'), same = n => n?.toLowerCase() === nick.toLowerCase(); if (!nick) return; if (friends.team.some(same)) return message('Esse amigo já está na lista.'); if (same(G.name())) return message(ERRORS.yourself); message(''); send({ t: 'friend', nick, on: true }); };
  $('srGo').onclick = () => { view = room ? 'sala' : 'new'; message(''); draw(); };
  $('srPush').onclick = async () => { $('srPush').disabled = true; try { await enablePush(); } catch (e) { console.warn('avisos', e); message('Não consegui ligar os avisos neste aparelho.'); } $('srPush').disabled = false; drawPush(); }; addEventListener('nh:avisos', drawPush);
  $('srCall').onclick = () => { const l = callable(), open = callTeams(), spots = open.flatMap(t => Array(vacant(t)).fill(t)); if (l.length > spots.length) return pick(open[0]); l.forEach((nick, i) => send({ t: 'invite', nick, team: spots[i] })); };
  $('srTabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { view = b.dataset.t; message(''); draw(); } };
  $('srTabs').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const l = [...$('srTabs').children].filter(b => !b.hidden), b = l[(l.indexOf(document.activeElement) + d + l.length) % l.length]; b.click(); b.focus(); };
  $('srColGo').onclick = () => { view = 'cores'; draw(); };
  $('srBack').onclick = () => { if (room) return leaveRoom(); close(); G.openModes(); }; addEventListener('nhlang', () => { if ($('salas').classList.contains('on')) draw(); });
  for (const [box, key, num] of [['srWorld', 'world'], ['srMap', 'map'], ['srSize', 'size', 1], ['srStake', 'stake', 1]]) $(box).onclick = e => { const b = e.target.closest('[data-v]'); if (b && !b.disabled) { form[key] = num ? +b.dataset.v : b.dataset.v; draw(); } };
  $('srCreate').onclick = () => { if (!me) return message('Conectando…'); if (me.blocked === 'kyc') { close(); return G.openWallet('wd'); } if (me.blocked) return fail(me.blocked); if (making || room) return; making = true; draw(); send({ t: 'create', world: form.world, map: form.map, size: form.size, stake: form.stake }); };
  $('srInvite').onclick = async () => { const url = location.origin + location.pathname + '#' + room.code, text = tr('Te desafiei no NEEWHONOR! Toque no link para entrar na minha sala') + ' ' + room.code + ': ' + url;
    if (navigator.share) try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(text); G.nhToast('Convite copiado'); } catch (e) { G.nhModal('Copie manualmente', text); } };
  $('srPay').onclick = pay; $('srTeam').onclick = () => send({ t: 'team' }); $('srLeave').onclick = leaveRoom;
  $('srStart').onclick = () => { $('srStart').disabled = true; send({ t: 'start' }); };
  $('srColOk').onclick = () => { if (self()?.marked) return send({ t: 'colors', marks: null }); const o = others(), m = Object.fromEntries(o.map(p => [p.id, draft[p.id]])); if (new Set(Object.values(m)).size !== o.length || Object.values(m).some(c => !c)) return fail('colors'); view = 'sala'; send({ t: 'colors', marks: m }); if (livre) camera(); };
}
const message = t => { const m = $('srMsg'); if (!m) return; const had = !!m.textContent; m.textContent = t || ''; if (had !== !!t && !$('srTeamBox').hidden) drawFriends(); }; // o aviso muda a altura livre da lista
const self = () => room?.players.find(p => p.id === myId), others = () => room.players.filter(p => p.id !== myId);
function summary(box, o, own) { // antes de pagar: quanto sai, quanto pode voltar e a taxa. own: a entrada também entra na lista
  if (o.free) return box.replaceChildren(el('p', '', 'Sem valor em NC. Melhor de 3.'));
  const rows = [...(own ? [['Entrada individual', nc(o.stake)]] : []), ['Pote total', nc(o.stake * o.size * 2)], [L3(`Taxa por vencedor · ${Math.round(o.rake * 100)}% do lucro`, `Fee per winner · ${Math.round(o.rake * 100)}% of profit`, `Tasa · ${Math.round(o.rake * 100)}% de la ganancia`), nc(feeOf(o)), 1]], dl = el('dl');
  for (const [k, v, n] of rows) { const d = el('div'); d.append(el('dt', n ? 'notr' : '', k), el('dd', 'notr', v)); dl.append(d); }
  const win = el('div', 'rmWin'); win.append(el('span', '', 'Cada vencedor recebe'), el('strong', 'notr', nc(prizeOf(o)))); box.replaceChildren(dl, win, el('p', 'srHint', 'Já inclui a entrada de volta.'));
}
const notes = o => o.free ? ['Joguem em um lugar aberto e seguro, cada um com uma camiseta de cor diferente.', 'Cada acerto usa uma foto da pessoa na mira, só para conferir a cor. Ela não fica guardada.', 'Quem joga com você entra no seu grupo. Na próxima vez, é só tocar em Desafiar meu grupo.'] : o.world === 'arena' ? ['O servidor decide movimentos, tiros e vencedor. O prêmio cai na hora.'] : ['Cada acerto envia uma foto da pessoa na mira. Só a equipe da NEEWHONOR vê, e ela é apagada quando o prêmio é resolvido.', `O prêmio fica guardado por até ${o.hold} minutos. Quem perdeu pode confirmar ou contestar.`];
function pager(nav, total, per, page, go) { // listas longas em páginas, sem rolar
  const n = Math.max(1, Math.ceil(total / per)); page = Math.min(page, n - 1); nav.hidden = n < 2;
  nav.replaceChildren(...[['‹', 'Anterior', -1], null, ['›', 'Próximo', 1]].map(d => { if (!d) return el('span', 'notr', `${page + 1} / ${n}`); const b = el('button', '', d[0]); b.type = 'button'; b.setAttribute('aria-label', d[1]); b.disabled = page + d[2] < 0 || page + d[2] >= n; b.onclick = () => go(page + d[2]); return b; })); return page;
}
function drawTabs() {
  const held = mine.filter(m => m.status === 'held').length, camera = room?.world === 'camera' && others().length > 0;
  const on = { new: !room && !livre, time: !room && !livre || !!room?.free, sala: !!room, cores: camera, regras: true, premios: !room && !livre && held > 0 };
  if (!on[view]) view = room ? 'sala' : 'new';
  for (const [k, n] of TABS) { const b = $('srT_' + k); b.hidden = !on[k] || livre && !room; if (k === 'time') b.lastChild.textContent = livre ? 'Meu grupo' : n; b.setAttribute('aria-selected', k === view); b.tabIndex = k === view ? 0 : -1; $(PANES[k]).hidden = k !== view; b.classList.toggle('due', k === 'premios' || k === 'cores' && !self()?.marked); }
  drawRules();
}
function drawRules() {
  const free = !!room?.free || livre, hold = room?.hold ?? me?.limits?.hold ?? 15, real = W()?.info?.real_money, rows = [];
  if (!free) rows.push(['wallet', 'Confirmação individual', 'Criar a sala não desconta nada. Cada jogador confirma a própria entrada.', ...(real ? [] : ['NC de teste: sem valor em dinheiro.'])]);
  rows.push(['cup', 'Melhor de três', free ? 'Vence quem ganhar duas rodadas. Sem valor em NC.' : 'Vence quem ganhar duas rodadas. Se ninguém vencer a série, todos recebem a entrada de volta.']);
  if (free) { const t = notes({ free }); rows.push(['shield', 'Lugar e camisetas', t[0]], ['cam', 'Fotos dos acertos', t[1]], ['time', 'Seu grupo', t[2]]); }
  else { if (room?.world !== 'camera') rows.push(['shield', 'Resultado na Arena 3D', ...notes({ world: 'arena' })]); if (room?.world !== 'arena') rows.push(['cam', 'Resultado na câmera', ...notes({ world: 'camera', hold })]); }
  $('srGuide').replaceChildren(...rows.map(([i, t, ...l]) => { const d = el('div', 'srRule'), x = el('div'); d.innerHTML = ico(IC[i]); x.append(el('h3', '', t), rule(l)); d.append(x); return d; }));
  const o = room || { stake: 5, size: 1, rake: me?.limits?.rake ?? .2 }; $('srEx').hidden = free; $('srRules').classList.toggle('srOne', free); if (free) return;
  two($('srExT'), room ? L3('Nesta', 'In this', 'En esta') : L3('Exemplo', 'Example', 'Ejemplo'), room ? L3('sala', 'room', 'sala') : '1x1'); summary($('srExSum'), o, true);
}
const rule = l => { const p = el('p'); l.forEach((t, i) => p.append(...(i ? [' '] : []), el('span', '', t))); return p; }; // frases seguidas, cada uma com a sua tradução
const two = (box, a, b) => box.replaceChildren(a + ' ', el('span', '', b)); // título em duas cores
const limit = () => { const L = me?.limits; return L ? form.world === 'camera' ? L.camera_max : L.max : 1000; };
function draw() {
  if (!$('salas')) return; const L = me?.limits, real = W()?.info?.real_money;
  $('srBalP').textContent = real ? 'Saldo' : 'NC de teste'; $('srNc').textContent = me ? nc(me.nc) : '…'; if (room) setLivre(room.free); $('srH').textContent = livre ? 'Jogar com amigos' : 'Desafio privado'; $('salas').classList.toggle('livre', livre);
  $('salas').classList.toggle('inRoom', !!room); drawTabs(); if (room) return drawRoom(); if (livre) { for (const k of Object.values(PANES)) $(k).hidden = true; return; }
  if (L) { if (!L.camera && form.world === 'camera') form.world = 'arena'; const max = limit(); if (form.stake > max) form.stake = STAKES.filter(v => v <= max).pop() || L.min; for (const b of $('srStake').children) b.hidden = +b.dataset.v > max || +b.dataset.v < L.min; $('srWorld').children[1].disabled = !L.camera; }
  for (const [box, v] of [['srWorld', form.world], ['srMap', form.map], ['srSize', form.size], ['srStake', form.stake]]) for (const b of $(box).children) b.setAttribute('aria-pressed', b.dataset.v === String(v));
  for (const b of $('srMap').children) { const has = !me?.maps || me.maps.includes(b.dataset.v); b.disabled = !has; b.lastChild.textContent = tr(MAPS.find(m => m[0] === b.dataset.v)[1]) + (has ? '' : ' · ' + tr('em breve')); }
  $('srTeamN').textContent = `${form.size}x${form.size} · ${form.size * 2} ${L3('jogadores', 'players', 'jugadores')}`;
  if (document.activeElement !== $('srOther')) $('srOther').value = form.stake;
  drawFriends(); drawPush(); const cam = form.world === 'camera', kyc = me?.blocked === 'kyc'; $('srMapBox').hidden = cam; $('srCamBox').hidden = !cam; $('srCamBox').replaceChildren(el('b', '', 'Câmera do celular'), ...notes({ world: 'camera', hold: L?.hold ?? 15 }).map(t => el('p', '', t)));
  const short = me && !kyc ? form.stake - me.nc : 0, why = $('srWhy'); why.classList.toggle('short', short > 0);
  why.textContent = kyc ? 'Para jogar valendo NC, sua conta precisa da verificação 18+ aprovada. Se já enviou, aguarde.' : short > 0 ? L3(`Faltam ${nc(short)} para confirmar sua entrada. Criar a sala é grátis.`, `You need ${nc(short)} more to confirm your entry. Creating the room is free.`, `Te faltan ${nc(short)} para confirmar tu entrada. Crear la sala es gratis.`) : 'Criar a sala é grátis. Cada jogador confirma a própria entrada.';
  $('srCreate').textContent = kyc ? 'Fazer verificação 18+' : making ? 'Criando sala…' : 'Criar sala'; summary($('srNewSum'), { ...form, rake: L?.rake ?? .2 }); $('srCreate').disabled = !me || making; drawMine();
}
function drawRoom() {
  const my = self(), camera = room.world === 'camera', full = room.players.length === room.size * 2, lobby = room.state === 'lobby';
  $('srCodeT').textContent = room.code; summary($('srSum'), room, true);
  $('srSum').prepend(el('b', 'srWhat', camera ? `${tr('Câmera')} · ${room.size}x${room.size}` : `${tr('Arena 3D')} · ${tr(MAPS.find(m => m[0] === room.map)?.[1] || '')} · ${room.size}x${room.size}`));
  $('srTeams').replaceChildren(...[0, 1].map(t => { const box = el('div', 'rmPan' + (my?.team === t ? ' my' : '')); box.append(el('h2', '', t ? 'Equipe 2' : 'Equipe 1'));
    const list = room.players.filter(p => p.team === t), free = vacant(t); for (const p of list) { const d = el('div', 'srP'); d.append(el('b', 'notr', p.name), el('span', p.paid && p.here && (!camera || p.marked) ? 'ok' : '', !p.here ? 'Sem conexão' : room.free && !p.marked && others().length === 0 ? 'Na sala' : p.paid ? camera && !p.marked ? 'Falta confirmar as cores' : room.free ? 'Pronto' : 'Entrada paga' : 'Falta pagar')); if (p.id === room.owner) d.firstChild.classList.add('own'); box.append(d); }
    for (const i of room.invites.filter(i => i.team === t)) box.append(guestRow(i));
    if (free > 0) { const mineToCall = lobby && (t === my?.team || room.owner === myId), b = el(mineToCall ? 'button' : 'div', mineToCall ? 'srFree' : 'srP free'); b.append(el('span', '', mineToCall ? 'Chamar jogador' : 'Vaga livre')); if (free > 1) b.append(el('em', 'notr', '×' + free)); if (mineToCall) { b.type = 'button'; b.onclick = () => pick(t); } box.append(b); } return box; }));
  $('srCall').hidden = !lobby || !my || !callTeams().length || !callable().length; $('srCall').textContent = livre ? 'Desafiar meu grupo' : 'Chamar meu time'; for (const c of ['gold', 'nhGo']) $('srCall').classList.toggle(c, livre && !full); $('srCall').classList.toggle('nhSec', !livre || full); if ($('srPick')?.open) drawPick();
  $('srColGo').hidden = !lobby || !camera || !my?.paid || my.marked || others().length === 0;
  $('srPay').hidden = !lobby || !my || my.paid; $('srPay').disabled = paying || !me; $('srPay').textContent = paying ? 'Confirmando…' : tr('Pagar entrada') + ': ' + nc(room.stake);
  $('srStart').hidden = room.owner !== myId || !lobby || !my?.paid || !$('srColGo').hidden || livre && !full; $('srStart').disabled = !room.ready || !me; $('srTeam').hidden = !lobby || !my || my.paid && !room.free || paying || room.size * 2 === 2 && full;
  $('srWait').textContent = !$('srColGo').hidden ? 'Escolha a cor da camiseta de cada jogador.' : !lobby ? 'Preparando a partida…' : !full ? room.free ? 'Desafie seu grupo ou envie o link. A partida começa quando a sala encher.' : 'Envie o código. A partida começa quando a sala encher.' : room.ready ? room.owner === myId ? '' : 'Aguardando o dono iniciar.' : 'Aguardando todos ficarem prontos.';
  if (camera && others().length) drawColors(my);
  if (livre) { drawFriends(); drawPush(); }
}
// ================= Meu time e convites =================
const vacant = t => room.size - room.players.filter(p => p.team === t).length - room.invites.filter(i => i.team === t && i.state === 'sent').length;
const inRoom = nick => room.players.some(p => p.name === nick) || room.invites.some(i => i.name === nick && i.state === 'sent'), callable = () => { const first = livre || !room ? [] : picked(room.size); return (first.length ? first : friends.team).filter(n => !inRoom(n)); }; // com escalação, chama só ela
// entre amigos o dono chama o grupo todo, para as duas equipes; valendo NC, cada um chama só a sua
const callTeams = () => (livre && room.owner === myId ? [1 - self().team, self().team] : [self().team]).filter(t => vacant(t) > 0);
function guestRow(i) {
  const d = el('div', 'srP srGuest'), text = i.state === 'no' ? 'Recusou' : i.state === 'late' ? 'Não respondeu' : i.how === 'phone' ? 'Avisado no celular' : i.how === 'game' ? 'Convite na tela' : 'Jogo fechado: envie o link'; d.append(el('b', 'notr', i.name), el('span', i.state === 'sent' ? '' : 'off', text));
  if (i.by === myId || room.owner === myId) { const b = el('button', '', '×'); b.type = 'button'; b.setAttribute('aria-label', tr('Cancelar convite') + ': ' + i.name); b.onclick = () => send({ t: 'uninvite', id: i.id }); d.append(b); } return d;
}
const perPage = (box, cols, row, least) => Math.max(least, cols * Math.floor((box.clientHeight + 8) / row)); // quantos cabem na altura livre
function drawFriends() {
  const box = $('srFriends'), team = friends.team, per = perPage(box, 1, 56, 1), solo = !room && !livre, mine = solo ? picked() : [], spots = form.size - 1; $('srNone').hidden = team.length > 0; frPage = pager($('srFrNav'), team.length, per, frPage, n => { frPage = n; drawFriends(); });
  $('srFrN').textContent = `${team.length} / 20`;
  box.replaceChildren(...team.slice(frPage * per, frPage * per + per).map(n => { const c = el('div', 'srFr'), b = el('button', 'nhSq'), on = mine.includes(n); c.append(el('span', 'srIni notr', Array.from(n)[0].toUpperCase()), el('b', 'notr', n));
    if (solo) { const t = el('button', 'srTog', on ? 'Retirar' : 'Incluir'); t.type = 'button'; t.setAttribute('aria-pressed', on); t.onclick = () => { if (!on && !spots) return message('No 1x1 você joga sozinho. Escolha 2x2 ou mais em Criar sala.'); if (!on && mine.length >= spots) return message('Seu time já está completo.'); message(''); saveLineup(on ? lineup.filter(x => x !== n) : [...mine, n]); drawFriends(); }; c.append(t); }
    b.innerHTML = ico(IC.x); b.type = 'button'; b.setAttribute('aria-label', tr('Tirar do time') + ': ' + n); b.onclick = () => G.nhModal('Remover amigo?', n + ': ' + L3('o apelido sai da sua lista.', 'this nickname leaves your list.', 'el apodo sale de tu lista.'), 'Remover', () => send({ t: 'friend', nick: n, on: false })); c.append(b); return c; }));
  two($('srMyT'), L3('Meu', 'My', 'Mi'), livre ? L3('grupo', 'group', 'grupo') : L3('time', 'team', 'equipo')); $('srForm').hidden = !solo; $('srFormN').textContent = `${form.size}x${form.size}`; $('srGo').textContent = room ? 'Voltar para a sala' : 'Configurar sala';
  $('srMyP').textContent = !spots ? L3('No 1x1 você joga sozinho. Escolha 2x2 ou mais para incluir amigos.', 'In 1v1 you play alone. Pick 2v2 or more to include friends.', 'En 1x1 juegas solo. Elige 2x2 o más para incluir amigos.') : [L3('Você', 'You', 'Tú'), ...mine].join(' · ') + ` (${mine.length + 1}/${form.size}). ` + L3('O convite só sai quando você chamar o time na sala.', 'Invites only go out when you call the team in the room.', 'La invitación solo sale cuando llames al equipo en la sala.');
  if (friends.muted.length) { const b = el('button', 'link', 'Voltar a receber convites de quem bloqueei'); b.type = 'button'; b.onclick = () => { for (const nick of friends.muted) send({ t: 'mute', nick, on: false }); }; $('srFrNav').hidden = false; $('srFrNav').prepend(b); }
}
function drawPush() { if (!$('srPush')) return; const s = pushState(); $('srBell').hidden = !s; $('srPush').hidden = s !== 'off'; $('srPushOn').hidden = s !== 'on'; $('srPushP').hidden = !s; $('srPushP').textContent = { on: 'Os convites chegam mesmo com o jogo fechado.', off: 'Ligue para receber convites com o jogo fechado.', no: 'Os avisos estão bloqueados nas configurações do navegador.', app: 'No iPhone, instale o jogo na tela de início para receber avisos.' }[s] || ''; }
function pick(team) {
  let d = $('srPick'); if (!d) { d = document.createElement('dialog'); d.id = 'srPick'; d.className = 'nh'; d.setAttribute('aria-labelledby', 'srPickT');
    d.innerHTML = `<h2 id="srPickT"></h2><p id="srPickM" role="status"></p><div id="srPickL"></div><div class="srNav" id="srPickNav"></div><form id="srPickF"><input id="srPickN" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Apelido do jogador" aria-label="Apelido do jogador"><button>Chamar</button></form><div class="srPkB"><label><input type="checkbox" id="srPickK"> Guardar no meu time</label><button type="button" class="link" id="srPickX">Voltar</button></div>`; document.body.append(d);
    $('srPickX').onclick = () => d.close(); d.onclick = e => { if (e.target === d) d.close(); };
    $('srPickF').onsubmit = e => { e.preventDefault(); const nick = $('srPickN').value.trim(); if (!nick) return; $('srPickM').textContent = ''; send({ t: 'invite', nick, team: pickTeam }); if ($('srPickK').checked && !friends.team.includes(nick)) send({ t: 'friend', nick, on: true }); $('srPickN').value = ''; }; }
  pickTeam = team; pkPage = 0; $('srPickM').textContent = ''; drawPick(); d.showModal();
}
function drawPick() {
  if (!vacant(pickTeam)) return $('srPick').close(); $('srPickT').textContent = `${tr('Chamar para a equipe')} ${pickTeam + 1}`;
  pkPage = pager($('srPickNav'), friends.team.length, 4, pkPage, n => { pkPage = n; drawPick(); });
  $('srPickL').replaceChildren(...friends.team.slice(pkPage * 4, pkPage * 4 + 4).map(n => { const b = el('button'), here = inRoom(n); b.type = 'button'; b.append(el('b', 'notr', n), el('span', '', here ? 'Na sala' : 'Chamar')); b.disabled = here; b.onclick = () => { $('srPickM').textContent = ''; send({ t: 'invite', nick: n, team: pickTeam }); }; return b; }));
}
function drawColors(my) { // um jogador por vez: escolheu a cor, passa para o próximo sem cor
  const list = others(), color = p => my.marked ? room.marks?.[p.id] : draft[p.id], next = () => list.find(p => !color(p)); if (!list.some(p => p.id === colWho)) colWho = (next() || list[0]).id;
  $('srColL').replaceChildren(...list.map(p => { const b = el('button', 'srWho'), c = el('span'); b.type = 'button'; b.setAttribute('aria-pressed', p.id === colWho); if (color(p)) c.style.background = color(p); b.append(c, el('b', 'notr', p.name)); b.onclick = () => { colWho = p.id; drawColors(my); }; return b; }));
  $('srDots').replaceChildren(...window.ARCal.palette.map(([name, c]) => { const b = el('button'), who = list.find(p => p.id === colWho); b.type = 'button'; b.style.setProperty('--c', c); b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', color(who) === c); b.disabled = my.marked; b.onclick = () => { draft[colWho] = c; colWho = next()?.id || colWho; drawColors(my); }; return b; }));
  $('srColOk').textContent = my.marked ? 'Mudar cores' : 'Confirmar cores'; $('srColOk').disabled = !my.marked && !!next();
}

// ================= Prêmios da câmera em conferência =================
async function loadMine() { clearTimeout(mineT); try { mine = await W()?.roomMine?.() || []; } catch (e) { mine = []; } if (wanted && !inGame) { drawMine(); mineT = setTimeout(loadMine, 30_000); } }
function drawMine() {
  if (!$('srMine')) return; const open = mine.filter(m => m.status === 'held'); if (!mineSeen && !room && open.some(m => !m.won && !m.answer)) { mineSeen = true; view = 'premios'; } drawTabs(); if ($('srMineL').contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA') return;
  minePage = pager($('srMineNav'), open.length, 2, minePage, n => { minePage = n; drawMine(); });
  $('srMineL').replaceChildren(...open.slice(minePage * 2, minePage * 2 + 2).map(m => { const box = el('div', 'rmPan srHeld'); box.append(el('b', '', m.won ? 'Você venceu' : 'Você perdeu'), el('span', 'notr', `${m.code} · ${nc(m.prize)}`));
    box.append(el('p', '', m.review ? 'Em análise pela equipe da NEEWHONOR.' : m.won ? `O prêmio sai em até ${Math.ceil(m.release_ms / 60000)} minutos, ou antes se todos confirmarem.` : m.answer ? 'Resposta enviada.' : `Você tem ${Math.ceil(m.release_ms / 60000)} minutos para confirmar ou contestar.`));
    if (!m.won && !m.answer && m.release_ms > 0) { const row = el('div', 'srAct'), yes = el('button', 'gold nhGo', 'Confirmar resultado'), no = el('button', 'nhSec', 'Contestar'); yes.type = no.type = 'button'; row.append(yes, no); box.append(row);
      const answer = async (ok, note) => { yes.disabled = no.disabled = true; try { mine = await W().roomAnswer(m.match, ok, note); drawMine(); message(ok ? 'Resultado confirmado.' : 'Contestação enviada. O prêmio fica guardado até a equipe decidir.'); } catch (e) { yes.disabled = no.disabled = false; message(e.message); } };
      yes.onclick = () => G.nhModal('Confirmar resultado?', 'O prêmio vai para quem venceu e não dá para voltar atrás.', 'Confirmar resultado', () => answer(true));
      no.onclick = () => { row.hidden = true; const t = el('textarea'); t.maxLength = 500; t.setAttribute('aria-label', 'O que aconteceu?'); t.placeholder = 'O que aconteceu?'; const go = el('button', 'nhSec', 'Enviar contestação'); go.type = 'button'; go.onclick = () => { t.blur(); answer(false, t.value); }; box.append(t, go); t.focus(); }; }
    return box; }));
}

// ================= Entrar e sair =================
// "Desafio com NC": a arena aberta, quando existe, ou o desafio privado
export function gate(arena) {
  if (!arena) return open(true); let d = $('srGate'); if (!d) { d = document.createElement('dialog'); d.id = 'srGate'; d.className = 'nh srAsk'; d.setAttribute('aria-labelledby', 'srGaT');
    d.innerHTML = `<h2 id="srGaT">Desafio com NC</h2><button type="button" class="real" data-m="room"><b>Desafio privado</b><span>Você escolhe quem joga: de 1x1 a 5x5, com o valor que combinarem.</span></button><button type="button" data-m="arena"><b>Arena aberta</b><span>Todos contra todos. Quem elimina fica com o valor do adversário.</span></button><button type="button" class="link" data-m="">Voltar</button>`; document.body.append(d); }
  d.onclick = e => { const b = e.target.closest('[data-m]'); if (!b && e.target !== d) return; d.close(); if (b?.dataset.m === 'arena') arena(); else if (b?.dataset.m === 'room') open(true); }; d.showModal();
}
// Aceitou o convite: entra na sala e paga o valor que o cartão mostrou, sem perguntar de novo.
export function accept(card) { if (room) return fail('already_in'); setLivre(card.free); agreed = card.free ? null : card; want = card.code; open(); }
export function choose(free) { // "Criar sala": Treino (de graça) ou Real (valendo NC)
  let d = $('srChoose'); if (!d) { d = document.createElement('dialog'); d.id = 'srChoose'; d.className = 'nh srAsk'; d.setAttribute('aria-labelledby', 'srChT');
    d.innerHTML = `<h2 id="srChT">Criar sala</h2><button type="button" data-m="free"><b>Desafio modo Treino</b><span>De graça, sem mexer na carteira. Arena 3D ou câmera, de 2 a 10 jogadores.</span></button><button type="button" class="real" data-m="real"><b>Desafio modo Real</b><span>Valendo NC da sua carteira. Arena 3D ou câmera, de 1x1 a 5x5.</span></button><button type="button" class="link" data-m="">Voltar</button>`;
    document.body.append(d); }
  d.onclick = e => { const b = e.target.closest('[data-m]'); if (!b && e.target !== d) return; d.close(); if (b?.dataset.m === 'free') free(); else if (b?.dataset.m === 'real') open(true); }; d.showModal();
}
export function enter(code) { setLivre(false); want = code; open(); }
// Câmera do celular > Jogar com amigos: abre a sala já no tamanho escolhido
export function playFriends(size) { setLivre(true); criar = size; open(); if (me && !room) create(); }
function create() { const size = criar; criar = 0; message('Criando sala…'); send({ t: 'create', free: true, world: 'camera', size }); }
async function camera() { if (camOk) return true; try { (await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })).getTracks().forEach(t => t.stop()); return camOk = true; } catch (e) { message('Sem acesso à câmera. Permita a câmera para jogar.'); return false; } }
export function open(real) { build(); if (real === true) setLivre(false); else try { livre ||= !!sessionStorage.getItem(FREE); } catch (e) {} wanted = true; G.show('salas'); view = room ? 'sala' : 'new'; mineSeen = false; $('salas').scrollTop = 0; hideResult(); message(ws?.readyState === 1 ? '' : 'Conectando…'); if (me && want && !room) { send({ t: 'enter', code: want }); want = null; } connect(); draw(); loadMine(); }
addEventListener('resize', () => { if ($('salas')?.classList.contains('on') && !inGame && !room) drawFriends(); });
function close() { wanted = making = false; want = agreed = null; criar = 0; setLivre(false); room = null; clearTimeout(mineT); remember(false); drop(); G.show('menu'); }
function drop() { clearTimeout(retryT); const w = ws; ws = null; me = null; w?.close(); }
function leaveRoom() { if (!room) return close(); const my = self(); if (room.state !== 'lobby') return fail('ending'); if (my?.paid && !room.free) return G.nhModal('Sair da sala?', 'A partida ainda não começou. Sua entrada volta para a carteira.', 'Sair da sala', () => send({ t: 'leave' })); send({ t: 'leave' }); }
function store(need) { close(); G.openStore(need); }
function fail(code, stake = room?.stake || form.stake) {
  const text = livre && { login: 'Entre na sua conta de novo para jogar com amigos.', busy: 'Não consegui abrir a sala agora. Tente de novo em instantes.', already_in: 'Você já está em outra sala.' }[code] || ERRORS[code] || ERRORS.invalid; if ($('srPick')?.open) return void ($('srPickM').textContent = text); message(text); $('salas').scrollTop = 0;
  if (code === 'no_points') G.nhModal('Saldo insuficiente', text, 'Abrir carteira', () => { const need = Math.max(1, stake - (me?.nc || 0)); room && send({ t: 'leave' }); store(need); });
  else if (code === 'kyc') G.nhModal('Verificação 18+', text, 'Abrir carteira', () => { room && send({ t: 'leave' }); close(); G.openWallet('wd'); });
}
async function pay(agreedCard) {
  const card = agreedCard?.code ? agreedCard : null; if (paying || !me) return; if (me.blocked) return fail(me.blocked); if (me.nc < room.stake) return fail('no_points');
  if (room.world === 'camera' && !camOk) { // confere a câmera antes de cobrar
    try { (await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })).getTracks().forEach(t => t.stop()); camOk = true; } catch (e) { return message('Sem acesso à câmera. Permita a câmera antes de pagar a entrada.'); }
  }
  if (!room) return; const o = { stake: room.stake, size: room.size, world: room.world };
  if (card) { paying = true; draw(); return send({ t: 'pay', ...o }); }
  G.nhModal('Confirmar entrada?', `Vamos descontar ${nc(o.stake)} da sua carteira. Você tem ${nc(me.nc)} e fica com ${nc(me.nc - o.stake)}. Se sua equipe perder ou desistir depois do início, você perde esse valor. Saindo antes do início, ele volta.` + (o.world === 'camera' ? ' ' + notes(room).join(' ') : ''), 'Confirmar e pagar', () => { if (!room) return; paying = true; draw(); send({ t: 'pay', ...o }); });
}
function balance(n) { if (n == null || !me) return; me.nc = n; if (W()?.info) { W().info.balance = n; W().refresh(); } if ($('srNc')) $('srNc').textContent = nc(n); }

// ================= Conexão =================
function connect() {
  if (ws || !wanted) return; clearTimeout(retryT); const w = ws = new WebSocket(SERVER);
  w.onmessage = e => { if (w !== ws) return; let m; try { m = JSON.parse(e.data); } catch (_) { return; } on[m.t]?.(m); };
  w.onclose = () => { if (w !== ws) return; ws = null; me = inGame ? me : null; paying = making = false; if (!wanted) return; inGame ? G.status('Conexão perdida. Reconectando…', 4000) : (message('Conexão perdida. Tentando de novo…'), draw()); retryT = setTimeout(connect, Math.min(8000, 800 * 2 ** retry++)); };
}
const on = {
  async hello(m) { slides = !!m.slide; minOff = null; helloOff = performance.now() - m.now; const w = ws, auth = await W()?.token?.().catch(() => null); if (w !== ws) return; if (!auth) { wanted = false; drop(); return fail('login'); } send({ t: 'join', auth, char: G.myChar() }); },
  joined(m) {
    retry = 0; me = { id: m.id, nc: Number(m.balance), blocked: m.blocked || null, limits: m.limits, maps: m.maps }; myId = m.id; q = Date.now(); track = []; inflight = {}; making = false; loadLineup(); message('');
    if (!m.code) { if (inGame) { stop(); message('A partida terminou enquanto você estava desconectado.'); } room = null; remember(false); if (want) { send({ t: 'enter', code: want }); want = null; } else if (criar) create(); else if (livre) { close(); G.nhToast('Essa sala já terminou.'); return; } else if (me.blocked) { agreed = null; if (me.blocked !== 'kyc') message(ERRORS[me.blocked]); } }
    draw();
  },
  room(m) { const fresh = !room; room = m; want = null; criar = 0; making = false; remember(true); if (fresh) { draft = {}; colWho = null; view = 'sala'; message(''); if (!inGame) $('salas').scrollTop = 0; } if (inGame && m.state === 'lobby') stop(true); if (!inGame) draw();
    if (agreed) { const c = agreed; agreed = null; if (c.code === m.code && c.stake === m.stake && c.size === m.size && c.world === m.world && c.map === m.map && !self()?.paid) pay(c); } },
  friends(m) { friends = { team: m.team, muted: m.muted }; if ($('srAddN') && friends.team.length) $('srAddN').value = ''; if (!inGame) draw(); },
  rescue(m) { H?.rescued(m.ms); if (inGame) G.status('Você ficou preso e voltou para um lugar livre', 1600); },
  paid(m) { paying = false; balance(m.balance); draw(); },
  left(m) { if (m.free) { room = null; close(); if (m.why) G.nhToast('A sala fechou.'); return; } room = null; view = 'new'; remember(false); balance(m.balance); draw(); message(m.pending ? 'Sua entrada volta para a carteira em alguns minutos.' : m.why ? 'A sala fechou por falta de movimento. Se você tinha pago, a entrada voltou.' : ''); loadMine(); },
  quit(m) { const free = livre; room = null; remember(false); balance(m.balance); stop(); if (free) { close(); G.nhToast('Você saiu da partida.'); return; } draw(); message('Você desistiu da partida. Sua entrada ficou em jogo.'); },
  error(m) { paying = making = false; if (m.on === 'enter' || m.on === 'join') agreed = null; if (m.balance != null) balance(Number(m.balance)); if (m.error === 'elsewhere') { wanted = false; if (inGame) stop(); room = null; drop(); } if (m.on === 'join') { wanted = false; drop(); } if (inGame) return G.status(ERRORS[m.error] || ERRORS.invalid, 2500); draw(); fail(m.error); },
  // ---- partida
  go(m) { go(m); },
  state(m) { state(m); },
  round(m) { frozen = true; const t = m.winner === null ? 'Rodada empatada' : m.winner === self()?.team ? 'Sua equipe venceu a rodada' : 'Sua equipe perdeu a rodada'; G.status(`${tr(t)} · ${tally(m.wins)}`, 5000); score(m.wins); },
  settling() { frozen = true; if (inGame) G.status(livre ? 'Partida encerrada' : 'Partida encerrada. Conferindo os valores…', 8000); },
  life(m) { hp(m.hp); },
  hurt(m) { if (inGame) m.hp > 0 ? G.hp(m.hp, m.by) : down(m.name); },
  fell(m) { if (!inGame) return; const p = G.room.players.find(x => x.id === m.id), by = G.room.players.find(x => x.id === m.by); if (!p) return; p.alive = false; p.hp = 0; G.drawAlive(); if (m.id === me.id && alive) down(by?.name); const n = x => `<span class="nm">${G.esc(x.name)}</span>`; G.feed(m.quit ? n(p) + ' saiu' : by ? `${n(by)} derrubou ${n(p)}` : n(p) + ' caiu', 'kill'); },
  shot(m) { if (inGame && window.ARENA?.on) ARENA.onNet({ t: 'f', i: m.i, w: WEAPONS[m.w], o: m.o, e: m.e, n: null }); },
  nade(m) { if (window.ARENA?.on) ARENA.onNet({ t: 'n', i: m.i, o: m.o, v: m.v, f: 2000 }); },
  nades(m) { if (inGame) G.nades(m.n); },
  blast(m) { if (inGame) for (const h of m.hits) G.confirm(false, h.kill, h.dmg); },
  fired(m) { ammo(m); if (m.hit && inGame) G.confirm(m.hit.head, m.hit.kill, m.hit.dmg); },
  miss(m) { ammo(m); },
  end(m) { balance(m.balance); stop(); if (m.free) return friendly(m); const win = m.won, prize = win ? m.held != null ? m.prize : m.payout : m.stake;
    const sub = m.reason === 'forfeit' ? win ? 'A outra equipe abandonou a partida.' : 'Sua equipe abandonou a partida.' : win ? 'Sua equipe venceu a série.' : 'Sua equipe perdeu a série.';
    result({ kind: win ? 'win' : 'lose', prize, balance: m.balance, entry: m.stake, fee: win ? m.fee : 0, text: { title: win ? 'VITÓRIA' : 'DERROTA', label: win && m.held != null ? 'Prêmio guardado' : undefined,
      sub: `${tr(sub)} ${m.wins[m.team]} x ${m.wins[1 - m.team]}. ${m.review ? tr('A equipe da NEEWHONOR vai conferir esta partida antes de liberar o prêmio.') : m.held != null ? tr(win ? 'O prêmio sai quando a outra equipe confirmar ou quando o prazo acabar.' : 'Confirme ou conteste o resultado na tela das salas.') : ''}` } }); },
  refund(m) { balance(m.balance); stop(); const why = { draw: 'Ninguém venceu a série.', not_loaded: 'O jogo não abriu para todos.', abandoned: 'As duas equipes saíram.' }[m.reason] || 'A partida foi interrompida.';
    result({ kind: 'safe', prize: m.stake, balance: m.balance, entry: m.stake, text: { title: 'ENTRADA DEVOLVIDA', sub: tr(why) + ' ' + tr(m.pending ? 'Sua entrada volta para a carteira em alguns minutos.' : 'Sua entrada voltou para a carteira.') } }); },
};
function friendly(m) { // fim entre amigos: só o placar, sem NC
  const sub = m.reason === 'forfeit' ? m.won ? 'A outra equipe abandonou a partida.' : 'Sua equipe abandonou a partida.' : { not_loaded: 'O jogo não abriu para todos. Confiram a permissão da câmera.', abandoned: 'As duas equipes saíram.', restart: 'A partida foi interrompida.', abort: 'A partida foi interrompida.' }[m.reason] || (m.won === null ? 'Ninguém venceu a série.' : m.won ? 'Sua equipe venceu a série.' : 'Sua equipe perdeu a série.');
  result({ kind: m.won === null ? 'safe' : m.won ? 'win' : 'lose', prize: 0, entry: 0, balance: 0, text: { title: m.won === null ? ['series', 'time'].includes(m.reason) ? 'EMPATE' : 'PARTIDA ENCERRADA' : m.won ? 'VITÓRIA' : 'DERROTA', again: 'Jogar de novo', sub: `${tr(sub)} ${m.wins[m.team]} x ${m.wins[1 - m.team]}.` } });
  for (const e of document.querySelectorAll('#pubResult :is(.prPrize,dl)')) e.style.display = 'none';
}
function result(r) {
  loadMine(); draw(); const done = () => { hideResult(); draw(); };
  showResult({ into: 'salas', unit: W()?.info?.real_money ? 'NC' : 'NC de teste', ...r, text: { again: 'Jogar outra nesta sala', close: 'Sair da sala', ...r.text } }, { again: done, close: () => { hideResult(); room ? send({ t: 'leave' }) : draw(); }, clip() {} }, G.sfx, G.myFile()); $('prAgain').disabled = false; if (r.fee) $('prFeeBox').firstElementChild.textContent = 'Taxa';
}

// ================= Partida =================
const WCOLOR = (mate) => mate ? '#1e63e5' : '#e53935';
const tally = w => { const t = self()?.team ?? 0; return `${w[t]} x ${w[1 - t]}`; }; // minha equipe sempre primeiro
function score(w) { $('pubHud').textContent = livre ? `R${round} · ${tally(w)}` : `${tr('Pote')} ${nc(room.stake * room.size * 2)} · R${round} · ${tally(w)}`; }
function hp(list) { for (const [i, v] of list) { const p = G.room.players.find(x => x.id === i); if (p) p.hp = v; if (i === me.id && alive && v > 0) G.hp(v); } }
function down(by) { alive = false; G.down(by); }
const home = turn => { if (window.ARENA?.on && spawn) ARENA.place(spawn[0], spawn[3] || 0, spawn[1], turn ? spawn[2] : undefined); };
function go(m) {
  const next = m.round !== round || !inGame; round = m.round; if (m.at) spawn = m.at; field = m.field || null; frozen = m.phase !== 'live';
  if (!inGame) begin(m); else if (next) { alive = true; for (const p of G.room.players) { p.alive = true; p.hp = 100; } G.revive(); track = []; inflight = {}; home(true); }
  if (loaded && H && field) { H.setClock(minOff ?? helloOff); H.setField(field); }
  for (const [i, v] of m.hp) { const p = G.room.players.find(x => x.id === i); if (p) { p.hp = v; p.alive = v > 0; } if (i === me.id) { if (v <= 0) { if (alive) down(); } else G.hp(v); } }
  G.stock(m.ammo); G.nades(m.nades); G.drawAlive(); G.room.endAt = Date.now() + (m.phase === 'live' ? m.left : 300_000); score(m.wins);
  if (m.phase === 'count') countdown(m.left); else if (m.phase === 'live') { clearInterval(resultT); G.status('Valendo!', 1200); } else if (m.phase === 'load' && loaded) G.status('Esperando os outros jogadores…', 45_000);
}
function countdown(ms) { clearInterval(resultT); const end = performance.now() + ms, tick = () => { const n = Math.ceil((end - performance.now()) / 1000); if (n <= 0 || !inGame) return clearInterval(resultT); G.status(room.world === 'camera' ? `${tr('Afastem-se. Começa em')} ${n}` : `${tr('Começa em')} ${n}`, 1100); }; tick(); resultT = setInterval(tick, 500); }
// Quem jogou junto entra no grupo salvo, até o limite de 20: na próxima basta desafiar.
function keepGroup() { const l = others().map(p => p.name).filter(n => !friends.team.includes(n)); if (!l.length || friends.team.length + l.length > 20) return; for (const nick of l) send({ t: 'friend', nick, on: true }); G.feed('Grupo salvo: na próxima, é só desafiar'); }
function begin(m) {
  hideResult(); inGame = true; alive = true; loaded = false; const my = self().team, camera = room.world === 'camera';
  const players = room.players.map(p => ({ ...G.mkPlayer(p.id, p.name, WCOLOR(p.team === my), p.char), name: p.name, team: p.team }));
  $('game').classList.toggle('nonade', camera);
  const g = { code: '', world: camera ? 'ar' : 'arena', map: 'honra', mode: 'team', time: 300, state: 'playing', endAt: Date.now() + 300_000, players, arVersion: 2, arMarks: { [me.id]: room.marks || {} } };
  G.start(me.id, g, link).then(() => { if (!inGame || G.room !== g) return;
    if ($('loading').style.display !== 'none') { const why = $('loadTxt').textContent; camOk = false; send({ t: 'leave' }); stop(); message(why); draw(); return; }
    if (livre) keepGroup(); // câmera ou 3D não abriu: avisa o servidor já
    loaded = true; home(true); if (H && !camera) { H.begin(); H.setClock(minOff ?? helloOff); H.setField(field); } track = []; send({ t: 'ready' }); if (frozen) G.status('Esperando os outros jogadores…', 45_000); });
}
function stop() { if (!inGame) return; inGame = false; frozen = true; round = 0; clearInterval(resultT); $('game').classList.remove('nonade'); $('pubHud').textContent = ''; H?.finish(); G.stop(); G.show('salas'); $('salas').scrollTop = 0; }
function state(m) {
  if (!inGame) return; const now = performance.now(), off = now - m.n; minOff = minOff === null ? off : Math.min(off, minOff + (now - offAt) * .01); offAt = now; H?.setClock(minOff); G.room.endAt = Date.now() + m.left;
  if (alive && m.hp > 0) G.hp(m.hp); if (!window.ARENA?.on) return;
  const seen = new Set(m.p.map(p => p[0])); for (const p of G.room.players) if (!seen.has(p.id) && p.id !== me.id) ARENA.onNet({ t: 's', i: p.id, gone: true });
  for (const p of m.p) if (p[0] === me.id) { if (alive) reconcile(p, m.q); } else ARENA.onNet({ t: 's', i: p[0], p: [p[1], p[3]], v: p[2], y: p[4], q: p[5], s: p[6], w: p[7], at: m.n + minOff });
  if (H) { const dots = mate => m.p.filter(p => p[0] !== me.id && (room.players.find(x => x.id === p[0])?.team === self()?.team) === mate).map(p => [p[1], p[3]]); H.drawMap(ARENA.me, dots(false), dots(true)); } // pontos brancos: companheiros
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
  delay: 150, record: null, canRun: true, tips: { team: true, field: true, nade: true }, get canSlide() { return slides; }, get frozen() { return frozen; }, get canNade() { return !frozen && room?.world === 'arena'; }, get lite() { return window.NH_LITE | 0; },
  async prepare() { const [maps, h] = await Promise.all([import('./maps.js?v=14'), import('./honor-play.js?v=4')]); H = h; await H.prepare(maps.MAPS, k => { if ($('loadSub')) $('loadSub').textContent = Math.round(k * 100) + '%'; }, room.map); },
  push(my, h, dt) { if (!frozen && alive) H?.link.push(my, h, dt); }, frame(dt, cam) { H?.info.view?.(cam, dt); H?.link.frame(dt, cam); },
  jump() { if (!frozen) jumped = true; },
  input(c, my) {
    if (frozen) { home(); return; }
    const now = performance.now(); if (now - lastInput < 50 || ws?.readyState !== 1) return; lastInput = now; const r = (v, n) => Math.round(v * n) / n;
    send({ t: 'input', q: ++q, x: r(c.x, 100), y: r(c.y, 100), a: r(c.a, 1000), p: r(c.p, 1000), s: c.s, i: c.i, r: c.r || undefined, w: c.w, j: jumped || undefined }); jumped = false;
    track.push({ q, x: my.x, z: my.z }); if (track.length > 100) track.shift();
  },
  fire(w, a, p, o, seen) { shoot(w, { t: 'fire', a, p, o, at: minOff === null ? undefined : seen - minOff }); },
  cam(w, photo) { shoot(w, { t: 'cam', photo: photo || undefined }); },
  nade(a, p, o, m) { send({ t: 'nade', a, p, o, m }); }, reload(w) { send({ t: 'reload', w: WEAPONS.indexOf(w) }); },
  tag(tag, i) { const P = G.room.players; return P.find(p => p.id === i)?.team === self()?.team; }, // nome só sobre os companheiros
  lost() { try { localStorage.setItem('nh_lite', JSON.stringify({ n: Math.min(2, (window.NH_LITE | 0) + 1), at: Date.now() })); } catch (e) {} remember(true); location.reload(); }, // o celular derrubou o 3D: volta mais leve
  leave() { if (!inGame) return false; $('pausem').classList.remove('on'); G.nhModal('Desistir da partida?', livre ? 'Se a equipe toda sair, a outra equipe vence.' : 'Sua entrada fica em jogo. Se a equipe toda sair, a outra equipe vence.', 'Desistir', () => send({ t: 'leave' })); return true; },
};
