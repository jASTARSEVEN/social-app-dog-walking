import React, { useEffect, useMemo, useRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, {
  MapPressEvent,
  Marker,
  Polyline,
  PROVIDER_GOOGLE,
  Region,
} from 'react-native-maps';
import { buildRegionFromCoordinates, DEFAULT_COORDINATE } from '../location';
import { colors, radius, shadows, spacing } from '../theme';
import type { AppMapProps } from './AppMap.types';

export function AppMap({
  style,
  markers = [],
  route = [],
  userLocation,
  draftPin,
  onMarkerPress,
  onMapPress,
  showsUserLocation = true,
  showZoomControls = false,
}: AppMapProps) {
  const mapRef = useRef<MapView | null>(null);
  const currentRegionRef = useRef<Region | null>(null);
  const manualViewportRef = useRef(false);
  const region = useMemo(() => {
    const points = [
      ...(userLocation ? [userLocation] : []),
      ...markers.map((marker) => marker.coordinate),
      ...(draftPin ? [draftPin] : []),
      ...route,
    ];

    return buildRegionFromCoordinates(points.length ? points : [DEFAULT_COORDINATE]);
  }, [draftPin, markers, route, userLocation]);

  useEffect(() => {
    if (!currentRegionRef.current) {
      currentRegionRef.current = region;
    }
  }, [region]);

  const fitPoints = useMemo(
    () => [
      ...(userLocation ? [userLocation] : []),
      ...markers.map((marker) => marker.coordinate),
      ...(draftPin ? [draftPin] : []),
      ...route,
    ],
    [draftPin, markers, route, userLocation],
  );

  useEffect(() => {
    if (!mapRef.current || fitPoints.length === 0) {
      return;
    }

    if (manualViewportRef.current && showZoomControls) {
      return;
    }

    if (fitPoints.length === 1) {
      const nextRegion = buildRegionFromCoordinates(fitPoints);
      currentRegionRef.current = nextRegion;
      mapRef.current.animateToRegion(nextRegion, 300);
      return;
    }

    mapRef.current.fitToCoordinates(fitPoints, {
      animated: true,
      edgePadding: {
        top: 56,
        right: 56,
        bottom: 56,
        left: 56,
      },
    });
  }, [fitPoints, showZoomControls]);

  const handleZoom = (direction: 'in' | 'out') => {
    const baseRegion = currentRegionRef.current ?? region;
    if (!mapRef.current || !baseRegion) {
      return;
    }

    manualViewportRef.current = true;
    const zoomFactor = direction === 'in' ? 0.5 : 2;
    const nextRegion: Region = {
      ...baseRegion,
      latitudeDelta: Math.min(
        120,
        Math.max(0.0008, baseRegion.latitudeDelta * zoomFactor),
      ),
      longitudeDelta: Math.min(
        120,
        Math.max(0.0008, baseRegion.longitudeDelta * zoomFactor),
      ),
    };

    currentRegionRef.current = nextRegion;
    mapRef.current.animateToRegion(nextRegion, 180);
  };

  const nativeGoogleProvider =
    Platform.OS === 'android'
      ? process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY
        ? PROVIDER_GOOGLE
        : undefined
      : Platform.OS === 'ios'
        ? process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_API_KEY
          ? PROVIDER_GOOGLE
          : undefined
        : undefined;

  return (
    <View style={[styles.container, style]}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={region}
        provider={nativeGoogleProvider}
        mapType="standard"
        loadingEnabled
        showsUserLocation={showsUserLocation}
        showsMyLocationButton
        showsCompass
        onRegionChangeComplete={(nextRegion) => {
          currentRegionRef.current = nextRegion;
        }}
        onPress={
          onMapPress
            ? (event: MapPressEvent) =>
                onMapPress({
                  latitude: event.nativeEvent.coordinate.latitude,
                  longitude: event.nativeEvent.coordinate.longitude,
                })
            : undefined
        }
      >
        {markers.map((marker) => (
          <Marker
            key={marker.id}
            coordinate={marker.coordinate}
            title={marker.title}
            description={marker.description}
            pinColor={marker.pinColor || colors.primary}
            onPress={() => onMarkerPress?.(marker.id)}
          />
        ))}

        {draftPin ? (
          <Marker
            coordinate={draftPin}
            title="New place pin"
            description="This will be used for the place you are adding."
            pinColor={colors.primary}
          />
        ) : null}

        {route.length > 1 ? (
          <Polyline coordinates={route} strokeColor={colors.primary} strokeWidth={4} />
        ) : null}
      </MapView>

      {showZoomControls ? (
        <View pointerEvents="box-none" style={styles.zoomControlsWrap}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Zoom in"
            style={styles.zoomButton}
            onPress={() => handleZoom('in')}
          >
            <Text style={styles.zoomButtonLabel}>+</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Zoom out"
            style={styles.zoomButton}
            onPress={() => handleZoom('out')}
          >
            <Text style={styles.zoomButtonLabel}>-</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    borderRadius: radius.xl,
    backgroundColor: '#DDEAFE',
  },
  zoomControlsWrap: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    gap: spacing.sm,
  },
  zoomButton: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    ...shadows.card,
  },
  zoomButtonLabel: {
    fontSize: 22,
    lineHeight: 24,
    fontWeight: '700',
    color: colors.text,
    marginTop: -2,
  },
});
