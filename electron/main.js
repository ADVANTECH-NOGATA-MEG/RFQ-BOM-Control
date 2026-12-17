import { app, BrowserWindow, shell } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      // The renderer is plain web code (it talks to the API over HTTP) and loads
      // user-supplied spreadsheets, so it gets no Node access.
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });

  // Recover instead of leaving a blank/frozen window.
  win.webContents.on('render-process-gone', (_event, details) => {
    console.error('[electron] renderer process gone:', details.reason);
    if (details.reason !== 'clean-exit' && !win.isDestroyed()) win.reload();
  });
  win.on('unresponsive', () => console.error('[electron] window is unresponsive'));
  win.webContents.on('did-fail-load', (_event, code, description, url) => {
    console.error(`[electron] failed to load ${url}: ${description} (${code})`);
  });

  // Always open external URLs in the user's default browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    const currentUrl = win.webContents.getURL();
    if (url !== currentUrl && /^https?:\/\//.test(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  // Depending on the environment, load the Vite dev server or the static build files
  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL);
    win.webContents.openDevTools();
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html')).catch((err) => {
      console.error('[electron] could not load dist/index.html:', err);
    });
  }
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
