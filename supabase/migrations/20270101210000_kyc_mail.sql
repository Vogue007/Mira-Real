-- E-mail com o resultado da verificação 18+ (aprovada ou recusada), para o e-mail de cadastro da conta.
-- Vale para os dois caminhos: conferência no admin (tabela kyc) e Didit (tabela kyc_checks). Nasce desligado e só avisa decisões tomadas depois de ligar.
-- Ligar:    update kyc_mail_control set enabled = true, url = 'https://<projeto>.supabase.co/functions/v1/kyc-mail';
-- Desligar: update kyc_mail_control set enabled = false;
begin;
create extension if not exists pg_net;
create table public.kyc_mail_control(
  id int primary key default 1 check (id = 1), enabled boolean not null default false,
  url text check (url ~ '^https://'), token text not null default encode(gen_random_bytes(32),'hex'),   -- o token prova que a chamada veio deste banco
  check (not enabled or url is not null));
insert into public.kyc_mail_control default values;
create table public.kyc_mails(
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('approved','rejected')), email text not null, lang text not null check (lang in ('pt','en','es')), note text,
  status text not null default 'queued' check (status in ('queued','sent','failed','cancelled')),
  attempts int not null default 0, next_at timestamptz not null default now(), first_at timestamptz, sent_at timestamptz,
  provider_id text, error text, created_at timestamptz not null default now());
create index on public.kyc_mails(next_at) where status = 'queued';
create index on public.kyc_mails(user_id);
alter table public.kyc_mail_control enable row level security;
alter table public.kyc_mails enable row level security;
revoke all on public.kyc_mail_control, public.kyc_mails from public, anon, authenticated;

-- Um problema no aviso nunca pode desfazer a decisão: qualquer erro aqui vira só um alerta no log.
create function public.kyc_mail_queue(p_user uuid, p_kind text, p_note text) returns void
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare em text; c text;
begin
  if not (select enabled from kyc_mail_control where id = 1) then return; end if;
  update kyc_mails set status = 'cancelled' where user_id = p_user and status = 'queued';   -- decisão trocada antes do envio: só vale a última
  if p_kind is null then return; end if;
  select email into em from auth.users where id = p_user; if coalesce(em,'') = '' then return; end if;
  select country into c from contacts where user_id = p_user;
  insert into kyc_mails(user_id,kind,email,lang,note) values(p_user,p_kind,em,
    case when c is null or c in ('BR','PT','AO','MZ','CV','GW','ST','TL') then 'pt'
         when c in ('ES','MX','AR','CO','CL','PE','VE','EC','BO','PY','UY','CR','PA','DO','GT','HN','SV','NI','CU','PR','GQ') then 'es' else 'en' end,
    left(nullif(btrim(coalesce(p_note,'')),''),500));
exception when others then raise warning 'kyc_mail_queue: %', sqlerrm;
end $$;

create function public.kyc_mail_on_kyc() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' then if new.status is not distinct from old.status then return null; end if; end if;
  perform kyc_mail_queue(new.user_id, case when new.status in ('approved','rejected') then new.status end, case when new.status = 'rejected' then new.note end);
  return null;
end $$;
create trigger kyc_mail after insert or update of status on public.kyc for each row execute function public.kyc_mail_on_kyc();

-- Recusa da Didit não passa pela tabela kyc; a aprovação passa, e é avisada por lá.
create function public.kyc_mail_on_check() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status = 'declined' and old.status <> 'declined' and not exists(select 1 from kyc where user_id = new.user_id and status = 'approved') then
    perform kyc_mail_queue(new.user_id, 'rejected', new.note); end if;
  return null;
end $$;
create trigger kyc_mail after update of status on public.kyc_checks for each row execute function public.kyc_mail_on_check();

-- Fila: cada linha entregue fica reservada até next_at. Tenta por até 20 h, porque a chave contra envio repetido da Resend vale 24 h.
create function public.kyc_mail_take(p_limit int default 5) returns setof public.kyc_mails
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update kyc_mails set status = 'failed', error = coalesce(error,'sem resposta') where status = 'queued' and first_at < now() - interval '20 hours';
  return query update kyc_mails m set attempts = m.attempts + 1, first_at = coalesce(m.first_at, now()), next_at = now() + make_interval(mins => least(2 ^ (m.attempts + 1), 60)::int)
    where m.id in (select q.id from kyc_mails q, kyc_mail_control c where c.enabled and q.status = 'queued' and q.next_at <= now() order by q.created_at limit p_limit for update of q skip locked) returning m.*;
end $$;
create function public.kyc_mail_done(p_id uuid, p_provider text, p_error text default null, p_final boolean default false) returns void
language sql security definer set search_path = public, pg_temp as $$
  update kyc_mails set status = case when p_error is null then 'sent' when p_final then 'failed' else status end, sent_at = case when p_error is null then now() end,
    provider_id = coalesce(p_provider, provider_id), error = left(p_error,300) where id = p_id and status in ('queued','cancelled')
$$;

-- Quem termina na Didit e não volta ao jogo também precisa do aviso: as verificações abertas são consultadas de tempos em tempos (checked_at = última consulta).
create function public.kyc_poll_due() returns setof uuid language sql stable security definer set search_path = public, pg_temp as $$
  select x.id from (select distinct on (c.user_id) c.* from kyc_checks c where c.created_at > now() - interval '8 days' order by c.user_id, c.created_at desc) x, settings s, kyc_mail_control m
  where s.id = 1 and s.didit and m.enabled and x.status in ('pending','review') and coalesce(x.checked_at, x.created_at) < now() -
    case when x.created_at > now() - interval '3 hours' then interval '5 minutes' when x.created_at > now() - interval '2 days' then interval '30 minutes' else interval '6 hours' end
$$;
create function public.kyc_poll_take(p_limit int default 5) returns table(id uuid, user_id uuid) language sql security definer set search_path = public, pg_temp as $$
  update kyc_checks k set checked_at = now() where k.id in (select c.id from kyc_checks c where c.id in (select kyc_poll_due()) order by c.checked_at nulls first limit p_limit for update skip locked) returning k.id, k.user_id
$$;

create function public.kyc_mail_auth(p_token text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select enabled and token = p_token from kyc_mail_control where id = 1), false)
$$;
create function public.kyc_mail_tick() returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare c kyc_mail_control;
begin
  select * into c from kyc_mail_control where id = 1;
  if not c.enabled or not (exists(select 1 from kyc_mails where status = 'queued' and next_at <= now()) or exists(select 1 from kyc_poll_due())) then return; end if;
  perform net.http_post(url => c.url, body => '{}'::jsonb, headers => jsonb_build_object('Content-Type','application/json','x-kyc-mail',c.token), timeout_milliseconds => 30000);
end $$;
revoke all on function public.kyc_mail_queue(uuid,text,text), public.kyc_mail_on_kyc(), public.kyc_mail_on_check(), public.kyc_mail_take(int), public.kyc_mail_done(uuid,text,text,boolean),
  public.kyc_poll_due(), public.kyc_poll_take(int), public.kyc_mail_auth(text), public.kyc_mail_tick() from public, anon, authenticated;
grant execute on function public.kyc_mail_take(int), public.kyc_mail_done(uuid,text,text,boolean), public.kyc_poll_take(int), public.kyc_mail_auth(text) to service_role;
select cron.schedule('nh-kyc-mail', '* * * * *', 'select public.kyc_mail_tick()');
commit;
