-- 1:1 buddy chats, synced through Supabase and mirrored locally for offline fallback.

create table if not exists public.buddy_chat_messages (
  id uuid primary key default gen_random_uuid(),
  client_id text not null unique,
  sender_user_id uuid not null references public.users (id) on delete cascade,
  sender_username text not null,
  recipient_user_id uuid not null references public.users (id) on delete cascade,
  recipient_username text not null,
  thread_key text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists buddy_chat_messages_thread_created
  on public.buddy_chat_messages (thread_key, created_at desc);

create index if not exists buddy_chat_messages_sender_user_id
  on public.buddy_chat_messages (sender_user_id);

create index if not exists buddy_chat_messages_recipient_user_id
  on public.buddy_chat_messages (recipient_user_id);

alter table public.buddy_chat_messages enable row level security;

create policy "Users can read own buddy chats"
  on public.buddy_chat_messages
  for select
  to authenticated
  using (auth.uid() = sender_user_id or auth.uid() = recipient_user_id);

create policy "Users can insert own buddy chats"
  on public.buddy_chat_messages
  for insert
  to authenticated
  with check (auth.uid() = sender_user_id);

create policy "Users can delete own buddy chats"
  on public.buddy_chat_messages
  for delete
  to authenticated
  using (auth.uid() = sender_user_id);
