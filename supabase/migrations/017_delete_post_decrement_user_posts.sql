-- Keep public.users.posts in sync when an author deletes one of their posts.

create or replace function public.decrement_user_posts_on_post()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.users
  set posts = greatest(posts - 1, 0), updated_at = now()
  where id = old.user_id;
  return old;
end;
$$;

do $$
begin
  if exists (
    select 1
    from pg_trigger
    where tgname = 'on_post_delete_decrement_user_posts'
      and tgrelid = 'public.posts'::regclass
      and not tgisinternal
  ) then
    drop trigger on_post_delete_decrement_user_posts on public.posts;
  end if;
end
$$;

create trigger on_post_delete_decrement_user_posts
  after delete on public.posts
  for each row
  execute function public.decrement_user_posts_on_post();
