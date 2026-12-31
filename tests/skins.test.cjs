// Skins: identificadores fixos, arquivos no lugar, cache e nada de equipar sem o servidor.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), has = f => assert(fs.existsSync(path.join(root, f)), f);
global.window = {}; require('../skins-catalog.js'); const S = window.NHSKINS;
assert.equal(S.length, 24); assert.equal(new Set(S.map(s => s.code)).size, 24);
assert.deepEqual(S.slice(0, 5).map(s => s.code), ['', 'skin_camo', 'skin_neon', 'skin_gold', 'skin_recruit']);
assert.deepEqual(S.filter(s => s.level === 6).map(s => s.name), ['Leviatã', 'Fênix Solar', 'Obelisco']);
S.forEach((s, i) => { assert.equal(s.num, String(i + 1).padStart(2, '0')); for (const k of ['', '_m', '_s', '_b', '_t', '_l']) has(`assets/skins/${s.num}${k}.webp`);
  if (s.code) { assert(s.paint, s.name); has(`assets/skins/pintura/${s.num}.webp`); if (s.paint.motif) has(`assets/skins/pintura/${s.num}_d.webp`); } if (i > 4) assert.match(s.code, /^skin_[a-z]+_v\d+$/); });
const sw = read('sw.js'), html = read('index.html'), ui = read('skins-ui.js'), i18n = read('i18n.js');
for (const f of ['skins-catalog.js', 'skins-ui.js', 'skin-viewer.js', 'weapon-paint.js']) assert(sw.includes(`'${f}'`), f);
assert(html.indexOf('skins-catalog.js') < html.indexOf('skins-ui.js')); assert.match(html, /W\.skinEquip\(i\.code\|\|null\)/); assert.match(html, /W\.skinBuy\(i\.code\)/);
assert(!/skinEquip|skinBuy|setSkin/.test(ui), 'a tela não equipa nem compra por conta própria'); for (const s of S) assert(i18n.includes(s.desc), 'tradução: ' + s.desc);
console.log('PASS: 24 skins (códigos, arquivos, cache, traduções e regra do servidor)');
// A skin de cada jogador aparece na arma dele para os outros
{
  const arena = read('arena.js'), peer = read('peer-paint.js'), sql = read('supabase/migrations/20261231060000_skins_of.sql');
  assert(sw.includes("'peer-paint.js'")); assert.match(arena, /A\.paint = PEERPAINT\.of\(P\.name\)/); assert.match(arena, /paint: PEERPAINT\.sample/, 'a pintura precisa ser preparada no carregamento');
  assert.match(arena, /!p\.npc && !ctx\.solo/, 'NPC não tem conta: não pergunta skin'); assert.match(read('wallet.js'), /rpc\('skins_of'/); assert.match(sql, /revoke all[^;]*from public, anon/);
  const v = new Set([peer, read('vm3d.js'), read('lobby-hero.js'), read('skin-viewer.js')].map(t => t.match(/weapon-paint\.js(\?v=\d+)/)[1])); assert.equal(v.size, 1, 'weapon-paint.js com versões diferentes');
}
