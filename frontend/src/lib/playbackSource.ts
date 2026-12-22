import type { AudioStreamDetails, StreamingQuality, UnifiedTrack } from '../types';
import { getPlayback, lookupAppleTracks } from './api';
import { applePreviewUrl, isAppleTrack } from './officialMusic';
import { originals } from './studio';

export type TrackAvailability = 'full' | 'preview' | 'lookup' | 'official-link' | 'discovery';
export type TrackVariant = 'original' | 'cover' | 'remix' | 'live' | 'instrumental';

export function jamendoFormat(quality: StreamingQuality) {
  if (quality === 'high-efficiency') return 'mp31';
  if (quality === 'lossless' || quality === 'hi-res-lossless') return 'flac';
  return 'mp32';
}

export function isFlacUrl(url?: string | null): boolean {
  if (!url) return false;
  return /[?&]format=flac(?:&|$)/i.test(url) || /\.flac(?:[?#]|$)/i.test(url);
}

export function safeExternalUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}

export function applePreviewLink(track: UnifiedTrack | null) {
  if (!track || !isAppleTrack(track) || !applePreviewUrl(track.streamUrl)) return null;
  return safeExternalUrl(track.shareUrl || track.licenseUrl) || 'https://music.apple.com/song/' + track.providerTrackId;
}

export function canRequestApplePlayback(track: UnifiedTrack) {
  return Boolean(process.env.NEXT_PUBLIC_API_URL) && isAppleTrack(track) && !track.streamUrl?.startsWith('blob:');
}

export async function requestApplePlayback(track: UnifiedTrack, quality: StreamingQuality, signal: AbortSignal) {
  if (!canRequestApplePlayback(track)) return null;
  const source = await getPlayback(track.id, AbortSignal.any([signal, AbortSignal.timeout(3500)]), quality);
  signal.throwIfAborted();
  if (source.trackId !== track.id || source.provider !== track.provider || source.drmProtected !== false ||
      source.requiresPremium || source.streamFormat === 'embed' || applePreviewUrl(source.streamUrl)) return null;
  if (source.expiresAt && !(Date.parse(source.expiresAt) > Date.now())) return null;
  const url = new URL(source.streamUrl);
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  return source;
}

export function catalogOnly(track: UnifiedTrack) {
  if (track.streamUrl?.startsWith('blob:')) return false;
  if (track.provider === 'official') return !directSource(track) && !canRequestApplePlayback(track);
  if (track.provider === 'spotify' && !directSource(track)) return true;
  return false;
}

export function isPlayableTrack(track: UnifiedTrack): boolean {
  if (catalogOnly(track)) return false;
  if (directSource(track) || canRequestApplePlayback(track)) return true;
  if (track.provider === 'jamendo') return Boolean(process.env.NEXT_PUBLIC_JAMENDO_CLIENT_ID);
  return false;
}

export function getTrackAvailability(track: UnifiedTrack): {
  kind: TrackAvailability;
  label: string;
  externalUrl: string | null;
} {
  if (isAppleTrack(track) && !track.streamUrl?.startsWith('blob:')) {
    const preview = applePreviewLink(track);
    if (preview) return { kind: 'preview', label: 'Apple preview', externalUrl: preview };
    if (canRequestApplePlayback(track)) {
      const externalUrl = safeExternalUrl(track.shareUrl || track.licenseUrl) ||
        'https://music.apple.com/song/' + track.providerTrackId;
      return { kind: 'lookup', label: 'Check availability', externalUrl };
    }
  }
  if (!catalogOnly(track)) {
    return {
      kind: 'full',
      label: track.provider === 'upload' || track.provider === 'local' ? 'Playable · Local/Original' : 'Full playback',
      externalUrl: safeExternalUrl(track.shareUrl || track.licenseUrl),
    };
  }
  const externalUrl = safeExternalUrl(track.shareUrl || track.licenseUrl);
  if (externalUrl) {
    return {
      kind: 'official-link',
      label: 'Official link',
      externalUrl,
    };
  }
  return {
    kind: 'discovery',
    label: 'Discovery only',
    externalUrl: null,
  };
}

export function classifyTrackVariant(
  title: string,
  artistName = '',
  albumName?: string | null,
): TrackVariant {
  const hay = `${title} ${albumName || ''} ${artistName}`.toLowerCase();
  if (/\b(karaoke|tribute|in the style of|made famous by|originally performed by|cover(?: version)?|piano version|lullaby version|8-?bit)\b/i.test(hay)) {
    return 'cover';
  }
  if (/\b(remix|rework|bootleg|mashup|sped up|slowed|nightcore|flip|club edit|radio edit|vip mix)\b/i.test(hay)) {
    return 'remix';
  }
  if (/\b(live at|live from|live in|live session|unplugged|concert)\b|\((live|acoustic live)\)|\[(live)\]/i.test(hay)) {
    return 'live';
  }
  if (/\b(instrumental|backing track)\b/i.test(hay)) {
    return 'instrumental';
  }
  return 'original';
}

export function trackVariantBadge(variant: TrackVariant): string | null {
  if (variant === 'cover') return 'Cover / Tribute';
  if (variant === 'remix') return 'Remix / Edit';
  if (variant === 'live') return 'Live';
  if (variant === 'instrumental') return 'Instrumental';
  return null;
}

export function requestedQualityLabel(quality: StreamingQuality): string {
  if (quality === 'lossless' || quality === 'hi-res-lossless') return 'Lossless (FLAC)';
  if (quality === 'high-efficiency') return 'High Efficiency';
  if (quality === 'high-quality') return 'High Quality';
  return 'Automatic';
}

export function describeStreamQuality(
  track: UnifiedTrack,
  requested: StreamingQuality,
  resolvedUrl?: string | null,
  fallbackReason?: string,
): AudioStreamDetails {
  const src = resolvedUrl || track.streamUrl || '';
  const requestedLabel = requestedQualityLabel(requested);

  if (src.startsWith('blob:') || track.provider === 'upload' || track.provider === 'local') {
    const isFlac = track.streamFormat === 'flac' || /\.flac/i.test(src);
    const isWav = track.streamFormat === 'wav' || /\.wav/i.test(src);
    const codec = isFlac ? 'FLAC' : isWav ? 'WAV' : track.streamFormat === 'aac' ? 'AAC' : track.streamFormat === 'mp3' ? 'MP3' : 'LOCAL';
    const label = track.provider === 'local' ? 'Wavelength Studio · MP3' : `${codec} · Local original`;
    return {
      codec,
      bitrate: track.audioQuality || 'Original file',
      sampleRate: 'Device output',
      bitDepth: isFlac || isWav ? 'Lossless PCM/FLAC' : 'Standard',
      channels: 'Stereo',
      tier: isFlac || isWav ? 'lossless' : 'high-quality',
      tierLabel: label,
      sizeEstimateMb: 0,
      isRealLossless: isFlac || isWav,
      requestedLabel,
      deliveredFormat: label,
    };
  }

  if (isAppleTrack(track)) {
    const preview = Boolean(applePreviewUrl(track.streamUrl));
    const label = preview ? 'Apple preview' : 'Provider stream';
    return {
      codec: preview ? 'AAC' : track.streamFormat === 'mp3' ? 'MP3' : track.streamFormat === 'flac' ? 'FLAC'
        : track.streamFormat === 'wav' ? 'WAV' : track.streamFormat === 'alac' ? 'ALAC' : 'AAC',
      bitrate: 'Provider managed',
      sampleRate: 'Unknown',
      bitDepth: 'Unknown',
      channels: 'Unknown',
      tier: 'none',
      tierLabel: label,
      sizeEstimateMb: 0,
      isRealLossless: false,
      requestedLabel,
      deliveredFormat: label,
      fallbackReason,
    };
  }

  if (isFlacUrl(src)) {
    return {
      codec: 'FLAC',
      bitrate: 'Variable lossless',
      sampleRate: 'Provider FLAC',
      bitDepth: 'Lossless',
      channels: 'Stereo',
      tier: 'lossless',
      tierLabel: 'FLAC · Lossless',
      sizeEstimateMb: 30,
      isRealLossless: true,
      requestedLabel,
      deliveredFormat: 'FLAC (Lossless)',
      fallbackReason,
    };
  }

  if (/[?&]format=mp31(?:&|$)/i.test(src)) {
    return {
      codec: 'MP3',
      bitrate: '~96 kbps',
      sampleRate: '44.1 kHz',
      bitDepth: 'Lossy',
      channels: 'Stereo',
      tier: 'high-efficiency',
      tierLabel: 'MP3 · High Efficiency',
      sizeEstimateMb: 2,
      isRealLossless: false,
      requestedLabel,
      deliveredFormat: 'MP3 (High Efficiency)',
      fallbackReason,
    };
  }

  return {
    codec: 'MP3',
    bitrate: 'Provider MP3 (320 / VBR)',
    sampleRate: '44.1 kHz',
    bitDepth: 'Lossy',
    channels: 'Stereo',
    tier: 'high-quality',
    tierLabel: 'MP3 · High Quality',
    sizeEstimateMb: 7,
    isRealLossless: false,
    requestedLabel,
    deliveredFormat: 'MP3 (High Quality)',
    fallbackReason:
      fallbackReason ||
      (requested === 'lossless' || requested === 'hi-res-lossless'
        ? 'FLAC unavailable for this recording — delivered MP3 High Quality.'
        : undefined),
  };
}

export function directSource(track: UnifiedTrack) {
  const original = originals.find((item) => item.id === track.id);
  if (original) return new URL(original.streamUrl!, location.origin).href;
  const url = track.streamUrl;
  if (!url) return null;
  if (url.startsWith('blob:')) return url;
  if (isAppleTrack(track)) return applePreviewUrl(url);
  if (['local', 'upload', 'jamendo'].includes(track.provider)) {
    let parsed: URL;
    try {
      parsed = new URL(url, location.href);
    } catch {
      return null;
    }
    if (parsed.origin === location.origin || parsed.protocol === 'https:') return parsed.href;
  }
  return null;
}

// Resolve by provider ID only. Never substitute another recording or use a
// promotional clip as a full track. The operator must authorize the catalog.
export async function refreshSource(track: UnifiedTrack, quality: StreamingQuality, signal: AbortSignal) {
  if (isAppleTrack(track) && applePreviewUrl(track.streamUrl)) {
    const [fresh] = await lookupAppleTracks([track.providerTrackId], signal);
    signal.throwIfAborted();
    return fresh?.streamUrl || null;
  }
  const client = process.env.NEXT_PUBLIC_JAMENDO_CLIENT_ID;
  if (track.provider === 'jamendo' && client) {
    const params = new URLSearchParams({
      client_id: client,
      id: track.providerTrackId,
      audioformat: jamendoFormat(quality),
    });
    try {
      const response = await fetch('https://api.jamendo.com/v3.0/tracks/?' + params, { signal });
      if (response.ok) {
        const item = (await response.json()).results?.[0];
        if (String(item?.id) === track.providerTrackId && item?.audio?.startsWith('https://')) {
          return item.audio as string;
        }
      }
    } catch {
      signal.throwIfAborted();
      // A configured backend can still resolve this same track.
    }
  }
  signal.throwIfAborted();
  if (process.env.NEXT_PUBLIC_API_URL && !['local', 'upload', 'official'].includes(track.provider)) {
    const source = await getPlayback(track.id, signal, quality);
    if (
      source.trackId === track.id &&
      !source.drmProtected &&
      !source.requiresPremium &&
      source.streamFormat !== 'embed' &&
      source.streamUrl?.startsWith('https://')
    )
      return source.streamUrl;
  }
  return null;
}
