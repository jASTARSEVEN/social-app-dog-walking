import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as ImagePicker from 'expo-image-picker';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Compass,
  Dog,
  Droplets,
  Filter,
  Hotel,
  Image as ImageIcon,
  Clock,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Search,
  Send,
  Star,
  Trash2,
  Trees,
  Users,
  Utensils,
  X,
} from 'lucide-react-native';
import {
  confirmAppAction,
  copyTextToClipboard,
  openMapDirections,
  shareContent,
  showAppNotice,
} from '../actions';
import { AppMap, type AppMapMarker } from '../components/AppMap';
import { uniqueImageUris } from '../defaults';
import {
  distanceBetweenMeters,
  formatDistanceFromMeters,
  formatCoordinateLabel,
  reverseGeocodeCoordinate,
} from '../location';
import { useGpsLocation } from '../useGpsLocation';
import { useApproximateWebLocation } from '../useApproximateWebLocation';
import {
  appendCustomMapMarker,
  appendBuddyChatMessage,
  appendNotification,
  deleteBuddyChatMessage as deleteBuddyChatMessageFromStorage,
  removeCustomMapMarker,
  removeNotificationById,
  loadJoinedBuddyPostIds,
  loadJoinedBuddyUsernames,
  loadBuddyChatMessages,
  loadNotifications,
  loadCustomMapMarkers,
  loadSwipeIncomingUsernames,
  loadSwipeLikedPostIds,
  loadSwipeMatches,
  loadSwipePassedPostIds,
  markChatNotificationsReadByActivityId,
  markChatNotificationsReadByPeer,
  subscribeNotificationChanges,
  recordSwipeLikePost,
  recordSwipePassPost,
  loadJoinedActivityPostIds,
  setJoinedActivityPostIds,
  setJoinedBuddyPostIds,
  setJoinedBuddyUsernames,
  blockUsername,
  loadBlockedUsernames,
  subscribeBlockedUsernamesChanges,
} from '../localPersistence';
import { colors, layout, radius, shadows, spacing, typography } from '../theme';
import {
  deleteCommunityDiscoveryPostFromSupabase,
  fetchPublishedCommunityDiscoveryFromSupabase,
  insertCommunityDiscoveryPostToSupabase,
} from '../lib/activities';
import {
  fetchBuddyLikeContactsMerged,
  recordBuddySwipeLikeForChat,
} from '../lib/discoveryBuddyLikes';
import {
  deleteDiscoveryJoin,
  fetchJoinedGroupActivitiesForChat,
  fetchMyDiscoveryJoinedActivityIds,
  insertDiscoveryJoin,
  invalidateDiscoveryJoinsReadCache,
} from '../lib/discoveryJoins';
import {
  appendActivityGroupMessage,
  deleteActivityGroupMessage as deleteGroupChatMessageFromStorage,
  fetchActivityGroupMessages,
  mapRealtimeGroupChatMessage,
} from '../lib/groupChat';
import { submitContentReport } from '../lib/contentReports';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { validateUserGeneratedText } from '../lib/textSafety';
import { ChatMessageBubble } from '../components/ChatMessageBubble';
import {
  ActivityItem,
  BuddyLikeContact,
  BuddyPost,
  BuddyChatMessage,
  GroupChatMessage,
  Coordinate,
  MapMarker,
  MapMarkerType,
  NotificationItem,
  Post,
  AppTab,
  UserProfile,
} from '../types';
import { SwipeBuddyDeck } from '../components/SwipeBuddyDeck';
import { emitAppNotice } from '../noticeBus';
import {
  AppButton,
  AppModal,
  Avatar,
  Badge,
  Card,
  AppHeader,
  InfoBanner,
  InputField,
  LoadingStateCard,
  ScreenScrollView,
  SelectField,
  SegmentedTabs,
  ToggleRow,
  Chip,
} from '../ui';

const EVENT_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function getStartOfLocalDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function getStartOfLocalMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(date: Date, amount: number) {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

function parseEventDate(value: string) {
  const trimmedValue = value.trim();
  const match = EVENT_DATE_PATTERN.exec(trimmedValue);
  if (!match) {
    return null;
  }

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const parsedDate = new Date(year, month - 1, day);

  if (
    parsedDate.getFullYear() !== year ||
    parsedDate.getMonth() !== month - 1 ||
    parsedDate.getDate() !== day
  ) {
    return null;
  }

  return getStartOfLocalDay(parsedDate);
}

function formatEventDateValue(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatEventDateLabel(value: string) {
  const parsedDate = parseEventDate(value);
  if (!parsedDate) {
    return 'YYYY-MM-DD';
  }

  return parsedDate.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function buildCalendarDays(monthCursor: Date) {
  const monthStart = getStartOfLocalMonth(monthCursor);
  const calendarStart = new Date(monthStart);
  calendarStart.setDate(monthStart.getDate() - monthStart.getDay());
  const today = getStartOfLocalDay(new Date());

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(calendarStart);
    date.setDate(calendarStart.getDate() + index);
    const normalizedDate = getStartOfLocalDay(date);

    return {
      key: formatEventDateValue(normalizedDate),
      date: normalizedDate,
      label: `${normalizedDate.getDate()}`,
      isCurrentMonth: normalizedDate.getMonth() === monthCursor.getMonth(),
      isDisabled: normalizedDate.getTime() < today.getTime(),
    };
  });
}

function getEventDateError(value: string) {
  const trimmedValue = value.trim();
  if (!trimmedValue) {
    return 'Enter a date in YYYY-MM-DD format.';
  }

  const match = EVENT_DATE_PATTERN.exec(trimmedValue);
  if (!match) {
    return 'Use the YYYY-MM-DD format.';
  }

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const parsedDate = new Date(year, month - 1, day);

  if (
    parsedDate.getFullYear() !== year ||
    parsedDate.getMonth() !== month - 1 ||
    parsedDate.getDate() !== day
  ) {
    return 'Enter a real calendar date.';
  }

  if (getStartOfLocalDay(parsedDate) < getStartOfLocalDay(new Date())) {
    return 'Choose today or a future date.';
  }

  return null;
}

function normalizeUsername(username: string) {
  return username.trim().toLowerCase();
}

function isSameUsername(left: string, right: string) {
  return normalizeUsername(left) === normalizeUsername(right);
}

function getBuddyChatThreadKey(viewerUsername: string, peerUsername: string) {
  return [normalizeUsername(viewerUsername), normalizeUsername(peerUsername)].sort().join('::');
}

function parseNearbyRadiusMiles(distanceLabel: string) {
  const match = distanceLabel
    .trim()
    .match(/^(\d+(?:\.\d+)?)\s*(?:mi|mile|miles)(?:\s+(?:radius|away))?$/i);
  if (!match) return null;

  const miles = Number(match[1]);
  return Number.isFinite(miles) ? miles : null;
}

function isNearbyBuddyDistance(distanceLabel: string) {
  const miles = parseNearbyRadiusMiles(distanceLabel);
  return miles != null && miles <= 3;
}

function isNearbyActivityDistance(distanceLabel: string) {
  const normalized = distanceLabel.trim().toLowerCase();
  if (normalized === 'map pinned') {
    return true;
  }

  const miles = parseNearbyRadiusMiles(distanceLabel);
  return miles != null && miles <= 3;
}

function formatActivityDistanceLabel(
  activity: ActivityItem,
  userLocation?: Coordinate | null,
) {
  if (
    userLocation &&
    typeof activity.latitude === 'number' &&
    typeof activity.longitude === 'number'
  ) {
    const meters = distanceBetweenMeters(userLocation, {
      latitude: activity.latitude,
      longitude: activity.longitude,
    });
    const miles = meters / 1609.344;
    const displayValue = Number(miles < 10 ? miles.toFixed(1) : Math.round(miles));
    const unit = displayValue === 1 ? 'mile' : 'miles';
    return `${displayValue} ${unit} away`;
  }

  return activity.distance;
}

function formatBuddyDistanceLabel(post: BuddyPost, userLocation?: Coordinate | null) {
  if (
    userLocation &&
    typeof post.latitude === 'number' &&
    typeof post.longitude === 'number'
  ) {
    const meters = distanceBetweenMeters(userLocation, {
      latitude: post.latitude,
      longitude: post.longitude,
    });
    const miles = meters / 1609.344;
    const displayValue = Number(miles < 10 ? miles.toFixed(1) : Math.round(miles));
    const unit = displayValue === 1 ? 'mile' : 'miles';
    return `${displayValue} ${unit} away`;
  }

  return post.distance;
}

function deriveJoinedBuddyUsernames(
  joinedIds: string[],
  posts: BuddyPost[],
): string[] {
  const joinedIdSet = new Set(joinedIds);
  return Array.from(
    new Set(
      posts
        .filter((post) => joinedIdSet.has(post.id))
        .map((post) => normalizeUsername(post.username))
        .filter(Boolean),
    ),
  );
}

function mapRealtimeBuddyChatMessage(row: Record<string, unknown>): BuddyChatMessage | null {
  const id =
    typeof row.client_id === 'string' && row.client_id.trim()
      ? row.client_id.trim()
      : typeof row.id === 'string'
        ? row.id.trim()
        : '';
  const fromUsername =
    typeof row.sender_username === 'string' ? row.sender_username.trim() : '';
  const toUsername =
    typeof row.recipient_username === 'string' ? row.recipient_username.trim() : '';
  const body = typeof row.body === 'string' ? row.body.trim() : '';
  if (!id || !fromUsername || !toUsername || !body) {
    return null;
  }

  const createdAt =
    typeof row.created_at === 'string'
      ? new Date(row.created_at).getTime()
      : typeof row.created_at === 'number'
        ? row.created_at
        : Date.now();

  return {
    id,
    fromUsername,
    toUsername,
    body,
    createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
  };
}

function getRealtimeChatMessageId(row: Record<string, unknown>) {
  const clientId = typeof row.client_id === 'string' ? row.client_id.trim() : '';
  if (clientId) {
    return clientId;
  }

  return typeof row.id === 'string' ? row.id.trim() : '';
}

function formatChatMessageTime(timestamp: number) {
  const then = new Date(timestamp).getTime();
  if (Number.isNaN(then)) return '';

  const sec = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (sec < 45) return 'Just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

type DraftMapLocation = {
  lat: number;
  lng: number;
  label: string;
};

const TIME_PICKER_INTERVAL_MINUTES = 30;
const TIME_PICKER_OPTIONS = buildTimeOptions(TIME_PICKER_INTERVAL_MINUTES);
const APPROXIMATE_WEB_LOCATION_MESSAGE =
  'This web deployment is not using HTTPS, so Pawchio is showing an approximate location from your IP address instead of exact GPS.';
const APPROXIMATE_WEB_LOCATION_LOADING_MESSAGE =
  'Checking for a rough IP-based location while exact web GPS is blocked on this deployment.';

function createDraftMapLocation(
  coordinate: Coordinate,
  nextLabel?: string,
): DraftMapLocation {
  return {
    lat: coordinate.latitude,
    lng: coordinate.longitude,
    label: nextLabel?.trim() ? nextLabel : formatCoordinateLabel(coordinate),
  };
}

async function hydrateDraftMapLocation(
  coordinate: Coordinate,
  requestRef: React.MutableRefObject<number>,
  setDraftLocation: React.Dispatch<React.SetStateAction<DraftMapLocation | null>>,
  setLocationText: React.Dispatch<React.SetStateAction<string>>,
): Promise<void> {
  const requestId = requestRef.current + 1;
  requestRef.current = requestId;

  const nextDraftLocation = createDraftMapLocation(coordinate);
  setDraftLocation(nextDraftLocation);
  setLocationText(nextDraftLocation.label);

  const label = await reverseGeocodeCoordinate(coordinate);
  if (requestRef.current !== requestId) {
    return;
  }

  setDraftLocation((current) => {
    if (
      !current ||
      current.lat !== nextDraftLocation.lat ||
      current.lng !== nextDraftLocation.lng
    ) {
      return current;
    }

    return {
      ...current,
      label,
    };
  });

  setLocationText((current) =>
    current.trim() && current !== nextDraftLocation.label ? current : label,
  );
}

function formatTimeFromMinutes(totalMinutes: number) {
  const normalizedMinutes = ((totalMinutes % 1440) + 1440) % 1440;
  const hours24 = Math.floor(normalizedMinutes / 60);
  const minutes = normalizedMinutes % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hour12 = hours24 % 12 || 12;

  return `${hour12}:${minutes.toString().padStart(2, '0')} ${period}`;
}

function buildTimeOptions(intervalMinutes: number) {
  const slotCount = Math.floor(1440 / intervalMinutes);
  return Array.from({ length: slotCount }, (_, index) => {
    const totalMinutes = index * intervalMinutes;
    return {
      id: `time-${totalMinutes}`,
      label: formatTimeFromMinutes(totalMinutes),
    };
  });
}

function getRoundedCurrentTimeLabel(intervalMinutes = TIME_PICKER_INTERVAL_MINUTES) {
  const now = new Date();
  const totalMinutes = now.getHours() * 60 + now.getMinutes();
  const roundedMinutes = Math.round(totalMinutes / intervalMinutes) * intervalMinutes;
  return formatTimeFromMinutes(roundedMinutes);
}

function buildGalleryImages(viewerProfile: UserProfile) {
  return uniqueImageUris([
    viewerProfile.avatar,
    ...viewerProfile.pets.map((pet) => pet.image),
  ]);
}

function DiscoveryLocationBanner({
  exactLocation,
  exactLocationError,
  approximateLocation,
  approximateLocationError,
  isLoadingApproximateLocation,
  style,
}: {
  exactLocation: Coordinate | null;
  exactLocationError: string | null;
  approximateLocation: Coordinate | null;
  approximateLocationError: string | null;
  isLoadingApproximateLocation: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  if (exactLocation) {
    return null;
  }

  if (approximateLocation) {
    return (
      <InfoBanner
        icon={<Compass size={18} color={colors.primary} />}
        title="Approximate location"
        description={APPROXIMATE_WEB_LOCATION_MESSAGE}
        color={colors.primary}
        backgroundColor={colors.primarySoft}
        style={style}
      />
    );
  }

  if (isLoadingApproximateLocation) {
    return (
      <InfoBanner
        icon={<Compass size={18} color={colors.primary} />}
        title="Finding location"
        description={APPROXIMATE_WEB_LOCATION_LOADING_MESSAGE}
        color={colors.primary}
        backgroundColor={colors.primarySoft}
        style={style}
      />
    );
  }

  const description = exactLocationError ?? approximateLocationError;
  if (!description) {
    return null;
  }

  return (
    <InfoBanner
      icon={<AlertTriangle size={18} color={colors.warning} />}
      title="Location unavailable"
      description={description}
      color={colors.warning}
      backgroundColor={colors.warningSoft}
      style={style}
    />
  );
}

async function pickImageFromDevice() {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    showAppNotice(
      'Photo access needed',
      permission.canAskAgain
        ? 'Allow Pawchio to access your photo library so you can upload pictures.'
        : 'Enable photo library access in your device settings to upload pictures.',
    );
    return null;
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: 'images',
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.7,
    base64: true,
  });

  if (result.canceled || !result.assets?.length) {
    return null;
  }

  const asset = result.assets[0];
  const mimeType =
    asset.mimeType && asset.mimeType.startsWith('image/')
      ? asset.mimeType
      : 'image/jpeg';

  if (asset.base64?.trim()) {
    return `data:${mimeType};base64,${asset.base64}`;
  }

  const localUri = asset.uri?.trim();
  if (!localUri) {
    showAppNotice(
      'Could not use image',
      'The selected image did not include a usable file path.',
    );
    return null;
  }

  return localUri;
}

function normalizeSearchUsername(username: string) {
  return username.trim().toLowerCase();
}

export function SearchTab({
  posts,
  isLoadingPosts = false,
  onBack,
  viewerAuthUserId,
  viewerUsername,
}: {
  posts: Post[];
  isLoadingPosts?: boolean;
  onBack: () => void;
  viewerAuthUserId?: string | null;
  viewerUsername?: string;
}) {
  const [query, setQuery] = useState('');
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [blockedUsernames, setBlockedUsernames] = useState<string[]>([]);
  const [flagNotes, setFlagNotes] = useState('');
  const [flagBusy, setFlagBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const reloadBlocked = async () => {
      const next = await loadBlockedUsernames();
      if (!cancelled) {
        setBlockedUsernames(next);
      }
    };
    void reloadBlocked();
    const unsub = subscribeBlockedUsernamesChanges(() => {
      void reloadBlocked();
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const blockedSet = useMemo(
    () => new Set(blockedUsernames.map((u) => normalizeSearchUsername(u))),
    [blockedUsernames],
  );

  const postsNotBlocked = useMemo(
    () => posts.filter((post) => !blockedSet.has(normalizeSearchUsername(post.username))),
    [blockedSet, posts],
  );

  const filteredPosts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return postsNotBlocked;
    return postsNotBlocked.filter((post) =>
      [post.username, post.petName, post.caption].some((value) =>
        value.toLowerCase().includes(normalized),
      ),
    );
  }, [postsNotBlocked, query]);
  const showLoadingState = isLoadingPosts && !posts.length;

  return (
    <ScreenScrollView backgroundColor={colors.surface}>
      <AppHeader
        left={
          <AppButton
            variant="ghost"
            size="icon"
            icon={<ArrowLeft size={20} color={colors.text} />}
            onPress={onBack}
          />
        }
        title="Search"
        body={
          <InputField
            value={query}
            onChangeText={setQuery}
            placeholder="Search pets, owners, breeds..."
            icon={<Search size={18} color={colors.textSoft} />}
          />
        }
      />

      {showLoadingState ? (
        <LoadingStateCard
          title="Loading search results"
          message="Fetching posts from Supabase."
          style={styles.searchLoadingCard}
        />
      ) : filteredPosts.length ? (
        <View style={styles.imageGrid}>
          {filteredPosts.map((post) => (
            <Pressable
              key={post.id}
              style={styles.imageGridTile}
              onPress={() => setSelectedPost(post)}
            >
              {post.image.trim() ? (
                <Image source={{ uri: post.image }} style={styles.imageGridImage} resizeMode="cover" />
              ) : (
                <View style={[styles.imageGridImage, styles.imageGridPlaceholder]}>
                  <Dog size={22} color={colors.textSoft} />
                </View>
              )}
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={styles.emptyStateCard}>
          <Search size={24} color={colors.primary} />
          <Text style={styles.emptyStateTitle}>No posts yet</Text>
          <Text style={styles.emptyStateBody}>
            Posts you create or load from Supabase will appear here for search.
          </Text>
        </View>
      )}

      <AppModal
        visible={!!selectedPost}
        onClose={() => {
          setFlagNotes('');
          setSelectedPost(null);
        }}
        presentation="center"
      >
        {selectedPost ? (
          <View style={{ gap: spacing.md }}>
            {selectedPost.image.trim() ? (
              <Image
                source={{ uri: selectedPost.image }}
                style={styles.selectedPreviewImage}
                resizeMode="cover"
              />
            ) : (
              <View style={[styles.selectedPreviewImage, styles.selectedPreviewPlaceholder]}>
                <Dog size={30} color={colors.textSoft} />
                <Text style={styles.selectedPreviewPlaceholderText}>No photo attached</Text>
              </View>
            )}
            <Text style={styles.modalDialogTitle}>{selectedPost.petName}</Text>
            <Text style={styles.modalDialogSubtitle}>
              {selectedPost.username}: {selectedPost.caption}
            </Text>
            <View style={styles.formActionRow}>
              <AppButton
                label="Copy Caption"
                variant="outline"
                fullWidth
                style={{ flex: 1 }}
                onPress={() =>
                  copyTextToClipboard(selectedPost.caption, 'Caption copied')
                }
              />
              <AppButton
                label="Share"
                fullWidth
                style={{ flex: 1 }}
                onPress={() =>
                  shareContent({
                    title: `${selectedPost.petName} on Pawchio`,
                    message: `${selectedPost.username}: ${selectedPost.caption}`,
                    fallbackTitle: 'Post copied instead',
                  })
                }
              />
            </View>
            {viewerUsername &&
            normalizeSearchUsername(selectedPost.username) ===
              normalizeSearchUsername(viewerUsername) ? null : (
              <>
                <InputField
                  value={flagNotes}
                  onChangeText={setFlagNotes}
                  placeholder="Optional details for a report…"
                  multiline
                  numberOfLines={2}
                />
                <View style={styles.dialogStack}>
                  <AppButton
                    label={flagBusy ? 'Sending…' : 'Flag post for review'}
                    variant="outline"
                    fullWidth
                    disabled={flagBusy}
                    onPress={() => {
                      void (async () => {
                        if (!selectedPost) {
                          return;
                        }
                        setFlagBusy(true);
                        try {
                          const report = await submitContentReport({
                            kind: 'post',
                            targetId: selectedPost.id,
                            reportedUsername: selectedPost.username,
                            bodySnapshot: selectedPost.caption,
                            notes: flagNotes.trim() || 'Post flagged from search.',
                            authUserId: viewerAuthUserId,
                          });
                          if (!report.ok) {
                            showAppNotice('Could not send report', report.message);
                            return;
                          }
                          showAppNotice(
                            'Report sent',
                            'Thanks — we review reports within 24 hours.',
                          );
                          setFlagNotes('');
                          setSelectedPost(null);
                        } finally {
                          setFlagBusy(false);
                        }
                      })();
                    }}
                  />
                  <AppButton
                    label={flagBusy ? 'Working…' : 'Block user'}
                    variant="danger"
                    fullWidth
                    disabled={flagBusy}
                    onPress={() => {
                      void (async () => {
                        if (!selectedPost) {
                          return;
                        }
                        const peer = selectedPost.username.trim();
                        const confirmed = await confirmAppAction({
                          title: 'Block this user?',
                          message: `${peer} will be hidden from your feed and chats, and Pawchio is notified.`,
                          confirmLabel: 'Block',
                          destructive: true,
                        });
                        if (!confirmed) {
                          return;
                        }
                        setFlagBusy(true);
                        try {
                          await blockUsername(peer);
                          const report = await submitContentReport({
                            kind: 'user_block',
                            reportedUsername: peer,
                            targetId: selectedPost.id,
                            bodySnapshot: selectedPost.caption,
                            notes: flagNotes.trim() || 'User blocked from search.',
                            authUserId: viewerAuthUserId,
                          });
                          setFlagNotes('');
                          setSelectedPost(null);
                          if (!report.ok) {
                            showAppNotice(
                              'User blocked',
                              `${peer} is hidden on this device. ${report.message}`,
                            );
                            return;
                          }
                          showAppNotice(
                            'User blocked',
                            `${peer} is hidden and Pawchio was notified for review.`,
                          );
                        } finally {
                          setFlagBusy(false);
                        }
                      })();
                    }}
                  />
                </View>
              </>
            )}
          </View>
        ) : null}
      </AppModal>
    </ScreenScrollView>
  );
}

export function NotificationsTab({
  onBack,
  onOpenChat,
  onOpenGroupChat,
}: {
  onBack: () => void;
  onOpenChat?: (peerUsername: string) => void;
  onOpenGroupChat?: (activityId: string) => void;
}) {
  const [items, setItems] = useState<NotificationItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    const refreshNotifications = () => {
      void loadNotifications().then((local) => {
        if (cancelled) return;
        setItems(local.slice(0, 30));
      });
    };

    refreshNotifications();
    const unsubscribe = subscribeNotificationChanges(refreshNotifications);

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  return (
    <ScreenScrollView backgroundColor={colors.surface}>
      <AppHeader
        left={
          <AppButton
            variant="ghost"
            size="icon"
            icon={<ArrowLeft size={20} color={colors.text} />}
            onPress={onBack}
          />
        }
        title="Notifications"
      />

      {items.length ? (
        <View style={styles.notificationsList}>
          {items.map((notification) => (
            <NotificationRow
              key={notification.id}
              notification={notification}
              onOpenChat={onOpenChat}
              onOpenGroupChat={onOpenGroupChat}
            />
          ))}
        </View>
      ) : (
        <View style={styles.emptyStateCard}>
          <AlertCircle size={24} color={colors.primary} />
          <Text style={styles.emptyStateTitle}>No notifications yet</Text>
          <Text style={styles.emptyStateBody}>
            New activity like buddy messages, group chats, map pins, and walk shares will land here.
          </Text>
        </View>
      )}
    </ScreenScrollView>
  );
}

export function BuddyChatNotificationBridge({
  viewerUsername,
  activeTab,
  activeChatPeerUsername,
}: {
  viewerUsername: string;
  activeTab: AppTab;
  activeChatPeerUsername: string | null;
}) {
  const activeTabRef = useRef(activeTab);
  const activeChatPeerUsernameRef = useRef(
    activeChatPeerUsername?.trim().toLowerCase() || '',
  );

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    activeChatPeerUsernameRef.current =
      activeChatPeerUsername?.trim().toLowerCase() || '';
  }, [activeChatPeerUsername]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }

    const viewerKey = viewerUsername.trim().toLowerCase();
    if (!viewerKey) {
      return;
    }

    let cancelled = false;

    const channel = supabase
      .channel(`buddy-chat-notifications-${viewerKey}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'buddy_chat_messages',
        },
        (payload: { new: Record<string, unknown> }) => {
          if (cancelled) return;

          const nextMessage = mapRealtimeBuddyChatMessage(
            payload.new as Record<string, unknown>,
          );
          if (!nextMessage) return;

          const senderKey = nextMessage.fromUsername.trim().toLowerCase();
          const recipientKey = nextMessage.toUsername.trim().toLowerCase();
          if (senderKey === viewerKey || recipientKey !== viewerKey) {
            return;
          }

          const activeChatPeerKey = activeChatPeerUsernameRef.current;
          const isViewingThisChat =
            activeTabRef.current === 'chat' && activeChatPeerKey === senderKey;

          if (isViewingThisChat) {
            return;
          }

          const preview = nextMessage.body.trim();
          const shortPreview =
            preview.length > 72 ? `${preview.slice(0, 69)}...` : preview;

          void appendNotification({
            id: `notif-chat-${nextMessage.id}`,
            type: 'message',
            username: nextMessage.fromUsername,
            userAvatar: '',
            chatKind: 'buddy',
            chatThreadId: senderKey,
            message: shortPreview
              ? `sent you a message: ${shortPreview}`
              : 'sent you a message',
            timestamp: 'Just now',
          });
          emitAppNotice(
            `New message from ${nextMessage.fromUsername}`,
            shortPreview || 'Open chat to reply.',
          );
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'buddy_chat_messages',
        },
        (payload: { old: Record<string, unknown> }) => {
          if (cancelled) return;

          const removedId = getRealtimeChatMessageId(
            payload.old as Record<string, unknown>,
          );
          if (!removedId) return;

          void removeNotificationById(`notif-chat-${removedId}`);
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [viewerUsername]);

  return null;
}

export function GroupChatNotificationBridge({
  viewerUsername,
  activeTab,
  activeChatGroupActivityId,
}: {
  viewerUsername: string;
  activeTab: AppTab;
  activeChatGroupActivityId: string | null;
}) {
  const activeTabRef = useRef(activeTab);
  const activeChatGroupActivityIdRef = useRef(activeChatGroupActivityId?.trim() || '');

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    activeChatGroupActivityIdRef.current = activeChatGroupActivityId?.trim() || '';
  }, [activeChatGroupActivityId]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }

    const viewerKey = viewerUsername.trim().toLowerCase();
    if (!viewerKey) {
      return;
    }

    let cancelled = false;

    const channel = supabase
      .channel(`group-chat-notifications-${viewerKey}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'activity_group_messages',
        },
        (payload: { new: Record<string, unknown> }) => {
          if (cancelled) return;

          const nextMessage = mapRealtimeGroupChatMessage(
            payload.new as Record<string, unknown>,
          );
          if (!nextMessage) return;

          const senderKey = nextMessage.fromUsername.trim().toLowerCase();
          if (senderKey === viewerKey) {
            return;
          }

          const activeGroupActivityId = activeChatGroupActivityIdRef.current;
          const isViewingThisChat =
            activeTabRef.current === 'chat' &&
            activeGroupActivityId === nextMessage.activityId;

          if (isViewingThisChat) {
            return;
          }

          const preview = nextMessage.body.trim();
          const shortPreview =
            preview.length > 72 ? `${preview.slice(0, 69)}...` : preview;

          void appendNotification({
            id: `notif-group-${nextMessage.id}`,
            type: 'message',
            username: nextMessage.fromUsername,
            userAvatar: '',
            chatKind: 'group',
            chatThreadId: nextMessage.activityId,
            message: shortPreview
              ? `sent a group message: ${shortPreview}`
              : 'sent a group message',
            timestamp: 'Just now',
          });
          emitAppNotice(
            `New group message from ${nextMessage.fromUsername}`,
            shortPreview || 'Open the group chat to reply.',
          );
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'activity_group_messages',
        },
        (payload: { old: Record<string, unknown> }) => {
          if (cancelled) return;

          const removedId = getRealtimeChatMessageId(
            payload.old as Record<string, unknown>,
          );
          if (!removedId) return;

          void removeNotificationById(`notif-group-${removedId}`);
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [viewerUsername]);

  return null;
}

export function FindPage({
  viewerProfile,
  onOpenChat,
  authUserId,
}: {
  viewerProfile: UserProfile;
  onOpenChat: (peerUsername: string) => void;
  authUserId?: string | null;
}) {
  const [activeTab, setActiveTab] = useState<
    'buddies' | 'activities' | 'post-buddy' | 'post-event'
  >('buddies');
  const [showPostOptions, setShowPostOptions] = useState(false);
  const [buddyPosts, setBuddyPosts] = useState<BuddyPost[]>([]);
  const [activityItems, setActivityItems] = useState<ActivityItem[]>([]);
  const [isLoadingDiscovery, setIsLoadingDiscovery] = useState(isSupabaseConfigured);
  const gpsLocation = useGpsLocation();
  const approximateWebLocation = useApproximateWebLocation();
  const resolvedUserLocation =
    gpsLocation.currentLocation ?? approximateWebLocation.approximateLocation;

  useEffect(() => {
    void gpsLocation.refreshCurrentLocation();
  }, [gpsLocation.refreshCurrentLocation]);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      if (!isSupabaseConfigured) {
        if (cancelled) return;
        setBuddyPosts([]);
        setActivityItems([]);
        setIsLoadingDiscovery(false);
        return;
      }

      setIsLoadingDiscovery(true);
      try {
        const result = await fetchPublishedCommunityDiscoveryFromSupabase(authUserId);
        if (cancelled) return;

        if (result.ok) {
          setBuddyPosts(result.buddyPosts);
          setActivityItems(result.activityItems);
        } else {
          showAppNotice('Could not load discovery posts', result.message);
          setBuddyPosts([]);
          setActivityItems([]);
        }
      } finally {
        if (!cancelled) {
          setIsLoadingDiscovery(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authUserId]);

  return (
    <>
      <ScreenScrollView backgroundColor={colors.surface}>
        <AppHeader
          brandLogo
          title="Find"
          body={
            <View style={styles.findButtonRowWrap}>
              <View style={styles.findButtonRow}>
                <AppButton
                  label="Buddies"
                  variant={activeTab === 'buddies' ? 'outline' : 'ghost'}
                  size="sm"
                  fullWidth
                  style={[
                    styles.findTabButton,
                    activeTab === 'buddies' && styles.findTabButtonActive,
                  ]}
                  icon={<Users size={20} color={activeTab === 'buddies' ? colors.primary : colors.text} />}
                  onPress={() => setActiveTab('buddies')}
                />
                <AppButton
                  label="Groups"
                  variant={activeTab === 'activities' ? 'outline' : 'ghost'}
                  size="sm"
                  fullWidth
                  style={[
                    styles.findTabButton,
                    activeTab === 'activities' && styles.findTabButtonActive,
                  ]}
                  icon={<Compass size={20} color={activeTab === 'activities' ? colors.primary : colors.text} />}
                  onPress={() => setActiveTab('activities')}
                />
                <AppButton
                  label="Post"
                  size="sm"
                  fullWidth
                  style={styles.findPostButton}
                  icon={<Plus size={20} color={colors.white} />}
                  onPress={() => setShowPostOptions(true)}
                />
              </View>
            </View>
          }
        />

        {activeTab === 'buddies' ? (
          <FindBuddiesTab
            posts={buddyPosts}
            viewerProfile={viewerProfile}
            authUserId={authUserId}
            resolvedUserLocation={resolvedUserLocation}
            onOpenChat={onOpenChat}
            onDeleteOwnPost={async (post) => {
              const previous = buddyPosts;
              setBuddyPosts((current) =>
                current.filter((currentPost) => currentPost.id !== post.id),
              );

              if (isSupabaseConfigured) {
                const result = await deleteCommunityDiscoveryPostFromSupabase(
                  post.id,
                  authUserId,
                );
                if (!result.ok) {
                  setBuddyPosts(previous);
                  showAppNotice('Could not delete post', result.message);
                  return;
                }
              }

              showAppNotice(
                'Post deleted',
                'Your buddy post was removed successfully.',
              );
            }}
            isLoading={isLoadingDiscovery}
          />
        ) : null}
        {activeTab === 'activities' ? (
          <FindActivitiesTab
            items={activityItems}
            viewerProfile={viewerProfile}
            authUserId={authUserId}
            resolvedUserLocation={resolvedUserLocation}
            isLoading={isLoadingDiscovery}
          />
        ) : null}
        {activeTab === 'post-buddy' ? (
          <PostBuddySearchTab
            viewerProfile={viewerProfile}
            authUserId={authUserId}
            onSaveDraft={(title) =>
              showAppNotice(
                'Buddy draft saved',
                `${title || 'Your buddy search'} is ready to revisit later.`,
              )
            }
            onPost={(post) => {
              setBuddyPosts((current) => [post, ...current]);
              setActiveTab('buddies');
              showAppNotice(
                'Buddy search posted',
                'Your one-on-one buddy request is now live for the community.',
              );
            }}
          />
        ) : null}
        {activeTab === 'post-event' ? (
          <PostActivityTab
            viewerProfile={viewerProfile}
            authUserId={authUserId}
            onSaveDraft={(title) =>
              showAppNotice(
                'Activity draft saved',
                `${title || 'Your activity'} is ready to publish later.`,
              )
            }
            onPublish={(activity) => {
              setActivityItems((current) => [activity, ...current]);
              setActiveTab('activities');
              showAppNotice(
                'Activity published',
                'Your new group activity is now visible in discovery.',
              );
            }}
          />
        ) : null}
      </ScreenScrollView>

      <AppModal
        visible={showPostOptions}
        onClose={() => setShowPostOptions(false)}
        presentation="center"
      >
        <Text style={styles.modalDialogTitle}>What would you like to post?</Text>
        <Text style={styles.modalDialogSubtitle}>
          Choose an option to post a new item.
        </Text>
        <View style={{ gap: spacing.md, marginTop: spacing.md }}>
          <AppButton
            label="Post a 1-on-1 Buddy Search"
            variant="outline"
            icon={<Users size={22} color={colors.primary} />}
            style={styles.modalOptionButton}
            onPress={() => {
              setActiveTab('post-buddy');
              setShowPostOptions(false);
            }}
          />
          <AppButton
            label="Post a Group Activity"
            icon={<Calendar size={22} color={colors.white} />}
            style={styles.modalOptionButton}
            onPress={() => {
              setActiveTab('post-event');
              setShowPostOptions(false);
            }}
          />
        </View>
      </AppModal>
    </>
  );
}

function FindBuddiesTab({
  posts,
  viewerProfile,
  authUserId,
  resolvedUserLocation,
  onOpenChat,
  onDeleteOwnPost,
  isLoading = false,
}: {
  posts: BuddyPost[];
  viewerProfile: UserProfile;
  authUserId?: string | null;
  resolvedUserLocation?: Coordinate | null;
  onOpenChat: (peerUsername: string) => void;
  onDeleteOwnPost: (post: BuddyPost) => Promise<void>;
  isLoading?: boolean;
}) {
  const [filter, setFilter] = useState<'all' | 'today' | 'nearby' | 'large'>('all');
  const [showFilterDialog, setShowFilterDialog] = useState(false);
  const [joinedIds, setJoinedIds] = useState<string[]>([]);
  const [joinedBuddyUsernames, setJoinedBuddyUsernamesState] = useState<string[]>([]);
  const [passedSwipeIds, setPassedSwipeIds] = useState<Set<string>>(() => new Set());
  const [likedSwipeIds, setLikedSwipeIds] = useState<Set<string>>(() => new Set());
  const [matchUsernames, setMatchUsernames] = useState<Set<string>>(() => new Set());
  const [incomingSwipeUsernames, setIncomingSwipeUsernames] = useState<Set<string>>(() => new Set());
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
  const matchedPeerKeys = useMemo(
    () => new Set(Array.from(matchUsernames).map(normalizeUsername)),
    [matchUsernames],
  );
  const incomingPeerKeys = useMemo(
    () => new Set(Array.from(incomingSwipeUsernames).map(normalizeUsername)),
    [incomingSwipeUsernames],
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      loadJoinedBuddyPostIds(),
      loadJoinedBuddyUsernames(),
      loadSwipePassedPostIds(),
      loadSwipeLikedPostIds(),
      loadSwipeMatches(),
      loadSwipeIncomingUsernames(),
    ]).then(([joined, storedBuddyUsernames, passed, liked, matches, incoming]) => {
      if (cancelled) return;
      setJoinedIds(joined);
      setJoinedBuddyUsernamesState(storedBuddyUsernames);
      setPassedSwipeIds(new Set(passed));
      setLikedSwipeIds(new Set(liked));
      setMatchUsernames(new Set(matches.map((m) => m.peerUsername)));
      setIncomingSwipeUsernames(new Set(incoming));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!joinedIds.length || joinedBuddyUsernames.length > 0 || !posts.length) {
      return;
    }

    const nextBuddyUsernames = deriveJoinedBuddyUsernames(joinedIds, posts);
    if (!nextBuddyUsernames.length) {
      return;
    }

    setJoinedBuddyUsernamesState(nextBuddyUsernames);
    void setJoinedBuddyUsernames(nextBuddyUsernames);
  }, [joinedIds, joinedBuddyUsernames.length, posts]);

  const filtered = useMemo(() => {
    switch (filter) {
      case 'today':
        return posts.filter((post) => post.date === 'Today' || post.date === 'Tomorrow');
      case 'nearby':
        return posts.filter((post) =>
          isNearbyBuddyDistance(formatBuddyDistanceLabel(post, resolvedUserLocation)),
        );
      case 'large':
        return posts.filter((post) => post.petSize === 'Large');
      default:
        return posts;
    }
  }, [filter, posts, resolvedUserLocation]);

  const swipeDeckPosts = useMemo(
    () =>
      filtered.filter(
        (post) =>
          !isSameUsername(post.username, viewerProfile.username) &&
          !joinedIds.includes(post.id) &&
          !matchedPeerKeys.has(normalizeUsername(post.username)) &&
          !passedSwipeIds.has(post.id) &&
          !likedSwipeIds.has(post.id),
      ),
    [
      filtered,
      joinedIds,
      matchedPeerKeys,
      passedSwipeIds,
      likedSwipeIds,
      viewerProfile.username,
    ],
  );

  const handleSwipeComplete = async (post: BuddyPost, direction: 'left' | 'right') => {
    if (isSameUsername(post.username, viewerProfile.username)) {
      showAppNotice('Your post', 'You cannot like or pass your own buddy request.');
      return;
    }

    if (direction === 'left') {
      await recordSwipePassPost(post.id);
      setPassedSwipeIds((prev) => new Set([...prev, post.id]));
      return;
    }

    const { matched } = await recordSwipeLikePost(post, viewerProfile.username);
    setLikedSwipeIds((prev) => new Set([...prev, post.id]));
    await recordBuddySwipeLikeForChat(
      post.id,
      post.username,
      post.userAvatar,
      authUserId,
    );
    if (matched) {
      setMatchUsernames((prev) => new Set([...prev, post.username]));
      setIncomingSwipeUsernames((prev) => {
        const next = new Set(prev);
        next.delete(post.username);
        return next;
      });
      showAppNotice(
        "It's a match!",
        `You and ${post.petName} can message each other now.`,
      );
    }

    onOpenChat(post.username);
  };

  const toggleJoin = (post: BuddyPost) => {
    if (isSameUsername(post.username, viewerProfile.username)) {
      showAppNotice('Your post', 'You cannot join your own buddy request.');
      return;
    }

    setJoinedIds((current) => {
      const next = current.includes(post.id)
        ? current.filter((id) => id !== post.id)
        : [...current, post.id];
      void setJoinedBuddyPostIds(next);
      const nextBuddyUsernames = deriveJoinedBuddyUsernames(next, posts);
      setJoinedBuddyUsernamesState(nextBuddyUsernames);
      void setJoinedBuddyUsernames(nextBuddyUsernames);
      return next;
    });
  };

  return (
    <>
      <View style={styles.findSection}>
        <View style={styles.findFilterRowShell}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.findFilterRow}
          >
            <Chip label="All" active={filter === 'all'} onPress={() => setFilter('all')} />
            <Chip label="Today" active={filter === 'today'} onPress={() => setFilter('today')} />
            <Chip label="Nearby" active={filter === 'nearby'} onPress={() => setFilter('nearby')} />
            <Chip label="Large Dogs" active={filter === 'large'} onPress={() => setFilter('large')} />
            <Chip
              label="Filter"
              icon={<Filter size={14} color={colors.textMuted} />}
              onPress={() => setShowFilterDialog(true)}
            />
          </ScrollView>
        </View>

        {isLoading ? (
          <LoadingStateCard
            title="Loading buddies"
            style={styles.findLoadingCard}
          />
        ) : (
          <>
            <SwipeBuddyDeck
              posts={swipeDeckPosts}
              incomingUsernames={incomingSwipeUsernames}
              onSwipeComplete={handleSwipeComplete}
            />

            {filtered.length ? (
              <View style={styles.cardStack}>
                {filtered.map((post) => {
                  const joined = joinedIds.includes(post.id);
                  const isOwnPost = isSameUsername(post.username, viewerProfile.username);
                  const isDeleting = deletingPostId === post.id;
                  return (
                    <Card key={post.id} style={styles.findCard}>
                      {isOwnPost ? (
                        <View style={styles.findCardActionsRow}>
                          <AppButton
                            variant="ghost"
                            size="icon"
                            icon={<Trash2 size={16} color={colors.danger} />}
                            style={styles.findDeleteButton}
                            disabled={isDeleting}
                            onPress={() => {
                              setDeletingPostId(post.id);
                              void onDeleteOwnPost(post).finally(() => {
                                setDeletingPostId((current) =>
                                  current === post.id ? null : current,
                                );
                              });
                            }}
                          />
                        </View>
                      ) : null}
                      <View style={styles.findUserRow}>
                        <Avatar uri={post.userAvatar} label={post.username} size={48} borderColor={colors.primaryBorder} />
                        <View style={{ flex: 1 }}>
                          <View style={styles.findUserMeta}>
                            <View>
                              <Text style={styles.findUserName}>{post.username}</Text>
                              <Text style={styles.findUserTime}>{post.posted}</Text>
                              {isOwnPost ? (
                                <Badge
                                  label="Posted by you"
                                  variant="secondary"
                                  style={styles.ownItemBadge}
                                />
                              ) : null}
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              {incomingPeerKeys.has(normalizeUsername(post.username)) ? (
                                <Badge label="Interested" variant="outline" />
                              ) : null}
                              {matchedPeerKeys.has(normalizeUsername(post.username)) ? (
                                <Badge label="Connected" variant="primary" />
                              ) : null}
                              <Badge
                                label={formatBuddyDistanceLabel(post, resolvedUserLocation)}
                                variant="primary"
                              />
                            </View>
                          </View>
                        </View>
                      </View>

                      <View style={styles.petMetaCard}>
                        {post.petImage ? (
                          <Image
                            source={{ uri: post.petImage }}
                            style={styles.buddyPetThumb}
                            resizeMode="cover"
                          />
                        ) : (
                          <Dog size={16} color={colors.primary} />
                        )}
                        <View style={{ flex: 1 }}>
                          <Text style={styles.petMetaTitle}>
                            {post.petName}
                            <Text style={styles.petMetaDivider}> • </Text>
                            <Text style={styles.petMetaSub}>{post.petBreed}</Text>
                          </Text>
                        </View>
                        <Badge label={post.petSize} variant="outline" />
                      </View>

                      <View style={styles.findDetailList}>
                        <View style={styles.findDetailRow}>
                          <MapPin size={16} color={colors.textSoft} />
                          <Text style={styles.findDetailText}>{post.location}</Text>
                        </View>
                        <View style={styles.findDetailRow}>
                          <Calendar size={16} color={colors.textSoft} />
                          <Text style={styles.findDetailText}>
                            {post.date} at {post.time}
                          </Text>
                          <Badge label={`${post.pace} pace`} variant="secondary" />
                        </View>
                      </View>

                      <Text style={styles.findMessage}>{post.message}</Text>

                      <View style={styles.findActionRow}>
                        <AppButton
                          label="Chat"
                          variant="primary"
                          icon={<MessageCircle size={16} color={colors.white} />}
                          fullWidth
                          style={{ flex: 1 }}
                          disabled={isOwnPost}
                          onPress={() => onOpenChat(post.username)}
                        />
                        <AppButton
                          label={isOwnPost ? 'Your Post' : joined ? 'Joined' : 'Join Walk'}
                          icon={<CheckCircle size={16} color={colors.white} />}
                          variant={joined ? 'secondary' : 'primary'}
                          fullWidth
                          style={{ flex: 1 }}
                          disabled={isOwnPost}
                          onPress={() => toggleJoin(post)}
                        />
                      </View>
                    </Card>
                  );
                })}
              </View>
            ) : (
              <View style={styles.emptyStateCard}>
                <Users size={24} color={colors.primary} />
                <Text style={styles.emptyStateTitle}>No buddy posts yet</Text>
                <Text style={styles.emptyStateBody}>
                  Post your own one-on-one walking buddy request to start the community board.
                </Text>
              </View>
            )}
          </>
        )}
      </View>

      <AppModal
        visible={showFilterDialog}
        onClose={() => setShowFilterDialog(false)}
        presentation="center"
      >
        <Text style={styles.modalDialogTitle}>Buddy filters</Text>
        <Text style={styles.modalDialogSubtitle}>
          Jump straight to the type of one-on-one walking match you want to browse.
        </Text>
        <View style={styles.dialogChipWrap}>
          <Chip label="All" active={filter === 'all'} onPress={() => setFilter('all')} />
          <Chip label="Today" active={filter === 'today'} onPress={() => setFilter('today')} />
          <Chip label="Nearby" active={filter === 'nearby'} onPress={() => setFilter('nearby')} />
          <Chip label="Large Dogs" active={filter === 'large'} onPress={() => setFilter('large')} />
        </View>
        <AppButton
          label="Done"
          fullWidth
          style={{ marginTop: spacing.md }}
          onPress={() => setShowFilterDialog(false)}
        />
      </AppModal>

    </>
  );
}

export function BuddyChatTab({
  viewerProfile,
  focusPeerUsername,
  focusGroupActivityId,
  chatDataRefreshKey = 0,
  onOpenBuddies,
  onActivePeerChange,
  onActiveGroupChange,
  unreadPeerUsernames = [],
  unreadGroupActivityIds = [],
  authUserId,
}: {
  viewerProfile: UserProfile;
  focusPeerUsername: string | null;
  focusGroupActivityId?: string | null;
  chatDataRefreshKey?: number;
  onOpenBuddies: () => void;
  onActivePeerChange?: (peerUsername: string | null) => void;
  onActiveGroupChange?: (activityId: string | null) => void;
  unreadPeerUsernames?: string[];
  unreadGroupActivityIds?: string[];
  authUserId?: string | null;
}) {
  const [messages, setMessages] = useState<BuddyChatMessage[]>([]);
  const [groupMessages, setGroupMessages] = useState<GroupChatMessage[]>([]);
  const [buddyContacts, setBuddyContacts] = useState<BuddyLikeContact[]>([]);
  const [groupThreads, setGroupThreads] = useState<
    { activityId: string; title: string }[]
  >([]);
  const [chatPanel, setChatPanel] = useState<'buddy' | 'group'>(() =>
    focusGroupActivityId?.trim() ? 'group' : 'buddy',
  );
  const [contactsPhase, setContactsPhase] = useState<'list' | 'chat'>(() =>
    focusGroupActivityId?.trim() || focusPeerUsername?.trim() ? 'chat' : 'list',
  );
  const [buddyPeer, setBuddyPeer] = useState<string | null>(
    focusPeerUsername?.trim() || null,
  );
  const [groupActivityId, setGroupActivityId] = useState<string | null>(
    focusGroupActivityId?.trim() || null,
  );
  const groupActivityIdRef = useRef<string | null>(null);
  const [draftMessage, setDraftMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [composerHeight, setComposerHeight] = useState(0);
  const [chatSelectionMode, setChatSelectionMode] = useState(false);
  const [selectedChatMessageIds, setSelectedChatMessageIds] = useState<string[]>([]);
  const [isDeletingSelectedMessages, setIsDeletingSelectedMessages] = useState(false);
  const [showDeleteSelectedMessagesDialog, setShowDeleteSelectedMessagesDialog] = useState(false);
  const [pendingDeleteSelectedMessageIds, setPendingDeleteSelectedMessageIds] = useState<
    string[]
  >([]);
  const deleteSelectedMessagesLockRef = useRef(false);
  const messagesScrollRef = useRef<ScrollView>(null);
  const [blockedUsernames, setBlockedUsernames] = useState<string[]>([]);
  const [showChatSafetyModal, setShowChatSafetyModal] = useState(false);
  const [chatSafetyNotes, setChatSafetyNotes] = useState('');
  const [chatSafetyBusy, setChatSafetyBusy] = useState(false);
  const insets = useSafeAreaInsets();
  const viewerKey = useMemo(
    () => normalizeUsername(viewerProfile.username),
    [viewerProfile.username],
  );
  const unreadPeerSet = useMemo(
    () =>
      new Set(
        unreadPeerUsernames.map(normalizeUsername).filter(Boolean),
      ),
    [unreadPeerUsernames],
  );
  const unreadGroupActivityIdSet = useMemo(
    () => new Set(unreadGroupActivityIds.map((id) => id.trim()).filter(Boolean)),
    [unreadGroupActivityIds],
  );
  const buddyAvatarByPeer = useMemo(() => {
    const map = new Map<string, string>();
    for (const contact of buddyContacts) {
      const key = normalizeUsername(contact.peerUsername);
      const avatar = contact.peerAvatar?.trim() || '';
      if (key && avatar && !map.has(key)) {
        map.set(key, avatar);
      }
    }
    return map;
  }, [buddyContacts]);

  const blockedSet = useMemo(
    () => new Set(blockedUsernames.map((username) => normalizeUsername(username))),
    [blockedUsernames],
  );

  type BuddyChatThreadSummary = {
    peerUsername: string;
    messages: BuddyChatMessage[];
    lastMessage?: BuddyChatMessage;
    lastActivityAt: number;
  };

  useEffect(() => {
    groupActivityIdRef.current = groupActivityId;
  }, [groupActivityId]);

  useEffect(() => {
    let cancelled = false;
    const reloadBlocked = async () => {
      const next = await loadBlockedUsernames();
      if (!cancelled) {
        setBlockedUsernames(next);
      }
    };
    void reloadBlocked();
    const unsub = subscribeBlockedUsernamesChanges(() => {
      void reloadBlocked();
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    invalidateDiscoveryJoinsReadCache();
    void (async () => {
      const [buddyMsgsResult, contactsResult, groupsResult] = await Promise.allSettled([
        loadBuddyChatMessages(authUserId),
        fetchBuddyLikeContactsMerged(authUserId),
        fetchJoinedGroupActivitiesForChat(authUserId),
      ]);

      if (cancelled) return;

      setMessages(buddyMsgsResult.status === 'fulfilled' ? buddyMsgsResult.value : []);
      setBuddyContacts(contactsResult.status === 'fulfilled' ? contactsResult.value : []);
      setGroupThreads(groupsResult.status === 'fulfilled' ? groupsResult.value : []);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [authUserId, chatDataRefreshKey]);

  useEffect(() => {
    if (!groupActivityId || chatPanel !== 'group') {
      setGroupMessages([]);
      return;
    }
    let cancelled = false;
    void fetchActivityGroupMessages(groupActivityId, authUserId).then((rows) => {
      if (!cancelled) setGroupMessages(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [groupActivityId, chatPanel, authUserId]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }

    let cancelled = false;

    const channel = supabase
      .channel(`buddy-chat-messages-${viewerKey || 'guest'}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'buddy_chat_messages',
        },
        (payload: { new: Record<string, unknown> }) => {
          if (cancelled) return;

          const nextMessage = mapRealtimeBuddyChatMessage(
            payload.new as Record<string, unknown>,
          );
          if (!nextMessage) return;

          const senderKey = nextMessage.fromUsername.trim().toLowerCase();
          const recipientKey = nextMessage.toUsername.trim().toLowerCase();
          if (
            viewerKey &&
            senderKey !== viewerKey &&
            recipientKey !== viewerKey
          ) {
            return;
          }

          setMessages((current) => {
            if (current.some((m) => m.id === nextMessage.id)) {
              return current;
            }

            return [...current, nextMessage].sort(
              (a, b) => a.createdAt - b.createdAt,
            );
          });
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'buddy_chat_messages',
        },
        (payload: { old: Record<string, unknown> }) => {
          if (cancelled) return;

          const removedId = getRealtimeChatMessageId(
            payload.old as Record<string, unknown>,
          );
          if (!removedId) return;

          setMessages((current) => current.filter((message) => message.id !== removedId));
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [viewerKey]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }

    let cancelled = false;

    const channel = supabase
      .channel(`activity-group-messages-${viewerKey || 'guest'}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'activity_group_messages',
        },
        (payload: { new: Record<string, unknown> }) => {
          if (cancelled) return;

          const next = mapRealtimeGroupChatMessage(
            payload.new as Record<string, unknown>,
          );
          if (!next) return;
          if (next.activityId !== groupActivityIdRef.current) return;

          setGroupMessages((current) => {
            if (current.some((m) => m.id === next.id)) {
              return current;
            }
            return [...current, next].sort((a, b) => a.createdAt - b.createdAt);
          });
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'activity_group_messages',
        },
        (payload: { old: Record<string, unknown> }) => {
          if (cancelled) return;

          const removedId = getRealtimeChatMessageId(
            payload.old as Record<string, unknown>,
          );
          if (!removedId) return;

          setGroupMessages((current) =>
            current.filter((message) => message.id !== removedId),
          );
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [viewerKey]);

  useEffect(() => {
    const next = focusPeerUsername?.trim();
    if (next) {
      setChatSelectionMode(false);
      setSelectedChatMessageIds([]);
      setChatPanel('buddy');
      setBuddyPeer(next);
      setGroupActivityId(null);
      setContactsPhase('chat');
    }
  }, [focusPeerUsername]);

  useEffect(() => {
    const next = focusGroupActivityId?.trim();
    if (next) {
      setChatSelectionMode(false);
      setSelectedChatMessageIds([]);
      setChatPanel('group');
      setGroupActivityId(next);
      setBuddyPeer(null);
      setContactsPhase('chat');
    }
  }, [focusGroupActivityId]);

  useEffect(() => {
    if (chatPanel === 'buddy') {
      onActivePeerChange?.(buddyPeer?.trim() || null);
      onActiveGroupChange?.(null);
      return;
    }

    if (chatPanel === 'group') {
      onActivePeerChange?.(null);
      onActiveGroupChange?.(groupActivityId?.trim() || null);
      return;
    }

    onActivePeerChange?.(null);
    onActiveGroupChange?.(null);
  }, [
    buddyPeer,
    chatPanel,
    groupActivityId,
    onActiveGroupChange,
    onActivePeerChange,
  ]);

  const allowedBuddyPeerKeys = useMemo(() => {
    const s = new Set(
      buddyContacts.map((c) => normalizeUsername(c.peerUsername)),
    );
    // Always allow peers from real message threads, even when likes/joins
    // sync fails (e.g. missing or misconfigured discovery tables).
    for (const message of messages) {
      const fromKey = normalizeUsername(message.fromUsername);
      const toKey = normalizeUsername(message.toUsername);
      if (fromKey === viewerKey && toKey) s.add(toKey);
      if (toKey === viewerKey && fromKey) s.add(fromKey);
    }
    const focus = focusPeerUsername?.trim();
    if (focus) s.add(normalizeUsername(focus));
    return s;
  }, [buddyContacts, focusPeerUsername, messages, viewerKey]);

  const threadSummaries = useMemo<BuddyChatThreadSummary[]>(() => {
    const viewer = viewerKey;
    const peers = new Map<string, BuddyChatThreadSummary>();

    for (const message of messages) {
      const fromKey = normalizeUsername(message.fromUsername);
      const toKey = normalizeUsername(message.toUsername);
      const isViewerInThread = fromKey === viewer || toKey === viewer;
      if (!isViewerInThread) continue;

      const peerUsername = fromKey === viewer ? message.toUsername : message.fromUsername;
      const key = normalizeUsername(peerUsername);
      if (!key || !allowedBuddyPeerKeys.has(key)) continue;

      const existing = peers.get(key);
      if (existing) {
        existing.messages.push(message);
      } else {
        peers.set(key, {
          peerUsername,
          messages: [message],
          lastActivityAt: message.createdAt,
        });
      }
    }

    return Array.from(peers.values())
      .map(({ peerUsername, messages: threadMessages }) => {
        const sortedMessages = [...threadMessages].sort(
          (a, b) => a.createdAt - b.createdAt,
        );
        const lastMessage = sortedMessages[sortedMessages.length - 1];
        return {
          peerUsername,
          messages: sortedMessages,
          lastMessage,
          lastActivityAt: lastMessage?.createdAt ?? sortedMessages[0]?.createdAt ?? 0,
        };
      })
      .filter(
        (summary) => !blockedSet.has(normalizeUsername(summary.peerUsername)),
      )
      .sort((a, b) => b.lastActivityAt - a.lastActivityAt);
  }, [allowedBuddyPeerKeys, blockedSet, messages, viewerKey]);

  const pendingPeerUsername = buddyPeer?.trim() || focusPeerUsername?.trim() || '';

  const buddyThreadsWithLikes = useMemo(() => {
    const map = new Map<string, BuddyChatThreadSummary>();
    for (const t of threadSummaries) {
      map.set(normalizeUsername(t.peerUsername), t);
    }
    for (const c of buddyContacts) {
      const k = normalizeUsername(c.peerUsername);
      if (blockedSet.has(k)) {
        continue;
      }
      if (!map.has(k)) {
        map.set(k, {
          peerUsername: c.peerUsername,
          messages: [],
          lastActivityAt: c.likedAt,
        });
      }
    }
    return [...map.values()].sort((a, b) => b.lastActivityAt - a.lastActivityAt);
  }, [blockedSet, buddyContacts, threadSummaries]);

  const orderedBuddyThreads = useMemo<BuddyChatThreadSummary[]>(() => {
    const pendingKey = normalizeUsername(pendingPeerUsername);

    return [...buddyThreadsWithLikes].sort((a, b) => {
      const aKey = normalizeUsername(a.peerUsername);
      const bKey = normalizeUsername(b.peerUsername);

      const aIsPinned = Boolean(pendingKey) && aKey === pendingKey && a.messages.length === 0;
      const bIsPinned = Boolean(pendingKey) && bKey === pendingKey && b.messages.length === 0;
      if (aIsPinned !== bIsPinned) {
        return aIsPinned ? -1 : 1;
      }

      const aUnread = unreadPeerSet.has(aKey);
      const bUnread = unreadPeerSet.has(bKey);
      if (aUnread !== bUnread) {
        return aUnread ? -1 : 1;
      }

      const activityDiff = b.lastActivityAt - a.lastActivityAt;
      if (activityDiff !== 0) {
        return activityDiff;
      }

      return a.peerUsername.localeCompare(b.peerUsername);
    });
  }, [buddyThreadsWithLikes, pendingPeerUsername, unreadPeerSet]);

  const pendingGroupActivityKey = focusGroupActivityId?.trim() || '';
  const visibleBuddyThreads = orderedBuddyThreads;
  const visibleGroupThreads = groupThreads;

  const hasAnyConversation =
    visibleBuddyThreads.length > 0 ||
    visibleGroupThreads.length > 0 ||
    Boolean(pendingPeerUsername) ||
    Boolean(pendingGroupActivityKey);

  type UnifiedChatContact = {
    key: string;
    kind: 'buddy' | 'group';
    title: string;
    subtitle: string;
    sortTime: number;
    buddyPeer?: string;
    groupActivityId?: string;
    avatarUri?: string;
    isUnread: boolean;
  };

  const unifiedContacts = useMemo((): UnifiedChatContact[] => {
    const rows: UnifiedChatContact[] = [];
    for (const t of visibleBuddyThreads) {
      const normalizedPeer = normalizeUsername(t.peerUsername);
      rows.push({
        key: `b:${normalizedPeer}`,
        kind: 'buddy',
        title: t.peerUsername,
        subtitle: t.lastMessage?.body?.trim() || 'Direct message',
        sortTime: t.lastActivityAt,
        buddyPeer: t.peerUsername,
        avatarUri: buddyAvatarByPeer.get(normalizedPeer) || undefined,
        isUnread: unreadPeerSet.has(normalizedPeer),
      });
    }
    for (const g of visibleGroupThreads) {
      rows.push({
        key: `g:${g.activityId}`,
        kind: 'group',
        title: g.title,
        subtitle: 'Group chat',
        sortTime: 0,
        groupActivityId: g.activityId,
        isUnread: unreadGroupActivityIdSet.has(g.activityId.trim()),
      });
    }
    rows.sort((a, b) => {
      if (a.isUnread !== b.isUnread) {
        return a.isUnread ? -1 : 1;
      }
      if (b.sortTime !== a.sortTime) {
        return b.sortTime - a.sortTime;
      }
      return a.title.localeCompare(b.title);
    });
    return rows;
  }, [
    unreadGroupActivityIdSet,
    unreadPeerSet,
    visibleBuddyThreads,
    visibleGroupThreads,
  ]);

  const selectedBuddyThread = useMemo(
    () =>
      buddyPeer
        ? orderedBuddyThreads.find(
            (t) =>
              normalizeUsername(t.peerUsername) === normalizeUsername(buddyPeer),
          ) ?? {
            peerUsername: buddyPeer,
            messages: [],
            lastActivityAt: 0,
          }
        : null,
    [buddyPeer, orderedBuddyThreads],
  );

  const selectedGroupMeta = useMemo(
    () => groupThreads.find((g) => g.activityId === groupActivityId) ?? null,
    [groupActivityId, groupThreads],
  );

  const selectedBuddyThreadMessages = useMemo(() => {
    if (!selectedBuddyThread || chatPanel !== 'buddy') return [];
    const threadKey = getBuddyChatThreadKey(
      viewerProfile.username,
      selectedBuddyThread.peerUsername,
    );

    return messages
      .filter((message) => {
        const messageKey = getBuddyChatThreadKey(
          message.fromUsername,
          message.toUsername,
        );
        return messageKey === threadKey;
      })
      .sort((a, b) => a.createdAt - b.createdAt);
  }, [chatPanel, messages, selectedBuddyThread, viewerProfile.username]);

  const filteredGroupMessages = useMemo(
    () =>
      groupMessages.filter(
        (message) => !blockedSet.has(normalizeUsername(message.fromUsername)),
      ),
    [blockedSet, groupMessages],
  );

  const currentConversationMessages = useMemo(
    () =>
      chatPanel === 'buddy'
        ? selectedBuddyThreadMessages
        : chatPanel === 'group'
          ? filteredGroupMessages
          : [],
    [chatPanel, filteredGroupMessages, selectedBuddyThreadMessages],
  );

  const groupOtherUsernames = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const message of groupMessages) {
      const label = message.fromUsername.trim();
      const key = normalizeUsername(label);
      if (!key || key === viewerKey) {
        continue;
      }
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      out.push(label);
    }
    return out;
  }, [groupMessages, viewerKey]);

  const selectedConversationMessages = useMemo(
    () =>
      currentConversationMessages.filter(
        (message) =>
          selectedChatMessageIds.includes(message.id) &&
          normalizeUsername(message.fromUsername) === viewerKey,
      ),
    [currentConversationMessages, selectedChatMessageIds, viewerKey],
  );

  const selectedConversationMessageCount = selectedConversationMessages.length;

  const clearChatSelection = useCallback(() => {
    setChatSelectionMode(false);
    setSelectedChatMessageIds([]);
  }, []);

  const enterChatSelectionMode = useCallback(() => {
    setChatSelectionMode(true);
    setSelectedChatMessageIds([]);
  }, []);

  const toggleChatMessageSelection = useCallback((messageId: string) => {
    setSelectedChatMessageIds((current) =>
      current.includes(messageId)
        ? current.filter((item) => item !== messageId)
        : [...current, messageId],
    );
  }, []);

  const handleOpenDeleteSelectedChatMessages = useCallback(() => {
    if (!selectedConversationMessages.length) {
      showAppNotice(
        'Select messages',
        'Tap one or more of your own messages to delete them.',
      );
      return;
    }

    setPendingDeleteSelectedMessageIds(selectedConversationMessages.map((message) => message.id));
    setShowDeleteSelectedMessagesDialog(true);
  }, [selectedConversationMessages]);

  const handleDeleteSelectedChatMessages = useCallback(async () => {
    if (deleteSelectedMessagesLockRef.current || isDeletingSelectedMessages) {
      return;
    }

    const idsToDelete = pendingDeleteSelectedMessageIds.filter(Boolean);
    if (!idsToDelete.length) {
      return;
    }

    setShowDeleteSelectedMessagesDialog(false);
    deleteSelectedMessagesLockRef.current = true;
    setIsDeletingSelectedMessages(true);

    try {
      const deletedIds: string[] = [];
      for (const messageId of idsToDelete) {
        const ok =
          chatPanel === 'buddy'
            ? await deleteBuddyChatMessageFromStorage(messageId, authUserId)
            : await deleteGroupChatMessageFromStorage(messageId, authUserId);
        if (ok) {
          deletedIds.push(messageId);
        }
      }

      if (deletedIds.length) {
        const deletedIdSet = new Set(deletedIds);
        if (chatPanel === 'buddy') {
          setMessages((current) =>
            current.filter((item) => !deletedIdSet.has(item.id)),
          );
        } else {
          setGroupMessages((current) =>
            current.filter((item) => !deletedIdSet.has(item.id)),
          );
        }
        setSelectedChatMessageIds((current) =>
          current.filter((id) => !deletedIdSet.has(id)),
        );
      }

      if (deletedIds.length !== idsToDelete.length) {
        showAppNotice(
          'Could not delete some messages',
          `${deletedIds.length} of ${idsToDelete.length} message${idsToDelete.length === 1 ? '' : 's'} were deleted. Please try again to remove the rest.`,
        );
      } else if (deletedIds.length) {
        showAppNotice(
          'Messages deleted',
          `${deletedIds.length} selected message${deletedIds.length === 1 ? '' : 's'} were removed from this chat.`,
        );
        clearChatSelection();
      }

    } finally {
      setPendingDeleteSelectedMessageIds([]);
      deleteSelectedMessagesLockRef.current = false;
      setIsDeletingSelectedMessages(false);
    }
  }, [
    authUserId,
    chatPanel,
    clearChatSelection,
    isDeletingSelectedMessages,
    pendingDeleteSelectedMessageIds,
    selectedConversationMessages.length,
  ]);

  useEffect(() => {
    if (chatPanel === 'buddy') {
      onActivePeerChange?.(selectedBuddyThread?.peerUsername ?? null);
    } else {
      onActivePeerChange?.(null);
    }
  }, [chatPanel, onActivePeerChange, selectedBuddyThread?.peerUsername]);

  const chatComposerBottom = Math.max(insets.bottom - 2, 0);
  const showComposer =
    !loading &&
    !chatSelectionMode &&
    contactsPhase === 'chat' &&
    ((chatPanel === 'buddy' && Boolean(selectedBuddyThread)) ||
      (chatPanel === 'group' && Boolean(groupActivityId)));

  const chatScreenBottomPadding =
    contactsPhase === 'list'
      ? layout.contentBottomInset
      : showComposer
        ? chatComposerBottom + Math.max(composerHeight, 64) + spacing.xs
        : layout.contentBottomInset;
  const chatMessagesBottomInset = showComposer
    ? chatComposerBottom + Math.max(composerHeight, 64) + spacing.sm
    : spacing.sm;

  const scrollChatToBottom = useCallback((animated = true) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        messagesScrollRef.current?.scrollToEnd({ animated });
      });
    });
  }, []);

  useLayoutEffect(() => {
    if (!showComposer) return;
    const hasMessages =
      (chatPanel === 'buddy' && selectedBuddyThreadMessages.length > 0) ||
      (chatPanel === 'group' && filteredGroupMessages.length > 0);
    if (!hasMessages) return;
    scrollChatToBottom();
  }, [
    chatPanel,
    buddyPeer,
    groupActivityId,
    selectedBuddyThreadMessages.length,
    filteredGroupMessages.length,
    scrollChatToBottom,
    showComposer,
  ]);

  useEffect(() => {
    const peer = buddyPeer?.trim();
    if (!peer) {
      return;
    }
    if (!blockedSet.has(normalizeUsername(peer))) {
      return;
    }
    setChatSelectionMode(false);
    setSelectedChatMessageIds([]);
    setBuddyPeer(null);
    setContactsPhase('list');
    showAppNotice('Chat closed', 'This person is on your blocked list.');
  }, [buddyPeer, blockedSet]);

  const handleSendMessage = () => {
    const draftBeforeSend = draftMessage;
    const trimmedDraft = draftBeforeSend.trim();
    const textCheck = validateUserGeneratedText(trimmedDraft, 'chat');
    if (!textCheck.ok) {
      showAppNotice('Cannot send message', textCheck.message);
      return;
    }
    const nextBody = textCheck.text;
    if (!nextBody) {
      showAppNotice('Write a message', 'Type a quick note before sending.');
      return;
    }

    if (chatPanel === 'buddy') {
      if (!selectedBuddyThread) {
        showAppNotice('Pick a chat', 'Choose a buddy conversation.');
        return;
      }
      const message: BuddyChatMessage = {
        id: `chat-${Date.now()}`,
        fromUsername: viewerProfile.username,
        toUsername: selectedBuddyThread.peerUsername,
        body: nextBody,
        createdAt: Date.now(),
      };

      setMessages((current) => {
        if (current.some((entry) => entry.id === message.id)) {
          return current;
        }

        return [...current, message].sort((a, b) => a.createdAt - b.createdAt);
      });
      setDraftMessage('');

      void appendBuddyChatMessage(message, authUserId).catch((error) => {
        setMessages((current) =>
          current.filter((entry) => entry.id !== message.id),
        );
        setDraftMessage((current) => (current ? current : draftBeforeSend));
        showAppNotice(
          'Could not send message',
          error instanceof Error ? error.message : 'Please try again in a moment.',
        );
      });
      return;
    }

    if (!groupActivityId) {
      showAppNotice('Pick a group', 'Choose a group activity chat.');
      return;
    }

    const message: GroupChatMessage = {
      id: `gchat-${Date.now()}`,
      activityId: groupActivityId,
      fromUsername: viewerProfile.username,
      body: nextBody,
      createdAt: Date.now(),
    };

    setGroupMessages((current) => {
      if (current.some((m) => m.id === message.id)) return current;
      return [...current, message].sort((a, b) => a.createdAt - b.createdAt);
    });
    setDraftMessage('');

    void appendActivityGroupMessage(message, authUserId).then((ok) => {
      if (ok) return;
      setGroupMessages((current) => current.filter((m) => m.id !== message.id));
      setDraftMessage((current) => (current ? current : draftBeforeSend));
      showAppNotice('Could not send message', 'Please try again in a moment.');
    });
  };

  const openBuddyChat = (peer: string) => {
    clearChatSelection();
    setChatPanel('buddy');
    setBuddyPeer(peer);
    setGroupActivityId(null);
    setContactsPhase('chat');
  };

  const openGroupChat = (activityId: string) => {
    clearChatSelection();
    setChatPanel('group');
    setGroupActivityId(activityId);
    setBuddyPeer(null);
    setContactsPhase('chat');
  };

  const backToContacts = () => {
    clearChatSelection();
    setContactsPhase('list');
  };

  const chatBoardTitle =
    chatPanel === 'buddy'
      ? selectedBuddyThread?.peerUsername ?? 'Chat'
      : selectedGroupMeta?.title ?? 'Group';

  return (
    <View style={styles.chatScreenShell}>
      {contactsPhase === 'list' ? (
        <ScreenScrollView
          backgroundColor={colors.surface}
          contentContainerStyle={[
            styles.chatScreenContent,
            { paddingBottom: chatScreenBottomPadding },
          ]}
          stickyHeaderIndices={[0]}
        >
          <AppHeader
            brandLogo
            title="Chats"
            right={
              !loading ? (
                <AppButton
                  label="Find"
                  variant="outline"
                  size="sm"
                  onPress={onOpenBuddies}
                />
              ) : null
            }
          />

          <View style={styles.chatSection}>
            {loading ? (
              <View style={styles.chatLoadingWrap}>
                <LoadingStateCard
                  title="Loading chats"
                  style={styles.chatLoadingStateCard}
                />
              </View>
              ) : hasAnyConversation || pendingPeerUsername ? (
              <View style={styles.chatThreadListSection}>
                <Text style={styles.chatUnreadSummaryBody}>
                  Tap a contact to open the conversation.
                </Text>
                {unifiedContacts.length ? (
                  <View style={styles.chatThreadList}>
                    {unifiedContacts.map((row, index) => {
                      const isLastRow = index === unifiedContacts.length - 1;
                      return (
                        <Pressable
                          key={row.key}
                          onPress={() =>
                            row.kind === 'buddy' && row.buddyPeer
                              ? openBuddyChat(row.buddyPeer)
                              : row.groupActivityId
                                ? openGroupChat(row.groupActivityId)
                                : undefined
                          }
                          style={({ pressed }) => [
                            styles.chatThreadRow,
                            !isLastRow && styles.chatThreadRowDivider,
                            pressed && styles.chatThreadRowPressed,
                          ]}
                        >
                          {row.kind === 'buddy' ? (
                            <Avatar
                              uri={row.avatarUri}
                              label={row.title}
                              size={44}
                              borderColor={colors.primaryBorder}
                            />
                          ) : (
                            <View style={styles.chatThreadGroupAvatar}>
                              <Users size={20} color={colors.primary} />
                            </View>
                          )}
                          <View style={styles.chatThreadMain}>
                            <Text style={styles.chatThreadName} numberOfLines={1}>
                              {row.title}
                            </Text>
                            <Text style={styles.chatThreadPet} numberOfLines={1}>
                              {row.subtitle}
                            </Text>
                          </View>
                          {row.isUnread ? <Badge label="Unread" variant="primary" /> : null}
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <Text style={styles.chatUnreadSummaryBody}>
                    Connect with buddies or join a group activity in Find.
                  </Text>
                )}
              </View>
            ) : (
              <View style={styles.chatEmptyStateCard}>
                <Text style={styles.emptyStateTitle}>No contacts yet</Text>
                <Text style={styles.emptyStateBody}>
                  Connect with buddies (swipe right) or join a group activity in Find.
                </Text>
                <AppButton label="Go to Find" onPress={onOpenBuddies} />
              </View>
            )}
          </View>
        </ScreenScrollView>
      ) : (
        <View style={styles.chatBoardColumn}>
          <AppHeader
            brandLogo
            title="Chats"
            right={
              <AppButton
                label="Find"
                variant="outline"
                size="sm"
                onPress={onOpenBuddies}
              />
            }
          />
          <View style={styles.chatConversationTopBar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to contacts"
              onPress={backToContacts}
              style={styles.chatConversationTopBarSide}
            >
              <ChevronLeft size={22} color={colors.text} />
            </Pressable>
            <Text
              style={styles.chatConversationTopBarTitle}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {chatBoardTitle}
            </Text>
            <View style={styles.chatConversationTopBarActions}>
              {chatSelectionMode ? (
                <>
                  <AppButton
                    label="Cancel"
                    variant="outline"
                    size="sm"
                    onPress={clearChatSelection}
                    disabled={isDeletingSelectedMessages}
                  />
                  {selectedConversationMessageCount > 0 ? (
                    <AppButton
                      label={`Delete (${selectedConversationMessageCount})`}
                      variant="danger"
                      size="sm"
                      loading={isDeletingSelectedMessages}
                      onPress={handleOpenDeleteSelectedChatMessages}
                    />
                  ) : null}
                </>
              ) : (
                <View style={styles.chatTopBarActionRow}>
                  <AppButton
                    variant="ghost"
                    size="icon"
                    icon={<MoreHorizontal size={22} color={colors.text} />}
                    onPress={() => {
                      setChatSafetyNotes('');
                      setShowChatSafetyModal(true);
                    }}
                  />
                  <AppButton
                    label="Select"
                    variant="outline"
                    size="sm"
                    onPress={enterChatSelectionMode}
                  />
                </View>
              )}
            </View>
          </View>

          {chatPanel === 'buddy' && selectedBuddyThread ? (
            <ScrollView
              ref={messagesScrollRef}
              style={styles.chatMessagesScrollFlex}
              contentContainerStyle={[
                selectedBuddyThreadMessages.length
                  ? styles.chatMessagesList
                  : styles.chatMessagesListEmpty,
                { paddingBottom: chatMessagesBottomInset },
              ]}
              onContentSizeChange={() => {
                if (selectedBuddyThreadMessages.length > 0) {
                  scrollChatToBottom(true);
                }
              }}
              showsVerticalScrollIndicator={false}
            >
              {selectedBuddyThreadMessages.length ? (
                selectedBuddyThreadMessages.map((message) => {
                  const isMine =
                    normalizeUsername(message.fromUsername) === viewerKey;
                  return (
                    <ChatMessageBubble
                      key={message.id}
                      body={message.body}
                      timeLabel={formatChatMessageTime(message.createdAt)}
                      isMine={isMine}
                      selectable={chatSelectionMode && isMine}
                      selected={selectedChatMessageIds.includes(message.id)}
                      onPress={
                        chatSelectionMode && isMine
                          ? () => toggleChatMessageSelection(message.id)
                          : undefined
                      }
                    />
                  );
                })
              ) : (
                <View style={styles.chatEmptyMessages}>
                  <MessageCircle size={28} color={colors.textSoft} />
                  <Text style={styles.emptyStateTitle}>No messages yet</Text>
                  <Text style={styles.emptyStateBody}>
                    Say hi and plan a walk together.
                  </Text>
                </View>
              )}
            </ScrollView>
          ) : chatPanel === 'group' && groupActivityId && selectedGroupMeta ? (
            <ScrollView
              ref={messagesScrollRef}
              style={styles.chatMessagesScrollFlex}
              contentContainerStyle={[
                filteredGroupMessages.length
                  ? styles.chatMessagesList
                  : styles.chatMessagesListEmpty,
                { paddingBottom: chatMessagesBottomInset },
              ]}
              onContentSizeChange={() => {
                if (filteredGroupMessages.length > 0) {
                  scrollChatToBottom(true);
                }
              }}
              showsVerticalScrollIndicator={false}
            >
              {filteredGroupMessages.length ? (
                filteredGroupMessages.map((message) => {
                  const isMine =
                    normalizeUsername(message.fromUsername) === viewerKey;
                  return (
                    <ChatMessageBubble
                      key={message.id}
                      body={message.body}
                      timeLabel={formatChatMessageTime(message.createdAt)}
                      isMine={isMine}
                      senderLabel={isMine ? 'You' : message.fromUsername}
                      selectable={chatSelectionMode && isMine}
                      selected={selectedChatMessageIds.includes(message.id)}
                      onPress={
                        chatSelectionMode && isMine
                          ? () => toggleChatMessageSelection(message.id)
                          : undefined
                      }
                    />
                  );
                })
              ) : (
                <View style={styles.chatEmptyMessages}>
                  <MessageCircle size={28} color={colors.textSoft} />
                  <Text style={styles.emptyStateTitle}>No messages yet</Text>
                  <Text style={styles.emptyStateBody}>
                    Start the conversation with everyone who joined this activity.
                  </Text>
                </View>
              )}
            </ScrollView>
          ) : (
            <View style={[styles.chatEmptyMessages, { flex: 1 }]}>
              <Text style={styles.emptyStateTitle}>Conversation unavailable</Text>
              <Text style={styles.emptyStateBody}>Go back and pick another contact.</Text>
              <AppButton label="Back" onPress={backToContacts} />
            </View>
          )}
        </View>
      )}

      <AppModal
        visible={showChatSafetyModal}
        onClose={() => {
          if (!chatSafetyBusy) {
            setShowChatSafetyModal(false);
          }
        }}
        presentation="center"
      >
        <View style={styles.chatSafetyModalContent}>
          <Text style={styles.modalDialogTitle}>Safety and reporting</Text>
          <Text style={styles.modalDialogSubtitle}>
            Flag content for moderator review, or block someone to remove them from your feed and
            chats right away. Blocks notify the Pawchio team for review within 24 hours.
          </Text>
          <InputField
            value={chatSafetyNotes}
            onChangeText={setChatSafetyNotes}
            placeholder="Optional context for your report…"
            multiline
            numberOfLines={3}
          />
          {chatPanel === 'buddy' && selectedBuddyThread ? (
            <View style={styles.dialogStack}>
              <AppButton
                label={chatSafetyBusy ? 'Working…' : 'Flag user (report only)'}
                variant="outline"
                fullWidth
                disabled={chatSafetyBusy}
                onPress={() => {
                  void (async () => {
                    const peer = selectedBuddyThread.peerUsername.trim();
                    if (!peer) {
                      return;
                    }
                    setChatSafetyBusy(true);
                    try {
                      const report = await submitContentReport({
                        kind: 'buddy_chat',
                        targetId: getBuddyChatThreadKey(viewerProfile.username, peer),
                        reportedUsername: peer,
                        notes: chatSafetyNotes.trim() || 'Buddy chat flagged.',
                        authUserId,
                      });
                      if (!report.ok) {
                        showAppNotice('Could not send report', report.message);
                        return;
                      }
                      showAppNotice('Report sent', 'Thanks — we review reports within 24 hours.');
                      setShowChatSafetyModal(false);
                    } finally {
                      setChatSafetyBusy(false);
                    }
                  })();
                }}
              />
              <AppButton
                label={chatSafetyBusy ? 'Working…' : 'Block and report user'}
                variant="danger"
                fullWidth
                disabled={chatSafetyBusy}
                onPress={() => {
                  void (async () => {
                    const peer = selectedBuddyThread.peerUsername.trim();
                    if (!peer) {
                      return;
                    }
                    const confirmed = await confirmAppAction({
                      title: 'Block this user?',
                      message: `${peer} disappears from your feed and chats right away, and our team is notified.`,
                      confirmLabel: 'Block',
                      destructive: true,
                    });
                    if (!confirmed) {
                      return;
                    }
                    setChatSafetyBusy(true);
                    try {
                      await blockUsername(peer);
                      const report = await submitContentReport({
                        kind: 'user_block',
                        reportedUsername: peer,
                        targetId: getBuddyChatThreadKey(viewerProfile.username, peer),
                        notes: chatSafetyNotes.trim() || 'User blocked from chat.',
                        authUserId,
                      });
                      setShowChatSafetyModal(false);
                      setBuddyPeer(null);
                      setContactsPhase('list');
                      if (!report.ok) {
                        showAppNotice(
                          'Blocked on this device',
                          `${peer} is hidden. ${report.message}`,
                        );
                        return;
                      }
                      showAppNotice(
                        'Blocked',
                        `${peer} is hidden and the Pawchio team was notified for review.`,
                      );
                    } finally {
                      setChatSafetyBusy(false);
                    }
                  })();
                }}
              />
            </View>
          ) : null}
          {chatPanel === 'group' && groupActivityId ? (
            <View style={styles.dialogStack}>
              <AppButton
                label={chatSafetyBusy ? 'Working…' : 'Report group chat'}
                variant="outline"
                fullWidth
                disabled={chatSafetyBusy}
                onPress={() => {
                  void (async () => {
                    setChatSafetyBusy(true);
                    try {
                      const report = await submitContentReport({
                        kind: 'group_chat',
                        targetId: groupActivityId,
                        notes:
                          chatSafetyNotes.trim() ||
                          `Group chat reported (activity ${groupActivityId}).`,
                        authUserId,
                      });
                      if (!report.ok) {
                        showAppNotice('Could not send report', report.message);
                        return;
                      }
                      showAppNotice('Report sent', 'Thanks — we review reports within 24 hours.');
                      setShowChatSafetyModal(false);
                    } finally {
                      setChatSafetyBusy(false);
                    }
                  })();
                }}
              />
              {groupOtherUsernames.length ? (
                <Text style={[styles.modalDialogSubtitle, { marginBottom: 0 }]}>
                  Block a participant (hides their messages here and across Pawchio for you)
                </Text>
              ) : null}
              {groupOtherUsernames.map((name) => (
                <AppButton
                  key={normalizeUsername(name)}
                  label={chatSafetyBusy ? 'Please wait…' : `Block ${name}`}
                  variant="danger"
                  fullWidth
                  disabled={chatSafetyBusy}
                  onPress={() => {
                    void (async () => {
                      const peer = name.trim();
                      if (!peer) {
                        return;
                      }
                      const confirmed = await confirmAppAction({
                        title: `Block ${peer}?`,
                        message:
                          'Their messages disappear from this chat for you, and Pawchio is notified for review.',
                        confirmLabel: 'Block',
                        destructive: true,
                      });
                      if (!confirmed) {
                        return;
                      }
                      setChatSafetyBusy(true);
                      try {
                        await blockUsername(peer);
                        const report = await submitContentReport({
                          kind: 'user_block',
                          reportedUsername: peer,
                          targetId: groupActivityId,
                          notes:
                            chatSafetyNotes.trim() ||
                            `User blocked from group chat (${groupActivityId}).`,
                          authUserId,
                        });
                        setShowChatSafetyModal(false);
                        if (!report.ok) {
                          showAppNotice(
                            'Blocked on this device',
                            `${peer} is hidden in this chat. ${report.message}`,
                          );
                          return;
                        }
                        showAppNotice(
                          'Blocked',
                          `${peer} is hidden and the Pawchio team was notified.`,
                        );
                      } finally {
                        setChatSafetyBusy(false);
                      }
                    })();
                  }}
                />
              ))}
            </View>
          ) : null}
          <AppButton
            label="Close"
            variant="outline"
            fullWidth
            disabled={chatSafetyBusy}
            onPress={() => setShowChatSafetyModal(false)}
          />
        </View>
      </AppModal>

      <AppModal
        visible={showDeleteSelectedMessagesDialog}
        onClose={() => {
          if (isDeletingSelectedMessages) {
            return;
          }
          setShowDeleteSelectedMessagesDialog(false);
          setPendingDeleteSelectedMessageIds([]);
        }}
        presentation="center"
      >
        <View style={styles.deleteSelectedMessagesDialog}>
          <Text style={styles.modalDialogTitle}>Delete selected messages?</Text>
          <Text style={styles.modalDialogSubtitle}>
            This will remove {pendingDeleteSelectedMessageIds.length} selected
            message{pendingDeleteSelectedMessageIds.length === 1 ? '' : 's'} from the
            chat for everyone.
          </Text>
          <View style={styles.formActionRow}>
            <AppButton
              label="Cancel"
              variant="outline"
              fullWidth
              style={{ flex: 1 }}
              disabled={isDeletingSelectedMessages}
              onPress={() => {
                setShowDeleteSelectedMessagesDialog(false);
                setPendingDeleteSelectedMessageIds([]);
              }}
            />
            <AppButton
              label="Delete"
              variant="danger"
              fullWidth
              style={{ flex: 1 }}
              loading={isDeletingSelectedMessages}
              onPress={() => void handleDeleteSelectedChatMessages()}
            />
          </View>
        </View>
      </AppModal>

      {!loading && showComposer ? (
        <View
          style={[
            styles.chatComposerDock,
            {
              bottom: chatComposerBottom,
              paddingHorizontal: spacing.lg,
            },
          ]}
          pointerEvents="box-none"
          onLayout={(event) => {
            const nextHeight = event.nativeEvent.layout.height;
            if (nextHeight !== composerHeight) {
              setComposerHeight(nextHeight);
            }
          }}
        >
          <Card style={styles.chatComposerCard}>
            <View style={styles.chatComposer}>
              <InputField
                value={draftMessage}
                onChangeText={setDraftMessage}
                placeholder={
                  chatPanel === 'group'
                    ? 'Message the group...'
                    : 'Say hi and plan the next walk...'
                }
                style={styles.chatComposerField}
                shellStyle={styles.chatComposerInputShell}
                inputStyle={styles.chatComposerInput}
              />
              <AppButton
                icon={<Send size={16} color={colors.white} />}
                size="icon"
                style={styles.chatComposerSendButton}
                onPress={handleSendMessage}
              />
            </View>
          </Card>
        </View>
      ) : null}
    </View>
  );
}

function FindActivitiesTab({
  items,
  viewerProfile,
  authUserId,
  resolvedUserLocation,
  isLoading = false,
}: {
  items: ActivityItem[];
  viewerProfile: UserProfile;
  authUserId?: string | null;
  resolvedUserLocation?: Coordinate | null;
  isLoading?: boolean;
}) {
  const [filter, setFilter] = useState<'all' | 'weekend' | 'nearby' | 'playdate'>('all');
  const [showFilterDialog, setShowFilterDialog] = useState(false);
  const [joinedIds, setJoinedIds] = useState<string[]>([]);
  const [visibleCount, setVisibleCount] = useState(3);
  const [selectedActivity, setSelectedActivity] = useState<ActivityItem | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const local = await loadJoinedActivityPostIds();
      if (cancelled) return;
      if (isSupabaseConfigured && authUserId) {
        const remote = await fetchMyDiscoveryJoinedActivityIds(authUserId);
        const merged = Array.from(new Set([...local, ...remote.groupIds]));
        setJoinedIds(merged);
        void setJoinedActivityPostIds(merged);
      } else {
        setJoinedIds(local);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authUserId]);

  const filtered = useMemo(() => {
    switch (filter) {
      case 'weekend':
        return items.filter((activity) =>
          ['Saturday', 'This Sunday', 'Next Saturday'].includes(activity.date),
        );
      case 'nearby':
        return items.filter((activity) =>
          isNearbyActivityDistance(
            formatActivityDistanceLabel(activity, resolvedUserLocation),
          ),
        );
      case 'playdate':
        return items.filter((activity) =>
          activity.type.toLowerCase().includes('play'),
        );
      default:
        return items;
    }
  }, [filter, items, resolvedUserLocation]);

  const visibleItems = filtered.slice(0, visibleCount);

  const toggleJoin = (activity: ActivityItem) => {
    if (isSameUsername(activity.organizer, viewerProfile.username)) {
      showAppNotice('Your activity', 'You cannot join your own activity.');
      return;
    }

    const joining = !joinedIds.includes(activity.id);
    const previous = joinedIds;

    setJoinedIds((current) =>
      joining ? [...current, activity.id] : current.filter((id) => id !== activity.id),
    );

    void (async () => {
      const nextIds = joining
        ? [...previous, activity.id]
        : previous.filter((id) => id !== activity.id);

      if (isSupabaseConfigured && authUserId) {
        const result = joining
          ? await insertDiscoveryJoin(activity.id, authUserId)
          : await deleteDiscoveryJoin(activity.id, authUserId);
        if (!result.ok) {
          setJoinedIds(previous);
          showAppNotice('Could not update join', result.message);
          return;
        }
      }

      await setJoinedActivityPostIds(nextIds);
    })();
  };

  return (
    <>
      <View style={styles.findSection}>
        <View style={styles.findFilterRowShell}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.findFilterRow}
          >
            <Chip label="All" active={filter === 'all'} onPress={() => setFilter('all')} />
            <Chip label="This Weekend" active={filter === 'weekend'} onPress={() => setFilter('weekend')} />
            <Chip label="Nearby" active={filter === 'nearby'} onPress={() => setFilter('nearby')} />
            <Chip label="Playdates" active={filter === 'playdate'} onPress={() => setFilter('playdate')} />
            <Chip
              label="Filter"
              icon={<Filter size={14} color={colors.textMuted} />}
              onPress={() => setShowFilterDialog(true)}
            />
          </ScrollView>
        </View>

        {isLoading ? (
          <LoadingStateCard
            title="Loading activities"
            message="Fetching the latest group posts from Supabase."
            style={styles.findLoadingCard}
          />
        ) : visibleItems.length ? (
          <View style={styles.cardStack}>
            {visibleItems.map((activity) => (
              <ActivityCard
                key={activity.id}
                activity={activity}
                joined={joinedIds.includes(activity.id)}
                isOwnActivity={isSameUsername(activity.organizer, viewerProfile.username)}
                resolvedUserLocation={resolvedUserLocation}
                onJoin={() => toggleJoin(activity)}
                onViewDetails={() => setSelectedActivity(activity)}
              />
            ))}
          </View>
        ) : (
          <View style={styles.emptyStateCard}>
            <Calendar size={24} color={colors.primary} />
            <Text style={styles.emptyStateTitle}>No activities published yet</Text>
            <Text style={styles.emptyStateBody}>
              Create the first group meetup, playdate, or walk to populate discovery.
            </Text>
          </View>
        )}

        {filtered.length ? (
          <AppButton
            label="Load More Activities"
            variant="outline"
            style={{ marginHorizontal: spacing.lg }}
            onPress={() => {
              if (visibleCount >= filtered.length) {
                showAppNotice(
                  'All caught up',
                  'You have already loaded every matching activity.',
                );
                return;
              }

              setVisibleCount((current) => current + 3);
            }}
          />
        ) : null}
      </View>

      <AppModal
        visible={showFilterDialog}
        onClose={() => setShowFilterDialog(false)}
        presentation="center"
      >
        <Text style={styles.modalDialogTitle}>Activity filters</Text>
        <Text style={styles.modalDialogSubtitle}>
          Narrow the community events list to the vibe you want.
        </Text>
        <View style={styles.dialogChipWrap}>
          <Chip label="All" active={filter === 'all'} onPress={() => setFilter('all')} />
          <Chip label="This Weekend" active={filter === 'weekend'} onPress={() => setFilter('weekend')} />
          <Chip label="Nearby" active={filter === 'nearby'} onPress={() => setFilter('nearby')} />
          <Chip label="Playdates" active={filter === 'playdate'} onPress={() => setFilter('playdate')} />
        </View>
        <AppButton
          label="Done"
          fullWidth
          style={{ marginTop: spacing.md }}
          onPress={() => setShowFilterDialog(false)}
        />
      </AppModal>

      <AppModal
        visible={!!selectedActivity}
        onClose={() => setSelectedActivity(null)}
        presentation="center"
      >
        {selectedActivity ? (
          <View style={{ gap: spacing.md }}>
            <Text style={styles.modalDialogTitle}>{selectedActivity.title}</Text>
            <Text style={styles.modalDialogSubtitle}>
              {selectedActivity.date} at {selectedActivity.time} · {selectedActivity.location}
            </Text>
            <Text style={styles.locationDescription}>{selectedActivity.description}</Text>
            <View style={styles.locationFacilityRow}>
              <Badge label={selectedActivity.type} variant="primary" />
              <Badge label={selectedActivity.petRequirement} variant="outline" />
              <Badge
                label={`${selectedActivity.currentParticipants}/${selectedActivity.maxParticipants}`}
                variant="secondary"
              />
            </View>
            <View style={styles.formActionRow}>
              <AppButton
                label="Share"
                variant="outline"
                fullWidth
                style={{ flex: 1 }}
                onPress={() =>
                  shareContent({
                    title: selectedActivity.title,
                    message: `${selectedActivity.title} · ${selectedActivity.date} at ${selectedActivity.time} · ${selectedActivity.location}`,
                    fallbackTitle: 'Activity copied instead',
                  })
                }
              />
              <AppButton
                label="Close"
                fullWidth
                style={{ flex: 1 }}
                onPress={() => setSelectedActivity(null)}
              />
            </View>
          </View>
        ) : null}
      </AppModal>
    </>
  );
}

function PostBuddySearchTab({
  viewerProfile,
  onSaveDraft,
  onPost,
  authUserId,
}: {
  viewerProfile: UserProfile;
  onSaveDraft: (title: string) => void;
  onPost: (post: BuddyPost) => void;
  authUserId?: string | null;
}) {
  const [isPublic, setIsPublic] = useState(true);
  const [title, setTitle] = useState('');
  const [about, setAbout] = useState('');
  const [location, setLocation] = useState('');
  const [selectedDays, setSelectedDays] = useState<string[]>([]);
  const [petType, setPetType] = useState<string>();
  const [petSize, setPetSize] = useState<string>();
  const [petAge, setPetAge] = useState<string>();
  const [walkTime, setWalkTime] = useState<string>();
  const [travelDistance, setTravelDistance] = useState<string>();
  const [lookingFor, setLookingFor] = useState<string>();
  const [selectedPhoto, setSelectedPhoto] = useState<string>();
  const [showPhotoPicker, setShowPhotoPicker] = useState(false);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [preferredAreaPoint, setPreferredAreaPoint] = useState<DraftMapLocation | null>(null);
  const publishLockRef = useRef(false);
  const preferredAreaRequestRef = useRef(0);
  const gpsLocation = useGpsLocation();
  const approximateWebLocation = useApproximateWebLocation();
  const galleryImages = useMemo(
    () => buildGalleryImages(viewerProfile),
    [viewerProfile],
  );
  const resolvedPreferredAreaLocation =
    gpsLocation.currentLocation ?? approximateWebLocation.approximateLocation;
  const preferredAreaDraftPin = preferredAreaPoint
    ? {
        latitude: preferredAreaPoint.lat,
        longitude: preferredAreaPoint.lng,
      }
    : null;
  const primaryPet = viewerProfile.pets[0];
  const petSizeLabel =
    petSize === 'small'
      ? 'Small'
      : petSize === 'medium'
        ? 'Medium'
        : petSize === 'large'
          ? 'Large'
          : petSize === 'xlarge'
            ? 'Extra Large'
            : 'Flexible';
  const travelDistanceLabel =
    travelDistance === '1'
      ? '1 mi radius'
      : travelDistance === '3'
        ? '3 mi radius'
        : travelDistance === '5'
          ? '5 mi radius'
          : travelDistance === '10'
            ? '10 mi radius'
            : 'Flexible distance';
  const daysLabel = selectedDays.length === 7 ? 'Any day' : selectedDays.join('/');
  const walkTimeLabel = walkTime?.replace(/-/g, ' ');
  const paceLabel = lookingFor === 'any' ? 'Flexible' : 'Preferred';
  const petImage = selectedPhoto || primaryPet?.image || viewerProfile.avatar;
  const petName = primaryPet?.name || 'Your pet';
  const petBreed = primaryPet?.breed || 'Companion pet';

  const toggleDay = (day: string) => {
    setSelectedDays((current) =>
      current.includes(day) ? current.filter((item) => item !== day) : [...current, day],
    );
  };

  const handleLocationChange = (nextLocation: string) => {
    setLocation(nextLocation);
    if (
      preferredAreaPoint &&
      nextLocation.trim().toLowerCase() !== preferredAreaPoint.label.trim().toLowerCase()
    ) {
      setPreferredAreaPoint(null);
    }
  };

  const handlePreferredAreaMapPress = (coordinate: Coordinate) => {
    void hydrateDraftMapLocation(
      coordinate,
      preferredAreaRequestRef,
      setPreferredAreaPoint,
      setLocation,
    );
  };

  const handleUseCurrentPreferredArea = async () => {
    const nextLocation =
      resolvedPreferredAreaLocation ?? (await gpsLocation.requestCurrentLocation());

    if (!nextLocation) {
      const reason =
        gpsLocation.locationError ??
        approximateWebLocation.approximateLocationError ??
        'Allow location access and make sure GPS is enabled to use your current position.';
      showAppNotice('Location unavailable', reason);
      return;
    }

    setShowLocationPicker(false);
    void hydrateDraftMapLocation(
      nextLocation,
      preferredAreaRequestRef,
      setPreferredAreaPoint,
      setLocation,
    );
  };

  const resetForm = () => {
    preferredAreaRequestRef.current += 1;
    setTitle('');
    setAbout('');
    setLocation('');
    setPreferredAreaPoint(null);
    setSelectedDays([]);
    setPetType(undefined);
    setPetSize(undefined);
    setPetAge(undefined);
    setWalkTime(undefined);
    setTravelDistance(undefined);
    setLookingFor(undefined);
    setSelectedPhoto(undefined);
    setIsPublic(true);
  };

  const buildBuddyPost = (id: string, posted: string): BuddyPost => ({
    id,
    username: viewerProfile.username,
    userAvatar: viewerProfile.avatar,
    petImage: petImage || undefined,
    petName,
    petBreed,
    petSize: petSizeLabel,
    location: location.trim(),
    time: walkTimeLabel || 'TBD',
    date: daysLabel,
    message: about.trim(),
    distance: travelDistanceLabel,
    latitude: preferredAreaPoint?.lat ?? null,
    longitude: preferredAreaPoint?.lng ?? null,
    posted,
    pace: paceLabel,
  });

  const buildSupabasePayload = (status: 'draft' | 'published') => ({
    kind: 'buddy' as const,
    status,
    title: title.trim() || (status === 'draft' ? 'Draft buddy search' : ''),
    activityType: petType,
    description: about.trim() || undefined,
    activityDate: daysLabel || undefined,
    activityTime: walkTimeLabel || undefined,
    locationText: location.trim(),
    latitude: preferredAreaPoint?.lat ?? null,
    longitude: preferredAreaPoint?.lng ?? null,
    maxParticipants: null,
    petRequirements: lookingFor,
    imageUrl: petImage || undefined,
    isPublic,
    metadata: {
      petName,
      petBreed,
      petImage,
      petSize: petSizeLabel,
      daysLabel,
      walkTime: walkTimeLabel || '',
      travelDistanceLabel,
      paceLabel,
      preferredAreaLabel: preferredAreaPoint?.label || '',
    },
  });

  const handlePublish = async () => {
    if (
      !title.trim() ||
      !about.trim() ||
      !location.trim() ||
      !selectedDays.length ||
      !petType ||
      !walkTime ||
      !lookingFor
    ) {
      showAppNotice(
        'Complete the post first',
        'Fill in the required title, details, days, location, pet type, walking time, and buddy preference.',
      );
      return;
    }

    if (publishLockRef.current) {
      return;
    }

    publishLockRef.current = true;
    setIsPublishing(true);

    try {
      let nextPost = buildBuddyPost(`buddy-${Date.now()}`, 'Just now');

      if (isSupabaseConfigured) {
        const result = await insertCommunityDiscoveryPostToSupabase(
          buildSupabasePayload('published'),
          authUserId,
        );
        if (!result.ok) {
          showAppNotice('Could not publish buddy search', result.message);
          return;
        }
        nextPost = buildBuddyPost(result.id, 'Just now');
      }

      onPost(nextPost);
      resetForm();
    } finally {
      publishLockRef.current = false;
      setIsPublishing(false);
    }
  };

  const handlePickPhotoFromDevice = async () => {
    const nextImage = await pickImageFromDevice();
    if (!nextImage) return;
    setSelectedPhoto(nextImage);
    setShowPhotoPicker(false);
  };

  const handleSaveDraft = async () => {
    if (publishLockRef.current) {
      return;
    }

    if (isSupabaseConfigured) {
      const result = await insertCommunityDiscoveryPostToSupabase(
        buildSupabasePayload('draft'),
        authUserId,
      );
      if (!result.ok) {
        showAppNotice('Could not save draft', result.message);
        return;
      }
      onSaveDraft(title.trim());
      return;
    }

    onSaveDraft(title.trim());
  };

  return (
    <>
      <View style={styles.formScreen}>
      <InfoBanner
        icon={<Users size={18} color={colors.white} />}
        title="Find 1-on-1 Walking Buddies"
        description="Post your availability and preferences to find a perfect walking companion for your pet!"
        color={colors.primary}
        backgroundColor="#E8EEFF"
      />

      <Card style={styles.formCard}>
        <Text style={styles.formTitle}>Buddy Search Details</Text>

        <InputField label="Post Title *" value={title} onChangeText={setTitle} placeholder="e.g., Looking for morning walking buddy" />

        <SelectField
          label="Your Pet Type *"
          placeholder="Select your pet type"
          value={petType}
          onChange={setPetType}
          options={[
            { label: 'Dog', value: 'dog' },
            { label: 'Cat', value: 'cat' },
            { label: 'Other', value: 'other' },
          ]}
        />

        <View style={styles.formTwoCol}>
          <View style={{ flex: 1 }}>
            <SelectField
              label="Pet Size"
              placeholder="Select size"
              value={petSize}
              onChange={setPetSize}
              options={[
                { label: 'Small (0-20 lbs)', value: 'small' },
                { label: 'Medium (21-50 lbs)', value: 'medium' },
                { label: 'Large (51-100 lbs)', value: 'large' },
                { label: 'Extra Large (100+ lbs)', value: 'xlarge' },
              ]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <SelectField
              label="Pet Age"
              placeholder="Select age"
              value={petAge}
              onChange={setPetAge}
              options={[
                { label: 'Puppy (0-1 year)', value: 'puppy' },
                { label: 'Young (1-3 years)', value: 'young' },
                { label: 'Adult (3-7 years)', value: 'adult' },
                { label: 'Senior (7+ years)', value: 'senior' },
              ]}
            />
          </View>
        </View>

        <InputField
          label="About You & Your Pet *"
          value={about}
          onChangeText={setAbout}
          placeholder="Tell potential buddies about yourself and your pet..."
          multiline
          numberOfLines={4}
        />

        <SelectField
          label="Preferred Walking Time *"
          placeholder="When do you prefer to walk?"
          value={walkTime}
          onChange={setWalkTime}
          options={[
            { label: 'Early Morning (5-8 AM)', value: 'early-morning' },
            { label: 'Morning (8-11 AM)', value: 'morning' },
            { label: 'Midday (11 AM-2 PM)', value: 'midday' },
            { label: 'Afternoon (2-5 PM)', value: 'afternoon' },
            { label: 'Evening (5-8 PM)', value: 'evening' },
            { label: 'Night (8 PM+)', value: 'night' },
            { label: 'Flexible', value: 'flexible' },
          ]}
        />

        <View style={{ gap: spacing.sm }}>
          <Text style={styles.fieldTitle}>Days Available *</Text>
          <View style={styles.daysGrid}>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
              <Chip
                key={day}
                label={day}
                active={selectedDays.includes(day)}
                onPress={() => toggleDay(day)}
              />
            ))}
          </View>
        </View>

        <InputField
          label="Preferred Area *"
          value={location}
          onChangeText={handleLocationChange}
          placeholder="Enter your area or neighborhood"
          icon={<MapPin size={16} color={colors.textSoft} />}
        />
        <Pressable style={styles.mapPreview} onPress={() => setShowLocationPicker(true)}>
          <MapPin size={28} color={colors.textSoft} />
          <Text style={styles.mapPreviewText}>
            {preferredAreaPoint?.label || 'Tap to set preferred area on the map'}
          </Text>
          <Text style={styles.mapPreviewSubtext}>
            {preferredAreaPoint ? 'Pinned for this buddy search' : 'You can also keep using the area field only'}
          </Text>
        </Pressable>

        <SelectField
          label="Distance Willing to Travel"
          placeholder="How far will you travel?"
          value={travelDistance}
          onChange={setTravelDistance}
          options={[
            { label: 'Within 1 mile', value: '1' },
            { label: 'Within 3 miles', value: '3' },
            { label: 'Within 5 miles', value: '5' },
            { label: 'Within 10 miles', value: '10' },
            { label: 'Any distance', value: 'any' },
          ]}
        />

        <SelectField
          label="Looking For *"
          placeholder="What type of buddy are you seeking?"
          value={lookingFor}
          onChange={setLookingFor}
          options={[
            { label: 'Any Pet Owner', value: 'any' },
            { label: 'Dog Owners Only', value: 'dogs' },
            { label: 'Cat Owners Only', value: 'cats' },
            { label: 'Small Dog Owners', value: 'small-dogs' },
            { label: 'Large Dog Owners', value: 'large-dogs' },
            { label: 'Similar Size Pets', value: 'similar' },
            { label: 'Similar Age Pets', value: 'similar-age' },
          ]}
        />

        <UploadPlaceholder
          label="Add Pet Photo (Optional)"
          description="Add a photo of your pet"
          previewUri={selectedPhoto}
          onPress={() => setShowPhotoPicker(true)}
        />

        <ToggleRow
          title="Public Post"
          description={isPublic ? 'Anyone can see your buddy search' : 'Only approved connections can see this'}
          value={isPublic}
          onValueChange={setIsPublic}
        />

        <WarningCard>
          For your safety, meet in public places and let someone know where you're going. Never share personal information until you feel comfortable.
        </WarningCard>

        <View style={styles.formActionRow}>
          <AppButton
            label="Save Draft"
            variant="outline"
            fullWidth
            style={{ flex: 1 }}
            disabled={isPublishing}
            onPress={() => void handleSaveDraft()}
          />
          <AppButton
            label={isPublishing ? 'Posting...' : 'Post Buddy Search'}
            fullWidth
            style={{ flex: 1 }}
            loading={isPublishing}
            onPress={() => void handlePublish()}
          />
        </View>
      </Card>
      </View>

      <AppModal
        visible={showPhotoPicker}
        onClose={() => setShowPhotoPicker(false)}
        presentation="center"
      >
        <View style={styles.modalDialogHeader}>
          <View style={styles.modalDialogHeaderContent}>
            <Text style={styles.modalDialogTitle}>Choose a pet photo</Text>
            <Text style={styles.modalDialogSubtitle}>
              Upload from your device or pick one of your current Pawchio images.
            </Text>
          </View>
          <AppButton
            variant="ghost"
            size="icon"
            icon={<X size={18} color={colors.textMuted} />}
            onPress={() => setShowPhotoPicker(false)}
          />
        </View>
        <AppButton
          label="Upload from device"
          variant="outline"
          fullWidth
          onPress={() => void handlePickPhotoFromDevice()}
        />
        <ScrollView
          style={{ maxHeight: 360 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.galleryGrid}
        >
          {galleryImages.length ? (
            galleryImages.map((image) => (
              <Pressable
                key={image}
                onPress={() => {
                  setSelectedPhoto(image);
                  setShowPhotoPicker(false);
                }}
                style={styles.galleryTile}
              >
                <Image source={{ uri: image }} style={styles.galleryImage} resizeMode="cover" />
              </Pressable>
            ))
          ) : (
            <View style={styles.emptyGalleryPanel}>
              <Text style={styles.emptyStateBody}>
                Upload a photo from your device or reuse one of your existing Pawchio images.
              </Text>
            </View>
          )}
        </ScrollView>
      </AppModal>

      <AppModal
        visible={showLocationPicker}
        onClose={() => setShowLocationPicker(false)}
        presentation="center"
      >
        <Text style={styles.modalDialogTitle}>Pick a preferred area pin</Text>
        <Text style={styles.modalDialogSubtitle}>
          Tap the map to place a pin or use your current location.
        </Text>
        <AppButton
          label="Use Current Location"
          variant="outline"
          fullWidth
          disabled={
            approximateWebLocation.isLoadingApproximateLocation &&
            !resolvedPreferredAreaLocation
          }
          onPress={() => void handleUseCurrentPreferredArea()}
        />
        <DiscoveryLocationBanner
          exactLocation={gpsLocation.currentLocation}
          exactLocationError={gpsLocation.locationError}
          approximateLocation={approximateWebLocation.approximateLocation}
          approximateLocationError={approximateWebLocation.approximateLocationError}
          isLoadingApproximateLocation={approximateWebLocation.isLoadingApproximateLocation}
          style={{ marginTop: spacing.sm }}
        />
        <AppMap
          style={styles.mapPickerCanvas}
          markers={[]}
          draftPin={preferredAreaDraftPin}
          onMapPress={handlePreferredAreaMapPress}
          userLocation={resolvedPreferredAreaLocation}
          showsUserLocation={Boolean(resolvedPreferredAreaLocation)}
        />
        <Text style={styles.mapPickerHelperText}>
          {preferredAreaPoint
            ? `Selected: ${preferredAreaPoint.label}`
            : 'Tap anywhere on the map to place your preferred area pin.'}
        </Text>
      </AppModal>
    </>
  );
}

function PostActivityTab({
  viewerProfile,
  onSaveDraft,
  onPublish,
  authUserId,
}: {
  viewerProfile: UserProfile;
  onSaveDraft: (title: string) => void;
  onPublish: (activity: ActivityItem) => void;
  authUserId?: string | null;
}) {
  const [isPublic, setIsPublic] = useState(true);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [dateTouched, setDateTouched] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [time, setTime] = useState('');
  const [location, setLocation] = useState('');
  const [maxParticipants, setMaxParticipants] = useState('');
  const [activityType, setActivityType] = useState<string>();
  const [requirements, setRequirements] = useState<string>();
  const [selectedPhoto, setSelectedPhoto] = useState<string>();
  const [showPhotoPicker, setShowPhotoPicker] = useState(false);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [meetingPoint, setMeetingPoint] = useState<DraftMapLocation | null>(null);
  const publishLockRef = useRef(false);
  const meetingPointRequestRef = useRef(0);
  const gpsLocation = useGpsLocation();
  const approximateWebLocation = useApproximateWebLocation();
  const galleryImages = useMemo(
    () => buildGalleryImages(viewerProfile),
    [viewerProfile],
  );
  const resolvedMeetingLocation =
    gpsLocation.currentLocation ?? approximateWebLocation.approximateLocation;
  const dateError =
    dateTouched || submitAttempted ? getEventDateError(date) : null;
  const meetingDraftPin = meetingPoint
    ? {
        latitude: meetingPoint.lat,
        longitude: meetingPoint.lng,
      }
    : null;

  const handleLocationChange = (nextLocation: string) => {
    setLocation(nextLocation);
    if (
      meetingPoint &&
      nextLocation.trim().toLowerCase() !== meetingPoint.label.trim().toLowerCase()
    ) {
      setMeetingPoint(null);
    }
  };

  const handleEventMapPress = (coordinate: Coordinate) => {
    void hydrateDraftMapLocation(
      coordinate,
      meetingPointRequestRef,
      setMeetingPoint,
      setLocation,
    );
  };

  const handleUseCurrentMeetingPoint = async () => {
    const nextLocation =
      resolvedMeetingLocation ?? (await gpsLocation.requestCurrentLocation());

    if (!nextLocation) {
      const reason =
        gpsLocation.locationError ??
        approximateWebLocation.approximateLocationError ??
        'Allow location access and make sure GPS is enabled to use your current position.';
      showAppNotice(
        'Location unavailable',
        reason,
      );
      return;
    }

    setShowLocationPicker(false);
    void hydrateDraftMapLocation(
      nextLocation,
      meetingPointRequestRef,
      setMeetingPoint,
      setLocation,
    );
  };

  const resetForm = () => {
    setIsPublic(true);
    setTitle('');
    setDescription('');
    setDate('');
    setDateTouched(false);
    setSubmitAttempted(false);
    setTime('');
    setLocation('');
    setMaxParticipants('');
    setActivityType(undefined);
    setRequirements(undefined);
    setSelectedPhoto(undefined);
    setMeetingPoint(null);
    meetingPointRequestRef.current += 1;
  };

  const buildSupabasePayload = (status: 'draft' | 'published') => ({
    kind: 'activity' as const,
    status,
    title: title.trim() || (status === 'draft' ? 'Draft activity' : ''),
    activityType,
    description: description.trim() || undefined,
    activityDate: date.trim() || undefined,
    activityTime: time.trim() || undefined,
    locationText: location.trim(),
    latitude: meetingPoint?.lat ?? null,
    longitude: meetingPoint?.lng ?? null,
    maxParticipants:
      maxParticipants.trim() === ''
        ? null
        : Number.parseInt(maxParticipants, 10) > 0
          ? Number.parseInt(maxParticipants, 10)
          : null,
    petRequirements: requirements,
    imageUrl: selectedPhoto,
    isPublic,
    metadata: {
      coverImage: selectedPhoto || '',
    },
  });

  const handlePickPhotoFromDevice = async () => {
    const nextImage = await pickImageFromDevice();
    if (!nextImage) return;
    setSelectedPhoto(nextImage);
    setShowPhotoPicker(false);
  };

  const handleSaveDraft = async () => {
    if (publishLockRef.current) {
      return;
    }

    if (isSupabaseConfigured) {
      const result = await insertCommunityDiscoveryPostToSupabase(
        buildSupabasePayload('draft'),
        authUserId,
      );
      if (!result.ok) {
        showAppNotice('Could not save draft', result.message);
        return;
      }
      showAppNotice(
        'Draft saved',
        `${title.trim() || 'Your activity'} is stored in your account.`,
      );
      return;
    }

    onSaveDraft(title.trim());
  };

  const handlePublish = async () => {
    if (
      !title.trim() ||
      !description.trim() ||
      !date.trim() ||
      !time.trim() ||
      !location.trim() ||
      !activityType
    ) {
      showAppNotice(
        'Complete the activity details',
        'Fill in the required title, type, description, date, time, and location first.',
      );
      return;
    }

    if (publishLockRef.current) {
      return;
    }

    publishLockRef.current = true;
    setIsPublishing(true);

    try {
      let nextId = `activity-${Date.now()}`;

      if (isSupabaseConfigured) {
        const result = await insertCommunityDiscoveryPostToSupabase(
          buildSupabasePayload('published'),
          authUserId,
        );
        if (!result.ok) {
          showAppNotice('Could not publish activity', result.message);
          return;
        }
        nextId = result.id;
      }

      const maxParsed = Number.parseInt(maxParticipants, 10);
      const maxVal = Number.isFinite(maxParsed) && maxParsed > 0 ? maxParsed : 20;

      onPublish({
        id: nextId,
        title: title.trim(),
        type: activityType.replace(/-/g, ' '),
        organizer: viewerProfile.username,
        organizerAvatar: viewerProfile.avatar,
        date: date.trim(),
        time: time.trim(),
        location: location.trim(),
        description: description.trim(),
        maxParticipants: maxVal,
        currentParticipants: 1,
        petRequirement: requirements ? requirements.replace(/-/g, ' ') : 'All pets welcome',
        distance: meetingPoint ? 'Map pinned' : 'New',
        latitude: meetingPoint?.lat ?? null,
        longitude: meetingPoint?.lng ?? null,
        image: selectedPhoto,
      });
      resetForm();
    } finally {
      publishLockRef.current = false;
      setIsPublishing(false);
    }
  };

  return (
    <>
      <View style={styles.formScreen}>
      <InfoBanner
        icon={<Calendar size={18} color={colors.white} />}
        title="Create a Group Activity"
        description="Organize playdates, group walks, cafe meetups, or any pet-friendly gathering!"
        color={colors.primary}
        backgroundColor="#E8EEFF"
      />

      <Card style={styles.formCard}>
        <Text style={styles.formTitle}>Activity Details</Text>

        <InputField
          label="Activity Title *"
          value={title}
          onChangeText={setTitle}
          placeholder="e.g., Group Dog Playdate at a local park"
        />

        <SelectField
          label="Activity Type *"
          placeholder="Select activity type"
          value={activityType}
          onChange={setActivityType}
          options={[
            { label: 'Group Walk', value: 'walk' },
            { label: 'Playdate', value: 'playdate' },
            { label: 'Cafe Meetup', value: 'cafe' },
            { label: 'Park Hangout', value: 'park' },
            { label: 'Beach Trip', value: 'beach' },
            { label: 'Training Session', value: 'training' },
            { label: 'Other', value: 'other' },
          ]}
        />

        <InputField
          label="Description *"
          value={description}
          onChangeText={setDescription}
          placeholder="Describe your activity..."
          multiline
          numberOfLines={4}
        />

        <View style={styles.formTwoCol}>
          <View style={{ flex: 1 }}>
            <DatePickerField
              label="Date *"
              value={date}
              onChange={(nextValue) => {
                setDate(nextValue);
                setDateTouched(true);
              }}
              errorText={dateError ?? undefined}
            />
          </View>
          <View style={{ flex: 1 }}>
            <TimePickerField
              label="Time *"
              value={time}
              onChange={setTime}
            />
          </View>
        </View>

        <InputField
          label="Location *"
          value={location}
          onChangeText={handleLocationChange}
          placeholder="Enter address or place name"
          icon={<MapPin size={16} color={colors.textSoft} />}
        />

        <Pressable style={styles.mapPreview} onPress={() => setShowLocationPicker(true)}>
          <MapPin size={28} color={colors.textSoft} />
          <Text style={styles.mapPreviewText}>
            {meetingPoint?.label || 'Tap to set meetup pin on the map'}
          </Text>
          <Text style={styles.mapPreviewSubtext}>
            {meetingPoint ? 'Pinned for this event' : 'You can also keep using the location field only'}
          </Text>
        </Pressable>

        <InputField
          label="Max Participants"
          value={maxParticipants}
          onChangeText={setMaxParticipants}
          placeholder="Leave empty for unlimited"
          icon={<Users size={16} color={colors.textSoft} />}
          keyboardType="numeric"
        />

        <SelectField
          label="Pet Requirements"
          placeholder="Any pets welcome"
          value={requirements}
          onChange={setRequirements}
          options={[
            { label: 'All Pets Welcome', value: 'all' },
            { label: 'Dogs Only', value: 'dogs-only' },
            { label: 'Cats Only', value: 'cats-only' },
            { label: 'Small Pets Only', value: 'small' },
            { label: 'Large Pets Only', value: 'large' },
            { label: 'Friendly Pets Only', value: 'friendly' },
          ]}
        />

        <UploadPlaceholder
          label="Add Photo (Optional)"
          description="Add a cover photo"
          previewUri={selectedPhoto}
          onPress={() => setShowPhotoPicker(true)}
        />

        <ToggleRow
          title="Public Activity"
          description={isPublic ? 'Anyone can see and join this activity' : 'Only invited people can see this activity'}
          value={isPublic}
          onValueChange={setIsPublic}
        />

        <WarningCard>
          Please ensure your activity follows community guidelines and local regulations regarding pets in public spaces.
        </WarningCard>

        <View style={styles.formActionRow}>
          <AppButton
            label="Save Draft"
            variant="outline"
            fullWidth
            style={{ flex: 1 }}
            disabled={isPublishing}
            onPress={() => void handleSaveDraft()}
          />
          <AppButton
            label={isPublishing ? 'Publishing...' : 'Publish Activity'}
            fullWidth
            style={{ flex: 1 }}
            loading={isPublishing}
            onPress={() => void handlePublish()}
          />
        </View>
      </Card>
      </View>

      <AppModal
        visible={showPhotoPicker}
        onClose={() => setShowPhotoPicker(false)}
        presentation="center"
      >
        <View style={styles.modalDialogHeader}>
          <View style={styles.modalDialogHeaderContent}>
            <Text style={styles.modalDialogTitle}>Choose a cover photo</Text>
            <Text style={styles.modalDialogSubtitle}>
              Upload from your device or pick one of your existing images for this community event.
            </Text>
          </View>
          <AppButton
            variant="ghost"
            size="icon"
            icon={<X size={18} color={colors.textMuted} />}
            onPress={() => setShowPhotoPicker(false)}
          />
        </View>
        <AppButton
          label="Upload from device"
          variant="outline"
          fullWidth
          onPress={() => void handlePickPhotoFromDevice()}
        />
        <ScrollView
          style={{ maxHeight: 360 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.galleryGrid}
        >
          {galleryImages.length ? (
            galleryImages.map((image) => (
              <Pressable
                key={image}
                onPress={() => {
                  setSelectedPhoto(image);
                  setShowPhotoPicker(false);
                }}
                style={styles.galleryTile}
              >
                <Image source={{ uri: image }} style={styles.galleryImage} resizeMode="cover" />
              </Pressable>
            ))
          ) : (
            <View style={styles.emptyGalleryPanel}>
              <Text style={styles.emptyStateBody}>
                Upload a photo from your device or reuse one of your existing Pawchio images.
              </Text>
            </View>
          )}
        </ScrollView>
      </AppModal>

      <AppModal
        visible={showLocationPicker}
        onClose={() => setShowLocationPicker(false)}
        presentation="center"
      >
        <Text style={styles.modalDialogTitle}>Pick a meetup pin</Text>
        <Text style={styles.modalDialogSubtitle}>
          Tap the map to place a pin or use your current location.
        </Text>
        <AppButton
          label="Use Current Location"
          variant="outline"
          fullWidth
          disabled={
            approximateWebLocation.isLoadingApproximateLocation &&
            !resolvedMeetingLocation
          }
          onPress={() => void handleUseCurrentMeetingPoint()}
        />
        <DiscoveryLocationBanner
          exactLocation={gpsLocation.currentLocation}
          exactLocationError={gpsLocation.locationError}
          approximateLocation={approximateWebLocation.approximateLocation}
          approximateLocationError={approximateWebLocation.approximateLocationError}
          isLoadingApproximateLocation={
            approximateWebLocation.isLoadingApproximateLocation
          }
          style={{ marginTop: spacing.sm }}
        />
        <AppMap
          style={styles.mapPickerCanvas}
          markers={[]}
          draftPin={meetingDraftPin}
          onMapPress={handleEventMapPress}
          userLocation={resolvedMeetingLocation}
          showsUserLocation={Boolean(resolvedMeetingLocation)}
        />
        <Text style={styles.mapPickerHelperText}>
          {meetingPoint
            ? `Selected: ${meetingPoint.label}`
            : 'Tap anywhere on the map to place your meetup pin.'}
        </Text>
      </AppModal>
    </>
  );
}

function DatePickerField({
  label,
  value,
  onChange,
  errorText,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  errorText?: string;
}) {
  const [open, setOpen] = useState(false);
  const selectedDate = useMemo(() => parseEventDate(value), [value]);
  const [monthCursor, setMonthCursor] = useState<Date>(() =>
    getStartOfLocalMonth(selectedDate ?? new Date()),
  );
  const currentMonth = useMemo(() => getStartOfLocalMonth(new Date()), []);
  const canGoPrevious =
    monthCursor.getFullYear() > currentMonth.getFullYear() ||
    (monthCursor.getFullYear() === currentMonth.getFullYear() &&
      monthCursor.getMonth() > currentMonth.getMonth());
  const calendarDays = useMemo(
    () => buildCalendarDays(monthCursor),
    [monthCursor],
  );

  useEffect(() => {
    if (!open) {
      return;
    }

    setMonthCursor(getStartOfLocalMonth(selectedDate ?? new Date()));
  }, [open, selectedDate]);

  return (
    <>
      <View style={styles.fieldGroup}>
        <Text style={styles.fieldTitle}>{label}</Text>
        <Pressable
          onPress={() => setOpen(true)}
          style={({ pressed }) => [
            styles.datePickerField,
            errorText && styles.datePickerFieldError,
            pressed && { opacity: 0.96 },
          ]}
        >
          <Calendar size={16} color={colors.textSoft} />
          <Text
            style={[
              styles.datePickerFieldValue,
              !selectedDate && styles.datePickerFieldPlaceholder,
            ]}
          >
            {formatEventDateLabel(value)}
          </Text>
        </Pressable>
        {errorText ? <Text style={styles.fieldErrorText}>{errorText}</Text> : null}
      </View>

      <AppModal visible={open} onClose={() => setOpen(false)} presentation="center">
        <View style={styles.datePickerHeader}>
          <AppButton
            variant="ghost"
            size="icon"
            icon={<ChevronLeft size={18} color={colors.text} />}
            disabled={!canGoPrevious}
            onPress={() => {
              if (!canGoPrevious) return;
              setMonthCursor((current) => addMonths(current, -1));
            }}
          />
          <Text style={styles.modalDialogTitle}>
            {monthCursor.toLocaleDateString(undefined, {
              month: 'long',
              year: 'numeric',
            })}
          </Text>
          <AppButton
            variant="ghost"
            size="icon"
            icon={<ChevronRight size={18} color={colors.text} />}
            onPress={() => setMonthCursor((current) => addMonths(current, 1))}
          />
        </View>

        <View style={styles.calendarWeekdayRow}>
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((weekday) => (
            <Text key={weekday} style={styles.calendarWeekdayLabel}>
              {weekday}
            </Text>
          ))}
        </View>

        <View style={styles.calendarGrid}>
          {calendarDays.map((day) => {
            const isSelected =
              selectedDate?.getTime() === day.date.getTime();

            return (
              <Pressable
                key={day.key}
                disabled={day.isDisabled}
                onPress={() => {
                  onChange(formatEventDateValue(day.date));
                  setOpen(false);
                }}
                style={({ pressed }) => [
                  styles.calendarDayCell,
                  !day.isCurrentMonth && styles.calendarDayCellOutsideMonth,
                  day.isDisabled && styles.calendarDayCellDisabled,
                  isSelected && styles.calendarDayCellSelected,
                  pressed && !day.isDisabled && { opacity: 0.9 },
                ]}
              >
                <Text
                  style={[
                    styles.calendarDayLabel,
                    !day.isCurrentMonth && styles.calendarDayLabelOutsideMonth,
                    day.isDisabled && styles.calendarDayLabelDisabled,
                    isSelected && styles.calendarDayLabelSelected,
                  ]}
                >
                  {day.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.formActionRow}>
          <AppButton
            label="Today"
            variant="outline"
            fullWidth
            style={{ flex: 1 }}
            onPress={() => {
              onChange(formatEventDateValue(getStartOfLocalDay(new Date())));
              setOpen(false);
            }}
          />
          <AppButton
            label="Close"
            fullWidth
            style={{ flex: 1 }}
            onPress={() => setOpen(false)}
          />
        </View>
      </AppModal>
  </>
  );
}

function TimePickerField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selectedTime = value.trim();

  return (
    <>
      <View style={styles.fieldGroup}>
        <Text style={styles.fieldTitle}>{label}</Text>
        <Pressable
          onPress={() => setOpen(true)}
          style={({ pressed }) => [
            styles.datePickerField,
            pressed && { opacity: 0.96 },
          ]}
        >
          <Clock size={16} color={colors.textSoft} />
          <Text
            style={[
              styles.datePickerFieldValue,
              !selectedTime && styles.datePickerFieldPlaceholder,
            ]}
          >
            {selectedTime || 'Select time'}
          </Text>
        </Pressable>
      </View>

      <AppModal visible={open} onClose={() => setOpen(false)} presentation="center">
        <View style={styles.modalDialogHeader}>
          <View style={styles.modalDialogHeaderContent}>
            <Text style={styles.modalDialogTitle}>{label}</Text>
            <Text style={styles.modalDialogSubtitle}>
              Pick the start time for your activity.
            </Text>
          </View>
          <AppButton
            variant="ghost"
            size="icon"
            icon={<X size={18} color={colors.textMuted} />}
            onPress={() => setOpen(false)}
          />
        </View>

        <ScrollView
          style={{ maxHeight: 360 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.timePickerGrid}
        >
          {TIME_PICKER_OPTIONS.map((option) => {
            const isSelected = option.label === selectedTime;
            return (
              <Pressable
                key={option.id}
                onPress={() => {
                  onChange(option.label);
                  setOpen(false);
                }}
                style={({ pressed }) => [
                  styles.timePickerOption,
                  isSelected && styles.timePickerOptionSelected,
                  pressed && { opacity: 0.92 },
                ]}
              >
                <Text
                  style={[
                    styles.timePickerOptionLabel,
                    isSelected && styles.timePickerOptionLabelSelected,
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.formActionRow}>
          <AppButton
            label="Now"
            variant="outline"
            fullWidth
            style={{ flex: 1 }}
            onPress={() => {
              onChange(getRoundedCurrentTimeLabel());
              setOpen(false);
            }}
          />
          <AppButton
            label="Close"
            fullWidth
            style={{ flex: 1 }}
            onPress={() => setOpen(false)}
          />
        </View>
      </AppModal>
    </>
  );
}

export function PetFriendlyMap({
  viewerProfile,
  authUserId,
}: {
  viewerProfile: UserProfile;
  authUserId?: string | null;
}) {
  const [markerItems, setMarkerItems] = useState<MapMarker[]>([]);
  const [selectedMarker, setSelectedMarker] = useState<MapMarker | null>(null);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [filter, setFilter] = useState<'all' | MapMarkerType>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [placeType, setPlaceType] = useState<string>();
  const [placeName, setPlaceName] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [facilities, setFacilities] = useState('');
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [draftCoordinates, setDraftCoordinates] = useState<DraftMapLocation | null>(
    null,
  );
  const draftLocationRequestRef = useRef(0);
  const gpsLocation = useGpsLocation();
  const approximateWebLocation = useApproximateWebLocation();

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      // Keep location updates flowing so the map can show "you" + nearby places together.
      const started = await gpsLocation.startWatching({ filterReliablePoints: true });
      if (cancelled) return;

      // If watching could not start (transient failures happen on web), try a one-off refresh.
      if (!started && !gpsLocation.currentLocation && gpsLocation.permissionState !== 'denied') {
        await gpsLocation.refreshCurrentLocation();
      }
    })();

    return () => {
      cancelled = true;
      gpsLocation.stopWatching();
    };
  }, [gpsLocation.permissionState]);

  useEffect(() => {
    let isActive = true;

    void loadCustomMapMarkers(authUserId).then((customMarkers) => {
      if (!isActive || customMarkers.length === 0) {
        return;
      }

      setMarkerItems((current) => {
        const customIds = new Set(customMarkers.map((marker) => marker.id));
        return [
          ...customMarkers,
          ...current.filter((marker) => !customIds.has(marker.id)),
        ];
      });
    });

    return () => {
      isActive = false;
    };
  }, [authUserId]);

  const filteredMarkers = useMemo(() => {
    let results =
      filter === 'all'
        ? markerItems
        : markerItems.filter((marker) => marker.type === filter);
    const normalized = searchTerm.trim().toLowerCase();
    if (normalized) {
      results = results.filter((marker) =>
        [marker.name, marker.description].some((value) =>
          value.toLowerCase().includes(normalized),
        ),
      );
    }
    return results;
  }, [filter, markerItems, searchTerm]);

  const mapViewMarkers = useMemo<AppMapMarker[]>(
    () =>
      filteredMarkers.map((marker) => ({
        id: marker.id,
        title: marker.name,
        description: marker.description,
        coordinate: {
          latitude: marker.lat,
          longitude: marker.lng,
        },
        pinColor: getMarkerColor(marker.type),
        kind: marker.type,
      })),
    [filteredMarkers],
  );

  const draftPin = useMemo<Coordinate | null>(
    () =>
      draftCoordinates
        ? {
            latitude: draftCoordinates.lat,
            longitude: draftCoordinates.lng,
          }
        : null,
    [draftCoordinates],
  );
  const resolvedUserLocation =
    gpsLocation.currentLocation ?? approximateWebLocation.approximateLocation;

  const resetLocationDraft = () => {
    draftLocationRequestRef.current += 1;
    setPlaceType(undefined);
    setPlaceName('');
    setAddress('');
    setDescription('');
    setFacilities('');
    setDraftCoordinates(null);
  };

  const handleAddressChange = (nextAddress: string) => {
    setAddress(nextAddress);
    if (
      draftCoordinates &&
      nextAddress.trim().toLowerCase() !== draftCoordinates.label.trim().toLowerCase()
    ) {
      setDraftCoordinates(null);
    }
  };

  const handleMapMarkerPress = (markerId: string) => {
    const marker = markerItems.find((item) => item.id === markerId);
    if (marker) {
      setSelectedMarker(marker);
    }
  };

  const handleDraftMapPress = (coordinate: Coordinate) => {
    void hydrateDraftMapLocation(
      coordinate,
      draftLocationRequestRef,
      setDraftCoordinates,
      setAddress,
    );
  };

  const handleUseCurrentDraftLocation = async () => {
    const nextLocation =
      resolvedUserLocation ?? (await gpsLocation.requestCurrentLocation());

    if (!nextLocation) {
      const reason =
        gpsLocation.locationError ??
        approximateWebLocation.approximateLocationError ??
        'Allow location access and make sure GPS is enabled to use your current position.';
      showAppNotice(
        'Location unavailable',
        reason,
      );
      return;
    }

    setShowLocationPicker(false);
    void hydrateDraftMapLocation(
      nextLocation,
      draftLocationRequestRef,
      setDraftCoordinates,
      setAddress,
    );
  };

  const handleAddLocation = async () => {
    if (!placeType || !placeName.trim() || !address.trim() || !description.trim()) {
      showAppNotice(
        'Complete the location details',
        'Add the place type, name, address, and description before publishing.',
      );
      return;
    }

    if (!draftCoordinates) {
      showAppNotice(
        'Pin location required',
        'Pick a location on the map or use your current location before adding this place.',
      );
      return;
    }

    const candidateLocation: Coordinate = {
      latitude: draftCoordinates.lat,
      longitude: draftCoordinates.lng,
    };
    const distanceLabel =
      resolvedUserLocation != null
        ? formatDistanceFromMeters(
            distanceBetweenMeters(resolvedUserLocation, candidateLocation),
            'km',
          )
        : 'Community';

    const nextMarker: MapMarker = {
      id: `marker-${Date.now()}`,
      name: placeName.trim(),
      type: placeType as MapMarkerType,
      lat: draftCoordinates.lat,
      lng: draftCoordinates.lng,
      rating: placeType === 'warning' ? 0 : 5,
      reviews: 1,
      distance: distanceLabel,
      description: description.trim(),
      facilities: facilities
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
      createdByUserId: authUserId?.trim() || null,
    };

    setMarkerItems((current) => [nextMarker, ...current]);
    setSelectedMarker(nextMarker);
    setShowLocationPicker(false);
    setShowAddDialog(false);
    resetLocationDraft();
    const result = await appendCustomMapMarker(nextMarker, authUserId);
    if (!result.ok) {
      setMarkerItems((current) =>
        current.filter((marker) => marker.id !== nextMarker.id),
      );
      setSelectedMarker((current) =>
        current?.id === nextMarker.id ? null : current,
      );
      showAppNotice('Could not add location', result.message);
      return;
    }
    showAppNotice(
      'Location added',
      `${nextMarker.name} is now pinned on your community map.`,
    );

    void appendNotification({
      id: `notif-map-${Date.now()}`,
      type: 'follow',
      username: viewerProfile.username,
      userAvatar: viewerProfile.avatar,
      message: `added "${nextMarker.name}" to the map`,
      timestamp: 'Just now',
      postImage: viewerProfile.avatar,
    });
  };

  const canDeleteMapMarker = (marker: MapMarker) => {
    if (!isSupabaseConfigured) {
      return true;
    }
    const self = authUserId?.trim();
    const owner = marker.createdByUserId?.trim();
    return Boolean(self && owner && owner === self);
  };

  const handleDeleteLocation = async (marker: MapMarker) => {
    if (!canDeleteMapMarker(marker)) {
      showAppNotice(
        'Cannot remove this place',
        'You can only remove pet-friendly pins you added yourself.',
      );
      return;
    }

    const previousMarkers = markerItems;
    const previousSelected = selectedMarker;

    setMarkerItems((current) =>
      current.filter((currentMarker) => currentMarker.id !== marker.id),
    );
    setSelectedMarker((current) => (current?.id === marker.id ? null : current));

    const result = await removeCustomMapMarker(marker.id, authUserId);
    if (!result.ok) {
      setMarkerItems(previousMarkers);
      setSelectedMarker(previousSelected);
      showAppNotice('Could not delete location', result.message);
      return;
    }

    showAppNotice('Location removed', `${marker.name} was removed from the map.`);
  };

  const closeAddLocationDialog = () => {
    setShowLocationPicker(false);
    setShowAddDialog(false);
  };

  const mapLocationPickerOverlay = showLocationPicker ? (
    <View style={styles.mapPickerOverlayWrap}>
      <Pressable
        style={styles.mapPickerOverlayBackdrop}
        onPress={() => setShowLocationPicker(false)}
      />
      <View style={styles.mapPickerOverlayCenter} pointerEvents="box-none">
        <View style={styles.mapPickerOverlayCard}>
          <Text style={styles.modalDialogTitle}>Set the map pin</Text>
          <Text style={styles.modalDialogSubtitle}>
            Tap the map to drop a pin or use your current location.
          </Text>
          <AppButton
            label="Use Current Location"
            variant="outline"
            fullWidth
            disabled={
              approximateWebLocation.isLoadingApproximateLocation &&
              !resolvedUserLocation
            }
            onPress={() => void handleUseCurrentDraftLocation()}
          />
          <DiscoveryLocationBanner
            exactLocation={gpsLocation.currentLocation}
            exactLocationError={gpsLocation.locationError}
            approximateLocation={approximateWebLocation.approximateLocation}
            approximateLocationError={approximateWebLocation.approximateLocationError}
            isLoadingApproximateLocation={
              approximateWebLocation.isLoadingApproximateLocation
            }
            style={{ marginTop: spacing.sm }}
          />
          <AppMap
            style={styles.mapPickerCanvas}
            markers={mapViewMarkers}
            draftPin={draftPin}
            onMapPress={handleDraftMapPress}
            userLocation={resolvedUserLocation}
            showsUserLocation={Boolean(resolvedUserLocation)}
          />
          <Text style={styles.mapPickerHelperText}>
            {draftCoordinates
              ? `Selected: ${draftCoordinates.label}`
              : 'Tap anywhere on the map to place your new location pin.'}
          </Text>
        </View>
      </View>
    </View>
  ) : null;

  return (
    <>
      <ScreenScrollView backgroundColor={colors.surface}>
        <AppHeader
          brandLogo
          title="Pet Places"
          right={
            <AppButton
              label="Add"
              size="sm"
              icon={<Plus size={16} color={colors.white} />}
              onPress={() => setShowAddDialog(true)}
            />
          }
          body={
            <View style={{ gap: spacing.sm }}>
              <InputField
                value={searchTerm}
                onChangeText={setSearchTerm}
                placeholder="Search pet-friendly places..."
                icon={<Search size={16} color={colors.textSoft} />}
              />

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                <Chip label="All" active={filter === 'all'} onPress={() => setFilter('all')} />
                <Chip label="Food" active={filter === 'restaurant'} onPress={() => setFilter('restaurant')} icon={<Utensils size={14} color={filter === 'restaurant' ? colors.white : colors.textMuted} />} />
                <Chip label="Parks" active={filter === 'park'} onPress={() => setFilter('park')} icon={<Trees size={14} color={filter === 'park' ? colors.white : colors.textMuted} />} />
                <Chip label="Hotels" active={filter === 'hotel'} onPress={() => setFilter('hotel')} icon={<Hotel size={14} color={filter === 'hotel' ? colors.white : colors.textMuted} />} />
                <Chip label="Warnings" active={filter === 'warning'} onPress={() => setFilter('warning')} icon={<AlertTriangle size={14} color={filter === 'warning' ? colors.white : colors.textMuted} />} />
              </ScrollView>
            </View>
          }
        />

        <AppMap
          style={styles.mapCanvas}
          markers={mapViewMarkers}
          draftPin={draftPin}
          onMarkerPress={handleMapMarkerPress}
          userLocation={resolvedUserLocation}
          showsUserLocation={Boolean(resolvedUserLocation)}
        />
        <DiscoveryLocationBanner
          exactLocation={gpsLocation.currentLocation}
          exactLocationError={gpsLocation.locationError}
          approximateLocation={approximateWebLocation.approximateLocation}
          approximateLocationError={approximateWebLocation.approximateLocationError}
          isLoadingApproximateLocation={
            approximateWebLocation.isLoadingApproximateLocation
          }
        />

        <View style={styles.locationsSection}>
          <View style={styles.locationTitleRow}>
            <Text style={styles.formSectionTitle}>Nearby Locations</Text>
            <Badge label={`${filteredMarkers.length} places`} variant="secondary" />
          </View>

          {filteredMarkers.length ? (
            <View style={styles.cardStack}>
              {filteredMarkers.map((marker) => (
                <Card key={marker.id} style={styles.locationCard}>
                  <View style={styles.locationCardRow}>
                    <Pressable
                      onPress={() => setSelectedMarker(marker)}
                      style={styles.locationCardPressable}
                    >
                      <View style={styles.locationCardInner}>
                        <View
                          style={[
                            styles.locationIconWrap,
                            { backgroundColor: getMarkerColor(marker.type) },
                          ]}
                        >
                          {renderMarkerIcon(marker.type, colors.white)}
                        </View>
                        <View style={styles.locationCardBody}>
                          <View style={styles.locationCardHeader}>
                            <Text style={styles.locationName}>{marker.name}</Text>
                          </View>

                      {marker.type !== 'warning' ? (
                        <View style={styles.locationRatingRow}>
                          <Star size={14} color="#FBBF24" fill="#FBBF24" />
                          <Text style={styles.locationRating}>{marker.rating}</Text>
                          <Text style={styles.locationReviews}>({marker.reviews} reviews)</Text>
                        </View>
                      ) : null}

                      <Text style={styles.locationDescription} numberOfLines={2}>
                        {marker.description}
                      </Text>

                      {marker.facilities.length ? (
                        <View style={styles.locationFacilityRow}>
                          {marker.facilities.slice(0, 3).map((facility: string) => (
                            <Badge key={facility} label={facility} variant="outline" />
                          ))}
                          {marker.facilities.length > 3 ? (
                            <Badge label={`+${marker.facilities.length - 3}`} variant="outline" />
                          ) : null}
                        </View>
                      ) : null}

                      {marker.type === 'warning' ? (
                        <Badge label="⚠️ Caution Required" variant="danger" style={{ marginTop: spacing.sm }} />
                      ) : null}
                        </View>
                      </View>
                    </Pressable>
                    {canDeleteMapMarker(marker) ? (
                      <AppButton
                        variant="ghost"
                        size="icon"
                        icon={<Trash2 size={16} color={colors.danger} />}
                        onPress={() => handleDeleteLocation(marker)}
                      />
                    ) : null}
                  </View>
                </Card>
              ))}
            </View>
          ) : (
            <View style={styles.emptyStateCard}>
              <MapPin size={24} color={colors.primary} />
              <Text style={styles.emptyStateTitle}>No places pinned yet</Text>
              <Text style={styles.emptyStateBody}>
                Add the first pet-friendly location to start building the community map.
              </Text>
            </View>
          )}
        </View>
      </ScreenScrollView>

      <AppModal
        visible={showAddDialog}
        onClose={closeAddLocationDialog}
        onRequestClose={() => {
          if (showLocationPicker) {
            setShowLocationPicker(false);
          } else {
            closeAddLocationDialog();
          }
        }}
        presentation="sheet"
        scrollable
        overlay={mapLocationPickerOverlay}
      >
        <View style={styles.modalDialogHeader}>
          <Text style={styles.modalDialogTitle}>Add Pet-Friendly Location</Text>
          <AppButton
            variant="ghost"
            size="icon"
            icon={<X size={18} color={colors.textMuted} />}
            onPress={closeAddLocationDialog}
          />
        </View>
        <View style={{ gap: spacing.md, marginTop: spacing.md }}>
          <InputField label="Place Name" value={placeName} onChangeText={setPlaceName} placeholder="Bark & Brew Cafe" />
          <SelectField
            label="Type"
            placeholder="Select type"
            value={placeType}
            onChange={setPlaceType}
            options={[
              { label: 'Restaurant/Cafe', value: 'restaurant' },
              { label: 'Hotel', value: 'hotel' },
              { label: 'Park', value: 'park' },
              { label: 'Water Station', value: 'water' },
              { label: 'Warning/Hazard', value: 'warning' },
            ]}
          />
          <InputField
            label="Address/Location"
            value={address}
            onChangeText={handleAddressChange}
            placeholder="123 Main St, City, Country"
            icon={<MapPin size={16} color={colors.textSoft} />}
          />
          <InputField
            label="Description"
            value={description}
            onChangeText={setDescription}
            placeholder="Describe the location and pet amenities..."
            multiline
            numberOfLines={3}
          />
          <InputField
            label="Facilities (comma separated)"
            value={facilities}
            onChangeText={setFacilities}
            placeholder="Water bowls, Outdoor seating, Treats"
          />
          <Pressable
            style={styles.mapPreview}
            onPress={() => setShowLocationPicker(true)}
          >
            <MapPin size={24} color={colors.textSoft} />
            <Text style={styles.mapPreviewText}>
              {draftCoordinates ? draftCoordinates.label : 'Tap to set location on map'}
            </Text>
            <Text style={styles.mapPreviewSubtext}>
              {draftCoordinates ? 'Pinned for this new place' : 'You can also keep using the address field only'}
            </Text>
          </Pressable>
          <AppButton label="Add Location" fullWidth onPress={handleAddLocation} />
        </View>
      </AppModal>

      <AppModal
        visible={!!selectedMarker}
        onClose={() => setSelectedMarker(null)}
        presentation="center"
      >
        {selectedMarker ? (
          <View style={{ gap: spacing.md }}>
            <View style={styles.selectedMarkerHeader}>
              <View
                style={[
                  styles.locationIconWrap,
                  { backgroundColor: getMarkerColor(selectedMarker.type) },
                ]}
              >
                {renderMarkerIcon(selectedMarker.type, colors.white)}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalDialogTitle}>{selectedMarker.name}</Text>
              </View>
            </View>

            {selectedMarker.type !== 'warning' ? (
              <View style={styles.locationRatingRow}>
                <Star size={15} color="#FBBF24" fill="#FBBF24" />
                <Text style={styles.locationRating}>{selectedMarker.rating}</Text>
                <Text style={styles.locationReviews}>
                  ({selectedMarker.reviews} reviews)
                </Text>
              </View>
            ) : null}

            <Text style={styles.locationDescription}>{selectedMarker.description}</Text>

            {selectedMarker.facilities.length ? (
              <View style={styles.locationFacilityRow}>
                {selectedMarker.facilities.map((facility: string) => (
                  <Badge key={facility} label={facility} variant="secondary" />
                ))}
              </View>
            ) : null}

            <View style={styles.formActionRow}>
              <AppButton
                label="Get Directions"
                fullWidth
                style={{ flex: 1 }}
                onPress={() =>
                  openMapDirections({
                    label: selectedMarker.name,
                    lat: selectedMarker.lat,
                    lng: selectedMarker.lng,
                  })
                }
              />
              <AppButton
                label="Share"
                variant="outline"
                fullWidth
                style={{ flex: 1 }}
                onPress={() =>
                  shareContent({
                    title: selectedMarker.name,
                    message: `${selectedMarker.name} · ${selectedMarker.description}`,
                    fallbackTitle: 'Location copied instead',
                  })
                }
              />
            </View>
          </View>
        ) : null}
      </AppModal>
    </>
  );
}

function NotificationRow({
  notification,
  onOpenChat,
  onOpenGroupChat,
}: {
  notification: NotificationItem;
  onOpenChat?: (peerUsername: string) => void;
  onOpenGroupChat?: (activityId: string) => void;
}) {
  const [following, setFollowing] = useState(false);
  const isMessageNotification = notification.type === 'message';
  const isGroupMessage = notification.chatKind === 'group';
  const chatThreadId = notification.chatThreadId?.trim() || '';

  return (
    <View style={styles.notificationRow}>
      <Avatar uri={notification.userAvatar} label={notification.username} size={46} />
      <View style={{ flex: 1 }}>
        <Text style={styles.notificationText}>
          <Text style={{ fontWeight: '700', color: colors.text }}>{notification.username} </Text>
          <Text style={{ color: colors.gray600 }}>{notification.message}</Text>
        </Text>
        <Text style={styles.notificationTime}>{notification.timestamp}</Text>
      </View>
      {isMessageNotification ? (
        <AppButton
          label={isGroupMessage ? 'Open' : 'Chat'}
          icon={<MessageCircle size={14} color={colors.white} />}
          size="sm"
          onPress={
            isGroupMessage
              ? onOpenGroupChat && chatThreadId
                ? () => onOpenGroupChat(chatThreadId)
                : undefined
              : onOpenChat
                ? () => onOpenChat(notification.username)
                : undefined
          }
          disabled={isGroupMessage ? !onOpenGroupChat || !chatThreadId : !onOpenChat}
        />
      ) : notification.postImage ? (
        <Image source={{ uri: notification.postImage }} style={styles.notificationThumb} resizeMode="cover" />
      ) : (
        <AppButton
          label={following ? 'Following' : 'Follow'}
          variant={following ? 'secondary' : 'outline'}
          size="sm"
          onPress={() => setFollowing((current) => !current)}
        />
      )}
    </View>
  );
}

function ActivityCard({
  activity,
  joined,
  isOwnActivity,
  resolvedUserLocation,
  onJoin,
  onViewDetails,
}: {
  activity: ActivityItem;
  joined: boolean;
  isOwnActivity: boolean;
  resolvedUserLocation?: Coordinate | null;
  onJoin: () => void;
  onViewDetails: () => void;
}) {
  const participantCount = activity.currentParticipants + (joined ? 1 : 0);
  const [imageError, setImageError] = useState(false);
  const fallbackDogImage = activity.organizerAvatar?.trim() || '';
  const activityImageUri = (activity.image || '').trim();
  const headerImageUri = !imageError && activityImageUri ? activityImageUri : fallbackDogImage;
  const distanceLabel = formatActivityDistanceLabel(activity, resolvedUserLocation);

  return (
    <Card style={styles.activityCard}>
      {headerImageUri ? (
        <Image
          source={{ uri: headerImageUri }}
          style={styles.activityImage}
          resizeMode="cover"
          onError={() => setImageError(true)}
        />
      ) : null}

      <View style={styles.activityBody}>
        <View style={styles.locationCardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.activityTitle}>{activity.title}</Text>
            <Badge label={activity.type} variant="primary" style={{ marginTop: 6 }} />
          </View>
          <Badge label={distanceLabel} variant="outline" />
        </View>

        <View style={styles.activityOrganizerRow}>
          <Avatar uri={activity.organizerAvatar} label={activity.organizer} size={24} borderColor={colors.border} />
          <Text style={styles.activityOrganizerText}>
            Organized by <Text style={{ fontWeight: '700', color: colors.text }}>{activity.organizer}</Text>
          </Text>
          {isOwnActivity ? (
            <Badge
              label="Posted by you"
              variant="secondary"
              style={styles.inlineOwnItemBadge}
            />
          ) : null}
        </View>

        <Text style={styles.locationDescription}>{activity.description}</Text>

        <View style={styles.findDetailList}>
          <View style={styles.findDetailRow}>
            <Calendar size={16} color={colors.textSoft} />
            <Text style={styles.findDetailText}>{activity.date}</Text>
            <Calendar size={16} color={colors.textSoft} />
            <Text style={styles.findDetailText}>{activity.time}</Text>
          </View>
          <View style={styles.findDetailRow}>
            <MapPin size={16} color={colors.textSoft} />
            <Text style={styles.findDetailText}>{activity.location}</Text>
          </View>
        </View>

        <View style={styles.activityParticipantsCard}>
          <View style={styles.activityParticipantsLeft}>
            <Users size={16} color={colors.primary} />
            <View>
              <Text style={styles.activityParticipantsText}>
                {participantCount}/{activity.maxParticipants} joined
              </Text>
              <Text style={styles.activityOrganizerText}>{activity.petRequirement}</Text>
            </View>
          </View>
          <View style={styles.participantDots}>
            {Array.from({ length: Math.min(3, participantCount) }).map((_, index) => (
              <View key={index} style={styles.participantDot} />
            ))}
            {participantCount > 3 ? (
              <View style={[styles.participantDot, styles.participantOverflow]}>
                <Text style={styles.participantOverflowText}>+{participantCount - 3}</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.findActionRow}>
          <AppButton
            label={isOwnActivity ? 'Your Activity' : joined ? 'Joined' : 'Join Activity'}
            icon={<CheckCircle size={16} color={colors.white} />}
            variant={joined ? 'secondary' : 'primary'}
            fullWidth
            style={{ flex: 1 }}
            disabled={isOwnActivity}
            onPress={onJoin}
          />
          <AppButton
            label="View Details"
            variant="outline"
            fullWidth
            style={{ flex: 1 }}
            onPress={onViewDetails}
          />
        </View>
      </View>
    </Card>
  );
}

function UploadPlaceholder({
  label,
  description,
  previewUri,
  onPress,
}: {
  label: string;
  description: string;
  previewUri?: string;
  onPress?: () => void;
}) {
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={styles.fieldTitle}>{label}</Text>
      <Pressable onPress={onPress}>
        <Card style={styles.uploadCard}>
          {previewUri ? (
            <Image
              source={{ uri: previewUri }}
              style={styles.uploadPreviewImage}
              resizeMode="cover"
            />
          ) : (
            <ImageIcon size={32} color={colors.textSoft} />
          )}
          <Text style={styles.uploadText}>
            {previewUri ? 'Selected image ready' : description}
          </Text>
        </Card>
      </Pressable>
    </View>
  );
}

function WarningCard({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.warningCard}>
      <AlertCircle size={16} color={colors.warning} />
      <Text style={styles.warningText}>{children}</Text>
    </View>
  );
}

function getMarkerColor(type: MapMarkerType) {
  switch (type) {
    case 'restaurant':
      return '#3B82F6';
    case 'hotel':
      return '#8B5CF6';
    case 'park':
      return '#22C55E';
    case 'water':
      return '#06B6D4';
    case 'warning':
      return '#EF4444';
    default:
      return colors.primary;
  }
}

function renderMarkerIcon(type: MapMarkerType, color: string) {
  switch (type) {
    case 'restaurant':
      return <Utensils size={16} color={color} />;
    case 'hotel':
      return <Hotel size={16} color={color} />;
    case 'park':
      return <Trees size={16} color={color} />;
    case 'water':
      return <Droplets size={16} color={color} />;
    case 'warning':
      return <AlertTriangle size={16} color={color} />;
    default:
      return <MapPin size={16} color={color} />;
  }
}

const styles = StyleSheet.create({
  topBar: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  titleBar: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleBarText: {
    ...typography.h3,
    color: colors.text,
  },
  emptyStateCard: {
    marginHorizontal: spacing.lg,
    minHeight: 320,
    gap: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatEmptyStateCard: {
    minHeight: 320,
    gap: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatLoadingStateCard: {
    width: '100%',
    maxWidth: 320,
  },
  chatLoadingWrap: {
    flex: 1,
    minHeight: 320,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyStateTitle: {
    ...typography.h3,
    color: colors.text,
    textAlign: 'center',
  },
  emptyStateBody: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
  },
  searchLoadingCard: {
    margin: spacing.lg,
  },
  findLoadingCard: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
  },
  imageGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  imageGridTile: {
    width: '33.3333%',
    aspectRatio: 1,
    padding: 1,
  },
  imageGridImage: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.gray100,
  },
  imageGridPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  selectedPreviewImage: {
    width: '100%',
    height: 240,
    borderRadius: radius.lg,
    backgroundColor: colors.gray100,
  },
  selectedPreviewPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceMuted,
  },
  selectedPreviewPlaceholderText: {
    ...typography.body,
    color: colors.textSoft,
  },
  notificationsList: {
    gap: 0,
  },
  notificationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  notificationText: {
    ...typography.body,
  },
  notificationTime: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 4,
  },
  notificationThumb: {
    width: 46,
    height: 46,
    borderRadius: radius.sm,
    backgroundColor: colors.gray100,
  },
  findHeader: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    gap: spacing.md,
  },
  findTitle: {
    ...typography.h1,
    color: colors.text,
  },
  findSubtitle: {
    ...typography.body,
    color: colors.textMuted,
  },
  findButtonRowWrap: {
    gap: spacing.sm,
  },
  findButtonRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  findTabButton: {
    flex: 1,
    borderColor: colors.gray900,
  },
  findTabButtonActive: {
    borderColor: colors.primary,
    backgroundColor: colors.white,
  },
  findPostButton: {
    flex: 1,
  },
  chatLayout: {
    gap: spacing.md,
    flex: 1,
    minHeight: 0,
  },
  chatScreenShell: {
    flex: 1,
    position: 'relative',
  },
  chatThreadList: {
    gap: 0,
  },
  chatThreadListSection: {
    gap: spacing.sm,
  },
  chatUnreadSummaryBody: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
    paddingHorizontal: spacing.lg,
  },
  chatThreadRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  chatThreadRowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  chatThreadRowPressed: {
    backgroundColor: colors.primarySoft,
  },
  chatThreadMain: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  chatScreenContent: {
    paddingBottom: spacing.xl,
  },
  chatSection: {
    paddingHorizontal: 0,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  chatComposerDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 20,
    elevation: 20,
  },
  chatComposerCard: {
    padding: spacing.sm,
    gap: spacing.xs,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  chatThreadHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  chatThreadName: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  chatThreadGroupAvatar: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatThreadPet: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
  },
  chatThreadPreview: {
    ...typography.body,
    color: colors.text,
    marginTop: 6,
  },
  chatThreadTime: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 4,
  },
  chatConversationCard: {
    padding: spacing.lg,
    gap: spacing.md,
    flex: 1,
    minHeight: 0,
  },
  chatConversationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  chatConversationPeer: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  chatConversationTitle: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  chatConversationSubtitle: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
  },
  chatMessagesScroll: {
    flex: 1,
    minHeight: 0,
  },
  chatMessagesScrollFlex: {
    flex: 1,
    minHeight: 0,
  },
  chatBoardColumn: {
    flex: 1,
    minHeight: 0,
  },
  chatConversationTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.primaryBorder,
    paddingVertical: spacing.xs,
  },
  chatConversationTopBarSide: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatConversationTopBarActions: {
    minWidth: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.xs,
    paddingRight: spacing.xs,
  },
  chatTopBarActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  deleteSelectedMessagesDialog: {
    gap: spacing.sm,
  },
  chatConversationTopBarTitle: {
    flex: 1,
    ...typography.bodyStrong,
    fontSize: 17,
    color: colors.text,
    textAlign: 'center',
  },
  chatMessagesList: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    flexGrow: 1,
    justifyContent: 'flex-end',
  },
  /** Empty thread: do not use flex-end (it pins the placeholder above the composer). */
  chatMessagesListEmpty: {
    flexGrow: 1,
    justifyContent: 'flex-start',
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.sm,
  },
  chatComposer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  chatComposerField: {
    flex: 1,
  },
  chatComposerInputShell: {
    minHeight: 44,
  },
  chatComposerInput: {
    minHeight: 44,
    paddingVertical: 10,
  },
  chatComposerSendButton: {
    width: 44,
    height: 44,
    paddingHorizontal: 0,
    alignSelf: 'center',
  },
  chatEmptyMessages: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.md,
  },
  findSection: {
    paddingVertical: spacing.lg,
    gap: spacing.md,
  },
  findFilterRowShell: {
    paddingHorizontal: spacing.lg,
  },
  findFilterRow: {
    gap: spacing.sm,
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: {
    gap: spacing.sm,
    paddingHorizontal: 0,
  },
  cardStack: {
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  dialogChipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  dialogStack: {
    gap: spacing.sm,
  },
  chatSafetyModalContent: {
    paddingVertical: spacing.xs,
    gap: spacing.md,
  },
  findCard: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  findCardActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  findDeleteButton: {
    alignSelf: 'flex-end',
  },
  findUserRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  findUserMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  findUserName: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  findUserTime: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
  },
  ownItemBadge: {
    alignSelf: 'flex-start',
    marginTop: 6,
  },
  inlineOwnItemBadge: {
    marginLeft: 'auto',
  },
  petMetaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  buddyPetThumb: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.gray100,
  },
  petMetaTitle: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  petMetaDivider: {
    color: colors.textSoft,
  },
  petMetaSub: {
    color: colors.textMuted,
    fontWeight: '400',
  },
  findDetailList: {
    gap: spacing.sm,
  },
  findDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  findDetailText: {
    ...typography.body,
    color: colors.gray700,
  },
  findMessage: {
    ...typography.body,
    color: colors.gray700,
  },
  findActionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  formScreen: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  formCard: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  formTitle: {
    ...typography.h3,
    color: colors.text,
  },
  fieldGroup: {
    gap: spacing.sm,
  },
  fieldTitle: {
    ...typography.captionStrong,
    color: colors.gray700,
  },
  fieldErrorText: {
    ...typography.caption,
    color: colors.danger,
  },
  datePickerField: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.gray300,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  datePickerFieldError: {
    borderColor: colors.danger,
    backgroundColor: '#FFF7F7',
  },
  datePickerFieldValue: {
    ...typography.body,
    color: colors.text,
  },
  datePickerFieldPlaceholder: {
    color: colors.textSoft,
  },
  formTwoCol: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  uploadCard: {
    minHeight: 108,
    alignItems: 'center',
    justifyContent: 'center',
    borderStyle: 'dashed',
    borderWidth: 2,
    borderColor: colors.gray300,
    backgroundColor: colors.surfaceMuted,
    gap: spacing.sm,
  },
  uploadPreviewImage: {
    width: '100%',
    height: 140,
    borderRadius: radius.lg,
  },
  uploadText: {
    ...typography.body,
    color: colors.gray600,
  },
  warningCard: {
    backgroundColor: colors.warningSoft,
    borderColor: '#FCD34D',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    flexDirection: 'row',
    gap: spacing.sm,
  },
  warningText: {
    ...typography.caption,
    color: '#92400E',
    flex: 1,
  },
  formActionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  modalDialogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  modalDialogHeaderContent: {
    flex: 1,
  },
  modalDialogTitle: {
    ...typography.h3,
    color: colors.text,
  },
  modalDialogSubtitle: {
    ...typography.body,
    color: colors.textMuted,
    marginTop: 4,
  },
  datePickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  timePickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  timePickerOption: {
    width: '31%',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timePickerOptionSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  timePickerOptionLabel: {
    ...typography.captionStrong,
    color: colors.text,
    textAlign: 'center',
  },
  timePickerOptionLabelSelected: {
    color: colors.white,
  },
  calendarWeekdayRow: {
    flexDirection: 'row',
    marginBottom: spacing.sm,
  },
  calendarWeekdayLabel: {
    flex: 1,
    textAlign: 'center',
    ...typography.captionStrong,
    color: colors.textSoft,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: spacing.md,
  },
  calendarDayCell: {
    width: '13%',
    aspectRatio: 1,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarDayCellOutsideMonth: {
    backgroundColor: colors.surfaceMuted,
  },
  calendarDayCellDisabled: {
    opacity: 0.35,
  },
  calendarDayCellSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  calendarDayLabel: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  calendarDayLabelOutsideMonth: {
    color: colors.textSoft,
  },
  calendarDayLabelDisabled: {
    color: colors.gray400,
  },
  calendarDayLabelSelected: {
    color: colors.white,
  },
  galleryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  emptyGalleryPanel: {
    width: '100%',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  galleryTile: {
    width: '47%',
    aspectRatio: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.gray100,
  },
  galleryImage: {
    width: '100%',
    height: '100%',
  },
  modalOptionButton: {
    minHeight: 56,
  },
  activityCard: {
    overflow: 'hidden',
  },
  activityImage: {
    width: '100%',
    height: 160,
    backgroundColor: colors.gray100,
  },
  activityBody: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  activityTitle: {
    ...typography.h3,
    color: colors.text,
  },
  activityOrganizerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  activityOrganizerText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  activityParticipantsCard: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  activityParticipantsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  activityParticipantsText: {
    ...typography.captionStrong,
    color: colors.text,
  },
  participantDots: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  participantDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.white,
    backgroundColor: colors.gray300,
    marginLeft: -6,
  },
  participantOverflow: {
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  participantOverflowText: {
    fontSize: 10,
    lineHeight: 12,
    color: colors.white,
    fontWeight: '700',
  },
  mapTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  mapCanvas: {
    height: 280,
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    minHeight: 280,
  },
  locationsSection: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    gap: spacing.md,
  },
  locationTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  formSectionTitle: {
    ...typography.h3,
    color: colors.text,
  },
  locationCard: {
    padding: spacing.lg,
  },
  locationCardRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  locationCardPressable: {
    flex: 1,
    minWidth: 0,
  },
  locationCardInner: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  locationCardBody: {
    flex: 1,
    minWidth: 0,
  },
  locationIconWrap: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  locationName: {
    ...typography.bodyStrong,
    color: colors.text,
    flex: 1,
  },
  locationRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  locationRating: {
    ...typography.captionStrong,
    color: colors.text,
  },
  locationReviews: {
    ...typography.caption,
    color: colors.textMuted,
  },
  locationDescription: {
    ...typography.body,
    color: colors.gray600,
    marginTop: 8,
  },
  locationFacilityRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  mapPreview: {
    minHeight: 132,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.gray300,
    gap: 4,
    backgroundColor: colors.surfaceMuted,
  },
  mapPreviewText: {
    ...typography.captionStrong,
    color: colors.gray600,
  },
  mapPreviewSubtext: {
    ...typography.caption,
    color: colors.textSoft,
  },
  mapPickerCanvas: {
    height: 260,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  mapPickerHelperText: {
    ...typography.caption,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  mapPickerOverlayWrap: {
    flex: 1,
  },
  mapPickerOverlayBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
  },
  mapPickerOverlayCenter: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  mapPickerOverlayCard: {
    width: '100%',
    maxWidth: layout.frameMaxWidth - 16,
    alignSelf: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.modal,
  },
  selectedMarkerHeader: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'center',
  },
});
