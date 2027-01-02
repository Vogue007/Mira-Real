-- Apaga o ranking da pista e todos os tempos. Não mexe em mais nada.
begin; drop function public.pista_start(int), public.pista_finish(uuid, int, int[]), public.pista_ranking(int); drop table public.pista_largadas, public.pista_tempos, public.pista_config; commit;
