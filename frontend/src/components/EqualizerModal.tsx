'use client';

import PlayerDialog from './PlayerDialog';

import { Sliders, X } from 'lucide-react';
import { supportsEffects, useEqualizer } from '../lib/equalizer';
import { usePlayerStore } from '../stores/usePlayerStore';

const BANDS = [
  '32Hz',
  '64Hz',
  '125Hz',
  '250Hz',
  '500Hz',
  '1kHz',
  '2kHz',
  '4kHz',
  '8kHz',
  '16kHz',
];

const PRESETS: Record<string, number[]> = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Bass Boost': [6, 5, 4, 2, 0, 0, 0, 0, 0, 0],
  Electronic: [4, 3, 1, 0, -2, 2, 1, 2, 4, 4],
  Rock: [5, 3, 2, 0, -1, 0, 2, 3, 4, 4],
  Acoustic: [3, 2, 1, 1, 2, 2, 3, 3, 2, 1],
  'Vocal Boost': [-2, -2, -1, 1, 3, 4, 4, 3, 1, 0],
};

interface EqualizerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function EqualizerModal({ isOpen, onClose }: EqualizerModalProps) {
  const track = usePlayerStore(state => state.currentTrack);
  const { gains, compressor, enabled, contextState } = useEqualizer();
  if (!isOpen) return null;
  const available = supportsEffects(track?.streamUrl);

  const setGains = (values: number[]) => useEqualizer.setState({ gains: values, enabled: true });
  const activePreset = Object.keys(PRESETS).find(name => PRESETS[name].every((v, i) => v === gains[i]));
  const handleGainChange = (index: number, val: number) => {
    setGains(gains.map((gain, i) => i === index ? val : gain));
  };

  return (
    <PlayerDialog label="Equalizer" onClose={onClose} className="wl-center">
      <div className="bg-spotify-card border border-spotify-border rounded-xl w-full max-w-xl max-h-full overflow-auto p-5 flex flex-col gap-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-spotify-border">
          <div className="flex items-center gap-2 text-spotify-text font-bold text-lg">
            <Sliders className="w-5 h-5 text-spotify-green" />
            <span>Audio Settings & 10-Band Equalizer</span>
          </div>
          <button
            aria-label="Close equalizer" onClick={onClose}
            className="text-spotify-subtext hover:text-spotify-text p-1 rounded-full hover:bg-spotify-hover transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-spotify-subtext">
          {!available
            ? 'Play a local file or a downloaded track to use audio effects. Remote streams use the browser’s audio output.'
            : enabled && contextState === 'suspended'
              ? 'Audio effects are waiting for playback activation. Press Play or adjust a band to resume.'
              : 'Changes apply immediately to local playback.'}
        </p>
        <fieldset disabled={!available} className="grid gap-4 disabled:opacity-60">
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={() => useEqualizer.setState({ enabled: !enabled })}
          className="flex items-center justify-between rounded-lg bg-spotify-elevated p-3 text-sm font-bold"
        >
          Audio effects
          <span className={enabled ? 'text-spotify-green' : 'text-spotify-subtext'}>{enabled ? 'On' : 'Off'}</span>
        </button>
        <div className="flex flex-col gap-2">
          <label className="text-xs font-bold text-spotify-subtext uppercase tracking-wider">
            Presets
          </label>
          <div className="flex flex-wrap gap-2">
            {Object.keys(PRESETS).map((p) => (
              <button
                key={p}
                aria-pressed={activePreset === p}
                onClick={() => setGains(PRESETS[p])}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                  activePreset === p
                    ? 'bg-spotify-green text-black'
                    : 'bg-spotify-elevated hover:bg-spotify-hover text-spotify-text'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {/* 10-Band Slider Sliders */}
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-y-4 items-center justify-items-center bg-spotify-elevated p-2 rounded-lg">
          {BANDS.map((band, idx) => (
            <div key={band} className="flex flex-col items-center h-full justify-between">
              <span className="text-[10px] text-spotify-subtext font-mono">
                {gains[idx] > 0 ? `+${gains[idx]}` : gains[idx]}dB
              </span>

              <input
                type="range" aria-label={band} aria-valuetext={gains[idx] + ' dB'}
                min={-12}
                max={12}
                step={1}
                value={gains[idx]}
                onChange={(e) => handleGainChange(idx, parseInt(e.target.value, 10))}
                className="h-28 w-6 [writing-mode:vertical-lr] [direction:rtl] cursor-pointer accent-spotify-green"
              />

              <span className="text-[10px] text-spotify-text font-semibold mt-2">{band}</span>
            </div>
          ))}
        </div>

        <button
          role="switch"
          aria-checked={compressor}
          onClick={() => useEqualizer.setState({ compressor: !compressor, enabled: true })}
          className="flex items-center justify-between rounded-lg bg-spotify-elevated p-3 text-sm font-bold"
        >
          Dynamic range compression
          <span className="text-spotify-green">{compressor ? 'On' : 'Off'}</span>
        </button>
        </fieldset>

        <button
          onClick={onClose}
          className="w-full py-2.5 bg-spotify-green hover:bg-spotify-green-hover text-black font-bold text-sm rounded-full transition-transform active:scale-95"
        >
          Done
        </button>
      </div>
    </PlayerDialog>
  );
}
