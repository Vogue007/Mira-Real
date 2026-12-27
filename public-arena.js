// Arena pública (Desafio modo Treino): até 70 pessoas e 30 NPCs no mapa Vale Verde. O servidor (wss) decide movimento, acertos e pontos.
// Os pontos são de demonstração: não são NeewCoins e não passam pela carteira.
// O acesso ao jogo é por window.NHG (index.html); ARENA chama o objeto "link" durante a partida.
const G = window.NHG, $ = id => document.getElementById(id);
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const SERVER = local && new URLSearchParams(location.search).get('arena') || 'wss://arena.neewhonor.com/oficial-ws';
const WEAPONS = ['pistol', 'rifle', 'sniper', 'mpistol', 'smg', 'carbine']; // mesma ordem do arena.js e do servidor
const COLORS = ['#e53935', '#1e63e5', '#2fa84f', '#f5d000', '#ff7a00', '#8e3bd1', '#f2f2f2'];
// Desafio modo Real: mesma arena, valendo NC. O endereço do servidor vem do config.js e só existe na homologação.
let real = false; const REAL_SERVER = window.NH_CONFIG?.arenaReal || null, W = () => window.NHW;
const unit = () => real ? 'NC' : 'pontos', address = () => real ? REAL_SERVER : SERVER;
const DELAY = 150, KEY = 'nh_pub';
const pts = n => Number(n).toLocaleString(window.NHI18N?.locale || 'pt-BR', { maximumFractionDigits: 2 });
const ERRORS = { full: 'Essa arena está cheia. Escolha outra.', ending: 'Essa rodada está terminando. Tente de novo em alguns segundos.', no_points: 'Seus pontos de demonstração não bastam para essa entrada.', busy: 'O servidor está cheio agora. Tente de novo daqui a pouco.', invalid: 'Não consegui entrar. Tente de novo.' };
const REAL_ERRORS = { no_points: 'Seu saldo em NC não basta para esse desafio.', country: 'O Desafio modo Real ainda não está liberado no seu país.', bonus: 'Moedas de bônus não entram no Desafio modo Real. Use NC comprados ou ganhos.', kyc: 'Para desafios valendo NC, verifique sua conta (18+) na carteira.', paused: 'Sua conta está em pausa. Você pode voltar quando a pausa terminar.', closed: 'O Desafio modo Real está fechado agora.', login: 'Entre na sua conta de novo para jogar valendo NC.', nick: 'Escolha um apelido no seu perfil antes de entrar.', elsewhere: 'Sua conta abriu o jogo em outro aparelho.', busy: 'Não consegui confirmar com a carteira. Se algo foi descontado, volta sozinho em alguns minutos.', already_in: 'Você já está em um desafio.' };

let ws = null, wanted = false, retry = 0, retryT = 0, listT = 0;
let id = null, want = null, active = null, inGame = false, ending = false, clip = null, arenas = [];
import { showResult, hideResult, clipButton, quiet } from './public-result.js?v=4';
import * as REC from './public-clip.js?v=1';
import { showMap, hideMap, drawMap } from './public-minimap.js?v=2';
let byNpc = false; // quem eliminou foi um NPC: não existe tela para gravar
let server = 0, points = null, entryNow = 0; // server >= 3: granada e números da rodada
let v2 = false; // servidor com corrida e caixa de munição (avisa mandando 'boxes' na entrada)
let boxes = new Map(), stage = '', beat = 0, leaving = false, reported = null;
let q = 0, lastInput = 0, jumped = false, track = [], minOff = null, offAt = 0, latest = null, pots = new Map(), roster = new Map(), inflight = {};
try { id = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) {}
function keep() { try { id ? sessionStorage.setItem(KEY, JSON.stringify(id)) : sessionStorage.removeItem(KEY); } catch (e) {} }
// Marca de partida em andamento. Se a página abrir de novo e ela ainda estiver lá, o jogo fechou sozinho.
const RUN = 'nh_pub_run', os = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /android/i.test(navigator.userAgent) ? 'android' : 'other';
function mark(on) { clearInterval(beat); const put = () => { try { on ? localStorage.setItem(RUN, JSON.stringify({ at: Date.now(), id: real ? null : id, stage, real: real || undefined })) : localStorage.removeItem(RUN); } catch (e) {} }; put(); if (on) beat = setInterval(put, 2000); }
addEventListener('pagehide', () => { if (!leaving) mark(false); });
document.addEventListener('visibilitychange', () => { if (inGame && !leaving) mark(!document.hidden); });
const lite = () => window.NH_LITE | 0;
export function recover(old, ev = 'crash') { // chamado pela página quando a partida anterior fechou sozinha
  if (!id && old.id) { id = old.id; keep(); } reported = { t: 'diag', ev, os, stage: old.stage, lite: lite(), mem: navigator.deviceMemory || 0 };
  open(old.real === true); $('pubNote').hidden = false;
}
const send = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };

// ================= Tela =================
function build() {
  if ($('pub')) return;
  const s = document.createElement('section'); s.className = 'screen nh'; s.id = 'pub';
  s.innerHTML = `<main><header><div class="marca"><img src="assets/logo.png" alt=""><b>NEEW<span>HONOR</span></b></div><button type="button" class="ajuda" id="pubBack" aria-label="Voltar"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg></button></header><div class="pg">
<h1 id="pubT">Desafio modo Treino</h1>
<p id="pubP">Treine no Vale Verde em rodadas de 10 minutos. Quem elimina fica com os pontos do adversário.</p>
<p id="pubNpc" hidden>Junto com os jogadores há 30 NPCs, adversários controlados pelo computador, que caçam quem está jogando.</p>
<div class="ficha pubBal"><p id="pubBalP">Pontos de demonstração: não valem dinheiro e não saem da sua carteira.</p><strong id="pubPts">10.000</strong></div>
<p id="pubNote" hidden>O jogo fechou sozinho neste celular. Deixei o gráfico mais leve para a arena abrir.</p>
<p id="pubMsg" role="status">Conectando…</p>
<button type="button" id="pubResume" class="gold" hidden>Voltar para a partida</button>
<button type="button" id="pubClip" hidden>Ver como você caiu</button>
<div id="pubCards"></div></div></main>`;
  document.body.insertBefore(s, $('game'));
  $('pubBack').onclick = close; $('pubResume').onclick = () => begin(); $('pubClip').onclick = () => clip && import('./public-replay.js?v=4').then(m => m.showReplay(clip, byNpc)).catch(() => message('Não consegui abrir o replay.'));
  $('pubCards').onclick = e => { const b = e.target.closest('[data-entry]'); if (b && !b.disabled) confirmEntry(+b.dataset.entry); };
}
function dress() { // textos de cada modo
  $('pubT').textContent = real ? 'Desafio modo Real' : 'Desafio modo Treino';
  $('pubP').textContent = real ? 'Só jogadores de verdade, em rodadas de 10 minutos. Quem elimina fica com o valor do adversário. No fim, a NEEWHONOR fica com 20% do seu ganho.' : 'Treine no Vale Verde em rodadas de 10 minutos. Quem elimina fica com os pontos do adversário.';
  $('pubBalP').textContent = !real ? 'Pontos de demonstração: não valem dinheiro e não saem da sua carteira.' : W()?.info?.real_money ? 'Saldo da sua carteira NeewCoin.' : 'NC de teste: sem valor em dinheiro.';
  $('pubPts').textContent = real ? points == null ? '…' : pts(points) + ' NC' : pts(points ?? 10000);
}
const message = t => { if ($('pubMsg')) $('pubMsg').textContent = t; };
function balance(n) { if (n != null) points = n; if (n != null && $('pubPts')) $('pubPts').textContent = pts(n) + (real ? ' NC' : ''); if (real && W()?.info) { W().info.balance = points; clearTimeout(refT); refT = setTimeout(() => W().refresh(), 1500); } }
let refT = 0;
function cards() {
  const box = $('pubCards'); if (!box) return;
  if (box.children.length !== arenas.length || box.dataset.real !== String(real)) box.innerHTML = arenas.map(a => `<div class="ficha"><b>Entrada: ${a.entry}${real ? ' NC' : ''}</b><p></p><button type="button" data-entry="${a.entry}">Entrar</button></div>`).join('');
  box.dataset.real = real;
  arenas.forEach((a, i) => { const c = box.children[i], b = c.querySelector('button'), full = a.players >= a.capacity;
    c.querySelector('p').textContent = `${a.players} / ${a.capacity} jogadores` + (a.npcs ? ` + ${a.npcs} NPCs` : '') + (a.left != null ? ` · ${Math.ceil(a.left / 60000)} min restantes` : '');
    b.disabled = full || a.expired || want !== null || active !== null; b.textContent = full ? 'Cheia' : a.expired ? 'Encerrando' : 'Entrar'; });
  $('pubNpc').hidden = !arenas.some(a => a.npcs); $('pubResume').hidden = active === null || inGame;
}
export function open(mode) { const next = mode === true && !!REAL_SERVER; if (next !== real) { drop(); id = active = want = points = null; arenas = []; keep(); } real = next; if (real) { id = null; points = W()?.info ? W().balance() : null; } build(); dress(); wanted = true; clip = null; $('pubClip').hidden = true; G.show('pub'); $('pub').scrollTop = 0; message(ws?.readyState === 1 ? '' : 'Conectando…'); connect(); cards(); }
function close() { hideResult(); wanted = false; want = null; drop(); G.show('menu'); }
function drop() { clearTimeout(retryT); clearInterval(listT); const w = ws; ws = null; w?.close(); }

// ================= Conexão =================
function connect() {
  if (ws || !wanted) return; clearTimeout(retryT);
  const w = ws = new WebSocket(address());
  w.onmessage = e => { if (w !== ws) return; let m; try { m = JSON.parse(e.data); } catch (_) { return; } on[m.t]?.(m); };
  w.onclose = () => { if (w !== ws) return; ws = null; clearInterval(listT); if (!wanted) return;
    if (inGame) G.status('Conexão perdida. Reconectando…', 4000); else message('Conexão perdida. Tentando de novo…');
    retryT = setTimeout(connect, Math.min(8000, 800 * 2 ** retry++)); };
}
// Toda entrada mostra antes quanto sai do saldo.
function confirmEntry(entry) {
  if (real) return confirmReal(entry);
  const have = points ?? 10000; if (have < entry) return message(ERRORS.no_points);
  G.nhModal('Confirmar entrada?', `Vamos descontar ${pts(entry)} pontos do seu saldo de demonstração. Você tem ${pts(have)} e fica com ${pts(have - entry)}. Sua carteira NeewCoin não é usada.`, 'Confirmar e entrar', () => { hideResult(); enter(entry); });
}
function confirmReal(entry) {
  if (points == null) return message('Conectando…'); if (blocked) return fail(blocked); if (points < entry) return fail('no_points', entry);
  G.nhModal('Confirmar entrada?', `Vamos descontar ${pts(entry)} NC da sua carteira. Você tem ${pts(points)} NC e fica com ${pts(points - entry)} NC. Se for eliminado, você perde esse valor. Saindo antes de eliminar alguém, ele volta.`, 'Confirmar e entrar', () => { hideResult(); enter(entry); });
}
let blocked = null;
const store = need => { close(); G.openStore(need); }; // sem NC suficiente: direto para o carrinho da carteira
function fail(code, entry = 10) { // erros que se resolvem na carteira levam até ela
  const text = REAL_ERRORS[code] || ERRORS[code] || ERRORS.invalid; message(text);
  if (code === 'no_points' || code === 'kyc') G.nhModal(code === 'kyc' ? 'Verificação 18+' : 'Saldo insuficiente', text, 'Abrir carteira', () => { if (code === 'no_points') return store(entry - (points || 0)); close(); G.openWallet(); });
}
async function joinReal() {
  const w = ws, auth = await W()?.token?.().catch(() => null); if (w !== ws || !w) return;
  if (!auth) { wanted = false; drop(); return message(REAL_ERRORS.login); } send({ t: 'join', auth, char: G.myChar() });
}
function result(r) { if (real) r.unit = W()?.info?.real_money ? 'NC' : 'NC de teste'; finish(); message('Escolha uma arena para entrar.'); cards();
  showResult({ balance: points, ...r, entry: r.entry ?? (entryNow || 10) }, { again: () => confirmEntry(r.entry || entryNow || 10), close: () => { hideResult(); film = null; }, clip: () => { quiet(); if (film) REC.play(film); else if (clip) import('./public-replay.js?v=4').then(m => m.showReplay(clip, byNpc)).catch(() => message('Não consegui abrir o replay.')); } }, G.sfx, G.myFile()); }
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
function enter(entry) {
  want = entry; clip = film = mine = null; asked = 0; $('pubClip').hidden = true; message('Entrando na arena…'); cards();
  if (id) send({ t: 'enter', entry }); else if (real) return; else send({ t: 'join', name: G.name(), char: G.myChar() });
}
const on = {
  hello(m) { v2 = false; server = m.v | 0; if (reported) { send(reported); reported = null; } retry = 0; minOff = null; if (real) joinReal(); else if (id) send({ t: 'resume', ...id, name: G.name(), char: G.myChar() }); else { message('Escolha uma arena para entrar.'); }
    send({ t: 'list' }); clearInterval(listT); listT = setInterval(() => { if (!inGame && !document.hidden) send({ t: 'list' }); }, 2000); },
  list(m) { arenas = m.arenas; cards(); },
  joined(m) {
    if (real) { // a conta é o que vale: o servidor já devolve o lugar de quem caiu da conexão
      id = { id: m.id }; blocked = m.blocked || null; balance(m.balance); active = m.active; track = [];
      if (active !== null) { if (inGame) G.status('Conexão restabelecida', 1500); else message('Você ainda está em uma partida.'); cards(); return; }
      if (inGame) over('A rodada terminou enquanto você estava desconectado.'); else if (points < 10 && !blocked && !$('pubResult')) return store(10 - points); else message('Escolha uma arena para entrar.');
      cards(); if (want !== null) send({ t: 'enter', entry: want }); return;
    }
    id = { id: m.id, token: m.token }; keep(); balance(m.balance); if (want !== null) send({ t: 'enter', entry: want }); },
  resumed(m) {
    id = { id: m.id, token: m.token }; keep(); balance(m.balance); active = m.active; track = [];
    if (active !== null) { if (inGame) G.status('Conexão restabelecida', 1500); else message('Você ainda está em uma partida.'); cards(); return; }
    if (inGame) finish(); message(m.missed === 'eliminated_while_disconnected' ? 'Você foi eliminado enquanto estava desconectado.' : m.missed ? 'A rodada terminou enquanto você estava desconectado.' : 'Escolha uma arena para entrar.');
    cards(); if (want !== null) send({ t: 'enter', entry: want });
  },
  boxes(m) { v2 = true; boxes = new Map(m.b.map(b => [b[0], b])); if (inGame) showBoxes(); },
  box(m) { boxes.set(m.b[0], m.b); if (!inGame) return; showBoxes(); if (window.ARENA?.on && Math.hypot(m.b[1] - ARENA.me.x, m.b[2] - ARENA.me.z) < 40) G.feed('📦 Caixa de munição no chão — vá até ela!'); },
  unbox(m) { boxes.delete(m.id); if (window.ARENA?.on) ARENA.removeLoot(m.id, !!m.by); },
  loot(m) { if (inGame) { G.loot(Object.fromEntries(WEAPONS.map((k, i) => [k, m.mags[i]]))); if (m.n != null) G.nades(m.n); } },
  nade(m) { if (window.ARENA?.on) ARENA.onNet({ t: 'n', i: m.i, o: m.o, v: m.v, f: 2000 }); },
  nades(m) { if (inGame) G.nades(m.n); },
  fell(m) { const v = inGame && G.room.players.find(p => p.id === m.id); if (v) fall(v); },
  blast(m) { if (inGame) for (const h of m.hits) G.confirm(false, h.kill, h.dmg); },
  entered(m) { active = entryNow = m.entry; want = null; balance(m.balance); q = 0; track = []; latest = null; pots.clear(); boxes.clear(); if (wanted) begin(m); },
  roster(m) { roster = new Map(m.p.map(([i, name, char, npc]) => [i, { name, char, npc: !!npc }])); if (inGame) players(); },
  state(m) { state(m); },
  shot(m) {
    if (!inGame) return; const P = G.room.players.find(p => p.id === m.i);
    if (m.dead) { const v = G.room.players.find(p => p.id === m.dead); if (v) fall(v); }
    if (P && window.ARENA?.on) ARENA.onNet({ t: 'f', i: m.i, w: WEAPONS[m.w], o: m.o, e: m.e, n: null });
  },
  fired(m) { ammo(m); if (m.hit && inGame) { G.confirm(m.hit.head, m.hit.kill, m.hit.dmg); if (m.hit.kill) { const v = G.room.players.find(p => p.id === m.hit.id); if (v) fall(v); } } },
  miss(m) { ammo(m); },
  hurt(m) { if (inGame) G.hp(m.hp, m.by); },
  clip(m) { got?.(m); },
  kill(m) { if (!inGame) return; keepKill(m.up); if (m.last) G.status('Você foi o último em pé! A rodada termina em instantes.', 5500); if (!v2) G.loot(Object.fromEntries(WEAPONS.map(k => [k, 1]))); G.feed('Você eliminou ' + `<span class="nm">${G.esc(m.name)}</span>` + ' · +' + pts(m.acquired) + ' ' + unit(), 'kill'); },
  feed(m) { if (inGame) G.feed(`<span class="nm">${G.esc(m.by)}</span> derrubou <span class="nm">${G.esc(m.victim)}</span>`, 'kill'); },
  out(m) {
    active = null; balance(m.balance); clip = m.clip; byNpc = !!m.npc; if (byNpc) m.by += ' (NPC)'; if (!inGame) return over('Você foi eliminado.');
    const lost = { kind: 'lose', prize: m.lost ?? entryNow, entry: m.entry, kills: m.kills, by: m.by, nade: m.nade }; if (m.rec) waitFilm(m.rec, m.by);
    ending = true; G.down(m.by); setTimeout(() => { if (ending) result({ ...lost, clip: asked ? { text: 'Recebendo a gravação…', wait: true } : film || clip ? { text: 'Ver como você caiu' } : null }); }, 2000);
  },
  end(m) { active = null; balance(m.balance); clip = null; if (inGame) { saveKill(); const p = mine; result({ kind: m.received > entryNow ? 'win' : 'safe', prize: m.received, entry: m.entry, kills: m.kills, fee: m.fee, last: m.last, clip: p && { text: 'Preparando a gravação…', wait: true } });
    p?.then(c => { if (mine !== p) return; if (c) film = { ...c, note: 'Gravação real da sua tela na última eliminação.' }; clipButton(c && { text: 'Ver sua eliminação' }); }); return; }
    over(`Rodada encerrada. Você recebeu ${pts(m.received)} ${unit()}` + (m.fee ? `, já com a taxa de 20% sobre o ganho.` : '.')); },
  settling() { if (inGame) G.status('Rodada encerrada. Conferindo os valores…', 6000); },
  refund(m) { active = null; balance(m.balance); clip = null; hideResult(); over(m.pending ? 'A rodada foi interrompida. Sua entrada volta para a carteira em alguns minutos.' : 'A rodada foi interrompida e sua entrada voltou para a carteira.'); },
  left(m) { active = null; balance(m.balance); clip = null; over('Você saiu e recebeu sua entrada de volta.'); },
  error(m) {
    if (real && m.error !== 'must_stay') { want = null; if (m.balance != null) balance(m.balance); if (m.error === 'elsewhere') { wanted = false; active = null; if (inGame) finish(); drop(); } fail(m.error); cards(); return; }
    if (m.error === 'unknown_session') { id = null; keep(); active = null; if (inGame) over('O servidor reiniciou e a partida terminou.'); else message('Escolha uma arena para entrar.'); if (want !== null) enter(want); else cards(); return; }
    if (m.error === 'must_stay') return G.nhModal('Sair no meio da rodada?', 'Você já eliminou alguém, então seu personagem fica parado na arena até o fim da rodada e pode ser eliminado. Dá para voltar enquanto ela não acabar.', 'Sair mesmo assim', abandon);
    want = null; message(ERRORS[m.error] || ERRORS.invalid); cards();
  },
};
function over(text) { finish(); $('pubClip').hidden = !clip; message(text); cards(); }
function finish() { ending = false; if (!inGame) return; inGame = false; hideMap(); saveKill(); mark(false); G.stop(); G.show('pub'); }
function abandon() { finish(); close(); }

// ================= Partida =================
function mk(i, r, n) { return { ...G.mkPlayer(i, r.name, COLORS[n % COLORS.length], r.char), name: r.name, team: i, npc: r.npc }; }
function players() { // junta quem está na arena com quem acabou de cair (a queda ainda aparece por 3 s)
  const old = new Map(G.room.players.map(p => [p.id, p])), now = performance.now(), out = []; let n = 0;
  for (const [i, r] of roster) { const p = old.get(i); n++; out.push(p && p.alive ? p : mk(i, r, n)); }
  for (const p of old.values()) if (!roster.has(p.id) && p.id !== id.id && !p.alive && now - p.fellAt < 3000) out.push(p);
  G.room.players = out; G.drawAlive();
}
function fall(p) { if (!p.alive || p.id === id.id) return; p.alive = false; p.hp = 0; p.fellAt = performance.now(); setTimeout(() => { if (inGame) players(); }, 3100); }
function begin(at) {
  if (active === null || inGame) return; hideResult(); inGame = true; ending = false; inflight = {}; stage = 'load'; mark(true); $('pubNote').hidden = true; $('pubHud').textContent = '';
  if (!roster.has(id.id)) roster.set(id.id, { name: G.name(), char: G.myChar() });
  let n = 0; const room = { code: '', world: 'arena', map: 'vale', mode: 'ffa', time: 600, state: 'playing', endAt: Date.now() + 600000, players: [...roster].map(([i, r]) => mk(i, r, n++)) };
  $('game').classList.toggle('nonade', server < 3);
  G.start(id.id, room, link).then(() => { if (!inGame || !window.ARENA?.on) return; stage = 'play'; showBoxes(); showMap(); if (at) ARENA.place(at.x, 0, at.z, at.yaw); track = []; if (latest) { const m = latest.p.find(p => p[0] === id.id); if (m) ARENA.place(m[1], m[2], m[3], at ? at.yaw : m[4]); G.hp(latest.hp); }
    G.feed('Todos contra todos: ande com o dedo esquerdo, mire com o direito'); });
}
function showBoxes() { if (window.ARENA?.on) for (const [i, x, z, y] of boxes.values()) ARENA.addLoot(i, x, z, y); }
function state(m) {
  latest = m; if (m.q > q) q = m.q; if (!inGame) return;
  // relógio: menor atraso visto há pouco tempo = chegada sem oscilação da rede
  const now = performance.now(), off = now - m.n; minOff = minOff === null ? off : Math.min(off, minOff + (now - offAt) * .01); offAt = now;
  if (m.left != null) G.room.endAt = Date.now() + m.left;
  pots = new Map(m.v); if (!ending) G.hp(m.hp);
  $('pubHud').textContent = (real ? `Em jogo: ${pts(m.pot)} NC` : `Seus pontos: ${pts(m.pot)}`) + ` · Maiores: ${m.top.map(pts).join(' / ')}`;
  if (!window.ARENA?.on) return;
  if (real) { const seen = new Set(m.p.map(p => p[0])); for (const i of roster.keys()) if (!seen.has(i) && i !== id.id) ARENA.onNet({ t: 's', i, gone: true }); }
  drawMap(ARENA.me, m.p.filter(p => pots.has(p[0])).map(p => [p[1], p[3]]), [...boxes.values()].map(b => [b[1], b[2]]));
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

const link = {
  delay: DELAY, get record() { return canRecord() ? { side: 640, fps: 20, bps: 800000 } : null; }, // gravação leve, para não pesar no celular
  slow() { if (window.CLIP?.on) CLIP.stop(true); }, // sem folga: a gravação para e o replay vira reconstrução
  pace(p) { send({ t: 'pace', ...p, os, lite: lite(), rec: !!window.CLIP?.on }); },
  get lite() { return lite(); }, get canRun() { return v2; }, get canNade() { return server >= 3; },
  nade(a, p, o, m) { send({ t: 'nade', a, p, o, m }); },
  lost() { if (!inGame || leaving) return; leaving = true; stage = stage || 'play'; mark(true); clearInterval(beat); try { sessionStorage.setItem('nh_pub_gpu', '1'); } catch (e) {} location.reload(); }, // o celular derrubou o 3D: abre de novo mais leve
  async prepare() { const [maps, vale] = await Promise.all([import('./maps.js?v=14'), import('./public-map.js?v=2')]); maps.MAPS.vale = vale.PUBLIC_MAP; },
  input(c, me) {
    const now = performance.now(); if (ending || now - lastInput < 50 || ws?.readyState !== 1) return; lastInput = now;
    const r = (v, n) => Math.round(v * n) / n; send({ t: 'input', q: ++q, x: r(c.x, 100), y: r(c.y, 100), a: r(c.a, 1000), p: r(c.p, 1000), s: c.s, i: c.i, r: c.r || undefined, w: c.w, j: jumped || undefined }); jumped = false;
    track.push({ q, x: me.x, z: me.z }); if (track.length > 100) track.shift();
  },
  jump() { jumped = true; },
  fire(w, a, p, o, seen) { inflight[w] = (inflight[w] || 0) + 1; send({ t: 'fire', w: WEAPONS.indexOf(w), a, p, o, at: minOff === null ? undefined : seen - minOff }); },
  reload(w) { send({ t: 'reload', w: WEAPONS.indexOf(w) }); },
  // valor em jogo sobre a cabeça: só de quem o servidor diz que está à vista
  tag(tag, i) {
    const v = pots.get(i); if (v === undefined) return false; if (tag.userData.pts === v) return true;
    const t = tag.material.map, c = t.image, g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); const label = pts(v) + (real ? ' NC' : ' pts'); g.strokeText(label, 128, 34); g.fillStyle = '#ffd76b'; g.fillText(label, 128, 34); t.needsUpdate = true; tag.userData.pts = v; return true;
  },
  leave() { // devolve true quando a saída é tratada aqui
    if (!inGame) return false;
    if (ending) return true; if (ws?.readyState === 1 && active !== null) { $('pausem').classList.remove('on'); send({ t: 'leave' }); } else abandon();
    return true;
  },
};
