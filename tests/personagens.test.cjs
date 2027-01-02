// Catálogo de personagens: a lista, o arquivo, o retrato, o banco e a página falam dos mesmos nove, e a tela só compra pelo banco.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const L = JSON.parse(read('tools/personagens/lista.json')), page = read('personagens.js'), sql = read('supabase/migrations/20270111000000_nh_personagens.sql'), lift = read('prone-ground.js'), i18n = read('i18n.js'), look = read('look.js'), gear = read('nh-gear.js');
assert.equal(new Set(L.map(p => p.code)).size, 9); assert.equal(page.match(/^ {2}[a-z]+: \['/gm).length, 9);
const MOVES = ['Walking', 'Running', 'Prone_Idle', 'Cautious_Crouch_Walk_Forward_inplace', 'Squat_Stance', 'Death_Shot', 'Run_Jump', 'Vault_Obstacle', 'Slide'];
for (const p of L) {
  assert(page.includes(`${p.code}: ['${p.name}', '${p.sub}', '${p.sex}']`), p.code); assert(sql.includes(`'${p.code}'`) && lift.includes(`'look|p|${p.code}'`) && i18n.includes(`"=${p.sub}"`), p.code); assert(fs.existsSync(path.join(root, `assets/equip/${p.code}.webp`)));
  const g = fs.readFileSync(path.join(root, `models/chars/${p.file}.glb`)), j = JSON.parse(g.subarray(20, 20 + g.readUInt32LE(12))), bones = new Set(j.skins[0].joints.map(n => j.nodes[n].name.replace(/^mixamorig:?/, '')));
  assert(g.length < 1.5e6, 'arquivo grande: ' + p.code); assert('_TINT' in j.meshes[0].primitives[0].attributes); assert.deepEqual(j.animations.map(a => a.name).sort(), [...MOVES].sort(), p.code);
  for (const h of ['Left', 'Right']) for (const b of ['ToeBase', ...['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].flatMap(f => [1, 2, 3].map(n => 'Hand' + f + n))]) assert(bones.has(h + b), p.code + ' sem ' + h + b); // a pose com a arma e o Club precisam de todos
}
assert(/persona_config[\s\S]*catalog_on boolean not null default false/.test(sql), 'nasce desligado'); assert(read('config.js').includes('personagens: true') && page.includes('NH_CONFIG?.personagens'));
assert.equal(page.match(/'persona_buy'/g).length, 1); assert(page.indexOf("'Comprar personagem'") < page.indexOf("'persona_buy'")); assert(page.includes('p_price: now.price') && !/persona_/.test(gear));
assert(read('club/club.js').includes('people.operator(`p|${v.persona}|${v.body}`)') && look.includes('v?.persona &&')); for (const f of ['personagens.js', 'nh-gear.js']) assert(read('sw.js').includes(`'${f}'`), f);
console.log('personagens ok');
