-- Acesso limitado para o programa que cria os avatares (tools/avatar/servidor). Em vez da chave mestra do banco (service_role), ele entra com uma conta técnica comum,
-- que só alcança a fila do avatar (avatar_fila) e os dois depósitos de arquivos dela. Sem a conta cadastrada em avatar_servidor, nada aqui abre. Mesmo desenho da fila das roupas. Desfazer: tools/avatar/desfazer_nh_avatar_fila.sql
begin;
create table public.avatar_servidor(user_id uuid primary key references auth.users on delete cascade, created_at timestamptz not null default now());
alter table public.avatar_servidor enable row level security; revoke all on public.avatar_servidor from public, anon, authenticated;

create function public.avatar_e_servidor() returns boolean language sql stable security definer set search_path = public, pg_temp as $$ select auth.uid() is not null and exists(select 1 from avatar_servidor where user_id = auth.uid()) $$;
create function public.avatar_fila(p_f text, p jsonb default '{}') returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not avatar_e_servidor() then raise exception 'acesso negado' using errcode = '42501'; end if;
  case p_f
    when 'avatar_claim' then return avatar_claim();
    when 'avatar_step' then return to_jsonb(avatar_step((p->>'p_id')::uuid,(p->>'p_lease')::uuid,p->>'p_status',coalesce(p->'p_data','{}')));
    when 'avatar_ready' then return to_jsonb(avatar_ready((p->>'p_id')::uuid,(p->>'p_lease')::uuid,p->'p_files',p->'p_report'));
    when 'avatar_fail' then return to_jsonb(avatar_fail((p->>'p_id')::uuid,(p->>'p_lease')::uuid,p->>'p_code',(p->>'p_final')::boolean,(p->>'p_wait')::numeric::int));
    when 'avatar_trash_list' then return avatar_trash_list();
    when 'avatar_trash_done' then perform avatar_trash_done(array(select x::bigint from jsonb_array_elements_text(coalesce(p->'p_ids','[]')) x)); return 'null';
    else raise exception 'função desconhecida'; end case;
end $$;
revoke all on function public.avatar_e_servidor(), public.avatar_fila(text,jsonb) from public, anon, authenticated;
grant execute on function public.avatar_e_servidor(), public.avatar_fila(text,jsonb) to authenticated;

create policy avatar_servidor_arquivos on storage.objects for all to authenticated using (bucket_id in ('avatar-fotos','avatar-modelos') and (select public.avatar_e_servidor())) with check (bucket_id = 'avatar-modelos' and (select public.avatar_e_servidor()));
commit;
