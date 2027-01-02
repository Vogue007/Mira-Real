// NH Store: vitrine, provador e compra. Preço, posse, desconto, saldo e comissão vêm sempre do banco (store_*); aqui só se mostra.
import { miniatura } from './arquivos.js?v=1';
const $ = id => document.getElementById(id), W = window.NHW, CFG = window.NH_CONFIG || {}, palco = $('palco'), dlg = $('dlg'), ORDEM = ['top', 'bottom', 'shoes'], GRUPO = { top: 'Parte de cima', bottom: 'Parte de baixo', shoes: 'Calçado' }, VEST = p => /^vestido-/.test(p?.code || '');
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }, bt = (x, f, c = '') => { const b = el('button', c, x); b.type = 'button'; b.onclick = f; return b; };
const SVG = { x: 'M6 6l12 12M18 6 6 18', share: 'M12 15V4M8 7.5 12 3.5l4 4M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7', back: 'm14 6-6 6 6 6' }, ico = (k, r, f, c = '') => { const b = bt('', f, 'ico ' + c); b.setAttribute('aria-label', r); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SVG[k]}"/></svg>`; return b; };
const nc = c => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 }) + ' NC', guarda = { le(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, poe(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { } } };
let avT; const avisa = t => { if (/verificação de 18 anos/.test(t)) { const d = el('div', 'col'); d.append(el('p', 'nota', 'Com NeewCoin de verdade, a NH Store é só para maiores de 18 anos, com a verificação de idade aprovada na sua conta.'), bt('Fazer a verificação 18+', () => { const w = DENTRO ? parent : window; w.location.href = new URL('../#verificar', import.meta.url).href; if (DENTRO) w.location.reload(); }, 'go')); return janela('Verificação 18+', d); } $('aviso').textContent = t; $('aviso').classList.add('on'); clearTimeout(avT); avT = setTimeout(() => $('aviso').classList.remove('on'), 4200); };
const rpc = async (f, a) => { try { return await W.aff(f, a); } catch (e) { throw /fetch|network/i.test(e.message) ? Error('Sem conexão. Verifique a internet e tente de novo.') : e; } };

// Endereço: só três destinos existem, sempre por código simples. Qualquer outra coisa no link é ignorada.
const BOM = /^[a-z0-9]+(-[a-z0-9]+)*$/, TIPO = { look: 'look', peca: 'product', colecao: 'collection' };
function leLink(q) { for (const k in TIPO) { const v = q.get(k); if (v && v.length <= 60 && BOM.test(v)) return { k, v }; } return null; }
const Q = new URLSearchParams(location.search), DENTRO = Q.get('dentro') === '1' && parent !== window, codigo = /^[A-Za-z0-9]{6}$/.test(Q.get('c') || '') ? Q.get('c').toUpperCase() : null;
let destino = leLink(Q); if (codigo) try { if (!localStorage.getItem('nh_ref')) localStorage.setItem('nh_ref', codigo); } catch { } // mesma regra da página principal: o primeiro convite vale
if (destino) guarda.poe('nh_loja_volta', { ...destino, c: codigo, at: Date.now() }); // se o link do e-mail abrir outra página, a loja sabe para onde voltar
export const endereco = (k, v, c) => { const u = new URL(/^(www\.)?neewhonor\.com$/.test(location.hostname) ? 'https://neewhonor.com/loja/' : location.origin + location.pathname.replace(/[^/]*$/, '')); if (c) u.searchParams.set('c', c); u.searchParams.set(k, v); return u.href; };

let escolheu = false, cat = null, P = {}, cena = null, filtro = 'looks', eu = { body: 'm', skin: 2, ...guarda.le('nh_loja_eu') }, veste = {}, look = null, movendo = 'idle', meuCodigo = null, tela = '', comprando = false, vezes = 0;
const dono = p => p.state === 'owned', preco = p => dono(p) ? 'Já tenho' : p.state === 'out' ? 'Fora de coleção' : nc(p.price), foto = (src, alt = '') => { const i = el('img'); i.alt = alt; i.loading = 'lazy'; i.decoding = 'async'; return miniatura(i, src); };
// Lojas dos jogadores: só existem com criador: true no config.js e com a chave ligada no banco
let lojas = [], temAtelie = false; const deJogador = () => lojas.flatMap(l => l.items), aVenda = c => cat.products.some(p => p.code === c) || deJogador().some(p => p.code === c);
async function carrega() { cat = await rpc('store_catalog'); if (cat.on && CFG.criador) { lojas = await rpc('criador_lojas').catch(() => []) || []; temAtelie = !!W.user && await import('./criador.js?v=1').then(c => c.lerCasa(rpc)).then(c => c.on).catch(() => false); } $('criar').hidden = !(CFG.criador && cat.on && temAtelie); if (cat.on) { P = { ...P, ...Object.fromEntries([...deJogador(), ...cat.products].map(p => [p.code, p])) }; if (cat.wear && !carrega.feito) { eu = { body: cat.wear.body, skin: cat.wear.skin }; carrega.feito = 1; escolheu = true; } } $('teste').hidden = !cat.test; }

function conta() { const on = !!W.user; $('entrar').hidden = on; $('minhas').hidden = !on; $('saldo').hidden = !(on && W.info); if (W.info) $('saldo').textContent = nc(Math.round(W.balance() * 100)); }
function meio(t, p, ...b) { fecha(); tela = 'meio'; const d = el('div', 'meio'); d.append(el('h1', '', t), el('p', '', p), ...b); palco.replaceChildren(d); }
function fecha() { cena?.then(c => c.fechar()).catch(() => { }); cena = null; }

// ---------- vitrine ----------
function vitrine() {
  fecha(); tela = 'vitrine'; history.replaceState(null, '', location.pathname + (DENTRO ? '?dentro=1' : '')); document.title = 'NH Store';
  const semana = cat.week?.looks?.map(s => cat.looks.find(l => l.slug === s)).filter(Boolean) || [], topo = semana[0] || cat.looks[0], v = el('div', 'vit'), f = el('section', 'fach'), s = el('div', 'sem'), t = el('div'); if (topo) { t.append(el('p', '', cat.week?.title || 'Look em destaque'), el('h1', '', topo.name)); s.append(t, bt('Provar este look', () => abreLook(topo), 'go')); f.append(s); }
  const lado = el('section', 'lado'), fs = el('div', 'filtro'), g = el('div', 'pecas'), op = [['looks', 'Tudo'], ...cat.collections.filter(c => c.slug === 'feminino').map(c => [c.slug, c.name]), ...(cat.products.some(VEST) ? [['vestidos', 'Vestidos']] : []), ...ORDEM.filter(k => cat.products.some(p => p.slot === k)).map(k => ['s:' + k, GRUPO[k]]), ...(lojas.length ? [['lojas', 'Lojas dos jogadores']] : []), ...cat.collections.filter(c => c.slug !== 'feminino').map(c => [c.slug, c.name])], looks = () => filtro === 'looks' ? cat.looks : cat.looks.filter(l => l.items.some(c => filtro === 'vestidos' ? VEST(P[c]) : P[c]?.collection === filtro));
  const pinta = () => { fs.replaceChildren(...op.map(([k, n]) => { const b = bt(n, () => { filtro = k; pinta(); }); b.setAttribute('aria-pressed', k === filtro); return b; })); g.scrollTop = g.scrollLeft = 0;
    if (filtro === 'lojas') return g.replaceChildren(...lojas.flatMap(l => { const h = el('h2', 'de', l.name); h.append(el('small', '', 'de ' + l.nick)); return [h, ...l.items.map(p => cartao(p, () => abrePeca(p)))]; }));
    const ls = looks(); g.replaceChildren(...ls.map(l => { const b = bt('', () => abreLook(l), 'peca look'), ps = l.items.map(c => P[c]).filter(Boolean), falta = ps.filter(p => p.state === 'available'); b.append(foto(`assets/miniaturas/look-${l.slug}-${corpoDe(l.items)}.webp`), el('b', '', l.name), el('span', falta.length ? '' : 'foi', falta.length ? nc(falta.reduce((s, p) => s + p.price, 0)) : 'Já tenho')); return b; }), ...(ls.length ? [el('h2', '', 'Peça por peça')] : []), ...Object.values(P).filter(p => p.state !== 'out' && cat.products.includes(p) && (filtro === 'looks' || p.collection === filtro || (filtro === 'vestidos' ? VEST(p) : 's:' + p.slot === filtro && !VEST(p)))).map(p => cartao(p, () => abrePeca(p)))); if (!g.children.length) g.append(el('p', 'vazio', 'Nada por aqui agora.')); };
  pinta(); lado.append(fs, g); v.append(f, lado); palco.replaceChildren(v);
}
const cartao = (p, f) => { const b = bt('', f, 'peca'); b.append(foto(p.thumb), el('b', '', p.name), el('span', p.state === 'available' ? '' : 'foi', preco(p))); if (p.creator) b.append(el('span', 'por', 'por ' + p.creator.nick)); return b; };
// vestido ocupa a parte de cima e a de baixo: entrar um tira o outro
function poe(p) { if (VEST(p)) delete veste.bottom; else if (p.slot === 'bottom' && VEST(veste.top)) delete veste.top; veste[p.slot] = p; }
// peça feminina abre no corpo 2, até a pessoa escolher o próprio corpo
const dela = cs => cs.some(c => P[c]?.collection === 'feminino'), corpoDe = cs => escolheu ? eu.body : dela(cs) ? 'f' : guarda.le('nh_loja_eu')?.body || 'm';
function abreLook(l) { look = l; veste = {}; for (const c of l.items) if (P[c]) poe(P[c]); eu = { ...eu, body: corpoDe(l.items) }; provador(); }
function abrePeca(p) { look = null; veste = { [p.slot]: p }; eu = { ...eu, body: corpoDe([p.code]) }; provador(); }

// ---------- provador ----------
function provador() {
  tela = 'provador'; const alvo = look ? ['look', look.slug] : Object.values(veste)[0] ? ['peca', Object.values(veste)[0].code] : null; if (alvo) history.replaceState(null, '', location.pathname + `?${codigo ? `c=${codigo}&` : ''}${alvo[0]}=${alvo[1]}${DENTRO ? '&dentro=1' : ''}`);
  if (!palco.querySelector('.prov')) {
    const d = el('div', 'prov'), c = el('section', 'cena'), carga = el('p', 'carga', 'Abrindo o provador…'), mov = el('div', 'mov'), eus = el('details', 'eu'); d.append(c, el('section', 'sac')); c.append(carga, mov, eus); palco.replaceChildren(d);
    for (const [k, n] of [['idle', 'Parar'], ['walk', 'Andar'], ['run', 'Correr'], ['dance1', 'Dançar'], ['sit', 'Sentar']]) { const b = bt(n, () => { movendo = k; cena?.then(x => x.mover(k)); mov.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); }); b.setAttribute('aria-pressed', k === movendo); mov.append(b); }
    eus.append(el('summary', '', 'Meu personagem'), personagem()); const leve = guarda.le('nh_loja_leve') ?? (innerWidth < 900 && (navigator.hardwareConcurrency || 8) <= 4);
    cena = import('./provador.js?v=4').then(m => m.abrirProvador(c, { eu, leve })).then(x => { carga.textContent = ''; x.mover(movendo); return x; }); cena.catch(e => { console.warn('provador', e); carga.textContent = 'O provador 3D não abriu neste aparelho. Você ainda pode ver as peças e comprar.'; });
  }
  sacola(); const carga = palco.querySelector('.carga'), meu = ++vezes; cena?.then(() => { if (meu === vezes) carga.textContent = 'Vestindo…'; }).catch(() => { }); Promise.allSettled(ORDEM.map(s => cena?.then(c => c.vestir(s, veste[s] || null)).catch(e => { console.warn('peça', e); if (veste[s] && tela === 'provador') avisa(`Não consegui abrir ${veste[s].name}. Tente de novo.`); }))).then(() => cena?.then(() => { if (meu === vezes) carga.textContent = ''; }).catch(() => { }));
}
function personagem() {
  const d = el('div'), pinta = () => { d.replaceChildren(); for (const [k, n] of [['m', 'Corpo 1'], ['f', 'Corpo 2']]) { const b = bt(n, () => muda({ body: k })); b.setAttribute('aria-pressed', eu.body === k); d.append(b); }
    ['#eac3a2', '#c98f66', '#9a623f', '#6d4029', '#3f2419'].forEach((c, i) => { const b = bt('', () => muda({ skin: i }), 'tom'); b.style.background = c; b.setAttribute('aria-label', `Tom de pele ${i + 1}`); b.setAttribute('aria-pressed', eu.skin === i); d.append(b); }); const q = guarda.le('nh_loja_leve'), b = bt('Imagem leve', () => { guarda.poe('nh_loja_leve', !(q ?? false)); fecha(); palco.replaceChildren(); provador(); }); b.setAttribute('aria-pressed', !!q); d.append(b); };
  const muda = x => { if (x.body) escolheu = true; eu = { ...eu, ...x }; guarda.poe('nh_loja_eu', eu); pinta(); cena?.then(c => c.eu(eu)).catch(() => avisa('Não consegui trocar o personagem. Tente de novo.')); if (W.user) salvaLook(true); }; pinta(); return d;
}
const falta = () => ORDEM.map(s => veste[s]).filter(p => p?.state === 'available'), lookVale = () => look && Object.values(veste).length && Object.values(veste).every(p => look.items.includes(p.code)) ? look : null;
function sacola() {
  const s = palco.querySelector('.sac'); if (!s) return; const h = el('header'), ul = el('ul', 'linhas'), pe = el('div', 'pe'), usa = ORDEM.filter(k => veste[k]), f = falta(), l = lookVale(); h.append(ico('back', 'Voltar à vitrine', vitrine), el('h1', '', l ? l.name : 'Meu look'), ico('share', 'Compartilhar', compartilha));
  for (const k of usa) { const p = veste[k], li = el('li'), t = el('div'); t.append(el('b', '', p.name), el('small', dono(p) ? 'tenho' : p.state === 'out' ? 'fora' : '', dono(p) ? 'Já tenho' : p.state === 'out' ? 'Fora de coleção' : `Disponível por ${nc(p.price)}`)); const b = bt('Tirar', () => { delete veste[k]; cena?.then(c => c.vestir(k, null)); sacola(); }, 'tira'); b.setAttribute('aria-label', 'Tirar ' + p.name); if (p.creator) { t.append(el('small', 'por', `Criada por ${p.creator.nick}`)); if (!dono(p)) t.append(bt('Denunciar', () => import('./criador.js?v=1').then(c => c.denuncia(ctx, p)), 'den')); } li.append(foto(p.thumb), t, b); ul.append(li); }
  if (!usa.length) ul.append(el('li', 'vazio', 'Escolha uma peça para provar.')); ul.append(bt('Trocar ou incluir peça', escolhe, 'mais'));
  for (const p of usa.map(k => veste[k]).filter(p => p.credit && !/CC0/.test(p.credit))) { const li = el('li', 'autor'), a = el('a', '', `Molde de ${p.name}: ${p.credit}. Adaptado pela NH.`); if (/^https:\/\//.test(p.source || '')) { a.href = p.source; a.target = '_blank'; a.rel = 'noopener'; } li.append(a); ul.append(li); }
  if (f.length) { const d = el('p', 'soma num'); d.append(el('span', '', f.length === usa.length ? 'Total' : 'Falta para completar'), el('span', '', nc(f.reduce((a, p) => a + p.price, 0)))); pe.append(d, bt(cat.buy ? f.length === usa.length ? 'Comprar' : 'Comprar o que falta' : 'Compras fechadas', () => comprar(), 'go')); pe.lastChild.disabled = !cat.buy; }
  else if (usa.some(k => dono(veste[k]))) pe.append(bt('Usar este look', () => salvaLook(), 'go'));
  if (sacola.af) pe.append(el('small', '', 'Você chegou pelo link de um afiliado. A compra pode gerar comissão para quem indicou você. O preço não muda.')); s.replaceChildren(h, ul, pe);
}
function escolhe() {
  const d = el('div', 'col'); for (const [nome, t] of [['Vestidos', VEST], ...ORDEM.map(s => [GRUPO[s], p => p.slot === s && !VEST(p)])]) { const g = el('div', 'esc'); g.append(...[...cat.products, ...deJogador().filter(p => !dono(p))].filter(p => t(p) && p.state !== 'out').sort((a, b) => eu.body === 'f' ? dela([b.code]) - dela([a.code]) : 0).map(p => cartao(p, () => { poe(p); if (look && !look.items.includes(p.code)) look = null; dlg.close(); provador(); }))); if (g.children.length) d.append(el('b', '', nome), g); } janela('Escolher peça', d);
}
async function salvaLook(quieto) { if (!W.user) return quieto || entrar(); try { const itens = quieto ? cat.wear?.items || [] : ORDEM.map(s => veste[s]).filter(p => p && dono(p)).map(p => p.code); await rpc('store_wear_set', { p_body: eu.body, p_skin: eu.skin, p_items: itens, p_show: !!cat.wear?.show }); cat.wear = { ...eu, items: itens, show: !!cat.wear?.show }; if (!quieto) avisa('Pronto: seu personagem usa este look no jogo todo.'); } catch (e) { if (!quieto) avisa(e.message); } }

// ---------- janelas ----------
function janela(t, ...x) { dlg.className = ''; dlg.replaceChildren(ico('x', 'Fechar', () => dlg.close(), 'x'), el('h2', '', t), ...x); if (!dlg.open) dlg.showModal(); return dlg; }
dlg.addEventListener('click', e => { if (e.target === dlg && !comprando) dlg.close(); }); dlg.addEventListener('cancel', e => { if (comprando) e.preventDefault(); });
const linhas = (r, tot) => { const d = el('dl', 'conta num'), p = (a, b, c) => { const x = el('div', c || ''); x.append(el('dt', '', a), el('dd', '', b)); d.append(x); }; for (const l of r.lines) p(l.name, nc(l.price ?? l.net)); if (r.discount) p('Desconto do look', '− ' + nc(r.discount)); p(tot, nc(r.total), 'tot'); return d; };

// Compra: o resumo vem do banco com uma assinatura. Se algo mudar antes de confirmar, o banco recusa e a pessoa vê a conta nova.
async function comprar(recado) {
  if (!W.user) return entrar(() => comprar()); const codes = falta().map(p => p.code), l = lookVale(); if (!codes.length) { if (recado) { dlg.close(); avisa(recado); } return; }
  let q; try { q = await rpc('store_quote', { p_look: l?.slug || null, p_items: codes }); } catch (e) { return avisa(e.message); }
  const chave = crypto.randomUUID(), erro = el('p', 'erro', recado || ''), pouco = q.balance < q.total, ok = bt(`Pagar ${nc(q.total)}`, null, 'go'), corpo = el('div', 'col larga'), a = el('div', 'col'), b = el('div', 'col'); a.append(linhas(q, 'Total'));
  const s = el('p', 'num nota', pouco ? `Seu saldo é ${nc(q.balance)}. Faltam ${nc(q.total - q.balance)}.` : `Seu saldo depois da compra: ${nc(q.balance - q.total)}.`); b.append(s, el('p', 'nota', 'Se alguém indicou você, esta compra pode gerar comissão para essa pessoa. O preço é o mesmo. Só NeewCoin compra roupas; NX não vale aqui.'), erro);
  if (pouco) { const c = el('a', 'go', 'Comprar NeewCoin'); c.href = '../'; c.style.cssText = 'display:grid;place-items:center;text-decoration:none'; b.append(c); } else b.append(ok); corpo.append(a, b); janela('Confirmar compra', corpo);
  ok.onclick = async () => { if (comprando) return; comprando = true; ok.disabled = true; ok.textContent = 'Comprando…'; erro.textContent = '';
    try { const r = await rpc('store_buy', { p_key: chave, p_look: l?.slug || null, p_items: codes, p_hash: q.hash, p_code: codigo }); comprando = false; await recarrega(); W.refresh(); await salvaLook(true); const d = el('div', 'col'); d.append(linhas(q, 'Você pagou'), bt('Usar este look', async () => { await salvaLook(); dlg.close(); }, 'go'), el('p', 'nota', 'As peças são suas, mesmo depois que saírem da coleção.')); janela('Compra feita', d); }
    catch (e) { comprando = false; if (/resumo mudou/.test(e.message)) { await recarrega(); return comprar('O preço ou as peças mudaram. Confira o resumo novo.'); } if (!W.user) return entrar(() => comprar()); erro.textContent = e.message; ok.disabled = false; ok.textContent = 'Tentar de novo'; } };
}
async function recarrega() { await carrega(); for (const s of ORDEM) if (veste[s] && P[veste[s].code]) { const p = P[veste[s].code]; veste[s] = !aVenda(p.code) && !dono(p) ? { ...p, state: 'out' } : p; } if (tela === 'provador') sacola(); }

// Entrada na conta: o mesmo código por e-mail da página principal. O look provado fica esperando aqui.
function entrar(depois) {
  let passo = 'mail', novo = false, mail = ''; const f = el('form'), erro = el('p', 'erro'), campo = (r, a) => { const l = el('label', '', r), i = el('input'); Object.assign(i, a); l.append(i); return [l, i]; }, [lm, im] = campo('E-mail', { type: 'email', autocomplete: 'email', required: true }), [ln, inick] = campo('Apelido', { autocomplete: 'nickname', maxLength: 20 }), [lc, ic] = campo('Código', { inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 10 }), go = el('button', 'go'), alt = bt('', () => { erro.textContent = ''; if (passo === 'cod') passo = 'mail'; else novo = !novo; pinta(); }, 'alt'), txt = el('p', 'nota');
  const pinta = () => { lm.hidden = passo === 'cod'; im.required = passo !== 'cod'; ln.hidden = passo === 'cod' || !novo; lc.hidden = passo !== 'cod'; go.textContent = passo === 'cod' ? 'Entrar' : novo ? 'Criar conta' : 'Receber código'; alt.textContent = passo === 'cod' ? 'Usar outro e-mail' : novo ? 'Já tenho conta' : 'Criar conta'; dlg.querySelector('h2').textContent = passo === 'cod' ? 'Confira seu e-mail' : novo ? 'Crie sua conta' : 'Entre para comprar'; txt.textContent = passo === 'cod' ? `Digite o código que enviamos para ${mail}.` : 'É a mesma conta do jogo. Seu look continua aqui.'; };
  f.append(txt, lm, ln, lc, erro, go, alt); janela('Entrar', f); pinta(); (im.focus(), 0);
  f.onsubmit = async e => { e.preventDefault(); erro.textContent = ''; go.disabled = true; try {
    if (!W.ready) throw Error('Não consegui falar com o servidor de contas. Tente de novo.');
    if (passo === 'cod') { await W.verify(mail, ic.value.replace(/\D/g, '')); for (let i = 0; i < 60 && !(W.user && W.info); i++) await new Promise(r => setTimeout(r, 100)); if (!W.user) throw Error('Não consegui entrar. Tente de novo.'); dlg.close(); await recarrega(); if (depois) depois(); else avisa('Você entrou.'); return; }
    mail = im.value.trim().toLowerCase(); const nick = inick.value.trim().replace(/\s+/g, ' '); if (novo) { const s = await W.nickCheck(nick); if (s !== 'ok') throw Error(s === 'taken' ? 'Este apelido já está em uso.' : 'Use de 3 a 20 letras ou números no apelido.'); } const d = leLink(new URLSearchParams(location.search)); if (d) guarda.poe('nh_loja_volta', { ...d, c: codigo, at: Date.now() }); await W.sendCode(mail, { nick: novo ? nick : '', create: novo }); passo = 'cod'; pinta(); ic.focus();
  } catch (x) { erro.textContent = x.message; } finally { go.disabled = false; } };
}
async function minhas() {
  let m; try { m = await rpc('store_mine'); } catch (e) { return avisa(e.message); } const d = el('div', 'col'), tenho = cat.products.filter(dono), g = el('div', 'esc'); g.append(...tenho.map(p => cartao(p, () => { look = null; poe(p); dlg.close(); provador(); }))); d.append(tenho.length ? g : el('p', 'nota', 'Você ainda não tem peças.'));
  const sw = el('label', 'sw'), c = el('input'); c.type = 'checkbox'; c.checked = !!cat.wear?.show; c.onchange = async () => { try { await rpc('store_wear_set', { p_body: eu.body, p_skin: eu.skin, p_items: cat.wear?.items || [], p_show: c.checked }); cat.wear = { ...eu, items: cat.wear?.items || [], show: c.checked }; avisa(c.checked ? 'Seu look aparece no Club e nas partidas.' : 'Agora só você vê o seu look.'); } catch (e) { c.checked = !c.checked; avisa(e.message); } }; sw.append(c, 'Deixar outras pessoas verem meu look no Club e nas partidas'); d.append(sw);
  for (const o of (m.orders || []).slice(0, 10)) { const x = el('dl', 'conta num'); x.append(el('dt', '', new Date(o.at || o.created_at).toLocaleDateString('pt-BR'))); for (const l of o.items) { const r = el('div'); r.append(el('dt', '', l.name + (l.refunded ? ' (devolvida)' : '')), el('dd', '', nc(l.net))); x.append(r); } d.append(x); } janela('Minhas peças', d);
}
// Compartilhar: o afiliado manda o próprio link; os outros, o endereço simples da loja.
async function compartilha() {
  const l = lookVale(), p = Object.values(veste)[0]; if (!l && !p) return avisa('Vista uma peça primeiro.'); if (W.user && CFG.afiliados && !meuCodigo) meuCodigo = (await rpc('store_aff').catch(() => null))?.code || null;
  mostraLink(l ? l.name : p.name, endereco(l ? 'look' : 'peca', l ? l.slug : p.code, W.user ? meuCodigo : null));
}
async function mostraLink(nome, url) {
  const d = el('div', 'col'), qr = el('div', 'qr'), duo = el('div', 'duo'); d.append(qr, el('p', 'lk', url.replace(/^https?:\/\//, '')), duo); if (!window.qrcode) await new Promise(r => { const s = el('script'); s.src = '../assets/vendor/qrcode.js'; s.onload = s.onerror = r; document.head.append(s); }); try { const q = window.qrcode(0, 'M'); q.addData(url); q.make(); qr.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); qr.setAttribute('role', 'img'); qr.setAttribute('aria-label', 'QR Code do link'); } catch { qr.hidden = true; }
  const c = bt('Copiar link', async () => { try { await navigator.clipboard.writeText(url); c.textContent = '✓ Link copiado'; } catch { avisa('Segure o link para copiar.'); } }, 'sec'); duo.append(c, bt('Enviar', async () => { const text = `Olha esse look na NH Store: ${nome}`; if (navigator.share) try { await navigator.share({ text, url }); } catch { } else open('https://wa.me/?text=' + encodeURIComponent(text + ' ' + url), '_blank', 'noopener'); }, 'go')); janela('Compartilhar', d);
}

const ctx = { el, bt, ico, nc, rpc, avisa, janela, palco, dlg, foto, W, CFG, recarrega, vitrine, entrar, fecha, meio, tela: t => { tela = t; document.title = 'Ateliê NH'; }, provarPeca: p => { look = null; veste = { [p.slot]: P[p.code] || { ...p, state: 'owned' } }; provador(); } };
$('criar').onclick = () => import('./criador.js?v=1').then(c => c.atelie(ctx)).catch(e => { console.warn('ateliê', e); avisa('Não consegui abrir o ateliê. Tente de novo.'); });
$('entrar').onclick = () => entrar(); $('minhas').onclick = minhas; $('marca').onclick = () => cat?.on && vitrine();
$('sair').onclick = e => { if (DENTRO) { e.preventDefault(); parent.postMessage({ nhLoja: 'fechar' }, location.origin); } };
addEventListener('nhw', () => { conta(); const id = W.user?.id || null; if (cat && id !== comeco.id) { comeco.id = id; meuCodigo = null; recarrega().catch(() => { }); } });
async function comeco() {
  if (!W?.configured) return meio('Loja indisponível', 'A conta do jogo não está ligada nesta página.'); palco.replaceChildren(el('div', 'meio', 'Abrindo a loja…')); for (let i = 0; i < 80 && !W.ready; i++) await new Promise(r => setTimeout(r, 100)); conta(); comeco.id = W.user?.id || null;
  try { await carrega(); } catch (e) { return meio('Não consegui abrir a loja', e.message, bt('Tentar de novo', comeco, 'go')); }
  if (!cat.on) return meio('A NH Store abre em breve', 'As roupas ainda estão sendo preparadas.');
  if (!destino) return vitrine();
  try { const r = await rpc('store_link', { p_kind: TIPO[destino.k], p_target: destino.v, p_code: codigo }); sacola.af = r.affiliate; if (codigo) { let v = guarda.le('nh_loja_v'); if (!v) guarda.poe('nh_loja_v', v = crypto.randomUUID()); rpc('store_visit', { p_kind: TIPO[destino.k], p_target: destino.v, p_code: codigo, p_visitor: v }).catch(() => { }); }
    if (!r.found) { vitrine(); return avisa('Este link não existe mais. Veja as peças da loja.'); } for (const p of r.products) P[p.code] ||= p; guarda.poe('nh_loja_volta', null);
    if (destino.k === 'colecao') { filtro = destino.v; return vitrine(); } if (r.look) return abreLook(r.look); abrePeca(r.products[0]);
  } catch (e) { vitrine(); avisa(e.message); }
}
comeco();
