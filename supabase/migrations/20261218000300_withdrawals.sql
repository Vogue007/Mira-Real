-- Saques por Pix com verificação de conta (KYC).
-- O PeachPag não tem API de envio de Pix, então o pagamento é feito por um admin
-- (pelo banco ou pela carteira Peach) e registrado com admin_withdraw_paid.
-- O dinheiro do saque fica separado em hold:withdraw até ser pago ou devolvido.

alter table public.settings
  add column min_withdraw numeric(18,2) not null default 5,
  add column max_withdraw numeric(18,2) not null default 1000,
  add column key_cooldown_hours int not null default 24;   -- espera após trocar a chave Pix

create table public.kyc(
  user_id uuid primary key references auth.users on delete cascade,
  full_name text not null check (length(full_name) between 5 and 120),
  cpf text not null unique check (cpf ~ '^\d{11}$'),
  phone text not null check (phone ~ '^\+?\d{10,15}$'),
  birth_date date not null,
  email text not null,
  status text not null default 'submitted' check (status in ('submitted','approved','rejected')),
  note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table public.payout_keys(
  user_id uuid primary key references auth.users on delete cascade,
  key_type text not null check (key_type in ('cpf','email','phone','random')),
  pix_key text not null,
  changes int not null default 0,
  updated_at timestamptz not null default now()
);

create table public.withdrawals(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users,
  coins numeric(18,2) not null check (coins > 0),
  brl numeric(18,2) not null,
  fx_rate numeric(12,6) not null,
  key_type text not null,
  pix_key text not null,
  full_name text not null,
  cpf text not null,
  status text not null default 'requested' check (status in ('requested','paid','rejected','cancelled')),
  e2e text,            -- id da transação Pix (end-to-end) informado pelo admin
  note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index on public.withdrawals(status, created_at);
create index on public.withdrawals(user_id, created_at desc);

alter table public.kyc enable row level security;
alter table public.payout_keys enable row level security;
alter table public.withdrawals enable row level security;
create policy "minha verificação" on public.kyc for select using (user_id = auth.uid());
create policy "minha chave" on public.payout_keys for select using (user_id = auth.uid());
create policy "meus saques" on public.withdrawals for select using (user_id = auth.uid());

-- ---------------------------------------------------------------- validações
create function public.cpf_valid(p text) returns boolean language plpgsql immutable as $$
declare d int[]; s int; r int; i int;
begin
  if p !~ '^\d{11}$' or p ~ '^(\d)\1{10}$' then return false; end if;
  d := array(select substr(p,g,1)::int from generate_series(1,11) g);
  s := 0; for i in 1..9 loop s := s + d[i]*(11-i); end loop;
  r := (s*10) % 11; if r = 10 then r := 0; end if;
  if r <> d[10] then return false; end if;
  s := 0; for i in 1..10 loop s := s + d[i]*(12-i); end loop;
  r := (s*10) % 11; if r = 10 then r := 0; end if;
  return r = d[11];
end $$;

-- O login mais recente foi por código/link do e-mail nos últimos 10 minutos?
create function public.fresh_email_auth() returns boolean language sql stable as $$
  select exists(
    select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]'::jsonb)) a
    where a->>'method' in ('otp','magiclink','email/signup')
      and to_timestamp((a->>'timestamp')::bigint) > now() - interval '10 minutes')
$$;

-- Saldo que pode sair: tudo menos bônus e depósitos de teste (que nunca viram dinheiro).
create function public.withdrawable(p_user uuid) returns numeric language sql stable security definer set search_path = public as $$
  select greatest(0, bal('wallet:'||p_user)
    - coalesce((select sum(e.amount) from ledger_tx t join ledger_entries e on e.tx_id = t.id
                where t.kind = 'bonus' and t.user_id = p_user and e.account = 'wallet:'||p_user),0)
    - coalesce((select sum(coins) from deposits where user_id = p_user and test and status = 'paid'),0))
$$;
revoke all on function public.withdrawable(uuid) from public, anon, authenticated;

create function public.mask_key(t text, k text) returns text language sql immutable as $$
  select case
    when t = 'cpf' then '***.' || substr(k,4,3) || '.' || substr(k,7,3) || '-**'
    when t = 'email' then left(k,2) || '***' || substr(k, position('@' in k))
    when t = 'phone' then '(**) *****-' || right(k,4)
    else left(k,8) || '…' end
$$;

-- ---------------------------------------------------------------- funções do jogador
create function public.withdraw_info() returns jsonb language plpgsql stable security definer set search_path = public as $$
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
    'list', coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'coins',w.coins,'brl',w.brl,'status',w.status,'note',w.note,'at',w.created_at) order by w.created_at desc)
             from (select * from withdrawals where user_id = u order by created_at desc limit 10) w), '[]'::jsonb));
end $$;

create function public.kyc_submit(p_name text, p_cpf text, p_phone text, p_birth date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); k kyc; c text := regexp_replace(coalesce(p_cpf,''),'\D','','g');
        ph text := regexp_replace(coalesce(p_phone,''),'[^\d+]','','g'); nm text := btrim(regexp_replace(coalesce(p_name,''),'\s+',' ','g'));
        em text;
begin
  select * into k from kyc where user_id = u;
  if k.user_id is not null and k.status <> 'rejected' then raise exception 'sua conta já foi verificada; para mudar os dados, fale com o suporte'; end if;
  if nm !~ '\S+\s+\S+' then raise exception 'digite o nome completo, como no documento'; end if;
  if not cpf_valid(c) then raise exception 'CPF inválido'; end if;
  if ph !~ '^\+?\d{10,15}$' then raise exception 'telefone inválido (use DDD + número)'; end if;
  if p_birth is null or p_birth > current_date - interval '18 years' then raise exception 'é preciso ter 18 anos ou mais'; end if;
  if p_birth < date '1900-01-01' then raise exception 'data de nascimento inválida'; end if;
  if exists(select 1 from kyc where cpf = c and user_id <> u) then raise exception 'este CPF já está em outra conta'; end if;
  select email into em from auth.users where id = u;
  insert into kyc(user_id,full_name,cpf,phone,birth_date,email,status,note,created_at,reviewed_at)
    values(u,nm,c,ph,p_birth,em,'submitted',null,now(),null)
    on conflict(user_id) do update set full_name=excluded.full_name, cpf=excluded.cpf, phone=excluded.phone,
      birth_date=excluded.birth_date, email=excluded.email, status='submitted', note=null, created_at=now(), reviewed_at=null;
  return withdraw_info();
end $$;

-- Primeira chave: basta estar logado. Trocar: precisa de um código do e-mail nos últimos 10 minutos.
create function public.payout_key_set(p_type text, p_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); k kyc; pk payout_keys; v text := btrim(coalesce(p_key,''));
begin
  select * into k from kyc where user_id = u;
  if k is null or k.status = 'rejected' then raise exception 'verifique sua conta antes de cadastrar a chave Pix'; end if;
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
    else raise exception 'tipo de chave inválido';
  end case;
  insert into payout_keys(user_id,key_type,pix_key,changes,updated_at) values(u,p_type,v,0,now())
    on conflict(user_id) do update set key_type=excluded.key_type, pix_key=excluded.pix_key,
      changes=payout_keys.changes+1, updated_at=now();
  return withdraw_info();
end $$;

create function public.withdraw_request(p_coins numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); s settings; k kyc; pk payout_keys; c numeric := round(coalesce(p_coins,0),2);
        rate numeric; w uuid := gen_random_uuid();
begin
  select * into s from settings;
  if not s.real_money then raise exception 'saques estão desligados (moedas de teste)'; end if;
  select * into k from kyc where user_id = u;
  if k is null or k.status = 'rejected' then raise exception 'verifique sua conta antes de sacar'; end if;
  select * into pk from payout_keys where user_id = u;
  if pk is null then raise exception 'cadastre sua chave Pix antes de sacar'; end if;
  if pk.changes > 0 and pk.updated_at > now() - make_interval(hours => s.key_cooldown_hours) then
    raise exception 'por segurança, saques ficam liberados % h depois de trocar a chave Pix', s.key_cooldown_hours; end if;
  if c < s.min_withdraw or c > s.max_withdraw then raise exception 'o saque deve ficar entre % e % NC', s.min_withdraw, s.max_withdraw; end if;
  perform pg_advisory_xact_lock(hashtext('withdraw:'||u));
  if c > withdrawable(u) then raise exception 'saldo disponível para saque: % NC (bônus e moedas de teste não saem)', withdrawable(u); end if;
  select usd_brl into rate from fx_rates order by day desc limit 1;
  if rate is null then raise exception 'cotação indisponível, tente mais tarde'; end if;
  perform post_tx('withdraw','withdraw:'||w,u,null,jsonb_build_array(
    jsonb_build_object('a','wallet:'||u,'v',-c), jsonb_build_object('a','hold:withdraw','v',c)), jsonb_build_object('withdrawal',w));
  insert into withdrawals(id,user_id,coins,brl,fx_rate,key_type,pix_key,full_name,cpf)
    values(w,u,c,floor(c*rate*100)/100,rate,pk.key_type,pk.pix_key,k.full_name,k.cpf);
  return withdraw_info();
end $$;

create function public.withdraw_cancel(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); w withdrawals;
begin
  select * into w from withdrawals where id = p_id and user_id = u for update;
  if w is null or w.status <> 'requested' then raise exception 'este saque não pode mais ser cancelado'; end if;
  perform post_tx('withdraw_back','withdraw_back:'||w.id,u,null,jsonb_build_array(
    jsonb_build_object('a','hold:withdraw','v',-w.coins), jsonb_build_object('a','wallet:'||u,'v',w.coins)), jsonb_build_object('withdrawal',w.id));
  update withdrawals set status='cancelled', decided_at=now() where id = w.id;
  return withdraw_info();
end $$;

-- ---------------------------------------------------------------- admin (só pelo SQL Editor / service role)
create function public.admin_withdraw_paid(p_id uuid, p_e2e text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w withdrawals;
begin
  select * into w from withdrawals where id = p_id for update;
  if w is null or w.status <> 'requested' then raise exception 'saque não está pendente'; end if;
  perform post_tx('withdraw_paid','withdraw_paid:'||w.id,w.user_id,null,jsonb_build_array(
    jsonb_build_object('a','hold:withdraw','v',-w.coins), jsonb_build_object('a','ext:pix_out','v',w.coins)),
    jsonb_build_object('withdrawal',w.id,'brl',w.brl,'e2e',p_e2e));
  update withdrawals set status='paid', e2e=p_e2e, decided_at=now() where id = w.id;
  return jsonb_build_object('ok',true);
end $$;

create function public.admin_withdraw_reject(p_id uuid, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w withdrawals;
begin
  select * into w from withdrawals where id = p_id for update;
  if w is null or w.status <> 'requested' then raise exception 'saque não está pendente'; end if;
  perform post_tx('withdraw_back','withdraw_back:'||w.id,w.user_id,null,jsonb_build_array(
    jsonb_build_object('a','hold:withdraw','v',-w.coins), jsonb_build_object('a','wallet:'||w.user_id,'v',w.coins)), jsonb_build_object('withdrawal',w.id,'note',p_note));
  update withdrawals set status='rejected', note=p_note, decided_at=now() where id = w.id;
  return jsonb_build_object('ok',true);
end $$;

create function public.admin_kyc_set(p_user uuid, p_status text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  update kyc set status=p_status, note=p_note, reviewed_at=now() where user_id = p_user;
  if not found then raise exception 'verificação não encontrada'; end if;
  return jsonb_build_object('ok',true);
end $$;

-- Fila de saques para o admin pagar (SQL Editor: select * from public.withdraw_queue;)
create view public.withdraw_queue with (security_invoker = true) as
  select w.id, w.created_at, w.coins, w.brl, w.key_type, w.pix_key, w.full_name, w.cpf, k.status as kyc, k.birth_date, k.phone, k.email
  from withdrawals w join kyc k on k.user_id = w.user_id where w.status = 'requested' order by w.created_at;
revoke all on public.withdraw_queue from anon, authenticated;

revoke all on function public.withdraw_info(), public.kyc_submit(text,text,text,date), public.payout_key_set(text,text),
  public.withdraw_request(numeric), public.withdraw_cancel(uuid), public.admin_withdraw_paid(uuid,text),
  public.admin_withdraw_reject(uuid,text), public.admin_kyc_set(uuid,text,text) from public, anon;
grant execute on function public.withdraw_info(), public.kyc_submit(text,text,text,date), public.payout_key_set(text,text),
  public.withdraw_request(numeric), public.withdraw_cancel(uuid) to authenticated;
revoke all on function public.admin_withdraw_paid(uuid,text), public.admin_withdraw_reject(uuid,text), public.admin_kyc_set(uuid,text,text) from authenticated;
