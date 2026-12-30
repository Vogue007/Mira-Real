// Música criada por código com o Tone.js (assets/vendor/tone). Nada toca sozinho: fica pronto para quando o jogo precisar.
// Uso:  const m = await import('./music.js');
//       const song = await m.play((T, out) => { const s = new T.Synth().connect(out); new T.Loop(t => s.triggerAttackRelease('C4', '8n', t), '4n').start(0); }, { bpm: 110, volume: .5 });
//       song.stop();
// Toca no mesmo motor do jogo: obedece ao volume da tela de configurações e entra no clipe gravado.
let loading = null, now = null;
export function tone() {
  return loading ||= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = new URL('./assets/vendor/tone/tone.js', import.meta.url).href; s.onload = () => ok(window.Tone); s.onerror = () => { loading = null; s.remove(); no(new Error('Tone.js não carregou')); }; document.head.append(s);
  });
}
export async function play(build, { bpm = 110, volume = .5, fade = .4 } = {}) {
  const T = await tone(), g = window.NHG.sfx(); if (!g) return null; now?.stop();
  if (T.getContext().rawContext !== g.ac) T.setContext(new T.Context(g.ac)); // o jogo pode ter refeito o motor (iPhone)
  const out = g.ac.createGain(), end = g.ac.currentTime; out.gain.setValueAtTime(0, end); out.gain.linearRampToValueAtTime(volume, end + fade); out.connect(g.bus);
  const tr = T.getTransport(); tr.stop(); tr.cancel(0); tr.bpm.value = bpm; build(T, out); tr.start('+0.05');
  const song = { stop() { if (now === song) now = null; const t = g.ac.currentTime; out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0, t, fade / 3); tr.stop('+' + fade); setTimeout(() => { tr.cancel(0); try { out.disconnect(); } catch (e) {} }, fade * 1000 + 300); } };
  return now = song;
}
