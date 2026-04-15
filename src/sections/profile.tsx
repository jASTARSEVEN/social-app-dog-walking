import React, { useEffect, useMemo, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import {
  fetchUserStatsByUsername,
  persistUserProfileToSupabase,
  softDeleteUserAccountInSupabase,
} from '../lib/authProfile';
import { loadWalkHistory } from '../localPersistence';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ArrowLeft,
  Bookmark,
  Camera,
  Dog,
  Grid3x3,
  LogOut,
  MessageCircle,
  Plus,
  Settings,
  Share2,
  Target,
  TrendingUp,
  Trophy,
  Trash2,
} from 'lucide-react-native';
import {
  copyTextToClipboard,
  shareContent,
  showAppNotice,
} from '../actions';
import { validateUserGeneratedText } from '../lib/textSafety';
import {
  isSupabaseConfigured,
  signOutSupabaseLocally,
} from '../lib/supabase';
import { badgeProgress } from '../constants/profileBadges';
import { uniqueImageUris } from '../defaults';
import { colors, radius, spacing, typography } from '../theme';
import { Pet, Post, UserProfile, WalkHistoryEntry } from '../types';
import {
  AppButton,
  AppModal,
  Avatar,
  Badge,
  Card,
  AppHeader,
  InputField,
  LoadingStateCard,
  ProgressBar,
  ScreenScrollView,
  SegmentedTabs,
  ToggleRow,
} from '../ui';

export function EnhancedProfile({
  profile,
  posts,
  savedPosts = [],
  isLoadingPosts = false,
  isOwnProfile = true,
  onEditProfile,
  onDeletePost,
  onLogout,
  authUserId,
}: {
  profile: UserProfile;
  posts: Post[];
  savedPosts?: Post[];
  isLoadingPosts?: boolean;
  isOwnProfile?: boolean;
  onEditProfile?: () => void;
  onDeletePost?: (post: Post) => Promise<boolean> | boolean;
  onLogout?: () => void;
  authUserId?: string | null;
}) {
  const [activeTab, setActiveTab] = useState<'posts' | 'saved'>('posts');
  const [showSettings, setShowSettings] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showDeleteAccountConfirm, setShowDeleteAccountConfirm] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [publicProfile, setPublicProfile] = useState(true);
  const [walkReminders, setWalkReminders] = useState(true);
  const [nearbyAlerts, setNearbyAlerts] = useState(true);
  const [walkStats, setWalkStats] = useState<{
    lifetimeKm: number;
    totalWalks: number;
    weekKm: number;
    growthPercent: number;
  }>({
    lifetimeKm: 0,
    totalWalks: 0,
    weekKm: 0,
    growthPercent: 0,
  });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const history = await loadWalkHistory({ authUserId });
      if (cancelled) return;
      const { lifetimeKm, totalWalks, weekKm, growthPercent } =
        computeProfileWalkStats(history);
      setWalkStats({
        lifetimeKm,
        totalWalks,
        weekKm,
        growthPercent,
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [authUserId]);

  const handleShareProfile = async () => {
    await shareContent({
      title: `${profile.username} on Pawchio`,
      message: `Check out ${profile.username}'s Pawchio profile and pet moments.`,
      fallbackTitle: 'Profile copied instead',
    });
  };

  return (
    <>
      <ScreenScrollView backgroundColor={colors.surface}>
        <AppHeader
          brandLogo={isOwnProfile}
          title={profile.username}
          right={
            <View style={styles.topBarActions}>
              {isOwnProfile ? (
                <>
                  <AppButton
                    variant="ghost"
                    size="icon"
                    icon={<LogOut size={20} color={colors.text} />}
                    onPress={() => setShowLogoutConfirm(true)}
                  />
                  <AppButton
                    variant="ghost"
                    size="icon"
                    icon={<Settings size={20} color={colors.text} />}
                    onPress={() => setShowSettings(true)}
                  />
                </>
              ) : (
                <>
                  <AppButton
                    variant="ghost"
                    size="icon"
                    icon={<Share2 size={20} color={colors.text} />}
                    onPress={handleShareProfile}
                  />
                  <AppButton
                    variant="ghost"
                    size="icon"
                    icon={<MessageCircle size={20} color={colors.text} />}
                    onPress={() =>
                      showAppNotice(
                        'Direct messages',
                        `You can message ${profile.username} from their public profile view.`,
                      )
                    }
                  />
                </>
              )}
            </View>
          }
        />

        <View style={styles.profileBody}>
          <View style={styles.profileHero}>
            <Avatar uri={profile.avatar} label={profile.username} size={86} borderColor={colors.primary} />
            <View style={styles.profileStats}>
              <Counter value={profile.posts} label="posts" />
              <Counter value={profile.followers} label="followers" />
              <Counter value={profile.following} label="following" />
            </View>
          </View>

          <View style={styles.profileMeta}>
            <Text style={styles.profileName}>{profile.username}</Text>
            <Text style={styles.profileBio}>{profile.bio}</Text>
          </View>

          <EducationCareerStrip
            education={profile.education}
            occupation={profile.occupation}
          />

          <View style={styles.profileActions}>
            {isOwnProfile ? (
              <>
                <AppButton
                  label="Edit Profile"
                  variant="outline"
                  fullWidth
                  style={{ flex: 1 }}
                  onPress={onEditProfile}
                />
                <AppButton
                  label="Share Profile"
                  variant="outline"
                  fullWidth
                  style={{ flex: 1 }}
                  onPress={handleShareProfile}
                />
              </>
            ) : (
              <>
                <AppButton
                  label="Follow"
                  fullWidth
                  style={{ flex: 1 }}
                  onPress={() =>
                    showAppNotice(
                      'Follow this profile',
                      `You can follow ${profile.username} from their public profile view.`,
                    )
                  }
                />
                <AppButton
                  label="Message"
                  variant="outline"
                  fullWidth
                  style={{ flex: 1 }}
                  onPress={() =>
                    showAppNotice(
                      'Open messages',
                      `Start a conversation with ${profile.username} from their public profile page.`,
                    )
                  }
                />
              </>
            )}
          </View>

          <WalkingStatsProfile
            lifetimeDistance={walkStats.lifetimeKm}
            petName="Max & Luna"
            summaryStats={{
              totalWalks: walkStats.totalWalks,
              weekKm: walkStats.weekKm,
              growthPercent: walkStats.growthPercent,
            }}
          />

          <View style={styles.petsSection}>
            <View style={styles.petsTitleRow}>
              <Dog size={20} color={colors.primary} />
              <Text style={styles.sectionTitle}>My Pets</Text>
            </View>
            <View style={styles.petGrid}>
              {profile.pets.map((pet) => (
                <PetCard key={pet.id} pet={pet} />
              ))}
            </View>
          </View>
        </View>

        <View style={styles.profileTabArea}>
          <SegmentedTabs
            value={activeTab}
            onChange={setActiveTab}
            options={[
              {
                value: 'posts',
                label: 'Posts',
                icon: <Grid3x3 size={16} color={activeTab === 'posts' ? colors.primary : colors.textMuted} />,
              },
              {
                value: 'saved',
                label: 'Wishlist',
                icon: <Bookmark size={16} color={activeTab === 'saved' ? colors.primary : colors.textMuted} />,
              },
            ]}
          />

          {activeTab === 'posts' ? (
            <ProfileGrid
              posts={posts}
              isLoading={isLoadingPosts}
              emptyMessage="Share your first Pawchio post to fill this grid."
              canDeletePosts={isOwnProfile}
              onDeletePost={onDeletePost}
            />
          ) : (
            <ProfileGrid
              posts={savedPosts}
              isLoading={isLoadingPosts}
              emptyMessage="No wishlist items yet"
              emptyIcon={<Bookmark size={42} color={colors.gray300} />}
            />
          )}
        </View>

        {isOwnProfile ? (
          <View style={styles.accountFooter}>
            <AppButton
              label="Delete account"
              variant="outline"
              fullWidth
              style={styles.deleteAccountButton}
              textStyle={styles.deleteAccountButtonLabel}
              onPress={() => {
                if (!isSupabaseConfigured) {
                  showAppNotice(
                    'Supabase is not configured',
                    'Add your Supabase URL and anon key, then restart the app, to use account deletion.',
                  );
                  return;
                }
                setShowDeleteAccountConfirm(true);
              }}
            />
          </View>
        ) : null}
      </ScreenScrollView>

      <AppModal
        visible={showSettings}
        onClose={() => setShowSettings(false)}
        presentation="center"
      >
        <Text style={styles.dialogTitle}>Profile Settings</Text>
        <Text style={styles.dialogSubtitle}>
          Adjust the essentials for how Pawchio surfaces your profile and reminders.
        </Text>
        <View style={styles.dialogStack}>
          <ToggleRow
            title="Public profile"
            description={publicProfile ? 'Anyone on Pawchio can discover you.' : 'Only approved connections can discover you.'}
            value={publicProfile}
            onValueChange={setPublicProfile}
          />
          <ToggleRow
            title="Walk reminders"
            description={walkReminders ? 'You will keep getting daily walk nudges.' : 'Daily walk nudges are paused.'}
            value={walkReminders}
            onValueChange={setWalkReminders}
          />
          <ToggleRow
            title="Nearby place alerts"
            description={nearbyAlerts ? 'Nearby pet-friendly place alerts are on.' : 'Nearby place alerts are off.'}
            value={nearbyAlerts}
            onValueChange={setNearbyAlerts}
          />
          <AppButton
            label="Copy Profile Link"
            variant="outline"
            fullWidth
            onPress={async () => {
              await copyTextToClipboard(
                `https://pawchio.app/${profile.username}`,
                'Profile link copied',
              );
              setShowSettings(false);
            }}
          />
        </View>
      </AppModal>

      <AppModal
        visible={showDeleteAccountConfirm}
        onClose={() => {
          if (!isDeletingAccount) {
            setShowDeleteAccountConfirm(false);
          }
        }}
        presentation="center"
      >
        <Text style={styles.dialogTitle}>Delete your account?</Text>
        <Text style={styles.dialogSubtitle}>
          Your Pawchio profile will be deactivated. We keep your row for safety, but mark it as deleted—you will not be able to sign in with this account again from the app.
        </Text>
        <View style={styles.dialogButtonRow}>
          <AppButton
            label="Cancel"
            variant="outline"
            fullWidth
            style={{ flex: 1 }}
            disabled={isDeletingAccount}
            onPress={() => setShowDeleteAccountConfirm(false)}
          />
          <AppButton
            label="Delete"
            variant="danger"
            fullWidth
            style={{ flex: 1 }}
            loading={isDeletingAccount}
            disabled={isDeletingAccount}
            icon={!isDeletingAccount ? <Trash2 size={16} color={colors.white} /> : undefined}
            onPress={async () => {
              setIsDeletingAccount(true);
              const result = await softDeleteUserAccountInSupabase(authUserId);
              setIsDeletingAccount(false);
              if (!result.ok) {
                showAppNotice('Could not delete account', result.message);
                return;
              }
              setShowDeleteAccountConfirm(false);
              setShowSettings(false);
              if (isSupabaseConfigured) {
                try {
                  await signOutSupabaseLocally();
                } catch {
                  // Clear the local app shell even if sign-out storage fails.
                }
              }
              onLogout?.();
            }}
          />
        </View>
      </AppModal>

      <AppModal
        visible={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        presentation="center"
      >
        <Text style={styles.dialogTitle}>Log out of Pawchio?</Text>
        <Text style={styles.dialogSubtitle}>
          You will leave your profile session and return to the login flow.
        </Text>
        <View style={styles.dialogButtonRow}>
          <AppButton
            label="Stay Logged In"
            variant="outline"
            fullWidth
            style={{ flex: 1 }}
            onPress={() => setShowLogoutConfirm(false)}
          />
          <AppButton
            label="Log Out"
            variant="danger"
            fullWidth
            style={{ flex: 1 }}
            onPress={async () => {
              setShowLogoutConfirm(false);
              setShowSettings(false);
              if (isSupabaseConfigured) {
                try {
                  await signOutSupabaseLocally();
                } catch {
                  // Clear the local app shell even if sign-out storage fails.
                }
              }
              onLogout?.();
            }}
          />
        </View>
      </AppModal>
    </>
  );
}

export function ViewOtherProfile({
  profile,
  userPosts,
  isLoadingPosts = false,
  onBack,
  isFollowing = false,
  authUserId,
  onBlockAndReportUser,
  onFlagUser,
}: {
  profile: UserProfile;
  userPosts: Post[];
  isLoadingPosts?: boolean;
  onBack?: () => void;
  isFollowing?: boolean;
  authUserId?: string | null;
  onBlockAndReportUser?: (username: string) => void | Promise<void>;
  onFlagUser?: (username: string, notes: string) => void | Promise<void>;
}) {
  const [activeTab, setActiveTab] = useState<'posts' | 'tagged'>('posts');
  const [following, setFollowing] = useState(isFollowing);
  const [tableStats, setTableStats] = useState({
    posts: profile.posts,
    followers: profile.followers,
    following: profile.following,
  });
  const [isStatsLoading, setIsStatsLoading] = useState(isSupabaseConfigured);
  const [viewerLifetimeDistanceKm, setViewerLifetimeDistanceKm] = useState(0);
  const [message, setMessage] = useState('');
  const [showMessageComposer, setShowMessageComposer] = useState(false);
  const [showFlagProfileModal, setShowFlagProfileModal] = useState(false);
  const [flagProfileNotes, setFlagProfileNotes] = useState('');
  const [flagProfileBusy, setFlagProfileBusy] = useState(false);

  useEffect(() => {
    setTableStats({
      posts: profile.posts,
      followers: profile.followers,
      following: profile.following,
    });
  }, [profile.posts, profile.followers, profile.following, profile.username]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setIsStatsLoading(false);
      return;
    }
    let cancelled = false;
    setIsStatsLoading(true);
    void (async () => {
      try {
        const result = await fetchUserStatsByUsername(profile.username);
        if (cancelled || !result.ok) {
          return;
        }
        setTableStats(result.stats);
      } finally {
        if (!cancelled) {
          setIsStatsLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profile.username]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const history = await loadWalkHistory({ authUserId });
      if (cancelled) return;
      const lifetimeMeters = history.reduce((sum, entry) => sum + entry.distanceMeters, 0);
      setViewerLifetimeDistanceKm(Math.round((lifetimeMeters / 1000) * 10) / 10);
    })();

    return () => {
      cancelled = true;
    };
  }, [authUserId]);

  const handleToggleFollow = () => {
    setFollowing((current) => {
      const nextValue = !current;
      setTableStats((s) => ({
        ...s,
        followers: s.followers + (nextValue ? 1 : -1),
      }));
      return nextValue;
    });
  };

  const handleShareProfile = async () => {
    await shareContent({
      title: `${profile.username} on Pawchio`,
      message: `Take a look at ${profile.username}'s Pawchio profile, dogs, and recent moments.`,
      fallbackTitle: 'Profile copied instead',
    });
  };

  const handleSendMessage = () => {
    const check = validateUserGeneratedText(message, 'profile_message');
    if (!check.ok) {
      showAppNotice('Cannot send', check.message);
      return;
    }

    setMessage('');
    setShowMessageComposer(false);
    showAppNotice(
      'Message ready',
      'Use the Chat tab to send direct messages to buddies you have matched with.',
    );
  };

  return (
    <>
      <ScreenScrollView backgroundColor={colors.surface}>
        <AppHeader
          left={
            onBack ? (
              <AppButton
                variant="ghost"
                size="icon"
                icon={<ArrowLeft size={20} color={colors.text} />}
                onPress={onBack}
              />
            ) : null
          }
          title={profile.username}
          right={
            <View style={styles.topBarActions}>
              <AppButton
                variant="ghost"
                size="icon"
                icon={<Share2 size={20} color={colors.text} />}
                onPress={handleShareProfile}
              />
              <AppButton
                variant="ghost"
                size="icon"
                icon={<MessageCircle size={20} color={colors.text} />}
                onPress={() => setShowMessageComposer(true)}
              />
            </View>
          }
        />

        <View style={styles.profileBody}>
          <View style={styles.profileHero}>
            <Avatar uri={profile.avatar} label={profile.username} size={86} borderColor={colors.primary} />
            <View style={styles.profileStats}>
              <Counter value={isStatsLoading ? '...' : tableStats.posts} label="posts" />
              <Counter value={isStatsLoading ? '...' : tableStats.followers} label="followers" />
              <Counter value={isStatsLoading ? '...' : tableStats.following} label="following" />
            </View>
          </View>

          <View style={styles.profileMeta}>
            <Text style={styles.profileName}>{profile.username}</Text>
            <Text style={styles.profileBio}>{profile.bio}</Text>
          </View>

          <EducationCareerStrip
            education={profile.education}
            occupation={profile.occupation}
          />

          <View style={styles.profileActions}>
            <AppButton
              label={following ? 'Following' : 'Follow'}
              variant={following ? 'secondary' : 'primary'}
              fullWidth
              style={{ flex: 1 }}
              onPress={handleToggleFollow}
            />
            <AppButton
              label="Message"
              variant="outline"
              fullWidth
              style={{ flex: 1 }}
              onPress={() => setShowMessageComposer(true)}
            />
          </View>

          {onBlockAndReportUser || onFlagUser ? (
            <Card style={styles.safetyCard}>
              <Text style={styles.safetyCardTitle}>Safety</Text>
              <Text style={styles.safetyCardBody}>
                Flag abusive profiles or block someone to remove them from your feed and chats. Blocks
                notify Pawchio for review.
              </Text>
              <View style={styles.safetyCardActions}>
                {onFlagUser ? (
                  <AppButton
                    label="Flag profile"
                    variant="outline"
                    fullWidth
                    onPress={() => {
                      setFlagProfileNotes('');
                      setShowFlagProfileModal(true);
                    }}
                  />
                ) : null}
                {onBlockAndReportUser ? (
                  <AppButton
                    label="Block user"
                    variant="danger"
                    fullWidth
                    onPress={() => void onBlockAndReportUser(profile.username)}
                  />
                ) : null}
              </View>
            </Card>
          ) : null}

          <WalkingStatsProfile lifetimeDistance={viewerLifetimeDistanceKm} petName="Buddy" />

          <View style={styles.petsSection}>
            <View style={styles.petsTitleRow}>
              <Dog size={20} color={colors.primary} />
              <Text style={styles.sectionTitle}>Their Pets</Text>
            </View>
            <View style={styles.petGrid}>
              {profile.pets.map((pet) => (
                <PetCard key={pet.id} pet={pet} />
              ))}
            </View>
          </View>
        </View>

        <View style={styles.profileTabArea}>
          <SegmentedTabs
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { value: 'posts', label: 'Posts' },
              { value: 'tagged', label: 'Tagged' },
            ]}
          />
          {activeTab === 'posts' ? (
            <ProfileGrid
              posts={userPosts}
              isLoading={isLoadingPosts}
              emptyMessage="No public posts yet."
            />
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateText}>No tagged posts yet</Text>
            </View>
          )}
        </View>
      </ScreenScrollView>

      <AppModal
        visible={showFlagProfileModal}
        onClose={() => {
          if (!flagProfileBusy) {
            setShowFlagProfileModal(false);
            setFlagProfileNotes('');
          }
        }}
        presentation="center"
      >
        <Text style={styles.dialogTitle}>Flag profile</Text>
        <Text style={styles.dialogSubtitle}>
          Optional details help moderators review within 24 hours.
        </Text>
        <InputField
          value={flagProfileNotes}
          onChangeText={setFlagProfileNotes}
          placeholder="What should we review?"
          multiline
          numberOfLines={3}
        />
        <View style={styles.dialogButtonRow}>
          <AppButton
            label="Cancel"
            variant="outline"
            fullWidth
            style={{ flex: 1 }}
            disabled={flagProfileBusy}
            onPress={() => {
              setShowFlagProfileModal(false);
              setFlagProfileNotes('');
            }}
          />
          <AppButton
            label={flagProfileBusy ? 'Sending…' : 'Submit report'}
            fullWidth
            style={{ flex: 1 }}
            disabled={flagProfileBusy || !onFlagUser}
            onPress={() => {
              if (!onFlagUser) {
                return;
              }
              void (async () => {
                setFlagProfileBusy(true);
                try {
                  await onFlagUser(profile.username, flagProfileNotes);
                  setShowFlagProfileModal(false);
                  setFlagProfileNotes('');
                } finally {
                  setFlagProfileBusy(false);
                }
              })();
            }}
          />
        </View>
      </AppModal>

      <AppModal
        visible={showMessageComposer}
        onClose={() => setShowMessageComposer(false)}
        presentation="center"
      >
        <Text style={styles.dialogTitle}>Message {profile.username}</Text>
        <Text style={styles.dialogSubtitle}>
          Start the conversation about dog walks, playdates, or local spots.
        </Text>
        <ProfileTextArea label="Message" value={message} onChange={setMessage} />
        <View style={styles.dialogButtonRow}>
          <AppButton
            label="Close"
            variant="outline"
            fullWidth
            style={{ flex: 1 }}
            onPress={() => setShowMessageComposer(false)}
          />
          <AppButton
            label="Send"
            fullWidth
            style={{ flex: 1 }}
            onPress={handleSendMessage}
          />
        </View>
      </AppModal>
    </>
  );
}

export function EditProfile({
  profile,
  onBack,
  onSave,
  authUserId,
}: {
  profile: UserProfile;
  onBack: () => void;
  onSave: (profile: UserProfile) => void;
  authUserId?: string | null;
}) {
  const [formData, setFormData] = useState<UserProfile>(profile);
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const [petPhotoTargetId, setPetPhotoTargetId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    if (isSupabaseConfigured) {
      setIsSaving(true);
      const result = await persistUserProfileToSupabase(formData, authUserId);
      setIsSaving(false);
      if (!result.ok) {
        showAppNotice('Could not save profile', result.message);
        return;
      }
      onSave(result.profile);
      onBack();
      return;
    }
    onSave(formData);
    onBack();
  };

  const photoOptions = useMemo(
    () => uniqueImageUris([formData.avatar, ...formData.pets.map((pet) => pet.image)]),
    [formData.avatar, formData.pets],
  );

  const petPhotoTarget = useMemo(
    () => formData.pets.find((pet) => pet.id === petPhotoTargetId) ?? null,
    [formData.pets, petPhotoTargetId],
  );

  const pickImageFromDevice = async () => {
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
  };

  const handlePickProfilePhotoFromDevice = async () => {
    const nextImage = await pickImageFromDevice();
    if (!nextImage) return;
    setFormData((current) => ({ ...current, avatar: nextImage }));
    setShowAvatarPicker(false);
  };

  const handlePickPetPhotoFromDevice = async () => {
    if (!petPhotoTargetId) return;

    const nextImage = await pickImageFromDevice();
    if (!nextImage) return;

    setFormData((current) => ({
      ...current,
      pets: current.pets.map((pet) =>
        pet.id === petPhotoTargetId ? { ...pet, image: nextImage } : pet,
      ),
    }));
    setPetPhotoTargetId(null);
  };

  const updatePet = (index: number, patch: Partial<Pet>) => {
    setFormData((current) => {
      const nextPets = [...current.pets];
      nextPets[index] = { ...nextPets[index], ...patch };
      return { ...current, pets: nextPets };
    });
  };

  const addPet = () => {
    setFormData((current) => ({
      ...current,
      pets: [
        ...current.pets,
        {
          id: `${Date.now()}`,
          name: '',
          breed: '',
          age: '',
          image: '',
          bio: '',
        },
      ],
    }));
  };

  const removePet = (petId: string) => {
    if (petPhotoTargetId === petId) {
      setPetPhotoTargetId(null);
    }
    setFormData((current) => ({
      ...current,
      pets: current.pets.filter((pet) => pet.id !== petId),
    }));
  };

  return (
    <>
      <ScreenScrollView backgroundColor={colors.surface}>
      <AppHeader
        left={
          <AppButton
            variant="ghost"
            size="icon"
            icon={<ArrowLeft size={22} color={colors.text} />}
            onPress={onBack}
          />
        }
        title="Edit Profile"
        right={
          <AppButton
            label={isSaving ? 'Saving…' : 'Save'}
            size="sm"
            disabled={isSaving}
            onPress={() => void handleSave()}
          />
        }
      />

      <View style={styles.editBody}>
        <View style={styles.photoEditor}>
          <Pressable onPress={() => setShowAvatarPicker(true)} style={styles.photoEditorWrap}>
            <Avatar uri={formData.avatar} label={formData.username} size={96} borderColor={colors.primary} />
            <View style={styles.cameraButton}>
              <Camera size={16} color={colors.white} />
            </View>
          </Pressable>
          <Pressable onPress={() => setShowAvatarPicker(true)}>
            <Text style={styles.changePhotoText}>Change Profile Photo</Text>
          </Pressable>
        </View>

        <Card style={styles.formCard}>
          <ProfileInput label="Username" value={formData.username} onChange={(value) => setFormData({ ...formData, username: value })} />
          <ProfileTextArea label="Bio" value={formData.bio} onChange={(value) => setFormData({ ...formData, bio: value })} />
        </Card>

        <View style={styles.formSection}>
          <Text style={styles.formSectionTitle}>Education</Text>
          <Card style={styles.formCard}>
            <ProfileInput
              label="Degree"
              value={formData.education?.degree || ''}
              onChange={(value) =>
                setFormData({
                  ...formData,
                  education: { ...(formData.education || { degree: '', school: '', year: '' }), degree: value },
                })
              }
            />
            <ProfileInput
              label="School"
              value={formData.education?.school || ''}
              onChange={(value) =>
                setFormData({
                  ...formData,
                  education: { ...(formData.education || { degree: '', school: '', year: '' }), school: value },
                })
              }
            />
            <ProfileInput
              label="Graduation Year"
              value={formData.education?.year || ''}
              onChange={(value) =>
                setFormData({
                  ...formData,
                  education: { ...(formData.education || { degree: '', school: '', year: '' }), year: value },
                })
              }
            />
          </Card>
        </View>

        <View style={styles.formSection}>
          <Text style={styles.formSectionTitle}>Professional Experience</Text>
          <Card style={styles.formCard}>
            <ProfileInput
              label="Job Title"
              value={formData.occupation?.title || ''}
              onChange={(value) =>
                setFormData({
                  ...formData,
                  occupation: { ...(formData.occupation || { title: '', company: '' }), title: value },
                })
              }
            />
            <ProfileInput
              label="Company"
              value={formData.occupation?.company || ''}
              onChange={(value) =>
                setFormData({
                  ...formData,
                  occupation: { ...(formData.occupation || { title: '', company: '' }), company: value },
                })
              }
            />
          </Card>
        </View>

        <View style={styles.formSection}>
          <View style={styles.formSectionHeader}>
            <Text style={styles.formSectionTitle}>My Pets</Text>
            <AppButton
              label="Add Pet"
              size="sm"
              variant="outline"
              icon={<Plus size={16} color={colors.primary} />}
              onPress={addPet}
            />
          </View>

          <View style={{ gap: spacing.md }}>
            {formData.pets.map((pet, index) => (
              <Card key={pet.id} style={styles.petEditorCard}>
                <View style={styles.petEditorRow}>
                  <View style={styles.petEditorImageWrap}>
                    <Pressable
                      onPress={() => setPetPhotoTargetId(pet.id)}
                      style={styles.petPhotoButton}
                    >
                      {pet.image.trim() ? (
                        <Image source={{ uri: pet.image }} style={styles.petEditorImage} resizeMode="cover" />
                      ) : (
                        <View style={[styles.petEditorImage, styles.petEditorImagePlaceholder]}>
                          <Dog size={22} color={colors.textSoft} />
                        </View>
                      )}
                      <View style={styles.petCameraButton}>
                        <Camera size={14} color={colors.white} />
                      </View>
                    </Pressable>
                    <Pressable onPress={() => removePet(pet.id)} style={styles.petDeleteButton}>
                      <Text style={styles.petDeleteText}>×</Text>
                    </Pressable>
                  </View>

                  <View style={styles.petEditorFields}>
                    <ProfileInput
                      compact
                      label="Pet Name"
                      value={pet.name}
                      onChange={(value) => updatePet(index, { name: value })}
                    />
                    <ProfileInput
                      compact
                      label="Breed"
                      value={pet.breed}
                      onChange={(value) => updatePet(index, { breed: value })}
                    />
                    <ProfileInput
                      compact
                      label="Age"
                      value={pet.age}
                      onChange={(value) => updatePet(index, { age: value })}
                    />
                  </View>
                </View>
                <ProfileTextArea
                  label="About your pet"
                  compact
                  value={pet.bio}
                  onChange={(value) => updatePet(index, { bio: value })}
                />
              </Card>
            ))}
          </View>
        </View>
      </View>
      </ScreenScrollView>

      <AppModal
        visible={showAvatarPicker}
        onClose={() => setShowAvatarPicker(false)}
        presentation="center"
      >
        <Text style={styles.dialogTitle}>Choose a profile photo</Text>
        <Text style={styles.dialogSubtitle}>
          Upload from your device or pick one of your current Pawchio images.
        </Text>
        <AppButton
          label="Upload from device"
          variant="outline"
          fullWidth
          onPress={() => void handlePickProfilePhotoFromDevice()}
        />
        <ScrollView
          style={{ maxHeight: 360 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.galleryGrid}
        >
          {photoOptions.length ? (
            photoOptions.map((image) => (
              <Pressable
                key={image}
                onPress={() => {
                  setFormData((current) => ({ ...current, avatar: image }));
                  setShowAvatarPicker(false);
                }}
                style={styles.galleryTile}
              >
                <Image source={{ uri: image }} style={styles.galleryImage} resizeMode="cover" />
              </Pressable>
            ))
          ) : (
            <View style={styles.galleryEmptyState}>
              <Text style={styles.galleryEmptyText}>
                Upload a photo from your device to start building your profile gallery.
              </Text>
            </View>
          )}
        </ScrollView>
      </AppModal>

      <AppModal
        visible={!!petPhotoTargetId}
        onClose={() => setPetPhotoTargetId(null)}
        presentation="center"
      >
        <Text style={styles.dialogTitle}>
          {petPhotoTarget?.name.trim()
            ? `Choose a photo for ${petPhotoTarget.name}`
            : 'Choose a pet photo'}
        </Text>
        <Text style={styles.dialogSubtitle}>
          Upload from your device or pick one of your current Pawchio images.
        </Text>
        <AppButton
          label="Upload from device"
          variant="outline"
          fullWidth
          onPress={() => void handlePickPetPhotoFromDevice()}
        />
        <ScrollView
          style={{ maxHeight: 360 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.galleryGrid}
        >
          {photoOptions.length ? (
            photoOptions.map((image) => (
              <Pressable
                key={`${petPhotoTargetId ?? 'pet'}-${image}`}
                onPress={() => {
                  if (!petPhotoTargetId) return;
                  setFormData((current) => ({
                    ...current,
                    pets: current.pets.map((pet) =>
                      pet.id === petPhotoTargetId ? { ...pet, image } : pet,
                    ),
                  }));
                  setPetPhotoTargetId(null);
                }}
                style={styles.galleryTile}
              >
                <Image source={{ uri: image }} style={styles.galleryImage} resizeMode="cover" />
              </Pressable>
            ))
          ) : (
            <View style={styles.galleryEmptyState}>
              <Text style={styles.galleryEmptyText}>
                Upload a pet photo from your device to start filling this gallery.
              </Text>
            </View>
          )}
        </ScrollView>
      </AppModal>
    </>
  );
}

export function EducationCareerStrip({
  education,
  occupation,
}: Pick<UserProfile, 'education' | 'occupation'>) {
  if (!education && !occupation) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.eduScroll}
    >
      {education ? (
        <Card style={styles.eduCard}>
          <View style={styles.eduIconWrap}>
            <Trophy size={14} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.eduMetaRow}>
              <Text style={styles.eduTitle}>{education.degree}</Text>
              {education.year ? (
                <Text style={styles.eduYear}>'{education.year.slice(-2)}</Text>
              ) : null}
            </View>
            <Text style={styles.eduSubtitle}>{education.school}</Text>
          </View>
        </Card>
      ) : null}

      {occupation ? (
        <Card style={styles.eduCard}>
          <View style={styles.eduIconWrap}>
            <TrendingUp size={14} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.eduTitle}>{occupation.title}</Text>
            <Text style={styles.eduSubtitle}>{occupation.company}</Text>
          </View>
        </Card>
      ) : null}
    </ScrollView>
  );
}

export function WalkingStatsProfile({
  lifetimeDistance,
  petName = 'your pet',
  summaryStats,
}: {
  lifetimeDistance: number;
  petName?: string;
  summaryStats?: {
    totalWalks: number;
    weekKm: number;
    growthPercent: number;
  };
}) {
  const computedBadgeProgress = useMemo(
    () => badgeProgress.map((badge) => ({ ...badge, unlocked: lifetimeDistance >= badge.distance })),
    [lifetimeDistance],
  );
  const nextBadge = computedBadgeProgress.find((badge) => !badge.unlocked);
  const unlockedCount = computedBadgeProgress.filter((badge) => badge.unlocked).length;

  const totalWalksText =
    summaryStats && summaryStats.totalWalks > 0
      ? String(summaryStats.totalWalks)
      : '0';
  const weekKmText =
    summaryStats && summaryStats.weekKm > 0
      ? summaryStats.weekKm.toFixed(1)
      : '0.0';
  const growthText =
    summaryStats && summaryStats.growthPercent !== 0
      ? `${Math.round(summaryStats.growthPercent)}%`
      : '0%';

  return (
    <View style={{ gap: spacing.md }}>
      <Card style={styles.walkingHeroCard}>
        <View style={styles.walkingHeroAccentTop} />
        <View style={styles.walkingHeroAccentBottom} />

        <View style={styles.walkingHeroHeader}>
          <View style={styles.walkingHeroIcon}>
            <Dog size={16} color={colors.white} />
          </View>
          <Text style={styles.walkingHeroTitle}>Walking Statistics</Text>
        </View>

        <View style={styles.walkingHeroMetric}>
          <View style={styles.walkingHeroMetricRow}>
            <Text style={styles.walkingHeroValue}>{lifetimeDistance}</Text>
            <Text style={styles.walkingHeroUnit}>km</Text>
          </View>
          <Text style={styles.walkingHeroSubtitle}>walked with {petName}</Text>
        </View>

        <View style={styles.walkingHeroStats}>
          <MiniCounter value={totalWalksText} label="Total Walks" />
          <MiniCounter value={weekKmText} label="This Week" />
          <MiniCounter
            value={growthText}
            label="Growth"
            icon={<TrendingUp size={12} color={colors.white} />}
          />
        </View>
      </Card>

      <Card style={styles.achievementCard}>
        <View style={styles.achievementHeader}>
          <View style={styles.achievementTitleRow}>
            <Trophy size={18} color={colors.primary} />
            <Text style={styles.sectionTitle}>Walking Achievements</Text>
          </View>
          <Badge label={`${unlockedCount}/${computedBadgeProgress.length}`} variant="primary" />
        </View>

        <View style={styles.badgeGrid}>
          {computedBadgeProgress.map((badge) => (
            <View
              key={badge.id}
              style={[
                styles.badgeTile,
                badge.unlocked ? styles.badgeTileActive : styles.badgeTileLocked,
              ]}
            >
              <Text style={[styles.badgeEmoji, !badge.unlocked && { opacity: 0.45 }]}>
                {badge.icon}
              </Text>
              <Text style={[styles.badgeName, !badge.unlocked && { color: colors.textSoft }]}>
                {badge.name}
              </Text>
              {badge.unlocked ? (
                <Badge label="Unlocked" variant="primary" style={{ marginTop: 6 }} />
              ) : null}
            </View>
          ))}
        </View>

        {nextBadge ? (
          <View style={styles.nextGoalCard}>
            <Text style={styles.nextGoalEmoji}>{nextBadge.icon}</Text>
            <View style={{ flex: 1 }}>
              <View style={styles.nextGoalHeader}>
                <Text style={styles.nextGoalTitle}>Next: {nextBadge.name}</Text>
                <Target size={16} color={colors.warning} />
              </View>
              <View style={styles.nextGoalProgressMeta}>
                <Text style={styles.nextGoalProgressText}>Progress</Text>
                <Text style={styles.nextGoalProgressValue}>
                  {lifetimeDistance}/{nextBadge.distance} km
                </Text>
              </View>
              <ProgressBar
                progress={(lifetimeDistance / nextBadge.distance) * 100}
                color={colors.warning}
                backgroundColor="#FDE68A"
              />
            </View>
          </View>
        ) : null}
      </Card>
    </View>
  );
}

export function ProfileGrid({
  posts,
  isLoading = false,
  emptyMessage = 'No posts yet',
  emptyIcon,
  canDeletePosts = false,
  onDeletePost,
}: {
  posts: Post[];
  isLoading?: boolean;
  emptyMessage?: string;
  emptyIcon?: React.ReactNode;
  canDeletePosts?: boolean;
  onDeletePost?: (post: Post) => Promise<boolean> | boolean;
}) {
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeletingPost, setIsDeletingPost] = useState(false);

  useEffect(() => {
    if (selectedPost && !posts.some((post) => post.id === selectedPost.id)) {
      setSelectedPost(null);
      setShowDeleteConfirm(false);
      setIsDeletingPost(false);
    }
  }, [posts, selectedPost]);

  const handleDeleteSelectedPost = async () => {
    if (!selectedPost || !onDeletePost || isDeletingPost) {
      return;
    }

    setIsDeletingPost(true);
    try {
      const deleted = await onDeletePost(selectedPost);
      if (deleted) {
        setSelectedPost(null);
        setShowDeleteConfirm(false);
      }
    } finally {
      setIsDeletingPost(false);
    }
  };

  if (isLoading) {
    return (
      <LoadingStateCard
        title="Loading posts"
        message="Fetching posts from Supabase."
        style={styles.profileGridLoadingCard}
      />
    );
  }

  if (!posts.length) {
    return (
      <View style={styles.emptyState}>
        {emptyIcon ?? <Grid3x3 size={42} color={colors.gray300} />}
        <Text style={styles.emptyStateText}>{emptyMessage}</Text>
      </View>
    );
  }

  return (
    <>
      <View style={styles.profileGrid}>
        {posts.map((post) => (
          <Pressable
            key={post.id}
            style={styles.profileGridItem}
            onPress={() => setSelectedPost(post)}
          >
            {post.image.trim() ? (
              <Image source={{ uri: post.image }} style={styles.profileGridImage} resizeMode="cover" />
            ) : (
              <View style={[styles.profileGridImage, styles.profileGridPlaceholder]}>
                <Dog size={22} color={colors.textSoft} />
              </View>
            )}
          </Pressable>
        ))}
      </View>

      <AppModal
        visible={!!selectedPost}
        onClose={() => {
          setSelectedPost(null);
          setShowDeleteConfirm(false);
        }}
        presentation="center"
      >
        {selectedPost ? (
          <View style={{ gap: spacing.md }}>
            {selectedPost.image.trim() ? (
              <Image
                source={{ uri: selectedPost.image }}
                style={styles.selectedPostImage}
                resizeMode="cover"
              />
            ) : (
              <View style={[styles.selectedPostImage, styles.selectedPostImagePlaceholder]}>
                <Dog size={30} color={colors.textSoft} />
                <Text style={styles.selectedPostPlaceholderText}>No photo attached</Text>
              </View>
            )}
            <Text style={styles.dialogTitle}>{selectedPost.petName}</Text>
            <Text style={styles.dialogSubtitle}>
              {selectedPost.username}: {selectedPost.caption}
            </Text>
            {showDeleteConfirm && canDeletePosts && onDeletePost ? (
              <View style={styles.dialogStack}>
                <Text style={styles.dialogTitle}>Delete this post?</Text>
                <Text style={styles.dialogSubtitle}>
                  This will remove the post from your profile and feed. You can't undo this.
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
                    onPress={() => void handleDeleteSelectedPost()}
                  />
                </View>
              </View>
            ) : (
              <View style={styles.dialogStack}>
                <View style={styles.dialogButtonRow}>
                  <AppButton
                    label="Copy Caption"
                    variant="outline"
                    fullWidth
                    style={{ flex: 1 }}
                    onPress={() => copyTextToClipboard(selectedPost.caption, 'Caption copied')}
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
                {canDeletePosts && onDeletePost ? (
                  <AppButton
                    label="Delete Post"
                    variant="danger"
                    fullWidth
                    icon={<Trash2 size={16} color={colors.white} />}
                    onPress={() => setShowDeleteConfirm(true)}
                  />
                ) : null}
              </View>
            )}
          </View>
        ) : null}
      </AppModal>
    </>
  );
}

function PetCard({ pet }: { pet: Pet }) {
  const petName = pet.name.trim() || 'Unnamed pet';
  const petBreed = pet.breed.trim() || 'Breed not added';
  const petAge = pet.age.trim();
  const petBio = pet.bio.trim() || 'No pet bio yet.';

  return (
    <Card style={styles.petCard}>
      {pet.image.trim() ? (
        <Image source={{ uri: pet.image }} style={styles.petImage} resizeMode="cover" />
      ) : (
        <View style={[styles.petImage, styles.petImagePlaceholder]}>
          <Dog size={28} color={colors.textSoft} />
        </View>
      )}
      <View style={styles.petBody}>
        <View style={styles.petHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.petName}>{petName}</Text>
            <Text style={styles.petBreed}>{petBreed}</Text>
          </View>
          {petAge ? <Badge label={petAge} variant="primary" /> : null}
        </View>
        <Text style={styles.petBio} numberOfLines={2}>
          {petBio}
        </Text>
      </View>
    </Card>
  );
}

function Counter({ value, label }: { value: string | number; label: string }) {
  return (
    <View style={styles.counter}>
      <Text style={styles.counterValue}>{value}</Text>
      <Text style={styles.counterLabel}>{label}</Text>
    </View>
  );
}

function MiniCounter({
  value,
  label,
  icon,
}: {
  value: string;
  label: string;
  icon?: React.ReactNode;
}) {
  return (
    <View style={styles.miniCounter}>
      <View style={styles.miniCounterRow}>
        {icon}
        <Text style={styles.miniCounterValue}>{value}</Text>
      </View>
      <Text style={styles.miniCounterLabel}>{label}</Text>
    </View>
  );
}

function computeProfileWalkStats(history: WalkHistoryEntry[]) {
  if (!history.length) {
    return {
      lifetimeKm: 0,
      totalWalks: 0,
      weekKm: 0,
      growthPercent: 0,
    };
  }

  const now = new Date();
  const DAY_MS = 24 * 60 * 60 * 1000;
  const startOfWeek = startOfLocalWeekMonday(now);
  const startOfPrevWeek = new Date(startOfWeek.getTime() - 7 * DAY_MS);

  let lifetimeMeters = 0;
  let thisWeekMeters = 0;
  let lastWeekMeters = 0;

  for (const entry of history) {
    const endedAtMs = new Date(entry.endedAt).getTime();
    if (Number.isNaN(endedAtMs)) continue;

    lifetimeMeters += entry.distanceMeters;

    if (endedAtMs >= startOfWeek.getTime()) {
      thisWeekMeters += entry.distanceMeters;
    } else if (
      endedAtMs >= startOfPrevWeek.getTime() &&
      endedAtMs < startOfWeek.getTime()
    ) {
      lastWeekMeters += entry.distanceMeters;
    }
  }

  const lifetimeKm = Math.round((lifetimeMeters / 1000) * 10) / 10;
  const weekKm = thisWeekMeters / 1000;
  let growthPercent = 0;
  if (lastWeekMeters > 0) {
    growthPercent = ((thisWeekMeters - lastWeekMeters) / lastWeekMeters) * 100;
  } else if (thisWeekMeters > 0) {
    growthPercent = 100;
  }

  return {
    lifetimeKm,
    totalWalks: history.length,
    weekKm,
    growthPercent,
  };
}

function startOfLocalWeekMonday(date: Date) {
  const d = new Date(date);
  const day = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diff = (day + 6) % 7; // how many days since Monday
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function ProfileInput({
  label,
  value,
  onChange,
  compact = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  compact?: boolean;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.profileFieldLabel, compact && { fontSize: 11 }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={label}
        placeholderTextColor={colors.textSoft}
        style={[styles.profileTextInput, compact && { minHeight: 38 }]}
      />
    </View>
  );
}

function ProfileTextArea({
  label,
  value,
  onChange,
  compact = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  compact?: boolean;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.profileFieldLabel, compact && { fontSize: 11 }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={label}
        placeholderTextColor={colors.textSoft}
        multiline
        textAlignVertical="top"
        style={[styles.profileTextArea, compact && { minHeight: 70 }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topBarTitle: {
    ...typography.h3,
    color: colors.text,
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewProfileTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  profileBody: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  profileHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxl,
  },
  profileStats: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  counter: {
    alignItems: 'center',
  },
  counterValue: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '700',
    color: colors.text,
  },
  counterLabel: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
  },
  profileMeta: {
    gap: 4,
  },
  profileName: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  profileBio: {
    ...typography.body,
    color: colors.gray700,
  },
  profileActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  safetyCard: {
    gap: spacing.sm,
    padding: spacing.lg,
  },
  safetyCardTitle: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  safetyCardBody: {
    ...typography.caption,
    color: colors.gray700,
  },
  safetyCardActions: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  petsSection: {
    gap: spacing.md,
  },
  petsTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.text,
  },
  petGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  petCard: {
    width: '47.8%',
    overflow: 'hidden',
  },
  petImage: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: colors.gray100,
  },
  petImagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surfaceMuted,
  },
  petBody: {
    padding: spacing.md,
    gap: 6,
  },
  petHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  petName: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  petBreed: {
    ...typography.caption,
    color: colors.textMuted,
  },
  petBio: {
    ...typography.caption,
    color: colors.gray600,
  },
  profileTabArea: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  accountFooter: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  deleteAccountButton: {
    borderColor: colors.danger,
    backgroundColor: colors.white,
  },
  deleteAccountButtonLabel: {
    color: colors.danger,
    fontWeight: '600',
  },
  emptyState: {
    paddingVertical: spacing.xxxl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  emptyStateText: {
    ...typography.body,
    color: colors.textMuted,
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
  },
  galleryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  galleryEmptyState: {
    width: '100%',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  galleryEmptyText: {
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
  selectedPostImage: {
    width: '100%',
    height: 240,
    borderRadius: radius.lg,
    backgroundColor: colors.gray100,
  },
  selectedPostImagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceMuted,
  },
  selectedPostPlaceholderText: {
    ...typography.body,
    color: colors.textSoft,
  },
  eduScroll: {
    gap: spacing.md,
  },
  eduCard: {
    minWidth: 278,
    maxWidth: 278,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.secondary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  eduIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eduMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  eduTitle: {
    ...typography.captionStrong,
    color: colors.text,
    flex: 1,
  },
  eduYear: {
    ...typography.caption,
    color: colors.textSoft,
  },
  eduSubtitle: {
    ...typography.caption,
    color: colors.textMuted,
  },
  walkingHeroCard: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
    overflow: 'hidden',
    padding: spacing.lg,
  },
  walkingHeroAccentTop: {
    position: 'absolute',
    top: -24,
    right: -24,
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  walkingHeroAccentBottom: {
    position: 'absolute',
    left: -18,
    bottom: -18,
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  walkingHeroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  walkingHeroIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  walkingHeroTitle: {
    ...typography.bodyStrong,
    color: colors.white,
  },
  walkingHeroMetric: {
    marginBottom: spacing.lg,
  },
  walkingHeroMetricRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  walkingHeroValue: {
    fontSize: 42,
    lineHeight: 46,
    fontWeight: '700',
    color: colors.white,
  },
  walkingHeroUnit: {
    fontSize: 18,
    lineHeight: 24,
    color: 'rgba(255,255,255,0.84)',
    marginBottom: 6,
  },
  walkingHeroSubtitle: {
    ...typography.body,
    color: 'rgba(255,255,255,0.9)',
  },
  walkingHeroStats: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
    paddingTop: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  miniCounter: {
    flex: 1,
    alignItems: 'center',
  },
  miniCounterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  miniCounterValue: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.white,
  },
  miniCounterLabel: {
    fontSize: 10,
    lineHeight: 14,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 2,
  },
  achievementCard: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  achievementHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  achievementTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  badgeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  badgeTile: {
    width: '30.8%',
    minHeight: 112,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeTileActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  badgeTileLocked: {
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
  },
  badgeEmoji: {
    fontSize: 28,
    marginBottom: 6,
  },
  badgeName: {
    ...typography.captionStrong,
    color: colors.text,
    textAlign: 'center',
  },
  nextGoalCard: {
    backgroundColor: colors.warningSoft,
    borderColor: '#FCD34D',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    flexDirection: 'row',
    gap: spacing.md,
  },
  nextGoalEmoji: {
    fontSize: 26,
  },
  nextGoalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  nextGoalTitle: {
    ...typography.captionStrong,
    color: colors.text,
    flex: 1,
  },
  nextGoalProgressMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  nextGoalProgressText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  nextGoalProgressValue: {
    ...typography.captionStrong,
    color: colors.text,
  },
  profileGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: spacing.lg,
  },
  profileGridLoadingCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  profileGridItem: {
    width: '33.3333%',
    aspectRatio: 1,
    padding: 1,
  },
  profileGridImage: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.gray100,
  },
  profileGridPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  editTopBar: {
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  editBody: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  photoEditor: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  photoEditorWrap: {
    position: 'relative',
  },
  cameraButton: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  changePhotoText: {
    ...typography.bodyStrong,
    color: colors.primary,
  },
  formSection: {
    gap: spacing.md,
  },
  formSectionTitle: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  formSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  formCard: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  profileFieldLabel: {
    ...typography.captionStrong,
    color: colors.gray700,
  },
  profileTextInput: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.gray300,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
    ...typography.body,
    color: colors.text,
  },
  profileTextArea: {
    minHeight: 92,
    borderWidth: 1,
    borderColor: colors.gray300,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    ...typography.body,
    color: colors.text,
  },
  petEditorCard: {
    padding: spacing.md,
    gap: spacing.md,
  },
  petEditorRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  petEditorImageWrap: {
    position: 'relative',
  },
  petPhotoButton: {
    position: 'relative',
  },
  petEditorImage: {
    width: 68,
    height: 68,
    borderRadius: radius.md,
    backgroundColor: colors.gray100,
  },
  petEditorImagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderStyle: 'dashed',
    backgroundColor: colors.surfaceMuted,
  },
  petCameraButton: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  petDeleteButton: {
    position: 'absolute',
    right: -6,
    top: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  petDeleteText: {
    color: colors.white,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
  },
  petEditorFields: {
    flex: 1,
    gap: spacing.sm,
  },
});
