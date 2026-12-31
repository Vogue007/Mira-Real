// Tutoriais em vídeo: todo item da lista existe nos três idiomas, deitado, com a mesma duração e sem arquivo sobrando.
const assert = require('assert'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const w = {}; new Function('window', read('tutorials.js'))(w); const T = w.NH_TUTS, dir = path.join(root, 'assets/tutoriais');
const mp4 = f => { const b = fs.readFileSync(f), v = b.indexOf('mvhd'), scale = b.readUInt32BE(v + 16), dur = b.readUInt32BE(v + 20) / scale, t = b.indexOf('tkhd'), end = t - 4 + b.readUInt32BE(t - 4); return { dur, w: b.readUInt32BE(end - 8) >> 16, h: b.readUInt32BE(end - 4) >> 16, mb: b.length / 1e6, rapido: b.indexOf('moov') < b.indexOf('mdat') }; };
assert.strictEqual(T.length, 12); assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['en', 'es', 'pt'], 'só as pastas dos idiomas');
for (const l of ['pt', 'en', 'es']) assert.deepStrictEqual(fs.readdirSync(path.join(dir, l)).sort(), T.flatMap(([k]) => [k + '.jpg', k + '.mp4']).sort(), l);
for (const [k, time, title, text] of T) { assert.strictEqual(title.length, 3); assert.strictEqual(text.length, 3); const m = ['pt', 'en', 'es'].map(l => mp4(path.join(dir, l, k + '.mp4')));
  for (const x of m) { assert.ok(x.w === 1280 && x.h === 720, k + ' deitado'); assert.ok(x.rapido, k + ' começa sem baixar tudo'); assert.ok(x.mb < 8, k + ' leve'); assert.ok(Math.abs(x.dur - m[0].dur) < .5, k + ' mesma duração nos idiomas'); }
  const s = Math.round(m[0].dur); assert.strictEqual(time, Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'), k + ' duração na lista'); }
const html = read('index.html'); assert.ok(html.indexOf('i18n.js') < html.indexOf('tutorials.js') && read('sw.js').includes("'tutorials.js'")); assert.match(html, /addEventListener\('nhlang'/);
console.log('PASS: 12 tutoriais em 3 idiomas');
