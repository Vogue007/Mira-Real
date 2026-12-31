-- Skin equipada dos outros jogadores da mesma arena, para a pintura da arma aparecer para todos.
-- Só leitura, só para quem está na conta: recebe apelidos e devolve { apelido: código da skin }. Nada mais do perfil sai daqui.
create or replace function public.skins_of(p_nicks text[]) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_object_agg(nick, skin), '{}'::jsonb) from profiles
  where skin is not null and nick is not null and nick_key = any(array(select nick_norm(n) from unnest(p_nicks[1:100]) n)) $$;
revoke all on function public.skins_of(text[]) from public, anon;
grant execute on function public.skins_of(text[]) to authenticated;
