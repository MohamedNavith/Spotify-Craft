import { UnifiedTrack } from '../types';
import { getSupabaseClient } from './supabaseClient';
import {
  getActiveLibraryScope,
  getGuestLibrarySnapshot,
  getLikedTracksForScope,
  getUserPlaylistsForScope,
  setCloudLibrarySnapshotForUser,
  UserPlaylist,
} from './userPlaylists';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error' | 'offline';

export interface CloudSyncState {
  status: SyncStatus;
  error: string | null;
  pendingCount: number;
  lastSyncedAt: number | null;
  pendingLocalImport: {
    likesCount: number;
    playlistsCount: number;
  } | null;
}

export type CloudMutationOp =
  | {
      type: 'like';
      mutationId: string;
      clientTs: string;
      track: UnifiedTrack;
      liked: boolean;
    }
  | {
      type: 'create_playlist';
      mutationId: string;
      clientTs: string;
      playlist: UserPlaylist;
    }
  | {
      type: 'rename_playlist';
      mutationId: string;
      clientTs: string;
      playlistId: string;
      title: string;
      description?: string;
      expectedUpdatedAt?: string | null;
    }
  | {
      type: 'delete_playlist';
      mutationId: string;
      clientTs: string;
      playlistId: string;
    }
  | {
      type: 'add_track';
      mutationId: string;
      clientTs: string;
      playlistId: string;
      track: UnifiedTrack;
    }
  | {
      type: 'remove_track';
      mutationId: string;
      clientTs: string;
      playlistId: string;
      trackId: string;
    }
  | {
      type: 'reorder_playlist';
      mutationId: string;
      clientTs: string;
      playlistId: string;
      orderedTrackIds: string[];
      expectedUpdatedAt?: string | null;
    };

const outboxKey = (userId: string) => `wl_sync_outbox:${userId}`;
const importedSigKey = (userId: string) => `wl_imported_guest_sig:${userId}`;

let currentState: CloudSyncState = {
  status: 'idle',
  error: null,
  pendingCount: 0,
  lastSyncedAt: null,
  pendingLocalImport: null,
};

const listeners = new Set<(state: CloudSyncState) => void>();
const flushes = new Map<string, Promise<void>>();
let generation = 0;

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (
    err &&
    typeof err === 'object' &&
    'message' in err &&
    typeof (err as { message?: unknown }).message === 'string'
  ) {
    return (err as { message: string }).message || fallback;
  }
  return fallback;
}

function emit(patch: Partial<CloudSyncState>) {
  currentState = { ...currentState, ...patch };
  for (const l of listeners) {
    try {
      l(currentState);
    } catch {}
  }
}

export function getCloudSyncState(): CloudSyncState {
  return currentState;
}

export function subscribeCloudSync(cb: (state: CloudSyncState) => void): () => void {
  listeners.add(cb);
  cb(currentState);
  return () => listeners.delete(cb);
}

export function newMutationId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `mut_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function canonicalTrackIdentity(track: UnifiedTrack): {
  trackKey: string;
  provider: string;
  providerTrackId: string;
} {
  const rawId = (track.id || '').trim();
  const provider = (track.provider || rawId.split(':')[0] || 'official').trim();
  const providerTrackId = (
    track.providerTrackId ||
    (rawId.includes(':') ? rawId.slice(rawId.indexOf(':') + 1) : rawId)
  ).trim();
  const trackKey = rawId || `${provider}:${providerTrackId}`;
  return { trackKey, provider, providerTrackId };
}

function readOutbox(userId: string): CloudMutationOp[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(outboxKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeOutbox(userId: string, ops: CloudMutationOp[]) {
  if (typeof window === 'undefined') return;
  try {
    if (ops.length === 0) {
      window.localStorage.removeItem(outboxKey(userId));
    } else {
      window.localStorage.setItem(outboxKey(userId), JSON.stringify(ops));
    }
  } catch {}
  emit({ pendingCount: ops.length });
}

export function computeGuestImportCandidate(userId: string): {
  likesCount: number;
  playlistsCount: number;
  signature: string;
  likes: UnifiedTrack[];
  playlists: UserPlaylist[];
} | null {
  if (typeof window === 'undefined') return null;
  const guest = getGuestLibrarySnapshot();
  if (guest.likes.length === 0 && guest.playlists.length === 0) return null;

  const cloudLikes = new Set(getLikedTracksForScope(userId).map((t) => t.id));
  const cloudPlaylists = new Set(getUserPlaylistsForScope(userId).map((p) => p.id));

  const missingLikes = guest.likes.filter((t) => !cloudLikes.has(t.id));
  const missingPlaylists = guest.playlists.filter((p) => !cloudPlaylists.has(p.id));
  if (missingLikes.length === 0 && missingPlaylists.length === 0) return null;

  const sig = JSON.stringify({
    l: guest.likes.map((t) => t.id),
    p: guest.playlists.map((p) => [p.id, p.title, p.tracks.map((t) => t.id)]),
  });
  const alreadyImported = window.localStorage.getItem(importedSigKey(userId));
  if (alreadyImported === sig) return null;

  return {
    likesCount: missingLikes.length,
    playlistsCount: missingPlaylists.length,
    signature: sig,
    likes: guest.likes,
    playlists: guest.playlists,
  };
}

export function dismissLocalImportOffer(userId: string) {
  if (typeof window === 'undefined') return;
  const candidate = computeGuestImportCandidate(userId);
  if (candidate) {
    try {
      window.localStorage.setItem(importedSigKey(userId), candidate.signature);
    } catch {}
  }
  emit({ pendingLocalImport: null });
}

export async function fetchCloudLibrary(userId: string): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: 'Cloud account backend not configured.' };
  }

  emit({ status: 'syncing', error: null });
  try {
    const stamp = generation;
    const { data, error } = await client.rpc('get_cloud_library');
    if (stamp !== generation || userId !== getActiveLibraryScope() || (data?.profile?.id && data.profile.id !== userId))
      return {ok:false,error:'Account changed'};
    if (readOutbox(userId).length) return {ok:false,error:'Pending local changes'};
    if (error) throw error;

    const normalizeTrack = (raw: unknown): UnifiedTrack => {
      const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      const id = String(obj.id || '');
      const provider = String(obj.provider || (id.includes(':') ? id.split(':')[0] : 'official'));
      const providerTrackId = String(
        obj.providerTrackId || (id.includes(':') ? id.slice(id.indexOf(':') + 1) : id),
      );
      const durationMs = typeof obj.durationMs === 'number' ? obj.durationMs : 0;
      const durationSec =
        typeof obj.duration === 'number' && obj.duration > 0
          ? obj.duration
          : durationMs > 0
            ? Math.round(durationMs / 1000)
            : 0;
      return {
        ...(obj as unknown as UnifiedTrack),
        id: id || `${provider}:${providerTrackId}`,
        provider: (provider as UnifiedTrack['provider']) || 'official',
        providerTrackId,
        title: String(obj.title || 'Unknown Track'),
        artistName: String(obj.artistName || obj.artist || 'Unknown Artist'),
        albumName: obj.albumName ? String(obj.albumName) : obj.album ? String(obj.album) : undefined,
        artworkUrl: obj.artworkUrl ? String(obj.artworkUrl) : undefined,
        streamUrl: obj.streamUrl ? String(obj.streamUrl) : obj.audioUrl ? String(obj.audioUrl) : undefined,
        duration: durationSec,
        streamFormat: (obj.streamFormat as UnifiedTrack['streamFormat']) || 'aac',
        license: String(obj.license || ''),
        explicit: Boolean(obj.explicit),
      };
    };

    const likesRaw = Array.isArray(data?.likes)
      ? (data.likes as unknown[]).map(normalizeTrack)
      : [];
    const playlistsRaw = Array.isArray(data?.playlists)
      ? (data.playlists as (UserPlaylist & { updatedAt?: string; version?: number })[]).map((p) => ({
          ...p,
          tracks: Array.isArray(p.tracks) ? p.tracks.map(normalizeTrack) : [],
        }))
      : [];

    setCloudLibrarySnapshotForUser(userId, likesRaw, playlistsRaw);

    const candidate = computeGuestImportCandidate(userId);
    emit({
      status: 'synced',
      error: null,
      pendingCount: readOutbox(userId).length,
      lastSyncedAt: Date.now(),
      pendingLocalImport: candidate
        ? { likesCount: candidate.likesCount, playlistsCount: candidate.playlistsCount }
        : null,
    });
    return { ok: true };
  } catch (err) {
    const message = extractErrorMessage(err, 'Unable to load cloud library.');
    emit({
      status: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
      error: message,
      pendingCount: readOutbox(userId).length,
    });
    return { ok: false, error: message };
  }
}

async function applyOpRemotely(op: CloudMutationOp): Promise<{
  applied: boolean;
  conflict?: string;
  staleRejected?: boolean;
}> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Cloud client unavailable');

  switch (op.type) {
    case 'like': {
      const ident = canonicalTrackIdentity(op.track);
      const { data, error } = await client.rpc('sync_like_mutation', {
        p_track_key: ident.trackKey,
        p_provider: ident.provider,
        p_provider_track_id: ident.providerTrackId,
        p_track_payload: op.track,
        p_liked: op.liked,
        p_client_ts: op.clientTs,
        p_mutation_id: op.mutationId,
      });
      if (error) throw error;
      return (data || { applied: true }) as {
        applied: boolean;
        staleRejected?: boolean;
      };
    }
    case 'create_playlist': {
      const { data, error } = await client.rpc('create_playlist_mutation', {
        p_id: op.playlist.id,
        p_title: op.playlist.title,
        p_description: op.playlist.description || '',
        p_artwork_url: op.playlist.coverArt || op.playlist.tracks[0]?.artworkUrl || null,
        p_tracks: op.playlist.tracks || [],
        p_client_ts: op.clientTs,
        p_mutation_id: op.mutationId,
      });
      if (error) throw error;
      return (data || { applied: true }) as { applied: boolean };
    }
    case 'rename_playlist': {
      const { data, error } = await client.rpc('rename_playlist_mutation', {
        p_playlist_id: op.playlistId,
        p_title: op.title,
        p_description: op.description ?? null,
        p_client_ts: op.clientTs,
        p_expected_updated_at: op.expectedUpdatedAt ?? null,
        p_mutation_id: op.mutationId,
      });
      if (error) throw error;
      return (data || { applied: true }) as { applied: boolean; conflict?: string };
    }
    case 'delete_playlist': {
      const { data, error } = await client.rpc('delete_playlist_mutation', {
        p_playlist_id: op.playlistId,
        p_client_ts: op.clientTs,
        p_mutation_id: op.mutationId,
      });
      if (error) throw error;
      return (data || { applied: true }) as { applied: boolean };
    }
    case 'add_track': {
      const ident = canonicalTrackIdentity(op.track);
      const { data, error } = await client.rpc('add_playlist_track_mutation', {
        p_playlist_id: op.playlistId,
        p_track_key: ident.trackKey,
        p_provider: ident.provider,
        p_provider_track_id: ident.providerTrackId,
        p_track_payload: op.track,
        p_client_ts: op.clientTs,
        p_mutation_id: op.mutationId,
      });
      if (error) throw error;
      return (data || { applied: true }) as { applied: boolean; conflict?: string };
    }
    case 'remove_track': {
      const { data, error } = await client.rpc('remove_playlist_track_mutation', {
        p_playlist_id: op.playlistId,
        p_track_key: op.trackId,
        p_client_ts: op.clientTs,
        p_mutation_id: op.mutationId,
      });
      if (error) throw error;
      return (data || { applied: true }) as { applied: boolean; conflict?: string };
    }
    case 'reorder_playlist': {
      const { data, error } = await client.rpc('reorder_playlist_items', {
        p_playlist_id: op.playlistId,
        p_ordered_track_keys: op.orderedTrackIds,
        p_expected_updated_at: op.expectedUpdatedAt ?? null,
        p_mutation_id: op.mutationId,
      });
      if (error) throw error;
      return (data || { applied: true }) as { applied: boolean; conflict?: string };
    }
  }
}

export async function flushCloudOutbox(userId: string): Promise<void> {
  if (userId !== getActiveLibraryScope()) return;
  const existing = flushes.get(userId);
  if (existing) return existing;
  const stamp = generation;
  const current = () => userId === getActiveLibraryScope() && generation === stamp;
  const flushPromise = (async () => {
    const client = getSupabaseClient();
    if (!client) return;

    let queue = readOutbox(userId);
    if (queue.length === 0) return;

    emit({ status: 'syncing', error: null, pendingCount: queue.length });
    let hadConflict = false;

    while (queue.length > 0) {
      const next = queue[0];
      try {
        const session = await client.auth.getSession();
        if (!current() || session.data.session?.user.id !== userId) return;
        const result = await applyOpRemotely(next);
        if (!current()) return;
        // Other edits may have arrived while this request was in flight.
        queue = readOutbox(userId).filter(item => item.mutationId !== next.mutationId);
        writeOutbox(userId, queue);
        if (result.conflict || result.staleRejected) {
          hadConflict = true;
        }
      } catch (err) {
        if (!current()) return;
        const msg = extractErrorMessage(err, 'Cloud save failed. Will retry.');
        emit({
          status: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
          error: msg,
          pendingCount: queue.length,
        });
        return;
      }
    }

    if (hadConflict) {
      await fetchCloudLibrary(userId);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent<string>('wavelength:notice', {
            detail: 'Library updated from another device to preserve newer deletes/changes.',
          }),
        );
      }
    } else {
      await fetchCloudLibrary(userId);
    }
  })().finally(() => {
    if (flushes.get(userId) === flushPromise) flushes.delete(userId);
  });
  flushes.set(userId,flushPromise);
  await flushPromise;
  if (current() && currentState.status === 'syncing' && readOutbox(userId).length)
    await flushCloudOutbox(userId);
}

export function enqueueCloudMutation(userId: string, op: CloudMutationOp): void {
  const existing = readOutbox(userId);
  if (existing.some((item) => item.mutationId === op.mutationId)) return;
  const next = [...existing, op];
  writeOutbox(userId, next);
  void flushCloudOutbox(userId);
}

export async function importGuestLibraryToCloud(
  userId: string,
): Promise<{ success: boolean; importedLikes: number; importedPlaylists: number; message?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, importedLikes: 0, importedPlaylists: 0, message: 'Cloud not configured' };
  }
  const candidate = computeGuestImportCandidate(userId);
  if (!candidate) {
    emit({ pendingLocalImport: null });
    return { success: true, importedLikes: 0, importedPlaylists: 0 };
  }

  emit({ status: 'syncing', error: null });
  // Deterministic mutationId for this exact guest library snapshot so interrupted or repeated imports never duplicate.
  let hash = 2166136261;
  for (let i = 0; i < candidate.signature.length; i++) {
    hash ^= candidate.signature.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const mutationId = `import_${userId}_${(hash >>> 0).toString(16)}`;

  try {
    const { data, error } = await client.rpc('import_local_library', {
      p_likes: candidate.likes,
      p_playlists: candidate.playlists,
      p_mutation_id: mutationId,
    });
    if (error) throw error;

    try {
      window.localStorage.setItem(importedSigKey(userId), candidate.signature);
    } catch {}

    await fetchCloudLibrary(userId);
    emit({ pendingLocalImport: null });
    return {
      success: true,
      importedLikes: Number(data?.importedLikes || 0),
      importedPlaylists: Number(data?.importedPlaylists || 0),
    };
  } catch (err) {
    const message = extractErrorMessage(err, 'Failed to import local library.');
    emit({ status: 'error', error: message });
    return { success: false, importedLikes: 0, importedPlaylists: 0, message };
  }
}

export function clearCloudSyncStateOnSignOut(userId?: string | null) {
  generation++;
  flushes.clear();
  if (typeof window !== 'undefined' && userId) {
    try {
      window.localStorage.removeItem(outboxKey(userId));
    } catch {}
  }
  emit({
    status: 'idle',
    error: null,
    pendingCount: 0,
    lastSyncedAt: null,
    pendingLocalImport: null,
  });
}
