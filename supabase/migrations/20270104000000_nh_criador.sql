-- Lojas dos jogadores: gerar peça a partir de imagem, abrir loja, vender com margem, e as comissões novas do Indique e Ganhe.
-- Nasce DESLIGADO (criador_config: on_, sell_on, commission_on). Instalar não cobra, não chama serviço externo e não lança comissão.
-- Venda de peça de jogador: a NeewHonor fica com o que o criador pagou para gerar (cost_cents), em cada cópia; o resto é do criador, na hora.
-- Comissões, cada uma numa linha própria do extrato e todas cumulativas:
--   buy10         10% do que o indicado paga para abrir loja e para gerar peça (a da roupa oficial continua sendo 'nh_store')
--   creator_sale  10% da parte da NeewHonor em cada peça que o indicado vende
--   spend         1 NC a cada 50 NC completos gastos pelo indicado; o que sobra fica acumulado
-- As regras que já existiam (ativação, depósitos, vitórias, roupa oficial) não mudam.
-- Quem gera o modelo é um programa à parte (tools/criador/servidor), que entra como service_role. A chave do provedor nunca passa por aqui.
-- Desfazer: tools/criador/desfazer_nh_criador.sql.
begin;
create table public.criador_config(
  id int primary key default 1 check (id = 1),
  on_ boolean not null default false,                          -- aceita geração e abertura de loja
  sell_on boolean not null default false,                      -- peças de jogadores à venda
  commission_on boolean not null default false,                -- buy10, creator_sale e spend
  commission_approved_at timestamptz,                          -- com dinheiro real, só depois da aprovação comercial
  provider text not null default 'teste' check (provider in ('teste','meshy')),
  shop_cents bigint not null default 5000 check (shop_cents between 1 and 100000),
  shop_credits int not null default 3 check (shop_credits between 0 and 20),
  gen_cents bigint default 200 check (gen_cents between 1 and 50000), -- 2 NC por criação, decidido em 02/01/2027. Vazio: sem preço, ninguém gera
  fee_bps int not null default 1000 check (fee_bps between 0 and 3000),
  fee_on text[] not null default '{loja,peca}' check (fee_on <@ array['loja','peca','city','avatar','item']), -- compras que dão os 10%. A roupa oficial tem a taxa dela
  block_cents bigint not null default 5000 check (block_cents >= 100),
  block_reward_cents bigint not null default 100 check (block_reward_cents >= 0),
  spend_matches boolean not null default false,                -- entrada de partida conta como gasto?
  per_day int not null default 10 check (per_day between 1 and 100),
  total_day int not null default 50 check (total_day between 1 and 5000), -- teto do dia para todos: limita o gasto com o provedor
  max_minutes int not null default 30 check (max_minutes between 5 and 240),
  terms text not null default 'criador-1',
  grupo uuid not null default gen_random_uuid());              -- embaralha o código que junta, no extrato, as comissões da mesma compra
insert into public.criador_config default values;
create table public.criador_shops(
  user_id uuid primary key references auth.users, key text not null, name text not null check (char_length(name) between 3 and 30), name_key text not null unique,
  price_cents bigint not null, credits int not null check (credits >= 0), active boolean not null default true,
  opened_at timestamptz not null default now(), refunded_at timestamptz);
create table public.criador_orders(
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users, key text not null, unique(user_id, key), -- o mesmo toque nunca vira dois pedidos
  status text not null default 'fila' check (status in ('fila','gerando','montando','pronto','falhou','cancelado')),
  name text not null check (char_length(name) between 3 and 40), tipo text not null check (tipo in ('camiseta','blusa','jaqueta','regata','calca','bermuda','saia')),
  caimento text not null check (caimento in ('justa','normal','larga')), tecido text not null check (tecido in ('mole','medio','firme')),
  photo text unique, credit boolean not null, price_cents bigint not null check (price_cents > 0), provider text not null, test boolean not null, terms text not null,
  progress int not null default 0 check (progress between 0 and 100), task text, sending boolean not null default false, tries int not null default 0, lease uuid, lease_until timestamptz, next_at timestamptz not null default now(),
  fail text, product text references public.store_products, created_at timestamptz not null default now(), deadline_at timestamptz not null, ended_at timestamptz, refunded_at timestamptz);
create unique index on public.criador_orders(user_id) where ended_at is null; -- uma geração por vez por pessoa
create index on public.criador_orders(next_at) where ended_at is null;
create index on public.criador_orders(created_at desc);
create table public.criador_trash(id bigint generated always as identity primary key, place text not null, path text not null, tries int not null default 0, next_at timestamptz not null default now(), unique(place, path));

-- A peça do jogador é uma peça da loja como as outras; estas colunas dizem de quem é e o que pode.
alter table public.store_products add column creator uuid references auth.users, add column cost_cents bigint check (cost_cents > 0),
  add column on_shop boolean not null default false, add column on_club boolean not null default false,
  add column review text not null default 'none' check (review in ('none','pending','approved','rejected')), add column review_note text, add column gone_at timestamptz,
  add constraint store_products_creator check ((creator is null) = (cost_cents is null) and (creator is null or price_cents >= cost_cents)); -- nunca vende abaixo do custo
create index on public.store_products(creator) where creator is not null;
alter table public.store_owned alter column item_id drop not null; -- a peça que a própria pessoa criou não tem pedido de compra
create table public.criador_sales(
  item_id uuid primary key references public.store_order_items, order_id uuid not null, product text not null, creator uuid not null references auth.users, buyer uuid not null references auth.users, check (creator <> buyer),
  net_cents bigint not null, house_cents bigint not null check (house_cents >= 0), creator_cents bigint not null check (creator_cents >= 0), check (house_cents + creator_cents = net_cents),
  paid_user uuid references auth.users, fee_cents bigint not null default 0, mode text not null,
  fee text not null default 'none' check (fee in ('none','pending','done','undo','undone','review')), tries int not null default 0, note text,
  refunded_at timestamptz, creator_back_cents bigint, created_at timestamptz not null default now());
create index on public.criador_sales(creator, created_at desc);
create index on public.criador_sales(created_at) where fee in ('pending','undo');
create table public.criador_reports(id bigint generated always as identity primary key, product text not null references public.store_products, user_id uuid not null references auth.users, why text not null check (char_length(why) between 3 and 300), at timestamptz not null default now(), closed_at timestamptz, unique(product, user_id));

-- Acumulador de gastos: uma linha por compra, com o que dela vale para a recorrência. Total do jogador = soma de (cents - back_cents).
create table public.gastos(
  source text primary key, user_id uuid not null references auth.users, what text not null, cents bigint not null, back_cents bigint not null default 0 check (back_cents >= 0),
  mode text not null, open boolean not null default false,     -- open: reserva ainda sem cobrança final
  fee_cents bigint not null default 0, fee text not null default 'none' check (fee in ('none','pending','done','undo','undone','review')),
  blocks text[] not null default '{}',                         -- blocos de 50 NC que esta compra completou
  todo boolean not null default true, tries int not null default 0, note text, at timestamptz not null default now());
create index on public.gastos(user_id, at desc);
create index on public.gastos(at) where todo;
do $$ declare t text; begin foreach t in array array['criador_config','criador_shops','criador_orders','criador_trash','criador_sales','criador_reports','gastos'] loop
  execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from public, anon, authenticated', t); end loop; end $$;

-- ---------------------------------------------------------------- base
create function public.criador_nc(p bigint) returns numeric language sql immutable as $$ select (p::numeric / 100)::numeric(18,2) $$;
create function public.criador_de(p public.store_products) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select case when p.creator is not null then jsonb_build_object('nick',(select nick from profiles where id = p.creator),'shop',(select name from criador_shops where user_id = p.creator and active),'on_shop',p.on_shop,'on_club',p.on_club) end $$;
-- imagem de jogador só aparece para os outros depois de aprovada pela equipe
create function public.criador_pode_ver(p_code text, p_user uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists(select 1 from store_products where code = p_code and gone_at is null and (creator is null or creator = p_user or review = 'approved')) $$;
-- Uma conta só para "à venda": aprovada, com loja ativa e liberada na loja ou no Club. O banco refaz essa conta a cada mudança; ninguém publica peça de jogador na mão.
create function public.criador_guarda() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$ begin
  if new.creator is not null then new.status := case when new.gone_at is not null then 'archived' when new.review = 'approved' and (new.on_shop or new.on_club) and exists(select 1 from criador_shops where user_id = new.creator and active) then 'published' else 'testing' end; end if; return new; end $$;
create trigger criador_guarda before insert or update on public.store_products for each row execute function public.criador_guarda();
create function public.criador_publica(p_user uuid) returns void language sql security definer set search_path = public, pg_temp as $$ update store_products set status = status where creator = p_user $$; -- a loja abriu ou fechou: refaz a conta das peças
create function public.criador_joga_fora(p_place text, p_path text) returns void language sql security definer set search_path = public, pg_temp as $$ insert into criador_trash(place,path) select p_place, p_path where p_path is not null on conflict do nothing $$;

-- ---------------------------------------------------------------- mudanças pequenas no que já existe: troca um trecho exato e para se ele não for o esperado
create function pg_temp.troca(f text, de text, para text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(('public.'||f)::regprocedure); begin
  if (length(d) - length(replace(d,de,''))) / length(de) <> 1 then raise exception 'Lojas dos jogadores: % mudou, confira este trecho: %', f, left(de,80); end if; execute replace(d,de,para); end $$;
alter table public.aff_commissions drop constraint aff_commissions_kind_check, add constraint aff_commissions_kind_check check (kind in ('cpa','deposit','win','nh_store','buy10','creator_sale','spend'));
select pg_temp.troca('aff_home()','''win'',''nh_store'']','''win'',''nh_store'',''buy10'',''creator_sale'',''spend'']'), pg_temp.troca('adm_aff()','''win'',''nh_store'']','''win'',''nh_store'',''buy10'',''creator_sale'',''spend'']');
-- extrato: código da compra que deu a comissão, igual para as linhas da mesma compra do mesmo indicado. É embaralhado: não mostra pedido nem pessoa
create function public.criador_ordem(c public.aff_commissions) returns text language sql stable security definer set search_path = public, pg_temp as $$
  select substr(encode(sha256(convert_to(k.grupo||':'||c.referred||':'||x.o,'UTF8')),'hex'),1,16) from criador_config k, lateral (select case c.kind when 'buy10' then c.source
    when 'nh_store' then (select 'store:'||order_id from store_order_items where 'store:'||id = c.source) when 'creator_sale' then (select 'store:'||order_id from criador_sales where 'venda:'||item_id = c.source)
    when 'spend' then (select g.source from gastos g where g.user_id = c.referred and c.source = any(g.blocks) limit 1) end o) x where x.o is not null $$;
select pg_temp.troca('aff_statement(text,integer)','upper(left(c.id::text,8)) ref, p.pay_on pay_on','upper(left(c.id::text,8)) ref, p.pay_on pay_on, criador_ordem(c) "order"'),
  pg_temp.troca('aff_statement(text,integer)','upper(left(a.commission_id::text,8)), null','upper(left(a.commission_id::text,8)), null, null'), pg_temp.troca('aff_statement(text,integer)','upper(left(p.id::text,8)), p.pay_on from','upper(left(p.id::text,8)), p.pay_on, null from'),
  pg_temp.troca('aff_home()','''hold_days'',r.hold_days)','''hold_days'',r.hold_days,''store'',(select jsonb_build_object(''fee_bps'',k.fee_bps,''block'',k.block_cents,''reward'',k.block_reward_cents) from criador_config k where k.commission_on and (m <> ''real'' or k.commission_approved_at is not null)))');
-- compra: o comprador paga à loja como antes; antes do débito confere e trava, depois a parte do criador sai da loja para a carteira dele, num lançamento à parte
select pg_temp.troca('store_buy(text,text,text[],text,text)','perform post_tx(''store'',','perform criador_antes(u,p_look,p_items,total); perform post_tx(''store'','),
  pg_temp.troca('store_buy(text,text,text[],text,text)','perform store_settle(oid);','perform criador_venda(oid); perform store_settle(oid);'),
  pg_temp.troca('adm_store_refund(uuid,uuid[],text,text)','perform post_tx(''store_refund'',','perform criador_volta(i.id); perform post_tx(''store_refund'','),
  pg_temp.troca('store_catalog()','where store_live(p) or exists','where (store_live(p) and p.creator is null) or exists'),
  pg_temp.troca('store_look_of(text)','product = any(w.items));','product = any(w.items) and criador_pode_ver(product,u));'),
  pg_temp.troca('store_card(store_products,uuid)','''state'',case','''creator'',criador_de(p),''state'',case');

-- ---------------------------------------------------------------- venda: quem recebe o quê
-- Trava as carteiras da compra sempre na mesma ordem: duas pessoas comprando uma da outra não travam uma à outra.
create function public.criador_antes(p_user uuid, p_look text, p_items text[], p_total bigint) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare a text[] := array(select distinct 'wallet:'||p.creator from store_lines(p_user,p_look,p_items) x join store_products p on p.code = x.product where p.creator is not null);
begin
  perform criador_maior(p_user); if cardinality(a) = 0 then return; end if; -- com dinheiro real, qualquer compra de roupa pede a verificação
  if not (select sell_on from criador_config where id = 1) then raise exception 'a venda de peças de jogadores está fechada agora'; end if;
  if (select real_money from settings where id = 1) and store_cents(withdrawable(p_user)) < p_total then raise exception 'peça de jogador só pode ser paga com NeewCoin comprado, não com bônus'; end if; -- bônus não vira saldo sacável de outra pessoa
  perform 1 from balances where account = any(a||('wallet:'||p_user)) order by account for update;
end $$;
create function public.criador_venda(p_order uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare c criador_config; m text := aff_mode(); s record;
begin
  select * into c from criador_config where id = 1;
  insert into criador_sales(item_id,order_id,product,creator,buyer,net_cents,house_cents,creator_cents,paid_user,fee_cents,fee,mode)
    select i.id, o.id, p.code, p.creator, o.user_id, i.net_cents, h.v, i.net_cents - h.v, case when k.v > 0 then r.referrer end, k.v, case when k.v > 0 then 'pending' else 'none' end, m
      from store_orders o join store_order_items i on i.order_id = o.id join store_products p on p.code = i.product and p.creator is not null left join referrals r on r.referred = p.creator,
        lateral (select least(p.cost_cents, i.net_cents) v) h, lateral (select case when r.referrer is null or m = 'off' or not c.commission_on or (m = 'real' and c.commission_approved_at is null) then 0 else h.v * c.fee_bps / 10000 end v) k where o.id = p_order;
  for s in select x.*, p.name n from criador_sales x join store_products p on p.code = x.product where x.order_id = p_order and x.creator_cents > 0 order by x.creator, x.item_id loop -- no extrato do criador: nome da peça, preço e a parte da NeewHonor, sem dizer quem comprou
    perform post_tx('store_sale','store_sale:'||s.item_id,s.creator,null,jsonb_build_array(jsonb_build_object('a','house:shop','v',-criador_nc(s.creator_cents)),jsonb_build_object('a','wallet:'||s.creator,'v',criador_nc(s.creator_cents))),jsonb_build_object('name',s.n,'order',s.order_id,'price',criador_nc(s.net_cents),'share',criador_nc(s.house_cents))); end loop;
end $$;
-- Estorno: o comprador recebe tudo de volta. O criador devolve o que ainda tiver; se já gastou, a NeewHonor cobre a diferença e ela fica registrada.
create function public.criador_volta(p_item uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare s criador_sales; b bigint;
begin
  select * into s from criador_sales where item_id = p_item for update; if s.item_id is null or s.refunded_at is not null then return; end if;
  perform 1 from balances where account in ('wallet:'||s.creator,'wallet:'||s.buyer) order by account for update; b := least(s.creator_cents, greatest(0, floor(bal('wallet:'||s.creator) * 100)::bigint));
  if b > 0 then perform post_tx('store_sale_back','store_sale_back:'||p_item,s.creator,null,jsonb_build_array(jsonb_build_object('a','wallet:'||s.creator,'v',-criador_nc(b)),jsonb_build_object('a','house:shop','v',criador_nc(b))),jsonb_build_object('name',(select name from store_products where code = s.product),'order',s.order_id,'price',criador_nc(s.net_cents),'share',criador_nc(s.house_cents))); end if;
  update criador_sales set refunded_at = now(), creator_back_cents = b, fee = case when fee in ('pending','done') then 'undo' else fee end, tries = 0 where item_id = p_item;
end $$;

-- ---------------------------------------------------------------- acumulador: lê o próprio livro-caixa, então nenhuma compra fica de fora e nenhuma conta duas vezes
-- Compra direta conta na hora. Reserva (geração, avatar) só conta quando vira cobrança. Sem indicador, programa desligado ou saldo de bônus com dinheiro real: não conta.
create function public.gastos_le() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare t ledger_tx; c criador_config; u uuid; v bigint; w text; m text; k bigint; src text;
begin
  select * into c from criador_config where id = 1; if not c.commission_on then return null; end if;
  select * into t from ledger_tx where id = new.tx_id; if t.kind not in ('store','store_refund','buy','avatar','criador','stake','refund') then return null; end if;
  if new.account = 'house:shop' and new.amount > 0 and t.ref ~ '^(avatar|criador)_fim:' then update gastos set open = false where source = replace(t.ref,'_fim:','_reserva:') and open; return null; end if;
  if new.account not like 'wallet:%' then return null; end if; u := substr(new.account,8)::uuid; v := round(-new.amount * 100)::bigint;
  if v < 0 and t.kind in ('avatar','criador','store_refund') then -- dinheiro voltando
    if t.ref ~ '^(avatar|criador)_fim:' then delete from gastos where source = replace(t.ref,'_fim:','_reserva:') and open;
    else src := case t.kind when 'store_refund' then (select 'store:'||order_id from store_order_items where 'store_refund:'||id = t.ref) when 'avatar' then replace(t.ref,'_volta:','_reserva:') else case when t.ref like 'criador_volta:loja:%' then replace(t.ref,'criador_volta:loja:','criador_loja:') else replace(t.ref,'_volta:','_reserva:') end end;
      update gastos set back_cents = least(cents, back_cents - v), fee = case when fee in ('pending','done') and back_cents - v >= cents then 'undo' else fee end, todo = true, tries = 0 where source = src and user_id = u; end if;
    return null; end if;
  if v > 0 and t.kind in ('store_refund','refund') or v < 0 and t.kind <> 'refund' then return null; end if; -- parte do criador numa venda, prêmio etc.
  if t.kind in ('stake','refund') and not c.spend_matches then return null; end if;
  m := aff_mode(); if m = 'off' or (m = 'real' and c.commission_approved_at is null) or not exists(select 1 from referrals where referred = u) then return null; end if;
  if m = 'real' and v > 0 then v := least(v, store_cents(withdrawable(u))); end if; if v = 0 then return null; end if;
  w := case when t.ref like 'city:%' then 'city' when t.kind = 'store' then 'store' when t.kind = 'buy' then 'item' when t.kind = 'avatar' then 'avatar' when t.ref like 'criador_loja:%' then 'loja' when t.kind = 'criador' then 'peca' else 'partida' end;
  k := case when w = any(c.fee_on) then greatest(0, v * c.fee_bps / 10000) else 0 end;
  insert into gastos(source,user_id,what,cents,mode,open,fee_cents,fee) values(case when w = 'partida' then t.ref||':'||u else t.ref end,u,w,v,m,t.ref like '%\_reserva:%',k,case when k > 0 then 'pending' else 'none' end) on conflict do nothing;
  return null;
end $$;
create trigger gastos_le after insert on public.ledger_entries for each row execute function public.gastos_le();

-- Lança o que falta e desfaz o que voltou, com as funções do programa. Repetir não lança de novo: cada linha tem origem única no extrato.
create function public.gastos_acerta_ja(p_user uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare c criador_config; ref uuid; m text := aff_mode(); g gastos; s criador_sales; k record; src text; total bigint; due int; n int; gen int; id_ uuid; res text;
begin
  select * into c from criador_config where id = 1; select referrer into ref from referrals where referred = p_user;
  if ref is null then update gastos set todo = false where user_id = p_user and todo; return; end if; perform aff_lock(array[ref,p_user]); if not aff_join(p_user) then return; end if;
  for g in select * from gastos where user_id = p_user and not open and fee in ('pending','undo') order by source for update loop
    if g.fee = 'pending' then if g.mode <> m then raise exception 'o modo do programa mudou'; end if; perform aff_grant('buy10',p_user,g.source,g.fee_cents,null,g.mode); update gastos set fee = 'done', note = null where source = g.source;
    else select id into id_ from aff_commissions where kind = 'buy10' and referred = p_user and source = g.source; res := case when id_ is null then 'done' else aff_reverse(id_,'compra estornada') end; update gastos set fee = case res when 'done' then 'undone' else 'review' end, note = null where source = g.source; end if; end loop;
  for s in select * from criador_sales where creator = p_user and fee in ('pending','undo') order by item_id for update loop
    if s.fee = 'pending' then if s.mode <> m then raise exception 'o modo do programa mudou'; end if; perform aff_grant('creator_sale',p_user,'venda:'||s.item_id,s.fee_cents,null,s.mode); update criador_sales set fee = 'done', note = null where item_id = s.item_id;
    else select id into id_ from aff_commissions where kind = 'creator_sale' and referred = p_user and source = 'venda:'||s.item_id; res := case when id_ is null then 'done' else aff_reverse(id_,'venda estornada') end; update criador_sales set fee = case res when 'done' then 'undone' else 'review' end, note = null where item_id = s.item_id; end if; end loop;
  if m <> 'off' and c.block_reward_cents > 0 then -- recorrência: só blocos completos, o resto fica para a próxima compra
    total := greatest(0, coalesce((select sum(cents - back_cents) from gastos where user_id = p_user and not open and mode = m),0)); due := total / c.block_cents;
    for k in select id from aff_commissions where kind = 'spend' and referred = p_user and mode = m and status <> 'reversed' and split_part(source,':',2)::int > due order by split_part(source,':',2)::int desc loop perform aff_reverse(k.id,'compra estornada'); end loop;
    update aff_adjustments a set state = 'cancelled', note = 'a condição voltou a ser cumprida', decided_at = now() from aff_commissions x where x.id = a.commission_id and x.kind = 'spend' and x.referred = p_user and x.mode = m and split_part(x.source,':',2)::int <= due and a.state in ('review','absorbed');
    select case when count(*) = 1 then min(source) end into src from gastos where user_id = p_user and todo and not open; -- várias compras acertadas juntas: não dá para dizer qual completou o bloco
    for n in 1..due loop
      if exists(select 1 from aff_commissions where kind = 'spend' and referred = p_user and mode = m and status <> 'reversed' and source like 'spend:'||n||':%') then continue; end if;
      gen := (select count(*) from aff_commissions where kind = 'spend' and referred = p_user and source like 'spend:'||n||':%'); perform aff_grant('spend',p_user,'spend:'||n||':'||gen,c.block_reward_cents,null,m); update gastos set blocks = blocks || ('spend:'||n||':'||gen) where source = src; end loop;
  end if;
  update gastos set todo = false, note = null where user_id = p_user and todo and not open;
end $$;
-- Nunca devolve erro: a compra segue, e a rotina repete o que faltou.
create function public.gastos_acerta(p_user uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin
  begin perform gastos_acerta_ja(p_user); exception when others then
    update gastos set tries = tries + 1, todo = true, note = left(sqlerrm,300) where user_id = p_user and not open and (todo or fee in ('pending','undo')); update criador_sales set tries = tries + 1, note = left(sqlerrm,300) where creator = p_user and fee in ('pending','undo'); end; end $$;
create function public.gastos_fim() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$ begin perform gastos_acerta(case tg_table_name when 'gastos' then (to_jsonb(new)->>'user_id')::uuid else (to_jsonb(new)->>'creator')::uuid end); return null; end $$;
-- no fim da transação da compra, com tudo já gravado
create constraint trigger gastos_fim after insert or update of cents, back_cents, open on public.gastos deferrable initially deferred for each row when (not new.open) execute function public.gastos_fim();
create constraint trigger criador_sales_fim after insert or update of refunded_at on public.criador_sales deferrable initially deferred for each row execute function public.gastos_fim();

-- ---------------------------------------------------------------- jogador: loja
create function public.criador_aberto() returns criador_config language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c criador_config; begin select * into c from criador_config where id = 1; if not c.on_ then raise exception 'a criação de roupas ainda não está aberta'; end if; return c; end $$;
create function public.criador_maior(p_user uuid) returns void language plpgsql stable security definer set search_path = public, pg_temp as $$ begin
  if (select real_money from settings where id = 1) and avatar_adult(p_user) <> 'ok' then raise exception 'com NeewCoin de verdade, comprar, criar e vender roupas exige a verificação de 18 anos'; end if; end $$;
create function public.criador_loja_abrir(p_key text, p_name text, p_price bigint) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); c criador_config; n text := btrim(regexp_replace(coalesce(p_name,''),'\s+',' ','g')); s criador_shops;
begin
  if length(coalesce(p_key,'')) not between 8 and 80 then raise exception 'chave inválida'; end if;
  perform pg_advisory_xact_lock(hashtextextended('store:'||u,0)); -- uma compra por vez por pessoa
  select * into s from criador_shops where user_id = u; if s.user_id is not null then if s.key = p_key then return criador_casa() || '{"already":true}'; end if; raise exception 'você já tem uma loja'; end if;
  c := criador_aberto(); perform criador_maior(u); if p_price is distinct from c.shop_cents then raise exception 'o preço mudou: confira e confirme de novo'; end if;
  if char_length(n) not between 3 and 30 or n !~ '^[[:alnum:] .''&!-]+$' then raise exception 'use de 3 a 30 letras ou números no nome da loja'; end if;
  if nick_norm(n) ~ 'neewhonor|nhstore|oficial' or exists(select 1 from criador_shops where name_key = nick_norm(n)) then raise exception 'este nome não está disponível'; end if;
  insert into criador_shops(user_id,key,name,name_key,price_cents,credits) values(u,p_key,n,nick_norm(n),c.shop_cents,c.shop_credits);
  perform post_tx('criador','criador_loja:'||u,u,null,jsonb_build_array(jsonb_build_object('a','wallet:'||u,'v',-criador_nc(c.shop_cents)),jsonb_build_object('a','house:shop','v',criador_nc(c.shop_cents))),jsonb_build_object('name',n,'what','shop'));
  return criador_casa();
end $$;

-- ---------------------------------------------------------------- jogador: gerar peça
create function public.criador_cartao(o public.criador_orders) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id',o.id,'ref',upper(left(o.id::text,8)),'status',o.status,'progress',o.progress,'name',o.name,'tipo',o.tipo,'price',o.price_cents,'credit',o.credit,'fail',o.fail,'product',o.product,'at',o.created_at,'ended',o.ended_at,'test',o.test,
    'queue',case when o.status = 'fila' then (select count(*) from criador_orders q where q.status = 'fila' and q.created_at < o.created_at) end) $$;
create function public.criador_peca(p public.store_products) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select store_card(p,p.creator) || jsonb_build_object('cost',p.cost_cents,'on_shop',p.on_shop,'on_club',p.on_club,'review',p.review,'note',p.review_note,'status',p.status,'at',p.created_at,
    'sold',(select count(*) from criador_sales where product = p.code and refunded_at is null),'earned',(select coalesce(sum(creator_cents),0) from criador_sales where product = p.code and refunded_at is null)) $$;
create function public.criador_casa() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); c criador_config; t bigint;
begin
  select * into c from criador_config where id = 1; t := greatest(0, coalesce((select sum(cents - back_cents) from gastos where user_id = u and not open and mode = aff_mode()),0));
  return jsonb_build_object('on',c.on_,'sell',c.sell_on,'test',not (select real_money from settings where id = 1),'provider',c.provider,'gen_price',c.gen_cents,'shop_price',c.shop_cents,'shop_credits',c.shop_credits,'terms',c.terms,'balance',store_cents(bal('wallet:'||u)),
    'shop',(select jsonb_build_object('name',name,'credits',credits,'active',active,'at',opened_at) from criador_shops where user_id = u and refunded_at is null),
    'order',(select criador_cartao(o) from criador_orders o where user_id = u order by (ended_at is null) desc, created_at desc limit 1),
    'pieces',(select coalesce(jsonb_agg(criador_peca(p) order by p.created_at desc),'[]') from store_products p where creator = u and gone_at is null),
    'sales',(select coalesce(jsonb_agg(jsonb_build_object('at',created_at,'name',n,'net',net_cents,'mine',creator_cents,'house',house_cents,'refunded',refunded_at is not null) order by created_at desc),'[]') from (select s.*, p.name n from criador_sales s join store_products p on p.code = s.product where s.creator = u order by s.created_at desc limit 30) s),
    'spent',jsonb_build_object('total',t,'rest',t % c.block_cents,'block',c.block_cents));
end $$;
create function public.criador_gerar(p_key text, p_name text, p_tipo text, p_caimento text, p_tecido text, p_photo text, p_price bigint, p_terms text, p_credit boolean) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); c criador_config; o criador_orders; n text := btrim(regexp_replace(coalesce(p_name,''),'\s+',' ','g'));
begin
  if length(coalesce(p_key,'')) not between 8 and 80 then raise exception 'chave inválida'; end if;
  perform pg_advisory_xact_lock(hashtextextended('store:'||u,0));
  select * into o from criador_orders where user_id = u and key = p_key; if o.id is not null then return criador_cartao(o) || '{"already":true}'; end if;
  c := criador_aberto(); perform criador_maior(u); if c.gen_cents is null then raise exception 'a geração ainda não tem preço'; end if;
  if p_price is distinct from c.gen_cents then raise exception 'o preço mudou: confira e confirme de novo'; end if;
  if p_terms is distinct from c.terms then raise exception 'confirme que a imagem é sua ou que você pode usar'; end if;
  if char_length(n) not between 3 and 40 or n !~ '^[[:alnum:] .''&!-]+$' then raise exception 'use de 3 a 40 letras ou números no nome da peça'; end if;
  if p_photo !~ ('^'||u||'/[0-9a-f-]{36}\.jpg$') or not exists(select 1 from storage.objects where bucket_id = 'criador-fotos' and name = p_photo) then raise exception 'a imagem não chegou: envie de novo'; end if;
  if exists(select 1 from criador_orders where user_id = u and ended_at is null) then raise exception 'você já tem uma peça sendo feita'; end if;
  if (select count(*) from criador_orders where user_id = u and created_at > now() - interval '24 hours' and status <> 'falhou') >= c.per_day then raise exception 'você chegou ao limite de peças de hoje; tente amanhã'; end if;
  perform pg_advisory_xact_lock(hashtext('criador_total')); if (select count(*) from criador_orders where created_at > now() - interval '24 hours') >= c.total_day then raise exception 'o ateliê está lotado hoje; tente amanhã'; end if;
  if p_credit then update criador_shops set credits = credits - 1 where user_id = u and active and credits > 0; if not found then raise exception 'você não tem mais peças incluídas na loja'; end if; end if;
  insert into criador_orders(user_id,key,name,tipo,caimento,tecido,photo,credit,price_cents,provider,test,terms,deadline_at)
    values(u,p_key,n,p_tipo,p_caimento,p_tecido,p_photo,coalesce(p_credit,false),c.gen_cents,c.provider,c.provider = 'teste' or not (select real_money from settings where id = 1),p_terms,now() + make_interval(mins => c.max_minutes)) returning * into o;
  if not o.credit then perform post_tx('criador','criador_reserva:'||o.id,u,null,jsonb_build_array(jsonb_build_object('a','wallet:'||u,'v',-criador_nc(o.price_cents)),jsonb_build_object('a','escrow:criador:'||o.id,'v',criador_nc(o.price_cents))),jsonb_build_object('name',o.name,'what','hold','order',o.id)); end if;
  return criador_cartao(o);
end $$;
-- Fim sem peça: devolve a reserva ou a peça incluída e manda apagar os arquivos. Quem chama já travou a linha.
create function public.criador_fecha(p_id uuid, p_status text, p_why text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare o criador_orders;
begin
  select * into o from criador_orders where id = p_id for update; if o.ended_at is not null then return; end if;
  if o.credit then update criador_shops set credits = credits + 1 where user_id = o.user_id;
  else perform post_tx('criador','criador_fim:'||o.id,o.user_id,null,jsonb_build_array(jsonb_build_object('a','escrow:criador:'||o.id,'v',-criador_nc(o.price_cents)),jsonb_build_object('a','wallet:'||o.user_id,'v',criador_nc(o.price_cents))),jsonb_build_object('name',o.name,'what','hold_back','order',o.id,'end',p_status)); end if;
  update criador_orders set status = p_status, fail = p_why, ended_at = now(), lease = null, lease_until = null where id = o.id;
  perform criador_joga_fora('fotos',o.photo), criador_joga_fora(o.provider,o.task);
end $$;
create function public.criador_cancela(p_id uuid) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); o criador_orders; begin
  select * into o from criador_orders where id = p_id and user_id = u for update; if o.id is null then raise exception 'pedido não encontrado'; end if;
  if o.ended_at is null and (o.status <> 'fila' or o.sending) then raise exception 'a peça já está sendo feita: não dá mais para cancelar'; end if; -- o provedor já cobrou
  perform criador_fecha(o.id,'cancelado','pessoa'); select * into o from criador_orders where id = p_id; return criador_cartao(o); end $$;
-- Preço e onde vende. A primeira vez, ou depois de recusada, vai para a equipe aprovar.
create function public.criador_vende(p_code text, p_price bigint, p_shop boolean, p_club boolean) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); p store_products;
begin
  perform criador_aberto(); select * into p from store_products where code = p_code and creator = u and gone_at is null for update; if p.code is null then raise exception 'peça não encontrada'; end if;
  if (p_shop or p_club) and not exists(select 1 from criador_shops where user_id = u and active and refunded_at is null) then raise exception 'só quem tem loja pode vender: abra a sua primeiro'; end if;
  if p_price is null or p_price < p.cost_cents then raise exception 'o preço não pode ser menor que o custo da peça'; end if; if p_price > 100000 then raise exception 'o preço máximo é 1.000 NC'; end if;
  if (p_shop or p_club) and not store_bodies_ok(p.fit) then raise exception 'esta peça não ficou boa em movimento e não pode ser vendida'; end if;
  update store_products set version = version + case when price_cents <> p_price then 1 else 0 end, price_cents = p_price, on_shop = coalesce(p_shop,false), on_club = coalesce(p_club,false), review = case when review = 'none' and (p_shop or p_club) then 'pending' else review end where code = p.code; -- recusada só volta a ser analisada pela equipe
  select * into p from store_products where code = p_code; return criador_peca(p);
end $$;
-- Excluir: sai da venda e da conta do criador. Quem comprou continua com a dela.
create function public.criador_exclui(p_code text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); p store_products; f text;
begin
  select * into p from store_products where code = p_code and creator = u and gone_at is null for update; if p.code is null then raise exception 'peça não encontrada'; end if;
  if exists(select 1 from criador_sales where product = p.code and refunded_at is null) then update store_products set on_shop = false, on_club = false where code = p.code;
  else update store_products set on_shop = false, on_club = false, gone_at = now() where code = p.code; delete from store_owned where user_id = u and product = p.code and item_id is null; update store_wear set items = array_remove(items,p.code) where user_id = u;
    for f in select unnest(array['m.glb','f.glb','foto.jpg']) loop perform criador_joga_fora('pecas',(select id from criador_orders where product = p.code)||'/'||f); end loop; end if;
end $$;
-- ---------------------------------------------------------------- visitar e denunciar
create function public.criador_lojas(p_nick text default null) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := auth.uid(); begin
  if not (select on_ and sell_on from criador_config where id = 1) or not (select catalog_on from store_config where id = 1) then return '[]'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('nick',n.nick,'name',s.name,'items',x.i) order by x.n desc, s.opened_at),'[]') from criador_shops s join profiles n on n.id = s.user_id,
    lateral (select jsonb_agg(store_card(p,u) order by p.created_at desc) i, max(p.created_at) n from store_products p where p.creator = s.user_id and p.on_shop and store_live(p)) x
    where s.active and x.i is not null and (p_nick is null or n.nick_key = nick_norm(p_nick)));
end $$;
-- Para vestir a pessoa no Club: corpo, tom de pele e peças, só de quem deixou (ou a própria). Sem pedido e sem dono da conta.
create function public.criador_visual(p_nick text) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); w store_wear; r jsonb; begin
  if not (select catalog_on from store_config where id = 1) then return null; end if; select x.* into w from store_wear x join profiles p on p.id = x.user_id where p.nick_key = nick_norm(p_nick) and (x.show or x.user_id = u);
  select jsonb_agg(store_card(p,u) order by array_position(array['top','bottom','shoes'],p.slot)) into r from store_products p join store_owned o on o.product = p.code and o.user_id = w.user_id where p.code = any(w.items) and criador_pode_ver(p.code,u);
  return case when r is not null then jsonb_build_object('body',w.body,'skin',w.skin,'pieces',r) end; end $$;
create function public.criador_denuncia(p_code text, p_why text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); begin
  if not exists(select 1 from store_products where code = p_code and creator is not null and creator <> u) then raise exception 'peça não encontrada'; end if;
  if (select count(*) from criador_reports where user_id = u and at > now() - interval '24 hours') >= 20 then raise exception 'limite de denúncias de hoje'; end if;
  insert into criador_reports(product,user_id,why) values(p_code,u,btrim(p_why)) on conflict (product,user_id) do update set why = excluded.why, at = now(), closed_at = null; end $$;

-- ---------------------------------------------------------------- programa que gera (service_role)
create function public.criador_rotina() returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0;
begin
  for r in select id from criador_orders where ended_at is null and deadline_at < now() order by id for update skip locked limit 100 loop perform criador_fecha(r.id,'falhou','prazo'); n := n + 1; end loop;
  insert into criador_trash(place,path) select 'fotos', s.name from storage.objects s where s.bucket_id = 'criador-fotos' and s.created_at < now() - interval '1 hour' and not exists(select 1 from criador_orders o where o.photo = s.name and o.ended_at is null) on conflict do nothing;
  for r in select distinct user_id u from gastos where not open and tries < 2000 and (todo or fee in ('pending','undo')) union select creator from criador_sales where fee in ('pending','undo') and tries < 2000 limit 200 loop perform gastos_acerta(r.u); n := n + 1; end loop;
  return n;
end $$;
create function public.criador_pega() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare o criador_orders;
begin
  perform criador_rotina(); select * into o from criador_orders where ended_at is null and next_at <= now() and (lease_until is null or lease_until < now()) order by next_at, created_at for update skip locked limit 1;
  if o.id is null then return null; end if; update criador_orders set lease = gen_random_uuid(), lease_until = now() + interval '4 minutes' where id = o.id returning * into o;
  return jsonb_build_object('id',o.id,'lease',o.lease,'status',o.status,'provider',o.provider,'photo',o.photo,'tipo',o.tipo,'caimento',o.caimento,'tecido',o.tecido,'name',o.name,'task',o.task,'sending',o.sending,'tries',o.tries);
end $$;
-- Falso: o pedido terminou ou passou para outro programa; quem recebe falso para na hora.
create function public.criador_passo(p_id uuid, p_lease uuid, p_status text, p_data jsonb default '{}') returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare o criador_orders;
begin
  select * into o from criador_orders where id = p_id for update; if o.ended_at is not null or o.lease is distinct from p_lease then perform criador_joga_fora(o.provider,p_data->>'task'); return false; end if;
  if p_status not in ('fila','gerando','montando') then raise exception 'etapa inválida'; end if;
  update criador_orders set status = p_status, progress = greatest(progress,least(99,coalesce((p_data->>'progress')::int,progress))), task = coalesce(p_data->>'task',task), sending = coalesce((p_data->>'sending')::boolean,false), tries = case when p_status <> status then 0 else tries end,
    next_at = now() + make_interval(secs => coalesce((p_data->>'wait')::numeric,0)), lease = case when (p_data->>'hold')::boolean then lease end, lease_until = case when (p_data->>'hold')::boolean then now() + interval '4 minutes' end where id = o.id;
  return true;
end $$;
-- Peça pronta: cobra, cria a peça e entrega ao criador, tudo na mesma transação. p_models: { corpo: { sha256, tris, bytes } }; os arquivos já estão em criador-pecas/<pedido>/.
create function public.criador_pronto(p_id uuid, p_lease uuid, p_models jsonb, p_fit jsonb) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare o criador_orders; c text; f text; cost bigint;
begin
  select * into o from criador_orders where id = p_id for update;
  if o.ended_at is not null or o.lease is distinct from p_lease or o.status <> 'montando' then if o.product is null and o.ended_at is not null then for f in select unnest(array['m.glb','f.glb','foto.jpg']) loop perform criador_joga_fora('pecas',p_id||'/'||f); end loop; end if; return null; end if;
  if not p_models ?& array['m','f'] or exists(select 1 from jsonb_each(p_models) m(k,v) where coalesce((v->>'tris')::int,1000000) > 12000 or coalesce((v->>'bytes')::int,100000000) > 900000) then raise exception 'arquivos fora do limite'; end if;
  c := 'j-'||left(o.id::text,8)||'-'||substr(md5(o.id::text),1,4); cost := o.price_cents;
  insert into store_products(code,sku,name,slot,price_cents,eligible,status,models,thumb,source_id,fit,creator,cost_cents)
    values(c,upper(c),o.name,case when o.tipo in ('calca','bermuda','saia') then 'bottom' else 'top' end,cost,false,'testing',(select jsonb_object_agg(k,v||jsonb_build_object('file','criador/'||o.id||'/'||k||'.glb')) from jsonb_each(p_models) m(k,v)),'criador/'||o.id||'/foto.jpg','jogador:'||o.id,p_fit,o.user_id,cost);
  insert into store_owned(user_id,product) values(o.user_id,c);
  if not o.credit then perform post_tx('criador','criador_fim:'||o.id,o.user_id,null,jsonb_build_array(jsonb_build_object('a','escrow:criador:'||o.id,'v',-criador_nc(o.price_cents)),jsonb_build_object('a','house:shop','v',criador_nc(o.price_cents))),jsonb_build_object('name',o.name,'what','piece','order',o.id)); end if;
  update criador_orders set status = 'pronto', progress = 100, product = c, ended_at = now(), lease = null, lease_until = null where id = o.id; perform criador_joga_fora('fotos',o.photo), criador_joga_fora(o.provider,o.task);
  return c;
end $$;
create function public.criador_falha(p_id uuid, p_lease uuid, p_code text, p_final boolean, p_wait int default null) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare o criador_orders;
begin
  select * into o from criador_orders where id = p_id for update; if o.ended_at is not null or o.lease is distinct from p_lease then return 'fora'; end if;
  if p_final or o.tries >= 4 then perform criador_fecha(o.id,'falhou',left(p_code,60)); return 'falhou'; end if;
  update criador_orders set tries = tries + 1, lease = null, lease_until = null, next_at = now() + make_interval(secs => coalesce(p_wait, 10 * 2 ^ tries)) where id = o.id; return 'repete';
end $$;
create function public.criador_lixo() returns jsonb language sql security definer set search_path = public, pg_temp as $$
  with x as (select id from criador_trash where next_at <= now() order by next_at limit 50 for update skip locked), y as (update criador_trash t set tries = tries + 1, next_at = now() + least(interval '6 hours', interval '30 seconds' * 2 ^ least(tries,12)) from x where t.id = x.id returning t.*)
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'place',place,'path',path)),'[]') from y $$;
create function public.criador_lixo_feito(p_ids bigint[]) returns void language sql security definer set search_path = public, pg_temp as $$ delete from criador_trash where id = any(p_ids) $$;

-- ---------------------------------------------------------------- equipe
create function public.criador_confere() returns table(problem text, ref text, expected numeric, found numeric) language sql stable security definer set search_path = public, pg_temp as $$
  select 'venda x criador', s.item_id::text, criador_nc(s.creator_cents), coalesce(l.v,0) from criador_sales s left join lateral (select sum(e.amount) v from ledger_tx t join ledger_entries e on e.tx_id = t.id where t.ref = 'store_sale:'||s.item_id and e.account = 'wallet:'||s.creator) l on true where coalesce(l.v,0) <> criador_nc(s.creator_cents)
  union all select 'peça de jogador sem repartição', i.id::text, 1, 0 from store_order_items i join store_products p on p.code = i.product and p.creator is not null where not exists(select 1 from criador_sales s where s.item_id = i.id)
  union all select 'reserva x pedido', o.id::text, case when o.ended_at is null and not o.credit then criador_nc(o.price_cents) else 0 end, bal('escrow:criador:'||o.id) from criador_orders o where bal('escrow:criador:'||o.id) <> case when o.ended_at is null and not o.credit then criador_nc(o.price_cents) else 0 end
  union all select 'recorrência', x.user_id::text, x.t / c.block_cents, coalesce(k.n,0) from (select user_id, mode, greatest(0,sum(cents - back_cents)) t from gastos where not open group by 1, 2) x cross join criador_config c left join lateral (select count(*) n from aff_commissions where kind = 'spend' and referred = x.user_id and mode = x.mode and status <> 'reversed') k on true where x.mode = aff_mode() and floor(x.t / c.block_cents) <> coalesce(k.n,0)
  union all select 'comissão parada', source, 0, tries from gastos where tries >= 3 and (todo or fee in ('pending','undo'))
  union all select 'comissão parada', item_id::text, 0, tries from criador_sales where tries >= 3 and fee in ('pending','undo') $$;
create function public.adm_criador() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform admin_guard(); return jsonb_build_object('config',(select to_jsonb(c) - 'grupo' from criador_config c),'problems',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from criador_confere() a),
    'shops',(select coalesce(jsonb_agg(jsonb_build_object('id',s.user_id,'nick',n.nick,'name',s.name,'credits',s.credits,'active',s.active,'refunded',s.refunded_at,'at',s.opened_at,'pieces',(select count(*) from store_products where creator = s.user_id and gone_at is null)) order by s.opened_at desc),'[]') from criador_shops s left join profiles n on n.id = s.user_id),
    'pieces',(select coalesce(jsonb_agg(x.j order by x.k, x.at),'[]') from (select case when p.review = 'pending' then 0 when r.n > 0 then 1 else 2 end k, p.created_at at, criador_peca(p) || jsonb_build_object('fit',p.fit,'models_info',p.models,'order',o.id,'credit',o.credit,'refunded',o.refunded_at,'reports',(select coalesce(jsonb_agg(why),'[]') from criador_reports where product = p.code and closed_at is null)) j
        from store_products p left join criador_orders o on o.product = p.code, lateral (select count(*) n from criador_reports where product = p.code and closed_at is null) r where p.creator is not null and p.gone_at is null order by 1, 2 limit 200) x),
    'sales',(select coalesce(jsonb_agg(jsonb_build_object('at',s.created_at,'product',s.product,'creator',a.nick,'buyer',b.nick,'net',s.net_cents,'mine',s.creator_cents,'house',s.house_cents,'fee',s.fee_cents,'fee_state',s.fee,'order',s.order_id,'item',s.item_id,'refunded',s.refunded_at,'house_covered',case when s.refunded_at is not null then s.creator_cents - s.creator_back_cents end) order by s.created_at desc),'[]') from (select * from criador_sales order by created_at desc limit 60) s left join profiles a on a.id = s.creator left join profiles b on b.id = s.buyer),
    'orders',(select coalesce(jsonb_object_agg(status,n),'{}') from (select status, count(*) n from criador_orders group by 1) x));
end $$;
create function public.adm_criador_config(p jsonb) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare c criador_config; n criador_config;
begin
  perform admin_guard('criador_config',null,p); if exists(select 1 from jsonb_object_keys(p) k where k not in ('on_','sell_on','commission_on','provider','shop_cents','shop_credits','gen_cents','fee_bps','fee_on','block_cents','block_reward_cents','spend_matches','per_day','total_day','max_minutes','aprovado')) then raise exception 'campo inválido'; end if;
  select * into c from criador_config where id = 1 for update; n := jsonb_populate_record(c,p - 'aprovado'); if (p->>'aprovado')::boolean then n.commission_approved_at := now(); end if;
  if n.commission_on and aff_mode() = 'real' and n.commission_approved_at is null then raise exception 'com dinheiro real, a comissão exige a aprovação comercial'; end if;
  if n.provider = 'teste' and n.on_ and (select real_money from settings where id = 1) then raise exception 'com dinheiro real, o provedor de teste não pode vender'; end if;
  if n.block_cents <> c.block_cents and exists(select 1 from aff_commissions where kind = 'spend') then raise exception 'já existem recorrências pagas: mudar o tamanho do bloco refaria a conta de todos'; end if;
  update criador_config set on_ = n.on_, sell_on = n.sell_on, commission_on = n.commission_on, commission_approved_at = n.commission_approved_at, provider = n.provider, shop_cents = n.shop_cents, shop_credits = n.shop_credits, gen_cents = n.gen_cents, fee_bps = n.fee_bps, fee_on = n.fee_on,
    block_cents = n.block_cents, block_reward_cents = n.block_reward_cents, spend_matches = n.spend_matches, per_day = n.per_day, total_day = n.total_day, max_minutes = n.max_minutes where id = 1; return (select to_jsonb(x) from criador_config x);
end $$;
create function public.adm_criador_decide(p_code text, p_ok boolean, p_note text default null) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare p store_products; begin
  perform admin_guard('criador_decide',p_code,jsonb_build_object('ok',p_ok,'nota',p_note)); select * into p from store_products where code = p_code and creator is not null for update; if p.code is null then raise exception 'peça não encontrada'; end if;
  if not p_ok and length(btrim(coalesce(p_note,''))) < 3 then raise exception 'escreva o motivo para o criador'; end if;
  update store_products set review = case when p_ok then 'approved' else 'rejected' end, review_note = case when p_ok then null else left(btrim(p_note),300) end, fit_ok_at = case when p_ok then now() end, license_ok_at = case when p_ok then now() end where code = p.code;
  update criador_reports set closed_at = now() where product = p.code and closed_at is null; end $$;
create function public.adm_criador_loja(p_user uuid, p_active boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin
  perform admin_guard('criador_loja',p_user::text,jsonb_build_object('ativa',p_active)); update criador_shops set active = p_active where user_id = p_user and refunded_at is null; if not found then raise exception 'loja não encontrada'; end if; perform criador_publica(p_user); end $$;
-- Devolve a abertura da loja (p_what loja, p_id a pessoa) ou a geração (p_what peca, p_id o pedido). Refaz as duas comissões. Venda se estorna em adm_store_refund.
create function public.adm_criador_devolve(p_what text, p_id uuid, p_reason text) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare s criador_shops; o criador_orders; u uuid; v bigint; r text;
begin
  perform admin_guard('criador_devolve',p_id::text,jsonb_build_object('o_que',p_what,'motivo',p_reason)); if length(btrim(coalesce(p_reason,''))) < 3 then raise exception 'escreva o motivo'; end if;
  if p_what = 'loja' then select * into s from criador_shops where user_id = p_id for update; if s.user_id is null then raise exception 'loja não encontrada'; end if; if s.refunded_at is not null then return false; end if;
    if s.credits < (select shop_credits from criador_config) and exists(select 1 from criador_orders where user_id = p_id and credit and status <> 'falhou' and status <> 'cancelado') then raise exception 'esta loja já usou peças incluídas: devolva só se tirar as peças antes'; end if;
    update store_products set on_shop = false, on_club = false where creator = p_id and gone_at is null; update criador_shops set active = false, credits = 0, refunded_at = now() where user_id = p_id; u := p_id; v := s.price_cents; r := 'criador_volta:loja:'||p_id;
  elsif p_what = 'peca' then select * into o from criador_orders where id = p_id for update; if o.id is null or o.status <> 'pronto' or o.credit then raise exception 'só dá para devolver uma geração paga e pronta'; end if; if o.refunded_at is not null then return false; end if;
    if exists(select 1 from criador_sales where product = o.product and refunded_at is null) then raise exception 'esta peça já foi vendida: estorne as vendas antes'; end if;
    update criador_orders set refunded_at = now() where id = o.id; update store_products set on_shop = false, on_club = false, gone_at = coalesce(gone_at,now()) where code = o.product; delete from store_owned where product = o.product; update store_wear set items = array_remove(items,o.product) where user_id = o.user_id; u := o.user_id; v := o.price_cents; r := 'criador_volta:'||o.id;
  else raise exception 'escolha loja ou peca'; end if;
  perform post_tx('criador',r,u,null,jsonb_build_array(jsonb_build_object('a','wallet:'||u,'v',criador_nc(v)),jsonb_build_object('a','house:shop','v',-criador_nc(v))),jsonb_build_object('name',coalesce(o.name,s.name),'what',case p_what when 'loja' then 'shop_back' else 'piece_back' end,'order',o.id,'reason',left(p_reason,200))); return true;
end $$;

-- ---------------------------------------------------------------- depósitos privados
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('criador-fotos','criador-fotos',false,6291456,array['image/jpeg']),('criador-pecas','criador-pecas',false,2097152,array['model/gltf-binary','image/jpeg']) on conflict (id) do nothing;
create function public.criador_envia_ok(p_name text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(p_name ~ ('^'||auth.uid()||'/[0-9a-f-]{36}\.jpg$') and (select on_ from criador_config where id = 1) and (select count(*) from storage.objects where bucket_id = 'criador-fotos' and name like auth.uid()||'/%') < 5, false) $$;
create function public.criador_ve_ok(p_name text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists(select 1 from criador_orders o join store_products p on p.code = o.product where o.id::text = split_part(p_name,'/',1) and p.gone_at is null and (p.creator = auth.uid() or p.review = 'approved' or is_admin())) $$;
create policy criador_foto_envia on storage.objects for insert to authenticated with check (bucket_id = 'criador-fotos' and public.criador_envia_ok(name)); -- sem leitura: só o programa que gera lê
create policy criador_peca_ve on storage.objects for select to anon, authenticated using (bucket_id = 'criador-pecas' and public.criador_ve_ok(name));

do $$ declare f text; begin
  for f in select oid::regprocedure::text from pg_proc where pronamespace = 'public'::regnamespace and proname ~ '^((adm_)?criador|gastos)' loop execute 'revoke all on function '||f||' from public, anon, authenticated'; end loop;
  for f in select oid::regprocedure::text from pg_proc where pronamespace = 'public'::regnamespace and (proname in ('criador_casa','criador_loja_abrir','criador_gerar','criador_cancela','criador_vende','criador_exclui','criador_lojas','criador_visual','criador_denuncia','criador_envia_ok','criador_ve_ok') or proname like 'adm\_criador%') loop execute 'grant execute on function '||f||' to authenticated'; end loop;
  for f in select oid::regprocedure::text from pg_proc where pronamespace = 'public'::regnamespace and proname in ('criador_lojas','criador_ve_ok') loop execute 'grant execute on function '||f||' to anon'; end loop;
  for f in select oid::regprocedure::text from pg_proc where pronamespace = 'public'::regnamespace and proname in ('criador_pega','criador_passo','criador_pronto','criador_falha','criador_lixo','criador_lixo_feito') loop execute 'grant execute on function '||f||' to service_role'; end loop;
end $$;
select cron.schedule('nh-criador-rotina', '*/5 * * * *', 'select public.criador_rotina()');
commit;
