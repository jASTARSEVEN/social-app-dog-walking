import { isMissingSupabaseRelationError } from './supabaseRelationErrors';
import {
  isSupabaseConfigured,
  resolveSupabaseAuthUserId,
  supabase,
} from './supabase';
import { loadJoinedActivityPostIds } from '../localPersistence';

type JoinRow = {
  activity_id: string;
  kind?: string | null;
  title?: string | null;
};

export type JoinedGroupActivity = {
  activityId: string;
  title: string;
};

const JOINS_READ_CACHE_TTL_MS = 25_000;

let joinsReadCache: {
  userId: string;
  expiresAt: number;
  rows: JoinRow[];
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
): Promise<JoinRow[]> {
  const now = Date.now();
  if (
    joinsReadCache &&
    joinsReadCache.userId === userId &&
    joinsReadCache.expiresAt > now
  ) {
    return joinsReadCache.rows;
  }

  const { data, error } = await supabase.rpc(
    'fetch_my_discovery_joined_activities',
  );

  if (error) {
    if (isMissingSupabaseRelationError(error)) {
      return [];
    }
    return [];
  }

  const rows = (data ?? []) as JoinRow[];
  joinsReadCache = {
    userId,
    expiresAt: now + JOINS_READ_CACHE_TTL_MS,
    rows,
  };
  return rows;
}

async function loadOwnedGroupActivitiesForUser(
  userId: string,
): Promise<JoinRow[]> {
  const { data, error } = await supabase
    .from('community_activities')
    .select('id, kind, title')
    .eq('user_id', userId)
    .eq('kind', 'activity')
    .eq('status', 'published')
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) {
    return [];
  }

  const rows = (data ?? []) as {
    id: string;
    kind?: string | null;
    title?: string | null;
  }[];

  return rows
    .map((row) => ({
      activity_id: row.id,
      kind: row.kind,
      title: row.title,
    }))
    .filter((row) => Boolean(row.activity_id)) as JoinRow[];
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
    const kind = row.kind;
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
  // Keep Chat usable even if remote joins query fails:
  // include local joined activity ids and the creator's own published activities.
  const localJoinedIds = Array.from(new Set(await loadJoinedActivityPostIds()));
  const outById = new Map<string, JoinedGroupActivity>();

  if (!isSupabaseConfigured) {
    for (const id of localJoinedIds) {
      outById.set(id, { activityId: id, title: 'Group activity' });
    }
    return Array.from(outById.values());
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (userId) {
    const [joinedRows, ownedRows] = await Promise.all([
      loadDiscoveryJoinRowsForUser(userId),
      loadOwnedGroupActivitiesForUser(userId),
    ]);

    for (const row of [...joinedRows, ...ownedRows]) {
      if (!row.activity_id || row.kind !== 'activity') {
        continue;
      }
      outById.set(row.activity_id, {
        activityId: row.activity_id,
        title: row.title?.trim() || 'Group activity',
      });
    }
  }

  // Fill in groups known only from local storage with remote titles when possible.
  const missingIds = localJoinedIds.filter((id) => !outById.has(id));
  if (missingIds.length) {
    const { data } = await supabase
      .from('community_activities')
      .select('id, kind, title')
      .in('id', missingIds);

    const titleById = new Map<string, string>();
    for (const row of (data ?? []) as { id: string; kind?: string | null; title?: string | null }[]) {
      if (row.kind !== 'activity') continue;
      titleById.set(row.id, row.title?.trim() || 'Group activity');
    }

    for (const id of missingIds) {
      outById.set(id, {
        activityId: id,
        title: titleById.get(id) || 'Group activity',
      });
    }
  }

  return Array.from(outById.values());
}
