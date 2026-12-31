// Agachado e parado, a animação não muda e o mixer não escreve nos ossos: o giro da mira não pode somar de um quadro para o outro.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'arena.js'), 'utf8');
const mix = new Function(`${/function mix\(A, dt\) \{[\s\S]*?\n\}/.exec(src)[0]}; return mix;`)();
const val = v => ({ v, copy(o) { this.v = o.v; }, clone() { return val(this.v); } });

test('com a animação parada, a pose volta à limpa antes de cada quadro', () => {
  const bone = { quaternion: val(1), position: val(0) }, A = { clean: [[bone, val(1), val(0)]], mixer: { update() {} } };
  for (let i = 0; i < 300; i++) { mix(A, .016); bone.quaternion.v += .1; assert.ok(Math.abs(bone.quaternion.v - 1.1) < 1e-9); }
});
test('com a animação andando, vale a pose nova que o mixer escreveu', () => {
  const bone = { quaternion: val(1), position: val(0) }, A = { clean: [[bone, val(1), val(0)]], mixer: { update() { bone.quaternion.v = 5; } } };
  mix(A, .016); assert.equal(bone.quaternion.v, 5); assert.equal(A.clean[0][1].v, 5);
});
test('todo quadro dos personagens passa por mix()', () => assert.equal(src.match(/A\.mixer\.update\(/g).length, 1));
