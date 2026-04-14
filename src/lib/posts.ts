import type { Post, PostCommentItem } from '../types';
import {
  isSupabaseConfigured,
  resolveSupabaseAuthUserId,
  supabase,
} from './supabase';
import { moderateUserText } from './moderation';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isPersistedPostId(id: string): boolean {
  return UUID_RE.test(id);
}

export type CreatePostPayload = {
  caption: string;
  image: string;
  petName: string;
};

export type InsertPostResult =
  | { ok: true; id: string }
  | { ok: false; message: string };

export async function insertPostToSupabase(
  payload: CreatePostPayload,
  authUserId?: string | null,
): Promise<InsertPostResult> {
  const moderationCheck = moderateUserText(payload.caption);
  if (!moderationCheck.ok) {
    return moderationCheck;
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);

  if (!userId) {
    return { ok: false, message: 'You need to be signed in to post.' };
  }

  const { data, error } = await supabase
    .from('posts')
    .insert({
      user_id: userId,
      caption: payload.caption,
      image_url: payload.image,
      pet_name: payload.petName,
    })
    .select('id')
    .single();

  if (error) {
    return {
      ok: false,
      message: error.message ?? 'Could not save your post.',
    };
  }

  return { ok: true, id: data.id as string };
}

export type DeletePostResult =
  | { ok: true }
  | { ok: false; message: string };

export async function deletePostFromSupabase(
  postId: string,
  authUserId?: string | null,
): Promise<DeletePostResult> {
  if (!isSupabaseConfigured || !isPersistedPostId(postId)) {
    return { ok: true };
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);

  if (!userId) {
    return { ok: false, message: 'You need to be signed in to delete posts.' };
  }

  const { error } = await supabase
    .from('posts')
    .delete()
    .eq('id', postId)
    .eq('user_id', userId);

  if (error) {
    return {
      ok: false,
      message: error.message ?? 'Could not delete your post.',
    };
  }

  return { ok: true };
}

type PostAuthorJoin = { username: string; avatar: string } | null;

type PostRowWithAuthor = {
  id: string;
  user_id: string;
  caption: string;
  image_url: string;
  pet_name: string;
  likes: number;
  bookmark: boolean | null;
  created_at: string;
  users: PostAuthorJoin | PostAuthorJoin[];
};

function parsePostCommentsJson(raw: string | null | undefined): {
  count: number;
  list: PostCommentItem[];
} {
  if (raw == null || !String(raw).trim()) {
    return { count: 0, list: [] };
  }
  try {
    const parsed: unknown = JSON.parse(String(raw));
    if (!Array.isArray(parsed)) {
      return { count: 0, list: [] };
    }
    const list: PostCommentItem[] = [];
    for (let i = 0; i < parsed.length; i += 1) {
      const item = parsed[i];
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      const body = typeof o.body === 'string' ? o.body : '';
      if (!body.trim()) continue;
      list.push({
        id: typeof o.id === 'string' ? o.id : `comment-${i}`,
        author: typeof o.username === 'string' ? o.username : 'user',
        body,
        authorUserId:
          typeof o.user_id === 'string' ? o.user_id : undefined,
      });
    }
    return { count: list.length, list };
  } catch {
    return { count: 0, list: [] };
  }
}

function formatRelativePostTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';

  const sec = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (sec < 45) return 'Just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  const week = Math.floor(day / 7);
  if (week < 5) return `${week}w ago`;
  return new Date(iso).toLocaleDateString();
}

function authorFromPostRow(row: PostRowWithAuthor): { username: string; avatar: string } {
  const raw = row.users;
  if (!raw) {
    return { username: 'user', avatar: '' };
  }
  const u = Array.isArray(raw) ? raw[0] : raw;
  if (!u) {
    return { username: 'user', avatar: '' };
  }
  return {
    username: u.username || 'user',
    avatar: u.avatar?.trim() ?? '',
  };
}

function mapPostRowToPost(row: PostRowWithAuthor): Post {
  const { username, avatar } = authorFromPostRow(row);
  return {
    id: row.id,
    username,
    authorUserId: row.user_id,
    userAvatar: avatar,
    petName: row.pet_name || 'Pet',
    image: row.image_url,
    caption: row.caption,
    likes: row.likes ?? 0,
    bookmark: row.bookmark === true,
    comments: 0,
    timestamp: formatRelativePostTime(row.created_at),
  };
}

export type FetchPostsResult =
  | { ok: true; posts: Post[] }
  | { ok: false; message: string };

const DEFAULT_FEED_LIMIT = 15;

export async function fetchPostsFromSupabase(
  authUserId?: string | null,
  options?: { limit?: number; cursorCreatedAt?: string },
): Promise<FetchPostsResult> {
  const userId = await resolveSupabaseAuthUserId(authUserId);

  if (!userId) {
    return { ok: true, posts: [] };
  }

  const effectiveLimit =
    typeof options?.limit === 'number' && options.limit > 0
      ? Math.min(options.limit, 100)
      : DEFAULT_FEED_LIMIT;

  let query = supabase
    .from('posts')
    .select(
      `
        id,
        user_id,
        caption,
        image_url,
        pet_name,
        likes,
        bookmark,
        created_at,
        users ( username, avatar )
      `,
    )
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(effectiveLimit);

  if (options?.cursorCreatedAt) {
    query = query.lt('created_at', options.cursorCreatedAt);
  }

  const { data, error } = await query;

  if (error) {
    return {
      ok: false,
      message: error.message ?? 'Could not load the feed.',
    };
  }

  const rows = (data ?? []) as PostRowWithAuthor[];
  return { ok: true, posts: rows.map(mapPostRowToPost) };
}

export type FetchPostCommentsResult =
  | { ok: true; comments: PostCommentItem[] }
  | { ok: false; message: string };

export async function fetchPostCommentsFromSupabase(
  postId: string,
  authUserId?: string | null,
): Promise<FetchPostCommentsResult> {
  if (!isSupabaseConfigured || !isPersistedPostId(postId)) {
    return { ok: true, comments: [] };
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);

  if (!userId) {
    return { ok: true, comments: [] };
  }

  const { data, error } = await supabase
    .from('posts')
    .select('comments')
    .eq('id', postId)
    .limit(1)
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      message: error.message ?? 'Could not load comments.',
    };
  }

  const raw = (data as { comments?: string | null } | null)?.comments ?? null;
  return { ok: true, comments: parsePostCommentsJson(raw).list };
}

export type AdjustPostLikesResult =
  | { ok: true }
  | { ok: false; message: string };

export async function adjustPostLikesInSupabase(
  postId: string,
  delta: -1 | 1,
  authorUserId?: string,
  authUserId?: string | null,
): Promise<AdjustPostLikesResult> {
  if (!isSupabaseConfigured || !isPersistedPostId(postId)) {
    return { ok: true };
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);

  if (!userId) {
    return { ok: false, message: 'Sign in to like posts.' };
  }

  if (authorUserId && userId === authorUserId) {
    return { ok: false, message: 'You cannot like your own post.' };
  }

  const { error } = await supabase.rpc('adjust_post_likes', {
    target_id: postId,
    delta,
  });

  if (error) {
    return {
      ok: false,
      message: error.message ?? 'Could not update likes.',
    };
  }

  return { ok: true };
}

export type SetPostBookmarkResult =
  | { ok: true }
  | { ok: false; message: string };

export async function setPostBookmarkInSupabase(
  postId: string,
  bookmarked: boolean,
  authUserId?: string | null,
): Promise<SetPostBookmarkResult> {
  if (!isSupabaseConfigured || !isPersistedPostId(postId)) {
    return { ok: true };
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);

  if (!userId) {
    return { ok: false, message: 'Sign in to bookmark posts.' };
  }

  const { error } = await supabase.rpc('set_post_bookmark', {
    p_post_id: postId,
    p_bookmarked: bookmarked,
  });

  if (error) {
    return {
      ok: false,
      message: error.message ?? 'Could not update bookmark.',
    };
  }

  return { ok: true };
}

export type AppendPostCommentResult =
  | { ok: true }
  | { ok: false; message: string };

export async function appendPostCommentToSupabase(
  postId: string,
  body: string,
  authUserId?: string | null,
): Promise<AppendPostCommentResult> {
  const moderationCheck = moderateUserText(body);
  if (!moderationCheck.ok) {
    return moderationCheck;
  }

  if (!isSupabaseConfigured || !isPersistedPostId(postId)) {
    return { ok: true };
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);

  if (!userId) {
    return { ok: false, message: 'Sign in to comment.' };
  }

  const { error } = await supabase.rpc('append_post_comment', {
    p_post_id: postId,
    p_body: body,
  });

  if (error) {
    const raw = error.message ?? 'Could not save your comment.';
    const message = raw.includes('already_commented')
      ? 'You can only leave one comment on this post.'
      : raw;
    return { ok: false, message };
  }

  return { ok: true };
}
