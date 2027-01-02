// Servidor de mentira do Indique e ganhe, só para a prévia e os testes. Nunca é carregado pelo jogo.
// Datas seguem a regra do banco (pedido na sexta, pagamento sete dias depois, dia no fuso do programa). Valores e apelidos são fictícios.
(() => {
const H = 36e5, D = 24 * H, now = () => Date.now() + S.skip * D, iso = ago => new Date(now() - ago).toISOString(), wait = ms => new Promise(r => setTimeout(r, ms));
const S = window.AFSIM = { as: 'loja', skip: 0, down: false, calls: [] }, Z = 'America/Sao_Paulo';
const today = () => new Date(now()).toLocaleDateString('en-CA', { timeZone: Z }), plus = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * D).toISOString().slice(0, 10), dow = d => new Date(d + 'T12:00:00Z').getUTCDay(), friday = d => plus(d, (5 - dow(d) + 7) % 7);
const OLD = ['cpa', 'deposit', 'win'], NEW = ['nh_store', 'buy10', 'creator_sale', 'spend'], friend = (nick, deposit, rounds) => ({ nick, cpa: deposit >= 5000 && rounds >= 10 ? 'granted' : 'open', deposit, deposit_goal: 5000, rounds, rounds_goal: 10 });
const U = {
  loja: { kinds: [...OLD, ...NEW], friends: [friend('Lu***', 2000, 4), friend('Ka***', 0, 2)], moves: () => [{ at: iso(H), type: 'spend', cents: 100, ref: 'C1A0F3E2' }, { at: iso(H), type: 'creator_sale', cents: 20, ref: 'C1A0F3E1' }, { at: iso(D + H), type: 'buy10', cents: 20, ref: '9B22D410' }] },
  hoje: { kinds: OLD, friends: [friend('Lu***', 5000, 10), friend('Ka***', 2000, 3), friend('Ma***', 0, 0)], moves: () => [{ at: iso(2 * H), type: 'win', cents: 35, ref: '5E00A1B7' }, { at: iso(3 * D), type: 'deposit', cents: 100, ref: '77B01C23' }, { at: iso(4 * D), type: 'cpa', cents: 500, ref: '77B01C22' }] },
  nova: { kinds: OLD, friends: [], moves: () => [] },
  desligada: { kinds: [...OLD, ...NEW], off: true, friends: [], moves: () => [] },
  kyc: { kinds: OLD, ready: false, friends: [friend('Lu***', 5000, 10)], moves: () => [{ at: iso(4 * D), type: 'cpa', cents: 500, ref: '77B01C22' }] },
  longa: { kinds: OLD, friends: Array.from({ length: 50 }, (_, k) => friend('J' + k + '***', k * 100, k % 11)), total: 63, moves: () => Array.from({ length: 230 }, (_, k) => ({ at: iso(k * 5 * H), type: OLD[k % 3], cents: 100 + k, ref: ('000' + k).slice(-4) + 'AB10', state: 'paid', pay_on: plus(today(), -7) })) },
};
let paid = {}; const rows = () => { const p = paid[S.as], l = U[S.as].moves().map(m => ({ state: p ? 'reserved' : 'available', pay_on: p?.pay_on || null, ...m })); return p ? [{ at: p.at, type: 'payout', cents: -p.cents, state: 'reserved', ref: 'F0A1B2C3', pay_on: p.pay_on }, ...l] : l; };
const guard = async fn => { S.calls.push(fn); await wait(200); if (S.down) throw new Error('fetch failed'); if (S.as === 'sair') throw new Error('faça login'); };
const home = () => { const u = U[S.as], d = today(), l = rows(); return { mode: 'real', code: 'PREVIA', policy: { cpa: 500, cpa_deposit: 5000, cpa_rounds: 10, block: 5000, block_reward: 100, first_block: 'included', blocks_need_cpa: false, win_bps: 1000, hold_days: 0, ...(u.kinds.includes('spend') && !u.off ? { store: { fee_bps: 1000, block: 5000, reward: 100 } } : {}) },
  origins: Object.fromEntries(u.kinds.map(k => [k, Object.fromEntries(['pending', 'available', 'reserved', 'processing', 'paid'].map(s => [s, l.filter(m => m.type === k && m.state === s).reduce((n, m) => n + m.cents, 0)]))])),
  payout: { tz: Z, today: d, open: dow(d) === 5, request_on: friday(d), pay_on: plus(friday(d), 7), enabled: true, ready: u.ready !== false, done: !!paid[S.as] }, friends: u.friends, friends_total: u.total || u.friends.length }; };
S.aff = async (fn, a = {}) => { await guard(fn);
  if (fn === 'aff_home') return home();
  if (fn === 'aff_statement') return rows().filter(m => !a.p_kind || m.type === a.p_kind).slice(0, Math.min(a.p_limit, 200));
  if (fn === 'aff_payout_request') { const h = home(); if (!h.payout.open) throw new Error('o pedido é feito na sexta-feira'); const free = Object.values(h.origins).reduce((n, o) => n + o.available, 0); if (free !== a.p_cents || h.payout.pay_on !== a.p_pay_on) throw new Error('o valor mudou'); paid[S.as] = { cents: free, at: iso(0), pay_on: h.payout.pay_on }; return; } };
S.set = (as, skip = 0) => { S.as = as; S.skip = skip; S.down = false; paid = {}; }; S.toFriday = () => { S.skip = 0; while (dow(today()) !== 5) S.skip++; };
})();
