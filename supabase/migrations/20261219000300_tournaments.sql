-- Torneios com prêmio fixo pago pela NEEWHONOR (Fase 3). Ninguém aposta: a inscrição é grátis.
-- O admin cria o torneio, fecha as inscrições (sorteia a chave), marca quem venceu cada partida
-- e o campeão recebe o prêmio na carteira. Para receber é preciso ter a verificação 18+ aprovada.

create table if not exists public.tournaments(
  id uuid primary key default gen_random_uuid(),
  name text not null,
  starts_at timestamptz not null,
  slots int not null default 16 check (slots in (4,8,16,32)),
  prize numeric(18,2) not null default 0 check (prize >= 0),
  rules text,
  status text not null default 'open' check (status in ('open','running','done','cancelled')),
  winner uuid references auth.users,
  created_at timestamptz not null default now()
);
create table if not exists public.tournament_entries(
  tid uuid not null references public.tournaments on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  nick text, at timestamptz not null default now(),
  primary key(tid, user_id));
create table if not exists public.tournament_matches(
  tid uuid not null references public.tournaments on delete cascade,
  round int not null, slot int not null,
  a uuid references auth.users, b uuid references auth.users, winner uuid references auth.users,
  primary key(tid, round, slot));
alter table public.tournaments enable row level security;
alter table public.tournament_entries enable row level security;
alter table public.tournament_matches enable row level security;

create or replace function public.tourn_view(p_t public.tournaments, p_user uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id',p_t.id,'name',p_t.name,'starts_at',p_t.starts_at,'slots',p_t.slots,'prize',p_t.prize,'rules',p_t.rules,'status',p_t.status,
    'winner',(select nick from profiles where id = p_t.winner),
    'entries',(select count(*) from tournament_entries e where e.tid = p_t.id),
    'joined', exists(select 1 from tournament_entries e where e.tid = p_t.id and e.user_id = p_user),
    'matches', coalesce((select jsonb_agg(jsonb_build_object('round',m.round,'slot',m.slot,
        'a',(select nick from profiles where id = m.a),'b',(select nick from profiles where id = m.b),
        'winner',case when m.winner is null then null when m.winner = m.a then 'a' else 'b' end,
        'mine', p_user in (m.a, m.b)) order by m.round, m.slot) from tournament_matches m where m.tid = p_t.id),'[]')) $$;
revoke all on function public.tourn_view(public.tournaments, uuid) from public, anon, authenticated;

-- Torneios abertos, em andamento e os 3 últimos encerrados.
create or replace function public.tourn_list() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(tourn_view(t, auth.uid()) order by t.starts_at), '[]') from (
    select * from tournaments where status in ('open','running')
    union all (select * from tournaments where status = 'done' order by starts_at desc limit 3)) t $$;

create or replace function public.tourn_join(p_tid uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); t tournaments; n int;
begin
  select * into t from tournaments where id = p_tid for update;
  if t.id is null or t.status <> 'open' then raise exception 'inscrições fechadas'; end if;
  select count(*) into n from tournament_entries where tid = p_tid;
  if n >= t.slots then raise exception 'torneio lotado'; end if;
  insert into tournament_entries(tid,user_id,nick) values(p_tid,u,(select nick from profiles where id = u)) on conflict do nothing;
  return tourn_view(t, u);
end $$;

create or replace function public.tourn_leave(p_tid uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); t tournaments;
begin
  select * into t from tournaments where id = p_tid;
  if t.status <> 'open' then raise exception 'o torneio já começou'; end if;
  delete from tournament_entries where tid = p_tid and user_id = u;
  return tourn_view(t, u);
end $$;

-- ---------------------------------------------------------------- admin
create or replace function public.adm_tourn_list() returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(tourn_view(t, null) || jsonb_build_object('players',
    (select coalesce(jsonb_agg(jsonb_build_object('uid',e.user_id,'nick',e.nick,'email',(select email from auth.users where id = e.user_id),
       'kyc',(select status from kyc where user_id = e.user_id)) order by e.at),'[]') from tournament_entries e where e.tid = t.id),
    'match_ids',(select coalesce(jsonb_agg(jsonb_build_object('round',m.round,'slot',m.slot,'a',m.a,'b',m.b,'winner',m.winner) order by m.round,m.slot),'[]') from tournament_matches m where m.tid = t.id))
    order by t.starts_at desc) from tournaments t), '[]');
end $$;

create or replace function public.adm_tourn_create(p_name text, p_starts timestamptz, p_slots int, p_prize numeric, p_rules text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare id uuid;
begin
  perform admin_guard('tourn_create', p_name, jsonb_build_object('prize',p_prize,'slots',p_slots));
  insert into tournaments(name,starts_at,slots,prize,rules) values(left(p_name,60),p_starts,p_slots,p_prize,left(p_rules,600)) returning tournaments.id into id;
  return jsonb_build_object('id',id);
end $$;

-- Fecha as inscrições e sorteia a primeira rodada. Vaga sem jogador = passa direto.
create or replace function public.adm_tourn_start(p_tid uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare t tournaments; ps uuid[]; size int := 2; i int; r int; n int;
begin
  perform admin_guard('tourn_start', p_tid::text);
  select * into t from tournaments where id = p_tid for update;
  if t.status <> 'open' then raise exception 'torneio não está aberto'; end if;
  select array_agg(user_id order by random()) into ps from tournament_entries where tid = p_tid;
  n := coalesce(array_length(ps,1),0);
  if n < 2 then raise exception 'precisa de pelo menos 2 inscritos'; end if;
  while size < n loop size := size * 2; end loop;
  for i in 0..size/2-1 loop insert into tournament_matches(tid,round,slot,a,b) values(p_tid,1,i,ps[i+1],ps[size/2+i+1]); end loop; -- vagas vazias só no lado b
  r := size/2; i := 2; while r > 1 loop
    for n in 0..r/2-1 loop insert into tournament_matches(tid,round,slot) values(p_tid,i,n); end loop; r := r/2; i := i + 1; end loop;
  update tournaments set status = 'running' where id = p_tid;
  -- quem ficou sem adversário avança sozinho
  for r, i in select m.round, m.slot from tournament_matches m where m.tid = p_tid and m.round = 1 and (m.a is null or m.b is null) loop
    perform tourn_advance(p_tid, r, i, (select coalesce(a,b) from tournament_matches where tid = p_tid and round = r and slot = i));
  end loop;
  return jsonb_build_object('ok',true);
end $$;

create or replace function public.tourn_advance(p_tid uuid, p_round int, p_slot int, p_winner uuid) returns void
language plpgsql security definer set search_path = public as $$
declare last int;
begin
  update tournament_matches set winner = p_winner where tid = p_tid and round = p_round and slot = p_slot;
  select max(round) into last from tournament_matches where tid = p_tid;
  if p_round = last then update tournaments set winner = p_winner where id = p_tid; return; end if;
  if p_winner is null then return; end if;
  if p_slot % 2 = 0 then update tournament_matches set a = p_winner where tid = p_tid and round = p_round + 1 and slot = p_slot / 2;
  else update tournament_matches set b = p_winner where tid = p_tid and round = p_round + 1 and slot = p_slot / 2; end if;
end $$;
revoke all on function public.tourn_advance(uuid,int,int,uuid) from public, anon, authenticated;

create or replace function public.adm_tourn_result(p_tid uuid, p_round int, p_slot int, p_side text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m tournament_matches; w uuid;
begin
  perform admin_guard('tourn_result', p_tid::text, jsonb_build_object('round',p_round,'slot',p_slot,'side',p_side));
  select * into m from tournament_matches where tid = p_tid and round = p_round and slot = p_slot for update;
  if m.tid is null then raise exception 'partida não encontrada'; end if;
  if m.a is null or m.b is null then raise exception 'a partida ainda não tem os dois jogadores'; end if;
  if exists(select 1 from tournament_matches x where x.tid = p_tid and x.round = p_round + 1 and x.slot = p_slot / 2 and x.winner is not null)
    then raise exception 'a próxima rodada já tem resultado'; end if;
  w := case p_side when 'a' then m.a when 'b' then m.b else null end;
  if w is null then raise exception 'escolha a ou b'; end if;
  perform tourn_advance(p_tid, p_round, p_slot, w);
  return jsonb_build_object('ok',true);
end $$;

-- Paga o prêmio ao campeão (precisa da verificação 18+ aprovada) e encerra.
create or replace function public.adm_tourn_pay(p_tid uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare t tournaments;
begin
  perform admin_guard('tourn_pay', p_tid::text);
  select * into t from tournaments where id = p_tid for update;
  if t.status <> 'running' or t.winner is null then raise exception 'o torneio ainda não tem campeão'; end if;
  if not exists(select 1 from kyc where user_id = t.winner and status = 'approved') then raise exception 'o campeão precisa ter a verificação 18+ aprovada antes de receber'; end if;
  if t.prize > 0 then
    perform post_tx('prize','tourn:'||t.id, t.winner, null, jsonb_build_array(
      jsonb_build_object('a','house:prizes','v',-t.prize), jsonb_build_object('a','wallet:'||t.winner,'v',t.prize)),
      jsonb_build_object('why','torneio','name',t.name));
  end if;
  update tournaments set status = 'done' where id = p_tid;
  return jsonb_build_object('ok',true);
end $$;

create or replace function public.adm_tourn_cancel(p_tid uuid) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard('tourn_cancel', p_tid::text);
  update tournaments set status = 'cancelled' where id = p_tid and status in ('open','running');
  return jsonb_build_object('ok',true);
end $$;

revoke all on function public.tourn_list(), public.tourn_join(uuid), public.tourn_leave(uuid),
  public.adm_tourn_list(), public.adm_tourn_create(text,timestamptz,int,numeric,text), public.adm_tourn_start(uuid),
  public.adm_tourn_result(uuid,int,int,text), public.adm_tourn_pay(uuid), public.adm_tourn_cancel(uuid) from public, anon;
grant execute on function public.tourn_list(), public.tourn_join(uuid), public.tourn_leave(uuid),
  public.adm_tourn_list(), public.adm_tourn_create(text,timestamptz,int,numeric,text), public.adm_tourn_start(uuid),
  public.adm_tourn_result(uuid,int,int,text), public.adm_tourn_pay(uuid), public.adm_tourn_cancel(uuid) to authenticated;
