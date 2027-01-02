// Carteira: Comprar, Sacar, Extrato e Limites. Aqui só se desenha e se pede; preço, taxa, saldo, limite, pausa e saque são decididos no servidor (wallet.js).
// Peças que vêm do jogo: $, nc, NW, toast, leave (voltar), contact (editar país, cidade e telefone).
window.NHWalletUI = function ({ $, nc, NW, toast, leave, contact }) {
const PATHS = {
  buy: 'M3 6h18v13H3z M3 10h18 M6 15h4', wd: 'M4 13v7h16v-7 M12 15V3m-5 5 5-5 5 5', hist: 'M5 3l2 1 2-1 3 1 3-1 2 1 2-1v18l-3-1-2 1-2-1-3 1-2-1-2 1z M9 9h6m-6 4h6m-6 4h3',
  rg: 'M12 2l8.5 3v6q0 7-8.5 11Q3.5 18 3.5 11V5z M8.7 11.600l2.4 2.4 4.7-5', eye: 'M2 12Q12-3 22 12Q12 27 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0', blind: 'M2 2l20 20 M3 8l-1 4q6 9 14 6 M8 6q8-3 14 6l-3 4',
  help: 'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0 M9 9a3 3 0 1 1 4.5 2.600Q12 12 12 14M12 17h.01', close: 'M5 5l14 14M5 19 19 5', plus: 'M4 12h16M12 4v16', minus: 'M4 12h16',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21q0-7 8-7t8 7', set: 'M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  pix: 'M10 2q2-2 4 0l8 8q2 2 0 4l-8 8q-2 2-4 0l-8-8q-2-2 0-4z M4 8h3q1 0 2 1l2 2q1 1 2 0l2-2q1-1 2-1h3 M4 16h3q1 0 2-1l2-2q1-1 2 0l2 2q1 1 2 1h3',
  cup: 'M7 3h10v6q0 6-5 6T7 9zM7 5H3q0 7 5 7m9-7h4q0 7-5 7m-4 3v5m-4 1h8', aim: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 2v5m0 10v5M2 12h5m10 0h5', clock: 'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0M12 6v6l4 2',
  fee: 'M5 19L19 5M10 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M20 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0', gift: 'M3 9h18v4H3z M5 13v8h14v-8 M12 9v12 M12 9C7 9 6 3 9 3s3 6 3 6 0-6 3-6 2 6-3 6', bag: 'M5 8h14l1 13H4z M8 8q0-5 4-5t4 5', back: 'M9 14 4 9l5-5M4 9h10q6 0 6 6t-6 6h-3', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7',
};
const svg = n => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' + (n === 'usdt' ? '<circle cx="12" cy="12" r="11.5" fill="#27a886" stroke="none"/><path stroke="#fff" stroke-width="2.6" d="M6.5 7h11M12 7v11"/><ellipse cx="12" cy="12" rx="8" ry="1.7" stroke="#fff" stroke-width=".85"/>' : `<path d="${PATHS[n]}"/>`) + '</svg>';
const el = h => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
// Monta um elemento. Cada pedaço de texto vira um nó próprio, para o i18n.js traduzir a frase sem mexer nos números.
const mk = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.flat(3).filter(k => k != null && k !== false)); return e; };
const btn = (cls, act, ...kids) => { const b = mk('button', cls, ...kids); b.type = 'button'; b.onclick = act; return b; };
const ico = n => el(svg(n)), put = (node, ...parts) => node.replaceChildren(...parts.flat().filter(k => k != null && k !== false));
const loc = () => window.NHI18N ? NHI18N.locale : 'pt-BR', cap = t => t ? t[0].toUpperCase() + t.slice(1) : '';
const when = (t, o = { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) => new Date(t).toLocaleString(loc(), o), dm = t => when(t, { day: '2-digit', month: '2-digit' }), dmh = t => when(t, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }), hm = t => when(t, { hour: '2-digit', minute: '2-digit' });
const cents = s => /^\d{1,7}([.,]\d{1,2})?$/.test(s.trim()) ? Math.round(parseFloat(s.replace(',', '.')) * 100) : NaN; // '1.000' não passa: podia ser mil ou um
const plain = c => String(c / 100).replace('.', loc() === 'en-US' ? '.' : ','), pct = r => nc(r * 100).replace(/[.,]00$/, '') + '%';
const code = id => String(id).replace(/-/g, '').slice(0, 8).toUpperCase();
const mail = m => m.replace(/^(.{1,2})[^@]*/, '$1•••'), person = n => { const p = String(n || '').trim().split(/\s+/); return p[0] + (p.length > 1 ? ' ' + p.at(-1)[0] + '.' : ''); };

/* ---- valores escondidos: o número não fica nem na tela nem para o leitor de tela ---- */
let hid = false; try { hid = localStorage.getItem('nh_hide') === '1'; } catch (e) {}
const secret = t => hid ? mk('span', 'wHid', el('<span aria-hidden="true">••••</span>'), mk('span', 'sr', 'valor oculto')) : mk('span', 'notr', t);
function drawEye() { const b = $('wEye'); put(b, ico(hid ? 'blind' : 'eye')); b.setAttribute('aria-label', hid ? 'Mostrar valores' : 'Ocultar valores'); b.setAttribute('aria-pressed', hid); }

/* ---- janela ---- */
let dlgBusy = false;
const rows = list => { const d = mk('dl', 'wRows'); for (const r of list) if (r) d.append(mk('div', r[2] || '', mk('dt', '', r[0]), mk('dd', '', r[1]))); return d; };
const note = (...t) => mk('p', 'note', ...t), warn = (...t) => mk('p', 'note warn', ...t);
// act devolve false para a janela continuar aberta; erro aparece dentro dela
function modal(title, body, ok, act, no = act && 'Cancelar') {
  const d = $('wDlg'), err = mk('div'), yes = btn('gold', null, ok || 'Fechar'), out = no && btn('wSec', () => d.close(), no), x = btn('wIc', () => d.close(), ico('close')), t = mk('h2', '', title);
  err.setAttribute('role', 'alert'); x.setAttribute('aria-label', 'Fechar'); t.id = 'wDlgT'; dlgBusy = false;
  yes.onclick = async () => {
    if (dlgBusy) return; if (!act) return d.close();
    dlgBusy = true; err.textContent = ''; for (const b of [yes, out, x]) if (b) b.disabled = true; d.setAttribute('aria-busy', 'true');
    let keep, fail; try { keep = await act(); } catch (e) { fail = e; }
    dlgBusy = false; d.removeAttribute('aria-busy'); if (!yes.isConnected) return; // outra janela já tomou o lugar
    for (const b of [yes, out, x]) if (b) b.disabled = false;
    if (fail) { err.textContent = cap(fail.message); yes.focus(); } else if (keep !== false) d.close();
  };
  put(d, mk('div', 'wDh', t, x), mk('div', 'wDb', body), err, mk('div', 'wDf', out, yes)); if (!d.open) d.showModal(); yes.focus({ preventScroll: true }); return d;
}
$('wDlg').addEventListener('cancel', e => { if (dlgBusy) e.preventDefault(); });
$('wDlg').addEventListener('close', () => { const a = document.activeElement; if (!a || a === document.body) $('wT' + tab)?.focus({ preventScroll: true }); }); // quem abriu pode ter sido redesenhado

/* ---- abas e saldos ---- */
let tab = 'buy';
const TABS = ['buy', 'wd', 'hist', 'rg'];
function pick(t) { tab = TABS.includes(t) ? t : 'buy'; for (const b of $('wTabs').children) { const on = b.dataset.t === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $(b.getAttribute('aria-controls')).hidden = !on; } if (tab === 'hist') page(); }
$('wTabs').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; const t = b.dataset.t; if (t === 'wd' && (wdView || wdAsk)) { wdView = ''; drawWd(); } if (t === 'hist') loadHist(); if (t === 'rg') loadRg(); pick(t); };
$('wTabs').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const b = $('wT' + TABS[(TABS.indexOf(tab) + d + 4) % 4]); b.click(); b.focus(); };
function open(t, need) {
  pick(t); if (need) setAmount(Math.ceil(need) * 100); err('wErr2'); draw(); const W = NW(); if (!W || !W.user) return;
  W.refresh(); hPage = 0; loadHist(); loadRg(); wdKeyEdit = wdSent = false; wdView = ''; drawWd(); if (order?.poll) poll(order, true);
}
const err = (id, t) => { $(id).textContent = t ? cap(t) : ''; };
let drawn = '';
function draw() {
  const W = NW(), on = !!(W && W.user); $('wOff').hidden = !!W; $('wLogin').hidden = !W || on; $('wMain').hidden = $('wTabs').hidden = !on;
  if (!on) { drawn = ''; if (order) { clearTimeout(order.timer); order = null; drawPay(); } $('wCodeBox').hidden = !sentTo; $('wSend').textContent = sentTo ? 'Entrar com o código' : 'Receber código'; return; }
  const i = W.info, key = JSON.stringify([W.user.id, hid, loc(), i?.balance, i?.promo, i?.real_money, i?.daily_ready, i?.daily_bonus]);
  if (key !== drawn) { drawn = key;
    put($('wBig'), i ? secret(nc(i.balance)) : '–'); put($('wNx'), i ? secret(nc(i.promo || 0)) : '–');
    put($('wMode'), !i ? 'Carregando…' : i.real_money ? '1 NC = US$ ' + nc(1) : mk('span', 'test', 'Moedas de teste'));
    $('wWho').textContent = mail(W.user.email || ''); $('wDaily').hidden = !i?.daily_ready; put($('wDaily'), ico('gift'), 'Bônus', mk('b', 'notr', '+' + nc(i?.daily_bonus))); }
  if (wdCountry !== undefined && wdCountry !== home()) drawWd();
}
$('wEye').onclick = () => { hid = !hid; try { localStorage.setItem('nh_hide', hid ? '1' : '0'); } catch (e) {} redraw(); };
function redraw() { drawEye(); draw(); drawHist(); drawRg(); if (wdAsk || wdView) drawWd(true); sync(); }
addEventListener('nhlang', redraw);
$('wDaily').onclick = async () => { const b = $('wDaily'); if (b.disabled) return; b.disabled = true; try { await NW().daily(); toast('Bônus recebido!'); loadHist(); } catch (e) { toast(cap(e.message)); } finally { b.disabled = false; } };
$('wBack').onclick = () => leave();
$('wCardNc').onclick = () => modal('NeewCoins · NC', [note('1 NC vale US$ 1,00. Use nos desafios e nas compras do jogo.'), note('A aba Sacar mostra quanto do saldo pode sair.')], 'Ver extrato', () => { cur = 'NC'; filt = 'all'; $('wTabs').querySelector('[data-t=hist]').click(); drawHist(); }, 'Fechar');
$('wCardNx').onclick = () => modal('Moeda do jogo · NX', [note('Use NX em munição e skins. NX não pode ser sacado nem usado em desafios.')], 'Entendi');
$('wHelp').onclick = () => modal('Ajuda da carteira', [note('Toque em um saldo para saber para que ele serve. No extrato, toque em uma linha para ver os detalhes.'), note('O olho esconde seus valores na tela.'), note('Em Limites você define um teto por dia ou pausa a conta.')], 'Entendi');
$('wAcc').onclick = () => { const W = NW(); if (!W?.user) return; const d = $('wDlg');
  modal('Sua conta', [mk('p', 'note notr', mail(W.user.email || '')), mk('div', 'wMenu', btn('wSec', () => { d.close(); contact(); }, 'Editar meus dados'), btn('wSec', () => { d.close(); document.getElementById('langDlg')?.showModal(); }, 'Idioma'),
    btn('wSec', () => modal('Sair da conta?', [note('Seu saldo continua guardado na conta.')], 'Sair', async () => { await NW()?.logout(); draw(); }), 'Sair da conta'))], 'Fechar'); };

/* ---- entrar ---- */
let sentTo = '';
$('wLogin').onsubmit = async e => { e.preventDefault(); const W = NW(); if (!W) return; err('wErr'); const b = $('wSend'); b.disabled = true;
  try { if (!sentTo) { const m = $('wEmail').value.trim(); if (!/^\S+@\S+\.\S+$/.test(m)) throw new Error('Digite um e-mail válido.'); await W.sendCode(m); sentTo = m; toast('Código enviado para ' + m); }
    else { const c = $('wCode').value.trim(); if (c.length < 6) throw new Error('Digite o código que chegou no e-mail.'); await W.verify(sentTo, c); sentTo = ''; $('wCode').value = ''; } }
  catch (x) { err('wErr', x.message); } finally { b.disabled = false; draw(); } };
$('wEmail').oninput = () => { if (sentTo) { sentTo = ''; draw(); } };

/* ---- comprar ---- */
let method = 'pix', order = null, asking = false;
function setAmount(c) { $('wAmt').value = plain(Math.max(1, Math.ceil(c))); sync(); }
function buyProblem(c) {
  if (rg?.paused_until) return ['Conta em pausa até ', when(rg.paused_until)];
  if (!(c > 0)) return ['Digite um valor com até 2 casas decimais.'];
  if (rg?.limit) { const left = Math.max(0, Math.round((rg.limit - rg.today) * 100)); if (c > left) return ['Passa do seu limite por dia. Hoje ainda cabem ', nc(left / 100), ' NC']; }
  return null;
}
function sync() {
  const c = cents($('wAmt').value), bad = buyProblem(c), info = $('wBuyInfo');
  for (const b of $('wQuick').children) b.setAttribute('aria-pressed', b.textContent * 100 === c);
  for (const b of $('wDep').children) b.setAttribute('aria-pressed', b.dataset.p === method);
  $('wSub').textContent = c > 0 ? 'US$ ' + nc(c / 100) : '–'; info.className = bad ? 'warn' : ''; put(info, ...(bad || ['A taxa e o total aparecem na revisão.']));
  $('wMinus').disabled = !(c > 100); $('wGo').disabled = !!bad || asking;
}
$('wAmt').oninput = sync;
$('wMinus').onclick = () => setAmount(Math.max(100, cents($('wAmt').value) - 100)); $('wPlus').onclick = () => setAmount((cents($('wAmt').value) || 0) + 100);
$('wQuick').onclick = e => { const b = e.target.closest('button'); if (b) setAmount(b.textContent * 100); };
$('wDep').onclick = e => { const b = e.target.closest('[data-p]'); if (b) { method = b.dataset.p; sync(); } };
$('wBuyF').onsubmit = async e => { e.preventDefault(); const W = NW(), c = cents($('wAmt').value); if (!W || asking || buyProblem(c)) return sync();
  asking = true; err('wErr2'); $('wGo').textContent = 'Consultando…'; sync();
  try { const q = await W.buyQuote(c / 100); reviewBuy(q, method, c / 100); } catch (x) { err('wErr2', x.message); } finally { asking = false; $('wGo').textContent = 'Revisar compra'; sync(); } };
function reviewBuy(q, p, coins, changed) {
  const W = NW(), pix = p === 'pix', same = n => ['rate', 'fee', 'total', 'brl'].every(k => +(n[k] || 0) === +(q[k] || 0));
  modal('Revisar compra', [changed && warn('O preço mudou. Confira de novo antes de confirmar.'),
    rows([['Você recebe', nc(q.coins) + ' NC'], ['Pagamento', pix ? 'Pix' : 'USDT'], !pix && ['Rede', 'TRON (TRC20)'], ['Valor dos NC', 'US$ ' + nc(q.coins)], [['Taxa da compra', mk('span', 'notr', ' ' + pct(+q.rate || 0))], 'US$ ' + nc(q.fee)], ['Total a pagar', 'US$ ' + nc(q.total), 'total'], pix && q.brl && ['Em reais, cerca de', 'R$ ' + nc(q.brl)]]),
    note('Preço consultado às ', hm(Date.now()), '. ', 'Ele é conferido de novo quando você confirmar.'), !pix && note('A quantia exata em USDT aparece no próximo passo.')],
  pix ? 'Confirmar e gerar Pix' : 'Confirmar e ver endereço', async () => {
    const n = await W.buyQuote(coins); if (!same(n)) { reviewBuy(n, p, coins, true); return false; }
    const r = await W.deposit(p, coins, +q.rate); if (order) clearTimeout(order.timer); order = { p, r, seen: pix ? +q.brl || 0 : 0 }; drawPay();
  }, 'Voltar');
}
const copy = async (t, ok) => { try { await navigator.clipboard.writeText(t); toast(ok); } catch (e) { modal('Copie manualmente', [mk('code', 'notr', t)], 'Fechar'); } };
function qr(t) { try { if (!t || !window.qrcode) return null; const q = qrcode(0, 'M'); q.addData(t); q.make(); const d = el('<div class="qr" role="img"></div>'); d.innerHTML = q.createSvgTag({ cellSize: 6, margin: 3, scalable: true }); return d; } catch (e) { return null; } }
function qrImg(b64) { if (!b64) return null; const i = mk('img', 'qr'); i.alt = 'QR Code Pix'; i.onerror = () => i.remove(); i.src = /^data:/.test(b64) ? b64 : 'data:image/png;base64,' + String(b64).replace(/\s/g, ''); return i; }
// O pedido continua na tela se a pessoa fechar a carteira e voltar. Crédito só aparece quando o servidor confirma.
function drawPay() {
  const box = $('wPay'), o = order; $('wBuyF').hidden = !!o; box.hidden = !o; if (!o) { box.replaceChildren(); return; }
  const { r, p } = o, pix = p === 'pix', text = pix ? r.qr : r.address, pic = qr(text) || (pix ? qrImg(r.qr_base64) : null), st = o.st = mk('p', 'wSt', pix ? 'Aguardando o pagamento…' : 'O saldo entra sozinho depois da confirmação na rede.'); st.setAttribute('role', 'status');
  if (pic && pic.tagName !== 'IMG') pic.setAttribute('aria-label', pix ? 'QR Code Pix' : 'QR Code do endereço USDT');
  o.until = pix ? (/(Z|[+-]\d\d:?\d\d)$/.test(r.expires || '') ? Date.parse(r.expires) : 0) : +r.expires_in > 0 ? o.until || Date.now() + r.expires_in * 1000 : 0;
  const again = btn('wSec', () => { clearTimeout(o.timer); order = null; drawPay(); $('wAmt').focus({ preventScroll: true }); }, 'Nova compra');
  put(box, mk('div', 'wQr', pic, again), mk('div', 'wQi', mk('h2', 'wH', pix ? 'Pague com Pix' : 'Envie USDT'),
    mk('strong', 'num notr', pix ? 'R$ ' + nc(r.brl) : r.amount + ' USDT'), r.test && mk('span', 'test', 'modo de teste'),
    pix && o.seen && Math.abs(r.brl - o.seen) >= .01 ? warn('O valor em reais mudou desde a revisão. Era ', 'R$ ' + nc(o.seen)) : null,
    pix ? note('Dólar do dia a ', 'R$ ' + Number(r.rate).toLocaleString(loc(), { minimumFractionDigits: 4 })) : warn('Use só a rede TRON (TRC20). Outra rede ou moeda faz o depósito se perder.'),
    o.until > Date.now() ? note('Válido até ', dmh(o.until)) : null, mk('code', 'notr', text || ''),
    mk('div', 'wTwo', btn('gold', () => copy(text || '', pix ? 'Código Pix copiado' : 'Endereço copiado'), pix ? 'Copiar código Pix' : 'Copiar endereço'), !pix && btn('wSec', () => copy(String(r.amount || ''), 'Valor copiado'), 'Copiar valor'),
      pix && r.test && btn('wSec', async e => { const b = e.currentTarget; b.disabled = true; try { await NW().pixCheck(r.deposit_id, true); poll(o, true); } catch (x) { st.textContent = cap(x.message); } finally { b.disabled = false; } }, 'Simular pagamento')), st));
  if (pix) { o.poll = true; o.t0 = Date.now(); poll(o); } else if (o.until) o.timer = setTimeout(() => dead(o, 'O prazo deste endereço acabou. Não envie mais: faça uma nova compra.'), Math.max(0, o.until - Date.now()));
}
function dead(o, t) { if (o !== order) return; o.poll = false; $('wPay').querySelectorAll('.qr,code,.wTwo').forEach(x => x.remove()); o.st.textContent = t; o.st.className = 'wSt warn'; }
function poll(o, now) { clearTimeout(o.timer); if (!o.r.deposit_id) return;
  o.timer = setTimeout(async () => { if (o !== order || !$('wallet').classList.contains('on') || Date.now() - o.t0 > 30 * 60e3) return;
    try { const r = await NW().pixCheck(o.r.deposit_id); if (o !== order) return;
      if (r.status === 'pago') { dead(o, ''); put(o.st, 'Pix recebido!', mk('b', 'notr', ' +' + nc(r.coins) + ' NC')); o.st.className = 'wSt ok'; toast('Pix recebido!'); loadHist(); return; }
      if (r.status === 'expirado') return dead(o, 'Este Pix expirou. Gere outro.'); if (r.status === 'em_analise') o.st.textContent = 'Pagamento em conferência…'; } catch (e) {}
    poll(o); }, now ? 300 : 5000); }

/* ---- extrato ---- */
const KIND = { deposit: ['Depósito', 'pix'], withdraw: ['Saque', 'wd'], withdraw_back: ['Saque devolvido', 'back'], adjust: ['Ajuste', 'set'], bonus: ['Bônus', 'gift'], buy: ['Compra', 'bag'], stake: ['Desafio', 'aim'], refund: ['Devolução', 'back'], prize: ['Prêmio', 'cup'],
  store: ['Compra na loja', 'bag'], store_refund: ['Estorno da loja', 'back'], store_sale: ['Venda na loja', 'bag', 'sale'], store_sale_back: ['Estorno de venda', 'back', 'sale'] };
// Loja do jogador (kind 'criador'): meta.what diz o que foi
const MAKER = { shop: ['Abertura de loja', 'bag'], hold: ['Criação de peça', 'bag'], hold_back: ['Reserva devolvida', 'back'], shop_back: ['Devolução', 'back'], piece_back: ['Devolução', 'back'] };
const PROV = { stripe: 'cartão', pix: 'Pix', usdt: 'USDT' };
// Comissões: linhas do Indique e Ganhe (aff_statement). O dinheiro fica lá até o pagamento, fora do saldo da carteira.
const AFF = { cpa: 'Bônus de ativação', deposit: 'Comissão por depósitos', win: 'Comissão por vitória privada', buy10: 'Comissão por compra', nh_store: 'Comissão por compra de roupa', creator_sale: 'Comissão por venda', spend: 'Comissão por gastos', reversal: 'Estorno de comissão', payout: 'Saque de comissões' };
const AFS = { pending: 'Pendente', available: 'Disponível', reserved: 'Reservado', processing: 'Em processamento', paid: 'Pago', failed: 'Falhou: valor liberado', returned: 'Devolvido: valor liberado', cancelled: 'Cancelado', reversed: 'Estornado', review: 'Em revisão' };
const FILT = [['all', 'Tudo'], ['in', 'Entradas'], ['out', 'Saídas'], ['sale', 'Vendas'], ['comm', 'Comissões']];
let moves = null, comm = null, hErr = {}, filt = 'all', cur = 'NC', hPage = 0, shown = [], hTurn = 0;
const fromLedger = r => { const v = Number(r.amount), m = r.meta || {}, k = (r.kind === 'criador' ? MAKER[m.what] : KIND[r.kind]) || ['Movimentação', 'set'], fee = r.kind === 'prize' && v < 0;
  return { at: r.created_at, v, m, kind: r.kind, title: fee ? 'Taxa de administração' : k[0], icon: fee ? 'fee' : k[1], sale: k[2] === 'sale', order: m.order,
    from: m.name ? mk('span', /^(store|criador)/.test(r.kind) ? 'notr' : '', m.name) : m.kind === 'arena' ? 'Desafio modo Real' : m.code ? ['sala ', mk('span', 'notr', m.code)] : m.provider ? PROV[m.provider] || m.provider : '' }; };
const fromAff = r => ({ at: r.at, v: r.cents / 100, m: {}, aff: true, title: AFF[r.type] || 'Comissão', icon: r.type === 'payout' ? 'wd' : 'user', state: AFS[r.state] || r.state, ref: r.ref, pay: r.pay_on, from: 'Indique e Ganhe' });
async function loadHist() {
  const W = NW(); if (!W?.user) return; const mine = ++hTurn, who = W.user.id, aff = window.NH_CONFIG?.afiliados && W.aff;
  if (loadHist.who !== who) { loadHist.who = who; moves = comm = null; hErr = {}; drawHist(); }
  const [a, b] = await Promise.allSettled([W.history(), aff ? W.aff('aff_statement', { p_kind: null, p_limit: 100 }) : []]); if (mine !== hTurn) return;
  hErr = { nc: a.status === 'rejected', comm: b.status === 'rejected' }; if (!hErr.nc) moves = (a.value || []).filter(r => Number(r.amount)).map(fromLedger); if (!hErr.comm) comm = (b.value || []).map(fromAff); drawHist();
}
const blank = (icon, title, text, label, act) => mk('div', 'blank', ico(icon), title && mk('b', '', title), text && mk('p', '', text), label && btn('link', act, label));
const val = m => m.v > 0 ? 'in' : m.v < 0 ? 'out' : '', amount = m => secret((m.v > 0 ? '+' : m.v < 0 ? '−' : '') + nc(Math.abs(m.v)) + ' NC');
function drawHist() {
  $('wCur').value = cur; for (const b of $('wFilt').children) { b.setAttribute('aria-pressed', b.dataset.f === filt); b.disabled = cur === 'NX'; }
  const list = filt === 'comm' ? comm : moves, bad = filt === 'comm' ? hErr.comm : hErr.nc, box = $('wHist'); shown = [];
  if (cur === 'NX') put(box, blank('hist', 'O extrato de NX ainda não está disponível.', 'O saldo de NX ao lado está certo.', 'Ver extrato de NC', () => { cur = 'NC'; drawHist(); $('wCur').focus(); }));
  else if (bad && !list) put(box, blank('back', 'Não consegui carregar.', 'Verifique a internet e tente de novo.', 'Tentar de novo', () => { put(box, blank('clock', 'Carregando…')); loadHist(); }));
  else if (!list) put(box, blank('clock', 'Carregando…'));
  else { shown = list.filter(m => filt === 'in' ? m.v > 0 : filt === 'out' ? m.v < 0 : filt === 'sale' ? m.sale : true).sort((a, b) => new Date(b.at) - new Date(a.at)); // sort estável: no mesmo instante vale a ordem do servidor
    if (!shown.length) put(box, blank('hist', filt === 'sale' ? 'Nenhuma venda por aqui.' : filt === 'comm' ? 'Nenhuma comissão por aqui.' : 'Sem movimentações por aqui.', '', filt !== 'all' && 'Ver tudo', () => { filt = 'all'; hPage = 0; drawHist(); })); }
  page();
}
function line(m) { const b = btn('wMove', () => detail(m), mk('span', 'sym ' + val(m), ico(m.icon)), mk('span', 'inf', mk('b', '', m.title), mk('small', '', dm(m.at), m.from && ' · ', m.from && [m.from].flat().map(x => x.cloneNode ? x.cloneNode(true) : x), m.state && ' · ', m.state)), mk('b', 'val ' + val(m), amount(m))); return b; }
// Páginas do tamanho da tela: a pessoa não rola, só passa. Com letra muito grande a lista rola.
function page() {
  const nav = $('wHistNav'), box = $('wHist'); nav.hidden = true; if ($('wHistP').hidden || $('wMain').hidden || !shown.length) return;
  put(box, line(shown[0])); const row = box.firstChild.offsetHeight || 48, per = Math.max(3, Math.floor((box.clientHeight + 1) / row)), n = Math.ceil(shown.length / per); hPage = Math.max(0, Math.min(hPage, n - 1));
  put(box, ...shown.slice(hPage * per, hPage * per + per).map(line)); box.scrollTop = 0; nav.hidden = n < 2; nav.querySelector('span').textContent = (hPage + 1) + '/' + n; nav.firstElementChild.disabled = !hPage; nav.lastElementChild.disabled = hPage === n - 1;
}
function detail(m) {
  const kin = m.order ? (moves || []).filter(x => x !== m && x.order === m.order) : [], x = m.m, has = v => v != null && v !== '';
  modal(m.title, [mk('div', 'wDet', rows([['Data', when(m.at)], m.from && ['Origem', m.from], ['Tipo', m.v > 0 ? 'Entrada' : m.v < 0 ? 'Saída' : 'Sem valor'], ['Situação', m.state || 'Concluída'], m.pay && ['Pagamento em', when(m.pay + 'T12:00:00Z', { day: '2-digit', month: '2-digit', year: 'numeric' })],
    m.sale && has(x.price) && ['Preço da peça', secret(nc(x.price) + ' NC')], m.sale && has(x.share) && ['Parte da NeewHonor', secret(nc(x.share) + ' NC')],
    m.kind === 'deposit' && has(x.local) && ['Você pagou', secret((x.currency === 'BRL' ? 'R$ ' : 'US$ ') + nc(x.local))], m.kind === 'deposit' && +x.fee > 0 && ['Taxa da compra', secret('US$ ' + nc(x.fee))],
    [m.sale && m.v > 0 ? 'Você recebeu' : 'Valor', amount(m), 'total'], m.order ? ['Pedido', mk('span', 'notr', code(m.order))] : m.ref && ['Referência', mk('span', 'notr', m.ref)]])),
  m.aff && note('Este valor fica no Indique e Ganhe até o pagamento. Não entra no saldo da carteira.'), kin.length > 0 && mk('b', '', 'No mesmo pedido'), kin.length > 0 && rows(kin.map(k => [k.title, amount(k)]))], 'Fechar');
}
$('wFilt').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { filt = b.dataset.f; hPage = 0; drawHist(); } };
$('wCur').onchange = e => { cur = e.target.value; hPage = 0; drawHist(); };
$('wHistNav').onclick = e => { const b = e.target.closest('[data-d]'); if (b) { hPage += +b.dataset.d; page(); } };
addEventListener('resize', () => { if ($('wallet').classList.contains('on')) page(); });

/* ---- limites e pausa ---- */
let rg = null, rgBad = false;
async function loadRg() { const W = NW(); if (!W?.user) return; const who = W.user.id; if (loadRg.who !== who) { loadRg.who = who; rg = null; } try { const d = await W.rgInfo(); if (NW()?.user?.id !== who) return; rg = d; rgBad = false; } catch (e) { rgBad = true; } drawRg(); sync(); }
function drawRg() {
  const box = $('rgBox'); if (!rg) return put(box, rgBad ? blank('back', 'Não consegui carregar.', 'Verifique a internet e tente de novo.', 'Tentar de novo', () => { rgBad = false; drawRg(); loadRg(); }) : blank('clock', 'Carregando…'));
  const typed = $('rgLim')?.value || '', wait = rg.limit && rg.raise_at && new Date(rg.raise_at) > new Date(), inp = el('<input id="rgLim" inputmode="decimal" autocomplete="off" maxlength="10" placeholder="Novo limite por dia">'), lab = mk('label', '', 'Depósito por dia'); lab.htmlFor = 'rgLim'; inp.value = typed;
  const form = mk('form', 'wTwo', mk('div', 'field', inp, mk('b', 'notr', 'NC')), mk('button', 'gold', 'Salvar limite')); form.noValidate = true; form.onsubmit = e => { e.preventDefault(); const c = cents(inp.value); if (!(c > 0)) return err('rgErr', 'Digite um valor com até 2 casas decimais.'); setLimit(c / 100); };
  put(box, mk('div', 'unit', mk('div', 'wLine', lab, mk('b', 'warn', rg.limit ? [secret(nc(rg.limit) + ' NC'), mk('small', '', ' · ', 'usado hoje ', secret(nc(rg.today)))] : 'Sem limite')), form,
    mk('div', 'wLine', mk('p', 'tip', ico('clock'), mk('span', '', wait ? ['Baixar vale na hora. Subir ou retirar, só a partir de ', mk('b', 'notr', dmh(rg.raise_at))] : rg.limit ? 'Baixar vale na hora. Depois de cada mudança, só dá para subir após 24 h.' : 'O limite vale na hora. Para subir ou retirar depois, espere 24 h.')), rg.limit && !wait && btn('link', () => setLimit(null), 'Retirar limite'))),
    mk('div', 'unit rule', mk('h3', '', 'Pausar a conta'), rg.paused_until ? mk('p', 'warn', 'Conta em pausa até ', mk('b', 'notr', when(rg.paused_until)), '. ', 'Dá para estender, contando de hoje:') : mk('p', '', 'Sem compras de NC e sem desafios com NC pelo tempo que escolher.'),
      mk('div', 'wThree', [7, 30, 90].filter(d => !rg.paused_until || Date.now() + d * 864e5 > +new Date(rg.paused_until) + 36e5).map(d => btn('wSec', () => pause(d), mk('span', 'notr', String(d)), ' dias'))), mk('p', 'tip', ico('rg'), 'A pausa não pode ser desfeita antes do fim.')));
}
function setLimit(v) {
  err('rgErr'); const up = rg.limit && (v === null || v > +rg.limit); if (v !== null && v === +rg.limit) return err('rgErr', 'Esse já é o seu limite.');
  if (up && rg.raise_at && new Date(rg.raise_at) > new Date()) return put($('rgErr'), 'Para subir ou retirar, espere até ', dmh(rg.raise_at));
  modal(v === null ? 'Retirar o limite?' : 'Confirmar limite por dia', [rows([rg.limit && ['Limite de agora', nc(rg.limit) + ' NC'], ['Novo limite', v === null ? 'Sem limite' : nc(v) + ' NC', 'total']]), note('Vale na hora. Para subir ou retirar depois, espere 24 h.')], 'Confirmar', async () => { rg = await NW().rgLimit(v); $('rgLim').value = ''; toast(v === null ? 'Limite retirado' : 'Limite salvo'); drawRg(); sync(); });
}
function pause(d) {
  const end = Math.max(Date.now() + d * 864e5, rg.paused_until ? +new Date(rg.paused_until) : 0);
  modal(['Pausar por ', mk('span', 'notr', String(d)), ' dias?'], [rows([['Fim previsto', when(end), 'total'], ['Fica bloqueado', 'Comprar NC e entrar em desafios e arenas com NC'], ['Continua liberado', 'Extrato, saques e Treino Online']]), warn('Depois de confirmar, não dá para desfazer antes do fim.')], 'Pausar conta', async () => { rg = await NW().rgPause(d); toast('Conta em pausa'); drawRg(); sync(); });
}

/* ---- saque: verificação 18+, chave, pedido e acompanhamento ---- */
let wdInfo = null, wdKeyEdit = false, wdSent = false, wdDoc = false, wdView = '', wdAsk = false, wdSeq = 0, wdPage = 0, wdCountry; // wdDoc: do Brasil, mas escolheu verificar sem CPF. wdCountry: país com que a aba foi desenhada
const KTYPE = { cpf: 'CPF', email: 'E-mail', phone: 'Telefone', random: 'Chave aleatória', usdt_trc20: 'USDT TRC20' }, WST = { requested: 'Em análise', paid: 'Pago', rejected: 'Recusado', cancelled: 'Cancelado' };
/* País do cadastro: só quem é do Brasil vê CPF. null = ainda não preencheu; sem resposta do servidor, vale o país do aparelho. */
const home = () => { const c = NW()?.contact; return c ? c.country : c === null ? null : NHPAIS.guess(); };
const fld = (id, label, attrs) => `<div><label for="${id}">${label}</label><div class="field"><input id="${id}" ${attrs || ''}></div></div>`;
addEventListener('nhkyc', () => drawWd());
/* Formulário longo em passos, para caber na tela. pages: listas de seletores; o que não estiver em nenhuma some. */
function steps(f, pages) {
  const sb = f.querySelector('button[type=submit]'), go = f.onsubmit, nav = el('<div class="wNav"><button type="button" class="wSec">Voltar</button><span></span></div>'), [bk, no] = nav.children, text = sb.textContent; let at = 0;
  const all = pages.map(p => p.map(q => { const n = f.querySelector(q); return n && n.closest('form>*'); }).filter(Boolean)); f.append(nav); nav.append(sb);
  const show = () => { for (const n of f.children) if (n !== nav) n.hidden = !all[at].includes(n); bk.style.visibility = at ? '' : 'hidden'; no.textContent = (at + 1) + ' / ' + all.length; sb.textContent = at < all.length - 1 ? 'Continuar' : text; };
  bk.onclick = () => { at--; err('wErr3'); show(); };
  f.onsubmit = e => { if (at === all.length - 1) return go(e); e.preventDefault(); err('wErr3');
    const miss = all[at].flatMap(n => [...n.querySelectorAll('input:not([type=checkbox])')]).find(x => !x.value.trim() && x.id !== 'dF2'); if (miss) { err('wErr3', 'Preencha todos os campos para continuar.'); miss.focus(); return; } at++; show(); };
  show(); return f;
}
function wdHead(title, link, act) { put($('wWdH'), mk('h2', 'wH', title), link && btn('link', act, link)); }
async function drawWd(same, again) { // same: redesenha com o que já chegou (olho, idioma)
  const W = NW(), box = $('wWdBody'); if (!W?.user || !W.wdInfo) return; const seq = ++wdSeq;
  if (!same || !wdInfo) {
    if (drawWd.who !== W.user.id || !box.firstChild) { drawWd.who = W.user.id; wdInfo = null; wdHead('Sacar'); put(box, blank('clock', 'Carregando…')); }
    try { const x = await W.wdInfo(); if (seq !== wdSeq) return; wdInfo = x; }
    catch (e) { if (seq !== wdSeq) return; wdAsk = false; wdHead('Sacar'); put(box, blank('back', 'Não consegui carregar.', 'Verifique a internet e tente de novo.', 'Tentar de novo', () => { box.replaceChildren(); drawWd(); })); return; }
  }
  const where = wdCountry = home(), br = where === 'BR', i = wdInfo; err('wErr3'); wdAsk = false; $('wWd').classList.add('kyc');
  const sent = () => { toast('Dados enviados. A equipe vai conferir e liberar.'); drawWd(); }, turned = n => { if (i.kyc?.note) n.prepend(mk('p', 'note warn', 'Verificação recusada: ', i.kyc.note)); return n; }, fail = t => err('wErr3', t);
  if (i.kyc?.status !== 'approved') { let m, s; try { m = await import('./kyc-auto.js?v=1'); s = await m.state(W); } catch (e) {} if (seq !== wdSeq) return;
    if (s?.on) { if (s.status === 'approved') { if (!again) return drawWd(false, true); } else { wdHead('Verificar conta'); put(box, m.card(W, s, { el, fail })); fail(s.error); return; } } }
  if (!i.kyc || i.kyc.status === 'rejected') {
    wdHead('Verificar conta');
    if (!where) { const b = btn('gold', () => contact(), 'Completar meus dados'); return put(box, turned(mk('div', 'wd', note('Para sacar, complete antes seu país, cidade e telefone.'), b))); }
    if (!br || wdDoc) {
      try { const m = await import('./kyc-doc.js?v=2'); if (seq !== wdSeq) return; const f = m.form(W, { el, fld, done: sent, cpf: br && (() => { wdDoc = false; drawWd(); }), fail }); turned(f);
        put(box, steps(f, [['.note', '#dName', '#dBirth', '#dCpf'], ['#dType', '#dPais', '#dNum'], ['#dF1', '#dF2', '#dF3'], ['#dSafe', '#dOk']])); }
      catch (e) { box.replaceChildren(); fail('Não consegui abrir a verificação. Verifique a internet e tente de novo.'); }
      return; }
    const f = el('<form novalidate><p class="note">Para sacar ou jogar valendo NC, verifique sua conta uma vez. O Pix só é pago para o titular desta conta.</p>' +
      fld('kName', 'Nome completo (como no documento)', 'autocomplete="name" maxlength="120"') + fld('kCpf', 'CPF', 'inputmode="numeric" maxlength="14" placeholder="000.000.000-00"') +
      fld('kPhone', 'Celular com DDD', 'type="tel" autocomplete="tel" placeholder="(11) 91234-5678"') + fld('kBirth', 'Data de nascimento', 'type="date"') +
      '<label class="chk"><input type="checkbox" id="kOk"><span>Tenho 18 anos ou mais e os dados são meus.</span></label><button class="gold" type="submit">Verificar conta</button><button type="button" class="link" id="kDoc">Não tenho CPF</button></form>');
    turned(f); f.querySelector('#kDoc').onclick = () => { wdDoc = true; drawWd(); };
    f.onsubmit = async e => { e.preventDefault(); const b = f.querySelector('button[type=submit]'); b.disabled = true; fail();
      try { if (!$('kOk').checked) throw new Error('Confirme que tem 18 anos ou mais.'); await W.kyc($('kName').value, $('kCpf').value, $('kPhone').value, $('kBirth').value || null); sent(); }
      catch (x) { fail(x.message); } finally { b.disabled = false; } };
    return put(box, steps(f, [['.note', '#kName', '#kCpf', '#kDoc'], ['#kPhone', '#kBirth', '#kOk']]));
  }
  $('wWd').classList.remove('kyc'); const list = i.list || [], usdt = i.key?.type === 'usdt_trc20';
  if (wdView === 'list' && list.length) { wdHead('Meus saques', 'Novo saque', () => { wdView = ''; drawWd(); }); return put(box, wdList(list)); }
  const see = list.length ? ['Meus pedidos', () => { wdView = 'list'; wdPage = 0; drawWd(true); }] : [];
  if (!i.key || wdKeyEdit) { wdHead(i.key ? 'Trocar chave' : 'Como quer receber', ...(i.key ? [] : see)); return put(box, i.kyc.status === 'submitted' && note('Verificação enviada. A equipe ainda vai aprovar.'), keyForm(i, br)); }
  wdAsk = true; wdHead(usdt ? 'Sacar em USDT' : 'Sacar por Pix', ...see); put(box, ask(i, br, usdt));
}
function keyForm(i, br) {
  const W = NW(), noCpf = !i.kyc.cpf, f = el('<form novalidate><p class="note">' + (i.key ? 'Para trocar a chave, confirme com o código que enviamos ao seu e-mail.' : noCpf ? 'Cadastre a sua carteira USDT na rede TRC20. Um endereço errado faz o dinheiro se perder.' : 'Cadastre a chave Pix que vai receber os saques. Ela precisa estar no seu nome.') + '</p>' +
    '<div' + (noCpf ? ' hidden' : '') + '><label for="kType">Tipo de chave</label><div class="field"><select id="kType">' + (noCpf ? '' : (br ? '<option value="cpf">CPF</option>' : '') + '<option value="email">E-mail</option><option value="phone">Telefone</option><option value="random">Chave aleatória</option>') + '<option value="usdt_trc20">Carteira USDT (TRC20)</option></select></div></div>' +
    fld('kKey', noCpf ? 'Endereço USDT (TRC20)' : 'Chave Pix', 'autocomplete="off" maxlength="80"' + (noCpf ? ' placeholder="Endereço TRC20 (começa com T)"' : '')) + (i.key ? '<div id="kCodeBox" ' + (wdSent ? '' : 'hidden') + '>' + fld('kCode', 'Código do e-mail', 'inputmode="numeric" maxlength="10" autocomplete="one-time-code" placeholder="123456"') + '</div>' : '') +
    (i.key ? '<button type="button" id="kCancel" class="wSec">Cancelar</button>' : '') + '<button class="gold" type="submit"></button></form>');
  const sb = f.querySelector('button[type=submit]'), ty = f.querySelector('#kType'), ke = f.querySelector('#kKey'); sb.textContent = !i.key ? (noCpf ? 'Salvar carteira' : 'Salvar chave Pix') : wdSent ? 'Confirmar troca' : 'Enviar código';
  ty.onchange = () => { ke.placeholder = ty.value === 'cpf' ? 'Seu CPF' : ty.value === 'usdt_trc20' ? 'Endereço TRC20 (começa com T)' : ''; };
  f.onsubmit = async e => { e.preventDefault(); if (sb.disabled) return; sb.disabled = true; err('wErr3');
    try { const k = ke.value.trim(); if (!k) throw new Error(noCpf ? 'Digite o endereço USDT.' : 'Digite a chave Pix.');
      if (i.key && !wdSent) { await W.sendCode(W.user.email); wdSent = true; toast('Código enviado para ' + W.user.email); f.querySelector('#kCodeBox').hidden = false; sb.textContent = 'Confirmar troca'; f.querySelector('#kCode').focus(); return; }
      if (i.key) { const c = $('kCode').value.trim(); if (c.length < 6) throw new Error('Digite o código que chegou no e-mail.'); await W.verify(W.user.email, c); }
      await W.keySet(ty.value, k); wdKeyEdit = wdSent = false; toast(noCpf ? 'Carteira salva' : 'Chave Pix salva'); drawWd(); }
    catch (x) { err('wErr3', x.message); } finally { sb.disabled = false; } };
  const c = f.querySelector('#kCancel'); if (c) c.onclick = () => { wdKeyEdit = wdSent = false; drawWd(true); }; return f;
}
function ask(i, br, usdt) {
  const free = Math.round(i.withdrawable * 100), min = Math.round(i.min * 100), top = Math.min(free, Math.round(i.max * 100)), rate = Number(i.rate || 0), wait = new Date(i.key.ready_at) > new Date(), low = free < min;
  const stop = !i.real_money ? ['Saques ficam disponíveis quando o dinheiro real estiver ligado.'] : i.kyc.status !== 'approved' ? ['Verificação enviada. A equipe ainda vai aprovar.'] : wait ? ['Por segurança, os saques voltam em ', mk('b', 'notr', dmh(i.key.ready_at))] : low ? hid ? ['Saldo abaixo do mínimo.'] : ['Para o mínimo faltam ', mk('b', 'notr', nc((min - free) / 100) + ' NC')] : !rate ? ['Cotação indisponível. Tente mais tarde.'] : null;
  const bar = mk('div', 'bar', mk('i')); bar.firstChild.style.width = (hid ? 0 : Math.min(100, min ? free / min * 100 : 100)) + '%';
  const inp = el('<input id="kAmt" inputmode="decimal" autocomplete="off" maxlength="10" aria-label="Valor do saque" placeholder="Valor do saque">'), go = mk('button', 'gold', stop ? usdt ? 'Sacar em USDT' : 'Sacar por Pix' : 'Revisar saque'), say = mk('p', '', 'NX, bônus e moedas de teste não saem.'); say.setAttribute('role', 'status'); inp.disabled = !!stop; go.disabled = true;
  const typed = $('kAmt')?.value; const check = () => { const c = cents(inp.value), ok = c >= min && c <= top; go.disabled = !!stop || !ok; say.className = inp.value && !ok ? 'warn' : '';
    put(say, ...(!inp.value || stop ? ['NX, bônus e moedas de teste não saem.'] : !(c > 0) ? ['Digite um valor com até 2 casas decimais.'] : c < min ? ['O mínimo é ', nc(min / 100) + ' NC'] : c > free ? ['Passa do seu saldo para saque.'] : c > top ? ['O máximo por pedido é ', nc(i.max) + ' NC'] : usdt ? ['Você recebe cerca de ', nc(c / 100) + ' USDT', ', menos a taxa da rede'] : ['Você recebe cerca de ', 'R$ ' + nc(Math.floor(c * rate + 1e-6) / 100)])); };
  inp.oninput = check; if (typed && !stop) { inp.value = typed; check(); }
  const form = mk('form', 'wTwo', mk('div', 'field', inp, !stop && btn('link', () => { inp.value = plain(top); check(); }, 'Tudo'), mk('b', 'notr', 'NC')), go); form.noValidate = true; form.onsubmit = e => { e.preventDefault(); if (!go.disabled) reviewWd(i, cents(inp.value), usdt); };
  return [mk('div', 'unit', mk('div', 'wLine', mk('h3', '', 'Disponível para saque'), mk('span', 'hint', 'Mínimo de ', nc(i.min) + ' NC')), mk('div', 'wLine', mk('strong', 'num', secret(nc(free / 100) + ' NC')), !usdt && rate > 0 && mk('span', 'hint', secret('≈ R$ ' + nc(Math.floor(free * rate) / 100)))), bar, mk('p', stop ? 'warn' : 'ok', ...(stop || ['Seu saldo já pode ser sacado.']))),
    mk('div', 'wKey', mk('span', 'sym', ico(usdt ? 'usdt' : 'pix')), mk('div', '', mk('b', '', usdt ? 'Carteira USDT (TRC20)' : ['Chave Pix', i.key.type === 'cpf' && !br ? '' : [' · ', KTYPE[i.key.type] || i.key.type]]), mk('p', 'notr', person(i.kyc.name) + ' · ' + i.key.masked)), btn('link', () => { wdKeyEdit = true; wdSent = false; drawWd(true); }, 'Trocar')),
    mk('div', 'unit', form, say)];
}
function reviewWd(i, c, usdt, changed) {
  const W = NW(), last = i.list?.[0]?.id, same = n => n.key?.masked === i.key.masked && n.key?.type === i.key.type && +n.rate === +i.rate;
  modal('Revisar saque', [changed && warn('A cotação ou a chave mudou. Confira de novo antes de confirmar.'), rows([['Sai da carteira', nc(c / 100) + ' NC'], ['Para', mk('span', 'notr', i.key.masked)], ['Titular', mk('span', 'notr', person(i.kyc.name))], ['Taxa do saque', usdt ? 'taxa da rede, descontada no envio' : '0%'], ['Você recebe', (usdt ? 'até ' + nc(c / 100) + ' USDT' : 'R$ ' + nc(Math.floor(c * i.rate + 1e-6) / 100)), 'total']]), note('Chega em até 1 dia útil.')], 'Confirmar saque', async () => {
    const n = await W.wdInfo(); wdInfo = n; if (!same(n)) { reviewWd(n, c, usdt, true); return false; }
    try { await W.withdraw(c / 100); }
    catch (e) { const x = await W.wdInfo().catch(() => null); if (!x?.list?.[0] || x.list[0].id === last) throw e; } // a resposta se perdeu, mas o pedido entrou: não deixa pedir duas vezes
    wdView = 'list'; wdPage = 0; $('kAmt').value = ''; toast(usdt ? 'Saque pedido. O USDT chega em até 1 dia útil.' : 'Saque pedido. O Pix cai em até 1 dia útil.'); drawWd(); loadHist();
  }, 'Voltar');
}
/* Pedidos de saque, um por vez */
function wdList(list) {
  wdPage = Math.max(0, Math.min(wdPage, list.length - 1)); const w = list[wdPage], usdt = w.key_type === 'usdt_trc20', tl = mk('ol', 'wtl');
  for (const [t, sub, k] of w.status === 'cancelled' || w.status === 'rejected' ? [['Pedido recebido', dmh(w.at), 'ok'], [WST[w.status], w.decided_at ? dmh(w.decided_at) : '', 'bad']]
    : [['Pedido recebido', dmh(w.at), 'ok'], ['Verificação 18+', w.kyc_ok ? 'ok' : 'aguardando', w.kyc_ok ? 'ok' : ''], [usdt ? 'USDT enviado' : 'Pix enviado', w.status === 'paid' ? dmh(w.decided_at) + (w.e2e ? ' · ' + w.e2e : '') : 'meta: até 24 h', w.status === 'paid' ? 'ok' : '']]) tl.append(mk('li', k, mk('i'), mk('span', '', t), mk('small', '', sub)));
  const turn = d => { wdPage += d; put($('wWdBody'), wdList(list)); }, a = btn('wSec', () => turn(-1), 'Mais novo'), z = btn('wSec', () => turn(1), 'Mais antigo'); a.disabled = !wdPage; z.disabled = wdPage === list.length - 1;
  return [mk('div', 'unit', mk('div', 'wLine', mk('strong', 'num', secret(nc(w.coins) + ' NC')), mk('b', 'st-' + w.status, WST[w.status] || w.status)), mk('p', '', dm(w.at), ' · ', secret(usdt ? nc(w.coins) + ' USDT' : 'R$ ' + nc(w.brl)), w.note && ' · ', w.note), tl,
    w.status === 'requested' && btn('link', () => modal('Cancelar este saque?', [note('O valor volta para a sua carteira.')], 'Cancelar saque', async () => { await NW().wdCancel(w.id); toast('Saque cancelado'); drawWd(); loadHist(); }, 'Voltar'), 'Cancelar saque')),
  list.length > 1 && mk('div', 'wNav', a, mk('span', 'notr', (wdPage + 1) + ' / ' + list.length), z)];
}

for (const n of $('wallet').querySelectorAll('[data-i]')) n.prepend(ico(n.dataset.i));
$('wFilt').append(...FILT.map(([f, t]) => { const b = btn('', null, t); b.dataset.f = f; return b; }));
drawEye(); pick('buy'); sync(); drawHist(); drawRg();
return { open, draw };
};
