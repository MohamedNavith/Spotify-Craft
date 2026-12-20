import {
  UnifiedAlbum,
  UnifiedArtist,
  UnifiedPlayback,
  UnifiedSearchResult,
  UnifiedTrack,
} from '../types';
import { CURATED_OFFICIAL_HITS, searchOfficialMusic } from './officialMusic';

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/+$/, '');

export async function searchTracks(
  query: string,
  limit = 20,
  reportFailure = false,
  signal?: AbortSignal,
): Promise<UnifiedSearchResult> {
  // If a custom backend is configured, attempt backend search
  if (API_BASE) {
    try {
      const res = await fetch(
        `${API_BASE}/api/search?q=${encodeURIComponent(query)}&limit=${limit}`, {signal},
      );
      if (res.ok) {
        const data: UnifiedSearchResult = await res.json();
        if (Array.isArray(data?.tracks)) {
          const tracks = data.tracks.filter(track => !track.id.startsWith('spotify:sample_'));
          if (tracks.length > 0) return { ...data, tracks };
        }
      }
    } catch {
      // Backend offline, fallback to Jamendo
    }
  }

  signal?.throwIfAborted();
  const catalog = process.env.NEXT_PUBLIC_JAMENDO_CLIENT_ID
    ? await searchJamendoDirect(query,limit,false,signal) : null;
  signal?.throwIfAborted();
  if (catalog?.tracks.length) return catalog;
  // Fall back to catalog metadata only.
  try {
    const officialTracks = await searchOfficialMusic(query, limit, signal);
    if (officialTracks && officialTracks.length > 0) {
      return {
        provider: 'official',
        tracks: officialTracks,
        albums: [],
        artists: [],
        totalResults: officialTracks.length,
      };
    }
  } catch (err) {
    console.warn('Client-side official search error:', err);
  }

  signal?.throwIfAborted();
  if (reportFailure && !catalog) throw new Error('No connected catalog');
  return catalog || {provider: 'official', tracks: [], albums: [], artists: [], totalResults: 0};
}

export async function getTrack(id: string): Promise<UnifiedTrack> {
  const res = await fetch(`${API_BASE}/api/tracks/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error('Failed to load track');
  return res.json();
}

export async function getPlayback(id: string, signal?: AbortSignal, quality?: string): Promise<UnifiedPlayback> {
  const res = await fetch(
    `${API_BASE}/api/tracks/${encodeURIComponent(id)}/playback?quality=${quality || 'none'}`, {signal},
  );
  if (!res.ok) throw new Error('Failed to get playback stream');
  return res.json();
}

export async function getArtist(id: string): Promise<UnifiedArtist> {
  const res = await fetch(`${API_BASE}/api/artists/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error('Failed to load artist');
  return res.json();
}

export async function getAlbum(id: string): Promise<UnifiedAlbum> {
  const res = await fetch(`${API_BASE}/api/albums/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error('Failed to load album');
  return res.json();
}

export async function fetchTrendingTracks(): Promise<UnifiedTrack[]> {
  try {
    if (CURATED_OFFICIAL_HITS.todayTopHits.length > 0) {
      return CURATED_OFFICIAL_HITS.todayTopHits;
    }
    const searchRes = await searchTracks('top hits', 20);
    return searchRes.tracks;
  } catch {
    return CURATED_OFFICIAL_HITS.todayTopHits;
  }
}

// Fallback Jamendo client-side fetcher if backend is not yet started
async function searchJamendoDirect(
  query: string,
  limit: number,
  reportFailure: boolean,
  signal?: AbortSignal,
): Promise<UnifiedSearchResult> {
  try {
    const clientId = process.env.NEXT_PUBLIC_JAMENDO_CLIENT_ID;
    if (!clientId) throw new Error('Jamendo catalog is not configured');
    const res = await fetch(
      `https://api.jamendo.com/v3.0/tracks/?client_id=${clientId}&format=json&limit=${limit}&namesearch=${encodeURIComponent(
        query,
      )}&include=musicinfo&order=popularity_total&audioformat=mp32`, {signal},
    );
    if (!res.ok) throw new Error('Song catalog unavailable');
    const data = await res.json();
    if (data.headers?.status === 'failed') throw new Error('Song catalog unavailable');

    const tracks: UnifiedTrack[] = (data.results || []).map((raw: any) => ({
      id: `jamendo:${raw.id}`,
      provider: 'jamendo',
      providerTrackId: String(raw.id),
      title: raw.name,
      artistName: raw.artist_name,
      artistId: `jamendo:${raw.artist_id}`,
      albumName: raw.album_name,
      albumId: `jamendo:${raw.album_id}`,
      duration: raw.duration,
      streamUrl: raw.audio,
      streamFormat: 'mp3',
      artworkUrl: raw.image || raw.album_image,
      audioDownloadAllowed: raw.audiodownload_allowed === true,
      license: raw.license_ccurl || 'Creative Commons',
      licenseUrl: raw.license_ccurl,

      explicit: false,
      year: raw.releasedate ? new Date(raw.releasedate).getFullYear() : null,
      genres: raw.musicinfo?.tags?.genres || [],
    }));

    return {
      provider: 'jamendo',
      tracks,
      albums: [],
      artists: [],
      totalResults: tracks.length,
    };
  } catch (error) {
    if (reportFailure) throw error;
    return {
      provider: 'jamendo',
      tracks: [],
      albums: [],
      artists: [],
      totalResults: 0,
    };
  }
}
