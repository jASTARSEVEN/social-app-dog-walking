import { isMissingSupabaseRelationError } from './supabaseRelationErrors';
import {
  isSupabaseConfigured,
  resolveSupabaseAuthUserId,
  supabase,
} from './supabase';

type ActivityEmbed = {
  id?: string;
  kind?: string | null;
  title?: string | null;
} | null;

type JoinWithActivity = {
  activity_id: string;
  community_activities?: ActivityEmbed;
};

export type JoinedGroupActivity = {
  activityId: string;
  title: string;
};

const JOINS_READ_CACHE_TTL_MS = 25_000;

let joinsReadCache: {
  userId: string;
  expiresAt: number;
  rows: JoinWithActivity[];
} | null = null;

function clearDiscoveryJoinsReadCache(): void {
  joinsReadCache = null;
}

/** Call when Chat tab reloads so group join list is not stale vs the 25s cache. */
export function invalidateDiscoveryJoinsReadCache(): void {
  clearDiscoveryJoinsReadCache();
}

async function loadDiscoveryJoinRowsForUser(
  userId: string,
): Promise<JoinWithActivity[]> {
  const now = Date.now();
  if (
    joinsReadCache &&
    joinsReadCache.userId === userId &&
    joinsReadCache.expiresAt > now
  ) {
    return joinsReadCache.rows;
  }

  const { data, error } = await supabase
    .from('discovery_joins')
    .select(
      `
      activity_id,
      community_activities ( id, kind, title )
    `,
    )
    .eq('user_id', userId);

  if (error) {
    if (isMissingSupabaseRelationError(error)) {
      return [];
    }
    return [];
  }

  const rows = (data ?? []) as JoinWithActivity[];
  joinsReadCache = {
    userId,
    expiresAt: now + JOINS_READ_CACHE_TTL_MS,
    rows,
  };
  return rows;
}

export async function insertDiscoveryJoin(
  activityId: string,
  authUserId?: string | null,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!isSupabaseConfigured) {
    return { ok: true };
  }

  const trimmed = activityId.trim();
  if (!trimmed) {
    return { ok: false, message: 'Invalid post id.' };
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) {
    return { ok: false, message: 'Sign in to join.' };
  }

  const { error } = await supabase.from('discovery_joins').insert({
    activity_id: trimmed,
    user_id: userId,
  });

  if (error) {
    if (isMissingSupabaseRelationError(error)) {
      return { ok: true };
    }
    if (error.code === '23505') {
      return { ok: true };
    }
    return {
      ok: false,
      message: error.message ?? 'Could not save join.',
    };
  }

  clearDiscoveryJoinsReadCache();
  return { ok: true };
}

export async function deleteDiscoveryJoin(
  activityId: string,
  authUserId?: string | null,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!isSupabaseConfigured) {
    return { ok: true };
  }

  const trimmed = activityId.trim();
  if (!trimmed) {
    return { ok: false, message: 'Invalid post id.' };
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) {
    return { ok: false, message: 'Sign in to update joins.' };
  }

  const { error } = await supabase
    .from('discovery_joins')
    .delete()
    .eq('activity_id', trimmed)
    .eq('user_id', userId);

  if (error) {
    if (isMissingSupabaseRelationError(error)) {
      return { ok: true };
    }
    return {
      ok: false,
      message: error.message ?? 'Could not remove join.',
    };
  }

  clearDiscoveryJoinsReadCache();
  return { ok: true };
}

export async function fetchMyDiscoveryJoinedActivityIds(
  authUserId?: string | null,
): Promise<{ buddyIds: string[]; groupIds: string[] }> {
  if (!isSupabaseConfigured) {
    return { buddyIds: [], groupIds: [] };
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) {
    return { buddyIds: [], groupIds: [] };
  }

  const data = await loadDiscoveryJoinRowsForUser(userId);

  const buddyIds: string[] = [];
  const groupIds: string[] = [];

  for (const row of data) {
    const ca = row.community_activities;
    const activity = Array.isArray(ca) ? ca[0] : ca;
    const kind = activity?.kind;
    if (kind === 'buddy') {
      buddyIds.push(row.activity_id);
    } else if (kind === 'activity') {
      groupIds.push(row.activity_id);
    }
  }

  return {
    buddyIds: Array.from(new Set(buddyIds)),
    groupIds: Array.from(new Set(groupIds)),
  };
}

/** Group activities the user joined (Find → Join walk) — one chat thread each. */
export async function fetchJoinedGroupActivitiesForChat(
  authUserId?: string | null,
): Promise<JoinedGroupActivity[]> {
  if (!isSupabaseConfigured) {
    return [];
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) {
    return [];
  }

  const data = await loadDiscoveryJoinRowsForUser(userId);

  const out: JoinedGroupActivity[] = [];
  const seen = new Set<string>();

  for (const row of data) {
    const ca = row.community_activities;
    const activity = Array.isArray(ca) ? ca[0] : ca;
    if (!activity?.id || activity.kind !== 'activity') {
      continue;
    }
    if (seen.has(activity.id)) {
      continue;
    }
    seen.add(activity.id);
    out.push({
      activityId: activity.id,
      title: activity.title?.trim() || 'Group activity',
    });
  }

  return out;
}
