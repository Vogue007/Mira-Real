// Só para a prévia da cidade: abre o Club dentro da página, com as regras do servidor do Club rodando aqui mesmo, contas fictícias e quatro pessoas SIMULADAS. Sem voz e sem rede.
// As regras (regras.js e consumo.js) não ficam no repositório: publicar.py copia da pasta do servidor, quando ela é informada.
import * as layout from '../club/layout.js?v=1';
import { MENU, FAIXAS } from '../club/cardapio.js?v=1';
import { Club } from './regras.js';
import { Consumo, caixaTeste } from './consumo.js';
const CONTAS = [{ id: 'voce', name: 'Visitante', adult: true, role: '' }, { id: 'sem', name: 'Conta sem verificação', adult: false, role: '' }], GENTE = [['s-luna', 'Luna (simulada)', 'luna', 'anda'], ['s-kaio', 'Kaio (simulado)', 'kaio', 'bar'], ['s-maya', 'Maya (simulada)', 'maya', 'danca'], ['s-raven', 'Raven (simulado)', 'raven', 'anda']];
const casa = window.__nhLojaTeste ||= {}, club = new Club({ layout, secret: 'previa', test: true, arena: { open: () => ({ simulated: true }) }, send: (c, m) => c.recebe(m), onDrop: (p, c, code) => c?.fecha(4000, code) }), caixa = caixaTeste({ menu: MENU, faixas: FAIXAS }), bar = new Consumo({ club, caixa, menu: MENU, faixas: FAIXAS }); bar.ligado = true; caixa.S = casa.nx ||= caixa.S;
const minhas = () => (casa.city?.meus || []).filter(k => k.startsWith('danca_')).map(k => k.replace('danca_', 'dance_'));

class Tomada { // no lugar do WebSocket: mesma forma, sem sair da página
  constructor() { this.readyState = 0; setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 60); }
  recebe(m) { const d = JSON.stringify(m); setTimeout(() => { if (this.readyState === 1 || m.t === 'bye') this.onmessage?.({ data: d }); }, 25); }
  send(d) { const m = JSON.parse(d); if (!this.p) { if (m.t !== 'hello') return; const c = CONTAS.find(c => c.id === m.token), r = club.join(c && { ...c, char: m.char, dancas: minhas() }, this, { room: m.room }); if (r.err) return this.recebe({ t: 'bye', code: r.err, msg: r.msg }); this.p = r.p; this.recebe(club.state(r.p)); club.castGroup(r.p.room); bar.entrou(r.p); return; } if (this.p.conn !== this || m.t === 'token' || m.t === 'ping') return; if (m.t === 'v') return this.recebe({ t: 'v', op: 're', n: m.n, err: 'a voz fica de fora desta prévia' }); club.handle(this.p, m); }
  close() { this.fecha(1000); if (this.p) club.drop(this.p, this); } fecha(code) { if (this.readyState > 1) return; this.readyState = 3; setTimeout(() => this.onclose?.({ code }), 30); }
}
Tomada.OPEN = 1;

function simula() {
  const l = [], depois = (f, a, b = a) => { const t = setTimeout(() => l.vivo && f(), a + Math.random() * (b - a)); }; l.vivo = true;
  for (const [id, name, char, papel] of GENTE) { let p; const eu = { recebe(m) { if (m.t === 'invite') depois(() => club.answer(p, m.id, true), 1500, 2600); if (m.t === 'challenge' && m.c?.people[id] === 'espera') depois(() => club.confirm(p, m.c.id, true), 1400, 2600); if (m.t === 'nx' && m.op === 'oferta') depois(() => { club.handle(p, { t: 'nx', op: 'responde', id: m.id, ok: true }); depois(() => club.chat(p, { text: 'Valeu pela bebida!' }), 3600, 4200); }, 1600, 3000); if (m.t === 'match' && !m.m.cup) depois(() => club.returnTo(p), 9000, 14000); } }; p = club.join({ id, name, char, adult: true, role: '', dancas: ['dance_samba', 'dance_passinho'] }, eu).p; l.push({ p, papel, alvo: null, para: 1 + Math.random() * 3 }); }
  const bebe = b => { if (!bar.copos.has(b.p.id) && bar.perto(b.p)) { const k = Object.keys(MENU)[Math.random() * 8 | 0]; club.handle(b.p, { t: 'nx', op: 'beber', key: 'sim-' + Math.random().toString(36).slice(2, 12), item: k, preco: MENU[k].preco }); } };
  const passo = setInterval(() => { for (const b of l) { const p = b.p; if (p.match || !club.people.has(p.id)) continue; if (bar.copos.has(p.id) && !p.act && Math.random() < .004) bar.gole(p); if (p.seat) { if (Math.random() < .004) bebe(b); continue; } if ((b.para -= .1) > 0) { if (p.run) { p.run = 0; p.dirty = true; } continue; } if (!b.alvo) { if (p.act) club.act(p, ''); b.alvo = b.papel === 'danca' ? [-1.3 + Math.random() * 3 - 1.5, -4 + Math.random() * 2.4] : b.papel === 'bar' ? [-4.1, 1.7] : [-3.4 + Math.random() * 6, -3 + Math.random() * 10]; }
    const dx = b.alvo[0] - p.x, dz = b.alvo[1] - p.z, d = Math.hypot(dx, dz); if (d < .25 || Math.random() < .003) { b.alvo = null; p.run = 0; p.dirty = true; if (b.papel === 'bar') { club.sit(p, 'bar4'); b.para = 4; if (!p.seat) club.sit(p, 'bar1'); } else if (b.papel === 'danca') { b.para = 16; p.actAt = 0; club.act(p, ['dance_samba', 'dance1', 'dance_passinho', 'dance3'][Math.random() * 4 | 0]); } else { b.para = 3 + Math.random() * 7; bebe(b); } continue; } const s = Math.min(d, layout.WALK * .1), [x, z] = layout.resolve(p.x + dx / d * s, p.z + dz / d * s); if (Math.hypot(x - p.x, z - p.z) < .01) { b.alvo = null; continue; } p.x = x; p.z = z; p.yaw = Math.atan2(-dx, -dz); p.run = 1; p.dirty = true; } }, 100);
  return () => { l.vivo = false; clearInterval(passo); for (const b of l) if (club.people.has(b.p.id)) club.leave(b.p); };
}
export async function abreClub({ char, onClose }) {
  const WS = window.WebSocket, F = window.fetch; window.NH_CONFIG = { ...window.NH_CONFIG, club: '/club-previa', clubTeste: true }; window.WebSocket = Tomada;
  window.fetch = (q, o) => { const u = String(q.url || q); if (u === '/club-teste/contas') return Promise.resolve(Response.json({ contas: CONTAS.map(c => ({ ...c, char: c.id === 'voce' ? char : '' })) })); if (u === '/club-teste/entrar') return Promise.resolve(Response.json({ token: JSON.parse(o.body).conta })); return F(q, o); };
  const para = simula(), T = [setInterval(() => { for (const r of club.rooms.values()) { const f = club.frame(r); if (f) club.cast(r, f); } }, 83), setInterval(() => club.tick(), 250)], fim = () => { T.forEach(clearInterval); para(); window.WebSocket = WS; window.fetch = F; };
  try { const { openClub } = await import('../club/club.js?v=1'); return openClub({ char, onClose() { const v = club.people.get('voce'); if (v) club.leave(v); fim(); onClose(); } }); } catch (e) { fim(); throw e; }
}
export const _teste = { club, bar, caixa };
