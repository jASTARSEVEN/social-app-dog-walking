export type BottomTab = 'home' | 'find' | 'chat' | 'map' | 'profile';
export type AppTab = BottomTab | 'search' | 'notifications';
export type DistanceUnit = 'mi' | 'km' | 'm';
export type EnvironmentStyle = 'cozy_morning' | 'forest_trail' | 'sunset_park' | 'night_walk';

export interface Coordinate {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  speed?: number | null;
  heading?: number | null;
  timestamp?: number | null;
}

export interface Education {
  degree: string;
  school: string;
  year?: string;
}

export interface Occupation {
  title: string;
  company: string;
}

export interface Pet {
  id: string;
  name: string;
  breed: string;
  age: string;
  image: string;
  bio: string;
}

export type PostCommentItem = {
  id: string;
  author: string;
  body: string;
  /** Supabase auth user id of the commenter when loaded from the feed. */
  authorUserId?: string;
};

export interface Post {
  id: string;
  username: string;
  /** Supabase `auth.users` id of the author; used to block liking your own post. */
  authorUserId?: string;
  userAvatar: string;
  petName: string;
  image: string;
  caption: string;
  likes: number;
  /** Saved / bookmarked flag from `posts.bookmark` when using Supabase. */
  bookmark?: boolean;
  /** Number of comments (from Supabase JSON array length). */
  comments: number;
  /** Parsed from `posts.comments` JSON text when using Supabase. */
  commentList?: PostCommentItem[];
  timestamp: string;
}

export interface UserProfile {
  username: string;
  avatar: string;
  bio: string;
  posts: number;
  followers: number;
  following: number;
  pets: Pet[];
  education?: Education;
  occupation?: Occupation;
}

export interface NotificationItem {
  id: string;
  type: 'like' | 'comment' | 'follow' | 'message';
  username: string;
  userAvatar: string;
  message: string;
  timestamp: string;
  postImage?: string;
  chatKind?: 'buddy' | 'group';
  chatThreadId?: string;
}

export interface BuddyPost {
  id: string;
  username: string;
  userAvatar: string;
  petName: string;
  petBreed: string;
  petSize: string;
  /** Pet photo for swipe / discovery cards (optional for older stored posts). */
  petImage?: string;
  location: string;
  time: string;
  date: string;
  message: string;
  distance: string;
  latitude?: number | null;
  longitude?: number | null;
  posted: string;
  pace: string;
}

export interface BuddyChatMessage {
  id: string;
  fromUsername: string;
  toUsername: string;
  body: string;
  createdAt: number;
}

/** Group thread message (Find → Activities you joined). */
export interface GroupChatMessage {
  id: string;
  activityId: string;
  fromUsername: string;
  body: string;
  createdAt: number;
}

/** Buddy appears in Chat after swipe-right like (1:1), not from Join Walk. */
export type BuddyLikeContact = {
  postId: string;
  peerUsername: string;
  peerAvatar?: string;
  likedAt: number;
};

/** Recorded when two users mutually like each other (swipe match). */
export interface SwipeMatch {
  peerUsername: string;
  postId: string;
  petName: string;
  matchedAt: number;
}

export interface ActivityItem {
  id: string;
  title: string;
  type: string;
  organizer: string;
  organizerAvatar: string;
  date: string;
  time: string;
  location: string;
  description: string;
  maxParticipants: number;
  currentParticipants: number;
  petRequirement: string;
  distance: string;
  latitude?: number | null;
  longitude?: number | null;
  image?: string;
}

export type MapMarkerType =
  | 'restaurant'
  | 'hotel'
  | 'park'
  | 'water'
  | 'warning';

export interface MapMarker {
  id: string;
  name: string;
  type: MapMarkerType;
  lat: number;
  lng: number;
  rating: number;
  reviews: number;
  distance: string;
  description: string;
  facilities: string[];
  /** Supabase auth user id of who added the pin (for delete permission). */
  createdByUserId?: string | null;
}

export interface WalkHistoryEntry {
  id: string;
  startedAt: string;
  endedAt: string;
  distanceMeters: number;
  durationSeconds: number;
  calories: number;
  /** Derived from the walk (e.g. points per km + completion bonus). */
  pointsEarned?: number;
  route: Coordinate[];
  /** Optional user-entered notes (not yet exposed in the current UI prototype). */
  notes?: string;
  /** Optional user-added photo URIs (not yet exposed in the current UI prototype). */
  photos?: string[];
}

export interface Achievement {
  id: number;
  name: string;
  description: string;
  icon: string;
  unlocked: boolean;
  progress?: number;
  target?: number;
}

export interface ChartPoint {
  label: string;
  value: number;
}
