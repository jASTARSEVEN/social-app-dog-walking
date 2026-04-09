do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'activity_group_messages'
  ) then
    alter publication supabase_realtime add table public.activity_group_messages;
  end if;
end
$$;
