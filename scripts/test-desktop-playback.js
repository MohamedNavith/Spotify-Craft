const path = require('node:path');
const desktopMain = path.resolve(__dirname, '../desktop/main.js');

if (process.versions.electron) {
  // Load the real launcher with a hidden test window and no desktop-wide media shortcuts.
  const electron = require('electron');
  const Module = require('node:module');
  const load = Module._load;
  electron.app.setPath('userData', process.env.WAVELENGTH_TEST_PROFILE);
  Module._load = function (id, parent, isMain) {
    if (id === 'electron' && parent?.filename === desktopMain) {
      return {
        ...electron,
        BrowserWindow: class extends electron.BrowserWindow {
          constructor(options) {
            super({ ...options, show: false, paintWhenInitiallyHidden: false });
            this.webContents.setAudioMuted(true);
          }
        },
        globalShortcut: { register() {}, unregisterAll() {} },
      };
    }
    return load.call(this, id, parent, isMain);
  };
  try {
    require(desktopMain);
  } finally {
    Module._load = load;
  }
} else {
  const assert = require('node:assert/strict');
  const fs = require('node:fs/promises');
  const os = require('node:os');
  const { _electron } = require('playwright-core');
  const { tone, until } = require('./test-background-playback');

  async function run() {
    const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'wavelength-electron-test-'));
    let app;
    try {
      app = await _electron.launch({
        args: process.platform === 'linux' && !process.env.DISPLAY
          ? ['--ozone-platform=headless', '--disable-gpu', __filename]
          : [__filename],
        executablePath: require('../desktop/node_modules/electron').trim(),
        env: { ...process.env, APP_URL: '', WAVELENGTH_TEST_PROFILE: profile },
      });
      const page = await app.firstWindow();
      await page.waitForURL('wavelength://app/');
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.evaluate(() => {
        const tracks = [1, 2].map(i => ({
          id: `local:desktop-test-${i}`, provider: 'local', providerTrackId: `desktop-test-${i}`,
          title: `Desktop track ${i}`, artistName: 'Wavelength QA', duration: 4,
          streamUrl: `wavelength://app/desktop-test-${i}.wav`, streamFormat: 'wav',
        }));
        localStorage.setItem('wavelength_user_playlists', JSON.stringify([
          { id: 'desktop-test', title: 'Windows playback', tracks, createdAt: 0 },
        ]));
      });
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.protocol !== 'wavelength:') return route.abort();
        const track = url.pathname.match(/desktop-test-([12])\.wav$/);
        if (!track) return route.continue();
        return route.fulfill({ contentType: 'audio/wav', body: tone(track[1] === '1' ? 440 : 660) });
      });
      await page.goto('wavelength://app/playlist/?id=desktop-test');
      const play = page.locator('main').getByRole('button', { name: 'Play playlist', exact: true });
      await play.waitFor();
      await play.evaluate(button => button.click());
      const second = await until(() => page.evaluate(() => {
        const audio = document.querySelector('audio');
        return { src: audio.currentSrc, time: audio.currentTime, paused: audio.paused, volume: audio.volume };
      }), media => media.src.endsWith('-2.wav') && media.time > 0.6, 'Windows did not advance');
      assert.equal(second.paused, false);
      assert.equal(second.volume, 0.8);
      assert.equal(await page.evaluate(() => window.electronAPI?.platform), 'win32');
      // Exercise the real preload bridge without claiming global keys on the host.
      const send = action => app.evaluate(({ BrowserWindow }, action) => {
        BrowserWindow.getAllWindows()[0].webContents.send('media-control', action);
      }, action);
      await send('play-pause');
      await page.waitForFunction(() => document.querySelector('audio').paused);
      await send('prev');
      await page.waitForFunction(() => document.querySelector('audio').currentSrc.endsWith('-1.wav'));
      await send('next');
      await page.waitForFunction(() => document.querySelector('audio').currentSrc.endsWith('-2.wav'));
      assert.deepEqual(errors, []);
      console.log('Electron loaded the local export, advanced at volume 0.8 and handled media commands.');
    } finally {
      await app?.close();
      await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 });
    }
  }

  run().catch(error => { console.error(error); process.exitCode = 1; });
}
