// Central de equipamento: só "Equipar" troca o equipamento, e a tela não mexe em preço, posse, rede ou carteira.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html'), gear = read('nh-gear.js'), lobby = read('nh-lobby.js'), sw = read('sw.js'), i18n = read('i18n.js'), css = read('nh-gear.css');
const dlg = html.slice(html.indexOf('<dialog id="nhInspect"'), html.indexOf('<dialog id="nhFeedbackDialog"'));
for (const id of new Set([...gear.matchAll(/\$\('(\w+)'\)/g)].map(m => m[1]))) assert(dlg.includes(`id="${id}"`), 'falta na tela: ' + id);
assert.equal(gear.match(/api\.equip\w+\(/g).length, 2); assert(gear.indexOf('api.equipCharacter(') > gear.indexOf('async function equip()') && gear.indexOf("$('nhInspectClose').onclick") > gear.indexOf('api.equipWeapon('));
assert(!/NHW|localStorage|skinBuy|skinEquip|XMLHttp|mqtt/.test(gear));
assert(lobby.includes("gear.show('weapon')") && lobby.includes("gear.show('character')") && html.includes("nh-lobby.js?v=17"));
for (const k of ['pistol', 'mpistol', 'rifle', 'sniper', 'smg', 'carbine', 'luna', 'raven', 'atlas', 'maya', 'kaio']) { const f = `assets/equip/${k}.webp`; assert(fs.existsSync(path.join(root, f)) && sw.includes(`'${f}'`), f); }
for (const f of ['nh-gear.js', 'nh-gear.css']) assert(sw.includes(`'${f}'`), f);
assert(!/#nhInspect/.test(read('nh-lobby.css') + read('nh-game.css') + read('nh-fit.css')), 'estilo antigo da janela');
assert(/orientation:portrait/.test(css) && /prefers-reduced-motion/.test(css) && css.includes('safe-area-inset'));
for (const t of ['Pausar caminhada', 'Girar arma', 'Ampliar', 'Arsenal virtual', 'Não deu para equipar. O equipamento anterior continua em uso.', 'Caminhada ainda não disponível para este operador.', 'Modelo 3D indisponível. Você ainda pode selecionar o equipamento.']) assert(new RegExp(`['"]=?${t}['"]`).test(i18n), 'tradução: ' + t);
console.log('PASS: central de equipamento (botões, troca só ao equipar, imagens, cache e traduções)');
