import { createClient } from '@supabase/supabase-js';

// Initialize the Supabase client. The URL and key values are loaded from
// environment variables defined in your .env.local file. The client
// exposes methods for interacting with tables and authentication.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const hasSupabaseConfig = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = hasSupabaseConfig
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;
