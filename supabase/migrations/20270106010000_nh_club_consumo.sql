-- Club 18+: bebidas e pedidos ao DJ pagos em NX (moedas de jogo, contas promo:<pessoa>, sem saque). Não toca em NC.
-- Nasce DESLIGADO (club_nx_config). Os preços são exemplos configuráveis. Desfazer: tools/club/desfazer_nh_club_consumo.sql.
-- Cada pedido primeiro RESERVA o valor; só o servidor do Club, com a assinatura dele, confirma (bebida servida, faixa começando) ou devolve.
begin;
create table public.club_nx_config(id int primary key default 1 check (id = 1), on_ boolean not null default false, secret text check (secret is null or length(secret) >= 32)); insert into public.club_nx_config default values;
create table public.club_nx_menu(code text primary key check (code ~ '^(bar|dj)_[a-z0-9]{2,30}$'), name text not null, price numeric not null check (price between 1 and 1000 and price = trunc(price)), on_sale boolean not null default true);
create table public.club_nx_orders(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users, key text not null, unique(user_id,key), code text not null references public.club_nx_menu, price numeric not null, state text not null default 'held' check (state in ('held','done','released')), exp timestamptz not null, created_at timestamptz not null default now(), closed_at timestamptz);
create index club_nx_orders_abertos on public.club_nx_orders(user_id) where state = 'held';
do $$ declare t text; begin foreach t in array array['club_nx_config','club_nx_menu','club_nx_orders'] loop execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from public, anon, authenticated', t); end loop; end $$;
insert into public.club_nx_menu(code,name,price) values ('bar_cafezinho','Cafezinho',2),('bar_agua','Água de coco',2),('bar_guarana','Guaraná com laranja',3),('bar_mate','Mate com limão',3),('bar_maracuja','Soda de maracujá',4),('bar_hibisco','Taça de hibisco',5),('bar_honor','Honor Gold',6),('bar_noite','Noite Carioca',6),
  ('dj_set','Set da casa',10),('dj_orla','Orla às Seis',10),('dj_baile','Baile da Praça',10),('dj_bossa','Bossa do Calçadão',10),('dj_neon','Neon na Lapa',10);

create function public.club_nx_close(p_id uuid, p_ok boolean) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare o club_nx_orders;
begin
  select * into o from club_nx_orders where id = p_id for update; if o.id is null then return 'nada'; end if; if o.state <> 'held' then return o.state; end if;
  perform post_tx('club','club:'||p_id||':fim',o.user_id,null,jsonb_build_array(jsonb_build_object('a','hold:club:'||p_id,'v',-o.price),jsonb_build_object('a',case when p_ok then 'house:club' else 'promo:'||o.user_id end,'v',o.price)),jsonb_build_object('name',o.code,'ok',p_ok));
  update club_nx_orders set state = case when p_ok then 'done' else 'released' end, closed_at = now() where id = p_id returning * into o; return o.state;
end $$;
-- reserva esquecida (servidor reiniciado, por exemplo) volta sozinha para a pessoa
create function public.club_nx_sweep(p_user uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare i uuid; begin for i in select id from club_nx_orders where user_id = p_user and state = 'held' and exp < now() loop perform club_nx_close(i,false); end loop; end $$;

create function public.club_nx_info() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); begin
  if not (select on_ from club_nx_config) then return jsonb_build_object('on',false); end if; perform club_nx_sweep(u);
  return jsonb_build_object('on',true,'balance',bal('promo:'||u),'prices',(select jsonb_object_agg(code,price) from club_nx_menu where on_sale)); end $$;
create function public.club_nx_hold(p_key text, p_code text, p_price numeric) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); o club_nx_orders; m club_nx_menu;
begin
  if length(coalesce(p_key,'')) not between 8 and 80 then raise exception 'chave inválida'; end if; if not (select on_ from club_nx_config) then raise exception 'o bar e o DJ estão fechados agora'; end if;
  perform pg_advisory_xact_lock(hashtextextended('club:'||u,0)); select * into o from club_nx_orders where user_id = u and key = p_key;
  if o.id is null then
    perform club_nx_sweep(u); if (select count(*) from club_nx_orders where user_id = u and state = 'held') >= 4 then raise exception 'você já tem pedidos demais em aberto'; end if;
    select * into m from club_nx_menu where code = p_code and on_sale for share; if m.code is null then raise exception 'item indisponível'; end if; if m.price is distinct from p_price then raise exception 'o preço mudou: confira e confirme de novo'; end if;
    insert into club_nx_orders(user_id,key,code,price,exp) values(u,p_key,m.code,m.price,now() + case when m.code like 'dj%' then interval '60 minutes' else interval '5 minutes' end) returning * into o;
    perform post_tx('club','club:'||o.id,u,null,jsonb_build_array(jsonb_build_object('a','promo:'||u,'v',-m.price),jsonb_build_object('a','hold:club:'||o.id,'v',m.price)),jsonb_build_object('name',m.code));
  elsif o.code <> p_code then raise exception 'chave já usada em outro pedido'; end if;
  return jsonb_build_object('id',o.id,'state',o.state,'price',o.price,'balance',bal('promo:'||u));
end $$;
-- chamada só pelo servidor do Club: p_proof = sha256 de segredo|id|ok|segredo, em hexadecimal
create function public.club_nx_settle(p_id uuid, p_ok boolean, p_proof text) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare s text := (select secret from club_nx_config); begin
  if s is null or p_proof is distinct from encode(sha256(convert_to(s||'|'||p_id||'|'||(case when p_ok then '1' else '0' end)||'|'||s,'UTF8')),'hex') then raise exception 'assinatura inválida'; end if; return club_nx_close(p_id,p_ok); end $$;

do $$ declare f text; begin
  foreach f in array array['club_nx_close(uuid,boolean)','club_nx_sweep(uuid)','club_nx_info()','club_nx_hold(text,text,numeric)','club_nx_settle(uuid,boolean,text)'] loop execute format('revoke all on function public.%s from public, anon, authenticated', f); end loop;
end $$;
grant execute on function public.club_nx_info(), public.club_nx_hold(text,text,numeric) to authenticated; grant execute on function public.club_nx_settle(uuid,boolean,text) to anon, authenticated;
commit;
