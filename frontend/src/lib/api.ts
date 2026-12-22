import {
  UnifiedAlbum,
  UnifiedArtist,
  UnifiedPlayback,
  UnifiedSearchResult,
  UnifiedTrack,
} from '../types';
import { applePreviewUrl, CURATED_OFFICIAL_HITS, isAppleTrack, searchOfficialMusic } from './officialMusic';
import { JamendoApiTrack, mapJamendoTrack, normalizeQuery } from './playlistCatalog';

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/+$/, '');

interface ParsedSearchTarget {
  textQuery: string;
  jamendoTrackId?: string;
  jamendoAlbumId?: string;
  appleId?: string;
  spotifyUrl?: string;
}

const TAG_HINTS: Record<string, string> = {
  lofi: 'lofi',
  'lo-fi': 'lofi',
  chill: 'chillout',
  chillout: 'chillout',
  ambient: 'ambient',
  electronic: 'electronic',
  edm: 'electronic',
  synth: 'electronic',
  indian: 'indian',
  hindi: 'indian',
  tamil: 'indian',
  bollywood: 'indian',
  punjabi: 'indian',
  carnatic: 'indian',
  hindustani: 'indian',
  pop: 'pop',
  rock: 'rock',
  jazz: 'jazz',
  acoustic: 'acoustic',
  hiphop: 'hiphop',
  'hip hop': 'hiphop',
  workout: 'electronic',
  love: 'pop',
};

export function parseSearchInput(raw: string): ParsedSearchTarget {
  const input = raw.trim();
  if (!input) return { textQuery: '' };

  const jamendoTrack = input.match(/jamendo\.com\/track\/(\d+)/i) || input.match(/jamen\.do\/t\/(\d+)/i);
  if (jamendoTrack) {
    const slug = input.split('/').pop()?.replace(/[-_]+/g, ' ') || '';
    return { textQuery: slug || jamendoTrack[1], jamendoTrackId: jamendoTrack[1] };
  }

  const jamendoAlbum = input.match(/jamendo\.com\/album\/(\d+)/i);
  if (jamendoAlbum) {
    return { textQuery: input, jamendoAlbumId: jamendoAlbum[1] };
  }

  if (/music\.apple\.com/i.test(input)) {
    try {
      const parsed = new URL(input);
      const trackParam = parsed.searchParams.get('i');
      const idMatch = parsed.pathname.match(/\/id?(\d+)/i) || parsed.pathname.match(/\/(\d+)(?:$|\?)/);
      const appleId = trackParam || idMatch?.[1];
      const parts = parsed.pathname.split('/').filter(Boolean);
      const slugPart = parts.find((p, i) => i >= 2 && !/^\d+$/.test(p) && p !== 'album' && p !== 'song') || '';
      return {
        textQuery: slugPart.replace(/[-_]+/g, ' ') || input,
        appleId: appleId || undefined,
      };
    } catch {}
  }

  const spotifyMatch =
    input.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist)\/([a-zA-Z0-9]+)/i) ||
    input.match(/spotify:(track|album|playlist):([a-zA-Z0-9]+)/i);
  if (spotifyMatch) {
    return {
      textQuery: spotifyMatch[2],
      spotifyUrl: `https://open.spotify.com/${spotifyMatch[1].toLowerCase()}/${spotifyMatch[2]}`,
    };
  }

  return { textQuery: input };
}

async function resolveSpotifyLinkMetadata(
  spotifyUrl: string,
  signal?: AbortSignal,
): Promise<{ tracks: UnifiedTrack[]; textQuery: string | null }> {
  try {
    const res = await fetch(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(spotifyUrl)}`,
      { signal },
    );
    if (!res.ok) return { tracks: [], textQuery: null };
    const data = await res.json();
    const rawTitle = typeof data.title === 'string' ? data.title.trim() : '';
    if (!rawTitle) return { tracks: [], textQuery: null };
    const [songPart, artistPart] = rawTitle.includes(' - ')
      ? rawTitle.split(/\s+-\s+/, 2)
      : [rawTitle, 'Spotify catalog'];
    const id = spotifyUrl.split('/').pop() || rawTitle;
    const track: UnifiedTrack = {
      id: `spotify:${id}`,
      provider: 'official',
      providerTrackId: id,
      title: songPart || rawTitle,
      artistName: artistPart || 'Spotify catalog',
      duration: 0,
      streamUrl: null,
      streamFormat: 'mp3',
      artworkUrl: typeof data.thumbnail_url === 'string' ? data.thumbnail_url : null,
      license: 'Spotify Official Link',
      licenseUrl: spotifyUrl,
      shareUrl: spotifyUrl,
      explicit: false,
    };
    return { tracks: [track], textQuery: rawTitle };
  } catch {
    return { tracks: [], textQuery: null };
  }
}

export async function lookupAppleTracks(ids: string[], signal?: AbortSignal): Promise<UnifiedTrack[]> {
  const requested = new Set(ids.filter(id => /^\d+$/.test(id)));
  if (!requested.size) return [];
  const appleId = [...requested].join(',');
  try {
    const res = await fetch(`https://itunes.apple.com/lookup?id=${encodeURIComponent(appleId)}&entity=song`, {
      signal,
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.results || [])
      .filter((r: any) => requested.has(String(r.trackId)) && r.trackName)
      .map((raw: any) => ({
        id: `official:${raw.trackId}`,
        provider: 'official' as const,
        providerTrackId: String(raw.trackId),
        title: raw.trackName,
        artistName: raw.artistName || 'Unknown Artist',
        artistId: raw.artistId ? `official:artist:${raw.artistId}` : undefined,
        albumName: raw.collectionName || null,
        albumId: raw.collectionId ? `official:album:${raw.collectionId}` : null,
        duration: raw.trackTimeMillis ? Math.round(raw.trackTimeMillis / 1000) : 180,
        streamUrl: applePreviewUrl(raw.previewUrl),
        audioDownloadAllowed: false,
        streamFormat: 'aac' as const,
        artworkUrl: typeof raw.artworkUrl100 === 'string'
          ? raw.artworkUrl100.replace('100x100bb', '600x600bb')
          : null,
        license: 'Apple Music Official Link',
        licenseUrl: raw.trackViewUrl || 'https://music.apple.com',
        shareUrl: raw.trackViewUrl || 'https://music.apple.com',
        explicit: raw.trackExplicitness === 'explicit',
        year: raw.releaseDate ? new Date(raw.releaseDate).getFullYear() : null,
        genres: raw.primaryGenreName ? [raw.primaryGenreName] : [],
      }));
  } catch {
    return [];
  }
}

// Saved playlists from earlier releases may contain only Apple metadata.
// Keep the user's order and duplicates, and never replace a recording by title.
export async function withApplePreviews(tracks: UnifiedTrack[], signal: AbortSignal) {
  const ids = [...new Set(tracks.filter(t => isAppleTrack(t) && !t.streamUrl).map(t => t.providerTrackId))];
  const available = new Map<string, UnifiedTrack>();
  for (let i = 0; i < ids.length; i += 50) {
    signal.throwIfAborted();
    const batch = await lookupAppleTracks(ids.slice(i, i + 50), signal);
    for (const item of batch) if (item.streamUrl) available.set(item.id, item);
  }
  return tracks.map(track => {
    const match = available.get(track.id);
    if (!match || track.streamUrl || !isAppleTrack(track) ||
        track.title.trim().toLowerCase() !== match.title.trim().toLowerCase()) return track;
    return { ...track, streamUrl: match.streamUrl, shareUrl: match.shareUrl, audioDownloadAllowed: false };
  });
}

export async function searchTracks(
  query: string,
  limit = 20,
  reportFailure = false,
  signal?: AbortSignal,
): Promise<UnifiedSearchResult> {
  const parsed = parseSearchInput(query);
  let textQuery = parsed.textQuery;
  const extraTracks: UnifiedTrack[] = [];

  if (parsed.spotifyUrl) {
    const sp = await resolveSpotifyLinkMetadata(parsed.spotifyUrl, signal);
    extraTracks.push(...sp.tracks);
    if (sp.textQuery) textQuery = sp.textQuery;
  }
  if (parsed.appleId) {
    const apple = await lookupAppleTracks([parsed.appleId], signal);
    extraTracks.push(...apple);
    if (apple[0]) textQuery = `${apple[0].title} ${apple[0].artistName}`;
  }

  signal?.throwIfAborted();

  // Bound both searches so a stalled backend cannot hide Apple results (or vice versa).
  const searchSignal = API_BASE
    ? AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(4500)])
    : signal;
  const appleResults = parsed.appleId && extraTracks.length
    ? Promise.resolve([])
    : searchOfficialMusic(textQuery, limit, searchSignal);
  if (API_BASE) {
    try {
      const res = await fetch(
        `${API_BASE}/api/search?q=${encodeURIComponent(textQuery)}&limit=${limit}`,
        { signal: searchSignal },
      );
      if (res.ok) {
        const data: UnifiedSearchResult = await res.json();
        if (Array.isArray(data?.tracks)) {
          const tracks = data.tracks.filter((track) => !track.id.startsWith('spotify:sample_'));
          if (tracks.length > 0) {
            const apple = await appleResults;
            signal?.throwIfAborted();
            const merged = [...new Map([...tracks, ...apple, ...extraTracks].map(t => [t.id, t])).values()];
            return { ...data, tracks: merged, totalResults: merged.length, resolvedQuery: textQuery };
          }
        }
      }
    } catch {
      signal?.throwIfAborted();
    }
  }

  const [jamendoRes, officialRes] = await Promise.allSettled([
    process.env.NEXT_PUBLIC_JAMENDO_CLIENT_ID
      ? searchJamendoDirect(textQuery, limit, parsed, signal)
      : Promise.resolve({ provider: 'jamendo' as const, tracks: [], albums: [], artists: [], totalResults: 0 }),
    appleResults,
  ]);

  signal?.throwIfAborted();

  const jamendoTracks = jamendoRes.status === 'fulfilled' ? jamendoRes.value.tracks : [];
  const officialTracks = officialRes.status === 'fulfilled' ? officialRes.value : [];
  const merged = [...new Map([...jamendoTracks, ...officialTracks, ...extraTracks].map(t => [t.id, t])).values()];

  if (merged.length === 0 && reportFailure && jamendoRes.status === 'rejected' && officialRes.status === 'rejected') {
    throw new Error('No connected catalog');
  }

  return {
    provider: jamendoTracks.length ? 'jamendo' : 'official',
    tracks: merged,
    albums: [],
    artists: [],
    totalResults: merged.length,
    resolvedQuery: textQuery || query,
  };
}

export async function getTrack(id: string): Promise<UnifiedTrack> {
  const res = await fetch(`${API_BASE}/api/tracks/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error('Failed to load track');
  return res.json();
}

export async function getPlayback(id: string, signal?: AbortSignal, quality?: string): Promise<UnifiedPlayback> {
  const res = await fetch(
    `${API_BASE}/api/tracks/${encodeURIComponent(id)}/playback?quality=${quality || 'none'}`,
    { signal },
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

async function searchJamendoDirect(
  query: string,
  limit: number,
  parsed: ParsedSearchTarget,
  signal?: AbortSignal,
): Promise<UnifiedSearchResult> {
  const clientId = process.env.NEXT_PUBLIC_JAMENDO_CLIENT_ID;
  if (!clientId) throw new Error('Jamendo catalog is not configured');

  const fetchBatch = async (params: Record<string, string>): Promise<UnifiedTrack[]> => {
    const qs = new URLSearchParams({
      client_id: clientId,
      format: 'json',
      limit: String(limit),
      include: 'musicinfo',
      audioformat: 'mp32',
      ...params,
    });
    const res = await fetch(`https://api.jamendo.com/v3.0/tracks/?${qs}`, { signal });
    if (!res.ok) throw new Error('Song catalog unavailable');
    const data = await res.json();
    if (data.headers?.status === 'failed') throw new Error('Song catalog unavailable');
    return (data.results || []).map((raw: JamendoApiTrack) => mapJamendoTrack(raw));
  };

  if (parsed.jamendoTrackId) {
    const tracks = await fetchBatch({ id: parsed.jamendoTrackId });
    return { provider: 'jamendo', tracks, albums: [], artists: [], totalResults: tracks.length };
  }
  if (parsed.jamendoAlbumId) {
    const tracks = await fetchBatch({ album_id: parsed.jamendoAlbumId });
    return { provider: 'jamendo', tracks, albums: [], artists: [], totalResults: tracks.length };
  }

  const norm = normalizeQuery(query);
  const tagKey = Object.keys(TAG_HINTS).find((k) => norm.split(' ').includes(k));
  const calls: Promise<UnifiedTrack[]>[] = [
    fetchBatch({ search: query, order: 'relevance' }),
  ];
  if (tagKey) {
    calls.push(fetchBatch({ tags: TAG_HINTS[tagKey], boost: 'popularity_total' }));
  }

  const settled = await Promise.allSettled(calls);
  if (settled.every((s) => s.status === 'rejected')) {
    signal?.throwIfAborted();
    throw (settled[0] as PromiseRejectedResult).reason;
  }

  const map = new Map<string, UnifiedTrack>();
  for (const res of settled) {
    if (res.status === 'fulfilled') {
      for (const track of res.value) {
        if (!map.has(track.id)) map.set(track.id, track);
      }
    }
  }

  const tracks = [...map.values()];
  return {
    provider: 'jamendo',
    tracks,
    albums: [],
    artists: [],
    totalResults: tracks.length,
  };
}
