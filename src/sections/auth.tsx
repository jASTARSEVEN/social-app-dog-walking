import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Keyboard,
  ImageBackground,
  KeyboardAvoidingView,
  Platform,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  Linking,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  AtSign,
  Footprints,
  Lock,
  Mail,
  MapPin,
  Sparkles,
  User,
  Users,
} from 'lucide-react-native';
import { DEFAULT_AVATAR_URI } from '../defaults';
import {
  publicUserRowToProfile,
  USERS_PROFILE_COLUMNS,
  type PublicUserRow,
} from '../lib/authProfile';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { colors, gradients, radius, shadows, spacing, typography } from '../theme';
import { UserProfile } from '../types';
import { normalizeUsername, sanitizeUsernameInput, validateUsername } from '../username';
import { AppButton, Card, InputField, ToggleRow } from '../ui';
import { loadWalkHistory } from '../localPersistence';

const BRAND_LOGO_IMAGE = require('../assets/brand-logo.png');
const SPLASH_HERO_BG = require('../assets/pawchio-splash-hero-bg.png');
const WALKING_STREAK_COLLAGE_BG = require('../assets/splash-collage-walking-streak-buddies.png');
const STREAK_CARD_BG = require('../assets/pawchio-streak-card-bg.png');

type AuthError = string | null;

export function LaunchSplashScreen() {
  return (
    <View style={styles.launchScreen}>
      <LinearGradient colors={gradients.appShell} style={styles.launchGradientFill}>
        <View style={styles.launchCenter}>
          <View style={styles.launchIconWrap}>
            <Image
              source={BRAND_LOGO_IMAGE}
              resizeMode="contain"
              style={styles.launchLogoImage}
            />
          </View>
          <Text style={styles.launchSubtitle}>Getting Pawchio ready</Text>
          <ActivityIndicator
            style={styles.launchSpinner}
            size="small"
            color={colors.primary}
          />
        </View>
      </LinearGradient>
    </View>
  );
}

export function SplashScreen({
  onLogin,
  onSignup,
}: {
  onLogin: () => void;
  onSignup: () => void;
}) {
  const { width } = useWindowDimensions();
  const isCompact = width < 360;
  const isNarrow = width < 340;
  const orbFloat = useState(() => new Animated.Value(0))[0];
  const orbPulse = useState(() => new Animated.Value(0))[0];
  const [weeklyDistanceKm, setWeeklyDistanceKm] = useState<number>(0);
  const fallbackWeeklyDistanceKm = useState(() => {
    // Stable per day: feels random but does not flicker every render.
    const now = new Date();
    const seed = Number(
      `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
        now.getDate(),
      ).padStart(2, '0')}`,
    );
    const value = 0.8 + (seed % 53) / 10; // 0.8 .. 6.0
    return Math.round(value * 10) / 10;
  })[0];
  const displayedWeeklyDistanceKm =
    weeklyDistanceKm > 0 ? weeklyDistanceKm : fallbackWeeklyDistanceKm;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const history = await loadWalkHistory({ allowRemote: false });
      if (cancelled) return;

      const now = new Date();
      const startOfWeek = startOfLocalWeekMonday(now);
      const endOfWeek = new Date(startOfWeek.getTime() + 7 * 24 * 60 * 60 * 1000);

      const meters = history.reduce((sum, entry) => {
        const endedAtMs = new Date(entry.endedAt).getTime();
        if (Number.isNaN(endedAtMs)) return sum;
        if (endedAtMs >= startOfWeek.getTime() && endedAtMs < endOfWeek.getTime()) {
          return sum + entry.distanceMeters;
        }
        return sum;
      }, 0);

      const km = meters / 1000;
      setWeeklyDistanceKm(Math.round(km * 10) / 10);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(orbFloat, {
          toValue: 1,
          duration: 3200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(orbFloat, {
          toValue: 0,
          duration: 3200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(orbPulse, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(orbPulse, {
          toValue: 0,
          duration: 2200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );

    floatLoop.start();
    pulseLoop.start();

    return () => {
      floatLoop.stop();
      pulseLoop.stop();
    };
  }, [orbFloat, orbPulse]);

  const topOrbStyle = {
    transform: [
      {
        translateY: orbFloat.interpolate({
          inputRange: [0, 1],
          outputRange: [0, -14],
        }),
      },
      {
        scale: orbPulse.interpolate({
          inputRange: [0, 1],
          outputRange: [1, 1.08],
        }),
      },
    ],
    opacity: orbPulse.interpolate({
      inputRange: [0, 1],
      outputRange: [0.84, 1],
    }),
  };

  const bottomOrbStyle = {
    transform: [
      {
        translateY: orbFloat.interpolate({
          inputRange: [0, 1],
          outputRange: [0, 10],
        }),
      },
      {
        scale: orbPulse.interpolate({
          inputRange: [0, 1],
          outputRange: [1, 0.94],
        }),
      },
    ],
    opacity: orbPulse.interpolate({
      inputRange: [0, 1],
      outputRange: [0.92, 0.72],
    }),
  };

  const brandGlowStyle = {
    transform: [
      {
        scale: orbPulse.interpolate({
          inputRange: [0, 1],
          outputRange: [0.95, 1.08],
        }),
      },
    ],
    opacity: orbPulse.interpolate({
      inputRange: [0, 1],
      outputRange: [0.22, 0.48],
    }),
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.splashContent,
        isCompact && styles.splashContentCompact,
      ]}
      showsVerticalScrollIndicator={false}
    >
        <View style={styles.splashCanvas}>
          <Animated.View
            style={[
              styles.splashOrbTop,
              isCompact && styles.splashOrbTopCompact,
              topOrbStyle,
            ]}
          />
          <Animated.View
            style={[
              styles.splashOrbBottom,
              isCompact && styles.splashOrbBottomCompact,
              bottomOrbStyle,
            ]}
          />

        <View style={styles.brandLockup}>
          <View style={[styles.brandBadge, isNarrow && styles.brandBadgeNarrow]}>
            <Animated.View pointerEvents="none" style={[styles.brandBadgeGlow, brandGlowStyle]} />
            <Image
              source={BRAND_LOGO_IMAGE}
              resizeMode="cover"
              style={styles.brandLogoImage}
            />
          </View>
          <Text
            style={[
              styles.splashTitle,
              isCompact && styles.splashTitleCompact,
              isNarrow && styles.splashTitleNarrow,
            ]}
          >
            Every walk, post, and pet moment{'\n'}
            in one{' '}
            <Text style={styles.splashTitleAccent}>beautiful place.</Text>
          </Text>
          <Text style={styles.splashSubtitle}>
            Share moments, track adventures, connect with nearby buddies, and
            discover pet-friendly places in one polished Pawchio experience.
          </Text>
          <View style={styles.splashPromisePill}>
            <Sparkles size={14} color={colors.primary} />
            <Text style={styles.splashPromiseText}>Built for calm, social pet days</Text>
          </View>
        </View>

        <View style={[styles.splashFeatureGrid, isCompact && styles.splashFeatureGridCompact]}>
          <SplashFeatureTile
            compact={isCompact}
            tone="primary"
            icon={<Footprints size={17} color={colors.primary} />}
            title="Track walks"
            subtitle={`${displayedWeeklyDistanceKm.toFixed(1)} km this week`}
          />
          <SplashFeatureTile
            compact={isCompact}
            tone="warm"
            icon={<Users size={17} color={colors.accentWarm} />}
            title="Buddy matching"
            subtitle="Live nearby matches"
          />
          <SplashFeatureTile
            compact={isCompact}
            tone="amber"
            icon={<MapPin size={17} color={colors.accentAmber} />}
            title="Pet-friendly map"
            subtitle="Explore local favorites"
          />
        </View>

        <View style={styles.collage}>
          <View style={[styles.collageCard, styles.collageCardPrimary]}>
            <ImageBackground
              source={SPLASH_HERO_BG}
              style={styles.collageImageLarge}
              imageStyle={styles.collageHeroImage}
              resizeMode="cover"
            >
              <LinearGradient
                // Stronger overlay to keep text readable on bright photos.
                colors={[
                  'rgba(10, 18, 38, 0.42)',
                  'rgba(52, 87, 213, 0.34)',
                  'rgba(10, 18, 38, 0.62)',
                ]}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.collageHeroHeader}>
                <View style={styles.collageHeroPill}>
                  <Sparkles size={12} color={colors.white} />
                  <Text style={styles.collageHeroPillText}>Daily feed</Text>
                </View>
                <View style={styles.collageHeroLive}>
                  <View style={styles.collageHeroLiveDot} />
                  <Text style={styles.collageHeroLiveText}>Live matching</Text>
                </View>
              </View>
              <View style={styles.collageHeroMetricRow}>
                <View style={styles.collageHeroMetric}>
                  <Footprints size={18} color={colors.white} />
                  <Text style={styles.collageHeroMetricValue}>
                    {displayedWeeklyDistanceKm.toFixed(1)} km
                  </Text>
                  <Text style={styles.collageHeroMetricLabel}>Walked this week</Text>
                </View>
                <View style={styles.collageHeroMetric}>
                  <Users size={18} color={colors.white} />
                  <Text style={styles.collageHeroMetricValue}>Live</Text>
                  <Text style={styles.collageHeroMetricLabel}>Matches nearby</Text>
                </View>
              </View>
            </ImageBackground>
            <LinearGradient
              colors={['transparent', 'rgba(15, 23, 42, 0.84)']}
              style={styles.collageOverlay}
            />
            <View style={styles.collageCopy}>
              <Text style={styles.collageEyebrow}>Daily feed</Text>
              <Text style={styles.collageTitle}>Photo-first moments with your pet</Text>
              <Text style={styles.collageBody}>
                Capture walks, buddies, and neighborhood finds as they happen.
              </Text>
            </View>
          </View>

          <View style={[styles.collageSecondaryRow, isCompact && styles.collageSecondaryRowCompact]}>
            <View
              style={[
                styles.collageInfoCard,
                styles.collageInfoCardImageWrap,
                isCompact && styles.collageInfoCardImageWrapCompact,
              ]}
            >
              <Image
                source={WALKING_STREAK_COLLAGE_BG}
                style={styles.collageStreakBgImage}
                resizeMode="cover"
              />
              <LinearGradient
                colors={[
                  'rgba(10, 18, 38, 0.34)',
                  'rgba(52, 87, 213, 0.22)',
                  'rgba(10, 18, 38, 0.62)',
                ]}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.collageInfoInner}>
                <View style={styles.collageInfoBadge}>
                  <Footprints size={14} color={colors.white} />
                  <Text style={styles.collageInfoBadgeText}>Walking streak</Text>
                </View>
                <View style={styles.collageInfoMetricRow}>
                  <Text style={[styles.collageInfoTitle, isCompact && styles.collageInfoTitleCompact]}>
                    {displayedWeeklyDistanceKm.toFixed(1)}
                  </Text>
                  <Text style={styles.collageInfoUnit}>km</Text>
                </View>
                <Text style={styles.collageInfoSubtitle}>
                  Keep your weekly walking streak active.
                </Text>
              </View>
            </View>

            <Card style={[styles.collageMiniCard, isCompact && styles.collageMiniCardCompact]}>
              <ImageBackground
                source={STREAK_CARD_BG}
                style={styles.collageMiniPreview}
                imageStyle={styles.collageMiniPreviewImage}
                resizeMode="cover"
              >
                <LinearGradient
                  colors={['rgba(10, 18, 38, 0.18)', 'rgba(10, 18, 38, 0.52)']}
                  style={StyleSheet.absoluteFill}
                />
              </ImageBackground>
              <Text style={styles.collageMiniTitle}>Nearby pet friends</Text>
              <Text style={styles.collageMiniBody}>
                As your community starts posting, nearby buddies and places appear here.
              </Text>
            </Card>
          </View>
        </View>

        <View style={styles.splashActionStack}>
          <AppButton label="Create account" size="lg" fullWidth onPress={onSignup} />
          <AppButton label="I already have an account" variant="outline" size="lg" fullWidth onPress={onLogin} />
        </View>
      </View>
    </ScrollView>
  );
}

export function LoginScreen({
  onBack,
  onLoginSuccess,
  onShowSignup,
}: {
  onBack: () => void;
  onLoginSuccess: (options: {
    rememberMe: boolean;
    profile: UserProfile;
    authUserId: string;
  }) => void;
  onShowSignup: () => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const passwordInputRef = useRef<TextInput | null>(null);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<AuthError>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    const nextError = validateLogin(email, password);
    if (nextError) {
      setError(nextError);
      return;
    }

    if (!isSupabaseConfigured) {
      setError(
        'Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to your .env file and restart Expo.',
      );
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError || !authData.user) {
        setError(mapAuthError(authError?.message ?? "Couldn't sign in."));
        return;
      }

      if (!authData.session) {
        setError(
          'No active session after sign-in. Confirm your email if required, or disable email confirmation in Supabase Auth for development.',
        );
        return;
      }

      const { data: row, error: profileError } = await supabase
        .from('users')
        .select(USERS_PROFILE_COLUMNS)
        .eq('id', authData.user.id)
        .maybeSingle();

      if (profileError || !row) {
        setError(
          profileError?.message ??
            'No profile row found. Run the SQL migration for public.users in Supabase, or sign up first.',
        );
        return;
      }

      onLoginSuccess({
        rememberMe,
        profile: publicUserRowToProfile(row as PublicUserRow),
        authUserId: authData.user.id,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthFormLayout
      onBack={onBack}
      title="Welcome back to Pawchio"
      subtitle="Sign in to get back to your feed, walk insights, and nearby pet community."
      accentTitle="Sign in"
      accentSubtitle="Pick up where you left off"
    >
      <Card style={styles.formCard}>
        <View style={styles.formHeaderBlock}>
          <Text style={styles.formHeroTitle}>Sign in</Text>
        </View>

        {error ? <AuthErrorCard message={error} /> : null}

        <InputField
          label="Email"
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            if (error) setError(null);
          }}
          placeholder="you@example.com"
          icon={<Mail size={16} color={colors.textSoft} />}
          keyboardType="email-address"
          autoCapitalize="none"
          returnKeyType="next"
          onSubmitEditing={() => {
            passwordInputRef.current?.focus();
          }}
        />

        <InputField
          label="Password"
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            if (error) setError(null);
          }}
          placeholder="Enter your password"
          icon={<Lock size={16} color={colors.textSoft} />}
          secureTextEntry
          autoCapitalize="none"
          inputRef={passwordInputRef}
          returnKeyType="done"
          onSubmitEditing={() => {
            if (!isSubmitting) {
              void handleSubmit();
            }
          }}
          blurOnSubmit
        />

        <ToggleRow
          title="Keep me signed in"
          description={rememberMe ? 'Pawchio will remember this session on this device.' : 'You will start from the splash page next time.'}
          value={rememberMe}
          onValueChange={setRememberMe}
        />

        <AppButton
          label={isSubmitting ? 'Signing in...' : 'Sign in'}
          size="lg"
          fullWidth
          disabled={isSubmitting}
          onPress={handleSubmit}
        />

        <View style={styles.formFooter}>
          <Text style={styles.formFooterText}>New to Pawchio?</Text>
          <Pressable onPress={onShowSignup} style={({ pressed }) => [pressed && { opacity: 0.72 }]}>
            <Text style={styles.formFooterLink}>Create an account</Text>
          </Pressable>
        </View>
      </Card>
    </AuthFormLayout>
  );
}

export function SignupScreen({
  onBack,
  onSignupSuccess,
  onShowLogin,
}: {
  onBack: () => void;
  onSignupSuccess: (profile: UserProfile, authUserId: string) => void;
  onShowLogin: () => void;
}) {
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const fullNameInputRef = useRef<TextInput | null>(null);
  const usernameInputRef = useRef<TextInput | null>(null);
  const emailInputRef = useRef<TextInput | null>(null);
  const passwordInputRef = useRef<TextInput | null>(null);
  const confirmPasswordInputRef = useRef<TextInput | null>(null);
  const [error, setError] = useState<AuthError>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    const nextError = validateSignup(
      fullName,
      username,
      email,
      password,
      confirmPassword,
    );

    if (nextError) {
      setError(nextError);
      return;
    }

    if (!isSupabaseConfigured) {
      setError(
        'Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to your .env file and restart Expo.',
      );
      return;
    }

    setIsSubmitting(true);
    setError(null);

    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });

    if (signUpError || !signUpData.user) {
      setIsSubmitting(false);
      setError(mapAuthError(signUpError?.message ?? "Couldn't create account."));
      return;
    }

    if (!signUpData.session) {
      setIsSubmitting(false);
      setError(
        'No active session after signup. In Supabase Auth settings, disable “Confirm email” for development, or confirm your email and try again.',
      );
      return;
    }

    const trimmedName = fullName.trim();
    const trimmedBio = `🐾 ${trimmedName} just joined Pawchio | Ready for walks, photos, and new pet friends`;

    const rowInsert: PublicUserRow = {
      id: signUpData.user.id,
      email: email.trim(),
      full_name: trimmedName,
      username: normalizeUsername(username),
      bio: trimmedBio,
      avatar: DEFAULT_AVATAR_URI,
      posts: 0,
      followers: 0,
      following: 0,
      pets: [],
      education: null,
      occupation: null,
    };

    const { error: insertError } = await supabase.from('users').insert({
      id: rowInsert.id,
      email: rowInsert.email,
      full_name: rowInsert.full_name,
      username: rowInsert.username,
      bio: rowInsert.bio,
      avatar: rowInsert.avatar,
      posts: rowInsert.posts,
      followers: rowInsert.followers,
      following: rowInsert.following,
      pets: rowInsert.pets,
      education: rowInsert.education,
      occupation: rowInsert.occupation,
    });

    if (insertError) {
      setIsSubmitting(false);
      if (insertError.code === '23505') {
        setError('That username is already taken. Pick another.');
        return;
      }
      setError(insertError.message ?? "Couldn't save your profile.");
      return;
    }

    const nextProfile = publicUserRowToProfile(rowInsert);

    setIsSubmitting(false);
    onSignupSuccess(nextProfile, signUpData.user.id);
  };

  return (
    <AuthFormLayout
      onBack={onBack}
      title="Create your Pawchio profile"
      subtitle="Set up your account to unlock the full Pawchio experience across feed, walks, and local discovery."
      accentTitle="Sign Up"
      accentSubtitle="Join the pet community"
    >
      <Card style={styles.formCard}>
        <View style={styles.formHeaderBlock}>
          <Text style={styles.formHeroTitle}>Create account</Text>
        </View>

        {error ? <AuthErrorCard message={error} /> : null}

        <InputField
          label="Full Name"
          value={fullName}
          onChangeText={(value) => {
            setFullName(value);
            if (error) setError(null);
          }}
          placeholder="Taylor Pawson"
          icon={<User size={16} color={colors.textSoft} />}
          autoCapitalize="words"
          inputRef={fullNameInputRef}
          returnKeyType="next"
          onSubmitEditing={() => {
            usernameInputRef.current?.focus();
          }}
        />

        <InputField
          label="Username"
          value={username}
          onChangeText={(value) => {
            setUsername(sanitizeUsernameInput(value));
            if (error) setError(null);
          }}
          placeholder="tailor_and_buddy"
          icon={<AtSign size={16} color={colors.textSoft} />}
          autoCapitalize="none"
          autoCorrect={false}
          inputRef={usernameInputRef}
          returnKeyType="next"
          onSubmitEditing={() => {
            emailInputRef.current?.focus();
          }}
        />

        <InputField
          label="Email"
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            if (error) setError(null);
          }}
          placeholder="you@example.com"
          icon={<Mail size={16} color={colors.textSoft} />}
          keyboardType="email-address"
          autoCapitalize="none"
          inputRef={emailInputRef}
          returnKeyType="next"
          onSubmitEditing={() => {
            passwordInputRef.current?.focus();
          }}
        />

        <InputField
          label="Password"
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            if (error) setError(null);
          }}
          placeholder="Create a strong password"
          icon={<Lock size={16} color={colors.textSoft} />}
          secureTextEntry
          autoCapitalize="none"
          inputRef={passwordInputRef}
          returnKeyType="next"
          onSubmitEditing={() => {
            confirmPasswordInputRef.current?.focus();
          }}
        />

        <InputField
          label="Confirm Password"
          value={confirmPassword}
          onChangeText={(value) => {
            setConfirmPassword(value);
            if (error) setError(null);
          }}
          placeholder="Re-enter your password"
          icon={<Lock size={16} color={colors.textSoft} />}
          secureTextEntry
          autoCapitalize="none"
          inputRef={confirmPasswordInputRef}
          returnKeyType="done"
          onSubmitEditing={() => {
            if (!isSubmitting) {
              void handleSubmit();
            }
          }}
          blurOnSubmit
        />

        <AppButton
          label={isSubmitting ? 'Creating account...' : 'Create account'}
          size="lg"
          fullWidth
          disabled={isSubmitting}
          onPress={handleSubmit}
        />

        <View style={styles.formFooter}>
          <Text style={styles.formFooterText}>Already have an account?</Text>
          <Pressable onPress={onShowLogin} style={({ pressed }) => [pressed && { opacity: 0.72 }]}>
            <Text style={styles.formFooterLink}>Sign in instead</Text>
          </Pressable>
        </View>
      </Card>
    </AuthFormLayout>
  );
}

export function TermsAgreementScreen({
  onAccept,
  onSignOut,
  isSubmitting = false,
}: {
  onAccept: () => void;
  onSignOut: () => void;
  isSubmitting?: boolean;
}) {
  const { width } = useWindowDimensions();
  const isCompact = width < 360;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.authContent, isCompact && styles.authContentCompact]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.authHero}>
        <View style={styles.authBadge}>
          <Image source={BRAND_LOGO_IMAGE} resizeMode="cover" style={styles.authBadgeLogo} />
        </View>
        <Text style={[styles.authTitle, isCompact && styles.authTitleCompact]}>
          Terms of Use
        </Text>
        <Text style={styles.authSubtitle}>
          Review and accept Pawchio&apos;s Terms of Use and Community Safety Policy
          before accessing community content.
        </Text>
      </View>

      <Card style={styles.formCard}>
        <Text style={styles.formHeroTitle}>Community safety agreement</Text>
        <Text style={styles.dialogSubtitle}>
          By continuing, you agree not to post abusive, hateful, sexual, violent,
          or illegal content. Reports and blocks are reviewed by moderators within 24
          hours, and violating accounts can be removed.
        </Text>  

        <View style={styles.dialogButtonRow}>
          <AppButton
            label="Sign out"
            variant="outline"
            fullWidth
            style={{ flex: 1 }}
            onPress={onSignOut}
            disabled={isSubmitting}
          />
          <AppButton
            label={isSubmitting ? 'Saving...' : 'I agree'}
            fullWidth
            style={{ flex: 1 }}
            onPress={onAccept}
            disabled={isSubmitting}
          />
        </View>
      </Card>
    </ScrollView>
  );
}

function AuthFormLayout({
  onBack,
  title,
  subtitle,
  accentTitle,
  accentSubtitle,
  children,
}: {
  onBack: () => void;
  title: string;
  subtitle: string;
  accentTitle: string;
  accentSubtitle: string;
  children: React.ReactNode;
}) {
  const { width } = useWindowDimensions();
  const isCompact = width < 360;
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 6 : 0}
    >
      <Pressable style={styles.screen} onPress={Keyboard.dismiss}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={[styles.authContent, isCompact && styles.authContentCompact]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.authHero}>
            <View style={styles.authBackRow}>
              <AppButton
                variant="header"
                size="icon"
                icon={<ArrowLeft size={20} color={colors.text} />}
                onPress={onBack}
              />
            </View>

            <View style={styles.authBadge}>
              <Image
                source={BRAND_LOGO_IMAGE}
                resizeMode="cover"
                style={styles.authBadgeLogo}
              />
            </View>
            <Text style={[styles.authTitle, isCompact && styles.authTitleCompact]}>{title}</Text>
            <Text style={styles.authSubtitle}>{subtitle}</Text>

            <Card style={styles.authAccentCard}>
              <LinearGradient
                colors={['#3457D5', '#5B7FE8']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.authAccentGradient}
              >
                <View style={styles.authAccentBlobTop} />
                <View style={styles.authAccentBlobBottom} />
                <Text style={styles.authAccentTitle}>{accentTitle}</Text>
                <Text style={styles.authAccentSubtitle}>{accentSubtitle}</Text>
                <View style={styles.authAccentStats}>
                  <MiniStat icon={<Footprints size={14} color={colors.white} />} text="Walk tracking" />
                  <MiniStat icon={<Users size={14} color={colors.white} />} text="Buddy matching" />
                  <MiniStat icon={<MapPin size={14} color={colors.white} />} text="Local map" />
                </View>
              </LinearGradient>
            </Card>
          </View>

          {children}
        </ScrollView>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

function MiniStat({
  icon,
  text,
}: {
  icon: React.ReactNode;
  text: string;
}) {
  return (
    <View style={styles.miniStat}>
      {icon}
      <Text style={styles.miniStatText}>{text}</Text>
    </View>
  );
}

function SplashFeatureTile({
  icon,
  title,
  subtitle,
  tone,
  compact = false,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  tone: 'primary' | 'warm' | 'amber';
  compact?: boolean;
}) {
  return (
    <View
      style={[
        styles.splashFeatureTile,
        compact && styles.splashFeatureTileCompact,
        tone === 'primary' && styles.splashFeatureTilePrimary,
        tone === 'warm' && styles.splashFeatureTileWarm,
        tone === 'amber' && styles.splashFeatureTileAmber,
      ]}
    >
      <View
        style={[
          styles.splashFeatureIcon,
          tone === 'primary' && styles.splashFeatureIconPrimary,
          tone === 'warm' && styles.splashFeatureIconWarm,
          tone === 'amber' && styles.splashFeatureIconAmber,
        ]}
      >
        {icon}
      </View>
      <Text style={styles.splashFeatureTitle}>{title}</Text>
      <Text style={[styles.splashFeatureSubtitle, compact && styles.splashFeatureSubtitleCompact]}>
        {subtitle}
      </Text>
    </View>
  );
}

function AuthErrorCard({ message }: { message: string }) {
  return (
    <View style={styles.errorCard}>
      <Text style={styles.errorTitle}>Please review a few details</Text>
      <Text style={styles.errorMessage}>{message}</Text>
    </View>
  );
}

function mapAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Invalid email or password.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Confirm your email before signing in, or disable email confirmation in Supabase Auth for development.';
  }
  if (lower.includes('user already registered')) {
    return 'An account with this email already exists. Try logging in.';
  }
  if (lower.includes('network') || lower.includes('fetch')) {
    return "Couldn't reach the server. Check your connection and try again.";
  }
  return message;
}

function validateLogin(email: string, password: string): AuthError {
  if (!email.trim() || !password.trim()) {
    return 'Email and password are both required.';
  }
  if (!/\S+@\S+\.\S+/.test(email.trim())) {
    return 'Enter a valid email address.';
  }
  if (password.length < 6) {
    return 'Your password must be at least 6 characters.';
  }
  return null;
}

function validateSignup(
  fullName: string,
  username: string,
  email: string,
  password: string,
  confirmPassword: string,
): AuthError {
  if (!fullName.trim()) {
    return 'Full name is required.';
  }
  const usernameError = validateUsername(username);
  if (usernameError) return usernameError;
  if (!/\S+@\S+\.\S+/.test(email.trim())) {
    return 'Enter a valid email address.';
  }
  if (!password.trim() || password.length < 8) {
    return 'Create a password with at least 8 characters.';
  }
  if (password !== confirmPassword) {
    return 'Passwords do not match.';
  }
  return null;
}

function startOfLocalWeekMonday(date: Date): Date {
  // JavaScript: getDay() => 0 (Sun) .. 6 (Sat)
  const d = new Date(date);
  const day = d.getDay();
  const daysSinceMonday = (day + 6) % 7;
  d.setDate(d.getDate() - daysSinceMonday);
  d.setHours(0, 0, 0, 0);
  return d;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  launchScreen: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  launchGradientFill: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xxl,
  },
  launchCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  launchIconWrap: {
    width: 240,
    height: 72,
    borderRadius: 20,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  launchLogoImage: {
    width: '100%',
    height: '100%',
  },
  launchSubtitle: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    maxWidth: 260,
    marginTop: spacing.xs,
  },
  launchSpinner: {
    marginTop: spacing.md,
  },
  splashContent: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xxl,
  },
  splashContentCompact: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xl,
  },
  splashCanvas: {
    gap: spacing.lg,
    position: 'relative',
  },
  splashOrbTop: {
    position: 'absolute',
    top: -30,
    right: -10,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(52, 87, 213, 0.10)',
  },
  splashOrbTopCompact: {
    width: 140,
    height: 140,
    borderRadius: 70,
    top: -20,
    right: -20,
  },
  splashOrbBottom: {
    position: 'absolute',
    left: -40,
    top: 180,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(34, 197, 94, 0.08)',
  },
  splashOrbBottomCompact: {
    width: 92,
    height: 92,
    borderRadius: 46,
    left: -26,
    top: 150,
  },
  brandLockup: {
    paddingTop: spacing.md,
    gap: spacing.md,
  },
  brandBadge: {
    alignSelf: 'flex-start',
    width: 240,
    height: 72,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
    ...shadows.card,
  },
  brandBadgeGlow: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    top: -64,
    left: 16,
    backgroundColor: 'rgba(52, 87, 213, 0.35)',
  },
  brandBadgeNarrow: {
    width: 214,
    height: 64,
  },
  brandLogoImage: {
    width: '100%',
    height: '100%',
  },
  splashTitle: {
    fontFamily: typography.title.fontFamily,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: colors.text,
    maxWidth: 360,
  },
  splashTitleCompact: {
    fontSize: 30,
    lineHeight: 36,
    maxWidth: '100%',
  },
  splashTitleNarrow: {
    fontSize: 28,
    lineHeight: 34,
  },
  splashSubtitle: {
    ...typography.body,
    color: colors.textMuted,
    maxWidth: 360,
  },
  splashTitleAccent: {
    color: colors.primary,
  },
  splashPromisePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(52, 87, 213, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(52, 87, 213, 0.12)',
    marginTop: spacing.xs,
  },
  splashPromiseText: {
    ...typography.captionStrong,
    color: colors.primary,
  },
  splashFeatureGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  splashFeatureGridCompact: {
    gap: spacing.xs,
  },
  splashFeatureTile: {
    flex: 1,
    minHeight: 104,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  splashFeatureTileCompact: {
    minHeight: 96,
    paddingHorizontal: spacing.xs,
  },
  splashFeatureTilePrimary: {
    backgroundColor: 'rgba(52, 87, 213, 0.07)',
    borderColor: 'rgba(52, 87, 213, 0.16)',
  },
  splashFeatureTileWarm: {
    backgroundColor: 'rgba(224, 122, 95, 0.09)',
    borderColor: 'rgba(224, 122, 95, 0.18)',
  },
  splashFeatureTileAmber: {
    backgroundColor: 'rgba(245, 158, 11, 0.09)',
    borderColor: 'rgba(245, 158, 11, 0.18)',
  },
  splashFeatureIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashFeatureIconPrimary: {
    backgroundColor: 'rgba(52, 87, 213, 0.12)',
  },
  splashFeatureIconWarm: {
    backgroundColor: 'rgba(224, 122, 95, 0.14)',
  },
  splashFeatureIconAmber: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
  },
  splashFeatureTitle: {
    ...typography.bodyStrong,
    color: colors.text,
    textAlign: 'center',
  },
  splashFeatureSubtitle: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
  splashFeatureSubtitleCompact: {
    fontSize: 11,
    lineHeight: 15,
  },
  collage: {
    gap: spacing.md,
  },
  collageCard: {
    overflow: 'hidden',
    borderWidth: 0,
  },
  collageCardPrimary: {
    height: 276,
    borderRadius: radius.xl,
    backgroundColor: colors.gray200,
  },
  collageImageLarge: {
    width: '100%',
    height: '100%',
    justifyContent: 'flex-start',
    padding: spacing.lg,
  },
  collageHeroImage: {
    borderRadius: radius.xl,
  },
  collageHeroMetricRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  collageHeroMetric: {
    flex: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    gap: 6,
  },
  collageHeroMetricValue: {
    ...typography.bodyStrong,
    color: colors.white,
  },
  collageHeroMetricLabel: {
    ...typography.caption,
    color: 'rgba(255,255,255,0.82)',
  },
  collageHeroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  collageHeroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  collageHeroPillText: {
    ...typography.captionStrong,
    color: colors.white,
  },
  collageHeroLive: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(15, 23, 42, 0.24)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  collageHeroLiveDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
    backgroundColor: colors.accentAmber,
  },
  collageHeroLiveText: {
    ...typography.captionStrong,
    color: colors.white,
  },
  collageOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 120,
  },
  collageCopy: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.lg,
  },
  collageEyebrow: {
    ...typography.captionStrong,
    color: 'rgba(255,255,255,0.88)',
    marginBottom: 4,
  },
  collageTitle: {
    ...typography.h2,
    color: colors.white,
  },
  collageBody: {
    ...typography.caption,
    color: 'rgba(255,255,255,0.84)',
    maxWidth: 230,
    marginTop: 5,
  },
  collageSecondaryRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  collageSecondaryRowCompact: {
    gap: spacing.sm,
  },
  collageInfoCard: {
    flex: 1,
    borderWidth: 0,
    overflow: 'hidden',
    padding: spacing.md,
  },
  collageInfoCardImageWrap: {
    flex: 1,
    minHeight: 160,
    borderRadius: radius.xl,
    overflow: 'hidden',
    padding: 0,
    backgroundColor: colors.gray200,
    position: 'relative',
  },
  collageInfoCardImageWrapCompact: {
    minHeight: 148,
  },
  collageStreakBgImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
    borderRadius: radius.xl,
  },
  collageInfoInner: {
    flex: 1,
    padding: spacing.md,
    justifyContent: 'flex-start',
  },
  collageInfoBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.22)',
    marginBottom: spacing.md,
  },
  collageInfoBadgeText: {
    ...typography.captionStrong,
    color: colors.white,
  },
  collageInfoMetricRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    marginBottom: 6,
  },
  collageInfoTitle: {
    fontFamily: typography.title.fontFamily,
    fontSize: 34,
    lineHeight: 38,
    fontWeight: '700',
    letterSpacing: -0.3,
    color: colors.white,
  },
  collageInfoTitleCompact: {
    fontSize: 30,
    lineHeight: 34,
  },
  collageInfoUnit: {
    ...typography.bodyStrong,
    color: 'rgba(255,255,255,0.9)',
    marginBottom: 5,
  },
  collageInfoSubtitle: {
    ...typography.body,
    color: 'rgba(255,255,255,0.84)',
    maxWidth: 160,
  },
  collageMiniCard: {
    width: 132,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  collageMiniCardCompact: {
    width: 120,
    padding: spacing.xs,
  },
  collageMiniPreview: {
    width: '100%',
    height: 92,
    overflow: 'hidden',
  },
  collageMiniPreviewImage: {
    borderRadius: radius.md,
    backgroundColor: colors.gray100,
  },
  collageMiniIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  collageMiniTitle: {
    ...typography.captionStrong,
    color: colors.text,
  },
  collageMiniBody: {
    ...typography.caption,
    color: colors.textMuted,
  },
  featurePoint: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  featurePointIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featurePointLabel: {
    ...typography.captionStrong,
    color: colors.text,
    textAlign: 'center',
  },
  splashActionStack: {
    gap: spacing.md,
    paddingTop: spacing.sm,
  },
  authContent: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xxl,
    gap: spacing.lg,
  },
  authContentCompact: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xl,
  },
  authHero: {
    gap: spacing.md,
  },
  authBackRow: {
    marginLeft: -6,
  },
  authBadge: {
    alignSelf: 'flex-start',
    width: 180,
    height: 54,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 18,
    overflow: 'hidden',
  },
  authBadgeLogo: {
    width: '100%',
    height: '100%',
  },
  authTitle: {
    fontFamily: typography.title.fontFamily,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '700',
    letterSpacing: -0.35,
    color: colors.text,
  },
  authTitleCompact: {
    fontSize: 28,
    lineHeight: 34,
  },
  authSubtitle: {
    ...typography.body,
    color: colors.textMuted,
  },
  authAccentCard: {
    overflow: 'hidden',
    borderWidth: 0,
  },
  authAccentGradient: {
    padding: spacing.lg,
  },
  authAccentBlobTop: {
    position: 'absolute',
    top: -28,
    right: -12,
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  authAccentBlobBottom: {
    position: 'absolute',
    left: -24,
    bottom: -30,
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  authAccentTitle: {
    ...typography.h2,
    color: colors.white,
    marginBottom: 4,
  },
  authAccentSubtitle: {
    ...typography.body,
    color: 'rgba(255,255,255,0.85)',
    marginBottom: spacing.lg,
    maxWidth: 260,
  },
  authAccentStats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  miniStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  miniStatText: {
    ...typography.captionStrong,
    color: colors.white,
  },
  formCard: {
    padding: spacing.lg,
    gap: spacing.md,
    marginBottom: spacing.xxl,
  },
  formHeaderBlock: {
    gap: 4,
  },
  formHeroTitle: {
    ...typography.h2,
    color: colors.text,
  },
  formHeroSubtitle: {
    ...typography.body,
    color: colors.textMuted,
  },
  dialogSubtitle: {
    ...typography.body,
    color: colors.textMuted,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  errorCard: {
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4,
  },
  errorTitle: {
    ...typography.bodyStrong,
    color: colors.danger,
  },
  errorMessage: {
    ...typography.body,
    color: '#991B1B',
  },
  formFooter: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingTop: spacing.sm,
  },
  formFooterText: {
    ...typography.body,
    color: colors.textMuted,
  },
  formFooterLink: {
    ...typography.bodyStrong,
    color: colors.primary,
  },
  dialogButtonRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  termsLinkRow: {
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.primarySoft,
  },
});
