-- Catálogo de personagens prontos: comprados uma vez com NC da carteira que já existe e usados no lugar do operador.
-- Nasce DESLIGADO (persona_config). Instalar não cobra nada. Preço inicial pedido pelo dono: 35 NC; muda por adm_persona_set.
-- Depende de post_tx, bal, uid_or_fail, admin_guard, aff_frozen, aff_nc, store_cents, avatar_adult, criador_visual e store_audit. Desfazer: tools/personagens/desfazer_nh_personagens.sql.
begin;
create table public.persona_config(id int primary key default 1 check (id = 1), catalog_on boolean not null default false, buy_on boolean not null default false);
insert into public.persona_config default values;
create table public.persona_items(
  code text primary key check (code ~ '^[a-z]{2,20}$'), name text not null check (length(name) between 2 and 24), body text not null check (body in ('m','f')),
  price_cents bigint not null default 3500 check (price_cents between 100 and 100000), on_sale boolean not null default true, pos int not null default 0);
create table public.persona_orders(
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users, key text not null, unique(user_id, key), -- o mesmo toque em comprar nunca vira dois pedidos
  item text not null references public.persona_items, total_cents bigint not null check (total_cents > 0), created_at timestamptz not null default now());
create table public.persona_owned(user_id uuid not null references auth.users, item text not null references public.persona_items, order_id uuid not null unique references public.persona_orders, at timestamptz not null default now(), primary key(user_id, item));
create table public.persona_wear(user_id uuid primary key references auth.users on delete cascade, item text not null, foreign key(user_id, item) references public.persona_owned(user_id, item) on delete cascade);
do $$ declare t text; begin foreach t in array array['persona_config','persona_items','persona_orders','persona_owned','persona_wear'] loop execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from public, anon, authenticated', t); end loop; end $$;
create trigger persona_orders_ro before update or delete on public.persona_orders for each row execute function public.aff_frozen();

insert into public.persona_items(code,name,body,pos) values ('leo','Leo','m',1),('ryo','Ryo','m',2),('hana','Hana','f',3),('vex','Vex','f',4),('dante','Dante','m',5),('valentina','Valentina','f',6),('kito','Kito','m',7),('zuri','Zuri','f',8),('tox','Tox','m',9);

create function public.persona_catalog() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := auth.uid(); c persona_config;
begin
  select * into c from persona_config where id = 1; if not c.catalog_on then return jsonb_build_object('on',false); end if;
  return jsonb_build_object('on',true,'buy',c.buy_on,'balance',case when u is not null then store_cents(bal('wallet:'||u)) end,
    'adult',case when u is null then null when (select real_money from settings where id = 1) then avatar_adult(u) else 'ok' end, 'wear',(select item from persona_wear where user_id = u),
    'items',(select coalesce(jsonb_agg(jsonb_build_object('code',i.code,'name',i.name,'body',i.body,'price',i.price_cents,'owned',o.item is not null) order by i.pos, i.code),'[]') from persona_items i left join persona_owned o on o.item = i.code and o.user_id = u where i.on_sale or o.item is not null));
end $$;

create function public.persona_receipt(p_order uuid) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id',o.id,'at',o.created_at,'item',o.item,'total',o.total_cents,'balance',store_cents(bal('wallet:'||o.user_id))) from persona_orders o where o.id = p_order $$;

-- Débito, pedido e entrega na mesma transação. Repetir a mesma chave devolve o mesmo recibo sem cobrar. p_price é o preço que a tela mostrou.
create function public.persona_buy(p_key text, p_item text, p_price bigint) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); o persona_orders; i persona_items; oid uuid := gen_random_uuid();
begin
  if length(coalesce(p_key,'')) not between 8 and 80 then raise exception 'chave inválida'; end if;
  perform pg_advisory_xact_lock(hashtextextended('store:'||u,0)); -- a mesma trava da NH Store: uma compra por vez por pessoa
  select * into o from persona_orders where user_id = u and key = p_key; if o.id is not null then return persona_receipt(o.id) || jsonb_build_object('already',true); end if;
  if not (select catalog_on and buy_on from persona_config where id = 1) then raise exception 'a venda de personagens está fechada agora'; end if;
  if (select real_money from settings where id = 1) and avatar_adult(u) <> 'ok' then raise exception 'com NeewCoin de verdade, comprar personagens exige a verificação de 18 anos'; end if;
  select * into i from persona_items where code = p_item and on_sale for share; if i.code is null then raise exception 'este personagem não está à venda'; end if;
  if exists(select 1 from persona_owned where user_id = u and item = i.code) then raise exception 'você já tem este personagem'; end if;
  if i.price_cents is distinct from p_price then raise exception 'o preço mudou: confira e confirme de novo'; end if;
  perform post_tx('store','personagem:'||oid,u,null,jsonb_build_array(jsonb_build_object('a','wallet:'||u,'v',-aff_nc(i.price_cents)),jsonb_build_object('a','house:shop','v',aff_nc(i.price_cents))),jsonb_build_object('name','Personagem '||i.name,'order',oid));
  insert into persona_orders(id,user_id,key,item,total_cents) values(oid,u,p_key,i.code,i.price_cents); insert into persona_owned(user_id,item,order_id) values(u,i.code,oid);
  return persona_receipt(oid);
end $$;

-- usar um personagem comprado, ou nenhum (null): trocar nunca cobra, mesmo com a venda fechada
create function public.persona_use(p_item text) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); begin
  if p_item is null then delete from persona_wear where user_id = u; return null; end if;
  if not exists(select 1 from persona_owned where user_id = u and item = p_item) then raise exception 'você ainda não tem este personagem'; end if;
  insert into persona_wear values(u,p_item) on conflict (user_id) do update set item = excluded.item; return p_item; end $$;

-- O jogo, o lobby e o Club perguntam a criador_visual quem aparece: o personagem em uso vem antes da roupa da NH Store.
-- Todos da partida o veem, como já veem o operador: a resposta só diz qual é o personagem. Páginas antigas, sem "pieces", mostram o operador.
alter function public.criador_visual(text) rename to criador_visual_roupa;
create function public.criador_visual(p_nick text) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); r jsonb; begin
  select jsonb_build_object('persona',i.code,'body',i.body) into r from persona_wear w join profiles p on p.id = w.user_id join persona_items i on i.code = w.item where p.nick_key = nick_norm(p_nick) and (select catalog_on from persona_config where id = 1);
  return coalesce(r, criador_visual_roupa(p_nick)); end $$;

create function public.adm_persona_set(p_code text, p_price_cents bigint default null, p_on_sale boolean default null) returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin
  perform admin_guard('personagem',p_code,jsonb_build_object('price_cents',p_price_cents,'on_sale',p_on_sale)); update persona_items set price_cents = coalesce(p_price_cents,price_cents), on_sale = coalesce(p_on_sale,on_sale) where code = p_code; if not found then raise exception 'personagem não encontrado'; end if; end $$;
create function public.adm_persona_config(p_catalog boolean default null, p_buy boolean default null) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$ begin
  perform admin_guard('personagens_config',null,jsonb_build_object('catalog',p_catalog,'buy',p_buy)); update persona_config set catalog_on = coalesce(p_catalog,catalog_on), buy_on = coalesce(p_buy,buy_on) where id = 1; return (select to_jsonb(c) - 'id' from persona_config c); end $$;

-- a conferência da NH Store olha o mesmo tipo de lançamento: estas compras têm a conferência delas
do $$ declare d text := pg_get_functiondef('public.store_audit()'::regprocedure); a text := 't.ref not like ''city:%'''; begin
  if (length(d) - length(replace(d,a,''))) / length(a) <> 1 then raise exception 'store_audit mudou: confira o trecho do débito sem pedido'; end if; execute replace(d,a,a||' and t.ref not like ''personagem:%'''); end $$;
create function public.persona_audit() returns table(problem text, ref text, expected numeric, found numeric) language sql stable security definer set search_path = public, pg_temp as $$
  select 'pedido x débito', o.id::text, aff_nc(-o.total_cents), coalesce(l.v,0) from persona_orders o left join lateral (select sum(e.amount) v from ledger_tx t join ledger_entries e on e.tx_id = t.id where t.ref = 'personagem:'||o.id and e.account = 'wallet:'||o.user_id) l on true where coalesce(l.v,0) <> aff_nc(-o.total_cents)
  union all select 'débito sem pedido', t.ref, 1, 0 from ledger_tx t where t.ref like 'personagem:%' and not exists(select 1 from persona_orders o where 'personagem:'||o.id = t.ref)
  union all select 'pedido sem entrega', o.id::text, 1, 0 from persona_orders o where not exists(select 1 from persona_owned w where w.order_id = o.id) $$;

do $$ declare f text; begin
  foreach f in array array['persona_catalog()','persona_receipt(uuid)','persona_buy(text,text,bigint)','persona_use(text)','persona_audit()','criador_visual(text)','criador_visual_roupa(text)','adm_persona_set(text,bigint,boolean)','adm_persona_config(boolean,boolean)'] loop execute format('revoke all on function public.%s from public, anon, authenticated', f); end loop;
  foreach f in array array['persona_buy(text,text,bigint)','persona_use(text)','criador_visual(text)','adm_persona_set(text,bigint,boolean)','adm_persona_config(boolean,boolean)'] loop execute format('grant execute on function public.%s to authenticated', f); end loop;
  grant execute on function public.persona_catalog() to anon, authenticated;
end $$;
commit;
