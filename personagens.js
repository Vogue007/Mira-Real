// Catálogo de personagens prontos: preço, posse e qual está em uso vêm do banco (persona_catalog, persona_buy, persona_use). Aqui ficam só nomes e avisos.
// Sem o catálogo ligado no banco, ou sem "personagens" em config.js, nada aparece. Nome novo: inclua aqui, em models/chars, em assets/equip e no banco (tools/personagens/LEIA-ME.md).
import * as LOOK from './look.js?v=2';

export const NAMES = {
  leo: ['Leo', 'Leão Branco', 'm'],
  ryo: ['Ryo', 'Chama Violeta', 'm'],
  hana: ['Hana', 'Flor Carmesim', 'f'],
  vex: ['Vex', 'Fúria Rubra', 'f'],
  dante: ['Dante', 'Rei da Rua', 'm'],
  valentina: ['Valentina', 'Guarda Imperial', 'f'],
  kito: ['Kito', 'Raposa Sombria', 'm'],
  zuri: ['Zuri', 'Sentinela da Savana', 'f'],
  tox: ['Tox', 'Sentinela Amarela', 'm']
};
const W = () => window.NHW, G = () => window.NHG, nc = c => (c / 100).toLocaleString(window.NHI18N?.lang === 'en' ? 'en-US' : 'pt-BR', { maximumFractionDigits: 2 });
let state = null, at = -1e9, wait = null; const tries = new Map(); // tries: a mesma compra repetida usa a mesma chave, e o banco cobra uma vez só
const uid = () => W()?.user?.id || '';

// Devolve true quando há catálogo para mostrar. Pergunta ao banco no máximo a cada 30 s.
export function refresh(force) {
  if (!window.NH_CONFIG?.personagens || !W()?.aff) return Promise.resolve(false); if (wait) return wait; if (!force && state?.uid === uid() && performance.now() - at < 30_000) return Promise.resolve(on());
  const u = uid(); return wait = W().aff('persona_catalog').then(r => { state = { ...r, uid: u }; at = performance.now(); return on(); }, e => { console.warn('catálogo de personagens', e.message); if (state?.uid !== u) state = null; at = performance.now(); return on(); }).finally(() => { wait = null; });
}
export const on = () => !!state?.on && state.uid === uid() && items().length > 0;
export const items = () => (state?.items || []).filter(i => NAMES[i.code]).map(i => ({ key: 'look|p|' + i.code, code: i.code, name: NAMES[i.code][0], detail: NAMES[i.code][1], price: i.price, tag: nc(i.price) + ' NC', owned: i.owned, sale: !!state.buy }));
export const worn = () => { const l = LOOK.current(); return l?.persona ? l.key : ''; };
export const info = key => { const n = NAMES[key.split('|')[2]]; return n ? { name: n[0], detail: n[1], body: n[2] } : null; };

// null = volta ao operador. Trocar nunca cobra.
export async function use(code) { await W().aff('persona_use', { p_item: code }); await LOOK.own(); await LOOK.own(true); }

const ask = (t, x, cta) => new Promise(ok => { const d = document.getElementById('nhDlg'); let yes = false; G().nhModal(t, x, cta, () => { yes = true; }); d.addEventListener('close', () => ok(yes), { once: true }); });
/** Mostra o preço e só compra com a confirmação. Devolve 'ok', 'não' (desistiu) ou 'sair' (foi para a carteira). Erro: exceção com o texto para a tela. */
export async function buy(x) {
  await refresh(true); const now = items().find(i => i.code === x.code); if (!now || !now.owned && !now.sale) throw Error('A venda de personagens está fechada agora.'); if (now.owned) return 'ok';
  const carteira = (tab, need) => { G().openWallet(tab, need); return 'sair'; };
  if (!uid()) return await ask('Entre na sua conta', 'O personagem fica guardado na sua conta NEEWHONOR. Entre para comprar.', 'Entrar') ? carteira() : 'não';
  if (state.adult !== 'ok') return await ask('Verificação 18+', 'Com NeewCoin de verdade, comprar personagens é só para maiores de 18 anos, com a verificação de idade aprovada na sua conta.', 'Fazer a verificação') ? carteira('wd') : 'não';
  const conta = `${now.name}, ${now.detail}\nPreço: ${nc(now.price)} NC\nSeu saldo: ${nc(state.balance || 0)} NC`, falta = now.price - (state.balance || 0);
  if (falta > 0) return await ask('Saldo insuficiente', conta + '\n\nNada foi descontado.', 'Comprar NC') ? carteira('buy', Math.ceil(falta / 100)) : 'não';
  if (!await ask('Comprar personagem', conta + '\n\nVocê paga uma vez e ele fica na sua conta. Muda só a aparência: velocidade, vida e área de acerto são as mesmas.', `Comprar por ${nc(now.price)} NC`)) return 'não';
  const k = now.code + uid(); if (!tries.has(k)) tries.set(k, crypto.randomUUID());
  try { await W().aff('persona_buy', { p_key: tries.get(k), p_item: now.code, p_price: now.price }); tries.delete(k); }
  catch (e) { await refresh(true); if (!items().find(i => i.code === now.code)?.owned) { const m = e.message || ''; throw Error(/preço mudou/.test(m) ? 'O preço mudou. Confira e confirme de novo.' : /insuficiente/.test(m) ? 'Saldo insuficiente. Nada foi descontado.' : /fechada|venda/.test(m) ? 'A venda de personagens está fechada agora.' : 'Não consegui concluir a compra. Tente de novo: você não paga duas vezes.'); } }
  await refresh(true); W().refresh(); return 'ok';
}
