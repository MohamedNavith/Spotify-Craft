const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  platform: 'win32',
  onMediaControl: (callback) => {
    const listener = (_event, action) => callback(action);
    ipcRenderer.on('media-control', listener);
    return () => ipcRenderer.removeListener('media-control', listener);
  },
  secureGetItem: (key) => ipcRenderer.invoke('wl-secure-get', key),
  secureSetItem: (key, value) => ipcRenderer.invoke('wl-secure-set', key, value),
  secureRemoveItem: (key) => ipcRenderer.invoke('wl-secure-remove', key),
});
