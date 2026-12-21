import { JAMENDO_PLAYABLE_MIXES } from './curatedShowcase';
import { CURATED_OFFICIAL_HITS } from './officialMusic';
import { catalogOnly, classifyTrackVariant } from './playbackSource';
import { generateDailyMixes } from './recommendations';
import { originals } from './studio';
import { getLikedTracks, getUserPlaylists, UserPlaylist } from './userPlaylists';
import { UnifiedTrack } from '../types';

export interface PlaylistSummary {
  id: string;
  title: string;
  description: string;
  tracks?: UnifiedTrack[];
  coverArt?: string;
}

const picks: [keyof typeof CURATED_OFFICIAL_HITS, string, string][] = [
  ['todayTopHits', 'Pop essentials', 'Catalog metadata · Pop essentials'],
  ['global50', 'Global pop', 'Catalog metadata · Global pop and chart favorites'],
  ['bollywoodHits', 'Hot Hits India', 'Catalog metadata · Bollywood and Hindi favorites'],
  ['chillLoFi', 'Chill Waves & Lo-Fi', 'Catalog metadata · Laid-back music for study and focus'],
];

export const curatedPlaylists: PlaylistSummary[] = picks.map(([id, title, description]) => ({
  id: 'collection-' + id,
  title,
  description,
  tracks: CURATED_OFFICIAL_HITS[id],
  coverArt: CURATED_OFFICIAL_HITS[id][0]?.artworkUrl || undefined,
}));

const rockTracks = [
  ...CURATED_OFFICIAL_HITS.global50,
  ...CURATED_OFFICIAL_HITS.todayTopHits,
].filter((track) => track.genres?.some((genre) => genre.includes('Rock') || genre === 'Indie Pop'));
export const rockAndPop: PlaylistSummary = {
  id: 'collection-rock-pop',
  title: 'Rock & Pop Legends',
  description: 'Catalog metadata · Guitar anthems and indie pop',
  tracks: rockTracks,
  coverArt: rockTracks[0]?.artworkUrl || undefined,
};

export const playableJamendoMixPlaylists: PlaylistSummary[] = JAMENDO_PLAYABLE_MIXES.map((mix) => ({
  id: mix.id,
  title: mix.title,
  description: mix.description,
  coverArt: mix.coverArt,
}));

export const playlistUrl = (id: string) => '/playlist?id=' + encodeURIComponent(id);

const SYNONYMS: Record<string, string[]> = {
  arjit: ['arijit'],
  anirud: ['anirudh'],
  rehman: ['rahman'],
  rahaman: ['rahman'],
  ilayaraja: ['ilaiyaraaja'],
  weeknd: ['weekend'],
  weekend: ['weeknd'],
  lofi: ['chill', 'beats'],
  chillout: ['chill'],
  bollywood: ['hindi', 'indian'],
  tamil: ['kollywood', 'chennai', 'indian', 'carnatic'],
  hindi: ['bollywood', 'indian', 'hindustani'],
};

export function normalizeQuery(text: string): string {
  return text
    .normalize('NFKD')
    // Strip only Latin combining diacritics so Tamil/Hindi vowel marks stay intact.
    .replace(/[\u0300-\u036f]/gu, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ')
    .trim();
}

function collapseInitials(normalized: string): string {
  // Collapse spaced single letters such as "a r rahman" -> "ar rahman".
  return normalized.replace(/\b([a-z])\s+(?=[a-z]\b)/g, '$1');
}

function editDistance(a: string, b: string, maxLimit: number): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > maxLimit) return maxLimit + 1;
  const dp = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) dp[j] = j;
  for (let i = 1; i <= m; i++) {
    let prevDiag = dp[0];
    dp[0] = i;
    let rowMin = dp[0];
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prevDiag + cost);
      prevDiag = temp;
      if (dp[j] < rowMin) rowMin = dp[j];
    }
    if (rowMin > maxLimit) return maxLimit + 1;
  }
  return dp[n];
}

// Prefix or bounded fuzzy match for one token (e.g. "arjit" -> "arijit", "lofi" -> "lo").
function tokenMatchesWord(token: string, word: string): number {
  if (!token || !word) return 0;
  if (word === token) return 3;
  if (token.length === 1) return 0;
  if (word.startsWith(token)) return 2.4;
  if (token.length >= 4 && word.includes(token)) return 1.5;

  const aliases = SYNONYMS[token];
  if (aliases?.some((alt) => word === alt || word.startsWith(alt))) return 2;

  const maxDist = token.length >= 7 ? 2 : token.length >= 4 ? 1 : 0;
  if (maxDist > 0 && editDistance(token, word, maxDist) <= maxDist) return 1.7;
  if (maxDist > 0 && word.length > token.length) {
    const sub = word.slice(0, token.length);
    if (editDistance(token, sub, 1) <= 1) return 1.3;
  }
  return 0;
}

function matchScoreText(rawQuery: string, title: string, secondary = '', extra = ''): number {
  const query = collapseInitials(normalizeQuery(rawQuery));
  if (!query) return 1;

  const normTitle = collapseInitials(normalizeQuery(title));
  const normSecondary = collapseInitials(normalizeQuery(secondary));
  const normExtra = collapseInitials(normalizeQuery(extra));

  if (normTitle === query) return 170;
  const titleWords = normTitle.split(' ').filter(Boolean);
  const secWords = normSecondary.split(' ').filter(Boolean);
  const extraWords = normExtra.split(' ').filter(Boolean);
  const allWords = [...titleWords, ...secWords, ...extraWords];
  const tokens = query.split(' ').filter((t) => t.length > 0);
  const meaningfulTokens = tokens.filter((t) => t.length >= 2 || tokens.length === 1);
  if (meaningfulTokens.length === 0) return 0;

  // Exact song + artist combined match
  const combined = `${normTitle} ${normSecondary}`.trim();
  const reverseCombined = `${normSecondary} ${normTitle}`.trim();
  if (combined === query || reverseCombined === query) return 240;

  let score = 0;
  if (normSecondary === query) score = Math.max(score, 140);
  if (normTitle.startsWith(query) && query.length >= 3) score = Math.max(score, 130);

  const titleHits = meaningfulTokens.map((t) =>
    Math.max(0, ...titleWords.map((w) => tokenMatchesWord(t, w))),
  );
  const secHits = meaningfulTokens.map((t) =>
    Math.max(0, ...secWords.map((w) => tokenMatchesWord(t, w))),
  );
  const anyHits = meaningfulTokens.map((t) =>
    Math.max(0, ...allWords.map((w) => tokenMatchesWord(t, w))),
  );

  const allMatched = anyHits.every((h) => h > 0);
  const hitCount = anyHits.filter((h) => h > 0).length;

  if (allMatched) {
    const coversTitle = titleHits.some((h) => h >= 2);
    const coversSecondary = secHits.some((h) => h >= 2);
    const sumHits = anyHits.reduce((acc, v) => acc + v, 0);
    if (coversTitle && coversSecondary) {
      score = Math.max(score, 190 + sumHits * 6);
    } else if (titleHits.every((h) => h >= 2)) {
      score = Math.max(score, 150 + sumHits * 5);
    } else if (secHits.every((h) => h >= 2)) {
      score = Math.max(score, 125 + sumHits * 5);
    } else {
      score = Math.max(score, 75 + sumHits * 4);
    }
  } else if (hitCount > 0 && meaningfulTokens.length >= 2) {
    // Allow strong multi-word partial match (e.g. searching "Tum Hi Ho Arijit Singh" or minor typo).
    const strongCount = anyHits.filter((h) => h >= 1.5).length;
    if (strongCount >= Math.ceil(meaningfulTokens.length / 2) && (titleHits.some((h) => h >= 2) || secHits.some((h) => h >= 2))) {
      score = Math.max(score, 25 + strongCount * 12);
    }
  }

  return score;
}

const VARIANT_QUERY_RE = /\b(cover|tribute|karaoke|remix|rework|mashup|sped up|slowed|nightcore|live|unplugged|concert|instrumental|acoustic)\b/i;

export function scoreSongMatch(rawQuery: string, track: UnifiedTrack): number {
  const query = normalizeQuery(rawQuery);
  if (!query) return 1;

  // Handle pasted ID/URL lookup directly
  if (rawQuery.includes(track.providerTrackId) && track.providerTrackId.length >= 4) {
    return 260;
  }

  const base = matchScoreText(
    rawQuery,
    track.title,
    track.artistName,
    [track.albumName || '', ...(track.genres || [])].join(' '),
  );
  if (base <= 0) return 0;

  let adjusted = base;
  const variant = classifyTrackVariant(track.title, track.artistName, track.albumName);
  const queryWantsVariant = VARIANT_QUERY_RE.test(rawQuery);

  if (!queryWantsVariant) {
    if (variant === 'original') adjusted += 18;
    else if (variant === 'live' || variant === 'remix') adjusted -= 55;
    else adjusted -= 70; // cover / tribute / instrumental kept distinct below originals
  } else if (variant !== 'original') {
    adjusted += 30;
  }

  if (!catalogOnly(track)) {
    adjusted += 12;
  }

  return Math.max(1, adjusted);
}

export function rankSongs(input: string, tracks: UnifiedTrack[], limit: number, localOnly = false) {
  const query = normalizeQuery(input);
  if (!query) return [];
  const unique = [...new Map(tracks.map((track) => [track.id, track])).values()];
  const scored = unique
    .map((track) => ({ track, score: scoreSongMatch(input, track) }))
    .filter((item) => (!localOnly ? item.score > 0 : item.score > 0))
    .sort((a, b) => b.score - a.score);

  // If remote provider returned tracks that didn't tokenize cleanly (e.g. script mismatch),
  // avoid returning unrelated 1-letter substring junk when exact matches exist.
  if (scored.length > 0 || localOnly) {
    return scored.slice(0, limit).map((item) => item.track);
  }
  return [];
}

export function localPlaylists(): PlaylistSummary[] {
  const liked = getLikedTracks();
  return [
    ...getUserPlaylists().map((p: UserPlaylist) => ({
      ...p,
      description: p.description || 'Your playlist',
    })),
    {
      id: 'liked',
      title: 'Liked Songs',
      description: 'Your favorites',
      tracks: liked,
      coverArt: liked[0]?.artworkUrl || undefined,
    },
    {
      id: 'night-signals',
      title: 'Night Signals',
      description: 'Playable · Wavelength Originals',
      tracks: originals,
      coverArt: originals[0]?.artworkUrl || undefined,
    },
    ...playableJamendoMixPlaylists,
    ...curatedPlaylists,
    rockAndPop,
    ...generateDailyMixes().map((mix) => ({
      id: mix.id,
      title: mix.title,
      description: 'Catalog metadata · ' + mix.description,
      tracks: [...new Map(mix.tracks.map((t) => [t.id, t])).values()],
      coverArt: mix.tracks[0]?.artworkUrl || undefined,
    })),
  ];
}

export function localTracks(input: string, limit: number) {
  if (!input.trim()) return [];
  return rankSongs(
    input,
    localPlaylists().flatMap((list) => list.tracks || []),
    limit,
    true,
  );
}

export function findPlaylists(input: string) {
  const query = normalizeQuery(input);
  if (!query) return [];
  return localPlaylists()
    .map((playlist) => ({
      playlist,
      score: matchScoreText(
        input,
        playlist.title,
        playlist.description,
        (playlist.tracks || []).map((t) => t.artistName + ' ' + t.title).join(' '),
      ),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.playlist);
}

async function jamendo<T>(
  method: string,
  params: Record<string, string>,
  signal: AbortSignal,
): Promise<T[]> {
  if (!process.env.NEXT_PUBLIC_JAMENDO_CLIENT_ID) return [];
  const query = new URLSearchParams({
    client_id: process.env.NEXT_PUBLIC_JAMENDO_CLIENT_ID!,
    format: 'json',
    ...params,
  });
  const response = await fetch('https://api.jamendo.com/v3.0/' + method + '/?' + query, { signal });
  if (!response.ok) throw new Error('Playlist catalog unavailable');
  const data = await response.json();
  if (data.headers?.status !== 'success') throw new Error('Playlist catalog unavailable');
  return data.results;
}

interface RemoteList {
  id: string;
  name: string;
}
export interface JamendoApiTrack {
  id: string;
  name: string;
  artist_name: string;
  artist_id?: string;
  album_name?: string;
  album_id?: string;
  duration: number | string;
  image: string;
  album_image?: string;
  audio: string;
  license_ccurl: string;
  audiodownload_allowed: boolean;
  releasedate?: string;
  musicinfo?: { tags?: { genres?: string[] } };
}

export function mapJamendoTrack(t: JamendoApiTrack): UnifiedTrack {
  return {
    id: 'jamendo:' + t.id,
    provider: 'jamendo',
    providerTrackId: String(t.id),
    title: t.name,
    artistName: t.artist_name,
    artistId: t.artist_id ? 'jamendo:' + t.artist_id : undefined,
    albumName: t.album_name || null,
    albumId: t.album_id ? 'jamendo:' + t.album_id : null,
    duration: Number(t.duration) || 0,
    artworkUrl: t.image || t.album_image || null,
    streamUrl: t.audio,
    streamFormat: 'mp3',
    license: t.license_ccurl || 'Creative Commons',
    licenseUrl: t.license_ccurl || null,
    explicit: false,
    year: t.releasedate ? new Date(t.releasedate).getFullYear() : null,
    genres: t.musicinfo?.tags?.genres || [],
    audioDownloadAllowed: t.audiodownload_allowed === true,
    shareUrl: `https://www.jamendo.com/track/${t.id}`,
  };
}

export async function searchPublicPlaylists(
  query: string,
  signal: AbortSignal,
): Promise<PlaylistSummary[]> {
  const lists = await jamendo<RemoteList>('playlists', { namesearch: query, limit: '8' }, signal);
  return lists.map((p) => ({
    id: 'jamendo-list-' + p.id,
    title: p.name,
    description: 'Jamendo playlist',
  }));
}

export async function fetchJamendoMixTracks(
  tag: string,
  limit = 16,
  signal?: AbortSignal,
): Promise<UnifiedTrack[]> {
  const abort = signal || new AbortController().signal;
  const rows = await jamendo<JamendoApiTrack>(
    'tracks',
    {
      tags: tag,
      boost: 'popularity_total',
      limit: String(limit),
      include: 'musicinfo',
      audioformat: 'mp32',
    },
    abort,
  );
  return rows.filter((t) => typeof t.audio === 'string' && t.audio.startsWith('https://')).map(mapJamendoTrack);
}

export async function loadPublicPlaylist(
  id: string,
  signal: AbortSignal,
): Promise<PlaylistSummary | undefined> {
  if (id.startsWith('jamendo-mix-')) {
    const def = JAMENDO_PLAYABLE_MIXES.find((m) => m.id === id);
    const tag = def?.tag || id.replace(/^jamendo-mix-/, '');
    const tracks = await fetchJamendoMixTracks(tag, 30, signal);
    return {
      id,
      title: def?.title || `${tag.toUpperCase()} Mix`,
      description: def?.description || 'Playable · Jamendo Creative Commons mix',
      tracks,
      coverArt: tracks[0]?.artworkUrl || def?.coverArt,
    };
  }

  const rawListId = id.replace(/^jamendo-list-/, '');
  const [info] = await jamendo<RemoteList>('playlists', { id: rawListId }, signal);
  if (!info) return undefined;
  const tracks = new Map<string, UnifiedTrack>();
  for (let offset = 0; ; offset += 200) {
    const [page] = await jamendo<{ tracks: JamendoApiTrack[] }>(
      'playlists/tracks',
      {
        id: rawListId,
        offset: String(offset),
        limit: '200',
        track_type: 'single albumtrack',
        order: 'track_position',
        audioformat: 'mp32',
      },
      signal,
    );
    const batch = page?.tracks || [];
    const previous = tracks.size;
    for (const t of batch) tracks.set(t.id, mapJamendoTrack(t));
    if (batch.length < 200 || tracks.size === previous) break;
  }
  return {
    id: 'jamendo-list-' + rawListId,
    title: info.name,
    description: 'Playable · Jamendo playlist',
    tracks: [...tracks.values()],
  };
}
