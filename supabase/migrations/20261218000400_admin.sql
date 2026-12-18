-- Painel admin do NEEWHONOR (neewhonor.com/admin).
-- Quem é admin fica na tabela admin_emails (e-mail confirmado no login). Toda função
-- adm_* confere isso no servidor antes de fazer qualquer coisa, e cada ação que muda
-- dinheiro ou regras fica registrada em admin_log. O navegador nunca lê as tabelas direto.

create table public.admin_emails(
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);
insert into public.admin_emails(email) values ('salvoneew@gmail.com');

create table public.admin_log(
  id bigserial primary key,
  at timestamptz not null default now(),
  admin_id uuid,
  admin_email text,
  action text not null,
  target text,
  details jsonb not null default '{}'
);
create index on public.admin_log(at desc);

alter table public.admin_emails enable row level security;
alter table public.admin_log enable row level security;
revoke all on public.admin_emails, public.admin_log from anon, authenticated;
-- sem políticas: ninguém lê nem escreve pelo navegador

create function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists(
    select 1 from auth.users u join public.admin_emails a on a.email = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null)
$$;

-- Barra quem não é admin. SQL Editor (sem JWT) e service role passam.
-- Com p_action, grava a ação no registro.
create function public.admin_guard(p_action text default null, p_target text default null, p_details jsonb default '{}')
returns void language plpgsql security definer set search_path = public as $$
declare em text;
begin
  if auth.jwt() is null or auth.role() = 'service_role' then
    em := 'sql';
  elsif not is_admin() then
    raise exception 'acesso negado' using errcode = '42501';
  else
    select email into em from auth.users where id = auth.uid();
  end if;
  if p_action is not null then
    insert into admin_log(admin_id, admin_email, action, target, details) values(auth.uid(), em, p_action, p_target, coalesce(p_details,'{}'));
  end if;
end $$;

-- ---------------------------------------------------------------- leitura
create function public.adm_me() returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard();
  return jsonb_build_object('admin', true, 'email', (select email from auth.users where id = auth.uid()));
end $$;

create function public.adm_overview() returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  perform admin_guard();
  select jsonb_build_object(
    'users', (select count(*) from auth.users),
    'users_24h', (select count(*) from auth.users where created_at > now() - interval '1 day'),
    'users_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'active_24h', (select count(*) from auth.users where last_sign_in_at > now() - interval '1 day'),
    'wallets', (select coalesce(sum(amount),0) from balances where account like 'wallet:%'),
    'escrow', (select coalesce(sum(amount),0) from balances where account like 'escrow:%'),
    'accounts', (select coalesce(jsonb_object_agg(account, amount),'{}') from balances where account not like 'wallet:%' and account not like 'escrow:%'),
    'dep_real', (select jsonb_build_object(
        'total', coalesce(sum(coins),0), 'brl', coalesce(sum(local_amount) filter (where currency = 'BRL'),0),
        'today', coalesce(sum(coins) filter (where paid_at >= date_trunc('day', now())),0),
        'd7', coalesce(sum(coins) filter (where paid_at > now() - interval '7 days'),0),
        'd30', coalesce(sum(coins) filter (where paid_at > now() - interval '30 days'),0),
        'count', count(*))
      from deposits where status = 'paid' and not test),
    'dep_test', (select coalesce(sum(coins),0) from deposits where status = 'paid' and test),
    'dep_pending', (select count(*) from deposits where status = 'pending' and created_at > now() - interval '1 day'),
    'wd_pending', (select jsonb_build_object('count', count(*), 'coins', coalesce(sum(coins),0), 'brl', coalesce(sum(brl),0)) from withdrawals where status = 'requested'),
    'wd_paid', (select jsonb_build_object('count', count(*), 'coins', coalesce(sum(coins),0), 'brl', coalesce(sum(brl),0),
        'd30', coalesce(sum(coins) filter (where decided_at > now() - interval '30 days'),0)) from withdrawals where status = 'paid'),
    'kyc_pending', (select count(*) from kyc where status = 'submitted'),
    'matches', (select coalesce(jsonb_object_agg(status, n),'{}') from (select status, count(*) n from matches group by status) x),
    'matches_24h', (select count(*) from matches where created_at > now() - interval '1 day'),
    'settings', (select to_jsonb(s) from settings s),
    'rate', (select jsonb_build_object('usd_brl', usd_brl, 'day', day) from fx_rates order by day desc limit 1),
    'series', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day,
        'dep', coalesce((select sum(coins) from deposits where status = 'paid' and not test and paid_at >= d.day and paid_at < d.day + 1),0),
        'wd', coalesce((select sum(coins) from withdrawals where status = 'paid' and decided_at >= d.day and decided_at < d.day + 1),0),
        'rake', coalesce((select sum(e.amount) from ledger_entries e where e.account = 'house:rake' and e.created_at >= d.day and e.created_at < d.day + 1),0),
        'shop', coalesce((select sum(e.amount) from ledger_entries e where e.account = 'house:shop' and e.created_at >= d.day and e.created_at < d.day + 1),0),
        'users', (select count(*) from auth.users where created_at >= d.day and created_at < d.day + 1)) order by d.day),'[]')
      from (select generate_series(current_date - 29, current_date, interval '1 day')::date as day) d)
  ) into r;
  return r;
end $$;

create function public.adm_users(p_q text default null, p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare q text := nullif(btrim(coalesce(p_q,'')),''); qd text; r jsonb;
begin
  perform admin_guard();
  qd := nullif(regexp_replace(coalesce(q,''),'\D','','g'),'');
  with base as (
    select u.id, u.email, u.created_at, u.last_sign_in_at, p.nick, k.status as kyc, k.full_name
    from auth.users u left join profiles p on p.id = u.id left join kyc k on k.user_id = u.id
    where q is null or u.email ilike '%'||q||'%' or p.nick ilike '%'||q||'%' or k.full_name ilike '%'||q||'%'
       or (qd is not null and length(qd) >= 3 and k.cpf like '%'||qd||'%') or u.id::text = q
  )
  select jsonb_build_object('total', (select count(*) from base), 'rows', coalesce(jsonb_agg(x order by x.created_at desc),'[]'))
  into r from (
    select b.*, bal('wallet:'||b.id) as balance,
      (select coalesce(sum(coins),0) from deposits d where d.user_id = b.id and d.status = 'paid' and not d.test) as deposited,
      (select coalesce(sum(coins),0) from withdrawals w where w.user_id = b.id and w.status = 'paid') as withdrawn
    from base b order by b.created_at desc limit least(greatest(p_limit,1),200) offset greatest(p_offset,0)
  ) x;
  return r;
end $$;

create function public.adm_user(p_user uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  perform admin_guard();
  select jsonb_build_object(
    'id', u.id, 'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
    'nick', p.nick, 'balance', bal('wallet:'||u.id), 'withdrawable', withdrawable(u.id),
    'admin', exists(select 1 from admin_emails a where a.email = lower(u.email)),
    'kyc', (select to_jsonb(k) from kyc k where k.user_id = u.id),
    'key', (select to_jsonb(pk) from payout_keys pk where pk.user_id = u.id),
    'history', coalesce((select jsonb_agg(h order by h.id desc) from (
        select e.id, t.created_at, t.kind, e.amount, t.meta from ledger_entries e join ledger_tx t on t.id = e.tx_id
        where e.account = 'wallet:'||u.id order by e.id desc limit 60) h),'[]'),
    'deposits', coalesce((select jsonb_agg(d order by d.created_at desc) from (
        select id, created_at, provider, status, coins, local_amount, currency, test, paid_at from deposits where user_id = u.id order by created_at desc limit 30) d),'[]'),
    'withdrawals', coalesce((select jsonb_agg(w order by w.created_at desc) from (
        select id, created_at, coins, brl, status, key_type, pix_key, e2e, note, decided_at from withdrawals where user_id = u.id order by created_at desc limit 30) w),'[]'),
    'matches', coalesce((select jsonb_agg(m order by m.created_at desc) from (
        select m.id, m.created_at, m.code, m.kind, m.status, m.stake, mp.paid, mp.payout from match_players mp join matches m on m.id = mp.match_id
        where mp.user_id = u.id order by m.created_at desc limit 30) m),'[]'))
  into r from auth.users u left join profiles p on p.id = u.id where u.id = p_user;
  if r is null then raise exception 'jogador não encontrado'; end if;
  return r;
end $$;

create function public.adm_withdrawals(p_status text default 'requested', p_limit int default 100)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(x order by case when p_status = 'requested' then x.created_at end asc, x.created_at desc) from (
    select w.id, w.user_id, w.created_at, w.decided_at, w.coins, w.brl, w.fx_rate, w.key_type, w.pix_key, w.full_name, w.cpf,
      w.status, w.e2e, w.note, u.email, k.status as kyc, k.birth_date, k.phone,
      (select coalesce(sum(coins),0) from deposits d where d.user_id = w.user_id and d.status = 'paid' and not d.test) as deposited,
      (select coalesce(sum(coins),0) from withdrawals w2 where w2.user_id = w.user_id and w2.status = 'paid') as withdrawn,
      (select count(*) from withdrawals w3 where w3.cpf = w.cpf and w3.user_id <> w.user_id) as cpf_other
    from withdrawals w join auth.users u on u.id = w.user_id left join kyc k on k.user_id = w.user_id
    where p_status is null or p_status = 'all' or w.status = p_status
    order by w.created_at desc limit least(greatest(p_limit,1),500)) x),'[]');
end $$;

create function public.adm_kyc_list(p_status text default 'submitted', p_limit int default 100)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select k.user_id, k.full_name, k.cpf, k.phone, k.birth_date, k.email, k.status, k.note, k.created_at, k.reviewed_at,
      date_part('year', age(k.birth_date))::int as age, bal('wallet:'||k.user_id) as balance
    from kyc k where p_status is null or p_status = 'all' or k.status = p_status
    order by k.created_at desc limit least(greatest(p_limit,1),500)) x),'[]');
end $$;

create function public.adm_deposits(p_status text default 'all', p_limit int default 100)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select d.id, d.user_id, u.email, p.nick, d.created_at, d.paid_at, d.provider, d.status, d.coins, d.local_amount, d.currency, d.fx_rate, d.test, d.provider_ref
    from deposits d join auth.users u on u.id = d.user_id left join profiles p on p.id = d.user_id
    where p_status is null or p_status = 'all' or d.status = p_status
    order by d.created_at desc limit least(greatest(p_limit,1),500)) x),'[]');
end $$;

create function public.adm_matches(p_status text default 'disputed', p_limit int default 50)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select m.id, m.code, m.kind, m.stake, m.slots, m.rake, m.status, m.result, m.created_at, m.locked_at, m.settled_at,
      bal('escrow:'||m.id) as pot,
      coalesce((select jsonb_agg(jsonb_build_object('uid', mp.user_id, 'nick', mp.nick, 'email', u.email, 'team', mp.team,
          'paid', mp.paid, 'payout', mp.payout, 'report', mp.report, 'reported_at', mp.reported_at) order by mp.joined_at)
        from match_players mp join auth.users u on u.id = mp.user_id where mp.match_id = m.id),'[]') as players
    from matches m where p_status is null or p_status = 'all' or m.status = p_status
    order by m.created_at desc limit least(greatest(p_limit,1),200)) x),'[]');
end $$;

create function public.adm_log(p_limit int default 100) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(l order by l.id desc) from (select * from admin_log order by id desc limit least(greatest(p_limit,1),500)) l),'[]');
end $$;

-- ---------------------------------------------------------------- ações
create function public.adm_withdraw_paid(p_id uuid, p_e2e text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v text := btrim(coalesce(p_e2e,''));
begin
  if length(v) < 6 then raise exception 'informe o ID do Pix (E2E) do comprovante'; end if;
  perform admin_guard('saque_pago', p_id::text, jsonb_build_object('e2e', v));
  return admin_withdraw_paid(p_id, v);
end $$;

create function public.adm_withdraw_reject(p_id uuid, p_note text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v text := btrim(coalesce(p_note,''));
begin
  if length(v) < 3 then raise exception 'escreva o motivo (o jogador vê)'; end if;
  perform admin_guard('saque_recusado', p_id::text, jsonb_build_object('motivo', v));
  return admin_withdraw_reject(p_id, v);
end $$;

create function public.adm_kyc_set(p_user uuid, p_status text, p_note text default null) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('approved','rejected','submitted') then raise exception 'status inválido'; end if;
  if p_status = 'rejected' and length(btrim(coalesce(p_note,''))) < 3 then raise exception 'escreva o motivo (o jogador vê)'; end if;
  perform admin_guard('verificacao_'||p_status, p_user::text, jsonb_build_object('motivo', p_note));
  return admin_kyc_set(p_user, p_status, nullif(btrim(coalesce(p_note,'')),''));
end $$;

-- Resolve uma partida em disputa: p_result = {"winner": n} | {"kills":[...]} | null (devolve a todos).
create function public.adm_match_resolve(p_match uuid, p_result jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare st text;
begin
  select status into st from matches where id = p_match;
  if st is null then raise exception 'partida não encontrada'; end if;
  if st not in ('locked','disputed') then raise exception 'esta partida já foi encerrada (%)', st; end if;
  perform admin_guard('partida_resolvida', p_match::text, jsonb_build_object('resultado', p_result));
  return admin_resolve(p_match, p_result);
end $$;

-- Ajuste manual de saldo. p_withdrawable = false: entra como bônus (não pode ser sacado).
create function public.adm_adjust(p_user uuid, p_amount numeric, p_note text, p_withdrawable boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a numeric := round(coalesce(p_amount,0),2); v text := btrim(coalesce(p_note,'')); k text;
begin
  if a = 0 or abs(a) > 100000 then raise exception 'valor inválido'; end if;
  if length(v) < 3 then raise exception 'escreva o motivo do ajuste'; end if;
  if not exists(select 1 from auth.users where id = p_user) then raise exception 'jogador não encontrado'; end if;
  k := case when a > 0 and not p_withdrawable then 'bonus' else 'adjust' end;
  perform admin_guard('ajuste_saldo', p_user::text, jsonb_build_object('valor', a, 'motivo', v, 'sacavel', p_withdrawable));
  perform post_tx(k, 'adjust:'||gen_random_uuid(), p_user, null, jsonb_build_array(
    jsonb_build_object('a','house:adjust','v',-a), jsonb_build_object('a','wallet:'||p_user,'v',a)),
    jsonb_build_object('note', v, 'admin', true));
  return jsonb_build_object('ok', true, 'balance', bal('wallet:'||p_user));
end $$;

create function public.adm_settings_set(p_patch jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare old settings; n settings; allowed text[] := array['real_money','rake','signup_bonus','daily_bonus','min_stake','max_stake',
  'min_deposit','max_deposit','min_withdraw','max_withdraw','key_cooldown_hours']; patch jsonb;
begin
  select jsonb_object_agg(key, value) into patch from jsonb_each(coalesce(p_patch,'{}')) where key = any(allowed);
  if patch is null then raise exception 'nada para mudar'; end if;
  select * into old from settings where id = 1 for update;
  n := jsonb_populate_record(old, patch);
  if n.rake < 0 or n.rake > 0.5 then raise exception 'taxa deve ficar entre 0%% e 50%%'; end if;
  if n.signup_bonus < 0 or n.daily_bonus < 0 then raise exception 'bônus não pode ser negativo'; end if;
  if n.min_stake <= 0 or n.max_stake < n.min_stake then raise exception 'limites de aposta inválidos'; end if;
  if n.min_deposit <= 0 or n.max_deposit < n.min_deposit then raise exception 'limites de depósito inválidos'; end if;
  if n.min_withdraw <= 0 or n.max_withdraw < n.min_withdraw then raise exception 'limites de saque inválidos'; end if;
  if n.key_cooldown_hours < 0 or n.key_cooldown_hours > 720 then raise exception 'espera da chave Pix entre 0 e 720 h'; end if;
  perform admin_guard('configuracao', 'settings', jsonb_build_object('antes', to_jsonb(old), 'mudou', patch));
  update settings set real_money = n.real_money, rake = n.rake, signup_bonus = n.signup_bonus, daily_bonus = n.daily_bonus,
    min_stake = n.min_stake, max_stake = n.max_stake, min_deposit = n.min_deposit, max_deposit = n.max_deposit,
    min_withdraw = n.min_withdraw, max_withdraw = n.max_withdraw, key_cooldown_hours = n.key_cooldown_hours where id = 1;
  return (select to_jsonb(s) from settings s);
end $$;

create function public.adm_item_set(p_code text, p_price numeric, p_active boolean) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if p_price is null or p_price <= 0 or p_price > 1000 then raise exception 'preço inválido'; end if;
  perform admin_guard('preco_item', p_code, jsonb_build_object('preco', p_price, 'ativo', p_active));
  update items set price = round(p_price,2), active = coalesce(p_active, active) where code = p_code;
  if not found then raise exception 'item não encontrado'; end if;
  return coalesce((select jsonb_agg(to_jsonb(i) order by i.price) from items i),'[]');
end $$;

create function public.adm_items() returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(to_jsonb(i) order by i.price) from items i),'[]');
end $$;

-- ---------------------------------------------------------------- permissões
revoke all on function public.is_admin(), public.admin_guard(text,text,jsonb),
  public.adm_me(), public.adm_overview(), public.adm_users(text,int,int), public.adm_user(uuid),
  public.adm_withdrawals(text,int), public.adm_kyc_list(text,int), public.adm_deposits(text,int), public.adm_matches(text,int),
  public.adm_log(int), public.adm_withdraw_paid(uuid,text), public.adm_withdraw_reject(uuid,text), public.adm_kyc_set(uuid,text,text),
  public.adm_match_resolve(uuid,jsonb), public.adm_adjust(uuid,numeric,text,boolean), public.adm_settings_set(jsonb),
  public.adm_item_set(text,numeric,boolean), public.adm_items()
  from public, anon, authenticated;
-- Qualquer jogador logado pode chamar, mas cada função recusa quem não está em admin_emails.
grant execute on function public.is_admin(),
  public.adm_me(), public.adm_overview(), public.adm_users(text,int,int), public.adm_user(uuid),
  public.adm_withdrawals(text,int), public.adm_kyc_list(text,int), public.adm_deposits(text,int), public.adm_matches(text,int),
  public.adm_log(int), public.adm_withdraw_paid(uuid,text), public.adm_withdraw_reject(uuid,text), public.adm_kyc_set(uuid,text,text),
  public.adm_match_resolve(uuid,jsonb), public.adm_adjust(uuid,numeric,text,boolean), public.adm_settings_set(jsonb),
  public.adm_item_set(text,numeric,boolean), public.adm_items()
  to authenticated;
