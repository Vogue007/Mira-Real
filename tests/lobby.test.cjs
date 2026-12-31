// Lobby: tudo o que a tela inicial fazia continua ligado, e o que é novo só desenha.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html'), sw = read('sw.js'), i18n = read('i18n.js'), css = read('nh-home.css'), hero = read('lobby-hero.js'), pose = read('lobby-pose.js'), lobby = read('nh-lobby.js');
const menu = html.slice(html.indexOf('<!-- MENU'), html.indexOf('<dialog id="nhInspect"'));
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), [], 'id repetido');
for (const id of ['bWallet', 'hubAv', 'hubEdit', 'hubDot', 'pStats', 'bRejoin', 'bQuick', 'bCreate', 'bCode', 'joinForm', 'joinCode', 'bJoin', 'menuErr', 'bProg', 'progDot', 'nhOperatorTag', 'nhArsenalBtn', 'bGuestAcc']) assert(menu.includes(`id="${id}"`), id);
for (const t of ['rank', 'miss', 'pass', 'skin']) assert(menu.includes(`data-t="${t}"`) && html.includes(`data-t="${t}" type="button" role="tab"`), 'aba ' + t);
assert(html.includes("$('seTabs').onclick") && html.includes('openProg(b.dataset.t)'));
// saldo desconhecido nunca vira zero
assert(html.includes("load:'Carregando saldo…'") && html.includes("err:'Saldo indisponível'") && /if\(ok\)\{\$\('wBal'\)/.test(html));
// código: o erro não apaga o que foi digitado, e colar o convite inteiro serve
assert(!/menuErr[^\n]{0,80}\$\('joinCode'\)\.value=''/.test(html));
const rx = new RegExp(/m=\/(#\(.*?\\b)\/\.exec\(t\)/.exec(html)[1]);
assert.equal(rx.exec('Vem https://neewhonor.com/#FX5L agora')[1], 'FX5L'); assert.equal(rx.exec('https://neewhonor.com/#AB12CD')[1], 'AB12CD');
// operador: as seis armas e os cinco operadores têm pose, e nada fala com rede, carteira ou partida
for (const k of ['pistol', 'mpistol', 'rifle', 'sniper', 'smg', 'carbine']) assert(new RegExp(`${k}: \\{ R:`).test(pose) && new RegExp(`${k}: \\['`).test(hero), k);
for (const k of ['luna', 'raven', 'atlas', 'maya', 'kaio']) assert(hero.includes(k + ': {'), k);
assert(!/NHW|ARENA|fetch\(|mqtt|localStorage/.test(hero + pose));
assert(lobby.includes('reduced.matches') && lobby.includes("menu.classList.contains('on')") && css.includes('prefers-reduced-motion'));
for (const f of ['nh-home.css', 'lobby-hero.js', 'lobby-pose.js', 'assets/lobby/hangar.webp']) assert(sw.includes(`'${f}'`) && fs.existsSync(path.join(root, f)), f);
for (const t of ['Escolha o modo de jogo', 'Entrar com código', 'Carregando saldo…', 'Saldo indisponível', 'Prêmio para receber']) assert(i18n.includes(`['${t}'`), 'tradução: ' + t);
console.log('PASS: lobby (funções ligadas, saldo, código, operadores, armas, cache e traduções)');
