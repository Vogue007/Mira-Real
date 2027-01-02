// Conta dos estúdios da cidade. Preço, saldo e posse vêm do banco (city_*); roupas, corpo e pele vêm da NH Store (store_*). Aqui nada disso é decidido.
// Sem conta ou com os estúdios desligados no banco, tudo pode ser provado e nada é vendido.
import { VISUAL } from './catalogo.js?v=1';
const W = () => window.NHW, at = p => new URL('../loja/' + p, import.meta.url).href, local = { le() { try { return JSON.parse(localStorage.getItem('nh_city_corpo')) || {}; } catch { return {}; } }, poe(v) { try { localStorage.setItem('nh_city_corpo', JSON.stringify(v)); } catch {} } };
const rpc = async (f, a) => { try { return await W().aff(f, a); } catch (e) { throw /fetch|network/i.test(e.message || '') ? Object.assign(Error('Sem conexão. Verifique a internet e tente de novo.'), { rede: 1 }) : e; } };
export const nc = c => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 }) + ' NC';
export async function abreConta() {
  const logado = !!W()?.user, C = { on: false, buy: false, test: true, balance: null, items: {}, logado, saved: [], loja: null, eu: { body: 'm', skin: 2, ...local.le(), look: { ...VISUAL }, lugar: {}, veste: {}, pecas: [] } };
  C.recarrega = async () => {
    if (!W()?.aff) return C; if (C.padrao) { Object.assign(C.eu, C.padrao); C.padrao = null; } C.eu.avatar = null; const [c, l, a] = await Promise.all([rpc('city_catalog').catch(() => null), window.NH_CONFIG?.loja ? rpc('store_catalog').catch(() => null) : null, window.NH_CONFIG?.avatar && logado ? import('../avatar/meu.js?v=1').then(m => m.meuAvatar(W())).catch(e => { console.warn('avatar', e); return null; }) : null]);
    if (c?.on) { C.on = true; C.buy = c.buy; C.test = c.test !== false; C.balance = c.balance; C.items = Object.fromEntries(c.items.map(i => [i.code, i])); C.saved = c.saved || []; if (c.look) C.eu.look = { ...VISUAL, ...c.look }; C.eu.lugar = c.place || {}; }
    if (l?.on) { C.loja = l; const w = l.wear; if (w) { C.eu.body = w.body; C.eu.skin = w.skin; C.eu.pecas = w.items; } C.eu.veste = C.roupas(C.eu.body); }
    if (a) { C.padrao = { body: C.eu.body, skin: C.eu.skin, veste: C.eu.veste }; C.eu.avatar = a; C.eu.body = a.body; C.eu.veste = C.roupas(a.body); } return C; }; // avatar do Avatar Studio: o visual padrão fica guardado e volta quando ele é tirado
  C.roupas = body => { const r = {}; for (const k of C.eu.pecas) { const p = C.loja?.products.find(x => x.code === k); if (p?.models[body]) r[p.slot] = at(p.models[body]); } return r; };
  C.meu = code => !!C.items[code]?.owned; C.falta = codes => [...new Set(codes)].filter(c => c && C.items[c] && !C.items[c].owned);
  C.orcar = codes => rpc('city_quote', { p_items: codes });
  // a chave fica guardada até a resposta chegar: se a internet cair no meio, tentar de novo devolve o mesmo recibo, sem cobrar outra vez
  C.comprar = async (codes, hash) => { const k = 'nh_city_compra', id = codes.slice().sort().join() + '|' + hash; let g = null; try { g = JSON.parse(sessionStorage.getItem(k)); } catch {} if (g?.id !== id) { g = { id, key: crypto.randomUUID() }; try { sessionStorage.setItem(k, JSON.stringify(g)); } catch {} } let r; try { r = await rpc('city_buy', { p_key: g.key, p_items: codes, p_hash: hash }); } catch (e) { if (!e.rede) try { sessionStorage.removeItem(k); } catch {} throw e; } try { sessionStorage.removeItem(k); } catch {} C.balance = r.balance; for (const l of r.lines) if (C.items[l.code]) C.items[l.code].owned = true; W().refresh?.(); return r; };
  C.guardar = async (look, saved) => { const r = await rpc('city_look_set', { p_look: look, p_saved: saved || null }); C.eu.look = { ...VISUAL, ...r.look }; C.saved = r.saved; return r; };
  C.guardarLugar = async v => { C.eu.lugar = await rpc('city_place_set', { p_place: { ...C.eu.lugar, ...v } }); }; // veículo, pintura e decoração preferidos: só gosto, sem valor
  C.corpo = async (body, skin) => { C.eu.body = body; C.eu.skin = skin; C.eu.veste = C.roupas(body); local.poe({ body, skin }); if (C.loja && logado) await rpc('store_wear_set', { p_body: body, p_skin: skin, p_items: C.eu.pecas, p_show: !!C.loja.wear?.show }).catch(() => {}); };
  return C.recarrega();
}
