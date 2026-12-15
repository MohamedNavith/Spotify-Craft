'use client';

import {
  ArrowRight,
  Check,
  Headphones,
  Heart,
  MapPin,
  Mic2,
  Navigation,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { NativeDesignVariant } from '../stores/usePlayerStore';
import { UnifiedTrack } from '../types';

export interface VerciLyricLine {
  time: number;
  text: string;
}

interface StageProps {
  track: UnifiedTrack;
  lyrics: VerciLyricLine[];
  plainLyrics: string | null;
  activeLineIndex: number;
  progress: number;
  duration: number;
  isPlaying: boolean;
  dominantColor: string;
  secondaryColor: string;
  fontClass: string;
  textSize: number;
  currentTimeStr: string;
  currentDateStr: string;
  lockscreenOverlay: boolean;
  nativeVariant: NativeDesignVariant;
  isShuffled: boolean;
  repeatMode: 'off' | 'all' | 'one';
  togglePlay: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  seek: (seconds: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  onOpenStudioMenu: () => void;
}

type ConversationCardKind =
  | 'incoming'
  | 'outgoing'
  | 'music'
  | 'notes'
  | 'map-pin'
  | 'route';

type NativeCardKind =
  | 'pay-sheet'
  | 'cash-pill'
  | 'heart-pill'
  | 'gradient-card'
  | 'map-pin'
  | 'route'
  | 'imessage-blue';

function stableHash(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const CONVERSATION_LOCATIONS = [
  'Copacabana, Rio de Janeiro',
  'Marina Bay, Singapore',
  'Pacific Coast Highway, CA',
  'Shibuya Crossing, Tokyo',
  'Bandra West, Mumbai',
];

function classifyConversationCard(line: VerciLyricLine, idx: number, hash: number): ConversationCardKind {
  const lower = line.text.toLowerCase();
  if (/(speed|road|drive|highway|pch|car|ride|street|mile)/.test(lower) && idx % 2 === 0) {
    return 'route';
  }
  if (/(hold|tight|city|beach|night|place|world|around)/.test(lower) && idx % 5 === 2) {
    return 'map-pin';
  }
  if (idx > 0 && idx % 7 === 4) return 'music';
  if (idx > 0 && idx % 9 === 5) return 'route';
  if (idx > 0 && idx % 11 === 8) return 'map-pin';
  if (idx > 0 && idx % 6 === 2 && line.text.length < 44) return 'notes';
  if (hash % 2 === 1 || idx % 2 === 1) return 'outgoing';
  return 'incoming';
}

function classifyNativeCard(
  variant: NativeDesignVariant,
  line: VerciLyricLine,
  idx: number,
  hash: number,
): NativeCardKind {
  if (variant === 'money') {
    return idx % 3 === 1 ? 'cash-pill' : 'pay-sheet';
  }
  if (variant === 'map') {
    return idx % 2 === 0 ? 'map-pin' : 'route';
  }
  if (variant === 'notifications') {
    const cycle: NativeCardKind[] = ['heart-pill', 'gradient-card', 'imessage-blue', 'gradient-card'];
    return cycle[(idx + (hash % 2)) % cycle.length];
  }
  const mixedCycle: NativeCardKind[] = [
    'pay-sheet',
    'heart-pill',
    'gradient-card',
    'cash-pill',
    'map-pin',
    'imessage-blue',
    'route',
  ];
  return mixedCycle[(idx + (hash % 3)) % mixedCycle.length];
}

export function VerciConversationsStage({
  track,
  lyrics,
  plainLyrics,
  activeLineIndex,
  isPlaying,
  dominantColor,
  fontClass,
  textSize,
  currentTimeStr,
  currentDateStr,
  lockscreenOverlay,
  isShuffled,
  repeatMode,
  togglePlay,
  nextTrack,
  prevTrack,
  seek,
  toggleShuffle,
  cycleRepeat,
}: StageProps) {
  const feedRef = useRef<HTMLDivElement | null>(null);
  const activeBubbleRef = useRef<HTMLButtonElement | null>(null);

  const displayLines: VerciLyricLine[] = useMemo(() => {
    if (lyrics.length > 0) return lyrics;
    if (plainLyrics) {
      return plainLyrics
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 24)
        .map((text, idx) => ({ time: idx * 3.5, text }));
    }
    return [
      { time: 0, text: `${track.title} — ${track.artistName}` },
      { time: 3, text: 'Synced conversation lyrics ready' },
    ];
  }, [lyrics, plainLyrics, track.artistName, track.title]);

  const effectiveIdx = lyrics.length > 0 ? Math.max(0, activeLineIndex) : 0;

  useEffect(() => {
    if (activeBubbleRef.current && feedRef.current) {
      activeBubbleRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [effectiveIdx]);

  const visibleStart = Math.max(0, effectiveIdx - 5);
  const visibleEnd = Math.min(displayLines.length, effectiveIdx + 2);
  const visibleSlice = displayLines.slice(visibleStart, visibleEnd);

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center overflow-hidden">
      {/* Optional Lockscreen Wallpaper Layer matching Clip 2 */}
      {lockscreenOverlay && (
        <>
          {track.artworkUrl && (
            <img
              src={track.artworkUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover scale-105 opacity-45 brightness-75 saturate-110 pointer-events-none select-none transition-all duration-700"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/35 to-black/80 pointer-events-none" />
          <div className="relative z-10 flex flex-col items-center text-center pt-1 pb-2 pointer-events-none select-none">
            <span className="text-[11px] font-semibold tracking-wider text-white/75">
              {currentDateStr}
            </span>
            <span className="text-4xl sm:text-5xl font-light tracking-tight text-white/90 font-sans drop-shadow-lg leading-none mt-0.5">
              {currentTimeStr}
            </span>
          </div>
        </>
      )}

      {/* Left Vertical Quick Control Dock matching Clip 2 lockscreen dock */}
      {lockscreenOverlay && (
        <aside
          aria-label="Lockscreen player dock"
          className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-30 items-center gap-2"
        >
          <div className="flex flex-col items-center gap-2 p-2 rounded-full bg-black/55 backdrop-blur-2xl border border-white/15 shadow-2xl">
            <button
              type="button"
              onClick={toggleShuffle}
              aria-label="Toggle shuffle"
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                isShuffled ? 'bg-white text-black' : 'text-white/75 hover:bg-white/15'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={prevTrack}
              aria-label="Previous track"
              className="w-8 h-8 rounded-full text-white/85 hover:bg-white/15 flex items-center justify-center"
            >
              <SkipBack className="w-3.5 h-3.5 fill-current" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-9 h-9 rounded-full bg-white/95 text-black hover:scale-105 transition-transform flex items-center justify-center shadow"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={nextTrack}
              aria-label="Next track"
              className="w-8 h-8 rounded-full text-white/85 hover:bg-white/15 flex items-center justify-center"
            >
              <SkipForward className="w-3.5 h-3.5 fill-current" />
            </button>
            <button
              type="button"
              onClick={cycleRepeat}
              aria-label={`Repeat ${repeatMode}`}
              className={`w-8 h-8 rounded-full flex items-center justify-center ${
                repeatMode !== 'off' ? 'bg-spotify-green text-black' : 'text-white/75 hover:bg-white/15'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="w-3.5 h-3.5" />
              ) : (
                <Repeat className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          <div className="flex flex-col items-center gap-2 py-2.5 px-1.5 rounded-full bg-black/50 backdrop-blur-2xl border border-white/15 shadow-xl">
            <div className="w-7 h-7 rounded-full bg-white text-black flex items-center justify-center shadow">
              <Headphones className="w-3.5 h-3.5" />
            </div>
            <span className="w-1.5 h-10 rounded-full bg-white/25 overflow-hidden relative">
              <span
                className="absolute bottom-0 inset-x-0 rounded-full transition-all"
                style={{ height: isPlaying ? '72%' : '30%', backgroundColor: dominantColor }}
              />
            </span>
          </div>
        </aside>
      )}

      {/* Scrolling iMessage & Rich OS Cards Thread */}
      <div
        ref={feedRef}
        className="relative z-20 w-full max-w-xl flex-1 overflow-y-auto no-scrollbar px-4 sm:px-8 py-4 flex flex-col justify-center gap-3.5"
      >
        {visibleSlice.map((line, offset) => {
          const idx = visibleStart + offset;
          const isActive = idx === effectiveIdx;
          const isFuture = idx > effectiveIdx;
          const hash = stableHash(`${track.id}_${idx}_${line.text}`);
          const kind = classifyConversationCard(line, idx, hash);
          const locationName = CONVERSATION_LOCATIONS[hash % CONVERSATION_LOCATIONS.length];
          const fontPx = Math.round((textSize / 100) * (isActive ? 17 : 14));

          const containerOpacity = isFuture
            ? 'opacity-30 scale-[0.97]'
            : isActive
            ? 'opacity-100 scale-100'
            : idx === effectiveIdx - 1
            ? 'opacity-80 scale-[0.99]'
            : 'opacity-45 scale-[0.97]';

          const alignment =
            kind === 'outgoing' || kind === 'music' ? 'self-end items-end' : 'self-start items-start';

          return (
            <button
              key={`${idx}-${line.time}`}
              ref={isActive ? activeBubbleRef : null}
              type="button"
              onClick={() => seek(line.time)}
              className={`max-w-[85%] text-left flex flex-col transition-all duration-300 ease-out cursor-pointer ${alignment} ${containerOpacity}`}
              style={{ fontSize: `${fontPx}px` }}
            >
              {kind === 'music' && (
                <div className="w-full min-w-[240px] max-w-[330px] rounded-2xl overflow-hidden border border-white/25 bg-gradient-to-br from-[#e11d48]/90 via-[#9f1239]/90 to-[#3b0718]/95 backdrop-blur-xl p-3.5 shadow-[0_14px_35px_rgba(225,29,72,0.35)]">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {track.artworkUrl ? (
                        <img
                          src={track.artworkUrl}
                          alt=""
                          className="w-6 h-6 rounded object-cover border border-white/20 shrink-0"
                        />
                      ) : (
                        <span className="w-6 h-6 rounded bg-white/20 flex items-center justify-center text-[10px] font-bold">
                          ♪
                        </span>
                      )}
                      <div className="min-w-0 leading-tight">
                        <div className="text-[11px] font-bold text-white truncate">{track.title}</div>
                        <div className="text-[9.5px] text-white/75 truncate">{track.artistName}</div>
                      </div>
                    </div>
                    <span className="wl-equalizer text-white shrink-0" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                  </div>
                  <p className={`${fontClass} text-white font-bold leading-snug`}>{line.text}</p>
                </div>
              )}

              {kind === 'notes' && (
                <div className="min-w-[210px] max-w-[320px] rounded-2xl overflow-hidden border border-white/15 bg-[#1C1C1E]/95 backdrop-blur-xl shadow-xl">
                  <div className="h-2.5 bg-amber-400 w-full" />
                  <div className="px-4 py-2.5">
                    <span className="text-[9.5px] uppercase tracking-wider font-bold text-amber-300/80 block mb-0.5">
                      Notes • Lyric
                    </span>
                    <p className={`${fontClass} text-white font-semibold leading-snug`}>{line.text}</p>
                  </div>
                </div>
              )}

              {kind === 'map-pin' && (
                <div className="min-w-[240px] max-w-[340px] rounded-2xl overflow-hidden border border-white/20 bg-[#141519]/95 backdrop-blur-xl shadow-2xl">
                  <div
                    className="h-14 relative flex items-center justify-between px-3.5"
                    style={{
                      backgroundImage:
                        'radial-gradient(circle at 55% 45%, rgba(10,132,255,0.42), rgba(15,23,42,0.92)), linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
                      backgroundSize: '100% 100%, 18px 18px, 18px 18px',
                    }}
                  >
                    <span className="text-[11px] font-bold text-white/90 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#38bdf8]" />
                      Maps
                    </span>
                    <span className="w-7 h-7 rounded-full bg-[#38bdf8]/25 border border-[#38bdf8] flex items-center justify-center shadow-[0_0_15px_rgba(56,189,248,0.6)]">
                      <MapPin className="w-3.5 h-3.5 text-[#38bdf8]" />
                    </span>
                  </div>
                  <div className="px-4 py-2.5">
                    <p className={`${fontClass} text-white font-bold leading-snug`}>{line.text}</p>
                    <p className="text-[11px] text-white/55 mt-1 flex items-center gap-1">
                      <Navigation className="w-3 h-3 text-white/45" />
                      {locationName}
                    </p>
                  </div>
                </div>
              )}

              {kind === 'route' && (
                <div className="min-w-[250px] max-w-[350px] rounded-2xl overflow-hidden border border-white/20 bg-[#0d1117]/95 backdrop-blur-xl p-3.5 shadow-2xl">
                  <div className="relative h-14 mb-2 rounded-xl overflow-hidden bg-black/50 border border-white/10">
                    <div className="absolute top-1.5 left-2 px-2 py-0.5 rounded-full bg-white/10 text-[9.5px] font-mono text-cyan-300">
                      • 1.2 mi · Live Route
                    </div>
                    <svg className="w-full h-full" viewBox="0 0 240 60" fill="none">
                      <path
                        d="M 18 46 Q 95 26 214 14"
                        stroke="#38bdf8"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      <circle cx="78" cy="33" r="5" fill="#38bdf8" fillOpacity="0.35" />
                      <circle cx="78" cy="33" r="2.8" fill="#38bdf8" />
                      <circle cx="214" cy="14" r="3.5" fill="#ef4444" />
                    </svg>
                  </div>
                  <p className={`${fontClass} text-white font-bold leading-snug`}>{line.text}</p>
                </div>
              )}

              {kind === 'outgoing' && (
                <div
                  className={`px-4 py-2.5 rounded-2xl rounded-br-sm bg-[#0A84FF] text-white shadow-[0_10px_28px_rgba(10,132,255,0.35)] ${
                    isActive ? 'ring-1 ring-white/30' : ''
                  }`}
                >
                  <p className={`${fontClass} font-semibold leading-snug`}>{line.text}</p>
                </div>
              )}

              {kind === 'incoming' && (
                <div
                  className={`px-4 py-2.5 rounded-2xl rounded-bl-sm bg-[#1C1C1E]/95 border border-white/12 text-white shadow-lg ${
                    isActive ? 'ring-1 ring-white/25' : ''
                  }`}
                >
                  <p className={`${fontClass} font-semibold leading-snug`}>{line.text}</p>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {lockscreenOverlay && (
        <div className="relative z-20 pb-1 text-[10px] text-white/45 tracking-wide pointer-events-none">
          Lockscreen overlay active • Tap any bubble to seek
        </div>
      )}
    </div>
  );
}

export function VerciNativeDesignStage({
  track,
  lyrics,
  plainLyrics,
  activeLineIndex,
  progress,
  dominantColor,
  fontClass,
  textSize,
  nativeVariant,
  onOpenStudioMenu,
}: StageProps) {
  const activeLine: VerciLyricLine =
    lyrics[activeLineIndex] ||
    (plainLyrics
      ? { time: 0, text: plainLyrics.split('\n').find(Boolean)?.trim() || track.title }
      : { time: 0, text: track.title });
  const nextLine = lyrics[activeLineIndex + 1] || null;
  const lineDur = nextLine ? Math.max(1.2, nextLine.time - activeLine.time) : 3.5;
  const lineElapsed = Math.max(0, progress - activeLine.time);
  const isActionCompleted = lineElapsed / lineDur >= 0.45;

  const hash = stableHash(`${track.id}_${activeLineIndex}_${activeLine.text}`);
  const kind = classifyNativeCard(nativeVariant, activeLine, Math.max(0, activeLineIndex), hash);
  const locationName = CONVERSATION_LOCATIONS[hash % CONVERSATION_LOCATIONS.length];
  const words = activeLine.text.split(/\s+/).filter(Boolean);
  const leadWord = words.slice(0, 2).join(' ') || track.title;
  const bodyScale = textSize / 100;

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-between px-4 py-4">
      <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/40 flex items-center gap-2">
        <Sparkles className="w-3 h-3 text-spotify-green" />
        <span>Native Design • {nativeVariant}</span>
      </div>

      {/* Center OS Notification / Interactive Card matching Clip 1 */}
      <div className="w-full max-w-md flex flex-col items-center justify-center my-auto animate-in fade-in zoom-in-95 duration-200">
        {kind === 'pay-sheet' && (
          <div className="w-full flex flex-col items-center gap-2.5">
            <div className="w-[88%] rounded-2xl border border-white/15 bg-white/10 backdrop-blur-2xl px-4 py-2.5 flex items-center justify-between shadow-xl">
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">{leadWord}</p>
                <p className="text-[11px] text-white/70 flex items-center gap-1 truncate">
                  <MapPin className="w-3 h-3 text-sky-400" />
                  <span>{locationName}</span>
                </p>
              </div>
              <span className="text-xs font-extrabold tracking-tight text-white/95 bg-black/50 px-2.5 py-1 rounded-full border border-white/15">
                Wallet Pay
              </span>
            </div>

            <div className="w-full rounded-3xl border border-white/15 bg-[#121316]/95 backdrop-blur-2xl px-5 py-4 flex items-center justify-between gap-4 shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
              <div className="min-w-0">
                <span className="text-xs text-white/55 font-medium block mb-0.5">
                  Pay {track.artistName}
                </span>
                <p
                  className={`${fontClass} text-white font-black leading-tight break-words`}
                  style={{ fontSize: `${Math.round(bodyScale * 24)}px` }}
                >
                  {activeLine.text}
                </p>
              </div>
              <div className="flex flex-col items-center gap-1 shrink-0">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 border-2 ${
                    isActionCompleted
                      ? 'bg-[#0A84FF] border-[#0A84FF] text-white shadow-[0_0_20px_rgba(10,132,255,0.6)]'
                      : 'bg-transparent border-[#0A84FF] text-[#0A84FF]'
                  }`}
                >
                  {isActionCompleted ? (
                    <Check className="w-5 h-5 stroke-[3]" />
                  ) : (
                    <ArrowRight className="w-5 h-5 stroke-[2.5]" />
                  )}
                </div>
                <span className="text-[10px] font-semibold text-white/60">
                  {isActionCompleted ? 'Done' : 'Confirm'}
                </span>
              </div>
            </div>
          </div>
        )}

        {kind === 'cash-pill' && (
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#16171B]/95 backdrop-blur-2xl px-6 py-5 shadow-2xl">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white/75 mb-1.5">
              <Wallet className="w-4 h-4 text-white" />
              <span>Cash</span>
            </div>
            <p
              className={`${fontClass} text-white font-black text-center leading-tight`}
              style={{ fontSize: `${Math.round(bodyScale * 30)}px` }}
            >
              {activeLine.text}
            </p>
          </div>
        )}

        {kind === 'heart-pill' && (
          <div className="w-full max-w-sm rounded-3xl border border-emerald-400/30 bg-gradient-to-br from-[#0f2f22] to-[#081510] px-6 py-5 flex items-center gap-4 shadow-[0_20px_50px_rgba(29,185,84,0.28)]">
            <div className="w-11 h-11 rounded-full bg-spotify-green text-black flex items-center justify-center shrink-0 shadow-lg">
              <Heart className="w-6 h-6 fill-current" />
            </div>
            <p
              className={`${fontClass} text-white font-black leading-tight`}
              style={{ fontSize: `${Math.round(bodyScale * 24)}px` }}
            >
              {activeLine.text}
            </p>
          </div>
        )}

        {kind === 'gradient-card' && (
          <div className="w-full max-w-md rounded-3xl p-6 border border-white/25 bg-gradient-to-br from-[#cbd5ff] via-[#e2e8f0] to-[#f5c2d9] text-slate-900 shadow-[0_24px_60px_rgba(165,180,252,0.35)]">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-700/80 block mb-2">
              {track.title}
            </span>
            <p
              className={`${fontClass} font-black leading-tight`}
              style={{ fontSize: `${Math.round(bodyScale * 24)}px` }}
            >
              {activeLine.text}
            </p>
          </div>
        )}

        {kind === 'map-pin' && (
          <div className="w-full rounded-3xl overflow-hidden border border-white/20 bg-[#141519]/95 shadow-2xl">
            <div
              className="h-20 px-5 flex items-center justify-between"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 60% 50%, rgba(10,132,255,0.45), rgba(15,23,42,0.95)), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px)',
                backgroundSize: '100% 100%, 22px 22px, 22px 22px',
              }}
            >
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-sky-400" />
                Maps
              </span>
              <span className="text-[11px] text-white/75">{locationName}</span>
            </div>
            <div className="p-5">
              <p
                className={`${fontClass} text-white font-black leading-tight`}
                style={{ fontSize: `${Math.round(bodyScale * 24)}px` }}
              >
                {activeLine.text}
              </p>
            </div>
          </div>
        )}

        {kind === 'route' && (
          <div className="w-full rounded-3xl border border-white/20 bg-[#0d1117]/95 p-5 shadow-2xl">
            <div className="relative h-20 mb-3 rounded-2xl overflow-hidden bg-black/50 border border-white/10">
              <span className="absolute top-2 left-3 px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-mono text-cyan-300">
                Live Route • {track.artistName}
              </span>
              <svg className="w-full h-full" viewBox="0 0 320 80" fill="none">
                <path
                  d="M 24 62 Q 140 34 292 18"
                  stroke="#38bdf8"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <circle cx="110" cy="44" r="7" fill="#38bdf8" fillOpacity="0.35" />
                <circle cx="110" cy="44" r="3.5" fill="#38bdf8" />
                <circle cx="292" cy="18" r="4.5" fill="#ef4444" />
              </svg>
            </div>
            <p
              className={`${fontClass} text-white font-black leading-tight`}
              style={{ fontSize: `${Math.round(bodyScale * 23)}px` }}
            >
              {activeLine.text}
            </p>
          </div>
        )}

        {kind === 'imessage-blue' && (
          <div className="px-6 py-3.5 rounded-3xl rounded-br-md bg-[#0A84FF] text-white shadow-[0_14px_38px_rgba(10,132,255,0.45)] max-w-sm">
            <p
              className={`${fontClass} font-bold leading-tight`}
              style={{ fontSize: `${Math.round(bodyScale * 24)}px` }}
            >
              {activeLine.text}
            </p>
          </div>
        )}
      </div>

      {/* Minimal Floating Player Companion Pill matching Clip 1 laptop dock */}
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/8 backdrop-blur-xl border border-white/12 text-[11px] text-white/75 shadow-lg">
        <span
          className="w-2 h-2 rounded-full"
          style={{ backgroundColor: dominantColor }}
        />
        <span className="truncate max-w-[160px] font-semibold">{track.title}</span>
        <button
          type="button"
          onClick={onOpenStudioMenu}
          className="ml-1 px-2.5 py-0.5 rounded-full bg-white/12 hover:bg-white/20 text-white font-bold flex items-center gap-1 transition-colors"
        >
          <Sliders className="w-3 h-3 text-spotify-green" />
          <span>Preset</span>
        </button>
        <span className="hidden sm:inline-flex items-center gap-1 text-white/50">
          <Mic2 className="w-3 h-3" />
          Synced
        </span>
      </div>
    </div>
  );
}
