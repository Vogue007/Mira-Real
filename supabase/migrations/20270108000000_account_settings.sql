-- Configurações do jogador guardadas na conta: foto do perfil, botões, sensibilidade e números da tela inicial (partidas, vitórias, abates...).
-- Só o dono lê e grava, pelas funções abaixo. Os números são só enfeite do perfil (nível da tela inicial): não valem prêmio, ranking nem dinheiro.
create table if not exists public.account_settings(
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null default '{}',     -- ctl_t, ctl_p (botões) e sens_t, sens_p (sensibilidade): _t = celular, _p = computador
  stats jsonb not null default '{}',
  photo text,                            -- JPEG de 256 px em data URL
  op text,                               -- último envio somado: repetir o mesmo envio não soma de novo
  updated_at timestamptz not null default now()
);
alter table public.account_settings enable row level security; -- sem políticas de propósito
revoke all on public.account_settings from public, anon, authenticated;

create or replace function public.settings_get() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select data || jsonb_strip_nulls(jsonb_build_object('stats', stats, 'photo', photo, 'op', op)) from account_settings where user_id = u), '{}'::jsonb)
  from (select uid_or_fail() u) x $$;

-- p: só os campos que mudaram. add = quanto somar em cada número (nunca diminui), op = código do envio.
create or replace function public.settings_set(p jsonb) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); r account_settings; k text; n numeric;
begin
  if p is null or jsonb_typeof(p) <> 'object' or length(p::text) > 120000 then raise exception 'configuração inválida'; end if;
  insert into account_settings(user_id) values(u) on conflict do nothing;
  select * into r from account_settings where user_id = u for update;
  foreach k in array array['ctl_t','ctl_p','sens_t','sens_p'] loop
    if p ? k then
      if jsonb_typeof(p->k) <> 'object' or length((p->k)::text) > 8000 then raise exception 'configuração inválida'; end if;
      r.data := r.data || jsonb_build_object(k, p->k);
    end if;
  end loop;
  if p ? 'photo' then
    if coalesce(p->>'photo','') = '' then r.photo := '';  -- vazio = a pessoa tirou a foto (diferente de nunca ter tido)
    elsif length(p->>'photo') > 90000 or p->>'photo' !~ '^data:image/(jpeg|png);base64,[A-Za-z0-9+/]+=*$' then raise exception 'foto inválida';
    else r.photo := p->>'photo'; end if;
  end if;
  if p ? 'add' and coalesce(p->>'op','') ~ '^[a-z0-9]{6,40}$' and r.op is distinct from p->>'op' then
    foreach k in array array['games','wins','kills','deaths','shots','hits'] loop
      if jsonb_typeof(p->'add'->k) = 'number' then
        n := least(greatest(trunc((p->'add'->>k)::numeric), 0), 1000000);
        r.stats := r.stats || jsonb_build_object(k, least(coalesce((r.stats->>k)::numeric, 0) + n, 1000000000));
      end if;
    end loop;
    r.op := p->>'op';
  end if;
  update account_settings set data = r.data, stats = r.stats, photo = r.photo, op = r.op, updated_at = now() where user_id = u;
  return jsonb_build_object('stats', r.stats, 'op', r.op);
end $$;

revoke all on function public.settings_get(), public.settings_set(jsonb) from public, anon;
grant execute on function public.settings_get(), public.settings_set(jsonb) to authenticated;
