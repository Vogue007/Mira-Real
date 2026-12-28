-- Desafio privado: meu time, convites e avisos no celular. Continua o 20261228020000_real_rooms.sql.
-- Nasce desligado, como o arquivo anterior.
-- Os convites vivem no servidor das salas, como as salas. O banco guarda o time, os silenciados e os aparelhos avisados.
begin;

-- Taxa própria das salas. Vazia = a mesma de settings.rake (regra atual).
alter table public.room_real_control add column rake numeric(5,4) check (rake between 0 and 0.5);

create table public.room_real_team(
  user_id uuid not null references auth.users on delete cascade,
  friend_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id), check (user_id <> friend_id)
);
create table public.room_real_mutes(
  user_id uuid not null references auth.users on delete cascade,
  muted_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, muted_id)
);
create table public.room_real_push(
  endpoint text primary key check (length(endpoint) <= 1000),
  user_id uuid not null references auth.users on delete cascade,
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  lang text not null default 'pt' check (lang in ('pt','en','es')),
  created_at timestamptz not null default now()
);
create index on public.room_real_push(user_id);
alter table public.room_real_team enable row level security;
alter table public.room_real_mutes enable row level security;
alter table public.room_real_push enable row level security;
revoke all on public.room_real_team, public.room_real_mutes, public.room_real_push from public, anon, authenticated;

create function public.room_real_rake() returns numeric language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select rake from room_real_control where id = 1), (select rake from settings where id = 1)) $$;

create function public.room_real_by_nick(p_nick text) returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select id from profiles where nick_key = nick_norm(p_nick) and nick is not null $$;

create function public.room_real_friends(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform room_real_guard();
  return jsonb_build_object(
    'team', coalesce((select jsonb_agg(p.nick order by t.created_at) from room_real_team t join profiles p on p.id = t.friend_id where t.user_id = p_user and p.nick is not null), '[]'),
    'muted', coalesce((select jsonb_agg(p.nick order by m.created_at) from room_real_mutes m join profiles p on p.id = m.muted_id where m.user_id = p_user and p.nick is not null), '[]'));
end $$;

create function public.room_real_friend_set(p_user uuid, p_nick text, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare f uuid;
begin
  perform room_real_guard();
  f := room_real_by_nick(p_nick);
  if f is null then raise exception 'sala: jogador não encontrado'; end if;
  if f = p_user then raise exception 'sala: é você'; end if;
  if p_on then
    perform 1 from profiles where id = p_user for update;
    if (select count(*) from room_real_team where user_id = p_user and friend_id <> f) >= 20 then raise exception 'sala: time completo'; end if;
    insert into room_real_team(user_id,friend_id) values(p_user,f) on conflict do nothing;
  else delete from room_real_team where user_id = p_user and friend_id = f; end if;
  return room_real_friends(p_user);
end $$;

create function public.room_real_mute_set(p_user uuid, p_nick text, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare f uuid;
begin
  perform room_real_guard();
  f := room_real_by_nick(p_nick);
  if f is null then raise exception 'sala: jogador não encontrado'; end if;
  if p_on then insert into room_real_mutes(user_id,muted_id) values(p_user,f) on conflict do nothing;
  else delete from room_real_mutes where user_id = p_user and muted_id = f; end if;
  return room_real_friends(p_user);
end $$;

-- Quem vai receber o convite. "muted" fica só no servidor das salas: quem convida não fica sabendo.
create function public.room_real_guest(p_from uuid, p_nick text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare f uuid;
begin
  perform room_real_guard();
  f := room_real_by_nick(p_nick);
  if f is null then raise exception 'sala: jogador não encontrado'; end if;
  if f = p_from then raise exception 'sala: é você'; end if;
  return jsonb_build_object('user', f, 'nick', (select nick from profiles where id = f),
    'muted', exists(select 1 from room_real_mutes where user_id = f and muted_id = p_from),
    'push', coalesce((select jsonb_agg(jsonb_build_object('endpoint', endpoint, 'keys', jsonb_build_object('p256dh', p256dh, 'auth', auth), 'lang', lang)) from room_real_push where user_id = f), '[]'));
end $$;

-- Um aparelho avisa só a última conta que entrou nele; no máximo 5 aparelhos por conta.
create function public.room_real_push_set(p_user uuid, p_endpoint text, p_p256dh text, p_auth text, p_lang text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform room_real_guard();
  insert into room_real_push(endpoint,user_id,p256dh,auth,lang) values(p_endpoint,p_user,p_p256dh,p_auth,case when p_lang in ('pt','en','es') then p_lang else 'pt' end)
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang, created_at = now();
  delete from room_real_push where user_id = p_user and endpoint not in (select endpoint from room_real_push where user_id = p_user order by created_at desc, endpoint limit 5);
end $$;
create function public.room_real_push_drop(p_endpoint text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin perform room_real_guard(); delete from room_real_push where endpoint = p_endpoint; end $$;

-- As duas funções abaixo são as de antes, só com a taxa vinda de room_real_rake().
create or replace function public.room_real_player(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c room_real_control; s settings;
begin
  perform room_real_guard();
  select * into c from room_real_control where id = 1; select * into s from settings where id = 1;
  return jsonb_build_object('nick', (select nick from profiles where id = p_user), 'balance', bal('wallet:'||p_user), 'blocked', room_real_blocked(p_user),
    'limits', jsonb_build_object('arena', c.enabled, 'camera', c.enabled and c.camera_enabled, 'min', greatest(1, s.min_stake), 'max', least(c.max_stake, s.max_stake),
      'camera_max', least(c.camera_max_stake, s.max_stake), 'rake', room_real_rake(), 'hold', c.hold_minutes));
end $$;

create or replace function public.room_real_join(p_server uuid, p_match uuid, p_code text, p_world text, p_slots int, p_stake numeric, p_user uuid, p_team int, p_seat uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m room_real_matches; s room_real_seats; c room_real_control; g settings; why text;
begin
  perform room_real_guard(p_server);
  if p_match is null or p_user is null or p_seat is null or p_team is null or p_stake is null or p_stake <> round(p_stake) then raise exception 'sala: entrada inválida'; end if;
  insert into room_real_matches(id,server,code,world,slots,stake,rake) values(p_match,p_server,left(p_code,8),p_world,p_slots,p_stake,room_real_rake()) on conflict (id) do nothing;
  select * into m from room_real_matches where id = p_match for update;
  if m.server <> p_server or m.world <> p_world or m.slots <> p_slots or m.stake <> p_stake then raise exception 'sala: entrada inválida'; end if;
  select * into s from room_real_seats where id = p_seat;
  if s.id is not null then
    if s.match_id <> p_match or s.user_id <> p_user then raise exception 'sala: entrada inválida'; end if;
    if s.state <> 'active' then raise exception 'sala: partida encerrada'; end if;
  else
    perform room_real_open(p_world);
    select * into c from room_real_control where id = 1; select * into g from settings where id = 1;
    if p_stake < greatest(1, g.min_stake) or p_stake > least(g.max_stake, case when p_world = 'camera' then c.camera_max_stake else c.max_stake end) then raise exception 'sala: valor fora do limite'; end if;
    if m.status <> 'open' then raise exception 'sala: partida encerrada'; end if;
    if (select count(*) from room_real_seats where match_id = p_match and state = 'active' and team = p_team) >= m.slots / 2 then raise exception 'sala: cheia'; end if;
    if exists(select 1 from room_real_seats where user_id = p_user and state = 'active') then
      raise exception 'sala: já está em um desafio'; end if;
    why := room_real_blocked(p_user);
    if why is not null then raise exception '%', case why when 'paused' then 'sala: conta em pausa' when 'country' then 'sala: país não liberado' else 'sala: verificação pendente' end; end if;
    if g.real_money then -- bônus não pode virar prêmio sacável de outra conta
      perform 1 from balances where account = 'wallet:'||p_user for update;
      if withdrawable(p_user) < p_stake then raise exception 'saldo insuficiente'; end if;
    end if;
    perform post_tx('stake','room:entry:'||p_seat,p_user,null,jsonb_build_array(
      jsonb_build_object('a','wallet:'||p_user,'v',-m.stake), jsonb_build_object('a','escrow:room:'||p_match,'v',m.stake)),
      jsonb_build_object('kind','room','world',m.world,'match',p_match,'code',m.code));
    insert into room_real_seats(id,match_id,user_id,team,stake) values(p_seat,p_match,p_user,p_team,m.stake);
  end if;
  return jsonb_build_object('balance', bal('wallet:'||p_user));
end $$;

-- Regra das partidas privadas (pedida em 27/12/2026): 20% só sobre o lucro de cada vencedor, sem contar a entrada dele, e entrada de até 1.000 NC, na Arena 3D e na câmera.
alter table public.room_real_control alter column max_stake set default 1000, alter column camera_max_stake set default 1000;
update public.room_real_control set max_stake = 1000, camera_max_stake = 1000 where id = 1;

-- Parte de cada vencedor: total recebido do pote, taxa sobre o lucro e o que fica com ele.
create function public.room_real_split(p_pot numeric, p_winners int, p_stake numeric, p_rake numeric, out gross numeric, out fee numeric, out net numeric)
language sql immutable set search_path = public, pg_temp as $$
  select g, f, g - f from (select g, round(greatest(g - p_stake, 0) * p_rake, 2) f from (select floor(p_pot / p_winners * 100) / 100 g) a) b $$;

-- No extrato do vencedor entram duas linhas: o valor cheio e a taxa de administração.
create or replace function public.room_real_pay(p_match uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m room_real_matches; pot numeric; part record; n int; legs jsonb := '[]'; s room_real_seats;
begin
  select * into m from room_real_matches where id = p_match for update;
  if m.id is null or m.status not in ('playing','held') or m.winner is null then raise exception 'sala: partida não pode ser paga'; end if;
  pot := bal('escrow:room:'||p_match);
  select count(*) into n from room_real_seats where match_id = p_match and state in ('active','held') and team = m.winner;
  if n = 0 or pot <> m.stake * m.slots then raise exception 'sala: cofre não fecha'; end if;
  select * into part from room_real_split(pot, n, m.stake, m.rake);
  for s in select * from room_real_seats where match_id = p_match and state in ('active','held') order by user_id loop
    if s.team = m.winner then legs := legs || jsonb_build_object('a','wallet:'||s.user_id,'v',part.gross) || jsonb_build_object('a','wallet:'||s.user_id,'v',-part.fee); end if;
    update room_real_seats set state = 'settled', payout = case when s.team = m.winner then part.net else 0 end where id = s.id;
  end loop;
  legs := legs || jsonb_build_object('a','escrow:room:'||p_match,'v',-pot) || jsonb_build_object('a','house:rake','v',pot - part.net * n);
  perform post_tx('prize','room:prize:'||p_match,null,null,legs,jsonb_build_object('kind','room','world',m.world,'match',p_match,'code',m.code,'fee',part.fee));
  update room_real_matches set status = 'settled', completed_at = now() where id = p_match;
  delete from room_real_photos where match_id = p_match;
end $$;

create or replace function public.room_real_mine() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail();
begin
  return coalesce((select jsonb_agg(x order by x->>'at' desc) from (select jsonb_build_object('match', m.id, 'code', m.code, 'at', coalesce(m.release_at, m.created_at), 'status', m.status,
      'won', s.team = m.winner, 'answer', s.answer, 'review', m.review or exists(select 1 from room_real_seats c where c.match_id = m.id and c.answer = 'contest'),
      'release_ms', greatest(0, floor(extract(epoch from m.release_at - now()) * 1000)), 'stake', m.stake, 'payout', s.payout,
      'prize', (room_real_split(m.stake * m.slots, m.slots / 2, m.stake, m.rake)).net, 'score', m.detail->'score') x
    from room_real_seats s join room_real_matches m on m.id = s.match_id
    where s.user_id = u and s.state <> 'left' and m.world = 'camera' and m.winner is not null and (m.status = 'held' or m.completed_at > now() - interval '7 days') order by m.created_at desc limit 10) q), '[]');
end $$;

revoke all on function public.room_real_split(numeric,int,numeric,numeric), public.room_real_rake(), public.room_real_by_nick(text), public.room_real_friends(uuid), public.room_real_friend_set(uuid,text,boolean), public.room_real_mute_set(uuid,text,boolean), public.room_real_guest(uuid,text), public.room_real_push_set(uuid,text,text,text,text), public.room_real_push_drop(text) from public, anon, authenticated;
-- anon pode chamar, mas room_real_guard recusa quem não manda a chave do servidor.
grant execute on function public.room_real_friends(uuid), public.room_real_friend_set(uuid,text,boolean), public.room_real_mute_set(uuid,text,boolean), public.room_real_guest(uuid,text), public.room_real_push_set(uuid,text,text,text,text), public.room_real_push_drop(text) to anon;
commit;
