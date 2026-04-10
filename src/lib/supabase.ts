import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

import embeddedPublicConfig from '../../embeddedPublicConfig.js';

type SupabaseClientInstance = any;
type GlobalSupabaseState = typeof globalThis & {
  __pawchioSupabaseClient?: SupabaseClientInstance;
}; 

const supabaseUrl = embeddedPublicConfig.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = embeddedPublicConfig.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

const globalSupabaseState = globalThis as GlobalSupabaseState;

function createMissingConfigClient(): SupabaseClientInstance {
  return new Proxy({} as SupabaseClientInstance, {
    get() {
      throw new Error(
        'Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY, then restart Expo.',
      );
    },
  });
}

export const supabase = isSupabaseConfigured
  ? globalSupabaseState.__pawchioSupabaseClient ??
    (globalSupabaseState.__pawchioSupabaseClient = createClient(
      supabaseUrl,
      supabaseAnonKey,
      {
        auth: {
          storage: AsyncStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      },
    ))
  : createMissingConfigClient();

export async function resolveSupabaseAuthUserId(
  authUserId?: string | null,
): Promise<string | null> {
  if (authUserId === null) {
    return null;
  }

  const trimmed = authUserId?.trim();
  if (trimmed) {
    return trimmed;
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  return session?.user?.id ?? null;
}

export async function signOutSupabaseLocally(): Promise<void> {
  if (!isSupabaseConfigured) {
    return;
  }

  await supabase.auth.signOut({ scope: 'local' });
}
