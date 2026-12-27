-- Desafio modo Real: a arena pública valendo NC da carteira que já existe.
-- Nasce desligado: enabled e allow_real_money ficam false até o dono decidir.
--
-- Quem chama é só o servidor da arena, que se identifica pelo cabeçalho x-arena-key. O banco guarda
-- apenas o hash da chave, e ela só abre as funções deste arquivo (o servidor não recebe a service_role).
-- Duas travas nascem fechadas: enabled (liga o modo) e allow_real_money (aceita settings.real_money = true).
begin;

create table public.arena_real_control(
  id int primary key default 1 check (id = 1),
  enabled boolean not null default false,
  allow_real_money boolean not null default false,
  key_hash text,                 -- sha256 em hexadecimal
  server uuid,                   -- servidor em serviço; os anteriores deixam de valer
  beat_at timestamptz
);
insert into public.arena_real_control default values;

create table public.arena_real_rounds(
  id uuid primary key,
  server uuid not null,
  entry numeric(18,2) not null check (entry in (10,20,50)),
  rake numeric(5,4) not null check (rake between 0 and 0.5),
  status text not null default 'open' check (status in ('open','settled','refunded')),
  reason text,
  started_at timestamptz not null default now(),
  deadline timestamptz not null default now() + interval '10 minutes',
  completed_at timestamptz
);
create unique index arena_real_one_open on public.arena_real_rounds(entry) where status = 'open';

-- Uma vida = uma entrada paga. Quem cai e entra de novo paga outra.
create table public.arena_real_lives(
  id uuid primary key,
  round_id uuid not null references public.arena_real_rounds,
  user_id uuid not null references auth.users,
  stake numeric(18,2) not null check (stake > 0),
  pot numeric(18,2) not null check (pot >= 0),
  kills int not null default 0,
  state text not null default 'active' check (state in ('active','out','left','settled','refunded')),
  payout numeric(18,2),
  fee numeric(18,2),
  created_at timestamptz not null default now()
);
create unique index arena_real_one_life on public.arena_real_lives(user_id) where state = 'active';
create index on public.arena_real_lives(round_id, state);

create table public.arena_real_kills(
  id uuid primary key,
  round_id uuid not null references public.arena_real_rounds,
  shooter uuid not null references public.arena_real_lives,
  victim uuid not null unique references public.arena_real_lives,
  amount numeric(18,2) not null,
  detail jsonb not null default '{}',   -- arma, distância e horário: prova para contestação
  created_at timestamptz not null default now()
);
create index on public.arena_real_kills(round_id);

alter table public.arena_real_control enable row level security;
alter table public.arena_real_rounds enable row level security;
alter table public.arena_real_lives enable row level security;
alter table public.arena_real_kills enable row level security;
revoke all on public.arena_real_control, public.arena_real_rounds, public.arena_real_lives, public.arena_real_kills from public, anon, authenticated;

-- ---------------------------------------------------------------- travas
create function public.arena_real_guard(p_server uuid default null) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c arena_real_control; k text;
begin
  select * into c from arena_real_control where id = 1;
  k := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-arena-key';
  if c.key_hash is null or k is null or encode(sha256(convert_to(k,'UTF8')),'hex') <> c.key_hash then raise exception 'arena: acesso negado'; end if;
  if p_server is not null and c.server is distinct from p_server then raise exception 'arena: servidor substituído'; end if;
end $$;

-- Só para novas entradas: pagar e devolver continuam funcionando com o modo desligado.
create function public.arena_real_open() returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c arena_real_control;
begin
  select * into c from arena_real_control where id = 1;
  if not c.enabled then raise exception 'arena: modo desligado'; end if;
  if (select real_money from settings where id = 1) and not c.allow_real_money then raise exception 'arena: dinheiro real não liberado'; end if;
end $$;

-- ---------------------------------------------------------------- pagar e devolver
-- Devolve cada entrada que ainda está no cofre, sem adivinhar vencedor.
create function public.arena_real_give_back(p_round uuid, p_reason text) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare r arena_real_rounds; l arena_real_lives; n int := 0;
begin
  select * into r from arena_real_rounds where id = p_round for update;
  if r.id is null or r.status <> 'open' then return 0; end if;
  for l in select * from arena_real_lives where round_id = p_round and state in ('active','out') order by user_id, id loop
    perform post_tx('refund','arena:refund:'||l.id,l.user_id,null,jsonb_build_array(
      jsonb_build_object('a','escrow:arena:'||p_round,'v',-l.stake), jsonb_build_object('a','wallet:'||l.user_id,'v',l.stake)),
      jsonb_build_object('kind','arena','round',p_round,'life',l.id,'reason',p_reason));
    update arena_real_lives set state = 'refunded', pot = 0, payout = l.stake, fee = 0 where id = l.id;
    n := n + 1;
  end loop;
  if bal('escrow:arena:'||p_round) <> 0 then raise exception 'arena: cofre não fecha'; end if;
  update arena_real_rounds set status = 'refunded', reason = p_reason, completed_at = now() where id = p_round;
  return n;
end $$;

-- ---------------------------------------------------------------- funções do servidor da arena
-- Ao ligar, o servidor assume o serviço e devolve o que ficou preso de um servidor que caiu.
create function public.arena_real_start(p_server uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0;
begin
  perform arena_real_guard();
  if p_server is null then raise exception 'arena: servidor inválido'; end if;
  update arena_real_control set server = p_server, beat_at = now() where id = 1;
  for r in select id from arena_real_rounds where status = 'open' and server <> p_server order by id loop
    n := n + arena_real_give_back(r.id, 'server_restart'); end loop;
  return jsonb_build_object('refunded', n, 'enabled', (select enabled from arena_real_control where id = 1),
    'real_money', (select real_money from settings where id = 1), 'rake', (select rake from settings where id = 1));
end $$;

create function public.arena_real_beat(p_server uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin perform arena_real_guard(p_server); update arena_real_control set beat_at = now() where id = 1; end $$;

create function public.arena_real_player(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare why text;
begin
  perform arena_real_guard();
  begin perform can_wager(p_user); exception when raise_exception then why := case when sqlerrm like '%pausa%' then 'paused' else 'kyc' end; end;
  return jsonb_build_object('nick', (select nick from profiles where id = p_user), 'balance', bal('wallet:'||p_user), 'blocked', why);
end $$;

-- Entrada: cobra e abre a vida na mesma transação. Repetir a mesma vida não cobra de novo.
create function public.arena_real_join(p_server uuid, p_round uuid, p_entry numeric, p_user uuid, p_life uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r arena_real_rounds; l arena_real_lives;
begin
  perform arena_real_guard(p_server);
  if p_round is null or p_user is null or p_life is null or p_entry is null then raise exception 'arena: entrada inválida'; end if;
  insert into arena_real_rounds(id,server,entry,rake) values(p_round,p_server,p_entry,(select rake from settings where id = 1)) on conflict (id) do nothing;
  select * into r from arena_real_rounds where id = p_round for update;
  if r.server <> p_server or r.entry <> p_entry then raise exception 'arena: entrada inválida'; end if;
  select * into l from arena_real_lives where id = p_life;
  if l.id is not null then
    if l.round_id <> p_round or l.user_id <> p_user then raise exception 'arena: entrada inválida'; end if;
    if l.state <> 'active' then raise exception 'arena: rodada encerrada'; end if;
  else
    perform arena_real_open();
    if r.status <> 'open' or now() >= r.deadline then raise exception 'arena: rodada encerrada'; end if;
    if (select count(*) from arena_real_lives where round_id = p_round and state = 'active') >= 100 then raise exception 'arena: cheia'; end if;
    if exists(select 1 from arena_real_lives where user_id = p_user and state = 'active') then raise exception 'arena: já está em um desafio'; end if;
    begin perform can_wager(p_user); exception when raise_exception then
      raise exception '%', case when sqlerrm like '%pausa%' then 'arena: conta em pausa' else 'arena: verificação pendente' end; end;
    perform post_tx('stake','arena:entry:'||p_life,p_user,null,jsonb_build_array(
      jsonb_build_object('a','wallet:'||p_user,'v',-r.entry), jsonb_build_object('a','escrow:arena:'||p_round,'v',r.entry)),
      jsonb_build_object('kind','arena','round',p_round,'life',p_life,'entry',r.entry));
    insert into arena_real_lives(id,round_id,user_id,stake,pot) values(p_life,p_round,p_user,r.entry,r.entry);
  end if;
  return jsonb_build_object('balance', bal('wallet:'||p_user), 'left_ms', greatest(0, floor(extract(epoch from r.deadline - now()) * 1000)));
end $$;

-- Eliminação decidida pelo servidor: o valor em jogo de quem caiu passa para quem eliminou.
create function public.arena_real_kill(p_server uuid, p_round uuid, p_shooter uuid, p_victim uuid, p_event uuid, p_detail jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r arena_real_rounds; s arena_real_lives; v arena_real_lives; k arena_real_kills;
begin
  perform arena_real_guard(p_server);
  select * into r from arena_real_rounds where id = p_round for update;
  select * into k from arena_real_kills where id = p_event;
  if k.id is not null then
    if k.round_id <> p_round or k.shooter <> p_shooter or k.victim <> p_victim then raise exception 'arena: eliminação inválida'; end if;
    return jsonb_build_object('amount', k.amount, 'already', true);
  end if;
  select * into s from arena_real_lives where id = p_shooter and round_id = p_round;
  select * into v from arena_real_lives where id = p_victim and round_id = p_round;
  if p_event is null or r.id is null or r.server <> p_server or r.status <> 'open' or s.id is null or v.id is null or s.user_id = v.user_id
    or s.state <> 'active' or v.state <> 'active' then raise exception 'arena: eliminação inválida'; end if;
  insert into arena_real_kills(id,round_id,shooter,victim,amount,detail) values(p_event,p_round,p_shooter,p_victim,v.pot,coalesce(p_detail,'{}'));
  update arena_real_lives set pot = pot + v.pot, kills = kills + 1 where id = p_shooter;
  update arena_real_lives set state = 'out', pot = 0, payout = 0, fee = 0 where id = p_victim;
  return jsonb_build_object('amount', v.pot);
end $$;

-- Sair sem ter eliminado ninguém devolve a entrada. Também desfaz uma entrada cuja resposta se perdeu.
create function public.arena_real_leave(p_server uuid, p_round uuid, p_life uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r arena_real_rounds; l arena_real_lives;
begin
  perform arena_real_guard(p_server);
  select * into r from arena_real_rounds where id = p_round for update;
  select * into l from arena_real_lives where id = p_life and round_id = p_round;
  if l.id is null then raise exception 'arena: entrada não encontrada'; end if;
  if l.state = 'active' then
    if r.status <> 'open' or r.server <> p_server or l.kills <> 0 or l.pot <> l.stake then raise exception 'arena: saída indisponível'; end if;
    perform post_tx('refund','arena:refund:'||l.id,l.user_id,null,jsonb_build_array(
      jsonb_build_object('a','escrow:arena:'||p_round,'v',-l.stake), jsonb_build_object('a','wallet:'||l.user_id,'v',l.stake)),
      jsonb_build_object('kind','arena','round',p_round,'life',l.id,'reason','left'));
    update arena_real_lives set state = 'left', pot = 0, payout = l.stake, fee = 0 where id = l.id;
  elsif l.state not in ('left','refunded','settled') then raise exception 'arena: saída indisponível'; end if;
  return jsonb_build_object('balance', bal('wallet:'||l.user_id));
end $$;

-- Fim da rodada: cada um que ficou de pé recebe o que tem em jogo, menos a taxa sobre o ganho.
create function public.arena_real_settle(p_server uuid, p_round uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r arena_real_rounds; l arena_real_lives; f numeric(18,2);
begin
  perform arena_real_guard(p_server);
  select * into r from arena_real_rounds where id = p_round for update;
  if r.id is null or r.server <> p_server or r.status = 'refunded' then raise exception 'arena: rodada não pode ser paga'; end if;
  if r.status = 'open' then
    if p_reason is null or p_reason not in ('last_player','timeout','empty') then raise exception 'arena: motivo inválido'; end if;
    if p_reason = 'timeout' and now() < r.deadline - interval '10 seconds' then raise exception 'arena: rodada em andamento'; end if;
    for l in select * from arena_real_lives where round_id = p_round and state = 'active' order by user_id loop
      f := round((l.pot - l.stake) * r.rake, 2);
      perform post_tx('prize','arena:prize:'||l.id,l.user_id,null,jsonb_build_array(
        jsonb_build_object('a','escrow:arena:'||p_round,'v',-l.pot), jsonb_build_object('a','wallet:'||l.user_id,'v',l.pot - f),
        jsonb_build_object('a','house:rake','v',f)), jsonb_build_object('kind','arena','round',p_round,'life',l.id,'kills',l.kills,'fee',f));
      update arena_real_lives set state = 'settled', payout = l.pot - f, fee = f where id = l.id;
    end loop;
    if bal('escrow:arena:'||p_round) <> 0 then raise exception 'arena: cofre não fecha'; end if;
    update arena_real_rounds set status = 'settled', reason = p_reason, completed_at = now() where id = p_round;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('life',x.id,'payout',x.payout,'fee',x.fee,'balance',bal('wallet:'||x.user_id)))
    from arena_real_lives x where x.round_id = p_round and x.state = 'settled'), '[]');
end $$;

-- Se a rodada ainda não existe, grava já encerrada: uma entrada atrasada na rede não cobra ninguém depois.
create function public.arena_real_refund(p_server uuid, p_round uuid, p_entry numeric, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare st text;
begin
  perform arena_real_guard(p_server);
  insert into arena_real_rounds(id,server,entry,rake,status,reason,completed_at) values(p_round,p_server,p_entry,0,'refunded','never_started',now()) on conflict (id) do nothing;
  perform arena_real_give_back(p_round, left(coalesce(p_reason,'abort'),40));
  select status into st from arena_real_rounds where id = p_round;
  return jsonb_build_object('status', st, 'lives', coalesce((select jsonb_agg(jsonb_build_object('life',x.id,'payout',x.payout,'fee',x.fee,'balance',bal('wallet:'||x.user_id)))
    from arena_real_lives x where x.round_id = p_round and x.state = st), '[]'));
end $$;

-- ---------------------------------------------------------------- rotina e conferência
-- Servidor sumiu há 3 minutos, ou a rodada passou muito do prazo: devolve as entradas.
create function public.arena_real_housekeeping() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0; dead boolean;
begin
  select coalesce(beat_at < now() - interval '3 minutes', true) into dead from arena_real_control where id = 1;
  for r in select id from arena_real_rounds where status = 'open' and (dead or deadline < now() - interval '10 minutes') order by id loop
    n := n + arena_real_give_back(r.id, 'housekeeping'); end loop;
  return n;
end $$;

-- Compara cofres, vidas e livro-caixa. Vazio = tudo fecha.
create function public.arena_real_audit() returns table(problem text, ref text, expected numeric, found numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  select 'cofre da rodada', r.id::text, coalesce((select sum(pot) from arena_real_lives l where l.round_id = r.id and l.state = 'active'),0), bal('escrow:arena:'||r.id)
    from arena_real_rounds r where bal('escrow:arena:'||r.id) <> case when r.status = 'open'
      then coalesce((select sum(pot) from arena_real_lives l where l.round_id = r.id and l.state = 'active'),0) else 0 end
  union all
  select 'entradas x pagamentos', r.id::text, sum(l.stake), sum(l.payout + l.fee)
    from arena_real_rounds r join arena_real_lives l on l.round_id = r.id where r.status <> 'open' group by r.id having sum(l.stake) is distinct from sum(l.payout + l.fee)
  union all
  select 'saldo x lançamentos', coalesce(b.account, e.account), coalesce(e.total,0), coalesce(b.amount,0)
    from balances b full join (select account, sum(amount) total from ledger_entries group by account) e on e.account = b.account
    where coalesce(b.amount,0) <> coalesce(e.total,0)
  union all
  select 'livro-caixa não soma zero', 'total', 0, s from (select coalesce(sum(amount),0) s from ledger_entries) x where s <> 0
$$;

create function public.adm_arena_real() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform admin_guard();
  return jsonb_build_object('control', (select to_jsonb(c) - 'key_hash' - 'id' from arena_real_control c where id = 1),
    'problems', coalesce((select jsonb_agg(to_jsonb(a)) from arena_real_audit() a),'[]'),
    'rounds', coalesce((select jsonb_agg(to_jsonb(x)) from (select r.id, r.entry, r.status, r.reason, r.started_at, r.completed_at,
      (select count(*) from arena_real_lives l where l.round_id = r.id) lives, (select sum(l.stake) from arena_real_lives l where l.round_id = r.id) staked,
      (select sum(l.fee) from arena_real_lives l where l.round_id = r.id) fees from arena_real_rounds r order by r.started_at desc limit 50) x),'[]'));
end $$;

revoke all on function public.arena_real_guard(uuid), public.arena_real_open(), public.arena_real_give_back(uuid,text), public.arena_real_start(uuid),
  public.arena_real_beat(uuid), public.arena_real_player(uuid), public.arena_real_join(uuid,uuid,numeric,uuid,uuid),
  public.arena_real_kill(uuid,uuid,uuid,uuid,uuid,jsonb), public.arena_real_leave(uuid,uuid,uuid), public.arena_real_settle(uuid,uuid,text),
  public.arena_real_refund(uuid,uuid,numeric,text), public.arena_real_housekeeping(), public.arena_real_audit(), public.adm_arena_real()
  from public, anon, authenticated;
-- anon pode chamar, mas arena_real_guard recusa quem não manda a chave do servidor.
grant execute on function public.arena_real_start(uuid), public.arena_real_beat(uuid), public.arena_real_player(uuid),
  public.arena_real_join(uuid,uuid,numeric,uuid,uuid), public.arena_real_kill(uuid,uuid,uuid,uuid,uuid,jsonb), public.arena_real_leave(uuid,uuid,uuid),
  public.arena_real_settle(uuid,uuid,text), public.arena_real_refund(uuid,uuid,numeric,text) to anon;
grant execute on function public.adm_arena_real() to authenticated;

select cron.schedule('nh-arena-real-housekeeping', '* * * * *', 'select public.arena_real_housekeeping()');
commit;
