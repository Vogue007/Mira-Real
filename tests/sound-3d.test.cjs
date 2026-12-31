// Som em 3D: direção certa, arquivos no cache e versões
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), html = read('index.html'), arena = read('arena.js'), sw = read('sw.js');
const src = read('sound3d.js'), fn = new Function(src.slice(src.indexOf('function local('), src.indexOf('function engine(')).replace('e = ear', 'e') + 'return local')();
const at = (p, yaw = 0, pitch = 0) => fn(p, { x: 0, y: 0, z: 0, yaw, pitch }), near = (a, b) => assert(Math.abs(a - b) < 1e-9, a + ' != ' + b);
near(at([5, 0, 0]).x, 5); near(at([0, 0, -5]).z, -5);
near(at([0, 0, -5], Math.PI / 2).x, 5); // virou para a esquerda: o que estava na frente fica à direita
for (const [yaw, pitch] of [[.7, .3], [-2, -.9]]) { const d = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], q = at(d, yaw, pitch); near(q.z, -1); near(q.x, 0); near(q.y, 0); } // onde a mira aponta é a frente
for (const f of [...sw.matchAll(/'((?:assets\/(?:sfx|vendor\/steam-audio)\/|sound3d)[^']*)'/g)].map(m => m[1])) assert(fs.existsSync(path.join(root, f)), f);
for (const f of fs.readdirSync(path.join(root, 'assets/sfx'))) assert(sw.includes(`'assets/sfx/${f}'`), f + ' fora do cache');
for (const f of ['phonon_bindings.wasm', 'processor.js', 'phonon_bindings.js']) assert(fs.existsSync(path.join(root, 'assets/vendor/steam-audio', f)), f);
assert(sw.includes("'sound3d.js'") && html.includes("import('./sound3d.js?v=1')"));
const kinds = html.match(/const SFXGAIN=\{([^\n]*?)\},LIFE/)[1]; for (const [, k] of arena.matchAll(/ctx\.sound\('([a-z]+)'/g)) assert(['boom', 'step', 'slide'].includes(k) || kinds.includes(k + ':'), 'som sem definição: ' + k);
console.log('PASS: som em 3D (direção, arquivos e cache)');
