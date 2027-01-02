// NeewHonor City: desligada por padrão, separada do jogo, e um mapa em que dá para andar sem cair na água nem ficar preso.
const fs = require('fs'), path = require('path'), assert = require('assert'), { pathToFileURL } = require('url'), root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
(async () => {
  const html = read('index.html'), cfg = read('config.js'), cod = ['city.js', 'scene.js', 'mundo.js', 'layout.js', 'garagem.js', 'residencia.js'].map(f => read('city/' + f)).join('\n');
  assert.match(html, /<button id="bCity" type="button" hidden>/); assert.match(cfg, /city: false/, 'a cidade não liga sozinha no site oficial'); assert.match(html, /\[\?&\]city=1/, 'endereço de teste'); assert(!/city\//.test(read('sw.js')), 'nada da cidade no pacote inicial do jogo');
  assert(!/NHW|supabase|fetch\(['"`]https?:|WebSocket|meshy\.ai|api[_-]?key/i.test(cod), 'a cidade não fala com carteira, servidor ou serviço externo');
  for (const m of cod.matchAll(/from '(\.[\w./-]+)\?v=\d+'/g)) assert(fs.existsSync(path.join(root, 'city', m[1])), m[1]);
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'cidade-')); for (const f of ['layout', 'mundo']) fs.writeFileSync(path.join(tmp, f + '.mjs'), read(`city/${f}.js`).replace("./layout.js?v=1", './layout.mjs'));
  const L = await import(pathToFileURL(path.join(tmp, 'layout.mjs'))), { criaMundo } = await import(pathToFileURL(path.join(tmp, 'mundo.mjs'))), info = JSON.parse(read('city/assets/cidade.json')), M = criaMundo(info), tam = p => p.reduce((s, q, i) => i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0, 0);
  for (const g of L.GENTE) assert(fs.existsSync(path.join(root, g.m.includes('/') ? g.m + '.glb' : `club/assets/gente/${g.m}.glb`)), g.m);
  const clipes = f => { const b = fs.readFileSync(path.join(root, f)), n = b.readUInt32LE(0); return Object.keys(JSON.parse(b.subarray(4, 4 + n)).clips); }, tem = new Set([...clipes('club/assets/movimentos.bin'), ...clipes('city/assets/andar.bin')]); for (const g of L.GENTE) for (const c of g.clipes || []) assert(tem.has(c), 'movimento que não existe: ' + c);
  const tempos = []; for (const l of L.LUGARES) {
    const [x, z, yaw] = l.volta; assert.notEqual(M.chao(x, z, 0), null, l.id + ': volta na água'); const [a, b] = M.empurra(x, z, 0); assert(Math.hypot(a - x, b - z) < .05, l.id + ': ponto de volta dentro de obstáculo');
    if (l.porta) { assert(Math.hypot(l.porta[0] - x, l.porta[1] - z) > 1.4, l.id + ': volta colada na porta'); assert(Math.cos(yaw - Math.atan2(l.porta[0] - x, l.porta[1] - z)) > .9, l.id + ': quem sai tem de olhar para fora'); }
    const c = M.caminho([0, 8], [x, z]); assert(c, l.id + ': sem caminho a pé'); tempos.push([l.nome, +(tam(c) / L.CORRER).toFixed(1)]); assert(tam(c) / L.CORRER < 20, l.id + ' longe demais'); }
  // passeio ao acaso: 40 pessoas, 3 minutos cada, sempre em terra e sempre com saída
  let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647; let preso = 0; for (let n = 0; n < 40; n++) { const l = L.LUGARES[n % L.LUGARES.length]; let [x, z] = l.volta, y = 0, a = r() * 6.3; for (let i = 0; i < 1800; i++) { if (i % 25 === 0) a = r() * 6.3; [x, z, y] = M.anda(x, z, y, Math.cos(a) * .39, Math.sin(a) * .39); const h = M.chao(x, z, y); assert(Number.isFinite(x + z + y) && h !== null && y > -.3, `saiu do chão em ${x}, ${z}, ${y}`); }
    let m = 0; for (let k = 0; k < 16; k++) { const [u, v] = M.anda(x, z, y, Math.cos(k * .3927) * .2, Math.sin(k * .3927) * .2); m = Math.max(m, Math.hypot(u - x, v - z)); } if (m < .1) { preso++; console.log('preso em', x.toFixed(2), z.toFixed(2), y); } } assert.equal(preso, 0);
  const peso = d => fs.readdirSync(d, { withFileTypes: true }).reduce((t, e) => t + (e.isDirectory() ? peso(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0), mb = peso(path.join(root, 'city')) / 1048576; assert(mb < 16, 'cidade pesada demais: ' + mb);
  fs.rmSync(tmp, { recursive: true }); console.log('PASS: cidade (desligada por padrão, isolada, caminhos, volta às portas, passeio ao acaso)', mb.toFixed(1) + ' MB', JSON.stringify(tempos));
})().catch(e => { console.error(e); process.exit(1); });
