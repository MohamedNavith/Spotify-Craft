'use client';

import { withApplePreviews } from '../../lib/api';
import { catalogOnly, getTrackAvailability } from '../../lib/playbackSource';
import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ListMusic,
  Minus,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Suspense, useEffect, useState } from 'react';
import { PlaylistSummary, localPlaylists, loadPublicPlaylist } from '../../lib/playlistCatalog';
import {
  addTrackToExistingPlaylist,
  createCustomUserPlaylist,
  deleteUserPlaylist,
  getUserPlaylists,
  removeTrackFromExistingPlaylist,
  renameUserPlaylist,
  reorderUserPlaylistTracks,
} from '../../lib/userPlaylists';
import { useSongSearch } from '../../lib/useSongSearch';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { notify } from '../../components/InterfaceEffects';
import CatalogSkeleton from '../../components/CatalogSkeleton';

function Collection({ id }: { id: string }) {
  const router = useRouter();
  const [limit, setLimit] = useState(75);
  useEffect(() => setLimit(75), [id]);
  const [list, setList] = useState<PlaylistSummary>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const result = useSongSearch(query, 8);
  const setTrack = usePlayerStore((s) => s.setTrack);
  const queueIndex = usePlayerStore((state) => state.queueIndex);
  const queue = usePlayerStore((state) => state.queue);
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const togglePlay = usePlayerStore((state) => state.togglePlay);

  useEffect(() => {
    const abort = new AbortController();
    let lookup: AbortController | undefined;
    const refresh = () => {
      lookup?.abort();
      const local = localPlaylists().find((p) => p.id === id);
      setList(local);
      if (!local?.tracks?.length) return;
      lookup = new AbortController();
      const { signal } = lookup;
      void withApplePreviews(local.tracks, signal).then(tracks => {
        if (!signal.aborted) setList({ ...local, tracks });
      }).catch(() => { /* The saved playlist is still available offline. */ });
    };
    const remoteId = /^jamendo-(?:list|mix)-(.+)$/.exec(id);
    if (remoteId) {
      setLoading(true);
      setError(false);
      loadPublicPlaylist(id, abort.signal)
        .then((value) => {
          if (!abort.signal.aborted) setList(value);
        })
        .catch(() => {
          if (!abort.signal.aborted) setError(true);
        })
        .finally(() => {
          if (!abort.signal.aborted) setLoading(false);
        });
      return () => abort.abort();
    }
    refresh();
    setLoading(false);
    const events = ['storage', 'wavelength_playlists_updated', 'wavelength_liked_tracks_updated'];
    events.forEach((e) => window.addEventListener(e, refresh));
    return () => {
      lookup?.abort();
      events.forEach((e) => window.removeEventListener(e, refresh));
    };
  }, [id, attempt]);

  if (loading) return <CatalogSkeleton label="Loading playlist" />;
  if (error)
    return (
      <div role="alert">
        Playlist unavailable. <button onClick={() => setAttempt((n) => n + 1)}>Try again</button>
      </div>
    );
  if (!list)
    return (
      <div>
        <h1 className="wl-heading">Playlist unavailable</h1>
        <Link href="/library">Back to library</Link>
      </div>
    );

  const tracks = list.tracks || [];
  const playable = tracks.filter((track) => !catalogOnly(track));
  const activeQueue =
    !!currentTrack &&
    ((playable.length === queue.length && playable.every((track, index) => track.id === queue[index].id)) ||
      (tracks.length === queue.length && tracks.every((track, index) => track.id === queue[index].id)));
  const playingList = activeQueue && isPlaying;
  const editable = getUserPlaylists().some((p) => p.id === id);

  const startPlaylistPlayback = () => {
    if (activeQueue) {
      togglePlay();
      return;
    }
    const firstPlayableIndex = tracks.findIndex((track) => !catalogOnly(track));
    if (firstPlayableIndex < 0) return;
    const skippedCount = tracks.length - playable.length;
    if (skippedCount > 0) {
      notify(
        `Playing available tracks (${skippedCount} catalog-only ${skippedCount === 1 ? 'track' : 'tracks'} skipped in queue).`,
      );
    }
    setTrack(tracks[firstPlayableIndex], tracks, firstPlayableIndex);
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = renameUserPlaylist(id, titleDraft, descDraft);
    if (updated) {
      setRenaming(false);
      notify(`Renamed playlist to "${updated.title}"`);
    } else {
      notify('Enter a valid playlist name.');
    }
  };

  return (
    <>
      <Link href="/library" className="text-sm text-spotify-subtext">
        Your library
      </Link>
      <header className="wl-collection-header">
        <div className="wl-collection-cover">
          <ListMusic size={48} />
          {(list.coverArt || tracks[0]?.artworkUrl) && (
            <img
              src={list.coverArt || tracks[0]?.artworkUrl || ''}
              alt=""
              onError={(event) => {
                event.currentTarget.hidden = true;
              }}
            />
          )}
        </div>
        <div className="min-w-0 grid gap-2 flex-1">
          <span className="text-xs font-bold uppercase tracking-widest text-spotify-subtext">
            {id === 'liked' ? 'Private Collection' : 'Playlist'}
          </span>

          {renaming ? (
            <form onSubmit={handleRenameSubmit} className="grid gap-2 max-w-md">
              <input
                type="text"
                aria-label="Playlist name"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                required
                className="bg-white/10 border border-white/20 rounded-xl px-3 py-1.5 text-lg font-bold text-white outline-none focus:border-spotify-green"
                autoFocus
              />
              <input
                type="text"
                aria-label="Playlist description"
                value={descDraft}
                onChange={(e) => setDescDraft(e.target.value)}
                placeholder="Optional description"
                className="bg-white/5 border border-white/10 rounded-xl px-3 py-1 text-xs text-white outline-none focus:border-spotify-green"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="flex items-center gap-1 rounded-full bg-spotify-green px-3.5 py-1 text-xs font-bold text-black"
                >
                  <Check size={14} /> Save name
                </button>
                <button
                  type="button"
                  onClick={() => setRenaming(false)}
                  className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs text-white"
                >
                  <X size={14} /> Cancel
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="wl-heading break-words font-bold">{list.title}</h1>
                {editable && (
                  <button
                    type="button"
                    aria-label="Rename playlist"
                    onClick={() => {
                      setTitleDraft(list.title);
                      setDescDraft(list.description || '');
                      setRenaming(true);
                    }}
                    className="p-1.5 rounded-full hover:bg-white/10 text-spotify-subtext hover:text-white transition-colors"
                    title="Rename playlist"
                  >
                    <Pencil size={15} />
                  </button>
                )}
              </div>
              <p className="text-sm text-spotify-subtext">
                {list.description} · {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'}
              </p>
            </>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              disabled={!playable.length}
              onClick={startPlaylistPlayback}
              className="flex w-fit items-center gap-2 rounded-full bg-spotify-green px-5 py-2 text-sm font-bold text-black disabled:opacity-50"
            >
              {playingList ? <Pause size={16} /> : <Play size={16} />}
              {playingList
                ? 'Pause playlist'
                : !playable.length && tracks.length
                  ? 'Catalog only'
                  : 'Play playlist'}
            </button>

            {editable && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete playlist"
                className="flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-red-600/80 px-4 py-2 text-xs font-bold text-white transition-colors"
              >
                <Trash2 size={14} /> Delete playlist
              </button>
            )}

            {editable && confirmDelete && (
              <div className="flex items-center gap-1.5 bg-red-950/70 border border-red-500/40 rounded-full px-3 py-1">
                <span className="text-xs text-red-200 font-semibold">Delete?</span>
                <button
                  type="button"
                  onClick={() => {
                    deleteUserPlaylist(id);
                    notify(`Deleted "${list.title}"`);
                    router.push('/library');
                  }}
                  className="px-2.5 py-1 rounded-full bg-red-600 text-white text-xs font-bold"
                >
                  Confirm delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-1 rounded-full text-xs text-white/80 hover:text-white"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          {!editable && id !== 'liked' && (
            <button
              className="w-fit text-sm text-spotify-green"
              onClick={() => {
                try {
                  const saved = createCustomUserPlaylist(list.title, tracks, list.description);
                  notify('Saved to your library');
                  router.push('/playlist?id=' + encodeURIComponent(saved.id));
                } catch {
                  notify('Could not save this playlist');
                }
              }}
            >
              Save a copy to library
            </button>
          )}
        </div>
      </header>
      {tracks.length > playable.length && (
        <p className="text-sm text-spotify-subtext">
          Catalog-only tracks can be saved. Playback skips them until a stream is available.
        </p>
      )}
      <ol>
        {tracks.slice(0, limit).map((track, index) => {
          const isUnplayable = catalogOnly(track);
          const avail = getTrackAvailability(track);
          const isTrackCurrent = currentTrack?.id === track.id;
          return (
            <li key={`${track.id}-${index}`} className="flex items-center border-b border-spotify-border/40">
              <span aria-hidden="true" className="w-6 text-center text-xs text-spotify-subtext">
                {index + 1}
              </span>
              <button
                disabled={isUnplayable}
                className="wl-list-row flex-1 text-left disabled:cursor-default"
                onClick={() =>
                  activeQueue && queueIndex === index ? togglePlay() : setTrack(track, tracks, index)
                }
                aria-current={isTrackCurrent ? 'true' : undefined}
              >
                <span className="sr-only">
                  {isUnplayable ? '' : isTrackCurrent && isPlaying ? 'Pause ' : 'Play '}
                </span>
                <span className="min-w-0">
                  <strong
                    className={
                      isTrackCurrent
                        ? 'block truncate text-spotify-green'
                        : 'block truncate'
                    }
                  >
                    {track.title}
                  </strong>
                  <span className="text-xs text-spotify-subtext">
                    {track.artistName}
                    {isUnplayable && ' · Catalog only'}
                    {(avail.kind === 'preview' || avail.kind === 'lookup') && ' · ' + avail.label}
                  </span>
                </span>
              </button>
              {(isUnplayable || avail.kind === 'preview' || avail.kind === 'lookup') && avail.externalUrl && (
                <a
                  href={avail.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mr-2 inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20 shrink-0"
                >
                  <span>Official link</span>
                  <ExternalLink size={11} aria-hidden />
                </a>
              )}
              {editable && (
                <div className="flex items-center gap-0.5 pr-1">
                  <button
                    type="button"
                    disabled={index === 0}
                    className="wl-icon-button disabled:opacity-30"
                    aria-label={'Move up ' + track.title}
                    title="Move up"
                    onClick={() => {
                      reorderUserPlaylistTracks(id, index, index - 1);
                    }}
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    disabled={index === tracks.length - 1}
                    className="wl-icon-button disabled:opacity-30"
                    aria-label={'Move down ' + track.title}
                    title="Move down"
                    onClick={() => {
                      reorderUserPlaylistTracks(id, index, index + 1);
                    }}
                  >
                    <ArrowDown size={15} />
                  </button>
                  <button
                    type="button"
                    className="wl-icon-button"
                    aria-label={'Remove ' + track.title}
                    onClick={() => {
                      const updated = removeTrackFromExistingPlaylist(id, track.id);
                      notify(updated ? 'Track removed' : 'Could not save this change');
                    }}
                  >
                    <Minus size={16} />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {limit < tracks.length && (
        <button className="wl-filter" onClick={() => setLimit((n) => n + 75)}>
          Show more tracks ({tracks.length - limit} left)
        </button>
      )}
      {!tracks.length && (
        <p className="text-spotify-subtext">
          {editable ? 'Add the first song below.' : 'No tracks available in this playlist.'}
        </p>
      )}
      {editable && (
        <section className="grid gap-3">
          <label htmlFor="playlist-song" className="text-xl font-bold">
            Add songs
          </label>
          <input
            id="playlist-song"
            placeholder="Song or artist"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="wl-search-field"
          />
          {result.tracks.map((track) => (
            <button
              key={track.id}
              disabled={tracks.some((t) => t.id === track.id)}
              className="wl-list-row text-left disabled:opacity-60"
              onClick={() => {
                notify(addTrackToExistingPlaylist(id, track) ? 'Added to playlist' : 'Could not save track');
              }}
            >
              <Plus size={16} />
              <span>
                {track.title} · {track.artistName}
              </span>
            </button>
          ))}
          {query && !result.tracks.length && (
            <p role="status">{result.loading ? 'Searching…' : 'No songs found.'}</p>
          )}
        </section>
      )}
    </>
  );
}

function PlaylistRoute() {
  const id = useSearchParams().get('id') || '';
  return <Collection key={id} id={id} />;
}

export default function PlaylistPage() {
  return (
    <div className="grid gap-6 p-4 text-spotify-text md:p-8">
      <Suspense fallback={<CatalogSkeleton label="Loading playlist" />}>
        <PlaylistRoute />
      </Suspense>
    </div>
  );
}
