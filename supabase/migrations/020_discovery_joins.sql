-- Joins on published buddy/group discovery posts (Find tab → Join).
-- Used to build contact lists in Chat and keep joins in sync across devices.

create table if not exists public.discovery_joins (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.community_activities (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (activity_id, user_id)
);

create index if not exists discovery_joins_user_id_idx
  on public.discovery_joins (user_id);

create index if not exists discovery_joins_activity_id_idx
  on public.discovery_joins (activity_id);

alter table public.discovery_joins enable row level security;

-- Read: joiner, organizer of the activity, or anyone else who joined the same activity.
create policy "discovery_joins_select_participants"
  on public.discovery_joins
  for select
  to authenticated
  using (
    auth.uid() = user_id
    or exists (
      select 1
      from public.community_activities ca
      where ca.id = activity_id
        and ca.user_id = auth.uid()
    )
    or exists (
      select 1
      from public.discovery_joins dj
      where dj.activity_id = discovery_joins.activity_id
        and dj.user_id = auth.uid()
    )
  );

create policy "discovery_joins_insert_self"
  on public.discovery_joins
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "discovery_joins_delete_self"
  on public.discovery_joins
  for delete
  to authenticated
  using (auth.uid() = user_id);
