-- Fase 4 do plano de crescimento: confiança para apostar.
--  * verificação 18+ aprovada antes da primeira aposta (com dinheiro real ligado);
--  * jogo responsável: limite de depósito por dia escolhido pelo jogador e pausa da conta (7, 30 ou 90 dias);
--  * linha do tempo do saque e total pago aos jogadores na semana;
--  * contestar o resultado de uma aposta em até 15 minutos, com clipe: o prêmio fica preso até o admin decidir;
--  * resultados suspeitos (precisão ou abates impossíveis) ficam fora do ranking.

alter table public.profiles
  add column if not exists dep_limit_day numeric(18,2) check (dep_limit_day is null or dep_limit_day > 0),
  add column if not exists dep_limit_set_at timestamptz,
  add column if not exists paused_until timestamptz;
alter table public.match_results add column if not exists flagged boolean not null default false;
alter table public.matches add column if not exists contested boolean not null default false;

create table if not exists public.contests(
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  note text not null,
  clip_path text,
  status text not null default 'open' check (status in ('open','kept','changed')),
  admin_note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique(match_id, user_id));
alter table public.contests enable row level security;

-- ---------------------------------------------------------------- 18+ e pausa antes de apostar
create or replace function public.can_wager(p_user uuid) returns void language plpgsql stable security definer set search_path = public as $$
declare s settings; p profiles;
begin
  select * into s from settings; select * into p from profiles where id = p_user;
  if p.paused_until is not null and p.paused_until > now() then
    raise exception 'sua conta está em pausa até %', to_char(p.paused_until at time zone 'America/Sao_Paulo','DD/MM/YYYY HH24:MI'); end if;
  if s.real_money and not exists(select 1 from kyc where user_id = p_user and status = 'approved') then
    raise exception 'apostas exigem a verificação 18+ aprovada: abra a carteira e verifique sua conta'; end if;
end $$;
revoke all on function public.can_wager(uuid) from public, anon, authenticated;

create or replace function public.wager_pay(p_match uuid, p_user uuid, p_nick text) returns void
language plpgsql security definer set search_path = public as $$
declare mt matches; n int;
begin
  perform can_wager(p_user);
  select * into mt from matches where id = p_match for update;
  if mt is null or mt.status <> 'open' then raise exception 'esta aposta não está mais aberta'; end if;
  if exists(select 1 from match_players where match_id = p_match and user_id = p_user) then return; end if;
  select count(*) into n from match_players where match_id = p_match;
  if n >= mt.slots then raise exception 'aposta completa'; end if;
  perform post_tx('stake','stake:'||p_match||':'||p_user||':'||gen_random_uuid(),p_user,p_match,jsonb_build_array(
    jsonb_build_object('a','wallet:'||p_user,'v',-mt.stake), jsonb_build_object('a','escrow:'||p_match,'v',mt.stake)),
    jsonb_build_object('code',mt.code,'kind',mt.kind));
  insert into match_players(match_id,user_id,nick,paid) values(p_match,p_user,left(p_nick,12),mt.stake);
end $$;

-- ---------------------------------------------------------------- jogo responsável
create or replace function public.dep_today(p_user uuid) returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(coins),0) from deposits where user_id = p_user and status in ('pending','paid')
    and created_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo' $$;
revoke all on function public.dep_today(uuid) from public, anon, authenticated;

create or replace function public.rg_info() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := uid_or_fail(); p profiles;
begin
  select * into p from profiles where id = u;
  return jsonb_build_object('limit', p.dep_limit_day, 'today', dep_today(u),
    'paused_until', case when p.paused_until > now() then p.paused_until end,
    'raise_at', case when p.dep_limit_set_at is not null then p.dep_limit_set_at + interval '24 hours' end);
end $$;

-- Baixar o limite vale na hora; subir ou tirar só depois de 24 h do último ajuste.
create or replace function public.rg_set_limit(p_limit numeric) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); p profiles; v numeric := case when p_limit is null or p_limit <= 0 then null else round(p_limit,2) end;
begin
  select * into p from profiles where id = u for update;
  if p.dep_limit_day is not null and (v is null or v > p.dep_limit_day) and p.dep_limit_set_at > now() - interval '24 hours' then
    raise exception 'para aumentar ou tirar o limite, espere 24 h desde o último ajuste'; end if;
  update profiles set dep_limit_day = v, dep_limit_set_at = now() where id = u;
  return rg_info();
end $$;

-- Pausa não pode ser desfeita antes do fim.
create or replace function public.rg_pause(p_days int) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail();
begin
  if p_days not in (7,30,90) then raise exception 'escolha 7, 30 ou 90 dias'; end if;
  update profiles set paused_until = greatest(coalesce(paused_until, now()), now() + make_interval(days => p_days)) where id = u;
  return rg_info();
end $$;

-- Trava no banco: vale para Pix, cartão e USDT.
create or replace function public.deposit_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare p profiles;
begin
  select * into p from profiles where id = new.user_id;
  if p.paused_until is not null and p.paused_until > now() then raise exception 'conta em pausa: depósitos bloqueados'; end if;
  if p.dep_limit_day is not null and dep_today(new.user_id) + new.coins > p.dep_limit_day then
    raise exception 'limite diário de depósito: % NC (já usou % NC hoje)', p.dep_limit_day, dep_today(new.user_id); end if;
  return new;
end $$;
drop trigger if exists deposits_guard on public.deposits;
create trigger deposits_guard before insert on public.deposits for each row execute function public.deposit_guard();

-- ---------------------------------------------------------------- saques: linha do tempo e total pago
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
             'decided_at',w.decided_at,'e2e',case when w.e2e is not null then left(w.e2e,6)||'…'||right(w.e2e,4) end,'kyc_ok',k.status = 'approved') order by w.created_at desc)
             from (select * from withdrawals where user_id = u order by created_at desc limit 10) w), '[]'::jsonb));
end $$;

-- Total pago aos jogadores nos últimos 7 dias (aparece no menu). Público.
create or replace function public.paid_week() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('brl', coalesce(sum(brl),0), 'count', count(*),
    'avg_hours', round(coalesce(avg(extract(epoch from decided_at - created_at)) / 3600, 0)::numeric, 1))
  from withdrawals where status = 'paid' and decided_at > now() - interval '7 days' $$;
grant execute on function public.paid_week() to anon, authenticated;

-- ---------------------------------------------------------------- contestar resultado
-- Prêmio de partida contestada não sai no saque até o admin decidir.
create or replace function public.withdrawable(p_user uuid) returns numeric language sql stable security definer set search_path = public as $$
  select greatest(0, bal('wallet:'||p_user)
    - coalesce((select sum(e.amount) from ledger_tx t join ledger_entries e on e.tx_id = t.id
                where t.kind = 'bonus' and t.user_id = p_user and e.account = 'wallet:'||p_user),0)
    - coalesce((select sum(coins) from deposits where user_id = p_user and test and status = 'paid'),0)
    - coalesce((select sum(mp.payout) from match_players mp join matches m on m.id = mp.match_id
                where mp.user_id = p_user and mp.payout > 0 and m.contested
                  and exists(select 1 from contests c where c.match_id = m.id and c.status = 'open')),0))
$$;
revoke all on function public.withdrawable(uuid) from public, anon, authenticated;

create or replace function public.wager_contest(p_match uuid, p_note text, p_clip text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); mt matches;
begin
  select * into mt from matches where id = p_match for update;
  if mt.id is null or not exists(select 1 from match_players where match_id = p_match and user_id = u) then raise exception 'você não está nesta aposta'; end if;
  if mt.status not in ('locked','disputed','settled') then raise exception 'esta aposta não pode ser contestada'; end if;
  if mt.status = 'settled' and mt.settled_at < now() - interval '15 minutes' then raise exception 'o prazo para contestar (15 min) já passou'; end if;
  if length(trim(coalesce(p_note,''))) < 5 then raise exception 'conte em poucas palavras o que aconteceu'; end if;
  if p_clip is not null and p_clip not like u::text || '/%' then raise exception 'clipe inválido'; end if;
  insert into contests(match_id,user_id,note,clip_path) values(p_match,u,left(trim(p_note),500),p_clip)
    on conflict (match_id,user_id) do update set note = excluded.note, clip_path = coalesce(excluded.clip_path, contests.clip_path), status = 'open';
  update matches set contested = true where id = p_match;
  if mt.status = 'locked' then update matches set status = 'disputed' where id = p_match; end if;
  return jsonb_build_object('ok',true);
end $$;

create or replace function public.adm_contests(p_status text default 'open') returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'match',c.match_id,'code',m.code,'kind',m.kind,'stake',m.stake,'match_status',m.status,
    'user',c.user_id,'nick',(select nick from profiles where id = c.user_id),'email',(select email from auth.users where id = c.user_id),
    'note',c.note,'clip',c.clip_path,'status',c.status,'admin_note',c.admin_note,'at',c.created_at,
    'players',(select jsonb_agg(jsonb_build_object('nick',mp.nick,'payout',mp.payout,'team',mp.team)) from match_players mp where mp.match_id = m.id))
    order by c.created_at desc) from contests c join matches m on m.id = c.match_id where p_status = 'all' or c.status = p_status), '[]');
end $$;

-- kept = resultado mantido (libera o prêmio). changed = o admin corrigiu (com Ajuste de saldo ou resolvendo a partida em disputa).
create or replace function public.adm_contest_decide(p_id uuid, p_status text, p_note text) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard('contest_'||p_status, p_id::text, jsonb_build_object('note',p_note));
  if p_status not in ('kept','changed') then raise exception 'decisão inválida'; end if;
  update contests set status = p_status, admin_note = left(p_note,500), decided_at = now() where id = p_id and status = 'open';
  if not found then raise exception 'contestação já decidida'; end if;
  return jsonb_build_object('ok',true);
end $$;

-- ---------------------------------------------------------------- anti-trapaça no ranking
create or replace function public.flag_result() returns trigger language plpgsql as $$
begin
  new.flagged := (new.shots >= 30 and new.hits > new.shots * 0.95) or new.hits > new.shots or new.kills > 15
    or (select count(*) from match_results where user_id = new.user_id and at > now() - interval '10 minutes') >= 6;
  if new.flagged then new.pts := 0; end if;
  return new;
end $$;
drop trigger if exists match_results_flag on public.match_results;
create trigger match_results_flag before insert on public.match_results for each row execute function public.flag_result();

revoke all on function public.rg_info(), public.rg_set_limit(numeric), public.rg_pause(int), public.wager_contest(uuid,text,text),
  public.adm_contests(text), public.adm_contest_decide(uuid,text,text) from public, anon;
grant execute on function public.rg_info(), public.rg_set_limit(numeric), public.rg_pause(int), public.wager_contest(uuid,text,text),
  public.adm_contests(text), public.adm_contest_decide(uuid,text,text) to authenticated;
