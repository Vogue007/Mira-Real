-- Saques em USDT TRC20 pela CoinPayments: o jogador pode cadastrar um endereço TRC20 como chave de saque.
alter table public.payout_keys drop constraint if exists payout_keys_key_type_check;
alter table public.payout_keys add constraint payout_keys_key_type_check check (key_type in ('cpf','email','phone','random','usdt_trc20'));
alter table public.withdrawals add column if not exists provider_ref text;   -- id do saque na CoinPayments
create unique index if not exists withdrawals_provider_ref on public.withdrawals(provider_ref) where provider_ref is not null;

create or replace function public.mask_key(t text, k text) returns text language sql immutable as $$
  select case
    when t = 'cpf' then '***.' || substr(k,4,3) || '.' || substr(k,7,3) || '-**'
    when t = 'email' then left(k,2) || '***' || substr(k, position('@' in k))
    when t = 'phone' then '(**) *****-' || right(k,4)
    when t = 'usdt_trc20' then left(k,5) || '…' || right(k,5)
    else left(k,8) || '…' end
$$;

create or replace function public.payout_key_set(p_type text, p_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); k kyc; pk payout_keys; v text := btrim(coalesce(p_key,''));
begin
  select * into k from kyc where user_id = u;
  if k is null or k.status = 'rejected' then raise exception 'verifique sua conta antes de cadastrar a chave de saque'; end if;
  select * into pk from payout_keys where user_id = u;
  if pk.user_id is not null and not fresh_email_auth() then raise exception 'confirme o código enviado ao seu e-mail para trocar a chave'; end if;
  case p_type
    when 'cpf' then v := regexp_replace(v,'\D','','g');
      if v <> k.cpf then raise exception 'a chave CPF precisa ser o CPF do titular da conta'; end if;
    when 'email' then v := lower(v);
      if v !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'e-mail inválido'; end if;
    when 'phone' then v := regexp_replace(v,'\D','','g');
      if v ~ '^\d{10,11}$' then v := '55'||v; end if;
      if v !~ '^55\d{10,11}$' then raise exception 'telefone inválido (DDD + número)'; end if;
      v := '+'||v;
    when 'random' then v := lower(v);
      if v !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'chave aleatória inválida'; end if;
    when 'usdt_trc20' then
      if v !~ '^T[1-9A-HJ-NP-Za-km-z]{33}$' then raise exception 'endereço USDT TRC20 inválido (começa com T e tem 34 caracteres)'; end if;
    else raise exception 'tipo de chave inválido';
  end case;
  insert into payout_keys(user_id,key_type,pix_key,changes,updated_at) values(u,p_type,v,0,now())
    on conflict(user_id) do update set key_type=excluded.key_type, pix_key=excluded.pix_key,
      changes=payout_keys.changes+1, updated_at=now();
  return withdraw_info();
end $$;

create or replace function public.adm_withdrawals(p_status text default 'requested', p_limit int default 100)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(x order by case when p_status = 'requested' then x.created_at end asc, x.created_at desc) from (
    select w.id, w.user_id, w.created_at, w.decided_at, w.coins, w.brl, w.fx_rate, w.key_type, w.pix_key, w.full_name, w.cpf,
      w.status, w.e2e, w.note, w.provider_ref, u.email, k.status as kyc, k.birth_date, k.phone,
      (select coalesce(sum(coins),0) from deposits d where d.user_id = w.user_id and d.status = 'paid' and not d.test) as deposited,
      (select coalesce(sum(coins),0) from withdrawals w2 where w2.user_id = w.user_id and w2.status = 'paid') as withdrawn,
      (select count(*) from withdrawals w3 where w3.cpf = w.cpf and w3.user_id <> w.user_id) as cpf_other
    from withdrawals w join auth.users u on u.id = w.user_id left join kyc k on k.user_id = w.user_id
    where p_status is null or p_status = 'all' or w.status = p_status
    order by w.created_at desc limit least(greatest(p_limit,1),500)) x),'[]');
end $$;

create or replace function public.withdraw_info() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := uid_or_fail(); s settings; k kyc; pk payout_keys; rate numeric;
begin
  select * into s from settings; select * into k from kyc where user_id = u; select * into pk from payout_keys where user_id = u;
  select usd_brl into rate from fx_rates order by day desc limit 1;
  return jsonb_build_object(
    'real_money', s.real_money, 'min', s.min_withdraw, 'max', s.max_withdraw, 'rate', rate,
    'withdrawable', withdrawable(u), 'balance', bal('wallet:'||u),
    'kyc', case when k is null then null else jsonb_build_object('status', k.status, 'name', k.full_name,
           'cpf', '***.' || substr(k.cpf,4,3) || '.' || substr(k.cpf,7,3) || '-**', 'note', k.note) end,
    'key', case when pk is null then null else jsonb_build_object('type', pk.key_type, 'masked', mask_key(pk.key_type, pk.pix_key),
           'ready_at', pk.updated_at + make_interval(hours => case when pk.changes > 0 then s.key_cooldown_hours else 0 end)) end,
    'list', coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'coins',w.coins,'brl',w.brl,'status',w.status,'note',w.note,'at',w.created_at,
             'decided_at',w.decided_at,'e2e',case when w.e2e is not null then left(w.e2e,6)||'…'||right(w.e2e,4) end,'kyc_ok',k.status = 'approved','key_type',w.key_type) order by w.created_at desc)
             from (select * from withdrawals where user_id = u order by created_at desc limit 10) w), '[]'::jsonb));
end $$;
