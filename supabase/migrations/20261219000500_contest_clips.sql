-- Clipes enviados ao contestar uma aposta: pasta privada por jogador; só o admin assiste.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('contests', 'contests', false, 26214400, array['video/mp4','video/webm'])
on conflict (id) do nothing;

drop policy if exists contests_upload on storage.objects;
create policy contests_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'contests' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists contests_admin_read on storage.objects;
create policy contests_admin_read on storage.objects for select to authenticated
  using (bucket_id = 'contests' and public.is_admin());
