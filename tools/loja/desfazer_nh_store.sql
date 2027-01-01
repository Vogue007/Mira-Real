-- Desfaz a 20270101220000_nh_store.sql. Para só desligar, prefira: select adm_store_config(false,false,false);
-- Recusa se houver venda ou comissão da loja: nesse caso os lançamentos ficam no livro-caixa e a loja deve ser só desligada.
begin;
do $$ begin
  if exists(select 1 from store_orders) or exists(select 1 from aff_commissions where kind = 'nh_store') then raise exception 'a NH Store já tem vendas: desligue com adm_store_config(false,false,false) em vez de apagar'; end if; end $$;
select cron.unschedule('nh-store-housekeeping');
do $$ declare f text; n text := 'array[''cpa'',''deposit'',''win'',''nh_store'']'; begin
  foreach f in array array['aff_home()','adm_aff()'] loop execute replace(pg_get_functiondef(('public.'||f)::regprocedure), n, 'array[''cpa'',''deposit'',''win'']'); end loop; end $$;
alter table aff_commissions drop constraint aff_commissions_kind_check, add constraint aff_commissions_kind_check check (kind in ('cpa','deposit','win'));
do $$ declare f record; begin for f in select oid::regprocedure p from pg_proc where pronamespace = 'public'::regnamespace and (proname like 'store\_%' or proname like 'adm\_store%') loop execute 'drop function '||f.p||' cascade'; end loop; end $$;
drop table store_clicks, store_wear, store_owned, store_refunds, store_order_items, store_orders, store_weeks, store_look_items, store_looks, store_files, store_products, store_collections, store_config, store_rules;
commit;
