// Arena pública: ligações entre a página, o cache e o servidor
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = read('index.html'), arena = read('arena.js'), pub = read('public-arena.js'), sw = read('sw.js');
for (const f of ['public-arena.js', 'public-arena.css', 'public-map.js', 'public-map-layout.js', 'public-replay.js', 'prone-ground.js']) assert(sw.includes(`'${f}'`), f + ' fora do cache');
const order = /const WKEYS = \[([^\]]+)\]/.exec(arena)[1].match(/'\w+'/g).join(); assert.equal(/const WEAPONS = \[([^\]]+)\]/.exec(pub)[1].match(/'\w+'/g).join(), order, 'ordem das armas');
for (const v of ['arena.js', 'maps.js']) assert.equal(new Set([...(html + arena + pub).matchAll(new RegExp(`import\\('\\./${v}(\\?v=\\d+)`, 'g')), ...(html + arena + pub).matchAll(new RegExp(`from '\\./${v}(\\?v=\\d+)`, 'g'))].map(m => m[1])).size, 1, v + ' importado com versões diferentes');
assert.match(pub, /wss:\/\/arena\.neewhonor\.com\/oficial-ws/);
assert.match(html, /if\(!solo&&!pubLink\)\{/, 'arena pública não conta no ranking');
assert.match(html, /running&&!solo&&!pubLink;\$\('bShop'\)/, 'loja com NeewCoin desligada na arena pública');
console.log('PASS: arena pública (cache, armas, versões, ranking e loja)');
