import { create } from 'zustand';
import {
  clearCloudSyncStateOnSignOut,
  fetchCloudLibrary,
  flushCloudOutbox,
} from '../lib/cloudLibrary';
import { getCloudConfig, getSupabaseClient } from '../lib/supabaseClient';
import {
  purgeAccountLocalCache,
  setActiveLibraryScope,
} from '../lib/userPlaylists';
import { UserProfile } from '../types';

export interface PendingOtpState {
  mode: 'signup' | 'recovery';
  email: string;
  username?: string;
  expiresAt: number;
  resendAvailableAt: number;
  attemptsRemaining: number;
  maxAttempts: number;
}

interface AuthResult {
  success: boolean;
  message?: string;
  needsOtp?: boolean;
  needsUsernameFix?: boolean;
}

interface AuthState {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isProfileModalOpen: boolean;
  isCloudConfigured: boolean;
  pendingOtp: PendingOtpState | null;

  initialize: () => Promise<void>;
  refreshCloudConfigStatus: () => boolean;
  setIsProfileModalOpen: (open: boolean) => void;
  clearPendingOtp: () => void;
  checkUsernameAvailable: (username: string) => Promise<{ valid: boolean; available: boolean; message?: string }>;
  register: (
    email: string,
    password: string,
    username: string,
  ) => Promise<AuthResult>;
  verifySignupOtp: (email: string, code: string) => Promise<AuthResult>;
  resendOtp: (mode: 'signup' | 'recovery', email: string) => Promise<AuthResult>;
  login: (email: string, password: string) => Promise<AuthResult>;
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  completePasswordReset: (
    email: string,
    code: string,
    newPassword: string,
  ) => Promise<AuthResult>;
  updateUsernameHandle: (username: string) => Promise<AuthResult>;
  logout: () => Promise<void>;
  deleteAccount: (confirmationText: string) => Promise<AuthResult>;
  incrementWatchTime: (seconds: number) => void;
  incrementSongCount: () => void;
}

const USERNAME_REGEX = /^[A-Za-z0-9_]{3,24}$/;
const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

let authSubscriptionBound = false;
let lastLoadedUid: string | null = null;

function mapUserProfile(
  authUser: {
    id: string;
    email?: string | null;
    created_at?: string;
    user_metadata?: Record<string, unknown>;
  },
  dbProfile?: {
    username?: string;
    watch_time_seconds?: number;
    songs_played_count?: number;
  } | null,
): UserProfile {
  const metaUsername =
    typeof authUser.user_metadata?.username === 'string'
      ? authUser.user_metadata.username
      : authUser.email?.split('@')[0] || 'listener';
  const username = (dbProfile?.username || metaUsername).trim();
  return {
    id: authUser.id,
    email: authUser.email || '',
    username,
    displayName: username,
    avatarUrl: null,
    isPremium: true,
    role: 'user',
    watchTimeSeconds: dbProfile?.watch_time_seconds ?? 0,
    songsWatchedCount: dbProfile?.songs_played_count ?? 0,
    createdAt: authUser.created_at ? Date.parse(authUser.created_at) : Date.now(),
  };
}

async function hydrateAuthenticatedSession(
  authUser: {
    id: string;
    email?: string | null;
    created_at?: string;
    user_metadata?: Record<string, unknown>;
  },
  fallbackUsername?: string,
): Promise<UserProfile> {
  const client = getSupabaseClient();
  let dbProfile: {
    username?: string;
    watch_time_seconds?: number;
    songs_played_count?: number;
  } | null = null;

  if (client) {
    const candidateHandle =
      fallbackUsername ||
      (typeof authUser.user_metadata?.username === 'string'
        ? authUser.user_metadata.username
        : undefined);
    try {
      const { data: existing } = await client
        .from('profiles')
        .select('username, watch_time_seconds, songs_played_count')
        .eq('id', authUser.id)
        .maybeSingle();

      if (existing) {
        dbProfile = existing;
      } else if (candidateHandle && USERNAME_REGEX.test(candidateHandle)) {
        const { data: ensured } = await client.rpc('ensure_profile', {
          p_username: candidateHandle,
        });
        if (ensured) dbProfile = ensured;
      }
    } catch {}
  }

  const profile = mapUserProfile(authUser, dbProfile);
  setActiveLibraryScope(profile.id);
  lastLoadedUid = profile.id;

  // Never overwrite cloud with an empty new install: pull authoritative cloud library first.
  await fetchCloudLibrary(profile.id);
  await flushCloudOutbox(profile.id);
  return profile;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,
  isProfileModalOpen: false,
  isCloudConfigured: Boolean(getCloudConfig()),
  pendingOtp: null,

  refreshCloudConfigStatus: () => {
    const configured = Boolean(getCloudConfig());
    set({ isCloudConfigured: configured });
    return configured;
  },

  setIsProfileModalOpen: (open) => set({ isProfileModalOpen: open }),
  clearPendingOtp: () => set({ pendingOtp: null }),

  initialize: async () => {
    const configured = Boolean(getCloudConfig());
    set({ isCloudConfigured: configured });
    const client = getSupabaseClient();
    if (!client) {
      setActiveLibraryScope(null);
      set({ user: null, isAuthenticated: false, isLoading: false });
      return;
    }

    if (!authSubscriptionBound) {
      authSubscriptionBound = true;
      client.auth.onAuthStateChange(async (event, session) => {
        if (event === 'SIGNED_OUT' || !session?.user) {
          const prevUid = lastLoadedUid;
          lastLoadedUid = null;
          clearCloudSyncStateOnSignOut(prevUid);
          setActiveLibraryScope(null);
          set({ user: null, isAuthenticated: false, isLoading: false });
          return;
        }
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
          if (lastLoadedUid && lastLoadedUid !== session.user.id) {
            purgeAccountLocalCache(lastLoadedUid);
            clearCloudSyncStateOnSignOut(lastLoadedUid);
          }
          if (lastLoadedUid !== session.user.id) {
            const profile = await hydrateAuthenticatedSession(session.user);
            set({ user: profile, isAuthenticated: true, isLoading: false });
          }
        }
      });
    }

    try {
      const { data, error } = await client.auth.getSession();
      if (error || !data.session?.user) {
        setActiveLibraryScope(null);
        set({ user: null, isAuthenticated: false, isLoading: false });
        return;
      }
      const profile = await hydrateAuthenticatedSession(data.session.user);
      set({ user: profile, isAuthenticated: true, isLoading: false });
    } catch {
      setActiveLibraryScope(null);
      set({ user: null, isAuthenticated: false, isLoading: false });
    }
  },

  checkUsernameAvailable: async (rawUsername) => {
    const clean = rawUsername.trim();
    if (!USERNAME_REGEX.test(clean)) {
      return {
        valid: false,
        available: false,
        message: 'Username must be 3–24 characters using letters, numbers, or underscores.',
      };
    }
    const client = getSupabaseClient();
    if (!client) {
      return { valid: true, available: true };
    }
    try {
      const { data, error } = await client.rpc('is_username_available', {
        p_username: clean,
      });
      if (error) {
        return { valid: true, available: false, message: error.message };
      }
      return {
        valid: true,
        available: Boolean(data),
        message: data ? undefined : `Username "@${clean}" is already taken.`,
      };
    } catch {
      return { valid: true, available: false, message: 'Could not verify username availability.' };
    }
  },

  register: async (email, password, username) => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim();

    if (!USERNAME_REGEX.test(cleanUsername)) {
      return {
        success: false,
        message: 'Username must be 3–24 characters (letters, numbers, underscore only).',
      };
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { success: false, message: 'Enter a valid email address.' };
    }
    if (!password || password.length < 8) {
      return { success: false, message: 'Password must be at least 8 characters long.' };
    }

    const client = getSupabaseClient();
    if (!client) {
      return {
        success: false,
        message: 'Cloud account backend is not configured yet (missing Supabase URL / anon key).',
      };
    }

    const avail = await get().checkUsernameAvailable(cleanUsername);
    if (!avail.valid || !avail.available) {
      return { success: false, message: avail.message || 'Username is unavailable.' };
    }

    const { data, error } = await client.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: { username: cleanUsername },
      },
    });

    if (error) {
      return { success: false, message: error.message };
    }

    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return {
        success: false,
        message: 'An account with this email already exists. Please log in or reset your password.',
      };
    }

    // Require email OTP confirmation unless provider returned verified session
    if (data.session?.user && data.session.user.email_confirmed_at) {
      const profile = await hydrateAuthenticatedSession(data.session.user, cleanUsername);
      set({ user: profile, isAuthenticated: true, isLoading: false, pendingOtp: null });
      return { success: true };
    }

    const now = Date.now();
    set({
      pendingOtp: {
        mode: 'signup',
        email: cleanEmail,
        username: cleanUsername,
        expiresAt: now + OTP_TTL_MS,
        resendAvailableAt: now + RESEND_COOLDOWN_MS,
        attemptsRemaining: MAX_OTP_ATTEMPTS,
        maxAttempts: MAX_OTP_ATTEMPTS,
      },
    });
    return {
      success: true,
      needsOtp: true,
      message: `Enter the 6-digit verification code sent to ${cleanEmail}.`,
    };
  },

  verifySignupOtp: async (email, code) => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = code.replace(/\s+/g, '');
    const pending = get().pendingOtp;

    if (!cleanCode || cleanCode.length < 6) {
      return { success: false, message: 'Enter the 6-digit verification code.' };
    }
    if (pending && pending.email === cleanEmail) {
      if (Date.now() > pending.expiresAt) {
        return {
          success: false,
          message: 'This OTP has expired. Request a fresh code with Resend.',
        };
      }
      if (pending.attemptsRemaining <= 0) {
        return {
          success: false,
          message: 'Too many incorrect OTP attempts. Request a new code.',
        };
      }
    }

    const client = getSupabaseClient();
    if (!client) {
      return { success: false, message: 'Cloud account backend is not configured.' };
    }

    const { data, error } = await client.auth.verifyOtp({
      email: cleanEmail,
      token: cleanCode,
      type: 'signup',
    });

    if (error || !data.session?.user) {
      const rawMsg = error?.message || 'Invalid verification code.';
      const expired = /expired/i.test(rawMsg);
      if (pending && pending.email === cleanEmail) {
        set({
          pendingOtp: {
            ...pending,
            expiresAt: expired ? 0 : pending.expiresAt,
            resendAvailableAt: expired ? Date.now() : pending.resendAvailableAt,
            attemptsRemaining: Math.max(0, pending.attemptsRemaining - 1),
          },
        });
      }
      return {
        success: false,
        message: expired
          ? 'Verification code expired. Click Resend OTP for a new single-use code.'
          : rawMsg,
      };
    }

    const desiredUsername =
      pending?.username ||
      (typeof data.session.user.user_metadata?.username === 'string'
        ? data.session.user.user_metadata.username
        : undefined);

    try {
      if (desiredUsername) {
        const { error: profErr } = await client.rpc('ensure_profile', {
          p_username: desiredUsername,
        });
        if (profErr && /unique|23505/i.test(profErr.message)) {
          const profile = await hydrateAuthenticatedSession(data.session.user);
          set({
            user: profile,
            isAuthenticated: true,
            isLoading: false,
            pendingOtp: null,
          });
          return {
            success: true,
            needsUsernameFix: true,
            message: 'Email verified, but that username was claimed first. Choose a new username below.',
          };
        }
      }
    } catch {}

    const profile = await hydrateAuthenticatedSession(data.session.user, desiredUsername);
    set({ user: profile, isAuthenticated: true, isLoading: false, pendingOtp: null });
    return { success: true };
  },

  resendOtp: async (mode, email) => {
    const cleanEmail = email.trim().toLowerCase();
    const pending = get().pendingOtp;
    if (pending && pending.email === cleanEmail && Date.now() < pending.resendAvailableAt) {
      const secs = Math.ceil((pending.resendAvailableAt - Date.now()) / 1000);
      return { success: false, message: `Please wait ${secs}s before requesting another code.` };
    }

    const client = getSupabaseClient();
    if (!client) {
      return { success: false, message: 'Cloud account backend is not configured.' };
    }

    const res =
      mode === 'signup'
        ? await client.auth.resend({ type: 'signup', email: cleanEmail })
        : await client.auth.resetPasswordForEmail(cleanEmail);

    if (res.error) {
      return { success: false, message: res.error.message };
    }

    const now = Date.now();
    set({
      pendingOtp: {
        mode,
        email: cleanEmail,
        username: pending?.username,
        expiresAt: now + OTP_TTL_MS,
        resendAvailableAt: now + RESEND_COOLDOWN_MS,
        attemptsRemaining: MAX_OTP_ATTEMPTS,
        maxAttempts: MAX_OTP_ATTEMPTS,
      },
    });
    return { success: true, message: `A fresh 6-digit OTP has been sent to ${cleanEmail}.` };
  },

  login: async (email, password) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      return { success: false, message: 'Please enter both email and password.' };
    }
    const client = getSupabaseClient();
    if (!client) {
      return {
        success: false,
        message: 'Cloud account backend is not configured yet (missing Supabase URL / anon key).',
      };
    }

    const { data, error } = await client.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error) {
      if (/not confirmed/i.test(error.message)) {
        const now = Date.now();
        set({
          pendingOtp: {
            mode: 'signup',
            email: cleanEmail,
            expiresAt: now + OTP_TTL_MS,
            resendAvailableAt: now,
            attemptsRemaining: MAX_OTP_ATTEMPTS,
            maxAttempts: MAX_OTP_ATTEMPTS,
          },
        });
        return {
          success: false,
          needsOtp: true,
          message: 'Please verify your email with the OTP code first.',
        };
      }
      return { success: false, message: error.message };
    }

    if (!data.session?.user) {
      return { success: false, message: 'Sign-in did not establish a valid session.' };
    }

    if (lastLoadedUid && lastLoadedUid !== data.session.user.id) {
      purgeAccountLocalCache(lastLoadedUid);
      clearCloudSyncStateOnSignOut(lastLoadedUid);
    }

    const profile = await hydrateAuthenticatedSession(data.session.user);
    set({ user: profile, isAuthenticated: true, isLoading: false, pendingOtp: null });
    return { success: true };
  },

  requestPasswordReset: async (email) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { success: false, message: 'Enter the email address for your account.' };
    }
    const client = getSupabaseClient();
    if (!client) {
      return { success: false, message: 'Cloud account backend is not configured.' };
    }

    const { error } = await client.auth.resetPasswordForEmail(cleanEmail);
    if (error) {
      return { success: false, message: error.message };
    }

    const now = Date.now();
    set({
      pendingOtp: {
        mode: 'recovery',
        email: cleanEmail,
        expiresAt: now + OTP_TTL_MS,
        resendAvailableAt: now + RESEND_COOLDOWN_MS,
        attemptsRemaining: MAX_OTP_ATTEMPTS,
        maxAttempts: MAX_OTP_ATTEMPTS,
      },
    });
    return {
      success: true,
      needsOtp: true,
      message: `If an account exists for ${cleanEmail}, a reset OTP has been sent.`,
    };
  },

  completePasswordReset: async (email, code, newPassword) => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = code.replace(/\s+/g, '');
    const pending = get().pendingOtp;

    if (!cleanCode || cleanCode.length < 6) {
      return { success: false, message: 'Enter the 6-digit password reset code.' };
    }
    if (!newPassword || newPassword.length < 8) {
      return { success: false, message: 'New password must be at least 8 characters long.' };
    }
    if (pending && pending.email === cleanEmail) {
      if (Date.now() > pending.expiresAt) {
        return { success: false, message: 'Reset OTP has expired. Request a new code.' };
      }
      if (pending.attemptsRemaining <= 0) {
        return { success: false, message: 'Too many failed reset OTP attempts. Request a new code.' };
      }
    }

    const client = getSupabaseClient();
    if (!client) {
      return { success: false, message: 'Cloud account backend is not configured.' };
    }

    const { data: verifyData, error: verifyErr } = await client.auth.verifyOtp({
      email: cleanEmail,
      token: cleanCode,
      type: 'recovery',
    });

    if (verifyErr || !verifyData.session) {
      const rawMsg = verifyErr?.message || 'Invalid or expired reset code.';
      const expired = /expired/i.test(rawMsg);
      if (pending && pending.email === cleanEmail) {
        set({
          pendingOtp: {
            ...pending,
            expiresAt: expired ? 0 : pending.expiresAt,
            resendAvailableAt: expired ? Date.now() : pending.resendAvailableAt,
            attemptsRemaining: Math.max(0, pending.attemptsRemaining - 1),
          },
        });
      }
      return { success: false, message: rawMsg };
    }

    const { error: updateErr } = await client.auth.updateUser({ password: newPassword });
    if (updateErr) {
      return { success: false, message: updateErr.message };
    }

    const profile = await hydrateAuthenticatedSession(verifyData.session.user);
    set({ user: profile, isAuthenticated: true, isLoading: false, pendingOtp: null });
    return { success: true, message: 'Password updated successfully.' };
  },

  updateUsernameHandle: async (username) => {
    const clean = username.trim();
    if (!USERNAME_REGEX.test(clean)) {
      return {
        success: false,
        message: 'Username must be 3–24 characters using letters, numbers, or underscores.',
      };
    }
    const client = getSupabaseClient();
    const user = get().user;
    if (!client || !user) {
      return { success: false, message: 'Sign in first.' };
    }
    const { data, error } = await client
      .from('profiles')
      .update({ username: clean, updated_at: new Date().toISOString() })
      .eq('id', user.id)
      .select()
      .single();
    if (error) {
      if (/unique|23505/i.test(error.message)) {
        return { success: false, message: `Username "@${clean}" is already taken.` };
      }
      return { success: false, message: error.message };
    }
    set({
      user: {
        ...user,
        username: data.username,
        displayName: data.username,
      },
    });
    return { success: true };
  },

  logout: async () => {
    const currentId = get().user?.id || lastLoadedUid;
    const client = getSupabaseClient();
    if (currentId) {
      purgeAccountLocalCache(currentId);
    }
    clearCloudSyncStateOnSignOut(currentId);
    lastLoadedUid = null;
    setActiveLibraryScope(null);
    set({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      isProfileModalOpen: false,
      pendingOtp: null,
    });
    try {
      await client?.auth.signOut();
    } catch {}
  },

  deleteAccount: async (confirmationText) => {
    const user = get().user;
    const cfg = getCloudConfig();
    const client = getSupabaseClient();
    if (!user || !cfg || !client) {
      return { success: false, message: 'No active signed-in cloud account.' };
    }
    const trimmed = confirmationText.trim();
    if (trimmed !== user.username && trimmed !== 'DELETE') {
      return {
        success: false,
        message: `Type "${user.username}" or "DELETE" to permanently delete your account.`,
      };
    }

    const { data: sessionRes } = await client.auth.getSession();
    const accessToken = sessionRes.session?.access_token;
    if (!accessToken) {
      return { success: false, message: 'Session expired. Sign in again before deleting.' };
    }

    const res = await fetch(`${cfg.url}/functions/v1/delete-account`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.anonKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body?.deleted) {
      return {
        success: false,
        message: body?.error || 'Could not delete account. Verify delete-account edge function is deployed.',
      };
    }

    purgeAccountLocalCache(user.id);
    clearCloudSyncStateOnSignOut(user.id);
    lastLoadedUid = null;
    setActiveLibraryScope(null);
    try {
      await client.auth.signOut({ scope: 'local' });
    } catch {}
    set({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      isProfileModalOpen: false,
      pendingOtp: null,
    });
    return { success: true };
  },

  incrementWatchTime: (seconds) => {
    const state = get();
    if (!state.user) return;
    set({
      user: {
        ...state.user,
        watchTimeSeconds: (state.user.watchTimeSeconds || 0) + seconds,
      },
    });
  },

  incrementSongCount: () => {
    const state = get();
    if (!state.user) return;
    set({
      user: {
        ...state.user,
        songsWatchedCount: (state.user.songsWatchedCount || 0) + 1,
      },
    });
  },
}));
