-- Composite index for stable feed ordering and cursor pagination.
-- Matches ORDER BY created_at desc, id desc.
create index if not exists posts_created_at_id_desc
  on public.posts (created_at desc, id desc);

