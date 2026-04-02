-- Run this in the Supabase SQL Editor (or via CLI) before using the app signup flow.
-- Credentials (email + bcrypt-hashed password) are stored only in auth.users by Supabase Auth.
-- This table holds profile fields for the app.

create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  username text not null unique,
  bio text not null default '',
  avatar text not null default '',
  posts int not null default 0,
  followers int not null default 0,
  following int not null default 0,
  pets jsonb not null default '[]'::jsonb,
  education jsonb,
  occupation jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists users_username_lower on public.users (lower(username));

alter table public.users enable row level security;

create policy "Users can insert own profile"
  on public.users
  for insert
  to authenticated
  with check (auth.uid() = id);

create policy "Users can read own row"
  on public.users
  for select
  to authenticated
  using (auth.uid() = id);

create policy "Users can update own profile"
  on public.users
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);
