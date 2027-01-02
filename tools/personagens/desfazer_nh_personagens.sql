-- Desfaz a migração nh_personagens. Recusa se já houve venda, para não apagar histórico: nesse caso, só desligue com adm_persona_config(false,false).
begin;
do $$ begin if exists(select 1 from public.persona_orders) then raise exception 'já existem personagens vendidos: não desfaça, apenas desligue em persona_config'; end if; end $$;
do $$ begin execute replace(pg_get_functiondef('public.store_audit()'::regprocedure),' and t.ref not like ''personagem:%''',''); end $$;
drop function public.criador_visual(text); alter function public.criador_visual_roupa(text) rename to criador_visual; grant execute on function public.criador_visual(text) to authenticated;
drop function public.persona_audit(), public.adm_persona_config(boolean,boolean), public.adm_persona_set(text,bigint,boolean), public.persona_use(text), public.persona_buy(text,text,bigint), public.persona_receipt(uuid), public.persona_catalog();
drop table public.persona_wear, public.persona_owned, public.persona_orders, public.persona_items, public.persona_config;
commit;
