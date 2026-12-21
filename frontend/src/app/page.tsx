'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Heart, History, Library, ListMusic, Mic2, Music, Pause, Play } from 'lucide-react';
import { notify } from '../components/InterfaceEffects';
import TrackCard from '../components/TrackCard';
import { FEATURED_PLAYABLE_ARTISTS, JAMENDO_PLAYABLE_MIXES } from '../lib/curatedShowcase';
import { fetchJamendoMixTracks, loadPublicPlaylist, curatedPlaylists, playlistUrl, rockAndPop } from '../lib/playlistCatalog';
import { scopedKey } from '../lib/preferences';
import { generateDailyMixes } from '../lib/recommendations';
import { originals } from '../lib/studio';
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

export default function Home() {
  const history = usePlayerStore((state) => state.history);
  const setTrack = usePlayerStore((state) => state.setTrack);
  const togglePlay = usePlayerStore((state) => state.togglePlay);
  const playing = usePlayerStore((state) => state.isPlaying);
  const current = usePlayerStore((state) => state.currentTrack);
  const isOriginal = originals.some((track) => track.id === current?.id);
  const [artists, setArtists] = useState<string[]>([]);
  const [greeting, setGreeting] = useState('Welcome back');
  const [featuredJamendo, setFeaturedJamendo] = useState<UnifiedTrack[]>([]);
  const [loadingMixId, setLoadingMixId] = useState<string | null>(null);
  useEffect(() => {
    const hour = new Date().getHours();
    setGreeting(hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening');
    try {
      const names = JSON.parse(localStorage.getItem(scopedKey('wavelength_favorite_artists')) || '[]');
      if (Array.isArray(names)) setArtists(names.filter((name) => typeof name === 'string').slice(0, 8));
    } catch {
      /* A damaged preference must not prevent playback. */
    }
    if (!process.env.NEXT_PUBLIC_JAMENDO_CLIENT_ID) return;
    const abort = new AbortController();
    fetchJamendoMixTracks('lofi', 6, abort.signal)
      .then((tracks) => {
        if (!abort.signal.aborted && tracks.length) setFeaturedJamendo(tracks);
      })
      .catch(() => {});
    return () => abort.abort();
  }, []);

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
  return (
    <div className="wl-home">
      <div className="wl-home-content">
        <h1 className="wl-heading font-extrabold">{greeting}</h1>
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
            <Link href={playlistUrl('night-signals')}>Explore 3 tracks →</Link>
          </div>
        </section>
        <div className="wl-quick-grid grid gap-2 md:gap-3">
          {links.map(({ href, title, Icon }) => (
            <Link key={href} className="wl-home-link" href={href} prefetch={false}>
              <Icon size={19} aria-hidden />
              {title}
            </Link>
          ))}
        </div>
        {history.length > 0 && (
          <section>
            <div className="flex justify-between items-center gap-2 mb-3">
              <h2 className="text-xl font-bold">Recently played</h2>
              <Link className="underline" href="/history">
                See all
              </Link>
            </div>
            <div className="wl-covers">
              {history.slice(0, 6).map((track) => (
                <TrackCard key={track.id} track={track} />
              ))}
            </div>
          </section>
        )}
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
                <Link href={playlistUrl(mix.id)} prefetch={false} className="flex items-center gap-3 min-w-0 flex-1">
                  <img loading="lazy" alt="" src={mix.coverArt} />
                  <span className="min-w-0">
                    <span className="block truncate">{mix.title}</span>
                    <span className="block truncate text-[11px] font-normal text-spotify-green">Playable · Jamendo</span>
                  </span>
                </Link>
                <button
                  type="button"
                  disabled={loadingMixId === mix.id}
                  onClick={() => void playJamendoMix(mix.id)}
                  aria-label={`Play ${mix.title}`}
                  title={`Play ${mix.title}`}
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-spotify-green text-black shadow hover:scale-105 transition-transform disabled:opacity-50"
                >
                  <Play size={15} fill="currentColor" />
                </button>
              </div>
            ))}
          </div>
        </section>
        {featuredJamendo.length > 0 && (
          <section>
            <div className="flex justify-between items-center gap-2 mb-3">
              <h2 className="text-xl font-bold">Ready to play now (Jamendo)</h2>
              <Link className="underline text-sm" href="/search?q=lofi">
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
        <section>
          <div className="flex justify-between gap-3 items-center mb-3">
            <h2 className="text-xl font-bold">Find an artist</h2>
            <Link className="text-sm underline" href="/settings">
              Edit favourites
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {(artists.length ? artists : [...FEATURED_PLAYABLE_ARTISTS.map(a => a.name), 'Tamil', 'Hindi', 'Punjabi', 'Lo-fi', 'Electronic']).map(
              (name) => (
                <Link
                  className="wl-filter flex items-center gap-2 max-w-full"
                  key={name}
                  href={'/search?q=' + encodeURIComponent(name)}
                >
                  <span className="truncate">{name}</span>
                  <ArrowUpRight aria-hidden size={15} />
                </Link>
              ),
            )}
          </div>
        </section>
        <section>
          <h2 className="text-xl font-bold">Browse collections</h2>
          <p className="text-sm text-spotify-subtext mt-1 mb-4">
            Catalog metadata for discovery and playlists. Playable streams use Night Signals, Jamendo, or Local files.
          </p>
          <div className="wl-quick-grid grid gap-3">
            {[...curatedPlaylists, rockAndPop, ...generateDailyMixes()].map((list, i) => (
              <Link href={playlistUrl(list.id)} key={list.id} className="wl-collection-tile">
                <img loading="lazy" alt="" src={originals[i % 3].artworkUrl || undefined} />
                <span>{list.title}</span>
              </Link>
            ))}
          </div>
        </section>
        <footer className="flex flex-wrap gap-5 text-xs text-spotify-subtext pb-12">
          <Link href="/settings">Settings</Link>
          <a href="https://github.com/MohamedNavith/Spotify-Craft/releases/latest">Apps</a>
          <a href="https://github.com/MohamedNavith/Spotify-Craft">Source</a>
          <a href={(process.env.NEXT_PUBLIC_BASE_PATH || '') + '/artists/CREDITS.txt'}>Artwork credits</a>
        </footer>
      </div>
    </div>
  );
}
