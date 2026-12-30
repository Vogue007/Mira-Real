// Camadas de som feitas com o jsfxr (tools/sons/jsfxr). Uso: node tools/sons/camadas.mjs <pasta de saída>
// Para testar uma ideia no site https://sfxr.me, copie os números daqui. Depois rode mixar.py.
import fs from 'node:fs';
import path from 'node:path';
import { sfxr, jsfxr } from './jsfxr/sfxr.mjs';
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
let seed = 7; Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; // mesmo resultado sempre
const SINE = 2, NOISE = 3;
const fake = { createBuffer: (c, n) => { const d = new Float32Array(n); return { getChannelData: () => d }; }, createBufferSource: () => ({}) }; // só para pegar as amostras em número real
export const LAYERS = {
  // pulo: roupa e ar (chiado que sobe) + impulso do pé no chão
  'pulo-ar': { wave_type: NOISE, p_env_attack: .16, p_env_sustain: .08, p_env_decay: .36, p_base_freq: .42, p_freq_ramp: .12, p_lpf_freq: .42, p_lpf_ramp: .06, p_hpf_freq: .12 },
  'pulo-pe': { wave_type: NOISE, p_env_attack: 0, p_env_sustain: .03, p_env_punch: .3, p_env_decay: .2, p_base_freq: .16, p_freq_ramp: -.1, p_lpf_freq: .3, p_hpf_freq: .02 },
  // queda: baque grave + sola raspando
  'queda-baque': { wave_type: SINE, p_env_attack: 0, p_env_sustain: .05, p_env_punch: .5, p_env_decay: .32, p_base_freq: .17, p_freq_ramp: -.28 },
  'queda-sola': { wave_type: NOISE, p_env_attack: 0, p_env_sustain: .04, p_env_punch: .4, p_env_decay: .3, p_base_freq: .3, p_freq_ramp: -.18, p_lpf_freq: .4, p_lpf_ramp: -.08, p_hpf_freq: .05 },
  // granada: braço cortando o ar e metal quicando
  'arremesso': { wave_type: NOISE, p_env_attack: .2, p_env_sustain: .06, p_env_decay: .24, p_base_freq: .36, p_freq_ramp: .2, p_lpf_freq: .36, p_lpf_ramp: .1, p_hpf_freq: .16 },
  'quique-metal': { wave_type: SINE, p_env_attack: 0, p_env_sustain: .02, p_env_punch: .7, p_env_decay: .38, p_base_freq: .62, p_freq_ramp: -.03, p_pha_offset: .25, p_hpf_freq: .1 },
  'quique-metal2': { wave_type: SINE, p_env_attack: 0, p_env_sustain: .01, p_env_punch: .6, p_env_decay: .3, p_base_freq: .79, p_freq_ramp: -.02, p_hpf_freq: .1 },
  'quique-baque': { wave_type: NOISE, p_env_attack: 0, p_env_sustain: .02, p_env_punch: .4, p_env_decay: .16, p_base_freq: .24, p_freq_ramp: -.2, p_lpf_freq: .4 },
  // bala batendo na parede e passando perto
  'parede-estalo': { wave_type: NOISE, p_env_attack: 0, p_env_sustain: .015, p_env_punch: .8, p_env_decay: .16, p_base_freq: .5, p_freq_ramp: -.3, p_lpf_freq: .7, p_lpf_ramp: -.1, p_hpf_freq: .08 },
  'parede-po': { wave_type: NOISE, p_env_attack: .04, p_env_sustain: .05, p_env_decay: .4, p_base_freq: .62, p_freq_ramp: -.06, p_lpf_freq: .34, p_hpf_freq: .2 },
  'zunido': { wave_type: NOISE, p_env_attack: .13, p_env_sustain: .03, p_env_decay: .3, p_base_freq: .78, p_freq_ramp: -.24, p_lpf_freq: .55, p_lpf_ramp: -.12, p_lpf_resonance: .45, p_hpf_freq: .25 },
  // explosão: estalo, corpo e pedrinhas caindo
  'bomba-estalo': { wave_type: NOISE, p_env_attack: 0, p_env_sustain: .03, p_env_punch: .9, p_env_decay: .2, p_base_freq: .68, p_freq_ramp: -.2, p_lpf_freq: .9, p_hpf_freq: .05 },
  'bomba-corpo': { wave_type: NOISE, p_env_attack: 0, p_env_sustain: .16, p_env_punch: .75, p_env_decay: .62, p_base_freq: .11, p_freq_ramp: -.12, p_lpf_freq: .5, p_lpf_ramp: -.1 },
  'bomba-grave': { wave_type: SINE, p_env_attack: 0, p_env_sustain: .14, p_env_punch: .8, p_env_decay: .56, p_base_freq: .17, p_freq_ramp: -.13 },
  'pedrinha': { wave_type: NOISE, p_env_attack: 0, p_env_sustain: .01, p_env_punch: .3, p_env_decay: .16, p_base_freq: .45, p_freq_ramp: -.15, p_lpf_freq: .45, p_hpf_freq: .14 },
};
for (const [name, p] of Object.entries(LAYERS)) {
  const s = sfxr.toWebAudio({ ...new jsfxr.Params(), sound_vol: .3, sample_rate: 44100, sample_size: 16, ...p }, fake).buffer.getChannelData(0);
  fs.writeFileSync(path.join(out, name + '.f32'), Buffer.from(s.buffer));
  console.log(name, (s.length / 44100).toFixed(2) + ' s');
}
