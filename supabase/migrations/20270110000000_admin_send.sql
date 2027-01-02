-- Enviar NC a um jogador pelo painel admin, com senha de segurança.
-- Cada admin cadastra a própria senha (confirmando um código do e-mail) e ela é pedida em todo envio.
-- Só o resumo bcrypt fica guardado; ninguém lê a tabela pelo navegador. Depende de 20261218000400_admin.sql.
create table public.admin_pass(
  user_id uuid primary key references auth.users on delete cascade,
  hash text not null,
  fails int not null default 0,
  locked_until timestamptz,      -- 5 erros seguidos: 15 minutos
  hold_until timestamptz,        -- senha trocada sem saber a antiga: 24 h sem enviar
  updated_at timestamptz not null default now()
);
alter table public.admin_pass enable row level security; -- sem políticas de propósito
revoke all on public.admin_pass from public, anon, authenticated;

-- Quem está logado e é admin. Aqui nem SQL Editor nem service role passam: a senha é de uma pessoa.
create function public.admin_person() returns uuid language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_admin() then raise exception 'acesso negado' using errcode = '42501'; end if;
  return auth.uid();
end $$;

-- Confere a senha. Devolve null se certa ou o texto do erro. Não usa raise: o erro desfaria a contagem de tentativas.
create function public.admin_pass_check(p_user uuid, p_pass text) returns text language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare r admin_pass;
begin
  select * into r from admin_pass where user_id = p_user for update;
  if not found then return 'cadastre a senha de segurança antes de enviar'; end if;
  if r.locked_until > now() then return format('senha travada por muitos erros; tente de novo em %s min', ceil(extract(epoch from r.locked_until - now()) / 60)); end if;
  if r.hash = crypt(coalesce(p_pass,''), r.hash) then
    update admin_pass set fails = 0, locked_until = null where user_id = p_user;
    return null;
  end if;
  r.fails := r.fails + 1;
  update admin_pass set fails = case when r.fails >= 5 then 0 else r.fails end,
    locked_until = case when r.fails >= 5 then now() + interval '15 minutes' end where user_id = p_user;
  perform admin_guard('senha_errada', p_user::text, jsonb_build_object('tentativa', r.fails));
  return case when r.fails >= 5 then 'senha errada 5 vezes: envios travados por 15 min'
    else format('senha errada (%s de 5 tentativas)', r.fails) end;
end $$;

create function public.adm_send_info() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := admin_person(); r admin_pass;
begin
  select * into r from admin_pass where user_id = u;
  return jsonb_build_object('has_pass', r.user_id is not null,
    'locked_until', case when r.locked_until > now() then r.locked_until end,
    'hold_until', case when r.hold_until > now() then r.hold_until end,
    'sends', coalesce((select jsonb_agg(x order by x.id desc) from (
      select t.id, t.created_at, t.user_id, au.email, p.nick, (t.meta->>'nc')::numeric as amount, t.kind = 'adjust' as withdrawable
      from ledger_tx t left join auth.users au on au.id = t.user_id left join profiles p on p.id = t.user_id
      where t.ref like 'envio:%' order by t.id desc limit 50) x),'[]'));
end $$;

-- Cadastrar ou trocar a senha. Sempre com código do e-mail nos últimos 10 minutos.
-- Trocar sabendo a atual vale na hora. Sem a atual (esqueceu), os envios esperam 24 h.
create function public.adm_pass_set(p_new text, p_current text default null) returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare u uuid := admin_person(); has boolean; e text; forgot boolean;
begin
  if not fresh_email_auth() then raise exception 'confirme o código enviado ao seu e-mail'; end if;
  if length(coalesce(p_new,'')) < 8 then raise exception 'a senha precisa ter pelo menos 8 caracteres'; end if;
  if octet_length(p_new) > 72 then raise exception 'senha longa demais'; end if;
  select exists(select 1 from admin_pass where user_id = u) into has;
  forgot := has and coalesce(p_current,'') = '';
  if has and not forgot then
    e := admin_pass_check(u, p_current);
    if e is not null then return jsonb_build_object('ok', false, 'error', e); end if;
  end if;
  insert into admin_pass(user_id, hash) values(u, crypt(p_new, gen_salt('bf', 10)))
    on conflict(user_id) do update set hash = excluded.hash, fails = 0, updated_at = now(),
      locked_until = case when forgot then admin_pass.locked_until end,
      hold_until = case when forgot then now() + interval '24 hours' else admin_pass.hold_until end;
  perform admin_guard(case when not has then 'senha_cadastrada' when forgot then 'senha_refeita' else 'senha_trocada' end, u::text);
  return jsonb_build_object('ok', true);
end $$;

-- Quem vai receber (mostrado antes de confirmar).
create function public.adm_send_find(p_email text) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb; n int;
begin
  perform admin_person();
  select count(*), jsonb_agg(jsonb_build_object('id', u.id, 'email', u.email, 'nick', p.nick, 'balance', bal('wallet:'||u.id)))->0 into n, r
    from auth.users u left join profiles p on p.id = u.id where lower(u.email) = lower(btrim(coalesce(p_email,'')));
  if n = 0 then raise exception 'nenhum jogador com este e-mail'; end if;
  if n > 1 then raise exception 'há mais de uma conta com este e-mail; fale com o suporte técnico'; end if;
  return r;
end $$;

-- Envia. p_key é o código do envio: repetir o mesmo código não paga de novo.
-- p_withdrawable = false: bônus (loja e City; não entra em partida valendo nem sai no saque).
create function public.adm_send(p_key uuid, p_user uuid, p_email text, p_amount numeric, p_withdrawable boolean, p_note text, p_pass text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := admin_person(); h timestamptz; e text; d jsonb; t ledger_tx; ref text := 'envio:'||p_key;
begin
  if p_key is null then raise exception 'envio sem código'; end if;
  if p_amount is null or not (p_amount > 0 and p_amount <= 100000) or p_amount <> round(p_amount,2) then raise exception 'valor inválido: use de 0,01 a 100.000 NC'; end if;
  if p_withdrawable is null then raise exception 'escolha o tipo de NC'; end if;
  e := admin_pass_check(me, p_pass);
  if e is not null then return jsonb_build_object('ok', false, 'error', e); end if;
  select hold_until into h from admin_pass where user_id = me;
  if h > now() then raise exception 'senha refeita há pouco: envios liberados em % h', ceil(extract(epoch from h - now()) / 3600); end if;
  d := adm_send_find(p_email);
  if (d->>'id')::uuid is distinct from p_user then raise exception 'o e-mail não é o da conta conferida; confira de novo'; end if;
  perform pg_advisory_xact_lock(hashtext(ref));
  select * into t from ledger_tx l where l.ref = 'envio:'||p_key;
  if found then
    if t.user_id <> p_user or (t.meta->>'nc')::numeric <> p_amount then raise exception 'este envio já foi feito com outros dados'; end if;
    return jsonb_build_object('ok', true, 'already', true, 'balance', bal('wallet:'||p_user));
  end if;
  perform admin_guard('envio_nc', p_user::text, jsonb_build_object('email', d->>'email', 'valor', p_amount, 'sacavel', p_withdrawable, 'motivo', nullif(left(btrim(coalesce(p_note,'')),300),'')));
  -- O jogador lê o meta no extrato dele: o motivo fica só no registro do admin.
  perform post_tx(case when p_withdrawable then 'adjust' else 'bonus' end, ref, p_user, null, jsonb_build_array(
    jsonb_build_object('a','house:adjust','v',-p_amount), jsonb_build_object('a','wallet:'||p_user,'v',p_amount)),
    jsonb_build_object('envio', true, 'nc', p_amount));
  return jsonb_build_object('ok', true, 'balance', bal('wallet:'||p_user));
end $$;

-- O ajuste antigo dava NC sem senha: pelo painel, agora ele só tira. Pelo SQL Editor segue igual.
create or replace function public.adm_adjust(p_user uuid, p_amount numeric, p_note text, p_withdrawable boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a numeric := round(coalesce(p_amount,0),2); v text := btrim(coalesce(p_note,'')); k text;
begin
  if a = 0 or abs(a) > 100000 then raise exception 'valor inválido'; end if;
  if a > 0 and auth.uid() is not null then raise exception 'para colocar NC, use Enviar NC (pede a senha de segurança)'; end if;
  if length(v) < 3 then raise exception 'escreva o motivo do ajuste'; end if;
  if not exists(select 1 from auth.users where id = p_user) then raise exception 'jogador não encontrado'; end if;
  k := case when a > 0 and not p_withdrawable then 'bonus' else 'adjust' end;
  perform admin_guard('ajuste_saldo', p_user::text, jsonb_build_object('valor', a, 'motivo', v, 'sacavel', p_withdrawable));
  perform post_tx(k, 'adjust:'||gen_random_uuid(), p_user, null, jsonb_build_array(
    jsonb_build_object('a','house:adjust','v',-a), jsonb_build_object('a','wallet:'||p_user,'v',a)),
    jsonb_build_object('note', v, 'admin', true));
  return jsonb_build_object('ok', true, 'balance', bal('wallet:'||p_user));
end $$;

revoke all on function public.admin_person(), public.admin_pass_check(uuid,text), public.adm_send_info(), public.adm_pass_set(text,text),
  public.adm_send_find(text), public.adm_send(uuid,uuid,text,numeric,boolean,text,text) from public, anon, authenticated;
grant execute on function public.adm_send_info(), public.adm_pass_set(text,text), public.adm_send_find(text),
  public.adm_send(uuid,uuid,text,numeric,boolean,text,text) to authenticated;
