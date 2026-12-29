// Salas entre amigos (Criar sala, Desafio modo Treino) nos mapas do Treino Online: Vale Verde, Morro do Sol e Área Industrial.
// Aqui não há servidor: o dono da sala confere os acertos, e cada celular calcula a mesma barreira e os mesmos pontos de início.
import { MAPS } from './maps.js?v=14';
import { placeOf } from './honor-maps.js?v=2';
import { FIELD } from './honor-config.js?v=1';
import { FIELDS, SPAWNS } from './room-spawns.js?v=1';
import * as H from './honor-play.js?v=4';

let turn = Promise.resolve(), on = false;
// Baixa e prepara o mapa. Um pedido por vez: trocar de mapa depressa na sala não mistura os dois.
export function prepare(key, progress) { return turn = turn.catch(() => {}).then(() => H.prepare(MAPS, progress, placeOf(key).key)); }

// O sorteio sai do código da sala e da hora de início: dá o mesmo resultado em todos os celulares.
function pick(list, room) { let h = room.startAt % 1e9 | 0; for (const c of String(room.code)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; h ^= h >>> 13; return list[(h >>> 0) % list.length]; }
export function spawnOf(room, p) {
  const S = SPAWNS[placeOf(room.map).key], n = room.players.length, i = Math.max(0, room.players.indexOf(p));
  if (room.mode === 'team') { const size = Math.max(1, Math.min(5, Math.ceil(n / 2))), mates = room.players.filter(q => q.team === p.team); return pick(S.team[size], room)[p.team ? 1 : 0][Math.max(0, mates.indexOf(p)) % size]; }
  return n < 3 ? pick(S.team[1], room)[i % 2][0] : pick(S.ffa[Math.min(10, n)], room)[i % 10];
}

// late: há quanto tempo a partida começou (ms), pelo relógio do dono da sala.
// net: { id, host, send(msg ao dono), all(msg a todos) }.
export function begin(room, late, net) {
  on = true; kit.begin(room, net); H.begin(); H.setClock(0); const size = Math.max(1, Math.min(5, Math.ceil(room.players.length / 2)));
  H.setField({ at: performance.now() - Math.max(0, late), ms: room.time * 1000, d0: FIELDS[size], d1: FIELD.finalDiameter });
}
export function finish() { if (on) { on = false; kit.finish(); H.finish(); } }

// Ligação com o arena.js. room() e id: a sala e quem joga neste celular.
export function hooks(room, id) {
  let seen = [], next = 0;
  const look = () => { // no minimapa, adversário só aparece quando está à vista
    const A = window.ARENA, W = A.world, me = A.me, R = room(), mine = R.players.find(p => p.id === id), foes = [], mates = [], eye = [me.x, me.eye, me.z];
    for (const p of R.players) { if (p === mine || !p.alive) continue; const q = A.posOf(p.id); if (!q) continue; if (mine && p.team === mine.team) mates.push([q.x, q.z]); else if (Math.hypot(q.x - me.x, q.z - me.z) < 120 && W.clear(eye, [q.x, (q.y || 0) + 1.3, q.z])) foes.push([q.x, q.z]); }
    return [foes, mates];
  };
  return {
    map: 'honra', canHeal: true, spawn: p => spawnOf(room(), p),
    push(me, h, dt) { if (on) H.link.push(me, h, dt); },
    frame(dt, cam) { if (!on) return; H.link.frame(dt, cam); const now = performance.now(); if (now > next) { next = now + 150; seen = look(); } H.drawMap(window.ARENA.me, seen[0] || [], seen[1] || []); },
  };
}

// ================= Kit médico =================
// As mesmas regras do Treino Online: 3 por partida, até 100 de vida em 4 s, 10 s até o próximo. Levar dano, atirar ou jogar granada interrompe.
// O dono da sala conta os kits e a vida; os outros só pedem e mostram.
export const KITS = 3; const HEAL_MS = 4000, HEAL_RATE = 25, HEAL_WAIT = 10_000, $ = id => document.getElementById(id);
export const kit = (() => {
  let net = null, mine = null, bag = new Map(), tick = 0, last = 0, wake = 0; // bag (só no dono): id -> { n, next: quando pode de novo, end, part }
  const G = () => window.NHG, now = () => performance.now(), player = id => G().room.players.find(p => p.id === id), playing = () => net && G().room.state === 'playing';
  const tell = m => { net.all(m); show(m); };
  const stopHeal = (id, ok) => { const b = bag.get(id); if (!net?.host || !b?.end) return; b.end = 0; b.next = now() + HEAL_WAIT; tell({ t: 'healend', i: id, ok: !!ok, n: b.n, wait: HEAL_WAIT }); };
  function ask(id) { // alguém pediu um kit (só no dono)
    if (!net?.host || !playing()) return; const p = player(id); if (!p) return; if (!bag.has(id)) bag.set(id, { n: KITS, next: 0, end: 0, part: 0 }); const b = bag.get(id);
    if (!p.alive || b.n < 1 || b.end || p.hp >= 100 || now() < b.next) return; b.n--; b.end = now() + HEAL_MS; b.part = 0; tell({ t: 'heal', i: id, ms: HEAL_MS, n: b.n });
  }
  function step() {
    const t = now(), dt = Math.min(1, (t - last) / 1000); last = t; if (!playing()) return;
    for (const [id, b] of bag) { if (!b.end) continue; const p = player(id); if (!p?.alive) { stopHeal(id); continue; }
      b.part += HEAL_RATE * dt; const v = Math.floor(b.part); b.part -= v; if (v) { p.hp = Math.min(100, p.hp + v); tell({ t: 'hp', i: id, hp: p.hp }); } if (p.hp >= 100 || t >= b.end) stopHeal(id, true); }
  }
  function show(m) { // aviso do dono da sala
    if (!on || !net) return; const me = m.i === net.id, p = player(m.i);
    if (m.t === 'hp') { if (!p?.alive) return; p.hp = m.hp; if (me) G().hp(m.hp); return; }
    if (m.t === 'heal') { window.ARENA?.heal(m.i, true); if (!me || !mine) return; Object.assign(mine, { n: m.n, on: now() + m.ms }); chord(true); $('game').classList.add('healing'); clearTimeout(wake); wake = setTimeout(() => close(false, true), m.ms + 2500); draw(); return; } // aviso do fim perdido na rede: fecha sozinho
    window.ARENA?.heal(m.i, false, m.ok); if (!me || !mine) return; mine.n = m.n; mine.wait = now() + m.wait; close(m.ok); if (p?.alive) G().status(m.ok ? 'Vida recuperada' : 'Recarga de vida interrompida', 1300);
  }
  function close(ok, lost) { clearTimeout(wake); if (!mine) return; mine.on = 0; $('game').classList.remove('healing'); if (lost) window.ARENA?.heal(net.id, false); if (ok) chord(false); draw(); }
  function use() {
    if (!on || !mine || mine.on || !playing() || $('game').classList.contains('dead')) return; const wait = mine.wait - now();
    if (mine.n < 1) return G().status('Sem recargas de vida', 1000); if ((player(net.id)?.hp ?? 100) >= 100) return G().status('Sua vida está cheia', 1000);
    if (wait > 0) return G().status(`Próxima recarga de vida em ${Math.ceil(wait / 1000)} s`, 1000); net.send({ t: 'heal' });
  }
  function draw() {
    if (!mine) return; const b = $('bHeal'), wait = Math.ceil((mine.wait - now()) / 1000), busy = mine.on > now(); $('healN').textContent = mine.n && wait > 0 && !busy ? wait + ' s' : mine.n;
    b.classList.toggle('on', busy); b.classList.toggle('off', !busy && (mine.n < 1 || wait > 0)); clearTimeout(mine.t); if (wait > 0) mine.t = setTimeout(draw, 250);
  }
  function chord(begin) { // acorde suave que sobe durante a magia, como no Treino Online
    const s = G().sfx(); if (!s) return; const { ac, bus } = s, t = ac.currentTime;
    (begin ? [523, 659, 784, 1047, 1319, 1568] : [1047, 1568, 2093]).forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(), at = t + i * (begin ? .42 : .07); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.09, at + .03); g.gain.exponentialRampToValueAtTime(.001, at + 1.1); o.connect(g).connect(bus); o.start(at); o.stop(at + 1.15); });
  }
  $('bHeal').addEventListener('pointerdown', e => { if (on) { e.preventDefault(); use(); } });
  addEventListener('keydown', e => { if (on && !e.repeat && (e.key === 'h' || e.key === 'H') && !document.querySelector('dialog[open]') && !e.target.closest?.('input,textarea')) use(); });
  return {
    begin(room, n) { net = n; bag = new Map(); clearInterval(tick); if (net.host) { last = now(); tick = setInterval(step, 200); } mine = room.kits ? { n: room.kits, on: 0, wait: 0, t: 0 } : null; $('game').classList.toggle('canheal', !!mine); $('game').classList.toggle('kit', !!mine); draw(); }, // sala de versão antiga: sem kit
    finish() { clearInterval(tick); clearTimeout(wake); clearTimeout(mine?.t); mine = null; bag.clear(); $('game').classList.remove('canheal', 'kit', 'healing'); $('bHeal').classList.remove('on', 'off'); },
    ask, show, hurt: id => stopHeal(id), fired() { if (mine?.on && net) net.host ? stopHeal(net.id) : net.send({ t: 'healstop' }); },
  };
})();
