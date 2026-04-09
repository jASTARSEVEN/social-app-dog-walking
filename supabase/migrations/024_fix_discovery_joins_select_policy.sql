-- Fix infinite recursion in discovery_joins RLS.
-- The prior select policy queried discovery_joins inside its own USING clause,
-- which can trigger "infinite recursion detected in policy".

drop policy if exists "discovery_joins_select_participants"
  on public.discovery_joins;

-- Non-recursive read access:
-- - users can read their own join rows
-- - activity organizers can read join rows for their own activities
create policy "discovery_joins_select_participants"
  on public.discovery_joins
  for select
  to authenticated
  using (
    auth.uid() = user_id
    or exists (
      select 1
      from public.community_activities ca
      where ca.id = discovery_joins.activity_id
        and ca.user_id = auth.uid()
    )
  );
