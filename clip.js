// Clipe automático do Neewhonor: grava os últimos segundos da partida (câmera ou arena + arma + HUD)
// em um canvas próprio, só no celular do jogador. Nada sobe para o servidor.
// Dois gravadores revezam a cada 20 s (defasados 10 s): no fim sempre existe um com 10 a 20 s de jogo.
(function () {
const KEY = 'nh_clip', PERIOD = 20000, FPS = 24, MAXSIDE = 854;
const $ = id => document.getElementById(id);
const logo = new Image(); logo.src = 'assets/logo.png';
let cv = null, g = null, stream = null, recs = [], timers = [], on = false, lastPaint = 0, mime = '', aud = null;
let opt = {}; // side (lado maior), fps e bps: a arena pública usa uma gravação mais leve

function enabled() { try { return localStorage.getItem(KEY) !== 'off'; } catch (e) { return true; } }
function setEnabled(v) { try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch (e) {} }
function pickMime(withAudio) {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return '';
  // MP4 primeiro: é o que TikTok, Instagram e WhatsApp aceitam sem converter
  const a = withAudio ? ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,opus', 'video/mp4;codecs=avc1,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus'] : [];
  for (const m of [...a, 'video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'])
    try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) {}
  return '';
}
function supported() { return !!pickMime(); }

// som do jogo (tiros, granadas, rádio): uma saída extra do mesmo AudioContext, só para o clipe
function audioTrack() {
  const A = window.nhAudio && window.nhAudio(); if (!A || !A.ac.createMediaStreamDestination) return null;
  try { const d = A.ac.createMediaStreamDestination(); A.out.connect(d); aud = { d, out: A.out }; return d.stream.getAudioTracks()[0] || null; } catch (e) { return null; }
}
// o motor de som foi refeito: as próximas gravações usam o novo; a que está em andamento segue como está
function sound() {
  if (!on || !stream || !aud) return; const v = stream.getVideoTracks(), at = audioTrack(); if (at) stream = new MediaStream([...v, at]);
}
let at = -1e9; // último começo de gravador, para as medidas de ritmo
function newRec() {
  at = performance.now();
  const r = { chunks: [], t0: performance.now(), mr: null };
  try { r.mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: opt.bps || 2500000, ...(opt.bps ? { audioBitsPerSecond: 64000 } : {}) }); } catch (e) { return null; }
  r.mr.ondataavailable = e => { if (e.data && e.data.size) r.chunks.push(e.data); };
  try { r.mr.start(1000); } catch (e) { return null; }
  return r;
}
function cycle(i) { // reinicia o gravador i (descarta o que ele tinha: o outro guarda os últimos segundos)
  if (!on) return;
  const old = recs[i]; if (old && old.mr.state !== 'inactive') try { old.mr.stop(); } catch (e) {}
  recs[i] = newRec();
}

// o clipe segue o formato da tela: se o celular girar (em pé <-> deitado), recomeça no novo formato
let rot = 0;
function shapeChanged() {
  if (!cv) return false;
  const r = innerWidth / innerHeight, c = cv.width / cv.height;
  return (r > 1) !== (c > 1) || Math.abs(r - c) / c > .08;
}
addEventListener('resize', () => {
  if (!on) return; clearTimeout(rot);
  rot = setTimeout(() => { if (on && shapeChanged()) start(); }, 600);
});
function start(o) { // sem argumento repete a última configuração; null volta ao padrão
  if (o !== undefined) opt = o || {};
  stop(true);
  if (!enabled() || !(mime = pickMime())) return false;
  const k = Math.min(1, (opt.side || MAXSIDE) / Math.max(innerWidth, innerHeight));
  cv = document.createElement('canvas'); cv.width = Math.round(innerWidth * k / 2) * 2; cv.height = Math.round(innerHeight * k / 2) * 2;
  g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
  try { stream = cv.captureStream(opt.fps || FPS); } catch (e) { return false; }
  const at = audioTrack(); if (at) { stream.addTrack(at); mime = pickMime(true); }
  on = true; recs = [newRec(), null];
  if (!recs[0]) { stop(true); return false; }
  timers.push(setInterval(() => cycle(0), PERIOD));
  timers.push(setTimeout(() => { cycle(1); timers.push(setInterval(() => cycle(1), PERIOD)); }, PERIOD / 2));
  return true;
}

// desenha um quadro. gl = canvas WebGL logo depois do render (vm3d chama dentro do mesmo quadro)
function paint(gl) {
  if (!on || !g) return;
  const now = performance.now(); if (now - lastPaint < 1000 / (opt.fps || FPS) - 2) return; lastPaint = now;
  const W = cv.width, H = cv.height, s = W / innerWidth, game = $('game');
  const arena = game && game.classList.contains('arena');
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const v = $('cam');
  if (!arena && v && v.readyState >= 2 && v.videoWidth) { // câmera com object-fit: cover
    const vr = v.videoWidth / v.videoHeight, cr = W / H; let sw = v.videoWidth, sh = v.videoHeight, sx = 0, sy = 0;
    if (vr > cr) { sw = sh * cr; sx = (v.videoWidth - sw) / 2; } else { sh = sw / cr; sy = (v.videoHeight - sh) / 2; }
    try { g.drawImage(v, sx, sy, sw, sh, 0, 0, W, H); } catch (e) {}
  }
  fit(gl, W, H); fit($('fx'), W, H);
  hud(W, H, s, game);
}
// desenha sem esticar: se a proporção não bate (tela girando), centraliza com bordas
function fit(c, W, H) {
  if (!c || !c.width || !c.height) return;
  const k = Math.min(W / c.width, H / c.height), w = c.width * k, h = c.height * k;
  try { g.drawImage(c, (W - w) / 2, (H - h) / 2, w, h); } catch (e) {}
}
function txt(t, x, y, size, color, align, max) {
  g.font = `700 ${size}px Rajdhani, "DM", sans-serif`; g.textAlign = align || 'left'; g.lineWidth = Math.max(2, size / 7);
  g.strokeStyle = 'rgba(0,0,0,.65)'; g.strokeText(t, x, y, max); g.fillStyle = color; g.fillText(t, x, y, max);
}
function hud(W, H, s, game) {
  const u = Math.max(10, Math.round(H / 34));
  // mira
  const cx = W / 2, cy = H / 2, r = 12 * s * 1.4; g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, 2 * s);
  g.beginPath(); g.arc(cx, cy, r, 0, 7); g.moveTo(cx, cy - r - 8 * s); g.lineTo(cx, cy - r + 4 * s); g.moveTo(cx, cy + r - 4 * s); g.lineTo(cx, cy + r + 8 * s);
  g.moveTo(cx - r - 8 * s, cy); g.lineTo(cx - r + 4 * s, cy); g.moveTo(cx + r - 4 * s, cy); g.lineTo(cx + r + 8 * s, cy); g.stroke();
  const T = id => { const e = $(id); return e ? e.textContent.trim() : ''; };
  // vida, munição, tempo
  txt('VIDA ' + T('hptxt'), u * .8, H - u * 1.1, u * 1.3, '#5cf2a0', 'left', W * .38);
  txt(T('wname') + '  ' + T('ammotxt'), W - u * .8, H - u * 1.1, u * 1.3, '#fff', 'right', W * .55);
  txt(T('timer'), W - u * .8, u * 1.7, u * 1.2, '#fff', 'right');
  // marca d'água (canto superior esquerdo)
  const lw = u * 2.2; if (logo.complete && logo.naturalWidth) try { g.globalAlpha = .9; g.drawImage(logo, u * .7, u * .6, lw, lw); g.globalAlpha = 1; } catch (e) {}
  txt('NEEWHONOR', u * .8 + lw + u * .3, u * 1.7, u * 1.15, '#ffca5c');
  txt('neewhonor.com', u * .8 + lw + u * .3, u * 2.6, u * .8, '#fff');
  // últimas mensagens (abates), abaixo da marca
  const feed = $('feed'); if (feed) [...feed.children].slice(-3).forEach((d, i) => txt(d.textContent, u * .8, u * (4.2 + i * 1.3), u * .95, '#ffca5c', 'left', W - u * 1.6));
  if (game && game.classList.contains('dead')) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, W, H); }
}

// fecha só o gravador mais antigo (10 a 20 s) e devolve o vídeo; a gravação continua com o outro
function grab() {
  const i = recs.reduce((b, r, j) => r && (b < 0 || r.t0 < recs[b].t0) ? j : b, -1); if (!on || i < 0) return Promise.resolve(null);
  const r = recs[i], secs = (performance.now() - r.t0) / 1000, type = (mime || 'video/webm').split(';')[0];
  const done = new Promise(ok => { r.mr.addEventListener('stop', ok, { once: true }); setTimeout(ok, 4000); try { r.mr.stop(); } catch (e) { ok(); } });
  recs[i] = newRec();
  return done.then(() => { const blob = new Blob(r.chunks, { type }); return blob.size < 20000 ? null : { blob, type, secs }; });
}

// para tudo. keep=false descarta; senão devolve {blob,type,secs} do gravador mais antigo (10 a 20 s)
function stop(discard) {
  on = false; timers.forEach(t => { clearInterval(t); clearTimeout(t); }); timers = [];
  const list = recs.filter(Boolean); recs = [];
  const best = list.sort((a, b) => a.t0 - b.t0)[0];
  const done = Promise.all(list.map(r => new Promise(ok => {
    if (r.mr.state === 'inactive') return ok();
    r.mr.addEventListener('stop', () => ok(), { once: true });
    try { r.mr.requestData(); } catch (e) {}
    try { r.mr.stop(); } catch (e) { ok(); }
  })));
  const st = stream; stream = null; cv = null; g = null;
  const au = aud; aud = null;
  return done.then(() => {
    st && st.getTracks().forEach(t => t.stop());
    if (au) try { au.out.disconnect(au.d); } catch (e) {}
    if (discard || !best || !best.chunks.length) return null;
    const type = (mime || 'video/webm').split(';')[0];
    const blob = new Blob(best.chunks, { type });
    if (blob.size < 20000) return null;
    return { blob, type, secs: Math.round((performance.now() - best.t0) / 1000) };
  });
}

function fileOf(c) { const ext = c.type.includes('mp4') ? 'mp4' : 'webm'; return new File([c.blob], 'neewhonor-clipe.' + ext, { type: c.type }); }
async function share(c, text) {
  const f = fileOf(c);
  if (navigator.canShare && navigator.canShare({ files: [f] })) {
    try { await navigator.share({ files: [f], text }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
  }
  save(c); return 'saved';
}
function save(c) {
  const f = fileOf(c), a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

window.CLIP = { start, stop, grab, paint, sound, share, save, supported, enabled, setEnabled, get at() { return at; }, get on() { return on; } };
})();
