'use client';

import { Check, X } from 'lucide-react';
import { useState } from 'react';
import { usePlayerStore } from '../stores/usePlayerStore';
import { StreamingQuality } from '../types';
import PlayerDialog from './PlayerDialog';

const options: { id: StreamingQuality; title: string; subtitle: string }[] = [
  { id: 'none', title: 'Automatic', subtitle: 'Use the default stream' },
  { id: 'high-efficiency', title: 'High Efficiency', subtitle: 'Use less mobile data' },
  { id: 'high-quality', title: 'High Quality', subtitle: 'Prefer a higher bitrate' },
  { id: 'lossless', title: 'Lossless', subtitle: 'Request FLAC where available' },
];

export function QualityOptions() {
  const { streamingQuality, setStreamingQuality, currentTrack, playback, audioStreamDetails } = usePlayerStore();
  const [pending, setPending] = useState<StreamingQuality | null>(null);

  function select(id: StreamingQuality) {
    if (id === streamingQuality) return;
    if (id === 'lossless' || id === 'hi-res-lossless') setPending(id);
    else setStreamingQuality(id);
  }

  return (
    <div className="grid gap-4 text-spotify-text">
      <div className="divide-y divide-spotify-border/40 rounded-2xl border border-spotify-border/40 bg-spotify-card">
        {options.map(({ id, title, subtitle }) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === streamingQuality}
            onClick={() => select(id)}
            className="flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left hover:bg-spotify-elevated"
          >
            <span className="grid gap-1">
              <span className="text-sm font-bold">{title}</span>
              <span className="text-xs text-spotify-subtext">{subtitle}</span>
            </span>
            {id === streamingQuality && <Check className="shrink-0 text-spotify-green" size={20} />}
          </button>
        ))}
      </div>
      <p className="text-sm leading-relaxed text-spotify-subtext">
        Applies to the next supported track. Jamendo can supply alternate formats when configured. The provider and your device determine playback quality.
        Local files and downloads keep their original format.
      </p>
      {currentTrack && (
        <div className="grid gap-1 rounded-xl bg-spotify-elevated p-4 text-sm">
          <strong className="truncate">{currentTrack.title}</strong>
          <span className="text-spotify-subtext">
            {audioStreamDetails
              ? `Requested: ${audioStreamDetails.requestedLabel || options.find(o => o.id === streamingQuality)?.title || 'High Quality'} · Delivered: ${audioStreamDetails.deliveredFormat || audioStreamDetails.tierLabel}`
              : currentTrack.streamUrl || playback?.streamUrl
                ? 'Loading stream format…'
                : 'Catalog metadata only — no playable stream'}
          </span>
          {audioStreamDetails?.fallbackReason && (
            <span className="text-xs text-amber-300">{audioStreamDetails.fallbackReason}</span>
          )}
        </div>
      )}
      {pending && (
        <PlayerDialog label="Confirm streaming quality" className="wl-center" onClose={() => setPending(null)}>
          <div className="grid max-h-full w-full max-w-sm gap-4 overflow-auto rounded-2xl bg-spotify-card p-5">
            <h3 className="text-lg font-bold">Use {options.find(o => o.id === pending)?.title}?</h3>
            <p className="text-sm text-spotify-subtext">Lossless audio can use significantly more mobile data. Your provider may supply a lower quality stream.</p>
            <button className="rounded-full bg-spotify-green py-3 font-bold text-black"
              onClick={() => { setStreamingQuality(pending); setPending(null); }}>Confirm</button>
            <button className="rounded-full py-2 font-bold" onClick={() => setPending(null)}>Keep current setting</button>
          </div>
        </PlayerDialog>
      )}
    </div>
  );
}

export default function StreamingQualityModal() {
  const open = usePlayerStore(s => s.isQualityModalOpen);
  const close = usePlayerStore(s => s.setIsQualityModalOpen);
  if (!open) return null;
  return (
    <PlayerDialog label="Audio settings" className="wl-center" onClose={() => close(false)}>
      <div className="wl-scroll max-h-full w-full max-w-md overflow-auto rounded-2xl bg-spotify-base p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Streaming quality</h2>
          <button aria-label="Close audio settings" className="wl-icon-button" onClick={() => close(false)}><X size={20} /></button>
        </div>
        <QualityOptions />
      </div>
    </PlayerDialog>
  );
}
