// Escolha como jogar e Indique e ganhe: o desenho é novo, as regras continuam no servidor.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html'), sw = read('sw.js'), i18n = read('i18n.js'), aff = read('affiliate.js'), css = read('nh-modes.css') + read('affiliate.css');
const dlg = html.slice(html.indexOf('<dialog id="quickModeDlg"'), html.indexOf('<dialog id="camDlg"'));
for (const id of ['qmCamera', 'qmReal', 'qmPublic', 'qmFilas', 'qmRefer']) assert(dlg.includes(`role="radio" aria-checked="false" tabindex="-1" data-m="${id}"`) && dlg.includes(`<section class="qmPane" data-m="${id}"`) && dlg.includes(`id="${id}"`), id);
// escolher não abre, não debita e não pede câmera: isso é só do botão de cada modo
const pick = html.slice(html.indexOf('function qmPick('), html.indexOf('const VALE=!!')); assert(pick && !/import\(|NHW|getUserMedia|click\(\)/.test(pick));
// mapa do treino: mesma chave e mesmos códigos da arena
const codes = [...html.slice(html.indexOf('const QM_MAPS='), html.indexOf('function qmMap()')).matchAll(/\['(\w+)','/g)].map(m => m[1]);
assert.deepEqual(codes, [...read('honor-maps.js').matchAll(/key: '(\w+)'/g)].map(m => m[1])); assert(read('public-arena.js').includes("PICK = 'nh_mapa'") && html.includes("localStorage.setItem('nh_mapa',k)"));
// imagens existem; só as leves entram no cache da instalação
for (const f of new Set([...(dlg + css).matchAll(/assets\/[\w/.-]+\.(?:webp|png|jpg)/g)].map(m => m[0]).concat(codes.flatMap(k => [`assets/modos/${k}.webp`, `assets/modos/m-${k}.webp`])))) assert(fs.existsSync(path.join(root, f)), f);
assert(sw.includes("'nh-modes.css'") && sw.includes("'assets/modos/m-vale.webp'") && !sw.includes("'assets/modos/vale.webp'") && !sw.includes('simulador'));
// indicações: nada fixo da prévia, um endereço só, e valores sempre do banco
assert(!/TVLEFQ|simulador|AFSIM|08\/01\/2027/.test(aff + html)); assert.equal(aff.split("'?c='").length, 2, 'um endereço só');
assert.match(html, /affiliate\.js\?v=4/); assert(aff.includes('affiliate.css?v=4') && html.includes('openModes:()=>openQuickModes(true)'));
assert(aff.includes("STORE.filter(k => home?.origins[k] && (home.policy.store ||") && aff.includes('if (s && store().length) item(LOJA()'), 'loja e gastos só aparecem quando o banco manda'); assert(!/localStorage/.test(aff));
for (const m of aff.matchAll(/\bL\(('(?:[^'\\]|\\.)*'), ('(?:[^'\\]|\\.)*')(, ')?/g)) assert(m[3], 'falta espanhol: ' + m[1]);
for (const t of [...dlg.matchAll(/<p>([^<]+)<\/p>|<span(?: id="\w+")?>([^<]+)<\/span><\/(?:span|div)>/g)].map(m => m[1] || m[2])) assert(i18n.includes(t), 'tradução: ' + t);
console.log('PASS: modos e indicações (servidor decide, mapas, imagens, cache e traduções)');
// Os ajustes de gráfico da arena também usam data-q: os títulos dos modos só podem mexer nas próprias janelas (senão o Jogar agora não abre depois do treino).
{ const qs = html.match(/function qmTitles\(\)\{.*?querySelectorAll\('([^']+)'\)/)[1]; for (const q of qs.split(',')) assert.match(q, /^#(quickModeDlg|camDlg) \[data-q\]$/);
  const keys = [...html.slice(html.indexOf('<dialog id="quickModeDlg"')).matchAll(/data-q="(\w+)"/g)].map(m => m[1]), known = html.match(/const QM_T=\{.*?\};/)[0]; assert(keys.length); for (const k of keys) assert(known.includes(k + ':['), k); }
