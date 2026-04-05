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

drop trigger if exists on_post_delete_decrement_user_posts on public.posts;

create trigger on_post_delete_decrement_user_posts
  after delete on public.posts
  for each row
  execute function public.decrement_user_posts_on_post();
