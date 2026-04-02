import React, { useMemo, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Bell,
  Bookmark,
  ChevronRight,
  Dog,
  Footprints,
  Heart,
  Home,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  PlusSquare,
  Search,
  Send,
  User,
  Users,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { copyTextToClipboard, shareContent, showAppNotice } from '../actions';
import {
  adjustPostLikesInSupabase,
  appendPostCommentToSupabase,
  setPostBookmarkInSupabase,
} from '../lib/posts';
import { Post } from '../types';
import { colors, layout, radius, shadows, spacing, typography } from '../theme';
import {
  AppButton,
  AppModal,
  AppRoot,
  Avatar,
  Badge,
  Card,
  InputField,
  ScreenScrollView,
} from '../ui';

export function HomeFeed({
  posts,
  viewerAuthUserId,
  viewerUsername,
  onAvatarPress,
  onExpandWalking,
  onOpenSearch,
  onOpenNotifications,
}: {
  posts: Post[];
  /** Supabase auth user id when signed in; used to block liking your own posts. */
  viewerAuthUserId?: string | null;
  viewerUsername: string;
  onAvatarPress: (username: string, avatar: string) => void;
  onExpandWalking: () => void;
  onOpenSearch: () => void;
  onOpenNotifications: () => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const lastScrollY = useRef(0);

  const handleScroll = (event: any) => {
    const currentScrollY = event.nativeEvent.contentOffset.y;
    const scrollingDown = currentScrollY > lastScrollY.current;

    if (currentScrollY > 100 && scrollingDown) {
      setCollapsed(true);
    } else if (currentScrollY < 100 || !scrollingDown) {
      setCollapsed(false);
    }

    lastScrollY.current = currentScrollY;
  };

  return (
    <ScreenScrollView
      backgroundColor={colors.background}
      stickyHeaderIndices={[0, 1]}
      onScroll={handleScroll}
      contentContainerStyle={{ paddingTop: 0 }}
    >
      <View style={styles.headerSticky}>
        <View style={styles.homeHeader}>
          <View style={styles.homeBrand}>
            <Dog size={26} color={colors.primary} />
            <Text style={styles.homeBrandTitle}>Pawchio</Text>
          </View>
          <View style={styles.homeHeaderActions}>
            <AppButton
              variant="ghost"
              size="icon"
              icon={<Search size={20} color={colors.text} />}
              onPress={onOpenSearch}
            />
            <AppButton
              variant="ghost"
              size="icon"
              icon={<Bell size={20} color={colors.text} />}
              onPress={onOpenNotifications}
            />
          </View>
        </View>
      </View>

      <View style={styles.walkingSticky}>
        <CompactWalkingBar
          todayDistance={3.2}
          lifetimeDistance={128.4}
          weeklyProgress={18.4}
          weeklyGoal={25}
          recentBadges={['🏃', '⚡', '🔥']}
          isCollapsed={collapsed}
          onPress={onExpandWalking}
        />
      </View>

      <View style={styles.feedList}>
        {posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            viewerAuthUserId={viewerAuthUserId}
            viewerUsername={viewerUsername}
            onAvatarPress={() => onAvatarPress(post.username, post.userAvatar)}
          />
        ))}
      </View>
    </ScreenScrollView>
  );
}

function isViewerPostAuthor(
  post: Post,
  viewerAuthUserId: string | null | undefined,
  viewerUsername: string,
): boolean {
  if (post.authorUserId && viewerAuthUserId) {
    return post.authorUserId === viewerAuthUserId;
  }
  return post.username === viewerUsername;
}

function PostCard({
  post,
  viewerAuthUserId,
  viewerUsername,
  onAvatarPress,
}: {
  post: Post;
  viewerAuthUserId?: string | null;
  viewerUsername: string;
  onAvatarPress: () => void;
}) {
  const [liked, setLiked] = useState(false);
  const [bookmarked, setBookmarked] = useState(() => post.bookmark === true);
  const [likeCount, setLikeCount] = useState(post.likes);
  const [commentCount, setCommentCount] = useState(post.comments);
  const [showOptions, setShowOptions] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentEntries, setCommentEntries] = useState(() =>
    post.commentList !== undefined
      ? post.commentList.map((c) => ({ ...c }))
      : [
          {
            id: `${post.id}-comment-1`,
            author: 'daily_walks',
            body: `${post.petName} looks so happy here.`,
          },
          {
            id: `${post.id}-comment-2`,
            author: 'park_pals',
            body: 'This just made my day.',
          },
        ],
  );

  const isOwnPost = isViewerPostAuthor(post, viewerAuthUserId, viewerUsername);

  const viewerHasCommented =
    Boolean(viewerAuthUserId) &&
    commentEntries.some((c) => c.authorUserId === viewerAuthUserId);

  const handleLike = () => {
    if (isOwnPost) {
      showAppNotice('Cannot like own post', 'You cannot like your own post.');
      return;
    }

    const nextLiked = !liked;
    const delta = nextLiked ? 1 : -1;
    const previousLiked = liked;
    const previousCount = likeCount;

    setLiked(nextLiked);
    setLikeCount((current) => current + delta);

    void (async () => {
      const result = await adjustPostLikesInSupabase(post.id, delta, post.authorUserId);
      if (!result.ok) {
        setLiked(previousLiked);
        setLikeCount(previousCount);
        showAppNotice('Could not update like', result.message);
      }
    })();
  };

  const handleBookmark = () => {
    const next = !bookmarked;
    const previous = bookmarked;

    setBookmarked(next);

    void (async () => {
      const result = await setPostBookmarkInSupabase(post.id, next);
      if (!result.ok) {
        setBookmarked(previous);
        showAppNotice('Could not update bookmark', result.message);
      }
    })();
  };

  const handleCommentSubmit = () => {
    const nextComment = commentText.trim();
    if (!nextComment) {
      showAppNotice('Add a comment', 'Write something before posting your reply.');
      return;
    }

    if (viewerHasCommented) {
      showAppNotice(
        'Already commented',
        'You can only leave one comment on this post.',
      );
      return;
    }

    const prevEntries = commentEntries;
    const prevCount = commentCount;
    const prevText = commentText;
    const tempId = `${post.id}-comment-${Date.now()}`;

    const newEntry = {
      id: tempId,
      author: viewerUsername,
      body: nextComment,
      ...(viewerAuthUserId ? { authorUserId: viewerAuthUserId } : {}),
    };

    setCommentEntries((current) => [...current, newEntry]);
    setCommentCount((current) => current + 1);
    setCommentText('');

    void (async () => {
      const result = await appendPostCommentToSupabase(post.id, nextComment);
      if (!result.ok) {
        setCommentEntries(prevEntries);
        setCommentCount(prevCount);
        setCommentText(prevText);
        showAppNotice('Could not post comment', result.message);
      }
    })();
  };

  const handleSharePost = async () => {
    await shareContent({
      title: `${post.petName} on Pawchio`,
      message: `${post.username}: ${post.caption}`,
      fallbackTitle: 'Post copied instead',
    });
  };

  return (
    <>
      <Card style={styles.postCard}>
        <View style={styles.postHeader}>
          <Pressable style={styles.postUser} onPress={onAvatarPress}>
            <Avatar
              uri={post.userAvatar}
              label={post.username}
              size={42}
              borderColor={colors.primaryBorder}
            />
            <View>
              <Text style={styles.postUsername}>{post.username}</Text>
              <Text style={styles.postTimestamp}>{post.timestamp}</Text>
            </View>
          </Pressable>
          <AppButton
            variant="ghost"
            size="icon"
            icon={<MoreHorizontal size={20} color={colors.text} />}
            onPress={() => setShowOptions(true)}
          />
        </View>

        <Image source={{ uri: post.image }} style={styles.postImage} resizeMode="cover" />

        <View style={styles.postBody}>
          <View style={styles.postActionRow}>
            <View style={styles.postActionGroup}>
              <AppButton
                variant="ghost"
                size="icon"
                disabled={isOwnPost}
                icon={
                  <Heart
                    size={24}
                    color={liked ? colors.danger : colors.text}
                    fill={liked ? colors.danger : 'transparent'}
                  />
                }
                onPress={handleLike}
              />
              <AppButton
                variant="ghost"
                size="icon"
                icon={<MessageCircle size={24} color={colors.text} />}
                onPress={() => setShowComments(true)}
              />
              <AppButton
                variant="ghost"
                size="icon"
                icon={<Send size={24} color={colors.text} />}
                onPress={handleSharePost}
              />
            </View>
            <AppButton
              variant="ghost"
              size="icon"
              icon={
                <Bookmark
                  size={24}
                  color={bookmarked ? colors.primary : colors.text}
                  fill={bookmarked ? colors.primary : 'transparent'}
                />
              }
              onPress={handleBookmark}
            />
          </View>

          <Text style={styles.likesText}>{likeCount.toLocaleString()} likes</Text>
          <Text style={styles.captionText}>
            <Text style={styles.captionUser}>{post.username} </Text>
            {post.caption}
          </Text>
          {commentCount > 0 ? (
            <Pressable onPress={() => setShowComments(true)}>
              <Text style={styles.commentsLink}>
                View all {commentCount} comments
              </Text>
            </Pressable>
          ) : null}
        </View>
      </Card>

      <AppModal
        visible={showComments}
        onClose={() => setShowComments(false)}
        presentation="center"
      >
        <Text style={styles.dialogTitle}>Comments</Text>
        <Text style={styles.dialogSubtitle}>
          {viewerHasCommented
            ? 'You already commented on this post.'
            : `Reply to ${post.username}'s moment with ${post.petName}.`}
        </Text>
        <View style={styles.commentList}>
          {commentEntries.map((comment) => (
            <View key={comment.id} style={styles.commentRow}>
              <Text style={styles.commentAuthor}>
                {comment.authorUserId &&
                viewerAuthUserId &&
                comment.authorUserId === viewerAuthUserId
                  ? 'you'
                  : comment.author}
              </Text>
              <Text style={styles.commentBody}>{comment.body}</Text>
            </View>
          ))}
        </View>
        <InputField
          value={commentText}
          onChangeText={setCommentText}
          placeholder={
            viewerHasCommented ? 'One comment per post' : 'Add a comment...'
          }
          multiline
          numberOfLines={3}
          editable={!viewerHasCommented}
        />
        <View style={styles.dialogButtonRow}>
          <AppButton
            label="Close"
            variant="outline"
            fullWidth
            style={{ flex: 1 }}
            onPress={() => setShowComments(false)}
          />
          <AppButton
            label="Post Comment"
            fullWidth
            style={{ flex: 1 }}
            disabled={viewerHasCommented}
            onPress={handleCommentSubmit}
          />
        </View>
      </AppModal>

      <AppModal
        visible={showOptions}
        onClose={() => setShowOptions(false)}
        presentation="center"
      >
        <Text style={styles.dialogTitle}>Post actions</Text>
        <Text style={styles.dialogSubtitle}>
          Manage or share this post from {post.username}.
        </Text>
        <View style={styles.dialogStack}>
          <AppButton
            label="Copy Caption"
            variant="outline"
            fullWidth
            onPress={async () => {
              await copyTextToClipboard(post.caption, 'Caption copied');
              setShowOptions(false);
            }}
          />
          <AppButton
            label="Share Post"
            fullWidth
            onPress={async () => {
              await handleSharePost();
              setShowOptions(false);
            }}
          />
          <AppButton
            label="Report Post"
            variant="danger"
            fullWidth
            onPress={() => {
              showAppNotice(
                'Report received',
                `We flagged ${post.username}'s post for review.`,
              );
              setShowOptions(false);
            }}
          />
        </View>
      </AppModal>
    </>
  );
}

export function CompactWalkingBar({
  todayDistance,
  lifetimeDistance,
  weeklyProgress,
  weeklyGoal,
  recentBadges,
  onPress,
  isCollapsed = false,
}: {
  todayDistance: number;
  lifetimeDistance: number;
  weeklyProgress: number;
  weeklyGoal: number;
  recentBadges: string[];
  onPress: () => void;
  isCollapsed?: boolean;
}) {
  const progress = Math.min((weeklyProgress / weeklyGoal) * 100, 100);

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [pressed && { opacity: 0.95 }]}>
      <Card style={[styles.walkingCard, isCollapsed && styles.walkingCardCollapsed]}>
        <LinearGradient
          colors={[colors.primary, '#5B7FE8']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.walkingGradient, isCollapsed && styles.walkingGradientCollapsed]}
        >
          <View style={styles.walkingTopRow}>
            <View style={styles.walkingLeft}>
              <View style={[styles.walkingIconBubble, isCollapsed && styles.walkingIconBubbleCollapsed]}>
                <Footprints size={isCollapsed ? 16 : 20} color={colors.white} />
              </View>
              <View>
                <View style={styles.walkingMetricRow}>
                  <Text style={[styles.walkingMetricValue, isCollapsed && styles.walkingMetricValueCollapsed]}>
                    {todayDistance}
                  </Text>
                  <Text style={[styles.walkingMetricLabel, isCollapsed && styles.walkingMetricLabelCollapsed]}>
                    km today
                  </Text>
                </View>
                {!isCollapsed ? (
                  <Text style={styles.walkingLifetimeText}>{lifetimeDistance} km lifetime</Text>
                ) : null}
              </View>
            </View>

            <View style={styles.walkingRight}>
              {!isCollapsed ? (
                <View style={styles.walkingBadgeRow}>
                  {recentBadges.slice(0, 3).map((badge) => (
                    <View key={badge} style={styles.walkingEmojiBadge}>
                      <Text style={styles.walkingEmojiText}>{badge}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
              <View style={[styles.walkingArrowBubble, isCollapsed && styles.walkingArrowBubbleCollapsed]}>
                <ChevronRight size={isCollapsed ? 14 : 18} color={colors.white} />
              </View>
            </View>
          </View>

          {!isCollapsed ? (
            <View style={styles.walkingProgressWrap}>
              <View style={styles.walkingProgressHeader}>
                <Text style={styles.walkingProgressText}>Weekly Goal</Text>
                <Text style={styles.walkingProgressText}>
                  {weeklyProgress}/{weeklyGoal} km
                </Text>
              </View>
              <View style={styles.walkingProgressTrack}>
                <LinearGradient
                  colors={['#FDE047', '#FACC15']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[
                    styles.walkingProgressFill,
                    { width: `${progress}%` },
                  ]}
                />
              </View>
            </View>
          ) : null}
        </LinearGradient>
      </Card>
    </Pressable>
  );
}

export function CreatePostModal({
  visible,
  onClose,
  onCreatePost,
  username,
  userAvatar,
  mediaOptions,
}: {
  visible: boolean;
  onClose: () => void;
  onCreatePost: (
    post: { caption: string; image?: string },
  ) => boolean | Promise<boolean>;
  username: string;
  userAvatar: string;
  mediaOptions: string[];
}) {
  const [caption, setCaption] = useState('');
  const [selectedImage, setSelectedImage] = useState<string>();
  const [showGallery, setShowGallery] = useState(false);

  const handleDismiss = () => {
    setCaption('');
    setSelectedImage(undefined);
    setShowGallery(false);
    onClose();
  };

  const handleShare = async () => {
    const nextCaption = caption.trim();
    if (!nextCaption && !selectedImage) {
      showAppNotice(
        'Nothing to post yet',
        'Add a caption or choose a photo before sharing.',
      );
      return;
    }

    const captionValue =
      nextCaption || `${username} shared a fresh new pet moment on Pawchio.`;

    const ok = await Promise.resolve(
      onCreatePost({
        caption: captionValue,
        image: selectedImage,
      }),
    );

    if (ok) {
      setCaption('');
      setSelectedImage(undefined);
    }
  };

  return (
    <>
      <AppModal visible={visible} onClose={handleDismiss} presentation="sheet">
      <View style={styles.modalHeader}>
        <AppButton
          variant="ghost"
          size="icon"
          icon={<ChevronRight size={20} color={colors.text} style={{ transform: [{ rotate: '180deg' }] }} />}
          onPress={handleDismiss}
        />
        <Text style={styles.modalTitle}>New Post</Text>
        <AppButton
          label="Share"
          variant="ghost"
          onPress={handleShare}
          textStyle={{ color: colors.primary }}
        />
      </View>

      <View style={styles.createContent}>
        <View style={styles.createAuthorRow}>
          <Avatar uri={userAvatar} label={username} size={42} />
          <View style={{ flex: 1 }}>
            <Text style={styles.createUsername}>{username}</Text>
            <InputField
              value={caption}
              onChangeText={setCaption}
              placeholder="What's your pet up to?"
              multiline
              numberOfLines={5}
              style={{ marginTop: spacing.sm }}
            />
          </View>
        </View>

        <Card style={styles.mediaPlaceholder}>
          {selectedImage ? (
            <Image
              source={{ uri: selectedImage }}
              style={styles.selectedMediaPreview}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.mediaPlaceholderIcon}>
              <Dog size={26} color={colors.textSoft} />
            </View>
          )}
          <Text style={styles.mediaPlaceholderTitle}>
            {selectedImage ? 'Photo ready to post' : 'Add photos or videos'}
          </Text>
          <Text style={styles.mediaPlaceholderDescription}>
            {selectedImage
              ? 'You can swap the image any time before posting.'
              : 'Keep the same playful photo-first feel from your current app.'}
          </Text>
          <AppButton
            label={selectedImage ? 'Change selected photo' : 'Select from gallery'}
            variant="outline"
            style={{ marginTop: spacing.md }}
            onPress={() => setShowGallery(true)}
          />
        </Card>
      </View>
      </AppModal>

      <AppModal
        visible={showGallery}
        onClose={() => setShowGallery(false)}
        presentation="center"
      >
        <Text style={styles.dialogTitle}>Choose a photo</Text>
        <Text style={styles.dialogSubtitle}>
          Pick one of your current Pawchio visuals for this post.
        </Text>
        <View style={styles.galleryGrid}>
          {mediaOptions.map((image) => (
            <Pressable
              key={image}
              onPress={() => {
                setSelectedImage(image);
                setShowGallery(false);
              }}
              style={styles.galleryTile}
            >
              <Image source={{ uri: image }} style={styles.galleryImage} resizeMode="cover" />
            </Pressable>
          ))}
        </View>
      </AppModal>
    </>
  );
}

export function BottomNav({
  activeTab,
  onTabChange,
}: {
  activeTab: string;
  onTabChange: (tab: 'home' | 'find' | 'create' | 'map' | 'profile') => void;
}) {
  const insets = useSafeAreaInsets();

  const tabs = useMemo(
    () => [
      { id: 'home' as const, label: 'Home', icon: Home },
      { id: 'find' as const, label: 'Find', icon: Users },
      { id: 'create' as const, label: 'Create', icon: PlusSquare },
      { id: 'map' as const, label: 'Map', icon: MapPin },
      { id: 'profile' as const, label: 'Profile', icon: User },
    ],
    [],
  );

  return (
    <View
      style={[
        styles.bottomNav,
        {
          paddingBottom: Math.max(insets.bottom, 10),
          height: layout.bottomNavHeight + Math.max(insets.bottom, 8),
        },
      ]}
    >
      <View style={styles.bottomNavInner}>
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => onTabChange(tab.id)}
              style={({ pressed }) => [
                styles.bottomNavItem,
                pressed && { opacity: 0.88 },
              ]}
            >
              <Icon size={24} color={active ? colors.primary : colors.textSoft} />
              <Text
                style={[
                  styles.bottomNavLabel,
                  active && styles.bottomNavLabelActive,
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  headerSticky: {
    backgroundColor: colors.surface,
  },
  homeHeader: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  homeBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  homeBrandTitle: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: '700',
    color: colors.text,
  },
  homeHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  walkingSticky: {
    backgroundColor: colors.surface,
    paddingTop: 6,
    paddingBottom: 10,
  },
  walkingCard: {
    marginHorizontal: spacing.lg,
    borderWidth: 0,
    overflow: 'hidden',
  },
  walkingCardCollapsed: {
    marginTop: 0,
  },
  walkingGradient: {
    padding: 14,
  },
  walkingGradientCollapsed: {
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  walkingTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  walkingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  walkingIconBubble: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walkingIconBubbleCollapsed: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  walkingMetricRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
  },
  walkingMetricValue: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: '700',
    color: colors.white,
  },
  walkingMetricValueCollapsed: {
    fontSize: 22,
    lineHeight: 26,
  },
  walkingMetricLabel: {
    ...typography.body,
    color: 'rgba(255,255,255,0.85)',
    marginBottom: 2,
  },
  walkingMetricLabelCollapsed: {
    fontSize: 12,
    lineHeight: 16,
  },
  walkingLifetimeText: {
    ...typography.caption,
    color: 'rgba(255,255,255,0.72)',
    marginTop: 2,
  },
  walkingRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  walkingBadgeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  walkingEmojiBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walkingEmojiText: {
    fontSize: 14,
  },
  walkingArrowBubble: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walkingArrowBubbleCollapsed: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  walkingProgressWrap: {
    marginTop: spacing.md,
  },
  walkingProgressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  walkingProgressText: {
    ...typography.caption,
    color: 'rgba(255,255,255,0.82)',
  },
  walkingProgressTrack: {
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  walkingProgressFill: {
    height: '100%',
    borderRadius: radius.pill,
  },
  feedList: {
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
  postCard: {
    marginHorizontal: spacing.lg,
    borderWidth: 0,
    overflow: 'hidden',
  },
  postHeader: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  postUser: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  postUsername: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  postTimestamp: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 1,
  },
  postImage: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: colors.gray100,
  },
  postBody: {
    paddingHorizontal: spacing.lg,
    paddingTop: 4,
    paddingBottom: spacing.lg,
  },
  postActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  postActionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  likesText: {
    ...typography.bodyStrong,
    color: colors.text,
    marginBottom: 6,
  },
  captionText: {
    ...typography.body,
    color: colors.text,
  },
  captionUser: {
    fontWeight: '700',
  },
  commentsLink: {
    ...typography.body,
    color: colors.textMuted,
    marginTop: 6,
  },
  dialogTitle: {
    ...typography.h3,
    color: colors.text,
  },
  dialogSubtitle: {
    ...typography.body,
    color: colors.textMuted,
    marginTop: 4,
    marginBottom: spacing.md,
  },
  dialogStack: {
    gap: spacing.sm,
  },
  dialogButtonRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  commentList: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  commentRow: {
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    padding: spacing.md,
    gap: 4,
  },
  commentAuthor: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  commentBody: {
    ...typography.body,
    color: colors.textMuted,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  modalTitle: {
    ...typography.h3,
    color: colors.text,
  },
  createContent: {
    gap: spacing.lg,
  },
  createAuthorRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  createUsername: {
    ...typography.bodyStrong,
    color: colors.text,
    marginTop: 6,
  },
  mediaPlaceholder: {
    alignItems: 'center',
    padding: spacing.xxl,
    borderStyle: 'dashed',
    borderWidth: 2,
    borderColor: colors.gray300,
    backgroundColor: colors.surfaceMuted,
  },
  mediaPlaceholderIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.gray100,
    marginBottom: spacing.sm,
  },
  mediaPlaceholderTitle: {
    ...typography.bodyStrong,
    color: colors.text,
    marginBottom: 4,
  },
  mediaPlaceholderDescription: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
  selectedMediaPreview: {
    width: '100%',
    height: 180,
    borderRadius: radius.lg,
    marginBottom: spacing.md,
  },
  galleryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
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
  bottomNav: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    ...shadows.nav,
  },
  bottomNavInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: 8,
    paddingHorizontal: spacing.sm,
  },
  bottomNavItem: {
    width: 64,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  bottomNavLabel: {
    fontSize: 10,
    lineHeight: 12,
    color: colors.textSoft,
  },
  bottomNavLabelActive: {
    color: colors.primary,
    fontWeight: '700',
  },
});
