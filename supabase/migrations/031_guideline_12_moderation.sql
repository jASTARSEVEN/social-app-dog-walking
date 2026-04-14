-- Guideline 1.2 safety controls:
-- - terms acceptance tracking
-- - user blocking
-- - objectionable content reporting queue

alter table public.users
  add column if not exists terms_version text,
  add column if not exists terms_accepted_at timestamptz;

create table if not exists public.user_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_user_id uuid not null references public.users (id) on delete cascade,
  blocked_user_id uuid not null references public.users (id) on delete cascade,
  reason text,
  created_at timestamptz not null default now(),
  constraint user_blocks_no_self_block check (blocker_user_id <> blocked_user_id),
  constraint user_blocks_unique_pair unique (blocker_user_id, blocked_user_id)
);

create index if not exists user_blocks_blocker_idx
  on public.user_blocks (blocker_user_id, created_at desc);

create index if not exists user_blocks_blocked_idx
  on public.user_blocks (blocked_user_id, created_at desc);

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_user_id uuid not null references public.users (id) on delete cascade,
  reporter_username text not null default '',
  reported_user_id uuid references public.users (id) on delete set null,
  reported_username text not null default '',
  content_type text not null,
  content_id text,
  reason text not null,
  details text,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by_user_id uuid references public.users (id) on delete set null,
  action_note text,
  constraint content_reports_reason_not_blank check (length(trim(reason)) > 0),
  constraint content_reports_content_type_not_blank check (length(trim(content_type)) > 0),
  constraint content_reports_status_check check (status in ('open', 'in_review', 'actioned', 'dismissed'))
);

create index if not exists content_reports_status_created_idx
  on public.content_reports (status, created_at asc);

create index if not exists content_reports_reporter_idx
  on public.content_reports (reporter_user_id, created_at desc);

create index if not exists content_reports_reported_idx
  on public.content_reports (reported_user_id, created_at desc);

alter table public.user_blocks enable row level security;
alter table public.content_reports enable row level security;

drop policy if exists "Users can read own blocks" on public.user_blocks;
create policy "Users can read own blocks"
  on public.user_blocks
  for select
  to authenticated
  using (auth.uid() = blocker_user_id);

drop policy if exists "Users can insert own blocks" on public.user_blocks;
create policy "Users can insert own blocks"
  on public.user_blocks
  for insert
  to authenticated
  with check (auth.uid() = blocker_user_id);

drop policy if exists "Users can delete own blocks" on public.user_blocks;
create policy "Users can delete own blocks"
  on public.user_blocks
  for delete
  to authenticated
  using (auth.uid() = blocker_user_id);

drop policy if exists "Users can read own reports" on public.content_reports;
create policy "Users can read own reports"
  on public.content_reports
  for select
  to authenticated
  using (auth.uid() = reporter_user_id);

drop policy if exists "Users can insert own reports" on public.content_reports;
create policy "Users can insert own reports"
  on public.content_reports
  for insert
  to authenticated
  with check (auth.uid() = reporter_user_id);

drop policy if exists "Users can update own open reports" on public.content_reports;
create policy "Users can update own open reports"
  on public.content_reports
  for update
  to authenticated
  using (auth.uid() = reporter_user_id and status = 'open')
  with check (auth.uid() = reporter_user_id);
