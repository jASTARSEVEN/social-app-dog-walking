require('dotenv').config();

module.exports = {
  expo: {
    name: 'Pawchio',
    slug: 'pawchio',
    version: '1.0.0',
    orientation: 'portrait',
    userInterfaceStyle: 'light',
    ios: {
      supportsTablet: true,
    },
    android: {
      predictiveBackGestureEnabled: false,
    },
    extra: {
      supabaseUrl: process.env.supabase_url ?? process.env.EXPO_PUBLIC_SUPABASE_URL,
      supabaseAnonKey: process.env.supabase_key ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    },
  },
};
