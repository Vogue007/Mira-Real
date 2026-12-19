-- Convite com recompensa (Fase 2 do plano de crescimento).
-- Quem convida e quem entra ganham "moedas de jogo" na conta promo:<usuário>.
-- Essas moedas NÃO vão para a carteira: não podem ser sacadas nem apostadas, só gastas em munição e itens.
-- A recompensa só sai depois que o convidado termina a primeira partida online.

alter table public.settings
  add column if not exists ref_reward numeric(18,2) not null default 50,  -- moedas de jogo para cada um
  add column if not exists ref_max int not null default 20;               -- máximo de amigos premiados por pessoa

alter table public.profiles add column if not exists ref_code text unique;

create table if not exists public.referrals(
  referred uuid primary key references auth.users on delete cascade,
  referrer uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  rewarded_at timestamptz,
  check (referred <> referrer)
);
create index if not exists referrals_referrer on public.referrals(referrer);
alter table public.referrals enable row level security; -- sem políticas: só pelas funções abaixo

-- Código pessoal de convite (6 letras), criado na primeira vez.
create or replace function public.my_ref_code() returns text language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); c text; a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; i int;
begin
  select ref_code into c from profiles where id = u;
  if c is not null then return c; end if;
  if not exists(select 1 from profiles where id = u) then insert into profiles(id) values(u) on conflict do nothing; end if;
  loop
    c := ''; for i in 1..6 loop c := c || substr(a, 1 + floor(random() * length(a))::int, 1); end loop;
    begin
      update profiles set ref_code = c where id = u and ref_code is null;
      return (select ref_code from profiles where id = u);
    exception when unique_violation then -- código repetido: tenta outro
    end;
  end loop;
end $$;

-- O convidado registra quem o chamou. Só vale para conta nova (até 2 dias) e uma única vez.
create or replace function public.ref_claim(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); r uuid; born timestamptz;
begin
  select id into r from profiles where ref_code = upper(trim(coalesce(p_code,'')));
  if r is null then return jsonb_build_object('ok',false,'why','código inválido'); end if;
  if r = u then return jsonb_build_object('ok',false,'why','não dá para usar o próprio convite'); end if;
  select created_at into born from profiles where id = u;
  if born is not null and born < now() - interval '2 days' then return jsonb_build_object('ok',false,'why','só vale para contas novas'); end if;
  insert into referrals(referred, referrer) values(u, r) on conflict (referred) do nothing;
  return jsonb_build_object('ok', found);
end $$;

-- Chamada no fim de cada partida online. Paga a recompensa uma única vez, para os dois.
create or replace function public.ref_progress() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); rf referrals; s settings; n int;
begin
  select * into s from settings;
  select * into rf from referrals where referred = u and rewarded_at is null for update;
  if rf.referred is null or s.ref_reward <= 0 then return jsonb_build_object('rewarded',false); end if;
  update referrals set rewarded_at = now() where referred = u;
  perform post_tx('promo','ref:'||u, u, null, jsonb_build_array(
    jsonb_build_object('a','house:promo','v',-s.ref_reward), jsonb_build_object('a','promo:'||u,'v',s.ref_reward)),
    jsonb_build_object('why','convite','from',rf.referrer));
  select count(*) into n from referrals where referrer = rf.referrer and rewarded_at is not null and referred <> u;
  if n < s.ref_max then
    perform post_tx('promo','ref:'||u||':by', rf.referrer, null, jsonb_build_array(
      jsonb_build_object('a','house:promo','v',-s.ref_reward), jsonb_build_object('a','promo:'||rf.referrer,'v',s.ref_reward)),
      jsonb_build_object('why','convite','friend',u));
  end if;
  return jsonb_build_object('rewarded',true,'amount',s.ref_reward,'promo',bal('promo:'||u));
end $$;

-- Painel "Convide e ganhe".
create or replace function public.ref_info() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); s settings; c text := my_ref_code();
begin
  select * into s from settings;
  return jsonb_build_object('code', c, 'reward', s.ref_reward, 'max', s.ref_max,
    'joined', (select count(*) from referrals where referrer = u),
    'rewarded', (select count(*) from referrals where referrer = u and rewarded_at is not null),
    'promo', bal('promo:'||u),
    'invited_by', exists(select 1 from referrals where referred = u));
end $$;

-- Carteira mostra também as moedas de jogo.
create or replace function public.wallet() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := uid_or_fail(); s settings; p profiles;
begin
  select * into s from settings; select * into p from profiles where id = u;
  return jsonb_build_object('balance', bal('wallet:'||u), 'promo', bal('promo:'||u), 'real_money', s.real_money, 'rake', s.rake,
    'daily_ready', s.daily_bonus > 0 and not s.real_money and (p.last_daily is null or p.last_daily < current_date),
    'daily_bonus', s.daily_bonus, 'min_stake', s.min_stake, 'max_stake', s.max_stake,
    'min_deposit', s.min_deposit, 'max_deposit', s.max_deposit);
end $$;

-- Compras na partida usam primeiro as moedas de jogo, depois a carteira.
create or replace function public.buy_item(p_item text, p_key text, p_room text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); it items; fp numeric; fw numeric;
begin
  select * into it from items where code = p_item and active;
  if it is null then raise exception 'item inválido'; end if;
  if length(coalesce(p_key,'')) < 6 then raise exception 'chave inválida'; end if;
  fp := least(greatest(bal('promo:'||u),0), it.price); fw := it.price - fp;
  perform post_tx('buy','buy:'||u||':'||p_key,u,null,jsonb_build_array(
    jsonb_build_object('a','promo:'||u,'v',-fp), jsonb_build_object('a','wallet:'||u,'v',-fw), jsonb_build_object('a','house:shop','v',it.price)),
    jsonb_build_object('item',it.code,'name',it.name,'room',p_room,'promo',fp));
  return jsonb_build_object('ok',true,'item',it.code,'balance',bal('wallet:'||u),'promo',bal('promo:'||u));
end $$;

revoke all on function public.my_ref_code(), public.ref_claim(text), public.ref_progress(), public.ref_info() from public, anon;
grant execute on function public.my_ref_code(), public.ref_claim(text), public.ref_progress(), public.ref_info() to authenticated;
