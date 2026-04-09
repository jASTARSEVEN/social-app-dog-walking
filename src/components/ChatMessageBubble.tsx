import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { CheckCircle } from 'lucide-react-native';
import { colors, platform, radius, spacing, typography } from '../theme';

export function ChatMessageBubble({
  body,
  timeLabel,
  isMine,
  senderLabel,
  onPress,
  selectable = false,
  selected = false,
  style,
}: {
  body: string;
  timeLabel: string;
  isMine: boolean;
  senderLabel?: string | null;
  onPress?: () => void;
  selectable?: boolean;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const content = (
    <>
      {selectable ? (
        <View
          pointerEvents="none"
          style={[
            styles.selectionBadge,
            selected ? styles.selectionBadgeSelected : styles.selectionBadgeIdle,
          ]}
        >
          {selected ? (
            <CheckCircle size={14} color={colors.white} />
          ) : (
            <View style={styles.selectionBadgeRing} />
          )}
        </View>
      ) : null}

      {senderLabel ? (
        <Text style={styles.senderLabel} numberOfLines={1}>
          {senderLabel}
        </Text>
      ) : null}

      <View style={[styles.bubble, isMine ? styles.bubbleOwn : styles.bubblePeer]}>
        {!platform.isWeb ? (
          <LinearGradient
            colors={
              isMine
                ? [
                    'rgba(255, 255, 255, 0.16)',
                    'rgba(255, 255, 255, 0.03)',
                  ]
                : [
                    'rgba(52, 87, 213, 0.08)',
                    'rgba(224, 122, 95, 0.04)',
                    'rgba(255, 255, 255, 0.02)',
                  ]
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            pointerEvents="none"
            style={StyleSheet.absoluteFillObject}
          />
        ) : null}
        <Text style={[styles.body, isMine ? styles.bodyOwn : styles.bodyPeer]}>
          {body}
        </Text>
        <Text style={[styles.time, isMine ? styles.timeOwn : styles.timePeer]}>
          {timeLabel}
        </Text>
      </View>
    </>
  );

  const shellStyle = [styles.shell, isMine ? styles.shellOwn : styles.shellPeer, style];

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={selected ? 'Deselect message' : 'Select message'}
        accessibilityHint="Toggle this message selection."
        hitSlop={6}
        onPress={onPress}
        style={({ pressed }) => [
          ...shellStyle,
          pressed && styles.shellPressed,
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return <View style={shellStyle}>{content}</View>;
}

const styles = StyleSheet.create({
  shell: {
    position: 'relative',
  },
  shellPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
  shellOwn: {
    alignSelf: 'flex-end',
  },
  shellPeer: {
    alignSelf: 'flex-start',
  },
  selectionBadge: {
    position: 'absolute',
    top: -8,
    right: -8,
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    zIndex: 2,
    elevation: 2,
  },
  selectionBadgeIdle: {
    backgroundColor: colors.surface,
    borderColor: colors.primaryBorder,
  },
  selectionBadgeSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  selectionBadgeRing: {
    width: 12,
    height: 12,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  senderLabel: {
    ...typography.caption,
    color: colors.textMuted,
    marginBottom: 4,
    paddingHorizontal: 2,
  },
  bubble: {
    minWidth: 124,
    maxWidth: '84%',
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  bubbleOwn: {
    backgroundColor: colors.primary,
  },
  bubblePeer: {
    backgroundColor: colors.surfaceMuted,
  },
  body: {
    ...typography.body,
  },
  bodyOwn: {
    color: colors.white,
  },
  bodyPeer: {
    color: colors.text,
  },
  time: {
    ...typography.caption,
  },
  timeOwn: {
    color: '#E8EEFF',
  },
  timePeer: {
    color: colors.textMuted,
  },
});
