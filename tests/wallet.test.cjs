// Carteira: a tela pede, o servidor decide. Nada de preço, taxa ou exemplo fixo, e toda frase tem tradução.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const ui = read('nh-wallet.js'), html = read('index.html'), sw = read('sw.js'), i18n = read('i18n.js'), w = read('wallet.js');
new vm.Script(ui);
assert(!/supabase|fetch\(|5[.,]68|simulador/.test(ui), 'a tela não fala direto com o banco nem traz cotação fixa'); assert(!html.includes('simulador.js') && !sw.includes('simulador.js'), 'o simulador fica fora do jogo');
assert.deepEqual([...ui.matchAll(/localStorage\.setItem\('(\w+)'/g)].map(m => m[1]), ['nh_hide'], 'só a escolha do olho fica no aparelho');
// comprar e sacar: consulta de novo antes de confirmar, e só dentro da revisão
assert(ui.indexOf('W.buyQuote(coins)') > 0 && ui.indexOf('W.buyQuote(coins)') < ui.indexOf('W.deposit(')); assert(ui.indexOf('function reviewWd') < ui.indexOf('W.withdraw(')); assert.equal(ui.split('W.deposit(').length, 2); assert.equal(ui.split('W.withdraw(').length, 2);
assert.match(w, /rpc\('history', \{ p_limit: 100 \}\)/); assert(html.indexOf('src="nh-wallet.js') < html.indexOf('NHWalletUI({')); assert.match(html, /if\(id!=='wallet'&&\$\('wDlg'\)\.open\)/, 'janela aberta não pode travar outra tela');
for (const f of ['nh-wallet.js', 'nh-wallet.css', 'assets/carteira/nx.webp']) assert(sw.includes(`'${f}'`) && fs.existsSync(path.join(root, f)), f);
for (const id of new Set([...ui.matchAll(/\$\('((?:w|rg)[A-Za-z0-9]+)'\)/g)].map(m => m[1]))) assert(html.includes(`id="${id}"`) || ui.includes(`id="${id}"`), id);
// nomes do extrato e das situações
const block = i18n.slice(i18n.indexOf('// Carteira (nh-wallet.js)')); for (const t of [...ui.matchAll(/(?:note|warn)\('([^']+)'\)/g)].map(m => m[1])) assert(block.includes(`["=${t}"`) || i18n.includes(`'${t}'`) || i18n.includes(`"${t}"`), 'tradução: ' + t);
console.log('PASS: carteira (servidor decide, cotação conferida, cache e traduções)');
