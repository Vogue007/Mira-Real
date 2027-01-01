-- NH Store: roupas em NC da carteira, vitrine do afiliado e comissão NH_STORE dentro do Indique e ganhe que já existe.
-- Nasce DESLIGADA: catálogo, compra e comissão têm cada um a sua chave em store_config. Instalar não cobra, não paga e não lê o passado.
--
-- O que é de sempre: a carteira (post_tx), o vínculo (referrals), o extrato e o saque de sexta (aff_commissions e aff_payouts). Não há outro cadastro nem outra carteira.
-- O que é novo: as tabelas store_*. Uma peça vendida gera no máximo uma comissão do tipo 'nh_store', com origem store:<peça do pedido>.
-- A venda nunca conta como depósito, rodada ou taxa de partida. NX não compra roupa. Valores em centavos de NC inteiros; a fração da comissão fica com a empresa, como nas outras origens.
-- Desfazer: tools/loja/desfazer_nh_store.sql.
begin;

-- ---------------------------------------------------------------- chaves e regra de comissão
-- Uma regra nunca é editada: mudar a taxa é gravar outra. Cada pedido guarda a que valia na compra.
create table public.store_rules(
  id int generated always as identity primary key,
  name text not null unique,
  bps int not null check (bps between 0 and 5000),                       -- pontos-base: 1000 = 10%
  attribution text not null default 'indicador-direto-1',                -- quem recebe é sempre o indicador direto da conta; o link aberto só registra a visita
  created_at timestamptz not null default now()
);
insert into public.store_rules(name,bps) values('piloto-10',1000);
create table public.store_config(
  id int primary key default 1 check (id = 1),
  catalog_on boolean not null default false,
  buy_on boolean not null default false,
  commission_on boolean not null default false,
  rule_id int not null references public.store_rules,
  commission_approved_at timestamptz                                     -- com dinheiro real, comissão só depois da aprovação comercial
);
insert into public.store_config(rule_id) values((select id from public.store_rules where name = 'piloto-10'));

-- ---------------------------------------------------------------- catálogo
create table public.store_collections(slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'), name text not null);
create table public.store_products(
  code text primary key check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(code) <= 60), -- endereço público, não muda
  sku text not null unique,
  name text not null check (length(name) between 3 and 60),
  slot text not null check (slot in ('top','bottom','shoes')),
  collection text references public.store_collections,
  category text not null default 'roupa' check (category in ('roupa','calcado')), -- só estas categorias existem na loja; outra exige migração
  price_cents bigint not null check (price_cents between 1 and 100000),
  eligible boolean not null default true,                                -- entra na comissão
  status text not null default 'imported' check (status in ('imported','adjusting','testing','approved','published','archived')),
  starts_at timestamptz, ends_at timestamptz, check (ends_at is null or starts_at is null or ends_at > starts_at),
  models jsonb not null default '{}',                                    -- { corpo: { file, sha256, tris, bytes } }
  thumb text,
  source_id text not null unique, source_url text, author text, license text, changes text, -- origem de cada peça
  fit jsonb,                                                             -- relatório do encaixe, por corpo e movimento
  fit_ok_at timestamptz, license_ok_at timestamptz,
  version int not null default 1,                                        -- sobe quando preço ou conteúdo muda: a compra pede nova confirmação
  created_at timestamptz not null default now()
);
create table public.store_files(sha256 text primary key check (sha256 ~ '^[0-9a-f]{64}$'), product text not null references public.store_products, body text not null); -- o mesmo arquivo não entra duas vezes
create table public.store_looks(
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 60),
  name text not null check (length(name) between 3 and 40),
  owner uuid references auth.users on delete cascade,                    -- vazio: look da marca
  discount_cents bigint not null default 0 check (discount_cents >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (owner is null or discount_cents = 0)
);
create index on public.store_looks(owner);
create table public.store_look_items(look text not null references public.store_looks on delete cascade, product text not null references public.store_products, primary key(look, product));
create table public.store_weeks(starts_on date primary key check (extract(isodow from starts_on) = 1), title text not null, looks text[] not null); -- vitrine da semana, começando na segunda

-- ---------------------------------------------------------------- pedidos
create table public.store_orders(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users,
  key text not null, unique(user_id, key),                               -- o mesmo toque em comprar nunca vira dois pedidos
  look text, currency text not null default 'NC' check (currency = 'NC'),
  gross_cents bigint not null, discount_cents bigint not null, total_cents bigint not null check (total_cents > 0 and total_cents = gross_cents - discount_cents),
  origin_user uuid references auth.users,                                -- de quem era o link aberto (origem do acesso)
  paid_user uuid references auth.users,                                  -- afiliado remunerado: o indicador direto, ou vazio
  why text not null check (why in ('ok','sem_indicador','comissao_desligada','programa_desligado','saldo_de_bonus')),
  rule_id int not null references public.store_rules, bps int not null, attribution text not null, aff_mode text not null,
  created_at timestamptz not null default now(),
  check (paid_user <> user_id)
);
create index on public.store_orders(paid_user, created_at desc);
create index on public.store_orders(created_at desc);
create table public.store_order_items(
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.store_orders,
  product text not null references public.store_products, unique(order_id, product),
  name text not null, collection text, version int not null,
  price_cents bigint not null, discount_cents bigint not null default 0, net_cents bigint not null check (net_cents >= 0 and net_cents = price_cents - discount_cents),
  commission_cents bigint not null default 0 check (commission_cents >= 0),
  -- none: sem comissão. pending: falta lançar. done: lançada. undo: peça estornada, falta desfazer. undone: desfeita. review: já tinha sido paga, a equipe decide
  commission text not null default 'none' check (commission in ('none','pending','done','undo','undone','review')),
  refunded_at timestamptz, tries int not null default 0, note text
);
create index on public.store_order_items(id) where commission in ('pending','undo');
create table public.store_refunds(item_id uuid primary key references public.store_order_items, key text not null, cents bigint not null, reason text not null, by_admin uuid, at timestamptz not null default now());
create table public.store_owned(user_id uuid not null references auth.users, product text not null references public.store_products, item_id uuid not null unique references public.store_order_items, at timestamptz not null default now(), primary key(user_id, product));
create table public.store_wear(user_id uuid primary key references auth.users on delete cascade, body text not null default 'm' check (body in ('m','f')), skin int not null default 2 check (skin between 0 and 4), items text[] not null default '{}', show boolean not null default false); -- avatar da pessoa; show: deixa outros verem o look no Club
create table public.store_clicks(
  id bigint generated always as identity primary key, affiliate uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('look','product','collection')), target text not null, visitor text not null, day date not null, at timestamptz not null default now(),
  unique(affiliate, kind, target, visitor, day));

do $$ declare t text; begin
  foreach t in array array['store_rules','store_config','store_collections','store_products','store_files','store_looks','store_look_items','store_weeks','store_orders','store_order_items','store_refunds','store_owned','store_wear','store_clicks'] loop
    execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from public, anon, authenticated', t); end loop;
  foreach t in array array['store_rules','store_orders','store_refunds'] loop
    execute format('create trigger %I before update or delete on public.%I for each row execute function public.aff_frozen()', t||'_ro', t); end loop;
end $$;
create trigger store_items_keep before delete on public.store_order_items for each row execute function public.aff_frozen();

-- ---------------------------------------------------------------- a origem NH_STORE no programa atual
alter table public.aff_commissions drop constraint aff_commissions_kind_check, add constraint aff_commissions_kind_check check (kind in ('cpa','deposit','win','nh_store'));
-- O resumo do afiliado e o da equipe listam as origens uma a uma. Muda só essa lista na função que está no banco, para não trazer de volta uma versão antiga.
do $$ declare f text; d text; a text := 'array[''cpa'',''deposit'',''win'']'; begin
  foreach f in array array['aff_home()','adm_aff()'] loop
    d := pg_get_functiondef(('public.'||f)::regprocedure);
    if (length(d) - length(replace(d,a,''))) / length(a) <> 1 then raise exception 'NH Store: % mudou, confira a lista de origens', f; end if;
    execute replace(d, a, 'array[''cpa'',''deposit'',''win'',''nh_store'']'); end loop;
end $$;

-- ---------------------------------------------------------------- base
create function public.store_cents(p numeric) returns bigint language sql immutable as $$ select round(p * 100)::bigint $$;
-- na loja agora: publicada e dentro das datas
create function public.store_live(p public.store_products) returns boolean language sql stable as $$
  select p.status = 'published' and (p.starts_at is null or p.starts_at <= now()) and (p.ends_at is null or p.ends_at > now()) $$;
create function public.store_card(p public.store_products, p_user uuid) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('code',p.code,'name',p.name,'slot',p.slot,'collection',p.collection,'price',p.price_cents,'version',p.version,'thumb',p.thumb,
    'models',(select coalesce(jsonb_object_agg(k, v->>'file'),'{}') from jsonb_each(p.models) m(k,v)),'credit',concat_ws(' · ',p.author,p.license),'source',p.source_url,
    'state',case when p_user is not null and exists(select 1 from store_owned w where w.user_id = p_user and w.product = p.code) then 'owned' when store_live(p) then 'available' else 'out' end) $$;
create function public.store_look_card(l public.store_looks) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('slug',l.slug,'name',l.name,'official',l.owner is null,'discount',l.discount_cents,'items',(select coalesce(jsonb_agg(i.product order by array_position(array['top','bottom','shoes'],p.slot), i.product),'[]') from store_look_items i join store_products p on p.code = i.product where i.look = l.slug)) $$;
create function public.store_code(p_code text) returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select id from profiles where p_code ~ '^[A-Za-z0-9]{6}$' and ref_code = upper(p_code) $$;
create function public.store_open(p_what text) returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not (select case p_what when 'catalog' then catalog_on else catalog_on and buy_on end from store_config where id = 1) then
    raise exception '%', case p_what when 'catalog' then 'a NH Store ainda não está aberta' else 'as compras da NH Store estão fechadas agora' end; end if;
end $$;

-- ---------------------------------------------------------------- vitrine pública
-- Com login, diz o que a pessoa já tem. Peça comprada continua aparecendo para o dono, mesmo fora da coleção.
create function public.store_catalog() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := auth.uid(); c store_config;
begin
  select * into c from store_config where id = 1;
  if not c.catalog_on then return jsonb_build_object('on',false); end if;
  return jsonb_build_object('on',true,'buy',c.buy_on,'test',not (select real_money from settings where id = 1),
    'products',(select coalesce(jsonb_agg(store_card(p,u) order by p.sku),'[]') from store_products p where store_live(p) or exists(select 1 from store_owned w where w.user_id = u and w.product = p.code)),
    'looks',(select coalesce(jsonb_agg(store_look_card(l) order by l.created_at, l.slug),'[]') from store_looks l where l.owner is null and l.active),
    'collections',(select coalesce(jsonb_agg(jsonb_build_object('slug',k.slug,'name',k.name) order by k.name),'[]') from store_collections k where exists(select 1 from store_products p where p.collection = k.slug and store_live(p))),
    'week',(select jsonb_build_object('title',w.title,'looks',w.looks) from store_weeks w where w.starts_on <= (now() at time zone coalesce((select tz from aff_config where id = 1),'America/Sao_Paulo'))::date order by w.starts_on desc limit 1),
    'wear',(select jsonb_build_object('body',body,'skin',skin,'items',items,'show',show) from store_wear where user_id = u));
end $$;

-- O que um link abre. O código só diz se o link é de um afiliado: não muda o indicador de ninguém e não devolve quem é.
create function public.store_link(p_kind text, p_target text, p_code text default null) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := auth.uid(); l store_looks; codes text[]; nm text; a uuid := store_code(p_code);
begin
  perform store_open('catalog');
  if p_kind = 'look' then
    select * into l from store_looks where slug = p_target and active; nm := l.name; codes := array(select product from store_look_items where look = l.slug);
  elsif p_kind = 'product' then select name, array[code] into nm, codes from store_products where code = p_target and status in ('published','archived');
  elsif p_kind = 'collection' then select k.name, array(select code from store_products p where p.collection = k.slug and store_live(p) order by sku) into nm, codes from store_collections k where k.slug = p_target; end if;
  if nm is null or coalesce(array_length(codes,1),0) = 0 then return jsonb_build_object('found',false,'affiliate',a is not null); end if;
  return jsonb_build_object('found',true,'kind',p_kind,'target',p_target,'name',nm,'look',case when l.slug is not null then store_look_card(l) end,'affiliate',a is not null,
    'products',(select jsonb_agg(store_card(p,u) order by array_position(array['top','bottom','shoes'],p.slot), p.sku) from store_products p where p.code = any(codes)));
end $$;

-- Visita por link: uma por aparelho, alvo e dia. Não gera renda. O dono do link não conta.
create function public.store_visit(p_kind text, p_target text, p_code text, p_visitor text) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare a uuid := store_code(p_code); d date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if a is null or a = auth.uid() or p_visitor is null or p_visitor !~ '^[A-Za-z0-9-]{16,64}$' or not (select catalog_on from store_config where id = 1) then return false; end if;
  if (case p_kind when 'look' then not exists(select 1 from store_looks where slug = p_target and active) when 'product' then not exists(select 1 from store_products where code = p_target and status = 'published') when 'collection' then not exists(select 1 from store_collections where slug = p_target) else true end) then return false; end if;
  if (select count(*) from store_clicks where affiliate = a and day = d) >= 5000 then return false; end if; -- freio contra robôs
  insert into store_clicks(affiliate,kind,target,visitor,day) values(a,p_kind,p_target,encode(sha256(convert_to(p_visitor,'UTF8')),'hex'),d) on conflict do nothing;
  return found;
end $$;

-- ---------------------------------------------------------------- conta do carrinho
-- Uma linha por peça que falta e está à venda. O desconto do look vale na proporção do que falta e é repartido por peça, em centavos exatos.
create function public.store_lines(p_user uuid, p_look text, p_items text[]) returns table(product text, name text, collection text, version int, price bigint, discount bigint, eligible boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  with look as (select * from store_looks where slug = p_look and active), lk as (select i.product from store_look_items i join look on i.look = look.slug),
  whole as (select sum(p.price_cents)::bigint t from store_products p where p.code in (select product from lk)),
  base as (select p.*, sum(p.price_cents) over (order by p.code)::bigint cum, sum(p.price_cents) over ()::bigint t from store_products p
    where p.code = any(p_items) and store_live(p) and not exists(select 1 from store_owned w where w.user_id = p_user and w.product = p.code)),
  d as (select case when (select count(*) from base b where b.code not in (select product from lk)) = 0 and (select count(*) from lk) > 0
      -- só há desconto quando a pessoa leva tudo o que falta do look
      and not exists(select 1 from lk join store_products p on p.code = lk.product where store_live(p) and p.code not in (select code from base) and not exists(select 1 from store_owned w where w.user_id = p_user and w.product = p.code))
      then floor((select discount_cents from look)::numeric * (select max(t) from base) / (select t from whole))::bigint else 0 end v)
  select code, name, collection, version, price_cents, (floor(d.v::numeric * cum / t) - floor(d.v::numeric * (cum - price_cents) / t))::bigint, eligible from base, d order by code $$;

create function public.store_quote_of(p_user uuid, p_look text, p_items text[]) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('lines',coalesce(jsonb_agg(jsonb_build_object('code',product,'name',name,'price',price,'discount',discount,'net',price - discount) order by product),'[]'),
    'gross',coalesce(sum(price),0)::bigint,'discount',coalesce(sum(discount),0)::bigint,'total',coalesce(sum(price - discount),0)::bigint,
    'hash',md5(coalesce(string_agg(concat_ws(':',product,version,price,discount),'|' order by product),'')||'#'||coalesce(p_look,''))) from store_lines(p_user,p_look,p_items) $$;

create function public.store_quote(p_look text, p_items text[]) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail();
begin
  perform store_open('buy');
  if coalesce(array_length(p_items,1),0) not between 1 and 12 then raise exception 'escolha de 1 a 12 peças'; end if;
  return store_quote_of(u,p_look,p_items) || jsonb_build_object('balance',store_cents(bal('wallet:'||u)),
    'owned',(select coalesce(jsonb_agg(product),'[]') from store_owned where user_id = u and product = any(p_items)),
    'out',(select coalesce(jsonb_agg(p.code),'[]') from store_products p where p.code = any(p_items) and not store_live(p) and not exists(select 1 from store_owned w where w.user_id = u and w.product = p.code)));
end $$;

-- Débito, entrega e pedido na mesma transação: ou tudo, ou nada. p_hash é o resumo que a tela mostrou; se mudou, a pessoa confirma de novo.
create function public.store_buy(p_key text, p_look text, p_items text[], p_hash text, p_code text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); q jsonb; o store_orders; c store_config; r store_rules; ref uuid; m text := aff_mode(); reason text; total bigint; oid uuid := gen_random_uuid();
begin
  if length(coalesce(p_key,'')) not between 8 and 80 then raise exception 'chave inválida'; end if;
  perform pg_advisory_xact_lock(hashtextextended('store:'||u,0)); -- uma compra por vez por pessoa
  select * into o from store_orders where user_id = u and key = p_key;
  if o.id is not null then return store_receipt(o.id) || jsonb_build_object('already',true); end if;
  perform store_open('buy');
  if coalesce(array_length(p_items,1),0) not between 1 and 12 then raise exception 'escolha de 1 a 12 peças'; end if;
  perform 1 from store_products where code = any(p_items) order by code for share; -- preço e publicação não mudam no meio
  perform 1 from store_looks where slug = p_look for share;
  q := store_quote_of(u,p_look,p_items); total := (q->>'total')::bigint;
  if q->>'hash' is distinct from p_hash then raise exception 'o resumo mudou: confira e confirme de novo'; end if;
  if jsonb_array_length(q->'lines') = 0 then raise exception 'não falta nenhuma peça para comprar'; end if;
  if total <= 0 then raise exception 'valor inválido'; end if;
  select * into c from store_config where id = 1; select * into r from store_rules where id = c.rule_id;
  select referrer into ref from referrals where referred = u;
  reason := case when ref is null then 'sem_indicador' when not c.commission_on or (m = 'real' and c.commission_approved_at is null) then 'comissao_desligada' when m = 'off' then 'programa_desligado'
    when m = 'real' and store_cents(withdrawable(u)) < total then 'saldo_de_bonus' else 'ok' end; -- bônus não sacável não pode virar comissão sacável
  perform post_tx('store','store:'||oid,u,null,jsonb_build_array(jsonb_build_object('a','wallet:'||u,'v',-aff_nc(total)),jsonb_build_object('a','house:shop','v',aff_nc(total))),jsonb_build_object('name','NH Store','order',oid));
  insert into store_orders(id,user_id,key,look,gross_cents,discount_cents,total_cents,origin_user,paid_user,why,rule_id,bps,attribution,aff_mode)
    values(oid,u,p_key,(select slug from store_looks where slug = p_look),(q->>'gross')::bigint,(q->>'discount')::bigint,total,store_code(p_code),case when reason = 'ok' then ref end,reason,r.id,r.bps,r.attribution,m);
  insert into store_order_items(order_id,product,name,collection,version,price_cents,discount_cents,net_cents,commission_cents,commission)
    select oid, l.product, l.name, l.collection, l.version, l.price, l.discount, l.price - l.discount, k.v, case when k.v > 0 then 'pending' else 'none' end
      from store_lines(u,p_look,p_items) l, lateral (select case when reason = 'ok' and l.eligible then (l.price - l.discount) * r.bps / 10000 else 0 end v) k; -- divisão inteira
  insert into store_owned(user_id,product,item_id) select u, product, id from store_order_items where order_id = oid;
  perform store_settle(oid);
  return store_receipt(oid);
end $$;

create function public.store_receipt(p_order uuid) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id',o.id,'ref',upper(left(o.id::text,8)),'at',o.created_at,'total',o.total_cents,'discount',o.discount_cents,'balance',store_cents(bal('wallet:'||o.user_id)),
    'items',(select jsonb_agg(jsonb_build_object('code',product,'name',name,'net',net_cents,'refunded',refunded_at is not null) order by product) from store_order_items where order_id = o.id)) from store_orders o where o.id = p_order $$;

-- ---------------------------------------------------------------- comissão: a fila é a própria peça do pedido
-- Lança o que falta e desfaz o que foi estornado, com as funções do programa (aff_grant e aff_reverse). Repetir não lança de novo.
create function public.store_settle_now(p_order uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare o store_orders; i store_order_items; c uuid; res text;
begin
  select * into o from store_orders where id = p_order;
  if o.paid_user is null then return; end if;
  perform aff_lock(array[o.paid_user]);
  for i in select * from store_order_items where order_id = o.id and commission in ('pending','undo') order by id for update loop
    if i.commission = 'pending' then
      if aff_mode() <> o.aff_mode then raise exception 'NH Store: o modo do programa mudou'; end if;
      if not aff_join(o.user_id) then raise exception 'NH Store: vínculo não encontrado'; end if;
      perform aff_grant('nh_store',o.user_id,'store:'||i.id,i.commission_cents,null,o.aff_mode);
      update store_order_items set commission = 'done', note = null where id = i.id;
    else
      select id into c from aff_commissions where kind = 'nh_store' and referred = o.user_id and source = 'store:'||i.id;
      res := case when c is null then 'done' else aff_reverse(c,'estorno NH Store') end;
      update store_order_items set commission = case res when 'done' then 'undone' else 'review' end, note = null where id = i.id;
    end if;
  end loop;
end $$;
-- Nunca devolve erro: a venda e o estorno seguem, e a rotina repete o que faltou.
create function public.store_settle(p_order uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin perform store_settle_now(p_order);
  exception when others then update store_order_items set tries = tries + 1, note = left(sqlerrm,300) where order_id = p_order and commission in ('pending','undo'); end;
end $$;
create function public.store_housekeeping() returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare x uuid; n int := 0;
begin
  for x in select distinct order_id from store_order_items where commission in ('pending','undo') and tries < 2000 limit 200 loop perform store_settle(x); n := n + 1; end loop;
  return n;
end $$;

-- ---------------------------------------------------------------- minhas peças, avatar e Club
create function public.store_mine() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail();
begin
  return jsonb_build_object('balance',store_cents(bal('wallet:'||u)),'orders',(select coalesce(jsonb_agg(store_receipt(o.id) order by o.created_at desc),'[]') from (select * from store_orders where user_id = u order by created_at desc limit 30) o));
end $$;
create function public.store_wear_set(p_body text, p_skin int, p_items text[], p_show boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); ok text[];
begin
  ok := array(select product from store_owned where user_id = u and product = any(p_items)); -- só veste de verdade o que é seu
  insert into store_wear(user_id,body,skin,items,show) values(u,p_body,p_skin,ok,coalesce(p_show,false)) on conflict (user_id) do update set body = excluded.body, skin = excluded.skin, items = excluded.items, show = excluded.show;
end $$;
-- "Ver look" no Club: só as peças, só de quem deixou, só para quem está na conta. Não registra visita e não muda indicador.
create function public.store_look_of(p_nick text) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare w store_wear; u uuid := uid_or_fail(); cs text[];
begin
  if not (select catalog_on from store_config where id = 1) then return null; end if;
  select x.* into w from store_wear x join profiles p on p.id = x.user_id where p.nick_key = nick_norm(p_nick) and x.show;
  cs := array(select product from store_owned where user_id = w.user_id and product = any(w.items));
  if coalesce(array_length(cs,1),0) = 0 then return null; end if;
  return (select jsonb_agg(store_card(p,u) order by array_position(array['top','bottom','shoes'],p.slot)) from store_products p where p.code = any(cs));
end $$;

-- ---------------------------------------------------------------- Minha vitrine
create function public.store_look_save(p_name text, p_items text[], p_slug text default null) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); n text := btrim(regexp_replace(coalesce(p_name,''),'\s+',' ','g')); s text := p_slug; l store_looks;
begin
  perform store_open('catalog');
  if aff_mode() = 'off' then raise exception 'o programa Indique e ganhe está desligado'; end if;
  if length(n) not between 3 and 40 or n !~ '^[[:alnum:] .''&!-]+$' then raise exception 'use de 3 a 40 letras ou números no nome'; end if;
  if coalesce(array_length(p_items,1),0) not between 1 and 3 or (select count(distinct p.slot) from store_products p where p.code = any(p_items) and store_live(p)) <> array_length(p_items,1) then raise exception 'escolha peças à venda, uma de cada tipo'; end if;
  perform pg_advisory_xact_lock(hashtextextended('store-look:'||u,0));
  if s is null then
    if (select count(*) from store_looks where owner = u and active) >= 30 then raise exception 'você já tem 30 looks: apague um antes'; end if;
    s := btrim(regexp_replace(translate(lower(n),'áàâãäéèêëíìîïóòôõöúùûüçñ','aaaaaeeeeiiiiooooouuuucn'),'[^a-z0-9]+','-','g'),'-'); s := case when s = '' then 'look' else s end||'-'||substr(md5(gen_random_uuid()::text),1,6);
    insert into store_looks(slug,name,owner) values(s,n,u);
  else
    update store_looks set name = n where slug = s and owner = u and active; if not found then raise exception 'look não encontrado'; end if; delete from store_look_items where look = s;
  end if;
  insert into store_look_items(look,product) select s, x from unnest(p_items) x;
  select * into l from store_looks where slug = s; return store_look_card(l);
end $$;
create function public.store_look_drop(p_slug text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin update store_looks set active = false where slug = p_slug and owner = uid_or_fail(); if not found then raise exception 'look não encontrado'; end if; end $$;

-- Números da vitrine. Nada aqui diz quem comprou. origin: 'seu_link', 'outro_link' ou 'direto' é a origem do acesso; quem recebe é sempre a pessoa que está lendo.
create function public.store_aff(p_from date default null, p_to date default null, p_look text default null, p_collection text default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); z text := coalesce((select tz from aff_config where id = 1),'America/Sao_Paulo'); m text := aff_mode();
begin
  return (with k as (select c.* from store_clicks c where c.affiliate = u and (p_from is null or c.day >= p_from) and (p_to is null or c.day <= p_to)
      and (p_look is null or (c.kind = 'look' and c.target = p_look)) and (p_collection is null or (c.kind = 'collection' and c.target = p_collection) or (c.kind = 'product' and exists(select 1 from store_products p where p.code = c.target and p.collection = p_collection)) or (c.kind = 'look' and exists(select 1 from store_look_items i join store_products p on p.code = i.product where i.look = c.target and p.collection = p_collection)))),
    s as (select i.id, i.order_id, i.name, i.net_cents, i.commission_cents, i.refunded_at, o.created_at, o.look, o.bps, case when o.origin_user = u then 'seu_link' when o.origin_user is null then 'direto' else 'outro_link' end origin,
        case when i.commission = 'pending' then 'pending' else coalesce((select case when i.commission = 'review' then 'review' else aff_state(c,p) end from aff_commissions c left join aff_payouts p on p.id = c.payout_id where c.kind = 'nh_store' and c.referred = o.user_id and c.source = 'store:'||i.id),'reversed') end st
      from store_order_items i join store_orders o on o.id = i.order_id where o.paid_user = u and o.aff_mode = m and i.commission <> 'none'
        and (p_from is null or (o.created_at at time zone z)::date >= p_from) and (p_to is null or (o.created_at at time zone z)::date <= p_to) and (p_look is null or o.look = p_look) and (p_collection is null or i.collection = p_collection))
  select jsonb_build_object('mode',m,'code',(select ref_code from profiles where id = u),'bps',(select r.bps from store_rules r join store_config c on c.rule_id = r.id),'commission_on',(select commission_on and m <> 'off' and (m = 'test' or commission_approved_at is not null) from store_config),
    'clicks',(select count(*) from k),'orders',(select count(distinct order_id) from s),
    'sales',(select coalesce(sum(net_cents),0) from s),'sales_refunded',(select coalesce(sum(net_cents),0) from s where refunded_at is not null),
    'pending',(select coalesce(sum(commission_cents),0) from s where st = 'pending'),'available',(select coalesce(sum(commission_cents),0) from s where st = 'available'),
    'payout',(select coalesce(sum(commission_cents),0) from s where st in ('reserved','processing','paid')),'reversed',(select coalesce(sum(commission_cents),0) from s where st = 'reversed'),'review',(select coalesce(sum(commission_cents),0) from s where st = 'review'),
    'list',(select coalesce(jsonb_agg(to_jsonb(x) - 'n' order by x.n),'[]') from (select row_number() over (order by created_at desc, name) n, (created_at at time zone z)::date as day, upper(left(id::text,8)) ref, name item, (select l.name from store_looks l where l.slug = s.look) look, net_cents sale, commission_cents commission, bps, st state, origin from s order by created_at desc, id limit 60) x),
    'looks',(select coalesce(jsonb_agg(store_look_card(l) || jsonb_build_object('clicks',(select count(*) from store_clicks c where c.affiliate = u and c.kind = 'look' and c.target = l.slug)) order by l.created_at desc),'[]') from store_looks l where l.owner = u and l.active)));
end $$;

-- ---------------------------------------------------------------- equipe (tudo passa por admin_guard)
create function public.store_bodies_ok(p jsonb) returns boolean language sql immutable as $$ -- cada corpo precisa passar em andar, correr, dançar e sentar
  select p is not null and p <> '{}'::jsonb and not exists(select 1 from jsonb_each(p) b(k,v), unnest(array['walk','run','dance','sit']) m where coalesce((v->m->>'ok')::boolean,false) is not true) $$;

-- Lote: cada peça entra como "importada". Peça com a mesma origem ou o mesmo arquivo é recusada e as outras seguem.
create function public.adm_store_import(p_items jsonb) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare x jsonb; r jsonb := '[]'; why text; b record;
begin
  perform admin_guard('loja_importar', null, jsonb_build_object('pecas',jsonb_array_length(p_items)));
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 200 then raise exception 'lote de 1 a 200 peças'; end if;
  for x in select * from jsonb_array_elements(p_items) loop
    why := null;
    begin
      if exists(select 1 from store_products where source_id = x->>'source_id') then why := 'origem já importada';
      elsif exists(select 1 from store_files f, jsonb_each(coalesce(x->'models','{}')) m(k,v) where f.sha256 = m.v->>'sha256') then why := 'arquivo já importado';
      else
        if x->>'collection' is not null then insert into store_collections(slug,name) values(x->>'collection',coalesce(x->>'collection_name',x->>'collection')) on conflict do nothing; end if;
        insert into store_products(code,sku,name,slot,category,collection,price_cents,models,thumb,source_id,source_url,author,license,changes,fit)
          values(x->>'code',x->>'sku',x->>'name',x->>'slot',case x->>'slot' when 'shoes' then 'calcado' else 'roupa' end,x->>'collection',(x->>'price_cents')::bigint,coalesce(x->'models','{}'),x->>'thumb',x->>'source_id',x->>'source_url',x->>'author',x->>'license',x->>'changes',x->'fit');
        for b in select * from jsonb_each(coalesce(x->'models','{}')) m(k,v) loop insert into store_files(sha256,product,body) values(b.v->>'sha256',x->>'code',b.k); end loop;
      end if;
    exception when others then why := sqlerrm; end;
    r := r || jsonb_build_object('sku',x->>'sku','code',x->>'code','ok',why is null,'why',why);
  end loop;
  return r;
end $$;

create function public.adm_store_product(p_code text, p_patch jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare o store_products; n store_products;
begin
  perform admin_guard('loja_peca', p_code, p_patch);
  if exists(select 1 from jsonb_object_keys(p_patch) k where k not in ('name','price_cents','eligible','collection','starts_at','ends_at','author','license','source_url','changes','license_ok','fit_ok')) then raise exception 'campo inválido'; end if;
  select * into o from store_products where code = p_code for update; if o.code is null then raise exception 'peça não encontrada'; end if;
  n := jsonb_populate_record(o, p_patch - 'license_ok' - 'fit_ok');
  if p_patch ? 'license_ok' then n.license_ok_at := case when (p_patch->>'license_ok')::boolean then now() end; end if;
  if p_patch ?| array['author','license','source_url'] and not p_patch ? 'license_ok' then n.license_ok_at := null; end if; -- mudou a origem: confere de novo
  if p_patch ? 'fit_ok' then n.fit_ok_at := case when (p_patch->>'fit_ok')::boolean then now() end; end if;
  if n.license_ok_at is not null and (length(coalesce(n.author,'')) < 2 or coalesce(n.license,'') !~* '^(própria|cc0|cc by( |-|$)|mit|apache)' or n.license ~* 'nc') then raise exception 'licença: informe autoria e uma licença que permita uso comercial'; end if;
  if o.status = 'published' and (n.license_ok_at is null or n.fit_ok_at is null) then raise exception 'tire a peça da loja antes de mudar a origem ou o encaixe'; end if;
  update store_products set name = n.name, price_cents = n.price_cents, eligible = n.eligible, collection = n.collection, starts_at = n.starts_at, ends_at = n.ends_at, author = n.author, license = n.license, source_url = n.source_url, changes = n.changes,
    license_ok_at = n.license_ok_at, fit_ok_at = n.fit_ok_at, version = version + case when n.price_cents <> o.price_cents or n.name <> o.name then 1 else 0 end where code = p_code;
end $$;

create function public.adm_store_status(p_code text, p_to text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare p store_products; f jsonb; miss text[] := '{}';
begin
  perform admin_guard('loja_situacao', p_code, jsonb_build_object('para',p_to));
  select * into p from store_products where code = p_code for update; if p.code is null then raise exception 'peça não encontrada'; end if;
  if not coalesce(case p.status when 'imported' then p_to in ('adjusting','archived') when 'adjusting' then p_to in ('testing','archived') when 'testing' then p_to in ('adjusting','approved','archived') when 'approved' then p_to in ('adjusting','published','archived') when 'published' then p_to in ('approved','archived') when 'archived' then p_to in ('adjusting','approved') end,false) then raise exception 'essa mudança de situação não existe'; end if;
  if p_to in ('approved','published') then
    if p.license_ok_at is null then miss := miss || 'licença'::text; end if;
    if p.models = '{}'::jsonb then miss := miss || 'modelo 3D'::text; end if;
    if p.fit_ok_at is null or not store_bodies_ok(p.fit) then miss := miss || 'encaixe'::text; end if;
    if exists(select 1 from jsonb_each(p.models) m(k,v) where coalesce((v->>'tris')::int,1000000) > 12000 or coalesce((v->>'bytes')::int,100000000) > 900000) then miss := miss || 'desempenho'::text; end if;
    if array_length(miss,1) > 0 then raise exception 'falta validar: %', array_to_string(miss,', '); end if;
  end if;
  update store_products set status = p_to where code = p_code;
end $$;

create function public.adm_store_look(p_slug text, p_name text, p_items text[], p_discount_cents bigint default 0, p_active boolean default true) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare t bigint;
begin
  perform admin_guard('loja_look', p_slug, jsonb_build_object('nome',p_name,'pecas',p_items,'desconto',p_discount_cents,'ativo',p_active));
  if exists(select 1 from store_looks where slug = p_slug and owner is not null) then raise exception 'este look é de um afiliado'; end if;
  select sum(price_cents) into t from store_products where code = any(p_items); if t is null or coalesce(p_discount_cents,0) >= t then raise exception 'confira as peças e o desconto'; end if;
  insert into store_looks(slug,name,discount_cents,active) values(p_slug,p_name,coalesce(p_discount_cents,0),p_active) on conflict (slug) do update set name = excluded.name, discount_cents = excluded.discount_cents, active = excluded.active;
  delete from store_look_items where look = p_slug; insert into store_look_items(look,product) select p_slug, x from unnest(p_items) x;
end $$;
create function public.adm_store_week(p_starts date, p_title text, p_looks text[]) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform admin_guard('loja_semana', p_starts::text, jsonb_build_object('titulo',p_title,'looks',p_looks));
  if exists(select 1 from unnest(p_looks) x where not exists(select 1 from store_looks where slug = x and owner is null and active)) or coalesce(array_length(p_looks,1),0) = 0 then raise exception 'escolha looks da marca'; end if;
  insert into store_weeks values(p_starts,p_title,p_looks) on conflict (starts_on) do update set title = excluded.title, looks = excluded.looks;
end $$;

-- As três chaves e a taxa. Ligar a comissão com dinheiro real exige p_confirm, que registra a aprovação comercial.
create function public.adm_store_config(p_catalog boolean default null, p_buy boolean default null, p_commission boolean default null, p_bps int default null, p_confirm boolean default false) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare c store_config; rid int;
begin
  perform admin_guard('loja_config', null, jsonb_strip_nulls(jsonb_build_object('catalogo',p_catalog,'compra',p_buy,'comissao',p_commission,'bps',p_bps,'aprovado',p_confirm)));
  select * into c from store_config where id = 1 for update; rid := c.rule_id;
  if p_bps is not null and p_bps <> (select bps from store_rules where id = rid) then insert into store_rules(name,bps) values('taxa-'||p_bps||'-'||to_char(clock_timestamp(),'YYYYMMDDHH24MISSUS'),p_bps) returning id into rid; end if;
  if coalesce(p_commission,c.commission_on) and aff_mode() = 'real' and not p_confirm and (p_commission and not c.commission_on or rid <> c.rule_id) then raise exception 'com dinheiro real, a comissão exige a aprovação comercial'; end if;
  update store_config set catalog_on = coalesce(p_catalog,catalog_on), buy_on = coalesce(p_buy,buy_on), commission_on = coalesce(p_commission,commission_on), rule_id = rid, commission_approved_at = case when p_confirm then now() when p_commission is false then null else commission_approved_at end where id = 1;
end $$;

-- Estorno por peça (p_items vazio = o pedido todo). Devolve o valor pago, tira a peça do inventário e desfaz a comissão daquela peça, pela taxa original. Repetir não faz nada.
create function public.adm_store_refund(p_order uuid, p_items uuid[], p_key text, p_reason text) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare o store_orders; i store_order_items; n int := 0; v bigint := 0;
begin
  perform admin_guard('loja_estorno', p_order::text, jsonb_build_object('pecas',p_items,'chave',p_key,'motivo',p_reason));
  if length(coalesce(p_key,'')) < 4 or length(btrim(coalesce(p_reason,''))) < 3 then raise exception 'escreva o motivo do estorno'; end if;
  select * into o from store_orders where id = p_order; if o.id is null then raise exception 'pedido não encontrado'; end if;
  perform pg_advisory_xact_lock(hashtextextended('store:'||o.user_id,0));
  if p_items is not null and exists(select 1 from unnest(p_items) x where not exists(select 1 from store_order_items where id = x and order_id = o.id)) then raise exception 'peça de outro pedido'; end if;
  for i in select * from store_order_items where order_id = o.id and refunded_at is null and (p_items is null or id = any(p_items)) order by id for update loop
    insert into store_refunds(item_id,key,cents,reason,by_admin) values(i.id,p_key,i.net_cents,left(btrim(p_reason),300),auth.uid());
    perform post_tx('store_refund','store_refund:'||i.id,o.user_id,null,jsonb_build_array(jsonb_build_object('a','house:shop','v',-aff_nc(i.net_cents)),jsonb_build_object('a','wallet:'||o.user_id,'v',aff_nc(i.net_cents))),jsonb_build_object('name','Estorno NH Store','order',o.id));
    delete from store_owned where item_id = i.id; update store_wear set items = array_remove(items,i.product) where user_id = o.user_id;
    update store_order_items set refunded_at = now(), commission = case when commission in ('pending','done') then 'undo' else commission end, tries = 0 where id = i.id;
    n := n + 1; v := v + i.net_cents;
  end loop;
  if n > 0 then perform store_settle(o.id); end if;
  return jsonb_build_object('refunded',n,'cents',v,'already',n = 0);
end $$;

-- Confere pedidos, carteira, entrega e comissão entre si. Vazio = tudo fecha.
create function public.store_audit() returns table(problem text, ref text, expected numeric, found numeric) language sql stable security definer set search_path = public, pg_temp as $$
  select 'pedido x débito', o.id::text, aff_nc(-o.total_cents), coalesce(l.v,0) from store_orders o left join lateral (select sum(e.amount) v from ledger_tx t join ledger_entries e on e.tx_id = t.id where t.ref = 'store:'||o.id and e.account = 'wallet:'||o.user_id) l on true where coalesce(l.v,0) <> aff_nc(-o.total_cents)
  union all select 'débito sem pedido', t.ref, 1, 0 from ledger_tx t where t.kind = 'store' and not exists(select 1 from store_orders o where 'store:'||o.id = t.ref)
  union all select 'pedido x peças', o.id::text, aff_nc(o.total_cents), aff_nc(coalesce(s.v,0)::bigint) from store_orders o left join lateral (select sum(net_cents) v from store_order_items where order_id = o.id) s on true where coalesce(s.v,0) <> o.total_cents
  union all select 'peça sem entrega', i.id::text, 1, 0 from store_order_items i where i.refunded_at is null and not exists(select 1 from store_owned w where w.item_id = i.id)
  union all select 'entrega estornada', i.id::text, 0, 1 from store_order_items i join store_owned w on w.item_id = i.id where i.refunded_at is not null
  union all select 'estorno x carteira', r.item_id::text, aff_nc(r.cents), coalesce(l.v,0) from store_refunds r join store_order_items i on i.id = r.item_id join store_orders o on o.id = i.order_id left join lateral (select sum(e.amount) v from ledger_tx t join ledger_entries e on e.tx_id = t.id where t.ref = 'store_refund:'||r.item_id and e.account = 'wallet:'||o.user_id) l on true where coalesce(l.v,0) <> aff_nc(r.cents)
  union all select 'comissão x programa', i.id::text, aff_nc(case when i.commission in ('done','review') then i.commission_cents else 0 end), aff_nc(coalesce(c.cents,0)) from store_order_items i join store_orders o on o.id = i.order_id
    left join aff_commissions c on c.kind = 'nh_store' and c.referred = o.user_id and c.source = 'store:'||i.id and c.status <> 'reversed' where i.commission in ('done','undone','none') and coalesce(c.cents,0) <> case when i.commission = 'done' then i.commission_cents else 0 end
  union all select 'comissão sem peça', c.id::text, 0, aff_nc(c.cents) from aff_commissions c where c.kind = 'nh_store' and not exists(select 1 from store_order_items i where 'store:'||i.id = c.source)
  union all select 'comissão parada', i.id::text, 0, i.tries from store_order_items i where i.commission in ('pending','undo') and i.tries >= 3 $$;

create function public.adm_store() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform admin_guard();
  return jsonb_build_object('config',(select to_jsonb(c) || jsonb_build_object('bps',r.bps,'rule',r.name,'aff_mode',aff_mode(),'real',(select real_money from settings where id = 1)) from store_config c join store_rules r on r.id = c.rule_id),
    'problems',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from store_audit() a),
    'products',(select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('live',store_live(p),'sold',(select count(*) from store_owned w where w.product = p.code)) order by p.sku),'[]') from store_products p),
    'collections',(select coalesce(jsonb_agg(to_jsonb(k) order by name),'[]') from store_collections k),
    'looks',(select coalesce(jsonb_agg(store_look_card(l) || jsonb_build_object('active',l.active,'owner',n.nick) order by l.owner nulls first, l.created_at),'[]') from store_looks l left join profiles n on n.id = l.owner),
    'weeks',(select coalesce(jsonb_agg(to_jsonb(w) order by w.starts_on desc),'[]') from store_weeks w),
    'orders',(select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]') from (select o.id, o.created_at, b.nick buyer, o.look, o.gross_cents, o.discount_cents, o.total_cents, g.nick origin, a.nick paid, o.why, o.bps, o.attribution,
        (select -sum(e.amount) from ledger_tx t join ledger_entries e on e.tx_id = t.id where t.ref = 'store:'||o.id and e.account = 'wallet:'||o.user_id) debit,
        (select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'price',i.price_cents,'net',i.net_cents,'commission',i.commission_cents,'state',i.commission,'refunded',i.refunded_at,'delivered',exists(select 1 from store_owned w where w.item_id = i.id),'note',i.note) order by i.product) from store_order_items i where i.order_id = o.id) items
      from store_orders o left join profiles b on b.id = o.user_id left join profiles g on g.id = o.origin_user left join profiles a on a.id = o.paid_user order by o.created_at desc limit 60) x));
end $$;

-- ---------------------------------------------------------------- permissões
do $$ declare f record; begin
  for f in select oid::regprocedure p from pg_proc where pronamespace = 'public'::regnamespace and (proname like 'store\_%' or proname like 'adm\_store%') loop execute 'revoke all on function '||f.p||' from public, anon, authenticated'; end loop; end $$;
grant execute on function public.store_catalog(), public.store_link(text,text,text), public.store_visit(text,text,text,text) to anon, authenticated;
grant execute on function public.store_quote(text,text[]), public.store_buy(text,text,text[],text,text), public.store_mine(), public.store_wear_set(text,int,text[],boolean), public.store_look_of(text),
  public.store_look_save(text,text[],text), public.store_look_drop(text), public.store_aff(date,date,text,text),
  public.adm_store(), public.adm_store_import(jsonb), public.adm_store_product(text,jsonb), public.adm_store_status(text,text), public.adm_store_look(text,text,text[],bigint,boolean), public.adm_store_week(date,text,text[]),
  public.adm_store_config(boolean,boolean,boolean,int,boolean), public.adm_store_refund(uuid,uuid[],text,text) to authenticated; -- adm_* só passa por admin_guard
select cron.schedule('nh-store-housekeeping', '*/5 * * * *', 'select public.store_housekeeping()');
commit;
