import { EnvironmentStyle } from './types';

export const DEFAULT_ENVIRONMENT_STYLE: EnvironmentStyle = 'cozy_morning';

export const ENVIRONMENT_STYLE_OPTIONS: Array<{
  value: EnvironmentStyle;
  label: string;
  description: string;
}> = [
  {
    value: 'cozy_morning',
    label: 'Cozy Morning',
    description: 'Warm daylight with soft sky tones.',
  },
  {
    value: 'forest_trail',
    label: 'Forest Trail',
    description: 'Fresh greens and earthy trail vibes.',
  },
  {
    value: 'sunset_park',
    label: 'Sunset Park',
    description: 'Golden hour warmth and playful energy.',
  },
  {
    value: 'night_walk',
    label: 'Night Walk',
    description: 'Calm twilight tones for evening strolls.',
  },
];
