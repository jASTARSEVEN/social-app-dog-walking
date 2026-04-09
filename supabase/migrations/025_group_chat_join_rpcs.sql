-- Security-definer RPCs for discovery joins and group chat.
-- These bypass the recursive RLS path so the app can read/write group chat even
-- if the remote database is lagging the policy migration.

create or replace function public.fetch_my_discovery_joined_activities()
returns table (
  activity_id uuid,
  kind text,
  title text
)
language sql
security definer
set search_path = public
as $$
  select
    ca.id as activity_id,
    ca.kind,
    ca.title
  from public.discovery_joins dj
  join public.community_activities ca
    on ca.id = dj.activity_id
  where dj.user_id = auth.uid()
  order by dj.created_at desc;
$$;

grant execute on function public.fetch_my_discovery_joined_activities()
  to authenticated;

create or replace function public.fetch_activity_group_messages(
  p_activity_id uuid
)
returns table (
  id uuid,
  client_id text,
  activity_id uuid,
  sender_user_id uuid,
  sender_username text,
  body text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    return;
  end if;

  if not exists (
    select 1
    from public.community_activities ca
    where ca.id = p_activity_id
      and ca.status = 'published'
      and (
        ca.user_id = v_user_id
        or exists (
          select 1
          from public.discovery_joins dj
          where dj.activity_id = ca.id
            and dj.user_id = v_user_id
        )
      )
  ) then
    return;
  end if;

  return query
    select
      msg.id,
      msg.client_id,
      msg.activity_id,
      msg.sender_user_id,
      msg.sender_username,
      msg.body,
      msg.created_at
    from public.activity_group_messages msg
    where msg.activity_id = p_activity_id
    order by msg.created_at asc
    limit 400;
end;
$$;

grant execute on function public.fetch_activity_group_messages(uuid)
  to authenticated;

create or replace function public.insert_activity_group_message(
  p_client_id text,
  p_activity_id uuid,
  p_sender_username text,
  p_body text,
  p_created_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_username text;
begin
  if v_user_id is null then
    return false;
  end if;

  if p_client_id is null or btrim(p_client_id) = '' then
    return false;
  end if;

  if p_activity_id is null or btrim(p_body) = '' then
    return false;
  end if;

  if not exists (
    select 1
    from public.community_activities ca
    where ca.id = p_activity_id
      and ca.status = 'published'
      and (
        ca.user_id = v_user_id
        or exists (
          select 1
          from public.discovery_joins dj
          where dj.activity_id = ca.id
            and dj.user_id = v_user_id
        )
      )
  ) then
    return false;
  end if;

  select u.username
    into v_username
  from public.users u
  where u.id = v_user_id;

  insert into public.activity_group_messages (
    client_id,
    activity_id,
    sender_user_id,
    sender_username,
    body,
    created_at
  ) values (
    btrim(p_client_id),
    p_activity_id,
    v_user_id,
    coalesce(nullif(btrim(v_username), ''), nullif(btrim(p_sender_username), ''), 'user'),
    btrim(p_body),
    coalesce(p_created_at, now())
  )
  on conflict (client_id) do nothing;

  return true;
end;
$$;

grant execute on function public.insert_activity_group_message(
  text,
  uuid,
  text,
  text,
  timestamptz
)
to authenticated;
