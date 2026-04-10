-- Prevent clients from reading email addresses out of `public.users`.
-- Use Supabase Auth (`auth.users`) or a security-definer RPC for any email needs.

revoke select (email) on table public.users from anon;
revoke select (email) on table public.users from authenticated;

