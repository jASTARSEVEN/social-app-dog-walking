import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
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
  loadWalkDistanceUnitPreference,
  loadJoinedBuddyPostIds,
  loadJoinedBuddyUsernames,
  loadWalkHistory,
  saveWalkDistanceUnitPreference,
} from '../localPersistence';
import {
  DISTANCE_UNIT_OPTIONS,
  calculateRouteDistanceMeters,
  estimateCalories,
  formatDistanceFromMeters,
  formatPaceFromMeters,
  getWebLocationRestrictionMessage,
  isReliableLocationPoint,
  metersToDistance,
  metersToMiles,
} from '../location';
import { copyTextToClipboard, shareContent, showAppNotice } from '../actions';
import { colors, radius, spacing, typography } from '../theme';
import { Coordinate, DistanceUnit, WalkHistoryEntry } from '../types';
import { useGpsLocation } from '../useGpsLocation';
import {
  WALKING_LOCATION_TASK,
  clearWalkingRouteBuffer,
  readWalkingRouteBuffer,
  seedWalkingRouteBuffer,
} from '../walkingBackgroundTask';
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
const WEEKLY_GOAL_METERS = 30 * 1609.344;
const MONTHLY_GOAL_METERS = 120 * 1609.344;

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
    setCurrentLocation,
  } = useGpsLocation();
  const walkClockStartMsRef = useRef<number | null>(null);
  const accumulatedPausedMsRef = useRef(0);
  const pauseBeganAtMsRef = useRef<number | null>(null);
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
  const [distanceUnit, setDistanceUnit] = useState<DistanceUnit>('mi');
  const [distanceUnitLoaded, setDistanceUnitLoaded] = useState(false);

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

    void loadWalkDistanceUnitPreference().then((unit) => {
      if (cancelled) {
        return;
      }

      setDistanceUnit(unit);
      setDistanceUnitLoaded(true);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!distanceUnitLoaded) {
      return;
    }

    void saveWalkDistanceUnitPreference(distanceUnit);
  }, [distanceUnit, distanceUnitLoaded]);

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
    const lifetimeMeters = walkHistory.reduce((sum, w) => sum + w.distanceMeters, 0);
    const lifetimeSeconds = walkHistory.reduce((sum, w) => sum + w.durationSeconds, 0);

    const weeklyWalks = walkHistory.filter((w) => {
      const endedAtMs = new Date(w.endedAt).getTime();
      return !Number.isNaN(endedAtMs) && endedAtMs >= startOfWeek.getTime() && endedAtMs < endOfWeek.getTime();
    });
    const monthlyWalks = walkHistory.filter((w) => {
      const endedAtMs = new Date(w.endedAt).getTime();
      return !Number.isNaN(endedAtMs) && endedAtMs >= startOfMonth.getTime() && endedAtMs < endOfMonth.getTime();
    });

    const monthlyDistanceMiles = monthlyWalks.reduce((sum, w) => sum + metersToMiles(w.distanceMeters), 0);
    const weeklyDistanceMeters = weeklyWalks.reduce((sum, w) => sum + w.distanceMeters, 0);
    const monthlyDistanceMeters = monthlyWalks.reduce((sum, w) => sum + w.distanceMeters, 0);
    const weeklyDurationSeconds = weeklyWalks.reduce((sum, w) => sum + w.durationSeconds, 0);
    const monthlyDurationSeconds = monthlyWalks.reduce((sum, w) => sum + w.durationSeconds, 0);
    const weeklyCalories = weeklyWalks.reduce((sum, w) => sum + w.calories, 0);
    const monthlyCalories = monthlyWalks.reduce((sum, w) => sum + w.calories, 0);

    const weeklyStats = {
      totalDistanceMeters: weeklyDistanceMeters,
      totalWalks: weeklyWalks.length,
      totalTime: secondsToHhMm(weeklyDurationSeconds),
      avgDistanceMeters: weeklyWalks.length ? weeklyDistanceMeters / weeklyWalks.length : 0,
      avgPace: formatPaceFromMeters(weeklyDurationSeconds, weeklyDistanceMeters, distanceUnit),
      totalCalories: Math.round(weeklyCalories),
    };

    const monthlyStats = {
      totalDistanceMeters: monthlyDistanceMeters,
      totalWalks: monthlyWalks.length,
      totalTime: secondsToHhMm(monthlyDurationSeconds),
      avgDistanceMeters: monthlyWalks.length ? monthlyDistanceMeters / monthlyWalks.length : 0,
      avgPace: formatPaceFromMeters(monthlyDurationSeconds, monthlyDistanceMeters, distanceUnit),
      totalCalories: Math.round(monthlyCalories),
    };

    return {
      weeklyStats,
      monthlyStats,
      lifetimeMiles,
      lifetimeMeters,
      lifetimeSeconds,
      monthlyDistanceMeters,
      monthlyDistanceMiles,
      weeklyDistanceMeters,
      monthlyWalks,
      weeklyWalks,
    };
  }, [walkHistory, distanceUnit]);

  const computedAchievements = useMemo(() => {
    const totalWalks = walkHistory.length;
    const lifetimeMiles = metersToMiles(analytics.lifetimeMeters);
    const weeklyStreakDays = computeStreakDays(walkHistory);
    const monthlyMiles = metersToMiles(analytics.monthlyDistanceMeters);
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
  }, [analytics.lifetimeMeters, analytics.lifetimeSeconds, analytics.monthlyDistanceMeters, joinedBuddyCount, walkHistory]);

  const weekDistanceChart = useMemo(
    () => computeWeekDistanceChart(walkHistory, distanceUnit),
    [walkHistory, distanceUnit],
  );
  const weekDurationChart = useMemo(() => computeWeekDurationChart(walkHistory), [walkHistory]);
  const monthDistanceChart = useMemo(
    () => computeLast4WeeksDistanceChart(walkHistory, distanceUnit),
    [walkHistory, distanceUnit],
  );
  const monthPaceChart = useMemo(
    () => computeLast4WeeksPaceChart(walkHistory, distanceUnit),
    [walkHistory, distanceUnit],
  );

  const distanceLabel = formatDistanceFromMeters(currentDistanceMeters, distanceUnit);
  const currentRateLabel = distanceUnit === 'm' ? 'Avg Speed' : 'Avg Pace';
  const currentRateValue = formatPaceFromMeters(
    currentDuration,
    currentDistanceMeters,
    distanceUnit,
  );
  const distanceTrendTitle = `Daily Distance (${distanceUnit})`;
  const weeklyTrendTitle = `4-Week Distance Trend (${distanceUnit})`;
  const paceTrendTitle =
    distanceUnit === 'm'
      ? 'Average Speed Trend (m/min)'
      : `Average Pace Trend (min/${distanceUnit})`;

  useEffect(() => {
    if (!isTracking) {
      return;
    }

    const tick = () => {
      const start = walkClockStartMsRef.current;
      if (start == null) {
        return;
      }
      const pausedTotal = accumulatedPausedMsRef.current;
      const pauseBegin = pauseBeganAtMsRef.current;
      const end = pauseBegin ?? Date.now();
      setCurrentDuration(
        Math.max(0, Math.floor((end - start - pausedTotal) / 1000)),
      );
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [isTracking, isPaused]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active' || !isTracking) {
        return;
      }
      const start = walkClockStartMsRef.current;
      if (start == null) {
        return;
      }
      const pausedTotal = accumulatedPausedMsRef.current;
      const pauseBegin = pauseBeganAtMsRef.current;
      const end = pauseBegin ?? Date.now();
      setCurrentDuration(
        Math.max(0, Math.floor((end - start - pausedTotal) / 1000)),
      );
    });
    return () => sub.remove();
  }, [isTracking]);

  useEffect(() => {
    if (!isTracking || isPaused) {
      stopWatching();
      if (Platform.OS !== 'web') {
        void Location.stopLocationUpdatesAsync(WALKING_LOCATION_TASK).catch(() => {});
      }
      return;
    }

    if (Platform.OS === 'web') {
      void startWatching({
        filterReliablePoints: true,
        onLocation: (nextLocation) => {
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

            const nextRoute =
              current.length === 0 ? [nextLocation] : [...current, nextLocation];
            const nextDistance = calculateRouteDistanceMeters(nextRoute);
            setCurrentDistanceMeters(nextDistance);

            // eslint-disable-next-line no-console
            console.log('WalkingTracker derived stats', {
              routePoints: nextRoute.length,
              distanceMeters: nextDistance,
              distanceKm: nextDistance / 1000,
            });
            return nextRoute;
          });
        },
      });

      return () => {
        stopWatching();
      };
    }

    let cancelled = false;
    let pollTimer: ReturnType<typeof setInterval> | undefined;

    void (async () => {
      try {
        await Location.startLocationUpdatesAsync(WALKING_LOCATION_TASK, {
          accuracy: Location.Accuracy.BestForNavigation,
          distanceInterval: 5,
          timeInterval: 2000,
          activityType: Location.LocationActivityType.Fitness,
          pausesUpdatesAutomatically: false,
          showsBackgroundLocationIndicator: true,
          foregroundService: {
            notificationTitle: 'Walking Tracker active',
            notificationBody: 'Pawchio is recording your GPS route in the background.',
          },
        });
      } catch {
        if (!cancelled) {
          void startWatching({
            filterReliablePoints: true,
            onLocation: (nextLocation) => {
              setCurrentAccuracy(nextLocation.accuracy ?? null);
              setCurrentRoute((current) => {
                const previous = current[current.length - 1];
                if (previous?.timestamp && previous.timestamp === nextLocation.timestamp) {
                  return current;
                }

                const nextRoute =
                  current.length === 0 ? [nextLocation] : [...current, nextLocation];
                const nextDistance = calculateRouteDistanceMeters(nextRoute);
                setCurrentDistanceMeters(nextDistance);
                return nextRoute;
              });
              setCurrentLocation(nextLocation);
            },
          });
        }
        return;
      }

      const mergeBuffer = async () => {
        if (cancelled) {
          return;
        }
        const buffer = await readWalkingRouteBuffer();
        if (!buffer.length) {
          return;
        }

        const filtered: Coordinate[] = [];
        for (const pt of buffer) {
          const last = filtered[filtered.length - 1];
          if (last?.timestamp === pt.timestamp) {
            continue;
          }
          if (!isReliableLocationPoint(pt, last)) {
            continue;
          }
          filtered.push(pt);
        }

        if (!filtered.length) {
          return;
        }

        const nextDistance = calculateRouteDistanceMeters(filtered);
        setCurrentRoute(filtered);
        setCurrentDistanceMeters(nextDistance);
        setCurrentAccuracy(filtered[filtered.length - 1]?.accuracy ?? null);
        const last = filtered[filtered.length - 1];
        if (last) {
          setCurrentLocation(last);
        }
      };

      pollTimer = setInterval(() => void mergeBuffer(), 500);
      void mergeBuffer();
    })();

    return () => {
      cancelled = true;
      if (pollTimer) {
        clearInterval(pollTimer);
      }
      void Location.stopLocationUpdatesAsync(WALKING_LOCATION_TASK).catch(() => {});
      stopWatching();
    };
  }, [isPaused, isTracking, setCurrentLocation, startWatching, stopWatching]);

  const currentCalories = useMemo(
    () => estimateCalories(currentDistanceMeters),
    [currentDistanceMeters],
  );

  const latestWalkSummary = useMemo(() => {
    const latestWalk = walkHistory[0];
    if (!latestWalk) {
      return null;
    }

    return `${formatDistanceFromMeters(latestWalk.distanceMeters, distanceUnit)} in ${formatDuration(
      latestWalk.durationSeconds,
    )}`;
  }, [distanceUnit, walkHistory]);

  const toggleWalkPause = useCallback(() => {
    setIsPaused((wasPaused) => {
      if (!wasPaused) {
        pauseBeganAtMsRef.current = Date.now();
      } else {
        const b = pauseBeganAtMsRef.current;
        if (b != null) {
          accumulatedPausedMsRef.current += Date.now() - b;
        }
        pauseBeganAtMsRef.current = null;
      }
      return !wasPaused;
    });
  }, []);

  const handleStartWalk = async () => {
    const initialLocation = await requestCurrentLocation();
    if (!initialLocation) {
      const reason =
        getWebLocationRestrictionMessage() ??
        locationError ??
        'Allow location access and wait for a GPS fix before starting a tracked walk.';
      showAppNotice(
        'Location required',
        reason,
      );
      return;
    }

    walkClockStartMsRef.current = Date.now();
    accumulatedPausedMsRef.current = 0;
    pauseBeganAtMsRef.current = null;

    if (Platform.OS !== 'web') {
      await clearWalkingRouteBuffer();
      await seedWalkingRouteBuffer([initialLocation]);
      void Location.requestBackgroundPermissionsAsync();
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
    walkClockStartMsRef.current = null;
    accumulatedPausedMsRef.current = 0;
    pauseBeganAtMsRef.current = null;

    stopWatching();
    if (Platform.OS !== 'web') {
      void Location.stopLocationUpdatesAsync(WALKING_LOCATION_TASK).catch(() => {});
      void clearWalkingRouteBuffer();
    }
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
          distanceUnit,
        )}) · +${nextPointsEarned} points`,
        timestamp: 'Just now',
        postImage: userAvatar || undefined,
      });
    }
    setWalkStartedAt(null);
    setShowShareDialog(true);
  };

  const shareSummaryText = `Walk recap: ${distanceLabel} in ${formatDuration(
    currentDuration,
  )}, ${currentCalories} calories, ${currentRateLabel.toLowerCase()} ${currentRateValue}.`;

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
                    {locationError
                      ? locationError
                      : permissionState === 'granted'
                        ? 'Location access is ready for live tracking.'
                        : 'Location access will be requested when you start your walk.'}
                  </Text>
                </View>
              </LinearGradient>
            </Card>
          ) : (
            <Card style={styles.liveCard}>
              <View style={styles.liveGrid}>
                <View style={styles.liveMetricBlock}>
                  <Text style={[styles.liveMetricValue, { color: '#16A34A' }]}>
                    {distanceLabel}
                  </Text>
                  <View style={styles.liveMetricLabelRow}>
                    <MapPin size={16} color={colors.textSoft} />
                    <Text style={styles.liveMetricLabel}>Distance</Text>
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
                  value={currentRateValue}
                  label={currentRateLabel}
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
                  onPress={toggleWalkPause}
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

          <Card style={styles.unitCard}>
            <View style={styles.unitCopy}>
              <Text style={styles.unitTitle}>Distance units</Text>
              <Text style={styles.unitSubtitle}>
                Choose how walk distance is displayed across the tracker.
              </Text>
            </View>
            <SegmentedTabs
              value={distanceUnit}
              onChange={setDistanceUnit}
              options={DISTANCE_UNIT_OPTIONS}
            />
          </Card>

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
                  <StatTile
                    value={formatDistanceFromMeters(
                      analytics.weeklyStats.totalDistanceMeters,
                      distanceUnit,
                    )}
                    label="Total Distance"
                    backgroundColor={colors.greenSoft}
                    textColor="#16A34A"
                  />
                  <StatTile value={analytics.weeklyStats.totalWalks} label="Walks" backgroundColor={colors.blueSoft} textColor="#2563EB" />
                  <StatTile
                    value={analytics.weeklyStats.avgPace}
                    label={currentRateLabel}
                    backgroundColor={colors.purpleSoft}
                    textColor="#7C3AED"
                  />
                </View>

                <View style={styles.analyticsMetaGrid}>
                  <MetaLine icon={<Clock size={16} color={colors.textSoft} />} label="Time:" value={analytics.weeklyStats.totalTime} />
                  <MetaLine icon={<Zap size={16} color={colors.textSoft} />} label="Cal:" value={`${analytics.weeklyStats.totalCalories}`} />
                </View>

                <View style={{ gap: 8 }}>
                  <View style={styles.progressHeader}>
                    <Text style={styles.progressLabel}>Weekly Goal</Text>
                    <Text style={styles.progressValue}>
                      {formatDistanceFromMeters(WEEKLY_GOAL_METERS, distanceUnit)}
                    </Text>
                  </View>
                  <ProgressBar
                    progress={(analytics.weeklyStats.totalDistanceMeters / WEEKLY_GOAL_METERS) * 100}
                    color="#16A34A"
                  />
                  <Text style={styles.progressCaption}>
                    {Math.round((analytics.weeklyStats.totalDistanceMeters / WEEKLY_GOAL_METERS) * 100)}% complete
                  </Text>
                </View>
              </Card>

              <Card style={styles.analyticsCard}>
                <Text style={styles.analyticsTitle}>{distanceTrendTitle}</Text>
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
                  <StatTile
                    value={formatDistanceFromMeters(
                      analytics.monthlyStats.totalDistanceMeters,
                      distanceUnit,
                    )}
                    label="Total Distance"
                    backgroundColor={colors.greenSoft}
                    textColor="#16A34A"
                  />
                  <StatTile value={analytics.monthlyStats.totalWalks} label="Walks" backgroundColor={colors.blueSoft} textColor="#2563EB" />
                  <StatTile
                    value={analytics.monthlyStats.avgPace}
                    label={currentRateLabel}
                    backgroundColor={colors.purpleSoft}
                    textColor="#7C3AED"
                  />
                </View>

                <View style={styles.analyticsMetaGrid}>
                  <MetaLine icon={<Clock size={16} color={colors.textSoft} />} label="Time:" value={analytics.monthlyStats.totalTime} />
                  <MetaLine icon={<Zap size={16} color={colors.textSoft} />} label="Cal:" value={`${analytics.monthlyStats.totalCalories}`} />
                </View>

                <View style={{ gap: 8 }}>
                  <View style={styles.progressHeader}>
                    <Text style={styles.progressLabel}>Monthly Goal</Text>
                    <Text style={styles.progressValue}>
                      {formatDistanceFromMeters(MONTHLY_GOAL_METERS, distanceUnit)}
                    </Text>
                  </View>
                  <ProgressBar
                    progress={(analytics.monthlyStats.totalDistanceMeters / MONTHLY_GOAL_METERS) * 100}
                    color="#16A34A"
                  />
                  <Text style={styles.progressCaption}>
                    {Math.round((analytics.monthlyStats.totalDistanceMeters / MONTHLY_GOAL_METERS) * 100)}% complete
                  </Text>
                </View>
              </Card>

              <Card style={styles.analyticsCard}>
                <Text style={styles.analyticsTitle}>{weeklyTrendTitle}</Text>
                <MiniLineChart data={monthDistanceChart} stroke="#16A34A" />
              </Card>

              <Card style={styles.analyticsCard}>
                <Text style={styles.analyticsTitle}>{paceTrendTitle}</Text>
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
                <Text style={styles.shareSummaryValue}>{distanceLabel}</Text>
                <Text style={styles.shareSummaryLabel}>Distance</Text>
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
                <Text style={styles.shareSummaryFooterValue}>{currentRateValue}</Text>
                <Text style={styles.shareSummaryLabel}>{currentRateLabel}</Text>
              </View>
            </View>
          </LinearGradient>

          <View style={{ gap: spacing.sm }}>
            <AppButton
              label="Share to Pawchio Feed"
              fullWidth
              onPress={() => {
                if (!currentDistanceMeters && !currentDuration) {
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

function computeWeekDistanceChart(
  walkHistory: WalkHistoryEntry[],
  distanceUnit: DistanceUnit,
) {
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const start = startOfLocalWeekMonday(new Date());
  const DAY_MS = 24 * 60 * 60 * 1000;

  return labels.map((label, index) => {
    const dayStart = new Date(start.getTime() + index * DAY_MS);
    const dayEnd = new Date(dayStart.getTime() + DAY_MS);
    let distance = 0;

    for (const entry of walkHistory) {
      const endedAtMs = new Date(entry.endedAt).getTime();
      if (Number.isNaN(endedAtMs)) continue;
      if (endedAtMs >= dayStart.getTime() && endedAtMs < dayEnd.getTime()) {
        distance += metersToDistance(entry.distanceMeters, distanceUnit);
      }
    }

    return { label, value: roundTo(distance, distanceUnit === 'm' ? 0 : 2) };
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

function computeLast4WeeksDistanceChart(
  walkHistory: WalkHistoryEntry[],
  distanceUnit: DistanceUnit,
) {
  const labels = ['W1', 'W2', 'W3', 'W4'];
  const startOfThisWeek = startOfLocalWeekMonday(new Date());
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  const start = new Date(startOfThisWeek.getTime() - 3 * WEEK_MS);

  return labels.map((label, index) => {
    const weekStart = new Date(start.getTime() + index * WEEK_MS);
    const weekEnd = new Date(weekStart.getTime() + WEEK_MS);
    let distance = 0;

    for (const entry of walkHistory) {
      const endedAtMs = new Date(entry.endedAt).getTime();
      if (Number.isNaN(endedAtMs)) continue;
      if (endedAtMs >= weekStart.getTime() && endedAtMs < weekEnd.getTime()) {
        distance += metersToDistance(entry.distanceMeters, distanceUnit);
      }
    }

    return { label, value: roundTo(distance, distanceUnit === 'm' ? 0 : 2) };
  });
}

function computeLast4WeeksPaceChart(
  walkHistory: WalkHistoryEntry[],
  distanceUnit: DistanceUnit,
) {
  const labels = ['W1', 'W2', 'W3', 'W4'];
  const startOfThisWeek = startOfLocalWeekMonday(new Date());
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  const start = new Date(startOfThisWeek.getTime() - 3 * WEEK_MS);

  return labels.map((label, index) => {
    const weekStart = new Date(start.getTime() + index * WEEK_MS);
    const weekEnd = new Date(weekStart.getTime() + WEEK_MS);
    let distance = 0;
    let seconds = 0;

    for (const entry of walkHistory) {
      const endedAtMs = new Date(entry.endedAt).getTime();
      if (Number.isNaN(endedAtMs)) continue;
      if (endedAtMs >= weekStart.getTime() && endedAtMs < weekEnd.getTime()) {
        distance += metersToDistance(entry.distanceMeters, distanceUnit);
        seconds += entry.durationSeconds;
      }
    }

    if (!(distance > 0) || !(seconds > 0)) {
      return { label, value: 0 };
    }

    const rate =
      distanceUnit === 'm'
        ? distance / (seconds / 60)
        : seconds / 60 / distance;

    return { label, value: roundTo(rate, distanceUnit === 'm' ? 0 : 1) };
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
  unitCard: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  unitCopy: {
    gap: 4,
  },
  unitTitle: {
    ...typography.h3,
    color: colors.text,
  },
  unitSubtitle: {
    ...typography.caption,
    color: colors.textMuted,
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
  progressCaption: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'right',
    marginTop: 2,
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
