-- Remove legacy Unsplash mock images left from the old seeded app data.

do $$
declare
  legacy_mock_pattern text :=
    'images\.unsplash\.com/.+(photo-1544005313-94ddf0286df2|photo-1734966213753-1b361564bab4|photo-1438761681033-6461ffad8d80|photo-1622070338539-f86345f216e5|photo-1472099645785-5658abf4ff4e|photo-1654995159231-91401633f72e|photo-1534528741775-53994a69daeb|photo-1715033777082-86139553c35a|photo-1494790108377-be9c29b29330|photo-1735618603118-89e26b0dcf6e|photo-1507003211169-0a1dd7228f2d|photo-1641545410511-68cddb5a630d|photo-1500648767791-00dcc994a43e|photo-1548199973-03cce0bbc87b)';
begin
  update public.posts
  set image_url = ''
  where coalesce(image_url, '') ~* legacy_mock_pattern;

  update public.community_activities
  set image_url = null,
      updated_at = now()
  where coalesce(image_url, '') ~* legacy_mock_pattern;

  update public.users
  set avatar = case
        when coalesce(avatar, '') ~* legacy_mock_pattern then ''
        else avatar
      end,
      pets = coalesce(
        (
          select jsonb_agg(
            case
              when jsonb_typeof(pet) = 'object'
                and coalesce(pet->>'image', '') ~* legacy_mock_pattern
              then jsonb_set(pet, '{image}', '""'::jsonb, false)
              else pet
            end
          )
          from jsonb_array_elements(pets) as pet
        ),
        '[]'::jsonb
      ),
      updated_at = now()
  where coalesce(avatar, '') ~* legacy_mock_pattern
    or exists (
      select 1
      from jsonb_array_elements(pets) as pet
      where coalesce(pet->>'image', '') ~* legacy_mock_pattern
    );
end $$;
