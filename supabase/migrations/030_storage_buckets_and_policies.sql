-- Supabase Storage buckets + policies for user-uploaded images.
-- Buckets: `avatars` (profile/pet images) and `posts` (feed images).

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do update set public = excluded.public;

insert into storage.buckets (id, name, public)
values ('posts', 'posts', true)
on conflict (id) do update set public = excluded.public;

-- `storage.objects` is managed by Supabase Storage and already has RLS enabled
-- in hosted projects. Avoid altering table settings here to prevent owner errors.

-- Public read (bucket is public anyway, but keep explicit policy).
drop policy if exists "Public read avatars" on storage.objects;
create policy "Public read avatars"
  on storage.objects
  for select
  using (bucket_id = 'avatars');

drop policy if exists "Public read posts" on storage.objects;
create policy "Public read posts"
  on storage.objects
  for select
  using (bucket_id = 'posts');

-- Authenticated users can manage their own uploads.
drop policy if exists "Upload own avatars" on storage.objects;
create policy "Upload own avatars"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'avatars' and auth.uid() = owner);

drop policy if exists "Upload own posts" on storage.objects;
create policy "Upload own posts"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'posts' and auth.uid() = owner);

drop policy if exists "Update own avatars" on storage.objects;
create policy "Update own avatars"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'avatars' and auth.uid() = owner)
  with check (bucket_id = 'avatars' and auth.uid() = owner);

drop policy if exists "Update own posts" on storage.objects;
create policy "Update own posts"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'posts' and auth.uid() = owner)
  with check (bucket_id = 'posts' and auth.uid() = owner);

drop policy if exists "Delete own avatars" on storage.objects;
create policy "Delete own avatars"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'avatars' and auth.uid() = owner);

drop policy if exists "Delete own posts" on storage.objects;
create policy "Delete own posts"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'posts' and auth.uid() = owner);

