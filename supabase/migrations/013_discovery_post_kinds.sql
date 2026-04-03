-- Treat discovery posts as a shared source for both one-on-one buddies and group activities.

alter table public.community_activities
  add column if not exists kind text not null default 'activity' check (kind in ('activity', 'buddy'));

alter table public.community_activities
  add column if not exists metadata jsonb not null default '{}'::jsonb;

create index if not exists community_activities_kind_status_created
  on public.community_activities (kind, status, created_at desc);
