-- Verificação de idade automática pela Didit: documento, prova de vida e comparação do rosto.
-- Só as Edge Functions (service_role) gravam resultado. Aqui ficam o pedido e a resposta curta; fotos e vídeos ficam na Didit.
-- Nasce desligada (settings.didit = false): enquanto isso vale a conferência manual.
begin;
alter table public.settings add column didit boolean not null default false;
create table public.kyc_checks(
  id uuid primary key,                                              -- número da sessão na Didit
  user_id uuid not null references auth.users on delete cascade,
  status text not null default 'pending' check (status in ('pending','review','approved','declined','expired')),
  note text, created_at timestamptz not null default now(), checked_at timestamptz);
create index on public.kyc_checks(user_id, created_at desc);
alter table public.kyc_checks enable row level security;
revoke all on public.kyc_checks from public, anon, authenticated;

-- O que a página precisa saber: se a verificação automática está ligada e como está a última.
create function public.kyc_auto_info() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('on', s.didit, 'last', (select jsonb_build_object('status',c.status,'note',c.note,'at',c.created_at) from kyc_checks c where c.user_id = uid_or_fail() order by c.created_at desc limit 1)) from settings s where id = 1
$$;

-- Antes de criar a sessão: quem pode pedir e quantas vezes (cada verificação é paga).
create function public.kyc_auto_can(p_user uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (select didit from settings where id = 1) then raise exception 'a verificação automática está desligada'; end if;
  if not exists(select 1 from contacts where user_id = p_user) then raise exception 'preencha antes seu país, cidade e telefone'; end if;
  if exists(select 1 from kyc where user_id = p_user and status = 'approved') then raise exception 'sua conta já foi verificada'; end if;
  if (select count(*) from kyc_checks where user_id = p_user and status in ('declined','approved') and created_at > now() - interval '24 hours') >= 3 then raise exception 'você já tentou 3 vezes hoje; tente de novo amanhã ou fale com o suporte'; end if;
end $$;

create function public.kyc_auto_begin(p_session uuid, p_user uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform kyc_auto_can(p_user);
  insert into kyc_checks(id,user_id) values(p_session,p_user) on conflict (id) do nothing;
  if (select user_id from kyc_checks where id = p_session) is distinct from p_user then raise exception 'sessão de outra conta'; end if;
end $$;

-- p_data (só quando aprovada): { name, birth, doc_type, doc_number, doc_country, cpf }, tirados do documento pela Didit.
create function public.kyc_auto_result(p_session uuid, p_user uuid, p_status text, p_data jsonb default null) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare c kyc_checks; k kyc; ct contacts; nm text := btrim(regexp_replace(coalesce(p_data->>'name',''),'\s+',' ','g')); born date; ky text; cp text; em text; why text;
begin
  select * into c from kyc_checks where id = p_session for update;
  if c.id is null or c.user_id is distinct from p_user then raise exception 'sessão desconhecida'; end if;
  if c.status in ('approved','declined','expired') then return c.status; end if;
  if p_status not in ('pending','review','approved','declined','expired') then raise exception 'estado inválido'; end if;
  if p_status = 'approved' then
    begin born := (p_data->>'birth')::date; exception when others then born := null; end;
    ky := upper(regexp_replace(coalesce(p_data->>'doc_number',''),'[^0-9A-Za-z]','','g')); cp := nullif(p_data->>'cpf',''); if cp is not null and not cpf_valid(cp) then cp := null; end if;
    perform pg_advisory_xact_lock(hashtext('kyc_auto')); select * into k from kyc where user_id = p_user; select * into ct from contacts where user_id = p_user;
    if k.status = 'approved' then update kyc_checks set status = 'approved', checked_at = now() where id = p_session; return 'approved'; end if;
    why := case when born is null or born < date '1900-01-01' or char_length(nm) not between 2 and 120 or char_length(ky) not between 4 and 30 or coalesce(p_data->>'doc_country','') !~ '^[A-Z]{2}$' or coalesce(p_data->>'doc_type','') not in ('passport','id_card','driver','residence') then 'não deu para ler o documento inteiro'
      when born > current_date - interval '18 years' then 'é preciso ter 18 anos ou mais'
      when ct.user_id is null then 'preencha antes seu país, cidade e telefone'
      when exists(select 1 from kyc where user_id <> p_user and (cpf = cp or doc_country = p_data->>'doc_country' and doc_key = ky)) then 'este documento já está em outra conta' end;
    if why is null then
      select email into em from auth.users where id = p_user;
      insert into kyc(user_id,full_name,cpf,phone,birth_date,email,status,note,doc_type,doc_number,doc_key,doc_country,files,created_at,reviewed_at)
        values(p_user,nm,cp,ct.phone,born,em,'approved',null,p_data->>'doc_type',left(p_data->>'doc_number',40),ky,p_data->>'doc_country',null,now(),now())
        on conflict(user_id) do update set full_name=excluded.full_name, cpf=excluded.cpf, phone=excluded.phone, birth_date=excluded.birth_date, email=excluded.email, status='approved', note=null,
          doc_type=excluded.doc_type, doc_number=excluded.doc_number, doc_key=excluded.doc_key, doc_country=excluded.doc_country, reviewed_at=now();
    else p_status := 'declined'; end if;
  end if;
  update kyc_checks set status = p_status, note = why, checked_at = now() where id = p_session;
  return p_status;
end $$;
revoke all on function public.kyc_auto_info(), public.kyc_auto_can(uuid), public.kyc_auto_begin(uuid,uuid), public.kyc_auto_result(uuid,uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.kyc_auto_info() to authenticated;
grant execute on function public.kyc_auto_can(uuid), public.kyc_auto_begin(uuid,uuid), public.kyc_auto_result(uuid,uuid,text,jsonb) to service_role;
grant select on public.kyc_checks to service_role;
commit;
