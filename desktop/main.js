const { app, BrowserWindow, globalShortcut, ipcMain, net, protocol, safeStorage, session } = require('electron');
const fs = require('node:fs');
const path = require('path');
const { pathToFileURL } = require('node:url');

function getVaultPath() {
  return path.join(app.getPath('userData'), 'session-vault.json');
}

function readVault() {
  try {
    const raw = fs.readFileSync(getVaultPath(), 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeVault(vault) {
  try {
    fs.mkdirSync(path.dirname(getVaultPath()), { recursive: true });
    fs.writeFileSync(getVaultPath(), JSON.stringify(vault), { mode: 0o600 });
  } catch {}
}

ipcMain.handle('wl-secure-get', (_evt, key) => {
  if (typeof key !== 'string' || !key) return null;
  const vault = readVault();
  const entry = vault[key];
  if (!entry) return null;
  if (entry.enc && safeStorage.isEncryptionAvailable()) {
    try {
      return safeStorage.decryptString(Buffer.from(entry.enc, 'base64'));
    } catch {
      return null;
    }
  }
  return typeof entry.plain === 'string' ? entry.plain : null;
});

ipcMain.handle('wl-secure-set', (_evt, key, value) => {
  if (typeof key !== 'string' || !key || typeof value !== 'string') return;
  const vault = readVault();
  if (safeStorage.isEncryptionAvailable()) {
    vault[key] = { enc: safeStorage.encryptString(value).toString('base64') };
  } else {
    vault[key] = { plain: value };
  }
  writeVault(vault);
});

ipcMain.handle('wl-secure-remove', (_evt, key) => {
  if (typeof key !== 'string' || !key) return;
  const vault = readVault();
  delete vault[key];
  writeVault(vault);
});

const localExport = path.join(__dirname, '..', 'frontend', 'out');
const localAppUrl = 'wavelength://app/';
const hostedAppUrl = 'https://mohamednavith.github.io/Spotify-Craft/';

protocol.registerSchemesAsPrivileged([
  { scheme: 'wavelength', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function serveLocalExport(request) {
  const url = new URL(request.url);
  if (url.host !== 'app') return new Response(null, { status: 404 });

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (pathname.includes('\\') || pathname.includes('\0')) {
    return new Response(null, { status: 400 });
  }

  const relativePath = pathname.replace(/^\/+/, '');
  const asset = path.resolve(localExport, relativePath, ...(pathname.endsWith('/') ? ['index.html'] : []));
  const withinExport = path.relative(localExport, asset);
  if (withinExport.startsWith('..') || path.isAbsolute(withinExport) || !fs.existsSync(asset)) {
    return new Response(null, { status: 404 });
  }
  return net.fetch(pathToFileURL(asset).href, { headers: request.headers });
}

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1300,
    height: 850,
    minWidth: 960,
    minHeight: 640,
    title: 'Wavelength - Spotify Web Player',
    backgroundColor: '#121212',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#121212',
      symbolColor: '#ffffff',
      height: 36,
    },
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const hasLocalExport = fs.existsSync(path.join(localExport, 'index.html'));
  const defaultUrl = hasLocalExport ? localAppUrl : hostedAppUrl;
  mainWindow.loadURL(process.env.APP_URL || defaultUrl).catch(error => {
    if (process.env.APP_URL && hasLocalExport) return mainWindow.loadURL(localAppUrl);
    console.warn('Could not load Wavelength:', error);
  });

  // Global Media Key Shortcuts for Windows
  try {
    globalShortcut.register('MediaPlayPause', () => {
      mainWindow.webContents.send('media-control', 'play-pause');
    });

    globalShortcut.register('MediaNextTrack', () => {
      mainWindow.webContents.send('media-control', 'next');
    });

    globalShortcut.register('MediaPreviousTrack', () => {
      mainWindow.webContents.send('media-control', 'prev');
    });
  } catch (err) {
    console.warn('Could not register Windows media shortcuts:', err);
  }
}

app.whenReady().then(() => {
  protocol.handle('wavelength', serveLocalExport);
  // Ad-Free Media Engine: Intercept and drop all video advertising network requests
  if (session && session.defaultSession) {
    session.defaultSession.webRequest.onBeforeRequest(
      {
        urls: [
          '*://*.doubleclick.net/*',
          '*://*.googleads.g.doubleclick.net/*',
          '*://pagead2.googlesyndication.com/*',
          '*://*.youtube.com/pagead/*',
          '*://*.youtube.com/api/stats/ads*',
          '*://adservice.google.com/*',
          '*://*.googlesyndication.com/*',
          '*://*.pubads.g.doubleclick.net/*',
        ],
      },
      (details, callback) => {
        callback({ cancel: true });
      }
    );
  }

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
