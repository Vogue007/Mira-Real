// Arena pública (Desafio modo Treino): até 90 pessoas e 10 NPCs nos mapas de honor-maps.js. O servidor (wss) decide movimento, acertos e pontos.
// Os pontos são de demonstração: não são NeewCoins e não passam pela carteira.
// O acesso ao jogo é por window.NHG (index.html); ARENA chama o objeto "link" durante a partida.
const G = window.NHG, $ = id => document.getElementById(id);
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const SERVER = local && new URLSearchParams(location.search).get('arena') || window.NH_CONFIG?.testArena || 'wss://arena.neewhonor.com/oficial-ws'; // testArena: só no pacote de testes
const WEAPONS = ['pistol', 'rifle', 'sniper', 'mpistol', 'smg', 'carbine']; // mesma ordem do arena.js e do servidor
const COLORS = ['#e53935', '#1e63e5', '#2fa84f', '#f5d000', '#ff7a00', '#8e3bd1', '#f2f2f2'];
// Desafio modo Real: mesma arena, valendo NC. O endereço do servidor vem do config.js e só existe na homologação.
let real = false; const REAL_SERVER = window.NH_CONFIG?.arenaReal || null, W = () => window.NHW;
// Arenas públicas com salas automáticas. PAY: valendo NC da carteira (arenasValendo no config.js). Sem isso, arenaFilas: só créditos de teste.
let fila = false, board = null, FQ = null, match = null, go = null; const PAY = !!window.NH_CONFIG?.arenasValendo, FILAS = window.NH_CONFIG?.arenasValendo || window.NH_CONFIG?.arenaFilas || null, CONTA = 'nh_fila_conta';
const account = v => { try { if (v) localStorage.setItem(CONTA, JSON.stringify(v)); else return JSON.parse(localStorage.getItem(CONTA) || 'null') || undefined; } catch (e) {} };
// Sobrevivência (Etapa 03): só existe quando o servidor das salas avisa que a regra está ligada. SV: public-survival.js
let SV = null, svLoad = null; const LAST = 'nh_sv_match', was = v => { try { if (v === undefined) return sessionStorage.getItem(LAST) || undefined; v ? sessionStorage.setItem(LAST, v) : sessionStorage.removeItem(LAST); v ? localStorage.setItem('nh_sv_live', Date.now()) : localStorage.removeItem('nh_sv_live'); } catch (e) {} };
// Carteira de teste (Etapa 04): só com carteiraTeste no config.js do pacote de testes e com o servidor avisando. CT: public-wallet.js
let CT = null, purse = false; const TESTE = !PAY && window.NH_CONFIG?.carteiraTeste, start = () => TESTE ? 0 : 10000;
// Modo Extração: só é baixado quando o servidor das salas avisa (hello.extraction). X: public-extraction.js; option: a opção confirmada.
let X = null, xLoad = null, option = null; const loadExtraction = () => xLoad ||= import('./public-extraction.js?v=4').then(m => X = m).catch(e => { xLoad = null; throw e; }), prompt = () => X && board?.mode === 'extracao' ? FQ.texts.pickExt() : FQ.texts.pick();
const loadSurvival = () => svLoad ||= import('./public-survival.js?v=12').then(m => SV = m).catch(e => { svLoad = null; throw e; });
const unit = () => real || fila && PAY ? 'NC' : fila ? 'NC de teste' : 'pontos', address = () => real ? REAL_SERVER : fila ? FILAS : SERVER;
const DELAY = 150, KEY = 'nh_pub';
// Uma conta, um aparelho por vez no Treino Online, quando o servidor confere a conta (hello.login). DEV: código desta página aberta; auto: a conexão voltou sozinha.
const DEV = Math.random().toString(36).slice(2, 14); let porConta = false, auto = false;
const pts = n => Number(n).toLocaleString(window.NHI18N?.locale || 'pt-BR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const ERRORS = { full: 'Essa arena está cheia. Escolha outra.', ending: 'Essa rodada está terminando. Tente de novo em alguns segundos.', no_points: 'Seus pontos de demonstração não bastam para essa entrada.', busy: 'O servidor está cheio agora. Tente de novo daqui a pouco.', old_page: 'Saiu uma versão nova do jogo. Feche o jogo e abra de novo.', invalid: 'Não consegui entrar. Tente de novo.' };
const REAL_ERRORS = { no_points: 'Seu saldo em NC não basta para esse desafio.', guest: 'O Desafio modo Real está abrindo aos poucos e ainda não chegou à sua conta.', country: 'O Desafio modo Real ainda não está liberado no seu país.', bonus: 'Moedas de bônus não entram no Desafio modo Real. Use NC comprados ou ganhos.', kyc: 'Para jogar valendo NC, sua conta precisa da verificação 18+ aprovada. Envie seus dados na carteira, na parte Sacar. Se já enviou, aguarde a aprovação.', paused: 'Sua conta está em pausa. Você pode voltar quando a pausa terminar.', closed: 'O Desafio modo Real está fechado agora.', login: 'Entre na sua conta de novo para jogar valendo NC.', nick: 'Escolha um apelido no seu perfil antes de entrar.', elsewhere: 'Sua conta abriu o jogo em outro aparelho.', busy: 'Não consegui confirmar com a carteira. Se algo foi descontado, volta sozinho em alguns minutos.', already_in: 'Você já está em um desafio.' };

let ws = null, wanted = false, retry = 0, retryT = 0, listT = 0;
let id = null, want = null, active = null, inGame = false, ending = false, clip = null, arenas = [];
import { showResult, hideResult, clipButton, quiet } from './public-result.js?v=6';
import * as REC from './public-clip.js?v=3';
import { PLACES, placeOf } from './honor-maps.js?v=2';
import * as COIN from './coin-fx.js?v=2'; // valor em verde sobre a cabeça e moedas da eliminação
import { showMap, hideMap, drawMap } from './public-minimap.js?v=3';
let byNpc = false; // quem eliminou foi um NPC: não existe tela para gravar
let server = 0, points = null, entryNow = 0; // server >= 3: granada e números da rodada
let H = null, field = null; // H: honor-play.js, quando o servidor usa o mapa do Campo de Honra; field: a barreira desta partida
let heals = null, healT = 0; // recarga de vida, se o servidor tiver: { n: usos, on: fim da magia, wait: fim da espera }
let v2 = false; // servidor com corrida e caixa de munição (avisa mandando 'boxes' na entrada)
let boxes = new Map(), stage = '', beat = 0, leaving = false, reported = null;
let place = 'vale', maps = null; const PICK = 'nh_mapa', NIVEL = 'nh_nivel', NIVEIS = [['facil', 'Fácil'], ['moderado', 'Moderado'], ['dificil', 'Difícil']]; let niveis = null; // niveis: arenas do fácil e do difícil, quando o servidor do treino oferece; o moderado vem na lista de sempre
// place: mapa desta partida (honor-maps.js); maps: arenas dos outros mapas, quando o servidor do treino oferece
let slides = false, q = 0, lastInput = 0, jumped = false, track = [], minOff = null, offAt = 0, latest = null, pots = new Map(), roster = new Map(), names = new Map(), inflight = {};
try { id = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) {}
function keep() { try { id ? sessionStorage.setItem(KEY, JSON.stringify(id)) : sessionStorage.removeItem(KEY); } catch (e) {} }
// Marca de partida em andamento. Se a página abrir de novo e ela ainda estiver lá, o jogo fechou sozinho.
const RUN = 'nh_pub_run', os = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /android/i.test(navigator.userAgent) ? 'android' : 'other';
function mark(on) { clearInterval(beat); const put = () => { try { on ? localStorage.setItem(RUN, JSON.stringify({ at: Date.now(), id: real || fila ? null : id, stage, real: real || undefined, fila: fila || undefined })) : localStorage.removeItem(RUN); } catch (e) {} }; put(); if (on) beat = setInterval(put, 2000); }
addEventListener('pagehide', () => { if (!leaving) mark(false); });
document.addEventListener('visibilitychange', () => { if (inGame && !leaving) mark(!document.hidden); });
const lite = () => window.NH_LITE | 0;
export function recover(old, ev = 'crash') { // chamado pela página quando a partida anterior fechou sozinha
  if (!id && old.id && !old.fila) { id = old.id; keep(); } reported = { t: 'diag', ev, os, stage: old.stage, lite: lite(), mem: navigator.deviceMemory || 0 };
  open(old.real === true || old.fila && 'filas'); $('pubNote').hidden = false;
}
const send = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(match?.g ? { ...m, g: match.g } : m)); }; // g: número da partida; o servidor ignora comando atrasado da anterior

// ================= Tela =================
function build() {
  if ($('pub')) return;
  const s = document.createElement('section'); s.className = 'screen nh'; s.id = 'pub';
  s.innerHTML = `<main class="rm"><header class="rmHd"><button type="button" class="nhSq" id="pubBack" aria-label="Voltar aos modos"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg></button><div class="nhBrand"><img src="assets/logo.png" alt=""><h1 id="pubT">Treino Online</h1></div><div class="rmBal pubBal"><small id="pubBalP"></small><strong id="pubPts">10.000</strong></div><button type="button" class="nhSq" id="pubGear" aria-label="Qualidade gráfica" aria-haspopup="dialog"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 7h3m5 0h12M2 17h12m5 0h3"/><circle cx="7.5" cy="7" r="2.5"/><circle cx="16.5" cy="17" r="2.5"/></svg></button></header><div class="pg">
<p id="pubNote" hidden>O jogo fechou sozinho neste celular. Deixei o gráfico mais leve para a arena abrir.</p>
<div id="pubRow" class="rmBar"><span id="pubChip"></span><p id="pubMsg" role="status">Conectando…</p><div id="pubNiv" class="rmOps" role="radiogroup" aria-label="Nível dos NPCs" hidden><span>Nível dos NPCs</span></div><button type="button" class="gold nhGo" id="pubResume" hidden>Voltar para a partida</button><button type="button" class="nhSec" id="pubClip" hidden>Ver como você caiu</button><button type="button" id="pubVideo" class="nhSec notr" hidden></button></div>
<p id="pubP" hidden></p><div id="pubGente" role="group" aria-label="Pessoas jogando agora" hidden></div>
<div id="pubCards"></div></div></main>`;
  document.body.insertBefore(s, $('game'));
  const cfg = document.createElement('dialog'); cfg.id = 'pubCfg'; cfg.setAttribute('aria-label', 'Qualidade gráfica'); cfg.innerHTML = '<button type="button" class="gold">Pronto</button>'; ($('nhLayer') || document.body).append(cfg);
  cfg.onclick = e => { if (e.target === cfg || e.target.closest('.gold')) cfg.close(); }; $('pubGear').onclick = () => { cfg.showModal(); loadHonor().catch(() => { cfg.close(); G.nhToast('Não consegui abrir os ajustes. Verifique a internet.'); }); };
  $('pubBack').onclick = () => { close(); G.openModes(); }; $('pubResume').onclick = () => begin(); $('pubClip').onclick = () => clip && import('./public-replay.js?v=7').then(m => m.showReplay(clip, byNpc, H, SV?.texts.replay())).catch(() => message('Não consegui abrir o replay.'));
  $('pubVideo').onclick = () => lastFilm() && REC.play(lastFilm());
  $('pubNiv').insertAdjacentHTML('beforeend', NIVEIS.map(([k, name]) => `<button type="button" role="radio" data-nivel="${k}">${name}</button>`).join(''));
  $('pubNiv').onclick = e => { const b = e.target.closest('[data-nivel]'); if (!b || want !== null || active !== null) return; try { localStorage.setItem(NIVEL, b.dataset.nivel); } catch (_) {} cards(); };
  $('pubNiv').onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const b = $('pubNiv').querySelector(`[data-nivel="${NIVEIS[(NIVEIS.findIndex(n => n[0] === nivel()) + d + 3) % 3][0]}"]`); b.click(); b.focus(); };
  $('pubGente').onclick = e => { const b = e.target.closest('[data-junto]'); if (!b || b.disabled || want !== null || active !== null) return; const [lv, map, entry] = b.dataset.junto.split('/'); try { localStorage.setItem(NIVEL, lv); localStorage.setItem(PICK, map); } catch (_) {} cards(); if (nivel() === lv && chosen() === map) confirmEntry(+entry); };
  const pickMap = k => { if (!choice() || want !== null || active !== null) return; try { localStorage.setItem(PICK, k); } catch (_) {} cards(); };
  $('pubCards').onclick = e => { const v = e.target.closest('.vis[data-map]'), b = e.target.closest('[data-entry]'); if (v) return pickMap(v.dataset.map); if (fila || !b || b.disabled) return; const k = b.closest('.rmCard').dataset.map; pickMap(k); if (!choice() || chosen() === k) confirmEntry(+b.dataset.entry); };
}
function dress() { // textos de cada modo
  $('pub').classList.toggle('filas', fila); $('pubP').hidden = !real;
  if (fila) { $('pubT').textContent = FQ.texts.title(); $('pubChip').textContent = PAY ? '' : FQ.texts.test(); $('pubBalP').textContent = CT ? CT.texts.free() : FQ.texts.balance(); $('pubPts').textContent = (PAY && points == null ? '…' : pts(points ?? start()) + ' NC'); if (CT) CT.strip($('pubRow')); return; } CT?.unstrip();
  $('pubT').textContent = real ? 'Desafio modo Real' : 'Treino Online';
  $('pubChip').textContent = real ? '' : 'Rodadas de 10 minutos'; $('pubP').textContent = real ? 'Só jogadores de verdade, em rodadas de 10 minutos. Quem elimina fica com o valor do adversário. No fim, a NEEWHONOR fica com 20% do seu ganho.' : '';
  $('pubBalP').textContent = !real ? 'Sem valor real' : W()?.info?.real_money ? 'Saldo da sua carteira NeewCoin.' : 'NC de teste: sem valor em dinheiro.';
  $('pubPts').textContent = real ? points == null ? '…' : pts(points) + ' NC' : pts(points ?? 10000) + ' pts';
}
const message = t => { const m = $('pubMsg'); if (!m) return; m.textContent = t; m.classList.toggle('sr', !t || t === 'Escolha uma arena para entrar.' || !!FQ && (t === FQ.texts.pick() || t === FQ.texts.pickExt())); }; // o convite para escolher só é lido em voz alta: os cartões já mostram
function balance(n) { if (n != null) points = n; if (n != null && $('pubPts')) $('pubPts').textContent = pts(n) + (real || fila ? ' NC' : ' pts'); if ((real || fila && PAY) && n != null && W()?.info) { W().info.balance = points; clearTimeout(refT); refT = setTimeout(() => W().refresh(), 1500); } }
let refT = 0;
// Treino Online: o jogador escolhe o mapa; cada mapa tem as suas arenas. Nas salas públicas o mapa é o da categoria.
const choice = () => !fila && !real && !!maps, chosen = () => { if (!choice()) return 'vale'; let k; try { k = localStorage.getItem(PICK); } catch (e) {} return k && (k === 'vale' || maps[k]) ? k : 'vale'; };
// Nível dos NPCs, também só do Treino Online: cada nível tem as suas arenas, e o moderado é o treino de sempre.
const levels = () => !fila && !real && !!niveis, nivel = () => { if (!levels()) return 'moderado'; let k; try { k = localStorage.getItem(NIVEL); } catch (e) {} return NIVEIS.some(n => n[0] === k) && (k === 'moderado' || niveis[k]) ? k : 'moderado'; };
// Onde há gente jogando agora, em qualquer nível, mapa e entrada do Treino Online: cada combinação é uma arena separada, e sem isto dois amigos podem não se achar.
const busy = () => !choice() || active !== null ? [] : [['moderado', { arenas, maps }], ...Object.entries(niveis || {})].flatMap(([lv, l]) => [['vale', l.arenas], ...Object.entries(l.maps || {})].flatMap(([map, rows]) => rows.filter(a => a.players > 0 && a.players < a.capacity && !a.expired).map(a => ({ lv, map, entry: a.entry, n: a.players })))).sort((a, b) => b.n - a.n).slice(0, 3);
function people() {
  const box = $('pubGente'), l = busy(), html = l.map(a => `<button type="button" data-junto="${a.lv}/${a.map}/${a.entry}"><span><b>${a.n === 1 ? '1 pessoa jogando' : a.n + ' pessoas jogando'}</b><small><bdi>${placeOf(a.map).name}</bdi>${niveis ? ` · <bdi>${NIVEIS.find(n => n[0] === a.lv)[1]}</bdi>` : ''}${a.entry === placeOf(a.map).entry ? '' : ` · <bdi>Entrada: ${a.entry}</bdi>`}</small></span><em>Entrar junto</em></button>`).join('');
  box.hidden = !l.length; if (box.nhHtml !== html) { const k = box.contains(document.activeElement) && document.activeElement.dataset.junto; box.nhHtml = html; box.innerHTML = html; if (k) box.querySelector(`[data-junto="${k}"]`)?.focus(); }
  for (const b of box.children) b.disabled = want !== null;
}
// Treino Online: um cartão por mapa, com a entrada daquele mapa (honor-maps.js). Sem escolha de mapa no servidor, um cartão por entrada.
const CHECK = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>', GENTE = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/></svg>';
function options() {
  if (!choice()) return arenas.map(a => ({ p: PLACES[0], a })); const lv = nivel(), from = lv === 'moderado' ? { arenas, maps } : niveis[lv];
  return PLACES.map(p => { const rows = (p.key === 'vale' ? from.arenas : from.maps?.[p.key]) || []; return { p, a: rows.find(a => a.entry === p.entry) || rows[0] }; }).filter(o => o.a);
}
function cards() {
  const box = $('pubCards'); if (!box) return; const N = $('pubNiv'), lv = nivel(), busyNow = want !== null || active !== null; people(); N.hidden = !levels() || active !== null;
  if (!N.hidden) for (const b of N.querySelectorAll('button')) { const on = b.dataset.nivel === lv; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; b.disabled = want !== null; }
  $('pubResume').hidden = active === null || inGame; if (fila) { board?.busy(busyNow); return; }
  const list = options(), pick = choice(), key = [real, pick, ...list.map(o => o.p.key + o.a.entry)].join();
  if (box.dataset.key !== key || box.children.length !== 1) { box.dataset.key = key; box.innerHTML = `<div class="rmCards">${list.map(({ p, a }) => { const art = `<img src="assets/salas/${p.key}.webp" alt="" width="800" height="450">`, name = `<span class="ban"><span><strong>${p.name}</strong><small>${p.about}</small></span></span><em class="left" hidden></em>`;
    return `<section class="rmCard learn" data-map="${p.key}">${pick ? `<button type="button" class="vis" data-map="${p.key}">${art}${name}<i>${CHECK}</i></button>` : `<div class="vis">${art}${name}</div>`}<div class="ins"><div class="rmLn"><b>Entrada</b><strong class="notr">${a.entry} ${real ? 'NC' : 'pts'}</strong></div><div class="ppl">${GENTE}<span></span></div><button type="button" class="gold nhGo" data-entry="${a.entry}"></button></div></section>`; }).join('')}</div>`; }
  list.forEach(({ p, a }, i) => { const c = box.firstChild.children[i], b = c.querySelector('[data-entry]'), v = c.querySelector('button.vis'), full = a.players >= a.capacity, on = pick && p.key === chosen(), left = c.querySelector('.left'), put = (e, t) => { if (e.textContent !== t) e.textContent = t; };
    c.classList.toggle('on', on); if (v) { v.setAttribute('aria-pressed', on); v.disabled = busyNow; }
    put(c.querySelector('.ppl span'), `${a.players} / ${a.capacity} jogadores` + (a.npcs ? ` · ${a.npcs} NPCs` : '')); left.hidden = a.left == null; if (a.left != null) put(left, `${Math.ceil(a.left / 60000)} min restantes`);
    b.disabled = full || a.expired || busyNow; put(b, full ? 'Cheia' : a.expired ? 'Encerrando' : 'Entrar'); b.setAttribute('aria-label', `${b.textContent}: ${p.name}, ${a.entry} ${real ? 'NC' : 'pts'}`); });
}
export async function open(mode) {
  const line = mode === 'filas' && !!FILAS; if (line) FQ ||= await import('./public-queue.js?v=11'); if (line && TESTE && !CT) { const w = await import('./public-wallet.js?v=3'); if (w.on) { CT = w; w.connect(askPurse); } } if (inGame) return;
  const next = mode === true && !!REAL_SERVER; if (line !== fila) { drop(); board?.hide(); id = active = want = points = match = null; arenas = []; if (line) board?.room(null); }
  if (next !== real) { drop(); id = active = want = points = null; arenas = []; keep(); } real = next; fila = line; if (real) { id = null; points = W()?.info ? W().balance() : null; } auto = false; build(); if (fila) { board ||= FQ.createBoard($('pubCards'), { enter: confirmEntry, option: confirmOption, have: () => points, tab: k => { $('pubChip').textContent = PAY ? '' : k === 'extracao' ? FQ.texts.ext() : FQ.texts.test(); if (want === null && active === null) message(prompt()); }, cancel: () => send({ t: 'cancel' }), training: () => { send({ t: 'cancel' }); board.room(null); open(); } }); board.open(); } dress(); wanted = true; clip = null; $('pubClip').hidden = true; G.show('pub'); drawVideo(); $('pub').scrollTop = 0; message(ws?.readyState === 1 ? '' : 'Conectando…'); connect(); cards(); }
function close() { hideResult(); if (fila && board?.mine) { send({ t: 'cancel' }); board.room(null); } wanted = false; want = null; drop(); G.show('menu'); }
function drop() { maps = niveis = null; unhold(); svLoad = SV = null; xLoad = X = null; $('game').classList.remove('sv'); clearTimeout(retryT); clearInterval(listT); const w = ws; ws = null; w?.close(); unseat(); }

// ================= Conexão =================
// Carteira de teste nas contas do site: o pedido vai pela mesma conexão, depois de a conta ser conferida. Sem resposta, a tela da carteira oferece tentar de novo.
const asks = new Map(); let askN = 0, seated = false;
const askPurse = (p, b) => new Promise((ok, no) => { const off = () => { asks.delete(q); no(Object.assign(new Error('rede'), { code: 'rede' })); }, q = ++askN; if (!seated || ws?.readyState !== 1) return off(); const t = setTimeout(off, 12000); asks.set(q, { ok: d => { clearTimeout(t); asks.delete(q); ok(d); }, off: () => { clearTimeout(t); off(); } }); send({ t: 'wallet', q, p, b }); });
const unseat = () => { seated = false; for (const a of [...asks.values()]) a.off(); };
function connect() {
  if (ws || !wanted) return; clearTimeout(retryT);
  const w = ws = new WebSocket(address());
  w.onmessage = e => { if (w !== ws) return; let m; try { m = JSON.parse(e.data); } catch (_) { return; } on[m.t]?.(m); };
  w.onclose = () => { if (w !== ws) return; ws = null; unseat(); clearInterval(listT); FQ?.closeEntry(); if (!wanted) return; if (fila) board?.stale(); window.ARENA?.release?.();
    auto = true; if (inGame && SV && !ending) lostLine(); if (inGame) G.status('Conexão perdida. Reconectando…', 4000); else message('Conexão perdida. Tentando de novo…');
    retryT = setTimeout(connect, Math.min(8000, 800 * 2 ** retry++)); };
}
// Toda entrada mostra antes quanto sai do saldo.
function confirmEntry(entry) {
  if (real) return confirmReal(entry);
  if (fila) { if (board.mine || active !== null || want !== null) return; if (PAY && points == null) return message('Conectando…'); if (PAY && blocked) return fail(blocked, entry); const has = points ?? start(); if (CT && !purse) return message('Conectando…'); return FQ.openEntry({ entry, arena: board.arena(entry), have: has, one: !!SV, charge: CT?.texts.reserve(entry), add: PAY ? FQ.texts.buy() : CT?.texts.add() }, { add: () => { hideResult(); if (PAY) return store(entry - has); CT.open('loja', { need: entry - has, back: () => G.show('pub') }); }, ok: () => { hideResult(); if (ws?.readyState !== 1) { FQ.closeEntry(); return message('Conexão perdida. Tentando de novo…'); } enter(entry); }, back: sending => { if (sending) { want = null; send({ t: 'cancel' }); cards(); } }, training: () => { hideResult(); open(); } }); }
  const have = points ?? 10000; if (have < entry) return message(ERRORS.no_points);
  G.nhModal('Confirmar entrada?', `${choice() ? `Mapa: ${placeOf(chosen()).name}. ` : ''}${levels() ? `Nível dos NPCs (computador): ${NIVEIS.find(n => n[0] === nivel())[1]}. ` : ''}Vamos descontar ${pts(entry)} pontos do seu saldo de demonstração. Você tem ${pts(have)} e fica com ${pts(have - entry)}. Sua carteira NeewCoin não é usada.`, 'Confirmar e entrar', () => { hideResult(); enter(entry); });
}
// Extração: mapa, custo e versão das regras vêm do servidor; a página devolve exatamente o que a pessoa viu.
function confirmOption(c) {
  if (!c || board.mine || active !== null || want !== null) return; const has = points; if (!X || has == null || CT && !purse) return message('Conectando…'); if (PAY && blocked) return fail(blocked, c.entry);
  FQ.openEntry({ entry: c.entry, arena: c.arena, have: has, one: true, ext: c, add: PAY ? FQ.texts.buy() : undefined }, { add: () => { hideResult(); store(c.entry - has); }, ok: () => { hideResult(); if (ws?.readyState !== 1) { FQ.closeEntry(); return message('Conexão perdida. Tentando de novo…'); } enter(c.entry, c); }, back: sending => { if (sending) { want = null; send({ t: 'cancel' }); cards(); } }, training: () => { hideResult(); open(); } });
}
function confirmReal(entry) {
  if (points == null) return message('Conectando…'); if (blocked) return fail(blocked);
  G.nhModal('Confirmar entrada?', `Vamos descontar ${pts(entry)} NC da sua carteira. Você tem ${pts(points)} NC e fica com ${pts(points - entry)} NC. Se for eliminado, você perde esse valor. Saindo antes de eliminar alguém, ele volta.`, 'Confirmar e entrar', () => { hideResult(); enter(entry); });
}
let blocked = null;
const store = need => { close(); G.openStore(need); }; // sem NC suficiente: direto para o carrinho da carteira
function fail(code, entry = 10) { // erros que se resolvem na carteira levam até ela
  const text = REAL_ERRORS[code] || ERRORS[code] || ERRORS.invalid; message(text);
  if (code === 'no_points' || code === 'kyc') G.nhModal(code === 'kyc' ? 'Verificação 18+' : 'Saldo insuficiente', text, 'Abrir carteira', () => { if (code === 'no_points') return store(entry - (points || 0)); close(); G.openWallet(code === 'kyc' ? 'wd' : 'buy'); });
}
// Salas públicas no site oficial: a vaga pertence à conta. O servidor confere a sessão e lê o apelido do perfil; nada da carteira de verdade é usado.
async function joinFila() {
  const w = ws; for (let i = 0; i < 40 && W() && !W().ready; i++) await new Promise(r => setTimeout(r, 100)); // a página pode ter acabado de abrir
  const auth = await W()?.token?.().catch(() => null); if (w !== ws || !w) return;
  if (!auth) { wanted = false; drop(); return message(FQ.texts.login()); } send({ t: 'join', auth, char: G.myChar(), was: was(), wallet: CT ? 1 : undefined, real: PAY ? 1 : undefined });
}
async function joinTreino() {
  const w = ws; for (let i = 0; i < 40 && W() && !W().ready; i++) await new Promise(r => setTimeout(r, 100));
  const auth = await W()?.token?.().catch(() => null); if (w !== ws || !w) return;
  if (!auth) return on.error({ error: 'login' }); send({ t: 'join', auth, char: G.myChar(), color: G.color(), dev: DEV, auto: auto ? 1 : undefined });
}
async function joinPurse(m) { // com a carteira de teste, quem entra é a conta dela
  const w = ws; if (xLoad) await xLoad.catch(() => {}); if (!CT || !m.wallet) return message('Saiu uma versão nova do jogo. Feche o jogo e abra de novo.');
  try { const acct = await CT.account(); if (w === ws) send({ t: 'join', name: G.name(), char: G.myChar(), acct, region: window.NH_CONFIG?.arenaRegiao, was: was() }); } catch (e) { if (w === ws) { message(CT.texts.off()); w.close(); } }
}
async function joinReal() {
  const w = ws, auth = await W()?.token?.().catch(() => null); if (w !== ws || !w) return;
  if (!auth) { wanted = false; drop(); return message(REAL_ERRORS.login); } send({ t: 'join', auth, char: G.myChar() });
}
function result(r) { if (fila) r.unit = unit(); if (real) r.unit = W()?.info?.real_money ? 'NC' : 'NC de teste'; finish(); message(fila ? FQ.texts.pick() : 'Escolha uma arena para entrar.'); cards();
  showResult({ balance: points, ...r, entry: r.entry ?? (entryNow || 10) }, { again: () => confirmEntry(r.entry || entryNow || 10), close: () => { hideResult(); film = null; }, clip: () => { quiet(); if (film) REC.play(film); else if (clip) import('./public-replay.js?v=7').then(m => m.showReplay(clip, byNpc, H, SV?.texts.replay())).catch(() => message('Não consegui abrir o replay.')); } }, G.sfx, G.myFile()); }
// ================= Gravação da eliminação =================
// film: vídeo pronto para ver { blob, type, secs, note }. Quem elimina guarda o seu e manda uma cópia para quem caiu.
let film = null, mine = null, saveT = 0, ups = [], waitT = 0, asked = 0;
const canRecord = () => !lite() && window.CLIP?.supported() && CLIP.enabled();
function keepKill(up) { // espera a queda aparecer na gravação antes de fechar o vídeo
  if (!window.CLIP?.on) { if (up) send({ t: 'clipno', k: up }); return; }
  if (up) ups.push(up); if (!saveT) saveT = setTimeout(saveKill, 1200);
}
function saveKill() {
  if (!saveT) return; clearTimeout(saveT); saveT = 0; const to = ups; ups = [];
  mine = CLIP.grab().catch(() => null).then(c => { for (const k of to) if (c) REC.upload(address(), k, c); else send({ t: 'clipno', k }); return c; });
}
function noFilm() { clearTimeout(waitT); asked = 0; if (!film) clipButton(clip ? { text: 'Ver como você caiu' } : null); }
function waitFilm(key, by) { const n = asked = performance.now(); film = null; clearTimeout(waitT); waitT = setTimeout(noFilm, 30000);
  got = m => { if (asked !== n) return; if (!m.ok) return noFilm(); REC.download(address(), key, m).then(c => { if (asked !== n) return; clearTimeout(waitT); asked = 0; if (!c) return noFilm(); film = { ...c, note: 'Gravação real da tela de quem te eliminou: ', name: by }; clipButton({ text: 'Ver como você caiu' }); }); }; }
let got = null;
function enter(entry, opt = null) {
  want = entry; option = opt; clip = film = mine = null; asked = 0; $('pubClip').hidden = true; message('Entrando na arena…'); cards();
  if (porConta && !fila && !real) { if (seated) ask(entry); return; } // sem a conta conferida ainda, a resposta da entrada continua daqui
  if (id) ask(entry); else if (real) return; else send({ t: 'join', name: G.name(), char: G.myChar(), color: G.color() });
}
const on = {
  hello(m) { if (fila && PAY !== !!m.real) { wanted = false; drop(); return message(ERRORS.old_page); } // carteira de verdade só com o servidor dela, e o contrário também
    if (fila && m.survival) loadSurvival().then(drawVideo).catch(() => {}); else svLoad = SV = null; if (fila && m.extraction && m.survival) loadExtraction().then(() => board?.mode === 'extracao' && message(prompt())).catch(() => {}); else xLoad = X = null; v2 = false; server = m.v | 0; honor(m); slides = !!m.slide; heals = m.heals ? { n: m.heals, on: 0, wait: 0 } : null; drawHeals(); if (reported) { send(reported); reported = null; } retry = 0; minOff = null; porConta = !!m.login; if (real) joinReal(); else if (fila && m.login) { if (CT && !m.wallet) { CT.unstrip(); CT = null; dress(); } joinFila(); } else if (fila && (m.wallet || CT)) joinPurse(m); else if (fila) send({ t: 'join', name: G.name(), char: G.myChar(), acct: account(), region: window.NH_CONFIG?.arenaRegiao, was: was() }); else if (m.login) { if (!inGame) message('Escolha uma arena para entrar.'); joinTreino(); } else if (id) send({ t: 'resume', ...id, name: G.name(), char: G.myChar(), color: G.color() }); else message('Escolha uma arena para entrar.');
    send({ t: 'list' }); clearInterval(listT); listT = setInterval(() => { if (!inGame && !document.hidden) send({ t: 'list' }); }, 2000); },
  list(m) { arenas = m.arenas; maps = m.maps || null; niveis = m.levels || null; cards(); },
  // ---- salas automáticas
  cats(m) { if (fila) board.cats(m.cats, X && m.ext); },
  // ---- modo Extração
  ext(m) { X?.news(m); },
  extend(m) { X?.stop(m); },
  extno(m) { if (inGame) X?.denied(m); },
  extracted(m) { // terminou para esta pessoa: não é morte nem vitória. O servidor já gravou e acertou o saldo.
    lasted = survived(); active = null; was(null); balance(m.balance); clip = null; const r = { how: 'extracted', start: m.entry, ...m }; if (!inGame) return svResult(r); ending = true; X?.done(); setTimeout(() => { if (ending) svResult(r); }, 1900);
  },
  wallet(m) { asks.get(m.q)?.ok(m.d); },
  purse(m) { if (PAY) { balance(m.disponivel); return board?.held(m.reservado); } if (!CT) return; purse = true; balance(m.disponivel); CT.purse(m); board?.held(m.reservado); }, // saldo e reservas da carteira de teste, a cada mudança
  queue(m) { if (!fila) return; FQ.closeEntry(); want = null; const first = !board.mine; board.room(m); if (first && !inGame) $('pub').scrollTop = Math.max(0, $('pubRow').offsetTop - 70); if (!inGame) message(FQ.texts.wait()); cards(); },
  moved() { if (fila) G.nhToast(FQ.texts.moved()); },
  unqueued(m) { if (!fila) return; FQ.closeEntry(); want = null; board.room(null); message(m.why === 'changed' && X ? X.texts.changed() : FQ.texts.left()); cards(); },
  match(m) { match = m; if (!fila) return; place = m.arena || 'vale'; if (m.phase === 'running') unhold(); if (m.g) was(m.match); if (m.mode === 'extracao') X?.arm(m, id?.id, send); board.room(null); if (m.phase === 'running') { go?.(); go = null; } },
  prep(m) { if (go) $('loadSub').textContent = FQ.texts.others(m.ready, m.of); },
  last() { if (inGame && SV) G.status(SV.texts.last(), 5500); },
  kit(m) { if (inGame) G.kit(Object.fromEntries(WEAPONS.map((k, i) => [k, m.a[i]])), m.n); inflight = {}; kit = m; }, // munição de quem voltou, contada pelo servidor
  // A partida parou por uma falha do servidor. left: quanto falta para ser cancelada; go: contagem para voltar.
  hold(m) { if (!SV) return void svLoad?.then(() => SV && active !== null && on.hold(m)).catch(() => {}); clearTimeout(lostT); lostAt = 0; if (inGame) SV.wait({ until: performance.now() + (m.go ?? m.left), go: m.go != null }, abandon); else message(SV.texts.holding()); },
  settled(m) { balance(m.balance); if (SV) G.nhToast(SV.texts.settled(m)); }, // valor que entrou no saldo depois que a pessoa já tinha saído da partida
  video(m) { gotVideo(m); },
  cancelled(m) { active = null; match = null; was(null); balance(m.balance); clip = null; if (m.why === 'failure' && SV) return svResult({ how: 'cancelled', ...m }); over(FQ.texts.cancelled(m.why)); },
  joined(m) { seated = true; if (!inGame && m.active != null) place = m.arena || 'vale'; // sem aviso do servidor (modo Real, servidor antigo): Vale Verde
    if (fila) { // a conta de teste mora neste navegador: outra aba assume o mesmo lugar, sem criar outra vaga
      if (CT) purse = true; blocked = m.blocked || null; id = { id: m.id }; if (m.key) account({ id: m.id, key: m.key }); balance(m.balance); active = m.active; track = []; if (want === null || active !== null) board.room(null);
      if (active !== null) { if (inGame) { clearTimeout(lostT); lostAt = 0; G.status('Conexão restabelecida', 1500); } else message(FQ.texts.playing()); cards(); return; }
      if (inGame) finish(); if (m.missed && svLoad) { was(null); svLoad.then(() => missed(m)).catch(() => {}); cards(); return; }
      message(m.missed === 'eliminated_while_disconnected' ? 'Você foi eliminado enquanto estava desconectado.' : m.missed ? 'A rodada terminou enquanto você estava desconectado.' : blocked ? REAL_ERRORS[blocked] : prompt()); cards(); if (want !== null) ask(want); return;
    }
    if (real) { // a conta é o que vale: o servidor já devolve o lugar de quem caiu da conexão
      id = { id: m.id }; blocked = m.blocked || null; balance(m.balance); active = m.active; track = [];
      if (active !== null) { if (inGame) G.status('Conexão restabelecida', 1500); else message('Você ainda está em uma partida.'); cards(); return; }
      if (inGame) over('A rodada terminou enquanto você estava desconectado.'); else if (points < 10 && !blocked && !$('pubResult')) return store(10 - points); else message(blocked === 'guest' ? REAL_ERRORS.guest : 'Escolha uma arena para entrar.');
      cards(); if (want !== null) ask(want); return;
    }
    id = { id: m.id, token: m.token }; keep(); balance(m.balance); if (inGame || active !== null) { active = null; over('O servidor reiniciou e a partida terminou.'); } if (want !== null) ask(want); },
  resumed(m) {
    seated = true; if (m.active !== null) want = null; id = { id: m.id, token: m.token }; keep(); balance(m.balance); active = m.active; track = []; if (active !== null) place = m.arena || 'vale';
    if (active !== null) { if (inGame) G.status('Conexão restabelecida', 1500); else message('Você ainda está em uma partida.'); cards(); return; }
    if (inGame) finish(); message(m.missed === 'eliminated_while_disconnected' ? 'Você foi eliminado enquanto estava desconectado.' : m.missed ? 'A rodada terminou enquanto você estava desconectado.' : 'Escolha uma arena para entrar.');
    cards(); if (want !== null) ask(want);
  },
  heals(m) { if (!heals) return; heals.n = m.n; heals.wait = performance.now() + (m.wait || 0); drawHeals(); },
  heal(m) { if (!inGame) return; if (window.ARENA?.on) ARENA.heal(m.i, true); if (m.i !== id.id || !heals) return; heals.n--; heals.on = performance.now() + m.ms; healSound(true); $('game').classList.add('healing'); drawHeals(); },
  healend(m) { if (!inGame) return; if (window.ARENA?.on) ARENA.heal(m.i, false, m.ok); if (m.i !== id.id || !heals) return; heals.on = 0; $('game').classList.remove('healing'); if (m.ok) healSound(false); if (!ending) G.status(m.ok ? 'Vida recuperada' : 'Recarga de vida interrompida', 1300); drawHeals(); },
  boxes(m) { v2 = true; boxes = new Map(m.b.map(b => [b[0], b])); if (inGame) showBoxes(); },
  box(m) { boxes.set(m.b[0], m.b); if (!inGame) return; showBoxes(); if (window.ARENA?.on && Math.hypot(m.b[1] - ARENA.me.x, m.b[2] - ARENA.me.z) < 40) G.feed('Caixa de munição no chão — vá até ela!'); },
  unbox(m) { boxes.delete(m.id); if (window.ARENA?.on) ARENA.removeLoot(m.id, !!m.by); },
  loot(m) { if (inGame) { G.loot(Object.fromEntries(WEAPONS.map((k, i) => [k, m.mags[i]]))); if (m.n != null) G.nades(m.n); } },
  nade(m) { if (window.ARENA?.on) ARENA.onNet({ t: 'n', i: m.i, o: m.o, v: m.v, f: 2000 }); },
  nades(m) { if (inGame) G.nades(m.n); },
  fell(m) { const v = inGame && G.room.players.find(p => p.id === m.id); if (v) fall(v); },
  blast(m) { if (inGame) for (const h of m.hits) { G.confirm(false, h.kill, h.dmg); G.groan(G.room.players.find(p => p.id === h.id), h.kill); } },
  entered(m) {
    FQ?.closeEntry(); place = m.arena || 'vale';
    if (fila) { const again = active !== null; active = m.entry; if (inGame) { if (go) send({ t: 'ready' }); return; } if (again && (match?.phase === 'running' || match?.phase === 'held')) { balance(m.balance); cards(); return; } }
    active = entryNow = m.entry; want = null; balance(m.balance); q = 0; track = []; latest = null; COIN.clear(); names.clear(); pots.clear(); boxes.clear(); if (wanted) begin(m); },
  roster(m) { roster = new Map(m.p.map(([i, name, char, npc, color]) => [i, { name, char, npc: !!npc, color: /^#[0-9a-f]{6}$/i.test(color) ? color : null }])); for (const [i, r] of roster) names.set(r.name, i); if (inGame) players(); },
  field(m) { field = m; if (H && inGame) H.setField(m); },
  rescue(m) { H?.rescued(m.ms); if (inGame) G.status('Você ficou preso e voltou para um lugar livre', 1600); },
  state(m) { state(m); },
  shot(m) {
    if (!inGame) return; const P = G.room.players.find(p => p.id === m.i);
    if (m.dead) { const v = G.room.players.find(p => p.id === m.dead); if (v) fall(v); }
    if (P && window.ARENA?.on) ARENA.onNet({ t: 'f', i: m.i, w: WEAPONS[m.w], o: m.o, e: m.e, n: null });
  },
  fired(m) { ammo(m); if (m.hit && inGame) { G.confirm(m.hit.head, m.hit.kill, m.hit.dmg); if (m.hit.kill) { const v = G.room.players.find(p => p.id === m.hit.id); if (v) fall(v); } else G.groan(G.room.players.find(p => p.id === m.hit.id)); } },
  miss(m) { ammo(m); },
  hurt(m) { if (inGame) G.hp(m.hp, m.by); },
  clip(m) { got?.(m); },
  kill(m) { if (!inGame) return; COIN.gain(m.acquired, window.ARENA?.on ? ARENA.posOf(names.get(m.name)) : null); if (SV) { keepKill(m.up); if (!v2) G.loot(Object.fromEntries(WEAPONS.map(k => [k, 1]))); return G.feed(SV.texts.kill(`<span class="nm">${G.esc(m.name)}</span>`, m.acquired, m.pot), 'kill'); } keepKill(m.up); if (m.last) G.status('Você foi o último em pé! A rodada termina em instantes.', 5500); if (!v2) G.loot(Object.fromEntries(WEAPONS.map(k => [k, 1]))); G.feed('Você eliminou ' + `<span class="nm">${G.esc(m.name)}</span>` + ` · <b class="cash">+${COIN.money(m.acquired)}</b>`, 'kill'); },
  feed(m) { if (inGame && m.by) G.feed(`<span class="nm">${G.esc(m.by)}</span> derrubou <span class="nm">${G.esc(m.victim)}</span>`, 'kill'); },
  out(m) {
    lasted = survived();
    active = null; balance(m.balance); clip = m.clip; byNpc = !!m.npc; if (byNpc) m.by += ' (NPC)'; if (SV) { was(null); tie = null; for (const k of m.up || []) keepKill(k); const r = { how: m.draw ? 'draw' : 'out', ...m, ...(m.draw ? { result: m.draw, start: m.entry, later: true } : {}), clip: clip && { text: 'Ver como você caiu' } }; if (!inGame) return svResult(r); ending = true; G.down(m.by); setTimeout(() => { if (ending) svResult(tie ? { ...r, ...tie, how: 'draw', later: false } : r); }, 2000); return; } if (!inGame) return over('Você foi eliminado.');
    const lost = { kind: 'lose', prize: m.lost ?? entryNow, entry: m.entry, kills: m.kills, by: m.by, nade: m.nade }; if (m.rec) waitFilm(m.rec, m.by);
    ending = true; G.down(m.by); setTimeout(() => { if (ending) result({ ...lost, clip: asked ? { text: 'Recebendo a gravação…', wait: true } : film || clip ? { text: 'Ver como você caiu' } : null }); }, 2000);
  },
  end(m) { lasted = survived(); active = null; if (SV && m.cause === 'draw' && m.status === 'final') { balance(m.balance); tie = m; if (!ending) svResult({ ...m, how: 'draw' }); return; } if (inGame && H && field) { H.celebrate(); const go = on.closeEnd; clearTimeout(endT); endT = setTimeout(() => go(m), 1500); return; } on.closeEnd(m); },
  closeEnd(m) { balance(m.balance); clip = null; if (SV && m.cause) { was(null); return svResult({ how: m.status === 'review' ? 'review' : m.cause, ...m }); } if (inGame) { saveKill(); const p = mine; result({ kind: m.received > entryNow ? 'win' : 'safe', prize: m.received, entry: m.entry, kills: m.kills, fee: m.fee, last: m.last, clip: p && { text: 'Preparando a gravação…', wait: true } });
    p?.then(c => { if (mine !== p) return; if (c) film = { ...c, note: 'Gravação real da sua tela na última eliminação.' }; clipButton(c && { text: 'Ver sua eliminação' }); }); return; }
    over(`Rodada encerrada. Você recebeu ${pts(m.received)} ${unit()}` + (m.fee ? `, já com a taxa de 20% sobre o ganho.` : '.')); },
  settling() { if (inGame) G.status('Rodada encerrada. Conferindo os valores…', 6000); },
  refund(m) { field = null; active = null; balance(m.balance); clip = null; hideResult(); over(m.pending ? 'A rodada foi interrompida. Sua entrada volta para a carteira em alguns minutos.' : 'A rodada foi interrompida e sua entrada voltou para a carteira.'); },
  left(m) { field = null; active = null; was(null); balance(m.balance); clip = null; over('Você saiu e recebeu sua entrada de volta.'); },
  error(m) {
    FQ?.closeEntry();
    if (CT && m.error === 'wallet') { CT.account(true).then(() => ws?.close()).catch(() => message(CT.texts.off())); return; }
    if (fila && m.error !== 'must_stay') { want = null; if (m.error === 'elsewhere') { wanted = false; active = null; board.room(null); if (inGame) finish(); drop(); message(REAL_ERRORS.elsewhere); } else { if (m.error === 'login') { wanted = false; if (inGame) finish(); drop(); } if (PAY && REAL_ERRORS[m.error] && !['login', 'nick'].includes(m.error)) fail(m.error, m.entry); else message(m.error === 'login' ? FQ.texts.login() : m.error === 'nick' ? REAL_ERRORS.nick : m.error === 'closed' ? FQ.texts.closed() : option && X?.texts[m.error]?.() || ERRORS[m.error] || ERRORS.invalid); } cards(); return; }
    if (real && m.error !== 'must_stay') { want = null; if (m.balance != null) balance(m.balance); if (m.error === 'elsewhere') { wanted = false; active = null; if (inGame) finish(); drop(); } fail(m.error); cards(); return; }
    if (['elsewhere', 'login', 'nick'].includes(m.error)) { // Treino Online: a conta está em uso em outro aparelho, ou precisa entrar de novo
      want = null; wanted = false; active = null; finish(); drop(); arenas = []; cards(); $('pubNote').hidden = true;
      if (m.error !== 'elsewhere') return message(m.error === 'login' ? 'Entre na sua conta de novo para jogar.' : REAL_ERRORS.nick);
      message(REAL_ERRORS.elsewhere); return G.nhModal('Conta em uso em outro aparelho', 'Cada conta joga em um aparelho por vez. Se continuar aqui, o outro aparelho sai da partida e você assume o mesmo personagem.', 'Jogar neste aparelho', () => { hideResult(); open(); });
    }
    if (m.error === 'unknown_session') { id = null; keep(); active = null; if (inGame) over('O servidor reiniciou e a partida terminou.'); else message('Escolha uma arena para entrar.'); if (want !== null) enter(want); else cards(); return; }
    if (m.error === 'must_stay' && X && match?.mode === 'extracao') return G.nhModal(X.texts.quitTitle(), X.texts.quitText(), X.texts.quit(), abandon);
    if (m.error === 'must_stay') return G.nhModal('Sair no meio da rodada?', 'Você já eliminou alguém, então seu personagem fica parado na arena até o fim da rodada e pode ser eliminado. Dá para voltar enquanto ela não acabar.', 'Sair mesmo assim', abandon);
    want = null; message(ERRORS[m.error] || ERRORS.invalid); cards();
  },
};
// Fim da partida com sobrevivência. Buscar outra partida sempre passa pela confirmação: ninguém é reinscrito sozinho.
let kit = null;
let tie = null; // empate dos dois últimos: o servidor confirma logo depois da queda
let lasted = null; const survived = () => H && field && inGame ? Math.max(0, Math.min(field.ms, H.info.now - field.at)) : null; // pelo relógio do servidor
function svResult(r) { const same = match && (!r.match || match.match === r.match), pilot = r.how === 'extracted' || same && match.mode === 'extracao', spot = placeOf(r.arena || (same ? match.arena || 'vale' : place)).name, where = same ? `${spot} · ${FQ.title(match)}` : spot, time = r.how === 'cancelled' ? null : lasted; lasted = null; finish(); if (pilot) board.pick('extracao'); message(prompt()); cards(); shown = r.match || null; const own = r.how === 'last' || r.how === 'time' || r.how === 'extracted' ? mine : null; SV.result({ balance: points, place: where, time, ...r }, { again: () => { if (!pilot) return confirmEntry(r.entry); hideResult(); film = null; send({ t: 'list' }); }, history: PAY ? () => { close(); G.openWallet(); } : CT && (() => CT.open('extrato', { back: () => G.show('pub') })), close: () => { hideResult(); close(); }, clip: () => { quiet(); if (clip) import('./public-replay.js?v=7').then(m => m.showReplay(clip, false, H, SV?.texts.replay())).catch(() => message('Não consegui abrir o replay.')); }, video: () => { quiet(); const f = own ? film : films.get(shown); if (f) REC.play(f); } }, G.sfx, G.myFile());
  if (own) { SV.videoButton('making'); own.then(c => { if (mine !== own || shown !== r.match) return; if (c) film = { ...c, save: SV.texts.save(), note: SV.texts.mine() }; SV.videoButton(c ? 'mine' : null); }); } else if (r.how === 'out' || r.how === 'draw') SV.videoButton(films.has(shown) ? 'ready' : none.has(shown) ? 'none' : r.how === 'draw' && !r.later ? 'coming' : 'wait'); else SV.videoButton(null); }
// ---- vídeo de quem eliminou: o servidor só libera depois que a partida termina. Fica nesta página até ela ser fechada.
let shown = null, coming = new Map(); const films = new Map(), none = new Set(), lastFilm = () => [...films.values()].at(-1);
function gotVideo(m) { if (m.none) { if (!films.has(m.match)) { none.add(m.match); if (shown === m.match) SV?.videoButton('none'); } return; } none.delete(m.match); if (films.has(m.match)) return; coming.set(m.match, m); getVideos(); }
function getVideos() { // baixa fora do combate, para não pesar na partida
  if (inGame) return; for (const [k, m] of coming) { coming.delete(k); if (shown === k) SV?.videoButton('coming'); REC.download(address(), m.k, m).then(c => { if (!c) { if (shown === k) SV?.videoButton('none'); return; } films.set(k, { ...c, name: m.by, save: SV?.texts.save() || 'Salvar no celular', note: SV?.texts.theirs() || '' }); if (films.size > 3) films.delete(films.keys().next().value); if (shown === k) SV?.videoButton('ready'); drawVideo(); }); }
}
function drawVideo() { const b = $('pubVideo'); if (b) { b.hidden = !films.size; b.textContent = SV?.texts.video() || 'Ver vídeo'; } }
// ---- espera pelo servidor
let lostAt = 0, lostT = 0; const LOST = 600_000;
function lostLine() { // sem resposta: pode ser o servidor ou a internet deste aparelho; a tela só diz o que se sabe
  lostAt ||= performance.now(); clearTimeout(lostT); const passed = performance.now() - lostAt;
  if (passed >= LOST) { lostAt = 0; const t = SV.texts.gone(); active = null; return over(t); }
  lostT = setTimeout(() => { if (!inGame || !SV || ending || !lostAt) return; if (performance.now() - lostAt >= LOST) return lostLine(); SV.wait({ until: lostAt + LOST, lost: true }, abandon); lostT = setTimeout(lostLine, Math.max(0, lostAt + LOST - performance.now())); }, passed > 2500 ? 0 : 2500);
}
function unhold() { clearTimeout(lostT); lostAt = 0; SV?.wait(null); }
function missed(m) { // o que aconteceu enquanto a conexão estava fora
  const i = m.info; if (!i) return message(m.missed === 'cancelled' ? SV.texts.cancelled() : 'A rodada terminou enquanto você estava desconectado.');
  svResult({ ...i, how: m.missed === 'extracted' ? 'extracted' : m.missed === 'eliminated_while_disconnected' ? 'out' : m.missed === 'cancelled' ? 'cancelled' : i.status === 'review' ? 'review' : i.cause });
}
function over(text) { finish(); $('pubClip').hidden = !clip; message(text); cards(); }
let endT = 0;
// Servidor com o mapa novo: baixa os arquivos dele. O mapa antigo continua valendo para o servidor antigo.
let honorLoad = null, needMap = false;
function loadHonor() { return honorLoad ||= import('./honor-play.js?v=4').then(h => { H = h; build(); if (!$('pubCfg').querySelector('.honorGfx')) { h.qualityPicker($('pubCfg')); $('pubCfg').prepend($('pubCfg').querySelector('.honorGfx')); } return h; }).catch(e => { honorLoad = null; throw e; }); }
function honor(m) {
  needMap = m.map === 'honra'; if (!needMap) { H = null; return; }
  loadHonor().then(h => { if (!needMap) return; H = h; if (m.dev && !/^(www\.)?neewhonor\.com$/.test(location.hostname)) import('./honor-dev.js').then(d => d.panel({ send, H, G, enter })).catch(() => {}); }).catch(() => {});
}
// Só entra com o mapa certo carregado: sem ele, a tela mostraria paredes que não existem no servidor.
async function ask(entry) {
  if (needMap) try { H = await loadHonor(); await H.fetchPlace(fila ? option?.arena || board.arena(entry) : chosen()); if (svLoad) await svLoad; } catch (e) { if (want === entry) { want = null; message('Não consegui baixar o mapa. Confira sua internet e tente de novo.'); cards(); } return; }
  if (want === entry && option) return send({ t: 'enter', entry, cat: option.cat, rev: option.rev, arena: option.arena, map: 'honra', sv: 1, maps: 1 });
  if (want === entry) send({ t: 'enter', entry, map: 'honra', sv: 1, maps: 1, arena: choice() && chosen() !== 'vale' ? chosen() : undefined, level: nivel() !== 'moderado' ? nivel() : undefined }); // maps: esta página sabe desenhar os três mapas
}
function finish() { unhold(); X?.finish(); go?.(); go = null; ending = false; $('game').classList.remove('healing'); if (heals) heals.on = 0; kit = null; if (!inGame) return; inGame = false; COIN.clear(); clearTimeout(endT); field = null; H?.finish(); hideMap(); saveKill(); mark(false); G.stop(); G.show('pub'); getVideos(); drawVideo(); }
function abandon() { finish(); close(); }

// ================= Partida =================
function mk(i, r, n) { return { ...G.mkPlayer(i, r.name, r.color || COLORS[n % COLORS.length], r.char), name: r.name, team: i, npc: r.npc, who: real || fila || r.npc ? null : { name: r.name, color: r.color || '#f2f2f2' } }; }
function players() { // junta quem está na arena com quem acabou de cair (a queda ainda aparece por 3 s)
  const old = new Map(G.room.players.map(p => [p.id, p])), now = performance.now(), out = []; let n = 0;
  for (const [i, r] of roster) { const p = old.get(i); n++; out.push(p && p.alive ? p : mk(i, r, n)); }
  for (const p of old.values()) if (!roster.has(p.id) && p.id !== id.id && !p.alive && now - p.fellAt < 3000) out.push(p);
  G.room.players = out; G.drawAlive();
}
function fall(p) { if (!p.alive || p.id === id.id) return; G.groan(p, true); p.alive = false; p.hp = 0; p.fellAt = performance.now(); setTimeout(() => { if (inGame) players(); }, 3100); }
async function begin(at) {
  if (active === null || inGame) return; if (honorLoad) await honorLoad.catch(() => {}); if (active === null || inGame) return; hideResult(); inGame = true; ending = false; inflight = {}; stage = 'load'; mark(true); $('pubNote').hidden = true; $('pubHud').textContent = ''; $('pubHud').classList.remove('notr'); $('game').classList.toggle('sv', !!SV); const back = kit;
  if (!roster.has(id.id)) roster.set(id.id, { name: G.name(), char: G.myChar() });
  let n = 0; const room = { code: '', world: 'arena', map: H ? 'honra' : 'vale', mode: 'ffa', time: 600, state: 'playing', endAt: Date.now() + 600000, players: [...roster].map(([i, r]) => mk(i, r, n++)) };
  $('game').classList.toggle('nonade', server < 3); $('game').classList.toggle('canheal', !!heals); drawHeals();
  const started = G.start(id.id, room, link); if (fila && match) loadingText(); started.then(() => { if (!inGame || !window.ARENA?.on) return; stage = 'play'; if (kit || back) on.kit(kit || back); showBoxes(); if (match?.mode === 'extracao') X?.begin(); if (H) { H.begin(); H.setField(field); } else showMap(); if (at) ARENA.place(at.x, at.y || 0, at.z, at.yaw); track = []; if (latest) { const m = latest.p.find(p => p[0] === id.id); if (m) ARENA.place(m[1], m[2], m[3], at ? at.yaw : m[4]); G.hp(latest.hp); }
    G.feed('Todos contra todos: ande com o dedo esquerdo, mire com o direito'); });
}
// ================= Recarga de vida =================
// O servidor decide tudo: quantas restam, quanto a vida sobe e quando para. Aqui ficam o botão, o som e o brilho na tela.
$('bHeal').addEventListener('pointerdown', e => { e.preventDefault(); heal(); });
addEventListener('keydown', e => { if (inGame && !e.repeat && (e.key === 'h' || e.key === 'H') && !document.querySelector('dialog[open]')) heal(); });
function heal() {
  if (!inGame || ending || !heals || !window.ARENA?.on || heals.on || !latest) return; const wait = heals.wait - performance.now();
  if (heals.n < 1) return G.status('Sem recargas de vida', 1000); if (latest.hp >= 100) return G.status('Sua vida está cheia', 1000);
  if (wait > 0) return G.status(`Próxima recarga de vida em ${Math.ceil(wait / 1000)} s`, 1000); send({ t: 'heal' });
}
function drawHeals() {
  clearTimeout(healT); const b = $('bHeal'); if (!b) return; if (!heals) { $('game').classList.remove('canheal'); return; }
  const wait = Math.ceil((heals.wait - performance.now()) / 1000), busy = heals.on > performance.now(); $('healN').textContent = heals.n && wait > 0 && !busy ? wait + ' s' : heals.n;
  b.classList.toggle('on', busy); b.classList.toggle('off', !busy && (heals.n < 1 || wait > 0)); if (wait > 0) healT = setTimeout(drawHeals, 250);
}
function healSound(begin) { // acorde suave que sobe durante a magia
  const s = G.sfx(); if (!s) return; const { ac, bus } = s, t = ac.currentTime;
  (begin ? [523, 659, 784, 1047, 1319, 1568] : [1047, 1568, 2093]).forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(), at = t + i * (begin ? .42 : .07); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.09, at + .03); g.gain.exponentialRampToValueAtTime(.001, at + 1.1); o.connect(g).connect(bus); o.start(at); o.stop(at + 1.15); });
}
function showBoxes() { if (window.ARENA?.on) for (const [i, x, z, y] of boxes.values()) ARENA.addLoot(i, x, z, y); }
function state(m) {
  latest = m; if (m.q > q) q = m.q; if (!inGame) return; if (SV && !ending) SV.wait(null);
  // relógio: menor atraso visto há pouco tempo = chegada sem oscilação da rede
  const now = performance.now(), off = now - m.n; minOff = minOff === null ? off : Math.min(off, minOff + (now - offAt) * .01); offAt = now; H?.setClock(minOff);
  if (m.left != null) G.room.endAt = Date.now() + m.left;
  if (!ending) X?.state(m); pots = new Map(m.v); if (!ending) G.hp(m.hp);
  const sum = COIN.money(COIN.total(m.pot)); if (SV && m.k != null) SV.hud(m, sum); else { const t = window.NHI18N?.tr || (s => s), nc = real || fila; NHUD.points($('pubHud'), { value: sum, unit: '', label: 'TOP ' + Math.max(1, m.top.length), list: m.top.map(pts).join(' / '), say: t(nc ? 'Em jogo' : 'Seus pontos') + (fila ? ` (${unit()})` : '') }); }
  if (!window.ARENA?.on) return;
  if (real) { const seen = new Set(m.p.map(p => p[0])); for (const i of roster.keys()) if (!seen.has(i) && i !== id.id) ARENA.onNet({ t: 's', i, gone: true }); }
  (H || { drawMap }).drawMap(ARENA.me, m.p.filter(p => pots.has(p[0])).map(p => [p[1], p[3]]), [...boxes.values()].map(b => [b[1], b[2]]));
  for (const p of m.p) if (p[0] === id.id) { if (!ending) reconcile(p, m.q); } else ARENA.onNet({ t: 's', i: p[0], p: [p[1], p[3]], v: p[2], y: p[4], q: p[5], s: p[6], w: p[7], at: m.n + minOff });
}
// Compara onde o servidor me vê com onde eu estava quando mandei aquele comando e corrige aos poucos.
function reconcile(p, seq) {
  const i = track.findIndex(t => t.q === seq); if (i < 0) return; track.splice(0, i);
  const a = track[0], b = track[1] || ARENA.me, dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz, k = L ? Math.max(0, Math.min(1, ((p[1] - a.x) * dx + (p[3] - a.z) * dz) / L)) : 0;
  const ex = p[1] - (a.x + dx * k), ez = p[3] - (a.z + dz * k), e = Math.hypot(ex, ez);
  if (e > 2.5) { ARENA.place(p[1], p[2], p[3]); track = []; return; }
  if (e < .06) return;
  ARENA.nudge(ex * .15, ez * .15); for (const t of track) { t.x += ex * .15; t.z += ez * .15; }
}
function ammo(m) { const k = WEAPONS[m.w]; inflight[k] = Math.max(0, (inflight[k] || 0) - 1); if (inGame) G.ammo(k, m.ammo - inflight[k]); }

const loadingText = () => { $('loadTxt').textContent = `${FQ.title(match)} · ${FQ.texts.preparing()}`; $('loadSub').textContent = FQ.profile(match); };
const link = {
  delay: DELAY, get record() { return canRecord() ? { side: 640, fps: 20, bps: 800000 } : null; }, // gravação leve, para não pesar no celular
  // Só nas salas automáticas: avisa que o mapa carregou e espera o servidor começar para todos ao mesmo tempo.
  ready() { if (!fila || !inGame) return; send({ t: 'ready' }); if (match?.phase !== 'preparing') return; $('loadSub').textContent = FQ.texts.others(1, match.players); return new Promise(ok => { go = ok; }); },
  slow() { if (window.CLIP?.on) CLIP.stop(true); }, // sem folga: a gravação para e o replay vira reconstrução
  pace(p) { send({ t: 'pace', ...p, os, lite: lite(), rec: !!window.CLIP?.on }); },
  get lite() { return lite(); }, get canRun() { return v2; }, get canSlide() { return slides; }, get canNade() { return server >= 3; }, get canHeal() { return !!heals; },
  nade(a, p, o, m) { send({ t: 'nade', a, p, o, m }); },
  lost() { if (!inGame || leaving) return; leaving = true; stage = stage || 'play'; mark(true); clearInterval(beat); try { sessionStorage.setItem('nh_pub_gpu', '1'); } catch (e) {} location.reload(); }, // o celular derrubou o 3D: abre de novo mais leve
  async prepare() { const [maps, vale] = await Promise.all([import('./maps.js?v=14'), import('./public-map.js?v=3')]); maps.MAPS.vale = vale.PUBLIC_MAP; if (H) await H.prepare(maps.MAPS, k => { if ($('loadSub')) $('loadSub').textContent = (fila && match ? FQ.profile(match) + ' · ' : '') + Math.round(k * 100) + '%'; }, place); },
  push(me, h, dt) { if (!ending) H?.link.push(me, h, dt); }, frame(dt, cam) { H?.info.view?.(cam, dt); H?.link.frame(dt, cam); X?.frame(H?.info.scene?.scene); },
  input(c, me) {
    const now = performance.now(); if (ending || now - lastInput < 50 || ws?.readyState !== 1) return; lastInput = now;
    const r = (v, n) => Math.round(v * n) / n; send({ t: 'input', q: ++q, x: r(c.x, 100), y: r(c.y, 100), a: r(c.a, 1000), p: r(c.p, 1000), s: c.s, i: c.i, r: c.r || undefined, w: c.w, j: jumped || undefined }); jumped = false;
    track.push({ q, x: me.x, z: me.z }); if (track.length > 100) track.shift();
  },
  get tips() { return { pub: true, nade: server >= 3, heal: !!heals, field: !!H, one: !!SV, ext: match?.mode === 'extracao' ? match.rules?.ms : 0 }; }, // o que as dicas do carregamento podem citar
  jump() { jumped = true; },
  fire(w, a, p, o, seen) { inflight[w] = (inflight[w] || 0) + 1; send({ t: 'fire', w: WEAPONS.indexOf(w), a, p, o, at: minOff === null ? undefined : seen - minOff }); },
  reload(w) { send({ t: 'reload', w: WEAPONS.indexOf(w) }); },
  // valor em jogo sobre a cabeça: só de quem o servidor diz que está à vista
  tag(tag, i) {
    const v = pots.get(i); if (v === undefined) return false; COIN.tag(tag, v, G.room.players.find(p => p.id === i)?.who); return true; // no treino, o jogador de verdade leva também o nome
  },
  leave() { // devolve true quando a saída é tratada aqui
    if (!inGame) return false;
    if (ending) return true; if (ws?.readyState === 1 && active !== null) { $('pausem').classList.remove('on'); send({ t: 'leave' }); } else abandon();
    return true;
  },
};
