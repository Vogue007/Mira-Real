// Sons do Campo de Honra, criados na hora pelo próprio jogo (nenhum arquivo de fora).
// Ficam abaixo do volume dos tiros e deixam livre a faixa dos passos.
export function createSounds(get) {
  let S = null, hum = null, last = {};
  const audio = () => { S = get(); return S && S.ac.state === 'running' ? S : null; }, quiet = key => { const n = performance.now(); if (n - (last[key] || -1e9) < 900) return true; last[key] = n; return false; };
  // direção do som em relação a quem ouve: pan -1..1
  const out = (vol, pan = 0, verb = .4) => { const g = S.ac.createGain(); g.gain.value = vol; let e = g; if (S.ac.createStereoPanner) { const p = S.ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); e = p; } e.connect(S.bus); if (S.verb && verb) { const w = S.ac.createGain(); w.gain.value = verb; e.connect(w); w.connect(S.verb); } return g; };
  const tone = (to, f, at, len, vol, { type = 'sine', slide = 0, attack = .02 } = {}) => { const t = S.ac.currentTime + at, o = S.ac.createOscillator(), g = S.ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0005, t + len); o.connect(g); g.connect(to); o.start(t); o.stop(t + len + .05); };
  const air = (to, at, len, vol, f0, f1, q = 1.2) => { if (!S.noise) return; const t = S.ac.currentTime + at, n = S.ac.createBufferSource(), b = S.ac.createBiquadFilter(), g = S.ac.createGain(); n.buffer = S.noise; n.loop = true; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + len * .35); g.gain.exponentialRampToValueAtTime(.0005, t + len); n.connect(b); b.connect(g); g.connect(to); n.start(t); n.stop(t + len + .05); };
  const bell = (to, f, at, len, vol) => { tone(to, f, at, len, vol); tone(to, f * 2.01, at, len * .6, vol * .4); tone(to, f * 3.02, at, len * .35, vol * .18); };
  return {
    activate(pan) { if (!audio() || quiet('on')) return; const g = out(.5, pan, .7); [110, 164.8, 220, 277.2, 329.6].forEach((f, i) => tone(g, f, i * .16, 2.8 - i * .2, .1, { attack: .3 })); air(g, 0, 2.2, .1, 300, 2600); bell(g, 880, .95, 1.8, .06); },
    closing(pan) { if (!audio() || quiet('close')) return; const g = out(.5, pan, .6); tone(g, 98, 0, 2.2, .2, { type: 'triangle', attack: .25 }); tone(g, 146.8, .08, 2, .12, { type: 'triangle', attack: .3 }); tone(g, 98, .9, 2, .16, { type: 'triangle', attack: .2 }); air(g, .1, 2, .07, 900, 320); },
    contact(pan) { if (!audio() || quiet('hit')) return; const g = out(.42, pan, .5); bell(g, 659 + Math.random() * 40, 0, .9, .07); air(g, 0, .5, .08, 2400, 900, 2); },
    pulse(pan, dist) { if (!audio()) return; const v = Math.max(0, 1 - dist / 70); if (v < .03 || quiet('beat')) return; const g = out(.4 * v * v, pan, .5); tone(g, 62, 0, .8, .4, { slide: .7, attack: .03 }); tone(g, 124, .02, .6, .1, { slide: .8 }); },
    final() { if (!audio() || quiet('final')) return; const g = out(.55, 0, .8); [73.4, 110, 146.8, 174.6].forEach((f, i) => tone(g, f, 0, 3.4, i ? .1 : .22, { type: i ? 'triangle' : 'sine', attack: .08 })); air(g, 0, 1.6, .1, 200, 1400); [587.3, 698.5, 880].forEach((f, i) => bell(g, f, .5 + i * .22, 1.6, .05)); },
    last() { if (!audio() || quiet('last')) return; const g = out(.45, 0, .5); for (let i = 0; i < 3; i++) bell(g, 880, i * .3, .5, .08); },
    end() { if (!audio() || quiet('end')) return; const g = out(.6, 0, .9); [146.8, 220, 293.7, 370, 440, 587.3].forEach((f, i) => tone(g, f, i * .09, 3.6, .09, { type: 'triangle', attack: .12 })); [880, 1174.7, 1480].forEach((f, i) => bell(g, f, .6 + i * .16, 2, .045)); air(g, 0, 2.4, .1, 400, 3600); },
    // zumbido baixo da barreira: cresce perto dela e vem do lado certo
    near(level, pan) { if (!audio()) return; if (hum && hum.ac !== S.ac) hum = null; if (!hum) { const g = out(0, 0, .15), o = [87, 130.6, 174.5].map((f, i) => { const q = S.ac.createOscillator(), v = S.ac.createGain(); q.type = 'sine'; q.frequency.value = f + i * .6; v.gain.value = [.5, .3, .16][i]; q.connect(v); v.connect(g); q.start(); return q; }), l = S.ac.createOscillator(), lg = S.ac.createGain(); l.frequency.value = .7; lg.gain.value = 3; l.connect(lg); o.forEach(q => lg.connect(q.frequency)); l.start(); hum = { g, o: [...o, l], ac: S.ac }; }
      hum.g.gain.setTargetAtTime(level * level * .16, S.ac.currentTime, .15); },
    stop() { if (!hum) return; const h = hum; hum = null; try { h.g.gain.setTargetAtTime(0, h.ac.currentTime, .1); h.o.forEach(q => q.stop(h.ac.currentTime + .6)); } catch (e) {} },
  };
}
