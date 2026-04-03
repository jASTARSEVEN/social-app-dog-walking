import type { ActivityItem, BuddyPost } from '../types';
import { isSupabaseConfigured, supabase } from './supabase';

export type CommunityActivityStatus = 'draft' | 'published';

export type UpsertCommunityActivityPayload = {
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
};

export type InsertActivityResult =
  | { ok: true; id: string }
  | { ok: false; message: string };

function slugToLabel(raw: string | null | undefined, fallback: string): string {
  if (raw == null || !String(raw).trim()) return fallback;
  return String(raw)
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

type ActivityAuthorJoin = { username: string; avatar: string } | null;

type ActivityRowWithAuthor = {
  id: string;
  user_id: string;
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
  users: ActivityAuthorJoin | ActivityAuthorJoin[];
};

function authorFromRow(row: ActivityRowWithAuthor): { username: string; avatar: string } {
  const raw = row.users;
  if (!raw) return { username: 'user', avatar: '' };
  const u = Array.isArray(raw) ? raw[0] : raw;
  if (!u) return { username: 'user', avatar: '' };
  return {
    username: u.username || 'user',
    avatar: u.avatar?.trim() ?? '',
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
    image: row.image_url?.trim() || undefined,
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
    posted: 'Community',
    pace: 'Meetup',
  };
}

export async function insertCommunityActivityToSupabase(
  payload: UpsertCommunityActivityPayload,
): Promise<InsertActivityResult> {
  if (!isSupabaseConfigured) {
    return { ok: false, message: 'Supabase is not configured.' };
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.user) {
    return { ok: false, message: 'Sign in to save activities.' };
  }

  const { data, error } = await supabase
    .from('community_activities')
    .insert({
      user_id: session.user.id,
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
    })
    .select('id')
    .single();

  if (error) {
    return {
      ok: false,
      message: error.message ?? 'Could not save this activity.',
    };
  }

  return { ok: true, id: data.id as string };
}

export type FetchActivitiesResult =
  | { ok: true; items: ActivityItem[] }
  | { ok: false; message: string };

export async function fetchPublishedCommunityActivitiesFromSupabase(): Promise<FetchActivitiesResult> {
  if (!isSupabaseConfigured) {
    return { ok: true, items: [] };
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.user) {
    return { ok: true, items: [] };
  }

  const { data, error } = await supabase
    .from('community_activities')
    .select(
      `
      id,
      user_id,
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
      users ( username, avatar )
    `,
    )
    .eq('status', 'published')
    .order('created_at', { ascending: false });

  if (error) {
    return {
      ok: false,
      message: error.message ?? 'Could not load activities.',
    };
  }

  const rows = (data ?? []) as ActivityRowWithAuthor[];
  return { ok: true, items: rows.map(mapActivityRowToItem) };
}
