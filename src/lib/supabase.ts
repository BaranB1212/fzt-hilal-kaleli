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
      // Never serve stale cached REST responses on iOS Safari / Android Chrome / PWA,
      // and enforce a hard 12s timeout so stalled mobile connections never freeze loading screens.
      fetch: async (input, init) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12_000);
        const outerSignal = init?.signal;
        const onOuterAbort = () => controller.abort();
        if (outerSignal) {
          if (outerSignal.aborted) {
            clearTimeout(timer);
            controller.abort();
          } else {
            outerSignal.addEventListener('abort', onOuterAbort, { once: true });
          }
        }
        try {
          return await fetch(input, { ...init, cache: 'no-store', signal: controller.signal });
        } finally {
          clearTimeout(timer);
          if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort);
        }
      },
    },
  });
  cachedKey = sig;
  return cachedClient;
}

export function isCloudEnabled(): boolean {
  return getSupabaseClient() !== null;
}
