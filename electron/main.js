import { app, BrowserWindow } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import { createGameServer } from '../server/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let mainWindow = null;
let localServer = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    title: 'Flee the Facility — Desktop Edition',
    backgroundColor: '#090d14',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(() => {
  // Start an embedded local WebSocket server on port 8080 if not already running
  try {
    localServer = createGameServer(8080);
  } catch (err) {
    console.warn('Local server port 8080 already in use, connecting as client only.');
  }
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', async () => {
  if (localServer) {
    await localServer.close();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
