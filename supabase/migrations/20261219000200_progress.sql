-- Fase 3 do plano de crescimento: ranking semanal, missões diárias, passe de temporada e skins.
-- Resultados vêm do celular do jogador (as partidas são P2P): por isso há limites de frequência e de valores.
-- Prêmios de missão e do passe grátis são moedas de jogo (promo:<usuário>), sem saque e sem aposta.

alter table public.profiles add column if not exists city text, add column if not exists skin text;
alter table public.items add column if not exists kind text not null default 'consumable';

insert into public.items(code,name,price,kind) values
  ('skin_camo','Pintura Camuflada',2.00,'skin'),
  ('skin_neon','Pintura Neon',2.00,'skin'),
  ('skin_gold','Pintura Ouro',3.00,'skin'),
  ('skin_recruit','Pintura Recrutador',999.00,'skin_locked')  -- só por convite (5 amigos)
on conflict (code) do nothing;

create table if not exists public.match_results(
  id bigserial primary key,
  user_id uuid not null references auth.users on delete cascade,
  at timestamptz not null default now(),
  day date not null default current_date,
  week date not null default date_trunc('week', now())::date,
  won boolean not null default false,
  kills int not null default 0, deaths int not null default 0, shots int not null default 0, hits int not null default 0,
  sniper_kills int not null default 0,
  mode text, world text, players int, room text,
  pts int not null default 0
);
create index if not exists match_results_week on public.match_results(week, user_id);
create index if not exists match_results_day on public.match_results(user_id, day);
alter table public.match_results enable row level security;

create table if not exists public.daily_events(
  user_id uuid not null references auth.users on delete cascade, day date not null default current_date,
  shares int not null default 0, primary key(user_id, day));
alter table public.daily_events enable row level security;

create table if not exists public.mission_claims(
  user_id uuid not null references auth.users on delete cascade, day date not null, mission text not null,
  at timestamptz not null default now(), primary key(user_id, day, mission));
alter table public.mission_claims enable row level security;

create table if not exists public.seasons(
  id int primary key, name text not null, starts date not null, ends date not null,
  premium_price numeric(18,2) not null default 5, xp_per_level int not null default 150, levels int not null default 30);
insert into public.seasons(id,name,starts,ends) values (1,'Temporada 1', current_date, current_date + 42) on conflict (id) do nothing;
alter table public.seasons enable row level security;
drop policy if exists seasons_read on public.seasons;
create policy seasons_read on public.seasons for select using (true);

create table if not exists public.pass_owners(
  user_id uuid not null references auth.users on delete cascade, season int not null references public.seasons,
  at timestamptz not null default now(), primary key(user_id, season));
create table if not exists public.pass_claims(
  user_id uuid not null references auth.users on delete cascade, season int not null, level int not null, track text not null check (track in ('free','premium')),
  at timestamptz not null default now(), primary key(user_id, season, level, track));
create table if not exists public.inventory(
  user_id uuid not null references auth.users on delete cascade, item text not null references public.items,
  at timestamptz not null default now(), primary key(user_id, item));
alter table public.pass_owners enable row level security;
alter table public.pass_claims enable row level security;
alter table public.inventory enable row level security;

-- ---------------------------------------------------------------- partidas
create or replace function public.cur_season() returns public.seasons language sql stable security definer set search_path = public as $$
  select * from seasons where current_date between starts and ends order by id desc limit 1 $$;

create or replace function public.season_xp(p_user uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(m.pts),0)::int from match_results m, cur_season() s
  where m.user_id = p_user and s.id is not null and m.day between s.starts and s.ends $$;

-- Fim de cada partida online (ou rodada da melhor de 3). Pontos: 5 por jogar, 30 por vitória, 10 por abate.
create or replace function public.report_result(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); k int; pts int; last timestamptz; today int; c text;
begin
  select max(at) into last from match_results where user_id = u;
  if last is not null and last > now() - interval '45 seconds' then return jsonb_build_object('ok',false,'why','muito rápido'); end if;
  select count(*) into today from match_results where user_id = u and day = current_date;
  if today >= 60 then return jsonb_build_object('ok',false,'why','limite do dia'); end if;
  k := least(greatest(coalesce((p->>'kills')::int,0),0),20);
  pts := 5 + case when coalesce((p->>'won')::boolean,false) then 30 else 0 end + k * 10;
  insert into match_results(user_id,won,kills,deaths,shots,hits,sniper_kills,mode,world,players,room,pts) values(u,
    coalesce((p->>'won')::boolean,false), k,
    least(greatest(coalesce((p->>'deaths')::int,0),0),20), least(greatest(coalesce((p->>'shots')::int,0),0),5000),
    least(greatest(coalesce((p->>'hits')::int,0),0),5000), least(greatest(coalesce((p->>'sniper_kills')::int,0),0),k),
    left(p->>'mode',10), left(p->>'world',10), least(greatest(coalesce((p->>'players')::int,2),2),10), left(p->>'room',8), pts);
  c := nullif(left(trim(coalesce(p->>'city','')),40),'');
  if c is not null then update profiles set city = c where id = u; end if;
  return jsonb_build_object('ok',true,'pts',pts,'xp',season_xp(u));
end $$;

-- Ranking da semana. p_scope: 'br' (todos) ou 'city' (a cidade do jogador).
create or replace function public.leaderboard(p_scope text default 'br', p_limit int default 50) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid(); mycity text; rows jsonb; mine jsonb;
begin
  select city into mycity from profiles where id = u;
  with t as (
    select m.user_id, sum(m.pts)::int pts, count(*) filter (where m.won)::int wins, sum(m.kills)::int kills
    from match_results m join profiles pr on pr.id = m.user_id
    where m.week = date_trunc('week', now())::date
      and (p_scope <> 'city' or (mycity is not null and lower(pr.city) = lower(mycity)))
    group by m.user_id),
  r as (select t.*, rank() over (order by pts desc, wins desc, kills desc)::int pos from t)
  select coalesce(jsonb_agg(jsonb_build_object('pos',r.pos,'nick',coalesce(pr.nick,'Jogador'),'color',pr.color,'city',pr.city,'pts',r.pts,'wins',r.wins,'kills',r.kills,'me',r.user_id = u) order by r.pos)
           filter (where r.pos <= least(greatest(p_limit,1),100)), '[]'),
         (array_agg(jsonb_build_object('pos',r.pos,'pts',r.pts,'wins',r.wins,'kills',r.kills)) filter (where r.user_id = u))[1]
    into rows, mine
  from r join profiles pr on pr.id = r.user_id;
  return jsonb_build_object('scope',p_scope,'city',mycity,'week',date_trunc('week', now())::date,'rows',rows,'me',mine);
end $$;

-- ---------------------------------------------------------------- missões diárias
-- Catálogo fixo; 3 por dia, sorteadas pela data (iguais para todos).
create or replace function public.mission_defs() returns jsonb language sql immutable as $$
  select '[{"id":"win2","txt":"Vença 2 partidas","goal":2,"reward":15},
           {"id":"play3","txt":"Jogue 3 partidas online","goal":3,"reward":10},
           {"id":"kill8","txt":"Derrube 8 adversários","goal":8,"reward":15},
           {"id":"snipe2","txt":"Derrube 2 com o rifle","goal":2,"reward":20},
           {"id":"share1","txt":"Compartilhe um clipe","goal":1,"reward":10},
           {"id":"win1","txt":"Vença 1 partida","goal":1,"reward":10}]'::jsonb $$;

create or replace function public.missions_today() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := uid_or_fail(); d jsonb := mission_defs(); n int := jsonb_array_length(d); seed int := (current_date - date '2026-01-01');
  n_win int; n_play int; n_kill int; n_snipe int; n_share int; out jsonb := '[]'; i int; m jsonb; prog int; pick int[] := '{}'; j int;
begin
  select count(*) filter (where mr.won), count(*), coalesce(sum(mr.kills),0), coalesce(sum(mr.sniper_kills),0)
    into n_win, n_play, n_kill, n_snipe from match_results mr where mr.user_id = u and mr.day = current_date;
  select coalesce((select de.shares from daily_events de where de.user_id = u and de.day = current_date),0) into n_share;
  for i in 0..2 loop
    j := (seed * 7 + i * 3) % n; while j = any(pick) loop j := (j + 1) % n; end loop; pick := pick || j;
    m := d->j;
    prog := case m->>'id' when 'win2' then n_win when 'win1' then n_win when 'play3' then n_play when 'kill8' then n_kill
              when 'snipe2' then n_snipe when 'share1' then n_share else 0 end;
    out := out || jsonb_build_array(m || jsonb_build_object('prog', least(prog, (m->>'goal')::int),
      'claimed', exists(select 1 from mission_claims c where c.user_id = u and c.day = current_date and c.mission = m->>'id')));
  end loop;
  return out;
end $$;

create or replace function public.mission_claim(p_id text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); m jsonb;
begin
  select x into m from jsonb_array_elements(missions_today()) x where x->>'id' = p_id;
  if m is null then raise exception 'missão não é de hoje'; end if;
  if (m->>'claimed')::boolean then raise exception 'prêmio já recebido'; end if;
  if (m->>'prog')::int < (m->>'goal')::int then raise exception 'missão ainda não completa'; end if;
  insert into mission_claims(user_id,day,mission) values(u,current_date,p_id);
  perform post_tx('promo','mission:'||u||':'||current_date||':'||p_id, u, null, jsonb_build_array(
    jsonb_build_object('a','house:promo','v',-(m->>'reward')::numeric), jsonb_build_object('a','promo:'||u,'v',(m->>'reward')::numeric)),
    jsonb_build_object('why','missão','mission',p_id));
  return jsonb_build_object('ok',true,'promo',bal('promo:'||u));
end $$;

create or replace function public.clip_shared() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail();
begin
  insert into daily_events(user_id,day,shares) values(u,current_date,1)
    on conflict (user_id,day) do update set shares = least(daily_events.shares + 1, 20);
  return jsonb_build_object('ok',true);
end $$;

-- ---------------------------------------------------------------- passe de temporada
-- Grátis: 5 moedas de jogo por nível (20 nos múltiplos de 5).
-- Premium: 10 moedas de jogo por nível; skins nos níveis 10 (camuflado), 20 (neon) e 30 (ouro).
create or replace function public.pass_reward(p_level int, p_track text) returns jsonb language sql immutable as $$
  select case
    when p_track = 'free' then jsonb_build_object('promo', case when p_level % 5 = 0 then 20 else 5 end)
    when p_level = 10 then jsonb_build_object('skin','skin_camo')
    when p_level = 20 then jsonb_build_object('skin','skin_neon')
    when p_level = 30 then jsonb_build_object('skin','skin_gold')
    else jsonb_build_object('promo',10) end $$;

create or replace function public.pass_info() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := uid_or_fail(); s seasons := cur_season(); xp int; lvl int; lv jsonb := '[]'; i int;
begin
  if s.id is null then return jsonb_build_object('season',null); end if;
  xp := season_xp(u); lvl := least(s.levels, xp / s.xp_per_level);
  for i in 1..s.levels loop
    lv := lv || jsonb_build_array(jsonb_build_object('level',i,'free',pass_reward(i,'free'),'premium',pass_reward(i,'premium'),
      'free_claimed', exists(select 1 from pass_claims c where c.user_id=u and c.season=s.id and c.level=i and c.track='free'),
      'premium_claimed', exists(select 1 from pass_claims c where c.user_id=u and c.season=s.id and c.level=i and c.track='premium')));
  end loop;
  return jsonb_build_object('season',s.id,'name',s.name,'ends',s.ends,'price',s.premium_price,'xp',xp,'per',s.xp_per_level,'level',lvl,'max',s.levels,
    'premium', exists(select 1 from pass_owners o where o.user_id=u and o.season=s.id),'levels',lv);
end $$;

create or replace function public.pass_buy() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); s seasons := cur_season();
begin
  if s.id is null then raise exception 'sem temporada ativa'; end if;
  if exists(select 1 from pass_owners where user_id=u and season=s.id) then raise exception 'você já tem o passe'; end if;
  perform post_tx('buy','pass:'||u||':'||s.id,u,null,jsonb_build_array(
    jsonb_build_object('a','wallet:'||u,'v',-s.premium_price), jsonb_build_object('a','house:shop','v',s.premium_price)),
    jsonb_build_object('item','pass','season',s.id));
  insert into pass_owners(user_id,season) values(u,s.id);
  return pass_info();
end $$;

create or replace function public.pass_claim(p_level int, p_track text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); s seasons := cur_season(); r jsonb;
begin
  if s.id is null then raise exception 'sem temporada ativa'; end if;
  if p_track not in ('free','premium') or p_level < 1 or p_level > s.levels then raise exception 'nível inválido'; end if;
  if least(s.levels, season_xp(u) / s.xp_per_level) < p_level then raise exception 'nível ainda não alcançado'; end if;
  if p_track = 'premium' and not exists(select 1 from pass_owners where user_id=u and season=s.id) then raise exception 'precisa do passe premium'; end if;
  insert into pass_claims(user_id,season,level,track) values(u,s.id,p_level,p_track);
  r := pass_reward(p_level,p_track);
  if r ? 'promo' then
    perform post_tx('promo','pass:'||u||':'||s.id||':'||p_level||':'||p_track, u, null, jsonb_build_array(
      jsonb_build_object('a','house:promo','v',-(r->>'promo')::numeric), jsonb_build_object('a','promo:'||u,'v',(r->>'promo')::numeric)),
      jsonb_build_object('why','passe','level',p_level));
  else insert into inventory(user_id,item) values(u,r->>'skin') on conflict do nothing; end if;
  return pass_info();
end $$;

-- ---------------------------------------------------------------- skins
create or replace function public.skins_info() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := uid_or_fail();
begin
  return jsonb_build_object('equipped',(select skin from profiles where id=u),'items',coalesce((select jsonb_agg(jsonb_build_object('code',i.code,'name',i.name,'price',i.price,
    'buyable',i.kind = 'skin' and i.active,'owned',exists(select 1 from inventory v where v.user_id=u and v.item=i.code)) order by i.price, i.code)
    from items i where i.kind in ('skin','skin_locked')),'[]'));
end $$;

-- Compra com moedas de jogo primeiro e o resto da carteira.
create or replace function public.skin_buy(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); it items; fp numeric; fw numeric;
begin
  select * into it from items where code = p_code and kind = 'skin' and active;
  if it is null then raise exception 'skin indisponível'; end if;
  if exists(select 1 from inventory where user_id=u and item=p_code) then raise exception 'você já tem essa skin'; end if;
  fp := least(greatest(bal('promo:'||u),0), it.price); fw := it.price - fp;
  perform post_tx('buy','skin:'||u||':'||p_code,u,null,jsonb_build_array(
    jsonb_build_object('a','promo:'||u,'v',-fp), jsonb_build_object('a','wallet:'||u,'v',-fw), jsonb_build_object('a','house:shop','v',it.price)),
    jsonb_build_object('item',it.code,'name',it.name,'promo',fp));
  insert into inventory(user_id,item) values(u,p_code);
  update profiles set skin = p_code where id = u;
  return skins_info();
end $$;

create or replace function public.skin_equip(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail();
begin
  if p_code is not null and not exists(select 1 from inventory where user_id=u and item=p_code) then raise exception 'skin não é sua'; end if;
  update profiles set skin = p_code where id = u;
  return skins_info();
end $$;

-- Convite: 5 amigos premiados liberam a skin Recrutador.
create or replace function public.ref_progress() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := uid_or_fail(); rf referrals; s settings; n int;
begin
  select * into s from settings;
  select * into rf from referrals where referred = u and rewarded_at is null for update;
  if rf.referred is null or s.ref_reward <= 0 then return jsonb_build_object('rewarded',false); end if;
  update referrals set rewarded_at = now() where referred = u;
  perform post_tx('promo','ref:'||u, u, null, jsonb_build_array(
    jsonb_build_object('a','house:promo','v',-s.ref_reward), jsonb_build_object('a','promo:'||u,'v',s.ref_reward)),
    jsonb_build_object('why','convite','from',rf.referrer));
  select count(*) into n from referrals where referrer = rf.referrer and rewarded_at is not null and referred <> u;
  if n < s.ref_max then
    perform post_tx('promo','ref:'||u||':by', rf.referrer, null, jsonb_build_array(
      jsonb_build_object('a','house:promo','v',-s.ref_reward), jsonb_build_object('a','promo:'||rf.referrer,'v',s.ref_reward)),
      jsonb_build_object('why','convite','friend',u));
  end if;
  if n + 1 >= 5 then insert into inventory(user_id,item) values(rf.referrer,'skin_recruit') on conflict do nothing; end if;
  return jsonb_build_object('rewarded',true,'amount',s.ref_reward,'promo',bal('promo:'||u));
end $$;

revoke all on function public.report_result(jsonb), public.leaderboard(text,int), public.missions_today(), public.mission_claim(text), public.clip_shared(),
  public.pass_info(), public.pass_buy(), public.pass_claim(int,text), public.skins_info(), public.skin_buy(text), public.skin_equip(text),
  public.season_xp(uuid), public.cur_season() from public, anon;
grant execute on function public.report_result(jsonb), public.leaderboard(text,int), public.missions_today(), public.mission_claim(text), public.clip_shared(),
  public.pass_info(), public.pass_buy(), public.pass_claim(int,text), public.skins_info(), public.skin_buy(text), public.skin_equip(text) to authenticated;
revoke all on function public.season_xp(uuid), public.cur_season() from authenticated;
