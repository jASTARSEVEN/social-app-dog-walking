import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Dimensions,
  Image,
  PanResponder,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Dog, MapPin, MessageCircle, X } from 'lucide-react-native';
import { BuddyPost } from '../types';
import { colors, radius, shadows, spacing, typography } from '../theme';
import { AppButton, Avatar, Badge } from '../ui';

const SWIPE_THRESHOLD = 100;
const { width: SCREEN_W } = Dimensions.get('window');

function normalizeUsername(username: string) {
  return username.trim().toLowerCase();
}

export function SwipeBuddyDeck({
  posts,
  incomingUsernames,
  onSwipeComplete,
}: {
  posts: BuddyPost[];
  incomingUsernames: Set<string>;
  onSwipeComplete: (post: BuddyPost, direction: 'left' | 'right') => void | Promise<void>;
}) {
  const top = posts[0];
  const translateX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    translateX.setValue(0);
  }, [top?.id, translateX]);

  const rotateZ = translateX.interpolate({
    inputRange: [-220, 0, 220],
    outputRange: ['-9deg', '0deg', '9deg'],
  });

  const connectOpacity = translateX.interpolate({
    inputRange: [40, 120],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const skipOpacity = translateX.interpolate({
    inputRange: [-120, -40],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  const commitSwipe = useCallback(
    async (direction: 'left' | 'right') => {
      if (!top) return;
      await onSwipeComplete(top, direction);
    },
    [onSwipeComplete, top],
  );

  const animateOff = useCallback(
    (direction: 'left' | 'right') => {
      const toX = direction === 'right' ? SCREEN_W * 1.25 : -SCREEN_W * 1.25;
      Animated.timing(translateX, {
        toValue: toX,
        duration: 240,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) {
          void commitSwipe(direction);
        }
      });
    },
    [commitSwipe, translateX],
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6,
        onPanResponderMove: (_, g) => {
          translateX.setValue(g.dx);
        },
        onPanResponderRelease: (_, g) => {
          if (g.dx > SWIPE_THRESHOLD) {
            animateOff('right');
          } else if (g.dx < -SWIPE_THRESHOLD) {
            animateOff('left');
          } else {
            Animated.spring(translateX, {
              toValue: 0,
              friction: 6,
              useNativeDriver: true,
            }).start();
          }
        },
      }),
    [animateOff, translateX],
  );

  const petUri = top?.petImage?.trim() || top?.userAvatar;

  if (!top) {
    return (
      <CardPlaceholder />
    );
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.hint}>
        Swipe right to connect and open chat, or tap Chat on the buddy card
      </Text>
      <View style={styles.cardShell}>
        <Animated.View
          key={top.id}
          style={[
            styles.card,
            {
              transform: [{ translateX }, { rotate: rotateZ }],
            },
          ]}
          {...panResponder.panHandlers}
        >
          <View style={styles.labelsRow}>
            <Animated.View style={[styles.nopeLabel, { opacity: skipOpacity }]}>
              <Text style={styles.nopeLabelText}>SKIP</Text>
            </Animated.View>
            <Animated.View style={[styles.likeLabel, { opacity: connectOpacity }]}>
              <Text style={styles.likeLabelText}>CONNECT</Text>
            </Animated.View>
          </View>

          <View style={styles.splitRow}>
            <View style={styles.splitLeft}>
              <Text style={styles.splitEyebrow}>Buddy</Text>
              <Avatar uri={top.userAvatar} label={top.username} size={88} borderColor={colors.primaryBorder} />
              <Text style={styles.personName} numberOfLines={1}>
                {top.username}
              </Text>
            </View>
            <View style={styles.splitDivider} />
            <View style={styles.splitRight}>
              <Text style={styles.splitEyebrow}>Pet</Text>
              <View style={styles.petImageWrap}>
                {petUri ? (
                  <Image source={{ uri: petUri }} style={styles.petImage} resizeMode="cover" />
                ) : (
                  <View style={[styles.petImage, styles.petImagePlaceholder]}>
                    <Dog size={28} color={colors.textSoft} />
                  </View>
                )}
              </View>
              <Text style={styles.petName} numberOfLines={1}>
                {top.petName}
              </Text>
              <Text style={styles.petBreed} numberOfLines={1}>
                {top.petBreed}
              </Text>
            </View>
          </View>

          <View style={styles.metaRow}>
            {incomingUsernames.has(normalizeUsername(top.username)) ? (
              <Badge label="Interested" variant="outline" />
            ) : (
              <View style={{ width: 1 }} />
            )}
            <View style={styles.metaLocation}>
              <MapPin size={14} color={colors.textSoft} />
              <Text style={styles.metaLocationText} numberOfLines={1}>
                {top.location}
              </Text>
            </View>
          </View>

          <Text style={styles.messagePreview} numberOfLines={3}>
            {top.message}
          </Text>
        </Animated.View>
      </View>

      <View style={styles.actions}>
        <AppButton
          label="Skip"
          variant="outline"
          icon={<X size={18} color={colors.text} />}
          style={styles.actionBtn}
          onPress={() => animateOff('left')}
        />
        <AppButton
          label="Connect"
          icon={<MessageCircle size={18} color={colors.white} />}
          style={styles.actionBtn}
          onPress={() => animateOff('right')}
        />
      </View>
    </View>
  );
}

function CardPlaceholder() {
  return (
    <View style={styles.emptyWrap}>
      <Text style={styles.emptyTitle}>You&apos;re all caught up</Text>
      <Text style={styles.emptySubtitle}>
        Check back later for new walking buddies, or browse the list below.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  hint: {
    ...typography.caption,
    color: colors.textMuted,
    marginBottom: spacing.sm,
    textAlign: 'center',
    paddingHorizontal: spacing.md,
  },
  cardShell: {
    minHeight: 320,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: Math.min(SCREEN_W - spacing.lg * 2, 400),
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: spacing.lg,
    ...shadows.elevated,
  },
  labelsRow: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    zIndex: 2,
    pointerEvents: 'none',
  },
  nopeLabel: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.white,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
    transform: [{ rotate: '-8deg' }],
  },
  nopeLabelText: {
    fontWeight: '700',
    color: colors.textMuted,
    fontSize: 14,
    letterSpacing: 0.4,
  },
  likeLabel: {
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
    transform: [{ rotate: '8deg' }],
  },
  likeLabelText: {
    fontWeight: '700',
    color: colors.primary,
    fontSize: 14,
    letterSpacing: 0.4,
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    marginTop: spacing.xl,
    gap: spacing.md,
  },
  splitEyebrow: {
    ...typography.caption,
    color: colors.textMuted,
    marginBottom: spacing.xs,
  },
  splitLeft: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
  },
  splitDivider: {
    width: 2,
    borderRadius: 1,
    backgroundColor: colors.primarySoft,
  },
  splitRight: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  petImageWrap: {
    width: '100%',
    aspectRatio: 1,
    maxWidth: 120,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.gray100,
  },
  petImage: {
    width: '100%',
    height: '100%',
  },
  petImagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  personName: {
    ...typography.bodyStrong,
    color: colors.text,
    maxWidth: '100%',
  },
  petName: {
    ...typography.bodyStrong,
    color: colors.text,
    maxWidth: '100%',
  },
  petBreed: {
    ...typography.caption,
    color: colors.textSoft,
    maxWidth: '100%',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  metaLocation: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaLocationText: {
    ...typography.caption,
    color: colors.textSoft,
    flex: 1,
  },
  messagePreview: {
    ...typography.body,
    color: colors.textMuted,
    marginTop: spacing.sm,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  actionBtn: {
    flex: 1,
  },
  emptyWrap: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
  },
  emptyTitle: {
    ...typography.bodyStrong,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  emptySubtitle: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
});
