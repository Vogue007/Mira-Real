-- Taxa na compra de NC: o jogador recebe todos os NC pedidos e paga o valor mais a taxa. Saque e arena pública não têm taxa.
-- Nasce em 0: ligar é um passo separado (settings.buy_fee = 0.20), depois que a página nova, que mostra a taxa antes de pagar, estiver no ar.
-- Nada retroativo: pedidos e saldos de antes ficam com taxa 0.
begin;
alter table public.settings add column buy_fee numeric(5,4) not null default 0 check (buy_fee between 0 and 0.5);
alter table public.deposits add column fee numeric(18,2) not null default 0 check (fee >= 0); -- em dólares, somada ao valor dos NC

-- Quanto custa comprar p_coins. As funções de pagamento usam este mesmo cálculo.
create function public.buy_quote(p_coins numeric) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s settings; c numeric := round(p_coins,2); f numeric; r numeric;
begin
  select * into s from settings where id = 1;
  if c is null or c < s.min_deposit or c > s.max_deposit then raise exception 'valor deve ficar entre % e % NeewCoins', s.min_deposit, s.max_deposit; end if;
  f := round(c * s.buy_fee,2); select usd_brl into r from fx_rates order by day desc limit 1;
  return jsonb_build_object('coins',c,'rate',s.buy_fee,'fee',f,'total',c + f,'brl',ceil((c + f) * r * 100) / 100);
end $$;
revoke all on function public.buy_quote(numeric) from public, anon, authenticated;
grant execute on function public.buy_quote(numeric) to authenticated, service_role;

create or replace function public.credit_deposit(p_deposit uuid, p_provider_ref text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d deposits;
begin
  select * into d from deposits where id = p_deposit for update;
  if d is null then raise exception 'depósito não encontrado'; end if;
  if d.status = 'paid' then return jsonb_build_object('ok',true,'already',true); end if;
  perform post_tx('deposit','deposit:'||d.id,d.user_id,null,jsonb_build_array(
    jsonb_build_object('a','ext:'||d.provider,'v',-(d.coins + d.fee)), jsonb_build_object('a','wallet:'||d.user_id,'v',d.coins),
    jsonb_build_object('a','house:buyfee','v',d.fee)),
    jsonb_build_object('provider',d.provider,'test',d.test,'local',d.local_amount,'currency',d.currency,'fx',d.fx_rate,'fee',d.fee));
  update deposits set status = 'paid', paid_at = now(), provider_ref = coalesce(p_provider_ref, provider_ref) where id = d.id;
  return jsonb_build_object('ok',true);
end $$;

create function public.adm_buy_fee(p_fee numeric default null) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_fee is null then perform admin_guard(); else
    if p_fee < 0 or p_fee > 0.5 then raise exception 'taxa deve ficar entre 0%% e 50%%'; end if;
    perform admin_guard('taxa_compra','settings',jsonb_build_object('antes',(select buy_fee from settings where id = 1),'depois',p_fee)); update settings set buy_fee = p_fee where id = 1; end if;
  return jsonb_build_object('fee',(select buy_fee from settings where id = 1),'total',bal('house:buyfee'));
end $$;
revoke all on function public.adm_buy_fee(numeric) from public, anon, authenticated;
grant execute on function public.adm_buy_fee(numeric) to authenticated;
commit;
