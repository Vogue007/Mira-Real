-- NeewHonor City: cortes, barbas, tatuagens e danças pagos em NC da carteira que já existe, e o visual da pessoa.
-- Nasce DESLIGADA (city_config). Instalar não cobra nada. Os preços abaixo são exemplos configuráveis, não preço comercial.
-- Depende de post_tx, bal, uid_or_fail, aff_frozen, aff_nc e store_cents, que já existem (esta última da migração da NH Store). Desfazer: tools/estilo/desfazer_nh_city.sql.
begin;
create table public.city_config(id int primary key default 1 check (id = 1), catalog_on boolean not null default false, buy_on boolean not null default false);
insert into public.city_config default values;
create table public.city_items(
  code text primary key check (code ~ '^(corte|barba|tattoo|danca)_[a-z0-9_]{2,40}$'),
  kind text not null check (kind in ('corte','barba','tattoo','danca')), check (code like kind||'\_%'),
  name text not null check (length(name) between 2 and 60), price_cents bigint not null check (price_cents between 1 and 100000), on_sale boolean not null default true, pos int not null default 0);
create table public.city_orders(
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users, key text not null, unique(user_id, key), -- o mesmo toque em comprar nunca vira dois pedidos
  total_cents bigint not null check (total_cents > 0), lines jsonb not null, created_at timestamptz not null default now());
create table public.city_owned(user_id uuid not null references auth.users, item text not null references public.city_items, order_id uuid not null references public.city_orders, at timestamptz not null default now(), primary key(user_id, item));
create table public.city_look(user_id uuid primary key references auth.users on delete cascade, look jsonb not null default '{}', saved jsonb not null default '[]', place jsonb not null default '{}');
do $$ declare t text; begin foreach t in array array['city_config','city_items','city_orders','city_owned','city_look'] loop execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from public, anon, authenticated', t); end loop; end $$;
create trigger city_orders_ro before update or delete on public.city_orders for each row execute function public.aff_frozen();

insert into public.city_items(code,kind,name,price_cents,pos)
select k||'_'||split_part(x,':',1), k, split_part(x,':',2), split_part(x,':',3)::bigint, n from (values
  ('corte','raspado:Raspado:100,militar:Militar:100,degrade:Degradê na régua:200,degrade_alto:Degradê alto:200,moicano:Moicano:200,black:Black curto:200,social:Social:200,texturizado:Texturizado:200,tigela:Franja reta:200,crespo:Crespo curto:200,nago:Nagô curto:300,dread:Dread longo:300,coque:Coque:200,rabo:Rabo de cavalo:200,liso:Liso longo:200,chanel:Chanel de lado:200,bob:Bob reto:200,franja:Bob com franja:200,tranca:Trança lateral:300,trancado:Coque trançado:300'),
  ('barba','porfazer:Por fazer:100,baixa:Baixa alinhada:100,cheia:Cheia:100,cavanhaque:Cavanhaque:100,bigode:Bigode:100'),
  ('tattoo','nh:Emblema NH:200,tigre:Tigre:400,leao:Leão coroado:400,adaga:Adaga e rosa:300,dragao:Dragão:400,corvo:Corvo:300,lotus:Lótus:200,bussola:Bússola:200,beijaflor:Beija-flor:300,cobra:Cobra:300,caveira:Caveira e rosas:400,escorpiao:Escorpião:300,aguia:Águia:400,oni:Oni:400,samurai:Samurai:400,tucano:Tucano:300,ancora:Âncora:200,rio:Pão de Açúcar:300,mandala:Mandala:300,honor:Honor:200,rosa:Rosa:200,calcadao:Calçadão:300,tribal:Tribal:200,geo:Geométrica:200,linhas:Linhas:200'),
  ('danca','samba:Samba no pé:400,passinho:Passinho:400,hiphop:Hip hop:300,step:Step:300,leve:Mão no alto:300,ritmo:No ritmo:300,vitoria:Vitória:300')) v(k,l), unnest(string_to_array(l,',')) with ordinality u(x,n);

create function public.city_open(p_buy boolean) returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
begin if not (select catalog_on and (buy_on or not p_buy) from city_config where id = 1) then raise exception '%', case when p_buy then 'as compras da City estão fechadas agora' else 'os estúdios da City ainda não estão abertos' end; end if; end $$;

-- com dinheiro de verdade, a mesma regra da NH Store: só quem passou na verificação de 18 anos compra
create function public.city_maior(p_user uuid) returns void language plpgsql stable security definer set search_path = public, pg_temp as $$ begin
  if (select real_money from settings where id = 1) and avatar_adult(p_user) <> 'ok' then raise exception 'com NeewCoin de verdade, comprar na City exige a verificação de 18 anos'; end if; end $$;

-- o visual só guarda o que é da pessoa; qualquer outra coisa enviada é descartada
create function public.city_clean(p_user uuid, p jsonb) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with dono as (select item from city_owned where user_id = p_user), cor as (select array['preto','castanho','mel','ruivo','loiro','platinado','grisalho','vinho','rosa','azul','verde','roxo'] c),
  n as (select t, ord, (select jsonb_object_agg(k, round(least(greatest(case when jsonb_typeof(t->k) = 'number' then (t->>k)::numeric else d end, a), b), 3)) from (values('scale',1,.5,1.6),('along',0,-1,1),('around',0,-180,180),('turn',0,-180,180)) q(k,d,a,b)) num
    from jsonb_array_elements(case when jsonb_typeof(p->'tats') = 'array' then p->'tats' else '[]' end) with ordinality x(t,ord) where jsonb_typeof(t) = 'object'),
  tt as (select jsonb_build_object('id',t->>'id','place',t->>'place') || num v, ord from n where t->>'id' in (select item from dono) and t->>'id' like 'tattoo\_%' and t->>'place' in ('ante_e','ante_d','braco_e','braco_d','pescoco','coxa_e','coxa_d','canela_e','canela_d') order by ord limit 6)
  select jsonb_build_object('hair',coalesce((select item from dono where item = p->>'hair' and item like 'corte\_%'),''),'beard',coalesce((select item from dono where item = p->>'beard' and item like 'barba\_%'),''),
    'hairColor',case when p->>'hairColor' = any((select c from cor)::text[]) then p->>'hairColor' else 'castanho' end,'beardColor',case when p->>'beardColor' = any((select c from cor)::text[]) then p->>'beardColor' else '' end,
    'tats',(select coalesce(jsonb_agg(v order by ord),'[]') from tt)) $$;

create function public.city_catalog() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := auth.uid(); c city_config; l city_look;
begin
  select * into c from city_config where id = 1; if not c.catalog_on then return jsonb_build_object('on',false); end if; select * into l from city_look where user_id = u;
  return jsonb_build_object('on',true,'buy',c.buy_on,'test',not (select real_money from settings where id = 1),'balance',case when u is not null then store_cents(bal('wallet:'||u)) end,
    'items',(select coalesce(jsonb_agg(jsonb_build_object('code',i.code,'kind',i.kind,'name',i.name,'price',i.price_cents,'owned',o.item is not null) order by i.kind, i.pos),'[]') from city_items i left join city_owned o on o.item = i.code and o.user_id = u where i.on_sale or o.item is not null),
    'look',case when u is not null then city_clean(u,coalesce(l.look,'{}')) end,'saved',case when u is not null then coalesce(l.saved,'[]') else '[]' end,'place',case when u is not null then coalesce(l.place,'{}') end);
end $$;

create function public.city_lines(p_user uuid, p_items text[]) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('lines',coalesce(jsonb_agg(jsonb_build_object('code',code,'name',name,'price',price_cents) order by code),'[]'),'total',coalesce(sum(price_cents),0)::bigint,'hash',md5(coalesce(string_agg(code||':'||price_cents,'|' order by code),'')))
  from city_items i where code = any(p_items) and on_sale and not exists(select 1 from city_owned o where o.user_id = p_user and o.item = i.code) $$;
create function public.city_quote(p_items text[]) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); begin perform city_open(true); perform city_maior(u); if coalesce(array_length(p_items,1),0) not between 1 and 12 then raise exception 'escolha de 1 a 12 itens'; end if; return city_lines(u,p_items) || jsonb_build_object('balance',store_cents(bal('wallet:'||u))); end $$;
create function public.city_receipt(p_order uuid) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id',id,'ref',upper(left(id::text,8)),'at',created_at,'total',total_cents,'lines',lines,'balance',store_cents(bal('wallet:'||user_id))) from city_orders where id = p_order $$;

-- Débito, entrega e pedido na mesma transação. Repetir a mesma chave devolve o mesmo recibo sem cobrar. p_hash é o resumo que a tela mostrou.
create function public.city_buy(p_key text, p_items text[], p_hash text) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); q jsonb; o city_orders; total bigint; oid uuid := gen_random_uuid();
begin
  if length(coalesce(p_key,'')) not between 8 and 80 then raise exception 'chave inválida'; end if;
  perform pg_advisory_xact_lock(hashtextextended('store:'||u,0)); -- a mesma trava da NH Store: uma compra por vez por pessoa
  select * into o from city_orders where user_id = u and key = p_key; if o.id is not null then return city_receipt(o.id) || jsonb_build_object('already',true); end if;
  perform city_open(true); perform city_maior(u); if coalesce(array_length(p_items,1),0) not between 1 and 12 then raise exception 'escolha de 1 a 12 itens'; end if;
  perform 1 from city_items where code = any(p_items) order by code for share; q := city_lines(u,p_items); total := (q->>'total')::bigint;
  if total <= 0 then raise exception 'você já tem estes itens'; end if; if q->>'hash' is distinct from p_hash then raise exception 'o resumo mudou: confira e confirme de novo'; end if;
  perform post_tx('store','city:'||oid,u,null,jsonb_build_array(jsonb_build_object('a','wallet:'||u,'v',-aff_nc(total)),jsonb_build_object('a','house:shop','v',aff_nc(total))),jsonb_build_object('name','NeewHonor City','order',oid));
  insert into city_orders(id,user_id,key,total_cents,lines) values(oid,u,p_key,total,q->'lines'); insert into city_owned(user_id,item,order_id) select u, x->>'code', oid from jsonb_array_elements(q->'lines') x;
  return city_receipt(oid);
end $$;

-- visual vestido e até 6 combinações guardadas: equipar de novo nunca cobra
create function public.city_look_set(p_look jsonb, p_saved jsonb default null) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); k jsonb := city_clean(u,p_look); s jsonb;
begin
  perform city_open(false); if length(coalesce(p_look,'{}')::text) + length(coalesce(p_saved,'[]')::text) > 20000 then raise exception 'visual inválido'; end if;
  if jsonb_typeof(p_saved) = 'array' then select coalesce(jsonb_agg(city_clean(u,x) order by n),'[]') into s from (select x, n from jsonb_array_elements(p_saved) with ordinality e(x,n) where jsonb_typeof(x) = 'object' order by n limit 6) z; end if;
  insert into city_look(user_id,look,saved) values(u,k,coalesce(s,'[]')) on conflict (user_id) do update set look = excluded.look, saved = coalesce(s,city_look.saved);
  return jsonb_build_object('look',k,'saved',(select saved from city_look where user_id = u));
end $$;

-- veículo, pintura e decoração preferidos: só gosto da pessoa, sem posse e sem valor; campos e valores fora do formato são descartados
create function public.city_place_set(p_place jsonb) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); v jsonb;
begin
  perform city_open(false); select coalesce(jsonb_object_agg(key,value),'{}') into v from jsonb_each_text(case when jsonb_typeof(p_place) = 'object' then p_place else '{}' end) where key in ('veiculo','pintura','acab','parede','piso','sofa','luz','arte','planta') and value ~ '^[a-z0-9_]{1,16}$';
  insert into city_look(user_id,place) values(u,v) on conflict (user_id) do update set place = excluded.place; return v;
end $$;

do $$ declare f text; begin
  foreach f in array array['city_open(boolean)','city_clean(uuid,jsonb)','city_lines(uuid,text[])','city_receipt(uuid)','city_catalog()','city_quote(text[])','city_buy(text,text[],text)','city_look_set(jsonb,jsonb)','city_place_set(jsonb)'] loop execute format('revoke all on function public.%s from public, anon, authenticated', f); end loop;
  foreach f in array array['city_quote(text[])','city_buy(text,text[],text)','city_look_set(jsonb,jsonb)','city_place_set(jsonb)'] loop execute format('grant execute on function public.%s to authenticated', f); end loop;
  grant execute on function public.city_catalog() to anon, authenticated;
end $$;
-- a conferência da NH Store olha o mesmo tipo de lançamento: as compras da City têm a conferência delas
do $$ declare d text := pg_get_functiondef('public.store_audit()'::regprocedure); a text := 't.kind = ''store'' and not exists'; begin
  if (length(d) - length(replace(d,a,''))) / length(a) <> 1 then raise exception 'store_audit mudou: confira o trecho do débito sem pedido'; end if; execute replace(d,a,'t.kind = ''store'' and t.ref not like ''city:%'' and not exists'); end $$;
-- Confere pedidos, carteira e entrega entre si. Vazio = tudo fecha.
create function public.city_audit() returns table(problem text, ref text, expected numeric, found numeric) language sql stable security definer set search_path = public, pg_temp as $$
  select 'pedido x débito', o.id::text, aff_nc(-o.total_cents), coalesce(l.v,0) from city_orders o left join lateral (select sum(e.amount) v from ledger_tx t join ledger_entries e on e.tx_id = t.id where t.ref = 'city:'||o.id and e.account = 'wallet:'||o.user_id) l on true where coalesce(l.v,0) <> aff_nc(-o.total_cents)
  union all select 'débito sem pedido', t.ref, 1, 0 from ledger_tx t where t.ref like 'city:%' and not exists(select 1 from city_orders o where 'city:'||o.id = t.ref)
  union all select 'pedido x itens', o.id::text, jsonb_array_length(o.lines), count(w.item) from city_orders o left join city_owned w on w.order_id = o.id group by o.id, o.lines having count(w.item) <> jsonb_array_length(o.lines) $$;
revoke execute on function public.city_maior(uuid), public.city_audit() from public, anon, authenticated;
commit;
