import type { Education, Occupation, Pet, UserProfile } from '../types';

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
};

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
