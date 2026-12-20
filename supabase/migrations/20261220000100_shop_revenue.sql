-- Receita da loja só conta o que foi pago com a carteira (dinheiro real).
-- A parte paga com moedas de jogo (missões, passe, indicação) volta para house:promo,
-- de onde essas moedas saíram, e não aparece como receita.

create or replace function public.buy_item(p_item text, p_key text, p_room text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); it items; fp numeric; fw numeric;
begin
  select * into it from items where code = p_item and active;
  if it is null then raise exception 'item inválido'; end if;
  if length(coalesce(p_key,'')) < 6 then raise exception 'chave inválida'; end if;
  fp := least(greatest(bal('promo:'||u),0), it.price); fw := it.price - fp;
  perform post_tx('buy','buy:'||u||':'||p_key,u,null,jsonb_build_array(
    jsonb_build_object('a','promo:'||u,'v',-fp), jsonb_build_object('a','house:promo','v',fp),
    jsonb_build_object('a','wallet:'||u,'v',-fw), jsonb_build_object('a','house:shop','v',fw)),
    jsonb_build_object('item',it.code,'name',it.name,'room',p_room,'promo',fp));
  return jsonb_build_object('ok',true,'item',it.code,'balance',bal('wallet:'||u),'promo',bal('promo:'||u));
end $$;

create or replace function public.skin_buy(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); it items; fp numeric; fw numeric;
begin
  select * into it from items where code = p_code and kind = 'skin' and active;
  if it is null then raise exception 'skin indisponível'; end if;
  if exists(select 1 from inventory where user_id=u and item=p_code) then raise exception 'você já tem essa skin'; end if;
  fp := least(greatest(bal('promo:'||u),0), it.price); fw := it.price - fp;
  perform post_tx('buy','skin:'||u||':'||p_code,u,null,jsonb_build_array(
    jsonb_build_object('a','promo:'||u,'v',-fp), jsonb_build_object('a','house:promo','v',fp),
    jsonb_build_object('a','wallet:'||u,'v',-fw), jsonb_build_object('a','house:shop','v',fw)),
    jsonb_build_object('item',it.code,'name',it.name,'promo',fp));
  insert into inventory(user_id,item) values(u,p_code);
  update profiles set skin = p_code where id = u;
  return skins_info();
end $$;

-- Corrige compras antigas: move para house:promo a parte que foi paga com moedas de jogo.
do $$
declare t record;
begin
  for t in select x.id, (x.meta->>'promo')::numeric as fp from ledger_tx x
           where x.kind = 'buy' and coalesce((x.meta->>'promo')::numeric,0) > 0
             and exists(select 1 from ledger_entries e where e.tx_id = x.id and e.account = 'house:shop')
             and not exists(select 1 from ledger_entries e where e.tx_id = x.id and e.account = 'house:promo')
  loop
    perform post_tx('adjust','fix:shop_promo:'||t.id,null,null,jsonb_build_array(
      jsonb_build_object('a','house:shop','v',-t.fp), jsonb_build_object('a','house:promo','v',t.fp)),
      jsonb_build_object('why','compra paga com moedas de jogo não é receita','tx',t.id));
  end loop;
end $$;
