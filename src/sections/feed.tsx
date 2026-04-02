import React, { useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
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
import { Post, PostCommentItem } from '../types';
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
  const collapseProgress = useRef(new Animated.Value(0)).current;

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const currentScrollY = event.nativeEvent.contentOffset.y;
    const nextProgress = Math.min(Math.max(currentScrollY / 56, 0), 1);
    collapseProgress.setValue(nextProgress);
  };

  return (
    <ScreenScrollView
      backgroundColor={colors.background}
      stickyHeaderIndices={[1]}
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
          collapseProgress={collapseProgress}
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
  const [commentEntries, setCommentEntries] = useState<PostCommentItem[]>(() =>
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
  collapseProgress,
}: {
  todayDistance: number;
  lifetimeDistance: number;
  weeklyProgress: number;
  weeklyGoal: number;
  recentBadges: string[];
  onPress: () => void;
  collapseProgress: Animated.Value;
}) {
  const progress = Math.min((weeklyProgress / weeklyGoal) * 100, 100);
  const cardPaddingVertical = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [14, 10],
    extrapolate: 'clamp',
  });
  const iconScale = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.8],
    extrapolate: 'clamp',
  });
  const iconBubbleSize = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [40, 32],
    extrapolate: 'clamp',
  });
  const iconBubbleRadius = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [20, 16],
    extrapolate: 'clamp',
  });
  const arrowScale = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.82],
    extrapolate: 'clamp',
  });
  const arrowBubbleSize = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [34, 28],
    extrapolate: 'clamp',
  });
  const arrowBubbleRadius = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [17, 14],
    extrapolate: 'clamp',
  });
  const metricValueSize = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [30, 22],
    extrapolate: 'clamp',
  });
  const metricValueLineHeight = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [34, 26],
    extrapolate: 'clamp',
  });
  const metricLabelSize = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [15, 12],
    extrapolate: 'clamp',
  });
  const metricLabelLineHeight = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [22, 16],
    extrapolate: 'clamp',
  });
  const metricLabelOffset = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [2, 0],
    extrapolate: 'clamp',
  });
  const openOpacity = collapseProgress.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [1, 0.2, 0],
    extrapolate: 'clamp',
  });
  const openTranslateX = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 8],
    extrapolate: 'clamp',
  });
  const openWidth = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [32, 0],
    extrapolate: 'clamp',
  });
  const detailsOpacity = collapseProgress.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [1, 0.2, 0],
    extrapolate: 'clamp',
  });
  const detailsMaxHeight = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [76, 0],
    extrapolate: 'clamp',
  });
  const detailsTranslateY = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -8],
    extrapolate: 'clamp',
  });
  const detailsMarginTop = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [8, 0],
    extrapolate: 'clamp',
  });

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [pressed && { opacity: 0.95 }]}>
      <Card style={styles.walkingCard}>
        <LinearGradient
          colors={[colors.primary, '#5B7FE8']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.walkingGradient}
        >
          <Animated.View
            style={[
              styles.walkingGradientContent,
              { paddingVertical: cardPaddingVertical },
            ]}
          >
            <View style={styles.walkingTopRow}>
              <View style={styles.walkingLeft}>
                <Animated.View
                  style={[
                    styles.walkingIconBubble,
                    {
                      width: iconBubbleSize,
                      height: iconBubbleSize,
                      borderRadius: iconBubbleRadius,
                      transform: [{ scale: iconScale }],
                    },
                  ]}
                >
                  <Footprints size={18} color={colors.white} />
                </Animated.View>
                <View style={styles.walkingMetricBlock}>
                  <View style={styles.walkingMetricRow}>
                    <Animated.Text
                      style={[
                        styles.walkingMetricValue,
                        {
                          fontSize: metricValueSize,
                          lineHeight: metricValueLineHeight,
                        },
                      ]}
                    >
                      {todayDistance}
                    </Animated.Text>
                    <Animated.Text
                      style={[
                        styles.walkingMetricLabel,
                        {
                          fontSize: metricLabelSize,
                          lineHeight: metricLabelLineHeight,
                          marginBottom: metricLabelOffset,
                        },
                      ]}
                    >
                      km today
                    </Animated.Text>
                  </View>
                </View>
              </View>

              <View style={styles.walkingCtaWrap}>
                <Animated.View
                  style={[
                    styles.walkingOpenWrap,
                    {
                      opacity: openOpacity,
                      width: openWidth,
                      transform: [{ translateX: openTranslateX }],
                    },
                  ]}
                >
                  <Text style={styles.walkingOpenText}>Open</Text>
                </Animated.View>
                <Animated.View
                  style={[
                    styles.walkingArrowBubble,
                    {
                      width: arrowBubbleSize,
                      height: arrowBubbleSize,
                      borderRadius: arrowBubbleRadius,
                      transform: [{ scale: arrowScale }],
                    },
                  ]}
                >
                  <ChevronRight size={16} color={colors.white} />
                </Animated.View>
              </View>
            </View>

            <Animated.View
              style={[
                styles.walkingDetailsWrap,
                {
                  opacity: detailsOpacity,
                  maxHeight: detailsMaxHeight,
                  marginTop: detailsMarginTop,
                  transform: [{ translateY: detailsTranslateY }],
                },
              ]}
            >
              <View style={styles.walkingSummaryRow}>
                <Text style={styles.walkingLifetimeText}>{lifetimeDistance} km lifetime</Text>
                {recentBadges.length ? (
                  <View style={styles.walkingBadgeGroup}>
                    <Text style={styles.walkingBadgeCaption}>Recent</Text>
                    <View style={styles.walkingBadgeRow}>
                      {recentBadges.slice(0, 3).map((badge) => (
                        <View key={badge} style={styles.walkingEmojiBadge}>
                          <Text style={styles.walkingEmojiText}>{badge}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}
              </View>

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
            </Animated.View>
          </Animated.View>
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
  walkingGradient: {
    overflow: 'hidden',
  },
  walkingGradientContent: {
    paddingHorizontal: 14,
  },
  walkingTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  walkingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
    minWidth: 0,
  },
  walkingMetricBlock: {
    flexShrink: 1,
    minWidth: 0,
  },
  walkingIconBubble: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walkingMetricRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
  },
  walkingMetricValue: {
    fontWeight: '700',
    color: colors.white,
  },
  walkingMetricLabel: {
    color: 'rgba(255,255,255,0.85)',
  },
  walkingLifetimeText: {
    ...typography.caption,
    color: 'rgba(255,255,255,0.72)',
  },
  walkingCtaWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  walkingOpenText: {
    ...typography.captionStrong,
    color: 'rgba(255,255,255,0.88)',
  },
  walkingOpenWrap: {
    overflow: 'hidden',
  },
  walkingDetailsWrap: {
    overflow: 'hidden',
  },
  walkingSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  walkingBadgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 0,
  },
  walkingBadgeCaption: {
    ...typography.caption,
    color: 'rgba(255,255,255,0.74)',
  },
  walkingBadgeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  walkingEmojiBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walkingEmojiText: {
    fontSize: 12,
  },
  walkingArrowBubble: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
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
