-- Feed posts authored by signed-in users.

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  caption text not null,
  image_url text not null default '',
  pet_name text not null default '',
  likes int not null default 0,
  comments int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists posts_user_id_created_at on public.posts (user_id, created_at desc);

alter table public.posts enable row level security;

create policy "Authenticated users can read posts"
  on public.posts
  for select
  to authenticated
  using (true);

create policy "Users can insert own posts"
  on public.posts
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update own posts"
  on public.posts
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own posts"
  on public.posts
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Keep public.users.posts in sync when a row is inserted.
create or replace function public.increment_user_posts_on_post()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.users
  set posts = posts + 1, updated_at = now()
  where id = new.user_id;
  return new;
end;
$$;

do $$
begin
  if exists (
    select 1
    from pg_trigger
    where tgname = 'on_post_insert_increment_user_posts'
      and tgrelid = 'public.posts'::regclass
      and not tgisinternal
  ) then
    drop trigger on_post_insert_increment_user_posts on public.posts;
  end if;
end
$$;

create trigger on_post_insert_increment_user_posts
  after insert on public.posts
  for each row
  execute function public.increment_user_posts_on_post();
