import { artistPortrait } from './artistPortrait';
import { originals } from './studio';

export interface CuratedArtistItem {
  name: string;
  listeners: string;
  image: string;
  query: string;
  playable: boolean;
}

export interface CuratedAlbumItem {
  title: string;
  artist: string;
  year: string;
  coverArt: string;
  query: string;
}

export interface JamendoMixDefinition {
  id: string;
  tag: string;
  title: string;
  description: string;
  coverArt: string;
}

const base = process.env.NEXT_PUBLIC_BASE_PATH || '';

export const JAMENDO_PLAYABLE_MIXES: JamendoMixDefinition[] = [
  {
    id: 'jamendo-mix-lofi',
    tag: 'lofi',
    title: 'Lo-Fi Beats',
    description: 'Playable · Jamendo Creative Commons lo-fi & study beats',
    coverArt: originals[0]?.artworkUrl || `${base}/studio/0.webp`,
  },
  {
    id: 'jamendo-mix-chillout',
    tag: 'chillout',
    title: 'Chillout Waves',
    description: 'Playable · Jamendo Creative Commons downtempo & ambient',
    coverArt: originals[1]?.artworkUrl || `${base}/studio/1.webp`,
  },
  {
    id: 'jamendo-mix-electronic',
    tag: 'electronic',
    title: 'Electronic Pulse',
    description: 'Playable · Jamendo Creative Commons synth & electronic',
    coverArt: originals[2]?.artworkUrl || `${base}/studio/2.webp`,
  },
  {
    id: 'jamendo-mix-indian',
    tag: 'indian',
    title: 'Indian & Fusion',
    description: 'Playable · Jamendo Creative Commons fusion & classical',
    coverArt: originals[0]?.artworkUrl || `${base}/studio/0.webp`,
  },
  {
    id: 'jamendo-mix-pop',
    tag: 'pop',
    title: 'Indie Pop',
    description: 'Playable · Jamendo Creative Commons pop & vocal tracks',
    coverArt: originals[1]?.artworkUrl || `${base}/studio/1.webp`,
  },
  {
    id: 'jamendo-mix-rock',
    tag: 'rock',
    title: 'Indie Rock',
    description: 'Playable · Jamendo Creative Commons alternative & guitar',
    coverArt: originals[2]?.artworkUrl || `${base}/studio/2.webp`,
  },
];

export const FEATURED_PLAYABLE_ARTISTS: CuratedArtistItem[] = [
  {
    name: 'Joystock',
    listeners: 'Playable · Jamendo Creative Commons',
    image: originals[0]?.artworkUrl || `${base}/studio/0.webp`,
    query: 'Joystock',
    playable: true,
  },
  {
    name: 'Tryad',
    listeners: 'Playable · Jamendo Creative Commons',
    image: originals[1]?.artworkUrl || `${base}/studio/1.webp`,
    query: 'Tryad',
    playable: true,
  },
  {
    name: 'Modern Pitch',
    listeners: 'Playable · Jamendo Creative Commons',
    image: originals[2]?.artworkUrl || `${base}/studio/2.webp`,
    query: 'Modern Pitch',
    playable: true,
  },
];

export const DISCOVERY_ARTISTS: CuratedArtistItem[] = [
  {
    name: 'Anirudh Ravichander',
    listeners: '28.4M listeners · Search & official links',
    image: artistPortrait('anirudh-ravichander'),
    query: 'Anirudh Ravichander',
    playable: false,
  },
  {
    name: 'A.R. Rahman',
    listeners: '32.1M listeners · Search & official links',
    image: artistPortrait('a-r-rahman'),
    query: 'A.R. Rahman',
    playable: false,
  },
  {
    name: 'Arijit Singh',
    listeners: '44.8M listeners · Search & official links',
    image: artistPortrait('arijit-singh'),
    query: 'Arijit Singh',
    playable: false,
  },
  {
    name: 'Taylor Swift',
    listeners: '104.2M listeners · Search & official links',
    image: artistPortrait('taylor-swift'),
    query: 'Taylor Swift',
    playable: false,
  },
  {
    name: 'Billie Eilish',
    listeners: '98.5M listeners · Search & official links',
    image: artistPortrait('billie-eilish'),
    query: 'Billie Eilish',
    playable: false,
  },
  {
    name: 'Bruno Mars',
    listeners: '110.3M listeners · Search & official links',
    image: artistPortrait('bruno-mars'),
    query: 'Bruno Mars',
    playable: false,
  },
  {
    name: 'Sabrina Carpenter',
    listeners: '86.7M listeners · Search & official links',
    image: artistPortrait('sabrina-carpenter'),
    query: 'Sabrina Carpenter',
    playable: false,
  },
  {
    name: 'The Weeknd',
    listeners: '118.0M listeners · Search & official links',
    image: artistPortrait('the-weeknd'),
    query: 'The Weeknd',
    playable: false,
  },
  {
    name: 'Diljit Dosanjh',
    listeners: '24.9M listeners · Search & official links',
    image: artistPortrait('diljit-dosanjh'),
    query: 'Diljit Dosanjh',
    playable: false,
  },
  {
    name: 'Karan Aujla',
    listeners: '18.2M listeners · Search & official links',
    image: artistPortrait('karan-aujla'),
    query: 'Karan Aujla',
    playable: false,
  },
];

export const DISCOVERY_ALBUMS: CuratedAlbumItem[] = [
  {
    title: 'Aashiqui 2',
    artist: 'Mithoon, Ankit Tiwari',
    year: '2013',
    coverArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/bf/fb/11/bffb111e-b834-c360-1e5b-b98a0033faea/8902894358899.jpg/600x600bb.jpg',
    query: 'Aashiqui 2 Tum Hi Ho',
  },
  {
    title: "1989 (Taylor's Version)",
    artist: 'Taylor Swift',
    year: '2023',
    coverArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/a0/dd/fd/a0ddfd72-ee9e-f046-6466-a5dbefc696fa/26UM1IM21436.rgb.jpg/600x600bb.jpg',
    query: 'Taylor Swift 1989',
  },
  {
    title: "Short n' Sweet",
    artist: 'Sabrina Carpenter',
    year: '2024',
    coverArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/f6/15/d0/f615d0ab-e0c4-575d-907e-1cc084642357/24UMGIM61704.rgb.jpg/600x600bb.jpg',
    query: 'Sabrina Carpenter Taste',
  },
  {
    title: 'Starboy',
    artist: 'The Weeknd',
    year: '2016',
    coverArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/2a/aa/b4/2aaab42a-a4cb-a600-4a25-d78961495960/18UMGIM17204.rgb.jpg/600x600bb.jpg',
    query: 'The Weeknd Starboy',
  },
  {
    title: '24K Magic',
    artist: 'Bruno Mars',
    year: '2016',
    coverArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/ed/46/bf/ed46bf4e-7cb9-965a-54f3-03059977fe6c/075679589293.jpg/600x600bb.jpg',
    query: 'Bruno Mars 24K Magic',
  },
  {
    title: 'Rockstar',
    artist: 'A.R. Rahman',
    year: '2011',
    coverArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/70/c2/f2/70c2f254-1eb5-2c77-f21c-55d953a65483/1200220383139.jpg/600x600bb.jpg',
    query: 'A.R. Rahman Rockstar',
  },
];

export const SEARCH_ROUTE = (query: string) => '/search?q=' + encodeURIComponent(query);
