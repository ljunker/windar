import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import path from 'path';
import { Worker } from 'worker_threads';

type ScanOptions = {
  root: string;
  exclude: string[];
  excludeHidden: boolean;
  followSymlinks?: boolean;
  maxDepth?: number;
  excludeMode?: 'skip' | 'hide';
};

type ScanNode = {
  path: string;
  name: string;
  size: number;
  type: 'file' | 'dir';
  children?: ScanNode[];
  error?: string;
  skipped?: boolean;
};

type ProgressPayload = {
  processed: number;
  skipped: number;
  errors: number;
  currentPath?: string;
};

let mainWindow: BrowserWindow | null = null;
let scanWorker: Worker | null = null;

const createWindow = () => {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#f4f1ea',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }
};

app.whenReady().then(() => {
  app.setAppUserModelId('de.ljunker.windar');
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

ipcMain.handle('dialog:openFolder', async () => {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory']
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

ipcMain.handle('scan:start', async (event, options: ScanOptions) => {
  if (!options?.root) {
    throw new Error('Kein Ordner gesetzt.');
  }

  if (scanWorker) {
    scanWorker.terminate();
    scanWorker = null;
  }

  const workerPath = path.join(__dirname, 'scanWorker.js');
  scanWorker = new Worker(workerPath);
  const worker = scanWorker;

  return new Promise<ScanNode>((resolve, reject) => {
    const cleanup = () => {
      worker.removeAllListeners();
      if (scanWorker === worker) {
        scanWorker = null;
      }
    };

    worker.on('message', (message: { type: string; payload?: unknown; error?: string }) => {
      if (message.type === 'progress') {
        if (!event.sender.isDestroyed()) {
          event.sender.send('scan:progress', message.payload as ProgressPayload);
        }
      }

      if (message.type === 'result') {
        cleanup();
        resolve(message.payload as ScanNode);
      }

      if (message.type === 'error') {
        cleanup();
        reject(new Error(message.error ?? 'Scan fehlgeschlagen.'));
      }
    });

    worker.on('error', (err) => {
      cleanup();
      reject(err);
    });

    worker.postMessage({ type: 'start', options });
  });
});

ipcMain.handle('scan:cancel', async () => {
  if (!scanWorker) return false;
  scanWorker.postMessage({ type: 'cancel' });
  return true;
});
