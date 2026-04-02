-- Allow any signed-in user to bump post.likes (RLS only permits authors to update rows directly).

create or replace function public.adjust_post_likes(target_id uuid, delta int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  updated int;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  if delta is distinct from 1 and delta is distinct from -1 then
    raise exception 'invalid delta';
  end if;

  update public.posts
  set likes = greatest(0, coalesce(likes, 0) + delta)
  where id = target_id;

  get diagnostics updated = row_count;
  if updated = 0 then
    raise exception 'post not found';
  end if;
end;
$$;

revoke all on function public.adjust_post_likes(uuid, int) from public;
grant execute on function public.adjust_post_likes(uuid, int) to authenticated;
