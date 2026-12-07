'use client';

import { playsFromSource } from '../lib/offlineStorage';

import { useEffect, useRef } from 'react';
import { resolveVideoIdAsync } from '../lib/dynamicResolver';
import { invalidateAudioCache, resolveMasterAudioStream } from '../lib/masterAudioResolver';
import { resolveVideoId } from '../lib/videoResolver';
import { useAuthStore } from '../stores/useAuthStore';
import { usePlayerStore } from '../stores/usePlayerStore';

export default function AudioEngine() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);
  const prevTrackIdRef = useRef<string | null>(null);
  const loadedSrcRef = useRef<string | null>(null);

  const {
    currentTrack,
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
    isNowPlayingVideoOpen,
    toggleNowPlayingVideo,
    dynamicVideoId,
    setDynamicVideoId,
    sleepTimerMinutes,
    sleepTimerEndTime,
    setSleepTimer,
    setIsPlaying,
    hydrateRepeatMode,
  } = usePlayerStore();

  const prevPlaybackNonceRef = useRef<number>(playbackNonce);

  // Hydrate persisted repeat mode after mount to avoid SSR/static-export hydration mismatch.
  useEffect(() => {
    hydrateRepeatMode();
  }, [hydrateRepeatMode]);

  const isLocalOrOffline = playsFromSource(currentTrack);

  const videoId =
    dynamicVideoId ||
    (currentTrack ? resolveVideoId(currentTrack.title, currentTrack.artistName) : null);

  // Background resolution for official music video
  useEffect(() => {
    if (!currentTrack || isLocalOrOffline) return;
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
  }, [currentTrack, videoId, isLocalOrOffline, setDynamicVideoId]);

  // Restart an already-loaded HTMLAudioElement from 0:00, reloading the source if it closed at EOF.
  const replayLoadedAudio = (audio: HTMLAudioElement) => {
    audio.currentTime = 0;
    const playPromise = audio.play();
    if (playPromise !== undefined) {
      playPromise.catch((err) => {
        if (err?.name === 'NotAllowedError') {
          usePlayerStore.getState().setIsPlaying(false);
          return;
        }
        audio.load();
        audio.currentTime = 0;
        audio.play().catch(() => {});
      });
    }
  };

  // Track Ended Handler (reads fresh store state to avoid stale closures)
  const handleTrackEnded = () => {
    const store = usePlayerStore.getState();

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

    if (store.repeatMode === 'one') {
      store.setProgress(0);
      store.setIsPlaying(true);
      if (audioRef.current) {
        replayLoadedAudio(audioRef.current);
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
      return;
    }

    if (currentTrack.duration && currentTrack.duration > 0) {
      setDuration(currentTrack.duration);
    }

    const newSrc = currentTrack.streamUrl;
    const sourceChanged = loadedSrcRef.current !== newSrc;
    const isNewTrack = prevTrackIdRef.current !== currentTrack.id;
    const isNewRequest = prevPlaybackNonceRef.current !== playbackNonce;

    const startPlayback = () => {
      if (!usePlayerStore.getState().isPlaying) return;
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch((err) => {
          if (err?.name === 'NotAllowedError') {
            usePlayerStore.getState().setIsPlaying(false);
          }
          console.warn('Waiting for user gesture to play:', err?.message || err);
        });
      }
    };

    if (sourceChanged) {
      const prevTime = audio.currentTime;
      loadedSrcRef.current = newSrc;
      prevPlaybackNonceRef.current = playbackNonce;
      audio.src = newSrc;
      audio.load();

      if (isNewTrack || isNewRequest) {
        // Changing or replaying a track: ALWAYS start from 0:00!
        prevTrackIdRef.current = currentTrack.id;
        audio.currentTime = 0;
        setProgress(0);

        if (isNewTrack) {
          useAuthStore.getState().incrementSongCount();

          // Equal-Power Trigonometric Audio Ramp (sin(t * PI / 2))
          audio.volume = 0;
          const rampStart = performance.now();
          const rampDuration = 450;
          const ramp = () => {
            const elapsed = performance.now() - rampStart;
            const ratio = Math.min(1, elapsed / rampDuration);
            const factor = Math.sin(ratio * (Math.PI / 2));
            if (audioRef.current) {
              const latest = usePlayerStore.getState();
              audioRef.current.volume = (latest.isMuted ? 0 : latest.volume) * factor;
            }
            if (ratio < 1) {
              requestAnimationFrame(ramp);
            } else if (audioRef.current) {
              const latest = usePlayerStore.getState();
              audioRef.current.volume = latest.isMuted ? 0 : latest.volume;
            }
          };
          requestAnimationFrame(ramp);
        }
      } else {
        // If same track received its full master stream: preserve playback position cleanly
        if (prevTime < 2) {
          audio.currentTime = 0;
        } else if (prevTime < (currentTrack.duration || 300)) {
          audio.currentTime = prevTime;
        }
      }

      startPlayback();
    } else if (isNewRequest) {
      // Same track & stream restarted (e.g. Repeat All on a 1-song queue or Repeat One via Next)
      prevTrackIdRef.current = currentTrack.id;
      prevPlaybackNonceRef.current = playbackNonce;
      setProgress(0);
      if (usePlayerStore.getState().isPlaying) {
        replayLoadedAudio(audio);
      } else {
        audio.currentTime = 0;
      }
    }
  }, [currentTrack?.id, currentTrack?.streamUrl, currentTrack?.duration, playbackNonce, setDuration, setProgress]);

  // Real-time Listening Watchtime Tracker
  useEffect(() => {
    if (!isPlaying || !currentTrack) return;

    const timer = setInterval(() => {
      useAuthStore.getState().incrementWatchTime(1);
    }, 1000);

    return () => clearInterval(timer);
  }, [isPlaying, currentTrack]);

  // 2. Play / Pause Synchronization
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !loadedSrcRef.current) return;

    if (isPlaying) {
      if (audio.ended) {
        audio.currentTime = 0;
        setProgress(0);
      }
      if (audio.paused) {
        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise.catch((err) => {
            if (err?.name === 'NotAllowedError') {
              usePlayerStore.getState().setIsPlaying(false);
            }
            console.warn('Play interrupted or waiting for user gesture:', err?.message || err);
          });
        }
      }
    } else {
      audio.pause();
    }
  }, [isPlaying, setProgress]);

  // 3. Volume and Mute Control
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  // 4. Seek Handling
  useEffect(() => {
    const audio = audioRef.current;
    if (seekTarget !== null && audio) {
      audio.currentTime = seekTarget;
      clearSeek();
      if (usePlayerStore.getState().isPlaying && audio.paused && loadedSrcRef.current) {
        audio.play().catch(() => {});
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
      album: currentTrack.albumName || 'Wavelength Master',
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
      if (
        'setPositionState' in navigator.mediaSession &&
        duration > 0 &&
        progress >= 0 &&
        progress <= duration
      ) {
        navigator.mediaSession.setPositionState({
          duration: Math.max(duration, 1),
          playbackRate: isPlaying ? 1 : 0,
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
      {/* 100% Ad-Free, Instant, High-Fidelity Native HTML5 Audio Engine */}
      <audio
        ref={audioRef}
        preload="auto"
        loop={repeatMode === 'one' && sleepTimerMinutes !== -1}
        onTimeUpdate={() => {
          if (audioRef.current && isFinite(audioRef.current.currentTime)) {
            setProgress(audioRef.current.currentTime);
          }
        }}
        onLoadedMetadata={() => {
          if (audioRef.current) {
            const d = audioRef.current.duration;
            if (isFinite(d) && d > 0) {
              setDuration(d);
            }
          }
        }}
        onDurationChange={() => {
          if (audioRef.current) {
            const d = audioRef.current.duration;
            if (isFinite(d) && d > 0) {
              setDuration(d);
            }
          }
        }}
        onEnded={handleTrackEnded}
        onError={async (e) => {
          console.warn('Audio stream error, self-healing with master resolver:', e);
          if (currentTrack && !isLocalOrOffline) {
            try {
              // Invalidate any failing cached stream URL
              invalidateAudioCache(currentTrack.title, currentTrack.artistName);

              // Fall back to resilient 320kbps Studio Master
              const fresh = await resolveMasterAudioStream(
                currentTrack.title,
                currentTrack.artistName,
                'high-quality',
              );
              if (fresh?.streamUrl && audioRef.current && usePlayerStore.getState().currentTrack?.id === currentTrack.id) {
                loadedSrcRef.current = fresh.streamUrl;
                audioRef.current.src = fresh.streamUrl;
                audioRef.current.load();
                audioRef.current.play().catch(() => {});
                usePlayerStore.getState().setAudioStreamDetails({
                  ...(fresh.details || {
                    codec: 'AAC',
                    bitrate: '320 kbps',
                    sampleRate: '44.1 kHz',
                    bitDepth: '16-bit',
                    channels: 'Stereo 2.0',
                    tier: 'high-quality',
                    tierLabel: 'High Quality (Lossless Unavailable)',
                    sizeEstimateMb: 6.8,
                    isRealLossless: false,
                  }),
                  tierLabel: 'High Quality (Lossless Unavailable)',
                });
              }
            } catch {}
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
            src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&enablejsapi=1&playsinline=1`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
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
