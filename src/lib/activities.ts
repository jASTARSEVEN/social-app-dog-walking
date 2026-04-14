import type { ActivityItem, BuddyPost, Pet } from '../types';
import {
  isSupabaseConfigured,
  resolveSupabaseAuthUserId,
  supabase,
} from './supabase';
import { fetchBlockedUsernamesFromSupabase, moderateUserText } from './moderation';
import { normalizeUsername } from '../username';

export type CommunityPostKind = 'activity' | 'buddy';
export type CommunityActivityStatus = 'draft' | 'published';

export type UpsertCommunityActivityPayload = {
  kind: CommunityPostKind;
  status: CommunityActivityStatus;
  title: string;
  activityType?: string;
  description?: string;
  activityDate?: string;
  activityTime?: string;
  locationText: string;
  latitude?: number | null;
  longitude?: number | null;
  maxParticipants?: number | null;
  petRequirements?: string;
  imageUrl?: string;
  isPublic: boolean;
  metadata?: Record<string, unknown>;
};

export type InsertActivityResult =
  | { ok: true; id: string }
  | { ok: false; message: string };
export type DeleteCommunityPostResult =
  | { ok: true }
  | { ok: false; message: string };

function slugToLabel(raw: string | null | undefined, fallback: string): string {
  if (raw == null || !String(raw).trim()) return fallback;
  return String(raw)
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

type ActivityAuthorJoin = {
  username: string;
  avatar: string;
  pets?: Pet[] | null;
} | null;

type ActivityRowWithAuthor = {
  id: string;
  user_id: string;
  kind: CommunityPostKind;
  title: string;
  activity_type: string | null;
  description: string | null;
  activity_date: string | null;
  activity_time: string | null;
  location_text: string;
  latitude: number | null;
  longitude: number | null;
  max_participants: number | null;
  pet_requirements: string | null;
  image_url: string | null;
  is_public: boolean;
  status: string;
  current_participants: number;
  created_at: string;
  metadata: Record<string, unknown> | null;
  users: ActivityAuthorJoin | ActivityAuthorJoin[];
};

function authorFromRow(
  row: ActivityRowWithAuthor,
): { username: string; avatar: string; pets: Pet[] } {
  const raw = row.users;
  if (!raw) return { username: 'user', avatar: '', pets: [] };
  const u = Array.isArray(raw) ? raw[0] : raw;
  if (!u) return { username: 'user', avatar: '', pets: [] };
  return {
    username: u.username || 'user',
    avatar: u.avatar?.trim() ?? '',
    pets: Array.isArray(u.pets) ? u.pets : [],
  };
}

function distanceLabel(
  lat: number | null,
  lng: number | null,
  createdAt: string,
): string {
  if (lat != null && lng != null) return 'Map pinned';
  const t = new Date(createdAt).getTime();
  if (!Number.isNaN(t) && Date.now() - t < 86_400_000) return 'New';
  return 'Local';
}

function formatRelativeDiscoveryTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return 'Community';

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

function metadataFromRow(row: ActivityRowWithAuthor): Record<string, unknown> {
  return row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
    ? row.metadata
    : {};
}

function metadataString(
  metadata: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = metadata[key];
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

export function mapActivityRowToItem(row: ActivityRowWithAuthor): ActivityItem {
  const { username, avatar } = authorFromRow(row);
  const max = row.max_participants;
  return {
    id: row.id,
    title: row.title || 'Untitled activity',
    type: slugToLabel(row.activity_type, 'Event'),
    organizer: username,
    organizerAvatar: avatar,
    date: row.activity_date?.trim() || 'TBD',
    time: row.activity_time?.trim() || 'TBD',
    location: row.location_text?.trim() || 'Location TBD',
    description: row.description?.trim() || '',
    maxParticipants: max != null && max > 0 ? max : 20,
    currentParticipants: Math.max(1, row.current_participants ?? 1),
    petRequirement: slugToLabel(row.pet_requirements, 'All pets welcome'),
    distance: distanceLabel(row.latitude, row.longitude, row.created_at),
    latitude: row.latitude,
    longitude: row.longitude,
    image: row.image_url?.trim() || undefined,
  };
}

export function mapBuddyRowToPost(row: ActivityRowWithAuthor): BuddyPost {
  const { username, avatar, pets } = authorFromRow(row);
  const metadata = metadataFromRow(row);
  const firstPet = pets[0];

  const petImage =
    metadataString(metadata, 'petImage') ||
    row.image_url?.trim() ||
    firstPet?.image?.trim() ||
    avatar;

  return {
    id: row.id,
    username,
    userAvatar: avatar,
    petImage: petImage || undefined,
    petName:
      metadataString(metadata, 'petName') ||
      firstPet?.name?.trim() ||
      'Your pet',
    petBreed:
      metadataString(metadata, 'petBreed') ||
      firstPet?.breed?.trim() ||
      'Companion pet',
    petSize: metadataString(metadata, 'petSize') || 'Flexible',
    location: row.location_text?.trim() || 'Location TBD',
    time: metadataString(metadata, 'walkTime') || row.activity_time?.trim() || 'TBD',
    date:
      metadataString(metadata, 'daysLabel') ||
      row.activity_date?.trim() ||
      'TBD',
    message: row.description?.trim() || '',
    distance:
      metadataString(metadata, 'travelDistanceLabel') ||
      distanceLabel(row.latitude, row.longitude, row.created_at),
    latitude: row.latitude,
    longitude: row.longitude,
    posted: metadataString(metadata, 'postedLabel') || formatRelativeDiscoveryTime(row.created_at),
    pace: metadataString(metadata, 'paceLabel') || 'Flexible',
  };
}

/** Map a community activity into the Find → Buddies card shape (same Supabase source as Activities). */
export function activityItemToBuddyPost(item: ActivityItem): BuddyPost {
  return {
    id: item.id,
    username: item.organizer,
    userAvatar: item.organizerAvatar,
    petImage: item.image,
    petName: item.title,
    petBreed: item.type,
    petSize: item.petRequirement,
    location: item.location,
    time: item.time,
    date: item.date,
    message: item.description,
    distance: item.distance,
    latitude: item.latitude,
    longitude: item.longitude,
    posted: 'Community',
    pace: 'Meetup',
  };
}

export async function insertCommunityDiscoveryPostToSupabase(
  payload: UpsertCommunityActivityPayload,
  authUserId?: string | null,
): Promise<InsertActivityResult> {
  const moderationCandidates = [
    payload.title,
    payload.description ?? '',
    payload.locationText,
    payload.petRequirements ?? '',
  ];
  for (const field of moderationCandidates) {
    const moderationCheck = moderateUserText(field);
    if (!moderationCheck.ok) {
      return moderationCheck;
    }
  }

  if (!isSupabaseConfigured) {
    return { ok: false, message: 'Supabase is not configured.' };
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);

  if (!userId) {
    return { ok: false, message: 'Sign in to save this post.' };
  }

  const { data, error } = await supabase
    .from('community_activities')
    .insert({
      user_id: userId,
      kind: payload.kind,
      title: payload.title,
      activity_type: payload.activityType ?? null,
      description: payload.description ?? null,
      activity_date: payload.activityDate ?? null,
      activity_time: payload.activityTime ?? null,
      location_text: payload.locationText,
      latitude: payload.latitude ?? null,
      longitude: payload.longitude ?? null,
      max_participants: payload.maxParticipants ?? null,
      pet_requirements: payload.petRequirements ?? null,
      image_url: payload.imageUrl ?? null,
      is_public: payload.isPublic,
      status: payload.status,
      metadata: payload.metadata ?? {},
    })
    .select('id')
    .single();

  if (error) {
    return {
      ok: false,
      message: error.message ?? 'Could not save this post.',
    };
  }

  return { ok: true, id: data.id as string };
}

export async function insertCommunityActivityToSupabase(
  payload: UpsertCommunityActivityPayload,
  authUserId?: string | null,
): Promise<InsertActivityResult> {
  return insertCommunityDiscoveryPostToSupabase(payload, authUserId);
}

export async function deleteCommunityDiscoveryPostFromSupabase(
  postId: string,
  authUserId?: string | null,
): Promise<DeleteCommunityPostResult> {
  if (!isSupabaseConfigured) {
    return { ok: true };
  }

  const trimmedPostId = postId.trim();
  if (!trimmedPostId) {
    return { ok: false, message: 'Invalid post id.' };
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) {
    return { ok: false, message: 'Sign in to delete this post.' };
  }

  const { error } = await supabase
    .from('community_activities')
    .delete()
    .eq('id', trimmedPostId)
    .eq('user_id', userId);

  if (error) {
    return {
      ok: false,
      message: error.message ?? 'Could not delete this post.',
    };
  }

  return { ok: true };
}

export type FetchDiscoveryResult =
  | { ok: true; activityItems: ActivityItem[]; buddyPosts: BuddyPost[] }
  | { ok: false; message: string };

/** Cap rows and avoid `users.pets` (JSONB) in the embed — it duplicates huge blobs per post and can yield 10MB+ responses. */
const COMMUNITY_DISCOVERY_FETCH_LIMIT = 250;

export async function fetchPublishedCommunityDiscoveryFromSupabase(
  authUserId?: string | null,
): Promise<FetchDiscoveryResult> {
  if (!isSupabaseConfigured) {
    return { ok: true, activityItems: [], buddyPosts: [] };
  }

  const { data, error } = await supabase
    .from('community_activities')
    .select(
      `
      id,
      user_id,
      kind,
      title,
      activity_type,
      description,
      activity_date,
      activity_time,
      location_text,
      latitude,
      longitude,
      max_participants,
      pet_requirements,
      image_url,
      is_public,
      status,
      current_participants,
      created_at,
      metadata,
      users ( username, avatar )
    `,
    )
    .eq('status', 'published')
    .order('created_at', { ascending: false })
    .limit(COMMUNITY_DISCOVERY_FETCH_LIMIT);

  if (error) {
    return {
      ok: false,
      message: error.message ?? 'Could not load discovery posts.',
    };
  }

  const rows = (data ?? []) as ActivityRowWithAuthor[];
  const blockedSet = new Set(
    (await fetchBlockedUsernamesFromSupabase(authUserId)).map((u) => normalizeUsername(u)),
  );
  const visibleRows = rows.filter((row) => {
    const author = authorFromRow(row);
    return !blockedSet.has(normalizeUsername(author.username));
  });
  const activityItems = visibleRows
    .filter((row) => row.kind === 'activity')
    .map(mapActivityRowToItem);
  const buddyPosts = visibleRows
    .filter((row) => row.kind === 'buddy')
    .map(mapBuddyRowToPost);
  return { ok: true, activityItems, buddyPosts };
}

export type FetchActivitiesResult =
  | { ok: true; items: ActivityItem[] }
  | { ok: false; message: string };

export async function fetchPublishedCommunityActivitiesFromSupabase(
  authUserId?: string | null,
): Promise<FetchActivitiesResult> {
  const result = await fetchPublishedCommunityDiscoveryFromSupabase(authUserId);
  if (!result.ok) {
    return result;
  }

  return { ok: true, items: result.activityItems };
}
