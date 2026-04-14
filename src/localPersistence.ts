import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  BuddyPost,
  BuddyChatMessage,
  BuddyLikeContact,
  DistanceUnit,
  MapMarker,
  NotificationItem,
  SwipeMatch,
  WalkHistoryEntry,
} from './types';
import { normalizeUsername } from './username';
import {
  isSupabaseConfigured,
  resolveSupabaseAuthUserId,
  supabase,
} from './lib/supabase';
import {
  blockUserInSupabase,
  fetchBlockedUsernamesFromSupabase,
  isBlockedRelationship,
  moderateUserText,
  unblockUserInSupabase,
} from './lib/moderation';

const WALK_HISTORY_KEY = 'pawchio_walk_history';
const WALK_DISTANCE_UNIT_KEY = 'pawchio_walk_distance_unit';
const CUSTOM_MAP_MARKERS_KEY = 'pawchio_custom_map_markers';
const CUSTOM_MAP_MARKERS_STORAGE_MODE_KEY =
  'pawchio_custom_map_markers_storage_mode';
const CUSTOM_MAP_MARKERS_SUPABASE_SOURCE = 'supabase-source-of-truth';
const JOINED_BUDDY_POST_IDS_KEY = 'pawchio_joined_buddy_post_ids';
const JOINED_BUDDY_USERNAMES_KEY = 'pawchio_joined_buddy_usernames';
const JOINED_ACTIVITY_POST_IDS_KEY = 'pawchio_joined_activity_post_ids';
const BUDDY_LIKE_CONTACTS_KEY = 'pawchio_buddy_like_contacts_v1';
const NOTIFICATIONS_KEY = 'pawchio_notifications';
const READ_CHAT_NOTIFICATION_IDS_KEY = 'pawchio_read_chat_notification_ids';
const BLOCKED_USERNAMES_KEY = 'pawchio_blocked_usernames';
const SWIPE_PASSED_POST_IDS_KEY = 'pawchio_swipe_passed_post_ids';
const SWIPE_LIKED_POST_IDS_KEY = 'pawchio_swipe_liked_post_ids';
const SWIPE_MATCHES_KEY = 'pawchio_swipe_matches';
const SWIPE_INCOMING_USERNAMES_KEY = 'pawchio_swipe_incoming_usernames';
const SWIPE_DIRECTED_LIKES_KEY = 'pawchio_swipe_directed_likes';
const REMOVED_DEMO_INCOMING_USERNAMES = new Set([
  'charlie_owner',
  'luna_husky',
  'sarah_and_max',
]);

type DirectedLike = { from: string; to: string };
type NotificationChangeListener = () => void;
type SupabaseAuthOptions = {
  authUserId?: string | null;
  allowRemote?: boolean;
};

const notificationChangeListeners = new Set<NotificationChangeListener>();

export function subscribeNotificationChanges(
  listener: NotificationChangeListener,
): () => void {
  notificationChangeListeners.add(listener);
  return () => {
    notificationChangeListeners.delete(listener);
  };
}

function emitNotificationChanges() {
  for (const listener of notificationChangeListeners) {
    listener();
  }
}

function isDistanceUnit(value: unknown): value is DistanceUnit {
  return value === 'mi' || value === 'km' || value === 'm';
}

async function ensureSupabaseMapMarkerStorageMode(): Promise<void> {
  if (!isSupabaseConfigured) {
    return;
  }

  const currentMode = await AsyncStorage.getItem(
    CUSTOM_MAP_MARKERS_STORAGE_MODE_KEY,
  );
  if (currentMode === CUSTOM_MAP_MARKERS_SUPABASE_SOURCE) {
    return;
  }

  await AsyncStorage.removeItem(CUSTOM_MAP_MARKERS_KEY);
  await AsyncStorage.setItem(
    CUSTOM_MAP_MARKERS_STORAGE_MODE_KEY,
    CUSTOM_MAP_MARKERS_SUPABASE_SOURCE,
  );
}

export async function loadWalkHistory(
  options: SupabaseAuthOptions = {},
): Promise<WalkHistoryEntry[]> {
  const local = await readJson<WalkHistoryEntry[]>(WALK_HISTORY_KEY, []);
  const { authUserId, allowRemote = true } = options;

  if (!isSupabaseConfigured || !allowRemote) {
    return local;
  }

  try {
    const remote = await fetchWalkHistoryFromSupabase(authUserId);
    return mergeByIdAndSortByEndedAtDesc(local, remote);
  } catch {
    return local;
  }
}

export async function loadWalkDistanceUnitPreference(): Promise<DistanceUnit> {
  const raw = await AsyncStorage.getItem(WALK_DISTANCE_UNIT_KEY);
  return isDistanceUnit(raw) ? raw : 'mi';
}

export async function saveWalkDistanceUnitPreference(
  unit: DistanceUnit,
): Promise<void> {
  await AsyncStorage.setItem(
    WALK_DISTANCE_UNIT_KEY,
    isDistanceUnit(unit) ? unit : 'mi',
  );
}

export async function appendWalkHistory(
  entry: WalkHistoryEntry,
  authUserId?: string | null,
): Promise<WalkHistoryEntry[]> {
  const current = await loadWalkHistory({ authUserId });
  const next = [entry, ...current.filter((e) => e.id !== entry.id)];
  await AsyncStorage.setItem(WALK_HISTORY_KEY, JSON.stringify(next));

  // Best-effort sync to Supabase; the prototype continues to work offline.
  void insertWalkHistoryEntryToSupabase(entry, authUserId).catch(() => {});

  return next;
}

export async function loadCustomMapMarkers(
  authUserId?: string | null,
): Promise<MapMarker[]> {
  const local = await readJson<MapMarker[]>(CUSTOM_MAP_MARKERS_KEY, []);

  if (!isSupabaseConfigured) {
    return local;
  }

  await ensureSupabaseMapMarkerStorageMode();

  try {
    const remote = await fetchCustomMapMarkersFromSupabase(authUserId);
    const next = remote.slice(0, 200);
    await AsyncStorage.setItem(CUSTOM_MAP_MARKERS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return local;
  }
}

export type AppendCustomMapMarkerResult =
  | { ok: true }
  | { ok: false; message: string };
export type RemoveCustomMapMarkerResult =
  | { ok: true }
  | { ok: false; message: string };

export async function appendCustomMapMarker(
  marker: MapMarker,
  authUserId?: string | null,
): Promise<AppendCustomMapMarkerResult> {
  if (!isSupabaseConfigured) {
    const current = await loadCustomMapMarkers();
    const next = [marker, ...current.filter((m) => m.id !== marker.id)];
    await AsyncStorage.setItem(CUSTOM_MAP_MARKERS_KEY, JSON.stringify(next));
    return { ok: true };
  }

  await ensureSupabaseMapMarkerStorageMode();

  const result = await insertCustomMapMarkerToSupabase(marker, authUserId);
  if (!result.ok) {
    return result;
  }

  const cached = await readJson<MapMarker[]>(CUSTOM_MAP_MARKERS_KEY, []);
  const next = [marker, ...cached.filter((m) => m.id !== marker.id)].slice(
    0,
    200,
  );
  await AsyncStorage.setItem(CUSTOM_MAP_MARKERS_KEY, JSON.stringify(next));

  return { ok: true };
}

export async function removeCustomMapMarker(
  markerId: string,
  authUserId?: string | null,
): Promise<RemoveCustomMapMarkerResult> {
  const trimmedMarkerId = markerId.trim();
  if (!trimmedMarkerId) {
    return { ok: false, message: 'Invalid marker id.' };
  }

  if (!isSupabaseConfigured) {
    const current = await loadCustomMapMarkers();
    const next = current.filter((marker) => marker.id !== trimmedMarkerId);
    await AsyncStorage.setItem(CUSTOM_MAP_MARKERS_KEY, JSON.stringify(next));
    return { ok: true };
  }

  await ensureSupabaseMapMarkerStorageMode();

  const result = await deleteCustomMapMarkerFromSupabase(trimmedMarkerId, authUserId);
  if (!result.ok) {
    return result;
  }

  const cached = await readJson<MapMarker[]>(CUSTOM_MAP_MARKERS_KEY, []);
  const next = cached.filter((marker) => marker.id !== trimmedMarkerId);
  await AsyncStorage.setItem(CUSTOM_MAP_MARKERS_KEY, JSON.stringify(next));
  return { ok: true };
}

async function fetchWalkHistoryFromSupabase(
  authUserId?: string | null,
): Promise<WalkHistoryEntry[]> {
  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) return [];

  const { data, error } = await supabase
    .from('walks')
    .select(
      `
      id,
      client_id,
      started_at,
      ended_at,
      distance_meters,
      duration_seconds,
      calories,
      points_earned,
      route,
      notes,
      photos
    `,
    )
    .eq('user_id', userId)
    .order('ended_at', { ascending: false });

  if (error) {
    // Treat missing tables as "no remote history"; prototype remains functional.
    return [];
  }

  const rows = (data ?? []) as Array<Record<string, unknown>>;
  const out: WalkHistoryEntry[] = [];

  for (const row of rows) {
    const clientId = typeof row.client_id === 'string' ? row.client_id : undefined;
    const id = clientId ?? (typeof row.id === 'string' ? row.id : undefined);
    if (!id) continue;

    const route = Array.isArray(row.route) ? (row.route as unknown as any[]) : [];
    const routeCoords = route as WalkHistoryEntry['route'];

    const walk: WalkHistoryEntry = {
      id,
      startedAt: String(row.started_at),
      endedAt: String(row.ended_at),
      distanceMeters:
        typeof row.distance_meters === 'number' ? row.distance_meters : 0,
      durationSeconds:
        typeof row.duration_seconds === 'number' ? row.duration_seconds : 0,
      calories: typeof row.calories === 'number' ? row.calories : 0,
      route: routeCoords ?? [],
    };

    if (typeof row.points_earned === 'number') {
      walk.pointsEarned = row.points_earned;
    }
    if (typeof row.notes === 'string') {
      walk.notes = row.notes;
    }
    if (Array.isArray(row.photos)) {
      walk.photos = row.photos as string[];
    }

    out.push(walk);
  }

  return out;
}

async function insertWalkHistoryEntryToSupabase(
  entry: WalkHistoryEntry,
  authUserId?: string | null,
) {
  if (!isSupabaseConfigured) return;

  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) return;

  // The migrations in `supabase/migrations` create the `public.walks` table.
  const { error } = await supabase.from('walks').insert({
    user_id: userId,
    client_id: entry.id,
    started_at: entry.startedAt,
    ended_at: entry.endedAt,
    distance_meters: entry.distanceMeters,
    duration_seconds: entry.durationSeconds,
    calories: entry.calories,
    points_earned: entry.pointsEarned ?? null,
    route: entry.route ?? [],
    notes: entry.notes ?? null,
    photos: entry.photos ?? null,
  });

  if (error) {
    // Best-effort: ignore to preserve local prototype behavior.
    return;
  }
}

async function fetchCustomMapMarkersFromSupabase(
  authUserId?: string | null,
): Promise<MapMarker[]> {
  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) {
    return [];
  }

  const { data, error } = await supabase
    .from('custom_map_markers')
    .select(
      `
      user_id,
      client_id,
      marker_type,
      name,
      lat,
      lng,
      rating,
      reviews,
      distance,
      description,
      facilities
    `,
    )
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) {
    throw new Error(error.message ?? 'Could not load map markers.');
  }

  const rows = (data ?? []) as Array<Record<string, unknown>>;

  return rows
    .map((row) => {
      const clientId = typeof row.client_id === 'string' ? row.client_id : undefined;
      if (!clientId) return null;

      const type = typeof row.marker_type === 'string' ? row.marker_type : 'park';
      const facilitiesRaw = row.facilities;
      const facilities = Array.isArray(facilitiesRaw)
        ? (facilitiesRaw as string[])
        : [];

      return {
        id: clientId,
        type: type as MapMarker['type'],
        name: typeof row.name === 'string' ? row.name : '',
        lat: typeof row.lat === 'number' ? row.lat : 0,
        lng: typeof row.lng === 'number' ? row.lng : 0,
        rating: typeof row.rating === 'number' ? row.rating : 0,
        reviews: typeof row.reviews === 'number' ? row.reviews : 0,
        distance: typeof row.distance === 'string' ? row.distance : 'New',
        description: typeof row.description === 'string' ? row.description : '',
        facilities,
      } satisfies MapMarker;
    })
    .filter((v): v is MapMarker => Boolean(v));
}

async function insertCustomMapMarkerToSupabase(
  marker: MapMarker,
  authUserId?: string | null,
): Promise<AppendCustomMapMarkerResult> {
  if (!isSupabaseConfigured) {
    return { ok: true };
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);

  if (!userId) {
    return { ok: false, message: 'You need to be signed in to add a place.' };
  }

  const { error } = await supabase.from('custom_map_markers').insert({
    user_id: userId,
    client_id: marker.id,
    marker_type: marker.type,
    name: marker.name,
    lat: marker.lat,
    lng: marker.lng,
    rating: marker.rating,
    reviews: marker.reviews,
    distance: marker.distance,
    description: marker.description,
    facilities: marker.facilities ?? [],
  });

  if (error) {
    return {
      ok: false,
      message: error.message ?? 'Could not save the location to Supabase.',
    };
  }

  return { ok: true };
}

async function deleteCustomMapMarkerFromSupabase(
  markerId: string,
  authUserId?: string | null,
): Promise<RemoveCustomMapMarkerResult> {
  if (!isSupabaseConfigured) {
    return { ok: true };
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) {
    return { ok: false, message: 'You need to be signed in to delete a place.' };
  }

  const { data, error } = await supabase
    .from('custom_map_markers')
    .delete()
    .eq('user_id', userId)
    .eq('client_id', markerId)
    .select('client_id');

  if (error) {
    return {
      ok: false,
      message: error.message ?? 'Could not delete the location from Supabase.',
    };
  }

  if (!data?.length) {
    return {
      ok: false,
      message: 'You can only remove places you added.',
    };
  }

  return { ok: true };
}

function mergeByIdAndSortByEndedAtDesc(
  left: WalkHistoryEntry[],
  right: WalkHistoryEntry[],
) {
  const map = new Map<string, WalkHistoryEntry>();

  for (const item of right) {
    map.set(item.id, item);
  }
  for (const item of left) {
    // Prefer local (so unsynced offline entries show up).
    map.set(item.id, item);
  }

  return Array.from(map.values()).sort((a, b) => {
    const ta = new Date(a.endedAt).getTime();
    const tb = new Date(b.endedAt).getTime();
    return tb - ta;
  });
}

export async function loadJoinedBuddyPostIds(): Promise<string[]> {
  return readJson<string[]>(JOINED_BUDDY_POST_IDS_KEY, []);
}

export async function setJoinedBuddyPostIds(nextIds: string[]): Promise<string[]> {
  const deduped = Array.from(new Set(nextIds));
  await AsyncStorage.setItem(JOINED_BUDDY_POST_IDS_KEY, JSON.stringify(deduped));
  return deduped;
}

export async function loadJoinedBuddyUsernames(): Promise<string[]> {
  return readJson<string[]>(JOINED_BUDDY_USERNAMES_KEY, []);
}

export async function setJoinedBuddyUsernames(
  nextUsernames: string[],
): Promise<string[]> {
  const deduped = Array.from(
    new Set(
      nextUsernames
        .map((username) => normalizeUsername(username))
        .filter(Boolean),
    ),
  );
  await AsyncStorage.setItem(
    JOINED_BUDDY_USERNAMES_KEY,
    JSON.stringify(deduped),
  );
  return deduped;
}

export async function loadJoinedActivityPostIds(): Promise<string[]> {
  return readJson<string[]>(JOINED_ACTIVITY_POST_IDS_KEY, []);
}

export async function setJoinedActivityPostIds(
  nextIds: string[],
): Promise<string[]> {
  const deduped = Array.from(new Set(nextIds));
  await AsyncStorage.setItem(
    JOINED_ACTIVITY_POST_IDS_KEY,
    JSON.stringify(deduped),
  );
  return deduped;
}

export async function loadBuddyLikeContacts(): Promise<BuddyLikeContact[]> {
  return readJson<BuddyLikeContact[]>(BUDDY_LIKE_CONTACTS_KEY, []);
}

export async function appendBuddyLikeContact(
  entry: BuddyLikeContact,
): Promise<BuddyLikeContact[]> {
  const current = await loadBuddyLikeContacts();
  const peerKey = normalizeUsername(entry.peerUsername);
  const withoutPeer = current.filter(
    (c) => normalizeUsername(c.peerUsername) !== peerKey,
  );
  const next = [entry, ...withoutPeer].slice(0, 200);
  await AsyncStorage.setItem(BUDDY_LIKE_CONTACTS_KEY, JSON.stringify(next));
  return next;
}

export async function loadNotifications(): Promise<NotificationItem[]> {
  return readJson<NotificationItem[]>(NOTIFICATIONS_KEY, []);
}

export async function loadReadChatNotificationIds(): Promise<string[]> {
  return readJson<string[]>(READ_CHAT_NOTIFICATION_IDS_KEY, []);
}

export async function removeNotificationById(notificationId: string): Promise<number> {
  const trimmedId = notificationId.trim();
  if (!trimmedId) {
    return 0;
  }

  const [notifications, readIds] = await Promise.all([
    loadNotifications(),
    loadReadChatNotificationIds(),
  ]);

  const nextNotifications = notifications.filter((item) => item.id !== trimmedId);
  const nextReadIds = readIds.filter((id) => id !== trimmedId);
  const changed =
    nextNotifications.length !== notifications.length || nextReadIds.length !== readIds.length;

  if (!changed) {
    return 0;
  }

  await Promise.all([
    AsyncStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(nextNotifications)),
    AsyncStorage.setItem(READ_CHAT_NOTIFICATION_IDS_KEY, JSON.stringify(nextReadIds)),
  ]);
  emitNotificationChanges();
  return notifications.length - nextNotifications.length;
}

export async function markChatNotificationsReadByPeer(
  peerUsername: string,
): Promise<number> {
  const normalizedPeer = normalizeUsername(peerUsername);
  if (!normalizedPeer) {
    return 0;
  }

  const [notifications, readIds] = await Promise.all([
    loadNotifications(),
    loadReadChatNotificationIds(),
  ]);

  const peerNotificationIds = notifications
    .filter(
      (notification) =>
        notification.type === 'message' &&
        (notification.chatKind == null || notification.chatKind === 'buddy') &&
        normalizeUsername(notification.username) === normalizedPeer,
    )
    .map((notification) => notification.id);

  if (!peerNotificationIds.length) {
    return 0;
  }

  const liveIds = new Set(notifications.map((notification) => notification.id));
  const readSet = new Set(readIds);
  const newlyReadIds = peerNotificationIds.filter(
    (id) => !readSet.has(id) && liveIds.has(id),
  );
  const next = Array.from(new Set([...readIds, ...newlyReadIds])).filter((id) =>
    liveIds.has(id),
  );

  const nextSet = new Set(next);
  const changed =
    nextSet.size !== readIds.length || readIds.some((id) => !nextSet.has(id));

  if (!changed) {
    return 0;
  }

  await AsyncStorage.setItem(
    READ_CHAT_NOTIFICATION_IDS_KEY,
    JSON.stringify(next),
  );
  emitNotificationChanges();
  return newlyReadIds.length;
}

export async function markChatNotificationsReadByActivityId(
  activityId: string,
): Promise<number> {
  const normalizedActivityId = activityId.trim();
  if (!normalizedActivityId) {
    return 0;
  }

  const [notifications, readIds] = await Promise.all([
    loadNotifications(),
    loadReadChatNotificationIds(),
  ]);

  const activityNotificationIds = notifications
    .filter(
      (notification) =>
        notification.type === 'message' &&
        notification.chatKind === 'group' &&
        notification.chatThreadId?.trim() === normalizedActivityId,
    )
    .map((notification) => notification.id);

  if (!activityNotificationIds.length) {
    return 0;
  }

  const liveIds = new Set(notifications.map((notification) => notification.id));
  const readSet = new Set(readIds);
  const newlyReadIds = activityNotificationIds.filter(
    (id) => !readSet.has(id) && liveIds.has(id),
  );
  const next = Array.from(new Set([...readIds, ...newlyReadIds])).filter((id) =>
    liveIds.has(id),
  );

  const nextSet = new Set(next);
  const changed =
    nextSet.size !== readIds.length || readIds.some((id) => !nextSet.has(id));

  if (!changed) {
    return 0;
  }

  await AsyncStorage.setItem(
    READ_CHAT_NOTIFICATION_IDS_KEY,
    JSON.stringify(next),
  );
  emitNotificationChanges();
  return newlyReadIds.length;
}

export async function appendNotification(
  notification: NotificationItem,
  maxItems = 40,
): Promise<NotificationItem[]> {
  const current = await loadNotifications();
  const next = [notification, ...current.filter((item) => item.id !== notification.id)].slice(
    0,
    maxItems,
  );
  await AsyncStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(next));
  emitNotificationChanges();
  return next;
}

export async function loadBlockedUsernames(authUserId?: string | null): Promise<string[]> {
  const current = await readJson<string[]>(BLOCKED_USERNAMES_KEY, []);
  const normalizedLocal = Array.from(
    new Set(current.map((username) => normalizeUsername(username)).filter(Boolean)),
  );
  let normalized = normalizedLocal;

  if (isSupabaseConfigured) {
    const remote = await fetchBlockedUsernamesFromSupabase(authUserId);
    normalized = Array.from(new Set([...normalizedLocal, ...remote]));
  }

  if (
    normalized.length !== current.length ||
    current.some((username, index) => normalized[index] !== username)
  ) {
    await AsyncStorage.setItem(
      BLOCKED_USERNAMES_KEY,
      JSON.stringify(normalized),
    );
  }

  return normalized;
}

export async function blockUsername(
  username: string,
  authUserId?: string | null,
): Promise<string[]> {
  const normalized = normalizeUsername(username);
  if (!normalized) return loadBlockedUsernames(authUserId);

  const current = await loadBlockedUsernames(authUserId);
  const next = Array.from(new Set([...current, normalized]));
  await AsyncStorage.setItem(BLOCKED_USERNAMES_KEY, JSON.stringify(next));
  if (isSupabaseConfigured) {
    void blockUserInSupabase(normalized, { authUserId }).catch(() => {});
  }
  return next;
}

export async function unblockUsername(
  username: string,
  authUserId?: string | null,
): Promise<string[]> {
  const normalized = normalizeUsername(username);
  if (!normalized) return loadBlockedUsernames(authUserId);

  const current = await loadBlockedUsernames(authUserId);
  const next = current.filter((u) => u !== normalized);
  await AsyncStorage.setItem(BLOCKED_USERNAMES_KEY, JSON.stringify(next));
  if (isSupabaseConfigured) {
    void unblockUserInSupabase(normalized, authUserId).catch(() => {});
  }
  return next;
}

export async function loadSwipePassedPostIds(): Promise<string[]> {
  return readJson<string[]>(SWIPE_PASSED_POST_IDS_KEY, []);
}

export async function loadSwipeLikedPostIds(): Promise<string[]> {
  return readJson<string[]>(SWIPE_LIKED_POST_IDS_KEY, []);
}

export async function loadSwipeMatches(): Promise<SwipeMatch[]> {
  return readJson<SwipeMatch[]>(SWIPE_MATCHES_KEY, []);
}

export async function loadBuddyChatMessages(
  authUserId?: string | null,
): Promise<BuddyChatMessage[]> {
  if (!isSupabaseConfigured) {
    return [];
  }

  try {
    const [messages, blocked] = await Promise.all([
      fetchBuddyChatMessagesFromSupabase(authUserId),
      loadBlockedUsernames(authUserId),
    ]);
    const blockedSet = new Set(blocked);
    return messages.filter((message) => {
      const from = normalizeUsername(message.fromUsername);
      const to = normalizeUsername(message.toUsername);
      return !blockedSet.has(from) && !blockedSet.has(to);
    });
  } catch {
    return [];
  }
}

export async function appendBuddyChatMessage(
  message: BuddyChatMessage,
  authUserId?: string | null,
): Promise<void> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured.');
  }

  const synced = await insertBuddyChatMessageToSupabase(message, authUserId);
  if (!synced) {
    throw new Error('Could not save the message to Supabase.');
  }
}

/** Usernames who liked the viewer first (used to detect mutual match on swipe right). */
export async function loadSwipeIncomingUsernames(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(SWIPE_INCOMING_USERNAMES_KEY);
  if (raw == null) {
    await AsyncStorage.setItem(SWIPE_INCOMING_USERNAMES_KEY, JSON.stringify([]));
    return [];
  }
  const stored = await readJson<string[]>(SWIPE_INCOMING_USERNAMES_KEY, []);
  const filtered = stored.filter(
    (username) => !REMOVED_DEMO_INCOMING_USERNAMES.has(username),
  );
  if (filtered.length !== stored.length) {
    await AsyncStorage.setItem(
      SWIPE_INCOMING_USERNAMES_KEY,
      JSON.stringify(filtered),
    );
  }
  return filtered;
}

export async function recordSwipePassPost(postId: string): Promise<void> {
  const current = await loadSwipePassedPostIds();
  if (current.includes(postId)) return;
  await AsyncStorage.setItem(
    SWIPE_PASSED_POST_IDS_KEY,
    JSON.stringify([...current, postId]),
  );
}

async function loadDirectedLikes(): Promise<DirectedLike[]> {
  return readJson<DirectedLike[]>(SWIPE_DIRECTED_LIKES_KEY, []);
}

async function saveDirectedLikes(edges: DirectedLike[]): Promise<void> {
  await AsyncStorage.setItem(SWIPE_DIRECTED_LIKES_KEY, JSON.stringify(edges.slice(0, 500)));
}

type BuddyChatDbRow = {
  id: string;
  client_id: string;
  sender_user_id: string;
  sender_username: string;
  recipient_user_id: string;
  recipient_username: string;
  thread_key: string;
  body: string;
  created_at: string;
};

function buddyChatRowToMessage(row: BuddyChatDbRow): BuddyChatMessage {
  return {
    id: row.client_id || row.id,
    fromUsername: row.sender_username || 'user',
    toUsername: row.recipient_username || 'user',
    body: row.body || '',
    createdAt: new Date(row.created_at).getTime() || Date.now(),
  };
}

const BUDDY_CHAT_FETCH_LIMIT = 120;

async function fetchBuddyChatMessagesFromSupabase(
  authUserId?: string | null,
): Promise<BuddyChatMessage[]> {
  if (!isSupabaseConfigured) {
    return [];
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);

  if (!userId) {
    return [];
  }

  const { data, error } = await supabase
    .from('buddy_chat_messages')
    .select(
      `
      id,
      client_id,
      sender_user_id,
      sender_username,
      recipient_user_id,
      recipient_username,
      thread_key,
      body,
      created_at
    `,
    )
    .or(`sender_user_id.eq.${userId},recipient_user_id.eq.${userId}`)
    .order('created_at', { ascending: true })
    .limit(BUDDY_CHAT_FETCH_LIMIT);

  if (error) {
    throw new Error(error.message ?? 'Could not load buddy chats.');
  }

  return ((data ?? []) as BuddyChatDbRow[]).map((row) =>
    buddyChatRowToMessage(row),
  );
}

async function insertBuddyChatMessageToSupabase(
  message: BuddyChatMessage,
  authUserId?: string | null,
): Promise<boolean> {
  if (!isSupabaseConfigured) {
    return false;
  }

  const senderUserId = await resolveSupabaseAuthUserId(authUserId);

  if (!senderUserId) {
    return false;
  }

  const senderUsername = normalizeUsername(message.fromUsername);
  const recipientUsername = normalizeUsername(message.toUsername);
  const moderationCheck = moderateUserText(message.body);
  if (!moderationCheck.ok) {
    return false;
  }

  if (!senderUsername || !recipientUsername) {
    return false;
  }
  if (await isBlockedRelationship(recipientUsername, authUserId)) {
    return false;
  }

  const { data: senderRow } = await supabase
    .from('users')
    .select('username')
    .eq('id', senderUserId)
    .maybeSingle();

  const { data: recipientRow, error: recipientError } = await supabase
    .from('users')
    .select('id, username')
    .eq('username', recipientUsername)
    .maybeSingle();

  if (recipientError || !recipientRow?.id) {
    return false;
  }

  const recipientUserId = recipientRow.id as string;
  const threadKey = [senderUserId, recipientUserId].sort().join('::');
  const canonicalSenderUsername =
    typeof senderRow?.username === 'string' && senderRow.username.trim()
      ? senderRow.username.trim()
      : senderUsername;

  const { error } = await supabase.from('buddy_chat_messages').insert({
    client_id: message.id,
    sender_user_id: senderUserId,
    sender_username: canonicalSenderUsername,
    recipient_user_id: recipientUserId,
    recipient_username: recipientRow.username || recipientUsername,
    thread_key: threadKey,
    body: message.body.trim(),
    created_at: new Date(message.createdAt).toISOString(),
  });

  if (error) {
    return false;
  }

  return true;
}

async function deleteBuddyChatMessageFromSupabase(
  messageId: string,
  authUserId?: string | null,
): Promise<boolean> {
  if (!isSupabaseConfigured) {
    return false;
  }

  const senderUserId = await resolveSupabaseAuthUserId(authUserId);
  if (!senderUserId) {
    return false;
  }

  const trimmedId = messageId.trim();
  if (!trimmedId) {
    return false;
  }

  const { error } = await supabase
    .from('buddy_chat_messages')
    .delete()
    .eq('client_id', trimmedId)
    .eq('sender_user_id', senderUserId);

  return !error;
}

export async function deleteBuddyChatMessage(
  messageId: string,
  authUserId?: string | null,
): Promise<boolean> {
  if (!isSupabaseConfigured) {
    return false;
  }

  return deleteBuddyChatMessageFromSupabase(messageId, authUserId);
}

async function appendSwipeMatchRecord(post: BuddyPost): Promise<void> {
  const matches = await loadSwipeMatches();
  const exists = matches.some(
    (m) => m.peerUsername === post.username && m.postId === post.id,
  );
  if (exists) return;

  const entry: SwipeMatch = {
    peerUsername: post.username,
    postId: post.id,
    petName: post.petName,
    matchedAt: Date.now(),
  };
  await AsyncStorage.setItem(
    SWIPE_MATCHES_KEY,
    JSON.stringify([entry, ...matches].slice(0, 60)),
  );
}

/**
 * Swipe right: records a like. Match when:
 * - a stored incoming like says they liked you first, or
 * - a stored directed like exists from them to you (mutual like).
 */
export async function recordSwipeLikePost(
  post: BuddyPost,
  viewerUsername: string,
): Promise<{ matched: boolean }> {
  const me = viewerUsername.trim();
  const peer = post.username.trim();
  if (!me || !peer) {
    return { matched: false };
  }

  const liked = await loadSwipeLikedPostIds();
  if (!liked.includes(post.id)) {
    await AsyncStorage.setItem(SWIPE_LIKED_POST_IDS_KEY, JSON.stringify([...liked, post.id]));
  }

  const edges = await loadDirectedLikes();
  const hadTheirLike = edges.some((e) => e.from === peer && e.to === me);
  const hadMyLike = edges.some((e) => e.from === me && e.to === peer);

  if (!hadMyLike) {
    edges.push({ from: me, to: peer });
    await saveDirectedLikes(edges);
  }

  const incoming = await loadSwipeIncomingUsernames();
  const seedIdx = incoming.indexOf(peer);
  if (seedIdx >= 0) {
    incoming.splice(seedIdx, 1);
    await AsyncStorage.setItem(SWIPE_INCOMING_USERNAMES_KEY, JSON.stringify(incoming));
    await appendSwipeMatchRecord(post);
    return { matched: true };
  }

  if (hadTheirLike) {
    await appendSwipeMatchRecord(post);
    return { matched: true };
  }

  return { matched: false };
}

export async function canMessageBuddyUsername(peerUsername: string): Promise<boolean> {
  const trimmed = peerUsername.trim();
  if (!trimmed) return false;
  const matches = await loadSwipeMatches();
  return matches.some((m) => m.peerUsername === trimmed);
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const rawValue = await AsyncStorage.getItem(key);
    if (!rawValue) {
      return fallback;
    }

    return JSON.parse(rawValue) as T;
  } catch {
    return fallback;
  }
}
