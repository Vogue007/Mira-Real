// Servidor de mentira da carteira, só para a prévia e os testes. Nunca é carregado pelo jogo. Segue as regras das migrações: taxa da compra, limite por dia, pausa, mínimo do saque.
(() => {
const H = 36e5, D = 24 * H, now = () => Date.now(), iso = t => new Date(t).toISOString(), wait = ms => new Promise(r => setTimeout(r, ms)), r2 = v => Math.round(v * 100) / 100;
const S = window.NHSIM = { down: false, drift: false, calls: [], ms: 180, rate: 5.68 };
const tx = (ago, kind, amount, meta = {}) => ({ created_at: iso(now() - ago), kind, amount, meta });
const play = () => [tx(5 * D, 'prize', -.2, { code: 'D7K42' }), tx(5 * D, 'prize', 2, { code: 'D7K42' }), tx(5 * D + H, 'stake', -1, { code: 'D7K42' }), tx(13 * D, 'deposit', 1, { provider: 'pix', local: 6.82, currency: 'BRL', fee: .2 })];
const key = { type: 'cpf', masked: '***.***.***-11', ready_at: iso(now() - 30 * D) };
const USERS = {
  jogador: () => ({ balance: 1.8, out: 1.8, promo: 108, kyc: 'approved', key, hist: play(), aff: [], rg: {} }),
  lojista: () => ({ balance: 1284.6, out: 1276.4, promo: 32.5, kyc: 'approved', key, rg: { limit: 200, today: 25, set: now() - 3 * H }, daily: true,
    hist: [tx(H, 'store_sale', 3, { name: 'Jaqueta Eclipse', order: 'a81f22c4-0001', price: 5, share: 2 }), tx(H, 'store_sale', 2.5, { name: 'Calça Eclipse', order: 'a81f22c4-0001', price: 4, share: 1.5 }), tx(D, 'criador', -2, { what: 'hold', name: 'Jaqueta Eclipse', order: '118' }), tx(2 * D, 'criador', -50, { what: 'shop', name: 'Loja Eclipse' }), tx(3 * D, 'store', -7.5, { name: 'NH Store', order: 'b0071122-0002' }), ...play(), ...Array.from({ length: 24 }, (_, k) => tx((15 + k) * D, k % 3 ? 'stake' : 'prize', k % 3 ? -10 : 48.5, { code: 'K' + (100 + k) })), tx(60 * D, 'withdraw', -120), tx(61 * D, 'deposit', 1250, { provider: 'usdt', local: 1500, currency: 'USD', fee: 250 })],
    aff: [{ at: iso(now() - H), type: 'spend', cents: 100, state: 'available', ref: 'C1A0F3E2' }, { at: iso(now() - H), type: 'creator_sale', cents: 20, state: 'available', ref: 'C1A0F3E1' }, { at: iso(now() - 9 * D), type: 'cpa', cents: 500, state: 'paid', ref: '77B01C22', pay_on: '2026-12-25' }] }),
  nova: () => ({ balance: 0, out: 0, promo: 0, kyc: null, key: null, hist: [], aff: [], rg: {} }),
  pausada: () => ({ balance: 42, out: 42, promo: 5, kyc: 'approved', key, hist: play(), aff: [], rg: { paused: now() + 6 * D } }),
};
let u, list = [], pix = {}; const ev = () => dispatchEvent(new Event('nhw'));
const call = async (n, f) => { S.calls.push(n); await wait(S.ms); if (S.down) throw new Error('Sem conexão. Verifique a internet e tente de novo.'); return f(); };
const info = () => ({ balance: u.balance, promo: u.promo, real_money: true, daily_ready: !!u.daily, daily_bonus: .1 });
const rg = () => ({ limit: u.rg.limit ?? null, today: u.rg.today || 0, paused_until: u.rg.paused > now() ? iso(u.rg.paused) : null, raise_at: u.rg.set ? iso(u.rg.set + D) : null });
const quote = c => { if (c < 1 || c > 1000) throw new Error('valor deve ficar entre 1 e 1000 NeewCoins'); if (S.drift) { S.drift = false; S.rate = r2(S.rate + .11); } const fee = r2(c * .2); return { coins: c, rate: .2, fee, total: r2(c + fee), brl: Math.ceil((c + fee) * S.rate * 100 - 1e-6) / 100 }; };
const wd = () => ({ real_money: true, min: 5, max: 500, rate: S.rate, withdrawable: u.out, balance: u.balance, kyc: u.kyc && { status: u.kyc, name: 'Conta de Teste', cpf: '***.***.***-11' }, key: u.key, list: list.map(x => ({ ...x })) });
const W = window.NHW = { configured: true, ready: true, user: { id: 'sim', email: 'jogador@teste.nh' }, info: null, contact: { country: 'BR', city: 'Recife', phone: '' },
  refresh: async () => { try { W.info = await call('wallet', info); } catch (e) {} ev(); return W.info; }, balance: () => u.balance, promo: () => u.promo, daily: () => call('daily', () => { u.daily = false; u.balance = r2(u.balance + .1); u.hist.unshift(tx(0, 'bonus', .1)); W.info = info(); ev(); }),
  sendCode: () => call('sendCode', () => {}), verify: () => call('verify', () => { W.user = { id: 'sim', email: 'jogador@teste.nh' }; W.refresh(); }), logout: async () => { W.user = null; W.info = null; ev(); }, token: async () => null,
  history: () => call('history', () => u.hist.slice(0, 100)), aff: () => call('aff', () => u.aff), rgInfo: () => call('rgInfo', rg),
  rgLimit: v => call('rgLimit', () => { const up = u.rg.limit && (v === null || v > u.rg.limit); if (up && u.rg.set > now() - D) throw new Error('para aumentar ou tirar o limite, espere 24 h desde o último ajuste'); Object.assign(u.rg, { limit: v, set: now() }); return rg(); }),
  rgPause: d => call('rgPause', () => { u.rg.paused = Math.max(u.rg.paused || 0, now() + d * D); return rg(); }),
  buyQuote: c => call('buyQuote', () => quote(c)),
  deposit: (p, c, fee) => call('deposit', () => { if (u.rg.paused > now()) throw new Error('conta em pausa: depósitos bloqueados'); if (Math.abs(fee - .2) > 1e-9) throw new Error('O preço mudou.'); const q = quote(c), id = 'd' + S.calls.length; pix[id] = c;
    return p === 'pix' ? { deposit_id: id, brl: q.brl, rate: S.rate, qr: 'PREVIA-SEM-VALOR-00020126580014BR.GOV.BCB.PIX-NAO-PAGAR-' + id, expires: iso(now() + H / 2), test: true } : { deposit_id: id, amount: q.total.toFixed(2), address: 'PREVIA-SEM-VALOR-NAO-ENVIAR', expires_in: 3600, test: true }; }),
  pixCheck: (id, sim) => call('pixCheck', () => { if (sim) { u.balance = r2(u.balance + pix[id]); u.rg.today = (u.rg.today || 0) + pix[id]; u.hist.unshift(tx(0, 'deposit', pix[id], { provider: 'pix', test: true })); S.paid = id; W.refresh(); } return S.paid === id ? { status: 'pago', coins: pix[id] } : { status: 'pendente' }; }),
  wdInfo: () => call('wdInfo', wd), kycAuto: async () => null, kyc: () => call('kyc', () => { u.kyc = 'submitted'; }), keySet: (t, k) => call('keySet', () => { u.key = { type: t, masked: '•••' + k.slice(-3), ready_at: iso(now() + (u.key ? D : 0)) }; }),
  withdraw: c => call('withdraw', () => { if (c < 5 || c > u.out) throw new Error('o saque deve ficar entre 5 e 500 NC'); u.out = r2(u.out - c); u.balance = r2(u.balance - c); list.unshift({ id: 'w' + S.calls.length, coins: c, brl: Math.floor(c * S.rate * 100) / 100, status: 'requested', at: iso(now()), kyc_ok: true, key_type: u.key.type }); u.hist.unshift(tx(0, 'withdraw', -c)); W.refresh(); }),
  wdCancel: id => call('wdCancel', () => { const w = list.find(x => x.id === id); w.status = 'cancelled'; w.decided_at = iso(now()); u.out = r2(u.out + w.coins); u.balance = r2(u.balance + w.coins); u.hist.unshift(tx(0, 'withdraw_back', w.coins)); W.refresh(); }),
};
S.as = n => { u = USERS[n](); list = n === 'lojista' ? [{ id: 'w0', coins: 120, brl: 681.6, status: 'paid', at: iso(now() - 60 * D), decided_at: iso(now() - 60 * D + 5 * H), kyc_ok: true, key_type: 'cpf' }] : []; W.user = { id: 'sim-' + n, email: n + '@teste.nh' }; W.info = null; W.contact = { country: 'BR' }; S.who = n; W.refresh(); };
S.user = () => u; S.as('jogador');
for (const k of ['refInfo', 'skins', 'missions', 'passInfo', 'paidWeek', 'prices', 'skinsOf']) W[k] = async () => { throw new Error('prévia'); };
})();
