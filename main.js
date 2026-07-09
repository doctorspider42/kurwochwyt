const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

// Resolve a resource path that works both in dev and inside a packaged (asar) build.
function resourcePath(...parts) {
  return path.join(__dirname, ...parts);
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#05020e',
    autoHideMenuBar: true,
    title: 'Kurwochwyt',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // The vosk worker fetches the model from a blob: URL we build in the
      // renderer, so we don't need to relax webSecurity.
    },
  });

  win.loadFile(path.join(__dirname, 'src', 'index.html'));

  if (process.env.SD_DEVTOOLS) {
    win.webContents.openDevTools({ mode: 'detach' });
  }

  // Forward renderer console + failures to the main stdout (handy for debugging
  // a packaged/headless run). Levels: 0=log 1=warning 2=error.
  if (process.env.SD_LOG) {
    win.webContents.on('console-message', (_e, level, message, line, source) => {
      const tag = ['LOG', 'WARN', 'ERR'][level] || 'LOG';
      console.log(`[renderer:${tag}] ${message} (${source}:${line})`);
    });
    win.webContents.on('render-process-gone', (_e, details) => {
      console.log('[render-process-gone]', JSON.stringify(details));
    });
  }
}

// Hand the raw model archive bytes to the renderer, which wraps them in a
// blob: URL for vosk-browser. Keeping file IO in the main process avoids
// enabling node integration in the renderer.
ipcMain.handle('read-model', async () => {
  const candidates = [
    resourcePath('model', 'model.tar.gz'),
    path.join(process.resourcesPath || '', 'model', 'model.tar.gz'),
  ];
  const found = candidates.find((p) => p && fs.existsSync(p));
  if (!found) {
    throw new Error('Model archive not found. Expected model/model.tar.gz');
  }
  const buf = await fs.promises.readFile(found);
  // Return an ArrayBuffer slice (transferable across the IPC boundary).
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
