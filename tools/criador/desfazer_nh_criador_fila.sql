-- Desfaz a 20270105000000_nh_criador_fila.sql. Pare antes o programa da fila: sem isto ele perde o acesso. A conta técnica em auth.users pode ser apagada depois, pelo painel do Supabase.
begin;
drop policy criador_servidor_arquivos on storage.objects; drop function public.criador_fila(text,jsonb); drop function public.criador_e_servidor(); drop table public.criador_servidor;
commit;
