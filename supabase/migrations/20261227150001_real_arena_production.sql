-- Desafio modo Real: o que falta para poder rodar na produção. Tudo aqui só age com settings.real_money = true.
-- 1) A entrada só sai do saldo que também poderia ser sacado: um bônus perdido de propósito para outra conta viraria prêmio sacável.
-- 2) Só entra quem declarou no cadastro (public.contacts) um país da lista arena_real_control.countries. Lista vazia = ninguém.
--    O admin muda a lista na hora com adm_arena_real_set, sem publicar nada.
-- 3) Só entram as contas de arena_real_control.guests, pelo id (o apelido pode mudar de dono), enquanto open_to_all for false. Lista vazia = ninguém.
begin;
alter table public.arena_real_control add column countries text[] not null default '{}',
  add column guests uuid[] not null default '{}', add column open_to_all boolean not null default false;

create function public.arena_real_country_ok(p_user uuid) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not (select real_money from settings where id = 1) then return true; end if;
  return exists(select 1 from contacts k, arena_real_control c where k.user_id = p_user and c.id = 1 and k.country = any(c.countries));
end $$;

create function public.arena_real_guest_ok(p_user uuid) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not (select real_money from settings where id = 1) then return true; end if;
  return coalesce((select c.open_to_all or p_user = any(c.guests) from arena_real_control c where c.id = 1), false);
end $$;

-- Liga ou pausa novas entradas e troca os países. Não mexe em allow_real_money: essa trava não tem botão.
create function public.adm_arena_real_set(p_enabled boolean default null, p_countries text[] default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists(select 1 from unnest(p_countries) x where x is null or x !~ '^[A-Z]{2}$') then raise exception 'use siglas de país com duas letras, como BR'; end if;
  perform admin_guard('arena_real', 'arena_real_control', jsonb_build_object('ligado', p_enabled, 'paises', p_countries));
  update arena_real_control set enabled = coalesce(p_enabled, enabled), countries = coalesce(p_countries, countries) where id = 1;
  return (select jsonb_build_object('enabled', enabled, 'allow_real_money', allow_real_money, 'countries', countries) from arena_real_control where id = 1);
end $$;

create or replace function public.arena_real_player(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare why text;
begin
  perform arena_real_guard();
  begin perform can_wager(p_user); exception when raise_exception then why := case when sqlerrm like '%pausa%' then 'paused' else 'kyc' end; end;
  if not arena_real_country_ok(p_user) then why := 'country'; end if;
  if not arena_real_guest_ok(p_user) then why := 'guest'; end if;
  return jsonb_build_object('nick', (select nick from profiles where id = p_user), 'balance', bal('wallet:'||p_user), 'blocked', why);
end $$;

create or replace function public.arena_real_join(p_server uuid, p_round uuid, p_entry numeric, p_user uuid, p_life uuid) returns jsonb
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
    if not arena_real_guest_ok(p_user) then raise exception 'arena: conta não convidada'; end if;
    if not arena_real_country_ok(p_user) then raise exception 'arena: país não liberado'; end if;
    begin perform can_wager(p_user); exception when raise_exception then
      raise exception '%', case when sqlerrm like '%pausa%' then 'arena: conta em pausa' else 'arena: verificação pendente' end; end;
    if (select real_money from settings where id = 1) then
      perform 1 from balances where account = 'wallet:'||p_user for update; -- ninguém gasta este saldo entre a conta e a cobrança
      if bal('wallet:'||p_user) >= r.entry and withdrawable(p_user) < r.entry then raise exception 'arena: saldo de bônus'; end if;
    end if;
    perform post_tx('stake','arena:entry:'||p_life,p_user,null,jsonb_build_array(
      jsonb_build_object('a','wallet:'||p_user,'v',-r.entry), jsonb_build_object('a','escrow:arena:'||p_round,'v',r.entry)),
      jsonb_build_object('kind','arena','round',p_round,'life',p_life,'entry',r.entry));
    insert into arena_real_lives(id,round_id,user_id,stake,pot) values(p_life,p_round,p_user,r.entry,r.entry);
  end if;
  return jsonb_build_object('balance', bal('wallet:'||p_user), 'left_ms', greatest(0, floor(extract(epoch from r.deadline - now()) * 1000)));
end $$;
revoke all on function public.arena_real_country_ok(uuid), public.arena_real_guest_ok(uuid), public.adm_arena_real_set(boolean,text[]) from public, anon, authenticated;
grant execute on function public.adm_arena_real_set(boolean,text[]) to authenticated;
commit;
