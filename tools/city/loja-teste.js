// Só para a prévia da cidade: faz o papel da conta, do saldo e do banco da NH Store dentro da própria página. Nada sai do aparelho e nenhum valor é real.
// As respostas têm a mesma forma das funções store_* do banco; o catálogo veio delas. Recarregar a página volta ao começo.
(() => {
  const base = new URL('../', document.currentScript.src).href, original = fetch.bind(window), pacotes = {}, bytes = b => Uint8Array.from(atob(b), c => c.charCodeAt(0)), pacote = n => pacotes[n] ||= original(base + 'pacote-loja' + n + '.json').then(r => { if (!r.ok) throw Error('pacote da loja'); return r.json(); }).catch(e => { delete pacotes[n]; throw e; });
  const blobs = new Map(), cria = URL.createObjectURL.bind(URL), solta = URL.revokeObjectURL.bind(URL); URL.createObjectURL = b => { const u = cria(b); blobs.set(u, b); return u; }; URL.revokeObjectURL = u => { blobs.delete(u); solta(u); };
  window.fetch = async (q, o) => { const u = typeof q === 'string' ? q : q.url || String(q); if (blobs.has(u)) return new Response(blobs.get(u)); const m = /\/((?:loja|club)\/assets\/[^?]+\.(?:glb|bin))$/.exec(new URL(u, location.href).pathname); if (!m) return original(q, o); const p = (await pacote(/pecas\/([\w-]+)\.[mf]\.glb$/.exec(m[1])?.[1].replace(/^/, '-') || ''))[m[1]]; return p ? new Response(bytes(p)) : new Response('', { status: 404 }); };
  window.NH_CONFIG = { loja: true, previa: true };
  let casa = window; try { if (parent !== window && parent.document) casa = parent; } catch {} // a compra continua valendo ao sair e entrar de novo na loja
  const S = casa.__nhLojaTeste ||= { saldo: 10000, tenho: [], pedidos: [], veste: null }, copia = x => JSON.parse(JSON.stringify(x)), erro = t => { throw Error(t); }; let cat;
  const conta = (look, itens) => { const lines = cat.products.filter(p => itens.includes(p.code) && !S.tenho.includes(p.code)).sort((a, b) => a.code < b.code ? -1 : 1).map(p => ({ code: p.code, name: p.name, price: p.price, discount: 0, net: p.price })), total = lines.reduce((s, l) => s + l.net, 0); return { lines, gross: total, discount: 0, total, hash: JSON.stringify([look, lines]) }; };
  const F = {
    store_catalog: () => ({ ...cat, products: cat.products.map(p => ({ ...p, state: S.tenho.includes(p.code) ? 'owned' : p.state })), wear: S.veste }),
    store_quote: ({ p_look, p_items }) => ({ ...conta(p_look, p_items), balance: S.saldo, owned: p_items.filter(c => S.tenho.includes(c)), out: [] }),
    store_buy: ({ p_key, p_look, p_items, p_hash }) => { const ja = S.pedidos.find(o => o.key === p_key); if (ja) return { ...ja, already: true }; const q = conta(p_look, p_items); if (q.hash !== p_hash) erro('o resumo mudou: confira e confirme de novo'); if (!q.lines.length) erro('não falta nenhuma peça para comprar'); if (q.total > S.saldo) erro('saldo insuficiente'); S.saldo -= q.total; S.tenho.push(...q.lines.map(l => l.code)); const id = crypto.randomUUID(), o = { key: p_key, id, ref: id.slice(0, 8).toUpperCase(), at: new Date().toISOString(), total: q.total, discount: 0, balance: S.saldo, items: q.lines.map(l => ({ code: l.code, name: l.name, net: l.net, refunded: false })) }; S.pedidos.unshift(o); return o; },
    store_mine: () => ({ balance: S.saldo, orders: S.pedidos }),
    store_wear_set: ({ p_body, p_skin, p_items, p_show }) => { S.veste = { body: p_body, skin: p_skin, items: p_items.filter(c => S.tenho.includes(c)), show: p_show }; return null; },
    store_link: () => ({ found: false, affiliate: false }), store_visit: () => false, store_aff: () => null,
  };
  const avisa = () => dispatchEvent(new Event('nhw')), W = window.NHW = { configured: true, ready: false, user: { id: 'visitante' }, info: { nick: 'Visitante', balance: S.saldo / 100 }, balance: () => S.saldo / 100, refresh() { W.info.balance = S.saldo / 100; avisa(); }, async aff(f, a) { if (!F[f]) erro('não disponível nesta prévia'); return copia(F[f](a || {}) ?? null); } };
  original(base + 'loja/catalogo.json').then(r => r.json()).then(c => { cat = c; W.ready = true; avisa(); }).catch(e => console.warn('catálogo', e));
})();
