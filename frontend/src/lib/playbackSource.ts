import type { StreamingQuality, UnifiedTrack } from '../types';
import { getPlayback } from './api';
import { originals } from './studio';

export function jamendoFormat(quality: StreamingQuality) {
  if (quality === 'high-efficiency') return 'mp31';
  if (quality === 'lossless' || quality === 'hi-res-lossless') return 'flac';
  return 'mp32';
}

export function catalogOnly(track: UnifiedTrack) {
  return (
    track.provider === 'official' && !process.env.NEXT_PUBLIC_API_URL && !track.streamUrl?.startsWith('blob:')
  );
}

export function directSource(track: UnifiedTrack) {
  const original = originals.find((item) => item.id === track.id);
  if (original) return new URL(original.streamUrl!, location.origin).href;
  const url = track.streamUrl;
  if (!url) return null;
  if (url.startsWith('blob:')) return url;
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
  if (process.env.NEXT_PUBLIC_API_URL && !['local', 'upload'].includes(track.provider)) {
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
