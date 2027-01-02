-- Só no banco de teste: moedas sem valor e programa de indicações em modo de teste.
grant usage on schema public to anon, authenticated;
update settings set real_money = false;
select aff_setup('test','America/Sao_Paulo','oficial-1');
