-- Per-post bookmark flag; any signed-in user can toggle via RPC (RLS limits direct updates to authors).

alter table public.posts
  add column if not exists bookmark boolean not null default false;

create or replace function public.set_post_bookmark(p_post_id uuid, p_bookmarked boolean)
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

  if p_bookmarked is null then
    raise exception 'invalid bookmark value';
  end if;

  update public.posts
  set bookmark = p_bookmarked
  where id = p_post_id;

  get diagnostics updated = row_count;
  if updated = 0 then
    raise exception 'post not found';
  end if;
end;
$$;

revoke all on function public.set_post_bookmark(uuid, boolean) from public;
grant execute on function public.set_post_bookmark(uuid, boolean) to authenticated;
