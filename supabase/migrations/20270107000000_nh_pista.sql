-- Pista da Baía: melhor volta de cada conta. Sem prêmio, sem moeda e sem ligação com a carteira.
-- Nasce DESLIGADA (pista_config.ligada). Desfazer: tools/pista/desfazer_nh_pista.sql.
-- O tempo é medido no aparelho. O banco só aceita o que cabe no relógio dele: a volta não pode ter durado mais do que o tempo passado desde a largada.
begin;
create table public.pista_config(id int primary key default 1 check (id = 1), ligada boolean not null default false, versao int not null default 1, minimo_ms int not null default 44000);
insert into public.pista_config default values;
create table public.pista_largadas(user_id uuid primary key references auth.users on delete cascade, run uuid not null, versao int not null, em timestamptz not null);
create table public.pista_tempos(user_id uuid not null references auth.users on delete cascade, versao int not null, ms int not null check (ms > 0), setores int[] not null, em timestamptz not null default now(), primary key(user_id, versao));
create index pista_tempos_ordem on public.pista_tempos(versao, ms, em);
do $$ declare t text; begin foreach t in array array['pista_config','pista_largadas','pista_tempos'] loop execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from public, anon, authenticated', t); end loop; end $$;

-- cada largada troca a anterior: só a última vale, e só uma vez
create function public.pista_start(p_versao int) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); r uuid := gen_random_uuid(); begin
  if not exists(select 1 from pista_config where id = 1 and ligada and versao = p_versao) then raise exception 'o ranking da pista está fechado agora'; end if;
  insert into pista_largadas values(u, r, p_versao, clock_timestamp()) on conflict (user_id) do update set run = excluded.run, versao = excluded.versao, em = excluded.em; return r; end $$;

create function public.pista_finish(p_run uuid, p_ms int, p_setores int[]) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); l pista_largadas; c pista_config; passou numeric; begin
  select * into c from pista_config where id = 1; delete from pista_largadas where user_id = u and run = p_run returning * into l;
  if l.run is null or not c.ligada or l.versao <> c.versao then raise exception 'esta volta não vale mais para o ranking'; end if;
  passou := extract(epoch from clock_timestamp() - l.em) * 1000;
  -- a largada leva 3,6 s de contagem; 1,6 s ficam de folga para a internet
  if p_ms is null or p_ms < c.minimo_ms or p_ms > 600000 or passou < p_ms + 2000 or passou > 3600000 or coalesce(array_length(p_setores, 1), 0) <> 2 or array_position(p_setores, null) is not null
    or p_setores[1] < c.minimo_ms / 5 or p_setores[2] - p_setores[1] < c.minimo_ms / 5 or p_ms - p_setores[2] < c.minimo_ms / 5 then raise exception 'tempo não aceito'; end if;
  insert into pista_tempos as t values(u, c.versao, p_ms, p_setores, now()) on conflict (user_id, versao) do update set ms = excluded.ms, setores = excluded.setores, em = excluded.em where t.ms > excluded.ms;
  return jsonb_build_object('ms', (select ms from pista_tempos where user_id = u and versao = c.versao)); end $$;

create function public.pista_ranking(p_versao int) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := auth.uid(); begin
  if not exists(select 1 from pista_config where id = 1 and ligada) then return jsonb_build_object('on', false); end if;
  return (with r as (select t.user_id, p.nick, t.ms, rank() over (order by t.ms) pos, t.em from pista_tempos t join profiles p on p.id = t.user_id where t.versao = p_versao and p.nick is not null)
    select jsonb_build_object('on', true, 'top', coalesce((select jsonb_agg(jsonb_build_object('pos', pos, 'nick', nick, 'ms', ms, 'eu', user_id is not distinct from u) order by ms, em) from (select * from r order by ms, em limit 20) x), '[]'), 'eu', (select jsonb_build_object('pos', pos, 'nick', nick, 'ms', ms) from r where user_id = u))); end $$;

revoke all on function public.pista_start(int), public.pista_finish(uuid, int, int[]), public.pista_ranking(int) from public, anon, authenticated;
grant execute on function public.pista_start(int), public.pista_finish(uuid, int, int[]) to authenticated;
grant execute on function public.pista_ranking(int) to anon, authenticated;
commit;
