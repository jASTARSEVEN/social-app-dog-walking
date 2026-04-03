import { StyleProp, ViewStyle } from 'react-native';
import { Coordinate } from '../types';

export interface AppMapMarker {
  id: string;
  title: string;
  description?: string;
  coordinate: Coordinate;
  pinColor?: string;
  kind?: string;
}

export interface AppMapProps {
  style?: StyleProp<ViewStyle>;
  markers?: AppMapMarker[];
  route?: Coordinate[];
  userLocation?: Coordinate | null;
  draftPin?: Coordinate | null;
  onMarkerPress?: (markerId: string) => void;
  onMapPress?: (coordinate: Coordinate) => void;
  showsUserLocation?: boolean;
  showZoomControls?: boolean;
}
