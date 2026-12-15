'use client';

import PlaylistRow from '../../components/PlaylistRow';
import { curatedPlaylists } from '../../lib/playlistCatalog';
import { notify } from '../../components/InterfaceEffects';
import { artistPortrait } from '../../lib/artistPortrait';

import {
  ArrowDownToLine,
  ArrowUpDown,
  ChevronRight,
  Cloud,
  CloudOff,
  Disc3,
  Download,
  Grid,
  Heart,
  Loader2,
  Music,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  CloudSyncState,
  dismissLocalImportOffer,
  fetchCloudLibrary,
  flushCloudOutbox,
  getCloudSyncState,
  importGuestLibraryToCloud,
  subscribeCloudSync,
} from '../../lib/cloudLibrary';
import { getOfflineTracks } from '../../lib/offlineStorage';
import { searchOfficialMusic } from '../../lib/officialMusic';
import { deleteUserPlaylist, getLikedTracks, getUserPlaylists, UserPlaylist } from '../../lib/userPlaylists';
import { useAuthStore } from '../../stores/useAuthStore';
import { usePlayerStore } from '../../stores/usePlayerStore';

const CURATED_ALBUMS = [
  {
    title: 'Aashiqui 2',
    artist: 'Mithoon, Ankit Tiwari',
    year: '2013',
    coverArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/bf/fb/11/bffb111e-b834-c360-1e5b-b98a0033faea/8902894358899.jpg/600x600bb.jpg',
    query: 'Aashiqui 2 songs',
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
    query: 'Sabrina Carpenter Taste Espresso',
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
    query: 'Rockstar AR Rahman',
  },
];

const LIBRARY_ARTISTS = [
  {
    name: 'Anirudh Ravichander',
    listeners: '28.4M monthly listeners',
    image: artistPortrait('anirudh-ravichander'),
  },
  {
    name: 'A.R. Rahman',
    listeners: '32.1M monthly listeners',
    image: artistPortrait('a-r-rahman'),
  },
  {
    name: 'Arijit Singh',
    listeners: '44.8M monthly listeners',
    image: artistPortrait('arijit-singh'),
  },
  {
    name: 'Taylor Swift',
    listeners: '104.2M monthly listeners',
    image: artistPortrait('taylor-swift'),
  },
  {
    name: 'Billie Eilish',
    listeners: '98.5M monthly listeners',
    image: artistPortrait('billie-eilish'),
  },
  {
    name: 'Bruno Mars',
    listeners: '110.3M monthly listeners',
    image: artistPortrait('bruno-mars'),
  },
  {
    name: 'Sabrina Carpenter',
    listeners: '86.7M monthly listeners',
    image: artistPortrait('sabrina-carpenter'),
  },
  {
    name: 'The Weeknd',
    listeners: '118.0M monthly listeners',
    image: artistPortrait('the-weeknd'),
  },
  {
    name: 'Diljit Dosanjh',
    listeners: '24.9M monthly listeners',
    image: artistPortrait('diljit-dosanjh'),
  },
  {
    name: 'Karan Aujla',
    listeners: '18.2M monthly listeners',
    image: artistPortrait('karan-aujla'),
  },
];


export default function LibraryPage() {
  const router = useRouter();
  const [filter, setFilter] = useState<'all' | 'playlists' | 'artists' | 'albums'>('all');
  const [userPlaylists, setUserPlaylists] = useState<UserPlaylist[]>([]);
  const [likedTracks, setLikedTracks] = useState<any[]>([]);
  const [searchFilter, setSearchFilter] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [cloudSync, setCloudSync] = useState<CloudSyncState>(() => getCloudSyncState());
  const [importingLocal, setImportingLocal] = useState(false);
  const [importErr, setImportErr] = useState('');

  const { setIsCreateSheetOpen, setIsSpotifyImportOpen, setTrack } = usePlayerStore();
  const { user, isAuthenticated } = useAuthStore();

  useEffect(() => {
    return subscribeCloudSync(setCloudSync);
  }, []);

  useEffect(() => {
    setUserPlaylists(getUserPlaylists());
    setLikedTracks(getLikedTracks());

    const handleUpdate = () => {
      setUserPlaylists(getUserPlaylists());
      setLikedTracks(getLikedTracks());
    };

    window.addEventListener('wavelength_playlists_updated', handleUpdate);
    window.addEventListener('wavelength_liked_tracks_updated', handleUpdate);
    return () => {
      window.removeEventListener('wavelength_playlists_updated', handleUpdate);
      window.removeEventListener('wavelength_liked_tracks_updated', handleUpdate);
    };
  }, [user?.id]);

  const handlePlayQuery = async (key: string, queryText: string) => {
    try {
      setLoadingKey(key);
      const tracks = await searchOfficialMusic(queryText, 25);
      if (tracks.length > 0) {
        setTrack(tracks[0], tracks);
      }
    } catch (err) {
      console.error('Failed to load tracks for library item:', err);
    } finally {
      setLoadingKey(null);
    }
  };

  const filteredPlaylists = userPlaylists.filter((p) =>
    p.title.toLowerCase().includes(searchFilter.toLowerCase()),
  );
  const filteredArtists = LIBRARY_ARTISTS.filter((a) =>
    a.name.toLowerCase().includes(searchFilter.toLowerCase()),
  );
  const filteredAlbums = CURATED_ALBUMS.filter((al) =>
    al.title.toLowerCase().includes(searchFilter.toLowerCase()) ||
    al.artist.toLowerCase().includes(searchFilter.toLowerCase()),
  );

  return (
    <div className="min-h-full bg-spotify-base text-spotify-text p-4 md:p-8 select-none pb-28">
      {/* Top Header: Avatar, Your Library, Search, Plus (+) */}
      <div className="flex items-center justify-between mb-4 pt-1">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full overflow-hidden bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-xs font-bold shadow-md">
            {isAuthenticated && user ? (user.username || user.displayName).charAt(0).toUpperCase() : 'W'}
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">Your Library</h1>
        </div>

        <div className="flex items-center gap-2">
          {isSearchOpen ? (
            <div className="flex items-center gap-1.5 bg-[#242424] px-2.5 py-1 rounded-full border border-white/10">
              <Search className="w-3.5 h-3.5 text-spotify-subtext" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search library..."
                className="bg-transparent text-white text-xs outline-none w-28 md:w-40"
                autoFocus
              />
              <button
                onClick={() => {
                  setIsSearchOpen(false);
                  setSearchFilter('');
                }}
                className="text-spotify-subtext hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setIsSearchOpen(true)}
              className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
              title="Search Library"
            >
              <Search className="w-5 h-5" />
            </button>
          )}

          <button
            onClick={() => setIsCreateSheetOpen(true)}
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
            title="Create Playlist"
          >
            <Plus className="w-6 h-6 stroke-[2]" />
          </button>
        </div>
      </div>

      {/* Account & Cloud Sync Banner */}
      {isAuthenticated && user ? (
        <div className="flex flex-col gap-3 mb-4">
          <div
            className={`rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
              cloudSync.status === 'error' || cloudSync.status === 'offline'
                ? 'bg-amber-950/50 border-amber-500/40'
                : 'bg-white/5 border-white/10'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {cloudSync.status === 'error' || cloudSync.status === 'offline' ? (
                <CloudOff className="w-4 h-4 text-amber-400 shrink-0" />
              ) : (
                <Cloud className="w-4 h-4 text-spotify-green shrink-0" />
              )}
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-bold text-white">
                  @{user.username} ·{' '}
                  {cloudSync.status === 'syncing'
                    ? 'Syncing library...'
                    : cloudSync.status === 'offline'
                      ? `Offline (${cloudSync.pendingCount} pending)`
                      : cloudSync.status === 'error'
                        ? 'Save failed — tap Retry Sync'
                        : cloudSync.pendingCount > 0
                          ? `Saving ${cloudSync.pendingCount} change(s)...`
                          : 'Private Cloud Library Synced'}
                </span>
                {cloudSync.error && (
                  <span className="text-[11px] text-amber-200">{cloudSync.error}</span>
                )}
              </div>
            </div>
            {(cloudSync.status === 'error' ||
              cloudSync.status === 'offline' ||
              cloudSync.pendingCount > 0) && (
              <button
                type="button"
                onClick={async () => {
                  if (cloudSync.pendingCount > 0) {
                    await flushCloudOutbox(user.id);
                  } else {
                    await fetchCloudLibrary(user.id);
                  }
                }}
                disabled={cloudSync.status === 'syncing'}
                className="px-3 py-1.5 rounded-full bg-white text-black text-xs font-bold flex items-center gap-1.5 shrink-0 disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${cloudSync.status === 'syncing' ? 'animate-spin' : ''}`}
                />
                <span>Retry Sync</span>
              </button>
            )}
          </div>

          {cloudSync.pendingLocalImport && (
            <div className="rounded-2xl bg-spotify-green/10 border border-spotify-green/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <UploadCloud className="w-5 h-5 text-spotify-green shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-white">
                    Import device library into @{user.username}
                  </p>
                  <p className="text-[11px] text-[#b3b3b3]">
                    Found {cloudSync.pendingLocalImport.likesCount} liked song(s) and{' '}
                    {cloudSync.pendingLocalImport.playlistsCount} local playlist(s). Safe to retry; existing cloud tracks stay preserved.
                  </p>
                  {importErr && <p className="text-[11px] text-red-300 mt-1">{importErr}</p>}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={importingLocal}
                  onClick={async () => {
                    setImportErr('');
                    setImportingLocal(true);
                    const res = await importGuestLibraryToCloud(user.id);
                    setImportingLocal(false);
                    if (res.success) {
                      notify(
                        `Imported ${res.importedLikes} likes and ${res.importedPlaylists} playlists.`,
                      );
                    } else {
                      setImportErr(
                        res.message || 'Import interrupted. Local and cloud libraries kept safe.',
                      );
                    }
                  }}
                  className="px-4 py-1.5 rounded-full bg-spotify-green text-black text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {importingLocal ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>
                    {importingLocal ? 'Importing...' : importErr ? 'Retry Import' : 'Import Local Library'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => dismissLocalImportOffer(user.id)}
                  className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs text-white"
                >
                  Skip
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-[#181818] border border-white/10 p-3.5 mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-white">Device-only Library</p>
            <p className="text-[11px] text-[#b3b3b3]">
              Sign in with your account to back up liked songs and ordered playlists to the cloud.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-bold"
            >
              Log in
            </Link>
            <Link
              href="/register"
              className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold"
            >
              Sign up
            </Link>
          </div>
        </div>
      )}

      {/* Filter Pills */}
      <div className="flex items-center gap-2 mb-4 overflow-x-auto no-scrollbar">
        {(['all', 'playlists', 'artists', 'albums'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`px-4 py-1.5 rounded-full text-xs font-bold capitalize transition-all shrink-0 ${
              filter === tab
                ? 'bg-white text-black'
                : 'bg-[#232323] hover:bg-[#2a2a2a] text-white'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* "Create Custom Playlist / Add Desired Songs" Banner */}
      <div
        onClick={() => setIsCreateSheetOpen(true)}
        className="w-full bg-gradient-to-r from-spotify-green/20 via-spotify-card to-black border border-spotify-green/40 hover:border-spotify-green rounded-2xl p-4 flex items-center justify-between mb-3 cursor-pointer active:scale-[0.99] transition-all shadow-xl group"
      >
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-spotify-green text-black flex items-center justify-center shrink-0 shadow-lg group-hover:scale-105 transition-transform">
            <Plus className="w-6 h-6 stroke-[3]" />
          </div>
          <div className="flex flex-col">
            <h3 className="text-sm font-black text-white group-hover:text-spotify-green transition-colors">
              Create Playlist &bull; Add Your Desired Songs
            </h3>
            <span className="text-xs text-[#b3b3b3]">
              Search and add any song, singer, or album directly to your library
            </span>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-white/50 group-hover:text-white transition-colors" />
      </div>

      {/* "Import your music from other apps" Banner */}
      <div
        onClick={() => setIsSpotifyImportOpen(true)}
        className="w-full bg-[#181818] hover:bg-[#202020] border border-white/5 rounded-2xl p-4 flex items-center justify-between mb-6 cursor-pointer active:scale-[0.99] transition-all shadow-md"
      >
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-white shrink-0">
            <Download className="w-5 h-5 text-spotify-green" />
          </div>
          <div className="flex flex-col">
            <h3 className="text-sm font-bold text-white">Import your music from other apps</h3>
            <span className="text-xs text-[#b3b3b3]">Sync Spotify, Apple Music & local files</span>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-white/50" />
      </div>

      {/* Recents row */}
      <div className="flex items-center justify-between mb-4 text-[#b3b3b3] text-xs font-semibold">
        <div className="flex items-center gap-1.5 hover:text-white cursor-pointer">
          <ArrowUpDown className="w-3.5 h-3.5" />
          <span>Recents</span>
        </div>
      </div>

      {/* Library Items List */}
      <div className="flex flex-col gap-1">
        {/* Playlists Section */}
        {(filter === 'all' || filter === 'playlists') && (
          <>
            {/* Pinned: Liked Songs */}
            <button
              id="liked-songs"
              type="button"
              onClick={() => router.push('/playlist?id=liked')}
              className="w-full text-left flex items-center gap-4 p-2.5 rounded-xl hover:bg-white/5 transition-colors group cursor-pointer"
            >
              <div className="w-14 h-14 rounded-lg bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-500 flex items-center justify-center text-white shrink-0 shadow-md group-hover:scale-105 transition-transform">
                <Heart className="w-6 h-6 fill-white" />
              </div>
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-white text-base font-bold truncate group-hover:text-spotify-green transition-colors">
                  Liked Songs
                </span>
                <span className="text-xs text-[#b3b3b3] flex items-center gap-1 mt-0.5">
                  <span className="text-spotify-green font-bold">📌 Pinned</span> &bull; {likedTracks.length > 0 ? `${likedTracks.length} songs` : 'Like a song to add it here'}
                </span>
              </div>
            </button>

            {/* Pinned: Downloaded Songs */}
            <button
              type="button"
              onClick={async () => {
                const offTracks = await getOfflineTracks();
                if (offTracks.length > 0) {
                  setTrack(offTracks[0], offTracks);
                } else {
                  notify('No downloads yet. Save a track with the download button.');
                }
              }}
              className="w-full text-left flex items-center gap-4 p-2.5 rounded-xl hover:bg-white/5 transition-colors group cursor-pointer"
            >
              <div className="w-14 h-14 rounded-lg bg-gradient-to-br from-emerald-600 to-teal-800 flex items-center justify-center text-white shrink-0 shadow-md">
                <ArrowDownToLine className="w-6 h-6 text-white" />
              </div>
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-white text-base font-bold truncate group-hover:text-spotify-green transition-colors">
                  Downloaded Songs
                </span>
                <span className="text-xs text-[#b3b3b3] flex items-center gap-1 mt-0.5">
                  <span className="text-spotify-green font-bold">📌 Pinned</span> • Offline Storage
                </span>
              </div>
            </button>

            {filteredPlaylists.map(list => (
                <div key={list.id} className="flex items-center gap-1">
                  <div className="min-w-0 flex-1"><PlaylistRow list={{...list,description:list.description || 'Your playlist'}} /></div>
                  <button type="button" aria-label={'Delete ' + list.title} title="Delete playlist" className="wl-icon-button"
                    onClick={() => { if (window.confirm('Delete ' + list.title + ' from your library?')) deleteUserPlaylist(list.id); }}>
                    <Trash2 size={16}/>
                  </button>
                </div>
              ))}
              {curatedPlaylists.filter(list => list.title.toLowerCase().includes(searchFilter.toLowerCase())).map(list =>
                <PlaylistRow key={list.id} list={list}/>
              )}
          </>
        )}

        {/* Artists Section */}
        {(filter === 'all' || filter === 'artists') && (
          <>
            {filter === 'all' && (
              <div className="pt-4 pb-1 px-2 text-xs font-bold text-spotify-subtext uppercase tracking-wider">
                Artists
              </div>
            )}
            {filteredArtists.map((artist) => (
              <div
                key={artist.name}
                onClick={() => handlePlayQuery(`artist-${artist.name}`, artist.name)}
                className="flex items-center gap-4 p-2.5 rounded-xl hover:bg-white/5 transition-colors group cursor-pointer"
              >
                <div className="relative w-14 h-14 rounded-full overflow-hidden bg-neutral-800 shrink-0 border border-white/10 shadow-md">
                  <img
                    src={artist.image}
                    alt={artist.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                  {loadingKey === `artist-${artist.name}` && (
                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                      <Disc3 className="w-6 h-6 text-spotify-green animate-spin" />
                    </div>
                  )}
                </div>

                <div className="flex flex-col min-w-0 flex-1">
                  <span className="text-white text-base font-bold truncate group-hover:text-spotify-green transition-colors">
                    {artist.name}
                  </span>
                  <span className="text-xs text-[#b3b3b3] truncate mt-0.5">
                    Artist • {artist.listeners}
                  </span>
                </div>
              </div>
            ))}
          </>
        )}

        {/* Albums Section */}
        {(filter === 'all' || filter === 'albums') && (
          <>
            {filter === 'all' && (
              <div className="pt-4 pb-1 px-2 text-xs font-bold text-spotify-subtext uppercase tracking-wider">
                Albums
              </div>
            )}
            {filteredAlbums.map((album) => (
              <div
                key={album.title}
                onClick={() => handlePlayQuery(`album-${album.title}`, album.query)}
                className="flex items-center gap-4 p-2.5 rounded-xl hover:bg-white/5 transition-colors group cursor-pointer"
              >
                <div className="relative w-14 h-14 rounded-lg overflow-hidden bg-neutral-800 shrink-0 border border-white/10 shadow-md">
                  <img
                    src={album.coverArt}
                    alt={album.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                  {loadingKey === `album-${album.title}` && (
                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                      <Disc3 className="w-6 h-6 text-spotify-green animate-spin" />
                    </div>
                  )}
                </div>

                <div className="flex flex-col min-w-0 flex-1">
                  <span className="text-white text-base font-bold truncate group-hover:text-spotify-green transition-colors">
                    {album.title}
                  </span>
                  <span className="text-xs text-[#b3b3b3] truncate mt-0.5">
                    Album • {album.artist} • {album.year}
                  </span>
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
