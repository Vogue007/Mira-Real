-- País, cidade e telefone do cadastro. São dados pessoais: ficam fora de profiles, sem política de leitura.
-- Só o dono da conta (contact_info) e o admin (adm_contact) chegam a eles.
create table public.contacts(
  user_id uuid primary key references auth.users on delete cascade,
  country text not null check (country ~ '^[A-Z]{2}$'),            -- ISO 3166-1
  city text not null check (char_length(city) between 2 and 60),
  phone text not null check (phone ~ '^\+[1-9][0-9]{6,14}$'),      -- E.164, não verificado por SMS
  updated_at timestamptz not null default now()
);
alter table public.contacts enable row level security; -- sem políticas de propósito
revoke all on public.contacts from public, anon, authenticated;

create function public.contact_info() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('country', country, 'city', city, 'phone', phone) from contacts where user_id = uid_or_fail() $$;

create function public.contact_set(p_country text, p_city text, p_phone text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); c text := upper(btrim(coalesce(p_country,'')));
  v text := btrim(regexp_replace(coalesce(p_city,''), '\s+', ' ', 'g')); f text := regexp_replace(coalesce(p_phone,''), '[^0-9+]', '', 'g');
begin
  if c !~ '^[A-Z]{2}$' then raise exception 'escolha seu país'; end if;
  if char_length(v) not between 2 and 60 then raise exception 'digite sua cidade'; end if;
  if f !~ '^\+[1-9][0-9]{6,14}$' or (c = 'BR' and f !~ '^\+55[1-9][0-9]{9,10}$') then raise exception 'digite um telefone válido com DDD'; end if;
  insert into contacts(user_id,country,city,phone) values(u,c,v,f)
    on conflict(user_id) do update set country = excluded.country, city = excluded.city, phone = excluded.phone, updated_at = now();
  return contact_info();
end $$;

create function public.adm_contact(p_user uuid) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform admin_guard();
  return (select jsonb_build_object('country', country, 'city', city, 'phone', phone, 'updated_at', updated_at) from contacts where user_id = p_user);
end $$;

revoke all on function public.contact_info(), public.contact_set(text,text,text), public.adm_contact(uuid) from public, anon, authenticated;
grant execute on function public.contact_info(), public.contact_set(text,text,text), public.adm_contact(uuid) to authenticated;
