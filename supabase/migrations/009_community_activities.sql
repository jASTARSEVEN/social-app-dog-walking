-- Community activities / events (Find → Post → Activity form).

create table if not exists public.community_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  title text not null default '',
  activity_type text,
  description text,
  activity_date text,
  activity_time text,
  location_text text not null default '',
  latitude double precision,
  longitude double precision,
  max_participants int,
  pet_requirements text,
  image_url text,
  is_public boolean not null default true,
  status text not null default 'published' check (status in ('draft', 'published')),
  current_participants int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists community_activities_published_created
  on public.community_activities (created_at desc)
  where status = 'published';

create index if not exists community_activities_user_id
  on public.community_activities (user_id);

alter table public.community_activities enable row level security;

-- Organizers see their own rows (drafts, private published). Others only see published + public.
create policy "Authenticated users can read visible community activities"
  on public.community_activities
  for select
  to authenticated
  using (
    auth.uid() = user_id
    or (status = 'published' and is_public = true)
  );

create policy "Users can insert own community activities"
  on public.community_activities
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update own community activities"
  on public.community_activities
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own community activities"
  on public.community_activities
  for delete
  to authenticated
  using (auth.uid() = user_id);
