-- Apelido exclusivo por conta. O apelido mora na conta (não mais no aparelho), não se repete
-- (sem diferenciar maiúsculas, acentos e espaços) e o jogador pode trocar uma vez sozinho.
-- Uma conta por e-mail já é garantida pelo auth.users do Supabase.

-- Chave de comparação: "Lobo", "LOBO", "Lóbo" e "L o b o" são o mesmo apelido.
create or replace function public.nick_norm(p_nick text) returns text language sql immutable set search_path = public as $$
  select nullif(regexp_replace(translate(lower(p_nick),
    'áàâãäåéèêëíìîïóòôõöúùûüçñýÿÁÀÂÃÄÅÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑÝ',
    'aaaaaaeeeeiiiiooooouuuucnyyaaaaaaeeeeiiiiooooouuuucny'), '\s', '', 'g'), '') $$;
create or replace function public.nick_clean(p_nick text) returns text language sql immutable set search_path = public as $$
  select nullif(btrim(regexp_replace(coalesce(p_nick,''), '\s+', ' ', 'g')), '') $$;

alter table public.profiles
  add column nick_changes int not null default 0,   -- trocas já usadas pelo jogador
  add column nick_key text generated always as (public.nick_norm(nick)) stored;

-- Repetidos de antes desta regra: a conta mais antiga fica com o nome, as outras escolhem um novo
-- (a escolha não gasta a troca). O nome antigo fica anotado para o suporte.
create table public.nick_conflicts(
  user_id uuid not null references auth.users on delete cascade,
  old_nick text not null, at timestamptz not null default now()
);
alter table public.nick_conflicts enable row level security; -- sem políticas: só pelo SQL Editor
revoke all on public.nick_conflicts from anon, authenticated;
with rep as (
  select id, nick, row_number() over (partition by nick_key order by created_at, id) as n
  from public.profiles where nick_key is not null
), solto as (
  insert into public.nick_conflicts(user_id, old_nick) select id, nick from rep where n > 1 returning user_id
)
update public.profiles set nick = null where id in (select user_id from solto);
create unique index profiles_nick_key on public.profiles(nick_key);

-- 2 a 12 caracteres: letras do alfabeto latino, números, espaço, ponto, hífen e sublinhado.
-- Assim ninguém imita outro jogador com letras parecidas de outros alfabetos.
create or replace function public.nick_valid(p_nick text) returns boolean language sql immutable set search_path = public as $$
  select coalesce(char_length(p_nick) between 2 and 12
    and p_nick ~ '^[A-Za-z0-9ÁÀÂÃÄÅÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑÝáàâãäåéèêëíìîïóòôõöúùûüçñýÿ ._-]+$'
    and p_nick ~ '[A-Za-z0-9ÁÀÂÃÄÅÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑÝáàâãäåéèêëíìîïóòôõöúùûüçñýÿ]', false) $$;
-- Nomes que se passariam pela equipe ou pelo próprio jogo.
create or replace function public.nick_reserved(p_nick text) returns boolean language sql immutable set search_path = public as $$
  select coalesce(regexp_replace(nick_norm(p_nick), '[._-]', '', 'g') ~ '^(neewhonor|admin|administrador|suporte|support|moderador|oficial|recruta|jogador)[0-9]*$', false) $$;

-- Para o campo verde/vermelho do cadastro (funciona antes de ter conta): 'ok', 'taken' ou 'invalid'.
create or replace function public.nick_check(p_nick text) returns text language sql stable security definer set search_path = public as $$
  select case when not nick_valid(nick_clean(p_nick)) then 'invalid'
    when nick_reserved(p_nick) or exists(select 1 from profiles where nick_key = nick_norm(p_nick) and id is distinct from auth.uid()) then 'taken'
    else 'ok' end $$;

-- Primeira escolha é livre; depois disso o jogador troca uma única vez.
create or replace function public.nick_set(p_nick text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); v text := nick_clean(p_nick); p profiles;
begin
  if not nick_valid(v) then raise exception 'use de 2 a 12 letras ou números no apelido'; end if;
  insert into profiles(id) values(u) on conflict(id) do nothing;
  select * into p from profiles where id = u for update;
  if p.nick = v then return wallet(); end if;
  if p.nick is not null and p.nick_changes >= 1 then raise exception 'você já usou sua troca de apelido. Fale com o suporte.'; end if;
  if nick_reserved(v) then raise exception 'este apelido já está em uso'; end if;
  begin
    update profiles set nick = v, nick_changes = p.nick_changes + (p.nick is not null)::int where id = u;
  exception when unique_violation then raise exception 'este apelido já está em uso';
  end;
  return wallet();
end $$;

-- O login não sobrescreve mais o apelido: só preenche se a conta ainda não tem um e ele está livre
-- (o do aparelho ou o escolhido no cadastro). Se não der, nick volta nulo e o jogo pede outro.
create or replace function public.ensure_profile(p_nick text default null, p_color text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); s settings; v text;
begin
  select * into s from settings;
  insert into profiles(id,color) values(u,p_color)
    on conflict(id) do update set color = coalesce(excluded.color,profiles.color);
  foreach v in array array[nick_clean(p_nick), nick_clean((select raw_user_meta_data->>'nick' from auth.users where id = u))] loop
    if nick_valid(v) and not nick_reserved(v) then
      begin
        update profiles set nick = v where id = u and nick is null;
      exception when unique_violation then null;
      end;
    end if;
  end loop;
  if not s.real_money and s.signup_bonus > 0 then
    perform post_tx('bonus','signup:'||u,u,null,jsonb_build_array(
      jsonb_build_object('a','house:bonus','v',-s.signup_bonus), jsonb_build_object('a','wallet:'||u,'v',s.signup_bonus)));
  end if;
  return wallet();
end $$;

create or replace function public.wallet() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := uid_or_fail(); s settings; p profiles;
begin
  select * into s from settings; select * into p from profiles where id = u;
  return jsonb_build_object('balance', bal('wallet:'||u), 'promo', bal('promo:'||u), 'real_money', s.real_money, 'rake', s.rake,
    'daily_ready', s.daily_bonus > 0 and not s.real_money and (p.last_daily is null or p.last_daily < current_date),
    'daily_bonus', s.daily_bonus, 'min_stake', s.min_stake, 'max_stake', s.max_stake,
    'min_deposit', s.min_deposit, 'max_deposit', s.max_deposit,
    'nick', p.nick, 'nick_left', greatest(0, 1 - coalesce(p.nick_changes,0)), 'color', p.color);
end $$;

-- Nas apostas vale o apelido da conta, não o que o aparelho mandou.
create or replace function public.match_nick() returns trigger language plpgsql security definer set search_path = public as $$
begin new.nick := coalesce((select nick from profiles where id = new.user_id), new.nick); return new; end $$;
create trigger match_nick before insert on public.match_players for each row execute function public.match_nick();

-- Suporte: troca o apelido de um jogador pelo painel, sem gastar a troca dele.
create or replace function public.adm_nick_set(p_user uuid, p_nick text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v text := nick_clean(p_nick);
begin
  perform admin_guard('apelido', p_user::text, jsonb_build_object('antes', (select nick from profiles where id = p_user), 'novo', v));
  if not nick_valid(v) then raise exception 'use de 2 a 12 letras ou números no apelido'; end if;
  begin
    insert into profiles(id,nick) values(p_user,v) on conflict(id) do update set nick = excluded.nick;
  exception when unique_violation then raise exception 'este apelido já está em uso';
  end;
  return jsonb_build_object('nick', v);
end $$;

revoke all on function public.nick_norm(text), public.nick_clean(text), public.nick_valid(text), public.nick_reserved(text),
  public.nick_check(text), public.nick_set(text), public.match_nick(), public.adm_nick_set(uuid,text) from public, anon, authenticated;
grant execute on function public.nick_check(text) to anon, authenticated;
grant execute on function public.nick_set(text), public.adm_nick_set(uuid,text) to authenticated;
