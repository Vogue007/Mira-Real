// Toques no menu: fechar uma janela e tocar logo em outro botão vale; toque duplo no mesmo lugar não aciona duas vezes.
const fs = require('fs'), path = require('path'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const code = html.match(/let lastTouch=0,lastTap=[\s\S]*?\{passive:false\}\);/)[0];
let now = 1000, end; const run = new Function('document', 'Date', 'state', code.replace(/!running/g, '!state.running'));
const state = { running: false }; run({ addEventListener: (t, f) => end = f }, { now: () => now }, state);
const tap = (wait, x, y, kind = 'button') => { now += wait; let ok = true; end({ target: { tagName: kind.toUpperCase(), closest: () => kind === 'button' ? {} : null }, changedTouches: [{ clientX: x, clientY: y }], preventDefault: () => ok = false }); return ok; };
assert(tap(1000, 800, 20), 'X da janela'); assert(tap(150, 500, 300), 'Jogar agora logo depois de fechar');
assert(!tap(100, 500, 300), 'toque duplo no mesmo lugar'); let n = 0; for (let i = 0; i < 12; i++) n += tap(150, 500, 300); assert(n >= 4, 'insistir funciona');
assert(tap(1000, 50, 200, 'div')); assert(!tap(100, 50, 200, 'div'), 'toque duplo no fundo não dá zoom'); assert(tap(50, 500, 300, 'input'), 'campo de texto livre');
state.running = true; assert(tap(1000, 10, 10)); assert(!tap(100, 500, 300), 'na partida continua como antes');
assert.match(html, /fresh&&performance\.now\(\)-usedAt>2e4&&!running/, 'atualização não recarrega em cima de quem está tocando');
console.log('menu-taps ok');
