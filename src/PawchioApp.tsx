import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { showAppNotice } from './actions';
import {
  createEmptyUserProfile,
  createFallbackPublicProfile,
  uniqueImageUris,
} from './defaults';
import {
  fetchUserProfileByUsername,
  publicUserRowToProfile,
  USERS_PROFILE_COLUMNS,
  type PublicUserRow,
} from './lib/authProfile';
import {
  deletePostFromSupabase,
  fetchPostsFromSupabase,
  insertPostToSupabase,
} from './lib/posts';
import { uploadPostImageToSupabase } from './lib/supabaseStorage';
import { isSupabaseConfigured, signOutSupabaseLocally, supabase } from './lib/supabase';
import {
  loadNotifications,
  loadReadChatNotificationIds,
  markChatNotificationsReadByPeer,
  markChatNotificationsReadByActivityId,
  subscribeNotificationChanges,
} from './localPersistence';
import { AppTab, BottomTab, EnvironmentStyle, Post, UserProfile } from './types';
import { normalizeUsername } from './username';
import { colors } from './theme';
import { AppRoot } from './ui';
import { DEFAULT_ENVIRONMENT_STYLE } from './environmentStyles';
import {
  LaunchSplashScreen,
  LoginScreen,
  SignupScreen,
  TermsAgreementScreen,
  SplashScreen,
} from './sections/auth';
import { BottomNav, CreatePostModal, HomeFeed } from './sections/feed';
import {
  EditProfile,
  EnhancedProfile,
  ViewOtherProfile,
} from './sections/profile';
import {
  BuddyChatTab,
  BuddyChatNotificationBridge,
  GroupChatNotificationBridge,
  FindPage,
  NotificationsTab,
  PetFriendlyMap,
  SearchTab,
} from './sections/discovery';
import { EnhancedWalkingTracker } from './sections/walking';
import { acceptCurrentTerms, hasAcceptedCurrentTerms } from './lib/moderation';

type EntryStage = 'splash' | 'login' | 'signup' | 'terms' | 'app';
const HAS_SEEN_LAUNCH_SPLASH_KEY = 'pawchio_has_seen_launch_splash';
const AUTH_SESSION_KEY = 'pawchio_auth_session';
const AUTH_REMEMBER_ME_KEY = 'pawchio_auth_remember_me';
const APP_ENVIRONMENT_STYLE_KEY = 'pawchio_environment_style';
const LAUNCH_SPLASH_DURATION_MS = 1800;

interface StoredAuthSession {
  profile: UserProfile;
}

function isPostOwnedByCurrentUser(
  post: Post,
  authUserId: string | null,
  username: string,
) {
  if (authUserId && post.authorUserId) {
    return post.authorUserId === authUserId;
  }

  return normalizeUsername(post.username) === normalizeUsername(username);
}

export default function PawchioApp() {
  const [entryStage, setEntryStage] = useState<EntryStage>('splash');
  const [isPreparingEntry, setIsPreparingEntry] = useState(true);
  const [showLaunchSplash, setShowLaunchSplash] = useState(false);
  const [persistAuthSession, setPersistAuthSession] = useState(false);
  const [feedPosts, setFeedPosts] = useState<Post[]>([]);
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showWalkingTracker, setShowWalkingTracker] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [chatPeerUsername, setChatPeerUsername] = useState<string | null>(null);
  const [chatGroupActivityId, setChatGroupActivityId] = useState<string | null>(null);
  const [chatDataRefreshKey, setChatDataRefreshKey] = useState(0);
  const [viewingProfile, setViewingProfile] = useState<{
    username: string;
    avatar: string;
  } | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile>(() =>
    createEmptyUserProfile(),
  );
  const [viewedUserProfile, setViewedUserProfile] = useState<UserProfile | null>(
    null,
  );
  const [supabaseAuthUserId, setSupabaseAuthUserId] = useState<string | null>(null);
  const [feedPostsLoading, setFeedPostsLoading] = useState(isSupabaseConfigured);
  const feedPostsLoadedRef = useRef(false);
  const feedPostsLoadingCountRef = useRef(0);
  const feedReloadTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const [chatUnreadPeerUsernames, setChatUnreadPeerUsernames] = useState<string[]>(
    [],
  );
  const [chatUnreadGroupActivityIds, setChatUnreadGroupActivityIds] = useState<
    string[]
  >([]);
  const [environmentStyle, setEnvironmentStyle] = useState<EnvironmentStyle>(
    DEFAULT_ENVIRONMENT_STYLE,
  );
  const [isAcceptingTerms, setIsAcceptingTerms] = useState(false);
  const chatBadgeRefreshSeqRef = useRef(0);

  const resolvePostAuthEntryStage = useCallback(
    async (authUserId: string | null): Promise<EntryStage> => {
      if (!isSupabaseConfigured) {
        return 'app';
      }
      const accepted = await hasAcceptedCurrentTerms(authUserId);
      return accepted ? 'app' : 'terms';
    },
    [],
  );

  useEffect(() => {
    let isMounted = true;
    let splashTimeout: ReturnType<typeof setTimeout> | undefined;

    const prepareEntry = async () => {
      try {
        const [hasSeenLaunchSplash, storedSession, rememberMeSetting, storedEnvironmentStyle] = await Promise.all([
          AsyncStorage.getItem(HAS_SEEN_LAUNCH_SPLASH_KEY),
          AsyncStorage.getItem(AUTH_SESSION_KEY),
          AsyncStorage.getItem(AUTH_REMEMBER_ME_KEY),
          AsyncStorage.getItem(APP_ENVIRONMENT_STYLE_KEY),
        ]);
        if (
          storedEnvironmentStyle === 'cozy_morning' ||
          storedEnvironmentStyle === 'forest_trail' ||
          storedEnvironmentStyle === 'sunset_park' ||
          storedEnvironmentStyle === 'night_walk'
        ) {
          setEnvironmentStyle(storedEnvironmentStyle);
        }

        const shouldRestoreSupabaseSession = rememberMeSetting !== 'false';
        let restoredSession: StoredAuthSession | null = null;
        if (storedSession) {
          try {
            restoredSession = JSON.parse(storedSession) as StoredAuthSession;
          } catch {
            restoredSession = null;
          }
        }

        if (!isMounted) return;

        let nextStage: EntryStage = 'splash';
        let nextPersist = false;

        if (isSupabaseConfigured) {
          if (!shouldRestoreSupabaseSession) {
            try {
              await signOutSupabaseLocally();
            } catch {
              // Best-effort: still continue into the signed-out entry flow.
            }
          }

          if (!shouldRestoreSupabaseSession) {
            setPersistAuthSession(false);
            setEntryStage('splash');
            if (hasSeenLaunchSplash === 'true') {
              setShowLaunchSplash(false);
              setIsPreparingEntry(false);
              return;
            }

            setShowLaunchSplash(true);
            setIsPreparingEntry(false);

            splashTimeout = setTimeout(async () => {
              try {
                await AsyncStorage.setItem(HAS_SEEN_LAUNCH_SPLASH_KEY, 'true');
              } catch {
                // Ignore.
              }

              if (isMounted) {
                setShowLaunchSplash(false);
              }
            }, LAUNCH_SPLASH_DURATION_MS);

            return;
          }

          const {
            data: { session },
          } = await supabase.auth.getSession();

          if (!isMounted) return;

          if (session?.user) {
            const { data: row, error: profileError } = await supabase
              .from('users')
              .select(USERS_PROFILE_COLUMNS)
              .eq('id', session.user.id)
              .maybeSingle();

            if (!isMounted) return;

            if (!profileError && row) {
              const profile = publicUserRowToProfile(row as PublicUserRow);
              setUserProfile(profile);
              setSupabaseAuthUserId(session.user.id);
              nextPersist = true;
              nextStage = await resolvePostAuthEntryStage(session.user.id);
              try {
                await AsyncStorage.setItem(AUTH_REMEMBER_ME_KEY, 'true');
                await AsyncStorage.setItem(
                  AUTH_SESSION_KEY,
                  JSON.stringify({ profile } satisfies StoredAuthSession),
                );
              } catch {
                // Best-effort cache sync for the main app shell.
              }
            }
          } else if (restoredSession?.profile) {
            try {
              await AsyncStorage.removeItem(AUTH_SESSION_KEY);
            } catch {
              // Ignore storage errors when clearing a stale profile cache.
            }
          }
        } else if (restoredSession?.profile) {
          setUserProfile(restoredSession.profile);
          nextPersist = true;
          nextStage = 'app';
        }

        if (!isMounted) return;

        setPersistAuthSession(nextPersist);
        setEntryStage(nextStage);

        if (hasSeenLaunchSplash === 'true') {
          setShowLaunchSplash(false);
          setIsPreparingEntry(false);
          return;
        }

        setShowLaunchSplash(true);
        setIsPreparingEntry(false);

        splashTimeout = setTimeout(async () => {
          try {
            await AsyncStorage.setItem(HAS_SEEN_LAUNCH_SPLASH_KEY, 'true');
          } catch {
            // If persistence fails, still continue into the auth flow.
          }

          if (isMounted) {
            setShowLaunchSplash(false);
          }
        }, LAUNCH_SPLASH_DURATION_MS);
      } catch {
        if (!isMounted) return;

        setShowLaunchSplash(true);
        setIsPreparingEntry(false);

        splashTimeout = setTimeout(() => {
          if (isMounted) {
            setShowLaunchSplash(false);
          }
        }, LAUNCH_SPLASH_DURATION_MS);
      }
    };

    prepareEntry();

    return () => {
      isMounted = false;
      if (splashTimeout) {
        clearTimeout(splashTimeout);
      }
    };
  }, [resolvePostAuthEntryStage]);

  useEffect(() => {
    void AsyncStorage.setItem(APP_ENVIRONMENT_STYLE_KEY, environmentStyle);
  }, [environmentStyle]);

  useEffect(() => {
    if (!persistAuthSession || entryStage !== 'app') {
      return;
    }

    void AsyncStorage.setItem(
      AUTH_SESSION_KEY,
      JSON.stringify({ profile: userProfile } satisfies StoredAuthSession),
    );
  }, [entryStage, persistAuthSession, userProfile]);

  useEffect(() => {
    if (!isSupabaseConfigured || entryStage !== 'app') {
      setSupabaseAuthUserId(null);
      return;
    }

    let cancelled = false;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event: string, session: { user?: { id?: string } | null } | null) => {
      if (cancelled) return;
      setSupabaseAuthUserId(session?.user?.id ?? null);
      },
    );

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [entryStage]);

  useEffect(() => {
    if (!isSupabaseConfigured || entryStage !== 'app') {
      return;
    }

    let cancelled = false;

    const loadFeedPosts = async () => {
      const shouldShowLoading = !feedPostsLoadedRef.current;
      if (shouldShowLoading) {
        feedPostsLoadingCountRef.current += 1;
        setFeedPostsLoading(true);
      }

      try {
        const result = await fetchPostsFromSupabase(supabaseAuthUserId, {
          limit: 15,
        });
        if (cancelled) return;

        if (result.ok) {
          setFeedPosts(result.posts);
        } else {
          showAppNotice('Could not load feed', result.message);
        }

        feedPostsLoadedRef.current = true;
      } finally {
        if (shouldShowLoading) {
          feedPostsLoadingCountRef.current = Math.max(
            0,
            feedPostsLoadingCountRef.current - 1,
          );
          if (!cancelled) {
            setFeedPostsLoading(feedPostsLoadingCountRef.current > 0);
          }
        }
      }
    };

    void loadFeedPosts();

    const channel = supabase
      .channel(`home-feed-posts-${supabaseAuthUserId ?? 'guest'}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'posts',
        },
        () => {
          if (feedReloadTimeoutRef.current) {
            clearTimeout(feedReloadTimeoutRef.current);
          }
          feedReloadTimeoutRef.current = setTimeout(() => {
            feedReloadTimeoutRef.current = null;
            void loadFeedPosts();
          }, 900);
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'posts',
        },
        () => {
          if (feedReloadTimeoutRef.current) {
            clearTimeout(feedReloadTimeoutRef.current);
          }
          feedReloadTimeoutRef.current = setTimeout(() => {
            feedReloadTimeoutRef.current = null;
            void loadFeedPosts();
          }, 900);
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      if (feedReloadTimeoutRef.current) {
        clearTimeout(feedReloadTimeoutRef.current);
        feedReloadTimeoutRef.current = null;
      }
      void supabase.removeChannel(channel);
    };
  }, [entryStage, supabaseAuthUserId]);

  useEffect(() => {
    if (!isSupabaseConfigured || entryStage !== 'app') {
      setChatUnreadCount(0);
      setChatUnreadPeerUsernames([]);
      setChatUnreadGroupActivityIds([]);
      return;
    }

    let cancelled = false;

    const refreshChatBadges = async () => {
      const requestId = ++chatBadgeRefreshSeqRef.current;

      try {
        const [notifications, readIds] = await Promise.all([
          loadNotifications(),
          loadReadChatNotificationIds(),
        ]);

        if (cancelled || requestId !== chatBadgeRefreshSeqRef.current) return;

        const readSet = new Set(readIds);
        const unreadMessages = notifications.filter(
          (notification) =>
            notification.type === 'message' && !readSet.has(notification.id),
        );
        const nextPeerUsernames: string[] = [];
        const seenPeerKeys = new Set<string>();
        const nextGroupActivityIds: string[] = [];
        const seenGroupIds = new Set<string>();
        for (const notification of unreadMessages) {
          if (notification.chatKind === 'group') {
            const activityId = notification.chatThreadId?.trim() || '';
            if (!activityId || seenGroupIds.has(activityId)) {
              continue;
            }
            seenGroupIds.add(activityId);
            nextGroupActivityIds.push(activityId);
            continue;
          }

          const peerUsername = notification.username.trim();
          const peerKey = normalizeUsername(peerUsername);
          if (!peerKey || seenPeerKeys.has(peerKey)) {
            continue;
          }
          seenPeerKeys.add(peerKey);
          nextPeerUsernames.push(peerUsername);
        }

        setChatUnreadCount(unreadMessages.length);
        setChatUnreadPeerUsernames(nextPeerUsernames);
        setChatUnreadGroupActivityIds(nextGroupActivityIds);
      } catch {
        if (!cancelled && requestId === chatBadgeRefreshSeqRef.current) {
          setChatUnreadCount(0);
          setChatUnreadPeerUsernames([]);
          setChatUnreadGroupActivityIds([]);
        }
      }
    };

    void refreshChatBadges();
    const unsubscribe = subscribeNotificationChanges(() => {
      void refreshChatBadges();
    });

    return () => {
      cancelled = true;
      chatBadgeRefreshSeqRef.current += 1;
      unsubscribe();
    };
  }, [entryStage]);

  useEffect(() => {
    if (!viewingProfile) {
      setViewedUserProfile(null);
      return;
    }

    const fallbackProfile = createFallbackPublicProfile({
      username: viewingProfile.username,
      avatar: viewingProfile.avatar,
      posts: feedPosts.filter((post) => post.username === viewingProfile.username).length,
    });
    setViewedUserProfile(fallbackProfile);

    if (!isSupabaseConfigured) {
      return;
    }

    let cancelled = false;

    void (async () => {
      const result = await fetchUserProfileByUsername(viewingProfile.username);
      if (cancelled || !result.ok) {
        return;
      }

      setViewedUserProfile({
        ...result.profile,
        avatar: result.profile.avatar || viewingProfile.avatar || fallbackProfile.avatar,
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [feedPosts, viewingProfile]);

  const handleTabChange = (tab: BottomTab) => {
    if (tab === 'chat') {
      setChatDataRefreshKey((k) => k + 1);
    }
    setActiveTab(tab);
    setChatPeerUsername(null);
    setChatGroupActivityId(null);
    setShowWalkingTracker(false);
    setShowEditProfile(false);
    setViewingProfile(null);
  };

  const handleAvatarPress = (username: string, avatar: string) => {
    if (username === userProfile.username) {
      setActiveTab('profile');
      return;
    }
    setViewingProfile({ username, avatar });
  };

  const handleCreatePost = async ({
    caption,
    image,
  }: {
    caption: string;
    image?: string;
  }): Promise<boolean> => {
    let resolvedImage =
      image ?? userProfile.pets[0]?.image ?? userProfile.avatar;
    const petName = userProfile.pets[0]?.name || 'Buddy';

    let postId = `post-${Date.now()}`;
    let newPostAuthorUserId: string | undefined;

    if (isSupabaseConfigured && supabaseAuthUserId) {
      newPostAuthorUserId = supabaseAuthUserId;
      if (resolvedImage) {
        const uploadResult = await uploadPostImageToSupabase(
          resolvedImage,
          supabaseAuthUserId,
        );
        if (!uploadResult.ok) {
          showAppNotice('Could not upload photo', uploadResult.message);
          return false;
        }
        resolvedImage = uploadResult.publicUrl;
      }
      const result = await insertPostToSupabase(
        {
          caption,
          image: resolvedImage,
          petName,
        },
        supabaseAuthUserId,
      );

      if (!result.ok) {
        showAppNotice('Could not post', result.message);
        return false;
      }

      postId = result.id;
    }

    const nextPost: Post = {
      id: postId,
      username: userProfile.username,
      ...(newPostAuthorUserId ? { authorUserId: newPostAuthorUserId } : {}),
      userAvatar: userProfile.avatar,
      petName,
      image: resolvedImage,
      caption,
      likes: 0,
      comments: 0,
      ...(isSupabaseConfigured ? { commentList: [] } : {}),
      timestamp: 'Just now',
    };

    setFeedPosts((current) => [nextPost, ...current]);
    setUserProfile((current) => ({
      ...current,
      posts: current.posts + 1,
    }));
    setActiveTab('home');
    setShowCreateModal(false);
    return true;
  };

  const handleDeletePost = useCallback(
    async (post: Post): Promise<boolean> => {
      if (!isPostOwnedByCurrentUser(post, supabaseAuthUserId, userProfile.username)) {
        showAppNotice('Cannot delete post', 'You can only delete posts you created.');
        return false;
      }

      const result = await deletePostFromSupabase(post.id, supabaseAuthUserId);
      if (!result.ok) {
        showAppNotice('Could not delete post', result.message);
        return false;
      }

      setFeedPosts((current) => current.filter((item) => item.id !== post.id));
      setUserProfile((current) => ({
        ...current,
        posts: Math.max(0, current.posts - 1),
      }));

      return true;
    },
    [supabaseAuthUserId, userProfile.username],
  );

  const clearStoredSession = async () => {
    try {
      await AsyncStorage.removeItem(AUTH_SESSION_KEY);
    } catch {
      // The in-memory logout still succeeds if storage is unavailable.
    }
  };

  const saveRememberMeSetting = async (rememberMe: boolean) => {
    try {
      await AsyncStorage.setItem(AUTH_REMEMBER_ME_KEY, rememberMe ? 'true' : 'false');
    } catch {
      // Best-effort; do not block login/logout flows.
    }
  };

  const saveStoredSession = async (profile: UserProfile) => {
    try {
      await AsyncStorage.setItem(
        AUTH_SESSION_KEY,
        JSON.stringify({ profile } satisfies StoredAuthSession),
      );
    } catch {
      // Session persistence is best-effort in this prototype.
    }
  };

  const handleLogout = () => {
    setIsAcceptingTerms(false);
    void clearStoredSession();
    void saveRememberMeSetting(false);
    void signOutSupabaseLocally();
    setSupabaseAuthUserId(null);
    setPersistAuthSession(false);
    setEntryStage('login');
    setFeedPosts([]);
    setFeedPostsLoading(isSupabaseConfigured);
    feedPostsLoadedRef.current = false;
    feedPostsLoadingCountRef.current = 0;
    setActiveTab('home');
    setShowCreateModal(false);
    setShowWalkingTracker(false);
    setShowEditProfile(false);
    setChatPeerUsername(null);
    setChatGroupActivityId(null);
    setChatUnreadCount(0);
    setChatUnreadPeerUsernames([]);
    setChatUnreadGroupActivityIds([]);
    setViewingProfile(null);
    setViewedUserProfile(null);
    setUserProfile(createEmptyUserProfile());
  };

  const handleActiveChatPeerChange = useCallback((peerUsername: string | null) => {
    setChatPeerUsername(peerUsername);
    if (peerUsername) {
      setChatGroupActivityId(null);
    }
    if (peerUsername) {
      const normalizedPeer = normalizeUsername(peerUsername);
      chatBadgeRefreshSeqRef.current += 1;
      void (async () => {
        const markedCount = await markChatNotificationsReadByPeer(peerUsername);
        if (markedCount > 0) {
          setChatUnreadCount((current) => Math.max(0, current - markedCount));
          setChatUnreadPeerUsernames((current) =>
            current.filter((username) => normalizeUsername(username) !== normalizedPeer),
          );
        }
      })();
    }
  }, []);

  const handleActiveChatGroupChange = useCallback((activityId: string | null) => {
    setChatGroupActivityId(activityId);
    if (activityId) {
      setChatPeerUsername(null);
      const normalizedActivityId = activityId.trim();
      chatBadgeRefreshSeqRef.current += 1;
      void (async () => {
        const markedCount = await markChatNotificationsReadByActivityId(
          normalizedActivityId,
        );
        if (markedCount > 0) {
          setChatUnreadCount((current) => Math.max(0, current - markedCount));
          setChatUnreadGroupActivityIds((current) =>
            current.filter((id) => id !== normalizedActivityId),
          );
        }
      })();
    }
  }, []);

  const handleShareWalkToFeed = (summary: string) => {
    void (async () => {
      const ok = await handleCreatePost({
        caption: summary,
        image: userProfile.pets[0]?.image || userProfile.avatar,
      });
      if (ok) {
        setShowWalkingTracker(false);
      }
    })();
  };

  const mediaOptions = useMemo(
    () =>
      uniqueImageUris([
        userProfile.avatar,
        ...userProfile.pets.map((pet) => pet.image),
        ...feedPosts.slice(0, 8).map((post) => post.image),
      ]),
    [feedPosts, userProfile],
  );

  const ownFeedPosts = useMemo(
    () =>
      feedPosts.filter((post) =>
        isPostOwnedByCurrentUser(post, supabaseAuthUserId, userProfile.username),
      ),
    [feedPosts, supabaseAuthUserId, userProfile.username],
  );

  const bookmarkedFeedPosts = useMemo(
    () =>
      feedPosts.filter(
        (post) =>
          post.bookmark === true &&
          !isPostOwnedByCurrentUser(post, supabaseAuthUserId, userProfile.username),
      ),
    [feedPosts, supabaseAuthUserId, userProfile.username],
  );

  const handleBookmarkChange = useCallback((postId: string, bookmarked: boolean) => {
    setFeedPosts((current) =>
      current.map((post) =>
        post.id === postId ? { ...post, bookmark: bookmarked } : post,
      ),
    );
  }, []);

  const renderAppContent = () => {
    if (showWalkingTracker) {
      return (
        <EnhancedWalkingTracker
          onBack={() => setShowWalkingTracker(false)}
          onShareToFeed={handleShareWalkToFeed}
          userAvatar={userProfile.avatar}
          userUsername={userProfile.username}
          authUserId={supabaseAuthUserId}
        />
      );
    }

    if (showEditProfile) {
      return (
        <EditProfile
          profile={userProfile}
          onBack={() => setShowEditProfile(false)}
          onSave={setUserProfile}
          authUserId={supabaseAuthUserId}
        />
      );
    }

    if (viewingProfile && viewedUserProfile) {
      return (
        <ViewOtherProfile
          profile={viewedUserProfile}
          userPosts={feedPosts.filter((post) => post.username === viewingProfile.username)}
          isLoadingPosts={feedPostsLoading}
          onBack={() => setViewingProfile(null)}
          isFollowing={false}
        />
      );
    }

    switch (activeTab) {
      case 'home':
        return (
          <HomeFeed
            posts={feedPosts}
            isLoading={feedPostsLoading}
            viewerAuthUserId={supabaseAuthUserId}
            viewerUsername={userProfile.username}
            onAvatarPress={handleAvatarPress}
            onCreatePost={() => setShowCreateModal(true)}
            onExpandWalking={() => setShowWalkingTracker(true)}
            onOpenSearch={() => setActiveTab('search')}
            onOpenNotifications={() => setActiveTab('notifications')}
            onDeletePost={handleDeletePost}
            onBookmarkChange={handleBookmarkChange}
          />
        );
      case 'find':
        return (
          <FindPage
            viewerProfile={userProfile}
            onOpenChat={(peerUsername) => {
              setChatPeerUsername(peerUsername);
              setChatGroupActivityId(null);
              setChatDataRefreshKey((k) => k + 1);
              setActiveTab('chat');
            }}
            authUserId={supabaseAuthUserId}
          />
        );
      case 'chat':
        return (
          <BuddyChatTab
            viewerProfile={userProfile}
            focusPeerUsername={chatPeerUsername}
            focusGroupActivityId={chatGroupActivityId}
            chatDataRefreshKey={chatDataRefreshKey}
            onOpenBuddies={() => setActiveTab('find')}
            onActivePeerChange={handleActiveChatPeerChange}
            onActiveGroupChange={handleActiveChatGroupChange}
            unreadPeerUsernames={chatUnreadPeerUsernames}
            unreadGroupActivityIds={chatUnreadGroupActivityIds}
            authUserId={supabaseAuthUserId}
          />
        );
      case 'map':
        return (
          <PetFriendlyMap viewerProfile={userProfile} authUserId={supabaseAuthUserId} />
        );
      case 'search':
        return (
          <SearchTab
            posts={feedPosts}
            isLoadingPosts={feedPostsLoading}
            onBack={() => setActiveTab('home')}
          />
        );
      case 'notifications':
        return (
          <NotificationsTab
            onBack={() => setActiveTab('home')}
            onOpenChat={(peerUsername) => {
              setChatPeerUsername(peerUsername);
              setChatGroupActivityId(null);
              setChatDataRefreshKey((k) => k + 1);
              setActiveTab('chat');
            }}
            onOpenGroupChat={(activityId) => {
              setChatPeerUsername(null);
              setChatGroupActivityId(activityId);
              setChatDataRefreshKey((k) => k + 1);
              setActiveTab('chat');
            }}
          />
        );
      case 'profile':
        return (
          <EnhancedProfile
            profile={userProfile}
            posts={ownFeedPosts}
            savedPosts={bookmarkedFeedPosts}
            isLoadingPosts={feedPostsLoading}
            isOwnProfile
            onEditProfile={() => setShowEditProfile(true)}
            onDeletePost={handleDeletePost}
            onLogout={handleLogout}
            environmentStyle={environmentStyle}
            onEnvironmentStyleChange={setEnvironmentStyle}
            authUserId={supabaseAuthUserId}
          />
        );
      default:
        return null;
    }
  };

  const renderEntryContent = () => {
    switch (entryStage) {
      case 'splash':
        return (
          <SplashScreen
            onLogin={() => setEntryStage('login')}
            onSignup={() => setEntryStage('signup')}
          />
        );
      case 'login':
        return (
          <LoginScreen
            onBack={() => setEntryStage('splash')}
            onLoginSuccess={({ rememberMe, profile, authUserId }) => {
              setUserProfile(profile);
              setSupabaseAuthUserId(authUserId);
              setPersistAuthSession(rememberMe);
              void saveRememberMeSetting(rememberMe);
              if (rememberMe) {
                void saveStoredSession(profile);
              } else {
                void clearStoredSession();
              }
              void (async () => {
                const nextStage = await resolvePostAuthEntryStage(authUserId);
                setEntryStage(nextStage);
              })();
            }}
            onShowSignup={() => setEntryStage('signup')}
          />
        );
      case 'signup':
        return (
          <SignupScreen
            onBack={() => setEntryStage('splash')}
            onSignupSuccess={(profile, authUserId) => {
              setUserProfile(profile);
              setSupabaseAuthUserId(authUserId);
              setPersistAuthSession(true);
              void saveRememberMeSetting(true);
              void saveStoredSession(profile);
              setEntryStage('terms');
            }}
            onShowLogin={() => setEntryStage('login')}
          />
        );
      case 'terms':
        return (
          <TermsAgreementScreen
            isSubmitting={isAcceptingTerms}
            onSignOut={handleLogout}
            onAccept={() => {
              if (isAcceptingTerms) {
                return;
              }
              setIsAcceptingTerms(true);
              void (async () => {
                const result = await acceptCurrentTerms(
                  supabaseAuthUserId ?? undefined,
                );
                setIsAcceptingTerms(false);
                if (!result.ok) {
                  showAppNotice('Could not continue', result.message);
                  return;
                }
                setEntryStage('app');
              })();
            }}
          />
        );
      case 'app':
      default:
        return renderAppContent();
    }
  };

  return (
    <AppRoot environmentStyle={environmentStyle}>
      <StatusBar style="dark" />
      <View style={styles.app}>
        {entryStage === 'app' ? (
          <>
            <BuddyChatNotificationBridge
              viewerUsername={userProfile.username}
              activeTab={activeTab}
              activeChatPeerUsername={chatPeerUsername}
            />
            <GroupChatNotificationBridge
              viewerUsername={userProfile.username}
              activeTab={activeTab}
              activeChatGroupActivityId={chatGroupActivityId}
            />
          </>
        ) : null}
        {isPreparingEntry || showLaunchSplash ? (
          <LaunchSplashScreen />
        ) : (
          renderEntryContent()
        )}
      </View>
      {entryStage === 'app' ? (
        <>
          <BottomNav
            activeTab={activeTab}
            chatUnreadCount={chatUnreadCount}
            onTabChange={handleTabChange}
          />
          <CreatePostModal
            visible={showCreateModal}
            onClose={() => setShowCreateModal(false)}
            onCreatePost={handleCreatePost}
            username={userProfile.username}
            userAvatar={userProfile.avatar}
            mediaOptions={mediaOptions}
          />
        </>
      ) : null}
    </AppRoot>
  );
}

const styles = StyleSheet.create({
  app: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
