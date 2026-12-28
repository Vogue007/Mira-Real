-- Indique e ganhe: comissões do indicador direto (ativação, depósitos e vitórias privadas) e saque semanal.
-- Nasce DESLIGADO (aff_config.mode = 'off'). Instalar não paga nada, não lê o passado e não muda carteira, taxa nem saque que já existem.
--
-- Como funciona: gatilhos leem o que já foi gravado (depósito pago, desafio privado pago, rodada da Arena Real encerrada) e anotam um
-- evento. O evento é tratado na mesma hora; se falhar, fica guardado e a rotina tenta de novo. Um erro aqui nunca impede um depósito
-- nem um prêmio. Valores em centavos de NC inteiros (bigint); o livro-caixa é o de sempre (post_tx).
-- Contas: aff:<origem>:<usuário> disponível, affp:<origem>:<usuário> pendente, affhold:<saque> reservado,
-- house:affiliate (despesa da plataforma: ativação e depósitos), house:rake (a taxa privada já cobrada, de onde saem os 10%).
begin;

-- ---------------------------------------------------------------- política e chave geral
-- Uma política nunca é editada: mudar as regras é gravar outra. Cada indicado fica com a que valia no primeiro evento dele.
create table public.aff_policies(
  id int generated always as identity primary key,
  name text not null unique,
  cpa_cents bigint not null check (cpa_cents >= 0),
  cpa_deposit_cents bigint not null check (cpa_deposit_cents > 0),
  cpa_rounds int not null check (cpa_rounds > 0),
  block_cents bigint not null check (block_cents > 0),
  block_reward_cents bigint not null check (block_reward_cents >= 0),
  first_block text not null check (first_block in ('included','cpa_only')), -- included: piso(total/50). cpa_only: máximo(0, piso(total/50) - 1)
  blocks_need_cpa boolean not null default false,                           -- true: a recorrência só começa depois da ativação
  win_bps int not null check (win_bps between 0 and 10000),                 -- parte da taxa privada, em pontos-base (1000 = 10%)
  hold_days int not null default 0 check (hold_days between 0 and 180),     -- dias em "pendente" antes de poder sacar
  created_at timestamptz not null default now()
);
insert into public.aff_policies(name,cpa_cents,cpa_deposit_cents,cpa_rounds,block_cents,block_reward_cents,first_block,win_bps) values
  ('simulacao-1-primeiro-bloco-incluso',500,5000,5,5000,100,'included',1000),
  ('simulacao-1-primeiro-bloco-so-ativacao',500,5000,5,5000,100,'cpa_only',1000);

create table public.aff_config(
  id int primary key default 1 check (id = 1),
  mode text not null default 'off' check (mode in ('off','test','real')),
  policy_id int not null references public.aff_policies,
  tz text,                          -- fuso do negócio. Vazio: ninguém pede saque
  confirmed_at timestamptz,         -- quando o dono confirmou política e fuso para dinheiro real
  real_payouts boolean not null default false check (not real_payouts), -- pagamento real ainda não existe: a trava só sai com outra migração
  public_key_hash text,             -- sha256 da chave do servidor da Arena Pública
  check (mode <> 'real' or (tz is not null and confirmed_at is not null))
);
insert into public.aff_config(policy_id) values((select id from public.aff_policies where first_block = 'included'));

-- ---------------------------------------------------------------- vínculo: a tabela referrals, que já existe, com travas
create function public.aff_link_guard() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' then
    if new.referred is distinct from old.referred or new.referrer is distinct from old.referrer then raise exception 'o indicador não pode ser trocado'; end if;
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('aff:links',0)); -- duas inscrições cruzadas ao mesmo tempo não fecham um ciclo
  if new.referred = new.referrer or exists(
    with recursive up(id) as (select new.referrer union select r.referrer from referrals r join up on r.referred = up.id)
    select 1 from up where id = new.referred) then raise exception 'convite inválido: ciclo de indicação'; end if;
  return new;
end $$;
create trigger aff_link_guard before insert or update on public.referrals for each row execute function public.aff_link_guard();

-- ---------------------------------------------------------------- tabelas
create table public.aff_progress(
  referred uuid primary key references auth.users,
  referrer uuid not null references auth.users,
  policy_id int not null references public.aff_policies,
  cpa text not null default 'open' check (cpa in ('open','granted','reversed')),
  created_at timestamptz not null default now()
);
create index on public.aff_progress(referrer);

create table public.aff_events(
  id bigint generated always as identity primary key,
  key text not null unique,        -- um acontecimento oficial = uma linha
  kind text not null check (kind in ('deposit','reversal','room','arena','public')),
  data jsonb not null,
  mode text not null,
  status text not null default 'pending' check (status in ('pending','done','ignored')),
  note text, tries int not null default 0,
  at timestamptz not null default now()
);
create index on public.aff_events(id) where status = 'pending';

create table public.aff_deposits(
  id uuid primary key references public.deposits,
  referred uuid not null references public.aff_progress,
  cents bigint not null check (cents > 0),
  at timestamptz not null default now()
);
create index on public.aff_deposits(referred);
create table public.aff_deposit_reversals(
  key text primary key,
  deposit_id uuid not null references public.aff_deposits,
  cents bigint not null check (cents > 0),
  reason text not null,
  at timestamptz not null default now()
);
create index on public.aff_deposit_reversals(deposit_id);

-- round_key = identificação oficial da partida + número da rodada, sem o modo: a mesma rodada em dois modos conta uma vez.
create table public.aff_rounds(
  referred uuid not null references public.aff_progress,
  round_key text not null,
  mode text not null check (mode in ('arena_real','privado_arena','privado_camera','arena_publica')),
  at timestamptz not null default now(),
  primary key (referred, round_key)
);

create table public.aff_payouts(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users,
  mode text not null check (mode in ('test','real')),
  cents bigint not null check (cents >= 0),
  status text not null default 'reserved' check (status in ('reserved','processing','paid','failed','returned','cancelled')),
  request_on date not null, pay_on date not null, tz text not null,
  requested_at timestamptz not null, due_at timestamptz not null,
  sent_at timestamptz, closed_at timestamptz,
  attempts int not null default 0,
  uncertain boolean not null default false,  -- o provedor não respondeu com clareza: só conferindo se repete
  provider_ref text unique,
  note text
);
create unique index aff_payouts_one_per_friday on public.aff_payouts(user_id, request_on) where status not in ('failed','cancelled');
create index on public.aff_payouts(due_at) where status = 'reserved';

create table public.aff_commissions(
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('cpa','deposit','win')),
  referrer uuid not null references auth.users,
  referred uuid not null references public.aff_progress,
  source text not null,                       -- 'cpa', 'block:<n>:<geração>' ou 'room:<partida>'
  cents bigint not null check (cents > 0),
  mode text not null check (mode in ('test','real')),
  policy_id int not null references public.aff_policies,
  status text not null check (status in ('pending','available','reserved','reversed')), -- reserved: ligada a um saque; o estado do saque diz o resto
  payout_id uuid references public.aff_payouts,
  event_id bigint references public.aff_events,
  created_at timestamptz not null default now(),
  available_at timestamptz not null,
  unique (kind, referred, source),
  check (referrer <> referred), check ((status = 'reserved') = (payout_id is not null))
);
create unique index aff_one_cpa on public.aff_commissions(referred) where kind = 'cpa';
create index on public.aff_commissions(referrer, created_at desc);
create index on public.aff_commissions(payout_id);
create index on public.aff_commissions(available_at) where status = 'pending';

-- Estornos: 'done' lançou o contrário no livro-caixa. 'review' espera a equipe, porque o valor já foi enviado ou pago.
create table public.aff_adjustments(
  id bigint generated always as identity primary key,
  commission_id uuid not null references public.aff_commissions,
  cents bigint not null check (cents > 0),
  reason text not null,
  state text not null check (state in ('done','review','absorbed','recovered','cancelled')),
  note text, decided_by uuid, decided_at timestamptz,
  at timestamptz not null default now()
);
create unique index aff_one_open_adjustment on public.aff_adjustments(commission_id) where state <> 'cancelled';

create table public.aff_test_clock(user_id uuid primary key references auth.users on delete cascade, at timestamptz not null);

do $$ declare t text; begin
  foreach t in array array['aff_policies','aff_config','aff_progress','aff_events','aff_deposits','aff_deposit_reversals','aff_rounds','aff_payouts','aff_commissions','aff_adjustments','aff_test_clock'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop; end $$;

create function public.aff_frozen() returns trigger language plpgsql as $$ begin raise exception 'histórico não se edita nem se apaga'; end $$;
create trigger aff_policies_ro before update or delete on public.aff_policies for each row execute function public.aff_frozen();
create trigger aff_deposits_ro before update or delete on public.aff_deposits for each row execute function public.aff_frozen();
create trigger aff_reversals_ro before update or delete on public.aff_deposit_reversals for each row execute function public.aff_frozen();
create trigger aff_rounds_ro before update or delete on public.aff_rounds for each row execute function public.aff_frozen();
create trigger aff_commissions_keep before delete on public.aff_commissions for each row execute function public.aff_frozen();
create trigger aff_adjustments_keep before delete on public.aff_adjustments for each row execute function public.aff_frozen();
create trigger aff_payouts_keep before delete on public.aff_payouts for each row execute function public.aff_frozen();

-- ---------------------------------------------------------------- base
-- O modo em uso. Teste nunca roda em banco com dinheiro real, e o modo real nunca roda com moedas sem valor.
create function public.aff_mode() returns text language sql stable security definer set search_path = public, pg_temp as $$
  select case when c.mode = 'test' and not s.real_money then 'test' when c.mode = 'real' and s.real_money then 'real' else 'off' end
  from aff_config c, settings s where c.id = 1 and s.id = 1 $$;
create function public.aff_nc(p_cents bigint) returns numeric language sql immutable as $$ select round(p_cents::numeric / 100, 2) $$;
-- Relógio: o do banco. Só no modo de teste uma conta pode simular outra data.
create function public.aff_now(p_user uuid default null) returns timestamptz language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select at from aff_test_clock where user_id = p_user and aff_mode() = 'test'), now()) $$;
-- Tudo o que mexe no dinheiro de um indicador passa por esta fila, uma transação por vez, sempre na mesma ordem.
create function public.aff_lock(p_users uuid[]) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid; begin
  for u in select distinct x from unnest(p_users) x where x is not null order by x loop perform pg_advisory_xact_lock(hashtextextended('aff:'||u,0)); end loop; end $$;
create function public.aff_house(p_kind text) returns text language sql immutable as $$ select case p_kind when 'win' then 'house:rake' else 'house:affiliate' end $$;

create function public.aff_grant(p_kind text, p_referred uuid, p_source text, p_cents bigint, p_event bigint, p_mode text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare g aff_progress; hold int; c uuid;
begin
  if p_cents <= 0 then return; end if;
  select * into g from aff_progress where referred = p_referred;
  select hold_days into hold from aff_policies where id = g.policy_id;
  insert into aff_commissions(kind,referrer,referred,source,cents,mode,policy_id,status,event_id,created_at,available_at)
    values(p_kind,g.referrer,p_referred,p_source,p_cents,p_mode,g.policy_id,case when hold > 0 then 'pending' else 'available' end,p_event,aff_now(g.referrer),aff_now(g.referrer) + make_interval(days => hold))
    on conflict do nothing returning id into c;
  if c is null then return; end if;
  -- meta sem o indicado: o indicador pode ler as próprias transações
  perform post_tx('affiliate','aff:'||c,g.referrer,null,jsonb_build_array(
    jsonb_build_object('a',aff_house(p_kind),'v',-aff_nc(p_cents)),
    jsonb_build_object('a',case when hold > 0 then 'affp:' else 'aff:' end||p_kind||':'||g.referrer,'v',aff_nc(p_cents))),
    jsonb_build_object('kind',p_kind,'commission',c,'mode',p_mode));
end $$;

-- Desfaz uma comissão com o lançamento contrário. Se o valor já saiu para pagamento, abre revisão e não mexe em saldo nenhum.
create function public.aff_reverse(p_commission uuid, p_reason text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare c aff_commissions; p aff_payouts; src text;
begin
  select * into c from aff_commissions where id = p_commission for update;
  if c.id is null or c.status = 'reversed' then return 'done'; end if;
  if exists(select 1 from aff_adjustments where commission_id = c.id and state <> 'cancelled') then return 'review'; end if;
  if c.status = 'reserved' then
    select * into p from aff_payouts where id = c.payout_id for update;
    if p.status <> 'reserved' then
      insert into aff_adjustments(commission_id,cents,reason,state,at) values(c.id,c.cents,p_reason,'review',aff_now(c.referrer)); return 'review'; end if;
    src := 'affhold:'||p.id;
    update aff_payouts set cents = cents - c.cents, status = case when cents = c.cents then 'cancelled' else status end,
      closed_at = case when cents = c.cents then now() end, note = 'valor reduzido por estorno' where id = p.id;
  else src := case c.status when 'pending' then 'affp:' else 'aff:' end||c.kind||':'||c.referrer; end if;
  perform post_tx('affiliate_back','aff_back:'||c.id,c.referrer,null,jsonb_build_array(
    jsonb_build_object('a',src,'v',-aff_nc(c.cents)), jsonb_build_object('a',aff_house(c.kind),'v',aff_nc(c.cents))),
    jsonb_build_object('kind',c.kind,'commission',c.id,'reason',p_reason));
  update aff_commissions set status = 'reversed', payout_id = null where id = c.id;
  insert into aff_adjustments(commission_id,cents,reason,state,at) values(c.id,c.cents,p_reason,'done',aff_now(c.referrer));
  return 'done';
end $$;

-- Total confirmado do indicado, já sem o que foi estornado.
create function public.aff_total(p_referred uuid) returns bigint language sql stable security definer set search_path = public, pg_temp as $$
  select (coalesce((select sum(cents) from aff_deposits where referred = p_referred),0)
    - coalesce((select sum(r.cents) from aff_deposit_reversals r join aff_deposits d on d.id = r.deposit_id where d.referred = p_referred),0))::bigint $$;

-- Reavalia ativação e blocos de um indicado. Calcula o direito acumulado e lança só a diferença.
create function public.aff_eval(p_referred uuid, p_event bigint, p_mode text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare g aff_progress; r aff_policies; total bigint; due int; have int; n int; gen int; c record;
begin
  select * into g from aff_progress where referred = p_referred for update;
  select * into r from aff_policies where id = g.policy_id;
  total := aff_total(p_referred);
  -- ativação: uma por indicado, para sempre
  if g.cpa = 'open' and total >= r.cpa_deposit_cents and (select count(*) from aff_rounds where referred = p_referred) >= r.cpa_rounds then
    perform aff_grant('cpa',p_referred,'cpa',r.cpa_cents,p_event,p_mode);
    update aff_progress set cpa = 'granted' where referred = p_referred; g.cpa := 'granted';
  elsif g.cpa = 'granted' then
    select id into c from aff_commissions where kind = 'cpa' and referred = p_referred;
    if c.id is not null and total < r.cpa_deposit_cents then
      if aff_reverse(c.id,'estorno de depósito') = 'done' then update aff_progress set cpa = 'reversed' where referred = p_referred; g.cpa := 'reversed'; end if;
    elsif c.id is not null then
      update aff_adjustments set state = 'cancelled', note = 'a condição voltou a ser cumprida', decided_at = now() where commission_id = c.id and state in ('review','absorbed');
    end if;
  end if;
  -- blocos completos
  due := greatest(0, total / r.block_cents - case r.first_block when 'cpa_only' then 1 else 0 end);
  have := (select count(*) from aff_commissions where kind = 'deposit' and referred = p_referred and status <> 'reversed');
  if due < have then
    for c in select id from aff_commissions where kind = 'deposit' and referred = p_referred and status <> 'reversed' and split_part(source,':',2)::int > due order by split_part(source,':',2)::int desc loop
      perform aff_reverse(c.id,'estorno de depósito'); end loop;
  else
    update aff_adjustments a set state = 'cancelled', note = 'a condição voltou a ser cumprida', decided_at = now() from aff_commissions k
      where k.id = a.commission_id and k.kind = 'deposit' and k.referred = p_referred and a.state in ('review','absorbed');
  end if;
  if r.blocks_need_cpa and g.cpa <> 'granted' then return; end if;
  for n in 1..due loop
    if exists(select 1 from aff_commissions where kind = 'deposit' and referred = p_referred and status <> 'reversed' and source like 'block:'||n||':%') then continue; end if;
    gen := (select count(*) from aff_commissions where kind = 'deposit' and referred = p_referred and source like 'block:'||n||':%');
    perform aff_grant('deposit',p_referred,'block:'||n||':'||gen,r.block_reward_cents,p_event,p_mode);
  end loop;
end $$;

-- ---------------------------------------------------------------- eventos
create function public.aff_join(p_user uuid) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare r uuid; begin
  select referrer into r from referrals where referred = p_user;
  if r is null then return false; end if; -- sem indicador não há comissão
  insert into aff_progress(referred,referrer,policy_id) values(p_user,r,(select policy_id from aff_config where id = 1)) on conflict do nothing;
  return true;
end $$;

create function public.aff_process(p_event bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare e aff_events; users uuid[]; u uuid; k int; n int := 0; v bigint; src text; why text;
begin
  select * into e from aff_events where id = p_event for update;
  if e.id is null or e.status <> 'pending' then return; end if;
  if e.kind <> 'reversal' and aff_mode() <> e.mode then raise exception 'indicações: o modo mudou'; end if;
  src := e.data->>'ref';
  users := array(select distinct x::uuid from jsonb_array_elements_text(e.data->'users') x);
  perform aff_lock(array(select referrer from referrals where referred = any(users)));
  foreach u in array array(select x from unnest(users) x order by x) loop
    if not aff_join(u) then continue; end if;
    n := n + 1;
    if e.kind = 'deposit' then
      -- o valor é o que entrou na carteira, lido do livro-caixa
      select round(sum(l.amount) * 100)::bigint into v from ledger_tx t join ledger_entries l on l.tx_id = t.id where t.ref = 'deposit:'||src and l.account = 'wallet:'||u;
      if coalesce(v,0) <= 0 then raise exception 'indicações: depósito sem crédito no livro-caixa'; end if;
      insert into aff_deposits(id,referred,cents) values(src::uuid,u,v) on conflict do nothing;
      perform aff_eval(u,e.id,e.mode);
    elsif e.kind = 'reversal' then
      select d.cents - coalesce((select sum(x.cents) from aff_deposit_reversals x where x.deposit_id = d.id),0) into v from aff_deposits d where d.id = src::uuid;
      v := least(v, coalesce((e.data->>'cents')::bigint, v));
      if coalesce(v,0) <= 0 then why := 'nada a estornar'; continue; end if;
      insert into aff_deposit_reversals(key,deposit_id,cents,reason) values(e.key,src::uuid,v,e.data->>'reason') on conflict do nothing;
      perform aff_eval(u,e.id,e.mode);
    else
      -- rodadas concluídas por esta pessoa: sem 'left', todas; com 'left', só as anteriores à saída
      for k in 1..coalesce((e.data->>'rounds')::int,0) loop
        if e.data->'left' ? u::text and k >= (e.data->'left'->>u::text)::int then exit; end if;
        insert into aff_rounds(referred,round_key,mode) values(u,src||':'||k,e.data->>'mode') on conflict do nothing;
      end loop;
      perform aff_eval(u,e.id,e.mode);
      if e.kind = 'room' then
        -- a taxa deste vencedor, como o desafio privado lançou. Nada é cobrado de novo.
        select -round(sum(l.amount) * 100)::bigint into v from ledger_tx t join ledger_entries l on l.tx_id = t.id
          where t.ref = 'room:prize:'||src and l.account = 'wallet:'||u and l.amount < 0;
        perform aff_grant('win',u,'room:'||src,coalesce(v,0) * (select p.win_bps from aff_progress g join aff_policies p on p.id = g.policy_id where g.referred = u) / 10000,e.id,e.mode); -- divisão inteira: a fração fica com a empresa
      end if;
    end if;
  end loop;
  update aff_events set status = case when n = 0 or why is not null then 'ignored' else 'done' end, note = case when n = 0 then 'sem indicador' else why end, tries = tries + 1 where id = e.id;
end $$;

-- Anota e trata. Nunca devolve erro a quem chamou: o depósito ou o prêmio seguem, e a rotina repete o que faltou.
create function public.aff_emit(p_kind text, p_key text, p_data jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m text; i bigint;
begin
  begin
    m := aff_mode(); if m = 'off' and p_kind <> 'reversal' then return; end if; -- desligado: não fica nada para pagar depois
    insert into aff_events(key,kind,data,mode) values(p_key,p_kind,p_data,m) on conflict (key) do nothing returning id into i;
    if i is null then return; end if;
  exception when others then raise warning 'indicações: % (%)', sqlerrm, p_key; return; end;
  begin perform aff_process(i);
  exception when others then update aff_events set tries = tries + 1, note = left(sqlerrm,300) where id = i; end;
end $$;

create function public.aff_on_deposit() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status = 'paid' and (tg_op = 'INSERT' or old.status <> 'paid') and not (new.test and aff_mode() = 'real') then -- depósito de teste não vale com dinheiro real
    perform aff_emit('deposit','deposit:'||new.id,jsonb_build_object('ref',new.id,'users',jsonb_build_array(new.user_id))); end if;
  return null;
exception when others then raise warning 'indicações: % (%)', sqlerrm, new.id; return null; -- nunca impede o pagamento
end $$;

-- Desafio privado pago. As rodadas vêm do placar do servidor (detail.rounds): a melhor de 3 tem 2 ou 3.
create function public.aff_on_room() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare d jsonb := coalesce(new.detail,'{}'); known boolean;
begin
  if new.status = 'settled' and old.status <> 'settled' then
    known := jsonb_typeof(d->'left') = 'object'; -- quem saiu no meio e em que rodada
    perform aff_emit('room','room:'||new.id,jsonb_build_object('ref',new.id,'mode',case new.world when 'camera' then 'privado_camera' else 'privado_arena' end,
      'rounds',case when jsonb_typeof(d->'rounds') = 'array' and (known or new.slots = 2) then jsonb_array_length(d->'rounds') else 0 end, -- em equipe, sem saber quem saiu, nenhuma rodada conta
      'left',case when known then d->'left' else '{}' end,
      'users',(select coalesce(jsonb_agg(user_id),'[]') from room_real_seats where match_id = new.id and state = 'settled')));
  end if;
  return null;
exception when others then raise warning 'indicações: % (%)', sqlerrm, new.id; return null; -- nunca impede o pagamento
end $$;

-- Arena Real: a rodada inteira conta uma vez por pessoa, mesmo com várias entradas. Quem saiu ou recebeu de volta não conta; sozinho também não.
create function public.aff_on_arena() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare us jsonb;
begin
  if new.status = 'settled' and old.status <> 'settled' then
    select coalesce(jsonb_agg(distinct user_id),'[]') into us from arena_real_lives where round_id = new.id and state in ('settled','out');
    if jsonb_array_length(us) >= 2 then perform aff_emit('arena','arena:'||new.id,jsonb_build_object('ref',new.id,'mode','arena_real','rounds',1,'users',us)); end if;
  end if;
  return null;
exception when others then raise warning 'indicações: % (%)', sqlerrm, new.id; return null; -- nunca impede o pagamento
end $$;

-- Liga os gatilhos nas tabelas que existem neste banco. Rodar de novo depois de instalar um modo que faltava.
create function public.aff_attach() returns text[] language plpgsql security definer set search_path = public, pg_temp as $$
declare done text[] := '{}';
begin
  drop trigger if exists aff_deposit on deposits; create trigger aff_deposit after insert or update of status on deposits for each row execute function aff_on_deposit(); done := done || 'depósitos'::text;
  if to_regclass('public.arena_real_rounds') is not null then
    drop trigger if exists aff_arena on arena_real_rounds; create trigger aff_arena after update of status on arena_real_rounds for each row execute function aff_on_arena(); done := done || 'arena real'::text; end if;
  if to_regclass('public.room_real_matches') is not null then
    drop trigger if exists aff_room on room_real_matches; create trigger aff_room after update of status on room_real_matches for each row execute function aff_on_room(); done := done || 'desafio privado'::text; end if;
  return done;
end $$;
select public.aff_attach();

-- Arena Pública: fica fora deste banco. O servidor dela avisa cada partida concluída, com a própria chave. p_users: só quem concluiu.
create function public.aff_public_round(p_match text, p_users uuid[], p_demo boolean) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare k text := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-arena-key'; h text := (select public_key_hash from aff_config where id = 1);
begin
  if h is null or k is null or encode(sha256(convert_to(k,'UTF8')),'hex') <> h then raise exception 'indicações: acesso negado'; end if;
  if p_match is null or p_match !~ '^[\w-]{6,80}$' or p_users is null or p_demo is null then raise exception 'indicações: rodada inválida'; end if;
  if aff_mode() = 'off' or (p_demo and aff_mode() = 'real') or (select count(distinct x) from unnest(p_users) x) < 2 then return false; end if;
  perform aff_emit('public','public:'||p_match,jsonb_build_object('ref',p_match,'mode','arena_publica','rounds',1,'users',to_jsonb(p_users)));
  return true;
end $$;

-- Estorno ou chargeback de um depósito, total (sem p_cents) ou parcial. Trata só as comissões: a carteira do indicado é outro assunto.
create function public.aff_deposit_reversed(p_deposit uuid, p_key text, p_reason text, p_cents bigint default null) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform admin_guard('indicacao_estorno', p_deposit::text, jsonb_build_object('chave',p_key,'centavos',p_cents,'motivo',p_reason));
  if length(coalesce(p_key,'')) < 4 or length(btrim(coalesce(p_reason,''))) < 3 or p_cents <= 0 then raise exception 'estorno inválido'; end if;
  if not exists(select 1 from aff_deposits where id = p_deposit) then return 'ignored'; end if;
  perform aff_emit('reversal','reversal:'||p_key,jsonb_build_object('ref',p_deposit,'cents',p_cents,'reason',p_reason,'users',(select jsonb_build_array(referred) from aff_deposits where id = p_deposit)));
  return (select status from aff_events where key = 'reversal:'||p_key);
end $$;

-- ---------------------------------------------------------------- saque semanal
create function public.aff_friday(p_day date) returns date language sql immutable as $$ select p_day + ((5 - extract(isodow from p_day)::int + 7) % 7) $$;

-- Passa de pendente para disponível o que já cumpriu a espera.
create function public.aff_release(p_user uuid default null) returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid; c aff_commissions; n int := 0;
begin
  for u in select distinct referrer from aff_commissions where status = 'pending' and available_at <= aff_now(referrer) and (p_user is null or referrer = p_user) order by 1 loop
    perform aff_lock(array[u]);
    for c in select * from aff_commissions where referrer = u and status = 'pending' and available_at <= aff_now(referrer) order by id for update loop
      perform post_tx('affiliate_free','aff_free:'||c.id,u,null,jsonb_build_array(jsonb_build_object('a','affp:'||c.kind||':'||u,'v',-aff_nc(c.cents)), jsonb_build_object('a','aff:'||c.kind||':'||u,'v',aff_nc(c.cents))), jsonb_build_object('commission',c.id));
      update aff_commissions set status = 'available' where id = c.id; n := n + 1;
    end loop;
  end loop;
  return n;
end $$;

-- Pedido de sexta-feira: reserva tudo o que está disponível agora. p_cents e p_pay_on são o que a tela mostrou; se mudou, a pessoa confirma de novo.
create function public.aff_payout_request(p_cents bigint, p_pay_on date) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); m text := aff_mode(); z text := (select tz from aff_config where id = 1); t timestamptz; d date; p aff_payouts; v bigint; legs jsonb; i uuid := gen_random_uuid();
begin
  if m = 'off' then raise exception 'o programa Indique e ganhe está desligado'; end if;
  if m = 'real' then raise exception 'saques de indicação ainda não estão liberados'; end if;
  if z is null then raise exception 'saque indisponível: falta definir o fuso do programa'; end if;
  perform aff_lock(array[u]);
  t := aff_now(u); d := (t at time zone z)::date;
  select * into p from aff_payouts where user_id = u and request_on = d and status not in ('failed','cancelled');
  if p.id is not null then return jsonb_build_object('id',p.id,'cents',p.cents,'pay_on',p.pay_on,'already',true); end if;
  if extract(isodow from d) <> 5 then raise exception 'o pedido é feito na sexta-feira. Próxima: %', to_char(aff_friday(d),'DD/MM/YYYY'); end if;
  select coalesce(sum(cents),0) into v from aff_commissions where referrer = u and status = 'available' and mode = m;
  if v = 0 then raise exception 'não há comissão disponível para saque'; end if;
  if p_cents is distinct from v or p_pay_on is distinct from d + 7 then raise exception 'o valor ou a data mudou: confira e confirme de novo'; end if;
  insert into aff_payouts(id,user_id,mode,cents,request_on,pay_on,tz,requested_at,due_at) values(i,u,m,v,d,d + 7,z,t,(d + 7)::timestamp at time zone z);
  select jsonb_agg(jsonb_build_object('a','aff:'||kind||':'||u,'v',-aff_nc(s))) into legs from (select kind, sum(cents)::bigint s from aff_commissions where referrer = u and status = 'available' and mode = m group by kind order by kind) x;
  perform post_tx('affiliate_hold','aff_hold:'||i,u,null,legs || jsonb_build_object('a','affhold:'||i,'v',aff_nc(v)),jsonb_build_object('payout',i));
  update aff_commissions set status = 'reserved', payout_id = i where referrer = u and status = 'available' and mode = m;
  return jsonb_build_object('id',i,'cents',v,'pay_on',d + 7,'already',false);
end $$;

-- Lote: entrega cada saque vencido UMA vez. Rodar de novo, ou depois de reiniciar, não devolve o que já saiu.
create function public.aff_payout_batch() returns table(id uuid, cents bigint, idempotency_key text)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform admin_guard();
  if aff_mode() <> 'test' then raise exception 'pagamentos reais desligados'; end if;
  return query update aff_payouts p set status = 'processing', sent_at = now(), attempts = 1
    where p.id in (select x.id from aff_payouts x where x.status = 'reserved' and x.mode = 'test' and x.due_at <= aff_now(x.user_id) order by x.due_at, x.id for update skip locked) and p.status = 'reserved'
    returning p.id, p.cents, 'aff:'||p.id;
end $$;

-- Resposta do provedor. 'paid' exige o comprovante; 'unknown' trava até alguém conferir; repetir a mesma resposta não muda nada.
create function public.aff_payout_result(p_id uuid, p_result text, p_ref text default null, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p aff_payouts; legs jsonb;
begin
  perform admin_guard('indicacao_saque', p_id::text, jsonb_build_object('resultado',p_result,'comprovante',p_ref,'nota',p_note));
  if p_result is null or p_result not in ('paid','failed','unknown','absent','returned') then raise exception 'resposta inválida'; end if;
  perform aff_lock(array[(select user_id from aff_payouts where id = p_id)]);
  select * into p from aff_payouts where id = p_id for update;
  if p.id is null then raise exception 'saque não encontrado'; end if;
  if p.mode <> 'test' or aff_mode() <> 'test' then raise exception 'pagamentos reais desligados'; end if;
  if p_result = 'paid' then
    if length(btrim(coalesce(p_ref,''))) < 4 then raise exception 'falta o comprovante do provedor'; end if;
    if p.status = 'paid' then
      if p.provider_ref <> p_ref then raise exception 'este saque já foi pago com outro comprovante: confira se houve pagamento em dobro'; end if;
      return jsonb_build_object('status','paid','already',true); end if;
    if p.status <> 'processing' then raise exception 'este saque não está em processamento'; end if;
    perform post_tx('affiliate_paid','aff_paid:'||p.id,p.user_id,null,jsonb_build_array(jsonb_build_object('a','affhold:'||p.id,'v',-aff_nc(p.cents)), jsonb_build_object('a','ext:affiliate_out','v',aff_nc(p.cents))),jsonb_build_object('payout',p.id,'ref',p_ref));
    update aff_payouts set status = 'paid', provider_ref = p_ref, uncertain = false, closed_at = now() where id = p.id;
  elsif p_result = 'unknown' then
    if p.status <> 'processing' then raise exception 'este saque não está em processamento'; end if;
    update aff_payouts set uncertain = true, note = p_note where id = p.id;
  elsif p_result = 'absent' then -- o provedor confirmou que não existe pagamento com a nossa chave: pode mandar de novo, com a mesma chave
    if p.status <> 'processing' or not p.uncertain then raise exception 'só um saque sem resposta clara pode ser repetido'; end if;
    update aff_payouts set uncertain = false, attempts = attempts + 1, sent_at = now(), note = p_note where id = p.id;
    return jsonb_build_object('status','processing','idempotency_key','aff:'||p.id);
  else -- failed (não saiu) ou returned (saiu e voltou): o valor volta a ficar disponível, na origem dele
    if p.status = p_result then return jsonb_build_object('status',p.status,'already',true); end if;
    if p.status <> (case p_result when 'failed' then 'processing' else 'paid' end) then raise exception 'este saque não pode receber essa resposta'; end if;
    if p_result = 'failed' and p.uncertain then raise exception 'resposta incerta: confira com o provedor antes'; end if;
    select jsonb_agg(jsonb_build_object('a','aff:'||kind||':'||p.user_id,'v',aff_nc(s))) into legs from (select kind, sum(cents)::bigint s from aff_commissions where payout_id = p.id group by kind order by kind) x;
    perform post_tx('affiliate_back','aff_'||p_result||':'||p.id,p.user_id,null,legs || jsonb_build_object('a',case p_result when 'failed' then 'affhold:'||p.id else 'ext:affiliate_out' end,'v',-aff_nc(p.cents)),jsonb_build_object('payout',p.id,'result',p_result));
    update aff_commissions set status = 'available', payout_id = null where payout_id = p.id;
    update aff_payouts set status = p_result, note = p_note, closed_at = now() where id = p.id;
    -- comissão que estava em revisão porque o valor tinha saído: voltou, então o estorno já pode ser feito
    declare a record; begin
      for a in select j.id, j.commission_id, j.reason from aff_adjustments j join aff_commissions k on k.id = j.commission_id where k.referrer = p.user_id and k.status = 'available' and j.state = 'review' loop
        update aff_adjustments set state = 'cancelled', note = 'o valor voltou: estorno feito no livro-caixa', decided_at = now() where id = a.id;
        perform aff_reverse(a.commission_id, a.reason);
        update aff_progress g set cpa = 'reversed' from aff_commissions k where k.id = a.commission_id and k.kind = 'cpa' and g.referred = k.referred;
      end loop; end;
  end if;
  return jsonb_build_object('status',(select status from aff_payouts where id = p.id));
end $$;

-- ---------------------------------------------------------------- telas do jogador
create function public.aff_state(c public.aff_commissions, p public.aff_payouts) returns text language sql immutable as $$
  select case when c.status <> 'reserved' then c.status else p.status end $$;
create function public.aff_mask(p_nick text) returns text language sql immutable as $$
  select case when coalesce(p_nick,'') = '' then 'Jogador' else left(p_nick, case when length(p_nick) > 3 then 2 else 1 end)||'•••' end $$;

create function public.aff_home() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); m text := aff_mode(); c aff_config; r aff_policies; d date;
begin
  if m = 'off' then return jsonb_build_object('mode','off'); end if;
  perform aff_release(u);
  select * into c from aff_config where id = 1; select * into r from aff_policies where id = c.policy_id;
  d := (aff_now(u) at time zone c.tz)::date;
  return jsonb_build_object('mode',m,'code',my_ref_code(),
    'policy',jsonb_build_object('cpa',r.cpa_cents,'cpa_deposit',r.cpa_deposit_cents,'cpa_rounds',r.cpa_rounds,'block',r.block_cents,'block_reward',r.block_reward_cents,'first_block',r.first_block,'blocks_need_cpa',r.blocks_need_cpa,'win_bps',r.win_bps,'hold_days',r.hold_days),
    'origins',(select jsonb_object_agg(k, (select jsonb_build_object(
        'pending',coalesce(sum(x.cents) filter (where s = 'pending'),0),'available',coalesce(sum(x.cents) filter (where s = 'available'),0),
        'reserved',coalesce(sum(x.cents) filter (where s = 'reserved'),0),'processing',coalesce(sum(x.cents) filter (where s = 'processing'),0),'paid',coalesce(sum(x.cents) filter (where s = 'paid'),0))
      from (select a.cents, aff_state(a,p) s from aff_commissions a left join aff_payouts p on p.id = a.payout_id where a.referrer = u and a.kind = k and a.mode = m) x)) from unnest(array['cpa','deposit','win']) k),
    'payout',case when c.tz is null then null else jsonb_build_object('tz',c.tz,'today',d,'open',extract(isodow from d) = 5,'request_on',aff_friday(d),'pay_on',aff_friday(d) + 7,'enabled',m = 'test',
      'done',exists(select 1 from aff_payouts where user_id = u and request_on = d and status not in ('failed','cancelled'))) end,
    'friends',coalesce((select jsonb_agg(y.j order by y.at desc) from (select f.created_at at, jsonb_build_object('nick',aff_mask(n.nick),'since',f.created_at::date,'cpa',coalesce(g.cpa,'open'),
        -- só o que falta para a ativação; nunca o total depositado nem a lista de partidas
        'deposit',least(greatest(coalesce(aff_total(f.referred),0),0),q.cpa_deposit_cents),'deposit_goal',q.cpa_deposit_cents,
        'rounds',least((select count(*) from aff_rounds x where x.referred = f.referred),q.cpa_rounds),'rounds_goal',q.cpa_rounds) j
      from referrals f left join profiles n on n.id = f.referred left join aff_progress g on g.referred = f.referred join aff_policies q on q.id = coalesce(g.policy_id,r.id)
      where f.referrer = u order by f.created_at desc limit 50) y),'[]'),
    'friends_total',(select count(*) from referrals where referrer = u));
end $$;

-- Extrato: comissões, estornos e saques. Referência curta, sem dizer quem foi nem qual partida.
create function public.aff_statement(p_kind text default null, p_limit int default 60) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); m text := aff_mode();
begin
  return coalesce((select jsonb_agg(to_jsonb(z) order by z.at desc, z.ref) from (select * from (
    select c.created_at at, c.kind type, c.cents, aff_state(c,p) state, upper(left(c.id::text,8)) ref, p.pay_on pay_on
      from aff_commissions c left join aff_payouts p on p.id = c.payout_id where c.referrer = u and c.mode = m and (p_kind is null or c.kind = p_kind)
    union all
    select a.at, 'reversal', -a.cents, case a.state when 'done' then 'reversed' else 'review' end, upper(left(a.commission_id::text,8)), null
      from aff_adjustments a join aff_commissions c on c.id = a.commission_id where c.referrer = u and c.mode = m and a.state in ('done','review') and (p_kind is null or c.kind = p_kind)
    union all
    select p.requested_at, 'payout', -p.cents, p.status, upper(left(p.id::text,8)), p.pay_on from aff_payouts p where p.user_id = u and p.mode = m and p_kind is null
  ) y order by at desc, ref limit least(greatest(p_limit,1),200)) z),'[]');
end $$;

-- ---------------------------------------------------------------- rotina, conferência e equipe
create function public.aff_housekeeping() returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare e record; n int := 0;
begin
  if aff_mode() = 'off' then return 0; end if;
  for e in select id from aff_events where status = 'pending' and tries < 200 order by id limit 200 loop
    begin perform aff_process(e.id); n := n + 1; exception when others then update aff_events set tries = tries + 1, note = left(sqlerrm,300) where id = e.id; end;
  end loop;
  return n + aff_release();
end $$;

-- Compara comissões, saques e livro-caixa, origem por origem. Vazio = tudo fecha.
create function public.aff_audit() returns table(problem text, ref text, expected numeric, found numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  with want as (
    select case status when 'pending' then 'affp:' else 'aff:' end||kind||':'||referrer a, sum(aff_nc(cents)) v from aff_commissions where status in ('pending','available') group by 1
    union all select 'affhold:'||payout_id, sum(aff_nc(c.cents)) from aff_commissions c join aff_payouts p on p.id = c.payout_id where p.status in ('reserved','processing') group by 1)
  select 'saldo x comissões', coalesce(w.a,b.account), coalesce(w.v,0), coalesce(b.amount,0)
    from want w full join (select * from balances where account like 'aff:%' or account like 'affp:%' or account like 'affhold:%') b on b.account = w.a where coalesce(w.v,0) <> coalesce(b.amount,0)
  union all select 'saque x comissões', p.id::text, aff_nc(p.cents), aff_nc(coalesce((select sum(cents) from aff_commissions where payout_id = p.id),0)::bigint) from aff_payouts p
    where p.status in ('reserved','processing','paid') and p.cents <> coalesce((select sum(cents) from aff_commissions where payout_id = p.id),0)
  union all select 'despesa da plataforma', 'house:affiliate', -coalesce((select sum(aff_nc(cents)) from aff_commissions where kind <> 'win' and status <> 'reversed'),0), bal('house:affiliate')
    where bal('house:affiliate') <> -coalesce((select sum(aff_nc(cents)) from aff_commissions where kind <> 'win' and status <> 'reversed'),0)
  union all select 'pago x livro-caixa', 'ext:affiliate_out', coalesce((select sum(aff_nc(cents)) from aff_payouts where status = 'paid'),0), bal('ext:affiliate_out')
    where bal('ext:affiliate_out') <> coalesce((select sum(aff_nc(cents)) from aff_payouts where status = 'paid'),0)
  union all select 'evento parado', key, 0, tries from aff_events where status = 'pending' and tries >= 3
$$;

create function public.adm_aff() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform admin_guard();
  return jsonb_build_object('mode',aff_mode(),'config',(select to_jsonb(c) - 'public_key_hash' - 'id' from aff_config c where id = 1),'policy',(select to_jsonb(p) from aff_policies p join aff_config c on c.policy_id = p.id),
    'origins',(select jsonb_object_agg(k,(select jsonb_build_object('count',count(*) filter (where c.status <> 'reversed'),'cents',coalesce(sum(c.cents) filter (where c.status <> 'reversed'),0),'reversed',coalesce(sum(c.cents) filter (where c.status = 'reversed'),0)) from aff_commissions c where c.kind = k)) from unnest(array['cpa','deposit','win']) k),
    'problems',coalesce((select jsonb_agg(to_jsonb(a)) from aff_audit() a),'[]'),
    'payouts',coalesce((select jsonb_agg(to_jsonb(x)) from (select p.id, n.nick, p.cents, p.status, p.uncertain, p.request_on, p.pay_on, p.provider_ref, p.attempts, p.note from aff_payouts p left join profiles n on n.id = p.user_id order by (p.status in ('processing','reserved')) desc, p.due_at desc limit 50) x),'[]'),
    'reviews',coalesce((select jsonb_agg(to_jsonb(x)) from (select a.id, a.cents, a.reason, a.at, c.kind, n.nick from aff_adjustments a join aff_commissions c on c.id = a.commission_id left join profiles n on n.id = c.referrer where a.state = 'review' order by a.at limit 100) x),'[]'));
end $$;

-- Estorno de algo já pago: a equipe decide. absorbed: a empresa assume. recovered: o valor foi devolvido por fora (vai para a conta da plataforma).
create function public.adm_aff_review(p_id bigint, p_action text, p_note text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare a aff_adjustments; c aff_commissions;
begin
  perform admin_guard('indicacao_revisao', p_id::text, jsonb_build_object('decisao',p_action,'motivo',p_note));
  if p_action is null or p_action not in ('absorbed','recovered') or length(btrim(coalesce(p_note,''))) < 5 then raise exception 'escolha a decisão e escreva o motivo'; end if;
  select * into a from aff_adjustments where id = p_id for update;
  if a.id is null or a.state <> 'review' then raise exception 'esta revisão já foi resolvida'; end if;
  select * into c from aff_commissions where id = a.commission_id;
  if p_action = 'recovered' then perform post_tx('affiliate_recovered','aff_recovered:'||a.id,c.referrer,null,jsonb_build_array(
    jsonb_build_object('a','ext:affiliate_recovered','v',-aff_nc(a.cents)), jsonb_build_object('a','house:affiliate_recovered','v',aff_nc(a.cents))),jsonb_build_object('commission',c.id)); end if;
  update aff_adjustments set state = p_action, note = left(btrim(p_note),300), decided_by = auth.uid(), decided_at = now() where id = a.id;
end $$;

-- Só pelo SQL: ligar, desligar, fuso e política. Para o modo real, p_confirm registra que o dono confirmou tudo.
create function public.aff_setup(p_mode text, p_tz text, p_policy text default null, p_confirm boolean default false) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform admin_guard('indicacao_config', p_mode, jsonb_build_object('fuso',p_tz,'politica',p_policy,'confirmado',p_confirm));
  if p_tz is not null and not exists(select 1 from pg_timezone_names where name = p_tz) then raise exception 'fuso inválido'; end if;
  update aff_config set mode = p_mode, tz = p_tz, policy_id = coalesce((select id from aff_policies where name = p_policy),policy_id), confirmed_at = case when p_confirm then now() else confirmed_at end where id = 1;
  if p_policy is not null and not exists(select 1 from aff_policies where name = p_policy) then raise exception 'política inválida'; end if;
  return (select to_jsonb(c) - 'public_key_hash' from aff_config c where id = 1) || jsonb_build_object('em_uso',aff_mode());
end $$;

-- ---------------------------------------------------------------- permissões
do $$ declare f record; begin
  for f in select oid::regprocedure p from pg_proc where pronamespace = 'public'::regnamespace and (proname like 'aff\_%' or proname like 'adm\_aff%') loop
    execute 'revoke all on function '||f.p||' from public, anon, authenticated'; end loop; end $$;
grant execute on function public.aff_home(), public.aff_statement(text,int), public.aff_payout_request(bigint,date),
  public.adm_aff(), public.adm_aff_review(bigint,text,text), public.aff_payout_result(uuid,text,text,text), public.aff_deposit_reversed(uuid,text,text,bigint) to authenticated; -- as três últimas e adm_* só passam por admin_guard
grant execute on function public.aff_public_round(text,uuid[],boolean) to anon; -- recusa quem não manda a chave do servidor
grant execute on function public.aff_payout_batch(), public.aff_payout_result(uuid,text,text,text), public.aff_deposit_reversed(uuid,text,text,bigint), public.aff_audit() to service_role;

select cron.schedule('nh-aff-housekeeping', '*/5 * * * *', 'select public.aff_housekeeping()');
commit;
