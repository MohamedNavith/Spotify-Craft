import type { UnifiedTrack } from '../types';
const base = process.env.NEXT_PUBLIC_BASE_PATH || '';

export const originals: UnifiedTrack[] = ['Afterglow', 'Glass Harbour', 'Slow Orbit'].map((title, i) => ({
  id: 'local:studio-' + i,
  provider: 'local',
  providerTrackId: 'studio-' + i,
  title,
  albumName: 'Night Signals',
  artistName: 'Wavelength',
  duration: [40, 34, 48][i],
  artworkUrl: base + '/studio/' + i + '.webp',
  streamUrl: base + '/studio/' + i + '.mp3',
  streamFormat: 'mp3',
  license: 'Wavelength original',
  audioDownloadAllowed: true,
  explicit: false,
}));
