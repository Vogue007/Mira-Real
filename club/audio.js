// Som do Club: a música do DJ (mais alta perto do palco, mais baixa na mesa e quando alguém fala) e a voz dos jogadores.
// Só começa depois do toque em Entrar. A faixa vem de musica.json: para trocar, basta mudar esse arquivo.
import { STAGE, SOFA } from './layout.js?v=1';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const voiceGain = d => d <= 2 ? 1 : d >= 10 ? 0 : ((10 - d) / 8) ** 1.6; // clara até 2 m, some aos 10 m
export function createAudio(vol) {
  const AC = window.AudioContext || window.webkitAudioContext, ac = new AC({ latencyHint: 'interactive' }), master = ac.createDynamicsCompressor(), music = ac.createGain(), tone = ac.createBiquadFilter(), voice = ac.createGain(), an = ac.createAnalyser(), bins = new Uint8Array(64), peers = new Map(); let src = null, info = null, level = .4, closed = false;
  master.threshold.value = -12; master.connect(ac.destination); tone.type = 'lowpass'; tone.frequency.value = 9000; music.gain.value = 0; an.fftSize = 128; tone.connect(music); tone.connect(an); music.connect(master); voice.gain.value = vol.voice; voice.connect(master);
  const resume = () => { if (!closed && ac.state !== 'running') ac.resume().catch(() => {}); }; resume(); document.addEventListener('visibilitychange', vis); function vis() { if (document.hidden) music.gain.setTargetAtTime(0, ac.currentTime, .2); else resume(); }
  const ready = (async () => { try { const r = await fetch(new URL('./musica.json', import.meta.url)); info = await r.json(); if (!info.faixa) return false; const b = await fetch(new URL(info.faixa, import.meta.url)); if (!b.ok) throw Error('faixa'); const buf = await ac.decodeAudioData(await b.arrayBuffer()); if (closed) return false; src = ac.createBufferSource(); src.buffer = buf; src.loop = true; if (info.volta) [src.loopStart, src.loopEnd] = info.volta; src.connect(tone); src.start(0, info.volta?.[0] || 0); return true; } catch (e) { console.warn('música do Club', e.message); return false; } })();
  return {
    ac, vol, ready, resume, get title() { return info?.titulo || ''; }, get playing() { return !!src; },
    add(id, track) { this.remove(id); const el = new Audio(), st = new MediaStream([track]); el.srcObject = st; el.muted = true; el.play().catch(() => {}); const s = ac.createMediaStreamSource(st), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null; g.gain.value = 0; s.connect(g); if (p) { g.connect(p); p.connect(voice); } else g.connect(voice); peers.set(id, { el, s, g, p }); },
    remove(id) { const o = peers.get(id); if (!o) return; o.s.disconnect(); o.g.disconnect(); o.p?.disconnect(); o.el.srcObject = null; peers.delete(id); }, get peers() { return peers.size; },
    // me = posição e direção da câmera; others = Map id → {x, z}; talking = alguém falando por perto
    update(me, others, talking) {
      if (closed) return 0; const t = ac.currentTime, ds = Math.hypot(me.x + 1.7, me.z - STAGE.z1), near = clamp(1 - ds / 17, 0, 1), table = clamp(1 - (Math.hypot(me.x - SOFA.x, me.z - SOFA.z) - 2) / 3, 0, 1); level = (.2 + near * .75) * (1 - table * .5) * (talking ? .38 : 1); if (!document.hidden) music.gain.setTargetAtTime(level * vol.music, t, talking ? .25 : .6); tone.frequency.setTargetAtTime(2600 + near * 12000, t, .5); voice.gain.setTargetAtTime(vol.voice, t, .1);
      for (const [id, o] of peers) { const p = others.get(id), d = p ? Math.hypot(p.x - me.x, p.z - me.z) : 99; o.g.gain.setTargetAtTime(voiceGain(d), t, .12); if (o.p && p && d > .3) o.p.pan.setTargetAtTime(clamp(((p.x - me.x) * Math.cos(me.yaw) - (p.z - me.z) * Math.sin(me.yaw)) / d * .7, -1, 1), t, .1); }
      an.getByteFrequencyData(bins); return (bins[0] + bins[1] + bins[2]) / 765;
    },
    get level() { return level; }, close() { if (closed) return; closed = true; document.removeEventListener('visibilitychange', vis); [...peers.keys()].forEach(id => this.remove(id)); try { src?.stop(); src?.disconnect(); } catch {} src = null; ac.close().catch(() => {}); },
  };
}
