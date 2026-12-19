import { createClient, SupabaseClient } from '@supabase/supabase-js';

export interface CloudRuntimeConfig {
  url: string;
  anonKey: string;
}

declare global {
  interface Window {
    __WL_SUPABASE_CONFIG__?: Partial<CloudRuntimeConfig>;
    electronAPI?: {
      platform?: string;
      onMediaControl?: (callback: (action: string) => void) => void | (() => void);
      secureGetItem?: (key: string) => Promise<string | null>;
      secureSetItem?: (key: string, value: string) => Promise<void>;
      secureRemoveItem?: (key: string) => Promise<void>;
    };
  }
}

export function getCloudConfig(): CloudRuntimeConfig | null {
  const runtimeOverride =
    typeof window !== 'undefined' ? window.__WL_SUPABASE_CONFIG__ : undefined;
  const url = (runtimeOverride?.url || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const anonKey = (
    runtimeOverride?.anonKey ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (!url || !anonKey) return null;
  return { url: url.replace(/\/+$/, ''), anonKey };
}

let cachedClient: SupabaseClient | null = null;
let cachedEndpoint = '';

// Electron desktop apps encrypt stored Supabase tokens via main-process safeStorage
// whenever exposed by preload.js; static Web origins fall back to standard localStorage
// scoped strictly to active auth sessions (since GitHub Pages has no SSR HTTP-Only cookie host).
const electronAwareStorage = {
  getItem: async (key: string): Promise<string | null> => {
    if (typeof window === 'undefined') return null;
    if (window.electronAPI?.secureGetItem) {
      return window.electronAPI.secureGetItem(key);
    }
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (typeof window === 'undefined') return;
    if (window.electronAPI?.secureSetItem) {
      await window.electronAPI.secureSetItem(key, value);
      return;
    }
    try {
      window.localStorage.setItem(key, value);
    } catch {}
  },
  removeItem: async (key: string): Promise<void> => {
    if (typeof window === 'undefined') return;
    if (window.electronAPI?.secureRemoveItem) {
      await window.electronAPI.secureRemoveItem(key);
      return;
    }
    try {
      window.localStorage.removeItem(key);
    } catch {}
  },
};

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getCloudConfig();
  if (!cfg) return null;

  const sig = `${cfg.url}::${cfg.anonKey}`;
  if (cachedClient && cachedEndpoint === sig) {
    return cachedClient;
  }

  cachedEndpoint = sig;
  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      flowType: 'pkce',
      storage: electronAwareStorage,
    },
  });
  return cachedClient;
}

// A network error during revocation must not restore the session on reload.
export async function forgetLocalSession() {
  const cfg = getCloudConfig();
  if (!cfg) return;
  const key = 'sb-' + new URL(cfg.url).hostname.split('.')[0] + '-auth-token';
  await Promise.all(['','-code-verifier','-user'].map(suffix => electronAwareStorage.removeItem(key + suffix)));
}
