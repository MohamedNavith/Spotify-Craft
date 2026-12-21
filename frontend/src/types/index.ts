export type ProviderName =
  | 'official'
  | 'jamendo'
  | 'audius'
  | 'archive'
  | 'spotify'
  | 'youtube'
  | 'local'
  | 'upload';

export type StreamFormat = 'wav' | 'local' | 'mp3' | 'aac' | 'flac' | 'alac' | 'hls' | 'dash' | 'embed';

export type StreamingQuality =
  | 'none'
  | 'high-efficiency'
  | 'high-quality'
  | 'lossless'
  | 'hi-res-lossless';

export interface AudioStreamDetails {
  codec: 'FLAC' | 'AAC' | 'MP3' | 'ALAC' | 'WAV' | 'LOCAL';
  bitrate: string;
  sampleRate: string;
  bitDepth: string;
  channels: string;
  tier: StreamingQuality;
  tierLabel: string;
  sizeEstimateMb: number;
  isRealLossless: boolean;
  requestedLabel?: string;
  deliveredFormat?: string;
  fallbackReason?: string;
}

export interface UnifiedTrack {
  id: string; // e.g. "jamendo:12345"
  provider: ProviderName;
  providerTrackId: string;
  isrc?: string | null;
  title: string;
  artistName: string;
  artistId?: string;
  albumName?: string | null;
  albumId?: string | null;
  duration: number; // in seconds
  streamUrl?: string | null;
  streamFormat: StreamFormat;
  artworkUrl?: string | null;
  license: string;
  licenseUrl?: string | null;
  audioQuality?: string;
  explicit: boolean;
  year?: number | null;
  genres?: string[];
  audioDownloadAllowed?: boolean;
  shareUrl?: string | null;
}

export interface UnifiedPlayback {
  trackId: string;
  provider: ProviderName;
  streamUrl: string;
  streamFormat: StreamFormat;
  bitrate?: number;
  mimeType?: string;
  expiresAt?: string;
  drmProtected: boolean;
  license: string;
  requiresPremium?: boolean;
  embedId?: string;
}

export interface UnifiedArtist {
  id: string;
  provider: ProviderName;
  providerArtistId: string;
  name: string;
  artworkUrl?: string | null;
  bio?: string | null;
  genres: string[];
  website?: string | null;
  monthlyListeners?: number;
  topTracks?: UnifiedTrack[];
}

export interface UnifiedAlbum {
  id: string;
  provider: ProviderName;
  providerAlbumId: string;
  title: string;
  artistName: string;
  artistId?: string;
  coverUrl?: string | null;
  releaseDate?: string | null;
  totalTracks: number;
  tracks?: UnifiedTrack[];
}

export interface UnifiedSearchResult {
  provider: ProviderName | 'aggregated';
  tracks: UnifiedTrack[];
  albums: UnifiedAlbum[];
  artists: UnifiedArtist[];
  totalResults: number;
  resolvedQuery?: string;
}

export interface UserProfile {
  id: string;
  email: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  isPremium: boolean;
  role: string;
  watchTimeSeconds?: number;
  songsWatchedCount?: number;
  createdAt?: number;
}
