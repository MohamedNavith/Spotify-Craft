import { notify } from '../lib/notice';
import { playsFromSource } from '../lib/offlineStorage';
import { getLikedTracks, saveLikedTrack, removeLikedTrack } from '../lib/userPlaylists';
import { create } from 'zustand';
import { resolveVideoIdAsync } from '../lib/dynamicResolver';
import {
  getCachedMasterAudio,
  resolveMasterAudioStream,
} from '../lib/masterAudioResolver';
import { resolveVideoId } from '../lib/videoResolver';
import { AudioStreamDetails, StreamingQuality, UnifiedPlayback, UnifiedTrack } from '../types';

export type RepeatMode = 'off' | 'all' | 'one';
export type PlaybackMode = 'full' | 'preview';
export type VerciStyle =
  | 'constellation'
  | 'conversations'
  | 'native'
  | 'spicetify'
  | 'kinetic'
  | 'canvas'
  | 'fisheye'
  | 'minimal';
export type NativeDesignVariant = 'mixed' | 'money' | 'map' | 'notifications';

interface PlayerState {
  currentTrack: UnifiedTrack | null;
  playback: UnifiedPlayback | null;
  isPlaying: boolean;
  queue: UnifiedTrack[];
  queueIndex: number;
  history: UnifiedTrack[];
  volume: number;
  isMuted: boolean;
  progress: number;
  duration: number;
  seekTarget: number | null;
  isShuffled: boolean;
  repeatMode: RepeatMode;
  playbackNonce: number;
  playbackMode: PlaybackMode;
  isNowPlayingVideoOpen: boolean;
  isSpotifyImportOpen: boolean;
  isShareModalOpen: boolean;
  shareTrack: UnifiedTrack | null;
  isCreateSheetOpen: boolean;
  isExpandedNowPlaying: boolean;
  isNowPlayingViewOpen: boolean;
  dynamicVideoId: string | null;
  likedTrackIds: Set<string>;
  downloadedTrackIds: Set<string>;
  isSleepTimerModalOpen: boolean;
  sleepTimerMinutes: number | null; // e.g. 5, 10, 15, 30, 45, 60, or -1 for end of track
  sleepTimerEndTime: number | null; // epoch timestamp ms when timer expires
  isDiscordModalOpen: boolean;
  isVerciOpen: boolean;
  verciStyle: VerciStyle;
  verciNativeVariant: NativeDesignVariant;
  verciLockscreenOverlay: boolean;
  isLumnGlowEnabled: boolean;
  isDynamicIslandVisible: boolean;
  isCanvasModeEnabled: boolean;
  streamingQuality: StreamingQuality;
  audioStreamDetails: AudioStreamDetails | null;
  isQualityModalOpen: boolean;
  isLyricsOpen: boolean;
  isQueueOpen: boolean;
  isEqualizerOpen: boolean;
  lyricsSyncOffset: number;
  tabHistory: string[];

  // Actions
  setTrack: (track: UnifiedTrack, queue?: UnifiedTrack[], position?: number) => void;
  setPlayback: (playback: UnifiedPlayback | null) => void;
  setIsPlaying: (isPlaying: boolean) => void;
  togglePlay: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  seek: (seconds: number) => void;
  clearSeek: () => void;
  fastForward: (seconds: number) => void;
  setProgress: (seconds: number) => void;
  setDuration: (seconds: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setRepeatMode: (mode: RepeatMode) => void;
  hydratePlayer: () => void;
  togglePlaybackMode: () => void;
  toggleNowPlayingVideo: () => void;
  setIsSpotifyImportOpen: (open: boolean) => void;
  openShareModal: (track?: UnifiedTrack) => void;
  closeShareModal: () => void;
  setIsCreateSheetOpen: (open: boolean) => void;
  setIsExpandedNowPlaying: (open: boolean) => void;
  toggleNowPlayingView: () => void;
  setIsNowPlayingViewOpen: (open: boolean) => void;
  setDynamicVideoId: (id: string | null) => void;
  toggleLike: (track: UnifiedTrack) => void;
  markTrackDownloaded: (id: string) => void;
  unmarkTrackDownloaded: (id: string) => void;
  addToQueue: (track: UnifiedTrack) => void;
  openSleepTimerModal: () => void;
  closeSleepTimerModal: () => void;
  setSleepTimer: (minutes: number | null) => void;
  setIsDiscordModalOpen: (open: boolean) => void;
  setIsVerciOpen: (open: boolean) => void;
  setVerciStyle: (style: VerciStyle) => void;
  setVerciNativeVariant: (variant: NativeDesignVariant) => void;
  setVerciLockscreenOverlay: (enabled: boolean) => void;
  toggleLumnGlow: () => void;
  toggleDynamicIsland: () => void;
  setIsDynamicIslandVisible: (visible: boolean) => void;
  toggleCanvasMode: () => void;
  setIsCanvasModeEnabled: (enabled: boolean) => void;
  setStreamingQuality: (quality: StreamingQuality) => void;
  setAudioStreamDetails: (details: AudioStreamDetails | null) => void;
  setIsQualityModalOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  setIsLyricsOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  setIsQueueOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  setIsEqualizerOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  setLyricsSyncOffset: (offset: number) => void;
  pushTabHistory: (path: string, search?: string) => void;
  popTabHistory: (currentRoute?: string) => string | null;
  syncTabHistoryOnPop: (path: string, search?: string) => void;
}

const getInitialHistory = (): UnifiedTrack[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem('wavelength_listening_history');
    const tracks = raw ? JSON.parse(raw) : [];
    return Array.isArray(tracks) ? tracks.filter(track =>
      typeof track?.id === 'string' && typeof track.title === 'string' &&
      typeof track.artistName === 'string' && !track.streamUrl?.startsWith('blob:')
    ) : [];
  } catch {
    return [];
  }
};

export function normalizeAppRoute(rawPath: string | null | undefined, rawSearch?: string | null): string {
  let pathPart = (rawPath || '/').trim();
  if (pathPart === '/Spotify-Craft' || pathPart.startsWith('/Spotify-Craft/')) {
    pathPart = pathPart.slice('/Spotify-Craft'.length) || '/';
  }
  const qIdx = pathPart.indexOf('?');
  let queryPart = (rawSearch || '').trim();
  if (qIdx !== -1) {
    if (!queryPart) queryPart = pathPart.slice(qIdx);
    pathPart = pathPart.slice(0, qIdx);
  }
  pathPart = pathPart.replace(/\/+$/, '') || '/';
  if (queryPart && !queryPart.startsWith('?')) queryPart = `?${queryPart}`;
  if (queryPart === '?') queryPart = '';
  return `${pathPart}${queryPart}`;
}

const preCacheNextTrack = (
  queue: UnifiedTrack[],
  index: number,
  repeatMode: RepeatMode,
  streamingQuality: StreamingQuality,
) => {
  const currIdx = index >= 0 ? index : 0;
  const nextIdx =
    currIdx + 1 < queue.length
      ? currIdx + 1
      : repeatMode === 'all' && queue.length > 0
      ? 0
      : -1;
  if (nextIdx >= 0 && queue[nextIdx] && !playsFromSource(queue[nextIdx])) {
    void resolveMasterAudioStream(queue[nextIdx].title, queue[nextIdx].artistName, streamingQuality)
      .catch(() => {});
  }
};

const getInitialTabHistory = (): string[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = sessionStorage.getItem('wavelength_tab_history');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return [];
};

export const usePlayerStore = create<PlayerState>((set, get) => ({
  currentTrack: null,
  playback: null,
  isPlaying: false,
  queue: [],
  queueIndex: -1,
  history: [],
  volume: 0.8,
  isMuted: false,
  progress: 0,
  duration: 0,
  seekTarget: null,
  isShuffled: false,
  repeatMode: 'off',
  playbackNonce: 0,
  playbackMode: 'full',
  isNowPlayingVideoOpen: false,
  isSpotifyImportOpen: false,
  isShareModalOpen: false,
  shareTrack: null,
  isCreateSheetOpen: false,
  isExpandedNowPlaying: false,
  isNowPlayingViewOpen: false,
  dynamicVideoId: null,
  likedTrackIds: new Set<string>(),
  downloadedTrackIds: new Set<string>(),
  isSleepTimerModalOpen: false,
  sleepTimerMinutes: null,
  sleepTimerEndTime: null,
  isDiscordModalOpen: false,
  isVerciOpen: false,
  verciStyle: 'constellation',
  verciNativeVariant: 'mixed',
  verciLockscreenOverlay: true,
  isLumnGlowEnabled: true,
  isDynamicIslandVisible: true,
  isCanvasModeEnabled: true,
  streamingQuality: 'high-quality',
  audioStreamDetails: null,
  isQualityModalOpen: false,
  isLyricsOpen: false,
  isQueueOpen: false,
  isEqualizerOpen: false,
  lyricsSyncOffset: 0,
  tabHistory: getInitialTabHistory(),
  setIsQualityModalOpen: (open) =>
    set((state) => ({
      isQualityModalOpen: typeof open === 'function' ? open(state.isQualityModalOpen) : open,
    })),
  setIsLyricsOpen: (open) =>
    set((state) => ({
      isLyricsOpen: typeof open === 'function' ? open(state.isLyricsOpen) : open,
    })),
  setIsQueueOpen: (open) =>
    set((state) => ({
      isQueueOpen: typeof open === 'function' ? open(state.isQueueOpen) : open,
    })),
  setIsEqualizerOpen: (open) =>
    set((state) => ({
      isEqualizerOpen: typeof open === 'function' ? open(state.isEqualizerOpen) : open,
    })),

  setTrack: (track, queue, position) => {
    const state = get();
    const newQueue =
      queue?.length ? queue : state.queue.some(item => item.id === track.id) ? state.queue : [track];
    const index = position !== undefined && newQueue[position]?.id === track.id ? position : newQueue.findIndex((t) => t.id === track.id);

    const currentHist = state.history || [];
    const updatedHist = [track, ...currentHist.filter((t) => t.id !== track.id)].slice(0, 50);
    try {
      localStorage.setItem('wavelength_listening_history', JSON.stringify(updatedHist.filter(t => !t.streamUrl?.startsWith('blob:'))));
    } catch {}

    const instantVideoId = resolveVideoId(track.title, track.artistName);
    const nextNonce = state.playbackNonce + 1;
    if (playsFromSource(track)) {
      set({
        currentTrack: track,
        audioStreamDetails: null,
        queue: newQueue,
        queueIndex: index >= 0 ? index : 0,
        history: updatedHist,
        seekTarget: null,
        isPlaying: true,
        progress: 0,
        duration: track.duration || 180,
        dynamicVideoId: instantVideoId,
        playbackNonce: nextNonce,
      });
      return;
    }

    // 1. Check synchronous fast cache for full master stream
    const cachedMaster = getCachedMasterAudio(track.title, track.artistName, state.streamingQuality);

    if (cachedMaster && cachedMaster.streamUrl) {
      // CACHE HIT: Full song is already known! Start playing immediately from 0:00!
      set({
        currentTrack: {
          ...track,
          streamUrl: cachedMaster.streamUrl,
          duration: cachedMaster.duration,
          audioQuality: cachedMaster.quality,
        },
        queue: newQueue,
        queueIndex: index >= 0 ? index : 0,
        history: updatedHist,
        seekTarget: null,
        isPlaying: true,
        progress: 0,
        duration: cachedMaster.duration,
        audioStreamDetails: cachedMaster.details || null,
        dynamicVideoId: instantVideoId,
        playbackNonce: nextNonce,
      });

      // Background pre-cache next track in queue (wrapping on Repeat All)
      preCacheNextTrack(newQueue, index, state.repeatMode, state.streamingQuality);
      return;
    }

    // 2. CACHE MISS: Track is resolving.
    // CRITICAL FIX: NEVER assign 30s preview URL to streamUrl! Set streamUrl to null so 30s clip never plays!
    const fallbackPreview = track.streamUrl;
    set({
      audioStreamDetails: null,
      currentTrack: {
        ...track,
        streamUrl: null, // Keeps audio engine quiet until full song is loaded
      },
      queue: newQueue,
      queueIndex: index >= 0 ? index : 0,
      history: updatedHist,
      seekTarget: null,
      isPlaying: true,
      progress: 0,
      duration: track.duration || 180,
      dynamicVideoId: instantVideoId,
      playbackNonce: nextNonce,
    });

    if (!instantVideoId) {
      resolveVideoIdAsync(track.title, track.artistName).then((resolved) => {
        if (resolved) {
          const current = get().currentTrack;
          if (current && current.id === track.id && get().playbackNonce === nextNonce) {
            set({ dynamicVideoId: resolved });
          }
        }
      });
    }

    // Seamlessly fetch full master audio and start playing from 0:00
    resolveMasterAudioStream(track.title, track.artistName, state.streamingQuality).catch(() => null).then((master) => {
      const { currentTrack: current, playbackNonce } = get();
      if (current?.id === track.id && playbackNonce === nextNonce && !current.streamUrl) {
        if (master && master.streamUrl) {
          set({
            currentTrack: {
              ...current,
              streamUrl: master.streamUrl,
              duration: master.duration,
              audioQuality: master.quality,
            },
            duration: master.duration,
            audioStreamDetails: master.details || null,
          });
        } else if (fallbackPreview) {
          // Last resort fallback only if full master search fails completely
          set({
            currentTrack: {
              ...current,
              streamUrl: fallbackPreview,
            },
          });
        } else {
          // Avoid leaving playback state stuck as playing when no stream could be resolved
          set({ isPlaying: false });
          notify('No audio available. Press Play to retry or choose another track.');
        }
      }

      // Pre-cache next song in queue in background (wrapping on Repeat All)
      preCacheNextTrack(newQueue, index, get().repeatMode, state.streamingQuality);
    });
  },

  openShareModal: (track) => {
    set({
      isShareModalOpen: true,
      shareTrack: track || get().currentTrack,
    });
  },

  closeShareModal: () => set({ isShareModalOpen: false, shareTrack: null }),

  setIsCreateSheetOpen: (open) => set({ isCreateSheetOpen: open }),

  setIsExpandedNowPlaying: (open) => set({ isExpandedNowPlaying: open }),

  setDynamicVideoId: (id) => set({ dynamicVideoId: id }),

  setPlayback: (playback) => set({ playback }),

  setIsPlaying: (isPlaying) => set({ isPlaying }),

  togglePlay: () => {
    const { currentTrack, queue, queueIndex, isPlaying, setTrack } = get();
    if (!currentTrack) {
      if (queue.length) setTrack(queue[0], queue, 0);
      return;
    }
    if (!isPlaying && !currentTrack.streamUrl) {
      setTrack(queue[queueIndex] || currentTrack, queue, queueIndex);
      return;
    }
    set({ isPlaying: !isPlaying });
  },

  nextTrack: () => {
    const state = get();
    const { queue, queueIndex, repeatMode, isShuffled } = state;
    if (queue.length === 0) return;
    if (!state.currentTrack) return state.setTrack(queue[0], queue, 0);

    if (repeatMode === 'one') {
      if (!state.currentTrack?.streamUrl) {
        state.setTrack(queue[queueIndex], queue, queueIndex);
        return;
      }
      // Bump playbackNonce so AudioEngine always restarts & plays even if the element already ended.
      set({
        progress: 0,
        seekTarget: 0,
        isPlaying: true,
        playbackNonce: state.playbackNonce + 1,
      });
      return;
    }

    let nextIndex = queueIndex + 1;
    if (nextIndex >= queue.length) {
      if (repeatMode === 'all') {
        nextIndex = 0;
      } else {
        // Rewind underlying media to 0:00 at queue end so manual resume plays from start.
        set({ isPlaying: false, progress: 0, seekTarget: 0 });
        return;
      }
    }

    if (isShuffled && queue.length > 1) {
      const candidates = queue.map((_, idx) => idx).filter((idx) => idx !== queueIndex);
      nextIndex = candidates[Math.floor(Math.random() * candidates.length)];
    }

    state.setTrack(queue[nextIndex], queue, nextIndex);
  },

  prevTrack: () => {
    const state = get();
    const { queue, queueIndex, progress } = state;
    if (queue.length === 0) return;
    if (!state.currentTrack) return state.setTrack(queue[0], queue, 0);

    if (progress > 3) {
      state.seek(0);
      return;
    }

    const prevIndex = queueIndex > 0 ? queueIndex - 1 : queue.length - 1;
    state.setTrack(queue[prevIndex], queue, prevIndex);
  },

  seek: (seconds) => {
    const { currentTrack, duration, playbackMode } = get();
    if (!currentTrack || !Number.isFinite(seconds)) return;
    const limit = playbackMode === 'preview' ? Math.min(30, duration) : duration;
    const valid = Math.max(0, Math.min(limit, seconds));
    set({ seekTarget: valid, progress: valid });
  },

  clearSeek: () => set({ seekTarget: null }),

  fastForward: (seconds) => {
    const { progress, duration } = get();
    const newTarget = Math.max(0, Math.min(duration || 1000, progress + seconds));
    get().seek(newTarget);
  },

  setProgress: (seconds) => set({ progress: isNaN(seconds) ? 0 : seconds }),

  setDuration: (seconds) => {
    if (!isNaN(seconds) && seconds > 0) {
      set({ duration: seconds });
    }
  },

  setVolume: (volume) => set({ volume: Math.max(0, Math.min(1, volume)), isMuted: false }),

  toggleMute: () => set((state) => ({ isMuted: !state.isMuted })),

  toggleShuffle: () => set((state) => ({ isShuffled: !state.isShuffled })),

  cycleRepeat: () =>
    set((state) => {
      const modes: RepeatMode[] = ['off', 'all', 'one'];
      const currentIndex = modes.indexOf(state.repeatMode);
      const next = modes[(currentIndex + 1) % modes.length];
      try {
        localStorage.setItem('wavelength_repeat_mode', next);
      } catch {}
      return { repeatMode: next };
    }),

  setRepeatMode: (mode) => {
    try {
      localStorage.setItem('wavelength_repeat_mode', mode);
    } catch {}
    set({ repeatMode: mode });
  },

  hydratePlayer: () => {
    if (typeof window === 'undefined') return;
    try {
      const repeat = localStorage.getItem('wavelength_repeat_mode');
      const quality = localStorage.getItem('wavelength_streaming_quality') as StreamingQuality | null;
      const offset = Number(localStorage.getItem('wl_lyrics_sync_offset'));
      set({
        history: getInitialHistory(),
        likedTrackIds: new Set(getLikedTracks().map(track => track.id)),
        playbackMode: localStorage.getItem('wavelength_playback_mode') === 'preview' ? 'preview' : 'full',
        repeatMode: repeat === 'all' || repeat === 'one' ? repeat : 'off',
        isDynamicIslandVisible: localStorage.getItem('wavelength_island_visible') !== 'false',
        isCanvasModeEnabled: localStorage.getItem('wavelength_canvas_enabled') !== 'false',
        streamingQuality: quality && ['none', 'high-efficiency', 'high-quality', 'lossless', 'hi-res-lossless'].includes(quality)
          ? quality : 'high-quality',
        lyricsSyncOffset: Number.isFinite(offset) ? offset : 0,
      });
    } catch {}
  },

  togglePlaybackMode: () => {
    const mode = get().playbackMode === 'full' ? 'preview' : 'full';
    try { localStorage.setItem('wavelength_playback_mode', mode); } catch {}
    if (mode === 'preview' && get().progress >= 30) get().seek(0);
    set({ playbackMode: mode });
  },

  toggleNowPlayingVideo: () =>
    set((state) => ({
      isNowPlayingVideoOpen: !state.isNowPlayingVideoOpen,
    })),

  setIsSpotifyImportOpen: (open) => set({ isSpotifyImportOpen: open }),

  toggleLike: track => {
    const saved = getLikedTracks().some(t=>t.id === track.id) ? removeLikedTrack(track.id) : saveLikedTrack(track);
    set({likedTrackIds:new Set(saved.map(t=>t.id))});
  },

  markTrackDownloaded: (id) =>
    set((state) => {
      const nextDown = new Set(state.downloadedTrackIds);
      nextDown.add(id);
      return { downloadedTrackIds: nextDown };
    }),

  unmarkTrackDownloaded: (id) =>
    set((state) => {
      const nextDown = new Set(state.downloadedTrackIds);
      nextDown.delete(id);
      return { downloadedTrackIds: nextDown };
    }),

  addToQueue: (track) =>
    set((state) => ({
      queue: [...state.queue, track],
    })),

  openSleepTimerModal: () => set({ isSleepTimerModalOpen: true }),
  closeSleepTimerModal: () => set({ isSleepTimerModalOpen: false }),

  setSleepTimer: (minutes) => {
    if (minutes === null) {
      set({ sleepTimerMinutes: null, sleepTimerEndTime: null });
    } else if (minutes === -1) {
      // End of current track
      set({ sleepTimerMinutes: -1, sleepTimerEndTime: null });
    } else {
      const endTime = Date.now() + minutes * 60 * 1000;
      set({ sleepTimerMinutes: minutes, sleepTimerEndTime: endTime });
    }
  },

  setIsDiscordModalOpen: (open) => set({ isDiscordModalOpen: open }),
  toggleNowPlayingView: () =>
    set((state) => ({ isNowPlayingViewOpen: !state.isNowPlayingViewOpen })),
  setIsNowPlayingViewOpen: (open) => set({ isNowPlayingViewOpen: open }),
  setIsVerciOpen: (open) => set({ isVerciOpen: open }),
  setVerciStyle: (style) => set({ verciStyle: style }),
  setVerciNativeVariant: (variant) => set({ verciNativeVariant: variant }),
  setVerciLockscreenOverlay: (enabled) => set({ verciLockscreenOverlay: enabled }),
  toggleLumnGlow: () => set((state) => ({ isLumnGlowEnabled: !state.isLumnGlowEnabled })),
  toggleDynamicIsland: () =>
    set((state) => {
      const next = !state.isDynamicIslandVisible;
      try {
        localStorage.setItem('wavelength_island_visible', String(next));
      } catch {}
      return { isDynamicIslandVisible: next };
    }),
  setIsDynamicIslandVisible: (visible) => {
    try {
      localStorage.setItem('wavelength_island_visible', String(visible));
    } catch {}
    set({ isDynamicIslandVisible: visible });
  },
  toggleCanvasMode: () =>
    set((state) => {
      const next = !state.isCanvasModeEnabled;
      try {
        localStorage.setItem('wavelength_canvas_enabled', String(next));
      } catch {}
      return { isCanvasModeEnabled: next };
    }),
  setIsCanvasModeEnabled: (enabled) => {
    try {
      localStorage.setItem('wavelength_canvas_enabled', String(enabled));
    } catch {}
    set({ isCanvasModeEnabled: enabled });
  },
  setAudioStreamDetails: (details) => set({ audioStreamDetails: details }),
  setStreamingQuality: (quality) => {
    try {
      localStorage.setItem('wavelength_streaming_quality', quality);
    } catch {}
    set({ streamingQuality: quality });

    const { currentTrack: track, playbackNonce } = get();
    if (track && !playsFromSource(track)) {
      resolveMasterAudioStream(track.title, track.artistName, quality).then((master) => {
        if (get().playbackNonce !== playbackNonce || get().streamingQuality !== quality) return;
        if (master && master.streamUrl) {
          const current = get().currentTrack;
          if (current && current.id === track.id) {
            set({
              currentTrack: {
                ...current,
                streamUrl: master.streamUrl,
                duration: master.duration,
                audioQuality: master.quality,
              },
              audioStreamDetails: master.details || null,
              duration: master.duration,
            });
          }
        } else {
          notify('That quality is unavailable. Keeping the current stream.');
        }
      }).catch(() => {
        if (get().playbackNonce === playbackNonce && get().streamingQuality === quality)
          notify('Could not change stream quality.');
      });
    }
  },
  setLyricsSyncOffset: (offset: number) => {
    try {
      localStorage.setItem('wl_lyrics_sync_offset', String(offset));
    } catch {}
    set({ lyricsSyncOffset: offset });
  },
  pushTabHistory: (path: string, search?: string) => {
    const clean = normalizeAppRoute(path, search);
    const hist = get().tabHistory;
    if (hist[hist.length - 1] === clean) return;
    const nextHist = [...hist.slice(-29), clean];
    try {
      sessionStorage.setItem('wavelength_tab_history', JSON.stringify(nextHist));
    } catch {}
    set({ tabHistory: nextHist });
  },
  popTabHistory: (currentRoute?: string) => {
    const hist = get().tabHistory;
    if (hist.length === 0) return null;
    const current = currentRoute ? normalizeAppRoute(currentRoute) : hist[hist.length - 1];
    const startIdx = hist[hist.length - 1] === current ? hist.length - 2 : hist.length - 1;
    // LIFO stack pop: find most recent prior entry that differs from current route
    let targetIdx = -1;
    for (let i = startIdx; i >= 0; i--) {
      if (hist[i] !== current) {
        targetIdx = i;
        break;
      }
    }
    if (targetIdx === -1) return null;
    const nextHist = hist.slice(0, targetIdx + 1);
    const targetPath = nextHist[nextHist.length - 1];
    try {
      sessionStorage.setItem('wavelength_tab_history', JSON.stringify(nextHist));
    } catch {}
    set({ tabHistory: nextHist });
    return targetPath;
  },
  syncTabHistoryOnPop: (path: string, search?: string) => {
    const clean = normalizeAppRoute(path, search);
    const hist = get().tabHistory;
    if (hist[hist.length - 1] === clean) return;
    let foundIdx = -1;
    for (let i = hist.length - 2; i >= 0; i--) {
      if (hist[i] === clean) {
        foundIdx = i;
        break;
      }
    }
    const nextHist = foundIdx !== -1 ? hist.slice(0, foundIdx + 1) : [...hist.slice(-29), clean];
    try {
      sessionStorage.setItem('wavelength_tab_history', JSON.stringify(nextHist));
    } catch {}
    set({ tabHistory: nextHist });
  },
}));

if (typeof window !== 'undefined') {
  window.addEventListener('wavelength_liked_tracks_updated', () => {
    usePlayerStore.setState({
      likedTrackIds: new Set(getLikedTracks().map((t) => t.id)),
    });
  });
}
