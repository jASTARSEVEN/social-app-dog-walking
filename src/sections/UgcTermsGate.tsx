import React, { useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ExternalLink } from 'lucide-react-native';
import { colors, radius, spacing, typography } from '../theme';
import { AppButton, Card } from '../ui';

const UGC_EULA_ACCEPTED_KEY = 'pawchio_accepted_ugc_eula_v1';
export const APPLE_STANDARD_EULA_URL =
  'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

export async function loadUgcEulaAccepted(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(UGC_EULA_ACCEPTED_KEY);
    return raw === 'true';
  } catch {
    return false;
  }
}

export async function persistUgcEulaAccepted(): Promise<void> {
  await AsyncStorage.setItem(UGC_EULA_ACCEPTED_KEY, 'true');
}

export function UgcTermsGate({
  onAccepted,
}: {
  onAccepted: () => void;
}) {
  const [busy, setBusy] = useState(false);

  const openEula = () => {
    void Linking.openURL(APPLE_STANDARD_EULA_URL);
  };

  const handleAccept = async () => {
    setBusy(true);
    try {
      await persistUgcEulaAccepted();
      onAccepted();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.root}>
      <Text style={styles.title}>Community and safety</Text>
      <Text style={styles.lead}>
        Pawchio includes posts, comments, and chat from other people. Before you continue, review
        and accept the terms that apply to this content.
      </Text>

      <Card style={styles.card}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator
        >
          <Text style={styles.body}>
            By tapping &quot;I agree&quot;, you confirm that you have read and agree to the Licensed
            Application End User License Agreement (Apple Standard EULA), which governs your use of
            Pawchio and includes rules for acceptable use of the service.
          </Text>
          <Text style={styles.body}>
            You also agree to follow our community expectations: be respectful, do not harass others,
            and do not post illegal, hateful, violent, or sexually explicit content involving people
            or animals. We may remove content or accounts that break these rules.
          </Text>
          <Text style={styles.body}>
            You can flag objectionable posts and block other users from the menus inside the app.
            We review reports and aim to act within 24 hours by removing violating content and
            addressing the accounts involved.
          </Text>

          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Open Apple Standard End User License Agreement"
            onPress={openEula}
            style={({ pressed }) => [styles.linkRow, pressed && styles.linkRowPressed]}
          >
            <ExternalLink size={18} color={colors.primary} />
            <Text style={styles.linkText}>Read Apple Standard EULA</Text>
          </Pressable>
        </ScrollView>
      </Card>

      <AppButton
        label={busy ? 'Saving…' : 'I agree'}
        fullWidth
        disabled={busy}
        onPress={() => void handleAccept()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    backgroundColor: colors.surface,
    gap: spacing.md,
  },
  title: {
    ...typography.h2,
    color: colors.text,
  },
  lead: {
    ...typography.body,
    color: colors.textMuted,
  },
  card: {
    flex: 1,
    minHeight: 200,
    padding: 0,
    overflow: 'hidden',
  },
  scroll: {
    flexGrow: 1,
  },
  scrollContent: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  body: {
    ...typography.body,
    color: colors.text,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignSelf: 'flex-start',
  },
  linkRowPressed: {
    opacity: 0.88,
  },
  linkText: {
    ...typography.bodyStrong,
    color: colors.primary,
  },
});
