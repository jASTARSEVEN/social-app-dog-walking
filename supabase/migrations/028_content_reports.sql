-- User-generated content safety: reports for moderator review (Guideline 1.2).

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_user_id uuid not null references public.users (id) on delete cascade,
  reported_username text,
  target_kind text not null,
  target_id text,
  body_snapshot text,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists content_reports_created_at_idx
  on public.content_reports (created_at desc);

create index if not exists content_reports_reporter_idx
  on public.content_reports (reporter_user_id, created_at desc);

alter table public.content_reports enable row level security;

create policy "Signed-in users can submit their own reports"
  on public.content_reports
  for insert
  to authenticated
  with check (auth.uid() = reporter_user_id);
