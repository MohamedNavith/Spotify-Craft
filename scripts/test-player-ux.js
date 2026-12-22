const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { tone } = require('./test-background-playback');

const base = new URL(process.env.WAVELENGTH_URL || 'http://localhost:3001/');
const url = path => new URL(path, base).href;
// Cover the full test deadline. A short last track can end while the
// viewport and modal assertions are still running on a loaded machine.
const fixtureSeconds = 300;
const tracks = [1, 2, 1, 3].map(i => ({
  id: 'jamendo:qa-' + i, provider: 'jamendo', providerTrackId: 'qa-' + i,
  title: 'Recording ' + i, artistName: 'Test performer', duration: fixtureSeconds,
  streamUrl: url('qa-' + i + '.wav'), streamFormat: 'wav', audioDownloadAllowed: true,
}));

async function run() {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://**', route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
    await require('./browser-account').browserAccount(page);
    const sample = tone(440);
    const body = Buffer.concat([sample, ...Array(fixtureSeconds / 4 - 1).fill(sample.subarray(44))]);
    body.writeUInt32LE(body.length - 8, 4);
    body.writeUInt32LE(body.length - 44, 40);
    await page.route('**/qa-*.wav', route => {
      const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range || '');
      if (!range) return route.fulfill({ contentType: 'audio/wav', body });
      const start = Number(range[1]);
      const end = Math.min(Number(range[2] || body.length - 1), body.length - 1);
      return route.fulfill({
        status: 206, contentType: 'audio/wav', body: body.subarray(start, end + 1),
        headers: { 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${body.length}` },
      });
    });
    await page.addInitScript(tracks => {
      window.electronAPI = { onMediaControl: fn => { window.sendMedia = fn; } };
      localStorage['wl_cloud_playlists:qa'] = JSON.stringify([{ id: 'qa', title: 'Test playlist', tracks, createdAt: 0 }]);
      Object.defineProperty(navigator, 'clipboard', { value: undefined });
    }, tracks);
    const button = name => page.getByRole('button', { name, exact: true });
    const media = action => page.evaluate(action => window.sendMedia(action), action);
    const playing = n => page.waitForFunction(n => {
      const audio = document.querySelector('audio');
      return !audio.paused && audio.currentTime > 0 && audio.currentSrc.endsWith('qa-' + n + '.wav');
    }, n);

    await page.goto(url('history/'));
    await page.evaluate(track => { localStorage['wavelength_listening_history:qa'] = JSON.stringify([track]); }, tracks[0]);
    await page.reload();
    await page.getByLabel('More actions for Recording 1').click();
    await button('Add to queue').click();
    await button('Play Recording 1 by Test performer').click();
    await playing(1);
    await page.goto(url('playlist/?id=qa'));
    await button('Play playlist').click();
    await playing(1);
    await button('Expand now playing').click();
    await button('Open queue').click();
    const queue = page.getByRole('dialog', { name: 'Play Queue' });
    await queue.getByText('Next Up (3)').waitFor();
    await queue.getByRole('button', { name: 'Play Recording 1 by Test performer' }).click();
    await button('Open queue').click();
    await queue.getByText('Next Up (1)').waitFor();
    await page.keyboard.press('Escape');
    await queue.waitFor({ state: 'hidden' });
    assert(await button('Open queue').evaluate(el => el === document.activeElement));
    await button('Audio settings').click();
    await page.getByRole('button', { name: /^Lossless / }).click();
    await button('Confirm').waitFor();
    await page.keyboard.press('Escape');
    await button('Confirm').waitFor({ state: 'hidden' });
    await button('Close audio settings').click();
    await button('Share track').click();
    await button('Copy link').click();
    assert.equal(await page.getByLabel('Track search link').inputValue(), url('search/?q=Recording%201'));
    await button('Close share dialog').click();
    await page.keyboard.press('Escape');
    await button('Expand now playing').waitFor();
    console.log('Mobile queue, repeated tracks, focus, nested dialogs and clipboard fallback passed.');

    await media('next');
    await playing(3);
    await media('play-pause');
    await page.waitForFunction(() => document.querySelector('audio').paused);
    await media('play-pause');
    await playing(3);
    for (const width of [768, 1024, 1101, 1200, 1280, 1440, 1600, 1920]) {
      await page.setViewportSize({ width, height: 780 });
      const covered = await page.locator('footer button:visible').evaluateAll(buttons => buttons.filter(el => {
        const r = el.getBoundingClientRect();
        return !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }).map(el => el.title || el.getAttribute('aria-label')));
      assert.deepEqual(covered, [], 'Covered at ' + width + ': ' + covered);
      if (width === 768) {
        await page.getByTitle('Now Playing View', { exact: true }).click();
        await page.getByRole('complementary', { name: 'Now playing view' }).getByLabel('Close').click();
      }
    }
    // Observe the existing graph without rerouting its output or adding gain.
    await page.evaluate(() => {
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function(target, ...args) {
        if (target === this.context.destination) {
          const analyser = this.context.createAnalyser();
          connect.call(this, analyser);
          window.eqClock = () => analyser.context.currentTime;
          window.readLevel = () => {
            const buffer = new Float32Array(analyser.fftSize);
            analyser.getFloatTimeDomainData(buffer);
            return Math.sqrt(buffer.reduce((sum,v)=>sum + v*v,0)/buffer.length);
          };
        }
        return connect.call(this,target,...args);
      };
    });
    // An analyser starts with a partially silent buffer. A single nonzero
    // sample can understate Flat and make the Rock comparison meaningless.
    // Wait for the audio clock (not the wall clock) and use separate windows.
    async function measurePreset(name) {
      await button(name).click();
      await page.waitForFunction(() => typeof window.eqClock === 'function');
      const readings = await page.evaluate(async (preset) => {
        const audio = document.querySelector('audio');
        const samples = [];
        let after = window.eqClock() + 0.25; // Let the gain ramp settle.
        const deadline = performance.now() + 10000;
        while (samples.length < 5) {
          if (audio.ended || audio.paused || performance.now() > deadline) {
            throw new Error(preset + ' measurement stopped ' + JSON.stringify({
              ended: audio.ended, paused: audio.paused, progress: audio.currentTime,
              duration: audio.duration, readyState: audio.readyState,
              contextTime: window.eqClock(), samples,
            }));
          }
          const time = window.eqClock();
          if (time >= after) {
            samples.push(window.readLevel());
            after = time + 0.075;
          }
          await new Promise(resolve => setTimeout(resolve, 20));
        }
        return samples;
      }, name);
      console.log('EQ sample windows', name, readings);
      assert(readings.every(level => Number.isFinite(level) && level > 0.001), name + ' went silent');
      return readings.sort((a, b) => a - b)[2];
    }

    await page.getByTitle('10-band equalizer').click();
    const flat = await measurePreset('Flat');
    assert(flat > 0.02, 'Flat output is too quiet');
    const rock = await measurePreset('Rock');
    assert.equal(await page.getByRole('slider', { name: '32Hz' }).inputValue(), '5');
    assert(rock < flat * 0.8, 'Rock did not attenuate the 440 Hz test tone');
    const restored = await measurePreset('Flat');
    assert(Math.abs(restored - flat) < flat * 0.05, 'Returning to Flat did not restore output level');
    console.log('EQ output RMS', { flat, rock, restored });
    await page.getByRole('switch', { name: /Audio effects/i }).click();
    const tOff0 = await page.evaluate(() => document.querySelector('audio').currentTime);
    await page.waitForFunction((t) => document.querySelector('audio').currentTime > t + 0.15, tOff0);
    const reenabled = await measurePreset('Flat');
    assert(reenabled > 0.02, 'Re-enabling EQ after disabling went silent');
    await button('Done').click();
    await page.getByTitle('Toggle 30-second previews').click();
    await page.evaluate(() => { document.querySelector('audio').currentTime = 30.1; });
    await page.waitForFunction(() => {
      const audio = document.querySelector('audio');
      return audio.paused && audio.currentTime < 1;
    });
    console.log('Media commands, transport hit tests, tablet panel, equalizer and preview cutoff passed.');

    await page.goto(url('library/'));
    const search = page.getByLabel('Search music', { exact: true });
    await search.fill('die');
    await page.getByText('Top Results', { exact: true }).waitFor();
    await search.press('Escape');
    await page.getByText('Top Results', { exact: true }).waitFor({ state: 'hidden' });
    assert.equal(page.url(), url('library/'));
    await page.goto(url('upload/'));
    const file = page.locator('main input[type=file]');
    await file.setInputFiles({ name: 'broken.wav', mimeType: 'audio/wav', buffer: Buffer.from('bad audio') });
    await page.getByLabel('Artist Name').fill('Test artist');
    await page.locator('#rights').check();
    await button('Play local file').click();
    await page.getByText(/This file could not be played/).waitFor();
    await page.getByTitle('Play (Space)').waitFor();
    await button('Upload Another Track').click();
    assert.equal(await page.getByLabel('Artist Name').inputValue(), '');
    assert.equal(await page.locator('#rights').isChecked(), false);
    assert(!await page.evaluate(() => localStorage['wavelength_listening_history:qa'].includes('blob:')));

    await page.goto(url('search/'));
    await page.getByRole('textbox', { name: 'Search the catalog' }).fill('arjit');
    await page.getByText(/Arijit Singh/i).first().waitFor();
    await button('Playable').click();
    await page.getByRole('textbox', { name: 'Search the catalog' }).fill('afterglow');
    await page.getByRole('button', { name: /^Play Afterglow/ }).first().waitFor();

    // Use synthetic audio so this exercises real media playback without a live catalog.
    const clip = 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview/fixture.m4a';
    const apple = {
      trackId: 12345, trackName: 'Fixture Echo', artistName: 'Test Artist',
      trackTimeMillis: 195000, trackViewUrl: 'https://music.apple.com/song/12345',
      previewUrl: clip,
    };
    await page.route(clip, route => route.fulfill({ contentType: 'audio/wav', body: sample }));
    await page.route('https://itunes.apple.com/search**', route => route.fulfill({
      json: { results: [apple, { ...apple, trackId: 54321, trackName: 'Fixture Silent', previewUrl: null }] },
      headers: { 'Access-Control-Allow-Origin': '*' },
    }));
    await page.goto(url('search/'));
    const catalog = page.getByRole('textbox', { name: 'Search the catalog' });
    await catalog.fill('fixture');
    const main = page.locator('main');
    await main.getByRole('button', { name: 'Fixture Silent · Official link', exact: true }).waitFor();
    assert(await main.getByRole('button', { name: 'Fixture Silent · Official link', exact: true }).isDisabled());
    await main.getByRole('button', { name: 'Play Fixture Echo', exact: true }).first().click();
    await page.waitForFunction(src => {
      const audio = document.querySelector('audio');
      return audio.currentSrc === src && !audio.paused && audio.currentTime > 0;
    }, clip);
    await page.getByRole('link', { name: 'Apple preview', exact: true }).waitFor();
    assert(await page.getByTitle('Offline download unavailable for this track').isDisabled());
    console.log('Apple preview playback, unavailable recording and download guard passed.');

    assert.deepEqual(errors, []);
    console.log('Escape, invalid audio recovery, search Playable filter and upload reset passed.');
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
