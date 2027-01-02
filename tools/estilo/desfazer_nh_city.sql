-- Desfaz a migração nh_city. Recusa se já houve venda, para não apagar histórico.
begin;
do $$ begin if exists(select 1 from public.city_orders) then raise exception 'já existem pedidos da City: não desfaça, apenas desligue em city_config'; end if; end $$;
do $$ begin execute replace(pg_get_functiondef('public.store_audit()'::regprocedure),' and t.ref not like ''city:%''',''); end $$;
drop function public.city_audit(), public.city_maior(uuid), public.city_place_set(jsonb), public.city_look_set(jsonb,jsonb), public.city_buy(text,text[],text), public.city_quote(text[]), public.city_catalog(), public.city_receipt(uuid), public.city_lines(uuid,text[]), public.city_clean(uuid,jsonb), public.city_open(boolean);
drop table public.city_look, public.city_owned, public.city_orders, public.city_items, public.city_config;
commit;
