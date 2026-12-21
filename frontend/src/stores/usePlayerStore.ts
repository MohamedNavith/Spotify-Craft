import { scopedKey, savePreference } from '../lib/preferences';
import { notify } from '../lib/notice';
import { getLikedTracks, saveLikedTrack, removeLikedTrack } from '../lib/userPlaylists';
import { create } from 'zustand';
import { canRequestApplePlayback, catalogOnly, directSource, isPlayableTrack, refreshSource, requestApplePlayback } from '../lib/playbackSource';
let resolving: AbortController | undefined;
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
    const raw = localStorage.getItem(scopedKey('wavelength_listening_history'));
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

const getInitialTabHistory = (): string[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = sessionStorage.getItem(scopedKey('wavelength_tab_history'));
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
  tabHistory: [],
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
      localStorage.setItem(scopedKey('wavelength_listening_history'), JSON.stringify(updatedHist.filter(t => !t.streamUrl?.startsWith('blob:'))));
    } catch {}

    const instantVideoId = resolveVideoId(track.title, track.artistName);
    const nextNonce = state.playbackNonce + 1;
    resolving?.abort();
    if (catalogOnly(track)) {
      set({
        currentTrack: { ...track, streamUrl: null }, playback: null, audioStreamDetails: null,
        queue: newQueue, queueIndex: Math.max(index, 0), history: updatedHist,
        seekTarget: null, isPlaying: false, progress: 0, duration: track.duration || 0,
        dynamicVideoId: instantVideoId, playbackNonce: nextNonce,
      });
      notify(`"${track.title}" is catalog metadata only. Choose a playable track or open its official link.`);
      return;
    }
    const direct = directSource(track);
    const checkBackend = canRequestApplePlayback(track) && (state.playbackMode === 'full' || !direct);
    const source = checkBackend ? null : direct;
    set({
      currentTrack: {...track,streamUrl:source}, playback:null, audioStreamDetails:null,
      queue:newQueue,queueIndex:Math.max(index,0),history:updatedHist,
      seekTarget:null,isPlaying:true,progress:0,duration:track.duration || 0,
      dynamicVideoId:instantVideoId,playbackNonce:nextNonce,
    });
    if (checkBackend) {
      const controller = resolving = new AbortController();
      // Keep short-lived backend URLs out of the track, history and cloud library.
      void requestApplePlayback(track, state.streamingQuality, controller.signal).catch(() => null).then(playback => {
        if (controller.signal.aborted || get().playbackNonce !== nextNonce || get().currentTrack?.id !== track.id) return;
        if (playback) set({ playback });
        else if (direct) {
          set({ currentTrack: { ...track, streamUrl: direct } });
          notify('Full song unavailable. Playing the Apple preview.');
        } else {
          set({ isPlaying: false });
          notify('No stream available for this recording. Try its official link.');
        }
      });
      return;
    }
    if (!source || (track.provider === 'jamendo' && process.env.NEXT_PUBLIC_JAMENDO_CLIENT_ID &&
        ['lossless','hi-res-lossless','high-efficiency'].includes(state.streamingQuality))) {
      const controller = resolving = new AbortController();
      void refreshSource(track,state.streamingQuality,controller.signal).catch(()=>null).then(url=>{
        if (controller.signal.aborted || get().playbackNonce !== nextNonce || get().currentTrack?.id !== track.id) return;
        if (url) set({currentTrack:{...track,streamUrl:url}});
        else if (!source) {
          set({isPlaying:false});
          notify('No authorized stream for this track. Try Wavelength Originals or a local file.');
        } else notify('Requested quality unavailable. Keeping the provider stream.');
      });
    }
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
    if (!isPlaying && !currentTrack.streamUrl && !get().playback) {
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
      if (!state.currentTrack?.streamUrl && !state.playback) {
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

    const skipped: string[] = [];
    if (isShuffled && queue.length > 1) {
      const playableCandidates = queue
        .map((item, idx) => ({ item, idx }))
        .filter(({ item, idx }) => idx !== queueIndex && isPlayableTrack(item));
      if (playableCandidates.length > 0) {
        const chosen = playableCandidates[Math.floor(Math.random() * playableCandidates.length)];
        state.setTrack(chosen.item, queue, chosen.idx);
        return;
      }
      set({ isPlaying: false, progress: 0, seekTarget: 0 });
      notify('No other playable tracks available in queue.');
      return;
    }

    let steps = 0;
    let candidateIdx = queueIndex;
    while (steps < queue.length) {
      candidateIdx += 1;
      steps += 1;
      if (candidateIdx >= queue.length) {
        if (repeatMode === 'all') {
          candidateIdx = 0;
        } else {
          if (skipped.length > 0) {
            notify(`Skipped "${skipped[0]}"${skipped.length > 1 ? ` (+${skipped.length - 1} more)` : ''} (unavailable).`);
          }
          // Rewind underlying media to 0:00 at queue end so manual resume plays from start.
          set({ isPlaying: false, progress: 0, seekTarget: 0 });
          return;
        }
      }
      const candidate = queue[candidateIdx];
      if (candidate && isPlayableTrack(candidate)) {
        if (skipped.length > 0) {
          notify(`Skipped "${skipped[0]}"${skipped.length > 1 ? ` (+${skipped.length - 1} more)` : ''} — no playable stream.`);
        }
        state.setTrack(candidate, queue, candidateIdx);
        return;
      }
      if (candidate) skipped.push(candidate.title);
    }

    notify('Skipped unavailable tracks; no playable songs in queue.');
    set({ isPlaying: false, progress: 0, seekTarget: 0 });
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

    const skipped: string[] = [];
    let steps = 0;
    let candidateIdx = queueIndex;
    while (steps < queue.length) {
      candidateIdx = candidateIdx > 0 ? candidateIdx - 1 : queue.length - 1;
      steps += 1;
      const candidate = queue[candidateIdx];
      if (candidate && isPlayableTrack(candidate)) {
        if (skipped.length > 0) {
          notify(`Skipped "${skipped[0]}"${skipped.length > 1 ? ` (+${skipped.length - 1} more)` : ''} — no playable stream.`);
        }
        state.setTrack(candidate, queue, candidateIdx);
        return;
      }
      if (candidate) skipped.push(candidate.title);
    }

    notify('No playable songs in queue.');
    set({ isPlaying: false, progress: 0, seekTarget: 0 });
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

  setVolume: (value) => {
    const volume = Math.max(0, Math.min(1, value));
    savePreference('volume', String(volume));
    savePreference('mute', 'false');
    set({ volume, isMuted: false });
  },

  toggleMute: () => {
    const isMuted = !get().isMuted;
    savePreference('mute', String(isMuted));
    set({isMuted});
  },

  toggleShuffle: () => set((state) => ({ isShuffled: !state.isShuffled })),

  cycleRepeat: () =>
    set((state) => {
      const modes: RepeatMode[] = ['off', 'all', 'one'];
      const currentIndex = modes.indexOf(state.repeatMode);
      const next = modes[(currentIndex + 1) % modes.length];
      try {
        savePreference('wavelength_repeat_mode', next);
      } catch {}
      return { repeatMode: next };
    }),

  setRepeatMode: (mode) => {
    try {
      savePreference('wavelength_repeat_mode', mode);
    } catch {}
    set({ repeatMode: mode });
  },

  hydratePlayer: () => {
    if (typeof window === 'undefined') return;
    try {
      const rawVol = localStorage.getItem(scopedKey('volume'));
      const parsedVol = rawVol !== null && rawVol.trim() !== '' ? Number(rawVol) : NaN;
      const level = Number.isFinite(parsedVol) && parsedVol >= 0 && parsedVol <= 1 ? parsedVol : 0.8;
      const repeat = localStorage.getItem(scopedKey('wavelength_repeat_mode'));
      const quality = localStorage.getItem(scopedKey('wavelength_streaming_quality')) as StreamingQuality | null;
      const offset = Number(localStorage.getItem(scopedKey('wl_lyrics_sync_offset')));
      set({
        history: getInitialHistory(),
        volume: level,
        isMuted: localStorage.getItem(scopedKey('mute')) === 'true',
        tabHistory: getInitialTabHistory(),
        likedTrackIds: new Set(getLikedTracks().map(track => track.id)),
        playbackMode: localStorage.getItem(scopedKey('wavelength_playback_mode')) === 'preview' ? 'preview' : 'full',
        repeatMode: repeat === 'all' || repeat === 'one' ? repeat : 'off',
        isDynamicIslandVisible: localStorage.getItem(scopedKey('wavelength_island_visible')) !== 'false',
        isCanvasModeEnabled: localStorage.getItem(scopedKey('wavelength_canvas_enabled')) !== 'false',
        streamingQuality: quality && ['none', 'high-efficiency', 'high-quality', 'lossless', 'hi-res-lossless'].includes(quality)
          ? quality : 'high-quality',
        lyricsSyncOffset: Number.isFinite(offset) ? offset : 0,
      });
    } catch {}
  },

  togglePlaybackMode: () => {
    const mode = get().playbackMode === 'full' ? 'preview' : 'full';
    try { savePreference('wavelength_playback_mode', mode); } catch {}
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
        savePreference('wavelength_island_visible', String(next));
      } catch {}
      return { isDynamicIslandVisible: next };
    }),
  setIsDynamicIslandVisible: (visible) => {
    try {
      savePreference('wavelength_island_visible', String(visible));
    } catch {}
    set({ isDynamicIslandVisible: visible });
  },
  toggleCanvasMode: () =>
    set((state) => {
      const next = !state.isCanvasModeEnabled;
      try {
        savePreference('wavelength_canvas_enabled', String(next));
      } catch {}
      return { isCanvasModeEnabled: next };
    }),
  setIsCanvasModeEnabled: (enabled) => {
    try {
      savePreference('wavelength_canvas_enabled', String(enabled));
    } catch {}
    set({ isCanvasModeEnabled: enabled });
  },
  setAudioStreamDetails: (details) => set({ audioStreamDetails: details }),
  setStreamingQuality: (quality) => {
    try {
      savePreference('wavelength_streaming_quality', quality);
    } catch {}
    set({ streamingQuality: quality });

    notify('Quality preference saved for the next supported track.');
  },
  setLyricsSyncOffset: (offset: number) => {
    try {
      savePreference('wl_lyrics_sync_offset', String(offset));
    } catch {}
    set({ lyricsSyncOffset: offset });
  },
  pushTabHistory: (path: string, search?: string) => {
    const clean = normalizeAppRoute(path, search);
    const hist = get().tabHistory;
    if (hist[hist.length - 1] === clean) return;
    const nextHist = [...hist.slice(-29), clean];
    try {
      sessionStorage.setItem(scopedKey('wavelength_tab_history'), JSON.stringify(nextHist));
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
      sessionStorage.setItem(scopedKey('wavelength_tab_history'), JSON.stringify(nextHist));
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
      sessionStorage.setItem(scopedKey('wavelength_tab_history'), JSON.stringify(nextHist));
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
