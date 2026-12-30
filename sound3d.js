// Som em 3D: cada som sai do lugar dele no mapa. Quem calcula é o Steam Audio (assets/vendor/steam-audio),
// baixado por trás na primeira partida. Enquanto ele não chega, ou se o aparelho não aceitar, vale o 3D do próprio navegador.
// Uso: ligue o som em S3D.at(ac, saída, [x, y, z], { id, life, vol }) no lugar da saída comum.
const VOICES = 8, BASE = new URL('./assets/vendor/steam-audio/', import.meta.url).href;
let E = null, wasm = null, asked = null, ray = null, off = false; const ear = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
// Direção vista por quem ouve: x direita, y cima, -z frente.
export function local(p, e = ear) {
  const dx = p[0] - e.x, dy = p[1] - e.y, dz = p[2] - e.z, c = Math.cos(e.yaw), s = Math.sin(e.yaw), x = dx * c - dz * s, z = dx * s + dz * c, C = Math.cos(e.pitch), S = Math.sin(e.pitch);
  return { x, y: dy * C + z * S, z: z * C - dy * S, d: Math.hypot(dx, dy, dz) };
}
function engine(ac, bus) { // o jogo pode refazer o motor de som (iPhone): aqui também recomeça
  if (E && E.ac === ac) return E;
  E?.node?.port.postMessage('stop'); E = { ac, bus, node: null, voices: [] };
  const lite = window.NH_LITE > 0;
  for (let i = 0; i < VOICES; i++) {
    const input = ac.createGain(), low = ac.createBiquadFilter(), g = ac.createGain(), pan = ac.createPanner(); input.channelCount = 1; input.channelCountMode = 'explicit';
    low.type = 'lowpass'; low.Q.value = .4; pan.panningModel = lite ? 'equalpower' : 'HRTF'; pan.distanceModel = 'linear'; pan.rolloffFactor = 0; low.connect(g).connect(pan).connect(bus);
    E.voices.push({ i, input, low, g, pan, steam: false, linked: false, slot: null, id: null, p: [0, 0, 0], end: 0, vol: 0, open: 1, look: 0 });
  }
  if (wasm) steam(E); return E;
}
async function steam(e) {
  if (off || e.node || e.asked || !e.ac.audioWorklet) return; e.asked = true;
  try {
    await e.ac.audioWorklet.addModule(BASE + 'processor.js'); if (E !== e) return;
    const node = new AudioWorkletNode(e.ac, 'nh-steam-audio', { numberOfInputs: VOICES, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { wasm } });
    node.port.onmessage = ({ data }) => { if (data.ready && E === e) { e.node = node; node.connect(e.bus); } else if (data.error) fail(e, data.error); };
    node.onprocessorerror = () => fail(e, 'parou');
  } catch (err) { fail(e, err); }
}
function fail(e, why) { console.warn('som 3D: usando o do navegador', why); off = true; if (e.node) { try { e.node.disconnect(); } catch (_) {} e.node = null; } }
// Baixa o Steam Audio. Celular que já fechou por falta de memória fica com o 3D do navegador.
export function load() {
  if (asked || off || window.NH_LITE > 0 || !window.WebAssembly || !window.AudioWorkletNode) return asked;
  return asked = fetch(BASE + 'phonon_bindings.wasm').then(r => { if (!r.ok) throw r.status; return r.arrayBuffer(); }).then(b => { wasm = b; if (E) return steam(E); }).catch(e => { asked = null; console.warn('som 3D', e); });
}
export function prepare(ac, bus) { engine(ac, bus); } // monta antes da partida, para o primeiro som já sair certo
function openness(p) { // 1: caminho livre; 0: parede no meio
  if (!ray) return 1; const o = [ear.x, ear.y, ear.z]; let n = 0;
  for (const up of [0, .7]) { const d = [p[0] - o[0], p[1] + up - o[1], p[2] - o[2]], L = Math.hypot(...d); if (L < 1.2 || ray(o, d.map(v => v / L), L) >= L - .6) n++; }
  return n / 2;
}
function place(v, now, list) {
  if (now >= v.look) { v.look = now + .16; v.open = openness(v.p); }
  const q = local(v.p), k = Math.min(1, q.d / 1.5), d = q.d || 1;
  if (v.steam) list.push(v.i, q.x / d, q.y / d, q.d ? q.z / d : -1, k, v.open, q.d);
  else { const t = E.ac.currentTime, set = (a, x) => a.setTargetAtTime(x, t, .015); set(v.low.frequency, Math.min(18000, 18000 * Math.exp(-q.d * .018)) * (.09 + .91 * v.open)); set(v.g.gain, .6 + .4 * v.open);
    const P = v.pan, x = q.x / d * k, y = q.y / d * k, z = q.d ? q.z / d * k - (1 - k) * .01 : -1; if (P.positionX) { P.positionX.value = x; P.positionY.value = y; P.positionZ.value = z; } else P.setPosition(x, y, z); }
}
function link(v) { // escolhe o motor da voz; só troca com ela parada
  const steamNow = !!E.node; if (v.linked && v.steam === steamNow) return; try { v.input.disconnect(); } catch (e) {}
  if (steamNow) v.input.connect(E.node, 0, v.i); else v.input.connect(v.low); v.steam = steamNow; v.linked = true;
}
export function at(ac, bus, p, { id = null, life = 1, vol = 1 } = {}) {
  const e = engine(ac, bus), now = ac.currentTime; if (!p.every(Number.isFinite)) return bus;
  let v = id !== null && e.voices.find(v => v.id === id && v.end > now && v.steam === !!e.node);
  if (v) { v.p = p.slice(); v.end = Math.max(v.end, now + life); v.vol = Math.max(v.vol, vol); v.look = 0; const l = []; place(v, now, l); l.length && e.node.port.postMessage(new Float32Array(l)); return v.slot; }
  v = e.voices.find(v => v.end <= now); // livre; se não houver, a mais baixa cede o lugar
  if (!v) { v = e.voices.reduce((a, b) => a.vol <= b.vol ? a : b); if (v.vol > vol) return side(ac, bus, p); }
  if (v.slot) { const s = v.slot; if (v.end > now) { s.gain.setTargetAtTime(0, now, .006); setTimeout(() => { try { s.disconnect(); } catch (_) {} }, 60); } else s.disconnect(); }
  link(v); v.slot = ac.createGain(); v.slot.gain.value = 1.12; v.slot.connect(v.input); Object.assign(v, { id, p: p.slice(), end: now + life, vol, look: 0 });
  const l = []; place(v, now, l); if (l.length) e.node.port.postMessage(new Float32Array(l)); return v.slot;
}
function side(ac, bus, p) { if (!ac.createStereoPanner) return bus; const q = local(p), s = ac.createStereoPanner(); s.pan.value = .85 * q.x / (Math.hypot(q.x, q.z) || 1); s.connect(bus); return s; } // muitas vozes ao mesmo tempo: só esquerda e direita
export function listen(x, y, z, yaw, pitch) { // a cada quadro: a cabeça vira e os sons ficam no lugar
  Object.assign(ear, { x, y, z, yaw, pitch }); if (!E) return; const now = E.ac.currentTime, l = []; for (const v of E.voices) if (v.end > now) place(v, now, l); if (l.length && E.node) E.node.port.postMessage(new Float32Array(l));
}
export function walls(f) { ray = f; } // f(origem, direção, alcance) -> distância até a parede
export const S3D = window.S3D = { at, listen, walls, load, prepare, local, get steam() { return !!E?.node; } };
