const { app, BrowserWindow, Notification, ipcMain } = require('electron');
const path = require('path');

let mainWindow;

// ── IPC 来源校验 ──
const ALLOWED_ORIGINS = ['file://', 'data://'];

function isValidSender(event) {
  const url = event?.senderFrame?.url || '';
  return ALLOWED_ORIGINS.some((o) => url.startsWith(o));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 400,
    height: 520,
    resizable: false,
    frame: false,
    alwaysOnTop: true,
    transparent: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

// ── IPC: 窗口控制 ──
ipcMain.on('minimize-window', (event) => {
  if (!isValidSender(event)) return;
  if (mainWindow) mainWindow.minimize();
});

ipcMain.on('close-window', (event) => {
  if (!isValidSender(event)) return;
  if (mainWindow) mainWindow.close();
});

// ── IPC: 桌面通知 ──
ipcMain.on('show-notification', (event, title) => {
  if (!isValidSender(event)) return;
  new Notification({ title, body: title, silent: false }).show();
});

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
