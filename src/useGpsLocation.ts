import { useCallback, useEffect, useRef, useState } from 'react';
import { Coordinate } from './types';
import {
  getCurrentDeviceLocation,
  getForegroundLocationPermissionState,
  isReliableLocationPoint,
  getWebLocationRestrictionMessage,
  requestForegroundLocationPermission,
  type LocationPermissionState,
  type LocationWatcher,
  watchDeviceLocation,
} from './location';

export interface StartGpsWatchOptions {
  filterReliablePoints?: boolean;
  onLocation?: (coordinate: Coordinate) => void;
}

export function useGpsLocation() {
  const [permissionState, setPermissionState] =
    useState<LocationPermissionState>('unknown');
  const [currentLocation, setCurrentLocation] = useState<Coordinate | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isWatching, setIsWatching] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const watcherRef = useRef<LocationWatcher | null>(null);
  const latestLocationRef = useRef<Coordinate | null>(null);
  const webLocationRestrictionMessage = getWebLocationRestrictionMessage();

  const applyLocation = useCallback((coordinate: Coordinate) => {
    latestLocationRef.current = coordinate;
    setCurrentLocation(coordinate);
  }, []);

  const stopWatching = useCallback(() => {
    watcherRef.current?.remove();
    watcherRef.current = null;
    setIsWatching(false);
  }, []);

  const loadCurrentLocation = useCallback(async (promptForPermission: boolean) => {
    setIsLocating(true);
    setLocationError(null);

    try {
      if (webLocationRestrictionMessage) {
        setPermissionState('denied');
        setLocationError(webLocationRestrictionMessage);
        return null;
      }

      const nextPermissionState = promptForPermission
        ? await requestForegroundLocationPermission()
        : await getForegroundLocationPermissionState();

      setPermissionState(nextPermissionState);

      if (nextPermissionState !== 'granted') {
        setLocationError(
          nextPermissionState === 'denied'
            ? 'Location access is turned off for Pawchio.'
            : 'Allow location access to use GPS features.',
        );
        return null;
      }

      const nextLocation = await getCurrentDeviceLocation();
      if (!nextLocation) {
        setLocationError('Could not get a GPS fix right now.');
        return null;
      }

      applyLocation(nextLocation);
      return nextLocation;
    } finally {
      setIsLocating(false);
    }
  }, [applyLocation, webLocationRestrictionMessage]);

  const requestCurrentLocation = useCallback(async () => {
    return loadCurrentLocation(true);
  }, [loadCurrentLocation]);

  const refreshCurrentLocation = useCallback(async () => {
    return loadCurrentLocation(false);
  }, [loadCurrentLocation]);

  const startWatching = useCallback(async ({
    filterReliablePoints = false,
    onLocation,
  }: StartGpsWatchOptions = {}) => {
    stopWatching();
    setLocationError(null);

    const initialLocation =
      latestLocationRef.current ?? (await requestCurrentLocation());
    if (!initialLocation) {
      return false;
    }

    onLocation?.(initialLocation);

    try {
      const watcher = await watchDeviceLocation((nextLocation) => {
        if (
          filterReliablePoints &&
          !isReliableLocationPoint(nextLocation, latestLocationRef.current)
        ) {
          return;
        }

        applyLocation(nextLocation);
        onLocation?.(nextLocation);
      });

      watcherRef.current = watcher;
      setIsWatching(true);
      return true;
    } catch {
      setLocationError('Could not keep GPS tracking active.');
      setIsWatching(false);
      return false;
    }
  }, [applyLocation, requestCurrentLocation, stopWatching]);

  useEffect(() => {
    let isActive = true;

    void (async () => {
      if (webLocationRestrictionMessage) {
        if (!isActive) {
          return;
        }

        setPermissionState('denied');
        setLocationError(webLocationRestrictionMessage);
        return;
      }

      const nextPermissionState = await getForegroundLocationPermissionState();
      if (!isActive) {
        return;
      }

      setPermissionState(nextPermissionState);
      if (nextPermissionState !== 'granted') {
        return;
      }

      const nextLocation = await getCurrentDeviceLocation();
      if (!isActive || !nextLocation) {
        return;
      }

      applyLocation(nextLocation);
    })();

    return () => {
      isActive = false;
      stopWatching();
    };
  }, [applyLocation, stopWatching, webLocationRestrictionMessage]);

  return {
    permissionState,
    currentLocation,
    isLocating,
    isWatching,
    locationError,
    requestCurrentLocation,
    refreshCurrentLocation,
    startWatching,
    stopWatching,
    setCurrentLocation: applyLocation,
  };
}
