-- Desfaz a migração nh_club_consumo. Recusa se já houve pedido, para não apagar histórico.
begin;
do $$ begin if exists(select 1 from public.club_nx_orders) then raise exception 'já existem pedidos no Club: não desfaça, apenas desligue em club_nx_config'; end if; end $$;
drop function public.club_nx_settle(uuid,boolean,text), public.club_nx_hold(text,text,numeric), public.club_nx_info(), public.club_nx_sweep(uuid), public.club_nx_close(uuid,boolean);
drop table public.club_nx_orders, public.club_nx_menu, public.club_nx_config;
commit;
