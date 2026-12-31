// Medidas do Club 18+: a página, o servidor local e o script do Blender usam este mesmo arquivo.
// Metros; x para a direita, z para quem entra (o palco fica em -z). yaw 0 olha para -z.
export const ROOM = { x0: -9.9, x1: 11, z0: -14, z1: 13, h: 7.6 };
export const BAR = { x0: -6.35, x1: -5.6, z0: -4.6, z1: 6.6, h: 1.1 };
export const STAGE = { x0: -6.8, x1: 3.4, z1: -9.6, h: .8 };
export const FLOOR = { x: -1.3, z: -4.9, r: 3.4 };
export const SOFA = { x: 6.3, z: 1.4, inner: 1.5, outer: 2.5, a0: 277, a1: 533, table: .85 };
export const LOUNGE = { x: 8.1, z: -8.6 };
export const SPAWNS = [[.2, 7.4], [1.7, 8.2], [-1.4, 8.4], [.4, 9.6], [2.6, 9.7], [-2.2, 10], [1.2, 11], [-.7, 11.1]];
export const DJ = [-1.7, -11.9], RADIUS = .3, WALK = 1.45, RUN = 3.3;

const rad = Math.PI / 180, face = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));
// Lugares para sentar. O servidor guarda quem está em cada um; exit = onde a pessoa fica ao levantar.
export const SEATS = [];
[-3.4, -1.7, 0, 1.7, 3.4, 5.1].forEach((z, i) => SEATS.push({ id: 'bar' + i, x: -4.98, z, y: .76, yaw: Math.PI / 2, exit: [-4.2, z], place: 'Bar' }));
[300, 342, 384, 426, 468, 510].forEach((a, i) => { const c = Math.cos(a * rad), s = Math.sin(a * rad), x = SOFA.x + c * 1.86, z = SOFA.z + s * 1.86; SEATS.push({ id: 'mesa' + i, x, z, y: .46, yaw: face(x, z, SOFA.x, SOFA.z), exit: [SOFA.x + Math.cos(225 * rad) * 2.6, SOFA.z + Math.sin(225 * rad) * 2.6], place: 'Mesa de desafios' }); });
[-.85, 0, .85].forEach((d, i) => SEATS.push({ id: 'janela' + i, x: LOUNGE.x + 1.72, z: LOUNGE.z + d, y: .46, yaw: Math.PI / 2, exit: [LOUNGE.x + .9, LOUNGE.z + (d || .9) * 1.4], place: 'Lounge da janela' }));

// Figurantes do cenário (não são jogadores, não ocupam vaga). seat = lugar que fica com eles.
export const EXTRAS = [
  { id: 'dj', model: 'dj', x: DJ[0], y: STAGE.h + .16, z: DJ[1] + .12, yaw: Math.PI, clips: ['work', 'dj1'], core: 1 }, { id: 'bar', model: 'bar', x: -7.15, z: 2.4, yaw: -Math.PI / 2, clips: ['work', 'listen'], core: 1 },
  { id: 'e1', model: 'm2', seat: 'bar3', clips: ['sit_m'], core: 1 }, { id: 'e2', model: 'f2', seat: 'bar2', clips: ['sit2_f'], core: 1 },
  { id: 'e3', model: 'f1', x: -2.7, z: -4.3, yaw: 2.6, clips: ['dance2_f'], core: 1 }, { id: 'e4', model: 'm3', x: -1.2, z: -6, yaw: 3, clips: ['dance1_m'] }, { id: 'e5', model: 'f4', x: .2, z: -4.6, yaw: 2, clips: ['dance1_f'], core: 1 },
  { id: 'e6', model: 'm1', x: 7.2, z: -4.6, yaw: -1.9, clips: ['talk_m'] }, { id: 'e7', model: 'f3', x: 8.2, z: -4.95, yaw: 1.25, clips: ['idle_f'] },
];
export const TAKEN = EXTRAS.filter(e => e.seat).map(e => e.seat);

// Obstáculos: b = caixa [x0, z0, x1, z1], c = círculo [x, z, r]; h = altura (a câmera só desvia do que é alto).
export const SOLID = [
  { b: [ROOM.x0, BAR.z0, BAR.x1, BAR.z1], h: 1.1 }, { b: [ROOM.x0, -14, -9, 13], h: 4 }, // bar e estante
  { b: [STAGE.x0 - .4, -14, STAGE.x1, STAGE.z1], h: .8 },
  { c: [SOFA.x, SOFA.z, SOFA.table + .05], h: .75 }, { c: [LOUNGE.x + .1, LOUNGE.z, .5], h: .45 }, { b: [LOUNGE.x + 1.3, LOUNGE.z - 1.5, LOUNGE.x + 2.45, LOUNGE.z + 1.5], h: .9 },
  { c: [3.75, -13.3, .55], h: 7 }, { c: [10.6, -13.6, .5], h: 7 }, { c: [10.55, 5.2, .45], h: 7 },
  { c: [3.35, 5.6, .42], h: .7 }, { c: [4.9, 6.9, .55], h: 1.2 }, { c: [10, -11.9, .5], h: 2 }, { c: [10.1, 8.6, .5], h: 2 }, { c: [10.2, -4.6, .5], h: 2 }, { c: [4.6, -12.6, .45], h: 2 }, { c: [-5.4, 8.6, .5], h: 1.2 },
  ...[-3.4, -1.7, 0, 1.7, 3.4, 5.1].map(z => ({ c: [-4.98, z, .22], h: .76 })),
];
for (const e of EXTRAS) if (!e.seat && e.x > BAR.x1 && e.z > STAGE.z1) SOLID.push({ c: [e.x, e.z, .24], h: 0 });
for (let a = SOFA.a0 + 8; a <= SOFA.a1 - 8; a += 12) SOLID.push({ c: [SOFA.x + Math.cos(a * rad) * 2.02, SOFA.z + Math.sin(a * rad) * 2.02, .46], h: .95 });

// Empurra o ponto para fora dos obstáculos e das paredes. Duas passadas bastam nos cantos.
export function resolve(x, z, r = RADIUS) {
  for (let k = 0; k < 3; k++) {
    for (const s of SOLID) {
      if (s.c) { const dx = x - s.c[0], dz = z - s.c[1], d = Math.hypot(dx, dz), m = s.c[2] + r; if (d < m) { const u = d > 1e-4 ? m / d : 0; x = d > 1e-4 ? s.c[0] + dx * u : s.c[0] + m; z = d > 1e-4 ? s.c[1] + dz * u : z; } }
      else { const [a, b, c, d] = s.b, l = x - (a - r), t = z - (b - r), rr = (c + r) - x, bb = (d + r) - z; if (l > 0 && t > 0 && rr > 0 && bb > 0) { const m = Math.min(l, t, rr, bb); if (m === rr) x = c + r; else if (m === bb) z = d + r; else if (m === l) x = a - r; else z = b - r; } }
    }
    x = Math.min(ROOM.x1 - r - .25, Math.max(ROOM.x0 + r, x)); z = Math.min(ROOM.z1 - r - .1, Math.max(ROOM.z0 + r + .2, z));
  }
  return [x, z];
}
// Quanto a câmera pode se afastar da cabeça (hx, hy, hz) na direção (dx, dy, dz) sem atravessar parede, estante ou coluna.
export function cameraReach(hx, hy, hz, dx, dy, dz, want) {
  const free = d => { const x = hx + dx * d, y = hy + dy * d, z = hz + dz * d, m = .22; if (x < ROOM.x0 + m || x > ROOM.x1 - .3 || z < ROOM.z0 + m || z > ROOM.z1 - m || y < .25 || y > 5.6) return false;
    for (const s of SOLID) if (s.h && y < s.h + m) { if (s.c) { if (Math.hypot(x - s.c[0], z - s.c[1]) < s.c[2] * .8 + m) return false; } else if (x > s.b[0] - m && x < s.b[2] + m && z > s.b[1] - m && z < s.b[3] + m) return false; } return true; };
  for (let d = .3; d <= want; d += .12) if (!free(d)) return Math.max(.3, d - .12);
  return want;
}
export const MAPS = [ { id: 'morro', name: 'Morro do Sol' }, { id: 'vale', name: 'Vale Verde' }, { id: 'industrial', name: 'Área Industrial' } ];
export const MODES = [ { id: '1x1', size: 1 }, { id: '2x2', size: 2 }, { id: '4x4', size: 4 } ];
