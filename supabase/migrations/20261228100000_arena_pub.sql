-- Arenas públicas (Bronze 10, Elite 20, Lendária 50) com NC da carteira de verdade.
-- Regra: uma vida; quem elimina fica com o acumulado de quem caiu; empate divide por igual. Sem taxa na partida.
-- Nasce desligado (enabled e allow_real_money = false). Só o servidor das arenas chama, pelo cabeçalho x-arena-key.
-- Caminho do NC: wallet -> escrow:pubseat:<vaga> (na fila) -> escrow:pub:<partida> (no início) -> wallet (no fim) ou house:residue (sobra do empate).
begin;
create table public.arena_pub_control(
  id int primary key default 1 check (id = 1),
  enabled boolean not null default false,
  allow_real_money boolean not null default false,
  key_hash text, server uuid, beat_at timestamptz);
insert into public.arena_pub_control default values;

create table public.arena_pub_matches(
  id uuid primary key,
  entry numeric(18,2) not null check (entry in (10,20,50)),
  name text not null default '',
  players int not null check (players between 2 and 100),
  status text not null default 'open' check (status in ('open','settled','refunded','review')),
  reason text, rest numeric(18,2) not null default 0 check (rest >= 0),
  log jsonb,                             -- eliminações na ordem em que valeram: prova para contestação
  started_at timestamptz not null default now(), completed_at timestamptz);

create table public.arena_pub_seats(
  id uuid primary key,
  user_id uuid not null references auth.users,
  entry numeric(18,2) not null check (entry in (10,20,50)),
  match_id uuid references public.arena_pub_matches,
  state text not null check (state in ('held','playing','left','settled','refunded')),
  payout numeric(18,2) check (payout >= 0), kills int,
  created_at timestamptz not null default now(), ended_at timestamptz);
create unique index arena_pub_one_seat on public.arena_pub_seats(user_id) where state = 'held'; -- quem já caiu pode entrar em outra partida antes de a primeira acabar
create index on public.arena_pub_seats(match_id);
alter table public.arena_pub_control enable row level security;
alter table public.arena_pub_matches enable row level security;
alter table public.arena_pub_seats enable row level security;
revoke all on public.arena_pub_control, public.arena_pub_matches, public.arena_pub_seats from public, anon, authenticated;

-- Quem muda algo segura a linha de controle: um servidor novo só assume depois que o pedido em curso do anterior terminar.
create function public.arena_pub_guard(p_server uuid default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare c arena_pub_control; k text := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-arena-key';
begin
  if p_server is null then select * into c from arena_pub_control where id = 1; else select * into c from arena_pub_control where id = 1 for share; end if;
  if c.key_hash is null or k is null or encode(sha256(convert_to(k,'UTF8')),'hex') <> c.key_hash then raise exception 'arena: acesso negado'; end if;
  if p_server is not null and c.server is distinct from p_server then raise exception 'arena: servidor substituído'; end if;
end $$;

-- Devolve a entrada inteira de uma vaga que ainda não teve desfecho. Repetir não devolve de novo.
create function public.arena_pub_return(p_seat uuid, p_state text, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s arena_pub_seats;
begin
  select * into s from arena_pub_seats where id = p_seat for update;
  if s.id is null or s.state not in ('held','playing') then return; end if;
  perform post_tx('refund','arenapub:refund:'||s.id,s.user_id,null,jsonb_build_array(
    jsonb_build_object('a',case when s.state = 'held' then 'escrow:pubseat:'||s.id else 'escrow:pub:'||s.match_id end,'v',-s.entry),
    jsonb_build_object('a','wallet:'||s.user_id,'v',s.entry)), jsonb_build_object('kind','arena_pub','match',s.match_id,'seat',s.id,'reason',p_reason));
  update arena_pub_seats set state = p_state, payout = s.entry, ended_at = now() where id = s.id;
end $$;
create function public.arena_pub_give_back(p_match uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m arena_pub_matches; s record;
begin
  select * into m from arena_pub_matches where id = p_match for update;
  if m.id is null or m.status not in ('open','review') then return; end if;
  for s in select id from arena_pub_seats where match_id = p_match and state = 'playing' order by user_id loop perform arena_pub_return(s.id,'refunded',p_reason); end loop;
  if bal('escrow:pub:'||p_match) <> 0 then raise exception 'arena: cofre não fecha'; end if;
  update arena_pub_matches set status = 'refunded', reason = left(p_reason,60), completed_at = now() where id = p_match;
end $$;

-- Ao ligar: assume o serviço e recebe as vagas ainda abertas. O servidor decide, pelo diário dele, o que volta e o que é devolvido.
create function public.arena_pub_start(p_server uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform arena_pub_guard(); if p_server is null then raise exception 'arena: servidor inválido'; end if;
  update arena_pub_control set server = p_server, beat_at = now() where id = 1;
  return jsonb_build_object('real_money',(select real_money from settings where id = 1),'enabled',(select enabled from arena_pub_control where id = 1),
    'seats',coalesce((select jsonb_agg(jsonb_build_object('seat',s.id,'user',s.user_id,'entry',s.entry,'match',s.match_id,'state',s.state,'balance',bal('wallet:'||s.user_id))) from arena_pub_seats s
      left join arena_pub_matches m on m.id = s.match_id where s.state = 'held' or s.state = 'playing' and m.status = 'open'),'[]'));
end $$;
create function public.arena_pub_beat(p_server uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin perform arena_pub_guard(p_server); update arena_pub_control set beat_at = now() where id = 1; end $$;

create function public.arena_pub_player(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare why text;
begin
  perform arena_pub_guard();
  begin perform can_wager(p_user); exception when raise_exception then why := case when sqlerrm like '%pausa%' then 'paused' else 'kyc' end; end;
  if not arena_real_country_ok(p_user) then why := 'country'; end if;
  return jsonb_build_object('nick',(select nick from profiles where id = p_user),'balance',bal('wallet:'||p_user),'blocked',why);
end $$;

-- Entrou na fila: a entrada sai da carteira e espera no cofre da vaga. Repetir a mesma vaga não cobra de novo.
create function public.arena_pub_hold(p_server uuid, p_seat uuid, p_user uuid, p_entry numeric) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare s arena_pub_seats; c arena_pub_control;
begin
  perform arena_pub_guard(p_server); perform pg_advisory_xact_lock(hashtext('arenapub:'||p_user));
  select * into s from arena_pub_seats where id = p_seat;
  if s.id is not null then
    if s.user_id <> p_user or s.entry <> p_entry or s.state <> 'held' then raise exception 'arena: vaga encerrada'; end if;
    return jsonb_build_object('balance',bal('wallet:'||p_user));
  end if;
  select * into c from arena_pub_control where id = 1;
  if not c.enabled or (select real_money from settings where id = 1) and not c.allow_real_money then raise exception 'arena: modo desligado'; end if;
  if exists(select 1 from arena_pub_seats where user_id = p_user and state = 'held') then raise exception 'arena: já está em um desafio'; end if;
  if not arena_real_country_ok(p_user) then raise exception 'arena: país não liberado'; end if;
  begin perform can_wager(p_user); exception when raise_exception then
    raise exception '%', case when sqlerrm like '%pausa%' then 'arena: conta em pausa' else 'arena: verificação pendente' end; end;
  if (select real_money from settings where id = 1) then
    perform 1 from balances where account = 'wallet:'||p_user for update; -- ninguém gasta este saldo entre a conta e a cobrança
    if bal('wallet:'||p_user) >= p_entry and withdrawable(p_user) < p_entry then raise exception 'arena: saldo de bônus'; end if;
  end if;
  perform post_tx('stake','arenapub:hold:'||p_seat,p_user,null,jsonb_build_array(
    jsonb_build_object('a','wallet:'||p_user,'v',-p_entry), jsonb_build_object('a','escrow:pubseat:'||p_seat,'v',p_entry)),
    jsonb_build_object('kind','arena_pub','seat',p_seat,'entry',p_entry));
  insert into arena_pub_seats(id,user_id,entry,state) values(p_seat,p_user,p_entry,'held');
  return jsonb_build_object('balance',bal('wallet:'||p_user));
end $$;

-- Saiu da fila. Se a vaga nem chegou a existir, grava já encerrada: um pedido atrasado na rede não cobra depois.
create function public.arena_pub_release(p_server uuid, p_seat uuid, p_user uuid, p_entry numeric) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare s arena_pub_seats;
begin
  perform arena_pub_guard(p_server); perform pg_advisory_xact_lock(hashtext('arenapub:'||p_user));
  insert into arena_pub_seats(id,user_id,entry,state,ended_at) values(p_seat,p_user,p_entry,'refunded',now()) on conflict (id) do nothing;
  select * into s from arena_pub_seats where id = p_seat for update;
  if s.user_id <> p_user or s.state not in ('held','refunded') then raise exception 'arena: a partida já começou'; end if;
  if s.state = 'held' then perform arena_pub_return(p_seat,'refunded','fila'); end if;
  return jsonb_build_object('balance',bal('wallet:'||p_user));
end $$;

-- A partida começou: as entradas de todos vão juntas para o cofre dela. Ou entram todas, ou nenhuma.
create function public.arena_pub_begin(p_server uuid, p_match uuid, p_entry numeric, p_name text, p_seats uuid[]) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m arena_pub_matches; n int := cardinality(p_seats); legs jsonb;
begin
  perform arena_pub_guard(p_server); perform pg_advisory_xact_lock(hashtext('arenapub:match:'||p_match));
  select * into m from arena_pub_matches where id = p_match;
  if m.id is not null then if m.status = 'refunded' then raise exception 'arena: partida devolvida'; end if; return; end if;
  if n is null or n < 2 or n > 100 or (select count(distinct x) from unnest(p_seats) x) <> n then raise exception 'arena: lista inválida'; end if;
  perform 1 from arena_pub_seats where id = any(p_seats) order by id for update;
  if (select count(*) from arena_pub_seats where id = any(p_seats) and state = 'held' and entry = p_entry) <> n then raise exception 'arena: vaga encerrada'; end if;
  select jsonb_agg(jsonb_build_object('a','escrow:pubseat:'||x,'v',-p_entry)) || jsonb_build_array(jsonb_build_object('a','escrow:pub:'||p_match,'v',p_entry*n)) into legs from unnest(p_seats) x;
  perform post_tx('stake','arenapub:begin:'||p_match,null,null,legs,jsonb_build_object('kind','arena_pub','match',p_match,'players',n));
  insert into arena_pub_matches(id,entry,name,players) values(p_match,p_entry,left(coalesce(p_name,''),60),n);
  update arena_pub_seats set state = 'playing', match_id = p_match where id = any(p_seats);
end $$;

-- Sair vivo e sem eliminação devolve a entrada; quem confere isso é o servidor da partida.
create function public.arena_pub_leave(p_server uuid, p_match uuid, p_seat uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare s arena_pub_seats; m arena_pub_matches;
begin
  perform arena_pub_guard(p_server);
  select * into m from arena_pub_matches where id = p_match for update; select * into s from arena_pub_seats where id = p_seat and match_id = p_match;
  if s.id is null then raise exception 'arena: vaga encerrada'; end if;
  if s.state = 'playing' then if m.status <> 'open' then raise exception 'arena: partida encerrada'; end if; perform arena_pub_return(p_seat,'left','saida'); end if;
  return jsonb_build_object('balance',bal('wallet:'||s.user_id));
end $$;

-- Fim da partida. p_rows: [{seat, amount, kills}] de todos que não saíram antes. A soma com a sobra precisa ser exatamente o que está no cofre.
create function public.arena_pub_settle(p_server uuid, p_match uuid, p_rows jsonb, p_rest numeric, p_reason text, p_log jsonb default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m arena_pub_matches; r record; n int; pot numeric;
begin
  perform arena_pub_guard(p_server);
  select * into m from arena_pub_matches where id = p_match for update;
  if m.id is null then raise exception 'arena: partida não encontrada'; end if;
  if m.status in ('refunded','review') then raise exception 'arena: partida devolvida'; end if;
  if m.status = 'open' then
    pot := bal('escrow:pub:'||p_match); select count(*) into n from arena_pub_seats where match_id = p_match and state = 'playing';
    if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) <> n or p_rest is null or p_rest < 0 or p_rest >= greatest(n,1)
      or (select count(distinct s.id) from jsonb_array_elements(p_rows) x join arena_pub_seats s on s.id = (x->>'seat')::uuid and s.match_id = p_match and s.state = 'playing') <> n
      or exists(select 1 from jsonb_array_elements(p_rows) x where (x->>'amount') is null or (x->>'amount')::numeric < 0 or (x->>'amount')::numeric <> trunc((x->>'amount')::numeric))
      or (select coalesce(sum((x->>'amount')::numeric),0) from jsonb_array_elements(p_rows) x) + p_rest <> pot then raise exception 'arena: a soma não fecha'; end if;
    for r in select s.id, s.user_id, (x->>'amount')::numeric amount, (x->>'kills')::int kills from jsonb_array_elements(p_rows) x join arena_pub_seats s on s.id = (x->>'seat')::uuid order by s.user_id loop
      if r.amount > 0 then perform post_tx('prize','arenapub:prize:'||r.id,r.user_id,null,jsonb_build_array(
        jsonb_build_object('a','escrow:pub:'||p_match,'v',-r.amount), jsonb_build_object('a','wallet:'||r.user_id,'v',r.amount)),
        jsonb_build_object('kind','arena_pub','match',p_match,'seat',r.id,'entry',m.entry,'kills',r.kills,'fee',0)); end if;
      update arena_pub_seats set state = 'settled', payout = r.amount, kills = r.kills, ended_at = now() where id = r.id;
    end loop;
    if p_rest > 0 then perform post_tx('prize','arenapub:rest:'||p_match,null,null,jsonb_build_array(
      jsonb_build_object('a','escrow:pub:'||p_match,'v',-p_rest), jsonb_build_object('a','house:residue','v',p_rest)), jsonb_build_object('kind','arena_pub','match',p_match)); end if;
    if bal('escrow:pub:'||p_match) <> 0 then raise exception 'arena: cofre não fecha'; end if;
    update arena_pub_matches set status = 'settled', reason = left(p_reason,60), rest = p_rest, log = p_log, completed_at = now() where id = p_match;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('seat',s.id,'payout',s.payout,'balance',bal('wallet:'||s.user_id))) from arena_pub_seats s where s.match_id = p_match),'[]');
end $$;

-- Falha sem volta: cada um recebe a própria entrada, também quem já tinha caído.
create function public.arena_pub_cancel(p_server uuid, p_match uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform arena_pub_guard(p_server);
  if exists(select 1 from arena_pub_matches where id = p_match and status = 'settled') then raise exception 'arena: partida já paga'; end if;
  perform arena_pub_give_back(p_match, coalesce(p_reason,'cancelada'));
  return coalesce((select jsonb_agg(jsonb_build_object('seat',s.id,'payout',s.payout,'balance',bal('wallet:'||s.user_id))) from arena_pub_seats s where s.match_id = p_match),'[]');
end $$;
-- Resultado em dúvida: nada é pago até um administrador decidir.
create function public.arena_pub_review(p_server uuid, p_match uuid, p_reason text, p_log jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin perform arena_pub_guard(p_server); update arena_pub_matches set status = 'review', reason = left(p_reason,60), log = p_log where id = p_match and status = 'open'; end $$;

-- Servidor sumido há 20 min (a partida dele só volta em até 10): devolve filas e partidas abertas.
create function public.arena_pub_housekeeping() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record;
begin
  if (select beat_at from arena_pub_control where id = 1) >= now() - interval '20 minutes' then return; end if;
  for r in select id from arena_pub_seats where state = 'held' loop perform arena_pub_return(r.id,'refunded','servidor'); end loop;
  for r in select id from arena_pub_matches where status = 'open' loop perform arena_pub_give_back(r.id,'servidor'); end loop;
end $$;

-- Vazio = tudo fecha.
create function public.arena_pub_audit() returns table(problem text, ref text, expected numeric, found numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  select 'cofre da vaga', s.id::text, case when s.state = 'held' then s.entry else 0 end, bal('escrow:pubseat:'||s.id) from arena_pub_seats s where bal('escrow:pubseat:'||s.id) <> case when s.state = 'held' then s.entry else 0 end
  union all
  select 'cofre da partida', m.id::text, x.v, bal('escrow:pub:'||m.id) from arena_pub_matches m, lateral (select coalesce(sum(entry) filter (where state = 'playing'),0) v from arena_pub_seats s where s.match_id = m.id) x where bal('escrow:pub:'||m.id) <> x.v
  union all
  select 'entradas x pagamentos', m.id::text, m.entry * m.players, x.v + m.rest from arena_pub_matches m, lateral (select coalesce(sum(payout),0) v from arena_pub_seats s where s.match_id = m.id) x where m.status in ('settled','refunded') and m.entry * m.players <> x.v + m.rest
  union all
  select 'partida parada', m.id::text, 0, 1 from arena_pub_matches m where m.status = 'review' or m.status = 'open' and m.started_at < now() - interval '1 hour'
$$;
create function public.adm_arena_pub() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform admin_guard();
  return jsonb_build_object('control',(select to_jsonb(c) - 'key_hash' - 'id' from arena_pub_control c where id = 1),'residue',bal('house:residue'),
    'problems',coalesce((select jsonb_agg(to_jsonb(a)) from arena_pub_audit() a),'[]'),
    'matches',coalesce((select jsonb_agg(to_jsonb(x)) from (select id,entry,name,players,status,reason,rest,started_at,completed_at from arena_pub_matches order by started_at desc limit 50) x),'[]'));
end $$;
create function public.adm_arena_pub_set(p_enabled boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin perform admin_guard('arena_pub','arena_pub_control',jsonb_build_object('ligado',p_enabled)); if p_enabled is null then raise exception 'escolha ligar ou desligar'; end if; update arena_pub_control set enabled = p_enabled where id = 1; end $$;
create function public.adm_arena_pub_refund(p_match uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin perform admin_guard('arena_pub_devolver',p_match::text); if not exists(select 1 from arena_pub_matches where id = p_match and (status = 'review' or status = 'open' and started_at < now() - interval '1 hour')) then raise exception 'só uma partida em revisão ou parada há mais de uma hora pode ser devolvida'; end if; perform arena_pub_give_back(p_match,'admin'); end $$;

revoke all on function public.arena_pub_guard(uuid), public.arena_pub_return(uuid,text,text), public.arena_pub_give_back(uuid,text), public.arena_pub_start(uuid), public.arena_pub_beat(uuid), public.arena_pub_player(uuid),
  public.arena_pub_hold(uuid,uuid,uuid,numeric), public.arena_pub_release(uuid,uuid,uuid,numeric), public.arena_pub_begin(uuid,uuid,numeric,text,uuid[]), public.arena_pub_leave(uuid,uuid,uuid),
  public.arena_pub_settle(uuid,uuid,jsonb,numeric,text,jsonb), public.arena_pub_cancel(uuid,uuid,text), public.arena_pub_review(uuid,uuid,text,jsonb), public.arena_pub_housekeeping(), public.arena_pub_audit(),
  public.adm_arena_pub(), public.adm_arena_pub_set(boolean), public.adm_arena_pub_refund(uuid) from public, anon, authenticated;
grant execute on function public.arena_pub_start(uuid), public.arena_pub_beat(uuid), public.arena_pub_player(uuid), public.arena_pub_hold(uuid,uuid,uuid,numeric), public.arena_pub_release(uuid,uuid,uuid,numeric),
  public.arena_pub_begin(uuid,uuid,numeric,text,uuid[]), public.arena_pub_leave(uuid,uuid,uuid), public.arena_pub_settle(uuid,uuid,jsonb,numeric,text,jsonb), public.arena_pub_cancel(uuid,uuid,text), public.arena_pub_review(uuid,uuid,text,jsonb) to anon;
grant execute on function public.adm_arena_pub(), public.adm_arena_pub_set(boolean), public.adm_arena_pub_refund(uuid) to authenticated;
select cron.schedule('nh-arena-pub-housekeeping','* * * * *','select public.arena_pub_housekeeping()');
commit;
