import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ImageBackground,
  KeyboardAvoidingView,
  Platform,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  AtSign,
  Footprints,
  Lock,
  Mail,
  MapPin,
  User,
  Users,
} from 'lucide-react-native';
import { DEFAULT_AVATAR_URI } from '../defaults';
import {
  isUserProfileRowDeleted,
  publicUserRowToProfile,
  type PublicUserRow,
} from '../lib/authProfile';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { colors, gradients, radius, shadows, spacing, typography } from '../theme';
import { UserProfile } from '../types';
import { AppButton, Badge, Card, InputField, ToggleRow } from '../ui';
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
          <Text style={styles.launchSubtitle}>Loading buddies</Text>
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

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.splashContent}
      showsVerticalScrollIndicator={false}
    >
        <View style={styles.splashCanvas}>
          <View style={styles.splashOrbTop} />
          <View style={styles.splashOrbBottom} />

        <View style={styles.brandLockup}>
          <View style={styles.brandBadge}>
            <Image
              source={BRAND_LOGO_IMAGE}
              resizeMode="cover"
              style={styles.brandLogoImage}
            />
          </View>
          <Text style={styles.splashTitle}>Every walk, post, and pet moment in one place.</Text>
          <Text style={styles.splashSubtitle}>
            Share your feed, track adventures, find nearby buddies, and discover pet-friendly places with the same warm, polished Pawchio vibe.
          </Text>
        </View>

        <View style={styles.featurePills}>
          <Badge label="Track every walk" variant="outline" />
          <Badge label="Find buddy meetups" variant="outline" />
          <Badge label="Pet-friendly map" variant="outline" />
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
                  <Text style={styles.collageHeroMetricLabel}>Buddy matching</Text>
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
            </View>
          </View>

          <View style={styles.collageSecondaryRow}>
            <View style={[styles.collageInfoCard, styles.collageInfoCardImageWrap]}>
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
                  <Text style={styles.collageInfoTitle}>
                    {displayedWeeklyDistanceKm.toFixed(1)}
                  </Text>
                  <Text style={styles.collageInfoUnit}>km</Text>
                </View>
                <Text style={styles.collageInfoSubtitle}>
                  This week with your walking streak alive.
                </Text>
              </View>
            </View>

            <Card style={styles.collageMiniCard}>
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
                As soon as your community starts posting, local buddies and places show up here.
              </Text>
            </Card>
          </View>
        </View>

        <View style={styles.splashActionStack}>
          <AppButton label="Create your account" size="lg" fullWidth onPress={onSignup} />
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
        setError(mapAuthError(authError?.message ?? 'Could not sign in.'));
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
        .select('*')
        .eq('id', authData.user.id)
        .maybeSingle();

      if (profileError || !row) {
        setError(
          profileError?.message ??
            'No profile row found. Run the SQL migration for public.users in Supabase, or sign up first.',
        );
        return;
      }

      if (isUserProfileRowDeleted(row as PublicUserRow)) {
        await supabase.auth.signOut({ scope: 'local' });
        setError('This account has been deleted. Contact support if you need help.');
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
      subtitle="Log in to jump back into your feed, walking stats, and nearby pet community."
      accentTitle="Login"
      accentSubtitle="Pick up where you left off"
    >
      <Card style={styles.formCard}>
        <View style={styles.formHeaderBlock}>
          <Text style={styles.formHeroTitle}>Log In</Text>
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
        />

        <ToggleRow
          title="Keep me signed in"
          description={rememberMe ? 'Pawchio will remember this session on this device.' : 'You will start from the splash page next time.'}
          value={rememberMe}
          onValueChange={setRememberMe}
        />

        <AppButton
          label={isSubmitting ? 'Signing in…' : 'Log In'}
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
      password: password.trim(),
    });

    if (signUpError || !signUpData.user) {
      setIsSubmitting(false);
      setError(mapAuthError(signUpError?.message ?? 'Could not create account.'));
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
      username: username.trim(),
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
      setError(insertError.message ?? 'Could not save your profile.');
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
      subtitle="Set up your account and step into the same playful, community-first experience across feed, walks, and local discovery."
      accentTitle="Sign Up"
      accentSubtitle="Join the pet community"
    >
      <Card style={styles.formCard}>
        <View style={styles.formHeaderBlock}>
          <Text style={styles.formHeroTitle}>Create Account</Text>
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
        />

        <InputField
          label="Username"
          value={username}
          onChangeText={(value) => {
            setUsername(value);
            if (error) setError(null);
          }}
          placeholder="tailor_and_buddy"
          icon={<AtSign size={16} color={colors.textSoft} />}
          autoCapitalize="none"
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
        />

        <AppButton
          label={isSubmitting ? 'Creating account…' : 'Create Account'}
          size="lg"
          fullWidth
          disabled={isSubmitting}
          onPress={handleSubmit}
        />

        <View style={styles.formFooter}>
          <Text style={styles.formFooterText}>Already have an account?</Text>
          <Pressable onPress={onShowLogin} style={({ pressed }) => [pressed && { opacity: 0.72 }]}>
            <Text style={styles.formFooterLink}>Log in instead</Text>
          </Pressable>
        </View>
      </Card>
    </AuthFormLayout>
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
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.authContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.authHero}>
          <View style={styles.authBackRow}>
            <AppButton
              variant="ghost"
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
          <Text style={styles.authTitle}>{title}</Text>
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

function AuthErrorCard({ message }: { message: string }) {
  return (
    <View style={styles.errorCard}>
      <Text style={styles.errorTitle}>Please check a few details</Text>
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
    return 'Could not reach the server. Check your connection and try again.';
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
  if (password.trim().length < 6) {
    return 'Password should be at least 6 characters.';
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
  if (!username.trim()) {
    return 'Choose a username for your profile.';
  }
  if (!/\S+@\S+\.\S+/.test(email.trim())) {
    return 'Enter a valid email address.';
  }
  if (password.trim().length < 8) {
    return 'Create a password with at least 8 characters.';
  }
  if (password !== confirmPassword) {
    return 'Passwords do not match yet.';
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
  splashOrbBottom: {
    position: 'absolute',
    left: -40,
    top: 180,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(34, 197, 94, 0.08)',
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
    ...shadows.card,
  },
  brandLogoImage: {
    width: '100%',
    height: '100%',
  },
  splashTitle: {
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '700',
    color: colors.text,
    maxWidth: 360,
  },
  splashSubtitle: {
    ...typography.body,
    color: colors.textMuted,
    maxWidth: 360,
  },
  featurePills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  collage: {
    gap: spacing.md,
  },
  collageCard: {
    overflow: 'hidden',
    borderWidth: 0,
  },
  collageCardPrimary: {
    height: 260,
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
  collageSecondaryRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  collageInfoCard: {
    flex: 1,
    borderWidth: 0,
    overflow: 'hidden',
    padding: spacing.md,
  },
  collageInfoCardImageWrap: {
    flex: 1,
    minHeight: 156,
    borderRadius: radius.xl,
    overflow: 'hidden',
    padding: 0,
    backgroundColor: colors.gray200,
    position: 'relative',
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
    fontSize: 34,
    lineHeight: 38,
    fontWeight: '700',
    color: colors.white,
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
    width: 130,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  collageMiniPreview: {
    width: '100%',
    height: 88,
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
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '700',
    color: colors.text,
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
});
