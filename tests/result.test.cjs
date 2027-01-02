// Telas de resultado: só mostram o que receberam, com uma cena só, e nada delas mexe em saldo, rede ou pedido de partida.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html'), res = read('public-result.js'), cena = read('result-stage.js'), sv = read('public-survival.js'), sw = read('sw.js'), css = read('nh-result.css');
for (const f of ['nh-result.css', 'result-stage.js', 'public-result.js', 'assets/sfx/vitoria.mp3', 'assets/sfx/derrota.mp3', 'assets/lobby/hangar.webp']) assert(fs.existsSync(path.join(root, f)) && sw.includes(`'${f}'`), 'fora do cache: ' + f);
assert.doesNotMatch(res + cena, /NHW\b|supabase|wallet\.js|WebSocket|\bsend\(/, 'a tela não fala com servidor nem com a carteira'); assert.doesNotMatch(res, /r\.(entry|fee|balance|prize) [-+/] |(entry|fee|balance) \* /, 'a tela não calcula valores');
assert(html.includes('nh-result.css?v=') && !/#pubResult|\.pr(Hero|Rays|Prize)|onda 1/.test(read('public-arena.css') + read('nh-fit.css') + read('public-extraction.css')) && !/#end\b/.test(read('nh-lobby.css') + read('nh-fit.css')), 'estilos antigos do resultado');
assert.equal(new Set([...(res + html).matchAll(/result-stage\.js(\?v=\d+)/g)].map(m => m[1])).size, 1, 'result-stage.js com versões diferentes');
assert.match(res, /win \|\| lose \|\| r\.kind === 'safe' \? r\.kind : 'off'/, 'resultado desconhecido fica neutro'); assert.match(sv, /odd \? 'off'/);
assert.match(res, /now - born < 700 \|\| now - pressed < 500/, 'toque de tiro e toque duplo'); assert.match(cena, /removeEventListener\('visibilitychange', hidden\)/);
for (const t of ['NHFigure', 'assets/cards/']) assert(cena.includes(t), 'operador 3D e recorte de reserva'); assert(read('nh-lobby.js').includes('window.NHFigure='));
for (const m of read('index.html').matchAll(/CHARS=\[[\s\S]*?\];/g)) for (const c of m[0].matchAll(/\['\w+','[^']+','(\w+)'/g)) assert(fs.existsSync(path.join(root, `assets/cards/${c[1]}_s.webp`)), c[1]);
assert(/max-aspect-ratio:1\/1/.test(css) && /prefers-reduced-motion/.test(css) && css.includes('safe-area-inset-bottom'));
for (const id of ['endT', 'endSub', 'endPrize', 'score', 'contestBox', 'clipBox', 'nhRetryQuick', 'bChallenge', 'bAgain', 'bMenu']) assert(html.includes(`id="${id}"`), id);
for (const t of ['DERROTA', 'VITÓRIA', 'PARTIDA ENCERRADA', 'Você foi eliminado.', 'Eliminações', 'Escolher outra arena']) assert(read('i18n.js').includes(t), 'tradução: ' + t);
console.log('PASS: telas de resultado (valores recebidos, cena única, cache, toques e reservas)');
