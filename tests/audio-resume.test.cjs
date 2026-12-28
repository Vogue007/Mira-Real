// O som precisa voltar depois de uma interrupção do iPhone (tela apagada, vídeo com som, ligação)
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const code = html.slice(html.indexOf('/* O som volta sozinho'), html.indexOf('/* Quiet original procedural'));
assert(code.length > 1000);
const node = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'getChannelData' ? () => [] : k === 'connect' ? n => n : node(), set: () => true, apply: () => node() });
function setup({ ios = true } = {}) {
  const made = [], timers = [], on = {}, clock = { t: 1000 };
  class AC { constructor() { this.state = 'suspended'; this.currentTime = 0; this.sampleRate = 8; this.resumes = 0; this.dead = false; made.push(this); }
    set(s) { if (this.state !== s) { this.state = s; this.onstatechange?.({ target: this }); } }
    resume() { this.resumes++; if (!this.dead) this.set('running'); return Promise.resolve(); } suspend() { this.set('suspended'); return Promise.resolve(); } close() { this.set('closed'); return Promise.resolve(); } }
  for (const k of ['createDynamicsCompressor', 'createGain', 'createWaveShaper', 'createConvolver', 'createBuffer']) AC.prototype[k] = () => node();
  const listen = (t, f) => (on[t] ||= []).push(f), document = { hidden: false, addEventListener: listen };
  const window = { AudioContext: AC }, g = { window, document, navigator: { userAgent: ios ? 'iPhone' : 'Windows', platform: '', userActivation: { isActive: true } }, performance: { now: () => clock.t }, addEventListener: listen, setInterval: f => timers.push(f), setTimeout: () => 0, Math, Float32Array, Promise };
  vm.runInNewContext('let ac=null,master,fxBus,verb,noiseBuf,acOut,micNode=1,running=true;const vPlay={a:1},nhFeedback={volume:80};let syncs=0;function nhSyncAmbience(){syncs++}function nhStopAmbience(){}' + code + ';window.t={audio,get ac(){return ac},get mic(){return micNode},vPlay}', g);
  const pass = async (ms, flow = true) => { for (let i = 0; i < ms; i += 1000) { clock.t += 1000; const a = window.t.ac; if (flow && a.state === 'running') a.currentTime++; timers.forEach(f => f()); await null; await null; await null; } };
  return { made, on, document, window, pass, t: window.t, fire: (k, e = {}) => on[k].forEach(f => f(e)) };
}
(async () => {
  { const s = setup(); s.t.audio(); assert.equal(s.t.ac.state, 'running'); await s.pass(3000);
    s.t.ac.set('interrupted'); assert(s.t.audio(), 'o estado do iPhone também é religado'); assert.equal(s.t.ac.state, 'running'); }
  { const s = setup(); s.t.audio(); s.t.ac.dead = true; s.t.ac.set('interrupted'); await s.pass(2000);
    assert.equal(s.t.audio(), null, 'sons pedidos com o áudio parado não se acumulam'); assert(s.t.audio(true));
    s.fire('touchend'); assert.equal(s.made.length, 1); await s.pass(2000); s.fire('click'); assert.equal(s.made.length, 2, 'não voltou: motor refeito no toque'); assert.equal(s.t.ac.state, 'running'); assert(s.t.audio()); assert.equal(s.t.mic, null); assert.equal(s.t.vPlay.a, undefined); }
  { const s = setup(); s.t.audio(); await s.pass(3000); await s.pass(4000, false); s.fire('pointerup'); assert.equal(s.made.length, 2, '"running" com o relógio parado também é refeito'); await s.pass(5000); s.fire('click'); assert.equal(s.made.length, 2); }
  { const s = setup(); s.t.audio(); await s.pass(30000); for (let i = 0; i < 20; i++) { s.fire('click'); await s.pass(1000); } assert.equal(s.made.length, 1, 'som saudável nunca é refeito'); }
  { const s = setup(); s.t.audio(); s.document.hidden = true; s.fire('visibilitychange'); assert.equal(s.t.ac.state, 'suspended'); s.t.audio(); assert.equal(s.t.ac.state, 'suspended'); s.document.hidden = false; s.fire('visibilitychange'); assert.equal(s.t.ac.state, 'running'); }
  { const s = setup({ ios: false }); s.t.audio(); s.document.hidden = true; s.fire('visibilitychange'); assert.equal(s.t.ac.state, 'running', 'fora do iPhone nada muda ao trocar de aba'); }
  { const s = setup(); s.t.audio(); const n = s.t.ac.resumes; s.window.nhAudioKick(); await null; await null; assert.equal(s.t.ac.state, 'running'); assert(s.t.ac.resumes > n, 'religa depois do vídeo'); }
  assert.match(fs.readFileSync(path.join(__dirname, '../public-clip.js'), 'utf8'), /nhAudioKick/);
  console.log('PASS: som volta depois de interrupção');
})().catch(e => { console.error(e); process.exit(1); });
