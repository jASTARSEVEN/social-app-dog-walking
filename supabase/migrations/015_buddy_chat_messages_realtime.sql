-- Put buddy chat messages on the Supabase Realtime publication so clients can subscribe to live inserts.

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'buddy_chat_messages'
  ) then
    alter publication supabase_realtime add table public.buddy_chat_messages;
  end if;
end
$$;
