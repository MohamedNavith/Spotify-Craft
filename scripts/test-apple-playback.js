// Run the player store in its own Node process with synthetic provider responses.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('../frontend/node_modules/typescript');
require.extensions['.ts'] = (mod, file) => {
  const source = fs.readFileSync(file, 'utf8');
  mod._compile(ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    fileName: file,
  }).outputText, file);
};

process.env.NEXT_PUBLIC_API_URL = 'https://catalog.invalid';
const { usePlayerStore } = require('../frontend/src/stores/usePlayerStore.ts');
const { applePreviewUrl } = require('../frontend/src/lib/officialMusic.ts');
const { withApplePreviews, searchTracks } = require('../frontend/src/lib/api.ts');
const { requestApplePlayback, catalogOnly } = require('../frontend/src/lib/playbackSource.ts');
const { setTrack } = usePlayerStore.getState();
global.window = new EventTarget();
const tick = () => new Promise(resolve => setImmediate(resolve));
const preview = 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview/sample.m4a';
const track = {
  provider: 'official', id: 'official:42', providerTrackId: '42', title: 'Test Song',
  artistName: 'Test Artist', streamUrl: preview, streamFormat: 'aac', duration: 183,
};
const full = {
  trackId: track.id, provider: 'official', streamUrl: 'https://catalog.invalid/42.mp3',
  drmProtected: false, requiresPremium: false, streamFormat: 'mp3',
};

async function run() {
  const signal = new AbortController().signal;
  assert.equal(applePreviewUrl('https://audio-ssl.itunes.apple.com.invalid/sample'), null);
  assert.equal(applePreviewUrl(preview.replace('https:', 'http:')), null);
  assert(catalogOnly({ ...track, id: 'spotify:42' }));
  const item = { trackId: 42, trackName: track.title, artistName: track.artistName, previewUrl: preview };
  global.fetch = async url => {
    if (url.includes('/api/search')) return Response.json({ tracks: [{ id: 'jamendo:2' }] });
    return Response.json({ results: [{ ...item, trackId: 43 }, item] });
  };
  const saved = { ...track, streamUrl: null };
  const refreshed = await withApplePreviews([saved, saved], signal);
  assert.deepEqual(refreshed.map(t => t.streamUrl), [preview, preview]);
  const search = await searchTracks('https://music.apple.com/song/42');
  assert.deepEqual(search.tracks.map(t => t.id), ['jamendo:2', 'official:42']);
  assert.equal(search.tracks[1].streamUrl, preview);
  const combined = await searchTracks('Test Song');
  assert(combined.tracks.some(t => t.id === 'official:42' && t.streamUrl === preview));
  assert(combined.tracks.some(t => t.id === 'jamendo:2'));
  for (const invalid of [
    { expiresAt: '2001-01-01T00:00:00Z' }, { trackId: 'official:43' }, { drmProtected: true }, { requiresPremium: true },
    { streamFormat: 'embed' }, { streamUrl: preview }, { streamUrl: 'http://catalog.invalid/song' },
  ]) {
    global.fetch = async () => Response.json({ ...full, ...invalid });
    assert.equal(await requestApplePlayback(track, 'none', signal), null);
  }
  global.fetch = async () => Response.json(full);
  setTrack(track);
  await tick();
  assert.equal(usePlayerStore.getState().playback.streamUrl, full.streamUrl);
  assert.equal(usePlayerStore.getState().history[0].streamUrl, preview);

  let finish;
  global.fetch = () => new Promise(resolve => { finish = resolve; });
  setTrack(track);
  global.fetch = async () => new Response(null, { status: 404 });
  const next = { ...track, id: 'official:43', providerTrackId: '43', streamUrl: preview + '?next' };
  setTrack(next);
  finish(Response.json(full));
  await tick();
  assert.equal(usePlayerStore.getState().currentTrack.streamUrl, next.streamUrl);
  assert.equal(usePlayerStore.getState().playback, null);
  console.log('Apple lookup, exact playback, source checks and stale request cancellation passed.');
}

run().catch(error => { console.error(error); process.exitCode = 1; });
