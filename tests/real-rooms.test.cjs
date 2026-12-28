// Salas em modo Real: endereço certo no site oficial, no cache do jogo e com os textos traduzidos.
const fs = require('fs'), path = require('path'), assert = require('assert'), read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const config = read('config.js'), sw = read('sw.js'), html = read('index.html'), page = read('real-rooms.js') + read('challenge-invites.js'), i18n = read('i18n.js');
assert(!/salas-ws|real-ws|edzryskgnwpfcwmvouns/.test(config), 'o site oficial não pode falar com a homologação');
const server = config.match(/salasReal: '([^']+)'/); if (server) assert.equal(server[1], 'wss://arena.neewhonor.com/privado-ws', 'endereço errado do desafio privado');
for (const f of ['real-rooms.js', 'real-rooms.css', 'challenge-invites.js']) assert(sw.includes(`'${f}'`), f + ' fora do cache');
assert(/const SALAS=window\.NH_CONFIG&&NH_CONFIG\.salasReal\|\|null;\s*if\(SALAS\)/.test(html), 'as salas Real precisam depender do config.js');
assert(!/aposta/i.test(page + read('real-rooms.css')), 'use sempre "desafio"');
const v = f => new Set([...(html + page + read('public-arena.js')).matchAll(new RegExp(f.replace('.', '\\.') + '\\?v=(\\d+)', 'g'))].map(m => m[1]));
assert.equal(v('public-result.js').size, 1, 'versões diferentes do public-result.js');
const errors = page.match(/const ERRORS = \{([\s\S]*?)\n\};/)[1]; // toda mensagem de erro tem tradução
for (const [, t] of errors.matchAll(/: '((?:[^'\\]|\\.)*)'/g)) assert(i18n.includes(t), 'sem tradução: ' + t);
console.log('PASS: salas em modo Real (endereço, cache, versões e traduções)');
