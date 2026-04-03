-- GPS-derived walk history + points (from Walking Tracker).

create table if not exists public.walks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  client_id text not null,

  started_at timestamptz not null,
  ended_at timestamptz not null,

  distance_meters double precision not null default 0,
  duration_seconds int not null default 0,
  calories int not null default 0,
  points_earned int,

  -- Route points from GPS tracking (JSON array of Coordinate objects).
  route jsonb not null default '[]'::jsonb,

  -- Optional future fields (kept nullable for prototype compatibility).
  notes text,
  photos jsonb,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint walks_client_id_per_user unique (client_id, user_id)
);

create index if not exists walks_user_id_ended_desc
  on public.walks (user_id, ended_at desc);

alter table public.walks enable row level security;

-- Users can only see their own walks.
create policy "Users can read own walks"
  on public.walks
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert own walks"
  on public.walks
  for insert
  to authenticated
  with check (auth.uid() = user_id);

