const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { HueController } = require('./src/main/hue');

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
  // a packaged/headless run). Electron 35+ passes a single details object.
  if (process.env.SD_LOG) {
    win.webContents.on('console-message', ({ level, message, lineNumber, sourceId }) => {
      const tag = { warning: 'WARN', error: 'ERR', debug: 'DBG' }[level] || 'LOG';
      console.log(`[renderer:${tag}] ${message} (${sourceId}:${lineNumber})`);
    });
    win.webContents.on('render-process-gone', (_e, details) => {
      console.log('[render-process-gone]', JSON.stringify(details));
    });
  }
}

// Hand the raw model archive bytes to the renderer, which wraps them in a
// blob: URL for vosk-browser. Keeping file IO in the main process avoids
// enabling node integration in the renderer.
ipcMain.handle('read-model', async (_event, language = 'pl') => {
  if (language !== 'pl' && language !== 'en') throw new Error('Unsupported language');
  const archive = language === 'en' ? 'model-en.tar.gz' : 'model.tar.gz';
  const candidates = [
    resourcePath('model', archive),
    path.join(process.resourcesPath || '', 'model', archive),
  ];
  const found = candidates.find((p) => p && fs.existsSync(p));
  if (!found) {
    throw new Error(`Model archive not found: ${archive}`);
  }
  const buf = await fs.promises.readFile(found);
  // Return an ArrayBuffer slice (transferable across the IPC boundary).
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
});

// ---------- Philips Hue ----------
// All bridge traffic lives in the main process: the renderer stays sandboxed
// (no CSP/CORS relaxing) and only gets a narrow IPC surface.
let hue;
// Errors are returned as data, not thrown — keeps the code + a clean message
// across the IPC boundary.
const hueCall = (fn) => async (_e, ...args) => {
  try {
    return { ok: true, data: await fn(...args) };
  } catch (err) {
    return { ok: false, error: err.message, code: err.code || 'error' };
  }
};
ipcMain.handle('hue:get-config', hueCall(() => hue.getConfig()));
ipcMain.handle('hue:set-config', hueCall((patch) => hue.setConfig(patch)));
ipcMain.handle('hue:discover', hueCall((opts) => hue.discover(opts)));
ipcMain.handle('hue:pair', hueCall(() => hue.pair()));
ipcMain.handle('hue:unpair', hueCall(() => hue.unpair()));
ipcMain.handle('hue:lights', hueCall(() => hue.listLights()));
ipcMain.handle('hue:flash', hueCall((opts) => hue.flash(opts)));

app.whenReady().then(() => {
  hue = new HueController({ configPath: path.join(app.getPath('userData'), 'hue.json') });
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
