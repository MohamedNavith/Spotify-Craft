import { UnifiedTrack } from '../types';
import { enqueueCloudMutation, newMutationId } from './cloudLibrary';

export interface UserPlaylist {
  id: string;
  title: string;
  description?: string;
  coverArt?: string;
  tracks: UnifiedTrack[];
  createdAt: number;
  updatedAt?: string;
  version?: number;
}

const GUEST_STORAGE_KEY = 'wavelength_user_playlists';
const GUEST_LIKED_KEY = 'wavelength_liked_tracks_full';

let activeScopeUserId: string | null = null;

function playlistsKeyFor(userId: string | null): string {
  return userId ? `wl_cloud_playlists:${userId}` : GUEST_STORAGE_KEY;
}

function likesKeyFor(userId: string | null): string {
  return userId ? `wl_cloud_likes:${userId}` : GUEST_LIKED_KEY;
}

function normalizeTracks(rawTracks: unknown): UnifiedTrack[] {
  if (!Array.isArray(rawTracks)) return [];
  return rawTracks
    .filter((t): t is UnifiedTrack => Boolean(t?.id && t?.title))
    .map(
      (
        t: UnifiedTrack & {
          artist?: string;
          album?: string;
          audioUrl?: string;
          previewUrl?: string;
        },
      ) => ({
        ...t,
        artistName: t.artistName || t.artist || 'Unknown artist',
        albumName: t.albumName || t.album,
        streamUrl: t.streamUrl || t.previewUrl || t.audioUrl || null,
      }),
    );
}

function parsePlaylistArray(raw: string | null): UserPlaylist[] {
  try {
    const lists = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(lists)) return [];
    return lists
      .filter((list) => typeof list?.id === 'string' && typeof list.title === 'string')
      .map((list) => ({
        ...list,
        tracks: normalizeTracks(list.tracks),
      }));
  } catch {
    return [];
  }
}

function dispatchLibraryEvents() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('wavelength_playlists_updated'));
  window.dispatchEvent(new CustomEvent('wavelength_liked_tracks_updated'));
}

export function setActiveLibraryScope(userId: string | null): void {
  activeScopeUserId = userId || null;
  dispatchLibraryEvents();
}

export function getActiveLibraryScope(): string | null {
  return activeScopeUserId;
}

export function purgeAccountLocalCache(userId: string): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.removeItem(playlistsKeyFor(userId));
    window.localStorage.removeItem(likesKeyFor(userId));
  } catch {}
}

export function getGuestLibrarySnapshot(): {
  playlists: UserPlaylist[];
  likes: UnifiedTrack[];
} {
  return {
    playlists: getUserPlaylistsForScope(null),
    likes: getLikedTracksForScope(null),
  };
}

export function setCloudLibrarySnapshotForUser(
  userId: string,
  likes: UnifiedTrack[],
  playlists: UserPlaylist[],
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(likesKeyFor(userId), JSON.stringify(normalizeTracks(likes)));
    window.localStorage.setItem(
      playlistsKeyFor(userId),
      JSON.stringify(
        playlists.map((p) => ({
          ...p,
          tracks: normalizeTracks(p.tracks),
        })),
      ),
    );
    if (activeScopeUserId === userId) {
      dispatchLibraryEvents();
    }
  } catch (err) {
    console.warn('Failed to persist scoped cloud library cache:', err);
  }
}

export function getUserPlaylistsForScope(userId: string | null): UserPlaylist[] {
  if (typeof window === 'undefined') return [];
  return parsePlaylistArray(window.localStorage.getItem(playlistsKeyFor(userId)));
}

export function getLikedTracksForScope(userId: string | null): UnifiedTrack[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(likesKeyFor(userId));
    const tracks = raw ? JSON.parse(raw) : [];
    return Array.isArray(tracks)
      ? tracks.filter(
          (track) => track?.id && typeof track.title === 'string' && typeof track.artistName === 'string',
        )
      : [];
  } catch {
    return [];
  }
}

export function getUserPlaylists(): UserPlaylist[] {
  return getUserPlaylistsForScope(activeScopeUserId);
}

function writeScopedPlaylists(updated: UserPlaylist[]): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(playlistsKeyFor(activeScopeUserId), JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('wavelength_playlists_updated'));
    return true;
  } catch (err) {
    console.warn('Failed to save user playlist:', err);
    return false;
  }
}

export function saveUserPlaylist(playlist: UserPlaylist): UserPlaylist[] {
  const current = getUserPlaylists();
  const existingIndex = current.findIndex((p) => p.id === playlist.id);
  const updated =
    existingIndex >= 0
      ? current.map((p, idx) => (idx === existingIndex ? playlist : p))
      : [playlist, ...current];
  return writeScopedPlaylists(updated) ? updated : [];
}

export function createCustomUserPlaylist(
  title: string,
  tracks: UnifiedTrack[] = [],
  description = 'Created by you in Wavelength',
): UserPlaylist {
  const nowIso = new Date().toISOString();
  const newPlaylist: UserPlaylist = {
    id: `playlist-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    title: title.trim() || 'My Favorite Playlist',
    description,
    coverArt: tracks[0]?.artworkUrl,
    tracks,
    createdAt: Date.now(),
    updatedAt: nowIso,
    version: 1,
  };

  if (!saveUserPlaylist(newPlaylist).length) {
    throw new Error('Storage is full or unavailable.');
  }
  if (activeScopeUserId) {
    enqueueCloudMutation(activeScopeUserId, {
      type: 'create_playlist',
      mutationId: newMutationId(),
      clientTs: nowIso,
      playlist: newPlaylist,
    });
  }
  return newPlaylist;
}

export function renameUserPlaylist(
  playlistId: string,
  title: string,
  description?: string,
): UserPlaylist | null {
  const playlists = getUserPlaylists();
  const target = playlists.find((p) => p.id === playlistId);
  if (!target) return null;
  const cleanTitle = title.trim();
  if (!cleanTitle) return null;
  const expectedUpdatedAt = target.updatedAt ?? null;
  const clientTs = new Date().toISOString();
  const updated: UserPlaylist = {
    ...target,
    title: cleanTitle,
    description: description ?? target.description,
    updatedAt: clientTs,
  };
  if (!saveUserPlaylist(updated).length) return null;
  if (activeScopeUserId) {
    enqueueCloudMutation(activeScopeUserId, {
      type: 'rename_playlist',
      mutationId: newMutationId(),
      clientTs,
      playlistId,
      title: cleanTitle,
      description: updated.description,
      expectedUpdatedAt,
    });
  }
  return updated;
}

export function addTrackToExistingPlaylist(
  playlistId: string,
  track: UnifiedTrack,
): UserPlaylist | null {
  const playlists = getUserPlaylists();
  const target = playlists.find((p) => p.id === playlistId);
  if (!target) return null;

  if (target.tracks.some((t) => t.id === track.id)) {
    return target;
  }

  const clientTs = new Date().toISOString();
  const updated: UserPlaylist = {
    ...target,
    coverArt: target.coverArt || track.artworkUrl,
    tracks: [...target.tracks, track],
    updatedAt: clientTs,
  };

  const saved = saveUserPlaylist(updated);
  if (!saved.length) return null;
  if (activeScopeUserId) {
    enqueueCloudMutation(activeScopeUserId, {
      type: 'add_track',
      mutationId: newMutationId(),
      clientTs,
      playlistId,
      track,
    });
  }
  return updated;
}

export function removeTrackFromExistingPlaylist(
  playlistId: string,
  trackId: string,
): UserPlaylist | null {
  const playlists = getUserPlaylists();
  const target = playlists.find((p) => p.id === playlistId);
  if (!target) return null;
  const remaining = target.tracks.filter((t) => t.id !== trackId);
  const clientTs = new Date().toISOString();
  const updated: UserPlaylist = {
    ...target,
    tracks: remaining,
    coverArt: remaining[0]?.artworkUrl || undefined,
    updatedAt: clientTs,
  };
  const saved = saveUserPlaylist(updated);
  if (!saved.length) return null;
  if (activeScopeUserId) {
    enqueueCloudMutation(activeScopeUserId, {
      type: 'remove_track',
      mutationId: newMutationId(),
      clientTs,
      playlistId,
      trackId,
    });
  }
  return updated;
}

export function reorderUserPlaylistTracks(
  playlistId: string,
  fromIndex: number,
  toIndex: number,
): UserPlaylist | null {
  const playlists = getUserPlaylists();
  const target = playlists.find((p) => p.id === playlistId);
  if (!target) return null;
  if (
    fromIndex < 0 ||
    fromIndex >= target.tracks.length ||
    toIndex < 0 ||
    toIndex >= target.tracks.length ||
    fromIndex === toIndex
  ) {
    return target;
  }
  const nextTracks = [...target.tracks];
  const [moved] = nextTracks.splice(fromIndex, 1);
  nextTracks.splice(toIndex, 0, moved);
  const expectedUpdatedAt = target.updatedAt ?? null;
  const clientTs = new Date().toISOString();
  const updated: UserPlaylist = {
    ...target,
    tracks: nextTracks,
    coverArt: nextTracks[0]?.artworkUrl || target.coverArt,
    updatedAt: clientTs,
  };
  const saved = saveUserPlaylist(updated);
  if (!saved.length) return null;
  if (activeScopeUserId) {
    enqueueCloudMutation(activeScopeUserId, {
      type: 'reorder_playlist',
      mutationId: newMutationId(),
      clientTs,
      playlistId,
      orderedTrackIds: nextTracks.map((t) => t.id),
      expectedUpdatedAt,
    });
  }
  return updated;
}

export function deleteUserPlaylist(id: string): UserPlaylist[] {
  const current = getUserPlaylists();
  const updated = current.filter((p) => p.id !== id);
  if (!writeScopedPlaylists(updated)) return [];
  if (activeScopeUserId) {
    enqueueCloudMutation(activeScopeUserId, {
      type: 'delete_playlist',
      mutationId: newMutationId(),
      clientTs: new Date().toISOString(),
      playlistId: id,
    });
  }
  return updated;
}

export function getLikedTracks(): UnifiedTrack[] {
  return getLikedTracksForScope(activeScopeUserId);
}

export function saveLikedTrack(track: UnifiedTrack): UnifiedTrack[] {
  if (typeof window === 'undefined') return [];
  try {
    const current = getLikedTracks();
    if (current.some((t) => t.id === track.id)) return current;
    const updated = [track, ...current];
    window.localStorage.setItem(likesKeyFor(activeScopeUserId), JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('wavelength_liked_tracks_updated'));
    if (activeScopeUserId) {
      enqueueCloudMutation(activeScopeUserId, {
        type: 'like',
        mutationId: newMutationId(),
        clientTs: new Date().toISOString(),
        track,
        liked: true,
      });
    }
    return updated;
  } catch {
    return [];
  }
}

export function removeLikedTrack(trackId: string): UnifiedTrack[] {
  if (typeof window === 'undefined') return [];
  try {
    const current = getLikedTracks();
    const removed = current.find((t) => t.id === trackId);
    const updated = current.filter((t) => t.id !== trackId);
    window.localStorage.setItem(likesKeyFor(activeScopeUserId), JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('wavelength_liked_tracks_updated'));
    if (activeScopeUserId) {
      enqueueCloudMutation(activeScopeUserId, {
        type: 'like',
        mutationId: newMutationId(),
        clientTs: new Date().toISOString(),
        track: removed || {
          id: trackId,
          provider: (trackId.split(':')[0] as UnifiedTrack['provider']) || 'official',
          providerTrackId: trackId.includes(':') ? trackId.slice(trackId.indexOf(':') + 1) : trackId,
          title: 'Removed Track',
          artistName: 'Unknown Artist',
          duration: 0,
          streamFormat: 'aac',
          license: '',
          explicit: false,
        },
        liked: false,
      });
    }
    return updated;
  } catch {
    return [];
  }
}

export function addSpotifyPlaylistToLibrary(
  title: string,
  tracks: UnifiedTrack[],
  coverArt?: string,
): UserPlaylist {
  return createCustomUserPlaylist(
    title || 'Imported Spotify Playlist',
    tracks,
    `Synced from Spotify • ${tracks.length} tracks`,
  );
}
