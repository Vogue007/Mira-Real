-- Desafio privado na produção. Tudo nasce desligado: aplicar este arquivo não abre nada e não muda nenhum saldo.
-- 1) Países e contas: as mesmas listas da arena Real (arena_real_control.countries, guests e open_to_all), para os dois modos abrirem e fecharem juntos.
-- 2) old_closed fecha as partidas antigas com NC, decididas pelos celulares dos jogadores. As que já estão abertas terminam ou são devolvidas pelas regras de antes.
-- 3) A equipe pausa, religa e muda os limites pelo painel. allow_real_money não tem botão.
begin;
do $$ begin
  if to_regprocedure('public.arena_real_country_ok(uuid)') is null or to_regprocedure('public.arena_real_guest_ok(uuid)') is null then raise exception 'falta o modo Real da arena'; end if;
end $$;
alter table public.room_real_control add column old_closed boolean not null default false;

create or replace function public.room_real_blocked(p_user uuid) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if arena_real_guest_ok(p_user) is not true then return 'guest'; end if;
  if arena_real_country_ok(p_user) is not true then return 'country'; end if;
  begin perform can_wager(p_user); exception when raise_exception then return case when sqlerrm like '%pausa%' then 'paused' else 'kyc' end; end;
  return null;
end $$;

-- A mesma de antes, com a recusa de conta não convidada e o aviso de saldo de bônus.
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
    if why is not null then raise exception '%', case why when 'paused' then 'sala: conta em pausa' when 'country' then 'sala: país não liberado' when 'guest' then 'sala: conta não convidada' else 'sala: verificação pendente' end; end if;
    if g.real_money then -- bônus não pode virar prêmio sacável de outra conta
      perform 1 from balances where account = 'wallet:'||p_user for update;
      if bal('wallet:'||p_user) >= p_stake and withdrawable(p_user) < p_stake then raise exception 'sala: saldo de bônus'; end if;
    end if;
    perform post_tx('stake','room:entry:'||p_seat,p_user,null,jsonb_build_array(
      jsonb_build_object('a','wallet:'||p_user,'v',-m.stake), jsonb_build_object('a','escrow:room:'||p_match,'v',m.stake)),
      jsonb_build_object('kind','room','world',m.world,'match',p_match,'code',m.code));
    insert into room_real_seats(id,match_id,user_id,team,stake) values(p_seat,p_match,p_user,p_team,m.stake);
  end if;
  return jsonb_build_object('balance', bal('wallet:'||p_user));
end $$;

-- Partidas antigas com NC: igual à versão de 20261219000400_trust.sql, com a trava nova antes de cobrar.
create or replace function public.wager_pay(p_match uuid, p_user uuid, p_nick text) returns void
language plpgsql security definer set search_path = public as $$
declare mt matches; n int;
begin
  perform can_wager(p_user);
  select * into mt from matches where id = p_match for update;
  if mt is null or mt.status <> 'open' then raise exception 'esta aposta não está mais aberta'; end if;
  if exists(select 1 from match_players where match_id = p_match and user_id = p_user) then return; end if;
  if (select old_closed from room_real_control where id = 1) then raise exception 'os desafios com NC mudaram: feche o jogo, abra de novo e use o desafio privado'; end if;
  select count(*) into n from match_players where match_id = p_match;
  if n >= mt.slots then raise exception 'aposta completa'; end if;
  perform post_tx('stake','stake:'||p_match||':'||p_user||':'||gen_random_uuid(),p_user,p_match,jsonb_build_array(
    jsonb_build_object('a','wallet:'||p_user,'v',-mt.stake), jsonb_build_object('a','escrow:'||p_match,'v',mt.stake)),
    jsonb_build_object('code',mt.code,'kind',mt.kind));
  insert into match_players(match_id,user_id,nick,paid) values(p_match,p_user,left(p_nick,12),mt.stake);
end $$;

create function public.adm_room_real_set(p_enabled boolean default null, p_camera boolean default null, p_max numeric default null, p_camera_max numeric default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_max <= 0 or p_camera_max <= 0 or p_max > 1000 or p_camera_max > 1000 then raise exception 'o limite por jogador vai de 1 a 1.000 NC'; end if;
  perform admin_guard('sala_real', 'room_real_control', jsonb_build_object('ligado', p_enabled, 'camera', p_camera, 'limite', p_max, 'limite_camera', p_camera_max));
  update room_real_control set enabled = coalesce(p_enabled, enabled), camera_enabled = coalesce(p_camera, camera_enabled),
    max_stake = coalesce(p_max, max_stake), camera_max_stake = coalesce(p_camera_max, camera_max_stake) where id = 1;
  return (select to_jsonb(c) - 'key_hash' - 'id' from room_real_control c where id = 1);
end $$;
revoke all on function public.adm_room_real_set(boolean,boolean,numeric,numeric) from public, anon, authenticated;
grant execute on function public.adm_room_real_set(boolean,boolean,numeric,numeric) to authenticated;
commit;
