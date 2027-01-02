// Carteira NeewCoin: login, saldo, compras e desafios, tudo validado no servidor (Supabase).
// Expõe window.NHW e dispara o evento 'nhw' no window quando algo muda.
const C = window.NH_CONFIG || {};
const W = window.NHW = {
  configured: !!(C.supabaseUrl && C.supabaseAnonKey),
  ready: false, user: null, info: null,
  fresh: false, // true = W.user veio agora do servidor (e não do que estava guardado no aparelho)
};
const emit = () => window.dispatchEvent(new Event('nhw'));
let sb = null, profiled = null;

// Avisos antigos do servidor da carteira: na tela a palavra é sempre "desafio".
const WORDS = [['todos os jogadores da sala precisam pagar a aposta', 'todos os jogadores da sala precisam pagar o desafio'], ['apostas exigem a verificação', 'desafios com NeewCoins exigem a verificação'], ['esta aposta não está mais aberta', 'este desafio não está mais aberto'], ['esta aposta não pode ser contestada', 'este desafio não pode ser contestado'], ['você não está nesta aposta', 'você não está neste desafio'], ['aposta completa', 'desafio completo'], ['aposta encerrada', 'desafio encerrado']];
const plain = t => WORDS.reduce((s, [a, b]) => s.replace(a, b), t);
async function rpc(fn, args) {
  if (!sb) throw new Error('Carteira indisponível.');
  const { data, error } = await sb.rpc(fn, args || {});
  if (error) throw new Error(plain(error.message || 'Erro no servidor.'));
  return data;
}

// Prova de quem é o jogador para o servidor do Desafio modo Real, que confere com o serviço de contas.
W.token = async () => (await sb?.auth.getSession())?.data.session?.access_token || null;
W.refresh = async () => {
  if (!W.user) { W.info = null; emit(); return null; }
  try {
    if (profiled !== W.user.id) {
      // o apelido é da conta: o do cadastro (ou o deste aparelho) só entra se a conta ainda não tem um e ele está livre
      let p = null, sg = null; try { p = JSON.parse(localStorage.getItem('mr_profile') || 'null'); sg = JSON.parse(localStorage.getItem('nh_signup') || 'null') } catch (e) {}
      if (p?.uid && p.uid !== W.user.id) p = null; // perfil de outra conta neste aparelho
      const info = await rpc('ensure_profile', { p_nick: sg?.nick || p?.name || null, p_color: p?.color || null });
      // país, cidade e telefone: null = a conta ainda não tem; undefined = não deu para saber (não bloqueia o jogo)
      W.contact = await rpc('contact_info').then(c => c || null, () => undefined);
      W.info = info;
      profiled = W.user.id;
      // convite: quem chegou por neewhonor.com/?c=CODIGO registra quem chamou (uma vez por aparelho)
      try { const c = localStorage.getItem('nh_ref'); if (c && !localStorage.getItem('nh_ref_done')) { await rpc('ref_claim', { p_code: c }); localStorage.setItem('nh_ref_done', '1'); } } catch (e) { console.warn('convite', e) }
    } else W.info = await rpc('wallet');
  } catch (e) { console.warn(e) }
  emit(); return W.info;
};
W.balance = () => W.info ? Number(W.info.balance) : 0;
W.promo = () => W.info ? Number(W.info.promo || 0) : 0;
W.refInfo = () => rpc('ref_info');
W.aff = (fn, args) => rpc(fn, args); // Indique e ganhe (affiliate.js)
W.report = r => rpc('report_result', { p: r });
W.board = scope => rpc('leaderboard', { p_scope: scope, p_limit: 50 });
W.missions = () => rpc('missions_today');
W.missionClaim = id => after(rpc('mission_claim', { p_id: id }));
W.clipShared = () => rpc('clip_shared');
W.passInfo = () => rpc('pass_info');
W.passBuy = () => after(rpc('pass_buy'));
W.passClaim = (lvl, track) => after(rpc('pass_claim', { p_level: lvl, p_track: track }));
W.skins = () => rpc('skins_info');
W.skinsOf = nicks => rpc('skins_of', { p_nicks: nicks }); // skin equipada de quem está na mesma arena: { apelido: código }
W.skinBuy = code => after(rpc('skin_buy', { p_code: code }));
W.skinEquip = code => rpc('skin_equip', { p_code: code });
W.tournList = () => rpc('tourn_list');
W.rgInfo = () => rpc('rg_info');
W.rgLimit = v => rpc('rg_set_limit', { p_limit: v });
W.rgPause = d => rpc('rg_pause', { p_days: d });
// Salas em modo Real com câmera: prêmios em conferência e resposta de quem perdeu
W.roomMine = () => rpc('room_real_mine');
W.roomAnswer = (match, ok, note) => after(rpc('room_real_answer', { p_match: match, p_ok: ok, p_note: note || null }));
W.paidWeek = () => rpc('paid_week');
W.contest = async (match, note, clip) => {
  let path = null;
  if (clip && W.user) {
    const ext = clip.type.includes('mp4') ? 'mp4' : 'webm';
    path = `${W.user.id}/${match}-${Date.now()}.${ext}`;
    const { error } = await sb.storage.from('contests').upload(path, clip.blob, { contentType: clip.type.split(';')[0], upsert: false });
    if (error) path = null; // envia a contestação mesmo sem o vídeo
  }
  return rpc('wager_contest', { p_match: match, p_note: note, p_clip: path });
};
W.tournJoin = id => rpc('tourn_join', { p_tid: id });
W.tournLeave = id => rpc('tourn_leave', { p_tid: id });
W.refProgress = async () => { const r = await rpc('ref_progress'); if (r && r.rewarded) W.refresh(); return r; };
// Mensagens do login em português (o Supabase responde em inglês).
function authErr(e) {
  const m = String(e.message || ''), c = e.code || '';
  if (/signups? not allowed|user not found/i.test(m) || c === 'otp_disabled') return new Error('Não existe conta com este e-mail. Toque em Criar conta.');
  if (c === 'over_email_send_rate_limit' && !/seconds/i.test(m) || /email rate limit/i.test(m)) return new Error('Muitos cadastros agora. Tente de novo em alguns minutos.');
  if (/only request this after|rate limit/i.test(m) || e.status === 429) return new Error('Espere um minuto para pedir outro código.');
  if (/expired|invalid/i.test(m) && /token|otp/i.test(m + c)) return new Error('Código errado ou vencido. Confira ou peça outro.');
  if (/email/i.test(m) && /invalid/i.test(m)) return new Error('Digite um e-mail válido.');
  if (/fetch|network/i.test(m)) return new Error('Sem conexão. Verifique a internet e tente de novo.');
  return new Error(m || 'Erro no servidor.');
}
// nick vai junto com o cadastro: vale mesmo se o link do e-mail abrir em outro navegador.
W.sendCode = async (email, { nick, create = true } = {}) => {
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: create, ...(nick ? { data: { nick } } : {}) } });
  if (error) throw authErr(error);
};
W.nickCheck = nick => rpc('nick_check', { p_nick: nick }); // 'ok' | 'taken' | 'invalid'
W.nickSet = async nick => { W.info = await rpc('nick_set', { p_nick: nick }); emit(); return W.info; };
W.contactSet = async c => { W.contact = await rpc('contact_set', { p_country: c.country, p_city: c.city, p_phone: c.phone }); emit(); return W.contact; };
W.verify = async (email, token) => {
  const { error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw authErr(error);
};
// Foto, botões, sensibilidade e números do perfil: tabela própria (account_settings), porque são grandes demais para o login.
W.settings = () => rpc('settings_get');
W.settingsSave = p => rpc('settings_set', { p });
W.logout = async () => { try { await Promise.race([window.nhPrefsFlush?.(), new Promise(ok => setTimeout(ok, 3000))]); } catch (e) {} await sb.auth.signOut(); };
// Escolhas do jogador (personagem, arma, cor, braços, cidade) guardadas na conta: voltam em qualquer aparelho.
// Cada uma é um campo nh_* próprio, então gravar uma nunca apaga a outra. Nada aqui vale dinheiro nem dá posse de nada.
W.prefs = () => { const m = W.user?.user_metadata || {}; return Object.fromEntries(Object.entries(m).filter(([k]) => k.startsWith('nh_')).map(([k, v]) => [k.slice(3), v])); };
W.prefsSave = async p => {
  const id = W.user?.id, { data, error } = await sb.auth.updateUser({ data: Object.fromEntries(Object.entries(p).map(([k, v]) => ['nh_' + k, v])) });
  if (error) throw authErr(error); if (data.user && data.user.id === id && W.user?.id === id) W.user = data.user;
};
W.daily = async () => { W.info = await rpc('claim_daily'); emit(); return W.info; };
W.history = () => rpc('history', { p_limit: 100 });
W.buy = async (item, key, room) => { const r = await rpc('buy_item', { p_item: item, p_key: key, p_room: room || null }); if (W.info) { W.info.balance = r.balance; if (r.promo != null) W.info.promo = r.promo; } emit(); return r; };
W.prices = async () => { const { data } = await sb.from('items').select('code,name,price').eq('active', true); return Object.fromEntries((data || []).map(i => [i.code, Number(i.price)])); };
const after = async p => { const r = await p; W.refresh(); return r; };
W.wagerCreate = (code, kind, amount, nick, slots) => after(rpc('wager_create', { p_code: code, p_kind: kind, p_amount: amount, p_nick: nick, p_slots: slots || null }));
W.wagerJoin = (id, nick) => after(rpc('wager_join', { p_match: id, p_nick: nick }));
W.wagerLeave = id => after(rpc('wager_leave', { p_match: id }));
W.wagerLock = (id, teams) => rpc('wager_lock', { p_match: id, p_teams: teams });
W.wagerReport = (id, result) => after(rpc('wager_report', { p_match: id, p_result: result }));
W.wagerInfo = id => rpc('wager_info', { p_match: id });
W.wdInfo = () => rpc('withdraw_info');
W.kyc = (name, cpf, phone, birth) => rpc('kyc_submit', { p_name: name, p_cpf: cpf, p_phone: phone, p_birth: birth });
// Verificação sem CPF: fotos num depósito privado, na pasta da própria conta.
W.kycPhoto = async blob => { // enviada direto, com no-store: assim nenhuma cópia fica na rede do serviço depois de apagada
  const bad = new Error('Não consegui enviar a foto. Verifique a internet e tente de novo.'), path = `${W.user.id}/${crypto.randomUUID()}.jpg`, { data } = await sb.auth.getSession(); let r;
  try { r = await fetch(`${window.NH_CONFIG.supabaseUrl}/storage/v1/object/kyc/${path}`, { method: 'POST', headers: { apikey: window.NH_CONFIG.supabaseAnonKey, authorization: 'Bearer ' + data.session?.access_token, 'content-type': 'image/jpeg', 'cache-control': 'no-store', 'x-upsert': 'false' }, body: blob }); } catch (e) { throw bad; }
  if (!r.ok) throw bad; return path; };
W.kycPhotoDrop = async paths => { await sb.storage.from('kyc').remove(paths); };
W.kycDoc = d => rpc('kyc_submit_doc', { p_name: d.name, p_type: d.type, p_number: d.number, p_country: d.country, p_birth: d.birth, p_files: d.files });
W.keySet = (type, key) => rpc('payout_key_set', { p_type: type, p_key: key });
W.withdraw = coins => after(rpc('withdraw_request', { p_coins: coins }));
W.wdCancel = id => after(rpc('withdraw_cancel', { p_id: id }));
W.pixCheck = async (depositId, simulate) => {
  const { data, error } = await sb.functions.invoke('pix-check', { body: { deposit_id: depositId, simulate: !!simulate } });
  if (error) { let msg = error.message; try { msg = (await error.context.json()).error || msg } catch (e) {} throw new Error(msg); }
  if (data?.status === 'pago') W.refresh();
  return data;
};
// Verificação automática (Didit): estado, começo e resultado.
const kycCall = async body => {
  const { data, error } = await sb.functions.invoke('didit', { body });
  if (error) { let msg = error.message; try { msg = (await error.context.json()).error || msg } catch (e) {} throw new Error(msg); }
  if (data?.error) throw new Error(data.error); return data;
};
W.kycAuto = () => rpc('kyc_auto_info');
W.kycCheck = () => kycCall({ action: 'check' });
W.kycStart = async lang => (await kycCall({ action: 'start', lang })).url;
W.buyQuote = coins => rpc('buy_quote', { p_coins: coins }).catch(e => { if (/could not find the function/i.test(e.message)) return { coins, rate: 0, fee: 0, total: coins }; throw e; }); // banco ainda sem a taxa: não há o que cobrar
W.deposit = async (provider, coins, fee = 0) => { // fee: a taxa que a pessoa viu; se o servidor cobrar outra, ele recusa
  const fn = { stripe: 'stripe-checkout', pix: 'pix-create', usdt: 'usdt-create' }[provider];
  const { data, error } = await sb.functions.invoke(fn, { body: { coins, fee } });
  if (error) {
    let msg = error.message; try { msg = (await error.context.json()).error || msg } catch (e) {}
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
};

// Confere no servidor as escolhas da conta. Se a rede falhar, tenta de novo em 3 s e depois a cada 20 s, até conseguir.
let freshing = false;
async function freshen(again = true) {
  const id = W.user?.id; if (!id || W.fresh || freshing) return; freshing = true;
  try { const { data, error } = await sb.auth.getUser(); if (error) throw error; if (data.user?.id === id && W.user?.id === id && !W.fresh) { W.user = data.user; W.fresh = true; emit(); } }
  catch (e) { console.warn('conta', e); if (again) setTimeout(() => freshen(false), 3000); }
  finally { freshing = false; }
}
if (W.configured) {
  try {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    sb = createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'implicit' } });
    const { data } = await sb.auth.getSession();
    W.user = data.session?.user || null;
    sb.auth.onAuthStateChange((_ev, session) => {
      const u = session?.user || null;
      if ((u && u.id) !== (W.user && W.user.id)) { W.user = u; W.fresh = !!u; W.info = null; W.contact = undefined; W.refresh(); }
    });
    W.ready = true; emit(); W.refresh();
    // a sessão guardada pode ter escolhas antigas: pega as de agora, que outro aparelho pode ter mudado
    freshen();
    // depósitos chegam pelo servidor: atualiza o saldo de tempos em tempos
    setInterval(() => { if (W.user && document.visibilityState === 'visible') { W.refresh(); freshen(false); } }, 20000);
  } catch (e) { console.warn('carteira', e); W.configured = false; emit(); }
} else emit();
