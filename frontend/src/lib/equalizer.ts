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
    (url.startsWith('blob:') || url.startsWith(window.location.origin + '/'));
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
  let output: AudioNode = source;
  for (const filter of filters) output = output.connect(filter);
  output.connect(compressor);
  compressor.connect(context.destination);

  function apply() {
    const { gains, compressor: compress } = useEqualizer.getState();
    filters.forEach((filter, i) => filter.gain.setTargetAtTime(gains[i], context.currentTime, 0.015));
    compressor.ratio.value = compress ? 8 : 1;
  }
  const resume = () => { void context.resume().catch(() => {}); };
  apply();
  resume();
  audio.addEventListener('play', resume);
  const unsubscribe = useEqualizer.subscribe(apply);
  return () => {
    unsubscribe();
    audio.removeEventListener('play', resume);
    source.disconnect();
    void context.close();
  };
}
