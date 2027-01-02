// Skin da arma dos outros jogadores. Pergunta ao banco qual skin cada apelido tem equipada (skins_of), então ninguém
// consegue mostrar uma skin que não é sua, e guarda o desenho em tamanho pequeno. Sem resposta, a arma aparece de fábrica.
import * as PAINT from './weapon-paint.js?v=2';
const known = new Map(), paints = new Map(), AGAIN = 20_000; // apelido -> { code, at }; código -> desenho pronto
let queue = new Set(), busy = null, off = 0;
export const sample = PAINT.sample();
export const of = name => paints.get(known.get(name)?.code) || null;
export function ask(name) { // quem volta à arena pode ter trocado de skin: pergunta de novo depois de AGAIN
  const now = performance.now(), k = known.get(name); if (now < off || k && now - k.at < AGAIN || !window.NHW?.skinsOf) return;
  queue.add(name); busy ||= new Promise(ok => setTimeout(ok, 120)).then(run); // junta todos os que chegam ao mesmo tempo em um pedido só
}
async function run() {
  const names = [...queue].slice(0, 100); for (const n of names) queue.delete(n);
  try {
    const got = await window.NHW.skinsOf(names) || {}, codes = [...new Set(Object.values(got))].filter(c => !paints.has(c));
    await Promise.all(codes.map(c => PAINT.loadSmall(c).then(P => { if (P) paints.set(c, P); }, e => console.warn('pintura', c, e))));
    const at = performance.now(); for (const n of names) known.set(n, { code: got[n] || null, at });
  } catch (e) { console.warn('skins dos jogadores', e); off = performance.now() + 60_000; queue.clear(); }
  busy = queue.size ? run() : null;
}
export const settle = ms => busy ? Promise.race([busy, new Promise(ok => setTimeout(ok, ms))]) : undefined;
// A skin do próprio jogador, a mesma que a arma em primeira pessoa usa (nh_skin); aparece quando ele joga em terceira pessoa.
let code = null, paint = null;
export const mine = () => { own(); return paint; };
export async function own() {
  let c = null; try { c = localStorage.getItem('nh_skin') || null; } catch (_) {} if (c === code) return; code = c; paint = null; if (!c) return;
  try { const P = await PAINT.loadSmall(c); if (code === c) paint = P; } catch (e) { console.warn('pintura', c, e); }
}
