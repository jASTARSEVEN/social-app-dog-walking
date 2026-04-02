-- Store comments as JSON text: [{ "id", "user_id", "username", "body", "created_at" }, ...]
-- RLS only allows authors to update posts; use a definer RPC so any signed-in user can comment.

alter table public.posts
  alter column comments drop default;

alter table public.posts
  alter column comments type text using '[]'::text;

alter table public.posts
  alter column comments set default '[]'::text;

alter table public.posts
  alter column comments set not null;

create or replace function public.append_post_comment(p_post_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  raw_comments text;
  v_arr jsonb;
  v_username text;
  v_uid uuid;
  updated int;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  v_uid := auth.uid();

  if p_body is null or length(trim(p_body)) = 0 then
    raise exception 'empty comment';
  end if;

  select username into v_username
  from public.users
  where id = v_uid;

  if v_username is null then
    v_username := 'user';
  end if;

  select comments into raw_comments
  from public.posts
  where id = p_post_id;

  if not found then
    raise exception 'post not found';
  end if;

  begin
    v_arr := coalesce(nullif(trim(raw_comments), ''), '[]')::jsonb;
  exception
    when others then
      v_arr := '[]'::jsonb;
  end;

  if jsonb_typeof(v_arr) is distinct from 'array' then
    v_arr := '[]'::jsonb;
  end if;

  v_arr := v_arr || jsonb_build_array(
    jsonb_build_object(
      'id', gen_random_uuid()::text,
      'user_id', v_uid::text,
      'username', v_username,
      'body', trim(p_body),
      'created_at', now()
    )
  );

  update public.posts
  set comments = v_arr::text
  where id = p_post_id;

  get diagnostics updated = row_count;
  if updated = 0 then
    raise exception 'post not found';
  end if;
end;
$$;

revoke all on function public.append_post_comment(uuid, text) from public;
grant execute on function public.append_post_comment(uuid, text) to authenticated;
