// Temporada (Ranking, Missões, Passe): a tela só desenha; receber, comprar e pontuar continuam no servidor.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const ui = read('season-ui.js'), html = read('index.html'), sw = read('sw.js'), css = read('nh-season.css'), sql = read('supabase/migrations/20261219000200_progress.sql'), i18n = read('i18n.js');
assert(!/passBuy|passClaim|missionClaim|NHW|supabase/.test(ui), 'a tela não recebe nem compra por conta própria');
for (const f of ['W.board(progScope)', 'W.missions()', 'W.missionClaim(b.dataset.m)', 'W.passInfo()', 'W.passBuy()', 'W.passClaim(+b.dataset.l,b.dataset.tr)', 'W.tournList()']) assert(html.includes(f), f);
assert(html.indexOf('skins-ui.js') < html.indexOf('season-ui.js'));
// toda missão que o servidor sorteia tem arte e tradução próprias, pelo tipo de objetivo
const MART = [...ui.matchAll(/\[\/\^(\w+)\/, '(m\d)'/g)].map(m => [m[1], m[2]]), defs = JSON.parse(sql.match(/select '(\[\{"id":"win2"[\s\S]*?\])'::jsonb/)[1]);
assert.equal(defs.length, 6);
for (const d of defs) { assert.equal(MART.filter(([k]) => d.id.startsWith(k)).length, 1, d.id); assert(i18n.includes(`['${d.txt}'`), 'tradução: ' + d.txt); }
for (const [k, m] of [['share', 'm0'], ['play', 'm1'], ['win', 'm2']]) assert.deepEqual(MART.find(a => a[0] === k), [k, m]);
for (const f of ['fundo', 'cup', 'ticket', 'nx', 'stack', 'm0', 'm1', 'm2', 'm3', 'm4', 'n1', 'n2', 'n3', 'luna', 'raven', 'atlas', 'maya', 'kaio']) assert(fs.existsSync(path.join(root, `assets/temporada/${f}.webp`)), f);
for (const f of ['season-ui.js', 'nh-season.css']) assert(sw.includes(`'${f}'`), f);
for (const f of sw.matchAll(/'(assets\/temporada\/[^']+)'/g)) assert(fs.existsSync(path.join(root, f[1])), f[1]);
assert(css.includes('prefers-reduced-motion'));
// o dia das missões vira à 0h UTC no servidor: a tela mostra essa hora no fuso de quem joga
assert(!/toda segunda/.test(ui) && ui.includes('next(7 * DAY, 4 * DAY)'), 'a semana do ranking também');
assert(!/enova\w* à meia-noite/.test(ui), 'a hora da renovação vem do relógio, não de um texto fixo');
assert(ui.includes("<span>Renovam às</span> ${reset()}</span>"));
// moedas mágicas: só depois do sim do servidor, sem segurar toques e sem mexer em saldo
const magic = read('coin-magic.js');
assert(/await W\.passClaim\([^;]*;nhToast\([^;]*;[^}]*nxMagic\(from,r\.promo\)/.test(html) && /await W\.missionClaim\([^;]*;nhToast\([^;]*;[^}]*nxMagic\(from,x\.reward\)/.test(html));
assert(/LIFE = 5\b/.test(magic) && magic.includes('prefers-reduced-motion') && !/NHW|supabase|Claim/.test(magic));
assert(/#coinMagic\{[^}]*pointer-events:none/.test(css) && !/#coinMagic\{[^}]*background/.test(css));
console.log('PASS: temporada (servidor manda, arte por objetivo, cache e traduções)');
