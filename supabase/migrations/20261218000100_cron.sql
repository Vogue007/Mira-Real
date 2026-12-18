-- Roda a limpeza das apostas a cada 5 minutos (reembolsos e pagamentos atrasados).
create extension if not exists pg_cron;
select cron.schedule('nh-wager-housekeeping', '*/5 * * * *', 'select public.wager_housekeeping()');
