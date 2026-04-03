import AsyncStorage from '@react-native-async-storage/async-storage';
import { MapMarker, WalkHistoryEntry } from './types';

const WALK_HISTORY_KEY = 'pawchio_walk_history';
const CUSTOM_MAP_MARKERS_KEY = 'pawchio_custom_map_markers';

export async function loadWalkHistory(): Promise<WalkHistoryEntry[]> {
  return readJson<WalkHistoryEntry[]>(WALK_HISTORY_KEY, []);
}

export async function appendWalkHistory(
  entry: WalkHistoryEntry,
): Promise<WalkHistoryEntry[]> {
  const current = await loadWalkHistory();
  const next = [entry, ...current].slice(0, 24);
  await AsyncStorage.setItem(WALK_HISTORY_KEY, JSON.stringify(next));
  return next;
}

export async function loadCustomMapMarkers(): Promise<MapMarker[]> {
  return readJson<MapMarker[]>(CUSTOM_MAP_MARKERS_KEY, []);
}

export async function appendCustomMapMarker(
  marker: MapMarker,
): Promise<MapMarker[]> {
  const current = await loadCustomMapMarkers();
  const next = [marker, ...current];
  await AsyncStorage.setItem(CUSTOM_MAP_MARKERS_KEY, JSON.stringify(next));
  return next;
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const rawValue = await AsyncStorage.getItem(key);
    if (!rawValue) {
      return fallback;
    }

    return JSON.parse(rawValue) as T;
  } catch {
    return fallback;
  }
}
