-- NH Avatar Studio: 25 NC dão direito a UM personagem, com até 4 criações, no máximo 2 a cada 24 horas, até a pessoa aprovar uma.
-- Aprovar encerra o pacote: fica só o personagem aprovado e os outros são apagados. Depois de 4 criações, ou de uma aprovação, criar de novo é um pacote novo. Não há limite de personagens.
-- Dinheiro: o pacote reserva em escrow:avatar:<pacote>. Vira cobrança quando a primeira criação é usada. Erro nosso ou do serviço não gasta criação; sem nenhuma usada, o valor volta inteiro.
-- Uma criação é usada quando fica pronta, ou quando a pessoa cancela depois de ela já ter ido para o serviço que gera (ali o custo já existe).
-- As referências avatar_reserva:, avatar_fim: e avatar_volta: continuam iguais, agora com o número do pacote: a recorrência do Indique e Ganhe já lê esses nomes.
-- Continua DESLIGADO. Precisa de 20270102000000_nh_avatar. Desfazer: tools/avatar/desfazer_nh_avatar.sql remove o estúdio inteiro.
begin;
do $$ begin if exists(select 1 from public.avatar_orders) then raise exception 'já existem pedidos no formato antigo: esta mudança só serve com o estúdio ainda sem uso'; end if; end $$;
alter table public.avatar_config add column tries_total int not null default 4 check (tries_total between 1 and 20);
update public.avatar_config set price_cents = 2500, per_day = 2;
create table public.avatar_packs(
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users,
  status text not null default 'aberto' check (status in ('aberto','entregue','encerrado','devolvido')),
  price_cents bigint not null check (price_cents > 0), tries_total int not null, per_day int not null, -- valem as regras do dia da compra
  created_at timestamptz not null default now(), charged_at timestamptz, ended_at timestamptz);
create unique index on public.avatar_packs(user_id) where status = 'aberto'; -- um pacote aberto por pessoa
create index on public.avatar_packs(user_id, created_at desc);
alter table public.avatar_packs enable row level security; revoke all on public.avatar_packs from public, anon, authenticated;
alter table public.avatar_orders add column pack_id uuid not null references public.avatar_packs, add column used boolean not null default false, drop column price_cents, drop column accept_until,
  drop constraint avatar_orders_status_check, add constraint avatar_orders_status_check check (status in ('fila','gerando','ossos','montando','pronto','entregue','cancelado','falhou','descartado'));
drop index public.avatar_orders_user_id_idx;
create unique index avatar_orders_uma_por_vez on public.avatar_orders(user_id) where status in ('fila','gerando','ossos','montando'); -- uma criação por vez; prontas podem ficar várias esperando a escolha
create index on public.avatar_orders(pack_id);

-- ---------------------------------------------------------------- base
-- Trava sempre o pacote antes da criação, para dois caminhos nunca se travarem um ao outro.
create function public.avatar_lock(p_id uuid) returns public.avatar_orders language plpgsql security definer set search_path = public, pg_temp as $$
declare o avatar_orders;
begin perform 1 from avatar_packs where id = (select pack_id from avatar_orders where id = p_id) for update; select * into o from avatar_orders where id = p_id for update; return o; end $$;
create function public.avatar_charge(p_pack uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare k avatar_packs;
begin
  select * into k from avatar_packs where id = p_pack for update; if k.charged_at is not null or k.status <> 'aberto' then return; end if;
  perform post_tx('avatar','avatar_fim:'||k.id,k.user_id,null,jsonb_build_array(jsonb_build_object('a','escrow:avatar:'||k.id,'v',-avatar_nc(k.price_cents)),jsonb_build_object('a','house:shop','v',avatar_nc(k.price_cents))),jsonb_build_object('name','NH Avatar Studio','order',k.id,'end','usado'));
  update avatar_packs set charged_at = now() where id = k.id;
end $$;
-- Apaga uma criação pronta que não foi a escolhida. A tentativa continua contada.
create function public.avatar_toss(p_id uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare o avatar_orders; f text;
begin
  select * into o from avatar_orders where id = p_id for update; if o.status <> 'pronto' then return; end if;
  for f in select jsonb_object_keys(o.files) loop perform avatar_drop('modelos',o.id||'/'||f); end loop;
  update avatar_orders set status = 'descartado', files = null, ended_at = now() where id = o.id;
end $$;
-- Encerra o pacote sem aprovação: apaga o que sobrou e, se nenhuma criação foi usada, devolve o valor inteiro.
create function public.avatar_pack_end(p_pack uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare k avatar_packs; r record;
begin
  select * into k from avatar_packs where id = p_pack for update; if k.status <> 'aberto' then return; end if;
  for r in select id from avatar_orders where pack_id = k.id and status = 'pronto' loop perform avatar_toss(r.id); end loop;
  if k.charged_at is null then perform post_tx('avatar','avatar_fim:'||k.id,k.user_id,null,jsonb_build_array(jsonb_build_object('a','escrow:avatar:'||k.id,'v',-avatar_nc(k.price_cents)),jsonb_build_object('a','wallet:'||k.user_id,'v',avatar_nc(k.price_cents))),jsonb_build_object('name','NH Avatar Studio','order',k.id,'end','devolvido')); end if;
  update avatar_packs set status = case when k.charged_at is null then 'devolvido' else 'encerrado' end, ended_at = now() where id = k.id;
end $$;
-- Fim de uma criação que não ficou pronta. Só a pessoa gasta a tentativa, e só se o pedido já tinha ido para o serviço.
create or replace function public.avatar_close(p_id uuid, p_status text, p_why text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare o avatar_orders := avatar_lock(p_id); gasta boolean;
begin
  if o.status not in ('fila','gerando','ossos','montando') then return; end if;
  gasta := p_status = 'cancelado' and (o.task_model is not null or o.sending is not null);
  update avatar_orders set status = p_status, fail = p_why, ended_at = now(), lease = null, lease_until = null, files = null, used = gasta where id = o.id;
  perform avatar_drop('fotos',o.photo), avatar_drop(o.provider,o.task_rig), avatar_drop(o.provider,o.task_model);
  if gasta then perform avatar_charge(o.pack_id); end if;
end $$;
-- Criação parada além do prazo, pacote pago sem nenhuma criação usada e fotos enviadas sem pedido.
create or replace function public.avatar_sweep() returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; o avatar_orders; n int := 0;
begin
  for r in select id from avatar_orders where status in ('fila','gerando','ossos','montando') and deadline_at < now() order by id limit 100 loop
    o := avatar_lock(r.id); if o.deadline_at < now() then perform avatar_close(r.id,'falhou','prazo'); n := n + 1; end if; end loop;
  for r in select k.id from avatar_packs k where k.status = 'aberto' and k.charged_at is null and k.created_at < now() - make_interval(hours => (select accept_hours from avatar_config where id = 1))
      and not exists(select 1 from avatar_orders x where x.pack_id = k.id and (x.ended_at is null or x.ended_at > now() - make_interval(hours => (select accept_hours from avatar_config where id = 1)))) order by k.id for update skip locked limit 100 loop
    perform avatar_pack_end(r.id); n := n + 1; end loop;
  insert into avatar_trash(place,path) select 'fotos', s.name from storage.objects s where s.bucket_id = 'avatar-fotos' and s.created_at < now() - interval '1 hour' and not exists(select 1 from avatar_orders x where x.photo = s.name and x.ended_at is null) on conflict do nothing;
  return n;
end $$;

-- ---------------------------------------------------------------- jogador
create or replace function public.avatar_card(o public.avatar_orders) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id',o.id,'ref',upper(left(o.id::text,8)),'status',o.status,'progress',o.progress,'body',o.body,'test',o.test,'sample',o.sample,'fail',o.fail,'at',o.created_at,'ready',o.ready_at,'ended',o.ended_at,'used',o.used,
    'queue',case when o.status = 'fila' then (select count(*) from avatar_orders q where q.status = 'fila' and q.created_at < o.created_at) end,'files',case when o.status = 'pronto' then (select jsonb_object_agg(k, o.id||'/'||k) from jsonb_object_keys(o.files) k) end,'tone',o.report->'tom') $$;
-- left: quantas ainda faltam no pacote; today: quantas dá para fazer agora; next: quando libera mais uma. Criação em andamento já ocupa a vez.
create function public.avatar_pack_card(k public.avatar_packs) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with c as (select created_at from avatar_orders where pack_id = k.id and (used or ended_at is null)), d as (select created_at from c where created_at > now() - interval '24 hours'), t as (select (select count(*) from c)::int n, (select count(*) from d)::int h)
  select jsonb_build_object('id',k.id,'price',k.price_cents,'total',k.tries_total,'per_day',k.per_day,'used',t.n,'left',greatest(0,k.tries_total - t.n),'today',greatest(0,least(k.tries_total - t.n,k.per_day - t.h)),
    'next',case when t.n < k.tries_total and t.h >= k.per_day then (select created_at + interval '24 hours' from d order by created_at desc offset k.per_day - 1 limit 1) end,'charged',k.charged_at is not null,
    'drafts',(select coalesce(jsonb_agg(avatar_card(o) order by o.created_at),'[]') from avatar_orders o where o.pack_id = k.id and o.status = 'pronto')) from t $$;
create or replace function public.avatar_home() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); c avatar_config; w avatar_wear;
begin
  select * into c from avatar_config where id = 1; select * into w from avatar_wear where user_id = u;
  return jsonb_build_object('on',c.on_ and c.price_cents is not null,'photo',c.photo_on,'test',c.provider = 'teste' or not (select real_money from settings where id = 1),'provider',c.provider,'price',c.price_cents,'total',c.tries_total,'per_day',c.per_day,'consent_version',c.consent_version,
    'consent',avatar_consent_of(u) is not null,'adult',avatar_adult(u),'balance',round(bal('wallet:'||u) * 100)::bigint,
    'pack',(select avatar_pack_card(k) from avatar_packs k where k.user_id = u and k.status = 'aberto'),
    'order',(select avatar_card(o) from avatar_orders o where o.user_id = u order by (o.status in ('fila','gerando','ossos','montando')) desc, o.created_at desc limit 1),
    'items',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'body',i.body,'at',i.at,'files',(select jsonb_object_agg(k, i.order_id||'/'||k) from jsonb_object_keys(i.files) k)) order by i.at desc),'[]') from avatar_items i where i.user_id = u and i.deleted_at is null),
    'wear',case when w.item_id is not null then jsonb_build_object('item',w.item_id,'variant',w.variant) end,'show',coalesce(w.show,false));
end $$;
create or replace function public.avatar_consent_off() returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); r record;
begin
  update avatar_consents set revoked_at = now() where user_id = u and revoked_at is null;
  for r in select id from avatar_orders where user_id = u and photo is not null and ended_at is null and status <> 'pronto' loop perform avatar_close(r.id,'cancelado','consentimento'); end loop;
  insert into avatar_trash(place,path) select 'fotos', name from storage.objects where bucket_id = 'avatar-fotos' and name like u||'/%' on conflict do nothing;
end $$;
-- p_price: o valor que a pessoa confirmou, só quando está comprando um pacote. Vazio: usa uma criação do pacote que já pagou.
-- p_discard: confirma que pode apagar as criações não escolhidas do pacote esgotado para começar outro.
drop function public.avatar_order(text,text,text,text,bigint);
create function public.avatar_order(p_key text, p_body text, p_photo text, p_sample text, p_price bigint default null, p_discard boolean default false) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); c avatar_config; o avatar_orders; k avatar_packs; s jsonb; t bigint;
begin
  if length(coalesce(p_key,'')) not between 8 and 80 then raise exception 'chave inválida'; end if;
  perform pg_advisory_xact_lock(hashtextextended('avatar:'||u,0));
  select * into o from avatar_orders where user_id = u and key = p_key; if o.id is not null then return avatar_card(o) || '{"already":true}'; end if;
  select * into c from avatar_config where id = 1 for share;
  if not c.on_ or c.price_cents is null then raise exception 'o Avatar Studio não está recebendo pedidos agora'; end if;
  if avatar_adult(u) <> 'ok' then raise exception 'o avatar por foto é só para maiores de 18 anos com a verificação aprovada'; end if;
  if (p_photo is null) = (p_sample is null) then raise exception 'escolha uma foto'; end if;
  if p_photo is not null then
    if not c.photo_on then raise exception 'o piloto com foto própria ainda não está aberto'; end if;
    t := avatar_consent_of(u); if t is null then raise exception 'falta o seu consentimento'; end if;
    if p_photo !~ ('^'||u||'/[0-9a-f-]{36}\.jpg$') or not exists(select 1 from storage.objects where bucket_id = 'avatar-fotos' and name = p_photo) then raise exception 'a foto não chegou: envie de novo'; end if;
  elsif c.provider <> 'teste' or p_sample !~ '^[a-z0-9-]{2,30}$' then raise exception 'o modelo de exemplo só existe no ambiente de teste'; end if;
  select * into k from avatar_packs where user_id = u and status = 'aberto' for update;
  if exists(select 1 from avatar_orders where user_id = u and status in ('fila','gerando','ossos','montando')) then raise exception 'você já tem um avatar em andamento'; end if;
  if (select count(*) from avatar_orders where user_id = u and status = 'falhou' and created_at > now() - interval '24 hours') >= 6 then raise exception 'muitas criações deram erro hoje; tente amanhã, sem perder tentativas'; end if; -- falha não gasta a tentativa da pessoa, mas pode gastar crédito no serviço
  perform pg_advisory_xact_lock(hashtext('avatar_total')); if (select count(*) from avatar_orders where created_at > now() - interval '24 hours') >= c.total_day then raise exception 'o estúdio está lotado hoje; tente amanhã, sem perder tentativas'; end if;
  s := case when k.id is not null then avatar_pack_card(k) end;
  if p_price is null then
    if k.id is null or (s->>'left')::int = 0 then raise exception 'suas tentativas acabaram'; end if;
    if (s->>'today')::int = 0 then raise exception 'você já usou as tentativas de hoje'; end if;
  else
    if k.id is not null and (s->>'left')::int > 0 then raise exception 'você ainda tem tentativas pagas'; end if;
    if p_price is distinct from c.price_cents then raise exception 'o preço mudou: confira e confirme de novo'; end if;
    if k.id is not null then if jsonb_array_length(s->'drafts') > 0 and not coalesce(p_discard,false) then raise exception 'escolha um dos personagens prontos antes de começar outro'; end if; perform avatar_pack_end(k.id); end if;
    insert into avatar_packs(user_id,price_cents,tries_total,per_day) values(u,c.price_cents,c.tries_total,c.per_day) returning * into k;
    perform post_tx('avatar','avatar_reserva:'||k.id,u,null,jsonb_build_array(jsonb_build_object('a','wallet:'||u,'v',-avatar_nc(k.price_cents)),jsonb_build_object('a','escrow:avatar:'||k.id,'v',avatar_nc(k.price_cents))),jsonb_build_object('name','NH Avatar Studio (reserva)','order',k.id));
  end if;
  insert into avatar_orders(user_id,key,pack_id,provider,test,body,photo,sample,consent_id,deadline_at) values(u,p_key,k.id,c.provider,c.provider = 'teste' or not (select real_money from settings where id = 1),p_body,p_photo,p_sample,t,now() + make_interval(mins => c.max_minutes)) returning * into o;
  return avatar_card(o);
end $$;
-- Para uma criação em andamento. O pacote continua valendo.
create or replace function public.avatar_cancel(p_id uuid) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); o avatar_orders;
begin
  if not exists(select 1 from avatar_orders where id = p_id and user_id = u) then raise exception 'pedido não encontrado'; end if; o := avatar_lock(p_id);
  if o.status = 'entregue' then raise exception 'este avatar já foi entregue'; end if; if o.status = 'pronto' then raise exception 'este personagem já ficou pronto'; end if;
  perform avatar_close(o.id,'cancelado','pessoa'); select * into o from avatar_orders where id = p_id; return avatar_card(o);
end $$;
-- Desistir do pacote inteiro: para, apaga tudo e devolve só se nenhuma criação foi usada.
create function public.avatar_give_up() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); k avatar_packs; r record;
begin
  perform pg_advisory_xact_lock(hashtextextended('avatar:'||u,0)); select * into k from avatar_packs where user_id = u and status = 'aberto' for update; if k.id is null then return jsonb_build_object('refunded',false); end if;
  for r in select id from avatar_orders where pack_id = k.id and status in ('fila','gerando','ossos','montando') loop perform avatar_close(r.id,'cancelado','pessoa'); end loop;
  perform avatar_pack_end(k.id); return jsonb_build_object('refunded',(select status = 'devolvido' from avatar_packs where id = k.id));
end $$;
-- Aprovar: entrega e veste este, para o que estiver em andamento e apaga os outros, tudo na mesma transação.
create or replace function public.avatar_accept(p_id uuid, p_name text, p_variant text) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); o avatar_orders; i uuid; r record; nm text := btrim(regexp_replace(coalesce(p_name,''),'\s+',' ','g'));
begin
  if not exists(select 1 from avatar_orders where id = p_id and user_id = u) then raise exception 'pedido não encontrado'; end if; o := avatar_lock(p_id);
  if o.status = 'entregue' then return avatar_card(o) || jsonb_build_object('already',true,'item',(select id from avatar_items where order_id = o.id)); end if;
  if o.status <> 'pronto' then raise exception 'este personagem não está mais disponível'; end if;
  if char_length(nm) not between 2 and 24 then raise exception 'dê um nome de 2 a 24 letras'; end if; if p_variant is null or p_variant not in ('cabeca','inteiro') then raise exception 'versão inválida'; end if;
  insert into avatar_items(user_id,order_id,name,body,files) values(u,o.id,nm,o.body,o.files) returning id into i;
  update avatar_orders set status = 'entregue', ended_at = now() where id = o.id returning * into o;
  for r in select id, status from avatar_orders where pack_id = o.pack_id and ended_at is null loop if r.status = 'pronto' then perform avatar_toss(r.id); else perform avatar_close(r.id,'cancelado','escolheu_outro'); end if; end loop;
  update avatar_packs set status = 'entregue', ended_at = now() where id = o.pack_id;
  insert into avatar_wear(user_id,item_id,variant) values(u,i,p_variant) on conflict (user_id) do update set item_id = excluded.item_id, variant = excluded.variant;
  return avatar_card(o) || jsonb_build_object('item',i);
end $$;

-- ---------------------------------------------------------------- programa que gera
create or replace function public.avatar_ready(p_id uuid, p_lease uuid, p_files jsonb, p_report jsonb) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare o avatar_orders := avatar_lock(p_id); f text;
begin
  if o.ended_at is not null or o.lease is distinct from p_lease or o.status <> 'montando' then for f in select jsonb_object_keys(p_files) loop if o.ended_at is not null and o.status <> 'entregue' then perform avatar_drop('modelos',p_id||'/'||f); end if; end loop; return false; end if;
  if not p_files ?& array['cabeca.glb','cabeca.longe.glb','inteiro.glb','inteiro.longe.glb'] then raise exception 'faltam arquivos'; end if;
  update avatar_orders set status = 'pronto', progress = 100, files = p_files, report = p_report, ready_at = now(), lease = null, lease_until = null, used = true where id = o.id;
  perform avatar_charge(o.pack_id);
  perform avatar_drop('fotos',o.photo), avatar_drop(o.provider,o.task_rig), avatar_drop(o.provider,o.task_model); -- a foto não é mais necessária
  return true;
end $$;
create or replace function public.avatar_fail(p_id uuid, p_lease uuid, p_code text, p_final boolean, p_wait int default null) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare o avatar_orders := avatar_lock(p_id);
begin
  if o.ended_at is not null or o.lease is distinct from p_lease then return 'fora'; end if;
  if p_final or o.tries >= 4 then perform avatar_close(o.id,'falhou',left(p_code,60)); return 'falhou'; end if;
  update avatar_orders set tries = tries + 1, lease = null, lease_until = null, next_at = now() + make_interval(secs => coalesce(p_wait, 10 * 2 ^ tries)) where id = o.id; return 'repete';
end $$;

-- ---------------------------------------------------------------- equipe
create or replace function public.adm_avatar() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform admin_guard(); return jsonb_build_object('config',(select to_jsonb(c) from avatar_config c),'reserved',(select coalesce(sum(price_cents),0) from avatar_packs where status = 'aberto' and charged_at is null),'trash',(select count(*) from avatar_trash),'trash_stuck',(select count(*) from avatar_trash where tries > 10),
    'packs',(select coalesce(jsonb_object_agg(status,n),'{}') from (select status, count(*) n from avatar_packs group by 1) x),'counts',(select coalesce(jsonb_object_agg(status,n),'{}') from (select status, count(*) n from avatar_orders group by 1) x),'fails',(select coalesce(jsonb_object_agg(fail,n),'{}') from (select fail, count(*) n from avatar_orders where status = 'falhou' group by 1) x));
end $$;
create or replace function public.adm_avatar_config(p jsonb) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform admin_guard('avatar_config',null,p);
  update avatar_config set on_ = coalesce((p->>'on')::boolean,on_), photo_on = coalesce((p->>'photo_on')::boolean,photo_on), provider = coalesce(p->>'provider',provider), price_cents = case when p ? 'price_cents' then (p->>'price_cents')::bigint else price_cents end, consent_version = coalesce(p->>'consent_version',consent_version),
    tries_total = coalesce((p->>'tries_total')::int,tries_total), per_day = coalesce((p->>'per_day')::int,per_day), total_day = coalesce((p->>'total_day')::int,total_day), max_minutes = coalesce((p->>'max_minutes')::int,max_minutes), accept_hours = coalesce((p->>'accept_hours')::int,accept_hours) where id = 1;
  if exists(select 1 from avatar_config, settings where provider = 'teste' and on_ and real_money) then raise exception 'com dinheiro real, o provedor de teste não pode vender'; end if;
  return (select to_jsonb(c) from avatar_config c);
end $$;
-- Devolve um pacote já cobrado, a partir de qualquer criação dele, e apaga tudo o que veio dele.
create or replace function public.adm_avatar_refund(p_order uuid, p_reason text) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare o avatar_orders; k avatar_packs; i avatar_items; f text; r record;
begin
  perform admin_guard('avatar_devolve',p_order::text,jsonb_build_object('motivo',p_reason)); if length(coalesce(btrim(p_reason),'')) < 5 then raise exception 'escreva o motivo'; end if;
  o := avatar_lock(p_order); select * into k from avatar_packs where id = o.pack_id; if k.charged_at is null then raise exception 'este pacote ainda não foi cobrado'; end if;
  if exists(select 1 from ledger_tx where ref = 'avatar_volta:'||k.id) then return false; end if;
  for r in select id from avatar_orders where pack_id = k.id and status in ('fila','gerando','ossos','montando') loop perform avatar_close(r.id,'cancelado','devolucao'); end loop; perform avatar_pack_end(k.id);
  perform post_tx('avatar','avatar_volta:'||k.id,k.user_id,null,jsonb_build_array(jsonb_build_object('a','house:shop','v',-avatar_nc(k.price_cents)),jsonb_build_object('a','wallet:'||k.user_id,'v',avatar_nc(k.price_cents))),jsonb_build_object('name','NH Avatar Studio (devolução)','order',k.id,'reason',left(p_reason,200)));
  update avatar_packs set status = 'devolvido' where id = k.id;
  select x.* into i from avatar_items x join avatar_orders y on y.id = x.order_id where y.pack_id = k.id and x.deleted_at is null;
  if i.id is not null then update avatar_wear set item_id = null where item_id = i.id; update avatar_items set deleted_at = now(), name = 'excluído', files = '{}' where id = i.id; for f in select jsonb_object_keys(i.files) loop perform avatar_drop('modelos',i.order_id||'/'||f); end loop; end if; return true;
end $$;

do $$ declare f text; begin
  for f in select oid::regprocedure::text from pg_proc where pronamespace = 'public'::regnamespace and proname in ('avatar_lock','avatar_charge','avatar_toss','avatar_pack_end','avatar_pack_card','avatar_order','avatar_give_up') loop execute 'revoke all on function '||f||' from public, anon, authenticated'; end loop;
  for f in select oid::regprocedure::text from pg_proc where pronamespace = 'public'::regnamespace and proname in ('avatar_order','avatar_give_up') loop execute 'grant execute on function '||f||' to authenticated'; end loop;
end $$;
commit;
