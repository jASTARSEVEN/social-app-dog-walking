-- Soft-delete accounts: keep the row, mark as removed from the product.

alter table public.users
  add column if not exists deleted boolean not null default false;

-- Hide deleted profiles from discovery while still allowing the owner to read their row
-- until the session is cleared (e.g. after account deletion flow).
drop policy if exists "Authenticated users can read all profiles" on public.users;

create policy "Authenticated users can read all profiles"
  on public.users
  for select
  to authenticated
  using (coalesce(deleted, false) = false or auth.uid() = id);
