import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { fetchUserStatsByUsername, persistUserProfileToSupabase } from '../lib/authProfile';
import { uploadAvatarImageToSupabase, uploadPetImageToSupabase } from '../lib/supabaseStorage';
import { loadWalkHistory } from '../localPersistence';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  useWindowDimensions,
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
import { copyTextToClipboard, shareContent, showAppNotice } from '../actions';
import {
  isSupabaseConfigured,
  signOutSupabaseLocally,
} from '../lib/supabase';
import { badgeProgress } from '../constants/profileBadges';
import { uniqueImageUris } from '../defaults';
import { colors, radius, spacing, typography } from '../theme';
import { EnvironmentStyle, Pet, Post, UserProfile, WalkHistoryEntry } from '../types';
import { ENVIRONMENT_STYLE_OPTIONS } from '../environmentStyles';
import { sanitizeUsernameInput, validateUsername } from '../username';
import {
  AppButton,
  AppModal,
  Avatar,
  Badge,
  Card,
  AppHeader,
  LoadingStateCard,
  ProgressBar,
  SelectField,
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
  environmentStyle,
  onEnvironmentStyleChange,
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
  environmentStyle: EnvironmentStyle;
  onEnvironmentStyleChange: (style: EnvironmentStyle) => void;
  authUserId?: string | null;
}) {
  const { width } = useWindowDimensions();
  const isCompact = width < 360;
  const isNarrow = width < 340;
  const [activeTab, setActiveTab] = useState<'posts' | 'saved'>('posts');
  const [showSettings, setShowSettings] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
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
                    variant="header"
                    size="icon"
                    icon={<LogOut size={20} color={colors.text} />}
                    onPress={() => setShowLogoutConfirm(true)}
                  />
                  <AppButton
                    variant="header"
                    size="icon"
                    icon={<Settings size={20} color={colors.text} />}
                    onPress={() => setShowSettings(true)}
                  />
                </>
              ) : (
                <>
                  <AppButton
                    variant="header"
                    size="icon"
                    icon={<Share2 size={20} color={colors.text} />}
                    onPress={handleShareProfile}
                  />
                  <AppButton
                    variant="header"
                    size="icon"
                    icon={<MessageCircle size={20} color={colors.text} />}
                    onPress={() =>
                      showAppNotice(
                        'Direct messages',
                        `You can message ${profile.username} from their public profile.`,
                      )
                    }
                  />
                </>
              )}
            </View>
          }
        />

        <View style={styles.profileBody}>
          <View style={[styles.profileHero, isCompact && styles.profileHeroCompact]}>
            <Avatar uri={profile.avatar} label={profile.username} size={86} borderColor={colors.primary} />
            <View style={styles.profileStats}>
              <Counter value={profile.posts} label="Posts" />
              <Counter value={profile.followers} label="Followers" />
              <Counter value={profile.following} label="Following" />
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

          <View style={[styles.profileActions, isCompact && styles.profileActionsCompact]}>
            {isOwnProfile ? (
              <>
                <AppButton
                  label="Edit profile"
                  variant="outline"
                  fullWidth
                  style={{ flex: 1 }}
                  onPress={onEditProfile}
                />
                <AppButton
                  label="Share profile"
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
                      'Follow profile',
                      `You can follow ${profile.username} from their public profile.`,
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
                      `Start a conversation with ${profile.username} from their public profile.`,
                    )
                  }
                />
              </>
            )}
          </View>

          <WalkingStatsProfile
            lifetimeDistance={walkStats.lifetimeKm}
            petName="Max & Luna"
            compact={isCompact}
            summaryStats={{
              totalWalks: walkStats.totalWalks,
              weekKm: walkStats.weekKm,
              growthPercent: walkStats.growthPercent,
            }}
          />

          <View style={styles.petsSection}>
            <View style={styles.petsTitleRow}>
              <Dog size={20} color={colors.primary} />
              <Text style={styles.sectionTitle}>My pets</Text>
            </View>
            <View style={styles.petGrid}>
              {profile.pets.map((pet) => (
                <PetCard key={pet.id} pet={pet} compact={isNarrow} />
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
              emptyMessage="No saved posts yet."
              emptyIcon={<Bookmark size={42} color={colors.gray300} />}
            />
          )}
        </View>
      </ScreenScrollView>

      <AppModal
        visible={showSettings}
        onClose={() => setShowSettings(false)}
        presentation="center"
      >
        <Text style={styles.dialogTitle}>Profile settings</Text>
        <Text style={styles.dialogSubtitle}>
          Manage how your profile and reminders appear in Pawchio.
        </Text>
        <View style={styles.dialogStack}>
          <ToggleRow
            title="Public profile"
            description={publicProfile ? 'Anyone on Pawchio can discover your profile.' : 'Only approved connections can discover your profile.'}
            value={publicProfile}
            onValueChange={setPublicProfile}
          />
          <ToggleRow
            title="Walk reminders"
            description={walkReminders ? 'Daily walk reminders are enabled.' : 'Daily walk reminders are paused.'}
            value={walkReminders}
            onValueChange={setWalkReminders}
          />
          <ToggleRow
            title="Nearby place alerts"
            description={nearbyAlerts ? 'Nearby pet-friendly place alerts are on.' : 'Nearby place alerts are off.'}
            value={nearbyAlerts}
            onValueChange={setNearbyAlerts}
          />
          <SelectField
            label="Environment style"
            placeholder="Choose a visual mood"
            value={environmentStyle}
            onChange={(value) => onEnvironmentStyleChange(value as EnvironmentStyle)}
            options={ENVIRONMENT_STYLE_OPTIONS.map((option) => ({
              value: option.value,
              label: `${option.label} - ${option.description}`,
            }))}
          />
          <AppButton
            label="Copy profile link"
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
        visible={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        presentation="center"
      >
        <Text style={styles.dialogTitle}>Log out of Pawchio?</Text>
        <Text style={styles.dialogSubtitle}>
          You'll end your current session and return to the sign-in screen.
        </Text>
        <View style={styles.dialogButtonRow}>
          <AppButton
            label="Stay signed in"
            variant="outline"
            fullWidth
            style={{ flex: 1 }}
            onPress={() => setShowLogoutConfirm(false)}
          />
          <AppButton
            label="Log out"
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
}: {
  profile: UserProfile;
  userPosts: Post[];
  isLoadingPosts?: boolean;
  onBack?: () => void;
  isFollowing?: boolean;
}) {
  const { width } = useWindowDimensions();
  const isCompact = width < 360;
  const isNarrow = width < 340;
  const [activeTab, setActiveTab] = useState<'posts' | 'tagged'>('posts');
  const [following, setFollowing] = useState(isFollowing);
  const [tableStats, setTableStats] = useState({
    posts: profile.posts,
    followers: profile.followers,
    following: profile.following,
  });
  const [isStatsLoading, setIsStatsLoading] = useState(isSupabaseConfigured);
  const [message, setMessage] = useState('');
  const [showMessageComposer, setShowMessageComposer] = useState(false);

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
    const nextMessage = message.trim();
    if (!nextMessage) {
      showAppNotice('Write a message', `Say hello to ${profile.username} first.`);
      return;
    }

    setMessage('');
    setShowMessageComposer(false);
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
          <View style={[styles.profileHero, isCompact && styles.profileHeroCompact]}>
            <Avatar uri={profile.avatar} label={profile.username} size={86} borderColor={colors.primary} />
            <View style={styles.profileStats}>
              <Counter value={isStatsLoading ? '...' : tableStats.posts} label="Posts" />
              <Counter value={isStatsLoading ? '...' : tableStats.followers} label="Followers" />
              <Counter value={isStatsLoading ? '...' : tableStats.following} label="Following" />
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

          <View style={[styles.profileActions, isCompact && styles.profileActionsCompact]}>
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

          <Card style={styles.walkingUnavailableCard}>
            <View style={styles.walkingUnavailableHeader}>
              <Trophy size={18} color={colors.primary} />
              <Text style={styles.walkingUnavailableTitle}>Walking statistics</Text>
            </View>
            <Text style={styles.walkingUnavailableText}>
              Walking achievements are only visible on your own profile.
            </Text>
          </Card>

          <View style={styles.petsSection}>
            <View style={styles.petsTitleRow}>
              <Dog size={20} color={colors.primary} />
              <Text style={styles.sectionTitle}>Pets</Text>
            </View>
            <View style={styles.petGrid}>
              {profile.pets.map((pet) => (
                <PetCard key={pet.id} pet={pet} compact={isNarrow} />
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
              <Text style={styles.emptyStateText}>No tagged posts yet.</Text>
            </View>
          )}
        </View>
      </ScreenScrollView>

      <AppModal
        visible={showMessageComposer}
        onClose={() => setShowMessageComposer(false)}
        presentation="center"
      >
        <Text style={styles.dialogTitle}>Message {profile.username}</Text>
        <Text style={styles.dialogSubtitle}>
          Start a conversation about walks, playdates, or local spots.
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
  const usernameInputRef = useRef<TextInput | null>(null);
  const degreeInputRef = useRef<TextInput | null>(null);
  const schoolInputRef = useRef<TextInput | null>(null);
  const yearInputRef = useRef<TextInput | null>(null);
  const jobTitleInputRef = useRef<TextInput | null>(null);
  const companyInputRef = useRef<TextInput | null>(null);
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const [petPhotoTargetId, setPetPhotoTargetId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    const usernameError = validateUsername(formData.username);
    if (usernameError) {
      showAppNotice('Invalid username', usernameError);
      return;
    }

    if (isSupabaseConfigured) {
      setIsSaving(true);
      const avatarResult = await uploadAvatarImageToSupabase(formData.avatar, authUserId);
      if (!avatarResult.ok) {
        setIsSaving(false);
        showAppNotice("Couldn't upload photo", avatarResult.message);
        return;
      }

      const petsNext = formData.pets.slice();
      for (let i = 0; i < petsNext.length; i += 1) {
        const pet = petsNext[i];
        const petResult = await uploadPetImageToSupabase(pet.image, pet.id, authUserId);
        if (!petResult.ok) {
          setIsSaving(false);
          showAppNotice("Couldn't upload pet photo", petResult.message);
          return;
        }
        petsNext[i] = { ...pet, image: petResult.publicUrl };
      }

      const result = await persistUserProfileToSupabase(
        { ...formData, avatar: avatarResult.publicUrl, pets: petsNext },
        authUserId,
      );
      setIsSaving(false);
      if (!result.ok) {
        showAppNotice("Couldn't save profile", result.message);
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
    });

    if (result.canceled || !result.assets?.length) {
      return null;
    }

    const asset = result.assets[0];
    const localUri = asset.uri?.trim();
    if (!localUri) {
      showAppNotice(
        "Couldn't use image",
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
        title="Edit profile"
        right={
          <AppButton
            label={isSaving ? 'Saving...' : 'Save'}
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
            <Text style={styles.changePhotoText}>Change profile photo</Text>
          </Pressable>
        </View>

        <Card style={styles.formCard}>
          <ProfileInput
            label="Username"
            value={formData.username}
            onChange={(value) =>
              setFormData({ ...formData, username: sanitizeUsernameInput(value) })
            }
            autoCapitalize="none"
            autoCorrect={false}
            inputRef={usernameInputRef}
            returnKeyType="next"
            onSubmitEditing={() => {
              degreeInputRef.current?.focus();
            }}
          />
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
              inputRef={degreeInputRef}
              returnKeyType="next"
              onSubmitEditing={() => {
                schoolInputRef.current?.focus();
              }}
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
              inputRef={schoolInputRef}
              returnKeyType="next"
              onSubmitEditing={() => {
                yearInputRef.current?.focus();
              }}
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
              inputRef={yearInputRef}
              returnKeyType="next"
              onSubmitEditing={() => {
                jobTitleInputRef.current?.focus();
              }}
            />
          </Card>
        </View>

        <View style={styles.formSection}>
          <Text style={styles.formSectionTitle}>Professional experience</Text>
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
              inputRef={jobTitleInputRef}
              returnKeyType="next"
              onSubmitEditing={() => {
                companyInputRef.current?.focus();
              }}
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
              inputRef={companyInputRef}
              returnKeyType="done"
              onSubmitEditing={() => {
                if (!isSaving) {
                  void handleSave();
                }
              }}
              blurOnSubmit
            />
          </Card>
        </View>

        <View style={styles.formSection}>
          <View style={styles.formSectionHeader}>
            <Text style={styles.formSectionTitle}>My Pets</Text>
            <AppButton
              label="Add pet"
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
  compact = false,
  summaryStats,
}: {
  lifetimeDistance: number;
  petName?: string;
  compact?: boolean;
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
          <Text style={styles.walkingHeroTitle}>Walking statistics</Text>
        </View>

        <View style={styles.walkingHeroMetric}>
          <View style={styles.walkingHeroMetricRow}>
            <Text style={styles.walkingHeroValue}>{lifetimeDistance}</Text>
            <Text style={styles.walkingHeroUnit}>km</Text>
          </View>
          <Text style={styles.walkingHeroSubtitle}>walked with {petName}</Text>
        </View>

        <View style={[styles.walkingHeroStats, compact && styles.walkingHeroStatsCompact]}>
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

        <View style={[styles.badgeGrid, compact && styles.badgeGridCompact]}>
          {computedBadgeProgress.map((badge, index) => {
            const tone = getBadgeTone(index);
            const progress = Math.min((lifetimeDistance / badge.distance) * 100, 100);
            const remainingDistance = Math.max(Math.ceil(badge.distance - lifetimeDistance), 0);

            return (
              <View
                key={badge.id}
                style={[
                  styles.badgeTile,
                  compact && styles.badgeTileCompact,
                  {
                    backgroundColor: tone.backgroundColor,
                    borderColor: tone.borderColor,
                  },
                ]}
              >
                <View style={styles.badgeTileTopRow}>
                  <View
                    style={[
                      styles.badgeEmojiShell,
                      { backgroundColor: tone.iconBackgroundColor },
                    ]}
                  >
                    <Text style={[styles.badgeEmoji, !badge.unlocked && { opacity: 0.55 }]}>
                      {badge.icon}
                    </Text>
                  </View>
                  <Badge
                    label={badge.unlocked ? 'Unlocked' : `${badge.distance} km`}
                    variant={badge.unlocked ? 'primary' : 'outline'}
                    style={styles.badgeStatusPill}
                  />
                </View>

                <View style={styles.badgeTileBody}>
                  <Text style={[styles.badgeName, !badge.unlocked && { color: colors.textSoft }]}>
                    {badge.name}
                  </Text>
                  <Text style={styles.badgeDistanceLabel}>
                    {badge.unlocked
                      ? `${badge.distance} km milestone complete`
                      : `${remainingDistance} km left to unlock`}
                  </Text>
                </View>

                <View style={styles.badgeTileFooter}>
                  <ProgressBar
                    progress={progress}
                    color={badge.unlocked ? tone.accentColor : colors.gray300}
                    backgroundColor="rgba(255,255,255,0.56)"
                    height={6}
                  />
                </View>
              </View>
            );
          })}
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

function getBadgeTone(index: number) {
  const tones = [
    {
      backgroundColor: 'rgba(52, 87, 213, 0.08)',
      borderColor: 'rgba(52, 87, 213, 0.16)',
      iconBackgroundColor: 'rgba(52, 87, 213, 0.14)',
      accentColor: colors.primary,
    },
    {
      backgroundColor: 'rgba(224, 122, 95, 0.09)',
      borderColor: 'rgba(224, 122, 95, 0.18)',
      iconBackgroundColor: 'rgba(224, 122, 95, 0.16)',
      accentColor: colors.accentWarm,
    },
    {
      backgroundColor: 'rgba(245, 158, 11, 0.09)',
      borderColor: 'rgba(245, 158, 11, 0.18)',
      iconBackgroundColor: 'rgba(245, 158, 11, 0.16)',
      accentColor: colors.accentAmber,
    },
    {
      backgroundColor: 'rgba(22, 163, 74, 0.08)',
      borderColor: 'rgba(22, 163, 74, 0.18)',
      iconBackgroundColor: 'rgba(22, 163, 74, 0.14)',
      accentColor: colors.success,
    },
    {
      backgroundColor: 'rgba(107, 114, 128, 0.08)',
      borderColor: 'rgba(107, 114, 128, 0.18)',
      iconBackgroundColor: 'rgba(107, 114, 128, 0.14)',
      accentColor: colors.gray700,
    },
    {
      backgroundColor: 'rgba(99, 102, 241, 0.08)',
      borderColor: 'rgba(99, 102, 241, 0.18)',
      iconBackgroundColor: 'rgba(99, 102, 241, 0.14)',
      accentColor: '#6366F1',
    },
  ] as const;

  return tones[index % tones.length];
}

export function ProfileGrid({
  posts,
  isLoading = false,
  emptyMessage = 'No posts yet.',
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
        message="Fetching posts."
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
                <Text style={styles.selectedPostPlaceholderText}>No photo available</Text>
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
                  This will remove the post from your profile and feed. This action cannot be undone.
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
                    label={isDeletingPost ? 'Deleting...' : 'Delete post'}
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
                    label="Copy caption"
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
                    label="Delete post"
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

function PetCard({ pet, compact = false }: { pet: Pet; compact?: boolean }) {
  const petName = pet.name.trim() || 'Unnamed pet';
  const petBreed = pet.breed.trim() || 'Breed not added';
  const petAge = pet.age.trim();
  const petBio = pet.bio.trim() || 'No bio added yet.';

  return (
    <Card style={[styles.petCard, compact && styles.petCardCompact]}>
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
  autoCapitalize,
  autoCorrect,
  keyboardType,
  onSubmitEditing,
  returnKeyType,
  blurOnSubmit,
  inputRef,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  compact?: boolean;
  autoCapitalize?: TextInputProps['autoCapitalize'];
  autoCorrect?: boolean;
  keyboardType?: TextInputProps['keyboardType'];
  onSubmitEditing?: TextInputProps['onSubmitEditing'];
  returnKeyType?: TextInputProps['returnKeyType'];
  blurOnSubmit?: TextInputProps['blurOnSubmit'];
  inputRef?: React.RefObject<TextInput | null>;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.profileFieldLabel, compact && { fontSize: 11 }]}>{label}</Text>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChange}
        placeholder={label}
        placeholderTextColor={colors.textSoft}
        autoCapitalize={autoCapitalize}
        autoCorrect={autoCorrect}
        keyboardType={keyboardType}
        onSubmitEditing={onSubmitEditing}
        returnKeyType={returnKeyType}
        blurOnSubmit={blurOnSubmit}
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
  profileHeroCompact: {
    gap: spacing.lg,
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
    fontFamily: typography.title.fontFamily,
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '700',
    letterSpacing: -0.15,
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
  profileActionsCompact: {
    flexWrap: 'wrap',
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
  petCardCompact: {
    width: '100%',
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
    fontFamily: typography.title.fontFamily,
    fontSize: 42,
    lineHeight: 46,
    fontWeight: '700',
    letterSpacing: -0.5,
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
  walkingHeroStatsCompact: {
    flexWrap: 'wrap',
    rowGap: spacing.sm,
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
    fontFamily: typography.title.fontFamily,
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
    letterSpacing: -0.1,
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
    gap: spacing.sm,
  },
  badgeGridCompact: {
    gap: spacing.md,
  },
  badgeTile: {
    width: '47.5%',
    minHeight: 152,
    borderRadius: radius.xl,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderWidth: 1,
    alignItems: 'stretch',
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  badgeTileCompact: {
    width: '100%',
    minHeight: 138,
  },
  badgeTileTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  badgeEmojiShell: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeEmoji: {
    fontSize: 28,
    lineHeight: 32,
  },
  badgeStatusPill: {
    marginTop: 0,
  },
  badgeTileBody: {
    gap: 6,
  },
  badgeName: {
    fontFamily: typography.h3.fontFamily,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'left',
    letterSpacing: -0.2,
  },
  badgeDistanceLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  badgeTileFooter: {
    gap: 6,
  },
  nextGoalCard: {
    backgroundColor: 'rgba(245, 158, 11, 0.08)',
    borderColor: 'rgba(245, 158, 11, 0.18)',
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: spacing.md,
    flexDirection: 'row',
    gap: spacing.md,
  },
  nextGoalEmoji: {
    fontSize: 30,
    lineHeight: 34,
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
  walkingUnavailableCard: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  walkingUnavailableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  walkingUnavailableTitle: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  walkingUnavailableText: {
    ...typography.caption,
    color: colors.textMuted,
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
