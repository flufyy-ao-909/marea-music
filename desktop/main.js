delete process.env.NODE_OPTIONS;
const { app, BrowserWindow, Menu } = require('electron');
app.setAppUserModelId('com.marea.app');
app.setName('Marea');
const path = require('path');
const { spawn } = require('child_process');
const http = require('http');

const PORT = 47831;
const HOST = '127.0.0.1';
let serverProcess = null;
let mainWindow = null;

function serverEntry() {
  return path.join(process.resourcesPath, '.output', 'server', 'index.mjs');
}

function waitForServer(retries = 60) {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    const check = () => {
      const req = http.get(`http://${HOST}:${PORT}/`, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        attempts += 1;
        if (attempts >= retries) reject(new Error('Server did not start'));
        else setTimeout(check, 500);
      });
      req.setTimeout(1000, () => req.destroy());
    };
    check();
  });
}

function startServer() {
  const entry = serverEntry();
  serverProcess = spawn(process.execPath, [entry], {
    env: {
      ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'NODE_OPTIONS')),
      ELECTRON_RUN_AS_NODE: '1',
      PORT: String(PORT),
      HOST,
      NODE_ENV: 'production',
    },
    stdio: 'ignore',
    windowsHide: true,
  });
  serverProcess.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error('Server exited with code', code);
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    center: true,
    title: 'Marea',
    icon: path.join(process.resourcesPath && require('fs').existsSync(path.join(process.resourcesPath, 'icon.ico')) ? process.resourcesPath : __dirname, 'icon.ico'),
    backgroundColor: '#0b0b0f',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
    show: false,
  });

  mainWindow.loadURL(`http://${HOST}:${PORT}`);

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    const template = [
      {
        label: 'Marea',
        submenu: [
          { role: 'about' },
          { type: 'separator' },
          { role: 'quit' },
        ],
      },
      {
        label: 'Ver',
        submenu: [
          { role: 'reload' },
          { role: 'toggleDevTools' },
          { type: 'separator' },
          { role: 'resetZoom' },
          { role: 'zoomIn' },
          { role: 'zoomOut' },
          { type: 'separator' },
          { role: 'togglefullscreen' },
        ],
      },
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));

    startServer();
    try {
      await waitForServer();
    } catch (err) {
      console.error(err);
    }
    createWindow();
  });

  app.on('window-all-closed', () => {
    if (serverProcess) {
      serverProcess.kill();
      serverProcess = null;
    }
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('before-quit', () => {
    if (serverProcess) {
      serverProcess.kill();
      serverProcess = null;
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}
