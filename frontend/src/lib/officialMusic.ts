import { UnifiedTrack } from '../types';

export function isAppleTrack(track: UnifiedTrack): boolean {
  return track.provider === 'official' && /^\d+$/.test(track.providerTrackId)
    && track.id === 'official:' + track.providerTrackId;
}

export function applePreviewUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    return /^(audio(-ssl)?\.itunes\.apple\.com|([a-z0-9-]+\.)+mzstatic\.com)$/.test(url.hostname)
      ? url.href : null;
  } catch {
    return null;
  }
}

export function formatRetinaArtwork(url?: string): string {
  if (!url) return 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600';
  return url.replace('100x100bb', '600x600bb').replace('60x60bb', '600x600bb');
}

/**
 * Searches the official global music catalog directly from the browser
 * with zero localhost dependency. Real studio songs, real artists.
 */
export async function searchOfficialMusic(
  query: string,
  limit = 20,
  signal?: AbortSignal,
): Promise<UnifiedTrack[]> {
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(
        query,
      )}&entity=song&limit=${limit}`, {signal},
    );

    if (!res.ok) throw new Error('Official music query failed');
    const data = await res.json();

    const tracks: UnifiedTrack[] = (data.results || []).map((raw: any) => ({
      id: `official:${raw.trackId || raw.collectionId || Math.random()}`,
      provider: 'official',
      providerTrackId: String(raw.trackId),
      isrc: null,
      title: raw.trackName || raw.collectionName || 'Unknown Title',
      artistName: raw.artistName || 'Unknown Artist',
      artistId: `official:artist:${raw.artistId}`,
      albumName: raw.collectionName || raw.trackName,
      albumId: `official:album:${raw.collectionId}`,
      duration: raw.trackTimeMillis ? Math.round(raw.trackTimeMillis / 1000) : 180,
      streamUrl: applePreviewUrl(raw.previewUrl),
      streamFormat: 'aac',
      artworkUrl: formatRetinaArtwork(raw.artworkUrl100),
      license: 'Apple Music catalog',
      licenseUrl: raw.trackViewUrl || 'https://music.apple.com',

      explicit: raw.trackExplicitness === 'explicit',
      year: raw.releaseDate ? new Date(raw.releaseDate).getFullYear() : 2024,
      genres: raw.primaryGenreName ? [raw.primaryGenreName] : ['Pop'],
      audioDownloadAllowed: false,
      shareUrl: raw.trackViewUrl,
    }));

    return tracks;
  } catch (err) {
    if (!signal?.aborted) console.warn('Catalog search unavailable');
    return [];
  }
}

/**
 * Curated metadata. Fetch current preview URLs by Apple ID when a playlist opens.
 */
export const CURATED_OFFICIAL_HITS: {
  todayTopHits: UnifiedTrack[];
  bollywoodHits: UnifiedTrack[];
  global50: UnifiedTrack[];
  chillLoFi: UnifiedTrack[];
} = {
  todayTopHits: [
    {
      id: 'official:1762744214',
      provider: 'official',
      providerTrackId: '1762744214',
      title: 'Die With A Smile',
      artistName: 'Lady Gaga & Bruno Mars',
      albumName: 'Die With A Smile - Single',
      duration: 251,
      streamUrl: null,
      streamFormat: 'aac',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/11/ae/f2/11aef294-f57c-bab9-c9fc-529162984e62/24UMGIM85348.rgb.jpg/600x600bb.jpg',
      license: 'Interscope / Atlantic Records',

      explicit: false,
      year: 2024,
      genres: ['Pop', 'R&B'],
    },
    {
      id: 'official:1740927708',
      provider: 'official',
      providerTrackId: '1740927708',
      title: 'BIRDS OF A FEATHER',
      artistName: 'Billie Eilish',
      albumName: 'HIT ME HARD AND SOFT',
      duration: 196,
      streamUrl: null,
      streamFormat: 'aac',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/92/9f/69/929f69f1-9977-3a44-d674-11f70c852d1b/24UMGIM36186.rgb.jpg/600x600bb.jpg',
      license: 'Darkroom / Interscope Records',

      explicit: false,
      year: 2024,
      genres: ['Alternative', 'Pop'],
    },
    {
      id: 'official:1750247657',
      provider: 'official',
      providerTrackId: '1750247657',
      title: 'Taste',
      artistName: 'Sabrina Carpenter',
      albumName: 'Short n’ Sweet',
      duration: 157,
      streamUrl: null,
      streamFormat: 'aac',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/f6/15/d0/f615d0ab-e0c4-575d-907e-1cc084642357/24UMGIM61704.rgb.jpg/600x600bb.jpg',
      license: 'Island Records',

      explicit: true,
      year: 2024,
      genres: ['Pop'],
    },
    {
      id: 'official:1499378108',
      provider: 'official',
      providerTrackId: '1499378108',
      title: 'Blinding Lights',
      artistName: 'The Weeknd',
      albumName: 'After Hours',
      duration: 200,
      streamUrl: null,
      streamFormat: 'aac',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/61/e7/3f/61e73f94-018d-5f50-50ec-8521952bc72e/20UM1IM11629.rgb.jpg/600x600bb.jpg',
      license: 'XO / Republic Records',

      explicit: false,
      year: 2020,
      genres: ['Synth-Pop', 'R&B'],
    },
    {
      id: 'official:1468058456',
      provider: 'official',
      providerTrackId: '1468058456',
      title: 'Cruel Summer',
      artistName: 'Taylor Swift',
      albumName: 'Lover',
      duration: 178,
      streamUrl: null,
      streamFormat: 'aac',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/49/3d/ab/493dab54-f920-9043-6181-80993b8116c9/19UMGIM53909.rgb.jpg/600x600bb.jpg',
      license: 'Republic Records',

      explicit: false,
      year: 2019,
      genres: ['Pop'],
    },
    {
      id: 'official:1193701401',
      provider: 'official',
      providerTrackId: '1193701401',
      title: 'Shape of You',
      artistName: 'Ed Sheeran',
      albumName: '÷ (Divide)',
      duration: 233,
      streamUrl: null,
      streamFormat: 'aac',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/15/e6/e8/15e6e8a4-4190-6a8b-86c3-ab4a51b88288/190295851286.jpg/600x600bb.jpg',
      license: 'Asylum Records UK',

      explicit: false,
      year: 2017,
      genres: ['Pop'],
    },
    {
      id: 'official:1440854488',
      provider: 'official',
      providerTrackId: '1440854488',
      title: 'Believer',
      artistName: 'Imagine Dragons',
      albumName: 'Evolve',
      duration: 204,
      streamUrl: null,
      streamFormat: 'aac',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/11/7a/b8/117ab805-6811-8929-18b9-0fad7baf0c25/17UMGIM98210.rgb.jpg/600x600bb.jpg',
      license: 'KIDinaKORNER / Interscope Records',

      explicit: false,
      year: 2017,
      genres: ['Alternative Rock'],
    },
  ],

  bollywoodHits: [
    {
      id: 'official:1634798725',
      provider: 'official',
      providerTrackId: '1634798725',
      title: 'Kesariya',
      artistName: 'Pritam, Arijit Singh & Amitabh Bhattacharya',
      albumName: 'Brahmastra (Original Motion Picture Soundtrack)',
      duration: 268,
      streamUrl: null,
      streamFormat: 'aac',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/9f/13/ca/9f13ca3b-e533-03e0-f19a-f0aaa774581d/196589311191.jpg/600x600bb.jpg',
      license: 'Sony Music Entertainment India Pvt. Ltd.',

      explicit: false,
      year: 2022,
      genres: ['Bollywood', 'Romantic'],
    },
    {
      id: 'official:1756543210',
      provider: 'official',
      providerTrackId: '1756543210',
      title: 'Tauba Tauba',
      artistName: 'Karan Aujla',
      albumName: 'Bad Newz',
      duration: 207,
      streamUrl: null,
      streamFormat: 'aac',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/79/d2/01/79d201d2-e54d-5604-81fb-313f30db7219/198588533581.jpg/600x600bb.jpg',
      license: 'Saregama India Ltd.',

      explicit: false,
      year: 2024,
      genres: ['Punjabi Pop', 'Dance'],
    },
    {
      id: 'official:1697204561',
      provider: 'official',
      providerTrackId: '1697204561',
      title: 'Hukum - Thalaivar Alappara',
      artistName: 'Anirudh Ravichander & Super Subu',
      albumName: 'Jailer (Original Motion Picture Soundtrack)',
      duration: 207,
      streamUrl: null,
      streamFormat: 'aac',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/2c/df/14/2cdf140e-6d11-a98d-bfbf-bc5e30c3c4a1/197189528187.jpg/600x600bb.jpg',
      license: 'Sun Pictures / Sony Music',

      explicit: false,
      year: 2023,
      genres: ['Tamil', 'Mass Anthem'],
    },
    {
      id: 'official:1652758914',
      provider: 'official',
      providerTrackId: '1652758914',
      title: 'Apna Bana Le',
      artistName: 'Arijit Singh & Sachin-Jigar',
      albumName: 'Bhediya (Original Soundtrack)',
      duration: 261,
      streamUrl: null,
      streamFormat: 'aac',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/2e/0b/c0/2e0bc070-112f-a827-6ad8-6bc64f7caaff/840214460180.png/600x600bb.jpg',
      license: 'Zee Music Company',

      explicit: false,
      year: 2022,
      genres: ['Bollywood', 'Romantic'],
    },
    {
      id: 'official:1440838848',
      provider: 'official',
      providerTrackId: '1440838848',
      title: 'Tum Hi Ho',
      artistName: 'Mithoon & Arijit Singh',
      albumName: 'Aashiqui 2',
      duration: 262,
      streamUrl: null,
      streamFormat: 'aac',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/bb/23/ee/bb23eeed-0c35-4f1d-2b11-485622777ae4/8902894353007_cover.jpg/600x600bb.jpg',
      license: 'T-Series',

      explicit: false,
      year: 2013,
      genres: ['Bollywood', 'Soul'],
    },
  ],

  global50: [
    {
      id: 'official:1744825678',
      provider: 'official',
      providerTrackId: '1744825678',
      title: 'Not Like Us',
      artistName: 'Kendrick Lamar',
      albumName: 'Not Like Us - Single',
      duration: 274,
      streamUrl: null,
      streamFormat: 'aac',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/31/3a/3f/313a3fbc-bb8f-80c7-b5a2-e226869a38cd/24UMGIM51924.rgb.jpg/600x600bb.jpg',
      license: 'pgLang / Interscope Records',

      explicit: true,
      year: 2024,
      genres: ['Hip-Hop/Rap'],
    },
    {
      id: 'official:1615585008',
      provider: 'official',
      providerTrackId: '1615585008',
      title: 'As It Was',
      artistName: 'Harry Styles',
      albumName: "Harry's House",
      duration: 167,
      streamUrl: null,
      streamFormat: 'aac',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/2a/19/fb/2a19fb85-2f70-9e44-f2a9-82abe679b88e/886449990061.jpg/600x600bb.jpg',
      license: 'Columbia Records',

      explicit: false,
      year: 2022,
      genres: ['Pop', 'Indie Pop'],
    },
    {
      id: 'official:1440857781',
      provider: 'official',
      providerTrackId: '1440857781',
      title: 'Viva La Vida',
      artistName: 'Coldplay',
      albumName: 'Viva La Vida or Death and All His Friends',
      duration: 242,
      streamUrl: null,
      streamFormat: 'aac',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/52/aa/85/52aa851f-15b7-6322-f91f-df84b15b7b19/190295978044.jpg/600x600bb.jpg',
      license: 'Parlophone Records UK',

      explicit: false,
      year: 2008,
      genres: ['Alternative Rock'],
    },
    {
      id: 'official:1497275460',
      provider: 'official',
      providerTrackId: '1497275460',
      title: 'Levitating',
      artistName: 'Dua Lipa',
      albumName: 'Future Nostalgia',
      duration: 203,
      streamUrl: null,
      streamFormat: 'aac',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/6c/11/d6/6c11d681-aa3a-d59e-4c2e-f77e181026ab/190295092665.jpg/600x600bb.jpg',
      license: 'Warner Records UK',

      explicit: false,
      year: 2020,
      genres: ['Nu-Disco', 'Pop'],
    },
  ],

  chillLoFi: [
    {
      id: 'official:1509172458',
      provider: 'official',
      providerTrackId: '1509172458',
      title: 'Snowman',
      artistName: 'WYS',
      albumName: '1 Am. Study Session',
      duration: 174,
      streamUrl: null,
      streamFormat: 'aac',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/09/42/7c/09427c6d-462f-a256-58af-f710743d4684/859735893612.jpg/600x600bb.jpg',
      license: 'Lofi Records / ChilledCow',

      explicit: false,
      year: 2020,
      genres: ['Lo-Fi Beats', 'Chillhop'],
    },
    {
      id: 'official:1493012948',
      provider: 'official',
      providerTrackId: '1493012948',
      title: 'Controlla',
      artistName: 'Idealism',
      albumName: 'Rainy Thoughts',
      duration: 144,
      streamUrl: null,
      streamFormat: 'aac',
      artworkUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/b8/b5/26/b8b526e2-956e-bb51-dd2a-f24961a34820/artwork.jpg/600x600bb.jpg',
      license: 'Lofi Records',

      explicit: false,
      year: 2019,
      genres: ['Lo-Fi Beats'],
    },
  ],
};
