-- Verificação 18+ para quem não tem CPF: documento com foto, conferido por uma pessoa no admin.
-- As fotos ficam num depósito privado: só o dono envia, só o admin vê, e o admin as apaga ao decidir.
-- Sem CPF o saque é só em USDT, porque o Pix exige conferir o CPF do titular.
-- E '*' em arena_real_control.countries passa a valer como "todos os países" (o cadastro de contato continua obrigatório).
begin;
alter table public.kyc alter column cpf drop not null,
  add column doc_type text check (doc_type in ('passport','id_card','driver','residence')),
  add column doc_number text check (char_length(doc_number) between 4 and 40),
  add column doc_key text,                                         -- número sem espaços nem pontuação, para achar repetidos
  add column doc_country text check (doc_country ~ '^[A-Z]{2}$'),
  add column files text[] check (cardinality(files) between 1 and 3),
  drop constraint kyc_full_name_check, add constraint kyc_full_name_check check (char_length(full_name) between 2 and 120),  -- há nomes curtos fora do Brasil
  drop constraint kyc_phone_check, add constraint kyc_phone_check check (phone ~ '^\+?\d{7,15}$'),
  add constraint kyc_cpf_or_doc check (cpf is not null or (doc_type is not null and doc_number is not null and doc_key is not null and doc_country is not null));
create unique index kyc_doc_once on public.kyc(doc_country, doc_key) where doc_key is not null;
alter table public.withdrawals alter column cpf drop not null;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('kyc', 'kyc', false, 5242880, array['image/jpeg']) on conflict (id) do nothing;

-- Enquanto a verificação não foi enviada (ou foi recusada), o dono pode trocar as próprias fotos. No máximo 6 guardadas.
create function public.kyc_upload_ok(p_name text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null and split_part(p_name,'/',1) = auth.uid()::text and p_name ~ '^[0-9a-f-]{36}/[0-9a-zA-Z-]{8,60}\.jpg$'
    and not exists(select 1 from kyc where user_id = auth.uid() and status <> 'rejected')
$$;
create function public.kyc_upload_room() returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select count(*) < 6 from storage.objects where bucket_id = 'kyc' and split_part(name,'/',1) = auth.uid()::text
$$;
revoke all on function public.kyc_upload_ok(text), public.kyc_upload_room() from public, anon;
grant execute on function public.kyc_upload_ok(text), public.kyc_upload_room() to authenticated;
create policy kyc_upload on storage.objects for insert to authenticated with check (bucket_id = 'kyc' and public.kyc_upload_ok(name) and public.kyc_upload_room());
create policy kyc_owner_read on storage.objects for select to authenticated using (bucket_id = 'kyc' and public.kyc_upload_ok(name));
create policy kyc_owner_delete on storage.objects for delete to authenticated using (bucket_id = 'kyc' and public.kyc_upload_ok(name));
create policy kyc_admin_read on storage.objects for select to authenticated using (bucket_id = 'kyc' and public.is_admin());
create policy kyc_admin_delete on storage.objects for delete to authenticated using (bucket_id = 'kyc' and public.is_admin());

create function public.kyc_submit_doc(p_name text, p_type text, p_number text, p_country text, p_birth date, p_files text[])
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); k kyc; ct contacts; nm text := btrim(regexp_replace(coalesce(p_name,''),'\s+',' ','g'));
  num text := btrim(regexp_replace(coalesce(p_number,''),'\s+',' ','g')); ky text := upper(regexp_replace(coalesce(p_number,''),'[^0-9A-Za-z]','','g')); em text;
begin
  select * into k from kyc where user_id = u;
  if k.user_id is not null and k.status <> 'rejected' then raise exception 'sua conta já foi verificada; para mudar os dados, fale com o suporte'; end if;
  select * into ct from contacts where user_id = u;
  if ct.user_id is null then raise exception 'preencha antes seu país, cidade e telefone'; end if;
  if char_length(nm) not between 2 and 120 or nm !~ '[[:alpha:]]{2}' then raise exception 'digite o nome completo, como no documento'; end if;
  if p_type is null or p_type not in ('passport','id_card','driver','residence') then raise exception 'escolha o tipo de documento'; end if;
  if char_length(ky) not between 4 and 30 or char_length(num) > 40 then raise exception 'número do documento inválido'; end if;
  if coalesce(p_country,'') !~ '^[A-Z]{2}$' then raise exception 'escolha o país do documento'; end if;
  if p_birth is null or p_birth > current_date - interval '18 years' then raise exception 'é preciso ter 18 anos ou mais'; end if;
  if p_birth < date '1900-01-01' then raise exception 'data de nascimento inválida'; end if;
  if coalesce(cardinality(p_files),0) not between 2 and 3 or (select count(distinct f) from unnest(p_files) f) <> cardinality(p_files)
     or (select count(*) from storage.objects o where o.bucket_id = 'kyc' and o.name = any(p_files) and split_part(o.name,'/',1) = u::text) <> cardinality(p_files)
    then raise exception 'envie a foto do documento e a sua foto segurando o documento'; end if;
  if exists(select 1 from kyc where doc_country = p_country and doc_key = ky and user_id <> u) then raise exception 'este documento já está em outra conta'; end if;
  select email into em from auth.users where id = u;
  insert into kyc(user_id,full_name,cpf,phone,birth_date,email,status,doc_type,doc_number,doc_key,doc_country,files,created_at)
    values(u,nm,null,ct.phone,p_birth,em,'submitted',p_type,num,ky,p_country,p_files,now())
    on conflict(user_id) do update set full_name=excluded.full_name, cpf=null, phone=excluded.phone, birth_date=excluded.birth_date, email=excluded.email,
      status='submitted', doc_type=excluded.doc_type, doc_number=excluded.doc_number, doc_key=excluded.doc_key, doc_country=excluded.doc_country,
      files=excluded.files, note=null, created_at=now(), reviewed_at=null;
  return withdraw_info();
end $$;

-- O admin já apagou as fotos do depósito: tira os nomes da ficha. Só depois da decisão.
create function public.adm_kyc_photos_gone(p_user uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform admin_guard('verificacao_fotos_apagadas', p_user::text);
  if exists(select 1 from storage.objects o join kyc k on k.user_id = p_user where o.bucket_id = 'kyc' and o.name = any(k.files)) then raise exception 'as fotos ainda estão guardadas'; end if;
  update kyc set files = null where user_id = p_user and status <> 'submitted';
end $$;

create or replace function public.kyc_submit(p_name text, p_cpf text, p_phone text, p_birth date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); k kyc; c text := regexp_replace(coalesce(p_cpf,''),'\D','','g');
        ph text := regexp_replace(coalesce(p_phone,''),'[^\d+]','','g'); nm text := btrim(regexp_replace(coalesce(p_name,''),'\s+',' ','g'));
        em text;
begin
  select * into k from kyc where user_id = u;
  if k.user_id is not null and k.status <> 'rejected' then raise exception 'sua conta já foi verificada; para mudar os dados, fale com o suporte'; end if;
  if nm !~ '\S+\s+\S+' then raise exception 'digite o nome completo, como no documento'; end if;
  if not cpf_valid(c) then raise exception 'CPF inválido'; end if;
  if ph !~ '^\+?\d{10,15}$' then raise exception 'telefone inválido (use DDD + número)'; end if;
  if p_birth is null or p_birth > current_date - interval '18 years' then raise exception 'é preciso ter 18 anos ou mais'; end if;
  if p_birth < date '1900-01-01' then raise exception 'data de nascimento inválida'; end if;
  if exists(select 1 from kyc where cpf = c and user_id <> u) then raise exception 'este CPF já está em outra conta'; end if;
  select email into em from auth.users where id = u;
  insert into kyc(user_id,full_name,cpf,phone,birth_date,email,status,note,created_at,reviewed_at)
    values(u,nm,c,ph,p_birth,em,'submitted',null,now(),null)
    on conflict(user_id) do update set full_name=excluded.full_name, cpf=excluded.cpf, phone=excluded.phone,
      birth_date=excluded.birth_date, email=excluded.email, status='submitted', doc_type=null, doc_number=null, doc_key=null, doc_country=null, files=null, note=null, created_at=now(), reviewed_at=null;
  return withdraw_info();
end $$;

create or replace function public.payout_key_set(p_type text, p_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); k kyc; pk payout_keys; v text := btrim(coalesce(p_key,''));
begin
  select * into k from kyc where user_id = u;
  if k is null or k.status = 'rejected' then raise exception 'verifique sua conta antes de cadastrar a chave de saque'; end if;
  select * into pk from payout_keys where user_id = u;
  if pk.user_id is not null and not fresh_email_auth() then raise exception 'confirme o código enviado ao seu e-mail para trocar a chave'; end if;
  -- Pix só para quem tem CPF: sem ele não dá para conferir o titular da chave.
  if k.cpf is null and p_type is distinct from 'usdt_trc20' then raise exception 'sem CPF, o saque é só em USDT (TRC20)'; end if;
  case p_type
    when 'cpf' then v := regexp_replace(v,'\D','','g');
      if v <> k.cpf then raise exception 'a chave CPF precisa ser o CPF do titular da conta'; end if;
    when 'email' then v := lower(v);
      if v !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'e-mail inválido'; end if;
    when 'phone' then v := regexp_replace(v,'\D','','g');
      if v ~ '^\d{10,11}$' then v := '55'||v; end if;
      if v !~ '^55\d{10,11}$' then raise exception 'telefone inválido (DDD + número)'; end if;
      v := '+'||v;
    when 'random' then v := lower(v);
      if v !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'chave aleatória inválida'; end if;
    when 'usdt_trc20' then
      if v !~ '^T[1-9A-HJ-NP-Za-km-z]{33}$' then raise exception 'endereço USDT TRC20 inválido (começa com T e tem 34 caracteres)'; end if;
    else raise exception 'tipo de chave inválido';
  end case;
  insert into payout_keys(user_id,key_type,pix_key,changes,updated_at) values(u,p_type,v,0,now())
    on conflict(user_id) do update set key_type=excluded.key_type, pix_key=excluded.pix_key,
      changes=payout_keys.changes+1, updated_at=now();
  return withdraw_info();
end $$;

create or replace function public.withdraw_info() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := uid_or_fail(); s settings; k kyc; pk payout_keys; rate numeric;
begin
  select * into s from settings; select * into k from kyc where user_id = u; select * into pk from payout_keys where user_id = u;
  select usd_brl into rate from fx_rates order by day desc limit 1;
  return jsonb_build_object(
    'real_money', s.real_money, 'min', s.min_withdraw, 'max', s.max_withdraw, 'rate', rate,
    'withdrawable', withdrawable(u), 'balance', bal('wallet:'||u),
    'kyc', case when k is null then null else jsonb_build_object('status', k.status, 'name', k.full_name,
           'cpf', '***.' || substr(k.cpf,4,3) || '.' || substr(k.cpf,7,3) || '-**', 'note', k.note,
           'doc', case when k.doc_type is not null then jsonb_build_object('type', k.doc_type, 'country', k.doc_country, 'end', right(k.doc_key,3)) end) end,
    'key', case when pk is null then null else jsonb_build_object('type', pk.key_type, 'masked', mask_key(pk.key_type, pk.pix_key),
           'ready_at', pk.updated_at + make_interval(hours => case when pk.changes > 0 then s.key_cooldown_hours else 0 end)) end,
    'list', coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'coins',w.coins,'brl',w.brl,'status',w.status,'note',w.note,'at',w.created_at,
             'decided_at',w.decided_at,'e2e',case when w.e2e is not null then left(w.e2e,6)||'…'||right(w.e2e,4) end,'kyc_ok',k.status = 'approved','key_type',w.key_type) order by w.created_at desc)
             from (select * from withdrawals where user_id = u order by created_at desc limit 10) w), '[]'::jsonb));
end $$;

create or replace function public.withdraw_request(p_coins numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); s settings; k kyc; pk payout_keys; c numeric := round(coalesce(p_coins,0),2);
        rate numeric; w uuid := gen_random_uuid();
begin
  select * into s from settings;
  if not s.real_money then raise exception 'saques estão desligados (moedas de teste)'; end if;
  select * into k from kyc where user_id = u;
  if k is null or k.status = 'rejected' then raise exception 'verifique sua conta antes de sacar'; end if;
  select * into pk from payout_keys where user_id = u;
  if pk is null then raise exception 'cadastre como quer receber antes de sacar'; end if;
  if k.cpf is null and pk.key_type <> 'usdt_trc20' then raise exception 'sem CPF, o saque é só em USDT (TRC20)'; end if;
  if pk.changes > 0 and pk.updated_at > now() - make_interval(hours => s.key_cooldown_hours) then
    raise exception 'por segurança, saques ficam liberados % h depois de trocar a chave Pix', s.key_cooldown_hours; end if;
  if c < s.min_withdraw or c > s.max_withdraw then raise exception 'o saque deve ficar entre % e % NC', s.min_withdraw, s.max_withdraw; end if;
  perform pg_advisory_xact_lock(hashtext('withdraw:'||u));
  if c > withdrawable(u) then raise exception 'saldo disponível para saque: % NC (bônus e moedas de teste não saem)', withdrawable(u); end if;
  select usd_brl into rate from fx_rates order by day desc limit 1;
  if rate is null then raise exception 'cotação indisponível, tente mais tarde'; end if;
  perform post_tx('withdraw','withdraw:'||w,u,null,jsonb_build_array(
    jsonb_build_object('a','wallet:'||u,'v',-c), jsonb_build_object('a','hold:withdraw','v',c)), jsonb_build_object('withdrawal',w));
  insert into withdrawals(id,user_id,coins,brl,fx_rate,key_type,pix_key,full_name,cpf)
    values(w,u,c,floor(c*rate*100)/100,rate,pk.key_type,pk.pix_key,k.full_name,k.cpf);
  return withdraw_info();
end $$;

create or replace function public.adm_kyc_list(p_status text default 'submitted', p_limit int default 100)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard();
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select k.user_id, k.full_name, k.cpf, k.phone, k.birth_date, k.email, k.status, k.note, k.created_at, k.reviewed_at,
      k.doc_type, k.doc_number, k.doc_country, k.files, (select c.country from contacts c where c.user_id = k.user_id) as home_country,
      (select count(*) from kyc o where o.user_id <> k.user_id and o.birth_date = k.birth_date and lower(o.full_name) = lower(k.full_name)) as same_person,
      date_part('year', age(k.birth_date))::int as age, bal('wallet:'||k.user_id) as balance
    from kyc k where p_status is null or p_status = 'all' or k.status = p_status
    order by k.created_at desc limit least(greatest(p_limit,1),500)) x),'[]');
end $$;

create or replace function public.arena_real_country_ok(p_user uuid) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not (select real_money from settings where id = 1) then return true; end if;
  return exists(select 1 from contacts k, arena_real_control c where k.user_id = p_user and c.id = 1 and (k.country = any(c.countries) or '*' = any(c.countries)));
end $$;

create or replace function public.adm_arena_real_set(p_enabled boolean default null, p_countries text[] default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists(select 1 from unnest(p_countries) x where x is null or x !~ '^([A-Z]{2}|\*)$') then raise exception 'use siglas de país com duas letras, como BR, ou * para todos'; end if;
  perform admin_guard('arena_real', 'arena_real_control', jsonb_build_object('ligado', p_enabled, 'paises', p_countries));
  update arena_real_control set enabled = coalesce(p_enabled, enabled), countries = coalesce(p_countries, countries) where id = 1;
  return (select jsonb_build_object('enabled', enabled, 'allow_real_money', allow_real_money, 'countries', countries) from arena_real_control where id = 1);
end $$;

revoke all on function public.kyc_submit_doc(text,text,text,text,date,text[]), public.adm_kyc_photos_gone(uuid) from public, anon, authenticated;
grant execute on function public.kyc_submit_doc(text,text,text,text,date,text[]), public.adm_kyc_photos_gone(uuid) to authenticated;
commit;
