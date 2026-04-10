import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { Coordinate, DistanceUnit } from './types';
import { getGoogleMapsApiKey, loadGoogleMaps } from './googleMaps';

export type LocationPermissionState = 'unknown' | 'granted' | 'denied';

export interface LocationWatcher {
  remove: () => void;
}

export const DEFAULT_COORDINATE: Coordinate = {
  latitude: 40.7829,
  longitude: -73.9654,
};

const EARTH_RADIUS_METERS = 6371000;

/**
 * Consumer GPS often reports 50–150m accuracy outdoors; 65m was too strict and
 * dropped almost all fixes → distance stayed near zero while you still moved.
 * Web Geolocation is noisier and may batch updates, so we allow looser bounds there.
 */
const MAX_ACCEPTABLE_ACCURACY_METERS =
  Platform.OS === 'web' ? 200 : 120;

/** Max distance between accepted points; larger gaps recover after GPS dropouts. */
const MAX_ACCEPTABLE_JUMP_METERS =
  Platform.OS === 'web' ? 1200 : 600;
const DISTANCE_UNIT_METERS: Record<DistanceUnit, number> = {
  mi: 1609.344,
  km: 1000,
  m: 1,
};

export const DISTANCE_UNIT_OPTIONS: Array<{
  value: DistanceUnit;
  label: string;
}> = [
  { value: 'mi', label: 'mi' },
  { value: 'km', label: 'km' },
  { value: 'm', label: 'm' },
];

export function getWebLocationRestrictionMessage(): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return null;
  }

  if (window.isSecureContext) {
    return null;
  }

  return 'Live GPS on web requires HTTPS. This deployment is being served over HTTP, so the browser blocks your location.';
}

const IP_GEOLOCATION_ENDPOINT = 'https://ipapi.co/json/';

export async function getApproximateWebLocationFromIp(): Promise<Coordinate | null> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return null;
  }

  if (window.isSecureContext) {
    return null;
  }

  const abortController =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId =
    abortController != null
      ? setTimeout(() => abortController.abort(), 4000)
      : null;

  try {
    const response = await fetch(IP_GEOLOCATION_ENDPOINT, {
      signal: abortController?.signal,
      headers: {
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as {
      latitude?: number | string;
      longitude?: number | string;
    };

    const latitude =
      typeof data.latitude === 'number'
        ? data.latitude
        : Number(data.latitude);
    const longitude =
      typeof data.longitude === 'number'
        ? data.longitude
        : Number(data.longitude);

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return null;
    }

    return {
      latitude,
      longitude,
      accuracy: 25000,
      timestamp: Date.now(),
    };
  } catch {
    return null;
  } finally {
    if (timeoutId != null) {
      clearTimeout(timeoutId);
    }
  }
}

function extractTextValue(value: unknown) {
  if (typeof value === 'string') {
    return value.trim();
  }

  if (
    value &&
    typeof value === 'object' &&
    'text' in value &&
    typeof (value as { text?: unknown }).text === 'string'
  ) {
    return ((value as { text: string }).text || '').trim();
  }

  return '';
}

function coordinateFromLatLng(
  value:
    | { lat?: number | (() => number); lng?: number | (() => number) }
    | { latitude?: number; longitude?: number }
    | null
    | undefined,
): Coordinate | undefined {
  if (!value) {
    return undefined;
  }

  const nextValue = value as {
    lat?: number | (() => number);
    lng?: number | (() => number);
    latitude?: number;
    longitude?: number;
  };

  const latitude =
    typeof nextValue.lat === 'function'
      ? nextValue.lat()
      : typeof nextValue.latitude === 'number'
        ? nextValue.latitude
        : typeof nextValue.lat === 'number'
          ? nextValue.lat
          : undefined;
  const longitude =
    typeof nextValue.lng === 'function'
      ? nextValue.lng()
      : typeof nextValue.longitude === 'number'
        ? nextValue.longitude
        : typeof nextValue.lng === 'number'
          ? nextValue.lng
          : undefined;

  if (typeof latitude !== 'number' || typeof longitude !== 'number') {
    return undefined;
  }

  return {
    latitude,
    longitude,
  };
}

export async function getForegroundLocationPermissionState(): Promise<LocationPermissionState> {
  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status === 'granted') {
      return 'granted';
    }

    return status === 'undetermined' ? 'unknown' : 'denied';
  } catch {
    return 'unknown';
  }
}

export async function requestForegroundLocationPermission(): Promise<LocationPermissionState> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status === 'granted') {
      return 'granted';
    }

    return status === 'undetermined' ? 'unknown' : 'denied';
  } catch {
    return 'denied';
  }
}

export async function getCurrentDeviceLocation(): Promise<Coordinate | null> {
  try {
    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
      mayShowUserSettingsDialog: true,
    });

    return toCoordinate(location);
  } catch {
    return null;
  }
}

export async function watchDeviceLocation(
  onUpdate: (coordinate: Coordinate) => void,
): Promise<LocationWatcher> {
  const subscription = await Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.BestForNavigation,
      distanceInterval: 5,
      // 3s updates keep path detail while reducing jitter and battery usage.
      timeInterval: 3000,
      mayShowUserSettingsDialog: true,
    },
    (location) => {
      onUpdate(toCoordinate(location));
    },
  );

  return {
    remove: () => subscription.remove(),
  };
}

export async function reverseGeocodeCoordinate(
  coordinate: Coordinate,
): Promise<string> {
  if (Platform.OS === 'web') {
    const apiKey = getGoogleMapsApiKey();
    if (apiKey.trim()) {
      try {
        const maps = await loadGoogleMaps(apiKey);
        if (maps.Geocoder) {
          const geocoder = new maps.Geocoder();
          const results = await new Promise<any[]>((resolve) => {
            geocoder.geocode(
              {
                location: {
                  lat: coordinate.latitude,
                  lng: coordinate.longitude,
                },
              },
              (nextResults: any[]) => {
                resolve(nextResults ?? []);
              },
            );
          });

          const first = results[0];
          if (first) {
            return (
              extractTextValue(first.formatted_address) ||
              extractTextValue(first.name) ||
              formatCoordinateLabel(coordinate)
            );
          }
        }
      } catch {
        return formatCoordinateLabel(coordinate);
      }
    }

    return formatCoordinateLabel(coordinate);
  }

  try {
    const results = await Location.reverseGeocodeAsync({
      latitude: coordinate.latitude,
      longitude: coordinate.longitude,
    });
    const first = results[0];
    if (!first) {
      return formatCoordinateLabel(coordinate);
    }

    const parts = [first.name, first.street, first.city, first.region].filter(
      Boolean,
    );

    return parts.slice(0, 3).join(', ') || formatCoordinateLabel(coordinate);
  } catch {
    return formatCoordinateLabel(coordinate);
  }
}

export function toCoordinate(
  location: Pick<Location.LocationObject, 'coords' | 'timestamp'>,
): Coordinate {
  return {
    latitude: location.coords.latitude,
    longitude: location.coords.longitude,
    accuracy: location.coords.accuracy,
    speed: location.coords.speed,
    heading: location.coords.heading,
    timestamp: location.timestamp,
  };
}

export function isReliableLocationPoint(
  next: Coordinate,
  previous?: Coordinate | null,
): boolean {
  if (
    next.accuracy != null &&
    Number.isFinite(next.accuracy) &&
    next.accuracy > MAX_ACCEPTABLE_ACCURACY_METERS
  ) {
    return false;
  }

  if (!previous) {
    return true;
  }

  const step = distanceBetweenMeters(previous, next);
  if (step <= MAX_ACCEPTABLE_JUMP_METERS) {
    return true;
  }

  // GPS often goes quiet then reports one far-away fix; that used to be dropped at 250m
  // and made total distance stay tiny. Accept the segment if accuracy passed above.
  if (step > 8000) {
    return false;
  }

  return true;
}

export function distanceBetweenMeters(a: Coordinate, b: Coordinate): number {
  const lat1 = degreesToRadians(a.latitude);
  const lat2 = degreesToRadians(b.latitude);
  const dLat = degreesToRadians(b.latitude - a.latitude);
  const dLng = degreesToRadians(b.longitude - a.longitude);

  const haversine =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) *
      Math.cos(lat2) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const angularDistance =
    2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));

  return EARTH_RADIUS_METERS * angularDistance;
}

export function calculateRouteDistanceMeters(points: Coordinate[]): number {
  if (points.length < 2) {
    return 0;
  }

  return points.slice(1).reduce((total, point, index) => {
    return total + distanceBetweenMeters(points[index], point);
  }, 0);
}

export function metersToMiles(meters: number): number {
  return metersToDistance(meters, 'mi');
}

export function metersToDistance(
  meters: number,
  unit: DistanceUnit = 'mi',
): number {
  return meters / DISTANCE_UNIT_METERS[unit];
}

export function formatDistanceFromMeters(
  meters: number,
  unit: DistanceUnit = 'mi',
): string {
  if (unit === 'm') {
    return `${Math.round(meters).toLocaleString()} m`;
  }

  const value = metersToDistance(meters, unit);
  if (value < 0.01) {
    return `0 ${unit}`;
  }

  if (value < 0.1) {
    return `${value.toFixed(2)} ${unit}`;
  }

  return `${value.toFixed(value < 10 ? 1 : 0)} ${unit}`;
}

export function formatPaceFromMeters(
  totalDurationSeconds: number,
  distanceMeters: number,
  unit: DistanceUnit = 'mi',
): string {
  if (!(totalDurationSeconds > 0) || !(distanceMeters > 0)) {
    return unit === 'm' ? '0 m/min' : `0:00 / ${unit}`;
  }

  if (unit === 'm') {
    const metersPerMinute = distanceMeters / (totalDurationSeconds / 60);
    return `${Math.round(metersPerMinute).toLocaleString()} m/min`;
  }

  const distanceInUnit = metersToDistance(distanceMeters, unit);
  if (!(distanceInUnit > 0)) {
    return `0:00 / ${unit}`;
  }

  const secondsPerUnit = totalDurationSeconds / distanceInUnit;
  const minutes = Math.floor(secondsPerUnit / 60);
  const seconds = Math.round(secondsPerUnit % 60);
  const normalizedSeconds = seconds === 60 ? 0 : seconds;
  const normalizedMinutes = seconds === 60 ? minutes + 1 : minutes;
  return `${normalizedMinutes}:${normalizedSeconds.toString().padStart(2, '0')} / ${unit}`;
}

export function formatCoordinateLabel(coordinate: Coordinate): string {
  return `${coordinate.latitude.toFixed(4)}, ${coordinate.longitude.toFixed(4)}`;
}

export function estimateCalories(distanceMeters: number): number {
  return Math.max(0, Math.round(metersToMiles(distanceMeters) * 92));
}

export function buildRegionFromCoordinates(points: Coordinate[]) {
  const source = points.length ? points : [DEFAULT_COORDINATE];

  const latitudes = source.map((point) => point.latitude);
  const longitudes = source.map((point) => point.longitude);

  const minLat = Math.min(...latitudes);
  const maxLat = Math.max(...latitudes);
  const minLng = Math.min(...longitudes);
  const maxLng = Math.max(...longitudes);

  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max((maxLat - minLat) * 1.7, 0.02),
    longitudeDelta: Math.max((maxLng - minLng) * 1.7, 0.02),
  };
}

function degreesToRadians(value: number) {
  return (value * Math.PI) / 180;
}
