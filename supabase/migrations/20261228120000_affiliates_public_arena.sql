-- Indique e ganhe: conta as rodadas das Arenas públicas valendo NC (arena_pub_matches e arena_pub_seats). Só para o bônus de ativação: não gera comissão de vitória.
-- Instalar DEPOIS da 20261228100000 (Arenas públicas) e das 20261228090000 e 20261228090001. Desfazer: desfazer_indique_ganhe.sql.
begin;
do $$ begin if to_regclass('public.arena_pub_matches') is null or to_regclass('public.arena_pub_seats') is null then raise exception 'instale antes as Arenas públicas'; end if; end $$;
-- Lê os lugares no fim da transação, quando o pagamento já marcou quem jogou até o fim ('settled') e quem saiu ('left').
create function public.aff_on_public() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare us jsonb;
begin
  if new.status = 'settled' and old.status <> 'settled' then
    select coalesce(jsonb_agg(distinct user_id),'[]') into us from arena_pub_seats where match_id = new.id and state = 'settled';
    if jsonb_array_length(us) >= 2 then perform aff_emit('public','public:'||new.id,jsonb_build_object('ref',new.id,'mode','arena_publica','rounds',1,'users',us)); end if;
  end if;
  return null;
exception when others then raise warning 'indicações: % (%)', sqlerrm, new.id; return null; -- nunca impede o pagamento
end $$;
revoke all on function public.aff_on_public() from public, anon, authenticated;
create constraint trigger aff_public after update of status on public.arena_pub_matches deferrable initially deferred for each row execute function public.aff_on_public();
commit;
