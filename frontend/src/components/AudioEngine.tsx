'use client';

import { connectEqualizer, supportsEffects, useEqualizer } from '../lib/equalizer';
import { notify } from '../lib/notice';
import { playsFromSource } from '../lib/offlineStorage';

import { useEffect, useMemo, useRef } from 'react';
import { resolveVideoIdAsync } from '../lib/dynamicResolver';
import { describeStreamQuality, isFlacUrl, isPlayableTrack, refreshSource, requestApplePlayback } from '../lib/playbackSource';
import { resolveVideoId } from '../lib/videoResolver';
import { useAuthStore } from '../stores/useAuthStore';
import { usePlayerStore } from '../stores/usePlayerStore';

export default function AudioEngine() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recoveryNonce = useRef<number | null>(null);
  const flacFallbackNonce = useRef<number | null>(null);
  const fallbackReasonRef = useRef<string | undefined>(undefined);
  const pendingResumeTimeRef = useRef<number | null>(null);
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);
  const prevTrackIdRef = useRef<string | null>(null);
  const loadedSrcRef = useRef<string | null>(null);

  const {
    currentTrack: selectedTrack,
    playback,
    isPlaying,
    progress,
    duration,
    volume,
    isMuted,
    seekTarget,
    clearSeek,
    seek,
    fastForward,
    setProgress,
    setDuration,
    nextTrack,
    prevTrack,
    togglePlay,
    repeatMode,
    playbackNonce,
    playbackMode,
    isNowPlayingVideoOpen,
    toggleNowPlayingVideo,
    dynamicVideoId,
    setDynamicVideoId,
    sleepTimerMinutes,
    sleepTimerEndTime,
    setSleepTimer,
    setIsPlaying,
    hydratePlayer,
  } = usePlayerStore();

  const currentTrack = useMemo(() =>
    playback && selectedTrack && playback.trackId === selectedTrack.id
      ? { ...selectedTrack, streamUrl: playback.streamUrl, streamFormat: playback.streamFormat }
      : selectedTrack, [selectedTrack, playback]);

  const prevPlaybackNonceRef = useRef<number>(playbackNonce);

  // Read browser preferences and history after mount to avoid SSR/static-export hydration mismatch.
  useEffect(() => {
    hydratePlayer();
  }, [hydratePlayer]);

  useEffect(() => {
    const unsubscribe = window.electronAPI?.onMediaControl?.(action => {
      if (action === 'play-pause') togglePlay();
      else if (action === 'next') nextTrack();
      else if (action === 'prev') prevTrack();
    });
    if (typeof unsubscribe === 'function') return unsubscribe;
  }, [togglePlay, nextTrack, prevTrack]);

  const supportsEQ = supportsEffects(currentTrack?.streamUrl);
  const effectsEnabled = useEqualizer(state => state.enabled);
  useEffect(() => {
    const audio = audioRef.current;
    return () => { audio?.pause(); };
  }, [supportsEQ]);
  useEffect(() => {
    if (supportsEQ && effectsEnabled && audioRef.current) {
      try {
        return connectEqualizer(audioRef.current);
      } catch {
        useEqualizer.setState({ enabled: false });
        notify('Audio effects are unavailable in this browser.');
      }
    }
  }, [supportsEQ, effectsEnabled]);

  const isLocalOrOffline = playsFromSource(currentTrack);

  const videoId =
    dynamicVideoId ||
    (currentTrack ? resolveVideoId(currentTrack.title, currentTrack.artistName) : null);

  // Background resolution for official music video
  useEffect(() => {
    if (!currentTrack || isLocalOrOffline || !isNowPlayingVideoOpen) return;
    if (videoId) return;

    let active = true;
    resolveVideoIdAsync(currentTrack.title, currentTrack.artistName).then((resolved) => {
      if (active && resolved) {
        setDynamicVideoId(resolved);
      }
    });

    return () => {
      active = false;
    };
  }, [currentTrack, videoId, isLocalOrOffline, isNowPlayingVideoOpen, setDynamicVideoId]);

  // Track Ended Handler (reads fresh store state to avoid stale closures)
  const handleTrackEnded = (preview = false) => {
    const store = usePlayerStore.getState();
    if (!store.isPlaying || (!preview && !audioRef.current?.ended) ||
        store.playbackNonce !== playbackNonce) return;

    if (store.sleepTimerMinutes === -1) {
      store.setIsPlaying(false);
      store.setSleepTimer(null);
      store.setProgress(0);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      return;
    }

    store.nextTrack();
  };

  // Sleep Timer Countdown Listener
  useEffect(() => {
    if (!sleepTimerEndTime) return;
    const interval = setInterval(() => {
      if (Date.now() >= sleepTimerEndTime) {
        setIsPlaying(false);
        setSleepTimer(null);
        if (audioRef.current) audioRef.current.pause();
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [sleepTimerEndTime, setIsPlaying, setSleepTimer]);

  // 1. Audio Source Loading & Replay Handling: Bind HTML5 Audio to streamUrl and playbackNonce
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!currentTrack || !currentTrack.streamUrl) {
      loadedSrcRef.current = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      return;
    }

    if (currentTrack.duration && currentTrack.duration > 0) {
      setDuration(currentTrack.duration);
    }

    const newSrc = currentTrack.streamUrl;
    const sourceChanged = loadedSrcRef.current !== newSrc;
    const isNewTrack = prevTrackIdRef.current !== currentTrack.id;
    const isNewRequest = prevPlaybackNonceRef.current !== playbackNonce;

    if (isNewTrack) useAuthStore.getState().incrementSongCount();

    if (sourceChanged) {
      const prevTime = audio.currentTime;
      loadedSrcRef.current = newSrc;
      prevPlaybackNonceRef.current = playbackNonce;
      audio.src = newSrc;
      audio.load();

      if (isNewTrack || isNewRequest) {
        // Changing or replaying a track: ALWAYS start from 0:00!
        prevTrackIdRef.current = currentTrack.id;
        fallbackReasonRef.current = undefined;
        pendingResumeTimeRef.current = null;
        audio.currentTime = 0;
        setProgress(0);
      } else {
        // Defer resume time until onLoadedMetadata so browsers do not ignore seeks at readyState 0.
        pendingResumeTimeRef.current =
          prevTime > 1.5 && prevTime < (currentTrack.duration || 300) ? prevTime : null;
      }

      playAudio(audio);
    } else if (isNewTrack || isNewRequest) {
      // Same track & stream restarted (e.g. Repeat All on a 1-song queue or Repeat One via Next)
      prevTrackIdRef.current = currentTrack.id;
      prevPlaybackNonceRef.current = playbackNonce;
      fallbackReasonRef.current = undefined;
      pendingResumeTimeRef.current = null;
      setProgress(0);
      audio.currentTime = 0;
      playAudio(audio);
    }
  }, [currentTrack?.id, currentTrack?.streamUrl, currentTrack?.duration, playbackNonce, setDuration, setProgress]);

  // Real-time Listening Watchtime Tracker
  useEffect(() => {
    if (!isPlaying || !currentTrack) return;

    const timer = setInterval(() => {
      const audio = audioRef.current;
      if (audio && !audio.paused && !audio.ended && audio.readyState >= 3)
        useAuthStore.getState().incrementWatchTime(1);
    }, 1000);

    return () => clearInterval(timer);
  }, [isPlaying, currentTrack]);

  // A failed request may be retried once on reconnect, only for the same play intent.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !isPlaying || !currentTrack?.streamUrl) return;
    const recover = () => {
      if (audio.error && usePlayerStore.getState().playbackNonce === playbackNonce) {
        audio.load();
        playAudio(audio);
      }
    };
    window.addEventListener('online', recover, {once:true});
    return () => window.removeEventListener('online',recover);
  },[isPlaying,playbackNonce,currentTrack?.streamUrl]);

  // 2. Play / Pause Synchronization
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !loadedSrcRef.current) return;

    if (isPlaying) {
      if (audio.error) {
        audio.load();
      } else if (audio.ended || (playbackMode === 'preview' && audio.currentTime >= 30)) {
        audio.currentTime = 0;
        setProgress(0);
      }
      if (audio.paused) {
        playAudio(audio);
      }
    } else {
      audio.pause();
    }
  }, [isPlaying, playbackMode, setProgress]);

  // 3. Volume and Mute Control
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted, supportsEQ]);

  // 4. Seek Handling
  useEffect(() => {
    const audio = audioRef.current;
    if (seekTarget !== null && audio) {
      audio.currentTime = seekTarget;
      clearSeek();
      if (audio.paused && loadedSrcRef.current) {
        playAudio(audio);
      }
    }
  }, [seekTarget, clearSeek]);

  // 5. Hardware Lock Screen & MediaSession Integration
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;

    const artwork = currentTrack.artworkUrl
      ? [
          {
            src: currentTrack.artworkUrl,
            sizes: '512x512',
            type: 'image/jpeg',
          },
        ]
      : [];

    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentTrack.title,
      artist: currentTrack.artistName,
      album: currentTrack.albumName || 'Wavelength',
      artwork,
    });

    try {
      navigator.mediaSession.setActionHandler('play', () => {
        setIsPlaying(true);
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        setIsPlaying(false);
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => {
        prevTrack();
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        nextTrack();
      });
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime !== undefined && details.seekTime !== null) {
          seek(details.seekTime);
        }
      });
      navigator.mediaSession.setActionHandler('seekforward', () => {
        fastForward(10);
      });
      navigator.mediaSession.setActionHandler('seekbackward', () => {
        fastForward(-10);
      });
    } catch (e) {
      console.warn('MediaSession handler setup failed:', e);
    }
  }, [currentTrack, nextTrack, prevTrack, setIsPlaying, seek, fastForward]);

  // 6. Update MediaSession Position State for active timeline on lock screen
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;
    try {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      if (
        'setPositionState' in navigator.mediaSession &&
        duration > 0 &&
        progress >= 0 &&
        progress <= duration
      ) {
        navigator.mediaSession.setPositionState({
          duration: Math.max(duration, 1),
          playbackRate: 1,
          position: Math.min(progress, duration),
        });
      }
    } catch {}
  }, [progress, duration, isPlaying, currentTrack]);

  const ytDirectUrl = currentTrack
    ? `https://www.youtube.com/results?search_query=${encodeURIComponent(
        `${currentTrack.title} ${currentTrack.artistName} official music video`,
      )}`
    : '';

  return (
    <>

      <audio
        key={supportsEQ ? 'local' : 'remote'}
        ref={audioRef}
        preload="auto"
        loop={repeatMode === 'one' && sleepTimerMinutes !== -1}
        onTimeUpdate={() => {
          if (audioRef.current && isFinite(audioRef.current.currentTime)) {
            if (playbackMode === 'preview' && audioRef.current.currentTime >= 30 && !audioRef.current.ended && !audioRef.current.paused) {
              handleTrackEnded(true);
              return;
            }
            setProgress(audioRef.current.currentTime);
          }
        }}
        onLoadedMetadata={() => {
          const audio = audioRef.current;
          if (!audio || !currentTrack) return;
          const d = audio.duration;
          if (isFinite(d) && d > 0) {
            setDuration(d);
          }
          if (pendingResumeTimeRef.current !== null) {
            const target = pendingResumeTimeRef.current;
            pendingResumeTimeRef.current = null;
            const upper = isFinite(d) && d > 1 ? d - 0.5 : target;
            audio.currentTime = Math.max(0, Math.min(target, upper));
            setProgress(audio.currentTime);
          }
          const store = usePlayerStore.getState();
          store.setAudioStreamDetails(
            describeStreamQuality(
              currentTrack,
              store.streamingQuality,
              audio.currentSrc || currentTrack.streamUrl,
              fallbackReasonRef.current,
            ),
          );
        }}
        onDurationChange={() => {
          if (audioRef.current) {
            const d = audioRef.current.duration;
            if (isFinite(d) && d > 0) {
              setDuration(d);
            }
          }
        }}
        onEnded={() => handleTrackEnded()}
        onError={async event => {
          const audio = event.currentTarget;
          const source = audio.src;
          if (!currentTrack?.streamUrl || !audio.error || !source) return;
          const stillCurrent = () => {
            const state = usePlayerStore.getState();
            return state.playbackNonce === playbackNonce && audio.src === source &&
              state.currentTrack?.id === currentTrack.id &&
              (state.playback?.streamUrl ?? state.currentTrack?.streamUrl) === currentTrack.streamUrl;
          };
          if (!navigator.onLine && currentTrack.streamUrl.startsWith('https:') && recoveryNonce.current !== playbackNonce) {
            recoveryNonce.current = playbackNonce;
            notify('Offline. Playback will retry when you reconnect.');
            return;
          }
          // Fall back cleanly from unavailable FLAC streams to high-quality MP3 instead of failing.
          if (currentTrack.provider === 'jamendo' && isFlacUrl(source) && flacFallbackNonce.current !== playbackNonce) {
            flacFallbackNonce.current = playbackNonce;
            const fallbackUrl = await refreshSource(currentTrack, 'high-quality', AbortSignal.timeout(8000)).catch(() => null);
            if (!stillCurrent()) return;
            if (fallbackUrl && fallbackUrl !== source) {
              fallbackReasonRef.current = 'FLAC unavailable for this recording — delivered MP3 High Quality.';
              notify('FLAC unavailable for this track — switched to MP3 High Quality.');
              usePlayerStore.setState({
                currentTrack: { ...currentTrack, streamUrl: fallbackUrl },
                audioStreamDetails: null,
              });
              return;
            }
          }
          // Retry a remote stream once. A stale response must never replace a newer song.
          if ((!isLocalOrOffline || currentTrack.provider === 'jamendo') && recoveryNonce.current !== playbackNonce) {
            recoveryNonce.current = playbackNonce;
            const stateQuality = usePlayerStore.getState().streamingQuality;
            const retryQuality = isFlacUrl(source) ? 'high-quality' : stateQuality;
            const renewed = playback
              ? await requestApplePlayback(currentTrack, stateQuality, AbortSignal.timeout(8000)).catch(() => null)
              : null;
            if (renewed && renewed.streamUrl !== source && stillCurrent()) {
              usePlayerStore.setState({ playback: renewed, audioStreamDetails: null });
              return;
            }
            const fresh = playback ? null : await refreshSource(currentTrack, retryQuality, AbortSignal.timeout(8000)).catch(() => null);
            if (!stillCurrent()) return;
            if (fresh && fresh !== source) {
              usePlayerStore.setState({
                currentTrack: { ...currentTrack, streamUrl: fresh },
                audioStreamDetails: null,
              });
              return;
            }
          }
          if (stillCurrent()) {
            const store = usePlayerStore.getState();
            const hasMorePlayable =
              currentTrack.provider !== 'upload' &&
              store.queue.filter((item, idx) => idx !== store.queueIndex && isPlayableTrack(item)).length > 0;
            if (hasMorePlayable) {
              notify(`Skipped "${currentTrack.title}" (stream unavailable).`);
              store.nextTrack();
              return;
            }
            setIsPlaying(false);
            notify(currentTrack.provider === 'upload'
              ? 'This file could not be played. Try another audio file.'
              : 'Audio unavailable. Press Play to retry or choose another track.');
          }
        }}
      />

      {/* Official Music Video Overlay - ONLY mounted when the user explicitly requests Video */}
      {isNowPlayingVideoOpen && videoId && (
        <div className="fixed bottom-24 right-4 md:right-8 z-50 w-80 md:w-96 aspect-video rounded-xl overflow-hidden shadow-2xl border border-spotify-border bg-black transition-all animate-in fade-in slide-in-from-bottom-4 flex flex-col">
          <div className="absolute top-2 right-2 z-20 flex items-center gap-1.5">
            <a
              href={`https://www.youtube.com/watch?v=${videoId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-7 h-7 bg-black/80 hover:bg-black text-white rounded-full flex items-center justify-center text-xs shadow-md"
              title="Open in YouTube"
            >
              ↗
            </a>
            <button
              onClick={toggleNowPlayingVideo}
              className="w-7 h-7 bg-black/80 hover:bg-black text-white rounded-full flex items-center justify-center text-xs shadow-md"
              title="Minimize Video"
            >
              ✕
            </button>
          </div>

          <iframe
            ref={ytIframeRef}
            src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&mute=1&enablejsapi=1&playsinline=1`}
            allow="autoplay; encrypted-media; picture-in-picture"
            className="w-full h-full"
            title="Official Music Video"
          />
        </div>
      )}

      {/* Fallback card when Video Mode is explicitly opened but video is unavailable */}
      {currentTrack && !videoId && isNowPlayingVideoOpen && (
        <div className="fixed bottom-24 right-4 md:right-8 z-50 w-80 md:w-96 aspect-video rounded-xl overflow-hidden shadow-2xl border border-spotify-border bg-black transition-all animate-in fade-in slide-in-from-bottom-4 flex flex-col items-center justify-center p-4 bg-gradient-to-t from-black via-zinc-900 to-black text-center">
          <div className="absolute top-2 right-2 z-20">
            <button
              onClick={toggleNowPlayingVideo}
              className="w-7 h-7 bg-black/80 hover:bg-black text-white rounded-full flex items-center justify-center text-xs shadow-md"
              title="Close Video"
            >
              ✕
            </button>
          </div>
          <span className="text-xs font-bold uppercase tracking-wider text-spotify-green">
            Official Video Mode
          </span>
          <h4 className="text-sm font-bold text-white truncate max-w-[240px] mt-1">
            {currentTrack.title}
          </h4>
          <p className="text-xs text-spotify-subtext truncate max-w-[200px]">
            {currentTrack.artistName}
          </p>
          <a
            href={ytDirectUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 px-4 py-1.5 rounded-full bg-spotify-green hover:bg-spotify-green-hover text-black font-extrabold text-xs shadow-lg transition-transform active:scale-95 flex items-center gap-1.5"
          >
            <span>Watch on YouTube</span>
            <span>↗</span>
          </a>
        </div>
      )}
    </>
  );
}

function playAudio(audio: HTMLAudioElement) {
  const { isPlaying, playbackNonce } = usePlayerStore.getState();
  if (!isPlaying) return;
  const src = audio.src;
  void audio.play().catch(error => {
    if (error?.name === 'AbortError') return;
    const latest = usePlayerStore.getState();
    if (latest.playbackNonce !== playbackNonce || audio.src !== src || !latest.isPlaying) return;
    if (!audio.error) {
      latest.setIsPlaying(false);
      notify('Playback could not start. Press Play to retry.');
    }
    console.warn('Unable to start audio:', error?.message || error);
  });
}
