import React, { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  KeyboardTypeOptions,
  Modal,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextStyle,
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
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { colors, gradients, layout, radius, shadows, spacing, typography } from './theme';
import { ChartPoint } from './types';
import { subscribeAppNotice, type AppNoticePayload } from './noticeBus';

export interface SelectOption {
  label: string;
  value: string;
}

const BRAND_LOGO_IMAGE = require('./assets/Brand Logo.png');
const APP_LOGO_IMAGE = require('./assets/APP Logo.png');

export function AppRoot({
  children,
}: {
  children: ReactNode;
}) {
  const [notice, setNotice] = useState<AppNoticePayload | null>(null);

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
        <LinearGradient colors={gradients.appShell} style={styles.rootGradient}>
        <View style={styles.phoneFrame}>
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

export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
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
  return (
    <ScrollView
      style={[styles.screen, { backgroundColor }]}
      contentContainerStyle={[
        styles.screenContent,
        { flexGrow: 1, paddingBottom: layout.contentBottomInset },
        contentContainerStyle,
      ]}
      stickyHeaderIndices={stickyHeaderIndices}
      onScroll={onScroll}
      scrollEventThrottle={16}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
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
  return (
    <View
      style={[
        styles.sectionHeader,
        sticky && styles.stickySurface,
        compact && { paddingVertical: 12 },
      ]}
    >
      <View style={styles.sectionHeaderRow}>
        <View style={[styles.sectionHeaderSide, { alignItems: 'flex-start' }]}>
          {left}
        </View>
        <View style={styles.sectionHeaderCenter}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
        </View>
        <View style={[styles.sectionHeaderSide, { alignItems: 'flex-end' }]}>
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
  const sideStyle = brandLogo ? styles.appHeaderBrandSide : styles.appHeaderSide;

  return (
    <View style={[styles.appHeader, style]}>
      <View style={styles.appHeaderRow}>
        <View style={sideStyle}>
          {left ? (
            left
          ) : brandLogo ? (
            <Image
              source={BRAND_LOGO_IMAGE}
              resizeMode="contain"
              style={styles.appHeaderBrandLogo}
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
        <View style={[sideStyle, styles.appHeaderSideRight]}>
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
  style,
  textStyle,
}: {
  label?: string;
  onPress?: () => void;
  icon?: ReactNode;
  variant?: 'primary' | 'outline' | 'ghost' | 'secondary' | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  fullWidth?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}) {
  const palette = buttonPalettes[variant];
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
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.buttonBase,
        sizeStyle,
        {
          backgroundColor: palette.backgroundColor,
          borderColor: palette.borderColor,
        },
        fullWidth && { width: '100%' },
        disabled && { opacity: 0.5 },
        !disabled && pressed && { opacity: 0.88, transform: [{ scale: 0.985 }] },
        style,
      ]}
    >
      {icon}
      {label ? (
        <Text
          style={[
            styles.buttonLabel,
            { color: palette.textColor },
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
  const initials = label.trim().slice(0, 1).toUpperCase();

  return (
    <View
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
          <Text style={[styles.avatarText, { fontSize: size * 0.38 }]}>{initials}</Text>
        </View>
      )}
    </View>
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
}) {
  return (
    <View style={[styles.fieldGroup, style]}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <View
        style={[
          styles.inputShell,
          multiline && styles.inputShellMultiline,
          errorText && styles.inputShellError,
          shellStyle,
        ]}
      >
        {icon ? <View style={styles.fieldIcon}>{icon}</View> : null}
        <TextInput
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
          style={[
            styles.textInput,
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
}: {
  value: string | number;
  label: string;
  backgroundColor: string;
  textColor: string;
}) {
  return (
    <View style={[styles.statTile, { backgroundColor }]}>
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
  const modalCard = (
    <Pressable
      onPress={(event) => event.stopPropagation()}
      style={[
        styles.modalCard,
        presentation === 'sheet' ? styles.modalSheet : styles.modalCenter,
      ]}
    >
      {presentation === 'sheet' ? <View style={styles.modalHandle} /> : null}
      {children}
    </Pressable>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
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

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  rootGradient: {
    flex: 1,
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
  screenContent: {
    flexGrow: 1,
    minHeight: '100%',
  },
  stickySurface: {
    backgroundColor: colors.surface,
  },
  sectionHeader: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionHeaderSide: {
    width: 48,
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
    paddingVertical: spacing.md,
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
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
  appHeaderBrandSide: {
    minWidth: 100,
    flexDirection: 'row',
    alignItems: 'center',
  },
  appHeaderBrandLogo: {
    width: 92,
    height: 30,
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
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: radius.lg,
    ...shadows.card,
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
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  buttonMd: {
    minHeight: 42,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  buttonSm: {
    minHeight: 34,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  buttonLg: {
    minHeight: 48,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  buttonIcon: {
    width: 40,
    height: 40,
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  buttonLabel: {
    ...typography.bodyStrong,
  },
  buttonLabelSm: {
    fontSize: 13,
    lineHeight: 18,
  },
  chip: {
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
    paddingHorizontal: 8,
    paddingVertical: 4,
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
  },
  avatarText: {
    fontWeight: '700',
    color: colors.primary,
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
    borderColor: colors.gray300,
    borderRadius: radius.md,
    backgroundColor: colors.white,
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
    borderColor: colors.gray300,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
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
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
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
    borderColor: colors.border,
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
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '700',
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
    backgroundColor: colors.surface,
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
