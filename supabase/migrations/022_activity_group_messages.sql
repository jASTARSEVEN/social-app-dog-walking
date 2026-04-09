-- Group chat for Find → Activities (join walk). One thread per community activity.

create table if not exists public.activity_group_messages (
  id uuid primary key default gen_random_uuid(),
  client_id text not null unique,
  activity_id uuid not null references public.community_activities (id) on delete cascade,
  sender_user_id uuid not null references public.users (id) on delete cascade,
  sender_username text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists activity_group_messages_activity_created
  on public.activity_group_messages (activity_id, created_at desc);

create index if not exists activity_group_messages_sender
  on public.activity_group_messages (sender_user_id);

alter table public.activity_group_messages enable row level security;

-- Participant: activity organizer or row in discovery_joins for that activity.
create policy "activity_group_messages_select_participants"
  on public.activity_group_messages
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.community_activities ca
      where ca.id = activity_id
        and ca.status = 'published'
        and (
          ca.user_id = auth.uid()
          or exists (
            select 1
            from public.discovery_joins dj
            where dj.activity_id = ca.id
              and dj.user_id = auth.uid()
          )
        )
    )
  );

create policy "activity_group_messages_insert_participants"
  on public.activity_group_messages
  for insert
  to authenticated
  with check (
    auth.uid() = sender_user_id
    and exists (
      select 1
      from public.community_activities ca
      where ca.id = activity_id
        and ca.status = 'published'
        and (
          ca.user_id = auth.uid()
          or exists (
            select 1
            from public.discovery_joins dj
            where dj.activity_id = ca.id
              and dj.user_id = auth.uid()
          )
        )
      )
  );

create policy "activity_group_messages_delete_own"
  on public.activity_group_messages
  for delete
  to authenticated
  using (auth.uid() = sender_user_id);
