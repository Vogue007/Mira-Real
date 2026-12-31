// Atalhos de arma no computador: teclas 1 a 6 e roda do mouse / touchpad
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), html = read('index.html'), arena = read('arena.js');
assert.match(html, /setWp:setWeapon/); assert.match(html, /\(\?:Digit\|Numpad\)\(\[1-6\]\)/);
const src = /const WHEEL = [\s\S]*?\n\}\n/.exec(arena)[0], K = ['pistol', 'rifle', 'sniper', 'mpistol', 'smg', 'carbine'];
let wp = 'pistol', play = true, t = 0; const input = { locked: true };
const onWheel = vm.runInNewContext(src + 'onWheel', { WKEYS: K, input, inPlay: () => play, ctx: { wp: () => wp, setWp: k => { wp = k; } } });
const ev = (dt, deltaY, o) => { t += dt; onWheel({ timeStamp: t, deltaY, deltaX: 0, deltaMode: 0, ...o }); };
const swipe = s => { for (let i = 0; i < 70; i++) ev(i ? 16 : 1000, s * Math.max(1, 30 * Math.exp(-i / 18))); };
swipe(1); assert.equal(wp, 'rifle', 'um gesto no touchpad troca uma arma só');
swipe(-1); assert.equal(wp, 'pistol'); ev(400, -100); assert.equal(wp, 'carbine', 'dá a volta');
ev(400, 0, { deltaX: 100, shiftKey: true }); assert.equal(wp, 'pistol', 'correndo com Shift');
ev(400, 5); assert.equal(wp, 'pistol', 'toque leve não troca'); ev(400, 100, { ctrlKey: true }); assert.equal(wp, 'pistol', 'zoom não troca');
play = false; ev(400, 100); assert.equal(wp, 'pistol', 'com menu aberto não troca'); play = true; input.locked = false; ev(400, 100); assert.equal(wp, 'pistol', 'mouse solto não troca');
console.log('atalhos de arma ok');
