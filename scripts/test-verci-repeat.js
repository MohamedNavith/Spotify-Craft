const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const root = new URL(process.env.WAVELENGTH_URL || 'http://localhost:3001/');

function resolveExecutablePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  if (process.platform === 'win32' && fs.existsSync(edgePath)) return edgePath;
  return undefined;
}

function silentWav(seconds = 3) {
  const sampleRate = 8000;
  const byteLength = sampleRate * 2 * seconds;
  const bytes = Buffer.alloc(44 + byteLength);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(sampleRate, 24);
  bytes.writeUInt32LE(sampleRate * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(byteLength, 40);
  return bytes;
}

async function run() {
  const executablePath = resolveExecutablePath();
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const postponeUpdate = page.getByRole('button', { name: 'Remind Me Later', exact: true });
    await page.addLocatorHandler(postponeUpdate, () => postponeUpdate.click());

    const wav = silentWav(3);
    await page.route('**/verci-test-*.wav', (route) =>
      route.fulfill({ status: 200, contentType: 'audio/wav', body: wav }),
    );
    await page.route('https://lrclib.net/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );
    await page.route('https://api.github.com/**', (route) => route.abort());

    const tracks = [1, 2].map((i) => ({
      id: `jamendo:verci-test-${i}`,
      provider: 'jamendo',
      providerTrackId: `verci-test-${i}`,
      title: `Verci Track ${i}`,
      artistName: 'Test Artist',
      duration: 3,
      streamUrl: new URL(`verci-test-${i}.wav`, root).href,
      streamFormat: 'wav',
      license: 'Test recording',
      explicit: false,
      audioDownloadAllowed: true,
    }));

    const singleTrack = [
      {
        id: 'jamendo:verci-test-single',
        provider: 'jamendo',
        providerTrackId: 'verci-test-single',
        title: 'Verci Solo Track',
        artistName: 'Solo Artist',
        duration: 3,
        streamUrl: new URL('verci-test-single.wav', root).href,
        streamFormat: 'wav',
        license: 'Test recording',
        explicit: false,
        audioDownloadAllowed: true,
      },
    ];

    await require('./browser-account').browserAccount(page);
    await page.goto(root.href, { waitUntil: 'domcontentloaded' });
    await page.locator('#main-content').waitFor();
    await page.evaluate(
      ({ twoTracks, oneTrack }) => {
        localStorage.removeItem('wavelength_repeat_mode:qa');
        localStorage.setItem(
          'wl_cloud_playlists:qa',
          JSON.stringify([
            { id: 'verci-two', title: 'Verci Two Tracks', tracks: twoTracks, createdAt: 0 },
            { id: 'verci-one', title: 'Verci Solo Playlist', tracks: oneTrack, createdAt: 1 },
          ]),
        );
      },
      { twoTracks: tracks, oneTrack: singleTrack },
    );

    // 1. Play 2-track playlist and open Verci & Lumn mode
    await page.goto(new URL('playlist/?id=verci-two', root).href, { waitUntil: 'domcontentloaded' });
    await page.locator('main').getByRole('button', { name: 'Play playlist', exact: true }).click();
    await page.waitForFunction(() => {
      const a = document.querySelector('audio');
      return a && a.currentSrc.includes('verci-test-1') && !a.paused && a.currentTime > 0.1;
    });

    await page.getByTitle('Verci & Lumn Cosmic Mode (Constellation Lyrics & Ambient Glow)').click();
    const repeatBtn = page.getByRole('button', { name: /^Repeat mode: (off|all|one)$/ });
    await repeatBtn.waitFor({ state: 'visible' });
    assert.equal(await repeatBtn.getAttribute('aria-label'), 'Repeat mode: off');

    // 2. With Repeat Off, let Track 1 finish -> must automatically advance & play Track 2
    await page.evaluate(() => {
      const a = document.querySelector('audio');
      if (a && isFinite(a.duration)) a.currentTime = Math.max(0, a.duration - 0.25);
    });
    await page.waitForFunction(() => {
      const a = document.querySelector('audio');
      return a && a.currentSrc.includes('verci-test-2') && !a.paused && a.currentTime > 0.1;
    });

    // 3. Toggle Repeat inside Verci: off -> all -> one
    await repeatBtn.click();
    assert.equal(await repeatBtn.getAttribute('aria-label'), 'Repeat mode: all');
    await repeatBtn.click();
    assert.equal(await repeatBtn.getAttribute('aria-label'), 'Repeat mode: one');

    // Verify Verci & Lumn Studio menu also reflects Repeat One
    await page.getByRole('button', { name: 'constellation', exact: true }).click();
    const repeatOneMenuBtn = page.getByRole('button', { name: 'Repeat One', exact: true });
    assert.equal(await repeatOneMenuBtn.getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', { name: 'constellation', exact: true }).click();

    // 4. With Repeat One, seek near end and let Track 2 finish -> must loop back & keep playing!
    await page.evaluate(() => {
      const a = document.querySelector('audio');
      if (a && isFinite(a.duration)) a.currentTime = Math.max(0, a.duration - 0.25);
    });
    await page.waitForFunction(() => {
      const a = document.querySelector('audio');
      return a && a.currentSrc.includes('verci-test-2') && !a.paused && a.currentTime < 1.5;
    });
    // Manual Next inside Verci should restart the current track in Repeat One.
    await page.evaluate(() => {
      document.querySelector('audio').currentTime = 2;
    });
    await page.waitForFunction(() => {
      const a = document.querySelector('audio');
      return a && a.currentTime >= 2 && !a.seeking;
    });
    await page.getByRole('button', { name: 'Next track', exact: true }).click();
    await page.waitForFunction(() => {
      const a = document.querySelector('audio');
      return a && a.currentSrc.includes('verci-test-2') && !a.paused && a.currentTime > 0.05 && a.currentTime < 1.5;
    });

    // 5. Switch to Repeat All via Verci button (one -> off -> all)
    await repeatBtn.click();
    assert.equal(await repeatBtn.getAttribute('aria-label'), 'Repeat mode: off');
    await repeatBtn.click();
    assert.equal(await repeatBtn.getAttribute('aria-label'), 'Repeat mode: all');

    // Seek Track 2 (end of queue) near end -> must wrap to Track 1 and keep playing
    await page.evaluate(() => {
      const a = document.querySelector('audio');
      if (a && isFinite(a.duration)) a.currentTime = Math.max(0, a.duration - 0.25);
    });
    await page.waitForFunction(() => {
      const a = document.querySelector('audio');
      return a && a.currentSrc.includes('verci-test-1') && !a.paused && a.currentTime > 0.05;
    });

    // 6. Test 1-song queue on Repeat All (same track & streamUrl must replay instead of stopping!)
    await page.getByTitle('Exit Verci Mode (Esc)').click();
    await page.goto(new URL('playlist/?id=verci-one', root).href, { waitUntil: 'domcontentloaded' });
    await page.locator('main').getByRole('button', { name: 'Play playlist', exact: true }).click();
    await page.waitForFunction(() => {
      const a = document.querySelector('audio');
      return a && a.currentSrc.includes('verci-test-single') && !a.paused && a.currentTime > 0.1;
    });
    await page.getByTitle('Verci & Lumn Cosmic Mode (Constellation Lyrics & Ambient Glow)').click();
    await page.evaluate(() => {
      const a = document.querySelector('audio');
      if (a && isFinite(a.duration)) a.currentTime = Math.max(0, a.duration - 0.25);
    });
    await page.waitForFunction(() => {
      const a = document.querySelector('audio');
      return a && a.currentSrc.includes('verci-test-single') && !a.paused && a.currentTime > 0.05 && a.currentTime < 1.5;
    });

    // 7. Mobile 320px responsive check inside Verci & Lumn
    await page.setViewportSize({ width: 320, height: 800 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2);
    assert.equal(overflow, false, 'Verci overlay must not overflow at 320px');

    assert.deepEqual(errors, [], `Unexpected page errors: ${errors.join('; ')}`);
    console.log('Verci & Lumn Repeat mode (Off, One, All, 1-song queue, 320px layout) passed.');
    await context.close();
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
