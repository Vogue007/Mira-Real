-- Homologação: os clientes ainda enviam o resultado de partidas.
-- Não permitir novas disputas com dinheiro real até que exista um árbitro
-- autoritativo e um processo separado de ativação de produção.
create or replace function public.nh_guard_wager_insert()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if (select real_money from public.settings limit 1) is distinct from false then
    raise exception 'Disputas com dinheiro real ainda não estão homologadas';
  end if;
  return new;
end $$;

revoke all on function public.nh_guard_wager_insert() from public, anon, authenticated;
create trigger nh_guard_wager_insert
before insert on public.matches
for each row execute function public.nh_guard_wager_insert();

-- A validação acontece no banco antes de travar os valores.
-- Se falhar, toda a transação de wager_lock (incluindo reembolsos) é revertida.
create or replace function public.nh_validate_locked_roster()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer; a integer; b integer;
begin
  if old.status <> 'open' or new.status <> 'locked' then return new; end if;
  if new.kind in ('duel', 'team') then
    select count(*), count(*) filter (where team = 0), count(*) filter (where team = 1)
      into n, a, b from public.match_players where match_id = new.id;
    if n <> new.slots or a <> new.slots / 2 or b <> new.slots / 2
      or (new.kind = 'duel' and new.slots <> 2)
      or (new.kind = 'team' and new.slots not in (4,6,8,10)) then
      raise exception 'Composição inválida: lados 0 e 1 devem estar completos e equilibrados';
    end if;
  end if;
  return new;
end $$;

revoke all on function public.nh_validate_locked_roster() from public, anon, authenticated;
create trigger nh_validate_locked_roster
before update of status on public.matches
for each row execute function public.nh_validate_locked_roster();
