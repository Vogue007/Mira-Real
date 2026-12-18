-- NEEWHONOR: carteira NeewCoin, livro-caixa (ledger), lojinha e partidas com aposta.
-- 1 NeewCoin (NC) = 1 USD. Todo dinheiro anda em lançamentos de partidas dobradas
-- (cada transação soma zero). O navegador nunca escreve nas tabelas: só chama as
-- funções abaixo (security definer), que validam tudo no servidor.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- configuração
create table public.settings(
  id int primary key default 1 check (id = 1),
  real_money boolean not null default false,   -- false = moedas sem valor (fase 1 / testes)
  rake numeric(5,4) not null default 0.20,      -- parte da NEEWHONOR nas apostas
  signup_bonus numeric(18,2) not null default 100,
  daily_bonus numeric(18,2) not null default 10,
  min_stake numeric(18,2) not null default 1,
  max_stake numeric(18,2) not null default 1000,
  min_deposit numeric(18,2) not null default 1,
  max_deposit numeric(18,2) not null default 500
);
insert into public.settings default values;

create table public.items(
  code text primary key,
  name text not null,
  price numeric(18,2) not null check (price > 0),
  active boolean not null default true
);
insert into public.items(code,name,price) values
  ('mag_pistol','Carregador de pistola',0.25),
  ('mag_rifle','Carregador de fuzil',0.50),
  ('mag_sniper','Carregador de rifle',0.75),
  ('nade','Granada',1.00);

-- ---------------------------------------------------------------- perfis
create table public.profiles(
  id uuid primary key references auth.users on delete cascade,
  nick text,
  color text,
  last_daily date,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- ledger
-- Contas são textos: wallet:<user>, escrow:<partida>, house:rake, house:shop,
-- house:bonus, ext:stripe, ext:pix, ext:usdt. Só wallet/escrow não podem ficar negativas.
create table public.ledger_tx(
  id bigserial primary key,
  kind text not null,
  ref text not null unique,          -- chave de idempotência
  user_id uuid,
  match_id uuid,
  meta jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create table public.ledger_entries(
  id bigserial primary key,
  tx_id bigint not null references public.ledger_tx on delete restrict,
  account text not null,
  amount numeric(18,2) not null check (amount <> 0),
  created_at timestamptz not null default now()
);
create index on public.ledger_entries(account);
create index on public.ledger_tx(user_id, created_at desc);

create table public.balances(
  account text primary key,
  amount numeric(18,2) not null default 0,
  constraint no_negative check (amount >= 0 or account like 'house:%' or account like 'ext:%')
);

-- Lançamentos não se editam nem se apagam.
create function public.forbid_change() returns trigger language plpgsql as $$
begin raise exception 'ledger é somente inserção'; end $$;
create trigger ledger_tx_ro before update or delete on public.ledger_tx for each row execute function public.forbid_change();
create trigger ledger_entries_ro before update or delete on public.ledger_entries for each row execute function public.forbid_change();

-- Registra uma transação. legs = [{"a":"wallet:..","v":-10},{"a":"escrow:..","v":10}]
-- Se a ref já existe, não faz nada e devolve a transação antiga (idempotente).
create function public.post_tx(p_kind text, p_ref text, p_user uuid, p_match uuid, p_legs jsonb, p_meta jsonb default '{}')
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_sum numeric; l jsonb;
begin
  select id into v_id from ledger_tx where ref = p_ref;
  if v_id is not null then return v_id; end if;
  select coalesce(sum((x->>'v')::numeric),0) into v_sum from jsonb_array_elements(p_legs) x;
  if v_sum <> 0 then raise exception 'transação desbalanceada (%)', v_sum; end if;
  insert into ledger_tx(kind,ref,user_id,match_id,meta) values(p_kind,p_ref,p_user,p_match,coalesce(p_meta,'{}')) returning id into v_id;
  for l in select * from jsonb_array_elements(p_legs) loop
    if (l->>'v')::numeric = 0 then continue; end if;
    insert into ledger_entries(tx_id,account,amount) values(v_id,l->>'a',(l->>'v')::numeric);
    update balances set amount = amount + (l->>'v')::numeric where account = l->>'a';
    if not found then insert into balances(account,amount) values(l->>'a',(l->>'v')::numeric); end if;
  end loop;
  return v_id;
exception when check_violation then
  raise exception 'saldo insuficiente' using errcode = 'P0001';
end $$;

create function public.bal(p_account text) returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select amount from balances where account = p_account),0) $$;

-- ---------------------------------------------------------------- partidas com aposta
create table public.matches(
  id uuid primary key default gen_random_uuid(),
  code text not null,                       -- código da sala (4 letras)
  kind text not null check (kind in ('duel','team','ffa')),
  stake numeric(18,2) not null check (stake > 0),   -- quanto cada jogador paga
  slots int not null check (slots between 2 and 10),
  rake numeric(5,4) not null,
  creator uuid not null references auth.users,
  status text not null default 'open' check (status in ('open','locked','settled','disputed','void','cancelled')),
  result jsonb,
  created_at timestamptz not null default now(),
  locked_at timestamptz,
  settled_at timestamptz
);
create table public.match_players(
  match_id uuid not null references public.matches on delete cascade,
  user_id uuid not null references auth.users,
  nick text,
  team int,
  paid numeric(18,2) not null default 0,
  payout numeric(18,2),
  report jsonb,
  reported_at timestamptz,
  joined_at timestamptz not null default now(),
  primary key(match_id,user_id)
);

-- ---------------------------------------------------------------- depósitos e cotação
create table public.fx_rates(
  day date primary key,
  usd_brl numeric(12,6) not null,
  source text not null default 'BCB PTAX venda',
  fetched_at timestamptz not null default now()
);
create table public.deposits(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users,
  provider text not null check (provider in ('stripe','pix','usdt')),
  status text not null default 'pending' check (status in ('pending','paid','failed','expired')),
  coins numeric(18,2) not null check (coins > 0),      -- NeewCoins a creditar
  local_amount numeric(18,2),                          -- valor cobrado na moeda local
  currency text,
  fx_rate numeric(12,6),
  provider_ref text,
  test boolean not null default true,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index on public.deposits(user_id, created_at desc);
create unique index on public.deposits(provider, provider_ref) where provider_ref is not null;

-- ---------------------------------------------------------------- RLS
alter table public.settings enable row level security;
alter table public.items enable row level security;
alter table public.profiles enable row level security;
alter table public.ledger_tx enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.balances enable row level security;
alter table public.matches enable row level security;
alter table public.match_players enable row level security;
alter table public.fx_rates enable row level security;
alter table public.deposits enable row level security;

create policy "ler config" on public.settings for select using (true);
create policy "ler itens" on public.items for select using (true);
create policy "ler cotação" on public.fx_rates for select using (true);
create policy "meu perfil" on public.profiles for select using (id = auth.uid());
create policy "meu saldo" on public.balances for select using (account = 'wallet:' || auth.uid());
create policy "minhas transações" on public.ledger_tx for select using (user_id = auth.uid());
create policy "meus depósitos" on public.deposits for select using (user_id = auth.uid());
create policy "ver partidas" on public.matches for select to authenticated using (true);
create policy "ver participantes" on public.match_players for select to authenticated using (true);
-- Nenhuma política de insert/update/delete: só as funções abaixo escrevem.

-- ---------------------------------------------------------------- funções do jogador
create function public.uid_or_fail() returns uuid language plpgsql stable as $$
begin if auth.uid() is null then raise exception 'faça login'; end if; return auth.uid(); end $$;

-- Cria o perfil no primeiro login e dá o bônus de cadastro (só com moedas sem valor).
create function public.ensure_profile(p_nick text default null, p_color text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); s settings;
begin
  select * into s from settings;
  insert into profiles(id,nick,color) values(u,left(p_nick,12),p_color)
    on conflict(id) do update set nick = coalesce(left(excluded.nick,12),profiles.nick), color = coalesce(excluded.color,profiles.color);
  if not s.real_money and s.signup_bonus > 0 then
    perform post_tx('bonus','signup:'||u,u,null,jsonb_build_array(
      jsonb_build_object('a','house:bonus','v',-s.signup_bonus), jsonb_build_object('a','wallet:'||u,'v',s.signup_bonus)));
  end if;
  return wallet();
end $$;

create function public.wallet() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := uid_or_fail(); s settings; p profiles;
begin
  select * into s from settings; select * into p from profiles where id = u;
  return jsonb_build_object('balance', bal('wallet:'||u), 'real_money', s.real_money, 'rake', s.rake,
    'daily_ready', s.daily_bonus > 0 and not s.real_money and (p.last_daily is null or p.last_daily < current_date),
    'daily_bonus', s.daily_bonus, 'min_stake', s.min_stake, 'max_stake', s.max_stake,
    'min_deposit', s.min_deposit, 'max_deposit', s.max_deposit);
end $$;

create function public.claim_daily() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); s settings;
begin
  select * into s from settings;
  if s.real_money or s.daily_bonus <= 0 then raise exception 'bônus indisponível'; end if;
  update profiles set last_daily = current_date where id = u and (last_daily is null or last_daily < current_date);
  if not found then raise exception 'você já pegou o bônus de hoje'; end if;
  perform post_tx('bonus','daily:'||u||':'||current_date,u,null,jsonb_build_array(
    jsonb_build_object('a','house:bonus','v',-s.daily_bonus), jsonb_build_object('a','wallet:'||u,'v',s.daily_bonus)));
  return wallet();
end $$;

create function public.history(p_limit int default 30) returns table(created_at timestamptz, kind text, amount numeric, meta jsonb)
language sql stable security definer set search_path = public as $$
  select t.created_at, t.kind, e.amount, t.meta from ledger_entries e join ledger_tx t on t.id = e.tx_id
  where e.account = 'wallet:' || auth.uid() order by e.id desc limit least(greatest(p_limit,1),100) $$;

-- Compra dentro da partida. p_key é único por compra (evita cobrar duas vezes).
create function public.buy_item(p_item text, p_key text, p_room text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); it items;
begin
  select * into it from items where code = p_item and active;
  if it is null then raise exception 'item inválido'; end if;
  if length(coalesce(p_key,'')) < 6 then raise exception 'chave inválida'; end if;
  perform post_tx('buy','buy:'||u||':'||p_key,u,null,jsonb_build_array(
    jsonb_build_object('a','wallet:'||u,'v',-it.price), jsonb_build_object('a','house:shop','v',it.price)),
    jsonb_build_object('item',it.code,'name',it.name,'room',p_room));
  return jsonb_build_object('ok',true,'item',it.code,'balance',bal('wallet:'||u));
end $$;

-- Abre uma partida com aposta e já paga a parte de quem criou.
-- duel: p_amount = pote total (2 jogadores). team: pote total, p_slots = 4, 6, 8 ou 10 (2x2 a 5x5).
-- ffa: p_amount = entrada de cada jogador (2 a 10), quem elimina leva a entrada do eliminado.
create function public.wager_create(p_code text, p_kind text, p_amount numeric, p_nick text default null, p_slots int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); s settings; v_slots int; v_stake numeric; m uuid;
begin
  select * into s from settings;
  if p_kind not in ('duel','team','ffa') then raise exception 'tipo inválido'; end if;
  if p_amount is null or p_amount <> round(p_amount,2) or p_amount <= 0 then raise exception 'valor inválido'; end if;
  v_slots := case p_kind when 'duel' then 2 when 'team' then coalesce(p_slots,4) else 10 end;
  if p_kind = 'team' and v_slots not in (4,6,8,10) then raise exception 'equipes de 2 a 5 jogadores'; end if;
  v_stake := case when p_kind = 'ffa' then p_amount else p_amount / v_slots end;
  if v_stake <> round(v_stake,2) then raise exception 'o pote precisa dividir em partes iguais por jogador'; end if;
  if v_stake < s.min_stake or v_stake > s.max_stake then raise exception 'valor por jogador deve ficar entre % e %', s.min_stake, s.max_stake; end if;
  insert into matches(code,kind,stake,slots,rake,creator) values(upper(left(p_code,8)),p_kind,v_stake,v_slots,s.rake,u) returning id into m;
  perform wager_pay(m,u,p_nick);
  return wager_info(m);
end $$;

create function public.wager_pay(p_match uuid, p_user uuid, p_nick text) returns void
language plpgsql security definer set search_path = public as $$
declare mt matches; n int;
begin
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

create function public.wager_join(p_match uuid, p_nick text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin perform wager_pay(p_match, uid_or_fail(), p_nick); return wager_info(p_match); end $$;

create function public.wager_info(p_match uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id',m.id,'code',m.code,'kind',m.kind,'stake',m.stake,'slots',m.slots,'rake',m.rake,'status',m.status,
    'creator',m.creator,'result',m.result,
    'players',coalesce((select jsonb_agg(jsonb_build_object('uid',p.user_id,'nick',p.nick,'team',p.team,'paid',p.paid,'payout',p.payout,'reported',p.reported_at is not null) order by p.joined_at)
      from match_players p where p.match_id = m.id),'[]'))
  from matches m where m.id = p_match $$;

-- Devolve tudo a todos (partida que não começou, empate, cancelada ou anulada).
create function public.wager_refund_all(p_match uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare p match_players;
begin
  for p in select * from match_players where match_id = p_match and paid > 0 loop
    perform post_tx('refund','refund:'||p_match||':'||p.user_id,p.user_id,p_match,jsonb_build_array(
      jsonb_build_object('a','escrow:'||p_match,'v',-p.paid), jsonb_build_object('a','wallet:'||p.user_id,'v',p.paid)));
    update match_players set payout = p.paid where match_id = p_match and user_id = p.user_id;
  end loop;
  update matches set status = p_status, settled_at = now() where id = p_match;
end $$;

-- Sair antes de começar: devolve sua parte. Se quem saiu criou a sala, cancela para todos.
create function public.wager_leave(p_match uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); mt matches; p match_players;
begin
  select * into mt from matches where id = p_match for update;
  if mt is null then raise exception 'partida não encontrada'; end if;
  if mt.status <> 'open' then return wager_info(p_match); end if;
  if mt.creator = u then perform wager_refund_all(p_match,'cancelled'); return wager_info(p_match); end if;
  select * into p from match_players where match_id = p_match and user_id = u;
  if p is null then return wager_info(p_match); end if;
  perform post_tx('refund','leave:'||p_match||':'||u||':'||extract(epoch from p.joined_at),u,p_match,jsonb_build_array(
    jsonb_build_object('a','escrow:'||p_match,'v',-p.paid), jsonb_build_object('a','wallet:'||u,'v',p.paid)));
  delete from match_players where match_id = p_match and user_id = u;
  return wager_info(p_match);
end $$;

-- Quem criou trava a aposta ao iniciar: confere que todos pagaram e grava as equipes.
-- p_teams = {"<uid>": 0, "<uid>": 1, ...}
create function public.wager_lock(p_match uuid, p_teams jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); mt matches; n int; k text; p match_players;
begin
  select * into mt from matches where id = p_match for update;
  if mt is null or mt.creator <> u then raise exception 'só quem criou a sala pode iniciar'; end if;
  if not (p_teams ? u::text) then raise exception 'quem criou precisa estar na partida'; end if;
  if mt.status = 'locked' then return wager_info(p_match); end if;
  if mt.status <> 'open' then raise exception 'aposta encerrada'; end if;
  -- quem pagou mas saiu da sala antes de começar recebe a parte de volta
  for p in select * from match_players where match_id = p_match and not (p_teams ? user_id::text) loop
    perform post_tx('refund','leave:'||p_match||':'||p.user_id||':'||extract(epoch from p.joined_at),p.user_id,p_match,jsonb_build_array(
      jsonb_build_object('a','escrow:'||p_match,'v',-p.paid), jsonb_build_object('a','wallet:'||p.user_id,'v',p.paid)));
    delete from match_players where match_id = p_match and user_id = p.user_id;
  end loop;
  select count(*) into n from match_players where match_id = p_match;
  if (select count(*) from jsonb_object_keys(p_teams)) <> n then raise exception 'todos os jogadores da sala precisam pagar a aposta'; end if;
  if mt.kind in ('duel','team') and n <> mt.slots then raise exception 'faltam jogadores pagarem (% de %)', n, mt.slots; end if;
  if n < 2 then raise exception 'precisa de pelo menos 2 jogadores'; end if;
  for k in select * from jsonb_object_keys(p_teams) loop
    update match_players set team = (p_teams->>k)::int where match_id = p_match and user_id = k::uuid;
    if not found then raise exception 'jogador sem pagamento na sala'; end if;
  end loop;
  if mt.kind = 'team' and (select count(distinct team) from match_players where match_id = p_match) <> 2 then raise exception 'equipes inválidas'; end if;
  if mt.kind = 'team' and exists(select 1 from match_players where match_id = p_match group by team having count(*) <> mt.slots / 2) then raise exception 'as duas equipes precisam ter o mesmo número de jogadores'; end if;
  update matches set status = 'locked', locked_at = now() where id = p_match;
  return wager_info(p_match);
end $$;

-- Paga o prêmio. Equipes/X1: result = {"winner": <equipe>|null}. FFA: {"kills":[{"killer":uid,"victim":uid},...]}
create function public.wager_settle(p_match uuid, p_result jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare mt matches; pot numeric; rake numeric; prize numeric; each numeric; n int; p match_players; legs jsonb := '[]'; paid_out numeric := 0;
        net numeric; claimed jsonb := '{}'; kl jsonb; killer uuid; victim uuid;
begin
  select * into mt from matches where id = p_match for update;
  if mt.status not in ('locked','disputed') then return; end if;
  pot := bal('escrow:'||p_match);
  if mt.kind in ('duel','team') then
    if p_result->'winner' is null or jsonb_typeof(p_result->'winner') = 'null' then perform wager_refund_all(p_match,'void'); update matches set result = p_result where id = p_match; return; end if;
    select count(*) into n from match_players where match_id = p_match and team = (p_result->>'winner')::int;
    if n = 0 then raise exception 'equipe vencedora inválida'; end if;
    rake := round(pot * mt.rake, 2); prize := pot - rake; each := floor(prize / n * 100) / 100;
    for p in select * from match_players where match_id = p_match loop
      if p.team = (p_result->>'winner')::int then
        legs := legs || jsonb_build_object('a','wallet:'||p.user_id,'v',each); paid_out := paid_out + each;
        update match_players set payout = each where match_id = p_match and user_id = p.user_id;
      else update match_players set payout = 0 where match_id = p_match and user_id = p.user_id; end if;
    end loop;
  else -- ffa: cada jogador vale (entrada - 20%); vai para quem o eliminou primeiro; quem não caiu recupera o seu
    net := floor(mt.stake * (1 - mt.rake) * 100) / 100;
    for kl in select * from jsonb_array_elements(coalesce(p_result->'kills','[]')) loop
      begin killer := (kl->>'killer')::uuid; victim := (kl->>'victim')::uuid; exception when others then continue; end;
      if killer = victim or claimed ? victim::text then continue; end if;
      if not exists(select 1 from match_players where match_id = p_match and user_id = killer)
         or not exists(select 1 from match_players where match_id = p_match and user_id = victim) then continue; end if;
      claimed := claimed || jsonb_build_object(victim::text, killer::text);
    end loop;
    update match_players set payout = 0 where match_id = p_match;
    for p in select * from match_players where match_id = p_match loop
      killer := coalesce((claimed->>p.user_id::text)::uuid, p.user_id);
      update match_players set payout = coalesce(payout,0) + net where match_id = p_match and user_id = killer;
    end loop;
    for p in select * from match_players where match_id = p_match and payout > 0 loop
      legs := legs || jsonb_build_object('a','wallet:'||p.user_id,'v',p.payout); paid_out := paid_out + p.payout;
    end loop;
  end if;
  legs := legs || jsonb_build_object('a','escrow:'||p_match,'v',-pot) || jsonb_build_object('a','house:rake','v',pot - paid_out);
  perform post_tx('prize','prize:'||p_match,null,p_match,legs,jsonb_build_object('code',mt.code,'kind',mt.kind,'result',p_result));
  update matches set status = 'settled', result = p_result, settled_at = now() where id = p_match;
end $$;

-- Compara dois resultados ignorando a ordem das eliminações duplicadas.
create function public.norm_result(r jsonb) returns jsonb language sql immutable as $$
  select case when r ? 'kills' then jsonb_build_object('kills', coalesce((
    select jsonb_agg(x order by (x->>'victim'), (x->>'killer')) from (
      select distinct on (k->>'victim') jsonb_build_object('killer',k->>'killer','victim',k->>'victim') x, ord
      from jsonb_array_elements(r->'kills') with ordinality as t(k,ord) order by k->>'victim', ord) s),'[]'))
  else jsonb_build_object('winner', r->'winner') end $$;

-- Cada jogador informa o resultado ao fim. Paga quando todos concordam;
-- se alguém discorda, a partida fica "em disputa" e o dinheiro continua no cofre.
create function public.wager_report(p_match uuid, p_result jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); mt matches; total int; done int; variants int; r jsonb;
begin
  select * into mt from matches where id = p_match for update;
  if mt is null then raise exception 'partida não encontrada'; end if;
  if mt.status <> 'locked' then return wager_info(p_match); end if;
  update match_players set report = norm_result(p_result), reported_at = now() where match_id = p_match and user_id = u and reported_at is null;
  if not found and not exists(select 1 from match_players where match_id = p_match and user_id = u) then raise exception 'você não está nesta aposta'; end if;
  select count(*), count(reported_at), count(distinct report) into total, done, variants from match_players where match_id = p_match;
  if variants > 1 then update matches set status = 'disputed' where id = p_match;
  elsif done = total then select report into r from match_players where match_id = p_match limit 1; perform wager_settle(p_match, r); end if;
  return wager_info(p_match);
end $$;

-- Rotina periódica: resolve partidas paradas.
--  * aberta há mais de 30 min sem começar: devolve tudo;
--  * travada há mais de 20 min com relatos que concordam (equipes/X1: precisa de ao menos 1 relato de quem perdeu): paga;
--  * travada há mais de 3 h sem relato: anula e devolve.
create function public.wager_housekeeping() returns void language plpgsql security definer set search_path = public as $$
declare mt matches; variants int; done int; r jsonb; loser_ok boolean;
begin
  for mt in select * from matches where status = 'open' and created_at < now() - interval '30 minutes' loop
    perform wager_refund_all(mt.id,'cancelled'); end loop;
  for mt in select * from matches where status = 'locked' and locked_at < now() - interval '20 minutes' loop
    select count(reported_at), count(distinct report) into done, variants from match_players where match_id = mt.id;
    if done = 0 then
      if mt.locked_at < now() - interval '3 hours' then perform wager_refund_all(mt.id,'void'); end if;
      continue; end if;
    if variants > 1 then update matches set status = 'disputed' where id = mt.id; continue; end if;
    select report into r from match_players where match_id = mt.id and reported_at is not null limit 1;
    if mt.kind = 'ffa' then loser_ok := done >= 2;
    else loser_ok := r->'winner' is null or jsonb_typeof(r->'winner') = 'null' or exists(select 1 from match_players where match_id = mt.id and reported_at is not null and team <> (r->>'winner')::int); end if;
    if loser_ok then perform wager_settle(mt.id, r);
    elsif mt.locked_at < now() - interval '3 hours' then update matches set status = 'disputed' where id = mt.id; end if;
  end loop;
end $$;

-- Para o suporte resolver disputas (só pelo painel / service role).
create function public.admin_resolve(p_match uuid, p_result jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if p_result is null then perform wager_refund_all(p_match,'void'); else perform wager_settle(p_match, norm_result(p_result)); end if;
  return wager_info(p_match);
end $$;

-- Crédito de depósito confirmado pelo provedor (chamado só pelas Edge Functions com service role).
create function public.credit_deposit(p_deposit uuid, p_provider_ref text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d deposits;
begin
  select * into d from deposits where id = p_deposit for update;
  if d is null then raise exception 'depósito não encontrado'; end if;
  if d.status = 'paid' then return jsonb_build_object('ok',true,'already',true); end if;
  perform post_tx('deposit','deposit:'||d.id,d.user_id,null,jsonb_build_array(
    jsonb_build_object('a','ext:'||d.provider,'v',-d.coins), jsonb_build_object('a','wallet:'||d.user_id,'v',d.coins)),
    jsonb_build_object('provider',d.provider,'test',d.test,'local',d.local_amount,'currency',d.currency,'fx',d.fx_rate));
  update deposits set status = 'paid', paid_at = now(), provider_ref = coalesce(p_provider_ref, provider_ref) where id = d.id;
  return jsonb_build_object('ok',true);
end $$;

-- ---------------------------------------------------------------- permissões
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function public.ensure_profile(text,text), public.wallet(), public.claim_daily(), public.history(int),
  public.buy_item(text,text,text), public.wager_create(text,text,numeric,text,int), public.wager_join(uuid,text),
  public.wager_info(uuid), public.wager_leave(uuid), public.wager_lock(uuid,jsonb), public.wager_report(uuid,jsonb),
  public.uid_or_fail(), public.norm_result(jsonb), public.bal(text)
  to authenticated;
-- bal() devolve só números de contas; o jogador já vê o próprio saldo pelo wallet(). Para não expor saldos alheios:
revoke execute on function public.bal(text) from authenticated;
