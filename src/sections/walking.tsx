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
import { walkingAchievementTemplates } from '../constants/walking';
import {
  appendNotification,
  appendWalkHistory,
  loadJoinedBuddyPostIds,
  loadJoinedBuddyUsernames,
  loadWalkHistory,
} from '../localPersistence';
import {
  calculateRouteDistanceMeters,
  estimateCalories,
  formatDistanceFromMeters,
  metersToMiles,
} from '../location';
import { copyTextToClipboard, shareContent, showAppNotice } from '../actions';
import { colors, radius, spacing, typography } from '../theme';
import { Coordinate, WalkHistoryEntry } from '../types';
import { useGpsLocation } from '../useGpsLocation';
import {
  AppButton,
  AppModal,
  AppHeader,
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

const POINTS_PER_KM = 10;
const COMPLETED_WALK_BONUS = 50;

function metersToKm(meters: number) {
  return meters / 1000;
}

function secondsToHhMm(totalSeconds: number) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hours <= 0) return `${mins}m`;
  return `${hours}h ${mins}m`;
}

function formatAvgPaceSecondsPerMile(totalDurationSeconds: number, distanceMiles: number) {
  if (!(distanceMiles > 0)) return '0:00';
  const secondsPerMile = totalDurationSeconds / distanceMiles;
  const minutes = Math.floor(secondsPerMile / 60);
  const seconds = Math.round(secondsPerMile % 60);
  const normalizedSeconds = seconds === 60 ? 0 : seconds;
  const normalizedMinutes = seconds === 60 ? minutes + 1 : minutes;
  return `${normalizedMinutes}:${normalizedSeconds.toString().padStart(2, '0')}`;
}

function calculateWalkPoints(distanceMeters: number, durationSeconds: number) {
  const distanceKm = metersToKm(distanceMeters);
  const completionBonus = COMPLETED_WALK_BONUS;
  // A small time factor encourages longer walks, without requiring speed data.
  const minutesBonus = Math.floor(Math.max(0, durationSeconds) / 60) * 2;
  return Math.max(0, Math.round(distanceKm * POINTS_PER_KM + completionBonus + minutesBonus));
}

function snapWalkLocationKey(point: Coordinate) {
  // Snap to a small grid so GPS jitter does not inflate the unique-location count.
  return `${point.latitude.toFixed(3)},${point.longitude.toFixed(3)}`;
}

function countUniqueWalkLocations(walkHistory: WalkHistoryEntry[]) {
  const uniqueLocations = new Set<string>();

  for (const entry of walkHistory) {
    const route = entry.route ?? [];
    const anchor = route[route.length - 1] ?? route[0];
    if (!anchor) continue;

    uniqueLocations.add(snapWalkLocationKey(anchor));
  }

  return uniqueLocations.size;
}

export function EnhancedWalkingTracker({
  onBack,
  onShareToFeed,
  userAvatar,
  userUsername,
  authUserId,
}: {
  onBack: () => void;
  onShareToFeed?: (summary: string) => void;
  userAvatar?: string;
  userUsername?: string;
  authUserId?: string | null;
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
  const [joinedBuddyCount, setJoinedBuddyCount] = useState(0);
  const [activeTab, setActiveTab] = useState<'week' | 'month'>('week');

  useEffect(() => {
    let isActive = true;

    void loadWalkHistory({ authUserId }).then((entries) => {
      if (isActive) {
        setWalkHistory(entries);
      }
    });

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      loadJoinedBuddyPostIds(),
      loadJoinedBuddyUsernames(),
    ]).then(([ids, usernames]) => {
      if (cancelled) return;
      setJoinedBuddyCount(usernames.length > 0 ? usernames.length : ids.length);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const analytics = useMemo(() => {
    const now = new Date();
    const startOfWeek = startOfLocalWeekMonday(now);
    const endOfWeek = new Date(startOfWeek.getTime() + 7 * 24 * 60 * 60 * 1000);

    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    const lifetimeMiles = walkHistory.reduce(
      (sum, w) => sum + metersToMiles(w.distanceMeters),
      0,
    );
    const lifetimeSeconds = walkHistory.reduce((sum, w) => sum + w.durationSeconds, 0);

    const weeklyWalks = walkHistory.filter((w) => {
      const endedAtMs = new Date(w.endedAt).getTime();
      return !Number.isNaN(endedAtMs) && endedAtMs >= startOfWeek.getTime() && endedAtMs < endOfWeek.getTime();
    });
    const monthlyWalks = walkHistory.filter((w) => {
      const endedAtMs = new Date(w.endedAt).getTime();
      return !Number.isNaN(endedAtMs) && endedAtMs >= startOfMonth.getTime() && endedAtMs < endOfMonth.getTime();
    });

    const weeklyDistanceMiles = weeklyWalks.reduce((sum, w) => sum + metersToMiles(w.distanceMeters), 0);
    const monthlyDistanceMiles = monthlyWalks.reduce((sum, w) => sum + metersToMiles(w.distanceMeters), 0);
    const weeklyDurationSeconds = weeklyWalks.reduce((sum, w) => sum + w.durationSeconds, 0);
    const monthlyDurationSeconds = monthlyWalks.reduce((sum, w) => sum + w.durationSeconds, 0);
    const weeklyCalories = weeklyWalks.reduce((sum, w) => sum + w.calories, 0);
    const monthlyCalories = monthlyWalks.reduce((sum, w) => sum + w.calories, 0);

    const weeklyAvgDistance = weeklyWalks.length
      ? weeklyDistanceMiles / weeklyWalks.length
      : 0;

    const monthlyAvgDistance = monthlyWalks.length
      ? monthlyDistanceMiles / monthlyWalks.length
      : 0;

    const weeklyStats = {
      totalDistance: roundTo(weeklyDistanceMiles, 2),
      totalWalks: weeklyWalks.length,
      totalTime: secondsToHhMm(weeklyDurationSeconds),
      avgDistance: roundTo(weeklyAvgDistance, 2),
      avgPace: formatAvgPaceSecondsPerMile(weeklyDurationSeconds, weeklyDistanceMiles),
      totalCalories: Math.round(weeklyCalories),
      monthlyDistanceMiles,
      monthlyDurationSeconds,
    };

    const monthlyStats = {
      totalDistance: roundTo(monthlyDistanceMiles, 2),
      totalWalks: monthlyWalks.length,
      totalTime: secondsToHhMm(monthlyDurationSeconds),
      avgDistance: roundTo(monthlyAvgDistance, 2),
      avgPace: formatAvgPaceSecondsPerMile(monthlyDurationSeconds, monthlyDistanceMiles),
      totalCalories: Math.round(monthlyCalories),
    };

    return {
      weeklyStats,
      monthlyStats,
      lifetimeMiles,
      lifetimeSeconds,
      monthlyDistanceMiles,
      monthlyWalks,
      weeklyWalks,
    };
  }, [walkHistory]);

  const computedAchievements = useMemo(() => {
    const totalWalks = walkHistory.length;
    const lifetimeMiles = analytics.lifetimeMiles;
    const weeklyStreakDays = computeStreakDays(walkHistory);
    const monthlyMiles = analytics.monthlyDistanceMiles;
    const uniqueLocationsVisited = countUniqueWalkLocations(walkHistory);

    const avgPaceMinPerMile = lifetimeMiles > 0 ? analytics.lifetimeSeconds / (lifetimeMiles * 60) : null;

    const computed = walkingAchievementTemplates.map((tpl) => {
      if (tpl.id === 1) {
        return { ...tpl, unlocked: totalWalks >= 1 };
      }
      if (tpl.id === 2) {
        return { ...tpl, unlocked: weeklyStreakDays >= 7, progress: weeklyStreakDays, target: 7 };
      }
      if (tpl.id === 3) {
        return { ...tpl, unlocked: lifetimeMiles >= 26.2, progress: roundTo(lifetimeMiles, 1), target: 26.2 };
      }
      if (tpl.id === 4) {
        return {
          ...tpl,
          unlocked: uniqueLocationsVisited >= 10,
          progress: uniqueLocationsVisited,
          target: 10,
        };
      }
      if (tpl.id === 5) {
        return { ...tpl, unlocked: monthlyMiles >= 50, progress: roundTo(monthlyMiles, 1), target: 50 };
      }
      if (tpl.id === 6) {
        const pace = avgPaceMinPerMile ?? Infinity;
        const unlocked = pace <= 12;
        const progress = unlocked ? 100 : Math.min(100, Math.round((12 / pace) * 100));
        return { ...tpl, unlocked, progress, target: 100 };
      }
      if (tpl.id === 7) {
        return { ...tpl, unlocked: lifetimeMiles >= 100, progress: roundTo(lifetimeMiles, 1), target: 100 };
      }
      if (tpl.id === 8) {
        return { ...tpl, unlocked: joinedBuddyCount >= 10, progress: joinedBuddyCount, target: 10 };
      }
      return tpl;
    });

    return computed;
  }, [analytics.lifetimeMiles, analytics.lifetimeSeconds, analytics.monthlyDistanceMiles, joinedBuddyCount, walkHistory]);

  const weekDistanceChart = useMemo(() => computeWeekDistanceChart(walkHistory), [walkHistory]);
  const weekDurationChart = useMemo(() => computeWeekDurationChart(walkHistory), [walkHistory]);
  const monthDistanceChart = useMemo(() => computeLast4WeeksDistanceChart(walkHistory), [walkHistory]);
  const monthPaceChart = useMemo(() => computeLast4WeeksPaceChart(walkHistory), [walkHistory]);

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
        // Debug logging for live GPS updates during walks (web / native console).
        // Helps verify raw location, accuracy, and derived stats.
        // Safe to leave enabled in development; remove or gate behind a flag for production if noisy.
        // eslint-disable-next-line no-console
        console.log('WalkingTracker location update', {
          coords: {
            latitude: nextLocation.latitude,
            longitude: nextLocation.longitude,
          },
          accuracy: nextLocation.accuracy,
          speed: nextLocation.speed,
          heading: nextLocation.heading,
          timestamp: nextLocation.timestamp,
        });

        setCurrentAccuracy(nextLocation.accuracy ?? null);
        setCurrentRoute((current) => {
          const previous = current[current.length - 1];
          if (previous?.timestamp && previous.timestamp === nextLocation.timestamp) {
            return current;
          }

          const nextRoute = current.length === 0 ? [nextLocation] : [...current, nextLocation];
          const nextDistance = calculateRouteDistanceMeters(nextRoute);
          setCurrentDistanceMeters(nextDistance);

          // eslint-disable-next-line no-console
          console.log('WalkingTracker derived stats', {
            routePoints: nextRoute.length,
            distanceMeters: nextDistance,
            distanceKm: nextDistance / 1000,
            durationSeconds: currentDuration,
          });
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
      const nextPointsEarned = calculateWalkPoints(currentDistanceMeters, currentDuration);
      const nextHistoryEntry: WalkHistoryEntry = {
        id: `walk-${Date.now()}`,
        startedAt: walkStartedAt,
        endedAt: new Date().toISOString(),
        distanceMeters: currentDistanceMeters,
        durationSeconds: currentDuration,
        calories: currentCalories,
        pointsEarned: nextPointsEarned,
        route: currentRoute,
      };

      setWalkHistory((current) => [nextHistoryEntry, ...current]);
      void appendWalkHistory(nextHistoryEntry, authUserId);

      void appendNotification({
        id: `notif-walk-${Date.now()}`,
        type: 'follow',
        username: userUsername || 'You',
        userAvatar: userAvatar || '',
        message: `completed a walk (${formatDistanceFromMeters(
          currentDistanceMeters,
        )}) · +${nextPointsEarned} points`,
        timestamp: 'Just now',
        postImage: userAvatar || undefined,
      });
    }
    setWalkStartedAt(null);
    setShowShareDialog(true);
  };

  const shareSummaryText = `Walk recap: ${currentDistance.toFixed(2)} miles in ${formatDuration(
    currentDuration,
  )}, ${currentCalories} calories, ${currentPace} avg pace.`;

  return (
    <>
      <ScreenScrollView backgroundColor={colors.surface}>
        <AppHeader
          left={
            <AppButton
              variant="ghost"
              size="icon"
              icon={<ArrowLeft size={20} color={colors.text} />}
              onPress={onBack}
            />
          }
          title="Walking Tracker"
          subtitle="Track your adventures with your pup"
        />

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
                  showZoomControls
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
                  <StatTile value={analytics.weeklyStats.totalDistance} label="Total Miles" backgroundColor={colors.greenSoft} textColor="#16A34A" />
                  <StatTile value={analytics.weeklyStats.totalWalks} label="Walks" backgroundColor={colors.blueSoft} textColor="#2563EB" />
                  <StatTile value={analytics.weeklyStats.avgPace} label="Avg Pace" backgroundColor={colors.purpleSoft} textColor="#7C3AED" />
                </View>

                <View style={styles.analyticsMetaGrid}>
                  <MetaLine icon={<Clock size={16} color={colors.textSoft} />} label="Time:" value={analytics.weeklyStats.totalTime} />
                  <MetaLine icon={<Zap size={16} color={colors.textSoft} />} label="Cal:" value={`${analytics.weeklyStats.totalCalories}`} />
                </View>

                <View style={{ gap: 8 }}>
                  <View style={styles.progressHeader}>
                    <Text style={styles.progressLabel}>Weekly Goal (30 mi)</Text>
                    <Text style={styles.progressValue}>
                      {Math.round((analytics.weeklyStats.totalDistance / 30) * 100)}%
                    </Text>
                  </View>
                  <ProgressBar progress={(analytics.weeklyStats.totalDistance / 30) * 100} color="#16A34A" />
                </View>
              </Card>

              <Card style={styles.analyticsCard}>
                <Text style={styles.analyticsTitle}>Daily Distance</Text>
                <MiniAreaChart data={weekDistanceChart} stroke="#16A34A" fillStart="#16A34A" />
              </Card>

              <Card style={styles.analyticsCard}>
                <Text style={styles.analyticsTitle}>Daily Duration (minutes)</Text>
                <MiniBarChart data={weekDurationChart} color="#3B82F6" />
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
                  <StatTile value={analytics.monthlyStats.totalDistance} label="Total Miles" backgroundColor={colors.greenSoft} textColor="#16A34A" />
                  <StatTile value={analytics.monthlyStats.totalWalks} label="Walks" backgroundColor={colors.blueSoft} textColor="#2563EB" />
                  <StatTile value={analytics.monthlyStats.avgPace} label="Avg Pace" backgroundColor={colors.purpleSoft} textColor="#7C3AED" />
                </View>

                <View style={styles.analyticsMetaGrid}>
                  <MetaLine icon={<Clock size={16} color={colors.textSoft} />} label="Time:" value={analytics.monthlyStats.totalTime} />
                  <MetaLine icon={<Zap size={16} color={colors.textSoft} />} label="Cal:" value={`${analytics.monthlyStats.totalCalories}`} />
                </View>

                <View style={{ gap: 8 }}>
                  <View style={styles.progressHeader}>
                    <Text style={styles.progressLabel}>Monthly Goal (120 mi)</Text>
                    <Text style={styles.progressValue}>
                      {Math.round((analytics.monthlyStats.totalDistance / 120) * 100)}%
                    </Text>
                  </View>
                  <ProgressBar progress={(analytics.monthlyStats.totalDistance / 120) * 100} color="#16A34A" />
                </View>
              </Card>

              <Card style={styles.analyticsCard}>
                <Text style={styles.analyticsTitle}>Weekly Progress</Text>
                <MiniLineChart data={monthDistanceChart} stroke="#16A34A" />
              </Card>

              <Card style={styles.analyticsCard}>
                <Text style={styles.analyticsTitle}>Average Pace Trend (min/mile)</Text>
                <MiniAreaChart data={monthPaceChart} stroke="#8B5CF6" fillStart="#8B5CF6" />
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
                label={`${computedAchievements.filter((item) => item.unlocked).length}/${computedAchievements.length}`}
                variant="secondary"
              />
            </View>

            <View style={styles.achievementStack}>
              {computedAchievements.map((achievement) => (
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

function roundTo(n: number, decimals: number) {
  const p = 10 ** decimals;
  return Math.round(n * p) / p;
}

function startOfLocalWeekMonday(date: Date) {
  const d = new Date(date);
  const day = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diff = (day + 6) % 7; // how many days since Monday
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function localDayKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

function computeStreakDays(walkHistory: WalkHistoryEntry[]) {
  const dayKeys = new Set<string>();
  for (const entry of walkHistory) {
    const endedAtMs = new Date(entry.endedAt).getTime();
    if (Number.isNaN(endedAtMs)) continue;
    const ended = new Date(endedAtMs);
    ended.setHours(0, 0, 0, 0);
    dayKeys.add(localDayKey(ended));
  }

  let streak = 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  // Count back from today.
  while (dayKeys.has(localDayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

function computeWeekDistanceChart(walkHistory: WalkHistoryEntry[]) {
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const start = startOfLocalWeekMonday(new Date());
  const DAY_MS = 24 * 60 * 60 * 1000;

  return labels.map((label, index) => {
    const dayStart = new Date(start.getTime() + index * DAY_MS);
    const dayEnd = new Date(dayStart.getTime() + DAY_MS);
    let miles = 0;

    for (const entry of walkHistory) {
      const endedAtMs = new Date(entry.endedAt).getTime();
      if (Number.isNaN(endedAtMs)) continue;
      if (endedAtMs >= dayStart.getTime() && endedAtMs < dayEnd.getTime()) {
        miles += metersToMiles(entry.distanceMeters);
      }
    }

    return { label, value: roundTo(miles, 2) };
  });
}

function computeWeekDurationChart(walkHistory: WalkHistoryEntry[]) {
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const start = startOfLocalWeekMonday(new Date());
  const DAY_MS = 24 * 60 * 60 * 1000;

  return labels.map((label, index) => {
    const dayStart = new Date(start.getTime() + index * DAY_MS);
    const dayEnd = new Date(dayStart.getTime() + DAY_MS);
    let minutes = 0;

    for (const entry of walkHistory) {
      const endedAtMs = new Date(entry.endedAt).getTime();
      if (Number.isNaN(endedAtMs)) continue;
      if (endedAtMs >= dayStart.getTime() && endedAtMs < dayEnd.getTime()) {
        minutes += entry.durationSeconds / 60;
      }
    }

    return { label, value: roundTo(minutes, 0) };
  });
}

function computeLast4WeeksDistanceChart(walkHistory: WalkHistoryEntry[]) {
  const labels = ['W1', 'W2', 'W3', 'W4'];
  const startOfThisWeek = startOfLocalWeekMonday(new Date());
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  const start = new Date(startOfThisWeek.getTime() - 3 * WEEK_MS);

  return labels.map((label, index) => {
    const weekStart = new Date(start.getTime() + index * WEEK_MS);
    const weekEnd = new Date(weekStart.getTime() + WEEK_MS);
    let miles = 0;

    for (const entry of walkHistory) {
      const endedAtMs = new Date(entry.endedAt).getTime();
      if (Number.isNaN(endedAtMs)) continue;
      if (endedAtMs >= weekStart.getTime() && endedAtMs < weekEnd.getTime()) {
        miles += metersToMiles(entry.distanceMeters);
      }
    }

    return { label, value: roundTo(miles, 2) };
  });
}

function computeLast4WeeksPaceChart(walkHistory: WalkHistoryEntry[]) {
  const labels = ['W1', 'W2', 'W3', 'W4'];
  const startOfThisWeek = startOfLocalWeekMonday(new Date());
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  const start = new Date(startOfThisWeek.getTime() - 3 * WEEK_MS);

  return labels.map((label, index) => {
    const weekStart = new Date(start.getTime() + index * WEEK_MS);
    const weekEnd = new Date(weekStart.getTime() + WEEK_MS);
    let miles = 0;
    let seconds = 0;

    for (const entry of walkHistory) {
      const endedAtMs = new Date(entry.endedAt).getTime();
      if (Number.isNaN(endedAtMs)) continue;
      if (endedAtMs >= weekStart.getTime() && endedAtMs < weekEnd.getTime()) {
        miles += metersToMiles(entry.distanceMeters);
        seconds += entry.durationSeconds;
      }
    }

    const minutesPerMile = miles > 0 ? seconds / 60 / miles : 0;
    return { label, value: roundTo(minutesPerMile, 1) };
  });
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
