import { useEffect, useState } from 'react';
import { Coordinate } from './types';
import {
  getApproximateWebLocationFromIp,
  getWebLocationRestrictionMessage,
} from './location';

export function useApproximateWebLocation() {
  const [approximateLocation, setApproximateLocation] =
    useState<Coordinate | null>(null);
  const [isLoadingApproximateLocation, setIsLoadingApproximateLocation] =
    useState(false);
  const [approximateLocationError, setApproximateLocationError] =
    useState<string | null>(null);
  const webLocationRestrictionMessage = getWebLocationRestrictionMessage();

  useEffect(() => {
    let isActive = true;

    if (!webLocationRestrictionMessage) {
      setApproximateLocation(null);
      setApproximateLocationError(null);
      setIsLoadingApproximateLocation(false);
      return () => {
        isActive = false;
      };
    }

    setIsLoadingApproximateLocation(true);
    setApproximateLocationError(null);

    void getApproximateWebLocationFromIp()
      .then((coordinate) => {
        if (!isActive) {
          return;
        }

        if (coordinate) {
          setApproximateLocation(coordinate);
          return;
        }

        setApproximateLocation(null);
        setApproximateLocationError(
          'Could not determine an approximate location for this web session.',
        );
      })
      .catch(() => {
        if (!isActive) {
          return;
        }

        setApproximateLocation(null);
        setApproximateLocationError(
          'Could not determine an approximate location for this web session.',
        );
      })
      .finally(() => {
        if (isActive) {
          setIsLoadingApproximateLocation(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, [webLocationRestrictionMessage]);

  return {
    approximateLocation,
    approximateLocationError,
    isLoadingApproximateLocation,
  };
}
