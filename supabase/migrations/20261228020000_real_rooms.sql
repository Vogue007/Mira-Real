-- Desafio modo Real nas salas privadas (Arena 3D e câmera), com NC da carteira que já existe.
-- Nasce desligado: quem liga é o dono, pela trava allow_real_money. O que falta para a produção está em 20261228020200_real_rooms_production.sql.
--
-- Quem decide a partida é o servidor das salas, que se identifica pelo cabeçalho x-arena-key. O banco guarda
-- só o hash da chave. Travas que nascem fechadas: enabled, camera_enabled e allow_real_money.
-- Na Arena 3D o prêmio sai na hora. Na câmera o servidor não vê o mundo real: o prêmio fica guardado,
-- quem perdeu pode confirmar ou contestar, e as fotos dos acertos servem de prova para a equipe decidir.
begin;

create table public.room_real_control(
  id int primary key default 1 check (id = 1),
  enabled boolean not null default false,
  camera_enabled boolean not null default false,
  allow_real_money boolean not null default false,
  max_stake numeric(18,2) not null default 50 check (max_stake > 0),        -- por jogador, na Arena 3D
  camera_max_stake numeric(18,2) not null default 10 check (camera_max_stake > 0),
  hold_minutes int not null default 15 check (hold_minutes between 1 and 1440),
  key_hash text,
  server uuid,
  beat_at timestamptz
);
insert into public.room_real_control default values;

create table public.room_real_matches(
  id uuid primary key,
  server uuid not null,
  code text not null,
  world text not null check (world in ('arena','camera')),
  slots int not null check (slots in (2,4,6,8,10)),
  stake numeric(18,2) not null check (stake > 0),
  rake numeric(5,4) not null check (rake between 0 and 0.5),
  status text not null default 'open' check (status in ('open','playing','held','settled','refunded')),
  winner int check (winner in (0,1)),
  reason text,
  detail jsonb not null default '{}',     -- placar, rodadas e avisos do servidor
  review boolean not null default false,  -- só a equipe libera
  created_at timestamptz not null default now(),
  started_at timestamptz,
  release_at timestamptz,
  completed_at timestamptz
);
create index on public.room_real_matches(status);

-- Um pagamento = uma vaga. Quem sai antes do início e volta paga outra.
create table public.room_real_seats(
  id uuid primary key,
  match_id uuid not null references public.room_real_matches,
  user_id uuid not null references auth.users,
  team int not null check (team in (0,1)),
  stake numeric(18,2) not null,
  state text not null default 'active' check (state in ('active','held','left','settled','refunded')), -- held: partida acabou, prêmio em conferência
  payout numeric(18,2),
  answer text check (answer in ('ok','contest')),
  note text,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index room_real_one_seat on public.room_real_seats(user_id) where state = 'active';
create index on public.room_real_seats(match_id);

-- Fotos dos acertos da câmera. Mostram pessoas: só a equipe vê, e são apagadas quando o prêmio é resolvido.
create table public.room_real_photos(
  id bigserial primary key,
  match_id uuid not null references public.room_real_matches,
  shooter uuid not null references auth.users,
  victim uuid not null references auth.users,
  round int not null,
  weapon text not null,
  kill boolean not null default false,
  taken_at timestamptz not null,
  jpeg text not null check (length(jpeg) <= 24000)   -- base64
);
create index on public.room_real_photos(match_id);

alter table public.room_real_control enable row level security;
alter table public.room_real_matches enable row level security;
alter table public.room_real_seats enable row level security;
alter table public.room_real_photos enable row level security;
revoke all on public.room_real_control, public.room_real_matches, public.room_real_seats, public.room_real_photos from public, anon, authenticated;
revoke all on sequence public.room_real_photos_id_seq from public, anon, authenticated;

-- ---------------------------------------------------------------- travas
create function public.room_real_guard(p_server uuid default null) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c room_real_control; k text;
begin
  select * into c from room_real_control where id = 1;
  k := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-arena-key';
  if c.key_hash is null or k is null or encode(sha256(convert_to(k,'UTF8')),'hex') <> c.key_hash then raise exception 'sala: acesso negado'; end if;
  if p_server is not null and c.server is distinct from p_server then raise exception 'sala: servidor substituído'; end if;
end $$;

-- Só para novas entradas: pagar e devolver continuam funcionando com o modo desligado.
create function public.room_real_open(p_world text) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c room_real_control;
begin
  select * into c from room_real_control where id = 1;
  if not c.enabled or (p_world = 'camera' and not c.camera_enabled) then raise exception 'sala: modo desligado'; end if;
  if (select real_money from settings where id = 1) and not c.allow_real_money then raise exception 'sala: dinheiro real não liberado'; end if;
end $$;

create function public.room_real_blocked(p_user uuid) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  begin perform can_wager(p_user); exception when raise_exception then return case when sqlerrm like '%pausa%' then 'paused' else 'kyc' end; end;
  -- Lista de países da arena (arena_real_country_ok). Com dinheiro real, sem a lista ninguém entra.
  if (select real_money from settings where id = 1) then
    if to_regprocedure('public.arena_real_country_ok(uuid)') is null then return 'country'; end if;
    if arena_real_country_ok(p_user) is not true then return 'country'; end if;
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------- pagar e devolver
create function public.room_real_give_back(p_match uuid, p_reason text) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare m room_real_matches; s room_real_seats; n int := 0;
begin
  select * into m from room_real_matches where id = p_match for update;
  if m.id is null or m.status in ('settled','refunded') then return 0; end if;
  for s in select * from room_real_seats where match_id = p_match and state in ('active','held') order by user_id loop
    perform post_tx('refund','room:refund:'||s.id,s.user_id,null,jsonb_build_array(
      jsonb_build_object('a','escrow:room:'||p_match,'v',-s.stake), jsonb_build_object('a','wallet:'||s.user_id,'v',s.stake)),
      jsonb_build_object('kind','room','world',m.world,'match',p_match,'code',m.code,'reason',p_reason));
    update room_real_seats set state = 'refunded', payout = s.stake where id = s.id;
    n := n + 1;
  end loop;
  if bal('escrow:room:'||p_match) <> 0 then raise exception 'sala: cofre não fecha'; end if;
  update room_real_matches set status = 'refunded', reason = p_reason, completed_at = now() where id = p_match;
  delete from room_real_photos where match_id = p_match;
  return n;
end $$;

-- Taxa sobre o pote, como nas salas de hoje; o resto se divide por igual entre os vencedores.
create function public.room_real_pay(p_match uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m room_real_matches; pot numeric; each numeric; n int; legs jsonb := '[]'; s room_real_seats;
begin
  select * into m from room_real_matches where id = p_match for update;
  if m.id is null or m.status not in ('playing','held') or m.winner is null then raise exception 'sala: partida não pode ser paga'; end if;
  pot := bal('escrow:room:'||p_match);
  select count(*) into n from room_real_seats where match_id = p_match and state in ('active','held') and team = m.winner;
  if n = 0 or pot <> m.stake * m.slots then raise exception 'sala: cofre não fecha'; end if;
  each := floor((pot - round(pot * m.rake, 2)) / n * 100) / 100;
  for s in select * from room_real_seats where match_id = p_match and state in ('active','held') order by user_id loop
    if s.team = m.winner then legs := legs || jsonb_build_object('a','wallet:'||s.user_id,'v',each); end if;
    update room_real_seats set state = 'settled', payout = case when s.team = m.winner then each else 0 end where id = s.id;
  end loop;
  legs := legs || jsonb_build_object('a','escrow:room:'||p_match,'v',-pot) || jsonb_build_object('a','house:rake','v',pot - each * n);
  perform post_tx('prize','room:prize:'||p_match,null,null,legs,jsonb_build_object('kind','room','world',m.world,'match',p_match,'code',m.code));
  update room_real_matches set status = 'settled', completed_at = now() where id = p_match;
  delete from room_real_photos where match_id = p_match;
end $$;

create function public.room_real_view(p_match uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('status', m.status, 'winner', m.winner, 'reason', m.reason, 'review', m.review,
    'release_ms', case when m.status = 'held' then greatest(0, floor(extract(epoch from m.release_at - now()) * 1000)) end,
    'seats', coalesce((select jsonb_agg(jsonb_build_object('user', s.user_id, 'team', s.team, 'payout', s.payout, 'answer', s.answer, 'balance', bal('wallet:'||s.user_id)))
      from room_real_seats s where s.match_id = m.id and s.state <> 'left'), '[]'))
  from room_real_matches m where m.id = p_match $$;

-- ---------------------------------------------------------------- funções do servidor das salas
create function public.room_real_start(p_server uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0; c room_real_control;
begin
  perform room_real_guard();
  if p_server is null then raise exception 'sala: servidor inválido'; end if;
  update room_real_control set server = p_server, beat_at = now() where id = 1 returning * into c;
  for r in select id from room_real_matches where status in ('open','playing') and server <> p_server order by id loop
    n := n + room_real_give_back(r.id, 'server_restart'); end loop;
  return jsonb_build_object('refunded', n, 'enabled', c.enabled, 'camera', c.camera_enabled, 'real_money', (select real_money from settings where id = 1));
end $$;

create function public.room_real_beat(p_server uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin perform room_real_guard(p_server); update room_real_control set beat_at = now() where id = 1; end $$;

create function public.room_real_player(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c room_real_control; s settings;
begin
  perform room_real_guard();
  select * into c from room_real_control where id = 1; select * into s from settings where id = 1;
  return jsonb_build_object('nick', (select nick from profiles where id = p_user), 'balance', bal('wallet:'||p_user), 'blocked', room_real_blocked(p_user),
    'limits', jsonb_build_object('arena', c.enabled, 'camera', c.enabled and c.camera_enabled, 'min', greatest(1, s.min_stake), 'max', least(c.max_stake, s.max_stake),
      'camera_max', least(c.camera_max_stake, s.max_stake), 'rake', s.rake, 'hold', c.hold_minutes));
end $$;

-- Entrada: cobra e ocupa a vaga na mesma transação. Repetir a mesma vaga não cobra de novo.
create function public.room_real_join(p_server uuid, p_match uuid, p_code text, p_world text, p_slots int, p_stake numeric, p_user uuid, p_team int, p_seat uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m room_real_matches; s room_real_seats; c room_real_control; g settings; why text;
begin
  perform room_real_guard(p_server);
  if p_match is null or p_user is null or p_seat is null or p_team is null or p_stake is null or p_stake <> round(p_stake) then raise exception 'sala: entrada inválida'; end if;
  insert into room_real_matches(id,server,code,world,slots,stake,rake) values(p_match,p_server,left(p_code,8),p_world,p_slots,p_stake,(select rake from settings where id = 1)) on conflict (id) do nothing;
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

-- Sair antes do início devolve. Também desfaz uma entrada cuja resposta se perdeu.
create function public.room_real_leave(p_server uuid, p_match uuid, p_seat uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m room_real_matches; s room_real_seats;
begin
  perform room_real_guard(p_server);
  select * into m from room_real_matches where id = p_match for update;
  select * into s from room_real_seats where id = p_seat and match_id = p_match;
  if s.id is null then raise exception 'sala: entrada não encontrada'; end if;
  if s.state = 'active' then
    if m.status <> 'open' or m.server <> p_server then raise exception 'sala: saída indisponível'; end if;
    perform post_tx('refund','room:refund:'||s.id,s.user_id,null,jsonb_build_array(
      jsonb_build_object('a','escrow:room:'||p_match,'v',-s.stake), jsonb_build_object('a','wallet:'||s.user_id,'v',s.stake)),
      jsonb_build_object('kind','room','world',m.world,'match',p_match,'code',m.code,'reason','left'));
    update room_real_seats set state = 'left', payout = s.stake where id = s.id;
  end if;
  return jsonb_build_object('balance', bal('wallet:'||s.user_id));
end $$;

-- Início: as duas equipes completas e pagas. Daqui em diante ninguém tira a entrada saindo.
create function public.room_real_play(p_server uuid, p_match uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m room_real_matches;
begin
  perform room_real_guard(p_server);
  select * into m from room_real_matches where id = p_match for update;
  if m.id is null or m.server <> p_server then raise exception 'sala: partida não encontrada'; end if;
  if m.status = 'playing' then return; end if;
  if m.status <> 'open' then raise exception 'sala: partida encerrada'; end if;
  perform room_real_open(m.world);
  if exists(select 1 from (values (0),(1)) t(n) where (select count(*) from room_real_seats where match_id = p_match and state = 'active' and team = t.n) <> m.slots / 2)
    then raise exception 'sala: faltam jogadores'; end if;
  update room_real_matches set status = 'playing', started_at = now() where id = p_match;
end $$;

-- Fim decidido pelo servidor. Arena 3D paga na hora; câmera guarda o prêmio para confirmação.
create function public.room_real_finish(p_server uuid, p_match uuid, p_winner int, p_reason text, p_detail jsonb default '{}', p_review boolean default false, p_photos jsonb default '[]') returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m room_real_matches;
begin
  perform room_real_guard(p_server);
  select * into m from room_real_matches where id = p_match for update;
  if m.id is null or m.server <> p_server then raise exception 'sala: partida não encontrada'; end if;
  if m.status = 'playing' then
    if p_winner is null or p_winner not in (0,1) then raise exception 'sala: vencedor inválido'; end if;
    update room_real_matches set winner = p_winner, reason = left(p_reason,40), detail = coalesce(p_detail,'{}'), review = m.world = 'camera' and coalesce(p_review,false) where id = p_match;
    if m.world = 'camera' then
      insert into room_real_photos(match_id,shooter,victim,round,weapon,kill,taken_at,jpeg)
        select p_match, (x->>'shooter')::uuid, (x->>'victim')::uuid, (x->>'round')::int, left(x->>'weapon',12), coalesce((x->>'kill')::boolean,false), to_timestamp((x->>'at')::numeric / 1000), x->>'jpeg'
        from jsonb_array_elements(coalesce(p_photos,'[]')) with ordinality t(x,i) where i <= 80;
      update room_real_matches set status = 'held', release_at = now() + make_interval(mins => (select hold_minutes from room_real_control where id = 1)) where id = p_match;
      update room_real_seats set state = 'held' where match_id = p_match and state = 'active';
    else perform room_real_pay(p_match); end if;
  elsif m.status = 'open' then raise exception 'sala: partida não começou';
  end if;
  return room_real_view(p_match);
end $$;

-- Anula e devolve. Se a partida ainda não existe, grava já encerrada: uma entrada atrasada na rede não cobra ninguém depois.
create function public.room_real_refund(p_server uuid, p_match uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform room_real_guard(p_server);
  insert into room_real_matches(id,server,code,world,slots,stake,rake,status,reason,completed_at) values(p_match,p_server,'','arena',2,1,0,'refunded','never_started',now()) on conflict (id) do nothing;
  if (select status from room_real_matches where id = p_match) in ('open','playing') then perform room_real_give_back(p_match, left(coalesce(p_reason,'abort'),40)); end if;
  return room_real_view(p_match);
end $$;

-- ---------------------------------------------------------------- jogador: confirmar ou contestar (câmera)
create function public.room_real_mine() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail();
begin
  return coalesce((select jsonb_agg(x order by x->>'at' desc) from (select jsonb_build_object('match', m.id, 'code', m.code, 'at', coalesce(m.release_at, m.created_at), 'status', m.status,
      'won', s.team = m.winner, 'answer', s.answer, 'review', m.review or exists(select 1 from room_real_seats c where c.match_id = m.id and c.answer = 'contest'),
      'release_ms', greatest(0, floor(extract(epoch from m.release_at - now()) * 1000)), 'stake', m.stake, 'payout', s.payout,
      'prize', floor((m.stake * m.slots - round(m.stake * m.slots * m.rake, 2)) / (m.slots / 2) * 100) / 100, 'score', m.detail->'score') x
    from room_real_seats s join room_real_matches m on m.id = s.match_id
    where s.user_id = u and s.state <> 'left' and m.world = 'camera' and m.winner is not null and (m.status = 'held' or m.completed_at > now() - interval '7 days') order by m.created_at desc limit 10) q), '[]');
end $$;

create function public.room_real_answer(p_match uuid, p_ok boolean, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); m room_real_matches; s room_real_seats;
begin
  select * into m from room_real_matches where id = p_match for update;
  select * into s from room_real_seats where match_id = p_match and user_id = u and state = 'held';
  if m.id is null or s.id is null or p_ok is null then raise exception 'este desafio não está em conferência'; end if;
  if m.status <> 'held' or now() >= m.release_at then raise exception 'o prazo de conferência acabou'; end if;
  if s.team = m.winner then raise exception 'só quem perdeu confirma ou contesta'; end if;
  if s.answer is not null then raise exception 'você já respondeu'; end if;
  if not p_ok and length(btrim(coalesce(p_note,''))) < 5 then raise exception 'explique em poucas palavras o que aconteceu'; end if;
  update room_real_seats set answer = case when p_ok then 'ok' else 'contest' end, note = left(btrim(p_note),500), answered_at = now() where id = s.id;
  if not m.review and not exists(select 1 from room_real_seats where match_id = p_match and state = 'held' and team <> m.winner and answer is distinct from 'ok')
    then perform room_real_pay(p_match); end if;
  return room_real_mine();
end $$;

-- ---------------------------------------------------------------- rotina e conferência
create function public.room_real_housekeeping() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0; dead boolean;
begin
  select coalesce(beat_at < now() - interval '3 minutes', true) into dead from room_real_control where id = 1;
  for r in select id from room_real_matches where (status in ('open','playing') and dead) or (status = 'open' and created_at < now() - interval '2 hours')
      or (status = 'playing' and started_at < now() - interval '1 hour') order by id loop
    n := n + room_real_give_back(r.id, 'housekeeping'); end loop;
  for r in select m.id from room_real_matches m where m.status = 'held' and not m.review and now() >= m.release_at
      and not exists(select 1 from room_real_seats s where s.match_id = m.id and s.answer = 'contest') order by m.id loop
    perform room_real_pay(r.id); n := n + 1; end loop;
  return n;
end $$;

-- Compara cofres e livro-caixa. Vazio = tudo fecha.
create function public.room_real_audit() returns table(problem text, ref text, expected numeric, found numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  select 'cofre da sala', m.id::text, coalesce(x.v,0), bal('escrow:room:'||m.id)
    from room_real_matches m left join (select match_id, sum(stake) v from room_real_seats where state in ('active','held') group by match_id) x on x.match_id = m.id
    where bal('escrow:room:'||m.id) <> coalesce(x.v,0)
  union all
  select 'entradas x pagamentos', m.id::text, sum(s.stake), sum(s.payout)
    from room_real_matches m join room_real_seats s on s.match_id = m.id
    where m.status = 'refunded' group by m.id having sum(s.stake) is distinct from sum(s.payout)
  union all
  select 'saldo x lançamentos', coalesce(b.account, e.account), coalesce(e.total,0), coalesce(b.amount,0)
    from balances b full join (select account, sum(amount) total from ledger_entries group by account) e on e.account = b.account
    where coalesce(b.amount,0) <> coalesce(e.total,0)
$$;

-- ---------------------------------------------------------------- painel da equipe
create function public.adm_room_real() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform admin_guard();
  return jsonb_build_object('control', (select to_jsonb(c) - 'key_hash' - 'id' from room_real_control c where id = 1),
    'problems', coalesce((select jsonb_agg(to_jsonb(a)) from room_real_audit() a),'[]'),
    'matches', coalesce((select jsonb_agg(to_jsonb(x)) from (select m.*, (select count(*) from room_real_photos p where p.match_id = m.id) photos,
      (select jsonb_agg(jsonb_build_object('nick', p.nick, 'user', s.user_id, 'team', s.team, 'answer', s.answer, 'note', s.note, 'payout', s.payout)) from room_real_seats s left join profiles p on p.id = s.user_id where s.match_id = m.id and s.state <> 'left') seats
      from room_real_matches m where m.stake > 0 and m.code <> '' order by (m.status = 'held') desc, m.created_at desc limit 50) x),'[]'));
end $$;

create function public.adm_room_real_photos(p_match uuid) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform admin_guard('sala_real_fotos', p_match::text);
  return coalesce((select jsonb_agg(jsonb_build_object('shooter', a.nick, 'victim', b.nick, 'round', p.round, 'weapon', p.weapon, 'kill', p.kill, 'at', p.taken_at, 'jpeg', p.jpeg) order by p.taken_at)
    from room_real_photos p left join profiles a on a.id = p.shooter left join profiles b on b.id = p.victim where p.match_id = p_match), '[]');
end $$;

-- pay: mantém o resultado; swap: a outra equipe venceu; refund: devolve a todos.
create function public.adm_room_real_decide(p_match uuid, p_action text, p_note text) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m room_real_matches;
begin
  perform admin_guard('sala_real_decidir', p_match::text, jsonb_build_object('decisao', p_action, 'motivo', p_note));
  select * into m from room_real_matches where id = p_match for update;
  if m.id is null or m.status <> 'held' then raise exception 'este desafio não está em conferência'; end if;
  if p_action is null or p_action not in ('pay','swap','refund') then raise exception 'decisão inválida'; end if;
  if length(btrim(coalesce(p_note,''))) < 5 then raise exception 'escreva o motivo da decisão'; end if;
  update room_real_matches set detail = detail || jsonb_build_object('decision', p_action, 'decided_by', auth.uid(), 'decision_note', left(btrim(p_note),500)) where id = p_match;
  if p_action = 'refund' then perform room_real_give_back(p_match, 'review');
  else
    if p_action = 'swap' then update room_real_matches set winner = 1 - winner where id = p_match; end if;
    perform room_real_pay(p_match);
  end if;
  return room_real_view(p_match);
end $$;

revoke all on function public.room_real_guard(uuid), public.room_real_open(text), public.room_real_blocked(uuid), public.room_real_give_back(uuid,text), public.room_real_pay(uuid),
  public.room_real_view(uuid), public.room_real_start(uuid), public.room_real_beat(uuid), public.room_real_player(uuid),
  public.room_real_join(uuid,uuid,text,text,int,numeric,uuid,int,uuid), public.room_real_leave(uuid,uuid,uuid), public.room_real_play(uuid,uuid),
  public.room_real_finish(uuid,uuid,int,text,jsonb,boolean,jsonb), public.room_real_refund(uuid,uuid,text), public.room_real_mine(), public.room_real_answer(uuid,boolean,text),
  public.room_real_housekeeping(), public.room_real_audit(), public.adm_room_real(), public.adm_room_real_photos(uuid), public.adm_room_real_decide(uuid,text,text)
  from public, anon, authenticated;
-- anon pode chamar, mas room_real_guard recusa quem não manda a chave do servidor.
grant execute on function public.room_real_start(uuid), public.room_real_beat(uuid), public.room_real_player(uuid),
  public.room_real_join(uuid,uuid,text,text,int,numeric,uuid,int,uuid), public.room_real_leave(uuid,uuid,uuid), public.room_real_play(uuid,uuid),
  public.room_real_finish(uuid,uuid,int,text,jsonb,boolean,jsonb), public.room_real_refund(uuid,uuid,text) to anon;
grant execute on function public.room_real_mine(), public.room_real_answer(uuid,boolean,text), public.adm_room_real(), public.adm_room_real_photos(uuid), public.adm_room_real_decide(uuid,text,text) to authenticated;

select cron.schedule('nh-room-real-housekeeping', '* * * * *', 'select public.room_real_housekeeping()');
commit;
