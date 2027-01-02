-- Cria a conta técnica do programa da fila. Troque HASH_BCRYPT pelo hash da senha (nunca a senha) antes de rodar. O endereço não existe de propósito: ninguém recupera a senha por e-mail.
begin;
do $$ declare u uuid := gen_random_uuid(); e text := 'fila-roupas@servidor.invalid'; begin
  if exists(select 1 from auth.users where email = e) then raise exception 'a conta já existe'; end if;
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new)
    values('00000000-0000-0000-0000-000000000000',u,'authenticated','authenticated',e,'HASH_BCRYPT',now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','');
  insert into auth.identities(id,user_id,provider_id,provider,identity_data,created_at,updated_at) values(gen_random_uuid(),u,u::text,'email',jsonb_build_object('sub',u,'email',e,'email_verified',true),now(),now());
  insert into public.criador_servidor(user_id) values(u);
end $$;
commit;
