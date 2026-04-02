-- Reject like adjustments when the caller is the post author (liker id must differ from author id).

create or replace function public.adjust_post_likes(target_id uuid, delta int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  author_id uuid;
  updated int;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  if delta is distinct from 1 and delta is distinct from -1 then
    raise exception 'invalid delta';
  end if;

  select p.user_id into author_id
  from public.posts p
  where p.id = target_id;

  if author_id is null then
    raise exception 'post not found';
  end if;

  if author_id = auth.uid() then
    raise exception 'You cannot like your own post.';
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
