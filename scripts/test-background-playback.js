const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { chromium } = require('playwright-core');

const root = new URL(process.env.WAVELENGTH_URL || 'http://127.0.0.1:3001/');
const expectedVolume = 0.79;

async function until(read, accept, description) {
  const deadline = Date.now() + 10_000;
  let value;
  do {
    value = await read();
    if (accept(value)) return value;
    await delay(60);
  } while (Date.now() < deadline);
  assert.fail(`${description}: ${JSON.stringify(value)}`);
}

function tone(frequency) {
  const rate = 8000;
  const size = 4 * rate * 2;
  const data = Buffer.alloc(44 + size);
  data.write('RIFF', 0);
  data.writeUInt32LE(data.length - 8, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(size, 40);
  for (let i = 0; i < size / 2; i++) {
    data.writeInt16LE(Math.round(6000 * Math.sin(2 * Math.PI * frequency * i / rate)), 44 + i * 2);
  }
  return data;
}

async function run() {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'wavelength-tab-test-'));
  // Hosted Ubuntu allows its installed Chrome sandbox. Keep the normal
  // visibility scheduler and launch outside Playwright's automation defaults.
  const executable = process.env.BACKGROUND_CHROME || process.env.CHROME_PATH || (process.platform === 'win32'
    ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
    : chromium.executablePath());
  const child = spawn(executable, [
    '--headless', '--no-first-run', '--no-default-browser-check', '--window-size=1280,900',
    '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
  ], { windowsHide: true, stdio: ['ignore','ignore','pipe'] });
  let launchError;
  child.stderr.on('data', data=>{
    if (/no usable sandbox|failed to move to new namespace|FATAL/i.test(String(data)))
      launchError = new Error('The system browser failed to start its sandbox');
  });
  child.on('error', error => { launchError = error; });
  let browser;
  try {
    const port = await until(async () => {
      if (launchError) throw launchError;
      if (child.exitCode !== null) throw new Error(`Chrome exited with code ${child.exitCode}`);
      const info = await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '');
      return Number(info.split('\n')[0]);
    }, Boolean, 'Chrome DevTools port');
    // Keep Chromium's native focus, visibility and background scheduling behavior.
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { noDefaults: true });
    const context = browser.contexts()[0];
    const page = context.pages()[0];
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== root.origin) return route.abort();
      const track = url.pathname.match(/background-audio-([12])\.wav$/);
      if (!track) return route.continue();
      return route.fulfill({ contentType: 'audio/wav', body: tone(track[1] === '1' ? 440 : 660) });
    });
    await require('./browser-account').browserAccount(page);
    const tracks = [1, 2].map(i => ({
      id: `local:background-audio-${i}`, provider: 'local', providerTrackId: `background-audio-${i}`,
      title: `Background track ${i}`, artistName: 'Wavelength QA', duration: 4,
      streamUrl: new URL(`background-audio-${i}.wav`, root).href, streamFormat: 'wav',
      artworkUrl: new URL('icon-192.png', root).href,
    }));
    await page.goto(root.href, { waitUntil: 'domcontentloaded' });
    await page.locator('#main-content').waitFor();
    await page.evaluate(playlist => {
      localStorage.setItem('wl_cloud_playlists:qa', JSON.stringify([playlist]));
    }, { id: 'background-audio', title: 'Background playback', tracks, createdAt: 0 });
    await page.goto(new URL('playlist/?id=background-audio', root).href);
    const play = page.locator('main').getByRole('button', { name: 'Play playlist', exact: true });
    await play.click();
    await page.getByRole('slider', { name: 'Volume', exact: true }).press('ArrowLeft');
    await page.getByTitle('Verci & Lumn Cosmic Mode (Constellation Lyrics & Ambient Glow)').click();
    await until(() => page.evaluate(() =>
      Boolean(document.getElementById('main-content')?.style.getPropertyValue('--wl-art').trim())),
      Boolean, 'Wavelength background (--wl-art) did not apply');
    const media = () => page.evaluate(() => {
      const audio = document.querySelector('audio');
      return {
        visibility: document.visibilityState, src: audio.currentSrc, time: audio.currentTime,
        volume: audio.volume, muted: audio.muted, paused: audio.paused,
      };
    });
    const first = await until(media, state => state.src.endsWith('-1.wav') && state.time > 0.6,
      'First track did not play');
    // Tap the media output in a test-only graph. No second audible path.
    await page.evaluate(async () => {
      const audio = document.querySelector('audio');
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      ctx.createMediaElementSource(audio).connect(analyser).connect(ctx.destination);
      await ctx.resume();
      window.sample = () => {
        const samples = new Float32Array(analyser.fftSize);
        analyser.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((sum,x)=>sum+x*x,0)/samples.length);
        let crossings=0;
        for(let i=1;i<samples.length;i++) if(samples[i-1]<0 && samples[i]>=0) crossings++;
        return { rms, hz:crossings*ctx.sampleRate/samples.length, hidden:document.hidden };
      };
    });
    const sample = () => page.evaluate(()=>window.sample());
    const audible = (s,hz) => s.rms>0.02 && Math.abs(s.hz-hz)<40;
    const tone1 = await until(sample,s=>audible(s,440),'Missing first tone');
    const other = await context.newPage();
    await other.bringToFront();
    await until(media, state => state.visibility === 'hidden', 'Player tab did not become hidden');
    const second = await until(media, state => state.src.endsWith('-2.wav') && state.time > 0.7,
      'Next track did not advance in the hidden tab');
    const tone2 = await until(sample,s=>s.hidden && audible(s,660),'Silent or wrong hidden tone');
    console.log('Web Audio signal', JSON.stringify({tone1,tone2}));
    await page.bringToFront();
    const restored = await until(media, state => state.visibility === 'visible' && state.volume > 0,
      'Player did not become visible with positive volume');
    console.log(JSON.stringify({ first, second, restored }));
    assert.equal(first.volume, expectedVolume);
    assert.equal(second.visibility, 'hidden');
    assert.equal(second.paused, false);
    assert.equal(second.muted, false);
    assert.ok(Math.abs(second.volume - first.volume) < 0.001,
      `Background volume ${second.volume} differs from the initial volume ${first.volume}`);

    await page.getByTitle('Exit Verci Mode (Esc)').click();
    await page.getByTitle('Mute (M)', { exact: true }).click();
    await until(media, state => state.paused, 'Repeat Off did not stop at queue end');
    await page.getByRole('button', { name: /^Play Background track 1 / }).click();
    await page.getByRole('button', { name: 'Chat', exact: true }).click();
    await until(media, state => state.src.endsWith('-1.wav') && state.time > 0.1 && state.volume === 0,
      'Muted first track did not restart');
    await other.bringToFront();
    const mutedSecond = await until(media, state => state.src.endsWith('-2.wav') && state.time > 0.6,
      'Next track did not advance with mute enabled');
    assert.equal(mutedSecond.visibility, 'hidden');
    assert.equal(mutedSecond.volume, 0);
    await page.bringToFront();
    await page.getByTitle('Exit Verci Mode (Esc)').click();
    await page.getByTitle('Unmute (M)', { exact: true }).click();
    await until(media, state => state.volume === expectedVolume, 'Unmute did not restore the selected volume');
    console.log('Background transition also retained intentional mute and restored the chosen volume on unmute.');
  } finally {
    await browser?.close();
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      const exited = new Promise(resolve => child.once('exit', resolve));
      child.kill();
      await exited;
    }
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 });
  }
}

if (require.main === module) {
  run().catch(error => { console.error(error); process.exitCode = 1; });
}

module.exports = { tone, until };
