import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import {
  Animated,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Bell,
  Bookmark,
  ChevronRight,
  Dog,
  Flame,
  Footprints,
  Heart,
  Home,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Search,
  Send,
  Trash2,
  X,
  Zap,
  User,
  Users,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import {
  confirmAppAction,
  copyTextToClipboard,
  shareContent,
  showAppNotice,
} from '../actions';
import { submitContentReport } from '../lib/contentReports';
import { validateUserGeneratedText } from '../lib/textSafety';
import {
  adjustPostLikesInSupabase,
  appendPostCommentToSupabase,
  fetchPostCommentsFromSupabase,
  setPostBookmarkInSupabase,
} from '../lib/posts';
import {
  blockUsername,
  loadBlockedUsernames,
  loadWalkHistory,
  subscribeBlockedUsernamesChanges,
} from '../localPersistence';
import { Post, PostCommentItem } from '../types';
import { colors, layout, radius, shadows, spacing, typography } from '../theme';
import {
  AppButton,
  AppModal,
  AppRoot,
  Avatar,
  Badge,
  Card,
  InfoBanner,
  InputField,
  LoadingStateCard,
  ScreenScrollView,
  AppHeader,
} from '../ui';

function normalizeUsernameKey(username: string) {
  return username.trim().toLowerCase();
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

export function HomeFeed({
  posts,
  isLoading = false,
  viewerAuthUserId,
  viewerUsername,
  onAvatarPress,
  onCreatePost,
  onExpandWalking,
  onOpenSearch,
  onOpenNotifications,
  onDeletePost,
  onBookmarkChange,
}: {
  posts: Post[];
  isLoading?: boolean;
  /** Supabase auth user id when signed in; used to block liking your own posts. */
  viewerAuthUserId?: string | null;
  viewerUsername: string;
  onAvatarPress: (username: string, avatar: string) => void;
  onCreatePost: () => void;
  onExpandWalking: () => void;
  onOpenSearch: () => void;
  onOpenNotifications: () => void;
  onDeletePost?: (post: Post) => Promise<boolean> | boolean;
  onBookmarkChange?: (postId: string, bookmarked: boolean) => void;
}) {
  const collapseProgress = useRef(new Animated.Value(0)).current;
  const floatingWalkingVisibleRef = useRef(false);
  const insets = useSafeAreaInsets();
  const [blockedUsernames, setBlockedUsernames] = useState<string[]>([]);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [showFloatingWalking, setShowFloatingWalking] = useState(false);
  const [walkStatsKm, setWalkStatsKm] = useState({
    todayDistanceKm: 0,
    lifetimeDistanceKm: 0,
    weeklyProgressKm: 0,
  });

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const currentScrollY = event.nativeEvent.contentOffset.y;
    const nextProgress = Math.min(Math.max(currentScrollY / 56, 0), 1);
    collapseProgress.setValue(nextProgress);

    const shouldShowFloating = currentScrollY > 12;
    if (floatingWalkingVisibleRef.current !== shouldShowFloating) {
      floatingWalkingVisibleRef.current = shouldShowFloating;
      setShowFloatingWalking(shouldShowFloating);
    }
  };

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const [history, blocked] = await Promise.all([
        loadWalkHistory({ authUserId: viewerAuthUserId }),
        loadBlockedUsernames(),
      ]);
      if (cancelled) return;

      setBlockedUsernames(blocked);
      setWalkStatsKm(computeWalkStatsKm(history));
    })();

    return () => {
      cancelled = true;
    };
  }, [viewerAuthUserId]);

  useEffect(() => {
    let cancelled = false;
    const reloadBlocked = async () => {
      const blocked = await loadBlockedUsernames();
      if (!cancelled) {
        setBlockedUsernames(blocked);
      }
    };

    const unsub = subscribeBlockedUsernamesChanges(() => {
      void reloadBlocked();
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const blockedSet = useMemo(() => new Set(blockedUsernames), [blockedUsernames]);
  const visiblePosts = useMemo(
    () => posts.filter((p) => !blockedSet.has(normalizeUsernameKey(p.username))),
    [posts, blockedSet],
  );
  const emptyFeedMessage = posts.length
    ? 'There are no visible posts right now. Check back soon for new pet moments.'
    : 'Share your first pet moment to start building a real Pawchio feed.';
  const inlineWalkingOpacity = collapseProgress.interpolate({
    inputRange: [0, 0.25, 0.8, 1],
    outputRange: [1, 1, 0, 0],
    extrapolate: 'clamp',
  });
  const inlineWalkingTranslateY = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -18],
    extrapolate: 'clamp',
  });
  const floatingWalkingOpacity = collapseProgress.interpolate({
    inputRange: [0, 0.18, 0.5, 1],
    outputRange: [0, 0, 1, 1],
    extrapolate: 'clamp',
  });
  const floatingWalkingTranslateY = collapseProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [8, 0],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.feedRoot}>
      <ScreenScrollView
        backgroundColor={colors.surface}
        stickyHeaderIndices={[0]}
        onScroll={handleScroll}
        contentContainerStyle={{ paddingTop: 0 }}
      >
        <View
          style={styles.headerSticky}
          onLayout={(event) => {
            const nextHeight = event.nativeEvent.layout.height;
            if (nextHeight !== headerHeight) {
              setHeaderHeight(nextHeight);
            }
          }}
        >
          <AppHeader
            brandLogo
            title="Pawchio"
            right={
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
            }
          />
        </View>

        <Animated.View
          style={[
            styles.walkingSection,
            {
              opacity: inlineWalkingOpacity,
              transform: [{ translateY: inlineWalkingTranslateY }],
            },
          ]}
        >
          <CompactWalkingBar
            todayDistance={walkStatsKm.todayDistanceKm}
            lifetimeDistance={walkStatsKm.lifetimeDistanceKm}
            weeklyProgress={walkStatsKm.weeklyProgressKm}
            weeklyGoal={25}
            recentBadges={['🏃', '⚡', '🔥']}
            collapseProgress={collapseProgress}
            onPress={onExpandWalking}
          />
        </Animated.View>

        <View style={styles.feedList}>
          {isLoading ? (
            <LoadingStateCard
              title="Loading feed"
              message="Fetching the latest posts from Supabase."
              style={styles.loadingFeedCard}
            />
          ) : visiblePosts.length ? (
            visiblePosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                viewerAuthUserId={viewerAuthUserId}
                viewerUsername={viewerUsername}
                onAvatarPress={() => onAvatarPress(post.username, post.userAvatar)}
                onDeletePost={onDeletePost}
                onBookmarkChange={onBookmarkChange}
                onReportPostAuthor={(username) => {
                  const key = normalizeUsernameKey(username);
                  setBlockedUsernames((current) => Array.from(new Set([...current, key])));
                }}
              />
            ))
          ) : (
            <Card style={styles.emptyFeedCard}>
              <View style={styles.emptyFeedIcon}>
                <Dog size={26} color={colors.primary} />
              </View>
              <Text style={styles.emptyFeedTitle}>Your feed is ready for real posts</Text>
              <Text style={styles.emptyFeedSubtitle}>{emptyFeedMessage}</Text>
              <InfoBanner
                icon={<Footprints size={18} color={colors.primary} />}
                title="Tip"
                description="Track a walk or create a post to start filling the home feed with live activity."
              />
            </Card>
          )}
        </View>
      </ScreenScrollView>

      <View
        pointerEvents="box-none"
        style={[
          styles.floatingCreateShell,
          {
            // Keep the FAB visually anchored to the bottom nav, not floating too high.
            bottom: Math.max(insets.bottom, 8) + spacing.sm,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Create post"
          onPress={onCreatePost}
          style={({ pressed }) => [
            styles.floatingCreateButton,
            pressed && styles.floatingCreateButtonPressed,
          ]}
        >
          <LinearGradient
            colors={[colors.primary, colors.primaryDark]}
            style={styles.floatingCreateButtonGradient}
          >
            <Plus size={24} color={colors.white} />
          </LinearGradient>
        </Pressable>
      </View>

      <Animated.View
        pointerEvents={showFloatingWalking ? 'auto' : 'none'}
        style={[
          styles.floatingWalkingShell,
          {
            top: headerHeight,
            opacity: floatingWalkingOpacity,
            transform: [{ translateY: floatingWalkingTranslateY }],
          },
        ]}
      >
        <CompactWalkingBar
          todayDistance={walkStatsKm.todayDistanceKm}
          lifetimeDistance={walkStatsKm.lifetimeDistanceKm}
          weeklyProgress={walkStatsKm.weeklyProgressKm}
          weeklyGoal={25}
          recentBadges={['🏃', '⚡', '🔥']}
          collapseProgress={collapseProgress}
          onPress={onExpandWalking}
        />
      </Animated.View>
    </View>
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
  onDeletePost,
  onReportPostAuthor,
  onBookmarkChange,
}: {
  post: Post;
  viewerAuthUserId?: string | null;
  viewerUsername: string;
  onAvatarPress: () => void;
  onDeletePost?: (post: Post) => Promise<boolean> | boolean;
  onReportPostAuthor?: (username: string) => void;
  onBookmarkChange?: (postId: string, bookmarked: boolean) => void;
}) {
  const ACTION_ICON_SIZE = 22;
  const ACTION_ICON_STROKE = 2.1;
  const [liked, setLiked] = useState(false);
  const [bookmarked, setBookmarked] = useState(() => post.bookmark === true);
  const [likeCount, setLikeCount] = useState(post.likes);
  const [commentCount, setCommentCount] = useState(post.comments);
  const [showOptions, setShowOptions] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [isCommentsLoading, setIsCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeletingPost, setIsDeletingPost] = useState(false);
  const [showFlagPostModal, setShowFlagPostModal] = useState(false);
  const [flagPostNotes, setFlagPostNotes] = useState('');
  const [isSubmittingFlag, setIsSubmittingFlag] = useState(false);
  const [flagCommentTarget, setFlagCommentTarget] = useState<PostCommentItem | null>(null);
  const [flagCommentNotes, setFlagCommentNotes] = useState('');
  const [isSubmittingCommentFlag, setIsSubmittingCommentFlag] = useState(false);
  const [commentEntries, setCommentEntries] = useState<PostCommentItem[]>(() =>
    post.commentList !== undefined
      ? post.commentList.map((c) => ({ ...c }))
      : [],
  );
  const [hasLoadedComments, setHasLoadedComments] = useState(
    post.commentList !== undefined,
  );

  const isOwnPost = isViewerPostAuthor(post, viewerAuthUserId, viewerUsername);
  const postImageUri = post.image.trim();

  useEffect(() => {
    setBookmarked(post.bookmark === true);
  }, [post.bookmark]);

  const viewerHasCommented =
    Boolean(viewerAuthUserId) &&
    commentEntries.some((c) => c.authorUserId === viewerAuthUserId);
  const canInteractWithOwnPost = !isOwnPost;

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
      const result = await adjustPostLikesInSupabase(
        post.id,
        delta,
        post.authorUserId,
        viewerAuthUserId,
      );
      if (!result.ok) {
        setLiked(previousLiked);
        setLikeCount(previousCount);
        showAppNotice('Could not update like', result.message);
      }
    })();
  };

  const handleBookmark = () => {
    if (isOwnPost) {
      showAppNotice('Cannot save own post', 'You can bookmark other posts, but not your own.');
      return;
    }

    const next = !bookmarked;
    const previous = bookmarked;

    setBookmarked(next);
    onBookmarkChange?.(post.id, next);

    void (async () => {
      const result = await setPostBookmarkInSupabase(post.id, next, viewerAuthUserId);
      if (!result.ok) {
        setBookmarked(previous);
        onBookmarkChange?.(post.id, previous);
        showAppNotice('Could not update bookmark', result.message);
      }
    })();
  };

  const handleCommentSubmit = () => {
    if (isOwnPost) {
      showAppNotice('Cannot comment on own post', 'Your own post is read-only.');
      return;
    }

    const check = validateUserGeneratedText(commentText, 'comment');
    if (!check.ok) {
      showAppNotice('Cannot post comment', check.message);
      return;
    }
    const nextComment = check.text;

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
      const result = await appendPostCommentToSupabase(
        post.id,
        nextComment,
        viewerAuthUserId,
      );
      if (!result.ok) {
        setCommentEntries(prevEntries);
        setCommentCount(prevCount);
        setCommentText(prevText);
        showAppNotice('Could not post comment', result.message);
      }
    })();
  };

  const openComments = () => {
    setShowComments(true);
    if (hasLoadedComments || isCommentsLoading) {
      return;
    }

    setIsCommentsLoading(true);
    void (async () => {
      const result = await fetchPostCommentsFromSupabase(post.id, viewerAuthUserId);
      if (!result.ok) {
        showAppNotice('Could not load comments', result.message);
        setIsCommentsLoading(false);
        return;
      }

      setCommentEntries(result.comments);
      setCommentCount(result.comments.length);
      setHasLoadedComments(true);
      setIsCommentsLoading(false);
    })();
  };

  const handleSharePost = async () => {
    await shareContent({
      title: `${post.petName} on Pawchio`,
      message: `${post.username}: ${post.caption}`,
      fallbackTitle: 'Post copied instead',
    });
  };

  const handleDeletePost = async () => {
    if (!isOwnPost || !onDeletePost || isDeletingPost) {
      return;
    }

    setIsDeletingPost(true);
    try {
      const deleted = await onDeletePost(post);
      if (deleted) {
        setShowDeleteConfirm(false);
        setShowOptions(false);
      }
    } finally {
      setIsDeletingPost(false);
    }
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

        {postImageUri ? (
          <Image source={{ uri: postImageUri }} style={styles.postImage} resizeMode="cover" />
        ) : (
          <View style={[styles.postImage, styles.postImagePlaceholder]}>
            <Dog size={28} color={colors.textSoft} />
            <Text style={styles.postImagePlaceholderText}>No photo attached</Text>
          </View>
        )}

        <View style={styles.postBody}>
          <View style={styles.postActionRow}>
            <View style={styles.postActionGroup}>
              <AppButton
                variant="ghost"
                size="icon"
                disabled={!canInteractWithOwnPost}
                icon={
                  <Heart
                    size={ACTION_ICON_SIZE}
                    strokeWidth={ACTION_ICON_STROKE}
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
                onPress={openComments}
              />
              <AppButton
                variant="ghost"
                size="icon"
                icon={
                  <Send
                    size={ACTION_ICON_SIZE}
                    strokeWidth={ACTION_ICON_STROKE}
                    color={colors.text}
                  />
                }
                onPress={handleSharePost}
              />
            </View>
            <AppButton
              variant="ghost"
              size="icon"
              disabled={!canInteractWithOwnPost}
              icon={
                <Bookmark
                  size={ACTION_ICON_SIZE}
                  strokeWidth={ACTION_ICON_STROKE}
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
            <Pressable onPress={openComments}>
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
          {isOwnPost
            ? 'Comments on your own post are read-only.'
            : viewerHasCommented
              ? 'You already commented on this post.'
              : `Reply to ${post.username}'s moment with ${post.petName}.`}
        </Text>
        <View style={styles.commentList}>
          {isCommentsLoading ? (
            <Text style={styles.dialogSubtitle}>Loading comments...</Text>
          ) : null}
          {commentEntries.map((comment) => {
            const isCommentFromViewer =
              (viewerAuthUserId && comment.authorUserId === viewerAuthUserId) ||
              normalizeUsernameKey(comment.author) === normalizeUsernameKey(viewerUsername);
            return (
              <View key={comment.id} style={styles.commentRow}>
                <View style={styles.commentRowHeader}>
                  <Text style={styles.commentAuthor}>
                    {isCommentFromViewer ? 'you' : comment.author}
                  </Text>
                  {!isOwnPost && !isCommentFromViewer ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Flag comment"
                      onPress={() => {
                        setFlagCommentNotes('');
                        setFlagCommentTarget(comment);
                      }}
                    >
                      <Text style={styles.commentFlagLink}>Flag</Text>
                    </Pressable>
                  ) : null}
                </View>
                <Text style={styles.commentBody}>{comment.body}</Text>
              </View>
            );
          })}
        </View>
        {isOwnPost ? (
          <AppButton label="Close" variant="outline" fullWidth onPress={() => setShowComments(false)} />
        ) : (
          <>
            <InputField
              value={commentText}
              onChangeText={setCommentText}
              placeholder={
                viewerHasCommented ? 'One comment per post' : 'Add a comment...'
              }
              multiline
              numberOfLines={3}
              editable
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
                disabled={!commentText.trim()}
                onPress={handleCommentSubmit}
              />
            </View>
          </>
        )}
      </AppModal>

      <AppModal
        visible={showOptions}
        onClose={() => {
          setShowOptions(false);
          setShowDeleteConfirm(false);
        }}
        presentation="center"
      >
        {showDeleteConfirm && isOwnPost && onDeletePost ? (
          <View style={styles.dialogStack}>
            <Text style={styles.dialogTitle}>Delete this post?</Text>
            <Text style={styles.dialogSubtitle}>
              This will remove the post from your feed and profile. You can't undo this.
            </Text>
            <View style={styles.dialogButtonRow}>
              <AppButton
                label="Cancel"
                variant="outline"
                fullWidth
                style={{ flex: 1 }}
                onPress={() => setShowDeleteConfirm(false)}
              />
              <AppButton
                label={isDeletingPost ? 'Deleting…' : 'Delete Post'}
                variant="danger"
                fullWidth
                style={{ flex: 1 }}
                icon={<Trash2 size={16} color={colors.white} />}
                disabled={isDeletingPost}
                onPress={() => void handleDeletePost()}
              />
            </View>
          </View>
        ) : (
          <>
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
              {isOwnPost && onDeletePost ? (
                <AppButton
                  label="Delete Post"
                  variant="danger"
                  fullWidth
                  icon={<Trash2 size={16} color={colors.white} />}
                  onPress={() => setShowDeleteConfirm(true)}
                />
              ) : null}
              {!isOwnPost ? (
                <>
                  <AppButton
                    label="Flag post for review"
                    variant="outline"
                    fullWidth
                    onPress={() => {
                      setFlagPostNotes('');
                      setShowOptions(false);
                      setShowFlagPostModal(true);
                    }}
                  />
                  <AppButton
                    label="Block user"
                    variant="danger"
                    fullWidth
                    onPress={() => {
                      void (async () => {
                        const confirmed = await confirmAppAction({
                          title: 'Block this user?',
                          message: `${post.username} will disappear from your feed and chats right away, and we will be notified to review their account.`,
                          confirmLabel: 'Block',
                          destructive: true,
                        });
                        if (!confirmed) {
                          return;
                        }

                        await blockUsername(post.username);
                        onReportPostAuthor?.(post.username);
                        const report = await submitContentReport({
                          kind: 'user_block',
                          reportedUsername: post.username,
                          targetId: post.id,
                          bodySnapshot: post.caption,
                          notes: 'User blocked from feed post.',
                          authUserId: viewerAuthUserId,
                        });
                        setShowOptions(false);
                        if (!report.ok) {
                          showAppNotice(
                            'User blocked',
                            `${post.username} is hidden on this device. ${report.message}`,
                          );
                          return;
                        }
                        showAppNotice(
                          'User blocked',
                          `${post.username} is hidden and Pawchio was notified for review.`,
                        );
                      })();
                    }}
                  />
                </>
              ) : null}
            </View>
          </>
        )}
      </AppModal>

      <AppModal
        visible={showFlagPostModal}
        onClose={() => {
          if (!isSubmittingFlag) {
            setShowFlagPostModal(false);
            setFlagPostNotes('');
          }
        }}
        presentation="center"
      >
        <Text style={styles.dialogTitle}>Flag post</Text>
        <Text style={styles.dialogSubtitle}>
          Optional details help moderators. Reports are reviewed within 24 hours.
        </Text>
        <InputField
          value={flagPostNotes}
          onChangeText={setFlagPostNotes}
          placeholder="What is concerning about this post?"
          multiline
          numberOfLines={3}
        />
        <View style={styles.dialogButtonRow}>
          <AppButton
            label="Cancel"
            variant="outline"
            fullWidth
            style={{ flex: 1 }}
            disabled={isSubmittingFlag}
            onPress={() => {
              setShowFlagPostModal(false);
              setFlagPostNotes('');
            }}
          />
          <AppButton
            label={isSubmittingFlag ? 'Sending…' : 'Submit report'}
            fullWidth
            style={{ flex: 1 }}
            disabled={isSubmittingFlag}
            onPress={() => {
              void (async () => {
                setIsSubmittingFlag(true);
                try {
                  const report = await submitContentReport({
                    kind: 'post',
                    targetId: post.id,
                    reportedUsername: post.username,
                    bodySnapshot: post.caption,
                    notes: flagPostNotes.trim() || 'Post flagged from feed.',
                    authUserId: viewerAuthUserId,
                  });
                  if (!report.ok) {
                    showAppNotice('Could not send report', report.message);
                    return;
                  }
                  showAppNotice('Report sent', 'Thanks — we review reports within 24 hours.');
                  setShowFlagPostModal(false);
                  setFlagPostNotes('');
                } finally {
                  setIsSubmittingFlag(false);
                }
              })();
            }}
          />
        </View>
      </AppModal>

      <AppModal
        visible={!!flagCommentTarget}
        onClose={() => {
          if (!isSubmittingCommentFlag) {
            setFlagCommentTarget(null);
            setFlagCommentNotes('');
          }
        }}
        presentation="center"
      >
        <Text style={styles.dialogTitle}>Flag comment</Text>
        <Text style={styles.dialogSubtitle}>
          Report this reply for review. Optional context helps our team.
        </Text>
        <InputField
          value={flagCommentNotes}
          onChangeText={setFlagCommentNotes}
          placeholder="Optional details…"
          multiline
          numberOfLines={3}
        />
        <View style={styles.dialogButtonRow}>
          <AppButton
            label="Cancel"
            variant="outline"
            fullWidth
            style={{ flex: 1 }}
            disabled={isSubmittingCommentFlag}
            onPress={() => {
              setFlagCommentTarget(null);
              setFlagCommentNotes('');
            }}
          />
          <AppButton
            label={isSubmittingCommentFlag ? 'Sending…' : 'Submit report'}
            fullWidth
            style={{ flex: 1 }}
            disabled={isSubmittingCommentFlag || !flagCommentTarget}
            onPress={() => {
              if (!flagCommentTarget) return;
              void (async () => {
                setIsSubmittingCommentFlag(true);
                try {
                  const report = await submitContentReport({
                    kind: 'post_comment',
                    targetId: `${post.id}:${flagCommentTarget.id}`,
                    reportedUsername: flagCommentTarget.author,
                    bodySnapshot: flagCommentTarget.body,
                    notes: flagCommentNotes.trim() || 'Comment flagged from feed.',
                    authUserId: viewerAuthUserId,
                  });
                  if (!report.ok) {
                    showAppNotice('Could not send report', report.message);
                    return;
                  }
                  showAppNotice('Report sent', 'Thanks — we review reports within 24 hours.');
                  setFlagCommentTarget(null);
                  setFlagCommentNotes('');
                } finally {
                  setIsSubmittingCommentFlag(false);
                }
              })();
            }}
          />
        </View>
      </AppModal>
    </>
  );
}

function computeWalkStatsKm(history: { endedAt: string; distanceMeters: number }[]) {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const tomorrowStart = todayStart + 24 * 60 * 60 * 1000;

  const startOfWeek = startOfLocalWeekMonday(now).getTime();
  const endOfWeek = startOfWeek + 7 * 24 * 60 * 60 * 1000;

  let lifetimeMeters = 0;
  let todayMeters = 0;
  let weekMeters = 0;

  for (const entry of history) {
    const endedAtMs = new Date(entry.endedAt).getTime();
    if (Number.isNaN(endedAtMs)) continue;

    lifetimeMeters += entry.distanceMeters;
    if (endedAtMs >= todayStart && endedAtMs < tomorrowStart) {
      todayMeters += entry.distanceMeters;
    }
    if (endedAtMs >= startOfWeek && endedAtMs < endOfWeek) {
      weekMeters += entry.distanceMeters;
    }
  }

  return {
    todayDistanceKm: roundTo(todaysafe(todayMeters) / 1000, 1),
    lifetimeDistanceKm: roundTo(todaysafe(lifetimeMeters) / 1000, 1),
    weeklyProgressKm: roundTo(todaysafe(weekMeters) / 1000, 1),
  };
}

function todaysafe(n: number) {
  return Number.isFinite(n) ? n : 0;
}

function roundTo(n: number, decimals: number) {
  const p = 10 ** decimals;
  return Math.round(n * p) / p;
}

function startOfLocalWeekMonday(date: Date) {
  const d = new Date(date);
  const day = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diff = (day + 6) % 7; // how many days since Monday
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function emojiBadgeToConfig(emoji: string) {
  switch (emoji) {
    case '🏃':
      return {
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        icon: <Footprints size={12} color="#FBBF24" />,
      };
    case '⚡':
      return {
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        icon: <Zap size={12} color="#FBBF24" />,
      };
    case '🔥':
      return {
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        icon: <Flame size={12} color="#F97316" />,
      };
    default:
      return {
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        icon: <Text style={styles.walkingEmojiText}>{emoji}</Text>,
      };
  }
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
                    <View style={styles.walkingBadgeRow}>
                      {recentBadges.slice(0, 3).map((badge) => {
                        const cfg = emojiBadgeToConfig(badge);
                        return (
                          <View
                            key={badge}
                            style={[
                              styles.walkingEmojiBadge,
                              {
                                backgroundColor: cfg.backgroundColor,
                              },
                            ]}
                          >
                            {cfg.icon}
                          </View>
                        );
                      })}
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
  const [isSharing, setIsSharing] = useState(false);

  useEffect(() => {
    if (!visible) {
      setShowGallery(false);
      setIsSharing(false);
    }
  }, [visible]);

  const handlePickPhotoFromDevice = async () => {
    const nextImage = await pickImageFromDevice();
    if (!nextImage) return;
    setSelectedImage(nextImage);
    setShowGallery(false);
  };

  const handleDismiss = () => {
    if (isSharing) return;
    setCaption('');
    setSelectedImage(undefined);
    setShowGallery(false);
    onClose();
  };

  const handleShare = async () => {
    if (isSharing) return;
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

    const captionCheck = validateUserGeneratedText(captionValue, 'caption');
    if (!captionCheck.ok) {
      showAppNotice('Cannot post', captionCheck.message);
      return;
    }

    setIsSharing(true);
    try {
      const ok = await Promise.resolve(
        onCreatePost({
          caption: captionCheck.text,
          image: selectedImage,
        }),
      );

      if (ok) {
        setCaption('');
        setSelectedImage(undefined);
      }
    } finally {
      setIsSharing(false);
    }
  };

  const galleryOverlay = showGallery ? (
    <View style={styles.galleryOverlayWrap}>
      <Pressable
        style={styles.galleryOverlayBackdrop}
        onPress={() => setShowGallery(false)}
      />
      <View style={styles.galleryOverlayCenter} pointerEvents="box-none">
        <View style={styles.galleryOverlayCard}>
          <Text style={styles.dialogTitle}>Choose a photo</Text>
          <Text style={styles.dialogSubtitle}>
            Pick one of your current Pawchio visuals for this post.
          </Text>
          <AppButton
            label="Upload from device"
            variant="outline"
            fullWidth
            onPress={() => void handlePickPhotoFromDevice()}
          />
          <ScrollView
            style={styles.galleryScroll}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.galleryGrid}
          >
            {mediaOptions.length ? (
              mediaOptions.map((image) => (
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
              ))
            ) : (
              <View style={styles.emptyGalleryState}>
                <Dog size={22} color={colors.primary} />
                <Text style={styles.emptyGalleryTitle}>No saved images yet</Text>
                <Text style={styles.emptyGallerySubtitle}>
                  Add a pet photo to your profile first, or share a text-only post for now.
                </Text>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </View>
  ) : null;

  const handleRequestClose = () => {
    if (isSharing) return;
    if (showGallery) {
      setShowGallery(false);
      return;
    }
    handleDismiss();
  };

  return (
    <AppModal
      visible={visible}
      onClose={handleDismiss}
      onRequestClose={handleRequestClose}
      presentation="sheet"
      overlay={galleryOverlay}
    >
      <AppHeader
        left={
          <AppButton
            variant="ghost"
            size="icon"
            icon={<X size={20} color={colors.text} />}
            onPress={handleRequestClose}
          />
        }
        title="New Wishlist"
        right={
          <AppButton
            label={isSharing ? 'Sharing...' : 'Share'}
            variant="ghost"
            onPress={handleShare}
            loading={isSharing}
            textStyle={{ color: colors.primary }}
          />
        }
      />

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
              style={{ marginTop: spacing.md }}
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
  );
}

export function BottomNav({
  activeTab,
  chatUnreadCount = 0,
  onTabChange,
}: {
  activeTab: string;
  chatUnreadCount?: number;
  onTabChange: (tab: 'home' | 'find' | 'chat' | 'map' | 'profile') => void;
}) {
  const insets = useSafeAreaInsets();
  const chatBadgeLabel = chatUnreadCount > 9 ? '9+' : String(chatUnreadCount);

  const tabs = useMemo(
    () => [
      { id: 'home' as const, label: 'Home', icon: Home },
      { id: 'find' as const, label: 'Find', icon: Users },
      { id: 'chat' as const, label: 'Chat', icon: MessageCircle },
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
          paddingTop: spacing.sm,
          paddingBottom: Math.max(insets.bottom, spacing.sm),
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
              <View
                style={[
                  styles.bottomNavIconWrap,
                  active && styles.bottomNavIconWrapActive,
                ]}
              >
                <Icon size={24} color={active ? colors.primary : colors.textSoft} />
                {tab.id === 'chat' && chatUnreadCount > 0 ? (
                  <View style={styles.bottomNavBadge}>
                    <Text style={styles.bottomNavBadgeText}>{chatBadgeLabel}</Text>
                  </View>
                ) : null}
              </View>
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
  feedRoot: {
    flex: 1,
  },
  headerSticky: {
    backgroundColor: colors.surface,
    zIndex: 3,
  },
  homeHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  walkingSection: {
    backgroundColor: colors.surface,
    paddingTop: 6,
    paddingBottom: 10,
  },
  floatingWalkingShell: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: colors.surface,
    paddingTop: 6,
    paddingBottom: 10,
    zIndex: 2,
  },
  floatingCreateShell: {
    position: 'absolute',
    right: spacing.lg,
    zIndex: 4,
  },
  floatingCreateButton: {
    borderRadius: 999,
    ...shadows.card,
  },
  floatingCreateButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.96 }],
  },
  floatingCreateButtonGradient: {
    width: 60,
    height: 60,
    borderRadius: 30,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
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
    width: 36,
    height: 36,
    borderRadius: 18,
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
    gap: 6,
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
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walkingEmojiText: {
    fontSize: 12,
  },
  walkingArrowBubble: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walkingProgressWrap: {
    marginTop: spacing.md,
  },
  walkingProgressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  walkingProgressText: {
    ...typography.caption,
    color: 'rgba(255,255,255,0.82)',
  },
  walkingProgressTrack: {
    height: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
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
  loadingFeedCard: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
  },
  emptyFeedCard: {
    marginHorizontal: spacing.lg,
    gap: spacing.md,
    padding: spacing.lg,
    alignItems: 'flex-start',
  },
  emptyFeedIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  emptyFeedTitle: {
    ...typography.h3,
    color: colors.text,
  },
  emptyFeedSubtitle: {
    ...typography.body,
    color: colors.textMuted,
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
  postImagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceMuted,
  },
  postImagePlaceholderText: {
    ...typography.body,
    color: colors.textSoft,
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
  commentRowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  commentFlagLink: {
    ...typography.captionStrong,
    color: colors.primary,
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
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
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
  galleryOverlayWrap: {
    flex: 1,
  },
  galleryOverlayBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
  },
  galleryOverlayCenter: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  galleryOverlayCard: {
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
  galleryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  galleryScroll: {
    maxHeight: 360,
    marginTop: spacing.md,
  },
  emptyGalleryState: {
    width: '100%',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  emptyGalleryTitle: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  emptyGallerySubtitle: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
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
    backgroundColor: colors.cream,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    ...shadows.nav,
  },
  bottomNavInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  bottomNavItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  bottomNavIconWrap: {
    position: 'relative',
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  bottomNavIconWrapActive: {
    backgroundColor: colors.primarySoft,
  },
  bottomNavBadge: {
    position: 'absolute',
    top: -3,
    right: -11,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: colors.danger,
    borderWidth: 1,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomNavBadgeText: {
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '700',
    color: colors.white,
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
