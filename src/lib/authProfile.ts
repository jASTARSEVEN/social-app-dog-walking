import type { Education, Occupation, Pet, UserProfile } from '../types';
import { normalizeUsername, validateUsername } from '../username';
import { resolveSupabaseAuthUserId, supabase } from './supabase';

export type PublicUserRow = {
  id: string;
  email?: string;
  full_name: string | null;
  username: string;
  bio: string;
  avatar: string;
  posts: number;
  followers: number;
  following: number;
  pets: Pet[];
  education?: Education | null;
  occupation?: Occupation | null;
};

export const USERS_PROFILE_COLUMNS = `
  id,
  full_name,
  username,
  bio,
  avatar,
  posts,
  followers,
  following,
  pets,
  education,
  occupation
`;

export function publicUserRowToProfile(row: PublicUserRow): UserProfile {
  return {
    username: row.username,
    avatar: row.avatar,
    bio: row.bio,
    posts: row.posts,
    followers: row.followers,
    following: row.following,
    pets: row.pets ?? [],
    education: row.education ?? undefined,
    occupation: row.occupation ?? undefined,
  };
}

export async function fetchUserProfileByUsername(
  username: string,
): Promise<{ ok: true; profile: UserProfile } | { ok: false; message: string }> {
  const normalized = normalizeUsername(username);
  if (!normalized) {
    return { ok: false, message: 'Empty username.' };
  }

  const { data, error } = await supabase
    .from('users')
    .select(USERS_PROFILE_COLUMNS)
    .eq('username', normalized)
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      message: error.message ?? 'Could not load this profile.',
    };
  }

  if (!data) {
    return { ok: false, message: 'User not found.' };
  }

  return {
    ok: true,
    profile: publicUserRowToProfile(data as PublicUserRow),
  };
}

export type UserTableStats = Pick<PublicUserRow, 'posts' | 'followers' | 'following'>;

/** Loads `posts` / `followers` / `following` from `public.users` (requires authenticated session + RLS). */
export async function fetchUserStatsByUsername(
  username: string,
): Promise<{ ok: true; stats: UserTableStats } | { ok: false; message: string }> {
  const normalized = normalizeUsername(username);
  if (!normalized) {
    return { ok: false, message: 'Empty username.' };
  }

  const { data, error } = await supabase
    .from('users')
    .select('posts, followers, following')
    .eq('username', normalized)
    .maybeSingle();

  if (error) {
    return { ok: false, message: error.message ?? 'Could not load profile stats.' };
  }
  if (!data) {
    return { ok: false, message: 'User not found.' };
  }

  return {
    ok: true,
    stats: {
      posts: data.posts ?? 0,
      followers: data.followers ?? 0,
      following: data.following ?? 0,
    },
  };
}

function normalizeEducation(edu: Education | undefined): Education | null {
  if (!edu) return null;
  const degree = edu.degree?.trim() ?? '';
  const school = edu.school?.trim() ?? '';
  const year = edu.year?.trim() ?? '';
  if (!degree && !school && !year) return null;
  return {
    degree,
    school,
    ...(year ? { year } : {}),
  };
}

function normalizeOccupation(occ: Occupation | undefined): Occupation | null {
  if (!occ) return null;
  const title = occ.title?.trim() ?? '';
  const company = occ.company?.trim() ?? '';
  if (!title && !company) return null;
  return { title, company };
}

/** Fields editable from the profile screen; excludes posts/followers/following counts. */
export function userProfileToUsersTablePatch(profile: UserProfile) {
  return {
    username: normalizeUsername(profile.username),
    bio: profile.bio.trim(),
    avatar: profile.avatar.trim(),
    pets: profile.pets,
    education: normalizeEducation(profile.education),
    occupation: normalizeOccupation(profile.occupation),
    updated_at: new Date().toISOString(),
  };
}

export type PersistProfileResult =
  | { ok: true; profile: UserProfile }
  | { ok: false; message: string };

export async function persistUserProfileToSupabase(
  profile: UserProfile,
  authUserId?: string | null,
): Promise<PersistProfileResult> {
  const userId = await resolveSupabaseAuthUserId(authUserId);

  if (!userId) {
    return { ok: false, message: 'You need to be signed in to save your profile.' };
  }

  const patch = userProfileToUsersTablePatch(profile);

  const usernameError = validateUsername(patch.username);
  if (usernameError) {
    return { ok: false, message: usernameError };
  }

  const { data: row, error } = await supabase
    .from('users')
    .update(patch)
    .eq('id', userId)
    .select(USERS_PROFILE_COLUMNS)
    .single();

  if (error) {
    if (error.code === '23505') {
      return { ok: false, message: 'That username is already taken. Try another.' };
    }
    if (error.code === '23514') {
      return { ok: false, message: 'That username is not allowed.' };
    }
    return { ok: false, message: error.message ?? 'Could not update your profile.' };
  }

  return { ok: true, profile: publicUserRowToProfile(row as PublicUserRow) };
}
