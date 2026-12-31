// Dicas do carregamento: cada modo e aparelho só recebe dicas que valem para ele
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
(async () => {
  global.window = {}; const { tipsFor } = await import(pathToFileURL(path.join(__dirname, '..', 'loading-tips.js')));
  const pub = { pub: true, nade: true, run: true, slide: true, heal: true, field: true }, all = (o, pc) => tipsFor(o, pc).join('\n');
  for (const lang of ['pt', 'en', 'es']) { window.NHI18N = { lang };
    for (const o of [{}, pub, { ...pub, one: true }, { ...pub, one: true, ext: 10000 }, { team: true, field: true, nade: true, run: true, slide: true }]) for (const pc of [true, false]) {
      const t = tipsFor(o, pc); assert.ok(t.length >= 8); assert.equal(new Set(t).size, t.length); for (const s of t) assert.ok(s && s.length < 150 && !/undefined|NaN/.test(s), s);
    }
    assert.doesNotMatch(all({ ...pub, ext: 10000 }, false), /Shift|\b[RGHCXQE]\b(?! )|1 (a|to) 6/, 'sem tecla no celular');
  }
  window.NHI18N = { lang: 'pt' };
  assert.match(tipsFor({ ...pub, one: true, ext: 10000 }, false)[0], /Extrair e fique 10 s/); assert.match(tipsFor({ ...pub, one: true }, true)[0], /uma vida só/);
  assert.doesNotMatch(all({ run: true }, true), /barreira|recarga de vida|caixa de munição|deslizar|granada|companheiros/i); assert.doesNotMatch(all(pub, true), /círculo para sair|uma vida só/);
  console.log('dicas ok');
})().catch(e => { console.error(e); process.exit(1); });
