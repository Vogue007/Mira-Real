// Servidores de mentira do Treino Online, das Arenas públicas e do Desafio privado, só para a prévia e os testes de tela. Nunca é carregado pelo jogo.
// Responde às mesmas mensagens dos servidores de verdade. Apelidos, filas e saldos são fictícios; nada sai desta página.
(() => {
const S = window.SIM = { nc: 1.8, pts: 10000, queue: 0, blocked: null, maxed: false, log: [], socks: new Set(), note: t => console.log(t), friends: ['Vic', 'Lobo', 'Falcão'], other: true };
const LIM = { arena: true, camera: true, min: 1, max: 1000, camera_max: 1000, rake: .2, hold: 15 }, EXT = [['a', 'vale', 1], ['b', 'morro', 5], ['c', 'industrial', 10]], CATS = [[10, 'vale'], [20, 'morro'], [50, 'industrial']];
const row = (entry, players = 0, left = null) => ({ entry, players, capacity: 90, npcs: 10, left }), rows = (a = 0, b = 0, c = 0) => [row(10, a, a ? 412000 : null), row(20, b, b ? 285000 : null), row(50, c, c ? 540000 : null)];
const set = (m, l) => ({ arenas: l[0], maps: { morro: l[1], industrial: l[2] }, ...m }), list = () => { const o = S.other ? 1 : 0; return { t: 'list', ...set({}, [rows(S.maxed ? 90 : o * 3), rows(0, o * 2), rows()]), levels: { facil: set({}, [rows(), rows(0, o), rows()]), dificil: set({}, [rows(), rows(), rows()]) } }; };
const seat = (n, x = {}) => ({ state: n ? 'forming' : 'empty', n, max: 100, min: 10, missing: Math.max(0, 10 - n), left: null, ...x });
const cats = () => ({ t: 'cats', cats: CATS.map(([entry, arena], i) => ({ entry, arena, fighting: 0, held: 0, ...seat(i ? 0 : S.queue) })), ext: EXT.map(([cat, arena, entry]) => ({ cat, arena, entry, ms: 10000, ready: true, fighting: 0, ...seat(0) })) });
const on = {
  treino: { join(c) { c.out({ t: 'joined', id: 'eu', token: 'x', balance: S.pts, active: null }); }, resume(c) { on.treino.join(c); }, list(c) { c.out(list()); }, enter(c) { c.out({ t: 'error', error: 'ending' }); S.note('No jogo, aqui a partida do Treino Online abriria.'); } },
  arenas: { join(c) { c.out({ t: 'joined', id: 'eu', balance: S.nc, active: null, blocked: S.blocked || undefined }); }, list(c) { c.out(cats()); },
    enter(c, m) { if (S.mine) return; const e = EXT.find(x => x[0] === m.cat) || EXT.find(x => x[2] === m.entry && m.mode === 'extracao'), entry = e ? e[2] : m.entry; if (S.nc < entry) return c.out({ t: 'error', error: 'no_points' }); S.nc -= entry; S.mine = { entry, cat: e?.[0], number: 7 }; c.out({ t: 'purse', disponivel: S.nc, reservado: entry }); c.out({ t: 'queue', ...S.mine, ...seat(3) }); },
    cancel(c) { if (!S.mine) return; S.nc += S.mine.entry; S.mine = null; c.out({ t: 'purse', disponivel: S.nc, reservado: 0 }); c.out({ t: 'unqueued' }); } },
  salas: { join(c) { c.out({ t: 'joined', id: 'eu', balance: S.nc, blocked: S.blocked || undefined, limits: LIM, maps: ['vale', 'morro', 'industrial'] }); tell(c); }, watch(c) { c.out({ t: 'watching', push: null, invites: [] }); },
    friend(c, m) { S.friends = S.friends.filter(n => n !== m.nick); if (m.on) S.friends.unshift(m.nick); tell(c); },
    create(c, m) { const stake = m.free ? 0 : m.stake, fee = stake * .2; S.room = { t: 'room', code: m.free ? 'AMIGOS' : 'TESTE7', world: m.world, map: m.map || null, size: m.size, stake, free: m.free || undefined, rake: .2, hold: 15, pot: stake * m.size * 2, fee, prize: stake * 2 - fee, owner: 'eu', state: 'lobby', ready: false, marks: null, invites: [], players: [{ id: 'eu', name: 'Você', team: 0, paid: !!m.free, here: true, marked: false, char: 'luna' }] }; setTimeout(() => room(c), 250); },
    invite(c, m) { const R = S.room; if (!R) return; const i = { id: 'i' + Math.random(), name: m.nick, team: m.team, state: 'sent', how: 'game', by: 'eu' }; R.invites.push(i); room(c); setTimeout(() => { if (S.room !== R || !R.invites.includes(i)) return; R.invites.splice(R.invites.indexOf(i), 1); R.players.push({ id: i.id, name: i.name, team: i.team, paid: true, here: true, marked: true, char: 'kaio' }); room(c); }, S.slow || 1500); },
    uninvite(c, m) { S.room.invites = S.room.invites.filter(i => i.id !== m.id); room(c); }, team(c) { const p = S.room.players[0]; p.team = 1 - p.team; room(c); },
    pay(c, m) { if (S.nc < m.stake) return c.out({ t: 'error', error: 'no_points' }); S.nc -= m.stake; S.room.players[0].paid = true; c.out({ t: 'paid', balance: S.nc }); room(c); }, colors(c, m) { S.room.players[0].marked = !!m.marks; S.room.marks = m.marks; room(c); },
    leave(c) { const R = S.room; if (!R) return; if (R.players[0].paid) S.nc += R.stake; S.room = null; c.out({ t: 'left', free: R.free, balance: S.nc }); }, start(c) { c.out({ t: 'error', error: 'busy' }); S.note('No jogo, aqui a partida abriria para todos.'); } },
};
const tell = c => c.out({ t: 'friends', team: S.friends, muted: [] }), room = c => { const R = S.room; if (!R) return; R.ready = R.players.length === R.size * 2 && R.players.every(p => p.paid && (R.world !== 'camera' || p.marked)); c.out(JSON.parse(JSON.stringify(R))); };
const Real = window.WebSocket;
window.WebSocket = class { constructor(url) { const k = String(url).split('/').pop(); if (!on[k]) return new Real(url); Object.assign(this, { k, readyState: 0 }); S.socks.add(this); setTimeout(() => { if (S.down) return this.close(); this.readyState = 1; this.out({ t: 'hello', v: 14, now: performance.now(), login: true, real: k === 'arenas' ? 1 : undefined, survival: k === 'arenas', extraction: k === 'arenas', slide: 1 }); }, 120); }
  out(m) { if (this.readyState === 1) setTimeout(() => this.readyState === 1 && this.onmessage?.({ data: JSON.stringify(m) }), 30); }
  send(t) { const m = JSON.parse(t); if (m.t !== 'list' && m.t !== 'seen') S.log.push(this.k + ':' + m.t); on[this.k][m.t]?.(this, m); }
  close() { if (this.readyState === 3) return; this.readyState = 3; S.socks.delete(this); setTimeout(() => this.onclose?.({}), 0); } };
S.balance = n => { S.nc = n; S.mine = null; S.room = null; for (const s of [...S.socks]) s.close(); };
S.cut = v => { S.down = v; for (const s of [...S.socks]) s.close(); };
})();
