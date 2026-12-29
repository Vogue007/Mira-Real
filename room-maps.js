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
export function begin(room, late) {
  on = true; H.begin(); H.setClock(0); const size = Math.max(1, Math.min(5, Math.ceil(room.players.length / 2)));
  H.setField({ at: performance.now() - Math.max(0, late), ms: room.time * 1000, d0: FIELDS[size], d1: FIELD.finalDiameter });
}
export function finish() { if (on) { on = false; H.finish(); } }

// Ligação com o arena.js. room() e id: a sala e quem joga neste celular.
export function hooks(room, id) {
  let seen = [], next = 0;
  const look = () => { // no minimapa, adversário só aparece quando está à vista
    const A = window.ARENA, W = A.world, me = A.me, R = room(), mine = R.players.find(p => p.id === id), foes = [], mates = [], eye = [me.x, me.eye, me.z];
    for (const p of R.players) { if (p === mine || !p.alive) continue; const q = A.posOf(p.id); if (!q) continue; if (mine && p.team === mine.team) mates.push([q.x, q.z]); else if (Math.hypot(q.x - me.x, q.z - me.z) < 120 && W.clear(eye, [q.x, (q.y || 0) + 1.3, q.z])) foes.push([q.x, q.z]); }
    return [foes, mates];
  };
  return {
    map: 'honra', spawn: p => spawnOf(room(), p),
    push(me, h, dt) { if (on) H.link.push(me, h, dt); },
    frame(dt, cam) { if (!on) return; H.link.frame(dt, cam); const now = performance.now(); if (now > next) { next = now + 150; seen = look(); } H.drawMap(window.ARENA.me, seen[0] || [], seen[1] || []); },
  };
}
