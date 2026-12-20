'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Heart, History, Library, ListMusic, Mic2, Music, Pause, Play } from 'lucide-react';
import { scopedKey } from '../lib/preferences';
import { originals } from '../lib/studio';
import { curatedPlaylists, playlistUrl, rockAndPop } from '../lib/playlistCatalog';
import { generateDailyMixes } from '../lib/recommendations';
import TrackCard from '../components/TrackCard';
import { usePlayerStore } from '../stores/usePlayerStore';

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
  useEffect(() => {
    const hour = new Date().getHours();
    setGreeting(hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening');
    try {
      const names = JSON.parse(localStorage.getItem(scopedKey('wavelength_favorite_artists')) || '[]');
      if (Array.isArray(names)) setArtists(names.filter((name) => typeof name === 'string').slice(0, 8));
    } catch {
      /* A damaged preference must not prevent playback. */
    }
  }, []);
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
            <h2 className="text-xl font-bold">Find an artist</h2>
            <Link className="text-sm underline" href="/settings">
              Edit favourites
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {(artists.length ? artists : ['Tamil', 'Hindi', 'Punjabi', 'Indie', 'Jazz', 'Lo-fi']).map(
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
            Save tracks to your playlists. Playback depends on the source.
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
