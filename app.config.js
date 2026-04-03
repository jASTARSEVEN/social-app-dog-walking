require('dotenv').config({ quiet: true });

const LOCATION_PLUGIN = [
  'expo-location',
  {
    locationWhenInUsePermission:
      'Pawchio uses your location to track walks and show nearby dog-friendly places.',
    locationAlwaysAndWhenInUsePermission:
      'Pawchio uses your location to keep walk tracking and nearby place alerts running while the app is in the background.',
    isIosBackgroundLocationEnabled: false,
    isAndroidBackgroundLocationEnabled: false,
  },
];

const IMAGE_PICKER_PLUGIN = [
  'expo-image-picker',
  {
    photosPermission:
      'Pawchio uses your photos so you can update your profile and pet pictures.',
    cameraPermission: false,
    microphonePermission: false,
  },
];

function firstDefined(...values) {
  return values.find(
    (value) => typeof value === 'string' && value.trim().length > 0,
  );
}

function buildMapPluginConfig(env) {
  const config = {};

  if (env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY) {
    config.androidGoogleMapsApiKey =
      env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY;
  }

  if (env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_API_KEY) {
    config.iosGoogleMapsApiKey = env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_API_KEY;
  }

  return config;
}

function replacePlugin(plugins, nextPlugin) {
  const nextName = Array.isArray(nextPlugin) ? nextPlugin[0] : nextPlugin;

  return [
    ...plugins.filter((plugin) => {
      const pluginName = Array.isArray(plugin) ? plugin[0] : plugin;
      return pluginName !== nextName;
    }),
    nextPlugin,
  ];
}

module.exports = ({ config }) => {
  const supabaseUrl = firstDefined(
    process.env.EXPO_PUBLIC_SUPABASE_URL,
    process.env.supabase_url,
    process.env.SUPABASE_URL,
  );
  const supabaseAnonKey = firstDefined(
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    process.env.supabase_key,
    process.env.SUPABASE_KEY,
  );
  const mapPluginConfig = buildMapPluginConfig(process.env);
  const plugins = replacePlugin(
    replacePlugin(
      replacePlugin(config.plugins ?? [], LOCATION_PLUGIN),
      IMAGE_PICKER_PLUGIN,
    ),
    ['react-native-maps', mapPluginConfig],
  );

  return {
    ...config,
    plugins,
    extra: {
      ...config.extra,
      ...(supabaseUrl ? { supabaseUrl } : {}),
      ...(supabaseAnonKey ? { supabaseAnonKey } : {}),
      googleMapsConfigured: Object.keys(mapPluginConfig).length > 0,
    },
  };
};
