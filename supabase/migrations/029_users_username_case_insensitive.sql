-- Enforce case-insensitive uniqueness for usernames + basic format validation.
-- App code normalizes to lowercase; these constraints protect the database.

-- Replace the non-unique lookup index with a unique one.
drop index if exists public.users_username_lower;

create unique index if not exists users_username_lower
  on public.users (lower(username));

-- Allow only lowercase letters, digits, underscores (3–20 chars).
alter table public.users
  drop constraint if exists users_username_format;

alter table public.users
  add constraint users_username_format
  check (username ~ '^[a-z0-9_]{3,20}$')
  not valid;

