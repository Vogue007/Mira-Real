// Arena pública: ligações entre a página, o cache e o servidor
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = read('index.html'), arena = read('arena.js'), pub = read('public-arena.js'), sw = read('sw.js');
for (const f of ['honor-kit.js', 'honor-parts.js', 'honor-vehicles.js', 'morro-shops.js', 'honor-build.js', 'honor-place.js', 'honor-maps.js', 'morro-layout.js', 'morro-map.js', 'industrial-layout.js', 'industrial-map.js', 'honor-play.js', 'room-maps.js', 'room-spawns.js', 'honor-map.js', 'honor-fx.js', 'honor-magic.js', 'honor-post.js', 'honor-sound.js', 'honor-field.js', 'honor-layout.js', 'honor-world.js', 'honor-config.js', 'public-arena.js', 'coin-fx.js', 'public-queue.js', 'public-arena.css', 'public-map.js', 'public-map-layout.js', 'public-minimap.js', 'light-models.js', 'heal-fx.js', 'public-replay.js', 'prone-ground.js']) assert(sw.includes(`'${f}'`), f + ' fora do cache');
const order = /const WKEYS = \[([^\]]+)\]/.exec(arena)[1].match(/'\w+'/g).join(); assert.equal(/const WEAPONS = \[([^\]]+)\]/.exec(pub)[1].match(/'\w+'/g).join(), order, 'ordem das armas');
for (const v of ['arena.js', 'maps.js']) assert.equal(new Set([...(html + arena + pub).matchAll(new RegExp(`import\\('\\./${v}(\\?v=\\d+)`, 'g')), ...(html + arena + pub).matchAll(new RegExp(`from '\\./${v}(\\?v=\\d+)`, 'g'))].map(m => m[1])).size, 1, v + ' importado com versões diferentes');
assert.match(pub, /wss:\/\/arena\.neewhonor\.com\/oficial-ws/);
assert.match(html, /if\(!solo&&!pubLink\)\{/, 'arena pública não conta no ranking');
assert.match(html, /running&&!solo&&!pubLink;\$\('bShop'\)/, 'loja com NeewCoin desligada na arena pública');
const banned = /apost(as?|ar|ad[oa]s?)\b|apuestas?\b/i, shown = t => t.replace(/06-aposta|'limites de aposta'/g, ''); // nome do arquivo de vídeo e aviso antigo do banco, trocado na tela
for (const f of ['index.html', 'i18n.js', 'admin/index.html']) assert.equal(banned.exec(shown(read(f)))?.[0], undefined, 'a palavra na tela é desafio: ' + f);
const vm3 = read('vm3d.js'), fx = read('combat-fx.js'), fv = /combat-fx\.js(\?v=\d+)/;
assert.equal(fv.exec(arena)[1], fv.exec(vm3)[1], 'combat-fx.js importado com versões diferentes: os efeitos não apareceriam'); assert(sw.includes("'combat-fx.js'"));
for (const n of /NAMES = \[([^\]]+)\]/.exec(fx)[1].match(/\w+/g)) assert(fs.existsSync(path.join(__dirname, '../assets/fx', n + '.efk')), 'falta o efeito ' + n);
assert.doesNotMatch(read('light-models.js').replace(/\/\/.*/g, ''), /userData/, 'modelo leve em userData quebra ao copiar o personagem');
assert.match(pub, /heals = m\.heals \?/, 'recarga de vida só aparece quando o servidor oferece');
// Salas públicas automáticas: desligadas no site oficial e sem nenhuma ligação com a carteira
assert.match(read('config.js'), /arenasValendo: 'wss:\/\/arena\.neewhonor\.com\/arenas-ws'/, 'arenas públicas valendo no servidor delas'); assert.doesNotMatch(read('config.js'), /arenaReal|arenaFilas|carteiraTeste/, 'sem a arena antiga nem as salas simuladas junto das arenas valendo');
assert.match(read('public-arena.js'), /fila && m\.login\) \{[^}]*\{[^}]*\} joinFila\(\); \}/, 'no site oficial a vaga pertence à conta');
assert.match(html, /id="qmFilas" type="button" hidden/); assert.doesNotMatch(read('public-queue.js'), /NHW\b|supabase|wallet\.js|fetch\(/i);
// Sobrevivência (Etapa 03): só com a permissão do servidor, só nas salas de teste e sem carteira
assert.match(pub, /if \(fila && m\.survival\) loadSurvival\(\)/); assert(sw.includes("'public-survival.js'")); assert.doesNotMatch(read('public-survival.js'), /NHW\b|supabase|wallet\.js|fetch\(/i);
assert.doesNotMatch(read('config.js'), /surviv|sobreviv/i, 'desligada no site oficial');
// Carteira de teste (Etapa 04): no site oficial só pela conta e pela conexão das salas, nunca por um endereço próprio; sem a carteira de verdade e sem serviços de pagamento
assert.match(read('public-wallet.js'), /async desempenho\(/); assert.doesNotMatch(read('public-wallet.js').match(/async desempenho\([\s\S]*?\n  \},/)[0], /go\('loja'\)|go\('saque'\)/, 'o painel de desempenho não oferece compra ao lado do gráfico'); assert.doesNotMatch(read('config.js'), /carteiraTeste(?!: 'conta')/, 'no site oficial, só a simulação por conta'); assert.match(pub, /line && TESTE && !CT/); assert.match(read('public-wallet.js'), /const CONTA = API === 'conta'; export const on = !!API && \(CONTA \|\| !OFFICIAL\)/); assert.doesNotMatch(read('public-wallet.js'), /NHW\b|supabase|wallet\.js|stripe|peach|https?:/i); assert.doesNotMatch(read('public-wallet.js'), /Saque realizado/i); for (const f of ['public-wallet.js', 'public-wallet.css']) assert(sw.includes(`'${f}'`), f);
assert.equal(new Set([...(pub + read('public-survival.js')).matchAll(/public-result\.js(\?v=\d+)/g)].map(m => m[1])).size, 1, 'public-result.js com versões diferentes');
// Modo Extração: só com o aviso do servidor; sem ele, nada é baixado nem mostrado. Valendo NC, a pessoa lê que é da carteira antes de entrar
assert.match(pub, /if \(fila && m\.extraction && m\.survival\) loadExtraction\(\)/); assert.match(pub, /board\.cats\(m\.cats, X && m\.ext\)/); assert.doesNotMatch(read('config.js') + html, /extra[cç][aã]o|extraction/i, 'quem liga é o servidor');
for (const f of ['public-extraction.js', 'public-extraction.css', 'extraction-fx.js']) { assert(sw.includes(`'${f}'`), 'fora do cache: ' + f); assert.doesNotMatch(read(f), /NHW\b|supabase|wallet\.js|fetch\(/i); }
assert.doesNotMatch(read('public-queue.js') + pub + read('public-extraction.js'), /extracao-(vale|morro|industrial)/, 'mapa e valor da entrada vêm do servidor, não da página');
// Três mapas: cada categoria das Arenas públicas tem o seu, fixo, e quem manda é o servidor; no Treino Online o jogador escolhe
const lugares = [...read('honor-maps.js').matchAll(/key: '(\w+)', name: '([^']+)'.*?thumb: '([^']+)', entry: (\d+)/g)];
assert.deepEqual(lugares.map(m => [m[1], m[2], +m[4]]), [['vale', 'Vale Verde', 10], ['morro', 'Morro do Sol', 20], ['industrial', 'Área Industrial', 50]]);
for (const m of lugares) assert(fs.existsSync(path.join(__dirname, '..', m[3])) && sw.includes(`'${m[3]}'`), 'falta a imagem ' + m[3]);
for (const v of ['honor-maps.js', 'honor-place.js', 'honor-kit.js', 'honor-parts.js', 'honor-vehicles.js', 'morro-shops.js', 'honor-build.js', 'honor-layout.js', 'honor-world.js', 'honor-config.js', 'honor-fx.js', 'honor-post.js', 'honor-play.js']) { const found = new Set(); for (const f of fs.readdirSync(path.join(__dirname, '..')).filter(f => /^(honor|public|morro|industrial|arena|room|real|challenge)[\w-]*\.js$/.test(f))) for (const m of read(f).matchAll(new RegExp(`['"]\\./${v.replace('.', '\\.')}(\\?v=\\d+)`, 'g'))) found.add(m[1]); assert.equal(found.size, 1, v + ' importado com versões diferentes: ' + [...found]); }
assert.match(pub, /const choice = \(\) => !fila && !real && !!maps/, 'a escolha do mapa é só do Treino Online');
// Níveis dos NPCs: só no Treino Online e só quando o servidor oferece; o moderado é o treino de sempre e não vai no pedido
assert.match(pub, /const levels = \(\) => !fila && !real && !!niveis/, 'o nível é só do Treino Online'); assert.match(pub, /level: nivel\(\) !== 'moderado' \? nivel\(\) : undefined/);
// Onde há gente jogando: só no Treino Online, com a entrada confirmada como sempre
assert.match(pub, /const busy = \(\) => !choice\(\)/); assert.match(pub, /chosen\(\) === map\) confirmEntry\(\+entry\)/);
// Uma conta, um aparelho por vez no Treino Online: quando o servidor confere a conta, a página entra pela conta e nunca pela vaga guardada no navegador
assert.match(pub, /else if \(m\.login\) \{[^}]*joinTreino\(\); \} else if \(id\) send\(\{ t: 'resume'/); assert.match(pub, /dev: DEV, auto: auto \? 1 : undefined/); assert.match(pub, /'elsewhere', 'login', 'nick'\]\.includes\(m\.error\)/);
// Gemido de quem é atingido: todo personagem tem voz, e cada arquivo existe e fica guardado no aparelho
const voz = /const VOZ=\{([^;]+?)\},vozBuf/.exec(html)[1]; for (const c of ['luna', 'maya']) assert.match(voz, new RegExp(c + ":\\['f'")); for (const c of ['raven', 'atlas', 'kaio']) assert.match(voz, new RegExp(c + ":\\['m'"));
for (const s of 'fm') for (const n of [1, 2, 3, 4, 5, '-queda']) { const f = `assets/voz/${s}${n}.mp3`; assert(fs.existsSync(path.join(__dirname, '..', f)) && sw.includes(`'${f}'`), 'falta a voz ' + f); }
console.log('PASS: arena pública (cache, armas, versões, ranking e loja)');
