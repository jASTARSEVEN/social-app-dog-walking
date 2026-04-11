import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { toCoordinate } from './location';
import type { Coordinate } from './types';

export const WALKING_LOCATION_TASK = 'pawchio-walking-location';

const BUFFER_KEY = '@pawchio/walking_route_buffer_v1';

TaskManager.defineTask(WALKING_LOCATION_TASK, async ({ data, error }) => {
  if (error) {
    return;
  }

  const payload = data as { locations?: Location.LocationObject[] };
  const locations = payload?.locations;
  if (!locations?.length) {
    return;
  }

  try {
    const raw = await AsyncStorage.getItem(BUFFER_KEY);
    const prev = raw ? (JSON.parse(raw) as Coordinate[]) : [];
    const next = [...prev];
    for (const loc of locations) {
      next.push(toCoordinate(loc));
    }
    await AsyncStorage.setItem(BUFFER_KEY, JSON.stringify(next.slice(-2500)));
  } catch {
    // Best-effort: avoid crashing the background task.
  }
});

export async function clearWalkingRouteBuffer(): Promise<void> {
  await AsyncStorage.removeItem(BUFFER_KEY);
}

export async function seedWalkingRouteBuffer(points: Coordinate[]): Promise<void> {
  await AsyncStorage.setItem(BUFFER_KEY, JSON.stringify(points));
}

export async function readWalkingRouteBuffer(): Promise<Coordinate[]> {
  try {
    const raw = await AsyncStorage.getItem(BUFFER_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as Coordinate[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
