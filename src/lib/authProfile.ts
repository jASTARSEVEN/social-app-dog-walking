import type { Education, Occupation, Pet, UserProfile } from '../types';
import { resolveSupabaseAuthUserId, supabase } from './supabase';

export type PublicUserRow = {
  id: string;
  email: string;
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
  deleted?: boolean | null;
};

export function isUserProfileRowDeleted(row: Pick<PublicUserRow, 'deleted'>): boolean {
  return row.deleted === true;
}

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
  const trimmed = username.trim();
  if (!trimmed) {
    return { ok: false, message: 'Empty username.' };
  }

  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('username', trimmed)
    .eq('deleted', false)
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
  const trimmed = username.trim();
  if (!trimmed) {
    return { ok: false, message: 'Empty username.' };
  }

  const { data, error } = await supabase
    .from('users')
    .select('posts, followers, following')
    .eq('username', trimmed)
    .eq('deleted', false)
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
    username: profile.username.trim(),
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

  if (!patch.username) {
    return { ok: false, message: 'Username cannot be empty.' };
  }

  const { data: row, error } = await supabase
    .from('users')
    .update(patch)
    .eq('id', userId)
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      return { ok: false, message: 'That username is already taken. Try another.' };
    }
    return { ok: false, message: error.message ?? 'Could not update your profile.' };
  }

  return { ok: true, profile: publicUserRowToProfile(row as PublicUserRow) };
}

export type SoftDeleteAccountResult =
  | { ok: true }
  | { ok: false; message: string };

/** Marks the signed-in user's `public.users` row as deleted (soft delete). */
export async function softDeleteUserAccountInSupabase(
  authUserId?: string | null,
): Promise<SoftDeleteAccountResult> {
  const userId = await resolveSupabaseAuthUserId(authUserId);

  if (!userId) {
    return { ok: false, message: 'You need to be signed in to delete your account.' };
  }

  const { error } = await supabase
    .from('users')
    .update({ deleted: true, updated_at: new Date().toISOString() })
    .eq('id', userId);

  if (error) {
    return { ok: false, message: error.message ?? 'Could not delete your account.' };
  }

  return { ok: true };
}
