'use client';

import { applePreviewUrl, isAppleTrack } from '../lib/officialMusic';
import { safeExternalUrl } from '../lib/playbackSource';
import ScrollingTitle from './ScrollingTitle';
import {
  Check,
  Download,
  Film,
  Heart,
  ListMusic,
  Mic2,
  Moon,
  Orbit,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  SquarePlay,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { notify } from './InterfaceEffects';
import { canSaveAudioOffline, isTrackOffline, saveTrackOffline } from '../lib/offlineStorage';
import { usePlayerStore } from '../stores/usePlayerStore';
import EqualizerModal from './EqualizerModal';
import LyricsModal from './LyricsModal';
import QueueDrawer from './QueueDrawer';
import SpotifyImportModal from './SpotifyImportModal';
import SpotifyMobilePlayer from './SpotifyMobilePlayer';

function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export default function PlayerBar() {
  const {
    currentTrack,
    isPlaying,
    queue,
    progress,
    duration: fullDuration,
    volume,
    isMuted,
    isShuffled,
    repeatMode,
    likedTrackIds,
    downloadedTrackIds,
    playbackMode,
    isNowPlayingViewOpen,
    isSpotifyImportOpen,
    openSleepTimerModal,
    sleepTimerMinutes,
    togglePlay,
    nextTrack,
    prevTrack,
    seek,
    fastForward,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    toggleLike,
    markTrackDownloaded,
    togglePlaybackMode,
    toggleNowPlayingVideo,
    toggleNowPlayingView,
    setIsSpotifyImportOpen,
    isVerciOpen,
    setIsVerciOpen,
    verciStyle,
    setVerciStyle,
    isCanvasModeEnabled,
    toggleCanvasMode,
    audioStreamDetails,
    streamingQuality,
    setIsQualityModalOpen,
    isLyricsOpen,
    setIsLyricsOpen,
    isQueueOpen,
    setIsQueueOpen,
    isEqualizerOpen,
    setIsEqualizerOpen,
  } = usePlayerStore();

  const [isDownloading, setIsDownloading] = useState(false);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (
        e.defaultPrevented ||
        document.querySelector('dialog[open]') ||
        e.isComposing ||
        e.metaKey ||
        e.altKey ||
        (e.ctrlKey && e.code !== 'ArrowLeft' && e.code !== 'ArrowRight') ||
        target?.closest('input, textarea, select, summary, button, a, [contenteditable], [role="button"], [role="slider"], [role="textbox"]')
      ) {
        return;
      }

      switch (e.code) {
        case 'Space':
          e.preventDefault();
          togglePlay();
          break;
        case 'ArrowRight':
          if (e.ctrlKey) {
            nextTrack();
          } else {
            fastForward(10);
          }
          break;
        case 'ArrowLeft':
          if (e.ctrlKey) {
            prevTrack();
          } else {
            fastForward(-10);
          }
          break;
        case 'ArrowUp':
          e.preventDefault();
          setVolume(Math.min(1, volume + 0.05));
          break;
        case 'ArrowDown':
          e.preventDefault();
          setVolume(Math.max(0, volume - 0.05));
          break;
        case 'KeyM':
          toggleMute();
          break;
        case 'KeyS':
          toggleShuffle();
          break;
        case 'KeyR':
          cycleRepeat();
          break;
        case 'KeyL':
          if (currentTrack) toggleLike(currentTrack);
          break;
        case 'KeyQ':
          setIsQueueOpen((prev) => !prev);
          break;
        case 'KeyV':
          toggleNowPlayingVideo();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    togglePlay,
    nextTrack,
    prevTrack,
    fastForward,
    volume,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    currentTrack,
    toggleLike,
    toggleNowPlayingVideo,
  ]);

  const preview = currentTrack && isAppleTrack(currentTrack) && applePreviewUrl(currentTrack.streamUrl);
  const appleLink = currentTrack && preview && (safeExternalUrl(currentTrack.shareUrl || currentTrack.licenseUrl) ||
    'https://music.apple.com/song/' + currentTrack.providerTrackId);
  const isLiked = currentTrack ? likedTrackIds.has(currentTrack.id) : false;
  const isDownloaded = currentTrack ? downloadedTrackIds.has(currentTrack.id) : false;
  const duration = playbackMode === 'preview' ? Math.min(30, fullDuration) : fullDuration;
  const progressPercent = duration > 0 ? (progress / duration) * 100 : 0;

  useEffect(() => {
    let active = true;
    const id = currentTrack?.id;
    if (id && !isDownloaded) isTrackOffline(id).then(saved=>{ if (active && saved) markTrackDownloaded(id); });
    return () => { active = false; };
  },[currentTrack?.id,isDownloaded,markTrackDownloaded]);

  const handleDownload = async () => {
    if (!currentTrack) return;
    setIsDownloading(true);
    const ok = await saveTrackOffline(currentTrack);
    if (ok) {
      markTrackDownloaded(currentTrack.id);
    }
    notify(ok ? 'Saved for offline listening' : 'Could not download the audio. Try again when the track is ready.');
    setIsDownloading(false);
  };

  return (
    <>
      {/* Mobile Player Bottom Sheet */}
      <SpotifyMobilePlayer
        isDownloading={isDownloading}
        onDownload={handleDownload}
        onOpenLyrics={() => setIsLyricsOpen(true)}
        onOpenQueue={() => setIsQueueOpen(true)}
      />

      {/* Persistent Spotify Desktop Playback Bar */}
      <footer
        aria-label="Now playing bar"
        className="wl-player wl-glass hidden md:grid grid-cols-12 items-center h-[76px] lg:h-[84px] border-t px-3 xl:px-4 select-none z-40 shrink-0 text-white"
      >
        {/* Left (Col 1-3): Current Track Cover & Details & Heart */}
        <div className="col-span-3 flex items-center gap-2 min-w-0 pr-2">
          {currentTrack ? (
            <>
              <button
                type="button"
                aria-label="Open now playing"
                onClick={() => toggleNowPlayingView()}
                className="w-14 h-14 rounded-md bg-[#242424] overflow-hidden shrink-0 shadow-lg cursor-pointer group relative"
              >
                {currentTrack.artworkUrl ? (
                  <img
                    src={currentTrack.artworkUrl}
                    alt={currentTrack.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-spotify-subtext font-black text-sm">
                    W
                  </div>
                )}
              </button>

              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  {isPlaying && <span aria-hidden="true" className="wl-equalizer shrink-0"><i /><i /><i /></span>}
                  <button type="button" title={currentTrack.title} onClick={toggleNowPlayingView}
                    className="wl-title wl-theme-text overflow-hidden text-left text-sm font-bold">
                    <ScrollingTitle title={currentTrack.title} />
                  </button>
                  <button
                    onClick={() => setIsQualityModalOpen(true)}
                    title="Audio settings"
                    aria-label="Audio settings"
                    className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider shrink-0 transition-transform active:scale-95 cursor-pointer border ${
                      audioStreamDetails?.isRealLossless
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30 shadow-[0_0_8px_rgba(245,158,11,0.25)]'
                        : streamingQuality === 'high-efficiency'
                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                        : 'bg-white/10 hover:bg-white/15 text-white/70 hover:text-white border-white/15'
                    }`}
                  >
                    {audioStreamDetails?.isRealLossless ? 'FLAC' : 'Audio'}
                  </button>
                </div>
                <span className="text-spotify-subtext text-xs truncate mt-0.5">
                  {appleLink && (
                    <a href={appleLink} target="_blank" rel="noopener noreferrer" className="text-spotify-green underline">
                      Apple preview
                    </a>
                  )}
                  {appleLink && ' · '}{currentTrack.artistName}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => toggleLike(currentTrack)}
                  aria-pressed={isLiked}
                  className="wl-like text-spotify-subtext hover:text-white p-1"
                  title={isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs (L)'}
                >
                  <Heart
                    className={`w-4 h-4 transition-transform active:scale-125 ${
                      isLiked
                        ? 'text-spotify-green fill-spotify-green'
                        : 'text-spotify-subtext hover:text-white'
                    }`}
                  />
                </button>

                <button
                  disabled={isDownloading || isDownloaded || !currentTrack.streamUrl || !canSaveAudioOffline(currentTrack)}
                  onClick={handleDownload}
                  className="text-spotify-subtext hover:text-white p-1 transition-colors"
                  title={isDownloaded ? 'Saved in App Storage (Offline)' : canSaveAudioOffline(currentTrack) ? 'Download song for offline listening' : 'Offline download unavailable for this track'}
                >
                  {isDownloaded ? (
                    <Check className="w-4 h-4 text-spotify-green" />
                  ) : (
                    <Download className={`w-4 h-4 ${isDownloading ? 'animate-bounce text-spotify-green' : ''}`} />
                  )}
                </button>
              </div>
            </>
          ) : (
            <div className="text-spotify-subtext text-xs italic">
              Select a track to play
            </div>
          )}
        </div>

        {/* Center (Col 4-9): Transport Controls & Scrubber */}
        <div className="col-span-6 flex flex-col items-center gap-1.5 max-w-2xl mx-auto w-full">
          {/* Controls Row */}
          <div className="flex items-center wl-transport gap-4">
            {/* Mode Switch Badge */}
            <button
              onClick={() => togglePlaybackMode()}
              className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full border transition-all ${
                playbackMode === 'full'
                  ? 'border-spotify-green text-spotify-green bg-spotify-green/10 shadow-sm'
                  : 'border-white/20 text-spotify-subtext hover:text-white'
              }`}
              aria-pressed={playbackMode === 'preview'}
              title="Toggle 30-second previews"
            >
              {preview && playbackMode === 'full' ? 'Preview' : playbackMode === 'full' ? 'Full track' : '30s Snippet'}
            </button>

            {/* Shuffle */}
            <button
              onClick={() => toggleShuffle()}
              className={`transition-colors relative p-1 ${
                isShuffled ? 'text-spotify-green' : 'text-spotify-subtext hover:text-white'
              }`}
              aria-pressed={isShuffled}
              title={isShuffled ? 'Disable shuffle (S)' : 'Enable shuffle (S)'}
            >
              <Shuffle className="w-4 h-4" />
              {isShuffled && (
                <span className="w-1 h-1 bg-spotify-green rounded-full absolute -bottom-1 left-1/2 -translate-x-1/2" />
              )}
            </button>

            {/* Skip Back 10s */}
            <button
              onClick={() => fastForward(-10)}
              className="text-spotify-subtext hover:text-white transition-colors p-1 text-[11px] font-bold"
              title="Rewind 10s (Left Arrow)"
            >
              -10s
            </button>

            {/* Previous */}
            <button
              onClick={() => prevTrack()}
              className="text-spotify-subtext hover:text-white transition-colors p-1"
              title="Previous (Ctrl+Left)"
            >
              <SkipBack className="w-5 h-5 fill-current" />
            </button>

            {/* Main Spotify Play/Pause White Circle */}
            <button
              onClick={() => togglePlay()}
              disabled={!currentTrack && !queue.length}
              className="w-8 h-8 rounded-full bg-white hover:scale-105 active:scale-95 text-black flex items-center justify-center transition-all shadow-md disabled:opacity-50"
              title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>

            {/* Next */}
            <button
              onClick={() => nextTrack()}
              className="text-spotify-subtext hover:text-white transition-colors p-1"
              title="Next (Ctrl+Right)"
            >
              <SkipForward className="w-5 h-5 fill-current" />
            </button>

            {/* Skip Forward 10s */}
            <button
              onClick={() => fastForward(10)}
              className="text-spotify-subtext hover:text-white transition-colors p-1 text-[11px] font-bold"
              title="Forward 10s (Right Arrow)"
            >
              +10s
            </button>

            {/* Repeat */}
            <button
              onClick={() => cycleRepeat()}
              className={`transition-colors relative p-1 ${
                repeatMode !== 'off'
                  ? 'text-spotify-green'
                  : 'text-spotify-subtext hover:text-white'
              }`}
              title={`Repeat mode: ${repeatMode} (R)`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="w-4 h-4" />
              ) : (
                <Repeat className="w-4 h-4" />
              )}
              {repeatMode !== 'off' && (
                <span className="w-1 h-1 bg-spotify-green rounded-full absolute -bottom-1 left-1/2 -translate-x-1/2" />
              )}
            </button>
          </div>

          {/* Progress Bar & Timestamps */}
          <div className="w-full flex items-center gap-2 text-[11px] text-spotify-subtext font-mono">
            <span className="w-10 text-right tabular-nums">{formatTime(progress)}</span>

            <div className="wl-scrubber flex-1 relative group flex items-center cursor-pointer h-4">
              {/* Background Bar */}
              <div className="w-full h-1 bg-[#4d4d4d] rounded-full overflow-hidden">
                {/* Progress Fill (White turning Spotify Green on Hover) */}
                <div
                  className="wl-range-fill h-full w-full bg-spotify-green"
                  style={{ transform: `scaleX(${progressPercent / 100})` }}
                />
              </div>

              {/* Spotify Circular Scrubber Thumb */}
              <div
                className="wl-thumb w-3 h-3 bg-spotify-green rounded-full shadow-lg absolute -translate-x-1/2 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity"
                style={{ left: `${progressPercent}%` }}
              />

              <input
                type="range"
                aria-label="Playback position"
                aria-valuetext={`${formatTime(progress)} of ${formatTime(duration)}`}
                disabled={!currentTrack || duration <= 0}
                min={0}
                max={duration > 0 ? duration : 1}
                step={0.1}
                value={progress}
                onChange={event => seek(event.currentTarget.valueAsNumber)}
                className="absolute inset-0 w-full opacity-0 cursor-pointer"
              />
            </div>

            <span className="w-10 tabular-nums">{formatTime(duration)}</span>
          </div>
        </div>

        {/* Right (Col 10-12): Video, Lyrics, Now Playing View, Volume */}
        <div className="wl-tools col-span-3 flex items-center justify-end gap-1 text-spotify-subtext">
          {/* 25s Highlight Canvas Video Toggle */}
          <button
            onClick={() => toggleCanvasMode()}
            title={isCanvasModeEnabled ? 'Canvas Mode Active (Playing 25s Highlight Video)' : 'Enable 25s Video Canvas'}
            className={`p-1.5 transition-colors relative ${
              isCanvasModeEnabled ? 'text-spotify-green' : 'hover:text-white'
            }`}
          >
            <Film className="w-4 h-4" />
            {isCanvasModeEnabled && (
              <span className="w-1 h-1 bg-spotify-green rounded-full absolute bottom-0 left-1/2 -translate-x-1/2 shadow-[0_0_8px_#1DB954]" />
            )}
          </button>

          {/* Now Playing View Toggle */}
          <button
            onClick={() => toggleNowPlayingView()}
            title={isNowPlayingViewOpen ? 'Hide Now Playing View' : 'Now Playing View'}
            className={`p-1.5 transition-colors relative ${
              isNowPlayingViewOpen ? 'text-spotify-green' : 'hover:text-white'
            }`}
          >
            <SquarePlay className="w-4 h-4" />
            {isNowPlayingViewOpen && (
              <span className="w-1 h-1 bg-spotify-green rounded-full absolute bottom-0 left-1/2 -translate-x-1/2" />
            )}
          </button>

          {/* Lyrics Button */}
          <button
            onClick={() => setIsLyricsOpen((prev) => !prev)}
            disabled={!currentTrack}
            title="Lyrics"
            className={`p-1.5 transition-colors relative ${
              isLyricsOpen ? 'text-spotify-green' : 'hover:text-white'
            }`}
          >
            <Mic2 className="w-4 h-4" />
            {isLyricsOpen && (
              <span className="w-1 h-1 bg-spotify-green rounded-full absolute bottom-0 left-1/2 -translate-x-1/2" />
            )}
          </button>

          {/* Verci & Lumn Cosmic Mode + Quick Modes */}
          <button
            type="button"
            onClick={() => {
              setVerciStyle('conversations');
              setIsVerciOpen(true);
            }}
            title="Verci Conversations (Synced Chat & Native Cards)"
            className={`wl-quick-mode px-2 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider border transition-colors ${
              isVerciOpen && verciStyle === 'conversations'
                ? 'bg-[#0A84FF]/20 text-[#38bdf8] border-[#0A84FF]/40'
                : 'border-white/10 text-spotify-subtext hover:text-white hover:border-white/30'
            }`}
          >
            Chat
          </button>

          <button
            type="button"
            onClick={() => {
              setVerciStyle('native');
              setIsVerciOpen(true);
            }}
            title="Verci Native Design Cards & Rim Glow"
            className={`wl-quick-mode px-2 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider border transition-colors ${
              isVerciOpen && verciStyle === 'native'
                ? 'bg-spotify-green/20 text-spotify-green border-spotify-green/40'
                : 'border-white/10 text-spotify-subtext hover:text-white hover:border-white/30'
            }`}
          >
            Cards
          </button>

          <button
            onClick={() => setIsVerciOpen(!isVerciOpen)}
            title="Verci & Lumn Cosmic Mode (Constellation Lyrics & Ambient Glow)"
            className={`p-1.5 transition-colors relative ${
              isVerciOpen ? 'text-amber-400' : 'hover:text-amber-300 text-white/70'
            }`}
          >
            <Orbit className="w-4 h-4 animate-spin-slow" />
            {isVerciOpen && (
              <span className="w-1 h-1 bg-amber-400 rounded-full absolute bottom-0 left-1/2 -translate-x-1/2 shadow-[0_0_8px_#fbbf24]" />
            )}
          </button>

          {/* Queue Button */}
          <button
            onClick={() => setIsQueueOpen((prev) => !prev)}
            aria-haspopup="dialog"
            title="Queue (Q)"
            className={`p-1.5 transition-colors relative ${
              isQueueOpen ? 'text-spotify-green' : 'hover:text-white'
            }`}
          >
            <ListMusic className="w-4 h-4" />
            {isQueueOpen && (
              <span className="w-1 h-1 bg-spotify-green rounded-full absolute bottom-0 left-1/2 -translate-x-1/2" />
            )}
          </button>

          {/* Equalizer */}
          <button
            onClick={() => setIsEqualizerOpen(true)}
            title="10-band equalizer"
            className="hover:text-white transition-colors p-1.5"
          >
            <Sliders className="w-4 h-4" />
          </button>

          {/* Sleep Timer */}
          <button
            onClick={() => openSleepTimerModal()}
            title={sleepTimerMinutes !== null ? 'Sleep Timer Active' : 'Sleep Timer'}
            className={`p-1.5 transition-colors relative ${
              sleepTimerMinutes !== null ? 'text-spotify-green' : 'hover:text-white'
            }`}
          >
            <Moon className="w-4 h-4" />
            {sleepTimerMinutes !== null && (
              <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-spotify-green animate-pulse" />
            )}
          </button>

          {/* Volume Slider */}
          <div className="flex items-center gap-2 group w-24 shrink-0">
            <button
              onClick={() => toggleMute()}
              className="hover:text-white transition-colors p-0.5"
              title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-4 h-4 text-spotify-subtext" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>

            <div className="flex-1 relative flex items-center h-3 cursor-pointer">
              <div className="w-full h-1 bg-[#4d4d4d] rounded-full overflow-hidden">
                <div
                  className="wl-range-fill h-full w-full bg-spotify-green"
                  style={{ width: `${isMuted ? 0 : volume * 100}%` }}
                />
              </div>

              {/* Thumb */}
              <div
                className="w-3 h-3 bg-white rounded-full shadow-lg absolute -translate-x-1/2 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity"
                style={{ left: `${isMuted ? 0 : volume * 100}%` }}
              />

              <input
                type="range"
                aria-label="Volume"
                min={0}
                max={1}
                step={0.01}
                value={isMuted ? 0 : volume}
                onChange={(e) => setVolume(parseFloat(e.target.value))}
                className="absolute inset-0 w-full opacity-0 cursor-pointer"
              />
            </div>
          </div>

        </div>
      </footer>

      {/* Floating Drawers & Modals */}
      <LyricsModal isOpen={isLyricsOpen} onClose={() => setIsLyricsOpen(false)} />
      <QueueDrawer isOpen={isQueueOpen} onClose={() => setIsQueueOpen(false)} />
      <EqualizerModal
        isOpen={isEqualizerOpen}
        onClose={() => setIsEqualizerOpen(false)}
      />
      <SpotifyImportModal
        isOpen={isSpotifyImportOpen}
        onClose={() => setIsSpotifyImportOpen(false)}
      />
    </>
  );
}
