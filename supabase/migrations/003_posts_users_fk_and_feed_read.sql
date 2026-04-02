-- Let PostgREST embed author rows when selecting posts (FK target must be public.users).
-- Also allow signed-in users to read other profiles so feed joins resolve.

alter table public.posts
  drop constraint if exists posts_user_id_fkey;

alter table public.posts
  add constraint posts_user_id_fkey
  foreign key (user_id) references public.users (id) on delete cascade;

create policy "Authenticated users can read all profiles"
  on public.users
  for select
  to authenticated
  using (true);
