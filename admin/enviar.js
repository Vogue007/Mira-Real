// Aba "Enviar NC": e-mail + valor, sempre com a senha de segurança do admin. Banco: 20270110000000_admin_send.sql.
export async function enviar({ view, rpc, sb, me, esc, nc, dt, act, toast, render, ativo, openUser, email = '' }) {
  const r = await rpc('adm_send_info'); if (!ativo()) return;
  const certo = x => { if (x && x.ok === false) throw new Error(x.error); return x; };
  const TIPO = { false: 'Bônus', true: 'Pode sacar' }, q = s => view.querySelector(s);
  const travado = r.locked_until ? `Senha travada por muitos erros até ${dt(r.locked_until)}.` : r.hold_until ? `Senha refeita há pouco. Envios liberados em ${dt(r.hold_until)}.` : '';
  view.innerHTML = `${r.has_pass ? `<div class="panel" style="max-width:640px;display:grid;gap:12px">
    <h2 style="margin:0">Enviar NC para um jogador</h2>${travado ? `<div class="warnc">⚠ ${travado}</div>` : ''}
    <label>E-mail do jogador<input id="eMail" type="email" autocomplete="off" placeholder="jogador@email.com" value="${esc(email)}"></label>
    <label>Valor em NC<input id="eNc" inputmode="decimal" autocomplete="off" placeholder="Ex.: 10"></label>
    <div style="display:grid;gap:8px" role="radiogroup" aria-label="Tipo de NC">
      <label class="chk"><input type="radio" name="eTipo" value="false"><span>Bônus: usa na loja e na City, não joga valendo nem saca</span></label>
      <label class="chk"><input type="radio" name="eTipo" value="true"><span>Como NC comprado: joga valendo e <b>pode sacar em dinheiro</b></span></label></div>
    <label>Motivo (opcional, só você vê)<input id="eWhy" maxlength="300" autocomplete="off" placeholder="Ex.: prêmio do evento"></label>
    <p class="err" id="eErr" style="margin:0" role="alert"></p>
    <div class="acts"><button class="main" id="eGo" ${travado ? 'disabled' : ''}>Continuar</button><button id="ePass">Trocar senha de segurança</button></div></div>`
  : `<div class="panel" style="max-width:640px;display:grid;gap:12px"><h2 style="margin:0">Cadastre sua senha de segurança</h2>
    <p class="dim" style="margin:0">Ela será pedida toda vez que você enviar NC para a carteira de alguém. Para cadastrar, mandamos um código para ${esc(me.email)}.</p>
    <div class="acts"><button class="main" id="ePass">Cadastrar senha</button></div></div>`}
  <h3>Últimos envios</h3><div class="panel scroll" style="padding:4px"><table><tr><th>Quando</th><th>Jogador</th><th>Apelido</th><th>Tipo</th><th class="n">Valor</th></tr>
    ${r.sends.map(s => `<tr class="click" data-user="${esc(s.user_id)}"><td>${dt(s.created_at)}</td><td>${esc(s.email || 'conta apagada')}</td><td>${esc(s.nick || '–')}</td><td>${TIPO[s.withdrawable]}</td><td class="n">${nc(s.amount)}</td></tr>`).join('') || '<tr><td colspan=5 class="empty">Nenhum envio ainda</td></tr>'}</table></div>`;
  view.querySelectorAll('[data-user]').forEach(b => b.onclick = () => openUser(b.dataset.user));
  q('#ePass').onclick = () => senha();
  if (!r.has_pass) return;

  q('#eGo').onclick = async () => {
    const err = m => { q('#eErr').textContent = m; }, t = q('#eNc').value.trim(), why = q('#eWhy').value, tipo = q('[name=eTipo]:checked')?.value; err('');
    // Só dígitos e uma vírgula ou ponto com até 2 casas: "1.000" seria ambíguo.
    if (!/^\d+([.,]\d{1,2})?$/.test(t) || !(+t.replace(',', '.') > 0)) return err('Digite o valor só com números, sem ponto de milhar. Ex.: 1000 ou 10,50');
    if (!tipo) return err('Escolha o tipo de NC.');
    const v = +t.replace(',', '.'), b = q('#eGo'); b.disabled = true; let u;
    try { u = await rpc('adm_send_find', { p_email: q('#eMail').value }); } catch (e) { b.disabled = false; return err(e.message); }
    b.disabled = false; if (!ativo()) return;
    const key = crypto.randomUUID(); // um código por confirmação: tentar de novo nesta janela não paga duas vezes
    const ok = await act({ title: 'Confirmar envio', ok: `Enviar ${nc(v)}`,
      html: `<dl class="kv"><dt>Para</dt><dd><b>${esc(u.email)}</b></dd><dt>Apelido</dt><dd>${esc(u.nick || 'sem apelido')}</dd><dt>Saldo atual</dt><dd>${nc(u.balance)}</dd><dt>Valor</dt><dd><b>${nc(v)}</b></dd><dt>Tipo</dt><dd>${tipo === 'true' ? '<span class="warnc">Joga valendo e pode sacar em dinheiro</span>' : 'Bônus, não pode sacar'}</dd></dl>`,
      fields: [{ name: 'pass', label: 'Senha de segurança', type: 'password' }] },
      async f => { if (!f.pass) throw new Error('Digite a senha de segurança'); return certo(await rpc('adm_send', { p_key: key, p_user: u.id, p_email: u.email, p_amount: v, p_withdrawable: tipo === 'true', p_note: why, p_pass: f.pass })); });
    if (ok) toast(`${nc(v)} enviados. Saldo de ${u.nick || u.email}: ${nc(ok.balance)}`);
    if (ativo()) render();
  };

  async function senha() {
    const { error } = await sb.auth.signInWithOtp({ email: me.email, options: { shouldCreateUser: false } });
    if (error) return toast('Não deu para mandar o código: ' + error.message, true);
    let visto = false; // o código só vale uma vez; se a senha for recusada, não pede outro
    const ok = await act({ title: r.has_pass ? 'Trocar senha de segurança' : 'Cadastrar senha de segurança', ok: 'Salvar senha',
      html: `<p class="dim" style="margin:0">Mandamos um código de 6 dígitos para ${esc(me.email)}. Use pelo menos 8 caracteres e não repita a senha de outro lugar.</p>`,
      fields: [{ name: 'code', label: 'Código do e-mail', inputmode: 'numeric' },
        ...(r.has_pass ? [{ name: 'old', label: 'Senha atual (se esqueceu, deixe vazio: os envios ficam parados por 24 h)', type: 'password' }] : []),
        { name: 'a', label: 'Nova senha', type: 'password' }, { name: 'b', label: 'Repita a nova senha', type: 'password' }] },
      async f => {
        if (!visto && !/^\d{6}$/.test(f.code)) throw new Error('Digite o código de 6 dígitos do e-mail');
        if (f.a.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres');
        if (f.a !== f.b) throw new Error('As duas senhas não são iguais');
        if (!visto) { const { error } = await sb.auth.verifyOtp({ email: me.email, token: f.code, type: 'email' }); if (error) throw new Error('Código errado ou vencido.'); visto = true; }
        return certo(await rpc('adm_pass_set', { p_new: f.a, p_current: f.old || null }));
      });
    if (ok) { toast('Senha de segurança salva'); if (ativo()) render(); }
  }
}
