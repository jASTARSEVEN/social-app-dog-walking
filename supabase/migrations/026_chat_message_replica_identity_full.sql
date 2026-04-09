-- Ensure realtime DELETE payloads include the full pre-image so chat deletions
-- can clean up notifications and local state using the stored client_id.

alter table public.buddy_chat_messages
  replica identity full;

alter table public.activity_group_messages
  replica identity full;
