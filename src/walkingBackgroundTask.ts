import type { Coordinate } from './types';

/** Resolved to `.native.ts` on iOS/Android; web uses this stub. */
export const WALKING_LOCATION_TASK = 'pawchio-walking-location';

export async function clearWalkingRouteBuffer(): Promise<void> {
  return Promise.resolve();
}

export async function seedWalkingRouteBuffer(_points: Coordinate[]): Promise<void> {
  return Promise.resolve();
}

export async function readWalkingRouteBuffer(): Promise<Coordinate[]> {
  return Promise.resolve([]);
}
