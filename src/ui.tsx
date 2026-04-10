import React, { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  KeyboardTypeOptions,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  X,
} from 'lucide-react-native';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient as SvgLinearGradient,
  G,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { colors, fonts, gradients, layout, platform, radius, shadows, spacing, typography } from './theme';
import { ChartPoint, EnvironmentStyle } from './types';
import { DEFAULT_ENVIRONMENT_STYLE } from './environmentStyles';
import { subscribeAppNotice, type AppNoticePayload } from './noticeBus';

export interface SelectOption {
  label: string;
  value: string;
}

const BRAND_LOGO_IMAGE = require('./assets/brand-logo.png');
const APP_LOGO_IMAGE = require('./assets/app-logo.png');
const COMPACT_VIEWPORT_WIDTH = 360;
const NARROW_VIEWPORT_WIDTH = 340;

const defaultBodyTextStyle = StyleSheet.flatten([{ fontFamily: fonts.body }]);

// Give all unstyled text/input fields a quieter, more editorial body font.
// Individual display styles still opt into the serif font via typography tokens.
const textComponent = Text as any;
const textInputComponent = TextInput as any;
textComponent.defaultProps = {
  ...(textComponent.defaultProps ?? {}),
  style: StyleSheet.flatten([textComponent.defaultProps?.style, defaultBodyTextStyle]),
};
textInputComponent.defaultProps = {
  ...(textInputComponent.defaultProps ?? {}),
  style: StyleSheet.flatten([textInputComponent.defaultProps?.style, defaultBodyTextStyle]),
};

function useResponsiveViewport() {
  const { width } = useWindowDimensions();
  const boundedWidth = Math.min(width, layout.frameMaxWidth);
  return {
    viewportWidth: boundedWidth,
    isCompact: boundedWidth < COMPACT_VIEWPORT_WIDTH,
    isNarrow: boundedWidth < NARROW_VIEWPORT_WIDTH,
  };
}

function useKeyboardInset() {
  const [keyboardInset, setKeyboardInset] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = Keyboard.addListener(showEvent, (event) => {
      setKeyboardInset(event.endCoordinates?.height ?? 0);
    });
    const onHide = Keyboard.addListener(hideEvent, () => {
      setKeyboardInset(0);
    });

    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, []);

  return keyboardInset;
}

export function AppRoot({
  children,
  environmentStyle = DEFAULT_ENVIRONMENT_STYLE,
}: {
  children: ReactNode;
  environmentStyle?: EnvironmentStyle;
}) {
  const { viewportWidth } = useResponsiveViewport();
  const [notice, setNotice] = useState<AppNoticePayload | null>(null);
  const environmentPalette = ENVIRONMENT_PALETTES[environmentStyle];

  useEffect(() => {
    return subscribeAppNotice((payload) => {
      setNotice(payload);
    });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(null), 3200);
    return () => clearTimeout(timeout);
  }, [notice]);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top']}>
        <LinearGradient colors={environmentPalette.shellGradient} style={styles.rootGradient}>
          {!platform.isWeb ? <AmbientBackdrop environmentStyle={environmentStyle} /> : null}
          <View style={[styles.phoneFrame, { maxWidth: viewportWidth }]}>
            {children}
            {notice ? (
              <View style={styles.noticeToast} pointerEvents="box-none">
                <View style={styles.noticeCard}>
                  <Text style={styles.noticeTitle}>{notice.title}</Text>
                  <Text style={styles.noticeMessage}>{notice.message}</Text>
                </View>
              </View>
            ) : null}
          </View>
        </LinearGradient>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function AmbientBackdrop({ environmentStyle }: { environmentStyle: EnvironmentStyle }) {
  const primaryDrift = useRef(new Animated.Value(0)).current;
  const warmDrift = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const palette = ENVIRONMENT_PALETTES[environmentStyle];

  useEffect(() => {
    const primaryLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(primaryDrift, {
          toValue: 1,
          duration: 12000,
          useNativeDriver: true,
        }),
        Animated.timing(primaryDrift, {
          toValue: 0,
          duration: 12000,
          useNativeDriver: true,
        }),
      ]),
    );
    const warmLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(warmDrift, {
          toValue: 1,
          duration: 14500,
          useNativeDriver: true,
        }),
        Animated.timing(warmDrift, {
          toValue: 0,
          duration: 14500,
          useNativeDriver: true,
        }),
      ]),
    );
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 5200,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 5200,
          useNativeDriver: true,
        }),
      ]),
    );

    primaryLoop.start();
    warmLoop.start();
    pulseLoop.start();

    return () => {
      primaryLoop.stop();
      warmLoop.stop();
      pulseLoop.stop();
    };
  }, [primaryDrift, pulse, warmDrift]);

  return (
    <View pointerEvents="none" style={styles.ambientBackdrop}>
      <Animated.View
        style={[
          styles.ambientOrb,
          styles.ambientOrbPrimary,
          {
            backgroundColor: palette.primaryOrbColor,
            opacity: pulse.interpolate({
              inputRange: [0, 1],
              outputRange: [0.38, 0.64],
            }),
            transform: [
              {
                translateX: primaryDrift.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-24, 18],
                }),
              },
              {
                translateY: primaryDrift.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-10, 16],
                }),
              },
              {
                scale: pulse.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.96, 1.04],
                }),
              },
            ],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.ambientOrb,
          styles.ambientOrbWarm,
          {
            backgroundColor: palette.warmOrbColor,
            opacity: warmDrift.interpolate({
              inputRange: [0, 1],
              outputRange: [0.24, 0.42],
            }),
            transform: [
              {
                translateX: warmDrift.interpolate({
                  inputRange: [0, 1],
                  outputRange: [18, -22],
                }),
              },
              {
                translateY: warmDrift.interpolate({
                  inputRange: [0, 1],
                  outputRange: [20, -18],
                }),
              },
              {
                scale: warmDrift.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.98, 1.05],
                }),
              },
            ],
          },
        ]}
      />
    </View>
  );
}

type MobileHeaderVariant = 'app' | 'section';

function MobileHeaderBackdrop({ variant }: { variant: MobileHeaderVariant }) {
  const isApp = variant === 'app';

  return (
    <View pointerEvents="none" style={styles.headerBackdrop}>
      <LinearGradient
        colors={
          isApp
            ? ['rgba(255,255,255,0.99)', 'rgba(250,252,255,0.98)', 'rgba(246,248,255,0.97)']
            : ['rgba(255,255,255,0.98)', 'rgba(251,252,255,0.97)', 'rgba(247,249,255,0.95)']
        }
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />
      <LinearGradient
        colors={
          isApp
            ? ['rgba(52, 87, 213, 0.10)', 'rgba(52, 87, 213, 0.03)', 'rgba(255,255,255,0.00)']
            : ['rgba(52, 87, 213, 0.07)', 'rgba(52, 87, 213, 0.02)', 'rgba(255,255,255,0.00)']
        }
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        pointerEvents="none"
        style={StyleSheet.absoluteFillObject}
      />
      <View
        pointerEvents="none"
        style={[
          styles.headerTopRule,
          isApp ? styles.headerTopRuleApp : styles.headerTopRuleSection,
        ]}
      />
      <View
        pointerEvents="none"
        style={styles.headerBottomRule}
      />
    </View>
  );
}

export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const reveal = useRef(new Animated.Value(platform.isWeb ? 1 : 0)).current;

  useEffect(() => {
    if (platform.isWeb) {
      return;
    }
    Animated.timing(reveal, {
      toValue: 1,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [reveal]);

  if (platform.isWeb) {
    return <View style={[styles.card, style]}>{children}</View>;
  }

  return (
    <Animated.View
      style={[
        styles.card,
        styles.cardMobile,
        {
          opacity: reveal,
          transform: [
            {
              translateY: reveal.interpolate({
                inputRange: [0, 1],
                outputRange: [10, 0],
              }),
            },
            {
              scale: reveal.interpolate({
                inputRange: [0, 1],
                outputRange: [0.985, 1],
              }),
            },
          ],
        },
        style,
      ]}
    >
      {!platform.isWeb ? (
        <LinearGradient
          colors={[
            'rgba(52, 87, 213, 0.10)',
            'rgba(255, 255, 255, 0.04)',
            'rgba(224, 122, 95, 0.06)',
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          pointerEvents="none"
          style={StyleSheet.absoluteFillObject}
        />
      ) : null}
      {children}
    </Animated.View>
  );
}

export function LoadingStateCard({
  title = 'Loading',
  style,
}: {
  title?: string;
  message?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const pulse = useRef(new Animated.Value(0.6)).current;
  const dotAnims = useRef([
    new Animated.Value(0.35),
    new Animated.Value(0.35),
    new Animated.Value(0.35),
  ]).current;

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.6,
          duration: 900,
          useNativeDriver: true,
        }),
      ]),
    );
    const dotSequence = dotAnims.map((dot) =>
      Animated.sequence([
        Animated.timing(dot, {
          toValue: 1,
          duration: 260,
          useNativeDriver: true,
        }),
        Animated.timing(dot, {
          toValue: 0.35,
          duration: 260,
          useNativeDriver: true,
        }),
      ]),
    );
    const dotLoop = Animated.loop(Animated.stagger(130, dotSequence));

    pulseLoop.start();
    dotLoop.start();

    return () => {
      pulseLoop.stop();
      dotLoop.stop();
    };
  }, [dotAnims, pulse]);

  return (
    <View style={[styles.loadingCard, style]}>
      <Animated.View style={[styles.loadingLogoBox, { opacity: pulse }]}>
        <Image
          source={BRAND_LOGO_IMAGE}
          style={styles.loadingLogoImage}
          resizeMode="contain"
        />
      </Animated.View>

      <View style={styles.loadingDotsRow}>
        {dotAnims.map((dot, index) => (
          <Animated.View
            key={`loading-dot-${index}`}
            style={[
              styles.loadingDot,
              {
                opacity: dot,
                transform: [
                  {
                    scale: dot.interpolate({
                      inputRange: [0.35, 1],
                      outputRange: [0.82, 1.08],
                    }),
                  },
                ],
              },
            ]}
          />
        ))}
      </View>

      <Text style={styles.loadingTitle}>{title}</Text>
    </View>
  );
}

export function ScreenScrollView({
  children,
  backgroundColor = colors.background,
  contentContainerStyle,
  stickyHeaderIndices,
  onScroll,
}: {
  children: ReactNode;
  backgroundColor?: string;
  contentContainerStyle?: StyleProp<ViewStyle>;
  stickyHeaderIndices?: number[];
  onScroll?: (event: any) => void;
}) {
  const { isCompact } = useResponsiveViewport();
  const keyboardInset = useKeyboardInset();
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 6 : 0}
    >
      <Pressable style={styles.screen} onPress={Keyboard.dismiss}>
        <ScrollView
          style={[
            styles.screen,
            isCompact && styles.screenCompact,
            {
              backgroundColor: platform.isWeb ? backgroundColor : colors.backgroundAlt,
            },
          ]}
          contentContainerStyle={[
            styles.screenContent,
            {
              flexGrow: 1,
              paddingBottom: layout.contentBottomInset + keyboardInset,
            },
            contentContainerStyle,
          ]}
          stickyHeaderIndices={stickyHeaderIndices}
          onScroll={onScroll}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

export function SectionHeader({
  title,
  subtitle,
  left,
  right,
  sticky = false,
  compact = false,
}: {
  title: string;
  subtitle?: string;
  left?: ReactNode;
  right?: ReactNode;
  sticky?: boolean;
  compact?: boolean;
}) {
  const { isCompact } = useResponsiveViewport();
  return (
    <View
      style={[
        styles.sectionHeader,
        isCompact && styles.sectionHeaderCompact,
        sticky && styles.stickySurface,
        compact && { paddingVertical: 12 },
      ]}
    >
      {!platform.isWeb ? <MobileHeaderBackdrop variant="section" /> : null}
      <View style={styles.sectionHeaderRow}>
        <View
          style={[
            styles.sectionHeaderSide,
            isCompact && styles.sectionHeaderSideCompact,
            { alignItems: 'flex-start' },
          ]}
        >
          {left}
        </View>
        <View style={styles.sectionHeaderCenter}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
        </View>
        <View
          style={[
            styles.sectionHeaderSide,
            isCompact && styles.sectionHeaderSideCompact,
            { alignItems: 'flex-end' },
          ]}
        >
          {right}
        </View>
      </View>
    </View>
  );
}

export function AppHeader({
  left,
  title,
  subtitle,
  right,
  body,
  brandLogo = false,
  style,
  bodyStyle,
}: {
  left?: ReactNode;
  title?: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  body?: ReactNode;
  brandLogo?: boolean;
  style?: StyleProp<ViewStyle>;
  bodyStyle?: StyleProp<ViewStyle>;
}) {
  const { isCompact } = useResponsiveViewport();
  const leftSideStyle = brandLogo
    ? isCompact
      ? styles.appHeaderBrandSideCompact
      : styles.appHeaderBrandSide
    : isCompact
      ? styles.appHeaderSideCompact
      : styles.appHeaderSide;
  const rightSideStyle = brandLogo
    ? styles.appHeaderActionSide
    : isCompact
      ? styles.appHeaderSideCompact
      : styles.appHeaderSide;

  return (
    <View style={[styles.appHeader, isCompact && styles.appHeaderCompact, style]}>
      {!platform.isWeb ? <MobileHeaderBackdrop variant="app" /> : null}
      <View style={styles.appHeaderRow}>
        <View style={leftSideStyle}>
          {left ? (
            left
          ) : brandLogo ? (
            <Image
              source={BRAND_LOGO_IMAGE}
              resizeMode="contain"
              style={[
                styles.appHeaderBrandLogo,
                isCompact && styles.appHeaderBrandLogoCompact,
              ]}
              accessibilityLabel="Pawchio logo"
            />
          ) : null}
        </View>
        <View style={styles.appHeaderCenter}>
          {typeof title === 'string' ? (
            <Text
              style={styles.appHeaderTitle}
              numberOfLines={1}
              ellipsizeMode="tail"
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {title}
            </Text>
          ) : (
            title
          )}
          {typeof subtitle === 'string' ? (
            <Text style={styles.appHeaderSubtitle}>{subtitle}</Text>
          ) : (
            subtitle
          )}
        </View>
        <View style={[rightSideStyle, styles.appHeaderSideRight]}>
          {right}
        </View>
      </View>
      {body ? <View style={[styles.appHeaderBody, bodyStyle]}>{body}</View> : null}
    </View>
  );
}

export function AppButton({
  label,
  onPress,
  icon,
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  disabled = false,
  loading = false,
  style,
  textStyle,
}: {
  label?: string;
  onPress?: () => void;
  icon?: ReactNode;
  variant?: 'primary' | 'outline' | 'ghost' | 'secondary' | 'danger' | 'header';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  fullWidth?: boolean;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}) {
  const { isCompact } = useResponsiveViewport();
  const palette = buttonPalettes[variant];
  const isPrimary = variant === 'primary';
  const isHeader = variant === 'header';
  const variantSizeStyle =
    isHeader
      ? size === 'icon'
        ? styles.buttonHeaderIcon
        : styles.buttonHeaderCompact
      : isPrimary
        ? styles.buttonPrimaryProminent
        : null;
  const sizeStyle =
    size === 'sm'
      ? styles.buttonSm
      : size === 'lg'
        ? styles.buttonLg
        : size === 'icon'
          ? styles.buttonIcon
          : styles.buttonMd;

  return (
    <Pressable
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.buttonBase,
        sizeStyle,
        isCompact && !isHeader && styles.buttonCompact,
        isCompact && size === 'icon' && styles.buttonIconCompact,
        {
          backgroundColor:
            isPrimary && !platform.isWeb ? 'transparent' : palette.backgroundColor,
          borderColor:
            isPrimary && !platform.isWeb ? 'transparent' : palette.borderColor,
          borderWidth: isPrimary && !platform.isWeb ? 0 : 1,
        },
        fullWidth && { width: '100%' },
        (disabled || loading) && { opacity: 0.5 },
        !(disabled || loading) && pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
        variantSizeStyle,
        isPrimary && !platform.isWeb && styles.buttonPrimaryNative,
        isHeader && styles.buttonHeader,
        style,
      ]}
    >
      {isPrimary && !platform.isWeb ? (
        <LinearGradient
          colors={[colors.primary, colors.primaryDark]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          pointerEvents="none"
          style={StyleSheet.absoluteFillObject}
        />
      ) : null}
      {loading ? <ActivityIndicator size="small" color={palette.textColor} /> : icon}
      {label ? (
        <Text
          style={[
            styles.buttonLabel,
            { color: palette.textColor },
            isCompact && styles.buttonLabelCompact,
            isPrimary && styles.buttonLabelPrimary,
            size === 'sm' && styles.buttonLabelSm,
            textStyle,
          ]}
        >
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}

export function Chip({
  label,
  active = false,
  onPress,
  icon,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  icon?: ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        active ? styles.chipActive : styles.chipInactive,
        pressed && { opacity: 0.9 },
      ]}
    >
      {icon}
      <Text style={[styles.chipLabel, active && styles.chipLabelActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Badge({
  label,
  variant = 'secondary',
  style,
}: {
  label: string;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger';
  style?: StyleProp<ViewStyle>;
}) {
  const palette = badgePalettes[variant];
  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: palette.backgroundColor,
          borderColor: palette.borderColor,
        },
        style,
      ]}
    >
      <Text style={[styles.badgeLabel, { color: palette.textColor }]}>
        {label}
      </Text>
    </View>
  );
}

export function Avatar({
  uri,
  label,
  size = 40,
  borderColor = colors.primaryBorder,
}: {
  uri?: string;
  label: string;
  size?: number;
  borderColor?: string;
}) {
  const [hasError, setHasError] = useState(false);
  const initials = useMemo(() => getAvatarInitials(label), [label]);
  const accessibleLabel = label.trim() ? `${label.trim()} avatar` : 'Avatar';

  useEffect(() => {
    setHasError(false);
  }, [uri]);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibleLabel}
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderColor,
          borderRadius: size / 2,
        },
      ]}
      >
      {!hasError && uri ? (
        // eslint-disable-next-line react-native/no-inline-styles
        <View style={{ flex: 1, borderRadius: size / 2, overflow: 'hidden' }}>
          <ImageView uri={uri} style={{ width: size, height: size }} onError={() => setHasError(true)} />
        </View>
      ) : (
        <View
          style={[
            styles.avatarFallback,
            { borderRadius: size / 2, width: size, height: size },
          ]}
        >
          <LinearGradient
            colors={[
              'rgba(52, 87, 213, 0.18)',
              'rgba(255, 255, 255, 0.92)',
              'rgba(224, 122, 95, 0.14)',
            ]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            pointerEvents="none"
            style={StyleSheet.absoluteFillObject}
          />
          <View
            pointerEvents="none"
            style={[
              styles.avatarFallbackRing,
              {
                width: Math.max(24, size * 0.74),
                height: Math.max(24, size * 0.74),
                borderRadius: Math.max(12, size * 0.37),
              },
            ]}
          />
          {initials ? (
            <Text
              style={[
                styles.avatarInitials,
                {
                  fontSize: Math.max(12, Math.round(size * 0.34)),
                  lineHeight: Math.max(14, Math.round(size * 0.34)),
                  letterSpacing: size >= 64 ? -0.6 : -0.3,
                },
              ]}
            >
              {initials}
            </Text>
          ) : (
            <DefaultAvatarGraphic size={size} />
          )}
        </View>
      )}
    </View>
  );
}

function getAvatarInitials(label: string) {
  const compact = label
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (!compact.length) {
    return '';
  }

  const nextInitials =
    compact.length >= 2
      ? `${compact[0][0] ?? ''}${compact[1][0] ?? ''}`
      : (compact[0] ?? '').slice(0, 2);

  return nextInitials.toUpperCase();
}

function DefaultAvatarGraphic({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" preserveAspectRatio="xMidYMid meet">
      <Circle cx="32" cy="32" r="32" fill={colors.primarySoft} />
      <G transform="translate(0 -2)">
        <Circle cx="32" cy="25" r="11" fill={colors.primary} />
        <Path
          d="M17 51.5c2.4-9.2 9.6-14.5 15-14.5s12.6 5.3 15 14.5"
          fill={colors.primary}
        />
        <Circle cx="26" cy="21" r="4.5" fill={colors.white} opacity={0.22} />
      </G>
      <Circle cx="32" cy="32" r="30.8" fill="none" stroke={colors.primaryBorder} strokeWidth={1.2} />
    </Svg>
  );
}

function ImageView({
  uri,
  style,
  onError,
}: {
  uri: string;
  style?: StyleProp<ViewStyle>;
  onError?: () => void;
}) {
  const RNImage = require('react-native').Image;
  return (
    <RNImage
      source={{ uri }}
      style={style}
      resizeMode="cover"
      onError={onError}
    />
  );
}

export function InputField({
  label,
  placeholder,
  value,
  onChangeText,
  onBlur,
  multiline = false,
  numberOfLines,
  icon,
  style,
  shellStyle,
  inputStyle,
  keyboardType,
  secureTextEntry = false,
  autoCapitalize = 'sentences',
  autoCorrect = false,
  editable = true,
  errorText,
  onSubmitEditing,
  returnKeyType,
  blurOnSubmit,
  inputRef,
}: {
  label?: string;
  placeholder?: string;
  value: string;
  onChangeText: (text: string) => void;
  onBlur?: () => void;
  multiline?: boolean;
  numberOfLines?: number;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  shellStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
  keyboardType?: KeyboardTypeOptions;
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoCorrect?: boolean;
  editable?: boolean;
  errorText?: string;
  onSubmitEditing?: TextInputProps['onSubmitEditing'];
  returnKeyType?: TextInputProps['returnKeyType'];
  blurOnSubmit?: TextInputProps['blurOnSubmit'];
  inputRef?: React.RefObject<TextInput | null>;
}) {
  const { isCompact } = useResponsiveViewport();
  return (
    <View style={[styles.fieldGroup, style]}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <View
        style={[
          styles.inputShell,
          isCompact && styles.inputShellCompact,
          multiline && styles.inputShellMultiline,
          errorText && styles.inputShellError,
          shellStyle,
        ]}
      >
        {icon ? <View style={styles.fieldIcon}>{icon}</View> : null}
        <TextInput
          ref={inputRef}
          placeholder={placeholder}
          placeholderTextColor={colors.textSoft}
          value={value}
          onChangeText={onChangeText}
          onBlur={onBlur}
          multiline={multiline}
          numberOfLines={numberOfLines}
          keyboardType={keyboardType}
          secureTextEntry={secureTextEntry}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          editable={editable}
          onSubmitEditing={onSubmitEditing}
          returnKeyType={returnKeyType}
          blurOnSubmit={blurOnSubmit}
          style={[
            styles.textInput,
            isCompact && styles.textInputCompact,
            multiline && styles.textAreaInput,
            icon ? { paddingLeft: 40 } : undefined,
            inputStyle,
          ]}
        />
      </View>
      {errorText ? <Text style={styles.fieldErrorText}>{errorText}</Text> : null}
    </View>
  );
}

export function SelectField({
  label,
  placeholder,
  value,
  onChange,
  options,
}: {
  label?: string;
  placeholder: string;
  value?: string;
  onChange: (value: string) => void;
  options: SelectOption[];
}) {
  const { isCompact } = useResponsiveViewport();
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

  return (
    <>
      <View style={styles.fieldGroup}>
        {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
        <Pressable
          onPress={() => setOpen(true)}
          style={({ pressed }) => [
            styles.selectShell,
            isCompact && styles.selectShellCompact,
            pressed && { opacity: 0.9 },
          ]}
        >
          <Text
            style={[
              styles.selectValue,
              !selected && { color: colors.textSoft },
            ]}
          >
            {selected?.label || placeholder}
          </Text>
          <ChevronDown size={18} color={colors.textSoft} />
        </Pressable>
      </View>

      <AppModal visible={open} onClose={() => setOpen(false)} presentation="center">
        <View style={styles.optionModalHeader}>
          <Text style={styles.optionModalTitle}>{label || 'Choose an option'}</Text>
          <AppButton
            icon={<X size={18} color={colors.textMuted} />}
            variant="ghost"
            size="icon"
            onPress={() => setOpen(false)}
          />
        </View>
        <View style={{ gap: spacing.sm }}>
          {options.map((option) => {
            const isSelected = option.value === value;
            return (
              <Pressable
                key={option.value}
                onPress={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                style={({ pressed }) => [
                  styles.optionRow,
                  isSelected && styles.optionRowSelected,
                  pressed && { opacity: 0.9 },
                ]}
              >
                <Text
                  style={[
                    styles.optionLabel,
                    isSelected && { color: colors.primary, fontWeight: '700' },
                  ]}
                >
                  {option.label}
                </Text>
                {isSelected ? <Check size={18} color={colors.primary} /> : null}
              </Pressable>
            );
          })}
        </View>
      </AppModal>
    </>
  );
}

export function ToggleRow({
  title,
  description,
  value,
  onValueChange,
}: {
  title: string;
  description: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  const toggleX = useMemo(() => new Animated.Value(value ? 1 : 0), []);

  useEffect(() => {
    Animated.timing(toggleX, {
      toValue: value ? 1 : 0,
      duration: 160,
      useNativeDriver: true,
    }).start();
  }, [toggleX, value]);

  const knobTranslateX = toggleX.interpolate({
    inputRange: [0, 1],
    outputRange: [2, 20],
  });

  return (
    <View style={styles.toggleRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.toggleTitle}>{title}</Text>
        <Text style={styles.toggleDescription}>{description}</Text>
      </View>
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: value }}
        onPress={() => onValueChange(!value)}
        style={({ pressed }) => [styles.togglePressable, pressed && { opacity: 0.9 }]}
      >
        <View
          style={[
            styles.toggleTrack,
            { backgroundColor: value ? colors.primary : colors.gray300 },
          ]}
        >
          <Animated.View
            style={[
              styles.toggleKnob,
              {
                transform: [{ translateX: knobTranslateX }],
              },
            ]}
          />
        </View>
      </Pressable>
    </View>
  );
}

export function SegmentedTabs<T extends string>({
  value,
  onChange,
  options,
  fullWidth = true,
  style,
}: {
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: string; icon?: ReactNode }>;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.segmented, fullWidth && { width: '100%' }, style]}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.segmentedItem,
              active && styles.segmentedItemActive,
              fullWidth && { flex: 1 },
              pressed && { opacity: 0.92 },
            ]}
          >
            {option.icon}
            <Text
              style={[
                styles.segmentedText,
                active && styles.segmentedTextActive,
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ProgressBar({
  progress,
  color = colors.primary,
  backgroundColor = colors.gray200,
  height = 8,
}: {
  progress: number;
  color?: string;
  backgroundColor?: string;
  height?: number;
}) {
  return (
    <View
      style={[
        styles.progressTrack,
        { backgroundColor, height, borderRadius: height / 2 },
      ]}
    >
      <View
        style={[
          styles.progressFill,
          {
            width: `${Math.min(Math.max(progress, 0), 100)}%`,
            backgroundColor: color,
            borderRadius: height / 2,
          },
        ]}
      />
    </View>
  );
}

export function StatTile({
  value,
  label,
  backgroundColor,
  textColor,
  style,
}: {
  value: string | number;
  label: string;
  backgroundColor: string;
  textColor: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.statTile, { backgroundColor }, style]}>
      <Text style={[styles.statTileValue, { color: textColor }]}>{value}</Text>
      <Text style={styles.statTileLabel}>{label}</Text>
    </View>
  );
}

export function AppModal({
  visible,
  onClose,
  children,
  presentation = 'sheet',
  scrollable = false,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  presentation?: 'sheet' | 'center';
  scrollable?: boolean;
}) {
  const { viewportWidth, isCompact } = useResponsiveViewport();
  const horizontalInset = isCompact ? spacing.sm : spacing.md;
  const modalMaxWidth = Math.max(
    260,
    Math.min(layout.frameMaxWidth - 12, viewportWidth - horizontalInset * 2),
  );
  const modalCard = (
    <View
      style={[
        styles.modalCard,
        { maxWidth: modalMaxWidth },
        presentation === 'sheet' ? styles.modalSheet : styles.modalCenter,
      ]}
    >
      {presentation === 'sheet' ? <View style={styles.modalHandle} /> : null}
      {children}
    </View>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.modalOverlay,
          {
            paddingHorizontal: horizontalInset,
            paddingVertical: horizontalInset,
          },
        ]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        {scrollable ? (
          <ScrollView
            style={styles.modalScrollViewport}
            contentContainerStyle={[
              styles.modalScrollViewportContent,
              presentation === 'sheet'
                ? styles.modalScrollViewportContentSheet
                : styles.modalScrollViewportContentCenter,
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {modalCard}
          </ScrollView>
        ) : (
          <View
            pointerEvents="box-none"
            style={[
              styles.modalViewport,
              presentation === 'sheet'
                ? styles.modalViewportSheet
                : styles.modalViewportCenter,
            ]}
          >
            {modalCard}
          </View>
        )}
      </View>
    </Modal>
  );
}

export function InfoBanner({
  icon,
  title,
  description,
  color = colors.primary,
  backgroundColor = colors.blueSoft,
  style,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  color?: string;
  backgroundColor?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Card
      style={[
        styles.infoBanner,
        { backgroundColor, borderColor: `${color}33` },
        style,
      ]}
    >
      {icon ? (
        <View style={[styles.infoBannerIcon, { backgroundColor: `${color}18` }]}>
          {icon}
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={styles.infoBannerTitle}>{title}</Text>
        <Text style={styles.infoBannerDescription}>{description}</Text>
      </View>
    </Card>
  );
}

export function MiniAreaChart({
  data,
  stroke,
  fillStart,
}: {
  data: ChartPoint[];
  stroke: string;
  fillStart: string;
}) {
  const chart = useMemo(() => buildChart(data, 280, 180, 24), [data]);
  return (
    <View>
      <Svg width="100%" height={210} viewBox="0 0 280 210">
        <Defs>
          <SvgLinearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={fillStart} stopOpacity="0.35" />
            <Stop offset="100%" stopColor={fillStart} stopOpacity="0.03" />
          </SvgLinearGradient>
        </Defs>
        {chart.gridLines.map((lineY, index) => (
          <Line
            key={index}
            x1="28"
            x2="264"
            y1={lineY}
            y2={lineY}
            stroke={colors.gray200}
            strokeDasharray="4 4"
          />
        ))}
        <Path d={chart.areaPath} fill="url(#areaGradient)" />
        <Path d={chart.linePath} fill="none" stroke={stroke} strokeWidth="3" />
        {chart.points.map((point, index) => (
          <Circle key={index} cx={point.x} cy={point.y} r="3.5" fill={stroke} />
        ))}
        {chart.labels.map((label, index) => (
          <SvgText
            key={label.text}
            x={label.x}
            y={196}
            fill={colors.textMuted}
            fontSize="11"
            textAnchor="middle"
          >
            {label.text}
          </SvgText>
        ))}
      </Svg>
    </View>
  );
}

export function MiniLineChart({
  data,
  stroke,
}: {
  data: ChartPoint[];
  stroke: string;
}) {
  const chart = useMemo(() => buildChart(data, 280, 180, 24), [data]);
  return (
    <Svg width="100%" height={210} viewBox="0 0 280 210">
      {chart.gridLines.map((lineY, index) => (
        <Line
          key={index}
          x1="28"
          x2="264"
          y1={lineY}
          y2={lineY}
          stroke={colors.gray200}
          strokeDasharray="4 4"
        />
      ))}
      <Path d={chart.linePath} fill="none" stroke={stroke} strokeWidth="3" />
      {chart.points.map((point, index) => (
        <Circle
          key={index}
          cx={point.x}
          cy={point.y}
          r="4"
          fill={colors.white}
          stroke={stroke}
          strokeWidth="2.5"
        />
      ))}
      {chart.labels.map((label, index) => (
        <SvgText
          key={`${label.text}-${index}`}
          x={label.x}
          y={196}
          fill={colors.textMuted}
          fontSize="11"
          textAnchor="middle"
        >
          {label.text}
        </SvgText>
      ))}
    </Svg>
  );
}

export function MiniBarChart({
  data,
  color,
}: {
  data: ChartPoint[];
  color: string;
}) {
  const chart = useMemo(() => buildChart(data, 280, 180, 24), [data]);
  const barWidth = 24;
  return (
    <Svg width="100%" height={210} viewBox="0 0 280 210">
      {chart.gridLines.map((lineY, index) => (
        <Line
          key={index}
          x1="28"
          x2="264"
          y1={lineY}
          y2={lineY}
          stroke={colors.gray200}
          strokeDasharray="4 4"
        />
      ))}
      {chart.points.map((point, index) => (
        <Rect
          key={index}
          x={point.x - barWidth / 2}
          y={point.y}
          width={barWidth}
          height={156 - point.y}
          rx={8}
          fill={color}
        />
      ))}
      {chart.labels.map((label, index) => (
        <SvgText
          key={`${label.text}-${index}`}
          x={label.x}
          y={196}
          fill={colors.textMuted}
          fontSize="11"
          textAnchor="middle"
        >
          {label.text}
        </SvgText>
      ))}
    </Svg>
  );
}

function buildChart(data: ChartPoint[], width: number, height: number, padding: number) {
  const usableWidth = width - padding * 2;
  const usableHeight = height - padding * 2;
  const maxValue = Math.max(...data.map((item) => item.value), 1);
  const minValue = Math.min(...data.map((item) => item.value), 0);
  const valueRange = Math.max(maxValue - minValue, 1);
  const stepX = usableWidth / Math.max(data.length - 1, 1);

  const points = data.map((item, index) => {
    const normalized = (item.value - minValue) / valueRange;
    const x = padding + index * stepX;
    const y = padding + (1 - normalized) * usableHeight;
    return { x, y, value: item.value, label: item.label };
  });

  const linePath = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
    .join(' ');

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x} ${height - padding} L ${points[0].x} ${height - padding} Z`
      : '';

  const gridLines = [0, 1, 2, 3].map(
    (index) => padding + (usableHeight / 3) * index,
  );

  const labels = points.map((point) => ({
    x: point.x,
    text: point.label,
  }));

  return {
    points,
    linePath,
    areaPath,
    gridLines,
    labels,
  };
}

const buttonPalettes = {
  primary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
    textColor: colors.white,
  },
  outline: {
    backgroundColor: colors.white,
    borderColor: colors.primaryBorder,
    textColor: colors.primary,
  },
  ghost: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
    textColor: colors.text,
  },
  secondary: {
    backgroundColor: colors.secondary,
    borderColor: colors.secondary,
    textColor: colors.text,
  },
  danger: {
    backgroundColor: colors.danger,
    borderColor: colors.danger,
    textColor: colors.white,
  },
  header: {
    backgroundColor: platform.isWeb ? 'rgba(255,255,255,0.96)' : 'rgba(255,255,255,0.82)',
    borderColor: 'rgba(52, 87, 213, 0.12)',
    textColor: colors.text,
  },
} as const;

const badgePalettes = {
  primary: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBorder,
    textColor: colors.primary,
  },
  secondary: {
    backgroundColor: colors.secondary,
    borderColor: colors.secondary,
    textColor: colors.textMuted,
  },
  outline: {
    backgroundColor: colors.white,
    borderColor: colors.borderStrong,
    textColor: colors.textMuted,
  },
  danger: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.dangerSoft,
    textColor: colors.danger,
  },
} as const;

const ENVIRONMENT_PALETTES: Record<
  EnvironmentStyle,
  {
    shellGradient: readonly [string, string, string];
    primaryOrbColor: string;
    warmOrbColor: string;
  }
> = {
  cozy_morning: {
    shellGradient: gradients.appShell,
    primaryOrbColor: colors.primarySoft,
    warmOrbColor: colors.accentWarmSoft,
  },
  forest_trail: {
    shellGradient: ['#F6FBF7', '#EAF6EE', '#FFFFFF'],
    primaryOrbColor: 'rgba(34, 197, 94, 0.20)',
    warmOrbColor: 'rgba(101, 163, 13, 0.16)',
  },
  sunset_park: {
    shellGradient: ['#FFF7EF', '#FFEBDD', '#FFFFFF'],
    primaryOrbColor: 'rgba(249, 115, 22, 0.19)',
    warmOrbColor: 'rgba(236, 72, 153, 0.14)',
  },
  night_walk: {
    shellGradient: ['#EEF2FF', '#E7ECFF', '#F8FAFF'],
    primaryOrbColor: 'rgba(99, 102, 241, 0.18)',
    warmOrbColor: 'rgba(56, 189, 248, 0.14)',
  },
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  rootGradient: {
    flex: 1,
    position: 'relative',
  },
  ambientBackdrop: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  ambientOrb: {
    position: 'absolute',
    borderRadius: 999,
  },
  ambientOrbPrimary: {
    width: 260,
    height: 260,
    top: -90,
    left: -120,
  },
  ambientOrbWarm: {
    width: 300,
    height: 300,
    right: -140,
    bottom: 120,
  },
  phoneFrame: {
    flex: 1,
    width: '100%',
    maxWidth: layout.frameMaxWidth,
    alignSelf: 'center',
  },
  noticeToast: {
    position: 'absolute',
    left: 12,
    right: 12,
    top: 18,
    zIndex: 1000,
  },
  noticeCard: {
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    borderLeftColor: colors.accentWarm,
    ...shadows.modal,
  },
  noticeTitle: {
    ...typography.bodyStrong,
    color: colors.text,
    marginBottom: 4,
  },
  noticeMessage: {
    ...typography.body,
    color: colors.textMuted,
  },
  screen: {
    flex: 1,
    width: '100%',
  },
  screenCompact: {
    width: '100%',
  },
  screenContent: {
    flexGrow: 1,
    minHeight: '100%',
  },
  stickySurface: {
    backgroundColor: platform.isWeb ? colors.surface : 'rgba(255,255,255,0.98)',
  },
  sectionHeader: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    backgroundColor: platform.isWeb ? colors.surface : 'rgba(255,255,255,0.98)',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: platform.isWeb ? colors.border : 'rgba(226,232,240,0.96)',
    position: 'relative',
    overflow: 'hidden',
  },
  sectionHeaderCompact: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionHeaderSide: {
    width: 48,
  },
  sectionHeaderSideCompact: {
    width: 40,
  },
  sectionHeaderCenter: {
    flex: 1,
    alignItems: 'center',
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.text,
  },
  sectionSubtitle: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
    textAlign: 'center',
  },
  appHeader: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    backgroundColor: platform.isWeb ? colors.surface : 'rgba(255,255,255,0.98)',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: platform.isWeb ? colors.border : 'rgba(226,232,240,0.96)',
    position: 'relative',
    overflow: 'hidden',
  },
  appHeaderCompact: {
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
  },
  appHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  appHeaderSide: {
    minWidth: 52,
    flexDirection: 'row',
    alignItems: 'center',
  },
  appHeaderSideCompact: {
    minWidth: 44,
    flexDirection: 'row',
    alignItems: 'center',
  },
  appHeaderBrandSide: {
    minWidth: 92,
    flexDirection: 'row',
    alignItems: 'center',
  },
  appHeaderBrandSideCompact: {
    minWidth: 84,
    flexDirection: 'row',
    alignItems: 'center',
  },
  appHeaderActionSide: {
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  appHeaderBrandLogo: {
    width: 92,
    height: 30,
  },
  appHeaderBrandLogoCompact: {
    width: 84,
    height: 28,
  },
  appHeaderSideRight: {
    justifyContent: 'flex-end',
  },
  appHeaderCenter: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appHeaderTitle: {
    ...typography.h3,
    color: colors.text,
    textAlign: 'center',
    flexShrink: 1,
  },
  appHeaderSubtitle: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
    textAlign: 'center',
  },
  appHeaderBody: {
    marginTop: spacing.xs,
  },
  headerBackdrop: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  headerTopRule: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 1,
  },
  headerTopRuleApp: {
    backgroundColor: 'rgba(255,255,255,0.94)',
  },
  headerTopRuleSection: {
    backgroundColor: 'rgba(255,255,255,0.9)',
  },
  headerBottomRule: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(148, 163, 184, 0.18)',
  },
  card: {
    backgroundColor: platform.isWeb ? 'rgba(255,255,255,0.96)' : 'rgba(255,255,255,0.92)',
    borderWidth: 1,
    borderColor: 'rgba(52, 87, 213, 0.09)',
    borderRadius: radius.xl,
    position: 'relative',
    ...shadows.card,
  },
  cardMobile: {
    borderRadius: radius.xl,
    overflow: 'hidden',
    ...shadows.elevated,
  },
  loadingCard: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
    minHeight: 170,
  },
  loadingLogoBox: {
    width: 112,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingLogoImage: {
    width: 92,
    height: 38,
  },
  loadingTitle: {
    ...typography.h3,
    color: colors.text,
    textAlign: 'center',
  },
  loadingDotsRow: {
    marginTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  loadingDot: {
    width: 10,
    height: 10,
    borderRadius: 999,
    backgroundColor: colors.primary,
  },
  buttonBase: {
    borderWidth: 1,
    borderRadius: radius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    position: 'relative',
  },
  buttonMd: {
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  buttonCompact: {
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  buttonSm: {
    minHeight: 32,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  buttonLg: {
    minHeight: 46,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  buttonPrimaryProminent: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 4,
  },
  buttonIcon: {
    width: 38,
    height: 38,
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderRadius: radius.pill,
  },
  buttonIconCompact: {
    width: 36,
    height: 36,
  },
  buttonHeaderCompact: {
    minHeight: 30,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 3,
  },
  buttonHeaderIcon: {
    width: 36,
    height: 36,
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderRadius: radius.pill,
  },
  buttonHeader: {
    overflow: 'hidden',
    ...shadows.card,
  },
  buttonPrimaryNative: {
    overflow: 'hidden',
    ...shadows.elevated,
  },
  buttonLabel: {
    ...typography.bodyStrong,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0.12,
  },
  buttonLabelCompact: {
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.08,
  },
  buttonLabelPrimary: {
    fontSize: 15,
    lineHeight: 21,
    letterSpacing: 0.08,
  },
  buttonLabelSm: {
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.06,
  },
  chip: {
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipInactive: {
    backgroundColor: colors.cream,
    borderColor: colors.border,
  },
  chipLabel: {
    ...typography.captionStrong,
    color: colors.textMuted,
  },
  chipLabelActive: {
    color: colors.white,
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  badgeLabel: {
    ...typography.captionStrong,
    fontSize: 11,
    lineHeight: 14,
  },
  avatar: {
    borderWidth: 2,
    overflow: 'hidden',
    backgroundColor: colors.gray100,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
    position: 'relative',
  },
  avatarFallbackRing: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  avatarInitials: {
    ...typography.h3,
    color: colors.primaryDark,
    fontFamily: typography.h3.fontFamily,
    fontWeight: '700',
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  fieldGroup: {
    gap: 8,
  },
  fieldLabel: {
    ...typography.captionStrong,
    color: colors.gray700,
  },
  fieldIcon: {
    position: 'absolute',
    left: 14,
    top: 13,
    zIndex: 2,
  },
  inputShell: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    backgroundColor: platform.isWeb ? 'rgba(255,255,255,0.98)' : 'rgba(255,255,255,0.95)',
  },
  inputShellCompact: {
    borderRadius: radius.md,
  },
  inputShellError: {
    borderColor: colors.danger,
    backgroundColor: '#FFF7F7',
  },
  inputShellMultiline: {
    minHeight: 112,
  },
  textInput: {
    ...typography.body,
    color: colors.text,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  textInputCompact: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  textAreaInput: {
    minHeight: 112,
    textAlignVertical: 'top',
  },
  fieldErrorText: {
    ...typography.caption,
    color: colors.danger,
  },
  selectShell: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    backgroundColor: platform.isWeb ? 'rgba(255,255,255,0.98)' : 'rgba(255,255,255,0.95)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectShellCompact: {
    minHeight: 42,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  selectValue: {
    ...typography.body,
    color: colors.text,
    flex: 1,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(255,255,255,0.72)',
  },
  toggleTitle: {
    ...typography.bodyStrong,
    color: colors.text,
    marginBottom: 2,
  },
  toggleDescription: {
    ...typography.caption,
    color: colors.textMuted,
  },
  togglePressable: {
    paddingLeft: spacing.sm,
  },
  toggleTrack: {
    width: 44,
    height: 26,
    borderRadius: 13,
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  toggleKnob: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.white,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.72)',
    borderRadius: radius.lg,
    padding: 4,
    gap: 4,
  },
  segmentedItem: {
    minHeight: 40,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  segmentedItemActive: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  segmentedText: {
    ...typography.captionStrong,
    color: colors.textMuted,
  },
  segmentedTextActive: {
    color: colors.primary,
  },
  progressTrack: {
    width: '100%',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
  statTile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: 8,
    minHeight: 84,
  },
  statTileValue: {
    fontFamily: typography.title.fontFamily,
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.2,
    marginBottom: 4,
  },
  statTileLabel: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  modalViewport: {
    flex: 1,
    width: '100%',
  },
  modalViewportSheet: {
    justifyContent: 'flex-end',
  },
  modalViewportCenter: {
    justifyContent: 'center',
  },
  modalScrollViewport: {
    flex: 1,
    width: '100%',
  },
  modalScrollViewportContent: {
    flexGrow: 1,
  },
  modalScrollViewportContentSheet: {
    justifyContent: 'flex-end',
  },
  modalScrollViewportContentCenter: {
    justifyContent: 'center',
  },
  modalCard: {
    width: '100%',
    maxWidth: layout.frameMaxWidth - 16,
    alignSelf: 'center',
    backgroundColor: platform.isWeb ? colors.surface : 'rgba(255,255,255,0.96)',
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.modal,
  },
  modalSheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    paddingTop: spacing.sm,
  },
  modalCenter: {
    borderRadius: radius.xl,
    marginBottom: 'auto',
    marginTop: 'auto',
    padding: spacing.lg,
  },
  modalHandle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.gray300,
    marginBottom: spacing.md,
  },
  optionModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  optionModalTitle: {
    ...typography.h3,
    color: colors.text,
    flex: 1,
    marginRight: spacing.sm,
  },
  optionRow: {
    minHeight: 48,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionRowSelected: {
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
  },
  optionLabel: {
    ...typography.body,
    color: colors.text,
    flex: 1,
  },
  infoBanner: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
  },
  infoBannerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBannerTitle: {
    ...typography.bodyStrong,
    color: colors.text,
    marginBottom: 2,
  },
  infoBannerDescription: {
    ...typography.caption,
    color: colors.textMuted,
  },
});
