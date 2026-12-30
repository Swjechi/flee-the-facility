import { app, BrowserWindow } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import { createGameServer } from '../server/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let mainWindow = null;
let localServer = null;
let activeWsPort = 8080;

function startEmbeddedServer(port) {
  return new Promise((resolve) => {
    const srv = createGameServer(port, (err) => {
      if (err.code === 'EADDRINUSE' && port === 8080) {
        console.warn('Port 8080 is in use, trying fallback port 18080...');
        startEmbeddedServer(18080).then(resolve);
      } else {
        console.warn(`Local server could not bind port ${port}:`, err.message);
        resolve({ srv: null, port: 8080 });
      }
    });

    srv.wss.on('listening', () => {
      resolve({ srv, port });
    });
  });
}

function createWindow(wsPort) {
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
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'), {
      query: { ws: `ws://localhost:${wsPort}` }
    });
  }
}

app.whenReady().then(async () => {
  const res = await startEmbeddedServer(8080);
  localServer = res.srv;
  activeWsPort = res.port;
  createWindow(activeWsPort);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(activeWsPort);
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
