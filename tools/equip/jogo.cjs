// Abre o jogo de verdade num navegador para conferir a central de equipamento. T = pasta do pacote three 0.170.0
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright'), R = path.join(__dirname, '../..');
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
exports.up = async T => {
  const s = http.createServer((q, r) => { const f = path.join(R, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }); await new Promise(f => s.listen(0, f));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = async (w, h, o = {}) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', deviceScaleFactor: o.dpr || 1, hasTouch: !!o.touch, reducedMotion: o.calmo ? 'reduce' : 'no-preference' }), p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.route(u => u.hostname !== 'localhost', r => { const m = r.request().url().split('three@0.170.0/')[1]; return m ? r.fulfill({ body: fs.readFileSync(path.join(T, m.split('?')[0])), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }) : r.abort(); });
    await p.addInitScript(o => { try { if (!localStorage.nh_teste) { localStorage.nh_teste = 1; if (!o.visita) localStorage.mr_profile = JSON.stringify({ name: 'Teste', uid: 'eu', char: o.char || 'atlas', color: '#e53935' }); localStorage.mr_wp = o.arma || 'smg'; localStorage.nh_skin = o.skin || ''; localStorage.nh_lang = o.lang || 'pt'; } sessionStorage.nh_intro = '1'; } catch (e) {} }, o);
    await p.goto(`http://localhost:${s.address().port}/`, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.NHLobbyBridge && document.getElementById('nhArsenalBtn').onclick);
    p.abrir = async m => { await p.evaluate(m => document.getElementById(m === 'weapon' ? 'nhArsenalBtn' : 'nhOperatorTag').click(), m); await p.pronto(); }; p.pronto = () => p.waitForFunction(() => !document.querySelector('#geStage.wait'), null, { timeout: 90000 }); return p;
  };
  return { page, stop: async () => { await b.close(); s.close(); } };
};
