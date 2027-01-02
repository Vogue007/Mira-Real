// A roupa da NH Store no personagem: arena, lobby, operadores e resultados (look.js).
const fs = require('fs'), path = require('path'), assert = require('assert');
const at = f => path.join(__dirname, '..', f), read = f => fs.readFileSync(at(f), 'utf8'), look = read('look.js'), arena = read('arena.js'), lobby = read('nh-lobby.js'), gear = read('nh-gear.js');
// os dedos têm de ser do corpo que está no site: se corpo.*.glb mudar, rode tools/loja/maos.mjs
for (const s of 'mf') {
  const g = fs.readFileSync(at(`loja/assets/corpos/corpo.${s}.glb`)), j = JSON.parse(g.subarray(20, 20 + g.readUInt32LE(12))), no = j.nodes.find(n => n.name === 'corpo'), count = j.accessors[j.meshes[no.mesh].primitives[0].attributes.POSITION].count;
  const b = fs.readFileSync(at(`loja/assets/corpos/maos.${s}.bin`)), n = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + n)); assert.equal(h.vertices, count, 'dedos do corpo ' + s); assert.equal(h.juntas.length, 30); assert.equal(b.length, 4 + n + h.n * 10);
  for (let i = 0; i < h.n; i++) { const o = 4 + n + h.n * 2 + i * 8; assert(b.readUInt16LE(4 + n + i * 2) < count); let t = 0; for (let k = 0; k < 4; k++) { assert(b[o + k] <= 30); t += b[o + 4 + k]; } assert.equal(t, 255); }
  for (const p of ['camiseta-oversized-preta', 'calca-jeans-azul', 'tenis-branco']) assert(fs.existsSync(at(`loja/assets/pecas/${p}.${s}.glb`)), 'peça básica');
}
// quem decide o que aparece é o banco, e a altura é a dos operadores (área de acerto igual)
assert(look.includes("'criador_visual'") && look.includes('HEIGHT = 1.78') && arena.includes('1.78 / (bb.max.y - bb.min.y)'));
assert(/wearLook\(id, P\)/.test(arena) && /LOOK\.ask\(P\.name\)/.test(arena) && arena.includes('await dressRoom()')); assert(arena.includes("P.name = !p.npc && !ctx.solo ? p.name : ''"), 'NPC não pergunta look');
assert(lobby.includes('LOOK.dress(look,{walk:true})') && lobby.includes('look:dressed') && gear.includes('model(api.character())')); assert(read('sw.js').includes("'look.js'"));
const v = new Set([arena, lobby].map(t => t.match(/look\.js(\?v=\d+)/)[1])); assert.equal(v.size, 1, 'uma só cópia de look.js');
console.log('look ok');
