import { createClient, SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export function getSupabaseConfig(): { url: string; anonKey: string } {
  const envUrl = import.meta.env.VITE_SUPABASE_URL || '';
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
  if (envUrl && envKey) {
    return { url: envUrl.trim(), anonKey: envKey.trim() };
  }
  try {
    const raw = localStorage.getItem('fzt_hilal_settings_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.supabaseUrl && parsed.supabaseAnonKey) {
        return {
          url: String(parsed.supabaseUrl).trim(),
          anonKey: String(parsed.supabaseAnonKey).trim(),
        };
      }
    }
  } catch {
    // ignore
  }
  return { url: '', anonKey: '' };
}

export function getSupabaseClient(): SupabaseClient | null {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) return null;
  const sig = `${url}::${anonKey}`;
  if (cachedClient && cachedKey === sig) return cachedClient;
  cachedClient = createClient(url, anonKey, {
    global: {
      // Never serve stale cached REST responses on iOS Safari / Android Chrome / PWA
      fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
    },
  });
  cachedKey = sig;
  return cachedClient;
}

export function isCloudEnabled(): boolean {
  return getSupabaseClient() !== null;
}
