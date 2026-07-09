const { contextBridge, ipcRenderer } = require('electron');

// Minimal, audited surface exposed to the renderer.
contextBridge.exposeInMainWorld('sd', {
  // Returns the raw bytes of the vosk model archive (model.tar.gz).
  readModel: () => ipcRenderer.invoke('read-model'),
});
