-- Tracks swipe-right "likes" on buddy discovery posts (1:1 chat entry points only).

create table if not exists public.discovery_buddy_likes (
  id uuid primary key default gen_random_uuid(),
  liker_user_id uuid not null references public.users (id) on delete cascade,
  buddy_post_id uuid not null references public.community_activities (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (liker_user_id, buddy_post_id)
);

create index if not exists discovery_buddy_likes_liker_idx
  on public.discovery_buddy_likes (liker_user_id);

create index if not exists discovery_buddy_likes_post_idx
  on public.discovery_buddy_likes (buddy_post_id);

alter table public.discovery_buddy_likes enable row level security;

create policy "discovery_buddy_likes_select_own"
  on public.discovery_buddy_likes
  for select
  to authenticated
  using (auth.uid() = liker_user_id);

create policy "discovery_buddy_likes_insert_own"
  on public.discovery_buddy_likes
  for insert
  to authenticated
  with check (auth.uid() = liker_user_id);
