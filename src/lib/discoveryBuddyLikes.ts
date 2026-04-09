import type { BuddyLikeContact } from '../types';
import { appendBuddyLikeContact, loadBuddyLikeContacts } from '../localPersistence';
import { isMissingSupabaseRelationError } from './supabaseRelationErrors';
import {
  isSupabaseConfigured,
  resolveSupabaseAuthUserId,
  supabase,
} from './supabase';

export async function recordBuddySwipeLikeForChat(
  postId: string,
  peerUsername: string,
  peerAvatar: string | undefined,
  authUserId?: string | null,
): Promise<void> {
  const pid = postId.trim();
  const peer = peerUsername.trim();
  if (!pid || !peer) {
    return;
  }

  const entry: BuddyLikeContact = {
    postId: pid,
    peerUsername: peer,
    peerAvatar: peerAvatar?.trim() || undefined,
    likedAt: Date.now(),
  };
  await appendBuddyLikeContact(entry);

  if (!isSupabaseConfigured) {
    return;
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) {
    return;
  }

  const { error } = await supabase.from('discovery_buddy_likes').insert({
    liker_user_id: userId,
    buddy_post_id: pid,
  });

  if (!error || error.code === '23505' || isMissingSupabaseRelationError(error)) {
    return;
  }
}

export async function fetchBuddyLikeContactsMerged(
  authUserId?: string | null,
): Promise<BuddyLikeContact[]> {
  const local = await loadBuddyLikeContacts();

  if (!isSupabaseConfigured) {
    return local;
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) {
    return local;
  }

  const { data: likes, error: likesError } = await supabase
    .from('discovery_buddy_likes')
    .select('buddy_post_id, created_at')
    .eq('liker_user_id', userId);

  if (likesError) {
    return local;
  }

  if (!likes?.length) {
    return local;
  }

  const postIds = Array.from(
    new Set(
      (likes as { buddy_post_id: string }[]).map((row) => row.buddy_post_id),
    ),
  );

  const { data: posts, error: postsError } = await supabase
    .from('community_activities')
    .select(
      `
      id,
      kind,
      users ( username, avatar )
    `,
    )
    .in('id', postIds);

  if (postsError || !posts) {
    return local;
  }

  const postMap = new Map<string, { kind?: string; username: string; avatar?: string }>();
  for (const row of posts as {
    id: string;
    kind?: string | null;
    users?: { username?: string; avatar?: string | null } | null;
  }[]) {
    if (row.kind !== 'buddy') continue;
    const u = row.users;
    const username = u?.username?.trim();
    if (!username) continue;
    postMap.set(row.id, {
      kind: row.kind ?? undefined,
      username,
      avatar: u?.avatar?.trim() || undefined,
    });
  }

  const createdAtByPost = new Map<string, number>();
  for (const row of likes as { buddy_post_id: string; created_at: string }[]) {
    const t = new Date(row.created_at).getTime();
    if (!Number.isNaN(t)) {
      createdAtByPost.set(row.buddy_post_id, t);
    }
  }

  const fromRemote: BuddyLikeContact[] = [];
  for (const [postId, meta] of postMap) {
    fromRemote.push({
      postId,
      peerUsername: meta.username,
      peerAvatar: meta.avatar,
      likedAt: createdAtByPost.get(postId) ?? Date.now(),
    });
  }

  const merged = new Map<string, BuddyLikeContact>();
  for (const c of [...fromRemote, ...local]) {
    const k = c.peerUsername.trim().toLowerCase();
    const prev = merged.get(k);
    if (!prev || c.likedAt >= prev.likedAt) {
      merged.set(k, c);
    }
  }

  return Array.from(merged.values()).sort((a, b) => b.likedAt - a.likedAt);
}
