-- Desfaz a 20270109000000_nh_avatar_fila.sql. Pare antes o programa da fila: sem isto ele perde o acesso. Rode antes de desfazer_nh_avatar.sql. A conta técnica em auth.users pode ser apagada depois, pelo painel do Supabase.
begin;
drop policy avatar_servidor_arquivos on storage.objects; drop function public.avatar_fila(text,jsonb); drop function public.avatar_e_servidor(); drop table public.avatar_servidor;
commit;
