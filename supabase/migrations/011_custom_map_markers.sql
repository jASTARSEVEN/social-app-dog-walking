-- Community/personal pinned map markers (GPS places).

create table if not exists public.custom_map_markers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,

  client_id text not null,
  marker_type text not null default 'park',

  name text not null default '',
  lat double precision not null,
  lng double precision not null,
  rating int not null default 0,
  reviews int not null default 0,
  distance text not null default 'New',
  description text not null default '',
  facilities jsonb not null default '[]'::jsonb,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint custom_map_markers_client_id_per_user unique (client_id, user_id)
);

create index if not exists custom_map_markers_type_created
  on public.custom_map_markers (marker_type, created_at desc);

alter table public.custom_map_markers enable row level security;

-- Show markers to all authenticated users (prototype community map).
create policy "Authenticated users can read custom map markers"
  on public.custom_map_markers
  for select
  to authenticated
  using (true);

create policy "Users can insert own custom map markers"
  on public.custom_map_markers
  for insert
  to authenticated
  with check (auth.uid() = user_id);

