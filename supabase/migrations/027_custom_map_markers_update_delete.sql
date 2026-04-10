-- Allow users to manage (update/delete) their own custom map markers.

drop policy if exists "Users can update own custom map markers" on public.custom_map_markers;
drop policy if exists "Users can delete own custom map markers" on public.custom_map_markers;

create policy "Users can update own custom map markers"
  on public.custom_map_markers
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own custom map markers"
  on public.custom_map_markers
  for delete
  to authenticated
  using (auth.uid() = user_id);

