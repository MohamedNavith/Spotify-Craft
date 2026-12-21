import { create } from 'zustand';

export const frequencies = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

export const useEqualizer = create(() => ({
  gains: frequencies.map(() => 0),
  compressor: false,
  enabled: false,
  contextState: 'idle' as 'idle' | 'running' | 'suspended' | 'unavailable',
}));

// Routing an opaque cross-origin stream through Web Audio silences it.
// Keep remote playback on a separate native media element.
export function supportsEffects(url?: string | null) {
  return (
    !!url &&
    typeof window !== 'undefined' &&
    typeof AudioContext !== 'undefined' &&
    (url.startsWith('blob:') ||
      (url.startsWith('/') && !url.startsWith('//')) ||
      url.startsWith(window.location.origin + '/'))
  );
}

interface EqGraph {
  context: AudioContext;
  source: MediaElementAudioSourceNode;
  preamp: GainNode;
  filters: BiquadFilterNode[];
  compressor: DynamicsCompressorNode;
  routed?: boolean;
  filterHead: AudioNode;
}

const elementGraphs = new WeakMap<HTMLAudioElement, EqGraph>();

function getOrCreateGraph(audio: HTMLAudioElement): EqGraph {
  const existing = elementGraphs.get(audio);
  if (existing && existing.context.state !== 'closed') {
    return existing;
  }

  const context = new AudioContext();
  const filters = frequencies.map((frequency) => {
    const filter = context.createBiquadFilter();
    filter.type = 'peaking';
    filter.frequency.value = frequency;
    filter.Q.value = 1.4;
    return filter;
  });
  const compressor = context.createDynamicsCompressor();
  const source = context.createMediaElementSource(audio);
  const preamp = context.createGain();
  let filterHead: AudioNode = source.connect(preamp);
  for (const filter of filters) {
    filterHead = filterHead.connect(filter);
  }

  const graph: EqGraph = {
    context,
    source,
    preamp,
    filters,
    compressor,
    filterHead,
  };
  elementGraphs.set(audio, graph);
  return graph;
}

export function connectEqualizer(audio: HTMLAudioElement) {
  const graph = getOrCreateGraph(audio);
  const { context, preamp, filters, compressor, filterHead } = graph;

  const syncContextState = () => {
    const state =
      context.state === 'running'
        ? 'running'
        : context.state === 'suspended'
          ? 'suspended'
          : 'unavailable';
    if (useEqualizer.getState().contextState !== state) {
      useEqualizer.setState({ contextState: state });
    }
  };

  function apply() {
    const { gains, compressor: compress, enabled } = useEqualizer.getState();
    const activeGains = enabled ? gains : frequencies.map(() => 0);
    const activeCompress = enabled ? compress : false;

    filters.forEach((filter, i) =>
      filter.gain.setTargetAtTime(activeGains[i], context.currentTime, 0.015),
    );
    // Reserve headroom for overlapping bands. Flat/bypass has unity gain and
    // skips compressor latency cleanly without closing or rebinding MediaElementAudioSourceNode.
    const peak = Math.max(0, ...activeGains);
    preamp.gain.setTargetAtTime(10 ** (-(peak * 1.5) / 20), context.currentTime, 0.015);

    if (graph.routed !== activeCompress) {
      filterHead.disconnect();
      compressor.disconnect();
      if (activeCompress) {
        filterHead.connect(compressor).connect(context.destination);
      } else {
        filterHead.connect(context.destination);
      }
      graph.routed = activeCompress;
    }
  }

  const resume = () => {
    syncContextState();
    if (context.state === 'suspended') {
      void context.resume().then(syncContextState).catch(syncContextState);
    }
  };

  apply();
  resume();
  audio.addEventListener('play', resume);
  audio.addEventListener('playing', resume);
  context.addEventListener('statechange', syncContextState);
  const unsubscribe = useEqualizer.subscribe(apply);

  return () => {
    unsubscribe();
    audio.removeEventListener('play', resume);
    audio.removeEventListener('playing', resume);
    context.removeEventListener('statechange', syncContextState);
    // Put graph into transparent unity bypass instead of closing the AudioContext,
    // because a closed MediaElementAudioSourceNode permanently silences its <audio>.
    apply();
    useEqualizer.setState({ contextState: 'idle' });
  };
}
