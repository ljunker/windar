import { contextBridge, ipcRenderer } from 'electron';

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

type ScanProgress = {
  processed: number;
  skipped: number;
  errors: number;
  currentPath?: string;
};

contextBridge.exposeInMainWorld('windar', {
  openFolder: async () => ipcRenderer.invoke('dialog:openFolder'),
  scan: async (options: ScanOptions) => ipcRenderer.invoke('scan:start', options),
  cancelScan: async () => ipcRenderer.invoke('scan:cancel'),
  onProgress: (cb: (progress: ScanProgress) => void) => {
    const handler = (_: unknown, payload: ScanProgress) => cb(payload);
    ipcRenderer.on('scan:progress', handler);
    return () => ipcRenderer.removeListener('scan:progress', handler);
  }
});
