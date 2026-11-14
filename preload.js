const { contextBridge, ipcRenderer } = require('electron');

// Minimal, audited surface exposed to the renderer.
contextBridge.exposeInMainWorld('sd', {
  // Returns the raw bytes of the vosk model archive (model.tar.gz).
  readModel: () => ipcRenderer.invoke('read-model'),

  // Philips Hue — every call resolves to { ok, data } or { ok:false, error, code }.
  hue: {
    getConfig: () => ipcRenderer.invoke('hue:get-config'),
    setConfig: (patch) => ipcRenderer.invoke('hue:set-config', patch),
    discover: () => ipcRenderer.invoke('hue:discover'),
    pair: () => ipcRenderer.invoke('hue:pair'),
    unpair: () => ipcRenderer.invoke('hue:unpair'),
    lights: () => ipcRenderer.invoke('hue:lights'),
    flash: (opts) => ipcRenderer.invoke('hue:flash', opts),
  },
});
