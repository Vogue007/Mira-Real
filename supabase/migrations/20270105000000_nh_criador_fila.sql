-- Acesso limitado para o programa que veste as peças (tools/criador/servidor). Em vez da chave mestra do banco (service_role), ele entra com uma conta técnica comum,
-- que só alcança a fila das roupas (criador_fila) e os dois depósitos de arquivos dela. Sem a conta cadastrada em criador_servidor, nada aqui abre. Desfazer: tools/criador/desfazer_nh_criador_fila.sql
begin;
create table public.criador_servidor(user_id uuid primary key references auth.users on delete cascade, created_at timestamptz not null default now());
alter table public.criador_servidor enable row level security; revoke all on public.criador_servidor from public, anon, authenticated;

create function public.criador_e_servidor() returns boolean language sql stable security definer set search_path = public, pg_temp as $$ select auth.uid() is not null and exists(select 1 from criador_servidor where user_id = auth.uid()) $$;
create function public.criador_fila(p_f text, p jsonb default '{}') returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not criador_e_servidor() then raise exception 'acesso negado' using errcode = '42501'; end if;
  case p_f
    when 'criador_pega' then return criador_pega();
    when 'criador_passo' then return to_jsonb(criador_passo((p->>'p_id')::uuid,(p->>'p_lease')::uuid,p->>'p_status',coalesce(p->'p_data','{}')));
    when 'criador_pronto' then return to_jsonb(criador_pronto((p->>'p_id')::uuid,(p->>'p_lease')::uuid,p->'p_models',p->'p_fit'));
    when 'criador_falha' then return to_jsonb(criador_falha((p->>'p_id')::uuid,(p->>'p_lease')::uuid,p->>'p_code',(p->>'p_final')::boolean,(p->>'p_wait')::int));
    when 'criador_lixo' then return criador_lixo();
    when 'criador_lixo_feito' then perform criador_lixo_feito(array(select x::bigint from jsonb_array_elements_text(coalesce(p->'p_ids','[]')) x)); return 'null';
    else raise exception 'função desconhecida'; end case;
end $$;
revoke all on function public.criador_e_servidor(), public.criador_fila(text,jsonb) from public, anon, authenticated;
grant execute on function public.criador_e_servidor(), public.criador_fila(text,jsonb) to authenticated;

create policy criador_servidor_arquivos on storage.objects for all to authenticated using (bucket_id in ('criador-fotos','criador-pecas') and (select public.criador_e_servidor())) with check (bucket_id = 'criador-pecas' and (select public.criador_e_servidor()));
commit;
