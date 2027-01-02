// Telas das salas (câmera, desafio privado, treino e arenas públicas): desenho novo, regras no servidor.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html'), sw = read('sw.js'), i18n = read('i18n.js'), rooms = read('real-rooms.js'), arena = read('public-arena.js'), queue = read('public-queue.js'), ext = read('public-extraction.js');
const cam = html.slice(html.indexOf('<dialog id="camDlg"'), html.indexOf('</dialog>', html.indexOf('<dialog id="camDlg"'))), all = cam + rooms + arena + queue + ext;
// nada da demonstração do pacote nem do simulador dentro do jogo
assert(!/simulador|window\.SIM|demoBalance/.test(all + sw)); assert(!/\bapostas?\b/i.test(cam + read('nh-rooms.css')), 'palavra proibida');
// cache da instalação e imagens
for (const f of ['nh-rooms.css', ...['vale', 'morro', 'industrial', 'amigos'].map(k => `assets/salas/${k}.webp`)]) { assert(fs.existsSync(path.join(root, f)), f); assert(sw.includes(`'${f}'`), 'cache: ' + f); }
assert(html.includes('nh-rooms.css?v='));
// criar não debita e não repete; pagar passa pela confirmação e só vai ao servidor uma vez
const create = rooms.slice(rooms.indexOf("$('srCreate').onclick"), rooms.indexOf("$('srInvite').onclick")); assert(create.includes('if (making || room) return') && !/t: 'pay'/.test(create));
assert.equal(rooms.split("t: 'pay'").length, 3, 'pagar só pela confirmação ou pelo convite aceito'); assert(rooms.includes("$('srPay').disabled = paying || !me"));
// treino: uma entrada por mapa, como no pacote
assert(/10/.test(arena) && arena.includes('nh_mapa'));
// textos novos traduzidos
for (const t of ['Voltar aos modos', 'Sem uso de NC', 'Resumo', 'Entrada individual', 'Já inclui a entrada de volta.', 'Amigos salvos', 'Formação', 'Melhor de três', 'Configurar sala']) assert(i18n.includes(`["=${t}", `), 'tradução: ' + t);
console.log('PASS: telas das salas (imagens, cache, entrada única, sem dados de exemplo e traduções)');
