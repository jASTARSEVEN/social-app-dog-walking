import AsyncStorage from '@react-native-async-storage/async-storage';
import { MapMarker, NotificationItem, WalkHistoryEntry } from './types';
import { isSupabaseConfigured, supabase } from './lib/supabase';

const WALK_HISTORY_KEY = 'pawchio_walk_history';
const CUSTOM_MAP_MARKERS_KEY = 'pawchio_custom_map_markers';
const JOINED_BUDDY_POST_IDS_KEY = 'pawchio_joined_buddy_post_ids';
const NOTIFICATIONS_KEY = 'pawchio_notifications';
const BLOCKED_USERNAMES_KEY = 'pawchio_blocked_usernames';

export async function loadWalkHistory(): Promise<WalkHistoryEntry[]> {
  const local = await readJson<WalkHistoryEntry[]>(WALK_HISTORY_KEY, []);

  if (!isSupabaseConfigured) {
    return local;
  }

  try {
    const remote = await fetchWalkHistoryFromSupabase();
    return mergeByIdAndSortByEndedAtDesc(local, remote);
  } catch {
    return local;
  }
}

export async function appendWalkHistory(
  entry: WalkHistoryEntry,
): Promise<WalkHistoryEntry[]> {
  const current = await loadWalkHistory();
  const next = [entry, ...current.filter((e) => e.id !== entry.id)].slice(0, 24);
  await AsyncStorage.setItem(WALK_HISTORY_KEY, JSON.stringify(next));

  // Best-effort sync to Supabase; the prototype continues to work offline.
  void insertWalkHistoryEntryToSupabase(entry).catch(() => {});

  return next;
}

export async function loadCustomMapMarkers(): Promise<MapMarker[]> {
  const local = await readJson<MapMarker[]>(CUSTOM_MAP_MARKERS_KEY, []);

  if (!isSupabaseConfigured) {
    return local;
  }

  try {
    const remote = await fetchCustomMapMarkersFromSupabase();
    return mergeByIdAndDedup(local, remote).slice(0, 200);
  } catch {
    return local;
  }
}

export async function appendCustomMapMarker(
  marker: MapMarker,
): Promise<MapMarker[]> {
  const current = await loadCustomMapMarkers();
  const next = [marker, ...current.filter((m) => m.id !== marker.id)];
  await AsyncStorage.setItem(CUSTOM_MAP_MARKERS_KEY, JSON.stringify(next));

  // Best-effort sync to Supabase; keep local cache as source of truth for immediate UI updates.
  void insertCustomMapMarkerToSupabase(marker).catch(() => {});

  return next;
}

async function fetchWalkHistoryFromSupabase(): Promise<WalkHistoryEntry[]> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.user) return [];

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
    .eq('user_id', session.user.id)
    .order('ended_at', { ascending: false })
    .limit(24);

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

async function insertWalkHistoryEntryToSupabase(entry: WalkHistoryEntry) {
  if (!isSupabaseConfigured) return;

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.user) return;

  // The migrations in `supabase/migrations` create the `public.walks` table.
  const { error } = await supabase.from('walks').insert({
    user_id: session.user.id,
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

async function fetchCustomMapMarkersFromSupabase(): Promise<MapMarker[]> {
  const { data, error } = await supabase
    .from('custom_map_markers')
    .select(
      `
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

  if (error) return [];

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

async function insertCustomMapMarkerToSupabase(marker: MapMarker) {
  if (!isSupabaseConfigured) return;

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.user) return;

  const { error } = await supabase.from('custom_map_markers').insert({
    user_id: session.user.id,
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
    return;
  }
}

function mergeByIdAndDedup(left: MapMarker[], right: MapMarker[]) {
  const map = new Map<string, MapMarker>();
  for (const item of [...right, ...left]) {
    if (!item?.id) continue;
    map.set(item.id, item);
  }
  return Array.from(map.values());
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

export async function loadNotifications(): Promise<NotificationItem[]> {
  return readJson<NotificationItem[]>(NOTIFICATIONS_KEY, []);
}

export async function appendNotification(
  notification: NotificationItem,
  maxItems = 40,
): Promise<NotificationItem[]> {
  const current = await loadNotifications();
  const next = [notification, ...current].slice(0, maxItems);
  await AsyncStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(next));
  return next;
}

export async function loadBlockedUsernames(): Promise<string[]> {
  return readJson<string[]>(BLOCKED_USERNAMES_KEY, []);
}

export async function blockUsername(username: string): Promise<string[]> {
  const trimmed = username.trim();
  if (!trimmed) return loadBlockedUsernames();

  const current = await loadBlockedUsernames();
  const next = Array.from(new Set([...current, trimmed]));
  await AsyncStorage.setItem(BLOCKED_USERNAMES_KEY, JSON.stringify(next));
  return next;
}

export async function unblockUsername(username: string): Promise<string[]> {
  const trimmed = username.trim();
  if (!trimmed) return loadBlockedUsernames();

  const current = await loadBlockedUsernames();
  const next = current.filter((u) => u !== trimmed);
  await AsyncStorage.setItem(BLOCKED_USERNAMES_KEY, JSON.stringify(next));
  return next;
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
