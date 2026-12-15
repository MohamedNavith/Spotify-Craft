const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  platform: 'win32',
  onMediaControl: (callback) =>
    ipcRenderer.on('media-control', (_event, action) => callback(action)),
  secureGetItem: (key) => ipcRenderer.invoke('wl-secure-get', key),
  secureSetItem: (key, value) => ipcRenderer.invoke('wl-secure-set', key, value),
  secureRemoveItem: (key) => ipcRenderer.invoke('wl-secure-remove', key),
});
