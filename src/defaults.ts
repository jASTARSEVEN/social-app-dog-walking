import type { UserProfile } from './types';

export const DEFAULT_AVATAR_URI = '';

export function createEmptyUserProfile(
  overrides: Partial<UserProfile> = {},
): UserProfile {
  return {
    username: 'pet_parent',
    avatar: DEFAULT_AVATAR_URI,
    bio: 'Ready for walks, photos, and new pet friends on Pawchio.',
    posts: 0,
    followers: 0,
    following: 0,
    pets: [],
    ...overrides,
  };
}

export function createFallbackPublicProfile({
  username,
  avatar,
  posts = 0,
}: {
  username: string;
  avatar?: string;
  posts?: number;
}): UserProfile {
  const trimmedUsername = username.trim() || 'pawchio_member';

  return createEmptyUserProfile({
    username: trimmedUsername,
    avatar: avatar?.trim() || DEFAULT_AVATAR_URI,
    bio: `${trimmedUsername} is sharing walks and pet moments on Pawchio.`,
    posts,
  });
}

export function uniqueImageUris(
  values: Array<string | null | undefined>,
): string[] {
  return Array.from(
    new Set(
      values
        .map((value) => value?.trim() ?? '')
        .filter(Boolean),
    ),
  );
}
