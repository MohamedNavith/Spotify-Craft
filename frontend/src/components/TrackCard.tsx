'use client';

import {
  catalogOnly,
  classifyTrackVariant,
  getTrackAvailability,
  trackVariantBadge,
} from '../lib/playbackSource';
import { ExternalLink, MoreHorizontal, Pause, Play } from 'lucide-react';
import { useRef, useState } from 'react';
import { addTrackToExistingPlaylist, getUserPlaylists, UserPlaylist } from '../lib/userPlaylists';
import { notify } from './InterfaceEffects';
import { usePlayerStore } from '../stores/usePlayerStore';
import { UnifiedTrack } from '../types';

interface TrackCardProps {
  track: UnifiedTrack;
  queue?: UnifiedTrack[];
}

export default function TrackCard({ track, queue }: TrackCardProps) {
  const currentTrack = usePlayerStore(state => state.currentTrack);
  const isPlaying = usePlayerStore(state => state.isPlaying);
  const setTrack = usePlayerStore(state => state.setTrack);
  const togglePlay = usePlayerStore(state => state.togglePlay);
  const addToQueue = usePlayerStore(state => state.addToQueue);
  const likedTrackIds = usePlayerStore(state => state.likedTrackIds);
  const toggleLike = usePlayerStore(state => state.toggleLike);
  const actions = useRef<HTMLDetailsElement>(null);
  const [destinations,setDestinations] = useState<UserPlaylist[]>([]);
  const isCurrent = currentTrack?.id === track.id;
  const isActive = isCurrent && isPlaying;
  const listing = catalogOnly(track);
  const availability = getTrackAvailability(track);
  const variantLabel = trackVariantBadge(
    classifyTrackVariant(track.title, track.artistName, track.albumName),
  );
  const actionLabel = listing ? `${track.title} · Catalog only` : `${isActive ? 'Pause' : 'Play'} ${track.title}`;
  const isLiked = likedTrackIds.has(track.id);

  function play() {
    if (isCurrent) togglePlay();
    else setTrack(track, queue?.filter(item => !catalogOnly(item)));
  }

  function dismissActions() {
    if (!actions.current) return;
    actions.current.open = false;
    actions.current.querySelector('summary')?.focus();
  }

  return (
    <article
      className="wl-card group relative grid min-w-0 gap-3 p-3"
      onContextMenu={event => {
        if (!actions.current) return;
        event.preventDefault();
        actions.current.open = true;
        actions.current.querySelector('button')?.focus();
      }}
    >
      <button type="button" disabled={listing} onClick={play} aria-label={listing ? undefined : actionLabel} title={actionLabel} className="grid gap-3 text-left min-w-0">
        <div className="relative aspect-square overflow-hidden rounded-[var(--wl-radius-sm)] bg-spotify-elevated">
          <span aria-hidden="true" className="absolute inset-0 grid place-items-center text-2xl font-bold text-spotify-subtext">W</span>
          {track.artworkUrl && (
            <img src={track.artworkUrl} alt="" loading="lazy" onError={event => { event.currentTarget.hidden = true; }}
              className="absolute inset-0 h-full w-full object-cover" />
          )}
          {!listing && <span data-current={isCurrent} className="wl-card-play absolute bottom-2 right-2 grid size-11 place-items-center rounded-full bg-spotify-green text-black shadow-lg">
            {isActive ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
          </span>}
        </div>
        <span className="grid min-w-0 gap-1">
          <span className={`wl-card-title truncate text-sm font-bold ${isCurrent ? 'text-spotify-green' : 'text-spotify-text'}`}>{track.title}</span>
          <span className="truncate text-xs text-spotify-subtext">{track.artistName}</span>
          <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-spotify-subtext">
            <span className={listing ? 'text-spotify-subtext' : 'text-spotify-green font-semibold'}>
              {availability.label}
            </span>
            {variantLabel && (
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-white/80">
                {variantLabel}
              </span>
            )}
          </span>
        </span>
      </button>
      {(listing || availability.kind === 'preview' || availability.kind === 'lookup') && availability.externalUrl && (
        <a
          href={availability.externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-spotify-green hover:underline w-fit"
        >
          <span>Open official link</span>
          <ExternalLink size={11} aria-hidden />
        </a>
      )}
      <details ref={actions} onToggle={event => { if (event.currentTarget.open) setDestinations(getUserPlaylists()); }} className="absolute right-2 top-4 z-10 w-[calc(100%-1rem)] max-w-36 pointer-events-none" onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }} onKeyDown={event => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          dismissActions();
        }
      }}>
        <summary aria-label={`More actions for ${track.title}`} title="Track actions"
          className="grid ml-auto mr-2 size-8 pointer-events-auto cursor-pointer list-none place-items-center rounded-full bg-black/75 text-white">
          <MoreHorizontal size={17} />
        </summary>
        <div className="absolute right-0 top-10 grid w-full pointer-events-auto rounded-lg border border-spotify-border bg-spotify-card p-1 text-xs text-spotify-text shadow-xl">
          {!listing && <button type="button" className="rounded p-2 text-left hover:bg-spotify-hover" onClick={() => {
            addToQueue(track);
            dismissActions();
            if (!currentTrack && window.matchMedia('(max-width: 767px)').matches) {
              usePlayerStore.getState().setIsQueueOpen(true);
            } else {
              notify('Added to queue');
            }
          }}>Add to queue</button>}
          {destinations.length > 0 && <label className="grid min-w-0 gap-1 p-2">Add to playlist
            <select aria-label="Choose playlist" className="min-w-0 rounded bg-spotify-base p-1" value="" onChange={event=>{
              const saved=addTrackToExistingPlaylist(event.target.value,track);
              dismissActions();
              notify(saved ? 'Saved to '+saved.title : 'Could not save track');
            }}><option value="" disabled>Choose playlist</option>
              {destinations.map(list=><option key={list.id} value={list.id}>{list.title}</option>)}
            </select>
          </label>}
          <button type="button" className="rounded p-2 text-left hover:bg-spotify-hover" onClick={() => {
            toggleLike(track);
            dismissActions();
            notify(isLiked ? 'Removed from Liked Songs' : 'Saved to Liked Songs');
          }}>{isLiked ? 'Unlike track' : 'Like track'}</button>
        </div>
      </details>
    </article>
  );
}
