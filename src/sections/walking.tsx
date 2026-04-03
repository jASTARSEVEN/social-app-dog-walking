import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  Award,
  Calendar,
  Clock,
  MapPin,
  Pause,
  Play,
  Share2,
  Square,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react-native';
import { AppMap } from '../components/AppMap';
import {
  monthlyDistanceData,
  paceTrendData,
  walkingAchievements,
  weeklyDistanceData,
  weeklyDurationData,
} from '../data';
import { appendWalkHistory, loadWalkHistory } from '../localPersistence';
import {
  calculateRouteDistanceMeters,
  estimateCalories,
  metersToMiles,
} from '../location';
import { copyTextToClipboard, shareContent, showAppNotice } from '../actions';
import { colors, radius, spacing, typography } from '../theme';
import { WalkHistoryEntry } from '../types';
import { useGpsLocation } from '../useGpsLocation';
import {
  AppButton,
  AppModal,
  Badge,
  Card,
  MiniAreaChart,
  MiniBarChart,
  MiniLineChart,
  ProgressBar,
  ScreenScrollView,
  SegmentedTabs,
  StatTile,
} from '../ui';

const weeklyStats = {
  totalDistance: 24.5,
  totalWalks: 12,
  totalTime: '8h 30m',
  avgDistance: 2.04,
  avgPace: '13:15',
  totalCalories: 1840,
};

const monthlyStats = {
  totalDistance: 98.3,
  totalWalks: 45,
  totalTime: '32h 15m',
  avgDistance: 2.18,
  avgPace: '13:02',
  totalCalories: 7320,
};

export function EnhancedWalkingTracker({
  onBack,
  onShareToFeed,
}: {
  onBack: () => void;
  onShareToFeed?: (summary: string) => void;
}) {
  const {
    permissionState,
    currentLocation,
    isLocating,
    locationError,
    requestCurrentLocation,
    startWatching,
    stopWatching,
  } = useGpsLocation();
  const [isTracking, setIsTracking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [currentDistanceMeters, setCurrentDistanceMeters] = useState(0);
  const [currentDuration, setCurrentDuration] = useState(0);
  const [currentRoute, setCurrentRoute] = useState<WalkHistoryEntry['route']>([]);
  const [currentAccuracy, setCurrentAccuracy] = useState<number | null>(null);
  const [walkStartedAt, setWalkStartedAt] = useState<string | null>(null);
  const [walkHistory, setWalkHistory] = useState<WalkHistoryEntry[]>([]);
  const [activeTab, setActiveTab] = useState<'week' | 'month'>('week');

  useEffect(() => {
    let isActive = true;

    void loadWalkHistory().then((entries) => {
      if (isActive) {
        setWalkHistory(entries);
      }
    });

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    if (!isTracking || isPaused) return;

    const interval = setInterval(() => {
      setCurrentDuration((value) => value + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [isTracking, isPaused]);

  useEffect(() => {
    if (!isTracking || isPaused) {
      stopWatching();
      return;
    }

    void startWatching({
      filterReliablePoints: true,
      onLocation: (nextLocation) => {
        setCurrentAccuracy(nextLocation.accuracy ?? null);
        setCurrentRoute((current) => {
          const previous = current[current.length - 1];
          if (previous?.timestamp && previous.timestamp === nextLocation.timestamp) {
            return current;
          }

          const nextRoute = current.length === 0 ? [nextLocation] : [...current, nextLocation];
          setCurrentDistanceMeters(calculateRouteDistanceMeters(nextRoute));
          return nextRoute;
        });
      },
    });

    return () => {
      stopWatching();
    };
  }, [isPaused, isTracking, startWatching, stopWatching]);

  const currentDistance = useMemo(
    () => metersToMiles(currentDistanceMeters),
    [currentDistanceMeters],
  );
  const currentCalories = useMemo(
    () => estimateCalories(currentDistanceMeters),
    [currentDistanceMeters],
  );

  const currentPace = useMemo(() => {
    if (currentDistance <= 0) return '0:00';
    const secondsPerMile = currentDuration / currentDistance;
    const minutes = Math.floor(secondsPerMile / 60);
    const seconds = Math.floor(secondsPerMile % 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }, [currentDistance, currentDuration]);

  const latestWalkSummary = useMemo(() => {
    const latestWalk = walkHistory[0];
    if (!latestWalk) {
      return null;
    }

    return `${metersToMiles(latestWalk.distanceMeters).toFixed(2)} mi in ${formatDuration(
      latestWalk.durationSeconds,
    )}`;
  }, [walkHistory]);

  const handleStartWalk = async () => {
    const initialLocation = await requestCurrentLocation();
    if (!initialLocation) {
      showAppNotice(
        'Location required',
        'Allow location access and wait for a GPS fix before starting a tracked walk.',
      );
      return;
    }

    setIsTracking(true);
    setIsPaused(false);
    setShowShareDialog(false);
    setCurrentDistanceMeters(0);
    setCurrentDuration(0);
    setCurrentAccuracy(initialLocation.accuracy ?? null);
    setCurrentRoute([initialLocation]);
    setWalkStartedAt(new Date().toISOString());
  };

  const handleStopWalk = () => {
    stopWatching();
    setIsTracking(false);
    setIsPaused(false);
    if (walkStartedAt && (currentDistanceMeters > 0 || currentDuration > 0)) {
      const nextHistoryEntry: WalkHistoryEntry = {
        id: `walk-${Date.now()}`,
        startedAt: walkStartedAt,
        endedAt: new Date().toISOString(),
        distanceMeters: currentDistanceMeters,
        durationSeconds: currentDuration,
        calories: currentCalories,
        route: currentRoute,
      };

      setWalkHistory((current) => [nextHistoryEntry, ...current].slice(0, 24));
      void appendWalkHistory(nextHistoryEntry);
    }
    setWalkStartedAt(null);
    setShowShareDialog(true);
  };

  const shareSummaryText = `Walk recap: ${currentDistance.toFixed(2)} miles in ${formatDuration(
    currentDuration,
  )}, ${currentCalories} calories, ${currentPace} avg pace.`;

  return (
    <>
      <ScreenScrollView backgroundColor={colors.background}>
        <View style={styles.topBar}>
          <AppButton
            variant="ghost"
            size="icon"
            icon={<ArrowLeft size={20} color={colors.text} />}
            onPress={onBack}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.topBarTitle}>Walking Tracker</Text>
            <Text style={styles.topBarSubtitle}>Track your adventures with your pup</Text>
          </View>
        </View>

        <View style={styles.content}>
          {!isTracking ? (
            <Card style={styles.heroCard}>
              <LinearGradient
                colors={['#22C55E', '#3B82F6']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.heroGradient}
              >
                <View style={styles.heroBubbleTop} />
                <View style={styles.heroBubbleBottom} />
                <View style={styles.heroContent}>
                  <View style={styles.heroIconWrap}>
                    <MapPin size={40} color={colors.white} />
                  </View>
                  <Text style={styles.heroTitle}>Ready for a walk?</Text>
                  <Text style={styles.heroSubtitle}>
                    Start tracking your real GPS route, distance, and live pace
                  </Text>
                  <AppButton
                    label={isLocating ? 'Finding GPS...' : 'Start Walking'}
                    icon={<Play size={18} color="#16A34A" />}
                    variant="secondary"
                    style={styles.heroButton}
                    textStyle={{ color: '#16A34A' }}
                    onPress={handleStartWalk}
                  />
                  {latestWalkSummary ? (
                    <Text style={styles.heroFootnote}>
                      Last saved walk: {latestWalkSummary}
                    </Text>
                  ) : null}
                  <Text style={styles.heroFootnote}>
                    {permissionState === 'granted'
                      ? 'Location access is ready for live tracking.'
                      : 'Location access will be requested when you start your walk.'}
                  </Text>
                  {locationError ? (
                    <Text style={styles.heroErrorText}>{locationError}</Text>
                  ) : null}
                </View>
              </LinearGradient>
            </Card>
          ) : (
            <Card style={styles.liveCard}>
              <View style={styles.liveGrid}>
                <View style={styles.liveMetricBlock}>
                  <Text style={[styles.liveMetricValue, { color: '#16A34A' }]}>
                    {currentDistance.toFixed(2)}
                  </Text>
                  <View style={styles.liveMetricLabelRow}>
                    <MapPin size={16} color={colors.textSoft} />
                    <Text style={styles.liveMetricLabel}>Miles</Text>
                  </View>
                </View>
                <View style={styles.liveMetricBlock}>
                  <Text style={[styles.liveMetricValue, { color: '#2563EB' }]}>
                    {formatDuration(currentDuration)}
                  </Text>
                  <View style={styles.liveMetricLabelRow}>
                    <Clock size={16} color={colors.textSoft} />
                    <Text style={styles.liveMetricLabel}>Duration</Text>
                  </View>
                </View>
              </View>

              <View style={styles.secondaryMetrics}>
                <InfoMetric
                  icon={<Zap size={18} color="#9333EA" />}
                  bubble="#F3E8FF"
                  value={currentPace}
                  label="Avg Pace"
                />
                <InfoMetric
                  icon={<Target size={18} color="#EA580C" />}
                  bubble="#FFEDD5"
                  value={`${currentCalories}`}
                  label="Calories"
                />
              </View>

              <View style={styles.liveRoutePanel}>
                <AppMap
                  style={styles.liveRouteMap}
                  route={currentRoute}
                  userLocation={currentLocation}
                  showsUserLocation={Boolean(currentLocation)}
                />
                <View style={styles.liveRouteCopy}>
                  <Text style={styles.liveRouteTitle}>Live GPS route</Text>
                  <Text style={styles.liveRouteSubtitle}>
                    {locationError
                      ? locationError
                      : isPaused
                        ? 'Tracking is paused. Resume to continue recording your route.'
                        : currentAccuracy
                          ? `Accuracy about ${Math.round(currentAccuracy)} meters.`
                          : 'Waiting for a stable GPS signal...'}
                  </Text>
                </View>
              </View>

              <View style={styles.controlRow}>
                <AppButton
                  label={isPaused ? 'Resume' : 'Pause'}
                  variant="outline"
                  icon={
                    isPaused ? (
                      <Play size={18} color={colors.text} />
                    ) : (
                      <Pause size={18} color={colors.text} />
                    )
                  }
                  fullWidth
                  style={{ flex: 1 }}
                  onPress={() => setIsPaused((value) => !value)}
                />
                <AppButton
                  label="Finish"
                  variant="danger"
                  icon={<Square size={18} color={colors.white} />}
                  fullWidth
                  style={{ flex: 1 }}
                  onPress={handleStopWalk}
                />
              </View>
            </Card>
          )}

          <SegmentedTabs
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { value: 'week', label: 'This Week' },
              { value: 'month', label: 'This Month' },
            ]}
          />

          {activeTab === 'week' ? (
            <View style={styles.analyticsStack}>
              <Card style={styles.analyticsCard}>
                <View style={styles.analyticsHeader}>
                  <Text style={styles.analyticsTitle}>Weekly Overview</Text>
                  <Badge label="+12%" variant="primary" />
                </View>

                <View style={styles.quickStatRow}>
                  <StatTile value={weeklyStats.totalDistance} label="Total Miles" backgroundColor={colors.greenSoft} textColor="#16A34A" />
                  <StatTile value={weeklyStats.totalWalks} label="Walks" backgroundColor={colors.blueSoft} textColor="#2563EB" />
                  <StatTile value={weeklyStats.avgPace} label="Avg Pace" backgroundColor={colors.purpleSoft} textColor="#7C3AED" />
                </View>

                <View style={styles.analyticsMetaGrid}>
                  <MetaLine icon={<Clock size={16} color={colors.textSoft} />} label="Time:" value={weeklyStats.totalTime} />
                  <MetaLine icon={<Zap size={16} color={colors.textSoft} />} label="Cal:" value={`${weeklyStats.totalCalories}`} />
                </View>

                <View style={{ gap: 8 }}>
                  <View style={styles.progressHeader}>
                    <Text style={styles.progressLabel}>Weekly Goal (30 mi)</Text>
                    <Text style={styles.progressValue}>
                      {Math.round((weeklyStats.totalDistance / 30) * 100)}%
                    </Text>
                  </View>
                  <ProgressBar progress={(weeklyStats.totalDistance / 30) * 100} color="#16A34A" />
                </View>
              </Card>

              <Card style={styles.analyticsCard}>
                <Text style={styles.analyticsTitle}>Daily Distance</Text>
                <MiniAreaChart data={weeklyDistanceData} stroke="#16A34A" fillStart="#16A34A" />
              </Card>

              <Card style={styles.analyticsCard}>
                <Text style={styles.analyticsTitle}>Daily Duration (minutes)</Text>
                <MiniBarChart data={weeklyDurationData} color="#3B82F6" />
              </Card>
            </View>
          ) : (
            <View style={styles.analyticsStack}>
              <Card style={styles.analyticsCard}>
                <View style={styles.analyticsHeader}>
                  <Text style={styles.analyticsTitle}>Monthly Overview</Text>
                  <Badge label="+18%" variant="primary" />
                </View>

                <View style={styles.quickStatRow}>
                  <StatTile value={monthlyStats.totalDistance} label="Total Miles" backgroundColor={colors.greenSoft} textColor="#16A34A" />
                  <StatTile value={monthlyStats.totalWalks} label="Walks" backgroundColor={colors.blueSoft} textColor="#2563EB" />
                  <StatTile value={monthlyStats.avgPace} label="Avg Pace" backgroundColor={colors.purpleSoft} textColor="#7C3AED" />
                </View>

                <View style={styles.analyticsMetaGrid}>
                  <MetaLine icon={<Clock size={16} color={colors.textSoft} />} label="Time:" value={monthlyStats.totalTime} />
                  <MetaLine icon={<Zap size={16} color={colors.textSoft} />} label="Cal:" value={`${monthlyStats.totalCalories}`} />
                </View>

                <View style={{ gap: 8 }}>
                  <View style={styles.progressHeader}>
                    <Text style={styles.progressLabel}>Monthly Goal (120 mi)</Text>
                    <Text style={styles.progressValue}>
                      {Math.round((monthlyStats.totalDistance / 120) * 100)}%
                    </Text>
                  </View>
                  <ProgressBar progress={(monthlyStats.totalDistance / 120) * 100} color="#16A34A" />
                </View>
              </Card>

              <Card style={styles.analyticsCard}>
                <Text style={styles.analyticsTitle}>Weekly Progress</Text>
                <MiniLineChart data={monthlyDistanceData} stroke="#16A34A" />
              </Card>

              <Card style={styles.analyticsCard}>
                <Text style={styles.analyticsTitle}>Average Pace Trend (min/mile)</Text>
                <MiniAreaChart data={paceTrendData} stroke="#8B5CF6" fillStart="#8B5CF6" />
              </Card>
            </View>
          )}

          <Card style={styles.analyticsCard}>
            <View style={styles.analyticsHeader}>
              <View style={styles.achievementTitleRow}>
                <Award size={18} color="#EAB308" />
                <Text style={styles.analyticsTitle}>Achievements</Text>
              </View>
              <Badge
                label={`${walkingAchievements.filter((item) => item.unlocked).length}/${walkingAchievements.length}`}
                variant="secondary"
              />
            </View>

            <View style={styles.achievementStack}>
              {walkingAchievements.map((achievement) => (
                <View
                  key={achievement.id}
                  style={[
                    styles.achievementRow,
                    achievement.unlocked ? styles.achievementUnlocked : styles.achievementLocked,
                  ]}
                >
                  <Text style={[styles.achievementEmoji, !achievement.unlocked && { opacity: 0.45 }]}>
                    {achievement.icon}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <View style={styles.achievementRowHeader}>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.achievementName,
                            !achievement.unlocked && { color: colors.textSoft },
                          ]}
                        >
                          {achievement.name}
                        </Text>
                        <Text style={styles.achievementDescription}>{achievement.description}</Text>
                      </View>
                      {achievement.unlocked ? <Badge label="Unlocked!" variant="primary" /> : null}
                    </View>
                    {!achievement.unlocked &&
                    achievement.progress !== undefined &&
                    achievement.target ? (
                      <View style={{ marginTop: spacing.sm, gap: 6 }}>
                        <View style={styles.progressHeader}>
                          <Text style={styles.progressLabel}>Progress</Text>
                          <Text style={styles.progressValue}>
                            {achievement.progress}/{achievement.target}
                          </Text>
                        </View>
                        <ProgressBar progress={(achievement.progress / achievement.target) * 100} />
                      </View>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          </Card>

          <AppButton
            label="Share Your Progress"
            variant="outline"
            icon={<Share2 size={18} color="#16A34A" />}
            fullWidth
            style={styles.shareButton}
            textStyle={{ color: '#16A34A' }}
            onPress={() => setShowShareDialog(true)}
          />
        </View>
      </ScreenScrollView>

      <AppModal
        visible={showShareDialog}
        onClose={() => setShowShareDialog(false)}
        presentation="center"
      >
        <View style={{ gap: spacing.md }}>
          <Text style={styles.shareTitle}>Share Your Walk</Text>

          <LinearGradient
            colors={['#22C55E', '#3B82F6']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.shareSummary}
          >
            <View style={styles.shareSummaryHeader}>
              <MapPin size={18} color={colors.white} />
              <Text style={styles.shareSummaryTitle}>Walk Complete!</Text>
            </View>
            <View style={styles.shareSummaryGrid}>
              <View style={styles.shareSummaryCell}>
                <Text style={styles.shareSummaryValue}>{currentDistance.toFixed(2)}</Text>
                <Text style={styles.shareSummaryLabel}>Miles</Text>
              </View>
              <View style={styles.shareSummaryCell}>
                <Text style={styles.shareSummaryValue}>{formatDuration(currentDuration)}</Text>
                <Text style={styles.shareSummaryLabel}>Duration</Text>
              </View>
            </View>
            <View style={styles.shareSummaryFooter}>
              <View>
                <Text style={styles.shareSummaryFooterValue}>{currentCalories}</Text>
                <Text style={styles.shareSummaryLabel}>Calories</Text>
              </View>
              <View>
                <Text style={styles.shareSummaryFooterValue}>{currentPace}</Text>
                <Text style={styles.shareSummaryLabel}>Avg Pace</Text>
              </View>
            </View>
          </LinearGradient>

          <View style={{ gap: spacing.sm }}>
            <AppButton
              label="Share to Pawchio Feed"
              fullWidth
              onPress={() => {
                if (!currentDistance && !currentDuration) {
                  showAppNotice(
                    'No walk to share',
                    'Finish a walk first so there is something worth posting.',
                  );
                  return;
                }

                onShareToFeed?.(shareSummaryText);
                setShowShareDialog(false);
                showAppNotice(
                  'Shared to your feed',
                  'Your walking recap is now ready in the Pawchio feed.',
                );
              }}
            />
            <View style={styles.formActionRow}>
              <AppButton
                label="Save as Image"
                variant="outline"
                fullWidth
                style={{ flex: 1 }}
                onPress={() =>
                  shareContent({
                    title: 'Pawchio walk recap',
                    message: shareSummaryText,
                    fallbackTitle: 'Walk recap copied instead',
                  })
                }
              />
              <AppButton
                label="Copy Stats"
                variant="outline"
                fullWidth
                style={{ flex: 1 }}
                onPress={() =>
                  copyTextToClipboard(shareSummaryText, 'Walk stats copied')
                }
              />
            </View>
          </View>
        </View>
      </AppModal>
    </>
  );
}

function InfoMetric({
  icon,
  bubble,
  value,
  label,
}: {
  icon: React.ReactNode;
  bubble: string;
  value: string;
  label: string;
}) {
  return (
    <View style={styles.infoMetric}>
      <View style={[styles.infoMetricBubble, { backgroundColor: bubble }]}>{icon}</View>
      <View>
        <Text style={styles.infoMetricValue}>{value}</Text>
        <Text style={styles.infoMetricLabel}>{label}</Text>
      </View>
    </View>
  );
}

function MetaLine({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.metaLine}>
      {icon}
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

function formatDuration(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  topBar: {
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'center',
  },
  topBarTitle: {
    ...typography.h3,
    color: colors.text,
  },
  topBarSubtitle: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  heroCard: {
    overflow: 'hidden',
    borderWidth: 0,
  },
  heroGradient: {
    padding: spacing.xxxl,
  },
  heroBubbleTop: {
    position: 'absolute',
    top: -34,
    right: -34,
    width: 128,
    height: 128,
    borderRadius: 64,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  heroBubbleBottom: {
    position: 'absolute',
    bottom: -26,
    left: -26,
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  heroContent: {
    alignItems: 'center',
    gap: spacing.md,
  },
  heroIconWrap: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    ...typography.h1,
    color: colors.white,
  },
  heroSubtitle: {
    ...typography.body,
    color: 'rgba(255,255,255,0.92)',
    textAlign: 'center',
  },
  heroFootnote: {
    ...typography.caption,
    color: 'rgba(255,255,255,0.82)',
    textAlign: 'center',
  },
  heroErrorText: {
    ...typography.caption,
    color: '#FEE2E2',
    textAlign: 'center',
  },
  heroButton: {
    minWidth: 220,
    backgroundColor: colors.white,
    borderColor: colors.white,
    marginTop: spacing.sm,
  },
  liveCard: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  liveGrid: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  liveMetricBlock: {
    flex: 1,
    alignItems: 'center',
  },
  liveMetricValue: {
    fontSize: 40,
    lineHeight: 44,
    fontWeight: '700',
  },
  liveMetricLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  liveMetricLabel: {
    ...typography.body,
    color: colors.textMuted,
  },
  secondaryMetrics: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  infoMetric: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  infoMetricBubble: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoMetricValue: {
    ...typography.h3,
    color: colors.text,
  },
  infoMetricLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  liveRoutePanel: {
    gap: spacing.sm,
  },
  liveRouteMap: {
    height: 190,
  },
  liveRouteCopy: {
    gap: 4,
  },
  liveRouteTitle: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  liveRouteSubtitle: {
    ...typography.caption,
    color: colors.textMuted,
  },
  controlRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  analyticsStack: {
    gap: spacing.md,
  },
  analyticsCard: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  analyticsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  analyticsTitle: {
    ...typography.h3,
    color: colors.text,
  },
  quickStatRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  analyticsMetaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaLabel: {
    ...typography.body,
    color: colors.textMuted,
  },
  metaValue: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressLabel: {
    ...typography.body,
    color: colors.textMuted,
  },
  progressValue: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  achievementTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  achievementStack: {
    gap: spacing.md,
  },
  achievementRow: {
    borderWidth: 2,
    borderRadius: radius.md,
    padding: spacing.md,
    flexDirection: 'row',
    gap: spacing.md,
  },
  achievementUnlocked: {
    borderColor: '#FCD34D',
    backgroundColor: '#FFFBEB',
  },
  achievementLocked: {
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
  },
  achievementEmoji: {
    fontSize: 28,
  },
  achievementRowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  achievementName: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  achievementDescription: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
  },
  shareButton: {
    borderColor: '#22C55E',
  },
  shareTitle: {
    ...typography.h3,
    color: colors.text,
  },
  shareSummary: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  shareSummaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  shareSummaryTitle: {
    ...typography.h3,
    color: colors.white,
  },
  shareSummaryGrid: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  shareSummaryCell: {
    flex: 1,
    alignItems: 'center',
  },
  shareSummaryValue: {
    fontSize: 34,
    lineHeight: 38,
    fontWeight: '700',
    color: colors.white,
  },
  shareSummaryLabel: {
    ...typography.caption,
    color: 'rgba(255,255,255,0.8)',
  },
  shareSummaryFooter: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
    paddingTop: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  shareSummaryFooterValue: {
    ...typography.bodyStrong,
    color: colors.white,
    textAlign: 'center',
  },
  formActionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
