-- Arenas públicas, modo Extração, com NC da carteira de verdade: Vale Verde 1, Morro do Sol 5, Área Industrial 10. Sem taxa na partida.
-- Quem já eliminou alguém pode sair vivo no meio da partida e recebe na hora o que acumulou. As entradas que saíram junto ficam marcadas (spent_by):
-- se a partida for cancelada depois, só volta a entrada de quem ainda a tinha dentro do cofre.
-- Instalar DEPOIS da 20261228100000. Pode entrar com o servidor antigo no ar: nada muda para ele.
begin;
alter table public.arena_pub_matches drop constraint arena_pub_matches_entry_check, add constraint arena_pub_matches_entry_check check (entry in (1,5,10,20,50));
alter table public.arena_pub_seats drop constraint arena_pub_seats_entry_check, add constraint arena_pub_seats_entry_check check (entry in (1,5,10,20,50)),
  drop constraint arena_pub_seats_state_check, add constraint arena_pub_seats_state_check check (state in ('held','playing','left','settled','refunded','extracted')),
  add column spent_by uuid references public.arena_pub_seats;

-- p_rows: [{seat, amount, kills, lost: [vagas]}] de todos os que completaram a extração no mesmo instante. lost: as vagas eliminadas cuja entrada está neste acumulado.
-- O valor tem de ser exatamente a própria entrada mais uma por vaga de lost. Repetir não paga de novo.
create function public.arena_pub_extract(p_server uuid, p_match uuid, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m arena_pub_matches; s arena_pub_seats; r jsonb; ls uuid[]; n int; v numeric;
begin
  perform arena_pub_guard(p_server);
  select * into m from arena_pub_matches where id = p_match for update;
  if m.id is null then raise exception 'arena: partida não encontrada'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'arena: lista inválida'; end if;
  for r in select x from jsonb_array_elements(p_rows) x order by x->>'seat' loop
    select * into s from arena_pub_seats where id = (r->>'seat')::uuid and match_id = p_match for update;
    if s.id is null then raise exception 'arena: vaga encerrada'; end if;
    if s.state = 'extracted' then continue; end if;
    if m.status <> 'open' then raise exception 'arena: partida encerrada'; end if;
    if s.state <> 'playing' or s.spent_by is not null then raise exception 'arena: vaga encerrada'; end if;
    select coalesce(array_agg(x::uuid),'{}') into ls from jsonb_array_elements_text(coalesce(r->'lost','[]')) x;
    v := (r->>'amount')::numeric; n := cardinality(ls);
    if n < 1 or s.id = any(ls) or v is distinct from m.entry * (n + 1) or v > bal('escrow:pub:'||p_match)
      or (select count(*) from arena_pub_seats where id = any(ls) and match_id = p_match and state = 'playing' and spent_by is null) <> n then raise exception 'arena: a soma não fecha'; end if;
    perform post_tx('prize','arenapub:extract:'||s.id,s.user_id,null,jsonb_build_array(
      jsonb_build_object('a','escrow:pub:'||p_match,'v',-v), jsonb_build_object('a','wallet:'||s.user_id,'v',v)),
      jsonb_build_object('kind','arena_pub','match',p_match,'seat',s.id,'entry',m.entry,'kills',(r->>'kills')::int,'fee',0,'extracted',true));
    update arena_pub_seats set spent_by = s.id where id = any(ls);
    update arena_pub_seats set state = 'extracted', payout = v, kills = (r->>'kills')::int, ended_at = now() where id = s.id;
  end loop;
  return coalesce((select jsonb_agg(jsonb_build_object('seat',a.id,'payout',a.payout,'balance',bal('wallet:'||a.user_id))) from arena_pub_seats a
    where a.match_id = p_match and a.id in (select (x->>'seat')::uuid from jsonb_array_elements(p_rows) x)),'[]');
end $$;

-- Igual à anterior, menos nas entradas que já saíram com quem extraiu: essas não têm como voltar, e quem extraiu fica com o que levou.
create or replace function public.arena_pub_give_back(p_match uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m arena_pub_matches; s record;
begin
  select * into m from arena_pub_matches where id = p_match for update;
  if m.id is null or m.status not in ('open','review') then return; end if;
  for s in select id from arena_pub_seats where match_id = p_match and state = 'playing' and spent_by is null order by user_id loop perform arena_pub_return(s.id,'refunded',p_reason); end loop;
  update arena_pub_seats set state = 'settled', payout = 0, ended_at = now() where match_id = p_match and state = 'playing' and spent_by is not null;
  if bal('escrow:pub:'||p_match) <> 0 then raise exception 'arena: cofre não fecha'; end if;
  update arena_pub_matches set status = 'refunded', reason = left(p_reason,60), completed_at = now() where id = p_match;
end $$;

-- Vazio = tudo fecha. O cofre de uma partida aberta tem as entradas de todos menos o que já saiu (quem deixou a partida e quem extraiu).
create or replace function public.arena_pub_audit() returns table(problem text, ref text, expected numeric, found numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  select 'cofre da vaga', s.id::text, case when s.state = 'held' then s.entry else 0 end, bal('escrow:pubseat:'||s.id) from arena_pub_seats s where bal('escrow:pubseat:'||s.id) <> case when s.state = 'held' then s.entry else 0 end
  union all
  select 'cofre da partida', m.id::text, x.v, bal('escrow:pub:'||m.id) from arena_pub_matches m, lateral (select case when m.status in ('open','review') then m.entry * m.players - coalesce(sum(payout),0) else 0 end v from arena_pub_seats s where s.match_id = m.id) x where bal('escrow:pub:'||m.id) <> x.v
  union all
  select 'entradas x pagamentos', m.id::text, m.entry * m.players, x.v + m.rest from arena_pub_matches m, lateral (select coalesce(sum(payout),0) v from arena_pub_seats s where s.match_id = m.id) x where m.status in ('settled','refunded') and m.entry * m.players <> x.v + m.rest
  union all
  select 'extração x entradas', s.id::text, s.entry * (1 + (select count(*) from arena_pub_seats l where l.spent_by = s.id)), s.payout from arena_pub_seats s where s.state = 'extracted' and s.payout <> s.entry * (1 + (select count(*) from arena_pub_seats l where l.spent_by = s.id))
  union all
  select 'partida parada', m.id::text, 0, 1 from arena_pub_matches m where m.status = 'review' or m.status = 'open' and m.started_at < now() - interval '1 hour'
$$;
-- Indique e ganhe: quem extraiu também jogou a rodada.
do $$ begin if to_regprocedure('public.aff_on_public()') is not null then
  execute replace(pg_get_functiondef('public.aff_on_public()'::regprocedure), $q$state = 'settled'$q$, $q$state in ('settled','extracted')$q$);
end if; end $$;
revoke all on function public.arena_pub_extract(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.arena_pub_extract(uuid,uuid,jsonb) to anon;
commit;
