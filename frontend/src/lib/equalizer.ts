import { create } from 'zustand';

export const frequencies = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

export const useEqualizer = create(() => ({
  gains: frequencies.map(() => 0),
  compressor: false,
  enabled: false,
}));

// Routing an opaque cross-origin stream through Web Audio silences it.
// Keep remote playback on a separate native media element.
export function supportsEffects(url?: string | null) {
  return !!url && typeof window !== 'undefined' && typeof AudioContext !== 'undefined' &&
    (url.startsWith('blob:') || (url.startsWith('/') && !url.startsWith('//')) || url.startsWith(window.location.origin + '/'));
}

export function connectEqualizer(audio: HTMLAudioElement) {
  const context = new AudioContext();
  const filters = frequencies.map(frequency => {
    const filter = context.createBiquadFilter();
    filter.type = 'peaking';
    filter.frequency.value = frequency;
    filter.Q.value = 1.4;
    return filter;
  });
  const compressor = context.createDynamicsCompressor();
  const source = context.createMediaElementSource(audio);
  const preamp = context.createGain();
  let output: AudioNode = source.connect(preamp);
  for (const filter of filters) output = output.connect(filter);
  let routed: boolean | undefined;

  function apply() {
    const { gains, compressor: compress } = useEqualizer.getState();
    filters.forEach((filter, i) => filter.gain.setTargetAtTime(gains[i], context.currentTime, 0.015));
    // Reserve headroom for overlapping bands. Flat has unity gain and
    // bypasses compressor latency. Never attach a second media source node.
    const peak = Math.max(0,...gains);
    preamp.gain.setTargetAtTime(10 ** (-(peak * 1.5) / 20),context.currentTime,0.015);
    if (routed !== compress) {
      output.disconnect();
      compressor.disconnect();
      if (compress) output.connect(compressor).connect(context.destination);
      else output.connect(context.destination);
      routed = compress;
    }
  }
  const resume = () => { void context.resume().catch(() => {}); };
  apply();
  resume();
  audio.addEventListener('play', resume);
  audio.addEventListener('playing',resume);
  const unsubscribe = useEqualizer.subscribe(apply);
  return () => {
    unsubscribe();
    audio.removeEventListener('play', resume);
    audio.removeEventListener('playing',resume);
    source.disconnect();
    void context.close();
  };
}
