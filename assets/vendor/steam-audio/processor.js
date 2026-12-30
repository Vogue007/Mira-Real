// Steam Audio dentro do motor de som do navegador: um só nó, várias vozes.
// Cada entrada é um som em mono. Sai a mistura em estéreo, com a direção de cada um (HRTF),
// o ar (som de longe perde o agudo) e a parede no meio (som abafado).
import create from './phonon_bindings.js';
const N = 128; // mesmo tamanho do bloco do navegador: nenhum atraso a mais
const AIR = [.0002, .0017, .0182], WALL = [.75, .5, .24]; // por metro; o que atravessa a parede: grave, médio, agudo
const FLAGS = 2 | 8 | 16; // ar, obstáculo, transmissão (a queda de volume com a distância é do jogo)
class Processor extends AudioWorkletProcessor {
  constructor(o) {
    super(); this.on = true; this.port.onmessage = e => { if (e.data === 'stop') this.on = false; else this.set(e.data); };
    this.v = []; this.start(o.processorOptions, o.numberOfInputs).catch(e => { this.on = false; this.port.postMessage({ error: String(e?.message || e) }); });
  }
  async start({ wasm }, voices) {
    const m = await create({ wasmBinary: wasm, locateFile: p => p });
    const make = f => { const o = m._malloc(4); m.HEAPU32[o >>> 2] = 0; const s = f(o), h = m.HEAPU32[o >>> 2]; m._free(o); if (s || !h) throw new Error('Steam Audio ' + s); return h; };
    const ctx = make(o => m._sa_context_create(o)), hrtf = make(o => m._sa_hrtf_create(ctx, sampleRate, N, 1, 1, 0, 0, 0, o)); // 1: volume igualado em todas as direções
    this.i = m._malloc(N * 4); this.x = m._malloc(N * 4); this.y = m._malloc(N * 8); this.air = m._malloc(12); this.wall = m._malloc(12);
    WALL.forEach((k, b) => m.HEAPF32[(this.wall >>> 2) + b] = k);
    for (let i = 0; i < voices; i++) this.v.push({ d: make(o => m._sa_direct_effect_create(ctx, sampleRate, N, 1, o)), b: make(o => m._sa_binaural_effect_create(ctx, sampleRate, N, hrtf, o)), x: 0, y: 0, z: -1, blend: 0, open: 1, dist: 0, tail: 0 });
    this.hrtf = hrtf; this.m = m; this.port.postMessage({ ready: true });
  }
  set(a) { for (let k = 0; k + 7 <= a.length; k += 7) { const v = this.v[a[k]]; if (v) { v.x = a[k + 1]; v.y = a[k + 2]; v.z = a[k + 3]; v.blend = a[k + 4]; v.open = a[k + 5]; v.dist = a[k + 6]; } } }
  process(inputs, outputs) {
    const L = outputs[0][0], R = outputs[0][1], m = this.m; if (!m || !L || !R || L.length !== N) return this.on;
    for (let i = 0; i < this.v.length; i++) {
      const v = this.v[i], c = inputs[i]?.[0]; let live = false; if (c) for (let k = 0; k < N; k++) if (c[k] !== 0) { live = true; break; }
      if (live) v.tail = 12; else if (v.tail > 0) v.tail--; else continue; // voz calada não gasta nada
      const F = m.HEAPF32, ip = this.i >>> 2, yp = this.y >>> 2, ap = this.air >>> 2; if (c) F.set(c, ip); else F.fill(0, ip, ip + N);
      for (let b = 0; b < 3; b++) F[ap + b] = Math.exp(-AIR[b] * v.dist);
      m._sa_direct_effect_apply(v.d, FLAGS, 1, 1, this.air, 1, v.open, this.wall, this.i, this.x, 1, N);
      m._sa_binaural_effect_apply(v.b, this.hrtf, v.x, v.y, v.z, v.blend, 1, this.x, this.y, 1, N);
      const H = m.HEAPF32; for (let k = 0; k < N; k++) { L[k] += H[yp + k]; R[k] += H[yp + N + k]; }
    }
    return this.on;
  }
}
registerProcessor('nh-steam-audio', Processor);
