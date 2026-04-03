import React, { useEffect, useMemo, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import MapView, {
  MapPressEvent,
  Marker,
  Polyline,
  PROVIDER_GOOGLE,
} from 'react-native-maps';
import { buildRegionFromCoordinates, DEFAULT_COORDINATE } from '../location';
import { colors, radius } from '../theme';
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
}: AppMapProps) {
  const mapRef = useRef<MapView | null>(null);
  const region = useMemo(() => {
    const points = [
      ...(userLocation ? [userLocation] : []),
      ...markers.map((marker) => marker.coordinate),
      ...(draftPin ? [draftPin] : []),
      ...route,
    ];

    return buildRegionFromCoordinates(points.length ? points : [DEFAULT_COORDINATE]);
  }, [draftPin, markers, route, userLocation]);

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

    if (fitPoints.length === 1) {
      mapRef.current.animateToRegion(buildRegionFromCoordinates(fitPoints), 300);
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
  }, [fitPoints]);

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
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    borderRadius: radius.xl,
    backgroundColor: '#DDEAFE',
  },
});
