-- Desfaz a 20270104000000_nh_criador.sql. Para só desligar, prefira: select adm_criador_config('{"on_":false,"sell_on":false,"commission_on":false}');
-- Recusa se alguém já abriu loja, pediu peça ou gerou comissão destas regras: nesse caso os lançamentos ficam no livro-caixa e o certo é desligar.
-- Use antes de tools/loja/desfazer_nh_store.sql. Os arquivos dos dois depósitos, se houver, precisam ser apagados pela API de arquivos antes.
begin;
do $$ begin
  if exists(select 1 from criador_shops) or exists(select 1 from criador_orders) or exists(select 1 from criador_sales) or exists(select 1 from aff_commissions where kind in ('buy10','creator_sale','spend')) then raise exception 'já existem lojas, peças ou comissões de jogadores: desligue com adm_criador_config em vez de apagar'; end if;
  if exists(select 1 from storage.objects where bucket_id in ('criador-fotos','criador-pecas')) then raise exception 'ainda há arquivos em criador-fotos ou criador-pecas: apague-os primeiro'; end if; end $$;
select cron.unschedule('nh-criador-rotina');
drop policy criador_foto_envia on storage.objects; drop policy criador_peca_ve on storage.objects;
drop trigger gastos_le on ledger_entries; drop trigger criador_guarda on store_products;
-- devolve cada trecho trocado ao que era, e para se algum deles tiver mudado depois
create function pg_temp.volta(f text, de text, para text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(('public.'||f)::regprocedure); begin
  if (length(d) - length(replace(d,de,''))) / length(de) <> 1 then raise exception 'desfazer lojas dos jogadores: % mudou, confira este trecho: %', f, left(de,80); end if; execute replace(d,de,para); end $$;
select pg_temp.volta('aff_statement(text,integer)',', criador_ordem(c) "order"',''), pg_temp.volta('aff_statement(text,integer)','upper(left(a.commission_id::text,8)), null, null','upper(left(a.commission_id::text,8)), null'),
  pg_temp.volta('aff_statement(text,integer)','p.pay_on, null from','p.pay_on from'), pg_temp.volta('aff_home()',',''store'',(select jsonb_build_object(''fee_bps'',k.fee_bps,''block'',k.block_cents,''reward'',k.block_reward_cents) from criador_config k where k.commission_on and (m <> ''real'' or k.commission_approved_at is not null))','');
select pg_temp.volta('aff_home()',',''buy10'',''creator_sale'',''spend'']',']'), pg_temp.volta('adm_aff()',',''buy10'',''creator_sale'',''spend'']',']'),
  pg_temp.volta('store_buy(text,text,text[],text,text)','perform criador_antes(u,p_look,p_items,total); ',''), pg_temp.volta('store_buy(text,text,text[],text,text)','perform criador_venda(oid); ',''),
  pg_temp.volta('adm_store_refund(uuid,uuid[],text,text)','perform criador_volta(i.id); ',''), pg_temp.volta('store_catalog()','(store_live(p) and p.creator is null)','store_live(p)'),
  pg_temp.volta('store_look_of(text)',' and criador_pode_ver(product,u)',''), pg_temp.volta('store_card(store_products,uuid)','''creator'',criador_de(p),','');
alter table aff_commissions drop constraint aff_commissions_kind_check, add constraint aff_commissions_kind_check check (kind in ('cpa','deposit','win','nh_store'));
do $$ declare f record; begin for f in select oid::regprocedure p from pg_proc where pronamespace = 'public'::regnamespace and (proname like 'criador\_%' or proname like 'adm\_criador%' or proname like 'gastos\_%') loop execute 'drop function if exists '||f.p||' cascade'; end loop; end $$;
drop table gastos, criador_reports, criador_sales, criador_trash, criador_orders, criador_shops, criador_config;
alter table store_products drop constraint store_products_creator, drop column creator, drop column cost_cents, drop column on_shop, drop column on_club, drop column review, drop column review_note, drop column gone_at;
alter table store_owned alter column item_id set not null;
delete from storage.buckets where id in ('criador-fotos','criador-pecas');
commit;
