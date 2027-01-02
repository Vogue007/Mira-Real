-- NH Avatar Studio: pedido de avatar a partir de foto, com reserva de NC, fila, prévia, aceite e inventário.
-- Nasce DESLIGADO: on, photo_on e o preço são chaves de avatar_config. Instalar não cobra, não chama serviço externo e não muda a carteira.
-- Dinheiro: o pedido move NC da carteira para escrow:avatar:<pedido>. O aceite leva para house:shop; cancelar, falhar ou vencer devolve. Os dois finais usam a mesma referência no razão, então só um deles existe.
-- Foto: só de adulto com verificação aprovada e consentimento da versão atual. Fica em depósito privado que nem o dono lê de volta e é apagada assim que o pedido termina.
-- Quem gera o modelo é um programa à parte (tools/avatar/servidor), que entra como service_role. A chave do provedor nunca passa por aqui.
-- Desfazer: tools/avatar/desfazer_nh_avatar.sql.
begin;
create table public.avatar_config(
  id int primary key default 1 check (id = 1),
  on_ boolean not null default false,                         -- aceita pedidos
  photo_on boolean not null default false,                    -- piloto com foto própria; desligado, só os modelos de exemplo do provedor de teste
  provider text not null default 'teste' check (provider in ('teste','meshy')),
  price_cents bigint check (price_cents between 1 and 100000), -- vazio: ainda sem preço, ninguém pede
  consent_version text not null default 'piloto-1',
  per_day int not null default 2 check (per_day between 1 and 20),       -- pedidos por pessoa em 24 h, contando os recusados depois de prontos
  total_day int not null default 20 check (total_day between 1 and 1000), -- teto do dia para todos: limita o gasto com o provedor
  max_minutes int not null default 40 check (max_minutes between 5 and 240),
  accept_hours int not null default 72 check (accept_hours between 1 and 168));
insert into public.avatar_config default values;
create table public.avatar_consents(
  id bigint generated always as identity primary key, user_id uuid not null references auth.users on delete cascade,
  version text not null, at timestamptz not null default now(), revoked_at timestamptz);
create unique index on public.avatar_consents(user_id, version) where revoked_at is null;
create table public.avatar_orders(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users, key text not null, unique(user_id, key), -- o mesmo toque nunca vira dois pedidos
  status text not null default 'fila' check (status in ('fila','gerando','ossos','montando','pronto','entregue','cancelado','falhou','expirado')),
  price_cents bigint not null check (price_cents > 0), provider text not null, test boolean not null,
  body text not null check (body in ('m','f')), photo text unique, sample text, check ((photo is null) <> (sample is null)),
  consent_id bigint references public.avatar_consents on delete set null,
  progress int not null default 0 check (progress between 0 and 100),
  task_model text, task_rig text, sending text,               -- sending: etapa que estava sendo enviada ao provedor; evita gerar e pagar duas vezes depois de uma queda
  tries int not null default 0, lease uuid, lease_until timestamptz, next_at timestamptz not null default now(),
  fail text, files jsonb, report jsonb,
  created_at timestamptz not null default now(), deadline_at timestamptz not null, ready_at timestamptz, accept_until timestamptz, ended_at timestamptz);
create unique index on public.avatar_orders(user_id) where status in ('fila','gerando','ossos','montando','pronto'); -- um pedido aberto por pessoa
create index on public.avatar_orders(next_at) where status in ('fila','gerando','ossos','montando');
create index on public.avatar_orders(created_at desc);
create table public.avatar_items(
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users,
  order_id uuid not null unique references public.avatar_orders, name text not null check (char_length(name) between 2 and 24),
  body text not null, files jsonb not null, at timestamptz not null default now(), deleted_at timestamptz);
create index on public.avatar_items(user_id) where deleted_at is null;
create table public.avatar_wear(user_id uuid primary key references auth.users on delete cascade, item_id uuid references public.avatar_items, variant text not null default 'cabeca' check (variant in ('cabeca','inteiro')), show boolean not null default false); -- show: deixa outros verem no Club
create table public.avatar_trash(id bigint generated always as identity primary key, place text not null, path text not null, at timestamptz not null default now(), tries int not null default 0, next_at timestamptz not null default now(), unique(place, path)); -- o que falta apagar: fotos, modelos e tarefas no provedor
do $$ declare t text; begin foreach t in array array['avatar_config','avatar_consents','avatar_orders','avatar_items','avatar_wear','avatar_trash'] loop
  execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from public, anon, authenticated', t); end loop; end $$;

-- ---------------------------------------------------------------- base
create function public.avatar_nc(p bigint) returns numeric language sql immutable as $$ select (p::numeric / 100)::numeric(18,2) $$;
-- Prova de idade: a mesma verificação aprovada que o jogo já usa. Nome, apelido ou data digitada não valem.
create function public.avatar_adult(p_user uuid) returns text language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select case when k.status = 'approved' and k.birth_date <= current_date - interval '18 years' then 'ok' when k.status = 'submitted' then 'pendente' else 'recusada' end from kyc k where k.user_id = p_user),'falta') $$;
create function public.avatar_consent_of(p_user uuid) returns bigint language sql stable security definer set search_path = public, pg_temp as $$
  select c.id from avatar_consents c, avatar_config g where c.user_id = p_user and c.version = g.consent_version and c.revoked_at is null $$;
create function public.avatar_drop(p_place text, p_path text) returns void language sql security definer set search_path = public, pg_temp as $$
  insert into avatar_trash(place,path) select p_place, p_path where p_path is not null on conflict do nothing $$;
-- Fim sem entrega: devolve a reserva e manda apagar tudo. Quem chama já travou a linha.
create function public.avatar_close(p_id uuid, p_status text, p_why text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare o avatar_orders; f text;
begin
  select * into o from avatar_orders where id = p_id for update;
  if o.status not in ('fila','gerando','ossos','montando','pronto') then return; end if;
  perform post_tx('avatar','avatar_fim:'||o.id,o.user_id,null,jsonb_build_array(jsonb_build_object('a','escrow:avatar:'||o.id,'v',-avatar_nc(o.price_cents)),jsonb_build_object('a','wallet:'||o.user_id,'v',avatar_nc(o.price_cents))),jsonb_build_object('name','NH Avatar Studio','order',o.id,'end',p_status));
  update avatar_orders set status = p_status, fail = p_why, ended_at = now(), lease = null, lease_until = null, files = null where id = o.id;
  perform avatar_drop('fotos',o.photo); for f in select jsonb_object_keys(coalesce(o.files,'{}')) loop perform avatar_drop('modelos',o.id||'/'||f); end loop;
  perform avatar_drop(o.provider,o.task_rig), avatar_drop(o.provider,o.task_model);
end $$;
-- Prazo de geração, prazo de aceite e fotos enviadas sem pedido.
create function public.avatar_sweep() returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0;
begin
  for r in select id, status from avatar_orders where (status in ('fila','gerando','ossos','montando') and deadline_at < now()) or (status = 'pronto' and accept_until < now()) order by id for update skip locked limit 100 loop
    perform avatar_close(r.id, case r.status when 'pronto' then 'expirado' else 'falhou' end, case r.status when 'pronto' then 'sem_resposta' else 'prazo' end); n := n + 1; end loop;
  insert into avatar_trash(place,path) select 'fotos', s.name from storage.objects s where s.bucket_id = 'avatar-fotos' and s.created_at < now() - interval '1 hour' and not exists(select 1 from avatar_orders o where o.photo = s.name and o.ended_at is null) on conflict do nothing;
  return n;
end $$;

-- ---------------------------------------------------------------- jogador
create function public.avatar_card(o public.avatar_orders) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id',o.id,'ref',upper(left(o.id::text,8)),'status',o.status,'progress',o.progress,'price',o.price_cents,'body',o.body,'test',o.test,'sample',o.sample,'fail',o.fail,'at',o.created_at,'ready',o.ready_at,'until',o.accept_until,'ended',o.ended_at,
    'queue',case when o.status = 'fila' then (select count(*) from avatar_orders q where q.status = 'fila' and q.created_at < o.created_at) end,'files',case when o.status = 'pronto' then (select jsonb_object_agg(k, o.id||'/'||k) from jsonb_object_keys(o.files) k) end,'tone',o.report->'tom') $$;
create function public.avatar_home() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); c avatar_config; w avatar_wear;
begin
  select * into c from avatar_config where id = 1; select * into w from avatar_wear where user_id = u;
  return jsonb_build_object('on',c.on_ and c.price_cents is not null,'photo',c.photo_on,'test',c.provider = 'teste' or not (select real_money from settings where id = 1),'provider',c.provider,'price',c.price_cents,'per_day',c.per_day,'accept_hours',c.accept_hours,'consent_version',c.consent_version,
    'consent',avatar_consent_of(u) is not null,'adult',avatar_adult(u),'balance',round(bal('wallet:'||u) * 100)::bigint,
    'order',(select avatar_card(o) from avatar_orders o where o.user_id = u order by (o.ended_at is null) desc, o.created_at desc limit 1),
    'items',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'body',i.body,'at',i.at,'files',(select jsonb_object_agg(k, i.order_id||'/'||k) from jsonb_object_keys(i.files) k)) order by i.at desc),'[]') from avatar_items i where i.user_id = u and i.deleted_at is null),
    'wear',case when w.item_id is not null then jsonb_build_object('item',w.item_id,'variant',w.variant) end,'show',coalesce(w.show,false));
end $$;
create function public.avatar_consent(p_version text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail();
begin
  if avatar_adult(u) <> 'ok' then raise exception 'o avatar por foto é só para maiores de 18 anos com a verificação aprovada'; end if;
  if p_version is distinct from (select consent_version from avatar_config where id = 1) then raise exception 'o termo mudou: leia de novo antes de aceitar'; end if;
  insert into avatar_consents(user_id,version) values(u,p_version) on conflict do nothing;
end $$;
-- Retirar o consentimento: para o que estiver em andamento, devolve a reserva e apaga a foto. Avatares já entregues continuam até a pessoa excluir.
create function public.avatar_consent_off() returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); r record;
begin
  update avatar_consents set revoked_at = now() where user_id = u and revoked_at is null;
  for r in select id from avatar_orders where user_id = u and photo is not null and ended_at is null for update loop perform avatar_close(r.id,'cancelado','consentimento'); end loop;
  insert into avatar_trash(place,path) select 'fotos', name from storage.objects where bucket_id = 'avatar-fotos' and name like u||'/%' on conflict do nothing;
end $$;
create function public.avatar_order(p_key text, p_body text, p_photo text, p_sample text, p_price bigint) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); c avatar_config; o avatar_orders; k bigint;
begin
  if length(coalesce(p_key,'')) not between 8 and 80 then raise exception 'chave inválida'; end if;
  perform pg_advisory_xact_lock(hashtextextended('avatar:'||u,0));
  select * into o from avatar_orders where user_id = u and key = p_key; if o.id is not null then return avatar_card(o) || '{"already":true}'; end if;
  select * into c from avatar_config where id = 1 for share;
  if not c.on_ or c.price_cents is null then raise exception 'o Avatar Studio não está recebendo pedidos agora'; end if;
  if p_price is distinct from c.price_cents then raise exception 'o preço mudou: confira e confirme de novo'; end if;
  if avatar_adult(u) <> 'ok' then raise exception 'o avatar por foto é só para maiores de 18 anos com a verificação aprovada'; end if;
  if (p_photo is null) = (p_sample is null) then raise exception 'escolha uma foto'; end if;
  if p_photo is not null then
    if not c.photo_on then raise exception 'o piloto com foto própria ainda não está aberto'; end if;
    k := avatar_consent_of(u); if k is null then raise exception 'falta o seu consentimento'; end if;
    if p_photo !~ ('^'||u||'/[0-9a-f-]{36}\.jpg$') or not exists(select 1 from storage.objects where bucket_id = 'avatar-fotos' and name = p_photo) then raise exception 'a foto não chegou: envie de novo'; end if;
  elsif c.provider <> 'teste' or p_sample !~ '^[a-z0-9-]{2,30}$' then raise exception 'o modelo de exemplo só existe no ambiente de teste'; end if;
  if exists(select 1 from avatar_orders where user_id = u and ended_at is null) then raise exception 'você já tem um avatar em andamento'; end if;
  if (select count(*) from avatar_orders where user_id = u and created_at > now() - interval '24 hours' and (status <> 'falhou')) >= c.per_day then raise exception 'você chegou ao limite de pedidos de hoje; tente amanhã'; end if;
  perform pg_advisory_xact_lock(hashtext('avatar_total')); if (select count(*) from avatar_orders where created_at > now() - interval '24 hours') >= c.total_day then raise exception 'o estúdio está lotado hoje; tente amanhã'; end if;
  insert into avatar_orders(user_id,key,price_cents,provider,test,body,photo,sample,consent_id,deadline_at) values(u,p_key,c.price_cents,c.provider,c.provider = 'teste' or not (select real_money from settings where id = 1),p_body,p_photo,p_sample,k,now() + make_interval(mins => c.max_minutes)) returning * into o;
  perform post_tx('avatar','avatar_reserva:'||o.id,u,null,jsonb_build_array(jsonb_build_object('a','wallet:'||u,'v',-avatar_nc(o.price_cents)),jsonb_build_object('a','escrow:avatar:'||o.id,'v',avatar_nc(o.price_cents))),jsonb_build_object('name','NH Avatar Studio (reserva)','order',o.id));
  return avatar_card(o);
end $$;
create function public.avatar_cancel(p_id uuid) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); o avatar_orders;
begin
  select * into o from avatar_orders where id = p_id and user_id = u for update; if o.id is null then raise exception 'pedido não encontrado'; end if;
  if o.status = 'entregue' then raise exception 'este avatar já foi entregue'; end if;
  perform avatar_close(o.id,'cancelado',case o.status when 'pronto' then 'nao_gostou' else 'pessoa' end); select * into o from avatar_orders where id = p_id; return avatar_card(o);
end $$;
-- Aceite: cobra uma vez, entrega e veste, tudo na mesma transação.
create function public.avatar_accept(p_id uuid, p_name text, p_variant text) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); o avatar_orders; i uuid; nm text := btrim(regexp_replace(coalesce(p_name,''),'\s+',' ','g'));
begin
  select * into o from avatar_orders where id = p_id and user_id = u for update; if o.id is null then raise exception 'pedido não encontrado'; end if;
  if o.status = 'entregue' then return avatar_card(o) || jsonb_build_object('already',true,'item',(select id from avatar_items where order_id = o.id)); end if;
  if o.status <> 'pronto' or o.accept_until < now() then raise exception 'a prévia não está mais disponível'; end if;
  if char_length(nm) not between 2 and 24 then raise exception 'dê um nome de 2 a 24 letras'; end if; if p_variant not in ('cabeca','inteiro') then raise exception 'versão inválida'; end if;
  perform post_tx('avatar','avatar_fim:'||o.id,u,null,jsonb_build_array(jsonb_build_object('a','escrow:avatar:'||o.id,'v',-avatar_nc(o.price_cents)),jsonb_build_object('a','house:shop','v',avatar_nc(o.price_cents))),jsonb_build_object('name','NH Avatar Studio','order',o.id,'end','entregue'));
  insert into avatar_items(user_id,order_id,name,body,files) values(u,o.id,nm,o.body,o.files) returning id into i;
  update avatar_orders set status = 'entregue', ended_at = now(), lease = null where id = o.id returning * into o; perform avatar_drop('fotos',o.photo), avatar_drop(o.provider,o.task_rig), avatar_drop(o.provider,o.task_model);
  insert into avatar_wear(user_id,item_id,variant) values(u,i,p_variant) on conflict (user_id) do update set item_id = excluded.item_id, variant = excluded.variant;
  return avatar_card(o) || jsonb_build_object('item',i);
end $$;
create function public.avatar_wear_set(p_item uuid, p_variant text, p_show boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail();
begin
  if p_item is not null and not exists(select 1 from avatar_items where id = p_item and user_id = u and deleted_at is null) then raise exception 'este avatar não é seu'; end if;
  insert into avatar_wear(user_id,item_id,variant,show) values(u,p_item,coalesce(p_variant,'cabeca'),coalesce(p_show,false)) on conflict (user_id) do update set item_id = excluded.item_id, variant = excluded.variant, show = coalesce(p_show,avatar_wear.show);
end $$;
create function public.avatar_delete(p_item uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); i avatar_items; f text;
begin
  select * into i from avatar_items where id = p_item and user_id = u and deleted_at is null for update; if i.id is null then raise exception 'avatar não encontrado'; end if;
  update avatar_wear set item_id = null where user_id = u and item_id = i.id; update avatar_items set deleted_at = now(), name = 'excluído', files = '{}' where id = i.id;
  for f in select jsonb_object_keys(i.files) loop perform avatar_drop('modelos',i.order_id||'/'||f); end loop;
end $$;
-- Para o Club: só de quem deixou, só para quem está na conta, sem pedido, preço ou foto.
create function public.avatar_of(p_nick text) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform uid_or_fail(); return (select jsonb_build_object('variant',w.variant,'body',i.body,'files',(select jsonb_object_agg(k, i.order_id||'/'||k) from jsonb_object_keys(i.files) k where k like w.variant||'%')) from avatar_wear w join avatar_items i on i.id = w.item_id and i.deleted_at is null join profiles p on p.id = w.user_id where lower(p.nick) = lower(p_nick) and w.show limit 1);
end $$;

-- ---------------------------------------------------------------- programa que gera (service_role)
create function public.avatar_claim() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare o avatar_orders;
begin
  perform avatar_sweep();
  select * into o from avatar_orders where status in ('fila','gerando','ossos','montando') and next_at <= now() and (lease_until is null or lease_until < now()) order by next_at, created_at for update skip locked limit 1;
  if o.id is null then return null; end if;
  update avatar_orders set lease = gen_random_uuid(), lease_until = now() + interval '3 minutes' where id = o.id returning * into o;
  return jsonb_build_object('id',o.id,'lease',o.lease,'status',o.status,'provider',o.provider,'body',o.body,'photo',o.photo,'sample',o.sample,'task_model',o.task_model,'task_rig',o.task_rig,'sending',o.sending,'progress',o.progress,'tries',o.tries);
end $$;
-- Devolve falso se o pedido terminou ou passou para outro programa: quem recebe falso para na hora.
create function public.avatar_step(p_id uuid, p_lease uuid, p_status text, p_data jsonb default '{}') returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare o avatar_orders;
begin
  select * into o from avatar_orders where id = p_id for update;
  if o.ended_at is not null or o.lease is distinct from p_lease then -- a pessoa cancelou enquanto o provedor respondia: a tarefa criada também precisa ser apagada
    perform avatar_drop(o.provider,p_data->>'task_model'), avatar_drop(o.provider,p_data->>'task_rig'); return false; end if;
  if p_status not in ('fila','gerando','ossos','montando') then raise exception 'etapa inválida'; end if;
  update avatar_orders set status = p_status, progress = greatest(progress, least(99, coalesce((p_data->>'progress')::int, progress))), task_model = coalesce(p_data->>'task_model',task_model), task_rig = coalesce(p_data->>'task_rig',task_rig), sending = p_data->>'sending', tries = case when p_status <> status then 0 else tries end,
    next_at = now() + make_interval(secs => coalesce((p_data->>'wait')::numeric, 0)), lease = case when (p_data->>'hold')::boolean then lease end, lease_until = case when (p_data->>'hold')::boolean then now() + interval '3 minutes' end where id = o.id;
  return true;
end $$;
create function public.avatar_ready(p_id uuid, p_lease uuid, p_files jsonb, p_report jsonb) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare o avatar_orders; f text;
begin
  select * into o from avatar_orders where id = p_id for update;
  if o.ended_at is not null or o.lease is distinct from p_lease or o.status <> 'montando' then for f in select jsonb_object_keys(p_files) loop if o.ended_at is not null and o.status <> 'entregue' then perform avatar_drop('modelos',p_id||'/'||f); end if; end loop; return false; end if;
  if not p_files ?& array['cabeca.glb','cabeca.longe.glb','inteiro.glb','inteiro.longe.glb'] then raise exception 'faltam arquivos'; end if;
  update avatar_orders set status = 'pronto', progress = 100, files = p_files, report = p_report, ready_at = now(), accept_until = now() + make_interval(hours => (select accept_hours from avatar_config where id = 1)), lease = null, lease_until = null where id = o.id;
  perform avatar_drop('fotos',o.photo), avatar_drop(o.provider,o.task_rig), avatar_drop(o.provider,o.task_model); -- a foto não é mais necessária
  return true;
end $$;
-- p_final falso: tenta de novo mais tarde, até 5 vezes por etapa.
create function public.avatar_fail(p_id uuid, p_lease uuid, p_code text, p_final boolean, p_wait int default null) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare o avatar_orders;
begin
  select * into o from avatar_orders where id = p_id for update; if o.ended_at is not null or o.lease is distinct from p_lease then return 'fora'; end if;
  if p_final or o.tries >= 4 then perform avatar_close(o.id,'falhou',left(p_code,60)); return 'falhou'; end if;
  update avatar_orders set tries = tries + 1, lease = null, lease_until = null, next_at = now() + make_interval(secs => coalesce(p_wait, 10 * 2 ^ tries)) where id = o.id; return 'repete';
end $$;
create function public.avatar_trash_list() returns jsonb language sql security definer set search_path = public, pg_temp as $$
  with x as (select id from avatar_trash where next_at <= now() order by next_at limit 50 for update skip locked), y as (update avatar_trash t set tries = tries + 1, next_at = now() + least(interval '6 hours', interval '30 seconds' * 2 ^ least(tries, 12)) from x where t.id = x.id returning t.*)
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'place',place,'path',path)),'[]') from y $$;
create function public.avatar_trash_done(p_ids bigint[]) returns void language sql security definer set search_path = public, pg_temp as $$ delete from avatar_trash where id = any(p_ids) $$;

-- ---------------------------------------------------------------- equipe
create function public.adm_avatar() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform admin_guard(); return jsonb_build_object('config',(select to_jsonb(c) from avatar_config c),'reserved',(select coalesce(sum(price_cents),0) from avatar_orders where ended_at is null),'trash',(select count(*) from avatar_trash),'trash_stuck',(select count(*) from avatar_trash where tries > 10),
    'counts',(select coalesce(jsonb_object_agg(status,n),'{}') from (select status, count(*) n from avatar_orders group by 1) x),'fails',(select coalesce(jsonb_object_agg(fail,n),'{}') from (select fail, count(*) n from avatar_orders where status = 'falhou' group by 1) x));
end $$;
create function public.adm_avatar_config(p jsonb) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform admin_guard('avatar_config',null,p);
  update avatar_config set on_ = coalesce((p->>'on')::boolean,on_), photo_on = coalesce((p->>'photo_on')::boolean,photo_on), provider = coalesce(p->>'provider',provider), price_cents = case when p ? 'price_cents' then (p->>'price_cents')::bigint else price_cents end, consent_version = coalesce(p->>'consent_version',consent_version),
    per_day = coalesce((p->>'per_day')::int,per_day), total_day = coalesce((p->>'total_day')::int,total_day), max_minutes = coalesce((p->>'max_minutes')::int,max_minutes), accept_hours = coalesce((p->>'accept_hours')::int,accept_hours) where id = 1;
  if exists(select 1 from avatar_config, settings where provider = 'teste' and on_ and real_money) then raise exception 'com dinheiro real, o provedor de teste não pode vender'; end if;
  return (select to_jsonb(c) from avatar_config c);
end $$;
create function public.adm_avatar_refund(p_order uuid, p_reason text) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare o avatar_orders; i avatar_items; f text;
begin
  perform admin_guard('avatar_devolve',p_order::text,jsonb_build_object('motivo',p_reason)); if length(coalesce(btrim(p_reason),'')) < 5 then raise exception 'escreva o motivo'; end if;
  select * into o from avatar_orders where id = p_order for update; if o.status is distinct from 'entregue' then raise exception 'só dá para devolver um avatar entregue'; end if;
  if exists(select 1 from ledger_tx where ref = 'avatar_volta:'||o.id) then return false; end if;
  perform post_tx('avatar','avatar_volta:'||o.id,o.user_id,null,jsonb_build_array(jsonb_build_object('a','house:shop','v',-avatar_nc(o.price_cents)),jsonb_build_object('a','wallet:'||o.user_id,'v',avatar_nc(o.price_cents))),jsonb_build_object('name','NH Avatar Studio (devolução)','order',o.id,'reason',left(p_reason,200)));
  select * into i from avatar_items where order_id = o.id; update avatar_wear set item_id = null where item_id = i.id; update avatar_items set deleted_at = coalesce(deleted_at,now()), files = '{}' where id = i.id; for f in select jsonb_object_keys(i.files) loop perform avatar_drop('modelos',o.id||'/'||f); end loop; return true;
end $$;

-- ---------------------------------------------------------------- depósitos privados
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('avatar-fotos','avatar-fotos',false,6291456,array['image/jpeg']),('avatar-modelos','avatar-modelos',false,4194304,array['model/gltf-binary']) on conflict (id) do nothing;
create function public.avatar_can_send(p_name text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(p_name ~ ('^'||auth.uid()||'/[0-9a-f-]{36}\.jpg$') and (select on_ and photo_on from avatar_config where id = 1) and avatar_adult(auth.uid()) = 'ok' and avatar_consent_of(auth.uid()) is not null and (select count(*) from storage.objects where bucket_id = 'avatar-fotos' and name like auth.uid()||'/%') < 5, false) $$;
create function public.avatar_can_see(p_name text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists(select 1 from avatar_orders o where o.id::text = split_part(p_name,'/',1) and o.user_id = auth.uid() and o.status in ('pronto','entregue')) or exists(select 1 from avatar_items i join avatar_wear w on w.item_id = i.id and w.show where i.order_id::text = split_part(p_name,'/',1) and i.deleted_at is null and split_part(p_name,'/',2) like w.variant||'%' and auth.uid() is not null) $$;
create policy avatar_foto_envia on storage.objects for insert to authenticated with check (bucket_id = 'avatar-fotos' and public.avatar_can_send(name)); -- sem leitura: a foto só é lida pelo programa que gera
create policy avatar_modelo_ve on storage.objects for select to authenticated using (bucket_id = 'avatar-modelos' and public.avatar_can_see(name));

do $$ declare f text; begin
  for f in select oid::regprocedure::text from pg_proc where pronamespace = 'public'::regnamespace and proname ~ '^(adm_)?avatar' loop execute 'revoke all on function '||f||' from public, anon, authenticated'; end loop;
  for f in select oid::regprocedure::text from pg_proc where pronamespace = 'public'::regnamespace and (proname in ('avatar_home','avatar_consent','avatar_consent_off','avatar_order','avatar_cancel','avatar_accept','avatar_wear_set','avatar_delete','avatar_of','avatar_can_send','avatar_can_see') or proname like 'adm_avatar%') loop execute 'grant execute on function '||f||' to authenticated'; end loop;
  for f in select oid::regprocedure::text from pg_proc where pronamespace = 'public'::regnamespace and proname in ('avatar_claim','avatar_step','avatar_ready','avatar_fail','avatar_trash_list','avatar_trash_done') loop execute 'grant execute on function '||f||' to service_role'; end loop;
end $$;
select cron.schedule('nh-avatar-prazos', '*/5 * * * *', 'select public.avatar_sweep()'); -- devolve a reserva no prazo mesmo que o programa que gera esteja parado
commit;
