import { getSupabaseClient } from './supabaseClient';
import { getActiveLibraryScope } from './userPlaylists';

// Never read an old guest value as an account preference.
export function scopedKey(key: string, owner = getActiveLibraryScope()) {
  return owner ? key + ':' + owner : key;
}

const synced = new Set([
  'wavelength-theme',
  'wavelength_favorite_artists',
  'wavelength_streaming_quality',
  'wavelength_repeat_mode',
  'wavelength_canvas_enabled',
  'wavelength_island_visible',
  'wavelength_playback_mode',
  'wl_lyrics_sync_offset',
]);

export function savePreference(key: string, value: string) {
  const owner = getActiveLibraryScope();
  if (!owner) return;
  try {
    localStorage.setItem(scopedKey(key), value);
    if (!synced.has(key)) return;
    localStorage.setItem(scopedKey('pending:' + key), value);
    void syncPreferences(owner);
  } catch {
    /* Storage may be disabled. Playback remains usable. */
  }
}

const writing = new Set<string>();
export async function syncPreferences(owner: string, restore = false) {
  const client = getSupabaseClient();
  if (!client || getActiveLibraryScope() !== owner || writing.has(owner)) return;
  writing.add(owner);
  try {
    if (restore) {
      const { data } = await client
        .from('listener_preferences')
        .select('settings')
        .eq('owner_id', owner)
        .maybeSingle();
      if (getActiveLibraryScope() !== owner) return;
      for (const key of synced) {
        const value = data?.settings?.[key];
        if (typeof value === 'string' && localStorage.getItem(scopedKey('pending:' + key)) === null)
          localStorage.setItem(scopedKey(key), value);
      }
    }
    while (getActiveLibraryScope() === owner) {
      const patch: Record<string, string> = {};
      for (const key of synced) {
        const pending = localStorage.getItem(scopedKey('pending:' + key));
        if (pending !== null) patch[key] = pending;
      }
      if (!Object.keys(patch).length) return;
      const { error } = await client.rpc('patch_listener_preferences', { p_owner: owner, p_settings: patch });
      if (error || getActiveLibraryScope() !== owner) return;
      for (const [key, value] of Object.entries(patch)) {
        const pendingKey = scopedKey('pending:' + key);
        if (localStorage.getItem(pendingKey) === value) localStorage.removeItem(pendingKey);
      }
    }
  } catch {
    /* Retry pending edits on reconnect or the next sign-in. */
  } finally {
    writing.delete(owner);
  }
}
