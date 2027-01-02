// Primeira ou terceira pessoa: a câmera muda, mas o tiro sai sempre dos olhos do personagem, que é o que o servidor confere
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), arena = read('arena.js'), html = read('index.html');
const src = arena.slice(arena.indexOf('const lookDir ='), arena.indexOf('function backCam('));
const me = { x: 0, eye: 1.6, z: 0 }, view = { now: true, from: [.5, 1.74, 0] }; let foe = null;
const hit = (o, d) => { // um adversário: caixa de 0,6 m de largura; parede a 60 m
  const wall = { t: 60 }; if (!foe) return { wall, best: null }; let a = 0, b = Infinity;
  const box = [[foe.x - .3, foe.x + .3], [0, 1.45], [foe.z - .3, foe.z + .3]]; for (let i = 0; i < 3; i++) { let p = (box[i][0] - o[i]) / (d[i] || 1e-12), q = (box[i][1] - o[i]) / (d[i] || 1e-12); if (p > q) [p, q] = [q, p]; a = Math.max(a, p); b = Math.min(b, q); }
  return { wall, best: a <= b ? { t: a, x: foe.x, z: foe.z } : null };
};
const { aimFrom } = vm.runInNewContext(`${src}; ({ aimFrom })`, { me, view, castHit: hit, Math });
const shot = (x, y, z) => { const v = [x - view.from[0], y - view.from[1], z - view.from[2]]; return aimFrom(Math.atan2(-v[0], -v[2]), Math.atan2(v[1], Math.hypot(v[0], v[2]))); };
for (const D of [2.5, 5, 9, 15, 40]) { foe = { x: 0, z: -D };
  const on = shot(0, 1.1, -D); assert.deepEqual(Array.from(on.o), [0, 1.6, 0], 'sai dos olhos'); assert(hit(on.o, on.d).best, 'mira em cima acerta a ' + D);
  for (const off of [.5, -.5]) { const r = shot(off, 1.1, -D); assert(!hit(r.o, r.d).best, `mira ${off} m ao lado não acerta a ${D}`); } }
view.now = false; assert.deepEqual(Array.from(aimFrom(0, 0).d).map(v => Math.round(v) + 0), [0, 0, -1], 'primeira pessoa continua igual');
assert.match(arena, /view\.third && !\(ctx\.aiming\(\) && ctx\.wp\(\) === 'sniper'\)/, 'luneta pelos olhos'); assert.match(arena, /view\.now \? BEHIND|near \? BEHIND/, 'atrás de parede não aparece');
assert.match(html, /id="bView"/); assert.match(html, /id="bViewTgl"/); assert.match(read('vm3d.js'), /if \(!st\.third\) \{ renderer\.render/);
console.log('PASS: primeira e terceira pessoa');
