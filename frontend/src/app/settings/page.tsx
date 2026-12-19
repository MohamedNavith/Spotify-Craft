'use client';

import { scopedKey, savePreference } from '../../lib/preferences';
import { artistPortrait } from '../../lib/artistPortrait';

import { Check, Download, Heart, Info, Music, Plus, RefreshCw, Settings, Sparkles, Trash2, UserCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CURRENT_APP_VERSION, isNewerVersion } from '../../components/AppUpdateChecker';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { QualityOptions } from '../../components/StreamingQualityModal';

interface PopularArtist {
  name: string;
  image: string;
  genre: string;
}

const DEFAULT_POPULAR_ARTISTS: PopularArtist[] = [
  {
    name: 'Anirudh Ravichander',
    image: artistPortrait('anirudh-ravichander'),
    genre: 'Tamil & Bollywood Rock',
  },
  {
    name: 'A.R. Rahman',
    image: artistPortrait('a-r-rahman'),
    genre: 'Composer & Master',
  },
  {
    name: 'Arijit Singh',
    image: artistPortrait('arijit-singh'),
    genre: 'Soulful & Melodic',
  },
  {
    name: 'Taylor Swift',
    image: artistPortrait('taylor-swift'),
    genre: 'Pop & Singer-Songwriter',
  },
  {
    name: 'Billie Eilish',
    image: artistPortrait('billie-eilish'),
    genre: 'Alternative Pop',
  },
  {
    name: 'Bruno Mars',
    image: artistPortrait('bruno-mars'),
    genre: 'R&B & Funk',
  },
  {
    name: 'Sabrina Carpenter',
    image: artistPortrait('sabrina-carpenter'),
    genre: 'Pop & Dance',
  },
  {
    name: 'The Weeknd',
    image: artistPortrait('the-weeknd'),
    genre: 'Synthwave & R&B',
  },
  {
    name: 'Pritam',
    image: artistPortrait('pritam'),
    genre: 'Bollywood Hits',
  },
  {
    name: 'Diljit Dosanjh',
    image: artistPortrait('diljit-dosanjh'),
    genre: 'Punjabi & Global Fusion',
  },
  {
    name: 'Karan Aujla',
    image: artistPortrait('karan-aujla'),
    genre: 'Desi Hip-Hop',
  },
  {
    name: 'Sidhu Moose Wala',
    image: artistPortrait('sidhu-moose-wala'),
    genre: 'Punjabi Legend',
  },
];

export default function SettingsPage() {
  const {
    playbackMode,
    togglePlaybackMode,
    isDynamicIslandVisible,
    toggleDynamicIsland,
    isCanvasModeEnabled,
    toggleCanvasMode,
  } = usePlayerStore();
  const [favoriteArtists, setFavoriteArtists] = useState<string[]>([]);
  const [customArtistInput, setCustomArtistInput] = useState('');
  const [latestReleaseTag, setLatestReleaseTag] = useState<string | null>(null);

  useEffect(() => {
    fetch('https://api.github.com/repos/MohamedNavith/Spotify-Craft/releases/latest')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.tag_name) {
          setLatestReleaseTag(data.tag_name);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(scopedKey('wavelength_favorite_artists'));
      if (saved) {
        setFavoriteArtists(JSON.parse(saved));
      } else {
        // Default favorites
        const defaults = ['Taylor Swift', 'Arijit Singh', 'Bruno Mars', 'Anirudh Ravichander'];
        setFavoriteArtists(defaults);
        savePreference('wavelength_favorite_artists', JSON.stringify(defaults));
      }
    } catch {}
  }, []);

  const toggleFavorite = (name: string) => {
    const updated = favoriteArtists.includes(name)
      ? favoriteArtists.filter((a) => a !== name)
      : [...favoriteArtists, name];

    setFavoriteArtists(updated);
    savePreference('wavelength_favorite_artists', JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('wavelength_favorites_updated'));
  };

  const handleAddCustomArtist = (e: React.FormEvent) => {
    e.preventDefault();
    const name = customArtistInput.trim();
    if (!name || favoriteArtists.some(artist => artist.toLowerCase() === name.toLowerCase())) return;

    const updated = [...favoriteArtists, name];
    setFavoriteArtists(updated);
    savePreference('wavelength_favorite_artists', JSON.stringify(updated));
    setCustomArtistInput('');
    window.dispatchEvent(new CustomEvent('wavelength_favorites_updated'));
  };

  return (
    <div className="flex flex-col min-h-full pb-32 md:pb-16 select-none">
      <div className="px-6 md:px-8 py-6 max-w-5xl mx-auto w-full flex flex-col gap-10">
        {/* Settings Header */}
        <div className="flex items-center gap-4 border-b border-white/10 pb-6">
          <div className="w-14 h-14 rounded-2xl bg-spotify-elevated flex items-center justify-center text-spotify-green shadow-xl border border-white/5">
            <Settings className="w-7 h-7" />
          </div>
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-spotify-green">
              Preferences &amp; Personalization
            </span>
            <h1 className="text-3xl md:text-4xl font-black text-white tracking-tight">
              Settings
            </h1>
            <p className="text-xs text-spotify-subtext mt-0.5">
              Customize your favorite artists, audio quality, and playback preferences
            </p>
          </div>
        </div>

        <nav aria-label="Settings sections" className="flex flex-wrap gap-3 text-sm">
          <a className="wl-filter" href="#artist-preferences">Artists</a>
          <a className="wl-filter" href="#audio-preferences">Audio quality</a>
          <a className="wl-filter" href={artistPortrait('CREDITS').replace('.webp','.txt')}>Photo credits</a>
        </nav>
        {/* Section 1: Favourite Singers & Artists */}
        <section id="artist-preferences" className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl md:text-2xl font-bold text-white">
                Your Favourite Singers &amp; Artists
              </h2>
              <p className="text-xs text-spotify-subtext">
                Select your favorite singers so Wavelength can recommend their songs on your home screen
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-spotify-green bg-spotify-green/10 px-3 py-1 rounded-full">
              {favoriteArtists.length} Selected
            </span>
          </div>

          {/* Add Custom Artist Form */}
          <form onSubmit={handleAddCustomArtist} className="flex gap-2 max-w-md">
            <input
              type="text"
              aria-label="Artist name" maxLength={100} value={customArtistInput}
              onChange={(e) => setCustomArtistInput(e.target.value)}
              placeholder="Add another singer (e.g. Ed Sheeran, Adele...)"
              className="min-w-0 flex-1 bg-spotify-elevated border border-white/10 rounded-full px-4 py-2 text-xs md:text-sm text-white outline-none focus:border-spotify-green transition-colors"
            />
            <button
              type="submit"
              disabled={!customArtistInput.trim() || favoriteArtists.some(a => a.toLowerCase() === customArtistInput.trim().toLowerCase())}
              className="px-5 py-2 rounded-full bg-spotify-green hover:bg-spotify-green-hover text-black font-extrabold text-xs shadow-md transition-all disabled:opacity-50 flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Add</span>
            </button>
          </form>

          <div className="flex flex-wrap gap-2 empty:hidden">
            {favoriteArtists.filter(name => !DEFAULT_POPULAR_ARTISTS.some(artist => artist.name === name)).map(name => (
              <button key={name} aria-label={`Remove ${name}`} onClick={() => toggleFavorite(name)}
                className="flex max-w-full items-center gap-2 rounded-full bg-spotify-elevated px-4 py-2 text-sm">
                <span className="truncate">{name}</span><X size={16} className="shrink-0" />
              </button>
            ))}
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,122px),1fr))] gap-3 mt-2">
            {DEFAULT_POPULAR_ARTISTS.map((artist) => {
              const isSelected = favoriteArtists.includes(artist.name);
              return (
                <button type="button" aria-pressed={isSelected}
                  key={artist.name}
                  onClick={() => toggleFavorite(artist.name)}
                  className={`min-w-0 p-2 sm:p-3 rounded-2xl flex flex-col items-center text-center gap-2.5 cursor-pointer transition-all duration-200 group relative border ${
                    isSelected
                      ? 'bg-spotify-green/10 border-spotify-green'
                      : 'bg-spotify-card hover:bg-spotify-hover border-white/5'
                  }`}
                >
                  <div className="relative aspect-square w-full max-w-20 md:max-w-24 rounded-full group-hover:scale-105 transition-transform bg-spotify-elevated flex items-center justify-center">
                    <img
                      src={artist.image}
                      alt=""
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full rounded-full object-cover"
                    />
                    {isSelected && (
                      <span aria-hidden="true" className="absolute bottom-0 right-0 grid size-5 place-items-center rounded-full bg-spotify-green text-black ring-2 ring-spotify-card">
                        <Check size={13} strokeWidth={3} />
                      </span>
                    )}
                  </div>

                  <div className="flex max-w-full flex-col min-w-0">
                    <span className="text-xs md:text-sm font-bold text-white truncate">
                      {artist.name}
                    </span>
                    <span className="text-[10px] text-spotify-subtext truncate">
                      {artist.genre}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 2: Audio & Playback Preferences */}
        <section id="audio-preferences" className="flex flex-col gap-6 border-t border-white/10 pt-8">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-white tracking-tight">
              Playback &amp; Audio Quality
            </h2>
            <p className="text-xs text-spotify-subtext mt-0.5">
              Fine-tune how music is fetched and played on your device
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {/* Full Song Default vs Snippet */}
            <div className="p-5 rounded-2xl bg-spotify-card border border-white/5 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Default Playback Mode</h3>
                <p className="text-xs text-spotify-subtext mt-0.5">
                  Choose full playback or the first 30 seconds of each track.
                </p>
              </div>

              <button
                aria-pressed={playbackMode === 'preview'}
                onClick={togglePlaybackMode}
                className={`px-4 py-1.5 rounded-full text-xs font-black uppercase transition-all border ${
                  playbackMode === 'full'
                    ? 'bg-spotify-green text-black border-spotify-green shadow-md'
                    : 'bg-white/10 text-white border-white/20'
                }`}
              >
                {playbackMode === 'full' ? 'Full track' : '30s Snippet'}
              </button>
            </div>

            <QualityOptions />
          </div>
        </section>

        {/* Section 2.5: Display & Edge Customization */}
        <section className="flex flex-col gap-4 border-t border-white/10 pt-8">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-white">
              Display &amp; Dynamic Island
            </h2>
            <p className="text-xs text-spotify-subtext">
              Configure under-camera Dynamic Island and 25-second video canvas playback
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Dynamic Island Toggle */}
            <div className="p-4 rounded-xl bg-spotify-card border border-white/5 flex items-center justify-between">
              <div className="flex flex-col pr-4">
                <span className="text-sm font-bold text-white">Camera Dynamic Island</span>
                <span className="text-xs text-spotify-subtext mt-0.5">
                  Floating under-camera pill that pops down on track change. Turn off to keep the screen 100% clean.
                </span>
              </div>
              <button
                role="switch"
                aria-label="Camera Dynamic Island"
                aria-checked={isDynamicIslandVisible}
                onClick={() => toggleDynamicIsland()}
                className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
                  isDynamicIslandVisible ? 'bg-spotify-green' : 'bg-white/20'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-black shadow-md absolute top-0.5 transition-transform ${
                    isDynamicIslandVisible ? 'left-[26px]' : 'left-0.5'
                  }`}
                />
              </button>
            </div>

            {/* 25s Highlight Canvas Video Toggle */}
            <div className="p-4 rounded-xl bg-spotify-card border border-white/5 flex items-center justify-between">
              <div className="flex flex-col pr-4">
                <span className="text-sm font-bold text-white">25s Video Canvas</span>
                <span className="text-xs text-spotify-subtext mt-0.5">
                  Play the most iconic 20-30s music video climax on loop in Now Playing views.
                </span>
              </div>
              <button
                role="switch"
                aria-label="25s Video Canvas"
                aria-checked={isCanvasModeEnabled}
                onClick={() => toggleCanvasMode()}
                className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
                  isCanvasModeEnabled ? 'bg-spotify-green' : 'bg-white/20'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-black shadow-md absolute top-0.5 transition-transform ${
                    isCanvasModeEnabled ? 'left-[26px]' : 'left-0.5'
                  }`}
                />
              </button>
            </div>
          </div>
        </section>

        {/* Section 3: App Releases & Offline Storage */}
        <section className="flex flex-col gap-4 border-t border-white/10 pt-8">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-white">
              App Information &amp; Updates
            </h2>
            <p className="text-xs text-spotify-subtext">
              Multi-platform builds for Android, Windows PC, and Web
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-gradient-to-r from-spotify-card via-spotify-elevated to-black border border-white/10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl">
            <div className="flex flex-col">
              <span className="text-[10px] uppercase font-bold tracking-widest text-spotify-green">
                Installed Application Version
              </span>
              <div className="flex items-center gap-3 mt-1">
                <h3 className="text-2xl font-black text-white font-mono">
                  {CURRENT_APP_VERSION}
                </h3>
                {latestReleaseTag && isNewerVersion(latestReleaseTag, CURRENT_APP_VERSION) ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[10px] font-black uppercase">
                    Update Available ({latestReleaseTag})
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-spotify-green/20 text-spotify-green border border-spotify-green/30 text-[10px] font-black uppercase">
                    Latest Version
                  </span>
                )}
              </div>
              <p className="text-xs text-spotify-subtext mt-1">
                Local playback &bull; Gesture navigation &bull; Lyrics where available
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href="https://github.com/MohamedNavith/Spotify-Craft/releases/latest"
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-full bg-spotify-green hover:bg-spotify-green-hover text-black font-extrabold text-xs shadow-md transition-transform hover:scale-105 active:scale-95 flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Download Latest APK / EXE</span>
              </a>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
