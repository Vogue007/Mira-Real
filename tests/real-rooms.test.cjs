// Salas em modo Real: desligadas no site oficial, no cache do jogo e com os textos traduzidos.
const fs = require('fs'), path = require('path'), assert = require('assert'), read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const config = read('config.js'), sw = read('sw.js'), html = read('index.html'), page = read('real-rooms.js') + read('challenge-invites.js'), i18n = read('i18n.js');
assert(!/salasReal/.test(config), 'o config.js do site oficial não pode ligar as salas valendo NC');
for (const f of ['real-rooms.js', 'real-rooms.css', 'challenge-invites.js']) assert(sw.includes(`'${f}'`), f + ' fora do cache');
assert(/const SALAS=window\.NH_CONFIG&&NH_CONFIG\.salasReal\|\|null;\s*if\(SALAS\)/.test(html), 'as salas Real precisam depender do config.js');
assert(!/aposta/i.test(page + read('real-rooms.css')), 'use sempre "desafio"');
const v = f => new Set([...(html + page + read('public-arena.js')).matchAll(new RegExp(f.replace('.', '\\.') + '\\?v=(\\d+)', 'g'))].map(m => m[1]));
assert.equal(v('public-result.js').size, 1, 'versões diferentes do public-result.js');
const errors = page.match(/const ERRORS = \{([\s\S]*?)\n\};/)[1]; // toda mensagem de erro tem tradução
for (const [, t] of errors.matchAll(/: '((?:[^'\\]|\\.)*)'/g)) assert(i18n.includes(t), 'sem tradução: ' + t);
console.log('PASS: salas em modo Real (desligadas no oficial, cache, versões e traduções)');
