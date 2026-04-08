-- Additional indexes to speed up global feed queries.
-- This complements the existing (user_id, created_at desc) index by optimizing
-- ORDER BY created_at for the home feed, which does not filter by user_id.

create index if not exists posts_created_at_desc
  on public.posts (created_at desc);

