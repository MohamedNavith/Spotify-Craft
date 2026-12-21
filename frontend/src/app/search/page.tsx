'use client';

import { ExternalLink, Heart, Pause, Play, Search, X } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import CatalogSkeleton from '../../components/CatalogSkeleton';
import TrackCard from '../../components/TrackCard';
import PlaylistRow from '../../components/PlaylistRow';
import {
  catalogOnly,
  classifyTrackVariant,
  getTrackAvailability,
  trackVariantBadge,
} from '../../lib/playbackSource';
import { findPlaylists, PlaylistSummary, searchPublicPlaylists } from '../../lib/playlistCatalog';
import { useSongSearch } from '../../lib/useSongSearch';
import { usePlayerStore } from '../../stores/usePlayerStore';


function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

const BROWSE_CATEGORIES = [
  {
    name: 'Bollywood & Desi',
    query: 'Bollywood',
    color: 'from-amber-600 to-orange-800',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/bf/fb/11/bffb111e-b834-c360-1e5b-b98a0033faea/8902894358899.jpg/300x300bb.jpg',
  },
  {
    name: 'Pop Hits',
    query: 'Pop',
    color: 'from-pink-600 to-rose-700',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/f6/15/d0/f615d0ab-e0c4-575d-907e-1cc084642357/24UMGIM61704.rgb.jpg/300x300bb.jpg',
  },
  {
    name: 'Punjabi Hits',
    query: 'Punjabi',
    color: 'from-emerald-600 to-teal-800',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/97/86/86/97868694-9413-a543-514a-a6374469ff97/859736427250_cover.jpg/300x300bb.jpg',
  },
  {
    name: 'Hip-Hop & Rap',
    query: 'Hip Hop',
    color: 'from-orange-600 to-amber-700',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/f7/6d/78/f76d78c5-cc9c-f2d6-8603-ba690eaa5c7d/5064089826918_cover.jpg/300x300bb.jpg',
  },
  {
    name: 'Tamil & South Beats',
    query: 'Tamil',
    color: 'from-red-600 to-red-900',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/47/61/88/476188e2-5cd5-2320-8f0b-f9cd978560fd/885288695823.jpg/300x300bb.jpg',
  },
  {
    name: 'Chill & Lo-Fi',
    query: 'Chill',
    color: 'from-indigo-600 to-blue-800',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/2a/aa/b4/2aaab42a-a4cb-a600-4a25-d78961495960/18UMGIM17204.rgb.jpg/300x300bb.jpg',
  },
  {
    name: 'Rock Classics',
    query: 'Rock',
    color: 'from-stone-700 to-stone-900',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/70/c2/f2/70c2f254-1eb5-2c77-f21c-55d953a65483/1200220383139.jpg/300x300bb.jpg',
  },
  {
    name: 'R&B & Soul',
    query: 'Soul',
    color: 'from-purple-600 to-violet-800',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/ed/46/bf/ed46bf4e-7cb9-965a-54f3-03059977fe6c/075679589293.jpg/300x300bb.jpg',
  },
  {
    name: 'Alternative & Indie',
    query: 'Indie',
    color: 'from-teal-600 to-cyan-800',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/92/9f/69/929f69f1-9977-3a44-d674-11f70c852d1b/24UMGIM36186.rgb.jpg/300x300bb.jpg',
  },
  {
    name: 'Romantic Melodies',
    query: 'Love',
    color: 'from-rose-600 to-pink-800',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/2c/ca/64/2cca640a-e221-6063-23d0-fef1c78d263d/8909024123639.png/300x300bb.jpg',
  },
  {
    name: 'Workout Energy',
    query: 'Workout',
    color: 'from-fuchsia-600 to-pink-800',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/a0/dd/fd/a0ddfd72-ee9e-f046-6466-a5dbefc696fa/26UM1IM21436.rgb.jpg/300x300bb.jpg',
  },
  {
    name: 'Punjabi Legends',
    query: 'Sidhu',
    color: 'from-blue-700 to-indigo-950',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/37/ca/50/37ca5028-a2dc-975b-6366-6427c2b81761/5064089945930_cover.jpg/300x300bb.jpg',
  },
];

export default function SearchPage() {
  return <Suspense fallback={<div className="p-6"><CatalogSkeleton label="Loading search" /></div>}><SearchContent /></Suspense>;
}

function SearchContent() {
  const urlQuery = useSearchParams().get('q') || '';
  const [query, setQuery] = useState(urlQuery);
  const [filter, setFilter] = useState<'All' | 'Playable' | 'Songs' | 'Playlists'>('All');
  const [remote,setRemote] = useState<PlaylistSummary[]>([]);
  const [remoteState,setRemoteState] = useState('idle');
  const local = findPlaylists(query);
  const allLists = [...local, ...remote];
  const lists =
    filter === 'Playable'
      ? allLists.filter((list) => !list.id.startsWith('collection-') && !list.id.startsWith('daily-mix-'))
      : allLists;
  const {tracks,loading:isLoading,failed} = useSongSearch(filter === 'Playlists' ? '' : query);
  const visibleTracks = filter === 'Playable' ? tracks.filter((t) => !catalogOnly(t)) : tracks;
  const results = { tracks: visibleTracks };
  const currentTrack = usePlayerStore(state => state.currentTrack);
  const isPlaying = usePlayerStore(state => state.isPlaying);
  const setTrack = usePlayerStore(state => state.setTrack);
  const togglePlay = usePlayerStore(state => state.togglePlay);
  const likedTrackIds = usePlayerStore(state => state.likedTrackIds);
  const toggleLike = usePlayerStore(state => state.toggleLike);

  useEffect(() => {
    setQuery(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    setRemote([]);
    setRemoteState('idle');
    if (filter === 'Songs' || query.trim().length < 2) return;
    const controller = new AbortController();
    setRemoteState('loading');
    const timer = setTimeout(() => {
      searchPublicPlaylists(query.trim(),controller.signal).then(items=>{
        if (!controller.signal.aborted) { setRemote(items); setRemoteState('done'); }
      }).catch(()=>{ if (!controller.signal.aborted) setRemoteState('failed'); });
    },240);
    return () => { clearTimeout(timer); controller.abort(); };
  },[query,filter]);

  const topTrack = results?.tracks?.[0];
  const visibleLists = filter === 'All' ? lists.slice(0, 4) : lists;

  return (
    <div className="flex flex-col min-h-full pb-12 p-6">
      {/* Inline Search Bar on Search Page for Mobile / Direct Typing */}
      <div className="relative max-w-md w-full mb-6">
        <Search className="w-5 h-5 text-spotify-subtext absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          id="catalog-query"
          aria-label="Search the catalog"
          placeholder="Songs, artists, albums, or track links"
          className="w-full h-12 bg-[#242424] hover:bg-[#2a2a2a] focus:bg-[#2a2a2a] text-white text-sm pl-11 pr-10 rounded-full outline-none border border-transparent focus:border-white/40 transition-all shadow-inner placeholder:text-spotify-subtext"
        />
        {query && (
          <button
            aria-label="Clear catalog search"
            onClick={() => setQuery('')}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-spotify-subtext hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex flex-col gap-6">
        <div aria-label="Result types" className="flex flex-wrap gap-2">{(['All', 'Playable', 'Songs', 'Playlists'] as const).map(type =>
          <button type="button" key={type} aria-pressed={filter===type} className="wl-filter" onClick={()=>setFilter(type)}>{type}</button>
        )}</div>
        {filter !== 'Songs' && lists.length > 0 && <section aria-label="Playlist results"><div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-xl font-bold text-spotify-text">Playlists</h2>
          {visibleLists.length < lists.length && <button className="text-sm font-semibold text-spotify-subtext" onClick={() => setFilter('Playlists')}>See all playlists</button>}</div>
          <div className="grid gap-2 sm:grid-cols-2">{visibleLists.map(list=><PlaylistRow key={list.id} list={list}/>)}</div></section>}
        {filter !== 'Songs' && remoteState==='failed' && <p role="status">Public playlist search is unavailable.</p>}
        {filter==='Playlists' && !lists.length && remoteState!=='failed' && <p role="status">{remoteState==='loading' ? 'Searching public playlists…' : 'No matching playlists.'}</p>}
        {filter !== 'Playlists' && isLoading && !tracks.length && <CatalogSkeleton label="Searching the catalog" />}
        {failed && <p role="alert">Online song search is unavailable. Your local matches are shown.</p>}
        {/* If no query, show Spotify Browse Categories */}
        {!query.trim() && filter !== 'Playlists' && (
          <section className="flex flex-col gap-4">
            <h2 className="text-2xl font-bold text-white">Browse all</h2>
            <div className="wl-browse-grid wl-stagger grid gap-3 md:gap-4">
              {BROWSE_CATEGORIES.map((cat) => (
                <button
                  type="button"
                  key={cat.name}
                  onClick={() => setQuery(cat.query)}
                  className={`group wl-always-dark text-left h-32 sm:h-36 rounded-xl p-4 bg-gradient-to-br ${cat.color} cursor-pointer hover:scale-[1.02] transition-all duration-300 shadow-md hover:shadow-xl relative overflow-hidden flex flex-col justify-between`}
                >
                  <span className="text-white font-extrabold text-lg leading-tight tracking-tight z-10 drop-shadow">
                    {cat.name}
                  </span>

                  {/* Rotated Album Cover Art */}
                  <div className="absolute -bottom-2 -right-3 w-24 h-24 rounded-lg shadow-2xl overflow-hidden rotate-[25deg] group-hover:rotate-[15deg] group-hover:scale-110 transition-all duration-300">
                    <img
                      src={cat.cover}
                      onError={event => { event.currentTarget.hidden = true; }}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>

                </button>
              ))}
            </div>
          </section>
        )}

        {/* If query has results */}
        {query.trim() && results && results.tracks.length > 0 && (() => {
          const topUnplayable = topTrack ? catalogOnly(topTrack) : false;
          const topAvail = topTrack ? getTrackAvailability(topTrack) : null;
          const topVariant = topTrack
            ? trackVariantBadge(classifyTrackVariant(topTrack.title, topTrack.artistName, topTrack.albumName))
            : null;
          const playableQueue = results.tracks.filter((item) => !catalogOnly(item));
          return (
          <div className="flex flex-col gap-8">
            {/* Top Result + Songs Table */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Top Result (Col 1-5) */}
              {topTrack && (
                <div className="lg:col-span-5 flex flex-col gap-3">
                  <h2 className="text-xl font-bold text-white">Top result</h2>
                  <div
                    onClick={() => {
                      if (!topUnplayable) {
                        if (currentTrack?.id === topTrack.id) togglePlay();
                        else setTrack(topTrack, playableQueue);
                      }
                    }}
                    className={`group bg-spotify-card hover:bg-spotify-hover p-5 rounded-lg transition-colors flex flex-col justify-between h-56 relative shadow-lg ${
                      topUnplayable ? 'cursor-default' : 'cursor-pointer'
                    }`}
                  >
                    <div className="w-24 h-24 rounded overflow-hidden bg-spotify-elevated shadow-md">
                      {topTrack.artworkUrl ? (
                        <img
                          src={topTrack.artworkUrl}
                          alt={topTrack.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center font-bold text-xl">
                          W
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col min-w-0 pr-14">
                      <h3 className="text-white font-black text-2xl truncate">
                        {topTrack.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
                        <span className="text-spotify-subtext font-semibold truncate">
                          {topTrack.artistName}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          topUnplayable ? 'bg-white/10 text-spotify-subtext' : 'bg-spotify-green/20 text-spotify-green'
                        }`}>
                          {topAvail?.label}
                        </span>
                        {topVariant && (
                          <span className="px-2 py-0.5 rounded-full bg-white/10 text-white/80 font-bold text-[10px]">
                            {topVariant}
                          </span>
                        )}
                      </div>
                    </div>

                    {topUnplayable ? (
                      topAvail?.externalUrl && (
                        <a
                          href={topAvail.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="absolute bottom-5 right-5 inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-xs font-bold text-black hover:scale-105 transition-transform"
                        >
                          <span>Official link</span>
                          <ExternalLink size={13} aria-hidden />
                        </a>
                      )
                    ) : (
                      <button
                        aria-label={(currentTrack?.id === topTrack.id && isPlaying ? 'Pause ' : 'Play ') + topTrack.title}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (currentTrack?.id === topTrack.id) togglePlay();
                          else setTrack(topTrack, playableQueue);
                        }}
                        className="absolute bottom-5 right-5 w-12 h-12 rounded-full bg-spotify-green hover:bg-spotify-green-hover text-black flex items-center justify-center shadow-2xl opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all hover:scale-105 active:scale-95"
                      >
                        {currentTrack?.id === topTrack.id && isPlaying ? (
                          <Pause className="w-5 h-5 fill-black" />
                        ) : (
                          <Play className="w-5 h-5 fill-black ml-0.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Songs Column (Col 6-12) */}
              <div className="lg:col-span-7 flex flex-col gap-3">
                <h2 className="text-xl font-bold text-white">Songs</h2>
                <div className="flex flex-col">
                  {results.tracks.slice(0, 4).map((track, idx) => {
                    const isCurrent = currentTrack?.id === track.id;
                    const isLiked = likedTrackIds.has(track.id);
                    const unplayable = catalogOnly(track);
                    const avail = getTrackAvailability(track);
                    const variantLabel = trackVariantBadge(
                      classifyTrackVariant(track.title, track.artistName, track.albumName),
                    );

                    return (
                      <div
                        key={track.id}
                        className="group flex items-center justify-between p-2 rounded-md hover:bg-spotify-hover transition-colors"
                      >
                        <button
                          type="button"
                          disabled={unplayable}
                          className="flex flex-1 items-center gap-3 min-w-0 text-left disabled:cursor-default"
                          aria-label={unplayable ? `${track.title} · ${avail.label}` : (isCurrent && isPlaying ? 'Pause ' : 'Play ') + track.title}
                          onClick={() => isCurrent ? togglePlay() : setTrack(track, playableQueue)}>
                          {/* Play/Index toggle */}
                          <div className="w-6 text-center text-xs text-spotify-subtext font-mono group-hover:hidden">
                            {idx + 1}
                          </div>
                          <div className="w-6 hidden group-hover:flex items-center justify-center text-white">
                            {unplayable ? (
                              <span className="text-[10px] text-spotify-subtext">—</span>
                            ) : isCurrent && isPlaying ? (
                              <Pause className="w-4 h-4 fill-white" />
                            ) : (
                              <Play className="w-4 h-4 fill-white" />
                            )}
                          </div>

                          <div className="w-10 h-10 rounded overflow-hidden bg-spotify-elevated shrink-0">
                            {track.artworkUrl && (
                              <img
                                src={track.artworkUrl}
                                alt={track.title}
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>

                          <div className="flex flex-col min-w-0">
                            <span
                              className={`text-sm font-semibold truncate ${
                                isCurrent ? 'text-spotify-green' : 'text-white'
                              }`}
                            >
                              {track.title}
                            </span>
                            <span className="text-xs text-spotify-subtext truncate">
                              {track.artistName} · {avail.label}
                              {variantLabel ? ` · ${variantLabel}` : ''}
                            </span>
                          </div>
                        </button>

                        <div className="flex items-center gap-3 text-xs text-spotify-subtext pr-2 shrink-0">
                          {(unplayable || avail.kind === 'preview' || avail.kind === 'lookup') && avail.externalUrl && (
                            <a
                              href={avail.externalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
                            >
                              <span>Official</span>
                              <ExternalLink size={11} aria-hidden />
                            </a>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleLike(track);
                            }}
                            aria-label={(isLiked ? 'Unlike ' : 'Like ') + track.title}
                            aria-pressed={isLiked}
                            className={`focus-visible:opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity ${
                              isLiked ? 'opacity-100 text-spotify-green' : 'hover:text-white'
                            }`}
                          >
                            <Heart
                              className={`w-4 h-4 ${
                                isLiked ? 'fill-spotify-green' : ''
                              }`}
                            />
                          </button>
                          <span>{avail.kind === 'preview' ? 'Preview' : formatDuration(track.duration)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* All Tracks Grid */}
            <section className="flex flex-col gap-4 mt-4">
              <h2 className="text-xl font-bold text-white">All Results</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {results.tracks.map((track) => (
                  <TrackCard
                    key={track.id}
                    track={track}
                    queue={results.tracks}
                  />
                ))}
              </div>
            </section>
          </div>
          );
        })()}

        {/* Empty state when searching and no results */}
        {filter !== 'Playlists' && query.trim() && !visibleTracks.length && !isLoading && !failed && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <h3 className="text-xl font-bold text-white">
              {filter === 'Playable' && tracks.length > 0
                ? `No directly playable streams for "${query}"`
                : `No songs found for "${query}"`}
            </h3>
            <p className="text-spotify-subtext text-sm mt-2">
              {filter === 'Playable' && tracks.length > 0
                ? 'Switch to All to see official catalog metadata links, or upload your own file in Local files.'
                : 'Try another song title, artist name, or pasted link.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
