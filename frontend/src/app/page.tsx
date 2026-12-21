'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Disc3,
  Heart,
  History,
  Library,
  ListMusic,
  Mic2,
  Music,
  Pause,
  Play,
  Radio,
  Star,
} from 'lucide-react';
import { CURRENT_APP_VERSION } from '../components/AppUpdateChecker';
import { notify } from '../components/InterfaceEffects';
import TrackCard from '../components/TrackCard';
import { searchTracks } from '../lib/api';
import { artistPortrait } from '../lib/artistPortrait';
import { FEATURED_PLAYABLE_ARTISTS, JAMENDO_PLAYABLE_MIXES } from '../lib/curatedShowcase';
import { CURATED_OFFICIAL_HITS } from '../lib/officialMusic';
import {
  curatedPlaylists,
  fetchJamendoMixTracks,
  loadPublicPlaylist,
  playlistUrl,
  rockAndPop,
} from '../lib/playlistCatalog';
import { scopedKey } from '../lib/preferences';
import { generateDailyMixes } from '../lib/recommendations';
import { originals } from '../lib/studio';
import { useAuthStore } from '../stores/useAuthStore';
import { usePlayerStore } from '../stores/usePlayerStore';
import { UnifiedTrack } from '../types';

const links = [
  { href: playlistUrl('liked'), title: 'Liked Songs', Icon: Heart },
  { href: '/history', title: 'History', Icon: History },
  { href: '/library', title: 'Your library', Icon: Library },
  { href: '/upload', title: 'Local files', Icon: Music },
  { href: '/podcasts', title: 'Podcasts', Icon: Mic2 },
  { href: '/search', title: 'Find music', Icon: ListMusic },
];

const POPULAR_ARTISTS_CATALOG = [
  { id: 'pritam', name: 'Pritam', slug: 'pritam', genre: 'Bollywood' },
  { id: 'arijit', name: 'Arijit Singh', slug: 'arijit-singh', genre: 'Soulful & Melodic' },
  { id: 'ar-rahman', name: 'A.R. Rahman', slug: 'a-r-rahman', genre: 'Composer & Master' },
  { id: 'anirudh', name: 'Anirudh Ravichander', slug: 'anirudh-ravichander', genre: 'Tamil & Bollywood' },
  { id: 'taylor-swift', name: 'Taylor Swift', slug: 'taylor-swift', genre: 'Pop' },
  { id: 'sabrina-carpenter', name: 'Sabrina Carpenter', slug: 'sabrina-carpenter', genre: 'Pop & Dance' },
  { id: 'billie-eilish', name: 'Billie Eilish', slug: 'billie-eilish', genre: 'Alternative Pop' },
  { id: 'bruno-mars', name: 'Bruno Mars', slug: 'bruno-mars', genre: 'R&B & Pop' },
  { id: 'the-weeknd', name: 'The Weeknd', slug: 'the-weeknd', genre: 'Synthwave & R&B' },
  { id: 'diljit', name: 'Diljit Dosanjh', slug: 'diljit-dosanjh', genre: 'Punjabi & Global' },
];

const RADIO_STATIONS = [
  {
    id: 'arijit-radio',
    title: 'Arijit Singh Radio',
    headline: 'Arijit Singh',
    subtitle: 'With Pritam, Anirudh Ravichander, Atif Aslam...',
    query: 'Arijit Singh Pritam Anirudh',
    gradient: 'from-amber-300 via-amber-200 to-amber-100',
    avatars: ['arijit-singh', 'pritam', 'anirudh-ravichander'],
  },
  {
    id: 'sidhu-radio',
    title: 'Sidhu Moose Wala Radio',
    headline: 'Sidhu Moose Wala',
    subtitle: 'With Karan Aujla, Shubh, Diljit Dosanjh...',
    query: 'Sidhu Moose Wala Karan Aujla',
    gradient: 'from-indigo-300 via-indigo-200 to-indigo-100',
    avatars: ['diljit-dosanjh', 'sidhu-moose-wala', 'karan-aujla'],
  },
  {
    id: 'diljit-radio',
    title: 'Diljit Dosanjh Radio',
    headline: 'Diljit Dosanjh',
    subtitle: 'With Badshah, Yo Yo Honey Singh, Guru Randhawa...',
    query: 'Diljit Dosanjh Badshah Honey Singh',
    gradient: 'from-emerald-300 via-teal-200 to-emerald-100',
    avatars: ['diljit-dosanjh', 'badshah-rapper', 'yo-yo-honey-singh'],
  },
];

const DAILY_MIX_PORTRAITS: Record<string, string> = {
  'daily-mix-1': 'bruno-mars',
  'daily-mix-2': 'arijit-singh',
  'daily-mix-3': 'billie-eilish',
  'daily-mix-4': 'the-weeknd',
};

export default function Home() {
  const userId = useAuthStore((state) => state.user?.id || null);
  const history = usePlayerStore((state) => state.history);
  const setTrack = usePlayerStore((state) => state.setTrack);
  const togglePlay = usePlayerStore((state) => state.togglePlay);
  const playing = usePlayerStore((state) => state.isPlaying);
  const current = usePlayerStore((state) => state.currentTrack);
  const isOriginal = originals.some((track) => track.id === current?.id);

  const [activeCategory, setActiveCategory] = useState<'all' | 'music' | 'podcasts'>('all');
  const [artists, setArtists] = useState<string[]>([]);
  const [greeting, setGreeting] = useState('Welcome back');
  const [featuredJamendo, setFeaturedJamendo] = useState<UnifiedTrack[]>([]);
  const [favTracks, setFavTracks] = useState<UnifiedTrack[]>([]);
  const [loadingMixId, setLoadingMixId] = useState<string | null>(null);
  const historyScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const hour = new Date().getHours();
    setGreeting(hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening');

    if (!process.env.NEXT_PUBLIC_JAMENDO_CLIENT_ID) return;
    const abort = new AbortController();
    fetchJamendoMixTracks('lofi', 6, abort.signal)
      .then((tracks) => {
        if (!abort.signal.aborted && tracks.length) setFeaturedJamendo(tracks);
      })
      .catch(() => {});

    return () => abort.abort();
  }, []);

  useEffect(() => {
    let active = true;
    const abort = new AbortController();

    const loadFavorites = () => {
      if (!userId) {
        setArtists([]);
        setFavTracks([]);
        return;
      }
      let parsedArtists: string[] = [];
      try {
        const names = JSON.parse(localStorage.getItem(scopedKey('wavelength_favorite_artists', userId)) || '[]');
        if (Array.isArray(names)) {
          parsedArtists = names.filter((name): name is string => typeof name === 'string');
        }
      } catch {
        /* A damaged preference must not prevent playback. */
      }

      if (!active) return;
      setArtists(parsedArtists.slice(0, 8));

      const topArtists = parsedArtists.slice(0, 3).map((a) => a.trim()).filter(Boolean);
      if (topArtists.length === 0) {
        setFavTracks([]);
        return;
      }

      Promise.allSettled(topArtists.map((artist) => searchTracks(artist, 2, false, abort.signal)))
        .then((settled) => {
          if (!active || abort.signal.aborted) return;
          const unique = new Map<string, UnifiedTrack>();
          for (const res of settled) {
            if (res.status !== 'fulfilled') continue;
            for (const track of res.value.tracks) {
              if (!unique.has(track.id)) unique.set(track.id, track);
              if (unique.size >= 6) break;
            }
            if (unique.size >= 6) break;
          }
          setFavTracks([...unique.values()]);
        })
        .catch(() => {});
    };

    loadFavorites();
    window.addEventListener('wavelength_favorites_updated', loadFavorites);
    window.addEventListener('storage', loadFavorites);
    return () => {
      active = false;
      abort.abort();
      window.removeEventListener('wavelength_favorites_updated', loadFavorites);
      window.removeEventListener('storage', loadFavorites);
    };
  }, [userId]);

  const scrollShelf = (direction: 'left' | 'right') => {
    if (!historyScrollRef.current) return;
    historyScrollRef.current.scrollBy({
      left: direction === 'left' ? -360 : 360,
      behavior: 'smooth',
    });
  };

  const playJamendoMix = async (mixId: string) => {
    try {
      setLoadingMixId(mixId);
      const list = await loadPublicPlaylist(mixId, AbortSignal.timeout(10000));
      const tracks = list?.tracks || [];
      if (tracks.length > 0) {
        setTrack(tracks[0], tracks, 0);
      } else {
        notify('Mix unavailable right now. Open the playlist or check your connection.');
      }
    } catch {
      notify('Could not load Jamendo mix right now.');
    } finally {
      setLoadingMixId(null);
    }
  };

  const showMusic = activeCategory === 'all' || activeCategory === 'music';
  const showPodcasts = activeCategory === 'all' || activeCategory === 'podcasts';

  const officialShelves = [
    {
      title: "Today's Top Hits",
      subtitle: 'Global chart metadata · Bruno Mars, Billie Eilish, Sabrina Carpenter & more',
      badge: 'Official catalog',
      tracks: CURATED_OFFICIAL_HITS.todayTopHits,
    },
    {
      title: 'Bollywood & Indian Chartbusters',
      subtitle: 'Arijit Singh, Anirudh Ravichander, Karan Aujla, Sachin-Jigar',
      badge: 'Official catalog',
      tracks: CURATED_OFFICIAL_HITS.bollywoodHits,
    },
    {
      title: 'Global Top 50',
      subtitle: 'Trending releases worldwide · Open official links or save to playlists',
      badge: 'Discovery',
      tracks: CURATED_OFFICIAL_HITS.global50,
    },
    {
      title: 'Chill & Lo-Fi Study Beats',
      subtitle: 'Instrumental study sessions · Official catalog metadata',
      badge: 'Focus',
      tracks: CURATED_OFFICIAL_HITS.chillLoFi,
    },
  ];

  return (
    <div className="wl-home overflow-x-hidden">
      <div className="wl-home-content">
        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'music', 'podcasts'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              aria-pressed={activeCategory === cat}
              onClick={() => setActiveCategory(cat)}
              className="wl-filter capitalize font-bold"
            >
              {cat}
            </button>
          ))}
        </div>

        <h1 className="wl-heading font-extrabold">{greeting}</h1>

        {/* Featured Wavelength Originals Hero */}
        <section
          className="wl-studio"
          aria-label="Wavelength Originals"
          style={{
            backgroundImage:
              'linear-gradient(90deg,#131128f5,#181130aa 45%,transparent),url(' +
              originals[0].artworkUrl +
              ')',
          }}
        >
          <button
            type="button"
            onClick={() => (isOriginal ? togglePlay() : setTrack(originals[0], originals, 0))}
            aria-label={isOriginal && playing ? 'Pause Night Signals' : 'Play Night Signals'}
          >
            {isOriginal && playing ? (
              <Pause size={24} fill="currentColor" />
            ) : (
              <Play size={24} fill="currentColor" />
            )}
          </button>
          <div>
            <span className="text-xs uppercase tracking-widest font-bold">Wavelength Originals</span>
            <strong>Night Signals</strong>
            <Link href={playlistUrl('night-signals')} prefetch={false}>
              Explore 3 tracks →
            </Link>
          </div>
        </section>

        {/* Quick Navigation Grid */}
        <div className="wl-quick-grid wl-stagger grid gap-2 md:gap-3">
          {links.map(({ href, title, Icon }) => (
            <Link key={href} className="wl-home-link" href={href} prefetch={false}>
              <Icon size={19} aria-hidden />
              {title}
            </Link>
          ))}
        </div>

        {/* Podcasts Section when All or Podcasts selected */}
        {showPodcasts && activeCategory === 'podcasts' && (
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold">Podcasts &amp; Spoken Audio</h2>
                <p className="text-sm text-spotify-subtext mt-1">
                  Explore audio design, open-source music engineering, and tech episodes.
                </p>
              </div>
              <Link className="underline text-sm shrink-0" href="/podcasts" prefetch={false}>
                Open Podcasts
              </Link>
            </div>
            <Link
              href="/podcasts"
              prefetch={false}
              className="wl-card flex items-center justify-between gap-4 p-4 hover:border-spotify-green/50"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-spotify-elevated text-spotify-green">
                  <Mic2 size={22} aria-hidden />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-spotify-text truncate">Wavelength Podcasts</h3>
                  <p className="text-xs text-spotify-subtext truncate">
                    The Sound Design Podcast &middot; Open Source Waves
                  </p>
                </div>
              </div>
              <ArrowUpRight size={18} className="shrink-0 text-spotify-subtext" aria-hidden />
            </Link>
          </section>
        )}

        {showMusic && (
          <>
            {/* Recently Played Shelf */}
            {history.length > 0 && (
              <section>
                <div className="flex justify-between items-center gap-2 mb-3">
                  <div>
                    <h2 className="text-xl font-bold">Recently played</h2>
                    <p className="text-xs text-spotify-subtext mt-0.5">
                      Pick up right where you left off
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => scrollShelf('left')}
                      aria-label="Scroll recently played left"
                      title="Scroll left"
                      className="wl-icon-button bg-spotify-elevated"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollShelf('right')}
                      aria-label="Scroll recently played right"
                      title="Scroll right"
                      className="wl-icon-button bg-spotify-elevated"
                    >
                      <ChevronRight size={16} />
                    </button>
                    <Link className="underline text-sm ml-1" href="/history" prefetch={false}>
                      Show all
                    </Link>
                  </div>
                </div>
                <div
                  ref={historyScrollRef}
                  className="flex gap-4 overflow-x-auto scrollbar-none scroll-smooth pb-2"
                >
                  {history.slice(0, 12).map((track) => (
                    <div key={track.id} className="w-40 sm:w-44 md:w-48 shrink-0">
                      <TrackCard track={track} queue={history} />
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Playable Jamendo Collections */}
            <section>
              <div className="flex justify-between gap-3 items-center mb-3">
                <div>
                  <h2 className="text-xl font-bold">Playable collections</h2>
                  <p className="text-sm text-spotify-subtext mt-1">
                    Free, ad-free Creative Commons mixes from Jamendo &amp; Wavelength Originals.
                  </p>
                </div>
              </div>
              <div className="wl-quick-grid grid gap-3">
                {JAMENDO_PLAYABLE_MIXES.map((mix) => (
                  <div key={mix.id} className="wl-collection-tile flex items-center justify-between gap-2 pr-2">
                    <Link
                      href={playlistUrl(mix.id)}
                      prefetch={false}
                      className="flex items-center gap-3 min-w-0 flex-1"
                    >
                      <img loading="lazy" alt="" src={mix.coverArt} />
                      <span className="min-w-0">
                        <span className="block truncate">{mix.title}</span>
                        <span className="block truncate text-[11px] font-normal text-spotify-green">
                          Playable · Jamendo
                        </span>
                      </span>
                    </Link>
                    <button
                      type="button"
                      disabled={loadingMixId === mix.id}
                      onClick={() => void playJamendoMix(mix.id)}
                      aria-label={`Play ${mix.title}`}
                      title={`Play ${mix.title}`}
                      className="grid size-10 shrink-0 place-items-center rounded-full bg-spotify-green text-black shadow hover:scale-105 transition-transform disabled:opacity-50"
                    >
                      <Play size={15} fill="currentColor" />
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Live Featured Jamendo Shelf */}
            {featuredJamendo.length > 0 && (
              <section>
                <div className="flex justify-between items-center gap-2 mb-3">
                  <h2 className="text-xl font-bold">Ready to play now (Jamendo)</h2>
                  <Link className="underline text-sm" href="/search?q=lofi" prefetch={false}>
                    More playable tracks
                  </Link>
                </div>
                <div className="wl-covers">
                  {featuredJamendo.map((track) => (
                    <TrackCard key={track.id} track={track} queue={featuredJamendo} />
                  ))}
                </div>
              </section>
            )}

            {/* Made For You (Daily Mixes from Dec 16 UI) */}
            <section>
              <div className="mb-3">
                <h2 className="text-xl font-bold">Made For You</h2>
                <p className="text-sm text-spotify-subtext mt-0.5">A mix for each mood</p>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
                {generateDailyMixes().map((mix) => (
                  <Link
                    key={mix.id}
                    href={playlistUrl(mix.id)}
                    prefetch={false}
                    className="wl-card group flex flex-col gap-3 p-3 sm:p-4"
                  >
                    <div
                      className={`wl-always-dark aspect-square w-full rounded-lg bg-gradient-to-br ${mix.gradient} p-3 flex flex-col justify-between shadow-md relative overflow-hidden`}
                    >
                      <img
                        loading="lazy"
                        src={artistPortrait(DAILY_MIX_PORTRAITS[mix.id] || 'the-weeknd')}
                        alt=""
                        className="absolute inset-0 h-full w-full object-cover object-[50%_25%]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/25" />
                      <div className="relative flex items-center justify-between text-white">
                        <span className="text-[10px] font-black uppercase tracking-wider">
                          Wavelength
                        </span>
                        <Disc3 className="w-4 h-4 opacity-80" aria-hidden />
                      </div>
                      <span className="relative text-sm font-black text-white">{mix.title}</span>
                    </div>
                    <div className="flex flex-col min-w-0">
                      <h3 className="wl-card-title font-bold text-sm truncate group-hover:underline">
                        {mix.title}
                      </h3>
                      <p className="text-xs text-spotify-subtext line-clamp-2 mt-0.5 leading-snug">
                        {mix.description}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>

            {/* Recommended Based on Your Favorites (User-scoped via scopedKey) */}
            {favTracks.length > 0 && (
              <section>
                <div className="flex justify-between items-center gap-2 mb-3">
                  <div>
                    <h2 className="text-xl font-bold flex items-center gap-2">
                      <Star size={18} className="text-spotify-green fill-spotify-green" aria-hidden />
                      <span>Recommended based on your favorites</span>
                    </h2>
                    <p className="text-xs text-spotify-subtext mt-0.5">
                      Tailored picks for {artists.slice(0, 3).join(', ')}
                    </p>
                  </div>
                  <Link className="underline text-sm shrink-0" href="/settings" prefetch={false}>
                    Manage favorites
                  </Link>
                </div>
                <div className="wl-covers">
                  {favTracks.map((track) => (
                    <TrackCard key={track.id} track={track} queue={favTracks} />
                  ))}
                </div>
              </section>
            )}

            {/* Popular Artists (Circular Portrait Cards from Dec 16 linking to Search) */}
            <section>
              <div className="flex justify-between gap-3 items-center mb-3">
                <div>
                  <h2 className="text-xl font-bold">Popular artists</h2>
                  <p className="text-xs text-spotify-subtext mt-0.5">
                    Explore tracks, playable Jamendo matches, and official catalog links
                  </p>
                </div>
                <Link className="text-sm underline shrink-0" href="/settings" prefetch={false}>
                  Edit favourites
                </Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4">
                {POPULAR_ARTISTS_CATALOG.map((artist) => (
                  <Link
                    key={artist.id}
                    href={'/search?q=' + encodeURIComponent(artist.name)}
                    prefetch={false}
                    className="wl-card group p-3 sm:p-4 flex flex-col items-center text-center"
                  >
                    <div className="aspect-square w-full rounded-full overflow-hidden bg-spotify-elevated shadow-md mb-3">
                      <img
                        src={artistPortrait(artist.slug)}
                        alt=""
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <h3 className="wl-card-title font-bold text-sm truncate w-full group-hover:underline">
                      {artist.name}
                    </h3>
                    <span className="text-xs text-spotify-subtext truncate w-full mt-0.5">
                      {artist.genre}
                    </span>
                  </Link>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 mt-4">
                {(artists.length
                  ? artists
                  : [...FEATURED_PLAYABLE_ARTISTS.map((a) => a.name), 'Tamil', 'Hindi', 'Punjabi', 'Lo-fi', 'Electronic']
                ).map((name) => (
                  <Link
                    className="wl-filter flex items-center gap-2 max-w-full"
                    key={name}
                    href={'/search?q=' + encodeURIComponent(name)}
                    prefetch={false}
                  >
                    <span className="truncate">{name}</span>
                    <ArrowUpRight aria-hidden size={15} />
                  </Link>
                ))}
              </div>
            </section>

            {/* Featured Album: Aashiqui 2 */}
            <section>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-xl font-bold">Featured album</h2>
                  <p className="text-xs text-spotify-subtext mt-0.5">Music from the film</p>
                </div>
                <Link className="underline text-sm" href="/album" prefetch={false}>
                  View album
                </Link>
              </div>
              <Link
                href="/album"
                prefetch={false}
                className="wl-always-dark group bg-gradient-to-r from-[#0d3d34] via-[#112d27] to-[#121212] p-4 sm:p-5 rounded-2xl border border-teal-500/30 flex items-center justify-between gap-4 shadow-xl hover:border-teal-400 transition-all"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="relative size-20 sm:size-24 rounded-xl overflow-hidden shadow-xl border border-white/20 shrink-0 bg-[#112d27] grid place-items-center">
                    <span aria-hidden className="text-2xl font-black text-white/70">A2</span>
                    <img
                      onError={(event) => {
                        event.currentTarget.hidden = true;
                      }}
                      src="https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/bb/23/ee/bb23eeed-0c35-4f1d-2b11-485622777ae4/8902894353007_cover.jpg/600x600bb.jpg"
                      alt=""
                      loading="lazy"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-bold uppercase tracking-widest text-spotify-green">
                      Film soundtrack
                    </span>
                    <h3 className="text-xl sm:text-2xl font-black tracking-tight mt-0.5 truncate">
                      Aashiqui 2
                    </h3>
                    <p className="text-xs text-spotify-subtext mt-1 truncate">
                      Mithoon • Ankit Tiwari • Jeet Gannguli • Arijit Singh
                    </p>
                  </div>
                </div>
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-spotify-green text-black shadow-lg">
                  <ArrowUpRight size={20} aria-hidden />
                </span>
              </Link>
            </section>

            {/* Popular Radio (Restored from Dec 16 linking to Search) */}
            <section>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-xl font-bold flex items-center gap-2">
                    <Radio size={18} className="text-spotify-green" aria-hidden />
                    <span>Popular radio</span>
                  </h2>
                  <p className="text-xs text-spotify-subtext mt-0.5">
                    Artist stations opening curated search results
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {RADIO_STATIONS.map((station) => (
                  <Link
                    key={station.id}
                    href={'/search?q=' + encodeURIComponent(station.query)}
                    prefetch={false}
                    className="wl-card group p-4 flex flex-col"
                  >
                    <div
                      className={`w-full h-36 rounded-lg bg-gradient-to-br ${station.gradient} flex flex-col justify-between p-3 relative overflow-hidden shadow-inner mb-3`}
                    >
                      <div className="flex items-center gap-1.5 text-black">
                        <span
                          className="w-4 h-4 rounded-full bg-black flex items-center justify-center text-[9px] font-bold"
                          style={{ color: '#ffffff' }}
                        >
                          W
                        </span>
                        <span className="text-[10px] font-black uppercase tracking-wider text-black">
                          RADIO
                        </span>
                      </div>
                      <div className="flex items-center justify-center gap-1.5 my-auto">
                        {station.avatars.map((slug, idx) => (
                          <div
                            key={slug}
                            className={`${
                              idx === 1 ? 'w-14 h-14 z-10 scale-105' : 'w-12 h-12'
                            } rounded-full overflow-hidden border-2 border-white shadow`}
                          >
                            <img
                              src={artistPortrait(slug)}
                              alt=""
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ))}
                      </div>
                      <span className="text-base font-black text-black tracking-tight leading-tight">
                        {station.headline}
                      </span>
                    </div>
                    <h3 className="wl-card-title text-sm font-bold group-hover:underline truncate">
                      {station.title}
                    </h3>
                    <p className="text-xs text-spotify-subtext truncate mt-0.5">{station.subtitle}</p>
                  </Link>
                ))}
              </div>
            </section>

            {/* Restored Dec 16 Curated Official Showcase Shelves (Honest Catalog/Official-Link Labels) */}
            {officialShelves.map((shelf) => (
              <section key={shelf.title}>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold truncate">{shelf.title}</h2>
                    <p className="text-xs text-spotify-subtext mt-0.5 truncate">{shelf.subtitle}</p>
                  </div>
                  <span className="text-[11px] font-semibold text-spotify-subtext border border-spotify-border px-2.5 py-1 rounded-full shrink-0">
                    {shelf.badge}
                  </span>
                </div>
                <div className="wl-covers">
                  {shelf.tracks.slice(0, 6).map((track) => (
                    <TrackCard key={track.id} track={track} queue={shelf.tracks} />
                  ))}
                </div>
              </section>
            ))}

            {/* Browse Discovery Collections */}
            <section>
              <h2 className="text-xl font-bold">Browse collections</h2>
              <p className="text-sm text-spotify-subtext mt-1 mb-4">
                Catalog metadata for discovery and playlists. Playable streams use Night Signals, Jamendo, or Local files.
              </p>
              <div className="wl-quick-grid grid gap-3">
                {[...curatedPlaylists, rockAndPop, ...generateDailyMixes()].map((list, i) => (
                  <Link href={playlistUrl(list.id)} key={list.id} prefetch={false} className="wl-collection-tile">
                    <img loading="lazy" alt="" src={originals[i % 3].artworkUrl || undefined} />
                    <span>{list.title}</span>
                  </Link>
                ))}
              </div>
            </section>
          </>
        )}

        {/* Ecosystem Footer */}
        <footer className="mt-4 pt-6 pb-12 border-t border-spotify-border flex flex-wrap items-center justify-between gap-4 text-xs text-spotify-subtext">
          <div className="flex items-center gap-2">
            <span className="font-bold text-spotify-text">Wavelength</span>
            <span className="px-2 py-0.5 rounded-full bg-spotify-elevated border border-spotify-border font-mono font-semibold text-[11px] text-spotify-text">
              {CURRENT_APP_VERSION}
            </span>
          </div>
          <div className="flex flex-wrap gap-5">
            <Link href="/settings" prefetch={false}>
              Settings
            </Link>
            <a href="https://github.com/MohamedNavith/Spotify-Craft/releases/latest">Apps (APK / EXE)</a>
            <a href="https://github.com/MohamedNavith/Spotify-Craft">Source</a>
            <a href={(process.env.NEXT_PUBLIC_BASE_PATH || '') + '/artists/CREDITS.txt'}>Artwork credits</a>
          </div>
        </footer>
      </div>
    </div>
  );
}
