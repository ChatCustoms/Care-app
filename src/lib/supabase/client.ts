import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import { Database } from './database.types';
import { sessionStorage } from './session-storage';

// EXPO_PUBLIC_* variables are inlined at build time from .env.local.
// If either is missing, the Supabase client will fail to connect —
// create your .env.local from .env.example before running the app.
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: sessionStorage,
    autoRefreshToken: true,
    persistSession: true,
    // Email-confirmation links return to the web app with the session in the
    // URL. Only a browser can consume that; native has no URL to read.
    detectSessionInUrl: Platform.OS === 'web',
  },
});
