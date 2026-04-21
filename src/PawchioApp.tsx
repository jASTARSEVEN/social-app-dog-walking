import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { confirmAppAction, showAppNotice } from './actions';
import {
  createEmptyUserProfile,
  createFallbackPublicProfile,
  uniqueImageUris,
} from './defaults';
import {
  fetchUserProfileByUsername,
  isUserProfileRowDeleted,
  publicUserRowToProfile,
  type PublicUserRow,
} from './lib/authProfile';
import { submitContentReport } from './lib/contentReports';
import {
  deletePostFromSupabase,
  fetchPostsFromSupabase,
  insertPostToSupabase,
} from './lib/posts';
import { validateUserGeneratedText } from './lib/textSafety';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  loadNotifications,
  loadReadChatNotificationIds,
  markChatNotificationsReadByPeer,
  markChatNotificationsReadByActivityId,
  subscribeNotificationChanges,
} from './localPersistence';
import { blockUsername } from './localPersistence';
import { AppTab, BottomTab, Post, UserProfile } from './types';
import { colors } from './theme';
import { AppRoot } from './ui';
import {
  LaunchSplashScreen,
  LoginScreen,
  SignupScreen,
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
import { loadUgcEulaAccepted, UgcTermsGate } from './sections/UgcTermsGate';

type EntryStage = 'splash' | 'login' | 'signup' | 'app';
const HAS_SEEN_LAUNCH_SPLASH_KEY = 'pawchio_has_seen_launch_splash';
const AUTH_SESSION_KEY = 'pawchio_auth_session';
const LAUNCH_SPLASH_DURATION_MS = 1800;

function normalizeUsername(username: string) {
  return username.trim().toLowerCase();
}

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
  const chatBadgeRefreshSeqRef = useRef(0);
  const [ugcEulaChecked, setUgcEulaChecked] = useState(false);
  const [ugcEulaAccepted, setUgcEulaAccepted] = useState(false);

  useEffect(() => {
    let isMounted = true;
    let splashTimeout: ReturnType<typeof setTimeout> | undefined;

    const prepareEntry = async () => {
      try {
        const [hasSeenLaunchSplash, storedSession] = await Promise.all([
          AsyncStorage.getItem(HAS_SEEN_LAUNCH_SPLASH_KEY),
          AsyncStorage.getItem(AUTH_SESSION_KEY),
        ]);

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
          const {
            data: { session },
          } = await supabase.auth.getSession();

          if (!isMounted) return;

          if (session?.user) {
            const { data: row, error: profileError } = await supabase
              .from('users')
              .select('*')
              .eq('id', session.user.id)
              .maybeSingle();

            if (!isMounted) return;

            if (!profileError && row) {
              if (isUserProfileRowDeleted(row as PublicUserRow)) {
                try {
                  await supabase.auth.signOut({ scope: 'local' });
                } catch {
                  // Continue clearing local shell even if sign-out fails.
                }
                try {
                  await AsyncStorage.removeItem(AUTH_SESSION_KEY);
                } catch {
                  // Ignore storage errors when clearing a deleted account session.
                }
              } else {
                const profile = publicUserRowToProfile(row as PublicUserRow);
                setUserProfile(profile);
                setSupabaseAuthUserId(session.user.id);
                nextPersist = true;
                nextStage = 'app';
                try {
                  await AsyncStorage.setItem(
                    AUTH_SESSION_KEY,
                    JSON.stringify({ profile } satisfies StoredAuthSession),
                  );
                } catch {
                  // Best-effort cache sync for the main app shell.
                }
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
  }, []);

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
    if (entryStage !== 'app') {
      setUgcEulaChecked(false);
      setUgcEulaAccepted(false);
      return;
    }

    let cancelled = false;
    void (async () => {
      const accepted = await loadUgcEulaAccepted();
      if (!cancelled) {
        setUgcEulaAccepted(accepted);
        setUgcEulaChecked(true);
      }
    })();

    return () => {
      cancelled = true;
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
    const captionCheck = validateUserGeneratedText(caption, 'caption');
    if (!captionCheck.ok) {
      showAppNotice('Cannot post', captionCheck.message);
      return false;
    }

    const resolvedImage =
      image ?? userProfile.pets[0]?.image ?? userProfile.avatar;
    const petName = userProfile.pets[0]?.name || 'Buddy';

    let postId = `post-${Date.now()}`;
    let newPostAuthorUserId: string | undefined;
    let postedLocallyDueToConnectivity = false;

    if (isSupabaseConfigured && supabaseAuthUserId) {
      newPostAuthorUserId = supabaseAuthUserId;
      const result = await insertPostToSupabase(
        {
          caption: captionCheck.text,
          image: resolvedImage,
          petName,
        },
        supabaseAuthUserId,
      );

      if (!result.ok) {
        const msg = result.message.toLowerCase();
        const likelyOffline =
          msg.includes('network') ||
          msg.includes('fetch') ||
          msg.includes('internet') ||
          msg.includes('timeout') ||
          msg.includes('failed to fetch');

        if (!likelyOffline) {
          showAppNotice('Could not post', result.message);
          return false;
        }

        showAppNotice(
          'Posted on this device',
          'Could not reach the server, so this post was saved locally in your feed. It will sync when your connection is working again.',
        );
        postedLocallyDueToConnectivity = true;
      } else {
        postId = result.id;
      }
    }

    const nextPost: Post = {
      id: postId,
      username: userProfile.username,
      ...(newPostAuthorUserId ? { authorUserId: newPostAuthorUserId } : {}),
      userAvatar: userProfile.avatar,
      petName,
      image: resolvedImage,
      caption: captionCheck.text,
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
    if (!postedLocallyDueToConnectivity) {
      showAppNotice('Post shared', 'Your status is now visible in your feed.');
    }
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
    void clearStoredSession();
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

  const handleSafetyBlockProfile = useCallback(
    async (username: string) => {
      const peer = username.trim();
      if (!peer) return;

      const confirmed = await confirmAppAction({
        title: 'Block this user?',
        message:
          `${peer} will be hidden from your feed and chats, and we will be notified to review their account.`,
        confirmLabel: 'Block',
        destructive: true,
      });
      if (!confirmed) return;

      await blockUsername(peer);
      const report = await submitContentReport({
        kind: 'user_block',
        reportedUsername: peer,
        notes: 'User chose Block from another profile.',
        authUserId: supabaseAuthUserId,
      });
      setViewingProfile(null);
      if (!report.ok) {
        showAppNotice('Blocked', `${peer} is hidden on this device. ${report.message}`);
        return;
      }
      showAppNotice('Blocked', `${peer} is hidden and our team was notified for review.`);
    },
    [supabaseAuthUserId],
  );

  const handleSafetyFlagProfile = useCallback(
    async (username: string, notes: string) => {
      const peer = username.trim();
      if (!peer) return;

      const report = await submitContentReport({
        kind: 'user_profile',
        reportedUsername: peer,
        notes: notes.trim() || 'Profile reported from Pawchio.',
        authUserId: supabaseAuthUserId,
      });
      if (!report.ok) {
        showAppNotice('Could not send report', report.message);
        return;
      }
      showAppNotice('Report sent', 'Thanks — we review reports within 24 hours.');
    },
    [supabaseAuthUserId],
  );

  const mediaOptions = useMemo(
    () =>
      uniqueImageUris([
        userProfile.avatar,
        ...userProfile.pets.map((pet) => pet.image),
        ...feedPosts
          .filter((post) =>
            isPostOwnedByCurrentUser(post, supabaseAuthUserId, userProfile.username),
          )
          .slice(0, 8)
          .map((post) => post.image),
      ]),
    [feedPosts, supabaseAuthUserId, userProfile],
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
    if (!ugcEulaChecked) {
      return <LaunchSplashScreen />;
    }

    if (!ugcEulaAccepted) {
      return (
        <View style={styles.app}>
          <UgcTermsGate onAccepted={() => setUgcEulaAccepted(true)} />
        </View>
      );
    }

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
          authUserId={supabaseAuthUserId}
          onBlockAndReportUser={handleSafetyBlockProfile}
          onFlagUser={handleSafetyFlagProfile}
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
            viewerAuthUserId={supabaseAuthUserId}
            viewerUsername={userProfile.username}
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
              if (rememberMe) {
                void saveStoredSession(profile);
              } else {
                void clearStoredSession();
              }
              setEntryStage('app');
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
              void saveStoredSession(profile);
              setEntryStage('app');
            }}
            onShowLogin={() => setEntryStage('login')}
          />
        );
      case 'app':
      default:
        return renderAppContent();
    }
  };

  return (
    <AppRoot>
      <StatusBar style="dark" />
      <View style={styles.app}>
        {entryStage === 'app' && ugcEulaChecked && ugcEulaAccepted ? (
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
      {entryStage === 'app' && ugcEulaChecked && ugcEulaAccepted ? (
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
