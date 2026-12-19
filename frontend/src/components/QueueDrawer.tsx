'use client';

import { ArrowUp, ArrowDown, ListMusic, Music, Trash2, X } from 'lucide-react';
import { usePlayerStore } from '../stores/usePlayerStore';
import type { UnifiedTrack } from '../types';
import PlayerDialog from './PlayerDialog';

function QueueTrack({ track }: { track: UnifiedTrack }) {
  return (
    <>
      <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded bg-spotify-elevated">
        {track.artworkUrl ? (
          <img src={track.artworkUrl} alt="" className="size-full object-cover" />
        ) : (
          <Music size={18} aria-hidden />
        )}
      </span>
      <span className="grid min-w-0 gap-1">
        <span className="truncate text-sm font-bold">{track.title}</span>
        <span className="truncate text-xs text-spotify-subtext">by {track.artistName}</span>
      </span>
    </>
  );
}

export default function QueueDrawer({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { currentTrack, queue, queueIndex, setTrack } = usePlayerStore();
  if (!isOpen) return null;

  const start = queueIndex + 1;
  const upcoming = queue.slice(start);
  function edit(index: number, step: -1 | 0 | 1) {
    usePlayerStore.setState((state) => {
      const next = state.queue.slice();
      if (
        index <= state.queueIndex ||
        index + step <= state.queueIndex ||
        index + step >= next.length ||
        next[index] !== queue[index]
      )
        return {};
      const [track] = next.splice(index, 1);
      if (step) next.splice(index + step, 0, track);
      return { queue: next };
    });
  }
  return (
    <PlayerDialog label="Play Queue" onClose={onClose} className="justify-end">
      <section className="flex w-full max-w-sm flex-col bg-spotify-base px-5 pt-[max(20px,env(safe-area-inset-top))] pb-[max(20px,env(safe-area-inset-bottom))] shadow-2xl">
        <header className="flex items-center justify-between border-b border-spotify-border pb-3">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <ListMusic className="text-spotify-green" size={20} /> Play Queue
          </h2>
          <button onClick={onClose} aria-label="Close queue" className="wl-icon-button">
            <X size={20} />
          </button>
        </header>
        <div className="wl-scroll overflow-y-auto py-4">
          {currentTrack && (
            <>
              <h3 className="mb-2 text-sm font-bold">Now Playing</h3>
              <div className="mb-6 flex items-center gap-3 rounded-lg bg-spotify-elevated p-2 text-spotify-green">
                <QueueTrack track={currentTrack} />
              </div>
            </>
          )}
          <h3 className="mb-2 text-sm font-bold">Next Up ({upcoming.length})</h3>
          {!upcoming.length && (
            <p className="text-sm text-spotify-subtext">
              No more tracks. Use a song’s menu to add it to the queue.
            </p>
          )}
          {upcoming.map((track, i) => (
            <div className="flex items-center" key={start + i}>
              <button
                onClick={() => {
                  setTrack(track, queue, start + i);
                  onClose();
                }}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-2 text-left hover:bg-spotify-hover"
              >
                <span className="sr-only">Play </span>
                <QueueTrack track={track} />
              </button>
              <button
                className="wl-icon-button disabled:opacity-30"
                aria-label={'Move up ' + track.title}
                disabled={!i}
                onClick={() => edit(start + i, -1)}
              >
                <ArrowUp size={16} />
              </button>
              <button
                className="wl-icon-button disabled:opacity-30"
                aria-label={'Move down ' + track.title}
                disabled={i === upcoming.length - 1}
                onClick={() => edit(start + i, 1)}
              >
                <ArrowDown size={16} />
              </button>
              <button
                className="wl-icon-button"
                aria-label={'Remove ' + track.title}
                onClick={() => edit(start + i, 0)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      </section>
    </PlayerDialog>
  );
}
