// Convites do desafio privado: escuta o servidor das salas fora da partida, mostra o convite e liga os avisos do celular.
import { PLACES } from './honor-maps.js?v=2';
const SERVER = window.NH_CONFIG?.salasReal, G = window.NHG, W = () => window.NHW, tr = s => window.NHI18N ? NHI18N.tr(s) : s;
const nc = n => Number(n).toLocaleString(window.NHI18N?.locale || 'pt-BR', { maximumFractionDigits: 2 }) + ' NC';
export const MAPS = PLACES.map(p => [p.key, p.name, p.thumb]);
const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'real-rooms.css?v=6'; document.head.append(css); // também veste a sala
let ws = null, user = null, retry = 0, retryT = 0, key = null, queue = [], shown = null, tick = 0, accept = null, asked = location.hash === '#convite', told = null;
const send = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); }, visible = () => !document.hidden && !G.running;

export function start(onAccept) {
  accept = onAccept; if (asked) history.replaceState(null, '', location.pathname + location.search); connect();
  addEventListener('nhw', () => { const u = W()?.user?.id || null; if (u !== user) { drop(); connect(); } });
  document.addEventListener('visibilitychange', () => { tell(); if (!document.hidden && !ws) { retry = 0; connect(); } });
  navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.t === 'convite') { asked = true; drop(); connect(); } }); // tocou no aviso: confere os convites de novo
  setInterval(() => { tell(); next(); }, 1000);
}
function tell() { const on = visible(); if (on !== told && ws?.readyState === 1 && user) { told = on; send({ t: 'seen', on }); } }
function drop() { clearTimeout(retryT); const w = ws; ws = null; user = null; told = null; queue = []; w?.close(); hide(); }
function connect() {
  clearTimeout(retryT); const me = W()?.user?.id; if (ws || !me) return; const w = ws = new WebSocket(SERVER); user = me;
  w.onmessage = async e => {
    if (w !== ws) return; let m; try { m = JSON.parse(e.data); } catch (_) { return; }
    if (m.t === 'hello') { const auth = await W()?.token?.().catch(() => null); if (w === ws && auth) { told = visible(); send({ t: 'watch', auth, seen: told }); } }
    else if (m.t === 'watching') { retry = 0; key = m.push || null; queue = m.invites.map(keep); if (asked && !queue.length) G.nhToast('Esse convite já terminou.'); asked = false; if (key && window.Notification?.permission === 'granted') subscribe().catch(() => {}); dispatchEvent(new Event('nh:avisos')); next(); }
    else if (m.t === 'invite') { queue.push(keep(m.invite)); next(); }
    else if (m.t === 'invite_off') { queue = queue.filter(i => i.id !== m.id); if (shown?.id === m.id) { hide(); next(); } }
    else if (m.t === 'error' && m.error === 'login') { ws = null; w.close(); }
  };
  w.onclose = () => { if (w !== ws) return; ws = null; user = null; retryT = setTimeout(connect, Math.min(60_000, 2000 * 2 ** retry++)); };
}
const keep = i => ({ ...i, until: Date.now() + i.left });

// ================= Cartão do convite =================
function dialog() {
  let d = document.getElementById('cvDlg'); if (d) return d; d = document.createElement('dialog'); d.id = 'cvDlg'; d.className = 'nh'; d.setAttribute('aria-labelledby', 'cvT');
  d.innerHTML = `<h2 id="cvT">Te chamaram para um desafio</h2><p id="cvFrom" class="notr"></p><dl id="cvRows"></dl><p id="cvNote"></p><div class="cvAct"><button type="button" class="gold" id="cvYes"></button><button type="button" id="cvNo">Recusar</button></div><button type="button" class="link" id="cvMute">Não receber mais convites desta pessoa</button>`;
  document.body.append(d); d.addEventListener('cancel', e => { e.preventDefault(); answer('decline'); });
  document.getElementById('cvNo').onclick = () => answer('decline'); document.getElementById('cvMute').onclick = () => { answer('mute'); G.nhToast('Pronto. Essa pessoa não consegue mais te chamar.'); };
  document.getElementById('cvYes').onclick = () => { const i = shown; hide(); if (i) accept(i); }; return d;
}
function answer(t) { const i = shown; hide(); if (i) send({ t, id: i.id }); next(); }
function hide() { shown = null; clearInterval(tick); const d = document.getElementById('cvDlg'); if (d?.open) d.close(); }
export const feeOf = i => Math.round(i.stake * i.rake * 100) / 100, prizeOf = i => Math.round((i.stake * 2 - feeOf(i)) * 100) / 100; // a taxa é só sobre o lucro de quem vence
function next() {
  if (shown || !visible()) { if (shown && G.running) { queue.unshift(shown); hide(); } return; } queue = queue.filter(i => i.until > Date.now()); if (!queue.length || document.querySelector('dialog[open]')) return;
  const i = shown = queue.shift(), d = dialog(), $ = k => document.getElementById(k), clock = () => { const s = Math.ceil((i.until - Date.now()) / 1000); if (s <= 0) { hide(); return next(); } $('cvLeft').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  $('cvFrom').textContent = i.from; const rows = i.free ? [['Participantes', `${i.size}x${i.size} · ${i.size * 2} ${tr('jogadores')}`], ['Onde jogar', tr('Câmera')], ['Entrada', tr('Sem valor em NC')], ['Convite termina em', '']] : [['Participantes', `${i.size}x${i.size} · ${i.size * 2} ${tr('jogadores')}`], ['Onde jogar', i.world === 'camera' ? tr('Câmera') : tr(MAPS.find(m => m[0] === i.map)?.[1] || i.map)], ['Entrada de cada jogador', nc(i.stake)], ['Pote', nc(i.stake * i.size * 2)], ['Cada vencedor recebe', nc(prizeOf(i))], ['Convite termina em', '']], last = rows.length - 1;
  $('cvRows').replaceChildren(...rows.map(([k, v], n) => { const r = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; b.className = 'notr'; if (n === last) b.id = 'cvLeft'; r.append(a, b); return r; }));
  $('cvNote').textContent = i.free ? 'Ao aceitar, você vai direto para a sala.' : 'Ao aceitar, a entrada sai da sua carteira e você vai para a sala. Se a partida não começar, ela volta.'; $('cvYes').textContent = i.free ? 'Aceitar desafio' : `${tr('Aceitar por')} ${nc(i.stake)}`;
  d.showModal(); clock(); tick = setInterval(clock, 1000); try { navigator.vibrate?.([120, 60, 120]); } catch (e) {}
}

// ================= Avisos do celular =================
const bytes = b64 => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function subscribe() {
  const reg = await navigator.serviceWorker.ready; let sub = await reg.pushManager.getSubscription(); const same = sub?.options?.applicationServerKey, want = bytes(key);
  if (sub && same && !want.every((v, i) => v === new Uint8Array(same)[i])) { await sub.unsubscribe(); sub = null; } // chave de outro servidor
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want }); send({ t: 'push', sub: sub.toJSON(), lang: (window.NHI18N?.locale || 'pt').slice(0, 2) });
}
// 'on' ligado, 'off' dá para ligar, 'no' bloqueado pelo aparelho, 'app' precisa instalar (iPhone), null: servidor sem avisos
export function pushState() {
  if (!key) return null; if (!('PushManager' in window) || !navigator.serviceWorker) return /iphone|ipad/i.test(navigator.userAgent) ? 'app' : null;
  return { granted: 'on', denied: 'no' }[window.Notification?.permission] || 'off';
}
export async function enablePush() { if (await Notification.requestPermission() === 'granted') await subscribe(); return pushState(); }
