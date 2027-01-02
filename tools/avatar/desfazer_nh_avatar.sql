-- Remove o NH Avatar Studio do banco. Recusa se houver reserva aberta ou avatar entregue; nesse caso, desligue com adm_avatar_config('{"on":false}').
-- Antes, esvazie os depósitos avatar-fotos e avatar-modelos pelo painel do Supabase.
-- avatar_adult fica: a NH Store, as lojas dos jogadores e a City usam essa função para conferir a idade. Para instalar o estúdio de novo, tire a criação dela da migração.
begin;
do $$ begin if exists(select 1 from public.avatar_orders where status in ('fila','gerando','ossos','montando','pronto','entregue')) or exists(select 1 from public.avatar_packs where status = 'aberto') then raise exception 'há pedidos abertos ou avatares entregues: desligue em vez de remover'; end if; if exists(select 1 from public.avatar_trash) then raise exception 'ainda há arquivos para apagar: deixe o programa que gera terminar'; end if; end $$;
select cron.unschedule('nh-avatar-prazos');
drop policy avatar_foto_envia on storage.objects; drop policy avatar_modelo_ve on storage.objects;
drop table public.avatar_wear, public.avatar_items, public.avatar_trash, public.avatar_orders, public.avatar_packs, public.avatar_consents cascade;
do $$ declare f text; begin for f in select oid::regprocedure::text from pg_proc where pronamespace = 'public'::regnamespace and proname ~ '^(adm_)?avatar' and not (proname = 'avatar_adult' and exists(select 1 from pg_proc x where x.prosrc like '%avatar_adult(%' and x.proname !~ '^(adm_)?avatar')) loop execute 'drop function '||f||' cascade'; end loop; end $$;
drop table public.avatar_config;
commit;
