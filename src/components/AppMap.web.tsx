import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MapPin } from 'lucide-react-native';
import { DEFAULT_COORDINATE } from '../location';
import { colors, radius, shadows, spacing, typography } from '../theme';
import type { AppMapProps } from './AppMap.types';

declare global {
  interface Window {
    __pawchioGoogleMapsInit?: () => void;
    __pawchioGoogleMapsPromise?: Promise<any>;
    google?: {
      maps?: any;
    };
  }
}

const webGoogleMapsApiKey =
  process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY ??
  process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY ??
  process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_API_KEY ??
  '';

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
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    webGoogleMapsApiKey ? 'loading' : 'error',
  );
  const [errorMessage, setErrorMessage] = useState(
    webGoogleMapsApiKey
      ? ''
      : 'Add EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY to use Google Maps on web.',
  );
  const mapElementRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const mapsRef = useRef<any>(null);
  const clickListenerRef = useRef<any>(null);
  const objectsRef = useRef<any[]>([]);
  const manualViewportRef = useRef(false);

  const fitPoints = useMemo(
    () => [
      ...(userLocation && showsUserLocation ? [userLocation] : []),
      ...markers.map((marker) => marker.coordinate),
      ...(draftPin ? [draftPin] : []),
      ...route,
    ],
    [draftPin, markers, route, showsUserLocation, userLocation],
  );

  useEffect(() => {
    let isActive = true;

    if (!webGoogleMapsApiKey || !mapElementRef.current) {
      return;
    }

    void loadGoogleMaps(webGoogleMapsApiKey)
      .then((maps) => {
        if (!isActive || !mapElementRef.current) {
          return;
        }

        mapsRef.current = maps;

        if (!mapRef.current) {
          mapRef.current = new maps.Map(mapElementRef.current, {
            center: {
              lat: DEFAULT_COORDINATE.latitude,
              lng: DEFAULT_COORDINATE.longitude,
            },
            // Slightly closer default zoom so single-point views (like live walking)
            // feel more informative without needing manual zoom.
            zoom: 14,
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: false,
            zoomControl: !showZoomControls,
            clickableIcons: false,
            gestureHandling: 'greedy',
          });
        }

        setStatus('ready');
      })
      .catch((error: Error) => {
        if (!isActive) {
          return;
        }

        setStatus('error');
        setErrorMessage(error.message || 'Could not load Google Maps.');
      });

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current) {
      return;
    }

    mapRef.current.setOptions({
      zoomControl: !showZoomControls,
    });
  }, [showZoomControls]);

  useEffect(() => {
    if (!mapRef.current || !mapsRef.current) {
      return;
    }

    clickListenerRef.current?.remove?.();
    clickListenerRef.current = undefined;

    if (onMapPress) {
      clickListenerRef.current = mapRef.current.addListener(
        'click',
        (event: any) => {
          if (!event.latLng) {
            return;
          }

          onMapPress({
            latitude: event.latLng.lat(),
            longitude: event.latLng.lng(),
          });
        },
      );
    }

    return () => {
      clickListenerRef.current?.remove?.();
      clickListenerRef.current = undefined;
    };
  }, [onMapPress]);

  useEffect(() => {
    const maps = mapsRef.current;
    const map = mapRef.current;

    if (!maps || !map) {
      return;
    }

    clearMapObjects(objectsRef.current);
    const nextObjects: any[] = [];

    for (const marker of markers) {
      const mapMarker = new maps.Marker({
        map,
        position: {
          lat: marker.coordinate.latitude,
          lng: marker.coordinate.longitude,
        },
        title: marker.title,
        icon: buildPinIcon(
          maps,
          marker.pinColor || colors.primary,
          colors.white,
        ),
      });

      if (onMarkerPress) {
        mapMarker.addListener('click', () => onMarkerPress(marker.id));
      }

      nextObjects.push(mapMarker);
    }

    if (draftPin) {
      nextObjects.push(
        new maps.Marker({
          map,
          position: { lat: draftPin.latitude, lng: draftPin.longitude },
          title: 'New place pin',
          icon: buildPinIcon(maps, colors.white, colors.primary),
        }),
      );
    }
    if (userLocation && showsUserLocation) {
      nextObjects.push(
        new maps.Marker({
          map,
          position: { lat: userLocation.latitude, lng: userLocation.longitude },
          title: 'Your location',
          icon: buildDotIcon(maps, colors.primary),
        }),
      );

      const accuracyMeters =
        typeof userLocation.accuracy === 'number' && Number.isFinite(userLocation.accuracy)
          ? Math.max(userLocation.accuracy, 10)
          : 25;

      // Visual accuracy ring around the user dot to make it easier to
      // understand the approximate area covered by the current GPS fix.
      nextObjects.push(
        new maps.Circle({
          map,
          center: {
            lat: userLocation.latitude,
            lng: userLocation.longitude,
          },
          radius: accuracyMeters,
          strokeColor: colors.primary,
          strokeOpacity: 0.35,
          strokeWeight: 1.5,
          fillColor: colors.primary,
          fillOpacity: 0.08,
        }),
      );
    }

    if (route.length > 1) {
      nextObjects.push(
        new maps.Polyline({
          map,
          path: route.map((point) => ({
            lat: point.latitude,
            lng: point.longitude,
          })),
          strokeColor: colors.primary,
          strokeOpacity: 0.92,
          strokeWeight: 4,
        }),
      );
    }

    objectsRef.current = nextObjects;

    if (manualViewportRef.current && showZoomControls) {
      return;
    }

    if (fitPoints.length === 0) {
      map.setCenter({
        lat: DEFAULT_COORDINATE.latitude,
        lng: DEFAULT_COORDINATE.longitude,
      });
      map.setZoom(13);
      return;
    }

    if (fitPoints.length === 1) {
      map.setCenter({
        lat: fitPoints[0].latitude,
        lng: fitPoints[0].longitude,
      });
      // When we only have a single point (e.g., your live location),
      // zoom in further so the map feels less "blank" and more useful.
      map.setZoom(16);
      return;
    }

    const bounds = new maps.LatLngBounds();
    fitPoints.forEach((point) =>
      bounds.extend({ lat: point.latitude, lng: point.longitude }),
    );
    map.fitBounds(bounds, 72);
  }, [
    draftPin,
    fitPoints,
    markers,
    onMarkerPress,
    route,
    showZoomControls,
    showsUserLocation,
    userLocation,
  ]);

  const handleZoom = (delta: 1 | -1) => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    manualViewportRef.current = true;
    const currentZoom =
      typeof map.getZoom === 'function' && Number.isFinite(map.getZoom())
        ? map.getZoom()
        : 14;
    const nextZoom = Math.max(3, Math.min(21, currentZoom + delta));
    map.setZoom(nextZoom);
  };

  useEffect(() => {
    return () => {
      clearMapObjects(objectsRef.current);
      clickListenerRef.current?.remove?.();
    };
  }, []);

  return (
    <View style={[styles.container, style]}>
      <div ref={mapElementRef} style={styles.domMap as React.CSSProperties} />

      {status === 'ready' && showZoomControls ? (
        <View pointerEvents="box-none" style={styles.zoomControlsWrap}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Zoom in"
            style={styles.zoomButton}
            onPress={() => handleZoom(1)}
          >
            <Text style={styles.zoomButtonLabel}>+</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Zoom out"
            style={styles.zoomButton}
            onPress={() => handleZoom(-1)}
          >
            <Text style={styles.zoomButtonLabel}>-</Text>
          </Pressable>
        </View>
      ) : null}

      {status !== 'ready' ? (
        <View pointerEvents="none" style={styles.overlay}>
          {status === 'loading' ? (
            <>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.overlayTitle}>Loading Google Maps...</Text>
            </>
          ) : (
            <>
              <MapPin size={24} color={colors.gray500} />
              <Text style={styles.overlayTitle}>Google Maps unavailable</Text>
              <Text style={styles.overlaySubtitle}>{errorMessage}</Text>
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

function clearMapObjects(objects: any[]) {
  objects.forEach((object) => {
    if (typeof object.setMap === 'function') {
      object.setMap(null);
    }
  });
  objects.length = 0;
}

function buildPinIcon(maps: any, fill: string, glyphColor: string) {
  return {
    url: createPinDataUri(fill, glyphColor),
    scaledSize: new maps.Size(34, 44),
    anchor: new maps.Point(17, 40),
  };
}

function buildDotIcon(maps: any, fill: string) {
  return {
    url: createDotDataUri(fill),
    scaledSize: new maps.Size(18, 18),
    anchor: new maps.Point(9, 9),
  };
}

function createPinDataUri(fill: string, glyphColor: string) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="34" height="44" viewBox="0 0 34 44">
      <path d="M17 2C9.82 2 4 7.73 4 14.8C4 24.76 17 42 17 42C17 42 30 24.76 30 14.8C30 7.73 24.18 2 17 2Z" fill="${fill}" stroke="rgba(15,23,42,0.16)" stroke-width="1.5"/>
      <circle cx="17" cy="15" r="5.2" fill="${glyphColor}"/>
    </svg>
  `;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function createDotDataUri(fill: string) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18">
      <circle cx="9" cy="9" r="6" fill="${fill}" stroke="#ffffff" stroke-width="3"/>
    </svg>
  `;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function loadGoogleMaps(apiKey: string) {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Maps is only available in the browser.'));
  }

  if (window.google?.maps) {
    return Promise.resolve(window.google.maps);
  }

  if (window.__pawchioGoogleMapsPromise) {
    return window.__pawchioGoogleMapsPromise;
  }

  window.__pawchioGoogleMapsPromise = new Promise((resolve, reject) => {
    window.__pawchioGoogleMapsInit = () => {
      if (window.google?.maps) {
        resolve(window.google.maps);
        return;
      }

      reject(new Error('Google Maps finished loading, but the Maps API is unavailable.'));
    };

    const existingScript = document.getElementById(
      'pawchio-google-maps-script',
    ) as HTMLScriptElement | null;

    if (existingScript) {
      existingScript.addEventListener('error', () => {
        reject(new Error('Could not load the Google Maps script.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.id = 'pawchio-google-maps-script';
    script.async = true;
    script.defer = true;
    script.src =
      `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}` +
      '&callback=__pawchioGoogleMapsInit';
    script.onerror = () => {
      reject(new Error('Could not load the Google Maps script.'));
    };
    document.head.appendChild(script);
  });

  return window.__pawchioGoogleMapsPromise;
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    borderRadius: radius.xl,
    backgroundColor: '#E7EDF8',
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 180,
  },
  domMap: {
    width: '100%',
    height: '100%',
    minHeight: 180,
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
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    backgroundColor: 'rgba(244, 247, 252, 0.86)',
  },
  overlayTitle: {
    ...typography.bodyStrong,
    color: colors.text,
    textAlign: 'center',
  },
  overlaySubtitle: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
});
